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

export type ContaParaAviso = { id: string; uc: string; valor: number; cliente?: string | null };

/** Um aviso por usina e vencimento; com uma só conta o toque abre a própria fatura. */
export function montarAvisoPagarCemig(params: {
  usinaId: string; usinaNome?: string | null; vencimento: string; dias: number; contas: ContaParaAviso[];
}) {
  const { usinaNome, vencimento, dias, contas } = params;
  const total = contas.reduce((soma, conta) => soma + conta.valor, 0);
  const quando = dias === 0 ? "vence hoje" : `vence em ${dias} dias`;
  const titulo = dias === 0 ? "Conta Cemig vence hoje" : "Pague a conta Cemig da UC no seu nome";
  const lista = contas.map(conta => `UC ${conta.uc || "sem número"}${conta.cliente ? ` (${conta.cliente})` : ""}: ${moeda(conta.valor)}`).join("; ");
  const detalhe = contas.length === 1
    ? `A conta Cemig da ${lista.replace(/: /, ", de ")}, ${quando} (${dataBr(vencimento)}). A UC está no seu nome: pague na Cemig pelo código de barras ou Pix da conta original, que fica na fatura.`
    : `${contas.length} contas Cemig de UCs no seu nome ${dias === 0 ? "vencem hoje" : `vencem em ${dias} dias`} (${dataBr(vencimento)}), total de ${moeda(total)}. ${lista}. Pague na Cemig pelo código de barras ou Pix de cada conta original.`;
  const rota = contas.length === 1
    ? `/faturas/${contas[0].id}`
    : "/faturas";
  return {
    titulo,
    detalhe: `${usinaNome ? `${usinaNome}: ` : ""}${detalhe} Se já pagou, desconsidere este aviso.`,
    rota,
  };
}
