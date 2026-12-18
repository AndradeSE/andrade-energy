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

const cobrancasCanceladas = new Set(["CANCELADA", "CANCELADO", "DELETED", "REFUNDED", "ESTORNADA", "EXCLUIDA"]);

/** Gerada na regra antiga: tem cobrança da Andrade e o cliente paga a Andrade, que quita a Cemig. */
export function cobradaPelaAndrade(fatura: any): boolean {
  return (fatura?.cobrancas ?? []).some((c: any) => c?.pago_em || !cobrancasCanceladas.has(String(c?.status ?? "").toUpperCase()));
}

export function horaBrasil(agora = new Date()) {
  return Number(new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo", hour:"2-digit", hourCycle:"h23"}).format(agora));
}

// O vencimento gravado é o da Andrade. Pendências anteriores seguem elegíveis.
export function limiteQuitacaoCemig(hoje: string, hora = horaBrasil()): string {
  const limite = new Date(hoje + "T00:00:00Z");
  limite.setUTCDate(limite.getUTCDate() - (hora >= 20 ? 1 : 2));
  return limite.toISOString().slice(0, 10);
}

export function aguardaQuitacaoCemig(fatura: any, hoje: string, hora = horaBrasil()): boolean {
  if (!pagamentoDiretoCemig(fatura)) return false;
  if (encerradas.has(String(fatura?.status ?? "").toUpperCase())) return false;
  if (cobradaPelaAndrade(fatura)) return false;
  const vencimento = String(fatura?.vencimento ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(vencimento) && vencimento <= limiteQuitacaoCemig(hoje, hora) && Boolean(ucDaFatura(fatura));
}

/** Já paga pela Andrade (cobrança) ou encerrada por outro motivo: fora da conferência da Cemig. */
export function encerradaForaDaCemig(fatura: any): boolean {
  const status = String(fatura?.status ?? "").toUpperCase();
  if (status === STATUS_PAGA_CEMIG) return false;
  return encerradas.has(status) || cobradaPelaAndrade(fatura);
}

/** A conta da mesma UC e competência aparece como paga no histórico da Cemig. */
export function quitadaNaCemig(fatura: any, contas: ContaCemig[]): boolean {
  const uc = ucDaFatura(fatura);
  const competencia = chaveCompetencia(fatura?.referencia);
  const vencimento = String(fatura?.vencimento ?? "").slice(0, 10);
  return contas.some(conta => digitos(conta.uc) === uc &&
    String(conta.status ?? "").trim().toUpperCase() === "PAID" &&
    ((competencia !== "" && competenciaCemig(conta.referencia) === competencia) ||
      (vencimento !== "" && String(conta.vencimento ?? "").slice(0, 10) === vencimento)));
}

export function abertaNaCemig(fatura: any, contas: ContaCemig[]): boolean {
  const mes = chaveCompetencia(fatura.referencia);
  if (!mes || !ucDaFatura(fatura) || quitadaNaCemig(fatura, contas)) return false;
  const mesmas = contas.filter(c => digitos(c.uc) === ucDaFatura(fatura) && competenciaCemig(c.referencia) === mes);
  return mesmas.length > 0 && mesmas.every(c => ["PASTDUE","OPEN","UNPAID","OVERDUE","DUE"].includes(String(c.status).trim().toUpperCase()));
}
