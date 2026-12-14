import { LinearGradient as BarGradient } from "expo-linear-gradient";
import HomeBalance from "../ui/HomeBalance";
import PlantWeatherCover from "../usinas/PlantWeatherCover";
import { IndicatorGradient } from "../ui/IndicatorGradient";
import { INVERTER_INTEGRATIONS_ENABLED } from "../../config/appVariant";
import { canViewServiceQuotas } from "../../utils/service-quota-access";
import { unidadesParaRecebimento } from "../../utils/unidadesRecebimento";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Alert, RefreshControl, Share, StyleSheet, Text, View } from "react-native";
import { Pressable } from "../assistant/AssistantNativeControls";

import { useAuth } from "../../contexts/AuthContext";
import { useDashboardGestor } from "../../hooks/useDashboardGestor";
import { importarFaturaGeradora } from "../../services/usinas.service";
import { contarClientesAtivos } from "../../services/clientes-ativos";
import { listarClientes, listarUnidadesGestor } from "../../services/clientes.service";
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
  Screen,
} from "../ui";
import QuickAccessCarousel from "../QuickAccessCarousel";
import { floatingHidden, loadFloatingPreference, setFloatingHidden, subscribeFloatingHidden } from "../../services/assistant-floating-preference";
import { isAssistantEnabled as isPreviewEnvironment } from "../../config/environment";
import TabDataPending from "../ui/TabDataPending";
import RevenueChart from "./RevenueChart";
import { useQuery } from "@tanstack/react-query";
import { DesempenhoUsinaCard } from "./DesempenhoUsinaCard";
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
  { icon: "flash-outline", label: "Nova unidade consumidora", rota: "/unidades/nova" },
  { icon: "document-attach-outline", label: "Faturar via PDF", rota: "/faturamento/manual" },
  { icon: "receipt-outline", label: "Faturas emitidas", rota: "/faturas" },
  { icon: "create-outline", label: "Faturamento manual", rota: "/faturamento/criar-manual" },
  { icon: "business-outline", label: "Nova usina", rota: "/usinas/nova" },
  { icon: "layers-outline", label: "Trocar usina", rota: "/selecionar-unidade" },
  { icon: "person-outline", label: "Meu perfil", rota: "/perfil" },
  { icon: "information-circle-outline", label: "Sobre e atualizações", rota: "/sobre" },
] as const;

