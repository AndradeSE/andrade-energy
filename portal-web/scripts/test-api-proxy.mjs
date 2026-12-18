import { strict as assert } from "node:assert";
import { test } from "node:test";
import { proxyApi, resetRouting } from "../worker/api-proxy.js";
const origin = "https://portal.example";
const token = "a".repeat(64);
const PRIMARY = "https://andrade-energy-api-vda.onrender.com";
const NETLIFY = "https://andrade-energy-api-reserva.netlify.app";
const isControl = url => /\/health$|\/api\/contingencia\/estado$/.test(String(url));
const state = executor => Response.json({ environment: "production", revision: 3, executor, contingency: { readyForFailover: true } });
function request(path, method = "GET", options = {}) {
  return new Request(origin + path, { method, headers: { ...(method !== "GET" ? { Origin: origin } : {}), ...options.headers }, ...(options.body ? { body: options.body } : {}) });
}
test("controle confirma o principal (prepara os testes seguintes)", async () => {
  resetRouting();
  const seen = [];
  await proxyApi(request("/api/ping"), {}, async url => { if (isControl(url)) return state("RENDER"); seen.push(String(url)); return Response.json({}); });
  assert.deepEqual(seen, [PRIMARY + "/api/ping"]);
});
test("login guarda token só em cookie HttpOnly, Secure e SameSite", async () => {
  const response = await proxyApi(request("/api/auth/login", "POST", { body: '{"email":"test@example.invalid"}' }), {}, async (url, options) => {
    assert.equal(String(url), "https://andrade-energy-api-vda.onrender.com/api/auth/login");
    assert.equal(options.headers.has("Cookie"), false);
    return Response.json({ token, usuario: { id: "synthetic" } });
  });
  assert.equal((await response.json()).token, "cookie-session");
  for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/api"]) assert.ok(response.headers.get("Set-Cookie").includes(attribute));
});
test("cookie fornece credencial real; ignora Authorization informado no navegador", async () => {
  const response = await proxyApi(request("/api/faturas", "GET", { headers: { Cookie: `__Secure-andrade_web_session=${token}`, Authorization: "Bearer attacker" } }), {}, async (_url, options) => {
    assert.equal(options.headers.get("Authorization"), `Bearer ${token}`);
    return Response.json([]);
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});
test("não encaminha credenciais ou aceita destinos externos", async () => {
  let contacted = false;
  const fetchMock = async () => { contacted = true; return Response.json({}); };
  assert.equal((await proxyApi(request("/api/faturas"), { ANDRADE_API_ORIGIN: "https://attacker.invalid" }, fetchMock)).status, 503);
  assert.equal(contacted, false);
});
test("mutações recusam origem ausente ou estrangeira e cross-site", async () => {
  for (const headers of [{}, { Origin: "https://attacker.invalid" }, { Origin: origin, "Sec-Fetch-Site": "cross-site" }]) {
    const response = await proxyApi(new Request(origin + "/api/auth/login", { method: "POST", headers }), {}, () => { throw Error("Não deve chegar ao upstream"); });
    assert.equal(response.status, 403);
  }
});
test("migração valida token legado no servidor antes de criar cookie", async () => {
  const response = await proxyApi(request("/api/auth/session", "POST", { body: JSON.stringify({ legacyToken: token }) }), {}, async (url, options) => {
    assert.equal(String(url), "https://andrade-energy-api-vda.onrender.com/api/auth/session");
    assert.equal(options.method, "GET"); assert.equal(options.headers.get("Authorization"), `Bearer ${token}`);
    return Response.json({ usuario: { id: "synthetic" } });
  });
  assert.ok(response.headers.get("Set-Cookie"));
  assert.equal((await response.json()).token, "cookie-session");
});
test("sessão inválida elimina cookie e não migra token recusado", async () => {
  const response = await proxyApi(request("/api/auth/session", "POST", { body: JSON.stringify({ legacyToken: token }) }), {}, async () => Response.json({ message: "Expirada" }, { status: 401 }));
  assert.equal(response.status, 401); assert.ok(response.headers.get("Set-Cookie").includes("Max-Age=0"));
});
test("logout limpa cookie mesmo em falha de rede", async () => {
  const response = await proxyApi(request("/api/auth/logout", "POST", { headers: { Cookie: `__Secure-andrade_web_session=${token}` } }), {}, async () => { throw Error("network"); });
  assert.equal(response.status, 502); assert.ok(response.headers.get("Set-Cookie").includes("Max-Age=0"));
});
test("preserva idempotência financeira e chave da adesão pública", async () => {
  await proxyApi(request("/api/comercial/adesao/checkout", "POST", { headers: { "Idempotency-Key": "synthetic-operation", "X-Adesao-Chave": "synthetic-key" }, body: "{}" }), {}, async (_url, options) => {
    assert.equal(options.headers.get("Idempotency-Key"), "synthetic-operation");
    assert.equal(options.headers.get("X-Adesao-Chave"), "synthetic-key");
    return Response.json({});
  });
});
test("sem nenhum controle e sem rota conhecida usa a reserva Netlify, nunca o principal", async () => {
  resetRouting();
  const seen = [];
  const response = await proxyApi(request("/api/faturas"), {}, async url => { if (isControl(url)) throw Error("fora"); seen.push(String(url)); return Response.json([]); });
  assert.equal(response.status, 200);
  assert.deepEqual(seen, [NETLIFY + "/api/faturas"]);
});
test("controle só no Netlify basta para rotear", async () => {
  resetRouting();
  const seen = [];
  await proxyApi(request("/api/faturas"), {}, async url => {
    if (String(url) === NETLIFY + "/health") return state("NETLIFY");
    if (isControl(url)) return new Response("Just a moment", { status: 429, headers: { "cf-mitigated": "challenge" } });
    seen.push(String(url)); return Response.json([]);
  });
  assert.deepEqual(seen, [NETLIFY + "/api/faturas"]);
});
test("principal suspenso no Render: a mesma operação segue para a reserva", async () => {
  resetRouting();
  const seen = [];
  const response = await proxyApi(request("/api/auth/login", "POST", { body: '{"email":"test@example.invalid"}' }), {}, async (url, options) => {
    if (isControl(url)) return state("RENDER");
    seen.push(String(url));
    if (String(url).startsWith(PRIMARY)) return new Response("Service Suspended", { status: 503, headers: { "x-render-routing": "suspend" } });
    assert.equal(new TextDecoder().decode(options.body), '{"email":"test@example.invalid"}');
    return Response.json({ token, usuario: { id: "synthetic" } });
  });
  assert.equal(response.status, 200);
  assert.deepEqual(seen, [PRIMARY + "/api/auth/login", NETLIFY + "/api/auth/login"]);
  // Depois da troca, o isolate continua na reserva mesmo sem controle.
  const next = [];
  await proxyApi(request("/api/faturas"), {}, async url => { if (isControl(url)) throw Error("fora"); next.push(String(url)); return Response.json([]); });
  assert.deepEqual(next, [NETLIFY + "/api/faturas"]);
});
test("erro de rede em escrita não repete a operação", async () => {
  resetRouting();
  let calls = 0;
  const response = await proxyApi(request("/api/pagamentos", "POST", { body: "{}" }), {}, async url => { if (isControl(url)) return state("RENDER"); calls++; throw Error("rede"); });
  assert.equal(response.status, 502); assert.equal(calls, 1);
});
