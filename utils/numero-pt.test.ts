import assert from "node:assert/strict";
import test from "node:test";
import { dataValida, mascaraData, numeroDigitado, ultimasCompetencias } from "./numero-pt";

test("tarifa com ponto decimal não vira número inteiro", () => {
  assert.equal(numeroDigitado("0.95", false), 0.95);
  assert.equal(numeroDigitado("0.951"), 0.951);
  assert.equal(numeroDigitado("1.084", false), 1.084);
  assert.equal(numeroDigitado("0,95", false), 0.95);
});
test("valores com milhar e texto inválido", () => {
  assert.equal(numeroDigitado("1.234,56"), 1234.56);
  assert.equal(numeroDigitado("1.234"), 1234);
  assert.equal(numeroDigitado("250.40"), 250.4);
  assert.ok(Number.isNaN(numeroDigitado("")));
  assert.ok(Number.isNaN(numeroDigitado("1.2.3")));
});
test("data com máscara e validação", () => {
  assert.equal(mascaraData("10122026"), "10/12/2026");
  assert.ok(dataValida("29/02/2028"));
  assert.ok(!dataValida("31/02/2026"));
  assert.ok(!dataValida("1/2/2026"));
});
test("competências atravessam o ano", () => assert.deepEqual(ultimasCompetencias(3, new Date(2026, 0, 31)), ["JAN/2026", "DEZ/2025", "NOV/2025"]));
