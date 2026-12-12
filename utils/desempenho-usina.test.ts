import assert from "node:assert/strict";
import test from "node:test";
import { competenciaCorrente, descontoRealMedio } from "./desempenho-usina";

test("pondera o desconto real gravado pelo valor sem a usina, só na competência", () => {
  const f = { status: "PAGA", referencia: "NOV/2026", valor_referencia_sem_andrade: 300, desconto_real_percentual: 20 };
  assert.equal(descontoRealMedio([
    f,
    { ...f, referencia: "2026-11", valor_referencia_sem_andrade: 100, desconto_real_percentual: 12 },
    { ...f, referencia: "2026-10", desconto_real_percentual: 90 },
    { ...f, status: "RASCUNHO", desconto_real_percentual: 90 },
    { ...f, valor_referencia_sem_andrade: 0, desconto_real_percentual: 0 },
    { ...f, desconto_real_percentual: null },
  ], "2026-11"), 18);
  assert.equal(descontoRealMedio([], "2026-11"), null);
});

test("usa o mês de Brasília na virada", () => {
  assert.equal(competenciaCorrente(new Date("2026-12-01T01:00:00Z")), "2026-11");
});
