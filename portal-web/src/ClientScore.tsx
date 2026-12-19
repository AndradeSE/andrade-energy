import { useMemo } from "react";
import { analysis, paymentScore, today } from "./annual";

export function useClientScores(rows?: Record<string, unknown>[]) {
  const year = Number(today().slice(0, 4));
  return useMemo(() => {
    const profiles = rows ? analysis(rows, year, "").clients : [];
    const byId = new Map(profiles.map((p) => [p.key, p]));
    return (id: unknown) => {
      const profile = byId.get("C" + String(id));
      const rating = paymentScore(
        profile ?? { known: 0, delayed: 0, overdue: 0 },
      );
      return { ...rating, profile, year, available: !!rows };
    };
  }, [rows, year]);
}

export function ClientScore({
  info,
  expanded = false,
  masked,
}: {
  info: ReturnType<ReturnType<typeof useClientScores>>;
  expanded?: boolean;
  masked: boolean;
}) {
  const { score, label, year, profile, available, base } = info;
  const text = masked
    ? "••••"
    : !available
      ? "Indisponível"
      : score === null
        ? label
        : score + "/100 · " + label;
  return (
    <div
      className="clientScore19"
      data-expanded={expanded}
      title={"Pontualidade em " + year + " na usina selecionada"}
    >
      {expanded && <strong>Score de pontualidade · {year}</strong>}
      <span>{text}</span>
      {expanded && !masked && available && (
        <small>
          {profile && base
            ? profile.known -
              profile.delayed +
              " em dia de " +
              base +
              " avaliadas · " +
              profile.delayed +
              " pagas com atraso · " +
              profile.overdue +
              " vencidas em aberto"
            : "Nenhuma fatura avaliável nesta usina no ano selecionado."}
        </small>
      )}
    </div>
  );
}
