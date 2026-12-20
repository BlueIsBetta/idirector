    // ============================================================
    // v2.37 UNIFIED WORKSPACE + CROSS-INSTANCE COORDINATION
    // (Bootstrap build, ordered by the Director Dec 9, 2026.)
    //
    // Coordination honesty: a claim record in shared storage is NOT
    // mutual exclusion. The only mechanism treated as mutual
    // exclusion here is the Web Locks API. Every writer/claimant
    // participates: runTool's save_memory (via runToolGuarded) and
    // the Memory box saves take lock 'idirector-memory'; dispatch
    // claims take lock 'idirector-claims'. A lock prevents
    // concurrent execution; it does NOT prove exactly-once
    // execution after a crash, and no such claim is made.
    // Where Web Locks are unavailable, cross-instance work FAILS
    // CLOSED behind a presence gate (see __memoryGateClosed).
    // ============================================================
    window.__settingsGroup = { office: 1, operator: 1, dispatch: 1, chat: 1, team: 1, reviews: 1, recurring: 1, brain: 1, memory: 1, channels: 1, activity: 1, model: 1, agentfs: 1 };

    function __esc237(s) {
        if (typeof esc === 'function') return esc(s);
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function __locksAvailable() { return !!(navigator.locks && navigator.locks.request); }

    // ---------- Instance identity + presence ----------
    var __instanceId = null;
    function __getInstanceId() {
        if (__instanceId) return __instanceId;
        try {
            __instanceId = sessionStorage.getItem('idirector-instance-v1');
            if (!__instanceId) { __instanceId = 'win-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8); sessionStorage.setItem('idirector-instance-v1', __instanceId); }
        } catch (e) { __instanceId = 'win-' + Math.random().toString(36).slice(2, 8); }
        return __instanceId;
    }
    var __soleSince = null;
    function __presenceBeat() {
        try {
            var now = Date.now();
            var reg = {};
            try { reg = JSON.parse(localStorage.getItem('idirector-presence-v1') || '{}'); if (!reg || typeof reg !== 'object') reg = {}; } catch (e) { reg = {}; }
            reg[__getInstanceId()] = now;
            Object.keys(reg).forEach(function (k) { if (now - reg[k] > 6000) delete reg[k]; });
            localStorage.setItem('idirector-presence-v1', JSON.stringify(reg));
            var others = Object.keys(reg).some(function (k) { return k !== __getInstanceId(); });
            if (others) __soleSince = null; else if (!__soleSince) __soleSince = now;
        } catch (e) {}
    }
    function __otherInstancePresent() {
        try {
            var reg = JSON.parse(localStorage.getItem('idirector-presence-v1') || '{}');
            var now = Date.now();
            return Object.keys(reg).some(function (k) { return k !== __getInstanceId() && (now - reg[k]) <= 6000; });
        } catch (e) { return false; }
    }
    // Fail-closed gate for browsers without Web Locks: cross-instance
    // work is allowed only when this window has observed itself as the
    // sole live instance continuously for 6 seconds.
    window.__memoryGateClosed = function () {
        if (__locksAvailable()) return false;
        if (!__otherInstancePresent() && __soleSince && (Date.now() - __soleSince) >= 6000) return false;
        return true;
    };

    // ---------- Dispatch claims (cross-instance) ----------
    function __readClaims() { try { var c = JSON.parse(localStorage.getItem('idirector-claims-v1') || '{}'); return (c && typeof c === 'object') ? c : {}; } catch (e) { return {}; } }
    function __writeClaims(c) { try { localStorage.setItem('idirector-claims-v1', JSON.stringify(c)); } catch (e) {} }
    var __heartbeats = {};
    var __claimLostSet = {};
    var __skipLogAt = {};
    window.__claimLost = function (task) { return !!__claimLostSet[task.id]; };
    window.__claimTask = async function (task) {
        if (!task.opId) task.opId = 'op-legacy-' + task.id;
        var my = __getInstanceId();
        if (!__locksAvailable()) {
            if (window.__memoryGateClosed()) {
                logActivity('Dispatch "' + task.title + '" not started in this window: another iDIRECTOR window is open (or this window has not yet established it is alone) and this browser cannot coordinate windows. Close the other window or let it run the work.', 'error');
                return { ok: false };
            }
            return { ok: true, mode: 'sole' };
        }
        var res = await navigator.locks.request('idirector-claims', function () {
            var claims = __readClaims();
            var now = Date.now();
            var c = claims[task.id];
            if (c && c.instance !== my && ((now - (c.beat || 0)) < 25000 ||
                (c.deadlineAt && c.deadlineAt > now))) return { ok: false };
            var took = !!(c && c.instance !== my);
            claims[task.id] = { instance: my, opId: task.opId, at: now, beat: now };
            __writeClaims(claims);
            return { ok: true, took: took };
        });
        if (!res.ok) {
            var last = __skipLogAt[task.id] || 0;
            if (Date.now() - last > 60000) {
                __skipLogAt[task.id] = Date.now();
                logActivity('Dispatch "' + task.title + '" is already being worked on in another tab of this app — this tab is watching so the work is not duplicated.', 'info');
                if (window.logFeed) logFeed('system', 'iDIRECTOR', '"' + task.title + '" is already being worked on in another tab of this app — this tab is watching so the work is not duplicated.', task.id, null);
            }
            return res;
        }
        if (res.took) {
            logActivity('Took over dispatch "' + task.title + '" — the window that held it went silent.', 'info');
            if (window.logFeed) logFeed('system', 'iDIRECTOR', 'Took over "' + task.title + '" — the window that held it went silent.', task.id, null);
        }
        __heartbeats[task.id] = setInterval(function () {
            navigator.locks.request('idirector-claims', function () {
                var claims = __readClaims();
                var c = claims[task.id];
                if (!c || c.instance !== my) { __claimLostSet[task.id] = true; clearInterval(__heartbeats[task.id]); return; }
                c.beat = Date.now();
                __writeClaims(claims);
            });
        }, 5000);
        return res;
    };
    var __claimBeatAt = {};
    window.__beatClaim = function (task) {
        var now = Date.now();
        if (now - (__claimBeatAt[task.id] || 0) < 4000) return;
        __claimBeatAt[task.id] = now;
        try { var claims = __readClaims(); var c = claims[task.id];
            if (c && c.instance === __getInstanceId()) {
                c.beat = now; if (task.deadlineAt) c.deadlineAt = task.deadlineAt;
                __writeClaims(claims); } } catch (e) {}
    };
    window.__releaseClaim = function (task) {
        if (__heartbeats[task.id]) { clearInterval(__heartbeats[task.id]); delete __heartbeats[task.id]; }
        if (!__locksAvailable()) return;
        var my = __getInstanceId();
        navigator.locks.request('idirector-claims', function () {
            var claims = __readClaims();
            if (claims[task.id] && claims[task.id].instance === my) { delete claims[task.id]; __writeClaims(claims); }
        });
    };

    // ---------- Guarded tool runner ----------
    // save_memory runs inside the 'idirector-memory' lock with the
    // task's operation id in scope, so the check-append-record
    // sequence in runTool is mutually exclusive across windows.
    window.runToolGuarded = async function (tool, task) {
        if (tool && tool.tool === 'save_memory') {
            if (!__locksAvailable() && window.__memoryGateClosed()) {
                return 'save failed: another iDIRECTOR window is open and this browser cannot coordinate windows — close the other window or save from it.';
            }
            var run = function () {
                window.__currentTaskOpId = (task && task.opId) ? task.opId : null;
                try { return runTool(tool); } finally { window.__currentTaskOpId = null; }
            };
            if (__locksAvailable()) return navigator.locks.request('idirector-memory', run);
            return run();
        }
        return runTool(tool);
    };

    // ---------- Project feed ----------
    function __feedRead() { try { var f = JSON.parse(localStorage.getItem('idirector-feed-v1') || '[]'); return Array.isArray(f) ? f : []; } catch (e) { return []; } }
    function logFeed(kind, actor, text, taskId, reviewId) {
        // v2.47: feed events are the visible team record — write is
        // read-back verified and failure is logged loudly, never
        // swallowed; cap raised so retry/handoff events survive in
        // a long-lived profile (live v2.46 retry invisibility).
        var ev = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), ts: Date.now(), kind: kind, actor: actor || '', text: String(text == null ? '' : text), taskId: taskId || null, reviewId: reviewId || null };
        try {
            var f = __feedRead();
            f.push(ev);
            if (f.length > 1000) f = f.slice(-1000);
            localStorage.setItem('idirector-feed-v1', JSON.stringify(f));
            var back = __feedRead();
            if (!back.some(function (e) { return e.id === ev.id; })) throw new Error('feed write read-back missing');
        } catch (e) {
            try { if (window.logActivity) window.logActivity('Feed event could not be persisted (' + kind + '): ' + (e && e.message ? e.message : e), 'error'); } catch (e2) {}
        }
        renderLiveViews();
        return ev;
    }
    window.logFeed = logFeed;
    function __loadPendingPlan() {
        if (appState.pendingPlan && appState.pendingPlan.plan) return appState.pendingPlan;
        try { var p = JSON.parse(localStorage.getItem('idirector-pending-plan-v1') || 'null'); if (p && p.plan) { appState.pendingPlan = p; return p; } } catch (e) {}
        return null;
    }
    function __storePendingPlan() {
        try { if (appState.pendingPlan) localStorage.setItem('idirector-pending-plan-v1', JSON.stringify(appState.pendingPlan)); else localStorage.removeItem('idirector-pending-plan-v1'); } catch (e) {}
    }
    window.__loadPendingPlan = __loadPendingPlan;
    window.__storePendingPlan = __storePendingPlan;
    // Clean v2.40: a newly presented plan REPLACES the old one in the
    // conversation - remove stored plan entries before posting the new
    // one, so plan stubs never stack. Other kinds are untouched.
    window.__removeFeedPlans = function () {
        try { var f = __feedRead().filter(function (e) { return e.kind !== 'plan'; }); localStorage.setItem('idirector-feed-v1', JSON.stringify(f)); } catch (e) {}
    };

    function __feedEvents() {
        var events = [];
        var feedTaskKinds = {};
        var feedReviewIds = {};
        __feedRead().forEach(function (e) {
            events.push(e);
            if (e.taskId) feedTaskKinds[e.taskId + ':' + e.kind] = 1;
            if (e.reviewId) feedReviewIds[e.reviewId] = 1;
        });
        (appState.tasks || []).forEach(function (t) {
            if (!feedTaskKinds[t.id + ':task']) {
                events.push({ ts: t.id, kind: 'task', actor: 'Operator', taskId: t.id, reviewId: null, text: 'Dispatch: "' + t.title + '" → ' + t.assignee + ' · ' + t.status + (t.error ? ' · ' + t.error : '') + (t.originalOrder ? '\nDirector\'s order (verbatim): "' + t.originalOrder + '"' : '') });
            }
        });
        (appState.reviews || []).forEach(function (r) {
            if (!feedReviewIds[r.id]) {
                events.push({ ts: r.id, kind: 'delivery', actor: r.author, taskId: null, reviewId: r.id, text: 'Delivery: "' + r.title + '" — ' + r.status + (r.status === 'pending' ? ' · awaiting your review' : '') + (r.verified === true ? ' · ran clean' : (r.verified === false ? ' · has errors' : '')) + (r.feedback ? '\nDirector\'s feedback: ' + r.feedback : '') });
            }
        });
        events.sort(function (a, b) { return a.ts - b.ts; });
        return events;
    }

    function renderProjectFeed() {
        var wrap = document.getElementById('project-feed');
        if (!wrap) return;
        renderDeliveryControls();
        var events = __feedEvents();
        var live = document.getElementById('project-liveness');
        if (live) {
            if (!events.length) live.textContent = 'Live — this view refreshes as work happens. No updates yet.';
            else live.textContent = (document.hidden ? 'This view refreshes when you return. ' : 'Live — this view refreshes as work happens. ') + 'Last update ' + new Date(events[events.length - 1].ts).toLocaleString() + '.';
        }
        var now = document.getElementById('project-now');
        if (now) {
            var active = (appState.tasks || []).filter(function (t) {
                if (t.status === 'queued' || t.status === 'working' || t.status === 'blocked') return true;
                if (t.status === 'done') return (appState.reviews || []).some(function (r) { return r.status === 'pending' && r.title === t.title && r.author === t.assignee; });
                return false;
            });
            if (!active.length) now.innerHTML = '';
            else {
                now.innerHTML = active.map(function (t) {
                    var lastTs = t.id;
                    events.forEach(function (e) { if (e.taskId === t.id && e.ts > lastTs) lastTs = e.ts; });
                    var stale = (t.status === 'working' && (Date.now() - lastTs) > 600000) ? '<div class="text-[11px] text-amber-300 mt-1">No update received since ' + new Date(lastTs).toLocaleString() + ' — that is all this view knows; it does not mean the work failed.</div>' : '';
                    var blocked = (t.status === 'blocked' && t.error) ? '<div class="text-[11px] text-red-300 mt-1">' + __esc237(t.error) + '</div>' : '';
                    var statusLabel = ({ queued: 'Queued', working: 'Working', blocked: 'Blocked', done: 'Done' })[t.status] || t.status;
                    var result = (t.status === 'done') ? '<div class="text-[11px] text-emerald-300 mt-1">Result ready — it is waiting for your OK. <button onclick="switchTab(\'decisions\')" class="underline text-indigo-300">Go to Decisions</button></div>' : '';
                    return '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4"><div class="flex items-center justify-between mb-1"><span class="text-xs font-bold text-white">' + __esc237(t.title) + '</span><span class="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-medium">' + __esc237(statusLabel) + '</span></div><div class="text-[11px] text-slate-400">Assigned to ' + __esc237(t.assignee) + '</div>' + blocked + stale + result + '</div>';
                }).join('');
            }
        }
        var sel = document.getElementById('project-order-assignee');
        if (sel && sel.options.length <= 1) {
            (appState.teammates || []).forEach(function (m) {
                var o = document.createElement('option');
                o.value = m.name; o.textContent = m.name;
                sel.appendChild(o);
            });
        }
        if (!events.length) { wrap.innerHTML = '<p class="text-xs text-slate-400">Nothing yet. Give the team an order above and the work will appear here as it happens.</p>'; return; }
        wrap.innerHTML = events.slice(-200).map(function (e) {
            var kindLabel = { order: 'Order', task: 'Dispatch', working: 'Working', delivery: 'Delivery', blocker: 'Blocker', decision: 'Decision', system: 'System', tool: 'Tool', plan: 'Plan - waiting for your OK', 'plan-executing': 'Plan', retry: 'Auto-retry', escalation: 'Escalation', handoff: 'Team handoff', claim: 'Claim', report: 'Team report' }[e.kind] || e.kind;
            var full = '';
            if (e.kind === 'delivery' && e.reviewId) {
                var rev = (appState.reviews || []).find(function (r) { return r.id === e.reviewId; });
                if (rev && __fullDeliveryAllowed(rev)) {
                    var feedOpen = !!(window.__openFeedDeliveries && window.__openFeedDeliveries[e.reviewId]);
                    full = '<button id="feed-full-btn-' + e.reviewId + '" onclick="toggleFeedDelivery(' + e.reviewId + ')" class="text-[11px] text-indigo-300 underline mt-2 mb-1">' + (feedOpen ? 'Hide the full delivery' : 'Read the full delivery') + '</button><div id="feed-full-' + e.reviewId + '" class="' + (feedOpen ? '' : 'hidden ') + 'bg-slate-950/60 border border-slate-800 rounded-lg p-3 max-h-96 overflow-y-auto"><div class="text-xs text-slate-200 whitespace-pre-wrap">' + __esc237(__deliveryText(rev.content)) + '</div></div>';
                }
            }
            var planStyle = e.kind === 'plan' ? ' style="max-height:none;overflow:visible"' : '';
            return '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4"><div class="flex items-center justify-between mb-1"><span class="text-[11px] font-bold text-indigo-300">' + __esc237(e.actor || '') + ' · ' + __esc237(kindLabel) + '</span><span class="text-[10px] text-slate-500">' + new Date(e.ts).toLocaleString() + '</span></div><div class="text-xs text-slate-200 whitespace-pre-wrap"' + planStyle + '>' + __esc237(e.text) + '</div>' + full + '</div>';
        }).join('');
    }

    function __htmlToText(html) {
        var s = String(html || '');
        s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ');
        s = s.replace(/<\/(p|div|li|h[1-6]|section|article|tr|header|footer)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '- ');
        s = s.replace(/<[^>]*>/g, '');
        var ta = document.createElement('textarea'); ta.innerHTML = s; s = ta.value;
        return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    }
    function __deliveryText(content) {
        var s = String(content || '');
        if (s.indexOf('<<<FILE ') === -1) return __htmlToText(s);
        var chunks = s.split(/<<<FILE ([^>]+)>>>/);
        var out = [];
        for (var i = 1; i < chunks.length; i += 2) {
            var name = chunks[i];
            var body = String(chunks[i + 1] || '').replace(/<<<\s*END[^>]*>>>[\s\S]*$/, '').trim();
            out.push('- ' + name + ' -\n' + (/\.(html?|xml)$/i.test(name) ? __htmlToText(body) : body));
        }
        return out.length ? out.join('\n\n') : __htmlToText(s);
    }
    /* Denied/unapproved bundle bytes are never rendered copyable:
       full text only for gate-passing bundles or non-rejected prose. */
    function __fullDeliveryAllowed(rev) {
        if (!rev || !rev.content) return false;
        if (rev.bundle || rev.deliveryKind === 'bundle' || /<<<FILE/.test(rev.content))
            return typeof window.bundleGateOk === 'function' && window.bundleGateOk(rev);
        return rev.status !== 'rejected';
    }
    window.toggleDelivery = function (id) {
        window.__openDeliveries = window.__openDeliveries || {};
        var el = document.getElementById('dec-full-' + id);
        var btn = document.getElementById('dec-full-btn-' + id);
        if (!el) return;
        var nowHidden = el.classList.toggle('hidden');
        window.__openDeliveries[id] = !nowHidden;
        if (btn) btn.textContent = window.__openDeliveries[id] ? 'Hide the full delivery' : 'Read the full delivery';
    };
    window.toggleFeedDelivery = function (id) {
        window.__openFeedDeliveries = window.__openFeedDeliveries || {};
        var el = document.getElementById('feed-full-' + id);
        var btn = document.getElementById('feed-full-btn-' + id);
        if (!el) return;
        var nowHidden = el.classList.toggle('hidden');
        window.__openFeedDeliveries[id] = !nowHidden;
        if (btn) btn.textContent = window.__openFeedDeliveries[id] ? 'Hide the full delivery' : 'Read the full delivery';
    };

    // ---------- Office Map (live from board state, never frozen) ----------
    function renderOfficeMap() {
        if (typeof appState === 'undefined') return;
        var tasks = (appState.tasks || []).filter(function (t) { return t && !t.archived; });
        var c = { queued: 0, working: 0, blocked: 0, done: 0 };
        tasks.forEach(function (t) { if (c[t.status] !== undefined) c[t.status]++; });
        var head = document.getElementById('office-active-count');
        if (head) head.textContent = '4 hero desks shown · Assistant + Operator manage · 5 builders on the team';
        var line = document.getElementById('office-board-line');
        if (line) line.textContent = c.queued + ' queued · ' + c.working + ' working · ' + c.blocked + ' blocked · ' + c.done + ' done';
        ['Finn', 'Maya', 'Aria', 'Devon'].forEach(function (name) {
            var mine = tasks.filter(function (t) { return t.assignee === name; });
            var cur = mine.filter(function (t) { return t.status === 'working'; })[0]
                || mine.filter(function (t) { return t.status === 'blocked'; })[0]
                || mine.filter(function (t) { return t.status === 'queued'; })[0];
            var st = document.querySelector('[data-office-status="' + name + '"]');
            var on = document.querySelector('[data-office-online="' + name + '"]');
            if (st) st.textContent = 'Status: ' + (cur ? cur.status : 'idle — no dispatch');
            if (on) on.textContent = cur ? cur.status : 'idle';
        });
    }
    window.renderOfficeMap = renderOfficeMap;

    // ---------- Decisions ----------
    function renderDecisions() {
        var list = document.getElementById('decisions-list');
        var pending = (appState.reviews || []).filter(function (r) { return (r.status || 'pending') === 'pending'; });
        var blocked = (appState.tasks || []).filter(function (t) { return t && !t.archived && t.status === 'blocked'; });
        var db = document.getElementById('decisions-badge'); if (db) db.innerText = pending.length + blocked.length;
        if (!list) return;
        var drafts = {};
        var focusId = (document.activeElement && document.activeElement.id) || '';
        pending.forEach(function (r) { var el = document.getElementById('dec-feedback-' + r.id); if (el && el.value) drafts[r.id] = el.value; });
        if (!pending.length && !blocked.length) { list.innerHTML = '<p class="text-xs text-slate-400">Nothing is waiting on you. When a delivery or a blocker needs your ruling, it will appear here and stay here until you answer it.</p>'; return; }
        list.innerHTML = '<p class="text-[11px] text-slate-400 mb-3">' + pending.length + ' deliver' + (pending.length === 1 ? 'y' : 'ies') + ' awaiting your ruling · ' + blocked.length + ' blocked dispatch' + (blocked.length === 1 ? '' : 'es') + ' needing a decision. Already-decided deliveries live in Reviews history and cannot be re-ruled here.</p>';
        blocked.forEach(function (t) {
            var bItem = document.createElement('div');
            bItem.className = 'bg-slate-900 border border-red-900/60 rounded-xl p-5 shadow-xl mb-3';
            bItem.innerHTML = '<div class="flex items-center justify-between mb-2"><span class="text-xs font-bold text-indigo-300">' + __esc237(t.assignee || 'Unknown seat') + '</span><span class="text-[10px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded uppercase font-mono">Blocked dispatch</span></div>'
                + '<h3 class="text-sm font-bold text-white mb-1">' + __esc237(t.title || 'Untitled dispatch') + '</h3>'
                + '<p class="text-xs text-red-300 mb-2 bg-red-500/10 p-3 rounded-lg border border-red-500/30">' + __esc237(t.error || 'Blocked with no error recorded.') + '</p>'
                + (t.escalation ? '<p class="text-[11px] text-slate-300 mb-2">' + __esc237(t.escalation) + '</p>' : '')
                + '<p class="text-[11px] text-slate-500 mb-3">This is a blocked dispatch, not a delivery — there is nothing to approve. Change the order, the route, or the seat, then redispatch from the board.</p>'
                + '<button onclick="switchTab(\'dispatch\')" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Open Dispatch Board</button>';
            list.appendChild(bItem);
        });
        pending.forEach(function (rev) {
            var item = document.createElement('div');
            item.className = 'bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl';
            var evidence;
            evidence = (typeof pendingReviewLine === 'function') ? pendingReviewLine(rev) : (rev.verified === true ? 'Pending review — RAN CLEAN' : (rev.verified === false ? 'Pending review — HAS ERRORS' : 'Checks: not tested.'));
            var __numOr = function (v, suffix) { return (v == null || !isFinite(v)) ? 'not recorded' : (v + suffix); };
            var evLine = rev.runEvidence ? '<p class="text-[11px] text-slate-400 mb-2">Run evidence — loaded: ' + (rev.runEvidence.loadFired ? 'yes' : 'no') + ' · runtime errors: ' + ((rev.runEvidence.runtimeErrors || []).length) + ' · DOM: ' + __numOr(rev.runEvidence.domChildren, ' elements') + ', ' + __numOr(rev.runEvidence.visibleTextChars, ' visible chars') + '</p>' : '';
            var bundleLine = rev.bundle ? '<p class="text-[11px] text-slate-400 mb-2">Bundle: ' + __esc237(rev.bundle.project) + ' · ' + __esc237(rev.bundle.language) + ' · entry ' + __esc237(rev.bundle.entry) + ' · ' + (rev.bundle.files || []).length + ' file(s)' + (rev.bundle.assembled ? ' · assembled mechanically by the app' : '') + '</p>' : '';
            var shapeLine = (rev.shapeError && (rev.bundle || rev.deliveryKind === 'bundle')) ? '<p class="text-[11px] text-red-300 mb-2">Refused at intake: ' + __esc237(rev.shapeError) + '</p>' : '';
            var __sc = (typeof window.reviewScore === 'function') ? window.reviewScore(rev) : null;
            var __zipName = String((rev.bundle && rev.bundle.project) || rev.title || 'delivery').replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60) + '.zip';
            var __chair = !!(rev.approvalChair || (rev.operatorRuling && rev.operatorRuling.verdict === 'approved-pending-director'));
            var scoreLine = '<div class="flex items-center flex-wrap gap-2 mb-3" data-decision-evidence="' + rev.id + '">'
                + (__chair ? '<span class="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-1 rounded uppercase font-mono">Approval Chair</span>' : '')
                + '<span class="text-xs font-bold ' + (__sc && __sc.passed === __sc.total && rev.verified !== false && !(rev.checkErrors && rev.checkErrors.length) && !rev.shapeError ? 'text-emerald-300' : 'text-amber-300') + ' bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-1.5">' + (__sc ? 'Checks score: ' + __sc.passed + '/' + __sc.total + ' · ' + __sc.pct + '%' + (rev.verified === false ? ' · has errors — see verdict' : '') : 'Checks score: not graded yet') + '</span>'
                + (rev.bundle ? '<span class="text-[11px] font-mono text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-1.5">' + (rev.bundle.files || []).length + ' files · ' + __esc237(__zipName) + '</span>' : '')
                + ((rev.content && (typeof window.bundleGateOk === 'function' && window.bundleGateOk(rev))) ? '<button onclick="downloadDelivery(' + rev.id + ')" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">' + ((typeof window.licenseIsActive === 'function' && !window.licenseIsActive()) ? 'Download (.txt demo)' : (rev.bundle ? 'Download ZIP' : 'Download')) + '</button>' : (rev.bundle ? '<button disabled aria-disabled="true" class="bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-semibold opacity-60 cursor-not-allowed">Download ZIP</button><span class="text-[11px] text-amber-300">' + __esc237(typeof window.bundleGateReason === 'function' ? window.bundleGateReason(rev) : 'Open and Download ZIP unlock when this build passes its checks and is approved.') + '</span>' : ''))
                + '</div>';
            item.innerHTML = '<div class="flex items-center justify-between mb-2"><span class="text-xs font-bold text-indigo-300">' + __esc237(rev.author) + '</span><span class="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded uppercase font-mono">Awaiting your review</span></div>'
                + '<h3 class="text-sm font-bold text-white mb-1">' + __esc237(rev.title) + '</h3>'
                + '<p class="text-xs text-slate-300 mb-2 bg-slate-950/60 p-3 rounded-lg border border-slate-800">' + __esc237(rev.summary || '') + '</p>'
                + (__fullDeliveryAllowed(rev) ? '<button id="dec-full-btn-' + rev.id + '" onclick="toggleDelivery(' + rev.id + ')" class="text-[11px] text-indigo-300 underline mb-2">' + ((window.__openDeliveries && window.__openDeliveries[rev.id]) ? 'Hide the full delivery' : 'Read the full delivery') + '</button><div id="dec-full-' + rev.id + '" class="' + ((window.__openDeliveries && window.__openDeliveries[rev.id]) ? '' : 'hidden ') + 'mb-3 bg-slate-950/60 border border-slate-800 rounded-lg p-3 max-h-96 overflow-y-auto"><div class="text-xs text-slate-200 whitespace-pre-wrap">' + __esc237(__deliveryText(rev.content)) + '</div></div>' : '')
                + '<p class="text-[11px] text-slate-300 mb-2">' + __esc237(evidence) + '</p>' + scoreLine + evLine + bundleLine + shapeLine
                + '<p class="text-[11px] text-slate-500 mb-3">Approving marks this delivery accepted and records your feedback. It does not deploy or send anything.</p>'
                + '<label class="block text-[11px] font-medium text-slate-400 mb-1">Your feedback (required to deny)</label>'
                + '<input type="text" id="dec-feedback-' + rev.id + '" placeholder="Verdict / Works / Improve…" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 mb-3">'
                + '<div class="flex items-center space-x-3"><button onclick="decideApprove(' + rev.id + ')" class="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all">Approve</button><button onclick="decideDeny(' + rev.id + ')" class="bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all">Deny</button></div>';
            var fb = item.querySelector('#dec-feedback-' + rev.id);
            var hadDraft = !!(fb && drafts[rev.id]);
            if (hadDraft) fb.value = drafts[rev.id];
            list.appendChild(item);
            if (hadDraft && focusId === 'dec-feedback-' + rev.id) { try { fb.focus(); fb.setSelectionRange(fb.value.length, fb.value.length); } catch (e) {} }
        });
    }
    window.decideApprove = function (id) {
        var inp = document.getElementById('dec-feedback-' + id);
        approveReview(id, inp || undefined);
        renderDecisions();
        if (typeof renderProjectFeed === 'function') renderProjectFeed();
    };
    window.decideDeny = function (id) {
        var inp = document.getElementById('dec-feedback-' + id);
        rejectReview(id, inp || undefined);
        renderDecisions();
        if (typeof renderProjectFeed === 'function') renderProjectFeed();
    };

    // ---------- Prose-named assignee (v2.38) ----------
    // An order that opens with a team member's name (from the LIVE roster)
    // followed by a separator names that member: "Owen — save this...",
    // "Owen: save this", "Owen, save this". Optional spaces around the
    // separator are allowed. A name anywhere else in the text, or a longer
    // word that merely starts with a name ("Owens", "Finnigan"), names
    // nobody. The Operator is not a dispatch target.
    window.__detectNamedAssignee = function (text) {
        try {
            var roster = (typeof appState !== 'undefined' && appState.teammates) ? appState.teammates : [];
            var lower = String(text || '').toLowerCase();
            for (var i = 0; i < roster.length; i++) {
                var rn = roster[i] && roster[i].name;
                if (!rn || rn === 'Operator') continue;
                if (lower.indexOf(rn.toLowerCase()) !== 0) continue;
                var rest = String(text).slice(rn.length).replace(/^\s+/, '');
                if (/^[—\-:,]/.test(rest)) return rn;
            }
        } catch (e) {}
        return '';
    };

    // ---------- Project composer ----------
    window.submitProjectOrder = function () {
        var ta = document.getElementById('project-order-input');
        if (!ta) return;
        var text = ta.value.trim();
        if (!text) return;
        var sel = document.getElementById('project-order-assignee');
        window.__projectNamedAssignee = sel ? sel.value : '';
        var input = document.getElementById('surface-director-input');
        if (input) input.value = text;
        ta.value = '';
        var promise = null;
        if (typeof submitOperatorOrder === 'function') { promise = submitOperatorOrder('surface'); }
        else { var btn = document.getElementById('surface-send'); if (btn) btn.click(); }
        var showOutcome = function () {
            var note = document.getElementById('project-sent-note');
            var refusal = window.__lastRefusal;
            if (note) {
                if (refusal && refusal.order === text && (Date.now() - refusal.at) < 120000) {
                    note.innerText = 'That order didn\'t go through — ' + refusal.reason;
                    window.__lastRefusal = null;
                } else {
                    note.innerText = 'Sent — your order is in this conversation below. The Operator will show the plan and the progress here.';
                }
            }
            if (typeof renderProjectFeed === 'function') renderProjectFeed();
        };
        if (promise && promise.then) promise.then(showOutcome, showOutcome); else showOutcome();
    };

    // ---------- Delivery controls (ZIP/APK status, visible cold) ----------
    // Plain status on Home + Project at all times: ZIP/Open enable only
    // for an approved gate-passing bundle (existing bundleGateOk law);
    // APK stays disabled-with-reason until the Android build service is
    // proven. No new gate, no Publish, no internal stamps.
    function renderDeliveryControls() {
        var hosts = [document.getElementById('home-delivery-controls'),
                     document.getElementById('project-delivery-controls')]
            .filter(function (h) { return !!h; });
        if (!hosts.length) return;
        var reviews = [];
        try { reviews = (typeof appState !== 'undefined' && appState && appState.reviews) || []; } catch (e) {}
        var bundles = reviews.filter(function (r) {
            return r && r.content && (r.bundle || r.deliveryKind === 'bundle');
        });
        // Reviews are newest-first (unshifted on delivery), so the
        // current result is bundles[0] only. Never fall back to an
        // older approved bundle when the newest build was denied —
        // that would present a stale build as the current result.
        var rev = bundles.length ? bundles[0] : null;
        var gateOk = !!(rev && typeof window.bundleGateOk === 'function'
            && window.bundleGateOk(rev));
        // openDelivery/downloadDelivery look the review up by strict
        // numeric id, so only a real finite number id can enable the
        // buttons; anything else stays disabled with a matching reason.
        var ok = gateOk && typeof rev.id === 'number' && isFinite(rev.id);
        var zipLabel = (typeof window.licenseIsActive === 'function' && !window.licenseIsActive())
            ? 'Download (.txt demo)' : 'Download ZIP';
        var zipReason = ok
            ? 'Approved build ready — this ZIP is the exact reviewed source.'
            : gateOk
                ? 'Open and Download ZIP stay locked: this approved build\u2019s delivery record is incomplete, so it cannot be opened or downloaded from here. Ask the team to redeliver it.'
                : (rev && typeof window.bundleGateOk === 'function'
                    && typeof window.bundleGateReason === 'function'
                    ? window.bundleGateReason(rev)
                    : 'Download ZIP unlocks when the team delivers a build that passes its checks and you approve it.');
        if (rev && !gateOk && typeof window.bundleGateOk === 'function'
            && bundles.slice(1).some(function (r) { return window.bundleGateOk(r); })) {
            zipReason += ' An earlier approved build is not presented as the current result.';
        }
        var apkReason = 'APK is in progress — the Android build service is not proven yet, so there is no installable Android app to download today.'
            + (ok ? ' When it is ready, it will be built from this approved ZIP source.' : '');
        var btnOn = 'bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold';
        var btnOff = 'bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-semibold opacity-60 cursor-not-allowed';
        hosts.forEach(function (host) {
            var p = host.id + '-reason';
            host.innerHTML =
                '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 text-left">'
                + '<div class="text-sm font-semibold text-white mb-1">Get your app</div>'
                + '<p class="text-[11px] text-slate-400 mb-3">'
                + (ok ? 'Your approved build: ' + __esc237(rev.title || 'Untitled delivery')
                      : 'When the team finishes a build and you approve it, your download appears here.')
                + '</p>'
                + '<div class="flex flex-wrap gap-2">'
                + (ok
                    ? '<button onclick="openDelivery(' + Number(rev.id) + ')" class="' + btnOn + '">Open</button>'
                      + '<button onclick="downloadDelivery(' + Number(rev.id) + ')" class="' + btnOn + '">' + zipLabel + '</button>'
                    : '<button disabled aria-disabled="true" aria-describedby="' + p + '" class="' + btnOff + '">Open</button>'
                      + '<button disabled aria-disabled="true" aria-describedby="' + p + '" class="' + btnOff + '">' + zipLabel + '</button>')
                + '<button disabled aria-disabled="true" aria-describedby="' + p + '-apk" class="' + btnOff + '">Download APK</button>'
                + '</div>'
                + '<p id="' + p + '" class="text-[11px] ' + (ok ? 'text-slate-400' : 'text-amber-300') + ' mt-2">' + __esc237(zipReason) + '</p>'
                + '<p id="' + p + '-apk" class="text-[11px] text-slate-400 mt-1">' + __esc237(apkReason) + '</p>'
                + '</div>';
        });
    }
    window.renderDeliveryControls = renderDeliveryControls;

    // ---------- Home strip ----------
    function updateHomeStrip() {
        var __state = (typeof appState !== 'undefined') ? appState : null;
        if (!__state) { try { __state = JSON.parse(localStorage.getItem('idirector-app-state-v1') || 'null'); } catch (e) {} }
        if (!__state) __state = { tasks: [], reviews: [], activity: [] };
        var pc = document.getElementById('home-pending-count');
        var __blockedCt = (__state.tasks || []).filter(function (t) { return t && !t.archived && t.status === 'blocked'; }).length;
        var __pendCt = (__state.reviews || []).filter(function (r) { return (r.status || 'pending') === 'pending'; }).length;
        if (pc) pc.innerText = __pendCt + __blockedCt;
        var __db = document.getElementById('decisions-badge'); if (__db) __db.innerText = __pendCt + __blockedCt;
        var bc = document.getElementById('home-board-counts');
        if (bc) {
            var c = { queued: 0, working: 0, blocked: 0, done: 0 };
            (__state.tasks || []).forEach(function (t) { if (t && !t.archived && c[t.status] !== undefined) c[t.status]++; });
            bc.innerText = c.queued + ' queued · ' + c.working + ' working · ' + c.blocked + ' blocked · ' + c.done + ' done';
            ['queued','working','blocked','done'].forEach(function (k) { var el = document.getElementById('surface-count-' + k); if (el && (el.innerText === '—' || typeof appState === 'undefined')) el.innerText = c[k]; });
        }
        var nd = document.getElementById('home-next-decision');
        if (nd) {
            var pend = (__state.reviews || []).filter(function (r) { return (r.status || 'pending') === 'pending'; });
            var __blk = (__state.tasks || []).filter(function (t) { return t && !t.archived && t.status === 'blocked'; });
            nd.innerText = pend.length ? ' Next decision waiting: "' + pend[0].title + '"' : (__blk.length ? ' Next decision waiting: blocked dispatch "' + __blk[0].title + '"' : '');
        }
        var lu = document.getElementById('home-last-update');
        if (lu && __state.activity && __state.activity.length) lu.innerText = __state.activity[0].time || '—';
        renderDeliveryControls();
    }
    window.updateHomeStrip = updateHomeStrip;

    // ---------- Live refresh + cross-window signals ----------
    function __brainKeyPresent() {
        try { if (typeof anyBrainKeySaved === 'function' && anyBrainKeySaved()) return true; } catch (e) {}
        try { if (typeof activeBrainKey === 'function' && activeBrainKey().key) return true; } catch (e) {}
        try { if (typeof hasAnyBrainKey === 'function' && hasAnyBrainKey()) return true; } catch (e) {}
        try { if (typeof getBrainConfig === 'function' && getBrainConfig().key) return true; } catch (e) {}
        try { if (typeof getNvidiaConfig === 'function' && getNvidiaConfig().key) return true; } catch (e) {}
        try { if (typeof getMetaMuseConfig === 'function' && getMetaMuseConfig().key) return true; } catch (e) {}
        // A seat's own key is a saved brain key too: own-key-only
        // seats (Clara) must not read Brain Offline in the header.
        try {
            if (typeof getTeammateBrains === 'function') {
                var __own = getTeammateBrains() || {};
                if (Object.keys(__own).some(function (k) { return __own[k] && __own[k].key; })) return true;
            }
        } catch (e) {}
        return false;
    }
    // The badge reports OBSERVED brain state, not saved keys: a saved
    // key can still be rejected. brainGenerate records every routed
    // call's outcome in idirector-brain-status-v1 ({state, engine, at})
    // - 'active' when the preferred route answered, 'fallback' when a
    // fallback route answered, 'offline' when no route answered. With
    // no call on record, the state derives from key presence alone:
    // key saved = unverified; no key = offline.
    function __recordBrainStatus(state, engine) {
        try { localStorage.setItem('idirector-brain-status-v1', JSON.stringify({ state: state, engine: engine || '', at: Date.now() })); } catch (e) {}
        try { __updateBrainBadge(); } catch (e) {}
    }
    window.__clearBrainStatus = function () {
        try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
        try { __updateBrainBadge(); } catch (e) {}
    };
    window.__recordBrainStatus = __recordBrainStatus;
    /* A key the Director saved themselves, excluding the server-brain
       sentinel getNvidiaConfig substitutes in test mode. Status truth
       must not call the house relay "Brain Key Saved": with no own
       key, server-brain health (probed in app-49) is the signal. */
    function __ownBrainKeyPresent() {
        try { if (typeof getBrainConfig === 'function' && getBrainConfig().key) return true; } catch (e) {}
        try { if (typeof getMetaMuseConfig === 'function' && getMetaMuseConfig().key) return true; } catch (e) {}
        try { var nv = (typeof getNvidiaConfig === 'function') ? getNvidiaConfig() : null;
              if (nv && nv.key && nv.key !== 'SERVER-BRAIN' && !nv.serverBrain) return true; } catch (e) {}
        try {
            if (typeof getTeammateBrains === 'function') {
                var __own2 = getTeammateBrains() || {};
                if (Object.keys(__own2).some(function (k) { return __own2[k] && __own2[k].key && __own2[k].key !== 'SERVER-BRAIN'; })) return true;
            }
        } catch (e) {}
        return false;
    }
    window.__ownBrainKeyPresent = __ownBrainKeyPresent;
    function __serverBrainOnly() {
        return !!window.__IDIRECTOR_SERVER_BRAIN__ && !__ownBrainKeyPresent();
    }
    window.__serverBrainOnly = __serverBrainOnly;
    function __brainStatus() {
        var rec = null;
        try { rec = JSON.parse(localStorage.getItem('idirector-brain-status-v1') || 'null'); } catch (e) {}
        /* Vault guard: saved keys live in the IndexedDB vault and are
           invisible until app-13 finishes loading them, so "no key
           visible" before then proves nothing. Never downgrade an
           observed active/fallback record to offline pre-vault, and
           read Checking (not offline) with no record. Once the vault
           load completes or fails (__vaultKeysLoaded, set by app-13
           in both paths), a truly keyless state reads offline. */
        var vaultReady = (typeof window !== 'undefined' && !!window.__vaultKeysLoaded);
        if (rec && rec.state) {
            // A stale offline verdict must not pin the header red
            // forever after keys change: past 30 minutes with a
            // key saved it reads unverified until the next call.
            if (rec.at && rec.at > Date.now() + 5 * 60 * 1000)
                return { state: __brainKeyPresent() ? 'unverified' : (vaultReady ? 'offline' : 'checking'), engine: '', at: 0 };
            // Only a stale OFFLINE verdict expires to unverified. A
            // stale active/fallback record stays as observed, with
            // its last-answered time shown — never downgraded to
            // "not verified yet" while the key demonstrably worked.
            if (rec.state === 'offline' && (!rec.at || (Date.now() - rec.at) > 30 * 60 * 1000) && __serverBrainOnly())
                return { state: 'checking', engine: 'server-brain', at: 0 };
            if (rec.state === 'offline' && (!rec.at || (Date.now() - rec.at) > 30 * 60 * 1000) && __brainKeyPresent())
                return { state: 'unverified', engine: '', at: 0 };
            if (rec.state === 'offline' && (!rec.at || (Date.now() - rec.at) > 30 * 60 * 1000) && !vaultReady)
                return { state: 'checking', engine: '', at: 0 };
            if (!__brainKeyPresent() && vaultReady && rec.state !== 'offline')
                return { state: 'offline', engine: '', at: 0 };
            return rec;
        }
        if (__serverBrainOnly()) return { state: 'checking', engine: 'server-brain', at: 0 };
        return { state: __brainKeyPresent() ? 'unverified' : (vaultReady ? 'offline' : 'checking'), engine: '', at: 0 };
    }
    function __updateBrainBadge() {
        var el = document.getElementById('brain-status-badge');
        if (!el) return;
        var s = __brainStatus();
        var name = '';
        try { if (s.engine && typeof brainDisplayName === 'function') name = brainDisplayName(s.engine); } catch (e) {}
        if (!name) name = s.engine || '';
        var dot, cls, label;
        var when = s.at ? ' · ' + (s.state === 'offline' ? 'last failed ' : s.engine === 'server-brain' ? 'checked ' : 'last answered ') + new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
        if (s.state === 'active' && s.engine === 'server-brain') { dot = 'bg-emerald-500'; cls = 'text-emerald-300'; label = 'Server Brain On — Ready (test mode)' + when; }
        else if (s.state === 'active') { dot = 'bg-emerald-500'; cls = 'text-emerald-300'; label = 'Brain Active' + (name ? ' · ' + name : '') + when; }
        else if (s.state === 'offline' && s.engine === 'server-brain') { dot = 'bg-red-500'; cls = 'text-red-300'; label = 'Server Brain Offline — test mode' + when; }
        else if (s.state === 'checking' && s.engine === 'server-brain') { dot = 'bg-slate-400'; cls = 'text-slate-300'; label = 'Server Brain — Checking…'; }
        else if (s.state === 'fallback') { dot = 'bg-amber-500'; cls = 'text-amber-300'; label = 'Brain on Fallback' + (name ? ' · ' + name : '') + when; }
        else if (s.state === 'unverified') { dot = 'bg-slate-400'; cls = 'text-slate-300'; label = 'Brain Key Saved — Not Verified Yet'; }
        else if (s.state === 'checking') { dot = 'bg-slate-400'; cls = 'text-slate-300'; label = 'Brain — Checking…'; }
        else { dot = 'bg-red-500'; cls = 'text-red-300'; label = 'Brain Offline' + when; }
        el.innerHTML = '<span class="inline-block w-2 h-2 rounded-full ' + dot + '"></span> ' + label;
        el.className = 'text-[11px] font-medium ' + cls;
        var headerDot = document.getElementById('header-brain-dot');
        if (headerDot) {
            var dotState = s.state === 'active' ? 'is-active' : s.state === 'fallback' ? 'is-fallback' : s.state === 'unverified' ? 'is-unverified' : s.state === 'checking' ? 'is-checking' : 'is-offline';
            headerDot.className = 'sx-dot ' + dotState;
            headerDot.setAttribute('data-brain-state', s.state);
            headerDot.setAttribute('aria-label', label);
            headerDot.setAttribute('title', label);
        }
    }
    window.__updateBrainBadge = __updateBrainBadge;
    function renderLiveViews() {
        __updateBrainBadge();
        var pt = document.getElementById('tab-project');
        if (pt && !pt.classList.contains('hidden')) renderProjectFeed();
        var dt = document.getElementById('tab-decisions');
        if (dt && !dt.classList.contains('hidden')) renderDecisions();
        var st = document.getElementById('tab-surface');
        if (st && !st.classList.contains('hidden')) updateHomeStrip();
    }
    window.renderLiveViews = renderLiveViews;
    window.__idirectorVersion = '2.49';
    __updateBrainBadge();
    renderDeliveryControls();
    __presenceBeat();
    setInterval(__presenceBeat, 2000);
    setInterval(__updateBrainBadge, 5000);
    setInterval(renderLiveViews, 15000);
    window.addEventListener('storage', function (e) {
        if (!e.key) return;
        if (e.key === 'idirector-feed-v1') renderLiveViews();
        if (e.key === 'idirector-memory-v1') {
            var newVal = (e.newValue === null || e.newValue === undefined) ? '' : e.newValue;
            if (newVal !== memoryBoxBase) {
                if (!memoryBoxDirty) {
                    var el = document.getElementById('shared-memory-textarea');
                    if (el) el.value = newVal;
                    memoryBoxBase = newVal;
                } else {
                    showMemoryConflict(newVal);
                }
            }
        }
    });
