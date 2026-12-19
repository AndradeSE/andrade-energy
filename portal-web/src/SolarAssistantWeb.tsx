import { hasSolarMutation } from "../shared/solar-language.ts";
import { inheritAssistantUnitTarget } from "../shared/assistant-unit-query.ts";
import { SOLAR_WEB_UPDATES, solarSettingsRequest } from "./solarUpdates";
import { contractGuidance } from "./contractGuidance";
import { createGeminiLiveWeb, type LivePhase } from "./geminiLiveWeb";
import { apiFetch as fetch } from "./apiClient";
import { FormEvent, useEffect, useRef, useState } from "react";
import "./web-improvements.css";
import { accountIntent, answerAccountQuestion, type WebAssistantContext } from "./assistantAccountWeb";
import { planSolarFlow, solarTopic, type SolarFlow } from "./assistantFlows";
import { createAutomationExecutor, parseAutomationCommand, prepareAutomation, type AutomationDraft, type AutomationContext } from "./assistantAutomation";
import FloatingAssistantLauncher from "./FloatingAssistantLauncher";
import { createSolarWakeWeb, wakeRecognitionSupported } from "./solarWakeWeb";
import { minimizeAssistantText } from "./assistantPrivacy";
function launcherPreferenceKey(scope: string | undefined, variant: string) { try { return `andrade-solar-visible:${variant}:${JSON.parse(scope || "[]")[0] || "session"}`; } catch { return `andrade-solar-visible:${variant}:session`; } }
type Message = { role: "user" | "model"; text: string; answerId?: string; private?: boolean; section?: string; documents?: { label: string; url: string }[] };
function readVoiceConsent(scope: string | undefined, variant: string) {
  try {
    const accountId = JSON.parse(scope || "[]")[0];
    if (typeof accountId !== "string" || !accountId) return { key: null, values: {} };
    const key = `andrade-solar-voice-consent:v1:${variant}:${accountId}`;
    const stored = JSON.parse(localStorage.getItem(key) || "{}");
    return { key, values: stored ?? {} };
  } catch {
    return { key: null, values: {} };
  }
}
export default function SolarAssistantWeb({ apiUrl, token, variant, context, launcherAvailable, onNavigate, onFlow, onChanged }: { apiUrl: string; token: string; variant: "CONSUMIDOR" | "GERADOR"; context: WebAssistantContext; launcherAvailable: boolean; onNavigate: (section: string) => void; onFlow: (flow: SolarFlow) => Promise<string> | string; onChanged?: () => void }) {
  const [open, setOpen] = useState(false);
  const [activeDocument, setActiveDocument] = useState<{label: string; url: string} | null>(null);
  const documentDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = documentDialog.current;
    if (activeDocument && dialog && !dialog.open) dialog.showModal();
  }, [activeDocument]);
  const [voiceLevel,setVoiceLevel]=useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const launcherKey = launcherPreferenceKey(context.scope, variant);
  const [showLauncher, setShowLauncher] = useState(() => { try { return localStorage.getItem(launcherKey) !== "hidden"; } catch { return true; } });
  const settingsPanel = useRef<HTMLElement | null>(null);
  useEffect(() => { try { localStorage.setItem(launcherKey, showLauncher ? "visible" : "hidden"); } catch { /* Preference still applies this session. */ } }, [launcherKey, showLauncher]);
  useEffect(() => {
    if (!settingsOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setSettingsOpen(false); }
      if (event.key !== "Tab") return;
      const nodes = settingsPanel.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)");
      if (!nodes?.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [settingsOpen]);
  const [voicePreference] = useState(() => readVoiceConsent(context.scope, variant));
  const [accountVoiceAllowed, setAccountVoiceAllowed] = useState(voicePreference.values.accountVoiceAllowed === true);
  const accountVoiceRef = useRef(accountVoiceAllowed);
  useEffect(() => { const show = () => { stopMedia(); setSettingsOpen(true); }; window.addEventListener("andrade-solar-settings", show); return () => window.removeEventListener("andrade-solar-settings", show); }, []);
  const [liveConsent, setLiveConsent] = useState(voicePreference.values.liveConsent === true);
  const [livePhase, setLivePhase] = useState<LivePhase | null>(null);
  const [liveChecking, setLiveChecking] = useState(false);
  const [liveReady, setLiveReady] = useState(false);
  const [wakeListening, setWakeListening] = useState(false);
  const [wakeConsent, setWakeConsent] = useState(voicePreference.values.wakeConsent === true);
  const wakeSession = useRef<ReturnType<typeof createSolarWakeWeb> | null>(null);
  const liveCredential = useRef<{ token: string; model: string; expires: number } | null>(null);
  const liveCheck = useRef<AbortController | null>(null);
  const liveSession = useRef<ReturnType<typeof createGeminiLiveWeb> | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [processingMode, setProcessingMode] = useState<"query" | "writing">("query");
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(voicePreference.values.consent === true);
  useEffect(() => {
    if (!voicePreference.key) return;
    try {
      localStorage.setItem(voicePreference.key, JSON.stringify({ liveConsent, accountVoiceAllowed, wakeConsent, consent }));
    } catch { /* Settings still apply while the portal is open. */ }
  }, [voicePreference.key, liveConsent, accountVoiceAllowed, wakeConsent, consent]);
  const [recording, setRecording] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [draft, setDraft] = useState<AutomationDraft | null>(null);
  const executeAutomation = useRef(createAutomationExecutor());
  const latestConsumptionContext = useRef<{ scope: string | undefined; request: string } | null>(null);
  const voiceActivations = useRef(0);
  function resolveConsumptionRequest(text: string) {
    const previous = latestConsumptionContext.current;
    text = inheritAssistantUnitTarget(text, previous && previous.scope === context.scope ? previous.request : undefined);
    if (/^(?:e )?(?:no )?m[eê]s anterior[?!.]*$/i.test(text.trim()) && previous && previous.scope === context.scope) {
      return previous.request.replace(/\s+no mes anterior(?=[?!.]*$)/i, "").replace(/[?!.]+$/, "") + " no mes anterior";
    }
    if (accountIntent(text) !== "latest-consumption") return text;
    if (/\b(?:do|da|de)\s+\S/i.test(text) || /\b(?:UC|unidade)\s+(?:final\s+)?\d/i.test(text)) return text;
    return previous && previous.scope === context.scope ? previous.request : text;
  }
  const automationScope = useRef(context.scope);
  automationScope.current = context.scope;
  const controller = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const active = useRef(true);
  const submitting = useRef(false);
  const acceptingAudio = useRef(false);
  const mediaGeneration = useRef(0);
  const microphoneSupported = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  function stopMedia() {
    wakeSession.current?.stop(); wakeSession.current = null;
    mediaGeneration.current += 1;
    liveCheck.current?.abort(); liveCheck.current = null; liveCredential.current = null;
    if (active.current) { setLiveChecking(false); setLiveReady(false); }
    liveSession.current?.stop(); liveSession.current = null;
    acceptingAudio.current = false;
    if (timer.current) clearTimeout(timer.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    audio.current?.pause();
    if (audio.current?.src.startsWith("blob:")) URL.revokeObjectURL(audio.current.src);
    audio.current = null;
  }
  useEffect(() => {
    active.current = true;
    function hidden() { if (document.hidden) { stopMedia(); setRecording(false); setVoiceBusy(false); } }
    document.addEventListener("visibilitychange", hidden);
    return () => { active.current = false; controller.current?.abort(); stopMedia(); document.removeEventListener("visibilitychange", hidden); };
  }, [token]);
  useEffect(() => { setDraft(null); stopMedia(); setLivePhase(null); }, [context.scope]);
  useEffect(() => { if (messages.length > 40) setMessages(current => current.slice(-40)); }, [messages.length]);
  useEffect(() => {
    if (!draft) return;
    const timeout = setTimeout(() => setDraft(current => current === draft ? null : current), Math.max(0, draft.preparedAt + 300_000 - Date.now()));
    return () => clearTimeout(timeout);
  }, [draft]);
  function automationContext(): AutomationContext {
    if (!context.scope) throw new Error("Não foi possível confirmar o ambiente da conta.");
    return { variant, scope: context.scope, allowedSections: context.allowedSections ?? [], plantId: context.plantId };
  }
  function automationIO(signal?: AbortSignal) {
    const expectedScope = context.scope;
    const send = async (path: string, method = "GET", body?: Record<string, unknown>) => {
      const response = await fetch(`${apiUrl}${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message ?? "Não foi possível concluir a operação. Consulte o cadastro antes de repetir.");
      return data;
    };
    return { get: (path: string) => send(path), change: (path: string, method: "PUT" | "PATCH", body: Record<string, unknown>) => send(path, method, body), isCurrent: () => active.current && automationScope.current === expectedScope };
  }
  async function confirmAutomation() {
    if (!draft || submitting.current || busy || recording) return;
    submitting.current = true; setBusy(true); setProcessingMode("writing"); setError("");
    const confirmed = draft;
    setDraft(null); // A lost response cannot leave a repeatable confirmation button.
    try {
      await executeAutomation.current(confirmed, automationContext(), automationIO());
      if (active.current && automationScope.current === confirmed.scope) {
        setMessages(current => [...current, { role: "model", private: true, text: `Alteração salva em ${confirmed.targetLabel}: ${confirmed.command.field} = ${confirmed.command.value}.`, section: confirmed.section }]);
        onChanged?.();
      }
    } catch (reason) { if (active.current && automationScope.current === confirmed.scope) setError(reason instanceof Error ? reason.message : "Não foi possível confirmar a alteração. Consulte o cadastro antes de repetir."); }
    finally { submitting.current = false; if (active.current) setBusy(false); }
  }
  async function request(path: string, body: unknown, signal?: AbortSignal) {
    const response = await fetch(`${apiUrl}/assistente/${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }) }, body: body instanceof FormData ? body : JSON.stringify(body), signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message ?? (response.status === 404 ? "O Solar ainda não está disponível neste ambiente." : "Não foi possível consultar o Solar."));
    return data;
  }
  async function runSequence(steps: string[], signal: AbortSignal, voice: boolean) {
    if (steps.length > 12) return "Divida o pedido em até 12 etapas.";
    const scope = context.scope;
    const plan = steps.map(step => {
      const intent = accountIntent(step);
      const flow = ["latest-consumption", "average-consumption"].includes(intent ?? "") ? null : planSolarFlow(step, variant, context.allowedSections ?? []);
      return { step, intent, flow };
    });
    if (plan.some(({ step, intent, flow }) => hasSolarMutation(step) || flow?.selection ||
        (flow?.mode && !["meterReading", "rateio", "notifications"].includes(flow.mode)) ||
        (!flow && (!intent || intent === "review")))) {
      return "Há uma etapa que precisa ser feita separadamente. Posso encadear navegação e consultas da conta atual.";
    }
    if (voice && plan.some(({ intent, flow }) => intent && !flow) && !accountVoiceRef.current) {
      return "Autorize Ler dados da conta por voz nas configurações da Solar.";
    }
    const results: string[] = [];
    const documents: NonNullable<Message["documents"]> = [];
    for (const { step, flow } of plan) {
      if (signal.aborted || !active.current || automationScope.current !== scope) return "A sequência foi interrompida porque o contexto mudou.";
      try {
        if (flow) {
          results.push(await onFlow(flow));
          continue;
        }
        const reply = await answerAccountQuestion(step, context, async path => {
          const response = await fetch(apiUrl + path, { headers: { Authorization: "Bearer " + token }, signal });
          if (!response.ok) throw new Error("Consulta indisponível");
          return response.json();
        });
        if (signal.aborted || !active.current || automationScope.current !== scope) return "A sequência foi interrompida porque o contexto mudou.";
        if (reply) {
          results.push(reply.text);
          documents.push(...(reply.documents ?? []));
        }
      } catch {
        results.push("A etapa " + (results.length + 1) + " não pôde ser concluída.");
        break;
      }
    }
    const text = results.join("\n\n");
    if (!signal.aborted && active.current && automationScope.current === scope) {
      setMessages(current => [...current, { role: "model", private: true, text, documents }]);
    }
    return text;
  }

  function sequenceSteps(text: string) {
    return /^(?:abra|acesse|consulte|mostre)\b/i.test(text)
      ? text.split(/\s*;\s*|\s+(?:e depois|depois|em seguida)\s+/i).filter(Boolean)
      : [text];
  }

  async function voiceQuery(text: string, signal: AbortSignal): Promise<string> {
    if (!active.current || signal.aborted) return "Conversa encerrada.";
    const steps = sequenceSteps(text);
    if (steps.length > 1) return runSequence(steps, signal, true);
    if (solarSettingsRequest(text)) { setSettingsOpen(true); return SOLAR_WEB_UPDATES; }
    if (accountIntent(resolveConsumptionRequest(text)) && !accountVoiceRef.current) return "Autorize Ler dados da conta por voz em Menu lateral → Configurações da Solar para ouvir consultas pessoais.";
    const command = parseAutomationCommand(text);
    if (command) {
      const prepared = await prepareAutomation(command, automationContext(), automationIO(signal));
      if (!signal.aborted && active.current) setDraft(prepared);
      return "Alteração preparada na tela. Revise e pressione Confirmar e salvar no portal. Ainda não foi salva.";
    }
    const flow = ["latest-consumption", "average-consumption", "overdue-charges", "contract-document"].includes(accountIntent(resolveConsumptionRequest(text)) ?? "") ? null : planSolarFlow(text, variant, context.allowedSections ?? []);
    if (flow) return onFlow(flow);
    const reply = await answerAccountQuestion(resolveConsumptionRequest(text), context, async path => {
      const response = await fetch(`${apiUrl}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message ?? "Não foi possível consultar sua conta.");
      return data;
    });
    if (reply) {
      if (!signal.aborted && active.current && automationScope.current === context.scope && ["latest-consumption", "average-consumption"].includes(accountIntent(text) ?? "")) latestConsumptionContext.current = { scope: context.scope, request: resolveConsumptionRequest(text) };
      if (!signal.aborted && active.current && automationScope.current === context.scope) {
        setMessages(current => [...current, { role: "model", text: reply.text, private: true, section: reply.section, documents: reply.documents }]);
        if (reply.documents?.length === 1) setActiveDocument(reply.documents[0]);
      }
      return reply.text;
    }
    return "Recursos disponíveis neste acesso: " + (context.allowedSections ?? []).join(", ") + ". Não há uma consulta autenticada reconhecida para esse pedido; não invente dados nem ações.";
  }
  async function authorizeLive(value: boolean) {
    setLiveConsent(value); setLiveReady(false); setError("");
    liveCheck.current?.abort(); liveCredential.current = null;
    if (!value) { stopMedia(); setLivePhase(null); setWakeListening(false); setLiveChecking(false); return; }
    const check = new AbortController(); liveCheck.current = check; setLiveChecking(true);
    const timeout = setTimeout(() => check.abort(), 12_000);
    try {
      const data = await request("live-token", { liveAudioConsent: true }, check.signal);
      if (check.signal.aborted || !active.current) return;
      if (typeof data.token !== "string" || !/^[a-z0-9][a-z0-9.-]{5,90}$/.test(data.model ?? "")) throw new Error("Sessão de voz indisponível.");
      liveCredential.current = { token: data.token, model: data.model, expires: Date.now() + 45_000 }; setLiveReady(true);
    } catch (reason) {
      if (active.current && liveCheck.current === check) setError(reason instanceof Error && reason.name !== "AbortError" ? reason.message : "A verificação de voz demorou demais. Tente novamente.");
    } finally { clearTimeout(timeout); if (active.current && liveCheck.current === check) setLiveChecking(false); }
  }
  function startLive(wakeContext?: AudioContext) {
    if (!liveConsent || liveSession.current || busy || recording || voiceBusy) { void wakeContext?.close(); return; }
    const cached = liveCredential.current;
    stopMedia(); setError(""); setDraft(null);
    let connected = false;
    const session = createGeminiLiveWeb({
      audioContext: wakeContext, activateByName: Boolean(wakeContext),
      greeting: () => {
        const activation = voiceActivations.current++;
        const phrases = ["Opa, tô aqui!", "Pode falar!", "Tô ouvindo!", "Oi, pode falar."];
        const firstName = context.userFirstName?.match(/^[\p{L}\p{M}'’-]{1,40}$/u)?.[0];
        return activation === 0
          ? firstName ? `Olá, ${firstName}! Como posso ajudar?` : "Olá! Como posso ajudar?"
          : phrases[(activation - 1) % phrases.length];
      },
      token: signal => cached && cached.expires > Date.now() ? Promise.resolve(cached) : request("live-token", { liveAudioConsent: true }, signal),
      query: voiceQuery,
      onLevel: value=>{if(active.current)setVoiceLevel(value);},
      onPhase: phase => {
        if (!active.current) return;
        setLivePhase(phase);
        if (phase === "listening" && !connected) {
          connected = true;
          setOpen(false);
        }
      },
      onText: (role, text) => { if (active.current) setMessages(current => [...current, { role, text, private: true }]); },
      onEnd: message => { liveSession.current = null; if (active.current) { setLivePhase(null); if (message) setError(message); } },
    });
    liveSession.current = session; void session.start();
  }
  function armWake() {
    if (wakeSession.current) { wakeSession.current.stop(); wakeSession.current = null; return; }
    if (!liveConsent || !wakeConsent || livePhase || busy || recording || voiceBusy) return;
    setError("");
    try {
      wakeSession.current = createSolarWakeWeb({
        onListening: () => { if (active.current) setWakeListening(true); },
        onEnd: message => { wakeSession.current = null; if (active.current) { setWakeListening(false); if (message) setError(message); } },
        onWake: audioContext => { if (!active.current) { void audioContext.close(); return; } setOpen(true); startLive(audioContext); },
      });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível ativar a chamada por voz."); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || submitting.current || busy || recording) return;
    submitting.current = true;

    const command = parseAutomationCommand(text);
    const flow = ["latest-consumption", "average-consumption", "overdue-charges", "contract-document"].includes(accountIntent(resolveConsumptionRequest(text)) ?? "") ? null : planSolarFlow(text, variant, context.allowedSections ?? []);
    const steps = sequenceSteps(text);
    const privateQuestion = Boolean(steps.length > 1 || command || accountIntent(resolveConsumptionRequest(text)) || solarTopic(text, variant));
    const history = messages.filter(message => !message.private).slice(-8).map(({ role, text }) => ({ role, text: minimizeAssistantText(text.slice(0, 1200)) }));
    setMessages(current => [...current, { role: "user", text, private: privateQuestion }]); setQuestion(""); setBusy(true); setProcessingMode("query"); setError("");
    controller.current = new AbortController();
    const queryController = controller.current;
    const timeout = setTimeout(() => { if (active.current) setError("A consulta demorou mais que o esperado. Tente novamente."); queryController.abort(); }, 25_000);
    setDraft(null);
    try {
      if (steps.length > 1) {
        const result = await runSequence(steps, queryController.signal, false);
        if (result.startsWith("Há uma etapa") || result.startsWith("Divida")) setError(result);
        return;
      }
      if (solarSettingsRequest(text)) { setSettingsOpen(true); setMessages(current => [...current, { role: "model", text: SOLAR_WEB_UPDATES }]); return; }
      if (command) {
        const prepared = await prepareAutomation(command, automationContext(), automationIO(controller.current.signal));
        if (active.current) setDraft(prepared);
        return;
      }
      if (/o que (voce|você|a solar) (pode|consegue)|suas funcoes|suas funções/i.test(text)) {
        setMessages(current => [...current, { role: "model", private: true, text: `Posso abrir os fluxos disponíveis neste acesso: ${(context.allowedSections ?? []).join(", ")}. Também consulto notificações e dados da UC/usina selecionada. Posso salvar nome, e-mail e telefone do perfil ou de clientes autorizados, nome da usina selecionada e apelido de UC própria, após revisão e confirmação aqui. As demais operações continuam no formulário correspondente.` }]);
        return;
      }
      if (flow) {
        const result = await onFlow(flow);
        if (active.current) setMessages(current => [...current, { role: "model", text: result, private: true }]);
        return;
      }
      if (solarTopic(text, variant) && /\b(abrir|abra|selecione|selecionar|trocar|troque|configurar|configure|editar|edite)\b/i.test(text)) throw new Error("Esse fluxo não está disponível no seu ambiente atual. Peça as funções disponíveis para conferir seu acesso.");
      const guidance = contractGuidance(text, variant);
      if (guidance) { setMessages(current => [...current, { role: "model", text: guidance, private: true }]); return; }
      const accountReply = await answerAccountQuestion(resolveConsumptionRequest(text), context, async path => {
        const response = await fetch(`${apiUrl}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.current!.signal });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message ?? "Não foi possível consultar os dados da sua conta.");
        return data;
      });
      if (accountReply) {
        if (active.current && automationScope.current === context.scope && ["latest-consumption", "average-consumption"].includes(accountIntent(text) ?? "")) latestConsumptionContext.current = { scope: context.scope, request: resolveConsumptionRequest(text) };
        if (active.current && automationScope.current === context.scope) {
          setMessages(current => [...current, { role: "model", text: accountReply.text, private: true, section: accountReply.section, documents: accountReply.documents }]);
          if (accountReply.documents?.length === 1) setActiveDocument(accountReply.documents[0]);
        }
        return;
      }
      const data = await request("responder", { question: minimizeAssistantText(text), variant: variant.toLowerCase(), history }, controller.current.signal);
      if (!data.answer || typeof data.answer !== "string") throw new Error("O Solar não retornou uma resposta. Tente novamente.");
      if (active.current) setMessages(current => [...current, { role: "model", text: data.answer, answerId: data.voiceAnswerId }]);
    } catch (reason) { if (active.current && !(reason instanceof DOMException && reason.name === "AbortError")) setError(reason instanceof Error ? reason.message : "Não foi possível responder."); }
    finally { clearTimeout(timeout); submitting.current = false; if (active.current) setBusy(false); }
  }
  async function speak(answerId: string) {
    if (voiceBusy || recording || livePhase) return;
    setVoiceBusy(true); setError("");
    const generation = mediaGeneration.current;
    try {
      const data = await request("voz", { answerId });
      if (!active.current || document.hidden || generation !== mediaGeneration.current) return;
      if (typeof data.audio !== "string" || data.audio.length > 8_000_000 || data.mimeType !== "audio/wav") throw new Error("Resposta de áudio inválida.");
      stopMedia();
      const bytes = Uint8Array.from(atob(data.audio), char => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
      const player = new Audio(url); audio.current = player;
      player.onended = () => { URL.revokeObjectURL(url); if (audio.current === player) audio.current = null; };
      await player.play();
    } catch (reason) { if (active.current) setError(reason instanceof Error ? reason.message : "Não foi possível reproduzir a voz."); }
    finally { if (active.current) setVoiceBusy(false); }
  }
  async function dictate() {
    setDraft(null);
    if (recording) { recorder.current?.stop(); return; }
    if (!consent || busy || voiceBusy || !microphoneSupported) return;
    setError(""); setVoiceBusy(true);
    const generation = mediaGeneration.current;
    try {
      const captured = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current || document.hidden || generation !== mediaGeneration.current) { captured.getTracks().forEach(track => track.stop()); return; }
      stream.current = captured;
      const mimeType = ["audio/webm", "audio/mp4"].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("Este navegador não oferece um formato de gravação compatível.");
      const recordingDevice = new MediaRecorder(captured, { mimeType }); recorder.current = recordingDevice;
      const chunks: Blob[] = []; let size = 0; acceptingAudio.current = true;
      recordingDevice.ondataavailable = event => { size += event.data.size; chunks.push(event.data); if (size > 1_900_000 && recordingDevice.state === "recording") recordingDevice.stop(); };
      recordingDevice.onstop = async () => {
        captured.getTracks().forEach(track => track.stop()); if (timer.current) clearTimeout(timer.current);
        if (!active.current) return;
        setRecording(false);
        if (!acceptingAudio.current || document.hidden) { setVoiceBusy(false); return; }
        acceptingAudio.current = false;
        try {
          if (size > 2_000_000) throw new Error("Gravação muito longa. Tente uma frase mais curta.");
          const form = new FormData(); form.append("audioConsent", "true"); form.append("audio", new Blob(chunks, { type: mimeType }), mimeType === "audio/webm" ? "fala.webm" : "fala.m4a");
          const data = await request("transcrever", form);
          if (active.current && generation === mediaGeneration.current && typeof data.text === "string") setQuestion(data.text.slice(0, 1200));
        } catch (reason) { if (active.current) setError(reason instanceof Error ? reason.message : "Não foi possível transcrever."); }
        finally { if (active.current) setVoiceBusy(false); }
      };
      recordingDevice.start(1000); setRecording(true);
      timer.current = setTimeout(() => { if (recordingDevice.state === "recording") recordingDevice.stop(); }, 25_000);
    } catch (reason) { stopMedia(); if (active.current) { setVoiceBusy(false); setError(reason instanceof Error ? reason.message : "Não foi possível acessar o microfone."); } }
  }
  function close() { if (busy) return; setDraft(null); setOpen(false); if (!wakeSession.current && !liveSession.current) stopMedia(); setRecording(false); setVoiceBusy(false); }
  const solarRoot = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open || settingsOpen || activeDocument) return;
    function dismissOutside(event: MouseEvent) {
      if (!solarRoot.current || event.composedPath().includes(solarRoot.current)) return;
      if (busy) setOpen(false);
      else close();
    }
    document.addEventListener("click", dismissOutside, true);
    return () => document.removeEventListener("click", dismissOutside, true);
  });
  return <aside ref={solarRoot} className="solar-web">
    {activeDocument ? <dialog ref={documentDialog} className="solar-document-dialog" aria-label={activeDocument.label} onClose={() => setActiveDocument(null)}>
      <header>
        <strong>{activeDocument.label}</strong>
        <a href={activeDocument.url} target="_blank" rel="noopener noreferrer">Abrir em nova aba</a>
        <button type="button" aria-label="Fechar PDF" onClick={() => documentDialog.current?.close()}>×</button>
      </header>
      <iframe src={activeDocument.url} title={activeDocument.label} referrerPolicy="no-referrer" />
    </dialog> : null}
    {settingsOpen ? <div className="solar-settings-backdrop"><section ref={settingsPanel} className="solar-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="solar-settings-title"><header><h2 id="solar-settings-title">Configurações da Solar</h2><button type="button" autoFocus aria-label="Fechar configurações" onClick={() => setSettingsOpen(false)}>×</button></header><div className="solar-settings-content" tabIndex={0} role="region" aria-label="Preferências da Solar"><label><span><strong>Mostrar Solar na tela</strong><small>Exibe o botão flutuante; o menu continua disponível.</small></span><input type="checkbox" checked={showLauncher} onChange={event => setShowLauncher(event.target.checked)} /></label><label><span><strong>Conversa por voz</strong><small>Autorizo enviar minha voz e as respostas autorizadas ao Google Gemini quando eu iniciar uma conversa por voz.</small></span><input type="checkbox" checked={liveConsent} onChange={event => void authorizeLive(event.target.checked)} /></label><label><span><strong>Ler dados da conta por voz</strong><small>Permite enviar as respostas de consultas pessoais ao Gemini para falar. Não use perto de terceiros se contiver dados privados.</small></span><input type="checkbox" checked={accountVoiceAllowed} onChange={event => { accountVoiceRef.current = event.target.checked; setAccountVoiceAllowed(event.target.checked); if (!event.target.checked) { stopMedia(); setLivePhase(null); } }} /></label><label><span><strong>Transcrição online</strong><small>Autorizo o envio da gravação ditada ao serviço de transcrição. Não dite senhas nem códigos.</small></span><input type="checkbox" checked={consent} onChange={event => { setConsent(event.target.checked); if (!event.target.checked) { stopMedia(); setRecording(false); setVoiceBusy(false); } }} /></label><label><span><strong>Início por voz da Solar</strong><small>Autorizo a escuta pelo navegador, que pode enviar o áudio ao serviço de reconhecimento.</small></span><input type="checkbox" checked={wakeConsent} onChange={event => { setWakeConsent(event.target.checked); if (!event.target.checked) { wakeSession.current?.stop(); wakeSession.current = null; setWakeListening(false); } }} /></label><button type="button" disabled={!wakeListening && (!liveConsent || !wakeConsent || liveChecking || busy || recording || voiceBusy || !wakeRecognitionSupported())} onClick={armWake}>{wakeListening ? "Desativar chamada por voz" : "Ativar chamada por voz"}</button><p role="status">{wakeListening ? "Microfone ativo · diga Solar." : "A chamada dura até um minuto. Ative novamente quando desejar; As escolhas são lembradas nesta conta e neste navegador. Você pode desmarcá-las aqui."}</p>{error ? <p role="alert">{error}</p> : null}<details className="solar-intro"><summary>Privacidade no Solar</summary><p>Perguntas gerais e trechos recentes da conversa são enviados aos provedores de IA configurados, incluindo Google e Groq quando houver fallback. Não informe senhas, códigos ou dados pessoais desnecessários. Consultas reconhecidas da conta são tratadas pelos fluxos autenticados do portal. A ocultação automática de alguns identificadores no texto é uma proteção adicional, não uma garantia de anonimização.</p><a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de privacidade e seus direitos</a></details></div></section></div> : null}
    {(livePhase || (showLauncher && launcherAvailable)) ? <FloatingAssistantLauncher busy={busy || voiceBusy || livePhase === "connecting"} open={open} voiceLevel={voiceLevel} voiceActive={Boolean(livePhase && livePhase !== "connecting")} onOpen={() => { if (open) close(); else setOpen(true); }} /> : null}
    {!open && wakeListening ? <button className="solar-wake-status" type="button" onClick={() => { wakeSession.current?.stop(); wakeSession.current = null; }}>Ouvindo “Solar” · parar</button> : null}
    {open ? <section id="solar-web-panel" aria-label="Assistente Solar">
      <header className="solar-panel-header">
        <button className="solar-back" type="button" aria-label="Fechar assistente" title="Voltar" onClick={close}>‹</button>
        <span><strong>Solar</strong><small>Consultas e ações da sua conta</small></span>
        <div className="solar-header-actions">
          <button type="button" aria-label="Configurações da Solar" title="Configurações da Solar" onClick={() => { stopMedia(); setSettingsOpen(true); }}>⚙</button>
          <button className="solar-clear" type="button" disabled={busy || voiceBusy || recording} onClick={() => { stopMedia(); setDraft(null); latestConsumptionContext.current = null; setMessages([]); setError(""); }}>Limpar</button>
        </div>
      </header>
      <div className="solar-panel-content">
      {messages.length === 0 ? <div className="solar-empty"><strong>Como posso ajudar?</strong><p>Escreva sua pergunta ou use o microfone.</p></div> : null}
      <div className="solar-messages" role="log" aria-live="polite">{messages.map((item, index) => <article key={index} className={`solar-${item.role}`}><small>{item.role === "user" ? "Você" : "Solar"}{item.private && item.role === "model" ? " · consulta da conta" : ""}</small><p>{item.text}</p>{item.answerId ? <button disabled={voiceBusy || recording || Boolean(livePhase)} type="button" onClick={() => void speak(item.answerId!)}>Ouvir resposta</button> : null}{item.documents?.map(document => <button type="button" key={document.url} onClick={() => setActiveDocument(document)}>{document.label}</button>)}{item.section ? <button type="button" onClick={() => onNavigate(item.section!)}>Abrir {item.section}</button> : null}</article>)}{busy ? <p role="status" aria-label="Solar está pensando" className="solar-thinking"><span aria-hidden="true">●</span><span aria-hidden="true">●</span><span aria-hidden="true">●</span></p> : null}</div>
      {error ? <p className="solar-error" role="alert">{error}</p> : null}
      {busy && processingMode === "query" ? <button type="button" onClick={() => { controller.current?.abort(); setError("Consulta cancelada."); }}>Cancelar consulta</button> : null}
      {draft ? <div className="solar-confirmation" role="region" aria-label="Revisar alteração"><strong>Revisar alteração</strong><p>{draft.targetLabel}</p><dl><dt>Campo</dt><dd>{({ nome: "Nome", email: "E-mail", telefone: "Telefone", apelido: "Apelido" })[draft.command.field]}</dd><dt>Valor atual</dt><dd>{String(draft.before[draft.command.field] ?? "Não informado")}</dd><dt>Novo valor</dt><dd>{draft.command.value}</dd></dl><p>A confirmação vale por 5 minutos, neste ambiente.</p><button type="button" disabled={busy || recording} onClick={() => void confirmAutomation()}>Confirmar e salvar</button><button type="button" disabled={busy} onClick={() => setDraft(null)}>Cancelar alteração</button></div> : null}
      </div>
      <form className="solar-composer" onSubmit={event => void submit(event)}>
        {livePhase || recording || voiceBusy || liveChecking || liveReady ? <p className="solar-voice-status" role="status">{livePhase === "connecting" || liveChecking ? "Conectando…" : livePhase === "speaking" ? "Solar está falando…" : livePhase === "listening" ? "Pode falar" : recording ? "Microfone ativo" : voiceBusy ? "Processando…" : "Voz pronta para iniciar."}</p> : null}
        <div className="solar-input-pill">
          <textarea id="solar-question" aria-label="Sua pergunta" maxLength={1200} value={question} onChange={event => { setDraft(null); setQuestion(event.target.value); }} placeholder="Escreva sua pergunta" rows={1} disabled={busy || recording || Boolean(livePhase)} onKeyDown={event => {
            // Enter envia, como nos chats; Shift+Enter pula linha. Durante a composição (acentos), não envia.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && question.trim()) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); }
          }}/>
          {question.trim() && !recording ? <button className="solar-send" type="submit" aria-label="Enviar pergunta" title="Enviar pergunta" disabled={busy || Boolean(livePhase)}>↑</button> :
            microphoneSupported ? <button className="solar-mic" type="button" aria-label={recording ? "Parar e transcrever" : "Ditar mensagem"} title={recording ? "Parar e transcrever" : "Ditar mensagem"} disabled={busy || Boolean(livePhase) || (voiceBusy && !recording)} onClick={() => { if (consent) void dictate(); else setSettingsOpen(true); }}><span aria-hidden="true"><i /></span></button> : null}
          <button className="solar-wave" type="button" aria-label={livePhase ? "Encerrar conversa por voz" : "Iniciar conversa por voz"} title={livePhase ? "Encerrar conversa por voz" : "Iniciar conversa por voz"} aria-pressed={Boolean(livePhase)} disabled={!livePhase && (liveChecking || busy || recording || voiceBusy || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined")} onClick={() => { if (livePhase) stopMedia(); else if (liveConsent) startLive(); else setSettingsOpen(true); }}>
            {[7, 16, 10, 5].map((size, index) => <i key={size} aria-hidden="true" style={{ height: size, transform: `scaleY(${1 + voiceLevel * (1.1 - index * .2)})` }} />)}
          </button>
        </div>
      </form>
    </section> : null}
  </aside>;
}
