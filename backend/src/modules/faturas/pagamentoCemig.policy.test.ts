import test from "node:test";
import assert from "node:assert/strict";
import { pagamentoDiretoCemig, somenteOriginalParaConsumidor } from "./pagamentoCemig.policy";

const somenteCemig = { valor_cemig: 182.4, valor_total_unificado: 182.4, valor_usina: 0 };
const titular = (t: string) => ({ unidades_consumidoras: { usinas: { titularidade_ucs_recebedoras: t } } });

test("conta integralmente da Cemig usa o pagamento da Cemig", () => {
  assert.equal(pagamentoDiretoCemig(somenteCemig), true);
  assert.equal(pagamentoDiretoCemig({ ...somenteCemig, valor_usina: 35, valor_total_unificado: 217.4 }), false);
  assert.equal(pagamentoDiretoCemig({ ...somenteCemig, fatura_somente_andrade: true }), false);
});

test("UC do consumidor recebe só a conta Cemig; UC do gerador mantém a unificada", () => {
  assert.equal(somenteOriginalParaConsumidor({ ...somenteCemig, ...titular("CLIENTE") }), true);
  assert.equal(somenteOriginalParaConsumidor({ ...somenteCemig, ...titular("GERADOR") }), false);
  assert.equal(somenteOriginalParaConsumidor({ ...somenteCemig, valor_usina: 10, valor_total_unificado: 192.4, ...titular("CLIENTE") }), false);
  assert.equal(somenteOriginalParaConsumidor(somenteCemig), false);
});
