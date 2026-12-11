package br.com.andradeenergy.cemig

import android.content.Context
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.CookieManager
import androidx.core.app.NotificationCompat
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import org.json.JSONObject
import org.json.JSONTokener
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference

/** Conferência com acesso autorizado no cofre, sem solicitar atendimento. */
class CemigFaltaDeLuzConferenciaWorker(
    context: Context,
    params: WorkerParameters,
) : Worker(context, params) {
    private val main = Handler(Looper.getMainLooper())
    private var browser: WebView? = null

    override fun doWork(): Result {
        val pacote = applicationContext.packageName
        if (pacote !in setOf("com.andradese.energy.gerador", "com.andradese.energy.gerador.preview")) return Result.failure()
        val preview = pacote.endsWith(".preview")
        val inicio = inputData.getString("inicio")?.let(Uri::parse) ?: return Result.failure()
        val uc = inputData.getString("uc") ?: return Result.failure()
        if ((!portalCemig(inicio) && !loginCemig(inicio)) || !uc.matches(Regex("[0-9]{6,20}"))) return Result.failure()
        val usina = inputData.getString("usina") ?: return Result.failure()
        val sessao = sessoes.remove(id)
        // A mesma API e token do cofre também pedem a solução do CAPTCHA ao CapMonster.
        val api: Pair<String, String>? = sessao ?: (CemigAutomationStore.read(applicationContext, usina, reading = true)
            ?: CemigAutomationStore.read(applicationContext, usina))
            ?.let { it.getString("base") to it.getString("token") }
        if (api != null && runCatching { CemigNativeAccess.validateBase(api.first, preview) }.isFailure) return Result.failure()
        val buscarAcesso = {
            val (base, token) = api ?: error("Usina sem acesso autorizado")
            CemigNativeAccess.load(base, token, usina, preview)
        }
        val captchaNonce = java.util.UUID.randomUUID().toString()
        var captchaSolicitado = false
        val io = Executors.newSingleThreadExecutor()
        // Mesmo login e detector de reCAPTCHA já validados no rateio de produção.
        val login = script("rateio-login.js")
        val detectorCaptcha = script("rateio-captcha.js")

        val navegacao = script("falta-de-luz-navegacao.js")
        val conferencia = script("falta-de-luz-conferencia.js")
        val estado = AtomicReference("TEMPO_ESGOTADO")
        val finalizado = CountDownLatch(1)
        val verificacao = id.toString()
        val manualPedido = java.util.concurrent.atomic.AtomicBoolean(false)
        fun concluir(valor: String) {
            if (finalizado.count == 0L) return
            estado.set(valor)
            finalizado.countDown()
        }

        main.post {
            if (isStopped || finalizado.count == 0L) return@post
            try {
                // MutableContextWrapper: a mesma sessão pode ir para a tela de verificação manual.
                val web = WebView(android.content.MutableContextWrapper(applicationContext))
                browser = web
                web.settings.javaScriptEnabled = true
                web.settings.domStorageEnabled = true
                web.settings.allowFileAccess = false
                web.settings.allowContentAccess = false
                var acesso: JSONObject? = null
                lateinit var resolverCaptcha: (JSONObject) -> Unit
                lateinit var continuar: () -> Unit
                // CapMonster falhou: avisa o gerador, que resolve o CAPTCHA nesta mesma sessão; a conferência continua.
                fun pedirAjuda() {
                    if (manualPedido.compareAndSet(false, true)) {
                        android.util.Log.w("CemigFaltaDeLuz", "CAPTCHA sem solução automática; aguardando o gerador")
                        CemigVerificacaoManual.pedir(applicationContext, verificacao, web,
                            "Falta de energia · verificação necessária",
                            "Toque para resolver o CAPTCHA e entrar na Cemig. A conferência continua depois.")
                    }
                    main.postDelayed({ continuar() }, 1500)
                }
                web.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                        request.isForMainFrame && !portalCemig(request.url) && !loginCemig(request.url)

                    // Portal da Cemig fora do ar (ex.: 522 do Cloudflare): encerra em vez de esperar 4 min.
                    override fun onReceivedHttpError(view: WebView, request: WebResourceRequest,
                        response: android.webkit.WebResourceResponse) {
                        if (request.isForMainFrame && response.statusCode >= 500 && browser === web) {
                            android.util.Log.w("CemigFaltaDeLuz", "Portal Cemig respondeu HTTP ${response.statusCode}")
                            concluir("PORTAL_CEMIG_FORA_DO_AR")
                        }
                    }

                    override fun onReceivedError(view: WebView, request: WebResourceRequest,
                        error: android.webkit.WebResourceError) {
                        if (request.isForMainFrame && browser === web) {
                            android.util.Log.w("CemigFaltaDeLuz", "Portal Cemig inacessível (${error.errorCode})")
                            concluir("PORTAL_CEMIG_INACESSIVEL")
                        }
                    }
                }
                fun verificar() {
                    if (isStopped || finalizado.count == 0L || browser !== web) return
                    val pagina = web.url?.let(Uri::parse)
                    if (pagina != null && loginCemig(pagina)) {
                        val credencial = acesso
                        if (credencial == null) {
                            io.execute {
                                val carregado = runCatching(buscarAcesso).getOrNull()
                                main.post atualizarAcesso@{
                                    if (isStopped || finalizado.count == 0L || browser !== web) return@atualizarAcesso
                                    if (carregado == null) concluir("COFRE_INDISPONIVEL")
                                    else {
                                        acesso = carregado
                                        verificar()
                                    }
                                }
                            }
                            return
                        }
                        web.evaluateJavascript(injetarAcesso(login, credencial)) { resposta ->
                            if (isStopped || finalizado.count == 0L || browser !== web) return@evaluateJavascript
                            when (decodificar(resposta)) {
                                "VERIFICACAO", "VERIFICACAO_EXPIRADA" -> pedirAjuda()
                                // Usuário e senha já preenchidos: chama o CapMonster nesta sessão (uma tentativa).
                                "CAPTCHA" -> if (captchaSolicitado) pedirAjuda() else {
                                    captchaSolicitado = true
                                    resolverCaptcha(credencial)
                                }
                                else -> main.postDelayed({ verificar() }, 750)
                            }
                        }
                        return
                    }
                    if (pagina == null || !portalCemig(pagina)) {
                        main.postDelayed({ verificar() }, 750)
                        return
                    }
                    if (manualPedido.get()) CemigVerificacaoManual.encerrar(applicationContext, verificacao)
                    val config = JSONObject().put("uc", uc)
                    web.evaluateJavascript(injetar(navegacao, config)) { resposta ->
                        if (isStopped || finalizado.count == 0L || browser !== web) return@evaluateJavascript
                        val status = decodificar(resposta)
                        if (status != "FORMULARIO_OU_REVISAO") {
                            main.postDelayed({ verificar() }, 750)
                            return@evaluateJavascript
                        }
                        // Telefone e observação são fixos e fictícios nesta conferência.
                        config.put("telefone", "31999999999")
                            .put("descricao", "Conferência técnica sem envio.")
                            .put("situacoes", org.json.JSONArray().put("NAO_SEI_INFORMAR"))
                            .put("caminhoFormulario", pagina.path)
                        web.evaluateJavascript(injetar(conferencia, config)) conferirFormulario@{ retorno ->
                            if (isStopped || finalizado.count == 0L || browser !== web) return@conferirFormulario
                            val resultado = decodificar(retorno)
                            if (resultado == "AGUARDANDO_REVISAO") main.postDelayed({ verificar() }, 750)
                            else concluir(resultado)
                        }
                    }
                }
                continuar = { verificar() }
                resolverCaptcha = resolver@{ credencial ->
                    val (base, token) = api ?: return@resolver pedirAjuda()
                    web.evaluateJavascript(detectorCaptcha) { bruto ->
                        if (isStopped || finalizado.count == 0L || browser !== web) return@evaluateJavascript
                        val desafio = runCatching { JSONObject(JSONTokener(bruto).nextValue() as String) }.getOrNull()
                        if (desafio == null || desafio.optBoolean("manual")) {
                            android.util.Log.w("CemigFaltaDeLuz", "CapMonster: desafio não identificado " +
                                (desafio?.optString("motivo") ?: "SEM_DESAFIO"))
                            pedirAjuda()
                            return@evaluateJavascript
                        }
                        android.util.Log.i("CemigFaltaDeLuz", "CapMonster: resolvendo " + desafio.optString("tipo"))
                        io.execute {
                            val solucao = runCatching {
                                CemigNativeAccess.solve(base, token, usina, preview, captchaNonce, desafio) {
                                    !isStopped && finalizado.count > 0L
                                }
                            }.onFailure {
                                android.util.Log.w("CemigFaltaDeLuz", "CapMonster: falha " + (it.message ?: "SEM_RESULTADO"))
                            }.getOrNull()
                            main.post aplicar@{
                                if (isStopped || finalizado.count == 0L || browser !== web) return@aplicar
                                if (solucao == null) {
                                    pedirAjuda()
                                    return@aplicar
                                }
                                android.util.Log.i("CemigFaltaDeLuz", "CapMonster: token recebido; enviando login")
                                web.evaluateJavascript(
                                    aplicarToken(desafio.getString("websiteURL"), solucao) + injetarAcesso(login, credencial),
                                ) { main.postDelayed({ verificar() }, 750) }
                            }
                        }
                    }
                }
                web.loadUrl(inicio.toString())
                main.postDelayed({ verificar() }, 750)
            } catch (_: Exception) {
                concluir("NAVEGADOR_INDISPONIVEL")
            }
        }

        try {
            // Inclui até ~2 min de espera pela resposta do CapMonster.
            // Com verificação manual pedida, espera até 15 min pelo gerador.
            if (!finalizado.await(240, TimeUnit.SECONDS) && manualPedido.get()) finalizado.await(900, TimeUnit.SECONDS)
            val resultado = if (manualPedido.get() && estado.get() == "TEMPO_ESGOTADO") "AGUARDANDO_VERIFICACAO" else estado.get()
            if (resultado == "AGUARDANDO_VERIFICACAO") avisarVerificacao()
            return Result.success(workDataOf("estado" to resultado))
        } finally {
            finalizado.countDown()
            io.shutdownNow()
            main.post { CemigVerificacaoManual.encerrar(applicationContext, verificacao); fechar() }
        }
    }

    override fun onStopped() {
        main.post { CemigVerificacaoManual.encerrar(applicationContext, id.toString()); fechar() }
        super.onStopped()
    }

    private fun fechar() {
        if (browser != null) CookieManager.getInstance().flush()
        browser?.stopLoading()
        browser?.destroy()
        browser = null
    }

    private fun avisarVerificacao() {
        val context = applicationContext
        val manager = context.getSystemService(NotificationManager::class.java)
        if (!manager.areNotificationsEnabled()) return
        val canal = "cemig-falta-energia-intervencao"
        manager.createNotificationChannel(NotificationChannel(
            canal, "Verificação da Cemig", NotificationManager.IMPORTANCE_HIGH,
        ))
        val abrirApp = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
        val abrir = PendingIntent.getActivity(context, 0, abrirApp, PendingIntent.FLAG_IMMUTABLE)
        val aviso = NotificationCompat.Builder(context, canal)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("A Cemig precisa da sua verificação")
            .setContentText("Abra Falta de energia no Gerador para continuar.")
            .setContentIntent(abrir)
            .setAutoCancel(true)
            .build()
        manager.notify(7021, aviso)
    }

    private fun script(nome: String): String =
        applicationContext.assets.open("cemig-$nome").bufferedReader().use { it.readText() }

    private fun injetar(codigo: String, config: JSONObject): String =
        codigo.replace("__ANDRADE_CONFIG__", config.toString())

    private fun decodificar(resposta: String?): String =
        runCatching { JSONTokener(resposta ?: "null").nextValue() as? String }.getOrNull() ?: "SEM_RESPOSTA"

    companion object {
        private val sessoes = java.util.concurrent.ConcurrentHashMap<java.util.UUID, Pair<String, String>>()
        /** Preenche o g-recaptcha-response e chama o callback do widget, só na página do desafio. */
        internal fun aplicarToken(paginaDesafio: String, token: String): String =
            "(function(token){if(location.origin+location.pathname!==" + JSONObject.quote(paginaDesafio) + ")return;" +
                "document.querySelectorAll('textarea[name=\"g-recaptcha-response\"]').forEach(function(f){f.value=token;" +
                "f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}));});" +
                "var w=document.querySelector('[data-callback]'),n=w&&w.dataset.callback;" +
                "if(n&&/^[a-zA-Z_\$][\\w\$]*\$/.test(n)&&typeof window[n]==='function')window[n](token);})(" +
                JSONObject.quote(token) + ");"

        internal fun injetarAcesso(codigo: String, acesso: JSONObject): String =
            codigo.replace("__ANDRADE_ACCESS__", acesso.toString())

        internal fun loginCemig(uri: Uri): Boolean =
            uri.scheme == "https" && uri.host in setOf("atende.cemig.com.br", "www.atende.cemig.com.br") &&
                uri.userInfo == null && uri.port in setOf(-1, 443) &&
                uri.path?.trimEnd('/')?.lowercase() in setOf("", "/login")
        internal fun portalCemig(uri: Uri): Boolean =
            uri.scheme == "https" && uri.host in setOf("atendimento.cemig.com.br", "www.atendimento.cemig.com.br") &&
                uri.userInfo == null && uri.port in setOf(-1, 443) && uri.path?.startsWith("/portal/") == true

        fun agendar(context: Context, inicio: String, uc: String, usina: String, api: String, token: String): java.util.UUID {
            val request = OneTimeWorkRequestBuilder<CemigFaltaDeLuzConferenciaWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setInputData(workDataOf("inicio" to inicio, "uc" to uc, "usina" to usina))
                .build()
            sessoes.clear()
            sessoes[request.id] = api to token
            WorkManager.getInstance(context).enqueueUniqueWork(
                "cemig-falta-de-luz-conferencia",
                ExistingWorkPolicy.REPLACE,
                request,
            )
            return request.id
        }
    }
}
