import { asaasRequest, AsaasHttpError } from "../asaas/asaas.client";
import { testCardInvoice } from "./cardSandbox";
import { pendingFirst } from "./embeddedCard";
import { supabase } from "../../config/supabase";

function cents(n: unknown) {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 ||
      !Number.isSafeInteger(Math.round(n*100)) || Math.abs(n*100-Math.round(n*100)) > 1e-6)
    throw Error("invalid money");
  return Math.round(n*100);
}

// A tarifa nominal não basta quando há franquia ou desconto.
export function checkSettlement(rows: any[], simulation: any, fees: any, base: number) {
  const pix = fees?.transfer?.pix;
  const gross = rows.reduce((s,p)=>s+cents(p.value),0);
  const net = rows.reduce((s,p)=>s+cents(p.netValue),0);
  const advance = cents(simulation.fee);
  if (!rows.length || net > gross || gross !== cents(simulation.totalValue) ||
      net !== cents(simulation.value) || net-advance !== cents(simulation.netValue))
    return "inconsistent";
  if (simulation.isDocumentationRequired !== false) return "documentation";
  if (pix?.consideredInMonthlyTransfersWithoutFee !== false || pix.discountValue != null)
    return "variable-transfer";
  return net-advance-cents(pix.feeValue) === base ? "matched" : "requote";
}

// Consulta apenas uma reserva de homologação. Nunca solicita antecipação nem pagamento.
export async function sandboxPreflight() {
  const id = process.env.ASAAS_TEST_INVOICE;
  if (!id || !testCardInvoice(id)) return;
  let stage = "reservation";
  const request = <T>(path:string, options:RequestInit={}) =>
    asaasRequest<T>(path,{...options,signal:AbortSignal.timeout(10000)});
  try {
    const customer = process.env.ASAAS_TEST_CUSTOMER!;
    const {data:c} = await supabase.from("asaas_cobrancas").select("asaas_payment_id,valor,valor_liquido")
      .eq("fatura_id",id).eq("asaas_customer_id",customer).eq("status","PENDING").maybeSingle().throwOnError();
    if (!c) return console.info("card-preflight no-reservation");
    const ref = c.asaas_payment_id;
    const count = Number(ref.split(":")[1]);
    if (!Number.isInteger(count) || count<1 || count>12 || ref !== "sandbox-card-"+id+":"+count) return;
    const offer = {count,total:cents(Number(c.valor)),base:cents(Number(c.valor_liquido))};
    stage = "payments";
    const group = await request<any>("/payments?limit=100&externalReference="+encodeURIComponent(ref));
    const payment = pendingFirst(group.data,offer,customer,ref);
    if (!payment || group.hasMore || group.totalCount !== count) return console.info("card-preflight mismatch");
    stage = "advance-simulation";
    const simulation = await request<any>("/anticipations/simulate",{method:"POST",
      body:JSON.stringify(count===1 ? {payment} : {installment:group.data[0].installment})});
    stage = "account-fees";
    const fees = await request<any>("/myAccount/fees");
    stage = "reconciliation";
    console.info("card-preflight",checkSettlement(group.data,simulation,fees,offer.base));
  } catch(e) {
    console.info("card-preflight",stage,e instanceof AsaasHttpError ? e.status : "unavailable");
  }
}
