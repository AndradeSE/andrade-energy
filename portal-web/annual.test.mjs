import test from "node:test";
import assert from "node:assert/strict";
import { analysis } from "./src/annual.ts";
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
