import ReadingBoard from "./ReadingBoard";
import {useState,useEffect} from "react";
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
 return <section className="plant-panel"><div className="ae-tools"><h2>{kind}</h2><button onClick={()=>setRefresh(v=>v+1)}>Atualizar</button></div><p>{sources[kind].hint}</p>
 {kind==="Leituras"&&units.length>0&&<ReadingBoard units={units} token={token} apiUrl={apiUrl} onOpen={id=>{if(unit!==id){setItems(undefined);setUnit(id)}}}/>}
 {kind==="Leituras" && units.length>0 && <div className="ae-tools"><select aria-label="Unidade da leitura" value={unit} onChange={e=>{setItems(undefined);setUnit(e.target.value)}}>{units.map(u=><option key={u.id} value={u.id}>UC {u.numero} {u.apelido||""} {u.autoleitura_rural_ativa?"· Rural":""}</option>)}</select></div>}
 {error?<p role="alert">{error}</p>:!items?<p role="status">Consultando…</p>:!items.length?<p className="data-state">{kind==="Leituras" && unit?"Nenhuma leitura registrada nesta UC.":"Nenhum registro encontrado para esta usina."}</p>:items.map(item=>{
 const current=units.find(u=>String(u.id)===unit); const linked=Array.isArray(item.unidades_consumidoras)?item.unidades_consumidoras[0]:item.unidades_consumidoras;
 return <div className="ae-reconcile" key={item.id}>
 {kind==="Inversores"?<><b>{item.provedor} · {item.modelo || "Modelo não informado"}</b><span>{item.status}</span><span>Última sincronização · {item.ultima_sincronizacao_em?new Date(item.ultima_sincronizacao_em).toLocaleString("pt-BR"):"Sem registro"}</span></>:<>
 <b>UC {current?.numero??linked?.numero??"—"}</b>{kind==="Leituras"?<><span>{item.estado}</span><span>Leitura · {item.leitura_kwh} kWh</span><span>Consumo · {item.consumo_kwh==null?"Aguardando":item.consumo_kwh+" kWh"}</span><strong>{item.protocolo_cemig?"Protocolo "+item.protocolo_cemig:"Sem protocolo"}</strong><span>Programada para {item.data_programada?.slice(0,10).split("-").reverse().join("/")}</span></>:<><span>{new Date(item.criado_em).toLocaleString("pt-BR")}</span><span>{item.estado}</span><strong>{item.protocolo?"Protocolo "+item.protocolo:"Sem protocolo registrado"}</strong></>}</>}
 </div>})}</section>
}
