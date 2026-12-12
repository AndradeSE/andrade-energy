import { IndicatorGradient } from "../ui/IndicatorGradient";
import { Alert, RefreshControl, StatusBar, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../assistant/AssistantNativeControls";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { useDashboard } from "../../hooks/useDashboard";
import { useFaturas } from "../../hooks/useFaturas";
import { useJanelaAutoleitura } from "../../hooks/useJanelaAutoleitura";
import { formatarCompetenciaBrasileira } from "../../services/faturas.service";
import { Colors, Radius, Shadows, Spacing, Typography } from "../../theme";

import EmptyState from "../ui/EmptyState";
import Button from "../ui/Button";
import { isAxiosError } from "axios";
import { useAuth } from "../../contexts/AuthContext";
import { useEmpresa } from "../../contexts/EmpresaContext";
import Card from "../ui/Card";
import Loading from "../ui/Loading";
import Screen from "../ui/Screen";
import { ElasticScrollView as ScrollView } from "../ui/ElasticScroll";

import ClienteHeader from "./ClienteHeader";
import EconomiaChart from "./EconomiaChart";
import EnergyFlowCard from "./EnergyFlowCard";
import QuickAccessCarousel from "../QuickAccessCarousel";
import { floatingHidden, loadFloatingPreference, setFloatingHidden, subscribeFloatingHidden } from "../../services/assistant-floating-preference";
import { isAssistantEnabled as isPreviewEnvironment } from "../../config/environment";
import { buscarCliente, listarMinhasUnidades } from "../../services/clientes.service";
import { pendingInvoiceRoute } from "../../services/pending-invoice-route";
import { obterRecebimentoFaturas } from "../../services/recebimento-faturas.service";
import { invoiceDisplayStatus } from "../../services/invoice-display-status";
import { pagamentoNaHome } from "../../services/pagamento-home";
import { invoiceReferencePeriod } from "../../utils/uc-energy-balance";
import { listarChamadosDaUnidade } from "../../services/falta-energia.service";

export default function ClienteHome() {
  const { logout, user, unidadeSelecionada } = useAuth();
  const { empresa } = useEmpresa();
  const { data, isLoading, error, refetch } = useDashboard();
  const faturas = useFaturas();
  const { textoLeitura, janela, consultandoPrazo, enviadaNestaJanela, consultandoLeituras } = useJanelaAutoleitura(unidadeSelecionada?.id, unidadeSelecionada?.numero);
  const [atualizando, setAtualizando] = useState(false);
  const [recebimentoObrigatorio, setRecebimentoObrigatorio] = useState(false);
  const [recebimentoAtivo, setRecebimentoAtivo] = useState(false);
  const [unidadeRecebimentoId, setUnidadeRecebimentoId] = useState("");
  const [unidadeComAutoleitura, setUnidadeComAutoleitura] = useState("");
  const [unidadeComChamados, setUnidadeComChamados] = useState("");
  const unidadeAtualId = unidadeSelecionada?.id;
  useEffect(() => {
    setUnidadeComChamados("");
    if (!unidadeAtualId) return;
    const controller = new AbortController();
    void listarChamadosDaUnidade(unidadeAtualId, controller.signal)
      .then(data => {
        if (!controller.signal.aborted && data.habilitado) setUnidadeComChamados(unidadeAtualId);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [unidadeAtualId, user?.id]);
  const leituraDisponivel = !!unidadeSelecionada &&
    (unidadeComAutoleitura === unidadeSelecionada.id ||
      (unidadeSelecionada.status === "ATIVA" && unidadeSelecionada.autoleitura_rural_ativa === true));
  const [concessionariaDaUnidade, setConcessionariaDaUnidade] = useState("");
  const assistantHidden = useSyncExternalStore(subscribeFloatingHidden, floatingHidden);
  useEffect(() => { if (user?.id) void loadFloatingPreference(String(user.id)); }, [user?.id]);

  useEffect(() => {
    const clienteId = String(user?.cliente_id ?? "");
    if (!clienteId) return;
    let ativa = true;
    setUnidadeComAutoleitura("");
    const unidadesPromise = listarMinhasUnidades();
    void unidadesPromise.then(unidades => {
      if (!ativa) return;
      const selecionada = (unidades as { id: string; status?: string; autoleitura_rural_ativa?: boolean }[]).find(unidade => unidade.id === unidadeSelecionada?.id);
      if (selecionada?.status === "ATIVA" && selecionada.autoleitura_rural_ativa === true) {
        setUnidadeComAutoleitura(selecionada.id);
      }
    }).catch(() => undefined);
    Promise.all([buscarCliente(clienteId), unidadesPromise])
      .then(async ([cliente, unidades]: any[]) => {
        const unidadeAtual = unidades?.find(
          (unidade: any) => String(unidade.id) === String(unidadeSelecionada?.id ?? ""),
        ) ?? unidades?.[0];
        const usinaAtual = Array.isArray(unidadeAtual?.usinas) ? unidadeAtual.usinas[0] : unidadeAtual?.usinas;
        const titularidadeDoCliente = usinaAtual?.titularidade_ucs_recebedoras === "CLIENTE";
        setRecebimentoObrigatorio(titularidadeDoCliente);
        const unidadeId = String(unidadeSelecionada?.id ?? unidadeAtual?.id ?? "");
        const unidadeComConcessionaria = unidades?.find(
          (unidade: any) => String(unidade?.distribuidora ?? "").trim(),
        );
        setConcessionariaDaUnidade(String(
          unidadeSelecionada?.distribuidora ||
          unidadeAtual?.distribuidora ||
          unidadeComConcessionaria?.distribuidora ||
          cliente?.distribuidora ||
          "",
        ).trim());
        setUnidadeRecebimentoId(unidadeId);
        if (titularidadeDoCliente && unidadeId) {
          const status = await obterRecebimentoFaturas(unidadeId);
          setRecebimentoAtivo(Boolean(status.ativo));
        } else {
          setRecebimentoAtivo(false);
        }
      })
      .catch(() => undefined);
    return () => { ativa = false; };
  }, [unidadeSelecionada?.id, user?.cliente_id]);
  async function atualizarPagina() {
    setAtualizando(true);
    try {
      await Promise.all([refetch(), faturas.refetch()]);
    } finally {
      setAtualizando(false);
    }
  }

  async function copiarPix(codigo: string) {
    try {
      await Clipboard.setStringAsync(codigo);
      Alert.alert("Código Pix copiado", "Cole o código no aplicativo do seu banco para pagar.");
    } catch {
      Alert.alert("Não foi possível copiar", "Abra a fatura e tente novamente.");
    }
  }

  if (isLoading) return <Loading />;

  if (error || !data) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    const mensagem = status === 401
      ? "Sua sessão expirou. Entre novamente na conta."
      : status === 403 || status === 404
        ? "Selecione novamente uma unidade vinculada à sua conta."
        : isAxiosError(error)
          ? `Não conseguimos consultar o servidor${status ? ` (HTTP ${status})` : ""}. Tente novamente.`
          : error?.message ?? "Selecione sua unidade consumidora para continuar.";
    return (
      <Screen>
        <View style={styles.errorContent}>
          <EmptyState
            icon="alert-circle-outline"
            title="Não foi possível carregar a sua energia"
            subtitle={mensagem}
          />
          <Button title={atualizando ? "Carregando…" : "Tentar novamente"} disabled={atualizando} onPress={atualizarPagina} style={{ marginTop: Spacing.md }} />
          <Button variant="secondary" title="Escolher unidade consumidora" onPress={() => router.replace("/selecionar-unidade")} style={{ marginTop: Spacing.md }} />
          {status === 401 ? <Button variant="secondary" title="Entrar novamente" onPress={() => { void logout(); }} style={{ marginTop: Spacing.md }} /> : null}
        </View>
      </Screen>
    );
  }

  const quantidadeEmAberto = Number(data.faturasEmAberto ?? 0);
  const valorEmAberto = Number(data.valorEmAberto ?? 0);
  const saldoAtual = data.saldoAtual == null ? null : Number(data.saldoAtual);
  const energiaCompensada = Number(data.ultimaFatura?.energiaCompensada ?? 0);
  // Backends anteriores não retornavam `consumo`. Até a atualização do
  // serviço, a energia compensada evita que o resumo apareça zerado.
  const consumo = Number(data.consumo ?? energiaCompensada ?? 0);
  const economiaMes = Number(data.economiaMes ?? 0);
  const economiaAcumulada = Number(data.economiaAcumulada ?? 0);
  const compensacao = consumo > 0
    ? Math.min(100, Math.round((energiaCompensada / consumo) * 100))
    : 0;
  const moeda = (valor: number) =>
    valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const competenciaAtual = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
  const periodoAtual = invoiceReferencePeriod(competenciaAtual);
  const resumoDoMesDisponivel = invoiceReferencePeriod(data.ultimaFatura?.competencia) === periodoAtual;
  const faturasDoMes = unidadeSelecionada?.numero ? (faturas.data ?? [])
    .filter(fatura => invoiceReferencePeriod(fatura.referencia) === periodoAtual)
    .map(fatura => ({ fatura, status: invoiceDisplayStatus(fatura) })) : [];
  const faturaDoMes = faturasDoMes.find(({ status }) => status.label === "Em aberto" || status.label === "Vencida")
    ?? faturasDoMes.find(({ status }) => status.label === "Nada a pagar");
  const pagamento = faturaDoMes ? pagamentoNaHome(faturaDoMes.fatura) : undefined;
  const valorFatura = faturaDoMes?.fatura.valor_total_unificado ?? faturaDoMes?.fatura.valor_total;
  const valorFaturaDisponivel = valorFatura != null && valorFatura !== "" && Number.isFinite(Number(valorFatura));
  const energia = (valor: number) =>
    `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh`;
  const concessionariaVigente = String(
    unidadeSelecionada?.distribuidora || concessionariaDaUnidade || data.distribuidora || "",
  ).trim();
  const nomeEmpresa = String(empresa.nome || "Andrade Energy").trim();
  const nomeFaturaConcessionaria = concessionariaVigente
    ? `Fatura ${concessionariaVigente}`
    : "Fatura da concessionária";
  const nomeEnvioAutomatico = concessionariaVigente
    ? `Envio automático de fatura ${concessionariaVigente}`
    : "Envio automático de fatura da concessionária";

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={styles.screen}>
      <StatusBar backgroundColor="#006B3C" barStyle="light-content" />
      <ClienteHeader
        cliente={data.cliente}
        uc={data.uc}
        distribuidora={concessionariaVigente}
        onOpenProfile={() => router.navigate("/perfil")}
        onSearch={() => router.push({ pathname: "/pesquisa", params: { perfil: "consumidor" } } as any)}
      />

      <ScrollView
        style={styles.scroll}
        bounces
        alwaysBounceVertical
        overScrollMode="always"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={atualizarPagina}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        contentContainerStyle={styles.content}
      >
        <View style={styles.overviewHero}>
          <IndicatorGradient radius={Radius.xl} />
          {faturaDoMes ? (
            <>
              <Text style={styles.overviewEyebrow}>FATURA DO MÊS · {competenciaAtual}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityHint="Abre os detalhes desta fatura"
                onPress={() => router.push(`/faturas/${faturaDoMes.fatura.id}`)}
                activeOpacity={0.82}
                style={styles.invoiceSummaryRow}
              >
                <Text style={[styles.overviewValue, styles.invoiceSummaryValue]} numberOfLines={1} adjustsFontSizeToFit>
                  {valorFaturaDisponivel ? moeda(Number(valorFatura)) : "Valor indisponível"}
                </Text>
                <Text style={[styles.invoiceSummaryStatus, faturaDoMes.status.vencida ? styles.invoiceSummaryOverdue : faturaDoMes.status.label === "Nada a pagar" ? styles.invoiceSummaryPaid : styles.invoiceSummaryOpen]}>
                  {faturaDoMes.status.label}
                </Text>
                <Ionicons name="chevron-forward" size={17} color="#CDEBDE" />
              </TouchableOpacity>
              {pagamento ? <View style={styles.payActions}>
                {pagamento.pix ? <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Copiar código Pix da fatura do mês"
                  activeOpacity={0.84}
                  onPress={() => void copiarPix(pagamento.pix!)}
                  style={styles.payPrimary}
                >
                  <Ionicons name="copy-outline" size={18} color="#063E31" />
                  <Text style={styles.payPrimaryText}>Copiar Pix</Text>
                </TouchableOpacity> : null}
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={pagamento.cemig ? "Ver como pagar a conta da Cemig" : "Pagar a fatura do mês"}
                  activeOpacity={0.84}
                  onPress={() => router.push(`/faturas/${faturaDoMes.fatura.id}`)}
                  style={pagamento.pix ? styles.paySecondary : styles.payPrimary}
                >
                  <Text style={pagamento.pix ? styles.paySecondaryText : styles.payPrimaryText}>{pagamento.cemig ? "Ver como pagar" : "Pagar fatura"}</Text>
                </TouchableOpacity>
              </View> : null}
            </>
          ) : faturas.isError ? <Text style={styles.overviewCaption}>Não foi possível consultar a fatura.</Text> : null}
          <View style={faturaDoMes ? styles.monthSummary : styles.monthSummaryWithoutInvoice}>
            <Text style={styles.overviewEyebrow}>RESUMO DO MÊS</Text>
            {resumoDoMesDisponivel ? <View style={styles.monthSummaryRow}>
              <Text style={styles.monthSavingText}>{moeda(economiaMes)} de economia</Text>
              <Text style={styles.monthSavingText}>{compensacao}% compensado</Text>
            </View> : <Text style={styles.overviewCaption}>Indicadores da competência ainda indisponíveis.</Text>}
          </View>
          <View style={styles.accumulatedSaving}>
            <Text style={styles.overviewEyebrow}>ECONOMIA ACUMULADA</Text>
            <Text style={styles.monthSavingText}>{moeda(economiaAcumulada)}</Text>
          </View>
        </View>

        {unidadeAtualId && unidadeComChamados === unidadeAtualId ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Está sem luz? Acione a Cemig por aqui"
            accessibilityHint="Abre o formulário de falta de energia"
            onPress={() => router.push("/estou-sem-luz")}
            activeOpacity={0.84}
            style={styles.outageNotice}
          >
            <Ionicons name="flash-off-outline" size={24} color={Colors.primary} />
            <View style={styles.outageNoticeCopy}>
              <Text style={styles.outageNoticeTitle}>Está sem luz?</Text>
              <Text style={styles.outageNoticeLink}>Acione a Cemig por aqui</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
          </TouchableOpacity>
        ) : null}
        <View style={styles.quickHeader}>
          <Text style={styles.quickTitle}>Acesso rápido</Text>
        </View>
        {unidadeSelecionada && (unidadeComAutoleitura === unidadeSelecionada.id || (unidadeSelecionada.status === "ATIVA" && unidadeSelecionada.autoleitura_rural_ativa === true)) ? (
          <View style={{ marginBottom: Spacing.md }}><Button
            title="Informar leitura do medidor"
            disabled={consultandoPrazo || consultandoLeituras || !janela.permitida || enviadaNestaJanela}
            onPress={() => router.push({ pathname: "/autoleitura", params: { id: unidadeSelecionada.id, numero: unidadeSelecionada.numero } })}
            style={{ alignSelf: "stretch", marginBottom: Spacing.sm }}
          />
          <Text style={{ color: Colors.subtitle, lineHeight: 20 }}>{textoLeitura}</Text></View>
        ) : null}
        {recebimentoObrigatorio && !recebimentoAtivo ? <TouchableOpacity activeOpacity={0.84} onPress={() => unidadeRecebimentoId ? router.push({ pathname: "/unidades/recebimento-email", params: { unidadeId: unidadeRecebimentoId } }) : router.push("/selecionar-unidade")} style={styles.requiredEmailCard}><View style={styles.requiredEmailIcon}><Ionicons name="alert-circle-outline" size={23} color="#9A5B00" /></View><View style={styles.requiredEmailCopy}><Text style={styles.requiredEmailTitle}>Ativação obrigatória</Text><Text style={styles.requiredEmailText}>Conecte seu e-mail para que as próximas faturas sejam recebidas e processadas automaticamente.</Text></View><Ionicons name="chevron-forward" size={20} color="#9A5B00" /></TouchableOpacity> : null}
        <QuickAccessCarousel
            addedItemIds={["trocar-unidade"]}
          storageKey="consumidor-home"
          pinnedIds={isPreviewEnvironment && assistantHidden ? ["mostrar-assistente"] : []}
          items={[
            ...(user?.cliente_id ? [{ id: "solicitar-nova-uc", icon: "add-circle-outline" as const, label: "Solicitar cadastro de nova UC", onPress: () => router.push({ pathname: "/clientes/faturas-anexadas", params: { clienteId: String(user.cliente_id) } }) }] : []),
            ...(unidadeSelecionada && (unidadeComAutoleitura === unidadeSelecionada.id || (unidadeSelecionada.status === "ATIVA" && unidadeSelecionada.autoleitura_rural_ativa === true)) ? [{
              id: "historico-autoleituras",
              icon: "time-outline" as const,
              label: "Histórico de leituras",
              onPress: () => router.push("/historico-autoleituras"),
            }] : []),
            ...(isPreviewEnvironment && assistantHidden ? [{ id: "mostrar-assistente", icon: "chatbubble-ellipses-outline" as const, image: require("../../assets/images/assistant-chat-3d-v2.png"), label: "Mostrar Solar", onPress: () => void setFloatingHidden(String(user?.id ?? ""), false) }] : []),
            {
              id: "contas-de-luz",
              icon: "document-attach-outline",
              label: nomeFaturaConcessionaria,
              onPress: () => router.push("/contas-de-luz"),
            },
            ...(recebimentoObrigatorio ? [{
              id: "recebimento-automatico",
              icon: "mail-unread-outline" as const,
              label: nomeEnvioAutomatico,
              onPress: () => unidadeRecebimentoId
                ? router.push({ pathname: "/unidades/recebimento-email", params: { unidadeId: unidadeRecebimentoId } })
                : router.push("/selecionar-unidade"),
            }] : []),
            { id: "sobre", icon: "information-circle-outline", label: "Sobre e atualizações", onPress: () => router.push("/sobre") },
            {
              id: "trocar-unidade",
              icon: "layers-outline",
              label: "Trocar unidade",
              onPress: () => router.push("/selecionar-unidade"),
            },
          ]}
        />

        <View style={styles.overviewHeader}>
          <Text style={styles.overviewTitle}>Visão geral</Text>
          <Text style={styles.overviewHint}>{data.ultimaFatura?.competencia ? `Competência ${data.ultimaFatura.competencia}` : "Aguardando a primeira leitura"}</Text>
        </View>
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <View style={styles.metricIcon}>
              <Ionicons name="flash-outline" size={19} color={Colors.primary} />
            </View>
            <Text style={styles.metricLabel}>Consumo</Text>
            <Text style={styles.metricValue}>{energia(consumo)}</Text>
          </View>
          <View style={styles.metricCard}>
            <View style={styles.metricIcon}>
              <Ionicons name="battery-charging-outline" size={19} color={Colors.primary} />
            </View>
            <Text style={styles.metricLabel}>Saldo acumulado</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={styles.metricValue}>
              {saldoAtual !== null && Number.isFinite(saldoAtual) ? `${saldoAtual.toLocaleString("pt-BR",{maximumFractionDigits:2})} kWh` : "Não informado"}
            </Text>
            <Text numberOfLines={1} style={styles.metricNote}>
              {data.competenciaSaldo ? `Referência: ${formatarCompetenciaBrasileira(data.competenciaSaldo)}` : "Aguardando leitura da UC"}
            </Text>
          </View>
        </View>

        {quantidadeEmAberto > (pagamento ? 1 : 0) ? <>
        <View style={styles.invoiceSectionHeader}>
          <Text style={styles.invoiceSectionTitle}>Faturas pendentes</Text>
          <TouchableOpacity onPress={() => router.push("/faturas")}>
            <Text style={styles.invoiceSeeAll}>VER TODOS</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          accessibilityLabel="Abrir faturas pendentes"
          activeOpacity={0.86}
          onPress={() => router.push(pendingInvoiceRoute(faturas.data ?? []) as any)}
        >
          <Card style={styles.invoiceCard}>
            <View style={styles.emptyInvoiceHeader}>
              <View style={styles.emptyInvoiceIcon}>
                <Ionicons
                  name="receipt-outline"
                  size={22}
                  color={Colors.primary}
                />
              </View>
              <View style={styles.emptyInvoiceContent}>
                <Text style={styles.emptyInvoiceEyebrow}>PENDÊNCIAS</Text>
                <Text style={styles.emptyInvoiceTitle}>
                  {quantidadeEmAberto}{" "}
                  {quantidadeEmAberto === 1 ? "fatura" : "faturas"}
                </Text>
              </View>
              <Text style={styles.emptyInvoiceValue}>
                {valorEmAberto.toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                })}
              </Text>
            </View>
            <Text style={styles.emptyInvoiceHint}>
              {quantidadeEmAberto > 0
                ? "Consulte vencimentos, pagamentos e documentos disponíveis."
                : "Você não possui faturas pendentes no momento."}
            </Text>
          </Card>
        </TouchableOpacity>
        </> : null}

        <EnergyFlowCard
          injecao={data.ultimaFatura?.energiaInjetada ?? 0}
          compensacao={data.ultimaFatura?.energiaCompensada ?? 0}
        />

        <EconomiaChart
          historico={Array.isArray(data.historico) ? data.historico : []}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
    backgroundColor: Colors.background,
  },

  errorContent: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.lg,
  },

  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl * 3,
  },
  overviewHero: {
    minHeight: 188,
    marginBottom: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: "#063E31",
    ...Shadows.card,
  },
  invoiceSummaryRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  invoiceSummaryValue: { flex: 1, minWidth: 0 },
  invoiceSummaryStatus: { borderRadius: Radius.round, paddingHorizontal: Spacing.sm, paddingVertical: 4, fontWeight: "800" },
  invoiceSummaryOverdue: { color: "#7F1D1D", backgroundColor: "#FECACA" },
  invoiceSummaryPaid: { color: "#14532D", backgroundColor: "#BBF7D0" },
  payActions: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.md },
  payPrimary: { flex: 1, minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: Radius.md, backgroundColor: "#F6CC32" },
  payPrimaryText: { color: "#063E31", fontSize: Typography.small, fontWeight: "900" },
  paySecondary: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, borderWidth: 1, borderColor: "#FFFFFF80" },
  paySecondaryText: { color: "#FFFFFF", fontSize: Typography.small, fontWeight: "900" },
  invoiceSummaryOpen: { color: "#78350F", backgroundColor: "#FDE68A" },
  monthSummary: { marginTop: Spacing.md, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: "#FFFFFF40", gap: 6 },
  monthSummaryWithoutInvoice: { gap: 6 },
  monthSummaryRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: Spacing.xs },
  accumulatedSaving: { marginTop: Spacing.sm, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.xs },
  overviewEyebrow: {
    color: "#86EFAC",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },
  overviewValue: {
    marginTop: 6,
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: -0.8,
  },
  overviewCaption: {
    marginTop: 4,
    color: "#CDEBDE",
    fontSize: Typography.small,
    lineHeight: 18,
  },
  monthSavingText: { color: "#A7F3D0", fontSize: 12, fontWeight: "800" },
  requiredEmailCard: { minHeight: 78, flexDirection: "row", alignItems: "center", marginBottom: Spacing.md, padding: Spacing.md, borderWidth: 1, borderColor: "#F3C66B", borderRadius: Radius.lg, backgroundColor: "#FFF8E8" }, requiredEmailIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: "#FFE8B2" }, requiredEmailCopy: { flex: 1, marginHorizontal: Spacing.sm }, requiredEmailTitle: { color: "#704000", fontSize: Typography.small, fontWeight: "900" }, requiredEmailText: { marginTop: 3, color: "#825B1E", fontSize: 12, lineHeight: 16 },
  overviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  overviewTitle: { color: Colors.text, fontSize: 17, fontWeight: "800" },
  overviewHint: { color: Colors.subtitle, fontSize: 12, fontWeight: "600" },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  metricCard: {
    width: "48%",
    minHeight: 128,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    ...Shadows.card,
  },
  invoiceCard: { backgroundColor: Colors.surface },
  metricIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
  },
  metricLabel: {
    marginTop: Spacing.sm,
    color: Colors.subtitle,
    fontSize: 12,
    fontWeight: "700",
  },
  metricValue: {
    marginTop: 3,
    color: Colors.text,
    fontSize: Typography.body,
    fontWeight: "900",
  },
  metricNote: {
    marginTop: 3,
    color: Colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  outageNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: "#C3E2D1",
    backgroundColor: "#EFF8F3",
  },
  outageNoticeCopy: { flex: 1 },
  outageNoticeTitle: { color: "#173D2E", fontSize: Typography.small, fontWeight: "700" },
  outageNoticeLink: { marginTop: 3, color: Colors.primary, fontSize: Typography.small },
  quickHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  quickTitle: { color: Colors.text, fontSize: 17, fontWeight: "800" },
  quickHint: { color: Colors.subtitle, fontSize: 12, fontWeight: "600" },
  invoiceSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  invoiceSectionTitle: { color: Colors.text, fontSize: 17, fontWeight: "800" },
  invoiceSeeAll: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  emptyInvoiceHeader: { flexDirection: "row", alignItems: "center" },
  emptyInvoiceIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: Colors.primaryLight,
  },
  emptyInvoiceContent: { flex: 1, marginLeft: Spacing.sm },
  emptyInvoiceEyebrow: {
    color: Colors.subtitle,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  emptyInvoiceTitle: {
    marginTop: 3,
    color: Colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  emptyInvoiceValue: { color: Colors.text, fontSize: 16, fontWeight: "800" },
  emptyInvoiceHint: {
    marginTop: Spacing.md,
    color: Colors.subtitle,
    fontSize: 12,
    lineHeight: 18,
  },
});
