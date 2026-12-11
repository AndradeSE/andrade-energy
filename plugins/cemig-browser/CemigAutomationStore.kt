package br.com.andradeenergy.cemig

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.work.*
import java.security.KeyStore
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

/** No bearer token, password or API key is stored in WorkManager input or plain preferences. */
object CemigAutomationStore {
 private const val ALIAS="andrade.cemig.automation.v1"
 private fun key():SecretKey {
  val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
  (store.getKey(ALIAS,null) as? SecretKey)?.let{return it}
  return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{
   init(KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
  }.generateKey()
 }
 private fun id(usina:String,reading:Boolean=false,readingId:String?=null):String {
  require(usina.matches(Regex("[a-zA-Z0-9_-]{1,128}")))
  if(readingId!=null){
   require(reading&&readingId.matches(Regex("[0-9a-fA-F-]{36}")))
   return "cemig-leitura-avulsa-$usina-$readingId"
  }
  return if(reading)"cemig-autoleitura-$usina" else "cemig-rateio-$usina"
 }
 fun clearAll(context:Context){
  val prefs=context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE)
  for(name in prefs.all.keys)if(name.startsWith("cemig-rateio-")||name.startsWith("cemig-autoleitura-")||name.startsWith("cemig-leitura-avulsa-")){WorkManager.getInstance(context).cancelUniqueWork(name);WorkManager.getInstance(context).cancelUniqueWork("$name-agora");if(name.startsWith("cemig-rateio-"))CemigQuitacaoWorker.cancelar(context,name.removePrefix("cemig-rateio-"))}
  for(name in prefs.all.keys)if(name.startsWith("cemig-quitacao-"))CemigQuitacaoWorker.cancelar(context,name.removePrefix("cemig-quitacao-"))
  check(prefs.edit().clear().commit())
 }
 fun refreshToken(context:Context,token:String,readingBase:String?=null){
  val prefs=context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE)
  for(name in prefs.all.keys.toList())if(name.startsWith("cemig-rateio-")||name.startsWith("cemig-autoleitura-")){
   val reading=name.startsWith("cemig-autoleitura-")
   val usina=name.removePrefix(if(reading)"cemig-autoleitura-" else "cemig-rateio-")
   val previous=read(context,usina,reading)?:continue
   val base=if(reading) readingBase ?: previous.getString("base") else previous.getString("base")
   configure(context,usina,base,token,true,previous.optBoolean("solver"),previous.optString("solverAuthorization"),reading)
  }
  for(name in prefs.all.keys.toList())if(name.startsWith("cemig-quitacao-")){
   val usina=name.removePrefix("cemig-quitacao-")
   val previous=runCatching{readQuitacao(context,usina)}.getOrNull()?:continue
   configureQuitacao(context,usina,previous.getString("base"),token,true)
  }
 }
 /** Conferência de contas pagas na Cemig ativada pela tela de Operação (sem depender do rateio). */
 fun configureQuitacao(context:Context,usina:String,base:String,token:String,enabled:Boolean){
  require(usina.matches(Regex("[a-zA-Z0-9_-]{1,128}")))
  val name="cemig-quitacao-$usina";val prefs=context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE)
  if(!enabled){CemigQuitacaoWorker.cancelar(context,usina);prefs.edit().remove(name).commit();return}
  CemigNativeAccess.validateBase(base,context.packageName.endsWith(".preview"))
  require(token.isNotBlank()&&!token.contains('\n')&&!token.contains('\r'))
  val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,key());updateAAD(name.toByteArray())}
  val value=JSONObject().put("base",base).put("token",token).put("usina",usina).toString()
  check(prefs.edit().putString(name,Base64.encodeToString(cipher.iv,Base64.NO_WRAP)+"."+Base64.encodeToString(cipher.doFinal(value.toByteArray()),Base64.NO_WRAP)).commit())
 }
 /** Usinas com a conferência de contas ativa neste aparelho. */
 fun usinasQuitacao(context:Context):List<String> =
  context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE).all.keys
   .mapNotNull{nome->listOf("cemig-quitacao-","cemig-rateio-").firstOrNull{nome.startsWith(it)}?.let(nome::removePrefix)}.distinct().sorted()
 fun readQuitacao(context:Context,usina:String):JSONObject?{
  require(usina.matches(Regex("[a-zA-Z0-9_-]{1,128}")))
  val name="cemig-quitacao-$usina";val raw=context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE).getString(name,null)?:return null
  val parts=raw.split('.');require(parts.size==2)
  val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,Base64.decode(parts[0],Base64.DEFAULT)));updateAAD(name.toByteArray())}
  return JSONObject(String(cipher.doFinal(Base64.decode(parts[1],Base64.DEFAULT)),Charsets.UTF_8))
 }
 fun configure(context:Context,usina:String,base:String,token:String,enabled:Boolean,solver:Boolean=false,solverAuthorization:String?=null,reading:Boolean=false,readingId:String?=null){
  val name=id(usina,reading,readingId);val prefs=context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE)
  if(!enabled){WorkManager.getInstance(context).cancelUniqueWork(name);WorkManager.getInstance(context).cancelUniqueWork("$name-agora");if(!reading&&readingId==null)CemigQuitacaoWorker.cancelar(context,usina);prefs.edit().remove(name).commit();return}
  CemigNativeAccess.validateBase(base,context.packageName.endsWith(".preview"))
  require(token.isNotBlank()&&!token.contains('\n')&&!token.contains('\r'))
  val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,key());updateAAD(name.toByteArray())}
  // Only explicit enrollment creates an authorization. Token refresh and worker retries preserve it.
  val authorization=solverAuthorization?:java.util.UUID.randomUUID().toString()
  val value=JSONObject().put("base",base).put("token",token).put("usina",usina).put("solver",solver).put("solverAuthorization",authorization).toString()
  val payload=Base64.encodeToString(cipher.iv,Base64.NO_WRAP)+"."+Base64.encodeToString(cipher.doFinal(value.toByteArray()),Base64.NO_WRAP)
  check(prefs.edit().putString(name,payload).commit())
  if(readingId!=null){
   val work=OneTimeWorkRequestBuilder<CemigAutomationWorker>()
    .setInputData(workDataOf("usina" to usina,"autoleitura" to true,"leituraId" to readingId))
    .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
   WorkManager.getInstance(context).enqueueUniqueWork(name,ExistingWorkPolicy.KEEP,work)
   return
  }
  val work=PeriodicWorkRequestBuilder<CemigAutomationWorker>(15,TimeUnit.MINUTES)
   .setInputData(workDataOf("usina" to usina,"autoleitura" to reading)).setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
  WorkManager.getInstance(context).enqueueUniquePeriodicWork(name,ExistingPeriodicWorkPolicy.UPDATE,work)
  // Conta paga direto à Cemig (UC no nome do gerador): conferência diária a partir do vencimento.
  if(!reading)CemigQuitacaoWorker.agendar(context,usina)
  // A new authorization (not a token refresh) runs once right away instead of waiting up to 15 minutes.
  // The backend lease still lets only one run claim each send.
  if(solverAuthorization==null&&!reading){
   val now=OneTimeWorkRequestBuilder<CemigAutomationWorker>()
    .setInputData(workDataOf("usina" to usina,"autoleitura" to false))
    .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
   WorkManager.getInstance(context).enqueueUniqueWork("$name-agora",ExistingWorkPolicy.KEEP,now)
  }
 }
 fun clearReadingOnce(context:Context,usina:String,readingId:String){
  context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE)
   .edit().remove(id(usina,true,readingId)).apply()
 }
 fun read(context:Context,usina:String,reading:Boolean=false,readingId:String?=null):JSONObject? {
  val name=id(usina,reading,readingId);val raw=context.getSharedPreferences("cemig_automation",Context.MODE_PRIVATE).getString(name,null)?:return null
  val parts=raw.split('.');require(parts.size==2)
  val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,Base64.decode(parts[0],Base64.DEFAULT)));updateAAD(name.toByteArray())}
  return JSONObject(String(cipher.doFinal(Base64.decode(parts[1],Base64.DEFAULT)),Charsets.UTF_8))
 }
}
