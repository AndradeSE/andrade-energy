import {useEffect,useState} from "react";
import {apiFetch} from "./apiClient";
import {invoiceGroup,invoicePeriod} from "./invoiceStatus";
import {hojeBrasilia} from "./readingWindow";
import {series} from "./consumerPolicy";
import {brMoney,brMonth} from "./portfolio";
export default function UnitSummary({number,token,api}:{number:string;token:string;api:string}){
 const [message,set]=useState("Consultando contas…");
 useEffect(()=>{
  if(!number)return;
  const c=new AbortController();
  apiFetch(api+"/faturas?uc="+encodeURIComponent(number),{headers:{Authorization:"Bearer "+token},signal:c.signal}).then(async r=>{
   if(!r.ok)throw Error();
   const payload=await r.json(),data=payload?.items??payload?.data??payload;
   if(!Array.isArray(data))throw Error();
   const month=hojeBrasilia().slice(0,7);
   const bills=data.filter(row=>invoicePeriod(row.referencia)&&invoicePeriod(row.referencia)<=month&&!/^(CADASTRO|EXCLUIDA|ANEXADA)$/i.test(row.status));
   const late=bills.filter(row=>invoiceGroup(row)==="Vencidas").length;
   const pending=bills.filter(row=>invoiceGroup(row)==="Pendentes").length;
   const recent=series(bills,month).filter(p=>p.saved!==null).pop();
   const state=late?late+" em atraso":pending?pending+" em aberto":bills.length?"Sem pendências de pagamento":"Sem faturas";
   if(!c.signal.aborted)set(state+(recent?" · Economia em "+brMonth(recent.period)+" de "+brMoney(Math.round(recent.saved!*100)):""));
  }).catch(()=>{if(!c.signal.aborted)set("Consulta financeira indisponível")});
  return ()=>c.abort();
 },[api,number,token]);
 return <span className="cx-unit-info">{message}</span>
}