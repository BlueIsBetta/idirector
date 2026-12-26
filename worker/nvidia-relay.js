// iDIRECTOR NVIDIA relay for Cloudflare Workers (server-brain test mode).
// Billy order Dec 19 2026: server-side brain key so everyone can test
// iDIRECTOR in test mode with no key of their own.
//
// Two modes, one endpoint:
//  1. BYOK: caller sends their own NVIDIA key in Authorization; it is
//     forwarded to NVIDIA only, never logged or stored (unchanged).
//  2. Server brain (test mode): no caller key -> the Worker uses its
//     own secret env.NVIDIA_API_KEY (Cloudflare Worker secret, set by
//     Billy in the dashboard; never in code, client, chat, or logs).
//     Guardrails: kill switch env.TEST_BRAIN_ENABLED, origin allowlist,
//     model allowlist (five-seat Nemotron/Laguna lineup, Kimi optional),
//     per-IP rate limit, max_tokens + body caps, daily server-brain
//     request cap (best-effort per-isolate + rate-limit binding).
//     If the secret is not set, server mode answers an honest 503
//     SERVER_BRAIN_NOT_CONFIGURED; it never fakes a brain.
//
// Observability: response headers X-iDIRECTOR-Brain-Mode (byok|server)
// and X-iDIRECTOR-Model; /health reports configured yes/no only.
// Nothing secret is ever returned or logged.

const NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const ALLOWED_ORIGINS = new Set([
  'https://www.getidirector.com',
  'https://getidirector.com',
  'http://127.0.0.1:8471',
  'http://127.0.0.1:8472',
  'https://localhost', /* Capacitor APK origin (Billy approved Dec 19) */
]);
// Dec 24 2026 five-seat lineup (live-benchmarked on Billy's key):
//   Maya + Devon  -> Nemotron 3.5 Lightning 30B
//   Aria          -> Nemotron 3.5 Super VL 120B
//   Leo           -> Nemotron 3 Nano Omni 30B
//   Finn          -> winner of the Finn benchmark (Super VL or Laguna)
// Kimi K3.1 Pro is allowlisted for optional future use only (it was
// timing out on NVIDIA's side when benchmarked), never a default seat.
const ALLOWED_MODELS = new Set([
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'poolside/laguna-xs-2.1',
  'moonshotai/kimi-k3.1-pro',
]);
// Nemotron 3.5 / 3 Nano run a long hidden "thinking" pass by default
// (60s+ of invisible tokens). Builds want the answer, so thinking is off
// unless the caller explicitly asks for it.
export function wantsThinkingOff(model) {
  return /^nvidia\/nemotron-(3\.5-|3-nano)/.test(String(model || ''));
}
export function prepareNvidiaPayload(payload) {
  const p = Object.assign({}, payload);
  p.max_tokens = Math.min(Math.max(1, p.max_tokens || 1024), MAX_TOKENS_CAP);
  if (p.reasoning_budget) p.reasoning_budget = Math.max(64, Math.min(p.reasoning_budget, Math.floor(p.max_tokens * 0.4)));
  if (wantsThinkingOff(p.model)) {
    const kw = Object.assign({}, p.chat_template_kwargs || {});
    if (typeof kw.enable_thinking !== 'boolean') kw.enable_thinking = false;
    p.chat_template_kwargs = kw;
    if (kw.enable_thinking === false) delete p.reasoning_budget;
  }
  delete p.api_key;
  return p;
}
const UPSTREAM_TIMEOUT_MS = 110000; // stay under Cloudflare's 120s+ edge limits
const MAX_BODY_BYTES = 512 * 1024;
const MAX_TOKENS_CAP = 16384;
const SERVER_DAILY_CAP = 2000; // server-brain requests/day, best-effort
const SERVER_PER_IP_PER_MIN = 30;

