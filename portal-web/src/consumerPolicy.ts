import {invoiceGroup,invoicePeriod} from "./invoiceStatus.ts";
type Row=Record<string,any>;
export const originalOnly=(r:Row)=>r.somente_conta_cemig===true;
export const direct=(r:Row)=>originalOnly(r)||r.cobranca_status==="CEMIG";
export function eligibleOutage(u?:Row){
 const plant=Array.isArray(u?.usinas)?u?.usinas[0]:u?.usinas;
 return !!u?.id&&u.status==="ATIVA"&&u.tipo!=="GERADORA"&&/cemig/i.test(String(u.distribuidora))&&plant?.titularidade_ucs_recebedoras==="GERADOR";
}
export function category(r:Row){
 const s=[r.titulo,r.detalhe].join(" ");
 return /leitura|medidor/i.test(s)?"Leituras":/contrato|assinatura/i.test(s)?"Contratos":/pagamento|fatura|cobrança|vencimento/i.test(s)?"Pagamentos":"Avisos";
}
const valid=(x:unknown)=>x!=null&&String(x).trim()!==""&&Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null;
export function series(rows:Row[],month:string){
 const map=new Map<string,Row>();
 for(const row of rows){
  const period=invoicePeriod(row.referencia);
  if(!period||period>month||invoiceGroup(row)==="Outras"||/^(CADASTRO|EXCLUIDA|ANEXADA)$/i.test(row.status))continue;
  const previous=map.get(period);
  if(!previous||String(row.criado_em??"")>String(previous.criado_em??""))map.set(period,row);
 }
 return [...map].sort(([a],[b])=>a.localeCompare(b)).map(([period,r])=>{
  const before=valid(r.valor_referencia_sem_andrade),total=valid(r.valor_total_unificado??r.valor_total);
  const saved=before!==null&&total!==null?Math.round(before*100)-Math.round(total*100):null;
  return {period,before,total,saved:saved===null?null:saved/100,used:valid(r.consumo_kwh??r.consumo),energy:valid(r.energia_compensada),paid:invoiceGroup(r)==="Pagas",direct:direct(r)};
 })
}
export type Point=ReturnType<typeof series>[number];
export function range(points:Point[],month:string,n:number){
 const index=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5));
 return points.filter(p=>index(month)-index(p.period)>=0&&index(month)-index(p.period)<n)
}