import InvoiceMethods from "./InvoiceMethods";
import { commercialPages, CommercialOverview } from "./CommercialOverview";
import { PanelsTopLeft, SunMedium, ArrowRight, LogOut as ExitIcon } from "lucide-react";
import portalMark from "./assets/andrade-energy-logo-clara.png";
import {House as ProfileHouse} from "lucide-react"
import {PaletteHome, Period} from "./PaletteHome"
import { OverdueNotice } from "./OverdueNotice";
import PlantActivity from "./PlantActivity";
import { ClientWallet } from "./ClientWallet";
import { SearchPicker,ContractDeadlines,InvoiceEvents } from "./WorkspaceViews";
import { InvoiceDesk } from "./InvoiceDesk";
import {ToolIcon,PortalDialog,InvoiceBreakdown,ServerCheck} from "./PortalTools";
import { askConfirm, showAlert } from "./uiDialogs";
import MonthlyBars from "./MonthlyBars";

import minhaEnergiaImage from "./assets/minha-energia.jpg";
const MONTHS_SHORT = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
import { ScanLine, BellRing, ChartPie, ChartNoAxesCombined, ShieldCheck, Bot, FileClock, MessagesSquare, Unplug, Activity, ArrowLeftRight, Bell, Building2, Calculator, CircleDollarSign, FilePlus2, FileText, FileUp, Gem, LifeBuoy, LogOut, Mail, Moon, PanelLeft, PanelLeftClose, PencilLine, ReceiptText, Settings, Smartphone, Sun, TrendingUp, UserCog, UserRound, Users, UsersRound, Zap, type LucideIcon } from "lucide-react";
// Atalhos usavam letras e símbolos soltos ("C", "$", "PDF", "EQ"); agora usam o mesmo traço dos ícones do menu.
const QUICK_ICONS: Record<string, LucideIcon> = { "$": CircleDollarSign, "%": Calculator, APP: Smartphone, C: Users, E: Building2, EQ: UsersRound, G: UserCog, P: UserRound, PDF: FileUp, "↗": TrendingUp, "↥": FilePlus2, "⇄": ArrowLeftRight, "≡": FileText, "⌁": Activity, "▤": ReceiptText, "◇": Gem, "☀": Sun, "⚡": Zap, "✉": Mail, "✎": PencilLine };
function QuickIcon({ icon }: { icon: string }) {
  const Icon = QUICK_ICONS[icon];
  return Icon ? <Icon size={20} strokeWidth={1.8} /> : <>{icon}</>;
}
import UnitSummary from "./UnitSummary";
import ConsumerInsights from "./ConsumerInsights";
import OutageRequest from "./OutageRequest";
import {category as noticeCategory,direct,originalOnly,eligibleOutage} from "./consumerPolicy";
import "./consumer-portal.css";
import FinanceReport from "./FinanceReport";
import {portfolio,brMonth} from "./portfolio";
import GeneratorOverview from "./GeneratorOverview";
import { documentMask, formatPortalMask, phoneMask } from "./portalMasks";
import plantPickerCover from "./assets/usina-selecao.png";
import EconomyCalculatorWeb from "./EconomyCalculatorWeb";
import RateioUcWeb from "./RateioUcWeb";
import ConsumerReadingsWeb, { useConsumerReading } from "./ConsumerReadingsWeb";
import { ConsumerMeterReading, GeneratorMeterReading, GeneratorUnitLocation } from "./MeterReadingWeb";
import { completedRecord, summaryBars } from "./sectionSummary";
import UnitNickname from "./UnitNickname";
import { TransactionHistoryWeb, RecoverAuthenticatorWeb, ServiceQuotasWeb } from "./FinancialUpdatesWeb";
import PasswordVisibilityIcon from "./PasswordVisibilityIcon";
import PlantWeatherWeb from "./PlantWeatherWeb";
import ConsumerInvoiceUpload from "./ConsumerInvoiceUpload";
import WebDialog from "./WebDialog";
import OperationPanel, { OperationDetails } from "./OperationWeb";
import { rateioDestination } from './rateioNavigation';
import './App.css';
import { invoiceGroup, invoicePeriod, type InvoiceGroup } from "./invoiceStatus";
import { hojeBrasilia } from "./readingWindow";
import { transferAttempt, type TransferAttempt } from "./transferAttempt";
import { apiFetch as fetch } from "./apiClient";
import { hasVerifiedSignature, validWalletResponse, sessionAccessType, safeRead, safeRemove, safeWrite } from "./flowSafety";
import { CSSProperties, FormEvent, MouseEvent, ReactNode, useCallback, useEffect, useRef, useState } from "react";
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
import PortalSearch from "./PortalSearch";
import { findSolarSelection, type SolarFlow } from "./assistantFlows";
import { consumerEnergySummary } from "./consumerEnergySummary";
import { mergeNotificationIds, readNotificationIds } from "./notificationPreferences";
import "./mobile.css";
import "./sidebar-motion.css";
import "./workflow.css";
import { statusText, StatusOverview, InvoiceDates } from "./Workflow";
import "./management.css";
import "./customer-home-summary.css";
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
const DEFAULT_COMPANY: PortalCompany = { nome: "Andrade Energy", email_suporte: "contato@andradese.com.br", cor_primaria: "#008758", cor_secundaria: "#D1FF83", identidade_personalizada: true };
// Andrade's own identity moved to the green and lime of the apps (Gerador 66 / Consumidor 26).
// Partner companies keep the colors they chose; only the old Andrade pair is translated.
const LEGACY_BRAND: Record<string, string> = { "#087A46": "#008758", "#F7D75C": "#D1FF83" };
function brandColor(value: string | null | undefined, fallback: string) {
  const color = String(value || fallback).trim();
  return LEGACY_BRAND[color.toUpperCase()] ?? color;
}

function SidebarIcon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></>,
    users: <><circle cx="8" cy="8" r="3" /><path d="M2 20v-2a6 6 0 0 1 12 0v2zM17 5a3 3 0 0 1 0 6M16 15a5 5 0 0 1 6 5" /></>,
    team: <><circle cx="7" cy="8" r="2.5" /><circle cx="17" cy="8" r="2.5" /><path d="M1.5 20v-2a5.5 5.5 0 0 1 11 0v2zm10 0v-2a5.5 5.5 0 0 1 11 0v2z" /></>,
    bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7z" />,
    tools: <><path d="m4 20 9-9M15 3a5 5 0 0 0-4 7l3 3a5 5 0 0 0 7-4l-3 2-3-3zM3 16l5 5" /></>,
    receipt: <><path d="M5 2h14v20l-3-2-4 2-4-2-3 2zM8 7h8M8 11h8M8 15h5" /></>,
    file: <><path d="M5 2h9l5 5v15H5zM14 2v5h5M8 12h8M8 16h8" /></>,
    contract: <><path d="M5 2h9l5 5v15H5zM14 2v5h5M8 11h8M8 15h8M8 19h5" /></>,
    wallet: <><rect x="2" y="6" width="20" height="15" rx="2" /><path d="M2 9V5a2 2 0 0 1 2-2h15M17 13h5v5h-5a2.5 2.5 0 0 1 0-5z" /></>,
    card: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M2 10h20M6 16h5" /></>,
    apps: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M10 2h4l.7 2.6 2.1.9 2.3-1.3 2.8 2.8-1.3 2.3.9 2.1L24 12l-2.5.7-.9 2.1 1.3 2.3-2.8 2.8-2.3-1.3-2.1.9L14 22h-4l-.7-2.5-2.1-.9-2.3 1.3-2.8-2.8 1.3-2.3-.9-2.1L0 12l2.5-.7.9-2.1-1.3-2.3 2.8-2.8 2.3 1.3 2.1-.9z" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></>,
    building: <><path d="M3 22V4l9-2v20M12 9h9v13M1 22h22M6 7h3M6 11h3M6 15h3M15 12h3M15 16h3" /></>,
    briefcase: <><rect x="2" y="7" width="20" height="15" rx="2" /><path d="M8 7V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3M2 13h20M10 12v3h4v-3" /></>,
    tag: <><path d="M2 4h10l10 8-10 10L2 12z" /><circle cx="7" cy="8" r="1" /></>,
    sparkles: <><path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" /></>,
    switch: <><path d="M3 7h18m-4-4 4 4-4 4M21 17H3m4-4-4 4 4 4" /></>,
    play: <><circle cx="12" cy="12" r="10" /><path d="m10 8 6 4-6 4z" /></>,
    person: <><circle cx="12" cy="7" r="4" /><path d="M4 22v-2a8 8 0 0 1 16 0v2z" /></>,
    chart: <><path d="M3 3v18h18M6 17l5-5 3 2 6-7" /></>,
  };
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">{paths[name]}</svg>;
}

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

function PortalQuickAccess({ items, storageKey, economyToken }: { items: PortalQuickAction[]; storageKey: string; economyToken?: string }) {
  const key = `andrade.portal.quick-access.${storageKey}.v1`;
  const quickTrack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = quickTrack.current;
    if (!track) return;
    function onWheel(event: WheelEvent) {
      if (event.ctrlKey || !event.cancelable || event.defaultPrevented) return;
      const delta = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      const row = quickTrack.current;
      if (!row) return;
      const firstButton = row.querySelector("button");
      const lastButton = row.querySelector("button:last-child");
      if (!firstButton || !lastButton) return;
      const first = firstButton.getBoundingClientRect();
      const last = lastButton.getBoundingClientRect();
      if (event.clientY < first.top || event.clientY >= first.bottom ||
          event.clientX < first.left || event.clientX >= last.right) return;
      const remaining = row.scrollWidth - row.clientWidth - row.scrollLeft;
      if (delta > 0 ? remaining < 1 : row.scrollLeft < 1) return;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? row.clientWidth : 1;
      event.preventDefault();
      row.scrollLeft += delta * scale;
    }
    let drag: { id: number; x: number; scroll: number } | null = null;
    let moved = false;
    function startDrag(event: PointerEvent) {
      moved = false;
      if (event.pointerType !== "mouse" || event.button !== 0 || !track || track.scrollWidth <= track.clientWidth) return;
      drag = { id: event.pointerId, x: event.clientX, scroll: track.scrollLeft };
    }
    function moveDrag(event: PointerEvent) {
      if (!drag || !track || drag.id !== event.pointerId) return;
      const distance = event.clientX - drag.x;
      if (!moved && Math.abs(distance) < 6) return;
      if (!moved) {
        moved = true;
        track.setPointerCapture(event.pointerId);
      }
      track.scrollLeft = drag.scroll - distance;
    }
    function endDrag() { drag = null; }
    function stopDraggedClick(event: Event) {
      if (!moved) return;
      moved = false;
      event.preventDefault();
      event.stopPropagation();
    }
    track.addEventListener("pointerdown", startDrag);
    track.addEventListener("pointermove", moveDrag);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    track.addEventListener("click", stopDraggedClick, true);
    track.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      track.removeEventListener("wheel", onWheel);
      track.removeEventListener("pointerdown", startDrag);
      track.removeEventListener("pointermove", moveDrag);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      track.removeEventListener("click", stopDraggedClick, true);
    };
  }, []);
  function scrollActions(direction: number) {
    const track = quickTrack.current;
    if (!track) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({ left: direction * Math.max(150, track.clientWidth * .75), behavior: reduceMotion ? "instant" : "smooth" });
  }
  const [lastUsed, setLastUsed] = useState(() => safeRead(localStorage, key) ?? "");
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const actions: PortalQuickAction[] = economyToken ? [...items, { label: "Calculadora de economia", detail: "Compare Cemig e Andrade", icon: "%", onClick: () => setCalculatorOpen(true) }] : items;
  const ordered = lastUsed
    ? [...actions].sort((a, b) => Number(b.label === "Rateio mensal") - Number(a.label === "Rateio mensal") || Number(b.label === lastUsed) - Number(a.label === lastUsed))
    : actions;
  // Até 4 atalhos: botões fixos na largura toda, sem carrossel nem setas, igual aos apps (pedido de 18/12).
  const fixed = ordered.length <= 4;
  return <><section className={fixed ? "portal-quick-access quick-access-fixed" : "portal-quick-access"} aria-label="Acesso rápido">
    <header><strong>Acesso rápido</strong>{fixed ? null : <div className="quick-access-controls"><button type="button" aria-label="Atalhos anteriores" onClick={() => scrollActions(-1)}>‹</button><button type="button" aria-label="Próximos atalhos" onClick={() => scrollActions(1)}>›</button></div>}</header>
    <div ref={quickTrack} className="quick-access-track" tabIndex={0} aria-label="Lista de atalhos">{ordered.map((item) => <button key={item.label} onClick={() => { safeWrite(localStorage, key, item.label); setLastUsed(item.label); item.onClick(); }}>
      {item.badge ? <em>NOVO</em> : null}<i className="quick-symbol" aria-hidden="true"><QuickIcon icon={String(item.icon)} /></i><span><strong>{item.label}</strong><small>{item.detail}</small></span>
    </button>)}</div>
  </section>{calculatorOpen && economyToken ? <EconomyCalculatorWeb token={economyToken} onClose={() => setCalculatorOpen(false)} /> : null}</>;
}

// Tema da tela de entrada: segue o sistema até a pessoa escolher, e vale só enquanto ela está aberta.
function LoginTheme() {
  const [dark, setDark] = useState(() => { const saved = safeRead(localStorage, "ae.dark.entrada"); return saved ? saved === "1" : window.matchMedia?.("(prefers-color-scheme: dark)").matches === true; });
  useEffect(() => { document.documentElement.dataset.entradaEscura = String(dark); return () => { delete document.documentElement.dataset.entradaEscura; }; }, [dark]);
  return <button type="button" className="login-theme" onClick={() => { safeWrite(localStorage, "ae.dark.entrada", dark ? "0" : "1"); setDark(!dark); }} aria-pressed={dark}>
    {dark ? <Sun size={16}/> : <Moon size={16}/>}{dark ? "Modo claro" : "Modo escuro"}
  </button>;
}

function EntryTheme({dark, toggle}: {dark: boolean; toggle: () => void}) {
  return <button type="button" className="entry-theme" onClick={toggle} aria-label="Modo escuro" aria-pressed={dark}>
    {dark ? <Sun size={18}/> : <Moon size={18}/>}{dark ? "Modo claro" : "Modo escuro"}
  </button>;
}

function AdminWorkspaceChoice({ name, userId, onChoose, onLogout }: { name?: string; userId: string; onChoose: (workspace: AdminWorkspace) => void; onLogout: () => void }) {
  const key = "ae.dark." + userId;
  const [dark, setDark] = useState(() => safeRead(localStorage,key) === "1");
  return <main className="admin-workspace-page entry-page workspace-choice" data-dark={dark}>
    <EntryTheme dark={dark} toggle={() => {safeWrite(localStorage,key,dark ? "0" : "1"); setDark(!dark)}}/>
    <header className="entry-intro">
      <img src={portalMark} alt="Andrade Energy"/>
      <h1>Olá, {name?.trim().split(/\s+/)[0] || "Administrador"}</h1>
      <p>Qual ambiente você quer acessar?</p>
    </header>
    <section className="entry-options" aria-label="Ambientes">
      <button onClick={() => onChoose("COMERCIAL")}><PanelsTopLeft/><strong>Gestão Comercial</strong><small>Planos, assinaturas, mensalidades e equipe comercial.</small><span>Acessar comercial <ArrowRight/></span></button>
      <button onClick={() => onChoose("USINAS")}><SunMedium/><strong>Gestão de Usinas</strong><small>Geração, clientes, unidades consumidoras, faturas e operação.</small><span>Acessar usinas <ArrowRight/></span></button>
    </section>
    <button className="entry-exit" onClick={onLogout}><ExitIcon size={17}/> Sair da conta</button>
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
  return formatPortalMask(field, text);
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
  onOpenInvoice,
  companyName,
  onConfigureAutomaticBilling,
  onRequestUnit,
  token, unitNumber, onSwitchUnit, unit, reading,
}: {
  data: WebRecord | null;
  onNavigate: (section: string) => void;
  onOpenInvoice: (invoice: WebRecord) => void;
  companyName: string;
  onConfigureAutomaticBilling?: () => void;
  onRequestUnit?: () => void;
  token: string; unitNumber: string; onSwitchUnit: () => void;unit:WebRecord;reading:ReturnType<typeof useConsumerReading>;
}) {
  const { consumed, compensated, percentage } = consumerEnergySummary(data);
  const invoice = data?.ultimaFatura as WebRecord | undefined;
  const reference = invoice?.competencia ? formatPortalValue("competencia", invoice.competencia) : null;
  const money = (value: unknown) => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const energy = (value: number) => `${value.toLocaleString("pt-BR")} kWh`;
  const [comparison, setComparison] = useState<{ unit: string; rows: WebRecord[]; status: "ready" | "error" } | null>(null);
  useEffect(() => {
    if (!token || !unitNumber) return;
    const controller = new AbortController();
    fetch(`${API_URL}/faturas?uc=${encodeURIComponent(unitNumber)}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Consulta de faturas indisponível");
        const payload = await response.json();
        const rows = Array.isArray(payload) ? payload : payload.data ?? payload.items ?? [];
        if (!controller.signal.aborted) setComparison({ unit: unitNumber, rows: Array.isArray(rows) ? rows : [], status: "ready" });
      })
      .catch(() => { if (!controller.signal.aborted) setComparison({ unit: unitNumber, rows: [], status: "error" }); });
    return () => controller.abort();
  }, [token, unitNumber]);
  const activeComparison = comparison?.unit === unitNumber ? comparison : null;
  const pendingInvoices = (activeComparison?.rows ?? []).filter(row => {
    if(/^(ANEXADA|CADASTRO|EXCLUIDA)$/i.test(String(row.status))||invoicePeriod(row.referencia)>hojeBrasilia().slice(0,7))return false;
    const group = invoiceGroup(row);
    return group === "Pendentes" || group === "Vencidas";
  });
  const overdueBills = pendingInvoices.filter(row => invoiceGroup(row) === "Vencidas");
  const upcomingBills = pendingInvoices.filter(row => invoiceGroup(row) === "Pendentes");
  const currentPeriod = hojeBrasilia().slice(0, 7);
  const currentInvoice = pendingInvoices.find(row => row.id && invoicePeriod(row.referencia) === currentPeriod);
  const hasCurrentSummary = invoicePeriod(invoice?.competencia) === currentPeriod;
  const pendingValues = pendingInvoices.map(row => row.valor_total_unificado ?? row.valor_total);
  const pendingTotal = pendingValues.every(value => value != null && value !== "" && Number.isFinite(Number(value)))
    ? pendingValues.reduce<number>((total, value) => total + Number(value), 0)
    : null;
  const hasCompensation = Boolean(reference && consumed > 0);
  return (
    <>
      <OverdueNotice bills={overdueBills} open={() => overdueBills.length === 1 ? onOpenInvoice(overdueBills[0]) : onNavigate("Faturas")} />
      <PaletteHome client month={currentPeriod} amount={data?.economiaAcumulada} received={hasCurrentSummary?data?.economiaMes:null}
        energy={hasCurrentSummary?data?.consumo:null} secondary={data?.saldoAtual??data?.creditos}
        invoices={activeComparison?.rows} error={activeComparison?.status==="error"}
        history={Array.isArray(data?.historico)?data.historico:[]} details={()=>onNavigate("Economia")} openBills={()=>onNavigate("Faturas")}
        period={<Period><span>{new Date(currentPeriod+"-01T12:00:00Z").toLocaleDateString("pt-BR",{month:"long",year:"numeric"}).replace(/^./,s=>s.toUpperCase())}</span></Period>}
        weather={<PlantWeatherWeb consumer apiUrl={API_URL} token={token} userId={String(unit.id??"")} name={String(unit.apelido||"Minha unidade")} plantId={String(unit.id??"")}/>} />
      <PortalQuickAccess storageKey="consumidor-home" items={[
        { icon: "⇄", label: "Trocar unidade", detail: "Escolher outra UC", onClick: onSwitchUnit },
        { icon: "▤", label: `Faturas ${companyName}`, detail: "Cobranças e pagamentos", onClick: () => onNavigate("Faturas") },
        { icon: "⌁", label: `Fatura ${String(data?.distribuidora ?? "da concessionária")}`, detail: "Consultar contas da concessionária", onClick: () => onNavigate("Contas de luz") },
        { icon: "↥", label: "Solicitar cadastro de nova UC", detail: "Enviar a fatura para análise", onClick: onRequestUnit ?? (() => onNavigate("Perfil")) },
        ...(onConfigureAutomaticBilling ? [{ icon: "✉", label: "Envio automático de faturas", detail: "Conta da UC selecionada", onClick: onConfigureAutomaticBilling }] : []),
        { icon: "↗", label: "Economia", detail: "Histórico e evolução", onClick: () => onNavigate("Economia") },
        { icon: "≡", label: "Contrato", detail: "Dados da unidade", onClick: () => onNavigate("Contratos") },
      ]} />
      <section className="energy-home eh-customer" aria-labelledby="customer-home-title">
        <div className="eh-head">
          <div><h2 id="customer-home-title">{String(unit.apelido||"Minha energia")}</h2>
            <small>UC {unitNumber}{data?.distribuidora ? " · "+String(data.distribuidora):""}</small></div>
          <button type="button" onClick={onSwitchUnit}>Trocar unidade</button>
        </div>
        <div className="eh-grid ph-customer-bill">
          <article className="eh-hero" hidden>
            <span>Economia do mês · {formatPortalValue("competencia",currentPeriod)}</span>
            <strong>{hasCurrentSummary ? money(data?.economiaMes) : "—"}</strong>
            <span>Economia acumulada</span>
            <div className="eh-line"><b>{money(data?.economiaAcumulada)}</b><button onClick={()=>onNavigate("Economia")}>Ver histórico ↗</button></div>
          </article>
          <article className="eh-card eh-bill">
            {currentInvoice ? <>
              <div className="eh-line"><span>{direct(currentInvoice)?"Conta Cemig":"Fatura do mês"}</span>
              <em className={invoiceGroup(currentInvoice)==="Vencidas"?"late":""}>{invoiceGroup(currentInvoice)==="Vencidas"?"Vencida":"Em aberto"}</em></div>
              <strong>{money(currentInvoice.valor_total_unificado ?? currentInvoice.valor_total)}</strong>
              <small>{currentInvoice.vencimento?"Vencimento em "+formatPortalValue("vencimento",currentInvoice.vencimento):"Sem vencimento informado"}</small>
              {direct(currentInvoice)&&<small>Você não recebeu energia da Andrade Energy. Pague apenas a Cemig.</small>}
              <button onClick={()=>onOpenInvoice(currentInvoice)}>Ver detalhes da fatura</button>
            </> : <>
              <span>Minhas faturas</span>
              <b role="status">{activeComparison?.status==="ready" ? pendingInvoices.length ? "Há faturas em aberto" : "Nenhuma fatura em aberto" : activeComparison?.status==="error"?"Consulta indisponível":"Consultando faturas…"}</b>
              <button onClick={()=>onNavigate("Faturas")}>Consultar faturas</button>
            </>}
          </article>
        </div>
        {/* Mesmo cartão "Minha energia" do app Consumidor: usina ligada à casa. */}
        <article className="eh-card ae-my-energy">
          <div className="ae-my-energy-head"><b>Minha energia</b><small>{reference||"Sem referência"}</small></div>
          <img src={minhaEnergiaImage} alt="Usina solar ligada à sua casa" width={1000} height={333} loading="lazy" />
          <p className="ae-my-energy-pill">{hasCompensation ? percentage+"% do consumo compensado" : "Aguardando dados de consumo"}</p>
          <div className="ae-my-energy-grid">
            <div><small>Consumo</small><b>{hasCompensation ? energy(consumed) : "—"}</b></div>
            <div><small>Energia compensada</small><b>{hasCompensation ? energy(compensated) : "—"}</b></div>
          </div>
        </article>
        {activeComparison?.status==="ready" && pendingInvoices.length>0 && <div className="eh-line eh-total"><span>{pendingInvoices.length} {pendingInvoices.length===1?"fatura em aberto":"faturas em aberto"}{pendingTotal!=null?" · "+money(pendingTotal):""}</span><button onClick={()=>onNavigate("Faturas")}>Ver todas</button></div>}
      </section>
      <section className="cx-panel"><div className="cx-line"><h2>Próximas ações</h2><button onClick={()=>onNavigate("Minha unidade")}>Minha unidade</button></div>
      {upcomingBills.length>0&&<div className="cx-list">{upcomingBills.map(r=><button key={String(r.id??r.referencia)} onClick={()=>onOpenInvoice(r)}>{direct(r)?"Cemig":"Fatura"} · {String(r.referencia??"")} · Em aberto · {r.vencimento?formatPortalValue("vencimento",r.vencimento):"Sem vencimento informado"} · {money(r.valor_total_unificado??r.valor_total)} →</button>)}</div>}
      {activeComparison?.status==="ready"&&!pendingInvoices.length&&<p>Nenhuma fatura em aberto nesta unidade.</p>}
      {activeComparison?.status==="error"&&<p role="alert">Não foi possível conferir os pagamentos. Consulte Faturas.</p>}
      <ConsumerReadingsWeb key={reading.id} reading={reading} onInform={()=>onNavigate("Minha unidade")}/></section>
      <OutageRequest unit={unit} token={token} api={API_URL}/>
      {activeComparison?.status==="ready"&&<ConsumerInsights rows={activeComparison.rows} unit={unitNumber}/>}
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
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
  async function remove(company: any) {
    if (deletingId || company.empresa_proprietaria) return;
    const name = window.prompt(`Excluir ${company.nome}? A empresa ficará sem acesso e o histórico será preservado.\n\nDigite o nome da empresa para confirmar:`);
    if (name === null) return;
    if (name.trim() !== String(company.nome).trim()) { setMessage("O nome informado não confere. A empresa não foi excluída."); return; }
    setDeletingId(company.id); setMessage("");
    try {
      const response = await fetch(`${API_URL}/empresas/${encodeURIComponent(company.id)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ confirmacaoNome: name.trim() }) });
      if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.message ?? "Não foi possível excluir a empresa."); }
      setCompanies(current => current.filter(item => item.id !== company.id));
      if (editingId === company.id) reset();
      setMessage("Empresa excluída. O acesso foi desativado e o histórico preservado.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha de conexão. Tente novamente."); }
    finally { setDeletingId(null); }
  }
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
  return <div className="commercial-stack"><section className="commercial-home-hero"><div><small>ECOSSISTEMA ANDRADE ENERGY</small><h2>Empresas parceiras</h2><p>Cada ambiente possui usuários e operação isolados. Andrade Energy permanece como identidade padrão.</p></div><b>{companies.length}</b></section><div className="commercial-columns"><section className="section-workspace"><span className="section-label">{editingId ? "EDITAR EMPRESA" : "NOVA EMPRESA"}</span><h2>{editingId ? "Identidade e atendimento" : "Cadastrar parceira"}</h2><form className="commercial-form" onSubmit={save}><label>Nome<input required value={form.nome} onChange={(event)=>setForm({...form,nome:event.target.value})}/></label><div className="commercial-form-row"><label>Identificador (slug)<input value={form.slug} onChange={(event)=>setForm({...form,slug:event.target.value})}/></label><label>Razão social<input value={form.razaoSocial} onChange={(event)=>setForm({...form,razaoSocial:event.target.value})}/></label></div><label>CPF/CNPJ<input value={form.documento} onChange={(event)=>setForm({...form,documento:event.target.value})}/></label><div className="commercial-form-row"><label>E-mail de suporte<input type="email" value={form.emailSuporte} onChange={(event)=>setForm({...form,emailSuporte:event.target.value})}/></label><label>Telefone de suporte<input value={form.telefoneSuporte} onChange={(event)=>setForm({...form,telefoneSuporte:event.target.value})}/></label></div><label>Domínio<input placeholder="empresa.com.br" value={form.dominio} onChange={(event)=>setForm({...form,dominio:event.target.value})}/></label><label>URL da logo<input placeholder="https://..." value={form.logoUrl} onChange={(event)=>setForm({...form,logoUrl:event.target.value})}/></label><div className="commercial-form-row"><label>Cor principal<input type="color" value={form.corPrimaria} onChange={(event)=>setForm({...form,corPrimaria:event.target.value})}/></label><label>Cor de destaque<input type="color" value={form.corSecundaria} onChange={(event)=>setForm({...form,corSecundaria:event.target.value})}/></label></div><label className="checkbox-field"><input checked={form.identidadePersonalizada} type="checkbox" onChange={(event)=>setForm({...form,identidadePersonalizada:event.target.checked})}/> Usar logo e cores próprios</label><div className="company-form-actions"><button className="primary-action">{editingId ? "Salvar alterações" : "Cadastrar empresa"}</button>{editingId?<button className="secondary-action" type="button" onClick={reset}>Cancelar</button>:null}</div></form>{message?<div className="invite-message">{message}</div>:null}</section><section className="section-workspace"><span className="section-label">AMBIENTES ISOLADOS</span><h2>{companies.length} empresa(s)</h2><p className="company-list-hint">Selecione uma empresa para editar sua identidade visual e dados de atendimento.</p><div className="document-grid company-grid">{companies.map((company)=><article key={company.id}><button className={editingId===company.id?"company-card selected":"company-card"} onClick={()=>edit(company)}><b style={{background:company.cor_primaria,color:company.cor_secundaria}}>{String(company.nome).slice(0,2).toUpperCase()}</b><div><strong>{company.nome}</strong><small>{company.empresa_proprietaria?"Empresa proprietária · padrão":company.identidade_personalizada?"Identidade personalizada":"Identidade Andrade Energy"} · {company.ativo?"Ativa":"Inativa"}</small><em>{company.dominio || company.email_suporte || company.slug}</em></div><span>Editar →</span></button>{!company.empresa_proprietaria?<button type="button" className="table-action danger" disabled={Boolean(deletingId)} onClick={()=>void remove(company)} aria-label={`Excluir empresa ${company.nome}`} style={{marginTop:12,minHeight:44}}>{deletingId===company.id?"Excluindo…":"Excluir empresa"}</button>:null}</article>)}</div></section></div></div>;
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

