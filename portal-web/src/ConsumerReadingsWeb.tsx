import { ReadingPair } from "./ReadingPair";
import {useEffect,useState} from 'react';
import {apiFetch} from './apiClient';
import {acessoAutoleitura,consumoConfirmado,rotuloLeitura} from './readingStatus';
import {hojeBrasilia,janelaLeitura} from './readingWindow';
import {loadReadingDate} from './readingData';

type Row=Record<string,any>;
export function useConsumerReading(apiUrl:string,token:string,unit:Row|null) {
 const [rows,setRows]=useState<Row[]>([]);
 const [error,setError]=useState('');
 const [dateError,setDateError]=useState('');
 const [date,setDate]=useState<unknown>();
 const [loading,setLoading]=useState(true);
 const [loadingHistory,setLoadingHistory]=useState(true);
 const [scope,setScope]=useState('');
 const [revision,setRevision]=useState(0);
 const [registroLocal,setRegistroLocal]=useState<{scope:string;data:string} | null>(null);
 const id=String(unit?.id??''), numero=String(unit?.numero??''), clienteId=String(unit?.cliente_id??'');
 const eligible=unit?.status==='ATIVA' && unit.autoleitura_rural_ativa===true;
 const currentScope=JSON.stringify([token,id,numero,clienteId,unit?.proxima_leitura]);
 useEffect(()=>{
  const controller=new AbortController();
  setScope(currentScope);setRows([]);setError('');setDateError('');setDate(undefined);setLoading(true);setLoadingHistory(true);
  if(!id || !token){setLoading(false);setLoadingHistory(false);return;}
  const request=async(path:string)=>{
   const response=await apiFetch(apiUrl+path,{headers:{Authorization:'Bearer '+token},signal:controller.signal});
   const data=await response.json();
   if(!response.ok)throw Error(data.message??'Não foi possível consultar as leituras.');
   return data;
  };
  void loadReadingDate({id,numero,cliente_id:clienteId,proxima_leitura:unit?.proxima_leitura},request)
   .then(value=>{if(!controller.signal.aborted)setDate(value);})
   .catch(()=>{if(!controller.signal.aborted)setDateError('Não foi possível carregar o período. O servidor confirma o prazo no envio.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  let pending=false;
  const load=async()=>{
   if(pending)return;pending=true;
   try{
    const data=await request('/clientes/minhas-unidades/'+encodeURIComponent(id)+'/autoleitura');
    if(!controller.signal.aborted){setRows(Array.isArray(data)?data:[]);setError('');}
   }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
   finally{pending=false;if(!controller.signal.aborted)setLoadingHistory(false);}
  };
  void load();const timer=setInterval(()=>void load(),15000);
  return()=>{controller.abort();clearInterval(timer);};
 },[apiUrl,token,id,numero,clienteId,unit?.proxima_leitura,currentScope,revision]);
 const janela=janelaLeitura(date);
 const atuais=scope===currentScope?rows:[];
 const estado=atuais.map(row=>({estado:String(row.estado),data_programada:String(row.data_programada),protocolo_cemig:row.protocolo_cemig}));
 if(registroLocal?.scope===currentScope && registroLocal.data===janela.programada &&
    !estado.some(row=>row.data_programada===registroLocal.data)){
  estado.push({estado:'RECEBIDA',data_programada:registroLocal.data,protocolo_cemig:null});
 }
 const acesso=acessoAutoleitura(janela,estado,loading||loadingHistory||scope!==currentScope,dateError);
 function refreshAfterSubmit(){
  if(janela.programada)setRegistroLocal({scope:currentScope,data:janela.programada});
  setRevision(value=>value+1);
 }
 return {id,numero,eligible,janela,rows:atuais,error:scope===currentScope?error:'',acesso,refreshAfterSubmit};
}

export default function ConsumerReadingsWeb({reading,onInform}:{reading:ReturnType<typeof useConsumerReading>;onInform:()=>void}) {
 const [open,setOpen]=useState(false);
 const {id,numero,eligible,rows,error,acesso,janela}=reading;
 const days=janela.fim?Math.round((Date.parse(janela.fim)-Date.parse(hojeBrasilia()))/86400000):null;
 if(!id)return null;
 return <section className="section-workspace">
  <h3>Leitura do medidor</h3>
  {eligible&&janela.inicio&&janela.fim&&<div className="cx-note">Período de envio · {janela.inicio.split("-").reverse().join("/")} a {janela.fim.split("-").reverse().join("/")} {acesso.permitido&&days!=null&&days>=0&&days<=5?(days===0?"· Último dia":days===1?"· Termina amanhã":"· Termina em "+days+" dias"):""}</div>}
  <div className="meter-reading-actions">
    {eligible ? <button type="button" disabled={!acesso.permitido} onClick={onInform}>Informar leitura do medidor</button> : null}
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>Histórico de leituras e protocolos</button>
  </div>
  {eligible && <p role="status">{acesso.texto}</p>}
  {open && error?<p role="alert">{error}</p>:null}
  {open && !error && <ReadingPair rows={rows}/>}
  {open?rows.length?rows.map(row=>{
   const leitura={estado:row.estado,data_programada:row.data_programada,protocolo_cemig:row.protocolo_cemig,consumo_kwh:row.consumo_kwh};
   const consumo=consumoConfirmado(leitura);
   return <article key={String(row.id)} style={{padding:16,borderBottom:'1px solid #c8ded2'}}>
   <strong>{Number(row.leitura_kwh).toLocaleString('pt-BR')} kWh</strong>
   <p>UC {numero} · {String(row.data_programada??'').slice(0,10).split('-').reverse().join('/')}</p>
   <p>{rotuloLeitura(leitura)}</p>
   {consumo && <p>Consumo do mês · {consumo}</p>}
   {row.estado==='ENVIADA'&&row.protocolo_cemig?<><p>Protocolo {String(row.protocolo_cemig)}</p><p>{row.estimativa_cemig!=null?'Conta Cemig estimada · '+Number(row.estimativa_cemig).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'Estimativa não informada pela Cemig.'}</p></>:null}
  </article>}):<p>Nenhuma leitura registrada.</p>:null}
 </section>;
}
