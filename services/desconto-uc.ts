const maiusculo = (valor: unknown) => String(valor ?? "").trim().toUpperCase();
const preenchido = (valor: unknown) => valor !== null && valor !== undefined && valor !== "" && Number.isFinite(Number(valor));
const percentual = (valor: unknown) => `${Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** A modalidade da usina vale quando é conhecida; sem ela, a última leitura gravada na UC. */
export function ucGd2(unidade: any, tipoGdUsina?: unknown) {
  return (maiusculo(tipoGdUsina) || maiusculo(unidade?.usinas?.tipo_gd) || maiusculo(unidade?.tipo_gd)) === "GD2";
}

/**
 * UC GD II sem o desconto combinado com o cliente: o faturamento cai no percentual antigo.
 * Só afirma a falta quando a consulta trouxe o campo.
 */
export function faltaDescontoDoCliente(unidade: any, tipoGdUsina?: unknown) {
  return Boolean(unidade)
    && "meta_desconto_real_percentual" in unidade
    && !preenchido(unidade.meta_desconto_real_percentual)
    && maiusculo(unidade.tipo) !== "GERADORA"
    && !["INATIVA", "INATIVO", "CANCELADA", "CANCELADO"].includes(maiusculo(unidade.status))
    && maiusculo(unidade.contrato_resumo?.status) !== "CANCELADO"
    && ucGd2(unidade, tipoGdUsina);
}

export function descontoDaUc(unidade: any, tipoGdUsina?: unknown) {
  if (ucGd2(unidade, tipoGdUsina)) {
    if (preenchido(unidade?.meta_desconto_real_percentual)) return `Desconto ${percentual(unidade.meta_desconto_real_percentual)}`;
    return unidade && "meta_desconto_real_percentual" in unidade ? "Desconto do cliente não informado" : "";
  }
  return preenchido(unidade?.desconto_percentual) ? `Desconto ${percentual(unidade.desconto_percentual)}` : "";
}

/** Contratos novos guardam o desconto do cliente no retrato da UC; os antigos, só o percentual aplicado. */
export function descontoDoContrato(contrato: any) {
  const configuracao = contrato?.configuracao_uc_snapshot ?? contrato?.dados_documento?.configuracao_uc;
  if (preenchido(configuracao?.meta_desconto_real_percentual)) return percentual(configuracao.meta_desconto_real_percentual);
  return preenchido(contrato?.desconto) ? percentual(contrato.desconto) : "não informado";
}
