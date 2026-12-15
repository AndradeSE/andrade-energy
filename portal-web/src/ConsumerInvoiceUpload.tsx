import { useEffect, useRef, useState, type FormEvent } from "react";
import { askConfirm } from "./uiDialogs";
import { apiFetch } from "./apiClient";
import { portalRequest } from "./FinancialUpdatesWeb";
import PasswordVisibilityIcon from "./PasswordVisibilityIcon";

export default function ConsumerInvoiceUpload({ token, clientId, embedded = false }: { token: string; clientId?: string; embedded?: boolean }) {
  const [file, setFile] = useState<File | null>(null), [zone, setZone] = useState("");
  const [passwordRequired, setPasswordRequired] = useState(false), [password, setPassword] = useState(""), [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const lock = useRef(false), input = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<{id: string; nome: string}[]>([]);
  const [listError, setListError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setAttachments([]); setListError("");
    if (clientId) void portalRequest(token, `/clientes/${encodeURIComponent(clientId)}/faturas-anexadas`).then(rows => { if (active) setAttachments(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (active) setListError("Não foi possível consultar os arquivos enviados."); });
    return () => { active = false; };
  }, [token, clientId, refresh]);
  const pdf = Boolean(file && (file.type === "application/pdf" || /\.pdf$/i.test(file.name)));
  function clear() { setFile(null); setPassword(""); setVisible(false); setPasswordRequired(false); if (input.current) input.current.value = ""; }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !file || !clientId) return;
    const allowed = /\.(pdf|jpe?g|png)$/i.test(file.name) && (!file.type || ["application/pdf", "image/jpeg", "image/png"].includes(file.type));
    if (!allowed) return setMessage("Selecione PDF, foto JPG ou screenshot PNG.");
    if (file.size > 10 * 1024 * 1024) return setMessage("O arquivo deve ter no máximo 10 MB.");
    if (!["RURAL", "URBANA"].includes(zone)) return setMessage("Informe se a UC é rural ou urbana.");
    lock.current = true; setBusy(true); setMessage("");
    try {
      const body = new FormData(); body.append("arquivo", file); body.append("zonaSolicitada", zone);
      if (pdf && password.trim()) body.append("senhaPdf", password.trim());
      const response = await apiFetch(`/api/clientes/${encodeURIComponent(clientId)}/solicitacao-nova-uc`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok && data.code === "PDF_PASSWORD_REQUIRED") { setPasswordRequired(true); setMessage("Este PDF está protegido. Informe a senha do documento e tente novamente."); return; }
      if (!response.ok) throw Error(data.message ?? "Não foi possível enviar a solicitação. Tente novamente.");
      clear(); setRefresh(value => value + 1); setMessage("Solicitação recebida. O gerador será avisado para analisar a fatura e cadastrar a nova UC. O envio não cria nem assina um contrato.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Falha de conexão. Tente novamente."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function remove(id: string) {
    if (busy || !clientId || !await askConfirm("Excluir este arquivo enviado por engano? O cadastro da UC e contratos existentes não serão excluídos.")) return;
    setBusy(true); setMessage("");
    try { await portalRequest(token, `/clientes/${encodeURIComponent(clientId)}/faturas-anexadas/${encodeURIComponent(id)}`, "DELETE"); setRefresh(value => value + 1); setMessage("Arquivo excluído da lista de solicitações."); }
    catch (reason) { setMessage((reason as Error).message); } finally { setBusy(false); }
  }
  return <section className={`${embedded ? "" : "section-workspace "}consumer-uc-request`}>{!embedded ? <><span className="section-label">NOVA UNIDADE CONSUMIDORA</span><h2>Solicitar cadastro de nova UC</h2></> : null}
    <p>Anexe a fatura da UC que deseja incluir e informe sua localização. O gerador receberá um aviso, analisará o documento e preparará o cadastro e o contrato correspondente.</p>
    {clientId ? <form onSubmit={submit}>
      <label>Fatura da UC desejada<input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" required disabled={busy} onChange={event => { setFile(event.target.files?.[0] ?? null); setPassword(""); setVisible(false); setPasswordRequired(false); setMessage(""); }} /></label>
      <small>PDF, foto JPG ou screenshot PNG · até 10 MB.</small>
      {file ? <div className="selected-file"><span>{file.name}</span><button type="button" disabled={busy} onClick={() => { clear(); setMessage("Arquivo removido. Você pode escolher outro."); }}>Remover arquivo selecionado</button></div> : null}
      {pdf ? <label>Senha do PDF {passwordRequired ? "(obrigatória para este documento)" : "(opcional)"}<span className="password-input"><input type={visible ? "text" : "password"} autoComplete="off" required={passwordRequired} value={password} disabled={busy} onChange={event => setPassword(event.target.value)} /><button type="button" disabled={busy} aria-label={visible ? "Ocultar senha do PDF" : "Mostrar senha do PDF"} onClick={() => setVisible(value => !value)}><PasswordVisibilityIcon visible={visible} /></button></span><small>Deixe em branco se o PDF não tiver senha.</small></label> : null}
      <label>Localização da UC<select required value={zone} disabled={busy} onChange={event => setZone(event.target.value)}><option value="">Selecione</option><option value="URBANA">Urbana</option><option value="RURAL">Rural</option></select></label>
      {zone === "RURAL" ? <p>Após o cadastro, o cliente informará a leitura do medidor no período indicado pela Cemig. O aplicativo envia os lembretes.</p> : null}
      <button className="primary-action" type="submit" disabled={busy || !file}>{busy ? "Enviando solicitação…" : "Solicitar cadastro"}</button>
    </form> : <p role="status">Não foi possível identificar o cadastro do cliente. Atualize o portal ou contate o gerador.</p>}
    {message ? <p role="status">{message}</p> : null}
    {attachments.length ? <div className="submitted-invoices"><h3>Arquivos já enviados para cadastro</h3>{attachments.map(item => <div className="selected-file" key={item.id}><span>{item.nome}</span><button type="button" disabled={busy} onClick={() => void remove(item.id)}>Excluir arquivo enviado</button></div>)}</div> : null}
    {listError ? <p role="status">{listError}<button type="button" disabled={busy} onClick={() => setRefresh(value => value + 1)}>Tentar consultar novamente</button></p> : null}
  </section>;
}
