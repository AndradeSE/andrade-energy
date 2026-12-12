import assert from "node:assert/strict";
import test from "node:test";
import { assuntoDoAviso, avisoTecnico, textoDoAviso } from "./aviso-texto";

test("encurta só números longos", () => {
  assert.equal(textoDoAviso("Uso 5.012345678901234 de 5 GB"), "Uso 5,01 de 5 GB");
  assert.equal(textoDoAviso("Leitura 1.234 kWh em 12/2026, R$ 61,94"), "Leitura 1.234 kWh em 12/2026, R$ 61,94");
  assert.equal(textoDoAviso("UC 3014161204 · 12.345.678-90"), "UC 3014161204 · 12.345.678-90");
});
test("separa aviso técnico e assunto", () => {
  assert.equal(avisoTecnico("COTA_SERVICO"), true);
  assert.equal(avisoTecnico("PAGAMENTO"), false);
  assert.equal(assuntoDoAviso({ rota: "/faturas/1" }), "Faturas e pagamentos");
  assert.equal(assuntoDoAviso({ rota: "/contratos/1", titulo: "Cancelamento" }), "Contratos");
  assert.equal(assuntoDoAviso({ rota: "/operacao?x=1", titulo: "Produção importada" }), "Operação");
  assert.equal(assuntoDoAviso({ rota: "/", titulo: "Olá" }), "Outros avisos");
});
