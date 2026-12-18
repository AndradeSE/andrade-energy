package br.com.andradeenergy.cemig

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import javax.net.ssl.HttpsURLConnection

/**
 * Confere na Cemig, a partir do vencimento, se as contas pagas direto à concessionária
 * (UC no nome do gerador, sem parcela da usina) foram quitadas. Só lê o Histórico de contas.
 */
class CemigQuitacaoWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    private val main = Handler(Looper.getMainLooper())
    private var browser: WebView? = null
    @Volatile private var emCurso: CountDownLatch? = null
    private var desfecho = "A Cemig está ocupada com outra tarefa. A conferência continua em segundo plano."
    private class Alvo(val usina: String, val token: String, val faturas: List<JSONObject>)

    override fun doWork(): Result {
        val pacote = applicationContext.packageName
        if (pacote !in setOf("com.andradese.energy.gerador", "com.andradese.energy.gerador.preview")) return Result.failure()
        val preview = pacote.endsWith(".preview")
        val usina = inputData.getString("usina")?.takeIf { it.matches(Regex("[a-zA-Z0-9_-]{1,128}")) } ?: return Result.failure()
        val salvo = runCatching { CemigAutomationStore.readQuitacao(applicationContext, usina) ?: CemigAutomationStore.read(applicationContext, usina) }
            .getOrNull() ?: return Result.success()
        // Mesma sessão (cookies) do envio do rateio: espera ele terminar.
        // "Conferir agora" substitui a conferência anterior, que leva um instante para soltar a sessão.
        try {
            var tentativas = 0
            while (!CemigAutomationWorker.portalBusy.compareAndSet(false, true)) {
                if (isStopped || ++tentativas > 20) return Result.retry()
                Thread.sleep(500)
            }
            try { return conferir(usina, salvo, preview) } finally { CemigAutomationWorker.portalBusy.set(false) }
        } finally {
            // Sempre encerra a tela de acompanhamento, inclusive quando não há conta a conferir.
            val texto = desfecho
            main.post { CemigAutomationWorker.readingWatchers.remove(chaveAcompanhamento(usina))?.invoke(null, texto) }
        }
    }

    private fun conferir(usina: String, salvo: JSONObject, preview: Boolean): Result {
        val base = salvo.getString("base")
        val token = salvo.getString("token")
        if (runCatching { CemigNativeAccess.validateBase(base, preview) }.isFailure) return Result.failure()

        val pendentes = runCatching { api(base, token, "/usinas/$usina/cemig-quitacao/pendentes") }
            .onFailure { Log.w(TAG, "Pendentes indisponíveis: ${it.message}") }
            .getOrNull()?.optJSONArray("faturas")
        if (pendentes == null) {
            desfecho = "Não foi possível consultar as contas no Gerador. A conferência tenta de novo em segundo plano."
            return Result.retry()
        }
        if (pendentes.length() == 0) {
            desfecho = "Nenhuma conta da Cemig para conferir hoje."
            return Result.success(workDataOf("estado" to "SEM_PENDENTES"))
        }
        val manual = inputData.getBoolean("manual", false)
        val jaConferidas = if (manual) emptySet() else conferidasHoje()
        val proprias = lista(pendentes)
        if (proprias.all { it.optString("id") in jaConferidas }) return Result.success(workDataOf("estado" to "JA_CONFERIDAS"))
        // Um só login no dia: aproveita a sessão para as contas pendentes das outras usinas deste aparelho.
        // Só são baixadas as UCs que aparecem nesta conta da Cemig; as demais ficam para a conferência da própria usina.
        val alvos = listOf(Alvo(usina, token, proprias)) + CemigAutomationStore.usinasQuitacao(applicationContext)
            .filter { it != usina }.take(20).mapNotNull { outra ->
                runCatching {
                    val acessoOutra = CemigAutomationStore.readQuitacao(applicationContext, outra)
                        ?: CemigAutomationStore.read(applicationContext, outra)
                    if (acessoOutra == null || acessoOutra.getString("base") != base) null
                    else {
                        val tokenOutra = acessoOutra.getString("token")
                        val faturas = lista(api(base, tokenOutra, "/usinas/$outra/cemig-quitacao/pendentes").optJSONArray("faturas") ?: JSONArray())
                            .filter { it.optString("id") !in jaConferidas }
                        if (faturas.isEmpty()) null else Alvo(outra, tokenOutra, faturas)
                    }
                }.getOrNull()
            }
        val ucs = JSONArray(alvos.flatMap { it.faturas }.map { ucDe(it) }.filter { it.length in 6..20 }.distinct())
        desfecho = "Não foi possível ler as contas na Cemig. Nenhuma conta foi alterada."
        Log.i(TAG, "Conferindo ${alvos.sumOf { it.faturas.size }} conta(s) Cemig de ${ucs.length()} UC(s) em ${alvos.size} usina(s)")

        // Como rateio e leituras: sem serviço em primeiro plano, o Android encerra a conferência
        // (e apaga o aviso do CAPTCHA) quando o usuário abre a barra de notificações.
        runCatching { emPrimeiroPlano() }.onFailure { Log.w(TAG, "Sem primeiro plano: ${it.javaClass.simpleName}") }

        val login = script("rateio-login.js")
        val detectorCaptcha = script("rateio-captcha.js")
        val consulta = script("quitacao.js").replace("__ANDRADE_CONFIG__", JSONObject().put("ucs", ucs).toString())
        val io = Executors.newSingleThreadExecutor()
        val captchaNonce = java.util.UUID.randomUUID().toString()
        var captchaSolicitado = false
        val estado = AtomicReference("TEMPO_ESGOTADO")
        val leitura = AtomicReference<JSONObject?>(null)
        val finalizado = CountDownLatch(1)
        emCurso = finalizado
        val acompanhamento = chaveAcompanhamento(usina)
        fun concluir(valor: String) {
            if (finalizado.count == 0L) return
            estado.set(valor)
            finalizado.countDown()
        }
        val ativo = { !isStopped && finalizado.count > 0L }
        val verificacao = id.toString()
        val manualPedido = java.util.concurrent.atomic.AtomicBoolean(false)

        main.post {
            if (!ativo()) return@post
            try {
                // MutableContextWrapper: a mesma sessão pode ir para a tela de verificação manual.
                val web = WebView(android.content.MutableContextWrapper(applicationContext))
                browser = web
                web.settings.javaScriptEnabled = true
                web.settings.domStorageEnabled = true
                web.settings.allowFileAccess = false
                web.settings.allowContentAccess = false
                var acesso: JSONObject? = null
                web.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                        // Sem sessão, o portal passa por /Login/LogoffSuperTela antes do formulário de login.
                        request.isForMainFrame && !paginaCemig(request.url)

                    // Captura desde o início as consultas que o próprio portal faz ao abrir a conta.
                    override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                        val pagina = url?.let(Uri::parse) ?: return
                        if (ativo() && browser === view && CemigFaltaDeLuzConferenciaWorker.portalCemig(pagina)) view.evaluateJavascript(consulta, null)
                    }

                    override fun onReceivedHttpError(view: WebView, request: WebResourceRequest,
                        response: android.webkit.WebResourceResponse) {
                        if (request.isForMainFrame && response.statusCode >= 500 && browser === web) concluir("PORTAL_CEMIG_FORA_DO_AR")
                    }

                    override fun onReceivedError(view: WebView, request: WebResourceRequest,
                        error: android.webkit.WebResourceError) {
                        if (request.isForMainFrame && browser === web) concluir("PORTAL_CEMIG_INACESSIVEL")
                    }
                }
                lateinit var verificar: () -> Unit
                var voltouAoLogin = false
                // CapMonster falhou: avisa o gerador, que resolve o CAPTCHA nesta mesma sessão; a conferência continua.
                // Acompanhando no app, o CAPTCHA já está na tela; o aviso só sai se a tela for fechada.
                var avisado = false
                fun pedirAjuda() {
                    if (!manualPedido.getAndSet(true)) Log.w(TAG, "CAPTCHA sem solução automática; aguardando o gerador")
                    if (!avisado && !CemigAutomationWorker.readingWatchers.containsKey(acompanhamento)) {
                        avisado = true
                        CemigVerificacaoManual.pedir(applicationContext, verificacao, web,
                            "Contas Cemig · verificação necessária",
                            "Toque para resolver o CAPTCHA e entrar na Cemig. A conferência das contas pagas continua depois.")
                    }
                    main.postDelayed({ verificar() }, 1500)
                }
                fun resolverCaptcha(credencial: JSONObject) {
                    web.evaluateJavascript(detectorCaptcha) { bruto ->
                        if (!ativo() || browser !== web) return@evaluateJavascript
                        val desafio = runCatching { JSONObject(JSONTokener(bruto).nextValue() as String) }.getOrNull()
                        if (desafio == null || desafio.optBoolean("manual")) return@evaluateJavascript pedirAjuda()
                        io.execute {
                            val solucao = runCatching {
                                CemigNativeAccess.solve(base, token, usina, preview, captchaNonce, desafio, ativo)
                            }.onFailure { Log.w(TAG, "CapMonster: falha ${it.message}") }.getOrNull()
                            main.post aplicar@{
                                if (!ativo() || browser !== web) return@aplicar
                                if (solucao == null) return@aplicar pedirAjuda()
                                Log.i(TAG, "CapMonster: token recebido; enviando login")
                                web.evaluateJavascript(
                                    CemigFaltaDeLuzConferenciaWorker.aplicarToken(desafio.getString("websiteURL"), solucao) +
                                        CemigFaltaDeLuzConferenciaWorker.injetarAcesso(login, credencial),
                                ) { main.postDelayed({ verificar() }, 750) }
                            }
                        }
                    }
                }
                verificar = verificar@{
                    if (!ativo() || browser !== web) return@verificar
                    if (!web.isAttachedToWindow) CemigAutomationWorker.readingWatchers[acompanhamento]?.invoke(web, null)
                    val pagina = web.url?.let(Uri::parse)
                    if (pagina != null && CemigFaltaDeLuzConferenciaWorker.loginCemig(pagina)) {
                        val credencial = acesso
                        if (credencial == null) {
                            io.execute {
                                val carregado = runCatching { CemigNativeAccess.load(base, token, usina, preview) }.getOrNull()
                                main.post {
                                    if (!ativo() || browser !== web) return@post
                                    if (carregado == null) concluir("COFRE_INDISPONIVEL") else { acesso = carregado; verificar() }
                                }
                            }
                            return@verificar
                        }
                        web.evaluateJavascript(CemigFaltaDeLuzConferenciaWorker.injetarAcesso(login, credencial)) { resposta ->
                            if (!ativo() || browser !== web) return@evaluateJavascript
                            when (decodificar(resposta)) {
                                "VERIFICACAO", "VERIFICACAO_EXPIRADA" -> pedirAjuda()
                                "CAPTCHA" -> if (captchaSolicitado) pedirAjuda() else {
                                    captchaSolicitado = true
                                    resolverCaptcha(credencial)
                                }
                                else -> main.postDelayed({ verificar() }, 750)
                            }
                        }
                        return@verificar
                    }
                    if (pagina == null || !CemigFaltaDeLuzConferenciaWorker.portalCemig(pagina)) {
                        main.postDelayed({ verificar() }, 1000)
                        return@verificar
                    }
                    if (avisado) {
                        avisado = false
                        CemigVerificacaoManual.encerrar(applicationContext, verificacao)
                    }
                    web.evaluateJavascript(consulta) { resposta ->
                        if (!ativo() || browser !== web) return@evaluateJavascript
                        val status = decodificar(resposta)
                        when {
                            status.startsWith("RESULTADO:") -> {
                                leitura.set(runCatching { JSONObject(status.removePrefix("RESULTADO:")) }.getOrNull())
                                concluir(if (leitura.get() == null) "RESULTADO_INVALIDO" else "LIDO")
                            }
                            status == "SEM_SESSAO" -> if (voltouAoLogin) {
                                Log.w(TAG, "A sessão da Cemig não abriu após o login")
                                concluir("SESSAO_CEMIG_INDISPONIVEL")
                            } else {
                                voltouAoLogin = true
                                web.loadUrl(LOGIN)
                                main.postDelayed({ verificar() }, 3000)
                            }
                            status.startsWith("ERRO:") -> {
                                Log.w(TAG, "Histórico de contas: $status")
                                concluir("HISTORICO_INDISPONIVEL")
                            }
                            else -> main.postDelayed({ verificar() }, 1500)
                        }
                    }
                }
                web.loadUrl(LOGIN)
                main.postDelayed({ verificar() }, 1500)
            } catch (_: Exception) {
                concluir("NAVEGADOR_INDISPONIVEL")
            }
        }

        try {
            // Com verificação manual pedida, espera até 15 min pelo gerador.
            if (!finalizado.await(240, TimeUnit.SECONDS) && manualPedido.get()) finalizado.await(900, TimeUnit.SECONDS)
            if (leitura.get() == null && !isStopped) avisarSemConferencia()
            val resultado = leitura.get()
            Log.i(TAG, "Conferência: ${estado.get()} (${resultado?.optJSONArray("contas")?.length() ?: 0} conta(s) lidas)")
            if (resultado == null) return Result.success(workDataOf("estado" to estado.get()))
            val contas = lista(resultado.optJSONArray("contas") ?: JSONArray())
            val semLeitura = textos(resultado.optJSONArray("semSite")) + textos(resultado.optJSONArray("naoLidas"))
            var quitadas = 0
            var falhou = false
            var lidas = 0
            for (alvo in alvos) {
                val ucsDoAlvo = alvo.faturas.map { ucDe(it) }.toSet()
                val conferidas = alvo.faturas.filter { ucDe(it) !in semLeitura }
                if (conferidas.isEmpty()) continue
                val baixa = runCatching {
                    api(base, alvo.token, "/usinas/${alvo.usina}/cemig-quitacao", JSONObject()
                        .put("contas", JSONArray(contas.filter { ucDe(it) in ucsDoAlvo }))
                        .put("ucsSemCadastro", JSONArray(ucsDoAlvo.filter { it in semLeitura })))
                }.onFailure { Log.w(TAG, "Baixa não registrada: ${it.message}") }.getOrNull()
                if (baixa == null) { falhou = true; continue }
                quitadas += baixa.optInt("quitadas")
                lidas += conferidas.size
                marcarConferidas(conferidas.map { it.optString("id") })
            }
            val faltaram = alvos.first().faturas.count { ucDe(it) in semLeitura }
            Log.i(TAG, "Contas conferidas: $lidas; quitadas na Cemig: $quitadas; sem leitura nesta usina: $faltaram")
            desfecho = if (falhou) "As contas foram lidas, mas a baixa não foi registrada. Ela tenta de novo em segundo plano."
                else "Conferência concluída: $lidas conta(s) conferida(s), $quitadas paga(s) na Cemig." +
                    if (faltaram > 0) " $faltaram conta(s) desta usina não puderam ser lidas." else ""
            if (falhou) return Result.retry()
            return Result.success(workDataOf("estado" to "LIDO", "quitadas" to quitadas))
        } finally {
            finalizado.countDown()
            io.shutdownNow()
            emCurso = null
            if (isStopped) desfecho = "A conferência foi interrompida. Toque em Conferir agora para tentar de novo."
            val texto = desfecho
            main.post {
                CemigAutomationWorker.readingWatchers.remove(acompanhamento)?.invoke(null, texto)
                CemigVerificacaoManual.encerrar(applicationContext, verificacao)
                fechar()
            }
        }
    }

    private fun lista(valores: JSONArray) = (0 until valores.length()).mapNotNull { valores.optJSONObject(it) }
    private fun textos(valores: JSONArray?) = (0 until (valores?.length() ?: 0)).map { valores!!.optString(it) }.toSet()
    private fun ucDe(conta: JSONObject) = conta.optString("uc").filter(Char::isDigit).trimStart('0')

    // Contas já lidas hoje não provocam outro login automático; "Conferir agora" sempre confere de novo.
    private fun conferidasHoje(): Set<String> {
        val prefs = applicationContext.getSharedPreferences(CONFERIDAS, Context.MODE_PRIVATE)
        return if (prefs.getString("dia", "") == hoje()) prefs.getStringSet("faturas", emptySet())!!.toSet() else emptySet()
    }
    private fun marcarConferidas(ids: List<String>) {
        val todas = conferidasHoje() + ids.filter(String::isNotBlank)
        applicationContext.getSharedPreferences(CONFERIDAS, Context.MODE_PRIVATE).edit()
            .putString("dia", hoje()).putStringSet("faturas", todas).commit()
    }
    private fun hoje() = java.time.LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo")).toString()

    private fun emPrimeiroPlano() {
        val canal = "cemig-conferencia"
        applicationContext.getSystemService(android.app.NotificationManager::class.java).createNotificationChannel(
            android.app.NotificationChannel(canal, "Conferência da Cemig", android.app.NotificationManager.IMPORTANCE_LOW))
        val aviso = android.app.Notification.Builder(applicationContext, canal)
            .setSmallIcon(android.R.drawable.ic_popup_sync).setContentTitle("Contas Cemig")
            .setContentText("Conferindo as contas pagas na Cemig.").setOngoing(true).build()
        val info = if (android.os.Build.VERSION.SDK_INT >= 29)
            androidx.work.ForegroundInfo(7896, aviso, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        else androidx.work.ForegroundInfo(7896, aviso)
        setForegroundAsync(info).get()
    }

    private fun avisarSemConferencia() {
        CemigVerificacaoManual.avisar(applicationContext, "Contas Cemig", "A conferência das contas pagas não terminou. Ela tenta de novo amanhã.")
    }

    override fun onStopped() {
        // Solta a espera: sem isso a sessão da Cemig fica reservada por até 19 min e toda nova tentativa volta à fila.
        emCurso?.countDown()
        main.post { CemigVerificacaoManual.encerrar(applicationContext, id.toString()); fechar() }
        super.onStopped()
    }

    private fun fechar() {
        if (browser != null) CookieManager.getInstance().flush()
        browser?.stopLoading()
        browser?.destroy()
        browser = null
    }

    private fun script(nome: String): String =
        applicationContext.assets.open("cemig-$nome").bufferedReader().use { it.readText() }

    private fun decodificar(resposta: String?): String =
        runCatching { JSONTokener(resposta ?: "null").nextValue() as? String }.getOrNull() ?: "SEM_RESPOSTA"

    /** Somente as duas rotas de quitação da API Andrade validada pelo cofre. */
    private fun api(base: String, token: String, caminho: String, corpo: JSONObject? = null): JSONObject {
        require(caminho.matches(Regex("/usinas/[a-zA-Z0-9_-]{1,128}/cemig-quitacao(/pendentes)?")))
        require(token.isNotBlank() && !token.contains('\n') && !token.contains('\r'))
        val c = URL(base + caminho).openConnection() as HttpsURLConnection
        return try {
            c.instanceFollowRedirects = false
            c.requestMethod = if (corpo == null) "GET" else "POST"
            c.connectTimeout = 20000
            c.readTimeout = 30000
            c.setRequestProperty("Authorization", "Bearer $token")
            c.setRequestProperty("Content-Type", "application/json")
            if (corpo != null) {
                c.doOutput = true
                c.outputStream.use { it.write(corpo.toString().toByteArray(Charsets.UTF_8)) }
            }
            check(c.responseCode == 200) { "HTTP_${c.responseCode}" }
            val bytes = c.inputStream.use { it.readBytes() }
            require(bytes.size < 200_000)
            JSONObject(String(bytes, Charsets.UTF_8))
        } finally {
            c.disconnect()
        }
    }

    companion object {
        private const val TAG = "CemigQuitacao"
        private const val CONFERIDAS = "cemig_quitacao_conferidas"
        private const val LOGIN = "https://atende.cemig.com.br/Login"

        private fun paginaCemig(uri: Uri): Boolean =
            uri.scheme == "https" && uri.userInfo == null && uri.port in setOf(-1, 443) &&
                uri.host in setOf("atende.cemig.com.br", "www.atende.cemig.com.br",
                    "atendimento.cemig.com.br", "www.atendimento.cemig.com.br")

        fun nome(usina: String) = "cemig-quitacao-$usina"
        fun chaveAcompanhamento(usina: String) = "quitacao:$usina"

        /** Primeira janela às 12h de Brasília. A API filtra pelo vencimento da Andrade. */
        fun garantirDiario(context: Context, usina: String) {
            val agora = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("America/Sao_Paulo"))
            val inicio = (agora.clone() as java.util.Calendar).apply {
                set(java.util.Calendar.HOUR_OF_DAY, 12)
                set(java.util.Calendar.MINUTE, 0)
                set(java.util.Calendar.SECOND, 0)
                set(java.util.Calendar.MILLISECOND, 0)
            }
            if (inicio.before(agora)) inicio.add(java.util.Calendar.DAY_OF_MONTH, 1)
            val atraso = inicio.timeInMillis - agora.timeInMillis
            val trabalho = PeriodicWorkRequestBuilder<CemigQuitacaoWorker>(24, TimeUnit.HOURS)
                .setInitialDelay(atraso, TimeUnit.MILLISECONDS)
                .setInputData(workDataOf("usina" to usina))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            val manager = WorkManager.getInstance(context)
            manager.cancelUniqueWork(nome(usina))
            manager.enqueueUniquePeriodicWork(nome(usina) + "-meio-dia", ExistingPeriodicWorkPolicy.KEEP, trabalho)
        }

        /** Botão "Conferir agora": substitui uma conferência anterior que ainda esteja na fila. */
        fun conferirAgora(context: Context, usina: String) {
            val agora = androidx.work.OneTimeWorkRequestBuilder<CemigQuitacaoWorker>()
                .setInputData(workDataOf("usina" to usina, "manual" to true))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("${nome(usina)}-agora", androidx.work.ExistingWorkPolicy.REPLACE, agora)
        }

        fun agendar(context: Context, usina: String) {
            garantirDiario(context, usina)
            // Também confere logo ao abrir o app (renovação do token), sem esperar o ciclo diário.
            val agora = androidx.work.OneTimeWorkRequestBuilder<CemigQuitacaoWorker>()
                .setInputData(workDataOf("usina" to usina))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("${nome(usina)}-agora", androidx.work.ExistingWorkPolicy.KEEP, agora)
        }

        fun cancelar(context: Context, usina: String) {
            WorkManager.getInstance(context).cancelUniqueWork(nome(usina))
            WorkManager.getInstance(context).cancelUniqueWork(nome(usina) + "-meio-dia")
            WorkManager.getInstance(context).cancelUniqueWork("${nome(usina)}-agora")
        }
    }
}

