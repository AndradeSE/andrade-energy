import {portfolio,brMoney} from './portfolio'
import {hojeBrasilia} from './readingWindow'
export function ClientWallet({rows,masked,go}:{rows:Record<string,unknown>[];masked:boolean;go:(section:string)=>void}){
 const months=portfolio(rows).filter(row=>row.period<=hojeBrasilia().slice(0,7))
 const sum=months.reduce((s,m)=>({paid:s.paid+m.paid,due:s.due+m.total-m.paid-m.late,late:s.late+m.late}),{paid:0,due:0,late:0})
 return <section className="cx-panel"><h2>Resumo de pagamentos</h2>
 <p>Faturas da unidade selecionada até a competência atual.</p>
 {months.length?<div className="desk-summary">{([["A vencer",sum.due],["Em atraso",sum.late],["Total pago",sum.paid]] as const).map(([title,value])=><div key={title}><span>{title}</span><strong>{masked?"••••":brMoney(value)}</strong></div>)}</div>:<p>Nenhuma fatura disponível.</p>}
 <div className="nova-shortcuts"><button onClick={()=>go("Faturas")}>Consultar faturas</button><button onClick={()=>go("Histórico")}>Histórico de pagamentos</button></div></section>
}