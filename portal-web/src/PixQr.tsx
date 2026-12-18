import { useEffect, useState } from "react";

// QR Code do Pix gerado no navegador a partir do código "copia e cola" da fatura.
// A biblioteca só é baixada quando há uma fatura em aberto com Pix.
export default function PixQr({ code }: { code: string }) {
  const [image, setImage] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setImage(""); setFailed(false);
    import("qrcode")
      .then(({ toDataURL }) => toDataURL(code, { errorCorrectionLevel: "M", margin: 1, width: 240, color: { dark: "#042f26", light: "#ffffff" } }))
      .then(url => { if (active) setImage(url); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [code]);
  if (failed) return null;
  return <figure className="ae-pix-qr">
    {image ? <img src={image} width={180} height={180} alt="QR Code do Pix desta fatura" /> : <span className="ae-pix-qr-wait" role="status" aria-label="Gerando QR Code do Pix" />}
    <figcaption><b>Pague com Pix</b><span>Abra o app do seu banco, escolha pagar com Pix e aponte a câmera para o código.</span></figcaption>
  </figure>;
}
