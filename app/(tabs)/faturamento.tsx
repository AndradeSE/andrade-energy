import { unidadesParaRecebimento } from "../../utils/unidadesRecebimento";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, RefreshControl, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import AvisoDescontoPendente from "../../components/usinas/AvisoDescontoPendente";
import { AppHeader, Card, ElasticScrollView as ScrollView, Screen } from "../../components/ui";
import TabDataPending from "../../components/ui/TabDataPending";
import { listarUnidadesGestor } from "../../services/clientes.service";
import { useAuth } from "../../contexts/AuthContext";
import { initialTabKey } from "../../services/navigation-preload.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";

export default function Faturamento() {
  const { user, usinaSelecionada } = useAuth();
  const queryClient = useQueryClient();
  const unidadesIniciais = queryClient.getQueryData<any[]>(initialTabKey(String(user?.id ?? ""), usinaSelecionada?.id ?? user?.usina_id, "faturamento"));
  const [carregando, setCarregando] = useState(!unidadesIniciais);
  const [atualizando, setAtualizando] = useState(false);
  const [unidadesRecebimento, setUnidadesRecebimento] = useState<any[]>(() => unidadesParaRecebimento(unidadesIniciais ?? [], usinaSelecionada?.id ?? user?.usina_id));

  const [unidades, setUnidades] = useState<any[]>(unidadesIniciais ?? []);

  const carregar = useCallback(async () => {
    try {
      const recebidas = await listarUnidadesGestor(usinaSelecionada?.id ?? user?.usina_id);
      setUnidadesRecebimento(unidadesParaRecebimento(recebidas ?? [], usinaSelecionada?.id ?? user?.usina_id));
      setUnidades(recebidas ?? []);
    } catch (erro: any) {
      Alert.alert("Faturamento indisponível", erro?.response?.data?.message ?? "Não foi possível carregar as unidades.");
    } finally {
      setCarregando(false);
    }
  }, [usinaSelecionada?.id, user?.usina_id]);
  useFocusEffect(useCallback(() => { void carregar(); }, [carregar]));

  async function atualizarPagina() {
    setAtualizando(true);
    try { await carregar(); } finally { setAtualizando(false); }
  }

  return <Screen>
    <AppHeader title="Faturamento" subtitle="Emissão e acompanhamento" contextTitle="Faturamento" contextSubtitle="Processar, automatizar e consultar faturas" icon="receipt-outline" />
    {carregando ? <TabDataPending /> : <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />}>
      <AvisoDescontoPendente unidades={unidades} tipoGdUsina={usinaSelecionada?.tipo_gd} />
      <Card>
        <Text style={styles.title}>Como deseja faturar?</Text>
        <Text style={styles.subtitle}>Escolha uma opção para iniciar ou configurar o faturamento.</Text>
        <View style={styles.actions}>
          <Action destaque icon="document-attach-outline" title="Faturamento via PDF" description="Importar a conta e gerar a cobrança" onPress={() => router.push("/faturamento/manual" as any)} />
          <Action icon="create-outline" title="Faturamento manual" description="Preencher os dados da cobrança" onPress={() => router.push("/faturamento/criar-manual" as any)} />
          <Action icon="mail-unread-outline" title="Faturamento automático" description="Configurar o recebimento por e-mail" onPress={() => {
            const unidade = unidadesRecebimento[0];
            if (!unidade?.id) return Alert.alert("Faturamento automático", "Esta usina ainda não tem UC recebedora ativa. A configuração das demais usinas continua preservada.");
            router.push({ pathname: "/unidades/recebimento-email", params: { unidadeId: unidade.id, escopo: "usina" } });
          }} />
          <Action icon="receipt-outline" title="Faturas emitidas" description="Ver cobranças abertas, vencidas e pagas" onPress={() => router.push({ pathname: "/(tabs)/faturas", params: { origem: "faturamento" } })} />
        </View>
      </Card>
    </ScrollView>}
  </Screen>;
}

function Action({ icon, title, description, disabled = false, destaque = false, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; description: string; disabled?: boolean; destaque?: boolean; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="button" disabled={disabled} activeOpacity={0.82} onPress={onPress} style={[styles.action, destaque && styles.actionPrimary, disabled && styles.disabled]}>
    <View style={styles.icon}><Ionicons name={icon} size={destaque ? 26 : 22} color={Colors.primary} /></View>
    <View style={styles.copy}><Text style={[styles.actionTitle, destaque && styles.actionTitlePrimary]}>{title}</Text><Text style={[styles.description, destaque && styles.descriptionPrimary]}>{description}</Text></View>
    <Ionicons name="chevron-forward" size={18} color={destaque ? Colors.surface : Colors.subtitle} />
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 3 },
  title: { color: Colors.primaryDark, fontSize: Typography.card, fontWeight: "900" },
  subtitle: { marginTop: 4, marginBottom: Spacing.sm, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 18 },
  actions: { gap: Spacing.sm },
  action: { minHeight: 70, flexDirection: "row", alignItems: "center", padding: Spacing.sm, borderWidth: 1, borderColor: "#D6E4DC", borderRadius: Radius.md, backgroundColor: "#F8FBF9" },
  actionPrimary: { minHeight: 88, borderColor: Colors.primary, backgroundColor: Colors.primary },
  actionTitlePrimary: { color: Colors.surface, fontSize: Typography.body },
  descriptionPrimary: { color: "#D8F0E3" },
  disabled: { opacity: 0.6 },
  icon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Colors.primaryLight },
  copy: { flex: 1, marginHorizontal: Spacing.sm },
  actionTitle: { color: Colors.text, fontSize: Typography.small, fontWeight: "900" },
  description: { marginTop: 3, color: Colors.subtitle, fontSize: 12 },
});
