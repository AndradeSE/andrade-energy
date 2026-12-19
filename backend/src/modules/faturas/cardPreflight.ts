import { asaasRequest, AsaasHttpError } from "../asaas/asaas.client";
import { testCardInvoice } from "./cardSandbox";
import { pendingFirst } from "./embeddedCard";
import { supabase } from "../../config/supabase";

import { cents } from "./pixFee";

import {checkSettlement, estimateReplacement, simulateAdvance} from "./cardSettlement";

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
    const simulation = await simulateAdvance(payment,count===1 ? undefined : group.data[0].installment);
    stage = "reconciliation";
    const state=checkSettlement(group.data,simulation,offer.base);
    if (state!=="requote") return console.info("card-preflight",state);
    stage = "replacement-estimate";
    const candidate=await estimateReplacement(offer.base,count,simulation);
    console.info("card-preflight estimate-only", candidate.total, candidate.cardFee, candidate.advanceFee);
  } catch(e) {
    console.info("card-preflight",stage,e instanceof AsaasHttpError ? e.status : "unavailable");
  }
}