function CommercialManagementPanel({ token, quickAccess, page, go }: { page:string; go:(page:string)=>void; token: string; quickAccess?: ReactNode }) {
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
    if (!await askConfirm(restoring ? "Restaurar esta assinatura na lista principal?" : "Arquivar esta assinatura cancelada? O histórico financeiro será preservado.")) return;
    try {
      await request(`/comercial/assinaturas/${subscription.id}/arquivo`, { method: "PATCH", body: JSON.stringify({ arquivada: !restoring }) });
      setMessage(restoring ? "Assinatura restaurada." : "Assinatura arquivada sem apagar o histórico.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível arquivar a assinatura."); }
  };
  const removeGenerator = async (generator: any) => {
    if (!await askConfirm(`Remover o acesso de ${generator.nome ?? "este gerador"}? A assinatura será cancelada e o histórico financeiro será preservado.`)) return;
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
    if (!await askConfirm(`Transferir ${value.toLocaleString("pt-BR", {style:"currency", currency:"BRL"})} para ${wallet?.pixChaveMascarada ?? "a chave cadastrada"}?`)) return;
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

  useEffect(() => {
    setMessage("");
    if (page !== "Transferências") setWalletForm(current => ({...current,senhaAtual:"",codigoAutenticador:"",valor:""}));
  }, [page]);
  if (loading && !data) return <div className="data-state">Carregando gestão comercial…</div>;
  if (!data) return <div role="alert">{message}<button onClick={()=>void load()}>Tentar novamente</button></div>;
  const money = (value: unknown) => Number(value ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dateValue = (value: unknown) => new Date(`${String(value ?? "").slice(0, 10)}T12:00:00`).getTime();
  const elapsedDays = (value: unknown) => Math.max(0, Math.floor((dateValue(new Date().toISOString()) - dateValue(value)) / 86_400_000));
  const monitored = (data?.assinaturas ?? []).filter((item: any) => ["TESTE", "ATIVA", "INADIMPLENTE", "SUSPENSA"].includes(String(item.status))).filter((item: any) => `${item.gerador?.nome ?? ""} ${item.gerador?.email ?? ""} ${item.plano?.nome ?? ""}`.toLowerCase().includes(monitorSearch.trim().toLowerCase()));
  const selectedGenerator = (data?.geradores ?? []).find((item: any) => String(item.id) === selectedGeneratorId);
  const selectedSubscription = (data?.assinaturas ?? []).find((item: any) => String(item.gerador_id) === selectedGeneratorId);
  return <div className="commercial-stack">
    {message && <div className="invite-message" role="status">{message}</div>}
    {page === "Gestão comercial" && <><CommercialOverview data={data} go={go}/>{quickAccess}</>}
    {page === "Pagamentos" && <>
    <section className="section-workspace" id="comercial-pagamentos"><div className="data-toolbar"><div><small>PAGAMENTOS E FATURAMENTO</small><strong>{data?.cobrancas?.length ?? 0} cobrança(s)</strong></div><span>{money(data?.financeiro?.vencidoNoMes)} vencido no mês</span></div><div className="data-table-wrap"><table className="data-table"><thead><tr><th>Gerador</th><th>Plano</th><th>Competência</th><th>Valor</th><th>Vencimento</th><th>Status</th><th></th></tr></thead><tbody>{(data?.cobrancas ?? []).map((item:any)=><tr key={item.id}><td>{item.assinatura?.gerador?.nome ?? "Gerador"}</td><td>{item.assinatura?.plano?.nome ?? "Licença"}</td><td>{item.competencia}</td><td>{money(item.valor)}</td><td>{item.vencimento ? new Date(`${item.vencimento}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td><td><span className={`table-status status-${String(item.status).toLowerCase()}`}>{item.status}</span></td><td>{item.bank_slip_url || item.invoice_url ? <a className="table-action" href={item.bank_slip_url ?? item.invoice_url} rel="noreferrer" target="_blank">Abrir</a> : "—"}</td></tr>)}</tbody></table></div>{!data?.cobrancas?.length?<div className="data-state">Nenhuma cobrança gerada até o momento.</div>:null}<p className="commercial-payment-note">A conciliação é automática pelo Asaas. Cartão e Pix recorrentes são opcionais; boleto, Pix e cobrança avulsa continuam disponíveis.</p></section>
    </>}
    {page === "Monitoramento" && <>
    <section className="section-workspace commercial-monitor" id="comercial-monitoramento"><div className="data-toolbar"><div><small>MONITORAMENTO DE CLIENTES</small><strong>{monitored.length} cliente(s) ativo(s)</strong></div><input aria-label="Buscar cliente ativo" onChange={(event)=>setMonitorSearch(event.target.value)} placeholder="Buscar nome, e-mail ou plano" value={monitorSearch}/></div><div className="commercial-client-grid">{monitored.map((item:any)=>{const elapsed=elapsedDays(item.inicio_em);const trialTotal=item.fim_teste_em?Math.max(1,Math.floor((dateValue(item.fim_teste_em)-dateValue(item.inicio_em))/86_400_000)):45;const trialUsed=Math.min(trialTotal,elapsed);const remaining=Math.max(0,trialTotal-trialUsed);return <article className="commercial-client-card" key={item.id}><div className="commercial-client-heading"><span>{String(item.gerador?.nome??"G").charAt(0).toUpperCase()}</span><div><strong>{item.gerador?.nome??"Gerador"}</strong><small>{item.gerador?.email??"E-mail não informado"}</small></div><em className={`table-status status-${String(item.status).toLowerCase()}`}>{item.status}</em></div><div className="commercial-days"><b>{elapsed}<small>dias decorridos</small></b><span><strong>{item.plano?.nome??"Plano"}</strong><small>{String(item.ciclo??"").toLowerCase()} · início {new Date(`${item.inicio_em}T12:00:00`).toLocaleDateString("pt-BR")}</small></span></div>{item.status==="TESTE"?<><div className="commercial-trial-track"><i style={{width:`${Math.min(100,trialUsed/trialTotal*100)}%`}}/></div><div className="commercial-trial-legend"><span>{trialUsed} de {trialTotal} dias usados</span><strong>{remaining} dias restantes</strong></div></>:null}<footer><span><small>PRÓXIMO VENCIMENTO</small><strong>{item.proximo_vencimento?new Date(`${item.proximo_vencimento}T12:00:00`).toLocaleDateString("pt-BR"):"Não definido"}</strong></span><button onClick={()=>go("Assinaturas")}>Gerenciar →</button></footer></article>})}</div>{!monitored.length?<div className="data-state">Nenhum cliente ativo encontrado.</div>:null}</section>
    <section className="section-workspace commercial-generators-list">
      <div className="data-toolbar"><div><small>CONTAS GERADORAS</small><strong>{(data?.geradores ?? []).filter((item:any)=>item.perfil === "GESTOR").length} gerador(es)</strong></div></div>
      <div className="commercial-generator-grid">{(data?.geradores ?? []).filter((item:any)=>item.perfil === "GESTOR").map((item:any)=><button key={item.id} onClick={()=>setSelectedGeneratorId(String(item.id))}><b>{String(item.nome??"G").charAt(0).toUpperCase()}</b><span><strong>{item.nome??"Gerador"}</strong><small>{item.email??"E-mail não informado"}</small><em>{item.total_usinas??0} usina(s) · {item.total_ucs_ativas??0} UC(s) ativa(s)</em></span><i>Ver detalhes →</i></button>)}</div>
      {selectedGenerator ? <article className="commercial-generator-detail"><button aria-label="Fechar detalhes" onClick={()=>setSelectedGeneratorId(null)}>×</button><div><small>GERADOR SELECIONADO</small><h3>{selectedGenerator.nome}</h3><p>{selectedGenerator.email} · {selectedGenerator.telefone || "Telefone não informado"}</p></div><dl><div><dt>Status</dt><dd>{selectedGenerator.ativo ? "Ativo" : "Inativo"}</dd></div><div><dt>Plano</dt><dd>{selectedSubscription?.plano?.nome ?? "Sem assinatura"}</dd></div><div><dt>Assinatura</dt><dd>{selectedSubscription?.status ?? "Não contratada"}</dd></div><div><dt>Vencimento</dt><dd>{selectedSubscription?.proximo_vencimento ? new Date(`${selectedSubscription.proximo_vencimento}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</dd></div><div><dt>Usinas</dt><dd>{selectedGenerator.total_usinas ?? 0}</dd></div><div><dt>UCs ativas</dt><dd>{selectedGenerator.total_ucs_ativas ?? 0}</dd></div></dl><footer className="generator-remove-actions"><button className="table-action danger" onClick={()=>void removeGenerator(selectedGenerator)}>Remover gerador</button><small>Cancela o acesso e preserva o histórico comercial.</small></footer></article> : null}
    </section>
    </>}
    {page === "Transferências" && <>
      {!wallet && <p role="status">Saldo e transferências indisponíveis. <button onClick={()=>void load()}>Atualizar</button></p>}
    {wallet?<section className="section-workspace commercial-transfer"><div className="data-toolbar"><div><small>TRANSFERÊNCIAS ASAAS</small><strong>{money(wallet.saldoDisponivel)} disponível</strong></div><span>{money(wallet.recebidoAssinaturas??data?.financeiro?.totalRecebido)} em assinaturas recebidas</span></div><form className="commercial-form" onSubmit={withdraw}><div className="commercial-form-row"><label>Tipo da chave Pix<select value={walletForm.pixTipo} onChange={e=>setWalletForm({...walletForm,pixTipo:e.target.value})}><option>CPF</option><option>CNPJ</option><option>EMAIL</option><option>PHONE</option><option>EVP</option></select></label><label>Chave Pix<input value={walletForm.pixChave} onChange={e=>setWalletForm({...walletForm,pixChave:e.target.value})} placeholder={wallet.pixChaveMascarada??"Informe a chave"}/></label></div>{wallet.pixTitularNome?<div className="commercial-pix-confirmation"><small>TITULAR VALIDADO</small><strong>{wallet.pixTitularNome}</strong><span>Confira o nome antes de ativar transferências automáticas.</span></div>:null}<label>Senha atual<input required type="password" value={walletForm.senhaAtual} onChange={e=>setWalletForm({...walletForm,senhaAtual:e.target.value})}/></label><div className="row-actions"><button type="button" className="table-action" onClick={()=>void saveWallet()}>Validar titular e salvar</button><button type="button" className="table-action" onClick={()=>void saveWallet(!wallet.transferenciaAutomatica)}>{wallet.transferenciaAutomatica?"Desativar transferência automática":"Ativar transferência automática"}</button></div><div className="commercial-form-row"><label>Valor da transferência<input inputMode="decimal" value={walletForm.valor} onChange={e=>setWalletForm({...walletForm,valor:e.target.value})} placeholder="0,00"/></label><button className="primary-action" disabled={transferring || !wallet?.asaasConectado}>{transferring ? "Enviando…" : "Transferir via Pix"}</button></div></form></section>:null}
    {wallet ? <FinancialAuthenticator token={token} base="/comercial/financeiro" active={Boolean(wallet.autenticadorAtivo)} password={walletForm.senhaAtual} code={walletForm.codigoAutenticador} onCode={code => setWalletForm(current => ({ ...current, codigoAutenticador: code }))} onActive={() => void load()} /> : null}
    {wallet ? <TransactionHistoryWeb transfers={wallet.transferencias ?? []}/> : null}
    </>}
    {page === "Nova assinatura" && <>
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
    </>}
    {page === "Planos" && <>
      <section className="section-workspace" id="comercial-planos"><div className="data-toolbar"><div><span className="section-label">PLANOS</span><h2>Valores e benefícios globais</h2></div><button onClick={()=>editPlan()}>Novo plano</button></div><p>As alterações desta área são refletidas no app, nas assinaturas futuras e na página pública de planos.</p>{(data?.planos ?? []).map((plan: any) => <button type="button" className="commercial-plan commercial-plan-edit" key={plan.id} onClick={()=>editPlan(plan)}><div><strong>{plan.nome}</strong><small>{plan.descricao}</small></div><b>{money(plan.valor_mensal)}<small>/mês</small></b><p>{(plan.recursos ?? []).join(" • ")}</p><span>Anual {money(plan.valor_anual)} · Editar →</span></button>)}{planForm?<form className="commercial-form plan-admin-form" onSubmit={savePlan}><h3>{planForm.id?"Editar plano":"Novo plano"}</h3><div className="commercial-form-row"><label>Nome<input required value={planForm.nome} onChange={e=>setPlanForm({...planForm,nome:e.target.value})}/></label><label>Descrição<input value={planForm.descricao} onChange={e=>setPlanForm({...planForm,descricao:e.target.value})}/></label></div><div className="commercial-form-row"><label>Mensal (R$)<input required inputMode="decimal" value={planForm.valorMensal} onChange={e=>setPlanForm({...planForm,valorMensal:e.target.value})}/></label><label>Anual (R$)<input required inputMode="decimal" value={planForm.valorAnual} onChange={e=>setPlanForm({...planForm,valorAnual:e.target.value})}/></label></div><div className="commercial-form-row"><label>Limite de usinas<input inputMode="numeric" value={planForm.limiteUsinas} onChange={e=>setPlanForm({...planForm,limiteUsinas:e.target.value})}/></label><label>Limite de clientes<input inputMode="numeric" value={planForm.limiteClientes} onChange={e=>setPlanForm({...planForm,limiteClientes:e.target.value})}/></label></div><label>Recursos, um por linha<textarea rows={7} value={planForm.recursosTexto} onChange={e=>setPlanForm({...planForm,recursosTexto:e.target.value})}/></label><label className="plan-active"><input type="checkbox" checked={planForm.ativo} onChange={e=>setPlanForm({...planForm,ativo:e.target.checked})}/> Plano disponível</label><div className="row-actions"><button type="button" className="table-action" onClick={()=>setPlanForm(null)}>Cancelar</button><button className="primary-action">Salvar em todo o sistema</button></div></form>:null}</section>
    </>}
    {page === "Assinaturas" && <>
      <div className="sales-intro"><button onClick={()=>go("Nova assinatura")}>+ Nova assinatura</button></div>
    <section className="section-workspace" id="comercial-assinaturas"><div className="data-toolbar"><div><small>CARTEIRA COMERCIAL</small><strong>{(data?.assinaturas ?? []).filter((item:any)=>!item.arquivada_em).length} assinatura(s) na lista</strong></div><div className="row-actions"><button onClick={()=>setShowArchivedSubscriptions(value=>!value)}>{showArchivedSubscriptions?"Ver lista principal":"Ver arquivadas"}</button><button onClick={() => void load()}>Atualizar</button></div></div>
      <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Gerador</th><th>Plano</th><th>Ciclo</th><th>Valor</th><th>Vencimento</th><th>Status</th><th>Ações</th></tr></thead><tbody>{(data?.assinaturas ?? []).filter((item:any)=>showArchivedSubscriptions?Boolean(item.arquivada_em):!item.arquivada_em).map((item: any) => <tr key={item.id}><td><strong>{item.gerador?.nome ?? "—"}</strong><small className="table-subline">{item.gerador?.email ?? "—"}</small></td><td>{item.plano?.nome ?? "—"}</td><td>{item.ciclo}</td><td>{money(item.valor_contratado)}</td><td>{item.proximo_vencimento ? new Date(`${item.proximo_vencimento}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td><td><span className={`table-status status-${String(item.status).toLowerCase()}`}>{item.status}</span></td><td><div className="row-actions"><button className="table-action" onClick={() => void action(item, "charge")}>Cobrar</button><button className="table-action" onClick={() => void action(item, "status", item.status === "SUSPENSA" ? "ATIVA" : "SUSPENSA")}>{item.status === "SUSPENSA" ? "Reativar" : "Suspender"}</button><button className="table-action danger" onClick={() => { void askConfirm("Cancelar esta assinatura? O histórico será preservado.").then(ok => { if (ok) void action(item, "status", "CANCELADA"); }); }}>Cancelar</button>{item.status==="CANCELADA"?<button className="table-action" onClick={()=>void archiveSubscription(item)}>{item.arquivada_em?"Restaurar":"Arquivar"}</button>:null}</div></td></tr>)}</tbody></table></div>
    </section>
    </>}
  </div>;
}

function portalSectionLabel(type: AccessType, section: string) {
  if(section==="Financeiro"&&type==="GERADOR")return "Recebimentos"
  if(section==="Operação")return "Produção"
  if(section==="Histórico")return "Histórico de pagamentos"
  if(section==="Configurações")return "Preferências"
  if(section==="Perfil"&&type==="CONSUMIDOR")return "Meus dados"
  if (type === "CONSUMIDOR" && section === "Contratos") return "Contrato";
  if (type === "CONSUMIDOR" && section === "Faturas") return "Faturas";
  if (type === "CONSUMIDOR" && section === "Contas de luz") return "Faturas Cemig";
  if (type === "CONSUMIDOR" && section === "Aplicativos") return "Aplicativo";
  return section;
}

function AppDownloadsPanel({ type }: { type: AccessType }) {
  return <section className={`section-workspace commercial-apps app-downloads-panel${type === "CONSUMIDOR" ? " consumer-app-download" : ""}`}>
    <span className="section-label">{type === "CONSUMIDOR" ? "ANDROID" : "APLICATIVOS ANDRADE ENERGY"}</span>
    <h2>{type === "CONSUMIDOR" ? "Andrade Energy Consumidor" : "Aplicativos Andrade Energy"}</h2>
    <p>{type === "CONSUMIDOR" ? "Acompanhe suas faturas, sua economia e o contrato da sua unidade no celular." : "Baixe a versão Android para gestão de usinas ou para acompanhar sua unidade consumidora."}</p>
    <div>
      {type === "GERADOR" ? <AppDownloadLink href={APP_GERADOR_URL} app="Gerador" description="Gestão comercial e gestão de usinas · aprox. 141 MB" detailed /> : null}
      <AppDownloadLink href={APP_CONSUMIDOR_URL} app="Consumidor" description="Faturas, economia e contrato" detailed />
    </div>
    <small className="app-download-security">Após baixar, abra o APK na pasta Downloads do celular para instalar.</small>
  </section>;
}

function ProfilePanel({
  token,
  fallback,
  type,
  clientId,
}: {
  token: string;
  type: AccessType;
  fallback?: PortalSession["usuario"];
  clientId?: string;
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
              type="tel" autoComplete="tel" value={phoneMask(profile.telefone)}
              onChange={(event) =>
                setProfile({ ...profile, telefone: event.target.value.replace(/\D/g, "") })
              }
            />
          </label>
          <button disabled={saving}>Salvar dados</button>
        </form>
      </section>
      <section id="conta-seguranca" tabIndex={-1} className="section-workspace profile-card">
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
      <section id="conta-pedidos" tabIndex={-1} className="section-workspace profile-card">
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
      {type === "CONSUMIDOR" ? <ConsumerInvoiceUpload token={token} clientId={clientId} /> : null}
      <PrivacyRequestsWeb requests={myPrivacyRequests} />
      <PrivacyRequestsWeb requests={privacyRequests} received />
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
  return <section className="section-workspace"><h3>Proteção das transferências</h3><p>{active ? "Use um código novo do aplicativo autenticador para cada alteração da chave Pix, da automação ou transferência." : "Cadastre um aplicativo autenticador antes de movimentar dinheiro. Informe sua senha atual para começar."}</p>{!active && !secret ? <button type="button" disabled={busy || !password} onClick={() => void begin()}>Cadastrar autenticador</button> : null}{secret ? <p>Adicione uma conta manualmente no aplicativo autenticador com esta chave, mostrada apenas agora: <code>{secret}</code></p> : null}{active || secret ? <label>Código de 6 dígitos<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event => onCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label> : null}{secret ? <button type="button" disabled={busy || code.length !== 6} onClick={() => void confirm()}>Confirmar autenticador</button> : null}{message ? <p role="status">{message}</p> : null}<RecoverAuthenticatorWeb token={token} base={base} password={password} onDone={() => { setSecret(""); onCode(""); onActive(); }}/></section>;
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
  cobrancas?: Array<Record<string, any>>;
  transferencias: Array<Record<string, unknown>>;
};

function WalletPanel({ token }: { token: string }) {
  const [view,setView]=useState("Extrato");
  const [transferMonth, setTransferMonth] = useState("");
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
        rawStatus: item.status,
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
      !await askConfirm(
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
      <div className="wallet-loading" role="status">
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
      <div className="ae-tools wf-wallet">{["Extrato","Transferir","Destino e automação","Segurança"].map(name=><button key={name} aria-pressed={view===name} onClick={()=>{if(name!==view){setFinancialPassword("");setAuthenticatorCode("");setView(name)}}}>{name}</button>)}</div>
      <div className="wallet-columns" data-view={view}>
        <div hidden={view!=="Extrato"}><TransactionHistoryWeb charges={wallet.cobrancas} transfers={wallet.transferencias.map(item => ({...item, status:item.rawStatus ?? item.status}))}/>
        </div><div hidden={view!=="Segurança" && view!=="Transferir" && view!=="Destino e automação"}><div className="wf-auth"><label>Senha atual<input type="password" autoComplete="current-password" value={financialPassword} onChange={event => setFinancialPassword(event.target.value)} /></label></div><FinancialAuthenticator token={token} base="/carteira" active={wallet.autenticadorAtivo} password={financialPassword} code={authenticatorCode} onCode={setAuthenticatorCode} onActive={() => void load()} />
        </div><section hidden={view!=="Destino e automação"} className="section-workspace wallet-settings">
          <span className="section-label">RECEBIMENTO</span>
          <h2>Destino e automação</h2>
          <p>
            Configure uma chave Pix exclusiva deste gerador. Os demais logins
            terão carteiras e destinos separados.
          </p>
          <form onSubmit={save}>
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
              role="switch"
              aria-checked={form.transferenciaAutomatica}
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
        <section hidden={view!=="Transferir"} className="section-workspace wallet-withdraw">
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
      <section hidden={view!=="Extrato"} className="section-workspace wallet-history">
        <div className="data-toolbar">
          <div>
            <small>EXTRATO</small>
            <strong>Últimas transferências</strong>
              <label className="desk-month">Período <input type="month" value={transferMonth} onChange={e=>setTransferMonth(e.target.value)}/></label>
              {transferMonth && <button onClick={()=>setTransferMonth("")}>Todos os meses</button>}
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
                {transferMonth&&!wallet.transferencias.some(t=>String(t.criado_em).startsWith(transferMonth))&&<tr><td colSpan={5}>Sem transferências no período.</td></tr>}
                {[...wallet.transferencias].filter(t=>String(t.criado_em).startsWith(transferMonth)).sort((a,b)=>String(b.criado_em).localeCompare(String(a.criado_em))).map((item, index) => (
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
  unified=false,
  section,
  records,
}: {
  section: string;
  records: WebRecord[];
  unified?:boolean;
}) {
  const paidCount=unified?records.filter(item=>invoicePeriod(item.referencia)<=hojeBrasilia().slice(0,7) && invoiceGroup(item)==="Pagas").length:0;
  if(unified) records=portfolio(records).filter(m=>m.period<=hojeBrasilia().slice(0,7)).map(m=>({referencia:brMonth(m.period),valor_total:m.total/100}));
  if (
    ![
      "Operação",
      "Financeiro",
      "Economia",
      "Faturas",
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
  const bars = summaryBars(amounts);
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
          {records.length} {unified?"competência":"lançamento"}{records.length === 1 ? "" : "s"} no
          período
        </span>
      </article>
      <MonthlyBars
        className="section-summary-chart"
        title={unified?"Faturamento mensal":section === "Financeiro" ? "Movimentações recentes" : "Últimos lançamentos"}
        bars={!bars.some(value => value > 0) ? [] : bars.map((_, index) => {
          const recordIndex = records.length - bars.length + index;
          const record = records[recordIndex];
          const reference = record.competencia ?? record.referencia;
          const label = reference ? formatPortalValue("competencia", reference) : `Lançamento ${recordIndex + 1}`;
          const amount = amounts[recordIndex];
          const money = Number.isFinite(amount) ? amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—";
          const period = invoicePeriod(reference);
          return { label: period ? MONTHS_SHORT[Number(period.slice(5, 7)) - 1] ?? label : label.slice(0, 7), value: Number.isFinite(amount) ? amount : null, hint: label + " · " + money };
        })}
        format={value => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
        emptyText="Sem valores para exibir no período."
      />
      <article>
        <small>{section === "Financeiro" ? "FECHAMENTOS CONCLUÍDOS" : "STATUS DA CARTEIRA"}</small>
        <strong>
          {
            unified?paidCount:records.filter((item) =>
              completedRecord(item.status),
            ).length
          }
        </strong>
        <span>{unified?"faturas pagas":"registros concluídos ou ativos"}</span>
      </article>
    </div>
  );
}

function BillingModeActions({ onStartPdfBilling, onStartManualBilling, onConfigureAutomaticBilling }: { onStartPdfBilling?: () => void; onStartManualBilling?: () => void; onConfigureAutomaticBilling: () => void }) {
  const modes = [
    { icon: "PDF", title: "Faturamento via PDF", description: "Importe o PDF da conta da concessionária para extrair os dados e revisá-los antes de gerar a fatura.", action: "Importar PDF", run: onStartPdfBilling },
    { icon: "✎", title: "Faturamento manual", description: "Use quando você não tiver o PDF. Selecione a unidade e a competência e preencha os dados da cobrança.", action: "Abrir lançamento manual", run: onStartManualBilling },
    { icon: "✉", title: "Fatura automática", description: "Configure o recebimento por e-mail para o portal importar os PDFs das contas das unidades elegíveis.", action: "Configurar recebimento", run: onConfigureAutomaticBilling },
  ];
  return <section className="billing-mode-grid" aria-label="Opções de faturamento">
    {modes.map(({ icon, title, description, action, run }) => <article className="billing-mode-card" key={title}>
      <span className="billing-mode-icon" aria-hidden="true">{icon}</span>
      <h2>{title}</h2>
      <p>{description}</p>
      {icon==="PDF"&&run&&<ol className="nova-steps"><li>Importar conta</li><li>Conferir leitura</li><li>Emitir fatura</li></ol>}
      {run ? <button type="button" className="primary-action" onClick={run}>{action}<span aria-hidden="true"> →</span></button> :
        <small className="billing-mode-access">Acesso reservado a gestores</small>}
    </article>)}
  </section>;
}

function BillingOverviewPanel({
  records,
  loading,
  error,
  onStartPdfBilling,
  onStartManualBilling,
  onConfigureAutomaticBilling,
  onOpenInvoices,
}: {
  records: WebRecord[];
  loading: boolean;
  error: string;
  onStartPdfBilling: () => void;
  onStartManualBilling: () => void;
  onConfigureAutomaticBilling: () => void;
  onOpenInvoices: () => void;
}) {
  const periods = portfolio(records).filter(m=>m.period<=hojeBrasilia().slice(0,7));
  const total=periods.reduce((sum,m)=>sum+m.total,0)/100;
  const received=periods.reduce((sum,m)=>sum+m.paid,0)/100;
  const overdue=periods.reduce((sum,m)=>sum+m.late,0)/100;
  const open = Math.max(0, total - received);
  const percent = total > 0 ? Math.min(100, (received / total) * 100) : 0;
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  if (loading) return <div className="section-workspace data-state">Carregando faturamento…</div>;
  if (error) return <div className="section-workspace data-state error-message">{error}</div>;
  return <div className="finance-overview">
    <section className="finance-overview-hero"><div><small>RECEITA DA CARTEIRA</small><strong>{money(received)}</strong><span>{percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do faturamento recebido</span></div><div className="finance-progress" aria-label={`${percent.toFixed(1)}% recebido`}><i style={{ width: `${percent}%` }} /></div></section>
    <ol className="wf-steps"><li>Escolha a origem</li><li>Confira a leitura e a UC</li><li>Valide os valores</li><li>Emita a fatura</li><li>Confira o envio</li></ol><BillingModeActions onStartPdfBilling={onStartPdfBilling} onStartManualBilling={onStartManualBilling} onConfigureAutomaticBilling={onConfigureAutomaticBilling} />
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

function AutomaticBillingPage({ token, unit, accessType, onClose }: { token: string; unit: WebRecord; accessType: AccessType; onClose: () => void }) {
  const [receipt, setReceipt] = useState<WebRecord | null>(null);
  const [connections, setConnections] = useState<WebRecord[]>([]);
  const loadController = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const unitId = String(unit.id ?? "");
  const isGenerator = accessType === "GERADOR";
  const load = useCallback(async (background = false) => {
    if (!unitId || (background && loadController.current)) return;
    loadController.current?.abort(); const controller = new AbortController(); loadController.current = controller;
    if (!background) setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [receiptResponse, connectionsResponse] = await Promise.all([
        fetch(`${API_URL}/recebimento-faturas/unidades/${unitId}`, { headers, cache: "no-store", signal: controller.signal }),
        fetch(`${API_URL}/conexoes-email/unidades/${unitId}`, { headers, cache: "no-store", signal: controller.signal }),
      ]);
      const receiptData = await receiptResponse.json().catch(() => ({}));
      const connectionsData = await connectionsResponse.json().catch(() => ({}));
      if (!receiptResponse.ok) throw new Error(receiptData.message ?? "Não foi possível carregar a configuração.");
      if (!connectionsResponse.ok) throw new Error(connectionsData.message ?? "Não foi possível consultar as conexões de e-mail.");
      if (controller.signal.aborted) return;
      setReceipt(receiptData);
      setConnections(Array.isArray(connectionsData.conexoes) ? connectionsData.conexoes : []);
    } catch (reason) {
      if (!controller.signal.aborted && !background) { setReceipt(null); setMessage(reason instanceof Error ? reason.message : "Não foi possível carregar a configuração."); }
    } finally {
      if (loadController.current === controller) loadController.current = null;
      if (!controller.signal.aborted && !background) setLoading(false);
    }
  }, [token, unitId]);
  useEffect(() => {
    void load();
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
      loadController.current?.abort();
    };
  }, [load]);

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
  async function regenerateAddress() {
    if (inFlight.current || loading || !receipt?.endereco) return;
    if (!await askConfirm("Gerar um novo endereço? O endereço atual deixará de receber faturas. Atualize as regras de encaminhamento que usam o endereço antigo.")) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/recebimento-faturas/unidades/${encodeURIComponent(unitId)}/regenerar`, {
        method: "POST", headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message ?? "Não foi possível gerar um novo endereço.");
      await load();
      setMessage("Novo endereço gerado. Atualize as regras de encaminhamento.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível gerar um novo endereço.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  useEffect(() => { window.scrollTo({ top: 0 }); }, []);

  const active = Boolean(receipt?.ativo);
  const address = typeof receipt?.endereco === "string" ? receipt.endereco : "";
  const lastReceipt = typeof receipt?.ultimoRecebimentoEm === "string" ? new Date(receipt.ultimoRecebimentoEm) : null;
  const lastReceiptLabel = lastReceipt && !Number.isNaN(lastReceipt.getTime())
    ? lastReceipt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })
    : null;
  const scope = isGenerator ? "Todas as UCs elegíveis da operação" : `UC ${String(unit.numero ?? "selecionada")}`;
  return (
    <section className="automatic-billing-page" aria-labelledby="automatic-billing-title">
        <header className="automatic-billing-header">
          <button className="automatic-billing-back" type="button" disabled={busy} onClick={onClose}>← Voltar</button>
          <span className="section-label">FATURA AUTOMÁTICA</span>
          <h2 id="automatic-billing-title">Receber contas automaticamente</h2>
          <p>{isGenerator ? "Uma configuração para as UCs cuja titularidade está definida como Gerador." : "Receba as contas da concessionária da unidade selecionada."}</p>
        </header>
        {loading ? <p role="status">Carregando configuração…</p> : !receipt ? (
          <button type="button" onClick={() => void load()}>Tentar carregar novamente</button>
        ) : receipt.configurado === false ? (
          <div className="error-message">O domínio de recebimento ainda está em preparação.</div>
        ) : (
          <>
            <div className={`automatic-status ${active ? "active" : ""}`}>
              <div><strong>{active ? "Recebimento automático ativo" : "Recebimento automático desativado"}</strong><p>{scope}</p></div>
              <button type="button" aria-pressed={active} disabled={busy} onClick={() => void toggle(!active)}>{busy ? "Salvando…" : active ? "Desativar recebimento" : "Ativar recebimento"}</button>
            </div>
            {active && address ? (
              <>
                <section className="automatic-billing-section">
                  <h3>Seu endereço exclusivo</h3>
                  <p>Use este endereço para encaminhar as faturas. O portal identifica a unidade pelo PDF recebido.</p>
                  <div className="automatic-copy-row">
                    <code>{address}</code>
                    <button type="button" onClick={() => {
                      void navigator.clipboard.writeText(address).then(
                        () => setMessage("Endereço copiado."),
                        () => setMessage("Selecione o endereço e copie manualmente."),
                      );
                    }}>Copiar endereço</button>
                  </div>
                  <button className="automatic-manual-toggle" type="button" disabled={busy} onClick={() => void regenerateAddress()}>Gerar novo endereço</button>
                </section>
                <section className="automatic-billing-section">
                  <EmailProviderSetupWeb apiUrl={API_URL} token={token} unitId={unitId} accessType={accessType} connections={connections} reload={load} />
                </section>
                {lastReceiptLabel ? <p className="automatic-last-receipt">Último recebimento · {lastReceiptLabel}</p> : null}
                {receipt.erro ? <p role="alert" className="error-message">{String(receipt.erro)}</p> : null}
              </>
            ) : null}
          </>
        )}
        {message ? <p role="status" className="automatic-message">{message}</p> : null}
      </section>
  );
}

function UnitTools({
  unit,
  token,
  onChanged,
  editable,
}: {
  editable: boolean;
  unit: WebRecord;
  token: string;
  onChanged: () => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [latestInvoice, setLatestInvoice] = useState<WebRecord | null>(null);
  const [latestBilledDiscount, setLatestBilledDiscount] = useState<{ applied: number; target: number | null } | null>(null);
  const [toolsRefresh, setToolsRefresh] = useState(0);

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
        const billedInvoice = invoices.find((invoice: WebRecord) =>
          (invoice.desconto_contratado_percentual ?? invoice.desconto_percentual) != null
          && !["RASCUNHO", "CANCELADO", "CANCELADA", "ERRO", "PROCESSANDO"].includes(String(invoice.status).toUpperCase()));
        setLatestBilledDiscount(billedInvoice ? { applied: Number(billedInvoice.desconto_contratado_percentual ?? billedInvoice.desconto_percentual), target: billedInvoice.meta_desconto_real_percentual == null ? null : Number(billedInvoice.meta_desconto_real_percentual) } : null);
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
  const [rural, setRural] = useState(unit.zona_localizacao === "RURAL");
  const unitFields = [
    ["Localização", unit.tipo === "GERADORA" ? null : rural ? "Rural" : "Urbana"],
    ["Titular da fatura", unit.titular_fatura ?? unit.titular],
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
    const calculado = Math.min(100, consumo / projectedPlantProduction * 100).toFixed(2);
    setAllocation((atual) => atual.percentual === calculado ? atual : { ...atual, percentual: calculado });
  }, [allocation.consumoMedio, allocation.modalidade, editOpen, projectedPlantProduction]);
  const projectedInjectedEnergy = allocation.modalidade === "INJECAO"
    ? Math.max(0, projectedPlantProduction) * Math.max(0, Number(String(allocation.percentual).replace(",", "."))) / 100
    : 0;
  const projectedAllocatedEnergy = Math.max(0, projectedPlantProduction) * Math.max(0, Number(String(allocation.percentual).replace(",", ".")) || 0) / 100;
  const contractSummary = unit.contrato_resumo as WebRecord | undefined;
  const signedContract = hasVerifiedSignature(contractSummary);
  return (
    <div className="unit-detail-view">
          <section className="unit-information-panel" aria-label="Informações da unidade">
          <h3>{String((unit.clientes as WebRecord | undefined)?.nome ?? unit.cliente_nome ?? "Cliente não identificado")}</h3>
          <div className="unit-detail-grid">
            {unitFields
              .filter(
                ([, value]) =>
                  value !== undefined && value !== null && value !== "",
              )
              .map(([label, value]) => (
                <div key={String(label)}>
                  <small>{String(label)}</small>
                  {label === "Titular da fatura" ? <span>{String(value)}</span> : <strong>{formatPortalValue(String(label).toLowerCase(), value)}</strong>}
                </div>
              ))}
          </div>
          <div className="unit-settings-stack">
      <RateioUcWeb token={token} id={String(unit.id)} editable={editable}/>
      {unit.tipo !== "GERADORA" && rural ? <GeneratorMeterReading key={String(unit.id)} token={token} unit={unit} /> : null}
          </div>
          </section>
          <div className="unit-actions unit-direct-actions" aria-label="Ações da unidade">
              <input ref={pdfInputRef} hidden type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={(event) => void addInvoicePdf(event.target.files?.[0] ?? null)} />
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
                Configurar UC
              </button>
              <button disabled={busy} onClick={() => { setContractRevision(false); setContractOpen(true); }}>{signedContract ? "Ver contrato" : "Continuar ou gerar contrato"}</button>

            </div>
          {editOpen ? (
            <WebDialog title="Configurar UC" onClose={() => { if (!busy) setEditOpen(false); }}>{editable && unit.tipo !== "GERADORA" && <GeneratorUnitLocation token={token} unit={{ ...unit, zona_localizacao: rural ? "RURAL" : "URBANA" }} onSaved={setRural} />}<form className="unit-edit-form" onSubmit={saveAllocation}>
              <label>Plano do contrato<select value={allocation.planoContrato} onChange={event => {
                const planoContrato = event.target.value;
                const gd = String(allocation.tipoGd || selectedPlant?.tipo_gd || unit.tipo_gd || "").toUpperCase();
                setAllocation({ ...allocation, planoContrato, desconto: planoContrato === "SEM_FIDELIDADE" && ["GD1", "GD2"].includes(gd) ? (gd === "GD2" ? "30" : "20") : allocation.desconto });
              }}><option value="COM_FIDELIDADE">Com fidelidade</option><option value="SEM_FIDELIDADE">Sem fidelidade</option></select></label>
              {allocation.planoContrato === "SEM_FIDELIDADE" ? <p>Prazo indeterminado e aviso prévio de 90 dias. Desconto inicial de 30% em GD2 ou 20% em GD1, editável antes do envio para aceite.</p> : null}
              <div>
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
              {detectedGd === "GD2" ? <p className="form-hint"><strong>Desconto aplicado na GD II</strong><br />
                {latestBilledDiscount != null && Number.isFinite(latestBilledDiscount.applied)
                  ? `Na última fatura com cálculo disponível, o desconto aplicado sobre a energia foi de ${latestBilledDiscount.applied.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%.`
                  : "O percentual aplicado aparecerá aqui após o faturamento da UC."}
                {latestBilledDiscount?.target != null && Number.isFinite(latestBilledDiscount.target)
                  ? ` Esse foi o percentual aplicado para atingir a meta de ${latestBilledDiscount.target.toLocaleString("pt-BR")}% de desconto real nessa fatura.` : ""}</p> : null}
              <footer>
                <button type="button" onClick={() => setEditOpen(false)}>
                  Cancelar
                </button>
                <button disabled={busy}>Salvar alterações</button>
              </footer>
            </form>{message && <p role="status">{message}</p>}</WebDialog>
          ) : null}

          {signedContract ? <button className="unit-billing-next-step" type="button" onClick={() => {
            document.querySelector<HTMLButtonElement>('button[data-portal-section="Faturamento"]')?.click();
          }}><b>R$</b><span><small>PRÓXIMO PASSO</small><strong>Escolha como faturar esta UC</strong><em>Abra Faturamento e selecione faturamento via PDF, manual ou automático.</em></span><i>→</i></button> : null}
          {editable ? <div className="unit-delete-action">              <button
                className="danger-tool"
                disabled={busy}
                onClick={() => { void askConfirm("Excluir esta unidade consumidora?").then(ok => { if (ok) void request(`/clientes/unidade/${unit.id}`, "DELETE"); }); }}
              >
                Excluir unidade consumidora
              </button></div> : null}
          {message && <small className="unit-message">{message}</small>}
          {contractOpen ? <ContractWorkflowWeb key={String(unit.id)} apiUrl={API_URL} token={token} unit={unit} revisionMode={contractRevision} onClose={() => setContractOpen(false)} onChanged={onChanged} /> : null}
    </div>
  );
}

function ProductionImport({unitId,token,notify}:{unitId:string;token:string;notify:(message:string)=>void}) {
  const [active,setActive]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(true);
  const endpoint=API_URL+"/recebimento-faturas/unidades/"+encodeURIComponent(unitId);
  async function update(signal?:AbortSignal,change=false) {
    setBusy(true);
    try {
      if(!unitId) throw Error("Unidade geradora não localizada.");
      const headers={Authorization:"Bearer "+token};
      if(change && active!==null){
        const result=await fetch(endpoint+(active?"/desativar":"/ativar"),{method:"POST",headers});
        const data=await result.json().catch(()=>({}));
        if(!result.ok)throw Error(data.message || "Não foi possível alterar a importação.");
        notify(active?"Importação automática desativada.":"Importação automática ativada."+(data.endereco?" Encaminhe as contas para "+data.endereco+".":""));
      }
      const response=await fetch(endpoint,{headers,signal,cache:"no-store"});
      const saved=await response.json();
      if(!response.ok||typeof saved.ativo!=="boolean")throw Error("Estado da importação indisponível.");
      if(!signal?.aborted)setActive(saved.ativo);
    }catch(error){if(!signal?.aborted){setActive(null);notify((error as Error).message)}}
    finally{if(!signal?.aborted)setBusy(false)}
  }
  useEffect(()=>{const controller=new AbortController();void update(controller.signal);return ()=>controller.abort()},[unitId,token]);
  return <button type="button" className="production-import" aria-pressed={active??undefined} disabled={busy||!unitId} onClick={()=>void update(undefined,true)}>
    Importação automática por e-mail · {busy?"Consultando…":active===null?"Consultar novamente":active?"Ativada · Desativar":"Desativada · Ativar"}
  </button>;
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
    if (!clientId || !invoiceId || !await askConfirm("Excluir definitivamente esta conta anexada do perfil do cliente?")) return;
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
      Contratos: `/contratos/unidade/${encodeURIComponent(String(record.unidade_consumidora_id ?? id))}${isGenerator ? "" : "?revisaoEnviada=1"}`,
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
            editable={isGenerator}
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
  if (section === "Operação") return <section className="section-workspace"><button className="back-button" onClick={onClose}>← Voltar</button><h2>Fechamento operacional · {String(source.competencia ?? "").slice(0, 7).split("-").reverse().join("/")}</h2>{loading ? <div className="data-state" role="status">Carregando fechamento...</div> : message ? <div className="error-message" role="alert">{message}</div> : <OperationDetails data={source} />}</section>;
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
    numero: section === "Contratos" ? "Número do contrato" : "Número da UC",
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
  const cemigOnly=!isGenerator&&(direct(source)||direct(record));
  const cemigDemonstrativa = !isGenerator && !cemigOnly && source.fatura_somente_andrade !== true;
  const documentLinks = [
    [
      cemigOnly?"Conta para pagamento na Cemig":"Fatura Andrade",
      !isGenerator&&(originalOnly(source)||originalOnly(record))?null:source.pdf_unificada_url ??
        source.pdf_usina_url ??
        source.pdf_url ??
        source.pdf_andrade_url ??
        source.documento_url,
    ],
    [
      cemigDemonstrativa || (cemigOnly&&source.pdf_cemig_demonstrativo===true) ? "Fatura Cemig demonstrativa" : "Conta da concessionária",
      cemigDemonstrativa ? (source.pdf_cemig_demonstrativo === true ? source.pdf_cemig_url : null) : source.pdf_cemig_url ?? source.conta_luz_url ?? source.arquivo_url,
    ],
    ["Boleto", cemigOnly?null:source.pdf_boleto_url],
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
  const consumerContract = section === "Contratos" && !isGenerator;
  const contractSnapshot = source.configuracao_uc_snapshot as WebRecord | undefined;
  const contractDocument = source.dados_documento as WebRecord | undefined;
  const plan = contractSnapshot?.plano_contrato ?? contractDocument?.plano_contrato;
  const monthly = source.economia_mensal_estimada;
  const yearly = source.economia_anual_estimada ?? (monthly != null ? Number(monthly) * 12 : null);
  const currency = (amount: unknown) => amount != null && Number.isFinite(Number(amount)) ? Number(amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—";
  if (consumerContract && !loading && !source.unidade_consumidora_id) {
    return <section className="section-workspace" role="status">{message || "Nenhum contrato disponível para esta unidade."}</section>;
  }
  const consumerBill = !isGenerator && section==="Faturas" && !loading && !cemigOnly;
  const payable = consumerBill && ["Pendentes","Vencidas"].includes(invoiceGroup(source));
  const ref = String(source.referencia || source.competencia || "");
  const month = /^(\d{4})-(0[1-9]|1[0-2])$/.test(ref) ? new Date(ref+"-01T12:00:00").toLocaleDateString("pt-BR",{month:"long",year:"numeric"}) : ref;
  return (
    <section className={!isGenerator && section==="Faturas" ? "billScreen" : "section-workspace detail-page"}>
      <button className="detail-back" onClick={onClose}>
        ← Voltar para {consumerContract ? "a visão geral" : section.toLowerCase()}
      </button>
      {consumerBill ? <>
        <header className="payHero">
          <span><em>{invoiceGroup(source)==="Pendentes"?"Em aberto":String(source.status||"")}</em>Fatura de {month.charAt(0).toUpperCase()+month.slice(1)}</span>
          <b>{currency(source.valor_total_unificado??source.valor_total)}</b>
          <div className="billMeta"><span>Vencimento<strong>{formatPortalValue("vencimento",source.vencimento)}</strong></span><span>Unidade consumidora<strong>{String(source.numero_instalacao || "—")}</strong></span></div>
        </header>
        {payable && <InvoiceMethods key={String(source.id)} bill={source} token={token||""} open={invoiceGroup(source)==="Pendentes"} onPaid={()=>{setDetails(d=>({...d,status:"PAGO"}));setMessage("Pagamento de teste confirmado.")}}/>}
      </> :
      <div className="detail-title">
        {!consumerContract && <div>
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
        </div>}
        <span className="table-status">{String(source.status ?? (consumerContract ? "—" : "ATIVO"))}</span>
      </div>
      }
      {loading ? (
        <div className="detail-loading">
          Carregando informações completas...
        </div>
      ) : consumerContract ? (
        <dl className="consumer-contract-summary" aria-label="Resumo do contrato">
          {[
            ["Plano", plan === "SEM_FIDELIDADE" ? "Sem fidelidade · aviso prévio de 90 dias" : plan === "COM_FIDELIDADE" ? "Com fidelidade" : "—"],
            ["Desconto contratado", source.desconto != null ? `${Number(source.desconto).toLocaleString("pt-BR")}%` : "—"],
            ["Termo de adesão", source.termo_adesao ?? source.numero ?? "—"],
            ["Economia mensal estimada", currency(monthly)],
            ["Economia anual estimada", currency(yearly)],
            ["Início da vigência", source.vigencia_inicio ? formatPortalValue("vencimento", source.vigencia_inicio) : "—"],
            ["Fim da vigência", plan === "SEM_FIDELIDADE" ? "Indeterminado" : source.vigencia_fim ? formatPortalValue("vencimento", source.vigencia_fim) : "—"],
          ].map(([label, value]) => <div key={String(label)}><dt>{String(label)}</dt><dd>{String(value)}</dd></div>)}
        </dl>
      ) : consumerBill ? (
        <details className="payMore"><summary>Detalhes da cobrança</summary>
          <div className="detail-fields">{fields.filter(key=>!["status","numero_instalacao","referencia","vencimento","valor_total","valor_total_unificado"].includes(key)).map(key=><div key={key}><small>{labels[key]??key}</small><strong>{formatPortalValue(key,source[key])}</strong></div>)}</div>
        </details>
      ) : (
        <div className="detail-fields">
          {fields.map((key) => (
            <div key={key}>
              <small>{labels[key] ?? key}</small>
              <strong>{formatPortalValue(key, source[key])}</strong>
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
        <h3>{section==="Faturas"?(isGenerator?"Documentos e cobrança":"Documentos"):"Ferramentas"}</h3>
        <div>
          {!isGenerator && ["Faturas","Contas de luz"].includes(section)&&!loading&&<div className="cx-line">{cemigOnly?<p role="status">{invoiceGroup(source)==="Pagas"?"Pagamento da conta Cemig confirmado.":"Você não recebeu energia da Andrade Energy. Pague apenas a Cemig."}</p>:null}</div>}
          {cemigDemonstrativa && invoiceGroup(source)!=="Pagas" && ["Faturas", "Contas de luz"].includes(section) ? <p>Para cobrança unificada, pague somente a fatura Andrade Energy.</p> : null}
          {documentLinks.filter(([name])=>!payable||name!=="Boleto").map(([label, url]) => (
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
          {section === "Faturas" && source.id && isGenerator && invoiceGroup(source) !== "Pagas" ? (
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
              {String(source.status ?? "").toUpperCase() !== "RASCUNHO" ? (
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
              {String(source.status ?? "").toUpperCase() !== "PAGO" ? (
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
              <ProductionImport key={String(source.id)} unitId={String((details.unidadeGeradora as WebRecord)?.id ?? source.unidade_geradora_id ?? "")} token={token} notify={setMessage}/>
              <label className="tool-button file-tool">
                Importar produção manualmente
                <input
                  accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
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
      {section==="Faturas" && !loading && <InvoiceEvents record={source}/>}
      {section === "Faturas" && !loading ? <div className="invoice-energy-cards">{consumerBill && <h3>Energia no mês</h3>}{[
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
      {!consumerBill && <div className="detail-footer">
        <span>Dados sincronizados com o aplicativo</span>
        <button onClick={onClose}>Voltar</button>
      </div>}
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
  const [cepStatus, setCepStatus] = useState("");
  async function preencherEnderecoPorCep() {
    const cep = (form.cep ?? "").replace(/\D/g, "");
    if (cep.length !== 8 || createdClientId) return;
    setCepStatus("Consultando CEP…");
    try {
      const response = await fetch("https://viacep.com.br/ws/" + cep + "/json/");
      const data = await response.json();
      if (!response.ok || data.erro) throw new Error();
      setForm(current => (current.cep ?? "").replace(/\D/g, "") !== cep ? current : {
        ...current, rua: data.logradouro || current.rua || "", bairro: data.bairro || current.bairro || "",
        cidade: data.localidade || current.cidade || "", uf: data.uf || current.uf || "",
      });
      setCepStatus("");
    } catch {
      setCepStatus("Não foi possível consultar o CEP. Preencha o endereço manualmente.");
    }
  }
  const [createdClientId, setCreatedClientId] = useState("");
  const [invoiceInputKey, setInvoiceInputKey] = useState(0);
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
        ["sobrenome", "Sobrenome", "text"],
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
        if (!file) throw new Error("Selecione a conta de energia em PDF, JPG ou PNG.");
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
        let clientId = createdClientId;
        if (!clientId) {
          response = await fetch(`${API_URL}/clientes`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ nome: [form.nome, form.sobrenome].map(value => value.trim()).join(" "), cpf, email, telefone: form.telefone?.trim() || null, whatsapp: form.telefone?.replace(/\D/g, "") || null, endereco: [["Logradouro", form.rua], ["Número", form.numero], ["Complemento", form.complemento], ["Bairro", form.bairro], ["Cidade", form.cidade], ["UF", form.uf], ["CEP", form.cep]].map(([label, value]) => label + ": " + (value ?? "").trim()).join("\n"), status: "INATIVO" }),
          });
          const client = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(client.message ?? "Não foi possível cadastrar o cliente.");
          if (!client.id) throw new Error("Cadastro sem identificador.");
          clientId = String(client.id);
          setCreatedClientId(clientId);
        }
        const attachment = new FormData();
        attachment.append("arquivo", file);
        if (form.senhaPdf) attachment.append("senhaPdf", form.senhaPdf);
        const attached = await fetch(`${API_URL}/clientes/${clientId}/faturas-anexadas`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: attachment });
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
                accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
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
                    (section === "Clientes" && ["sobrenome", "cpf", "email"].includes(key))
                  }
                  type={type}
                  disabled={section === "Clientes" && Boolean(createdClientId)}
                  inputMode={key === "cpf" ? "numeric" : key === "telefone" ? "tel" : undefined}
                  value={form[key] ?? ""}
                  onChange={(event) =>
                    setForm({ ...form, [key]: event.target.value })
                  }
                />
              </label>
            ))}{section === "Clientes" ? <><fieldset className="customer-address" disabled={Boolean(createdClientId) || saving}>
  <legend>Endereço do cliente</legend>
  <div className="customer-address-grid">
    <label>CEP<input required value={form.cep ?? ""} autoComplete="postal-code" inputMode="numeric" pattern="[0-9]{5}-?[0-9]{3}" maxLength={9} onBlur={() => void preencherEnderecoPorCep()} onChange={event => { const cep = event.target.value.replace(/\D/g, "").slice(0, 8); setForm(current => ({ ...current, cep: cep.replace(/^(\d{5})(\d)/, "$1-$2") })); setCepStatus(""); }} /></label>
    {([["rua", "Logradouro"], ["numero", "Número (ou S/N)"], ["complemento", "Complemento (opcional)"], ["bairro", "Bairro"], ["cidade", "Cidade"], ["uf", "UF"]] as const).map(([key, label]) =>
      <label key={key}>{label}<input required={key !== "complemento"} maxLength={key === "uf" ? 2 : undefined} pattern={key === "uf" ? "[A-Za-z]{2}" : undefined} value={form[key] ?? ""} onChange={event => setForm(current => ({ ...current, [key]: key === "uf" ? event.target.value.toUpperCase() : event.target.value }))} /></label>
    )}
  </div>
  {cepStatus ? <p role="status">{cepStatus}</p> : null}
</fieldset>
<div className="customer-invoice-upload">
  <label>Fatura da concessionária (obrigatória)
    <input key={invoiceInputKey} accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" required type="file" onChange={event => { setFile(event.target.files?.[0] ?? null); setForm(current => ({ ...current, senhaPdf: "" })); }} />
    <small>Anexe um PDF, JPG ou PNG para cadastrar a primeira UC.</small>
  </label>
  {file ? <button type="button" className="table-action" disabled={saving} onClick={() => { setFile(null); setInvoiceInputKey(key => key + 1); setForm(current => ({ ...current, senhaPdf: "" })); }}>Remover arquivo</button> : null}
  {/\.pdf$/i.test(file?.name ?? "") ? <label>Senha do PDF (se protegido)<input type="password" value={form.senhaPdf ?? ""} onChange={event => setForm(current => ({ ...current, senhaPdf: event.target.value }))} /></label> : null}
</div></> : null}</>
          )}
          {error && <div className="error-message">{error}</div>}
          <button className="submit-operation" disabled={saving}>
            {saving ? "Salvando..." : section === "Clientes" ? (createdClientId ? "Concluir cadastro da UC" : "Cadastrar cliente e UC") : "Confirmar"}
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
  return <div className="generator-brand-page"><section className="subscription-hero"><div><small>IDENTIDADE DO GERADOR</small><h2>Sua marca, tecnologia Andrade Energy</h2><p>Personalize seu ambiente sem perder a segurança e a estrutura da plataforma.</p></div><span>{status.liberada ? "LIBERADA" : status.assinatura || "INDISPONÍVEL"}</span></section><div className="generator-brand-layout"><section className="section-workspace"><span className="section-label">PERSONALIZAÇÃO</span><h2>Identidade visual</h2><form className="commercial-form" onSubmit={save}><label>Nome exibido<input required value={form.nome} onChange={(event)=>setForm({...form,nome:event.target.value})}/></label><label>URL da logo<input placeholder="https://..." value={form.logoUrl} onChange={(event)=>setForm({...form,logoUrl:event.target.value})}/></label><div className="commercial-form-row"><label>Cor principal<input type="color" value={form.corPrimaria} onChange={(event)=>setForm({...form,corPrimaria:event.target.value})}/></label><label>Cor de destaque<input type="color" value={form.corSecundaria} onChange={(event)=>setForm({...form,corSecundaria:event.target.value})}/></label></div><div className="commercial-form-row"><label>E-mail de suporte<input type="email" value={form.emailSuporte} onChange={(event)=>setForm({...form,emailSuporte:event.target.value})}/></label><label>Telefone<input value={form.telefoneSuporte} onChange={(event)=>setForm({...form,telefoneSuporte:event.target.value})}/></label></div><label>Domínio ou site<input placeholder="empresa.com.br" value={form.dominio} onChange={(event)=>setForm({...form,dominio:event.target.value})}/></label><label className="checkbox-field"><input checked={form.ativo} type="checkbox" onChange={(event)=>setForm({...form,ativo:event.target.checked})}/> Usar minha identidade visual</label><button className="primary-action" disabled={!status.liberada || status.saving}>{status.saving ? "Salvando..." : "Salvar identidade"}</button></form>{!status.liberada?<div className="error-message">Disponível para geradores com assinatura ativa ou período de teste vigente.</div>:null}{message?<div className="invite-message">{message}</div>:null}</section><aside className="generator-brand-preview" style={{ background: `linear-gradient(145deg, ${form.corPrimaria}, color-mix(in srgb, ${form.corPrimaria} 72%, #071f18))` }}><small>PRÉVIA DO AMBIENTE</small>{form.logoUrl?<img src={form.logoUrl} alt="Prévia da logo"/>:<b style={{color:form.corSecundaria}}>{(form.nome || "Sua empresa").slice(0,2).toUpperCase()}</b>}<h3>{form.nome || "Sua empresa"}</h3><p>Tecnologia Andrade Energy</p><i style={{background:form.corSecundaria}}/><div className="wf-paper" style={{borderTopColor:form.corSecundaria}}><strong style={{color:form.corPrimaria}}>{form.nome||"Sua empresa"}</strong><small>FATURA • EXEMPLO</small><p>Energia compensada</p><hr/><span>{form.emailSuporte||"Contato de suporte"}</span></div></aside></div></div>;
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
  onSwitchProfile,
  session,
  type,
  onLogout,
  workspace,
  onChangeWorkspace,
}: {
  session: PortalSession;
  type: AccessType;
  onSwitchProfile: (next:AccessType)=>void;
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
  const [showOutages,setShowOutages]=useState(false);
  useEffect(()=>{if(activeSection!=="Operação") setShowOutages(false)},[activeSection]);
  const [rateioVisible, setRateioVisible] = useState(false);
  const [rateioEntry, setRateioEntry] = useState<{period: string; stamp: number} | null>(null);
  const [sectionData, setSectionData] = useState<WebRecord[]>([]);
  const [workspacePlants, setWorkspacePlants] = useState<WebRecord[]>([]);
  const [activePlantId, setActivePlantId] = useState("");
  const [workspacePlantsReady, setWorkspacePlantsReady] = useState(false);
  const [workspacePlantsError, setWorkspacePlantsError] = useState(false);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [sectionError, setSectionError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [invoiceFilter, setInvoiceFilter] = useState<"Todas" | InvoiceGroup>("Todas");
  const [actionOpen, setActionOpen] = useState(false);
  const [manualBillingOpen, setManualBillingOpen] = useState(false);
  const [automaticBillingUnit, setAutomaticBillingUnit] = useState<WebRecord | null>(null);
  const [unitRequestOpen, setUnitRequestOpen] = useState(false);
  const [consumerAutomaticBillingUnit, setConsumerAutomaticBillingUnit] = useState<WebRecord | null>(null);
  const [consumerUnits, setConsumerUnits] = useState<WebRecord[]>([]);
  const [consumerUnitsReady, setConsumerUnitsReady] = useState(false);
  const [consumerUnitsError, setConsumerUnitsError] = useState("");
  const [contractAccessError, setContractAccessError] = useState("");
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [selectedConsumerUnitId, setSelectedConsumerUnitId] = useState("");
  const selectedConsumerUnit = consumerUnits.find(unit => String(unit.id) === selectedConsumerUnitId);
  const [selectedRecord, setSelectedRecord] = useState<WebRecord | null>(null);
  const [sidebarManualMode, setSidebarManualMode] = useState(() => safeRead(localStorage, "andrade_portal_sidebar_pinned") !== "0");
  const enterMenu=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(enterMenu.current),[]);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const sidebarCollapsed = !sidebarManualMode && !sidebarHovered;
  function saveSidebarMode(manual: boolean) {
    setSidebarManualMode(manual);
    setSidebarHovered(false);
    safeWrite(localStorage, "andrade_portal_sidebar_pinned", manual ? "1" : "0");
  }
  const [refreshKey, setRefreshKey] = useState(0);
  const [contractAccessKey, setContractAccessKey] = useState(0);
  const [contractAccess, setContractAccess] = useState<WebRecord[] | null>(null);
  const [walletHome, setWalletHome] = useState<WalletSummary | null>(null);
  const [walletNotice, setWalletNotice] = useState(false);
  const [company, setCompany] = useState<PortalCompany>(DEFAULT_COMPANY);
  const [notifications, setNotifications] = useState<WebRecord[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationCenterRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!notificationsOpen) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !notificationCenterRef.current?.contains(event.target)) setNotificationsOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setNotificationsOpen(false);
      notificationCenterRef.current?.querySelector<HTMLButtonElement>(".notification-bell")?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [notificationsOpen]);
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
        setWorkspacePlantsError(false);
        setActivePlantId((current) => plants.some((plant: WebRecord) => String(plant.id) === current) ? current : "");
        setWorkspacePlantsReady(true);
      })
      .catch(() => setWorkspacePlantsError(true));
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
    setConsumerUnitsReady(false); setConsumerUnitsError("");
    void fetch(`${API_URL}/clientes/minhas-unidades`, { headers: { Authorization: `Bearer ${session.token}` }, signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : Promise.reject())
      .then((payload) => {
        if (controller.signal.aborted) return;
        const units = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
        setConsumerUnits(units);
        setSelectedConsumerUnitId(current => units.some((unit: WebRecord) => String(unit.id) === current) ? current : "");
        const eligible = units.find((unit: WebRecord) => hasAutomaticBillingOwnership(unit, "CLIENTE"));
        setConsumerAutomaticBillingUnit(eligible ?? null);
      })
      .catch(() => { if (!controller.signal.aborted) { setConsumerAutomaticBillingUnit(null); setConsumerUnits([]); setSelectedConsumerUnitId(""); setDashboard(null); setConsumerUnitsError("Não foi possível carregar suas unidades. Tente novamente."); } })
      .finally(() => { if (!controller.signal.aborted) setConsumerUnitsReady(true); });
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
    const controller = new AbortController();
    setContractAccess(null); setContractAccessError("");
    void fetch(`${API_URL}/contratos/acesso/minhas-unidades`, { headers: { Authorization: `Bearer ${session.token}` }, signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json().catch(() => []);
        if (!response.ok) throw new Error(payload?.message ?? "Não foi possível verificar seus contratos.");
        if (!Array.isArray(payload)) throw new Error("Resposta de contratos inválida.");
        if (!controller.signal.aborted) setContractAccess(payload);
      })
      .catch(() => { if (!controller.signal.aborted) setContractAccessError("Não foi possível verificar os contratos. Tente novamente."); });
    return () => controller.abort();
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

  const noticeKey="ae.notice.category."+String(session.usuario?.id);
  const [noticeFilter,filterNotices]=useState(()=>type==="CONSUMIDOR"?safeRead(localStorage,noticeKey)||"":"");
  const [preferredNotice,preferNotice]=useState(()=>safeRead(localStorage,noticeKey)||"");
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
      if (isCommercialWorkspace && ![...commercialPages, "Ajustes comerciais", "Empresas", "Geradores", "Colaboradores", "Aplicativos", "Perfil", "Configurações"].includes(current)) return "Gestão comercial";
      if (!isCommercialWorkspace && [...commercialPages, "Geradores"].includes(current)) return "Visão geral";
      return current;
    });
  }, [isCommercialWorkspace]);

  useEffect(() => {
    if (!session.token) return;
    const headers = { Authorization: `Bearer ${session.token}` };
    if (type === "CONSUMIDOR") {
      const clienteId = session.usuario?.cliente_id ?? session.usuario?.id;
      if (!clienteId || !selectedConsumerUnit?.numero) { setDashboard(null); setDashboardError(""); return; }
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

  useEffect(() => { setAutomaticBillingUnit(null); }, [activeSection, activePlantId, selectedConsumerUnitId, session.token]);

  async function openAutomaticBilling() {
    if (!session.token) return;
    if (type === "CONSUMIDOR") {
      if (consumerAutomaticBillingUnit?.id) {
        setAutomaticBillingUnit(consumerAutomaticBillingUnit);
        return;
      }
      void showAlert("O envio automático fica disponível quando a titularidade das UCs é definida como Consumidor pelo gerador.");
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
      if (!unit?.id) { void showAlert("Cadastre e vincule uma UC recebedora a uma usina antes de configurar o e-mail."); return; }
      setAutomaticBillingUnit(unit);
    } catch (reason) { void showAlert(reason instanceof Error ? reason.message : "Não foi possível abrir a configuração."); }
  }

  useEffect(() => {
    if (activeSection === "Visão geral" || !session.token) return;
    if (type === "CONSUMIDOR" && activeSection === "Minha unidade") {
      setSectionLoading(false);
      setSectionError("");
      return;
    }
    const clientId = session.usuario?.cliente_id ?? session.usuario?.id ?? "";
    const endpoints: Record<string, string> = {
      Usinas: "/usinas",
      Clientes: "/clientes",
      "Unidades consumidoras": "/clientes/unidades",
      Faturas: "/faturas",
      ...(type==="CONSUMIDOR"?{Carteira:"/faturas",Demonstrativos:"/faturas"}:{}),
      Contratos: type === "GERADOR" ? "/contratos" : "",
      Faturamento: "/faturas",
      ...(type==="GERADOR" && !isCommercialWorkspace && !isCollaborator ? {Financeiro:"/faturas",Relatórios:"/faturas"} : {}),
      Operação: "/fechamentos",
      "Contas de luz": "/faturas?categoria=concessionaria",
      Economia: type==="CONSUMIDOR"?"/faturas":`/dashboard/cliente?clienteId=${encodeURIComponent(clientId)}`,
    };
    const endpoint = endpoints[activeSection];
    if (!endpoint) return;
    const plantScoped = type === "GERADOR" && !isCommercialWorkspace && ["Clientes", "Unidades consumidoras", "Faturas", "Contratos", "Faturamento","Financeiro","Relatórios"].includes(activeSection);
    if (plantScoped && !workspacePlantsReady) return;
    if (plantScoped && !activePlantId) { setSectionData([]); setSectionError("Selecione ou cadastre uma usina para ver os registros."); return; }
    setSectionLoading(true);
    setSectionData([]);
    setSectionError("");
    const baseScopedEndpoint = plantScoped
      ? `${endpoint}${endpoint.includes("?") ? "&" : "?"}usinaId=${encodeURIComponent(activePlantId)}` : endpoint;
    const consumerScoped = type === "CONSUMIDOR" && ["Faturas", "Financeiro", "Contas de luz", "Economia","Carteira","Demonstrativos"].includes(activeSection);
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
          : activeSection === "Unidades consumidoras" && type === "GERADOR"
            ? rawRecords.map((item: WebRecord) => {
                const client = Array.isArray(item.clientes) ? item.clientes[0] : item.clientes;
                const name = (client as WebRecord | undefined)?.nome;
                return { ...item, unit_client: typeof name === "string" && name.trim() ? name : "Cliente não identificado" };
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
  const consumerReading = useConsumerReading(API_URL, session.token ?? "", type === "CONSUMIDOR" && !contractOnboardingBlocked ? selectedConsumerUnit ?? null : null);
  const permissionBySection: Record<string, string> = { Usinas: "usinas", Clientes: "clientes", "Unidades consumidoras": "unidades", Contratos: "contratos", Faturas: "faturas", Operação: "operacao", Geradores: "geradores" };
  const hasSectionPermission = (section: string) => !isCollaborator || !permissionBySection[section] || session.usuario?.permissoes?.[permissionBySection[section]] !== false;
  const management = type === "GERADOR" && !isCommercialWorkspace;
  const [favorites,setFavorites]=useState<string[]>(()=>{try{const list=JSON.parse(localStorage.getItem("ae.fav."+String(session.usuario?.id))||"[]");return Array.isArray(list)?list:[]}catch{return []}});
  const [dark,setDark]=useState(()=>safeRead(localStorage,"ae.dark."+String(session.usuario?.id))==="1");
  const [drawer,setDrawer]=useState(false);
  const [overlay,setOverlay]=useState<"menu"|"support"|null>(null);
  const [cards,setCards]=useState(()=>window.matchMedia("(max-width: 820px)").matches);
  const [masked,setMasked]=useState(false);
  const [advanced,setAdvanced]=useState(false);
  const toggleTheme=()=>{safeWrite(localStorage,"ae.dark."+String(session.usuario?.id),dark?"0":"1");setDark(!dark)};
  useEffect(()=>{setOverlay(null);setAdvanced(false)},[activeSection,activePlantId,selectedConsumerUnitId]);
  const foldKey="ae.groups."+String(session.usuario?.id ?? "");
  const [hoverFold,setHoverFold]=useState<string[]>([]);
  const [folded,setFolded] = useState<string[]>(()=>{try{const v=JSON.parse(localStorage.getItem(foldKey)||"[]");return Array.isArray(v)?v:[]}catch{return []}});
  useEffect(()=>{try{localStorage.setItem(foldKey,JSON.stringify(folded))}catch{}},[foldKey,folded]);
  const [extras,setExtras]=useState<{scope:string;units?:WebRecord[];invoices?:WebRecord[]}>({scope:""});
  const extraScope=JSON.stringify([activePlantId,activeSection,refreshKey,session.usuario?.id]);
  const withUnits=management&&activeSection==="Clientes"&&hasSectionPermission("Unidades consumidoras");
  const withInvoices=management&&["Clientes","Unidades consumidoras"].includes(activeSection)&&hasSectionPermission("Faturas");
  useEffect(()=>{
    setExtras({scope:extraScope});
    if(!activePlantId||!workspacePlantsReady||!session.token||contractOnboardingBlocked)return;
    const controller=new AbortController();
    async function loadRelated(path:string,key:"units"|"invoices"){
      try{
        const response=await fetch(API_URL+path+"?usinaId="+encodeURIComponent(activePlantId),{headers:{Authorization:"Bearer "+session.token},signal:controller.signal});
        if(!response.ok)return;
        const data=await response.json();
        const rows=data?.items??data?.data??data;
        if(Array.isArray(rows)&&!controller.signal.aborted)setExtras(old=>({...old,[key]:rows}));
      }catch{/* A coluna permanece indisponível quando a consulta falha. */}
    }
    if(withUnits)void loadRelated("/clientes/unidades","units");
    if(withInvoices)void loadRelated("/faturas","invoices");
    return ()=>controller.abort();
  },[extraScope,activePlantId,workspacePlantsReady,session.token,withUnits,withInvoices,contractOnboardingBlocked]);
  const [due,setDue]=useState("");
  const collapsedGroups=sidebarManualMode||drawer?folded:hoverFold;
  const changeGroups=sidebarManualMode||drawer?setFolded:setHoverFold;
  useEffect(()=>{if(type==="CONSUMIDOR"){setSearchQuery("");setInvoiceFilter("Todas");setDue("");setFilter("");setPage(0);setSelectedRecord(null)}},[selectedConsumerUnitId,type]);
  const [filter,setFilter]=useState("");
  const [sort,setSort]=useState({field:"",dir:1});
  const [page,setPage]=useState(0);
  const filterMemory=useRef(new Map<string,{due:string;filter:string;sort:typeof sort}>())
  const tableScope=JSON.stringify([type,session.usuario?.id,activePlantId,selectedConsumerUnitId,activeSection])
  useEffect(()=>{
    setDrawer(false)
    const prior=filterMemory.current.get(tableScope)
    setDue(prior?.due??"")
    setFilter(prior?.filter??"")
    setSort(prior?.sort??{field:"",dir:1})
  },[tableScope])
  useEffect(()=>{filterMemory.current.set(tableScope,{due,filter,sort})},[tableScope,due,filter,sort])
  useEffect(()=>setPage(0),[due,filter,activePlantId,activeSection,searchQuery,invoiceFilter,sort]);

  useEffect(()=>{
    const dismiss=(event:Event)=>{
      document.querySelectorAll<HTMLDetailsElement>(".ae-pop[open]").forEach(menu=>{
        if(!(event.target instanceof Node && menu.contains(event.target)) || (event.target instanceof Element && event.target.closest("button")) || event.type==="keydown") menu.open=false;
      });
    };
    const keys=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){dismiss(e);setDrawer(false)}
      if(!document.querySelector("dialog[open]") && (e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="k"){
        e.preventDefault(); dismiss(e);
        const box=document.querySelector<HTMLInputElement>(".portal-global-search input"); if(box?.offsetWidth)box.focus();else setOverlay("menu");
      }
    };
    document.addEventListener("click",dismiss,true);
    document.addEventListener("keydown",keys);
    return ()=>{document.removeEventListener("click",dismiss,true);document.removeEventListener("keydown",keys)};
  },[management]);
  const clientMode=type==="CONSUMIDOR"
  const menuGroups = (isCommercialWorkspace ? [
    {label:"Visão geral",items:["Gestão comercial","Monitoramento"]},
    ...(!isCollaborator ? [{label:"Financeiro",items:["Pagamentos","Transferências"]},
      {label:"Contratação",items:["Assinaturas","Nova assinatura","Planos"]}] : []),
    {label:"Gestão",items:["Empresas","Geradores",...(canManageTeam?["Colaboradores"]:[])]},
    {label:"Administração",items:["Ajustes comerciais",...(session.usuario?.perfil==="ADMIN"?["Cotas de serviços"]:[]),"Alternar ambiente"]}
  ]:management?[
    {label:"Início",items:["Visão geral"]},
    {label:"Gestão",items:["Clientes","Unidades consumidoras","Contratos"]},
    {label:"Operação",items:["Operação",...(hasSectionPermission("Operação")?[...(!isCollaborator&&hasSectionPermission("Unidades consumidoras")?["Leituras"]:[]),"Rateio"]:[]),...(!isCollaborator?["Faturamento"]:[])]},
    {label:"Financeiro",items:["Faturas",...(!isCollaborator?["Financeiro","Carteira","Relatórios"]:[])]},
    {label:"Empresa",items:[...(canManageTeam?["Colaboradores"]:[]),...(!isCollaborator?["Minha marca","Meu plano"]:[])]},
    {label:"Administração",items:session.usuario?.perfil==="ADMIN"?["Cotas de serviços","Alternar ambiente"]:[]}
  ]:[
    {label:"Início",items:["Visão geral"]},
    {label:"Minha energia",items:["Minha unidade",...(consumerReading.eligible?["Autoleitura"]:[]),"Economia"]},
    {label:"Financeiro",items:["Faturas","Carteira","Histórico"]},
    {label:"Documentos",items:["Contratos","Demonstrativos"]},
    {label:"Atendimento",items:[...(eligibleOutage(selectedConsumerUnit)?["Falta de energia"]:[]),"Solicitações","Suporte"]}
  ]).map(g=>({...g,items:g.items.filter(i=>hasSectionPermission(i)&&(!contractOnboardingBlocked||i==="Contratos"))}))
  const menuItems=menuGroups.flatMap(g=>g.items).filter(i=>i!=="Alternar ambiente")
  const globalSearchOptions=[...menuItems,"Perfil","Aplicativos","Configurações"]
  const solarSections=contractOnboardingBlocked?["Contratos","Perfil","Configurações"]:[...globalSearchOptions,...(clientMode?["Contas de luz"]:[]),...(management&&hasSectionPermission("Usinas")?["Usinas"]:[])]
  const activeMenu=activeSection==="Operação"&&rateioVisible?"Rateio":activeSection==="Contas de luz"?"Faturas":clientMode&&activeSection==="Faturas"&&invoiceFilter==="Pagas"?"Histórico":activeSection
  const [preferencesOpen,setPreferencesOpen]=useState(false)
  const [jump,setJump]=useState("")
  useEffect(()=>{
    if(!jump)return
    const focus=()=>{
      const el=document.getElementById(jump)
      if(!el)return false
      el.focus({preventScroll:true});el.scrollIntoView({block:"start"});setJump("");return true
    }
    if(focus())return
    const observer=new MutationObserver(()=>{if(focus())observer.disconnect()})
    observer.observe(document.body,{childList:true,subtree:true})
    const timer=setTimeout(()=>{observer.disconnect();setJump("")},8000)
    return ()=>{clearTimeout(timer);observer.disconnect()}
  },[jump,activeSection])
  const scope=clientMode?selectedConsumerUnit?.numero:activePlantId
  const [lateBadge,setLateBadge]=useState({scope:"",count:0})
  const badgeScope=JSON.stringify([type,scope,session.usuario?.id])
  useEffect(()=>{
    if(!scope||isCommercialWorkspace||contractOnboardingBlocked||!hasSectionPermission("Faturas")||!session.token)return
    const abort=new AbortController()
    const endpoint=API_URL+"/faturas?"+(clientMode?"uc":"usinaId")+"="+encodeURIComponent(String(scope))
    const update=(records:WebRecord[])=>{if(!abort.signal.aborted)setLateBadge({scope:badgeScope,count:records.filter(row=>invoiceGroup(row)==="Vencidas").length})}
    if(activeSection==="Faturas"){
      if(!sectionLoading&&!sectionError)update(sectionData)
    }else{
      void fetch(endpoint,{headers:{Authorization:"Bearer "+session.token},signal:abort.signal})
        .then(r=>r.ok?r.json():null).then(data=>{const list=data?.data??data?.items??data;if(Array.isArray(list))update(list)}).catch(()=>{})
    }
    return ()=>abort.abort()
  },[badgeScope,session.token,contractOnboardingBlocked,isCommercialWorkspace,activeSection==="Faturas",activeSection==="Faturas"?sectionData:null,sectionLoading&&activeSection==="Faturas",refreshKey])
  function indicator(item:string){
    const n=item==="Faturas"&&lateBadge.scope===badgeScope?lateBadge.count:item==="Contratos"&&clientMode?contractAccess?.filter(u=>!u.liberado&&u.contratoId).length:item==="Autoleitura"&&consumerReading.acesso.permitido?"Aberta":null
    return n?<em className="menu-counter" data-for={item}>{n}</em>:null
  }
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
    if (flow.mode === "meterReading") {
      if (type !== "CONSUMIDOR" || selectedConsumerUnit?.status !== "ATIVA" || selectedConsumerUnit.autoleitura_rural_ativa !== true) {
        return "A unidade selecionada precisa estar ativa e habilitada para autoleitura.";
      }
      setSelectedRecord(null);
      setActiveSection("Minha unidade");
      return "Abri Minha unidade, onde você pode informar a leitura do medidor.";
    }
    if (flow.mode === "unitRequest" && type === "CONSUMIDOR") {
      setUnitRequestOpen(true);
      return "Abri o formulário de solicitação de nova UC.";
    }
    if (flow.selection) {
      const rows = flow.selection.kind === "plant" ? workspacePlants : consumerUnits;
      const id = findSolarSelection(rows, flow.selection.kind, flow.selection.value);
      if (!id) throw new Error("Não encontrei uma única UC/usina com esse identificador no seu acesso. Use o seletor do portal.");
      setSelectedRecord(null);
      if (flow.selection.kind === "plant") setActivePlantId(id); else setSelectedConsumerUnitId(id);
      return "Seleção atualizada. As próximas consultas usarão a unidade escolhida.";
    }
    if (flow.mode === "rateio") {
      if (!activePlantId) throw new Error("Selecione a usina para abrir o rateio.");
      setSelectedRecord(null);
      setRateioVisible(true);setRateioEntry({ period: "", stamp: Date.now() });
      setActiveSection("Operação");
      return "Abri o Rateio mensal da usina selecionada.";
    }
    selectGlobalSearch(flow.section);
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
    ? ["Visão geral","Clientes","Operação","Faturas"]
    : ["Visão geral","Economia","Faturas","Minha unidade"];
  const mobileTabs = mobileTabsBase.filter(item=>solarSections.includes(item));
  const sidebarIcons: Record<string, ReactNode> = {
    "Visão geral": <SidebarIcon name="home" />, Clientes: <SidebarIcon name="users" />,
    "Unidades consumidoras": <SidebarIcon name="bolt" />, Operação: <SidebarIcon name="tools" />,
    Faturas: <SidebarIcon name="receipt" />, "Contas de luz": <SidebarIcon name="file" />,
    Contratos: <SidebarIcon name="contract" />, Faturamento: <SidebarIcon name="receipt" />, Financeiro: <SidebarIcon name="wallet" />,
    Carteira: <SidebarIcon name="card" />, Colaboradores: <SidebarIcon name="team" />,
    Aplicativos: <SidebarIcon name="apps" />, Configurações: <SidebarIcon name="settings" />,
    Geradores: <SidebarIcon name="sun" />, Empresas: <SidebarIcon name="building" />,
    "Ajustes comerciais":<Settings/>, Monitoramento:<Activity/>, Pagamentos:<ReceiptText/>, Transferências:<ArrowLeftRight/>,
    Assinaturas:<FileText/>, "Nova assinatura":<FilePlus2/>, Planos:<Gem/>,
    "Gestão comercial": <SidebarIcon name="briefcase" />, "Meu plano": <SidebarIcon name="tag" />,
    "Minha marca": <SidebarIcon name="sparkles" />, "Alternar ambiente": <SidebarIcon name="switch" />,
    "Cotas de serviços": <SidebarIcon name="chart" />, Perfil: <SidebarIcon name="person" />,
    Economia: <SidebarIcon name="chart" />, "Minha unidade": <SidebarIcon name="bolt" />,
    Usinas: <SidebarIcon name="sun" />,
    Leituras:<ScanLine/>,Rateio:<ChartPie/>,Relatórios:<ChartNoAxesCombined/>,Autoleitura:<ScanLine/>,Histórico:<FileClock/>,
    Demonstrativos:<FileText/>,Solicitações:<MessagesSquare/>,"Falta de energia":<Unplug/>,Suporte:<LifeBuoy/>,
  };
  function selectGlobalSearch(target: string) {
    setJump("")
    if(isCommercialWorkspace && commercialPages.includes(target) && !menuItems.includes(target)) return;
    if(target==="Configurações"){setOverlay(null);setDrawer(false);if(clientMode)setPreferencesOpen(true);else setNotificationsOpen(true);return}
    if(target==="Suporte"){setDrawer(false);setOverlay("support");return}
    if(target==="Segurança e senha"||target==="Solicitações"){
      setJump(target==="Solicitações"?"conta-pedidos":"conta-seguranca");target="Perfil"
    }
    if(target==="Rateio"){
      if(!management||!hasSectionPermission("Operação"))return
      setDrawer(false);setOverlay(null);setSelectedRecord(null);setSearchQuery("")
      setRateioVisible(true);setRateioEntry({period:hojeBrasilia().slice(0,7),stamp:Date.now()});setActiveSection("Operação");return
    }
    if(target==="Histórico"){setInvoiceFilter("Pagas");setFilter("");setDue("");filterMemory.current.delete(JSON.stringify([type,session.usuario?.id,activePlantId,selectedConsumerUnitId,"Faturas"]));target="Faturas"}
    else if(target==="Faturas")setInvoiceFilter("Todas")

    if(target==="Carteira")setWalletNotice(false)
    setSelectedRecord(null);
    setDrawer(false); setOverlay(null); if(target==="Operação"){setRateioEntry(null);setRateioVisible(false)}
    setActiveSection(target);
    setSearchQuery("");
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
      ...(withUnits?[["unit_count","UCs"]] as [string,string][]:[]),
      ...(withInvoices?[["late_count","Faturas vencidas"]] as [string,string][]:[]),
      ["status", "Status"],
    ],
    "Unidades consumidoras": [
      ["numero", "Número da UC"],
      ["unit_client", "Cliente"],
      ...(management ? [["apelido","Apelido"] as [string,string]] : []),
      ...(withInvoices?[["energy_month","Referência"],["energy_used","Consumo (kWh)"],["energy_credit","Saldo (kWh)"]] as [string,string][]:[]),
      ["distribuidora", "Distribuidora"],
      ["status", "Status"],
    ],
    Faturas: [
      ...(management ? [["invoice_client","Cliente"],["numero_instalacao","UC"]] as [string,string][] : []),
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
        ["vigencia_fim","Fim da vigência"],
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
  const related=extras.scope===extraScope?extras:undefined;
  const recordsForSection = (withUnits||withInvoices)?sectionData.map(row=>{
    if(activeSection==="Clientes"){
      const belongs=(r:WebRecord)=>!!row.id&&r.cliente_id===row.id;
      return {...row,unit_count:related?.units?.filter(belongs).length,late_count:related?.invoices?.filter(r=>belongs(r)&&invoiceGroup(r)==="Vencidas").length} as WebRecord;
    }
    const latest=related?.invoices?.filter(r=>(r.unidade_consumidora_id?r.unidade_consumidora_id===row.id:!!row.numero&&String(r.numero_instalacao)===String(row.numero))&&invoicePeriod(r.referencia)&&invoicePeriod(r.referencia)<=hojeBrasilia().slice(0,7)&&invoiceGroup(r)!=="Outras"&&!/^(ANEXADA|CADASTRO|EXCLUIDA)$/i.test(String(r.status))).sort((a,b)=>invoicePeriod(b.referencia).localeCompare(invoicePeriod(a.referencia)))[0];
    return {...row,energy_month:latest?brMonth(invoicePeriod(latest.referencia)):undefined,energy_used:latest?.consumo_kwh??latest?.consumo,energy_credit:latest?.saldo_atual} as WebRecord;
  }):management && activeSection==="Faturas" ? sectionData.map(item=>{const c=Array.isArray(item.clientes)?item.clientes[0]:item.clientes;return {...item,invoice_client:(c as WebRecord)?.nome ?? item.titular ?? "—",invoice_document:(c as WebRecord)?.cpf_cnpj ?? (c as WebRecord)?.cpf ?? (c as WebRecord)?.cnpj} as WebRecord}) : type === "CONSUMIDOR" && activeSection === "Minha unidade"
    ? (selectedConsumerUnit ? [selectedConsumerUnit] : [])
    : sectionData;
  const tableMode=(type==="CONSUMIDOR"&&activeSection==="Faturas")||management && ["Faturas","Clientes","Unidades consumidoras","Contratos"].includes(activeSection);
  const category=(item:WebRecord)=>String(activeSection==="Faturas" ? invoicePeriod(item.referencia) : item.contract_status ?? item.status ?? "");
  const filters=tableMode ? [...new Set(recordsForSection.map(category).filter(Boolean))].sort().reverse():[];
  const searchedData = recordsForSection.filter(item=>!tableMode||activeSection!=="Faturas"||!due||String(item.vencimento??"").slice(0,7)===due).filter(item=>!tableMode||!filter||category(item)===filter).filter(
    (item) =>
       !searchQuery.trim() ||
      (activeSection==="Faturas" && /^\d[\d.\/ -]*$/.test(searchQuery.trim()) && [item.invoice_document,item.cpf,item.cnpj,item.numero_instalacao].some(value=>String(value??"").replace(/\D/g,"").includes(searchQuery.replace(/\D/g,"")))) ||
      (activeSection==="Faturas" && brMonth(invoicePeriod(item.referencia)).includes(searchQuery.trim())) ||
      Object.values(item).some((value) =>
        String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR")
          .includes(searchQuery.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR")),
      ),
  );
  const matchesTable = activeSection === "Faturas" && invoiceFilter !== "Todas" ? searchedData.filter(item => invoiceGroup(item) === invoiceFilter) : searchedData;
  const field=sort.field || (activeSection==="Faturas"?"referencia":"");
  const order=sort.field?sort.dir:-1;
  const valueOf=(row:WebRecord,k:string)=> k==="referencia"?invoicePeriod(row[k]) : k==="valor_total_unificado"?Number(row[k]??row.valor_total??0):k==="status" && activeSection==="Faturas"?invoiceGroup(row):String(row[k]??"");
  const visibleData=tableMode && field ? [...matchesTable].sort((a,b)=>{
    const x=valueOf(a,field),y=valueOf(b,field);
    return order*(typeof x==="number" && typeof y==="number"?x-y:String(x).localeCompare(String(y),"pt-BR",{numeric:true}));
  }):matchesTable;
  const lastPage=Math.max(0,Math.ceil(visibleData.length/15)-1);
  const currentPage=Math.min(page,lastPage);
  const shownRows=tableMode?visibleData.slice(currentPage*15,currentPage*15+15):visibleData;
  // Clientes, UCs e contratos do gerador abrem num painel lateral sobre a lista, que continua com os filtros.
  const listWithPanel = management && ["Clientes", "Unidades consumidoras", "Contratos"].includes(activeSection);
  const canCreate =
    type === "GERADOR" &&
    ["Usinas", "Clientes", "Faturas", "Financeiro"].includes(activeSection) &&
    hasSectionPermission(activeSection) && !(isCollaborator && activeSection === "Financeiro");
  const profileAppIcon = type === "CONSUMIDOR" ? consumerAppIcon : generatorAppIcon;
  const usesCustomLogo = Boolean(company.logo_url);
  async function deleteRecord(item: WebRecord) {
    if(type==="CONSUMIDOR")return;
    if (
      !session.token ||
      !item.id ||
      !await askConfirm("Confirma a exclusão deste registro?")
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
      void showAlert(data.message ?? "Não foi possível excluir.");
      return;
    }
    setRefreshKey((value) => value + 1);
  }
  if (type === "GERADOR" && !isCommercialWorkspace && !activePlantId && (!workspacePlantsReady || workspacePlants.length > 0)) {
    return <main className="admin-workspace-page entry-page plant-picker" data-dark={dark}>
      <EntryTheme dark={dark} toggle={toggleTheme}/>
      <section className="admin-workspace-hero">
        <img src={profileAppIcon} alt="" width="64" height="64" />
        <h1>Escolha uma usina</h1>
        <p>Selecione a usina para ver seus clientes, faturas e operação.</p>
      </section>
      {workspacePlantsError ? <div role="alert"><p>Não foi possível carregar suas usinas.</p><button onClick={() => { setWorkspacePlantsError(false); setRefreshKey(value => value + 1); }}>Tentar novamente</button></div>
        : !workspacePlantsReady ? <p role="status">Carregando usinas…</p>
        : <section className="plant-picker-grid" aria-label="Suas usinas">
          <SearchPicker storageKey={"ae.picker.workspacePlants."+String(session.usuario?.id)} rows={workspacePlants} label="Buscar por usina, cidade ou instalação">{plant => {
            const inactive = /^INATIV[AO]$/i.test(String(plant.status ?? ""));
            const generation = (value: unknown) => typeof value === "number" && Number.isFinite(value)
              ? value.toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + " kWh" : "Indisponível";
            const closing = plant.fechamento_atual as WebRecord | undefined;
            return <button type="button" className="plant-picker-card" key={String(plant.id)} onClick={() => {
              setActivePlantId(String(plant.id));
              setSelectedRecord(null);
              setActiveSection("Visão geral");
            }}>
              <PlantWeatherWeb apiUrl={API_URL} token={session.token} plantId={String(plant.id)} userId={String(session.usuario?.id ?? "")} name={String(plant.nome ?? "Usina")} pickerFallback={plantPickerCover}>
                <span className="plant-picker-status">{inactive ? "Inativa" : plant.status === "ATIVA" ? "Em operação" : "Cadastrada"}</span>
                <span className="plant-picker-generation"><small>Geração nesta competência</small><strong>{generation(closing?.energia_gerada)}</strong></span>
                <span className="plant-picker-metrics">
                  <span><small>Média mensal</small><strong>{generation(plant.producao_media_12_meses)}</strong></span>
                  <span><small>Acumulada</small><strong>{generation(plant.geracao_total)}</strong></span>
                </span>
              </PlantWeatherWeb>
              <span className="plant-picker-body">
                <span className="plant-picker-identity">
                  <img src={profileAppIcon} alt="" width="48" height="48" />
                  <span><small>Usina geradora</small><strong>{String(plant.nome ?? "Usina")}</strong></span>
                </span>
                {plant.numero_instalacao ? <span>Instalação {String(plant.numero_instalacao)}</span> : null}
                {plant.distribuidora ? <span>{String(plant.distribuidora)}</span> : null}
                {readableAddress(plant.endereco) ? <span>{readableAddress(plant.endereco)}</span> : null}
                <span className="plant-picker-action">Acessar gestão da usina <span aria-hidden="true">→</span></span>
              </span>
            </button>;
          }}</SearchPicker>
        </section>}
      <div className="row-actions">{session.usuario?.perfil === "ADMIN" ? <button onClick={() => onChangeWorkspace(null)}>Trocar ambiente</button> : null}<button onClick={onLogout}>Sair</button></div>
    </main>;
  }
  if (type === "CONSUMIDOR" && (unitPickerOpen || !consumerUnitsReady || consumerUnitsError || (!selectedConsumerUnit && consumerUnits.length > 0))) {
    return <main className="admin-workspace-page entry-page plant-picker consumer-unit-picker-page" data-dark={dark}>
      <EntryTheme dark={dark} toggle={toggleTheme}/>
      <section className="admin-workspace-hero">
        <img src={profileAppIcon} alt="" width="64" height="64" />
        <h1>Escolha uma unidade</h1>
        <p>Selecione a UC para consultar suas faturas, consumo e economia.</p>
      </section>
      {!consumerUnitsReady ? <p role="status">Consultando suas unidades…</p> : null}
      {consumerUnitsError ? <div role="alert">
        <p>{consumerUnitsError}</p>
        <button type="button" className="secondary-action" onClick={() => setRefreshKey(key => key + 1)}>Tentar novamente</button>
      </div> : null}
      <section className="plant-picker-grid" aria-label="Suas unidades consumidoras">
        <SearchPicker storageKey={"ae.picker.consumerUnits."+String(session.usuario?.id)} rows={consumerUnits} label="Buscar por UC, apelido ou titular">{unit => {
          const id = String(unit.id);
          const access = contractAccess?.find(item => String(item.id) === id);
          const awaitingContract = access?.liberado === false && !access.contratoId;
          const nome = String(unit.apelido || `UC ${unit.numero}`);
          const consumoMedio = Number(unit.consumo_medio_kwh);
          const status = awaitingContract ? "Contrato em preparação"
            : access?.liberado === false ? "Contrato pendente"
            : id === selectedConsumerUnitId ? "Unidade atual"
            : unit.status === "ATIVA" ? "Ativa" : String(unit.status ?? "Cadastrada").toLowerCase().replaceAll("_", " ");
          return <button key={id} type="button" className="plant-picker-card consumer-unit-picker-card" disabled={awaitingContract} onClick={() => {
            if (id !== selectedConsumerUnitId) setDashboard(null);
            setSelectedConsumerUnitId(id);
            setSelectedRecord(null);
            setActiveSection(access?.liberado === false ? "Contratos" : "Visão geral");
            setUnitPickerOpen(false);
            window.scrollTo(0, 0);
          }}>
            <span className="plant-picker-cover consumer-unit-cover">
              <span className="plant-picker-status">{status}</span>
              <span className="plant-picker-generation">
                <small>Unidade consumidora</small>
                <strong>UC {String(unit.numero)}</strong>
              </span>
              <span className="plant-picker-metrics">
                {unit.distribuidora ? <span><small>Concessionária</small><strong>{String(unit.distribuidora)}</strong></span> : null}
                {Number.isFinite(consumoMedio) && consumoMedio > 0 ? <span><small>Consumo médio</small><strong>{consumoMedio.toLocaleString("pt-BR")} kWh</strong></span> : null}
              </span>
            </span>
            <span className="plant-picker-body">{access?.liberado!==false&&unit.numero&&session.token?<UnitSummary number={String(unit.numero)} token={session.token} api={API_URL}/>:null}
              <span className="plant-picker-identity">
                <img src={profileAppIcon} alt="" width="48" height="48" />
                <span><small>Portal do consumidor</small><strong>{nome}</strong></span>
              </span>
              {readableAddress(unit.endereco) ? <span>{readableAddress(unit.endereco)}</span> : null}
              <span className="plant-picker-action">
                {awaitingContract ? "Aguardando contrato" : access?.liberado === false ? "Abrir contrato" : "Acessar unidade"}
                {!awaitingContract ? <span aria-hidden="true">→</span> : null}
              </span>
            </span>
          </button>;
        }}</SearchPicker>
      </section>
      <div className="row-actions">
        {selectedConsumerUnit
          ? <button type="button" onClick={() => setUnitPickerOpen(false)}>← Voltar</button>
          : <button type="button" onClick={onLogout}>Sair</button>}
      </div>
    </main>;
  }
  return (
    <main data-palette={management||clientMode||isCommercialWorkspace} data-area={activeSection} data-mask={masked} className={`portal-home nova-portal${management ? " ae-management"+(dark?" ae-dark":"")+(drawer?" ae-drawer":"") : type==="CONSUMIDOR"?" cx-client"+(dark?" cx-dark":""):isCommercialWorkspace&&dark?" commercial-dark":""}${sidebarCollapsed ? " sidebar-collapsed" : sidebarManualMode ? " sidebar-pinned" : ""}`} style={{ "--brand-primary": brandColor(company.cor_primaria, DEFAULT_COMPANY.cor_primaria), "--brand-secondary": brandColor(company.cor_secundaria, DEFAULT_COMPANY.cor_secundaria) } as CSSProperties}>
      {preferencesOpen&&<PortalDialog title="Preferências de notificações" close={()=>setPreferencesOpen(false)}>
        <label className="nav-preferences">Categoria inicial no sino
          <select value={preferredNotice} onChange={e=>{preferNotice(e.target.value);filterNotices(e.target.value);safeWrite(localStorage,noticeKey,e.target.value)}}>
            <option value="">Todas</option>{["Pagamentos","Leituras","Contratos","Avisos"].map(n=><option key={n}>{n}</option>)}
          </select>
        </label>
        <p>Essa escolha altera a lista que aparece ao abrir o sino. O envio de avisos permanece igual.</p>
        <button onClick={()=>{setPreferencesOpen(false);setNotificationsOpen(true)}}>Ver notificações</button>
      </PortalDialog>}
      {overlay && <PortalDialog title={overlay==="menu"?"Navegação":"Atendimento"} close={()=>setOverlay(null)}>
        {overlay==="menu" ? <>
        {menuGroups.map(group=>{const items=group.items.filter(i=>i==="Alternar ambiente"||solarSections.includes(i));return items.length?<section key={group.label}><h3>{group.label}</h3>
          {items.map(i=><button key={i} aria-current={i===activeMenu?"page":undefined} onClick={()=>{setOverlay(null); if(i==="Alternar ambiente")onChangeWorkspace(null);else selectGlobalSearch(i)}}>{sidebarIcons[i]} {portalSectionLabel(type,i)}{indicator(i)}</button>)}
        </section>:null})}
        <section><h3>Conta</h3>
          <button onClick={()=>selectGlobalSearch("Perfil")}><UserRound size={18}/>Perfil e segurança</button>
          <button onClick={()=>selectGlobalSearch("Configurações")}><Bell size={18}/>Notificações</button>
          <button onClick={()=>{setOverlay(null);window.dispatchEvent(new Event("andrade-solar-settings"))}}><Bot size={18}/>Configurações da Solar</button>
          {!contractOnboardingBlocked&&<button onClick={()=>selectGlobalSearch("Aplicativos")}><Smartphone size={18}/>Aplicativos</button>}
          {(management||type==="CONSUMIDOR"||isCommercialWorkspace)&&<button onClick={toggleTheme}><ToolIcon name={dark?"sun":"moon"}/>{dark?"Modo claro":"Modo escuro"}</button>}
          <button onClick={()=>setOverlay("support")}><ToolIcon name="help"/>Atendimento</button>
          <button onClick={onLogout}>Sair</button></section></> :
        <><p>Escolha o que precisa resolver.</p><section>
          {([["Faturas","Consultar fatura e segunda via"],["Minha unidade","Autoleitura e dados da unidade"],["Economia","Entender minha economia"],["Operação","Operação e interrupções"],["Contratos","Consultar contratos"],["Perfil","Atualizar meu cadastro"]]).filter(([i])=>solarSections.includes(i)).map(([i,label])=><button key={i} onClick={()=>selectGlobalSearch(i)}>{sidebarIcons[i]}{label}</button>)}
        </section><a href={"mailto:"+(company.email_suporte||DEFAULT_COMPANY.email_suporte)}>Falar com o suporte por e-mail</a></>}
      </PortalDialog>}
      <header className="portal-topbar">
        {(management || clientMode || isCommercialWorkspace) && (
          <div className="ph-tabs" role="group" aria-label="Perfil de acesso">
            <button type="button" aria-pressed={type === "GERADOR"} onClick={() => type !== "GERADOR" && onSwitchProfile("GERADOR")}>
              <Sun size={20}/>Gerador
            </button>
            <button type="button" aria-pressed={type === "CONSUMIDOR"} onClick={() => type !== "CONSUMIDOR" && onSwitchProfile("CONSUMIDOR")}>
              <ProfileHouse size={20}/>Consumidor
            </button>
          </div>
        )}
        <div className="topbar-brand">
          {management && <button type="button" className="ae-hamb" aria-label="Menu de navegação" aria-expanded={overlay==="menu"} aria-haspopup="dialog" onClick={()=>setOverlay("menu")}><ToolIcon name="more"/></button>}
          <span className={`profile-brand-mark${usesCustomLogo ? " custom" : ""}`}>
            <img src={company.logo_url || defaultBrandLogo} alt={`Logo ${company.nome}`} />
          </span>
          {management ? <strong>Portal de Gestão</strong> : <span><strong>{company.nome}</strong><small>{isCommercialWorkspace ? "Gestão comercial" : type === "GERADOR" ? "Gestão de energia" : "Portal do consumidor"}</small></span>}
        </div>
        <PortalSearch options={globalSearchOptions.filter(i=>solarSections.includes(i))} onSelect={selectGlobalSearch}
          searchable={management?["Clientes","Unidades consumidoras","Faturas","Contratos"]:type==="CONSUMIDOR"?["Faturas"]:[]}
          onQuery={(area,q)=>{filterMemory.current.delete(JSON.stringify([type,session.usuario?.id,activePlantId,selectedConsumerUnitId,area]));selectGlobalSearch(area);setSearchQuery(q);setInvoiceFilter("Todas");setFilter("");setDue("");setPage(0)}}/>
        {management && (activePlantId || !isCollaborator) ? <details className="ae-pop ae-plant">
          <summary><SidebarIcon name="sun"/><span>{String(workspacePlants.find(p=>String(p.id)===activePlantId)?.nome || "Usinas")}</span></summary>
          <div>        {type === "GERADOR" && !isCommercialWorkspace && !isCollaborator && (workspacePlantsReady || workspacePlantsError) ? <button type="button" className="portal-plant-manage" onClick={() => { if (workspacePlantsError) { window.location.reload(); return; } setActiveSection("Usinas"); setSelectedRecord(workspacePlants.find((plant) => String(plant.id) === activePlantId) ?? null); }}>{workspacePlantsError ? "Falha ao carregar usinas · Tentar novamente" : activePlantId ? "Editar usina" : "Cadastrar usina"}</button> : null}
        {type === "GERADOR" && !isCommercialWorkspace && activePlantId ? <button type="button" className="portal-plant-manage" onClick={() => setActivePlantId("")}>Trocar usina</button> : null}
</div>
        </details> : null}
        <div className="topbar-actions">
          {(management||clientMode||isCommercialWorkspace)&&<button className="ph-theme" aria-pressed={dark} onClick={toggleTheme} title="Alternar tema">{dark?<Sun size={20}/>:<Moon size={20}/>}<span>Alternar tema</span></button>}
          {type === "CONSUMIDOR" && selectedConsumerUnit && <button type="button" className="topbar-unit-switch" title={String(selectedConsumerUnit.apelido||"Unidade")+" · UC "+String(selectedConsumerUnit.numero)} onClick={() => setUnitPickerOpen(true)}>{type==="CONSUMIDOR"&&selectedConsumerUnit?<span className="cx-current">UC {String(selectedConsumerUnit.numero)} · </span>:null}Trocar unidade</button>}
          <div className="notification-center" ref={notificationCenterRef}>
            <button className="notification-bell" type="button" aria-label={`Notificações${unreadNotifications ? `, ${unreadNotifications} novas` : ""}`} aria-expanded={notificationsOpen} onClick={toggleNotifications}>
              <Bell aria-hidden="true" size={19} strokeWidth={1.8}/>{unreadNotifications ? <b>{Math.min(99, unreadNotifications)}</b> : null}
            </button>
            {notificationsOpen ? <section className="notification-panel" aria-label="Notificações">
              <header><strong>Notificações</strong><small>{unreadNotifications ? `${unreadNotifications} nova${unreadNotifications === 1 ? "" : "s"}` : "Tudo em dia"}</small><span className="notification-header-actions">{visibleNotifications.length > 0 ? <button className="notification-clear-list" type="button" onClick={clearNotificationList}>Limpar lista</button> : null}<button className="notification-close" type="button" aria-label="Fechar notificações" onClick={() => setNotificationsOpen(false)}>×</button></span></header>
              {unreadNotifications > 0 ? <button className="notification-mark-all" type="button" onClick={() => markNotificationsRead(notifications.map((item) => String(item.id)))}>Marcar todas como lidas</button> : null}
              {notificationsError ? <p className="notification-error" role="status">{notificationsError}</p> : null}
              {type==="CONSUMIDOR"&&<select aria-label="Categoria de notificações" value={noticeFilter} onChange={e=>filterNotices(e.target.value)}><option value="">Todas as categorias</option>{["Pagamentos","Leituras","Contratos","Avisos"].map(x=><option key={x}>{x}</option>)}</select>}<div>{visibleNotifications.some(i=>!noticeFilter||noticeCategory(i)===noticeFilter) ? visibleNotifications.filter(i=>!noticeFilter||noticeCategory(i)===noticeFilter).map((item) => {
                const read = readNotificationIds.includes(String(item.id));
                const rateioTarget = type === 'GERADOR' && !isCommercialWorkspace && solarSections.includes('Operação') ? rateioDestination(item.rota, workspacePlants.map(plant => String(plant.id))) : null;
                return <article className={read ? "notification-read" : "notification-unread"} key={String(item.id)}><i aria-hidden="true">{read ? "✓" : "!"}</i><span><strong>{String(item.titulo ?? "Aviso")}</strong><small>{String(item.detalhe ?? "")}</small><time>{item.criado_em ? new Date(String(item.criado_em)).toLocaleString("pt-BR") : ""}</time>{rateioTarget ? <button type="button" onClick={() => { setActivePlantId(rateioTarget.plantId); setSelectedRecord(null); setRateioVisible(true);setRateioEntry({period: rateioTarget.period, stamp: Date.now()}); setActiveSection('Operação'); setNotificationsOpen(false); markNotificationsRead([String(item.id)]); }}>Conferir rateio do mês</button> : null}{!read ? <button type="button" onClick={() => markNotificationsRead([String(item.id)])}>Marcar como lida</button> : null}</span></article>;
              }) : !notificationsError ? <p>{noticeFilter?"Nenhuma notificação nessa categoria.":"Nenhuma notificação por enquanto."}</p> : null}</div>
            </section> : null}
          </div>
          <details className="ae-pop ae-account" onToggle={e=>{const el=e.currentTarget;if(!el.open)return;const close=(ev:Event)=>{if(!el.contains(ev.target as Node)){el.open=false;document.removeEventListener("pointerdown",close,true)}};document.addEventListener("pointerdown",close,true)}}>
            <summary aria-label="Menu da conta" title={String(name||"Minha conta")}><b>{String(name||"G").trim().split(/ +/).slice(0,2).map(w=>w[0]).join("").toUpperCase()}</b><span className="ph-name">{String(name)}</span></summary>
            <div onClick={e=>{if((e.target as HTMLElement).closest("button"))(e.currentTarget.parentElement as HTMLDetailsElement).open=false}}><strong>{name}<small>{type==="CONSUMIDOR"?"Portal do cliente":isCommercialWorkspace?"Gestão comercial":"Gestão de usinas"}</small></strong>
              <button onClick={()=>selectGlobalSearch("Perfil")}><UserRound size={18}/>{clientMode?"Meus dados":"Meu perfil"}</button>
              <button onClick={()=>selectGlobalSearch("Segurança e senha")}><ShieldCheck size={18}/>Segurança e senha</button>
              <button onClick={()=>selectGlobalSearch("Configurações")}><BellRing size={18}/>{clientMode?"Preferências de notificações":"Notificações"}</button>
              <button onClick={()=>window.dispatchEvent(new Event("andrade-solar-settings"))}><Bot size={18}/>Configurações da Solar</button>
              {(management||clientMode||isCommercialWorkspace)&&<button onClick={toggleTheme}>{dark?<Sun size={18}/>:<Moon size={18}/>} {dark?"Tema claro":"Tema escuro"}</button>}
              {!contractOnboardingBlocked&&<button onClick={()=>selectGlobalSearch("Aplicativos")}><Smartphone size={18}/>{clientMode?"Baixar aplicativo":"Aplicativos"}</button>}
              <button onClick={()=>setOverlay("support")}><LifeBuoy size={18}/>Ajuda e suporte</button>
              <button className="ae-logout" onClick={onLogout}><LogOut aria-hidden="true" size={18}/> Sair</button>
            </div>
          </details>
        </div>
      </header>
      <div className="portal-layout">
        <div className="portal-sidebar-shade" aria-hidden="true" onClick={() => {setSidebarHovered(false);setDrawer(false)}} />
        <aside id="portal-sidebar" className="portal-sidebar" onPointerEnter={event => {
          if (event.pointerType === "mouse") {clearTimeout(enterMenu.current); if((management||type==="CONSUMIDOR")&&!sidebarManualMode)enterMenu.current=setTimeout(()=>setSidebarHovered(true),180);else setSidebarHovered(true)}
        }} onPointerLeave={event => {
          if (event.pointerType === "mouse") {clearTimeout(enterMenu.current);setSidebarHovered(false);setHoverFold([])}
        }}>
          {(clientMode||management||isCommercialWorkspace)&&<img className="ph-logo" src={company.logo_url||defaultBrandLogo} alt={company.nome}/>}
          {type === "CONSUMIDOR" && (
            <div className="sidebar-brand">
              <span className={`profile-app-icon${usesCustomLogo ? " custom" : ""}`}>
                <img src={company.logo_url || profileAppIcon} alt="Ícone do app Consumidor" />
              </span>
              <span>
                <strong>{company.nome}</strong>
                <small>Portal de gestão</small>
              </span>
            </div>
          )}
          {management && drawer && <button className="ae-close" onClick={()=>setDrawer(false)}>Fechar menu ×</button>}
          <button type="button" className="ae-sidebar-pin" aria-pressed={sidebarManualMode} title={sidebarManualMode?"Recolher menu lateral":"Deixar menu sempre aberto"} onClick={()=>saveSidebarMode(!sidebarManualMode)}>{sidebarManualMode?<PanelLeftClose aria-hidden="true" size={18}/>:<PanelLeft aria-hidden="true" size={18}/>}<span>{sidebarManualMode?"Recolher menu":"Manter menu aberto"}</span></button>
          {type === "GERADOR" && session.usuario?.perfil === "ADMIN" ? <div className="ae-env" role="group" aria-label="Ambiente administrativo">
            <button type="button" aria-pressed={!isCommercialWorkspace} title="Gestão de usinas" onClick={() => { if (isCommercialWorkspace) onChangeWorkspace("USINAS"); }}><SidebarIcon name="sun" /><span>Usinas</span></button>
            <button type="button" aria-pressed={isCommercialWorkspace} title="Gestão comercial" onClick={() => { if (!isCommercialWorkspace) onChangeWorkspace("COMERCIAL"); }}><SidebarIcon name="briefcase" /><span>Comercial</span></button>
          </div> : null}
          <nav>
            {management && favorites.some(i=>menuItems.includes(i)) && <div className="nav-group"><span>Favoritos</span>{favorites.filter(i=>menuItems.includes(i)).map(i=><button key={i} aria-label={"Favorito "+i} onClick={()=>{setDrawer(false);selectGlobalSearch(i)}}><b>★</b><span>{i}</span></button>)}</div>}
            {menuGroups.map(group => session.usuario?.perfil === "ADMIN" ? { ...group, items: group.items.filter(item => item !== "Alternar ambiente") } : group).filter(group=>group.items.length).map((group) => (
              <div className="nav-group" key={group.label}>
                {management && group.items.length>1 ? <button className="ae-fold" aria-expanded={!collapsedGroups.includes(group.label)} onClick={()=>changeGroups(old=>old.includes(group.label)?old.filter(g=>g!==group.label):[...old,group.label])}>{group.label}</button> : <span>{group.label}</span>}
                {group.items.map((item) => (
                  <button
                    aria-current={activeMenu===item?"page":undefined} data-folded={management && collapsedGroups.includes(group.label)} data-portal-section={item}
                    aria-label={portalSectionLabel(type, item)}
                    title={portalSectionLabel(type, item)}
                    onClick={() => {
                      setDrawer(false); if(item==="Operação"){setRateioEntry(null);setRateioVisible(false)} if (item === "Alternar ambiente") { onChangeWorkspace(null); return; }
                      selectGlobalSearch(item);
                      if (item === "Carteira") setWalletNotice(false);
                    }}
                    className={`${activeMenu===item ? "active" : ""}${mobileTabs.includes(item) ? " primary-tab-source" : ""}`}
                    key={item}
                  >
                    <b aria-hidden="true">{sidebarIcons[item] ?? item.slice(0, 1)}</b>
                    <span>{item==="Visão geral"?"Início":portalSectionLabel(type, item)}</span>{indicator(item)}
                    {walletNotice && item === "Carteira" ? (
                      <em className="wallet-menu-badge">NOVO</em>
                    ) : null}
                    <i>›</i>
                  </button>
                ))}
              </div>
            ))}
          </nav>

          {!clientMode&&<button type="button" title="Ajuda e suporte" className="nav-support" onClick={()=>setOverlay("support")}><LifeBuoy size={18}/><span>Ajuda e suporte</span></button>}
        </aside>
        <nav style={{"--tab-count":"repeat("+(mobileTabs.length+1)+",minmax(0,1fr))"} as CSSProperties} className={`portal-mobile-tabs ${type === "GERADOR" ? "generator" : "consumer"}`} aria-label="Navegação principal">
          {mobileTabs.map((item) => (
            <button
              aria-current={activeSection === item || (item === "Faturas" && activeSection === "Contas de luz") ? "page" : undefined} aria-label={item === mobileHomeSection ? "Home" : item}
              className={`${item === mobileHomeSection ? "mobile-home-tab" : ""}${activeSection === item || (item === "Faturas" && activeSection === "Contas de luz") ? " active" : ""}`}
              key={item}
              onClick={() => {
                selectGlobalSearch(item);
              }}
              type="button"
            >
              <b aria-hidden="true">{sidebarIcons[item] ?? <SidebarIcon name="home" />}</b>
              <span>{item === mobileHomeSection ? "Início" : item==="Minha unidade"?"Unidade":item === "Colaboradores" ? "Equipe" : item === "Financeiro" ? "Finanças" : item}</span>
            </button>
          ))}
          <button type="button" aria-haspopup="dialog" aria-expanded={overlay==="menu"} onClick={()=>setOverlay("menu")}><b><ToolIcon name="more"/></b><span>Mais</span></button>
        </nav>
        <section className="portal-dashboard">
          {automaticBillingUnit?.id && session.token ? (
            <AutomaticBillingPage token={session.token} unit={automaticBillingUnit} accessType={type} onClose={() => setAutomaticBillingUnit(null)} />
          ) : (<>

          {activeSection==="Visão geral" && (management||clientMode) && !contractOnboardingBlocked && <div className="ph-intro"><h1>Olá, {String(name).trim().split(/ +/)[0]}!</h1><p>{management?"Veja o desempenho das suas usinas e o resumo financeiro.":"Acompanhe seu consumo e a economia na conta de luz."}</p></div>}
          <div className="dashboard-heading">
            <div>
              {management ? <span className="section-label">{activeSection!=="Visão geral" && <><button className="wf-home" onClick={()=>selectGlobalSearch("Visão geral")}>Início</button> › </>}{menuGroups.find(g=>g.items.includes(activeMenu))?.label || "Conta"}</span> : <span className="section-label">
                {isCommercialWorkspace?"ADMINISTRAÇÃO":type==="GERADOR"?"PORTAL DO GERADOR":"PORTAL DO CLIENTE"}
              </span>}
              <h1>{activeSection === "Operação" && rateioVisible ? "Rateio" : type === "CONSUMIDOR" && activeSection === "Contas de luz" ? "Faturas" : portalSectionLabel(type, activeSection)}{management && menuItems.includes(activeSection) && <button type="button" className="ae-star" aria-label={favorites.includes(activeSection)?"Remover dos favoritos":"Adicionar aos favoritos"} aria-pressed={favorites.includes(activeSection)} onClick={()=>{const list=favorites.includes(activeSection)?favorites.filter(i=>i!==activeSection):[...favorites,activeSection];setFavorites(list);localStorage.setItem("ae.fav."+String(session.usuario?.id),JSON.stringify(list))}}>{favorites.includes(activeSection)?"★":"☆"}</button>}</h1>
              {type === "CONSUMIDOR" && selectedConsumerUnit ? <details className="consumer-switch-details">
                <summary>Detalhes da unidade</summary>
                <div>{selectedConsumerUnit.apelido ? <strong>{String(selectedConsumerUnit.apelido)}</strong> : null}<span>UC {String(selectedConsumerUnit.numero ?? "não informada")}</span></div>
              </details> : null}
              <p className="dashboard-lead">
                {activeSection === "Visão geral"
                  ? type==="CONSUMIDOR"?"Confira sua economia e os próximos vencimentos.":""
                  : type === "CONSUMIDOR" && activeSection === "Aplicativos" ? "Instale o app Consumidor no seu celular Android." : type === "CONSUMIDOR" && activeSection === "Contratos" ? "Consulte as condições da unidade selecionada." : ""}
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
          {type === "CONSUMIDOR" && ["Faturas", "Contas de luz"].includes(activeSection) && <div className="ae-invoice-split" role="group" aria-label="Escolha as faturas">{([["Faturas", company.nome || "Andrade Energy"], ["Contas de luz", "Cemig"]] as const).map(([section, label]) => <button key={section} type="button" aria-pressed={activeSection === section} onClick={() => { if (activeSection === section) return; setSelectedRecord(null); setSearchQuery(""); setFilter(""); setDue(""); setActiveSection(section); }}>{label}</button>)}</div>}
          {!contractOnboardingBlocked && !isCommercialWorkspace && <div className="nova-shortcuts">
            {(["Visão geral","Relatórios","Financeiro","Faturas","Carteira","Economia"].includes(activeSection))&&<button title={masked?"Mostrar valores do painel":"Ocultar valores do painel"} aria-pressed={masked} onClick={()=>setMasked(!masked)}><ToolIcon name={masked?"hide":"eye"}/>{masked?"Mostrar":"Ocultar"} valores do painel</button>}
            {activeSection!=="Visão geral"&&({
              Clientes:["Unidades consumidoras","Contratos","Faturas"],"Unidades consumidoras":["Clientes","Faturas"],"Operação":["Faturamento","Faturas"],Faturamento:["Faturas","Operação"],Faturas:["Faturamento","Financeiro","Contas de luz","Economia"],Financeiro:["Carteira","Faturas"],Carteira:["Financeiro"],Contratos:["Clientes","Minha unidade"],"Minha unidade":["Economia","Faturas"],Economia:["Faturas","Minha unidade"],"Contas de luz":["Faturas"],Perfil:[],Configurações:[]
            } as Record<string,string[]>)[activeSection]?.filter(i=>solarSections.includes(i)&&!(type==="CONSUMIDOR"&&["Faturas","Contas de luz"].includes(activeSection)&&["Faturas","Contas de luz"].includes(i))).map(i=><button key={i} onClick={()=>selectGlobalSearch(i)}>{sidebarIcons[i]}{portalSectionLabel(type,i)}</button>)}
            {management && activePlantId && solarSections.includes("Operação") && ["Operação","Unidades consumidoras"].includes(activeSection) && !rateioVisible && <button onClick={()=>{selectGlobalSearch("Operação");setRateioVisible(true);setRateioEntry({period:"",stamp:Date.now()})}}>Rateio mensal</button>}
          </div>}
          {type === "CONSUMIDOR" && activeSection === "Minha unidade" && selectedConsumerUnit && session.token ? (
            <div className="consumer-unit-settings" key={String(selectedConsumerUnit.id)}>
              <UnitNickname unitId={String(selectedConsumerUnit.id)} number={String(selectedConsumerUnit.numero ?? "")}
                nickname={String(selectedConsumerUnit.apelido ?? "")} token={session.token}
                onSaved={apelido => setConsumerUnits(current => current.map(unit => String(unit.id) === String(selectedConsumerUnit.id) ? { ...unit, apelido } : unit))} />
              {!contractOnboardingBlocked && <ConsumerMeterReading token={session.token} unit={selectedConsumerUnit}
                acesso={consumerReading.acesso} onRegistered={consumerReading.refreshAfterSubmit} />}
            </div>
          ) : null}

          {type === "CONSUMIDOR" && consumerUnitsError ? <div className="error-message" role="alert">{consumerUnitsError}<button onClick={() => setRefreshKey(value => value + 1)}>Tentar novamente</button></div> : type === "CONSUMIDOR" && !consumerUnitsReady ? <p role="status">Carregando suas unidades…</p> : type === "CONSUMIDOR" && !consumerUnits.length && activeSection === "Visão geral" ? <p role="status">Nenhuma UC vinculada à sua conta. Entre em contato com o gerador.</p> : type === "CONSUMIDOR" && contractAccessError && ["Contratos", "Visão geral", "Minha unidade"].includes(activeSection) ? <div className="error-message" role="alert">{contractAccessError}<button onClick={() => setContractAccessKey(value => value + 1)}>Tentar novamente</button></div> : contractOnboardingBlocked && pendingContractUnit ? (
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
          ) : type === "CONSUMIDOR" && activeSection === "Contratos" && session.token ? (
            selectedConsumerUnit ? <RecordDetails key={String(selectedConsumerUnit.id)} section="Contratos" record={selectedConsumerUnit} token={session.token} isGenerator={false} onClose={() => setActiveSection("Visão geral")} /> : <p role="status">Selecione uma unidade para consultar seu contrato.</p>
          ) : activeSection === "Visão geral" && dashboardError ? <div className="error-message" role="alert">{dashboardError}</div> : activeSection === "Visão geral" && !dashboard && (type === "CONSUMIDOR" || activePlantId) ? <div className="data-state" role="status">Carregando indicadores da unidade selecionada…</div> : activeSection === "Visão geral" ? (
            type === "CONSUMIDOR" ? (
              <><ClientOverview key={selectedConsumerUnitId} unit={selectedConsumerUnit??{}} reading={consumerReading} token={session.token??""} unitNumber={String(selectedConsumerUnit?.numero ?? "")} onSwitchUnit={() => setUnitPickerOpen(true)} data={dashboard} onNavigate={selectGlobalSearch} onOpenInvoice={record => { setActiveSection("Faturas"); setSelectedRecord(record._detail_id ? { ...record, id: record._detail_id } : record); }} companyName={company.nome} onRequestUnit={() => setUnitRequestOpen(true)} onConfigureAutomaticBilling={consumerAutomaticBillingUnit?.id ? () => void openAutomaticBilling() : undefined} /></>
            ) : (
              <>
                <GeneratorOverview weather={activePlantId ? <PlantWeatherWeb key={`${session.usuario?.id}:${activePlantId}`} apiUrl={API_URL} token={session.token} plantId={activePlantId} userId={String(session.usuario?.id ?? "")} name={String(workspacePlants.find(plant => String(plant.id) === activePlantId)?.nome ?? "Usina")} /> : null} openBills={solarSections.includes("Faturas")?()=>selectGlobalSearch("Faturas"):undefined} links={{
                  id:activePlantId,
                  operation:solarSections.includes("Operação")?()=>{setRateioEntry(null);setRateioVisible(false);selectGlobalSearch("Operação")}:undefined,
                  allocation:solarSections.includes("Operação")?()=>{selectGlobalSearch("Rateio")}:undefined,
                  outages:!isCollaborator&&solarSections.includes("Operação")?()=>{setShowOutages(true);setRateioEntry(null);setRateioVisible(false);selectGlobalSearch("Operação")}:undefined
                }} overdueEndpoint={activePlantId && solarSections.includes("Faturas") ? API_URL + "/faturas?usinaId=" + encodeURIComponent(activePlantId) : undefined} openOverdue={() => { selectGlobalSearch("Faturas"); setInvoiceFilter("Vencidas"); }} key={activePlantId} dashboard={dashboard ?? {}} plant={workspacePlants.find(plant => String(plant.id) === activePlantId)} openFinance={solarSections.includes("Financeiro") ? () => setActiveSection("Financeiro") : undefined} inverterEndpoint={activePlantId && !isCollaborator ? API_URL + "/usinas/" + encodeURIComponent(activePlantId) + "/inversores" : undefined} token={session.token}>
                <PortalQuickAccess storageKey="gerador-home" economyToken={session.token} items={[
                  ...(hasSectionPermission('Operação') && activePlantId ? [{ icon: '↗', label: 'Rateio mensal', detail: 'Planilha e UCs âncora', onClick: () => { setSelectedRecord(null); setRateioVisible(true);setRateioEntry({period: '', stamp: Date.now()}); setActiveSection('Operação'); } }] : []),
                  { icon: "C", label: "Clientes", detail: "Cadastros e unidades", onClick: () => setActiveSection("Clientes") },
                  { icon: "✎", label: "Editar dados da usina", detail: "Usina selecionada", onClick: () => { setActiveSection("Usinas"); setSelectedRecord(workspacePlants.find((plant) => String(plant.id) === activePlantId) ?? null); } },
                  { icon: "⚡", label: "Unidades consumidoras", detail: "Alocação e faturamento", onClick: () => setActiveSection("Unidades consumidoras") },
                  { icon: "PDF", label: "Faturamento via PDF", detail: "Importar conta de energia", onClick: () => { setActiveSection("Faturas"); setActionOpen(true); } },
                  { icon: "▤", label: "Faturas", detail: "Histórico da carteira", onClick: () => setActiveSection("Faturas") },
                  { icon: "≡", label: "Contratos", detail: "Documentos das UCs", onClick: () => setActiveSection("Contratos") },
                  { icon: "$", label: "Financeiro", detail: "Receita e transferências", onClick: () => setActiveSection("Financeiro") },
                  { icon: "◇", label: "Meu plano", detail: "Assinatura, recursos e upgrade", onClick: () => setActiveSection("Meu plano") },
                ]} />
                </GeneratorOverview>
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
          ) : activeSection === "Faturas" && tableMode && session.token && selectedRecord && type==="CONSUMIDOR" ? (
            <div className="billHost" key={String(selectedRecord.id)} ref={focusInvoice}>
              <RecordDetails section="Faturas" record={selectedRecord} token={session.token} isGenerator={false} onClose={()=>setSelectedRecord(null)}/>
            </div>
          ) : activeSection === "Faturas" && tableMode && session.token ? (
            <>
              {sectionLoading ? <p role="status">Consultando faturas…</p> : sectionError ? <div role="alert" className="error-message">{sectionError}<button onClick={()=>setRefreshKey(k=>k+1)}>Tentar novamente</button></div> :
                <InvoiceDesk key={activePlantId+":"+selectedConsumerUnitId} consumer={type==="CONSUMIDOR"} all={recordsForSection} searched={searchedData}
                  rows={visibleData} shown={shownRows} masked={masked} status={invoiceFilter} choose={setInvoiceFilter} query={searchQuery} search={setSearchQuery}
                  due={due} setDue={setDue} filter={filter} setFilter={setFilter} filters={filters} page={currentPage} last={lastPage} go={setPage}
                  open={setSelectedRecord} refresh={()=>setRefreshKey(k=>k+1)} sort={k=>setSort({field:k,dir:field===k?-order:1})} field={field} order={order}
                  chart={<SectionInsights section="Faturas" records={visibleData} unified />} />}
              {selectedRecord && <PortalDialog title="Detalhes da fatura" close={()=>setSelectedRecord(null)}>
                <div className="id-detail"><RecordDetails key={`${activeSection}:${selectedRecord?.id ?? ""}`}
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

                  {management && <button className="id-delete" onClick={()=>{setSelectedRecord(null);void deleteRecord(selectedRecord)}}>Excluir fatura</button>}
                </div>
              </PortalDialog>}
            </>
          ) : selectedRecord && session.token && !listWithPanel ? (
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
          ) : isCommercialWorkspace && activeSection === "Ajustes comerciais" ? (
            <section className="sales-settings">
              <button onClick={toggleTheme}>{dark ? <Sun/> : <Moon/>} {dark ? "Usar tema claro" : "Usar tema escuro"}</button>
              <button onClick={()=>selectGlobalSearch("Perfil")}><UserRound/> Perfil e segurança</button>
              <button onClick={()=>setNotificationsOpen(true)}><Bell/> Notificações</button>
              {canManageTeam && <button onClick={()=>selectGlobalSearch("Colaboradores")}><Users/> Equipe e permissões</button>}
            </section>
          ) : isCommercialWorkspace && commercialPages.includes(activeSection) && session.token ? (
            <CommercialManagementPanel page={activeSection} go={selectGlobalSearch} token={session.token} quickAccess={<PortalQuickAccess storageKey="comercial-home" economyToken={session.token} items={[
              { icon: "G", label: "Contas geradoras", detail: "Convites e acessos", onClick: () => setActiveSection("Geradores") },
              { icon: "E", label: "Empresas parceiras", detail: "Identidade e isolamento", onClick: () => setActiveSection("Empresas") },
              { icon: "☀", label: "Gestão de Usinas", detail: "Alternar ambiente", onClick: () => onChangeWorkspace("USINAS") },
              { icon: "P", label: "Perfil administrativo", detail: "Dados e segurança", onClick: () => setActiveSection("Perfil") },
              ...(canManageTeam ? [{ icon: "EQ", label: "Equipe comercial", detail: "Convites, permissões e auditoria", onClick: () => setActiveSection("Colaboradores") }] : []),
              { icon: "APP", label: "Aplicativos", detail: "Compartilhar instaladores", onClick: () => setActiveSection("Aplicativos") },
            ]} />} />
          ) : activeSection === "Minha marca" && session.token ? (
            <GeneratorIdentityPanel token={session.token} />
          ) : activeSection === "Meu plano" && session.token ? (
            <MySubscriptionPanel token={session.token} />
          ) : activeSection === "Aplicativos" ? (
            <AppDownloadsPanel type={type} />
          ) : clientMode && activeSection==="Falta de energia" && selectedConsumerUnit && session.token ? (
            <OutageRequest unit={selectedConsumerUnit} token={session.token} api={API_URL}/>
          ) : clientMode && activeSection==="Autoleitura" && selectedConsumerUnit && session.token ? (
            <><div className="consumer-unit-settings" id="meter-action"><ConsumerMeterReading token={session.token} unit={selectedConsumerUnit} acesso={consumerReading.acesso} onRegistered={consumerReading.refreshAfterSubmit}/></div>
            <ConsumerReadingsWeb reading={consumerReading} onInform={()=>document.getElementById("meter-action")?.scrollIntoView({block:"center"})}/></>
          ) : clientMode && activeSection==="Demonstrativos" ? (
            sectionLoading?<p role="status">Consultando demonstrativos…</p>:sectionError?<p role="alert">{sectionError}</p>:<ConsumerInsights reportsOnly key={selectedConsumerUnitId} rows={sectionData} unit={String(selectedConsumerUnit?.numero??"")}/>
          ) : clientMode && activeSection==="Carteira" ? (
            sectionLoading?<p role="status">Consultando faturas…</p>:sectionError?<p role="alert">{sectionError}</p>:<ClientWallet rows={sectionData} masked={masked} go={selectGlobalSearch}/>
          ) : management && !isCollaborator && activeSection === "Carteira" && session.token ? (
            <WalletPanel token={session.token} />
          ) : ["Financeiro","Relatórios"].includes(activeSection) && management && !isCollaborator ? (
            sectionLoading ? <p role="status">Consultando faturas…</p> : sectionError ? <p role="alert">{sectionError}</p> :
            <FinanceReport plant={String(workspacePlants.find(p=>String(p.id)===activePlantId)?.nome||"Usina selecionada")} reportsOnly={activeSection==="Relatórios"} key={activePlantId} rows={sectionData} invoices={()=>{setInvoiceFilter("Todas");selectGlobalSearch("Faturas")}} wallet={()=>selectGlobalSearch("Carteira")} />
          ) : activeSection === "Financeiro" && session.token ? (
            <section className="finance-wallet-explicit"><p>Recebíveis, chave Pix e transferências manuais ou automáticas.</p><WalletPanel token={session.token} /></section>
          ) : type==="CONSUMIDOR"&&activeSection==="Economia" ? (sectionLoading?<p role="status">Consultando faturas…</p>:sectionError?<p role="alert">{sectionError}</p>:<ConsumerInsights key={selectedConsumerUnitId} rows={sectionData} unit={String(selectedConsumerUnit?.numero??"")}/>) : activeSection === "Faturamento" && session.token ? (
            <BillingOverviewPanel records={visibleData} loading={sectionLoading} error={sectionError} onStartPdfBilling={() => { setActiveSection("Faturas"); setActionOpen(true); }} onStartManualBilling={() => setManualBillingOpen(true)} onConfigureAutomaticBilling={() => void openAutomaticBilling()} onOpenInvoices={() => setActiveSection("Faturas")} />
          ) : management && activeSection==="Leituras" && session.token && !isCollaborator && hasSectionPermission("Operação") && hasSectionPermission("Unidades consumidoras") ? (
            <PlantActivity key={activePlantId} kind="Leituras" apiUrl={API_URL} token={session.token} plantId={activePlantId}/>
          ) : activeSection === "Operação" && session.token ? (
            <OperationPanel showOutages={showOutages} allowActivity={!isCollaborator} onRateioChange={visible => { setRateioVisible(visible); }} key={`${activePlantId}:${rateioEntry?.stamp ?? ''}`} apiUrl={API_URL} plantId={activePlantId} token={session.token} initialPeriod={rateioEntry?.period} initialRateio={Boolean(rateioEntry)} onOpen={(record) => setSelectedRecord(record)} />
          ) : activeSection === "Perfil" && session.token ? (
            <>{type === "GERADOR" && session.usuario?.perfil === "ADMIN" ? <div className="profile-workspace-switch"><span><small>AMBIENTE ADMINISTRATIVO</small><strong>{workspace === "COMERCIAL" ? "Gestão Comercial" : "Gestão de Usinas"}</strong></span><button onClick={() => onChangeWorkspace(workspace === "COMERCIAL" ? "USINAS" : "COMERCIAL")}>Alternar para {workspace === "COMERCIAL" ? "Gestão de Usinas" : "Gestão Comercial"}</button><button onClick={() => onChangeWorkspace(null)}>Escolher ambiente</button></div> : null}<ProfilePanel key={refreshKey} type={type} token={session.token} fallback={session.usuario} clientId={String(selectedConsumerUnit?.cliente_id ?? session.usuario?.cliente_id ?? "")} /></>
          ) : activeSection === "Cotas de serviços" && session.usuario?.perfil === "ADMIN" && session.token ? (
            <><ServerCheck/><ServiceQuotasWeb token={session.token}/></>
          ) : (
            <>
              {!sectionLoading && !sectionError && activeSection==="Faturas" && tableMode && <InvoiceBreakdown rows={searchedData} selected={invoiceFilter} select={setInvoiceFilter}/> }
              {!sectionLoading && !sectionError && (tableMode && activeSection==="Faturas" ? <details className="nova-chart"><summary>Histórico de faturamento</summary><SectionInsights section={activeSection} records={visibleData} unified /></details> : <SectionInsights section={activeSection} records={visibleData} />)}
              <div className={`section-workspace${activeSection === "Financeiro" ? " finance-workspace" : ""}`}>
                <div className="data-toolbar">
                  <div>
                    <small>{sectionLoading?"CONSULTANDO":sectionError?"CONSULTA INDISPONÍVEL":"REGISTROS"}</small>
                    <strong>
                      {visibleData.length} registro
                      {visibleData.length === 1 ? "" : "s"}
                    </strong>
                  </div>
                  <div className="toolbar-actions">
                    {tableMode&&<button type="button" className="nova-view" onClick={()=>setCards(!cards)}><ToolIcon name={cards?"list":"grid"}/>{cards?"Tabela":"Cartões"}</button>}
                    <input
                      aria-label="Buscar"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder={`Buscar em ${type === "CONSUMIDOR" ? portalSectionLabel(type, activeSection).toLowerCase() : activeSection.toLowerCase()}...`}
                    />
                    <button onClick={() => setRefreshKey((value) => value + 1)}>
                      Atualizar
                    </button>
                  </div>
                </div>
                {management && activeSection==="Contratos" && !sectionLoading && !sectionError && <ContractDeadlines rows={searchedData} open={r=>setSelectedRecord(r._detail_id?{...r,id:r._detail_id}:r)}/>}
                {tableMode && !sectionLoading && !sectionError && activeSection!=="Faturas" && <StatusOverview groups={recordsForSection.map(category)} selected={filter} choose={setFilter}/>}
                {tableMode && !sectionLoading && !sectionError && <button className="nova-filter-toggle" aria-expanded={advanced} onClick={()=>setAdvanced(!advanced)}>{advanced?"Recolher filtros":"Filtros"}{due||filter?" · ativos":""}</button>}
                {tableMode && !sectionLoading && !sectionError && <div className="ae-tools nova-filters" data-expanded={advanced}>
                  {activeSection==="Faturas" && <InvoiceDates value={due} change={setDue} rows={recordsForSection}/> }
                  {(due||filter||searchQuery||activeSection==="Faturas"&&invoiceFilter!=="Todas")&&<button onClick={()=>{setDue("");setFilter("");setSearchQuery("");setInvoiceFilter("Todas")}}>Limpar filtros</button>}
                  <select aria-label="Filtrar registros" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{activeSection==="Faturas"?"Todas as competências":"Todos os status"}</option>{filters.map(f=><option key={f} value={f}>{activeSection==="Faturas"?brMonth(f):statusText(f)}</option>)}</select>
                </div>}
                {activeSection === "Faturas" ? <><div className="invoice-status-tabs" aria-label="Situação das faturas">{(["Todas", "Pendentes", "Vencidas", "Pagas", "Outras"] as const).map(group => <button key={group} type="button" aria-pressed={invoiceFilter === group} onClick={() => setInvoiceFilter(group)}>{group} <b>{group === "Todas" ? searchedData.length : searchedData.filter(item => invoiceGroup(item) === group).length}</b></button>)}</div><p className="invoice-list-note">Confira a orientação de pagamento de cada competência. Pendentes: ainda no prazo; vencidas: pagamento em atraso.</p></> : null}
                {sectionLoading ? (
                  <div className="data-state ae-skeleton" role="status" aria-label="Carregando dados"><i /><i /><i /><i /><i /></div>
                ) : sectionError ? (
                  <div className="data-state error-message">{sectionError}</div>
                ) : visibleData.length ? (
                  <div className={"data-table-wrap"+(tableMode&&cards?" nova-cards":"")}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          {(columns[activeSection] ?? []).map(([k, label]) => (
                            <th key={label} aria-sort={tableMode && field===k?(order===1?"ascending":"descending"):undefined}>{tableMode?<button className="ae-sort" onClick={()=>setSort({field:k,dir:field===k?-order:1})}>{label} {field===k?(order===1?"▲":"▼"):"↕"}</button>:label}</th>
                          ))}
                          {(tableMode || ["Usinas", "Clientes", "Faturas"].includes(
                            activeSection,
                          )) ? (
                            <>{activeSection === "Faturas" ? <th>Documentos</th> : null}<th>Ações</th></>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {shownRows.map((item, index) => (
                          <tr
                            className="clickable-row" tabIndex={tableMode?0:undefined} onKeyDown={e=>{if(tableMode && e.target===e.currentTarget && e.key==="Enter") e.currentTarget.click()}}
                            onClick={() => setSelectedRecord(item._detail_id ? { ...item, id: item._detail_id } : item)}
                            key={String(item.id ?? index)}
                          >
                            {(columns[activeSection] ?? []).map(([field,label]) => (
                              <td key={field} data-label={label} data-field={field}>
                                {tableMode && field==="referencia" && invoicePeriod(item[field]) ? brMonth(invoicePeriod(item[field])) : tableMode && (field==="status"||field==="contract_status") ? <span className="wf-status" data-tone={statusText(activeSection==="Faturas"?invoiceGroup(item):item[field])}>{statusText(activeSection==="Faturas"&&invoiceGroup(item)!=="Outras"?invoiceGroup(item):item[field])}</span> : field === "status" ? (
                                  <span className="table-status">
                                    {activeSection === "Faturas" ? (invoiceGroup(item) === "Outras" ? formatCell(field, item[field]) : invoiceGroup(item)) : formatCell(field, item[field])}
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
                            {tableMode && ["Contratos","Unidades consumidoras"].includes(activeSection)?<td><button className="table-action" onClick={e=>{e.stopPropagation();setSelectedRecord(item._detail_id?{...item,id:item._detail_id}:item)}}>Detalhes</button></td>:["Usinas", "Clientes", "Faturas"].includes(
                              activeSection,
                            ) ? (
                              <>{activeSection === "Faturas" ? <td><div className="invoice-documents" onClick={event => event.stopPropagation()}>{type==="CONSUMIDOR"&&direct(item)?<>{item.pdf_cemig_url&&item.pdf_cemig_demonstrativo!==true?<a href={String(item.pdf_cemig_url)} target="_blank" rel="noopener noreferrer">Conta Cemig ↗</a>:<span>Apenas Cemig · abra os detalhes</span>}</>:<>{item.pdf_unificada_url || item.pdf_usina_url || item.pdf_url || item.pdf_andrade_url || item.documento_url ? <a href={String(item.pdf_unificada_url ?? item.pdf_usina_url ?? item.pdf_url ?? item.pdf_andrade_url ?? item.documento_url)} target="_blank" rel="noopener noreferrer">Andrade Energy ↗</a> : <span>Andrade Energy: abra os detalhes</span>}{(type === "GERADOR" || item.fatura_somente_andrade === true || (item.pdf_cemig_demonstrativo === true && item.pdf_cemig_url)) && (item.pdf_cemig_url || item.conta_luz_url || item.arquivo_url) ? <a href={String(item.pdf_cemig_url ?? item.conta_luz_url ?? item.arquivo_url)} target="_blank" rel="noopener noreferrer">CEMIG ↗</a> : null}</>}</div></td> : null}<td>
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
                                  {type!=="CONSUMIDOR"&&<button
                                    className="table-action danger"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      void deleteRecord(item);
                                    }}
                                  >
                                    Excluir
                                  </button>}
                                </div>
                              </td></>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {tableMode && lastPage>0 && <div className="ae-tools"><button disabled={!currentPage} onClick={()=>setPage(currentPage-1)}>Anterior</button>{currentPage+1} / {lastPage+1}<button disabled={currentPage===lastPage} onClick={()=>setPage(currentPage+1)}>Próxima</button></div>}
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
          {type === "CONSUMIDOR" && consumerUnitsReady && !consumerUnitsError && !consumerUnits.length && activeSection === "Visão geral" ? <button className="primary-action" type="button" onClick={() => setUnitRequestOpen(true)}>Solicitar cadastro de nova UC</button> : null}
          {unitRequestOpen && type === "CONSUMIDOR" && session.token ? <WebDialog title="Solicitar cadastro de nova UC" onClose={() => setUnitRequestOpen(false)}><ConsumerInvoiceUpload embedded token={session.token} clientId={String(session.usuario?.cliente_id ?? "")} /></WebDialog> : null}
          {listWithPanel && selectedRecord && session.token ? (
            <PortalDialog title={({Clientes:"Cadastro do cliente","Unidades consumidoras":"Unidade consumidora",Contratos:"Contrato"} as Record<string,string>)[activeSection]} close={()=>setSelectedRecord(null)}><div className="id-detail"><RecordDetails key={String(selectedRecord.id)} section={activeSection} record={selectedRecord} token={session.token} isGenerator onClose={()=>setSelectedRecord(null)}/></div></PortalDialog>
          ) : null}
          {actionOpen && session.token ? (
            <ActionDialog
              section={activeSection}
              token={session.token}
              onClose={() => setActionOpen(false)}
              onSuccess={() => setRefreshKey((value) => value + 1)}
            />
          ) : null}
          {manualBillingOpen && session.token ? <ManualBillingModal token={session.token} onClose={() => setManualBillingOpen(false)} onSuccess={() => { setRefreshKey((value) => value + 1); setActiveSection("Faturas"); }} /> : null}
          </>)}
        </section>
      </div>
      {session.token ? <SolarAssistantWeb key={`${session.usuario?.id}:${type}:${workspace}:${activePlantId}:${selectedConsumerUnitId}`} apiUrl={API_URL} token={session.token} variant={type} launcherAvailable={type === "GERADOR" ? isCommercialWorkspace || Boolean(activePlantId) : Boolean(selectedConsumerUnit)} context={{ variant: type, userFirstName: session.usuario?.nome?.trim().split(/\s+/)[0], plantId: activePlantId, plant: workspacePlants.find(plant => String(plant.id) === activePlantId), unit: selectedConsumerUnit, clientId: session.usuario?.cliente_id, allowedSections: solarSections, scope: JSON.stringify([session.usuario?.id, type, workspace, activePlantId, selectedConsumerUnitId, session.usuario?.papel_empresa, session.usuario?.permissoes, solarSections]) }} onChanged={() => { setSelectedRecord(null); setRefreshKey(value => value + 1); }} onFlow={runSolarFlow} onNavigate={section => { if (solarSections.includes(section)) void runSolarFlow({ section }).catch(reason => void showAlert(reason.message)); }} /> : null}
    </main>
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
      if (!response.ok) {
        if (response.status === 401) throw new Error("E-mail ou senha incorretos.");
        if (response.status === 429) throw new Error("Muitas tentativas de acesso. Aguarde antes de tentar novamente.");
        throw new Error(data.message ?? "Não foi possível acessar sua conta.");
      }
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

  async function logoutPortal(next:AccessType|null=null) {
    try {
      const response = await fetch(`${API_URL}/auth/logout`, { method: "POST" });
      if (!response.ok && response.status !== 401) setError("Acesso local encerrado. Não foi possível confirmar a revogação no servidor.");
    } catch { setError("Não foi possível encerrar a sessão no servidor. Tente novamente."); return; }
    safeRemove(sessionStorage, "andrade_energy_portal_session");
    setSession(null);
    setPassword("");
    setAccessType(next);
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
    if (isAdminGenerator && !session.adminWorkspace) return <AdminWorkspaceChoice userId={String(session.usuario?.id)} name={session.usuario?.nome} onChoose={changeAdminWorkspace} onLogout={()=>void logoutPortal()} />;
    return (
      <PortalHome
        session={session}
        type={session.accessType ?? routeType}
        onSwitchProfile={async next=>{if(await askConfirm("Sair da conta atual para entrar como "+(next==="GERADOR"?"gerador":"consumidor")+"?")) await logoutPortal(next)}}
        workspace={session.adminWorkspace}
        onChangeWorkspace={changeAdminWorkspace}
        onLogout={()=>void logoutPortal()}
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
          {/* O texto acompanha quem está entrando: cliente, gerador ou ainda sem escolha. */}
          {accessType ? <div className="pill">
            <span /> {accessType === "CONSUMIDOR" ? "Portal do cliente" : "Plataforma completa para geradores"}
          </div> : null}
          {accessType === "CONSUMIDOR" ? <>
            <h1>Sua energia.<br /><em>Mais economia.</em></h1>
            <p>Acompanhe suas faturas Andrade e Cemig e sua economia em um só lugar.</p>
            <div className="visual-highlights" aria-label="O que o cliente encontra no portal">
              <span><strong>Faturas Andrade</strong><small>segunda via e pagamento</small></span>
              <span><strong>Economia</strong><small>mês a mês</small></span>
              <span><strong>Faturas Cemig</strong><small>em um só lugar</small></span>
            </div>
          </> : accessType === "GERADOR" ? <>
            <h1>Sua operação.<br /><em>Mais simples.</em></h1>
            <p>Gerencie usinas, clientes, contratos e faturamento em um só lugar.</p>
            <div className="visual-highlights" aria-label="Principais informações dos planos">
              <span><strong>45 dias</strong><small>sem cobrança</small></span>
              <span><strong>Planos</strong><small>consulte os valores atuais</small></span>
              <span><strong>Mensal ou anual</strong><small>escolha seu ciclo</small></span>
            </div>
          </> : <>
            <h1>Energia solar.<br /><em>Gestão simples.</em></h1>
            <p>Geradores administram usinas, clientes e cobranças. Clientes acompanham faturas e economia.</p>
          </>}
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
        <LoginTheme />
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
              <div className="choice-apps" aria-label="Baixar o app">
                <span>Baixar o app:</span>
                <a href={APP_CONSUMIDOR_URL} download>Cliente</a>
                <a href={APP_GERADOR_URL} download>Gerador</a>
                <small>Android</small>
              </div>
              <div className="choice-trial-banner choice-trial-soon">
                <span><b>TESTE GRÁTIS POR 45 DIAS</b><small>Conheça toda a gestão antes da primeira cobrança.</small></span>
                <em>Em breve</em>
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
                <label>CPF<input required inputMode="numeric" maxLength={14} value={documentMask(trial.cpf)} onChange={(e)=>setTrial({...trial,cpf:e.target.value.replace(/\D/g, "")})} placeholder="000.000.000-00"/></label>
                <label>Telefone<input inputMode="tel" value={phoneMask(trial.telefone)} onChange={(e)=>setTrial({...trial,telefone:e.target.value.replace(/\D/g, "")})} placeholder="(00) 00000-0000"/></label>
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
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-pressed={showPassword}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  <PasswordVisibilityIcon visible={showPassword} />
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
                <a href={`/recuperar-senha?tipo=${accessType}`}>Esqueci minha senha</a>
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

// Endereços cadastrados pelo formulário chegam como "Logradouro: … Número: … Complemento: …".
// Monta uma linha legível, sem rótulos e sem campos vazios; texto livre passa como está.
const ADDRESS_LABELS = ["Logradouro", "Número", "Complemento", "Bairro", "Cidade", "UF", "CEP"];
export function readableAddress(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  const text = value.replace(/\s+/g, " ").trim();
  const pattern = new RegExp(`(${ADDRESS_LABELS.join("|")}):`, "g");
  if (!pattern.test(text)) return text;
  const parts: Record<string, string> = {};
  const pieces = text.split(new RegExp(`(${ADDRESS_LABELS.join("|")}):`));
  for (let index = 1; index < pieces.length; index += 2) parts[pieces[index]] = (pieces[index + 1] ?? "").trim();
  const street = [parts.Logradouro, parts["Número"]].filter(Boolean).join(", ");
  const city = [parts.Cidade, parts.UF].filter(Boolean).join("/");
  return [street, parts.Complemento, parts.Bairro, city, parts.CEP ? `CEP ${parts.CEP}` : ""].filter(Boolean).join(" · ");
}
// Os recursos de cada plano são escritos em Comercial > Planos, com texto livre e
// "Todos os recursos do <plano>" para herança. Mostra a lista como foi escrita: comparar
// com nomes fixos marcava todos os recursos dos planos maiores como não incluídos.
export function planFeatureList(resources: unknown): string[] {
  const list = Array.isArray(resources) ? resources.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map(item => item.trim()) : [];
  return list;
}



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
  return <main className="pricing-page"><header><span className="brand-logo-wrap"><AnimatedLogo /><img className="brand-lightbulb" src={bulbImage} alt="" /></span><a href="/">Entrar no portal</a></header><section className="pricing-hero"><small>PLANOS ANDRADE ENERGY</small><h1>Gestão completa para sua operação de energia</h1><p>Escolha o plano, confira os documentos vigentes e conclua o pagamento para receber seu convite de acesso.</p></section><section className="pricing-grid">{plans.map((plan:any)=><article className={plan.featured?"featured":""} key={plan.id}>{plan.featured?<em>DESTAQUE</em>:null}<h2>{plan.name}</h2><p>{planLimit(plan.limit)}</p><div><strong>{plan.monthly}</strong><small>/mês</small></div><span className="pricing-annual">Anual: <strong>{plan.annual}</strong></span><b>{plan.installment} no cartão</b><h3 className="pricing-features-title">Recursos do plano</h3><ul>{planFeatureList(plan.resources).map((item:string)=><li className="included" key={item}><i aria-hidden="true">✓</i><span>{item}</span></li>)}</ul><a href={`/assinar?plano=${encodeURIComponent(plan.id)}`}>Contratar plano</a></article>)}</section>{remotePlans===null?<p role="status">Carregando os planos atuais...</p>:!plans.length?<p role="status">{planError || "Planos indisponíveis no momento."}</p>:null}<footer><p>Os valores exibidos são administrados pela Andrade Energy. Parcelas podem variar em centavos por arredondamento do Asaas.</p><a href="/">Voltar ao portal</a></footer></main>;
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
    {kind === "politica" ? <section aria-label="Informações complementares de privacidade">
      <h2>Privacidade no portal e no Solar</h2><p>Informações complementares · atualização de 10/10/2026.</p>
      <h3>Responsável e atendimento</h3><p>Andrade Energy · CNPJ 40.363.047/0001-34. Para exercer seus direitos ou esclarecer o tratamento dos seus dados, escreva para <a href="mailto:andradeenergyltda@gmail.com">andradeenergyltda@gmail.com</a>. Não envie senhas, códigos de acesso ou documentos desnecessários por e-mail. A identidade poderá ser confirmada por um canal seguro.</p>
      <h3>Assistente e dados enviados</h3><p>Perguntas gerais e trechos recentes da conversa podem ser processados por Google e Groq, conforme a disponibilidade do serviço. Recursos de voz podem utilizar Google, Groq ou Microsoft Azure, conforme a configuração. Consultas reconhecidas de faturas, usinas e unidades usam o acesso autenticado do portal; não se deve presumir que todo texto livre esteja anonimizado. Evite informar dados pessoais desnecessários. A filtragem automática de alguns identificadores é uma proteção adicional, não uma garantia de anonimização.</p>
      <h3>Gravação de áudio</h3><p>A gravação web depende de autorização explícita e permissão do navegador. Ao ditar, o áudio é enviado ao serviço de transcrição; revise o texto antes de enviá-lo à conversa. A captura é limitada a 25 segundos e interrompida ao fechar o assistente ou ocultar a página. Interromper a gravação não elimina dados já enviados ao servidor ou provedor.</p>
      <h3>Cookies e armazenamento no navegador</h3><p>O portal usa cookie protegido para autenticação e armazenamento local para preferências, notificações lidas/ocultadas e informações da sessão. O serviço de proteção da hospedagem também pode usar cookies de segurança. Limpar dados do navegador não elimina os registros da plataforma.</p>
      <h3>Fornecedores, retenção e transferências</h3><p>Infraestrutura, comunicação e inteligência artificial podem envolver processamento fora do Brasil. Solicite pelo canal de privacidade informações sobre operadores, localização, retenção e mecanismos aplicáveis à transferência internacional. O encerramento da conversa não equivale à eliminação de registros nos fornecedores; dados de faturas e contratos também podem estar sujeitos a obrigações de conservação.</p>
      <h3>Seus direitos</h3><p>Você pode solicitar confirmação, acesso, correção, informações sobre compartilhamento, portabilidade e, quando cabível, oposição, revogação do consentimento, bloqueio ou eliminação. O canal de e-mail permanece disponível mesmo sem acesso à conta. Pedidos autenticados podem ser acompanhados na área de privacidade do perfil.</p>
    </section> : null}
    {policy ? <><p>Versão {policy.versao} · publicada em {new Date(policy.publicado_em).toLocaleDateString("pt-BR")}</p><div className="privacy-policy-content">{policy.conteudo}</div></> : <p role="status">{error || "Carregando documento vigente..."}</p>}
  </article></main>;
}

export default function App() {
  if (window.location.pathname === "/recuperar-senha") return <PasswordRecovery apiUrl={API_URL} mode="request" />;
  if (window.location.pathname === "/redefinir-senha") return <PasswordRecovery apiUrl={API_URL} mode="reset" />;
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

import PasswordRecovery from "./PasswordRecovery";

function focusInvoice(node: HTMLDivElement | null) {
  if (!node) return;
  node.querySelector("button")?.focus({preventScroll:true});
  node.scrollIntoView({block:"start"});
}
