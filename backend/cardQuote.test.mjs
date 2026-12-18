import test from "node:test";
import assert from "node:assert/strict";
import { quote } from "./src/modules/faturas/cardQuote.ts";
test("repasse em centavos preserva líquido de 1 a 12 parcelas", async () => {
  for (let count = 1; count <= 12; count++) {
    const net = async (total, n) =>
      total - 49 - Math.round((total * (2 + n / 10)) / 100);
    const q = await quote(15001, count, net);
    assert.equal(q.base + q.fee, q.total);
    assert.equal(await net(q.total, count), 15001);
  }
});
test("recusa parcelas e resposta inválidas", async () => {
  for (const n of [0, 1.5, 13])
    await assert.rejects(quote(1000, n, async (x) => x));
  await assert.rejects(quote(1000, 1, async () => NaN));
});
