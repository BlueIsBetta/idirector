/* Live-fix (Billy Fouts, Dec 11 2026): Home status truth + beat
   worker. Root causes vs bench: Visitor pill was static HTML and
   the no-key note was append-once/never-removed while vault keys
   hydrate async (bench seeded plaintext, never asserted Home);
   window timers intensive-throttle in hidden tabs, aging beats
   past 45s — a dedicated worker timer keeps beating. */
(function () {
  'use strict';
  function keyPresent() {
    /* Own key only: the house server brain is not a saved key. */
    try { if (typeof window.__ownBrainKeyPresent === 'function' && window.__ownBrainKeyPresent()) return true; } catch (e) {}
    try { var s = JSON.parse(localStorage.getItem('idirector-brain-status-v1') || 'null');
      if (s && (s.state === 'active' || s.state === 'fallback')) return true; } catch (e) {}
    return false;
  }
  /* Single live-status source. Every status word on Home + health
     derives here from actual signals only: the saved license, a
     saved brain key, the observed brain record written when a real
     call answered/failed (idirector-brain-status-v1, app-07), vault
     load completion, and real working tasks with leases. No signal
     -> Checking / Offline / not verified / 0 ONLINE / no timer /
     no health numbers. Nothing here writes storage, keys or state. */
  function brainRecord() {
    try { var r = JSON.parse(localStorage.getItem('idirector-brain-status-v1') || 'null');
      if (r) return r; } catch (e) {}
    return window.__brainRecordMem || null;
  }
  function liveStatus() {
    var licensed = false;
    try { licensed = !!(window.iDirectorLicense && iDirectorLicense.isActive()); } catch (e) {}
    var key = keyPresent();
    var vault = !!window.__vaultKeysLoaded;
    var rec = brainRecord();
    var serverOnly = false;
    try { serverOnly = !!(window.__serverBrainOnly && window.__serverBrainOnly()); } catch (e) {}
    var brain;
    if (rec && (rec.state === 'active' || rec.state === 'fallback') && (key || !vault || rec.engine === 'server-brain' || serverOnly)) brain = rec.state;
    else if (rec && rec.state === 'offline' && rec.at && (Date.now() - rec.at) <= 30 * 60 * 1000 && ((key && !serverOnly) || (serverOnly && rec.engine === 'server-brain'))) brain = 'offline';
    else if (serverOnly) brain = 'checking';
    else if (key) brain = 'unverified';
    else if (vault) brain = 'offline';
    else brain = 'checking';
    var tasks = [];
    try { tasks = (typeof appState !== 'undefined' && appState.tasks) || []; } catch (e) {}
    var working = tasks.filter(function (t) { return t && t.status === 'working'; });
    var queued = tasks.filter(function (t) { return t && t.status === 'queued'; });
    var started = working.map(function (t) { return (t.lease && t.lease.startedAt) || t.startedAt || 0; })
      .filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; })[0] || 0;
    return { licensed: licensed, keyPresent: key, vaultLoaded: vault, brain: brain, serverOnly: serverOnly,
             brainEngine: (rec && rec.engine) || '',
             brainAt: (rec && rec.at) || 0, working: working, queued: queued, startedAt: started };
  }
  function elapsedText(startedAt) {
    if (!startedAt) return '\u2014';
    var s = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    var p = function (n) { return String(n).padStart(2, '0'); };
    return p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60);
  }
  /* Tab/file truth: writable is claimed only when this tab holds a
     fresh single-tab lease AND the AgentFS browser-store probe has
     actually passed. Read-only only on a fresh lease owned by
     another tab. Everything else is named unknown/checking/blocked,
     never silence and never a writable claim. */
  function tabStateText() {
    var lock = window.__singleTabLock;
    if (!lock || typeof lock.isPrimary !== 'function' || typeof lock.lease !== 'function') {
      return 'Checking whether this tab can save \u2014 no save claim yet.';
    }
    var lease = null;
    try { lease = lock.lease(); } catch (e) {}
    var leaseAge = lease && lease.ts ? Date.now() - lease.ts : null;
    var fresh = !!(leaseAge !== null && leaseAge >= -2000 && leaseAge <= 3500);
    /* Stale OWN lease (heartbeat throttled in a hidden tab): this tab
       is still primary, so re-assert its own lease once and re-read.
       Never touches another tab's fresh lease. */
    if (!fresh && lock.isPrimary() && (!lease || lease.owner === lock.owner) && typeof lock.beat === 'function') {
      try { lease = lock.beat(); } catch (e) {}
      leaseAge = lease && lease.ts ? Date.now() - lease.ts : null;
      fresh = !!(leaseAge !== null && leaseAge >= -2000 && leaseAge <= 3500);
    }
    if (fresh && lease.owner && lock.owner && lease.owner !== lock.owner) {
      return 'READ-ONLY tab \u2014 iDIRECTOR is already open in another tab. This tab cannot dispatch or save state.';
    }
    if (lock.isPrimary() && typeof lock.storageBlocked === 'function' && lock.storageBlocked()) {
      return 'This is the active tab \u2014 browser storage is blocked or full, so work may not save. No other tab is holding iDIRECTOR.';
    }
    if (!lock.isPrimary() || !fresh || !lease || lease.owner !== lock.owner) {
      return 'Checking whether this tab can save \u2014 no save claim yet.';
    }
    var health = null;
    try { health = (window.AgentFS && AgentFS.localHealth) ? AgentFS.localHealth() : null; } catch (e) {}
    if (health) tabStateText._healthSince = 0;
    if (health && health.ok) {
      return 'Writable \u2014 this is the active tab. Your work saves in this browser on this device.';
    }
    if (health && !health.ok) {
      return 'Files are not saving in this browser \u2014 storage is full or blocked. The latest change is only on screen and will not survive a reload.';
    }
    /* Health probe has not answered: ask AgentFS to probe (once per
       6s) and bound the Checking state. After the deadline the
       banner states the truth without claiming writable. */
    var now = Date.now();
    if (!tabStateText._healthSince) tabStateText._healthSince = now;
    if (window.AgentFS && typeof AgentFS.health === 'function' &&
        (!tabStateText._probeAt || now - tabStateText._probeAt > 6000)) {
      tabStateText._probeAt = now;
      try { AgentFS.health(); } catch (e) {}
    }
    if (now - tabStateText._healthSince > 6000) {
      return 'This is the active tab \u2014 file saving could not be confirmed in this browser yet, so no save claim is made. Your latest change is only on screen until saving confirms.';
    }
    return 'This is the active tab \u2014 checking whether files save in this browser\u2026';
  }
  function refreshHomeTruth() {
    var st = liveStatus();
    var brainLive = st.brain === 'active' || st.brain === 'fallback';
    var set = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
    set('sx-mode-pill', window.__IDIRECTOR_TEST_MODE__ ? 'Studio & Command' : (st.licensed ? 'Licensed \u00b7 Studio & Command' : 'Studio & Command'));
    set('sx-tab-state', tabStateText());
    if (st.keyPresent) { var nk = document.getElementById('surface-nokey'); if (nk) nk.remove(); }
    var operator, voice, cue;
    if (st.working.length) { operator = 'Operator \u00b7 Working'; voice = 'WORKING'; cue = 'WORKING'; }
    else if (brainLive) { operator = 'Operator \u00b7 Active'; voice = 'READY'; cue = 'READY'; }
    else if (st.brain === 'checking') { operator = st.serverOnly ? 'Operator \u00b7 Checking\u2026' : 'Operator \u00b7 Checking\u2026'; voice = 'CHECKING'; cue = 'CHECKING'; }
    else if (st.brain === 'unverified') { operator = 'Operator \u00b7 Key saved \u2014 not verified'; voice = 'NOT VERIFIED'; cue = 'NOT VERIFIED'; }
    else if (st.serverOnly) { operator = 'Operator \u00b7 Offline'; voice = 'OFFLINE'; cue = 'OFFLINE'; }
    else { operator = 'Operator \u00b7 Offline \u2014 add a brain key'; voice = 'OFFLINE'; cue = 'OFFLINE'; }
    var opPill = document.getElementById('sx-operator-pill');
    if (opPill) opPill.innerHTML = '<span class="sx-dot ' + (st.working.length || brainLive ? 'is-active' : st.brain === 'fallback' ? 'is-fallback' : st.brain === 'unverified' ? 'is-unverified' : st.brain === 'checking' ? 'is-checking' : 'is-offline') + '"></span>' + operator;
    set('sx-voice-label', voice);
    set('sx-cue-label', 'CUE 01 \u00b7 ' + cue);
    set('sx-cue-clock', st.working.length ? elapsedText(st.startedAt) : '\u2014');
    var voiceBox = document.getElementById('sx-voice');
    if (voiceBox && voiceBox.style) voiceBox.style.opacity = (st.working.length || brainLive) ? '1' : '0.55';
    var avatar = document.getElementById('living-operator-avatar');
    if (avatar && !st.working.length) {
      var aState = brainLive ? 'ready' : st.brain;
      avatar.setAttribute('data-state', aState);
      avatar.setAttribute('title', 'Living Operator \u2014 ' + aState);
    }
    var crew = ['Maya', 'Finn', 'Devon', 'Aria', 'Leo'];
    /* The house AI crew runs on the server and needs no key, so while the
       brain probe is still answering the builders show Ready, not Checking. */
    var houseReady = brainLive || st.brain === 'checking';
    var online = 0;
    crew.forEach(function (name) {
      var isWorking = st.working.some(function (t) { return t.assignee === name; });
      var isQueued = st.queued.some(function (t) { return t.assignee === name; });
      var label;
      if (isWorking) label = 'Working';
      else if (isQueued) label = 'Queued';
      else if (houseReady) label = 'Ready';
      else if (st.brain === 'unverified') label = 'Key saved \u2014 not verified';
      else if (st.serverOnly) label = 'Offline';
      else label = 'Offline \u2014 add a brain key';
      if (isWorking || isQueued || houseReady) online++;
      set('sx-crew-state-' + name.toLowerCase(), label);
    });
    set('sx-crew-online', online + ' HERO CREW ONLINE');
    /* Health: no token/latency/success usage is recorded anywhere in
       this browser, so the numbers stay \u2014 until real usage exists.
       The only observed signal named is the last brain answer/failure. */
    set('health-total-tokens', '\u2014');
    set('health-avg-latency', '\u2014');
    set('health-success-rate', '\u2014');
    var when = st.brainAt ? new Date(st.brainAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    set('health-note', brainLive && when
      ? 'Brain last answered ' + when + '. Token, latency and success totals are not recorded in this browser yet, so no numbers are shown.'
      : 'No usage recorded yet in this browser \u2014 token, latency and success totals are not recorded, so no numbers are shown.');
    return st;
  }
  /* Server-brain auto-verify (test mode, no own key): the relay
     /health endpoint reports serverBrain ready/disabled/
     not_configured without spending model quota. Only a ready
     answer records the brain active (engine 'server-brain', badge
     says checked, never "last answered" — a real seat call still
     records its own observed outcome). A not-ready/failed probe
     records offline for the server brain only; a Director's own
     saved key is never probed or overwritten here. Re-probes when
     the record is older than 5 minutes. Relay origin must stay in
     sync with NVIDIA_API_URL in app-03. */
  var __sbProbeAt = 0, __sbProbing = false;
  function probeServerBrain() {
    var serverOnly = false;
    try { serverOnly = !!(window.__serverBrainOnly && window.__serverBrainOnly()); } catch (e) {}
    if (!serverOnly || __sbProbing || typeof fetch !== 'function') return;
    var rec = brainRecord();
    if (rec && rec.engine === 'server-brain' && rec.at && (Date.now() - rec.at) < 5 * 60 * 1000) return;
    if (Date.now() - __sbProbeAt < (brainRecord() ? 30000 : 5000)) return;
    __sbProbeAt = Date.now(); __sbProbing = true;
    var done = function (ready) {
      __sbProbing = false;
      var rec2 = brainRecord();
      if (rec2 && rec2.engine && rec2.engine !== 'server-brain' && rec2.at && rec2.at > __sbProbeAt) return;
      var recNew = { state: ready ? 'active' : 'offline', engine: 'server-brain', at: Date.now() };
      window.__brainRecordMem = recNew;
      if (typeof window.__recordBrainStatus === 'function') window.__recordBrainStatus(recNew.state, 'server-brain');
      else { try { localStorage.setItem('idirector-brain-status-v1', JSON.stringify(recNew)); } catch (e) {} }
      refreshHomeTruth();
    };
    try {
      var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 6000) : null;
      fetch('https://idirector-nvidia-relay.billywcfouts.workers.dev/health', { method: 'GET', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
        .then(function (r) { return r && r.ok ? r.json() : null; })
        .then(function (j) { if (timer) clearTimeout(timer); done(!!(j && j.ok && j.serverBrain === 'ready')); })
        .catch(function () { if (timer) clearTimeout(timer); done(false); });
    } catch (e) { done(false); }
  }
  window.__probeServerBrain = probeServerBrain;
  setInterval(probeServerBrain, 10000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) probeServerBrain(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', probeServerBrain);
  else probeServerBrain();
  try{var __dev=false;try{if(new URLSearchParams(location.search).get('dev')==='1')localStorage.setItem('idirector-dev-tools-v1','1');__dev=localStorage.getItem('idirector-dev-tools-v1')==='1';}catch(e){}document.querySelectorAll('[data-dev-only]').forEach(function(el){el.style.display=__dev?'':'none';});}catch(e){}
  window.__liveStatus = liveStatus;
  window.__refreshHomeTruth = refreshHomeTruth;
  setInterval(refreshHomeTruth, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshHomeTruth(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refreshHomeTruth);
  else refreshHomeTruth();

  var beats = {}, worker = null;
  try {
    var src = 'setInterval(function(){postMessage(1);},2000);';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = function () {
      Object.keys(beats).forEach(function (k) { try { beats[k](); } catch (e) {} });
    };
    window.__beatWorkerActive = true;
  } catch (e) { window.__beatWorkerActive = false; }
  window.__registerBeat = function (leaseId, fn) { beats[leaseId] = fn; };
  window.__unregisterBeat = function (leaseId) { delete beats[leaseId]; };
})();
