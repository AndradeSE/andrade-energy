export function janelaLeitura(proximaLeitura: unknown, hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())) {
  // A janela abre 5 dias antes da próxima leitura da fatura e fecha 1 dia antes dela.
  const leitura = String(proximaLeitura ?? "").slice(0, 10);
  const data = new Date(`${leitura}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(leitura) || !Number.isFinite(data.getTime()) || data.toISOString().slice(0, 10) !== leitura) {
    return { permitida: false, texto: "O período de leitura aparecerá após o recebimento da fatura da concessionária com a próxima data de leitura." };
  }
  data.setUTCDate(data.getUTCDate() - 1);
  const fim = data.toISOString().slice(0, 10);
  data.setUTCDate(data.getUTCDate() - 4);
  const inicio = data.toISOString().slice(0, 10);
  const formatar = (iso: string) => iso.split("-").reverse().join("/");
  const permitida = hoje >= inicio && hoje <= fim;
  return { inicio, fim, permitida, texto: hoje > fim
    ? `O prazo de leitura terminou em ${formatar(fim)}. Sem a leitura enviada no prazo, a concessionária poderá faturar por estimativa.`
    : `Envie sua leitura entre ${formatar(inicio)} e ${formatar(fim)}.${permitida ? " O período está aberto." : " Aguarde o início do período."}` };
}

export function proximaLeituraDaUnidade(faturas: any[] | undefined, id?: string, numero?: string, anexos?: any[]) {
  const digitos = (valor: unknown) => String(valor ?? "").replace(/\D/g, "");
  const fatura = faturas?.find(item => item.unidade_consumidora_id
    ? item.unidade_consumidora_id === id
    : Boolean(digitos(numero)) && digitos(item.numero_instalacao) === digitos(numero));
  if (fatura?.proxima_leitura) return fatura.proxima_leitura;
  if (!digitos(numero)) return undefined;
  for (const anexo of anexos ?? []) {
    const dados = anexo.dadosFatura;
    if (digitos(dados?.uc ?? dados?.numero_instalacao) !== digitos(numero)) continue;
    const leitura = String(dados?.proximaLeitura ?? dados?.proxima_leitura ?? "");
    const iso = leitura.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");
    if ("inicio" in janelaLeitura(iso)) return iso;
  }
}
