import MonthlyBars from "../ui/MonthlyBars";
import HomeBalance from "../ui/HomeBalance";
import PlantWeatherCover from "../usinas/PlantWeatherCover";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Alert, RefreshControl, Share, StyleSheet, Text, View } from "react-native";
import { Pressable } from "../assistant/AssistantNativeControls";

import { useAuth } from "../../contexts/AuthContext";
import { useDashboardGestor } from "../../hooks/useDashboardGestor";
import { importarFaturaGeradora } from "../../services/usinas.service";
import { listarUnidadesGestor } from "../../services/clientes.service";
import { obterLinkAplicativo, type AppDownload } from "../../services/app-download.service";
import * as CarteiraService from "../../services/carteira.service";
import {
  marcarCarteiraComoVista,
  verificarNovoRecebimento,
} from "../../services/carteira-notificacoes.service";
import { Colors, Radius, Shadows, Spacing, Typography } from "../../theme";
import {
  AppHeader,
  Button,
  ElasticScrollView as ScrollView,
  EmptyState,
  Metric,
  Screen,
} from "../ui";
import QuickAccessCarousel from "../QuickAccessCarousel";
import { floatingHidden, loadFloatingPreference, setFloatingHidden, subscribeFloatingHidden } from "../../services/assistant-floating-preference";
import { isAssistantEnabled as isPreviewEnvironment } from "../../config/environment";
import TabDataPending from "../ui/TabDataPending";
import {DeviceEventEmitter, Modal} from "react-native";
import RevenueChart from "./RevenueChart";
import { useQuery } from "@tanstack/react-query";
import { listarFaturas } from "../../services/faturas.service";
import { overdueInvoiceReply } from "../../services/local-assistant-invoices";

function formatarEnergia(valor: number) {
  return `${Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh`;
}

