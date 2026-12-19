import {supabase} from "../../config/supabase";
import {pagamentoDiretoCemig} from "./pagamentoCemig.policy";
import {asaasRequest} from "../asaas/asaas.client";

export function eligibleForChoice(invoice:any) {
  return invoice?.dados_extraidos?.escolha_pagamento_v1 === true &&
    !pagamentoDiretoCemig(invoice) && !invoice.somente_conta_cemig &&
    ["ABERTA","PENDENTE"].includes(invoice.status) &&
    !invoice.pago_em && !invoice.data_pagamento &&
    !invoice.codigo_pix && !invoice.codigo_barras && !invoice.linha_digitavel &&
    !invoice.pdf_boleto_url && !invoice.asaas_payment_id &&
    Number.isFinite(Number(invoice.valor_total_unificado ?? invoice.valor_total)) &&
    Number(invoice.valor_total_unificado ?? invoice.valor_total)>0 &&
    ![invoice.cobrancas].flat().some(c=>c && (c.pago_em ||
      /PAG[AO]|RECEBID|CONFIRMED|RECEIVED|PAID/i.test(c.status)));
}

export type Method = "PIX_BOLETO"|"CARTAO";
export async function chosenMethod(id:string):Promise<Method|undefined>{
  const {data}=await supabase.from("asaas_eventos").select("payload,tipo")
    .eq("evento_id","method:"+id).maybeSingle().throwOnError();
  if(!data) return;
  if(data.tipo!=="INVOICE_METHOD" || !["PIX_BOLETO","CARTAO"].includes(data.payload?.method))
    throw Error("Escolha de pagamento inconsistente.");
  return data.payload.method;
}

// A restrição única do evento serializa a escolha entre as réplicas.
// Não libere a reserva em timeout do provedor.
export async function chooseOnce(invoice:any,method:Method) {
  if(!["PIX_BOLETO","CARTAO"].includes(method) || !eligibleForChoice(invoice) || !invoice.id || !invoice.empresa_id) return false;
  const {data:local}=await supabase.from("asaas_cobrancas").select("id")
    .eq("fatura_id",invoice.id).maybeSingle().throwOnError();
  if(local) return false;
  const list=await asaasRequest<any>("/payments?externalReference="+encodeURIComponent(invoice.id),
    {signal:AbortSignal.timeout(10000)});
  if(list.totalCount!==0 || list.hasMore!==false || !Array.isArray(list.data) || list.data.length!==0) return false;
  const {error}=await supabase.from("asaas_eventos").insert({
    evento_id:"method:"+invoice.id,tipo:"INVOICE_METHOD",
    payload:{method,empresa:invoice.empresa_id}
  });
  if(error?.code==="23505") return false;
  if(error) throw error;
  return true;
}
