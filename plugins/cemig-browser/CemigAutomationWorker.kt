package br.com.andradeenergy.cemig

import android.app.*
import android.content.Context
import android.content.Intent
import android.content.MutableContextWrapper
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.*
import android.view.View
import android.view.ViewGroup
import android.webkit.*
import androidx.core.content.FileProvider
import androidx.work.*
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.HttpsURLConnection

/** Preview stops at review. Production requires an explicit server-side submission grant. */
class CemigAutomationWorker(context:Context,params:WorkerParameters):Worker(context,params){
 companion object {
  internal val portalBusy=AtomicBoolean(false)
  internal const val READING_VERIFICATION = "cemigReadingVerification"
  internal const val READING_WATCH = "cemigReadingWatch"
  // Accessed only on the main thread, like the WebView itself.
  internal val readingVerifications = mutableMapOf<String, WebView>()
  internal val readingWatchers = mutableMapOf<String, (WebView?, String?) -> Unit>()
 }
 private val main=Handler(Looper.getMainLooper())
 private val finished=AtomicBoolean(false)
 private val done=CountDownLatch(1)
 private var web:WebView?=null
 private var csvFile:File?=null
 private var attachment:Uri?=null
 private var config:JSONObject?=null
 private var job:JSONObject?=null
 private var savedAccess:JSONObject?=null
 private var attached=false
 private var lastDetail=""
 private var solverRequested=false
 private var captchaFailed=false
 private val captchaNonce=java.util.UUID.randomUUID().toString()
 private var loginVerificationPending=false
 private var detectorPending=false
 private var detectorAttempts=0
 private var processing=false
 private var lastState=""
 private var loginWaitSince=0L
 private var loginSubmittedAt=0L
 private var loginPageReloaded=false
 private var credentialRetryStarted=false
 private var lastLoginResult=""
 private val preview get()=applicationContext.packageName.endsWith(".preview")
 private var submissionReserved=false
 private var submissionClicked=false
 private var submissionWaitSince=0L
 private var confirmedProtocol:String?=null
 private var reading:JSONObject?=null
 private var readingConfig:JSONObject?=null
 private var readingReturn:JSONObject?=null
 private var readingStep="preencher"
 @Volatile private var lastReadingStatus="AGUARDANDO_LOGIN"
 private var readingServiceOpenedAt=0L
 @Volatile private var readingVerificationRequested=false
 private val readingMode get()=inputData.getBoolean("autoleitura",false)
 private var endState="AGUARDANDO_USUARIO"
 private var endMessage=if(readingMode)"Confira o estado da leitura no aplicativo." else "Abra o app para conferir a sessão do rateio."
 private val tick=object:Runnable {override fun run(){inspect();if(!finished.get())main.postDelayed(this,1500)}}
 private fun api(suffix:String,body:JSONObject?=null):JSONObject{
  val cfg=config?:error("Configuração ausente")
  val base=cfg.getString("base")
  CemigNativeAccess.validateBase(base,preview)
  require(suffix.matches(Regex("(?:/[a-fA-F0-9-]{36}/(?:iniciar|estado))?")))
  return request("$base/usinas/${cfg.getString("usina")}/cemig-fila$suffix",body)
 }
 private fun isTransientQueueError(error: Exception): Boolean {
  val status = error.message?.removePrefix("HTTP_")?.toIntOrNull()
  return error is java.io.IOException || status == 408 || status == 429 || (status != null && status in 500..599)
 }

