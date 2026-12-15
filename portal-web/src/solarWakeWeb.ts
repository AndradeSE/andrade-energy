type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onstart: (() => void) | null; onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start(): void; abort(): void;
};
type RecognitionWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
export function wakeRecognitionSupported() {
  const browser = window as RecognitionWindow;
  return Boolean(browser.SpeechRecognition || browser.webkitSpeechRecognition);
}
export function containsSolarCall(text: string) {
  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().replace(/\s+/g, " ");
  return /^(solar|soular|so lar)$/.test(normalized);
}
// Same 880 Hz, 140 ms tone and fade as the native app.
export function activationSamples() {
  return Float32Array.from({ length: 2240 }, (_, i) => Math.round(Math.sin(2 * Math.PI * 880 * i / 16000) * 8000 * Math.min(1, i / 160, (2239 - i) / 160)) / 32768);
}
export function createSolarWakeWeb(options: { onListening: () => void; onWake: (context: AudioContext) => void; onEnd: (error?: string) => void }) {
  const browser = window as RecognitionWindow;
  const Constructor = browser.SpeechRecognition || browser.webkitSpeechRecognition;
  if (!Constructor) throw new Error("Este navegador não permite chamar Solar por voz. Use Iniciar conversa por voz.");
  const recognition = new Constructor();
  const context = new AudioContext();
  let closed = false, transferred = false;
  let restart: ReturnType<typeof setTimeout> | undefined;
  const expire = setTimeout(() => stop("Escuta encerrada após um minuto. Ative novamente para chamar Solar."), 60_000);
  function stop(error?: string) {
    if (closed) return;
    closed = true; clearTimeout(expire); clearTimeout(restart);
    document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", hidden);
    recognition.onstart = recognition.onend = recognition.onerror = recognition.onresult = null;
    recognition.abort();
    if (!transferred) void context.close().catch(() => undefined);
    options.onEnd(error);
  }
  function hidden() { stop(); }
  recognition.lang = "pt-BR"; recognition.continuous = true; recognition.interimResults = false;
  recognition.onstart = options.onListening;
  recognition.onresult = event => {
    if (closed || document.hidden) return;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (!containsSolarCall(event.results[i][0]?.transcript ?? "")) continue;
      transferred = true; stop();
      options.onWake(context);
      break;
    }
  };
  recognition.onerror = event => {
    if (event.error === "no-speech") return;
    stop(event.error === "not-allowed" || event.error === "service-not-allowed" ? "Permita o microfone para chamar Solar por voz." : "A escuta por voz foi interrompida. Tente novamente.");
  };
  recognition.onend = () => {
    if (!closed) restart = setTimeout(() => { if (!closed) { try { recognition.start(); } catch { stop("Não foi possível retomar a escuta."); } } }, 250);
  };
  document.addEventListener("visibilitychange", hidden); window.addEventListener("pagehide", hidden);
  void context.resume().catch(() => stop("Não foi possível ativar o áudio."));
  try { recognition.start(); } catch { stop("Não foi possível iniciar a escuta por voz."); }
  return { stop };
}
