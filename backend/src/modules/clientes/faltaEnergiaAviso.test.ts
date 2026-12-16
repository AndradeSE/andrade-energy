import test from "node:test";
import assert from "node:assert/strict";
import { avisoFaltaEnergia, varianteFaltaEnergia } from "./faltaEnergiaAviso";

test("abertura vai ao Gerador e confirmação ao Consumidor", () => {
  const novo = avisoFaltaEnergia("e","c","u","PENDENTE");
  const confirmado = avisoFaltaEnergia("e","c","u","CONFIRMADO");
  assert.equal(varianteFaltaEnergia(novo.tipo), "gerador");
  assert.equal(novo.rota, "/operacao/falta-de-energia");
  assert.equal(varianteFaltaEnergia(confirmado.tipo), "consumidor");
  assert.equal(confirmado.rota, "/estou-sem-luz");
  assert.equal(varianteFaltaEnergia("AUTOLEITURA"), null);
});
test("deduplica por empresa, chamado, evento e destinatário", () => {
  const chave = avisoFaltaEnergia("e","c","u","PENDENTE").chave_dedupe;
  assert.equal(chave, avisoFaltaEnergia("e","c","u","PENDENTE").chave_dedupe);
  for (const outro of [avisoFaltaEnergia("x","c","u","PENDENTE"), avisoFaltaEnergia("e","x","u","PENDENTE"),
    avisoFaltaEnergia("e","c","x","PENDENTE"), avisoFaltaEnergia("e","c","u","CONFIRMADO")]) {
    assert.notEqual(chave, outro.chave_dedupe);
  }
});
