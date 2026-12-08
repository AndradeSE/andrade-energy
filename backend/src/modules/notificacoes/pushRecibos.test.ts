import test from "node:test";
import assert from "node:assert/strict";
import { classificarRecibos } from "./pushRecibosRegra";

const agora = Date.parse("2026-12-08T12:00:00Z");
const pendente = (ticket_id: string, horas: number) => ({ ticket_id, token: `ExponentPushToken[${ticket_id}]`, enviado_em: new Date(agora - horas * 3600_000).toISOString() });

test("classifica recibos ok, erro e ainda pendentes", () => {
  const resultado = classificarRecibos(
    [pendente("a", 1), pendente("b", 1), pendente("c", 1)],
    { a: { status: "ok" }, b: { status: "error", details: { error: "InvalidCredentials" } } },
    agora,
  );
  assert.deepEqual(resultado.map(item => [item.ticket_id, item.status, item.erro]), [["a", "ok", null], ["b", "error", "InvalidCredentials"]]);
});

test("fecha como sem_recibo depois de 24 horas sem resposta", () => {
  const resultado = classificarRecibos([pendente("d", 25)], {}, agora);
  assert.deepEqual(resultado.map(item => item.status), ["sem_recibo"]);
});
