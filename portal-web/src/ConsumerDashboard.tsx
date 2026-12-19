import { useState, type ReactNode } from "react";
import {
  Sun,
  TrendingUp,
  Coins,
  Zap,
  ArrowLeftRight,
  ArrowRight,
  Download,
} from "lucide-react";
import { series, range, direct, originalOnly } from "./consumerPolicy";
import { invoiceGroup, invoicePeriod } from "./invoiceStatus";
import "./ConsumerDashboard.css";
type Row = Record<string, any>;
const valid = (v: unknown) =>
  v != null && v !== "" && Number.isFinite(Number(v));
const format = (v: unknown, cash = false) =>
  !valid(v)
    ? "—"
    : cash
      ? Number(v).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        })
      : Number(v).toLocaleString("pt-BR") + " kWh";
const date = (m: string) =>
  /^\d{4}-\d{2}$/.test(m)
    ? new Date(m + "-01T12:00:00").toLocaleDateString("pt-BR", {
        month: "long",
        year: "numeric",
      })
    : "Sem competência";
const status = {
  Pagas: "Paga",
  Pendentes: "Em aberto",
  Vencidas: "Vencida",
  Outras: "—",
};
const due = (r: Row) =>
  r.vencimento
    ? String(r.vencimento).slice(0, 10).split("-").reverse().join("/")
    : "—";
const value = (r: Row) =>
  format(r.valor_total_unificado ?? r.valor_total, true);
