import { useState } from "react";
import type { DesempenhoUsina } from "../../utils/desempenho-usina";
import { IndicatorGradient } from "../ui/IndicatorGradient";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Radius, Shadows, Spacing, Typography } from "../../theme";

type Props = { previsto: number; recebido: number; competencia?: string; desempenho?: DesempenhoUsina; saldoDisponivel?: number; onAbrirFinanceiro?: () => void };

function formatarMoeda(valor: number) {
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function RevenueChart({ previsto, recebido, competencia, desempenho, saldoDisponivel, onAbrirFinanceiro }: Props) {
  const [selecionada, selecionar] = useState<string>();
  const [aberto, setAberto] = useState(false);
  const partes = new Intl.DateTimeFormat("pt-BR", { year: "numeric", month: "2-digit", timeZone: "America/Sao_Paulo" }).formatToParts(new Date());
  const atual = partes.find(item => item.type === "year")?.value + "-" + partes.find(item => item.type === "month")?.value;
  // O cartão abre no mesmo mês do cabeçalho; o mês atual continua na lista.
  const inicial = String(competencia ?? "").replace(/^(\d{2})\/(\d{4})$/, "$2-$1");
  const escolhida = selecionada ?? inicial;
  const anteriores = (desempenho?.historico ?? []).filter(item => item.competencia !== atual);
  // Mês do cabeçalho sem faturamento no histórico: usa os valores que o próprio Início mostra.
  const mes = anteriores.find(item => item.competencia === escolhida)
    ?? (/^\d{4}-\d{2}$/.test(escolhida) && escolhida !== atual ? { competencia: escolhida, faturado: previsto, recebido } : undefined);
  const referencia = desempenho ? (mes?.competencia ?? atual).split("-").reverse().join("/") : competencia;
  const previstoSeguro = Math.max(0, Number(mes?.faturado ?? desempenho?.faturadoMes ?? previsto) || 0);
  const recebidoSeguro = Math.max(0, Number(mes?.recebido ?? desempenho?.recebidoMes ?? recebido) || 0);
  const percentual = previstoSeguro > 0 ? Math.min(100, recebidoSeguro / previstoSeguro * 100) : 0;
  const pendente = Math.max(0, previstoSeguro - recebidoSeguro);

  return (
    <View style={styles.card}><IndicatorGradient radius={Radius.xl} />
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>{desempenho ? "RECEITA DA USINA" : "RECEITA DA COMPETÊNCIA"}{referencia ? ` · ${referencia}` : ""}</Text>
          <Text style={styles.title}>Evolução dos recebimentos</Text>
        </View>
        <View style={styles.icon}><Ionicons name="stats-chart" size={21} color="#F6CC32" /></View>
      </View>
      {(anteriores.length > 0 || mes) && <View style={styles.monthOptions}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} style={styles.monthButton} onPress={() => setAberto(value => !value)}>
          <Text style={styles.monthLabel}>Selecionar competência</Text>
        </Pressable>
        {aberto && [atual, ...anteriores.map(item => item.competencia).reverse()].map(item => (
          <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === (mes?.competencia ?? atual) }} style={styles.monthButton} onPress={() => { selecionar(item); setAberto(false); }}>
            <Text style={styles.monthLabel}>{item.split("-").reverse().join("/")}</Text>
          </Pressable>
        ))}
      </View>}
      <View style={styles.heroRow}>
        <View>
          <Text style={styles.heroLabel}>{desempenho ? "Recebido pela usina" : "Recebido até agora"}</Text>
          <Text style={styles.heroValue}>{formatarMoeda(recebidoSeguro)}</Text>
        </View>
        <View style={styles.percentBadge}><Text style={styles.percentText}>{percentual.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</Text></View>
      </View>
      <View style={styles.track}>
        <View style={[styles.progress, { width: `${percentual}%` }]} />
        {percentual > 0 ? <View style={[styles.glow, { left: `${Math.max(0, percentual - 1)}%` }]} /> : null}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.dot, styles.pendingDot]} /><View><Text style={styles.legendLabel}>A receber</Text><Text style={styles.legendValue}>{formatarMoeda(pendente)}</Text></View></View>
      </View>
      {desempenho ? <Text style={styles.scope}>Conta só a parte da usina. A parte da Cemig aparece no total cobrado dos clientes, em Operação.</Text> : null}
      {mes || Math.abs(previstoSeguro - Number(previsto || 0)) >= 0.01 ? <View style={styles.goal}><Ionicons name="flag-outline" size={15} color="#B9D8CC" /><Text style={styles.goalText}>Faturamento da competência: <Text style={styles.goalStrong}>{formatarMoeda(previstoSeguro)}</Text></Text></View> : null}
      {onAbrirFinanceiro ? <Pressable accessibilityRole="button" accessibilityLabel="Abrir o Financeiro" onPress={onAbrirFinanceiro} style={styles.wallet}>
        <View style={{ flex: 1 }}><Text style={styles.heroLabel}>Disponível para transferência</Text><Text style={styles.walletValue}>{formatarMoeda(Number(saldoDisponivel ?? 0))}</Text></View>
        <Text style={styles.monthLabel}>Financeiro</Text><Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
      </Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.xl, overflow: "hidden", padding: Spacing.lg, borderRadius: Radius.xl, backgroundColor: "#063E31", ...Shadows.card },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { color: "#86EFAC", fontSize: 12, fontWeight: "900", letterSpacing: 1.1 },
  title: { marginTop: 4, color: "#FFFFFF", fontSize: Typography.card, fontWeight: "900" },
  icon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: "rgba(255,255,255,.11)" },
  monthOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: Spacing.sm },
  monthButton: { backgroundColor: "#FFFFFF24", padding: 8, borderRadius: Radius.md },
  monthLabel: { color: "#FFF", fontWeight: "700" },
  heroRow: { marginTop: Spacing.xl, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  heroLabel: { color: "#B9D8CC", fontSize: Typography.small },
  heroValue: { marginTop: 4, color: "#FFFFFF", fontSize: 27, fontWeight: "900" },
  percentBadge: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: Radius.round, backgroundColor: "#F6CC32" },
  percentText: { color: "#153B2F", fontSize: Typography.small, fontWeight: "900" },
  track: { position: "relative", height: 12, marginTop: Spacing.lg, overflow: "hidden", borderRadius: Radius.round, backgroundColor: "rgba(255,255,255,.14)" },
  progress: { height: "100%", minWidth: 3, borderRadius: Radius.round, backgroundColor: "#22C875" },
  glow: { position: "absolute", top: 2, width: 8, height: 8, borderRadius: 4, backgroundColor: "#F6CC32" },
  legend: { flexDirection: "row", marginTop: Spacing.lg, paddingVertical: Spacing.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "rgba(255,255,255,.12)" },
  legendItem: { flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  pendingDot: { backgroundColor: "#F6CC32" },
  legendLabel: { color: "#A7CABE", fontSize: 12 },
  legendValue: { marginTop: 2, color: "#FFFFFF", fontSize: Typography.caption, fontWeight: "800" },
  scope: { marginTop: Spacing.sm, color: "#B9D8CC", fontSize: 12, lineHeight: 17 },
  wallet: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: Spacing.xs, marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1, borderColor: "rgba(255,255,255,.12)" },
  walletValue: { marginTop: 2, color: "#FFFFFF", fontSize: Typography.card, fontWeight: "900" },
  goal: { marginTop: Spacing.md, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  goalText: { color: "#B9D8CC", fontSize: Typography.small },
  goalStrong: { color: "#FFFFFF", fontWeight: "800" },
});
