import { useState, useMemo } from "react";
import { View, Text } from "react-native";
import {
  TouchableOpacity,
  TextInput,
} from "./assistant/AssistantNativeControls";
import { Button, Card } from "./ui";
import { useQuery } from "@tanstack/react-query";
import { listarFaturas } from "../services/faturas.service";
import { analysis, today, money, paymentScore } from "./annual";
export default function AnnualReport({
  plant,
  owner,
}: {
  plant: string;
  owner: string;
}) {
  const [mode, pick] = useState(0);
  const [month, setMonth] = useState(-1);
  const [open, O] = useState(false),
    [year, Y] = useState(+today().slice(0, 4)),
    [scope, S] = useState(""),
    [search, Q] = useState("");
  const q = useQuery({
    queryKey: ["annual", owner, plant],
    queryFn: () => listarFaturas(undefined, undefined, plant),
    enabled: !!(open && plant && owner),
  });
  const a = useMemo(
    () => analysis(q.data || [], year, scope),
    [q.data, year, scope],
  );
  const values = (m: (typeof a.monthly)[number]) =>
    mode === 2
      ? [m.known - m.delayed, m.delayed]
      : mode === 1
        ? [m.billed, m.cash]
        : [m.settled, m.billed - m.settled];
  const max = Math.max(1, ...a.monthly.flatMap(values));
  if (!plant || !owner) return null;
  return (
    <Card>
      <Button
        title={open ? "Recolher análises" : "Análises e fechamento anual"}
        onPress={() => O(!open)}
      />
      {open &&
        (q.isError ? (
          <Button title="Tentar novamente" onPress={() => void q.refetch()} />
        ) : !q.data ? (
          <Text>Carregando…</Text>
        ) : (
          <View style={{ gap: 14, paddingTop: 16 }}>
            {[
              "Análise financeira",
              "Fechamento anual",
              "Comportamento financeiro",
            ].map((title, i) => (
              <Button
                key={title}
                title={title}
                variant={mode === i ? "primary" : "secondary"}
                onPress={() => {
                  pick(i);
                  setMonth(-1);
                }}
              />
            ))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {[...new Set([...a.years, year])].map((y) => (
                <Button
                  key={y}
                  variant={year === y ? "primary" : "secondary"}
                  title={String(y)}
                  onPress={() => Y(y)}
                />
              ))}
            </View>
            <TextInput
              placeholder="Buscar cliente ou UC"
              value={search}
              onChangeText={Q}
            />
            {search.trim()
              ? a.groups
                  .filter(([, n]) =>
                    n.toLowerCase().includes(search.trim().toLowerCase()),
                  )
                  .slice(0, 10)
                  .map(([id, n]) => (
                    <TouchableOpacity
                      key={id}
                      onPress={() => {
                        S(id);
                        Q("");
                      }}
                    >
                      <Text style={{ paddingVertical: 10 }}>{n}</Text>
                    </TouchableOpacity>
                  ))
              : null}
            <Button
              variant="secondary"
              title={
                scope
                  ? (a.groups.find(([id]) => id === scope)?.[1] ||
                      "Limpar filtro") + " ×"
                  : "Toda a usina"
              }
              onPress={() => S("")}
            />
            {mode === 2 ? (
              <>
                <Text style={{ fontWeight: "800" }}>
                  Score por cliente · {year}
                </Text>
                <Text>
                  De 0 a 100. Percentual pago em dia entre pagamentos com datas
                  completas e vencidas em aberto.
                </Text>
                {a.clients.map((c) => {
                  const r = paymentScore(c);
                  return (
                    <TouchableOpacity
                      key={c.key}
                      onPress={() => S(c.key)}
                      style={{
                        paddingVertical: 10,
                        borderBottomColor: "#728b8644",
                        borderBottomWidth: 1,
                      }}
                    >
                      <Text style={{ fontWeight: "700" }}>
                        {c.name} ·{" "}
                        {r.score === null
                          ? r.label
                          : r.score + "/100 · " + r.label}
                      </Text>
                      <Text>
                        {c.known - c.delayed} em dia de {r.base} avaliadas ·{" "}
                        {c.overdue} vencidas
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <Text>{a.behavior}</Text>
              </>
            ) : (
              a.indicators.map(([k, v]) => (
                <Text key={k}>
                  {k} · <Text style={{ fontWeight: "700" }}>{money(v)}</Text>
                </Text>
              ))
            )}
            <Text style={{ fontWeight: "700" }}>
              {mode === 2
                ? "Em dia / Com atraso"
                : mode === 1
                  ? "Faturado / Recebido no mês"
                  : "Quitado / Em aberto"}
            </Text>
            {a.monthly.map((m, i) => (
              <TouchableOpacity
                key={m.name}
                onPress={() => setMonth(month === i ? -1 : i)}
                style={{ gap: 4, paddingVertical: 5 }}
              >
                <Text>
                  {m.name} ·{" "}
                  {values(m)
                    .map((n) => (mode === 2 ? String(n) : money(n)))
                    .join(" / ")}
                </Text>
                {values(m).map((n, j) => (
                  <View
                    key={j}
                    style={{
                      width: ((100 * n) / max + "%") as `${number}%`,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: j ? "#589ade" : "#07956f",
                    }}
                  />
                ))}
                {month === i && (
                  <Text>
                    {m.count} faturas · {m.overdue} vencidas ·{" "}
                    {m.delayed
                      ? "Atraso médio de " +
                        (m.days / m.delayed).toFixed(1) +
                        " dias"
                      : "Sem atrasos pagos"}
                  </Text>
                )}
              </TouchableOpacity>
            ))}{" "}
            <Text>{a.note}</Text>
            <Button
              title="Atualizar análise"
              onPress={() => void q.refetch()}
            />
          </View>
        ))}
    </Card>
  );
}
