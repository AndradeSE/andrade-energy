import assert from "node:assert/strict";
import { test } from "node:test";
import { contratoAguardandoAssinatura } from "./assinaturaPendente.policy";

test("sinaliza somente contrato enviado que ainda precisa de assinatura", () => {
  const enviado = { status: "RASCUNHO", envio_concluido: true };
  assert.equal(contratoAguardandoAssinatura(enviado), true);
  assert.equal(contratoAguardandoAssinatura({ ...enviado, status: "ATIVO" }), true);
  assert.equal(contratoAguardandoAssinatura({ ...enviado, envio_concluido: false }), false);
  assert.equal(contratoAguardandoAssinatura({ ...enviado, status: "CANCELADO" }), false);
  assert.equal(contratoAguardandoAssinatura({ ...enviado, aceite_cliente_em: "2026-11-28" }), false);
  assert.equal(contratoAguardandoAssinatura({ ...enviado, contrato_assinado_url: "assinado.pdf" }), false);
  assert.equal(contratoAguardandoAssinatura({ ...enviado, assinatura_externa_pendente: true }), false);
});
