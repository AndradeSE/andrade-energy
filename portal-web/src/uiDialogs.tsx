import { createRoot, type Root } from "react-dom/client";
import { useEffect, useRef } from "react";
import { CircleCheck, Info, TriangleAlert } from "lucide-react";

// Janelas de confirmação e aviso no visual do portal, no lugar das caixas do navegador.
// Mesmos textos e mesma decisão de antes: confirmar segue, cancelar (ou Esc) não faz nada.

type Request = { kind: "confirm" | "alert"; message: string; resolve: (value: boolean) => void };

const DANGER = /\b(excluir|remover|desconectar|desativar|cancelamento|transferir|arquivar|recupera)/i;
let root: Root | null = null;
let queue: Request[] = [];

function render() {
  if (typeof document === "undefined") return;
  if (!root) {
    const host = document.createElement("div");
    host.id = "ae-dialog-root";
    document.body.appendChild(host);
    root = createRoot(host);
  }
  const current = queue[0];
  root.render(current ? <PortalMessage key={queue.length + current.message} request={current} done={(value) => { queue = queue.slice(1); current.resolve(value); render(); }} /> : null);
}

function PortalMessage({ request, done }: { request: Request; done: (value: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const danger = request.kind === "confirm" && DANGER.test(request.message);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  const Icon = request.kind === "alert" ? Info : danger ? TriangleAlert : CircleCheck;
  return <dialog ref={ref} className={`ae-message${danger ? " danger" : ""}`} aria-labelledby="ae-message-text" onCancel={(event) => { event.preventDefault(); done(false); }}>
    <div className="ae-message-body">
      <span className="ae-message-icon" aria-hidden="true"><Icon size={22} strokeWidth={1.9} /></span>
      <p id="ae-message-text">{request.message}</p>
    </div>
    <footer>
      {request.kind === "confirm" ? <button type="button" className="ae-message-cancel" autoFocus={danger} onClick={() => done(false)}>Cancelar</button> : null}
      <button type="button" className="ae-message-ok" autoFocus={!danger} onClick={() => done(true)}>{request.kind === "confirm" ? "Confirmar" : "Entendi"}</button>
    </footer>
  </dialog>;
}

function open(kind: Request["kind"], message: string) {
  return new Promise<boolean>((resolve) => {
    queue = [...queue, { kind, message: String(message), resolve }];
    if (queue.length === 1) render();
  });
}

export function askConfirm(message: string): Promise<boolean> {
  return open("confirm", message);
}

export function showAlert(message: string): Promise<void> {
  return open("alert", message).then(() => undefined);
}
