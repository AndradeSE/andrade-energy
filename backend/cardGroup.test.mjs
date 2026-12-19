import test from "node:test";
import assert from "node:assert/strict";
import {validateCardGroup} from "./src/modules/faturas/cardGroup.ts";
const expected={customer:"cus_test",reference:"sandbox-card-id:2",count:2,total:10400,base:10000};
const rows=[1,2].map(n=>({id:"pay_"+n,externalReference:expected.reference,customer:expected.customer,billingType:"CREDIT_CARD",value:52,netValue:50,installment:"plan",installmentNumber:n,status:n===1?"CONFIRMED":"RECEIVED"}));
test("parcelas confirmadas em qualquer ordem",()=>assert.ok(validateCardGroup([...rows].reverse(),expected)));
test("à vista",()=>assert.ok(validateCardGroup([{...rows[0],installment:null}],{...expected,count:1,total:5200,base:5000})));
test("grupo incompleto ou repetido",()=>{
 for(const group of [[],[rows[0]],rows.concat(rows),[rows[0],rows[0]]])assert.equal(validateCardGroup(group,expected),false);
});
for(const patch of [{installmentNumber:1},{installment:"other"},{deleted:true},{id:"pay_1"},{customer:"other"},{externalReference:"other"},{netValue:49.99},{value:52.01},{billingType:"PIX"},{status:"PENDING"},{status:"REFUNDED"},{status:"CHARGEBACK_REQUESTED"}]){
 test("rejeita "+JSON.stringify(patch),()=>assert.equal(validateCardGroup([rows[0],{...rows[1],...patch}],expected),false));
}
