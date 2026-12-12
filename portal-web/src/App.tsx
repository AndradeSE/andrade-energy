import { transferAttempt, type TransferAttempt } from "./transferAttempt";
import { apiFetch as fetch } from "./apiClient";
import { hasVerifiedSignature, validWalletResponse, sessionAccessType, safeRead, safeRemove, safeWrite } from "./flowSafety";
import { CSSProperties, FormEvent, MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import bulbImage from "./assets/lampada-dourada.png";
import defaultBrandLogo from "./assets/andrade-energy-logo-clara.png";
import generatorAppIcon from "./assets/app-gerador.png";
import consumerAppIcon from "./assets/app-consumidor.png";
import RecordEditForm from "./RecordEditForm";
import RealDiscountInfoWeb from "./RealDiscountInfoWeb";
import ConsumerInviteSignup from "./ConsumerInviteSignup";
import PublicSubscriptionSignup from "./PublicSubscriptionSignup";
import GeneratorInviteSignup from "./GeneratorInviteSignup";
import ContractWorkflowWeb from "./ContractWorkflowWeb";
import ConsumerContractSignatureWeb from "./ConsumerContractSignatureWeb";
import ContractLifecycleWeb from "./ContractLifecycleWeb";
import CollaboratorsPanel from "./CollaboratorsPanel";
import EmailProviderSetupWeb from "./EmailProviderSetupWeb";
import PrivacyRequestsWeb from "./PrivacyRequestsWeb";
import SolarAssistantWeb from "./SolarAssistantWeb";
import { findSolarSelection, type SolarFlow } from "./assistantFlows";
import { consumerEnergySummary } from "./consumerEnergySummary";
import { mergeNotificationIds, readNotificationIds } from "./notificationPreferences";
import "./mobile.css";
import "./download.css";

const APP_GERADOR_URL = String(import.meta.env.VITE_APP_GERADOR_DOWNLOAD_URL ?? "/downloads/andrade-energy-gerador.apk?v=2026-10-09").trim();
const APP_CONSUMIDOR_URL = String(import.meta.env.VITE_APP_CONSUMIDOR_DOWNLOAD_URL ?? "/downloads/andrade-energy-consumidor.apk?v=2026-10-09").trim();

type AccessType = "CONSUMIDOR" | "GERADOR";
type AdminWorkspace = "COMERCIAL" | "USINAS";
function readNotificationIdsFromStorage(key: string) {
  try { return readNotificationIds(localStorage, key); } catch { return []; }
}
type PortalSession = {
  token?: string;
  usuario?: {
    id?: string;
    nome?: string;
    email?: string;
    perfil?: string;
    cliente_id?: string;
    usina_id?: string;
    papel_empresa?: string;
    permissoes?: Record<string, boolean>;
  };
  accessType?: AccessType;
  adminWorkspace?: AdminWorkspace;
  [key: string]: unknown;
};
type WebRecord = Record<string, unknown>;
type PortalCompany = { nome: string; logo_url?: string | null; email_suporte?: string | null; cor_primaria: string; cor_secundaria: string; identidade_personalizada: boolean };
const DEFAULT_COMPANY: PortalCompany = { nome: "Andrade Energy", email_suporte: "contato@andradese.com.br", cor_primaria: "#087A46", cor_secundaria: "#F7D75C", identidade_personalizada: true };

function AppDownloadLink({
  href,
  app,
  description,
  detailed = false,
}: {
  href: string;
  app: "Gerador" | "Consumidor";
  description: string;
  detailed?: boolean;
}) {
  const [downloading, setDownloading] = useState(false);
  return <a
    href={href || undefined}
    className={`${!href ? "disabled" : ""}${downloading ? " downloading" : ""}`.trim() || undefined}
    aria-disabled={!href}
    aria-busy={downloading}
    aria-label={`Baixar aplicativo Andrade Energy ${app} para Android`}
    download
    onClick={() => {
      if (!href) return;
      setDownloading(true);
      window.setTimeout(() => setDownloading(false), 12000);
    }}
  >
    <b aria-hidden="true">{downloading ? <i className="download-spinner"/> : app === "Gerador" ? "G" : "C"}</b>
    <span>
      <strong>{downloading ? `Baixando app do ${app}...` : `Baixar app do ${app}`}</strong>
      <small>{downloading ? "O download foi iniciado. Acompanhe na barra do navegador." : description}</small>
    </span>
    {detailed ? <em aria-hidden="true">{downloading ? "EM ANDAMENTO ↓" : "Baixar APK ↓"}</em> : null}
  </a>;
}

type PortalQuickAction = {
  label: string;
  detail: string;
  icon: string;
  onClick: () => void;
  badge?: boolean;
};

function PortalQuickAccess({ items, storageKey }: { items: PortalQuickAction[]; storageKey: string }) {
  const key = `andrade.portal.quick-access.${storageKey}.v1`;
  const [lastUsed, setLastUsed] = useState(() => safeRead(localStorage, key) ?? "");
  const ordered = lastUsed
    ? [...items].sort((a, b) => Number(b.label === lastUsed) - Number(a.label === lastUsed))
    : items;
  return <section className="portal-quick-access" aria-label="Acesso rápido">
    <header><strong>Acesso rápido</strong><small>O último acesso aparece primeiro</small></header>
    <div>{ordered.map((item) => <button key={item.label} onClick={() => { safeWrite(localStorage, key, item.label); setLastUsed(item.label); item.onClick(); }}>
      {item.badge ? <em>NOVO</em> : null}<b aria-hidden="true">{item.icon}</b><span><strong>{item.label}</strong><small>{item.detail}</small></span>
    </button>)}</div>
  </section>;
}

function AdminWorkspaceChoice({ name, onChoose, onLogout }: { name?: string; onChoose: (workspace: AdminWorkspace) => void; onLogout: () => void }) {
  return <main className="admin-workspace-page">
    <section className="admin-workspace-hero"><span className="brand-logo-wrap"><AnimatedLogo /><img className="brand-lightbulb" src={bulbImage} alt="" aria-hidden="true" /></span><small>ACESSO ADMINISTRATIVO</small><h1>Olá, {name ?? "Administrador"}</h1><p>Escolha o ambiente que deseja acessar. A administração comercial fica separada da operação das usinas.</p></section>
    <section className="admin-workspace-options">
      <button onClick={() => onChoose("COMERCIAL")}><i className="commercial">$</i><span><strong>Gestão Comercial</strong><small>Planos, assinaturas, mensalidades, equipe e contas geradoras.</small><em>Acessar ambiente →</em></span></button>
      <button onClick={() => onChoose("USINAS")}><i className="plants">☀</i><span><strong>Gestão de Usinas</strong><small>Usinas, clientes, unidades, geração, faturas, carteira e operação.</small><em>Acessar ambiente →</em></span></button>
      <button className="admin-workspace-logout" onClick={onLogout}>Sair da conta</button>
    </section>
  </main>;
}

const API_URL = "/api";

const STATUS_PT: Record<string, string> = {
  DONE: "Concluída",
  PENDING: "Pendente",
  AUTHORIZING: "Em autorização",
  REFUSED: "Recusada",
  FAILED: "Falhou",
  CANCELLED: "Cancelada",
  RECEIVED: "Recebida",
  CONFIRMED: "Confirmada",
  ACTIVE: "Ativa",
  INACTIVE: "Inativa",
};
function formatPortalValue(field: string, value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value);
  if (/status|situacao/i.test(field))
    return STATUS_PT[text.toUpperCase()] ?? text;
  if (/competencia|referencia/i.test(field) && /^\d{4}-\d{2}$/.test(text))
    return `${text.slice(5, 7)}/${text.slice(0, 4)}`;
  if (
    (/data|vencimento|criado|atualizado|pagamento|competencia|referencia/i.test(field) ||
      /^\d{4}-\d{2}-\d{2}T/.test(text)) &&
    /^\d{4}-\d{2}-\d{2}/.test(text)
  )
    return new Date(`${text.slice(0, 10)}T12:00:00`).toLocaleDateString(
      "pt-BR",
    );
  if (
    /valor|receita|economia|saldo/i.test(field) &&
    Number.isFinite(Number(value))
  )
    return Number(value).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  return text;
}

