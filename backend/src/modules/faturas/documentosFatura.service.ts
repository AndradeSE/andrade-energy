import { lerCodigos } from "./codigosCemig";
import { createHash } from "node:crypto";
import { estimarTotalCemigSemAndrade, prepararHistoricoFatura } from "./historicoFatura.policy";
import { chaveDemonstrativoConcessionaria, gerarDemonstrativoConcessionaria, deveGerarDemonstrativoConcessionaria, VERSAO_DEMONSTRATIVO_CONCESSIONARIA, referenciaDaContaCemig } from "./demonstrativoConcessionaria";
import { demonstrativoCompensacao } from "./descontoCompensacao.policy";
import PDFDocument from "pdfkit";
import { PDFDocument as PdfOriginal } from "@cantoo/pdf-lib";
import { AVISO_CONTA_CEMIG, pagamentoDiretoCemig, somenteOriginalParaConsumidor } from "./pagamentoCemig.policy";
import bwipjs from "bwip-js";
import QRCode from "qrcode";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { supabase } from "../../config/supabase";
import { caminhoDocumentoPrivado } from "../../utils/documentoPrivado";
import { extrairTextoDoBuffer } from "../../services/ocr/ocr.service";
import { prepararPdfParaDownload } from "../../services/ocr/pdfDownload.service";
import { interpretarFatura } from "../../services/ocr/parser.service";
import { identificarTipoGdDocumento, rotuloTipoGdDocumento } from "./tipoGdDocumento";

const BUCKET = "faturas";
export const VERSAO_LAYOUT_FATURA = "layout-20261016-v20-cemig-v1";
export const VERSAO_RELATORIO_CALCULO = "relatorio-calculo-20261118-v10";
const VERDE = "#107C5C";
const VERDE_ESCURO = "#07533D";
const VERDE_CLARO = "#E8F6F0";
const TEXTO = "#17312A";
const TEXTO_SECUNDARIO = "#5C6B65";
const BORDA = "#D8E7E0";
const LARGURA = 498;
const CAMINHOS_LOGO = [
  resolve(process.cwd(), "../assets/images/andrade-fatura-logo.png"),
  resolve(process.cwd(), "assets/images/andrade-fatura-logo.png"),
  resolve(process.cwd(), "../assets/images/andrade-logo-horizontal.png"),
  resolve(process.cwd(), "assets/images/andrade-logo-horizontal.png"),
];
const CAMINHOS_LOGO_WEB = [
  resolve(process.cwd(), "assets/andrade-portal-logo-final.png"),
  resolve(process.cwd(), "../assets/images/andrade-portal-logo-final.png"),
  resolve(process.cwd(), "assets/images/andrade-portal-logo-final.png"),
];

/** Na fatura o CPF aparece mascarado (LGPD); CNPJ é público e sai completo. */
function documentoMascarado(valor: unknown) {
  const digitos = String(valor ?? "").replace(/\D/g, "");
  if (digitos.length === 11) return `CPF ***.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-**`;
  if (digitos.length === 14) return `CNPJ ${cnpjFormatado(digitos)}`;
  return "CPF não informado";
}

function cnpjFormatado(valor: unknown) {
  const digitos = String(valor ?? "").replace(/\D/g, "");
  return digitos.length === 14 ? digitos.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : null;
}

