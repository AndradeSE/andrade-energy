import {useId, useState, type ReactNode} from 'react'
import {ArrowRight,CalendarDays,CircleCheck,Coins,Sun,TrendingUp,Wallet,Zap} from 'lucide-react'
import {invoiceGroup,invoicePeriod} from './invoiceStatus'
import {hojeBrasilia} from './readingWindow'

type Row = Record<string,unknown>
type Props = {
  children?:ReactNode;  client?:boolean; weather:ReactNode; invoices?:Row[]; error?:boolean; openBills?:()=>void
  details?:()=>void; period?:ReactNode; month:string; amount:unknown; energy:unknown; secondary:unknown
  received:unknown; history:Row[]; financial?:boolean
}
const months='Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro'.split(' ')
const valid=(n:unknown)=>n!=null && n!=='' && Number.isFinite(Number(n))
const money=(n:unknown)=>valid(n)?Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—'
const kwh=(n:unknown)=>valid(n)?Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2})+' kWh':'—'
const label=(m:string)=>months[Number(m.slice(5,7))-1]||'Sem referência'
const colors={Pagas:'green',Pendentes:'blue',Vencidas:'red',Outras:'mut'}
const titles={Pagas:'Paga',Pendentes:'Em aberto',Vencidas:'Vencida',Outras:'Outra'}
type Point={month:string;value:number}
function Plot({points,client,mini=false}:{points:Point[];client:boolean;mini?:boolean}){
  const id=useId()
  const color=mini?'#ffcf50':client?'var(--p-green)':'var(--p-blue)'
  if(!points.length)return mini?null:<p className="ph-empty">Sem dados no período.</p>
  const max=Math.max(1,...points.map(p=>p.value)),min=Math.min(0,...points.map(p=>p.value))
  const step=Math.pow(10,Math.floor(Math.log10((max-min)/4)))
  const top=min+Math.ceil((max-min)/(4*step))*4*step
  const xy=points.map((p,i)=>({...p,x:mini?330*i/Math.max(1,points.length-1):78+(Number(p.month.slice(5,7))-1)*51,
    y:(mini?143:162)-(p.value-min)/(top-min)*(mini?130:140)}))
  const path=xy.map(({x,y},i)=>{if(!i)return 'M'+x+' '+y
    const prev=xy[i-1],mid=(x+prev.x)/2
    return 'C'+mid+' '+prev.y+' '+mid+' '+y+' '+x+' '+y}).join(' ')
  return <svg className={mini?'ph-mini':'ph-plot'} viewBox={mini?'0 0 330 150':'0 0 680 200'} preserveAspectRatio={mini?'none':'xMidYMid meet'} aria-hidden={mini} role={mini?undefined:'img'} aria-label={mini?undefined:points.map(p=>label(p.month)+' '+money(p.value)).join(', ')}>
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".26"/><stop offset="1" stopColor={color} stopOpacity="0"/></linearGradient></defs>
    {!mini&&[0,1,2,3,4].map(i=><g key={i} transform={'translate(0,'+(162-i*35)+')'}><path d="M78 0H639" stroke="var(--p-line)" strokeDasharray="4 4"/><text y="4">R$ {(min+i*(top-min)/4).toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:2})}</text></g>)}
    <path d={path+'V'+(mini?150:162)+'H'+xy[0].x+'Z'} fill={'url(#'+id+')'}/>
    <path d={path} fill="none" stroke={color} strokeWidth="3.5"/>
    {!mini&&months.map((m,i)=><text key={m} x={78+i*51} y="189" textAnchor="middle">{m.slice(0,3)}</text>)}
    {!mini&&xy.map((p,i)=><circle key={p.month} cx={p.x} cy={p.y} r={i===xy.length-1?5:3.5} stroke="var(--p-card)" fill={color}><title>{label(p.month)} · {money(p.value)}</title></circle>)}
  </svg>
}
export function PaletteHome({children,client,weather,invoices,error,openBills,details,period,month,amount,energy,secondary,received,history,financial=true}:Props){
  const totals=new Map<string,number>()
  for(const row of history){
    const m=invoicePeriod(row.competencia),v=client?row.economia:row.faturado
    if(m&&valid(v))totals.set(m,(totals.get(m)??0)+Number(v))
  }
  let running=client&&valid(amount)?Number(amount)-[...totals.values()].reduce((sum,n)=>sum+n,0):0
  const series=[...totals.keys()].sort().map(m=>({month:m,value:client?(running+=totals.get(m)!):totals.get(m)!}))
  const years=[...new Set(series.map(p=>p.month.slice(0,4)))].reverse()
  const [selected,setYear]=useState('')
  const year=years.includes(selected)?selected:years[0]||hojeBrasilia().slice(0,4)
  const prior=new Date(month+'-01T00:00:00Z')
  prior.setUTCMonth(prior.getUTCMonth()-1)
  const last=Number.isFinite(+prior)?totals.get(prior.toISOString().slice(0,7)):undefined
  const change=last&&last>0&&valid(amount)?(Number(amount)/last-1)*100:null
  const bills=invoices?.filter(b=>! /^(ANEXADA|CADASTRO|EXCLUIDA)$/i.test(String(b.status))&&invoiceGroup(b)!=='Outras').sort((a,b)=>String(b.vencimento??'').localeCompare(String(a.vencimento??''))).slice(0,3)
  const metrics=client?
    [[TrendingUp,'Economia no mês',money(received),'green'],[Zap,'Consumo',kwh(energy),'blue'],[Coins,'Créditos disponíveis',kwh(secondary),'gold']] as const:
    [[Sun,'Energia gerada',kwh(energy),'gold'],[Zap,'Energia injetada',kwh(secondary),'blue'],[CircleCheck,'Receita recebida',money(received),'green']] as const
  const savings=bills && invoices?.filter(b=>invoiceGroup(b)!=="Outras"&&valid(b.economia_real)&&Number(b.valor_referencia_sem_andrade)>0)
  const base=savings?.reduce((total,b)=>total+Number(b.valor_referencia_sem_andrade),0)
  const saved=savings?.reduce((total,b)=>total+Number(b.economia_real),0)
  const discount=client&&base&&saved!=null&&valid(amount)&&Math.abs(saved-Number(amount))<0.01
    ? (saved/base*100).toLocaleString("pt-BR",{maximumFractionDigits:1}) : null
  return <div className="ph">
    <div className="ph-row">{period}</div>
    <div className="ph-grid">
      <div className={'ph-hero'+(client?' ph-client':'')}>
        <div>{client?<Zap/>:financial?<Wallet/>:<Sun/>}{client?'Minha Energia':financial?'Receita faturada':'Geração de energia'}</div>
        <strong>{financial?money(amount):kwh(energy)}</strong>
        <div>{client?discount?<><b>↗ {discount}%</b> de economia acumulada</>:'Economia acumulada':change!=null?<><b>{change>=0?'↗':'↘'} {Math.abs(change).toLocaleString('pt-BR',{maximumFractionDigits:1})}%</b> em relação a {label(prior.toISOString().slice(0,7)).toLowerCase()}</>:label(month)+' de '+month.slice(0,4)}</div>
        {details&&<button onClick={details}>{client?'Ver minha economia':'Ver detalhes da receita'}<ArrowRight/></button>}
        {!client&&financial&&series.length>1&&<Plot points={series.filter(p=>p.month<=month).slice(-12)} client={false} mini/>}
      </div>
      {weather}
    </div>
    {children??<>    {financial&&<div className="ph-metrics">{metrics.map(([Icon,title,value,tone])=><div className="ph-panel" key={title}><i style={{color:'var(--p-'+tone+')'}}><Icon/></i><div><span>{title}</span><strong>{value}</strong></div></div>)}</div>}
    {financial&&<div className={'ph-grid'+(!openBills?' ph-wide':'')}>
      <div className="ph-panel"><div className="ph-row"><h2>Evolução da {client?'economia':'receita'}</h2><select aria-label="Ano do gráfico" value={year} onChange={e=>setYear(e.target.value)}>{(years.length?years:[year]).map(y=><option key={y}>{y}</option>)}</select></div>
      <span>{client?'Economia acumulada':'Receita faturada por mês'}</span><Plot points={series.filter(p=>p.month.startsWith(year))} client={!!client}/></div>
      {openBills&&<div className="ph-panel"><div className="ph-row"><h2>Faturas</h2><button onClick={openBills}>Ver todas <ArrowRight size={16}/></button></div>
        {bills?.length?bills.map((b,i)=>{const status=invoiceGroup(b),m=invoicePeriod(b.referencia),due=String(b.vencimento??'').slice(0,10)
          return <div className="ph-row ph-bill" key={i}><div><b>{label(m)}</b><small>{due?'Venc. '+due.split('-').reverse().join('/'):'Sem vencimento'}</small></div>
          <div><b>{money(b.valor_total_unificado??b.valor_total)}</b><em style={{color:'var(--p-'+colors[status]+')'}}>{titles[status]}</em></div></div>}):<p className="ph-empty">{error?'Consulta indisponível':invoices?'Nenhuma fatura':'Consultando faturas…'}</p>}
      </div>}
    </div>}</>}
  </div>
}
export function Period({children}:{children:ReactNode}){return <div className="ph-period"><CalendarDays size={18}/>{children}</div>}
