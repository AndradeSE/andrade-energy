import test from "node:test";
import assert from "node:assert/strict";
import { destinosPagamento as destinos } from "./pushPagamento.policy";

const cliente = {papel:"LEITURA", cliente_id:"c"};
const gestor = {papel:"GESTOR"};
test("avisa o consumidor da fatura uma vez", () => {
  assert.deepEqual(destinos([cliente,cliente],"c",true),["consumidor"]);
});
test("não cruza cadastros nem envia sem sessão", () => {
  assert.deepEqual(destinos([cliente],"outro",true),[]);
  assert.deepEqual(destinos([cliente],"c",false),[]);
  assert.deepEqual(destinos([],null,true),[]);
});
test("mantém o gerador e respeita a permissão de faturas", () => {
  assert.deepEqual(destinos([gestor],"c",false),["gerador"]);
  assert.deepEqual(destinos([gestor,cliente],"c",true),["gerador","consumidor"]);
  assert.deepEqual(destinos([{papel:"COLABORADOR_GERADOR",permissoes:{faturas:false}}],"c",true),[]);
});
