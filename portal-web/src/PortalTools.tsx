import {useEffect,useRef,useState,type ReactNode} from "react";
import {portfolio,brMoney} from "./portfolio";
import {hojeBrasilia} from "./readingWindow";

export function ToolIcon({name}:{name:"moon"|"sun"|"more"|"help"|"eye"|"hide"|"search"|"grid"|"list"}) {
 const paths={
  moon:"M20 15a9 9 0 0 1-11-11A9 9 0 1 0 20 15Z",
  sun:"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  more:"M4 6h16M4 12h16M4 18h16",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01",
  eye:"M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hide:"M3 3l18 18M8 6Q15 3 22 12l-3 4M5 8l-3 4q6 9 14 6",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  grid:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list:"M3 5h18M3 12h18M3 19h18"
 };
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}

export function PortalDialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[]);
 return <dialog ref={ref} aria-label={title} className="nova-dialog" onCancel={close} onClick={e=>{if(e.target===ref.current) close()}}>
 <div><header><h2>{title}</h2><button aria-label="Fechar" onClick={close}>×</button></header>{children}</div></dialog>
}

export function InvoiceBreakdown({rows,select,selected}:{rows:Record<string,unknown>[];select:(v:"Todas"|"Pagas"|"Vencidas"|"Pendentes")=>void;selected:string}){
 const sums=portfolio(rows).filter(x=>x.period<=hojeBrasilia().slice(0,7));
 if(!sums.length)return null;
 const total=sums.reduce((n,r)=>n+r.total,0),paid=sums.reduce((n,r)=>n+r.paid,0),late=sums.reduce((n,r)=>n+r.late,0);
 return <section className="nova-amounts" aria-label="Totais até a competência atual">
 {([["Todas","Faturado",total],["Pagas","Pago",paid],["Pendentes","A vencer",total-paid-late],["Vencidas","Em atraso",late]] as const).map(([key,label,value])=>
 <button key={key} type="button" aria-pressed={selected===key} onClick={()=>select(key)}><span>{label}</span><strong>{brMoney(value)}</strong></button>)}
 <small>Até a competência atual, conforme a busca e os filtros de data. Selecione um valor para filtrar a lista.</small></section>
}

type Probe={status:number;ready?:boolean;commit?:string;executor?:string};
export function ServerCheck(){
 const [state,set]=useState<{netlify:Probe;render:Probe;environment:string;time:string}>();
 const [error,fail]=useState(false);
 const [tick,update]=useState(0);
 useEffect(()=>{
  const c=new AbortController();set(undefined);fail(false);
  fetch("/api/contingencia/sonda",{signal:c.signal,cache:"no-store"}).then(async r=>{
   if(!r.ok)throw Error(); const data=await r.json();
   if(!data?.netlify||!data?.render)throw Error();
   if(!c.signal.aborted)set({...data,time:new Date().toLocaleTimeString("pt-BR")});
  }).catch(()=>{if(!c.signal.aborted)fail(true)});
  return ()=>c.abort()
 },[tick]);
 return <section className="nova-health"><header><h2>Servidores de contingência</h2><button disabled={!state&&!error} onClick={()=>update(tick+1)}>Atualizar</button></header>
 {state?<><small>{state.environment} · Consulta às {state.time}</small>
 {([["Netlify",state.netlify],["Render reserva",state.render]] as const).map(([name,p])=><div key={name}><b>{name}</b><span>{p.status===200?p.ready?"Pronto":"Prontidão não confirmada":"Sem confirmação"}</span><code>{p.commit?.slice(0,8)||"—"}</code></div>)}
 <small>Versões informadas pelos serviços de reserva. A consulta não verifica o banco de dados.</small></>:<p role="status">{error?"Não foi possível consultar os servidores.":"Verificando disponibilidade…"}</p>}
 </section>
}
