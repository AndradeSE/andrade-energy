import { useState } from "react";
import { portalRequest } from "./FinancialUpdatesWeb";
const br = (n: number) =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export default function CardPreview({
  id,
  token,
}: {
  id: string;
  token: string;
}) {
  const [count, N] = useState(1),
    [price, P] = useState<{ base: number; total: number; fee: number } | null>(
      null,
    ),
    [busy, B] = useState(false),
    [error, E] = useState("");
  async function run() {
    B(true);
    E("");
    try {
      const path = "/faturas/" + encodeURIComponent(id) + "/cartao-teste",
        body = { count, confirmTotal: price?.total };
      const data = await portalRequest(token, path, "POST", body);
      if (price) {
        if (!/^https:\/\/sandbox\.asaas\.com\//.test(data.url)) throw Error();
        window.location.assign(data.url);
      } else if (data?.count === count && data.base + data.fee === data.total)
        P(data);
      else throw Error();
    } catch {
      P(null);
      E("Simulação indisponível. Confira a fatura e o ambiente de testes.");
    } finally {
      B(false);
    }
  }
  const change = (n: number) => {
    N(n);
    P(null);
    E("");
  };
  const label = count === 1 ? "À vista" : count + " parcelas";
  const detail = price
    ? "Fatura " +
      br(price.base) +
      " · Taxas " +
      br(price.fee) +
      " · Total " +
      br(price.total) +
      (count > 1
        ? " · " +
          count +
          "× de aproximadamente " +
          br(Math.round(price.total / count))
        : "")
    : error;
  const title = busy
    ? "Aguarde…"
    : price
      ? "Confirmar teste no Asaas"
      : "Simular cartão de crédito";
  return (
    <fieldset
      style={{ borderRadius: 14, padding: 16, display: "grid", gap: 12 }}
      disabled={busy}
    >
      <legend>Cartão · teste sem valor financeiro</legend>
      <select
        aria-label="Parcelas"
        value={count}
        onChange={(e) => change(+e.target.value)}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <option key={i} value={i + 1}>
            {i ? i + 1 + " parcelas" : "À vista"}
          </option>
        ))}
      </select>
      <span aria-live="polite">
        {label} · {detail}
      </span>
      <button type="button" onClick={run}>
        {title}
      </button>
    </fieldset>
  );
}
