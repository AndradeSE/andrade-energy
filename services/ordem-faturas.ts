import { invoiceReferencePeriod } from "../utils/uc-energy-balance";

/** Competência mais nova primeiro; no mesmo mês, o vencimento mais novo. */
export function ordenarFaturasRecentes<T extends object>(faturas: T[]): T[] {
  const periodo = (fatura: any) => invoiceReferencePeriod(fatura.referencia) || 0;
  return [...faturas].sort((a: any, b: any) =>
    periodo(b) - periodo(a) || String(b.vencimento ?? "").localeCompare(String(a.vencimento ?? "")));
}
