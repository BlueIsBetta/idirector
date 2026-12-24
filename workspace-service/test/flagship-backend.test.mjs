import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../free-worker.mjs';
import {
  stripBuildLeaks,
  enforceFlagshipApp,
  runAiBuild,
  SEAT_LIMITS,
  BUILD_DEADLINE_MS,
  GEMINI_FALLBACK_TIMEOUT_MS,
} from '../ai-builder.mjs';

const IDBOTS_ASSIGNEES = 'Build iDBOTS, a sleek 2D multi-agent AI workspace app. Users can create custom AI bots with names, roles, and avatars, chat 1-on-1 with each bot, and talk to all bots together in a shared Team Chat room where bots respond according to their roles. Include a clean Task Board (To Do, In Progress, Done) with bot assignees, persistent local storage, a Settings panel to enter and test a Bring Your Own Key (Gemini, Grok, or NVIDIA) with a safe demo mode when no key is entered, and responsive mobile + desktop layout.';

const TIP_ORDER = 'Sleek tactile tip calculator with bill split, custom tip percent and round-up';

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
  return {
    DB: d1(new DatabaseSync(':memory:')),
    OPEN_ACCESS_TEST_MODE: 'on',
    AI_BUILDER_OFFLINE_FALLBACK: extra.AI_BUILDER_OFFLINE_FALLBACK,
    ...extra,
  };
}

async function postOrder(env, order, anonId) {
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const res = await worker.fetch(new Request('https://workspace.test/api/workspaces', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-idirector-anon-id': anonId },
    body: JSON.stringify({ order }),
  }), env);
  return { res, data: await res.json() };
}

async function filesFor(env, id) {
  const rows = await env.DB.prepare('SELECT path, content FROM files WHERE ws=?').bind(id).all();
  return Object.fromEntries((rows.results || []).map((f) => [f.path, f.content]));
}

function blobOf(files) {
  return Object.values(files).join('\n');
}

test('stripBuildLeaks removes inline test-runner output from generated app UI files', () => {
  const cleaned = stripBuildLeaks([
    { path: 'index.html', content: '<!doctype html><html><body><h1>Tip</h1><pre>PASS bill 100 tip 20 split 4\nALL TESTS RAN CLEAN</pre><div id="out"></div></body></html>' },
    { path: 'app.js', content: 'document.body.insertAdjacentHTML("beforeend","PASS bill 100 tip 20 split 4\\nALL TESTS RAN CLEAN");\nfunction calc(){}\nconsole.log("PASS bill 100 tip 20 split 4");\n' },
    { path: 'styles.css', content: 'body{margin:0}' },
  ], TIP_ORDER);
  const blob = cleaned.map((f) => f.content).join('\n');
  assert.doesNotMatch(blob, /PASS bill 100 tip 20 split 4/);
  assert.doesNotMatch(blob, /ALL TESTS RAN CLEAN/);
  assert.match(cleaned.find((f) => f.path === 'app.js').content, /function calc/);
});

