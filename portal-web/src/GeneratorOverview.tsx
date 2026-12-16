import {PaletteHome, Period} from "./PaletteHome"
import { OverdueNotice } from "./OverdueNotice";
import { descontoRealMedio } from "./desempenho-usina";
import {Pending,Projections,type Links} from "./PlantPlanning";
import { portfolio,brMoney } from "./portfolio";
import { invoiceGroup } from "./invoiceStatus";
import { useEffect, useState, type ReactNode } from "react";
import { sortableMonth } from "./realDiscountCalculator";
import "./generator-overview.css";
import { apiFetch } from "./apiClient";
import MonthlyBars from "./MonthlyBars";
const MESES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
function shortMonth(value: string) {
  const month = sortableMonth(value);
  return month ? MESES[(month % 100) - 1] ?? monthLabel(value) : value;
}

type MonthlyReading = { competencia: string; energiaGerada?: number; energia_gerada?: number };
type MonthlyRevenue = { competencia: string; faturado: number; recebido: number };
type FinancialPerformance = {
  faturadoMes?: number; recebidoMes?: number; descontoMes?: number; descontoMedio?: number;
  investimento?: number; recebidoHistorico?: number; retornoBrutoMeses?: number;
  historico?: MonthlyRevenue[];
};
type Plant = { nome?: string; numero_instalacao?: string; distribuidora?: string; endereco?: string; status?: string; tipo_gd?: string; potencia_kwp?: number; geracao_media?: number; investimento?: number };
type Dashboard = {
  usina?: Plant; historico?: MonthlyReading[]; competencia?: string; energiaGerada?: number;
  energiaTotal?: number; energiaDisponivel?: number; clientes?: number; receitaPrevista?: number;
  ocupacao?: number; desempenho?: FinancialPerformance;
};


const moneyFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numberFormat = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const percentFormat = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
function measurement(value: unknown) {
  return value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
}
const money = (value: unknown) => measurement(value) == null ? "—" : moneyFormat.format(Number(value));
const quantity = (value: unknown, unit = "") => {
  const number = measurement(value);
  if (number == null) return "—";
  return unit === "%" ? percentFormat.format(number / 100) : numberFormat.format(number) + (unit ? "\u00a0" + unit : "");
};
function monthLabel(value: string) {
  const month = sortableMonth(value);
  return month ? String(month % 100).padStart(2, "0") + "/" + Math.floor(month / 100) : value;
}

