import { supabase } from "../../config/supabase";
import { asaasRequest } from "../asaas/asaas.client";
import { validateCardGroup } from "./cardGroup";

export function testCardInvoice(id: string) {
  return Boolean(id && id === process.env.ASAAS_TEST_INVOICE &&
    /^https:\/\/qqhcjieymypowunkixmk\.supabase\.co\/?$/.test(process.env.SUPABASE_URL ?? "") &&
    process.env.ASAAS_API_KEY?.startsWith("$aact_hmlg_") && process.env.ASAAS_TEST_CUSTOMER);
}

export async function reconcileTestCard(id: string) {
  if (!testCardInvoice(id)) return false;
  const {data: c} = await supabase.from("asaas_cobrancas").select("*")
    .eq("fatura_id", id).eq("asaas_customer_id", process.env.ASAAS_TEST_CUSTOMER)
    .maybeSingle().throwOnError();
  if (!c || !String(c.asaas_payment_id).startsWith("sandbox-card-")) return false;
  const reference = c.asaas_payment_id;
  const group = await asaasRequest<any>("/payments?limit=100&externalReference=" + encodeURIComponent(reference));
  const base=Math.round(Number(c.valor_liquido)*100);
  const total=Math.round(Number(c.valor)*100);
  if(!Array.isArray(group.data) || group.hasMore || group.totalCount!==group.data.length) return false;
  let expectedNet=base;
    const {data:event}=await supabase.from("asaas_eventos").select("payload")
      .eq("evento_id","quote:"+c.id).eq("tipo","SANDBOX_CARD_QUOTE").maybeSingle().throwOnError();
  if (event) {
    const q=event.payload;
    if(!q || q.reference!==reference || q.base!==base || q.total!==total ||
       !Number.isSafeInteger(q.advanceFee) || q.advanceFee<=0 || base+q.advanceFee>total ||
       !group.data.some((p:any)=>p.id===q.first && (p.installment??null)===q.installment)) return false;
    expectedNet=base+q.advanceFee;
  }
  if (!validateCardGroup(group.data, {
    reference, customer: c.asaas_customer_id, count: Number(reference.split(":")[1]),
    total, base: expectedNet,
  })) return false;
  const {data: invoice} = await supabase.from("faturas").select("*")
    .eq("empresa_id", c.empresa_id).eq("id", id).single().throwOnError();
  if (!invoice || Math.round(Number(invoice.valor_total_unificado ?? invoice.valor_total)*100) !== Math.round(c.valor_liquido*100)) return false;
  const {data: paid} = await supabase.from("faturas").update({status:"PAGO"})
    .eq("id", id).eq("empresa_id", c.empresa_id).eq("status", invoice.status)
    .in("status",["ABERTA","PENDENTE","VENCIDA","PAGO"]).select("id").maybeSingle().throwOnError();
  if (!paid) return false;
  await supabase.from("asaas_cobrancas").update({status:"CONFIRMED",atualizado_em:new Date().toISOString()})
    .eq("id", c.id).eq("asaas_payment_id", reference).throwOnError();
  return true;
}
