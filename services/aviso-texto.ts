/** Encurta números longos dos avisos: "5.012345678901234" vira "5,01". */
export function textoDoAviso(texto: unknown): string {
  return String(texto ?? "").replace(/(?<![\d.,/-])(\d+)[.,](\d{4,})(?![\d.,/-])/g, (_, inteiro: string, decimais: string) =>
    Number(`${inteiro}.${decimais}`).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
}

/** Aviso técnico de servidor: fica em Cotas de serviços, não no sino. */
export const avisoTecnico = (tipo: unknown) => String(tipo ?? "").toUpperCase() === "COTA_SERVICO";

export const ASSUNTOS = ["Faturas e pagamentos", "Contratos", "Operação", "Outros avisos"] as const;

export function assuntoDoAviso(aviso: { rota?: string; titulo?: string }): (typeof ASSUNTOS)[number] {
  const rota = String(aviso.rota ?? "").replace("/(tabs)", "");
  const titulo = String(aviso.titulo ?? "");
  if (/^\/(faturas|faturamento|financeiro|assinatura)/.test(rota) || /fatura|pagamento|receb|boleto|pix/i.test(titulo)) return "Faturas e pagamentos";
  if (/contrato/.test(rota) || /contrato|assinatura|minuta/i.test(titulo)) return "Contratos";
  if (/^\/(operacao|unidades|usinas)/.test(rota)) return "Operação";
  return "Outros avisos";
}
