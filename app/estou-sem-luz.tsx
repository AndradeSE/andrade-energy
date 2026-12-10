import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import Constants from "expo-constants";
import { Text } from "react-native";
import { AppHeader, Card, ElasticScrollView, Screen } from "../components/ui";
import FormularioFaltaDeLuz from "../components/dashboard/FormularioFaltaDeLuz";
import { useAuth } from "../contexts/AuthContext";
import { estadoChamado, listarChamadosDaUnidade, registrarChamadoDaUnidade } from "../services/falta-energia.service";
import { Colors, Spacing } from "../theme";

export default function EstouSemLuz() {
  const { unidadeSelecionada } = useAuth();
  const unidadeId = unidadeSelecionada?.id;
  const testeLocal = Constants.expoConfig?.extra?.testeFaltaEnergia === true;
  const [conferenciaLocal, setConferenciaLocal] = useState(false);
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof listarChamadosDaUnidade>>>();
  const [erro, setErro] = useState("");

  useFocusEffect(useCallback(() => {
    setResultado(undefined);
    setErro("");
    setConferenciaLocal(false);
    if (!unidadeId) return;
    const controller = new AbortController();
    void listarChamadosDaUnidade(unidadeId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResultado(data); })
      .catch(() => { if (!controller.signal.aborted) setErro("Chamados indisponíveis para esta unidade."); });
    return () => controller.abort();
  }, [unidadeId]));

  return <Screen>
    <AppHeader variant="subpage" title="Estou sem luz" subtitle="Cemig"
      contextTitle="Falta de energia" contextSubtitle={unidadeSelecionada?.numero ? `UC ${unidadeSelecionada.numero}` : "Unidade consumidora"} />
    <ElasticScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md }}>
      {erro ? <Text accessibilityRole="alert" style={{ color: Colors.danger }}>{erro}</Text> : null}
      {!resultado && !erro ? <Text style={{ color: Colors.text }}>{unidadeId ? "Consultando chamados…" : "Selecione uma unidade consumidora."}</Text> : null}
      {testeLocal && resultado?.habilitado ? <Card><Text style={{ color: Colors.text }}>
        {conferenciaLocal ? "Formulário conferido. Nenhum chamado foi enviado." : "Teste local do formulário. Nenhum dado será enviado à Cemig."}
      </Text></Card> : null}
      {testeLocal && resultado?.habilitado && unidadeId && !conferenciaLocal ? (
        <FormularioFaltaDeLuz key={unidadeId} unidade={String(unidadeSelecionada?.numero ?? "")}
          enviarChamado={async () => setConferenciaLocal(true)} />
      ) : null}
      {!testeLocal && resultado?.habilitado && unidadeId && !resultado.chamados.some(item => item.estado !== "CONFIRMADO") ? (
        <FormularioFaltaDeLuz key={unidadeId} unidade={String(unidadeSelecionada?.numero ?? "")} enviarChamado={async dados => {
          const chamado = await registrarChamadoDaUnidade(unidadeId, dados);
          setResultado(anterior => anterior ? { ...anterior, chamados: [chamado, ...anterior.chamados] } : anterior);
        }} />
      ) : null}
      {resultado && !resultado.habilitado ? <Text style={{ color: Colors.text }}>Registro de falta de energia indisponível nesta unidade.</Text> : null}
      {resultado?.chamados.map(chamado => <Card key={chamado.id}>
        <Text style={{ color: Colors.text }}>{estadoChamado[chamado.estado]}</Text>
        <Text style={{ color: Colors.subtitle }}>{new Date(chamado.criado_em).toLocaleString("pt-BR")}</Text>
        {chamado.protocolo ? <Text style={{ color: Colors.text }}>Protocolo Cemig {chamado.protocolo}</Text> : null}
      </Card>)}
    </ElasticScrollView>
  </Screen>;
}
