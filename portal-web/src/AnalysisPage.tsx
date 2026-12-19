import { useMemo, useState } from "react";
import { analysis, today, money, paymentScore } from "./annual";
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
  const [query, search] = useState("");
  const normalize = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const profiles = a.clients.filter(
    (p) => scope || normalize(p.name).includes(normalize(query)),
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
      {behavior && (
        <div className="anPanel anScores">
          <div className="anHeading">
            <h2>Score por cliente · {year}</h2>
            {scope ? (
              <button
                onClick={() => {
                  setScope("");
                  search("");
                  select(-1);
                }}
              >
                Todos os clientes
              </button>
            ) : (
              <input
                type="search"
                aria-label="Buscar cliente"
                placeholder="Buscar cliente"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            )}
          </div>
          <p>
            De 0 a 100 ·{" "}
            {scope.startsWith("U")
              ? "Somente a UC selecionada"
              : "Todas as UCs do cliente na usina"}
          </p>
          <details>
            <summary>Como o score é calculado?</summary>
            <p>
              Percentual de faturas pagas até o vencimento entre pagamentos com
              datas completas e vencidas em aberto, arredondado ao inteiro mais
              próximo. Faturas em aberto no prazo e baixas sem datas completas
              ficam de fora. A competência define o ano.
            </p>
            <p>
              Excelente de 90 a 100 · Bom de 75 a 89 · Regular de 50 a 74 ·
              Atenção abaixo de 50. Sem faturas avaliáveis, não há nota.
            </p>
          </details>
          {profiles.length ? (
            <div className="anScroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Cliente",
                      "Score",
                      "Classificação",
                      "Em dia / avaliadas",
                      "Atraso médio",
                      "Vencidas",
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {profiles.map((p) => {
                    const { score, label, base } = paymentScore(p);
                    return (
                      <tr key={p.key}>
                        <th scope="row">
                          {scope ? (
                            p.name
                          ) : (
                            <button
                              title="Ver histórico individual"
                              onClick={() => {
                                setScope(p.key);
                                select(-1);
                                search("");
                              }}
                            >
                              {p.name} →
                            </button>
                          )}
                        </th>
                        <td>
                          <strong>{display(score ?? "—")}</strong>
                          {!masked && score !== null && (
                            <meter
                              min={0}
                              max={100}
                              value={score}
                              aria-label="Score de pontualidade"
                            />
                          )}
                        </td>
                        <td>{display(label)}</td>
                        <td>{display(p.known - p.delayed + " / " + base)}</td>
                        <td>{display(delay(p))}</td>
                        <td>{display(p.overdue)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p role="status">Nenhum cliente com faturas neste filtro.</p>
          )}
        </div>
      )}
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
