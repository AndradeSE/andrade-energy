import { asaasRequest } from "../asaas/asaas.client";
import { quoteForSettlement } from "./cardQuote";
import { cents } from "./pixFee";

// Compare o líquido antes do repasse, como nas demais formas de pagamento.
export function checkSettlement(rows: any[], simulation: any, base: number) {
  const gross = rows.reduce((s,p)=>s+cents(p.value),0);
  const net = rows.reduce((s,p)=>s+cents(p.netValue),0);
  const advance = cents(simulation.fee);
  if (!rows.length || net > gross || gross !== cents(simulation.totalValue) ||
      net !== cents(simulation.value) || net-advance !== cents(simulation.netValue))
    return "inconsistent";
  if (simulation.isDocumentationRequired !== false) return "documentation";
  return net-advance === base ? "matched" : "requote";
}


export async function simulateAdvance(payment: string, installment?: string) {
  return asaasRequest<any>("/anticipations/simulate", {
    method:"POST", signal:AbortSignal.timeout(10000),
    body:JSON.stringify(installment ? {installment} : {payment}),
  });
}

// Projeção para o mesmo plano. A proporção observada nunca autoriza pagamento.
export async function estimateReplacement(base:number, count:number, old:any) {
  const previousNet = cents(old.value);
  const previousFee = cents(old.fee);
  if (!previousNet || previousFee >= previousNet || old.isDocumentationRequired !== false)
    throw Error("invalid advance simulation");
  return quoteForSettlement(base,count,async total=>{
    const sale = await asaasRequest<any>("/payments/simulate", {
      method:"POST", signal:AbortSignal.timeout(10000),
      body:JSON.stringify({value:total/100, installmentCount:count, billingTypes:["CREDIT_CARD"]}),
    });
    const cardNet = cents(sale.creditCard?.netValue);
    if (!Number.isSafeInteger(cardNet*previousFee)) throw Error("invalid amount");
    return {cardNet,advanceFee:Math.round(cardNet*previousFee/previousNet)};
  });
}
