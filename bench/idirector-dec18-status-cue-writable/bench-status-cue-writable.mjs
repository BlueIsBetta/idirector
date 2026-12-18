#!/usr/bin/env node
/* Bench (score 0, diagnostics only): STATUS-TRUTH cold Visitor.
   Usage: node bench-status-truth.mjs <root-with-index.html-and-js/>
   Fails on production f5ef299f, passes on patched copy. Able to fail:
   every check asserts rendered text after running the real app-10 +
   app-49 scripts in a stub DOM built from the actual index.html. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.argv[2];
if (!root) { console.error('usage: bench-status-truth.mjs <root>'); process.exit(2); }
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app05 = fs.readFileSync(path.join(root, 'js/app-05.js'), 'utf8');
const app10 = fs.readFileSync(path.join(root, 'js/app-10.js'), 'utf8');
const app49 = fs.readFileSync(path.join(root, 'js/app-49.js'), 'utf8');

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}

/* ---------- static surface: no fabricated claims baked into HTML ---------- */
check('static: no fabricated health numbers', !/142,?850|284ms|99\.4%/.test(html));
check('static: no Operator Active claim', !html.includes('Operator · Active'));
check('static: no LISTENING claim', !/>LISTENING</.test(html) && !html.includes('data-state="listening"'));
check('static: no 3 ONLINE claim', !html.includes('3 ONLINE'));
check('static: no crew Ready/Listening claim', !/<div class="sx-crew-state[^"]*">\s*(Ready|Listening)\s*<\/div>/.test(html));
check('static: boot reads Checking (license + brain)', html.includes('Checking license') && html.includes('Brain — Checking'));
check('static: no fake terminal/server ready claim', !html.includes('Server running on port 3000') && !html.includes('Ready for input'));
check('app-05: idle default is not listening', !app05.includes("setOperatorState('listening')"));
check('app-10: no wall-clock timer', !/getHours\(\)/.test(app10));
check('static: cue pct starts unknown, not 0%', html.includes('id="sx-cue-pct">—<') && !html.includes('id="sx-cue-pct">0%<'));
check('static: tab-state banner exists, starts Checking', html.includes('id="sx-tab-state"') && /id="sx-tab-state"[^>]*>Tab state · Checking/.test(html));

/* ---------- stub DOM built from the actual index.html ---------- */
function buildDom() {
  const els = [];
  const re = /<([a-zA-Z0-9]+)([^>]*\b(?:id|class)="[^"]*"[^>]*)>([^<]*)/g;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[2];
    const id = (attrs.match(/\bid="([^"]*)"/) || [])[1] || '';
    const cls = (attrs.match(/\bclass="([^"]*)"/) || [])[1] || '';
    if (!id && !/(sx-pill-live|sx-online|sx-crew-state)/.test(cls)) continue;
    const el = {
      id, className: cls, _text: (m[3] || '').trim(),
      style: {}, dataset: {}, _attrs: {},
      setAttribute(k, v) { this._attrs[k] = v; if (k === 'data-state') this.dataset.state = v; },
      getAttribute(k) { return this._attrs[k] ?? null; },
      remove() { this._removed = true; },
      classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
      querySelectorAll: () => [],
    };
    Object.defineProperty(el, 'textContent', { get() { return this._text; }, set(v) { this._text = String(v); } });
    Object.defineProperty(el, 'innerHTML', { get() { return this._text; }, set(v) { this._text = String(v).replace(/<[^>]*>/g, ''); } });
    const ds = attrs.match(/\bdata-state="([^"]*)"/);
    if (ds) el.setAttribute('data-state', ds[1]);
    els.push(el);
  }
  const byId = id => els.find(e => e.id === id) || null;
  const byClass = c => els.filter(e => e.className.split(/\s+/).includes(c));
  return {
    els, byId, byClass,
    document: {
      readyState: 'complete', hidden: false,
      getElementById: byId,
      querySelectorAll: sel => sel.startsWith('.') ? byClass(sel.slice(1)) : [],
      querySelector: sel => sel.startsWith('.') ? (byClass(sel.slice(1))[0] || null) : null,
      addEventListener() {},
    },
  };
}