// ---- The iDIRECTOR app in a web browser (same app as Android) ----
// Added Dec 25 2026. Everything above and below works as before.
//   GET  /v1/models                  the customer's own NVIDIA model list
//   POST /v1/chat/completions        any NVIDIA model, with the customer's OWN key only
//   POST /v1/genai/...               NVIDIA's picture models, own key only
//   POST /github/device/code         GitHub's sign-in, for iDIRECTOR's app only
//   POST /github/oauth/access_token  (GitHub does not let a browser call these)
// Nothing is logged or stored.
const NVIDIA_MODELS_URL = 'https://integrate.api.nvidia.com/v1/models';
const GITHUB_ID = 'Iv23liriRD4iSoxG7KWX'; // public name, not a secret
const GITHUB_GRANTS = new Set(['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token']);
const APP_MAX_BODY_BYTES = 12 * 1024 * 1024; // pages can carry screenshots
const FIRST_WORD_MS = 110000; // only the wait for the answer to START is limited
async function appRoute(request, url, cors) {
  const github = url.pathname === '/github/device/code' || url.pathname === '/github/oauth/access_token';
  const models = url.pathname === '/v1/models'; const paint = /^\/v1\/genai\/[\w.-]+\/[\w.-]+$/.test(url.pathname); const chat = url.pathname === '/v1/chat/completions' || paint;
  if (!github && !models && !chat) return null;
  if (!cors['Access-Control-Allow-Origin']) return json({ error: 'Origin not allowed.' }, 403, cors);
  if (request.method !== (models ? 'GET' : 'POST')) return json({ error: 'Method not allowed.' }, 405, cors);
  if (github) {
    const raw = await request.text(); if (raw.length > 4096) return json({ error: 'Request too large.' }, 413, cors);
    let b; try { b = JSON.parse(raw); } catch (e) { return json({ error: 'Body must be JSON.' }, 400, cors); }
    if (!b || b.client_id !== GITHUB_ID) return json({ error: 'Only iDIRECTOR can sign in here.' }, 403, cors);
    const out = { client_id: GITHUB_ID };
    if (url.pathname.endsWith('access_token')) {
      if (!GITHUB_GRANTS.has(b.grant_type)) return json({ error: 'Not allowed.' }, 400, cors);
      for (const k of ['grant_type', 'device_code', 'refresh_token']) if (typeof b[k] === 'string') out[k] = b[k];
    }
    try {
      const r = await fetch('https://github.com/login' + url.pathname.slice('/github'.length), { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(out), signal: AbortSignal.timeout(30000) });
      return new Response(r.body, { status: r.status, headers: Object.assign({}, cors, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }) });
    } catch (e) { return json({ error: 'Relay could not reach GitHub.' }, 502, cors); }
  }
  const auth = request.headers.get('Authorization') || ''; const key = auth.replace(/^Bearer\s+/i, '').trim();
  if (key === 'SERVER-BRAIN') { // the site's own test brain keeps its five models and all its limits
    if (paint) return json({ error: 'Pictures need your own NVIDIA key.' }, 401, cors);
    return models ? json({ data: Array.from(ALLOWED_MODELS).map((id) => ({ id })) }, 200, cors) : null;
  }
  if (!key) return json({ error: 'Add your own NVIDIA key.' }, 401, cors);
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), FIRST_WORD_MS);
  if (request.signal) request.signal.addEventListener('abort', () => stop.abort(), { once: true });
  try {
    let body; if (chat) { body = await request.text(); if (body.length > APP_MAX_BODY_BYTES) return json({ error: 'Request too large.' }, 413, cors); }
    const r = await fetch(models ? NVIDIA_MODELS_URL : paint ? 'https://ai.api.nvidia.com' + url.pathname : NVIDIA_CHAT_URL, { method: request.method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body, signal: stop.signal });
    const h = new Headers(cors); const ct = r.headers.get('content-type'); if (ct) h.set('Content-Type', ct); h.set('Cache-Control', 'no-store');
    return new Response(r.body, { status: r.status, headers: h });
  } catch (e) { return json({ error: stop.signal.aborted ? 'NVIDIA did not start answering in time.' : 'Relay could not reach NVIDIA.' }, stop.signal.aborted ? 504 : 502, cors); } finally { clearTimeout(t); }
}

