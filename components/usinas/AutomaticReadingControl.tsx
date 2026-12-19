import { readingAutomationKey, sessionUserId } from "../../storage/session-identity";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { naoEnviadaNoPrazo } from "../../utils/prazo-leitura";
import { Alert, AppState, Linking, Platform, ScrollView, useWindowDimensions, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import * as IntentLauncher from "expo-intent-launcher";
import * as Application from "expo-application";
import { startReadingActivity } from "../../services/reading-activity";
import { Ionicons } from "@expo/vector-icons";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";
import { IndicatorGradient } from "../ui/IndicatorGradient";
import { Button, Card } from "../../components/ui";
import { useAuth } from "../../contexts/AuthContext";
import { listarAutoleituras, listarFaturasAnexadasCliente, listarUnidadesGestor } from "../../services/clientes.service";
import { listarFaturas } from "../../services/faturas.service";
import { janelaLeitura, proximaLeituraDaUnidade } from "../../utils/janela-leitura";
import { summarizeReadingAutomation } from "../../services/reading-automation-summary";
import api from "../../config/api";
import { isPreviewEnvironment } from "../../config/environment";
import { CHAVE_ESTADO_AUTOLEITURA, obterSessao } from "../../storage/session";
import { Colors, Radius, Spacing } from "../../theme";

// Mês de referência (pedido de 18/12): "dezembro de 2026" a partir de uma data ISO ou de hoje.
function mesReferencia(iso?: string) { const d = iso ? new Date(`${iso.slice(0, 10)}T12:00:00`) : new Date(); return Number.isNaN(d.getTime()) ? "" : `${MESES[d.getMonth()]} de ${d.getFullYear()}`; }
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
type LeituraRecebida = { id: string; unidade_id: string; leitura_kwh: number; data_programada: string; unidades_consumidoras: { numero: string } };

export default function AutomaticReadingControl({ usinaId }: { usinaId: string }) {
  const { user } = useAuth();
  const {height:screenHeight,fontScale} = useWindowDimensions();
  const protocolRowHeight = Math.ceil(180 * fontScale);
  const nativeAvailable = Platform.OS === "android" && Constants.expoConfig?.extra?.nativeCemigAutoleitura === true;
  const unidades = useQuery({ queryKey: ["reading-automation-units", user?.id, user?.empresa_id, usinaId], enabled: nativeAvailable && Boolean(user?.id && usinaId), queryFn: async () => { const data = await listarUnidadesGestor(usinaId); if (!Array.isArray(data)) throw new Error("Lista de UCs indisponível."); return data; } });
  useFocusEffect(useCallback(() => { if (nativeAvailable) void unidades.refetch(); }, [usinaId, nativeAvailable]));
  const [escolhendo, setEscolhendo] = useState(false);
  const [protocolosVisiveis, setProtocolosVisiveis] = useState(false);
  const [pendenciasVisiveis, setPendenciasVisiveis] = useState(false);
  const filaAutorizada = useQuery({
    queryKey: ["leituras-para-autorizar", user?.id, user?.empresa_id, usinaId],
    enabled: nativeAvailable && !!user?.id && !!usinaId,
    queryFn: async () => (await api.get<{ itens: LeituraRecebida[] }>(`/clientes/autoleitura/fila/${encodeURIComponent(usinaId)}`)).data.itens,
  });
  const [enviando, setEnviando] = useState(false);
  const historico = useQuery({
    queryKey: ["leituras-protocoladas", user?.id, user?.empresa_id, usinaId],
    enabled: nativeAvailable && !!unidades.data && !!user?.id,
    queryFn: async () => {
      const registros: (Awaited<ReturnType<typeof listarAutoleituras>>[number] & { ucId: string; numero: string; cliente: string; apelido: string })[] = [];
      const semRegistro: { id: string; numero: string; cliente: string; apelido: string; fim: string }[] = [];
      let consultaIncompleta = false;
      const consultarUc = async (uc: (typeof resumo.itens)[number]) => {
        const leituras = await listarAutoleituras(uc.id);
        // Keeps protocol receipts plus readings that missed the Cemig deadline (for the warning metric).
        registros.push(...leituras.filter(item => (item.estado === "ENVIADA" && /^\d{6,30}$/.test(item.protocolo_cemig ?? "")) || naoEnviadaNoPrazo(item)).map(item => ({ ...item, ucId: uc.id, numero: uc.numero, cliente: uc.cliente, apelido: uc.apelido })));
        if (!uc.habilitada) return;
        try {
          const faturas = await listarFaturas(undefined, uc.numero, usinaId);
          const dataFaturada = proximaLeituraDaUnidade(faturas, uc.id, uc.numero);
          const anexos = !dataFaturada && uc.clienteId ? await listarFaturasAnexadasCliente(uc.clienteId) : undefined;
          const janela = janelaLeitura(dataFaturada ?? proximaLeituraDaUnidade(undefined, uc.id, uc.numero, anexos));
          if (janela.permitida && janela.fim && !leituras.some(item => item.data_programada === janela.programada)) {
            semRegistro.push({ id: uc.id, numero: uc.numero, cliente: uc.cliente, apelido: uc.apelido, fim: janela.fim });
          }
        } catch {
          consultaIncompleta = true;
        }
      };
      // Uma UC por vez deixava a tela lenta em usinas com muitas unidades.
      for (let inicio = 0; inicio < resumo.itens.length; inicio += 5) {
        await Promise.all(resumo.itens.slice(inicio, inicio + 5).map(consultarUc));
      }
      return { registros: registros.sort((a, b) => b.data_programada.localeCompare(a.data_programada)), semRegistro, consultaIncompleta };
    },
  });
  const atualizarResultados = useCallback(() => {
    if (!nativeAvailable || !user?.id || !usinaId) return;
    void filaAutorizada.refetch();
    if (unidades.data) void historico.refetch();
  }, [nativeAvailable, user?.id, usinaId, unidades.data, filaAutorizada.refetch, historico.refetch]);
  useFocusEffect(useCallback(() => { atualizarResultados(); }, [atualizarResultados]));
  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") atualizarResultados();
    });
    return () => subscription.remove();
  }, [atualizarResultados]);
  const [configurando, setConfigurando] = useState(false);
  const [estadoEnvio, setEstadoEnvio] = useState<{ owner: string; id: string; ativo: boolean }>();
  const estadoRevision = useRef(0);
  useFocusEffect(useCallback(() => {
    let ativa = true;
    const revision = estadoRevision.current;
    void Promise.all([obterSessao(), AsyncStorage.getItem(CHAVE_ESTADO_AUTOLEITURA)]).then(([sessao, salvo]) => {
      if (!ativa || sessionUserId(sessao) !== user?.id || !salvo) return;
      const valor = JSON.parse(salvo)?.[readingAutomationKey(sessao, usinaId)];
      if (typeof valor === "boolean" && revision === estadoRevision.current) setEstadoEnvio({ owner: sessionUserId(sessao)!, id: usinaId, ativo: valor });
    }).catch(() => undefined);
    return () => { ativa = false; };
  }, [usinaId, user?.id]));
  const envioAtivo = estadoEnvio?.owner === user?.id && estadoEnvio?.id === usinaId ? estadoEnvio.ativo : undefined;
  const resumo = summarizeReadingAutomation(unidades.data, usinaId, envioAtivo);
  // Mesmo fluxo do rateio: sempre pergunta se deseja acompanhar no navegador nativo ou seguir em segundo plano.
  const podeAcompanhar = Number(Application.nativeBuildVersion ?? 0) >= (isPreviewEnvironment ? 15 : 29);
  function escolherEnvio(leitura: LeituraRecebida, numero: string) {
    Alert.alert("Deseja acompanhar?", `UC ${numero} · ${leitura.leitura_kwh} kWh\nO envio continua em segundo plano se você sair.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Em segundo plano", onPress: () => void enviarLeitura(leitura) },
      { text: "Acompanhar", onPress: () => {
        if (!podeAcompanhar) {
          Alert.alert("Atualização necessária", "Instale a versão atualizada do Gerador para acompanhar a leitura no navegador integrado.");
          return;
        }
        void enviarLeitura(leitura, true);
      } },
    ], { cancelable: true });
  }
  async function enviarLeitura(leitura: LeituraRecebida, acompanhar = false) {
    if (enviando) return;
    setEnviando(true);
    try {
      const sessao = await obterSessao();
      if (!sessao?.token || sessionUserId(sessao) !== user?.id) throw new Error("Confira a sessão.");
      const fila = await api.get<{ itens: LeituraRecebida[] }>(`/clientes/autoleitura/fila/${encodeURIComponent(usinaId)}`);
      if (!fila.data.itens.some(item => item.id === leitura.id && item.unidade_id === leitura.unidade_id)) {
        throw new Error("Esta leitura não está mais disponível para envio.");
      }
      const base = String(fila.config.baseURL ?? "").replace(/\/$/, "");
      const resultado = await startReadingActivity({
        packageName: isPreviewEnvironment ? "com.andradese.energy.gerador.preview" : "com.andradese.energy.gerador",
        className: "br.com.andradeenergy.cemig.CemigBrowserActivity",
        extra: {
          autoleituraAutomationEnabled: true,
          autoleituraId: leitura.id,
          cemigReadingWatch: acompanhar,
          rateioUsina: usinaId,
          rateioApi: base,
          rateioToken: sessao.token,
        },
      });
      if (resultado.resultCode !== IntentLauncher.ResultCode.Success) throw new Error("O Android não confirmou o agendamento.");
      setEscolhendo(false);
      if (!(resultado.extra as { readingOutcome?: string } | undefined)?.readingOutcome) {
        Alert.alert("Envio autorizado", "Se a Cemig pedir verificação, toque no aviso para continuar na mesma sessão. Confira o resultado no histórico.");
      }
    } catch (error: any) {
      Alert.alert("Não foi possível autorizar o envio", error?.response?.data?.message ?? error?.message);
    } finally {
      setEnviando(false);
      atualizarResultados();
    }
  }

  async function configurarEnvioAutomatico(ativar: boolean) {
    if (configurando) return;
    setConfigurando(true);
    try {
      const sessao = await obterSessao();
      const unidade = { usina_id: usinaId };
      const chave = readingAutomationKey(sessao, usinaId);
      if (sessionUserId(sessao) !== user?.id) throw new Error("A sessão mudou. Abra esta tela novamente.");
      if (!sessao?.token || !unidade?.usina_id) throw new Error("Confirme a sessão e a usina selecionada.");
      const fila = ativar ? await api.get(`/clientes/autoleitura/fila/${encodeURIComponent(unidade.usina_id)}`) : null;
      const result = await startReadingActivity({
        packageName: isPreviewEnvironment ? "com.andradese.energy.gerador.preview" : "com.andradese.energy.gerador",
        className: "br.com.andradeenergy.cemig.CemigBrowserActivity",
        extra: {
          autoleituraAutomationEnabled: ativar,
          rateioApi: String(fila?.config.baseURL ?? "").replace(/\/$/, ""),
          rateioToken: sessao.token,
          rateioUsina: unidade.usina_id,
        },
      });
      if (result.resultCode !== IntentLauncher.ResultCode.Success) throw new Error("O Android não aceitou a configuração.");
      estadoRevision.current += 1;
      setEstadoEnvio({ owner: sessionUserId(sessao)!, id: usinaId, ativo: ativar });
      try {
        const salvo = await AsyncStorage.getItem(CHAVE_ESTADO_AUTOLEITURA);
        const estados = salvo ? JSON.parse(salvo) : {};
        await AsyncStorage.setItem(CHAVE_ESTADO_AUTOLEITURA, JSON.stringify({ ...estados, [chave]: ativar }));
      } catch {
        throw new Error("O Android aplicou a configuração, mas não foi possível salvar o estado para a próxima abertura. Tente novamente.");
      }
      if (ativar) {
        Alert.alert(
          "Envio automático geral ativado",
          isPreviewEnvironment
            ? "Ativado para todas as UCs rurais habilitadas desta usina, neste aparelho. No Preview, as leituras elegíveis são preparadas para conferência. UCs desativadas individualmente continuam de fora."
            : "Ativado para todas as UCs rurais habilitadas desta usina, neste aparelho. O app verificará a fila em segundo plano e enviará as leituras elegíveis à Cemig. UCs desativadas individualmente continuam de fora. O protocolo só aparece após a confirmação do envio.",
        );
      } else {
        Alert.alert("Envio automático geral desativado", "O envio automático fica pausado para todas as UCs rurais desta usina neste aparelho. As configurações individuais das UCs e o histórico permanecem salvos.");
      }
    } catch (e: any) {
      Alert.alert("Configuração indisponível", e?.response?.data?.message ?? e.message);
    } finally {
      setConfigurando(false);
    }
  }

  if (!nativeAvailable) return <Card><Text style={styles.title}>Leituras automáticas</Text><Text style={styles.explanation}>O envio em segundo plano está disponível no Gerador Android atualizado.</Text></Card>;
  const registros = historico.data?.registros;
  const semRegistro = historico.data?.semRegistro;
  const naoEnviadas = registros?.filter(item => naoEnviadaNoPrazo(item)) ?? [];
  return <>
    <Card style={styles.summary}>
      <IndicatorGradient radius={Radius.xl} />
      <View style={styles.summaryHeading}>
        <View style={styles.summaryIcon}><Ionicons name="speedometer-outline" size={23} color="#FFFFFF" /></View>
        <View style={styles.unitIdentity}><Text style={styles.summaryTitle}>Leituras da usina</Text><Text style={styles.summaryCaption}>Acompanhe o que está pronto para envio à Cemig.</Text><Text style={styles.summaryStatusText}>Mês de referência: {mesReferencia()}</Text></View>
      </View>
      <View style={styles.summaryMetrics}>
        <View style={styles.summaryMetric}><Text style={styles.summaryValue}>{filaAutorizada.isError ? "—" : (filaAutorizada.data ? new Set(filaAutorizada.data.map(item => item.unidade_id)).size : "…")}</Text><Text style={styles.summaryCaption}>Faltam enviar</Text></View>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: pendenciasVisiveis }} style={styles.summaryMetric} onPress={() => {
          setPendenciasVisiveis(!pendenciasVisiveis);
          if (!pendenciasVisiveis) void historico.refetch();
        }}>
          <Text style={styles.summaryValue}>{historico.isError || historico.data?.consultaIncompleta ? "—" : semRegistro?.length ?? "…"}</Text>
          <Text style={styles.summaryCaption}>UCs sem leitura registrada</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.summaryCaption}>{`${historico.isError ? "—" : registros ? new Set(registros.filter(item => item.estado === "ENVIADA").map(item => item.ucId)).size : "…"} com envio registrado · ${unidades.isError ? "—" : unidades.data ? resumo.ativadas : "…"} habilitadas · ${unidades.isError ? "—" : unidades.data ? resumo.desativadas : "…"} desabilitadas`}</Text>
      {pendenciasVisiveis ? <View accessibilityLiveRegion="polite">
        {historico.isFetching ? <Text style={styles.summaryCaption}>Consultando leituras…</Text> : null}
        {historico.isError || historico.data?.consultaIncompleta ? <Text style={styles.summaryCaption}>A consulta das UCs está incompleta.</Text> : null}
        {semRegistro?.map(uc => <View key={uc.id} style={styles.pendingUnit}>
          <Text style={styles.summaryStatusText}>{uc.cliente} · {uc.apelido ? `${uc.apelido} · ` : ""}UC {uc.numero}</Text>
          <Text style={styles.summaryCaption}>Aguardando leitura do cliente até {uc.fim.split("-").reverse().join("/")}</Text>
        </View>)}
        {semRegistro?.length === 0 && !historico.isFetching && !historico.isError && !historico.data?.consultaIncompleta ? <Text style={styles.summaryCaption}>Nenhuma UC no prazo aguardando leitura.</Text> : null}
      </View> : null}
      {naoEnviadas.length ? <View style={styles.summaryStatus}>
        <Ionicons name="time-outline" size={15} color="#E2F5EC" />
        <Text style={styles.summaryCaption}>{naoEnviadas.length} {naoEnviadas.length === 1 ? "leitura não enviada no prazo" : "leituras não enviadas no prazo"}</Text>
      </View> : null}
      <Button variant="secondary" title={protocolosVisiveis ? "Ocultar protocolos" : "Histórico de protocolos"} onPress={() => {
        setProtocolosVisiveis(!protocolosVisiveis);
        if (!protocolosVisiveis) void historico.refetch();
      }} />
      {protocolosVisiveis ? <View accessibilityLiveRegion="polite">
        {historico.isFetching ? <Text style={styles.summaryCaption}>Consultando protocolos…</Text>
          : historico.isError ? <Text style={styles.summaryCaption}>Não foi possível consultar os protocolos.</Text>
          : registros?.some(item => item.protocolo_cemig) ? <ScrollView nestedScrollEnabled showsVerticalScrollIndicator persistentScrollbar style={{maxHeight:Math.min(protocolRowHeight*5,screenHeight*0.6)}} contentContainerStyle={{gap:8}}>{registros.filter(item => item.protocolo_cemig).map(item => <View key={item.id} style={[styles.protocolRow,{height:protocolRowHeight}]}>
            <Text numberOfLines={2} style={styles.summaryStatusText}>{item.cliente}</Text>
            {item.apelido ? <Text numberOfLines={1} style={styles.summaryCaption}>{item.apelido}</Text> : null}
            <Text style={styles.summaryStatusText}>UC {item.numero} · Protocolo {item.protocolo_cemig}</Text>
            {item.estimativa_cemig != null ? <Text style={styles.summaryCaption}>Valor estimado da fatura Cemig: {Number(item.estimativa_cemig).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</Text> : null}
          </View>)}</ScrollView> : <Text style={styles.summaryCaption}>Nenhum protocolo registrado.</Text>}
      </View> : null}
      <View style={styles.summaryStatus}>
        <Ionicons name={envioAtivo ? "checkmark-circle-outline" : "time-outline"} size={19} color="#FFFFFF" />
        <Text style={styles.summaryStatusText}>{envioAtivo === undefined ? "Envio automático a confirmar" : envioAtivo ? "Envio automático ativado" : "Envio automático desativado"}</Text>
      </View>
    </Card>
    <Card>
          <View style={styles.automationHeader}>
            <Ionicons name="sync-outline" size={24} color={Colors.primary} />
            <Text style={styles.title}>Envio de leituras</Text>
          </View>
          <Text style={styles.scope}>Todas as UCs rurais habilitadas desta usina · neste aparelho</Text>
          <View style={styles.actionArea}>
            <Button variant="secondary" title={configurando ? "Salvando…" : envioAtivo === true ? "Desativar envio automático" : "Ativar envio automático"} disabled={configurando} onPress={() => { if (envioAtivo === true) { void configurarEnvioAutomatico(false); return; } Alert.alert("Ativar envio automático?", "As leituras elegíveis serão enviadas em segundo plano. Se a Cemig pedir verificação, você receberá um aviso para confirmar e entrar no portal. O app retomará o envio na mesma sessão.", [{ text: "Cancelar", style: "cancel" }, { text: "Ativar", onPress: () => void configurarEnvioAutomatico(true) }]); }} />
          </View>
          <View style={styles.actions}>
            <Button title="Autorizar e enviar" disabled={enviando} onPress={() => { setEscolhendo(!escolhendo); void filaAutorizada.refetch(); }} />
            {escolhendo ? <>
              <Text style={styles.status}>Qual leitura deseja enviar?</Text>
              {filaAutorizada.isFetching ? <Text style={styles.explanation}>Consultando leituras recebidas…</Text>
                : filaAutorizada.isError ? <><Text style={styles.explanation}>Não foi possível consultar as leituras recebidas.</Text><Button title="Tentar novamente" onPress={() => void filaAutorizada.refetch()} /></>
                : filaAutorizada.data?.length ? filaAutorizada.data.map(leitura => {
                  const numero = leitura.unidades_consumidoras.numero;
                  const apelido = resumo.itens.find(item => item.id === leitura.unidade_id)?.apelido;
                  return <TouchableOpacity key={leitura.id} accessibilityRole="button" style={styles.unitRow} disabled={enviando} onPress={() => escolherEnvio(leitura, numero)}><View style={styles.unitIdentity}><Text style={styles.unitName}>{apelido ? `${apelido} · ` : ""}UC {numero}</Text><Text style={styles.explanation}>{mesReferencia(leitura.data_programada)} · {leitura.leitura_kwh} kWh · prazo {leitura.data_programada.split("-").reverse().join("/")}</Text></View><Ionicons name="chevron-forward" size={20} color={Colors.primaryDark} /></TouchableOpacity>;
                }) : <Text style={styles.explanation}>Nenhuma leitura disponível para envio.</Text>}
            </> : null}
            <Button variant="secondary" title="Envio manual" onPress={() => Alert.alert("Envio manual", "Abra a Cemig para selecionar a UC e informar a leitura.", [
              { text: "Cancelar", style: "cancel" },
              { text: "Abrir Cemig", onPress: () => { void Linking.openURL("https://atende.cemig.com.br/Login").catch(() => Alert.alert("Não foi possível abrir a Cemig")); } },
            ])} />
          </View>
        </Card></>;
}
const styles = StyleSheet.create({
  protocolRow: {backgroundColor:"rgba(255,255,255,0.13)",borderRadius:12,padding:12,gap:6},
  summary: { borderRadius: Radius.xl, overflow: "hidden", gap: Spacing.md },
  summaryHeading: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  summaryIcon: { backgroundColor: "rgba(255,255,255,0.16)", borderRadius: 14, padding: 10 },
  summaryTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  summaryCaption: { color: "#E2F5EC", fontSize: 13, lineHeight: 19 },
  summaryMetrics: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  summaryMetric: { flex: 1, minWidth: 110, backgroundColor: "rgba(255,255,255,0.13)", borderRadius: 12, padding: Spacing.sm },
  summaryValue: { color: "#FFFFFF", fontSize: 25, fontWeight: "800" },
  pendingUnit: { paddingVertical: Spacing.xs },
  summaryStatus: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  summaryStatusText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  actionArea: { marginTop: 24, marginBottom: 24 }, unitRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.primaryLight }, unitIdentity: { flex: 1 }, unitName: { color: Colors.primaryDark, fontWeight: "700" }, title: { flexShrink: 1, fontSize: 18, fontWeight: "700", color: Colors.primary }, actions: { gap: Spacing.md }, automationHeader: { flexDirection: "row", alignItems: "center", gap: Spacing.sm }, scope: { color: Colors.subtitle, fontSize: 13, marginTop: Spacing.sm }, status: { color: Colors.primaryDark, fontWeight: "700", marginTop: Spacing.md }, explanation: { color: Colors.subtitle, fontSize: 13, lineHeight: 20, marginTop: Spacing.sm } });

