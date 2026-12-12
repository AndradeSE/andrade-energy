import assert from "node:assert/strict";
import test from "node:test";
import { pendingInvoiceRoute } from "./pending-invoice-route";

const paga = { id: "nova", status: "PAGA", vencimento: "2099-01-10" };
const vencida = { id: "antiga", status: "ABERTA", vencimento: "2020-01-10" };
const aberta = { id: "aberta", status: "ABERTA", vencimento: "2099-01-10" };

test("abre a pendente mesmo quando a mais recente está paga", () => assert.equal(pendingInvoiceRoute([paga, vencida]), "/faturas/antiga"));
test("sem pendência abre a lista", () => { assert.equal(pendingInvoiceRoute([paga]), "/faturas"); assert.equal(pendingInvoiceRoute([]), "/faturas"); });
test("várias pendentes abrem a lista, filtrada quando dá", () => {
  assert.equal(pendingInvoiceRoute([paga, vencida, { ...vencida, id: "b" }]), "/faturas?solarFiltro=vencidas");
  assert.equal(pendingInvoiceRoute([aberta, { ...aberta, id: "b" }]), "/faturas?solarFiltro=abertas");
  assert.equal(pendingInvoiceRoute([aberta, vencida]), "/faturas");
});
