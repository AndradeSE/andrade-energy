import AnnualReport from "./AnnualReport";
import {CollectionCalendar} from "./WorkspaceViews";
import {invoiceGroup} from "./invoiceStatus";
import { useState } from "react";
import { portfolio,brMonth,brMoney } from "./portfolio";
import { hojeBrasilia } from "./readingWindow";
export default function FinanceReport({plant,rows,wallet,invoices,reportsOnly=false}:{plant:string;reportsOnly?:boolean;rows:Record<string,unknown>[];wallet?:()=>void;invoices:()=>void}){
 const today=hojeBrasilia().slice(0,7);
 const list=portfolio(rows).filter(m=>m.period<=today);
 const [period,select]=useState(today);
 const entry=list.find(m=>m.period===period);
 const trend=list.filter(m=>m.period<=period).slice(-12).reverse();
 const max=Math.max(1,...trend.map(m=>m.total));
 const previous=list.find(m=>m.period<period && new Date(m.period+"-01T12:00:00Z").getTime()===Date.UTC(+period.slice(0,4),+period.slice(5)-2,1,12));
 function exportHistory(){
  const lines=[["Competência","Faturado","Pago","Em aberto","Em atraso"],...trend.map(m=>[brMonth(m.period),...[m.total,m.paid,m.total-m.paid,m.late].map(v=>(v/100).toFixed(2).replace(".",","))])];
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob(["\uFEFF"+lines.map(row=>row.join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  a.download="recebimentos-"+period+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 }
 return <div className="generator-overview"><AnnualReport rows={rows} plant={plant}/>
 <section className="plant-summary ae-summary"><header><h2>{reportsOnly?"Histórico de recebimentos":"Faturas unificadas"}</h2>
 <select aria-label="Competência financeira" value={period} onChange={e=>select(e.target.value)}>{[...new Set([today,...list.map(m=>m.period)])].sort().reverse().map(p=><option key={p} value={p}>{brMonth(p)}</option>)}</select></header>
 {!reportsOnly && (entry ? <div className="ae-kpis">{[["Faturado",entry.total],["Pago",entry.paid],["Em aberto",entry.total-entry.paid],["Vencido",entry.late]].map(([label,v])=><div key={label}>{label}<strong>{brMoney(Number(v))}</strong></div>)}</div>:<p>Nenhuma fatura consolidada nessa competência.</p>)}
 {!reportsOnly && entry && <div className="wf-strip">{[["Em aberto sem atraso",brMoney(entry.total-entry.paid-entry.late)],["Inadimplência",entry.total>0?(100*entry.late/entry.total).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%":"—"],["Recebido vs. mês anterior",previous?brMoney(entry.paid-previous.paid):"Sem base"]].map(([label,v])=><div key={label}><span>{label}</span><strong>{v}</strong></div>)}</div>}
 </section>
 {!reportsOnly && <CollectionCalendar rows={rows.filter(r=>portfolio([r]).some(m=>m.period<=today)&&["Vencidas","Pendentes"].includes(invoiceGroup(r)))}/>}
 <section className="plant-panel" id="finance-reports" tabIndex={-1}><h2>Recebimentos por competência</h2><p>Inclui a parcela da distribuidora. Os pagamentos são agrupados pelo mês da fatura.</p>
 {trend.map(m=><button type="button" className="ae-trend" key={m.period} onClick={()=>select(m.period)}><b>{brMonth(m.period)}</b><span><i style={{width:m.total/max*100+"%"}}><i style={{width:(m.total?m.paid/m.total*100:0)+"%"}}/></i></span><span>{brMoney(m.paid)} de {brMoney(m.total)}</span></button>)}
 <div className="ae-tools"><button disabled={!trend.length} onClick={exportHistory}>Exportar histórico CSV</button><button onClick={invoices}>Consultar faturas</button>{wallet&&<button onClick={wallet}>Carteira e transferências</button>}</div></section></div>
}
