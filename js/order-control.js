/* Order lifecycle, build ledger, feature checks, status, leaks, progress, chat.
   Pure helpers for Home/Director; browser wiring lives at the bottom. */
(function (root) {
  'use strict';

  var CHAT_KEY = 'idirector-surface-chat-v1';
  var ORDER_KEY = 'idirector-current-order-v1';
  var STATUS = {
    BUILDING: 'Building',
    CHECKING: 'Checking',
    REVIEW: 'Needs your review',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
    STOPPED: 'Stopped'
  };

  function text(v) { return String(v == null ? '' : v); }

  function createMemoryStore() {
    return { current: null, abort: [], running: false, aborted: 0 };
  }

  function beginOrder(store, orderText) {
    store = store || root.__idirectorOrderStore || (root.__idirectorOrderStore = createMemoryStore());
    var order = {
      orderId: 'ord-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      text: text(orderText),
      cancelled: false,
      startedAt: Date.now(),
      step: 'Starting'
    };
    store.current = order;
    store.running = true;
    store.abort = [];
    persistOrder(order);
    return order;
  }

  function persistOrder(order) {
    try {
      if (typeof localStorage !== 'undefined') {
        if (order) localStorage.setItem(ORDER_KEY, JSON.stringify(order));
        else localStorage.removeItem(ORDER_KEY);
      }
    } catch (e) {}
  }

  function currentOrder(store) {
    store = store || root.__idirectorOrderStore;
    return store && store.current ? store.current : null;
  }

  function isOrderRunning(store) {
    store = store || root.__idirectorOrderStore;
    return !!(store && store.running && store.current && !store.current.cancelled);
  }

  function canStartOrder(store) {
    return !isOrderRunning(store);
  }

  function isCancelled(store, orderId) {
    store = store || root.__idirectorOrderStore;
    if (!store || !store.current) return true;
    if (orderId && store.current.orderId !== orderId) return true;
    return !!store.current.cancelled;
  }

  function shouldContinue(store, orderId) {
    return !isCancelled(store, orderId);
  }

  function registerAbort(store, orderId, ctl) {
    store = store || root.__idirectorOrderStore;
    if (!store) return;
    if (!store.abort) store.abort = [];
    store.abort.push({ orderId: orderId, ctl: ctl });
  }

  function abortAll(store, orderId) {
    store = store || root.__idirectorOrderStore;
    if (!store || !store.abort) return 0;
    var n = 0;
    store.abort.forEach(function (row) {
      if (orderId && row.orderId && row.orderId !== orderId) return;
      try { if (row.ctl && typeof row.ctl.abort === 'function') { row.ctl.abort(); n++; } } catch (e) {}
    });
    store.abort = [];
    return n;
  }

  function releaseLock(store) {
    store = store || root.__idirectorOrderStore;
    if (store) store.running = false;
    try { root.__operatorOrderInFlight = null; } catch (e) {}
  }

  function stopOrder(store, reason) {
    store = store || root.__idirectorOrderStore || (root.__idirectorOrderStore = createMemoryStore());
    var order = store.current;
    if (order) {
      order.cancelled = true;
      order.step = 'Stopped';
      order.stopReason = text(reason || 'stop');
    }
    abortAll(store, order && order.orderId);
    releaseLock(store);
    persistOrder(order);
    try { root.__directorStopRequested = true; } catch (e) {}
    return order || { cancelled: true };
  }

  function guardStep(store, orderId, step) {
    if (!shouldContinue(store, orderId)) {
      return { ok: false, reason: 'Order stopped before ' + text(step) + '.', status: STATUS.STOPPED };
    }
    if (store && store.current) store.current.step = text(step);
    return { ok: true };
  }

  function resetStaleJobs(state) {
    state = state || { tasks: [] };
    var tasks = (state.tasks || []).map(function (t) {
      if (!t) return t;
      if (t.status === 'queued' || t.status === 'working') {
        return Object.assign({}, t, {
          status: 'blocked',
          cancelled: true,
          lease: null,
          error: 'Stopped after refresh. Leftover queued/working jobs were reset so nothing stays running.',
          buyerStatus: STATUS.STOPPED
        });
      }
      return t;
    });
    return { tasks: tasks, running: false };
  }

  function createBuildLedger(opts) {
    opts = opts || {};
    return {
      demoTotal: opts.demoTotal || 2,
      demoUsed: opts.demoUsed || 0,
      includedTotal: opts.includedTotal || 20,
      includedUsed: opts.includedUsed || 0,
      licensed: !!opts.licensed,
      byok: !!opts.byok
    };
  }

  function remainingBuilds(ledger) {
    if (!ledger) return 0;
    if (ledger.byok) return Infinity;
    if (ledger.licensed) return Math.max(0, (ledger.includedTotal || 20) - (ledger.includedUsed || 0));
    return Math.max(0, (ledger.demoTotal || 2) - (ledger.demoUsed || 0));
  }

  function canPlan(ledger) {
    var left = remainingBuilds(ledger);
    if (left > 0) return { ok: true, remaining: left };
    return { ok: false, remaining: 0, reason: 'Build limit reached. No remaining demo or included builds.' };
  }

  function recordCompletedOrder(ledger, ev) {
    ev = ev || {};
    if (ev.kind !== 'completed-order') return ledger;
    if (ledger.byok) return ledger;
    if (ledger.licensed) ledger.includedUsed = (ledger.includedUsed || 0) + 1;
    else ledger.demoUsed = (ledger.demoUsed || 0) + 1;
    return ledger;
  }

  function syncBuildMeters(home, workspace) {
    if (workspace && typeof workspace.demoRemaining === 'number') {
      return { remaining: workspace.demoRemaining, total: workspace.demoTotal || 2, source: 'workspace' };
    }
    if (workspace && typeof workspace.includedRemaining === 'number') {
      return { remaining: workspace.includedRemaining, total: workspace.includedTotal || 20, source: 'workspace' };
    }
    if (home && typeof home.remaining === 'number') {
      return { remaining: home.remaining, total: home.total || 2, source: home.source || 'home-local' };
    }
    return { remaining: 0, total: 2, source: 'unknown' };
  }

  function looksLikeCode(value) {
    var s = text(value);
    if (!s) return false;
    if (/<!doctype html>|<html[\s>]|<script[\s>]|function\s+\w+\s*\(|const\s+\w+\s*=/.test(s)) return true;
    if (value && typeof value === 'object' && (value.files || value['index.html'] || value.appJs)) return true;
    return false;
  }

  function parseMayaSpec(spec) {
    if (spec == null) return { ok: false, reason: 'Maya returned no structured checklist.' };
    if (typeof spec === 'string') {
      if (looksLikeCode(spec)) return { ok: false, reason: 'Maya returned raw code. Spec must be a structured checklist only.' };
      try { spec = JSON.parse(spec); } catch (e) {
        return { ok: false, reason: 'Maya spec was not a structured checklist.' };
      }
    }
    if (typeof spec !== 'object') return { ok: false, reason: 'Maya spec was not a structured checklist.' };
    if (looksLikeCode(spec) || spec.files || spec.content) {
      return { ok: false, reason: 'Maya returned raw code. Spec must be a structured checklist only.' };
    }
    var checklist = [];
    ['mustWork', 'checklist', 'flows', 'screens'].forEach(function (k) {
      (Array.isArray(spec[k]) ? spec[k] : []).forEach(function (item) {
        var s = text(item).trim();
        if (s && checklist.indexOf(s) === -1) checklist.push(s);
      });
    });
    if (!checklist.length) return { ok: false, reason: 'Maya spec had no checklist items.' };
    return { ok: true, title: text(spec.title || ''), checklist: checklist, spec: spec };
  }

  function scoreChecklist(checklist, haystack) {
    var blob = text(haystack).toLowerCase();
    var items = (checklist || []).map(function (name) {
      var n = text(name).toLowerCase();
      var tokens = n.split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; });
      var hit = blob.indexOf(n) !== -1 || (tokens.length ? tokens.some(function (w) { return blob.indexOf(w) !== -1; }) : false);
      return { name: name, result: hit ? 'pass' : 'fail' };
    });
    return { items: items, passed: items.filter(function (i) { return i.result === 'pass'; }).length, total: items.length };
  }

  function keepBetterVersion(prev, next) {
    if (!prev) return next;
    if (!next) return prev;
    var prevScore = (prev.score && prev.score.passed) || 0;
    var nextScore = (next.score && next.score.passed) || 0;
    if (nextScore < prevScore) return Object.assign({}, prev, { rejectedWorse: true, kept: 'previous' });
    return Object.assign({}, next, { rejectedWorse: false, kept: 'next' });
  }

  function fileBlob(files) {
    return (files || []).map(function (f) { return text(f.path) + '\n' + text(f.content); }).join('\n');
  }

  function runFeatureChecks(opts) {
    opts = opts || {};
    var files = opts.files || [];
    var html = text(((files.find(function (f) { return f.path === 'index.html'; }) || {}).content));
    var css = text(((files.find(function (f) { return f.path === 'styles.css'; }) || {}).content));
    var blob = fileBlob(files).toLowerCase();
    var ran = opts.ranViewports || [];
    var items = [];
    (opts.checklist || []).forEach(function (name) {
      var scored = scoreChecklist([name], blob);
      var result = scored.items[0].result;
      if (/cloud|account|login|sync/.test(text(name).toLowerCase()) && !/cloud|account|login|sync/.test(blob)) result = 'fail';
      items.push({ name: name, result: result });
    });
    var hasViewport = /<meta\s+name=["']viewport["']/i.test(html);
    [390, 320].forEach(function (w) {
      var name = 'viewport ' + w;
      if (!hasViewport) {
        items.push({ name: name, result: 'fail' });
        return;
      }
      var rendered = ran.indexOf(w) !== -1 || ran.indexOf(String(w)) !== -1;
      if (rendered) {
        items.push({ name: name, result: 'pass' });
        return;
      }
      if (ran.length) {
        items.push({ name: name, result: 'not-tested' });
        return;
      }
      var cssHit = new RegExp('max-width:\\s*' + w + 'px').test(css) || /width=device-width/.test(html);
      items.push({ name: name, result: cssHit ? 'pass' : 'fail' });
    });
    return { items: items };
  }

  function buildHonestReadme(opts) {
    opts = opts || {};
    var files = opts.files || [];
    var names = files.map(function (f) { return f.path; }).filter(Boolean);
    var lines = ['# ' + text(opts.title || 'App'), '', 'Files in this ZIP:'];
    names.forEach(function (n) { lines.push('- ' + n); });
    lines.push('', 'Checks that ran:');
    (opts.checks || []).forEach(function (c) {
      lines.push('- ' + c.name + ': ' + c.result);
    });
    if (!(opts.checks || []).length) lines.push('- none recorded');
    return lines.join('\n') + '\n';
  }

  function unifiedStatus(opts) {
    opts = opts || {};
    if (opts.stopped) return STATUS.STOPPED;
    if (opts.rejected) return STATUS.REJECTED;
    if (opts.userApproved) return STATUS.APPROVED;
    if (opts.checking) return STATUS.CHECKING;
    if (opts.building) return STATUS.BUILDING;
    if (opts.pendingReview || opts.devonPass) return STATUS.REVIEW;
    return STATUS.REVIEW;
  }

  function canStartPatch(opts) {
    opts = opts || {};
    if (opts.status === STATUS.REVIEW && !opts.userAskedForChanges) return false;
    return true;
  }

  function boardCardSummary(task) {
    task = task || {};
    var order = text(task.originalOrder || task.title || 'Team step');
    order = order.replace(/^(Plan spec:|Plan QA:|Plan critique[^:]*:|Patch round \d+:|Finn build:)\s*/i, '');
    order = order.replace(/\s+/g, ' ').trim();
    if (order.length > 72) order = order.slice(0, 69).replace(/\s+\S*$/, '') + '…';
    var seat = text(task.assignee || '');
    var line = (seat ? seat + ': ' : '') + (order || 'Working on your order');
    if (/you are |reply json|verbatim|<<<file|function\s+\w+\s*\(/i.test(line)) {
      line = (seat ? seat + ': ' : '') + 'Working on your order';
    }
    return line.slice(0, 90);
  }

  function isArOrder(order) {
    return /\b(webxr|augmented reality|virtual reality|immersive-ar)\b|\bar\s+(app|view|viewer|scene|try-?on|overlay|experience|mode)\b/i.test(text(order));
  }

  function stripCustomerLeaks(files, order) {
    var ar = isArOrder(order);
    return (files || []).map(function (f) {
      var content = text(f.content);
      content = content.replace(/^\s*(PASS|FAIL)\b.*$/gim, '');
      content = content.replace(/console\.log\(\s*['"]PASS[\s\S]*?['"]\s*\)\s*;?/g, '');
      content = content.replace(/PASS bill[^\n]*/gi, '');
      if (!ar) {
        content = content.replace(/.*\b(scene\.js|getHitTestResults|requestHitTestSource|immersive-ar|WebXR)\b.*\n?/gi, '');
      }
      return { path: f.path, content: content };
    });
  }

  function progressLine(opts) {
    opts = opts || {};
    var elapsed = Math.max(0, Math.round(((opts.now || Date.now()) - (opts.startedAt || Date.now())) / 1000));
    var mm = Math.floor(elapsed / 60);
    var ss = elapsed % 60;
    var clock = elapsed < 60 ? (elapsed + 's') : (mm + ':' + (ss < 10 ? '0' : '') + ss);
    return clock + ' · ' + text(opts.step || 'Working');
  }

  function previewReadyLabel(opts) {
    return opts && opts.ready ? 'Preview ready' : '';
  }

  function saveChat(storage, messages) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return;
    try { storage.setItem(CHAT_KEY, JSON.stringify(messages || [])); } catch (e) {}
  }

  function loadChat(storage) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return [];
    try {
      var raw = JSON.parse(storage.getItem(CHAT_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (e) { return []; }
  }

  function validateSplitPeople(value) {
    var n = typeof value === 'number' ? value : Number(String(value).trim());
    if (!isFinite(n) || Math.floor(n) !== n || n < 1) {
      return { ok: false, message: 'Enter a whole number of people, 1 or more. Fractions such as 2.5 are not allowed.' };
    }
    return { ok: true, value: n };
  }

  function featureChecklistFromOrder(order) {
    var t = text(order).replace(/\s+/g, ' ').trim();
    var lower = t.toLowerCase();
    var items = [];
    function add(s) { if (s && items.indexOf(s) === -1) items.push(s); }
    if (/\b(tip|calculator|bill)\b/.test(lower)) {
      add('Enter a bill amount');
      add('Choose a tip percent');
      if (/\bsplit\b/.test(lower)) add('Split the bill between a whole number of people');
      if (/\bcustom\b/.test(lower)) add('Enter a custom tip percent');
      if (/\bround/.test(lower)) add('Round up the total or each share');
      add('Show tip and total in dollars');
    } else if (/\b(book|booking|appointment|barber|salon)\b/.test(lower)) {
      add('Show a service menu');
      add('Pick a person or staff member');
      add('Choose a date and time slot');
      add('Confirm the booking on screen');
    } else if (/\b(3d|webgl|orbit|configurator)\b/.test(lower)) {
      add('Show an interactive 3D scene');
      add('Orbit or drag to look around');
      add('Zoom the view');
    } else if (/\b(ar|webxr|augmented)\b/.test(lower)) {
      add('Show a 3D preview');
      add('Enter AR on a supported phone');
    } else {
      var bits = t.replace(/^(please\s+)?(build|create|make|need|want|give me)\s+(me\s+)?(a|an|the)?\s*/i, '');
      bits.split(/\s*(?:,| and | with | plus )\s*/i).forEach(function (part) {
        part = part.replace(/[.?!]+$/, '').trim();
        if (part.length >= 4 && part.length <= 80) add(part.charAt(0).toUpperCase() + part.slice(1));
      });
    }
    if (/\b(add|edit|delete|record|save|persist|notes?|todo|tracker|inventory|journal|ledger)\b/.test(lower)
        && /\b(record|save|persist|notes?|todo|tracker|inventory|journal|ledger|add|edit|delete)\b/.test(lower)) {
      if (/\b(add|create)\b/.test(lower) || /\brecords?\b/.test(lower)) add('Add a record');
      if (/\bedit\b/.test(lower) || /\brecords?\b/.test(lower)) add('Edit a saved record');
      if (/\bdelete\b/.test(lower) || /\brecords?\b/.test(lower)) add('Delete a saved record');
    }
    add('Work on a phone at 390px and 320px');
    return items.slice(0, 10);
  }

  function shortProjectName(order) {
    var t = text(order).replace(/\s+/g, ' ').trim();
    var m = t.match(/\b(?:build|create|make|need|want|give me)\s+(?:me\s+)?(?:a|an|the)?\s*(.+)$/i);
    var subject = (m ? m[1] : t).replace(/[.?!]+$/, '').trim();
    subject = subject.replace(/\b(sleek|tactile|fully functional|neighborhood|interactive|simple|working)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    var cut = subject.split(/\s+(?:with|for|that|to|and|,)\s+/i)[0] || subject;
    cut = cut.replace(/\b(app|application)\b/i, '').replace(/\s+/g, ' ').trim() || subject;
    if (cut.length > 32) cut = cut.slice(0, 32).replace(/\s+\S*$/, '');
    return cut.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) || 'Your app';
  }

  var api = {
    STATUS: STATUS,
    CHAT_KEY: CHAT_KEY,
    createMemoryStore: createMemoryStore,
    beginOrder: beginOrder,
    currentOrder: currentOrder,
    isOrderRunning: isOrderRunning,
    canStartOrder: canStartOrder,
    isCancelled: isCancelled,
    shouldContinue: shouldContinue,
    registerAbort: registerAbort,
    abortAll: abortAll,
    releaseLock: releaseLock,
    stopOrder: stopOrder,
    guardStep: guardStep,
    resetStaleJobs: resetStaleJobs,
    createBuildLedger: createBuildLedger,
    remainingBuilds: remainingBuilds,
    canPlan: canPlan,
    recordCompletedOrder: recordCompletedOrder,
    syncBuildMeters: syncBuildMeters,
    parseMayaSpec: parseMayaSpec,
    scoreChecklist: scoreChecklist,
    keepBetterVersion: keepBetterVersion,
    runFeatureChecks: runFeatureChecks,
    buildHonestReadme: buildHonestReadme,
    unifiedStatus: unifiedStatus,
    canStartPatch: canStartPatch,
    boardCardSummary: boardCardSummary,
    isArOrder: isArOrder,
    stripCustomerLeaks: stripCustomerLeaks,
    progressLine: progressLine,
    previewReadyLabel: previewReadyLabel,
    saveChat: saveChat,
    loadChat: loadChat,
    validateSplitPeople: validateSplitPeople,
    featureChecklistFromOrder: featureChecklistFromOrder,
    shortProjectName: shortProjectName
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OrderControl = api;

  if (typeof document === 'undefined') return;

  function boot() {
    try {
      if (root.appState && Array.isArray(root.appState.tasks)) {
        var cleaned = resetStaleJobs(root.appState);
        root.appState.tasks = cleaned.tasks;
        if (typeof root.saveAppState === 'function') root.saveAppState();
      }
    } catch (e) {}
    try {
      var thread = document.getElementById('surface-thread');
      var saved = loadChat();
      if (thread && saved.length) {
        thread.innerHTML = '';
        saved.forEach(function (m) {
          var bubble = document.createElement('div');
          bubble.className = m.role === 'visitor'
            ? 'surface-visitor-msg bg-indigo-600 text-white rounded-xl px-3 py-2 text-xs max-w-[92%] ml-auto'
            : 'surface-op-msg bg-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 max-w-[92%]';
          bubble.textContent = m.text;
          if (m.role !== 'visitor') bubble.style.whiteSpace = 'pre-wrap';
          thread.appendChild(bubble);
        });
      }
    } catch (e2) {}
    ensureProgressChrome();
  }

  function ensureProgressChrome() {
    var copy = document.querySelector('#tab-surface .sx-stage-copy');
    if (copy && !document.getElementById('home-live-progress')) {
      var p = document.createElement('p');
      p.id = 'home-live-progress';
      p.setAttribute('role', 'status');
      p.style.cssText = 'display:none;margin:8px 0;color:#C1B1FF;font-size:13px;font-weight:600';
      copy.appendChild(p);
    }
    if (copy && !document.getElementById('home-preview-ready')) {
      var b = document.createElement('button');
      b.id = 'home-preview-ready';
      b.type = 'button';
      b.textContent = 'Preview ready';
      b.style.cssText = 'display:none;margin:8px 0;min-height:44px;padding:8px 14px;border:0;border-radius:12px;background:#059669;color:#fff;font-weight:700;cursor:pointer';
      b.onclick = function () { try { if (root.openTestingRoom) root.openTestingRoom(null); } catch (e) {} };
      copy.appendChild(b);
    }
  }

  function refreshProgress() {
    ensureProgressChrome();
    var el = document.getElementById('home-live-progress');
    var btn = document.getElementById('home-preview-ready');
    var order = currentOrder();
    var running = isOrderRunning();
    if (el) {
      if (running && order) {
        el.style.display = 'block';
        el.textContent = progressLine({ startedAt: order.startedAt, now: Date.now(), step: order.step || 'Working on your order' });
      } else {
        el.style.display = 'none';
        el.textContent = '';
      }
    }
    var ready = false;
    try {
      var ws = root.IDirectorWorkspace && root.IDirectorWorkspace._state;
      ready = !!(ws && ws.workspace && ws.manifestDigest && !ws.rejected);
    } catch (e) {}
    if (btn) btn.style.display = ready ? 'inline-flex' : 'none';
  }

  root.__orderControlRefresh = refreshProgress;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { boot(); refreshProgress(); });
  else { boot(); refreshProgress(); }
  setInterval(refreshProgress, 4000);
})(typeof window !== 'undefined' ? window : globalThis);
