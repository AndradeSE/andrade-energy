import {useEffect,useState} from "react";
import {apiFetch} from "./apiClient";
import {loadReadingDate} from "./readingData";
import {hojeBrasilia,janelaLeitura} from "./readingWindow";
import {rotuloLeitura} from "./readingStatus";
import {StatusOverview} from "./Workflow";
type Row=Record<string,any>;
export function readingClient(u:Row) {
 const client=Array.isArray(u.clientes)?u.clientes[0]:u.clientes;
 return client?.nome?.trim() || u.cliente_nome || "Cliente não identificado";
}
export function readingLabel(u:Row) {
 return [readingClient(u),"UC "+u.numero,u.apelido,u.zona_localizacao==="RURAL"||u.autoleitura_rural_ativa?"Rural":""].filter(Boolean).join(" · ");
}
type Result={unit:Row;group:string;description:string};
export default function ReadingBoard({units,apiUrl,token,onOpen}:{units:Row[];apiUrl:string;token:string;onOpen:(s:string)=>void}){
 const [results,set]=useState<Result[]>([]);
 const [filter,choose]=useState("");
 const [run,start]=useState(0);
 const [expanded,show]=useState(false);
 const eligible=units.filter(u=>u.status==="ATIVA"&&u.autoleitura_rural_ativa===true);
 const busy=results.length<eligible.length;
 useEffect(()=>{
  set([]); choose("");
  const controller=new AbortController();
  const request=async(path:string)=>{
   const r=await apiFetch(apiUrl+path,{headers:{Authorization:"Bearer "+token},signal:controller.signal});
   if(!r.ok)throw Error();
   return r.json();
  };
  const queue=units.filter(u=>u.status==="ATIVA"&&u.autoleitura_rural_ativa===true);
  async function process(){
   while(queue.length&&!controller.signal.aborted){
    const unit=queue.shift()!;
    let group="Sem informação",description="Consulta indisponível";
    try{
     const window=janelaLeitura(await loadReadingDate(unit,request));
     description=window.texto;
     if(window.programada&&window.fim){
      const payload=await request("/clientes/unidade/"+encodeURIComponent(unit.id)+"/autoleitura");
      const history=payload?.itens??payload;
      if(!Array.isArray(history))throw Error();
      const row=history.find((r:Row)=>String(r.data_programada).slice(0,10)===window.programada);
      if(row){description=rotuloLeitura(row);group=row.protocolo_cemig?"Com protocolo":row.estado==="NAO_ENVIADA"?"Prazo encerrado":row.estado==="RECUSADA"?"Recusada":"Em acompanhamento"}
      else group=window.permitida?"A enviar":hojeBrasilia()>window.fim?"Prazo encerrado":"Aguardando abertura";
     }
    }catch{description="Consulta indisponível"}
    if(!controller.signal.aborted)set(old=>[...old,{unit,group,description}]);
   }
  }
  void Promise.all([process(),process()]);
  return ()=>controller.abort();
 },[run,units,token,apiUrl]);
 return <section><div className="ae-tools"><strong>Autoleitura rural · {eligible.length} {eligible.length===1?"UC ativa":"UCs ativas"}</strong>
 {eligible.length>0&&<button disabled={busy} onClick={()=>{start(v=>v+1)}}>{busy?"Consultando "+results.length+" de "+eligible.length:"Recalcular resumo"}</button>}</div>
 <StatusOverview groups={[...results.map(r=>r.group),...Array(Math.max(0,eligible.length-results.length)).fill("Consultando…")]} selected={filter} choose={key=>{choose(key==="Consultando…"? "":key);show(true)}}/>
 {eligible.length>0&&<button type="button" aria-expanded={expanded} onClick={()=>{show(!expanded);choose("")}}>{expanded?"Ocultar lista de UCs":"Ver lista de UCs"}</button>}
 {expanded&&results.length>0&&<div className="data-table-wrap"><table className="data-table"><thead><tr><th>Unidade</th><th>Situação</th><th>Período ou protocolo</th></tr></thead><tbody>{results.filter(r=>!filter||r.group===filter).map(r=><tr key={r.unit.id}><td><button className="table-action" onClick={()=>onOpen(String(r.unit.id))}>{readingLabel(r.unit)}</button></td><td>{r.group}</td><td>{r.description}</td></tr>)}</tbody></table></div>}</section>
}