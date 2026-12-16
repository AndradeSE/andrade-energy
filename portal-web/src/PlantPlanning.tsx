import {useEffect,useState} from "react";
import {apiFetch} from "./apiClient";
import {hojeBrasilia} from "./readingWindow";
import {brMonth} from "./portfolio";
import {sortableMonth} from "./realDiscountCalculator";

type Alert={label:string;detail:string;action:string;open:()=>void};
export type Links={id:string;operation?:()=>void;allocation?:()=>void;outages?:()=>void};
const reais=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const energia=(n:number)=>n.toLocaleString("pt-BR",{maximumFractionDigits:1})+" kWh";
export function Pending({links,token,overdue,invoices,invoiceError}:{links:Links;token?:string;overdue?:{count:number;total:number};invoices?:()=>void;invoiceError:boolean}){
 const [state,set]=useState<{rows:Alert[];errors:string[];loading:boolean}>({rows:[],errors:[],loading:true});
 const [retry,refresh]=useState(0);
 const month=hojeBrasilia().slice(0,7);
 const {id,operation,allocation,outages}=links;
 useEffect(()=>{
  const c=new AbortController();
  const plant=encodeURIComponent(id);
  const jobs:Promise<void>[]=[];
  const rows:Alert[]=[],errors:string[]=[];
  set({rows:[],errors:[],loading:true});
  function query(name:string,path:string,parse:(d:any)=>void){
   jobs.push(apiFetch("/api/"+path,{headers:{Authorization:"Bearer "+token},signal:c.signal})
    .then(async r=>{if(!r.ok)throw Error();parse(await r.json())}).catch(()=>{errors.push(name)}));
  }
  if(id && token && operation)query("Fechamento","fechamentos/resumo?usinaId="+plant+"&competencia="+month,d=>{
   if(!Array.isArray(d.alertas))throw Error();
   const msgs=[...new Set<string>(d.alertas.filter(Boolean))];
   if(msgs.length)rows.push({label:"Fechamento · "+brMonth(month),detail:msgs.join(" "),action:"Ver operação",open:operation});
  });
  if(id && token && allocation)query("Rateio","usinas/"+plant+"/rateio-configuracao?competencia="+month,d=>{
   if(d.progresso?.competencia!==month || !Number.isFinite(d.progresso.restantes))throw Error();
   const n=d.progresso.restantes;
   if(n>0)rows.push({label:"Rateio · "+brMonth(month),detail:n+" de "+d.progresso.total+" faturas obrigatórias pendentes",action:"Conferir rateio",open:allocation});
  });
  if(id && token && outages)query("Falta de energia","clientes/falta-energia/usinas/"+plant,d=>{
   if(!Array.isArray(d))throw Error();
   const n=d.filter(x=>["PENDENTE","EM_ENVIO","EM_REVISAO"].includes(x.estado)).length;
   if(n)rows.push({label:"Falta de energia",detail:n+" sem confirmação entre os últimos 50 chamados",action:"Ver chamados",open:outages});
  });
  Promise.all(jobs).then(()=>{if(!c.signal.aborted)set({rows,errors,loading:false})});
  return ()=>c.abort();
 },[id,token,month,retry,!!operation,!!allocation,!!outages]);
 const items=[...state.rows];
 if(overdue?.count && invoices)items.unshift({label:"Cobrança",detail:overdue.count+" "+(overdue.count===1?"fatura vencida":"faturas vencidas")+" · "+reais(overdue.total),action:"Ver vencidas",open:invoices});
 const errors=invoiceError?[...state.errors,"Faturas"]:state.errors;
 if(!operation && !allocation && !outages && !invoices)return null;
 const busy=state.loading||!!invoices&&!overdue&&!invoiceError;
 return <section className="plant-panel ae-tasks"><header><h2>Central de pendências</h2><small>Posição atual</small></header>
 {items.map(i=><div key={i.label}><strong>{i.label}</strong><span>{i.detail}</span><button onClick={i.open}>{i.action}</button></div>)}
 {busy?<p role="status">Conferindo pendências…</p>:!items.length&&!errors.length?<p>Nenhuma pendência nas consultas disponíveis.</p>:null}
 {errors.length>0&&<p role="status">Consulta indisponível · {errors.join(", ")} {state.errors.length>0&&<button onClick={()=>refresh(retry+1)}>Tentar novamente</button>}</p>}
 </section>
}
type Sample={month:string;value:number|null};
function series(data:Sample[],now:number){
 const list=new Map<number,number>();
 for(const x of data){
  const key=sortableMonth(x.month),serial=Math.floor(key/100)*12+key%100;
  if(key && serial<now && serial>=now-6 && x.value!=null && Number.isFinite(x.value) && x.value>=0)list.set(serial,x.value);
 }
 const values=[...list.values()];
 return {count:values.length,mean:values.length>=2?values.reduce((s,v)=>s+v,0)/values.length:null};
}
export function Projections({generation,revenue,available}:{generation:Sample[];revenue?:Sample[];available:number|null}){
 const [months,setMonths]=useState(3),[delta,setDelta]=useState(0),[price,setPrice]=useState("");
 const [year,m]=hojeBrasilia().split("-").map(Number),now=year*12+m;
 const g=series(generation,now),r=series(revenue??[],now);
 const factor=months*(1+delta/100);
 const rate=Number(price.replace(",","."));
 const extra=available!=null && available>0 && Number.isFinite(rate) && rate>0?available*rate*months:null;
 return <section className="plant-panel ae-plan"><header><h2>Projeções da usina</h2><select aria-label="Horizonte da projeção" value={months} onChange={e=>setMonths(Number(e.target.value))}>{[1,3,6,12].map(n=><option key={n} value={n}>{n} {n===1?"mês":"meses"}</option>)}</select></header>
 <div className="ae-scenarios">{[-10,0,10].map(x=><button key={x} aria-pressed={delta===x} onClick={()=>setDelta(x)}>{x===0?"Média histórica":x<0?"−10%":"+10%"}</button>)}</div>
 <dl>{[{name:"Geração projetada",s:g,format:energia},...(revenue?[{name:"Receita bruta da usina",s:r,format:reais}]:[])].map(({name,s,format})=><div key={name}><dt>{name}</dt><dd>{s.mean==null?"Histórico insuficiente":format(s.mean*factor)}</dd><small>{s.count} de 6 meses com dados</small></div>)}</dl>
 <p>Usa a média dos seis meses anteriores com dados, incluindo zeros registrados. Exige ao menos dois meses por indicador. O cenário aplica a mesma variação à geração e à receita, sem ajuste sazonal.</p>
 {revenue&&<div className="ae-sim"><label>Preço de venda por kWh (R$)<input inputMode="decimal" value={price} placeholder="Ex. 0,65" onChange={e=>setPrice(e.target.value)}/></label>
 <div>Receita adicional potencial <strong>{extra==null?"—":reais(extra)}</strong><small>{available==null||available<=0?"Sem saldo positivo informado.":"Simula a venda de "+energia(available)+" por mês ao preço informado, separada da projeção histórica."}</small></div></div>}
 </section>
}
