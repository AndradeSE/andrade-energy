import { useState, useMemo } from "react";
import { View, Text } from "react-native";
import {
  TouchableOpacity,
  TextInput,
} from "./assistant/AssistantNativeControls";
import { Button, Card } from "./ui";
import { useQuery } from "@tanstack/react-query";
import { listarFaturas } from "../services/faturas.service";
import { analysis, today, money } from "./annual";
export default function AnnualReport({
  plant,
  owner,
}: {
  plant: string;
  owner: string;
}) {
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
  if (!plant || !owner) return null;
  return (
    <Card>
      <Button
        title={open ? "Recolher análise" : "Análise e fechamento anual"}
        onPress={() => O(!open)}
      />
      {open &&
        (q.isError ? (
          <Button title="Tentar novamente" onPress={() => void q.refetch()} />
        ) : !q.data ? (
          <Text>Carregando…</Text>
        ) : (
          <View style={{ gap: 14, paddingTop: 16 }}>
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
            {a.indicators.map(([k, v]) => (
              <Text key={k}>
                {k} <Text style={{ fontWeight: "700" }}>{money(v)}</Text>
              </Text>
            ))}
            <Text style={{ fontWeight: "700" }}>
              Histórico de pagamento · {a.count} faturas
            </Text>
            <Text>{a.behavior}</Text>
            <Text>Faturado · Quitado · Pagamentos no mês</Text>
            {a.monthly.map((m) => (
              <Text key={m.name}>
                {m.name} {[m.billed, m.settled, m.cash].map(money).join(" · ")}
              </Text>
            ))}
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
