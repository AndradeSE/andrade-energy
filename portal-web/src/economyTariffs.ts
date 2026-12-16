export function tarifaDaTabela(html: string, classe: string, bandeira: number) {
  if (!["B1", "B2", "B3"].includes(classe) || ![0, 1, 2, 3].includes(bandeira)) throw Error("Selecione classe e bandeira válidas.");
  for (const table of html.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) ?? []) {
    const plain = table.replace(/<[^>]+>/g, " ").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ");
    if (!new RegExp(`${classe}\\s*[-–]?\\s*${classe === "B1" ? "Residencial Normal" : classe === "B2" ? "Rural" : "Demais classes"}`, "i").test(plain) || /Geração distribuída/i.test(plain)) continue;
    for (const row of table.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
      const cells = (row.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) ?? []).map(cell => cell.replace(/<[^>]+>/g, " ").trim());
      const prices = cells.map(cell => /^\s*(\d+,\d+)\s*$/.exec(cell)?.[1]).filter(Boolean);
      if (prices.length === 4) { const value = Number(prices[bandeira]!.replace(",", ".")); if (value > 0 && value < 10) return value; }
    }
  }
  throw Error("Tabela oficial não reconhecida. Informe a tarifa da fatura nas opções avançadas.");
}
export const decimalMask = (value: string, places = 8) => {
  const clean = (value.includes(",") ? value.replace(/\./g, "") : value.replace(".", ",")).replace(/[^\d,]/g, "").split(",");
  return clean[0].slice(0, 9) + (clean.length > 1 ? "," + clean.slice(1).join("").slice(0, places) : "");
};
export const decimalValue = (value: string) => Number(value.replace(/\./g, "").replace(",", "."));
export const decimalText = (value: number) => value.toLocaleString("pt-BR", { useGrouping: false, maximumFractionDigits: 8 });
