import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  AlertCircle,
  ReceiptText,
  Search,
  SlidersHorizontal,
  Download,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  FileText,
  SunMedium,
  ChevronLeft,
  ArrowUpDown,
} from "lucide-react";
import {
  invoiceGroup,
  invoicePeriod,
  type InvoiceGroup,
} from "./invoiceStatus";
import { brMoney, brMonth, portfolio } from "./portfolio";
import { hojeBrasilia } from "./readingWindow";
import { direct, series } from "./consumerPolicy";
import { InvoiceDates } from "./Workflow";
type Row = Record<string, unknown>;
type Filter = InvoiceGroup | "Todas";
const period = (r: Row) => invoicePeriod(r.referencia ?? r.competencia);
const date = (v: unknown) =>
  String(v ?? "")
    .slice(0, 10)
    .split("-")
    .reverse()
    .join("/") || "—";
const amount = (r: Row) => r.valor_total_unificado ?? r.valor_total ?? r.valor;
const cash = (r: Row) =>
  amount(r) != null && Number.isFinite(Number(amount(r)))
    ? brMoney(Math.round(Number(amount(r)) * 100))
    : "—";
const label = (r: Row) =>
  ({
    Pagas: "Paga",
    Pendentes: "A vencer",
    Vencidas: "Vencida",
    Outras: String(r.status || "Outra"),
  })[invoiceGroup(r)];
const client = (r: Row) => String(r.invoice_client ?? r.titular ?? "—");
const unit = (r: Row) => String(r.numero_instalacao ?? r.numero_uc ?? "—");
const month = (r: Row) =>
  period(r)
    ? new Intl.DateTimeFormat("pt-BR", {
        month: "long",
        year: "numeric",
      }).format(new Date(period(r) + "-01T12:00:00"))
    : "Sem competência";
const payment = (r: Row) =>
  !direct(r) && Boolean(r.codigo_pix || r.linha_digitavel || r.codigo_barras);
