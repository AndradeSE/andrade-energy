import { invoiceDisplayStatus } from "./invoice-display-status";

const numero = (valor: unknown, moeda = false) => valor === null || valor === undefined || valor === "" || !Number.isFinite(Number(valor))
  ? "não informado"
  : Number(valor).toLocaleString("pt-BR", moeda ? { style: "currency", currency: "BRL" } : { maximumFractionDigits: 8 });

const data = (valor: unknown) => /^\d{4}-\d{2}-\d{2}/.test(String(valor ?? "")) ? String(valor).slice(0, 10).split("-").reverse().join("/") : "não informado";
const pagaNaCemig = (fatura: any) => fatura.pago_na_cemig === true || String(fatura.status ?? "").toUpperCase() === "PAGA_CEMIG";

/** Responde ao consumidor quais contas foram pagas direto à Cemig e quais ainda faltam. */
export function respostaContasPagasCemig(faturas: any[]) {
  const linha = (f: any) => `${f.referencia ?? "Referência não informada"} · vencimento ${data(f.vencimento)} · ${numero(f.valor_cemig, true)}`;
  const pagas = faturas.filter(pagaNaCemig);
  const aPagar = faturas.filter(f => (f.somente_conta_cemig === true || f.cobranca_status === "CEMIG") && !pagaNaCemig(f) && !invoiceDisplayStatus(f).paga);
  return [
    pagas.length ? `Contas que já constam como pagas na CEMIG:\n${pagas.slice(0, 12).map(linha).join("\n")}` : "Nenhuma conta desta unidade consta como paga direto à CEMIG.",
    aPagar.length ? `Para pagar direto à CEMIG:\n${aPagar.slice(0, 12).map(linha).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

/** Orientação de pagamento coerente com a fatura; não pede pagamento do que já foi quitado. */
function instrucaoPagamento(fatura: any) {
  const { paga } = invoiceDisplayStatus(fatura);
  if (pagaNaCemig(fatura)) return "Esta conta já consta como paga na CEMIG.";
  if (paga) return "Esta fatura já consta como paga no aplicativo.";
  if (fatura.somente_conta_cemig === true || fatura.cobranca_status === "CEMIG") return "Somente conta da CEMIG: pague apenas a conta original da CEMIG. Não há cobrança Andrade Energy nesta competência.";
  return fatura.fatura_somente_andrade === true ? "A conta da concessionária é paga separadamente." : "Fatura unificada: pague somente a fatura Andrade Energy; a conta CEMIG é demonstrativa.";
}

/** Reads only parsed invoice fields already authorized by the account API. */
export function resumoContaConcessionaria(fatura: any) {
  const cliente = fatura.clientes?.nome;
  return [
    `Conta da concessionária - UC ${fatura.numero_instalacao ?? "não informada"}, referência ${fatura.referencia ?? "não informada"}.`,
    cliente ? `Cliente cadastrado: ${cliente}.` : "",
    `Consumo: ${numero(fatura.consumo_kwh ?? fatura.consumo)} kWh.`,
    `Energia compensada: ${numero(fatura.energia_compensada)} kWh.`,
    `Parcela da concessionária: ${numero(fatura.valor_cemig, true)}.`,
    `Vencimento: ${data(fatura.vencimento)}.`,
    fatura.proxima_leitura ? `Próxima leitura: ${data(fatura.proxima_leitura)}.` : "",
    instrucaoPagamento(fatura),
    "Esses são os dados registrados no aplicativo após a leitura da fatura.",
  ].filter(Boolean).join("\n");
}

type ConsumoFatura = {
  id: string;
  consumo?: number | string | null;
  referencia?: string;
  created_at?: string;
  status?: string;
  numero_instalacao?: string;
  consumo_kwh?: number | string | null;
};

const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function competencia(fatura: ConsumoFatura) {
  const referencia = fatura.referencia?.trim().toLowerCase() ?? "";
  const iso = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(referencia);
  if (iso) return Number(iso[1]) * 100 + Number(iso[2]);
  const brasileira = /^(\d{1,2}|[a-z]{3})\/(20\d{2})$/.exec(referencia);
  if (!brasileira) return 0;
  const mes = Number(brasileira[1]) || meses.indexOf(brasileira[1]) + 1;
  return mes >= 1 && mes <= 12 ? Number(brasileira[2]) * 100 + mes : 0;
}

export function selecionarFaturasConsumo(faturas: ConsumoFatura[], mesAnterior = false) {
  const recentes = new Map<string, ConsumoFatura>();
  for (const fatura of faturas) {
    if (/^(RASCUNHO|CANCELAD[AO]|EXCLUID[AO])$/i.test(fatura.status ?? "")) continue;
    const uc = fatura.numero_instalacao?.replace(/\D/g, "");
    if (!uc) continue;
    const anterior = recentes.get(uc);
    if (!anterior || competencia(fatura) > competencia(anterior) ||
      (competencia(fatura) === competencia(anterior) && (fatura.created_at ?? "") > (anterior.created_at ?? ""))) {
      recentes.set(uc, fatura);
    }
  }

  if (mesAnterior) {
    for (const [uc, ultima] of recentes) {
      const atual = competencia(ultima);
      const anterior = atual % 100 === 1 ? atual - 89 : atual - 1;
      const fatura = faturas.filter(item =>
        item.numero_instalacao?.replace(/\D/g, "") === uc &&
        competencia(item) === anterior &&
        !/^(RASCUNHO|CANCELAD[AO]|EXCLUID[AO])$/i.test(item.status ?? "")
      ).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0];
      if (fatura) recentes.set(uc, fatura);
      else recentes.set(uc, { id: ultima.id, referencia: atual ? String(anterior % 100).padStart(2, "0") + "/" + Math.floor(anterior / 100) : undefined });
    }
  }
  return recentes;
}

export function resumoUltimoConsumo(faturas: ConsumoFatura[], mesAnterior = false) {
  const recentes = selecionarFaturasConsumo(faturas, mesAnterior);
  if (!recentes.size) return "Não encontrei fatura registrada para esse cliente ou UC.";
  return [...recentes].map(([uc, fatura]) => {
    const consumo = numero(fatura.consumo_kwh ?? fatura.consumo);
    const valor = consumo === "não informado" ? "consumo não informado na fatura" : consumo + " kWh";
    return "UC " + uc + " · " + (fatura.referencia ?? "referência não informada") + " · " + valor;
  }).join("\n");
}
