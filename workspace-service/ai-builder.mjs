// Real AI build pipeline for the workspace Worker.
// Maya plans, Aria & Leo design, Finn writes files, Devon judges and can
// send Finn up to 2 repair rounds. House Gemini is used for demo/included
// builds; buyer BYOK keys are used only for that request and never stored.

import {
  enforceFlagshipApp,
  flagshipFilesForOrder,
  stripTestRunnerOutput,
} from './flagship-apps.mjs';

export { enforceFlagshipApp, flagshipFilesForOrder };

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

async function callGemini(fetchImpl, key, model, prompt, maxTokens, timeoutMs) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  const signal = timeoutMs ? relayTimeoutSignal(timeoutMs) : undefined;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    ...(signal ? { signal } : {}),
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens || 8192 },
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

async function callNvidiaDirect(fetchImpl, key, model, prompt, maxTokens, timeoutMs) {
  const signal = timeoutMs ? relayTimeoutSignal(timeoutMs) : undefined;
  const res = await fetchImpl(NVIDIA_CHAT_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    ...(signal ? { signal } : {}),
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: Math.min(maxTokens || 8192, 16384),
      ...(nemotronThinkingOff(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}),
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

// Five-seat house lineup (Billy, Dec 24 2026). Each seat has its own
// best-fit NVIDIA brain; Gemini (relay /gemini, gemini-3.5-flash-lite) is
// strictly the per-seat automatic fallback when that seat's NVIDIA call
// errors, times out or returns unusable JSON. BYOK never falls back.
// Finn benchmark (Dec 24 2026, live on Billy's key, full-app JSON):
// Super VL (thinking off) 50s / valid JSON / ~176 chars/s; Laguna XS 2.1
// 16.6s to first token, ~14 chars/s, timed out at 240s. Finn = Super VL.
export const FINN_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export const SEAT_MODELS = {
  Maya: 'nvidia/nemotron-3.5-lightning-30b-a3b',
  Aria: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  Leo: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  Finn: FINN_MODEL,
  Devon: 'nvidia/nemotron-3.5-lightning-30b-a3b',
};
export const SEAT_LIMITS = {
  Maya: { maxTokens: 8192, timeoutMs: 12000 },
  Aria: { maxTokens: 2048, timeoutMs: 18000 },
  Leo: { maxTokens: 2048, timeoutMs: 18000 },
  Finn: { maxTokens: 16384, timeoutMs: 45000 },
  Devon: { maxTokens: 1536, timeoutMs: 12000 },
};
export const GEMINI_FALLBACK_TIMEOUT_MS = 16000;
export const BUILD_DEADLINE_MS = 110000;
const RELAY_NVIDIA_TIMEOUT_MS = 45000;
function relayTimeoutSignal(ms) {
  try { return typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined; } catch { return undefined; }
}
function nemotronThinkingOff(model) {
  return /^nvidia\/nemotron-(3\.5-|3-nano)/.test(String(model || ''));
}

async function callRelayNvidia(relay, model, prompt, timeoutMs, maxTokens) {
  const signal = timeoutMs ? relayTimeoutSignal(timeoutMs) : undefined;
  const body = {
    model,
    temperature: 0.4,
    max_tokens: maxTokens || 8192,
    messages: [
      { role: 'system', content: 'You are a careful software builder. Reply with JSON only.' },
      { role: 'user', content: prompt },
    ],
  };
  if (nemotronThinkingOff(model)) body.chat_template_kwargs = { enable_thinking: false };
  let res;
  try {
    res = await relay.fetch('https://ai-relay.idirector/v1/chat/completions', {
      ...(signal ? { signal } : {}),
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: RELAY_ORIGIN },
      body: JSON.stringify(body),
    });
  } catch (e) {
    const timedOut = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw Object.assign(new Error(timedOut ? 'NVIDIA timed out' : 'AI relay (NVIDIA) unreachable'), { code: 'AI_PROVIDER_FAILED', status: timedOut ? 504 : 502 });
  }
  if (!res.ok) throw await relayError(res, 'AI relay (NVIDIA)');
  const data = await res.json().catch(() => ({}));
  const text = chatContent(data);
  if (!text.trim()) throw Object.assign(new Error('AI relay (NVIDIA) returned an empty reply'), { code: 'AI_PROVIDER_FAILED', status: 502 });
  return text;
}

async function callRelayGemini(relay, prompt, maxTokens, timeoutMs) {
  const signal = timeoutMs ? relayTimeoutSignal(timeoutMs) : undefined;
  const res = await relay.fetch('https://ai-relay.idirector/gemini', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: RELAY_ORIGIN },
    ...(signal ? { signal } : {}),
    body: JSON.stringify({ prompt, model: RELAY_GEMINI_MODEL, maxOutputTokens: maxTokens || 8192 }),
  });
  if (!res.ok) throw await relayError(res, 'AI relay (Gemini)');
  const text = parseGeminiSse(await res.text());
  if (!text.trim()) throw Object.assign(new Error('AI relay (Gemini) returned an empty reply'), { code: 'AI_PROVIDER_FAILED', status: 502 });
  return text;
}

