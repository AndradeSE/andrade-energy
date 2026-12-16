import { useRef, useState, type FormEvent } from "react";
import { apiFetch } from "./apiClient";

export default function UnitNickname({ unitId, number, nickname, token, onSaved }: { unitId: string; number: string; nickname: string; token: string; onSaved: (value: string) => void }) {
  const [value, setValue] = useState(nickname);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  async function save(event: FormEvent) {
    event.preventDefault(); if (lock.current) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const response = await apiFetch(`/api/clientes/minhas-unidades/${encodeURIComponent(unitId)}/apelido`, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ apelido: value.trim() }) });
      const data = await response.json();
      if (!response.ok) throw Error(data.message ?? "Não foi possível salvar o apelido.");
      if (String(data.id) !== unitId || String(data.apelido ?? "") !== value.trim()) throw Error("O servidor não confirmou a alteração. Atualize a página para conferir.");
      onSaved(String(data.apelido ?? "")); setMessage("Apelido salvo. O número oficial da UC permanece o mesmo.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão. Tente novamente."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <section className="section-workspace consumer-unit-nickname"><header><div><h2>Apelido da unidade</h2><p>Use um nome para identificar esta unidade, como Casa ou Loja.</p></div><span>UC {number}</span></header><form onSubmit={save}><label>Apelido da UC<input value={value} maxLength={40} disabled={busy} onChange={event => { setValue(event.target.value); setMessage(""); }} placeholder="Casa, Loja ou Escritório" /></label><button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar apelido"}</button></form>{message ? <p role="status">{message}</p> : null}</section>;
}
