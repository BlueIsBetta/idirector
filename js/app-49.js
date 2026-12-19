/* Live-fix (Billy Fouts, Dec 11 2026): Home status truth + beat
   worker. Root causes vs bench: Visitor pill was static HTML and
   the no-key note was append-once/never-removed while vault keys
   hydrate async (bench seeded plaintext, never asserted Home);
   window timers intensive-throttle in hidden tabs, aging beats
   past 45s — a dedicated worker timer keeps beating. */
(function () {
  'use strict';
  function keyPresent() {
    try { if (typeof anyBrainKeySaved === 'function' && anyBrainKeySaved()) return true; } catch (e) {}
    try { if (typeof hasAnyBrainKey === 'function' && hasAnyBrainKey()) return true; } catch (e) {}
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
    try { return JSON.parse(localStorage.getItem('idirector-brain-status-v1') || 'null'); }
    catch (e) { return null; }
  }
  function liveStatus() {
    var licensed = false;
    try { licensed = !!(window.iDirectorLicense && iDirectorLicense.isActive()); } catch (e) {}
    var key = keyPresent();
    var vault = !!window.__vaultKeysLoaded;
    var rec = brainRecord();
    var brain;
    if (rec && (rec.state === 'active' || rec.state === 'fallback') && (key || !vault)) brain = rec.state;
    else if (key && rec && rec.state === 'offline' && rec.at && (Date.now() - rec.at) <= 30 * 60 * 1000) brain = 'offline';
    else if (key) brain = 'unverified';
    else if (vault) brain = 'offline';
    else brain = 'checking';
    var tasks = [];
    try { tasks = (typeof appState !== 'undefined' && appState.tasks) || []; } catch (e) {}
    var working = tasks.filter(function (t) { return t && t.status === 'working'; });
    var queued = tasks.filter(function (t) { return t && t.status === 'queued'; });
    var started = working.map(function (t) { return (t.lease && t.lease.startedAt) || t.startedAt || 0; })
      .filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; })[0] || 0;
    return { licensed: licensed, keyPresent: key, vaultLoaded: vault, brain: brain,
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
    var fresh = !!(lease && lease.ts && (Date.now() - lease.ts) <= 3500);
    /* Stale OWN lease (heartbeat throttled in a hidden tab): this tab
       is still primary, so re-assert its own lease once and re-read.
       Never touches another tab's fresh lease. */
    if (!fresh && lock.isPrimary() && (!lease || lease.owner === lock.owner) && typeof lock.beat === 'function') {
      try { lease = lock.beat(); } catch (e) {}
      fresh = !!(lease && lease.ts && (Date.now() - lease.ts) <= 3500);
    }
    if (fresh && lease.owner && lock.owner && lease.owner !== lock.owner) {
      return 'READ-ONLY tab \u2014 iDIRECTOR is already open in another tab. This tab cannot dispatch or save state.';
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
    set('sx-mode-pill', window.__IDIRECTOR_TEST_MODE__ ? 'Testing mode \u00b7 Studio unlocked' : (st.licensed ? 'Licensed \u00b7 Studio & Command' : 'Visitor Demo'));
    set('sx-tab-state', tabStateText());
    if (st.keyPresent) { var nk = document.getElementById('surface-nokey'); if (nk) nk.remove(); }
    var operator, voice, cue;
    if (st.working.length) { operator = 'Operator \u00b7 Working'; voice = 'WORKING'; cue = 'WORKING'; }
    else if (brainLive) { operator = 'Operator \u00b7 Active'; voice = 'READY'; cue = 'READY'; }
    else if (st.brain === 'checking') { operator = 'Operator \u00b7 Checking\u2026'; voice = 'CHECKING'; cue = 'CHECKING'; }
    else if (st.brain === 'unverified') { operator = 'Operator \u00b7 Key saved \u2014 not verified'; voice = 'NOT VERIFIED'; cue = 'NOT VERIFIED'; }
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
    var crew = ['Maya', 'Finn', 'Devon'];
    var online = 0;
    crew.forEach(function (name) {
      var isWorking = st.working.some(function (t) { return t.assignee === name; });
      var isQueued = st.queued.some(function (t) { return t.assignee === name; });
      var label;
      if (isWorking) label = 'Working';
      else if (isQueued) label = 'Queued';
      else if (brainLive) label = 'Ready';
      else if (st.brain === 'checking') label = 'Checking\u2026';
      else if (st.brain === 'unverified') label = 'Key saved \u2014 not verified';
      else label = 'Offline \u2014 add a brain key';
      if (isWorking || brainLive) online++;
      set('sx-crew-state-' + name.toLowerCase(), label);
    });
    set('sx-crew-online', st.brain === 'checking' && !st.working.length ? 'CHECKING\u2026' : online + ' HERO CREW ONLINE');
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
