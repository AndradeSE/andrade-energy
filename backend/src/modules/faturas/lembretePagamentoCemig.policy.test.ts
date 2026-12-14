import test from "node:test";
import assert from "node:assert/strict";
import { diasParaAvisoPagarCemig, geradorPagaContaCemig, montarAvisoPagarCemig, titularidadeDoGerador } from "./lembretePagamentoCemig.policy";
import { textoPublicoPush } from "../notificacoes/pushPublico.policy";

const unificada = { status: "ABERTA", vencimento: "2026-12-17", valor_cemig: 901.15, valor_usina: 2988.47, valor_total_unificado: 3889.62 };

test("titularidade sem valor é do Gerador; CLIENTE não recebe aviso", () => {
  assert.equal(titularidadeDoGerador({}), true);
  assert.equal(titularidadeDoGerador({ titularidade_ucs_recebedoras: "gerador" }), true);
  assert.equal(titularidadeDoGerador({ titularidade_ucs_recebedoras: "CLIENTE" }), false);
});

test("o Gerador paga a Cemig na fatura unificada, mesmo já recebida do cliente", () => {
  assert.equal(geradorPagaContaCemig(unificada), true);
  assert.equal(geradorPagaContaCemig({ ...unificada, status: "PAGO" }), true);
});

test("sem aviso: somente Andrade, sem Cemig, conta só da Cemig (cliente paga direto) e anuladas", () => {
  assert.equal(geradorPagaContaCemig({ ...unificada, fatura_somente_andrade: true }), false);
  assert.equal(geradorPagaContaCemig({ ...unificada, valor_cemig: 0 }), false);
  assert.equal(geradorPagaContaCemig({ status: "ABERTA", valor_cemig: 384.28, valor_usina: 0, valor_total_unificado: 384.28 }), false);
  for (const status of ["CANCELADA", "RASCUNHO", "PAGA_CEMIG"]) assert.equal(geradorPagaContaCemig({ ...unificada, status }), false);
});

test("avisa 3 dias antes e no dia do vencimento", () => {
  assert.equal(diasParaAvisoPagarCemig(unificada, "2026-12-14"), 3);
  assert.equal(diasParaAvisoPagarCemig(unificada, "2026-12-17"), 0);
  assert.equal(diasParaAvisoPagarCemig(unificada, "2026-12-15"), null);
  assert.equal(diasParaAvisoPagarCemig(unificada, "2026-12-18"), null);
  assert.equal(diasParaAvisoPagarCemig({ vencimento: null }, "2026-12-17"), null);
});

test("uma conta abre a própria fatura; várias abrem a lista", () => {
  const um = montarAvisoPagarCemig({ usinaId: "u1", usinaNome: "Usina A", vencimento: "2026-12-17", dias: 3, contas: [{ id: "f1", uc: "3013", valor: 901.15, cliente: "Ana" }] });
  assert.equal(um.rota, "/faturas/f1");
  assert.match(um.detalhe, /UC 3013 \(Ana\), de R\$\s?901,15, vence em 3 dias \(17\/12\/2026\)/);
  assert.match(um.detalhe, /desconsidere/);
  assert.ok(textoPublicoPush(um.titulo), "título precisa de texto público na tela bloqueada");
  const varios = montarAvisoPagarCemig({ usinaId: "u1", vencimento: "2026-12-17", dias: 0, contas: [{ id: "f1", uc: "1", valor: 10 }, { id: "f2", uc: "2", valor: 5.5 }] });
  assert.equal(varios.rota, "/faturas");
  assert.equal(varios.titulo, "Conta Cemig vence hoje");
  assert.match(varios.detalhe, /2 contas Cemig .* vencem hoje .* total de R\$\s?15,50/);
  assert.ok(textoPublicoPush(varios.titulo));
});
