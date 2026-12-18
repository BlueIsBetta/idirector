#!/usr/bin/env node
/* Fail-capable bench for js/app-11.js AgentFS split-brain / secret wipe.
   Usage: node bench_agentfs_js.js <repo_path>
   Fake IndexedDB + localStorage shared across simulated reloads (fresh vm). */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = process.argv[2];
const src = fs.readFileSync(path.join(repo, 'js/app-11.js'), 'utf8');
const results = [];
function record(name, ok, err) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' agentfs-js ' + name + (ok ? '' : ' -- ' + err));
}
async function check(name, fn) {
  try { await fn(); record(name, true); }
  catch (e) { record(name, false, (e && e.message) || String(e)); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert failed'); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeWorld() {
  const stores = new Map(); // storeName -> Map(key -> record)
  const ls = new Map();
  const state = { failFilePuts: false, failSecretPuts: false, upgraded: false };
  const localStorage = {
    getItem: (k) => (ls.has(k) ? ls.get(k) : null),
    setItem: (k, v) => ls.set(k, String(v)),
    removeItem: (k) => ls.delete(k),
  };
  function storeApi(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    const keyOf = (rec) => (rec.key !== undefined ? rec.key : rec.id);
    return {
      put(rec) {
        if (name === 'files' && state.failFilePuts) throw new Error('idb files put failed (injected)');
        if (name === 'secrets' && state.failSecretPuts) throw new Error('idb secrets put failed (injected)');
        map.set(keyOf(rec), name === 'keys' ? rec : JSON.parse(JSON.stringify(rec)));
        return {};
      },
      delete(k) { map.delete(k); return {}; },
      get(k) {
        const req = { result: map.has(k) ? (name === 'keys' ? map.get(k) : JSON.parse(JSON.stringify(map.get(k)))) : undefined };
        queueMicrotask(() => req.onsuccess && req.onsuccess());
        return req;
      },
      getAll() {
        const req = { result: Array.from(map.values()).map((r) => JSON.parse(JSON.stringify(r))) };
        queueMicrotask(() => req.onsuccess && req.onsuccess());
        return req;
      },
    };
  }
  const db = {
    objectStoreNames: { contains: (n) => stores.has(n) },
    createObjectStore(n) { if (!stores.has(n)) stores.set(n, new Map()); },
    transaction(name) {
      const tx = { objectStore: (n) => storeApi(n), oncomplete: null, onerror: null, onabort: null, error: null };
      queueMicrotask(() => tx.oncomplete && tx.oncomplete());
      return tx;
    },
  };
  const indexedDB = {
    open() {
      const req = { result: db, error: null };
      queueMicrotask(() => {
        if (!state.upgraded) { state.upgraded = true; req.onupgradeneeded && req.onupgradeneeded(); }
        req.onsuccess && req.onsuccess();
      });
      return req;
    },
  };
  return { stores, ls, state, localStorage, indexedDB };
}

async function boot(world, opts) {
  const sandbox = {
    console, setTimeout, clearTimeout, queueMicrotask,
    crypto: globalThis.crypto, btoa, atob, TextEncoder, TextDecoder,
    localStorage: world.localStorage,
    navigator: { storage: { persist() {} } },
    document: {
      readyState: 'complete',
      getElementById: () => null,
      addEventListener() {},
      createElement: () => ({ click() {}, remove() {} }),
      body: { appendChild() {} },
    },
  };
  sandbox.window = sandbox;
  sandbox.addEventListener = () => {};
  if (!opts || opts.indexedDB !== false) sandbox.indexedDB = world.indexedDB;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'app-11.js' });
  await sandbox.window.AgentFS.ready;
  return sandbox.window.AgentFS;
}
function lsFallback(world) {
  return JSON.parse(world.ls.get('idirector-agentfs-fallback-v1') || '{"files":{},"secrets":{}}');
}