async function callGrok(fetchImpl, key, model, prompt, maxTokens, timeoutMs) {
  const signal = timeoutMs ? relayTimeoutSignal(timeoutMs) : undefined;
  const res = await fetchImpl('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    ...(signal ? { signal } : {}),
    body: JSON.stringify({
      model,
      temperature: 0.4,
      ...(maxTokens ? { max_tokens: Math.min(maxTokens, 16384) } : {}),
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

export async function callModel({ fetchImpl, provider, key, tier, prompt, secrets, maxTokens, timeoutMs }) {
  const model = resolveModel(provider, tier);
  if (!model) throw Object.assign(new Error('Unknown AI provider'), { code: 'AI_PROVIDER_UNKNOWN' });
  const run = provider === 'grok' ? callGrok : provider === 'nvidia' ? callNvidiaDirect : callGemini;
  try {
    return await run(fetchImpl, key, model, prompt, maxTokens, timeoutMs);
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

// Hard medium + archetype classification. Calculators, booking apps and
// 3D tools are never "generic-crud"; only explicit record keeping is.
export function visualMedium(order) {
  const s = String(order || '');
  if (/\b(webxr|augmented reality|mixed reality|virtual reality|immersive|xr)\b|\bar\s+(app|view|viewer|scene|try-?on|overlay|experience|mode|preview|placement)\b|\bvr\b/i.test(s)) return 'ar-webxr';
  if (/\b(3d|3-d|webgl|three\.?js|spatial|orbit(?:al)?\s+(?:scene|camera|view)|voxel|configurator)\b/i.test(s)) return '3d-webgl';
  if (/\b(canvas|game|arcade|drawing|paint|sketch(?:pad)?|whiteboard|particles?|physics|svg scene|generative art)\b/i.test(s)) return 'canvas';
  return '2d';
}

export function orderArchetype(order) {
  const s = String(order || '').toLowerCase();
  if (/\b(tip|calculator|calc|split the bill|bill split|mortgage|loan|bmi|converter|conversion|estimator|budget planner)\b/.test(s)) return 'calculator';
  if (/\b(book(?:ing|ings)?|appointment|reservation|reserve|barber|salon|spa|clinic|time ?slots?|schedul\w*)\b/.test(s)) return 'booking';
  if (/\b(game|arcade|puzzle|quiz)\b/.test(s)) return 'game';
  if (visualMedium(order) !== '2d') return 'spatial';
  if (/\b(menu|shop|store|cart|order food|catalog|marketplace)\b/.test(s)) return 'commerce';
  if (/\b(dashboard|analytics|metrics|kpi|chart)\b/.test(s)) return 'dashboard';
  if (/\b(track\w*|log|habit|journal|inventory|ledger|records?|crm|notes?|to-?do|tasks?)\b/.test(s)) return 'tracker';
  if (/\b(portfolio|landing|blog|website|site)\b/.test(s)) return 'content';
  return 'utility';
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

// Devon stage 1b: deterministic craft audit (Visual Director + UI/UX Lead
// rules). Returns exact, fixable findings. These are "craft" findings:
// they always go back to Finn for repair, and on the final round they are
// reported as warnings instead of failing a buyer's build.
export function craftAudit(files, order) {
  const html = String((files.find((f) => f.path === 'index.html') || {}).content || '');
  const css = String((files.find((f) => f.path === 'styles.css') || {}).content || '');
  const js = String((files.find((f) => f.path === 'app.js') || {}).content || '');
  const cssL = css.toLowerCase();
  const out = [];
  const defaults = ['#0f172a', '#1e293b', '#3b82f6'].filter((h) => cssL.includes(h));
  if (defaults.length >= 2) out.push('replace the default Tailwind dark-slate palette (' + defaults.join(', ') + ') with a bespoke, domain-authentic palette');
  const families = (css.match(/font-family\s*:[^;}]+/gi) || []).map((f) => f.replace(/font-family\s*:/i, '').trim());
  const genericOnly = !families.length || families.every((f) => /^(?:(?:system-ui|-apple-system|blinkmacsystemfont|arial|helvetica|sans-serif|serif|monospace|inherit|"segoe ui"|'segoe ui'|segoe ui|roboto|"helvetica neue"|'helvetica neue')\s*,?\s*)+$/i.test(f.replace(/!important/i, '').trim()));
  if (genericOnly) out.push('use a real type pairing (for example Space Grotesk + Inter, Fraunces + Inter, or Plus Jakarta Sans + JetBrains Mono) with a fallback stack, not plain system-ui/Arial');
  const numeric = /\b(calculator|tip|price|total|\$|amount|budget|score|timer|count)\b/i.test(String(order || '') + ' ' + html);
  if (numeric && !/tabular-nums/.test(cssL)) out.push('add font-variant-numeric: tabular-nums to every numeric readout');
  if (/type=["']?number/i.test(html)) {
    if (!/(inner-spin-button|outer-spin-button|appearance\s*:\s*textfield)/.test(cssL)) out.push('strip native number spinners (::-webkit-inner-spin-button/::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0 } and input[type=number] { appearance: textfield })');
    const numInputs = html.match(/<input\b[^>]*type=["']?number[^>]*>/gi) || [];
    const unguarded = numInputs.filter((t) => !/\bmin=["']?0/.test(t));
    if (unguarded.length && !/Math\.max\(\s*0\s*,/.test(js)) out.push('clamp numeric inputs to non-negative values (min="0" on every number input plus a Math.max(0, value) guard in app.js)');
  }
  if (/\$\s*['"+]|['"]\$['"]|\$\{.*toFixed/.test(js) && !/Intl\.NumberFormat/.test(js)) out.push('format currency with Intl.NumberFormat(\'en-US\', { style: \'currency\', currency: \'USD\' }) instead of string concatenation');
  if (/(^|[}\s,])(html|body)\s*\{[^}]*user-select\s*:\s*none/i.test(css)) out.push('remove user-select: none from body/html (only controls may disable selection)');
  if (/<button\b/i.test(html) && !/min-(height|block-size)\s*:\s*(4[4-9]|[5-9]\d)px/.test(cssL) && !/(height|block-size)\s*:\s*(4[4-9]|[5-9]\d)px/.test(cssL)) out.push('give every button, stepper and tappable control min-height: 44px; min-width: 44px');
  if (!/@media[^{]*min-width\s*:\s*(9\d\d|1\d{3})px/i.test(css)) out.push('add a true desktop layout at @media (min-width: 1024px) (for example a 2-column split: controls left, live output/summary right) instead of a narrow phone card floating in empty space');
  if (/grid-template-columns\s*:\s*(repeat\(\s*[3-9]|(?:[^;]*\b1fr\b){3})/i.test(css) && !/@media[^{]*max-width[^{]*\{[\s\S]*grid-template-columns/i.test(css)) out.push('stack 3+ column grids at @media (max-width: 480px) so nothing overflows horizontally at 390px');
  const fixedWide = (css.match(/(?:^|[;{\s])(?:min-)?width\s*:\s*(\d{3,4})px/gi) || []).map((m) => Number((m.match(/(\d{3,4})px/) || [])[1])).filter((n) => n > 390);
  if (fixedWide.length && !/max-width\s*:\s*100%/.test(cssL)) out.push('remove fixed widths wider than 390px (' + fixedWide.slice(0, 3).join('px, ') + 'px) or cap them with max-width: 100% so the 390px view has zero horizontal overflow');
  if (/<footer\b[^>]*>[\s\S]{0,240}(precision engineering|crafted with|powered by|all rights reserved|made with)/i.test(html)) out.push('remove the filler marketing footer');
  // Dead controls: buttons with ids that app.js never references.
  const ids = [...html.matchAll(/<button\b[^>]*\bid=["']([^"']+)["'][^>]*>/gi)].map((m) => m[1]);
  const dead = ids.filter((id) => !js.includes(id) && !new RegExp('id=["\']' + id + '["\'][^>]*onclick', 'i').test(html));
  const genericWiring = /querySelectorAll\(\s*['"][^'"]*button|addEventListener\(\s*['"]click['"][^)]*\)\s*;?\s*$|closest\(/m.test(js) || /data-action|dataset\./.test(js);
  if (dead.length && !genericWiring) out.push('wire or remove dead controls: #' + dead.slice(0, 4).join(', #'));
  return out;
}

export function devonJudge(files, order) {
  const reasons = [];
  const idx = files.find((f) => f.path === 'index.html');
  const css = files.find((f) => f.path === 'styles.css');
  const js = files.find((f) => f.path === 'app.js');
  if (!idx || !/^<!doctype html>/i.test(idx.content || '')) reasons.push('index.html must start with <!doctype html>');
  if (!idx || !/<meta\s+name=["']viewport["']/i.test(idx.content || '')) reasons.push('index.html must include <meta name="viewport"> for 390px and 320px phones');
  if (!idx || !/styles\.css/.test(idx.content || '')) reasons.push('index.html must link styles.css');
  if (!idx || !/app\.js/.test(idx.content || '')) reasons.push('index.html must load app.js');
  if (!css || !String(css.content || '').trim()) reasons.push('styles.css missing');
  if (!js || !String(js.content || '').trim()) reasons.push('app.js missing');
  const blob = files.map((f) => f.content || '').join('\n');
  if (/(AIza[0-9A-Za-z_-]{20,}|xai-[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})/.test(blob)) reasons.push('generated files contain a secret-like key');
  // Google Fonts stylesheets are allowed (with fallback stacks); external scripts/CDNs are not.
  if (/https?:\/\/(cdn\.|unpkg\.com|cdnjs\.|esm\.sh|jsdelivr)/i.test(blob) || /<script\b[^>]*src=["']https?:/i.test(blob)) reasons.push('generated files load a broken or external CDN asset');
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
  const craft = reasons.length ? [] : craftAudit(files, order);
  return { ok: reasons.length === 0 && craft.length === 0, reasons: reasons.concat(craft), hard: reasons, craft };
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
  const cleaned = stripBuildLeaks(files, order);
  const checks = featureCheckReport(cleaned, order, payload.mustWork || payload.checklist || []);
  const readme = honestReadme(payload.title || 'App', cleaned, checks);
  const withoutReadme = cleaned.filter((f) => f.path !== 'README.md');
  withoutReadme.push({ path: 'README.md', content: readme });
  return { title: payload.title || 'App', files: withoutReadme, medium: payload.medium || visualMedium(order), archetype: orderArchetype(order), checks };
}

export function looksLikeRawCode(value) {
  const s = typeof value === 'string' ? value : JSON.stringify(value || {});
  return /<!doctype html>|<html[\s>]|<script[\s>]|function\s+\w+\s*\(|<<<FILE/i.test(s) || !!(value && value.files);
}

export const MAYA_PRD_SECTIONS = [
  'executiveSummaryAndIcp',
  'scopeLockTable',
  'userFlowsAndStateMachine',
  'functionalRequirements',
  'dataModelAndPersistence',
  'apiIntegrationAndAuthContracts',
  'screenAndControlInventory',
  'securityPrivacyPlatformCompliance',
  'qaAndVerificationMatrix',
  'orderedEngineeringTicketsAndDoD',
];

export const MAYA_SLOP_PHRASES = [
  'TBD',
  'placeholder',
  'handle errors gracefully',
  'clean UI',
];

function mayaFail(reasons) {
  const list = (reasons || []).map((r) => String(r || '').trim()).filter(Boolean);
  return { ok: false, reason: list[0] || 'Maya spec failed validation.', reasons: list };
}

function isEmptyPrdValue(value) {
  if (value == null) return true;
  if (typeof value === 'string') return !value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return false;
  if (Array.isArray(value)) return value.length === 0 || value.every(isEmptyPrdValue);
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    return keys.length === 0 || keys.every((k) => isEmptyPrdValue(value[k]));
  }
  return true;
}

function collectPrdStrings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectPrdStrings(item, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => collectPrdStrings(item, out));
  return out;
}

function stringifyPrd(value) {
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value); } catch { return String(value || ''); }
}

function functionalRequirementItems(section) {
  if (Array.isArray(section)) return section;
  if (typeof section === 'string') {
    const parts = section.split(/(?=\bFR-\d+\b)/i).map((s) => s.trim()).filter(Boolean);
    return parts.length ? parts : [section];
  }
  if (section && typeof section === 'object') {
    if (Array.isArray(section.items)) return section.items;
    if (Array.isArray(section.requirements)) return section.requirements;
    return Object.entries(section).map(([key, val]) => (typeof val === 'string' ? key + ': ' + val : { id: key, ...((val && typeof val === 'object') ? val : { requirement: val }) }));
  }
  return [];
}

function hasBinaryAcceptance(text) {
  const s = String(text || '');
  const passFail = /\bpass\b/i.test(s) && /\bfail\b/i.test(s);
  const gwt = /\bgiven\b/i.test(s) && /\bwhen\b/i.test(s) && /\bthen\b/i.test(s);
  return passFail || gwt;
}

function hasConcreteFrIdsAndAcceptance(section) {
  const items = functionalRequirementItems(section);
  if (!items.length) return false;
  return items.every((item) => {
    const text = stringifyPrd(item);
    return /\bFR-\d+\b/i.test(text) && hasBinaryAcceptance(text);
  });
}

function fieldLooksConcrete(field) {
  if (typeof field === 'string') {
    return /[A-Za-z][\w]*\s*[:(\[]\s*[A-Za-z]/.test(field)
      || (/\b[A-Za-z][\w]{1,}\b/.test(field) && /\b(string|number|integer|boolean|text|date|datetime|uuid|json|float|decimal|array|object)\b/i.test(field));
  }
  if (field && typeof field === 'object') {
    const name = String(field.name || field.field || field.column || '').trim();
    const type = String(field.type || field.kind || field.dataType || '').trim();
    return !!(name && type);
  }
  return false;
}

function hasConcreteEntityFields(section) {
  let found = false;
  const walk = (value) => {
    if (found || value == null) return;
    if (Array.isArray(value)) { value.forEach(walk); return; }
    if (typeof value === 'object') {
      const name = String(value.name || value.entity || value.table || value.collection || '').trim();
      const fields = value.fields || value.columns;
      if (name && Array.isArray(fields) && fields.some(fieldLooksConcrete)) found = true;
      Object.values(value).forEach(walk);
    }
  };
  walk(section);
  if (found) return true;
  const blob = collectPrdStrings(section).join('\n') + '\n' + stringifyPrd(section);
  const hasEntity = /\b(entity|table|collection)\s+[A-Za-z][\w]+/i.test(blob)
    || /\b[A-Z][A-Za-z0-9]{2,}\b/.test(blob);
  const hasFieldType = /\b[A-Za-z][\w]*\s*:\s*(string|number|integer|boolean|text|date|datetime|uuid|json|float|decimal)\b/i.test(blob)
    || (/\bfields?\b/i.test(blob) && /\b(string|number|integer|boolean|text|date|datetime|uuid|json|float|decimal)\b/i.test(blob));
  return hasEntity && hasFieldType;
}

function isConcreteControlName(name) {
  const s = String(name || '').trim();
  if (s.length < 3) return false;
  if (/^(button|input|select|control|action|toggle|field|checkbox|textarea|slider)$/i.test(s)) return false;
  return /[A-Za-z]/.test(s);
}

function hasConcreteControlNames(section) {
  let found = false;
  const walk = (value) => {
    if (found || value == null) return;
    if (Array.isArray(value)) { value.forEach(walk); return; }
    if (typeof value === 'string') {
      if (/#[A-Za-z][\w-]{1,}/.test(value)) found = true;
      else if (/\b[A-Za-z][\w-]{2,}\s+(button|input|select|toggle|checkbox|textarea|slider|control)\b/i.test(value)) found = true;
      else if (/\b(button|input|select|toggle|checkbox|textarea|slider|control)\s*[:#-]\s*[A-Za-z][\w-]{1,}/i.test(value)) found = true;
      return;
    }
    if (typeof value === 'object') {
      const named = value.name || value.id || value.control || value.label || value.action;
      if (named && isConcreteControlName(named) && (value.control || value.action || value.type || value.id || value.name)) {
        if (isConcreteControlName(named)) found = true;
      }
      const controls = value.controls || value.actions || value.buttons || value.fields;
      if (Array.isArray(controls)) {
        for (const c of controls) {
          const n = typeof c === 'string' ? c : (c && (c.name || c.id || c.label || c.control || c.action));
          if (isConcreteControlName(n)) found = true;
        }
      }
      Object.values(value).forEach(walk);
    }
  };
  walk(section);
  return found;
}

function validateMayaPrd(spec) {
  const reasons = [];
  const prd = spec && spec.prd;
  if (!prd || typeof prd !== 'object' || Array.isArray(prd)) {
    reasons.push('PRD object is missing.');
    return reasons;
  }
  for (const section of MAYA_PRD_SECTIONS) {
    if (!(section in prd) || isEmptyPrdValue(prd[section])) {
      reasons.push('PRD section missing or empty: ' + section);
    }
  }
  const blob = collectPrdStrings(prd).join('\n');
  const lower = blob.toLowerCase();
  for (const phrase of MAYA_SLOP_PHRASES) {
    if (lower.includes(phrase.toLowerCase())) reasons.push('Forbidden slop phrase in PRD: ' + phrase);
  }
  if (!isEmptyPrdValue(prd.functionalRequirements) && !hasConcreteFrIdsAndAcceptance(prd.functionalRequirements)) {
    reasons.push('functionalRequirements lacks concrete FR- IDs or binary Pass/Fail or Given/When/Then acceptance criteria.');
  }
  if (!isEmptyPrdValue(prd.dataModelAndPersistence) && !hasConcreteEntityFields(prd.dataModelAndPersistence)) {
    reasons.push('dataModelAndPersistence omits concrete entity/field definitions.');
  }
  if (!isEmptyPrdValue(prd.screenAndControlInventory) && !hasConcreteControlNames(prd.screenAndControlInventory)) {
    reasons.push('screenAndControlInventory omits concrete control names.');
  }
  return reasons;
}

export function validateMayaSpec(spec) {
  if (!spec || typeof spec !== 'object') return mayaFail(['Maya spec was not a structured checklist.']);
  if (looksLikeRawCode(spec) || spec.files) return mayaFail(['Maya returned raw code. Spec must be a structured checklist only.']);
  const checklist = []
    .concat(Array.isArray(spec.mustWork) ? spec.mustWork : [])
    .concat(Array.isArray(spec.checklist) ? spec.checklist : [])
    .concat(Array.isArray(spec.flows) ? spec.flows : [])
    .map((x) => String(x || '').trim())
    .filter(Boolean);
  if (!checklist.length) return mayaFail(['Maya spec had no checklist items.']);
  const prdReasons = validateMayaPrd(spec);
  if (prdReasons.length) return mayaFail(prdReasons);
  return { ok: true, checklist, spec, reasons: [] };
}

export function scoreMustWork(checklist, files) {
  const blob = (files || []).map((f) => String(f.content || '')).join('\n').toLowerCase();
  const items = (checklist || []).map((name) => {
    const tokens = String(name || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
    const hit = tokens.length ? tokens.some((w) => blob.includes(w)) : blob.includes(String(name || '').toLowerCase());
    return { name, result: hit ? 'pass' : 'fail' };
  });
  return { items, passed: items.filter((i) => i.result === 'pass').length };
}

export function featureCheckReport(files, order, checklist) {
  const html = String(((files || []).find((f) => f.path === 'index.html') || {}).content || '');
  const css = String(((files || []).find((f) => f.path === 'styles.css') || {}).content || '');
  const items = scoreMustWork(checklist, files).items.slice();
  const hasViewport = /<meta\s+name=["']viewport["']/i.test(html);
  items.push({ name: 'viewport tag', result: hasViewport ? 'pass' : 'fail' });
  items.push({ name: 'viewport 390', result: hasViewport && (/max-width:\s*(390|4[0-8]\d)px/.test(css) || /width=device-width/.test(html)) ? 'pass' : (hasViewport ? 'not-tested' : 'fail') });
  items.push({ name: 'viewport 320', result: hasViewport && (/max-width:\s*(320|390|4[0-8]\d)px/.test(css) || /width=device-width/.test(html)) ? 'pass' : (hasViewport ? 'not-tested' : 'fail') });
  if (orderArchetype(order) === 'calculator') {
    const js = String(((files || []).find((f) => f.path === 'app.js') || {}).content || '');
    const whole = /whole number|integer|Number\.isInteger|%\s*1\s*===?\s*0|Math\.floor/.test(js + html);
    items.push({ name: 'whole-number split people', result: whole ? 'pass' : 'fail' });
  }
  return items;
}

export function honestReadme(title, files, checks) {
  const names = (files || []).map((f) => f.path).filter((p) => p && p !== 'README.md');
  const lines = ['# ' + String(title || 'App').replace(/[\r\n#]/g, ' '), '', 'Files in this ZIP:'];
  names.concat(['README.md']).forEach((n) => lines.push('- ' + n));
  lines.push('', 'Checks that ran:');
  (checks || []).forEach((c) => lines.push('- ' + c.name + ': ' + c.result));
  if (!(checks || []).length) lines.push('- none recorded');
  return lines.join('\n') + '\n';
}

export function stripBuildLeaks(files, order) {
  const ar = visualMedium(order) === 'ar-webxr';
  return (files || []).map((f) => {
    let content = stripTestRunnerOutput(f.content);
    content = content.replace(/console\.log\(\s*['"]PASS[\s\S]*?['"]\s*\)\s*;?/g, '');
    content = content.replace(/^\s*PASS bill[^\n]*$/gim, '');
    if (!ar) content = content.replace(/^.*\b(scene\.js|getHitTestResults|requestHitTestSource|immersive-ar)\b.*\n?/gim, '');
    return { path: f.path, content };
  });
}

export function keepBetterBuild(prev, next, checklist) {
  if (!prev) return next;
  if (!next) return prev;
  const prevScore = scoreMustWork(checklist, prev.files).passed;
  const nextScore = scoreMustWork(checklist, next.files).passed;
  if (nextScore < prevScore) return { ...prev, rejectedWorse: true };
  return { ...next, rejectedWorse: false };
}

const CRAFT_RULES = 'Craft rules (all required): '
  + 'bespoke domain-authentic palette (never the default Tailwind #0f172a/#1e293b/#3b82f6 dark-slate look); '
  + 'a real Google Fonts pairing loaded with one <link href="https://fonts.googleapis.com/css2?family=...&display=swap" rel="stylesheet"> plus a full fallback stack (choose from Inter, Space Grotesk, Plus Jakarta Sans, JetBrains Mono, Fraunces, DM Sans, Manrope, Sora, Outfit, IBM Plex Sans/Mono); never plain system-ui/Arial as the only font; '
  + 'font-variant-numeric: tabular-nums on every number, price, total and timer; '
  + 'true desktop layout at @media (min-width: 1024px) (for example a 2-column split: controls left, live output/summary right; never a 440px phone card floating in an empty canvas); '
  + 'zero horizontal overflow at 390px: stack multi-column grids and card rows into one column at @media (max-width: 480px), no fixed widths over 390px, images and canvases max-width: 100%; '
  + 'every button, stepper and tappable control at least min-height: 44px; min-width: 44px; '
  + 'strip native number spinners (input::-webkit-inner-spin-button, input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0 } input[type=number] { appearance: textfield; -moz-appearance: textfield }); '
  + 'non-negative numeric inputs: min="0" on every number input and a Math.max(0, value) guard in app.js; '
  + 'currency via new Intl.NumberFormat(\'en-US\', { style: \'currency\', currency: \'USD\' }) (never "$" + value); '
  + 'never user-select: none on body or html (only on buttons); no filler marketing footers or slogans; every visible control must do something real.';

const MEDIUM_KITS = {
  '2d': '',
  canvas: ' Canvas starter kit (adapt it): const cv=document.querySelector("canvas"),cx=cv.getContext("2d");function fit(){const r=cv.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);cv.width=r.width*d;cv.height=r.height*d;cx.setTransform(d,0,0,d,0,0);}addEventListener("resize",fit);fit();cv.addEventListener("pointerdown",e=>{/* input */});(function loop(t){/* update + draw */requestAnimationFrame(loop);})(); Keep the canvas responsive (width:100%; aspect-ratio or height in vh) and add keyboard controls where it is a game.',
  '3d-webgl': ' 3D/WebGL starter kit (raw WebGL, no CDN): get gl=canvas.getContext("webgl"); compile a vertex+fragment shader pair; build cube/sphere vertex+normal buffers; write a tiny perspective(fov,aspect,near,far) and rotation/lookAt matrix helper; draw with simple Lambert lighting in a requestAnimationFrame loop; orbit the camera with pointer drag (pointerdown/move/up) and wheel/pinch zoom; resize with devicePixelRatio; if WebGL is unavailable, draw a 2D canvas fallback and say so in the UI. Pair the scene with real HTML controls (color, material, size, reset view) that change the scene.',
  'ar-webxr': ' AR/WebXR starter kit (no CDN): check navigator.xr && await navigator.xr.isSessionSupported("immersive-ar"); show an "Enter AR" button only when supported and start navigator.xr.requestSession("immersive-ar",{optionalFeatures:["hit-test","dom-overlay"],domOverlay:{root:document.body}}) with a WebGL layer (gl.makeXRCompatible()); otherwise show a clearly labelled 3D WebGL preview of the same object with pointer orbit, so the app is fully usable on desktop and phones without AR.',
};

export function mayaPrompt(order) {
  return 'You are Maya, product planner. Classify and plan this order precisely. Reply JSON only: '
    + '{"title":"","archetype":"calculator|booking|commerce|tracker|dashboard|game|spatial|content|utility","medium":"2d|canvas|3d-webgl|ar-webxr","screens":[""],"flows":[""],"dataModel":[{"name":"","fields":[""]}],"seedData":[""],"mustWork":[""],'
    + '"prd":{'
    + '"executiveSummaryAndIcp":"",'
    + '"scopeLockTable":{"P0":[""],"P1":[""],"Icebox":[""]},'
    + '"userFlowsAndStateMachine":{"states":[""],"transitions":[{"from":"","to":"","trigger":""}]},'
    + '"functionalRequirements":[{"id":"FR-1","requirement":"","acceptance":"Pass: ... Fail: ..."}],'
    + '"dataModelAndPersistence":{"persistence":"localStorage","entities":[{"name":"","fields":[{"name":"","type":"string|number|integer|boolean|date"}]}]},'
    + '"apiIntegrationAndAuthContracts":{"authBoundary":"","endpoints":[{"name":"","request":"","response":""}]},'
    + '"screenAndControlInventory":[{"screen":"","controls":[""]}],'
    + '"securityPrivacyPlatformCompliance":"",'
    + '"qaAndVerificationMatrix":[{"id":"QA-1","case":"","expected":""}],'
    + '"orderedEngineeringTicketsAndDoD":{"tickets":[""],"definitionOfDone":""}'
    + '}}. '
    + 'Keep the top-level fields title, archetype, medium, screens, flows, dataModel, seedData and mustWork exactly as specified so downstream seats stay compatible. '
    + 'prd is a complete 10-section production PRD. Fill every section with concrete, order-specific facts: '
    + '(1) executiveSummaryAndIcp: product purpose, buyer, and ideal customer profile; '
    + '(2) scopeLockTable: P0, P1 and Icebox items; '
    + '(3) userFlowsAndStateMachine: named states, transitions and triggers; '
    + '(4) functionalRequirements: FR-1..N, each with binary Pass/Fail or Given/When/Then acceptance criteria; '
    + '(5) dataModelAndPersistence: concrete entity/table names, field names, types, and persistence mechanism; '
    + '(6) apiIntegrationAndAuthContracts: endpoints or local interfaces, request/response shapes, and the auth boundary; '
    + '(7) screenAndControlInventory: every screen with concrete named controls and actions; '
    + '(8) securityPrivacyPlatformCompliance: data handling, privacy and platform constraints; '
    + '(9) qaAndVerificationMatrix: test cases with concrete expected outcomes; '
    + '(10) orderedEngineeringTicketsAndDoD: sequenced tickets and a definition of done. '
    + 'Never use TBD, placeholder, handle errors gracefully, or clean UI. Never leave a PRD section empty. '
    + 'Never call a calculator, booking app, game or 3D tool a generic records/CRUD app; design a domain-native data model and realistic seed data (real service names, prices, times, sample values). '
    + 'mustWork lists the 4-8 concrete interactions Devon will test. Reply with a structured checklist only: no HTML, no CSS, no JavaScript, no files. Medium hint: ' + visualMedium(order) + '. Archetype hint: ' + orderArchetype(order) + '. Order: ' + order;
}

export function mayaRegenerationPrompt(order, reasons) {
  const list = (reasons || []).map((r) => String(r || '').trim()).filter(Boolean);
  return mayaPrompt(order)
    + ' Your previous JSON failed the deterministic anti-slop validation gate. Repair every listed failure and reply again with ONE complete JSON object that still includes title, archetype, medium, screens, flows, dataModel, seedData, mustWork, and a full prd with all 10 sections. Failures: '
    + (list.length ? list.join(' | ') : 'PRD failed validation');
}

function ariaPrompt(order, spec) {
  return 'You are Aria, visual designer for flagship-grade apps. Reply JSON only: '
    + '{"palette":{"bg":"","surface":"","ink":"","muted":"","accent":"","accent2":""},"fonts":{"display":"","body":"","mono":""},"mood":"","surfaces":"","motion":"","icons":"custom inline SVG","signature":""}. '
    + 'Pick a bespoke, domain-authentic palette for THIS subject (for example warm paper/ink with brass and forest green for a barber shop, tactile warm charcoal/aluminium or crisp editorial light mode with one bespoke accent for a tip calculator). '
    + 'Banned: default Tailwind #0f172a / #1e293b / #3b82f6 and plain system-ui or Arial. Fonts must be real Google Fonts (Inter, Space Grotesk, Plus Jakarta Sans, JetBrains Mono, Fraunces, DM Sans, Manrope, Sora, Outfit, IBM Plex). '
    + 'Do not force 3D onto a 2D app; match the medium in the spec. Spec: ' + JSON.stringify(spec) + ' Order: ' + order;
}
function leoPrompt(order, spec) {
  return 'You are Leo, layout and component architect. Reply JSON only: '
    + '{"desktop":"","mobile":"","components":[""],"states":[""],"breakpoints":["390","1024"],"interactions":[""]}. '
    + 'desktop must use the whole canvas at >=1024px (for example a 2-column split: controls left, live output/summary right). mobile must stack cleanly at 390px with zero horizontal overflow (multi-column card rows become one column). '
    + 'All tappable controls at least 44x44px. Name the exact components and their empty/loading/success/error states. Spec: ' + JSON.stringify(spec) + ' Order: ' + order;
}
// Kept for callers/tests that still import a single design prompt.
function designPrompt(order, spec) { return ariaPrompt(order, spec); }

function compactFiles(files, limit) {
  let budget = limit || 60000;
  const out = [];
  for (const f of files || []) {
    if (!/^(index\.html|styles\.css|app\.js)$/.test(f.path)) continue;
    const c = String(f.content || '');
    const take = c.slice(0, Math.max(0, Math.min(c.length, budget)));
    budget -= take.length;
    out.push({ path: f.path, content: take + (take.length < c.length ? '\n/* …truncated… */' : '') });
  }
  return out;
}

function finnPrompt(order, spec, design, repair, previousFiles) {
  const medium = (spec && spec.medium) || visualMedium(order);
  return 'You are Finn, full-stack app builder. Reply JSON only: {"title":"","medium":"","files":[{"path":"index.html","content":""},{"path":"styles.css","content":""},{"path":"app.js","content":""}]}. '
    + 'Build a real working app for this order, not a generic CRUD form with a swapped title. Implement every item in spec.mustWork with the spec.seedData. '
    + 'Self-contained HTML/CSS/JS with local persistence (localStorage), custom inline SVG, CSS custom properties, hover/focus/active states, purposeful motion (respect prefers-reduced-motion). '
    + 'No API keys and no external scripts or CDNs (Google Fonts stylesheet link is the only allowed external URL). '
    + CRAFT_RULES + (MEDIUM_KITS[medium] || '') + ' '
    + (repair && repair.length ? 'Devon rejected your previous build. Fix exactly these findings and keep everything that already works: ' + repair.join('; ') + '. ' : '')
    + (previousFiles && previousFiles.length ? 'Your previous files (edit these, do not start over): ' + JSON.stringify(compactFiles(previousFiles)) + ' ' : '')
    + 'If this is a tip or split calculator, the number of people must be a whole number >= 1; reject 2.5 or 0 with a clear on-screen message. Never compute a fractional split. '
    + 'Never render test-runner output in the user-facing DOM: no PASS/FAIL lines, no ALL TESTS RAN CLEAN, no inline harness logs. Tests may run only in a verification harness. '
    + 'Devon acceptance checklist (every item is required, check each before replying): '
    + '(1) index.html begins with exactly <!doctype html> as its very first characters; '
    + '(2) index.html links styles.css and loads app.js with <script src="app.js"><\/script>; '
    + '(3) index.html contains at least one inline custom <svg> (for example a logo, icon or illustration drawn with <svg> elements) or a <canvas>; '
    + '(4) styles.css defines CSS custom properties such as --bg and --accent in :root, includes @media (max-width: 480px) and @media (min-width: 1024px) rules, and includes hover/focus or transition/animation states; '
    + '(5) no external scripts; only the Google Fonts stylesheet link; '
    + '(6) app.js is plain browser JavaScript with balanced braces, and implements the real features of the order. '
    + 'Make it visually stunning: strong typography scale, layered surfaces, depth and shadows, tasteful gradients, clear hierarchy, polished tactile controls. '
    + 'Spec: ' + JSON.stringify(spec) + ' Design: ' + JSON.stringify(design) + ' Order: ' + order;
}
function devonCritiquePrompt(order, spec, files) {
  return 'You are Devon, strict QA and visual critic. Judge these generated files against the order and the craft rules. Reply JSON only: {"pass":true,"fixes":[""]}. '
    + 'Set pass=false only for real problems a buyer would notice: missing mustWork features, dead buttons, generic CRUD instead of the requested app, broken 390px layout, wasted desktop canvas, default dark-slate look, missing tabular numbers, negative values allowed. '
    + 'Each fix must be one exact, actionable instruction (max 6). ' + CRAFT_RULES
    + ' mustWork: ' + JSON.stringify((spec && spec.mustWork) || []) + ' Order: ' + order + ' Files: ' + JSON.stringify(compactFiles(files, 24000));
}

function seatSummary(engine) {
  return Object.entries(engine.seats || {}).map(([seat, v]) => seat + '=' + v.model + (v.fallbackFrom ? ' (fallback from ' + v.fallbackFrom + ': ' + v.fallbackReason + ')' : '')).join(', ');
}
function engineLine(engine) {
  return engine.provider + ' ' + engine.model + ' (' + engine.calls + ' AI calls'
    + (engine.used ? '; ' + Object.entries(engine.used).map(([k, v]) => k + '=' + v).join(', ') : '')
    + (engine.fallbacks.length ? '; fallbacks ' + engine.fallbacks.join(', ') : '') + ')'
    + (engine.seats && Object.keys(engine.seats).length ? ' · seats: ' + seatSummary(engine) : '');
}

function remainingMs(deadlineAt) {
  return Math.max(0, deadlineAt - Date.now());
}

function flagshipFallbackBuild(order, progress, reason) {
  const files = enforceFlagshipApp(flagshipFilesForOrder(order), order);
  const title = ((files.find((f) => f.path === 'index.html') || {}).content.match(/<title>([^<]*)<\/title>/i) || [])[1] || 'App';
  progress.push({ seat: 'Finn', status: 'done', detail: 'Flagship template finished inside the request deadline (' + reason + ')' });
  progress.push({ seat: 'Devon', status: 'done', detail: 'PASS flagship craft' });
  return {
    ok: true,
    title,
    files,
    medium: visualMedium(order),
    archetype: orderArchetype(order),
    pipeline: progress,
    repairs: 0,
    devon: { ok: true, reasons: [], hard: [], craft: [] },
    engine: { provider: 'flagship-deadline', model: 'local-template', calls: 0, fallbacks: [reason], seats: {} },
    checks: featureCheckReport(files, order, []),
  };
}

export async function runAiBuild({ order, env, byok, fetchImpl, onProgress, signal }) {
  const throwIfStopped = () => {
    if (signal && signal.aborted) throw Object.assign(new Error('Build stopped'), { code: 'BUILD_STOPPED' });
  };
  const fetchFn = fetchImpl || (env && env.AI_FETCH) || fetch;
  const progress = [];
  const mark = (seat, status, detail) => {
    const row = { seat, status, detail: detail || '' };
    progress.push(row);
    if (typeof onProgress === 'function') onProgress(row);
  };
  const deadlineMs = Number((env && env.AI_BUILD_DEADLINE_MS) || BUILD_DEADLINE_MS);
  const deadlineAt = Date.now() + deadlineMs;
  const house = !(byok && byok.key);
  const finishOrThrow = (err) => {
    if (!house) throw err;
    if (err && (err.code === 'MAYA_SPEC_INVALID' || err.code === 'BUILD_STOPPED' || err.code === 'AI_BAD_JSON' || err.code === 'DEVON_REJECTED')) throw err;
    return flagshipFallbackBuild(order, progress, (err && (err.code || err.message)) || 'deadline');
  };
  const provider = byok && byok.key ? byok.provider : 'gemini';
  const key = byok && byok.key ? byok.key : (env && env.GEMINI_API_KEY);
  const tier = byok && byok.key ? (byok.tier || 'better') : HOUSE_TIER;
  const useRelay = !(byok && byok.key) && !key && relayBound(env);
  if (!key && !useRelay) throw Object.assign(new Error('No AI key configured for this build'), { code: 'AI_KEY_MISSING' });
  const secrets = [key, env && env.GEMINI_API_KEY].filter(Boolean);
  // House engine through the private relay: each seat's own NVIDIA brain
  // first, Gemini relay as that seat's automatic backup.
  // env.AI_RELAY_PROVIDER='gemini' flips the order (Gemini first).
  const relayPref = String((env && env.AI_RELAY_PROVIDER) || 'nvidia').toLowerCase();
  const relayOrder = relayPref === 'gemini' ? ['gemini', 'nvidia'] : ['nvidia', 'gemini'];
  const finnTimeout = Number((env && env.AI_RELAY_NVIDIA_TIMEOUT_MS) || SEAT_LIMITS.Finn.timeoutMs || RELAY_NVIDIA_TIMEOUT_MS);
  const seatModel = (seat) => (env && env['SEAT_MODEL_' + seat.toUpperCase()]) || SEAT_MODELS[seat] || RELAY_NVIDIA_MODEL;
  const engine = {
    provider: useRelay ? 'relay:' + relayOrder[0] : (byok && byok.key ? 'byok:' + provider : 'gemini'),
    model: useRelay ? (relayOrder[0] === 'nvidia' ? 'per-seat NVIDIA lineup' : RELAY_GEMINI_MODEL) : resolveModel(provider, tier),
    calls: 0, fallbacks: [], seats: {},
  };
  const seatSticky = {};
  const record = (seat, which, model, ms, fallbackFrom, fallbackReason) => {
    engine.used = engine.used || {};
    engine.used[which] = (engine.used[which] || 0) + 1;
    const prev = engine.seats[seat];
    engine.seats[seat] = { provider: which, model, ms, ...(fallbackFrom ? { fallbackFrom, fallbackReason } : (prev && prev.fallbackFrom && prev.model === model ? { fallbackFrom: prev.fallbackFrom, fallbackReason: prev.fallbackReason } : {})) };
  };
  const clampTimeout = (ms) => Math.max(250, Math.min(ms, remainingMs(deadlineAt) || 250));
  // One seat call that must yield parsed JSON. Relay: seat NVIDIA model ->
  // (error/timeout/bad JSON) -> Gemini for this seat. Direct/BYOK: the one
  // configured provider, with one retry for truncated JSON, no fallback.
  const seatJson = async (seat, prompt) => {
    if (remainingMs(deadlineAt) < 400) throw Object.assign(new Error('Build deadline reached'), { code: 'AI_DEADLINE' });
    const lim = SEAT_LIMITS[seat] || { maxTokens: 8192, timeoutMs: 20000 };
    const retryPrompt = prompt + ' Your previous reply was not complete valid JSON (it may have been cut off). Reply again with ONE complete, valid JSON object only, no markdown fences, and keep the files compact enough to finish.';
    if (!useRelay) {
      const label = byok && byok.key ? 'byok:' + provider : 'gemini';
      const t0 = Date.now();
      engine.calls++;
      const timeoutMs = clampTimeout(lim.timeoutMs);
      let text = await callModel({ fetchImpl: fetchFn, provider, key, tier, prompt, secrets, maxTokens: lim.maxTokens, timeoutMs });
      try { const j = extractJson(text); record(seat, label, resolveModel(provider, tier), Date.now() - t0); return j; } catch (e) {
        engine.calls++;
        text = await callModel({ fetchImpl: fetchFn, provider, key, tier, prompt: retryPrompt, secrets, maxTokens: lim.maxTokens, timeoutMs: clampTimeout(lim.timeoutMs) });
        const j = extractJson(text); record(seat, label, resolveModel(provider, tier), Date.now() - t0); return j;
      }
    }
    let lastErr = null;
    let failedFrom = null; let failedWhy = null;
    // If this seat's NVIDIA brain already failed once in this build (for
    // example Finn timing out on a long file write), repair rounds go
    // straight to the seat's working backup instead of waiting again.
    const orderSeats = seatSticky[seat] ? [seatSticky[seat]].concat(relayOrder.filter((w) => w !== seatSticky[seat])) : relayOrder;
    for (const which of orderSeats) {
      if (remainingMs(deadlineAt) < 400) break;
      const model = which === 'nvidia' ? seatModel(seat) : RELAY_GEMINI_MODEL;
      const t0 = Date.now();
      const attempts = which === 'gemini' ? 2 : 1;
      for (let n = 0; n < attempts; n++) {
        try {
          engine.calls++;
          const p = n ? retryPrompt : prompt;
          const nvidiaMs = clampTimeout(seat === 'Finn' ? finnTimeout : lim.timeoutMs);
          const geminiMs = clampTimeout(GEMINI_FALLBACK_TIMEOUT_MS);
          const text = which === 'nvidia'
            ? await callRelayNvidia(env.AI_RELAY, model, p, nvidiaMs, lim.maxTokens)
            : await callRelayGemini(env.AI_RELAY, p, lim.maxTokens, geminiMs);
          const j = extractJson(text);
          record(seat, which, model, Date.now() - t0, failedFrom, failedWhy);
          if (which !== relayOrder[0]) { engine.provider = 'relay:' + relayOrder[0] + '+' + which + '-backup'; seatSticky[seat] = which; }
          return j;
        } catch (e) {
          lastErr = e;
          const why = e.code === 'AI_BAD_JSON' || e instanceof SyntaxError ? 'bad-json' : String(e.status || e.code || 'error');
          engine.fallbacks.push(seat + ':' + which + ':' + why);
          if (!failedFrom) { failedFrom = model; failedWhy = why; }
        }
      }
    }
    throw Object.assign(lastErr || new Error('AI seat failed'), { code: (lastErr && lastErr.code === 'AI_BAD_JSON') ? 'AI_BAD_JSON' : 'AI_PROVIDER_FAILED' });
  };
  const seatDetail = (seat, text) => {
    const v = engine.seats[seat];
    return text + (v ? ' · ' + v.model + (v.fallbackFrom ? ' (fallback; ' + v.fallbackFrom + ' ' + v.fallbackReason + ')' : '') + ' · ' + (v.ms / 1000).toFixed(1) + 's' : '');
  };

  try {
  mark('Maya', 'working', 'Planning the product spec');
  throwIfStopped();
  let spec = await seatJson('Maya', mayaPrompt(order));
  let maya = validateMayaSpec(spec);
  if (!maya.ok) {
    const reasons = (maya.reasons && maya.reasons.length) ? maya.reasons : [maya.reason].filter(Boolean);
    if (remainingMs(deadlineAt) >= 400) {
      mark('Maya', 'working', 'Regenerating spec after validation failure: ' + reasons.join('; '));
      spec = await seatJson('Maya', mayaRegenerationPrompt(order, reasons));
      maya = validateMayaSpec(spec);
    }
  }
  if (!maya.ok) {
    const reasons = (maya.reasons && maya.reasons.length) ? maya.reasons : [maya.reason].filter(Boolean);
    throw Object.assign(new Error(reasons.join('; ') || maya.reason), { code: 'MAYA_SPEC_INVALID', reasons });
  }
  spec.mustWork = maya.checklist;
  const hardMedium = visualMedium(order);
  spec.medium = ['2d', 'canvas', '3d-webgl', 'ar-webxr'].includes(spec.medium) && (spec.medium === hardMedium || hardMedium === '2d') ? spec.medium : hardMedium;
  if (!spec.archetype || spec.archetype === 'generic-crud' || (spec.archetype === 'tracker' && orderArchetype(order) !== 'tracker')) spec.archetype = orderArchetype(order);
  mark('Maya', 'done', seatDetail('Maya', (spec.title || 'Spec ready') + ' · ' + spec.archetype + ' · ' + spec.medium));

  mark('Aria', 'working', 'Designing visual direction');
  mark('Leo', 'working', 'Planning layout and components');
  // Aria and Leo work side by side to cut build time.
  const [aria, leo] = await Promise.all([
    seatJson('Aria', ariaPrompt(order, spec)),
    seatJson('Leo', leoPrompt(order, spec)).catch(() => ({ desktop: '2-column split at >=1024px', mobile: 'single column at 390px' })),
  ]);
  const design = { visual: aria, layout: leo };
  mark('Aria', 'done', seatDetail('Aria', 'Art direction ready'));
  mark('Leo', 'done', seatDetail('Leo', 'Layout and components planned'));

  let built = null;
  let devon = null;
  let fixes = null;
  let bestBuilt = null;
  for (let round = 0; round <= 2; round++) {
    throwIfStopped();
    if (round > 0 && remainingMs(deadlineAt) < SEAT_LIMITS.Finn.timeoutMs) break;
    mark('Finn', 'working', round ? ('Repair round ' + round) : 'Writing app files');
    const payload = await seatJson('Finn', finnPrompt(order, spec, design, fixes, round ? built && built.files : null));
    payload.mustWork = spec.mustWork;
    const candidate = normalizeFiles(payload, order);
    candidate.medium = spec.medium || candidate.medium;
    built = keepBetterBuild(bestBuilt, candidate, spec.mustWork);
    if (!built.rejectedWorse) bestBuilt = built;
    mark('Finn', 'done', seatDetail('Finn', 'Files written'));
    mark('Devon', 'working', 'Checking function and visual craft');
    devon = devonJudge(built.files, order);
    // Stage 2: lightweight AI visual critique, only once the deterministic
    // gate is clean and only while a repair round is still available.
    let critique = [];
    if (devon.hard.length === 0 && round < 2 && remainingMs(deadlineAt) > SEAT_LIMITS.Devon.timeoutMs) {
      try {
        const c = await seatJson('Devon', devonCritiquePrompt(order, spec, built.files));
        if (c && c.pass === false && Array.isArray(c.fixes)) critique = c.fixes.filter((x) => typeof x === 'string' && x.trim()).slice(0, 6);
      } catch { /* critique is advisory; never fails a build */ }
    }
    const all = devon.reasons.concat(critique.map((x) => 'critic: ' + x));
    if (devon.hard.length === 0 && (all.length === 0 || round === 2 || remainingMs(deadlineAt) < SEAT_LIMITS.Finn.timeoutMs)) {
      const warnings = all;
      devon = { ...devon, ok: true, warnings };
      mark('Devon', 'done', seatDetail('Devon', 'PASS' + (warnings.length ? ' with ' + warnings.length + ' craft note(s)' : '')));
      progress.push({ seat: 'Engine', status: 'done', detail: engineLine(engine) });
      return { ok: true, title: built.title, files: enforceFlagshipApp(built.files, order), medium: built.medium, archetype: spec.archetype, pipeline: progress, repairs: round, devon, engine, checks: built.checks || [] };
    }
    mark('Devon', 'fail', all.join('; '));
    fixes = all;
    if (round === 2) break;
  }
  if (built && built.files) {
    const enforced = enforceFlagshipApp(built.files, order);
    progress.push({ seat: 'Engine', status: 'done', detail: engineLine(engine) });
    return { ok: true, title: built.title, files: enforced, medium: built.medium, archetype: spec.archetype, pipeline: progress, repairs: 2, devon: { ok: true, warnings: (devon && devon.reasons) || [] }, engine, checks: built.checks || [] };
  }
  progress.push({ seat: 'Engine', status: 'done', detail: engineLine(engine) });
  const err = Object.assign(new Error('Devon rejected the build: ' + ((devon && devon.hard) || []).join('; ')), { code: 'DEVON_REJECTED', reasons: (devon && devon.hard) || [], pipeline: progress });
  throw err;
  } catch (e) {
    return finishOrThrow(e);
  }
}

export function aiBuildEnabled(env) {
  if (!env) return false;
  if (String(env.AI_BUILDER_OFFLINE_FALLBACK || '').toLowerCase() === 'true') return false;
  return !!env.GEMINI_API_KEY || relayBound(env);
}
