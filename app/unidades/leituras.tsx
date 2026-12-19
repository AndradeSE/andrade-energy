import { mesReferencia } from "../../utils/mes-referencia";
import UnitReadingSwitch from "../../components/usinas/UnitReadingSwitch";
import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Alert, Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { AppHeader, Button, Card, Loading, Screen } from "../../components/ui";
import * as Application from "expo-application";
import * as IntentLauncher from "expo-intent-launcher";
import { startReadingActivity } from "../../services/reading-activity";
import api from "../../config/api";
import { isPreviewEnvironment } from "../../config/environment";
import { obterSessao } from "../../storage/session";
import { buscarUnidade, listarAutoleituras } from "../../services/clientes.service";
import { Colors, Spacing } from "../../theme";
import { estadoExibido, naoEnviadaNoPrazo } from "../../utils/prazo-leitura";

type Leitura = Awaited<ReturnType<typeof listarAutoleituras>>[number];
const estados: Record<string, string> = { RECEBIDA: "Aguardando envio", EM_ENVIO: "Envio em andamento", ENVIADA: "Protocolada na Cemig", RECUSADA: "Recusada pela Cemig", EM_REVISAO: "Aguardando conferência", NAO_ENVIADA: "Não enviada · prazo da Cemig encerrado" };
export default function LeiturasDaUc() {
  const { id, numero, leituraId } = useLocalSearchParams<{ id: string; numero: string; leituraId?: string }>();
  const [leituras, setLeituras] = useState<Leitura[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [autorizando, setAutorizando] = useState(false);
  async function carregar() {
    setCarregando(true); setErro(false);
    try { setLeituras(await listarAutoleituras(id)); }
    catch { setErro(true); }
    finally { setCarregando(false); }
  }
  useEffect(() => { void carregar(); }, [id]);
  // A reading past its deadline can no longer be sent: never offer it as pending.
  const pendente = leituras.find(item => item.estado === "RECEBIDA" && !naoEnviadaNoPrazo(item) && (!leituraId || item.id === leituraId));
  const foraDoPrazo = leituras.filter(item => naoEnviadaNoPrazo(item));
  const envioAvulsoDisponivel = Platform.OS === "android" && Number(Application.nativeBuildVersion ?? 0) >= (isPreviewEnvironment ? 8 : 18);
  const podeAcompanhar = Number(Application.nativeBuildVersion ?? 0) >= (isPreviewEnvironment ? 15 : 29);
  async function autorizarEnvio(leitura: Leitura, acompanhar = false) {
    setAutorizando(true);
    try {
      const [sessao, unidade] = await Promise.all([obterSessao(), buscarUnidade(id)]);
      if (!sessao?.token || !unidade?.usina_id) throw new Error("Confira a sessão e a usina desta UC.");
      const fila = await api.get(`/clientes/autoleitura/fila/${encodeURIComponent(unidade.usina_id)}`);
      if (!fila.data?.itens?.some((item: { id: string; unidade_id: string }) => item.id === leitura.id && item.unidade_id === id)) {
        throw new Error("Esta leitura não está elegível para envio. Atualize o histórico e confira o prazo e a configuração da UC.");
      }
      const base = String(fila.config.baseURL ?? "").replace(/\/$/, "");
      const resultado = await startReadingActivity({
        packageName: isPreviewEnvironment ? "com.andradese.energy.gerador.preview" : "com.andradese.energy.gerador",
        className: "br.com.andradeenergy.cemig.CemigBrowserActivity",
        extra: { autoleituraAutomationEnabled: true, autoleituraId: leitura.id, cemigReadingWatch: acompanhar, rateioUsina: unidade.usina_id,
          rateioApi: base, rateioToken: sessao.token },
      });
      if (resultado.resultCode !== IntentLauncher.ResultCode.Success) throw new Error("O Android não confirmou o agendamento.");
      if (!(resultado.extra as { readingOutcome?: string } | undefined)?.readingOutcome) {
        Alert.alert("Envio autorizado", "Acompanhe o resultado no histórico da UC. O protocolo aparece após a confirmação da Cemig.");
      }
    } catch (error: any) {
      Alert.alert("Não foi possível autorizar o envio", error?.response?.data?.message ?? error?.message);
    } finally {
      setAutorizando(false);
    }
  }
  if (carregando) return <Screen><Loading /></Screen>;

  return <Screen>
    <AppHeader variant="subpage" title="Leitura do medidor" subtitle={`UC ${numero ?? ""}`} contextTitle="Unidade consumidora" contextSubtitle="Envio e histórico" />
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>Informar leitura</Text>
      <Text>O cliente informa a leitura no aplicativo. Você pode enviá-la manualmente. O envio automático geral da usina fica em Operação → Envio de leituras.</Text>
      {foraDoPrazo.length ? <View style={styles.alerta}>
        <Text style={styles.alertaTitulo}>{foraDoPrazo.length === 1 ? "1 leitura não enviada no prazo" : `${foraDoPrazo.length} leituras não enviadas no prazo`}</Text>
        <Text style={styles.alertaTexto}>O prazo termina um dia antes da data da leitura. Depois dele a Cemig não recebe mais a leitura informada; ela usa a leitura feita no medidor ou uma estimativa.</Text>
      </View> : null}
      {pendente ? <Card><Text style={styles.title}>{pendente.leitura_kwh} kWh</Text><Text>Referência · {mesReferencia(pendente.data_programada)}</Text><Text>Leitura recebida · prazo {pendente.data_programada.split("-").reverse().join("/")}</Text></Card> : null}
      <View style={styles.actions}>
        <Button variant="secondary" title="Envio manual" onPress={() => Alert.alert("Envio manual", "O portal da Cemig será aberto. Selecione esta UC, informe a leitura e guarde o protocolo. O app não marcará um envio manual como protocolado sem confirmação.", [{ text: "Cancelar", style: "cancel" }, { text: "Abrir Cemig", onPress: () => { void Linking.openURL("https://atende.cemig.com.br/Login").catch(() => Alert.alert("Não foi possível abrir a Cemig")); } }])} />

      </View>
      {pendente && envioAvulsoDisponivel ? <Button title={autorizando ? "Autorizando…" : "Autorizar e enviar"} disabled={autorizando} onPress={() => Alert.alert(
        podeAcompanhar ? "Deseja acompanhar?" : "Enviar esta leitura?", "Se a Cemig pedir verificação, o envio continuará na mesma sessão após você entrar no portal.", [
          { text: "Cancelar", style: "cancel" },
          { text: podeAcompanhar ? "Em segundo plano" : "Autorizar e enviar", onPress: () => { void autorizarEnvio(pendente); } },
          ...(podeAcompanhar ? [{ text: "Acompanhar", onPress: () => { void autorizarEnvio(pendente, true); } }] : []),
        ],
      )} /> : null}
      <UnitReadingSwitch key={id} id={id} />
      <Text style={styles.title}>Histórico de envio</Text>
      {erro ? <><Text>Não foi possível consultar o histórico.</Text><Button title="Tentar novamente" onPress={carregar} /></> : !leituras.length ? <Text>Nenhuma leitura recebida para esta UC.</Text> : leituras.map(item => <Card key={item.id}>
        <Text style={styles.title}>{item.leitura_kwh} kWh</Text>
        <Text>Referência · {mesReferencia(item.data_programada)}</Text>
        <Text style={naoEnviadaNoPrazo(item) ? styles.naoEnviada : undefined}>{item.data_programada.split("-").reverse().join("/")} · {estados[estadoExibido(item)] ?? item.estado}</Text>
        {item.protocolo_cemig ? <Text>Protocolo {item.protocolo_cemig}</Text> : null}
        {item.estimativa_cemig != null ? <Text>Estimativa {Number(item.estimativa_cemig).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</Text> : null}
      </Card>)}
      <Button variant="secondary" title="Atualizar histórico" disabled={carregando} onPress={carregar} />
    </ScrollView>
  </Screen>;
}
const styles = StyleSheet.create({ content: { padding: Spacing.lg, gap: Spacing.lg }, title: { fontSize: 18, fontWeight: "700", color: Colors.primary }, actions: { gap: Spacing.md },
  alerta: { borderLeftWidth: 4, borderLeftColor: Colors.danger, backgroundColor: "#FEF2F2", borderRadius: 8, padding: Spacing.md, gap: 4 },
  alertaTitulo: { color: Colors.danger, fontSize: 15, fontWeight: "800" }, alertaTexto: { color: Colors.subtitle, fontSize: 13 },
  naoEnviada: { color: Colors.danger, fontWeight: "700" } });