function telefoneFormatado(valor: unknown) {
  const digitos = String(valor ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (digitos.length === 11) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  if (digitos.length === 10) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return null;
}

/** Só imprime e-mails com domínio plausível, para não espalhar um endereço digitado errado. */
function emailValido(valor: unknown) {
  const texto = String(valor ?? "").trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.(com|net|org|br|com\.br|net\.br|org\.br|eng\.br|ind\.br)$/.test(texto) ? texto : null;
}

/** Linha digitável em blocos, como nos boletos impressos. */
function linhaDigitavelEmBlocos(valor: unknown) {
  const d = String(valor ?? "").replace(/\D/g, "");
  if (d.length === 47) {
    return `${d.slice(0, 5)}.${d.slice(5, 10)} ${d.slice(10, 15)}.${d.slice(15, 21)} ${d.slice(21, 26)}.${d.slice(26, 32)} ${d.slice(32, 33)} ${d.slice(33)}`;
  }
  if (d.length === 48) return [0, 12, 24, 36].map((i) => `${d.slice(i, i + 11)}-${d.slice(i + 11, i + 12)}`).join(" ");
  return String(valor ?? "");
}

function ordemCompetencia(valor: unknown) {
  const meses = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
  const texto = String(valor ?? "").trim().toUpperCase();
  const nominal = /^([A-Z]{3})\/(\d{4})$/.exec(texto);
  if (nominal && meses.includes(nominal[1])) return Number(nominal[2]) * 12 + meses.indexOf(nominal[1]);
  const brasileira = /^(\d{1,2})\/(\d{4})$/.exec(texto);
  if (brasileira) return Number(brasileira[2]) * 12 + Number(brasileira[1]) - 1;
  const iso = /^(\d{4})-(\d{1,2})$/.exec(texto);
  return iso ? Number(iso[1]) * 12 + Number(iso[2]) - 1 : null;
}

function moeda(valor: unknown) {
  return Number(valor ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function numero(valor: unknown) {
  const convertido = Number(valor ?? 0);
  return Number.isFinite(convertido) ? convertido : 0;
}

function percentual(valor: unknown) {
  return `${numero(valor).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

function energia(valor: unknown) {
  return `${numero(valor).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kWh`;
}

function tarifaKwh(valor: unknown) {
  return `${numero(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  })}/kWh`;
}

function dataBrasileira(valor: unknown) {
  const texto = String(valor ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(texto);
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : texto || "Não informado";
}

function textoCurto(valor: unknown, maximo = 56) {
  const texto = String(valor ?? "").trim();
  return texto.length > maximo ? `${texto.slice(0, Math.max(0, maximo - 1)).trim()}…` : texto;
}

function codigoDeBarrasDaLinhaDigitavel(valor: unknown) {
  const linha = String(valor ?? "").replace(/\D/g, "");
  if (linha.length === 44) return linha;
  if (linha.length === 47) {
    return `${linha.slice(0, 4)}${linha.slice(32, 33)}${linha.slice(33, 47)}${linha.slice(4, 9)}${linha.slice(10, 20)}${linha.slice(21, 31)}`;
  }
  if (linha.length === 48) {
    return `${linha.slice(0, 11)}${linha.slice(12, 23)}${linha.slice(24, 35)}${linha.slice(36, 47)}`;
  }
  return null;
}

function formatarLinhaDigitavel(valor: unknown) {
  return String(valor ?? "").replace(/\s+/g, "").trim();
}

function desenharLinha(pdf: PDFKit.PDFDocument, y: number) {
  pdf.strokeColor(BORDA).lineWidth(1).moveTo(48, y).lineTo(48 + LARGURA, y).stroke();
}

function desenharLinhaDeValor(pdf: PDFKit.PDFDocument, y: number, rotulo: string, valor: string, destaque = false) {
  pdf.fillColor(destaque ? TEXTO : TEXTO_SECUNDARIO).font("Helvetica").fontSize(10).text(rotulo, 64, y, { width: 290 });
  pdf.fillColor(destaque ? VERDE_ESCURO : TEXTO).font(destaque ? "Helvetica-Bold" : "Helvetica").fontSize(destaque ? 12 : 10).text(valor, 365, y - (destaque ? 1 : 0), { width: 160, align: "right" });
}

function dataIso(valor: unknown) {
  const texto = String(valor ?? "").trim();
  const brasileira = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  return brasileira ? `${brasileira[3]}-${brasileira[2]}-${brasileira[1]}` : texto || null;
}

function temGD2(fatura: any) {
  return String(fatura.modalidade_faturamento ?? "").toUpperCase() === "COMPENSACAO" && (
    numero(fatura.custo_disponibilidade) > 0 ||
    (numero(fatura.tarifa_gd) > 0 && numero(fatura.tarifa_gd) < numero(fatura.tarifa_cheia))
  );
}

async function incluirDadosDaUCNaFatura(fatura: any) {
  const [clienteResultado, unidadeResultado] = await Promise.all([
    fatura.clientes?.nome && fatura.clientes?.cpf != null ? Promise.resolve({ data: fatura.clientes, error: null }) : (fatura.cliente_id
      ? supabase.from("clientes").select("id,nome,cpf,endereco,email,whatsapp").eq("id", fatura.cliente_id).maybeSingle()
      : Promise.resolve({ data: null, error: null })),
    fatura.unidades_consumidoras?.id ? Promise.resolve({ data: fatura.unidades_consumidoras, error: null }) : (fatura.unidade_consumidora_id
      ? supabase.from("unidades_consumidoras").select("id,numero,titular,cpf_titular,endereco,distribuidora,tipo_gd,usinas(tipo_gd)").eq("id", fatura.unidade_consumidora_id).maybeSingle()
      : Promise.resolve({ data: null, error: null })),
  ]);
  if (clienteResultado.error) throw clienteResultado.error;
  if (unidadeResultado.error) throw unidadeResultado.error;
  const cliente = clienteResultado.data ?? fatura.clientes ?? null;
  const unidade = unidadeResultado.data ?? fatura.unidades_consumidoras ?? null;

  // A fatura leva um resumo curto de economia para o cliente conseguir ver
  // a evolução sem precisar abrir várias competências no aplicativo.
  let historico: any[] = [];
  let erroHistorico: unknown = null;
  if (fatura.unidade_consumidora_id || (fatura.cliente_id && fatura.numero_instalacao)) {
    let consultaHistorico = supabase
      .from("faturas")
      .select("id,empresa_id,unidade_consumidora_id,numero_instalacao,status,referencia,energia_injetada,energia_compensada,consumo_kwh,consumo,tarifa_cheia,encargosAdicionais:dados_extraidos->encargosAdicionais,franquiaDisponibilidadeKwh:dados_extraidos->franquiaDisponibilidadeKwh,valor_total_unificado,valor_total,valor_usina,valor_andrade,valor_cemig,fatura_somente_andrade,economia_real,economia")
      .neq("status", "RASCUNHO").neq("status", "CANCELADA").neq("status", "CANCELADO")
      .order("created_at", { ascending: false })
      .limit(24);
    if (fatura.unidade_consumidora_id) {
      consultaHistorico = consultaHistorico.eq("unidade_consumidora_id", fatura.unidade_consumidora_id);
    } else {
      consultaHistorico = consultaHistorico.eq("cliente_id", fatura.cliente_id).eq("numero_instalacao", fatura.numero_instalacao);
    }
    if (fatura.empresa_id) consultaHistorico = consultaHistorico.eq("empresa_id", fatura.empresa_id);
    const resultadoHistorico = await consultaHistorico;
    historico = resultadoHistorico.data ?? [];
    erroHistorico = resultadoHistorico.error;
  }
  // O histórico é complementar: uma falha nele não impede a emissão do PDF.
  const historicoComAtual = erroHistorico ? [] : historico;
  if (!historicoComAtual.some((item: any) => item.id === fatura.id)) {
    historicoComAtual.unshift({
      id: fatura.id,
      referencia: fatura.referencia,
      economia_real: fatura.economia_real ?? fatura.economia,
    });
  }

  // Quem emite a fatura (CNPJ e contato do atendimento) vai no rodapé.
  let empresaEmissora: any = fatura.empresa_emissora ?? null;
  if (!empresaEmissora && fatura.empresa_id) {
    const { data } = await supabase.from("empresas")
      .select("nome,razao_social,documento,telefone_suporte,email_suporte")
      .eq("id", fatura.empresa_id).maybeSingle();
    empresaEmissora = data ?? null;
  }

  return {
    ...fatura,
    empresa_emissora: empresaEmissora,
    clientes: cliente,
    unidades_consumidoras: unidade,
    historico_economia: historicoComAtual.slice(0, 6).reverse(),
    historico_fatura: prepararHistoricoFatura(fatura, historico),
  };
}

async function preencherDadosTecnicosDaContaOriginal(fatura: any) {
  const referenciaCompensada = numero(fatura.energia_compensada) * numero(fatura.tarifa_cheia);
  const descontoLegado = String(fatura.modalidade_faturamento).toUpperCase() === "INJECAO"
    && Math.abs(numero(fatura.valor_referencia_sem_andrade) - referenciaCompensada) > 0.02;
  if (
    !descontoLegado &&
    fatura.leitura_anterior != null &&
    fatura.leitura_atual != null &&
    fatura.classificacao &&
    fatura.tensao &&
    fatura.proxima_leitura
  ) return fatura;
  const origem = String(fatura.pdf_cemig_url ?? "").trim();
  if (!origem) return fatura;

  try {
    const caminho = caminhoDocumentoPrivado(origem, BUCKET, String(process.env.SUPABASE_URL ?? ""));
    const { data, error } = await supabase.storage.from(BUCKET).download(caminho);
    if (error || !data) return fatura;
    const buffer = Buffer.from(await data.arrayBuffer());
    const extraida = interpretarFatura(await extrairTextoDoBuffer(buffer));
    const beneficio = descontoLegado && extraida.valorEnergiaConcessionaria != null
      ? demonstrativoCompensacao(fatura, Number(extraida.valorEnergiaConcessionaria)) : null;
    const tecnicos = {
      leitura_anterior: fatura.leitura_anterior ?? extraida.leituraAnterior ?? null,
      leitura_atual: fatura.leitura_atual ?? extraida.leituraAtual ?? null,
      fator_multiplicacao: fatura.fator_multiplicacao ?? extraida.fatorMultiplicacao ?? 1,
      tensao: fatura.tensao || extraida.tensao || null,
      classificacao: fatura.classificacao || extraida.classificacao || null,
      tipo_ligacao: fatura.tipo_ligacao || extraida.tipoLigacao || null,
      valor_iluminacao_publica: numero(fatura.valor_iluminacao_publica) || extraida.valorIluminacaoPublica || 0,
      valor_bandeira: numero(fatura.valor_bandeira) || extraida.valorBandeira || 0,
      valor_impostos: numero(fatura.valor_impostos) || extraida.valorImpostos || 0,
      proxima_leitura: fatura.proxima_leitura ?? dataIso(extraida.proximaLeitura),
    };
    if (fatura.id) {
      const { error } = await supabase.from("faturas").update({ ...tecnicos, ...beneficio }).eq("id", fatura.id);
      if (error) throw error;
    }
    return {
      ...fatura,
      ...tecnicos,
      ...beneficio,
      tipo_gd_documento: extraida.tipoGd,
      proxima_leitura: tecnicos.proxima_leitura,
    };
  } catch {
    return fatura;
  }
}

function desenharLogoNoCabecalho(pdf: PDFKit.PDFDocument) {
  const caminhoLogo = CAMINHOS_LOGO_WEB.find((caminho) => existsSync(caminho))
    ?? CAMINHOS_LOGO.find((caminho) => existsSync(caminho));
  if (caminhoLogo) {
    pdf.image(caminhoLogo, 48, 9, { fit: [188, 84] });
    return;
  }
  pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(19).text("ANDRADE", 48, 30);
  pdf.fillColor("#D99E00").rect(48, 55, 108, 3).fill();
  pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8).text("E N E R G Y", 166, 51);
}

/** Gera a fatura que o cliente recebe e pode baixar no aplicativo. */
export async function gerarPdfFatura(fatura: any, tipo: "USINA" | "UNIFICADA", slip?: Awaited<ReturnType<typeof lerCodigos>>) {
  fatura = await incluirDadosDaUCNaFatura(await preencherDadosTecnicosDaContaOriginal(fatura));
  const diretoCemig = pagamentoDiretoCemig(fatura);
  const codigoPix = diretoCemig ? slip?.pix ?? "" : String(fatura.codigo_pix ?? "").trim();
  const linhaDigitavel = diretoCemig ? "" : formatarLinhaDigitavel(fatura.linha_digitavel);
  const codigoBarras = diretoCemig ? slip?.bar ?? null : String(fatura.codigo_barras ?? "").replace(/\D/g, "") || codigoDeBarrasDaLinhaDigitavel(linhaDigitavel);
  const [imagemQrCode, imagemCodigoBarras] = await Promise.all([
    codigoPix
      ? QRCode.toBuffer(codigoPix, { type: "png", width: 240, margin: 1, errorCorrectionLevel: "M" }).catch(() => null)
      : Promise.resolve(null),
    codigoBarras
      ? bwipjs.toBuffer({ bcid: "interleaved2of5", text: codigoBarras, scale: 3, height: 12, includetext: false, padding: 0 }).catch(() => null)
      : Promise.resolve(null),
  ]);
  if (slip && (!imagemQrCode || !imagemCodigoBarras)) throw Error("Códigos indisponíveis");
  return new Promise<Buffer>((resolve, reject) => {
    const pdf = new PDFDocument({
      size: "A4",
      margins: { top: 48, right: 48, bottom: 24, left: 48 },
      info: { Title: `Fatura Andrade Energy - ${fatura.referencia ?? "energia"}` },
    });
    const partes: Buffer[] = [];
    pdf.on("data", (parte) => partes.push(parte));
    pdf.on("end", () => resolve(Buffer.concat(partes)));
    pdf.on("error", reject);

    const valorCemigOriginal = numero(fatura.valor_cemig);
    const valorCemig = numero(fatura.valor_cemig_repassado ?? fatura.valor_cemig);
    const valorUsina = numero(fatura.valor_usina ?? fatura.valor_andrade);
    const faturaSomenteAndrade = Boolean(fatura.fatura_somente_andrade);
    const documentoUnificado = tipo === "UNIFICADA" && !faturaSomenteAndrade;
    const valorTotal = documentoUnificado ? numero(fatura.valor_total_unificado ?? fatura.valor_total) : valorUsina;
    const economiaReal = numero(fatura.economia_real ?? fatura.economia);
    const valorTotalDoMes = documentoUnificado ? valorTotal : valorCemigOriginal + valorUsina;
    const totalCemigSemAndrade = estimarTotalCemigSemAndrade(fatura);
    const valorSemAndrade = totalCemigSemAndrade ?? Math.max(0, valorTotalDoMes + economiaReal);
    const descontoReal = numero(fatura.desconto_real_percentual);
    const consumoKwh = numero(fatura.consumo_kwh ?? fatura.consumo);
    const energiaInjetada = numero(fatura.energia_injetada);
    const energiaCompensada = numero(fatura.energia_compensada);
    const saldoCreditos = numero(fatura.saldo_atual);
    const energiaCobrada = numero(fatura.base_calculo_kwh ?? fatura.energia_compensada ?? fatura.consumo_kwh ?? fatura.consumo);
    const tarifaCheia = numero(fatura.tarifa_cheia) || (energiaCobrada > 0 ? numero(fatura.valor_energia_cheia) / energiaCobrada : 0);
    const tarifaAndrade = numero(fatura.tarifa_andrade) || (energiaCobrada > 0 ? valorUsina / energiaCobrada : 0);
    const valorEnergiaCheia = numero(fatura.valor_energia_cheia) || energiaCobrada * tarifaCheia;
    const cliente = fatura.clientes ?? {};
    const unidade = fatura.unidades_consumidoras ?? {};
    // Mantemos na Andrade os mesmos dados que identificam a conta CEMIG:
    // titular, documento, UC, concessionária e endereço da unidade.
    const titular = cliente.nome || "Cliente não informado";
    const documento = documentoMascarado(cliente.cpf);
    const endereco = unidade.endereco ?? cliente.endereco ?? "Endereço não informado";
    const possuiGD2 = temGD2(fatura);
    const disponibilidadeComposicao = numero(fatura.custo_disponibilidade_repassado) || (!energiaCompensada ? numero(fatura.custo_disponibilidade) : 0);
    const fioBComposicao = numero(fatura.diferenca_fio_b_repassada);
    const iluminacaoPublica = numero(fatura.valor_iluminacao_publica);
    const bandeiraComposicao = numero(fatura.valor_bandeira);
    const valorCemigComposicao = Math.max(0, valorCemig);
    const custosIdentificados = disponibilidadeComposicao + fioBComposicao + iluminacaoPublica + bandeiraComposicao;
    const impostosLidos = numero(fatura.valor_impostos);
    const impostos = impostosLidos > valorCemigComposicao * 0.55
      ? 0
      : Math.min(impostosLidos, Math.max(0, valorCemigComposicao - custosIdentificados));
    const energiaEEncargos = Math.max(0, valorCemigComposicao - custosIdentificados - impostos);
    // A fatura separada cobra exclusivamente a Andrade. Componentes que
    // permanecem na concessionária não podem aparecer no gráfico dessa
    // cobrança, ainda que tenham sido usados no cálculo comparativo.
    // Paleta única: tons de verde da marca, cinzas e um único amarelo de contraste.
    const composicaoTarifaria = (documentoUnificado
      ? [
          { rotulo: "Energia da usina", valor: valorUsina, cor: VERDE, complemento: energia(energiaCobrada) },
          { rotulo: "Taxa de uso da rede (Fio B)", valor: fioBComposicao, cor: "#4E8B74", complemento: null },
          { rotulo: "Outros itens da conta Cemig", valor: energiaEEncargos, cor: "#86BBA3", complemento: null },
          { rotulo: "Custo mínimo da Cemig", valor: disponibilidadeComposicao, cor: "#B5D3C4", complemento: null },
          { rotulo: "Iluminação pública", valor: iluminacaoPublica, cor: "#9AA8A1", complemento: null },
          { rotulo: "Bandeira tarifária", valor: bandeiraComposicao, cor: "#E2B53B", complemento: null },
          { rotulo: "Impostos", valor: impostos, cor: "#6F7F78", complemento: null },
        ]
      : [
          { rotulo: "Cobrado pela Andrade", valor: valorTotal, cor: VERDE, complemento: energia(energiaCobrada) },
        ]).filter((item) => item.valor > 0);
    const totalComposicao = composicaoTarifaria.reduce((soma, item) => soma + item.valor, 0);
    const y = { dados: 124, total: 240, aviso: 356, composicao: 412, inferior: 482, creditos: 660, graficos: 720, rodape: 804 };
    const verdeCabecalho = "#063C25";
    const AMARELO = "#F6CC32";
    const desenharCartao = (x: number, top: number, largura: number, altura: number, fundo = "#FFFFFF") => {
      pdf.roundedRect(x, top, largura, altura, 7).fill(fundo);
      pdf.roundedRect(x, top, largura, altura, 7).strokeColor(BORDA).lineWidth(0.7).stroke();
    };
    const empresa = fatura.empresa_emissora ?? {};
    const numeroFatura = String(fatura.id ?? "").replace(/-/g, "").slice(0, 8).toUpperCase();
    const emissao = fatura.emissao ?? fatura.data_emissao ?? fatura.created_at;

    // Cabeçalho compacto do modelo aprovado.
    pdf.rect(0, 0, 595, 842).fill("#E9F1ED");
    pdf.rect(0, 0, 595, 112).fill(verdeCabecalho);
    // Usa a mesma arte clara do cabeçalho web, preservando sua proporção.
    const caminhoLogoFatura = CAMINHOS_LOGO_WEB.find((caminho) => existsSync(caminho))
      ?? CAMINHOS_LOGO.find((caminho) => caminho.includes("andrade-fatura-logo") && existsSync(caminho));
    if (caminhoLogoFatura) {
      pdf.image(caminhoLogoFatura, 30, 21, { fit: [255, 70] });
    } else {
      pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(23).text("ANDRADE", 54, 36);
      pdf.fillColor("#EAF6EF").font("Helvetica-Bold").fontSize(7.2).text("E N E R G Y", 86, 70);
    }
    const desenharCalendario = (x: number, top: number) => {
      pdf.roundedRect(x, top, 16, 15, 2).strokeColor("#FFC400").lineWidth(1.5).stroke();
      pdf.moveTo(x, top + 5).lineTo(x + 16, top + 5).stroke();
      pdf.moveTo(x + 4, top - 2).lineTo(x + 4, top + 3).stroke();
      pdf.moveTo(x + 12, top - 2).lineTo(x + 12, top + 3).stroke();
    };
    desenharCalendario(342, 37);
    desenharCalendario(467, 37);
    pdf.fillColor("#D8F0E3").font("Helvetica-Bold").fontSize(7).text("REFERÊNCIA", 365, 35);
    pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11).text(fatura.referencia ?? "Não informada", 365, 47);
    pdf.strokeColor("#6BA18A").lineWidth(0.6).moveTo(449, 36).lineTo(449, 59).stroke();
    pdf.fillColor("#D8F0E3").font("Helvetica-Bold").fontSize(7).text(slip ? "PRAZO ANDRADE" : "VENCIMENTO", 490, 35, { width: 88, lineBreak: false });
    pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11).text(dataBrasileira(fatura.vencimento), 490, 47, { width: 88, lineBreak: false });
    const identificacao = [numeroFatura ? `Fatura nº ${numeroFatura}` : null, emissao ? `Emitida em ${dataBrasileira(String(emissao).slice(0, 10))}` : null].filter(Boolean).join("  ·  ");
    pdf.fillColor("#D8F0E3").font("Helvetica").fontSize(7.5).text(identificacao, 330, 78, { width: 216, align: "right", lineBreak: false });

    // Identificação do titular e da unidade.
    desenharCartao(48, y.dados, 230, 106, "#FBF7EC");
    desenharCartao(288, y.dados, 258, 106, "#F2F7F3");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7.5).text("DADOS DO CLIENTE", 62, y.dados + 12);
    pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(10).text(textoCurto(titular, 40).toUpperCase(), 62, y.dados + 27, { width: 206, height: 14, ellipsis: true });
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(7.5).text(textoCurto(endereco, 140), 62, y.dados + 45, { width: 206, height: 36, lineGap: 2, ellipsis: true });
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(7.5).text(documento, 62, y.dados + 86);
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7.5).text("UNIDADE CONSUMIDORA (UC)", 302, y.dados + 12);
    pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(9).text(`UC ${fatura.numero_instalacao ?? unidade.numero ?? "não informada"}`, 302, y.dados + 27);
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(7.5).text(textoCurto(`Classificação: ${fatura.classificacao ?? unidade.classificacao ?? "Não informada"}`, 64), 302, y.dados + 42, { width: 232, lineBreak: false });
    const tensao = fatura.tensao ?? unidade.tensao;
    const tipoLigacao = String(fatura.tipo_ligacao ?? "").toLowerCase();
    const ligacao = tipoLigacao ? `${tipoLigacao.charAt(0).toUpperCase()}${tipoLigacao.slice(1)}` : "Não informada";
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(7.5).text(tensao ? `Tensão: ${tensao}` : `Ligação: ${ligacao}`, 302, y.dados + 55);
    const leituraAnterior = fatura.leitura_anterior;
    const leituraAtual = fatura.leitura_atual;
    const fator = numero(fatura.fator_multiplicacao) || 1;
    const leituraConhecida = leituraAnterior != null && leituraAtual != null;
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(7.5).text(
      leituraConhecida ? `Leitura anterior ${leituraAnterior}  ·  leitura atual ${leituraAtual}` : "Leituras não informadas",
      302, y.dados + 68,
    );
    pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(8).text(`Consumo do mês: ${energia(consumoKwh)}`, 302, y.dados + 83);
    if (leituraConhecida && fator > 1) {
      pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(7).text(`(${leituraAtual} - ${leituraAnterior}) × fator do medidor ${numero(fator).toLocaleString("pt-BR")}`, 302, y.dados + 94);
    }

    // Painel principal: total à esquerda, economia em destaque à direita.
    desenharCartao(48, y.total, LARGURA, 108, VERDE_ESCURO);
    pdf.strokeColor("#4D8A76").moveTo(297, y.total + 18).lineTo(297, y.total + 90).stroke();
    pdf.fillColor(AMARELO).font("Helvetica-Bold").fontSize(8.5).text("TOTAL A PAGAR", 67, y.total + 16);
    pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(29).text(moeda(valorTotal), 67, y.total + 30);
    pdf.fillColor("#D8EEE6").font("Helvetica").fontSize(7.5).text(documentoUnificado ? "Fatura unificada: a conta Cemig já está incluída." : "Valor referente somente à Andrade Energy.", 67, y.total + 65, { width: 222 });
    pdf.fillColor("#D8EEE6").font("Helvetica").fontSize(7).text(`Preço Cemig ${tarifaKwh(tarifaCheia)}  ·  Preço Andrade ${tarifaKwh(tarifaAndrade)}`, 67, y.total + 82, { width: 222 });
    pdf.fillColor(AMARELO).font("Helvetica-Bold").fontSize(8.5).text("VOCÊ ECONOMIZOU ESTE MÊS", 316, y.total + 16);
    pdf.fillColor(AMARELO).font("Helvetica-Bold").fontSize(24).text(moeda(economiaReal), 316, y.total + 30);
    pdf.fillColor("#D8EEE6").font("Helvetica").fontSize(7.5).text(
      `Sem a Andrade, a conta Cemig seria ${moeda(valorSemAndrade)}${totalCemigSemAndrade === null ? "" : " (estimativa)"}.`,
      316, y.total + 60, { width: 220 },
    );
    pdf.fillColor("#D8EEE6").font("Helvetica").fontSize(7).text(`Desconto na energia compensável: ${fatura.desconto_real_percentual == null ? "não informado" : percentual(descontoReal)}`, 316, y.total + 73, { width: 220 });
    // Economia somada das competências já emitidas desta UC (sem repetir refaturamentos).
    const economiasPorMes = new Map<string, number>();
    const ordemAtual = ordemCompetencia(fatura.referencia);
    for (const item of [...(fatura.historico_economia ?? [])].reverse()) {
      const chave = String(item.referencia ?? "").toUpperCase();
      const ordem = ordemCompetencia(chave);
      // Ao regerar um mês antigo, meses posteriores não entram na soma.
      if (ordemAtual !== null && ordem !== null && ordem > ordemAtual) continue;
      if (chave && !economiasPorMes.has(chave)) economiasPorMes.set(chave, numero(item.economia_real ?? item.economia));
    }
    economiasPorMes.set(String(fatura.referencia ?? "").toUpperCase(), economiaReal);
    if (economiasPorMes.size > 1) {
      const acumulada = [...economiasPorMes.values()].reduce((soma, valor) => soma + valor, 0);
      pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.5).text(`Economia nos últimos ${economiasPorMes.size} meses: ${moeda(acumulada)}`, 316, y.total + 86, { width: 220 });
    }

    pdf.roundedRect(48, y.aviso, LARGURA, 44, 6).fill(faturaSomenteAndrade ? "#FFF0D8" : "#FFF7E7");
    pdf.roundedRect(48, y.aviso, LARGURA, 44, 6).strokeColor(faturaSomenteAndrade ? "#DC8A00" : "#F0C36C").lineWidth(faturaSomenteAndrade ? 1.1 : 0.7).stroke();
    const avisoCustos = faturaSomenteAndrade
      ? "ATENÇÃO: PAGUE TAMBÉM A CONTA DA CEMIG. ESTA COBRANÇA É SOMENTE DA ANDRADE ENERGY."
      : possuiGD2
        ? "Pague somente esta fatura. A taxa de uso da rede (Fio B) e os demais custos obrigatórios da Cemig já estão no total."
        : "Pague somente esta fatura. Os custos obrigatórios da Cemig já estão no total.";
    pdf.fillColor(faturaSomenteAndrade ? "#9A4F00" : "#A36500").font("Helvetica-Bold").fontSize(7.5).text(avisoCustos, 64, y.aviso + 9, { width: 466, align: "center", lineGap: 1 });
    pdf.fillColor("#855B18").font("Helvetica").fontSize(7).text("Multas, iluminação pública, bandeiras e encargos extraordinários não entram no cálculo do desconto.", 64, y.aviso + 27, { width: 466, align: "center", lineGap: 1 });

    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(8.5).text(documentoUnificado ? "COMO CHEGAMOS AO TOTAL" : "COMO CHEGAMOS À COBRANÇA", 48, y.composicao - 4);
    const cards = documentoUnificado
      ? [["1", "CONTA CEMIG", moeda(valorCemig)], ["2", `ENERGIA ANDRADE (${energia(energiaCobrada)})`, moeda(valorUsina)], ["3", "TOTAL A PAGAR", moeda(valorTotal)]]
      : [
          ["1", `${energia(energiaCobrada)} × ${tarifaKwh(tarifaCheia)}`, moeda(valorEnergiaCheia)],
          ["2", "PREÇO ANDRADE NESTE MÊS", tarifaKwh(tarifaAndrade)],
          ["3", "TOTAL ANDRADE ENERGY", moeda(valorTotal)],
        ];
    cards.forEach(([ordem, titulo, valor], indice) => {
      const quantidade = cards.length;
      const espaco = 18;
      const larguraCard = (LARGURA - espaco * (quantidade - 1)) / quantidade;
      const x = 48 + indice * (larguraCard + espaco);
      const topo = y.composicao + 8;
      desenharCartao(x, topo, larguraCard, 56, indice === 1 ? "#F2F7F3" : "#FBFAF4");
      pdf.circle(x + 16, topo + 16, 9).fill(VERDE_ESCURO);
      pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8).text(ordem, x + 13.6, topo + 12.2);
      pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica-Bold").fontSize(7).text(titulo, x + 31, topo + 9, { width: larguraCard - 38, height: 18, ellipsis: true });
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(13).text(valor, x + 10, topo + 33, { width: larguraCard - 20, align: "center" });
      if (indice < quantidade - 1) {
        const centroOperador = x + larguraCard + espaco / 2;
        pdf.circle(centroOperador, topo + 28, 8.5).fill("#D6EEE3");
        const operador = documentoUnificado ? (indice === 0 ? "+" : "=") : "›";
        pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(12).text(operador, centroOperador - 3.6, topo + 21.5);
      }
    });

    // Composição da cobrança e área de pagamento lado a lado.
    const alturaInferior = 170;
    desenharCartao(48, y.inferior, 238, alturaInferior, "#F7F1DF");
    desenharCartao(296, y.inferior, 250, alturaInferior, "#F2F7F3");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(8).text("COMPOSIÇÃO DA FATURA", 61, y.inferior + 12);
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(8).text("PAGAMENTO", 309, y.inferior + 12);
    // Barras horizontais: cada item ocupa uma linha legível, sem legenda separada.
    const passoComposicao = Math.min(24, 124 / Math.max(1, composicaoTarifaria.length));
    composicaoTarifaria.forEach((item, indice) => {
      const topo = y.inferior + 30 + indice * passoComposicao;
      const proporcao = totalComposicao > 0 ? item.valor / totalComposicao * 100 : 0;
      pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(7).text(item.rotulo, 61, topo, { width: 130, lineBreak: false, ellipsis: true });
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7).text(moeda(item.valor), 186, topo, { width: 86, align: "right", lineBreak: false });
      pdf.roundedRect(61, topo + 9.5, 211, 4, 2).fill("#E9E2CB");
      pdf.roundedRect(61, topo + 9.5, Math.max(2, 211 * proporcao / 100), 4, 2).fill(item.cor);
    });
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(6.5).text(`Total: ${moeda(documentoUnificado ? valorTotalDoMes : valorTotal)}. Tributos podem estar embutidos nas tarifas.`, 61, y.inferior + alturaInferior - 15, { width: 211 });
    if (diretoCemig && slip && imagemQrCode && imagemCodigoBarras) {
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(9).text("Pix da CEMIG",400,y.inferior+38);
      pdf.fillColor(TEXTO).font("Helvetica").fontSize(8).text("Pague apenas à CEMIG. Confira o beneficiário no banco.",400,y.inferior+56,{width:132});
      if(slip.due) pdf.text("Vencimento CEMIG: "+slip.due,400,y.inferior+88,{width:132});
      pdf.image(imagemQrCode,312,y.inferior+30,{width:76,height:76});
      pdf.image(imagemCodigoBarras,304,y.inferior+116,{width:241,height:25});
      pdf.fillColor(TEXTO).font("Courier").fontSize(7).text(slip.bar,310,y.inferior+145,{width:224,align:"center"});
    } else if (diretoCemig) {
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(9)
        .text("Pagamento direto à CEMIG", 313, y.inferior + 35, { width: 216 });
      pdf.fillColor(TEXTO).font("Helvetica").fontSize(8)
        .text("Use o Pix ou o código de barras da conta original da CEMIG. Consulte a conta ao final deste PDF ou abra a conta original no portal.", 313, y.inferior + 54, { width: 216, lineGap: 3 });
    } else {
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7).text("PIX", 309, y.inferior + 27);
      pdf.roundedRect(309, y.inferior + 38, 72, 72, 3).fill("#FFFFFF");
      if (imagemQrCode) {
        pdf.image(imagemQrCode, 312, y.inferior + 41, { fit: [66, 66], align: "center", valign: "center" });
        pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7).text("PIX COPIA E COLA", 389, y.inferior + 27);
        pdf.fillColor(TEXTO).font("Courier").fontSize(5.6).text(codigoPix, 389, y.inferior + 38, { width: 146, height: 72, lineGap: 0.5, ellipsis: true });
      } else {
        pdf.roundedRect(309, y.inferior + 38, 72, 72, 3).strokeColor("#9DB5AA").dash(2, { space: 2 }).stroke().undash();
        pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica-Bold").fontSize(6.5).text("PIX disponível\napós a emissão", 316, y.inferior + 64, { width: 58, align: "center" });
      }
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7).text("BOLETO", 309, y.inferior + 116);
      if (imagemCodigoBarras) {
        pdf.image(imagemCodigoBarras, 309, y.inferior + 126, { fit: [226, 22], valign: "center" });
        pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(7.2).text(linhaDigitavelEmBlocos(linhaDigitavel), 305, y.inferior + 152, { width: 234, align: "center", lineBreak: false });
      } else {
        pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica-Bold").fontSize(7).text("Código de barras disponível após a emissão.", 309, y.inferior + 132, { width: 226 });
      }
    }

    // Energia do mês: cada número aparece uma única vez na página.
    const miniCards = [
      ["ENERGIA INJETADA\nPELA USINA", energia(energiaInjetada)],
      ["ENERGIA\nCOMPENSADA", energia(energiaCompensada)],
      ["SALDO DE\nENERGIA", energia(saldoCreditos)],
      ["PRÓXIMA\nLEITURA", fatura.proxima_leitura ? dataBrasileira(fatura.proxima_leitura) : "Não identificada"],
    ];
    const larguraMini = (LARGURA - 8 * 3) / 4;
    miniCards.forEach(([titulo, valor], indice) => {
      const x = 48 + indice * (larguraMini + 8);
      desenharCartao(x, y.creditos, larguraMini, 52, indice % 2 === 0 ? "#F2F8F4" : "#FBF8EE");
      pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica-Bold").fontSize(7).text(titulo, x + 8, y.creditos + 8, { width: larguraMini - 16, height: 20, lineGap: 1, align: "center" });
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text(valor, x + 6, y.creditos + 32, { width: larguraMini - 12, align: "center", lineBreak: false });
    });

    const historicoFatura = fatura.historico_fatura ?? [];
    const top = y.graficos;
    const kwh = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
    const reais = (valor: number) => valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const [x, largura, titulo] of [[48, 238, "SOBRA DO MÊS PARA O SALDO · kWh"], [296, 250, "SUA CONTA SEM E COM A ANDRADE · R$"]] as const) {
      desenharCartao(x, top, largura, 78, "#F7FBF8");
      pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7).text(titulo, x + 12, top + 8, { width: largura - 24 });
      const contas = x === 296;
      const max = Math.max(1, ...historicoFatura.flatMap((h: any) => contas ? [h.sem ?? 0, h.com ?? 0] : [h.excedente ?? 0]));
      const base = top + 58;
      if (!contas) pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(6.3).text("Energia injetada que passou da compensada e foi para o saldo.", x + 12, top + 18, { width: largura - 24, lineBreak: false });
      pdf.moveTo(x + 12, base).lineTo(x + largura - 12, base).strokeColor("#D5E1D9").lineWidth(0.5).stroke();
      // As barras se distribuem pela quantidade real de meses, sem espaço vazio.
      const slot = (largura - 24) / Math.max(1, historicoFatura.length);
      historicoFatura.forEach((h: any, i: number) => {
        const centro = x + 12 + slot * (i + 0.5);
        const larguraBarra = contas ? 16 : 20;
        const barras = contas
          ? [[h.sem, "#B7C3BD", centro - 21], [h.com, VERDE, centro + 5]]
          : [[h.excedente, "#4E8B74", centro - larguraBarra / 2]];
        barras.forEach(([v, cor, bx]) => {
          const xx = Number(bx);
          if (v === null || v === undefined) {
            pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(6).text("—", xx, base - 9, { width: larguraBarra, align: "center" });
            return;
          }
          const valor = Number(v), altura = 24 * valor / max;
          if (altura > 0) pdf.roundedRect(xx, base - altura, larguraBarra, altura, Math.min(2, altura / 2)).fill(String(cor));
          const rotulo = contas ? reais(valor) : kwh(valor);
          const larguraRotulo = contas ? Math.min(slot / 2 - 1, 25) : Math.min(slot, 44);
          const centroBarra = xx + larguraBarra / 2;
          pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(6);
          const fonteRotulo = Math.min(6, 6 * larguraRotulo / Math.max(larguraRotulo, pdf.widthOfString(rotulo)));
          pdf.fontSize(fonteRotulo).text(rotulo, centroBarra - larguraRotulo / 2, base - altura - 8, { width: larguraRotulo, align: "center", lineBreak: false });
        });
        pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica-Bold").fontSize(6.5).text(h.mes, centro - 20, base + 3, { width: 40, align: "center" });
      });
      if (!historicoFatura.length) pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(7).text("Histórico indisponível", x + 12, top + 38, { width: largura - 24, align: "center" });
      if (contas) {
        const centroLegenda = top + 70;
        for (const [deslocamento, cor, legenda] of [[60, "#B7C3BD", "Sem Andrade"], [140, VERDE, "Com Andrade"]] as const) {
          pdf.roundedRect(x + deslocamento, centroLegenda - 2.5, 5, 5, 1).fill(cor);
          pdf.fillColor(TEXTO).font("Helvetica").fontSize(6.5).text(legenda, x + deslocamento + 8, centroLegenda, { width: 70, lineBreak: false, baseline: "middle" });
        }
      }
    }

    // Rodapé com quem emite e como falar com o atendimento. Fica abaixo da
    // margem inferior padrão; sem zerá-la o PDFKit criaria páginas extras.
    pdf.page.margins.bottom = 0;
    pdf.roundedRect(48, y.rodape, LARGURA, 28, 5).fill("#DCEBE3");
    const contato = [
      empresa.razao_social || empresa.nome || "Andrade Energy",
      cnpjFormatado(empresa.documento) ? `CNPJ ${cnpjFormatado(empresa.documento)}` : null,
      telefoneFormatado(empresa.telefone_suporte) ? `WhatsApp ${telefoneFormatado(empresa.telefone_suporte)}` : null,
      emailValido(empresa.email_suporte),
    ].filter(Boolean).join("   ·   ");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(7).text(contato, 56, y.rodape + 6, { width: LARGURA - 16, align: "center", lineBreak: false });
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(6.5).text("Você escolhe economia. O planeta agradece.", 56, y.rodape + 17, { width: LARGURA - 16, align: "center", lineBreak: false });

    pdf.end();
  });
}

/**
 * Memória de cálculo entregue junto da fatura. O documento usa somente os
 * valores efetivamente persistidos no faturamento, para que cliente e gestor
 * consigam reproduzir o total sem depender de estimativas da interface.
 */
export async function gerarPdfRelatorioCalculo(fatura: any) {
  fatura = await incluirDadosDaUCNaFatura(await preencherDadosTecnicosDaContaOriginal(fatura));
  return new Promise<Buffer>((resolve, reject) => {
    const pdf = new PDFDocument({
      size: "A4",
      margins: { top: 42, right: 48, bottom: 42, left: 48 },
      info: { Title: `Memória de cálculo - ${fatura.referencia ?? "fatura"}` },
    });
    const partes: Buffer[] = [];
    pdf.on("data", (parte) => partes.push(parte));
    pdf.on("end", () => resolve(Buffer.concat(partes)));
    pdf.on("error", reject);

    const cliente = fatura.clientes ?? {};
    const unidade = fatura.unidades_consumidoras ?? {};
    const modalidade = String(fatura.modalidade_faturamento ?? "COMPENSACAO").toUpperCase();
    const gd = rotuloTipoGdDocumento(identificarTipoGdDocumento(fatura));
    const somenteAndrade = Boolean(fatura.fatura_somente_andrade);
    const energiaBase = numero(fatura.base_calculo_kwh ?? (modalidade === "INJECAO" ? fatura.energia_injetada : fatura.energia_compensada));
    const tarifaCheia = numero(fatura.tarifa_cheia);
    const tarifaAndrade = numero(fatura.tarifa_andrade) || tarifaCheia * (1 - numero(fatura.desconto_contratado_percentual ?? fatura.desconto_percentual) / 100);
    const valorEnergiaCheia = numero(fatura.valor_energia_cheia) || energiaBase * tarifaCheia;
    const valorAndradeBruto = energiaBase * tarifaAndrade;
    const disponibilidade = numero(fatura.custo_disponibilidade);
    const disponibilidadeRepassada = numero(fatura.custo_disponibilidade_repassado);
    const disponibilidadeAbsorvida = numero(fatura.valor_absorvido_disponibilidade);
    const fioB = numero(fatura.diferenca_fio_b);
    const fioBRepassado = numero(fatura.diferenca_fio_b_repassada);
    const fioBAbsorvido = numero(fatura.valor_absorvido_fio_b);
    const valorAndrade = numero(fatura.valor_usina ?? fatura.valor_andrade);
    const valorCemigOriginal = numero(fatura.valor_cemig);
    const valorCemigRepassado = numero(fatura.valor_cemig_repassado ?? fatura.valor_cemig);
    const totalUnificado = numero(fatura.valor_total_unificado ?? fatura.valor_total);
    const economia = numero(fatura.economia_real ?? fatura.economia);
    const totalDoMes = somenteAndrade ? valorCemigOriginal + valorAndrade : totalUnificado;
    const totalCemigSemAndrade = estimarTotalCemigSemAndrade(fatura);
    const referenciaSemAndrade = totalCemigSemAndrade ?? totalDoMes + economia;
    const descontoReal = numero(fatura.desconto_real_percentual);
    const descontoContratado = numero(fatura.desconto_contratado_percentual ?? fatura.desconto_percentual);
    const referenciaDoDesconto = String(fatura.modalidade_faturamento).toUpperCase() === "INJECAO"
      ? numero(fatura.energia_compensada) * numero(fatura.tarifa_cheia)
      : numero(fatura.valor_referencia_sem_andrade) || totalDoMes + economia;
    const impostos = numero(fatura.valor_impostos);

    const cartao = (x: number, y: number, largura: number, altura: number, fundo = "#FFFFFF") => {
      pdf.roundedRect(x, y, largura, altura, 7).fill(fundo);
      pdf.roundedRect(x, y, largura, altura, 7).strokeColor(BORDA).lineWidth(0.7).stroke();
    };
    const linha = (rotulo: string, valor: string, y: number, destaque = false) => {
      const tamanhoRotulo = rotulo.length > 48 ? 7.2 : rotulo.length > 38 ? 8 : 9;
      const tamanhoValor = valor.length > 58 ? 6.2 : valor.length > 42 ? 7 : valor.length > 28 ? 8 : destaque ? 10 : 9;
      pdf.fillColor(destaque ? VERDE_ESCURO : TEXTO_SECUNDARIO).font(destaque ? "Helvetica-Bold" : "Helvetica").fontSize(tamanhoRotulo).text(rotulo, 62, y, { width: 286, height: 14, ellipsis: true });
      pdf.fillColor(destaque ? VERDE_ESCURO : TEXTO).font(destaque ? "Helvetica-Bold" : "Helvetica").fontSize(tamanhoValor).text(valor, 350, y, { width: 178, height: 14, align: "right", ellipsis: true });
    };

    pdf.rect(0, 0, 595, 842).fill("#F3F7F5");
    pdf.rect(0, 0, 595, 112).fill("#063C25");
    desenharLogoNoCabecalho(pdf);
    pdf.fillColor("#F6CC32").font("Helvetica-Bold").fontSize(8).text("MEMÓRIA DE CÁLCULO", 335, 34, { width: 205, align: "right" });
    pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(18).text(`Faturamento ${fatura.referencia ?? ""}`, 300, 50, { width: 240, align: "right" });
    pdf.fillColor("#D8EEE6").font("Helvetica").fontSize(8).text(`${gd} · ${modalidade === "INJECAO" ? "Injeção" : "Compensação"} · ${somenteAndrade ? "Somente Andrade" : "Fatura unificada"}`, 270, 78, { width: 270, align: "right" });

    cartao(48, 128, 498, 72, "#FFFFFF");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(8).text("IDENTIFICAÇÃO", 62, 143);
    pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(11).text(cliente.nome || "Cliente não informado", 62, 158, { width: 280 });
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(8).text(`UC ${fatura.numero_instalacao ?? unidade.numero ?? "-"} · ${documentoMascarado(cliente.cpf)}`, 62, 177);
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(8).text(`Vencimento ${dataBrasileira(fatura.vencimento)}`, 390, 158, { width: 138, align: "right" });
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(8).text(`Emissão ${dataBrasileira(fatura.data_emissao ?? fatura.created_at)}`, 390, 175, { width: 138, align: "right" });

    cartao(48, 216, 498, 112, "#E8F6F0");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(9).text("RESULTADO DO FATURAMENTO", 62, 232);
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(25).text(moeda(totalUnificado), 62, 250);
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(7.5).text(somenteAndrade ? "Cobrança Andrade Energy; a concessionária permanece separada." : "Total da fatura unificada Andrade Energy.", 62, 281, { width: 235, height: 22, ellipsis: true });
    pdf.strokeColor("#A9CFC0").moveTo(318, 234).lineTo(318, 310).stroke();
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica-Bold").fontSize(7).text(totalCemigSemAndrade === null ? "SEM ANDRADE ENERGY" : "CONTA CEMIG SEM ANDRADE · ESTIMATIVA", 340, 238);
    pdf.fillColor(TEXTO).font("Helvetica-Bold").fontSize(16).text(moeda(referenciaSemAndrade), 340, 252);
    pdf.fillColor(VERDE).font("Helvetica-Bold").fontSize(9).text(`Economia ${moeda(economia)}`, 340, 278);
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(7.5).text(fatura.meta_desconto_real_percentual != null
      ? `Meta ${percentual(numero(fatura.meta_desconto_real_percentual))} · Aplicado ${percentual(descontoContratado)} · Real ${percentual(descontoReal)}`
      : `Contratado ${percentual(descontoContratado)} · Real ${percentual(descontoReal)}`, 340, 296, { width: 188, height: 12, ellipsis: true });

    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text("1. BASE DE ENERGIA", 48, 352);
    cartao(48, 370, 498, 116, "#FFFFFF");
    linha(modalidade === "INJECAO" ? "Energia injetada faturada" : "Energia compensada faturada", energia(energiaBase), 389, true);
    linha("Tarifa cheia da concessionária (tributos incluídos)", tarifaKwh(tarifaCheia), 412);
    linha("Valor equivalente da energia sem o benefício", `${energia(energiaBase)} × ${tarifaKwh(tarifaCheia)} = ${moeda(valorEnergiaCheia)}`, 435);
    linha("Tarifa Andrade após desconto aplicado", tarifaKwh(tarifaAndrade), 458);

    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text("2. REGRAS DA CONFIGURAÇÃO", 48, 510);
    cartao(48, 528, 498, 134, "#FFF9E9");
    linha("Energia Andrade antes das absorções", moeda(valorAndradeBruto), 546);
    linha(`Disponibilidade (${disponibilidadeAbsorvida > 0 ? "absorvida" : "repassada"})`, `${moeda(disponibilidade)} · repasse ${moeda(disponibilidadeRepassada)} · absorção ${moeda(disponibilidadeAbsorvida)}`, 569);
    linha(`Fio B (${fioBAbsorvido > 0 ? "absorvido" : "repassado"})`, `${moeda(fioB)} · repasse ${moeda(fioBRepassado)} · absorção ${moeda(fioBAbsorvido)}`, 592);
    linha("Fatura Andrade após as regras", moeda(valorAndrade), 615, true);
    const explicacaoGd = modalidade === "INJECAO"
      ? "Modelo de injeção: valores, repasses e absorções seguem os registros deste faturamento."
      : gd === "GD II" || gd === "GD I + GD II"
        ? "A diferença tarifária do Fio B registrada neste faturamento é apresentada separadamente."
        : gd === "GD I"
          ? "Na GD I, não há diferença de Fio B; aplica-se a regra de disponibilidade configurada."
          : "Enquadramento GD não informado; valores e regras seguem os registros deste faturamento.";
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(6.5).text(`Disponibilidade e Fio B absorvidos reduzem somente a parcela Andrade. A conta Cemig permanece integral. ${explicacaoGd}`, 62, 641, { width: 466 });

    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text("3. FECHAMENTO", 48, 686);
    cartao(48, 704, 498, somenteAndrade ? 100 : 78, "#FFFFFF");
    linha("Valor da fatura Cemig", moeda(valorCemigOriginal), 718);
    linha("Valor da energia Andrade após abatimentos", moeda(valorAndrade), 739);
    if (somenteAndrade) {
      linha("Total do mês nas duas faturas", `${moeda(valorCemigOriginal)} + ${moeda(valorAndrade)} = ${moeda(totalDoMes)}`, 760, true);
      linha("Pagamento", "Pague a fatura Andrade e a conta da concessionária", 781);
    } else {
      linha("Cemig integral + Andrade líquida = total", `${moeda(valorCemigOriginal)} + ${moeda(valorAndrade)} = ${moeda(totalUnificado)}`, 760, true);
    }

    pdf.addPage({ size: "A4", margins: { top: 42, right: 48, bottom: 42, left: 48 } });
    pdf.rect(0, 0, 595, 842).fill("#F3F7F5");
    pdf.rect(0, 0, 595, 88).fill("#063C25");
    pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(17).text("Detalhamento e critérios", 48, 31);
    pdf.fillColor("#D8EEE6").font("Helvetica").fontSize(8).text(`Fatura ${fatura.referencia ?? ""} · UC ${fatura.numero_instalacao ?? unidade.numero ?? "-"}`, 48, 55);
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(11).text("Como o desconto real é medido", 48, 116);
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(9.5).text("O desconto real compara apenas os componentes convencionais da energia no cenário sem usina com o custo equivalente após o benefício Andrade Energy. Multas, juros, iluminação pública, bandeiras e encargos extraordinários não aumentam nem reduzem artificialmente essa porcentagem.", 48, 139, { width: 498, lineGap: 4 });
    cartao(48, 210, 498, 104, "#E8F6F0");
    linha("Referência da energia compensada", moeda(referenciaDoDesconto), 230);
    linha("Custo comparável com Andrade", moeda(Math.max(0, referenciaDoDesconto - economia)), 254);
    linha("Economia considerada", moeda(economia), 278);
    linha("Fórmula", referenciaDoDesconto > 0 ? `(${moeda(referenciaDoDesconto)} - ${moeda(Math.max(0, referenciaDoDesconto - economia))}) / ${moeda(referenciaDoDesconto)} = ${percentual(descontoReal)}` : "Sem energia compensada: desconto real 0%", 296, true);
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(11).text("Informações complementares da conta", 48, 350);
    cartao(48, 372, 498, 142, "#FFFFFF");
    linha("Impostos informados/embutidos", moeda(impostos), 391);
    linha("Iluminação pública (fora da medição do desconto)", moeda(fatura.valor_iluminacao_publica), 416);
    linha("Bandeira tarifária (fora da medição do desconto)", moeda(fatura.valor_bandeira), 441);
    linha("Saldo atual de energia", energia(fatura.saldo_atual), 466);
    linha("Próxima leitura", fatura.proxima_leitura ? dataBrasileira(fatura.proxima_leitura) : "Não informada", 491);
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(11).text("Observações da modalidade", 48, 552);
    cartao(48, 574, 498, 116, "#FFF9E9");
    const observacaoModalidade = modalidade === "INJECAO"
      ? "Na modalidade por injeção, toda a energia enviada pela usina e destinada à UC compõe a base faturada do período."
      : "Na modalidade por compensação, a energia já quitada por injeção é abatida da base faturada. O saldo permanece registrado; no encerramento, somente créditos ainda não pagos podem ser cobrados.";
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(9).text(observacaoModalidade, 64, 594, { width: 466, lineGap: 4 });
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(9).text(somenteAndrade ? "Esta UC usa documentos separados: este total representa a cobrança Andrade; a conta da concessionária continua sendo paga à parte." : "Esta UC usa fatura unificada: o total reúne a parcela da concessionária repassada ao cliente e a cobrança Andrade.", 64, 641, { width: 466, lineGap: 4 });
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(7).text(`Documento gerado automaticamente em ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Valores monetários arredondados para centavos; prevalecem os registros do faturamento.`, 48, 744, { width: 498, align: "center", lineGap: 2 });

    pdf.addPage({ size: "A4", margins: { top: 42, right: 48, bottom: 42, left: 48 } });
    pdf.rect(0, 0, 595, 842).fill("#F3F7F5");
    pdf.rect(0, 0, 595, 88).fill("#063C25");
    pdf.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(17).text("O que você está pagando", 48, 31);
    pdf.fillColor("#D8EEE6").font("Helvetica").fontSize(8).text(`Fatura ${fatura.referencia ?? ""} · UC ${fatura.numero_instalacao ?? unidade.numero ?? "-"}`, 48, 55);
    const compensadaInformada = fatura.energia_compensada != null && Number.isFinite(Number(fatura.energia_compensada));
    const compensada = Math.max(0, numero(fatura.energia_compensada));
    // A decomposição explica a base já faturada; não refaz o faturamento nem
    // cobra novamente o estoque de créditos de períodos anteriores.
    const compensadaNaBase = modalidade === "INJECAO" ? Math.min(Math.max(0, energiaBase), compensada) : energiaBase;
    const excedenteNaBase = modalidade === "INJECAO" ? Math.max(0, energiaBase - compensadaNaBase) : 0;
    const centavos = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
    const valorCompensada = centavos(compensadaNaBase * tarifaAndrade);
    const valorExcedente = centavos(valorAndradeBruto) - valorCompensada;
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(9).text(modalidade === "INJECAO"
      ? "Você paga pela energia injetada faturada no período: a parte utilizada na compensação e a parte excedente. Abaixo, essas parcelas são separadas antes das absorções."
      : "Você paga pela energia compensada faturada no período. O excedente que ficou em crédito não é cobrado nesta fatura.", 48, 112, { width: 498, lineGap: 4 });
    cartao(48, 175, 498, 122, "#E8F6F0");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text("1. PARCELA DA COMPENSAÇÃO", 62, 191);
    linha("Energia compensada informada na conta", compensadaInformada ? energia(compensada) : "Não informada", 216);
    linha("Compensação incluída na base desta cobrança", compensadaInformada ? energia(compensadaNaBase) : "Separação indisponível", 239);
    linha("Valor antes das absorções", compensadaInformada ? `${energia(compensadaNaBase)} × ${tarifaKwh(tarifaAndrade)} = ${moeda(valorCompensada)}` : "Dados insuficientes para separar", 266, true);
    cartao(48, 313, 498, 133, "#EDF7FA");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text("2. PARCELA DO EXCEDENTE DO PERÍODO", 62, 329);
    linha("Excedente incluído na cobrança", modalidade === "INJECAO" && !compensadaInformada ? "Separação indisponível" : energia(excedenteNaBase), 354);
    linha("Valor cobrado pelo excedente nesta fatura", modalidade === "INJECAO" && !compensadaInformada ? "Dados insuficientes para separar" : modalidade === "INJECAO" ? `${energia(excedenteNaBase)} × ${tarifaKwh(tarifaAndrade)} = ${moeda(valorExcedente)}` : moeda(0), 378, true);
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(8).text(modalidade === "INJECAO"
      ? "Excedente faturado = base de injeção faturada menos a compensação atendida por essa base. Não é o saldo total acumulado."
      : "Sem cobrança de excedente nesta competência. O crédito permanece registrado; eventual acerto no encerramento segue o contrato e a configuração vigente.", 62, 408, { width: 466, lineGap: 2 });
    cartao(48, 462, 498, 134, "#FFFFFF");
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text("3. CONFERÊNCIA DA COBRANÇA ANDRADE", 62, 478);
    linha("Total da energia antes das absorções", moeda(valorAndradeBruto), 503);
    linha("Absorção de disponibilidade", `- ${moeda(disponibilidadeAbsorvida)}`, 526);
    linha("Absorção de Fio B", `- ${moeda(fioBAbsorvido)}`, 549);
    linha("Cobrança Andrade registrada nesta fatura", moeda(valorAndrade), 572, true);
    pdf.fillColor(TEXTO).font("Helvetica").fontSize(8.5).text("As absorções são apresentadas no total, pois o faturamento não registra sua distribuição entre compensação e excedente. A parcela da concessionária está no fechamento das páginas anteriores.", 48, 614, { width: 498, lineGap: 3 });
    const saldoDisponivel = fatura.saldo_atual != null && Number.isFinite(Number(fatura.saldo_atual));
    pdf.fillColor(VERDE_ESCURO).font("Helvetica-Bold").fontSize(10).text(`Saldo total acumulado após o período: ${saldoDisponivel ? energia(fatura.saldo_atual) : "não informado"}`, 48, 675, { width: 498 });
    pdf.fillColor(TEXTO_SECUNDARIO).font("Helvetica").fontSize(8).text(compensadaInformada && modalidade === "INJECAO" && compensada > energiaBase
      ? "A compensação informada supera a injeção faturada. A diferença não é adicionada a esta cobrança; pode envolver créditos anteriores. O saldo acumulado não representa uma nova parcela a pagar."
      : "O saldo acumulado é o estoque de créditos disponível, que pode incluir períodos anteriores. Ele não é somado novamente ao valor desta fatura. As parcelas monetárias são arredondadas para fechar o total da energia em centavos.", 48, 700, { width: 498, lineGap: 3 });
    const prePago = fatura.dados_extraidos?.creditos_pre_pagos;
    if (prePago && Number(prePago.utilizado_kwh) > 0) {
      pdf.addPage({ size: 'A4', margins: { top: 48, right: 48, bottom: 48, left: 48 } });
      pdf.fillColor(VERDE_ESCURO).font('Helvetica-Bold').fontSize(18).text('Créditos de energia já pagos');
      pdf.moveDown().fillColor(TEXTO).font('Helvetica').fontSize(11)
        .text(`UC ${fatura.numero_instalacao} · ${fatura.referencia}`)
        .moveDown().text(`Saldo já pago antes desta fatura: ${energia(prePago.saldo_anterior_kwh)}`)
        .moveDown().text(`Utilizado sem nova cobrança: ${energia(prePago.utilizado_kwh)}`)
        .moveDown().text(`Energia que compõe a nova cobrança: ${energia(prePago.energia_cobravel_kwh)}`)
        .moveDown().text(`Saldo já pago ainda disponível: ${energia(prePago.saldo_restante_kwh)}`)
        .moveDown().text('O abatimento considera pagamentos de energia por injeção registrados para esta UC. A conta original da concessionária e os encargos aplicáveis continuam separados do saldo de energia já quitado.');
    }
    pdf.end();
  });
}

async function enviarPdf(caminho: string, conteudo: Buffer) {
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, conteudo, {
    contentType: "application/pdf",
    cacheControl: "0",
    upsert: true,
  });
  if (error) throw error;
  return caminho;
}

/** Recupera contas antigas usando apenas o titular/cliente desta UC e empresa. */
export async function prepararDownloadDaConcessionaria(fatura: any) {
  if (!fatura.pdf_cemig_url || !fatura.empresa_id || String(fatura.pdf_cemig_url).includes("download-sem-senha")) return fatura;
  const caminho = caminhoDocumentoPrivado(String(fatura.pdf_cemig_url), BUCKET, String(process.env.SUPABASE_URL ?? ""));
  const [{ data: unidade, error: erroUc }, { data: cliente, error: erroCliente }] = await Promise.all([
    fatura.unidade_consumidora_id ? supabase.from("unidades_consumidoras").select("cpf_titular").eq("id", fatura.unidade_consumidora_id).eq("empresa_id", fatura.empresa_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    supabase.from("clientes").select("cpf").eq("id", fatura.cliente_id).eq("empresa_id", fatura.empresa_id).maybeSingle(),
  ]);
  if (erroUc || erroCliente) throw erroUc || erroCliente;
  const senhas = [unidade?.cpf_titular, cliente?.cpf].map(valor => String(valor ?? "").replace(/\D/g, "").slice(0, 4)).filter(valor => valor.length === 4);
  const { data, error } = await supabase.storage.from(BUCKET).download(caminho);
  if (error || !data) throw error ?? new Error("Conta original não encontrada.");
  const original = Buffer.from(await data.arrayBuffer());
  const copia = await prepararPdfParaDownload(original, senhas);
  if (copia === original) return fatura;
  const destino = `${fatura.cliente_id}/${fatura.id}/cemig-download-sem-senha.pdf`;
  await enviarPdf(destino, copia);
  const { error: erroAtualizar } = await supabase.from("faturas").update({ pdf_cemig_url: destino }).eq("id", fatura.id).eq("empresa_id", fatura.empresa_id).eq("pdf_cemig_url", fatura.pdf_cemig_url);
  if (erroAtualizar) throw erroAtualizar;
  return { ...fatura, pdf_cemig_url: destino };
}

/** Guarda a conta original que serviu de base para a produção da usina. */
export async function armazenarContaDeEnergiaDaUsina(usinaId: string, fechamentoId: string, arquivoCemig: string) {
  const original = await readFile(arquivoCemig);
  return enviarPdf(`usinas/${usinaId}/${fechamentoId}/conta-concessionaria.pdf`, original);
}

export async function gerarPdfUnificado(fatura: any, original?: Buffer) {
  const resumo = await gerarPdfFatura(fatura, "UNIFICADA");
  if (!pagamentoDiretoCemig(fatura)) return resumo;

  try {
    if (!original && fatura.pdf_cemig_url) {
      const url = await criarLinkTemporario(fatura.pdf_cemig_url);
      if (url) {
        const resposta = await fetch(url);
        if (resposta.ok) original = Buffer.from(await resposta.arrayBuffer());
      }
    }
    if (!original) return resumo;
    const conta = await PdfOriginal.load(original);
    const unificada = await PdfOriginal.load(resumo);
    const paginas = await unificada.copyPages(conta, conta.getPageIndices());
    paginas.forEach((pagina) => unificada.addPage(pagina));
    return Buffer.from(await unificada.save());
  } catch {
    // O resumo direciona para a conta original, inclusive quando o PDF exige senha.
    return resumo;
  }
}

export async function armazenarDocumentosDaFatura(fatura: any, arquivoCemig: string, senhaPdf?: string) {
  const pasta = `${fatura.cliente_id}/${fatura.id}`;
  const original = await readFile(arquivoCemig);
  const copiaDownload = await prepararPdfParaDownload(original, senhaPdf ? [senhaPdf] : []);
  const [pdfUsina, pdfUnificada, pdfRelatorio] = await Promise.all([
    gerarPdfFatura(fatura, "USINA"),
    gerarPdfUnificado(fatura, original),
    gerarPdfRelatorioCalculo(fatura),
  ]);
  const [cemig, usina, unificada, relatorio] = await Promise.all([
    enviarPdf(`${pasta}/cemig-original.pdf`, original),
    enviarPdf(`${pasta}/fatura-usina.pdf`, pdfUsina),
    enviarPdf(`${pasta}/${fatura.fatura_somente_andrade ? "fatura-andrade" : "fatura-unificada"}-${VERSAO_LAYOUT_FATURA}.pdf`, pdfUnificada),
    enviarPdf(`${pasta}/${VERSAO_RELATORIO_CALCULO}.pdf`, pdfRelatorio),
  ]);
  const cemigDownload = copiaDownload === original ? cemig : await enviarPdf(`${pasta}/cemig-download-sem-senha.pdf`, copiaDownload);
  const { error } = await supabase.from("faturas").update({
    pdf_cemig_url: cemigDownload,
    pdf_usina_url: usina,
    pdf_unificada_url: unificada,
  }).eq("id", fatura.id);
  if (error) throw error;
  return { cemig: cemigDownload, usina, unificada, relatorio };
}

/** Regera somente os demonstrativos Andrade sem alterar a conta CEMIG original. */
export async function regenerarDocumentosGeradosDaFatura(fatura: any) {
  fatura = await preencherDadosTecnicosDaContaOriginal(fatura);
  const pasta = `${fatura.cliente_id}/${fatura.id}`;
  // Um caminho novo evita que o CDN ou o leitor do aparelho reutilize uma
  // versão anterior depois que valores da fatura forem recalculados.
  const versao = Date.now();
  const [pdfUsina, pdfUnificada, pdfRelatorio] = await Promise.all([
    gerarPdfFatura(fatura, "USINA"),
    gerarPdfUnificado(fatura),
    gerarPdfRelatorioCalculo(fatura),
  ]);
  const [usina, unificada] = await Promise.all([
    enviarPdf(`${pasta}/fatura-usina-${VERSAO_LAYOUT_FATURA}-${versao}.pdf`, pdfUsina),
    enviarPdf(`${pasta}/${fatura.fatura_somente_andrade ? "fatura-andrade" : "fatura-unificada"}-${VERSAO_LAYOUT_FATURA}-${versao}.pdf`, pdfUnificada),
  ]);
  await enviarPdf(`${pasta}/${VERSAO_RELATORIO_CALCULO}.pdf`, pdfRelatorio);
  const { error } = await supabase
    .from("faturas")
    .update({ pdf_usina_url: usina, pdf_unificada_url: unificada })
    .eq("id", fatura.id);
  if (error) throw error;
  return { ...fatura, pdf_usina_url: usina, pdf_unificada_url: unificada };
}

export async function obterRelatorioCalculoDaFatura(fatura: any) {
  const pasta = `${fatura.cliente_id}/${fatura.id}`;
  const caminho = `${pasta}/${VERSAO_RELATORIO_CALCULO}.pdf`;
  const pdf = await gerarPdfRelatorioCalculo(fatura);
  await enviarPdf(caminho, pdf);
  return criarLinkTemporario(caminho);
}

async function criarLinkTemporario(caminho?: string | null) {
  if (!caminho) return null;
  if (/^https?:\/\//i.test(caminho)) return caminho;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(caminho, 300);
  if (error) throw error;
  return data.signedUrl;
}

function projetarPagamentoCemig(fatura: any) {
  if (!pagamentoDiretoCemig(fatura)) return fatura;
  return {
    ...fatura,
    cobranca_status: "CEMIG",
    codigo_pix: null,
    linha_digitavel: null,
    codigo_barras: null,
    pix_expira_em: null,
    pdf_boleto_url: null,
    pdf_unificada_url: String(fatura.pdf_unificada_url ?? "").includes(VERSAO_LAYOUT_FATURA)
      ? fatura.pdf_unificada_url
      : fatura.pdf_cemig_url,
  };
}

/** Cópia da conta CEMIG sem código de barras/Pix, com a referência no topo.
 * Devolve o caminho no storage, ou null (nunca o original) quando não for possível. */
export async function prepararDemonstrativoConcessionaria(fatura: any): Promise<string | null> {
  if (!fatura?.pdf_cemig_url || !fatura.empresa_id || !fatura.id) return null;
  const caminho = `${fatura.empresa_id}/${fatura.id}/cemig-original-sem-pagamento-${VERSAO_DEMONSTRATIVO_CONCESSIONARIA}-${chaveDemonstrativoConcessionaria(fatura)}.pdf`;
  return prepararDemonstrativoDeArquivo(String(fatura.pdf_cemig_url), caminho, fatura, await senhasDaContaCemig(fatura));
}

/** 4 primeiros dígitos do CPF do titular da UC e do cliente (senha das contas CEMIG). */
async function senhasDaContaCemig(fatura: any): Promise<string[]> {
  try {
    const [{ data: unidade }, { data: cliente }] = await Promise.all([
      fatura.unidade_consumidora_id ? supabase.from("unidades_consumidoras").select("cpf_titular").eq("id", fatura.unidade_consumidora_id).eq("empresa_id", fatura.empresa_id).maybeSingle() : Promise.resolve({ data: null }),
      fatura.cliente_id ? supabase.from("clientes").select("cpf").eq("id", fatura.cliente_id).eq("empresa_id", fatura.empresa_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    return [(unidade as any)?.cpf_titular, (cliente as any)?.cpf].map(valor => String(valor ?? "").replace(/\D/g, "").slice(0, 4)).filter(valor => valor.length === 4);
  } catch {
    return [];
  }
}

/** Igual ao anterior para qualquer conta CEMIG guardada (ex.: faturas anexadas ao cliente). */
export async function prepararDemonstrativoDeArquivo(pdfOriginal: string, caminho: string, dados: { numero_instalacao?: unknown; referencia?: unknown; vencimento?: unknown; data_leitura_atual?: unknown }, senhas: string[] = []): Promise<string | null> {
  try {
    const existente = await supabase.storage.from(BUCKET).createSignedUrl(caminho, 300);
    if (!existente.error && existente.data?.signedUrl) return caminho;
    const origem = caminhoDocumentoPrivado(pdfOriginal, BUCKET, String(process.env.SUPABASE_URL ?? ""));
    const { data, error } = await supabase.storage.from(BUCKET).download(origem);
    if (error || !data) throw new Error("Fatura original indisponível.");
    await enviarPdf(caminho, await gerarDemonstrativoConcessionaria(dados, Buffer.from(await data.arrayBuffer()), senhas));
    return caminho;
  } catch {
    console.warn("Demonstrativo da concessionária indisponível; original preservado e não exposto ao consumidor.");
    return null;
  }
}

export async function incluirLinksTemporarios(fatura: any, consumidor = false) {
  const somenteOriginal = consumidor && somenteOriginalParaConsumidor(fatura);
  fatura = projetarPagamentoCemig(fatura);
  // Apps do consumidor anteriores a este status já mostram a conta como paga.
  if (consumidor && String(fatura.status ?? "").toUpperCase() === "PAGA_CEMIG") {
    fatura = { ...fatura, status: "PAGA", pago_na_cemig: true };
  }
  if (somenteOriginal) {
    fatura = {
      ...fatura,
      somente_conta_cemig: true,
      cobranca_mensagem: AVISO_CONTA_CEMIG,
      pdf_usina_url: null,
      pdf_unificada_url: null,
    };
  }
  const demonstrativo = !pagamentoDiretoCemig(fatura) && deveGerarDemonstrativoConcessionaria(fatura, consumidor);
  // Never publish the original payment slip (barcode/Pix) to a unified-bill consumer.
  const caminhoCemig = demonstrativo ? await prepararDemonstrativoConcessionaria(fatura) : fatura.pdf_cemig_url;
  const [cemig, usina, unificada, boleto] = await Promise.all([
    criarLinkTemporario(caminhoCemig),
    criarLinkTemporario(fatura.pdf_usina_url),
    criarLinkTemporario(fatura.pdf_unificada_url),
    criarLinkTemporario(fatura.pdf_boleto_url),
  ]);
  return {
    ...fatura,
    pdf_cemig_demonstrativo: demonstrativo,
    referencia_conta_cemig: referenciaDaContaCemig(fatura),
    pdf_cemig_url: cemig,
    pdf_usina_url: usina,
    pdf_unificada_url: unificada,
    pdf_boleto_url: boleto,
  };
}

export async function incluirLinksTemporariosDaLista(faturas: any[]) {
  faturas = faturas.map(projetarPagamentoCemig);
  const campos = ["pdf_cemig_url", "pdf_usina_url", "pdf_unificada_url", "pdf_boleto_url"] as const;
  const caminhos = [...new Set<string>(faturas.flatMap(fatura =>
    campos.map(campo => fatura[campo]).filter(caminho =>
      typeof caminho === "string" && caminho.length > 0 && !/^https?:\/\//i.test(caminho))))];
  if (caminhos.length === 0) return faturas;
  const bucket = supabase.storage.from(BUCKET);
  if (typeof bucket.createSignedUrls !== "function") {
    return Promise.all(faturas.map(fatura => incluirLinksTemporarios(fatura)));
  }
  const { data, error } = await bucket.createSignedUrls(caminhos, 300);
  if (error) throw error;
  const links = new Map(data?.map(item => [item.path, item.signedUrl]));
  return faturas.map(fatura => ({
    ...fatura,
    ...Object.fromEntries(campos.map(campo => {
      const caminho = fatura[campo];
      return [campo, /^https?:\/\//i.test(caminho ?? "") ? caminho : links.get(caminho) ?? null];
    })),
  }));
}

// Gera uma cópia privada para o detalhe sem substituir a conta de origem.
export async function resumoDireto(fatura:any) {
  if (!pagamentoDiretoCemig(fatura) || !fatura.pdf_cemig_url || !fatura.empresa_id || !fatura.id ||
      !["PENDENTE","ABERTA","EM_ABERTO","VENCIDA","ATRASADA","GERADA","CONFIRMADA","AGUARDANDO_PAGAMENTO"].includes(String(fatura.status).toUpperCase()) ||
      fatura.pago_em || fatura.data_pagamento) return;
  try {
    const origem = caminhoDocumentoPrivado(fatura.pdf_cemig_url, BUCKET, String(process.env.SUPABASE_URL ?? ""));
    const {data,error} = await supabase.storage.from(BUCKET).download(origem);
    if(error || !data || data.size>12000000) return;
    const original = Buffer.from(await data.arrayBuffer());
    const chave = createHash("sha256").update(original).update(JSON.stringify([fatura.pdf_unificada_url,fatura.vencimento,fatura.referencia,fatura.valor_cemig,fatura.numero_instalacao])).digest("hex");
    const destino = fatura.empresa_id+"/"+fatura.id+"/andrade-direto-"+chave+".pdf";
    const bucket = supabase.storage.from(BUCKET);
    const cached = await bucket.createSignedUrl(destino,300);
    if(!cached.error && cached.data?.signedUrl) return cached.data.signedUrl;
    const codes = await lerCodigos(original,Math.round(Number(fatura.valor_cemig)*100),String(fatura.numero_instalacao??""));
    if(!codes) return;
    const pdf = await gerarPdfFatura(fatura,"UNIFICADA",codes);
    await enviarPdf(destino,pdf);
    return await criarLinkTemporario(destino);
  } catch {
    console.warn("Resumo de pagamento direto indisponível. Documentos anteriores preservados.");
  }
}
