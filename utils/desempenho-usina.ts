export type DesempenhoUsina = {
  faturadoMes: number;
  recebidoMes: number;
  descontoMes: number | null;
  descontoMedio: number | null;
  investimento: number | null;
  recebidoHistorico: number;
  retornoBrutoMeses: number | null;
  historico: { competencia: string; faturado: number; recebido: number; desconto: number }[];
};

export const moedaUsina = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function indicadoresUsina(dados: DesempenhoUsina) {
  const { descontoMedio, descontoMes, faturadoMes, recebidoMes, recebidoHistorico, investimento } = dados;
  return [
    ["Desconto médio aplicado na tarifa", descontoMedio == null ? "Sem dados" : `${descontoMedio.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`],
    ["Desconto concedido no mês", descontoMes == null ? "Sem dados" : moedaUsina(descontoMes)],
    ["Faturamento da usina no mês", moedaUsina(faturadoMes)],
    ["Recebido da competência", moedaUsina(recebidoMes)],
    ["Recebido no histórico", moedaUsina(recebidoHistorico)],
    ["Investimento cadastrado", investimento == null ? "Não informado" : moedaUsina(investimento)],
    ["Prazo bruto estimado para recuperar o investimento", dados.retornoBrutoMeses == null ? "Sem dados suficientes" : `${dados.retornoBrutoMeses} meses`],
  ];
}