const chips = [
  ["Todas", "Total faturado", ReceiptText],
  ["Pagas", "Recebido", CheckCircle2],
  ["Pendentes", "A vencer", Clock3],
  ["Vencidas", "Em atraso", AlertCircle],
] as const;
export function InvoiceDesk(p: {
  consumer: boolean;
  all: Row[];
  searched: Row[];
  rows: Row[];
  shown: Row[];
  masked: boolean;
  status: Filter;
  choose: (s: Filter) => void;
  query: string;
  search: (s: string) => void;
  due: string;
  setDue: (s: string) => void;
  filter: string;
  setFilter: (s: string) => void;
  filters: string[];
  page: number;
  last: number;
  go: (n: number) => void;
  open: (r: Row) => void;
  refresh: () => void;
  sort: (s: string) => void;
  field: string;
  order: number;
  chart: ReactNode;
}) {
  const [cards, setCards] = useState(false);
  const [advanced, setAdvanced] = useState(!!p.due),
    [picked, pick] = useState<Row[]>([]),
    [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  const { consumer, rows, shown, masked } = p;
  const pickedSet = new Set(picked);
  const selected = rows.filter((r) => pickedSet.has(r));
  const sums = portfolio(p.searched).filter(
    (x) => x.period <= hojeBrasilia().slice(0, 7),
  );
  const counts: Record<string, number> = {
    Todas: 0,
    Pagas: 0,
    Pendentes: 0,
    Vencidas: 0,
  };
  const today = hojeBrasilia().slice(0, 7);
  for (const r of p.searched)
    if (period(r) <= today && portfolio([r]).length) {
      counts.Todas++;
      counts[invoiceGroup(r)]++;
    }
  const totals = sums.reduce(
    (a, b) => [
      a[0] + b.total,
      a[1] + b.paid,
      a[2] + b.total - b.paid - b.late,
      a[3] + b.late,
    ],
    [0, 0, 0, 0],
  );
  const pending = rows
    .filter(
      (r) =>
        ["Pendentes", "Vencidas"].includes(invoiceGroup(r)) &&
        portfolio([r]).length,
    )
    .sort((a, b) =>
      String(a.vencimento || "9999").localeCompare(
        String(b.vencimento || "9999"),
      ),
    );
  const bill = pending[0];
  const saving =
    bill && !direct(bill)
      ? series([bill], hojeBrasilia().slice(0, 7))[0]?.saved
      : null;
  const money = (r: Row) => (masked ? "••••" : cash(r));
  const badge = (r: Row) => (
    <span className="id-badge" data-state={invoiceGroup(r)}>
      {label(r)}
    </span>
  );
  const clean = () => {
    p.search("");
    p.choose("Todas");
    p.setDue("");
    p.setFilter("");
    pick([]);
  };
  const toggle = (list: Row[], checked: boolean) =>
    pick(
      checked
        ? [...new Set([...selected, ...list])]
        : selected.filter((r) => !list.includes(r)),
    );
  async function download(format: "xlsx" | "pdf") {
    setBusy(true);
    fail("");
    try {
      const data = (selected.length ? selected : rows).map((r) => [
        client(r),
        unit(r),
        brMonth(period(r)),
        date(r.vencimento),
        cash(r) === "—" ? "—" : Number(amount(r)),
        label(r),
      ]);
      await (await import("./invoiceExport")).exportInvoices(format, data);
    } catch {
      fail("Não foi possível gerar o arquivo. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  const header = (k: string, title: string) => (
    <th
      aria-sort={
        p.field === k ? (p.order === 1 ? "ascending" : "descending") : undefined
      }
    >
      <button onClick={() => p.sort(k)}>
        {title}
        {p.field === k ? (
          p.order === 1 ? (
            " ↑"
          ) : (
            " ↓"
          )
        ) : (
          <ArrowUpDown size={12} />
        )}
      </button>
    </th>
  );
  return (
    <div className="id-desk">
      {!consumer ? (
        <div className="id-kpis">
          {chips.map(([key, title, Icon], i) => (
            <button
              key={key}
              aria-pressed={p.status === key}
              onClick={() => p.choose(p.status === key ? "Todas" : key)}
            >
              <span>
                <Icon size={17} />
                {title}
              </span>
              <strong>{masked ? "••••" : brMoney(totals[i])}</strong>
              <small>
                {counts[key]} {counts[key] === 1 ? "fatura" : "faturas"} até{" "}
                {brMonth(hojeBrasilia().slice(0, 7))}
              </small>
            </button>
          ))}
        </div>
      ) : bill ? (
        <div className="id-hero">
          <div>
            <span>
              <ReceiptText size={18} />
              {direct(bill)
                ? "Fatura Andrade · Pagamento à Cemig"
                : invoiceGroup(bill) === "Vencidas"
                  ? "Pagamento em atraso"
                  : "Próximo pagamento"}{" "}
              {badge(bill)}
            </span>
            <strong>{money(bill)}</strong>
            <p>
              {month(bill)} · Vencimento {date(bill.vencimento)}
            </p>
          </div>
          <div>
            {saving != null && saving > 0 && !masked && (
              <p>Economia de {brMoney(Math.round(saving * 100))}</p>
            )}
            <button onClick={() => p.open(bill)}>
              {direct(bill)
                ? "Ver fatura Andrade"
                : payment(bill)
                  ? "Pagar agora"
                  : "Ver fatura"}{" "}
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      ) : (
        !!rows.length && (
          <div className="id-clear">
            <CheckCircle2 /> Nenhuma cobrança em aberto nesta seleção.
          </div>
        )
      )}
      <section className="id-sheet">
        <div className="id-head">
          <h2>
            {consumer ? "Histórico de faturas" : "Cobranças"}{" "}
            <small>{rows.length}</small>
          </h2>
          <div>
            {!consumer && (
              <button
                className="id-switch"
                aria-pressed={cards}
                onClick={() => setCards(!cards)}
              >
                {cards ? "Tabela" : "Cartões"}
              </button>
            )}
            {!consumer &&
              !masked &&
              (["xlsx", "pdf"] as const).map((f) => (
                <button
                  key={f}
                  disabled={busy || !rows.length}
                  onClick={() => download(f)}
                >
                  <Download size={15} />
                  {f === "pdf" ? "PDF" : "Excel"}
                  {selected.length ? " (" + selected.length + ")" : ""}
                </button>
              ))}
            <button aria-label="Atualizar faturas" onClick={p.refresh}>
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="id-filters">
          <label>
            <Search size={17} />
            <input
              aria-label="Buscar fatura"
              placeholder={
                consumer ? "Mês/ano ou valor" : "Cliente, CPF/CNPJ ou UC"
              }
              value={p.query}
              onChange={(e) => p.search(e.target.value)}
            />
          </label>
          <select
            aria-label="Competência"
            value={p.filter}
            onChange={(e) => p.setFilter(e.target.value)}
          >
            <option value="">Todas as competências</option>
            {p.filters.map((f) => (
              <option key={f} value={f}>
                {brMonth(f)}
              </option>
            ))}
          </select>
          <select
            aria-label="Situação"
            value={p.status}
            onChange={(e) => p.choose(e.target.value as Filter)}
          >
            {["Todas", "Pendentes", "Pagas", "Vencidas", "Outras"].map((s) => (
              <option key={s} value={s}>
                {s === "Todas" ? "Todas as situações" : s}
              </option>
            ))}
          </select>
          <button
            aria-expanded={advanced}
            onClick={() => setAdvanced(!advanced)}
          >
            <SlidersHorizontal size={16} />
            Filtros{p.due ? " •" : ""}
          </button>
          {advanced && (
            <InvoiceDates rows={p.all} value={p.due} change={p.setDue} />
          )}
          {(p.query || p.due || p.filter || p.status !== "Todas") && (
            <button onClick={clean}>Limpar</button>
          )}
        </div>
        {!!selected.length && (
          <button className="id-reset" onClick={() => pick([])}>
            Limpar seleção ({selected.length})
          </button>
        )}
        {!rows.length ? (
          <p className="id-none">
            Nenhuma fatura encontrada.
            {!!p.all.length && <button onClick={clean}>Ver todas</button>}
          </p>
        ) : consumer ? (
          [...new Set(rows.map((r) => period(r).slice(0, 4)))]
            .sort()
            .reverse()
            .map((year, i) => (
              <details className="id-year" key={year} open={i === 0}>
                <summary>
                  {year || "Sem data"}
                  <ChevronDown size={16} />
                </summary>
                {rows
                  .filter((r) => period(r).slice(0, 4) === year)
                  .map((r, j) => (
                    <button
                      className="id-month"
                      key={j}
                      onClick={() => p.open(r)}
                    >
                      <FileText size={20} />
                      <span>
                        {month(r)}
                        <small>
                          {direct(r) ? "Cemig · " : ""}Vencimento{" "}
                          {date(r.vencimento)}
                        </small>
                      </span>
                      {badge(r)}
                      <b>{money(r)}</b>
                      <ChevronRight size={17} />
                    </button>
                  ))}
              </details>
            ))
        ) : (
          <>
            <div className={"id-scroll" + (cards ? " id-cards" : "")}>
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Selecionar página"
                        checked={shown.every((r) => selected.includes(r))}
                        onChange={(e) => toggle(shown, e.target.checked)}
                      />
                    </th>
                    {header("invoice_client", "Cliente / UC")}
                    {header("referencia", "Referência")}
                    {header("vencimento", "Vencimento")}
                    {header("valor_total_unificado", "Valor")}
                    {header("status", "Situação")}
                    <th aria-label="Detalhes" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r, i) => (
                    <tr
                      key={i}
                      data-selected={selected.includes(r)}
                      onClick={() => p.open(r)}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={"Selecionar " + client(r)}
                          checked={selected.includes(r)}
                          onChange={(e) => toggle([r], e.target.checked)}
                        />
                      </td>
                      <td>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            p.open(r);
                          }}
                        >
                          {client(r)}
                          <small>UC {unit(r)}</small>
                        </button>
                      </td>
                      <td>{brMonth(period(r)) || "—"}</td>
                      <td>{date(r.vencimento)}</td>
                      <td>
                        <b>{money(r)}</b>
                      </td>
                      <td>{badge(r)}</td>
                      <td>
                        <ChevronRight size={17} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer>
              {p.page * 15 + 1}–{p.page * 15 + shown.length} de {rows.length}
              <button
                aria-label="Anterior"
                disabled={!p.page}
                onClick={() => p.go(p.page - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label="Próxima"
                disabled={p.page === p.last}
                onClick={() => p.go(p.page + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </footer>
          </>
        )}
      </section>
      {!!rows.length && (
        <details className="id-chart">
          <summary>
            <SunMedium size={18} /> Evolução do faturamento{" "}
            <ChevronDown size={16} />
          </summary>
          {p.chart}
        </details>
      )}
    </div>
  );
}
