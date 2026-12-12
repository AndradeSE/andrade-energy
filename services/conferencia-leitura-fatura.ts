import { invoiceReferencePeriod } from "../utils/uc-energy-balance";

export type ConferenciaLeitura = { confere: boolean; divergencias: string[] };

const digitos = (valor: unknown) => String(valor ?? "").replace(/\D/g, "").replace(/^0+/, "");
const maiusculo = (valor: unknown) => String(valor ?? "").trim().toUpperCase();
const palavras = (valor: unknown) => String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .split(/[^a-z0-9]+/).filter(palavra => palavra.length > 2);
const numero = (valor: unknown) => valor === null || valor === undefined || valor === "" ? NaN : Number(valor);
const DIA = 86400000;

function mesmoTitular(conta: unknown, cadastro: unknown) {
  const a = palavras(conta), b = palavras(cadastro);
  const [menor, maior] = a.length <= b.length ? [a, b] : [b, a];
  return menor.length >= 2 && menor.every(palavra => maior.includes(palavra));
}

function dataDaConta(valor: unknown) {
  const texto = String(valor ?? "").trim();
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto), iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  const [ano, mes, dia] = br ? [br[3], br[2], br[1]] : iso ? [iso[1], iso[2], iso[3]] : [];
  if (!ano) return undefined;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  return data.getUTCMonth() === Number(mes) - 1 && data.getUTCDate() === Number(dia) ? data.getTime() : undefined;
}

/**
 * Decide se a conta pode ser cobrada sem confirmação. A comparação usa o cadastro e as
 * faturas já emitidas, nunca só o próprio PDF. Qualquer dado ausente conta como divergência.
 */
export function conferirLeituraDaFatura({ dados, classificacao, nomeArquivo, unidades, faturas, hoje = new Date() }: {
  dados: any; classificacao?: string; nomeArquivo: string; unidades: any[]; faturas: any[]; hoje?: Date;
}): ConferenciaLeitura {
  const divergencias: string[] = [];
  const falta = (mensagem: string) => { divergencias.push(mensagem); };
  if (!/\.pdf$/i.test(nomeArquivo)) falta("O arquivo é uma foto, que tem mais chance de erro de leitura.");

  const uc = digitos(dados?.uc);
  const encontradas = uc ? unidades.filter(unidade => digitos(unidade.numero) === uc) : [];
  const unidade = encontradas.length === 1 ? encontradas[0] : undefined;
  if (!unidade) falta(uc ? "A UC da conta não foi encontrada na usina selecionada." : "A UC não foi identificada na conta.");
  else {
    if (maiusculo(unidade.status) !== "ATIVA") falta("A UC não está ativa no cadastro.");
    if (maiusculo(unidade.tipo) === "GERADORA") falta("A conta é da UC geradora.");
    const cliente = Array.isArray(unidade.clientes) ? unidade.clientes[0] : unidade.clientes;
    if (![cliente?.nome, unidade.titular].some(nome => mesmoTitular(dados?.cliente, nome))) falta("O nome na conta é diferente do cliente e do titular cadastrados.");
  }
  if (classificacao !== "CONSUMIDORA") falta("A conta registra energia injetada, como a de uma UC geradora.");

  const [ano, mes] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(hoje).split("-").map(Number);
  const competencia = invoiceReferencePeriod(dados?.referencia);
  const anterior = mes === 1 ? (ano - 1) * 100 + 12 : ano * 100 + mes - 1;
  if (competencia !== ano * 100 + mes && competencia !== anterior) falta("A competência não é a deste mês nem a do mês passado.");

  const doCadastro = faturas.filter(fatura => uc && digitos(fatura.numero_instalacao) === uc && !["CANCELADA", "CANCELADO", "EXCLUIDA"].includes(maiusculo(fatura.status)));
  if (competencia && doCadastro.some(fatura => invoiceReferencePeriod(fatura.referencia) === competencia)) falta("Já existe uma fatura desta competência para a UC.");

  const vencimento = dataDaConta(dados?.vencimento);
  const inicioDeHoje = dataDaConta(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(hoje))!;
  if (vencimento === undefined || vencimento < inicioDeHoje || vencimento > inicioDeHoje + 60 * DIA) falta("O vencimento já passou ou está fora do prazo normal.");

  const consumo = numero(dados?.consumo), total = numero(dados?.valorTotal), tarifa = numero(dados?.tarifaCheia), compensada = numero(dados?.energiaCompensada);
  if (!(total > 0)) falta("O valor da concessionária não foi lido.");
  if (!(tarifa >= 0.3 && tarifa <= 2.5)) falta("A tarifa lida está fora da faixa normal.");
  else if (consumo > 0 && total > consumo * tarifa * 1.5 + 150) falta("O valor da conta está alto demais para o consumo lido.");
  if (!(compensada >= 0) || compensada > consumo * 1.01) falta("A energia compensada não combina com o consumo.");

  const historico = doCadastro.filter(fatura => maiusculo(fatura.status) !== "RASCUNHO" && invoiceReferencePeriod(fatura.referencia) < competencia)
    .sort((a, b) => invoiceReferencePeriod(b.referencia) - invoiceReferencePeriod(a.referencia)).slice(0, 6);
  const consumos = historico.map(fatura => numero(fatura.consumo_kwh ?? fatura.consumo)).filter(valor => valor > 0);
  const media = consumos.length ? consumos.reduce((soma, valor) => soma + valor, 0) / consumos.length : numero(unidade?.consumo_medio_kwh);
  if (!(consumo > 0)) falta("O consumo não foi lido.");
  else if (!(media > 0)) falta("Ainda não há histórico de consumo desta UC para comparar.");
  else if (consumo < media * 0.5 || consumo > media * 1.5) falta(`O consumo de ${Math.round(consumo)} kWh foge da média de ${Math.round(media)} kWh.`);
  if (compensada === 0 && historico.length && numero(historico[0].energia_compensada) > 0) falta("A conta não mostra energia compensada, mas a anterior mostrava.");

  return { confere: divergencias.length === 0, divergencias };
}
