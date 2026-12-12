import type { ConfiguracaoRateio } from "./usinas.service";

export type SituacaoTarefa = { texto: string; tom: "success" | "warning" | "info" };
export type PendenciaOperacao = { texto: string; acao?: string; rota?: "/(tabs)/usinas" | "/(tabs)/faturamento" | "/operacao/rateio" };

/** Cada alerta do servidor vira uma pendência que abre onde ela se resolve. */
export function pendenciasDaOperacao(alertas: unknown): PendenciaOperacao[] {
  const lista = Array.isArray(alertas) ? alertas.map(String) : [];
  const semProducao = lista.some(item => /nenhuma produção importada/i.test(item));
  return lista.flatMap((texto): PendenciaOperacao[] => {
    if (/nenhuma produção importada/i.test(texto)) return [{ texto: "Produção do mês não importada", acao: "Importar a conta da usina", rota: "/(tabs)/usinas" }];
    // Sem produção não há fechamento: é a mesma pendência contada duas vezes.
    if (/sem fechamento/i.test(texto)) return semProducao ? [] : [{ texto: "Fechamento do mês não registrado", acao: "Importar a conta da usina", rota: "/(tabs)/usinas" }];
    if (/nenhuma fatura emitida/i.test(texto)) return [{ texto: "Nenhuma fatura emitida no mês", acao: "Abrir o Faturamento", rota: "/(tabs)/faturamento" }];
    if (/supera a geração/i.test(texto)) return [{ texto: "A demanda cadastrada é maior que a geração do mês", acao: "Conferir o rateio", rota: "/operacao/rateio" }];
    return [{ texto }];
  });
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O CSV pronto não significa envio: o app não tem confirmação de protocolo aqui. */
export function situacaoRateio(config: Pick<ConfiguracaoRateio, "registros" | "progresso"> | undefined, competencia: string | undefined): SituacaoTarefa | undefined {
  if (!config || !competencia) return undefined;
  const registro = config.registros?.find(item => item.competencia.slice(0, 7) === competencia);
  if (registro?.status === "GERADO") return { texto: "Planilha pronta", tom: "success" };
  if (registro?.status === "ERRO") return { texto: "Com erro", tom: "warning" };
  const restantes = config.progresso?.competencia === competencia ? config.progresso.restantes : 0;
  return restantes > 0 ? { texto: plural(restantes, "fatura falta", "faturas faltam"), tom: "warning" } : undefined;
}

export function situacaoLeituras(itens: unknown): SituacaoTarefa | undefined {
  if (!Array.isArray(itens)) return undefined;
  return itens.length ? { texto: `${itens.length} para enviar`, tom: "warning" } : { texto: "Nenhuma na fila", tom: "info" };
}

export function situacaoContasCemig(contas: unknown): SituacaoTarefa | undefined {
  if (!Array.isArray(contas)) return undefined;
  if (!contas.length) return { texto: "Nenhuma conta", tom: "info" };
  const conferir = contas.filter(item => item?.situacao === "AGUARDANDO_CONFERENCIA").length;
  return conferir ? { texto: `${conferir} para conferir`, tom: "warning" } : { texto: "Em dia", tom: "success" };
}

export function situacaoFaltaEnergia(chamados: unknown): SituacaoTarefa | undefined {
  if (!Array.isArray(chamados)) return undefined;
  const abertos = chamados.filter(item => item?.estado !== "CONFIRMADO").length;
  return abertos ? { texto: `${abertos} em aberto`, tom: "warning" } : { texto: "Nada pendente", tom: "success" };
}
