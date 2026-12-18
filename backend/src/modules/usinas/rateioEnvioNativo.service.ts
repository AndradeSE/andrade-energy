import {fechamentoRateioAtualCompleto} from './rateioAutomatico.service';
import {supabase} from '../../config/supabase';
import {conferirArtefatoEnvio,conferirTransicaoEnvio,conferirAutorizacaoEnvio,EstadoEnvioNativo} from './rateioEnvioNativo.policy';
import {prepararPlanilhaRateio} from './rateioMensal.service';
import {randomUUID} from 'node:crypto';
import {criarNotificacaoApp} from '../notificacoes/push.service';
import {conferirFaturamentoDaUc} from '../faturas/inadimplenciaUc.service';
import {contratoElegivelParaRateio} from './rateioAutomatico.policy';
const preview=()=>String(process.env.SUPABASE_URL).replace(/\/$/,'')==='https://qqhcjieymypowunkixmk.supabase.co';
const execucaoHabilitada=()=>preview()||process.env.CEMIG_NATIVE_BACKGROUND_ENABLED==='true';
function exigirExecucaoHabilitada(){
 if(!execucaoHabilitada())throw new Error('Fila nativa ainda não habilitada neste ambiente.');
}
async function scope(usina:string,empresa:string){
 const r=await supabase.from('usinas').select('id').eq('empresa_id',empresa).eq('id',usina).maybeSingle();
 if(r.error||!r.data)throw new Error('Acesso indisponível.');
}
export async function configurarFilaNativa(usina:string,empresa:string,usuario:string,body:any){
 await scope(usina,empresa);
 if(typeof body?.habilitado!=='boolean'||body.habilitado&&body.autorizaEnvioAutomatico!==true)throw new Error('Confirme o modo de envio.');
 const anterior=await supabase.from('rateio_envio_nativo_config').select('habilitado,modo').eq('empresa_id',empresa).eq('usina_id',usina).eq('usuario_id',usuario).maybeSingle();
 if(anterior.error)throw anterior.error;
 const modo=body?.modo??'AUTOMATICO';
 if(!['AUTOMATICO','AUTORIZADO'].includes(modo))throw new Error('Modo inválido.');
 let competenciaAutorizada:string|null=null,hashAutorizado:string|null=null;
 if(body.habilitado&&modo==='AUTORIZADO'){
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(body.competencia??'')||! /^[a-f0-9]{64}$/.test(body.hash??''))throw new Error('Confira o arquivo antes de autorizar.');
  competenciaAutorizada=body.competencia+'-01';hashAutorizado=body.hash;
  const ready=await supabase.from('rateios_mensais_automaticos').select('resultado,status').eq('empresa_id',empresa).eq('usina_id',usina).eq('competencia',competenciaAutorizada).maybeSingle();
  if(ready.error||ready.data?.status!=='GERADO'||conferirArtefatoEnvio(ready.data.resultado).hash!==hashAutorizado)throw new Error('A planilha não está pronta ou mudou após a conferência.');
 }
 const competenciaInicio=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).slice(0,7)+'-01';
 const r=await supabase.from('rateio_envio_nativo_config').upsert({empresa_id:empresa,usina_id:usina,usuario_id:usuario,habilitado:body.habilitado,competencia_inicio:competenciaInicio,modo,competencia_autorizada:competenciaAutorizada,hash_autorizado:hashAutorizado,atualizado_em:new Date().toISOString()});
 if(r.error)throw new Error('Não foi possível salvar a automação.');
 if(anterior.data?.habilitado===true&&body.habilitado===false&&anterior.data.modo==='AUTOMATICO'){
  try{await criarNotificacaoApp({usuario_id:usuario,empresa_id:empresa,usina_id:usina,tipo:'RATEIO_AUTOMATICO_DESATIVADO',titulo:'Envio automático do rateio desativado',detalhe:'O envio à Cemig desta usina foi desativado. A geração da planilha permanece independente. Toque para revisar e reativar o envio.',rota:`/operacao/rateio?usinaId=${encodeURIComponent(usina)}`,chave_dedupe:`rateio-auto-desativado:${usina}:${usuario}:${Date.now()}`});}
  catch{console.error('Falha ao registrar aviso de desativação do rateio',{usina});}
 }
 return {habilitado:body.habilitado,competenciaInicio,simulacao:preview(),execucaoHabilitada:execucaoHabilitada()};
}
export async function consultarConfiguracaoEnvio(usina:string,empresa:string,usuario:string){
 await scope(usina,empresa);
 const c=await supabase.from('rateio_envio_nativo_config').select('*').eq('empresa_id',empresa).eq('usina_id',usina).eq('usuario_id',usuario).maybeSingle();
 if(c.error)throw c.error;
 return {habilitado:c.data?.habilitado===true,modo:c.data?.modo,competenciaAutorizada:c.data?.competencia_autorizada,execucaoHabilitada:execucaoHabilitada()};
}
export async function listarFilaNativa(usina:string,empresa:string,usuario:string){
 await scope(usina,empresa);
 const c=await supabase.from('rateio_envio_nativo_config').select('*').eq('empresa_id',empresa).eq('usina_id',usina).eq('usuario_id',usuario).maybeSingle();
 if(c.error)throw c.error;
 const podeExecutar=execucaoHabilitada();
 const enfileirar=c.data?.habilitado===true&&podeExecutar;
 if(enfileirar){
 const now=new Date().toISOString();
 const uncertain=await supabase.from('rateio_envios_nativos').update({estado:'INCERTO',atualizado_em:now}).eq('empresa_id',empresa).eq('usuario_id',usuario).eq('usina_id',usina).eq('estado','ENVIANDO').lt('lease_ate',now);
 if(uncertain.error)throw uncertain.error;
 const interrupted=await supabase.from('rateio_envios_nativos').update({estado:'PENDENTE',lease_id:null,lease_ate:null,atualizado_em:now}).eq('empresa_id',empresa).eq('usuario_id',usuario).eq('usina_id',usina).eq('estado','EXECUTANDO').lt('lease_ate',now);
 if(interrupted.error)throw interrupted.error;
 let readyQuery=supabase.from('rateios_mensais_automaticos').select('id,competencia,resultado').eq('empresa_id',empresa).eq('usina_id',usina).eq('status','GERADO');
 readyQuery=c.data.modo==='AUTORIZADO'?readyQuery.eq('competencia',c.data.competencia_autorizada):readyQuery.gte('competencia',c.data.competencia_inicio);
 const ready=await readyQuery.order('competencia').limit(12);
 if(ready.error)throw ready.error;
 for(const r of ready.data??[]){
  if(!await fechamentoRateioAtualCompleto(usina,empresa,String(r.competencia).slice(0,7),c.data.modo==='AUTORIZADO'))continue;
  let artefato;try{artefato=conferirArtefatoEnvio(r.resultado);}catch{continue;}
  if(c.data.modo==='AUTORIZADO'&&artefato.hash!==c.data.hash_autorizado)continue;
  const add=await supabase.from('rateio_envios_nativos').upsert({empresa_id:empresa,usina_id:usina,usuario_id:usuario,competencia:r.competencia,registro_rateio_id:r.id,csv_hash:artefato.hash},{onConflict:'empresa_id,usina_id,competencia',ignoreDuplicates:true});
  if(add.error)throw add.error;
 }
 }
 const jobs=await supabase.from('rateio_envios_nativos').select('id,competencia,estado,csv_hash,protocolo,atualizado_em').eq('empresa_id',empresa).eq('usuario_id',usuario).eq('usina_id',usina).order('competencia',{ascending:false}).limit(12);
 if(jobs.error)throw jobs.error;
 return {habilitado:c.data?.habilitado===true,modo:c.data?.modo,competenciaAutorizada:c.data?.competencia_autorizada,
  execucaoHabilitada:podeExecutar,itens:jobs.data??[]};
}
export async function reivindicarEnvioNativo(usina:string,empresa:string,usuario:string,id:string){
 exigirExecucaoHabilitada();
 await scope(usina,empresa);
 const job=await supabase.from('rateio_envios_nativos').select('id,competencia,csv_hash,artefato_teste,registro_rateio_id').eq('id',id).eq('empresa_id',empresa).eq('usuario_id',usuario).eq('usina_id',usina).maybeSingle();
 if(job.error||!job.data)throw new Error('Envio indisponível.');
 const authorization=await supabase.from('rateio_envio_nativo_config').select('*').eq('empresa_id',empresa).eq('usuario_id',usuario).eq('usina_id',usina).maybeSingle();
 if(authorization.error)throw authorization.error;
 conferirAutorizacaoEnvio(authorization.data,job.data);
 if(!(preview()&&job.data.artefato_teste)&&!await fechamentoRateioAtualCompleto(usina,empresa,String(job.data.competencia).slice(0,7),authorization.data?.modo==='AUTORIZADO'))throw new Error('A competência ainda não está pronta. Nenhum envio iniciado.');
 // Check the plan and its UCs before reserving: a refusal here leaves the send PENDENTE with a clear reason.
 if(!(preview()&&job.data.artefato_teste)){
  const plano=await supabase.from('rateios_mensais_automaticos').select('resultado').eq('id',job.data.registro_rateio_id).eq('empresa_id',empresa).eq('usina_id',usina).single();
  if(plano.error||conferirArtefatoEnvio(plano.data?.resultado).hash!==job.data.csv_hash)throw new Error('A planilha mudou. Confira o rateio antes de enviar.');
  await conferirUcsAntesDoEnvio(empresa,plano.data.resultado);
 }
 const claim=await supabase.rpc('reivindicar_envio_nativo',{p_empresa:empresa,p_usuario:usuario,p_id:id});
 if(claim.error||!claim.data?.[0])throw new Error('Envio já reservado ou encerrado. Não repetir.');
 const row=claim.data[0];
 try{
  return await prepararEnvioReservado(usina,empresa,usuario,row);
 }catch(error){
  // Never leave a reserved send stuck in EXECUTANDO: hand it back to the user with the reason.
  const released=await supabase.from('rateio_envios_nativos').update({estado:'AGUARDANDO_USUARIO',lease_id:null,lease_ate:null,atualizado_em:new Date().toISOString()}).eq('id',row.id).eq('lease_id',row.lease_id).eq('estado','EXECUTANDO');
  throw error;
 }
}
async function prepararEnvioReservado(usina:string,empresa:string,usuario:string,row:any){
 await avisarEnvio(usina,empresa,usuario,row.id,row.competencia,'EXECUTANDO');
 if(row.artefato_teste&&!preview())throw new Error('Cópia de teste bloqueada em produção.');
 if(row.artefato_teste&&preview()){
  if(conferirArtefatoEnvio(row.artefato_teste).hash!==row.csv_hash)throw new Error('Cópia de teste divergente.');
  return {id:row.id,leaseId:row.lease_id,hash:row.csv_hash,plano:row.artefato_teste,simulacao:true};
 }
 const r=await supabase.from('rateios_mensais_automaticos').select('resultado').eq('id',row.registro_rateio_id).eq('empresa_id',empresa).eq('usina_id',usina).single();
 if(r.error||conferirArtefatoEnvio(r.data?.resultado).hash!==row.csv_hash)throw new Error('A planilha mudou. Confira o rateio antes de enviar.');
 await conferirUcsAntesDoEnvio(empresa,r.data.resultado);
 return {id:row.id,leaseId:row.lease_id,hash:row.csv_hash,plano:r.data.resultado,simulacao:preview(),permiteProtocolo:!preview()};
}
export async function atualizarEnvioNativo(usina:string,empresa:string,usuario:string,id:string,body:any){
 exigirExecucaoHabilitada();
 await scope(usina,empresa);
 if(!/^[a-f0-9-]{36}$/i.test(body?.leaseId??''))throw new Error('Sessão inválida.');
 const before=await supabase.from('rateio_envios_nativos').select('estado,csv_hash,competencia').eq('id',id).eq('empresa_id',empresa).eq('usina_id',usina).eq('usuario_id',usuario).eq('lease_id',body.leaseId).gt('lease_ate',new Date().toISOString()).single();
 if(before.error||before.data.csv_hash!==body.hash)throw new Error('Sessão encerrada ou arquivo divergente.');
 conferirTransicaoEnvio(before.data.estado as EstadoEnvioNativo,body.estado,preview(),body.protocolo);
 if(body.estado==='ENVIANDO'){
  const enabled=await supabase.from('rateio_envio_nativo_config').select('*').eq('empresa_id',empresa).eq('usina_id',usina).eq('usuario_id',usuario).maybeSingle();
  if(enabled.error)throw enabled.error;
  conferirAutorizacaoEnvio(enabled.data,before.data);
  if(!await fechamentoRateioAtualCompleto(usina,empresa,String(before.data.competencia).slice(0,7),enabled.data?.modo==='AUTORIZADO'))throw new Error('Competência incompleta. Protocolo bloqueado.');
  const job=await supabase.from('rateio_envios_nativos').select('registro_rateio_id,artefato_teste').eq('id',id).eq('empresa_id',empresa).eq('usina_id',usina).single();
  if(job.error)throw job.error;
  if(!preview()||!job.data.artefato_teste){
   const plano=await supabase.from('rateios_mensais_automaticos').select('resultado').eq('id',job.data.registro_rateio_id).eq('empresa_id',empresa).eq('usina_id',usina).single();
   if(plano.error||conferirArtefatoEnvio(plano.data?.resultado).hash!==before.data.csv_hash)throw new Error('Arquivo alterado antes do envio.');
   await conferirUcsAntesDoEnvio(empresa,plano.data.resultado);
  }
 }
 const saved=await supabase.from('rateio_envios_nativos').update({estado:body.estado,protocolo:body.estado==='PROTOCOLADO'?body.protocolo:null,atualizado_em:new Date().toISOString()}).eq('id',id).eq('lease_id',body.leaseId).eq('estado',before.data.estado).select('id,estado,protocolo');
 if(saved.error||saved.data?.length!==1)throw new Error('O envio mudou de estado. Não repetir.');
 if(before.data.estado!==body.estado)await avisarEnvio(usina,empresa,usuario,id,before.data.competencia,body.estado,body.protocolo,body.motivo==='ARQUIVO_RECUSADO');
 return saved.data[0];
}