function formatarPercentual(valor: number) {
  return `${Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function formatarMoeda(valor: number) {
  return Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function rotuloCompetencia(valor: unknown) {
  const texto = String(valor ?? "");
  const correspondencia = texto.match(/^(\d{4})-(\d{2})/);
  if (!correspondencia) return texto.slice(0, 3) || "—";
  return new Intl.DateTimeFormat("pt-BR", { month: "short" })
    .format(new Date(Number(correspondencia[1]), Number(correspondencia[2]) - 1, 1))
    .replace(".", "");
}

const atalhos = [
  { icon: "card-outline", label: "Meu plano", rota: "/assinatura" },
  { icon: "person-add-outline", label: "Novo cliente", rota: "/clientes/novo" },
  { icon: "flash-outline", label: "Unidades consumidoras", rota: "/unidades" },
  { icon: "flash-outline", label: "Nova UC", rota: "/unidades/nova" },
  { icon: "document-attach-outline", label: "Faturar via PDF", rota: "/faturamento/manual" },
  { icon: "receipt-outline", label: "Faturas emitidas", rota: "/faturas" },
  { icon: "create-outline", label: "Faturamento manual", rota: "/faturamento/criar-manual" },
  { icon: "business-outline", label: "Nova usina", rota: "/usinas/nova" },
  { icon: "layers-outline", label: "Trocar usina", rota: "/selecionar-unidade" },
  { icon: "person-outline", label: "Meu perfil", rota: "/perfil" },
  { icon: "information-circle-outline", label: "Sobre e atualizações", rota: "/sobre" },
  { icon: "search-outline", label: "Pesquisar", rota: "/pesquisa?perfil=usinas" },
] as const;

export default function DashboardGestor() {
  const { usuario, usinaSelecionada, suspenderBloqueioTemporariamente } =
    useAuth();
  const { data, isLoading, error, refetch } = useDashboardGestor();
  const colaborador = String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_");
  const canReadOverdue = Boolean(usinaSelecionada?.id) && (usuario?.papel_empresa === "COLABORADOR_COMERCIAL" ? usuario.permissoes?.gerador_faturas === true : usuario?.permissoes?.faturas !== false);
  const overdueQuery = useQuery({
    queryKey: ["home-faturas-vencidas", usuario?.id, usinaSelecionada?.id],
    enabled: canReadOverdue,
    queryFn: () => listarFaturas(undefined, undefined, usinaSelecionada!.id),
  });
  useFocusEffect(useCallback(() => { if (canReadOverdue) void overdueQuery.refetch(); }, [canReadOverdue, overdueQuery.refetch]));
  const overdue = overdueInvoiceReply(canReadOverdue ? overdueQuery.data ?? [] : []).invoices;
  const overdueClients = new Set(overdue.map(fatura => (fatura as any).cliente_id).filter(Boolean)).size;
  const overdueTotal = overdue.reduce((total, fatura) => total + Number(fatura.valor_total_unificado ?? fatura.valor_total ?? 0), 0);
  const assistantHidden = useSyncExternalStore(subscribeFloatingHidden, floatingHidden);
  useEffect(() => { if (usuario?.id) void loadFloatingPreference(String(usuario.id)); }, [usuario?.id]);
  const [editSignal,setEditSignal] = useState(0);
  const [more,setMore]=useState<{text:string;go:()=>void}[]|null>(null);
  useFocusEffect(useCallback(()=>{
    const listener=DeviceEventEmitter.addListener("home:mais",setMore);
    return ()=>{listener.remove();setMore(null)};
  },[]));
  const [carteira, setCarteira] = useState<CarteiraService.Carteira | null>(
    null,
  );
  const [novoRecebimento, setNovoRecebimento] = useState(false);
  const [importando, setImportando] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  useFocusEffect(useCallback(() => { void refetch(); }, [refetch]));
  const carregarCarteira = useCallback(async () => {
    try {
      const proxima = await CarteiraService.carregarCarteira(usinaSelecionada?.id ?? usuario?.usina_id ?? undefined);
      setCarteira(proxima);
      if (usuario?.id)
        setNovoRecebimento(
          await verificarNovoRecebimento(
            String(usuario.id),
            proxima.totalRecebido,
          ),
        );
    } catch {
      setCarteira(null);
      /* O dashboard continua disponível se a carteira estiver temporariamente indisponível. */
    }
  }, [usuario?.id, usuario?.usina_id, usinaSelecionada?.id]);
  useFocusEffect(useCallback(() => {
    void carregarCarteira();
  }, [carregarCarteira]));
  async function atualizarPagina() {
    setAtualizando(true);
    try {
      await Promise.all([refetch(), carregarCarteira(), ...(usinaSelecionada?.id && usuario?.permissoes?.faturas !== false ? [overdueQuery.refetch()] : [])]);
    } finally {
      setAtualizando(false);
    }
  }
  async function abrirCarteira() {
    setNovoRecebimento(false);
    await marcarCarteiraComoVista();
    router.push("/financeiro");
  }


  async function compartilharApp(tipo: AppDownload) {
    try {
      await Share.share({
        message: `Baixe o aplicativo Andrade Energy ${tipo === "gerador" ? "Gerador" : "Consumidor"} para Android: ${obterLinkAplicativo(tipo)}`,
        title: `Andrade Energy ${tipo === "gerador" ? "Gerador" : "Consumidor"} para Android`,
      });
    } catch {
      Alert.alert("Não foi possível compartilhar", "Tente novamente em instantes.");
    }
  }

  async function atualizarGeracao() {
    const usinaId = usinaSelecionada?.id ?? usuario?.usina_id;
    if (!usinaId)
      return Alert.alert(
        "Usina não vinculada",
        "Escolha uma usina para importar os dados de produção.",
      );
    const retomarBloqueio = suspenderBloqueioTemporariamente();
    try {
      const arquivo = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (arquivo.canceled) return;

      setImportando(true);
      const item = arquivo.assets[0];
      const resultado = await importarFaturaGeradora(
        usinaId,
        item.uri,
        item.name,
      );
      await refetch();
      Alert.alert(
        "Produção atualizada",
        `${formatarEnergia(resultado.dados.energiaGerada)} calculados pelas medições de ${resultado.dados.referencia}.`,
      );
    } catch (erro: any) {
      Alert.alert(
        "Não foi possível atualizar",
        erro?.response?.data?.message ??
          erro?.message ??
          "Confira a fatura da unidade geradora.",
      );
    } finally {
      setImportando(false);
      retomarBloqueio();
    }
  }

  async function abrirFaturamentoAutomatico() {
    try {
      const usinaId = String(usinaSelecionada?.id ?? usuario?.usina_id ?? "");
      const unidades = (await listarUnidadesGestor(usinaId)).filter((item: any) => {
        const usina = Array.isArray(item.usinas) ? item.usinas[0] : item.usinas;
        return String(item.usina_id ?? usina?.id ?? "") === usinaId &&
          String(item.tipo ?? "BENEFICIARIA").toUpperCase() !== "GERADORA" &&
          String(usina?.titularidade_ucs_recebedoras ?? "GERADOR") === "GERADOR";
      });
      if (unidades.length === 1) {
        router.push({ pathname: "/unidades/recebimento-email", params: { unidadeId: unidades[0].id, escopo: "usina" } });
      } else {
        Alert.alert("Faturamento automático", unidades.length ? "Escolha a UC na lista para configurar o recebimento de suas contas." : "Cadastre uma UC recebedora sob titularidade do gerador antes de configurar o recebimento.", [
          { text: "Agora não", style: "cancel" }, { text: "Ver unidades", onPress: () => router.push("/unidades") },
        ]);
      }
    } catch {
      Alert.alert("Não foi possível consultar as unidades", "Confira sua conexão e tente novamente.");
    }
  }

  // Sem seleção, inclusive no primeiro cadastro, a Home não é o destino.
  // A lista permite escolher uma usina existente ou cadastrar a primeira.
  if (!usinaSelecionada?.id && !usuario?.usina_id) {
    return <Redirect href="/selecionar-unidade" />;
  }
  if (isLoading) return <Screen><AppHeader title="Início" subtitle="Sua energia em um só lugar" contextTitle="Visão geral da operação" contextSubtitle="Preparando dados da usina" icon="sunny-outline" /><TabDataPending /></Screen>;
  if (error || !data)
    return (
      <Screen>
        <View style={styles.errorContent}>
          <EmptyState
            icon="alert-circle-outline"
            title="Não foi possível carregar a usina"
            subtitle="Verifique sua conexão e tente novamente."
          />
          <Button title="Escolher ou cadastrar usina" onPress={() => router.replace("/selecionar-unidade")} />
          <Button title="Tentar novamente" onPress={() => void refetch()} />
        </View>
      </Screen>
    );

  const historicoGeracao: {label:string;value:number}[] = (Array.isArray(data.historico) ? data.historico : [])
    .slice(0, 12)
    .reverse()
    .map((item: any) => ({
      label: rotuloCompetencia(item.competencia),
      value: Math.max(0, Number(item.energiaGerada ?? item.energia_gerada ?? 0)),
    }));
  const recebimentoProducaoAtivo = data.unidadeGeradora?.recebimento_email_ativo === true;
  const abrirRecebimentoProducao = () => {
    const unidadeGeradoraId = data.unidadeGeradora?.id;
    if (unidadeGeradoraId) {
      router.push({ pathname: "/unidades/recebimento-email", params: { unidadeId: unidadeGeradoraId, finalidade: "PRODUCAO_USINA" } });
      return;
    }
    const usinaId = usinaSelecionada?.id ?? usuario?.usina_id;
    if (usinaId) router.push({ pathname: "/usinas/[id]", params: { id: usinaId } });
  };

  const faturado = Number(data.desempenho?.faturadoMes ?? data.receitaPrevista);
  const recebido = Number(data.desempenho?.recebidoMes ?? data.receitaRealizada);
  const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  const ultimo = meses.findIndex(m=>m.toLowerCase()===historicoGeracao.at(-1)?.label.slice(0,3).toLowerCase());
  const renderShortcuts = (compact:boolean) => (
          <QuickAccessCarousel customizeSignal={editSignal} shortcuts={compact ? (colaborador ? [] : [
              {icon:"people-outline",label:"Clientes",onPress:()=>router.push("/(tabs)/clientes")},
              {icon:"document-text-outline",label:"Faturar",onPress:()=>router.push("/faturamento/manual" as any)},
              {icon:"share-social-outline",label:"Rateio",onPress:()=>router.push("/operacao/rateio" as any)},
              {icon:"wallet-outline",label:"Carteira",onPress:()=>void abrirCarteira()},
            ]) : undefined}
            storageKey={`gestor-home-${usuario?.id ?? "anonimo"}`}
            pinnedIds={["simular-economia", "rateio-mensal", "compartilhar-app-gerador", ...(isPreviewEnvironment && assistantHidden ? ["mostrar-assistente"] : [])]}
            items={[
              {id:'simular-economia',icon:'calculator-outline' as const,label:'Simular economia',onPress:()=>router.push('/simulacao-economia' as any)},
              ...(usinaSelecionada?.id && (usuario?.papel_empresa==='COLABORADOR_COMERCIAL'?usuario?.permissoes?.gerador_operacao===true:usuario?.papel_empresa==='COLABORADOR_GERADOR'?usuario?.permissoes?.operacao===true:true) ? [{id:'rateio-mensal',icon:'git-merge-outline' as const,label:'Rateio',onPress:()=>router.push('/operacao/rateio' as any)}] : []),
              ...(isPreviewEnvironment && assistantHidden ? [{ id: "mostrar-assistente", icon: "chatbubble-ellipses-outline" as const, image: require("../../assets/images/assistant-chat-3d-v2.png"), label: "Mostrar Solar", onPress: () => void setFloatingHidden(String(usuario?.id ?? ""), false) }] : []),
              ...atalhos.filter((atalho) => (usuario?.papel_empresa !== "COLABORADOR_COMERCIAL" || !({"Novo cliente":"clientes", "Unidades consumidoras":"unidades", "Nova UC":"unidades", "Faturar via PDF":"faturas", "Faturas emitidas":"faturas", "Faturamento manual":"faturas", "Nova usina":"usinas"} as Record<string,string>)[atalho.label] || usuario.permissoes?.[`gerador_${({"Novo cliente":"clientes", "Unidades consumidoras":"unidades", "Nova UC":"unidades", "Faturar via PDF":"faturas", "Faturas emitidas":"faturas", "Faturamento manual":"faturas", "Nova usina":"usinas"} as Record<string,string>)[atalho.label]}`] === true) && (!colaborador || !(usuario?.permissoes?.ambientes_gerador === true ? ["Colaboradores", "Financeiro"] : ["Colaboradores", "Novo cliente", "Nova usina", "Nova UC", "Financeiro"]).includes(atalho.label))).map((atalho) => ({
                icon: atalho.icon,
                label: atalho.label,
                onPress: () => router.push(atalho.rota as any),
              })),
              ...(!colaborador && usinaSelecionada?.id ? [{
                icon: "create-outline" as const,
                label: "Editar dados da usina",
                onPress: () => router.push({ pathname: "/usinas/editar", params: { id: usinaSelecionada.id } }),
              }] : []),
              ...(!colaborador ? [
                { id: "importar-producao", icon: "document-attach-outline" as const, label: importando ? "Importando produção…" : "Importar produção PDF", onPress: () => { if (!importando) void atualizarGeracao(); } },
                { id: "recebimento-producao", icon: "mail-unread-outline" as const, label: "Recebimento da usina", onPress: abrirRecebimentoProducao },
                { id: "faturamento-automatico", icon: "mail-outline" as const, label: "Faturamento automático", onPress: () => void abrirFaturamentoAutomatico() },
                ...(usinaSelecionada?.id ? [{ id: "inversores", icon: "hardware-chip-outline" as const, label: "Inversores", onPress: () => router.push({ pathname: "/usinas/inversores", params: { id: usinaSelecionada.id } }) }] : []),
              ] : []),
              {
                id: "compartilhar-app-gerador",
                icon: "share-social-outline",
                label: "Compartilhar app Gerador",
                value: "Para Android",
                onPress: () => void compartilharApp("gerador"),
              },
              {
                id: "Compartilhar app do cliente",
                icon: "share-social-outline",
                label: "Compartilhar app Consumidor",
                value: "Para Android",
                onPress: () => void compartilharApp("consumidor"),
              },
            ]}
          />
  );
  const barras = ultimo<0 ? historicoGeracao.slice(-6) : Array.from({length:6},(_,i)=>{
    const label=meses[(ultimo+7+i)%12];
    const leitura=historicoGeracao.find(h=>h.label.slice(0,3).toLowerCase()===label.toLowerCase());
    return {label,value:leitura?.value??-1};
  });
  const teto = Math.max(5,Math.ceil(Math.max(0,...barras.map(x=>x.value))/500)*500);
  return (
    <Screen>
      <AppHeader
        contextSubtitle={`Competência ${data.competencia}`}
        contextTitle={usuario?.nome?.trim() ? "Olá, " + usuario.nome.trim().split(/\s+/)[0] : "Visão geral da operação"}
        icon="sunny-outline"
        subtitle="Sua energia em um só lugar"
        title="Início"
        onSearch={() => router.push({ pathname: "/pesquisa", params: { perfil: "usinas" } } as any)}
      />
      <ScrollView
        removeClippedSubviews
        bounces
        alwaysBounceVertical
        overScrollMode="always"
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={atualizarPagina}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {usinaSelecionada?.id ? (
          <View style={{marginBottom: 9}}>
            <PlantWeatherCover compact usinaId={usinaSelecionada.id} source={require("../../assets/images/capa-usina.png")}>
              <Text onPress={()=>router.push("/selecionar-unidade")} numberOfLines={2} style={{color:"white", fontWeight:"800", fontSize:20}}>{usinaSelecionada.nome}</Text>
            </PlantWeatherCover>
          </View>
        ) : null}
        {!colaborador && Number.isFinite(faturado) && Number.isFinite(recebido) ? (
          <HomeBalance
            title="Receita faturada"
            value={formatarMoeda(faturado)}
            progress={faturado > 0 ? recebido / faturado : 0}
            details={[
              {label:"Recebido", value:formatarMoeda(recebido)},
              {label:"A receber", value:formatarMoeda(Math.max(0, faturado - recebido))},
            ]}
          />
        ) : null}
        {renderShortcuts(true)}
        <MonthlyBars title="Geração mensal" total={"ϟ "+formatarEnergia(data.energiaGerada)} barras={barras.map(it=>({...it,value:it.value<0?null:it.value}))} teto={teto} format={formatarEnergia}/>
        {overdue.length > 0 ? <Pressable accessibilityRole="button" accessibilityLabel="Conferir faturas vencidas desta usina" onPress={() => router.push({ pathname: "/(tabs)/faturas", params: { solarFiltro: "vencidas" } })} style={{ padding: 16, borderRadius: 16, backgroundColor: "#FFF1F2", borderWidth: 1, borderColor: "#FDA4AF", gap: 6 }}>
          <Text style={{ color: "#9F1239", fontSize: 17, fontWeight: "700" }}>{overdue.length} fatura(s) vencida(s) · {overdueClients} cliente(s)</Text>
          <Text style={{ color: "#881337" }}>Valor das faturas: {formatarMoeda(overdueTotal)}</Text>
          <Text style={{ color: "#881337" }}>Toque para conferir os pagamentos registrados e as cobranças desta usina.</Text>
        </Pressable> : overdueQuery.isError ? <Text accessibilityRole="alert" style={{ color: "#9F1239" }}>Não foi possível conferir as faturas vencidas. Atualize a página para tentar novamente.</Text> : null}
        {more && <Modal transparent animationType="fade" visible onRequestClose={()=>setMore(null)}>
          <Pressable onPress={()=>setMore(null)} style={{flex:1,justifyContent:"flex-end",backgroundColor:"#001B1860"}}>
            <View style={{backgroundColor:"white",padding:20,borderTopLeftRadius:24,borderTopRightRadius:24,paddingBottom:40}}>
              <Text style={{color:"#003528",fontSize:21,fontWeight:"800"}}>Mais</Text>
              {more.map(item=><Pressable key={item.text} onPress={()=>{setMore(null);item.go()}} style={{paddingVertical:13}}><Text style={{fontSize:16,color:"#014232"}}>{item.text}</Text></Pressable>)}
        <Pressable onPress={()=>{setMore(null);setEditSignal(n=>n+1)}} style={{paddingVertical:14}}><Text style={{fontSize:16,color:"#014232"}}>Personalizar acesso rápido</Text></Pressable>
            </View>
          </Pressable>
        </Modal>}

        <View style={styles.generationSummary}>
          <View style={styles.generationSummaryTop}>
            <View>
              <Text style={styles.generationEyebrow}>GERAÇÃO DO MÊS</Text>
              <Text style={styles.generationValue}>
                {formatarEnergia(data.energiaGerada)}
              </Text>
              <Text style={styles.generationCaption}>
                Energia produzida na competência atual
              </Text>
              {recebimentoProducaoAtivo ? <View style={styles.generationAutoBadge}>
                <Ionicons name="checkmark-circle" size={15} color="#A7F3D0" />
                <Text style={styles.generationAutoText}>Dados automáticos ativados</Text>
              </View> : null}
            </View>
            <View style={styles.generationIcon}>
              <Ionicons name="sunny" size={27} color="#D1FF83" />
            </View>
          </View>
          <View style={styles.generationFooter}>
            <Text style={styles.generationFooterText}>
              {formatarPercentual(data.capacidadeReservada)} reservada
            </Text>
            <Text style={styles.generationFooterText}>
              {formatarPercentual(data.capacidadeDisponivel)} livre
            </Text>
          </View>
          <View style={styles.generationActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Importar dados de produção via PDF" disabled={importando} onPress={atualizarGeracao} style={[styles.generationAction, styles.generationActionPrimary, importando && styles.disabled]}>
              <Ionicons name="document-attach-outline" size={22} color="#0A513E" />
              <Text style={styles.generationActionTitle}>{importando ? "Lendo PDF..." : "Importar via PDF"}</Text>
              <Text style={styles.generationActionSubtitle}>Dados de produção</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Gerenciar recebimento de dados automático" onPress={abrirRecebimentoProducao} style={[styles.generationAction, styles.generationActionSecondary]}>
              <Ionicons name={recebimentoProducaoAtivo ? "checkmark-circle-outline" : "mail-unread-outline"} size={22} color="#FFFFFF" />
              <Text style={[styles.generationActionTitle, styles.generationActionTitleSecondary]}>Gerenciar recebimento</Text>
              <Text style={[styles.generationActionSubtitle, styles.generationActionSubtitleSecondary]}>de dados automático</Text>
            </Pressable>
          </View>
        </View>



        {carteira ? (
          <Pressable
            onPress={() => void abrirCarteira()}
            style={styles.walletSummary}
          >
            <View style={styles.walletSummaryTop}>
              <View>
                <Text style={styles.walletEyebrow}>CARTEIRA ANDRADE</Text>
                <Text style={styles.walletBalance}>
                  {formatarMoeda(carteira.saldoDisponivel)}
                </Text>
                <Text style={styles.walletCaption}>
                  Valor disponível para transferência
                </Text>
              </View>
              <View style={styles.walletIcon}>
                <Ionicons name="wallet" size={25} color="#FFFFFF" />
              </View>
            </View>
            <View style={styles.walletFooter}>
              <Text style={styles.walletFooterText}>
                Recebido: {formatarMoeda(carteira.totalRecebido)}
              </Text>
              <Text style={styles.walletFooterText}>
                {carteira.transferenciaAutomatica
                  ? "Repasse automático ativo"
                  : "Repasse manual"}
              </Text>
            </View>
          </Pressable>
        ) : null}

        <RevenueChart
          previsto={data.receitaPrevista}
          recebido={data.receitaRealizada}
        />

        {!colaborador ? (
          <Pressable onPress={() => router.push("/colaboradores?ambiente=gerador" as any)} style={styles.teamCard}>
            <View style={styles.teamIcon}>
              <Ionicons name="people-circle-outline" size={24} color={Colors.primary} />
            </View>
            <View style={styles.teamCopy}>
              <Text style={styles.teamTitle}>Gerencie sua equipe</Text>
              <Text style={styles.teamText}>Convide colaboradores, escolha as permissões operacionais e bloqueie acessos. Carteira, recebíveis e transferências permanecem exclusivos do titular.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
          </Pressable>
        ) : null}

        <View style={styles.overviewCard}>
          <View style={styles.overviewHeading}>
            <View style={styles.overviewIcon}>
              <Ionicons name="grid-outline" size={20} color={Colors.primary} />
            </View>
            <View style={styles.overviewCopy}>
              <Text accessibilityRole="header" style={styles.operationTitle}>Visão geral</Text>
              <Text style={styles.overviewCaption}>Indicadores da sua usina · {data.competencia}</Text>
            </View>
          </View>
          <View style={styles.grid}>
            <View style={styles.metric}>
              <Metric
                compact
                icon={
                  <Ionicons
                    name="sunny-outline"
                    size={20}
                    color={Colors.primary}
                  />
                }
                title="Geração no mês"
                value={formatarEnergia(data.energiaGerada)}
              />
            </View>
            <View style={styles.metric}>
              <Metric
                compact
                icon={
                  <Ionicons
                    name="people-outline"
                    size={20}
                    color={Colors.primary}
                  />
                }
                title="Clientes ativos"
                value={data.clientes}
              />
            </View>
            <View style={styles.metric}>
              <Metric
                compact
                icon={
                  <Ionicons
                    name="wallet-outline"
                    size={20}
                    color={Colors.primary}
                  />
                }
                title="Receita prevista"
                value={formatarMoeda(data.receitaPrevista)}
              />
            </View>
            <View style={styles.metric}>
              <Metric
                compact
                icon={
                  <Ionicons
                    name="battery-charging-outline"
                    size={20}
                    color={Colors.primary}
                  />
                }
                title="Energia disponível"
                value={formatarEnergia(data.energiaDisponivel)}
              />
            </View>
          </View>
        </View>

        <View style={styles.operationCard}>
          <View style={styles.operationHeading}>
            <View>
              <Text style={styles.operationEyebrow}>DESEMPENHO</Text>
              <Text style={styles.operationTitle}>Uso da energia</Text>
            </View>
            <View style={styles.status}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>Operação ativa</Text>
            </View>
          </View>
          <View style={styles.allocationRow}>
            <View>
              <Text style={styles.allocationValue}>
                {formatarPercentual(data.ocupacao)}
              </Text>
              <Text style={styles.allocationLabel}>energia alocada</Text>
            </View>
            <View style={styles.availableCopy}>
              <Text style={styles.availableValue}>
                {formatarEnergia(data.energiaDisponivel)}
              </Text>
              <Text style={styles.allocationLabel}>energia não distribuída</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progress,
                {
                  width: `${Math.min(Math.max(Number(data.ocupacao), 0), 100)}%`,
                },
              ]}
            />
          </View>
        </View>

      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal:11,paddingTop:4, backgroundColor:"#F7F9F7", paddingBottom: Spacing.xxl * 3 },
  errorContent: { flex: 1, justifyContent: "center", padding: Spacing.lg },
  teamCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#C9DED1",
    borderRadius: Radius.xl,
    backgroundColor: "#F4FAF6",
    ...Shadows.card,
  },
  teamIcon: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: Colors.primaryLight },
  teamCopy: { flex: 1, minWidth: 0 },
  teamTitle: { color: Colors.text, fontSize: Typography.caption, fontWeight: "900" },
  teamText: { marginTop: 3, color: Colors.subtitle, fontSize: 11, lineHeight: 16 },
  operationCard: {
    marginBottom: Spacing.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surface,
    ...Shadows.card,
  },
  operationHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  operationEyebrow: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  operationTitle: {
    marginTop: 3,
    color: Colors.text,
    fontSize: Typography.card,
    fontWeight: "900",
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 7,
    borderRadius: Radius.round,
    backgroundColor: Colors.primaryLight,
  },
  statusDot: {
    width: 7,
    height: 7,
    marginRight: 6,
    borderRadius: Radius.round,
    backgroundColor: Colors.primary,
  },
  statusText: {
    color: Colors.primary,
    fontSize: Typography.small,
    fontWeight: "800",
  },
  allocationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: Spacing.lg,
  },
  allocationValue: { color: Colors.text, fontSize: 28, fontWeight: "900" },
  availableCopy: { alignItems: "flex-end" },
  availableValue: {
    color: Colors.text,
    fontSize: Typography.body,
    fontWeight: "900",
  },
  allocationLabel: {
    marginTop: 2,
    color: Colors.subtitle,
    fontSize: Typography.small,
  },
  progressTrack: {
    height: 8,
    overflow: "hidden",
    marginTop: Spacing.md,
    borderRadius: Radius.round,
    backgroundColor: Colors.primaryLight,
  },
  progress: {
    height: "100%",
    borderRadius: Radius.round,
    backgroundColor: Colors.primary,
  },
  disabled: { opacity: 0.65 },
  generationSummary: {
    marginBottom: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: "#0A513E",
    ...Shadows.card,
  },
  generationSummaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  generationEyebrow: {
    color: "#A7F3D0",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1,
  },
  generationValue: {
    marginTop: 5,
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "900",
  },
  generationCaption: { marginTop: 3, color: "#CDEBDE", fontSize: 12 },
  generationAutoBadge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, marginTop: Spacing.sm, paddingHorizontal: Spacing.sm, paddingVertical: 5, borderRadius: Radius.round, backgroundColor: "rgba(255,255,255,.12)" },
  generationAutoText: { color: "#C8F3D4", fontSize: 11, fontWeight: "700" },
  generationActions: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.lg },
  generationAction: { flex: 1, minWidth: 0, minHeight: 96, alignItems: "flex-start", justifyContent: "center", padding: Spacing.sm, borderRadius: Radius.md },
  generationActionPrimary: { backgroundColor: "#E5F8ED" },
  generationActionSecondary: { borderWidth: 1, borderColor: "rgba(255,255,255,.45)", backgroundColor: "rgba(255,255,255,.10)" },
  generationActionTitle: { marginTop: 5, color: "#0A513E", fontSize: 12, fontWeight: "900" },
  generationActionTitleSecondary: { color: "#FFFFFF" },
  generationActionSubtitle: { marginTop: 2, color: "#305C4C", fontSize: 10 },
  generationActionSubtitleSecondary: { color: "#C8F3D4" },
  generationIcon: {
    width: 50,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.round,
    backgroundColor: "rgba(255,255,255,.12)",
  },
  generationFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,.16)",
  },
  generationFooterText: { color: "#C8F3D4", fontSize: 11, fontWeight: "700" },
  walletSummary: {
    marginBottom: Spacing.xl,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: "#063E31",
    ...Shadows.card,
  },
  walletSummaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  walletEyebrow: {
    color: "#86EFAC",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1,
  },
  walletBalance: {
    marginTop: 5,
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "900",
  },
  walletCaption: { marginTop: 3, color: "#CDEBDE", fontSize: 12 },
  walletIcon: {
    width: 50,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.round,
    backgroundColor: "rgba(255,255,255,.13)",
  },
  walletFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,.16)",
  },
  walletFooterText: { color: "#C8F3D4", fontSize: 11, fontWeight: "700" },
  overviewCard: {
    marginBottom: Spacing.xl,
    padding: Spacing.md,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    ...Shadows.card,
  },
  overviewHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
    marginBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  overviewIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  overviewCopy: { flex: 1, minWidth: 0 },
  overviewCaption: { marginTop: 4, color: Colors.subtitle, fontSize: 12, lineHeight: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  metric: { flexGrow: 1, flexBasis: "45%", minWidth: 120 },
});
