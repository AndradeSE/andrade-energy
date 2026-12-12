import api from "../config/api";
import { requestedUnitDetails } from "./assistant-unit-details";
import { asksAverageConsumption, detectCapability } from "./assistant-capabilities";
import { executeAssistantTool, type AssistantAccountContext } from "./assistant-tools";
import { normalizeAssistantQuery, asksLatestInvoiceAmount } from "./local-assistant";
import { asksLatestInvoiceDocument, asksOverdueInvoices, asksOverdueCharges, invoiceDocumentChoices, latestInvoiceAmountReply, overdueInvoiceReply, unpaidInvoiceReply } from "./local-assistant-invoices";
import { listarFaturas } from "./faturas.service";
import { detectProductionMetric, productionMetricReply } from "./assistant-production";
import { buscarDashboardUsina } from "./usinas.service";
import { detectFinancialMetric, financialMetricReply } from "./assistant-financial";
import { carregarFinanceiro } from "./financeiro.service";
import { detectAccountQuery, consultAccount } from "./assistant-account";
import type { AssistantToolReply } from "./assistant-capabilities";
import { buscarUnidade, buscarCliente } from "./clientes.service";
import { calculateEconomyConversation } from "./assistant-economy-calculator";

export type LiveAccountReply = AssistantToolReply & { invoiceId?: string; invoiceChoices?: Array<{ id: string; label: string }> };

// Contexto vem da sessão do app. O modelo não fornece IDs, URLs ou endpoints.
export async function queryLiveAccount(question: string, ctx: AssistantAccountContext): Promise<LiveAccountReply> {
  if (asksOverdueCharges(question)) {
    if (ctx.generator && !ctx.plantId) return { text: "Selecione a usina para consultar o boleto." };
    if (!ctx.generator && !ctx.unitNumber) return { text: "Selecione a UC para consultar o boleto." };
    const invoices = ctx.generator
      ? await listarFaturas(undefined, undefined, ctx.plantId)
      : await listarFaturas(ctx.clientId, ctx.unitNumber);
    try {
      return { text: await overdueChargesReply(question, invoices, ctx.unitNumber) };
    } catch {
      return { text: "Não consegui confirmar os encargos do boleto agora." };
    }
  }
  const requested = detectCapability(question);
  if (requested?.module === "sobre" || requested?.module === "unidades" && (asksAverageConsumption(question) || requestedUnitDetails(question).length > 0)) {
    return executeAssistantTool(requested, ctx, question);
  }
  if (requested?.module === "clientes" && !requested.review && requested.mode === "query") return executeAssistantTool(requested, ctx, question);
  if (ctx.generator && !/\bcontrato\b/i.test(question)) {
    const calculation = await calculateEconomyConversation(question);
    if (calculation) return { text: calculation.text };
  }
  const text = normalizeAssistantQuery(question);
  if (/\b(titular|nome do cliente|nome da cliente)\b/.test(text) && !/^(como|onde)\b/.test(text)) {
    if (!ctx.unitId) return { text: "Qual UC você quer consultar? Selecione a unidade para eu informar o titular e o cliente corretos." };
    const unit = await buscarUnidade(ctx.unitId);
    const clientId = unit?.cliente_id ?? ctx.clientId;
    const client = clientId ? await buscarCliente(clientId) : undefined;
    const holder = typeof unit?.titular === "string" ? unit.titular.trim() : "";
    const name = typeof client?.nome === "string" ? client.nome.trim() : "";
    return { text: [holder ? `Titular da UC ${unit.numero ?? "selecionada"}: ${holder}.` : "Não há nome do titular preenchido nesta UC.", name ? `Cliente cadastrado: ${name}.` : "Não há nome de cliente disponível neste registro."].join(" ") };
  }
  const production = detectProductionMetric(text);
  const capability = production === "energiaDisponivel" ? undefined : detectCapability(text);
  if (capability?.module === "conta-luz") return executeAssistantTool(capability, ctx, question);
  const document = asksLatestInvoiceDocument(text);
  const overdue = asksOverdueInvoices(text);
  const financial = detectFinancialMetric(text);
  const invoiceAmount = asksLatestInvoiceAmount(text);
  if (capability && !(ctx.generator && financial) && !overdue && !invoiceAmount && !(document && !capability.review && ["usinas", "faturamento", "pagamento"].includes(capability.module))) {
    // Typo correction aids routing, but must not rewrite the tool's target:
    // e.g. "usinas" becoming "usina" changes list into selected-plant metrics.
    return executeAssistantTool(capability, ctx, question);
  }
  if (overdue || document || asksLatestInvoiceAmount(text) || (!financial && /\bfaturas?\b/.test(text))) {
    if (ctx.generator && !ctx.plantId) return { text: "Selecione a usina para consultar suas faturas." };
    if (!ctx.generator && !ctx.unitNumber && !ctx.clientId) return { text: "Selecione sua UC para consultar suas faturas." };
    const invoices = ctx.generator ? await listarFaturas(undefined, undefined, ctx.plantId) : await listarFaturas(ctx.clientId, ctx.unitNumber);
    if (overdue) return { text: unpaidInvoiceReply(text, invoices).text };
    if (document) {
      const candidates = invoiceDocumentChoices(text, invoices);
      const available = candidates.filter(item => item.pdf_unificada_url);
      if (!available.length) return { text: "Não encontrei um PDF disponível para esse pedido nos registros da conta selecionada." };
      if (available.length === 1) return { text: `Encontrei a fatura ${available[0].referencia ?? "mais recente"}. O PDF está disponível no chat da Ajuda.`, invoiceId: available[0].id };
      return { text: "Encontrei vários PDFs; as opções estão disponíveis no chat da Ajuda para você escolher.", invoiceChoices: available.map(item => ({ id: item.id, label: `PDF · ${item.referencia ?? "Fatura"}` })) };
    }
    return { text: latestInvoiceAmountReply(invoices) };
  }

  if (production) return ctx.plantId ? { text: productionMetricReply(await buscarDashboardUsina(ctx.plantId), production) } : { text: "Selecione a usina para consultar sua produção." };
  if (financial && ctx.generator) return ctx.plantId ? { text: financialMetricReply(await carregarFinanceiro(ctx.plantId), financial) } : { text: "Selecione a usina para consultar o financeiro." };
  const account = detectAccountQuery(text);
  if (account) return { text: await consultAccount(account, ctx.generator, ctx.plantId) };
  return { text: "Especifique qual informação da conta você deseja: faturas, produção, financeiro, clientes, UCs ou contratos." };
}