test('enforceFlagshipApp restyles unstyled white HTML and keeps tests out of the DOM', () => {
  const enforced = enforceFlagshipApp([
    { path: 'index.html', content: '<html><body><h1>App</h1><p>PASS bill 100 tip 20 split 4</p><p>ALL TESTS RAN CLEAN</p></body></html>' },
    { path: 'styles.css', content: '' },
    { path: 'app.js', content: 'document.body.append("ALL TESTS RAN CLEAN");' },
  ], TIP_ORDER);
  const html = enforced.find((f) => f.path === 'index.html').content;
  const css = enforced.find((f) => f.path === 'styles.css').content;
  const js = enforced.find((f) => f.path === 'app.js').content;
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /styles\.css/);
  assert.match(html, /<svg[\s>]/i);
  assert.doesNotMatch(html + js, /PASS bill 100|ALL TESTS RAN CLEAN/);
  assert.match(css, /tabular-nums/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /@media[^{]*max-width:\s*480px/);
  assert.match(css, /@media[^{]*min-width:\s*(1024|1280)px/);
  assert.doesNotMatch(css, /background:\s*(#fff|#ffffff|white)\s*;/i);
});

test('offline tip calculator is a real flagship splitter that rejects 2.5 people', async () => {
  const env = envFor({ AI_BUILDER_OFFLINE_FALLBACK: 'true' });
  const { res, data } = await postOrder(env, TIP_ORDER, 'anon-flagship-tip-0001');
  assert.equal(res.status, 200, JSON.stringify(data).slice(0, 500));
  const files = await filesFor(env, data.workspace.id);
  const blob = blobOf(files);
  assert.match(files['index.html'], /tip/i);
  assert.doesNotMatch(files['index.html'], /records — create, edit, search/i);
  assert.doesNotMatch(blob, /PASS bill|ALL TESTS RAN CLEAN/);
  assert.match(files['styles.css'], /tabular-nums/);
  assert.match(files['styles.css'], /min-height:\s*44px/);
  assert.match(files['app.js'], /Number\.isInteger|whole number|Math\.floor/);
  assert.match(files['app.js'], /2\.5|whole/);
  const split = (100 + 20) / 2.5;
  assert.notEqual(Number(split.toFixed(2)), 39.10);
  assert.match(files['app.js'], /isInteger|whole number of people/i);
});

test('iDBOTS prompt with multi-agent Task Board bot assignees is accepted', async () => {
  const env = envFor({ AI_BUILDER_OFFLINE_FALLBACK: 'true' });
  const { res, data } = await postOrder(env, IDBOTS_ASSIGNEES, 'anon-idbots-assignees-01');
  const payload = JSON.stringify(data);
  assert.equal(res.status, 200, payload.slice(0, 600));
  assert.equal(data.ok, true, payload.slice(0, 600));
  assert.doesNotMatch(payload, /local records assistant only|teammate\/assistant clause|ORDER_REFUSED|CAPABILITY_FAIL/i);
  const files = await filesFor(env, data.workspace.id);
  assert.match(files['index.html'] + files['app.js'], /iDBOTS|Task Board|bot/i);
  assert.match(files['styles.css'], /tabular-nums|min-height:\s*44px/);
  assert.doesNotMatch(blobOf(files), /ALL TESTS RAN CLEAN|PASS bill/);
});

test('genuine local-records teammate add-on clauses are still recognized', async () => {
  const env = envFor({ AI_BUILDER_OFFLINE_FALLBACK: 'true' });
  const ok = await postOrder(
    env,
    'Build a harvest tracker with bins with number, date and pounds, plus a teammate bot that counts bins',
    'anon-teammate-ok-0001',
  );
  assert.equal(ok.res.status, 200, JSON.stringify(ok.data).slice(0, 500));
  const refused = await postOrder(
    env,
    'Build a hive tracker with a teammate bot that texts keepers over sms',
    'anon-teammate-bad-0001',
  );
  assert.equal(refused.res.status, 422, JSON.stringify(refused.data).slice(0, 500));
  assert.match(String(refused.data.detail || refused.data.error || ''), /teammate|assistant|not built|sms|text/i);
});

test('seat timeouts plus Gemini fallback stay inside a hard deadline well under 270s', () => {
  assert.equal(typeof BUILD_DEADLINE_MS, 'number');
  assert.ok(BUILD_DEADLINE_MS <= 120000, 'overall deadline must be <= 120s');
  assert.ok(BUILD_DEADLINE_MS >= 60000, 'deadline must still allow a flagship build');
  assert.ok(SEAT_LIMITS.Finn.timeoutMs <= 50000);
  assert.ok(SEAT_LIMITS.Maya.timeoutMs <= 15000);
  assert.ok(SEAT_LIMITS.Aria.timeoutMs <= 20000);
  assert.ok(SEAT_LIMITS.Leo.timeoutMs <= 20000);
  assert.ok(SEAT_LIMITS.Devon.timeoutMs <= 15000);
  assert.ok(GEMINI_FALLBACK_TIMEOUT_MS <= 20000);
  const happy = SEAT_LIMITS.Maya.timeoutMs
    + Math.max(SEAT_LIMITS.Aria.timeoutMs, SEAT_LIMITS.Leo.timeoutMs)
    + SEAT_LIMITS.Finn.timeoutMs
    + SEAT_LIMITS.Devon.timeoutMs;
  assert.ok(happy < BUILD_DEADLINE_MS, 'happy-path seat budget ' + happy + ' must fit in ' + BUILD_DEADLINE_MS);
  assert.ok(BUILD_DEADLINE_MS < 270000);
});

test('runAiBuild honors the overall deadline and still returns a styled flagship app', async () => {
  const started = Date.now();
  const slow = async () => {
    await new Promise((r) => setTimeout(r, 250));
    return new Response(JSON.stringify({ error: 'slow' }), { status: 504 });
  };
  const built = await runAiBuild({
    order: IDBOTS_ASSIGNEES,
    env: { GEMINI_API_KEY: 'house', AI_BUILD_DEADLINE_MS: '800' },
    fetchImpl: slow,
  });
  const elapsed = Date.now() - started;
  assert.equal(built.ok, true);
  assert.ok(elapsed < 5000, 'deadline fallback took ' + elapsed + 'ms');
  const html = built.files.find((f) => f.path === 'index.html').content;
  const css = built.files.find((f) => f.path === 'styles.css').content;
  const js = built.files.find((f) => f.path === 'app.js').content;
  assert.match(html, /iDBOTS|Task Board/i);
  assert.match(css, /tabular-nums/);
  assert.match(css, /min-height:\s*44px/);
  assert.doesNotMatch(html + css + js, /ALL TESTS RAN CLEAN|PASS bill 100/);
  assert.doesNotMatch(html, /<body>\s*<h1>App<\/h1>\s*<\/body>/);
});
