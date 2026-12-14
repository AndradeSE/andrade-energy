import MonthlyBars from "../ui/MonthlyBars";
import {EmptyState} from "../ui";
type HistoricoItem = {
  competencia?: string;
  economia?: number;
};

type Props = {
  historico: HistoricoItem[];
  mostrarTitulo?: boolean;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function parseCompetencia(competencia?: string) {
  const texto = competencia?.trim() ?? "";
  const iso = /^(\d{4})-(\d{1,2})(?:-\d{2}(?:T.*)?)?$/.exec(texto);
  const local = /^(\d{1,2})\/(\d{4})$/.exec(texto);
  const ano = Number(iso?.[1] ?? local?.[2]);
  const mes = Number(iso?.[2] ?? local?.[1]);
  if (!ano || mes < 1 || mes > 12 || !mes) return null;
  return { ordem: ano * 12 + mes, rotulo: MESES[mes - 1] + "/" + String(ano).slice(-2) };
}

export default function EconomiaChart({
  historico,
  mostrarTitulo = true,
}: Props) {
  const itens = historico.flatMap((item) => {
    const competencia = parseCompetencia(item.competencia);
    return competencia ? [{ ...item, ...competencia }] : [];
  }).sort((a, b) => a.ordem - b.ordem).slice(-6);

  if (itens.length === 0) {
    return (
      <EmptyState
        icon="bar-chart-outline"
        title="Histórico em formação"
        subtitle="Sua evolução mensal aparecerá após o primeiro fechamento."
      />
    );
  }


  const ultimo = itens[itens.length-1].ordem;
  const barras = Array.from({length:6}, (_,i)=>{
    const ordem=ultimo-5+i;
    const mes=MESES[(ordem-1)%12];
    const valor=itens.find(item=>item.ordem===ordem)?.economia;
    return {
      label: mes[0].toUpperCase()+mes.slice(1),
      value: valor!=null && Number.isFinite(Number(valor)) ? Number(valor) : null,
    };
  });
  const total = barras.reduce((sum,item)=>sum+(item.value??0),0);
  const max = Math.max(1,...barras.map(item=>item.value??0));
  const passo = 10 ** Math.floor(Math.log10(max/5));
  const teto = Math.ceil(max/(5*passo))*5*passo;
  const moeda=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  return <MonthlyBars title={mostrarTitulo?"Evolução da economia":"Economia no período"} total={moeda(total)} barras={barras} teto={teto} format={moeda}/>;
}