function scenario(name, opts) {
  const dom = buildDom();
  const store = new Map(Object.entries(opts.storage || {}));
  const intervals = [];
  const sandbox = {
    console, Date, JSON, Math,
    document: dom.document,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval() {},
    Blob: class {}, URL: { createObjectURL: () => 'blob:stub' },
    Worker: class { constructor() {} },
    iDirectorLicense: { isActive: () => !!opts.licensed },
    anyBrainKeySaved: () => !!opts.key,
    hasAnyBrainKey: () => !!opts.key,
    appState: { tasks: opts.tasks || [], reviews: [] },
    __vaultKeysLoaded: !!opts.vault,
    __singleTabLock: opts.lock,
    AgentFS: opts.fileHealth === undefined ? undefined : { localHealth: () => opts.fileHealth },
    addEventListener() {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const before = JSON.stringify([...store.entries()].sort());
  vm.runInContext(app10, sandbox, { filename: 'app-10.js' });
  vm.runInContext(app49, sandbox, { filename: 'app-49.js' });
  for (let i = 0; i < 3; i++) intervals.forEach(t => t.fn());
  const after = JSON.stringify([...store.entries()].sort());
  const text = el => (el ? String(el.innerHTML || el.textContent || '').replace(/<[^>]*>/g, '').trim() : '(missing)');
  const out = {
    pill: text(dom.byId('sx-mode-pill')),
    operator: text(dom.byId('sx-operator-pill') || dom.byClass('sx-pill-live')[0]),
    voice: text(dom.byId('sx-voice-label')),
    cue: text(dom.byId('sx-cue-label')),
    cuePct: text(dom.byId('sx-cue-pct')),
    cueProgress: (dom.byId('sx-cue-progress') || {}).style?.width || '',
    tabState: text(dom.byId('sx-tab-state')),
    clock: text(dom.byId('sx-cue-clock')),
    online: text(dom.byId('sx-crew-online') || dom.byClass('sx-online')[0]),
    crew: ['maya', 'finn', 'devon'].map(n => text(dom.byId('sx-crew-state-' + n))).join('|'),
    crewFallback: dom.byClass('sx-crew-state').map(text).join('|'),
    health: ['health-total-tokens', 'health-avg-latency', 'health-success-rate'].map(id => text(dom.byId(id))).join('|'),
    healthNote: text(dom.byId('health-note')),
    storageUnchanged: before === after,
  };
  if (out.crew.includes('(missing)')) out.crew = out.crewFallback;
  console.log('--- ' + name + ' ' + JSON.stringify(out));
  return out;
}

const brainRec = (state, agoMs = 60000) => JSON.stringify({ state, engine: 'nvidia', at: Date.now() - agoMs });

/* Cold Visitor: vault loaded, no license, no key, no work, helper absent. */
let s = scenario('cold-visitor', { vault: true, lock:{owner:'self',isPrimary:()=>true,isLocked:()=>false,lease:()=>({owner:'self',ts:Date.now()})}, fileHealth:{ok:true} });
check('cold: Visitor Demo pill', s.pill === 'Visitor Demo', s.pill);
check('cold: Operator not Active', !/Active/.test(s.operator) && /Offline/.test(s.operator), s.operator);
check('cold: voice not LISTENING', !/LISTENING/.test(s.voice) && /OFFLINE/.test(s.voice), s.voice);
check('cold: 0 ONLINE', s.online === '0 ONLINE', s.online);
check('cold: crew not Ready/Listening', !/Ready|Listening/.test(s.crew) && /Offline/.test(s.crew), s.crew);
check('cold: no timer running', s.clock === '—', s.clock);
check('cold: health shows no invented numbers', s.health === '—|—|—', s.health);
check('cold: health note says no usage recorded', /No usage recorded/.test(s.healthNote), s.healthNote);
check('cold: cue OFFLINE, never STANDBY', s.cue === 'CUE 01 · OFFLINE', s.cue);
check('cold: cue pct unknown —, never 0%', s.cuePct === '—', s.cuePct);
check('cold: banner writable + files saving from actual signals', /^Writable — this is the active tab/.test(s.tabState) && /saves in this browser/.test(s.tabState), s.tabState);
check('cold: storage untouched', s.storageUnchanged);

/* Boot: vault not loaded yet -> Checking, never Offline/Active/Online. */
s = scenario('boot-checking', { vault: false });
check('boot: Operator Checking', /Checking/.test(s.operator), s.operator);
check('boot: voice CHECKING', /CHECKING/.test(s.voice), s.voice);
check('boot: online not claimed', !/^\d+ ONLINE$/.test(s.online) || s.online === '0 ONLINE', s.online);
check('boot: crew Checking', /Checking/.test(s.crew), s.crew);
check('boot: no timer', s.clock === '—', s.clock);
check('boot: cue CHECKING + pct —', s.cue === 'CUE 01 · CHECKING' && s.cuePct === '—', s.cue+' '+s.cuePct);
check('boot: unknown lock never claims writable', /Checking whether this tab can save/.test(s.tabState) && !/Writable/.test(s.tabState), s.tabState);

/* Licensed + observed Brain Active preserved. */
s = scenario('licensed-active', { vault: true, licensed: true, key: true, lock:{owner:'self',isPrimary:()=>true,isLocked:()=>false,lease:()=>({owner:'self',ts:Date.now()})}, fileHealth:null, storage: { 'idirector-brain-status-v1': brainRec('active') } });
check('licensed: pill preserved', /Licensed/.test(s.pill), s.pill);
check('licensed: Operator Active preserved', /Operator · Active/.test(s.operator), s.operator);
check('licensed: voice READY (brain answered)', s.voice === 'READY', s.voice);
check('licensed: 3 ONLINE', s.online === '3 ONLINE', s.online);
check('licensed: crew Ready', (s.crew.match(/Ready/g) || []).length === 3, s.crew);
check('licensed: health still no invented numbers', s.health === '—|—|—', s.health);
check('licensed: health note names last answer, no totals', /last answered/.test(s.healthNote) && /not recorded/.test(s.healthNote), s.healthNote);
check('licensed: cue READY + pct — (no invented progress)', s.cue === 'CUE 01 · READY' && s.cuePct === '—', s.cue+' '+s.cuePct);
check('licensed: banner active tab, file saving checking, no Writable claim', /active tab — checking whether files save/.test(s.tabState) && !/Writable/.test(s.tabState), s.tabState);
check('licensed: storage untouched (keys/license preserved)', s.storageUnchanged);

/* Key saved but never verified: no Active/Ready/Online. */
s = scenario('key-unverified', { vault: true, licensed: true, key: true, lock:{owner:'self',isPrimary:()=>false,isLocked:()=>true,lease:()=>({owner:'other',ts:Date.now()})}, fileHealth:{ok:true} });
check('unverified: Operator not Active', !/· Active/.test(s.operator) && /not verified/i.test(s.operator), s.operator);
check('unverified: voice not READY/LISTENING', !/READY|LISTENING/.test(s.voice), s.voice);
check('unverified: 0 ONLINE', s.online === '0 ONLINE', s.online);
check('unverified: crew not Ready', !/Ready/.test(s.crew), s.crew);
check('unverified: cue NOT VERIFIED, never STANDBY', s.cue === 'CUE 01 · NOT VERIFIED' && s.cuePct === '—', s.cue+' '+s.cuePct);
check('unverified: banner READ-ONLY from fresh other lease', /READ-ONLY tab/.test(s.tabState), s.tabState);

/* Real work: Finn working with a lease started 65s ago -> elapsed timer. */
s = scenario('working', {
  vault: true, licensed: true, key: true,
  storage: { 'idirector-brain-status-v1': brainRec('active') },
  tasks: [{ assignee: 'Finn', status: 'working', lease: { startedAt: Date.now() - 65000 } }], lock:{owner:'self',isPrimary:()=>true,isLocked:()=>false,lease:()=>({owner:'self',ts:Date.now()})}, fileHealth:{ok:false},
});
check('working: Operator Working', /Working/.test(s.operator), s.operator);
check('working: voice WORKING', s.voice === 'WORKING', s.voice);
check('working: Finn Working, others Ready', /Working/.test(s.crew) && (s.crew.match(/Ready/g) || []).length === 2, s.crew);
check('working: timer is elapsed work time ~00:01:05', /^00:01:0[456]$/.test(s.clock), s.clock);
check('working: cue WORKING + pct — (no invented progress)', s.cue === 'CUE 01 · WORKING' && s.cuePct === '—', s.cue+' '+s.cuePct);
check('working: banner file saving blocked, no Writable claim', /Files are not saving in this browser/.test(s.tabState) && !/Writable/.test(s.tabState), s.tabState);

console.log(`\nBENCH ${pass} pass / ${fail} fail (bench, score 0)`);
process.exit(fail ? 1 : 0);
