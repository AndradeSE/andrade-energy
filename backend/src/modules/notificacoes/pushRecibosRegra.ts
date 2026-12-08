export const VALIDADE_HORAS = 24;

export type Pendente = { ticket_id: string; token: string; enviado_em: string };
export type Resultado = { ticket_id: string; token: string; status: "ok" | "error" | "sem_recibo"; erro: string | null };

// Pure: maps Expo's getReceipts answer onto the pending tickets. Tickets without a receipt
// stay pending until Expo's window passes, then are closed as sem_recibo.
export function classificarRecibos(pendentes: Pendente[], recibos: Record<string, any>, agora = Date.now()): Resultado[] {
  return pendentes.flatMap((item): Resultado[] => {
    const recibo = recibos[item.ticket_id];
    if (recibo?.status === "ok") return [{ ticket_id: item.ticket_id, token: item.token, status: "ok" as const, erro: null }];
    if (recibo?.status === "error") return [{ ticket_id: item.ticket_id, token: item.token, status: "error" as const, erro: String(recibo?.details?.error ?? "desconhecido").slice(0, 80) }];
    if (agora - Date.parse(item.enviado_em) > VALIDADE_HORAS * 3600_000) return [{ ticket_id: item.ticket_id, token: item.token, status: "sem_recibo" as const, erro: null }];
    return [];
  });
}

