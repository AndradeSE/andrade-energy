import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { IndicatorGradient } from "../ui/IndicatorGradient";
import { Radius, Spacing } from "../../theme";
import { indicadoresUsina, moedaUsina, type DesempenhoUsina } from "../../utils/desempenho-usina";

export function DesempenhoUsinaCard({ dados }: { dados: DesempenhoUsina }) {
  const [competenciaSelecionada, selecionarCompetencia] = useState<string>();
  const [seletorAberto, setSeletorAberto] = useState(false);
  const atual = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "America/Sao_Paulo" })
    .formatToParts(new Date());
  const competenciaAtual = `${atual.find(parte => parte.type === "year")?.value}-${atual.find(parte => parte.type === "month")?.value}`;
  const anteriores = dados.historico.filter(mes => mes.competencia < competenciaAtual)
    .sort((a, b) => b.competencia.localeCompare(a.competencia));
  const mes = anteriores.find(item => item.competencia === competenciaSelecionada) ?? {
    competencia: competenciaAtual, faturado: dados.faturadoMes, recebido: dados.recebidoMes,
  };
  const maior = Math.max(1, mes.faturado, mes.recebido);
  const progresso = dados.investimento != null && dados.investimento > 0
    ? Math.max(0, dados.recebidoHistorico / dados.investimento * 100)
    : null;
  function escolher(competencia?: string) {
    selecionarCompetencia(competencia);
    setSeletorAberto(false);
  }

  return <View style={styles.card}>
    <IndicatorGradient radius={Radius.xl} />
    <Text style={styles.title}>Desempenho financeiro da usina</Text>
    <View style={styles.grid}>
      {indicadoresUsina(dados).map(([label, valor]) => <View key={label} style={styles.metric}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{valor}</Text>
      </View>)}
    </View>
    <View style={styles.section}>
      <Text style={styles.heading}>Faturado e recebido por competência</Text>
      <View style={styles.month}>
        <View style={styles.monthHeader}>
          <Text style={styles.heading}>{formatarCompetencia(mes.competencia)}</Text>
          {!!anteriores.length && <Pressable accessibilityRole="button" accessibilityState={{ expanded: seletorAberto }}
            onPress={() => setSeletorAberto(aberto => !aberto)} style={styles.monthButton}>
            <Text style={styles.heading}>Selecionar mês</Text>
          </Pressable>}
        </View>
        {seletorAberto && !!anteriores.length && <View style={styles.grid}>
          {[competenciaAtual, ...anteriores.map(item => item.competencia)].map(competencia =>
            <Pressable key={competencia} accessibilityRole="button" accessibilityState={{ selected: mes.competencia === competencia }}
              onPress={() => escolher(competencia === competenciaAtual ? undefined : competencia)} style={styles.monthButton}>
              <Text style={styles.label}>{competencia === competenciaAtual ? "Mês atual" : formatarCompetencia(competencia)}</Text>
            </Pressable>)}
        </View>}
        <View style={styles.grid}>
          {([{ label: "Faturado", value: mes.faturado, color: "#C5EBD8" }, { label: "Recebido", value: mes.recebido, color: "#F5D77D" }]).map(serie => <View key={serie.label} style={styles.series}>
            <Text style={styles.label}>{serie.label}</Text>
            <Text style={styles.value}>{moedaUsina(serie.value)}</Text>
            <View style={styles.track}>
              <View style={[styles.bar, { width: `${100 * serie.value / maior}%`, backgroundColor: serie.color }]} />
            </View>
          </View>)}
        </View>
      </View>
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

const formatarCompetencia = (competencia: string) => competencia.split("-").reverse().join("/");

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
  monthHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  monthButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: Spacing.sm, borderRadius: Radius.md, backgroundColor: "#FFFFFF26" },
  series: { flex: 1, minWidth: 0, gap: 4 },
  track: { height: 7, borderRadius: 4, backgroundColor: "#FFFFFF30", overflow: "hidden" },
  investmentTrack: { height: 11, borderRadius: 6 },
  bar: { height: "100%", borderRadius: 4 },
});
