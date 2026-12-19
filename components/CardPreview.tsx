import { Text, View, StyleSheet } from "react-native";
import { Button } from "./ui";
import { TouchableOpacity } from "./assistant/AssistantNativeControls";
import api from "../config/api";
import { useCardCheckout } from "./useCardCheckout";
export default function CardPreview({
  id,
  onPaid,
}: {
  id: string;
  onPaid: () => void;
}) {
  const c = useCardCheckout(
    async (body) =>
      (
        await api.post(
          "/faturas/" + encodeURIComponent(id) + "/cartao-teste",
          body,
          { timeout: 60000 },
        )
      ).data,
    onPaid,
  );
  const visa = c.brand === "visa";
  return (
    <View style={s.panel}>
      <View style={s.row}>
        <Text style={s.bold}>Cartão de crédito</Text>
        <Text style={s.badge}>TESTE · ASAAS</Text>
      </View>
      {c.state === "paid" ? (
        <Text>Pagamento de teste confirmado</Text>
      ) : (
        <>
          <View style={s.card}>
            <View style={s.row}>
              <Text style={s.white}>ANDRADE ENERGY</Text>
              <Text style={s.white}>{visa ? "VISA" : "Mastercard"}</Text>
            </View>
            <Text style={[s.white, { fontSize: 19 }]}>
              •••• •••• •••• {visa ? "2220" : "8275"}
            </Text>
            <View style={s.row}>
              <Text style={s.white}>CLIENTE TESTE</Text>
              <Text style={s.white}>12/31</Text>
            </View>
          </View>
          <Text style={s.bold}>Cartão fictício</Text>
          <View style={s.row}>
            {["visa", "mastercard"].map((b) => (
              <TouchableOpacity
                key={b}
                accessibilityRole="radio"
                accessibilityState={{ checked: c.brand === b }}
                disabled={c.busy || c.state === "status"}
                style={[s.option, c.brand === b && s.selected]}
                onPress={() => c.choose(b)}
              >
                <Text>
                  {b === "visa" ? "Visa • 2220" : "Mastercard • 8275"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={s.row}>
            <Button
              title="−"
              disabled={c.disabled || c.count === 1}
              onPress={() => c.change(c.count - 1)}
            />
            <Text>{c.count === 1 ? "À vista" : c.count + " parcelas"}</Text>
            <Button
              title="+"
              disabled={c.disabled || c.count === 12}
              onPress={() => c.change(c.count + 1)}
            />
          </View>
          {c.items.map(([k, v]) => (
            <View key={k} style={s.row}>
              <Text>{k}</Text>
              <Text style={s.bold}>{v}</Text>
            </View>
          ))}
          {c.price && <Text style={s.bold}>{c.split}</Text>}
          <Text>{c.note}</Text>
          {!!c.error && <Text accessibilityLiveRegion="polite">{c.error}</Text>}
          <Button title={c.title} onPress={c.run} disabled={c.busy} />
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  panel: { gap: 14, paddingVertical: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  card: { padding: 18, gap: 22, backgroundColor: "#064b40", borderRadius: 18 },
  white: { fontWeight: "700", color: "#fff", fontSize: 13 },
  bold: { fontWeight: "700", fontSize: 16 },
  badge: {
    backgroundColor: "#caffac",
    color: "#103532",
    padding: 6,
    borderRadius: 14,
    fontSize: 11,
    fontWeight: "700",
  },
  option: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: "#70938d",
    borderRadius: 12,
    padding: 10,
    justifyContent: "center",
    flexGrow: 1,
  },
  selected: {
    backgroundColor: "#00997722",
    borderColor: "#009977",
    borderWidth: 2,
  },
});
