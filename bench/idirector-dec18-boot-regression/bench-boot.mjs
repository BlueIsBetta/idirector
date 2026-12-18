// Devon QA — iDIRECTOR boot regression bench (headless, no deps).
// Usage: node bench-boot.mjs <root-dir-with-index.html> [--settle-ms 8000]
// Serves root on 127.0.0.1 (ephemeral), drives chrome-headless-shell via CDP,
// aborts all non-local requests (recorded, not counted as console errors),
// fresh profile, then: load -> Home values -> nav click -> modal click ->
// board counts -> Page.reload -> repeat Home/nav/modal. Exit 1 on any FAIL.
// Env: CHROME_BIN overrides the headless-shell path.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

const root = path.resolve(process.argv[2] || '.');
const settleMs = Number((process.argv.find(a => a.startsWith('--settle-ms=')) || '').split('=')[1] || 8000);
const CHROME = process.env.CHROME_BIN ||
  path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
if (!fs.existsSync(path.join(root, 'index.html'))) { console.error('FAIL no index.html in ' + root); process.exit(2); }
if (!fs.existsSync(CHROME)) { console.error('FAIL chrome not found: ' + CHROME + ' (set CHROME_BIN)'); process.exit(2); }

let pass = 0, fail = 0;
const t = (name, cond, detail = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')); cond ? pass++ : fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- static server (root only) ----
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

// ---- launch chrome, grab browser ws ----
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bootqa-'));
const chrome = spawn(CHROME, ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, '--window-size=1280,900', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const browserWs = await new Promise((res, rej) => {
  let buf = ''; const to = setTimeout(() => rej(new Error('chrome ws timeout: ' + buf)), 15000);
  chrome.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); res(m[1]); } });
  chrome.on('exit', c => rej(new Error('chrome exited ' + c + ': ' + buf)));
});

// ---- minimal CDP client (flatten sessions) ----
const ws = new WebSocket(browserWs);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const listeners = [];
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  else if (m.method) listeners.forEach(f => f(m));
};
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = ++seq; pending.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
const cdp = (method, params) => send(method, params, S);

