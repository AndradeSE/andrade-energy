import test from "node:test";
import assert from "node:assert/strict";
import {quotedPixFee,settledPixFee} from "./src/modules/faturas/pixFee.ts";
const account=(pix={},monthlyTransfersWithoutFee=30)=>({transfer:{monthlyTransfersWithoutFee,
  pix:{feeValue:1.45, consideredInMonthlyTransfersWithoutFee:true,...pix}}});
test("franquia compartilhada não garante gratuidade",()=>{
  assert.equal(quotedPixFee(account()),null);
  assert.equal(quotedPixFee(account({},0)),145);
  assert.equal(quotedPixFee(account({feeValue:0})),0);
  assert.equal(quotedPixFee({}),null);
  assert.equal(quotedPixFee(account({consideredInMonthlyTransfersWithoutFee:false})),145);
});
test("promoção ativa ou sem validade mantém tarifa incerta",()=>{
  const now=Date.parse("2026-12-19T12:00:00Z");
  for(const expirationDate of [null,"2026-12-20T12:00:00Z"])
    assert.equal(quotedPixFee(account({discountValue:0.5,expirationDate},0),now),null);
  assert.equal(quotedPixFee(account({discountValue:0.5,expirationDate:"2026-12-01T12:00:00Z"},0),now),145);
});
test("somente Pix conciliado autoriza considerar a tarifa efetiva",()=>{
  const row={id:"intent",asaas_transfer_id:"provider",valor:100};
  const t={id:"provider",externalReference:"intent",value:100,status:"DONE",operationType:"PIX",transferFee:0};
  for(const transferFee of [0,0.5,1.45])
    assert.equal(settledPixFee(row,{...t,transferFee}),Math.round(transferFee*100));
  for(const patch of [{status:"PENDING"},{status:"FAILED"},{externalReference:"other"},{value:101},{id:"other"},{operationType:"TED"},{transferFee:null}])
    assert.equal(settledPixFee(row,{...t,...patch}),null);
  for(const transferFee of [-1,0.005,NaN,"0"])
    assert.throws(()=>settledPixFee(row,{...t,transferFee}));
});
