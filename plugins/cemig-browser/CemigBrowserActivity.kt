package br.com.andradeenergy.cemig

import android.app.Activity
import android.content.*
import android.graphics.Color
import android.os.*
import android.view.ViewGroup
import android.view.View
import android.view.WindowInsets
import android.webkit.WebView
import android.widget.*

class CemigBrowserActivity : Activity() {
    private var watchedReading: String? = null
    private var watchedBrowser: WebView? = null
    private val readingPreparationTimeout = Runnable {
        if (watchedReading != null && watchedBrowser == null) {
            readingWatcher(null, if(watchedReading?.startsWith("quitacao:")==true) "A conferência ainda não começou. Ela continua em segundo plano assim que o aparelho liberar." else "O navegador da Cemig ainda não iniciou. A tarefa pode estar aguardando conexão ou processamento. Confira o histórico antes de autorizar outra tentativa.")
        }
    }
    private val readingWatcher: (WebView?, String?) -> Unit = { view, outcome ->
        uiHandler.removeCallbacks(readingPreparationTimeout)
        if (view == null) {
            detachWatchedBrowser()
            setResult(RESULT_OK, Intent().putExtra("readingOutcome", outcome).putExtra("acompanhou", true))
            setContentView(LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                fitsSystemWindows = true
                addView(TextView(context).apply {
                    text = outcome ?: "Confira o resultado no histórico da leitura."
                    setPadding(dp(16), dp(16), dp(16), dp(16))
                })
                addView(Button(context).apply {
                    text = if(watchedReading?.startsWith("quitacao:")==true) "Voltar às contas" else if(watchedReading?.startsWith("rateio:")==true) "Voltar ao rateio" else "Voltar ao envio de leituras"
                    setOnClickListener { finish() }
                })
            })
        } else {
            watchedBrowser = view
            (view.parent as? ViewGroup)?.removeView(view)
            (view.context as MutableContextWrapper).baseContext = this
            setContentView(LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                fitsSystemWindows = true
                addView(TextView(context).apply {
                    text = if(watchedReading?.startsWith("quitacao:")==true) "Cemig · Acompanhar contas pagas" else if(watchedReading?.startsWith("rateio:")==true) "Cemig · Acompanhar rateio" else "Cemig · Acompanhar leitura"
                    setPadding(dp(16), dp(12), dp(16), dp(12))
                })
                addView(Button(context).apply {
                    text = "Continuar em segundo plano"
                    setOnClickListener { finish() }
                })
                addView(view, LinearLayout.LayoutParams(-1, 0, 1f))
            })
        }
    }
    private fun detachWatchedBrowser() {
        watchedBrowser?.let { view ->
            val wrapper = view.context as MutableContextWrapper
            if (wrapper.baseContext === this) {
                (view.parent as? ViewGroup)?.removeView(view)
                wrapper.baseContext = applicationContext
            }
        }
        watchedBrowser = null
    }
    private fun dp(value:Int)=(value*resources.displayMetrics.density).toInt()
    private var session:CemigBrowserService? = null
    private var bound = false
    private var listening = false
    private val closeReceiver=object:BroadcastReceiver(){
        override fun onReceive(context:Context,intent:Intent){ finish() }
    }
    private lateinit var content:LinearLayout
    private lateinit var progressText:TextView
    private val uiHandler=Handler(Looper.getMainLooper())
    private val refreshProgress=object:Runnable{override fun run(){if(::progressText.isInitialized)progressText.text=session?.progress?:"Preparando sessão…";uiHandler.postDelayed(this,1000)}}
    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name:ComponentName,binder:IBinder) {
            session=(binder as CemigBrowserService.LocalBinder).session()
            try {
                intent.getStringExtra("autoleituraPreview")?.let { session?.prepareAutoleituraPreview(it) }
                intent.removeExtra("autoleituraPreview")
                val csv=intent.getStringExtra("rateioCsv")
                if(csv!=null){session?.prepare(csv,intent.getStringExtra("rateioCompetencia")?:"",intent.getStringExtra("rateioUsina")?:"");session?.setGeradora(intent.getStringExtra("rateioGeradora")?:"")}
                val api=intent.getStringExtra("rateioApi");val token=intent.getStringExtra("rateioToken")
                if(api!=null&&token!=null)session?.useSavedAccess(api,token,intent.getStringExtra("rateioUsina")?:"")
                if(intent.getBooleanExtra("rateioSolver",false))session?.allowSolver()
                intent.removeExtra("rateioToken")
            } catch(error:IllegalArgumentException){
                Toast.makeText(this@CemigBrowserActivity,error.message?:"CSV inválido",Toast.LENGTH_LONG).show();finish();return
            }
            session?.attach(this@CemigBrowserActivity)?.let { web ->
                content.addView(web,LinearLayout.LayoutParams(-1,0,1f))
            }
        }
        override fun onServiceDisconnected(name:ComponentName) { session=null; finish() }
    }
    override fun onCreate(state:Bundle?) {
        super.onCreate(state)
        if(intent.getBooleanExtra("rateioAutomationClearAll",false)){
            CemigAutomationStore.clearAll(this);setResult(RESULT_OK);finish();return
        }
        if(intent.hasExtra("rateioAutomationRefreshToken")){
            try{CemigAutomationStore.refreshToken(this,intent.getStringExtra("rateioAutomationRefreshToken")?:"",intent.getStringExtra("leituraAutomationApi"));intent.removeExtra("rateioAutomationRefreshToken");setResult(RESULT_OK)}catch(_:Exception){setResult(RESULT_CANCELED)}
            finish();return
        }
        // Tela Operação › Contas pagas na Cemig: liga/desliga a conferência e pede uma agora.
        if(intent.hasExtra("quitacaoUsina")){
            try{
                require(packageName in setOf("com.andradese.energy.gerador.preview","com.andradese.energy.gerador")){"Aplicativo incompatível."}
                val usina=intent.getStringExtra("quitacaoUsina")?:error("usina")
                val ativo=intent.getBooleanExtra("quitacaoAtiva",true)
                CemigAutomationStore.configureQuitacao(this,usina,intent.getStringExtra("quitacaoApi")?:"",intent.getStringExtra("quitacaoToken")?:"",ativo)
                val acompanhar=ativo&&intent.getBooleanExtra("quitacaoAgora",false)&&intent.getBooleanExtra("quitacaoAcompanhar",false)
                if(acompanhar){
                    val key=CemigQuitacaoWorker.chaveAcompanhamento(usina)
                    check(!CemigAutomationWorker.readingWatchers.containsKey(key))
                    watchedReading=key
                    CemigAutomationWorker.readingWatchers[key]=readingWatcher
                    uiHandler.postDelayed(readingPreparationTimeout,60000)
                    setContentView(LinearLayout(this).apply {
                        orientation=LinearLayout.VERTICAL;fitsSystemWindows=true
                        addView(TextView(context).apply {text="Preparando a conferência das contas…";setPadding(dp(16),dp(16),dp(16),dp(16))})
                        addView(Button(context).apply {text="Continuar em segundo plano";setOnClickListener {finish()}})
                    })
                }
                if(ativo){
                    CemigQuitacaoWorker.garantirDiario(this,usina)
                    if(intent.getBooleanExtra("quitacaoAgora",false))CemigQuitacaoWorker.conferirAgora(this,usina)
                }
                intent.removeExtra("quitacaoToken");setResult(RESULT_OK,Intent().putExtra("acompanhou",acompanhar))
                if(acompanhar)return
            }catch(_:Exception){setResult(RESULT_CANCELED)}
            finish();return
        }
        if(intent.hasExtra("rateioAutomationEnabled")){
            try{
                require(packageName in setOf("com.andradese.energy.gerador.preview","com.andradese.energy.gerador")){"Aplicativo incompatível."}
                val enabled=intent.getBooleanExtra("rateioAutomationEnabled",false)
                if(enabled && intent.getBooleanExtra("cemigRateioWatch",false)){
                    val key="rateio:"+intent.getStringExtra("rateioUsina").orEmpty()
                    check(!CemigAutomationWorker.readingWatchers.containsKey(key))
                    watchedReading=key
                    CemigAutomationWorker.readingWatchers[key]=readingWatcher
                    uiHandler.postDelayed(readingPreparationTimeout,60000)
                    setContentView(LinearLayout(this).apply {
                        orientation=LinearLayout.VERTICAL;fitsSystemWindows=true
                        addView(TextView(context).apply {text="Preparando o envio do rateio…";setPadding(dp(16),dp(16),dp(16),dp(16))})
                        addView(Button(context).apply {text="Continuar em segundo plano";setOnClickListener {finish()}})
                    })
                }
                CemigAutomationStore.configure(this,intent.getStringExtra("rateioUsina")?:"",intent.getStringExtra("rateioApi")?:"",intent.getStringExtra("rateioToken")?:"",enabled,intent.getBooleanExtra("rateioAutomationSolver",false))
                intent.removeExtra("rateioToken");setResult(RESULT_OK,Intent().putExtra("enabled",enabled));if(watchedReading!=null)return
            }catch(_:Exception){setResult(RESULT_CANCELED)}
            finish();return
        }
        if(intent.hasExtra("autoleituraAutomationEnabled")){
            try {
                require(packageName in setOf("com.andradese.energy.gerador.preview","com.andradese.energy.gerador"))
                require(Build.VERSION.SDK_INT >= 26)
                val enabled=intent.getBooleanExtra("autoleituraAutomationEnabled",false)
                val readingId=intent.getStringExtra("autoleituraId")
                if(enabled && readingId!=null && intent.getBooleanExtra(CemigAutomationWorker.READING_WATCH,false)){
                    check(!CemigAutomationWorker.readingWatchers.containsKey(readingId))
                    watchedReading=readingId
                    CemigAutomationWorker.readingWatchers[readingId]=readingWatcher
                    uiHandler.postDelayed(readingPreparationTimeout,60000)
                    setContentView(LinearLayout(this).apply {
                        orientation=LinearLayout.VERTICAL
                        fitsSystemWindows=true
                        addView(TextView(context).apply {
                            text="Preparando o envio da leitura…"
                            setPadding(dp(16),dp(16),dp(16),dp(16))
                        })
                        addView(Button(context).apply {
                            text="Continuar em segundo plano"
                            setOnClickListener { finish() }
                        })
                    })
                }
                CemigAutomationStore.configure(this,intent.getStringExtra("rateioUsina").orEmpty(),
                    intent.getStringExtra("rateioApi").orEmpty(),intent.getStringExtra("rateioToken").orEmpty(),
                    enabled,solver=intent.getBooleanExtra("rateioAutomationSolver",false),reading=true,readingId=readingId)
                setResult(RESULT_OK)
                if(watchedReading!=null)return
            } catch(_:Exception){setResult(RESULT_CANCELED)}
            finally{intent.removeExtra("rateioToken")}
            finish()
            return
        }
        window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        if(Build.VERSION.SDK_INT>=33)registerReceiver(closeReceiver,IntentFilter(CemigBrowserService.STOP),Context.RECEIVER_NOT_EXPORTED)
        else @Suppress("DEPRECATION") registerReceiver(closeReceiver,IntentFilter(CemigBrowserService.STOP))
        listening=true
        window.statusBarColor=Color.rgb(0,105,70)
        window.navigationBarColor=Color.WHITE
        if(Build.VERSION.SDK_INT>=26) {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility=window.decorView.systemUiVisibility or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        }
        content=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE) }
        if(Build.VERSION.SDK_INT>=30) {
            window.setDecorFitsSystemWindows(false)
            content.setOnApplyWindowInsetsListener { view,insets ->
                val safe=insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(safe.left,safe.top,safe.right,safe.bottom)
                if(insets.isVisible(WindowInsets.Type.ime())) {
                    session?.browser?.postDelayed({session?.browser?.evaluateJavascript("document.activeElement&&document.activeElement.scrollIntoView({block:'center',behavior:'smooth'});",null)},250)
                }
                insets
            }
        }
        val toolbar=LinearLayout(this).apply { orientation=LinearLayout.HORIZONTAL; setBackgroundColor(Color.rgb(0,105,70));setPadding(dp(8),0,dp(8),0) }
        val title=TextView(this).apply { text=when { intent.getBooleanExtra("cemigReadingBrowser",false) || intent.hasExtra("autoleituraPreview") -> "Cemig · Leitura do medidor"; intent.hasExtra("rateioCsv") -> "Cemig · Rateio"; else -> "Cemig · Navegador integrado" };setTextColor(Color.WHITE);textSize=14f;setPadding(dp(8),0,dp(8),0);gravity=android.view.Gravity.CENTER_VERTICAL }
        toolbar.addView(title,LinearLayout.LayoutParams(0,dp(48),1f))
        val options=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL;visibility=View.GONE }
        val menu=Button(this).apply { text="Opções";textSize=12f;setOnClickListener{options.visibility=if(options.visibility==View.VISIBLE)View.GONE else View.VISIBLE} }
        toolbar.addView(menu,LinearLayout.LayoutParams(dp(96),dp(48)))
        content.addView(toolbar)
        progressText=TextView(this).apply{setPadding(dp(12),dp(6),dp(12),dp(6));setTextColor(Color.rgb(0,80,55));textSize=12f}
        content.addView(progressText)
        options.addView(Button(this).apply{text="Continuar até a revisão";setOnClickListener{session?.continueNavigation();options.visibility=View.GONE}})
        options.addView(Button(this).apply{
            text="Resolver verificação nesta sessão"
            setOnClickListener{
                android.app.AlertDialog.Builder(this@CemigBrowserActivity)
                    .setTitle("Uma verificação automática")
                    .setMessage("Usar o saldo já disponível no CapMonster para uma única tentativa? Apenas a URL e os dados técnicos do reCAPTCHA serão enviados. Sem compra de créditos, recarga ou protocolo.")
                    .setNegativeButton("Cancelar",null)
                    .setPositiveButton("Autorizar tentativa"){_,_->session?.allowSolver();options.visibility=View.GONE}
                    .show()
            }
        })
        uiHandler.post(refreshProgress)
        val bar=LinearLayout(this)
        fun button(label:String,action:()->Unit) {
            bar.addView(Button(this).apply { text=label;textSize=12f;setOnClickListener { action();options.visibility=View.GONE } },LinearLayout.LayoutParams(0,dp(48),1f))
        }
        button("Voltar") { session?.browser?.let { if(it.canGoBack())it.goBack() else finish() } }
        button("Recarregar") { session?.browser?.reload() }
        button("Encerrar") { stopService(Intent(this,CemigBrowserService::class.java));finish() }
        val zoom=LinearLayout(this)
        zoom.addView(Button(this).apply{text="Reduzir página";textSize=12f;setOnClickListener{session?.browser?.zoomOut();options.visibility=View.GONE}},LinearLayout.LayoutParams(0,dp(48),1f))
        zoom.addView(Button(this).apply{text="Ampliar página";textSize=12f;setOnClickListener{session?.browser?.zoomIn();options.visibility=View.GONE}},LinearLayout.LayoutParams(0,dp(48),1f))
        options.addView(zoom)
        options.addView(bar)
        content.addView(options)
        setContentView(content)
        try {
            startForegroundService(Intent(this,CemigBrowserService::class.java))
            bound=bindService(Intent(this,CemigBrowserService::class.java),connection,Context.BIND_AUTO_CREATE)
        } catch (_: Exception) {
            Toast.makeText(this,"Não foi possível iniciar a sessão. Tente com o app aberto.",Toast.LENGTH_LONG).show();finish()
        }
    }
    @Deprecated("Android compatibility")
    override fun onBackPressed() { session?.browser?.let { if(it.canGoBack())it.goBack() else finish() } ?: finish() }
    override fun onNewIntent(newIntent:Intent) {
        super.onNewIntent(newIntent)
        val csv=newIntent.getStringExtra("rateioCsv")?:return
        try {
            session?.prepare(csv,newIntent.getStringExtra("rateioCompetencia")?:"",newIntent.getStringExtra("rateioUsina")?:"")
            session?.setGeradora(newIntent.getStringExtra("rateioGeradora")?:"")
            setIntent(newIntent)
        }catch(error:IllegalArgumentException){Toast.makeText(this,error.message,Toast.LENGTH_LONG).show()}
    }
    override fun onDestroy() {
        uiHandler.removeCallbacks(readingPreparationTimeout)
        watchedReading?.let { id ->
            if (CemigAutomationWorker.readingWatchers[id] === readingWatcher) {
                CemigAutomationWorker.readingWatchers.remove(id)
            }
        }
        detachWatchedBrowser()
        uiHandler.removeCallbacks(refreshProgress)
        session?.detach(this)
        if(bound)unbindService(connection)
        if(listening)unregisterReceiver(closeReceiver)
        super.onDestroy()
    }
}

