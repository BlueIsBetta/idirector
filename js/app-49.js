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
  function refreshHomeTruth() {
    var licensed = false;
    try { licensed = !!(window.iDirectorLicense && iDirectorLicense.isActive()); } catch (e) {}
    var pill = document.getElementById('sx-mode-pill');
    if (pill) pill.textContent = licensed ? 'Licensed \u00b7 Studio & Command' : 'No-Setup Visitor Mode';
    if (keyPresent()) { var nk = document.getElementById('surface-nokey'); if (nk) nk.remove(); }
    return { licensed: licensed, keyPresent: keyPresent() };
  }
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
