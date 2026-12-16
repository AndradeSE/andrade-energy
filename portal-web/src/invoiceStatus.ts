import { hojeBrasilia } from "./readingWindow.ts";

export type InvoiceGroup = "Pendentes" | "Vencidas" | "Pagas" | "Outras";
const paidStatuses = ["PAGO", "PAGA", "QUITADA", "RECEBIDO", "RECEBIDA", "PAID", "RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
export function invoiceGroup(invoice: Record<string, any>, today = hojeBrasilia()): InvoiceGroup {
  const status = String(invoice.status ?? "").trim().toUpperCase();
  if (/CANCEL|RASCUNHO|ESTORN|REFUND/.test(status)) return "Outras";
  const charges = Array.isArray(invoice.cobrancas) ? invoice.cobrancas : invoice.cobrancas ? [invoice.cobrancas] : [];
  if (invoice.pago_em || invoice.data_pagamento || paidStatuses.includes(status) || charges.some((charge: Record<string, any>) => charge.pago_em || paidStatuses.includes(String(charge.status ?? "").trim().toUpperCase()))) return "Pagas";
  const due = String(invoice.vencimento ?? "").slice(0, 10);
  if (/VENCID|ATRAS|OVERDUE/.test(status) || (/^\d{4}-\d{2}-\d{2}$/.test(due) && due < today)) return "Vencidas";
  return "Pendentes";
}

const meses = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

export function invoicePeriod(value: unknown) {
  const text = String(value ?? "").trim().toUpperCase();
  const iso = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(text);
  const br = /^([A-Z]{3}|\d{1,2})\/(\d{4})$/.exec(text);
  const month = iso ? Number(iso[2]) : br ? (/^\d+$/.test(br[1]) ? Number(br[1]) : meses.indexOf(br[1]) + 1) : 0;
  return month >= 1 && month <= 12 ? `${iso?.[1] ?? br?.[2]}-${String(month).padStart(2, "0")}` : "";
}
