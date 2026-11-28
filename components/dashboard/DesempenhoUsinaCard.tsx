import { StyleSheet, Text, View } from "react-native";
import { IndicatorGradient } from "../ui/IndicatorGradient";
import { Radius, Spacing } from "../../theme";
import { indicadoresUsina, moedaUsina, type DesempenhoUsina } from "../../utils/desempenho-usina";

export function DesempenhoUsinaCard({ dados }: { dados: DesempenhoUsina }) {
  const maior = Math.max(1, ...dados.historico.map(mes => Math.max(mes.faturado, mes.recebido)));
  const progresso = dados.investimento ? dados.recebidoHistorico / dados.investimento * 100 : null;

  return <View style={styles.card}>
    <IndicatorGradient radius={Radius.xl} />
    <Text style={styles.title}>Desempenho financeiro da usina</Text>
    <View style={styles.grid}>
      {indicadoresUsina(dados).map(([label, valor]) => <View key={label} style={styles.metric}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{valor}</Text>
      </View>)}
    </View>
    {!!dados.historico.length && <View style={styles.section}>
      <Text style={styles.heading}>Faturado e recebido por competência</Text>
      {dados.historico.map(mes => <View key={mes.competencia} style={styles.month}>
        <Text style={styles.heading}>{mes.competencia.split("-").reverse().join("/")}</Text>
        <View style={styles.grid}>
          {([{ label: "Faturado", value: mes.faturado, color: "#C5EBD8" }, { label: "Recebido", value: mes.recebido, color: "#F5D77D" }]).map(serie => <View key={serie.label} style={styles.series}>
            <Text style={styles.label}>{serie.label}</Text>
            <Text style={styles.value}>{moedaUsina(serie.value)}</Text>
            <View style={styles.track}>
              <View style={[styles.bar, { width: `${100 * serie.value / maior}%`, backgroundColor: serie.color }]} />
            </View>
          </View>)}
        </View>
      </View>)}
    </View>}
    <View style={styles.section}>
      <Text style={styles.heading}>Recuperação bruta do investimento</Text>
      <Text style={styles.label}>{progresso == null ? "Informe o investimento no cadastro da usina." : `${progresso.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% recebido em relação ao investimento.`}</Text>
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
  month: { gap: 6 },
  series: { flex: 1, minWidth: 0, gap: 4 },
  track: { height: 7, borderRadius: 4, backgroundColor: "#FFFFFF30", overflow: "hidden" },
  bar: { height: "100%", borderRadius: 4 },
});
