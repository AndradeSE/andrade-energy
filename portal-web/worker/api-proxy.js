const COOKIE = "__Secure-andrade_web_session";
const SESSION_MARKER = "cookie-session";
const PRIMARY = "https://andrade-energy-api-vda.onrender.com";
// Preview portal (andrade-energy-portal-preview) talks to the Preview API andrade-energy-api-hml.
const UPSTREAMS = new Set([PRIMARY, "https://andrade-energy-api-homologacao.onrender.com", "https://andrade-energy-api-hml.onrender.com"]);
// Same routing the apps use: each production server publishes which one owns production right now.
const ROUTING = {
  RENDER_RESERVA_2: "https://andrade-energy-api-reserva2-producao.onrender.com",
  NETLIFY: "https://andrade-energy-api-reserva.netlify.app",
  RENDER_RESERVA: "https://andrade-energy-api-reserva-producao.onrender.com",
};
// Read the routing from every host, not only from Render: Netlify answers on /health.
const CONTROLS = [ROUTING.NETLIFY + "/health", ROUTING.RENDER_RESERVA + "/api/contingencia/estado", ROUTING.RENDER_RESERVA_2 + "/api/contingencia/estado"];
// With no routing known at all, use the reserve that is not on Render. Never guess the primary.
const FALLBACK = ROUTING.NETLIFY;
const PERSIST_KEY = "https://portal-routing.andradeenergy.com.br/executor";
let routed = { origin: null, revision: 0, until: 0 };
export function resolveRoutedOrigin(body) {
  if (!body || body.environment !== "production" || !Number.isSafeInteger(body.revision) || body.revision < 1) return null;
  if (body.executor === "RENDER") return PRIMARY;
  if ((body.executor === "RENDER_RESERVA_2" || body.executor === "NETLIFY" || body.executor === "RENDER_RESERVA") && body.contingency?.readyForFailover === true) return ROUTING[body.executor];
  return null;
}
// Last known owner survives new isolates: KV when bound, else the data center cache.
async function readPersisted(env) {
  try { const value = await env.ROUTING_KV?.get("executor", "json"); if (value?.origin) return value; } catch {}
  try { const hit = await globalThis.caches?.default?.match(PERSIST_KEY); if (hit) { const value = await hit.json(); if (value?.origin) return value; } } catch {}
  return null;
}
async function persist(env, value) {
  try { await env.ROUTING_KV?.put("executor", JSON.stringify(value)); } catch {}
  try { await globalThis.caches?.default?.put(PERSIST_KEY, new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=2592000" } })); } catch {}
}
async function remember(env, origin, revision, now, ttl = 60_000) {
  const changed = routed.origin !== origin;
  routed = { origin, revision, until: now + ttl };
  if (changed) await persist(env, { origin, revision, at: now });
}
async function productionOrigin(upstreamFetch, env, now = Date.now()) {
  if (routed.origin && now < routed.until) return routed.origin;
  // Read-only control calls only. Highest revision wins; a host that does not answer is ignored.
  const answers = await Promise.all(CONTROLS.map(async url => {
    try {
      const response = await upstreamFetch(url, { headers: { "Cache-Control": "no-cache" }, redirect: "manual", signal: AbortSignal.timeout(8_000) });
      if (!response.ok) return null;
      const body = await response.json();
      const origin = resolveRoutedOrigin(body);
      return origin ? { origin, revision: body.revision } : null;
    } catch { return null; }
  }));
  const best = answers.filter(Boolean).sort((a, b) => b.revision - a.revision)[0];
  if (best) { await remember(env, best.origin, best.revision, now); return best.origin; }
  // No control answered: keep the last confirmed owner (this isolate, then persisted), else the Netlify reserve.
  const known = routed.origin ? routed : await readPersisted(env);
  routed = { origin: known?.origin ?? FALLBACK, revision: known?.revision ?? 0, until: now + 15_000 };
  return routed.origin;
}
// Render's own answer for a suspended, sleeping or undeployed service: the app never saw the request.
function renderUnavailable(response) {
  return [429, 502, 503, 504].includes(response.status) && (response.headers.has("x-render-routing") || response.headers.has("cf-mitigated"));
}
export function resetRouting() { routed = { origin: null, revision: 0, until: 0 }; }
const TOKEN = /^[a-f0-9]{64}$/;
function json(data, status = 200, cookie) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(JSON.stringify(data), { status, headers });
}
function cookieFor(token, maxAge = 30 * 86400) {
  return `${COOKIE}=${token}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function sessionToken(request) {
  const matches = (request.headers.get("Cookie") ?? "").split(";").map(part => part.trim()).filter(part => part.startsWith(`${COOKIE}=`));
  if (matches.length !== 1) return null;
  const token = matches[0].slice(COOKIE.length + 1);
  return TOKEN.test(token) ? token : null;
}
export async function proxyApi(request, env = {}, upstreamFetch = fetch) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") return json({ message: "Origem não autorizada." }, 403);
  if (!["GET", "HEAD"].includes(request.method) && origin !== url.origin) return json({ message: "Origem necessária para esta operação." }, 403);
  const configuredOrigin = env.ANDRADE_API_ORIGIN ?? PRIMARY;
  if (!UPSTREAMS.has(configuredOrigin)) return json({ message: "Servidor do portal não configurado." }, 503);
  const production = configuredOrigin === PRIMARY;
  const upstreamOrigin = production ? await productionOrigin(upstreamFetch, env) : configuredOrigin;
  let token = sessionToken(request);
  const sessionBridge = url.pathname === "/api/auth/session";
  if (sessionBridge) {
    if (request.method !== "POST") return json({ message: "Método não permitido." }, 405);
    try {
      const text = await request.text();
      if (text.length > 4096) return json({ message: "Solicitação inválida." }, 400);
      const body = JSON.parse(text || "{}");
      if (!token && TOKEN.test(body.legacyToken ?? "")) token = body.legacyToken;
    } catch { return json({ message: "Solicitação inválida." }, 400); }
    if (!token) return json({ message: "Entre para continuar." }, 401);
  }
  const headers = new Headers();
  for (const name of ["Content-Type", "Accept", "Idempotency-Key", "X-Adesao-Chave"]) { const value = request.headers.get(name); if (value) headers.set(name, value); }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const path = sessionBridge ? "/api/auth/session" : url.pathname + url.search;
  const method = sessionBridge ? "GET" : request.method;
  const safe = ["GET", "HEAD"].includes(method);
  // Buffer the body so the same request can go to the reserve when Render refuses it before the app.
  const body = safe ? undefined : await request.arrayBuffer();
  const send = target => upstreamFetch(new URL(path, target), { method, headers, body, redirect: "manual", signal: AbortSignal.timeout(60_000) });
  const canFailOver = production && upstreamOrigin !== FALLBACK;
  let response;
  try {
    response = await send(upstreamOrigin);
    if (canFailOver && renderUnavailable(response)) {
      response = await send(FALLBACK);
      await remember(env, FALLBACK, routed.revision, Date.now());
    }
  } catch {
    // A network error may hide a write that arrived; only reads are repeated on the reserve.
    try {
      if (!(canFailOver && safe)) throw Error("sem reserva");
      response = await send(FALLBACK);
      await remember(env, FALLBACK, routed.revision, Date.now());
    } catch { return json({ message: "O servidor está indisponível. Tente novamente." }, 502, url.pathname === "/api/auth/logout" ? cookieFor("", 0) : undefined); }
  }
  if (url.pathname === "/api/auth/logout") {
    // Mesmo com falha de rede, o navegador encerra seu acesso local.
    return json({ message: response.ok ? "Sessão encerrada." : "Acesso local encerrado. Não foi possível confirmar a revogação no servidor." }, response.ok ? 200 : response.status, cookieFor("", 0));
  }
  if (response.status === 401 && token) return new Response(response.body, { status: 401, headers: { "Content-Type": response.headers.get("Content-Type") ?? "application/json", "Cache-Control": "no-store", "Set-Cookie": cookieFor("", 0) } });
  if (sessionBridge || url.pathname === "/api/auth/login") {
    const data = await response.json().catch(() => null);
    if (!response.ok) return json(data ?? { message: "Não foi possível entrar." }, response.status);
    const authenticated = sessionBridge ? token : data?.token;
    if (!TOKEN.test(authenticated ?? "")) return json({ message: "Resposta de autenticação inválida." }, 502);
    if (sessionBridge && (!data?.usuario || typeof data.usuario.id !== "string")) return json({ message: "Resposta de sessão inválida." }, 502);
    const safeData = sessionBridge ? { usuario: data.usuario, token: SESSION_MARKER } : { ...data, token: SESSION_MARKER };
    return json(safeData, 200, cookieFor(authenticated));
  }
  const responseHeaders = new Headers();
  for (const name of ["Content-Type", "Content-Disposition", "Location", "Retry-After"]) { const value = response.headers.get(name); if (value) responseHeaders.set(name, value); }
  responseHeaders.set("Cache-Control", "no-store"); responseHeaders.set("X-Content-Type-Options", "nosniff");
  if (token && response.ok) responseHeaders.set("Set-Cookie", cookieFor(token));
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}