export function redactLiveAccountText(text: string) {
  return text.replace(/https?:\/\/\S+/gi, "[link disponível no aplicativo]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[e-mail disponível no perfil]")
    .replace(/(?:senha|password|token|api[ _-]?key|código de acesso|codigo de acesso)\s*[:=]\s*\S+/gi, "[credencial omitida]")
    .replace(/(?:Telefone|Endereço|CPF|CNPJ)\s*:[^\n]+/gi, "[dado disponível no perfil]").slice(0, 3000);
}

async function overdueChargesReply(question: string, invoices: Parameters<typeof overdueInvoiceReply>[0], selectedUnit?: string) {
  const explicitUnit = /\b(?:uc|unidade)(?:\s+final)?\s+(\d{3,})\b/i.exec(question)?.[1];
  const units = overdueInvoiceReply(invoices).invoices.filter(invoice => {
    const number = String(invoice.numero_instalacao ?? "").replace(/\D/g, "");
    return explicitUnit ? number.endsWith(explicitUnit) : !selectedUnit || number === selectedUnit;
  });
  const candidates = invoiceDocumentChoices(question, units);
  if (!candidates.length) return "Não encontrei um boleto vencido e em aberto para esse pedido.";
  if (candidates.length > 1) {
    return "Encontrei mais de um boleto vencido. Informe a UC e o mês da fatura: " +
      candidates.slice(0, 5).map(invoice => `UC final ${String(invoice.numero_instalacao ?? "").slice(-4)}, ${invoice.referencia ?? "sem referência"}`).join("; ") + ".";
  }
  const { data } = await api.get(`/faturas/${encodeURIComponent(candidates[0].id)}/encargos-boleto`);
  if (!data.disponivel) return data.motivo ?? "Não consegui confirmar os encargos desse boleto.";
  const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  return `Estimativa para pagamento hoje do boleto ${data.referencia ?? ""}, com ${data.dias} dia(s) de atraso. Valor original ${brl.format(data.principal)}, juros ${brl.format(data.juros)}, multa ${brl.format(data.multa)}. Total estimado ${brl.format(data.total)}. Base: ${data.fonte}. Confira o valor atualizado antes de pagar.`;
}
