import { useMemo, useState } from "react";
import { analysis, today, money } from "./annual";
import "./AnalysisPage.css";
export const analysisPages = [
  "Análise financeira",
  "Fechamento anual",
  "Comportamento financeiro",
];
type Month = ReturnType<typeof analysis>["monthly"][number];
function punctual(m: Pick<Month, "known" | "delayed">) {
  return m.known
    ? ((m.known - m.delayed) / m.known).toLocaleString("pt-BR", {
        style: "percent",
        maximumFractionDigits: 1,
      })
    : "—";
}
function delay(m: Pick<Month, "days" | "delayed">) {
  return m.delayed
    ? (m.days / m.delayed).toLocaleString("pt-BR", {
        maximumFractionDigits: 1,
      }) + " dias"
    : "—";
}
export default function AnalysisPage({
  rows,
  plant,
  page,
  masked,
}: {
  rows: Record<string, unknown>[];
  plant: string;
  page: string;
  masked: boolean;
}) {
  const [year, setYear] = useState(+today().slice(0, 4)),
    [scope, setScope] = useState(""),
    [month, select] = useState(-1);
  const all = useMemo(() => analysis(rows, year, ""), [rows, year]);
  const a = useMemo(
    () => (scope ? analysis(rows, year, scope) : all),
    [all, scope, rows, year],
  );
  const annual = page === analysisPages[1],
    behavior = page === analysisPages[2];
  const display = (v: string | number) => (masked ? "••••" : v);
  const stats = behavior
    ? [
        ["Pontualidade", punctual(a)],
        ["Pagas em dia", a.known - a.delayed],
        ["Pagas com atraso", a.delayed],
        ["Atraso médio", delay(a)],
        ["Vencidas em aberto", a.overdue],
      ]
    : a.indicators
        .filter(([k]) => annual || k !== "Pagamentos no ano")
        .map(([k, v]) => [k, money(v)]);
  const values = (m: Month) =>
    behavior
      ? [m.known - m.delayed, m.delayed]
      : annual
        ? [m.billed, m.cash]
        : [m.settled, m.billed - m.settled];
  const max = Math.max(1, ...a.monthly.flatMap(values));
  const labels = behavior
    ? ["Em dia", "Com atraso"]
    : annual
      ? ["Faturado", "Recebido no mês"]
      : ["Quitado", "Em aberto"];
  const selected = a.monthly[month];
  const columns = behavior
    ? [
        "Faturas",
        "Em dia",
        "Com atraso",
        "Pontualidade",
        "Atraso médio",
        "Vencidas",
      ]
    : [
        "Faturado",
        "Quitado",
        "Em aberto",
        "Vencido",
        ...(annual ? ["Recebido no mês"] : []),
      ];
  const cells = (m: Month) =>
    behavior
      ? [
          m.count,
          m.known - m.delayed,
          m.delayed,
          punctual(m),
          delay(m),
          m.overdue,
        ]
      : [
          m.billed,
          m.settled,
          m.billed - m.settled,
          m.late,
          ...(annual ? [m.cash] : []),
        ].map(money);
  return (
    <div className="analysis19">
      <div className="anFilters">
        <div>
          <small>USINA SELECIONADA</small>
          <h2>{plant}</h2>
        </div>
        <label>
          Ano
          <select
            value={year}
            onChange={(e) => {
              setYear(+e.target.value);
              select(-1);
            }}
          >
            {all.years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          Cliente ou unidade
          <select
            value={scope}
            onChange={(e) => {
              setScope(e.target.value);
              select(-1);
            }}
          >
            <option value="">Toda a usina</option>
            {all.groups.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="anStats">
        {stats.map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{display(v)}</strong>
          </div>
        ))}
      </div>
      <div className="anPanel">
        <h2>
          {behavior
            ? "Histórico de pontualidade"
            : annual
              ? "Faturamento e recebimentos"
              : "Situação das faturas por competência"}
        </h2>
        <p className="anLegend">
          {labels.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </p>
        {!a.count && (!annual || !a.monthly.some((m) => m.cash)) ? (
          <p role="status">Sem dados para os filtros selecionados.</p>
        ) : (
          <>
            <div className="anPlot">
              {a.monthly.map((m, i) => (
                <button
                  key={m.name}
                  aria-pressed={i === month}
                  aria-label={
                    m.name +
                    " " +
                    values(m)
                      .map(
                        (n, j) =>
                          labels[j] + " " + display(behavior ? n : money(n)),
                      )
                      .join(", ")
                  }
                  onClick={() => select(i === month ? -1 : i)}
                >
                  <span>
                    {values(m).map((n, j) => (
                      <i
                        key={j}
                        style={{
                          height: masked ? "0%" : (n / max) * 100 + "%",
                        }}
                      />
                    ))}
                  </span>
                  {m.name}
                </button>
              ))}
            </div>
            <p aria-live="polite">
              {selected
                ? selected.name +
                  " · " +
                  values(selected)
                    .map(
                      (n, j) =>
                        labels[j] + " " + display(behavior ? n : money(n)),
                    )
                    .join(" · ")
                : "Selecione um mês para ver os valores e filtrar a tabela."}
            </p>
          </>
        )}
        <small>
          {behavior
            ? "Pontualidade considera pagamentos com vencimento e baixa conhecidos. O atraso médio considera apenas pagamentos atrasados. Quitadas sem datas completas: " +
              display(a.missing)
            : "O saldo em aberto inclui as faturas vencidas. " +
              (annual
                ? "Recebimentos seguem a data do pagamento, inclusive de competências anteriores."
                : "Valores da parcela da usina.")}
        </small>
      </div>
      <div className="anPanel">
        <div className="anHeading">
          <h2>
            {selected
              ? selected.name + " / " + year
              : "Resumo mensal · " + year}
          </h2>
          {selected && (
            <button onClick={() => select(-1)}>Ver ano completo</button>
          )}
        </div>
        <div className="anScroll">
          <table>
            <thead>
              <tr>
                <th>Mês</th>
                {columns.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(selected ? [selected] : a.monthly).map((m) => (
                <tr key={m.name}>
                  <th scope="row">{m.name}</th>
                  {cells(m).map((v, i) => (
                    <td key={i}>{display(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {a.excluded > 0 && (
          <small>
            {display(a.excluded)} registros sem valor ou competência válidos.
          </small>
        )}
      </div>
    </div>
  );
}
