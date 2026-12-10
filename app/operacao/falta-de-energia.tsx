import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Platform, Text, View } from "react-native";
import Constants from "expo-constants";
import * as Application from "expo-application";
import { startActivityAsync } from "expo-intent-launcher";
import { AppHeader, Button, Card, ElasticScrollView, Screen } from "../../components/ui";
import { obterSessao } from "../../storage/session";
import CemigCredentialVault from "../../components/usinas/CemigCredentialVault";
import { useAuth } from "../../contexts/AuthContext";
import { estadoChamado, listarChamadosDaUsina, type ChamadoFaltaEnergia } from "../../services/falta-energia.service";
import { Colors, Spacing } from "../../theme";

export default function FaltaDeEnergiaGerador() {
  const { usuario, usinaSelecionada } = useAuth();
  const usinaId = usinaSelecionada?.id ?? usuario?.usina_id;
  const permitido = (usuario?.perfil === "ADMIN" || usuario?.perfil === "GESTOR") &&
    !String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_");
  const [chamados, setChamados] = useState<ChamadoFaltaEnergia[]>();
  const [erro, setErro] = useState("");
  async function abrirConferencia() {
    try {
      const sessao = await obterSessao();
      if (!permitido || !usinaId || !sessao?.token || !Application.applicationId) throw new Error();
      await startActivityAsync("android.intent.action.VIEW", {
        packageName: Application.applicationId,
        className: "br.com.andradeenergy.cemig.CemigFaltaDeLuzConferenciaActivity",
        extra: { usina: usinaId, token: sessao.token },
      });
    } catch {
      setErro("Não foi possível iniciar a conferência. Verifique a sessão do Gerador.");
    }
  }
  useFocusEffect(useCallback(() => {
    setChamados(undefined);
    setErro("");
    if (!usinaId || !permitido) return;
    const controller = new AbortController();
    void listarChamadosDaUsina(usinaId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setChamados(data); })
      .catch(() => { if (!controller.signal.aborted) setErro("Não foi possível consultar os chamados da usina."); });
    return () => controller.abort();
  }, [permitido, usinaId]));

  return <Screen>
    <AppHeader variant="subpage" title="Falta de energia" subtitle="Cemig"
      contextTitle="Chamados e protocolos" contextSubtitle="Operação da usina" />
    <ElasticScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md }}>
      {!usinaId || !permitido ? <Text style={{ color: Colors.text }}>Selecione uma usina com acesso autorizado.</Text> : <>
        <Card>
          <Text accessibilityRole="header" style={{ color: Colors.text, fontWeight: "700", marginBottom: Spacing.sm }}>Acesso Cemig</Text>
          <View style={{ gap: Spacing.md }}>
            <CemigCredentialVault key={usinaId} usinaId={usinaId} onConfigured={() => undefined} />
            {Platform.OS === "android" && Constants.expoConfig?.extra?.testeFaltaEnergia === true ?
              <Button title="Conferir na Cemig sem envio" onPress={() => void abrirConferencia()} /> : null}
          </View>
        </Card>
        {erro ? <Text accessibilityRole="alert" style={{ color: Colors.danger }}>{erro}</Text> : null}
        {!erro && !chamados ? <Text style={{ color: Colors.text }}>Consultando chamados…</Text> : null}
        {chamados?.length === 0 ? <Text style={{ color: Colors.text }}>Nenhum chamado registrado para esta usina.</Text> : null}
        {chamados?.map(item => <Card key={item.id}>
          <Text style={{ color: Colors.text, fontWeight: "700" }}>UC {item.unidades_consumidoras?.numero ?? item.unidade_id}</Text>
          <Text style={{ color: Colors.text }}>{estadoChamado[item.estado]}</Text>
          <Text style={{ color: Colors.subtitle }}>{new Date(item.criado_em).toLocaleString("pt-BR")}</Text>
          {item.protocolo ? <Text style={{ color: Colors.text }}>Protocolo Cemig {item.protocolo}</Text> : null}
        </Card>)}
      </>}
    </ElasticScrollView>
  </Screen>;
}
