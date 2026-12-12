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

const percentual = (valor: number | null) => valor == null ? "Sem dados" : `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

export function indicadoresUsina(dados: DesempenhoUsina, descontoReal: number | null) {
  const { descontoMedio, descontoMes, faturadoMes, recebidoMes, recebidoHistorico, investimento } = dados;
  return [
    ["Desconto médio aplicado na tarifa", percentual(descontoMedio)],
    ["Desconto médio real para o cliente", percentual(descontoReal)],
    ["Desconto concedido no mês", descontoMes == null ? "Sem dados" : moedaUsina(descontoMes)],
    ["Faturamento da usina no mês", moedaUsina(faturadoMes)],
    ["Recebido da competência", moedaUsina(recebidoMes)],
    ["Recebido no histórico", moedaUsina(recebidoHistorico)],
    ["Investimento cadastrado", investimento == null ? "Não informado" : moedaUsina(investimento)],
    ["Prazo bruto estimado para recuperar o investimento", dados.retornoBrutoMeses == null ? "Sem dados suficientes" : `${dados.retornoBrutoMeses} meses`],
  ];
}

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

function competencia(valor: unknown) {
  const texto = String(valor ?? "").trim().toUpperCase();
  const iso = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(texto);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const br = /^([A-Z]{3}|\d{1,2})\/(\d{4})$/.exec(texto);
  if (!br) return "";
  const mes = /^\d+$/.test(br[1]) ? Number(br[1]) : MESES.indexOf(br[1]) + 1;
  return mes >= 1 && mes <= 12 ? `${br[2]}-${String(mes).padStart(2, "0")}` : "";
}

/** Mês corrente em Brasília: a mesma competência dos demais indicadores do cartão. */
export function competenciaCorrente(agora = new Date()) {
  return new Date(agora.getTime() - 3 * 3600000).toISOString().slice(0, 7);
}

/**
 * Média do desconto final que chegou ao cliente, já gravado em cada fatura,
 * ponderada pelo valor da energia sem a usina. Só lê; não recalcula desconto.
 */
export function descontoRealMedio(faturas: Record<string, any>[], mes = competenciaCorrente()): number | null {
  let base = 0;
  let soma = 0;
  for (const fatura of faturas) {
    if (["RASCUNHO", "CADASTRO", "ANEXADA", "CANCELADA", "CANCELADO", "EXCLUIDA"].includes(String(fatura.status ?? "").toUpperCase())) continue;
    if (competencia(fatura.referencia) !== mes || fatura.desconto_real_percentual == null) continue;
    const referencia = Number(fatura.valor_referencia_sem_andrade);
    const real = Number(fatura.desconto_real_percentual);
    if (!(referencia > 0) || !(real >= 0 && real <= 100)) continue;
    base += referencia;
    soma += referencia * real;
  }
  return base > 0 ? soma / base : null;
}
