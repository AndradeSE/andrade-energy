import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { TouchableOpacity } from "../assistant/AssistantNativeControls";
import { Card } from "../ui";
import { Colors } from "../../theme";
import { invoiceDisplayStatus } from "../../services/invoice-display-status";
import { invoiceReferencePeriod as ref } from "../../utils/uc-energy-balance";
const valid = (x: unknown) =>
  x != null && x !== "" && Number.isFinite(Number(x));
const br = (x: unknown) =>
  valid(x)
    ? Number(x).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : "—";
const index = (n: number) => Math.floor(n / 100) * 12 + (n % 100);
const month = (n: number) =>
  String(n % 100).padStart(2, "0") + "/" + Math.floor(n / 100);
export default function MonthlyAccounts({
  rows,
  period,
}: {
  rows: any[];
  period: number;
}) {
  const [span, set] = useState(6);
  const [compare, toggle] = useState(false);
  const [selected, choose] = useState(period);
  const bills = rows
    .filter(
      (r) =>
        ref(r.referencia) > 0 &&
        ref(r.referencia) <= period &&
        !/CANCEL|ANEXADA|CADASTRO|EXCLUIDA|RASCUNHO|ESTORN|REFUND/i.test(
          r.status,
        ),
    )
    .sort((a, b) => ref(b.referencia) - ref(a.referencia));
  if (!bills.length) return null;
  const current = bills.find((r) => ref(r.referencia) === selected);
  const previous = bills.find(
    (r) => index(ref(r.referencia)) === index(selected) - 1,
  );
  const points = bills
    .filter((r) => index(period) - index(ref(r.referencia)) < span)
    .map((r) => {
      const total = r.valor_total_unificado ?? r.valor_total;
      const before = r.valor_referencia_sem_andrade;
      const savings =
        r.economia_real ??
        (valid(before) && valid(total) ? Number(before) - Number(total) : null);
      return {
        period: ref(r.referencia),
        values: compare ? [before, total] : [savings],
      };
    })
    .filter((p) => p.values.every(valid))
    .reverse();
  const max = Math.max(
    1,
    ...points.flatMap((p) => p.values.map((n) => Math.abs(Number(n)))),
  );
  const option = (label: string, active: boolean, click: () => void) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={click}
      style={{
        padding: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#218b7a",
        backgroundColor: active ? "#00634f" : Colors.surface,
      }}
    >
      <Text
        style={{ fontWeight: "700", color: active ? "white" : Colors.text }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
  const title = {
    fontSize: 18,
    fontWeight: "800" as const,
    color: Colors.text,
  };
  return (
    <Card>
      <View style={{ gap: 14 }}>
        <Text style={title}>
          {compare ? "Sem Andrade / Com Andrade" : "Economia mensal"}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {option("6 meses", span === 6, () => set(6))}
          {option("12 meses", span === 12, () => set(12))}
          {option(compare ? "Ver economia" : "Comparar contas", compare, () =>
            toggle(!compare),
          )}
        </View>
        {!points.length && (
          <Text style={{ color: Colors.subtitle }}>
            Sem dados para comparar neste período.
          </Text>
        )}
        {points.map((p, i) => (
          <TouchableOpacity
            key={i}
            onPress={() => choose(p.period)}
            style={{ gap: 6 }}
          >
            <Text
              style={{
                color: Colors.text,
                fontWeight: p.period === selected ? "800" : "500",
              }}
            >
              {month(p.period)} · {p.values.map(br).join(" / ")}
            </Text>
            {p.values.map((v, j) => (
              <View
                key={j}
                style={{
                  height: 8,
                  borderRadius: 6,
                  backgroundColor: compare && !j ? "#589ade" : "#0aab80",
                  width: ((Math.abs(Number(v)) * 100) / max +
                    "%") as `${number}%`,
                }}
              />
            ))}
          </TouchableOpacity>
        ))}
        {current && (
          <View style={{ gap: 8 }}>
            <Text style={title}>Resumo de {month(selected)}</Text>
            {(
              [
                ["Economia", "economia_real"],
                ["Consumo", "consumo_kwh"],
                ["Compensada", "energia_compensada"],
                ["Créditos", "saldo_atual"],
              ] as const
            ).map(([label, key]) => {
              const n =
                  current[key] ??
                  (key === "consumo_kwh" ? current.consumo : null),
                prior =
                  previous?.[key] ??
                  (key === "consumo_kwh" ? previous?.consumo : null);
              return (
                <View
                  key={key}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 6,
                  }}
                >
                  <Text style={{ color: Colors.subtitle }}>{label}</Text>
                  <Text style={{ color: Colors.text, fontWeight: "700" }}>
                    {key === "economia_real"
                      ? br(n)
                      : valid(n)
                        ? Number(n).toLocaleString("pt-BR") + " kWh"
                        : "—"}
                    {valid(n) && Number(prior) > 0
                      ? " · " +
                        (Number(n) / Number(prior) - 1).toLocaleString(
                          "pt-BR",
                          {
                            style: "percent",
                            maximumFractionDigits: 1,
                            signDisplay: "exceptZero",
                          },
                        )
                      : ""}
                  </Text>
                </View>
              );
            })}
            <Text style={{ color: Colors.subtitle, fontSize: 12 }}>
              Toque no gráfico para mudar o mês. Variação sobre o mês anterior.
            </Text>
          </View>
        )}
        <Text style={title}>Últimas faturas</Text>
        {bills.slice(0, 3).map((r) => (
          <TouchableOpacity
            key={String(r.id)}
            onPress={() => router.push(("/faturas/" + r.id) as any)}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              paddingVertical: 10,
              borderTopWidth: 1,
              borderColor: "#80918d55",
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: Colors.text, fontWeight: "700" }}>
                {month(ref(r.referencia))}
              </Text>
              <Text style={{ color: Colors.subtitle }}>
                {invoiceDisplayStatus(r).label}
              </Text>
            </View>
            <Text style={{ fontWeight: "700", color: Colors.text }}>
              {br(r.valor_total_unificado ?? r.valor_total)} →
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </Card>
  );
}
