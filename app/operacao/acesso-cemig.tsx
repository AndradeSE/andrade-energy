import { router, useLocalSearchParams } from "expo-router";
import { Text } from "react-native";
import { AppHeader, Button, Card, ElasticScrollView as ScrollView, Screen } from "../../components/ui";
import CemigCredentialVault from "../../components/usinas/CemigCredentialVault";
import { useAuth } from "../../contexts/AuthContext";
import { Colors, Spacing } from "../../theme";

export default function AcessoCemig() {
  const { user, usinaSelecionada } = useAuth();
  const params = useLocalSearchParams<{ usinaId?: string }>();
  const usinaId = typeof params.usinaId === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(params.usinaId) ? params.usinaId : usinaSelecionada?.id;
  const papel = user?.papel_empresa;
  const permitido = papel === "COLABORADOR_COMERCIAL" ? user?.permissoes?.gerador_operacao === true
    : papel === "COLABORADOR_GERADOR" ? user?.permissoes?.operacao === true : Boolean(user);
  return <Screen>
    <AppHeader variant="subpage" showPlantSwitch={false} title="Acesso da Cemig" subtitle="Operação da usina"
      contextTitle="Acesso da Cemig" contextSubtitle={usinaSelecionada?.nome ?? "Selecione uma usina"} icon="key-outline" />
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {!permitido ? <Card><Text>Seu acesso à operação não foi liberado pelo titular.</Text></Card>
        : !usinaId ? <Card><Text>Selecione uma usina.</Text><Button title="Selecionar usina" onPress={() => router.push("/selecionar-unidade")} /></Card>
        : <Card>
          <Text style={{ color: Colors.text, marginBottom: Spacing.md, lineHeight: 21 }}>
            Um só acesso por usina. Ele é usado no envio do rateio, na conferência das contas pagas e nos chamados de falta de energia.
          </Text>
          <CemigCredentialVault key={usinaId} usinaId={usinaId} onConfigured={() => undefined} />
        </Card>}
    </ScrollView>
  </Screen>;
}
