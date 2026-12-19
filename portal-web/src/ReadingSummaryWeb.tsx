import { useEffect, useState } from "react";
import { apiFetch } from "./apiClient";
import { readingClient } from "./ReadingBoard";
import { hojeBrasilia } from "./readingWindow";

// Resumo de leituras igual ao do app Gerador (pedido de 18/12): mês de referência, quantas
// faltam enviar, leituras recebidas, não enviadas no prazo e histórico de protocolos.
type Row = Record<string, any>;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function mesReferencia(iso?: string) {
  const d = iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`) : new Date();
  return Number.isNaN(d.getTime()) ? "" : `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}
const data = (iso?: string) => String(iso ?? "").slice(0, 10).split("-").reverse().join("/");
function ultimoDiaEnvio(programada: string) {
  const d = new Date(programada + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
function naoEnviadaNoPrazo(item: Row, hoje = hojeBrasilia()) {
  if (item.estado === "NAO_ENVIADA") return true;
  const programada = String(item.data_programada ?? "").slice(0, 10);
  return item.estado === "RECEBIDA" && /^\d{4}-\d{2}-\d{2}$/.test(programada) && hoje > ultimoDiaEnvio(programada);
}
const brl = (v: unknown) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function ReadingSummaryWeb({ units, plantId, apiUrl, token, refresh }: { units: Row[]; plantId: string; apiUrl: string; token: string; refresh: number }) {
  const [fila, setFila] = useState<Row[] | null>();
  const [historico, setHistorico] = useState<Row[] | null>();
  const [verFila, setVerFila] = useState(false);
  const [verProtocolos, setVerProtocolos] = useState(false);
  const habilitadas = units.filter(u => u.status === "ATIVA" && u.autoleitura_rural_ativa === true);

  useEffect(() => {
    const c = new AbortController();
    const get = async (path: string) => {
      const r = await apiFetch(apiUrl + path, { headers: { Authorization: "Bearer " + token }, signal: c.signal });
      if (!r.ok) throw Error();
      const body = await r.json();
      const list = body?.itens ?? body;
      if (!Array.isArray(list)) throw Error();
      return list as Row[];
    };
    setFila(undefined); setHistorico(undefined);
    get("/clientes/autoleitura/fila/" + encodeURIComponent(plantId)).then(setFila).catch(() => { if (!c.signal.aborted) setFila(null); });
    (async () => {
      const todos: Row[] = [];
      for (let i = 0; i < habilitadas.length; i += 5) {
        await Promise.all(habilitadas.slice(i, i + 5).map(async u => {
          const itens = await get("/clientes/unidade/" + encodeURIComponent(u.id) + "/autoleitura");
          todos.push(...itens.map(item => ({ ...item, unidade: u })));
        }));
      }
      if (!c.signal.aborted) setHistorico(todos.sort((a, b) => String(b.data_programada).localeCompare(String(a.data_programada))));
    })().catch(() => { if (!c.signal.aborted) setHistorico(null); });
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plantId, apiUrl, token, refresh, units.length]);

  const unidade = (id: string) => units.find(u => String(u.id) === String(id));
  const protocolos = historico?.filter(item => item.estado === "ENVIADA" && /^\d{6,30}$/.test(String(item.protocolo_cemig ?? ""))) ?? [];
  const naoEnviadas = historico?.filter(item => naoEnviadaNoPrazo(item)) ?? [];
  const faltam = fila ? new Set(fila.map(item => item.unidade_id)).size : undefined;
  const comEnvio = historico ? new Set(protocolos.map(item => item.unidade?.id)).size : undefined;

  return <section className="reading-summary-web" aria-label="Resumo das leituras">
    <header><div><strong>Leituras da usina</strong><small>Acompanhe o que está pronto para envio à Cemig.</small></div>
      <span className="reading-month">Mês de referência: {mesReferencia()}</span></header>
    <div className="reading-metrics">
      <button type="button" aria-expanded={verFila} onClick={() => setVerFila(!verFila)}><b>{fila === null ? "—" : faltam ?? "…"}</b><small>Faltam enviar</small></button>
      <div><b>{historico === null ? "—" : naoEnviadas.length ?? "…"}</b><small>Não enviadas no prazo</small></div>
      <div><b>{historico === null ? "—" : comEnvio ?? "…"}</b><small>Com envio registrado</small></div>
      <div><b>{habilitadas.length}</b><small>{habilitadas.length === 1 ? "UC habilitada" : "UCs habilitadas"} · {units.length - habilitadas.length} desabilitadas</small></div>
    </div>
    {verFila ? <div className="reading-list">
      <h3>Leituras recebidas para envio</h3>
      {fila === undefined ? <p role="status">Consultando leituras recebidas…</p>
        : fila === null ? <p role="alert">Não foi possível consultar as leituras recebidas.</p>
        : fila.length ? fila.map(item => { const u = unidade(item.unidade_id); return <div key={item.id} className="reading-row">
          <strong>{u ? readingClient(u) + " · " : ""}{u?.apelido ? u.apelido + " · " : ""}UC {item.unidades_consumidoras?.numero ?? u?.numero}</strong>
          <span>{mesReferencia(item.data_programada)} · {item.leitura_kwh} kWh · prazo {data(item.data_programada)}</span>
        </div>; }) : <p className="data-state">Nenhuma leitura disponível para envio.</p>}
      <p className="reading-note">O envio à Cemig é feito pelo app Gerador no Android, na tela Envio de leituras.</p>
    </div> : null}
    <button type="button" className="reading-protocols-toggle" aria-expanded={verProtocolos} onClick={() => setVerProtocolos(!verProtocolos)}>{verProtocolos ? "Ocultar protocolos" : "Histórico de protocolos"}</button>
    {verProtocolos ? <div className="reading-list">
      {historico === undefined ? <p role="status">Consultando protocolos…</p>
        : historico === null ? <p role="alert">Não foi possível consultar os protocolos.</p>
        : protocolos.length ? protocolos.map(item => <div key={item.id} className="reading-row">
          <strong>{readingClient(item.unidade)}{item.unidade?.apelido ? " · " + item.unidade.apelido : ""}</strong>
          <span>UC {item.unidade?.numero} · {mesReferencia(item.data_programada)} · Protocolo {item.protocolo_cemig}</span>
          {item.estimativa_cemig != null ? <small>Valor estimado da fatura Cemig: {brl(item.estimativa_cemig)}</small> : null}
        </div>) : <p className="data-state">Nenhum protocolo registrado.</p>}
    </div> : null}
  </section>;
}
