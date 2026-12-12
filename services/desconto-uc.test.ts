import assert from "node:assert/strict";
import test from "node:test";
import { descontoDaUc, descontoDoContrato, faltaDescontoDoCliente } from "./desconto-uc";

const uc = (extra = {}) => ({ tipo: "BENEFICIARIA", status: "ATIVA", tipo_gd: "GD2", desconto_percentual: 40, meta_desconto_real_percentual: null, ...extra });

test("GD II sem desconto do cliente é apontada e não mostra o percentual antigo", () => {
  assert.equal(faltaDescontoDoCliente(uc()), true);
  assert.equal(descontoDaUc(uc()), "Desconto do cliente não informado");
});
test("desconto informado aparece, inclusive zero", () => {
  assert.equal(faltaDescontoDoCliente(uc({ meta_desconto_real_percentual: 0 })), false);
  assert.equal(descontoDaUc(uc({ meta_desconto_real_percentual: "17.5" })), "Desconto 17,5%");
});
test("GD I mantém o próprio percentual", () => {
  assert.equal(faltaDescontoDoCliente(uc({ tipo_gd: "GD1" })), false);
  assert.equal(descontoDaUc(uc({ tipo_gd: "GD1", desconto_percentual: 20 })), "Desconto 20%");
});
test("modalidade da usina prevalece sobre a da UC", () => assert.equal(faltaDescontoDoCliente(uc({ tipo_gd: null }), "GD2"), true));
test("geradora, inativa, contrato cancelado e consulta sem o campo não geram aviso", () => {
  assert.equal(faltaDescontoDoCliente(uc({ tipo: "GERADORA" })), false);
  assert.equal(faltaDescontoDoCliente(uc({ status: "INATIVA" })), false);
  assert.equal(faltaDescontoDoCliente(uc({ contrato_resumo: { status: "CANCELADO" } })), false);
  const { meta_desconto_real_percentual: _, ...semCampo } = uc();
  assert.equal(faltaDescontoDoCliente(semCampo), false);
  assert.equal(descontoDaUc(semCampo), "");
});
test("contrato prefere o desconto do cliente ao percentual aplicado", () => {
  assert.equal(descontoDoContrato({ desconto: 40, configuracao_uc_snapshot: { meta_desconto_real_percentual: 20 } }), "20%");
  assert.equal(descontoDoContrato({ desconto: 34 }), "34%");
  assert.equal(descontoDoContrato({ desconto: "" }), "não informado");
});
