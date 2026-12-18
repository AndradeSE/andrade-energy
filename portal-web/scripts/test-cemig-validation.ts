import { test } from "node:test";
import assert from "node:assert/strict";
import { verifiedPix, verifiedBar } from "../src/cemigValidation.ts";

// Dados sintéticos, sem chave de pagamento válida.
const pix = "00020126290014br.gov.bcb.pix0107INVALID5204000053039865406358.725802BR5910TESTE FAKE6005TESTE6304ADCD";
const bar = "83680000003587200000000000000000000000000000";

test("Pix exige integridade e valor compatível quando declarado", () => {
  assert.ok(verifiedPix(pix, 35872));
  assert.ok(!verifiedPix(pix, 35873));
  assert.ok(!verifiedPix(pix.replace("INVALID", "CHANGED"), 35872));
  assert.ok(!verifiedPix("https://example.org", 35872));
});

test("Arrecadação de energia exige valor, tamanho e dígito corretos", () => {
  assert.ok(verifiedBar(bar, 35872));
  assert.ok(!verifiedBar(bar, 35873));
  assert.ok(!verifiedBar(bar.slice(1), 35872));
  assert.ok(!verifiedBar(bar.slice(0, -1) + "1", 35872));
});
