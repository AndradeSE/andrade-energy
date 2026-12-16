type Reading = { estado?: unknown; data_programada?: unknown; leitura_kwh?: unknown };

export function ReadingPair({ rows }: { rows: Reading[] }) {
  const sent = rows.filter(row => row.estado === "ENVIADA" && row.data_programada &&
    row.leitura_kwh != null && Number.isFinite(Number(row.leitura_kwh)))
    .sort((a,b) => String(b.data_programada).localeCompare(String(a.data_programada)));
  const latest = sent[0];
  const previous = sent.find(row => String(row.data_programada).slice(0,10) !== String(latest.data_programada).slice(0,10));
  if (!previous) return null;
  return <dl className="reading-pair">{[previous, latest].map((row, index) =>
    <div key={index}>
      <dt>{index ? "Última leitura enviada" : "Leitura anterior"}</dt>
      <dd>{Number(row.leitura_kwh).toLocaleString("pt-BR")} kWh
        <small>{String(row.data_programada).slice(0,10).split("-").reverse().join("/")}</small>
      </dd>
    </div>
  )}</dl>;
}
