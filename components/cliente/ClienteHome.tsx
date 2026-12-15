import { Alert, Image } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useFaturas } from "../../hooks/useFaturas";
import { invoiceDisplayStatus } from "../../services/invoice-display-status";
import { pagamentoNaHome } from "../../services/pagamento-home";
import { invoiceReferencePeriod } from "../../utils/uc-energy-balance";
import HomeBalance from "../ui/HomeBalance";
import { RefreshControl, StatusBar, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../assistant/AssistantNativeControls";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { useDashboard } from "../../hooks/useDashboard";
import { Colors, Radius, Shadows, Spacing, Typography } from "../../theme";

import EmptyState from "../ui/EmptyState";
import Button from "../ui/Button";
import { isAxiosError } from "axios";
import { useAuth } from "../../contexts/AuthContext";
import { useEmpresa } from "../../contexts/EmpresaContext";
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
import { obterRecebimentoFaturas } from "../../services/recebimento-faturas.service";

export default function ClienteHome() {
  const { logout, user, unidadeSelecionada } = useAuth();
  const { empresa } = useEmpresa();
  const faturas = useFaturas();
  const { data, isLoading, error, refetch } = useDashboard();
  const [atualizando, setAtualizando] = useState(false);
  const [recebimentoObrigatorio, setRecebimentoObrigatorio] = useState(false);
  const [recebimentoAtivo, setRecebimentoAtivo] = useState(false);
  const [unidadeRecebimentoId, setUnidadeRecebimentoId] = useState("");
  const [concessionariaDaUnidade, setConcessionariaDaUnidade] = useState("");
  const assistantHidden = useSyncExternalStore(subscribeFloatingHidden, floatingHidden);
  useEffect(() => { if (user?.id) void loadFloatingPreference(String(user.id)); }, [user?.id]);

  useEffect(() => {
    const clienteId = String(user?.cliente_id ?? "");
    if (!clienteId) return;
    Promise.all([buscarCliente(clienteId), listarMinhasUnidades()])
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
  }, [unidadeSelecionada?.id, user?.cliente_id]);
  async function atualizarPagina() {
    setAtualizando(true);
    try {
      await refetch();
    } finally {
      setAtualizando(false);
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
          <Button title="Escolher unidade consumidora" onPress={() => router.replace("/selecionar-unidade")} style={{ marginTop: Spacing.md }} />
          {status === 401 ? <Button title="Entrar novamente" onPress={() => { void logout(); }} style={{ marginTop: Spacing.md }} /> : null}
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
  const faturaDoMes = faturasDoMes.find(({ status }) => status.label === "Em aberto" || status.label === "Vencida") ?? faturasDoMes.find(({status})=>status.label==="Nada a pagar");
  const pagamento = faturaDoMes ? pagamentoNaHome(faturaDoMes.fatura) : undefined;
  const valorFatura = faturaDoMes?.fatura.valor_total_unificado ?? faturaDoMes?.fatura.valor_total;
  const valorFaturaDisponivel = valorFatura != null && valorFatura !== "" && Number.isFinite(Number(valorFatura));
  async function copiarPix(codigo: string) {
    try {
      await Clipboard.setStringAsync(codigo);
      Alert.alert("Código Pix copiado", "Cole o código no aplicativo do seu banco para pagar.");
    } catch {
      Alert.alert("Não foi possível copiar", "Abra a fatura e tente novamente.");
    }
  }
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
      <StatusBar backgroundColor="#F7F9F7" barStyle="dark-content" />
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
        <HomeBalance
          title="Economia do mês"
          badge={resumoDoMesDisponivel && faturaDoMes?.fatura.desconto_real_percentual != null && Number.isFinite(Number(faturaDoMes.fatura.desconto_real_percentual)) ? Number(faturaDoMes.fatura.desconto_real_percentual).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%" : undefined}
          value={resumoDoMesDisponivel && data.economiaMes != null ? moeda(economiaMes) : "Aguardando leitura"}
          details={[
            {label:"Economia acumulada", value:data.economiaAcumulada != null ? moeda(economiaAcumulada) : "Indisponível"},
          ]}
        />
        <View style={styles.paper}>
          <View style={{flexDirection:"row",alignItems:"center",gap:6}}>
            <Text style={[styles.ink,{flex:1}]}>Fatura de {new Intl.DateTimeFormat("pt-BR",{month:"long",timeZone:"America/Sao_Paulo"}).format(new Date())}</Text>
            {faturaDoMes && <Text style={{fontSize:12,color:"#6C4100",paddingHorizontal:10,paddingVertical:4,borderRadius:14,backgroundColor:faturaDoMes.status.vencida?"#FFD8CC":"#FFE6B6"}}>{faturaDoMes.status.label}</Text>}
          </View>
          {faturaDoMes ? <>
            <Text style={[styles.ink,{fontSize:29,marginTop:6}]}>{valorFaturaDisponivel ? moeda(Number(valorFatura)) : "Valor indisponível"}</Text>
            {faturaDoMes.fatura.vencimento && <Text>Vence em {String(faturaDoMes.fatura.vencimento).slice(0,10).split("-").reverse().join("/")}</Text>}
            {pagamento && <TouchableOpacity onPress={()=>pagamento.pix ? void copiarPix(pagamento.pix) : router.push(`/faturas/${faturaDoMes.fatura.id}`)} style={{backgroundColor:"#00563D",alignItems:"center",padding:12,borderRadius:11,marginTop:12}}>
              <Text style={{color:"white",fontWeight:"700",fontSize:16}}>{pagamento.pix ? "❖  Pagar com Pix" : pagamento.cemig ? "Ver como pagar" : "Ver opções de pagamento"}</Text>
            </TouchableOpacity>}
          </> : <Text style={{marginTop:10}}>{faturas.isError?"Não foi possível consultar a fatura.":faturas.isLoading?"Consultando…":"Nenhuma fatura em aberto nesta competência."}</Text>}
          <TouchableOpacity onPress={()=>faturaDoMes ? router.push(`/faturas/${faturaDoMes.fatura.id}`) : router.push("/faturas")} style={{alignItems:"center",paddingTop:12,paddingBottom:3}}><Text style={{color:"#00563D",fontWeight:"700"}}>{faturaDoMes?"Ver fatura":"Ver faturas"}</Text></TouchableOpacity>
        </View>
        <View style={styles.paper}>
          <Text style={styles.ink}>Minha energia</Text>
          <Image resizeMode="contain" style={{width:"100%",aspectRatio:3}} source={require("../../assets/images/minha-energia.png")}/>
          <Text style={{backgroundColor:"#DEF4E5",borderRadius:10,textAlign:"center",padding:9,color:"#00362A",fontWeight:"700"}}>{Number(data.consumo)>0 && data.ultimaFatura?.energiaCompensada!=null ? compensacao+"% do consumo compensado":"Aguardando dados de consumo"}</Text>
        </View>
        <EconomiaChart
          historico={Array.isArray(data.historico) ? data.historico : []}
        />
        <View style={styles.quickHeader}>
          <Text style={styles.quickTitle}>Acesso rápido</Text>
        </View>
        {recebimentoObrigatorio && !recebimentoAtivo ? <TouchableOpacity activeOpacity={0.84} onPress={() => unidadeRecebimentoId ? router.push({ pathname: "/unidades/recebimento-email", params: { unidadeId: unidadeRecebimentoId } }) : router.push("/selecionar-unidade")} style={styles.requiredEmailCard}><View style={styles.requiredEmailIcon}><Ionicons name="alert-circle-outline" size={23} color="#9A5B00" /></View><View style={styles.requiredEmailCopy}><Text style={styles.requiredEmailTitle}>Ativação obrigatória</Text><Text style={styles.requiredEmailText}>Conecte seu e-mail para que as próximas faturas sejam recebidas e processadas automaticamente.</Text></View><Ionicons name="chevron-forward" size={20} color="#9A5B00" /></TouchableOpacity> : null}
        <QuickAccessCarousel
          storageKey="consumidor-home"
          pinnedIds={isPreviewEnvironment && assistantHidden ? ["mostrar-assistente"] : []}
          items={[
            ...(isPreviewEnvironment && assistantHidden ? [{ id: "mostrar-assistente", icon: "chatbubble-ellipses-outline" as const, image: require("../../assets/images/assistant-chat-3d-v2.png"), label: "Mostrar Solar", onPress: () => void setFloatingHidden(String(user?.id ?? ""), false) }] : []),
            {
              id: "contas-de-luz",
              icon: "document-attach-outline",
              label: nomeFaturaConcessionaria,
              onPress: () => router.push("/contas-de-luz"),
            },
            {
              id: "anexar-fatura",
              icon: "cloud-upload-outline",
              label: `Anexar ${nomeFaturaConcessionaria.toLowerCase()}`,
              onPress: () => {
                const clienteId = String(user?.cliente_id ?? "");
                if (!clienteId) {
                  router.push("/perfil");
                  return;
                }
                router.push({ pathname: "/clientes/faturas-anexadas" as never, params: { clienteId } });
              },
            },
            ...(recebimentoObrigatorio ? [{
              id: "recebimento-automatico",
              icon: "mail-unread-outline" as const,
              label: nomeEnvioAutomatico,
              onPress: () => unidadeRecebimentoId
                ? router.push({ pathname: "/unidades/recebimento-email", params: { unidadeId: unidadeRecebimentoId } })
                : router.push("/selecionar-unidade"),
            }] : []),
            { id: "pesquisar", icon: "search-outline", label: "Pesquisar", onPress: () => router.push({ pathname: "/pesquisa", params: { perfil: "consumidor" } }) },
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
          <Text style={styles.overviewHint}>Competência atual</Text>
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
              <Ionicons name="sunny-outline" size={19} color={Colors.primary} />
            </View>
            <Text style={styles.metricLabel}>Energia recebida</Text>
            <Text style={styles.metricValue}>{energia(energiaCompensada)}</Text>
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
              {data.competenciaSaldo ? `Referência: ${data.competenciaSaldo}` : "Aguardando leitura da UC"}
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.84}
            onPress={() => router.push("/faturas")}
            style={styles.metricCard}
          >
            <View style={styles.metricIcon}>
              <Ionicons
                name="receipt-outline"
                size={19}
                color={Colors.primary}
              />
            </View>
            <Text style={styles.metricLabel}>Faturas pendentes</Text>
            <Text style={styles.metricValue}>{quantidadeEmAberto}</Text>
            <Text style={styles.metricNote}>{moeda(valorEmAberto)}</Text>
          </TouchableOpacity>
        </View>

        <EnergyFlowCard
          injecao={data.ultimaFatura?.energiaInjetada ?? 0}
          compensacao={data.ultimaFatura?.energiaCompensada ?? 0}
          economiaMes={data.economiaMes}
          economiaAcumulada={data.economiaAcumulada}
        />


      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  paper:{borderRadius:16,backgroundColor:"white",padding:15,marginBottom:11,borderWidth:1,borderColor:"#E1EAE5",elevation:2},
  ink:{color:"#002F25",fontSize:18,fontWeight:"800"},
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
    paddingHorizontal:11,paddingTop:4,
    paddingBottom: Spacing.xxl * 3,
  },
  requiredEmailCard: { minHeight: 78, flexDirection: "row", alignItems: "center", marginBottom: Spacing.md, padding: Spacing.md, borderWidth: 1, borderColor: "#F3C66B", borderRadius: Radius.lg, backgroundColor: "#FFF8E8" }, requiredEmailIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: "#FFE8B2" }, requiredEmailCopy: { flex: 1, marginHorizontal: Spacing.sm }, requiredEmailTitle: { color: "#704000", fontSize: Typography.small, fontWeight: "900" }, requiredEmailText: { marginTop: 3, color: "#825B1E", fontSize: 11, lineHeight: 16 },
  overviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  overviewTitle: { color: Colors.text, fontSize: 17, fontWeight: "800" },
  overviewHint: { color: Colors.subtitle, fontSize: 11, fontWeight: "600" },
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
    fontSize: 11,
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
    fontSize: 10,
    fontWeight: "700",
  },
  quickHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  quickTitle: { color: Colors.text, fontSize: 17, fontWeight: "800" },
  quickHint: { color: Colors.subtitle, fontSize: 11, fontWeight: "600" },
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
    fontSize: 11,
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
    fontSize: 10,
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
