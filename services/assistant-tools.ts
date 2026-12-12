import { clientDetailsReply } from "./assistant-client-details";
import { asksContractDetails, contractDetailsReply } from "./assistant-contract-details";
import { asksContractClause, contractClauseSearch, contractClientTarget } from "./assistant-contract-clause";
import { requestedUnitDetails, unitDetailsReply } from "./assistant-unit-details";
import { appReleaseSummary } from "./app-release-notes";
import { resumoContaConcessionaria, respostaContasPagasCemig, resumoUltimoConsumo, selecionarFaturasConsumo } from "./assistant-invoice-summary";
import { contractUnitDigits, matchesContractUnit } from "./assistant-contract-unit";
import api from "../config/api";
import type { AssistantAction, AssistantDocument, AssistantIntent, AssistantToolReply } from "./assistant-capabilities";
import { asksCemigSettlement, asksUnitUtility, asksAverageConsumption, asksConsumptionInvoice, asksLatestConsumption, displayNumber, onlyArray, normalizeCapabilityText } from "./assistant-capabilities";
import { averageConsumptionReply, selectAssistantClients, selectAssistantUnits } from "./assistant-unit-query";
import { listServiceQuotas } from "./cotas-servicos.service";
import { listarAutoleituras, listarMinhasAutoleituras } from "./clientes.service";
import { me, listarMeusPedidosDePrivacidade } from "./auth.service";
import { buscarDashboard } from "./dashboard.service";
import { carregarCarteira } from "./carteira.service";
import { listarColaboradores, listarAuditoriaColaboradores } from "./colaboradores.service";
import { listarFechamentos } from "./fechamentos.service";
import { buscarDashboardUsina, obterSaldoAncora, listarInversoresDaUsina, listarUsinas } from "./usinas.service";
import { listarMinhasEmpresas } from "./empresas.service";
import { obterMinhaAssinatura, obterTermosAssinatura, obterPainelComercial } from "./comercial.service";
import { obterRecebimentoFaturas } from "./recebimento-faturas.service";
import { listarConexoesEmail } from "./conexoes-email.service";
import { listarFaturas, buscarFatura, obterRelatorioCalculoFatura } from "./faturas.service";
import { buscarUnidade, buscarCliente, listarClientes, listarFaturasAnexadasCliente, listarUnidadesGestor, listarMinhasUnidades } from "./clientes.service";
import { buscarContratoDaUnidade, listarContratosDaEmpresa, baixarPropostaDaUnidade } from "./contratos.service";
import { invoiceDocumentChoices } from "./local-assistant-invoices";
import { estadoChamado, listarChamadosDaUnidade, listarChamadosDaUsina, type ChamadoFaltaEnergia } from "./falta-energia.service";
import { descontoDaUc } from "./desconto-uc";

export type AssistantAccountContext = { generator: boolean; plantId?: string; unitId?: string; unitNumber?: string; clientId?: string; role?: string };
const action = (label: string, route: string, params?: Record<string, string>, review = false): AssistantAction => ({ label, route, params, review });
const listText = (rows: any[], label: string, getLabel: (row: any) => string) => `Encontrei ${rows.length} ${label} no seu acesso.\n${rows.slice(0, 12).map(row => `• ${getLabel(row)}`).join("\n")}${rows.length > 12 ? "\nMostrando os primeiros 12." : ""}`;
const scalar = (value: unknown, fallback = "não informado") => typeof value === "string" || typeof value === "number" ? String(value) : fallback;

function routeFor(intent: AssistantIntent, ctx: AssistantAccountContext, question: string): AssistantAction | undefined {
  if(/\b(calculadora|calcular|simular|simulacao)\b.*\beconomia\b/.test(normalizeCapabilityText(question)))return action('Calculadora de economia','/simulacao-economia');
  if(ctx.generator&&/\brateio\b/.test(normalizeCapabilityText(question)))return action('Abrir rateio','/operacao/rateio',/\b(automatico|enviar|envio)\b/.test(normalizeCapabilityText(question)) ? { secao: 'envio' } : undefined,intent.review);
  const { module, review } = intent;
  const creating = /\b(criar|cadastrar|novo|nova|adicionar)\b/.test(normalizeCapabilityText(question));
  const unit = ctx.unitId ? { id: ctx.unitId } : undefined;
  switch (module) {
    case "contas-cemig": return action("Contas pagas na Cemig", "/operacao/contas-cemig");
    case "falta-energia": return action(ctx.generator ? "Falta de energia" : "Estou sem luz", ctx.generator ? "/operacao/falta-de-energia" : "/estou-sem-luz");
    case "cotas": return ctx.generator && ctx.role === "ADMIN" ? action("Cotas de serviços", "/cotas-servicos") : undefined;
    case "leituras": return action(ctx.generator ? "Envio de leituras" : "Histórico de leituras", ctx.generator ? "/operacao/leituras" : "/historico-autoleituras");
    case "clientes": return action(creating ? "Cadastrar cliente" : "Revisar clientes", creating ? "/clientes/novo" : "/(tabs)/clientes", undefined, review);
    case "usinas": return action(creating ? "Cadastrar usina" : "Escolher usina", creating ? "/usinas/nova" : "/selecionar-unidade", undefined, review);
    case "unidades": return action(creating ? "Cadastrar UC" : "Revisar UCs", creating ? "/unidades/nova" : "/unidades", undefined, review);
    case "contratos": return action("Revisar contrato", ctx.generator && unit ? "/unidades/contrato" : ctx.generator ? "/contratos" : "/(tabs)/contrato", ctx.generator ? unit : undefined, review);
    case "carteira": return action("Revisar Financeiro", "/(tabs)/financeiro", undefined, review);
    case "perfil": case "privacidade": return action("Revisar perfil e segurança", "/(tabs)/perfil", undefined, review);
    case "faturamento": return action(ctx.generator ? "Revisar faturamento" : "Abrir faturas", ctx.generator ? "/(tabs)/faturamento" : "/(tabs)/faturas", undefined, review);
    case "recebimento": return ctx.unitId ? action("Gerenciar recebimento automático", "/unidades/recebimento-email", { unidadeId: ctx.unitId }, review) : undefined;
    case "assinatura": case "termos": return action("Revisar Meu plano", "/assinatura", undefined, review);
    case "comercial": return action("Abrir Comercial", "/admin/comercial", undefined, review);
    case "empresas": return action("Escolher ambiente", "/admin/escolher-area", undefined, review);
    case "equipe": return action("Revisar colaboradores", "/colaboradores", undefined, review);
    case "atividade": return action("Consultar atividades", "/colaboradores/atividade");
    case "operacao": return action("Revisar operação", "/(tabs)/operacao", undefined, review);
    case "inversores": return ctx.plantId ? action("Revisar inversores", "/usinas/inversores", { id: ctx.plantId }, review) : undefined;
    case "economia": return ctx.generator
      ? action("Consultar economia da unidade", ctx.unitId ? "/unidades/[id]" : "/unidades", unit)
      : action("Consultar economia", "/(tabs)/economia");
    case "conta-luz": return action("Abrir contas de luz", "/contas-de-luz");
    case "pagamento": return action("Revisar faturas e pagamento", "/(tabs)/faturas", undefined, review);
    case "anexos": return ctx.clientId ? action("Revisar anexos", "/clientes/faturas-anexadas", { clienteId: ctx.clientId }, review) : action("Escolher cliente", "/(tabs)/clientes");
    case "proposta": return ctx.unitId ? action("Revisar proposta", "/unidades/contrato", unit, review) : undefined;
    case "tutoriais": return undefined;
    case "sobre": return action("Ver versão e histórico", "/sobre");
  }
}

