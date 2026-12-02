import { router } from "expo-router";
import { ScrollView, Text } from "react-native";
import { AppHeader, Button, Card, Screen } from "../../components/ui";
import AutomaticReadingControl from "../../components/usinas/AutomaticReadingControl";
import { useAuth } from "../../contexts/AuthContext";
import { Spacing } from "../../theme";

export default function EnvioLeiturasOperacao() {
  const { user, usinaSelecionada } = useAuth();
  const papel = user?.papel_empresa;
  const permitido = papel === "COLABORADOR_COMERCIAL" ? user?.permissoes?.gerador_operacao === true
    : papel === "COLABORADOR_GERADOR" ? user?.permissoes?.operacao === true : Boolean(user);
  return <Screen>
    <AppHeader variant="subpage" showPlantSwitch={false} title="Envio de leituras" subtitle="Operação da usina"
      contextTitle="Leituras da Cemig" contextSubtitle={usinaSelecionada?.nome ?? "Selecione uma usina"} icon="speedometer-outline" />
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg }} keyboardShouldPersistTaps="handled">
      {!permitido ? <Card><Text>Seu acesso à operação não foi liberado pelo titular.</Text></Card>
        : usinaSelecionada?.id ? <AutomaticReadingControl key={usinaSelecionada.id} usinaId={usinaSelecionada.id} />
        : <Card><Text>Selecione uma usina para consultar as leituras.</Text><Button title="Selecionar usina" onPress={() => router.push("/selecionar-unidade")} /></Card>}
    </ScrollView>
  </Screen>;
}
