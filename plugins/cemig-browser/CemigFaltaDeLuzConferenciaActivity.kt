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
    private var trabalho: UUID? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        estado = TextView(this).apply { text = "Selecione a UC no portal. A conferência não envia chamado." }
        val unidade = EditText(this).apply {
            hint = "Número da unidade consumidora"
            inputType = InputType.TYPE_CLASS_NUMBER
        }
        agendar = Button(this).apply { text = "Conferir em segundo plano" }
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
            } else "https://atende.cemig.com.br/"
            CookieManager.getInstance().flush()
            /*
             * O navegador visível é fechado durante o ensaio, para ninguém tocar
             * na confirmação enquanto o worker usa a sessão.
             */
            browser.stopLoading()
            browser.loadUrl("about:blank")
            trabalho = CemigFaltaDeLuzConferenciaWorker.agendar(applicationContext, inicio, uc, usinaId, token)
            agendar.isEnabled = false
            estado.text = "Conferência enfileirada. Você pode sair da tela."
        }
        if (savedInstanceState == null) browser.loadUrl("https://atende.cemig.com.br/")
        else {
            browser.restoreState(savedInstanceState)
            trabalho = savedInstanceState.getString("trabalho")?.let(UUID::fromString)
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
        if (::browser.isInitialized) browser.destroy()
        super.onDestroy()
    }
}
