import {brMonth} from "./portfolio";
export function statusText(raw:unknown){
 const text=String(raw??"").trim();
 if(!text)return "Sem situação";
 const names:Record<string,string>={PENDENTE_CONTRATO:"Contrato pendente",PENDENTE_ASSINATURA:"Aguardando assinatura",PENDENTE_APROVACAO:"Aguardando aprovação",INATIVA:"Inativa",EM_ANALISE:"Em análise"};
 return names[text]??(text===text.toUpperCase()?text[0]+text.slice(1).toLowerCase().replaceAll("_"," "):text);
}
export function StatusOverview({groups,selected,choose}:{groups:string[];selected:string;choose:(s:string)=>void}){
 if(!groups.length)return null;
 const counts=new Map<string,number>();
 for(const key of groups)if(key)counts.set(key,(counts.get(key)??0)+1);
 return <div className="wf-strip" aria-label="Registros por situação">{[["",groups.length] as const,...counts].map(([key,n])=><button key={key} aria-pressed={selected===key} onClick={()=>choose(selected===key?"":key)}><span>{key?statusText(key):"Total da usina"}</span><strong>{n}</strong></button>)}</div>
}
export function InvoiceDates({rows,value,change}:{rows:Record<string,unknown>[];value:string;change:(s:string)=>void}){
 const dates=[...new Set(rows.map(r=>String(r.vencimento??"").slice(0,7)).filter(s=>/^\d{4}-\d{2}$/.test(s)))].sort().reverse();
 return <select aria-label="Mês de vencimento" value={value} onChange={e=>change(e.target.value)}><option value="">Todos os vencimentos</option>{dates.map(d=><option key={d} value={d}>Vence em {brMonth(d)}</option>)}</select>
}