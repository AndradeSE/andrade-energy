import { asaasRequest } from "./asaas.client";
import { supabase } from "../../config/supabase";

const open = ["PENDING","IN_BANK_PROCESSING","BLOCKED"];
const final = ["DONE","FAILED","CANCELLED"];
type Row = {id:string;asaas_transfer_id:string;valor:number|string;status:string};
type Transfer = {id:string;status:string;value:number};

export async function consultarEstado(row:Row) {
  if (!open.includes(row.status) || !/^[a-zA-Z0-9_-]+$/.test(row.asaas_transfer_id)) return;
  const remote = await asaasRequest<Transfer>("/transfers/"+row.asaas_transfer_id,
    {method:"GET",signal:AbortSignal.timeout(5000)});
  if (remote.id!==row.asaas_transfer_id || !(Number(row.valor)>0) ||
      Number(remote.value)!==Number(row.valor)) throw Error("Transferência divergente.");
  if (![...open,...final].includes(remote.status)) throw Error("Estado desconhecido.");
  return remote.status;
}

export async function conciliarTransferencias(carteira?:string) {
  if (!process.env.ASAAS_API_KEY) return;
  let query=supabase.from("asaas_transferencias").select("id,asaas_transfer_id,valor,status")
    .in("modalidade",["MANUAL","AUTOMATICA"]).in("status",open)
    .lt("atualizado_em",new Date(Date.now()-10*60000).toISOString())
    .order("atualizado_em").limit(carteira?4:24);
  if(carteira) query=query.eq("gerador_carteira_id",carteira);
  const {data,error}=await query;
  if(error) throw error;
  const rows:Row[]=data??[];
  async function worker(){
    for(let row=rows.shift();row;row=rows.shift()){
      try{
        const status=await consultarEstado(row);
        if(!status) continue;
        const saved=await supabase.from("asaas_transferencias")
          .update({status,atualizado_em:new Date().toISOString(),...(status==="FAILED"?{erro_codigo:"TRANSFER_FAILED"}:{})})
          .eq("id",row.id).eq("asaas_transfer_id",row.asaas_transfer_id).eq("status",row.status);
        if(saved.error) throw saved.error;
      }catch{ console.warn("Asaas: transferência sem confirmação. Nova consulta no próximo ciclo."); }
    }
  }
  await Promise.all(Array.from({length:4},worker));
}
