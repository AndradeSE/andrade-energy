import test from "node:test";
import assert from "node:assert/strict";
import { aguardaQuitacaoCemig, competenciaCemig, encerradaForaDaCemig, quitadaNaCemig } from "./quitacaoCemig.policy";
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

test("confere só conta integral da Cemig a partir da véspera do vencimento", () => {
  assert.equal(aguardaQuitacaoCemig(fatura, "2026-12-10"), true);
  assert.equal(aguardaQuitacaoCemig(fatura, "2026-12-08"), false);
  assert.equal(aguardaQuitacaoCemig(fatura, "2026-12-09"), true);
  assert.equal(aguardaQuitacaoCemig(fatura, "2026-12-11"), true);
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

test("fatura da regra antiga, com cobrança da Andrade em aberto, não é conferida na Cemig", () => {
  const antiga = { status: "PENDENTE", valor_cemig: 384.28, valor_total: 384.28, valor_usina: 0, vencimento: "2026-12-14",
    numero_instalacao: "435769801849", cobrancas: [{ status: "PENDING", pago_em: null }] };
  assert.equal(aguardaQuitacaoCemig(antiga, "2026-12-20"), false);
  assert.equal(encerradaForaDaCemig(antiga), true);
  assert.equal(aguardaQuitacaoCemig({ ...antiga, cobrancas: [{ status: "CANCELADA" }] }, "2026-12-20"), true);
});

test("inclui a conta do dia 17 no dia 16 e respeita viradas de mês e ano", () => {
  const conta = { ...fatura, vencimento: "2026-12-17" };
  assert.equal(aguardaQuitacaoCemig(conta, "2026-12-15"), false);
  assert.equal(aguardaQuitacaoCemig(conta, "2026-12-16"), true);
  assert.equal(aguardaQuitacaoCemig({ ...conta, status: "PAGA_CEMIG" }, "2026-12-16"), false);
  assert.equal(aguardaQuitacaoCemig({ ...conta, vencimento: "2027-01-01" }, "2026-12-31"), true);
  assert.equal(aguardaQuitacaoCemig({ ...conta, vencimento: "2028-03-01" }, "2028-02-28"), false);
  assert.equal(aguardaQuitacaoCemig({ ...conta, vencimento: "2028-03-01" }, "2028-02-29"), true);
});

test("mantém vencidas há mais de 120 dias até a confirmação da conta certa", () => {
  const vencida = { ...fatura, status: "VENCIDA" };
  const conta = { uc: fatura.numero_instalacao, referencia: fatura.referencia };
  for (const dia of ["2026-12-09", "2026-12-10", "2026-12-11", "2027-12-10"]) {
    assert.equal(aguardaQuitacaoCemig(vencida, dia), true);
    assert.equal(quitadaNaCemig(vencida, []), false);
    assert.equal(quitadaNaCemig(vencida, [{ ...conta, status: "PastDue" }]), false);
  }
  assert.equal(quitadaNaCemig({ ...vencida, referencia: null }, [{ uc: conta.uc, status: "Paid" }]), false);
  assert.equal(quitadaNaCemig(vencida, [{ ...conta, status: "Paid" }]), true);
  assert.equal(aguardaQuitacaoCemig({ ...vencida, status: "PAGA_CEMIG" }, "2027-12-11"), false);
});
