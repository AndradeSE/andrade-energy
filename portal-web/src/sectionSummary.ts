export function completedRecord(status: unknown): boolean {
  const normalized = String(status ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return ["pago", "paga", "ativo", "ativa", "fechado", "fechada", "aceito", "aceita", "concluido", "concluida"].includes(normalized);
}

export function summaryBars(amounts: number[]): number[] {
  const maximum = Math.max(1, ...amounts.filter(Number.isFinite));
  return amounts.slice(-8).map((value) => Number.isFinite(value) && value > 0 ? Math.min(100, value / maximum * 100) : 0);
}
