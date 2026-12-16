export function hojeBrasilia(agora = new Date()) {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);
  const valor = (tipo: string) => partes.find(parte => parte.type === tipo)?.value;
  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

export function janelaLeitura(proximaLeitura: unknown, hoje = hojeBrasilia()) {
  const programada = String(proximaLeitura ?? "").slice(0, 10);
  const data = new Date(`${programada}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(programada) || !Number.isFinite(data.getTime()) || data.toISOString().slice(0, 10) !== programada) {
    return { permitida: false, texto: "O período de leitura aparecerá após o recebimento da fatura da concessionária com a próxima data de leitura." };
  }
  data.setUTCDate(data.getUTCDate() - 1);
  const fim = data.toISOString().slice(0, 10);
  data.setUTCDate(data.getUTCDate() - 5);
  const inicio = data.toISOString().slice(0, 10);
  const formatar = (iso: string) => iso.split("-").reverse().join("/");
  const permitida = hoje >= inicio && hoje <= fim;
  return { inicio, fim, programada, permitida, texto: hoje > fim
    ? `O prazo de leitura terminou em ${formatar(fim)}. Sem a leitura enviada no prazo, a concessionária poderá faturar por estimativa.`
    : `Envie sua leitura entre ${formatar(inicio)} e ${formatar(fim)}.${permitida ? " O período está aberto." : " Aguarde o início do período."}` };
}

export function proximaLeituraDaUnidade(faturas: any[] | undefined, id?: string, numero?: string, anexos?: any[], hoje = hojeBrasilia()) {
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
    const janela = janelaLeitura(iso, hoje);
    if (!("programada" in janela) || !janela.programada) continue;
    const mesAtual = hoje.slice(0, 7);
    if (janela.programada >= `${mesAtual}-01`) return janela.programada;

    // Aplica a mesma regra do registro no servidor para contas anexadas.
    const fimDoMes = new Date(`${mesAtual}-01T12:00:00Z`);
    fimDoMes.setUTCMonth(fimDoMes.getUTCMonth() + 1, 0);
    const dia = Math.min(Number(janela.programada.slice(8, 10)), fimDoMes.getUTCDate());
    return `${mesAtual}-${String(dia).padStart(2, "0")}`;
  }
}
