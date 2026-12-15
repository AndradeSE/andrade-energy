import { indicadoresUsina, moedaUsina, type DesempenhoUsina } from "./desempenho-usina";
import "./desempenho-usina.css";

export function DesempenhoUsinaWeb({ dados }: { dados: DesempenhoUsina }) {
  const maior = Math.max(1, ...dados.historico.map(mes => mes.faturado));
  return <section className="usina-desempenho" aria-labelledby="desempenho-usina-titulo">
    <h2 id="desempenho-usina-titulo">Desempenho financeiro da usina</h2>
    <dl>{indicadoresUsina(dados).map(([label, valor]) => <div key={label}><dt>{label}</dt><dd>{valor}</dd></div>)}</dl>
    {!!dados.historico.length && <div className="usina-historico">
      <h3>Faturado e recebido por competência</h3>
      {dados.historico.map(mes => <article key={mes.competencia}>
        <strong>{mes.competencia.split("-").reverse().join("/")}</strong>
        <div className="usina-finance-series">
          <div>Faturado <strong>{moedaUsina(mes.faturado)}</strong><progress aria-label="Faturado" max={maior} value={mes.faturado} /></div>
          <div>Recebido <strong>{moedaUsina(mes.recebido)}</strong><progress aria-label="Recebido" max={maior} value={mes.recebido} /></div>
        </div>
      </article>)}
    </div>}
    <h3>Recuperação bruta do investimento</h3>
    {dados.investimento ? <><progress aria-label="Recuperação bruta" max={dados.investimento} value={dados.recebidoHistorico} />
      <p>{(100 * dados.recebidoHistorico / dados.investimento).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% recebido em relação ao investimento.</p></> : <p>Informe o investimento no cadastro da usina.</p>}
    <p>O payback líquido depende do fluxo de caixa e dos custos operacionais.</p>
  </section>;
}
