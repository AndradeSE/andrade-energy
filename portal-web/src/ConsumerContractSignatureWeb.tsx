import { apiFetch as fetch } from "./apiClient";
import { hasVerifiedSignature } from "./flowSafety";
import { PointerEvent, useEffect, useRef, useState } from "react";

type Props = {
  apiUrl: string;
  token: string;
  contract: Record<string, unknown>;
  onSigned: (contract: Record<string, unknown>) => void;
};

type Point = { x: number; y: number };

export default function ConsumerContractSignatureWeb({ apiUrl, token, contract, onSigned }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const inFlight = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  const currentStroke = useRef<Point[]>([]);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [code, setCode] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const signed = hasVerifiedSignature(contract);
  const documentUrl = String(contract.contrato_assinado_url ?? contract.contrato_gerado_url ?? contract.arquivo_pdf ?? "");

  function redraw(nextStrokes = strokes) {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#123d31";
    context.lineWidth = 2.4;
    context.lineCap = "round";
    context.lineJoin = "round";
    nextStrokes.forEach((stroke) => {
      if (!stroke.length) return;
      context.beginPath();
      context.moveTo(stroke[0].x, stroke[0].y);
      stroke.slice(1).forEach((point) => context.lineTo(point.x, point.y));
      context.stroke();
    });
  }

  useEffect(() => redraw(), [strokes]);
  useEffect(() => { setStrokes([]); setCode(""); setMaskedEmail(""); setMessage(""); setReviewed(false); drawingRef.current = false; currentStroke.current = []; inFlight.current = false; setBusy(false); return () => controllerRef.current?.abort(); }, [contract.id, contract.versao, documentUrl]);

  function pointFromEvent(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((event.clientX - rect.left) / rect.width) * canvas.width),
      y: Math.round(((event.clientY - rect.top) / rect.height) * canvas.height),
    };
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>) {
    if (busy) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    currentStroke.current = [pointFromEvent(event)];
  }

  function continueDrawing(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    currentStroke.current.push(pointFromEvent(event));
    redraw([...strokes, currentStroke.current]);
  }

  function finishDrawing() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const completedStroke = currentStroke.current;
    if (completedStroke.length > 1) setStrokes((current) => [...current, completedStroke]);
    currentStroke.current = [];
  }

  async function requestCode() {
    if (inFlight.current) return;
    inFlight.current = true; const controller = new AbortController(); controllerRef.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${apiUrl}/contratos/${contract.id}/codigo-assinatura`, {
        method: "POST", signal: controller.signal,
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.message ?? "Não foi possível enviar o código.");
      setMaskedEmail(String(data.emailMascarado ?? "seu e-mail"));
      setMessage("Código enviado. Ele é válido por 10 minutos.");
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Não foi possível enviar o código.");
    } finally {
      if (!controller.signal.aborted) { inFlight.current = false; setBusy(false); }
    }
  }

  async function sign() {
    if (inFlight.current || !reviewed) return;
    if (code.length !== 6) return setMessage("Informe os seis dígitos enviados ao seu e-mail.");
    if (!strokes.length || JSON.stringify(strokes).length < 80) return setMessage("Faça sua assinatura no campo indicado.");
    inFlight.current = true; const controller = new AbortController(); controllerRef.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const signature = strokes.map((stroke) => stroke.map((point) => `${point.x},${point.y}`).join("|"));
      const response = await fetch(`${apiUrl}/contratos/${contract.id}/aceite-eletronico`, {
        method: "POST", signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: code, assinatura: signature }),
      });
      const data = await response.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.message ?? "Não foi possível assinar o contrato.");
      setMessage("Contrato assinado. Abrindo sua lista de unidades...");
      onSigned(data);
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Não foi possível assinar o contrato.");
    } finally {
      if (!controller.signal.aborted) { inFlight.current = false; setBusy(false); }
    }
  }

  return (
    <section className="consumer-contract-signature">
      <div>
        <span className="section-label">CONTRATO DA UNIDADE</span>
        <h3>{signed ? "Assinatura registrada" : "Revise e assine para liberar esta UC"}</h3>
        <p>O aceite fica vinculado exatamente ao PDF revisado, ao código enviado por e-mail e às evidências técnicas da assinatura.</p>
      </div>
      {documentUrl ? <a className="tool-button" href={documentUrl} target="_blank" rel="noreferrer">Abrir contrato completo em PDF</a> : <strong>O gerador ainda não disponibilizou o PDF para assinatura.</strong>}
      {!signed && documentUrl ? (
        <>
          <label><input type="checkbox" disabled={busy} checked={reviewed} onChange={e => setReviewed(e.target.checked)} />Li o PDF e concordo com o contrato desta UC.</label>
          <label className="signature-label" htmlFor="contract-signature">Assine no campo abaixo</label>
          <canvas
            id="contract-signature"
            ref={canvasRef}
            width={760}
            height={220}
            onPointerDown={startDrawing}
            onPointerMove={continueDrawing}
            onPointerUp={finishDrawing}
            onPointerCancel={finishDrawing}
          />
          <div className="signature-actions">
            <button type="button" disabled={busy || !strokes.length} onClick={() => setStrokes([])}>Limpar assinatura</button>
            <button type="button" disabled={busy} onClick={() => void requestCode()}>Enviar código por e-mail</button>
          </div>
          {maskedEmail ? <small>Código enviado para {maskedEmail}</small> : null}
          <label className="signature-code">Código de confirmação<input inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" /></label>
          <button className="primary-sign-button" type="button" disabled={busy || !reviewed || code.length !== 6 || !strokes.length} onClick={() => void sign()}>{busy ? "Processando..." : "Confirmar e assinar contrato"}</button>
        </>
      ) : null}
      {message ? <div className="invite-message">{message}</div> : null}
    </section>
  );
}