/** Leva a sessão do worker para a tela de verificação (mesmo mecanismo da leitura/rateio). */
object CemigVerificacaoManual {
    private const val CANAL = "cemig-verificacao"
    internal const val TEXTO = "andradeVerificacaoTexto"

    fun pedir(context: Context, chave: String, web: WebView, titulo: String, mensagem: String) {
        CemigAutomationWorker.readingVerifications[chave] = web
        val manager = context.getSystemService(android.app.NotificationManager::class.java)
        manager.createNotificationChannel(android.app.NotificationChannel(CANAL, "Verificação da Cemig",
            android.app.NotificationManager.IMPORTANCE_HIGH))
        val intent = android.content.Intent(context, CemigReadingVerificationActivity::class.java)
            .setData(Uri.parse("andrade-cemig-verification://manual/$chave"))
            .putExtra(CemigAutomationWorker.READING_VERIFICATION, chave)
            .putExtra(TEXTO, "Cemig · $titulo\nResolva o CAPTCHA e toque em Entrar. A automação continua nesta sessão.")
        val abrir = android.app.PendingIntent.getActivity(context, chave.hashCode(), intent,
            android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)
        manager.notify("cemig-manual-$chave", 7895, android.app.Notification.Builder(context, CANAL)
            .setSmallIcon(android.R.drawable.ic_dialog_alert).setContentTitle(titulo).setContentText(mensagem)
            .setStyle(android.app.Notification.BigTextStyle().bigText(mensagem)).setContentIntent(abrir).setAutoCancel(true).build())
    }

    fun encerrar(context: Context, chave: String) {
        CemigAutomationWorker.readingVerifications.remove(chave)?.let { view ->
            (view.parent as? android.view.ViewGroup)?.removeView(view)
            (view.context as? android.content.MutableContextWrapper)?.baseContext = context.applicationContext
        }
        context.getSystemService(android.app.NotificationManager::class.java).cancel("cemig-manual-$chave", 7895)
    }

    fun avisar(context: Context, titulo: String, mensagem: String) {
        val manager = context.getSystemService(android.app.NotificationManager::class.java)
        manager.createNotificationChannel(android.app.NotificationChannel(CANAL, "Verificação da Cemig",
            android.app.NotificationManager.IMPORTANCE_HIGH))
        val abrir = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
        manager.notify(titulo.hashCode(), android.app.Notification.Builder(context, CANAL)
            .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(titulo).setContentText(mensagem)
            .setStyle(android.app.Notification.BigTextStyle().bigText(mensagem))
            .setContentIntent(android.app.PendingIntent.getActivity(context, 0, abrir, android.app.PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true).build())
    }
}
