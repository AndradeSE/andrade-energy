import assert from "node:assert/strict";
import test from "node:test";
import { desempenhoFinanceiro } from "./desempenhoFinanceiro";

test("pondera o desconto pela base e separa faturamento, recebido e prazo bruto", () => {
  const base = { tarifa_cheia: 1, status: "PAGA", base_calculo_kwh: 300, desconto_contratado_percentual: 40 };
  const dados = desempenhoFinanceiro([
    { ...base, referencia: "2026-09", valor_usina: 180 },
    { ...base, referencia: "NOV/2026", valor_usina: 180, valor_total_unificado: 240 },
    { ...base, referencia: "2026-11", status: "VENCIDA", base_calculo_kwh: 100, desconto_contratado_percentual: 20, valor_usina: 80 },
    { ...base, referencia: "2026-11", status: "RASCUNHO", valor_usina: 990 },
  ], "2026-11", 900);
  assert.equal(dados.descontoMedio, 35);
  assert.equal(dados.descontoMes, 140);
  assert.equal(dados.faturadoMes, 260);
  assert.equal(dados.recebidoMes, 180);
  assert.equal(dados.recebidoHistorico, 360);
  assert.equal(dados.retornoBrutoMeses, 10);
});

test("fatura legada sem base de desconto não reduz artificialmente a média", () => {
  const dados = desempenhoFinanceiro([
    { referencia: "2026-11", status: "PAGA", valor_andrade: 50 },
  ], "2026-11", 0);
  assert.equal(dados.descontoMedio, null);
  assert.equal(dados.recebidoMes, 50);
  assert.equal(dados.retornoBrutoMeses, null);
});
