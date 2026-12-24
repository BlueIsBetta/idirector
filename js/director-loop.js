/* Director-facing loop (Dec 19 white paper + Dec 9 iDROP verdict).
   Plan before build, readable deliveries, decision prompts, clean Home,
   live board counts, stop control, stale-license reset. No prices. */
(function (root) {
  'use strict';

  var PLAN_FIRST_MARKS = ['ask me', 'ask any', 'ask questions', 'questions you need',
    'show me a plan', 'show a plan', 'present a plan', 'plan before', 'before building',
    'before you build', 'before the team starts', 'before starting', 'plan first',
    'first plan', "don't start", 'do not start', 'before any work'];

  function text(v) { return String(v == null ? '' : v); }

  function wantsPlanFirst(order) {
    var lower = text(order).toLowerCase();
    return PLAN_FIRST_MARKS.some(function (m) { return lower.indexOf(m) !== -1; });
  }

  function isGoAhead(order) {
    return /^\s*(yes|go ahead|proceed|approved|do it|build it|start building|ok|okay|use the defaults|accept defaults)\b[.! ]*$/i.test(text(order));
  }

  function isStatusQuestion(order) {
    var t = text(order).toLowerCase();
    if (/\b(build|create|make|implement|develop)\b/.test(t)) return false;
    return /\b(status|how many|board|queued|working|blocked|what(?:'s| is) (?:the )?(?:team|board|status)|progress)\b/.test(t);
  }

  function isBuildLike(order) {
    var t = text(order).toLowerCase();
    if (!t) return false;
    if (/^(list|research|find|check|review|status|what|who|when|where|why|how)\b/.test(t) && !/\bbuild\b/.test(t)) return false;
    return /\b(rebuild|build|create|make|implement|develop|code|need|want|give me)\b/.test(t)
      && /\b(app|game|feature|website|web|tool|page|tracker|inventory|journal|booking|dashboard|ledger|software|program|calculator|calc|tip|barber|salon|reservation|configurator|webgl|3d|notes?|todo|to-do)\b/.test(t);
  }

  function boardCounts(state) {
    var tasks = (state && state.tasks) || [];
    var c = { queued: 0, working: 0, blocked: 0, done: 0 };
    tasks.forEach(function (t) {
      if (!t || t.archived) return;
      if (c[t.status] !== undefined) c[t.status]++;
    });
    return c;
  }

  function boardCountLine(state) {
    var c = boardCounts(state);
    return c.queued + ' queued · ' + c.working + ' working · ' + c.blocked + ' blocked · ' + c.done + ' done';
  }

  function statusAnswer(state) {
    var pending = ((state && state.reviews) || []).filter(function (r) {
      return r && !r.archived && (r.status || 'pending') === 'pending';
    }).length;
    return 'Live board: ' + boardCountLine(state) + '. Decisions waiting: ' + pending + '. These counts are read from the board, not estimated.';
  }

  function inferSubject(order) {
    if (typeof root !== 'undefined' && root.OrderControl && root.OrderControl.shortProjectName)
      return root.OrderControl.shortProjectName(order);
    if (typeof require === 'function') {
      try { return require('./order-control.js').shortProjectName(order); } catch (e) {}
    }
    var t = text(order).replace(/\s+/g, ' ').trim();
    var m = t.match(/\b(?:build|create|make|need|want|give me)\s+(?:me\s+)?(?:a|an|the)?\s*(.+)$/i);
    var subject = (m ? m[1] : t).replace(/[.?!]+$/, '').trim();
    return subject.slice(0, 40) || 'the app you described';
  }

  function featureChecklist(order) {
    if (typeof root !== 'undefined' && root.OrderControl && root.OrderControl.featureChecklistFromOrder)
      return root.OrderControl.featureChecklistFromOrder(order);
    if (typeof require === 'function') {
      try { return require('./order-control.js').featureChecklistFromOrder(order); } catch (e) {}
    }
    return ['Build the app you described', 'Work on a phone at 390px and 320px'];
  }

  /* Domain archetype so the plan talks about the app that was asked for:
     a tip calculator is never a "records" app. */
  function orderArchetype(order) {
    var t = text(order).toLowerCase();
    if (/\b(webxr|augmented reality|virtual reality|vr|xr)\b|\bar\s+(app|view|viewer|scene|try-?on|overlay|experience|mode)\b/.test(t)) return 'ar';
    if (/\b(3d|3-d|webgl|three\.?js|spatial|configurator|voxel)\b/.test(t)) return '3d';
    if (/\b(tip|calculator|calc|bill split|split the bill|mortgage|loan|bmi|converter|estimator)\b/.test(t)) return 'calculator';
    if (/\b(book|booking|appointment|reservation|reserve|barber|salon|spa|clinic|time ?slots?|schedul\w*)\b/.test(t)) return 'booking';
    if (/\b(game|arcade|puzzle|quiz)\b/.test(t)) return 'game';
    return 'records';
  }

  var ARCHETYPE_PLAN = {
    calculator: {
      questions: [
        'Which inputs matter most? Recommended default: bill amount, tip presets (10/15/18/20/25%) plus a custom %, number of people, and a round-up option.',
        'How should results read? Recommended default: a live per-person amount, tip and total in US dollars, updating as you type, with your last numbers remembered on this device.'
      ],
      build: 'Finn builds the real calculator: live math as you type, tip presets and custom %, split stepper, round-up, US-dollar formatting, no negative values, and your last numbers remembered.'
    },
    booking: {
      questions: [
        'What can customers book? Recommended default: a service menu with names, prices and durations, a staff picker with a "first available" option, a date strip and open time slots.',
        'What happens when they book? Recommended default: instant on-screen confirmation with a booking code, a "My bookings" list with cancel, and already-taken slots greyed out — saved on this device, no real payments.'
      ],
      build: 'Finn builds the real booking flow: service menu, staff picker, date and time-slot picker with taken slots blocked, instant confirmation with a booking code, and a My bookings list with cancel.'
    },
    '3d': {
      questions: [
        'What should the 3D scene show and let people change? Recommended default: one hero object you can orbit, zoom and restyle (shape, color, finish), with a reset-view button.',
        'Which devices matter? Recommended default: works with mouse, touch and pinch on phones and desktops, with a clear fallback message if 3D is unavailable.'
      ],
      build: 'Finn builds the real interactive 3D scene (WebGL, no plugins): drag to orbit, pinch or scroll to zoom, live controls that change the object, and a phone-friendly layout.'
    },
    ar: {
      questions: [
        'What should appear in AR? Recommended default: one object you can place and resize on a real surface, with a full 3D preview on devices without AR.',
        'Which devices matter? Recommended default: AR on supported Android phones, a 3D preview everywhere else.'
      ],
      build: 'Finn builds the real AR experience: an Enter AR button on supported phones, surface placement, and a full 3D preview with orbit and zoom everywhere else.'
    },
    game: {
      questions: [
        'How do you win or score? Recommended default: a clear goal, a live score, and a best score remembered on this device.',
        'Which controls? Recommended default: keyboard on desktop and tap or swipe on phones.'
      ],
      build: 'Finn builds the real playable game: start, play, score, game over and restart, with keyboard and touch controls and your best score saved.'
    }
  };

  function materialQuestions(order) {
    var t = text(order).toLowerCase();
    var arch = orderArchetype(order);
    if (ARCHETYPE_PLAN[arch]) {
      var dq = ARCHETYPE_PLAN[arch].questions.slice();
      if (/\b(pay|payment|checkout|invoice)\b/.test(t))
        dq.push('This order mentions payments. iDIRECTOR will not invent a live payment flow. Confirm you want prices shown and bookings or totals saved locally, with no real charges.');
      return dq;
    }
    var q = [];
    if (!/\b(local|offline|browser|device|cloud|sync|account|login|shared)\b/.test(t))
      q.push('Should records stay on this device only, or do you need accounts and sync later? Recommended default: on this device only.');
    if (!/\b(just me|private|team|shared|invite|public)\b/.test(t))
      q.push('Who should be able to see or change the records? Recommended default: only you, on this device.');
    if (/\b(pay|payment|checkout|price|invoice)\b/.test(t))
      q.push('This order mentions payments. iDIRECTOR will not invent a live payment flow. Confirm you want a local record of payments only, with no real charges.');
    if (!q.length)
      q.push('Any must-have screen or field I should not guess? Recommended default: I will use the fields named in your order and keep unknowns labelled.');
    return q;
  }

  function planSteps(order) {
    var subject = inferSubject(order);
    return [
      'Confirm the plan with you. Nothing is built until you say go ahead.',
      'Maya writes the spec for ' + subject + ' from your words only, with unknowns named.',
      'Aria and Leo set the screens, layout, and phone sizes 390 and 320.',
      (ARCHETYPE_PLAN[orderArchetype(order)] ? ARCHETYPE_PLAN[orderArchetype(order)].build : (/\b(add|edit|delete|record|notes?|todo|tracker|inventory|journal|ledger)\b/i.test(text(order)) ? 'Finn builds the real working app with add, edit, delete, and saved records.' : 'Finn builds the real working app for the checklist below.')),
      'Devon checks the exact build. You test that same version in the Testing Room.',
      'You approve that exact version. Download then returns those exact ZIP bytes. APK stays locked until the Android build service returns a matching signed package.'
    ];
  }

  function assemblePlan(order) {
    var questions = materialQuestions(order);
    var steps = planSteps(order);
    var checklist = featureChecklist(order);
    var projectName = inferSubject(order);
    var summary = 'Here is the plan for ' + projectName + '. I will not start building until you say go ahead.';
    var lines = [summary, '', 'Questions:'];
    questions.forEach(function (q, i) { lines.push((i + 1) + '. ' + q); });
    lines.push('', 'Feature checklist:');
    checklist.forEach(function (item, i) { lines.push((i + 1) + '. ' + item); });
    lines.push('', 'Plan:');
    steps.forEach(function (s, i) { lines.push((i + 1) + '. ' + s); });
    lines.push('', 'What I can do now: plan, then build, test, and prepare the ZIP after you approve.');
    lines.push('What needs your OK: this plan, then the finished app in Decisions / Testing Room.');
    lines.push('What is blocked: a signed Android APK until the private Android build service returns a package whose hash matches this approved release.');
    lines.push('', 'Your decision is needed. Reply go ahead to start, or tell me what to change.');
    return {
      ok: questions.length >= 1 && steps.length >= 2,
      summary: summary,
      questions: questions,
      steps: steps,
      checklist: checklist,
      projectName: projectName,
      text: lines.join('\n')
    };
  }

  function htmlToText(html) {
    var s = text(html);
    s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ');
    s = s.replace(/<\/(p|div|li|h[1-6]|section|article|tr|header|footer)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '- ');
    s = s.replace(/<[^>]*>/g, '');
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function readableDelivery(content) {
    var s = text(content);
    if (!s.trim()) return 'This delivery has no readable text yet.';
    if (s.indexOf('<<<FILE ') === -1) {
      var plain = /<\/?[a-z][\s\S]*>/i.test(s) ? htmlToText(s) : s.trim();
      return plain || htmlToText(s) || s.trim();
    }
    var chunks = s.split(/<<<FILE ([^>]+)>>>/);
    var out = [];
    for (var i = 1; i < chunks.length; i += 2) {
      var name = chunks[i];
      var body = text(chunks[i + 1] || '').replace(/<<<\s*END[^>]*>>>[\s\S]*$/, '').trim();
      out.push(name + '\n' + (/\.(html?|xml)$/i.test(name) ? htmlToText(body) : body));
    }
    return out.length ? out.join('\n\n') : htmlToText(s);
  }

  function deliveryReadableForDecision(rev) {
    if (!rev || !rev.content) return false;
    return rev.status !== 'rejected';
  }

  var BUYER_FEED_KINDS = { order: 1, plan: 1, delivery: 1, decision: 1, blocker: 1, report: 1 };

  function buyerFeedEvents(events) {
    return (events || []).filter(function (e) {
      if (!e) return false;
      if (BUYER_FEED_KINDS[e.kind]) return true;
      if (e.kind === 'plan-executing' && /waiting for your go-ahead|Plan presented/i.test(text(e.text))) return true;
      return false;
    });
  }

  function looksLikeInternalNoise(line) {
    return /\b(Gemini 503|REFUSED ORDER|NVIDIA|test-mode-|sha-?256|dispatch board|ran clean|Operator receipt)\b/i.test(text(line));
  }

  function licenseTodayLocal(now) {
    var d = now ? new Date(now) : new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function staleLicenseState(raw) {
    if (!raw) return { stale: false, reason: '' };
    var lic;
    try { lic = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) {
      return { stale: true, reason: 'The saved license record in this browser is damaged. Reset it, then paste your key again. You do not need to buy again.' };
    }
    if (!lic || typeof lic !== 'object') {
      return { stale: true, reason: 'The saved license record in this browser is not usable. Reset it, then paste your key again.' };
    }
    if (lic.deactivated) return { stale: false, reason: '' };
    if (lic.key && typeof lic.key === 'string' && lic.key !== lic.key.trim()) {
      return { stale: true, reason: 'The saved license key has extra spaces or damage. Reset the saved license, then paste the key from your email.' };
    }
    return { stale: false, reason: '' };
  }

  function apkLockReason(opts) {
    opts = opts || {};
    if (!opts.approved) return 'APK stays locked until you approve this exact version.';
    if (opts.devonPass === false) return 'APK stays locked until Devon PASS on this exact version.';
    if (!opts.zipSha256 && opts.zipSha256 !== undefined) return 'APK stays locked until the approved ZIP hash is recorded.';
    return '';
  }

  function apkHumanError(code, detail) {
    var map = {
      APK_BUILD_DISABLED: 'Signed Android APK builds are turned off right now. ZIP download still works.',
      APK_BUILD_NOT_WIRED: 'The Android build service is not connected yet. ZIP download still works.',
      DEVON_PASS_REQUIRED: 'Devon must PASS this exact version before an APK can be built.',
      MANIFEST_DRIFT: 'The stored files no longer match the approved version. Rebuild and approve again.',
      DIGEST_REQUIRED: 'APK download must name the approved version.',
      RATE_LIMITED: 'Too many Android APK builds today. Try again later. ZIP download still works.',
      OWNER_AUTH_REQUIRED: 'Sign in to this workspace before downloading the APK.',
      APK_NOT_RELEASE: 'Only a release-signed Android APK can be downloaded.',
      APK_HASH_MISMATCH: 'The APK bytes did not match the verified build. Nothing was saved.',
      APK_BUILD_FAILED: 'The signed Android build did not finish. ZIP download still works.',
      APK_NOT_READY: 'The signed Android APK is still building.',
      SECRET_SCAN_FAILED: 'This version did not pass the secret scan, so no APK was built.'
    };
    if (code && map[code]) return map[code];
    if (detail) return String(detail);
    if (code) return 'APK locked: ' + code;
    return 'APK could not be downloaded. ZIP download still works.';
  }

  function apkProgressCopy(status) {
    if (status === 'ready') return 'Signed Android APK is ready.';
    if (status === 'failed') return 'The signed Android build failed.';
    return 'Building signed Android APK…';
  }

  function apkButtonState(opts) {
    opts = opts || {};
    var reason = apkLockReason({
      approved: !!opts.approved,
      devonPass: opts.devonPass,
      zipSha256: opts.zipSha256
    });
    if (opts.building) {
      return { disabled: true, label: 'Building APK…', reason: apkProgressCopy(opts.status || 'building'), phase: 'building' };
    }
    if (reason) return { disabled: true, label: 'Download APK', reason: reason, phase: 'locked' };
    if (opts.ready) return { disabled: false, label: 'Download APK', reason: 'Signed Android APK ready for this approved version.', phase: 'ready' };
    return { disabled: false, label: 'Download APK', reason: 'Build a signed Android APK from this exact approved version.', phase: 'idle' };
  }

  function shouldPresentPlan(order, pendingPlan) {
    if (pendingPlan && pendingPlan.plan && isGoAhead(order)) return false;
    if (pendingPlan && pendingPlan.plan && !isBuildLike(order) && !wantsPlanFirst(order)) return false;
    return isBuildLike(order) || wantsPlanFirst(order);
  }

  function shouldExecuteApprovedPlan(order, pendingPlan) {
    return !!(pendingPlan && pendingPlan.plan && isGoAhead(order));
  }

  var api = {
    wantsPlanFirst: wantsPlanFirst,
    isGoAhead: isGoAhead,
    isStatusQuestion: isStatusQuestion,
    isBuildLike: isBuildLike,
    boardCounts: boardCounts,
    boardCountLine: boardCountLine,
    statusAnswer: statusAnswer,
    assemblePlan: assemblePlan,
    inferSubject: inferSubject,
    featureChecklist: featureChecklist,
    orderArchetype: orderArchetype,
    readableDelivery: readableDelivery,
    deliveryReadableForDecision: deliveryReadableForDecision,
    buyerFeedEvents: buyerFeedEvents,
    looksLikeInternalNoise: looksLikeInternalNoise,
    licenseTodayLocal: licenseTodayLocal,
    staleLicenseState: staleLicenseState,
    apkLockReason: apkLockReason,
    apkHumanError: apkHumanError,
    apkProgressCopy: apkProgressCopy,
    apkButtonState: apkButtonState,
    shouldPresentPlan: shouldPresentPlan,
    shouldExecuteApprovedPlan: shouldExecuteApprovedPlan
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DirectorLoop = api;

  if (typeof document === 'undefined') return;

  function currentState() {
    var state = { tasks: [], reviews: [], pendingPlan: null };
    try {
      if (root.iDirector && root.iDirector.getState) state = root.iDirector.getState() || state;
    } catch (e) {}
    try {
      if (!state.tasks) {
        var stored = JSON.parse(localStorage.getItem('idirector-app-state-v1') || 'null');
        if (stored) state = stored;
      }
    } catch (e2) {}
    try {
      if (typeof root.appState !== 'undefined' && root.appState && root.appState.pendingPlan)
        state.pendingPlan = root.appState.pendingPlan;
      else if (typeof appState !== 'undefined' && appState && appState.pendingPlan)
        state.pendingPlan = appState.pendingPlan;
      else if (root.__loadPendingPlan) state.pendingPlan = root.__loadPendingPlan();
      else {
        var p = JSON.parse(localStorage.getItem('idirector-pending-plan-v1') || 'null');
        if (p && p.plan) state.pendingPlan = p;
      }
    } catch (e3) {}
    return state;
  }

  function ensureHomeChrome() {
    var copy = document.querySelector('#tab-surface .sx-stage-copy');
    if (copy && !document.getElementById('home-hero-promise')) {
      var hero = document.createElement('p');
      hero.id = 'home-hero-promise';
      hero.className = 'sx-sub';
      hero.textContent = 'Describe the app in ordinary words. I will ask only what matters, show a plan, and wait for your go-ahead. You test the real app here, then download the exact approved ZIP.';
      var h2 = copy.querySelector('.sx-h2');
      if (h2 && h2.nextSibling) copy.insertBefore(hero, h2.nextSibling);
      else copy.insertBefore(hero, copy.firstChild);
    }
    if (copy && !document.getElementById('home-decision-banner')) {
      var ban = document.createElement('div');
      ban.id = 'home-decision-banner';
      ban.setAttribute('role', 'status');
      ban.style.cssText = 'display:none;margin:10px 0;padding:10px 12px;border-radius:12px;background:#3b2a0a;color:#FFB868;font-size:13px;font-weight:700';
      copy.appendChild(ban);
    }
    var dock = document.querySelector('#tab-surface .sx-composer-row');
    if (dock && !document.getElementById('home-stop-btn')) {
      var stop = document.createElement('button');
      stop.id = 'home-stop-btn';
      stop.type = 'button';
      stop.textContent = 'Stop';
      stop.title = 'Stop queued and running work';
      stop.style.cssText = 'display:none;min-height:44px;padding:8px 14px;border:0;border-radius:12px;background:#b91c1c;color:#fff;font-weight:700;cursor:pointer';
      stop.onclick = function () {
        if (typeof root.submitSurfaceOrder === 'function') {
          var input = document.getElementById('surface-director-input');
          if (input) { input.value = 'stop all'; root.submitSurfaceOrder(); }
        } else if (root.__stopDispatches) {
          root.__stopDispatches('stop all');
        }
      };
      dock.appendChild(stop);
    }
  }

  function refreshHomeChrome() {
    ensureHomeChrome();
    var state = currentState();
    var counts = boardCounts(state);
    var pending = 0;
    try {
      if (typeof root.__decisionCounts === 'function') pending = root.__decisionCounts().total || 0;
      else pending = ((state.reviews || []).filter(function (r) { return r && (r.status || 'pending') === 'pending'; })).length;
    } catch (e) {}
    var ban = document.getElementById('home-decision-banner');
    if (ban) {
      if (pending > 0) {
        ban.style.display = 'block';
        ban.textContent = 'Your decision is needed. ' + pending + ' item' + (pending === 1 ? '' : 's') + ' waiting in Decisions.';
      } else if (state.pendingPlan && state.pendingPlan.plan) {
        ban.style.display = 'block';
        ban.textContent = 'Your decision is needed. A plan is waiting for your go-ahead. Reply “go ahead” to start, or tell me what to change.';
      } else {
        ban.style.display = 'none';
        ban.textContent = '';
      }
    }
    var stop = document.getElementById('home-stop-btn');
    if (stop) stop.style.display = (counts.queued + counts.working) > 0 ? 'inline-flex' : 'none';
    try {
      var room = document.getElementById('tab-testing-room');
      var ws = root.IDirectorWorkspace && root.IDirectorWorkspace._state;
      if (room && !room.classList.contains('hidden') && ws && ws.workspace && !ws.rejected) {
        var frame = document.querySelector('#ws-frame iframe');
        if (!frame && root.IDirectorWorkspace.reloadPreview) root.IDirectorWorkspace.reloadPreview();
      }
    } catch (eRoom) {}
    try {
      var raw = localStorage.getItem('idirector-license-v1');
      var stale = staleLicenseState(raw);
      var note = document.getElementById('license-stale-reset');
      if (stale.stale) {
        if (!note) {
          note = document.createElement('div');
          note.id = 'license-stale-reset';
          note.style.cssText = 'margin:10px 0;padding:10px 12px;border-radius:12px;background:#3f1d1d;color:#fecaca;font-size:13px';
          var host = document.getElementById('tab-settings') || document.body;
          host.insertBefore(note, host.firstChild);
        }
        note.innerHTML = '';
        var p = document.createElement('p');
        p.textContent = stale.reason;
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = 'Reset saved license';
        b.style.cssText = 'margin-top:8px;min-height:44px;padding:8px 12px;border:0;border-radius:10px;background:#f59e0b;color:#111;font-weight:700;cursor:pointer';
        b.onclick = function () {
          try { localStorage.removeItem('idirector-license-v1'); } catch (e) {}
          try { if (root.BrainVault && BrainVault.clear) BrainVault.clear('LICENSE_KEY', 'Operator'); } catch (e2) {}
          note.remove();
          try { if (root.goToLicenseEntry) root.goToLicenseEntry(); } catch (e3) {}
        };
        note.appendChild(p);
        note.appendChild(b);
      } else if (note) note.remove();
    } catch (e4) {}
  }

  root.__directorLoopRefresh = refreshHomeChrome;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refreshHomeChrome);
  else refreshHomeChrome();
  setInterval(refreshHomeChrome, 1500);
})(typeof window !== 'undefined' ? window : globalThis);
