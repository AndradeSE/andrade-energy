import {asaasRequest,AsaasHttpError} from "../asaas/asaas.client";
import {supabase} from "../../config/supabase";
import {testCardInvoice} from "./cardSandbox";
import {pendingFirst} from "./embeddedCard";
import {checkSettlement,simulateAdvance} from "./cardSettlement";
import {cents} from "./pixFee";

export async function replaceOnce() {
  const id=process.env.ASAAS_TEST_INVOICE;
  if (Date.now() >= Date.parse("2026-12-19T12:10:00Z") || !id || !testCardInvoice(id) || id!=="7d9fd7a6-d810-42f6-a77e-fc7dd051a63c" ||
      process.env.RENDER_SERVICE_ID!=="srv-dcd78a4s728c73a1h670" ||
      new URL(process.env.SUPABASE_URL!).hostname!=="qqhcjieymypowunkixmk.supabase.co") return;
  const ref="sandbox-card-"+id+":3", customer=process.env.ASAAS_TEST_CUSTOMER!;
  const query="/payments?limit=100&externalReference="+encodeURIComponent(ref);
  let stage="lookup";
  const call=(path:string,init:RequestInit={})=>asaasRequest<any>(path,{...init,signal:AbortSignal.timeout(15000)});
  const assertGroup=(g:any,total:number)=>{
    if(g.hasMore!==false || g.totalCount!==3 || !pendingFirst(g.data,{total,count:3,base:18745},customer,ref))
      throw Error("group");
    const key=g.data[0].installment;
    if(!/^[a-zA-Z0-9_-]{8,80}$/.test(key)) throw Error("id");
    return key;
  };
  try {
    const {data:f}=await supabase.from("faturas").select("*").eq("id",id).single().throwOnError();
    if(!f || f.vencimento!=="2026-12-20" || !["ABERTA","PENDENTE"].includes(f.status) ||
       f.pago_em || f.data_pagamento || f.codigo_pix || f.linha_digitavel || f.pdf_boleto_url ||
       cents(Number(f.valor_total_unificado??f.valor_total))!==18745) throw Error("invoice");
    stage="original";
    const old=await call(query);
    const key=assertGroup(old,20207);
    stage="verify";
    const exact=await call("/installments/"+key+"/payments");
    if(assertGroup(exact,20207)!==key || !exact.data.every((p:any)=>old.data.some((x:any)=>x.id===p.id))) throw Error("group");
    const previous=await simulateAdvance(old.data[0].id,key);
    if(cents(previous.netValue)!==18744 || cents(previous.fee)!==710 || checkSettlement(old.data,previous,18745)!=="requote") return;
    stage="lock";
    const {data:lock}=await supabase.from("asaas_cobrancas").update({status:"REPLACING_TEST"})
      .eq("empresa_id",f.empresa_id).eq("fatura_id",id).eq("asaas_customer_id",customer)
      .eq("asaas_payment_id",ref).eq("status","PENDING").eq("valor",202.07).eq("valor_liquido",187.45)
      .select("id").maybeSingle().throwOnError();
    if(!lock) return;
    stage="remove";
    const deleted=await call("/installments/"+key,{method:"DELETE"});
    if(deleted.deleted!==true || deleted.id!==key) throw Error("remove");
    stage="empty";
    const remaining=await call(query);
    if(remaining.totalCount!==0 || remaining.data?.length!==0) throw Error("not empty");
    stage="create";
    await call("/payments",{method:"POST",body:JSON.stringify({customer,billingType:"CREDIT_CARD",
      externalReference:ref,dueDate:f.vencimento,totalValue:202.08,installmentCount:3,description:"TESTE sem valor financeiro"})});
    stage="validate";
    const group=await call(query);
    const next=assertGroup(group,20208);
    if(next===key) throw Error("unchanged");
    stage="save";
    await supabase.from("asaas_cobrancas").update({valor:202.08,status:"PENDING",atualizado_em:new Date().toISOString()})
      .eq("id",lock.id).eq("status","REPLACING_TEST").eq("valor",202.07).select("id").single().throwOnError();
    stage="simulate";
    const sim=await simulateAdvance(group.data[0].id,next);
    console.info("card-replacement verified",checkSettlement(group.data,sim,18745),cents(sim.value),cents(sim.fee),cents(sim.netValue));
  } catch(e) {console.info("card-replacement stopped",stage,e instanceof AsaasHttpError?e.status:"validation");}
}