export default function GeneratorOverview({ weather,openBills,links,dashboard, plant, openFinance, inverterEndpoint, token, children, overdueEndpoint, openOverdue }: {
  weather:ReactNode; openBills?:()=>void; links:Links; dashboard: Dashboard; plant?: Plant; openFinance?: () => void; inverterEndpoint?: string; token?: string; children?: ReactNode; overdueEndpoint?: string; openOverdue?: () => void;
}) {
  const [months, setMonths] = useState(6);
  const [inverterCount, setInverterCount] = useState<number | null>(null);
  useEffect(() => {
    if (!inverterEndpoint || !token) return;
    const controller = new AbortController();
    void apiFetch(inverterEndpoint, { headers: { Authorization: "Bearer " + token }, signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(rows => { if (!controller.signal.aborted && Array.isArray(rows)) setInverterCount(rows.length); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [inverterEndpoint, token]);
  const [realDiscount,setRealDiscount]=useState<number|null>(null);
  const [bills,setBills]=useState<Record<string,unknown>[]>();
  const [totals,setTotals]=useState<ReturnType<typeof portfolio>>([]);
  const [invoiceError,setInvoiceError]=useState(false);
  const [vencidas, setVencidas] = useState<Record<string, unknown>[]>();
  const [competenciaFinanceira, setCompetenciaFinanceira] = useState("");
  useEffect(() => {
    if (!overdueEndpoint || !token) return;
    const controller = new AbortController();
    void apiFetch(overdueEndpoint, { headers: { Authorization: "Bearer " + token }, signal: controller.signal })
      .then(async response => response.ok ? await response.json() : null)
      .then(data => {
        if(controller.signal.aborted)return; if(!Array.isArray(data)){setInvoiceError(true);return} setInvoiceError(false);
        setBills(data); setTotals(portfolio(data));
        setRealDiscount(descontoRealMedio(data));
        const contas = data.filter(item => invoiceGroup(item)==="Vencidas");
        setVencidas(contas);
      }).catch(() => {if(!controller.signal.aborted)setInvoiceError(true)});
    return () => controller.abort();
  }, [overdueEndpoint, token]);
  const selected = { ...plant, ...dashboard.usina };
  const capacity = measurement(selected?.potencia_kwp);
  const average = measurement(selected?.geracao_media);
  const finance = openFinance ? dashboard.desempenho : undefined;
  const history = (dashboard.historico ?? []).map(row => ({
    month: row.competencia, energy: measurement(row.energiaGerada ?? row.energia_gerada),
  })).filter(row => sortableMonth(row.month) && row.energy != null && row.energy >= 0)
    .sort((a, b) => sortableMonth(a.month) - sortableMonth(b.month));
  const nowParts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).formatToParts(new Date());
  const today = Number(nowParts.find(part => part.type === "year")?.value) * 100 + Number(nowParts.find(part => part.type === "month")?.value);
  const currentMonth = sortableMonth(competenciaFinanceira) || today;
  const serial = (key:number) => Math.floor(key / 100)*12 + key%100;
  const inPeriod = (label:string) => {
    const age = serial(currentMonth)-serial(sortableMonth(label));
    return age >= 0 && age < months;
  };
  const currentLabel = String(currentMonth % 100).padStart(2, "0") + "/" + Math.floor(currentMonth / 100);
  const references=bills?.filter(b=>sortableMonth(String(b.referencia??''))===currentMonth && invoiceGroup(b)!=="Outras" && !/^(ANEXADA|CADASTRO|EXCLUIDA)$/i.test(String(b.status)))
  const injected=references?.length && references.every(b=>measurement(b.energia_injetada)!=null)
    ? references.reduce((sum,b)=>sum+Number(b.energia_injetada),0) : null
  const current = history.find(row => sortableMonth(row.month) === currentMonth);
  const previousKey = currentMonth % 100 === 1 ? (Math.floor(currentMonth / 100) - 1) * 100 + 12 : currentMonth - 1;
  const previous = history.find(row => sortableMonth(row.month) === previousKey);
  const currentEnergy = current?.energy ?? (sortableMonth(dashboard.competencia ?? "") === currentMonth ? measurement(dashboard.energiaGerada) : null);
  const variation = currentEnergy != null && previous?.energy && previous.energy > 0 ? (currentEnergy / previous.energy - 1) * 100 : null;
  const specificYield = currentEnergy != null && capacity && capacity > 0 ? currentEnergy / capacity : null;
  const shown = history.filter(row=>inPeriod(row.month));
  const maxGeneration = Math.max(1, ...shown.map(row => row.energy ?? 0));
  const productionTotal = shown.reduce((sum, row) => sum + (row.energy ?? 0), 0);
  const generated = shown.filter(row => (row.energy ?? 0) > 0);
  const generationAverage = generated.length ? generated.reduce((sum, row) => sum + (row.energy ?? 0), 0) / generated.length : 0;
  const averageGap = currentEnergy != null && average != null && average > 0
    ? (currentEnergy / average - 1) * 100 : null;
  const occupancy = measurement(dashboard.ocupacao);
  const occupancyBar = Math.min(100, Math.max(0, occupancy ?? 0));
  const availableEnergy = measurement(dashboard.energiaDisponivel);
  const revenueHistory = (finance?.historico ?? []).filter(row => sortableMonth(row.competencia))
    .sort((a, b) => sortableMonth(a.competencia) - sortableMonth(b.competencia));
  const unified=totals.find(m=>sortableMonth(m.period)===currentMonth);
  const periods = [...new Set([...totals.map(m=>m.period),...history.map(r=>r.month), ...revenueHistory.map(r=>r.competencia)].map(monthLabel))].filter(m=>sortableMonth(m)<today).sort((a,b)=>sortableMonth(b)-sortableMonth(a));
  const receipts = revenueHistory.filter(r=>inPeriod(r.competencia));
  const receivedTotal = receipts.reduce((sum, row) => sum + (Number(row.recebido) || 0), 0);
  const mesFinanceiro = receipts.find(row => sortableMonth(row.competencia) === currentMonth);
  const billed = measurement(mesFinanceiro?.faturado ?? (today===currentMonth ? finance?.faturadoMes : null));
  const received = measurement(mesFinanceiro?.recebido ?? (today===currentMonth ? finance?.recebidoMes : null));
  const pending = billed != null && received != null ? Math.max(0, billed - received) : null;
  const collection = billed && billed > 0 && received != null ? received * 100 / billed : null;
  const operations = [
    ["Potência instalada", quantity(capacity, "kWp")],
    ["Média de produção · 12 meses", quantity(average, "kWh")],
    ["Produtividade específica", quantity(specificYield, "kWh/kWp")],
    ["Geração acumulada", quantity(dashboard.energiaTotal, "kWh")],
    ["Clientes ativos", quantity(dashboard.clientes)],
    ...(openFinance ? [["Receita prevista · atual", money(dashboard.receitaPrevista)]] : []),
    ...(inverterEndpoint ? [["Inversores vinculados", quantity(inverterCount)]] : []),
  ];
  const [demand,setDemand]=useState("");
  const invested=measurement(finance?.investimento ?? selected?.investimento);
  const gross=measurement(finance?.recebidoHistorico);
  const recovery = invested != null && invested > 0 && gross != null ? Math.max(0,gross/invested) : null;
  const paybackMonths = measurement(finance?.retornoBrutoMeses);
  const financialMetrics = [
    ["Investimento cadastrado", invested != null && invested > 0 ? money(invested) : "Não informado"],
    ["Recebido no histórico", money(gross)],
    ["Faturado no mês atual", money(finance?.faturadoMes)],
    ["Recebido da competência atual", money(finance?.recebidoMes)],
    ["Desconto médio na tarifa", quantity(finance?.descontoMedio, "%")],
    ["Desconto médio real para o cliente", quantity(realDiscount, "%")],
    ["Desconto concedido no mês atual", money(finance?.descontoMes)],
  ];

  return <div className="generator-overview">

    {overdueEndpoint && openOverdue && vencidas && <OverdueNotice bills={vencidas} open={openOverdue} />}
    <PaletteHome month={String(currentMonth).slice(0,4)+"-"+String(currentMonth).slice(4)} amount={billed}
      energy={currentEnergy} secondary={(dashboard.historico?.find(r=>sortableMonth(r.competencia)===currentMonth) as {energiaInjetada?:number}|undefined)?.energiaInjetada??injected}
      received={received} financial={!!openFinance} history={finance?.historico??[]} details={openFinance}
      invoices={bills} error={invoiceError} openBills={overdueEndpoint?openBills:undefined} weather={weather}
      period={<Period><select aria-label="Competência do resumo" value={competenciaFinanceira} onChange={e=>setCompetenciaFinanceira(e.target.value)}>
        <option value="">{new Date(Math.floor(today/100),today%100-1,1).toLocaleDateString("pt-BR",{month:"long",year:"numeric"}).replace(/^./,s=>s.toUpperCase())}</option>
        {periods.map(p=><option key={p}>{p}</option>)}</select></Period>}/>
    <details className="ph-more"><summary>Desempenho da usina e ocupação</summary>
    <section className="energy-home" aria-label="Resumo da competência">
      <div className="eh-head"><h2>Desempenho da usina</h2>
        <select aria-label="Competência do painel" value={competenciaFinanceira} onChange={e=>setCompetenciaFinanceira(e.target.value)}>
          <option value="">{monthLabel(String(today).slice(0,4)+"-"+String(today).slice(4))} · Atual</option>
          {periods.map(p=><option key={p}>{p}</option>)}
        </select>
      </div>
      <div className="eh-grid">
        <article className="eh-hero">
          <span>{openFinance ? "Receita faturada" : "Geração de energia"}</span>
          <strong>{openFinance ? money(billed) : quantity(currentEnergy,"kWh")}</strong>
          {openFinance ? <>
            <div className="eh-track" aria-hidden="true"><i style={{width:Math.min(100,Math.max(0,collection??0))+"%"}}/></div>
            <div className="eh-line"><span>{collection==null ? "Competência "+currentLabel : quantity(collection,"%")+" recebido"}</span><button onClick={openFinance}>Ver financeiro ↗</button></div>
          </> : <span>Competência {currentLabel}</span>}
        </article>
        {openFinance && <article className="eh-card">
          <div className="eh-line"><span><i className="eh-dot"/>Recebido</span><b>{money(received)}</b></div>
          <div className="eh-line"><span><i className="eh-dot amber"/>A receber</span><b>{money(pending)}</b></div>
        </article>}
        <article className="eh-card">
          <span>{openFinance ? "Geração de energia" : "Potência instalada"}</span>
          <strong>{openFinance ? quantity(currentEnergy,"kWh") : quantity(capacity,"kWp")}</strong>
          {openFinance && shown.length>1 && <div className="eh-spark" aria-label="Histórico de geração">{shown.map(row=><i key={row.month} title={monthLabel(row.month)+" · "+quantity(row.energy,"kWh")} style={{height:Math.max(3,100*(row.energy??0)/maxGeneration)+"%"}}/>)}</div>}
          {openFinance && <small>{variation==null?"Sem comparação anterior":(variation>0?"+":"")+quantity(variation,"%")+" vs. mês anterior"}</small>}
        </article>
        <article className="eh-card">
          <span>Ocupação atual</span><strong>{quantity(occupancy,"%")}</strong>
          <div className="eh-track" aria-hidden="true"><i style={{width:occupancyBar+"%"}}/></div>
          <small>{quantity(availableEnergy,"kWh")} disponíveis para rateio</small>
        </article>
      </div>
    </section></details>
    <Pending links={links} token={token} overdue={vencidas} invoiceError={invoiceError} invoices={overdueEndpoint?openOverdue:undefined}/>
    {children}

    {openFinance && unified && <div className="ae-reconcile"><b>Faturas unificadas · {currentLabel}</b><span>Total <strong>{brMoney(unified.total)}</strong></span><span>Pago <strong>{brMoney(unified.paid)}</strong></span><span>Em aberto <strong>{brMoney(unified.total-unified.paid)}</strong></span><button onClick={openFinance}>Ver financeiro</button></div>}
    {variation!=null && variation<0 && <p className="ae-notice">A geração caiu {quantity(-variation,"%")} em relação ao mês anterior. Confira se a medição do período está completa.</p>}
    {openFinance && <section className="ae-payback" aria-labelledby="payback-heading">
      <div className="payback-top">
        <div><h2 id="payback-heading">Payback bruto estimado</h2>
          <strong>{paybackMonths == null || !invested || invested < 0 ? "Sem dados suficientes" : quantity(paybackMonths, paybackMonths === 1 ? "mês" : "meses")}</strong>
        </div>
        <div>{recovery == null ? <p>{!invested || invested < 0 ? "Informe o investimento no cadastro da usina." : "Histórico de recebimentos indisponível."}</p> :
          <><span>Recuperação bruta do investimento <b>{percentFormat.format(recovery)}</b></span>
            <div className="payback-track" aria-hidden="true"><i style={{width: Math.min(100,recovery*100)+"%"}} /></div></>}
        </div>
      </div>
      <dl>{financialMetrics.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <small>O payback líquido depende do fluxo de caixa e dos custos operacionais.</small>
    </section>}

    <div className="generator-home-charts">
      {/* Mesmo padrão da "Geração mensal" e da "Receita mensal" do app Gerador. */}
      <MonthlyBars
        title="Geração mensal"
        total={"ϟ " + quantity(productionTotal, "kWh")}
        subtitle={"Total no período de " + shown.length + (shown.length === 1 ? " mês" : " meses")}
        action={<select aria-label="Período dos dois gráficos" value={months} onChange={event => setMonths(Number(event.target.value))}>
          <option value={6}>6 meses até {currentLabel}</option><option value={12}>12 meses até {currentLabel}</option>
        </select>}
        bars={shown.map(row => ({ label: shortMonth(row.month), value: row.energy == null || row.energy < 0 ? null : row.energy, hint: monthLabel(row.month) + " · " + quantity(row.energy, "kWh") }))}
        format={value => quantity(value, "kWh")}
        reference={generationAverage > 0 ? { value: generationAverage, label: "Média mensal da usina" } : undefined}
        emptyText="Ainda não há produção mensal registrada."
      />
      {openFinance && <MonthlyBars
        title="Receita mensal"
        total={receipts.length ? money(receipts[receipts.length - 1].faturado) : undefined}
        subtitle={receipts.length ? "Faturado e recebido por mês · recebido no período: " + money(receivedTotal) : undefined}
        action={<button className="tool-button" type="button" onClick={openFinance}>Abrir Financeiro</button>}
        bars={receipts.map(row => ({ label: shortMonth(row.competencia), value: Math.max(0, Number(row.faturado) || 0), second: Math.max(0, Number(row.recebido) || 0), hint: monthLabel(row.competencia) + " · " + money(row.faturado) + " faturados · " + money(row.recebido) + " recebidos" }))}
        legend={["Faturado", "Recebido"]}
        format={value => money(value)}
        emptyText="Ainda não há histórico financeiro nesta usina."
      />}
    </div>
    <Projections generation={history.map(x=>({month:x.month,value:x.energy}))} available={availableEnergy} revenue={openFinance?revenueHistory.map(x=>({month:x.competencia,value:measurement(x.faturado)})):undefined}/>
    <div className="ae-pair">
    <section className="plant-panel plant-utilization" aria-labelledby="plant-utilization-title">
      <header className="plant-section-header">
        <div><h2 id="plant-utilization-title">Capacidade para rateio</h2><p>Projeção atual</p></div>
        <strong>{quantity(occupancy, "%")} ocupada</strong>
      </header>
      {occupancy != null && <meter min={0} max={100} value={occupancyBar} aria-label="Ocupação projetada da usina" />}
      <dl className="plant-money-grid">
        <div><dt>Energia disponível para alocação</dt><dd>{quantity(availableEnergy, "kWh")}</dd></div>
        <div><dt>Geração de {currentLabel} vs. média</dt><dd>{averageGap == null ? "—" : (averageGap > 0 ? "+" : "") + quantity(averageGap, "%")}</dd></div>
      </dl>
      <label>Consumo por nova UC (kWh/mês)<input type="number" min="1" placeholder="Ex. 300" value={demand} onChange={e=>setDemand(e.target.value)} /></label>
      <p>{Number(demand)>0 && availableEnergy!=null ? "Estimativa de novas UCs inteiras · "+Math.floor(Math.max(0,availableEnergy)/Number(demand)) : "Informe o consumo para estimar quantas UCs cabem no saldo."}</p>
    </section>


    {openFinance && <section className="plant-panel">
      <h2>Recebimentos da usina · {currentLabel}</h2>
      <div className="ae-ringrow"><div className="ae-ring" style={{background:"conic-gradient(#07875c "+Math.min(100,Math.max(0,collection??0))+"%, #e2eee9 0)"}}><strong>{quantity(collection,"%")}</strong></div>
      <div>Recebido <b>{money(received)}</b>A receber <b>{money(pending)}</b></div></div>
      <button className="tool-button" onClick={openFinance}>Consultar financeiro</button>
    </section>}
    </div>
    <section className="plant-panel"><h2>Operação da usina</h2>
      <dl className="plant-money-grid">{operations.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
    <section className="plant-panel plant-identification" aria-labelledby="plant-identification-title">
      <header className="plant-section-header"><div><h2 id="plant-identification-title">Dados da usina</h2><p>Cadastro e conexão com a distribuidora</p></div></header>
      <dl className="plant-money-grid">
        <div><dt>Instalação</dt><dd>{selected.numero_instalacao || "—"}</dd></div>
        <div><dt>Distribuidora</dt><dd>{selected.distribuidora || "—"}</dd></div>
        <div><dt>Classificação GD</dt><dd>{selected.tipo_gd || "—"}</dd></div>
        <div><dt>Situação cadastral</dt><dd>{selected.status || "—"}</dd></div>
      </dl>
      {typeof selected.endereco === "string" && selected.endereco && <p className="plant-address">{selected.endereco}</p>}
    </section>
  </div>;
}


