import { resumoUltimoConsumo, selecionarFaturasConsumo } from "../shared/assistant-invoice-summary.ts";
import { averageConsumptionReply, selectAssistantClients, selectAssistantUnits } from "../shared/assistant-unit-query.ts";
type RecordData = Record<string, any>;
import { normalizeSolarRequest, hasSolarMutation, isSolarHelp } from "../shared/solar-language.ts";
export type WebAssistantContext = { variant: "GERADOR" | "CONSUMIDOR"; plantId?: string; plant?: RecordData; userFirstName?: string; unit?: RecordData; clientId?: string; allowedSections?: string[]; scope?: string };
export type AccountReply = { text: string; section?: string; documents?: { label: string; url: string }[] };
function consumptionDocument(text: string) {
  return /\b(consumo|consumiu)\b/.test(text) && /\b(abra|abrir|mostre|mostrar)\s+(?:(?:a|o)\s+)?(?:pdf|fatura|conta de luz)\b/.test(text);
}
function utilityInvoiceDocument(text: string) {
  return /\b(abra|abrir|mostre|mostrar|baixar|baixe)\b/.test(text) &&
    /\b(fatura|conta de luz|pdf)\b/.test(text) && /\b(cemig|concessionaria|distribuidora)\b/.test(text);
}
export function accountIntent(question: string) {
  const text = normalizeSolarRequest(question);
  if (isSolarHelp(text)) return null;
  const mutation = hasSolarMutation(text);
  if (/\b(juros|multas?|encargos|valor atualizado|quanto (fica|da|vou pagar))\b/.test(text) &&
      /\b(boletos?|faturas?|cobrancas?|atraso|atrasad[ao]s?|vencid[ao]s?)\b/.test(text) &&
      (!mutation || /^quanto\b/.test(text))) return "overdue-charges";
  if (mutation) return "review";
  if (/\busina\b/.test(text) && /\b(uc|unidade consumidora|instalacao)\b/.test(text) && !/\b(faturas?|boletos?|consumo)\b/.test(text)) return "plant-installation";
  if (/\b(?:consumo\s+medio|media\s+(?:mensal\s+)?(?:de\s+)?consumo)\b/.test(text)) return "average-consumption";
  if (/\b(?:autoleituras?|leituras?|protocolos? de leitura)\b/.test(text)) return "readings";
  if (consumptionDocument(text) || utilityInvoiceDocument(text)) return "latest-consumption";
  if (/\bconsumo\b/.test(text) && /\b(ultimo|ultima|mais recente|qual foi (?:o )?consumo|quanto consumiu)\b/.test(text) && !/\b(simular|simulacao|estimar)\b/.test(text)) return "latest-consumption";
  if (/notificac|avisos|push/.test(text)) return "notifications";
  if (/\b(concessionaria|distribuidora)\b/.test(text) && /\b(uc|unidade)\b/.test(text) &&
      !/\b(conta|fatura|faturas|pdf)\b/.test(text)) return "unit-distributor";
  if (/contas? de luz|concessionaria/.test(text)) return "bills";
  if (/fechamentos|operacao/.test(text)) return "operation";
  if (/gestao comercial|painel comercial/.test(text)) return "commercial";
  if (/geradores/.test(text)) return "generators";
  if (/minha marca/.test(text)) return "identity";
  if (/\b(privacidade|pedidos de dados)\b/.test(text)) return "privacy";
  if (/\b(meu perfil|meus dados|meu cadastro)\b/.test(text)) return "profile";
  if (/\b(recebimento|hotmail|outlook|gmail|faturamento automatico)\b/.test(text)) return "email";
  if (/\b(faturas?|cobrancas?|vencimentos?)\b/.test(text)) return "invoices";
  if (/\b(economia|consumo|creditos|energia injetada|energia compensada)\b/.test(text)) return "energy";
  if (/\b(carteira|saldo financeiro|transferencias)\b/.test(text)) return "wallet";
  if (/\b(abra|abrir|mostre|mostrar|baixe|baixar)\b/.test(text) && /\bcontratos?\b/.test(text)) return "contract-document";
  if (/\b(contratos?|aceites?|assinaturas de contrato)\b/.test(text)) return "contracts";
  if (/\b(meu plano|minha assinatura)\b/.test(text)) return "subscription";
  if (/\b(empresas|ambientes)\b/.test(text)) return "companies";
  if (/\b(colaboradores|equipe)\b/.test(text)) return "team";
  if (/\b(clientes|consumidores)\b/.test(text)) return "clients";
  if (/\b(usinas|producao|geracao)\b/.test(text)) return "plants";
  if (/\b(ucs|unidades|minha uc)\b/.test(text)) return "units";
  return null;
}
const scalar = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value) : "não informado";
const knownNumber = (value: unknown) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
const money = (value: unknown) => knownNumber(value) ? Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "não informado";
const number = (value: unknown) => knownNumber(value) ? Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "não informado";
export async function answerAccountQuestion(question: string, context: WebAssistantContext, get: (path: string) => Promise<any>): Promise<AccountReply | null> {
  const intent = accountIntent(question);
  if (!intent) return null;
  const generator = context.variant === "GERADOR";
  if (!generator && ["companies", "operation", "commercial", "generators", "identity", "wallet", "clients", "team", "subscription", "plants"].includes(intent)) return { text: "Seu acesso continua limitado às suas UCs." };
  const sections: Record<string, string> = { profile: "Perfil", privacy: "Perfil", companies: "Empresas", units: generator ? "Unidades consumidoras" : "Minha unidade", invoices: "Faturas", bills: "Contas de luz", "latest-consumption": "Faturas", energy: generator ? "Clientes" : "Economia", contracts: "Contratos", email: "Faturas", wallet: "Carteira", clients: "Clientes", team: "Colaboradores", subscription: "Meu plano", plants: "Usinas", operation: "Operação", commercial: "Gestão comercial", generators: "Geradores", identity: "Minha marca" };
  if (context.allowedSections && sections[intent] && !context.allowedSections.includes(sections[intent])) return { text: "Esse fluxo não está disponível nas permissões do seu acesso atual." };
  if (context.allowedSections && generator && ["units", "invoices", "bills", "contracts", "clients"].includes(intent) && !context.plantId) return { text: "Selecione a usina no portal antes de consultar esse fluxo." };
  const list = (payload: any): RecordData[] => Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.items) ? payload.items : [];
  const describe = (rows: RecordData[], label: string, item: (row: RecordData) => string) => `${rows.length} ${label} no seu acesso.\n${rows.slice(0, 12).map(row => `• ${item(row)}`).join("\n")}${rows.length > 12 ? "\nMostrando os primeiros 12." : ""}`;
  const plantQuery = context.plantId ? `?usinaId=${encodeURIComponent(context.plantId)}` : "";
  if (intent === "overdue-charges") {
    const section = "Faturas";
    if (context.allowedSections && !context.allowedSections.includes(section)) return { text: "Essa consulta não está disponível no seu acesso atual." };
    if (generator && !context.plantId) return { text: "Selecione a usina para consultar os boletos." };
    if (!generator && !context.unit?.numero) return { text: "Selecione sua UC para consultar os boletos." };
    const query = generator ? plantQuery : `?uc=${encodeURIComponent(String(context.unit!.numero))}`;
    const request = normalizeSolarRequest(question);
    const uc = /\b(?:uc|unidade)(?:\s+final)?\s+(\d{3,})\b/.exec(request)?.[1];
    const reference = /\b(0[1-9]|1[0-2])[\/-](\d{4})\b/.exec(request);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const unitNumber = (row: RecordData) => String(row.numero_instalacao ?? row.uc ?? row.unidades_consumidoras?.numero ?? "").replace(/\D/g, "");
    const invoices = list(await get("/faturas" + query)).filter(row => {
      if (!row.id || row.pago_em || (uc && !unitNumber(row).endsWith(uc))) return false;
      if (reference && ![reference[0], `${reference[2]}-${reference[1]}`, `${reference[1]}/${reference[2]}`].includes(String(row.referencia))) return false;
      const status = String(row.status).toUpperCase();
      const due = String(row.vencimento ?? "").slice(0, 10);
      return ["VENCIDA", "ATRASADA", "OVERDUE"].includes(status) ||
        (["ABERTA", "PENDENTE", "PENDING", "EMITIDA"].includes(status) && /^\d{4}-\d{2}-\d{2}$/.test(due) && due < today);
    });
    if (!invoices.length) return { text: "Não encontrei um boleto vencido e em aberto para esse pedido.", section };
    if (invoices.length > 1) return { text: "Encontrei mais de um boleto vencido. Informe a UC e a competência em MM/AAAA.\n" +
      invoices.slice(0, 5).map(row => `UC final ${unitNumber(row).slice(-4)} · ${scalar(row.referencia)}`).join("\n"), section };
    try {
      const charges = await get(`/faturas/${encodeURIComponent(String(invoices[0].id))}/encargos-boleto`);
      if (charges?.disponivel) return { text: `Boleto ${scalar(charges.referencia)} · ${scalar(charges.dias)} dia(s) de atraso. Valor original ${money(charges.principal)}, juros ${money(charges.juros)}, multa ${money(charges.multa)}. Total estimado hoje ${money(charges.total)}. Fonte ${scalar(charges.fonte)}. Confira o valor atualizado antes de pagar.`, section };
      return { text: charges?.motivo || "Não consegui confirmar os encargos desse boleto.", section };
    } catch {
      return { text: "Não consegui confirmar os encargos desse boleto agora.", section };
    }
  }
  if (intent === "average-consumption" || intent === "unit-distributor") {
    const section = generator ? "Unidades consumidoras" : "Minha unidade";
    if (context.allowedSections && !context.allowedSections.includes(section)) return { text: "Essa consulta não está disponível no seu acesso atual." };
    if (generator && !context.plantId) return { text: "Selecione a usina para consultar o consumo médio cadastrado." };
    const rows = list(await get(generator ? "/clientes/unidades" + plantQuery : "/clientes/minhas-unidades"));
    const selected = selectAssistantUnits(rows as any, question, { unitId: context.unit?.id, clientId: context.clientId });
    if (intent === "unit-distributor") {
      if (selected.length !== 1) return { text: "Informe o número de uma única UC autorizada para consultar a concessionária.", section };
      const unit = selected[0] as RecordData;
      return { text: `UC ${scalar(unit.numero)} · Concessionária: ${scalar(unit.distribuidora)}.`, section };
    }
    return { text: averageConsumptionReply(selected), section };
  }
  if (intent === "readings") {
    const section = generator ? "Unidades consumidoras" : "Minha unidade";
    if (context.allowedSections && !context.allowedSections.includes(section)) return { text: "Essa consulta não está disponível no seu acesso atual." };
    if (generator && !context.plantId) return { text: "Selecione a usina para consultar as leituras." };
    const units = list(await get(generator ? "/clientes/unidades" + plantQuery : "/clientes/minhas-unidades"));
    const selected = selectAssistantUnits(units as any, question, { unitId: context.unit?.id, clientId: context.clientId });
    if (selected.length !== 1) return { text: "Informe o número de uma única UC autorizada.", section };
    const unit = selected[0];
    const root = generator ? "/clientes/unidade/" : "/clientes/minhas-unidades/";
    const rows = list(await get(root + encodeURIComponent(String(unit.id)) + "/autoleitura"));
    const history = rows.length ? describe(rows, "leituras", row => [scalar(row.data_programada), number(row.leitura_kwh) + " kWh", row.estado === "ENVIADA" && row.protocolo_cemig ? "Enviada à Cemig" : "Envio à Cemig não confirmado", "Protocolo " + (row.estado === "ENVIADA" ? scalar(row.protocolo_cemig) : "não confirmado"), "Conta Cemig estimada: " + (row.estado === "ENVIADA" && row.protocolo_cemig ? money(row.estimativa_cemig) : "não informada")].join(" · ")) : "Não há leituras recebidas para essa UC.";
    return { text: ["UC " + scalar(unit.numero), history, "Leitura recebida não significa protocolo confirmado na Cemig."].join("\n"), section };
  }
  if (intent === "review") return { text: "Abra a área correspondente, revise a UC, os dados e os valores e confirme a operação por lá. Nenhuma alteração foi realizada por mim." };
  if (intent === "notifications") return { text: describe(list(await get("/notificacoes")), "notificações", row => `${scalar(row.titulo)} · ${scalar(row.detalhe)}`) };
  if (intent === "bills") {
    if (!generator && !context.unit?.numero) return { text: "Selecione sua UC para consultar as contas de luz." };
    const scope = generator ? (context.plantId ? `&usinaId=${encodeURIComponent(context.plantId)}` : "") : `&uc=${encodeURIComponent(String(context.unit!.numero))}`;
    return { text: describe(list(await get(`/faturas?categoria=concessionaria${scope}`)), "contas de luz", row => `${scalar(row.referencia)} · ${scalar(row.status)} · ${money(row.valor_total)}`), section: "Contas de luz" };
  }
  if (intent === "profile") { const data = await get(`/auth/me?tipo=${context.variant}`); return { text: `Nome: ${scalar(data.nome)}\nE-mail: ${scalar(data.email)}\nTelefone: ${scalar(data.telefone)}\nEndereço: ${scalar(data.endereco)}\nPerfil: ${scalar(data.perfil)}`, section: "Perfil" }; }
  if (intent === "privacy") return { text: describe(list(await get("/privacidade/solicitacoes/minhas")), "pedidos de privacidade", row => `${scalar(row.detalhes?.tipo)} · ${scalar(row.detalhes?.status)} · protocolo ${scalar(row.id)}`), section: "Perfil" };
  if (intent === "companies") return { text: describe(list(await get("/empresas/minhas")), "empresas", row => `${scalar(row.nome)} · ${scalar(row.papel)}`), section: generator ? "Empresas" : "Perfil" };
  if (intent === "units") return { text: describe(list(await get(generator ? `/clientes/unidades${plantQuery}` : "/clientes/minhas-unidades")), "UCs", row => `${scalar(row.numero)} · ${scalar(row.modalidade_faturamento)}`), section: generator ? "Unidades consumidoras" : "Minha unidade" };
  if (intent === "invoices") {
    if (!generator && !context.unit?.numero) return { text: "Selecione sua UC no portal para consultar as faturas." };
    const query = generator ? plantQuery : `?uc=${encodeURIComponent(String(context.unit!.numero))}`;
    return { text: describe(list(await get(`/faturas${query}`)), "faturas", row => `UC ${scalar(row.uc ?? row.unidades_consumidoras?.numero)} · ${scalar(row.referencia)} · ${scalar(row.status)} · ${money(row.valor_total_unificado ?? row.valor_total)}`), section: "Faturas" };
  }
  if (intent === "latest-consumption") {
    const text = normalizeSolarRequest(question);
    const explicitUnit = /\b(?:uc|unidade)\s+(?:final\s+)?([\d. -]{4,})/.exec(text)?.[1]?.replace(/\D/g, "");
    if (generator && !context.plantId) return { text: "Selecione a usina para consultar o consumo." };
    if (!generator && !context.unit?.numero) return { text: "Selecione sua UC para consultar o consumo." };
    const name = /(?:\b(?:do|da|de)\s+(?:cliente\s+)?|\bcliente\s+)(.+?)[?!.]*$/.exec(text.replace(/\s+no mes anterior[?!.]*$/, "").replace(/(?:[,;]\s*|\s+e\s+)(?:consulte|diga|abra|mostre)\b.*$/, ""))?.[1]?.trim();
    let clientId = generator ? undefined : context.clientId;
    if (generator && name && !explicitUnit && name !== "cliente") {
      const clients = list(await get("/clientes" + plantQuery));
      const matches = selectAssistantClients(clients, question);
      if (matches.length !== 1) return { text: matches.length ? "Encontrei mais de um cliente. Informe o nome completo ou a UC." : "Não encontrei esse cliente na usina selecionada." };
      clientId = String(matches[0].id);
    }
    if (generator && !clientId && !explicitUnit && !context.unit?.numero) return { text: "Informe o nome do cliente ou o número da UC da usina selecionada." };
    const query = generator ? plantQuery : "?uc=" + encodeURIComponent(String(context.unit!.numero));
    const unit = explicitUnit ?? (!clientId || !generator ? String(context.unit?.numero ?? "").replace(/\D/g, "") : "");
    const invoices = list(await get("/faturas" + query)).filter(row => {
      const number = String(row.numero_instalacao ?? row.uc ?? row.unidades_consumidoras?.numero ?? "").replace(/\D/g, "");
      if (clientId && generator && String(row.cliente_id) !== clientId) return false;
      if (!generator && number !== String(context.unit!.numero).replace(/\D/g, "")) return false;
      return !unit || number.endsWith(unit);
    }).map(row => ({
      id: String(row.id), numero_instalacao: row.numero_instalacao ?? row.uc ?? row.unidades_consumidoras?.numero,
      referencia: row.referencia, created_at: row.created_at, status: row.status,
      consumo_kwh: row.consumo_kwh, consumo: row.consumo,
      pdf: generator || row.fatura_somente_andrade === true || row.pdf_cemig_demonstrativo === true ? row.pdf_cemig_url : undefined,
    }));
    const previous = /\bmes anterior\b/.test(text);
    const summary = resumoUltimoConsumo(invoices, previous);
    if (!consumptionDocument(text) && !utilityInvoiceDocument(text)) return { text: summary, section: "Faturas" };
    const documents = [...selecionarFaturasConsumo(invoices, previous)].flatMap(([uc, invoice]) => {
      const url = invoice.numero_instalacao ? invoices.find(row => row.id === invoice.id)?.pdf : undefined;
      return typeof url === "string" && /^https:\/\//i.test(url) ? [{ label: "Abrir fatura da UC " + uc, url }] : [];
    });
    return { text: documents.length ? summary : summary + "\nPDF indisponível para essa consulta.", section: "Faturas", documents };

  }
  if (intent === "energy") {
    if (generator) return { text: "Selecione um consumidor e sua UC para consultar os dados energéticos.", section: "Clientes" };
    if (!context.unit?.numero || !context.clientId) return { text: "Selecione sua UC para consultar o consumo e a economia." };
    const data = await get(`/dashboard/cliente?clienteId=${encodeURIComponent(context.clientId)}&uc=${encodeURIComponent(String(context.unit.numero))}`);
    return { text: `UC ${scalar(data.uc)} · ${scalar(data.ultimaFatura?.competencia)}\nConsumo: ${number(data.consumo)} kWh\nEnergia injetada: ${number(data.ultimaFatura?.energiaInjetada)} kWh\nEnergia compensada: ${number(data.ultimaFatura?.energiaCompensada)} kWh\nSaldo energético: ${number(data.creditos)} kWh\nEconomia do mês: ${money(data.economiaMes)}\nEconomia acumulada: ${money(data.economiaAcumulada)}`, section: "Economia" };
  }
  if (intent === "contract-document") {
    const section = "Contratos";
    if (context.allowedSections && !context.allowedSections.includes(section)) return { text: "Esse fluxo não está disponível nas permissões do seu acesso atual." };
    if (generator) return { text: "Abra a seção Contratos para escolher o documento do cliente.", section };
    if (!context.unit?.id) return { text: "Selecione sua UC para consultar o contrato.", section };
    const contract = await get(`/contratos/unidade/${encodeURIComponent(String(context.unit.id))}`);
    const url = contract?.contrato_assinado_url ?? contract?.contrato_gerado_url ?? contract?.arquivo_pdf;
    if (typeof url !== "string" || !/^https:\/\//i.test(url)) return { text: "O PDF do contrato da UC selecionada ainda não está disponível.", section };
    return { text: "Encontrei o contrato da UC selecionada. Abra o PDF pelo link.", section, documents: [{ label: "Abrir contrato em PDF", url }] };
  }
  if (intent === "contracts") {
    if (!generator) {
      if (!context.unit?.id) return { text: "Selecione sua UC para consultar o contrato.", section: "Contratos" };
      const data = await get(`/contratos/unidade/${encodeURIComponent(String(context.unit.id))}`);
      return { text: `UC ${scalar(context.unit.numero)}\nContrato: ${scalar(data.numero)}\nStatus: ${scalar(data.status)}\nAceite: ${data.aceite_cliente_em ? scalar(data.aceite_cliente_em) : "não registrado"}\nRevisão pendente: ${data.revisao_configuracao_pendente ? "sim" : "não"}`, section: "Contratos" };
    }
    return { text: describe(list(await get(`/contratos${plantQuery}`)), "contratos", row => `${scalar(row.status)} · UC ${scalar(row.unidades_consumidoras?.numero)}${row.aceite_cliente_em ? " · aceite registrado" : ""}`), section: "Contratos" };
  }
  if (intent === "email") {
    if (!context.unit?.id) return { text: "Abra a configuração de recebimento e escolha a UC. Produção da usina e faturamento do cliente têm escopos distintos." };
    const data = await get(`/recebimento-faturas/unidades/${encodeURIComponent(String(context.unit.id))}`);
    const connections = await get(`/conexoes-email/unidades/${encodeURIComponent(String(context.unit.id))}`);
    return { text: `UC ${scalar(context.unit.numero)}\nRecebimento: ${data.ativo ? "ativado" : "desativado"}\nConfiguração: ${data.configurado ? "disponível" : "não configurada"}\n${list(connections.conexoes).map(row => `${scalar(row.provedor)}: ${scalar(row.status)} · regra ${scalar(row.regra_status)}`).join("\n") || "Nenhuma conexão encontrada."}\nNão alterei a configuração.` };
  }
  if (!generator) return { text: "Esse recurso pertence ao portal Gerador. Seu acesso continua limitado às suas UCs." };
  if (intent === "operation") return { text: describe(list(await get("/fechamentos")), "fechamentos", row => `${scalar(row.competencia)} · ${number(row.energia_gerada)} kWh · ${scalar(row.status)}`), section: "Operação" };
  if (intent === "generators") return { text: describe(list(await get("/usuarios/geradores")), "geradores", row => `${scalar(row.nome)} · ${scalar(row.status)}`), section: "Geradores" };
  if (intent === "identity") { const data = await get("/empresas/minha-identidade"); return { text: `Marca: ${scalar(data.identidade?.nome)}\nIdentidade liberada: ${data.liberada ? "sim" : "não"}`, section: "Minha marca" }; }
  if (intent === "commercial") { await get("/comercial/painel"); return { text: "Painel comercial disponível. Abra a gestão comercial para revisar empresas, planos, assinaturas e cobranças.", section: "Gestão comercial" }; }
  if (intent === "wallet") { const data = await get("/carteira"); return { text: `Saldo disponível: ${money(data.saldoDisponivel)}\nSaldo pendente: ${money(data.saldoPendente)}\nTotal recebido: ${money(data.totalRecebido)}\nNenhuma transferência foi realizada.`, section: "Carteira" }; }
  if (intent === "clients") return { text: describe(list(await get(`/clientes${plantQuery}`)), "clientes", row => `${scalar(row.nome)} · ${scalar(row.status)}`), section: "Clientes" };
  if (intent === "team") { const data = await get("/colaboradores"); return { text: describe(list(data.colaboradores), "colaboradores", row => `${scalar(row.nome)} · ${scalar(row.papel ?? row.status)}`), section: "Colaboradores" }; }
  if (intent === "subscription") { const data = await get("/comercial/minha-assinatura"); const subscription = data.assinatura; return { text: subscription ? `Plano: ${scalar(subscription.plano?.nome)}\nStatus: ${scalar(subscription.status)}\nValor contratado: ${money(subscription.valor_contratado)}\nPróximo vencimento: ${scalar(subscription.proximo_vencimento)}` : "Não encontrei uma assinatura vinculada ao seu acesso.", section: "Meu plano" }; }
  if (intent === "plant-installation") {
    if (!generator) return { text: "Essa consulta é do ambiente do Gerador." };
    if (!context.plantId) return { text: "Selecione a usina para consultar sua UC." };
    const installation = context.plant?.numero_instalacao;
    return { text: installation ? `O número da UC da usina ${scalar(context.plant?.nome)} é ${scalar(installation)}.` : "O número da UC ainda não está cadastrado para a usina selecionada." };
  }
  if (intent === "plants") {
    if (!context.plantId) return { text: "Selecione a usina para consultar a geração.", section: "Usinas" };
    const data = await get(`/usinas/${encodeURIComponent(context.plantId)}/dashboard`);
    return { text: `Usina selecionada\nEnergia gerada: ${number(data.energiaGerada)} kWh\nReceita prevista: ${money(data.receitaPrevista)}\nClientes: ${number(data.clientes)}`, section: "Visão geral" };
  }
  return null;
}

