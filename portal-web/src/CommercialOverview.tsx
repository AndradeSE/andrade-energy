import { ArrowUpRight, CalendarClock, CircleAlert, CircleCheck, Clock3, TrendingUp, UsersRound } from "lucide-react";
import { hojeBrasilia } from "./readingWindow";
import { commercialSummary } from "./commercialSummary";
import "./commercial-overview.css";

export const commercialPages = ["Gestão comercial","Pagamentos","Monitoramento","Planos","Assinaturas","Transferências","Nova assinatura"];
const money = (value: number) => Number.isFinite(value) ? value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}) : "—";
const day = (iso?: string) => iso?.slice(0,10).split("-").reverse().join("/") || "—";

export function CommercialOverview({data,go}: {data:any; go:(page:string)=>void}) {
  const today = hojeBrasilia();
  const period = data.financeiro?.competencia || today.slice(0,7);
  const {months,late,trials,delinquent} = commercialSummary(data.cobrancas ?? [],data.assinaturas ?? [],today,period);
  const max = Math.max(...months.map(m=>m.value),1);
  const cards = [
    {title:"Receita prevista",value:data.resumo?.receitaMensalPrevista,icon:TrendingUp,page:"Assinaturas",note:"Mensal equivalente"},
    {title:"Recebido",value:data.financeiro?.recebidoNoMes,icon:CircleCheck,page:"Pagamentos",note:"Pagamentos confirmados"},
    {title:"Pendente",value:data.financeiro?.pendenteNoMes,icon:Clock3,page:"Pagamentos",note:"Em aberto no mês"},
    {title:"Vencido",value:data.financeiro?.vencidoNoMes,icon:CircleAlert,page:"Pagamentos",note:"Em atraso no mês"},
  ];
  const tasks = [
    {label:"Cobranças vencidas",count:late.length,icon:CircleAlert,page:"Pagamentos",detail:late.length ? [late[0].assinatura?.gerador?.nome, day(late[0].vencimento)].filter(Boolean).join(" · ") : "Nenhuma cobrança vencida"},
    {label:"Assinaturas inadimplentes",count:delinquent.length,icon:UsersRound,page:data.acessoColaborador ? "Monitoramento" : "Assinaturas",detail:delinquent[0]?.gerador?.nome || (delinquent.length ? "Consultar assinaturas" : "Nenhuma inadimplência")},
    {label:"Testes a vencer",count:trials.length,icon:CalendarClock,page:"Monitoramento",detail:trials.length ? [trials[0].gerador?.nome,day(trials[0].fim_teste_em)].filter(Boolean).join(" · ") : "Nenhum nos próximos 7 dias"},
  ];
  return <div className="sales-home">
    <div className="sales-intro"><span>Resumo mensal · {period.split("-").reverse().join("/")}</span>
      {!data.acessoColaborador && <button onClick={()=>go("Nova assinatura")}>+ Nova assinatura</button>}
    </div>
    {data.financeiro && <div className="sales-kpis">{cards.map(({title,value,icon:Icon,page,note})=>
      <button key={title} onClick={()=>go(page)}><span><Icon size={18}/>{title}</span>
        <strong>{money(value)}</strong><small>{note}</small></button>)}</div>}
    <div className="sales-grid">
      {data.financeiro && <section><h2>Receita de assinaturas</h2>
        <p>Valores pagos em reais por competência · últimos 6 meses</p>
        {months.some(m=>m.value>0) ? <div className="sales-chart">{months.map(({key,label,value})=>
          <div key={key} title={key+" · "+money(value)}><small aria-label={money(value)}>{new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(value)}</small>
            <i aria-hidden="true" style={{height:value>0?Math.max(3,Math.round(value/max*116)):0}}/><b>{label}</b></div>)}</div>
          : <p className="sales-empty">Sem pagamentos confirmados nessas competências.</p>}
      </section>}
      <section><h2>Precisa de atenção</h2><p>Pendências e testes que terminam em até 7 dias</p>
        {tasks.filter(task => task.page!=="Pagamentos" || data.financeiro).map(({icon:Icon,label,count,detail,page})=>
          <button className="sales-task" key={label} onClick={()=>go(page)}>
            <Icon size={19}/><span>{label}<small>{detail}</small></span><b>{count}</b><ArrowUpRight size={16}/>
          </button>)}
      </section>
    </div>
    <div className="sales-summary">
      <button onClick={()=>go(data.acessoColaborador ? "Monitoramento" : "Assinaturas")}>Assinaturas <strong>{data.resumo?.total ?? "—"}</strong></button>
      <button onClick={()=>go("Monitoramento")}>Ativas ou em teste <strong>{data.resumo?.ativas ?? "—"}</strong></button>
      {data.financeiro && <button onClick={()=>go("Transferências")}>Total recebido <strong>{money(data.financeiro.totalRecebido)}</strong></button>}
    </div>
  </div>;
}
