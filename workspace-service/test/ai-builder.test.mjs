import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../free-worker.mjs';
import { devonJudge, runAiBuild, AI_MODELS, SEAT_MODELS, orderArchetype, visualMedium } from '../ai-builder.mjs';
import { validMayaSpec } from './maya-prd-fixture.mjs';

function d1(db) {
  const wrap = (sql, args = []) => ({
    bind: (...next) => wrap(sql, next),
    first: async () => db.prepare(sql).get(...args) || null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: () => {
      const info = db.prepare(sql).run(...args);
      return Promise.resolve({ meta: { changes: Number(info.changes || 0) } });
    },
  });
  return {
    prepare: (sql) => wrap(sql),
    batch: async (stmts) => {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

function envFor(extra = {}) {
  const db = new DatabaseSync(':memory:');
  return {
    DB: d1(db),
    OPEN_ACCESS_TEST_MODE: 'on',
    LICENSE_FETCH: extra.LICENSE_FETCH,
    AI_FETCH: extra.AI_FETCH,
    GEMINI_API_KEY: extra.GEMINI_API_KEY,
    AI_BUILDER_OFFLINE_FALLBACK: extra.AI_BUILDER_OFFLINE_FALLBACK,
    ...extra,
  };
}

function anonHeaders(id = 'anon-browser-demo-01') {
  return { 'content-type': 'application/json', 'x-idirector-anon-id': id };
}

function craftFiles(kind) {
  const specs = {
    tip: {
      title: 'Tip Calculator',
      html: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tip Calculator</title><link rel="stylesheet" href="styles.css"></head><body><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/></svg><h1>Tip Calculator</h1><label>Bill <input id="bill" type="number"></label><label>Tip % <input id="tip" type="number" value="18"></label><label>Tax % <input id="tax" type="number" value="8"></label><label>Split <input id="split" type="number" value="2"></label><p id="out"></p><p id="splitHint"></p><script src="app.js"></script></body></html>',
      css: ':root{--bg:#140b08;--accent:#f59e0b}body{background:var(--bg);color:#fff}button:hover{transform:translateY(-1px)}@media(max-width:430px){body{padding:12px}}',
      js: 'const bill=()=>Number(document.getElementById("bill").value||0);function calc(){const tip=bill()*Number(document.getElementById("tip").value||0)/100;const tax=bill()*Number(document.getElementById("tax").value||0)/100;const raw=Number(document.getElementById("split").value||1);if(!Number.isInteger(raw)||raw<1){document.getElementById("splitHint").textContent="Enter a whole number of people, 1 or more.";return}const split=raw;document.getElementById("out").textContent=((bill()+tip+tax)/split).toFixed(2)}document.getElementById("bill").addEventListener("input",calc);',
    },
    barber: {
      title: 'Barber Booking',
      html: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Barber Booking</title><link rel="stylesheet" href="styles.css"></head><body><svg viewBox="0 0 24 24"><rect width="24" height="24" rx="6"/></svg><h1>Barber Booking</h1><select id="service"><option>Cut</option></select><select id="stylist"><option>Sam</option></select><button id="slot">10:00</button><p id="booked"></p><script src="app.js"></script></body></html>',
      css: ':root{--bg:#1a1014;--accent:#e8a0b0}body{background:var(--bg);color:#fff}button:focus{outline:2px solid var(--accent)}@media(max-width:430px){body{padding:12px}}',
      js: 'document.getElementById("slot").addEventListener("click",()=>{localStorage.setItem("booking",JSON.stringify({service:document.getElementById("service").value,stylist:document.getElementById("stylist").value,time:"10:00"}));document.getElementById("booked").textContent="Booked"})',
    },
    webgl: {
      title: 'Orbit Scene',
      html: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit Scene</title><link rel="stylesheet" href="styles.css"></head><body><canvas id="gl" width="390" height="390"></canvas><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg><script src="app.js"></script></body></html>',
      css: ':root{--bg:#070814;--accent:#67e8f9}body{margin:0;background:var(--bg)}canvas{display:block;width:100%}@media(max-width:430px){canvas{height:70vh}}@keyframes spin{to{transform:rotate(360deg)}}',
      js: 'const c=document.getElementById("gl");const gl=c.getContext("webgl");if(gl){gl.clearColor(0.05,0.07,0.14,1);gl.clear(gl.COLOR_BUFFER_BIT)}',
    },
    generic: {
      title: 'Generic CRUD',
      html: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Generic CRUD</title><link rel="stylesheet" href="styles.css"></head><body><h1>Records</h1><script src="app.js"></script></body></html>',
      css: 'body{margin:0}',
      js: 'console.log("records")',
    },
  };
  const s = specs[kind];
  // Craft bar (Visual Director rules): real fonts, tabular numbers, no spinners,
  // 44px targets, desktop layout. The generic fixture deliberately misses it.
  const CRAFT_CSS = 'body{font-family:"Space Grotesk",Inter,sans-serif}.num{font-variant-numeric:tabular-nums}input::-webkit-inner-spin-button,input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}input[type=number]{appearance:textfield}button{min-height:44px;min-width:44px}@media(min-width:1024px){main{display:grid;grid-template-columns:1fr 1fr}}';
  const html = kind === 'generic' ? s.html : s.html.replace(/type="number"/g, 'type="number" min="0"');
  return {
    title: s.title,
    files: [
      { path: 'index.html', content: html },
      { path: 'styles.css', content: kind === 'generic' ? s.css : s.css + CRAFT_CSS },
      { path: 'app.js', content: s.js },
    ],
  };
}

function geminiOk(text) {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
}

function aiMock(state) {
  return async (url, opts = {}) => {
    const u = String(url);
    const body = opts.body ? JSON.parse(opts.body) : {};
    state.calls.push({ url: u, body, headers: opts.headers || {} });
    if (u.includes('licenses.getidirector.com/verify')) {
      const key = body.key;
      if (state.revoked && state.revoked.has(key)) return new Response(JSON.stringify({ ok: false, error: 'LICENSE_REVOKED' }), { status: 200 });
      if (state.validKeys && state.validKeys.has(key)) return new Response(JSON.stringify({ ok: true, valid: true, edition: 'studio-command', term: 'perpetual' }), { status: 200 });
      return new Response(JSON.stringify({ ok: false, error: 'INVALID_KEY' }), { status: 200 });
    }
    if (state.failKey) {
      return new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 });
    }
    const prompt = u.includes('api.x.ai')
      ? (((body.messages || [])[1] || {}).content || '')
      : (((((body.contents || [])[0] || {}).parts || [])[0] || {}).text || '');
    if (/Reply with JSON only: \{"ok":true/.test(prompt)) return geminiOk('{"ok":true,"ping":"idirector"}');
    if (/You are Maya/.test(prompt)) return geminiOk(JSON.stringify(validMayaSpec({ title: state.kind, medium: state.kind === 'webgl' ? '3d-webgl' : '2d', flows: ['use'], mustWork: ['bill', 'tip', 'split'] })));
    if (/You are Aria/.test(prompt)) return geminiOk(JSON.stringify({ palette: ['#070814', '#f4f7ff', '#f59e0b'], type: 'system-ui', layout: 'stack', motion: 'hover', icons: 'svg' }));
    if (/You are Finn/.test(prompt)) {
      if (state.devonFailOnce && !state.repaired) {
        state.repaired = true;
        return geminiOk(JSON.stringify(craftFiles('generic')));
      }
      return geminiOk(JSON.stringify(craftFiles(state.kind || 'tip')));
    }
    return geminiOk('{"ok":true}');
  };
}

async function create(env, order, headers) {
  const res = await worker.fetch(new Request('https://workspace.test/api/workspaces', {
    method: 'POST', headers, body: JSON.stringify({ order }),
  }), env);
  return { res, data: await res.json() };
}

test('model map keeps Fast Better Best IDs configurable', () => {
  assert.equal(AI_MODELS.gemini.fast, 'gemini-2.5-flash-lite');
  assert.equal(AI_MODELS.grok.best, 'grok-4');
});

test('free demo builds a to-do app and a tip calculator, then caps at 2', async () => {
  const env = envFor({ AI_BUILDER_OFFLINE_FALLBACK: 'true' });
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const a = await create(env, 'build a to-do app', anonHeaders());
  const b = await create(env, 'build a tip calculator', anonHeaders());
  const c = await create(env, 'build a notes app', anonHeaders());
  assert.equal(a.res.status, 200, JSON.stringify(a.data));
  assert.equal(b.res.status, 200, JSON.stringify(b.data));
  assert.equal(a.data.demoRemaining, 1);
  assert.equal(b.data.demoRemaining, 0);
  assert.equal(c.res.status, 402);
  assert.equal(c.data.error, 'DEMO_LIMIT');
});

test('paid license verify rejects revoked keys on build', async () => {
  const state = { validKeys: new Set(['GOOD-KEY']), revoked: new Set(['REVOKED-KEY']), calls: [] };
  const env = envFor({ AI_BUILDER_OFFLINE_FALLBACK: 'true', LICENSE_FETCH: aiMock(state) });
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const bad = await create(env, 'build a to-do app', { ...anonHeaders('anon-licensed-01xxxx'), 'x-license-key': 'REVOKED-KEY' });
  assert.equal(bad.res.status, 403);
  assert.equal(bad.data.error, 'LICENSE_REVOKED');
});

test('included builds decrement and BYOK builds do not', async () => {
  const state = { validKeys: new Set(['GOOD-KEY-20']), calls: [], kind: 'tip' };
  const env = envFor({
    AI_BUILDER_OFFLINE_FALLBACK: 'true',
    LICENSE_FETCH: aiMock(state),
    AI_FETCH: aiMock(state),
    GEMINI_API_KEY: 'house-gemini-key',
  });
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const first = await create(env, 'build a tip calculator', { ...anonHeaders('anon-licensed-02xxxx'), 'x-license-key': 'GOOD-KEY-20' });
  assert.equal(first.res.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.includedUsed, 1);
  assert.equal(first.data.includedRemaining, 19);
  const byok = await create(env, 'build a tip calculator', {
    ...anonHeaders('anon-licensed-02xxxx'),
    'x-license-key': 'GOOD-KEY-20',
    'x-user-ai-provider': 'gemini',
    'x-user-ai-key': 'buyer-gemini-secret-key',
    'x-user-ai-tier': 'fast',
  });
  assert.equal(byok.res.status, 200, JSON.stringify(byok.data));
  assert.equal(byok.data.includedUsed, 1);
  assert.equal(byok.data.buildMode, 'byok');
});

test('test-key and BYOK failure never spend an included build or leak the key', async () => {
  const logs = [];
  const orig = console.log;
  console.log = (...args) => { logs.push(args.join(' ')); };
  try {
    const state = { validKeys: new Set(['GOOD-KEY-BYOK']), calls: [], failKey: true };
    const env = envFor({
      LICENSE_FETCH: aiMock({ validKeys: new Set(['GOOD-KEY-BYOK']), calls: [] }),
      AI_FETCH: aiMock(state),
      GEMINI_API_KEY: 'house-gemini-key',
    });
    await worker.fetch(new Request('https://workspace.test/health'), env);
    const secret = 'buyer-gemini-secret-key';
    const testRes = await worker.fetch(new Request('https://workspace.test/api/ai/test-key', {
      method: 'POST',
      headers: { ...anonHeaders('anon-licensed-03xxxx'), 'x-user-ai-provider': 'gemini', 'x-user-ai-key': secret, 'x-user-ai-tier': 'fast' },
    }), env);
    const tested = await testRes.json();
    assert.equal(tested.error, 'BYOK_KEY_FAILED');
    const built = await create(env, 'build a tip calculator', {
      ...anonHeaders('anon-licensed-03xxxx'),
      'x-license-key': 'GOOD-KEY-BYOK',
      'x-user-ai-provider': 'gemini',
      'x-user-ai-key': secret,
      'x-user-ai-tier': 'fast',
    });
    assert.equal(built.res.status, 422);
    assert.equal(built.data.error, 'BYOK_KEY_FAILED');
    const usage = await env.DB.prepare('SELECT included_used FROM license_usage').all();
    assert.equal((usage.results || []).length, 0);
    const dump = JSON.stringify({ logs, tested, built: built.data, calls: state.calls.map((c) => ({ url: c.url })) });
    assert.equal(dump.includes(secret), false);
    const files = await env.DB.prepare('SELECT content FROM files').all();
    assert.equal(JSON.stringify(files).includes(secret), false);
  } finally {
    console.log = orig;
  }
});

test('AI pipeline builds distinct tip, barber, and WebGL apps and repairs Devon rejects', async () => {
  const tipState = { calls: [], kind: 'tip' };
  const tip = await runAiBuild({ order: 'build a tip calculator', env: { GEMINI_API_KEY: 'house', AI_FETCH: aiMock(tipState) }, fetchImpl: aiMock(tipState) });
  const barberState = { calls: [], kind: 'barber' };
  const barber = await runAiBuild({ order: 'build a barber booking app with services stylists and time slots', env: { GEMINI_API_KEY: 'house' }, fetchImpl: aiMock(barberState) });
  const glState = { calls: [], kind: 'webgl' };
  const gl = await runAiBuild({ order: 'build a 3D WebGL orbit scene', env: { GEMINI_API_KEY: 'house' }, fetchImpl: aiMock(glState) });
  assert.match(tip.files.find((f) => f.path === 'index.html').content, /Tip Calculator/);
  assert.match(barber.files.find((f) => f.path === 'index.html').content, /Barber Booking/);
  assert.match(gl.files.find((f) => f.path === 'app.js').content, /webgl/);
  assert.notEqual(tip.files.find((f) => f.path === 'app.js').content, barber.files.find((f) => f.path === 'app.js').content);

  const repairState = { calls: [], kind: 'tip', devonFailOnce: true };
  const repaired = await runAiBuild({ order: 'build a tip calculator', env: { GEMINI_API_KEY: 'house' }, fetchImpl: aiMock(repairState) });
  assert.equal(repaired.ok, true);
  assert.ok(repaired.repairs >= 1);
  assert.equal(devonJudge(craftFiles('generic').files, 'build a tip calculator').ok, false);
});

test('Grok BYOK test-key uses xAI chat completions', async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true,"ping":"idirector"}' } }] }), { status: 200 });
  };
  const env = envFor({ AI_FETCH: fetchImpl });
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const res = await worker.fetch(new Request('https://workspace.test/api/ai/test-key', {
    method: 'POST',
    headers: { ...anonHeaders('anon-grok-test-01xxxx'), 'x-user-ai-provider': 'grok', 'x-user-ai-key': 'xai-test-key-123456', 'x-user-ai-tier': 'better' },
  }), env);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.detail, 'This key works.');
  assert.ok(calls.some((u) => u.includes('https://api.x.ai/v1/chat/completions')));
});

