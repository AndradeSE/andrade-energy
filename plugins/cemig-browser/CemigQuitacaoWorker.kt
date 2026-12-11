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

    override fun doWork(): Result {
        val pacote = applicationContext.packageName
        if (pacote !in setOf("com.andradese.energy.gerador", "com.andradese.energy.gerador.preview")) return Result.failure()
        val preview = pacote.endsWith(".preview")
        val usina = inputData.getString("usina")?.takeIf { it.matches(Regex("[a-zA-Z0-9_-]{1,128}")) } ?: return Result.failure()
        val salvo = runCatching { CemigAutomationStore.read(applicationContext, usina) }.getOrNull() ?: return Result.success()
        val base = salvo.getString("base")
        val token = salvo.getString("token")
        if (runCatching { CemigNativeAccess.validateBase(base, preview) }.isFailure) return Result.failure()

        val pendentes = runCatching { api(base, token, "/usinas/$usina/cemig-quitacao/pendentes") }
            .onFailure { Log.w(TAG, "Pendentes indisponíveis: ${it.message}") }
            .getOrNull()?.optJSONArray("faturas") ?: return Result.retry()
        if (pendentes.length() == 0) return Result.success(workDataOf("estado" to "SEM_PENDENTES"))
        val ucs = JSONArray()
        for (i in 0 until pendentes.length()) {
            val uc = pendentes.getJSONObject(i).optString("uc").filter(Char::isDigit)
            if (uc.length in 6..20) ucs.put(uc)
        }
        Log.i(TAG, "Conferindo ${pendentes.length()} conta(s) Cemig de ${ucs.length()} UC(s)")

        val login = script("rateio-login.js")
        val detectorCaptcha = script("rateio-captcha.js")
        val consulta = script("quitacao.js").replace("__ANDRADE_CONFIG__", JSONObject().put("ucs", ucs).toString())
        val io = Executors.newSingleThreadExecutor()
        val captchaNonce = java.util.UUID.randomUUID().toString()
        var captchaSolicitado = false
        val estado = AtomicReference("TEMPO_ESGOTADO")
        val leitura = AtomicReference<JSONObject?>(null)
        val finalizado = CountDownLatch(1)
        fun concluir(valor: String) {
            if (finalizado.count == 0L) return
            estado.set(valor)
            finalizado.countDown()
        }
        val ativo = { !isStopped && finalizado.count > 0L }

        main.post {
            if (!ativo()) return@post
            try {
                val web = WebView(applicationContext)
                browser = web
                web.settings.javaScriptEnabled = true
                web.settings.domStorageEnabled = true
                web.settings.allowFileAccess = false
                web.settings.allowContentAccess = false
                var acesso: JSONObject? = null
                web.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                        request.isForMainFrame && !CemigFaltaDeLuzConferenciaWorker.portalCemig(request.url) &&
                            !CemigFaltaDeLuzConferenciaWorker.loginCemig(request.url)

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
                fun resolverCaptcha(credencial: JSONObject) {
                    web.evaluateJavascript(detectorCaptcha) { bruto ->
                        if (!ativo() || browser !== web) return@evaluateJavascript
                        val desafio = runCatching { JSONObject(JSONTokener(bruto).nextValue() as String) }.getOrNull()
                        if (desafio == null || desafio.optBoolean("manual")) {
                            concluir("AGUARDANDO_VERIFICACAO")
                            return@evaluateJavascript
                        }
                        io.execute {
                            val solucao = runCatching {
                                CemigNativeAccess.solve(base, token, usina, preview, captchaNonce, desafio, ativo)
                            }.onFailure { Log.w(TAG, "CapMonster: falha ${it.message}") }.getOrNull()
                            main.post aplicar@{
                                if (!ativo() || browser !== web) return@aplicar
                                if (solucao == null) return@aplicar concluir("AGUARDANDO_VERIFICACAO")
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
                                "VERIFICACAO", "VERIFICACAO_EXPIRADA" -> concluir("AGUARDANDO_VERIFICACAO")
                                "CAPTCHA" -> if (captchaSolicitado) concluir("AGUARDANDO_VERIFICACAO") else {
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
                    web.evaluateJavascript(consulta) { resposta ->
                        if (!ativo() || browser !== web) return@evaluateJavascript
                        val status = decodificar(resposta)
                        when {
                            status.startsWith("RESULTADO:") -> {
                                leitura.set(runCatching { JSONObject(status.removePrefix("RESULTADO:")) }.getOrNull())
                                concluir(if (leitura.get() == null) "RESULTADO_INVALIDO" else "LIDO")
                            }
                            status.startsWith("ERRO:") -> {
                                Log.w(TAG, "Histórico de contas: $status")
                                concluir("HISTORICO_INDISPONIVEL")
                            }
                            else -> main.postDelayed({ verificar() }, 1500)
                        }
                    }
                }
                web.loadUrl("https://www.atendimento.cemig.com.br/portal/home")
                main.postDelayed({ verificar() }, 1500)
            } catch (_: Exception) {
                concluir("NAVEGADOR_INDISPONIVEL")
            }
        }

        try {
            finalizado.await(240, TimeUnit.SECONDS)
            val resultado = leitura.get()
            Log.i(TAG, "Conferência: ${estado.get()} (${resultado?.optJSONArray("contas")?.length() ?: 0} conta(s) lidas)")
            if (resultado == null) return Result.success(workDataOf("estado" to estado.get()))
            val baixa = runCatching {
                api(base, token, "/usinas/$usina/cemig-quitacao", JSONObject()
                    .put("contas", resultado.optJSONArray("contas") ?: JSONArray())
                    .put("ucsSemCadastro", resultado.optJSONArray("semSite") ?: JSONArray()))
            }.onFailure { Log.w(TAG, "Baixa não registrada: ${it.message}") }.getOrNull() ?: return Result.retry()
            Log.i(TAG, "Contas quitadas na Cemig: ${baixa.optInt("quitadas")}")
            return Result.success(workDataOf("estado" to "LIDO", "quitadas" to baixa.optInt("quitadas")))
        } finally {
            finalizado.countDown()
            io.shutdownNow()
            main.post { fechar() }
        }
    }

    override fun onStopped() {
        main.post { fechar() }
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

        fun nome(usina: String) = "cemig-quitacao-$usina"

        /** Uma conferência por dia; o servidor só devolve contas a partir do vencimento. */
        fun agendar(context: Context, usina: String) {
            val trabalho = PeriodicWorkRequestBuilder<CemigQuitacaoWorker>(24, TimeUnit.HOURS)
                .setInputData(workDataOf("usina" to usina))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(nome(usina), ExistingPeriodicWorkPolicy.KEEP, trabalho)
            // Também confere logo ao abrir o app (renovação do token), sem esperar o ciclo diário.
            val agora = androidx.work.OneTimeWorkRequestBuilder<CemigQuitacaoWorker>()
                .setInputData(workDataOf("usina" to usina))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("${nome(usina)}-agora", androidx.work.ExistingWorkPolicy.KEEP, agora)
        }

        fun cancelar(context: Context, usina: String) {
            WorkManager.getInstance(context).cancelUniqueWork(nome(usina))
            WorkManager.getInstance(context).cancelUniqueWork("${nome(usina)}-agora")
        }
    }
}
