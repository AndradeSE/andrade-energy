import assert from "node:assert/strict";
import test from "node:test";
import { buscarRegistros, textoCombina } from "./busca-global";

const fontes = {
  clientes: [{ id: "c1", nome: "José Antônio", cpf: "123.456.789-00", email: "jose@x.com" }, { id: "c2", nome: "Maria" }],
  unidades: [{ id: "u1", numero: "607081301889", endereco: "Rua das Flores", clientes: { nome: "José Antônio" } }],
  faturas: [{ id: "f1", referencia: "NOV/2026", vencimento: "2026-12-10", valor_total_unificado: 250.5, clientes: [{ nome: "Maria" }] }],
};
const rotas = (busca: string, gerador = true) => buscarRegistros(busca, fontes, gerador).map(item => item.rota);

test("encontra cliente sem acento e junto suas UCs", () => assert.deepEqual(rotas("jose antonio"), ["/clientes/c1", "/unidades/u1"]));
test("número da UC e CPF funcionam com ou sem pontuação", () => {
  assert.deepEqual(rotas("6.070.813.018-89"), ["/unidades/u1"]);
  assert.deepEqual(rotas("12345678900"), ["/clientes/c1"]);
});
test("encontra fatura por competência e por cliente", () => {
  assert.deepEqual(rotas("nov/2026"), ["/faturas/f1"]);
  assert.deepEqual(rotas("maria"), ["/clientes/c2", "/faturas/f1"]);
});
test("uma letra não traz a carteira inteira", () => assert.deepEqual(rotas("m"), []));
test("no consumidor a UC leva à troca de unidade", () => assert.deepEqual(rotas("flores", false), ["/selecionar-unidade"]));
test("número curto não casa com trecho de outro número", () => assert.equal(textoCombina("12", ["a-1-2"]), false));
