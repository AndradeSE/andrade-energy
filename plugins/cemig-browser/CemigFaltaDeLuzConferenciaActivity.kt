package br.com.andradeenergy.cemig

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.work.WorkManager
import org.json.JSONObject
import org.json.JSONTokener
import java.util.UUID

/** Conferência da falta de luz no portal Cemig; o envio fica com quem acompanha a tela. */
class CemigFaltaDeLuzConferenciaActivity : Activity() {
    private lateinit var browser: WebView
    private lateinit var estado: TextView
    private lateinit var agendar: Button
    private lateinit var recarregar: Button
    private var trabalho: UUID? = null
    private lateinit var usina: String
    private lateinit var tokenApi: String
    private lateinit var baseApi: String
    private var acessoCemig: JSONObject? = null
    private var carregandoAcesso = false
    private var captchaPedido = false
    private val captchaNonce = UUID.randomUUID().toString()
    private val io = java.util.concurrent.Executors.newSingleThreadExecutor()
    private val passoLogin = Runnable { conduzirLogin() }
    private val loginCemig = "https://atende.cemig.com.br/Login"
    private val avisoCarregamento = Runnable {
        estado.text = "Se o portal ainda estiver carregando, toque em Recarregar portal."
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        // Android 15+ desenha de ponta a ponta: afasta os controles da barra de status e do teclado.
        layout.setOnApplyWindowInsetsListener { view, insets ->
            @Suppress("DEPRECATION")
            view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
                insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            insets
        }
        estado = TextView(this).apply {
            text = "Selecione a UC no portal. A conferência não envia chamado."
            setTextColor(0xFF1F2A24.toInt())
            setPadding(24, 16, 24, 8)
        }
        val unidade = EditText(this).apply {
            hint = "Número da unidade consumidora"
            inputType = InputType.TYPE_CLASS_NUMBER
        }
        val ucDoChamado = intent.getStringExtra("ucDoChamado")
        if (ucDoChamado != null && ucDoChamado.matches(Regex("[0-9]{6,20}"))) {
            unidade.setText(ucDoChamado)
            unidade.isEnabled = false
        }
        navegando = savedInstanceState == null && ucDoChamado != null
        agendar = Button(this).apply { text = "Conferir em segundo plano" }
        recarregar = Button(this).apply {
            text = "Recarregar portal"
            setOnClickListener {
                val pagina = browser.url?.let(Uri::parse)
                abrirPortal(if (pagina != null && CemigFaltaDeLuzConferenciaWorker.portalCemig(pagina)) {
                    "https://www.atendimento.cemig.com.br/portal/home"
                } else loginCemig)
            }
        }
        val usinaId = intent.getStringExtra("usina")
        val token = intent.getStringExtra("token")
        // Servidor ativo do app (inclusive contingência): o cofre e o CapMonster ficam nele.
        val api = intent.getStringExtra("api")?.trimEnd('/')
            ?.takeIf { runCatching { CemigNativeAccess.validateBase(it, packageName.endsWith(".preview")) }.isSuccess }
        if (usinaId.isNullOrBlank() || token.isNullOrBlank() || api == null) {
            setContentView(TextView(this).apply {
                text = "Abra a conferência pela tela Falta de energia de uma usina selecionada no Gerador."
                setPadding(32, 32, 32, 32)
            })
            return
        }
        usina = usinaId
        tokenApi = token
        baseApi = api
        browser = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String?) {
                    val pagina = url?.let(Uri::parse) ?: return
                    if (CemigFaltaDeLuzConferenciaWorker.loginCemig(pagina)) agendarLogin(500)
                    else if (CemigFaltaDeLuzConferenciaWorker.portalCemig(pagina)) {
                        view.removeCallbacks(avisoCarregamento)
                        view.removeCallbacks(passoAtendimento)
                        if (navegando) view.postDelayed(passoAtendimento, 700)
                        estado.text = "Portal da Cemig aberto. Informe a UC e toque em Conferir em segundo plano."
                    }
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (!request.isForMainFrame) return false
                    val uri = request.url
                    return uri.scheme != "https" || uri.userInfo != null || uri.port !in setOf(-1, 443) ||
                        uri.host !in setOf("atende.cemig.com.br", "www.atende.cemig.com.br",
                            "atendimento.cemig.com.br", "www.atendimento.cemig.com.br")
                }

                override fun onReceivedHttpError(view: WebView, request: WebResourceRequest,
                    response: android.webkit.WebResourceResponse) {
                    if (!request.isForMainFrame || response.statusCode < 500) return
                    view.removeCallbacks(avisoCarregamento)
                    estado.text = "O portal da Cemig está fora do ar (erro ${response.statusCode}). " +
                        "Tente de novo mais tarde em Recarregar portal."
                }

