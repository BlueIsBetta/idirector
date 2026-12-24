// Real AI build pipeline for the workspace Worker.
// Maya plans, Aria & Leo design, Finn writes files, Devon judges and can
// send Finn up to 2 repair rounds. House Gemini is used for demo/included
// builds; buyer BYOK keys are used only for that request and never stored.

export const AI_MODELS = {
  gemini: {
    fast: 'gemini-2.5-flash-lite',
    better: 'gemini-2.5-flash',
    best: 'gemini-2.5-pro',
  },
  grok: {
    fast: 'grok-3-mini',
    better: 'grok-3',
    best: 'grok-4',
  },
  nvidia: {
    fast: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    better: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    best: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  },
};

// Private service binding env.AI_RELAY -> idirector-nvidia-relay. The relay
// holds the house NVIDIA + Gemini keys; it requires an allowlisted Origin
// and only serves gemini-3.5-flash-lite on /gemini (SSE) and the allowlisted
// NVIDIA chat models on any other POST path (OpenAI-style JSON).
export const RELAY_ORIGIN = 'https://getidirector.com';
export const RELAY_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const RELAY_NVIDIA_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

export function relayBound(env) {
  return !!(env && env.AI_RELAY && typeof env.AI_RELAY.fetch === 'function');
}

export const INCLUDED_BUILDS = 20;
export const DEMO_BUILDS = 2;

const HOUSE_TIER = 'better';

export function resolveModel(provider, tier) {
  const p = String(provider || 'gemini').toLowerCase();
  const t = String(tier || HOUSE_TIER).toLowerCase();
  const map = AI_MODELS[p];
  if (!map) return null;
  return map[t] || map.better;
}

export function byokCostNote(provider, tier) {
  const model = resolveModel(provider, tier) || 'the selected model';
  return 'Estimated BYOK cost is usually a few cents per build on ' + model +
    ', depending on app size. Set a monthly spending limit with Google or xAI before running BYOK builds.';
}

function redact(text, secrets) {
  let out = String(text || '');
  for (const s of secrets) {
    if (s && String(s).length >= 8) out = out.split(String(s)).join('[redacted]');
  }
  return out;
}

function extractJson(text) {
  const raw = String(text || '').trim();
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1].trim() : raw;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw Object.assign(new Error('AI reply was not JSON'), { code: 'AI_BAD_JSON' });
  return JSON.parse(body.slice(start, end + 1));
}

async function callGemini(fetchImpl, key, model, prompt) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 8192 },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || ('Gemini HTTP ' + res.status);
    throw Object.assign(new Error(msg), { code: 'AI_PROVIDER_FAILED', status: res.status });
  }
  const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
  return parts.map((p) => p.text || '').join('\n');
}

function chatContent(data) {
  const c = (((data.choices || [])[0] || {}).message || {}).content;
  if (Array.isArray(c)) return c.map((p) => (typeof p === 'string' ? p : (p && p.text) || '')).join('\n');
  return c || '';
}

async function callNvidiaDirect(fetchImpl, key, model, prompt) {
  const res = await fetchImpl(NVIDIA_CHAT_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 8192,
      messages: [
        { role: 'system', content: 'You are a careful software builder. Reply with JSON only.' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && (data.error && (data.error.message || data.error))) || (data && data.detail) || ('NVIDIA HTTP ' + res.status);
    throw Object.assign(new Error(String(msg)), { code: 'AI_PROVIDER_FAILED', status: res.status });
  }
  return chatContent(data);
}

function parseGeminiSse(text) {
  const raw = String(text || '');
  if (!/^\s*data:/m.test(raw)) {
    // Non-stream JSON (array or object) fallback.
    try {
      const j = JSON.parse(raw);
      const chunks = Array.isArray(j) ? j : [j];
      return chunks.map((d) => ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('')).join('');
    } catch { return ''; }
  }
  let out = '';
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^data:\s?(.*)$/);
    if (!m || !m[1] || m[1] === '[DONE]') continue;
    try {
      const d = JSON.parse(m[1]);
      out += ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
    } catch {}
  }
  return out;
}

async function relayError(res, label) {
  const text = await res.text().catch(() => '');
  let msg = label + ' HTTP ' + res.status;
  try { const j = JSON.parse(text); if (j && (j.error || j.detail)) msg = String(j.error && j.error.message || j.error || j.detail); } catch {}
  return Object.assign(new Error(msg), { code: 'AI_PROVIDER_FAILED', status: res.status });
}

