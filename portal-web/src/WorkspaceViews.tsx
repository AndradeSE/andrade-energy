import { useState } from "react";
import { hojeBrasilia } from "./readingWindow";
import { brMoney } from "./portfolio";
type Row = Record<string, unknown>;
export function SearchPicker({
  rows,
  children,
  label,
}: {
  rows: Row[];
  children: (r: Row) => React.ReactNode;
  label: string;
}) {
  const [query, setQuery] = useState("");
  const norm = (v: unknown) =>
    String(v ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const visible = rows.filter((r) =>
    [
      r.nome,
      r.numero,
      r.numero_instalacao,
      r.titular,
      r.apelido,
      r.distribuidora,
      r.cidade,
    ].some((v) => norm(v).includes(norm(query.trim()))),
  );
  return (
    <>
      {rows.length > 1 && (
        <label className="desk-picker">
          <input
            type="search"
            placeholder={label}
            aria-label={label}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span>
            {visible.length} de {rows.length}
          </span>
        </label>
      )}
      {visible.map(children)}
      {!visible.length && query && (
        <p>Nenhum resultado. Tente outro nome ou número.</p>
      )}
    </>
  );
}
export function ContractDeadlines({
  rows,
  open,
}: {
  rows: Row[];
  open: (r: Row) => void;
}) {
  const now = Date.parse(hojeBrasilia());
  const ending = rows
    .filter((r) => {
      const days =
        (Date.parse(String(r.vigencia_fim || "").slice(0, 10)) - now) /
        86400000;
      return (
        days >= 0 &&
        days <= 30 &&
        !/cancel|rescind|encerr/i.test(String(r.status)) &&
        ((r.configuracao_uc_snapshot as Row)?.plano_contrato ??
          (r.dados_documento as Row)?.plano_contrato) !== "SEM_FIDELIDADE"
      );
    })
    .sort((a, b) =>
      String(a.vigencia_fim).localeCompare(String(b.vigencia_fim)),
    );
  return ending.length ? (
    <details className="desk-deadlines">
      <summary>Fim de vigência nos próximos 30 dias ({ending.length})</summary>
      {ending.map((r, i) => (
        <button key={i} onClick={() => open(r)}>
          {String(r.contract_client)} ·{" "}
          {String(r.vigencia_fim).slice(0, 10).split("-").reverse().join("/")}
        </button>
      ))}
    </details>
  ) : null;
}
export function ShareBars({ lines }: { lines: Row[] }) {
  if (
    !Array.isArray(lines) ||
    !lines.length ||
    lines.some(
      (r) => r.percentual == null || !Number.isFinite(Number(r.percentual)),
    )
  )
    return null;
  const total = lines.reduce((sum, r) => sum + Number(r.percentual), 0);
  const pc = (n: number) =>
    n.toLocaleString("pt-BR", { maximumFractionDigits: 4 }) + "%";
  return (
    <div className="desk-shares">
      <h4>Distribuição por unidade · {pc(total)}</h4>
      {Math.abs(total - 100) > 0.001 && (
        <p role="status">
          {total > 100 ? "Acima do limite" : "A distribuir"} ·{" "}
          {pc(Math.abs(total - 100))}
        </p>
      )}
      {lines.map((r, i) => (
        <div key={i}>
          <span>
            UC {String(r.uc)}
            {r.ancora ? " · Âncora" : ""}
          </span>
          <progress max="100" value={Number(r.percentual)} />
          <strong>{pc(Number(r.percentual))}</strong>
        </div>
      ))}
    </div>
  );
}
export function CollectionCalendar({ rows }: { rows: Row[] }) {
  const months = new Map<string, number>();
  for (const r of rows) {
    const key = String(r.vencimento ?? "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const v = r.valor_total_unificado ?? r.valor_total ?? r.valor;
    if (v != null && Number.isFinite(Number(v)))
      months.set(key, (months.get(key) || 0) + Math.round(Number(v) * 100));
  }
  if (!months.size) return null;
  return (
    <section className="plant-panel">
      <h2>A receber por vencimento</h2>
      <p>
        Faturas em aberto, incluindo as vencidas. Valores agrupados pela data de
        vencimento.
      </p>
      <div className="desk-summary">
        {[...months]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, v]) => (
            <div key={key}>
              <span>{key.split("-").reverse().join("/")}</span>
              <strong>{brMoney(v)}</strong>
            </div>
          ))}
      </div>
    </section>
  );
}

export function InvoiceEvents({ record: r }: { record: Row }) {
  const charges: Row[] = Array.isArray(r.cobrancas)
    ? r.cobrancas
    : r.cobrancas
      ? [r.cobrancas as Row]
      : [];
  const events = [
    ["Fatura criada", r.criado_em],
    ["Pagamento registrado", r.pago_em ?? r.data_pagamento],
    ...charges.flatMap((c) => [
      ["Cobrança criada", c.criado_em],
      ["Pagamento da cobrança", c.pago_em],
    ]),
  ]
    .filter(([, v]) => v && Number.isFinite(Date.parse(String(v))))
    .sort((a, b) => Date.parse(String(b[1])) - Date.parse(String(a[1])));
  if (!events.length) return null;
  return (
    <details className="desk-events">
      <summary>Histórico de cobrança</summary>
      {events.map(([name, time], i) => (
        <p key={i}>
          {String(name)} ·{" "}
          {String(time).slice(0, 10).split("-").reverse().join("/")}
        </p>
      ))}
    </details>
  );
}
