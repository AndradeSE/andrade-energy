import { useQuery } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import { IndicatorGradient } from "../ui/IndicatorGradient";
import { Radius, Spacing } from "../../theme";
import { useAuth } from "../../contexts/AuthContext";
import { listarFaturas } from "../../services/faturas.service";
import { descontoRealMedio, indicadoresUsina, moedaUsina, type DesempenhoUsina } from "../../utils/desempenho-usina";

export function DesempenhoUsinaCard({ dados, usinaId }: { dados: DesempenhoUsina; usinaId?: string }) {
  const { usuario } = useAuth();
  // Mesma consulta das faturas vencidas da Home, para não buscar duas vezes.
  const faturas = useQuery({
    queryKey: ["home-faturas-vencidas", usuario?.id, usinaId],
    enabled: Boolean(usinaId),
    queryFn: () => listarFaturas(undefined, undefined, usinaId!),
  });
  const descontoReal = descontoRealMedio(faturas.data ?? []);
  const progresso = dados.investimento != null && dados.investimento > 0
    ? Math.max(0, dados.recebidoHistorico / dados.investimento * 100)
    : null;

  return <View style={styles.card}>
    <IndicatorGradient radius={Radius.xl} />
    <Text style={styles.title}>Desempenho financeiro da usina</Text>
    <View style={styles.grid}>
      {indicadoresUsina(dados, descontoReal).map(([label, valor]) => <View key={label} style={styles.metric}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{valor}</Text>
      </View>)}
    </View>
    <View style={styles.section}>
      <Text style={styles.heading}>Recuperação bruta do investimento</Text>
      <Text style={styles.label}>{progresso == null ? "Informe o investimento no cadastro da usina." : `${progresso.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% recebido em relação ao investimento.`}</Text>
      {progresso != null && <View style={[styles.track, styles.investmentTrack]} accessibilityRole="progressbar"
        accessibilityLabel="Recuperação bruta do investimento" accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(100, progresso)) }}>
        <View style={[styles.bar, { width: `${Math.min(100, progresso)}%`, backgroundColor: "#F5D77D" }]} />
      </View>}
      <Text style={styles.label}>O payback líquido depende do fluxo de caixa e dos custos operacionais.</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.xl, overflow: "hidden", padding: Spacing.lg, gap: Spacing.md },
  title: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heading: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  label: { color: "#E1F5E9", fontSize: 13, lineHeight: 18 },
  value: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  metric: { flexBasis: "45%", flexGrow: 1, gap: 4, padding: Spacing.sm, borderRadius: Radius.md, backgroundColor: "#FFFFFF19" },
  section: { gap: Spacing.sm, paddingTop: Spacing.md, borderTopWidth: 1, borderTopColor: "#FFFFFF45" },
  track: { height: 7, borderRadius: 4, backgroundColor: "#FFFFFF30", overflow: "hidden" },
  investmentTrack: { height: 11, borderRadius: 6 },
  bar: { height: "100%", borderRadius: 4 },
});
