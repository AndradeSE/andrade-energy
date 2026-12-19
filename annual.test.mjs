import test from "node:test";
import assert from "node:assert/strict";
import { analysis } from "./components/annual.ts";
const row = {
  id: "x",
  cliente_id: 1,
  numero_instalacao: "123",
  referencia: "DEZ/2025",
  valor_usina: 79.95,
  valor_total: 122,
  vencimento: "2025-12-30",
  cobrancas: [{ pago_em: "2026-01-02" }],
};
const rows = [
  row,
  row,
  { ...row, id: "b", status: "CANCELADA" },
  { ...row, id: "c", cliente_id: 2, status: "PAGO", cobrancas: [] },
  { ...row, id: "d", cliente_id: 3, cobrancas: [] },
];
test("competência e caixa separados, sem duplicar nem somar distribuidora", () => {
  const result = analysis(rows, 2025, "", "2026-02-01");
  assert.deepEqual(
    result.indicators.map((i) => i[1]),
    [23985, 15990, 7995, 7995, 0],
  );
  assert.equal(analysis(rows, 2026, "", "2026-02-01").monthly[0].cash, 7995);
  assert.equal(result.days, 3);
  assert.equal(result.known, 1);
  assert.equal(result.missing, 1);
  assert.equal(analysis(rows, 2025, "C1", "2026-02-01").count, 1);
});
test("não pontua conta exclusiva da Cemig nem competência futura", () => {
  assert.equal(
    analysis(
      [{ ...row, valor_usina: 0, valor_cemig: 122 }],
      2025,
      "",
      "2026-01-01",
    ).count,
    0,
  );
  assert.equal(analysis(rows, 2025, "", "2025-11-30").count, 0);
});
test("indicadores por mês e UC separam atraso, pontualidade e vencidas", () => {
  const a = analysis(
    [
      row,
      { ...row, id: "ok", cobrancas: [], pago_em: "2025-12-29" },
      { ...row, id: "late", cobrancas: [] },
      { ...row, id: "other", numero_instalacao: "999" },
    ],
    2025,
    "U123",
    "2026-02-01",
  );
  const dec = a.monthly[11];
  assert.deepEqual(
    [dec.count, dec.known, dec.delayed, dec.days, dec.overdue],
    [3, 2, 1, 3, 1],
  );
  assert.equal(dec.late, 7995);
  assert.equal(dec.cash, 7995);
  assert.equal(a.monthly[0].known, 0);
});
import { paymentScore } from "./components/annual.ts";
test("score por cliente agrega UCs, separa homônimos e ignora baixas sem data e não vencidas", () => {
  const paid = {
    ...row,
    clientes: { nome: "Ana" },
    cobrancas: [],
    pago_em: "2025-12-29",
  };
  const a = analysis(
    [
      paid,
      { ...row, id: "2", numero_instalacao: "456" },
      { ...paid, id: "3", cliente_id: 2 },
      { ...paid, id: "4", pago_em: null, status: "PAGA" },
      { ...paid, id: "5", pago_em: null, vencimento: "2026-05-01" },
      { ...paid, id: "6", pago_em: null },
    ],
    2025,
    "",
    "2026-02-01",
  );
  assert.equal(a.clients.length, 2);
  assert.deepEqual(paymentScore(a.clients[0]), {
    base: 3,
    score: 33,
    label: "Atenção",
  });
  assert.equal(paymentScore(a.clients[1]).score, 100);
  for (const [known, delayed, expected] of [
    [0, 0, null],
    [10, 1, 90],
    [4, 1, 75],
    [2, 1, 50],
    [1, 1, 0],
  ])
    assert.equal(paymentScore({ known, delayed, overdue: 0 }).score, expected);
});
