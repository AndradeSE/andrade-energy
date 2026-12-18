import { Text, View } from "react-native";
import { LinearGradient as BarGradient } from "expo-linear-gradient";

type Barra = { label: string; value: number | null };

type Props = {
  title: string;
  /** Valor em destaque no canto (total do período, último mês etc.). */
  total?: string;
  subtitle?: string;
  barras: Barra[];
  /** Topo da escala; sem ele, arredonda o maior valor para cima. */
  teto?: number;
  format: (n: number) => string;
  /** Linha tracejada de referência, como a média mensal da usina. */
  reference?: { value: number; label: string };
  emptyText?: string;
};

// Arredonda para um topo "bonito" (1, 2, 2,5 ou 5 vezes uma potência de 10).
function tetoBonito(max: number) {
  if (!(max > 0)) return 5;
  const potencia = 10 ** Math.floor(Math.log10(max));
  const passo = [1, 2, 2.5, 5, 10].find(m => m * potencia >= max) ?? 10;
  return passo * potencia;
}

// Padrão único de gráfico mensal dos apps (o mesmo da Geração mensal da Início).
export default function MonthlyBars({ title, total, subtitle, barras, teto, format, reference, emptyText = "Sem histórico disponível" }: Props) {
  const referencia = reference && Number.isFinite(reference.value) && reference.value > 0 ? reference : undefined;
  const topo = teto ?? tetoBonito(Math.max(0, ...barras.map(b => b.value ?? 0), referencia?.value ?? 0));
  const muitas = barras.length > 6;
  return (
    <View style={{ borderWidth: 1, borderColor: "#DDE7E1", borderRadius: 16, overflow: "hidden", elevation: 2, backgroundColor: "white", padding: 10, marginBottom: 13 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", marginBottom: subtitle ? 2 : 10 }}>
        <Text style={{ fontWeight: "800", fontSize: 16, color: "#002F24" }}>{title}</Text>
        {total ? <Text style={{ color: "#00653F", fontSize: 15, fontWeight: "800" }}>{total}</Text> : null}
      </View>
      {subtitle ? <Text style={{ marginBottom: 8, color: "#476259", fontSize: 12 }}>{subtitle}</Text> : null}
      {barras.length ? <View style={{ height: 108, marginTop: 4, overflow: "hidden" }}>
        {[0, 1, 2, 3, 4, 5].map(i => <View key={i} style={{ position: "absolute", top: i * 16, left: 0, right: 0, flexDirection: "row", alignItems: "center" }}>
          <Text numberOfLines={1} style={{ width: 40, fontSize: 9, color: "#35534A" }}>{(topo * (5 - i) / 5).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</Text>
          <View style={{ flex: 1, height: 0.6, backgroundColor: "#DDE5E1" }} />
        </View>)}
        {referencia ? <View pointerEvents="none" style={{ position: "absolute", left: 40, right: 0, top: 86 - 80 * referencia.value / topo, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: "#C77D00" }} /> : null}
        <View style={{ flexDirection: "row", gap: muitas ? 4 : 8, alignItems: "flex-end", height: 102, marginLeft: 40, paddingHorizontal: muitas ? 4 : 10 }}>
          {barras.map((it, i) => <View key={i} accessible accessibilityLabel={it.label + " " + (it.value == null ? "sem leitura" : format(it.value))} style={{ flex: 1, alignItems: "center", gap: 4 }}>
            {it.value == null ? <Text style={{ color: "#70877E" }}>—</Text> : <BarGradient colors={i === barras.length - 1 ? ["#128D50", "#28AA73"] : ["#A7E7B2", "#59C98B"]} style={{ width: "98%", maxWidth: 40, borderTopLeftRadius: 5, borderTopRightRadius: 5, height: Math.max(1, 80 * Math.max(0, it.value) / topo) }} />}
            <Text numberOfLines={1} style={{ fontSize: muitas ? 9 : 10, height: 13 }}>{it.label.slice(0, 3)}</Text>
          </View>)}
        </View>
      </View> : <Text>{emptyText}</Text>}
      {barras.length && referencia ? <Text style={{ marginTop: 6, fontSize: 12, color: "#8A5A00", fontWeight: "700" }}>- - -  {referencia.label}: {format(referencia.value)}</Text> : null}
    </View>
  );
}