 private fun request(url:String,body:JSONObject?=null):JSONObject{
  val cfg=config?:error("Configuração ausente")
  val c=URL(url).openConnection() as HttpsURLConnection
  return try{
   c.instanceFollowRedirects=false;c.connectTimeout=15000;c.readTimeout=15000;c.requestMethod=if(body==null)"GET" else "POST"
   c.setRequestProperty("Authorization","Bearer ${cfg.getString("token")}");c.setRequestProperty("Content-Type","application/json")
   if(body!=null){c.doOutput=true;c.outputStream.use{it.write(body.toString().toByteArray())}}
   check(c.responseCode==200){"HTTP_${c.responseCode}"}
   val bytes=c.inputStream.use{it.readBytes()};require(bytes.size<=180000);JSONObject(String(bytes,Charsets.UTF_8))
  }finally{c.disconnect()}
 }
 private fun notify(text:String,ongoing:Boolean=false):Notification{
  val manager=applicationContext.getSystemService(NotificationManager::class.java)
  val channel=if(readingMode)"cemig-autoleitura" else "cemig-automation"
  val label=if(readingMode)"Leitura Cemig" else "Rateio Cemig"
  val notificationId=if(readingMode)7894 else 7892
  manager.createNotificationChannel(NotificationChannel(channel,label,NotificationManager.IMPORTANCE_DEFAULT))
  val launch=applicationContext.packageManager.getLaunchIntentForPackage(applicationContext.packageName)?:Intent()
  val open=PendingIntent.getActivity(applicationContext,notificationId,launch,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  val n=Notification.Builder(applicationContext,channel).setSmallIcon(android.R.drawable.ic_menu_view)
   .setContentTitle(if(preview)"$label · Preview" else label).setContentText(text).setStyle(Notification.BigTextStyle().bigText(text)).setContentIntent(open).setOngoing(ongoing).setAutoCancel(!ongoing).build()
  val processState=android.app.ActivityManager.RunningAppProcessInfo()
  android.app.ActivityManager.getMyMemoryState(processState)
  if(!ongoing && (!readingMode || processState.importance!=android.app.ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND))manager.notify(notificationId,n)
  return n
 }
 private fun requestReadingVerification(view:WebView){
  if(readingVerificationRequested)return
  readingVerificationRequested=true
  if(hasReadingWatcher() && view.isAttachedToWindow)return
  readingVerifications[id.toString()]=view
  val manager=applicationContext.getSystemService(NotificationManager::class.java)
  val channel="cemig-autoleitura"
  manager.createNotificationChannel(NotificationChannel(channel,"Leitura Cemig",NotificationManager.IMPORTANCE_DEFAULT))
  val intent=Intent(applicationContext,CemigReadingVerificationActivity::class.java)
   .setData(Uri.parse("andrade-cemig-verification://reading/$id"))
   .putExtra(READING_VERIFICATION,id.toString())
  val open=PendingIntent.getActivity(applicationContext,0,intent,PendingIntent.FLAG_IMMUTABLE)
  val message=if(readingMode) "Toque para resolver o CAPTCHA e entrar na Cemig. A leitura continua depois da verificação." else "Toque para resolver o CAPTCHA e entrar na Cemig. O rateio continua depois da verificação."
  manager.notify("cemig-reading-$id",7894,Notification.Builder(applicationContext,channel)
   .setSmallIcon(android.R.drawable.ic_menu_view).setContentTitle(if(readingMode) "Leitura Cemig · verificação necessária" else "Rateio Cemig · verificação necessária")
   .setContentText(message).setStyle(Notification.BigTextStyle().bigText(message))
   .setContentIntent(open).build())
 }
 private fun clearReadingVerification(){
  readingVerifications.remove(id.toString())?.let { view ->
   (view.parent as? ViewGroup)?.removeView(view)
   (view.context as MutableContextWrapper).baseContext=applicationContext
  }
  applicationContext.getSystemService(NotificationManager::class.java).cancel("cemig-reading-$id",7894)
 }
 override fun doWork():Result{
  if(applicationContext.packageName !in setOf("com.andradese.energy.gerador.preview","com.andradese.energy.gerador"))return Result.failure()
  // Manual and periodic jobs share cookies and watcher callbacks. Serialize the entire session.
  if(!portalBusy.compareAndSet(false,true))return Result.retry()
  try{
   val usina=inputData.getString("usina")?:return Result.failure()
   config=CemigAutomationStore.read(applicationContext,usina,readingMode,inputData.getString("leituraId"))?:return Result.success()
   if(readingMode)return processReading(usina)
   // Instalações já autorizadas antes da conferência de contas pagas na Cemig também a recebem.
   CemigQuitacaoWorker.garantirDiario(applicationContext,usina)
   val list=api("")
   if(!list.optBoolean("habilitado"))return Result.success()
   val items=list.getJSONArray("itens")
   val pending=(0 until items.length()).map{items.getJSONObject(it)}.firstOrNull{it.optString("estado")=="PENDENTE"}?:return Result.success()
   job=api("/${pending.getString("id")}/iniciar",JSONObject())
   if(!preview&&(job!!.optBoolean("simulacao",true)||!job!!.optBoolean("permiteProtocolo")))return Result.failure()
   val notification=notify(if(preview)"Conferindo o rateio em segundo plano. Protocolo definitivo bloqueado." else "Conferindo o rateio autorizado em segundo plano.",true)
   val info=if(Build.VERSION.SDK_INT>=29)ForegroundInfo(7891,notification,ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else ForegroundInfo(7891,notification)
   setForegroundAsync(info).get()
   savedAccess=CemigNativeAccess.load(config!!.getString("base"),config!!.getString("token"),usina,preview)
   val plano=job!!.getJSONObject("plano")
   val folder=File(applicationContext.cacheDir,"cemig-preview").apply{mkdirs()}
   csvFile=File(folder,"background-${job!!.getString("id")}.csv").apply{writeText(plano.getString("csv"),Charsets.UTF_8)}
   main.post{openBrowser()}
   done.await(8,TimeUnit.MINUTES)
   finished.set(true)
   if(isStopped)return Result.success()
   if(submissionReserved&&endState !in setOf("PROTOCOLADO","INCERTO"))endState="INCERTO"
   saveState(endState,confirmedProtocol)
   notify(endMessage)
   return Result.success()
  }catch(error:Exception){
   if(job!=null&&config!=null&&!isStopped){try{saveState(if(submissionReserved)"INCERTO" else "AGUARDANDO_USUARIO")}catch(_:Exception){}}
   if(error.message=="HTTP_401"&&inputData.getString("leituraId")==null)inputData.getString("usina")?.let{CemigAutomationStore.configure(applicationContext,it,"","",false,reading=readingMode)}
   val consultaAutomaticaSemLeitura = readingMode && reading == null && inputData.getString("leituraId") == null
   if (consultaAutomaticaSemLeitura && config != null && !isStopped && isTransientQueueError(error)) {
    endMessage = "Consulta da fila temporariamente indisponível. Nova tentativa agendada."
    android.util.Log.w("CemigAutomation", "Consulta automática da fila adiada: "+error.javaClass.simpleName)
    return Result.retry()
   }
   if (readingMode && config != null && !isStopped) {
val detail=when{
     reading!=null -> "Confira a leitura no app. Um envio reservado não será repetido."
     error.message=="HTTP_401" -> "A sessão expirou. Entre novamente e reative o envio automático de leituras."
     error.message=="HTTP_503" -> "O servidor está indisponível para envio de leituras. Confira a configuração no app."
     inputData.getString("leituraId")!=null -> "Não foi possível consultar a fila. A leitura continua pendente."
     else -> "Não foi possível consultar a fila de leituras. O app verificará novamente no próximo agendamento."
    }
    endMessage=detail
    notify(detail)
   }
   // Consultar a fila não é iniciar um rateio. Falhas antes do claim não
   // podem produzir um aviso de falha de envio sem existir tarefa reservada.
   if(job!=null)notify("O rateio não foi confirmado. Confira a automação no app; nenhum protocolo será repetido automaticamente.")
   return Result.success()
  }finally{
   val scopedReading=inputData.getString("leituraId")
   val usina=inputData.getString("usina")
   if(scopedReading!=null&&usina!=null)CemigAutomationStore.clearReadingOnce(applicationContext,usina,scopedReading)
   finished.set(true);savedAccess=null;config=null
   main.post{
    main.removeCallbacks(tick)
    (scopedReading ?: usina?.let { "rateio:$it" })?.let { readingWatchers.remove(it)?.invoke(null,endMessage) }
    if(readingVerificationRequested)clearReadingVerification()
    web?.stopLoading();web?.destroy();web=null;csvFile?.delete()
    portalBusy.set(false)
   }
  }
 }
 private fun processReading(usina:String):Result {
  if(Build.VERSION.SDK_INT<26)return Result.failure()
  val cfg=config!!
  var base=cfg.getString("base")
  CemigNativeAccess.validateBase(base,preview)
  require(usina.matches(Regex("[a-zA-Z0-9_-]{1,128}")))
  val queuePath="/clientes/autoleitura/fila/$usina"
  val queue=try {
   request("$base$queuePath")
  } catch(error: Exception) {
   if(!isTransientQueueError(error))throw error
   val executor=resolveReadingExecutor()
   if(executor==base)throw error
   base=executor
   cfg.put("base",base)
   request("$base$queuePath")
  }
  val items=queue.getJSONArray("itens")
  val readingId=inputData.getString("leituraId")
  val item=(0 until items.length()).asSequence().map{items.getJSONObject(it)}
   .firstOrNull{readingId==null||it.optString("id")==readingId}
  if(item==null){
   if(readingId!=null){
    endMessage="A leitura autorizada já saiu da fila ou não está disponível para envio."
    notify(endMessage)
   }
   return Result.success()
  }
  val uc=item.getJSONObject("unidades_consumidoras").getString("numero").filter{it in '0'..'9'}
  val date=java.time.LocalDate.parse(item.getString("data_programada"))
  val locale=java.util.Locale.forLanguageTag("pt-BR")
  val today=java.time.LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo"))
  readingConfig=JSONObject().put("uc",uc).put("leitura",item.getInt("leitura_kwh").toString())
   .put("dataLocal",today.format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/uuuu")))
   .put("referencia",date.format(java.time.format.DateTimeFormatter.ofPattern("MMMM/uuuu",locale)))
   .put("somenteConferencia",preview).put("abrirRevisao",!preview)
  reading=item
  val notice=notify("Conferindo a leitura rural da Cemig.",true)
  val info=if(Build.VERSION.SDK_INT>=29)ForegroundInfo(7893,notice,ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else ForegroundInfo(7893,notice)
  setForegroundAsync(info).get()
  savedAccess=try {
   CemigNativeAccess.load(base,cfg.getString("token"),usina,preview)
  } catch(error: Exception) {
   if(error is InterruptedException)throw error
   android.util.Log.w("CemigAutomation","Cofre indisponível para preenchimento da autoleitura")
   null
  }
  endMessage="A leitura aguarda conferência no aplicativo."
  main.post{openBrowser()}
  if(!done.await(3,TimeUnit.MINUTES)&&((!readingVerificationRequested&&!solverRequested)||!done.await(5,TimeUnit.MINUTES))){
   endMessage=when(lastReadingStatus){
    "AGUARDANDO_VERIFICACAO" -> "O prazo para resolver a verificação da Cemig terminou. A leitura segue pendente."
    "RESOLVENDO_CAPTCHA" -> "O CapMonster não concluiu a verificação da Cemig a tempo. A leitura segue pendente."
    "AGUARDANDO_LOGIN" -> "A Cemig não confirmou o login da autoleitura."
    "ABRINDO_SERVICO" -> "A Cemig não abriu o serviço Informar leitura."
    "CONFIRMACAO_NAO_IDENTIFICADA" -> "A confirmação do formulário de leitura não foi identificada."
    else -> "A autoleitura parou na etapa ${lastReadingStatus}. Confira o histórico."
   }
   android.util.Log.w("CemigAutomation","Autoleitura timeout etapa=$lastReadingStatus")
  }
  finished.set(true)
  if(submissionReserved){
   val result=readingReturn?:JSONObject().put("estado","EM_REVISAO")
   readingRequest("retorno",result)
  }
  if(!isStopped)notify(endMessage)
  return Result.success()
 }
 private fun resolveReadingExecutor():String {
  val environment=if(preview)"preview" else "production"
  val primary=if(preview)"https://andrade-energy-api-homologacao.onrender.com/api" else "https://andrade-energy-api-vda.onrender.com/api"
  val standby=if(preview)"https://andrade-energy-api-reserva-preview.onrender.com/api" else "https://andrade-energy-api-reserva-producao.onrender.com/api"
  val netlify=if(preview)"https://andrade-energy-fallback-probe.netlify.app/api" else "https://andrade-energy-api-reserva.netlify.app/api"
  val connection=URL("$standby/contingencia/estado").openConnection() as HttpsURLConnection
  val control=try {
   connection.instanceFollowRedirects=false
   connection.connectTimeout=12000
   connection.readTimeout=12000
   check(connection.responseCode==200){"HTTP_503"}
   JSONObject(connection.inputStream.bufferedReader().use{it.readText()})
  } finally {
   connection.disconnect()
  }
  check(control.optString("environment")==environment && control.optLong("revision")>0){"HTTP_503"}
  val ready=control.optJSONObject("contingency")?.optBoolean("readyForFailover")==true
  val executor=when(control.optString("executor")){
   "RENDER"->primary
   "RENDER_RESERVA"->standby.takeIf{ready}
   "NETLIFY"->netlify.takeIf{ready}
   else->null
  } ?: error("HTTP_503")
  CemigNativeAccess.validateBase(executor,preview)
  return executor
 }
 private fun readingRequest(action:String,body:JSONObject):JSONObject {
  val item=reading!!
  val unit=item.getString("unidade_id")
  val id=item.getString("id")
  val uuid=Regex("[a-fA-F0-9-]{36}")
  require(uuid.matches(unit)&&uuid.matches(id)&&action in setOf("reservar","retorno"))
  return request("${config!!.getString("base")}/clientes/unidade/$unit/autoleitura/$id/$action",body)
 }
 private fun inspectReading(view:WebView){
  val url=Uri.parse(view.url?:return)
  if(isReadingLogin(url)){
   // Mesmo login do rateio: preenche usuário e senha e chama o CapMonster no CAPTCHA.
   if(savedAccess!=null&&!captchaFailed){
    if(lastReadingStatus=="AGUARDANDO_LOGIN"||lastReadingStatus=="AGUARDANDO_VERIFICACAO")lastReadingStatus="AGUARDANDO_LOGIN"
    login(view)
   }else if(view.isAttachedToWindow)fillReadingLogin(view)
   return
  }
  if(url.path in setOf("/portal/home","/portal/home/") && url.host in setOf("www.atendimento.cemig.com.br","atendimento.cemig.com.br")){
   savedAccess=null
   if(readingVerificationRequested && !hasReadingWatcher())clearReadingVerification()

   processing=true
   view.evaluateJavascript("""(function(){var buttons=Array.from(document.querySelectorAll('a,button,[role=button]')).filter(function(e){return e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&/^informar leitura$/i.test((e.innerText||e.textContent||'').trim());});if(buttons.length!==1)return 'AGUARDANDO_CARREGAMENTO';if(!window.__andradeHomeLeitura){window.__andradeHomeLeitura=true;buttons[0].click();}return 'ABRINDO_SERVICO';})();"""){raw->
    processing=false
    val status=raw?.trim('"')
    if(status in setOf("ABRINDO_SERVICO","AGUARDANDO_CARREGAMENTO")&&status!=lastReadingStatus){
     lastReadingStatus=status!!
     android.util.Log.i("CemigAutomation","Autoleitura etapa=$status")
    }
   }
   return
  }
  if(url.host !in setOf("www.atendimento.cemig.com.br","atendimento.cemig.com.br") || url.path?.startsWith("/portal/")!=true)return
  savedAccess=null
  if(readingVerifications.containsKey(id.toString()) && !hasReadingWatcher())clearReadingVerification()
  if(readingServiceOpenedAt==0L)readingServiceOpenedAt=android.os.SystemClock.elapsedRealtime()
  val cfg=readingConfig?:return
  if(readingStep=="retorno"&&android.os.SystemClock.elapsedRealtime()-submissionWaitSince>45000){
   stop("EM_REVISAO","A Cemig não confirmou o protocolo. Confira no aplicativo.")
   return
  }
  val script=applicationContext.assets.open("cemig-autoleitura-$readingStep.js")
   .bufferedReader().use{it.readText()}
   .replace("__ANDRADE_CONFIG__",cfg.put("envioReservado",submissionReserved).toString())
  processing=true
  view.evaluateJavascript(script){raw->
   processing=false
   if(finished.get())return@evaluateJavascript
   val status=raw?.trim('"')
   if(status!=null&&status.matches(Regex("[A-Z_]{1,50}"))&&status!=lastReadingStatus){
    lastReadingStatus=status
    android.util.Log.i("CemigAutomation","Autoleitura etapa=$status")
    if(status=="UC_NAO_CONFIRMADA") {
     val target=cfg.getString("uc")
     view.evaluateJavascript("""(function(){var target='$target';var radios=Array.from(document.querySelectorAll('input[type=radio],[role=radio]'));var matched=radios.map(function(r){var n=r;for(var d=0;n&&d<12;d++,n=n.parentElement){var m=Array.from((n.innerText||'').matchAll(/N[º°] da unidade consumidora:\s*([\d.-]+)/gi));if(m.length>1)return -1;if(m.length===1)return m[0][1].replace(/\D/g,'')===target?d:-1;}return -1;});return JSON.stringify({radios:radios.length,targetDepths:matched.filter(function(x){return x>=0;}),selected:radios.filter(function(r){return r.checked||r.getAttribute('aria-checked')==='true';}).length,selectButtons:Array.from(document.querySelectorAll('button,a,[role=button]')).filter(function(e){return /^selecionar$/i.test((e.innerText||'').trim());}).length,loading:document.querySelectorAll('[role=progressbar],[aria-busy=true],ngx-spinner').length});})();"""){diagnostic->android.util.Log.i("CemigAutomation","Selecao UC estrutura=$diagnostic")}
    }
   }
   when(status){
    "REFERENCIA_DIVERGENTE"->stop("AGUARDANDO_USUARIO","A competência da leitura na Cemig difere da registrada no app.")
    "FORA_DO_PERIODO"->stop("AGUARDANDO_USUARIO","A Cemig informa que a leitura está fora do período.")
    "LEITURA_REQUER_REVISAO","CAMPO_JA_PREENCHIDO"->stop("AGUARDANDO_USUARIO","A leitura diverge dos dados do formulário da Cemig.")
    "SELECIONANDO_UC"->readingServiceOpenedAt=android.os.SystemClock.elapsedRealtime()
    "UC_NAO_CONFIRMADA"->if(android.os.SystemClock.elapsedRealtime()-readingServiceOpenedAt>=90000L)stop("AGUARDANDO_USUARIO","A Cemig não confirmou a UC selecionada para esta leitura.")
    "LEITURA_PREENCHIDA"->stop("REVISAO","Leitura preenchida no Preview para conferência.")
    "AGUARDANDO_CONFIRMACAO"->readingStep="confirmar"
    "DADOS_ALTERADOS"->stop("EM_REVISAO","Os dados da Cemig mudaram. Confira a leitura no aplicativo.")
    "AGUARDANDO_RESERVA"->{
     if(preview)return@evaluateJavascript
     processing=true
     Thread{
      val reserved=runCatching{readingRequest("reservar",JSONObject().put("leitura",cfg.getInt("leitura")))}.isSuccess
      main.post{
       submissionReserved=reserved
       processing=false
       if(!reserved)stop("EM_REVISAO","A leitura não está mais disponível para envio.")
      }
     }.start()
    }
    "AGUARDANDO_RETORNO"->{readingStep="retorno";submissionWaitSince=android.os.SystemClock.elapsedRealtime()}
    else->if(readingStep=="retorno"){
     val result=runCatching{JSONObject(raw.orEmpty())}.getOrNull()
     if(result?.optString("estado")=="ENVIADA"){
      readingReturn=result
      stop("ENVIADA","Leitura enviada. Protocolo ${result.getString("protocolo")}.")
     }
    }
   }
  }
 }
 private fun isReadingLogin(url:Uri):Boolean =
  url.scheme=="https" && (url.port==-1||url.port==443) &&
   url.host in setOf("atende.cemig.com.br","www.atende.cemig.com.br") &&
   url.path in setOf("/","/Login","/login","/Login/","/login/")

 private fun hasReadingWatcher():Boolean =
  inputData.getString("leituraId")?.let { readingWatchers.containsKey(it) } == true

 private fun fillReadingLogin(view:WebView){
  val access=savedAccess?:return
  view.evaluateJavascript("""
   (function(access){
    if(location.protocol!=='https:'||(location.port&&location.port!=='443')||
       !['atende.cemig.com.br','www.atende.cemig.com.br'].includes(location.hostname)||
       !/^\/(?:Login\/?)?$/i.test(location.pathname))return;
    function fill(input,value){
     if(!input||!value||!input.getClientRects().length||input.disabled||input.readOnly||
        input.value||input.dataset.andradeFilled)return;
     input.dataset.andradeFilled='true';
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
     input.dispatchEvent(new Event('input',{bubbles:true}));
     input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    var login=access.login;
    if(/^[0-9.\/-]+$/.test(login)){
     var digits=login.replace(/\D/g,'');
     if(digits.length===11){
      login=digits.slice(0,3)+'.'+digits.slice(3,6)+'.'+digits.slice(6,9)+'-'+digits.slice(9);
     }else if(digits.length===14){
      login=digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5,8)+'/'+digits.slice(8,12)+'-'+digits.slice(12);
     }
    }
    fill(document.querySelector('#acesso'),login);
    var modal=document.querySelector('#modalLoginComSenha');
    if(!modal||!modal.getClientRects().length){
     var user=document.querySelector('#acesso');
     var open=document.querySelector('#btnEntrarComSenha');
     if(user&&user.value===login&&open&&!open.disabled&&open.getClientRects().length&&
        !window.__andradeReadingPasswordOpened){
      window.__andradeReadingPasswordOpened=true;
      open.click();
     }
     return;
    }
    var user=modal.querySelector('#acessoModalSenhaValor');
    if(!user)return;
    var normalize=function(value){
     var text=value.trim().toLowerCase();
     return /^[0-9.\/-]+$/.test(text)?text.replace(/\D/g,''):text;
    };
    if(normalize(user.value)===normalize(access.login)){
     fill(modal.querySelector('#senhaModal'),access.senha);
    }
   })($access);
  """.trimIndent(),null)
 }
 private fun stop(state:String,message:String){if(finished.compareAndSet(false,true)){endState=state;endMessage=message;done.countDown()}}
 private fun saveState(state:String,protocol:String?=null){
  val body=JSONObject().put("leaseId",job!!.getString("leaseId")).put("hash",job!!.getString("hash")).put("estado",state)
  if(protocol!=null)body.put("protocolo",protocol)
  if(state=="FALHA"&&endMessage=="A Cemig recusou o arquivo. Confira os dados do rateio.")body.put("motivo","ARQUIVO_RECUSADO")
  api("/${job!!.getString("id")}/estado",body)
 }
 private fun reserveSubmission(view:WebView){
  if(preview||job?.optBoolean("simulacao",true)!=false||job?.optBoolean("permiteProtocolo")!=true){stop("REVISAO","O teste automático chegou à revisão do CSV. Nenhum protocolo foi enviado.");return}
  processing=true
  Thread{try{
   saveState("REVISAO")
   // Persist before any portal click. A lost response is never permission to retry.
   submissionReserved=true
   saveState("ENVIANDO")
   main.post{processing=false;submissionWaitSince=android.os.SystemClock.elapsedRealtime();inspectSubmission(view)}
  }catch(_:Exception){main.post{stop("INCERTO","Não foi possível confirmar a reserva do envio. Confira no app antes de repetir.")}}}.start()
 }
 private fun inspectSubmission(view:WebView){
  if(processing||finished.get())return
  if(android.os.SystemClock.elapsedRealtime()-submissionWaitSince>60000){stop("INCERTO","A Cemig não confirmou o protocolo. Confira no portal; o envio não será repetido.");return}
  processing=true
  val cfg=JSONObject().put("preview",preview).put("enviar",!submissionClicked).put("arquivo",csvFile!!.name)
  val script=applicationContext.assets.open("cemig-rateio-submit.js").bufferedReader().use{it.readText()}.replace("__ANDRADE_SUBMIT__",cfg.toString())
  view.evaluateJavascript(script){raw->
   processing=false
   try{val value=JSONObject(JSONTokener(raw).nextValue() as String)
    when(value.getString("state")){
     "ENVIANDO"->{submissionClicked=true}
     "PROTOCOLADO"->{val protocol=value.getString("protocolo");if(!protocol.matches(Regex("\\d{6,30}")))throw IllegalStateException();confirmedProtocol=protocol;stop("PROTOCOLADO","Rateio enviado. Protocolo $protocol.")}
     "BLOQUEADO","INCERTO"->stop("INCERTO","A etapa final mudou ou não foi confirmada. Confira no portal; nenhum envio será repetido.")
    }
   }catch(_:Exception){stop("INCERTO","Não foi possível confirmar o retorno da Cemig. Confira no portal antes de repetir.")}
  }
 }
 private fun openBrowser(){
  if(finished.get())return
  try{
   // Always swappable: the follow screen moves this same WebView into its window for rateio and reading alike.
   web=WebView(MutableContextWrapper(applicationContext)).apply{
    val width=applicationContext.resources.displayMetrics.widthPixels.coerceAtLeast(320)
    val height=applicationContext.resources.displayMetrics.heightPixels.coerceAtLeast(640)
    measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY));layout(0,0,width,height)
    settings.javaScriptEnabled=true;settings.domStorageEnabled=true;settings.allowFileAccess=false;settings.allowContentAccess=false
    settings.useWideViewPort=true;settings.loadWithOverviewMode=true
    settings.mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW;settings.javaScriptCanOpenWindowsAutomatically=false
    webViewClient=object:WebViewClient(){
     override fun shouldOverrideUrlLoading(view:WebView,r:WebResourceRequest):Boolean{
      val blocked=r.isForMainFrame&&!CemigBrowserService.allowed(r.url.toString())
      if(blocked)stop("AGUARDANDO_USUARIO","O retorno do login saiu dos destinos autorizados. Confira a sessão no app.")
      return blocked
     }
     override fun onReceivedHttpError(view:WebView, request:WebResourceRequest, response:WebResourceResponse){
      if(request.isForMainFrame&&CemigBrowserService.allowed(request.url.toString())){
       android.util.Log.w("CemigAutomation","Documento principal Cemig HTTP=${response.statusCode}")
      }
     }
     override fun onReceivedSslError(v:WebView,h:SslErrorHandler,e:android.net.http.SslError){h.cancel();stop("AGUARDANDO_USUARIO","A conexão segura da Cemig não foi confirmada. Confira no app.")}
     override fun onRenderProcessGone(v:WebView,d:RenderProcessGoneDetail):Boolean{stop("AGUARDANDO_USUARIO","O navegador foi interrompido. Confira o rateio no app.");return true}
     override fun onPageFinished(v:WebView,url:String){if(!CemigBrowserService.allowed(url))return
      if(readingMode && !finished.get() && isReadingLogin(Uri.parse(url)) && savedAccess==null){
       // Sem acesso salvo não há login automático nem CapMonster: só a verificação manual.
       lastReadingStatus="AGUARDANDO_VERIFICACAO"
       requestReadingVerification(v)
      }
      if(preview)v.evaluateJavascript("""(function(){document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button,input[type=submit]');if(b&&/solicitar cadastro/i.test(b.innerText||b.value||'')){e.preventDefault();e.stopImmediatePropagation();}},true);document.addEventListener('submit',function(e){if(Array.from(e.target.querySelectorAll('button,input[type=submit]')).some(function(b){return /solicitar cadastro/i.test(b.innerText||b.value||'');})){e.preventDefault();e.stopImmediatePropagation();}},true);})();""",null)
     }
     override fun shouldInterceptRequest(v:WebView,r:WebResourceRequest):WebResourceResponse?{
      if(r.url.scheme=="content"&&r.url!=attachment)return WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),java.io.ByteArrayInputStream(ByteArray(0)))
      return super.shouldInterceptRequest(v,r)
     }
    }
    webChromeClient=object:WebChromeClient(){
     override fun onPermissionRequest(r:PermissionRequest){r.deny()}
     override fun onShowFileChooser(v:WebView,callback:ValueCallback<Array<Uri>>,params:FileChooserParams):Boolean{
      val file=csvFile
      if(file==null||!CemigBrowserService.allowed(v.url?:"")||!Uri.parse(v.url).path.orEmpty().contains("compensation-gd")){callback.onReceiveValue(null);return true}
      attachment=FileProvider.getUriForFile(applicationContext,"${applicationContext.packageName}.cemig.preview.files",file)
      v.settings.allowContentAccess=true;attached=true;callback.onReceiveValue(arrayOf(attachment!!));return true
     }
    }
    loadUrl("https://atende.cemig.com.br/Login")
    if(readingMode)inputData.getString("leituraId")?.let { readingWatchers[it]?.invoke(this,null) }
   }
   main.post(tick)
  }catch(_:Exception){stop("AGUARDANDO_USUARIO","Não foi possível abrir a sessão de teste em segundo plano.")}
 }
 private fun inspect(){
  val view=web?:return
  if(finished.get()||processing||!CemigBrowserService.allowed(view.url?:""))return
  if(readingMode && !view.isAttachedToWindow){
   inputData.getString("leituraId")?.let { readingWatchers[it]?.invoke(view,null) }
  }
  if(!readingMode && !view.isAttachedToWindow)inputData.getString("usina")?.let { readingWatchers["rateio:$it"]?.invoke(view,null) }
  if(readingMode){inspectReading(view);return}
  if(submissionReserved){inspectSubmission(view);return}
  processing=true
  val plano=job!!.getJSONObject("plano")
  val geradora=Regex("-(\\d{6,20})\\.csv$").find(plano.getString("arquivo"))?.groupValues?.get(1)?:return stop("FALHA","CSV sem UC geradora.")
  val cfg=JSONObject().put("geradora",geradora).put("iniciado",true).put("anexado",attached).put("arquivo",File(plano.getString("arquivo")).name.takeIf{it.matches(Regex("[A-Za-z0-9._-]{1,120}\\.csv"))}?:csvFile!!.name).put("anexoAutomatico",true)
  // The queue already validates this exact CSV and hash. Supply only its in-memory contents;
  // no file picker, filesystem permission or unrelated device file is exposed to the page.
  cfg.put("conteudoCsv",plano.getString("csv"))
  val script=applicationContext.assets.open("cemig-rateio-navigation.js").bufferedReader().use{it.readText()}.replace("__ANDRADE_CONFIG__",cfg.toString())
  // The cookie choice is non-binding and never interacts with a security challenge.
  view.evaluateJavascript("(function(){var b=Array.from(document.querySelectorAll('button')).filter(function(x){return x.getClientRects().length&&/^Reject All$/i.test(x.textContent.trim());});if(b.length===1)b[0].click();})();"+script){raw->
   processing=false
   if(finished.get())return@evaluateJavascript
   try{val parsed=JSONObject(JSONTokener(raw).nextValue() as String);val state=parsed.getString("state")
    // Attachment diagnostics hold only counts, flags and the portal's own short alert text: no CSV data or URL.
    parsed.optJSONObject("detail")?.toString()?.take(1200)?.let{if(it!=lastDetail){lastDetail=it;android.util.Log.i("CemigAutomation","Preview anexo=$it")}}
    if(state!=lastState&&state.matches(Regex("[A-Z_]{1,40}"))){
     // Never log the URL itself: redirects can contain authorization codes or identifiers.
     val uri=Uri.parse(view.url?:"")
     val page=when {uri.path.orEmpty().contains("compensation-gd")->"SERVICO";uri.path=="/portal/home"->"HOME";uri.path.equals("/Login",true)->"LOGIN";uri.path=="/"->"RAIZ";else->"OUTRA"}
     android.util.Log.i("CemigAutomation","Preview state=$state page=$page");lastState=state
    }
    if((state=="LOGIN"||state=="AGUARDANDO_LOGIN")&&!loginVerificationPending){
     if(loginWaitSince==0L)loginWaitSince=android.os.SystemClock.elapsedRealtime()
     if(android.os.SystemClock.elapsedRealtime()-loginWaitSince>=60000L){stop("AGUARDANDO_USUARIO","O login automático da Cemig não foi concluído em um minuto. Nenhum rateio foi enviado.");return@evaluateJavascript}
    }else loginWaitSince=0L
    if(state=="NAVEGANDO"||state=="REVISAO")savedAccess=null
    if(state=="LOGIN"&&loginSubmittedAt!=0L&&!loginPageReloaded&&
     android.os.SystemClock.elapsedRealtime()-loginSubmittedAt>=5000L){
     val page=Uri.parse(view.url.orEmpty())
     if(page.host in setOf("atende.cemig.com.br","www.atende.cemig.com.br")&&page.path.equals("/Login",true)){
      loginPageReloaded=true
      android.util.Log.i("CemigAutomation","Recarregando login Cemig para conferir a sessão")
      view.loadUrl("https://atende.cemig.com.br/Login")
      return@evaluateJavascript
     }
    }
    when(state){
     "CREDENCIAIS_RECUSADAS"->{
      if(!credentialRetryStarted&&loginSubmittedAt!=0L&&savedAccess!=null){
       credentialRetryStarted=true
       loginPageReloaded=true
       loginSubmittedAt=0L
       view.loadUrl("https://atende.cemig.com.br/Login")
      }else{
       stop("AGUARDANDO_USUARIO","A Cemig recusou o acesso salvo. Confira o usuário e a senha no Gerador.")
      }
     }
     "REVISAO"->reserveSubmission(view)
     "VERIFICACAO"->stop("AGUARDANDO_USUARIO","A Cemig pediu verificação de segurança. Confira o rateio no app.")
     "ARQUIVO_RECUSADO"->stop("FALHA","A Cemig recusou o arquivo. Confira os dados do rateio.")
     "LOGIN"->login(view)
    }
   }catch(_:Exception){}
  }
 }
 private fun markLoginSubmitted(){
  if(loginSubmittedAt==0L)loginSubmittedAt=android.os.SystemClock.elapsedRealtime()
 }
 private fun login(view:WebView){
  if(loginSubmittedAt!=0L)return
  val access=savedAccess?:return
  val script=applicationContext.assets.open("cemig-rateio-login.js").bufferedReader().use{it.readText()}.replace("__ANDRADE_ACCESS__",access.toString())
  view.evaluateJavascript(script){raw->
   if(finished.get())return@evaluateJavascript
   val result=raw.orEmpty().trim('"').takeIf{it.matches(Regex("[A-Z_]{1,40}"))}?:"SEM_RESULTADO"
   if(result!=lastLoginResult){
    android.util.Log.i("CemigAutomation","Rateio login=$result")
    lastLoginResult=result
   }
   if(raw=="\"LOGIN_ENVIADO\"")markLoginSubmitted()
   if(raw=="\"CAPTCHA\"") {
    // Usuário e senha já preenchidos: chama o CapMonster na mesma sessão.
    if(!solveCaptcha(view))requestReadingVerification(view)
    return@evaluateJavascript
   }
  }
 }
 /** Uma tentativa CapMonster por sessão. Devolve false quando só resta a verificação manual. */
 private fun solveCaptcha(view:WebView):Boolean{
  if(solverRequested)return !captchaFailed
  val cfg=config?:return false
  val usina=cfg.optString("usina").ifEmpty{inputData.getString("usina").orEmpty()}
  if(usina.isEmpty()||savedAccess==null)return false
  solverRequested=true
  loginVerificationPending=true
  if(readingMode)lastReadingStatus="RESOLVENDO_CAPTCHA"
  val detector=applicationContext.assets.open("cemig-rateio-captcha.js").bufferedReader().use{it.readText()}
  view.evaluateJavascript(detector){raw->
   if(finished.get())return@evaluateJavascript
   val challenge=try{JSONObject(JSONTokener(raw).nextValue() as String)}catch(_:Exception){null}
   if(challenge==null||challenge.optBoolean("manual")){
    android.util.Log.w("CemigAutomation","CapMonster: desafio não identificado "+(challenge?.optString("motivo")?:"SEM_DESAFIO"))
    failCaptcha(view)
    return@evaluateJavascript
   }
   android.util.Log.i("CemigAutomation","CapMonster: resolvendo reCAPTCHA "+challenge.optString("tipo"))
   Thread{
    var failure=""
    val answer=try{
     CemigNativeAccess.solve(cfg.getString("base"),cfg.getString("token"),usina,preview,captchaNonce,challenge){!finished.get()}
    }catch(error:Exception){
     val code=error.message.orEmpty()
     if(code.matches(Regex("HTTP_[0-9]{3}|SEM_CONFIGURACAO|SALDO_TESTE_NAO_CONFIRMADO|MODO_MANUAL")))failure=code
     null
    }
    main.post{
     if(finished.get())return@post
     val access=savedAccess
     if(answer==null||access==null){
      android.util.Log.w("CemigAutomation","CapMonster: sem resposta ${failure.ifEmpty{"SEM_RESULTADO"}}")
      failCaptcha(view)
      return@post
     }
     android.util.Log.i("CemigAutomation","CapMonster: resposta recebida; enviando login")
     val apply="""(function(token){if(location.origin+location.pathname!==${JSONObject.quote(challenge.getString("websiteURL"))})return;document.querySelectorAll('textarea[name="g-recaptcha-response"]').forEach(function(f){f.value=token;f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}));});var w=document.querySelector('[data-callback]'),n=w&&w.dataset.callback;if(n&&/^[a-zA-Z_$][\w$]*$/.test(n)&&typeof window[n]==='function')window[n](token);})(${JSONObject.quote(answer)});"""
     val login=applicationContext.assets.open("cemig-rateio-login.js").bufferedReader().use{it.readText()}.replace("__ANDRADE_ACCESS__",access.toString())
     view.evaluateJavascript(apply+login){state->
      loginVerificationPending=false
      if(state=="\"LOGIN_ENVIADO\"")markLoginSubmitted() else failCaptcha(view)
     }
    }
   }.start()
  }
  return true
 }
 private fun failCaptcha(view:WebView){
  captchaFailed=true
  loginVerificationPending=false
  if(readingMode)lastReadingStatus="AGUARDANDO_VERIFICACAO"
  requestReadingVerification(view)
 }
 override fun onStopped(){finished.set(true);done.countDown();main.post{if(readingVerificationRequested)clearReadingVerification();web?.stopLoading();web?.destroy();web=null};super.onStopped()}
}