                override fun onReceivedError(view: WebView, request: WebResourceRequest,
                    error: android.webkit.WebResourceError) {
                    if (!request.isForMainFrame) return
                    view.removeCallbacks(avisoCarregamento)
                    estado.text = "Não foi possível abrir o portal da Cemig. Confira a internet e toque em Recarregar portal."
                }
            }
        }
        layout.addView(estado)
        layout.addView(unidade)
        layout.addView(agendar)
        layout.addView(recarregar)
        layout.addView(Button(this).apply {
            text = "Ler protocolo da confirmação"
            setOnClickListener { lerProtocolo(unidade.text.toString().trim(), ucDoChamado != null) }
        })
        layout.addView(browser, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(layout)
        agendar.setOnClickListener {
            navegando = false
            val uc = unidade.text.toString()
            if (!uc.matches(Regex("[0-9]{6,20}")) || !usinaId.matches(Regex("[a-fA-F0-9-]{36}"))) {
                estado.text = "Informe a UC e o ID da usina autorizada."
                return@setOnClickListener
            }
            val pagina = browser.url?.let(Uri::parse)
            val inicio = if (pagina != null && CemigFaltaDeLuzConferenciaWorker.portalCemig(pagina)) {
                pagina.buildUpon().clearQuery().fragment(null).build().toString()
            } else loginCemig
            CookieManager.getInstance().flush()
            /*
             * O navegador visível é fechado durante o ensaio, para ninguém tocar
             * na confirmação enquanto o worker usa a sessão.
             */
            browser.stopLoading()
            browser.removeCallbacks(avisoCarregamento)
            browser.removeCallbacks(passoLogin)
            browser.loadUrl("about:blank")
            trabalho = CemigFaltaDeLuzConferenciaWorker.agendar(applicationContext, inicio, uc, usinaId, api, token)
            agendar.isEnabled = false
            recarregar.isEnabled = false
            estado.text = "Conferência enfileirada. Você pode sair da tela."
            consultarTrabalho()
        }
        if (savedInstanceState == null) abrirPortal(loginCemig)
        else {
            browser.restoreState(savedInstanceState)
            trabalho = savedInstanceState.getString("trabalho")?.let(UUID::fromString)
        }
    }

    private fun agendarLogin(atraso: Long = 1_000) {
        browser.removeCallbacks(passoLogin)
        browser.postDelayed(passoLogin, atraso)
    }

    /** Mesmo login do worker: usuário e senha do cofre e, no reCAPTCHA, uma tentativa com o CapMonster. */
    private fun conduzirLogin() {
        if (isDestroyed) return
        val pagina = browser.url?.let(Uri::parse) ?: return
        if (!CemigFaltaDeLuzConferenciaWorker.loginCemig(pagina)) return
        val acesso = acessoCemig
        if (acesso == null) {
            if (carregandoAcesso) return
            carregandoAcesso = true
            estado.text = "Buscando o acesso da Cemig desta usina…"
            io.execute {
                val carregado = runCatching {
                    CemigNativeAccess.load(baseApi, tokenApi, usina, packageName.endsWith(".preview"))
                }
                runOnUiThread {
                    carregandoAcesso = false
                    if (isDestroyed) return@runOnUiThread
                    carregado.onSuccess { acessoCemig = it; agendarLogin(0) }.onFailure {
                        android.util.Log.w("CemigFaltaDeLuz", "Tela: acesso indisponível " + (it.message ?: ""))
                        estado.text = "Acesso da Cemig desta usina indisponível. Entre manualmente no portal."
                    }
                }
            }
            return
        }
        val login = assets.open("cemig-rateio-login.js").bufferedReader().use { it.readText() }
        browser.evaluateJavascript(CemigFaltaDeLuzConferenciaWorker.injetarAcesso(login, acesso)) { resposta ->
            if (isDestroyed) return@evaluateJavascript
            // A página já saiu do login (portal aberto): não sobrescreve o aviso do portal.
            if (browser.url?.let { CemigFaltaDeLuzConferenciaWorker.loginCemig(Uri.parse(it)) } != true) return@evaluateJavascript
            val status = runCatching { JSONTokener(resposta ?: "null").nextValue() as? String }.getOrNull()
            android.util.Log.i("CemigFaltaDeLuz", "Tela: login $status")
            when (status) {
                "VERIFICACAO", "VERIFICACAO_EXPIRADA" -> estado.text = "Conclua a verificação da Cemig nesta tela."
                "CAPTCHA" -> if (!captchaPedido) {
                    captchaPedido = true
                    resolverCaptcha(acesso, login)
                    return@evaluateJavascript
                } else estado.text = "Resolva o CAPTCHA na tela e toque em Entrar."
                "LOGIN_ENVIADO", "AGUARDANDO_LOGIN" -> estado.text = "Entrando no portal da Cemig…"
                else -> estado.text = "Preenchendo usuário e senha…"
            }
            agendarLogin()
        }
    }

    private fun resolverCaptcha(acesso: JSONObject, login: String) {
        estado.text = "Resolvendo o CAPTCHA com o CapMonster…"
        val detector = assets.open("cemig-rateio-captcha.js").bufferedReader().use { it.readText() }
        browser.evaluateJavascript(detector) { bruto ->
            if (isDestroyed) return@evaluateJavascript
            val desafio = runCatching { JSONObject(JSONTokener(bruto).nextValue() as String) }.getOrNull()
            if (desafio == null || desafio.optBoolean("manual")) {
                android.util.Log.w("CemigFaltaDeLuz", "Tela: desafio não identificado " + (desafio?.optString("motivo") ?: ""))
                estado.text = "Resolva o CAPTCHA na tela e toque em Entrar."
                agendarLogin()
                return@evaluateJavascript
            }
            io.execute {
                val solucao = runCatching {
                    CemigNativeAccess.solve(baseApi, tokenApi, usina, packageName.endsWith(".preview"), captchaNonce, desafio) {
                        !isDestroyed
                    }
                }.onFailure {
                    android.util.Log.w("CemigFaltaDeLuz", "Tela: CapMonster falhou " + (it.message ?: ""))
                }.getOrNull()
                runOnUiThread aplicar@{
                    if (isDestroyed) return@aplicar
                    if (solucao == null) {
                        estado.text = "O CapMonster não resolveu. Resolva o CAPTCHA na tela e toque em Entrar."
                        agendarLogin()
                        return@aplicar
                    }
                    android.util.Log.i("CemigFaltaDeLuz", "Tela: token do CapMonster recebido")
                    estado.text = "CAPTCHA resolvido. Entrando no portal…"
                    browser.evaluateJavascript(
                        CemigFaltaDeLuzConferenciaWorker.aplicarToken(desafio.getString("websiteURL"), solucao) +
                            CemigFaltaDeLuzConferenciaWorker.injetarAcesso(login, acesso),
                    ) { agendarLogin() }
                }
            }
        }
    }

    private var passos = 0
    private var navegando = false
    private val passoAtendimento = Runnable { conduzirAtendimento() }

    private fun conduzirAtendimento() {
        if (!navegando || isDestroyed || isFinishing) return
        val uc = intent.getStringExtra("ucDoChamado") ?: return
        val acao = intent.getStringExtra("acaoLuz") ?: "conferir"
        val pagina = browser.url?.let(Uri::parse) ?: return
        if (!CemigFaltaDeLuzConferenciaWorker.portalCemig(pagina)) return
        val config = JSONObject().put("uc", uc).put("acao", acao)
        val script = assets.open("cemig-falta-de-luz-navegacao.js").bufferedReader().use { it.readText() }
        browser.evaluateJavascript(script.replace("__ANDRADE_CONFIG__", config.toString())) { raw ->
            if (!navegando || isDestroyed || isFinishing) return@evaluateJavascript
            when (raw?.trim('"')) {
                "ACAO_ABERTA" -> {
                    navegando = false
                    if (acao == "acompanhar") browser.postDelayed({
                        if (!isDestroyed && !isFinishing) lerProtocolo(uc, true, tentativas = 8)
                    }, 600)
                    estado.text = if (acao == "novo") "Confira a solicitação na Cemig antes de enviar."
                        else "Consulte o atendimento abaixo. Toque em Ler protocolo para conferir o número."
                }
                "FORMULARIO_OU_REVISAO" -> {
                    estado.text = if (acao == "novo") "Confira o formulário da Cemig. O envio é manual."
                        else "Nenhum atendimento aberto encontrado nesta tela. Confira a UC."
                }
                "SELECIONANDO_UC" -> estado.text = "Selecionando a UC $uc na Cemig..."
                "UC_NAO_CONFIRMADA" -> estado.text = "Aguardando a UC $uc no portal."
                else -> estado.text = "Procurando o serviço Estou sem luz para a UC $uc…"
            }
            browser.removeCallbacks(passoAtendimento)
            if (navegando && ++passos < 90) browser.postDelayed(passoAtendimento, 1000)
            else if (navegando) {
                navegando = false
                estado.text = "Confira a UC e o atendimento no portal. Nenhum envio automático."
            }
        }
    }

    private fun abrirPortal(url: String) {
        browser.stopLoading()
        browser.removeCallbacks(avisoCarregamento)
        estado.text = "Carregando o portal da Cemig…"
        browser.loadUrl(url)
        browser.postDelayed(avisoCarregamento, 15_000)
    }

    private fun lerProtocolo(uc: String, devolverAoChamado: Boolean, tentativas: Int = 0) {
        val pagina = browser.url?.let(Uri::parse)
        if (!uc.matches(Regex("[0-9]{6,20}")) || pagina == null ||
            !CemigFaltaDeLuzConferenciaWorker.portalCemig(pagina)) {
            estado.text = "Informe a UC e abra a confirmação do chamado no portal."
            return
        }
        browser.removeCallbacks(avisoCarregamento)
        val config = JSONObject()
            .put("uc", uc)
            .put("caminhoFormulario", pagina.path)
            .put("lerProtocolo", true)
        val script = assets.open("cemig-falta-de-luz-conferencia.js").bufferedReader().use { it.readText() }
        browser.evaluateJavascript(script.replace("__ANDRADE_CONFIG__", config.toString())) { resposta ->
            val resultado = runCatching { JSONTokener(resposta ?: "null").nextValue() as? String }.getOrNull()
            val protocolo = resultado?.takeIf { it.startsWith("PROTOCOLO:") }?.removePrefix("PROTOCOLO:")?.takeIf { it.matches(Regex("[0-9][0-9./-]{0,119}")) }
            if (isDestroyed || isFinishing) return@evaluateJavascript
            if (tentativas > 0 && protocolo == null) {
                if (tentativas > 1) browser.postDelayed({
                    if (!isDestroyed && !isFinishing) lerProtocolo(uc, devolverAoChamado, tentativas - 1)
                }, 700)
                else estado.text = "Confira o atendimento nesta UC e toque em Ler protocolo."
                return@evaluateJavascript
            }
            if (protocolo != null && devolverAoChamado) {
                CookieManager.getInstance().flush()
                setResult(RESULT_OK, Intent().putExtra("protocolo", protocolo).putExtra("uc", uc))
                if (tentativas > 0) estado.text = "Protocolo Cemig: $protocolo. Consulte o andamento abaixo e volte ao Gerador."
                else finish()
                return@evaluateJavascript
            }
            estado.text = if (protocolo != null) "Protocolo Cemig: $protocolo"
                else "Nenhum protocolo de confirmação encontrado para esta UC."
        }
    }

    override fun onResume() {
        super.onResume()
        if (::browser.isInitialized) consultarTrabalho()
    }

    private fun consultarTrabalho() {
        val id = trabalho
        val manager = WorkManager.getInstance(this)
        val consulta = if (id != null) manager.getWorkInfoById(id)
            else manager.getWorkInfosForUniqueWork("cemig-falta-de-luz-conferencia")
        consulta.addListener({
            if (isDestroyed) return@addListener
            val retorno = runCatching { consulta.get() }.getOrNull()
            val info = when (retorno) {
                is androidx.work.WorkInfo -> retorno
                is List<*> -> retorno.filterIsInstance<androidx.work.WorkInfo>().lastOrNull()
                else -> null
            } ?: return@addListener
            agendar.isEnabled = info.state.isFinished
            recarregar.isEnabled = info.state.isFinished
            if (!info.state.isFinished) browser.postDelayed({
                if (!isDestroyed && trabalho == info.id) consultarTrabalho()
            }, 2_000)
            estado.text = if (info.state.isFinished) {
                when (val resultado = info.outputData.getString("estado") ?: info.state.name) {
                    "PORTAL_CEMIG_FORA_DO_AR" -> "O portal da Cemig está fora do ar. Tente de novo mais tarde."
                    "PORTAL_CEMIG_INACESSIVEL" -> "Não foi possível abrir o portal da Cemig. Confira a internet."
                    else -> "Resultado: $resultado"
                }
            } else "Conferência: ${info.state.name}"
        }, mainExecutor)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (::browser.isInitialized) browser.saveState(outState)
        outState.putString("trabalho", trabalho?.toString())
    }

    override fun onDestroy() {
        io.shutdownNow()
        if (::browser.isInitialized) {
            browser.removeCallbacks(passoLogin)
            browser.removeCallbacks(avisoCarregamento)
            browser.removeCallbacks(passoAtendimento)
            browser.destroy()
        }
        super.onDestroy()
    }
}
