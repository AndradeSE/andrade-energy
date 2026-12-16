import { ReadingPair } from "./ReadingPair";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {consumoConfirmado, rotuloLeitura, type AcessoAutoleitura} from "./readingStatus";
import { portalRequest } from "./FinancialUpdatesWeb";

type Unit = Record<string, unknown>;
type Reading = {
  id: string;
  leitura_kwh: number;
  data_programada: string;
  estado: string;
  protocolo_cemig?: string;
  estimativa_cemig?: number;
  consumo_kwh?: number | null;
};

export function ConsumerMeterReading({ token, unit, acesso, onRegistered }: { token: string; unit: Unit; acesso: AcessoAutoleitura; onRegistered: () => void }) {
  const [reading, setReading] = useState("");
  const [photo, setPhoto] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  if (unit.status !== "ATIVA" || unit.autoleitura_rural_ativa !== true) return null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || submitted || !acesso.permitido) return;
    setError("");
    setBusy(true);
    try {
      if (!/^\d{1,9}$/.test(reading)) throw new Error("Informe a leitura inteira do medidor em kWh.");
      let fotoBase64: string | undefined;
      if (photo) {
        if (!["image/jpeg", "image/png"].includes(photo.type) || photo.size > 700_000) {
          throw new Error("Escolha uma foto JPEG ou PNG de até 700 KB.");
        }
        fotoBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
          reader.readAsDataURL(photo);
        });
      }
      const receipt = await portalRequest(token, `/clientes/minhas-unidades/${encodeURIComponent(String(unit.id))}/autoleitura`, "POST", { leitura: reading, fotoBase64 });
      if (receipt?.status !== "RECEBIDA" || typeof receipt.id !== "string" || !receipt.id.trim()) {
        throw new Error("O servidor não confirmou o registro. Confira o histórico antes de reenviar a leitura.");
      }
      setSubmitted(true);
      onRegistered();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <section className="section-workspace">
    <h3>Informar leitura do medidor</h3>
    <p>UC {String(unit.numero ?? "")} · Informe os números que aparecem no medidor.</p>
    {submitted ? <p role="status">Leitura registrada na Andrade Energy. Acompanhe o envio e o protocolo da Cemig no histórico.</p> :
      <>
      <p role="status">{acesso.texto}</p>
      <form className="meter-reading-form" onSubmit={submit}>
        <label>Leitura do medidor (kWh) <input required inputMode="numeric" pattern="[0-9]{1,9}" maxLength={9} value={reading} onChange={e => setReading(e.target.value)} /></label>
        <label>Foto opcional (JPEG ou PNG, até 700 KB) <input type="file" accept="image/jpeg,image/png" onChange={e => setPhoto(e.target.files?.[0])} /></label>
        <button type="submit" disabled={busy || !acesso.permitido}>{busy ? "Enviando…" : "Enviar leitura"}</button>
      </form></>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function GeneratorUnitLocation({ token, unit, onSaved }: { token: string; unit: Unit; onSaved: (rural: boolean) => void }) {
  const [rural, setRural] = useState(unit.zona_localizacao === "RURAL");
  const [savedRural, setSavedRural] = useState(rural);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || rural === savedRural) return;
    setBusy(true);
    setStatus("");
    try {
      await portalRequest(token, `/clientes/unidade/${encodeURIComponent(String(unit.id))}/autoleitura`, "PATCH", {
        zona_localizacao: rural ? "RURAL" : "URBANA",
        autoleitura_rural_ativa: rural,
      });
      setSavedRural(rural);
      onSaved(rural);
      setStatus("Localização salva.");
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <form className="unit-zone-form" onSubmit={save}>
    <fieldset className="unit-location-choice" disabled={busy}>
      <legend>Localização da UC</legend>
      <div>
        <button type="button" aria-pressed={!rural} onClick={() => setRural(false)}>Urbana</button>
        <button type="button" aria-pressed={rural} onClick={() => setRural(true)}>Rural</button>
      </div>
    </fieldset>
    <button type="submit" disabled={busy || rural === savedRural}>{busy ? "Salvando…" : "Salvar localização"}</button>
    {status && <p role="status">{status}</p>}
  </form>;
}

export function GeneratorMeterReading({ token, unit }: { token: string; unit: Unit }) {
  const path = `/clientes/unidade/${encodeURIComponent(String(unit.id))}/autoleitura`;
  const [rows, setRows] = useState<Reading[]>();
  const [historyError, setHistoryError] = useState("");
  useEffect(() => {
    let mounted = true;
    portalRequest(token, path).then(data => { if (mounted) setRows(data); })
      .catch(() => { if (mounted) setHistoryError("Não foi possível consultar o histórico de leituras."); });
    return () => { mounted = false; };
  }, [token, path]);
  return <section className="section-workspace">

    <details className="unit-reading-history"><summary>Leituras e protocolos</summary>
    <p>O envio automático à Cemig é configurado no app Gerador. Para envio manual, abra a Cemig e selecione esta UC.</p>
    <a href="https://atende.cemig.com.br/Login" target="_blank" rel="noopener noreferrer">Abrir Cemig para envio manual</a>
    <h4>Histórico de envio</h4>
    {!historyError && rows && <ReadingPair rows={rows}/>}
    {historyError ? <p role="alert">{historyError}</p> : !rows ? <p>Consultando leituras…</p> : !rows.length ? <p>Nenhuma leitura recebida para esta UC.</p> :
      <ul>{rows.map(row => {
        const consumo = consumoConfirmado(row);
        return <li key={row.id}>
        {row.data_programada.split("-").reverse().join("/")} · {row.leitura_kwh} kWh · {rotuloLeitura(row)}
        {row.protocolo_cemig && <> · Protocolo {row.protocolo_cemig}</>}
        {consumo && <> · Consumo do mês {consumo}</>}
        {row.estimativa_cemig != null && <> · Estimativa {row.estimativa_cemig.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</>}
      </li>})}</ul>}</details>

  </section>;
}
