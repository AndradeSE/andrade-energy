import {useEffect,useState} from 'react';
import { askConfirm } from "./uiDialogs";
import {portalRequest} from './FinancialUpdatesWeb';
type State={ativo:boolean;contratoVigente:boolean;suspensoInadimplencia:boolean};
export default function RateioUcWeb({token,id,editable}:{token:string;id:string;editable:boolean}){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;setState(null);portalRequest(token,`/clientes/unidade/${encodeURIComponent(id)}/rateio`).then(data=>{if(active)setState(data);}).catch(()=>{if(active)setError('Não foi possível consultar o rateio.');});return()=>{active=false;};},[token,id]);
 async function toggle(){if(!state||busy||!await askConfirm(state.ativo?'Desativar esta UC nos próximos rateios? A sobra seguirá para a âncora; protocolos anteriores permanecem intactos.':'Ativar esta UC nos próximos rateios, desde que esteja regularizada?'))return;setBusy(true);setError('');try{setState(await portalRequest(token,`/clientes/unidade/${encodeURIComponent(id)}/rateio`,'PUT',{ativo:!state.ativo}));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <section className="section-workspace"><h3>Rateio da UC</h3><strong>{!state?'Status indisponível':!state.contratoVigente?'Desativado · sem contrato vigente':!state.ativo?'Desativado':state.suspensoInadimplencia?'Desativado · inadimplência':'Ativado'}</strong><p>Duas competências vencidas sem pagamento suspendem a participação. A regularização exige quitar todas as faturas abertas. Uma desativação manual permanece até nova ativação.</p>{editable&&state?.contratoVigente?<button disabled={busy} onClick={()=>void toggle()}>{busy?'Salvando…':state.ativo?'Desativar rateio desta UC':'Ativar rateio desta UC'}</button>:null}<p role="status">{error}</p></section>;
}
