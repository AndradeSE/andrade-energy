export const AVISO_CONTA_CEMIG = "Você não recebeu energia da Andrade Energy. Pague apenas a CEMIG.";

type Fatura = {
  fatura_somente_andrade?: boolean;
  valor_cemig?: unknown;
  valor_total_unificado?: unknown;
  valor_total?: unknown;
  valor_usina?: unknown;
  valor_andrade?: unknown;
};

export function pagamentoDiretoCemig(fatura: Fatura) {
  const cemig = Number(fatura.valor_cemig);
  const total = Number(fatura.valor_total_unificado ?? fatura.valor_total);
  const usina = Number(fatura.valor_usina ?? fatura.valor_andrade);
  return !fatura.fatura_somente_andrade && cemig > 0 &&
    Math.round(cemig * 100) === Math.round(total * 100) && usina === 0;
}

export function somenteOriginalParaConsumidor(fatura: Fatura & {
  unidades_consumidoras?: { usinas?: { titularidade_ucs_recebedoras?: string } };
}) {
  return pagamentoDiretoCemig(fatura) &&
    fatura.unidades_consumidoras?.usinas?.titularidade_ucs_recebedoras === "CLIENTE";
}

export function podeAnunciarFatura(fatura: Fatura & {codigo_pix?: string; linha_digitavel?: string; pdf_cemig_url?: string}) {
  return Number(fatura.valor_total_unificado ?? fatura.valor_total ?? 0) <= 0 ||
    Boolean(fatura.codigo_pix && fatura.linha_digitavel) ||
    (pagamentoDiretoCemig(fatura) && Boolean(fatura.pdf_cemig_url));
}
