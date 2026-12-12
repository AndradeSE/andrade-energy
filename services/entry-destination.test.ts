import assert from "node:assert/strict";
import test from "node:test";
import { consumerEntry, generatorEntry } from "./entry-destination";

const gerador = { comercial: false, podeEscolherArea: false };

test("gerador volta para a última usina usada", () => {
  const usinas = [{ id: "a", nome: "nova" }, { id: "b", nome: "B" }];
  assert.deepEqual(generatorEntry({ ...gerador, salva: { id: "a" } as any, usinas }), { rota: "/", usina: usinas[0] });
  assert.deepEqual(generatorEntry({ ...gerador, podeEscolherArea: true, salva: usinas[1], usinas }), { rota: "/", usina: usinas[1] });
});

test("usina salva que não existe mais não abre", () => {
  assert.equal(generatorEntry({ ...gerador, salva: { id: "x" }, usinas: [{ id: "a" }, { id: "b" }] }).rota, "/selecionar-unidade");
  assert.equal(generatorEntry({ ...gerador, salva: { id: "x" }, usinas: [] }).rota, "/selecionar-unidade");
});

test("com uma única usina não há escolha; com várias e sem histórico há", () => {
  assert.deepEqual(generatorEntry({ ...gerador, usinas: [{ id: "a" }] }), { rota: "/", usina: { id: "a" } });
  assert.equal(generatorEntry({ ...gerador, usinas: [{ id: "a" }, { id: "b" }] }).rota, "/selecionar-unidade");
  assert.equal(generatorEntry(gerador).rota, "/selecionar-unidade");
});

test("comercial e administrador sem histórico mantêm suas entradas", () => {
  assert.equal(generatorEntry({ comercial: true, podeEscolherArea: false, salva: { id: "a" } }).rota, "/admin/comercial");
  assert.equal(generatorEntry({ comercial: false, podeEscolherArea: true, usinas: [{ id: "a" }] }).rota, "/admin/escolher-area");
});

test("consumidor volta para a última UC com dados atualizados", () => {
  const unidades = [{ id: "a", liberado: true }, { id: "b", liberado: true }];
  assert.deepEqual(consumerEntry({ salva: { id: "b" }, unidades }), { rota: "/", unidade: unidades[1] });
  assert.equal(consumerEntry({ salva: { id: "x" }, unidades }).rota, "/selecionar-unidade");
  assert.equal(consumerEntry({ unidades }).rota, "/selecionar-unidade");
  assert.deepEqual(consumerEntry({ unidades: [unidades[0]] }), { rota: "/", unidade: unidades[0] });
});

test("contrato pendente ou lista indisponível não abrem direto", () => {
  assert.equal(consumerEntry({ salva: { id: "a" }, unidades: [{ id: "a", liberado: false }] }).rota, "/selecionar-unidade");
  assert.equal(consumerEntry({ salva: { id: "a" } }).rota, "/selecionar-unidade");
});
