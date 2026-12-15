import { apiFetch as fetch } from "./apiClient";
import { askConfirm } from "./uiDialogs";
import { useEffect, useRef, useState } from "react";
import { emailConnectionState, gmailConnectionLabel } from "../shared/emailConnectionState";
type Connection = { id?: unknown; provedor?: unknown; email_conectado?: unknown; automatico?: boolean; erro?: string | null; regra?: { ativa?: boolean; status?: string; erro?: string | null }; email?: unknown; status?: unknown; regra_status?: unknown; regra_erro?: unknown };
function connectionState(connection?: Connection) {
  if (!connection) return undefined;
  return {
    status: String(connection.status ?? ""),
    automatico: connection.automatico,
    erro: connection.erro ?? (connection.regra_erro ? String(connection.regra_erro) : null),
    regra: connection.regra ?? { ativa: connection.regra_status === "ATIVA" },
  };
}
export function emailConnectionStatus(connection: Connection): string {
  const state = connectionState(connection);
  const result = emailConnectionState(state);
  if (result === "REAUTORIZAR") return "Reconexão necessária";
  if (result === "CONECTADO") {
    return connection.provedor === "GMAIL" ? "Conectado · leitura autorizada" : "Conectado · encaminhamento ativo";
  }
  if (state?.erro || state?.regra?.erro) return "Atenção necessária";
  if (state?.status === "LEITURA_AUTORIZADA") return "Aguardando primeira consulta";
  if (state?.status === "CONECTADO_SEM_REGRA") return "Conectado · encaminhamento não configurado";
  return "Aguardando autorização";
}
function GmailLogo() { return <svg className="provider-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285f4" d="M2 6v14h4V9z"/><path fill="#34a853" d="M18 9v11h4V6z"/><path fill="#ea4335" d="M2 6l10 8L22 6v-2l-4 3-6 5-6-5-4-3z"/><path fill="#fbbc04" d="M18 7l4-3v2l-4 3z"/><path fill="#c5221f" d="M2 4l4 3v2L2 6z"/></svg>; }
function OutlookLogo() { return <svg className="provider-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#50b9ff" d="M8 3h13v17H8z"/><path fill="#fff" d="M8 8l7 5 6-5v2l-6 5-7-5z"/><path fill="#005a9e" d="M1 5l12-2v19L1 20z"/><text x="3" y="16" fill="white" fontSize="12" fontFamily="Arial" fontWeight="bold">O</text></svg>; }
export default function EmailProviderSetupWeb({ apiUrl, token, unitId, accessType, connections, reload }: { apiUrl: string; token: string; unitId: string; accessType: "GERADOR" | "CONSUMIDOR"; connections: Connection[]; reload: () => Promise<void> }) {
  const [checkingForwarding, setCheckingForwarding] = useState(false);
  const [forwardingUrl, setForwardingUrl] = useState<string | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const generation = useRef(0);
  const pollingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestController = useRef<AbortController | null>(null);
  const pendingState = useRef<string | null>(null);
  useEffect(() => {
    mounted.current = true; generation.current++; inFlight.current = false; setBusy(false); setMessage(""); setCheckingForwarding(false); setForwardingUrl(null); setForwardingMessage("");
    return () => { mounted.current = false; generation.current++; inFlight.current = false; pendingState.current = null; requestController.current?.abort(); if (pollingTimer.current) clearTimeout(pollingTimer.current); };
  }, [token, unitId]);
  async function request(path: string, method: string, body?: unknown) {
    requestController.current = new AbortController();
    const response = await fetch(`${apiUrl}/conexoes-email/${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: requestController.current.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw Object.assign(new Error(data.message ?? "Não foi possível configurar a conexão."), { retryable: response.status >= 500 || response.status === 429 || data.code === "EXECUTOR_INATIVO" });
    }
    return data;
  }
  async function connect(provider: "GMAIL" | "OUTLOOK") {
    if (inFlight.current) return;
    const scope = generation.current;
    const popup = window.open("about:blank", "_blank");
    if (!popup) { setMessage("Permita a abertura de uma nova aba para autorizar o e-mail."); return; }
    popup.opener = null;
    popup.document.title = "Conectar e-mail — Andrade Energy";
    popup.document.body.textContent = "Preparando autorização segura…";
    inFlight.current = true; setBusy(true); setMessage("");
    try {
      const data = await request(`unidades/${encodeURIComponent(unitId)}/iniciar`, "POST", { provedor: provider, app: accessType, origem: "WEB" });
      if (!mounted.current || generation.current !== scope) { popup.close(); return; }
      const url = new URL(String(data.url));
      if (url.protocol !== "https:" || !["accounts.google.com", "login.microsoftonline.com", "login.live.com"].includes(url.hostname) || typeof data.state !== "string" || !/^web_[A-Za-z0-9_-]{43}$/.test(data.state)) throw new Error("O servidor retornou uma autorização inválida.");
      popup.location.href = url.toString(); pendingState.current = data.state;
      setMessage("Conclua a autorização na nova aba e volte ao portal. Aguardando confirmação…");
      const deadline = Date.now() + 15 * 60_000;
      async function poll() {
        if (!mounted.current || generation.current !== scope || pendingState.current !== data.state) return;
        if (Date.now() >= deadline) { pendingState.current = null; inFlight.current = false; setBusy(false); setMessage("A autorização expirou. Conecte novamente."); return; }
        try {
          const result = await request("concluir", "POST", { state: data.state });
          if (!mounted.current || generation.current !== scope || pendingState.current !== data.state) return;
          if (result.pronto === true) { pendingState.current = null; inFlight.current = false; setBusy(false); setMessage(result.conexao ? emailConnectionStatus(result.conexao) : "Autorização confirmada."); await reload(); return; }
          if (["ERRO", "EXPIRADO"].includes(result.status)) throw new Error(result.message ?? "Não foi possível concluir a conexão.");
          pollingTimer.current = setTimeout(() => void poll(), 3000);
        } catch (reason) {
          if (!mounted.current || generation.current !== scope) return;
          if (reason instanceof TypeError || (reason instanceof Error && "retryable" in reason && reason.retryable === true)) {
            pollingTimer.current = setTimeout(() => void poll(), 5000);
            return;
          }
          pendingState.current = null; inFlight.current = false; setBusy(false); setMessage(reason instanceof Error ? reason.message : "Não foi possível confirmar a conexão.");
        }
      }
      pollingTimer.current = setTimeout(() => void poll(), 2000);
    } catch (reason) { popup.close(); if (mounted.current && generation.current === scope) { inFlight.current = false; setBusy(false); setMessage(reason instanceof Error ? reason.message : "Não foi possível conectar."); } }
  }
  async function disconnect(id: string) {
    if (inFlight.current) return;
    const scope = generation.current;
    if (!await askConfirm("Desconectar este e-mail e remover sua automação de recebimento?")) return;
    inFlight.current = true; setBusy(true); setMessage("");
    try { const data = await request(encodeURIComponent(id), "DELETE"); await reload(); if (mounted.current && generation.current === scope) setMessage(data.aviso ?? data.message ?? "E-mail desconectado."); }
    catch (reason) { if (mounted.current && generation.current === scope) setMessage(reason instanceof Error ? reason.message : "Não foi possível desconectar."); }
    finally { if (mounted.current && generation.current === scope) { inFlight.current = false; setBusy(false); } }
  }
  async function checkForwarding() {
    const scope = generation.current;
    setCheckingForwarding(true);
    setForwardingUrl(null);
    setForwardingMessage("");
    try {
      const response = await fetch(`${apiUrl}/recebimento-faturas/unidades/${encodeURIComponent(unitId)}/confirmacao-gmail`, {
        headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
      });
      const result = await response.json();
      if (!mounted.current || generation.current !== scope) return;
      if (!response.ok) throw new Error(result.message ?? "Não foi possível consultar a confirmação.");
      if (!result.url) {
        setForwardingMessage("A confirmação ainda não chegou. Adicione o endereço no Gmail, aguarde alguns instantes e consulte novamente.");
        return;
      }
      const url = new URL(result.url);
      if (url.protocol !== "https:" || !["mail-settings.google.com", "mail.google.com"].includes(url.hostname) || url.username || url.password) {
        throw new Error("O endereço de confirmação do Gmail é inválido.");
      }
      setForwardingUrl(url.href);
    } catch (error) {
      if (mounted.current && generation.current === scope) setForwardingMessage(error instanceof Error ? error.message : "Não foi possível consultar a confirmação.");
    } finally {
      if (mounted.current && generation.current === scope) setCheckingForwarding(false);
    }
  }
  const gmail = connectionState(connections.find(connection => connection.provedor === "GMAIL" && connection.status !== "REVOGADA"));
  const gmailStatus = emailConnectionState(gmail);
  const outlookConnected = connections.some(connection => connection.provedor === "OUTLOOK" && emailConnectionState(connectionState(connection)) === "CONECTADO");
  return <div className="automatic-provider-setup"><h3>Como deseja configurar?</h3>
    <p>Use o e-mail que recebe as faturas da concessionária. Você pode autorizar a leitura diretamente ou criar uma regra de encaminhamento.</p>
    <p className="automatic-callout">No Gmail, autorize a leitura no Google. O status muda para <strong>Gmail conectado</strong> quando o servidor confirma a primeira consulta.</p><div className="email-provider-actions">
    <button className="provider-gmail" disabled={busy || gmailStatus === "CONECTADO" || gmailStatus === "VALIDANDO"} type="button" onClick={() => void connect("GMAIL")}><GmailLogo/>{gmailConnectionLabel(gmail)}</button>
    <button className="provider-outlook" disabled={busy || outlookConnected} type="button" onClick={() => void connect("OUTLOOK")}><OutlookLogo/>{outlookConnected ? "Hotmail / Outlook automático ativo" : "Conectar Hotmail / Outlook"}</button>
  </div>
  {gmailStatus === "VALIDANDO" ? <p role="status">Autorização recebida. Aguardando a primeira consulta do servidor.</p> : null}
  {connections.length ? <div className="automatic-connections">{connections.map(connection => <article key={String(connection.id)}><div className="automatic-connection-copy"><strong>{String(connection.provedor ?? "E-mail")} · {String(connection.email_conectado ?? connection.email ?? "")}</strong><span>{emailConnectionStatus(connection)}</span>{connectionState(connection)?.erro ? <small>{connectionState(connection)?.erro}</small> : null}</div>{connection.id ? <button disabled={busy} type="button" onClick={() => void disconnect(String(connection.id))}>Desconectar</button> : null}</article>)}</div> : null}
  {message ? <p role="status" className="automatic-message">{message}</p> : null}
  {pendingState.current ? <button type="button" onClick={() => { pendingState.current = null; inFlight.current = false; generation.current++; requestController.current?.abort(); if (pollingTimer.current) clearTimeout(pollingTimer.current); setBusy(false); setMessage("Espera cancelada. A autorização no provedor pode ser retomada conectando novamente."); }}>Cancelar espera</button> : null}
    <section id="automatic-manual-guide" className="automatic-manual-guide" aria-labelledby="automatic-manual-title">
      <h3 id="automatic-manual-title">Configuração manual</h3>
      <article>
        <h4><GmailLogo/> Gmail</h4>
        <ol>
          <li>Abra <strong>Configurações → Ver todas as configurações → Encaminhamento e POP/IMAP</strong> e escolha <strong>Adicionar um endereço de encaminhamento</strong>.</li>
          <li>Cole o endereço exclusivo desta tela e confirme. O Gmail enviará uma mensagem de confirmação para esse endereço.</li>
          <li>Consulte a confirmação abaixo. Quando o link aparecer, abra-o e confirme o endereço no Gmail.</li>
          <li>Em <strong>Filtros e endereços bloqueados → Criar um filtro</strong>, pesquise por <code>from:(fatura@cemig) has:attachment filename:pdf</code>.</li>
          <li>Clique em <strong>Criar filtro</strong>, marque <strong>Encaminhar para</strong>, selecione o endereço confirmado e salve.</li>
        </ol>
        <button type="button" disabled={checkingForwarding} onClick={() => void checkForwarding()}>{checkingForwarding ? "Procurando confirmação…" : "Consultar confirmação do Gmail"}</button>
        {forwardingUrl ? <p><a href={forwardingUrl} target="_blank" rel="noopener noreferrer">Abrir confirmação no Gmail</a></p> : null}
        {forwardingMessage ? <p role="status">{forwardingMessage}</p> : null}
      </article>
      <article>
        <h4><OutlookLogo/> Outlook / Hotmail</h4>
        <ol>
          <li>Abra <strong>Configurações → E-mail → Regras</strong> e escolha <strong>Adicionar nova regra</strong>.</li>
          <li>Dê o nome <strong>Fatura CEMIG — Andrade Energy</strong>.</li>
          <li>Configure as condições <strong>De: fatura@cemig</strong> e <strong>Possui anexo</strong>.</li>
          <li>Em <strong>Encaminhar para</strong>, cole o endereço exclusivo e salve a regra.</li>
        </ol>
      </article>
      <p>O portal processa os PDFs válidos e identifica a UC pelo documento. As demais mensagens continuam na sua caixa de e-mail.</p>
    </section>
  </div>;
}