const dataBr = (value: unknown) => /^\d{4}-\d{2}-\d{2}/.test(String(value ?? "")) ? String(value).slice(0, 10).split("-").reverse().join("/") : "não informado";
function outageLine(row: ChamadoFaltaEnergia) {
  const aberto = Number.isFinite(Date.parse(row.criado_em)) ? new Date(row.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "data não informada";
  const uc = row.unidades_consumidoras?.numero;
  return [uc ? "UC " + uc : "", aberto, estadoChamado[row.estado] ?? "situação não informada", "protocolo " + (row.protocolo || "ainda não confirmado")].filter(Boolean).join(" · ");
}
const situacaoCemig: Record<string, string> = { PAGA_NA_CEMIG: "Paga na Cemig", AGUARDANDO_CONFERENCIA: "Aguardando conferência", A_VENCER: "A vencer" };
function cemigSettlementReply(data: any, pedido: string) {
  const uc = contractUnitDigits(pedido);
  const contas = onlyArray(data?.contas).filter(row => !uc || String(row.uc ?? "").replace(/\D/g, "").endsWith(uc));
  if (!contas.length) return uc ? "Não encontrei conta paga direto à Cemig para essa UC na usina selecionada." : "Nenhuma conta desta usina é paga direto à Cemig no momento.";
  const total = (situacao: string) => contas.filter(row => row.situacao === situacao).length;
  return [
    "Contas pagas direto à Cemig · pagas: " + total("PAGA_NA_CEMIG") + " · aguardando conferência: " + total("AGUARDANDO_CONFERENCIA") + " · a vencer: " + total("A_VENCER"),
    ...contas.slice(0, 12).map(row => "• " + [scalar(row.cliente, "Cliente"), "UC " + scalar(row.uc), scalar(row.referencia), "vencimento " + dataBr(row.vencimento), displayNumber(row.valor, true), situacaoCemig[row.situacao] ?? "situação não informada"].join(" · ")),
    contas.length > 12 ? "Mostrando as primeiras 12." : "",
    "Esses valores não entram na receita da usina. Não iniciei nenhuma conferência.",
  ].filter(Boolean).join("\n");
}

export async function executeAssistantTool(intent: AssistantIntent, ctx: AssistantAccountContext, question: string): Promise<AssistantToolReply> {
  if (intent.module === "assistente-config") return { text: "As preferências ficam em Menu lateral → Configurações da Solar: início por voz, botão flutuante e permissões de áudio. Abra a tela para revisar e escolher; ainda não alterei nenhuma configuração.", actions: [{ label: "Configurações da Solar", route: "/configuracoes-assistente" }] };
  if (intent.module === "tutoriais") return { text: "Os tutoriais estão desativados por tempo indeterminado. Posso explicar as funções do aplicativo por aqui." };
  const generatorOnly = ["cotas", "carteira", "equipe", "atividade", "operacao", "inversores", "assinatura", "termos", "comercial", "usinas"];
  if (!ctx.generator && intent.module === "faturamento" && intent.review) return { text: "Emissão e alterações de faturamento exigem acesso de gerador autorizado. Posso consultar suas faturas." };
  if (!ctx.generator && generatorOnly.includes(intent.module)) return { text: "Essa função pertence ao gerador ou à administração e não está disponível no seu acesso. Posso consultar os dados, faturas e contrato das suas UCs." };
  if (intent.module === "comercial" && ctx.role !== "ADMIN") return { text: "Esta consulta administrativa exige acesso de administrador. Não vou ampliar suas permissões." };
  if (intent.module === "cotas" && ctx.role !== "ADMIN") return { text: "A consulta de cotas exige acesso de administrador." };
  if (intent.module === "contas-cemig" && !ctx.generator) intent = { module: "conta-luz", mode: "query", review: false };
  const pedido = normalizeCapabilityText(question);
  if (!intent.review && asksUnitUtility(question)) {
    if (ctx.generator && !ctx.plantId) return { text: "Selecione a usina para consultar a concessionária da UC." };
    const units = onlyArray(await (ctx.generator ? listarUnidadesGestor(ctx.plantId) : listarMinhasUnidades()));
    const selected = selectAssistantUnits(units, question, ctx);
    if (!selected.length) return { text: "Não encontrei essa UC no acesso atual. Selecione a unidade ou informe seu número." };
    if (selected.length > 1) return { text: "Encontrei mais de uma UC. Informe o número ou o final da unidade para consultar a concessionária correta." };
    const unit = selected[0];
    const utility = typeof unit.distribuidora === "string" ? unit.distribuidora.trim() : "";
    return { text: utility ? `A concessionária da UC ${scalar(unit.numero)} é ${utility}.\nFonte: cadastro da unidade.` : `A concessionária da UC ${scalar(unit.numero)} não está informada no cadastro.`, actions: [] };
  }
  const detailKeys = requestedUnitDetails(question);
  if (!intent.review && detailKeys.length && !asksAverageConsumption(question)) {
    if (ctx.generator && !ctx.plantId) return { text: "Selecione a usina para consultar o cadastro da UC." };
    const units = onlyArray(await (ctx.generator ? listarUnidadesGestor(ctx.plantId) : listarMinhasUnidades()));
    const selected = selectAssistantUnits(units, question, ctx);
    if (selected.length !== 1) return { text: selected.length ? "Encontrei mais de uma UC. Informe o número ou final da unidade." : "Não encontrei essa UC no acesso atual." };
    let unit = selected[0];
    if (detailKeys.some(key => unit[key] === undefined) && !String(unit.id).startsWith("cliente-")) {
      const detail = await buscarUnidade(unit.id);
      if (!detail || detail.id !== unit.id) throw new Error("Cadastro da UC não confirmado.");
      unit = { ...unit, ...detail };
    }
    return { text: unitDetailsReply(unit, detailKeys), actions: [] };
  }
  if (!intent.review && asksAverageConsumption(question)) {
    if (ctx.generator && !ctx.plantId) return { text: "Selecione uma usina para consultar o consumo médio cadastrado." };
    const units = onlyArray(await (ctx.generator ? listarUnidadesGestor(ctx.plantId) : listarMinhasUnidades()));
    const selected = selectAssistantUnits(units, question, ctx);
    return { text: averageConsumptionReply(selected), actions: selected.length === 1 && ctx.generator ? [action("Ver configuração da UC", "/unidades/editar", { id: selected[0].id, numero: selected[0].numero ?? "", clienteId: selected[0].cliente_id ?? "" })] : [] };
  }
  const ucPdf = contractUnitDigits(pedido);
  const alvoPdf = contractClientTarget(pedido);
  if (intent.module === "contratos" && !intent.review && !asksContractDetails(question) && ctx.generator && (alvoPdf || ucPdf) &&
      asksContractClause(pedido)) {
    if (!ctx.plantId) return { text: "Selecione a usina para consultar o contrato." };
    const contratos = onlyArray(await listarContratosDaEmpresa(ctx.plantId));
    const doCliente = contratos.filter(contrato => {
      const nome = normalizeCapabilityText(scalar(contrato.clientes?.nome, ""));
      return ucPdf ? matchesContractUnit(contrato, ucPdf) : Boolean(alvoPdf && nome.includes(alvoPdf));
    });
    const vigentes = doCliente.filter(contrato => String(contrato.status ?? "").toUpperCase() === "VIGENTE");
    const encontrados = doCliente.length > 1 && vigentes.length === 1 ? vigentes : doCliente;
    if (encontrados.length !== 1) {
      return { text: encontrados.length ? "Encontrei mais de um contrato. Abra a lista para identificar o documento." : "Não encontrei contrato para esse cliente na usina selecionada.", actions: [action("Contratos do cliente", "/contratos", ucPdf ? { solarUcFinal: ucPdf } : { solarCliente: alvoPdf ?? "" })] };
    }
    const id = String(encontrados[0].id);
    const pergunta = contractClauseSearch(pedido, alvoPdf);
    const { data } = await api.post<{ trechos: string[]; temTexto: boolean }>(
      `/contratos/${encodeURIComponent(id)}/documento/trechos`, { pergunta },
    );
    return { text: data.trechos.length ? "Trechos encontrados no PDF:\n" + data.trechos.join("\n\n")
      : data.temTexto ? "Não encontrei um trecho que corresponda à pergunta." : "Este PDF não tem texto selecionável.", actions: [action("Ver contrato", "/contratos/[id]", { id })] };
  }
  if (intent.mode === "action") {
    if (intent.module === "clientes" && ctx.generator && ctx.plantId &&
        !/\b(criar|cadastrar|novo|nova|adicionar)\b/.test(normalizeCapabilityText(question))) {
      const pedido = normalizeCapabilityText(question);
      const clientes = onlyArray(await listarClientes(ctx.plantId));
      const encontrados = clientes.filter(cliente => {
        const nome = normalizeCapabilityText(scalar(cliente.nome, ""));
        return nome.length > 0 && pedido.includes(nome);
      });
      const escolhas = encontrados.length ? encontrados : clientes;
      return {
        text: encontrados.length === 1 ? "Abra a ficha do cliente encontrado." : "Escolha a ficha do cliente da usina selecionada.",
        actions: [
          ...escolhas.slice(0, 12).map(cliente => action(scalar(cliente.nome, "Cliente"), "/clientes/[id]", { id: String(cliente.id) })),
          action("Ver todos os clientes", "/(tabs)/clientes"),
        ],
      };
    }

    if (intent.module === "recebimento" && ctx.generator && /\b(usina|producao|geradora)\b/.test(normalizeCapabilityText(question))) {
      if (!ctx.plantId) return { text: "Selecione a usina para gerenciar o recebimento da conta geradora." };
      ctx = { ...ctx, unitId: (await buscarDashboardUsina(ctx.plantId)).unidadeGeradora?.id };
    }
    const target = routeFor(intent, ctx, question);
    return { text: target ? intent.review ? "Posso abrir o fluxo correto para você revisar os dados e confirmar a operação no aplicativo. Ainda não executei nenhuma alteração." : "Toque abaixo para abrir essa função." : "Selecione a UC ou usina correspondente antes de abrir essa função.", actions: target ? [target] : [] };
  }
  const target = routeFor(intent, ctx, question);
  const actions = target ? [target] : [];
  switch (intent.module) {
    case "contas-cemig": {
      if (!ctx.plantId) return { text: "Selecione a usina para consultar as contas pagas na Cemig." };
      try {
        const { data } = await api.get("/usinas/" + encodeURIComponent(ctx.plantId) + "/cemig-quitacao", { timeout: 20000 });
        return { text: cemigSettlementReply(data, pedido), actions };
      } catch (error: any) {
        if (error?.response?.status === 403) return { text: "A consulta das contas pagas na Cemig é exclusiva do titular ou ADM." };
        return { text: "Não consegui consultar as contas pagas na Cemig agora. Não iniciei nenhuma conferência.", actions };
      }
    }
    case "falta-energia": {
      if (ctx.generator ? !ctx.plantId : !ctx.unitId) return { text: ctx.generator ? "Selecione a usina para consultar os chamados de falta de energia." : "Selecione sua UC para consultar os chamados de falta de energia." };
      try {
        if (ctx.generator) {
          const uc = contractUnitDigits(pedido);
          const rows = onlyArray(await listarChamadosDaUsina(ctx.plantId!)).filter(row => !uc || String(row.unidades_consumidoras?.numero ?? "").replace(/\D/g, "").endsWith(uc));
          return { text: rows.length ? listText(rows, "chamado(s) de falta de energia", outageLine) : "Não há chamado de falta de energia para esse pedido na usina selecionada.", actions };
        }
        const data = await listarChamadosDaUnidade(ctx.unitId!);
        const rows = onlyArray(data.chamados);
        if (!data.habilitado && !rows.length) return { text: "O registro de falta de energia pelo aplicativo não está disponível nesta unidade. Ligue para a Cemig no 116." };
        return { text: rows.length ? listText(rows, "chamado(s) de falta de energia", outageLine) : "Ainda não há chamado desta unidade. Toque abaixo para preencher o formulário. Eu não acionei a Cemig.", actions };
      } catch (error: any) {
        if (error?.response?.status === 403) return { text: "Os chamados de falta de energia não estão disponíveis no seu acesso." };
        return { text: "Não consegui consultar os chamados agora. Nada foi enviado à Cemig.", actions };
      }
    }
    case "sobre": return { text: appReleaseSummary(/\b(historico|ultimas|anteriores)\b/.test(pedido)), actions };
    case "cotas": {
      const data = await listServiceQuotas();
      const service = /\b(supabase|neon|azure|capmonster|render|netlify)\b/.exec(pedido)?.[1];
      const rows = data.servicos.filter(row => !service || normalizeCapabilityText(row.servico + " " + row.rotulo).includes(service));
      return { text: rows.length ? rows.map(row => `${row.rotulo}: ${row.leitura ? `${displayNumber(row.leitura.usado)} usados · ${displayNumber(row.leitura.limite)} de limite · ${displayNumber(row.leitura.restante)} restantes (${row.unidade})${row.leitura.desatualizada ? " · leitura desatualizada" : ""}` : "leitura indisponível"}${row.observacao ? "\n" + row.observacao : ""}`).join("\n\n") : "Não encontrei cota registrada para esse serviço.", actions };
    }
    case "leituras": {
      if (ctx.generator && !ctx.plantId) return { text: "Selecione a usina para consultar as leituras." };
      const units = onlyArray(await (ctx.generator ? listarUnidadesGestor(ctx.plantId) : listarMinhasUnidades()));
      const selected = selectAssistantUnits(units, question, ctx);
      if (selected.length !== 1) return { text: selected.length ? "Informe o final da UC para consultar seu histórico de leituras." : "Não encontrei a UC deste pedido na usina e no acesso atuais." };
      const rows = await (ctx.generator ? listarAutoleituras(selected[0].id) : listarMinhasAutoleituras(selected[0].id));
      return { text: rows.length ? `UC ${selected[0].numero}\n` + rows.slice(0, 12).map(row => `${row.data_programada} · ${displayNumber(row.leitura_kwh)} kWh · ${row.estado} · protocolo: ${row.protocolo_cemig ?? "não confirmado"}`).join("\n") : "Não há leituras recebidas para essa UC.", actions };
    }
    case "unidades": {
      if (ctx.generator && !ctx.plantId) return { text: "Selecione a usina para consultar as UCs." };
      const rows = onlyArray(await (ctx.generator ? listarUnidadesGestor(ctx.plantId) : listarMinhasUnidades()));
      const selected = selectAssistantUnits(rows, question, ctx);
      const specific = contractUnitDigits(pedido) || /\b(cliente|consumidor)\s+\S/.test(pedido);
      const result = specific || ctx.unitId ? selected : rows;
      return { text: listText(result, "UCs", row => `UC ${scalar(row.numero)} · cliente ${scalar(row.clientes?.nome)} · concessionária ${scalar(row.distribuidora)} · ${scalar(row.status)} · desconto ${displayNumber(row.desconto_percentual)}% · consumo médio ${displayNumber(row.consumo_medio_kwh)} kWh`), actions };
    }
    case "usinas": {
      if (/\businas\b/.test(pedido) && !/\b(atual|selecionada)\b/.test(pedido)) {
        const rows = onlyArray(await listarUsinas());
        return { text: listText(rows, "usinas", row => `${scalar(row.nome)} · UC ${scalar(row.numero_instalacao ?? row.uc)} · ${scalar(row.status)}`), actions };
      }
      if (!ctx.plantId) return { text: "Selecione a usina para consultar seus indicadores." };
      const data = await buscarDashboardUsina(ctx.plantId);
      return { text: `Usina selecionada · competência ${scalar(data.competencia)}\nEnergia gerada: ${displayNumber(data.energiaGerada)} kWh\nEnergia acumulada: ${displayNumber(data.energiaTotal)} kWh\nEnergia disponível para venda: ${displayNumber(data.energiaDisponivel)} kWh\nOcupação: ${displayNumber(data.ocupacao)}%`, actions: [action("Ver usina selecionada", "/(tabs)")] };
    }
    case "clientes": {
      const pedido = normalizeCapabilityText(question);
      if (!ctx.generator) {
        if (intent.review || !/\b(e-?mail|telefone|celular|whatsapp|endereco|cpf|cnpj|nome|dados|contato)\b/.test(pedido)) return { text: "Listar clientes pertence ao gerador e não está disponível no seu acesso. Posso consultar apenas o cadastro vinculado às suas UCs." };
        const units = selectAssistantUnits(onlyArray(await listarMinhasUnidades()), question, ctx);
        if (units.length !== 1 || !units[0].cliente_id) return { text: "Selecione uma das suas UCs para consultar o cliente vinculado." };
        return { text: clientDetailsReply(await buscarCliente(units[0].cliente_id), question), actions: [] };
      }
      if (!ctx.plantId) return { text: "Selecione a usina para consultar o cadastro do cliente." };
      const clientes = onlyArray(await listarClientes(ctx.plantId));
      const nomePedido = pedido.match(/\b(?:cliente|consumidor(?:a)?)\s+(.+?)[.!?]*$/)?.[1]?.trim();
      const unitDigits = contractUnitDigits(pedido);
      const unitClients = unitDigits ? selectAssistantUnits(onlyArray(await listarUnidadesGestor(ctx.plantId)), question).map(unit => unit.cliente_id) : [];
      if (!nomePedido && !unitDigits && !/\b(email|e-mail|telefone|celular|whatsapp|endereco|cpf|dados|contato)\b/.test(pedido)) return { text: listText(clientes, "clientes", row => `${scalar(row.nome)} · ${scalar(row.status)}`), actions };
      const encontrados = clientes.filter(cliente => {
        const nome = normalizeCapabilityText(scalar(cliente.nome, ""));
        return unitDigits ? unitClients.includes(cliente.id) : nome && (pedido.includes(nome) || (nomePedido && nome.includes(nomePedido)));
      });
      if (encontrados.length !== 1) {
        return { text: encontrados.length ? "Encontrei mais de um cliente. Informe o nome completo." : "Qual é o nome do cliente cadastrado nesta usina?", actions };
      }
      const cliente = await buscarCliente(String(encontrados[0].id));
      return { text: clientDetailsReply(cliente, question), actions };
    }
    case "faturamento": {
      if (ctx.generator && !ctx.plantId) return { text: "Selecione a usina para consultar as faturas." };
      if (!ctx.generator && !ctx.unitNumber) return { text: "Selecione sua UC para consultar as faturas." };
      const invoices = onlyArray(await listarFaturas(ctx.generator ? undefined : ctx.clientId, ctx.generator ? undefined : ctx.unitNumber, ctx.generator ? ctx.plantId : undefined));
      return { text: listText(invoices, "faturas", row => `${scalar(row.referencia)} · ${scalar(row.status)} · ${displayNumber(row.valor_total_unificado ?? row.valor_total, true)}`), actions };
    }
    case "perfil": {
      const profile = await me(ctx.generator ? "GERADOR" : "CONSUMIDOR");
      return { text: `Seu cadastro atual:\nNome: ${scalar(profile.nome)}\nE-mail: ${scalar(profile.email)}\nTelefone: ${scalar(profile.telefone)}\nEndereço: ${scalar(profile.endereco)}\nNão consulte nem envie senhas ou códigos no chat.`, actions };
    }
    case "economia": {
      if (ctx.generator && /\b(saldo|credito|creditos)\b/.test(normalizeCapabilityText(question)) && (!ctx.unitId || /\busina\b/.test(normalizeCapabilityText(question)))) {
        if (!ctx.plantId) return { text: "Qual usina você quer consultar? Nenhuma está selecionada." };
        const mes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).formatToParts(new Date());
        const competencia = mes.find(p => p.type === "year")!.value + "-" + mes.find(p => p.type === "month")!.value;
        const saldo = await obterSaldoAncora(ctx.plantId, "", competencia);
        return { text: saldo.saldoKwh == null ? "Ainda não há saldo de créditos informado na fatura da usina selecionada." : "A usina selecionada tem " + displayNumber(saldo.saldoKwh) + " kWh de créditos acumulados. Referência: " + scalar(saldo.referencia) + ". Esse é o último saldo registrado na fatura." };
      }
      if (ctx.generator) {
        if (!ctx.plantId) return { text: "Selecione a usina para consultar a economia do cliente." };
        const selected = selectAssistantUnits(onlyArray(await listarUnidadesGestor(ctx.plantId)), question, ctx);
        if (!selected.length || new Set(selected.map(unit => unit.cliente_id)).size > 1) return { text: "Informe o cliente ou o final da UC da usina selecionada para consultar sua economia." };
        const summaries = await Promise.all(selected.slice(0, 4).map(async unit => {
          if (!unit.cliente_id || !unit.numero) return `UC ${scalar(unit.numero)}: vínculo de cliente indisponível.`;
          const data = await buscarDashboard(unit.cliente_id, unit.numero);
          return `UC ${unit.numero}\n${descontoDaUc(unit) || "Desconto: não informado"}\nEconomia do mês: ${displayNumber(data.economiaMes, true)}\nEconomia acumulada: ${displayNumber(data.economiaAcumulada, true)}\nSaldo de energia: ${displayNumber(data.saldoAtual)} kWh\nReferência: ${scalar(data.competenciaSaldo)}`;
        }));
        return { text: summaries.join("\n\n"), actions: selected.slice(0, 4).map(unit =>
          action(`Ver economia · UC ${unit.numero}`, "/unidades/[id]", { id: unit.id })) };
      }
      const units = onlyArray(await listarMinhasUnidades());
      const unit = units.find(item => item.id === ctx.unitId);
      if (!unit?.cliente_id) return { text: "Selecione uma das suas UCs para consultar consumo e economia." };
      const d = await buscarDashboard(unit.cliente_id, unit.numero);
      return { text: `UC ${scalar(unit.numero)}\nEconomia do mês: ${displayNumber(d.economiaMes, true)}\nEconomia acumulada: ${displayNumber(d.economiaAcumulada, true)}\nSaldo atual de energia: ${displayNumber(d.saldoAtual)} kWh\nReferência do saldo: ${scalar(d.competenciaSaldo)}\nEnergia injetada: ${displayNumber(d.ultimaFatura?.energiaInjetada)} kWh\nEnergia compensada: ${displayNumber(d.ultimaFatura?.energiaCompensada)} kWh\nCompetência: ${scalar(d.ultimaFatura?.competencia)}`, actions };
    }
    case "carteira": {
      const d = await carregarCarteira();
      return { text: `Carteira: ${scalar(d.status)}\nSaldo disponível: ${displayNumber(d.saldoDisponivel, true)}\nSaldo pendente: ${displayNumber(d.saldoPendente, true)}\nTotal recebido: ${displayNumber(d.totalRecebido, true)}\nTotal transferido: ${displayNumber(d.totalTransferido, true)}\nAsaas: ${d.asaasConectado ? "conectado" : "não conectado"}\nNão realizei transferência nem pagamento.`, actions };
    }
    case "equipe": case "atividade": {
      const payload = await (intent.module === "equipe" ? listarColaboradores() : listarAuditoriaColaboradores());
      const rows = intent.module === "equipe" ? [...onlyArray(payload.colaboradores), ...onlyArray(payload.convites)] : onlyArray(payload);
      return { text: listText(rows, intent.module === "equipe" ? "registros de equipe e convites" : "registros de atividade", row => `${scalar(row.nome ?? row.usuario_nome ?? row.usuarios?.nome, "Colaborador")} · ${scalar(row.status ?? row.acao ?? row.tipo)}`), actions };
    }
    case "operacao": {
      if (!ctx.plantId) return { text: "Selecione a usina para consultar seus fechamentos." };
      const rows = onlyArray(await listarFechamentos()).filter(row => row.usina_id === ctx.plantId);
      return { text: listText(rows, "fechamentos desta usina", row => `${scalar(row.competencia)} · ${displayNumber(row.energia_gerada)} kWh gerados · ${displayNumber(row.energia_alocada)} kWh alocados · ${scalar(row.status)}`), actions };
    }
    case "inversores": {
      if (!ctx.plantId) return { text: "Selecione a usina para consultar seus inversores." };
      const rows = onlyArray(await listarInversoresDaUsina(ctx.plantId));
      return { text: listText(rows, "inversores", row => `${scalar(row.nome ?? row.provedor ?? row.fabricante, "Inversor")} · ${scalar(row.status)}`), actions };
    }
    case "recebimento": {
      let unitId = ctx.unitId;
      if (ctx.generator && !unitId && !/\b(usina|producao|geradora)\b/.test(pedido) && ctx.plantId) {
        const selected = selectAssistantUnits(onlyArray(await listarUnidadesGestor(ctx.plantId)), question, ctx);
        if (selected.length === 1) unitId = selected[0].id;
      }
      if (ctx.generator && /\b(usina|producao|geradora)\b/.test(normalizeCapabilityText(question))) {
        if (!ctx.plantId) return { text: "Selecione a usina para consultar o recebimento da conta geradora." };
        unitId = (await buscarDashboardUsina(ctx.plantId)).unidadeGeradora?.id;
      }
      if (!unitId) return { text: "Selecione a UC consumidora ou a usina cuja conta geradora você quer consultar." };
      const d = await obterRecebimentoFaturas(unitId);
      const connections = await listarConexoesEmail(unitId).catch(() => undefined);
      return { text: `Recebimento automático: ${d.ativo ? "ativado" : "desativado"}\nConfiguração: ${d.configurado ? "disponível" : "não configurada"}\nStatus: ${scalar(d.status)}\nÚltimo recebimento: ${scalar(d.ultimoRecebimentoEm)}${d.erro ? `\nErro informado: ${d.erro}` : ""}\n${connections ? connections.map(c => `${c.provedor}: ${c.status}`).join("\n") || "Nenhuma conexão de e-mail encontrada." : "Não consegui confirmar as conexões de e-mail."}\nNão alterei sua configuração.`, actions: [action("Gerenciar recebimento", "/unidades/recebimento-email", { unidadeId: unitId })] };
    }
    case "assinatura": {
      const d = await obterMinhaAssinatura(); const s = d?.assinatura;
      return { text: s ? `Plano: ${scalar(s.plano?.nome)}\nSituação: ${scalar(s.status)}\nValor contratado: ${displayNumber(s.valor_contratado, true)}\nCiclo: ${scalar(s.ciclo)}\nPróximo vencimento: ${scalar(s.proximo_vencimento)}` : "Não encontrei uma assinatura vinculada ao seu acesso.", actions };
    }
    case "termos": {
      const d = await obterTermosAssinatura();
      return { text: d.documentos.length ? d.documentos.map(doc => `${doc.titulo} · versão ${doc.versao}\n${doc.conteudo}`).join("\n\n") : d.mensagem ?? "Os termos ainda não estão disponíveis. Nenhum aceite foi registrado.", actions };
    }
    case "empresas": {
      const rows = onlyArray(await listarMinhasEmpresas());
      return { text: listText(rows, "ambientes autorizados", row => `${scalar(row.nome)} · ${scalar(row.papel)}`), actions };
    }
    case "comercial": {
      const d = await obterPainelComercial();
      return { text: `Geradores: ${displayNumber(d.resumo.total)}\nAtivos: ${displayNumber(d.resumo.ativas)}\nInadimplentes: ${displayNumber(d.resumo.inadimplentes)}\nReceita mensal prevista: ${displayNumber(d.resumo.receitaMensalPrevista, true)}\nPlanos disponíveis: ${d.planos.length}\nAssinaturas: ${d.assinaturas.length}`, actions };
    }
    case "privacidade": {
      const rows = onlyArray(await listarMeusPedidosDePrivacidade());
      return { text: listText(rows, "pedidos de privacidade", row => `${scalar(row.detalhes?.tipo)} · ${scalar(row.detalhes?.status)} · ${scalar(row.criado_em)}`), actions };
    }
    case "contratos": case "proposta": {
      if (ctx.generator && !ctx.plantId) return { text: "Selecione uma usina para consultar contratos e propostas." };
      const units = ctx.generator ? onlyArray(await listarUnidadesGestor(ctx.plantId)) : onlyArray(await listarMinhasUnidades());
      const requested = selectAssistantUnits(units, question, ctx);
      const specific = contractUnitDigits(pedido) || /\b(?:cliente|consumidor)\s+\S/.test(pedido) || ctx.unitId;
      const selected = specific || requested.length ? requested : units;
      if (intent.module === "proposta") return { text: "Escolha a UC para abrir a proposta disponível. Isso não envia convite nem registra aceite.", documents: selected.slice(0, 12).map(u => ({ kind: "proposta", id: u.id, label: `Proposta · UC ${scalar(u.numero)}` })) };
      if (intent.module === "contratos" && asksContractDetails(question)) {
        if (selected.length !== 1) return { text: selected.length ? "Informe a UC para consultar as condições do contrato correto." : "Não encontrei essa UC no acesso atual." };
        const contract = await buscarContratoDaUnidade(selected[0].id);
        return { text: contract ? contractDetailsReply(contract, String(selected[0].numero ?? "selecionada")) : "Não encontrei contrato vinculado a essa UC.", actions: [] };
      }
      if (ctx.generator && intent.mode !== "document") {
        const contracts = onlyArray(await listarContratosDaEmpresa(ctx.plantId));
        return { text: listText(contracts, "contratos", c => `${scalar(c.clientes?.nome, "Cliente")} · ${scalar(c.numero, "sem número")} · ${scalar(c.status)}`), actions };
      }
      const documents: AssistantDocument[] = [];
      const statuses: string[] = [];
      if (selected.length > 1 && intent.mode === "document") return { text: "Escolha a UC para consultar e abrir o contrato mais recente. Verificarei a disponibilidade do PDF ao abrir.", documents: selected.slice(0, 12).map(u => ({ kind: "contrato", id: u.id, label: `Consultar contrato · UC ${scalar(u.numero)}` })), actions };
      for (const u of selected.slice(0, 1)) {
        const c = await buscarContratoDaUnidade(u.id);
        if (!c) continue;
        statuses.push(`UC ${scalar(u.numero)} · ${scalar(c.status)}`);
        if (c.contrato_assinado_url || c.contrato_gerado_url || c.arquivo_pdf) documents.push({ kind: "contrato", id: u.id, label: `Contrato · UC ${scalar(u.numero)}` });
      }
      return { text: statuses.length ? `Contratos consultados:\n${statuses.join("\n")}\n${documents.length ? "Toque no documento para abrir ou salvar. Nenhum aceite foi registrado." : "Os PDFs ainda não estão disponíveis."}` : "Não encontrei contrato disponível para as UCs deste contexto.", documents, actions };
    }
    case "anexos": {
      if (!ctx.clientId) {
        if (!ctx.generator || !ctx.plantId) return { text: "Selecione um cliente ou UC para consultar os anexos." };
        const rows = onlyArray(await listarClientes(ctx.plantId));
        return { text: "Escolha o cliente para consultar suas faturas anexadas.", actions: rows.slice(0, 12).map(row => action(scalar(row.nome, "Cliente"), "/clientes/faturas-anexadas", { clienteId: row.id })) };
      }
      const rows = await listarFaturasAnexadasCliente(ctx.clientId);
      return { text: `Encontrei ${rows.length} anexos neste cliente.`, documents: rows.filter(row => row.url).slice(0, 12).map(row => ({ kind: "anexo", id: row.id, clientId: ctx.clientId, label: row.nome || "Fatura anexada" })), actions };
    }
    case "conta-luz": case "calculo": case "pagamento": {
      if (ctx.generator && !ctx.plantId) return { text: "Selecione uma usina para consultar as faturas corretas." };
      if (!ctx.generator && !ctx.unitNumber && !ctx.clientId) return { text: "Selecione sua UC para consultar a fatura." };
      const rows = await listarFaturas(ctx.generator ? undefined : ctx.clientId, ctx.generator ? undefined : ctx.unitNumber, ctx.generator ? ctx.plantId : undefined);
      const pedido = normalizeCapabilityText(question).replace(/[!?.,;:]+/g, " ").replace(/\s+/g, " ").trim();
      const clientesCitados = ctx.generator ? selectAssistantClients(onlyArray(await listarClientes(ctx.plantId!)), question) : [];
      if (clientesCitados.length > 1) return { text: "Encontrei mais de um cliente com esse nome. Informe o nome completo.", actions };
      if (/\bcliente\s+\S+/.test(pedido) && !clientesCitados.length) return { text: "Não encontrei esse cliente na usina selecionada. Informe o nome cadastrado.", actions };
      const ucPedida = /\b(?:uc|unidade(?: consumidora)?)\s+(?:final\s+)?([\d. -]{4,})/.exec(pedido)?.[1]?.replace(/\D/g, "");
      // An explicitly requested UC replaces the conversational client target;
      // the authenticated plant-scoped response remains the access boundary.
      const clienteId = clientesCitados[0]?.id ?? (ucPedida && ctx.generator ? undefined : ctx.clientId);
      const faturasCliente = clienteId ? rows.filter((f: any) => f.cliente_id === clienteId) : rows;
      const contextualUnit = !ucPedida && !clientesCitados.length && (ctx.unitId || ctx.unitNumber);
      const faturasDaUc = ucPedida
        ? faturasCliente.filter((f: any) => String(f.numero_instalacao ?? "").replace(/\D/g, "").endsWith(ucPedida))
        : contextualUnit ? faturasCliente.filter((f: any) =>
          Boolean(ctx.unitId && f.unidade_consumidora_id === ctx.unitId) ||
          Boolean(ctx.unitNumber && String(f.numero_instalacao ?? "").replace(/\D/g, "") === ctx.unitNumber.replace(/\D/g, "")))
        : faturasCliente;
      if (intent.module === "conta-luz" && intent.mode === "query" && asksLatestConsumption(question)) {
        const scope = ctx.generator && !clienteId && !ucPedida && !ctx.unitId && !ctx.unitNumber;
        if (scope) return { text: "De qual cliente ou UC da usina selecionada você quer consultar o último consumo?" };
        const unitNumber = ctx.unitNumber?.replace(/\D/g, "");
        const scoped = !ucPedida && !clientesCitados.length && (ctx.unitId || unitNumber)
          ? faturasDaUc.filter(f => (f as { unidade_consumidora_id?: string }).unidade_consumidora_id === ctx.unitId && Boolean(ctx.unitId) || Boolean(unitNumber && f.numero_instalacao?.replace(/\D/g, "") === unitNumber))
          : faturasDaUc;
        const mesAnterior = /\bmes anterior\b/.test(pedido);
        const explicitPeriod = /\b(?:0?[1-9]|1[0-2])[/-]20\d{2}\b|\b20\d{2}-\d{2}\b|\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(pedido);
        const periodScoped = !mesAnterior && explicitPeriod ? invoiceDocumentChoices(question, scoped) : scoped;
        const text = resumoUltimoConsumo(periodScoped, mesAnterior);
        if (!asksConsumptionInvoice(question)) return { text, actions };
        const documents: AssistantDocument[] = [];
        for (const [uc, invoice] of selecionarFaturasConsumo(periodScoped, mesAnterior)) {
          if (!invoice.numero_instalacao) continue;
          const row = scoped.find(item => item.id === invoice.id);
          if (row?.pdf_cemig_url && (ctx.generator || row.fatura_somente_andrade === true || row.pdf_cemig_demonstrativo === true)) documents.push({ kind: "conta-luz", id: row.id, label: `Fatura da UC ${uc} · ${invoice.referencia ?? "sem referência"}` });
        }
        return { text: documents.length ? text : text + "\nO PDF da concessionária não está disponível para essa consulta.", documents };

      }
      const questionWithoutUnit = question.replace(/\b(?:uc|unidade(?: consumidora)?)\s+(?:final\s+)?[\d. -]{4,}/gi, "");
      const chosen = invoiceDocumentChoices(questionWithoutUnit, faturasDaUc);
      if (intent.module === "pagamento") return { text: chosen.length ? "Escolha a fatura para consultar Pix, boleto e beneficiário. Não realizei pagamento." : "Não encontrei fatura emitida para esse pedido.", actions: chosen.map(f => action(`Pagamento · ${scalar(f.referencia)}`, `/faturas/${f.id}`)) };
      if (intent.module === "conta-luz" && intent.mode === "query") {
        const selecionadas = !ucPedida && !clientesCitados.length && (ctx.unitId || ctx.unitNumber) ? chosen.filter((f: any) => ctx.unitId && f.unidade_consumidora_id ? f.unidade_consumidora_id === ctx.unitId : String(f.numero_instalacao ?? "").replace(/\D/g, "") === String(ctx.unitNumber ?? "").replace(/\D/g, "")) : chosen;
        if (!ctx.generator && asksCemigSettlement(pedido) && /\b(?:pag|quita)/.test(pedido)) return { text: respostaContasPagasCemig(selecionadas), actions };
        const recentes = new Map<string, any>();
        for (const f of selecionadas as any[]) { const uc = String(f.unidade_consumidora_id ?? f.numero_instalacao ?? f.id); if (!recentes.has(uc)) recentes.set(uc, f); }
        return { text: recentes.size ? [...recentes.values()].slice(0, 4).map(resumoContaConcessionaria).join("\n\n") : "Não encontrei dados de fatura da concessionária para a UC e o período deste pedido.", actions };
      }
      const docs = intent.module === "conta-luz" ? chosen.filter(f => f.pdf_cemig_url) : chosen;
      return { text: docs.length ? "Toque no documento para abrir ou salvar." : "Não encontrei esse documento disponível para o período pedido.", documents: (intent.module === "conta-luz" && ucPedida && new Set(faturasDaUc.map(f => String(f.numero_instalacao ?? "").replace(/\D/g, ""))).size === 1 ? docs.slice(0, 1) : docs).map(f => ({ kind: intent.module === "conta-luz" ? "conta-luz" : "calculo", id: f.id, label: `${intent.module === "conta-luz" ? "Conta de luz" : "Cálculo"} · ${scalar(f.referencia)}` })) };
    }
    default: return { text: "Você pode abrir esta função diretamente abaixo.", actions };
  }
}

export async function resolveAssistantDocument(doc: AssistantDocument): Promise<{ url?: string; file?: string }> {
  if (doc.kind === "contrato") {
    const c = await buscarContratoDaUnidade(doc.id);
    return { url: c?.contrato_assinado_url || c?.contrato_gerado_url || c?.arquivo_pdf };
  }
  if (doc.kind === "proposta") return { file: await baixarPropostaDaUnidade(doc.id) };
  if (doc.kind === "calculo") return { url: await obterRelatorioCalculoFatura(doc.id) };
  if (doc.kind === "conta-luz") return { url: (await buscarFatura(doc.id))?.pdf_cemig_url };
  if (!doc.clientId) throw new Error("Cliente não selecionado");
  const rows = await listarFaturasAnexadasCliente(doc.clientId);
  return { url: rows.find(row => row.id === doc.id)?.url };
}

