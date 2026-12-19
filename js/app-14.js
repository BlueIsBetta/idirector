/* Dispatch watchdog (Dec 11, 2026 merge — creator Billy Fouts).
   Live failure: Finn sat Working, Maya/Devon sat Queued, counters
   frozen; Operator "diagnosis" only added a Done card. Root causes:
   sequential queue pump awaited one hung brain call forever, no
   dispatch lease/deadline, no stale-working recovery evidence.
   This module: lease evidence, watchdog tick (deadline / stale
   heartbeat / stale reload), requeue-once-then-block with a ruled
   structured review per action, pending-review ruling, and an
   Operator diagnose that actually reclaims + pumps + reports
   counters. Parallel per-seat pump lives in the core patch.
   Bench may shrink timings via window.__IDIRECTOR_WATCHDOG_CONFIG. */
(function () {
    'use strict';
    var DEFAULTS = {
        timeoutMs: 150000,        /* prose/general dispatch lease */
        buildTimeoutMs: 300000,   /* build dispatch lease (retries incl.) */
        landingBuildTimeoutMs: 720000, /* Finn chunked landing build: per-file calls index/css/js, per-leg caps + reserved Gemini inside */
        chunkedBuildTimeoutMs: 480000, /* saved-state chunked build lease: per-provider timeouts + per-file chunks inside it */
        heartbeatStaleMs: 45000,  /* no heartbeat this long = stale */
        diagnoseStaleMs: 60000,   /* Director diagnose may reclaim after this age */
        maxRequeues: 1,           /* watchdog requeues once, then blocks */
        requeueDelayMs: 5000,     /* backoff before requeued task restarts */
        tickMs: 5000
    };
    function cfg() {
        var c = Object.assign({}, DEFAULTS, window.__IDIRECTOR_WATCHDOG_CONFIG || {});
        if (window.__IDIRECTOR_DISPATCH_TIMEOUT_MS) { c.timeoutMs = window.__IDIRECTOR_DISPATCH_TIMEOUT_MS; c.buildTimeoutMs = window.__IDIRECTOR_DISPATCH_TIMEOUT_MS; }
        return c;
    }
    function readOnlyTab() {
        try {
            if (window.__singleTabLock && window.__singleTabLock.isLocked()) return true;
        } catch (e) {}
        return /READ-ONLY/.test((document.getElementById('single-tab-banner') || {}).textContent || '');
    }
    function counters() {
        var c = { queued: 0, working: 0, blocked: 0, done: 0, pendingReviews: 0 };
        (appState.tasks || []).forEach(function (t) { if (t && !t.archived && c[t.status] !== undefined) c[t.status]++; });
        (appState.reviews || []).forEach(function (r) { if (r && r.status === 'pending') c.pendingReviews++; });
        return c;
    }
    function fmt(c) {
        return c.queued + ' queued · ' + c.working + ' working · ' + c.blocked + ' blocked · ' + c.done + ' done · ' + c.pendingReviews + ' pending review(s)';
    }
    var reviewSeq = 0;
    /* Ruled structured review for every watchdog action — never left
       pending, never a fake delivery approval. Deduped per lease+action. */
    function watchdogReview(task, action, reason, leaseId) {
        var key = String(task.id) + ':' + String(leaseId || '') + ':' + action;
        var existing = (appState.reviews || []).find(function (r) { return r.watchdog && r.watchdog.key === key; });
        if (existing) return existing;
        var verdict = action === 'requeued'
            ? 'DENIED by Operator watchdog (HAS ERRORS) — dispatch lease expired, work requeued once'
            : 'DENIED by Operator watchdog (HAS ERRORS) — dispatch lease expired again, work blocked';
        var feedback = 'Verdict: ' + verdict + '\n' +
            'Works: watchdog detected the stall on lease/heartbeat evidence and acted without waiting; queued seats were pumped in parallel.\n' +
            'Improve: ' + reason + ' Seat ' + task.assignee + ' must return a terminal delivery inside its lease; no delivery from the expired lease is accepted.';
        var rev = {
            id: Date.now() + (++reviewSeq),
            title: task.title + ' — watchdog ' + action,
            author: 'Operator',
            summary: reason,
            content: feedback,
            status: 'rejected',
            feedback: feedback,
            deliveryKind: 'prose',
            verified: false,
            checkErrors: [reason],
            shapeError: null,
            bundle: null,
            runEvidence: null,
            providerReceipt: null,
            watchdog: { key: key, action: action, taskId: task.id, seat: task.assignee, leaseId: leaseId || null, attempt: task.watchdogAttempts || 0, at: new Date().toISOString() },
            operatorRuling: { verdict: 'denied', kind: 'watchdog', checks: [{ id: 'lease', label: 'Dispatch finished inside its lease', pass: false, detail: reason }], regressions: [], feedback: feedback, at: new Date().toISOString() }
        };
        appState.reviews.unshift(rev);
        if (window.logFeed) logFeed('decision', 'Operator', 'Watchdog ' + action + ': "' + task.title + '" — ' + feedback, task.id, rev.id);
        return rev;
    }
    /* Requeue once, then block. Supersedes the expired lease so a late
       brain reply can never overwrite the watchdog terminal state. */
    function actOnStale(task, reason, opts) {
        opts = opts || {};
        var c = cfg();
        var leaseId = (task.lease && task.lease.id) || task._activeLeaseId || ('legacy-' + task.id);
        task._supersededLeases = task._supersededLeases || {};
        task._supersededLeases[leaseId] = Date.now();
        task.watchdogAttempts = (task.watchdogAttempts || 0) + 1;
        task.lastWatchdog = { reason: reason, leaseId: leaseId, attempt: task.watchdogAttempts, at: new Date().toISOString(), forced: !!opts.forced };
        try { var __hb3 = JSON.parse(localStorage.getItem('idirector-heartbeats-v1') || '{}');
            if (__hb3[String(task.id)] && __hb3[String(task.id)].leaseId === leaseId) {
                delete __hb3[String(task.id)];
                localStorage.setItem('idirector-heartbeats-v1', JSON.stringify(__hb3)); } } catch (e) {}
        task._activeLeaseId = null;
        task._executorClaimed = false;
        task.lease = null;
        task.heartbeatAt = null;
        task.deadlineAt = null;
        task._running = false;
        task._dispatchClaimed = false;
        var action;
        if (task.watchdogAttempts <= c.maxRequeues && !(task.landingChain && task.planRole === 'build')) {
            action = 'requeued';
            task.status = 'queued';
            task.notBefore = Date.now() + c.requeueDelayMs;
            task.error = 'Watchdog requeued (attempt ' + task.watchdogAttempts + '): ' + reason;
        } else {
            action = 'blocked';
            task.status = 'blocked';
            task.notBefore = null;
            task.error = 'Watchdog blocked after ' + task.watchdogAttempts + ' lease expiries: ' + reason;
            task.escalation = 'ESCALATION — watchdog blocked "' + task.title + '" (' + task.assignee + ') after repeated lease expiry. Exact reason: ' + reason + ' No approved delivery exists from the expired leases. Director decision needed: change the order, the route, or the seat.';
        }
        var rev = watchdogReview(task, action, reason, leaseId);
        logActivity('Watchdog ' + action + ' dispatch "' + task.title + '" (' + task.assignee + '): ' + reason, 'error');
        if (window.logFeed) logFeed(action === 'blocked' ? 'blocker' : 'retry', 'Operator', 'Watchdog ' + action + ' "' + task.title + '" — ' + reason, task.id, rev.id);
        try { renderDispatchBoard(); } catch (e) {}
        try { renderReviews(); } catch (e) {}
        return { taskId: task.id, title: task.title, seat: task.assignee, action: action, reason: reason, reviewId: rev.id };
    }
    function taskAgeMs(task, now) {
        var started = (task.lease && task.lease.startedAt) || task.startedAt || task.id || now;
        return now - started;
    }
    function persistedBeat(task) {
        try {
            var m = JSON.parse(localStorage.getItem('idirector-heartbeats-v1') || '{}');
            var e = m[String(task.id)];
            if (e && e.at && (!task.lease || e.leaseId === task.lease.id ||
                (e.executor && e.deadlineAt && e.deadlineAt > Date.now()))) return e.at;
        } catch (e) {}
        return null;
    }
    function staleReason(task, now, forced) {
        var c = cfg();
        var deadline = (task.lease && task.lease.deadlineAt) || task.deadlineAt || null;
        var beat = Math.max((task.lease && task.lease.heartbeatAt) || 0,
            task.heartbeatAt || 0, persistedBeat(task) || 0) || null;
        var age = taskAgeMs(task, now);
        /* True stall only (Dec 11 heartbeat merge): the deadline is
           the hard bound. A stale-looking beat while this tab's
           executor is running — brain/provider call in flight,
           fallback, or per-file chunks — is timer throttling, not
           a stall: renew the beat and leave the dispatch alone. */
        var executorLive = !!(task._running || (task._brainInFlight || 0) > 0);
        var persistedExecutor = false;
        try { var __pm = JSON.parse(localStorage.getItem('idirector-heartbeats-v1') || '{}');
          var __pe = __pm[String(task.id)];
          persistedExecutor = !!(__pe && __pe.executor &&
            ((__pe.deadlineAt && __pe.deadlineAt > now) ||
             (task.lease && __pe.leaseId === task.lease.id)));
        } catch (e) {}
        if (deadline && now > deadline) return 'Lease deadline passed (' + Math.round((now - deadline) / 1000) + 's overdue, seat ' + task.assignee + ', no terminal delivery).';
        if (beat && (now - beat) > c.heartbeatStaleMs && age > c.heartbeatStaleMs) {
            if (executorLive || persistedExecutor) {
                task.heartbeatAt = now;
                if (task.lease) task.lease.heartbeatAt = now;
                try {
                    var m2 = JSON.parse(localStorage.getItem('idirector-heartbeats-v1') || '{}');
                    var __prev = m2[String(task.id)] || {};
                    m2[String(task.id)] = { leaseId: __prev.leaseId || (task.lease ? task.lease.id : null),
                        at: now, deadlineAt: deadline || __prev.deadlineAt || null,
                        executor: true, brainInFlight: Math.max(__prev.brainInFlight || 0, task._brainInFlight || 0) };
                    localStorage.setItem('idirector-heartbeats-v1', JSON.stringify(m2));
                } catch (e) {}
                return null;
            }
            return 'Heartbeat stale for ' + Math.round((now - beat) / 1000) + 's (seat ' + task.assignee + ', no terminal delivery).';
        }
        if (!task.lease && !beat && age > c.timeoutMs && !executorLive) return 'Working with no lease/heartbeat for ' + Math.round(age / 1000) + 's (legacy or reloaded state, seat ' + task.assignee + ').';
        if (forced && age > c.diagnoseStaleMs && !executorLive) return 'Director-ordered diagnosis: working ' + Math.round(age / 1000) + 's with no terminal delivery (seat ' + task.assignee + '); lease reclaimed.';
        return null;
    }
    function rulePendingReviews(actions) {
        (appState.reviews || []).filter(function (r) { return r.status === 'pending'; }).forEach(function (rev) {
            var task = (appState.tasks || []).find(function (t) { return t.title === rev.title && t.assignee === rev.author; }) || null;
            try {
                operatorAutoRuleReview(rev, task);
                if (rev.status !== 'pending') actions.push({ action: 'ruled-review', title: rev.title, seat: rev.author, verdict: rev.status, reviewId: rev.id });
            } catch (e) {
                logActivity('Watchdog could not rule pending review "' + rev.title + '": ' + (e && e.message ? e.message : e), 'error');
            }
        });
    }
    var ticking = false;
    function tick(opts) {
        opts = opts || {};
        if (ticking || readOnlyTab()) return { actions: [], counters: counters(), skipped: readOnlyTab() ? 'read-only tab' : 'already ticking' };
        ticking = true;
        var actions = [];
        try {
            var now = Date.now();
            (appState.tasks || []).slice().forEach(function (task) {
                if (!task || task.archived) return;
                if (task.status === 'working') {
                    var reason = staleReason(task, now, !!opts.forced);
                    if (reason) actions.push(actOnStale(task, reason, opts));
                } else if (task.status === 'queued' && task._recoveredStale) {
                    var r2 = task._recoveredStale;
                    delete task._recoveredStale;
                    actions.push(actOnStale(task, typeof r2 === 'string' ? r2 : 'Stale working dispatch recovered on reload with an expired lease/heartbeat.', opts));
                }
            });
            rulePendingReviews(actions);
            var eligible = (appState.tasks || []).some(function (t) {
                return t && !t.archived && t.status === 'queued' && !t._running && !t._dispatchClaimed && !(t.notBefore && t.notBefore > Date.now());
            });
            if (eligible && typeof window.pumpQueuedDispatches === 'function') {
                var started = window.pumpQueuedDispatches();
                if (started && started.length) actions.push({ action: 'pumped', started: started });
            }
        } catch (e) {
            try { logActivity('Watchdog tick failed: ' + (e && e.message ? e.message : e), 'error'); } catch (e2) {}
        }
        ticking = false;
        return { actions: actions, counters: counters() };
    }
    /* Operator diagnosis = actual action: reclaim stale leases, rule
       pending reviews, pump queued seats in parallel, report counters
       before/after. Never creates a diagnosis dispatch card. */
    function diagnose(order) {
        var before = counters();
        var result = tick({ forced: true });
        var after = counters();
        var lines = result.actions.map(function (a) {
            if (a.action === 'pumped') return 'pumped queued dispatch(es) ' + a.started.join(', ') + ' in parallel (one per seat)';
            if (a.action === 'ruled-review') return 'ruled pending review "' + a.title + '" ' + a.verdict + ' with structured feedback';
            return a.action + ' "' + a.title + '" (' + a.seat + ') — ' + a.reason;
        });
        var report = 'Verdict: ' + (lines.length ? 'ADVANCED on evidence' : 'NO STALE LEASE FOUND — queue pumped, nothing reclaimed') +
            '\nWorks: ' + (lines.length ? lines.join('; ') + '.' : 'No working dispatch exceeded its lease/heartbeat; queued work was pumped and pending reviews ruled.') +
            '\nImprove: board ' + fmt(before) + ' → ' + fmt(after) + '. Any seat that misses its next lease is requeued once, then blocked with a structured review — never left sitting.';
        logActivity('Operator diagnosis acted: ' + report.replace(/\n/g, ' '), lines.length ? 'info' : 'success');
        if (window.logFeed) logFeed('decision', 'Operator', 'Diagnosis acted on "' + String(order || '').slice(0, 120) + '": ' + report, null, null);
        try { renderDispatchBoard(); } catch (e) {}
        try { renderReviews(); } catch (e) {}
        return { before: before, after: after, actions: result.actions, report: report };
    }
    window.__watchdogTimeout = function (task, leaseId, err) {
        return actOnStale(task, (err && err.message ? err.message : 'Dispatch lease timed out.'), {});
    };
    window.__watchdogReview = watchdogReview;
    window.__operatorDiagnoseAndAdvance = diagnose;
    window.DispatchWatchdog = { tick: tick, diagnose: diagnose, actOnStale: actOnStale, counters: counters, config: cfg, staleReason: staleReason };
    function boot() {
        /* Retry across the single-tab lease promotion window: a
           reloaded tab may start read-only, then become primary. */
        [1000, 3000, 6000, 10000].forEach(function (ms) { setTimeout(function () { tick({}); }, ms); });
        setInterval(function () { tick({}); }, cfg().tickMs);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) tick({}); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();

