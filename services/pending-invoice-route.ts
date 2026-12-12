import { invoiceDisplayStatus } from "./invoice-display-status";

/** Uma pendência abre a própria fatura; nenhuma ou várias abrem a lista, já filtrada quando todas têm a mesma situação. */
export function pendingInvoiceRoute(invoices: any[]) {
  const pending = invoices.filter(invoice => ["Em aberto", "Vencida"].includes(invoiceDisplayStatus(invoice).label));
  if (pending.length === 1 && pending[0].id) return `/faturas/${pending[0].id}`;
  const overdue = pending.filter(invoice => invoiceDisplayStatus(invoice).vencida).length;
  if (pending.length > 1 && overdue === pending.length) return "/faturas?solarFiltro=vencidas";
  if (pending.length > 1 && !overdue) return "/faturas?solarFiltro=abertas";
  return "/faturas";
}
