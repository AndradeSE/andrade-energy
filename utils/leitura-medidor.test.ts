import assert from "node:assert/strict";
import test from "node:test";
import { leituraSegueHistorico, tamanhoFotoMedidor } from "./leitura-medidor";

const item = (data_programada: string, leitura_kwh: number, estado = "ENVIADA") => ({ data_programada, leitura_kwh, estado });
const historico = [item("2026-11-10", 1200), item("2026-10-10", 1000), item("2026-09-10", 850)];
test("aceita leitura no ritmo do histórico", () => assert.equal(leituraSegueHistorico(1390, historico), true));
test("pede conferência para número menor, dígito a mais ou histórico curto", () => {
  assert.equal(leituraSegueHistorico(1190, historico), false);
  assert.equal(leituraSegueHistorico(13900, historico), false);
  assert.equal(leituraSegueHistorico(1390, historico.slice(0, 1)), false);
  assert.equal(leituraSegueHistorico(1390, undefined), false);
});
test("leitura recusada não serve de referência", () => assert.equal(leituraSegueHistorico(1390, [...historico, item("2026-11-20", 99999, "RECUSADA")]), true));
test("foto usa o maior tamanho até 1920", () => {
  assert.equal(tamanhoFotoMedidor(["4000x3000", "1920x1440", "1280x960", "640x480"]), "1920x1440");
  assert.equal(tamanhoFotoMedidor(["High", "Medium"]), undefined);
});
