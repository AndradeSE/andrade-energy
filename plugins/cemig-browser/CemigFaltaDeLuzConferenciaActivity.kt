package br.com.andradeenergy.cemig

import android.app.Activity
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
import java.util.UUID

/** Tela técnica instalada apenas no APK de conferência. */
class CemigFaltaDeLuzConferenciaActivity : Activity() {
    private lateinit var browser: WebView
    private lateinit var estado: TextView
    private lateinit var agendar: Button
    private lateinit var recarregar: Button
    private var trabalho: UUID? = null
    private val loginCemig = "https://atende.cemig.com.br/Login"
    private val avisoCarregamento = Runnable {
        estado.text = "Se o portal ainda estiver carregando, toque em Recarregar portal."
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        estado = TextView(this).apply { text = "Selecione a UC no portal. A conferência não envia chamado." }
        val unidade = EditText(this).apply {
            hint = "Número da unidade consumidora"
            inputType = InputType.TYPE_CLASS_NUMBER
        }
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
        if (usinaId.isNullOrBlank() || token.isNullOrBlank()) {
            setContentView(TextView(this).apply {
                text = "Abra a conferência pela tela Falta de energia de uma usina selecionada no Gerador."
                setPadding(32, 32, 32, 32)
            })
            return
        }
        browser = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (!request.isForMainFrame) return false
                    val uri = request.url
                    return uri.scheme != "https" || uri.userInfo != null || uri.port !in setOf(-1, 443) ||
                        uri.host !in setOf("atende.cemig.com.br", "www.atende.cemig.com.br",
                            "atendimento.cemig.com.br", "www.atendimento.cemig.com.br")
                }
            }
        }
        layout.addView(estado)
        layout.addView(unidade)
        layout.addView(agendar)
        layout.addView(recarregar)
        layout.addView(browser, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(layout)
        agendar.setOnClickListener {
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
            browser.loadUrl("about:blank")
            trabalho = CemigFaltaDeLuzConferenciaWorker.agendar(applicationContext, inicio, uc, usinaId, token)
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

    private fun abrirPortal(url: String) {
        browser.stopLoading()
        browser.removeCallbacks(avisoCarregamento)
        estado.text = "Carregando o portal da Cemig…"
        browser.loadUrl(url)
        browser.postDelayed(avisoCarregamento, 15_000)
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
                "Resultado: ${info.outputData.getString("estado") ?: info.state.name}"
            } else "Conferência: ${info.state.name}"
        }, mainExecutor)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (::browser.isInitialized) browser.saveState(outState)
        outState.putString("trabalho", trabalho?.toString())
    }

    override fun onDestroy() {
        if (::browser.isInitialized) {
            browser.removeCallbacks(avisoCarregamento)
            browser.destroy()
        }
        super.onDestroy()
    }
}
