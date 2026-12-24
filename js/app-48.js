/* nanoMuse Operator backend (Billy Fouts, Dec 11 2026).
   UI/prompts/logs label stays "Operator"; internal config
   backend_engine:"nanomuse_service". nanoMuse is a separate local
   GPL-3.0-or-later service — no upstream code in iDIRECTOR.
   Browser talks only to the paired iDIRECTOR daemon (same proxy
   pattern as Agent Files); daemon holds the nanoMuse token in the
   Operator vault and calls loopback nanoMuse. Sentinel approvals
   default DENY and surface to the Director (once-scope only).
   Narration is not proof: completed-unverified until Evidence
   Gate machine checks pass. Offline => queued + named, never a
   silent swap to another brain; Director explicitly chooses. */
(function () {
  'use strict';
  var CFG_KEY = 'idirector-operator-backend-v1';
  function cfg() {
    try { return Object.assign({ label: 'Operator', backend_engine: 'nanomuse_service',
      enabled: false, threadId: 'main' }, JSON.parse(localStorage.getItem(CFG_KEY) || '{}')); }
    catch (e) { return { label: 'Operator', backend_engine: 'nanomuse_service', enabled: false, threadId: 'main' }; }
  }
  function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} }
  function pageAllowsLocalBridge() {
    try {
      var h = String(location.hostname || '').toLowerCase();
      return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1' || h === '';
    } catch (e) { return false; }
  }
  function daemonBase() {
    if (!pageAllowsLocalBridge()) return '';
    try { return (localStorage.getItem('idirector-daemon-url') || 'http://127.0.0.1:7331').replace(/\/+$/, ''); }
    catch (e) { return 'http://127.0.0.1:7331'; }
  }
  function daemonToken() { try { return sessionStorage.getItem('idirector-daemon-token') || ''; } catch (e) { return ''; } }
  function notConnectedError() {
    var e = new Error('The optional Operator helper on this computer is not connected. That is fine — your team keeps working in this browser. Connect the helper only if you want it.');
    e.code = 'optional_helper_not_connected';
    return e;
  }
  async function api(method, path, body) {
    if (!pageAllowsLocalBridge() || !daemonBase()) throw notConnectedError();
    var headers = { 'Content-Type': 'application/json' };
    if (daemonToken()) headers.Authorization = 'Bearer ' + daemonToken();
    var r;
    try {
      r = await fetch(daemonBase() + path, { method: method, headers: headers,
        body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) { throw notConnectedError(); }
    var json = null; try { json = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403
      ? 'The helper on this computer refused that pairing code. Pair again, then try once more.'
      : 'The helper on this computer stopped that step. Nothing was lost.');
    if (!json || typeof json !== 'object') throw notConnectedError();
    return json;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var lastJob = null, pollTimer = null;
  function out(obj) {
    var el = document.getElementById('nano-op-out');
    if (el) el.textContent = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
  }
  async function health() {
    try {
      var r = await api('GET', '/v1/operator/health');
      out('Operator helper is connected on this computer.');
      return Object.assign({ connected: true }, r.operator || {});
    } catch (e) {
      var msg = (e && e.code === 'optional_helper_not_connected') ? e.message
        : 'The optional Operator helper on this computer could not be checked just now. Your team keeps working in this browser.';
      out(msg);
      return { connected: false, optional: true, message: msg };
    }
  }
  /* Write-only NVIDIA key handoff (Billy Fouts, Dec 11 2026):
     reads the saved NVIDIA key IN-PAGE ONLY (BrainVault memory /
     getNvidiaConfig), posts it only to the paired loopback daemon,
     which vaults it and configures nanoMuse's provider. The value
     is never displayed, logged, put in chat/prompts/exports, or
     returned from this function — status/names only. */
  /* Billy Fouts, Dec 11 2026: nanoMuse Operator model is
     Nemotron 3.5 Super VL by default. This is the nano config
     default only — the shared/team NVIDIA default stays
     Nemotron 3.5 Lightning unless the Director changes it. */
  var NANO_NVIDIA_DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
  function savedNvidia() {
    var key = '', model = '';
    try { if (window.BrainVault) key = BrainVault.key('NVIDIA_API_KEY') || ''; } catch (e) {}
    try {
      if (typeof getNvidiaConfig === 'function') {
        var nv = getNvidiaConfig();
        if (!key && nv) key = nv.key || '';
        if (nv) model = nv.model || '';
      }
    } catch (e) {}
    return { key: key, model: NANO_NVIDIA_DEFAULT_MODEL };
  }
  function daemonIsLoopback() {
    try {
      var u = new URL(daemonBase());
      return u.protocol === 'http:' &&
        (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]') &&
        !u.username && !u.password;
    } catch (e) { return false; }
  }
  async function sendNvidiaKey() {
    if (!daemonToken())
      throw new Error('Pair the daemon first (Agent Files) — NVIDIA key is only sent to your paired loopback daemon.');
    if (!daemonIsLoopback())
      throw new Error('Daemon URL is not loopback — refusing to send the NVIDIA key anywhere else.');
    var saved = savedNvidia();
    try {
      if (!/^nvapi-[A-Za-z0-9_-]{10,}$/.test(saved.key || ''))
        throw new Error('No saved NVIDIA key found in this browser — save/test it in Settings → Brain first. Nothing sent.');
      var r = await api('POST', '/v1/operator/nvidia-key',
        { apiKey: saved.key, model: saved.model });
      out(r.operator);
      return r.operator;
    } catch (e) {
      throw new Error(String(e.message || e).replace(/nvapi-[A-Za-z0-9_-]+/g, '[REDACTED-SECRET]'));
    } finally { saved.key = ''; saved = null; }
  }
  async function dispatch(text) {
    var r = await api('POST', '/v1/operator/dispatch', { text: text, threadId: cfg().threadId || 'main' });
    lastJob = r.job; out(r.job);
    if (r.job.status === 'queued')
      out('Operator backend offline/unconfigured — order QUEUED in daemon, not silently swapped to another brain. ' +
          'Start nanomuse serve + pair daemon, or explicitly disable Operator backend in Settings to use the in-app brain.\n' +
          JSON.stringify(r.job, null, 2));
    return r.job;
  }
  async function pollJob(id, timeoutMs) {
    var t0 = Date.now();
    while (Date.now() - t0 < (timeoutMs || 600000)) {
      var r = await api('GET', '/v1/operator/jobs/' + encodeURIComponent(id));
      lastJob = r.job; out(r.job);
      if (r.job.approvals && r.job.approvals.length) renderApprovals(r.job.approvals);
      if (r.job.status === 'completed-unverified' || r.job.status === 'verified' ||
          r.job.status === 'cancelled') return r.job;
      await new Promise(function (res) { setTimeout(res, 2000); });
    }
    throw new Error('Operator job still working after timeout — not complete, not clean: ' + id);
  }
  /* Operator planning through nanoMuse: returns reply text only.
     The plan still goes through iDIRECTOR parsing/gates; a reply
     claiming done is narration, never Works/evidence. */
  async function plan(prompt) {
    var job = await dispatch(prompt);
    if (job.status === 'queued')
      throw new Error('Operator backend offline — order queued in daemon, no silent brain swap. Start nanomuse serve or disable Operator backend explicitly.');
    var done = await pollJob(job.id);
    if (done.status === 'cancelled') throw new Error('Operator job cancelled by Director.');
    /* Operator receipt (Billy Fouts, Dec 11 2026): proof the order
       actually went through nanoMuse — job id + model, fallback:no.
       No key/token/prompt recorded. */
    var receipt = { provider: 'nanomuse', backend_engine: 'nanomuse_service',
      model: NANO_NVIDIA_DEFAULT_MODEL, jobId: done.id || job.id,
      status: done.status, fallback: false, atMs: Date.now(),
      at: new Date().toISOString() };
    try { window.__lastOperatorReceipt = receipt; } catch (e) {}
    try {
      var __ledger = JSON.parse(localStorage.getItem('idirector-operator-receipts-v1') || '[]');
      __ledger.push(receipt);
      localStorage.setItem('idirector-operator-receipts-v1', JSON.stringify(__ledger.slice(-50)));
    } catch (e) {}
    return done.resultText || '';
  }
  async function approvals() {
    var r = await api('GET', '/v1/operator/approvals');
    renderApprovals(r.approvals || []);
    return r;
  }
  function renderApprovals(list) {
    var host = document.getElementById('nano-op-approvals'); if (!host) return;
    if (!list.length) { host.innerHTML = '<p class="text-[11px] text-slate-400">No Sentinel approvals waiting. Default: deny.</p>'; return; }
    host.innerHTML = list.map(function (a) {
      return '<div style="border:1px solid #7c2d12;border-radius:10px;padding:10px;margin:8px 0;background:#1c0a00">' +
        '<p class="text-xs text-white font-semibold">Sentinel approval — Director decision (default deny)</p>' +
        '<p class="text-[11px] text-slate-300">' + esc(a.summary || a.purpose || a.id) + '</p>' +
        '<p class="text-[11px] text-slate-400">Target: ' + esc(a.target || '—') + ' · Risk: ' + esc(a.risk || '—') + '</p>' +
        '<button data-nano-approve="' + esc(a.id) + '" style="background:#166534;color:#fff;border:0;border-radius:8px;padding:6px 10px;font-size:11px;cursor:pointer;margin-right:6px">Approve once</button>' +
        '<button data-nano-deny="' + esc(a.id) + '" style="background:#b91c1c;color:#fff;border:0;border-radius:8px;padding:6px 10px;font-size:11px;cursor:pointer">Deny</button></div>';
    }).join('');
    host.querySelectorAll('[data-nano-approve]').forEach(function (b) {
      b.onclick = async function () { out(await api('POST', '/v1/operator/approvals/' + encodeURIComponent(b.getAttribute('data-nano-approve')), { approved: true, by: 'Director' })); approvals(); };
    });
    host.querySelectorAll('[data-nano-deny]').forEach(function (b) {
      b.onclick = async function () { out(await api('POST', '/v1/operator/approvals/' + encodeURIComponent(b.getAttribute('data-nano-deny')), { approved: false, by: 'Director' })); approvals(); };
    });
  }
  function mount() {
    try{if(new URLSearchParams(location.search).get('dev')==='1')localStorage.setItem('idirector-dev-tools-v1','1');if(localStorage.getItem('idirector-dev-tools-v1')!=='1')return;}catch(e){return;}
    var settings = document.getElementById('tab-settings');
    if (!settings || document.getElementById('tab-nano-op-panel')) return;
    var c = cfg();
    var sec = document.createElement('section');
    sec.id = 'tab-nano-op-panel'; sec.className = 'tab-content h-full w-full p-6 hidden overflow-auto';
    sec.innerHTML = '<div class="max-w-[860px] mx-auto">' +
      '<h2 class="text-lg font-bold text-white mb-1">Operator helper (optional)</h2>' +
      '<p class="text-xs text-slate-400 mb-3">Optional: a helper program on this computer can run the Operator seat. ' +
      'Without it, the Operator keeps working in this browser and nothing is broken. If you run the helper, connect it in Agent Files, ' +
      'paste its pairing code below (write-only, never shown again), tap Health check, then turn it on. ' +
      'Approvals wait for the Director and are never automatic. The Operator saying something is done is never proof — ' +
      'the team\'s checks decide Works. Director approval required.</p>' +
      '<label class="text-xs text-slate-300"><input type="checkbox" id="nano-op-enabled" ' + (c.enabled ? 'checked' : '') + '> Use the helper on this computer for the Operator seat</label>' +
      '<div class="flex flex-wrap gap-2 mt-3">' +
      '<input id="nano-op-url" type="hidden" value="http://127.0.0.1:8787">' +
      '<input id="nano-op-token" type="password" placeholder="pairing code (write-only)" autocomplete="off" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-200 w-[240px]" aria-label="Pairing code">' +
      '<button id="nano-op-save" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold">Save</button>' +
      '<button id="nano-op-health" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold">Health check</button>' +
      '<button id="nano-op-approvals-btn" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold">Sentinel approvals</button>' +
      '<button id="nano-op-cancel" class="px-3 py-1.5 bg-red-800 hover:bg-red-700 text-white rounded-lg text-xs font-semibold">Cancel Operator job</button>' +
      '<button id="nano-op-send-nvidia" class="px-3 py-1.5 bg-green-700 hover:bg-green-600 text-white rounded-lg text-xs font-semibold">Send NVIDIA key to helper</button></div>' +
      '<p class="text-[11px] text-slate-400 mt-2">Send NVIDIA key: your saved NVIDIA key is sent write-only to the connected helper on this computer, for the Operator seat. It is never displayed, logged, or exported.</p>' +
      '<div id="nano-op-approvals" class="mt-3"></div>' +
      '<pre id="nano-op-out" class="text-[11px] text-slate-300 whitespace-pre-wrap mt-3"></pre></div>';
    settings.parentNode.insertBefore(sec, settings.nextSibling);
    var list = settings.querySelector('.space-y-2');
    if (list) {
      var b = document.createElement('button');
      b.className = 'w-full text-left bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 hover:border-indigo-500 transition-all';
      b.innerHTML = '<span class="text-sm font-semibold text-white">Operator helper (optional)</span><br>' +
        '<span class="text-[11px] text-slate-400">A helper on this computer can run the Operator seat. Without it, everything keeps working in this browser.</span>';
      b.onclick = function () { if (window.switchTab) switchTab('nano-op-panel'); };
      list.insertBefore(b, list.firstChild);
    }
    document.getElementById('nano-op-save').onclick = async function () {
      try {
        var wantEnabled = document.getElementById('nano-op-enabled').checked;
        var body = { baseUrl: document.getElementById('nano-op-url').value.trim() };
        var tok = document.getElementById('nano-op-token').value;
        if (tok) body.token = tok;
        var r = await api('POST', '/v1/operator/config', body);
        document.getElementById('nano-op-token').value = '';
        var cc = cfg(); cc.enabled = false;
        if (wantEnabled) { var h = await health(); cc.enabled = !!(h && h.connected); }
        saveCfg(cc);
        out(cc.enabled ? 'Operator helper saved and connected on this computer.'
          : 'Operator helper settings saved. It is not connected right now — that is optional, and your team keeps working in this browser.');
      } catch (e) { out(e && e.code === 'optional_helper_not_connected' ? e.message
        : 'Those Operator helper settings were not saved. Nothing was lost — try again.'); }
    };
    document.getElementById('nano-op-health').onclick = async function () {
      await health();
    };
    document.getElementById('nano-op-approvals-btn').onclick = async function () {
      try { await approvals(); } catch (e) { out('Approvals are not available right now, so nothing is approved automatically. The Director still decides.'); }
    };
    document.getElementById('nano-op-cancel').onclick = async function () {
      try {
        if (!lastJob) { out('No Operator job in this session to cancel.'); return; }
        out((await api('POST', '/v1/operator/jobs/' + encodeURIComponent(lastJob.id) + '/cancel', {})).job);
      } catch (e) { out('That job could not be cancelled from here. Nothing else was changed.'); }
    };
    document.getElementById('nano-op-send-nvidia').onclick = async function () {
      try {
        if (!window.confirm('Send your saved NVIDIA key write-only to the connected helper on this computer? It will not be displayed or logged.')) return;
        out('Sending your NVIDIA key to the helper on this computer (masked)…');
        var st = await sendNvidiaKey();
        out(st.providerConfigured
          ? 'Your NVIDIA key was placed with the Operator helper (masked, never shown).'
          : 'Your NVIDIA key is saved with the helper, but the Operator helper is not ready yet. Save its pairing code above, then tap Health check.');
      } catch (e) { out(/No saved NVIDIA key/.test(e && e.message || '')
        ? 'No saved NVIDIA key was found in this browser. Save and test it in Settings first — nothing was sent.'
        : 'That key was not sent. Connect the optional helper on this computer first, then try again.'); }
    };
  }
  window.NanoOperator = { config: cfg, health: health, dispatch: dispatch, pollJob: pollJob,
    sendNvidiaKey: sendNvidiaKey, nvidiaModel: NANO_NVIDIA_DEFAULT_MODEL,
    nvidiaKeySaved: function () { var v = savedNvidia(); var ok = !!v.key; v.key = ''; return ok; },
    plan: plan, approvals: approvals,
    lastReceipt: function () { return window.__lastOperatorReceipt || null; },
    cancel: async function (id) { return (await api('POST', '/v1/operator/jobs/' + encodeURIComponent(id) + '/cancel', {})).job; },
    verify: async function (id, checks) { return (await api('POST', '/v1/operator/jobs/' + encodeURIComponent(id) + '/verify', { checks: checks })).job; },
    enabled: function () { return !!cfg().enabled; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