const consoleErrors = [], exceptions = [], localNetFails = [], blockedExternal = [];
listeners.push(async m => {
  if (m.sessionId !== S) return;
  const p = m.params || {};
  if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error')
    consoleErrors.push((p.args || []).map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  if (m.method === 'Runtime.exceptionThrown')
    exceptions.push((p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').slice(0, 300));
  if (m.method === 'Log.entryAdded' && p.entry?.level === 'error' && !/127\.0\.0\.1/.test(p.entry.url || '') && p.entry.source !== 'network')
    consoleErrors.push('log: ' + p.entry.text.slice(0, 300));
  if (m.method === 'Network.loadingFailed' && !p.canceled) localNetFails.push(p.errorText + ' ' + (p.type || ''));
  if (m.method === 'Fetch.requestPaused') {
    const url = p.request.url;
    const local = url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:');
    try {
      if (local) await cdp('Fetch.continueRequest', { requestId: p.requestId });
      else { blockedExternal.push(url.slice(0, 120)); await cdp('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }); }
    } catch {}
  }
});
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Network.enable');
await cdp('Fetch.enable', { patterns: [{ urlPattern: '*' }] });

const evaluate = async expr => {
  const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('evaluate: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
};
const snapshot = () => evaluate(`(() => {
  const txt = id => { const e = document.getElementById(id); return e ? e.textContent.trim() : null; };
  const vis = id => { const e = document.getElementById(id); if (!e) return null;
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    return !e.classList.contains('hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  return { readyState: document.readyState, title: document.title,
    homePending: txt('home-pending-count'), homeBoard: txt('home-board-counts'),
    homeLastUpdate: txt('home-last-update'), decisionsBadge: txt('decisions-badge'),
    surface: { queued: txt('surface-count-queued'), working: txt('surface-count-working'),
               blocked: txt('surface-count-blocked'), done: txt('surface-count-done') },
    board: { queued: txt('count-queued'), working: txt('count-working'),
             blocked: txt('count-blocked'), done: txt('count-done') },
    tabSurfaceVis: vis('tab-surface'), tabProjectVis: vis('tab-project'),
    tabSettingsVis: vis('tab-settings'), tabDispatchVis: vis('tab-dispatch'),
    modalNewTaskVis: vis('modal-new-task'), licenseModalVis: vis('license-modal'),
    switchTabType: typeof window.switchTab, openNewTaskType: typeof window.openNewTaskModal,
    pendingTab: window.__pendingTab ?? null,
    singleTabBanner: !!document.getElementById('idirector-single-tab-banner') };
})()`);
async function realClick(selector, label) {
  const pt = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)});
    if (!e) return null; e.scrollIntoView({block:'center'});
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (cs.display === 'none' || r.width === 0 || r.height === 0) return { hidden: true };
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, hitOk: !!hit && (hit === e || e.contains(hit)), hit: hit ? (hit.id || hit.className || hit.tagName) : null }; })()`);
  if (!pt) { t(label + ' clickable', false, 'selector not found: ' + selector); return false; }
  if (pt.hidden) { t(label + ' clickable', false, 'element hidden/zero-size: ' + selector); return false; }
  t(label + ' not covered by overlay', pt.hitOk, pt.hitOk ? '' : 'hit=' + pt.hit);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(600);
  return true;
}
const isNum = v => v !== null && /^\d+$/.test(v);
const isDash = v => v === null || v === '' || /^[—–-]+$/.test(v);

async function homeChecks(phase) {
  // poll until Home hydrates or settle budget expires (dashes = boot never ran)
  const deadline = Date.now() + settleMs; let s = await snapshot();
  while (Date.now() < deadline && (isDash(s.homePending) || isDash(s.homeBoard))) { await sleep(400); s = await snapshot(); }
  t(phase + ' load readyState complete', s.readyState === 'complete', s.readyState);
  t(phase + ' Home tab visible', s.tabSurfaceVis === true);
  t(phase + ' home-pending-count numeric (not dash)', isNum(s.homePending), JSON.stringify(s.homePending));
  t(phase + ' home-board-counts populated (not dash)',
    !!s.homeBoard && /^\d+ queued · \d+ working · \d+ blocked · \d+ done$/.test(s.homeBoard), JSON.stringify(s.homeBoard));
  t(phase + ' decisions-badge numeric (not dash)', isNum(s.decisionsBadge), JSON.stringify(s.decisionsBadge));
  for (const k of ['queued', 'working', 'blocked', 'done'])
    t(phase + ' surface-count-' + k + ' numeric', isNum(s.surface[k]), JSON.stringify(s.surface[k]));
  // home-last-update may legitimately stay '—' with zero activity (app-07 only
  // sets it when activity exists) — record, never fail on it alone.
  console.log('INFO ' + phase + ' home-last-update=' + JSON.stringify(s.homeLastUpdate) +
    ' switchTab=' + s.switchTabType + ' openNewTaskModal=' + s.openNewTaskType +
    ' pendingTab=' + JSON.stringify(s.pendingTab) + ' singleTabBanner=' + s.singleTabBanner);
  return s;
}
async function navModalChecks(phase) {
  if (await realClick('#nav-project', phase + ' nav Project')) {
    const s = await snapshot();
    t(phase + ' nav click shows Project, hides Home', s.tabProjectVis === true && s.tabSurfaceVis === false,
      `project=${s.tabProjectVis} surface=${s.tabSurfaceVis} pendingTab=${JSON.stringify(s.pendingTab)}`);
  }
  if (await realClick('#nav-surface', phase + ' nav Home')) {
    const s = await snapshot();
    t(phase + ' nav click returns Home', s.tabSurfaceVis === true && s.tabProjectVis === false);
  }
  if (await realClick('.sx-newtask', phase + ' New Task button')) {
    const s = await snapshot();
    t(phase + ' modal-new-task opens', s.modalNewTaskVis === true);
    await realClick('#modal-new-task button[onclick="closeNewTaskModal()"]', phase + ' modal Cancel');
    const s2 = await snapshot();
    t(phase + ' modal-new-task closes', s2.modalNewTaskVis === false);
  }
}

try {
  console.log('INFO root=' + root + ' url=' + base + ' chrome=' + CHROME);
  await cdp('Page.navigate', { url: base });
  await homeChecks('first-load');
  await navModalChecks('first-load');
  // board counts on Dispatch board (Settings -> Dispatch Board button)
  if (await realClick('#nav-settings', 'nav Settings')) {
    const s = await snapshot();
    t('nav click shows Settings', s.tabSettingsVis === true);
    if (await realClick('button[onclick="switchTab(\'dispatch\')"]', 'Dispatch Board button')) {
      const s2 = await snapshot();
      t('dispatch tab visible', s2.tabDispatchVis === true);
      for (const k of ['queued', 'working', 'blocked', 'done'])
        t('board count-' + k + ' numeric', isNum(s2.board[k]), JSON.stringify(s2.board[k]));
    }
    await realClick('#nav-surface', 'nav Home (pre-reload)');
  }
  // refresh regression: same tab/profile, persisted localStorage + lease
  await cdp('Page.reload', { ignoreCache: false });
  await sleep(800);
  await homeChecks('after-refresh');
  await navModalChecks('after-refresh');

  t('zero uncaught exceptions', exceptions.length === 0, exceptions.join(' | '));
  t('zero console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
  t('zero local network failures', localNetFails.length === 0, localNetFails.join(' | '));
  console.log('INFO blocked-external (' + blockedExternal.length + '): ' + [...new Set(blockedExternal)].join(' , '));
} catch (e) {
  t('bench completed without harness error', false, String(e && e.message || e));
} finally {
  console.log(`RESULT ${pass} pass / ${fail} fail`);
  try { ws.close(); } catch {}
  chrome.kill('SIGKILL'); server.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
process.exit(fail ? 1 : 0);