export default function DashboardGestor() {
  const { usuario, usinaSelecionada, suspenderBloqueioTemporariamente } =
    useAuth();
  const { data, isLoading, error, refetch } = useDashboardGestor();
  const colaborador = String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_");
  const podeTrocarAmbiente = colaborador ? usuario?.permissoes?.ambientes_gerador === true : usuario?.perfil === "ADMIN";
  const canReadOverdue = Boolean(usinaSelecionada?.id) && (usuario?.papel_empresa === "COLABORADOR_COMERCIAL" ? usuario.permissoes?.gerador_faturas === true : usuario?.permissoes?.faturas !== false);
  const overdueQuery = useQuery({
    queryKey: ["home-faturas-vencidas", usuario?.id, usinaSelecionada?.id],
    enabled: canReadOverdue,
    queryFn: () => listarFaturas(undefined, undefined, usinaSelecionada!.id),
  });
  useFocusEffect(useCallback(() => { if (canReadOverdue) void overdueQuery.refetch(); }, [canReadOverdue, overdueQuery.refetch]));
  const canReadClients = Boolean(usinaSelecionada?.id) && (usuario?.papel_empresa === "COLABORADOR_COMERCIAL" ? usuario.permissoes?.gerador_clientes === true : usuario?.permissoes?.clientes !== false);
  const clientesQuery = useQuery({
    queryKey: ["home-clientes-ativos", usuario?.id, usinaSelecionada?.id],
    enabled: canReadClients,
    queryFn: async () => contarClientesAtivos(await listarClientes(usinaSelecionada!.id)),
  });
  useFocusEffect(useCallback(() => { if (canReadClients) void clientesQuery.refetch(); }, [canReadClients, clientesQuery.refetch]));
  const overdue = overdueInvoiceReply(canReadOverdue ? overdueQuery.data ?? [] : []).invoices;
  const overdueClients = new Set(overdue.map(fatura => (fatura as any).cliente_id).filter(Boolean)).size;
  const overdueTotal = overdue.reduce((total, fatura) => total + Number(fatura.valor_total_unificado ?? fatura.valor_total ?? 0), 0);
  const assistantHidden = useSyncExternalStore(subscribeFloatingHidden, floatingHidden);
  useEffect(() => { if (usuario?.id) void loadFloatingPreference(String(usuario.id)); }, [usuario?.id]);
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
        type: ["application/pdf", "image/jpeg", "image/png"],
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
      const unidades = unidadesParaRecebimento(await listarUnidadesGestor(usinaId), usinaId);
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
          <View style={styles.errorActions}>
            <Button title="Tentar novamente" onPress={() => void refetch()} />
            <Button title="Escolher ou cadastrar usina" onPress={() => router.replace("/selecionar-unidade")} />
          </View>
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
  const faturado = Number(data.desempenho?.faturadoMes ?? data.receitaPrevista);
  const recebido = Number(data.desempenho?.recebidoMes ?? data.receitaRealizada);
  const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  const ultimo = meses.findIndex(m=>m.toLowerCase()===historicoGeracao.at(-1)?.label.slice(0,3).toLowerCase());
  const renderShortcuts = (compact:boolean) => (
          <QuickAccessCarousel shortcuts={compact ? (colaborador ? [] : [
              {icon:"people-outline",label:"Clientes",onPress:()=>router.push("/(tabs)/clientes")},
              {icon:"document-text-outline",label:"Faturar",onPress:()=>router.push("/faturamento/manual" as any)},
              {icon:"share-social-outline",label:"Rateio",onPress:()=>router.push("/operacao/rateio" as any)},
              {icon:"wallet-outline",label:"Carteira",onPress:()=>void abrirCarteira()},
            ]) : undefined}
            addedItemIds={["envio-leituras", "falta-de-energia", "Trocar usina", ...(podeTrocarAmbiente ? ["trocar-ambiente"] : [])]}
            storageKey={`gestor-home-${usuario?.id ?? "anonimo"}`}
            pinnedIds={["simular-economia", "rateio-mensal", "envio-leituras", "compartilhar-app-gerador", ...(canViewServiceQuotas(usuario) ? ["cotas-servicos"] : []), ...(isPreviewEnvironment && assistantHidden ? ["mostrar-assistente"] : [])]}
            items={[
              {id:'simular-economia',icon:'calculator-outline' as const,label:'Calculadora de economia',onPress:()=>router.push('/simulacao-economia' as any)},
              ...(usinaSelecionada?.id && !colaborador ? [{ id: "falta-de-energia", icon: "flash-off-outline" as const, label: "Chamados de falta de energia", onPress: () => router.push("/operacao/falta-de-energia") }] : []),
              ...(usinaSelecionada?.id && (usuario?.papel_empresa==='COLABORADOR_COMERCIAL'?usuario?.permissoes?.gerador_operacao===true:usuario?.papel_empresa==='COLABORADOR_GERADOR'?usuario?.permissoes?.operacao===true:true) ? [{id:'rateio-mensal',icon:'git-merge-outline' as const,label:'Rateio',onPress:()=>router.push('/operacao/rateio' as any)}, {id:'envio-leituras',icon:'speedometer-outline' as const,label:'Envio de leituras',onPress:()=>router.push('/operacao/leituras' as any)}] : []),
              ...(isPreviewEnvironment && assistantHidden ? [{ id: "mostrar-assistente", icon: "chatbubble-ellipses-outline" as const, image: require("../../assets/images/assistant-chat-3d-v2.png"), label: "Mostrar Solar", onPress: () => void setFloatingHidden(String(usuario?.id ?? ""), false) }] : []),
              ...(canViewServiceQuotas(usuario) ? [{ id: "cotas-servicos", icon: "speedometer-outline" as const, label: "Cotas de serviços", onPress: () => router.push("/cotas-servicos") }] : []),
              ...(podeTrocarAmbiente ? [{ id: "trocar-ambiente", icon: "swap-horizontal-outline" as const, label: "Trocar ambiente", onPress: () => router.replace("/admin/escolher-area" as any) }] : []),
              ...atalhos.filter((atalho) => (usuario?.papel_empresa !== "COLABORADOR_COMERCIAL" || !({"Novo cliente":"clientes", "Unidades consumidoras":"unidades", "Nova unidade consumidora":"unidades", "Faturar via PDF":"faturas", "Faturas emitidas":"faturas", "Faturamento manual":"faturas", "Nova usina":"usinas"} as Record<string,string>)[atalho.label] || usuario.permissoes?.[`gerador_${({"Novo cliente":"clientes", "Unidades consumidoras":"unidades", "Nova unidade consumidora":"unidades", "Faturar via PDF":"faturas", "Faturas emitidas":"faturas", "Faturamento manual":"faturas", "Nova usina":"usinas"} as Record<string,string>)[atalho.label]}`] === true) && (!colaborador || !(usuario?.permissoes?.ambientes_gerador === true ? ["Colaboradores", "Financeiro"] : ["Colaboradores", "Novo cliente", "Nova usina", "Nova unidade consumidora", "Financeiro"]).includes(atalho.label))).map((atalho) => ({
                icon: atalho.icon,
                label: atalho.label,
                onPress: () => atalho.rota === "/selecionar-unidade" ? router.replace("/selecionar-unidade") : router.push(atalho.rota as any),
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
                ...(INVERTER_INTEGRATIONS_ENABLED && usinaSelecionada?.id ? [{ id: "inversores", icon: "hardware-chip-outline" as const, label: "Inversores", onPress: () => router.push({ pathname: "/usinas/inversores", params: { id: usinaSelecionada.id } }) }] : []),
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
  const mediaProducao = Number(data.usina?.geracao_media);
  const mediaValida = Number.isFinite(mediaProducao) && mediaProducao > 0;
  const teto = Math.max(5,Math.ceil(Math.max(0,...barras.map(x=>x.value),mediaValida?mediaProducao:0)/500)*500);
  const competenciaCartao = (() => {
    const texto = String(data.competencia ?? "").trim();
    const iso = /^(\d{4})-(\d{2})/.exec(texto);
    const br = /^(\d{1,2})\/(\d{4})$/.exec(texto);
    const ano = iso ? Number(iso[1]) : br ? Number(br[2]) : 0;
    const mes = iso ? Number(iso[2]) : br ? Number(br[1]) : 0;
    return ano && mes >= 1 && mes <= 12 ? meses[mes - 1].toLowerCase() + "/" + ano : texto;
  })();
  const ocupacao = Number(data.ocupacao);
  const energiaLivre = Number(data.energiaDisponivel);
  const capacidade = Number.isFinite(mediaProducao) && mediaProducao > 0
    && data.ocupacao != null && Number.isFinite(ocupacao)
    && data.energiaDisponivel != null && Number.isFinite(energiaLivre)
    ? { ocupacao: Math.max(0, Math.min(100, ocupacao)), livre: Math.max(0, Math.min(mediaProducao, energiaLivre)) }
    : null;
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
            <PlantWeatherCover compact usinaId={usinaSelecionada.id} source={require("../../assets/images/capa-usina.jpg")}>
              <Text onPress={()=>router.push("/selecionar-unidade")} numberOfLines={2} style={{color:"white", fontWeight:"800", fontSize:20}}>{usinaSelecionada.nome}</Text>
            </PlantWeatherCover>
          </View>
        ) : null}
        {!colaborador && Number.isFinite(faturado) && Number.isFinite(recebido) ? (
          <HomeBalance
            title={competenciaCartao ? `Receita faturada · ${competenciaCartao}` : "Receita faturada"}
            value={formatarMoeda(faturado)}
            progress={faturado > 0 ? recebido / faturado : 0}
            details={[
              {label:"Recebido", value:formatarMoeda(recebido)},
              {label:"A receber", value:formatarMoeda(Math.max(0, faturado - recebido))},
            ]}
          />
        ) : null}
        {renderShortcuts(true)}
        <View style={{borderWidth:1,borderColor:"#DDE7E1",borderRadius:16,overflow:"hidden",elevation:2,backgroundColor:"white",padding:10,marginBottom:13}}>
          <View style={{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap",marginBottom:10}}>
            <Text style={{fontWeight:"800",fontSize:16,color:"#002F24"}}>Geração mensal</Text>
            <Text style={{color:"#00653F",fontSize:15,fontWeight:"800"}}>ϟ {formatarEnergia(data.energiaGerada)}</Text>
          </View>
          {barras.length ? <View style={{height:108,marginTop:4,overflow:"hidden"}}>
            {[0,1,2,3,4,5].map(i=><View key={i} style={{position:"absolute",top:i*16,left:0,right:0,flexDirection:"row",alignItems:"center"}}>
              <Text style={{width:40,fontSize:9,color:"#35534A"}}>{(teto*(5-i)/5).toLocaleString("pt-BR")}</Text>
              <View style={{flex:1,height:0.6,backgroundColor:"#DDE5E1"}}/>
            </View>)}
            {mediaValida ? <View pointerEvents="none" accessible accessibilityLabel={"Média mensal "+formatarEnergia(mediaProducao)} style={{position:"absolute",left:40,right:0,top:86-80*mediaProducao/teto,borderTopWidth:1.5,borderStyle:"dashed",borderColor:"#C77D00"}}/> : null}
            <View style={{flexDirection:"row",gap:8,alignItems:"flex-end",height:102,marginLeft:40,paddingHorizontal:10}}>
            {barras.map((it,i)=><View key={i} accessible accessibilityLabel={it.label+" "+(it.value<0?"sem leitura":formatarEnergia(it.value))} style={{flex:1,alignItems:"center",gap:4}}>
              {it.value<0 ? <Text accessibilityLabel="Sem leitura" style={{color:"#70877E"}}>—</Text> : <BarGradient colors={i===barras.length-1?["#128D50","#28AA73"]:["#A7E7B2","#59C98B"]} style={{width:"98%",borderTopLeftRadius:5,borderTopRightRadius:5,height:Math.max(1,80*it.value/teto)}}/>}
              <Text numberOfLines={1} style={{fontSize:10,height:13}}>{it.label.slice(0,3)}</Text>
            </View>)}
            </View>
          </View>:<Text>Sem histórico de geração</Text>}
          {barras.length && mediaValida ? <Text style={{marginTop:6,fontSize:12,color:"#8A5A00",fontWeight:"700"}}>- - -  Média mensal da usina: {formatarEnergia(mediaProducao)}</Text> : null}
        </View>
        {overdue.length > 0 ? <Pressable accessibilityRole="button" accessibilityLabel="Conferir faturas vencidas desta usina" onPress={() => router.push({ pathname: "/(tabs)/faturas", params: { solarFiltro: "vencidas" } })} style={{ marginBottom: Spacing.lg, padding: 16, borderRadius: 16, backgroundColor: "#FFF1F2", borderWidth: 1, borderColor: "#FDA4AF", gap: 6 }}>
          <Text style={{ color: "#9F1239", fontSize: 17, fontWeight: "700" }}>{overdue.length} {overdue.length === 1 ? "fatura vencida" : "faturas vencidas"} · {overdueClients} {overdueClients === 1 ? "cliente" : "clientes"}</Text>
          <Text style={{ color: "#881337" }}>Valor das faturas: {formatarMoeda(overdueTotal)}</Text>
          <Text style={{ color: "#881337" }}>Toque para conferir os pagamentos registrados e as cobranças desta usina.</Text>
        </Pressable> : overdueQuery.isError ? <Text accessibilityRole="alert" style={{ color: "#9F1239" }}>Não foi possível conferir as faturas vencidas. Atualize a página para tentar novamente.</Text> : null}
        <View style={styles.overviewCard}>
          <IndicatorGradient radius={Radius.xl} />
          <View style={styles.overviewHeading}>
            <Text accessibilityRole="header" style={styles.overviewTitle}>Visão geral</Text>
            {data.competencia ? <Text style={styles.overviewPeriod}>{data.competencia}</Text> : null}
          </View>
          <View style={styles.overviewGrid}>
            {([
              ["sunny-outline", "Geração no mês", formatarEnergia(data.energiaGerada)],
              ["people-outline", clientesQuery.data === undefined ? "Clientes cadastrados" : "Clientes ativos", clientesQuery.data ?? data.clientes],

            ] as const).map(([icon, label, value]) => (
              <View key={label} style={styles.overviewMetric}>
                <Ionicons name={icon} size={20} color="#9BE8B2" />
                <View style={styles.overviewMetricCopy}>
                  <Text style={styles.overviewLabel}>{label}</Text>
                  <Text style={styles.overviewValue}>{value}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>


        <View style={styles.generationSummary}><IndicatorGradient radius={Radius.xl} />
          <View style={styles.generationSummaryTop}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={styles.generationTitle}>Ocupação da usina</Text>
              <Text style={styles.generationCaption}>Quanto da produção já está distribuído entre as UCs</Text>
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
            {capacidade ? <>
              <Text style={styles.generationFooterText}>Base: produção média mensal de {formatarEnergia(mediaProducao)}</Text>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel="Ocupação da usina"
                accessibilityValue={{ min: 0, max: 100, now: Math.round(capacidade.ocupacao) }}
                style={styles.generationProgress}
              >
                <View style={[styles.generationProgressFill, { width: `${capacidade.ocupacao}%` }]} />
              </View>
              <View style={styles.generationLegend}>
                <View style={styles.generationLegendItem}>
                  <Text style={styles.generationFooterText}>{formatarPercentual(capacidade.ocupacao)} ocupada</Text>
                  <Text style={styles.generationOccupancyTitle}>{formatarEnergia(mediaProducao - capacidade.livre)}</Text>
                </View>
                <View style={[styles.generationLegendItem, styles.generationLegendRight]}>
                  <Text style={styles.generationFooterText}>{formatarPercentual(100 - capacidade.ocupacao)} livre</Text>
                  <Text style={styles.generationOccupancyTitle}>{formatarEnergia(capacidade.livre)}</Text>
                </View>
              </View>
            </> : <Text style={styles.generationFooterText}>Produção média indisponível para calcular a ocupação.</Text>}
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



        <RevenueChart
          previsto={data.receitaPrevista}
          recebido={data.receitaRealizada}
          competencia={data.competencia}
          desempenho={!colaborador ? data.desempenho : undefined}
          saldoDisponivel={carteira?.saldoDisponivel}
          onAbrirFinanceiro={carteira ? () => void abrirCarteira() : undefined}
        />

        {/* O gerador quer o payback logo no Início (pedido de 12/12/2026). */}
        {!colaborador && data?.desempenho && <DesempenhoUsinaCard dados={data.desempenho} usinaId={usinaSelecionada?.id} />}

      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal:11,paddingTop:4, backgroundColor:"#F7F9F7", paddingBottom: Spacing.xxl * 3 },
  errorContent: { flex: 1, justifyContent: "center", padding: Spacing.lg },
  errorActions: { gap: Spacing.md, marginTop: Spacing.md },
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
  generationTitle: { color: "#FFFFFF", fontSize: Typography.card, fontWeight: "900" },
  generationCaption: { marginTop: 3, color: "#CDEBDE", fontSize: 12 },
  generationAutoBadge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, marginTop: Spacing.sm, paddingHorizontal: Spacing.sm, paddingVertical: 5, borderRadius: Radius.round, backgroundColor: "rgba(255,255,255,.12)" },
  generationAutoText: { color: "#C8F3D4", fontSize: 12, fontWeight: "700" },
  generationActions: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.lg },
  generationAction: { flex: 1, minWidth: 0, minHeight: 96, alignItems: "flex-start", justifyContent: "center", padding: Spacing.sm, borderRadius: Radius.md },
  generationActionPrimary: { backgroundColor: "#E5F8ED" },
  generationActionSecondary: { borderWidth: 1, borderColor: "rgba(255,255,255,.45)", backgroundColor: "rgba(255,255,255,.10)" },
  generationActionTitle: { marginTop: 5, color: "#0A513E", fontSize: 12, fontWeight: "900" },
  generationActionTitleSecondary: { color: "#FFFFFF" },
  generationActionSubtitle: { marginTop: 2, color: "#305C4C", fontSize: 12 },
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
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,.16)",
  },
  generationOccupancyTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  generationProgress: { height: 9, borderRadius: Radius.round, backgroundColor: "rgba(255,255,255,.24)", overflow: "hidden" },
  generationProgressFill: { height: "100%", borderRadius: Radius.round, backgroundColor: "#D1FF83" },
  generationLegend: { flexDirection: "row", justifyContent: "space-between", gap: Spacing.sm },
  generationLegendItem: { flex: 1, gap: 4 },
  generationLegendRight: { alignItems: "flex-end" },
  generationFooterText: { color: "#C8F3D4", fontSize: 12, fontWeight: "700" },
  overviewCard: {
    marginBottom: Spacing.lg,
    padding: Spacing.md,
    borderRadius: Radius.xl,
    backgroundColor: Colors.primary,
    ...Shadows.card,
  },
  overviewHeading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  overviewTitle: { color: "#FFF", fontSize: 24, fontWeight: "800" },
  overviewPeriod: {
    color: "#D8F5E2",
    backgroundColor: "#FFFFFF26",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.round,
    fontSize: 12,
    fontWeight: "700",
  },
  overviewGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  overviewMetric: {
    flexBasis: "46%",
    flexGrow: 1,
    minWidth: 118,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: "#FFFFFF33",
    borderRadius: Radius.md,
    backgroundColor: "#FFFFFF19",
  },
  overviewMetricCopy: { gap: 3 },
  overviewLabel: { color: "#E1F5E9", fontSize: 12, lineHeight: 16 },
  overviewValue: { color: "#FFF", fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
