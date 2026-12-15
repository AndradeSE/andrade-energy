import { invoiceDisplayStatus } from "./invoice-display-status";

/** Ação de pagamento da fatura do mês; não oferece Pix vencido nem cobrança da Andrade em conta só da Cemig. */
export function pagamentoNaHome(fatura: any, agora = new Date()): { pix?: string; cemig: boolean } | undefined {
  if (!["Em aberto", "Vencida"].includes(invoiceDisplayStatus(fatura).label)) return undefined;
  const cemig = Boolean(fatura.somente_conta_cemig) || fatura.cobranca_status === "CEMIG";
  const codigo = String(fatura.codigo_pix ?? "").trim();
  // Data sem horário vale até o fim do dia no Brasil.
  const limite = String(fatura.pix_expira_em ?? "").trim();
  const expira = limite ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(limite) ? `${limite}T23:59:59-03:00` : limite) : undefined;
  const expirado = expira ? !(expira.getTime() > agora.getTime()) : false;
  return { cemig, ...(codigo && !cemig && !expirado ? { pix: codigo } : {}) };
}
