import ReadingBoard,{readingLabel,readingClient} from "./ReadingBoard";
import ReadingSummaryWeb,{mesReferencia} from "./ReadingSummaryWeb";
import {useState,useEffect} from "react";
import {portalRequest} from './FinancialUpdatesWeb';
import {apiFetch} from "./apiClient";
type Item=Record<string,any>;
export const sources={
  Leituras:{path:"/clientes/unidades?usinaId=",hint:"Selecione uma UC para conferir até 12 leituras, consumos e protocolos."},
  Inversores:{path:"/usinas/",hint:"Equipamentos vinculados à usina selecionada."},
  "Falta de energia":{path:"/clientes/falta-energia/usinas/",hint:"Últimos 50 chamados e protocolos. Esta consulta não aciona a Cemig."}
};
export type Activity=keyof typeof sources;
export default function PlantActivity({kind,apiUrl,plantId,token}:{kind:Activity;apiUrl:string;plantId:string;token:string}){
 const [units,setUnits]=useState<Item[]>([]);
 const [unit,setUnit]=useState("");
 const [items,setItems]=useState<Item[]>();
 const [error,setError]=useState("");
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
   const c=new AbortController();
   setItems(undefined);setError("");
   const url=kind==="Leituras" && unit ? apiUrl+"/clientes/unidade/"+encodeURIComponent(unit)+"/autoleitura" : apiUrl+sources[kind].path+encodeURIComponent(plantId)+(kind==="Inversores"?"/inversores":"");
   void apiFetch(url,{headers:{Authorization:"Bearer "+token},signal:c.signal}).then(async r=>{
     if(!r.ok)throw Error(r.status===403?"Consulta restrita ao titular ou administrador.":"Consulta indisponível. Tente novamente.");
     const data=await r.json(), list=data?.itens??data;
     if(!Array.isArray(list))throw Error("Resposta inválida.");
     if(c.signal.aborted)return;
     if(kind==="Leituras" && !unit){
       const options=list.filter((u:Item)=>u.id && u.tipo!=="GERADORA").sort((a:Item,b:Item)=>Number(!!b.autoleitura_rural_ativa)-Number(!!a.autoleitura_rural_ativa));
       setUnits(options);
       if(options.length){setUnit(String(options[0].id));return}
     }
     setItems(list.filter(()=>kind!=="Leituras" || !!unit));
   }).catch(e=>{if(!c.signal.aborted)setError(e.message)});
   return ()=>c.abort();
 },[kind,apiUrl,plantId,token,refresh,unit]);
 const selected=units.find(u=>String(u.id)===unit);
 return <section className="plant-panel"><div className="ae-tools"><h2>{kind}</h2><button onClick={()=>setRefresh(v=>v+1)}>Atualizar</button></div><p>{sources[kind].hint}</p>
 {kind==="Leituras"&&units.length>0&&<ReadingSummaryWeb units={units} plantId={plantId} apiUrl={apiUrl} token={token} refresh={refresh}/>}
 {kind==="Leituras"&&units.length>0&&<ReadingBoard key={refresh} units={units} token={token} apiUrl={apiUrl} onOpen={id=>{if(unit!==id){setItems(undefined);setUnit(id)}}}/>}
 {kind==="Leituras" && units.length>0 && <div className="reading-options"><label>Cliente e unidade<select aria-label="Unidade da leitura" value={unit} onChange={e=>{setItems(undefined);setUnit(e.target.value)}}>{units.map(u=><option key={u.id} value={u.id}>{readingLabel(u)}</option>)}</select></label>
 {selected && <ReadingSettings key={unit} unit={selected} token={token} saved={data=>{
   setUnits(rows=>rows.map(row=>row.id===selected.id?{...row,...data}:row));
 }}/>}</div>}
 {error?<p role="alert">{error}</p>:!items?<p role="status">Consultando…</p>:!items.length?<p className="data-state">{kind==="Leituras" && unit?"Nenhuma leitura registrada nesta UC.":"Nenhum registro encontrado para esta usina."}</p>:items.map(item=>{
 const current=units.find(u=>String(u.id)===unit); const linked=Array.isArray(item.unidades_consumidoras)?item.unidades_consumidoras[0]:item.unidades_consumidoras;
 return <div className="ae-reconcile" key={item.id}>
 {kind==="Inversores"?<><b>{item.provedor} · {item.modelo || "Modelo não informado"}</b><span>{item.status}</span><span>Última sincronização · {item.ultima_sincronizacao_em?new Date(item.ultima_sincronizacao_em).toLocaleString("pt-BR"):"Sem registro"}</span></>:<>
 <b>{kind==="Leituras"&&current&&<span className="reading-client">{readingClient(current)}</span>}UC {current?.numero??linked?.numero??"—"}</b>{kind==="Leituras"?<><span>{item.estado}</span><span>Leitura · {item.leitura_kwh} kWh</span><span>Consumo · {item.consumo_kwh==null?"Aguardando":item.consumo_kwh+" kWh"}</span><strong>{item.protocolo_cemig?"Protocolo "+item.protocolo_cemig:"Sem protocolo"}</strong><span>Referência · {mesReferencia(item.data_programada)}</span><span>Programada para {item.data_programada?.slice(0,10).split("-").reverse().join("/")}</span>{item.estimativa_cemig!=null&&<span>Valor estimado da fatura Cemig · {Number(item.estimativa_cemig).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</span>}</>:<><span>{new Date(item.criado_em).toLocaleString("pt-BR")}</span><span>{item.estado}</span><strong>{item.protocolo?"Protocolo "+item.protocolo:"Sem protocolo registrado"}</strong></>}</>}
 </div>})}</section>
}

function ReadingSettings({unit,token,saved}:{unit:Item;token:string;saved:(data:Item)=>void}){
 const initial=unit.zona_localizacao || (unit.autoleitura_rural_ativa?"RURAL":"");
 const [zone,setZone]=useState(initial);
 const [enabled,setEnabled]=useState(!!unit.autoleitura_rural_ativa);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 async function save(){
   setBusy(true);setMessage("");
   try{
     const data=await portalRequest(token,"/clientes/unidade/"+encodeURIComponent(unit.id)+"/autoleitura","PATCH",
       {zona_localizacao:zone,autoleitura_rural_ativa:enabled});
     saved(data);setMessage("Configurações salvas.");
   }catch(e){setMessage((e as Error).message)}
   finally{setBusy(false)}
 }
 return <div>
   <strong>{readingLabel(unit)}</strong>
   <h3>Configurações de leitura</h3>
   <p>Autoleitura rural · {unit.autoleitura_rural_ativa?"Ativada":"Desativada"}</p>
   <div className="ae-tools">
     <label>Localização da UC<select value={zone} disabled={busy} onChange={e=>{
       setZone(e.target.value);setMessage("");if(e.target.value!=="RURAL")setEnabled(false);
     }}>
       <option disabled value="">Selecione</option><option value="RURAL">Rural</option><option value="URBANA">Urbana</option>
     </select></label>
     <label><input type="checkbox" disabled={busy||zone!=="RURAL"} checked={enabled} onChange={e=>{setEnabled(e.target.checked);setMessage("")}}/> Habilitar autoleitura rural</label>
     <button type="button" disabled={busy||!zone||(zone===initial&&enabled===!!unit.autoleitura_rural_ativa)} onClick={save}>{busy?"Salvando…":"Salvar configurações"}</button>
   </div>
   {message&&<p role="status">{message}</p>}
   <p>A autoleitura está disponível apenas para UCs rurais. Configure o envio automático à Cemig no app Gerador.</p>
 </div>;
}
