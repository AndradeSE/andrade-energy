import {useState,useEffect,useRef} from "react";
import { askConfirm } from "./uiDialogs";
import {apiFetch} from "./apiClient";
import WebDialog from "./WebDialog";
import {eligibleOutage} from "./consumerPolicy";
type Row=Record<string,any>;
const options={ARVORE_CAIDA:"Árvore caída",TRANSFORMADOR_CHAVE_ABERTA:"Transformador com chave aberta",NAO_SEI_INFORMAR:"Não sei informar"};
export default function OutageRequest({unit,token,api}:{unit:Row;token:string;api:string}){
 const [list,set]=useState<Row[]>([]),[enabled,enable]=useState(false),[open,show]=useState(false);
 const [error,fail]=useState(""),[busy,lock]=useState(false),[result,report]=useState(""),[tick,reload]=useState(0);
 const [phone,tel]=useState(""),[text,describe]=useState(""),[checks,choose]=useState<string[]>([]);
 const guard=useRef(false);
 const url=api+"/clientes/minhas-unidades/"+encodeURIComponent(unit.id)+"/falta-energia";
 const eligible=eligibleOutage(unit);
 useEffect(()=>{
  if(!eligible)return;
  const c=new AbortController();
  fail("");enable(false);
  void apiFetch(url,{headers:{Authorization:"Bearer "+token},signal:c.signal}).then(async r=>{
   if(!r.ok)throw Error();
   const data=await r.json();
   if(!c.signal.aborted){set(data.chamados??[]);enable(data.habilitado===true)}
  }).catch(()=>{if(!c.signal.aborted)fail("Não foi possível consultar os chamados.")});
  return ()=>c.abort();
 },[eligible,url,token,tick]);
 if(!eligible)return null;
 async function submit(){
  if(guard.current||!enabled||!checks.length||!text.trim()||!await askConfirm("Registrar um chamado real de falta de energia para a UC "+unit.numero+"?"))return;
  guard.current=true;lock(true);report("");
  try{
   const res=await apiFetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({telefone:phone,descricao:text.trim(),situacoes:checks})});
   if(!res.ok){report(res.status===409?"Já existe um chamado em aberto.":"Não foi possível confirmar o registro. Confira o histórico antes de tentar novamente.");return}
   report("Solicitação registrada. O protocolo aparecerá após confirmação da Cemig.");choose([]);describe("");tel("");show(false);
  }catch{report("Registro não confirmado. Atualize o histórico antes de tentar novamente.")}
  finally{lock(false);guard.current=false;reload(x=>x+1)}
 }
 return <section className="cx-panel"><div className="cx-line"><div><small>ATENDIMENTO · UC {unit.numero}</small><h2>Está sem luz?</h2></div>{enabled&&<button onClick={()=>{report("");show(true)}}>Acione a Cemig por aqui</button>}<button onClick={()=>reload(tick+1)}>Atualizar chamados</button></div>
 {!enabled&&<p>{error||"Registro de chamados indisponível no momento."}</p>}
 {!open&&result&&<p role="status">{result}</p>}
 <details><summary>Histórico de chamados ({list.length})</summary>{list.map(r=><p key={r.id}>{new Date(r.criado_em).toLocaleString("pt-BR")} · {String(r.estado).replaceAll("_"," ")} · {r.protocolo?"Protocolo "+r.protocolo:"Sem protocolo confirmado"}</p>)}</details>
 {open&&<WebDialog title={"Falta de energia · UC "+unit.numero} onClose={()=>!busy&&show(false)}><form className="cx-form" onSubmit={e=>{e.preventDefault();void submit()}}>
 <label>Celular com DDD<input type="tel" required placeholder="35999999999" pattern="[1-9][0-9]9[0-9]{8}" value={phone} onChange={e=>tel(e.target.value.replace(/\D/g,"").slice(0,11))}/></label>
 <label>Descrição<textarea required maxLength={1000} value={text} onChange={e=>describe(e.target.value)}/></label>
 <fieldset><legend>O que aconteceu?</legend>{Object.entries(options).map(([k,v])=><label key={k}><input type="checkbox" checked={checks.includes(k)} onChange={e=>choose(!e.target.checked?checks.filter(x=>x!==k):k==="NAO_SEI_INFORMAR"?[k]:[...checks.filter(x=>x!=="NAO_SEI_INFORMAR"),k])}/>{v}</label>)}</fieldset>
 {result&&<p role="status">{result}</p>}<button disabled={busy||!checks.length||!text.trim()||!enabled}>{busy?"Registrando…":"Registrar chamado"}</button>
 </form></WebDialog>}</section>
}