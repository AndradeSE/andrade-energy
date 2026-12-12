import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button, EmptyState, Screen } from "../components/ui";
import { Spacing } from "../theme";

/** Um link ou aviso antigo pode apontar para uma tela que não existe mais. */
export default function TelaNaoEncontrada() {
  return <Screen><View style={styles.conteudo}>
    <EmptyState icon="alert-circle-outline" title="Tela não encontrada" subtitle="Este link não existe mais. Volte ao início para continuar." />
    <Button title="Ir para o início" onPress={() => router.replace("/")} />
  </View></Screen>;
}

const styles = StyleSheet.create({ conteudo: { flex: 1, justifyContent: "center", gap: Spacing.lg, padding: Spacing.lg } });