async function conferirUcsAntesDoEnvio(empresa:string,plano:any){
 const numeros=String(plano.csv).split(/\r?\n/).filter(Boolean).map(l=>l.split(';')[0].replace(/\D/g,''));
 const ucs=await supabase.from('unidades_consumidoras').select('id,numero,cliente_id,rateio_ativo,status').eq('empresa_id',empresa).in('numero',numeros).neq('tipo','GERADORA');
 if(ucs.error)throw ucs.error;
 if((ucs.data?.length??0)>=1000)throw new Error('Não foi possível conferir todas as UCs antes do envio.');
 for(const uc of ucs.data??[]){
  if(uc.rateio_ativo===false||uc.status!=='ATIVA')throw new Error('Uma UC saiu do rateio. Gere e confira uma nova planilha antes de enviar.');
  const contratos=await supabase.from('contratos').select('status,aceite_cliente_em,contrato_assinado_url,dados_documento').eq('empresa_id',empresa).eq('unidade_consumidora_id',uc.id).in('status',['ATIVO','VIGENTE']);
  if(contratos.error)throw contratos.error;
  if(!(contratos.data??[]).some(contratoElegivelParaRateio))throw new Error('Uma UC não possui contrato vigente. Gere uma nova planilha.');
  if(uc.cliente_id)await conferirFaturamentoDaUc(empresa,uc);
 }
}