/** Displays the original reading session while the operator completes Cemig's challenge. */
class CemigReadingVerificationActivity : Activity() {
    private val handler = Handler(Looper.getMainLooper())
    private var browser: WebView? = null
    private lateinit var verificationId: String
    private val closeWhenResumed = object : Runnable {
        override fun run() {
            if (CemigAutomationWorker.readingVerifications[verificationId] !== browser) finish()
            else handler.postDelayed(this, 750)
        }
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        verificationId = intent.getStringExtra(CemigAutomationWorker.READING_VERIFICATION).orEmpty()
        val session = CemigAutomationWorker.readingVerifications[verificationId]
        if (session == null) {
            Toast.makeText(this, "Esta sessão de verificação expirou. Confira a leitura no app.", Toast.LENGTH_LONG).show()
            finish()
            return
        }
        browser = session
        (session.parent as? ViewGroup)?.removeView(session)
        (session.context as MutableContextWrapper).baseContext = this
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            fitsSystemWindows = true
            setBackgroundColor(Color.WHITE)
            addView(TextView(context).apply {
                text = intent.getStringExtra(CemigVerificacaoManual.TEXTO)
                    ?: "Cemig · Leitura do medidor\nResolva a verificação e entre na Cemig. A leitura será retomada nesta sessão."
                setPadding(24, 16, 24, 16)
            })
            addView(Button(context).apply {
                text = "Recarregar login"
                setOnClickListener {
                    if (CemigAutomationWorker.readingVerifications[verificationId] === session) {
                        session.loadUrl("https://atende.cemig.com.br/Login")
                    }
                }
            })
            addView(session, LinearLayout.LayoutParams(-1, 0, 1f))
        }
        setContentView(content)
        session.postDelayed({
            val page = android.net.Uri.parse(session.url.orEmpty())
            if (page.scheme == "https" &&
                page.host in setOf("atende.cemig.com.br", "www.atende.cemig.com.br") &&
                (page.path.equals("/Login", true) || page.path == "/")) {
                session.evaluateJavascript("""
                    (function(){
                        var modal=document.querySelector('#modalLoginComSenha');
                        if(!modal||!modal.getClientRects().length)return;
                        var captcha=modal.querySelector('iframe[src*="recaptcha"],.g-recaptcha');
                        if(captcha)captcha.scrollIntoView({block:'center',behavior:'smooth'});
                    })();
                """.trimIndent(), null)
            }
        }, 500)
        handler.post(closeWhenResumed)
    }

    override fun onDestroy() {
        handler.removeCallbacks(closeWhenResumed)
        browser?.let { view ->
            val wrapper = view.context as MutableContextWrapper
            if (wrapper.baseContext === this) {
                (view.parent as? ViewGroup)?.removeView(view)
                wrapper.baseContext = applicationContext
            }
        }
        super.onDestroy()
    }
}
