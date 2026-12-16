import { invoiceGroup, invoicePeriod } from "./invoiceStatus.ts";
type Row = Record<string,unknown>;
export function portfolio(rows:Row[]){
  const periods=new Map<string,{period:string,total:number,paid:number,late:number,count:number}>();
  for(const row of rows){
    const period=invoicePeriod(row.referencia ?? row.competencia);
    const group=invoiceGroup(row);
    const raw=row.valor_total_unificado ?? row.valor_total ?? row.valor;
    if(!period || raw==null || !Number.isFinite(Number(raw)) || group==="Outras" || /^(ANEXADA|CADASTRO|EXCLUIDA)$/i.test(String(row.status))) continue;
    const value=Math.round(Number(raw)*100);
    const r=periods.get(period) ?? {period,total:0,paid:0,late:0,count:0};
    r.total+=value; r.count++;
    if(group==="Pagas") r.paid+=value;
    if(group==="Vencidas") r.late+=value;
    periods.set(period,r);
  }
  return [...periods.values()].sort((a,b)=>a.period.localeCompare(b.period));
}
export const brMonth=(p:string)=>p.split("-").reverse().join("/");
export const brMoney=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});

