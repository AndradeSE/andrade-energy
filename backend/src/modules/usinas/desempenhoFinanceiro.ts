import { chaveCompetencia, ordemCompetencia } from "../dashboard/competencia.policy";

export function desempenhoFinanceiro(faturas: Record<string, any>[], competencia: string, investimento: number) {
  const meses = new Map<string, { competencia: string; faturado: number; recebido: number; desconto: number; base: number }>();
  for (const fatura of faturas) {
    const status = String(fatura.status ?? "").toUpperCase();
    if (["RASCUNHO", "CADASTRO", "ANEXADA", "CANCELADA", "CANCELADO", "EXCLUIDA"].includes(status)) continue;
    const mes = chaveCompetencia(fatura.referencia);
    const receita = Number(fatura.valor_usina ?? fatura.valor_andrade);
    if (!ordemCompetencia(mes) || mes > chaveCompetencia(competencia) || !Number.isFinite(receita) || receita < 0) continue;
    const item = meses.get(mes) ?? { competencia: mes, faturado: 0, recebido: 0, desconto: 0, base: 0 };
    item.faturado += receita;
    if (["PAGO", "PAGA"].includes(status) || fatura.cobrancas?.some((c: any) => ["PAGO", "PAGA"].includes(c.status) || c.pago_em)) {
      item.recebido += receita;
    }
    const base = Number(fatura.base_calculo_kwh) * Number(fatura.tarifa_cheia);
    const desconto = Number(fatura.desconto_contratado_percentual ?? fatura.desconto_percentual ?? NaN);
    if (base > 0 && Number.isFinite(base) && desconto >= 0 && desconto <= 100) {
      item.base += base;
      item.desconto += Math.round(base * desconto) / 100;
    }
    meses.set(mes, item);
  }
  const historico = [...meses.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));
  const atual = meses.get(chaveCompetencia(competencia));
  const recebido = historico.reduce((soma, mes) => soma + mes.recebido, 0);
  const aporte = Number.isFinite(investimento) && investimento > 0 ? investimento : null;
  const indice = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5));
  const mesesFechados = historico.length ? indice(chaveCompetencia(competencia)) - indice(historico[0].competencia) : 0;
  const mediaRecebida = mesesFechados > 0 ? (recebido - (atual?.recebido ?? 0)) / mesesFechados : 0;
  return {
    faturadoMes: atual?.faturado ?? 0,
    recebidoMes: atual?.recebido ?? 0,
    descontoMes: atual?.base ? atual.desconto : null,
    descontoMedio: atual?.base ? 100 * atual.desconto / atual.base : null,
    investimento: aporte,
    recebidoHistorico: recebido,
    retornoBrutoMeses: aporte && mediaRecebida > 0 ? Math.ceil(aporte / mediaRecebida) : null,
    historico: historico.slice(-6),
  };
}
