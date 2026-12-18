import test from "node:test";
import assert from "node:assert/strict";
import { permiteSessoesSimultaneas as permite } from "./sessaoConsumidor.policy";
const vinculo = {papel:"LEITURA", cliente_id:"c", empresa_id:"e"};
test("consumidor com vínculo mantém sessões", () => {
  assert.equal(permite("CONSUMIDOR","LEITURA",vinculo),true);
});
test("gerador e tipo ausente seguem a política original", () => {
  for (const tipo of ["GERADOR",undefined]) assert.equal(permite(tipo,"LEITURA",vinculo),false);
  for (const perfil of ["GESTOR","ADMIN"]) assert.equal(permite("CONSUMIDOR",perfil,vinculo),false);
});
test("não libera sem vínculo completo de leitura", () => {
  for (const v of [null,{}, {...vinculo,papel:"GESTOR"}, {...vinculo,cliente_id:null}, {...vinculo,empresa_id:null}])
    assert.equal(permite("CONSUMIDOR","LEITURA",v),false);
});
