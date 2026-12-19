import { useState } from "react";
import { View, Text, Linking } from "react-native";
import { Button } from "./ui";
import api from "../config/api";
const br = (n: number) =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export default function CardPreview({ id }: { id: string }) {
  const [count, N] = useState(1),
    [price, P] = useState<{ base: number; total: number; fee: number } | null>(
      null,
    ),
    [busy, B] = useState(false),
    [error, E] = useState("");
  async function run() {
    B(true);
    E("");
    try {
      const path = "/faturas/" + encodeURIComponent(id) + "/cartao-teste",
        body = { count, confirmTotal: price?.total };
      const data = (await api.post(path, body)).data;
      if (price) {
        if (!/^https:\/\/sandbox\.asaas\.com\//.test(data.url)) throw Error();
        await Linking.openURL(data.url);
      } else if (data?.count === count && data.base + data.fee === data.total)
        P(data);
      else throw Error();
    } catch {
      P(null);
      E("Simulação indisponível. Confira a fatura e o ambiente de testes.");
    } finally {
      B(false);
    }
  }
  const change = (n: number) => {
    N(n);
    P(null);
    E("");
  };
  const label = count === 1 ? "À vista" : count + " parcelas";
  const detail = price
    ? "Fatura " +
      br(price.base) +
      " · Taxas " +
      br(price.fee) +
      " · Total " +
      br(price.total) +
      (count > 1
        ? " · " +
          count +
          "× de aproximadamente " +
          br(Math.round(price.total / count))
        : "")
    : error;
  const title = busy
    ? "Aguarde…"
    : price
      ? "Confirmar teste no Asaas"
      : "Simular cartão de crédito";
  return (
    <View style={{ gap: 12, paddingVertical: 14 }}>
      <Text>Cartão · teste sem valor financeiro</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Button
          title="−"
          disabled={busy || count === 1}
          onPress={() => change(count - 1)}
        />
        <Text>{label}</Text>
        <Button
          title="+"
          disabled={busy || count === 12}
          onPress={() => change(count + 1)}
        />
      </View>
      {!!detail && <Text>{detail}</Text>}
      <Button title={title} disabled={busy} onPress={run} />
    </View>
  );
}
