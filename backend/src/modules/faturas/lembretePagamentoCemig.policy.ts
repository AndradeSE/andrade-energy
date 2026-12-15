import { pagamentoDiretoCemig } from "./pagamentoCemig.policy";

/** Aviso ao Gerador no dia do vencimento da conta Cemig (pedido do usuário em 14/12). */
export const DIAS_AVISO_PAGAR_CEMIG = [0] as const;
export const TIPO_AVISO_PAGAR_CEMIG = "PAGAR_CEMIG_GERADOR";

// Contas que não chegaram a ser cobradas, foram anuladas ou já constam como quitadas na Cemig.
const statusSemAviso = new Set([
  "PAGA_CEMIG", "CANCELADA", "CANCELADO", "ESTORNADA", "EXCLUIDA", "DELETED", "REFUNDED", "RASCUNHO", "CADASTRO", "ANEXADA",
]);

type Fatura = {
  status?: unknown;
  vencimento?: unknown;
  valor_cemig?: unknown;
  valor_total?: unknown;
  valor_total_unificado?: unknown;
  valor_usina?: unknown;
  valor_andrade?: unknown;
  fatura_somente_andrade?: boolean | null;
};

export function titularidadeDoGerador(usina: { titularidade_ucs_recebedoras?: unknown } | null | undefined) {
  return String(usina?.titularidade_ucs_recebedoras ?? "GERADOR").toUpperCase() === "GERADOR";
}

/**
 * A UC está no nome do Gerador e a conta Cemig entra na fatura unificada: o cliente paga o Gerador
 * e o Gerador paga a Cemig. Conta só da Cemig (sem energia solar) é paga pelo cliente direto na
 * Cemig e fica na conferência de Contas pagas na Cemig; "somente Andrade" não inclui a Cemig.
 */
export function geradorPagaContaCemig(fatura: Fatura): boolean {
  if (fatura.fatura_somente_andrade === true) return false;
  if (!(Number(fatura.valor_cemig) > 0)) return false;
  if (pagamentoDiretoCemig(fatura as any)) return false;
  return !statusSemAviso.has(String(fatura.status ?? "").toUpperCase());
}

/** Dias até o vencimento quando hoje é dia de aviso; null fora dos dias de aviso. */
export function diasParaAvisoPagarCemig(fatura: Fatura, hoje: string): number | null {
  const vencimento = String(fatura.vencimento ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento) || !/^\d{4}-\d{2}-\d{2}$/.test(hoje)) return null;
  const dias = (Date.parse(`${vencimento}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86400000;
  return (DIAS_AVISO_PAGAR_CEMIG as readonly number[]).includes(dias) ? dias : null;
}

const moeda = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export type ContaParaAviso = { id: string; uc: string; valor: number; cliente?: string | null; usina?: string | null };

/** Rota que lista só as faturas do aviso (o app filtra por ids; versões antigas mostram todas). */
export function rotaFaturasDoAviso(ids: string[]) {
  return ids.length === 1 ? `/faturas/${ids[0]}` : `/faturas?ids=${ids.map(encodeURIComponent).join(",")}`;
}

/**
 * Um único aviso por empresa e dia de vencimento, com todas as contas do dia (de todas as usinas).
 * Uma conta abre a própria fatura; várias abrem a lista só com essas faturas.
 */
export function montarAvisoPagarCemig(params: { vencimento: string; dias: number; contas: ContaParaAviso[] }) {
  const { vencimento, dias, contas } = params;
  const total = contas.reduce((soma, conta) => soma + conta.valor, 0);
  const quando = dias === 0 ? "hoje" : `em ${dias} dias`;
  const usinas = new Set(contas.map(conta => conta.usina).filter(Boolean));
  const item = (conta: ContaParaAviso) => `UC ${conta.uc || "sem número"}${conta.cliente ? ` (${conta.cliente})` : ""}${usinas.size > 1 && conta.usina ? `, ${conta.usina}` : ""}: ${moeda(conta.valor)}`;
  const prefixo = usinas.size === 1 ? `${[...usinas][0]}: ` : "";
  const detalhe = contas.length === 1
    ? `${prefixo}A conta Cemig da ${item(contas[0]).replace(/: (?=R\$)/, ", de ")}, vence ${quando} (${dataBr(vencimento)}). A UC está no seu nome: pague na Cemig pelo código de barras ou Pix da conta original, que fica na fatura.`
    : `${prefixo}${contas.length} contas Cemig de UCs no seu nome vencem ${quando} (${dataBr(vencimento)}), total de ${moeda(total)}: ${contas.map(item).join("; ")}. Toque para ver só essas faturas e pague na Cemig pelo código de barras ou Pix de cada conta original.`;
  return {
    titulo: contas.length === 1 ? "Conta Cemig vence hoje" : "Contas Cemig vencem hoje",
    detalhe: `${detalhe} Se já pagou, desconsidere este aviso.`,
    rota: rotaFaturasDoAviso(contas.map(conta => conta.id)),
  };
}
