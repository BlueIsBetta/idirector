/* iDIRECTOR OSS enhance — proven adopt list baked Dec 14 2026.
   Zod contracts, XState dispatch guard, Orama search, Dexie archive,
   Anime.js capped motion, Lucide icons, CodeMirror editor, Sucrase
   transform, QuickJS sandbox, xterm console. Lazy-loaded; Pixar navy exact. */
(function () {
  'use strict';
  var NAVY = '#0B1D3A', BLUE = '#2E9BFF';
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  var coreReady = null;
  function core() {
    if (!coreReady) coreReady = loadScript('lib/oss/oss-core.js?v=20261214-oss1').then(initCore);
    return coreReady;
  }
  function initCore() {
    var O = window.__oss; if (!O) return;
    /* Zod: seat-to-seat contract on bundle deliveries */
    var z = O.z;
    var Delivery = z.object({
      files: z.array(z.object({ path: z.string().min(1), content: z.string() })).min(1)
    }).passthrough();
    window.__zodValidateDelivery = function (d) {
      var r = Delivery.safeParse(d);
      return r.success ? { ok: true, errors: [] }
        : { ok: false, errors: r.error.issues.map(function (i) { return i.path.join('.') + ': ' + i.message; }) };
    };
    if (typeof window.validateBundleDelivery === 'function' && !window.__zodWrapped) {
      window.__zodWrapped = true;
      var orig = window.validateBundleDelivery;
      window.validateBundleDelivery = function () {
        var out = orig.apply(this, arguments);
        try {
          var d = arguments[0];
          if (d && Array.isArray(d.files)) {
            var v = window.__zodValidateDelivery(d);
            if (!v.ok && out && Array.isArray(out.errors)) out.errors.push.apply(out.errors, v.errors);
          }
        } catch (e) { /* guard never breaks machinery */ }
        return out;
      };
    }
    /* XState: dispatch machine — no ZIP before checkers, no done before chair */
    var machine = O.createMachine({
      id: 'dispatch', initial: 'queued',
      states: {
        queued: { on: { START: 'working' } },
        working: { on: { CHECK: 'checking', BLOCK: 'blocked' } },
        checking: { on: { PASS: 'awaitingApproval', FAIL: 'working', BLOCK: 'blocked' } },
        awaitingApproval: { on: { APPROVE: 'approved', REJECT: 'working' } },
        approved: { on: { DOWNLOAD: 'done' } },
        blocked: { on: { RETRY: 'working' } },
        done: { type: 'final' }
      }
    });
    window.__dispatchMachine = {
      can: function (state, event) {
        var actor = O.createActor(machine).start();
        var path = { queued: [], working: ['START'], checking: ['START', 'CHECK'],
          awaitingApproval: ['START', 'CHECK', 'PASS'], approved: ['START', 'CHECK', 'PASS', 'APPROVE'],
          blocked: ['START', 'BLOCK'], done: ['START', 'CHECK', 'PASS', 'APPROVE', 'DOWNLOAD'] }[state] || [];
        path.forEach(function (e) { actor.send({ type: e }); });
        var before = actor.getSnapshot().value;
        actor.send({ type: event });
        var after = actor.getSnapshot().value;
        actor.stop();
        return before !== after || (state === 'done' && event === 'DOWNLOAD');
      }
    };
    /* Dexie: archive deliveries/history beyond localStorage */
    try {
      var db = new O.Dexie('idirector-archive');
      db.version(1).stores({ deliveries: '++id, at, title' });
      window.__archiveDelivery = function (title, payload) {
        return db.deliveries.add({ at: Date.now(), title: String(title || 'delivery'), payload: payload });
      };
      window.__archiveCount = function () { return db.deliveries.count(); };
    } catch (e) { /* IndexedDB unavailable: machinery unaffected */ }
    /* Orama: private in-browser search over local history */
    window.__historySearch = async function (query) {
      var docs = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          docs.push({ id: String(i), title: k, body: String(localStorage.getItem(k) || '').slice(0, 2000) });
        }
      } catch (e) {}
      var db2 = await O.orama.create({ schema: { title: 'string', body: 'string' } });
      if (docs.length) await O.orama.insertMultiple(db2, docs);
      var r = await O.orama.search(db2, { term: query, limit: 10 });
      return r.hits.map(function (h) { return { title: h.document.title, score: h.score }; });
    };
    /* Anime.js capped: transform/opacity stagger on crew cards, reduced-motion safe */
    try {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        var cards = document.querySelectorAll('.crew-card, .person-card, [class*="crew"]');
        if (cards.length && cards.length < 40) {
          O.animate(cards, { opacity: [0.85, 1], translateY: [6, 0], duration: 600,
            delay: O.stagger(60), ease: 'outCubic' });
        }
      }
    } catch (e) {}
    window.__ossReady = true;
    document.dispatchEvent(new Event('oss-ready'));
  }
  /* Studio Tools panel — same Pixar navy UI */
  function panel() {
    try{if(new URLSearchParams(location.search).get('dev')==='1')localStorage.setItem('idirector-dev-tools-v1','1');if(localStorage.getItem('idirector-dev-tools-v1')!=='1')return;}catch(e){return;}
    if (document.getElementById('oss-tools-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'oss-tools-btn'; btn.textContent = 'Studio Tools';
    btn.setAttribute('aria-label', 'Open Studio Tools');
    btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9999;background:' + NAVY +
      ';color:#fff;border:2px solid ' + BLUE + ';border-radius:999px;padding:10px 18px;' +
      'font-family:Montserrat,Inter,sans-serif;font-weight:800;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45)';
    btn.onclick = openPanel;
    document.body.appendChild(btn);
  }
  function openPanel() {
    core();
    var old = document.getElementById('oss-panel'); if (old) { old.remove(); return; }
    var p = document.createElement('div');
    p.id = 'oss-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Studio Tools');
    p.style.cssText = 'position:fixed;right:16px;bottom:70px;z-index:9999;width:min(560px,94vw);max-height:80vh;overflow:auto;' +
      'background:' + NAVY + ';color:#fff;border:2px solid ' + BLUE + ';border-radius:20px;padding:18px;' +
      'font-family:Inter,sans-serif;box-shadow:0 16px 48px rgba(0,0,0,.55)';
    p.innerHTML = '<h2 style="font-family:Montserrat,sans-serif;font-weight:800;margin:0 0 4px">Studio Tools</h2>' +
      '<p style="color:#BFE0FF;margin:0 0 12px">Editor, sandbox, console and history search — same studio, sharper tools.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' +
      ['Editor', 'Sandbox', 'Console', 'Search history'].map(function (t) {
        return '<button data-oss-tab="' + t + '" style="background:#12315E;color:#fff;border:1px solid ' + BLUE +
          ';border-radius:999px;padding:8px 14px;font-weight:700;cursor:pointer">' + t + '</button>';
      }).join('') + '</div><div id="oss-tab-body"></div>';
    document.body.appendChild(p);
    p.querySelectorAll('[data-oss-tab]').forEach(function (b) {
      b.onclick = function () { tab(b.getAttribute('data-oss-tab')); };
    });
    tab('Editor');
  }
  function body() { return document.getElementById('oss-tab-body'); }
  async function tab(name) {
    var el = body(); if (!el) return;
    if (name === 'Editor') {
      el.innerHTML = '<div id="oss-editor" style="border-radius:12px;overflow:hidden"></div>';
      await loadScript('lib/oss/oss-editor.js?v=20261214-oss1');
      var E = window.__ossEditor;
      var theme = E.EditorView.theme({
        '&': { backgroundColor: NAVY, color: '#fff', fontFamily: 'Inter,monospace' },
        '.cm-content': { caretColor: BLUE }, '.cm-gutters': { backgroundColor: NAVY, color: '#BFE0FF', border: 'none' },
        '.cm-activeLine': { backgroundColor: '#12315E' },
        '.cm-line span': { color: '#BFE0FF !important' }
      }, { dark: true });
      new E.EditorView({ doc: '// iDIRECTOR Studio Tools\n// Edit code here in the same navy studio.\n',
        extensions: [E.basicSetup, E.javascript(), theme], parent: document.getElementById('oss-editor') });
    } else if (name === 'Sandbox') {
      el.innerHTML = '<textarea id="oss-sbx-in" rows="5" style="width:100%;background:#12315E;color:#fff;border:1px solid ' + BLUE +
        ';border-radius:12px;padding:10px" aria-label="Sandbox code">const x: number = 21; x * 2</textarea>' +
        '<button id="oss-sbx-run" style="margin-top:8px;background:' + BLUE + ';color:' + NAVY +
        ';border:none;border-radius:999px;padding:8px 16px;font-weight:800;cursor:pointer">Run safely</button>' +
        '<pre id="oss-sbx-out" style="white-space:pre-wrap;color:#BFE0FF"></pre>';
      document.getElementById('oss-sbx-run').onclick = async function () {
        var out = document.getElementById('oss-sbx-out');
        try {
          await core();
          var code = window.__oss.sucraseTransform(document.getElementById('oss-sbx-in').value,
            { transforms: ['typescript'] }).code;
          await loadScript('lib/oss/oss-sandbox.js?v=20261214-oss1');
          var Q = await window.__ossSandbox.loadQuickJS();
          var vm = Q.newContext();
          vm.runtime.setMemoryLimit(32 * 1024 * 1024);
          vm.runtime.setInterruptHandler(window.__ossSandbox.shouldInterruptAfterDeadline(Date.now() + 2000));
          var r = vm.evalCode(code);
          out.textContent = r.error ? 'Error: ' + vm.dump(r.error) : 'Result: ' + vm.dump(r.value);
          vm.dispose();
        } catch (e) { out.textContent = 'Sandbox unavailable: ' + e.message; }
      };
    } else if (name === 'Console') {
      el.innerHTML = '<div id="oss-term" style="border-radius:12px;overflow:hidden"></div>';
      await loadScript('lib/oss/oss-editor.js?v=20261214-oss1');
      var term = new window.__ossEditor.Terminal({ theme: { background: NAVY, foreground: '#ffffff', cursor: BLUE },
        fontFamily: 'Inter,monospace', rows: 10 });
      term.open(document.getElementById('oss-term'));
      term.writeln('iDIRECTOR Studio console');
      term.writeln('DIRECT THE TEAM. BUILD THE THING.');
    } else {
      el.innerHTML = '<input id="oss-q" aria-label="Search history" placeholder="Search your studio history" ' +
        'style="width:70%;background:#12315E;color:#fff;border:1px solid ' + BLUE + ';border-radius:999px;padding:9px 14px">' +
        '<button id="oss-go" style="margin-left:8px;background:' + BLUE + ';color:' + NAVY +
        ';border:none;border-radius:999px;padding:9px 16px;font-weight:800;cursor:pointer">Search</button>' +
        '<div id="oss-results" style="margin-top:10px;color:#BFE0FF"></div>';
      document.getElementById('oss-go').onclick = async function () {
        await core();
        var hits = await window.__historySearch(document.getElementById('oss-q').value);
        document.getElementById('oss-results').textContent =
          hits.length ? hits.map(function (h) { return h.title; }).join('\n') : 'No matches in local history.';
      };
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', panel);
  else panel();
  /* Guards load on idle so first paint/machinery never wait on them */
  if ('requestIdleCallback' in window) requestIdleCallback(function () { core(); }, { timeout: 4000 });
  else setTimeout(core, 2500);
})();