(async () => {
  // 1. Split-brain: IDB write fails -> LS fallback -> reload IDB healthy -> visible + reconciled
  await check('fallback-written file visible after reload and reconciled into main store', async () => {
    const w = makeWorld();
    let afs = await boot(w);
    await afs.write('Finn', 'notes.md', 'version one');
    await sleep(5);
    w.state.failFilePuts = true;
    await afs.write('Finn', 'notes.md', 'version two (fallback)');
    assert(afs.backend() === 'localstorage', 'expected fallback backend, got ' + afs.backend());
    w.state.failFilePuts = false;
    afs = await boot(w); // reload
    assert(afs.backend() === 'indexeddb', 'expected indexeddb after reload');
    assert(afs.read('Finn', 'notes.md') === 'version two (fallback)',
      'fallback write invisible after reload: ' + JSON.stringify(afs.read('Finn', 'notes.md')));
    const rec = w.stores.get('files').get('finn/notes.md');
    assert(rec && rec.content === 'version two (fallback)', 'not reconciled into main store');
    assert(!('finn/notes.md' in lsFallback(w).files), 'stale fallback copy left behind');
  });

  // 2. Legacy bare-string fallback file (pre-patch format) loads and reconciles
  await check('legacy fallback-only file loads on main-store boot', async () => {
    const w = makeWorld();
    w.ls.set('idirector-agentfs-fallback-v1',
      JSON.stringify({ files: { 'finn/legacy.md': 'legacy content' }, secrets: {} }));
    const afs = await boot(w);
    assert(afs.read('Finn', 'legacy.md') === 'legacy content', 'legacy fallback file invisible');
    const rec = w.stores.get('files').get('finn/legacy.md');
    assert(rec && rec.content === 'legacy content', 'legacy file not reconciled into main store');
  });

  // 3. Stale fallback copy must not overwrite newer main-store copy
  await check('stale fallback copy does not overwrite newer main-store file', async () => {
    const w = makeWorld();
    let afs = await boot(w);
    await afs.write('Finn', 'notes.md', 'newer main-store content');
    const d = lsFallback(w);
    d.files['finn/notes.md'] = { key: 'finn/notes.md', content: 'stale fallback content',
      bytes: 22, updatedAt: '2020-01-01T00:00:00.000Z' };
    w.ls.set('idirector-agentfs-fallback-v1', JSON.stringify(d));
    afs = await boot(w);
    assert(afs.read('Finn', 'notes.md') === 'newer main-store content',
      'stale fallback overwrote newer file: ' + afs.read('Finn', 'notes.md'));
  });

  // 4. Secret write in fallback backend: honest refusal, existing record preserved
  await check('secret write refused in backup storage, existing record not wiped', async () => {
    const w = makeWorld();
    const before = { key: 'finn/connectors/brain.env', names: ['OLD_KEY'], iv: 'AAAA', ct: 'Q0lQSEVS',
      updatedAt: '2026-12-01T00:00:00.000Z' };
    w.ls.set('idirector-agentfs-fallback-v1',
      JSON.stringify({ files: {}, secrets: { 'finn/connectors/brain.env': before } }));
    const afs = await boot(w, { indexedDB: false });
    assert(afs.backend() === 'localstorage', 'expected fallback backend');
    let threw = false;
    try { await afs.setSecret('Finn', 'connectors/brain.env', 'NEW_KEY', 'value-123'); }
    catch (e) { threw = true; }
    assert(threw, 'setSecret succeeded in fallback backend (ephemeral key)');
    const after = lsFallback(w).secrets['finn/connectors/brain.env'];
    assert(JSON.stringify(after) === JSON.stringify(before),
      'existing secret record changed/wiped: ' + JSON.stringify(after));
  });

  // 5. Decrypt failure must not wipe other secrets
  await check('undecryptable saved secret: write refused, record preserved', async () => {
    const w = makeWorld();
    const afs = await boot(w);
    await afs.setSecret('Finn', 'connectors/brain.env', 'KEY_A', 'aaa-value');
    await afs.setSecret('Finn', 'connectors/brain.env', 'KEY_B', 'bbb-value');
    const map = w.stores.get('secrets');
    const rec = map.get('finn/connectors/brain.env');
    const corrupted = Object.assign({}, rec, { ct: Buffer.from('corrupted-ciphertext').toString('base64') });
    map.set('finn/connectors/brain.env', corrupted);
    let threw = false;
    try { await afs.setSecret('Finn', 'connectors/brain.env', 'KEY_C', 'ccc-value'); }
    catch (e) { threw = true; }
    assert(threw, 'setSecret silently replaced undecryptable record (wipe)');
    assert(JSON.stringify(map.get('finn/connectors/brain.env')) === JSON.stringify(corrupted),
      'record was overwritten after decrypt failure');
    let readErr = '';
    try { await afs.brainVaultRead('Finn', 'connectors/brain.env', 'KEY_A'); }
    catch (e) { readErr = e.message || ''; }
    assert(/could not be opened/i.test(readErr), 'brainVaultRead error not plain: ' + readErr);
  });

  // 6. Secret happy path in main store still works, names only
  await check('secret round-trip in main store, names-only listing', async () => {
    const w = makeWorld();
    const afs = await boot(w);
    await afs.setSecret('Finn', 'connectors/brain.env', 'BRAIN_API_KEY', 'roundtrip-value');
    assert(await afs.brainVaultRead('Finn', 'connectors/brain.env', 'BRAIN_API_KEY') === 'roundtrip-value',
      'round-trip mismatch');
    assert(JSON.stringify(afs.secretNames('Finn', 'connectors/brain.env')) === '["BRAIN_API_KEY"]',
      'names listing wrong');
    const listed = afs.list('Finn').filter((f) => f.secret);
    assert(!JSON.stringify(listed).includes('roundtrip-value'), 'secret value in listing');
  });

  // 7. Ciphertext never falls back to backup storage when main store write fails
  await check('secret ciphertext never written to backup storage on main-store failure', async () => {
    const w = makeWorld();
    const afs = await boot(w);
    w.state.failSecretPuts = true;
    let threw = false;
    try { await afs.setSecret('Finn', 'connectors/brain.env', 'BRAIN_API_KEY', 'value-xyz'); }
    catch (e) { threw = true; }
    assert(threw, 'setSecret claimed success while main store write failed');
    const d = lsFallback(w);
    const leaked = Object.values(d.secrets || {}).some((r) => r && r.ct);
    assert(!leaked, 'ciphertext record landed in backup storage (split-brain vault)');
  });

  // 8. Names-only placeholder in fallback merges into main store on boot
  await check('fallback secret-names placeholder merges on main-store boot', async () => {
    const w = makeWorld();
    w.ls.set('idirector-agentfs-fallback-v1', JSON.stringify({ files: {}, secrets: {
      'finn/connectors/brain.env': { key: 'finn/connectors/brain.env', names: ['NAME_ONLY'],
        iv: '', ct: '', updatedAt: '2999-01-01T00:00:00.000Z' } } }));
    const afs = await boot(w);
    assert(JSON.stringify(afs.secretNames('Finn', 'connectors/brain.env')) === '["NAME_ONLY"]',
      'placeholder names invisible: ' + JSON.stringify(afs.secretNames('Finn', 'connectors/brain.env')));
  });

  const p = results.filter((r) => r.ok).length;
  console.log('\nagentfs-js: ' + p + ' pass / ' + (results.length - p) + ' fail / ' + results.length + ' total');
  process.exit(p === results.length ? 0 : 1);
})().catch((e) => { console.error('bench harness error', e); process.exit(2); });
