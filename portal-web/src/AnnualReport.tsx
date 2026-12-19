import { useState, useMemo } from "react";
import { analysis, today, money } from "./annual";
export default function AnnualReport({
  rows,
  plant,
}: {
  rows: Record<string, unknown>[];
  plant: string;
}) {
  const [year, Y] = useState(+today().slice(0, 4)),
    [scope, S] = useState("");
  const a = useMemo(() => analysis(rows, year, scope), [rows, year, scope]);
  return (
    <details
      style={{ padding: 20, border: "1px solid #73968f", borderRadius: 18 }}
    >
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>
        Análise e fechamento anual · {plant}
      </summary>
      <div style={{ display: "grid", gap: 16, marginTop: 18 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <select
            aria-label="Ano"
            value={year}
            onChange={(e) => Y(+e.target.value)}
          >
            {[...new Set([...a.years, year])].map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
          <select
            style={{ maxWidth: "100%" }}
            aria-label="Cliente ou UC"
            value={scope}
            onChange={(e) => S(e.target.value)}
          >
            <option value="">Toda a usina</option>
            {a.groups.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div
          style={{
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fit,minmax(155px,1fr))",
          }}
        >
          {a.indicators.map(([k, v]) => (
            <div
              key={k}
              style={{ padding: 14, borderRadius: 14, background: "#159e801a" }}
            >
              {k}
              <br />
              <strong style={{ fontSize: 20 }}>{money(v)}</strong>
            </div>
          ))}
        </div>
        <strong>Histórico de pagamento · {a.count} faturas</strong>
        {a.behavior}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", textAlign: "right" }}>
            <thead>
              <tr>
                {["Mês", "Faturado", "Quitado", "Pagamentos no mês"].map(
                  (t) => (
                    <th key={t}>{t}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {a.monthly.map((m) => (
                <tr key={m.name}>
                  <td>{m.name}</td>
                  {[m.billed, m.settled, m.cash].map((n, i) => (
                    <td key={i} style={{ padding: 6, whiteSpace: "nowrap" }}>
                      {money(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>{a.note}</small>
      </div>
    </details>
  );
}
