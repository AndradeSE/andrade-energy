import test from "node:test";
import assert from "node:assert/strict";
import { aguardaQuitacaoCemig, cobrancasParaCancelar, competenciaCemig, encerradaForaDaCemig, quitadaNaCemig } from "./quitacaoCemig.policy";
import { receitaAtualDaCompetencia } from "../usinas/receitaDashboard.policy";
import { faturamentoDoFechamento } from "../fechamentos/faturamentoFechamento.policy";

const fatura = {
  id: "f1", referencia: "11/2026", vencimento: "2026-12-10", status: "PENDENTE", numero_instalacao: "1222790201827",
  valor_cemig: 182.4, valor_total_unificado: 182.4, valor_usina: 0, empresa_id: "e", usina_id: "u",
};

test("competência da Cemig em vários formatos", () => {
  assert.equal(competenciaCemig("2026-11"), "2026-11");
  assert.equal(competenciaCemig("2026-11-01T00:00:00.000Z"), "2026-11");
  assert.equal(competenciaCemig("11/2026"), "2026-11");
  assert.equal(competenciaCemig("NOV/2026"), "2026-11");
  assert.equal(competenciaCemig("112026"), "2026-11");
});

test("confere só conta integral da Cemig a partir do vencimento", () => {
  assert.equal(aguardaQuitacaoCemig(fatura, "2026-12-10"), true);
  assert.equal(aguardaQuitacaoCemig(fatura, "2026-12-09"), false);
  assert.equal(aguardaQuitacaoCemig({ ...fatura, valor_usina: 20, valor_total_unificado: 202.4 }, "2026-12-11"), false);
  assert.equal(aguardaQuitacaoCemig({ ...fatura, status: "PAGA_CEMIG" }, "2026-12-11"), false);
});

test("baixa exige mesma UC, competência e status Paid", () => {
  const paga = { uc: "1222790201827", status: "Paid", referencia: "2026-11", valor: 182.4 };
  assert.equal(quitadaNaCemig(fatura, [paga]), true);
  assert.equal(quitadaNaCemig(fatura, [{ ...paga, status: "Unpaid" }]), false);
  assert.equal(quitadaNaCemig(fatura, [{ ...paga, status: "PastDue" }]), false);
  assert.equal(quitadaNaCemig(fatura, [{ ...paga, uc: "1222790201828" }]), false);
  assert.equal(quitadaNaCemig(fatura, [{ ...paga, referencia: "2026-10" }]), false);
  assert.equal(quitadaNaCemig(fatura, [{ ...paga, referencia: "", vencimento: "2026-12-10" }]), true);
});

test("conta paga na Cemig não vira receita da usina", () => {
  const quitada = { ...fatura, status: "PAGA_CEMIG" };
  assert.equal(receitaAtualDaCompetencia([quitada], "11/2026").receitaRealizada, 0);
  assert.equal(faturamentoDoFechamento({ empresa_id: "e", usina_id: "u", competencia: "11/2026" }, [quitada]).receita_recebida_faturas, 0);
});

test("fatura já paga pela Andrade fica fora da tela de contas pagas na Cemig", () => {
  assert.equal(encerradaForaDaCemig({ status: "PAGO" }), true);
  assert.equal(encerradaForaDaCemig({ status: "PENDENTE", cobrancas: [{ pago_em: "2026-12-10" }] }), true);
  assert.equal(encerradaForaDaCemig({ status: "PAGA_CEMIG" }), false);
  assert.equal(encerradaForaDaCemig({ status: "PENDENTE", cobrancas: [] }), false);
});

test("conta integral da Cemig com boleto antigo da Andrade em aberto é conferida na Cemig (caso Amanda, 17/12)", () => {
  const antiga = { status: "ABERTA", valor_cemig: 384.28, valor_total: 384.28, valor_usina: 0, vencimento: "2026-12-14",
    numero_instalacao: "435769801849", cobrancas: [{ id: "c1", status: "ABERTA", pago_em: null }],
    asaas_cobrancas: [{ id: "a1", asaas_payment_id: "pay_1", status: "OVERDUE" }] };
  assert.equal(aguardaQuitacaoCemig(antiga, "2026-12-20"), true);
  assert.equal(encerradaForaDaCemig(antiga), false);
  assert.deepEqual(cobrancasParaCancelar(antiga), { asaas: antiga.asaas_cobrancas, locais: antiga.cobrancas });
  // Se a Andrade já recebeu, a conta fica fora da conferência e nada é cancelado.
  const recebida = { ...antiga, asaas_cobrancas: [{ id: "a1", asaas_payment_id: "pay_1", status: "RECEIVED" }] };
  assert.equal(aguardaQuitacaoCemig(recebida, "2026-12-20"), false);
  assert.equal(encerradaForaDaCemig(recebida), true);
  assert.deepEqual(cobrancasParaCancelar(recebida).asaas, []);
  assert.equal(aguardaQuitacaoCemig({ ...antiga, cobrancas: [{ pago_em: "2026-12-01" }] }, "2026-12-20"), false);
});
