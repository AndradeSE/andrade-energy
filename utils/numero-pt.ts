/**
 * Lê números digitados no teclado brasileiro ou com ponto decimal. Só trata o
 * ponto como milhar quando o formato é inequívoco e o campo aceita milhares.
 */
export function numeroDigitado(valor: string, aceitaMilhar = true): number {
  const texto = String(valor ?? "").replace(/[R$\s]/g, "");
  if (!texto || !/^\d[\d.,]*$/.test(texto)) return NaN;
  if (texto.includes(",")) return Number(texto.replace(/\./g, "").replace(",", "."));
  if (aceitaMilhar && /^[1-9]\d{0,2}(\.\d{3})+$/.test(texto)) return Number(texto.replace(/\./g, ""));
  return Number(texto);
}

export function dataValida(valor: string): boolean {
  const partes = /^(\d{2})\/(\d{2})\/(20\d{2})$/.exec(valor);
  if (!partes) return false;
  const data = new Date(Number(partes[3]), Number(partes[2]) - 1, Number(partes[1]));
  return data.getDate() === Number(partes[1]) && data.getMonth() === Number(partes[2]) - 1;
}

export const mascaraData = (valor: string) => valor.replace(/\D/g, "").slice(0, 8).replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2");

const meses = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
export function ultimasCompetencias(quantidade: number, hoje = new Date()): string[] {
  return Array.from({ length: quantidade }, (_, indice) => {
    const data = new Date(hoje.getFullYear(), hoje.getMonth() - indice, 1);
    return `${meses[data.getMonth()]}/${data.getFullYear()}`;
  });
}

/** Últimos meses no formato MM/AAAA, do mais recente para o mais antigo. */
export function ultimosMeses(quantidade: number, hoje = new Date()): string[] {
  return Array.from({ length: quantidade }, (_, indice) => {
    const data = new Date(hoje.getFullYear(), hoje.getMonth() - indice, 1);
    return `${String(data.getMonth() + 1).padStart(2, "0")}/${data.getFullYear()}`;
  });
}