function Icon({
  name,
}: {
  name: "user" | "sun" | "arrow" | "mail" | "lock" | "eye" | "check" | "search";
}) {
  const paths = {
    user: (
      <>
        <path d="M20 21a8 8 0 0 0-16 0" />
        <circle cx="12" cy="7" r="4" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
        <circle cx="12" cy="12" r="2.5" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function AnimatedLogo() {
  return (
    <svg
      className="animated-brand-logo"
      viewBox="0 0 790 220"
      role="img"
      aria-label="Andrade Energy"
    >
      <defs>
        <linearGradient id="leafGreen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5cf2a7" />
          <stop offset="0.48" stopColor="#20cf7a" />
          <stop offset="1" stopColor="#079454" />
        </linearGradient>
      </defs>
      <g className="logo-sun">
        <path d="M26 179 C35 72 96 31 153 34 C202 36 229 72 235 127" />
      </g>
      <path
        className="logo-a"
        d="M45 190 L142 18 L237 190 L194 190 L142 94 L89 190 Z"
      />
      <g className="logo-wordmark">
        <text x="255" y="132">
          NDRADE
        </text>
        <line
          className="logo-energy-line-left"
          x1="258"
          y1="180"
          x2="318"
          y2="180"
        />
        <text className="logo-energy" x="338" y="191">
          ENERGY
        </text>
        <path
          className="logo-energy-line-right logo-energy-cable"
          d="M580 180 H645 C660 180 662 172 651 169 C639 166 638 160 650 157 L650 153"
        />
      </g>
      <g className="logo-leaf-element">
        <path
          className="logo-leaf-shape"
          d="M25 184 C74 176 102 147 141 134 C183 120 226 128 276 151 C224 144 190 150 151 172 C109 196 65 204 25 184 Z"
        />
        <path
          className="logo-leaf-vein"
          d="M42 184 C93 179 139 160 194 145 C219 138 242 142 263 149"
        />
        <path
          className="logo-leaf-vein soft"
          d="M108 174 C113 161 121 151 134 139 M157 158 C164 145 174 137 187 132"
        />
      </g>
    </svg>
  );
}

function readSession(): PortalSession | null {
  try {
    const stored = safeRead(sessionStorage, "andrade_energy_portal_session");
    return stored ? (JSON.parse(stored) as PortalSession) : null;
  } catch {
    try { safeRemove(sessionStorage, "andrade_energy_portal_session"); } catch { /* O navegador pode bloquear armazenamento. */ }
    return null;
  }
}

function ClientOverview({
  data,
  onNavigate,
  companyName,
  onConfigureAutomaticBilling,
}: {
  data: WebRecord | null;
  onNavigate: (section: string) => void;
  companyName: string;
  onConfigureAutomaticBilling?: () => void;
}) {
  const energySummary = consumerEnergySummary(data);
  const consumption = energySummary.consumed;
  const credits = energySummary.compensated;
  const savings = Number(data?.economiaMes ?? 0);
  const compensation = energySummary.percentage;
  const invoice = (
    data?.ultimaFatura && typeof data.ultimaFatura === "object"
      ? data.ultimaFatura
      : {}
  ) as WebRecord;
  return (
    <>
      <div className="client-hero">
        <div>
          <small>ECONOMIA NESTE MÊS</small>
          <strong>
            {savings.toLocaleString("pt-BR", {
              style: "currency",
              currency: "BRL",
            })}
          </strong>
          <span>Sua energia gerando valor todos os dias</span>
        </div>
        <div className="client-orbit">
          <b>{compensation}%</b>
          <small>compensado</small>
        </div>
      </div>
      <PortalQuickAccess storageKey="consumidor-home" items={[
        { icon: "▤", label: `Faturas ${companyName}`, detail: "Cobranças e pagamentos", onClick: () => onNavigate("Faturas") },
        { icon: "⌁", label: `Fatura ${String(data?.distribuidora ?? "da concessionária")}`, detail: "Conta de energia original", onClick: () => onNavigate("Contas de luz") },
        { icon: "↥", label: "Anexar fatura da concessionária", detail: "Vincular uma conta ao seu CPF", onClick: () => onNavigate("Perfil") },
        ...(onConfigureAutomaticBilling ? [{ icon: "✉", label: "Envio automático de faturas", detail: "Conta da UC selecionada", onClick: onConfigureAutomaticBilling }] : []),
        { icon: "↗", label: "Economia", detail: "Histórico e evolução", onClick: () => onNavigate("Economia") },
        { icon: "≡", label: "Contrato", detail: "Dados da unidade", onClick: () => onNavigate("Contratos") },
      ]} />
      <div className="dashboard-metrics top-metrics client-metrics">
        <article>
          <small>Consumo</small>
          <strong>{consumption.toLocaleString("pt-BR")} kWh</strong>
          <span>Competência atual</span>
        </article>
        <article>
          <small>Energia recebida</small>
          <strong>{credits.toLocaleString("pt-BR")} kWh</strong>
          <span className="metric-up">Energia compensada</span>
        </article>
        <article>
          <small>Minha unidade</small>
          <strong>{String(data?.uc ?? "—")}</strong>
          <span>
            {String(data?.distribuidora ?? "Distribuidora não informada")}
          </span>
        </article>
        <article>
          <small>Última fatura</small>
          <strong>
            {Number(invoice.valor ?? 0).toLocaleString("pt-BR", {
              style: "currency",
              currency: "BRL",
            })}
          </strong>
          <span>{formatPortalValue("competencia", invoice.competencia ?? "Sem competência")}</span>
        </article>
      </div>
      <div className="client-columns">
        <article className="consumption-card">
          <div className="card-heading">
            <div>
              <small>CONSUMO E ENERGIA</small>
              <h2>Balanço da sua energia</h2>
            </div>
          </div>
          <div className="energy-balance">
            <div>
              <span style={{ width: "100%" }} />
              <small>Consumo</small>
              <strong>{consumption.toLocaleString("pt-BR")} kWh</strong>
            </div>
            <div>
              <span className="credit" style={{ width: `${compensation}%` }} />
              <small>Energia recebida</small>
              <strong>{credits.toLocaleString("pt-BR")} kWh</strong>
            </div>
          </div>
          <p>
            {compensation}% do consumo desta competência foi compensado por
            energia limpa.
          </p>
        </article>
        <article className="invoice-card">
          <small>PRÓXIMO VENCIMENTO</small>
          <h2>{formatPortalValue("vencimento", invoice.vencimento ?? "Não informado")}</h2>
          <p>Referência {formatPortalValue("competencia", invoice.competencia ?? "—")}</p>
          <button onClick={() => onNavigate("Faturas")}>
            Ver minhas faturas →
          </button>
        </article>
      </div>
      <div className="smart-row">
        <div>
          <span className="smart-icon">☀</span>
          <div>
            <small>RESULTADO SUSTENTÁVEL</small>
            <strong>
              Você economizou{" "}
              {savings.toLocaleString("pt-BR", {
                style: "currency",
                currency: "BRL",
              })}{" "}
              nesta competência usando energia renovável.
            </strong>
          </div>
        </div>
        <button onClick={() => onNavigate("Economia")}>Ver histórico →</button>
      </div>
    </>
  );
}

function GeneratorInvitePanel({ token }: { token: string }) {
  const [form, setForm] = useState({ nome: "", cpf: "", email: "", perfil: "GESTOR" });
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [accounts, setAccounts] = useState<WebRecord[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [commercial, setCommercial] = useState<any>(null);
  const [selectedAccount, setSelectedAccount] = useState<WebRecord | null>(null);
  const loadAccounts = async () => {
    setLoadingAccounts(true);
    try {
      const response = await fetch(`${API_URL}/usuarios/geradores`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Não foi possível carregar as contas.");
      setAccounts(Array.isArray(data) ? data : []);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão."); } finally {
      setLoadingAccounts(false);
    }
  };
  useEffect(() => {
    void loadAccounts();
    void fetch(`${API_URL}/comercial/painel`, { headers: { Authorization: `Bearer ${token}` } }).then((response) => response.ok ? response.json() : null).then(setCommercial).catch(() => undefined);
  }, [token]);
  async function submitInvite(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/convites/geradores`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.message ?? "Não foi possível criar o convite.");
      setMessage(
        data.emailEnviado
          ? "Convite enviado por e-mail com sucesso."
          : `Convite criado. Código: ${data.token}`,
      );
      setForm({ nome: "", cpf: "", email: "", perfil: "GESTOR" });
      await loadAccounts();
    } catch (reason) {
      setMessage(
        reason instanceof Error
          ? reason.message
          : "Não foi possível criar o convite.",
      );
    } finally {
      setSending(false);
    }
  }
  async function toggleAccount(account: WebRecord) {
    try {
    const response = await fetch(
      `${API_URL}/usuarios/geradores/${account.id}/status`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ativo: !account.ativo }),
      },
    );
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? `Conta ${account.ativo ? "desativada" : "ativada"} com sucesso.`
        : (data.message ?? "Não foi possível alterar a conta."),
    );
    if (response.ok) await loadAccounts();

    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão. Tente novamente."); }
  }
  return (
    <div className="admin-generator-stack">
      <div className="section-workspace invite-workspace">
        <div>
          <span className="section-label">ACESSO ADMINISTRATIVO</span>
          <h2>Criar acesso administrativo ou gerador</h2>
          <p>
            Somente uma conta administradora pode liberar novos administradores
            ou geradores. O convite expira em sete dias.
          </p>
        </div>
        <form onSubmit={submitInvite}>
          <label>
            Tipo de acesso
            <select value={form.perfil} onChange={(event) => setForm({ ...form, perfil: event.target.value })}>
              <option value="GESTOR">Gerador</option>
              <option value="ADMIN">Administrador</option>
            </select>
          </label>
          <label>
            Nome completo
            <input
              required
              value={form.nome}
              onChange={(event) =>
                setForm({ ...form, nome: event.target.value })
              }
            />
          </label>
          <label>
            CPF
            <input
              required
              maxLength={11}
              inputMode="numeric"
              value={form.cpf}
              onChange={(event) =>
                setForm({ ...form, cpf: event.target.value.replace(/\D/g, "") })
              }
            />
          </label>
          <label>
            E-mail
            <input
              required
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
            />
          </label>
          {message && <div className="invite-message">{message}</div>}
          <button disabled={sending}>
            {sending ? "Enviando..." : "Enviar convite seguro"}
          </button>
        </form>
      </div>
      <div className="section-workspace generator-accounts">
        <div className="data-toolbar">
          <div>
            <small>CONTAS GERADORAS</small>
            <strong>
              {accounts.length} conta{accounts.length === 1 ? "" : "s"}
            </strong>
          </div>
          <button onClick={() => void loadAccounts()}>Atualizar</button>
        </div>
        {loadingAccounts ? (
          <div className="data-state">Carregando contas...</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>E-mail</th>
                  <th>Perfil</th>
                  <th>Status</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr className="clickable-row" key={String(account.id)} onClick={() => setSelectedAccount(account)}>
                    <td>{String(account.nome ?? "—")}</td>
                    <td>{String(account.email ?? "—")}</td>
                    <td>{String(account.perfil ?? "—")}</td>
                    <td>
                      <span className="table-status">
                        {account.ativo ? "Ativa" : "Inativa"}
                      </span>
                    </td>
                    <td>
                      {account.perfil === "ADMIN" ? (
                        <small>Conta principal</small>
                      ) : (
                        <button
                          className="table-action"
                          onClick={(event) => { event.stopPropagation(); void toggleAccount(account); }}
                        >
                          {account.ativo ? "Desativar" : "Ativar"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {selectedAccount ? (() => { const generator = (commercial?.geradores ?? []).find((item:any)=>String(item.id)===String(selectedAccount.id)) ?? selectedAccount; const subscription = (commercial?.assinaturas ?? []).find((item:any)=>String(item.gerador_id)===String(selectedAccount.id) && item.status!=="CANCELADA"); return <article className="commercial-generator-detail account-generator-detail"><button aria-label="Fechar detalhes" onClick={()=>setSelectedAccount(null)}>×</button><div><small>INFORMAÇÕES DO GERADOR</small><h3>{String(generator.nome??"Gerador")}</h3><p>{String(generator.email??"E-mail não informado")} · {String(generator.telefone??"Telefone não informado")}</p></div><dl><div><dt>Conta</dt><dd>{generator.ativo?"Ativa":"Inativa"}</dd></div><div><dt>Assinatura</dt><dd>{subscription?.status??"Sem assinatura"}</dd></div><div><dt>Plano</dt><dd>{subscription?.plano?.nome??"Não vinculado"}</dd></div><div><dt>Vencimento</dt><dd>{subscription?.proximo_vencimento?new Date(`${subscription.proximo_vencimento}T12:00:00`).toLocaleDateString("pt-BR"):"—"}</dd></div><div><dt>Usinas</dt><dd>{generator.total_usinas??0}</dd></div><div><dt>UCs ativas</dt><dd>{generator.total_ucs_ativas??0}</dd></div></dl></article>; })() : null}
      </div>
    </div>
  );
}

function CompaniesPanel({ token }: { token: string }) {
  const [companies, setCompanies] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const emptyCompany = { nome: "", slug: "", razaoSocial: "", documento: "", emailSuporte: "", telefoneSuporte: "", dominio: "", logoUrl: "", corPrimaria: "#087A46", corSecundaria: "#F7D75C", identidadePersonalizada: true };
  const [form, setForm] = useState(emptyCompany);
  const [editingId, setEditingId] = useState<string | null>(null);
  const load = useCallback(async () => {
    const response = await fetch(`${API_URL}/empresas`, { headers: { Authorization: `Bearer ${token}` } });
    const payload = await response.json().catch(() => []);
    if (!response.ok) throw new Error(payload.message ?? "Não foi possível carregar as empresas.");
    setCompanies(Array.isArray(payload) ? payload : []);
  }, [token]);
  useEffect(() => { void load().catch((error) => setMessage(error.message)); }, [load]);
  function edit(company: any) {
    setEditingId(company.id);
    setForm({ nome: company.nome ?? "", slug: company.slug ?? "", razaoSocial: company.razao_social ?? "", documento: company.documento ?? "", emailSuporte: company.email_suporte ?? "", telefoneSuporte: company.telefone_suporte ?? "", dominio: company.dominio ?? "", logoUrl: company.logo_url ?? "", corPrimaria: company.cor_primaria ?? "#087A46", corSecundaria: company.cor_secundaria ?? "#F7D75C", identidadePersonalizada: Boolean(company.identidade_personalizada) });
    setMessage("");
  }
  function reset() { setEditingId(null); setForm(emptyCompany); }
  async function save(event: FormEvent) {
    try {
    event.preventDefault(); setMessage("");
    const response = await fetch(`${API_URL}/empresas${editingId ? `/${editingId}` : ""}`, { method: editingId ? "PATCH" : "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return setMessage(payload.message ?? "Não foi possível salvar a empresa.");
    const wasEditing = Boolean(editingId);
    reset();
    setMessage(wasEditing ? "Identidade da empresa atualizada." : "Empresa parceira cadastrada. Agora vincule seus administradores e sua assinatura.");
    await load();

    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão. Tente novamente."); }
  }
  return <div className="commercial-stack"><section className="commercial-home-hero"><div><small>ECOSSISTEMA ANDRADE ENERGY</small><h2>Empresas parceiras</h2><p>Cada ambiente possui usuários e operação isolados. Andrade Energy permanece como identidade padrão.</p></div><b>{companies.length}</b></section><div className="commercial-columns"><section className="section-workspace"><span className="section-label">{editingId ? "EDITAR EMPRESA" : "NOVA EMPRESA"}</span><h2>{editingId ? "Identidade e atendimento" : "Cadastrar parceira"}</h2><form className="commercial-form" onSubmit={save}><label>Nome<input required value={form.nome} onChange={(event)=>setForm({...form,nome:event.target.value})}/></label><div className="commercial-form-row"><label>Identificador (slug)<input value={form.slug} onChange={(event)=>setForm({...form,slug:event.target.value})}/></label><label>Razão social<input value={form.razaoSocial} onChange={(event)=>setForm({...form,razaoSocial:event.target.value})}/></label></div><label>CPF/CNPJ<input value={form.documento} onChange={(event)=>setForm({...form,documento:event.target.value})}/></label><div className="commercial-form-row"><label>E-mail de suporte<input type="email" value={form.emailSuporte} onChange={(event)=>setForm({...form,emailSuporte:event.target.value})}/></label><label>Telefone de suporte<input value={form.telefoneSuporte} onChange={(event)=>setForm({...form,telefoneSuporte:event.target.value})}/></label></div><label>Domínio<input placeholder="empresa.com.br" value={form.dominio} onChange={(event)=>setForm({...form,dominio:event.target.value})}/></label><label>URL da logo<input placeholder="https://..." value={form.logoUrl} onChange={(event)=>setForm({...form,logoUrl:event.target.value})}/></label><div className="commercial-form-row"><label>Cor principal<input type="color" value={form.corPrimaria} onChange={(event)=>setForm({...form,corPrimaria:event.target.value})}/></label><label>Cor de destaque<input type="color" value={form.corSecundaria} onChange={(event)=>setForm({...form,corSecundaria:event.target.value})}/></label></div><label className="checkbox-field"><input checked={form.identidadePersonalizada} type="checkbox" onChange={(event)=>setForm({...form,identidadePersonalizada:event.target.checked})}/> Usar logo e cores próprios</label><div className="company-form-actions"><button className="primary-action">{editingId ? "Salvar alterações" : "Cadastrar empresa"}</button>{editingId?<button className="secondary-action" type="button" onClick={reset}>Cancelar</button>:null}</div></form>{message?<div className="invite-message">{message}</div>:null}</section><section className="section-workspace"><span className="section-label">AMBIENTES ISOLADOS</span><h2>{companies.length} empresa(s)</h2><p className="company-list-hint">Selecione uma empresa para editar sua identidade visual e dados de atendimento.</p><div className="document-grid company-grid">{companies.map((company)=><button className={editingId===company.id?"company-card selected":"company-card"} key={company.id} onClick={()=>edit(company)}><b style={{background:company.cor_primaria,color:company.cor_secundaria}}>{String(company.nome).slice(0,2).toUpperCase()}</b><div><strong>{company.nome}</strong><small>{company.empresa_proprietaria?"Empresa proprietária · padrão":company.identidade_personalizada?"Identidade personalizada":"Identidade Andrade Energy"} · {company.ativo?"Ativa":"Inativa"}</small><em>{company.dominio || company.email_suporte || company.slug}</em></div><span>Editar →</span></button>)}</div></section></div></div>;
}

const REMEMBER_LOGIN_KEY = "andrade_energy_portal_remembered_login";

function readRememberedLogin(): { email: string; accessType: AccessType | null } {
  try {
    const stored = safeRead(localStorage, REMEMBER_LOGIN_KEY);
    if (!stored) return { email: "", accessType: null };
    const parsed = JSON.parse(stored) as { email?: unknown; accessType?: unknown };
    const rememberedType = parsed.accessType === "GERADOR" || parsed.accessType === "CONSUMIDOR"
      ? parsed.accessType
      : null;
    return {
      email: typeof parsed.email === "string" ? parsed.email : "",
      accessType: rememberedType,
    };
  } catch {
    safeRemove(localStorage, REMEMBER_LOGIN_KEY);
    return { email: "", accessType: null };
  }
}

function CommercialManagementPanel({ token }: { token: string }) {
  const transferInFlight = useRef(false);
  const transferRef = useRef<TransferAttempt | null>(null);
  const [transferring, setTransferring] = useState(false);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [monitorSearch, setMonitorSearch] = useState("");
  const [selectedGeneratorId, setSelectedGeneratorId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState<any>(null);
  const [wallet, setWallet] = useState<any>(null);
  const [walletForm, setWalletForm] = useState({ pixTipo:"CPF", pixChave:"", senhaAtual:"", codigoAutenticador:"", valor:"" });
  const [showArchivedSubscriptions, setShowArchivedSubscriptions] = useState(false);
  const primeiroVencimento = new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10);
  const [form, setForm] = useState({ geradorId: "", planoId: "", ciclo: "MENSAL", formaPagamento: "BOLETO", proximoVencimento: primeiroVencimento });
  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/comercial/painel`, { headers: { Authorization: `Bearer ${token}` } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message ?? "Não foi possível carregar a gestão comercial.");
      setData(payload);
      fetch(`${API_URL}/comercial/financeiro`, { headers: { Authorization: `Bearer ${token}` } }).then(async response => response.ok ? setWallet(await response.json()) : undefined).catch(()=>undefined);
      setForm((current) => ({ ...current, geradorId: current.geradorId || payload.geradores?.find((item: any) => item.perfil === "GESTOR")?.id || "", planoId: current.planoId || payload.planos?.[0]?.id || "" }));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha ao carregar."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [token]);
  const request = async (path: string, options: RequestInit) => {
    setMessage("");
    const response = await fetch(`${API_URL}${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(options.headers ?? {}) } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message ?? "Operação não concluída.");
    return payload;
  };
  const createSubscription = async (event: FormEvent) => {
    event.preventDefault();
    try { const result = await request("/comercial/assinaturas", { method: "POST", body: JSON.stringify({ ...form, diasTeste: 45, inicioEm: new Date().toISOString().slice(0, 10) }) }); setMessage(result.teste_concedido ? "Plano vinculado com 45 dias de teste antes da primeira cobrança." : "Plano vinculado. Este CPF já utilizou o teste gratuito; a assinatura foi ativada sem novo período de teste."); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível vincular."); }
  };
  const action = async (subscription: any, kind: "charge" | "status", status?: string) => {
    try {
      const result = await request(kind === "charge" ? `/comercial/assinaturas/${subscription.id}/cobrancas` : `/comercial/assinaturas/${subscription.id}/status`, kind === "charge" ? { method: "POST" } : { method: "PATCH", body: JSON.stringify({ status }) });
      setMessage(kind === "charge" ? "Cobrança gerada. O link já está disponível no histórico comercial." : "Situação da assinatura atualizada.");
      if (kind === "charge" && result.invoice_url) window.open(result.invoice_url, "_blank", "noopener,noreferrer");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ação não concluída."); }
  };
  const archiveSubscription = async (subscription: any) => {
    const restoring = Boolean(subscription.arquivada_em);
    if (!window.confirm(restoring ? "Restaurar esta assinatura na lista principal?" : "Arquivar esta assinatura cancelada? O histórico financeiro será preservado.")) return;
    try {
      await request(`/comercial/assinaturas/${subscription.id}/arquivo`, { method: "PATCH", body: JSON.stringify({ arquivada: !restoring }) });
      setMessage(restoring ? "Assinatura restaurada." : "Assinatura arquivada sem apagar o histórico.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível arquivar a assinatura."); }
  };
  const removeGenerator = async (generator: any) => {
    if (!window.confirm(`Remover o acesso de ${generator.nome ?? "este gerador"}? A assinatura será cancelada e o histórico financeiro será preservado.`)) return;
    try {
      await request(`/usuarios/geradores/${generator.id}`, { method: "DELETE" });
      setSelectedGeneratorId(null);
      setMessage("Gerador removido. O acesso e as cobranças futuras foram encerrados.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível remover o gerador."); }
  };
  const editPlan = (plan:any = {}) => setPlanForm({ id:plan.id, nome:plan.nome??"", descricao:plan.descricao??"", valorMensal:plan.valor_mensal??"", valorAnual:plan.valor_anual??"", limiteUsinas:plan.limite_usinas??"", limiteClientes:plan.limite_clientes??"", recursosTexto:(plan.recursos??[]).join("\n"), ativo:plan.ativo!==false });
  const savePlan = async (event:FormEvent) => { event.preventDefault(); try { await request(planForm.id?`/comercial/planos/${planForm.id}`:"/comercial/planos", { method:planForm.id?"PUT":"POST", body:JSON.stringify({...planForm,recursos:String(planForm.recursosTexto).split("\n").map((item:string)=>item.trim()).filter(Boolean)}) }); setPlanForm(null); setMessage("Plano salvo. Os valores já foram atualizados no app e na página pública."); await load(); } catch(error){setMessage(error instanceof Error?error.message:"Não foi possível salvar o plano.");} };
  const saveWallet = async (automatic = wallet?.transferenciaAutomatica ?? false) => { try { const updated=await request("/comercial/financeiro",{method:"PUT",body:JSON.stringify({...walletForm,transferenciaAutomatica:automatic})});setWallet(updated);setWalletForm((current:any)=>({...current,pixChave:"",senhaAtual:"",codigoAutenticador:""}));setMessage("Dados de transferência atualizados."); } catch(error){setMessage(error instanceof Error?error.message:"Não foi possível salvar.");} };
  const withdraw = async (event: FormEvent) => {
    event.preventDefault(); if (transferInFlight.current) return;
    if (!wallet?.asaasConectado) return setMessage("Conecte a conta Asaas exclusiva das assinaturas antes de transferir.");
    const value = Number(String(walletForm.valor).replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return setMessage("Informe um valor válido e maior que zero.");
    if (!window.confirm(`Transferir ${value.toLocaleString("pt-BR", {style:"currency", currency:"BRL"})} para ${wallet?.pixChaveMascarada ?? "a chave cadastrada"}?`)) return;
    transferInFlight.current = true; setTransferring(true);
    try {
      transferRef.current = transferAttempt(transferRef.current, value, String(wallet.pixChaveMascarada ?? ""), () => `web-${crypto.randomUUID()}`);
      await request("/comercial/financeiro/transferencias", {method:"POST", headers:{"Idempotency-Key":transferRef.current.key}, body:JSON.stringify({valor:value, senhaAtual:walletForm.senhaAtual, codigoAutenticador:walletForm.codigoAutenticador, confirmacao:"TRANSFERIR"})});
      transferRef.current = null;
      setWalletForm(current => ({...current, valor:"", senhaAtual:"", codigoAutenticador:""}));
      await load(); setMessage("Transferência enviada ao Asaas comercial. Acompanhe o extrato.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível confirmar a transferência. Confira o extrato antes de tentar novamente."); }
    finally { transferInFlight.current = false; setTransferring(false); }
  };

  if (loading && !data) return <div className="data-state">Carregando gestão comercial...</div>;
  const money = (value: unknown) => Number(value ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dateValue = (value: unknown) => new Date(`${String(value ?? "").slice(0, 10)}T12:00:00`).getTime();
  const elapsedDays = (value: unknown) => Math.max(0, Math.floor((dateValue(new Date().toISOString()) - dateValue(value)) / 86_400_000));
  const monitored = (data?.assinaturas ?? []).filter((item: any) => ["TESTE", "ATIVA", "INADIMPLENTE", "SUSPENSA"].includes(String(item.status))).filter((item: any) => `${item.gerador?.nome ?? ""} ${item.gerador?.email ?? ""} ${item.plano?.nome ?? ""}`.toLowerCase().includes(monitorSearch.trim().toLowerCase()));
  const selectedGenerator = (data?.geradores ?? []).find((item: any) => String(item.id) === selectedGeneratorId);
  const selectedSubscription = (data?.assinaturas ?? []).find((item: any) => String(item.gerador_id) === selectedGeneratorId);
  return <div className="commercial-stack">
    <section className="commercial-home-hero"><div><small>GESTÃO DE GERADORES</small><h2>Operação comercial do software</h2><p>Geradores, licenças, planos, cobranças e conformidade em uma visão profissional.</p></div><b>↗</b></section>
    <section className="commercial-finance" id="comercial-resumo"><article className="commercial-revenue"><small>RECEITA MENSAL PREVISTA</small><strong>{money(data?.resumo?.receitaMensalPrevista)}</strong><footer><span>Recebido {money(data?.financeiro?.recebidoNoMes)}</span><span>Pendente {money(data?.financeiro?.pendenteNoMes)}</span></footer></article><article className="commercial-wallet"><small>CARTEIRA COMERCIAL</small><strong>{money(data?.financeiro?.totalRecebido)}</strong><span>Total confirmado</span><footer><b>{data?.financeiro?.cobrancasPendentes ?? 0} pendentes</b><b className="danger-text">{data?.financeiro?.cobrancasVencidas ?? 0} vencidas</b></footer></article></section>
    <div className="commercial-metrics">
      <article><small>ASSINATURAS</small><strong>{data?.resumo?.total ?? 0}</strong><span>Contas comercializadas</span></article>
      <article><small>ATIVAS / TESTE</small><strong>{data?.resumo?.ativas ?? 0}</strong><span>Com acesso liberado</span></article>
      <article><small>INADIMPLENTES</small><strong className="danger-text">{data?.resumo?.inadimplentes ?? 0}</strong><span>Precisam de ação</span></article>
      <article><small>MRR PREVISTO</small><strong>{money(data?.resumo?.receitaMensalPrevista)}</strong><span>Receita mensal equivalente</span></article>
    </div>
    <section className="section-workspace" id="comercial-pagamentos"><div className="data-toolbar"><div><small>PAGAMENTOS E FATURAMENTO</small><strong>{data?.cobrancas?.length ?? 0} cobrança(s)</strong></div><span>{money(data?.financeiro?.vencidoNoMes)} vencido no mês</span></div><div className="data-table-wrap"><table className="data-table"><thead><tr><th>Gerador</th><th>Plano</th><th>Competência</th><th>Valor</th><th>Vencimento</th><th>Status</th><th></th></tr></thead><tbody>{(data?.cobrancas ?? []).map((item:any)=><tr key={item.id}><td>{item.assinatura?.gerador?.nome ?? "Gerador"}</td><td>{item.assinatura?.plano?.nome ?? "Licença"}</td><td>{item.competencia}</td><td>{money(item.valor)}</td><td>{item.vencimento ? new Date(`${item.vencimento}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td><td><span className={`table-status status-${String(item.status).toLowerCase()}`}>{item.status}</span></td><td>{item.bank_slip_url || item.invoice_url ? <a className="table-action" href={item.bank_slip_url ?? item.invoice_url} rel="noreferrer" target="_blank">Abrir</a> : "—"}</td></tr>)}</tbody></table></div>{!data?.cobrancas?.length?<div className="data-state">Nenhuma cobrança gerada até o momento.</div>:null}<p className="commercial-payment-note">A conciliação é automática pelo Asaas. Cartão e Pix recorrentes são opcionais; boleto, Pix e cobrança avulsa continuam disponíveis.</p></section>
    <section className="section-workspace commercial-monitor" id="comercial-monitoramento"><div className="data-toolbar"><div><small>MONITORAMENTO DE CLIENTES</small><strong>{monitored.length} cliente(s) ativo(s)</strong></div><input aria-label="Buscar cliente ativo" onChange={(event)=>setMonitorSearch(event.target.value)} placeholder="Buscar nome, e-mail ou plano" value={monitorSearch}/></div><div className="commercial-client-grid">{monitored.map((item:any)=>{const elapsed=elapsedDays(item.inicio_em);const trialTotal=item.fim_teste_em?Math.max(1,Math.floor((dateValue(item.fim_teste_em)-dateValue(item.inicio_em))/86_400_000)):45;const trialUsed=Math.min(trialTotal,elapsed);const remaining=Math.max(0,trialTotal-trialUsed);return <article className="commercial-client-card" key={item.id}><div className="commercial-client-heading"><span>{String(item.gerador?.nome??"G").charAt(0).toUpperCase()}</span><div><strong>{item.gerador?.nome??"Gerador"}</strong><small>{item.gerador?.email??"E-mail não informado"}</small></div><em className={`table-status status-${String(item.status).toLowerCase()}`}>{item.status}</em></div><div className="commercial-days"><b>{elapsed}<small>dias decorridos</small></b><span><strong>{item.plano?.nome??"Plano"}</strong><small>{String(item.ciclo??"").toLowerCase()} · início {new Date(`${item.inicio_em}T12:00:00`).toLocaleDateString("pt-BR")}</small></span></div>{item.status==="TESTE"?<><div className="commercial-trial-track"><i style={{width:`${Math.min(100,trialUsed/trialTotal*100)}%`}}/></div><div className="commercial-trial-legend"><span>{trialUsed} de {trialTotal} dias usados</span><strong>{remaining} dias restantes</strong></div></>:null}<footer><span><small>PRÓXIMO VENCIMENTO</small><strong>{item.proximo_vencimento?new Date(`${item.proximo_vencimento}T12:00:00`).toLocaleDateString("pt-BR"):"Não definido"}</strong></span><button onClick={()=>document.getElementById("comercial-assinaturas")?.scrollIntoView({behavior:"smooth"})}>Gerenciar →</button></footer></article>})}</div>{!monitored.length?<div className="data-state">Nenhum cliente ativo encontrado.</div>:null}</section>
    <section className="section-workspace commercial-generators-list">
      <div className="data-toolbar"><div><small>CONTAS GERADORAS</small><strong>{(data?.geradores ?? []).filter((item:any)=>item.perfil === "GESTOR").length} gerador(es)</strong></div></div>
      <div className="commercial-generator-grid">{(data?.geradores ?? []).filter((item:any)=>item.perfil === "GESTOR").map((item:any)=><button key={item.id} onClick={()=>setSelectedGeneratorId(String(item.id))}><b>{String(item.nome??"G").charAt(0).toUpperCase()}</b><span><strong>{item.nome??"Gerador"}</strong><small>{item.email??"E-mail não informado"}</small><em>{item.total_usinas??0} usina(s) · {item.total_ucs_ativas??0} UC(s) ativa(s)</em></span><i>Ver detalhes →</i></button>)}</div>
      {selectedGenerator ? <article className="commercial-generator-detail"><button aria-label="Fechar detalhes" onClick={()=>setSelectedGeneratorId(null)}>×</button><div><small>GERADOR SELECIONADO</small><h3>{selectedGenerator.nome}</h3><p>{selectedGenerator.email} · {selectedGenerator.telefone || "Telefone não informado"}</p></div><dl><div><dt>Status</dt><dd>{selectedGenerator.ativo ? "Ativo" : "Inativo"}</dd></div><div><dt>Plano</dt><dd>{selectedSubscription?.plano?.nome ?? "Sem assinatura"}</dd></div><div><dt>Assinatura</dt><dd>{selectedSubscription?.status ?? "Não contratada"}</dd></div><div><dt>Vencimento</dt><dd>{selectedSubscription?.proximo_vencimento ? new Date(`${selectedSubscription.proximo_vencimento}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</dd></div><div><dt>Usinas</dt><dd>{selectedGenerator.total_usinas ?? 0}</dd></div><div><dt>UCs ativas</dt><dd>{selectedGenerator.total_ucs_ativas ?? 0}</dd></div></dl><footer className="generator-remove-actions"><button className="table-action danger" onClick={()=>void removeGenerator(selectedGenerator)}>Remover gerador</button><small>Cancela o acesso e preserva o histórico comercial.</small></footer></article> : null}
    </section>
    {wallet?<section className="section-workspace commercial-transfer"><div className="data-toolbar"><div><small>TRANSFERÊNCIAS ASAAS</small><strong>{money(wallet.saldoDisponivel)} disponível</strong></div><span>{money(wallet.recebidoAssinaturas??data?.financeiro?.totalRecebido)} em assinaturas recebidas</span></div><form className="commercial-form" onSubmit={withdraw}><div className="commercial-form-row"><label>Tipo da chave Pix<select value={walletForm.pixTipo} onChange={e=>setWalletForm({...walletForm,pixTipo:e.target.value})}><option>CPF</option><option>CNPJ</option><option>EMAIL</option><option>PHONE</option><option>EVP</option></select></label><label>Chave Pix<input value={walletForm.pixChave} onChange={e=>setWalletForm({...walletForm,pixChave:e.target.value})} placeholder={wallet.pixChaveMascarada??"Informe a chave"}/></label></div>{wallet.pixTitularNome?<div className="commercial-pix-confirmation"><small>TITULAR VALIDADO</small><strong>{wallet.pixTitularNome}</strong><span>Confira o nome antes de ativar transferências automáticas.</span></div>:null}<label>Senha atual<input required type="password" value={walletForm.senhaAtual} onChange={e=>setWalletForm({...walletForm,senhaAtual:e.target.value})}/></label><div className="row-actions"><button type="button" className="table-action" onClick={()=>void saveWallet()}>Validar titular e salvar</button><button type="button" className="table-action" onClick={()=>void saveWallet(!wallet.transferenciaAutomatica)}>{wallet.transferenciaAutomatica?"Desativar transferência automática":"Ativar transferência automática"}</button></div><div className="commercial-form-row"><label>Valor da transferência<input inputMode="decimal" value={walletForm.valor} onChange={e=>setWalletForm({...walletForm,valor:e.target.value})} placeholder="0,00"/></label><button className="primary-action" disabled={transferring || !wallet?.asaasConectado}>{transferring ? "Enviando…" : "Transferir via Pix"}</button></div></form></section>:null}
    {wallet ? <FinancialAuthenticator token={token} base="/comercial/financeiro" active={Boolean(wallet.autenticadorAtivo)} password={walletForm.senhaAtual} code={walletForm.codigoAutenticador} onCode={code => setWalletForm(current => ({ ...current, codigoAutenticador: code }))} onActive={() => void load()} /> : null}
    <div className="commercial-columns">
      <section className="section-workspace" id="comercial-geradores">
        <span className="section-label">NOVA ASSINATURA</span><h2>Vincular plano ao gerador</h2><p>Crie o contrato comercial sem misturar a mensalidade do software com as faturas de energia.</p>
        <form className="commercial-form" onSubmit={createSubscription}>
          <label>Gerador<select required value={form.geradorId} onChange={(e) => setForm({ ...form, geradorId: e.target.value })}><option value="">Selecione</option>{(data?.geradores ?? []).filter((item: any) => item.perfil === "GESTOR").map((item: any) => <option key={item.id} value={item.id}>{item.nome} · {item.email}</option>)}</select></label>
          <label>Plano<select required value={form.planoId} onChange={(e) => setForm({ ...form, planoId: e.target.value })}>{(data?.planos ?? []).filter((item: any) => item.ativo).map((item: any) => <option key={item.id} value={item.id}>{item.nome} · {money(item.valor_mensal)}/mês</option>)}</select></label>
          <div className="commercial-form-row"><label>Ciclo<select value={form.ciclo} onChange={(e) => setForm({ ...form, ciclo: e.target.value })}><option value="MENSAL">Mensal</option><option value="ANUAL">Anual</option></select></label><label>Pagamento<select value={form.formaPagamento} onChange={(e) => setForm({ ...form, formaPagamento: e.target.value })}><option value="BOLETO">Boleto</option><option value="PIX">Pix</option><option value="CREDIT_CARD">Cartão</option></select></label></div>
          <label>Primeiro vencimento<input required type="date" value={form.proximoVencimento} onChange={(e) => setForm({ ...form, proximoVencimento: e.target.value })} /></label>
          <button className="primary-action">Ativar assinatura</button>
        </form>
      </section>
      <section className="section-workspace" id="comercial-planos"><div className="data-toolbar"><div><span className="section-label">PLANOS</span><h2>Valores e benefícios globais</h2></div><button onClick={()=>editPlan()}>Novo plano</button></div><p>As alterações desta área são refletidas no app, nas assinaturas futuras e na página pública de planos.</p>{(data?.planos ?? []).map((plan: any) => <button type="button" className="commercial-plan commercial-plan-edit" key={plan.id} onClick={()=>editPlan(plan)}><div><strong>{plan.nome}</strong><small>{plan.descricao}</small></div><b>{money(plan.valor_mensal)}<small>/mês</small></b><p>{(plan.recursos ?? []).join(" • ")}</p><span>Anual {money(plan.valor_anual)} · Editar →</span></button>)}{planForm?<form className="commercial-form plan-admin-form" onSubmit={savePlan}><h3>{planForm.id?"Editar plano":"Novo plano"}</h3><div className="commercial-form-row"><label>Nome<input required value={planForm.nome} onChange={e=>setPlanForm({...planForm,nome:e.target.value})}/></label><label>Descrição<input value={planForm.descricao} onChange={e=>setPlanForm({...planForm,descricao:e.target.value})}/></label></div><div className="commercial-form-row"><label>Mensal (R$)<input required inputMode="decimal" value={planForm.valorMensal} onChange={e=>setPlanForm({...planForm,valorMensal:e.target.value})}/></label><label>Anual (R$)<input required inputMode="decimal" value={planForm.valorAnual} onChange={e=>setPlanForm({...planForm,valorAnual:e.target.value})}/></label></div><div className="commercial-form-row"><label>Limite de usinas<input inputMode="numeric" value={planForm.limiteUsinas} onChange={e=>setPlanForm({...planForm,limiteUsinas:e.target.value})}/></label><label>Limite de clientes<input inputMode="numeric" value={planForm.limiteClientes} onChange={e=>setPlanForm({...planForm,limiteClientes:e.target.value})}/></label></div><label>Recursos, um por linha<textarea rows={7} value={planForm.recursosTexto} onChange={e=>setPlanForm({...planForm,recursosTexto:e.target.value})}/></label><label className="plan-active"><input type="checkbox" checked={planForm.ativo} onChange={e=>setPlanForm({...planForm,ativo:e.target.checked})}/> Plano disponível</label><div className="row-actions"><button type="button" className="table-action" onClick={()=>setPlanForm(null)}>Cancelar</button><button className="primary-action">Salvar em todo o sistema</button></div></form>:null}</section>
    </div>
    {message ? <div className="invite-message">{message}</div> : null}
    <section className="section-workspace" id="comercial-assinaturas"><div className="data-toolbar"><div><small>CARTEIRA COMERCIAL</small><strong>{(data?.assinaturas ?? []).filter((item:any)=>!item.arquivada_em).length} assinatura(s) na lista</strong></div><div className="row-actions"><button onClick={()=>setShowArchivedSubscriptions(value=>!value)}>{showArchivedSubscriptions?"Ver lista principal":"Ver arquivadas"}</button><button onClick={() => void load()}>Atualizar</button></div></div>
      <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Gerador</th><th>Plano</th><th>Ciclo</th><th>Valor</th><th>Vencimento</th><th>Status</th><th>Ações</th></tr></thead><tbody>{(data?.assinaturas ?? []).filter((item:any)=>showArchivedSubscriptions?Boolean(item.arquivada_em):!item.arquivada_em).map((item: any) => <tr key={item.id}><td><strong>{item.gerador?.nome ?? "—"}</strong><small className="table-subline">{item.gerador?.email ?? "—"}</small></td><td>{item.plano?.nome ?? "—"}</td><td>{item.ciclo}</td><td>{money(item.valor_contratado)}</td><td>{item.proximo_vencimento ? new Date(`${item.proximo_vencimento}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td><td><span className={`table-status status-${String(item.status).toLowerCase()}`}>{item.status}</span></td><td><div className="row-actions"><button className="table-action" onClick={() => void action(item, "charge")}>Cobrar</button><button className="table-action" onClick={() => void action(item, "status", item.status === "SUSPENSA" ? "ATIVA" : "SUSPENSA")}>{item.status === "SUSPENSA" ? "Reativar" : "Suspender"}</button><button className="table-action danger" onClick={() => window.confirm("Cancelar esta assinatura? O histórico será preservado.") && void action(item, "status", "CANCELADA")}>Cancelar</button>{item.status==="CANCELADA"?<button className="table-action" onClick={()=>void archiveSubscription(item)}>{item.arquivada_em?"Restaurar":"Arquivar"}</button>:null}</div></td></tr>)}</tbody></table></div>
    </section>
    <section className="section-workspace commercial-apps" id="comercial-aplicativos"><span className="section-label">APLICATIVOS</span><h2>Instalação dos aplicativos</h2><p>Baixe as versões atuais dos aplicativos. O aplicativo do Gerador libera um teste de 45 dias por CPF; reinstalar ou recriar a conta não renova o benefício.</p><div><AppDownloadLink href={APP_GERADOR_URL} app="Gerador" description="Gestão de usinas · teste de 45 dias" /><AppDownloadLink href={APP_CONSUMIDOR_URL} app="Consumidor" description="Faturas, economia e contratos" /></div>{!APP_GERADOR_URL || !APP_CONSUMIDOR_URL ? <small className="commercial-build-note">Nova versão em publicação. O botão será liberado assim que o APK atualizado estiver disponível.</small> : null}</section>
  </div>;
}

function AppDownloadsPanel({ type }: { type: AccessType }) {
  return <section className="section-workspace commercial-apps app-downloads-panel">
    <span className="section-label">APLICATIVOS ANDRADE ENERGY</span>
    <h2>Instale o aplicativo ideal para seu perfil</h2>
    <p>Baixe diretamente a versão Android mais recente. O app Gerador reúne a operação das usinas e a gestão comercial; o app Consumidor concentra faturas, economia e contratos.</p>
    <div>
      {type === "GERADOR" ? <AppDownloadLink href={APP_GERADOR_URL} app="Gerador" description="Gestão comercial e gestão de usinas · aprox. 141 MB" detailed /> : null}
      <AppDownloadLink href={APP_CONSUMIDOR_URL} app="Consumidor" description="Faturas, economia e contratos · aprox. 141 MB" detailed />
    </div>
    <small className="app-download-security">Arquivos oficiais para Android. Depois que o download terminar, abra o arquivo na área Downloads do celular para iniciar a instalação.</small>
  </section>;
}

function ProfilePanel({
  token,
  fallback,
  type,
}: {
  token: string;
  type: AccessType;
  fallback?: PortalSession["usuario"];
}) {
  const [profile, setProfile] = useState({
    nome: fallback?.nome ?? "",
    email: fallback?.email ?? "",
    telefone: "",
  });
  const [passwords, setPasswords] = useState({
    senhaAtual: "",
    novaSenha: "",
    confirmar: "",
  });
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [privacyType, setPrivacyType] = useState("ACESSO");
  const [privacyMessage, setPrivacyMessage] = useState("");
  const [sendingPrivacy, setSendingPrivacy] = useState(false);
  const [privacyRequests, setPrivacyRequests] = useState<Array<{ id: string; detalhes?: { tipo?: string; status?: string }; criado_em: string; usuarios?: { nome?: string; email?: string } }>>([]);
  const [myPrivacyRequests, setMyPrivacyRequests] = useState<Array<{ id: string; detalhes?: { tipo?: string; status?: string }; criado_em: string }>>([]);
  useEffect(() => {
    void fetch(`${API_URL}/auth/me?tipo=${type}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(async (response) => {
      if (response.ok) {
        const data = await response.json();
        setProfile({
          nome: data.nome ?? "",
          email: data.email ?? "",
          telefone: data.telefone ?? "",
        });
      }
    }).catch(() => setMessage("Não foi possível carregar o perfil. Tente novamente."));
  }, [token, type]);
  useEffect(() => {
    void fetch(`${API_URL}/privacidade/solicitacoes/minhas`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() : [])
      .then((items) => setMyPrivacyRequests(Array.isArray(items) ? items : []))
      .catch(() => undefined);
  }, [token]);
  useEffect(() => {
    if (!["ADMIN", "GESTOR"].includes(String(fallback?.perfil ?? ""))) return;
    void fetch(`${API_URL}/privacidade/solicitacoes`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() : [])
      .then((items) => setPrivacyRequests(Array.isArray(items) ? items : []))
      .catch(() => undefined);
  }, [fallback?.perfil, token]);
  async function saveProfile(event: FormEvent) {
    try {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    const response = await fetch(`${API_URL}/auth/me`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...profile, tipo: type }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? "Perfil atualizado com sucesso."
        : (data.message ?? "Não foi possível atualizar o perfil."),
    );


    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão. Tente novamente."); } finally { setSaving(false); }
  }
  async function savePassword(event: FormEvent) {
    try {
    event.preventDefault();
    setMessage("");
    if (passwords.novaSenha !== passwords.confirmar) {
      setMessage("A confirmação da nova senha não confere.");
      return;
    }
    setSaving(true);
    const response = await fetch(`${API_URL}/auth/me/senha`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        senhaAtual: passwords.senhaAtual,
        novaSenha: passwords.novaSenha,
      }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? "Senha alterada com sucesso."
        : (data.message ?? "Não foi possível alterar a senha."),
    );
    if (response.ok)
      setPasswords({ senhaAtual: "", novaSenha: "", confirmar: "" });


    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão. Tente novamente."); } finally { setSaving(false); }
  }
  async function requestPrivacy(event: FormEvent) {
    event.preventDefault();
    setSendingPrivacy(true);
    setPrivacyMessage("");
    try {
      const response = await fetch(`${API_URL}/privacidade/solicitacoes`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: privacyType }),
      });
      const data = await response.json().catch(() => ({}));
      setPrivacyMessage(response.ok ? `Pedido registrado. Protocolo: ${data.protocolo}.` : (data.message ?? "Não foi possível registrar o pedido."));
      if (response.ok) {
        void fetch(`${API_URL}/privacidade/solicitacoes/minhas`, { headers: { Authorization: `Bearer ${token}` } })
          .then((requests) => requests.ok ? requests.json() : [])
          .then((items) => { if (Array.isArray(items)) setMyPrivacyRequests(items); })
          .catch(() => undefined);
      }
    } catch {
      setPrivacyMessage("Não foi possível registrar o pedido. Tente novamente.");
    } finally {
      setSendingPrivacy(false);
    }
  }
  return (
    <div className="profile-grid">
      <section className="section-workspace profile-card">
        <span className="section-label">DADOS PESSOAIS</span>
        <h2>Seu perfil</h2>
        <div className="profile-avatar">
          {(profile.nome || "U").slice(0, 1).toUpperCase()}
        </div>
        <form onSubmit={saveProfile}>
          <label>
            Nome completo
            <input
              required
              value={profile.nome}
              onChange={(event) =>
                setProfile({ ...profile, nome: event.target.value })
              }
            />
          </label>
          <label>
            E-mail
            <input
              required
              type="email"
              value={profile.email}
              onChange={(event) =>
                setProfile({ ...profile, email: event.target.value })
              }
            />
          </label>
          <label>
            Telefone
            <input
              value={profile.telefone}
              onChange={(event) =>
                setProfile({ ...profile, telefone: event.target.value })
              }
            />
          </label>
          <button disabled={saving}>Salvar dados</button>
        </form>
      </section>
      <section className="section-workspace profile-card">
        <span className="section-label">SEGURANÇA</span>
        <h2>Alterar senha</h2>
        <p>
          Use uma senha exclusiva, com letras, números e caracteres especiais.
        </p>
        <form onSubmit={savePassword}>
          <label>
            Senha atual
            <input
              required
              type="password"
              value={passwords.senhaAtual}
              onChange={(event) =>
                setPasswords({ ...passwords, senhaAtual: event.target.value })
              }
            />
          </label>
          <label>
            Nova senha
            <input
              required
              minLength={8}
              type="password"
              value={passwords.novaSenha}
              onChange={(event) =>
                setPasswords({ ...passwords, novaSenha: event.target.value })
              }
            />
          </label>
          <label>
            Confirmar nova senha
            <input
              required
              minLength={8}
              type="password"
              value={passwords.confirmar}
              onChange={(event) =>
                setPasswords({ ...passwords, confirmar: event.target.value })
              }
            />
          </label>
          <button disabled={saving}>Atualizar senha</button>
        </form>
        {message && <div className="invite-message">{message}</div>}
      </section>
      <section className="section-workspace profile-card">
        <span className="section-label">PRIVACIDADE</span>
        <h2>Seus dados</h2>
        <p>Peça acesso, correção ou análise de eliminação. Não envie documentos ou dados sensíveis neste formulário.</p>
        <form onSubmit={requestPrivacy}>
          <label>Tipo de solicitação
            <select value={privacyType} onChange={(event) => setPrivacyType(event.target.value)}>
              <option value="CONFIRMACAO">Confirmar tratamento</option>
              <option value="ACESSO">Acessar meus dados</option>
              <option value="CORRECAO">Corrigir dados</option>
              <option value="ANONIMIZACAO_BLOQUEIO">Anonimização ou bloqueio</option>
              <option value="PORTABILIDADE">Portabilidade</option>
              <option value="ELIMINACAO">Analisar eliminação</option>
              <option value="OPOSICAO">Oposição ao tratamento</option>
              <option value="COMPARTILHAMENTO">Informações sobre compartilhamento</option>
              <option value="REVOGACAO_CONSENTIMENTO">Revogar consentimento, quando aplicável</option>
              <option value="INFORMACAO">Outras informações sobre o tratamento</option>
            </select>
          </label>
          <button disabled={sendingPrivacy} type="submit">{sendingPrivacy ? "Registrando..." : "Registrar pedido"}</button>
        </form>
        {privacyMessage ? <div className="invite-message" role="status">{privacyMessage}</div> : null}
      </section>
      <PrivacyRequestsWeb requests={myPrivacyRequests} />
      <PrivacyRequestsWeb requests={privacyRequests} received />
    </div>
  );
}

function AccountSettingsPanel() {
  const initial = (() => {
    try {
      return JSON.parse(
        safeRead(localStorage, "andrade_energy_preferences") ?? "null",
      );
    } catch {
      return null;
    }
  })() ?? { email: true, vencimentos: true, relatorios: false, compact: false };
  const [settings, setSettings] = useState<Record<string, boolean>>(initial);
  const [saved, setSaved] = useState(false);
  function toggle(key: string) {
    setSettings((current) => ({ ...current, [key]: !current[key] }));
    setSaved(false);
  }
  function save() {
    safeWrite(localStorage,
      "andrade_energy_preferences",
      JSON.stringify(settings),
    );
    setSaved(true);
  }
  return (
    <div className="settings-layout">
      <section className="section-workspace">
        <span className="section-label">PREFERÊNCIAS</span>
        <h2>Configurações da conta</h2>
        <p className="settings-lead">
          Escolha como deseja acompanhar sua energia e receber avisos do portal.
        </p>
        {[
          [
            "email",
            "Notificações por e-mail",
            "Avisos importantes sobre sua conta e documentos.",
          ],
          [
            "vencimentos",
            "Lembretes de vencimento",
            "Receba alertas antes do vencimento das faturas.",
          ],
          [
            "relatorios",
            "Resumo mensal",
            "Receba um relatório mensal de energia e economia.",
          ],
          [
            "compact",
            "Visualização compacta",
            "Exiba mais informações por linha nas tabelas.",
          ],
        ].map(([key, title, description]) => (
          <button
            type="button"
            className="setting-row"
            key={key}
            onClick={() => toggle(key)}
          >
            <span>
              <strong>{title}</strong>
              <small>{description}</small>
            </span>
            <i className={settings[key] ? "on" : ""}>
              <b />
            </i>
          </button>
        ))}
        <button className="settings-save" onClick={save}>
          Salvar preferências
        </button>
        {saved && (
          <div className="invite-message">
            Preferências salvas neste navegador.
          </div>
        )}
      </section>
      <aside className="security-summary">
        <small>CONTA PROTEGIDA</small>
        <strong>Sessão autenticada</strong>
        <p>Seus dados de energia são acessados somente após autenticação.</p>
        <span>✓ Conexão segura</span>
        <span>✓ Dados segregados por perfil</span>
        <span>✓ Controle de acesso ativo</span>
      </aside>
    </div>
  );
}

function FinancialAuthenticator({ token, base, active, password, code, onCode, onActive }: { token: string; base: string; active: boolean; password: string; code: string; onCode: (value: string) => void; onActive: () => void }) {
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(path: string, body: Record<string, string>) {
    const response = await fetch(`${API_URL}${base}/autenticador/${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message ?? "Não foi possível confirmar o autenticador.");
    return data;
  }
  async function begin() {
    setBusy(true); setMessage("");
    try { const data = await send("iniciar", { senhaAtual: password }); setSecret(data.segredo); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Falha ao iniciar."); }
    finally { setBusy(false); }
  }
  async function confirm() {
    setBusy(true); setMessage("");
    try { await send("confirmar", { codigo: code }); setSecret(""); onCode(""); onActive(); setMessage("Autenticador ativado."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Código inválido."); }
    finally { setBusy(false); }
  }
  return <section className="section-workspace"><h3>Proteção das transferências</h3><p>{active ? "Use um código novo do aplicativo autenticador para cada alteração da chave Pix, da automação ou transferência." : "Cadastre um aplicativo autenticador antes de movimentar dinheiro. Informe sua senha atual para começar."}</p>{!active && !secret ? <button type="button" disabled={busy || !password} onClick={() => void begin()}>Cadastrar autenticador</button> : null}{secret ? <p>Adicione uma conta manualmente no aplicativo autenticador com esta chave, mostrada apenas agora: <code>{secret}</code></p> : null}{active || secret ? <label>Código de 6 dígitos<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event => onCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label> : null}{secret ? <button type="button" disabled={busy || code.length !== 6} onClick={() => void confirm()}>Confirmar autenticador</button> : null}{message ? <p role="status">{message}</p> : null}</section>;
}

type WalletSummary = {
  status: string;
  asaasConectado: boolean;
  transferenciaAutomatica: boolean;
  autenticadorAtivo: boolean;
  pixTipo?: string | null;
  pixChaveMascarada?: string | null;
  saldoDisponivel: number;
  saldoPendente: number;
  totalRecebido: number;
  totalTransferido: number;
  transferencias: Array<Record<string, unknown>>;
};

function WalletPanel({ token }: { token: string }) {
  const transferInFlight = useRef(false);
  const transferRef = useRef<TransferAttempt | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [financialPassword, setFinancialPassword] = useState("");
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [form, setForm] = useState({
    pixTipo: "EMAIL",
    pixChave: "",
    transferenciaAutomatica: false,
  });
  const [withdrawal, setWithdrawal] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const money = (value: number) =>
    Number(value ?? 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  async function load() {
    const response = await fetch(`${API_URL}/carteira`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.message ?? "Não foi possível carregar a carteira.");
    if (!validWalletResponse(data)) throw new Error("Dados da carteira incompletos. Tente carregar novamente.");
    const translated = {
      ...data,
      transferencias: (data.transferencias ?? []).map((item: WebRecord) => ({
        ...item,
        status: formatPortalValue("status", item.status),
      })),
    };
    setWallet(translated);
    setForm((current) => ({
      ...current,
      pixTipo: data.pixTipo ?? "EMAIL",
      transferenciaAutomatica: Boolean(data.transferenciaAutomatica),
    }));
  }
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [token]);
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/carteira`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...form, senhaAtual: financialPassword, codigoAutenticador: authenticatorCode }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message ?? "Não foi possível salvar.");
      setWallet(data);
      setFinancialPassword(""); setAuthenticatorCode("");
      setForm((current) => ({ ...current, pixChave: "" }));
      setMessage("Preferências financeiras salvas com segurança.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  async function withdraw() {
    if (busy || transferInFlight.current) return;
    const value = Number(withdrawal.replace(",", "."));
    if (
      !Number.isFinite(value) || !(value > 0) ||
      !window.confirm(
        `Transferir ${money(value)} para sua chave Pix cadastrada?`,
      )
    )
      return;
    transferInFlight.current = true; setBusy(true);
    setMessage("");
    try {
      transferRef.current = transferAttempt(transferRef.current, value, String(wallet?.pixChaveMascarada ?? ""), () => `carteira-web-${crypto.randomUUID()}`);
      const response = await fetch(`${API_URL}/carteira/transferencias`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": transferRef.current.key,
        },
        body: JSON.stringify({ valor: value, senhaAtual: financialPassword, codigoAutenticador: authenticatorCode, confirmacao: "TRANSFERIR" }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message ?? "Transferência não concluída.");
      transferRef.current = null;
      setWithdrawal("");
      setFinancialPassword(""); setAuthenticatorCode("");
      setMessage("Transferência solicitada. Acompanhe o status no extrato.");
      await load().catch(() => setMessage("Transferência solicitada. Não foi possível atualizar o extrato agora."));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Falha na transferência.",
      );
    } finally {
      transferInFlight.current = false; setBusy(false);
    }
  }
  if (!wallet)
    return (
      <div className="section-workspace data-state">
        Carregando sua carteira...
      </div>
    );
  return (
    <div className="wallet-layout">
      <section className="wallet-hero">
        <div>
          <small>SALDO DISPONÍVEL</small>
          <strong>{money(wallet.saldoDisponivel)}</strong>
          <span>{money(wallet.saldoPendente)} a receber</span>
        </div>
        <i>R$</i>
      </section>
      <div className="wallet-metrics">
        <article>
          <small>Total recebido</small>
          <strong>{money(wallet.totalRecebido)}</strong>
        </article>
        <article>
          <small>Total transferido</small>
          <strong>{money(wallet.totalTransferido)}</strong>
        </article>
        <article>
          <small>Conta financeira</small>
          <strong>{wallet.asaasConectado ? "Conectada" : "Pendente"}</strong>
        </article>
      </div>
      <div className="wallet-columns">
        <FinancialAuthenticator token={token} base="/carteira" active={wallet.autenticadorAtivo} password={financialPassword} code={authenticatorCode} onCode={setAuthenticatorCode} onActive={() => void load()} />
        <section className="section-workspace wallet-settings">
          <span className="section-label">RECEBIMENTO</span>
          <h2>Destino e automação</h2>
          <p>
            Configure uma chave Pix exclusiva deste gerador. Os demais logins
            terão carteiras e destinos separados.
          </p>
          <form onSubmit={save}>
            <label>Senha atual<input type="password" autoComplete="current-password" value={financialPassword} onChange={event => setFinancialPassword(event.target.value)} /></label>
            <label>
              Tipo da chave
              <select
                value={form.pixTipo}
                onChange={(event) =>
                  setForm({ ...form, pixTipo: event.target.value })
                }
              >
                <option value="EMAIL">E-mail</option>
                <option value="CPF">CPF</option>
                <option value="CNPJ">CNPJ</option>
                <option value="PHONE">Telefone</option>
                <option value="EVP">Chave aleatória</option>
              </select>
            </label>
            <label>
              Chave Pix
              <input
                value={form.pixChave}
                onChange={(event) =>
                  setForm({ ...form, pixChave: event.target.value })
                }
                placeholder={wallet.pixChaveMascarada ?? "Informe sua chave"}
              />
            </label>
            <button
              type="button"
              className={`wallet-toggle ${form.transferenciaAutomatica ? "on" : ""}`}
              onClick={() =>
                setForm({
                  ...form,
                  transferenciaAutomatica: !form.transferenciaAutomatica,
                })
              }
            >
              <span>
                <strong>Transferir automaticamente</strong>
                <small>
                  Enviar para o Pix sempre que uma cobrança for recebida.
                </small>
              </span>
              <i>
                <b />
              </i>
            </button>
            <button disabled={busy} className="settings-save">
              Salvar configuração
            </button>
          </form>
        </section>
        <section className="section-workspace wallet-withdraw">
          <span className="section-label">SAQUE MANUAL</span>
          <h2>Transferir saldo</h2>
          <p>
            Destino atual:{" "}
            <strong>{wallet.pixChaveMascarada ?? "não configurado"}</strong>
          </p>
          <label>
            Valor disponível
            <input
              type="number"
              min="0.01"
              step="0.01"
              max={wallet.saldoDisponivel}
              value={withdrawal}
              onChange={(event) => setWithdrawal(event.target.value)}
              placeholder="0,00"
            />
          </label>
          <button
            disabled={
              busy || !wallet.pixChaveMascarada || wallet.saldoDisponivel <= 0
            }
            onClick={() => void withdraw()}
          >
            Transferir via Pix
          </button>
          <small>
            Por segurança, toda solicitação é registrada e validada antes do
            envio.
          </small>
        </section>
      </div>
      {message && <div className="invite-message">{message}</div>}
      <section className="section-workspace wallet-history">
        <div className="data-toolbar">
          <div>
            <small>EXTRATO</small>
            <strong>Últimas transferências</strong>
          </div>
          <button onClick={() => void load()}>Atualizar</button>
        </div>
        {wallet.transferencias.length ? (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Modalidade</th>
                  <th>Destino</th>
                  <th>Valor</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {wallet.transferencias.map((item, index) => (
                  <tr key={String(item.id ?? index)}>
                    <td>
                      {new Date(String(item.criado_em)).toLocaleDateString(
                        "pt-BR",
                      )}
                    </td>
                    <td>{String(item.modalidade ?? "—")}</td>
                    <td>{String(item.destino_mascarado ?? "—")}</td>
                    <td>{money(Number(item.valor))}</td>
                    <td>
                      <span className="table-status">
                        {String(item.status ?? "—")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="data-state">Nenhuma transferência realizada.</div>
        )}
      </section>
    </div>
  );
}

function SectionInsights({
  section,
  records,
}: {
  section: string;
  records: WebRecord[];
}) {
  if (
    ![
      "Operação",
      "Financeiro",
      "Economia",
      "Faturas",
      "Contratos",
      "Contas de luz",
    ].includes(section)
  )
    return null;
  const amounts = records.map((item) =>
    Number(
      item.receita_realizada ??
        item.receitaRealizada ??
        item.valor_total_unificado ??
        item.valor_total ??
        item.valor ??
        item.economia ??
        0,
    ),
  );
  const total = amounts.reduce(
    (sum, value) => sum + (Number.isFinite(value) ? value : 0),
    0,
  );
  const energy = records.reduce(
    (sum, item) =>
      sum +
      Number(
        item.energia_gerada ??
          item.energiaGerada ??
          item.consumo ??
          item.creditos ??
          0,
      ),
    0,
  );
  const bars = (
    amounts.length ? amounts.slice(-8) : [22, 38, 31, 54, 47, 65, 58, 78]
  ).map((value) =>
    Math.max(
      10,
      Math.min(100, value ? (value / Math.max(...amounts, value)) * 100 : 18),
    ),
  );
  return (
    <div className={`section-insights${section === "Financeiro" ? " finance-insights" : ""}`}>
      <article>
        <small>
          {section === "Financeiro"
            ? "RECEITA REALIZADA"
            : section === "Operação" || section === "Economia"
            ? "ENERGIA CONSOLIDADA"
            : "VALOR CONSOLIDADO"}
        </small>
        <strong>
          {section === "Operação" || section === "Economia"
            ? `${energy.toLocaleString("pt-BR")} kWh`
            : total.toLocaleString("pt-BR", {
                style: "currency",
                currency: "BRL",
              })}
        </strong>
        <span>
          {records.length} lançamento{records.length === 1 ? "" : "s"} no
          período
        </span>
      </article>
      <article className="mini-chart-card">
        <div>
          <small>EVOLUÇÃO</small>
          <strong>{section === "Financeiro" ? "Movimentações recentes" : "Últimos lançamentos"}</strong>
        </div>
        <div className="mini-bars">
          {bars.map((value, index) => (
            <i key={index} style={{ height: `${value}%` }} />
          ))}
        </div>
      </article>
      <article>
        <small>{section === "Financeiro" ? "FECHAMENTOS CONCLUÍDOS" : "STATUS DA CARTEIRA"}</small>
        <strong>
          {
            records.filter((item) =>
              /pago|ativo|fechado|aceito/i.test(String(item.status ?? "")),
            ).length
          }
        </strong>
        <span>registros concluídos ou ativos</span>
      </article>
    </div>
  );
}

function FinancialOverviewPanel({
  records,
  loading,
  error,
  onStartPdfBilling,
  onStartManualBilling,
  onConfigureAutomaticBilling,
  onOpenInvoices,
  token,
}: {
  records: WebRecord[];
  loading: boolean;
  error: string;
  onStartPdfBilling: () => void;
  onStartManualBilling: () => void;
  onConfigureAutomaticBilling: () => void;
  onOpenInvoices: () => void;
  token: string;
}) {
  const valueOf = (item: WebRecord) => Number(item.valor_total_unificado ?? item.valor_total ?? item.valor ?? 0);
  const total = records.reduce((sum, item) => sum + valueOf(item), 0);
  const received = records.filter((item) => /pago|recebido/i.test(String(item.status ?? ""))).reduce((sum, item) => sum + valueOf(item), 0);
  const overdue = records.filter((item) => /vencid|atras/i.test(String(item.status ?? ""))).reduce((sum, item) => sum + valueOf(item), 0);
  const open = Math.max(0, total - received);
  const percent = total > 0 ? Math.min(100, (received / total) * 100) : 0;
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  if (loading) return <div className="section-workspace data-state">Carregando visão financeira...</div>;
  if (error) return <div className="section-workspace data-state error-message">{error}</div>;
  return <div className="finance-overview">
    <section className="finance-overview-hero"><div><small>RECEITA DA CARTEIRA</small><strong>{money(received)}</strong><span>{percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do faturamento recebido</span></div><div className="finance-progress" aria-label={`${percent.toFixed(1)}% recebido`}><i style={{ width: `${percent}%` }} /></div></section>
    <section><span className="section-label">FATURAMENTO</span><div className="finance-overview-actions" aria-label="Opções de faturamento"><button onClick={onStartPdfBilling}><b>PDF</b><span><strong>Faturamento via PDF</strong><small>Selecionar conta da concessionária</small></span><i>→</i></button><button onClick={onStartManualBilling}><b>✎</b><span><strong>Faturamento manual</strong><small>Lançar uma competência sem PDF</small></span><i>→</i></button><button onClick={onConfigureAutomaticBilling}><b>✉</b><span><strong>Fatura automática</strong><small>Configurar recebimento por e-mail</small></span><i>→</i></button></div></section>
    <section className="finance-wallet-explicit"><span className="section-label">MOVIMENTAÇÃO FINANCEIRA</span><p>Recebíveis, chave Pix e transferências manuais ou automáticas.</p><WalletPanel token={token} /></section>
    <button className="finance-history-link" onClick={onOpenInvoices}>Consultar histórico completo de faturas <span>→</span></button>
    <section className="finance-overview-metrics"><article><small>FATURAMENTO TOTAL</small><strong>{money(total)}</strong><span>{records.length} fatura{records.length === 1 ? "" : "s"}</span></article><article><small>EM ABERTO</small><strong>{money(open)}</strong><span>Aguardando recebimento</span></article><article className={overdue > 0 ? "attention" : ""}><small>VENCIDO</small><strong>{money(overdue)}</strong><span>{overdue > 0 ? "Requer acompanhamento" : "Nenhuma pendência vencida"}</span></article></section>
  </div>;
}

function ManualBillingModal({ token, onClose, onSuccess }: { token: string; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ cliente: "", uc: "", referencia: "", vencimento: "", consumo: "", energiaCompensada: "", energiaInjetada: "", tarifaCheia: "", valorTotal: "", saldoAtual: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const numeric = (value: string) => Number(value.replace(/\./g, "").replace(",", "."));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.cliente.trim() || !form.uc.trim() || !form.referencia.trim() || !form.vencimento.trim() || !form.consumo || !form.tarifaCheia || !form.valorTotal) { setError("Preencha todos os campos obrigatórios."); return; }
    setSaving(true); setError("");
    try {
      const response = await fetch(`${API_URL}/faturas/manual/criar`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ ...form, consumo: numeric(form.consumo), energiaCompensada: numeric(form.energiaCompensada), energiaInjetada: numeric(form.energiaInjetada), tarifaCheia: numeric(form.tarifaCheia), valorTotal: numeric(form.valorTotal), saldoAtual: numeric(form.saldoAtual) }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message ?? "Não foi possível criar a fatura.");
      onSuccess(); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível criar a fatura."); }
    finally { setSaving(false); }
  }
  const field = (key: keyof typeof form, label: string, required = false, type = "text") => <label>{label}{required ? " *" : ""}<input required={required} type={type} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} /></label>;
  return <div className="modal-backdrop"><section className="modal-card manual-billing-modal"><button className="modal-close" type="button" onClick={onClose}>×</button><span className="section-label">FINANCEIRO</span><h2>Criar fatura manualmente</h2><p>Use os valores da competência. A UC precisa estar cadastrada e vinculada a uma usina.</p><form className="commercial-form" onSubmit={submit}>{field("cliente", "Nome do cliente", true)}{field("uc", "Unidade consumidora", true)}<div className="commercial-form-row">{field("referencia", "Competência (ex.: SET/2026)", true)}{field("vencimento", "Vencimento", true, "date")}</div><div className="commercial-form-row">{field("consumo", "Consumo (kWh)", true)}{field("tarifaCheia", "Tarifa cheia por kWh", true)}</div><div className="commercial-form-row">{field("energiaCompensada", "Energia compensada (kWh)")}{field("energiaInjetada", "Energia injetada (kWh)")}</div><div className="commercial-form-row">{field("valorTotal", "Valor atual da concessionária", true)}{field("saldoAtual", "Saldo atual (kWh)")}</div>{error ? <div className="error-message">{error}</div> : null}<button className="primary-action" disabled={saving}>{saving ? "Gerando..." : "Gerar fatura"}</button></form></section></div>;
}

function AutomaticBillingModal({ token, unit, accessType, onClose }: { token: string; unit: WebRecord; accessType: AccessType; onClose: () => void }) {
  const [receipt, setReceipt] = useState<WebRecord | null>(null);
  const [connections, setConnections] = useState<WebRecord[]>([]);
  const loadController = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const unitId = String(unit.id ?? "");
  const isGenerator = accessType === "GERADOR";
  const load = useCallback(async () => {
    if (!unitId) return;
    loadController.current?.abort(); const controller = new AbortController(); loadController.current = controller;
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [receiptResponse, connectionsResponse] = await Promise.all([
        fetch(`${API_URL}/recebimento-faturas/unidades/${unitId}`, { headers, signal: controller.signal }),
        fetch(`${API_URL}/conexoes-email/unidades/${unitId}`, { headers, signal: controller.signal }),
      ]);
      const receiptData = await receiptResponse.json().catch(() => ({}));
      const connectionsData = await connectionsResponse.json().catch(() => ({}));
      if (!receiptResponse.ok) throw new Error(receiptData.message ?? "Não foi possível carregar a configuração.");
      if (!connectionsResponse.ok) throw new Error(connectionsData.message ?? "Não foi possível consultar as conexões de e-mail.");
      if (controller.signal.aborted) return;
      setReceipt(receiptData);
      setConnections(Array.isArray(connectionsData.conexoes) ? connectionsData.conexoes : []);
    } catch (reason) {
      if (!controller.signal.aborted) { setReceipt(null); setMessage(reason instanceof Error ? reason.message : "Não foi possível carregar a configuração."); }
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }, [token, unitId]);
  useEffect(() => { void load(); return () => loadController.current?.abort(); }, [load]);

  async function toggle(active: boolean) {
    if (inFlight.current || loading || !receipt) return;
    inFlight.current = true; setBusy(true); setMessage("");
    try {
      const endpoint = isGenerator
        ? `/recebimento-faturas/geral/${active ? "ativar" : "desativar"}`
        : `/recebimento-faturas/unidades/${unitId}/${active ? "ativar" : "desativar"}`;
      const response = await fetch(`${API_URL}${endpoint}`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message ?? "Não foi possível salvar a configuração.");
      setMessage(data.mensagem ?? (active ? "Recebimento automático ativado." : "Recebimento automático desativado."));
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Não foi possível salvar."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  const active = Boolean(receipt?.ativo);
  return <div className="modal-backdrop"><section className="modal-card automatic-billing-modal"><button className="modal-close" type="button" disabled={busy} onClick={onClose}>×</button><span className="section-label">FATURA AUTOMÁTICA</span><h2>{isGenerator ? "Uma configuração para todas as UCs elegíveis" : `Recebimento da UC ${String(unit.numero ?? "selecionada")}`}</h2><p>{isGenerator ? "A configuração é única e atende todas as UCs cuja titularidade está definida como Gerador." : "Esta opção está disponível porque a titularidade das UCs foi definida como Consumidor pelo gerador."}</p><div className="automatic-scope"><b>✓</b><span><strong>{isGenerator ? "Todas as UCs elegíveis da operação" : "Unidade consumidora selecionada"}</strong><small>O sistema lê o PDF e identifica automaticamente a unidade correta.</small></span></div>{loading ? <p role="status">Carregando configuração…</p> : !receipt ? <button type="button" onClick={() => void load()}>Tentar carregar configuração novamente</button> : receipt.configurado === false ? <div className="error-message">O domínio de recebimento ainda não foi configurado no servidor.</div> : <><div className={`automatic-status ${active ? "active" : ""}`}><span><small>STATUS</small><strong>{active ? "Recebimento automático ativo" : "Recebimento automático desativado"}</strong></span><button disabled={busy} onClick={() => void toggle(!active)}>{busy ? "Salvando..." : active ? "Desativar" : "Ativar para todas"}</button></div>{active && receipt?.endereco ? <section className="email-setup-card"><div className="email-setup-heading"><span className="email-setup-icon">✉</span><div><small>ENDEREÇO EXCLUSIVO</small><strong>Encaminhe as contas para este endereço</strong><p>Use uma única regra de e-mail. Os PDFs das UCs do escopo serão reconhecidos automaticamente.</p></div></div><button className="automatic-address" type="button" onClick={() => { void navigator.clipboard.writeText(String(receipt.endereco)).then(() => setMessage("Endereço copiado.")).catch(() => setMessage("Não foi possível copiar. Selecione e copie o endereço exibido.")); }}><code>{String(receipt.endereco)}</code><span>Copiar</span></button><EmailProviderSetupWeb apiUrl={API_URL} token={token} unitId={unitId} accessType={accessType} connections={connections} reload={load} /></section> : null}</>}{message ? <div className="automatic-message">{message}</div> : null}</section></div>;
}

function UnitTools({
  unit,
  token,
  onChanged,
}: {
  unit: WebRecord;
  token: string;
  onChanged: () => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [latestInvoice, setLatestInvoice] = useState<WebRecord | null>(null);
  const [toolsRefresh, setToolsRefresh] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [contractRevision, setContractRevision] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingPdf, setPendingPdf] = useState<File | null>(null);
  const [pdfPassword, setPdfPassword] = useState("");
  const [pdfPasswordOpen, setPdfPasswordOpen] = useState(false);
  const [plants, setPlants] = useState<WebRecord[]>([]);
  const [allocation, setAllocation] = useState({
    usinaId: String(unit.usina_id ?? ""),
    modalidade: String(
      unit.modalidade_faturamento ?? unit.modalidade ?? "COMPENSACAO",
    ),
    percentual: String(unit.percentual_rateio ?? unit.percentual ?? ""),
    desconto: String(unit.desconto_percentual ?? unit.desconto ?? "40"),
    consumoMedio: String(unit.consumo_medio_kwh ?? ""),
    formatoFatura: unit.fatura_somente_andrade
      ? "SOMENTE_ANDRADE"
      : "UNIFICADA",
    gd1: unit.repassar_disponibilidade_gd1 === false ? "ABSORVER" : "REPASSAR",
    gd2: unit.repassar_disponibilidade_gd2 === false ? "ABSORVER" : "REPASSAR",
    fioB: unit.repassar_diferenca_fio_b_gd2 === false ? "ABSORVER" : "REPASSAR",
    tipoGd: String(unit.tipo_gd ?? ""),
    planoContrato: String(unit.plano_contrato ?? "COM_FIDELIDADE"),
  });
  useEffect(() => {
    const headers = { Authorization: `Bearer ${token}` };
    const unitNumber = String(unit.numero ?? unit.uc ?? "").trim();
    void Promise.all([
      unitNumber
        ? fetch(`${API_URL}/faturas?uc=${encodeURIComponent(unitNumber)}`, { headers })
        : Promise.resolve(null),
      unit.cliente_id
        ? fetch(`${API_URL}/clientes/${unit.cliente_id}/faturas-anexadas`, { headers })
        : Promise.resolve(null),
    ])
      .then(async ([invoiceResponse, attachedResponse]) => ({
        invoices: invoiceResponse?.ok ? await invoiceResponse.json() : [],
        attached: attachedResponse?.ok ? await attachedResponse.json() : [],
      }))
      .then((data) => {
        const invoices = Array.isArray(data.invoices)
          ? data.invoices
          : Array.isArray(data.invoices?.data)
            ? data.invoices.data
            : [];
        const attached = Array.isArray(data.attached) ? data.attached : [];
        const matchingAttachment = attached.find((item: WebRecord) => {
          const invoiceData = item?.dadosFatura && typeof item.dadosFatura === "object" ? item.dadosFatura as WebRecord : {};
          return String(invoiceData.uc ?? invoiceData.numero_instalacao ?? "").replace(/\D/g, "") === unitNumber.replace(/\D/g, "");
        });
        setLatestInvoice(invoices[0] ?? (matchingAttachment?.dadosFatura as WebRecord) ?? null);
      })
      .catch(() => undefined);
  }, [unit.id, token, toolsRefresh]);
  async function request(
    endpoint: string,
    method = "POST",
    body?: BodyInit,
    headers?: Record<string, string>,
    refreshParent = true,
  ) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(headers ?? {}) },
        body,
      });
      const data = await response.json().catch(() => ({}));
      setMessage(
        response.ok
          ? (data.mensagem ??
              data.message ??
              (data.endereco
                ? `Novo endereço: ${data.endereco}`
                : "Operação concluída."))
          : (data.message ?? "Não foi possível concluir."),
      );
      if (response.ok) {
        setToolsRefresh((value) => value + 1);
        if (refreshParent) onChanged();
      }
    } catch {
      setMessage("Não foi possível acessar o servidor. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  async function openAllocationEditor() {
    setEditOpen(true);
    if (plants.length) return;
    const response = await fetch(`${API_URL}/usinas`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json().catch(() => []);
    if (response.ok)
      setPlants(
        Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [],
      );
  }
  async function saveAllocation(event: FormEvent) {
    event.preventDefault();
    if (allocation.modalidade === "INJECAO" && (!allocation.percentual.trim() || !Number.isFinite(Number(allocation.percentual)) || Number(allocation.percentual) <= 0 || Number(allocation.percentual) > 100)) {
      setMessage("Informe o percentual de injeção entre 0,01% e 100%. Esse valor é definido pelo gerador.");
      return;
    }
    if (!allocation.usinaId || !unit.cliente_id) {
      setMessage(
        "Selecione a usina e confirme se a UC está vinculada a um cliente.",
      );
      return;
    }
    setBusy(true);
    const response = await fetch(
      `${API_URL}/usinas/${allocation.usinaId}/alocar-unidade`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clienteId: unit.cliente_id,
          numero: unit.numero ?? unit.uc,
          modalidade: allocation.modalidade,
          percentual: Number(allocation.percentual),
          desconto: Number(allocation.desconto),
          consumoMedio: Number(allocation.consumoMedio || 0),
          percentualRepasseDisponibilidade:
            allocation.gd2 === "REPASSAR" ? 100 : 0,
          repassarCustoDisponibilidadeGD1: allocation.gd1 === "REPASSAR",
          repassarCustoDisponibilidadeGD2: allocation.gd2 === "REPASSAR",
          repassarDiferencaFioBGD2: allocation.fioB === "REPASSAR",
          tipoGd: allocation.tipoGd || undefined,
          faturaSomenteAndrade: allocation.formatoFatura === "SOMENTE_ANDRADE",
          // Só a compensação usa sugestão pelo consumo médio. Na injeção,
          // o percentual é definido manualmente pelo gerador.
          calcularAutomaticamente: allocation.modalidade === "COMPENSACAO",
          revisaoContrato: true,
          planoContrato: allocation.planoContrato,
        }),
      },
    );
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    setMessage(
      response.ok
        ? "Configurações da UC atualizadas."
        : (data.message ?? "Não foi possível editar a UC."),
    );
    if (response.ok) {
      setEditOpen(false);
      setContractRevision(true);
      setContractOpen(true);
      onChanged();
    }
  }
  async function addInvoicePdf(file: File | null, password = "") {
    if (!file || !unit.cliente_id) return;
    setBusy(true);
    setMessage("");
    const body = new FormData();
    body.append("arquivo", file);
    if (password.trim()) body.append("senhaPdf", password.trim());
    try {
      const response = await fetch(`${API_URL}/clientes/${unit.cliente_id}/faturas-anexadas`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok && data.code === "PDF_PASSWORD_REQUIRED") {
        setPendingPdf(file);
        setPdfPasswordOpen(true);
        setMessage("Este PDF possui senha. Informe os 4 primeiros números do CPF do titular para validar.");
        return;
      }
      if (!response.ok) throw new Error(data.message ?? "Não foi possível ler o PDF.");
      const importedNumber = String(data?.dadosFatura?.uc ?? data?.dadosFatura?.numero_instalacao ?? "").replace(/\D/g, "");
      const currentNumber = String(unit.numero ?? unit.uc ?? "").replace(/\D/g, "");
      setMessage(importedNumber && currentNumber && importedNumber !== currentNumber
        ? `PDF lido e UC ${importedNumber} adicionada ao cliente.`
        : "PDF lido e dados da UC atualizados.");
      setToolsRefresh((value) => value + 1);
      setPendingPdf(null);
      setPdfPassword("");
      setPdfPasswordOpen(false);
      onChanged();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Não foi possível adicionar a UC pelo PDF.");
    } finally {
      if (pdfInputRef.current) pdfInputRef.current.value = "";
      setBusy(false);
    }
  }
  const unitFields = [
    ["Titular", unit.titular],
    ["Distribuidora", unit.distribuidora],
    ["Modalidade", unit.modalidade],
    ["Desconto", unit.desconto_percentual ?? unit.desconto],
    ["Rateio", unit.percentual_rateio ?? unit.percentual],
    ["Status", formatPortalValue("status", unit.status)],
  ];
  const selectedPlant = plants.find((plant) => String(plant.id) === allocation.usinaId);
  const detectedGd = String(
    selectedPlant?.tipo_gd ?? unit.tipo_gd ?? latestInvoice?.tipo_gd ?? latestInvoice?.tipoGd ?? "",
  ).toUpperCase();
  const usesGd1 = !detectedGd || detectedGd === "GD1" || detectedGd === "MISTA";
  const usesGd2 = !detectedGd || detectedGd === "GD2" || detectedGd === "MISTA";
  const detectedGdLabel =
    detectedGd === "GD1"
      ? "GD I"
      : detectedGd === "GD2"
        ? "GD II"
        : detectedGd === "MISTA"
          ? "GD I + GD II (mista)"
          : "Aguardando a primeira fatura";
  const projectedPlantProduction = Number(selectedPlant?.producao_media_12_meses ?? selectedPlant?.geracao_media ?? 0);
  useEffect(() => {
    if (!editOpen || allocation.modalidade !== "COMPENSACAO") return;
    const consumo = Math.max(0, Number(String(allocation.consumoMedio).replace(",", ".")) || 0);
    if (projectedPlantProduction <= 0 || consumo <= 0) return;
    const calculado = Math.min(100, consumo * 1.15 / projectedPlantProduction * 100).toFixed(2);
    setAllocation((atual) => atual.percentual === calculado ? atual : { ...atual, percentual: calculado });
  }, [allocation.consumoMedio, allocation.modalidade, editOpen, projectedPlantProduction]);
  const projectedInjectedEnergy = allocation.modalidade === "INJECAO"
    ? Math.max(0, projectedPlantProduction) * Math.max(0, Number(String(allocation.percentual).replace(",", "."))) / 100
    : 0;
  const projectedAllocatedEnergy = Math.max(0, projectedPlantProduction) * Math.max(0, Number(String(allocation.percentual).replace(",", ".")) || 0) / 100;
  const contractSummary = unit.contrato_resumo as WebRecord | undefined;
  const signedContract = hasVerifiedSignature(contractSummary);
  return (
    <article className={`unit-tool-card ${expanded ? "expanded" : ""}`}>
      <button
        className="unit-summary"
        type="button"
        onClick={() => setExpanded((value) => !value)}
      >
        <span>
          <small>UNIDADE CONSUMIDORA</small>
          <strong>{String(unit.numero ?? unit.uc ?? "Sem número")}</strong>
          <em>{String(unit.titular ?? unit.distribuidora ?? "")}</em>
        </span>
        <b>{expanded ? "Fechar detalhes ↑" : "Abrir UC →"}</b>
      </button>
      {expanded ? (
        <>
          <div className="unit-detail-grid">
            {unitFields
              .filter(
                ([, value]) =>
                  value !== undefined && value !== null && value !== "",
              )
              .map(([label, value]) => (
                <div key={String(label)}>
                  <small>{String(label)}</small>
                  <strong>{String(value)}</strong>
                </div>
              ))}
          </div>
          {editOpen ? (
            <form className="unit-edit-form" onSubmit={saveAllocation}>
              <label>Plano do contrato<select value={allocation.planoContrato} onChange={event => {
                const planoContrato = event.target.value;
                const gd = String(allocation.tipoGd || selectedPlant?.tipo_gd || unit.tipo_gd || "").toUpperCase();
                setAllocation({ ...allocation, planoContrato, desconto: planoContrato === "SEM_FIDELIDADE" && ["GD1", "GD2"].includes(gd) ? (gd === "GD2" ? "30" : "20") : allocation.desconto });
              }}><option value="COM_FIDELIDADE">Com fidelidade</option><option value="SEM_FIDELIDADE">Sem fidelidade</option></select></label>
              {allocation.planoContrato === "SEM_FIDELIDADE" ? <p>Prazo indeterminado e aviso prévio de 90 dias. Desconto inicial de 30% em GD2 ou 20% em GD1, editável antes do envio para aceite.</p> : null}
              <div>
                <label>
                  Usina
                  <select
                    required
                    value={allocation.usinaId}
                    onChange={(event) => {
                      const nextPlant = plants.find((plant) => String(plant.id) === event.target.value);
                      setAllocation({
                        ...allocation,
                        usinaId: event.target.value,
                        tipoGd: String(nextPlant?.tipo_gd ?? "").toUpperCase(),
                      });
                    }}
                  >
                    <option value="">Selecione</option>
                    {plants.map((plant) => (
                      <option key={String(plant.id)} value={String(plant.id)}>
                        {String(plant.nome ?? plant.numero_instalacao)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Modalidade
                  <select
                    value={allocation.modalidade}
                    onChange={(event) =>
                      setAllocation({
                        ...allocation,
                        modalidade: event.target.value,
                        percentual: event.target.value === "INJECAO" ? "" : allocation.percentual,
                      })
                    }
                  >
                    <option value="COMPENSACAO">Compensação</option>
                    <option value="INJECAO">Injeção</option>
                  </select>
                </label>
                <label>
                  {allocation.modalidade === "INJECAO" ? "Percentual de injeção (%)" : "Rateio (%)"}
                  <input
                    required
                    type="number"
                    min="0.01"
                    max="100"
                    step="0.01"
                    value={allocation.percentual}
                    onChange={(event) =>
                      setAllocation({
                        ...allocation,
                        percentual: event.target.value,
                      })
                    }
                  />
                </label>
                <p className="form-hint">{projectedPlantProduction > 0 && Number(allocation.percentual) > 0 ? `Equivale a aproximadamente ${projectedAllocatedEnergy.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kWh por mês, com base na geração média da usina.` : "Informe a geração média da usina e o percentual para estimar os kWh."}</p>
                <label>
                  Desconto (%)
                  <input
                    required
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={allocation.desconto}
                    onChange={(event) =>
                      setAllocation({
                        ...allocation,
                        desconto: event.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Consumo médio (kWh)
                  <input
                    type="number"
                    min="0"
                    value={allocation.consumoMedio}
                    onChange={(event) =>
                      setAllocation({
                        ...allocation,
                        consumoMedio: event.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Formato da cobrança
                  <select
                    value={allocation.formatoFatura}
                    onChange={(event) =>
                      setAllocation({
                        ...allocation,
                        formatoFatura: event.target.value,
                      })
                    }
                  >
                    <option value="UNIFICADA">
                      Fatura Unificada Andrade Energy
                    </option>
                    <option value="SOMENTE_ANDRADE">
                      Somente Andrade Energy
                    </option>
                  </select>
                </label>
                <div className="detected-gd-info">
                  <small>MODALIDADE IDENTIFICADA AUTOMATICAMENTE</small>
                  <strong>{detectedGdLabel}</strong>
                  <span>A leitura é feita pela última fatura importada e não precisa ser selecionada manualmente.</span>
                </div>
                {usesGd1 ? <label>
                  GD I · custo de disponibilidade recalculado
                  <select
                    value={allocation.gd1}
                    onChange={(event) =>
                      setAllocation({ ...allocation, gd1: event.target.value })
                    }
                  >
                    <option value="REPASSAR">Repassar ao cliente</option>
                    <option value="ABSORVER">Absorver pela Andrade</option>
                  </select>
                </label> : null}
                {usesGd2 ? <label>
                  GD II · custo de disponibilidade recalculado
                  <select
                    value={allocation.gd2}
                    onChange={(event) =>
                      setAllocation({ ...allocation, gd2: event.target.value })
                    }
                  >
                    <option value="REPASSAR">Repassar ao cliente</option>
                    <option value="ABSORVER">Absorver pela Andrade</option>
                  </select>
                </label> : null}
                {usesGd2 ? <label>
                  GD II · diferença do Fio B
                  <select
                    value={allocation.fioB}
                    onChange={(event) =>
                      setAllocation({ ...allocation, fioB: event.target.value })
                    }
                  >
                    <option value="REPASSAR">Repassar ao cliente</option>
                    <option value="ABSORVER">Absorver pela Andrade</option>
                  </select>
                </label> : null}
              </div>
              <p className="form-hint">{allocation.formatoFatura === "SOMENTE_ANDRADE" ? "Mesmo com documentos separados, a projeção soma o valor pago à concessionária e a cobrança Andrade." : "Os demais encargos permanecem na conta da concessionária."}</p>
              <RealDiscountInfoWeb
                desconto={allocation.desconto}
                tipoGd={detectedGd}
                modalidadeFaturamento={allocation.modalidade}
                consumoProjetado={allocation.consumoMedio}
                energiaInjetadaProjetada={projectedInjectedEnergy}
                faturaSomenteAndrade={allocation.formatoFatura === "SOMENTE_ANDRADE"}
                dadosFatura={latestInvoice}
                projetarConsumoIntegral
                tarifaSceeReferencia={Number(selectedPlant?.tarifa_scee_referencia ?? 0)}
                tarifaGd2Referencia={Number(selectedPlant?.tarifa_gd2_referencia ?? 0)}
                historicoTarifasGd2={Array.isArray(selectedPlant?.historico_tarifas_gd2) ? selectedPlant.historico_tarifas_gd2 as Array<{ referencia?: string | null; tarifa_scee?: number; tarifa_gd2?: number }> : []}
                gd1={allocation.gd1}
                gd2={allocation.gd2}
                fioB={allocation.fioB}
              />
              <footer>
                <button type="button" onClick={() => setEditOpen(false)}>
                  Cancelar
                </button>
                <button disabled={busy}>Salvar alterações</button>
              </footer>
            </form>
          ) : null}
          <details className="unit-action-menu">
            <summary>
              Ações da UC <span>⌄</span>
            </summary>
            <div className="unit-actions">
              <input ref={pdfInputRef} hidden type="file" accept="application/pdf,.pdf" onChange={(event) => void addInvoicePdf(event.target.files?.[0] ?? null)} />
              <button disabled={busy || !unit.cliente_id} onClick={() => pdfInputRef.current?.click()}>
                Adicionar UC por PDF
              </button>
              {pdfPasswordOpen ? <form className="pdf-password-form" onSubmit={(event) => { event.preventDefault(); void addInvoicePdf(pendingPdf, pdfPassword); }}>
                <label>Senha do PDF<input autoFocus inputMode="numeric" maxLength={4} pattern="[0-9]{4}" placeholder="4 primeiros números do CPF" required type="password" value={pdfPassword} onChange={(event) => setPdfPassword(event.target.value.replace(/\D/g, "").slice(0, 4))} /></label>
                <small>O arquivo será validado novamente com esta senha.</small>
                <span><button type="button" onClick={() => { setPendingPdf(null); setPdfPassword(""); setPdfPasswordOpen(false); }}>Cancelar</button><button disabled={busy || pdfPassword.length !== 4}>Validar PDF</button></span>
              </form> : null}
              <button
                disabled={busy}
                onClick={() => void openAllocationEditor()}
              >
                Editar alocação e faturamento
              </button>
              <button disabled={busy} onClick={() => { setContractRevision(false); setContractOpen(true); }}>Abrir contrato da UC</button>
              <button
                className="danger-tool"
                disabled={busy}
                onClick={() =>
                  window.confirm("Excluir esta unidade consumidora?") &&
                  void request(`/clientes/unidade/${unit.id}`, "DELETE")
                }
              >
                Excluir unidade
              </button>
            </div>
          </details>
          {signedContract ? <button className="unit-billing-next-step" type="button" onClick={() => {
            document.querySelector<HTMLButtonElement>('button[data-portal-section="Financeiro"]')?.click();
          }}><b>R$</b><span><small>PRÓXIMO PASSO</small><strong>Escolha como faturar esta UC</strong><em>Abra Financeiro e selecione faturamento via PDF, manual ou automático.</em></span><i>→</i></button> : null}
          {message && <small className="unit-message">{message}</small>}
          {contractOpen ? <ContractWorkflowWeb key={String(unit.id)} apiUrl={API_URL} token={token} unit={unit} revisionMode={contractRevision} onClose={() => setContractOpen(false)} onChanged={onChanged} /> : null}
        </>
      ) : null}
    </article>
  );
}

function RecordDetails({
  section,
  record,
  token,
  isGenerator,
  onClose,
  onContractSigned,
}: {
  section: string;
  record: WebRecord;
  token: string;
  isGenerator: boolean;
  onClose: () => void;
  onContractSigned?: () => void;
}) {
  const [details, setDetails] = useState<WebRecord>(record);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const [related, setRelated] = useState<{
    units: WebRecord[];
    invoices: WebRecord[];
    attached: WebRecord[];
  }>({ units: [], invoices: [], attached: [] });
  const [clientArea, setClientArea] = useState<"overview" | "units" | "attached" | "invoices">("overview");
  const [selectedClientUnit, setSelectedClientUnit] = useState<WebRecord | null>(null);
  const [relatedKey, setRelatedKey] = useState(0);
  async function deleteAttachedInvoice(invoice: WebRecord) {
    const clientId = String(record.id ?? "");
    const invoiceId = String(invoice.id ?? "");
    if (!clientId || !invoiceId || !window.confirm("Excluir definitivamente esta conta anexada do perfil do cliente?")) return;
    setWorking(true);
    const response = await fetch(`${API_URL}/clientes/${clientId}/faturas-anexadas/${invoiceId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json().catch(() => ({}));
    setWorking(false);
    if (!response.ok) {
      setMessage(data.message ?? "Não foi possível excluir a conta anexada.");
      return;
    }
    setRelated((current) => ({
      ...current,
      attached: current.attached.filter((item) => String(item.id) !== invoiceId),
    }));
    setMessage("Conta anexada excluída do perfil.");
  }
  useEffect(() => {
    const id = String(record.id ?? "");
    if (!id) return;
    const endpoints: Record<string, string> = {
      Usinas: `/usinas/${id}/dashboard`,
      Clientes: `/clientes/${id}`,
      "Unidades consumidoras": `/clientes/unidade/${id}`,
      Faturas: `/faturas/${id}`,
      Operação: `/fechamentos/${id}`,
      "Minha unidade": `/clientes/unidade/${id}`,
      Contratos: `/contratos/unidade/${record.unidade_consumidora_id ?? id}`,
    };
    const endpoint = endpoints[section];
    if (!endpoint) return;
    const controller = new AbortController();
    setDetails(record); setRelated({ units: [], invoices: [], attached: [] });
    setLoading(true); setMessage("");
    void fetch(`${API_URL}${endpoint}`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    })
      .then(async (response) =>
        response.ok ? response.json() : Promise.reject(new Error("Não foi possível carregar os detalhes. Tente novamente.")),
      )
      .then((data) => { if (!controller.signal.aborted) setDetails(data); })
      .catch((error) => { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Falha ao carregar dados relacionados."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    if (section === "Clientes")
      void Promise.all([
        fetch(`${API_URL}/clientes/${id}/unidades`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
        }),
        fetch(`${API_URL}/faturas?clienteId=${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
        }),
        fetch(`${API_URL}/clientes/${id}/faturas-anexadas`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
        }),
      ])
        .then(async ([unitsResponse, invoicesResponse, attachedResponse]) => ({
          units: unitsResponse.ok ? await unitsResponse.json() : [],
          invoices: invoicesResponse.ok ? await invoicesResponse.json() : [],
          attached: attachedResponse.ok ? await attachedResponse.json() : [],
        }))
        .then((data) => { if (!controller.signal.aborted)
          setRelated({
            units: Array.isArray(data.units) ? data.units : [],
            invoices: Array.isArray(data.invoices) ? data.invoices : [],
            attached: Array.isArray(data.attached) ? data.attached : [],
          });
        })
        .catch((error) => { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Falha ao carregar dados relacionados."); });
    return () => controller.abort();
  }, [record, section, token, relatedKey]);
  if (section === "Clientes" && selectedClientUnit)
    return (
      <RecordDetails key={String(selectedClientUnit.id)}
        section="Unidades consumidoras"
        record={selectedClientUnit}
        token={token}
        isGenerator={isGenerator}
        onClose={() => setSelectedClientUnit(null)}
      />
    );
  if (section === "Unidades consumidoras")
    return (
      <section className="section-workspace detail-page">
        <button className="detail-back" onClick={onClose}>
          ← Voltar para unidades consumidoras
        </button>
        <div className="detail-title">
          <div>
            <span className="section-label">GESTÃO DA UC</span>
            <h2>
              {String(details.numero ?? details.uc ?? "Unidade consumidora")}
            </h2>
          </div>
        </div>
        {loading ? (
          <div className="detail-loading">
            Carregando informações completas...
          </div>
        ) : (
          <UnitTools
            unit={details}
            token={token}
            onChanged={() => setRelatedKey((value) => value + 1)}
          />
        )}
      </section>
    );
  const source = (
    details.usina && typeof details.usina === "object"
      ? { ...details, ...(details.usina as WebRecord) }
      : details
  ) as WebRecord;
  const preferred = [
    "nome",
    "titular",
    "numero_instalacao",
    "numero",
    "referencia",
    "competencia",
    "email",
    "telefone",
    "cpf",
    "distribuidora",
    "endereco",
    "potencia_kwp",
    "energiaGerada",
    "energia_gerada",
    "energiaDisponivel",
    "ocupacao",
    "receitaPrevista",
    "receitaRealizada",
    "valor_total_unificado",
    "valor_total",
    "vencimento",
    "status",
  ];
  const labels: Record<string, string> = {
    nome: "Nome",
    titular: "Titular",
    numero_instalacao: "Instalação",
    numero: "Número da UC",
    referencia: "Referência",
    competencia: "Competência",
    email: "E-mail",
    telefone: "Telefone",
    cpf: "CPF/CNPJ",
    distribuidora: "Distribuidora",
    endereco: "Endereço",
    potencia_kwp: "Potência (kWp)",
    energiaGerada: "Energia gerada",
    energia_gerada: "Energia gerada",
    energiaDisponivel: "Energia disponível",
    ocupacao: "Ocupação (%)",
    receitaPrevista: "Receita prevista",
    receitaRealizada: "Receita realizada",
    valor_total_unificado: "Valor total",
    valor_total: "Valor total",
    vencimento: "Vencimento",
    status: "Status",
  };
  const fields = preferred.filter(
    (key, index) =>
      source[key] !== undefined &&
      source[key] !== null &&
      preferred.indexOf(key) === index &&
      !(key === "energia_gerada" && source.energiaGerada !== undefined) &&
      !(key === "valor_total" && source.valor_total_unificado !== undefined),
  );
  const somenteContaCemig = source.somente_conta_cemig === true;
  const pagaNaCemig = String(source.status ?? "").toUpperCase() === "PAGA_CEMIG";
  const pagamentoCemig = somenteContaCemig || pagaNaCemig || source.cobranca_status === "CEMIG";
  const documentLinks = somenteContaCemig
    ? [["Conta original da CEMIG", source.pdf_cemig_url]].filter(([, url]) => typeof url === "string" && url)
    : [
    [
      "Fatura Andrade",
      source.pdf_unificada_url ??
        source.pdf_usina_url ??
        source.pdf_url ??
        source.pdf_andrade_url ??
        source.documento_url,
    ],
    [
      "Conta da concessionária",
      source.pdf_cemig_url ?? source.conta_luz_url ?? source.arquivo_url,
    ],
    ["Boleto", source.pdf_boleto_url],
    ["Contrato", source.contrato_url ?? source.documento_contrato_url],
    ["Contrato assinado", source.contrato_assinado_url],
  ].filter((item) => typeof item[1] === "string" && item[1]);
  async function postAction(endpoint: string, success: string) {
    setWorking(true);
    setMessage("");
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? success
        : (data.message ?? "Não foi possível concluir a ação."),
    );
    if (response.ok && section === "Faturas" && source.id) {
      const refreshed = await fetch(`${API_URL}/faturas/${source.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (refreshed.ok) {
        const updated = await refreshed.json();
        setDetails(updated);
        setWorking(false);
        return updated as WebRecord;
      }
    }
    setWorking(false);
    return null;
  }
  async function copyPix() {
    const code = String(source.codigo_pix ?? "");
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setMessage("Código PIX copiado.");
  }
  async function downloadCalculationReport() {
    if (!source.id) return;
    setWorking(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/faturas/${source.id}/relatorio-calculo`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.url) throw new Error(data.message ?? "Relatório indisponível.");
      window.open(String(data.url), "_blank", "noopener,noreferrer");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível gerar o relatório.");
    } finally {
      setWorking(false);
    }
  }
  async function addUnit() {
    const numero = window.prompt("Número da nova unidade consumidora:");
    if (!numero || !source.id) return;
    const cpfTitular =
      window.prompt("CPF do titular da unidade (somente números):") ?? "";
    setWorking(true);
    const response = await fetch(`${API_URL}/clientes/${source.id}/unidades`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ numero, cpfTitular }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? "Unidade consumidora adicionada."
        : (data.message ?? "Não foi possível adicionar a unidade."),
    );
    setWorking(false);
  }
  async function addUnitFromAttachedInvoice(invoice: WebRecord) {
    if (!source.id) return;
    const invoiceData = (invoice.dadosFatura && typeof invoice.dadosFatura === "object" ? invoice.dadosFatura : {}) as WebRecord;
    const numero = String(invoiceData.uc ?? invoiceData.numero_instalacao ?? "").replace(/\D/g, "");
    if (!numero) return setMessage("Não foi possível identificar a UC nesta conta.");
    setWorking(true);
    setMessage("");
    const response = await fetch(`${API_URL}/clientes/${source.id}/unidades`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ numero, cpfTitular: String(invoiceData.cpf ?? source.cpf ?? "").replace(/\D/g, "") }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? `UC ${numero} adicionada a partir da conta vinculada.` : (data.message ?? "Não foi possível adicionar a UC."));
    if (response.ok) {
      setClientArea("units");
      setRelatedKey((value) => value + 1);
    }
    setWorking(false);
  }
  async function importProduction(file: File | null) {
    if (!file || !source.id) return;
    setWorking(true);
    const body = new FormData();
    body.append("arquivo", file);
    const response = await fetch(
      `${API_URL}/usinas/${source.id}/importar-fatura`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` }, body },
    );
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? "Produção importada e processada."
        : (data.message ?? "Não foi possível importar a conta."),
    );
    setWorking(false);
  }
  async function activateAutomaticProduction() {
    const generatorUnit = (
      details.unidadeGeradora && typeof details.unidadeGeradora === "object"
        ? details.unidadeGeradora
        : {}
    ) as WebRecord;
    const unitId = String(generatorUnit.id ?? source.unidade_geradora_id ?? "");
    if (!unitId) {
      setMessage(
        "Unidade geradora não localizada. Confirme o número da instalação nos dados da usina.",
      );
      return;
    }
    setWorking(true);
    const response = await fetch(
      `${API_URL}/recebimento-faturas/unidades/${unitId}/ativar`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? `Importação automática ativada. Encaminhe as contas da usina para ${data.endereco ?? "o endereço exclusivo gerado"}.`
        : (data.message ?? "Não foi possível ativar a importação automática."),
    );
    setWorking(false);
  }
  async function registerPayment() {
    if (!source.id) return;
    const method = window.prompt("Forma de pagamento:", "PIX") ?? "PIX";
    setWorking(true);
    const response = await fetch(`${API_URL}/faturas/${source.id}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        status: "PAGO",
        metodo_pagamento: method,
        data_pagamento: new Date().toISOString(),
      }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? "Pagamento registrado com sucesso."
        : (data.message ?? "Não foi possível registrar o pagamento."),
    );
    setWorking(false);
  }
  async function allocateUnit() {
    if (!source.id) return;
    const clienteId = window.prompt("ID do cliente que receberá a energia:");
    const numero = window.prompt("Número da unidade consumidora:");
    if (!clienteId || !numero) return;
    const percentual = Number(
      window.prompt("Percentual de rateio:", "10") ?? 0,
    );
    const desconto = Number(window.prompt("Desconto percentual:", "20") ?? 0);
    setWorking(true);
    const response = await fetch(
      `${API_URL}/usinas/${source.id}/alocar-unidade`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clienteId,
          numero,
          percentual,
          desconto,
          modalidade: "COMPENSACAO",
          calcularAutomaticamente: false,
        }),
      },
    );
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? "Unidade alocada à usina."
        : (data.message ?? "Não foi possível alocar a unidade."),
    );
    setWorking(false);
  }
  return (
    <section className="section-workspace detail-page">
      <button className="detail-back" onClick={onClose}>
        ← Voltar para {section.toLowerCase()}
      </button>
      <div className="detail-title">
        <div>
          <span className="section-label">DETALHES</span>
          <h2>
            {String(
              source.nome ??
                source.titular ??
                source.referencia ??
                source.competencia ??
                section,
            )}
          </h2>
        </div>
        <span className="table-status">{String(source.status ?? "ATIVO")}</span>
      </div>
      {loading ? (
        <div className="detail-loading">
          Carregando informações completas...
        </div>
      ) : (
        <div className="detail-fields">
          {fields.map((key) => (
            <div key={key}>
              <small>{labels[key] ?? key}</small>
              <strong>{key === "status" && pagaNaCemig ? "Paga na CEMIG" : String(source[key])}</strong>
            </div>
          ))}
        </div>
      )}
      {isGenerator ? (
        <RecordEditForm key={`${section}:${source.id}`}
          section={section}
          record={source}
          token={token}
          onSaved={(data) => setDetails(data)}
        />
      ) : null}
      <div className="detail-tools">
        <h3>{somenteContaCemig ? "Conta de luz" : "Ferramentas"}</h3>
        {somenteContaCemig && !["PAGO", "PAGA", "PAGA_CEMIG"].includes(String(source.status ?? "").toUpperCase()) && <p>{String(source.cobranca_mensagem ?? "Você não recebeu energia da Andrade Energy. Pague apenas a CEMIG.")}</p>}
        <div>
          {documentLinks.map(([label, url]) => (
            <a
              className="tool-button"
              href={String(url)}
              target="_blank"
              rel="noreferrer"
              key={String(label)}
            >
              ↓ Baixar {String(label)}
            </a>
          ))}
          {section === "Faturas" && source.id && isGenerator ? (
            <>
              <button
                disabled={working}
                onClick={() =>
                  void postAction(
                    `/faturas/${source.id}/regenerar-documentos`,
                    "Documentos regenerados com sucesso.",
                  )
                }
              >
                Regenerar documentos
              </button>
              {String(source.status ?? "").toUpperCase() === "RASCUNHO" ? (
                <button
                  disabled={working}
                  onClick={() =>
                    void postAction(
                      `/faturas/${source.id}/confirmar`,
                      "Fatura confirmada com sucesso.",
                    )
                  }
                >
                  Confirmar fatura
                </button>
              ) : null}
              {!pagamentoCemig && String(source.status ?? "").toUpperCase() !== "RASCUNHO" ? (
                <button
                  disabled={working}
                  onClick={() =>
                    void postAction(
                      `/asaas/cobrancas/${source.id}`,
                      "Boleto e PIX gerados com sucesso.",
                    )
                  }
                >
                  {source.pdf_boleto_url || source.codigo_pix
                    ? "Atualizar boleto, PIX e fatura"
                    : "Gerar boleto, PIX e fatura"}
                </button>
              ) : null}
              {source.codigo_pix ? (
                <button disabled={working} onClick={() => void copyPix()}>
                  Copiar PIX
                </button>
              ) : null}
              {!pagamentoCemig && String(source.status ?? "").toUpperCase() !== "PAGO" ? (
                <button
                  disabled={working}
                  onClick={() => void registerPayment()}
                >
                  Registrar pagamento
                </button>
              ) : null}
            </>
          ) : null}
          {section === "Faturas" && source.id ? (
            <button disabled={working} onClick={() => void downloadCalculationReport()}>
              ↓ Baixar relatório do cálculo
            </button>
          ) : null}
          {section === "Clientes" ? (
            <button disabled={working} onClick={() => void addUnit()}>
              + Adicionar unidade
            </button>
          ) : null}
          {section === "Usinas" ? (
            <>
              <button
                disabled={working}
                onClick={() => void activateAutomaticProduction()}
              >
                Ativar importação automática por e-mail
              </button>
              <label className="tool-button file-tool">
                Importar produção manualmente
                <input
                  accept="application/pdf"
                  type="file"
                  onChange={(event) =>
                    void importProduction(event.target.files?.[0] ?? null)
                  }
                />
              </label>
              <button disabled={working} onClick={() => void allocateUnit()}>
                Alocar unidade
              </button>
            </>
          ) : null}
        </div>
        {!documentLinks.length &&
        !["Faturas", "Clientes", "Usinas", "Contratos"].includes(section) ? (
          <p>Nenhuma ação adicional disponível para este registro.</p>
        ) : null}
        {message && <div className="invite-message">{message}</div>}
      </div>
      {section === "Faturas" && !loading ? <div className="invoice-energy-cards">{[
        ["Energia compensada", source.energia_compensada],
        ["Energia injetada", source.energia_injetada],
        ["Saldo atual de energia", source.saldo_atual],
      ].map(([label, value]) => <article key={String(label)}><small>{String(label)}</small><strong>{value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? `${Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kWh` : "Não informado"}</strong></article>)}</div> : null}
      {section === "Contratos" && !isGenerator && !loading && source.id && source.unidade_consumidora_id ? (
        <ConsumerContractSignatureWeb key={`${source.id}:${source.versao ?? ""}`}
          apiUrl={API_URL}
          token={token}
          contract={source}
          onSigned={(updated) => {
            setDetails(updated);
            onContractSigned?.();
          }}
        />
      ) : null}
      {section === "Contratos" && !loading && source.id && source.unidade_consumidora_id ? <ContractLifecycleWeb key={String(source.id)} apiUrl={API_URL} token={token} contract={source} generator={isGenerator} onChanged={() => {
        void fetch(`${API_URL}/contratos/unidade/${source.unidade_consumidora_id}`, { headers: { Authorization: `Bearer ${token}` } }).then(async response => {
          if (response.ok) setDetails(await response.json());
        }).catch(() => setMessage("Decisão enviada. Reabra o contrato para consultar a situação atual."));
        onContractSigned?.();
      }} /> : null}
      {section === "Clientes" ? (
        <div className="related-section">
          <div className="client-quick-nav">
            <button className={clientArea === "overview" ? "active" : ""} onClick={() => setClientArea("overview")}><b>⌂</b><span><strong>Resumo</strong><small>Dados do cliente</small></span></button>
            <button className={clientArea === "units" ? "active" : ""} onClick={() => setClientArea("units")}><b>UC</b><span><strong>Unidades</strong><small>{related.units.length} cadastrada{related.units.length === 1 ? "" : "s"}</small></span></button>
            <button className={clientArea === "attached" ? "active" : ""} onClick={() => setClientArea("attached")}><b>PDF</b><span><strong>Contas vinculadas</strong><small>Adicionar UC pelo CPF</small></span></button>
            <button className={clientArea === "invoices" ? "active" : ""} onClick={() => setClientArea("invoices")}><b>R$</b><span><strong>Faturas</strong><small>{related.invoices.length} processada{related.invoices.length === 1 ? "" : "s"}</small></span></button>
          </div>
          {clientArea === "overview" ? <div className="client-area-empty"><strong>Gestão organizada por área</strong><span>Use os atalhos acima para consultar somente as informações necessárias.</span></div> : null}
          {clientArea === "units" ? <><div className="related-heading"><h3>Unidades consumidoras</h3><span>Selecione uma UC para consultar dados e configurações</span></div><div className="clean-unit-list">{related.units.map((unit) => <button type="button" key={String(unit.id)} onClick={() => setSelectedClientUnit(unit)}><span className="clean-unit-main"><b>UC {String(unit.numero ?? unit.numero_instalacao ?? "Não identificada")}</b><small>Abrir dados e configurações</small></span><span className="clean-unit-status">{String(unit.status ?? "ATIVA")} <i aria-hidden="true">→</i></span></button>)}{!related.units.length ? <p>Nenhuma UC cadastrada.</p> : null}</div></> : null}
          {clientArea === "attached" ? <><div className="related-heading"><h3>Contas vinculadas ao CPF</h3><span>Escolha uma conta para cadastrar a UC</span></div><div className="attached-invoice-list">{related.attached.map((invoice) => { const invoiceData = (invoice.dadosFatura && typeof invoice.dadosFatura === "object" ? invoice.dadosFatura : {}) as WebRecord; const numero = String(invoiceData.uc ?? invoiceData.numero_instalacao ?? "").replace(/\D/g, ""); return <article key={String(invoice.id)}><span><strong>{String(invoice.nome ?? "Conta da concessionária")}</strong><small>{numero ? `UC ${numero}` : "UC não identificada"}</small></span>{invoice.url ? <a href={String(invoice.url)} target="_blank" rel="noreferrer">Abrir PDF</a> : null}<button disabled={working || !numero} onClick={() => void addUnitFromAttachedInvoice(invoice)}>{numero ? "Adicionar UC por esta fatura" : "UC não identificada"}</button>{isGenerator ? <button className="delete-attached" disabled={working} onClick={() => void deleteAttachedInvoice(invoice)}>Excluir</button> : null}</article>; })}{!related.attached.length ? <p>Nenhuma conta vinculada foi enviada pelo consumidor.</p> : null}</div></> : null}
          {clientArea === "invoices" ? <><div className="related-heading"><h3>Histórico de faturas</h3><span>{related.invoices.length} documento{related.invoices.length === 1 ? "" : "s"}</span></div><div className="related-invoices">{related.invoices.map((invoice) => <article key={String(invoice.id)}><strong>{String(invoice.referencia ?? "Fatura")}</strong><span>{Number(invoice.valor_total_unificado ?? invoice.valor_total ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span><small>{String(invoice.status ?? "")}</small></article>)}</div></> : null}
        </div>
      ) : null}
      <div className="detail-footer">
        <span>Dados sincronizados com o aplicativo</span>
        <button onClick={onClose}>Voltar</button>
      </div>
    </section>
  );
}

function ActionDialog({
  section,
  token,
  onClose,
  onSuccess,
}: {
  section: string;
  token: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const configs: Record<
    string,
    { endpoint: string; fields: Array<[string, string, string]>; title: string }
  > = {
    Usinas: {
      endpoint: "/usinas",
      title: "Cadastrar nova usina",
      fields: [
        ["nome", "Nome da usina", "text"],
        ["numero_instalacao", "Número da instalação", "text"],
        ["potencia_kwp", "Potência (kWp)", "number"],
        ["titular_nome", "Titular", "text"],
        ["endereco", "Endereço", "text"],
      ],
    },
    Clientes: {
      endpoint: "/clientes",
      title: "Cadastrar cliente e primeira UC",
      fields: [
        ["nome", "Nome", "text"],
        ["cpf", "CPF", "text"],
        ["email", "E-mail", "email"],
        ["telefone", "Telefone / WhatsApp (opcional)", "text"],
      ],
    },
    Financeiro: {
      endpoint: "/fechamentos",
      title: "Novo fechamento",
      fields: [
        ["usina_id", "ID da usina", "text"],
        ["competencia", "Competência (AAAA-MM-DD)", "date"],
        ["energia_gerada", "Energia gerada (kWh)", "number"],
        ["receita_prevista", "Receita prevista", "number"],
      ],
    },
  };
  const config = configs[section];
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      let response: Response;
      if (section === "Faturas") {
        if (!file) throw new Error("Selecione uma conta de energia em PDF.");
        const body = new FormData();
        body.append("arquivo", file);
        response = await fetch(`${API_URL}/faturas/importar`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body,
        });
      } else if (section === "Clientes") {
        if (!file) throw new Error("Anexe a fatura da concessionária que criará a primeira UC.");
        const cpf = String(form.cpf ?? "").replace(/\D/g, "");
        if (cpf.length !== 11) throw new Error("Informe um CPF válido com 11 números.");
        const email = String(form.email ?? "").trim().toLocaleLowerCase("pt-BR");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um e-mail válido.");
        response = await fetch(`${API_URL}/clientes`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ nome: form.nome?.trim(), cpf, email, telefone: form.telefone?.trim() || null, whatsapp: form.telefone?.replace(/\D/g, "") || null, status: "ATIVO" }),
        });
        const client = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(client.message ?? "Não foi possível cadastrar o cliente.");
        const attachment = new FormData();
        attachment.append("arquivo", file);
        const attached = await fetch(`${API_URL}/clientes/${client.id}/faturas-anexadas`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: attachment });
        const attachedPayload = await attached.json().catch(() => ({}));
        if (!attached.ok) throw new Error(attachedPayload.message ?? "Cliente criado, mas a UC não pôde ser criada pela fatura.");
        response = new Response(JSON.stringify(attachedPayload), {
          status: attached.status,
          headers: { "Content-Type": "application/json" },
        });
      } else {
        const numeric = new Set([
          "potencia_kwp",
          "energia_gerada",
          "receita_prevista",
        ]);
        const payload = Object.fromEntries(
          Object.entries(form).map(([key, value]) => [
            key,
            numeric.has(key) ? Number(value) : value || null,
          ]),
        );
        if (section === "Usinas")
          Object.assign(payload, {
            distribuidora: "CEMIG",
            modalidade: "INJECAO",
            status: "ATIVA",
          });
        response = await fetch(`${API_URL}${config.endpoint}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.message ?? "Não foi possível salvar.");
      onSuccess();
      onClose();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível concluir a operação.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="operation-modal">
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        <span className="section-label">NOVA OPERAÇÃO</span>
        <h2>
          {section === "Faturas"
            ? "Importar conta de energia"
            : (config?.title ?? "Nova operação")}
        </h2>
        <form onSubmit={submit}>
          {section === "Faturas" ? (
            <label>
              Arquivo PDF
              <input
                accept="application/pdf"
                required
                type="file"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
          ) : (
            <>{config?.fields.map(([key, label, type]) => (
              <label key={key}>
                {label}
                <input
                  required={
                    key === "nome" ||
                    key === "numero_instalacao" ||
                    key === "usina_id" ||
                    key === "competencia" ||
                    (section === "Clientes" && ["cpf", "email"].includes(key))
                  }
                  type={type}
                  value={form[key] ?? ""}
                  onChange={(event) =>
                    setForm({ ...form, [key]: event.target.value })
                  }
                />
              </label>
            ))}{section === "Clientes" ? <label>Fatura da concessionária (obrigatória)<input accept="application/pdf" required type="file" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /><small>Os dados da conta serão usados para criar e vincular a primeira UC.</small></label> : null}</>
          )}
          {error && <div className="error-message">{error}</div>}
          <button className="submit-operation" disabled={saving}>
            {saving ? "Salvando..." : "Confirmar"}
          </button>
        </form>
      </div>
    </div>
  );
}

function GeneratorIdentityPanel({ token }: { token: string }) {
  const defaults = { nome: "", logoUrl: "", corPrimaria: "#087A46", corSecundaria: "#F7D75C", emailSuporte: "", telefoneSuporte: "", dominio: "", ativo: true };
  const [form, setForm] = useState(defaults);
  const [status, setStatus] = useState({ loading: true, saving: false, liberada: false, assinatura: "" });
  const [message, setMessage] = useState("");
  useEffect(() => { void fetch(`${API_URL}/empresas/minha-identidade`, { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => { const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.message ?? "Não foi possível carregar sua marca."); const identity = payload.identidade ?? {}; setForm({ ...defaults, nome: identity.nome ?? "", logoUrl: identity.logo_url ?? "", corPrimaria: identity.cor_primaria ?? defaults.corPrimaria, corSecundaria: identity.cor_secundaria ?? defaults.corSecundaria, emailSuporte: identity.email_suporte ?? "", telefoneSuporte: identity.telefone_suporte ?? "", dominio: identity.dominio ?? "", ativo: identity.ativo !== false }); setStatus({ loading: false, saving: false, liberada: Boolean(payload.liberada), assinatura: payload.assinaturaStatus ?? "" }); }).catch((error) => { setMessage(error.message); setStatus((current) => ({ ...current, loading: false })); }); }, [token]);
  async function save(event: FormEvent) { try { event.preventDefault(); setStatus((current) => ({ ...current, saving: true })); setMessage(""); const response = await fetch(`${API_URL}/empresas/minha-identidade`, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(form) }); const payload = await response.json().catch(() => ({})); setStatus((current) => ({ ...current, saving: false })); if (!response.ok) return setMessage(payload.message ?? "Não foi possível salvar sua marca."); setForm((current) => ({ ...current, ...(payload.identidade ?? {}) })); setMessage("Identidade atualizada. Ela será aplicada no próximo acesso ao portal e ao app Gerador.");  } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão."); } finally { setStatus(current => ({...current, saving:false})); } }
  if (status.loading) return <div className="data-state">Carregando identidade visual...</div>;
  return <div className="generator-brand-page"><section className="subscription-hero"><div><small>IDENTIDADE DO GERADOR</small><h2>Sua marca, tecnologia Andrade Energy</h2><p>Personalize seu ambiente sem perder a segurança e a estrutura da plataforma.</p></div><span>{status.liberada ? "LIBERADA" : status.assinatura || "INDISPONÍVEL"}</span></section><div className="generator-brand-layout"><section className="section-workspace"><span className="section-label">PERSONALIZAÇÃO</span><h2>Identidade visual</h2><form className="commercial-form" onSubmit={save}><label>Nome exibido<input required value={form.nome} onChange={(event)=>setForm({...form,nome:event.target.value})}/></label><label>URL da logo<input placeholder="https://..." value={form.logoUrl} onChange={(event)=>setForm({...form,logoUrl:event.target.value})}/></label><div className="commercial-form-row"><label>Cor principal<input type="color" value={form.corPrimaria} onChange={(event)=>setForm({...form,corPrimaria:event.target.value})}/></label><label>Cor de destaque<input type="color" value={form.corSecundaria} onChange={(event)=>setForm({...form,corSecundaria:event.target.value})}/></label></div><div className="commercial-form-row"><label>E-mail de suporte<input type="email" value={form.emailSuporte} onChange={(event)=>setForm({...form,emailSuporte:event.target.value})}/></label><label>Telefone<input value={form.telefoneSuporte} onChange={(event)=>setForm({...form,telefoneSuporte:event.target.value})}/></label></div><label>Domínio ou site<input placeholder="empresa.com.br" value={form.dominio} onChange={(event)=>setForm({...form,dominio:event.target.value})}/></label><label className="checkbox-field"><input checked={form.ativo} type="checkbox" onChange={(event)=>setForm({...form,ativo:event.target.checked})}/> Usar minha identidade visual</label><button className="primary-action" disabled={!status.liberada || status.saving}>{status.saving ? "Salvando..." : "Salvar identidade"}</button></form>{!status.liberada?<div className="error-message">Disponível para geradores com assinatura ativa ou período de teste vigente.</div>:null}{message?<div className="invite-message">{message}</div>:null}</section><aside className="generator-brand-preview" style={{ background: `linear-gradient(145deg, ${form.corPrimaria}, color-mix(in srgb, ${form.corPrimaria} 72%, #071f18))` }}><small>PRÉVIA DO AMBIENTE</small>{form.logoUrl?<img src={form.logoUrl} alt="Prévia da logo"/>:<b style={{color:form.corSecundaria}}>{(form.nome || "Sua empresa").slice(0,2).toUpperCase()}</b>}<h3>{form.nome || "Sua empresa"}</h3><p>Tecnologia Andrade Energy</p><i style={{background:form.corSecundaria}}/></aside></div></div>;
}

function MySubscriptionPanel({ token }: { token: string }) {
  const money = (value: unknown) => Number(value ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const [data, setData] = useState<any>(null); const [loading, setLoading] = useState(true); const [message, setMessage] = useState(""); const [opening, setOpening] = useState(false); const [terms, setTerms] = useState<any>(null); const [accepted, setAccepted] = useState(false); const [installments, setInstallments] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setMessage("");
    try {
      const response = await fetch(`${API_URL}/comercial/minha-assinatura`, { headers: { Authorization: `Bearer ${token}` } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message ?? "Não foi possível consultar a assinatura.");
      setData(payload);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão."); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  async function checkout(parcelamentoAnual = false) { setOpening(true); setMessage(""); try { const response = await fetch(`${API_URL}/comercial/minha-assinatura/termos`, { headers: { Authorization: `Bearer ${token}` } }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.message ?? "Não foi possível consultar os termos."); if (!payload.pronto) throw new Error(payload.mensagem ?? "Os termos ainda não estão disponíveis."); setInstallments(parcelamentoAnual); setAccepted(false); setTerms(payload); } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível consultar os termos."); } finally { setOpening(false); } }
  async function confirmCheckout() { if (!accepted || !terms?.pronto) return; setOpening(true); setMessage(""); try { const response = await fetch(`${API_URL}/comercial/minha-assinatura/checkout`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ formasPagamento: ["CREDIT_CARD"], ...(installments ? { parcelamentoAnual: true, parcelas: 12 } : {}), aceitesDocumentoIds: terms.documentos.map((document: any) => document.id) }) }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.message ?? "Não foi possível abrir o pagamento."); setTerms(null); window.open(payload.url, "_blank", "noopener,noreferrer"); } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível abrir o pagamento."); } finally { setOpening(false); } }
  if (loading) return <div className="data-state">Carregando sua assinatura...</div>;
  const item=data?.assinatura, plan=item?.plano, charges=[...(item?.cobrancas??[])].sort((a:any,b:any)=>String(b.vencimento).localeCompare(String(a.vencimento))); const date=(value:any)=>value?new Date(`${String(value).slice(0,10)}T12:00:00`).toLocaleDateString("pt-BR"):"Não definida";
  if(!item) return <section className="subscription-empty"><b>◇</b><h2>Assinatura ainda não vinculada</h2><p>A administração precisa vincular um plano a esta conta geradora.</p>{message?<div className="error-message">{message}</div>:null}</section>;
  return <div className="subscription-page">{terms ? <div className="portal-modal-backdrop"><section className="terms-modal" role="dialog" aria-modal="true" aria-labelledby="terms-title"><header><div><small>DOCUMENTOS VIGENTES</small><h2 id="terms-title">Termos da assinatura</h2><p>Leia as versões abaixo antes de seguir para o ambiente seguro de pagamento.</p></div><button aria-label="Fechar" onClick={() => setTerms(null)}>×</button></header><div className="terms-documents">{(terms.documentos ?? []).map((document: any) => <article key={document.id}><h3>{document.titulo} · versão {document.versao}</h3><p>{document.conteudo}</p></article>)}</div><label className="terms-accept"><input checked={accepted} type="checkbox" onChange={(event) => setAccepted(event.target.checked)}/><span>Li e aceito os termos de uso, a política de privacidade e a política de cancelamento nas versões exibidas.</span></label><footer><button className="secondary-action" onClick={() => setTerms(null)}>Cancelar</button><button className="primary-action" disabled={!accepted || opening} onClick={() => void confirmCheckout()}>{opening ? "Abrindo pagamento..." : "Aceitar e continuar"}</button></footer></section></div> : null}<section className="subscription-hero"><div><small>MINHA ASSINATURA</small><h2>{plan?.nome??"Andrade Energy"}</h2><p>{plan?.descricao??"Licença de uso da plataforma"}</p></div><span>{String(item.status).replace("ATIVA","ATIVA").replace("INADIMPLENTE","PAGAMENTO PENDENTE")}</span></section><div className="subscription-metrics"><article><small>VALOR</small><strong>{money(item.valor_contratado)}</strong><span>{item.ciclo==="ANUAL"?"por ano":"por mês"}</span></article><article><small>VALIDADE</small><strong>{date(item.proximo_vencimento)}</strong><span>próximo vencimento</span></article><article><small>FORMA ATUAL</small><strong>{String(item.forma_pagamento??"Não definida").replace("CREDIT_CARD","Cartão").replace("BOLETO","Boleto")}</strong><span>ciclo {String(item.ciclo).toLowerCase()}</span></article></div><div className="subscription-payment-options"><button className="subscription-checkout" disabled={opening} onClick={()=>void checkout(false)}><b>▣</b><span><strong>{opening?"Consultando termos...":"Ativar renovação automática"}</strong><small>Pagamento recorrente no cartão pelo checkout protegido</small></span><em>↗</em></button>{item.ciclo==="ANUAL"?<button className="subscription-checkout installment" disabled={opening} onClick={()=>void checkout(true)}><b>12x</b><span><strong>Parcelar plano anual</strong><small>Até 12 parcelas no cartão; renovação anual confirmada separadamente</small></span><em>↗</em></button>:null}</div>{message?<div className="error-message">{message}</div>:null}<div className="subscription-columns"><section className="section-workspace"><span className="section-label">RECURSOS DO PLANO</span>{(plan?.recursos??[]).map((resource:string)=><p className="subscription-resource" key={resource}>✓ {resource}</p>)}</section><section className="section-workspace"><span className="section-label">COBRANÇAS</span>{charges.length?charges.map((charge:any)=><article className="subscription-charge" key={charge.id}><span><strong>{charge.competencia??"Mensalidade"}</strong><small>Vence em {date(charge.vencimento)}</small></span><span><strong>{money(charge.valor)}</strong><small>{charge.status==="PAGA"?"Paga":charge.status==="VENCIDA"?"Vencida":"Pendente"}</small></span></article>):<p>Nenhuma cobrança registrada.</p>}</section></div></div>;
}

function PortalHome({
  session,
  type,
  onLogout,
  workspace,
  onChangeWorkspace,
}: {
  session: PortalSession;
  type: AccessType;
  onLogout: () => void;
  workspace?: AdminWorkspace;
  onChangeWorkspace: (workspace: AdminWorkspace | null) => void;
}) {
  const name =
    session.usuario?.nome ?? (type === "GERADOR" ? "Gerador" : "Cliente");
  const [dashboard, setDashboard] = useState<Record<string, any> | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [chartPeriod, setChartPeriod] = useState<6 | 12>(12);
  const [activeSection, setActiveSection] = useState(workspace === "COMERCIAL" ? "Gestão comercial" : "Visão geral");
  const [sectionData, setSectionData] = useState<WebRecord[]>([]);
  const [workspacePlants, setWorkspacePlants] = useState<WebRecord[]>([]);
  const [activePlantId, setActivePlantId] = useState("");
  const [workspacePlantsReady, setWorkspacePlantsReady] = useState(false);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [sectionError, setSectionError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [globalSearchFeedback, setGlobalSearchFeedback] = useState("");
  const [actionOpen, setActionOpen] = useState(false);
  const [manualBillingOpen, setManualBillingOpen] = useState(false);
  const [automaticBillingUnit, setAutomaticBillingUnit] = useState<WebRecord | null>(null);
  const [consumerAutomaticBillingUnit, setConsumerAutomaticBillingUnit] = useState<WebRecord | null>(null);
  const [consumerUnits, setConsumerUnits] = useState<WebRecord[]>([]);
  const [selectedConsumerUnitId, setSelectedConsumerUnitId] = useState("");
  const selectedConsumerUnit = consumerUnits.find(unit => String(unit.id) === selectedConsumerUnitId);
  const [selectedRecord, setSelectedRecord] = useState<WebRecord | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => safeRead(localStorage, "andrade_portal_sidebar_collapsed") === "1");
  const [refreshKey, setRefreshKey] = useState(0);
  const [contractAccessKey, setContractAccessKey] = useState(0);
  const [contractAccess, setContractAccess] = useState<WebRecord[] | null>(null);
  const [walletHome, setWalletHome] = useState<WalletSummary | null>(null);
  const [walletNotice, setWalletNotice] = useState(false);
  const [company, setCompany] = useState<PortalCompany>(DEFAULT_COMPANY);
  const [notifications, setNotifications] = useState<WebRecord[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationReadKey = `andrade_web_notifications_read:${session.usuario?.id ?? "user"}`;
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => readNotificationIdsFromStorage(notificationReadKey));
  const notificationHiddenKey = `andrade_web_notifications_hidden:${session.usuario?.id ?? "user"}`;
  const [hiddenNotificationIds, setHiddenNotificationIds] = useState<string[]>(() => readNotificationIdsFromStorage(notificationHiddenKey));
  useEffect(() => {
    setReadNotificationIds(readNotificationIdsFromStorage(notificationReadKey));
    setHiddenNotificationIds(readNotificationIdsFromStorage(notificationHiddenKey));
    setNotifications([]);
  }, [notificationReadKey, notificationHiddenKey]);
  const [notificationsError, setNotificationsError] = useState("");
  const collaboratorRole = String(session.usuario?.papel_empresa ?? "");
  const isCollaborator = collaboratorRole.startsWith("COLABORADOR_");
  const isCommercialWorkspace = type === "GERADOR" && (collaboratorRole === "COLABORADOR_COMERCIAL" || (session.usuario?.perfil === "ADMIN" && workspace === "COMERCIAL"));
  const canManageTeam = type === "GERADOR" && !isCollaborator && ["ADMIN", "GESTOR"].includes(String(session.usuario?.perfil ?? ""));

  useEffect(() => {
    if (type !== "GERADOR" || isCommercialWorkspace || !session.token) return;
    void fetch(`${API_URL}/usinas`, { headers: { Authorization: `Bearer ${session.token}` } })
      .then(async (response) => response.ok ? response.json() : Promise.reject())
      .then((payload) => {
        const plants = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
        setWorkspacePlants(plants);
        setActivePlantId((current) => plants.some((plant: WebRecord) => String(plant.id) === current) ? current : String(plants[0]?.id ?? ""));
        setWorkspacePlantsReady(true);
      })
      .catch(() => { setWorkspacePlants([]); setWorkspacePlantsReady(true); });
  }, [isCommercialWorkspace, session.token, type, refreshKey]);

  useEffect(() => {
    // Cada item do menu representa uma nova tela lógica. Manter a rolagem da
    // tela anterior fazia a seção seguinte abrir pela metade no portal web.
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeSection]);

  const plantOf = (unit: WebRecord) => Array.isArray(unit.usinas) ? unit.usinas[0] as WebRecord | undefined : unit.usinas as WebRecord | undefined;
  const hasAutomaticBillingOwnership = (unit: WebRecord, ownership: "GERADOR" | "CLIENTE") =>
    String(unit.tipo ?? "BENEFICIARIA").toUpperCase() !== "GERADORA" &&
    String(plantOf(unit)?.titularidade_ucs_recebedoras ?? "GERADOR").toUpperCase() === ownership;

  useEffect(() => {
    if (type !== "CONSUMIDOR" || !session.token) return;
    const controller = new AbortController();
    void fetch(`${API_URL}/clientes/minhas-unidades`, { headers: { Authorization: `Bearer ${session.token}` }, signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : Promise.reject())
      .then((payload) => {
        if (controller.signal.aborted) return;
        const units = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
        setConsumerUnits(units);
        setSelectedConsumerUnitId(current => units.some((unit: WebRecord) => String(unit.id) === current) ? current : String(units[0]?.id ?? ""));
        const eligible = units.find((unit: WebRecord) => hasAutomaticBillingOwnership(unit, "CLIENTE"));
        setConsumerAutomaticBillingUnit(eligible ?? null);
      })
      .catch(() => { if (!controller.signal.aborted) { setConsumerAutomaticBillingUnit(null); setConsumerUnits([]); } });
    return () => controller.abort();
  }, [session.token, type, refreshKey]);
  useEffect(() => {
    if (type !== "CONSUMIDOR") return;
    setConsumerAutomaticBillingUnit(selectedConsumerUnit && hasAutomaticBillingOwnership(selectedConsumerUnit, "CLIENTE") ? selectedConsumerUnit : null);
  }, [type, selectedConsumerUnit]);

  useEffect(() => {
    if (type !== "CONSUMIDOR" || !session.token) {
      setContractAccess(null);
      return;
    }
    void fetch(`${API_URL}/contratos/acesso/minhas-unidades`, { headers: { Authorization: `Bearer ${session.token}` } })
      .then(async (response) => {
        const payload = await response.json().catch(() => []);
        if (!response.ok) throw new Error(payload?.message ?? "Não foi possível verificar seus contratos.");
        setContractAccess(Array.isArray(payload) ? payload : []);
      })
      .catch(() => setContractAccess([]));
  }, [contractAccessKey, session.token, type]);

  useEffect(() => {
    if (!session.token) return;
    let active = true;
    fetch(`${API_URL}/empresas/atual`, { headers: { Authorization: `Bearer ${session.token}` } })
      .then(async (response) => response.ok ? response.json() : Promise.reject())
      .then((data) => {
        if (!active) return;
        setCompany(data.identidade_personalizada ? { ...DEFAULT_COMPANY, ...data } : DEFAULT_COMPANY);
      })
      .catch(() => { if (active) setCompany(DEFAULT_COMPANY); });
    return () => { active = false; };
  }, [session.token]);

  useEffect(() => {
    if (!session.token) return;
    let active = true;
    const loadNotifications = async () => {
      try {
        const response = await fetch(`${API_URL}/notificacoes`, { headers: { Authorization: `Bearer ${session.token}` } });
        if (!response.ok) throw new Error("Falha ao consultar notificações.");
        const payload = await response.json();
        if (!Array.isArray(payload)) throw new Error("Resposta inválida de notificações.");
        if (active) { setNotifications(payload); setNotificationsError(""); }
      } catch {
        if (active) setNotificationsError("Não foi possível atualizar as notificações.");
      }
    };
    void loadNotifications();
    const timer = window.setInterval(() => void loadNotifications(), 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session.token]);

  const visibleNotifications = notifications.filter(item => !hiddenNotificationIds.includes(String(item.id)));
  const unreadNotifications = visibleNotifications.filter((item) => !readNotificationIds.includes(String(item.id))).length;
  function clearNotificationList() {
    const next = mergeNotificationIds(hiddenNotificationIds, visibleNotifications.map(item => String(item.id)));
    if (!safeWrite(localStorage, notificationHiddenKey, JSON.stringify(next))) setNotificationsError("Lista limpa nesta sessão. O navegador não permitiu salvar a preferência.");
    setHiddenNotificationIds(next);
  }
  function markNotificationsRead(ids: string[]) {
    const next = mergeNotificationIds(readNotificationIds, ids);
    safeWrite(localStorage, notificationReadKey, JSON.stringify(next));
    setReadNotificationIds(next);
  }
  function toggleNotifications() {
    setNotificationsOpen((open) => !open);
  }

  useEffect(() => {
    setActiveSection((current) => {
      if (isCommercialWorkspace && !["Gestão comercial", "Empresas", "Geradores", "Colaboradores", "Aplicativos", "Tutoriais da web", "Perfil", "Configurações"].includes(current)) return "Gestão comercial";
      if (!isCommercialWorkspace && ["Gestão comercial", "Geradores"].includes(current)) return "Visão geral";
      return current;
    });
  }, [isCommercialWorkspace]);

  useEffect(() => {
    if (!session.token) return;
    const headers = { Authorization: `Bearer ${session.token}` };
    if (type === "CONSUMIDOR") {
      const clienteId = session.usuario?.cliente_id ?? session.usuario?.id;
      if (!clienteId || !selectedConsumerUnit?.numero) return;
      const controller = new AbortController();
      setDashboard(null); setDashboardError("");
      void fetch(
        `${API_URL}/dashboard/cliente?clienteId=${encodeURIComponent(clienteId)}&uc=${encodeURIComponent(String(selectedConsumerUnit.numero))}`,
        { headers, signal: controller.signal },
      )
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((data) => { if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Indicadores incompletos."); if (!controller.signal.aborted) setDashboard(data); })
        .catch(() => { if (!controller.signal.aborted) setDashboardError("Não foi possível carregar os indicadores. Recarregue o portal para tentar novamente."); });
      return () => controller.abort();
    }
    if (isCommercialWorkspace || !workspacePlantsReady || !activePlantId) return;
    setDashboard(null); setDashboardError("");
    const controller = new AbortController();
    void fetch(`${API_URL}/usinas/${encodeURIComponent(activePlantId)}/dashboard`, { headers, signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => { if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Indicadores incompletos."); if (!controller.signal.aborted) setDashboard(data); })
      .catch(() => { if (!controller.signal.aborted) setDashboardError("Não foi possível carregar os indicadores. Recarregue o portal para tentar novamente."); });
    return () => controller.abort();
  }, [activePlantId, isCommercialWorkspace, session.token, type, workspacePlantsReady, selectedConsumerUnit]);

  useEffect(() => {
    if (type !== "GERADOR" || !session.token) return;
    const loadWallet = async () => {
      const response = await fetch(`${API_URL}/carteira`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!response.ok) return;
      const wallet = (await response.json()) as WalletSummary;
      if (!validWalletResponse(wallet)) throw new Error("Dados da carteira incompletos.");
      setWalletHome(wallet);
      const storageKey = `andrade_wallet_received:${session.usuario?.id ?? "gerador"}`;
      const previous = safeRead(localStorage, storageKey);
      safeWrite(localStorage, storageKey, String(wallet.totalRecebido));
      if (previous !== null && wallet.totalRecebido > Number(previous))
        setWalletNotice(true);
    };
    void loadWallet().catch(() => undefined);
    const timer = window.setInterval(() => void loadWallet().catch(() => undefined), 60_000);
    return () => window.clearInterval(timer);
  }, [session.token, session.usuario?.id, type]);

  function openWallet() {
    setWalletNotice(false);
    setSelectedRecord(null);
    setActiveSection("Carteira");
  }

  async function openAutomaticBilling() {
    if (!session.token) return;
    if (type === "CONSUMIDOR") {
      if (consumerAutomaticBillingUnit?.id) {
        setAutomaticBillingUnit(consumerAutomaticBillingUnit);
        return;
      }
      window.alert("O envio automático fica disponível quando a titularidade das UCs é definida como Consumidor pelo gerador.");
      return;
    }
    try {
      const response = await fetch(`${API_URL}/clientes/unidades?usinaId=${encodeURIComponent(activePlantId)}`, { headers: { Authorization: `Bearer ${session.token}` } });
      const payload = await response.json().catch(() => []);
      if (!response.ok) throw new Error(payload?.message ?? "Não foi possível carregar as unidades.");
      const units = Array.isArray(payload) ? payload : payload?.data ?? [];
      const eligible = units.filter((item: WebRecord) => hasAutomaticBillingOwnership(item, "GERADOR"));
      let unit = eligible.find((item: WebRecord) => Boolean(item.recebimento_email_ativo)) ?? eligible[0];
      if (unit?.id && !unit.recebimento_email_ativo) {
        const statuses = await Promise.all(eligible.slice(0, 20).map(async (item: WebRecord) => {
          const statusResponse = await fetch(`${API_URL}/recebimento-faturas/unidades/${item.id}`, { headers: { Authorization: `Bearer ${session.token}` } });
          const status = statusResponse.ok ? await statusResponse.json() : null;
          return { item, status };
        }));
        unit = statuses.find(({ status }) => status?.ativo)?.item ?? unit;
      }
      if (!unit?.id) { window.alert("Cadastre e vincule uma UC recebedora a uma usina antes de configurar o e-mail."); return; }
      setAutomaticBillingUnit(unit);
    } catch (reason) { window.alert(reason instanceof Error ? reason.message : "Não foi possível abrir a configuração."); }
  }

  useEffect(() => {
    if (activeSection === "Visão geral" || !session.token) return;
    const clientId = session.usuario?.cliente_id ?? session.usuario?.id ?? "";
    const endpoints: Record<string, string> = {
      Usinas: "/usinas",
      Clientes: "/clientes",
      "Unidades consumidoras": "/clientes/unidades",
      Faturas: "/faturas",
      Contratos: type === "GERADOR" ? "/contratos" : "/clientes/minhas-unidades",
      Financeiro: "/faturas",
      Operação: "/fechamentos",
      "Contas de luz": "/faturas?categoria=concessionaria",
      "Minha unidade": "/clientes/minhas-unidades",
      Economia: `/dashboard/cliente?clienteId=${encodeURIComponent(clientId)}`,
    };
    const endpoint = endpoints[activeSection];
    if (!endpoint) return;
    const plantScoped = type === "GERADOR" && !isCommercialWorkspace && ["Clientes", "Unidades consumidoras", "Faturas", "Contratos", "Financeiro"].includes(activeSection);
    if (plantScoped && !workspacePlantsReady) return;
    if (plantScoped && !activePlantId) { setSectionData([]); setSectionError("Selecione ou cadastre uma usina para ver os registros."); return; }
    setSectionLoading(true);
    setSectionData([]);
    setSectionError("");
    const baseScopedEndpoint = plantScoped
      ? `${endpoint}${endpoint.includes("?") ? "&" : "?"}usinaId=${encodeURIComponent(activePlantId)}` : endpoint;
    const consumerScoped = type === "CONSUMIDOR" && ["Faturas", "Financeiro", "Contas de luz", "Economia"].includes(activeSection);
    if (consumerScoped && !selectedConsumerUnit?.numero) { setSectionLoading(false); setSectionData([]); return; }
    const scopedEndpoint = consumerScoped ? `${baseScopedEndpoint}${baseScopedEndpoint.includes("?") ? "&" : "?"}uc=${encodeURIComponent(String(selectedConsumerUnit!.numero))}` : baseScopedEndpoint;
    const controller = new AbortController();
    void fetch(`${API_URL}${scopedEndpoint}`, {
      headers: { Authorization: `Bearer ${session.token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(
            payload?.message ?? "Não foi possível carregar os dados.",
          );
        const rawRecords = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload?.items)
              ? payload.items
              : [payload];
        const records = activeSection === "Contratos" && type === "GERADOR"
          ? rawRecords.map((item: WebRecord) => {
              const client = Array.isArray(item.clientes) ? item.clientes[0] : item.clientes;
              const unit = Array.isArray(item.unidades_consumidoras) ? item.unidades_consumidoras[0] : item.unidades_consumidoras;
              const signed = hasVerifiedSignature(item);
              return {
                ...item,
                _detail_id: item.unidade_consumidora_id,
                contract_client: (client as WebRecord | undefined)?.nome ?? (unit as WebRecord | undefined)?.titular ?? "Cliente",
                unit_number: (unit as WebRecord | undefined)?.numero ?? "UC não vinculada",
                contract_status: signed ? "Assinado" : item.revisao_configuracao_pendente ? "Nova versão necessária" : item.status ?? "Rascunho",
              };
            })
          : rawRecords;
        if (!controller.signal.aborted) setSectionData(records);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setSectionData([]);
        setSectionError(
          reason instanceof Error
            ? reason.message
            : "Falha ao carregar os dados.",
        );
      })
      .finally(() => { if (!controller.signal.aborted) setSectionLoading(false); });
    return () => controller.abort();
  }, [activePlantId, activeSection, isCommercialWorkspace, session.token, refreshKey, type, workspacePlantsReady, selectedConsumerUnit]);

  const energy = Number(dashboard?.energiaGerada ?? 0).toLocaleString("pt-BR", {
    maximumFractionDigits: 0,
  });
  const clients = Number(dashboard?.clientes ?? 0).toLocaleString("pt-BR");
  const revenue = Number(dashboard?.receitaPrevista ?? 0).toLocaleString(
    "pt-BR",
    { style: "currency", currency: "BRL" },
  );
  const available = Number(dashboard?.energiaDisponivel ?? 0);
  const occupancy = Math.min(
    100,
    Math.max(0, Number(dashboard?.ocupacao ?? 0)),
  );
  const pendingContractUnit = contractAccess?.find((unit) => !unit.liberado && unit.contratoId && (!selectedConsumerUnitId || String(unit.id) === selectedConsumerUnitId));
  const selectedPendingContractUnit = selectedRecord
    ? contractAccess?.find((unit) => String(unit.id) === String(selectedRecord.id) && !unit.liberado && unit.contratoId)
    : null;
  const hasReleasedContractUnit = Boolean(contractAccess?.some((unit) => unit.liberado));
  const contractOnboardingBlocked = type === "CONSUMIDOR" && Boolean(pendingContractUnit) && (!hasReleasedContractUnit || Boolean(selectedConsumerUnitId));
  const permissionBySection: Record<string, string> = { Usinas: "usinas", Clientes: "clientes", "Unidades consumidoras": "unidades", Contratos: "contratos", Faturas: "faturas", Operação: "operacao", Geradores: "geradores" };
  const hasSectionPermission = (section: string) => !isCollaborator || !permissionBySection[section] || session.usuario?.permissoes?.[permissionBySection[section]] !== false;
  const menuGroups = (
    type === "GERADOR"
      ? isCommercialWorkspace
        ? [
            { label: "Gestão comercial", items: ["Gestão comercial", "Empresas", "Geradores", ...(canManageTeam ? ["Colaboradores"] : []), "Aplicativos"] },
            { label: "Conta", items: ["Configurações"] },
            { label: "Ambiente", items: ["Alternar ambiente", "Tutoriais da web"] },
          ]
      : [
          { label: "Painel", items: ["Visão geral"] },
          {
            label: "Gestão de energia",
            items: ["Clientes", "Unidades consumidoras", "Operação"],
          },
          {
            label: "Documentos e cobrança",
            items: isCollaborator ? [
              "Faturas", "Contas de luz", "Contratos",
            ] : [
              "Faturas",
              "Contas de luz",
              "Contratos",
              "Financeiro",
              "Carteira",
            ],
          },
          ...(session.usuario?.perfil === "ADMIN"
            ? [{ label: "Administração", items: workspace === "COMERCIAL" ? ["Gestão comercial", "Geradores", "Alternar ambiente", "Tutoriais da web"] : ["Alternar ambiente", "Tutoriais da web"] }]
            : []),
          { label: "Conta", items: [...(canManageTeam ? ["Colaboradores"] : []), ...(!isCollaborator ? ["Meu plano", "Minha marca"] : []), "Aplicativos", "Configurações"] },
        ]
        : [
          { label: "Painel", items: ["Visão geral", "Economia"] },
          {
            label: "Minha energia",
            items: ["Minha unidade", "Faturas", "Contas de luz", "Contratos"],
          },
          { label: "Conta", items: ["Tutoriais da web", "Aplicativos", "Perfil", "Configurações"] },
        ]).map((group) => ({ ...group, items: group.items.filter(item => item !== "Tutoriais da web" && hasSectionPermission(item)) }));
  const globalSearchOptions = menuGroups.flatMap((group) => group.items).filter((item) => item !== "Alternar ambiente");
  const solarSections = contractOnboardingBlocked ? ["Contratos", "Perfil", "Configurações"] : [...globalSearchOptions, "Perfil", ...(type === "GERADOR" && !isCommercialWorkspace && hasSectionPermission("Usinas") ? ["Usinas"] : [])];
  async function runSolarFlow(flow: SolarFlow): Promise<string> {
    if (flow.mode === "notifications") { setNotificationsOpen(true); return "Abri suas notificações."; }
    if (contractOnboardingBlocked && !["Contratos", "Perfil", "Configurações"].includes(flow.section)) throw new Error("Conclua o aceite do contrato da UC selecionada para acessar este fluxo.");
    if (flow.mode === "email") {
      if (!solarSections.includes("Faturas")) throw new Error("Recebimento indisponível neste acesso.");
      if (type === "CONSUMIDOR") {
        if (!consumerAutomaticBillingUnit?.id) throw new Error("Selecione uma UC com recebimento autorizado ao consumidor.");
        setAutomaticBillingUnit(consumerAutomaticBillingUnit);
        return `Abri o recebimento da UC ${consumerAutomaticBillingUnit.numero}. Revise e confirme a conexão pelo formulário.`;
      }
      setSelectedRecord(null); setActiveSection("Unidades consumidoras");
      return "Escolha a UC recebedora em Unidades consumidoras e abra sua configuração de e-mail. A conexão será confirmada nesse fluxo.";
    }
    if (!solarSections.includes(flow.section)) throw new Error("Fluxo indisponível nas permissões do seu acesso.");
    if (flow.selection) {
      const rows = flow.selection.kind === "plant" ? workspacePlants : consumerUnits;
      const id = findSolarSelection(rows, flow.selection.kind, flow.selection.value);
      if (!id) throw new Error("Não encontrei uma única UC/usina com esse identificador no seu acesso. Use o seletor do portal.");
      setSelectedRecord(null);
      if (flow.selection.kind === "plant") setActivePlantId(id); else setSelectedConsumerUnitId(id);
      return "Seleção atualizada. As próximas consultas usarão a unidade escolhida.";
    }
    setSelectedRecord(null); setSearchQuery(""); setActiveSection(flow.section);
    if (flow.mode === "manualBilling") {
      if (type !== "GERADOR" || isCollaborator) throw new Error("Faturamento manual indisponível neste acesso.");
      setManualBillingOpen(true);
    } else if (flow.mode === "create") {
      if (type !== "GERADOR" || !hasSectionPermission(flow.section)) throw new Error("Cadastro indisponível neste acesso.");
      setActionOpen(true);
    }
    return `Abri ${flow.section}${flow.mode ? " e o formulário correspondente" : ""}. Revise os dados e confirme a operação nessa tela. Nenhuma alteração foi realizada por mim.`;
  }
  const mobileHomeSection = isCommercialWorkspace ? "Gestão comercial" : "Visão geral";
  const mobileTabsBase = isCommercialWorkspace
    ? ["Geradores", "Gestão comercial", "Aplicativos"]
    : type === "GERADOR"
    ? ["Clientes", "Colaboradores", "Operação", "Visão geral", "Faturas", "Contratos", "Financeiro"]
    : ["Economia", "Visão geral", "Contratos"];
  const mobileTabs = mobileTabsBase.filter(hasSectionPermission);
  const mobileTabIcons: Record<string, string> = {
    Clientes: "♟",
    Usinas: "ϟ",
    Operação: "⚙",
    "Visão geral": "⌂",
    Faturas: "▤",
    Contratos: "▣",
    Financeiro: "R$",
    Economia: "↯",
    Geradores: "♜",
    "Gestão comercial": "⌂",
    Aplicativos: "▦",
  };
  const sidebarIcons: Record<string, string> = {
    "Visão geral": "⌂", Clientes: "♧", "Unidades consumidoras": "ϟ", Operação: "⚙",
    Faturas: "▤", "Contas de luz": "▥", Contratos: "▣", Financeiro: "R$",
    Carteira: "◈", Colaboradores: "♧", Aplicativos: "▦", Configurações: "⚙",
    Geradores: "☀", Empresas: "◇", "Gestão comercial": "⌂", "Meu plano": "◉",
    "Minha marca": "✦", "Alternar ambiente": "⇄", "Tutoriais da web": "▶",
    Perfil: "♙", Economia: "↯", "Minha unidade": "ϟ", Usinas: "☀",
  };
  function submitGlobalSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = globalSearch.trim().toLocaleLowerCase("pt-BR");
    if (!query) {
      setGlobalSearchFeedback("Digite o que deseja encontrar");
      return;
    }
    const target = globalSearchOptions.find((item) => item.toLocaleLowerCase("pt-BR").includes(query));
    if (!target) {
      setGlobalSearchFeedback("Nenhum resultado encontrado");
      return;
    }
    setGlobalSearchFeedback("");
    setSelectedRecord(null);
    setActiveSection(target);
    setSearchQuery("");
    setGlobalSearch("");
  }
  const generationHistory = (Array.isArray(dashboard?.historico) ? dashboard.historico : [])
    .slice(0, chartPeriod)
    .reverse()
    .map((item: Record<string, unknown>) => ({
      competencia: String(item.competencia ?? ""),
      energia: Math.max(0, Number(item.energiaGerada ?? item.energia_gerada ?? 0)),
    }));
  const chartMaximum = Math.max(1, ...generationHistory.map((item) => item.energia));
  const monthLabel = (competencia: string) => {
    const normalized = competencia.slice(0, 10);
    const match = normalized.match(/^(\d{4})-(\d{2})/);
    if (!match) return competencia.slice(0, 7) || "—";
    return new Intl.DateTimeFormat("pt-BR", { month: "short" })
      .format(new Date(Number(match[1]), Number(match[2]) - 1, 1))
      .replace(".", "");
  };
  const columns: Record<string, Array<[string, string]>> = {
    Usinas: [
      ["nome", "Usina"],
      ["numero_instalacao", "Instalação"],
      ["distribuidora", "Distribuidora"],
      ["status", "Status"],
    ],
    Clientes: [
      ["nome", "Cliente"],
      ["cpf", "CPF/CNPJ"],
      ["email", "E-mail"],
      ["status", "Status"],
    ],
    "Unidades consumidoras": [
      ["numero", "Número da UC"],
      ["titular", "Titular"],
      ["distribuidora", "Distribuidora"],
      ["status", "Status"],
    ],
    Faturas: [
      ["referencia", "Referência"],
      ["valor_total_unificado", "Valor"],
      ["vencimento", "Vencimento"],
      ["status", "Status"],
    ],
    Contratos: [
      ...(type === "GERADOR" ? [
        ["contract_client", "Cliente"],
        ["numero", "Contrato"],
        ["unit_number", "Unidade consumidora"],
        ["contract_status", "Status"],
      ] : [
        ["titular", "Unidade/Titular"],
        ["numero", "Número UC"],
        ["modalidade", "Modalidade"],
        ["status", "Status"],
      ]) as Array<[string, string]>,
    ],
    Financeiro: [
      ["competencia", "Competência"],
      ["receitaPrevista", "Previsto"],
      ["receitaRealizada", "Realizado"],
      ["status", "Status"],
    ],
    Operação: [
      ["competencia", "Competência"],
      ["energia_gerada", "Energia gerada"],
      ["ocupacao", "Ocupação (%)"],
      ["status", "Status"],
    ],
    "Contas de luz": [
      ["referencia", "Referência"],
      ["numero_instalacao", "Instalação"],
      ["valor_total", "Valor"],
      ["status", "Status"],
    ],
    "Minha unidade": [
      ["numero", "Número UC"],
      ["titular", "Titular"],
      ["distribuidora", "Distribuidora"],
      ["status", "Status"],
    ],
    Economia: [
      ["competencia", "Competência"],
      ["consumo", "Consumo"],
      ["economia", "Economia"],
      ["status", "Status"],
    ],
  };
  const formatCell = (field: string, value: unknown) => {
    return formatPortalValue(field, value);
  };
  const visibleData = sectionData.filter(
    (item) =>
      !searchQuery.trim() ||
      Object.values(item).some((value) =>
        String(value ?? "")
          .toLocaleLowerCase("pt-BR")
          .includes(searchQuery.trim().toLocaleLowerCase("pt-BR")),
      ),
  );
  const canCreate =
    type === "GERADOR" &&
    ["Usinas", "Clientes", "Faturas", "Financeiro"].includes(activeSection) &&
    hasSectionPermission(activeSection) && !(isCollaborator && activeSection === "Financeiro");
  const profileAppIcon = type === "CONSUMIDOR" ? consumerAppIcon : generatorAppIcon;
  const usesCustomLogo = Boolean(company.logo_url);
  async function deleteRecord(item: WebRecord) {
    if (
      !session.token ||
      !item.id ||
      !window.confirm("Confirma a exclusão deste registro?")
    )
      return;
    const endpoints: Record<string, string> = {
      Usinas: "/usinas",
      Clientes: "/clientes",
      Faturas: "/faturas",
    };
    const endpoint = endpoints[activeSection];
    if (!endpoint) return;
    const response = await fetch(`${API_URL}${endpoint}/${item.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      window.alert(data.message ?? "Não foi possível excluir.");
      return;
    }
    setRefreshKey((value) => value + 1);
  }
  return (
    <main className={`portal-home${sidebarCollapsed ? " sidebar-collapsed" : ""}`} style={{ "--brand-primary": company.cor_primaria, "--brand-secondary": company.cor_secundaria } as CSSProperties}>
      <header className="portal-topbar">
        <div className="topbar-brand">
          <span className={`profile-brand-mark${usesCustomLogo ? " custom" : ""}`}>
            <img src={company.logo_url || defaultBrandLogo} alt={`Logo ${company.nome}`} />
          </span>
          <span><strong>{company.nome}</strong><small>{isCommercialWorkspace ? "Gestão comercial" : type === "GERADOR" ? "Gestão de energia" : "Portal do consumidor"}</small></span>
        </div>
        {type === "GERADOR" && !isCommercialWorkspace && workspacePlants.length > 0 ? <select className="portal-plant-select" aria-label="Usina ativa" value={activePlantId} onChange={(event) => { setActivePlantId(event.target.value); setSelectedRecord(null); }}>
          {workspacePlants.map((plant) => <option key={String(plant.id)} value={String(plant.id)}>{String(plant.nome ?? "Usina")}</option>)}
        </select> : null}
        {type === "GERADOR" && !isCommercialWorkspace && !isCollaborator ? <button type="button" className="portal-plant-manage" onClick={() => { setActiveSection("Usinas"); setSelectedRecord(workspacePlants.find((plant) => String(plant.id) === activePlantId) ?? null); }}>{activePlantId ? "Editar usina" : "Cadastrar usina"}</button> : null}
        <form className="portal-global-search" onSubmit={submitGlobalSearch}>
          <span aria-hidden="true">⌕</span>
          <input aria-label="Pesquisar no portal" aria-describedby={globalSearchFeedback ? "portal-search-feedback" : undefined} list="portal-search-options" onChange={(event) => { setGlobalSearch(event.target.value); setGlobalSearchFeedback(""); }} placeholder="Pesquisar" value={globalSearch} />
          <datalist id="portal-search-options">{globalSearchOptions.map((item) => <option key={item} value={item} />)}</datalist>
          <button aria-label="Abrir resultado da pesquisa" type="submit">Ir</button>
          {globalSearchFeedback ? <output className="portal-search-feedback" id="portal-search-feedback">{globalSearchFeedback}</output> : null}
        </form>
        <div className="topbar-actions">
          <div className="notification-center">
            <button className="notification-bell" type="button" aria-label={`Notificações${unreadNotifications ? `, ${unreadNotifications} novas` : ""}`} aria-expanded={notificationsOpen} onClick={toggleNotifications}>
              <span aria-hidden="true">🔔</span>{unreadNotifications ? <b>{Math.min(99, unreadNotifications)}</b> : null}
            </button>
            {notificationsOpen ? <section className="notification-panel">
              <header><strong>Notificações</strong><div className="notification-header-actions">{visibleNotifications.length > 0 ? <button className="notification-clear-list" type="button" onClick={clearNotificationList}>Limpar lista</button> : null}<button className="notification-close" type="button" aria-label="Fechar notificações" onClick={() => setNotificationsOpen(false)}>×</button></div></header>
              {unreadNotifications > 0 ? <button className="notification-mark-all" type="button" onClick={() => markNotificationsRead(notifications.map((item) => String(item.id)))}>Marcar todas como lidas</button> : null}
              {notificationsError ? <p className="notification-error" role="status">{notificationsError}</p> : null}
              <div>{visibleNotifications.length ? visibleNotifications.map((item) => {
                const read = readNotificationIds.includes(String(item.id));
                return <article className={read ? "notification-read" : "notification-unread"} key={String(item.id)}><i aria-hidden="true">{read ? "✓" : "!"}</i><span><strong>{String(item.titulo ?? "Aviso")}</strong><small>{String(item.detalhe ?? "")}</small><time>{item.criado_em ? new Date(String(item.criado_em)).toLocaleString("pt-BR") : ""}</time>{!read ? <button type="button" onClick={() => markNotificationsRead([String(item.id)])}>Marcar como lida</button> : null}{typeof item.rota === "string" && /^\/contratos?(?:[/?]|$)|^\/faturas(?:[/?]|$)/.test(item.rota) ? <button type="button" onClick={() => { const route = new URL(String(item.rota), "https://portal.local"); const section = route.pathname.startsWith("/faturas") ? "Faturas" : "Contratos"; const unitId = route.searchParams.get("unidadeId"); if (unitId && type === "CONSUMIDOR") { if (!consumerUnits.some(unit => String(unit.id) === unitId)) { setNotificationsError("Esta UC não está disponível na sua conta."); return; } setSelectedConsumerUnitId(unitId); } void runSolarFlow({ section }).then(() => { setNotificationsOpen(false); markNotificationsRead([String(item.id)]); }).catch(reason => setNotificationsError(reason.message)); }}>Abrir aviso</button> : null}</span></article>;
              }) : !notificationsError ? <p>Nenhuma notificação por enquanto.</p> : null}</div>
            </section> : null}
          </div>
          <button
            className="user-menu-button"
            onClick={() => {
              setSelectedRecord(null);
              setActiveSection("Perfil");
            }}
          >
            Olá, {name}
          </button>
          <button onClick={onLogout}>Sair</button>
        </div>
      </header>
      <div className="portal-layout">
        <aside className="portal-sidebar">
          <div className="sidebar-brand">
            <span className={`profile-app-icon${usesCustomLogo ? " custom" : ""}`}>
              <img src={company.logo_url || profileAppIcon} alt={`Ícone do app ${type === "CONSUMIDOR" ? "Consumidor" : "Gerador"}`} />
            </span>
            <span>
              <strong>{company.nome}</strong>
              <small>Portal de gestão</small>
            </span>
            <button type="button" className="sidebar-toggle" aria-label={sidebarCollapsed ? "Expandir menu" : "Recolher menu"} aria-expanded={!sidebarCollapsed} title={sidebarCollapsed ? "Expandir menu" : "Recolher menu"} onClick={() => setSidebarCollapsed((current) => { safeWrite(localStorage, "andrade_portal_sidebar_collapsed", current ? "0" : "1"); return !current; })}>{sidebarCollapsed ? "›" : "‹"}</button>
          </div>
          <nav>
            {menuGroups.map((group) => (
              <div className="nav-group" key={group.label}>
                <span>{group.label}</span>
                {group.items.map((item) => (
                  <button
                    data-portal-section={item}
                    aria-label={item}
                    title={item}
                    onClick={() => {
                      if (item === "Alternar ambiente") { onChangeWorkspace(null); return; }
                      setSelectedRecord(null);
                      setActiveSection(item);
                      setSearchQuery("");
                      if (item === "Carteira") setWalletNotice(false);
                    }}
                    className={`${activeSection === item ? "active" : ""}${mobileTabs.includes(item) ? " primary-tab-source" : ""}`}
                    key={item}
                  >
                    <b aria-hidden="true">{sidebarIcons[item] ?? item.slice(0, 1)}</b>
                    <span>{item}</span>
                    {walletNotice && item === "Carteira" ? (
                      <em className="wallet-menu-badge">NOVO</em>
                    ) : null}
                    <i>›</i>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="sidebar-help">
            <small>PRECISA DE AJUDA?</small>
            <strong>Fale com o suporte</strong>
            <a href={`mailto:${company.email_suporte || DEFAULT_COMPANY.email_suporte}`}>Entrar em contato →</a>
          </div>
        </aside>
        <nav className={`portal-mobile-tabs ${type === "GERADOR" ? "generator" : "consumer"}`} aria-label="Navegação principal">
          {mobileTabs.map((item) => (
            <button
              aria-current={activeSection === item ? "page" : undefined}
              className={`${item === mobileHomeSection ? "mobile-home-tab" : ""}${activeSection === item ? " active" : ""}`}
              key={item}
              onClick={() => {
                setSelectedRecord(null);
                setActiveSection(item);
                setSearchQuery("");
              }}
              type="button"
            >
              <b aria-hidden="true">{mobileTabIcons[item]}</b>
              <span>{item === mobileHomeSection ? "Home" : item}</span>
            </button>
          ))}
        </nav>
        <section className="portal-dashboard">
          {activeSection === "Carteira" && session.token ? (
            <WalletPanel token={session.token} />
          ) : null}
          <div className="dashboard-heading">
            <div>
              <span className="section-label">
                PORTAL {type === "GERADOR" ? "DO GERADOR" : "DO CLIENTE"}
              </span>
              <h1>{activeSection}</h1>
              {type === "CONSUMIDOR" && consumerUnits.length > 0 ? <label className="consumer-unit-select">Unidade consumidora <select value={selectedConsumerUnitId} onChange={event => { setSelectedConsumerUnitId(event.target.value); setSelectedRecord(null); }}>{consumerUnits.map(unit => <option key={String(unit.id)} value={String(unit.id)}>UC {String(unit.numero ?? "Não informada")}</option>)}</select></label> : null}
              <p className="dashboard-lead">
                {activeSection === "Visão geral"
                  ? "Decisões mais claras com os dados da sua operação."
                  : `Gestão completa de ${activeSection.toLowerCase()} em um só lugar.`}
              </p>
            </div>
            {canCreate && !selectedRecord ? (
              <div className="heading-actions">
                {canCreate ? <button
                  className="primary-action"
                  onClick={() => setActionOpen(true)}
                >
                  {activeSection === "Faturas"
                    ? "+ Importar fatura"
                    : activeSection === "Usinas"
                      ? "+ Nova usina"
                      : activeSection === "Clientes"
                        ? "+ Novo cliente"
                        : "+ Novo fechamento"}
                </button> : null}
              </div>
            ) : null}
          </div>
          {contractOnboardingBlocked && pendingContractUnit ? (
            <RecordDetails key={`${activeSection}:${selectedRecord?.id ?? ""}`}
              section="Contratos"
              record={{ id: pendingContractUnit.id }}
              token={session.token ?? ""}
              isGenerator={false}
              onClose={() => undefined}
              onContractSigned={() => {
                setSelectedRecord(null);
                setActiveSection("Minha unidade");
                setContractAccessKey((value) => value + 1);
                setRefreshKey((value) => value + 1);
              }}
            />
          ) : activeSection === "Visão geral" && dashboardError ? <div className="error-message" role="alert">{dashboardError}</div> : activeSection === "Visão geral" && !dashboard && (type === "CONSUMIDOR" || activePlantId) ? <div className="data-state" role="status">Carregando indicadores da unidade selecionada…</div> : activeSection === "Visão geral" ? (
            type === "CONSUMIDOR" ? (
              <ClientOverview data={dashboard} onNavigate={setActiveSection} companyName={company.nome} onConfigureAutomaticBilling={consumerAutomaticBillingUnit?.id ? () => void openAutomaticBilling() : undefined} />
            ) : (
              <>
                <PortalQuickAccess storageKey="gerador-home" items={[
                  { icon: "R$", label: "Saldo em carteira", detail: walletHome ? formatPortalValue("saldo", walletHome.saldoDisponivel) : "Consultar saldo", badge: walletNotice, onClick: openWallet },
                  { icon: "C", label: "Clientes", detail: "Cadastros e unidades", onClick: () => setActiveSection("Clientes") },
                  { icon: "✎", label: "Editar dados da usina", detail: "Usina selecionada", onClick: () => { setActiveSection("Usinas"); setSelectedRecord(workspacePlants.find((plant) => String(plant.id) === activePlantId) ?? null); } },
                  { icon: "C", label: "Colaboradores", detail: "Equipe e permissões", onClick: () => setActiveSection("Colaboradores") },
                  { icon: "⚡", label: "Unidades consumidoras", detail: "Alocação e faturamento", onClick: () => setActiveSection("Unidades consumidoras") },
                  { icon: "PDF", label: "Faturamento via PDF", detail: "Importar conta de energia", onClick: () => { setActiveSection("Faturas"); setActionOpen(true); } },
                  { icon: "▤", label: "Faturas", detail: "Histórico da carteira", onClick: () => setActiveSection("Faturas") },
                  { icon: "≡", label: "Contratos", detail: "Documentos das UCs", onClick: () => setActiveSection("Contratos") },
                  { icon: "$", label: "Financeiro", detail: "Receita e transferências", onClick: () => setActiveSection("Financeiro") },
                  { icon: "◇", label: "Meu plano", detail: "Assinatura, recursos e upgrade", onClick: () => setActiveSection("Meu plano") },
                ]} />
                {walletHome ? (
                  <button
                    className={`wallet-home-card ${walletNotice ? "has-notice" : ""}`}
                    onClick={openWallet}
                  >
                    <span className="wallet-home-icon">R$</span>
                    <span>
                      <small>SALDO EM CARTEIRA</small>
                      <strong>
                        {walletHome.saldoDisponivel.toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}
                      </strong>
                      <em>
                        {walletHome.transferenciaAutomatica
                          ? "Transferência automática ativa"
                          : "Transferência manual"}
                      </em>
                    </span>
                    <span className="wallet-home-side">
                      {walletNotice ? <b>Novo recebimento</b> : null}
                      <small>Total recebido</small>
                      <strong>
                        {walletHome.totalRecebido.toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}
                      </strong>
                      <i>Abrir carteira →</i>
                    </span>
                  </button>
                ) : null}
                <div className="dashboard-metrics top-metrics">
                  <article>
                    <small>Geração no mês</small>
                    <strong>{energy} kWh</strong>
                    <span className="metric-up">Competência atual</span>
                  </article>
                  <article>
                    <small>Clientes ativos</small>
                    <strong>{clients}</strong>
                    <span>Carteira atual</span>
                  </article>
                  <article>
                    <small>Receita prevista</small>
                    <strong>{revenue}</strong>
                    <span className="metric-up">Receita informada no fechamento</span>
                  </article>
                  <article>
                    <small>Energia disponível</small>
                    <strong>
                      {available.toLocaleString("pt-BR", {
                        maximumFractionDigits: 0,
                      })}{" "}
                      kWh
                    </strong>
                    <span>Pronta para alocação</span>
                  </article>
                </div>
                <div className="analytics-grid">
                  <article className="chart-card">
                    <div className="card-heading">
                      <div>
                        <small>DESEMPENHO</small>
                        <h2>Geração de energia</h2>
                      </div>
                      <select aria-label="Período" value={chartPeriod} onChange={(event) => setChartPeriod(Number(event.target.value) === 6 ? 6 : 12)}>
                        <option value={12}>Últimos 12 meses</option>
                        <option value={6}>Últimos 6 meses</option>
                      </select>
                    </div>
                    {generationHistory.length ? (
                      <div className="bar-chart">
                        {generationHistory.map((item) => (
                          <div key={item.competencia} title={`${item.energia.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kWh · ${item.competencia}`}>
                            <b>{item.energia.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</b>
                            <span style={{ height: `${Math.max(4, item.energia / chartMaximum * 100)}%` }} />
                            <small>{monthLabel(item.competencia)}</small>
                          </div>
                        ))}
                      </div>
                    ) : <div className="chart-empty">Ainda não há produção mensal processada.</div>}
                  </article>
                  <article className="allocation-card">
                    <div className="card-heading">
                      <div>
                        <small>ALOCAÇÃO</small>
                        <h2>Uso da energia</h2>
                      </div>
                    </div>
                    <div
                      className="donut"
                      style={{
                        background: `conic-gradient(#0a9b57 0 ${occupancy}%, #e5eee9 ${occupancy}% 100%)`,
                      }}
                    >
                      <div>
                        <strong>
                          {occupancy.toLocaleString("pt-BR", {
                            maximumFractionDigits: 0,
                          })}
                          %
                        </strong>
                        <small>alocada</small>
                      </div>
                    </div>
                    <div className="allocation-legend">
                      <span>
                        <i className="allocated" />
                        Energia alocada
                      </span>
                      <span>
                        <i />
                        Disponível
                      </span>
                    </div>
                  </article>
                </div>
                <div className="smart-row">
                  <div>
                    <span className="smart-icon">✦</span>
                    <div>
                      <small>ANÁLISE DA ALOCAÇÃO</small>
                      <strong>
                        {available > 0
                          ? `Você possui ${available.toLocaleString("pt-BR")} kWh disponíveis para novos clientes.`
                          : "Consulte a produção e a alocação da usina antes de definir novos rateios."}
                      </strong>
                    </div>
                  </div>
                  <button onClick={() => setActiveSection("Financeiro")}>
                    Ver análise completa →
                  </button>
                </div>
              </>
            )
          ) : selectedPendingContractUnit && session.token ? (
            <RecordDetails key={`${activeSection}:${selectedRecord?.id ?? ""}`}
              section="Contratos"
              record={{ id: selectedPendingContractUnit.id }}
              token={session.token}
              isGenerator={false}
              onContractSigned={() => {
                setSelectedRecord(null);
                setActiveSection("Minha unidade");
                setContractAccessKey((value) => value + 1);
                setRefreshKey((value) => value + 1);
              }}
              onClose={() => setSelectedRecord(null)}
            />
          ) : selectedRecord && session.token ? (
            <RecordDetails key={`${activeSection}:${selectedRecord?.id ?? ""}`}
              section={activeSection}
              record={selectedRecord}
              token={session.token}
              isGenerator={type === "GERADOR"}
              onContractSigned={() => {
                setSelectedRecord(null);
                setActiveSection("Minha unidade");
                setContractAccessKey((value) => value + 1);
                setRefreshKey((value) => value + 1);
              }}
              onClose={() => setSelectedRecord(null)}
            />
          ) : activeSection === "Empresas" && session.token ? (
            <CompaniesPanel token={session.token} />
          ) : activeSection === "Geradores" && session.token ? (
            <GeneratorInvitePanel token={session.token} />
          ) : activeSection === "Colaboradores" && session.token ? (
            <CollaboratorsPanel token={session.token} apiUrl={API_URL} commercial={isCommercialWorkspace} />
          ) : activeSection === "Gestão comercial" && session.token ? (
            <><PortalQuickAccess storageKey="comercial-home" items={[
              { icon: "G", label: "Contas geradoras", detail: "Convites e acessos", onClick: () => setActiveSection("Geradores") },
              { icon: "E", label: "Empresas parceiras", detail: "Identidade e isolamento", onClick: () => setActiveSection("Empresas") },
              { icon: "☀", label: "Gestão de Usinas", detail: "Alternar ambiente", onClick: () => onChangeWorkspace("USINAS") },
              { icon: "P", label: "Perfil administrativo", detail: "Dados e segurança", onClick: () => setActiveSection("Perfil") },
              ...(canManageTeam ? [{ icon: "EQ", label: "Equipe comercial", detail: "Convites, permissões e auditoria", onClick: () => setActiveSection("Colaboradores") }] : []),
              { icon: "APP", label: "Aplicativos", detail: "Compartilhar instaladores", onClick: () => setActiveSection("Aplicativos") },
            ]} /><CommercialManagementPanel token={session.token} /></>
          ) : activeSection === "Minha marca" && session.token ? (
            <GeneratorIdentityPanel token={session.token} />
          ) : activeSection === "Meu plano" && session.token ? (
            <MySubscriptionPanel token={session.token} />
          ) : activeSection === "Aplicativos" ? (
            <AppDownloadsPanel type={type} />
          ) : activeSection === "Financeiro" && session.token ? (
            <FinancialOverviewPanel token={session.token} records={visibleData} loading={sectionLoading} error={sectionError} onStartPdfBilling={() => { setActiveSection("Faturas"); setActionOpen(true); }} onStartManualBilling={() => setManualBillingOpen(true)} onConfigureAutomaticBilling={() => void openAutomaticBilling()} onOpenInvoices={() => setActiveSection("Faturas")} />
          ) : activeSection === "Operação" && session.token ? (
            <OperationPanel token={session.token} plantId={activePlantId} onOpen={(record) => setSelectedRecord(record)} />
          ) : activeSection === "Tutoriais da web" ? (
            <section className="section-workspace"><span className="section-label">CENTRAL DE AJUDA</span><h2>Tutoriais da web</h2><p>Aprenda as funções do portal no ambiente correspondente ao seu perfil.</p><TutorialCenter profile={type} defaultOpen /></section>
          ) : activeSection === "Perfil" && session.token ? (
            <>{type === "GERADOR" && session.usuario?.perfil === "ADMIN" ? <div className="profile-workspace-switch"><span><small>AMBIENTE ADMINISTRATIVO</small><strong>{workspace === "COMERCIAL" ? "Gestão Comercial" : "Gestão de Usinas"}</strong></span><button onClick={() => onChangeWorkspace(workspace === "COMERCIAL" ? "USINAS" : "COMERCIAL")}>Alternar para {workspace === "COMERCIAL" ? "Gestão de Usinas" : "Gestão Comercial"}</button><button onClick={() => onChangeWorkspace(null)}>Escolher ambiente</button></div> : null}<ProfilePanel key={refreshKey} type={type} token={session.token} fallback={session.usuario} /></>
          ) : activeSection === "Configurações" ? (
            <AccountSettingsPanel />
          ) : (
            <>
              <SectionInsights section={activeSection} records={visibleData} />
              <div className={`section-workspace${activeSection === "Financeiro" ? " finance-workspace" : ""}`}>
                <div className="data-toolbar">
                  <div>
                    <small>DADOS ATUALIZADOS</small>
                    <strong>
                      {visibleData.length} registro
                      {visibleData.length === 1 ? "" : "s"}
                    </strong>
                  </div>
                  <div className="toolbar-actions">
                    <input
                      aria-label="Buscar"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder={`Buscar em ${activeSection.toLowerCase()}...`}
                    />
                    <button onClick={() => setRefreshKey((value) => value + 1)}>
                      Atualizar
                    </button>
                  </div>
                </div>
                {sectionLoading ? (
                  <div className="data-state">Carregando dados...</div>
                ) : sectionError ? (
                  <div className="data-state error-message">{sectionError}</div>
                ) : visibleData.length ? (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          {(columns[activeSection] ?? []).map(([, label]) => (
                            <th key={label}>{label}</th>
                          ))}
                          {["Usinas", "Clientes", "Faturas"].includes(
                            activeSection,
                          ) ? (
                            <th>Ações</th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleData.map((item, index) => (
                          <tr
                            className="clickable-row"
                            onClick={() => setSelectedRecord(item._detail_id ? { ...item, id: item._detail_id } : item)}
                            key={String(item.id ?? index)}
                          >
                            {(columns[activeSection] ?? []).map(([field]) => (
                              <td key={field}>
                                {field === "status" ? (
                                  <span className="table-status">
                                    {formatCell(field, item[field])}
                                  </span>
                                ) : (
                                  formatCell(
                                    field,
                                    item[field] ??
                                      (field === "titular"
                                        ? item.nome
                                        : field === "valor_total_unificado"
                                          ? (item.valor_total ?? item.valor)
                                          : undefined),
                                  )
                                )}
                              </td>
                            ))}
                            {["Usinas", "Clientes", "Faturas"].includes(
                              activeSection,
                            ) ? (
                              <td>
                                <div className="row-actions">
                                  <button
                                    className="table-action"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setSelectedRecord(item);
                                    }}
                                  >
                                    Abrir
                                  </button>
                                  <button
                                    className="table-action danger"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      void deleteRecord(item);
                                    }}
                                  >
                                    Excluir
                                  </button>
                                </div>
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="data-state">
                    <strong>Nenhum registro encontrado</strong>
                    <span>
                      {searchQuery
                        ? "Tente outro termo de busca."
                        : canCreate
                          ? "Use “Nova ação” para começar."
                          : "Os dados aparecerão aqui quando estiverem disponíveis."}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
          {actionOpen && session.token ? (
            <ActionDialog
              section={activeSection}
              token={session.token}
              onClose={() => setActionOpen(false)}
              onSuccess={() => setRefreshKey((value) => value + 1)}
            />
          ) : null}
          {manualBillingOpen && session.token ? <ManualBillingModal token={session.token} onClose={() => setManualBillingOpen(false)} onSuccess={() => { setRefreshKey((value) => value + 1); setActiveSection("Faturas"); }} /> : null}
          {automaticBillingUnit?.id && session.token ? <AutomaticBillingModal token={session.token} unit={automaticBillingUnit} accessType={type} onClose={() => setAutomaticBillingUnit(null)} /> : null}
        </section>
      </div>
      {session.token ? <SolarAssistantWeb key={`${session.usuario?.id}:${type}:${workspace}:${activePlantId}:${selectedConsumerUnitId}`} apiUrl={API_URL} token={session.token} variant={type} context={{ variant: type, plantId: activePlantId, unit: selectedConsumerUnit, clientId: session.usuario?.cliente_id, allowedSections: solarSections, scope: JSON.stringify([session.usuario?.id, type, workspace, activePlantId, selectedConsumerUnitId, session.usuario?.papel_empresa, session.usuario?.permissoes, solarSections]) }} onChanged={() => { setSelectedRecord(null); setRefreshKey(value => value + 1); }} onFlow={runSolarFlow} onNavigate={section => { if (solarSections.includes(section)) void runSolarFlow({ section }).catch(reason => window.alert(reason.message)); }} /> : null}
    </main>
  );
}

function ContasCemigPanel({ token, plantId }: { token: string; plantId: string }) {
  type Conta = { id: string; uc: string; cliente: string | null; referencia: string; valor: number; situacao: string };
  const [dados, setDados] = useState<{ titularidadeGerador: boolean; contas: Conta[] }>();
  const [erro, setErro] = useState("");
  const [versao, atualizar] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setDados(undefined);
    setErro("");
    fetch(API_URL + "/usinas/" + encodeURIComponent(plantId) + "/cemig-quitacao", {
      headers: { Authorization: "Bearer " + token },
      signal: controller.signal,
    }).then(async resposta => {
      if (!resposta.ok) throw new Error();
      setDados(await resposta.json());
    }).catch(() => {
      if (!controller.signal.aborted) setErro("Não foi possível consultar as contas da CEMIG.");
    });
    return () => controller.abort();
  }, [token, plantId, versao]);
  const situacoes: Record<string, string> = {
    PAGA_NA_CEMIG: "Paga na CEMIG",
    AGUARDANDO_CONFERENCIA: "Aguardando conferência",
    A_VENCER: "A vencer",
  };
  return <section className="section-workspace">
    <h2>Contas pagas na CEMIG</h2>
    <button type="button" className="tool-button" onClick={() => atualizar(valor => valor + 1)}>Atualizar situação</button>
    {erro && <p role="alert">{erro}</p>}
    {!dados && !erro && <p role="status">Consultando contas…</p>}
    {dados && !dados.titularidadeGerador && <p>A conferência está disponível para unidades sob titularidade do gerador.</p>}
    {dados?.titularidadeGerador && (dados.contas.length ? <ul>{dados.contas.map(conta =>
      <li key={conta.id}><strong>{conta.cliente || "UC " + conta.uc} · {conta.referencia}</strong>
        <div>UC {conta.uc} · {Number(conta.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} · {situacoes[conta.situacao] ?? conta.situacao}</div>
      </li>)}</ul> : <p>Nenhuma conta para conferir nesta usina.</p>)}
  </section>;
}

function OperationPanel({ token, plantId, onOpen }: { token: string; plantId: string; onOpen: (record: WebRecord) => void }) {
  const [summary, setSummary] = useState<any>();
  const [records, setRecords] = useState<WebRecord[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (competencia?: string) => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const suffix = competencia ? `?competencia=${encodeURIComponent(competencia)}` : "";
      const [summaryResponse, recordsResponse] = await Promise.all([fetch(`${API_URL}/fechamentos/resumo${suffix}`, { headers }), fetch(`${API_URL}/fechamentos`, { headers })]);
      const nextSummary = await summaryResponse.json();
      const nextRecords = await recordsResponse.json();
      if (!summaryResponse.ok) throw new Error(nextSummary.message ?? "Não foi possível carregar a operação.");
      setSummary(nextSummary);
      setSelected(nextSummary.competencia);
      setRecords((Array.isArray(nextRecords) ? nextRecords : []).filter((item) => String(item.competencia ?? "").slice(0, 7) === nextSummary.competencia));
    } catch (error) { window.alert(error instanceof Error ? error.message : "Não foi possível carregar a operação."); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  const money = (value: unknown) => Number(value ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const power = (value: unknown) => `${Number(value ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh`;
  if (loading && !summary) return <div className="data-state">Consolidando a competência...</div>;
  return <div className="operation-workspace">
    {plantId && <ContasCemigPanel key={plantId} token={token} plantId={plantId} />}
    <div className="operation-periods">{(summary?.competencias ?? []).map((item: string) => <button className={selected === item ? "active" : ""} key={item} onClick={() => void load(item)}>{item.split("-").reverse().join("/")}</button>)}</div>
    <section className="operation-hero"><div><small>FECHAMENTO DA COMPETÊNCIA</small><h2>{selected.split("-").reverse().join("/")}</h2><p>Produção, rateio, faturamento e recebimentos consolidados automaticamente.</p></div><span className={summary?.prontoParaFechar ? "ready" : "pending"}>{summary?.prontoParaFechar ? "Conferida" : `${summary?.alertas?.length ?? 0} pendência(s)`}</span></section>
    <div className="operation-metrics"><article><small>ENERGIA GERADA</small><strong>{power(summary?.energiaGerada)}</strong></article><article><small>ENERGIA ALOCADA</small><strong>{power(summary?.energiaAlocada)}</strong></article><article><small>DISPONÍVEL</small><strong>{power(summary?.energiaDisponivel)}</strong></article><article><small>OCUPAÇÃO</small><strong>{Number(summary?.ocupacao ?? 0).toFixed(1)}%</strong></article></div>
    <div className="operation-columns"><section className="operation-finance"><small>RESULTADO FINANCEIRO</small><h3>{money(summary?.receitaPrevista)}</h3><div><span>Recebido <b>{money(summary?.receitaRecebida)}</b></span><span>Pendente <b>{money(summary?.receitaPendente)}</b></span><span>Vencidas <b>{summary?.faturasVencidas ?? 0}</b></span></div></section><section className="operation-check"><small>CONFERÊNCIA</small><div><span>Usinas processadas <b>{summary?.fechamentos ?? 0}/{summary?.totalUsinas ?? 0}</b></span><span>Faturas emitidas <b>{summary?.totalFaturas ?? 0}</b></span><span>Faturas pagas <b>{summary?.faturasPagas ?? 0}</b></span><span>Faturas pendentes <b>{summary?.faturasPendentes ?? 0}</b></span></div></section></div>
    {(summary?.alertas ?? []).length ? <section className="operation-alerts"><strong>Pendências antes do fechamento</strong>{summary.alertas.map((alert: string) => <p key={alert}>• {alert}</p>)}</section> : null}
    <section className="section-workspace"><span className="section-label">USINAS NESTA COMPETÊNCIA</span><div className="operation-plants">{records.length ? records.map((item: any) => <button key={item.id} onClick={() => onOpen(item)}><span><strong>{item.usinas?.nome ?? "Usina"}</strong><small>{power(item.energia_gerada)} gerados · {power(item.energia_alocada)} alocados</small></span><b>{Number(item.ocupacao ?? 0).toFixed(1)}%</b></button>) : <div className="data-state">Nenhuma usina processada nesta competência.</div>}</div></section>
  </div>;
}

function TutorialCenter({ profile, defaultOpen = false }: { profile: AccessType; defaultOpen?: boolean }) {
  const generator = profile === "GERADOR";
  const [tutorialSearch, setTutorialSearch] = useState("");
  const normalizedSearch = tutorialSearch.trim().toLocaleLowerCase("pt-BR");
  const tutorials = generator ? [
    { file: "web-gerador-convite-e-uc", title: "Do convite ao cadastro da UC", detail: "Convite, aceite, conta vinculada, alocação e desconto" },
    { file: "web-gerador-recebimento-automatico", title: "Ativar recebimento automático", detail: "UC, endereço exclusivo e encaminhamento de e-mail" },
    { file: "web-gerador-faturamento", title: "Faturar pela conta de energia", detail: "Importação, revisão, documentos e pagamento" },
    { file: "web-gerador-multiempresa-e-marca", title: "Multiempresa e identidade própria", detail: "Novo ambiente, plano, logo e cores" },
  ] : [
    { file: "web-consumidor-conta-vinculada", title: "Vincular uma conta ao CPF", detail: "Envio do PDF, análise e disponibilidade para o gerador" },
    { file: "web-consumidor-fatura-e-pagamento", title: "Entender e pagar a fatura", detail: "Composição unificada, economia, Pix e boleto" },
  ];
  const visibleTutorials = tutorials.filter((tutorial) => !normalizedSearch || `${tutorial.title} ${tutorial.detail}`.toLocaleLowerCase("pt-BR").includes(normalizedSearch));
  return (
    <details className="tutorial-center" open={defaultOpen || undefined}>
      <summary><span>▶</span><strong>Tutoriais da web — {generator ? "Gerador" : "Consumidor"}</strong><small>Vídeos curtos separados por função</small></summary>
      <label className="tutorial-search"><span>Buscar tutorial</span><div><Icon name="search" /><input type="search" value={tutorialSearch} onChange={(event) => setTutorialSearch(event.target.value)} placeholder="Digite uma função ou assunto" /></div></label>
      <div className="tutorial-video-grid">
        {visibleTutorials.map((tutorial) => <article className="tutorial-profile-video" key={tutorial.file}>
          <div><b>{generator ? "G" : "C"}</b><span><strong>{tutorial.title}</strong><small>{tutorial.detail}</small></span></div>
          <video controls playsInline preload="metadata" poster={`/tutorials/${tutorial.file}.png`}>
            <source src={`/tutorials/${tutorial.file}.mp4`} type="video/mp4" />
            Seu navegador não oferece suporte a vídeos MP4.
          </video>
        </article>)}
        {!visibleTutorials.length ? <p className="tutorial-empty">Nenhum tutorial encontrado.</p> : null}
      </div>
    </details>
  );
}

function PortalApp() {
  const trialRequested = new URLSearchParams(window.location.search).get("teste") === "1";
  const [rememberedLogin] = useState(readRememberedLogin);
  const [session, setSession] = useState<PortalSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  useEffect(() => {
    let active = true;
    const stored = readSession();
    void fetch(`${API_URL}/auth/session`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...(stored?.token && stored.token !== "cookie-session" ? { legacyToken: stored.token } : {}) }),
    }).then(async response => {
      if (response.status === 401) { safeRemove(sessionStorage, "andrade_energy_portal_session"); return; }
      const data = await response.json();
      if (!response.ok || !data.usuario?.id || data.token !== "cookie-session") throw new Error("Não foi possível validar sua sessão. Tente recarregar o portal.");
      const accessType = sessionAccessType(data.usuario.perfil);
      if (!accessType) throw new Error("Perfil de sessão inválido.");
      const metadata = stored?.usuario?.id === data.usuario.id ? stored : {};
      const next: PortalSession = { ...metadata, ...data, accessType };
      safeWrite(sessionStorage, "andrade_energy_portal_session", JSON.stringify(next));
      if (active) {
        setSession(next);
        if (window.location.pathname !== (accessType === "GERADOR" ? "/gerador" : "/cliente")) window.history.replaceState({}, "", accessType === "GERADOR" ? "/gerador" : "/cliente");
      }
    }).catch(() => { if (active) setError("Não foi possível validar sua sessão. Recarregue o portal ou entre novamente."); })
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, []);
  const [accessType, setAccessType] = useState<AccessType | null>(trialRequested ? "GERADOR" : rememberedLogin.accessType);
  const [email, setEmail] = useState(rememberedLogin.email);
  const [password, setPassword] = useState("");
  const [rememberLogin, setRememberLogin] = useState(Boolean(rememberedLogin.email));
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const expired = () => {
      safeRemove(sessionStorage, "andrade_energy_portal_session");
      setSession(null); setAccessType(null); setPassword("");
      setError("Sua sessão expirou. Entre novamente para continuar.");
      window.history.replaceState({}, "", "/");
    };
    window.addEventListener("andrade-session-expired", expired);
    return () => window.removeEventListener("andrade-session-expired", expired);
  }, []);
  const [trialStage, setTrialStage] = useState<"idle" | "form" | "success">(trialRequested ? "form" : "idle");
  const [trial, setTrial] = useState({ convite: "", nome: "", cpf: "", telefone: "", email: "", senha: "", confirmarSenha: "" });
  const [trialResult, setTrialResult] = useState<any>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accessType || loading) return;
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          senha: password,
          tipo: accessType,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.message ?? "Não foi possível acessar sua conta.");
      if (!data.usuario?.id || data.token !== "cookie-session") throw new Error("O servidor não confirmou a sessão. Tente novamente.");
      setPassword("");
      const confirmedAccessType = sessionAccessType(data.usuario.perfil);
      if (!confirmedAccessType || confirmedAccessType !== accessType) throw new Error("O perfil retornado não corresponde ao acesso solicitado.");
      const portalSession = { ...data, accessType: confirmedAccessType } as PortalSession;
      if (rememberLogin) {
        safeWrite(localStorage,
          REMEMBER_LOGIN_KEY,
          JSON.stringify({ email: email.trim().toLowerCase(), accessType }),
        );
      } else {
        safeRemove(localStorage, REMEMBER_LOGIN_KEY);
      }
      safeWrite(sessionStorage,
        "andrade_energy_portal_session",
        JSON.stringify(portalSession),
      );
      setSession(portalSession);
      window.history.pushState(
        {},
        "",
        accessType === "GERADOR" ? "/gerador" : "/cliente",
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Confira os dados e tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function submitTrial(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError("");
    if (trial.senha !== trial.confirmarSenha) return setError("As senhas não coincidem.");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/cadastro`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...trial, cpf: trial.cpf.replace(/\D/g, ""), tipo: "GERADOR" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message ?? "Não foi possível criar a conta com este convite.");
      setTrialResult(data);
      setTrialStage("success");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Confira os dados e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  const routeType: AccessType | null = window.location.pathname.startsWith(
    "/gerador",
  )
    ? "GERADOR"
    : window.location.pathname.startsWith("/cliente")
      ? "CONSUMIDOR"
      : null;

  async function logoutPortal() {
    try {
      const response = await fetch(`${API_URL}/auth/logout`, { method: "POST" });
      if (!response.ok && response.status !== 401) setError("Acesso local encerrado. Não foi possível confirmar a revogação no servidor.");
    } catch { setError("Não foi possível encerrar a sessão no servidor. Tente novamente."); return; }
    safeRemove(sessionStorage, "andrade_energy_portal_session");
    setSession(null);
    setAccessType(null);
    window.history.replaceState({}, "", "/");
  }

  function changeAdminWorkspace(workspace: AdminWorkspace | null) {
    if (!session) return;
    if (!workspace) {
      const next = { ...session };
      delete next.adminWorkspace;
      safeWrite(sessionStorage, "andrade_energy_portal_session", JSON.stringify(next));
      setSession(next);
      return;
    }
    const next = { ...session, adminWorkspace: workspace };
    safeWrite(sessionStorage, "andrade_energy_portal_session", JSON.stringify(next));
    setSession(next);
  }

  if (checkingSession) return <main className="page-shell"><p role="status">Verificando sua sessão…</p></main>;
  if (routeType && session) {
    const isAdminGenerator = (session.accessType ?? routeType) === "GERADOR" && session.usuario?.perfil === "ADMIN";
    if (isAdminGenerator && !session.adminWorkspace) return <AdminWorkspaceChoice name={session.usuario?.nome} onChoose={changeAdminWorkspace} onLogout={logoutPortal} />;
    return (
      <PortalHome
        session={session}
        type={session.accessType ?? routeType}
        workspace={session.adminWorkspace}
        onChangeWorkspace={changeAdminWorkspace}
        onLogout={logoutPortal}
      />
    );
  }

  return (
    <main className="page-shell">
      <section className="visual-panel">
        <div className="visual-overlay" />
        <header className="brand">
          <span className="brand-logo-wrap">
            <AnimatedLogo />
            <img
              className="brand-lightbulb"
              src={bulbImage}
              alt=""
              aria-hidden="true"
            />
          </span>
          <span>Portal de energia</span>
        </header>
        <div className="visual-copy">
          <div className="pill">
            <span /> Plataforma completa para geradores
          </div>
          <h1>
            Sua operação.
            <br />
            <em>Mais simples.</em>
          </h1>
          <p>
            Gerencie usinas, clientes, contratos e faturamento em um só lugar.
          </p>
          <div className="visual-highlights" aria-label="Principais informações dos planos">
            <span><strong>45 dias</strong><small>sem cobrança</small></span>
            <span><strong>Planos</strong><small>consulte os valores atuais</small></span>
            <span><strong>Mensal ou anual</strong><small>escolha seu ciclo</small></span>
          </div>
        </div>
        <div className="trust-row">
          <div>
            <Icon name="check" />
            <span>Dados protegidos</span>
          </div>
          <div>
            <Icon name="check" />
            <span>Gestão transparente</span>
          </div>
        </div>
      </section>

      <section className="access-panel" id="acesso">
        <div className="access-content">
          {!accessType ? (
            <div className="choice-view">
              <span className="section-label">ÁREA DE ACESSO</span>
              <h2>Como você quer entrar?</h2>
              <p className="lead">
                Escolha seu perfil para acessar uma experiência feita para você.
              </p>

              {error ? <div className="error-message" role="alert">{error}</div> : null}
              <div className="role-grid">
                <button
                  className="role-card client"
                  onClick={() => setAccessType("CONSUMIDOR")}
                >
                  <span className="role-icon">
                    <Icon name="user" />
                  </span>
                  <span className="role-copy">
                    <strong>Sou cliente</strong>
                    <small>Acompanhe economia, faturas e contratos</small>
                  </span>
                  <span className="role-arrow">
                    <Icon name="arrow" />
                  </span>
                </button>
                <button
                  className="role-card generator"
                  onClick={() => setAccessType("GERADOR")}
                >
                  <span className="role-icon">
                    <Icon name="sun" />
                  </span>
                  <span className="role-copy">
                    <strong>Sou gerador</strong>
                    <small>Gerencie usinas, clientes e resultados</small>
                  </span>
                  <span className="role-arrow">
                    <Icon name="arrow" />
                  </span>
                </button>
              </div>

              <div className="support-note">
                <span>Primeiro acesso?</span>
                <a href="mailto:contato@andradese.com.br">
                  Fale com nossa equipe
                </a>
                <a href="/planos">Conheça os planos</a>
              </div>
              <a className="choice-trial-banner temporarily-disabled" aria-disabled="true">
                <span><b>TESTE GRÁTIS POR 45 DIAS</b><small>Conheça toda a gestão antes da primeira cobrança.</small></span>
                <strong>Disponível após a homologação</strong>
              </a>
              <div className="multi-company-note">
                <b>Plataforma multiempresa</b>
                <span>Cada empresa opera em um ambiente isolado, com sua própria equipe, dados e identidade visual.</span>
              </div>
            </div>
          ) : trialStage === "form" ? (
            <form className="login-view trial-signup" onSubmit={submitTrial}>
              <button type="button" className="back-button" onClick={() => { setTrialStage("idle"); setError(""); }}><span>←</span> Voltar ao login</button>
              <span className="trial-badge">CONVITE DO ADMINISTRADOR</span>
              <h2>Crie sua conta de gerador</h2>
              <p className="lead">O cadastro é liberado somente com a chave enviada pela conta administradora.</p>
              <div className="trial-form-grid">
                <label className="trial-invite-key">Chave do convite<input required value={trial.convite} onChange={(e)=>setTrial({...trial,convite:e.target.value.trim()})} autoCapitalize="none" placeholder="Cole a chave recebida por e-mail"/></label>
                <label>Nome completo<input required value={trial.nome} onChange={(e)=>setTrial({...trial,nome:e.target.value})} autoComplete="name"/></label>
                <label>CPF<input required inputMode="numeric" maxLength={14} value={trial.cpf} onChange={(e)=>setTrial({...trial,cpf:e.target.value})} placeholder="000.000.000-00"/></label>
                <label>Telefone<input inputMode="tel" value={trial.telefone} onChange={(e)=>setTrial({...trial,telefone:e.target.value})} placeholder="(00) 00000-0000"/></label>
                <label>E-mail<input required type="email" value={trial.email} onChange={(e)=>setTrial({...trial,email:e.target.value})} autoComplete="email"/></label>
                <label>Senha<input required minLength={6} type="password" value={trial.senha} onChange={(e)=>setTrial({...trial,senha:e.target.value})} autoComplete="new-password"/></label>
                <label>Confirmar senha<input required minLength={6} type="password" value={trial.confirmarSenha} onChange={(e)=>setTrial({...trial,confirmarSenha:e.target.value})} autoComplete="new-password"/></label>
              </div>
              <label className="trial-consent"><input required type="checkbox"/><span>Li e aceito os <a href="/termos" target="_blank" rel="noopener noreferrer">Termos de Uso</a>. Estou ciente da <a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>, que explica o tratamento dos meus dados.</span></label>
              {error && <div className="error-message" role="alert">{error}</div>}
              <button className="submit-button" disabled={loading}>{loading ? "Criando seu acesso..." : <>Criar conta <Icon name="arrow"/></>}</button>
            </form>
          ) : trialStage === "success" ? (
            <div className="trial-success">
              <span className="trial-success-icon">✓</span>
              <span className="section-label">CONTA CONFIGURADA</span>
              <h2>Sua conta foi criada</h2>
              <p>Olá, <strong>{trial.nome}</strong>. Sua conta do Gerador já está vinculada ao CPF informado e pronta para uso.</p>
              <div className="trial-period"><span><small>CADASTRO</small><strong>{new Date().toLocaleDateString("pt-BR")}</strong></span><span><small>STATUS</small><strong>Ativo</strong></span></div>
              <div className="trial-download-wrap"><AppDownloadLink href={trialResult?.downloadUrl || APP_GERADOR_URL} app="Gerador" description="Android · conta de teste pronta" /></div>
              <button className="trial-login-link" onClick={()=>{ setEmail(trial.email); setPassword(trial.senha); setTrialStage("idle"); }}>Entrar pelo portal com esta conta</button>
              <p className="trial-footnote">A conta está vinculada à empresa que emitiu o convite.</p>
            </div>
          ) : (
            <form className="login-view" onSubmit={submit}>
              <button
                type="button"
                className="back-button"
                onClick={() => {
                  setAccessType(null);
                  setError("");
                }}
              >
                <span>←</span> Trocar perfil
              </button>
              <div
                className={`selected-role ${accessType === "GERADOR" ? "generator" : "client"}`}
              >
                <span className="role-icon">
                  <Icon name={accessType === "GERADOR" ? "sun" : "user"} />
                </span>
                <div>
                  <small>Você está entrando como</small>
                  <strong>
                    {accessType === "GERADOR" ? "Gerador" : "Cliente"}
                  </strong>
                </div>
              </div>
              <h2>Bem-vindo de volta</h2>
              <p className="lead">Informe seus dados para continuar.</p>

              <label>E-mail</label>
              <div className="field">
                <Icon name="mail" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  autoComplete="email"
                  required
                />
              </div>
              <label>Senha</label>
              <div className="field">
                <Icon name="lock" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  aria-label="Mostrar ou ocultar senha"
                  onClick={() => setShowPassword((value) => !value)}
                >
                  <Icon name="eye" />
                </button>
              </div>
              <div className="form-tools">
                <label className="remember">
                  <input
                    type="checkbox"
                    checked={rememberLogin}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setRememberLogin(checked);
                      if (!checked) safeRemove(localStorage, REMEMBER_LOGIN_KEY);
                    }}
                  /> <span>Lembrar de mim</span>
                </label>
                <a href="#recuperar">Esqueci minha senha</a>
              </div>
              {error && (
                <div className="error-message" role="alert">
                  {error}
                </div>
              )}
              <button className="submit-button" disabled={loading}>
                {loading ? (
                  "Entrando..."
                ) : (
                  <>
                    Entrar no portal <Icon name="arrow" />
                  </>
                )}
              </button>
              {accessType === "CONSUMIDOR" ? <div className="generator-trial-callout"><div><span>NOVO CONSUMIDOR</span><strong>Recebeu um convite?</strong><small>Crie sua conta com a chave enviada pelo gerador.</small></div><a className="login-create-account" href="/convite">Criar conta →</a></div> : null}
              {accessType === "GERADOR" ? <div className="generator-trial-callout"><div><span>NOVO GERADOR</span><strong>Recebeu um convite do administrador?</strong><small>Crie a conta usando a chave enviada por e-mail.</small></div><button type="button" onClick={()=>{setTrialStage("form");setError("");}}>Criar conta →</button></div> : null}
            </form>
          )}
        </div>
        <footer>
          © 2026 Andrade Energy <span>•</span> Energia inteligente, simples e
          transparente
        </footer>
      </section>
    </main>
  );
}

const PLAN_FEATURES = [
  "Gestão de usinas e UCs", "Importação de faturas por PDF", "Contratos e assinatura no aplicativo",
  "Faturamento, Pix e boleto", "Aplicativos Gerador e Consumidor", "Recebimento automático por e-mail",
  "Rateio de múltiplas usinas", "Relatórios e memória de cálculo", "Cobranças automáticas",
  "Gestão multiempresa", "Identidade personalizada", "Monitoramento consolidado", "Suporte e implantação prioritários",
];



const planLimit = (value: string) => value;

function PricingPage() {
  const [remotePlans,setRemotePlans]=useState<any[]|null>(null);
  const [annualInstallments,setAnnualInstallments]=useState(false);
  const [planError,setPlanError]=useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/comercial/planos-publicos`, { signal: controller.signal }).then(async response => {
      const data = await response.json();
      if (!response.ok || !Array.isArray(data)) throw new Error("Planos indisponíveis.");
      if (!controller.signal.aborted) setRemotePlans(data);
    }).catch(() => { if (!controller.signal.aborted) { setRemotePlans([]); setPlanError("Não foi possível consultar os planos atuais. Recarregue a página para tentar novamente."); } });
    return () => controller.abort();
  }, []);
  useEffect(()=>{const controller=new AbortController(); fetch(`${API_URL}/comercial/adesao/configuracao`,{signal:controller.signal}).then(async response=>{if(response.ok){const config=await response.json();setAnnualInstallments(config.parcelamentoAnual===true);}}).catch(()=>undefined);return()=>controller.abort();},[]);
  const currency=(value:number)=>Number(value).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  const plans=remotePlans?.map((plan,index)=>({id:plan.id,name:plan.nome,monthly:currency(plan.valor_mensal),annual:currency(plan.valor_anual),installment:annualInstallments?`Até 12x de ${currency(Number(plan.valor_anual)/12)}`:"Pagamento anual à vista",limit:`${plan.limite_usinas??"Ilimitadas"} usina(s) · até ${plan.limite_clientes??"ilimitados"} clientes`,featured:index===1,included:Array.isArray(plan.recursos)?plan.recursos.length:0,resources:plan.recursos??[]}))??[];
  return <main className="pricing-page"><header><span className="brand-logo-wrap"><AnimatedLogo /><img className="brand-lightbulb" src={bulbImage} alt="" /></span><a href="/">Entrar no portal</a></header><section className="pricing-hero"><small>PLANOS ANDRADE ENERGY</small><h1>Gestão completa para sua operação de energia</h1><p>Escolha o plano, confira os documentos vigentes e conclua o pagamento para receber seu convite de acesso.</p></section><section className="pricing-grid">{plans.map((plan:any)=><article className={plan.featured?"featured":""} key={plan.id}>{plan.featured?<em>DESTAQUE</em>:null}<h2>{plan.name}</h2><p>{planLimit(plan.limit)}</p><div><strong>{plan.monthly}</strong><small>/mês</small></div><span className="pricing-annual">Anual: <strong>{plan.annual}</strong></span><b>{plan.installment} no cartão</b><h3 className="pricing-features-title">Comparação completa</h3><ul>{PLAN_FEATURES.map((item,index)=>{const available=plan.resources?plan.resources.includes(item):index<plan.included;return <li className={available?"included":"excluded"} key={item}><i aria-hidden="true">{available?"✓":"×"}</i><span>{item}{available?<small>Incluído</small>:null}</span></li>})}</ul><a href={`/assinar?plano=${encodeURIComponent(plan.id)}`}>Contratar plano</a></article>)}</section>{remotePlans===null?<p role="status">Carregando os planos atuais...</p>:!plans.length?<p role="status">{planError || "Planos indisponíveis no momento."}</p>:null}<footer><p>Os valores exibidos são administrados pela Andrade Energy. Parcelas podem variar em centavos por arredondamento do Asaas.</p><a href="/">Voltar ao portal</a></footer></main>;
}

function LegalDocumentPage({ kind }: { kind: "politica" | "termos" }) {
  const [policy, setPolicy] = useState<{ titulo: string; versao: string; conteudo: string; publicado_em: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    void fetch(`${API_URL}/privacidade/${kind}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Documento indisponível no momento.");
        return response.json();
      })
      .then(setPolicy)
      .catch(() => setError("Não foi possível carregar o documento vigente. Tente novamente mais tarde."));
  }, [kind]);
  return <main className="privacy-policy-page"><article>
    <a href="/">← Voltar ao portal</a>
    <h1>{policy?.titulo ?? (kind === "politica" ? "Política de Privacidade" : "Termos de Uso")}</h1>
    {policy ? <><p>Versão {policy.versao} · publicada em {new Date(policy.publicado_em).toLocaleDateString("pt-BR")}</p><div className="privacy-policy-content">{policy.conteudo}</div></> : <p role="status">{error || "Carregando documento vigente..."}</p>}
  </article></main>;
}

export default function App() {
  const convite = new URLSearchParams(window.location.search).get("convite")?.trim() ?? "";
  if (window.location.pathname === "/assinar") return <PublicSubscriptionSignup apiUrl={API_URL} />;
  if (window.location.pathname === "/convite-gerador") return <GeneratorInviteSignup apiUrl={API_URL} convite={convite} />;
  if (window.location.pathname === "/convite") {
    return <ConsumerInviteSignup apiUrl={API_URL} convite={convite} />;
  }
  if (window.location.pathname === "/planos") return <PricingPage />;
  if (window.location.pathname === "/privacidade") return <LegalDocumentPage kind="politica" />;
  if (window.location.pathname === "/termos") return <LegalDocumentPage kind="termos" />;
  return <PortalApp />;
}
