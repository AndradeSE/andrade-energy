import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { invoiceDisplayStatus } from "../../services/invoice-display-status";

type Bill = Parameters<typeof invoiceDisplayStatus>[0] & {
  id: string;
  valor_total?: number | string | null;
  valor_total_unificado?: number | string | null;
};

export function OverdueNotice({ bills }: { bills: Bill[] }) {
  const overdue = bills.filter(b => {
    const value = b.valor_total_unificado ?? b.valor_total;
    return b.status !== "PAGA_CEMIG" && (value == null || value === "" || Number(value) !== 0)
      && invoiceDisplayStatus(b).vencida;
  });
  if (!overdue.length) return null;

  const single = overdue.length === 1;
  const date = single && /^(\d{4})-(\d{2})-(\d{2})/.exec(overdue[0].vencimento ?? "");
  const values = overdue.map(b => b.valor_total_unificado ?? b.valor_total);
  const complete = values.every(v => v != null && String(v).trim() && Number.isFinite(Number(v)));
  const cents = values.reduce<number>((sum, v) => sum + Math.round(Number(v) * 100), 0);
  const amount = complete ? (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
  const title = single ? "1 fatura vencida" : overdue.length + " faturas vencidas";
  const detail = [amount, date && "Venceu em " + date[3] + "/" + date[2] + "/" + date[1]].filter(Boolean).join(" · ");

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, detail, "Ver detalhes"].filter(Boolean).join(". ")}
      onPress={() => single ? router.push(("/faturas/" + overdue[0].id) as `/faturas/${string}`)
        : router.push({ pathname: "/(tabs)/faturas", params: { solarFiltro: "vencidas" } })}
      style={({ pressed }) => [styles.strip, pressed && { backgroundColor: "#FFE4DC" }]}>
      <Ionicons name="alert-circle-outline" size={20} color="#A13D2D" />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={17} color="#943625" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12,
    paddingVertical: 9, minHeight: 48, borderRadius: 12, backgroundColor: "#FFF5F1",
    borderWidth: 1, borderColor: "#F2D5CB", marginBottom: 12 },
  title: { fontSize: 14, fontWeight: "700", color: "#902F23" },
  detail: { fontSize: 12, color: "#774335", marginTop: 2 },
});
