import { useEffect, useRef, useState } from 'react';
import { askConfirm } from "./uiDialogs";
import { apiFetch } from './apiClient';
type Row = Record<string, any>;
/** Bytes viram KB/MB/GB; as demais cotas mantêm a unidade informada pelo provedor. */
export function quotaAmount(value: unknown, unit?: unknown) {
  const amount = Number(value);
  if (value == null || !Number.isFinite(amount)) return "não informado";
  if (typeof unit === "string" && /^(b|bytes?)$/i.test(unit.trim())) {
    const steps = ["bytes", "KB", "MB", "GB", "TB"];
    let size = amount, step = 0;
    while (Math.abs(size) >= 1024 && step < steps.length - 1) { size /= 1024; step++; }
    return `${size.toLocaleString("pt-BR", { maximumFractionDigits: step ? 1 : 0 })} ${steps[step]}`;
  }
  return `${amount.toLocaleString("pt-BR")}${typeof unit === "string" && unit.trim() ? ` ${unit.trim()}` : ""}`;
}
function QuotaOutlook({service}:{service:Row}){
 const [input,set]=useState("");
 const reading=service.leitura;
 const renewal=Date.parse(reading.renova_em);
 const perDay=Number(input.replace(",","."));
 const remaining=Number(reading.restante);
 const days=remaining/perDay;
 const untilReset=(renewal-Date.now())/86400000;
 if(!Number.isFinite(renewal)||untilReset<=0)return null;
 return <div><p>Renovação informada · {new Date(renewal).toLocaleString("pt-BR")}</p>
 {reading.restante!=null&&!reading.desatualizada&&remaining>0&&<details><summary>Simular duração da cota</summary>
 <label>Consumo diário estimado ({service.unidade}) <input inputMode="decimal" value={input} onChange={e=>set(e.target.value)} /></label>
 {input&&<p role="status">{!Number.isFinite(perDay)||perDay<=0?"Informe um valor positivo.":days>=untilReset?"O saldo estimado cobre o período até a renovação.":"Saldo para aproximadamente "+days.toLocaleString("pt-BR",{maximumFractionDigits:1})+" dias nesse ritmo."}</p>}</details>}</div>
}
export async function portalRequest(token: string, path: string, method = 'GET', body?: unknown) {
  const response = await apiFetch(`/api${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(35000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? 'Não foi possível concluir. Consulte novamente antes de tentar.');
  return data;
}
const money = (value: unknown) => value == null || !Number.isFinite(Number(value)) ? 'Não informado' : Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('pt-BR') : 'Não informada';
export function TransactionHistoryWeb({ charges = [], transfers = [] }: { charges?: Row[]; transfers?: Row[] }) {
  const [filter, setFilter] = useState('Todas'); const [limit, setLimit] = useState(10);
  const entries = [...charges.map((item): Row => ({ ...item, kind: 'Cobranças', key: `c:${item.id}` })), ...transfers.map((item): Row => ({ ...item, kind: 'Transferências', key: `t:${item.id}` }))]
    .filter(item => filter === 'Todas' || item.kind === filter).sort((a, b) => (Date.parse(b.atualizado_em ?? b.criado_em) || 0) - (Date.parse(a.atualizado_em ?? a.criado_em) || 0));
  const status: Row = { RECEIVED: 'Recebido', CONFIRMED: 'Pago · aguardando liberação', RECEIVED_IN_CASH: 'Recebido fora do Asaas', PENDING: 'Pendente', OVERDUE: 'Vencida', REFUNDED: 'Estornada', REFUND_REQUESTED: 'Estorno solicitado', REFUND_IN_PROGRESS: 'Estorno em processamento', DELETED: 'Cancelada', DONE: 'Transferência concluída', BANK_PROCESSING: 'Em processamento', AUTHORIZING: 'Aguardando autorização', BLOCKED: 'Bloqueada', UNKNOWN: 'Resultado em conferência', FAILED: 'Não concluída', CANCELLED: 'Cancelada', REFUSED: 'Recusada' };
  return <details className="section-workspace financial-history"><summary>Histórico de transações</summary><p>A data indica a última atualização. Pagamentos confirmados podem aguardar a liberação do saldo.</p><div className="row-actions">{['Todas', 'Cobranças', 'Transferências'].map(item => <button type="button" key={item} aria-pressed={filter === item} onClick={() => { setFilter(item); setLimit(10); }}>{item}</button>)}</div>{!entries.length ? <p>Nenhuma transação nesta categoria.</p> : entries.slice(0, limit).map(item => <article key={item.key}><h4>{item.kind === 'Cobranças' ? 'Cobrança' : 'Transferência'} · {money(item.valor)}</h4><p>{status[item.status] ?? 'Status em conferência'}</p><small>Atualização: {date(item.atualizado_em ?? item.criado_em)}</small>{item.kind === 'Cobranças' ? <p>{item.status === 'RECEIVED' ? 'Líquido recebido' : 'Líquido previsto'}: {money(item.valor_liquido)}<br/>Tarifas: {item.valor != null && item.valor_liquido != null && Number(item.valor_liquido) <= Number(item.valor) ? money(Number(item.valor) - Number(item.valor_liquido)) : 'Não informadas'}</p> : item.destino_mascarado ? <p>Destino: {item.destino_mascarado}</p> : null}</article>)}{entries.length > limit ? <button type="button" onClick={() => setLimit(value => value + 10)}>Mostrar mais</button> : null}</details>;
}
export function RecoverAuthenticatorWeb({ token, base, password, onDone }: { token: string; base: string; password: string; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [request, setRequest] = useState<Row | null>(null); const [code, setCode] = useState(''); const [message, setMessage] = useState('');
  useEffect(() => { setRequest(null); setCode(''); }, [password, token, base]);
  async function run(confirm: boolean) {
    if (busy || !password || (confirm && (!request || code.length !== 8))) return;
    if (confirm && !await askConfirm('O autenticador anterior deixará de funcionar. As operações protegidas ficarão bloqueadas até cadastrar e confirmar um novo. Confirmar recuperação?')) return;
    setBusy(true); setMessage('');
    try { const data = await portalRequest(token, `${base}/autenticador/recuperacao/${confirm ? 'confirmar' : 'solicitar'}`, 'POST', { senhaAtual: password, ...(confirm ? { solicitacaoId: request?.solicitacaoId, codigoEmail: code } : {}) });
      if (confirm) { setRequest(null); setCode(''); onDone(); setMessage('Recuperação confirmada. Cadastre e confirme um novo autenticador para liberar as operações protegidas.'); }
      else { setRequest(data); setCode(''); setMessage(`Código enviado para ${data.emailMascarado}. Válido por 10 minutos, até 5 tentativas. O reenvio invalida o código anterior.`); }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Recuperação não concluída.'); } finally { setBusy(false); }
  }
  return <div className="auth-recovery"><button type="button" disabled={busy} aria-expanded={open} onClick={() => setOpen(value => !value)}>Perdi meu autenticador</button>{open ? <><p>Preencha sua senha atual acima. O código será enviado ao e-mail da própria conta. O fator atual só será removido após a confirmação.</p><button type="button" disabled={busy || !password} onClick={() => void run(false)}>{busy ? 'Aguarde…' : request ? 'Reenviar código' : 'Enviar código de recuperação'}</button>{request ? <><label>Código do e-mail<input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 8))}/></label><button type="button" disabled={busy || !password || code.length !== 8} onClick={() => void run(true)}>Confirmar recuperação</button></> : null}<p role="status">{message}</p></> : null}</div>;
}
const quotaCategories = [
  ["bancos", "Bancos de dados"], ["servidores", "Servidores"], ["voz", "Voz"], ["email", "E-mail"], ["automacao", "Automação"], ["outros", "Outros serviços"],
] as const;
const quotaCategory: Record<string, string> = { SUPABASE: "bancos", NEON: "bancos", RENDER: "servidores", NETLIFY: "servidores", AZURE: "voz", GEMINI: "voz", RESEND: "email", BREVO: "email", CAPMONSTER: "automacao" };
const quotaPanels: Record<string, string> = { SUPABASE: "https://supabase.com/dashboard", NEON: "https://console.neon.tech/", RENDER: "https://dashboard.render.com/", NETLIFY: "https://app.netlify.com/", AZURE: "https://portal.azure.com/", GEMINI: "https://aistudio.google.com/rate-limit?timeRange=last-28-days&project=andrade-s-eletricas" };
const geminiPublishedLimits = [
  ["gemini_35_flash_lite", "Gemini 3.5 Flash Lite", "15 requisições/min, 250 mil tokens de entrada/min e 500 requisições/dia"],
  ["gemini_38_live", "Gemini 3.8 Live", "65 mil tokens de entrada/min. Requisições por minuto e por dia indicadas como ilimitadas"],
  ["gemini_38_flash_lite_tts", "Gemini 3.8 Flash Lite TTS", "3 requisições/min, 10 mil tokens de entrada/min e 10 requisições/dia"],
].map(([metrica, rotulo, limite]) => ({
  metrica, rotulo,
  observacao: limite + ". Plano gratuito, conferido em 23/11/2026. Consulte o Google AI Studio para ver o uso atual.",
}));
export function ServiceQuotasWeb({ token }: { token: string }) {
  const [data, setData] = useState<Row | null>(null), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [control, setControl] = useState<Row | null>(null), [selected, setSelected] = useState("bancos");
  const sequence = useRef(0);
  async function load(refresh = false) {
    const id = ++sequence.current; setBusy(true); setMessage("");
    try {
      const readOnly = data?.reservaDados?.modo === "SOMENTE_LEITURA";
      const result = await portalRequest(token, refresh && !readOnly ? "/cotas-servicos/atualizar?catalogo=3" : "/cotas-servicos?catalogo=3", refresh && !readOnly ? "POST" : "GET", refresh && !readOnly ? {} : undefined);
      if (id === sequence.current) setData(result);
    } catch (reason) { if (id === sequence.current) setMessage((reason as Error).message); }
    finally { if (id === sequence.current) setBusy(false); }
  }
  useEffect(() => { setData(null); setControl(null); void load(); return () => { sequence.current++; }; }, [token]);
  async function contingency(change = false) {
    setBusy(true); setMessage("");
    try {
      if (change) {
        const active = !control?.automation?.ativa;
        if (!await askConfirm(active ? "Ativar troca automática somente por suspensão de cobrança confirmada pelo Render? Nenhuma operação em andamento será repetida." : "Desativar a troca automática de servidor?")) return;
        await portalRequest(token, "/contingencia/automacao", "POST", { ativa: active, confirmacao: active ? "AUTOMATIZAR_BILLING" : "DESATIVAR_AUTOMACAO" });
      }
      setControl(await portalRequest(token, "/contingencia"));
    } catch (reason) { setMessage((reason as Error).message); } finally { setBusy(false); }
  }
  const groups = new Map<string, Row[]>();
  for (const service of data?.servicos ?? []) if (service.servico !== "BROWSERBASE") groups.set(service.servico, [...(groups.get(service.servico) ?? []), service]);
  if (data?.ambiente === "production" && !groups.has("GEMINI")) groups.set("GEMINI", geminiPublishedLimits);
  const categories = quotaCategories.filter(([id]) => id === "bancos" || id === "servidores" || [...groups.keys()].some(provider => (quotaCategory[provider] ?? "outros") === id));
  const category = categories.some(([id]) => id === selected) ? selected : "bancos";
  const visible = [...groups].filter(([provider]) => (quotaCategory[provider] ?? "outros") === category);
  const reserve = data?.reservaDados;
  return <div className="quota-workspace">
    <p>Avisos de uso em 80%, 90% e 100% são enviados somente ao ADM. Ambiente: {data?.ambiente ?? "Consultando…"}.</p>
    <button type="button" disabled={busy} onClick={() => void load(true)}>{busy ? "Consultando…" : "Atualizar consultas automáticas"}</button>
    {message ? <p role="alert" className="error-message">{message}</p> : null}
    <div className="quota-categories" role="tablist" aria-label="Categorias de cotas">{categories.map(([id, label]) => <button type="button" role="tab" key={id} aria-selected={category === id} onClick={() => setSelected(id)}>{label}</button>)}</div>
    <div role="tabpanel" aria-label={categories.find(([id]) => id === category)?.[1]}>
      {category === "bancos" && reserve ? <div className="database-status" role="status"><strong>Banco ativo · {reserve.banco === "NEON" ? "Neon (somente consulta)" : "Supabase"}</strong>
        <span>{reserve.consultaIndisponivel ? "Estado da cópia indisponível" : reserve.prontaParaConsulta ? "Cópia Neon pronta para consulta" : "Cópia Neon precisa ser atualizada"}{reserve.ultimaCopia ? ` · ${date(reserve.ultimaCopia)}` : ""}</span>
        {reserve.trocaAutomatica ? <small>Recuperação automática para consulta. Alterações aguardam o Supabase; cópias vencidas são bloqueadas.</small> : null}</div> : null}
      {category === "bancos" && reserve?.reservaConfigurada && !groups.has("NEON") ? <section className="section-workspace"><h3>Neon · banco reserva</h3><strong>{reserve.bancoBytes == null ? "Uso indisponível" : `${(Number(reserve.bancoBytes) / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} MiB no PostgreSQL`}</strong><p>Esse tamanho não inclui os arquivos. Consulte o painel para os limites e o consumo do plano.</p><a href={quotaPanels.NEON} target="_blank" rel="noopener noreferrer">Abrir painel do Neon</a></section> : null}
      
      {visible.map(([provider, services]) => <section className="section-workspace" key={provider}><h3>{provider === "SUPABASE" ? "Supabase · plano Free" : provider}</h3>{services.map(service => <article className="quota-metric" key={service.metrica}><h4>{service.rotulo}</h4>
        {provider === "CAPMONSTER" && service.saldoDisponivel != null ? <><strong>US$ {Number(service.saldoDisponivel).toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} disponíveis</strong><p>API oficial · {date(service.consulta?.consultado_em)}</p></> : service.leitura ? <><strong>{service.leitura.restante == null ? "Restante não informado" : `${quotaAmount(service.leitura.restante, service.unidade)} restantes`}</strong><p>Usado: {quotaAmount(service.leitura.usado, service.unidade)} · Limite: {service.leitura.limite == null ? "não informado" : quotaAmount(service.leitura.limite, service.unidade)}</p><>{service.leitura.percentual != null ? <><progress aria-label={service.rotulo} max={100} value={Math.min(100, Math.max(0, Number(service.leitura.percentual)))} style={{ width: "100%" }} /><p>{Number(service.leitura.percentual).toLocaleString("pt-BR", {maximumFractionDigits: 2})}% utilizado</p></> : null}</><small>{service.leitura.desatualizada ? "Leitura desatualizada · " : ""}{date(service.leitura.verificado_em)}</small><QuotaOutlook service={service}/></> : provider === "GEMINI" ? null : <p>{service.consulta?.status === "SEM_CHAVE" ? "Consulta não configurada neste ambiente." : "O provedor não retornou uma leitura completa. Não significa saldo ou consumo zero."}</p>}
        {service.observacao ? <p>{service.observacao}</p> : null}</article>)}{quotaPanels[provider] ? <a href={quotaPanels[provider]} target="_blank" rel="noopener noreferrer">Abrir painel do serviço</a> : null}</section>)}
      {category === "servidores" ? <section className="section-workspace"><h3>Contingência dos servidores</h3><p>A troca por cobrança exige confirmação do Render e liberação das operações em curso.</p><button type="button" disabled={busy} onClick={() => void contingency()}>Consultar contingência</button>{control ? <><p>Servidor ativo: {control.control?.executor}<br />Troca automática: {control.automation?.ativa ? "ativada" : "desativada"}<br />Última consulta: {date(control.automation?.ultima_consulta)}</p><p>{control.automation?.retorno_automatico ? "Retorno automático ao Render principal após a recuperação confirmada e a liberação das operações." : "O retorno ao principal depende de conferência administrativa."}</p><button type="button" disabled={busy || !control.automation?.configurada} onClick={() => void contingency(true)}>{control.automation?.ativa ? "Desativar" : "Ativar"} troca automática</button></> : null}</section> : null}
    </div>
  </div>;
}