// Nemotron can take >100s on full-file writes (Cloudflare then answers 524),
// so each Nemotron relay call gets a time budget before Gemini takes over.
const RELAY_NVIDIA_TIMEOUT_MS = 60000;
function relayTimeoutSignal(ms) {
  try { return typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined; } catch { return undefined; }
}

async function callRelayNvidia(relay, model, prompt, timeoutMs) {
  const signal = timeoutMs ? relayTimeoutSignal(timeoutMs) : undefined;
  const res = await relay.fetch('https://ai-relay.idirector/v1/chat/completions', {
    ...(signal ? { signal } : {}),
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: RELAY_ORIGIN },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 8192,
      messages: [
        { role: 'system', content: 'You are a careful software builder. Reply with JSON only.' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!res.ok) throw await relayError(res, 'AI relay (NVIDIA)');
  const data = await res.json().catch(() => ({}));
  const text = chatContent(data);
  if (!text.trim()) throw Object.assign(new Error('AI relay (NVIDIA) returned an empty reply'), { code: 'AI_PROVIDER_FAILED', status: 502 });
  return text;
}

async function callRelayGemini(relay, prompt) {
  const res = await relay.fetch('https://ai-relay.idirector/gemini', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: RELAY_ORIGIN },
    body: JSON.stringify({ prompt, model: RELAY_GEMINI_MODEL, maxOutputTokens: 8192 }),
  });
  if (!res.ok) throw await relayError(res, 'AI relay (Gemini)');
  const text = parseGeminiSse(await res.text());
  if (!text.trim()) throw Object.assign(new Error('AI relay (Gemini) returned an empty reply'), { code: 'AI_PROVIDER_FAILED', status: 502 });
  return text;
}

async function callGrok(fetchImpl, key, model, prompt) {
  const res = await fetchImpl('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        { role: 'system', content: 'You are a careful software builder. Reply with JSON only.' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && (data.error && (data.error.message || data.error))) || ('Grok HTTP ' + res.status);
    throw Object.assign(new Error(String(msg)), { code: 'AI_PROVIDER_FAILED', status: res.status });
  }
  return chatContent(data);
}

export async function callModel({ fetchImpl, provider, key, tier, prompt, secrets }) {
  const model = resolveModel(provider, tier);
  if (!model) throw Object.assign(new Error('Unknown AI provider'), { code: 'AI_PROVIDER_UNKNOWN' });
  const run = provider === 'grok' ? callGrok : provider === 'nvidia' ? callNvidiaDirect : callGemini;
  try {
    return await run(fetchImpl, key, model, prompt);
  } catch (e) {
    e.message = redact(e.message, secrets || [key]);
    throw e;
  }
}

export async function testAiKey({ fetchImpl, provider, key, tier }) {
  const secrets = [key];
  try {
    const text = await callModel({
      fetchImpl, provider, key, tier: tier || 'fast',
      prompt: 'Reply with JSON only: {"ok":true,"ping":"idirector"}',
      secrets,
    });
    if (!/idirector|ok/i.test(text)) {
      return { ok: false, error: 'BYOK_KEY_FAILED', detail: 'The provider answered, but the reply was not usable. Check the key and model, then try again.' };
    }
    return { ok: true, detail: 'This key works.', provider, model: resolveModel(provider, tier || 'fast') };
  } catch (e) {
    const status = e.status || 0;
    let detail = 'This key did not work. Check that it is a current ' + (provider === 'grok' ? 'xAI' : 'Gemini') + ' key and try again.';
    if (status === 401 || status === 403) detail = 'The provider refused this key. Copy a fresh key from Google AI Studio or xAI and save it again.';
    else if (status === 429) detail = 'This key hit a quota or rate limit. Wait, raise the provider limit, or switch to an included build.';
    else if (status >= 500) detail = 'The AI provider is unavailable right now. Try again shortly, or use an included build.';
    return { ok: false, error: 'BYOK_KEY_FAILED', detail, status };
  }
}

function visualMedium(order) {
  const s = String(order || '');
  if (/\b(webxr|ar\b|augmented reality)\b/i.test(s)) return 'ar-webxr';
  if (/\b(3d|webgl|three\.js|threejs)\b/i.test(s)) return '3d-webgl';
  if (/\b(canvas|game|svg scene)\b/i.test(s)) return 'canvas';
  return '2d';
}