let dailyCount = 0;
let dailyDay = '';
const ipBuckets = new Map();

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const headers = {
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-iDIRECTOR-Brain',
    'Access-Control-Expose-Headers': 'X-iDIRECTOR-Brain-Mode, X-iDIRECTOR-Model',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  if (ALLOWED_ORIGINS.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(body, status, cors, extra) {
  return Response.json(body, { status, headers: Object.assign({}, cors, extra || {}) });
}

function serverBrainState(env) {
  if (!env || env.TEST_BRAIN_ENABLED !== 'true') return 'disabled';
  if (!env.NVIDIA_API_KEY) return 'not_configured';
  return 'ready';
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/health') {
      return json({ ok: true, serverBrain: serverBrainState(env), geminiFallback: (!env || env.TEST_BRAIN_ENABLED !== 'true') ? 'disabled' : (env.GEMINI_API_KEY ? 'ready' : 'not_configured'), models: Array.from(ALLOWED_MODELS) }, 200, cors);
    }
    const app = await appRoute(request, url, cors); if (app) return app;
    if (request.method !== 'POST') return json({ error: 'Method not allowed — POST only.' }, 405, cors);
    if (!cors['Access-Control-Allow-Origin']) return json({ error: 'Origin not allowed.' }, 403, cors);

    if (url.pathname === '/gemini') {
      // Server Gemini overall fallback (Billy Dec 19): same guardrails
      // as server NVIDIA — kill switch, origin allowlist above, rate
      // limit, daily cap, model allowlist. Secret env.GEMINI_API_KEY
      // set by Billy in dashboard only; honest 503 until then.
      const gRaw = await request.text();
      if (gRaw.length > MAX_BODY_BYTES) return json({ error: 'Request too large.' }, 413, cors);
      let g; try { g = JSON.parse(gRaw); } catch (e) { return json({ error: 'Body must be JSON.' }, 400, cors); }
      if (!g || typeof g.prompt !== 'string' || !g.prompt) return json({ error: 'prompt required.' }, 400, cors);
      const gModel = /^gemini-[\w.-]+$/.test(g.model || '') ? g.model : 'gemini-3.5-flash-lite';
      if (gModel !== 'gemini-3.5-flash-lite') return json({ error: 'Model not allowed in test mode: ' + gModel }, 400, cors);
      if (!env || env.TEST_BRAIN_ENABLED !== 'true') return json({ error: 'Server brain is off (kill switch).', code: 'SERVER_BRAIN_DISABLED' }, 503, cors);
      if (!env.GEMINI_API_KEY) return json({ error: 'Server Gemini fallback key is not set on the relay yet. Billy: set the GEMINI_API_KEY secret on the idirector-nvidia-relay Worker.', code: 'GEMINI_NOT_CONFIGURED' }, 503, cors);
      const gIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (env.TEST_BRAIN_LIMITER && env.TEST_BRAIN_LIMITER.limit) {
        const rl = await env.TEST_BRAIN_LIMITER.limit({ key: gIp });
        if (!rl.success) return json({ error: 'Rate limit: too many server-brain requests.', code: 'RATE_LIMITED' }, 429, cors);
      }
      const gToday = new Date().toISOString().slice(0, 10);
      if (dailyDay !== gToday) { dailyDay = gToday; dailyCount = 0; }
      if (dailyCount >= SERVER_DAILY_CAP) return json({ error: 'Daily server-brain test cap reached.', code: 'DAILY_CAP' }, 429, cors);
      dailyCount++;
      let gUp;
      try {
        gUp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + gModel + ':streamGenerateContent?alt=sse&key=' + encodeURIComponent(env.GEMINI_API_KEY), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: g.prompt }] }], generationConfig: { maxOutputTokens: Math.min(Math.max(1, g.maxOutputTokens || 8192), MAX_TOKENS_CAP) } }),
          ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) } : {}),
        });
      } catch (err) { return json({ error: 'Relay could not reach the Gemini API.', code: 'UPSTREAM_UNREACHABLE' }, 502, cors); }
      const gHeaders = new Headers(cors);
      const gCt = gUp.headers.get('content-type'); if (gCt) gHeaders.set('Content-Type', gCt);
      gHeaders.set('X-iDIRECTOR-Brain-Mode', 'server-gemini');
      gHeaders.set('X-iDIRECTOR-Model', gModel);
      return new Response(gUp.body, { status: gUp.status, headers: gHeaders });
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json({ error: 'Request too large.' }, 413, cors);
    let payload;
    try { payload = JSON.parse(raw); } catch (e) { return json({ error: 'Body must be JSON.' }, 400, cors); }
    if (!payload || !Array.isArray(payload.messages) || !payload.messages.length) {
      return json({ error: 'messages array required.' }, 400, cors);
    }
    if (!ALLOWED_MODELS.has(payload.model)) {
      return json({ error: 'Model not allowed: ' + String(payload.model || '(none)') + '. Allowed: ' + Array.from(ALLOWED_MODELS).join(', ') + '.' }, 400, cors);
    }
    payload = prepareNvidiaPayload(payload); /* thinking off for Nemotron, token caps, no api_key passthrough */

    const auth = request.headers.get('Authorization') || '';
    const callerKey = auth.replace(/^Bearer\s+/i, '').trim();
    const byok = !!callerKey && callerKey !== 'SERVER-BRAIN';
    let keyToUse;
    let mode;
    if (byok) {
      keyToUse = callerKey;
      mode = 'byok';
    } else {
      mode = 'server';
      const ip0 = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (env.TEST_BRAIN_LIMITER && env.TEST_BRAIN_LIMITER.limit) {
        const rl0 = await env.TEST_BRAIN_LIMITER.limit({ key: ip0 });
        if (!rl0.success) return json({ error: 'Rate limit: too many server-brain requests. Wait a minute or add your own free key.', code: 'RATE_LIMITED' }, 429, cors);
      }
      const state = serverBrainState(env);
      if (state === 'disabled') {
        return json({ error: 'Server brain is off (kill switch). Add your own free brain key in the Brain tab.', code: 'SERVER_BRAIN_DISABLED' }, 503, cors);
      }
      if (state === 'not_configured') {
        return json({ error: 'Server brain key is not set on the relay yet. Billy: set the NVIDIA_API_KEY secret on the idirector-nvidia-relay Worker. Until then, add your own free brain key in the Brain tab.', code: 'SERVER_BRAIN_NOT_CONFIGURED' }, 503, cors);
      }
      // Rate + daily limits (server mode only; BYOK spends caller's quota).
      const ip = ip0;
      const nowMin = Math.floor(Date.now() / 60000);
      const bucket = ipBuckets.get(ip);
      if (bucket && bucket.min === nowMin && bucket.n >= SERVER_PER_IP_PER_MIN) {
        return json({ error: 'Rate limit: too many server-brain requests. Wait a minute or add your own free key.', code: 'RATE_LIMITED' }, 429, cors);
      }
      ipBuckets.set(ip, { min: nowMin, n: bucket && bucket.min === nowMin ? bucket.n + 1 : 1 });
      if (ipBuckets.size > 5000) ipBuckets.clear();
      const today = new Date().toISOString().slice(0, 10);
      if (dailyDay !== today) { dailyDay = today; dailyCount = 0; }
      if (dailyCount >= SERVER_DAILY_CAP) {
        return json({ error: 'Daily server-brain test cap reached. Add your own free brain key in the Brain tab, or try tomorrow.', code: 'DAILY_CAP' }, 429, cors);
      }
      dailyCount++;
      keyToUse = env.NVIDIA_API_KEY;
    }

    let upstream;
    const upTimeout = Number((env && env.RELAY_UPSTREAM_TIMEOUT_MS) || UPSTREAM_TIMEOUT_MS);
    try {
      upstream = await fetch(NVIDIA_CHAT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + keyToUse },
        body: JSON.stringify(payload),
        ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(upTimeout) } : {}),
      });
    } catch (err) {
      const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
      return json({ error: timedOut ? 'NVIDIA did not answer within ' + Math.round(upTimeout / 1000) + 's.' : 'NVIDIA relay could not reach the NVIDIA API.', code: timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE' }, timedOut ? 504 : 502, cors, { 'X-iDIRECTOR-Brain-Mode': mode, 'X-iDIRECTOR-Model': String(payload.model) });
    }
    const headers = new Headers(cors);
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    headers.set('X-iDIRECTOR-Brain-Mode', mode);
    headers.set('X-iDIRECTOR-Model', payload.model);
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
