import { portalRequest } from "./FinancialUpdatesWeb";
import { useCardCheckout } from "./useCardCheckout";
import "./CardPreview.css";
export default function CardPreview({
  id,
  token,
  onPaid,
}: {
  id: string;
  token: string;
  onPaid: () => void;
}) {
  const c = useCardCheckout(
    (body) =>
      portalRequest(
        token,
        "/faturas/" + encodeURIComponent(id) + "/cartao-teste",
        "POST",
        body,
      ),
    onPaid,
  );
  return (
    <section className="ae-checkout" aria-label="Cartão de crédito">
      <header>
        <strong>Cartão de crédito</strong>
        <small>TESTE · ASAAS</small>
      </header>
      {c.state === "paid" ? (
        <strong role="status">Pagamento de teste confirmado</strong>
      ) : (
        <>
          <div className="ae-card-sample">
            <header>
              <span>ANDRADE ENERGY</span>
              <b>{c.brand === "visa" ? "VISA" : "Mastercard"}</b>
            </header>
            <div>••••　••••　••••　{c.brand === "visa" ? "2220" : "8275"}</div>
            <header>
              <span>CLIENTE TESTE</span>
              <span>12/31</span>
            </header>
          </div>
          <div className="ae-card-options">
            <label>
              Cartão fictício
              <select
                value={c.brand}
                disabled={c.busy || c.state === "status"}
                onChange={(e) => c.choose(e.target.value)}
              >
                <option value="visa">Visa • 2220</option>
                <option value="mastercard">Mastercard • 8275</option>
              </select>
            </label>
            <label>
              Parcelamento
              <select
                value={c.count}
                disabled={c.disabled}
                onChange={(e) => c.change(Number(e.target.value))}
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i ? i + 1 + " parcelas" : "À vista"}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div aria-live="polite">
            {c.items.map(([k, v]) => (
              <div className="ae-card-line" key={k}>
                <span>{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
            {c.price && <strong>{c.split}</strong>}
            <p>{c.note}</p>
            {c.error && <p role="alert">{c.error}</p>}
          </div>
          <button type="button" disabled={c.busy} onClick={c.run}>
            {c.title}
          </button>
        </>
      )}
    </section>
  );
}
