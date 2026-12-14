import assert from "node:assert/strict";
import test from "node:test";
import { invoiceDisplayStatus } from "./invoice-display-status";
import { pagamentoNaHome } from "./pagamento-home";

const agora = new Date("2026-12-12T15:00:00Z");
const fatura = (extra = {}) => ({ status: "ABERTA", vencimento: "2099-12-28", valor_total: 110, codigo_pix: "pix-teste", ...extra });

test("fatura aberta oferece o Pix", () => assert.deepEqual(pagamentoNaHome(fatura(), agora), { cemig: false, pix: "pix-teste" }));
test("Pix vencido ou ausente leva à fatura", () => {
  assert.deepEqual(pagamentoNaHome(fatura({ pix_expira_em: "2026-12-11" }), agora), { cemig: false });
  assert.deepEqual(pagamentoNaHome(fatura({ codigo_pix: null }), agora), { cemig: false });
  assert.equal(pagamentoNaHome(fatura({ pix_expira_em: "2026-12-12" }), agora)?.pix, "pix-teste");
});
test("conta só da Cemig não oferece Pix da Andrade", () => assert.deepEqual(pagamentoNaHome(fatura({ cobranca_status: "CEMIG" }), agora), { cemig: true }));
test("fatura paga ou zerada não tem botão de pagar", () => {
  assert.equal(pagamentoNaHome(fatura({ status: "PAGA" }), agora), undefined);
  assert.equal(pagamentoNaHome(fatura({ valor_total: 0 }), agora), undefined);
});
test("R$ 0,00 aparece como nada a pagar, mesmo após o vencimento", () => {
  assert.equal(invoiceDisplayStatus({ status: "ABERTA", vencimento: "2020-01-01", valor_total: "0.00" }).label, "Nada a pagar");
  assert.equal(invoiceDisplayStatus({ status: "PAGA", valor_total: 0 }).label, "Paga");
  assert.equal(invoiceDisplayStatus({ status: "ABERTA", vencimento: "2099-01-01", valor_total: null }).label, "Em aberto");
  assert.equal(invoiceDisplayStatus({ status: "ABERTA", vencimento: "2099-01-01", valor_total: 0, valor_total_unificado: 90 }).label, "Em aberto");
});
