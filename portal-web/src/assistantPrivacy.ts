// Best-effort minimization, not a guarantee that free text contains no personal data.
export function minimizeAssistantText(text: string): string {
  return text
    .replace(/\b(?:senha|password|token|api[_ -]?key|chave de api|código de acesso|codigo de acesso)\s*[:=]\s*\S+/gi, "[credencial omitida]")
    .replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, "[credencial omitida]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[e-mail omitido]")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}[- ]?\d{2}\b/g, "[documento omitido]");
}
