type Row = Record<string, any>;
export const money = (n: number) =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const months = "JAN FEV MAR ABR MAI JUN JUL AGO SET OUT NOV DEZ".split(
  " ",
);
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
function date(v: any) {
  if (!v) return "";
  const d = new Date(v);
  if (!Number.isFinite(+d)) return "";
  return String(v).length === 10
    ? String(v)
    : d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}
export function analysis(
  rows: Row[],
  year: number,
  scope: string,
  now = today(),
) {
  const seen = new Set(),
    groups = new Map<string, string>(),
    years = new Set([+now.slice(0, 4)]);
  const monthly = months.map((name) => ({
    name,
    billed: 0,
    settled: 0,
    cash: 0,
    late: 0,
    known: 0,
    delayed: 0,
    days: 0,
    count: 0,
    overdue: 0,
    missing: 0,
  }));
  let count = 0,
    known = 0,
    delayed = 0,
    days = 0,
    missing = 0,
    overdue = 0,
    excluded = 0;
  for (const r of rows) {
    const status = String(r.status || "").toUpperCase();
    if (
      /CANCEL|ESTORN|RASCUNHO|ANEXADA|EXCLUIDA|CADASTRO|REFUND|CHARGEBACK/.test(
        status,
      ) ||
      r.somente_conta_cemig ||
      r.cobranca_status === "CEMIG" ||
      (r.id && seen.has(r.id))
    )
      continue;
    if (r.id) seen.add(r.id);
    if (
      !r.fatura_somente_andrade &&
      Number(r.valor_cemig) > 0 &&
      Number(r.valor_usina ?? r.valor_andrade) === 0 &&
      Number(r.valor_total_unificado ?? r.valor_total) === Number(r.valor_cemig)
    )
      continue;
    const name =
      r.clientes?.nome ||
      r.cliente_nome ||
      r.nome_cliente ||
      "Cliente sem nome";
    const uc = r.numero_instalacao || r.unidade_consumidora_id;
    const keys = [
      r.cliente_id ? "C" + r.cliente_id : "",
      uc ? "U" + (r.unidade_consumidora_id || uc) : "",
    ];
    if (keys[0]) groups.set(keys[0], "Cliente · " + name);
    if (keys[1]) groups.set(keys[1], "UC " + uc + " · " + name);
    if (scope && !keys.includes(scope)) continue;
    const ref = String(r.referencia || r.competencia || "")
      .trim()
      .toUpperCase();
    const parts =
      ref.match(/^(\d{4})[-/](\d{1,2})\b/) ||
      ref
        .replace(/^([A-Z]{3}|\d{1,2})[ /-](\d{4})$/, "$2-$1")
        .match(/^(\d{4})-(\w+)$/);
    const m = Number(parts?.[2]) || months.indexOf(parts?.[2] || "") + 1;
    const y = Number(parts?.[1]);
    const value = Math.round(Number(r.valor_usina ?? r.valor_andrade) * 100);
    if (!Number.isSafeInteger(value) || value < 0) {
      excluded++;
      continue;
    }
    const charges = [
      r,
      ...(Array.isArray(r.cobrancas) ? r.cobrancas : [r.cobrancas]),
    ].filter((x) => x && !/CANCEL|ESTORN|REFUND|CHARGEBACK/i.test(x.status));
    const payment = charges
      .map((x) => date(x.pago_em || x.data_pagamento))
      .find(Boolean);
    const paid =
      !!payment ||
      charges.some((x) =>
        /^(PAG[AO]|QUITAD[AO]|RECEBID[AO]|PAID|RECEIVED|CONFIRMED|RECEIVED_IN_CASH)$/i.test(
          x.status,
        ),
      );
    if (payment) {
      years.add(+payment.slice(0, 4));
      if (+payment.slice(0, 4) === year)
        monthly[+payment.slice(5, 7) - 1].cash += value;
    }
    if (y * 100 + m > Number(now.slice(0, 7).replace("-", ""))) continue;
    if (!y || !monthly[m - 1]) {
      excluded++;
      continue;
    }
    years.add(y);
    if (y !== year) continue;
    count++;
    const bucket = monthly[m - 1],
      due = date(r.vencimento);
    bucket.count++;
    bucket.billed += value;
    if (paid) {
      bucket.settled += value;
      if (!payment || !due) {
        bucket.missing++;
        missing++;
        continue;
      }
      bucket.known++;
      known++;
      const delta = (Date.parse(payment) - Date.parse(due)) / 86400000;
      if (delta > 0) {
        bucket.days += delta;
        bucket.delayed++;
        days += delta;
        delayed++;
      }
    } else if (due && due < now) {
      bucket.late += value;
      bucket.overdue++;
      overdue++;
    }
  }
  const sum = (k: "billed" | "settled" | "cash" | "late") =>
    monthly.reduce((a, b) => a + b[k], 0);
  return {
    groups: [...groups],
    years: [...years].sort((a, b) => b - a),
    monthly,
    count,
    known,
    delayed,
    days,
    missing,
    overdue,
    excluded,
    indicators: [
      ["Faturado", sum("billed")],
      ["Quitado da competência", sum("settled")],
      ["Em aberto", sum("billed") - sum("settled")],
      ["Vencido", sum("late")],
      ["Pagamentos no ano", sum("cash")],
    ] as [string, number][],
    behavior: [
      known
        ? Math.round((100 * (known - delayed)) / known) +
          "% em dia entre " +
          known +
          " pagamentos com datas completas"
        : "Sem pagamentos com datas completas",
      delayed +
        " em atraso" +
        (delayed ? " (média de " + (days / delayed).toFixed(1) + " dias)" : ""),
      overdue + " em aberto vencidas",
      missing + " quitadas sem datas completas",
    ].join(" · "),
    note:
      "Receita da usina por competência. Pagamentos no ano usam a data de pagamento, inclusive de anos anteriores. " +
      excluded +
      " registros sem valor ou competência válidos.",
  };
}
