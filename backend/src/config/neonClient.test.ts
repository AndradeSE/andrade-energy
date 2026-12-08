import test from "node:test";
import assert from "node:assert/strict";
import { criarClienteNeon } from "./neonClient";

test("erro de conexão do Neon não vira evento sem tratamento", () => {
  const client = criarClienteNeon({});
  assert.equal(client.listenerCount("error"), 1);
  assert.doesNotThrow(() => client.emit("error", Object.assign(new Error("terminating connection"), { code: "57P01" })));
});
