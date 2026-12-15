import PlantActivity,{sources,type Activity} from "./PlantActivity";
import { hojeBrasilia } from "./readingWindow";
import MonthlyAllocationWeb from "./MonthlyAllocationWeb";
import { useEffect, useState } from "react";
import { apiFetch } from "./apiClient";

type RecordData = Record<string, any>;
const money = (value: unknown) => Number(value ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const power = (value: unknown) => `${Number(value ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh`;
const period = (value: unknown) => String(value ?? "").slice(0, 7).split("-").reverse().join("/");

export function OperationDetails({ data }: { data: RecordData }) {
  const projected = String(data.status ?? "").toUpperCase() === "ABERTO";
  const compensations = Array.isArray(data.compensacoes_faturas) ? data.compensacoes_faturas : [];
  return <div className="operation-workspace">
    <div className="operation-metrics">
      <article><small>ENERGIA GERADA</small><strong>{power(data.energia_gerada)}</strong></article>
      <article><small>{projected ? "DEMANDA ESTIMADA" : "ENERGIA ALOCADA"}</small><strong>{power(data.energia_alocada)}</strong></article>
      <article><small>{projected ? "SALDO ESTIMADO" : "DISPONÍVEL"}</small><strong>{power(data.energia_disponivel)}</strong></article>
      <article><small>USO ESTIMADO</small><strong>{Number(data.ocupacao ?? 0).toFixed(1)}%</strong></article>
    </div>
    <section className="operation-finance"><small>FATURAS DESTA COMPETÊNCIA</small><h3>{money(data.receita_prevista_faturas)}</h3><div><span>Recebido <b>{money(data.receita_recebida_faturas)}</b></span><span>Pendente <b>{money(data.receita_pendente_faturas)}</b></span></div><p>O recebimento atualiza a competência da fatura, mesmo quando o pagamento ocorre em outro mês.</p></section>
    <section className="section-workspace"><h3>Compensação nas faturas</h3><p>Energia compensada e injeção identificadas nas faturas dos clientes desta usina. Os dados aparecem automaticamente após o processamento das faturas desta competência; os ciclos de leitura podem ser diferentes.</p>
      <div className="operation-compensations">{compensations.length ? compensations.map((item: RecordData) => <article key={item.id}><strong>{item.cliente}</strong><small>UC {item.uc ?? "não informada"} · {item.referencia}</small><span>{power(item.energia_compensada)} compensados</span><span>Injeção registrada: {item.energia_injetada == null ? "Não informada" : power(item.energia_injetada)}</span>{item.economia != null ? <span>Economia: {money(item.economia)}</span> : null}</article>) : <p className="data-state">A compensação aparecerá após o processamento de faturas válidas desta competência.</p>}</div>
    </section>
  </div>;
}

export default function OperationPanel({ showOutages,allowActivity,apiUrl, token, plantId, onOpen, initialPeriod = '', initialRateio = false, onRateioChange }: { showOutages?:boolean; allowActivity:boolean; apiUrl: string; token: string; plantId: string; onOpen: (record: RecordData) => void; initialPeriod?: string; initialRateio?: boolean; onRateioChange?: (visible: boolean) => void }) {
  const [activity,setActivity]=useState<Activity|null>(showOutages?"Falta de energia":null);
  const [summary, setSummary] = useState<RecordData | null>(null);
  const [records, setRecords] = useState<RecordData[]>([]);
  const [selected, setSelected] = useState(initialPeriod || hojeBrasilia().slice(0,7));
  const [rateio, setRateio] = useState(initialRateio);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!plantId) { setSummary(null); setRecords([]); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError(""); setSummary(null); setRecords([]);
    const query = new URLSearchParams({ usinaId: plantId });
    if (selected) query.set("competencia", selected);
    const options = { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal };
    void (async () => {
      try {
        const [summaryResponse, recordsResponse] = await Promise.all([apiFetch(`${apiUrl}/fechamentos/resumo?${query}`, options), apiFetch(`${apiUrl}/fechamentos?usinaId=${encodeURIComponent(plantId)}`, options)]);
        const [nextSummary, nextRecords] = await Promise.all([summaryResponse.json(), recordsResponse.json()]);
        if (!summaryResponse.ok || !recordsResponse.ok) throw new Error(!summaryResponse.ok ? nextSummary.message ?? "Não foi possível carregar a operação." : nextRecords.message ?? "Não foi possível carregar os fechamentos.");
        if (controller.signal.aborted) return;
        setSummary(nextSummary);
        setRecords((Array.isArray(nextRecords) ? nextRecords : []).filter(item => item.usina_id === plantId && String(item.competencia ?? "").slice(0, 7) === nextSummary.competencia));
      } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Não foi possível carregar a operação."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [apiUrl, token, plantId, selected]);
  if (!plantId) return <div className="data-state">Selecione uma usina no cabeçalho para consultar a operação.</div>;
  const tabs=allowActivity?<div className="ae-tools ae-tabs"><button aria-pressed={!activity&&!rateio} onClick={()=>{setRateio(false);onRateioChange?.(false);setActivity(null)}}>Produção</button><button aria-pressed={rateio} onClick={()=>{setActivity(null);setRateio(true);onRateioChange?.(true)}}>Rateio</button>{(Object.keys(sources) as Activity[]).map(k=><button key={k} aria-pressed={k===activity} onClick={()=>{setRateio(false);onRateioChange?.(false);setActivity(k)}}>{k}</button>)}</div>:null;
  if(activity && allowActivity)return <div>{tabs}<PlantActivity key={plantId+activity} kind={activity} apiUrl={apiUrl} plantId={plantId} token={token}/></div>;
  if (loading) return <div className="data-state" role="status">Consolidando a competência...</div>;
  if (error) return <>{tabs}<div className="error-message" role="alert">{error}</div></>;
  const missing=summary?.energiaGerada==null || (summary?.alertas??[]).some((a:string)=>/nenhuma produção importada/i.test(a));
  if (rateio) return <div className="operation-workspace">{tabs}<button hidden={allowActivity} type="button" onClick={() => { setRateio(false); onRateioChange?.(false); }}>← Voltar à operação</button><MonthlyAllocationWeb key={`${plantId}:${summary?.competencia}`} token={token} plantId={plantId} period={String(summary?.competencia ?? selected)} /></div>;
  return <div className="operation-workspace">
    {tabs}<div className="operation-periods">{[...new Set<string>([hojeBrasilia().slice(0,7),...(summary?.competencias ?? [])].filter(p=>p<=hojeBrasilia().slice(0,7) || p===selected))].sort().map(item => <button className={summary?.competencia === item ? "active" : ""} key={item} onClick={() => setSelected(item)}>{period(item)}</button>)}</div>
    <section className="operation-hero"><div><small>FECHAMENTO DA COMPETÊNCIA</small><h2>{period(summary?.competencia)}</h2><p>Geração, alocação projetada, compensação nas faturas e recebimentos.</p></div></section>
    <div className="operation-metrics"><article><small>ENERGIA GERADA</small><strong>{missing?"Sem leitura":power(summary?.energiaGerada)}</strong></article><article><small>DEMANDA ESTIMADA</small><strong>{power(summary?.energiaAlocada)}</strong></article><article><small>SALDO ESTIMADO</small><strong>{missing?"—":power(summary?.energiaDisponivel)}</strong></article><article><small>USO ESTIMADO</small><strong>{missing?"—":Number(summary?.ocupacao ?? 0).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"}</strong></article></div>
    {!missing && summary?.ocupacao!=null && Number.isFinite(Number(summary.ocupacao)) && <section className="nova-capacity">
      <div><strong>Ocupação projetada</strong><b>{Number(summary.ocupacao).toLocaleString("pt-BR",{maximumFractionDigits:1})}%</b></div>
      <progress max={100} value={Math.min(100,Math.max(0,Number(summary.ocupacao)))} aria-label="Ocupação projetada da competência"/>
      {summary.energiaDisponivel!=null && <small>{Number(summary.energiaDisponivel)<0?"Demanda acima da geração em ":"Saldo estimado para rateio de "}{power(Math.abs(Number(summary.energiaDisponivel)))}</small>}
    </section>}
    <div className="operation-columns"><section className="operation-finance"><small>FATURAS UNIFICADAS</small><h3>{money(summary?.receitaPrevista)}</h3><div><span>Recebido <b>{money(summary?.receitaRecebida)}</b></span><span>Pendente <b>{money(summary?.receitaPendente)}</b></span><span>Vencidas <b>{summary?.faturasVencidas ?? 0}</b></span></div></section><section className="operation-check"><small>CONFERÊNCIA</small><div><span>Faturas emitidas <b>{summary?.totalFaturas ?? 0}</b></span><span>Faturas pagas <b>{summary?.faturasPagas ?? 0}</b></span><span>Faturas pendentes <b>{summary?.faturasPendentes ?? 0}</b></span></div></section></div>
    {(summary?.alertas ?? []).length ? <section className="operation-alerts"><strong>Pendências antes do fechamento</strong>{summary!.alertas.map((alert: string) => <p key={alert}>• {alert}</p>)}</section> : null}
    <section className="section-workspace"><h3>Rateio mensal</h3><p>Confira a planilha da competência e gerencie as UCs âncora em uma tela dedicada.</p><button type="button" onClick={() => { setRateio(true); onRateioChange?.(true); }}>Abrir rateio mensal</button></section>
    <section className="section-workspace"><span className="section-label">USINA NESTA COMPETÊNCIA</span><p>Abra o fechamento registrado para conferir produção, compensação nas faturas e recebimentos.</p><div className="operation-plants">{records.length ? records.map(item => <button key={item.id} onClick={() => onOpen(item)}><span><strong>{item.usinas?.nome ?? "Usina"}</strong><small>{power(item.energia_gerada)} gerados · {period(item.competencia)}</small></span><b>{Number(item.ocupacao ?? 0).toFixed(1)}%</b></button>) : <div className="data-state">Nenhum fechamento registrado para esta usina nesta competência.</div>}</div></section>
  </div>;
}
