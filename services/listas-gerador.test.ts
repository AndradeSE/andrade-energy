import assert from "node:assert/strict";
import test from "node:test";
import { contarClientesAtivos } from "./clientes-ativos";
import { ordenarFaturasRecentes } from "./ordem-faturas";

test("faturas ficam da competência mais nova para a mais antiga", () => {
  const ordem = ordenarFaturasRecentes([
    { referencia: "11/2026", vencimento: "2026-12-05" }, { referencia: "DEZ/2026", vencimento: "2026-12-20" },
    { referencia: "01/2026" }, { referencia: "11/2026", vencimento: "2026-12-10" }, { referencia: "12/2025" }, { referencia: "" },
  ]).map(f => `${f.referencia}|${f.vencimento ?? ""}`);
  assert.deepEqual(ordem, ["DEZ/2026|2026-12-20", "11/2026|2026-12-10", "11/2026|2026-12-05", "01/2026|", "12/2025|", "|"]);
});
test("cliente inativo ou recusado não conta como ativo", () => {
  assert.equal(contarClientesAtivos([{ status: "ATIVO" }, { cadastro_status: "INATIVO" }, { status: "REJEITADO" }, {}]), 2);
  assert.equal(contarClientesAtivos(undefined), 0);
});
