import { chaveCompetencia } from "../dashboard/competencia.policy";
import { pagamentoDiretoCemig } from "./pagamentoCemig.policy";

/** Conta integralmente da Cemig quitada na concessionária: não é receita da usina. */
export const STATUS_PAGA_CEMIG = "PAGA_CEMIG";

const encerradas = new Set([
  STATUS_PAGA_CEMIG, "PAGA", "PAGO", "QUITADA", "QUITADO", "RECEBIDA", "RECEBIDO", "RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH",
  "CANCELADA", "CANCELADO", "ESTORNADA", "EXCLUIDA", "DELETED", "REFUNDED", "RASCUNHO", "CADASTRO", "ANEXADA",
]);

export type ContaCemig = { uc?: unknown; status?: unknown; valor?: unknown; referencia?: unknown; vencimento?: unknown };

const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "").replace(/^0+/, "");

/** Competência da Cemig em AAAA-MM ("2026-11", "2026-11-01T…", "11/2026", "NOV/2026"). */
export function competenciaCemig(valor: unknown): string {
  const texto = String(valor ?? "").trim().toUpperCase();
  const iso = /^(\d{4})-(\d{2})/.exec(texto);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const mmaaaa = /^(\d{2})(\d{4})$/.exec(texto);
  if (mmaaaa) return `${mmaaaa[2]}-${mmaaaa[1]}`;
  return chaveCompetencia(texto);
}

export function ucDaFatura(fatura: any): string {
  return digitos(fatura?.numero_instalacao ?? fatura?.unidades_consumidoras?.numero);
}

const cobrancasRecebidas = new Set(["PAGA", "PAGO", "QUITADA", "QUITADO", "RECEBIDA", "RECEBIDO", "RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);

/**
 * A Andrade já recebeu esta conta (cobrança paga). Em conta integral da Cemig, uma cobrança
 * da regra antiga ainda em aberto não conta: a cliente paga direto na Cemig e o robô confere.
 */
export function pagaPelaAndrade(fatura: any): boolean {
  const recebida = (c: any) => Boolean(c?.pago_em) || cobrancasRecebidas.has(String(c?.status ?? "").toUpperCase());
  return (fatura?.cobrancas ?? []).some(recebida) || (fatura?.asaas_cobrancas ?? []).some(recebida);
}

const asaasEmAberto = new Set(["PENDING", "OVERDUE"]);
const locaisEmAberto = new Set(["ABERTA", "ABERTO", "PENDENTE", "VENCIDA", "VENCIDO"]);

/** Cobranças da Andrade que ficaram em aberto numa conta que a cliente quitou na Cemig. */
export function cobrancasParaCancelar(fatura: any) {
  return {
    asaas: (fatura?.asaas_cobrancas ?? []).filter((c: any) => c?.asaas_payment_id && asaasEmAberto.has(String(c?.status ?? "").toUpperCase())),
    locais: (fatura?.cobrancas ?? []).filter((c: any) => c?.id && !c?.pago_em && locaisEmAberto.has(String(c?.status ?? "").toUpperCase())),
  };
}

/** Conta a conferir: integralmente da Cemig, sem baixa, vencida ou vencendo hoje. */
export function aguardaQuitacaoCemig(fatura: any, hoje: string): boolean {
  if (!pagamentoDiretoCemig(fatura)) return false;
  if (encerradas.has(String(fatura?.status ?? "").toUpperCase())) return false;
  if (pagaPelaAndrade(fatura)) return false;
  const vencimento = String(fatura?.vencimento ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(vencimento) && vencimento <= hoje && Boolean(ucDaFatura(fatura));
}

/** Já paga pela Andrade (cobrança) ou encerrada por outro motivo: fora da conferência da Cemig. */
export function encerradaForaDaCemig(fatura: any): boolean {
  const status = String(fatura?.status ?? "").toUpperCase();
  if (status === STATUS_PAGA_CEMIG) return false;
  return encerradas.has(status) || pagaPelaAndrade(fatura);
}

/** A conta da mesma UC e competência aparece como paga no histórico da Cemig. */
export function quitadaNaCemig(fatura: any, contas: ContaCemig[]): boolean {
  const uc = ucDaFatura(fatura);
  const competencia = chaveCompetencia(fatura?.referencia);
  const vencimento = String(fatura?.vencimento ?? "").slice(0, 10);
  return contas.some(conta => digitos(conta.uc) === uc &&
    String(conta.status ?? "").trim().toUpperCase() === "PAID" &&
    (competenciaCemig(conta.referencia) === competencia || String(conta.vencimento ?? "").slice(0, 10) === vencimento));
}
