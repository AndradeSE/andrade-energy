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

import { quoteForSettlement, settlementPlan } from "./src/modules/faturas/cardQuote.ts";
test("cliente paga somente cartão e antecipação de 1 a 12 vezes",async()=>{
  for(let n=1;n<=12;n++){
    const result=await quoteForSettlement(18745,n,async total=>({
      cardNet:total-49-Math.round(total*0.03),
      advanceFee:Math.round(total*n*0.01)
    }));
    assert.equal(result.total-result.cardFee-result.advanceFee,18745);
    for (const transferFee of [0, 99, 200, null]) {
      const other=await quoteForSettlement(18745,n,async total=>({
        cardNet:total-49-Math.round(total*0.03),
        advanceFee:Math.round(total*n*0.01),transferFee
      }));
      assert.deepEqual(other,result);
    }
    assert.equal(result.fee,result.cardFee+result.advanceFee);
  }
  await assert.rejects(quoteForSettlement(18745,3,async total=>({cardNet:total,advanceFee:undefined})));
});
test("compra confirmada permanece válida na recusa da antecipação",()=>{
  assert.deepEqual(settlementPlan("confirmed","denied"),{mode:"reconcile-installments",notifyGenerator:true});
  assert.equal(settlementPlan("confirmed","approved").mode,"reconcile-full");
  assert.equal(settlementPlan("confirmed","pending").mode,"hold");
  assert.equal(settlementPlan("reversed","approved").mode,"hold");
});
