/**
 * IDs de leitura que um aviso do Android representa no sino do app.
 * O push do servidor traz `notificacaoId`: o Gerador lista esse aviso como
 * `app-<id>` e o Consumidor como `<id>`, então os dois são marcados.
 * O alerta local de fatura traz `leituraId` igual ao ID usado no sino.
 */
export function notificationReadIdsFromData(data: unknown): string[] {
  if (!data || typeof data !== "object") return [];
  const { notificacaoId, leituraId } = data as Record<string, unknown>;
  const ids: string[] = [];
  const valido = (valor: unknown) => (typeof valor === "string" || typeof valor === "number") && String(valor).trim() !== "";
  if (valido(notificacaoId)) {
    const id = String(notificacaoId).trim().replace(/^app-/, "");
    ids.push(id, `app-${id}`);
  }
  if (valido(leituraId)) ids.push(String(leituraId).trim());
  return [...new Set(ids)];
}
