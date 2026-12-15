import {useState} from "react";
import {range,series,type Point} from "./consumerPolicy";
import {hojeBrasilia} from "./readingWindow";
import {brMonth} from "./portfolio";
import MonthlyBars from "./MonthlyBars";
const fmt=(n:number|null,cash=false)=>n===null?"—":cash?n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):n.toLocaleString("pt-BR")+" kWh";
const sum=(rows:Point[])=>rows.reduce((n,p)=>n+Math.round((p.saved??0)*100),0)/100;
async function download(data:Point[],unit:string,year:string){
 const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
 const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica);
 const page=doc.addPage([595,842]);
 function write(t:string,x:number,y:number,size=11){page.drawText(t.replace(/[^\x20-\xff]/g," "),{x,y,size,font,color:rgb(.04,.24,.18)})}
 write("Demonstrativo de economia · "+year,38,780,21);write("UC "+unit+"  |  Valores em reais",38,750);
 const table=[["Mês","Sem desconto","Fatura","Economia","Situação"],...data.map(p=>[brMonth(p.period),fmt(p.before,true),fmt(p.total,true),fmt(p.saved,true),p.paid?"Paga":"Em aberto"])];
 table.forEach((r,i)=>r.forEach((v,j)=>write(v,[38,115,237,350,462][j],700-i*31)));
 write("Economia nos meses comparáveis: "+fmt(sum(data),true),38,253,15);
 write("Meses com valores comparáveis: "+data.filter(r=>r.saved!==null).length+" de 12.",38,223);
 write("Extrato informativo. Consulte a fatura original para pagamento.",38,197);
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([new Uint8Array(await doc.save())],{type:"application/pdf"}));a.download="economia-"+year+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const MESES=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const short=(period:string)=>MESES[Number(period.slice(5,7))-1]??brMonth(period);
// Gráficos no mesmo padrão da "Geração mensal" e da "Evolução da economia" do app Consumidor.
function Chart({rows,title,first,second,cash=false}:{rows:Point[];title:string;first:"used"|"before"|"saved"|"total";second?:"energy"|"total";cash?:boolean}){
 const empty=rows.every(r=>r[first]===null&&(!second||r[second]===null));
 const subtitle=first==="used"?"Consumo / compensação":first==="before"?"Sem desconto / fatura":first==="saved"?"Diferença em reais":"Valor da fatura · âmbar para faturas em aberto";
 const legend:[string,string]|undefined=first==="used"?["Consumo","Compensada"]:first==="before"?["Sem desconto","Fatura"]:undefined;
 const total=first==="saved"?fmt(sum(rows),true):undefined;
 return <MonthlyBars title={title} subtitle={subtitle} total={total} legend={legend} format={v=>fmt(v,cash)} emptyText="Sem dados neste período."
  bars={empty?[]:rows.map(r=>({label:short(r.period),value:r[first]===null?null:Number(r[first]),second:second?(r[second]===null?null:Number(r[second])):undefined,
   tone:first==="total"&&!r.paid||Number(r[first])<0?"alert" as const:undefined,
   hint:brMonth(r.period)+" · "+fmt(r[first],cash)+(second?" / "+fmt(r[second],cash):first==="total"?(r.paid?" · Paga":" · Em aberto"):"")}))}/>;
}
export default function ConsumerInsights({rows,unit,reportsOnly=false}:{reportsOnly?:boolean;rows:Record<string,any>[];unit:string}){
 const [view,changeView]=useState("Todos");
 const [n,select]=useState(6),[selected,year]=useState(""),[error,setError]=useState("");
 const month=hojeBrasilia().slice(0,7),all=series(rows,month),points=range(all,month,n);
 const years=[...new Set(all.map(p=>p.period.slice(0,4)))].reverse(),active=years.includes(selected)?selected:years[0];
 const annual=all.filter(p=>p.period.startsWith(active)),eligible=points.filter(p=>p.saved!==null),base=eligible.reduce((s,p)=>s+Number(p.before),0);
 const prior=points.filter(p=>p.period<month&&p.used!==null),avg=prior.reduce((s,p)=>s+Number(p.used),0)/prior.length,current=points.find(p=>p.period===month)?.used;
 const complete=eligible.filter(p=>p.period<month);
 if(reportsOnly)return <section className="cx-panel"><h2>Demonstrativo de economia</h2><p>UC {unit} · Selecione um ano para baixar o PDF.</p>{!active&&<p>Não há faturas disponíveis para esta unidade.</p>}{active&&<div className="cx-line"><select aria-label="Ano do demonstrativo" value={active} onChange={e=>year(e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select><button disabled={!annual.some(p=>p.saved!==null)} onClick={()=>void download(annual,unit,active).catch(()=>setError("Falha ao gerar o demonstrativo."))}>Baixar demonstrativo anual em PDF</button>{error}</div>}</section>
 return <section className="cx-panel"><div className="cx-line"><div><small>UC {unit}</small><h2>Energia e economia</h2></div>
 <select aria-label="Período dos gráficos" value={n} onChange={e=>select(+e.target.value)}>{[3,6,12].map(v=><option key={v} value={v}>Últimos {v} meses</option>)}</select></div>
 {eligible.length>0&&<div className="desk-summary"><div><span>Sem Andrade</span><strong>{fmt(base,true)}</strong></div><div><span>Com Andrade</span><strong>{fmt(eligible.reduce((v,p)=>v+(p.total??0),0),true)}</strong></div><div><span>Economia no período</span><strong>{fmt(sum(eligible),true)}</strong></div></div>}
 {eligible.length>0&&<p>Economia em {eligible.length} meses com dados <b>{fmt(sum(eligible),true)}</b>{base>0?" · "+(sum(eligible)*100/base).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%":""}</p>}
 {complete.length>=2&&<p>Projeção anual de <b>{fmt(sum(complete)*12/complete.length,true)}</b> pela média de {complete.length} meses anteriores, sem ajuste sazonal.</p>}
 {prior.length>=2&&avg>0&&current!=null&&current>avg&&<p className="cx-note">Consumo {Math.round((current/avg-1)*100)}% acima da média de {fmt(avg)} dos {prior.length} meses anteriores com dados.</p>}
 <div className="nova-shortcuts">{["Todos","Consumo","Economia","Pagamentos"].map(v=><button key={v} aria-pressed={view===v} onClick={()=>changeView(v)}>{v}</button>)}</div>
 {points.length?<div className="cx-grid" data-view={view}><Chart rows={points} title="Consumo e energia compensada" first="used" second="energy"/><Chart rows={points} title="Com e sem desconto" first="before" second="total" cash/><Chart rows={points} title="Evolução da economia" first="saved" cash/><Chart rows={points} title="Histórico de pagamentos" first="total" cash/></div>:<p>Sem faturas para o período escolhido.</p>}
 {active&&<div className="cx-line"><select aria-label="Ano do demonstrativo" value={active} onChange={e=>year(e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select><button disabled={!annual.some(p=>p.saved!==null)} onClick={()=>void download(annual,unit,active).catch(()=>setError("Falha ao gerar o demonstrativo."))}>Baixar demonstrativo anual em PDF</button>{error}</div>}</section>
}