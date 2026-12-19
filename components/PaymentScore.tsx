import React, { useMemo } from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { analysis, paymentScore, today } from "./annual";
import { listarFaturas } from "../services/faturas.service";
import { useAuth } from "../contexts/AuthContext";
import { Colors } from "../theme";

export function usePaymentScores() {
  const { user, usinaSelecionada } = useAuth();
  const plant = String(usinaSelecionada?.id ?? user?.usina_id ?? "");
  const owner = String(user?.id ?? "");
  const enabled = !!(
    plant &&
    owner &&
    !String(user?.papel_empresa || "").startsWith("COLABORADOR")
  );
  const q = useQuery({
    queryKey: ["annual", owner, plant],
    enabled,
    queryFn: () => listarFaturas(undefined, undefined, plant),
  });
  const year = Number(today().slice(0, 4));
  const profiles = useMemo(
    () =>
      new Map(analysis(q.data || [], year, "").clients.map((c) => [c.key, c])),
    [q.data, year],
  );
  return (id: unknown, expanded = false) => {
    if (!enabled) return null;
    const p = profiles.get("C" + id);
    const r = paymentScore(p ?? { known: 0, delayed: 0, overdue: 0 });
    return (
      <View style={{ gap: 6, paddingVertical: 10 }}>
        <Text style={{ fontWeight: "700", color: Colors.text }}>
          Score {year} ·{" "}
          {q.isError
            ? "Indisponível"
            : !q.data
              ? "Consultando…"
              : r.score === null
                ? r.label
                : r.score + "/100 · " + r.label}
        </Text>
        {p && q.data && !q.isError && expanded && (
          <Text style={{ color: Colors.subtitle }}>
            {p.known - p.delayed} em dia de {r.base} avaliadas · {p.delayed} com
            atraso · {p.overdue} vencidas
          </Text>
        )}
      </View>
    );
  };
}
