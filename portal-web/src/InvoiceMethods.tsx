import { useState } from "react";
import { QrCode, Barcode, CreditCard, Copy } from "lucide-react";
import CardPreview from "./CardPreview";
import PixQr from "./PixQr";
import "./InvoiceMethods.css";

export default function InvoiceMethods({
  bill,
  token,
  open,
  onPaid,
}: {
  bill: Record<string, unknown>;
  token: string;
  open: boolean;
  onPaid: () => void;
}) {
  const preview = [
    "localhost",
    "andrade-energy-portal-preview.andrade-energy-portal-web.workers.dev",
  ].includes(location.hostname);
  const reserved = bill.cartao_teste_exclusivo === true;
  const pix = reserved ? "" : String(bill.codigo_pix || "").trim();
  const line = reserved
    ? ""
    : String(bill.linha_digitavel || bill.codigo_barras || "").trim();
  const url =
    !reserved &&
    typeof bill.pdf_boleto_url === "string" &&
    /^https:\/\//.test(bill.pdf_boleto_url)
      ? bill.pdf_boleto_url
      : "";
  const enabled = [
    !!pix,
    !!(line || url),
    !!(preview && open && reserved && token && bill.id),
  ];
  const [choice, set] = useState<number>();
  const active =
    choice != null && enabled[choice] ? choice : enabled.indexOf(true);
  const [notice, notify] = useState("");
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify("Código copiado.");
    } catch {
      notify("Selecione e copie o código manualmente.");
    }
  }
  return (
    <section className="pay19">
      <h3>Como deseja pagar?</h3>
      <nav aria-label="Formas de pagamento">
        {[QrCode, Barcode, CreditCard]
          .slice(0, preview ? 3 : 2)
          .map((Icon, i) => (
            <button
              type="button"
              key={i}
              disabled={!enabled[i]}
              aria-pressed={i === active}
              onClick={() => {
                notify("");
                set(i);
              }}
            >
              <Icon size={21} />
              {["Pix", "Boleto", "Cartão"][i]}
              {!enabled[i] && <small>Indisponível</small>}
            </button>
          ))}
      </nav>
      {reserved ? (
        <p>Nesta fatura de teste, apenas o cartão está disponível.</p>
      ) : active < 0 ? (
        <p>
          Os códigos de pagamento ainda não estão disponíveis. Atualize a fatura
          em alguns instantes.
        </p>
      ) : null}
      {active === 0 && <PixQr code={pix} />}
      {(active === 0 || (active === 1 && line)) && (
        <>
          <code>{active === 0 ? pix : line}</code>
          <button
            className="payCopy"
            onClick={() => copy(active === 0 ? pix : line)}
          >
            <Copy size={17} />
            Copiar {active === 0 ? "código Pix" : "linha digitável"}
          </button>
        </>
      )}
      {active === 1 && url && (
        <a target="_blank" rel="noreferrer" href={url}>
          Baixar boleto em PDF ↓
        </a>
      )}
      {active === 2 && (
        <CardPreview token={token} id={String(bill.id)} onPaid={onPaid} />
      )}
      {notice && <span role="status">{notice}</span>}
    </section>
  );
}