function relayMock(state) {
  return {
    fetch: async (url, opts) => {
      const u = String(url);
      const body = JSON.parse(opts.body);
      const headers = opts.headers || {};
      state.calls.push({ url: u, origin: headers.origin, auth: headers.authorization, model: body.model });
      const prompt = u.endsWith('/gemini') ? body.prompt : (((body.messages || [])[1] || {}).content || '');
      if (state.nvidiaDown && !u.endsWith('/gemini')) return new Response(JSON.stringify({ error: 'NVIDIA down' }), { status: 502 });
      let text = '{"ok":true}';
      if (/You are Maya/.test(prompt)) text = JSON.stringify(validMayaSpec({ title: 'Tip Calculator', medium: '2d', flows: ['calc'], mustWork: ['split'] }));
      else if (/You are Aria/.test(prompt)) text = JSON.stringify({ palette: ['#140b08', '#fff', '#f59e0b'], type: 'system-ui', layout: 'stack', motion: 'hover', icons: 'svg' });
      else if (/You are Finn/.test(prompt)) text = JSON.stringify(craftFiles('tip'));
      else if (/idirector/.test(prompt)) text = '{"ok":true,"ping":"idirector"}';
      if (u.endsWith('/gemini')) {
        const half = Math.ceil(text.length / 2);
        const sse = [text.slice(0, half), text.slice(half)].map((t) => 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) + '\r\n\r\n').join('');
        return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
    },
  };
}

