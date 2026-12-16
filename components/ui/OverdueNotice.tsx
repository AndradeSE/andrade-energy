import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { invoiceDisplayStatus } from "../../services/invoice-display-status";

export type Bill = Parameters<typeof invoiceDisplayStatus>[0] & {
  id: string;
  valor_total?: number | string | null;
  valor_total_unificado?: number | string | null;
};

export function OverdueNotice({ bills, hidden = false }: { bills: Bill[]; hidden?: boolean }) {
  const overdue = bills.filter(b => {
    const value = b.valor_total_unificado ?? b.valor_total;
    return b.status !== "PAGA_CEMIG" && (value == null || value === "" || Number(value) !== 0)
      && invoiceDisplayStatus(b).vencida;
  });
  if (!overdue.length) return null;

  const single = overdue.length === 1;
  const values = overdue.map(b => b.valor_total_unificado ?? b.valor_total);
  const complete = values.every(v => v != null && String(v).trim() && Number.isFinite(Number(v)));
  const cents = values.reduce<number>((sum, v) => sum + Math.round(Number(v) * 100), 0);
  const amount = complete ? (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
  const title = single ? "1 fatura vencida" : overdue.length + " faturas vencidas";
  const detail = hidden ? "•••••" : amount;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, detail, "Ver detalhes"].filter(Boolean).join(". ")}
      onPress={() => single ? router.push(("/faturas/" + overdue[0].id) as `/faturas/${string}`)
        : router.push({ pathname: "/(tabs)/faturas", params: { solarFiltro: "vencidas" } })}
      style={({ pressed }) => [styles.strip, pressed && { backgroundColor: "#FFFFFF15" }]}>
      <Ionicons name="alert-circle-outline" size={19} color="#FFD451" />
      <Text style={styles.title}>{title}{detail ? " · " + detail : ""}</Text>
      <Ionicons name="chevron-forward" size={17} color="#FFFFFFCC" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46,
    marginTop: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#FFFFFF38" },
  title: { flex: 1, fontSize: 14, fontWeight: "600", color: "white" },
});