async function avisarEnvio(usina:string,empresa:string,usuario:string,id:string,competencia:string,estado:string,protocolo?:string,recusado=false){
 const mensagens:Record<string,[string,string]>={
  EXECUTANDO:['Rateio em andamento','O envio começou. Acompanhe o andamento no aplicativo.'],
  PROTOCOLADO:['Rateio finalizado com sucesso',`A Cemig confirmou o protocolo ${protocolo??''}.`],
  FALHA:recusado?['Rateio não aceito pela Cemig','A Cemig recusou o arquivo. Confira os dados antes de tentar novamente.']:['Rateio não concluído','Confira o motivo na tela do rateio antes de tentar novamente.'],
  INCERTO:['Confirmação do rateio pendente','Confira o protocolo na Cemig antes de repetir o envio.'],
  AGUARDANDO_USUARIO:['Rateio precisa de atenção','A Cemig solicitou uma verificação. Abra o rateio para continuar.'],
 };
 const mensagem=mensagens[estado];if(!mensagem)return;
 try{await criarNotificacaoApp({usuario_id:usuario,empresa_id:empresa,usina_id:usina,tipo:`RATEIO_${estado}`,titulo:preview()?`Teste: ${mensagem[0]}`:mensagem[0],detalhe:`Competência ${String(competencia).slice(0,7)}. ${mensagem[1]}`,rota:`/operacao/rateio?competencia=${String(competencia).slice(0,7)}&usinaId=${usina}`,chave_dedupe:`envio-nativo:${id}:${estado}`});}
 catch{console.error('Falha ao registrar aviso do envio nativo',{id,estado});}
}