test('house builds go through the private AI_RELAY binding (Nemotron first) when no direct Gemini key', async () => {
  const state = { calls: [] };
  const env = envFor({ AI_RELAY: relayMock(state) });
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const r = await create(env, 'Build a sleek, tactile tip calculator with bill split and custom percentages', anonHeaders('anon-relay-demo-01'));
  assert.equal(r.res.status, 200, JSON.stringify(r.data));
  assert.ok(!r.data.pipeline.some((p) => /Offline template fallback/.test(p.detail)), JSON.stringify(r.data.pipeline));
  assert.ok(r.data.pipeline.some((p) => p.seat === 'Engine' && /relay:nvidia per-seat NVIDIA lineup/.test(p.detail) && /Maya=nvidia\/nemotron-3.5-lightning-30b-a3b/.test(p.detail) && /Leo=nvidia\/nemotron-3-nano-omni-30b-a3b-reasoning/.test(p.detail)), JSON.stringify(r.data.pipeline));
  assert.ok(state.calls.length >= 4);
  assert.ok(state.calls.every((c) => c.origin === 'https://getidirector.com' && !c.auth));
  assert.ok(state.calls.every((c) => !c.url.endsWith('/gemini')), 'no Gemini fallback needed');
  assert.ok(state.calls.some((c) => c.model === 'nvidia/nemotron-3.5-lightning-30b-a3b'));
  assert.ok(state.calls.some((c) => c.model === 'nvidia/nemotron-3.5-super-vl-120b-a12b'));
  assert.ok(state.calls.some((c) => c.model === 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning'));
  const files = await env.DB.prepare('SELECT path, content FROM files WHERE ws=?').bind(r.data.workspace.id).all();
  const html = files.results.find((f) => f.path === 'index.html').content;
  assert.match(html, /Tip Calculator/);
});

test('relay falls back to /gemini SSE when Nemotron fails', async () => {
  const state = { calls: [], nvidiaDown: true };
  const built = await runAiBuild({ order: 'build a tip calculator', env: { AI_RELAY: relayMock(state) } });
  assert.equal(built.ok, true);
  assert.equal(built.engine.provider, 'relay:nvidia+gemini-backup');
  const seatsTried = Object.keys(built.engine.seats);
  assert.equal(state.calls.filter((c) => !c.url.endsWith('/gemini')).length, seatsTried.length, 'each seat tries its own NVIDIA brain once, then Gemini');
  for (const seat of seatsTried) {
    assert.equal(built.engine.seats[seat].provider, 'gemini', seat);
    assert.equal(built.engine.seats[seat].model, 'gemini-3.5-flash-lite', seat);
    assert.ok(built.engine.seats[seat].fallbackFrom, seat + ' logs which NVIDIA model it fell back from');
  }
  assert.ok(state.calls.filter((c) => c.url.endsWith('/gemini')).every((c) => c.model === 'gemini-3.5-flash-lite'));
});

test('a mid-build Nemotron failure falls back to Gemini for that call and the rest', async () => {
  const state = { calls: [] };
  const mock = relayMock(state);
  let finnSeen = 0;
  const relay = { fetch: async (url, opts) => {
    const body = JSON.parse(opts.body);
    const prompt = String(url).endsWith('/gemini') ? body.prompt : (((body.messages || [])[1] || {}).content || '');
    if (!String(url).endsWith('/gemini') && /You are Finn/.test(prompt)) { state.calls.push({ url: String(url), fail: true }); finnSeen++; return new Response('timeout', { status: 524 }); }
    return mock.fetch(url, opts);
  } };
  const built = await runAiBuild({ order: 'build a tip calculator', env: { AI_RELAY: relay } });
  assert.equal(built.ok, true);
  assert.equal(built.engine.provider, 'relay:nvidia+gemini-backup');
  assert.equal(finnSeen, 1, 'Finn tries NVIDIA once, then Gemini');
  assert.equal(built.engine.seats.Finn.provider, 'gemini');
  assert.equal(built.engine.seats.Maya.provider, 'nvidia', 'other seats keep their own NVIDIA brain');
  assert.ok(built.pipeline.some((p) => p.seat === 'Engine' && /gemini=/.test(p.detail)));
});

test('direct house Gemini key still wins over the relay; BYOK NVIDIA goes direct', async () => {
  const relayState = { calls: [] };
  const direct = { calls: [], kind: 'tip' };
  const built = await runAiBuild({ order: 'build a tip calculator', env: { GEMINI_API_KEY: 'house', AI_RELAY: relayMock(relayState) }, fetchImpl: aiMock(direct) });
  assert.equal(built.engine.provider, 'gemini');
  assert.equal(relayState.calls.length, 0);
  const nv = [];
  const nvFetch = async (url, opts) => {
    nv.push({ url: String(url), auth: opts.headers.authorization, model: JSON.parse(opts.body).model });
    const prompt = ((JSON.parse(opts.body).messages || [])[1] || {}).content || '';
    let text = '{"ok":true,"ping":"idirector"}';
    if (/You are Maya/.test(prompt)) text = JSON.stringify(validMayaSpec({ title: 'Tip Calculator', medium: '2d', mustWork: ['bill', 'tip', 'split'] }));
    else if (/You are Aria/.test(prompt)) text = JSON.stringify({ palette: ['#000'] });
    else if (/You are Finn/.test(prompt)) text = JSON.stringify(craftFiles('tip'));
    return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
  };
  const b2 = await runAiBuild({ order: 'build a tip calculator', env: { AI_RELAY: relayMock({ calls: [] }) }, byok: { provider: 'nvidia', key: 'nvapi-buyer-key-123', tier: 'better' }, fetchImpl: nvFetch });
  assert.equal(b2.engine.provider, 'byok:nvidia');
  assert.ok(nv.every((c) => c.url === 'https://integrate.api.nvidia.com/v1/chat/completions' && c.model === 'nvidia/nemotron-3.5-super-vl-120b-a12b'));
});

test('no key and no relay keeps the offline template path for demos', async () => {
  const env = envFor({});
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const r = await create(env, 'build a tip calculator', anonHeaders('anon-nokey-demo-01'));
  assert.equal(r.res.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.pipeline.some((p) => /Offline template fallback/.test(p.detail)));
});

test('a truncated JSON reply is retried once instead of failing the build', async () => {
  const state = { calls: [], truncated: false };
  const mock = relayMock(state);
  const relay = { fetch: async (url, opts) => {
    const body = JSON.parse(opts.body);
    const prompt = String(url).endsWith('/gemini') ? body.prompt : (((body.messages || [])[1] || {}).content || '');
    if (/You are Finn/.test(prompt) && !state.truncated) {
      state.truncated = true;
      const cut = '```json\n{"title":"Tip Calculator","files":[{"path":"index.html","content":"<!doctype html><html><body><svg></svg>';
      return new Response('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: cut }] } }] }) + '\n\n', { status: 200 });
    }
    return mock.fetch(url, opts);
  } };
  const built = await runAiBuild({ order: 'build a tip calculator', env: { AI_RELAY: relay, AI_RELAY_PROVIDER: 'gemini' } });
  assert.equal(built.ok, true);
  assert.equal(state.truncated, true);
  assert.ok(built.engine.calls >= 4);
});

test('five-seat lineup: each seat calls its own NVIDIA model, thinking off, Finn gets 16384 tokens', async () => {
  const seen = [];
  const mock = relayMock({ calls: [] });
  const relay = { fetch: async (url, opts) => {
    const body = JSON.parse(opts.body);
    const prompt = String(url).endsWith('/gemini') ? body.prompt : (((body.messages || [])[1] || {}).content || '');
    const seat = (prompt.match(/You are (Maya|Aria|Leo|Finn|Devon)/) || [])[1];
    seen.push({ seat, model: body.model, kw: body.chat_template_kwargs, max: body.max_tokens, gemini: String(url).endsWith('/gemini') });
    return mock.fetch(url, opts);
  } };
  const built = await runAiBuild({ order: 'build a tip calculator with bill split', env: { AI_RELAY: relay } });
  assert.equal(built.ok, true);
  const bySeat = (s) => seen.find((c) => c.seat === s);
  assert.equal(bySeat('Maya').model, SEAT_MODELS.Maya);
  assert.equal(bySeat('Aria').model, SEAT_MODELS.Aria);
  assert.equal(bySeat('Leo').model, SEAT_MODELS.Leo);
  assert.equal(bySeat('Finn').model, SEAT_MODELS.Finn);
  assert.equal(SEAT_MODELS.Maya, 'nvidia/nemotron-3.5-lightning-30b-a3b');
  assert.equal(SEAT_MODELS.Aria, 'nvidia/nemotron-3.5-super-vl-120b-a12b');
  assert.equal(SEAT_MODELS.Leo, 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
  assert.equal(SEAT_MODELS.Devon, 'nvidia/nemotron-3.5-lightning-30b-a3b');
  assert.equal(bySeat('Finn').max, 16384);
  for (const c of seen.filter((x) => /nemotron/.test(x.model || ''))) assert.deepEqual(c.kw, { enable_thinking: false });
  assert.ok(seen.every((c) => !c.gemini));
  assert.equal(built.archetype, 'calculator');
});

test('a seat whose NVIDIA reply is unusable JSON falls back to Gemini for that seat only', async () => {
  const mock = relayMock({ calls: [] });
  const relay = { fetch: async (url, opts) => {
    const body = JSON.parse(opts.body);
    const prompt = String(url).endsWith('/gemini') ? body.prompt : (((body.messages || [])[1] || {}).content || '');
    if (!String(url).endsWith('/gemini') && /You are Aria/.test(prompt)) return new Response(JSON.stringify({ choices: [{ message: { content: 'Sure! Here is a palette: warm and cozy.' } }] }), { status: 200 });
    return mock.fetch(url, opts);
  } };
  const built = await runAiBuild({ order: 'build a tip calculator', env: { AI_RELAY: relay } });
  assert.equal(built.engine.seats.Aria.provider, 'gemini');
  assert.equal(built.engine.seats.Aria.fallbackReason, 'bad-json');
  assert.equal(built.engine.seats.Aria.fallbackFrom, SEAT_MODELS.Aria);
  assert.equal(built.engine.seats.Maya.provider, 'nvidia');
  assert.equal(built.engine.seats.Finn.provider, 'nvidia');
  assert.ok(built.engine.fallbacks.includes('Aria:nvidia:bad-json'));
});

test('BYOK never silently falls back to the house relay', async () => {
  const relayState = { calls: [] };
  const failing = async () => new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 });
  await assert.rejects(runAiBuild({ order: 'build a tip calculator', env: { AI_RELAY: relayMock(relayState) }, byok: { provider: 'gemini', key: 'AIza-buyer-key-0000000000000000', tier: 'better' }, fetchImpl: failing }), (e) => e.code === 'AI_PROVIDER_FAILED');
  assert.equal(relayState.calls.length, 0);
});

test('Devon craft gate catches dark-slate defaults, spinners, negatives, body user-select and missing desktop layout', () => {
  const bad = [
    { path: 'index.html', content: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="styles.css"></head><body><svg></svg><h1>Tip</h1><input id="bill" type="number"><button id="go">Go</button><button id="dead">Dead</button><footer>Tactile precision engineering</footer><script src="app.js"></script></body></html>' },
    { path: 'styles.css', content: ':root{--bg:#0f172a;--card:#1e293b;--accent:#3b82f6}body{font-family:system-ui,Arial,sans-serif;user-select:none}button:hover{opacity:.9}@media(max-width:430px){body{padding:8px}}' },
    { path: 'app.js', content: 'document.getElementById("go").onclick=()=>{const v=Number(document.getElementById("bill").value);document.title="$"+v.toFixed(2)};' },
  ];
  const v = devonJudge(bad, 'build a tip calculator');
  assert.equal(v.ok, false);
  const txt = v.craft.join(' | ');
  for (const re of [/dark-slate/, /type pairing/, /tabular-nums/, /spinners/, /non-negative/, /Intl\.NumberFormat/, /user-select/, /44px/, /desktop layout/, /filler marketing footer/, /dead controls: #dead/]) assert.match(txt, re);
  const good = craftFiles('tip').files;
  assert.deepEqual(devonJudge(good, 'build a tip calculator').craft, []);
});

test('craft classification: calculators, booking and 3D are never generic-crud', () => {
  assert.equal(orderArchetype('Sleek tactile tip calculator with bill split'), 'calculator');
  assert.equal(orderArchetype('Build a sleek neighborhood barber shop booking app with service menu'), 'booking');
  assert.equal(orderArchetype('salon appointment scheduler'), 'booking');
  assert.equal(visualMedium('Build an interactive 3D WebGL product configurator'), '3d-webgl');
  assert.equal(visualMedium('AR try-on for sunglasses with WebXR'), 'ar-webxr');
  assert.equal(visualMedium('a canvas drawing app'), 'canvas');
  assert.equal(visualMedium('Build a barber booking app'), '2d');
});
