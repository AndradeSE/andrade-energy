import test from "node:test";
import assert from "node:assert/strict";
import { canaisDaFatura, pagamentoDiretoCemig, somenteOriginalParaConsumidor } from "./pagamentoCemig.policy";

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

test("pagamento direto Cemig libera apenas o app sem exigir códigos Asaas", () => {
  assert.equal(canaisDaFatura(somenteCemig), "SOMENTE_APP");
  assert.equal(canaisDaFatura({ valor_cemig: "42.30", valor_andrade: "0", valor_total: "42.30" }), "SOMENTE_APP");
  assert.equal(canaisDaFatura({ ...somenteCemig, fatura_somente_andrade: true }), "AGUARDAR");
});

test("cobrança mista aguarda os dois códigos e mantém os canais anteriores quando pronta", () => {
  const mista = { ...somenteCemig, valor_usina: 35, valor_total_unificado: 217.4 };
  assert.equal(canaisDaFatura(mista), "AGUARDAR");
  assert.equal(canaisDaFatura({ ...mista, codigo_pix: "pix" }), "AGUARDAR");
  assert.equal(canaisDaFatura({ ...mista, linha_digitavel: "linha" }), "AGUARDAR");
  assert.equal(canaisDaFatura({ ...mista, codigo_pix: "pix", linha_digitavel: "linha" }), "TODOS");
  assert.equal(canaisDaFatura({ valor_total: 0 }), "TODOS");
});
