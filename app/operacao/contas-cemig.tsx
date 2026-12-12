import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, ScrollView, Text, View } from "react-native";
import { AppHeader, Badge, Button, Card, Screen } from "../../components/ui";
import CemigAccessStatus from "../../components/usinas/CemigAccessStatus";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";
import api from "../../config/api";
import { useAuth } from "../../contexts/AuthContext";
import { startReadingActivity } from "../../services/reading-activity";
import { obterSessao } from "../../storage/session";
import { Colors, Spacing } from "../../theme";

type Conta = {
  id: string; cliente: string | null; uc: string; referencia: string; vencimento: string; valor: number;
  situacao: "PAGA_NA_CEMIG" | "AGUARDANDO_CONFERENCIA" | "A_VENCER";
};
type Resumo = { titularidadeGerador: boolean; contas: Conta[] };

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v);
const situacoes = {
  PAGA_NA_CEMIG: { label: "Paga na Cemig", variant: "success" as const },
  AGUARDANDO_CONFERENCIA: { label: "Aguardando conferência", variant: "warning" as const },
  A_VENCER: { label: "A vencer", variant: "info" as const },
};

export default function ContasCemigOperacao() {
  const { user, usinaSelecionada } = useAuth();
  const papel = String(user?.papel_empresa ?? "");
  // Mesmo critério do cofre: titular ou ADM.
  const permitido = !papel.startsWith("COLABORADOR_");
  const usinaId = usinaSelecionada?.id;
  const [ajuda, setAjuda] = useState(false);
  const [cofre, setCofre] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const resumo = useQuery({
    queryKey: ["cemig-quitacao", user?.empresa_id, usinaId],
    enabled: !!usinaId && permitido,
    queryFn: async () => (await api.get<Resumo>(`/usinas/${usinaId}/cemig-quitacao`, { timeout: 20000 })).data,
  });

  function escolherConferencia() {
    if (!usinaId || enviando) return;
    Alert.alert("Conferir contas na Cemig", "Se a Cemig pedir verificação, a conferência continua na mesma sessão depois que você resolver.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Em segundo plano", onPress: () => { void conferirAgora(false); } },
      { text: "Acompanhar no app", onPress: () => { void conferirAgora(true); } },
    ]);
  }

  async function conferirAgora(acompanhar: boolean) {
    if (!usinaId || enviando) return;
    setEnviando(true);
    setMensagem("");
    try {
      // Mesmo servidor ativo (inclusive contingência) que guarda o cofre e chama o CapMonster.
      const servidor = await api.get(`/usinas/${usinaId}/cemig-quitacao`, { timeout: 20000 });
      const sessao = await obterSessao();
      if (!sessao?.token) throw Error("Entre novamente no Gerador.");
      const resultado = await startReadingActivity({
        packageName: Constants.expoConfig?.android?.package,
        className: "br.com.andradeenergy.cemig.CemigBrowserActivity",
        extra: {
          quitacaoUsina: usinaId, quitacaoAtiva: true, quitacaoAgora: true, quitacaoAcompanhar: acompanhar,
          quitacaoApi: String(servidor.config.baseURL ?? "").replace(/\/$/, ""), quitacaoToken: sessao.token,
        },
      });
      if (resultado.resultCode !== -1) throw Error("O aparelho não confirmou o agendamento.");
      const extra = resultado.extra as { acompanhou?: boolean; readingOutcome?: string } | undefined;
      if (acompanhar && extra?.readingOutcome) {
        setMensagem(extra.readingOutcome);
        void resumo.refetch();
        return;
      }
      setMensagem(acompanhar && !extra?.acompanhou
        ? "Esta versão do Gerador só confere em segundo plano. A conferência foi iniciada; atualize o app para acompanhar."
        : "Conferência iniciada em segundo plano. Se a Cemig pedir uma verificação, você recebe um aviso e a conferência continua depois dela.");
      setTimeout(() => void resumo.refetch(), 90000);
    } catch (e: any) {
      setMensagem(e?.message === "Entre novamente no Gerador." ? e.message : "Atualize o Gerador para usar a conferência automática.");
    } finally {
      setEnviando(false);
    }
  }

  const contas = resumo.data?.contas ?? [];
  return <Screen>
    <AppHeader variant="subpage" showPlantSwitch={false} title="Contas pagas na Cemig" subtitle="Operação da usina"
      contextTitle="Conta integral da Cemig" contextSubtitle={usinaSelecionada?.nome ?? "Selecione uma usina"} icon="receipt-outline" />
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {!permitido ? <Card><Text>A conferência é exclusiva do titular ou ADM.</Text></Card>
        : !usinaId ? <Card><Text>Selecione uma usina.</Text><Button title="Selecionar usina" onPress={() => router.push("/selecionar-unidade")} /></Card>
        : <>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: Colors.text }}>Resultado</Text>
              <Button variant="secondary" title="Atualizar" onPress={() => void resumo.refetch()} />
            </View>
            {resumo.isPending ? <Text style={{ marginTop: 12 }}>Carregando…</Text>
              : resumo.isError ? <Text style={{ marginTop: 12 }}>Não foi possível consultar as contas.</Text>
              : contas.length === 0 ? <Text style={{ marginTop: 12, color: Colors.subtitle }}>Nenhuma conta integral da Cemig nos últimos 6 meses.</Text>
              : contas.map(conta => <View key={conta.id} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: Colors.border ?? "#E5E7EB", marginTop: 8 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontWeight: "700", color: Colors.text, flex: 1 }} numberOfLines={1}>{conta.cliente ?? `UC ${conta.uc}`}</Text>
                  <Badge label={situacoes[conta.situacao].label} variant={situacoes[conta.situacao].variant} />
                </View>
                <Text style={{ color: Colors.subtitle, marginTop: 4 }}>UC {conta.uc} · {conta.referencia} · vence {data(conta.vencimento)} · {moeda(conta.valor)}</Text>
              </View>)}
          </Card>
          {resumo.data && !resumo.data.titularidadeGerador ? <Card>
            <Text>As UCs desta usina estão no nome dos clientes: eles recebem só a conta da Cemig e pagam direto. Não há conferência a fazer.</Text>
          </Card> : <Card>
            <Text style={{ color: Colors.subtitle }}>Conferência automática diária a partir do vencimento.</Text>
            <Button style={{ marginTop: 12 }} title={enviando ? "Iniciando…" : "Conferir agora"} disabled={enviando || !cofre || Platform.OS !== "android"}
              onPress={escolherConferencia} />
            {!cofre ? <Text style={{ color: Colors.subtitle, marginTop: 8 }}>Salve o acesso da Cemig para conferir.</Text> : null}
            {mensagem ? <Text style={{ marginTop: 8, color: Colors.text }}>{mensagem}</Text> : null}
          </Card>}
          <CemigAccessStatus usinaId={usinaId} onConfigured={setCofre} />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: ajuda }} onPress={() => setAjuda(valor => !valor)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="information-circle-outline" size={22} color={Colors.primary} />
            <Text style={{ color: Colors.primary, fontWeight: "700" }}>Como funciona</Text>
          </TouchableOpacity>
          {ajuda ? <Card>
            <Text style={{ color: Colors.subtitle, marginTop: 8, lineHeight: 21 }}>
              Quando a conta do mês não tem energia da usina, o cliente paga direto à Cemig. A partir do vencimento, o Gerador entra
              no Cemig Atende com o acesso salvo e confere o Histórico de contas. As contas pagas
              ficam como “Paga na Cemig” e não entram como receita da usina.
            </Text>
          </Card> : null}
        </>}
    </ScrollView>
  </Screen>;
}
