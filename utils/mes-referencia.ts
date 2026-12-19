// Mês de referência de uma leitura (pedido de 18/12): "dezembro de 2026" a partir da data
// programada (YYYY-MM-DD) ou do dia de hoje. Sem Intl, para funcionar igual em todo aparelho.
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function mesReferencia(iso?: string | null) {
  const d = iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`) : new Date();
  return Number.isNaN(d.getTime()) ? "" : `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}
