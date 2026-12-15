import type { ReactNode } from "react";

// Mesmo padrão do gráfico "Geração mensal" dos apps (components/ui/MonthlyBars.tsx):
// grade com a escala à esquerda, barras em degradê verde-claro, o último mês em verde-escuro
// e linha tracejada âmbar para a referência (por exemplo, a média mensal).
export type MonthlyBar = {
  label: string;
  value: number | null;
  /** Segunda série do mesmo mês (por exemplo, recebido ao lado do faturado). */
  second?: number | null;
  /** "alert" pinta a barra em âmbar (fatura em aberto, valor negativo). */
  tone?: "alert";
  /** Texto completo do mês, mostrado ao passar o mouse e lido pelo leitor de tela. */
  hint?: string;
  onClick?: () => void;
  active?: boolean;
};

type Props = {
  title: string;
  total?: string;
  subtitle?: ReactNode;
  bars: MonthlyBar[];
  format: (value: number) => string;
  teto?: number;
  reference?: { value: number; label: string };
  /** Nomes das duas séries quando há `second`. */
  legend?: [string, string];
  action?: ReactNode;
  emptyText?: string;
  className?: string;
};

// Topo "bonito" da escala: 1, 2, 2,5 ou 5 vezes uma potência de 10.
export function tetoBonito(max: number) {
  if (!(max > 0)) return 5;
  const potencia = 10 ** Math.floor(Math.log10(max));
  const passo = [1, 2, 2.5, 5, 10].find(m => m * potencia >= max) ?? 10;
  return passo * potencia;
}

export default function MonthlyBars({ title, total, subtitle, bars, format, teto, reference, legend, action, emptyText = "Sem histórico disponível", className }: Props) {
  const referencia = reference && Number.isFinite(reference.value) && reference.value > 0 ? reference : undefined;
  const values = bars.flatMap(b => [Math.abs(b.value ?? 0), Math.abs(b.second ?? 0)]);
  const topo = teto ?? tetoBonito(Math.max(0, ...values, referencia?.value ?? 0));
  const hasSecond = bars.some(b => b.second != null);
  const pct = (value: number | null | undefined) => `${Math.max(0, Math.min(100, Math.abs(value ?? 0) / topo * 100))}%`;
  return <article className={`ae-mbars${bars.length > 6 ? " many" : ""}${className ? " " + className : ""}`}>
    <header>
      <h3>{title}</h3>
      {total ? <strong>{total}</strong> : null}
      {action ? <div className="ae-mbars-action">{action}</div> : null}
    </header>
    {subtitle ? <p className="ae-mbars-sub">{subtitle}</p> : null}
    {bars.length ? <div className="ae-mbars-plot" role="img" aria-label={title + ": " + bars.map(b => b.hint ?? (b.label + " " + (b.value == null ? "sem dado" : format(b.value)))).join("; ")}>
      <div className="ae-mbars-grid" aria-hidden="true">
        {[5, 4, 3, 2, 1, 0].map(i => <div key={i}><span>{(topo * i / 5).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</span><i /></div>)}
      </div>
      {referencia ? <div className="ae-mbars-ref" aria-hidden="true" style={{ bottom: pct(referencia.value) }} /> : null}
      <ol aria-hidden="true">
        {bars.map((bar, index) => {
          const last = index === bars.length - 1;
          const hint = bar.hint ?? (bar.label + " · " + (bar.value == null ? "sem dado" : format(bar.value)));
          const body = <>
            <div className="ae-mbars-col">
              {bar.value == null ? <em>—</em> : <i className={`${last ? "last" : ""}${bar.tone === "alert" || (bar.value ?? 0) < 0 ? " alert" : ""}`} style={{ height: pct(bar.value) }} />}
              {hasSecond ? bar.second == null ? <em>—</em> : <i className="second" style={{ height: pct(bar.second) }} /> : null}
            </div>
            <small>{bar.label}</small>
          </>;
          return <li key={index} title={hint} className={bar.active ? "active" : undefined}>
            {bar.onClick ? <button type="button" onClick={bar.onClick} aria-label={hint}>{body}</button> : body}
          </li>;
        })}
      </ol>
    </div> : <p className="ae-mbars-empty">{emptyText}</p>}
    {bars.length && (referencia || (hasSecond && legend)) ? <footer>
      {hasSecond && legend ? <><span className="ae-mbars-key">{legend[0]}</span><span className="ae-mbars-key second">{legend[1]}</span></> : null}
      {referencia ? <span className="ae-mbars-refkey">- - - {referencia.label}: {format(referencia.value)}</span> : null}
    </footer> : null}
  </article>;
}