export function ConsumerDashboard({
  rows,
  month,
  today,
  unit,
  changeUnit,
  data,
  open,
  all,
  error,
  quick,
}: {
  rows?: Row[];
  month: string;
  today: string;
  unit: string;
  changeUnit: () => void;
  data: Row | null;
  open: (r: Row) => void;
  all: () => void;
  error: boolean;
  quick: ReactNode;
}) {
  const [span, setSpan] = useState(6);
  const [compare, setCompare] = useState(false);
  const bills = (rows ?? [])
    .filter(
      (r) =>
        invoiceGroup(r) !== "Outras" &&
        !/^(RASCUNHO|ANEXADA|CADASTRO|EXCLUIDA)$/i.test(r.status),
    )
    .sort(
      (a, b) =>
        invoicePeriod(b.referencia).localeCompare(
          invoicePeriod(a.referencia),
        ) || String(b.criado_em ?? "").localeCompare(String(a.criado_em ?? "")),
    );
  const matches = bills.filter((r) => invoicePeriod(r.referencia) === month);
  const bill = matches.length === 1 ? matches[0] : undefined;
  const state = bill ? invoiceGroup(bill) : "Outras";
  const pdf =
    bill &&
    !originalOnly(bill) &&
    (bill.pdf_unificada_url || bill.pdf_usina_url || bill.pdf_andrade_url);
  const points = series(bills, today);
  const last = new Date(month + "-01T12:00:00Z");
  last.setUTCMonth(last.getUTCMonth() - 1);
  const prev = points.find((p) => p.period === last.toISOString().slice(0, 7));
  const current = points.find((p) => p.period === month);
  const fresh = invoicePeriod(data?.ultimaFatura?.competencia) === month;
  const saved = (data?.historico ?? ([] as Row[])).find?.(
    (r: Row) => invoicePeriod(r.competencia) === month,
  )?.economia;
  const metrics = [
    [
      TrendingUp,
      "Economia mensal",
      bill?.economia_real ??
        (fresh ? data?.economiaMes : saved) ??
        current?.saved,
      bills.find((r) => invoicePeriod(r.referencia) === prev?.period)
        ?.economia_real ?? prev?.saved,
      "green",
    ],
    [
      Zap,
      "Consumo",
      current?.used ?? (fresh ? data?.consumo : null),
      prev?.used,
      "blue",
    ],
    [
      Sun,
      "Energia compensada",
      current?.energy ?? (fresh ? data?.ultimaFatura?.energiaCompensada : null),
      prev?.energy,
      "gold",
    ],
    [
      Coins,
      "Créditos disponíveis",
      bill?.saldo_atual ??
        (month === today ? (data?.saldoAtual ?? data?.creditos) : null),
      bills.find((r) => invoicePeriod(r.referencia) === prev?.period)
        ?.saldo_atual,
      "green",
    ],
  ] as const;
  const chart = range(points, month, span)
    .map((p) => ({
      ...p,
      amount:
        bills.find((r) => invoicePeriod(r.referencia) === p.period)
          ?.economia_real ?? p.saved,
    }))
    .filter((p) =>
      compare ? p.before != null && p.total != null : valid(p.amount),
    );
  const max = Math.max(
    1,
    ...chart.flatMap((p) =>
      compare
        ? [Number(p.before), Number(p.total)]
        : [Math.abs(Number(p.amount))],
    ),
  );
  const pending =
    matches.length > 1
      ? matches.length + " faturas nesta competência"
      : error
        ? "Consulta indisponível"
        : rows
          ? "Nenhuma fatura nesta competência"
          : "Consultando faturas…";
  return (
    <div className="ch19">
      <div className="chUnit">
        <h2>Resumo de {date(month)}</h2>
        <button onClick={changeUnit}>
          <ArrowLeftRight size={16} />
          {unit}
        </button>
      </div>
      <div className="ph-metrics">
        {metrics.map(([Icon, title, v, old, tone], i) => (
          <div key={title} className="ph-panel">
            <i style={{ color: "var(--p-" + tone + ")" }}>
              <Icon />
            </i>
            <div>
              <span>{title}</span>
              <strong>{format(v, i === 0)}</strong>
              {valid(v) && valid(old) && Number(old) > 0 && (
                <b>
                  {(Number(v) / Number(old) - 1).toLocaleString("pt-BR", {
                    style: "percent",
                    maximumFractionDigits: 1,
                    signDisplay: "exceptZero",
                  })}{" "}
                  vs. mês anterior
                </b>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="ph-panel chDue">
        <div>
          <span>
            {bill && direct(bill) ? "Conta Cemig" : "Fatura"} · {date(month)}
          </span>
          <strong>{bill ? value(bill) : pending}</strong>
        </div>
        {bill && (
          <>
            <div>
              <span>Vencimento</span>
              <b>{due(bill)}</b>
            </div>
            <em className={state}>{status[state]}</em>
          </>
        )}
        <div className="chActions">
          {bill?.id && matches.length === 1 ? (
            <>
              {state !== "Pagas" && (
                <button className="chPrimary" onClick={() => open(bill)}>
                  Pagar fatura <ArrowRight size={16} />
                </button>
              )}
              {typeof pdf === "string" && pdf.startsWith("https://") && (
                <a href={pdf} target="_blank" rel="noreferrer">
                  <Download size={16} />
                  Baixar PDF
                </a>
              )}
              <button onClick={() => open(bill)}>Ver detalhes</button>
            </>
          ) : (
            <button onClick={all}>Ver todas as faturas</button>
          )}
        </div>
      </div>
      <div className="ph-grid">
        <div className="ph-panel">
          <div className="ph-row">
            <h2>{compare ? "Com e sem Andrade" : "Evolução da economia"}</h2>
            <select
              aria-label="Intervalo do gráfico"
              value={span}
              onChange={(e) => setSpan(+e.target.value)}
            >
              <option value={6}>6 meses</option>
              <option value={12}>12 meses</option>
            </select>
          </div>
          <div className="chActions">
            {["Economia mensal", "Comparar contas"].map((s, i) => (
              <button
                key={s}
                aria-pressed={compare === !!i}
                onClick={() => setCompare(!!i)}
              >
                {s}
              </button>
            ))}
          </div>
          {compare && <span>Sem Andrade / Com Andrade</span>}
          <div className="chPlot">
            {chart.length ? (
              chart.map((p) => (
                <div key={p.period}>
                  <span>{p.period.split("-").reverse().join("/")}</span>
                  <div>
                    {(compare ? [p.before, p.total] : [p.amount]).map(
                      (n, i) => (
                        <div key={i}>
                          <i
                            style={{
                              width: (Math.abs(Number(n)) / max) * 100 + "%",
                              background:
                                compare && !i
                                  ? "var(--p-blue)"
                                  : "var(--p-green)",
                            }}
                          />
                          <b>{format(n, true)}</b>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p>
                {rows ? "Sem dados suficientes para este período." : pending}
              </p>
            )}
          </div>
        </div>
        <div className="ph-panel">
          <div className="ph-row">
            <h2>Últimas faturas</h2>
            <button onClick={all}>Ver todas →</button>
          </div>
          {bills.length ? (
            bills.slice(0, 3).map((r, i) => (
              <button
                className="ph-row ph-bill"
                key={r.id ?? i}
                onClick={() => (r.id ? open(r) : all())}
              >
                <div>
                  <b>{date(invoicePeriod(r.referencia))}</b>
                  <small>Venc. {due(r)}</small>
                </div>
                <div>
                  <b>{value(r)}</b>
                  <em className={invoiceGroup(r)}>{status[invoiceGroup(r)]}</em>
                </div>
              </button>
            ))
          ) : (
            <p>{pending}</p>
          )}
        </div>
      </div>
      {quick}
    </div>
  );
}
