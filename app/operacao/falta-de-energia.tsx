import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Alert, Platform, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import * as Application from "expo-application";
import { ResultCode, startActivityAsync } from "expo-intent-launcher";
import { AppHeader, Button, Card, ElasticScrollView, Screen } from "../../components/ui";
import { obterSessao } from "../../storage/session";
import api from "../../config/api";
import CemigAccessStatus from "../../components/usinas/CemigAccessStatus";
import { useAuth } from "../../contexts/AuthContext";
import { estadoChamado, gravarProtocoloDaUsina, listarChamadosDaUsina, reservarChamadoDaUsina, reservarProximoChamadoDaUsina, type ChamadoFaltaEnergia } from "../../services/falta-energia.service";
import { Colors, Spacing } from "../../theme";

export default function FaltaDeEnergiaGerador() {
  const { usuario, usinaSelecionada } = useAuth();
  const usinaId = usinaSelecionada?.id ?? usuario?.usina_id;
  const permitido = (usuario?.perfil === "ADMIN" || usuario?.perfil === "GESTOR") &&
    !String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_");
  const [chamados, setChamados] = useState<ChamadoFaltaEnergia[]>();
  const [erro, setErro] = useState("");
  const [processando, setProcessando] = useState(false);
  const [protocolos, setProtocolos] = useState<Record<string, string>>({});
  // Disponível onde o navegador Cemig nativo está no APK (Gerador de produção e APKs de teste).
  const conferenciaNativa = Constants.expoConfig?.extra?.nativeCemigBrowser === true ||
    Constants.expoConfig?.extra?.testeFaltaEnergia === true;

  async function conferirProximoChamado() {
    if (!usinaId || !permitido || !conferenciaNativa || processando) return;
    setErro("");
    setProcessando(true);
    try {
      const chamado = await reservarProximoChamadoDaUsina(usinaId);
      if (chamado) {
        setChamados(lista => [chamado, ...(lista ?? []).filter(item => item.id !== chamado.id)]);
        await abrirConferencia(chamado);
      } else {
        setChamados(await listarChamadosDaUsina(usinaId));
      }
    } catch {
      setErro("Não foi possível reservar o próximo chamado. Confira a fila.");
    } finally {
      setProcessando(false);
    }
  }

  async function atualizarChamado(item: ChamadoFaltaEnergia) {
    if (!usinaId || !permitido || !conferenciaNativa || processando) return;
    setErro("");
    setProcessando(true);
    try {
      const atualizado = item.estado === "PENDENTE"
        ? await reservarChamadoDaUsina(usinaId, item.id)
        : await gravarProtocoloDaUsina(usinaId, item.id, protocolos[item.id]?.trim() ?? "");
      setChamados(lista => lista?.map(chamado => chamado.id === item.id
        ? { ...chamado, estado: atualizado.estado, protocolo: atualizado.protocolo, confirmado_em: atualizado.confirmado_em }
        : chamado));
    } catch {
      setErro("Não foi possível atualizar o chamado. Confira a fila antes de tentar novamente.");
    } finally {
      setProcessando(false);
    }
  }
  async function abrirConferencia(chamado?: ChamadoFaltaEnergia, acaoLuz?: "acompanhar" | "novo") {
    const uc = chamado?.unidades_consumidoras?.numero?.replace(/\D/g, "");
    if (chamado && (!uc || !/^\d{6,20}$/.test(uc))) {
      setErro("Não foi possível identificar a UC do chamado.");
      return;
    }
    try {
      const sessao = await obterSessao();
      if (!permitido || !usinaId || !sessao?.token || !Application.applicationId) throw new Error();
      // Mesmo servidor ativo (inclusive contingência) que guarda o cofre e chama o CapMonster.
      const cofre = await api.get(`/usinas/${encodeURIComponent(usinaId)}/cemig-acesso`, { timeout: 15000 });
      const baseApi = String(cofre.config.baseURL ?? "").replace(/\/$/, "");
      if (!baseApi) throw new Error();
      let resultado: Awaited<ReturnType<typeof startActivityAsync>>;
      try {
        resultado = await startActivityAsync("android.intent.action.VIEW", {
          packageName: Application.applicationId,
          className: "br.com.andradeenergy.cemig.CemigFaltaDeLuzConferenciaActivity",
          extra: { ...(acaoLuz ? { acaoLuz } : {}), usina: usinaId, token: sessao.token, api: baseApi, ...(uc ? { ucDoChamado: uc } : {}) },
        });
      } catch {
        setErro("Atualize o aplicativo Gerador para usar a conferência na Cemig.");
        return;
      }
      if (!chamado || resultado.resultCode !== ResultCode.Success) return;
      const dados = resultado.extra as { uc?: unknown; protocolo?: unknown } | undefined;
      if (dados?.uc !== uc || typeof dados?.protocolo !== "string" || !/^[0-9][0-9./-]{0,119}$/.test(dados.protocolo)) {
        setErro("O protocolo retornado não corresponde à UC do chamado.");
        return;
      }
      const protocolo = dados.protocolo;
      if (acaoLuz === "acompanhar" && protocolo === chamado.protocolo) return;
      if (acaoLuz === "novo" || chamado.estado !== "EM_ENVIO") {
        Alert.alert("Protocolo consultado na Cemig", protocolo + (chamado.protocolo && chamado.protocolo !== protocolo ? "\nO protocolo anterior foi preservado." : ""));
        return;
      }
      setProtocolos(valores => ({ ...valores, [chamado.id]: protocolo }));
      try {
        await gravarProtocoloDaUsina(usinaId, chamado.id, protocolo);
        setChamados(await listarChamadosDaUsina(usinaId));
      } catch {
        setErro("O protocolo foi lido. Confira a fila ou tente gravá-lo novamente.");
      }
    } catch {
      setErro("Não foi possível iniciar a conferência. Verifique a sessão do Gerador e o acesso Cemig.");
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
        {erro ? <Text accessibilityRole="alert" style={{ color: Colors.danger }}>{erro}</Text> : null}
        {!erro && !chamados ? <Text style={{ color: Colors.text }}>Consultando chamados…</Text> : null}
        {chamados?.length === 0 ? <Text style={{ color: Colors.text }}>Nenhum chamado registrado para esta usina.</Text> : null}
        {chamados?.map(item => <Card key={item.id}>
          <Text style={{ color: Colors.text, fontWeight: "700" }}>UC {item.unidades_consumidoras?.numero ?? item.unidade_id}</Text>
          <Text style={{ color: Colors.text }}>{estadoChamado[item.estado]}</Text>
          <Text style={{ color: Colors.subtitle }}>{new Date(item.criado_em).toLocaleString("pt-BR")}</Text>
          {item.unidades_consumidoras?.numero ? <Text style={{ color: Colors.subtitle }}>UC {item.unidades_consumidoras.numero}</Text> : null}
          {item.protocolo ? <Text style={{ color: Colors.text }}>Protocolo Cemig {item.protocolo}</Text> : null}
          {conferenciaNativa && Platform.OS === "android" && item.unidades_consumidoras?.numero && (item.estado === "CONFIRMADO" || item.estado === "EM_ENVIO") ? (
            <View style={{ gap: Spacing.sm, marginTop: Spacing.sm }}>
              <Button title="Acompanhar atendimento" disabled={processando}
                onPress={() => void abrirConferencia(item, "acompanhar")} />
              <Button title="Abrir chamado novamente" disabled={processando}
                onPress={() => Alert.alert("Abrir chamado novamente?",
                  "UC " + item.unidades_consumidoras?.numero + ". Se a falta de luz persistir, revise a nova solicitação na Cemig. O protocolo anterior será preservado.",
                  [{ text: "Cancelar", style: "cancel" },
                   { text: "Continuar na Cemig", onPress: () => void abrirConferencia(item, "novo") }])} />
            </View>
          ) : null}
          {conferenciaNativa && item.estado === "PENDENTE" ? (
            <Button title="Reservar para conferência" disabled={processando} onPress={() => void atualizarChamado(item)} />
          ) : null}
          {conferenciaNativa && item.estado === "EM_ENVIO" ? (
            <View style={{ gap: Spacing.sm, marginTop: Spacing.sm }}>
              {Platform.OS === "android" ? (
                <Button title="Ler protocolo na Cemig" onPress={() => void abrirConferencia(item)} />
              ) : null}
              <TextInput
                accessibilityLabel="Protocolo da Cemig"
                placeholder="Protocolo da Cemig"
                placeholderTextColor={Colors.subtitle}
                keyboardType="numeric"
                maxLength={120}
                value={protocolos[item.id] ?? ""}
                onChangeText={texto => setProtocolos(valores => ({ ...valores, [item.id]: texto }))}
                style={{ color: Colors.text, borderWidth: 1, borderColor: Colors.border, padding: Spacing.sm }}
              />
              <Button title="Gravar protocolo"
                disabled={processando || !/^[0-9][0-9./-]{0,119}$/.test(protocolos[item.id]?.trim() ?? "")}
                onPress={() => void atualizarChamado(item)} />
            </View>
          ) : null}
        </Card>)}
        <Card>
          <Text accessibilityRole="header" style={{ color: Colors.text, fontWeight: "700", marginBottom: Spacing.sm }}>Portal da Cemig</Text>
          <View style={{ gap: Spacing.md }}>
            <CemigAccessStatus key={usinaId} usinaId={usinaId} />
            {Platform.OS === "android" && conferenciaNativa ?
              <Button title="Abrir o formulário da Cemig" onPress={() => void abrirConferencia()} /> : null}
            {Platform.OS === "android" && conferenciaNativa && chamados?.some(item => item.estado === "PENDENTE") ? (
              <Button title="Abrir o próximo chamado na Cemig" disabled={processando}
                onPress={() => void conferirProximoChamado()} />
            ) : null}
            {conferenciaNativa ? <Text style={{ color: Colors.subtitle }}>O app abre e preenche o formulário de falta de luz para você conferir. Ele não envia nada sozinho.</Text> : null}
          </View>
        </Card>
      </>}
    </ElasticScrollView>
  </Screen>;
}