function looksGenericCrud(files, order) {
  const html = (files.find((f) => f.path === 'index.html') || {}).content || '';
  const title = ((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').toLowerCase();
  const orderL = String(order || '').toLowerCase();
  if (/tip calculator/.test(orderL) && !/tip/.test(html.toLowerCase())) return 'tip calculator UI missing';
  if (/barber|haircut|booking/.test(orderL) && !/(slot|stylist|service|book)/i.test(html)) return 'booking flows missing';
  if (visualMedium(order) === '3d-webgl' && !/(webgl|canvas|getContext)/i.test(html + ((files.find((f) => f.path === 'app.js') || {}).content || '')))
    return '3D/WebGL surface missing';
  if (/generic crud|records tracker/i.test(title) && !/record|tracker/.test(orderL)) return 'generic CRUD title';
  return null;
}

// Fallback syntax check for runtimes that block new Function: bracket
// balance outside strings, template literals, comments and regex literals.
export function syntaxProblem(src) {
  const s = String(src || '');
  const stack = [];
  const pairs = { ')': '(', ']': '[', '}': '{' };
  let i = 0;
  let prev = '';
  const isRegexStart = (p) => p === '' || '(,=:[!&|?{};+-*%<>~^'.includes(p);
  while (i < s.length) {
    const c = s[i];
    const d = s[i + 1];
    if (c === '/' && d === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = s.indexOf('*/', i + 2); if (e < 0) return 'unterminated comment'; i = e + 2; continue; }
    if (c === "'" || c === '"') {
      i++;
      while (i < s.length && s[i] !== c) { if (s[i] === '\\') i++; else if (s[i] === '\n') return 'unterminated string'; i++; }
      if (i >= s.length) return 'unterminated string';
      i++; prev = 'x'; continue;
    }
    if (c === '`') {
      i++;
      let depth = 0;
      while (i < s.length) {
        if (s[i] === '\\') { i += 2; continue; }
        if (s[i] === '$' && s[i + 1] === '{') { depth++; i += 2; continue; }
        if (s[i] === '}' && depth > 0) { depth--; i++; continue; }
        if (s[i] === '`' && depth === 0) break;
        i++;
      }
      if (i >= s.length) return 'unterminated template literal';
      i++; prev = 'x'; continue;
    }
    if (c === '/' && isRegexStart(prev)) {
      let j = i + 1; let cls = false; let closed = false;
      while (j < s.length && s[j] !== '\n') {
        if (s[j] === '\\') { j += 2; continue; }
        if (s[j] === '[') cls = true;
        else if (s[j] === ']') cls = false;
        else if (s[j] === '/' && !cls) { closed = true; break; }
        j++;
      }
      if (closed) { i = j + 1; while (/[a-z]/i.test(s[i] || ' ')) i++; prev = 'x'; continue; }
    }
    if (c === '(' || c === '[' || c === '{') stack.push(c);
    else if (pairs[c]) { if (stack.pop() !== pairs[c]) return 'unexpected ' + c; }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  if (stack.length) return 'unclosed ' + stack[stack.length - 1];
  return null;
}

export function devonJudge(files, order) {
  const reasons = [];
  const idx = files.find((f) => f.path === 'index.html');
  const css = files.find((f) => f.path === 'styles.css');
  const js = files.find((f) => f.path === 'app.js');
  if (!idx || !/^<!doctype html>/i.test(idx.content || '')) reasons.push('index.html must start with <!doctype html>');
  if (!idx || !/styles\.css/.test(idx.content || '')) reasons.push('index.html must link styles.css');
  if (!idx || !/app\.js/.test(idx.content || '')) reasons.push('index.html must load app.js');
  if (!css || !String(css.content || '').trim()) reasons.push('styles.css missing');
  if (!js || !String(js.content || '').trim()) reasons.push('app.js missing');
  const blob = files.map((f) => f.content || '').join('\n');
  if (/(AIza[0-9A-Za-z_-]{20,}|xai-[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})/.test(blob)) reasons.push('generated files contain a secret-like key');
  if (/https?:\/\/(cdn\.|unpkg\.com|cdnjs\.|googleapis\.com\/css)/i.test(blob)) reasons.push('generated files load a broken or external CDN asset');
  if (css && !/@media/.test(css.content)) reasons.push('responsive layout missing');
  if (css && !/(transition|animation|@keyframes|:hover|:focus)/.test(css.content)) reasons.push('motion or tactile states missing');
  if (css && !/(--[a-z0-9-]+:)/i.test(css.content)) reasons.push('custom design tokens missing');
  if (idx && !/<svg[\s>]/i.test(idx.content) && !/<canvas[\s>]/i.test(idx.content)) reasons.push('custom SVG or canvas visual missing');
  const generic = looksGenericCrud(files, order);
  if (generic) reasons.push(generic);
  if (js) {
    try { new Function(js.content); } catch (e) {
      // Cloudflare Workers forbids new Function ('Code generation from strings
      // disallowed for this context'); that is not a syntax error in app.js.
      if (/disallowed|Code generation/i.test(String(e && e.message))) {
        const bad = syntaxProblem(js.content);
        if (bad) reasons.push('app.js does not parse: ' + bad);
      } else {
        reasons.push('app.js does not parse: ' + e.message);
      }
    }
  }
  return { ok: reasons.length === 0, reasons };
}

export function normalizeIndexHtml(html) {
  let h = String(html || '').replace(/^\uFEFF/, '').trim();
  if (!/^<!doctype html>/i.test(h)) h = '<!doctype html>\n' + h.replace(/^<!doctype[^>]*>\s*/i, '');
  if (!h.includes('<link rel="stylesheet" href="styles.css">')) {
    const linkRe = /<link\b[^>]*href=["'](?:\.\/)?styles\.css["'][^>]*>/i;
    if (linkRe.test(h)) h = h.replace(linkRe, '<link rel="stylesheet" href="styles.css">');
    else if (/<\/head>/i.test(h)) h = h.replace(/<\/head>/i, '<link rel="stylesheet" href="styles.css">\n</head>');
    else h = '<link rel="stylesheet" href="styles.css">\n' + h;
  }
  if (!h.includes('<script src="app.js"></script>')) {
    const scriptRe = /<script\b[^>]*src=["'](?:\.\/)?app\.js["'][^>]*>\s*<\/script>/i;
    if (scriptRe.test(h)) h = h.replace(scriptRe, '<script src="app.js"></script>');
    else if (/<\/body>/i.test(h)) h = h.replace(/<\/body>/i, '<script src="app.js"></script>\n</body>');
    else h += '\n<script src="app.js"></script>';
  }
  if (!/<\/body>\s*<\/html>\s*$/i.test(h)) {
    h = h.replace(/\s*<\/html>\s*$/i, '').replace(/\s*<\/body>\s*$/i, '');
    if (!/<\/body>/i.test(h)) h += '\n</body>';
    if (!/<\/html>\s*$/i.test(h)) h += '\n</html>';
  }
  return h.trim() + '\n';
}

function normalizeFiles(payload, order) {
  const filesIn = Array.isArray(payload.files) ? payload.files : [];
  const files = filesIn
    .filter((f) => f && typeof f.path === 'string' && typeof f.content === 'string')
    .map((f) => ({ path: f.path.replace(/^\/+/, ''), content: f.content }));
  // Structural normalization only (no design/logic changes): the workspace
  // validator requires the exact stylesheet/script tags and closing tags.
  const idxFile = files.find((f) => f.path === 'index.html');
  if (idxFile) idxFile.content = normalizeIndexHtml(idxFile.content);
  const need = ['index.html', 'styles.css', 'app.js'];
  for (const p of need) {
    if (!files.some((f) => f.path === p && f.content.trim())) {
      throw Object.assign(new Error('AI build missing ' + p), { code: 'AI_FILES_INCOMPLETE' });
    }
  }
  if (!files.some((f) => f.path === 'manifest.json')) {
    files.push({ path: 'manifest.json', content: JSON.stringify({ name: payload.title || 'App', start_url: 'index.html', display: 'standalone' }, null, 2) + '\n' });
  }
  if (!files.some((f) => f.path === 'supabase.sql')) {
    files.push({ path: 'supabase.sql', content: '-- Optional Supabase schema for ' + String(payload.title || 'app').replace(/[^\w -]/g, '') + '\n' });
  }
  if (!files.some((f) => f.path === 'capacitor.config.json')) {
    files.push({ path: 'capacitor.config.json', content: JSON.stringify({ appId: 'com.getidirector.app', appName: String(payload.title || 'App').slice(0, 40), webDir: '.' }, null, 2) + '\n' });
  }
  if (!files.some((f) => f.path === 'android/README.md')) {
    files.push({ path: 'android/README.md', content: '# Android wrapper\n\nCapacitor wrap recipe for the approved web files in this ZIP.\n' });
  }
  return { title: payload.title || 'App', files, medium: payload.medium || visualMedium(order) };
}

function mayaPrompt(order) {
  return 'You are Maya, product spec. Reply JSON only: {"title":"","medium":"2d|canvas|3d-webgl|ar-webxr","flows":[""],"data":[""],"mustWork":[""]}. Order: ' + order;
}
function designPrompt(order, spec) {
  return 'You are Aria and Leo. Reply JSON only: {"palette":["#111","#f4f7ff","#f59e0b"],"type":"system-ui","layout":"","motion":"","icons":"custom SVG"}. Do not force 3D onto a 2D app. Spec: ' + JSON.stringify(spec) + ' Order: ' + order;
}
function finnPrompt(order, spec, design, repair) {
  return 'You are Finn. Reply JSON only: {"title":"","medium":"","files":[{"path":"index.html","content":""},{"path":"styles.css","content":""},{"path":"app.js","content":""}]}. '
    + 'Build a real working app for this order, not a generic CRUD form with a swapped title. '
    + 'Self-contained HTML/CSS/JS, local persistence, custom SVG, design tokens, hover/focus, motion, @media for 390px and desktop. '
    + 'No API keys, no CDN scripts. If the order asks for 3D/WebGL, include a real canvas/WebGL scene in app.js with no external Three.js CDN. '
    + (repair ? 'Devon rejected the last build. Fix exactly: ' + repair.join('; ') + '. ' : '')
    + 'Devon acceptance checklist (every item is required, check each before replying): '
    + '(1) index.html begins with exactly <!doctype html> as its very first characters; '
    + '(2) index.html links styles.css and loads app.js with <script src="app.js"></script>; '
    + '(3) index.html contains at least one inline custom <svg> (for example a logo, icon or illustration drawn with <svg> elements) or a <canvas>; '
    + '(4) styles.css defines CSS custom properties such as --bg and --accent in :root, includes at least one @media rule for small screens, and includes hover/focus or transition/animation states (the CSS text must literally contain :hover, :focus, transition, animation or @keyframes); '
    + '(5) no external URLs at all: no Google Fonts, no cdn/unpkg/cdnjs links, use system font stacks; '
    + '(6) app.js is plain browser JavaScript with balanced braces, and implements the real features of the order. '
    + 'Make it visually stunning: strong typography scale, layered surfaces, depth and shadows, tasteful gradients, clear hierarchy, polished tactile controls. '
    + 'Spec: ' + JSON.stringify(spec) + ' Design: ' + JSON.stringify(design) + ' Order: ' + order;
}

// Parse a model reply as JSON; on truncated/garbled output ask once more
// with an explicit reminder instead of failing the whole build.
async function callJson(call, prompt) {
  const first = await call(prompt);
  try { return extractJson(first); } catch (e) {
    const second = await call(prompt + ' Your previous reply was not complete valid JSON (it may have been cut off). Reply again with ONE complete, valid JSON object only, no markdown fences, and keep the files compact enough to finish.');
    return extractJson(second);
  }
}

export async function runAiBuild({ order, env, byok, fetchImpl, onProgress }) {
  const fetchFn = fetchImpl || (env && env.AI_FETCH) || fetch;
  const progress = [];
  const mark = (seat, status, detail) => {
    const row = { seat, status, detail: detail || '' };
    progress.push(row);
    if (typeof onProgress === 'function') onProgress(row);
  };
  const provider = byok && byok.key ? byok.provider : 'gemini';
  const key = byok && byok.key ? byok.key : (env && env.GEMINI_API_KEY);
  const tier = byok && byok.key ? (byok.tier || 'better') : HOUSE_TIER;
  const useRelay = !(byok && byok.key) && !key && relayBound(env);
  if (!key && !useRelay) throw Object.assign(new Error('No AI key configured for this build'), { code: 'AI_KEY_MISSING' });
  const secrets = [key, env && env.GEMINI_API_KEY].filter(Boolean);
  // House engine through the private relay: NVIDIA Nemotron 3.5 Super VL first
  // (env.AI_RELAY_PROVIDER='gemini' flips the order), Gemini relay as backup.
  const relayPref = String((env && env.AI_RELAY_PROVIDER) || 'nvidia').toLowerCase();
  const relayOrder = relayPref === 'gemini' ? ['gemini', 'nvidia'] : ['nvidia', 'gemini'];
  const nvidiaTimeout = Number((env && env.AI_RELAY_NVIDIA_TIMEOUT_MS) || RELAY_NVIDIA_TIMEOUT_MS);
  let relaySticky = null; // once the preferred relay engine fails and the backup answers, stay on the backup
  const engine = { provider: useRelay ? 'relay:' + relayOrder[0] : (byok && byok.key ? 'byok:' + provider : 'gemini'), model: useRelay ? (relayOrder[0] === 'nvidia' ? RELAY_NVIDIA_MODEL : RELAY_GEMINI_MODEL) : resolveModel(provider, tier), calls: 0, fallbacks: [] };
  const call = async (prompt) => {
    engine.calls++;
    if (!useRelay) return callModel({ fetchImpl: fetchFn, provider, key, tier, prompt, secrets });
    let lastErr = null;
    const order = relaySticky ? [relaySticky].concat(relayOrder.filter((w) => w !== relaySticky)) : relayOrder;
    for (const which of order) {
      try {
        const text = which === 'nvidia' ? await callRelayNvidia(env.AI_RELAY, RELAY_NVIDIA_MODEL, prompt, nvidiaTimeout) : await callRelayGemini(env.AI_RELAY, prompt);
        engine.provider = 'relay:' + which;
        engine.model = which === 'nvidia' ? RELAY_NVIDIA_MODEL : RELAY_GEMINI_MODEL;
        if (which !== relayOrder[0]) relaySticky = which;
        engine.used = engine.used || {};
        engine.used[which] = (engine.used[which] || 0) + 1;
        return text;
      } catch (e) {
        lastErr = e;
        engine.fallbacks.push(which + ':' + (e.status || e.code || 'error'));
      }
    }
    throw lastErr;
  };

  mark('Maya', 'working', 'Planning the product spec');
  const spec = await callJson(call, mayaPrompt(order));
  spec.medium = spec.medium || visualMedium(order);
  mark('Maya', 'done', spec.title || 'Spec ready');

  mark('Aria', 'working', 'Designing visual direction');
  const design = await callJson(call, designPrompt(order, spec));
  mark('Aria', 'done', 'Art direction ready');
  mark('Leo', 'done', 'Layout and motion planned');

  let built = null;
  let devon = null;
  for (let round = 0; round <= 2; round++) {
    mark('Finn', 'working', round ? ('Repair round ' + round) : 'Writing app files');
    const payload = await callJson(call, finnPrompt(order, spec, design, devon && devon.reasons));
    built = normalizeFiles(payload, order);
    mark('Finn', 'done', 'Files written');
    mark('Devon', 'working', 'Checking function and visual craft');
    devon = devonJudge(built.files, order);
    if (devon.ok) {
      mark('Devon', 'done', 'PASS');
      progress.push({ seat: 'Engine', status: 'done', detail: engine.provider + ' ' + engine.model + ' (' + engine.calls + ' AI calls' + (engine.used ? '; ' + Object.entries(engine.used).map(([k, v]) => k + '=' + v).join(', ') : '') + (engine.fallbacks.length ? '; fallbacks ' + engine.fallbacks.join(', ') : '') + ')' });
      return { ok: true, title: built.title, files: built.files, medium: built.medium, pipeline: progress, repairs: round, devon, engine };
    }
    mark('Devon', 'fail', devon.reasons.join('; '));
    if (round === 2) break;
  }
  progress.push({ seat: 'Engine', status: 'done', detail: engine.provider + ' ' + engine.model + ' (' + engine.calls + ' AI calls' + (engine.used ? '; ' + Object.entries(engine.used).map(([k, v]) => k + '=' + v).join(', ') : '') + (engine.fallbacks.length ? '; fallbacks ' + engine.fallbacks.join(', ') : '') + ')' });
  const err = Object.assign(new Error('Devon rejected the build: ' + devon.reasons.join('; ')), { code: 'DEVON_REJECTED', reasons: devon.reasons, pipeline: progress });
  throw err;
}

export function aiBuildEnabled(env) {
  if (!env) return false;
  if (String(env.AI_BUILDER_OFFLINE_FALLBACK || '').toLowerCase() === 'true') return false;
  return !!env.GEMINI_API_KEY || relayBound(env);
}
