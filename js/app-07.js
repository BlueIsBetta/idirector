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
        (appState.reviews || []).forEach(function (r) {
            if (!feedReviewIds[r.id]) {
                var readable = (window.DirectorLoop && DirectorLoop.readableDelivery) ? DirectorLoop.readableDelivery(r.content) : String(r.summary || r.title || '');
                events.push({ ts: r.id, kind: 'delivery', actor: r.author, taskId: null, reviewId: r.id, text: 'Delivery: "' + r.title + '" — ' + r.status + (r.status === 'pending' ? ' · your decision is needed' : '') + (readable ? '\n\n' + readable.slice(0, 4000) : '') + (r.feedback ? '\nDirector\'s feedback: ' + r.feedback : '') });
            }
        });
        events.sort(function (a, b) { return a.ts - b.ts; });
        if (window.DirectorLoop && DirectorLoop.buyerFeedEvents) return DirectorLoop.buyerFeedEvents(events);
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
        if (window.DirectorLoop && DirectorLoop.readableDelivery) return DirectorLoop.readableDelivery(s);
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
        /* Reading a delivery is required to make a decision. Download stays gated. */
        if (window.DirectorLoop && DirectorLoop.deliveryReadableForDecision)
            return DirectorLoop.deliveryReadableForDecision(rev);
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

    /* live59 stale-blocked supersede (Quinn-98 BLOCKER 1): a blocked task is
       stale ONLY when a NEWER (id greater), unarchived done task for the SAME
       assignee matches its title (retry suffixes ignored) or its digest.
       originalOrder alone never supersedes: every seat in a chain shares it,
       so Finn done must not hide a genuine current Devon blocked. One helper
       feeds Decisions, the office board and the home strip so they agree. */
    /* __visibleBlocked:start */
    function __taskDigest(t) { return t ? String(t.artifactManifest || t.manifestDigest || t.digest || '') : ''; }
    function __taskTitleKey(t) { return String((t && t.title) || '').replace(/ \(intake retry\)| \(verdict retry\)/g, ''); }
    /* 108n blocked dedupe/supersede by order identity: one brain
       outage on one order is one Decision however many seats/titles
       it blocked; a later success on the same order supersedes its
       brain-transient blocked seats. A sibling done task alone never
       hides a genuine non-brain blocker (live59 rule preserved). */
    function __blockedFailureClass(t) {
        var e = String((t && t.error) || '').toLowerCase();
        if (/\b(408|425|429|5\d\d)\b|timed out|timeout|brain call failed|returned no text|returned empty|empty response|network|fetch failed|failed to fetch|overloaded|rate limit|socket|econnreset/.test(e)) return 'brain-transient'; /* 108n status-family class */
        if (/\b(401|403)\b|api key|unauthorized|forbidden/.test(e)) return 'auth';
        return e.replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).slice(0, 4).join(' ');
    }
    function __blockedOrderNorm(t) { return String((t && t.originalOrder) || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
    function __blockedOrderKey(t) {
        var o = __blockedOrderNorm(t); if (!o) return '';
        return 'order:' + o + '|' + __blockedFailureClass(t); /* 108n exact order identity, no hash-collision merge */
    }
    function __blockedSuperseded(t, tasks) {
        if (!t || t.status !== 'blocked' || !t.assignee) return false;
        var tid = Number(t.id); if (!isFinite(tid)) return false;
        var title = __taskTitleKey(t), digest = __taskDigest(t);
        return (tasks || []).some(function (d) {
            if (!d || d.archived || d.status !== 'done') return false;
            var did = Number(d.id); if (!isFinite(did) || did <= tid) return false;
            var sameOrder = __blockedOrderNorm(t) && __blockedOrderNorm(d) === __blockedOrderNorm(t);
            if (__blockedFailureClass(t) === 'brain-transient' && sameOrder
                && (d.assignee === t.assignee || __taskDigest(d))) return true;
            if (d.assignee !== t.assignee) return false;
            if (title && __taskTitleKey(d) === title) return true;
            var dd = __taskDigest(d); return !!(digest && dd && dd === digest);
        });
    }
    function __visibleBlocked(tasks) {
        var blocked = (tasks || []).filter(function (t) { return t && !t.archived && t.status === 'blocked' && !__blockedSuperseded(t, tasks); });
        blocked.sort(function (a, b) { return (Number(b.id) || 0) - (Number(a.id) || 0); });
        var seen = {};
        return blocked.filter(function (t) { var k = __blockedOrderKey(t) || ((t.assignee || '') + '|' + String(t.title || '')); if (seen[k]) return false; seen[k] = 1; return true; });
    }
    /* __visibleBlocked:end */
    window.__visibleBlocked = __visibleBlocked;

    // ---------- Office Map (live from board state, never frozen) ----------
    function renderOfficeMap() {
        if (typeof appState === 'undefined') return;
        var tasks = (appState.tasks || []).filter(function (t) { return t && !t.archived; });
        var c = { queued: 0, working: 0, blocked: 0, done: 0 };
        tasks.forEach(function (t) { if (t.status !== 'blocked' && c[t.status] !== undefined) c[t.status]++; });
        var __visBlocked = __visibleBlocked(tasks); c.blocked = __visBlocked.length;
        var head = document.getElementById('office-active-count');
        if (head) head.textContent = '5 builder desks shown · Assistant + Operator manage · 5 builders on the team';
        var line = document.getElementById('office-board-line');
        if (line) line.textContent = c.queued + ' queued · ' + c.working + ' working · ' + c.blocked + ' blocked · ' + c.done + ' done';
        ['Finn', 'Maya', 'Aria', 'Leo', 'Devon'].forEach(function (name) {
            var mine = tasks.filter(function (t) { return t.assignee === name; });
            var cur = mine.filter(function (t) { return t.status === 'working'; })[0]
                || __visBlocked.filter(function (t) { return t.assignee === name; })[0]
                || mine.filter(function (t) { return t.status === 'queued'; })[0];
            var st = document.querySelector('[data-office-status="' + name + '"]');
            var on = document.querySelector('[data-office-online="' + name + '"]');
            if (st) st.textContent = 'Status: ' + (cur ? cur.status : 'idle — no dispatch');
            if (on) on.textContent = cur ? cur.status : 'idle';
        });
    }
    window.renderOfficeMap = renderOfficeMap;

    // ---------- Decisions ----------
    /* p0-fixround heading=cards single derivation: the rendered card
       list is built once (__decisionCards) and heading, badge and
       blocked count all read that same list, so a heading can never
       collapse seat-report cards the render still shows (3 vs 6). */
    /* __decisionCards:start */
    function __decisionCards(pending, blocked, wsCard) {
        var cards = [];
        if (wsCard) cards.push({ kind: 'workspace', status: 'pending' });
        (blocked || []).forEach(function (t) { cards.push({ kind: 'blocked', status: 'blocked', id: t && t.id }); });
        (pending || []).forEach(function (r) { cards.push({ kind: 'review', status: 'pending', id: r && r.id }); });
        return cards;
    }
    function __leaseExpiryNote(t) {
        if (!t) return '';
        var err = String(t.error || '');
        var stale = t._recoveredStale || t.recoveredStale || '';
        var leaseHit = !!stale || /lease[- ]expir|watchdog|stale (working )?dispatch|heartbeat stale|lease deadline/i.test(err)
            || ((t.watchdogAttempts || 0) > 0 && /stale|lease|timeout|timed out|no terminal/i.test(err));
        if (!leaseHit) return '';
        return 'Watchdog lease expired — stale dispatch recovered'
            + (stale ? ': ' + stale : '.')
            + ' Redispatch fresh exactly once with your ruling; the stale card is superseded, never two live dispatches for one brief.';
    }
    /* __decisionCards:end */
    window.__decisionCards = __decisionCards;
    window.__leaseExpiryNote = __leaseExpiryNote;
    /* live57 counts: ONE derivation for badge/Home/Decisions. */
    function __decisionCounts() {
        var pending = (appState.reviews || []).filter(function (r) { return r && !r.archived && (r.status || 'pending') === 'pending'; });
        var seen = {}; pending = pending.filter(function (r) { var k = r.artifactManifest ? 'm|' + r.artifactManifest : (r.author || '') + '|' + String(r.title || '').replace(/ \(intake retry\)| \(verdict retry\)/g, ''); if (seen[k]) return false; seen[k] = 1; return true; });
        var blocked = __visibleBlocked(appState.tasks || []);
        var ws = null, dv = null; try { ws = window.IDirectorWorkspace && window.IDirectorWorkspace._state; } catch (e) {} try { dv = JSON.parse(localStorage.getItem('idirector-devon-verdict') || 'null'); } catch (e) {}
        var wsCard = !!(ws && ws.workspace && !ws.approved && !ws.rejected && ((dv && dv.manifestDigest === ws.manifestDigest && dv.verdict !== 'PASS') || ws.sealed));
        if (wsCard && pending.some(function (r) { return r.artifactManifest === ws.manifestDigest; })) wsCard = false;
        var cards = __decisionCards(pending, blocked, wsCard);
        return { pending: pending, blocked: blocked, ws: ws, dv: dv, wsCard: wsCard, cards: cards,
            blockedCount: cards.filter(function (c) { return c.status === 'blocked'; }).length,
            total: cards.length };
    }
    window.__decisionCounts = __decisionCounts;

    window.__ruleWorkspaceDecision = function (digest, verdict, feedback) {
        if (!digest) return 0; var n = 0, now = Date.now();
        (appState.reviews || []).forEach(function (r) {
            if (!r || r.archived || (r.status || 'pending') !== 'pending') return;
            if (r.artifactManifest === digest) {
                r.status = verdict === 'approved' ? 'approved' : 'rejected'; r.approvalChair = false;
                r.decidedBy = 'Director'; r.decidedAt = now; r.directorFeedback = feedback; r.feedback = feedback; n++;
            } else if (!r.artifactManifest && /^(Maya|Aria|Leo|Finn|Devon)$/.test(r.author || '')) {
                r.status = 'approved'; r.approvalChair = false; r.decidedBy = 'Operator'; r.decidedAt = now;
                r.directorFeedback = 'Verdict: Seat report ruled with Director decision on exact digest ' + digest + ' / Works: report preserved, not artifact proof / Improve: none recorded';
                r.feedback = r.directorFeedback; n++;
            } else if (r.artifactManifest) {
                r.status = 'rejected'; r.archived = true; r.approvalChair = false; r.decidedBy = 'Operator (superseded)'; r.decidedAt = now;
                r.directorFeedback = 'Verdict: Superseded by newer exact digest ' + digest + ' / Works: prior evidence preserved, previous-approved ZIP untouched / Improve: rule only the current digest in Testing Room';
                r.feedback = r.directorFeedback; n++;
            }
        });
        if (n) { try { saveAppState(); } catch (e) {} try { renderDecisions(); } catch (e) {} try { if (window.renderReviews) window.renderReviews(); } catch (e) {} }
        return n;
    };
    function __setText(id, v) { var el = document.getElementById(id); if (el && el.innerText !== String(v)) el.innerText = String(v); }
    function renderDecisions() {
        var list = document.getElementById('decisions-list');
        var __dc = __decisionCounts(); var pending = __dc.pending, blocked = __dc.blocked, __ws = __dc.ws, __dv = __dc.dv, __wsCard = __dc.wsCard;
        if (!list) { __setText('decisions-badge', __dc.total); return; }
        // live55: never re-render under the Director's fingers — recreating
        // the feedback/ruling textbox ate typed spaces and focus every poll.
        var __ae=document.activeElement;
        if(__ae&&list.contains(__ae)&&/^(INPUT|TEXTAREA)$/.test(__ae.tagName))return;
        __setText('decisions-badge', __dc.total);
        var __sig = pending.map(function(r){return r.id+':'+r.status;}).join(',')+'|'+blocked.map(function(t){return t.id+':'+t.status+':'+String(t.error||'').slice(0,80);}).join(',')+'|'+(__wsCard?(__ws.manifestDigest+':'+(__ws.sealed?'sealed':(__dv&&__dv.verdict))):'');
        if (window.__decisionsSig === __sig && list.children.length) return;
        window.__decisionsSig = __sig;
        var drafts = {};
        var focusId = (document.activeElement && document.activeElement.id) || '';
        pending.forEach(function (r) { var el = document.getElementById('dec-feedback-' + r.id); if (el && el.value) drafts[r.id] = el.value; });
        if (__wsCard) { var __wi=document.createElement('div'); __wi.className='bg-slate-900 border border-amber-800 rounded-xl p-5 shadow-xl mb-3 min-w-0 max-w-full overflow-hidden [overflow-wrap:anywhere]';
          __wi.innerHTML='<div class="flex flex-wrap items-center justify-between gap-2 mb-2"><span class="text-xs font-bold text-amber-300">Workspace app</span><span class="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded uppercase font-mono">'+__esc237(__ws.sealed?'Sealed — approve exact digest':'Devon '+((__dv&&__dv.verdict)||'pending'))+'</span></div>'
          +'<h3 class="text-sm font-bold text-white mb-1 break-words [overflow-wrap:anywhere]">'+__esc237(__ws.title||__ws.kind||'Workspace app')+'</h3>'
          +'<p class="text-[11px] text-slate-400 mb-2 break-all">Manifest SHA-256 '+__esc237(__ws.manifestDigest||'')+'</p>'
          +((__dv&&__dv.reasons)?'<p class="text-xs text-red-300 mb-2 bg-red-500/10 p-3 rounded-lg border border-red-500/30">Devon reasons: '+__esc237(String(__dv.reasons).slice(0,600))+'</p>':'')
          +'<p class="text-[11px] text-slate-500 mb-3">This is the one app decision. Seat cards below are reports; approving a seat card never approves this digest. Seal/approve happens in the Testing Room on this exact digest.</p>'
          +'<button onclick="switchTab(\'testing-room\')" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Open Testing Room</button>';
          /* appended after summary below */ window.__wsDecisionCard=__wi; } else window.__wsDecisionCard=null;
        if (!pending.length && !blocked.length && !__wsCard) { list.innerHTML = '<p class="text-xs text-slate-400">Nothing is waiting on you. When a delivery or a blocker needs your ruling, it will appear here and stay here until you answer it.</p>'; return; }
        list.innerHTML = '<p class="text-[11px] text-slate-400 mb-3">' + __dc.cards.length + ' decision' + (__dc.cards.length === 1 ? '' : 's') + ' awaiting your ruling (' + __dc.blockedCount + ' blocked). Seat cards below are reports for the one app decision. Already-decided deliveries live in Reviews history and cannot be re-ruled here.</p>';
        if (window.__wsDecisionCard) list.appendChild(window.__wsDecisionCard);
        blocked.forEach(function (t) {
            var bItem = document.createElement('div');
            bItem.className = 'bg-slate-900 border border-red-900/60 rounded-xl p-5 shadow-xl mb-3 min-w-0 max-w-full overflow-hidden [overflow-wrap:anywhere]';
            bItem.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-2 mb-2"><span class="text-xs font-bold text-indigo-300">' + __esc237(t.assignee || 'Unknown seat') + '</span><span class="text-[10px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded uppercase font-mono">Blocked dispatch</span></div>'
                + '<h3 class="text-sm font-bold text-white mb-1 break-words [overflow-wrap:anywhere]">' + __esc237(t.title || 'Untitled dispatch') + '</h3>'
                + '<p class="text-xs text-red-300 mb-2 bg-red-500/10 p-3 rounded-lg border border-red-500/30">' + __esc237(t.error || 'Blocked with no error recorded.') + '</p>'
                + (__leaseExpiryNote(t) ? '<p class="text-[11px] text-amber-300 mb-2 bg-amber-500/10 p-3 rounded-lg border border-amber-800">' + __esc237(__leaseExpiryNote(t)) + '</p>' : '')
                + (t.escalation ? '<p class="text-[11px] text-slate-300 mb-2">' + __esc237(t.escalation) + '</p>' : '')
                + '<p class="text-[11px] text-slate-500 mb-3">Blocked dispatch — rule on it here: archive it with your ruling, or redispatch the same brief with your ruling attached. Approving a seat delivery never approves an app digest; that happens in the Testing Room.</p>'
                + '<label class="block text-[11px] font-medium text-slate-400 mb-1">Your ruling</label>'
                + '<input type="text" id="dec-blocked-' + t.id + '" placeholder="Verdict / Works / Improve…" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 mb-3">'
                + '<div class="flex flex-wrap gap-2"><button onclick="decideBlockedArchive(' + t.id + ')" class="bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Archive with ruling</button>'
                + '<button onclick="decideBlockedRedispatch(' + t.id + ')" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Redispatch</button>'
                + '<button onclick="switchTab(\'dispatch\')" class="bg-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">Open Dispatch Board</button></div>';
            list.appendChild(bItem);
        });
        pending.forEach(function (rev) {
            var item = document.createElement('div');
            item.className = 'bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl min-w-0 max-w-full overflow-hidden [overflow-wrap:anywhere]';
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
                + ((rev.content && (typeof window.releaseGateOk === 'function' && window.releaseGateOk(rev, 'download'))) ? '<button onclick="downloadDelivery(' + rev.id + ')" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">' + ((typeof window.licenseIsActive === 'function' && !window.licenseIsActive()) ? 'Download (.txt demo)' : (rev.bundle ? 'Download ZIP' : 'Download')) + '</button>' : (rev.bundle ? '<button disabled aria-disabled="true" class="bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-semibold opacity-60 cursor-not-allowed">Download ZIP</button><span class="text-[11px] text-amber-300">' + __esc237(typeof window.bundleGateReason === 'function' ? window.bundleGateReason(rev) : 'Open and Download ZIP unlock when this build passes its checks and is approved.') + '</span>' : ''))
                + '</div>';
            item.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-2 mb-2"><span class="text-xs font-bold text-indigo-300">' + __esc237(rev.author) + '</span><span class="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded uppercase font-mono">' + __esc237((window.OrderControl && OrderControl.unifiedStatus) ? OrderControl.unifiedStatus({ pendingReview: rev.status === 'pending' || (rev.status === 'approved' && rev.decidedBy !== 'Director'), userApproved: rev.status === 'approved' && rev.decidedBy === 'Director', rejected: rev.status === 'rejected' || rev.status === 'denied', stopped: !!rev.cancelled }) : 'Needs your review') + '</span></div>'
                + '<h3 class="text-sm font-bold text-white mb-1 break-words [overflow-wrap:anywhere]">' + __esc237((window.OrderControl && OrderControl.boardCardSummary) ? OrderControl.boardCardSummary({ title: rev.title, originalOrder: rev.originalOrder || rev.title, assignee: rev.author }) : rev.title) + '</h3>'
                + '<p class="text-xs text-slate-300 mb-2 bg-slate-950/60 p-3 rounded-lg border border-slate-800">' + __esc237((window.OrderControl && OrderControl.boardCardSummary) ? OrderControl.boardCardSummary({ title: rev.summary || rev.title, originalOrder: rev.originalOrder || rev.title, assignee: rev.author }) : (rev.summary || '')) + '</p>'
                + (__fullDeliveryAllowed(rev) ? '<button id="dec-full-btn-' + rev.id + '" onclick="toggleDelivery(' + rev.id + ')" class="text-[11px] text-indigo-300 underline mb-2">' + ((window.__openDeliveries && window.__openDeliveries[rev.id]) ? 'Hide the full delivery' : 'Read the full delivery') + '</button><div id="dec-full-' + rev.id + '" class="' + ((window.__openDeliveries && window.__openDeliveries[rev.id]) ? '' : 'hidden ') + 'mb-3 bg-slate-950/60 border border-slate-800 rounded-lg p-3 max-h-96 overflow-y-auto"><div class="text-xs text-slate-200 whitespace-pre-wrap">' + __esc237(__deliveryText(rev.content)) + '</div></div>' : '')
                + '<p class="text-[11px] text-slate-300 mb-2">' + __esc237(evidence) + '</p>' + scoreLine + evLine + bundleLine + shapeLine
                + '<p class="text-[11px] text-slate-500 mb-3">Approving marks this seat delivery accepted and records your feedback. It does not approve an app digest or unlock ZIP — the app itself is approved by exact digest in the Testing Room after Devon PASS + seal.</p>'
                + '<label class="block text-[11px] font-medium text-slate-400 mb-1">Your feedback (required to deny)</label>'
                + '<input type="text" id="dec-feedback-' + rev.id + '" placeholder="Verdict / Works / Improve…" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 mb-3">'
                + '<div class="flex flex-wrap items-center gap-3"><button onclick="openTestingRoom(' + rev.id + ')" class="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all">Testing Room</button><button onclick="decideApprove(' + rev.id + ')" class="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all">Approve</button><button onclick="decideDeny(' + rev.id + ')" class="bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all">Deny</button></div>';
            var fb = item.querySelector('#dec-feedback-' + rev.id);
            var hadDraft = !!(fb && drafts[rev.id]);
            if (hadDraft) fb.value = drafts[rev.id];
            list.appendChild(item);
            if (hadDraft && focusId === 'dec-feedback-' + rev.id) { try { fb.focus(); fb.setSelectionRange(fb.value.length, fb.value.length); } catch (e) {} }
        });
    }
    window.decideBlockedArchive = function (id) {
        var t = (appState.tasks || []).find(function (x) { return x.id === id; });
        if (!t) return;
        var inp = document.getElementById('dec-blocked-' + id);
        var ruling = inp ? inp.value.trim() : '';
        t.archived = true; t.status = 'archived';
        t.archiveReason = 'Director ruling: ' + (ruling || 'archived blocked dispatch') + ' (was blocked: ' + (t.error || 'no error recorded') + ')';
        if (window.logFeed) logFeed('decision', 'Director', 'Archived blocked dispatch "' + t.title + '"' + (ruling ? ' — ' + ruling : ''), id, null);
        if (window.saveAppState) saveAppState();
        renderDecisions();
        if (typeof renderDispatchBoard === 'function') renderDispatchBoard();
    };
    window.decideBlockedRedispatch = function (id) {
        var t = (appState.tasks || []).find(function (x) { return x.id === id; });
        if (!t || !window.iDirector || !window.iDirector.createDispatch) return;
        var inp = document.getElementById('dec-blocked-' + id);
        var ruling = inp ? inp.value.trim() : '';
        var nt = window.iDirector.createDispatch(t.title, String(t.brief || t.title) + (ruling ? '\n\nDirector ruling on previous blocked attempt: ' + ruling : '') + '\n\nPrevious attempt blocked: ' + (t.error || 'no error recorded'), t.assignee, 'redispatch after Director ruling');
        if (nt) { nt.assignee = t.assignee; nt.originalOrder = t.originalOrder || ''; if (t.assignee === 'Devon') { nt.requireBundle = false; nt.deliveryKind = 'report'; nt.approvalChair = false; } }
        t.archived = true; t.status = 'archived';
        t.archiveReason = 'Redispatched by Director ruling' + (ruling ? ': ' + ruling : '');
        if (window.logFeed) logFeed('decision', 'Director', 'Redispatched blocked dispatch "' + t.title + '"' + (ruling ? ' — ' + ruling : ''), id, null);
        if (window.saveAppState) saveAppState();
        renderDecisions();
        if (typeof renderDispatchBoard === 'function') renderDispatchBoard();
        if (window.pumpQueuedDispatches) pumpQueuedDispatches();
    };
    window.decideApprove = function (id) {
        var inp = document.getElementById('dec-feedback-' + id);
        if(window.__deciding===id)return; window.__deciding=id; try{approveReview(id, inp || undefined);}finally{setTimeout(function(){window.__deciding=null;renderDecisions();},300);}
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
        /* Order-replace transaction: a new Project order supersedes any
           stale pending plan and the workspace build order/draft, so seats
           and Devon judge this order, never the previous app. A bare
           go-ahead still answers the pending plan. */
        if (!/^\s*(yes|go ahead|proceed|approved|do it|build it)\b[.! ]*$/i.test(text)) {
            try { if (window.appState) appState.pendingPlan = null; localStorage.removeItem('idirector-pending-plan-v1'); } catch (e) {}
            try { if (window.IDirectorWorkspace && IDirectorWorkspace.replaceOrder) IDirectorWorkspace.replaceOrder(text);
                  else { var sess = JSON.parse(localStorage.getItem('idirector-auth-session-v1') || 'null');
                         localStorage.setItem('idirector-ws-order-draft:' + ((sess && sess.sub) || (window.IDirectorAuth && IDirectorAuth.principalSub ? IDirectorAuth.principalSub() : 'anon')), text);
                         var wo = document.getElementById('ws-order'); if (wo) wo.value = text; } } catch (e) {}
        }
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
        var __dcSig = String((typeof __wsRelease!=='undefined'&&__wsRelease&&__wsRelease.manifestDigest)||'')+'|'+String((typeof __wsApprovedRelease!=='undefined'&&__wsApprovedRelease&&__wsApprovedRelease.manifestDigest)||'')+'|'+String((typeof __wsRelease!=='undefined'&&__wsRelease&&(__wsRelease.state||''))+':'+((typeof __wsRelease!=='undefined'&&__wsRelease&&__wsRelease.zipSha256)||'')+':'+((typeof __wsRelease!=='undefined'&&__wsRelease&&__wsRelease.devonVerdict)||''))+'|'+hosts.map(function(h){return h.id;}).join(',');
        if (window.__deliverySig === __dcSig && hosts[0].children.length) return;
        window.__deliverySig = __dcSig;
        if (typeof __wsRelease !== 'undefined' && (__wsRelease || __wsApprovedRelease)) {
            var wsBtnOn = 'bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold';
            var wsBtnOff = 'bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-semibold opacity-60 cursor-not-allowed';
            hosts.forEach(function (host) {
                host.innerHTML = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 text-left break-all">'
                    + '<div class="text-sm font-semibold text-white mb-1">Get your app</div>'
                    + (__wsRelease
                        ? '<p class="text-[11px] text-slate-400 mb-3">' + __esc237((__wsRelease.title || 'Workspace app') + ' \u00b7 manifest SHA-256 ' + __wsRelease.manifestDigest + (__wsRelease.zipSha256 ? ' \u00b7 ZIP SHA-256 ' + __wsRelease.zipSha256 : '')) + '</p>'
                          + '<div class="flex flex-wrap gap-2">'
                          + (__wsRelease.approved && __wsRelease.zipSha256
                              ? '<button onclick="__trWsDownload()" class="' + wsBtnOn + '">Download ZIP</button>'
                              : (__wsApprovedRelease && __wsApprovedRelease.zipSha256 && __wsApprovedRelease ? '<button onclick="__trWsDownload()" class="' + wsBtnOn + '">Download previous approved ZIP</button>' : '<button disabled aria-disabled="true" class="' + wsBtnOff + '">Download ZIP</button>'))
                          + '<button onclick="openTestingRoom(null)" class="' + wsBtnOn + '">Testing Room</button>'
                          + (function () { var apkUi = (window.DirectorLoop && DirectorLoop.apkButtonState) ? DirectorLoop.apkButtonState({ approved: !!(__wsRelease && __wsRelease.approved), devonPass: !!(__wsRelease && __wsRelease.devonVerdict === 'PASS'), zipSha256: __wsRelease && __wsRelease.zipSha256 }) : { disabled: true, reason: 'APK stays locked until you approve this exact version.' }; return apkUi.disabled ? '<button disabled aria-disabled="true" title="' + __esc237(apkUi.reason) + '" class="' + wsBtnOff + '">Download APK</button>' : '<button onclick="__trWsApk()" title="' + __esc237(apkUi.reason) + '" class="' + wsBtnOn + '">Download APK</button>'; })() + '</div>'
                          + (!__wsRelease.approved && __wsApprovedRelease && __wsApprovedRelease.manifestDigest !== __wsRelease.manifestDigest ? '<p class="text-[11px] text-amber-300 mt-2">' + __esc237('Previous approved release (what the previous ZIP contains): ' + (__wsApprovedRelease.title || 'Workspace app') + ' · manifest SHA-256 ' + __wsApprovedRelease.manifestDigest + ' · ZIP SHA-256 ' + (__wsApprovedRelease.zipSha256 || '') + ' — not the current build above.') + '</p>' : '')
                          + '<p class="text-[11px] ' + (__wsRelease.approved ? 'text-slate-400' : 'text-amber-300') + ' mt-2">' + __esc237(__wsRelease.approved ? 'Approved exact digest \u2014 this ZIP is the exact sealed workspace bytes.' : __wsRelease.sealed ? 'Sealed \u2014 approve the exact digest in Execution Workspace and Download ZIP unlocks.' : 'Built \u2014 preview, seal and approve in Execution Workspace and Download ZIP unlocks.') + '</p>'
                        : '<p class="text-[11px] text-slate-400 mb-3">Previous approved release preserved: ' + __esc237((__wsApprovedRelease.title || 'Workspace app') + ' \u00b7 manifest SHA-256 ' + __wsApprovedRelease.manifestDigest + ' \u00b7 ZIP SHA-256 ' + (__wsApprovedRelease.zipSha256 || '')) + '</p>'
                          + '<div class="flex flex-wrap gap-2">' + (__wsApprovedRelease.zipSha256 ? '<button onclick="__trWsDownload()" class="' + wsBtnOn + '">Download previous approved ZIP</button>' : '<button disabled aria-disabled="true" class="' + wsBtnOff + '">Download previous approved ZIP</button>')
                          + '<button onclick="openTestingRoom(null)" class="' + wsBtnOn + '">Testing Room</button>'
                          + '<button disabled aria-disabled="true" title="APK stays locked until you approve this exact version." class="' + wsBtnOff + '">Download APK</button></div>'
                          + '<p class="text-[11px] text-slate-400 mt-2">A refused build never replaces your approved release.</p>')
                    + '</div>';
            });
            return;
        }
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
        var gateOk = !!(rev && typeof window.releaseGateOk === 'function'
            && window.releaseGateOk(rev, 'preview'));
        // openDelivery/downloadDelivery look the review up by strict
        // numeric id, so only a real finite number id can enable the
        // buttons; anything else stays disabled with a matching reason.
        var ok = gateOk && typeof rev.id === 'number' && isFinite(rev.id);
        var downloadOk = !!(rev && typeof window.releaseGateOk === 'function' && window.releaseGateOk(rev, 'download') && typeof rev.id === 'number' && isFinite(rev.id));
        var zipLabel = (typeof window.licenseIsActive === 'function' && !window.licenseIsActive())
            ? 'Download (.txt demo)' : 'Download ZIP';
        var zipReason = downloadOk
            ? 'Approved build ready — this ZIP is the exact reviewed source.'
            : gateOk
                ? 'Previewed exact build ready: approve it in the Testing Room and Download ZIP unlocks for that exact version.'
                : (rev && typeof window.bundleGateReason === 'function'
                    ? window.bundleGateReason(rev)
                    : 'Download ZIP unlocks when the team delivers a build that passes its checks and you approve it.');
        if (rev && !gateOk && typeof window.releaseGateOk === 'function'
            && bundles.slice(1).some(function (r) { return window.releaseGateOk(r, 'preview'); })) {
            zipReason += ' An earlier approved build remains downloadable below, labelled previous — it is not presented as the current result.';
        }
        var apkUi = (window.DirectorLoop && DirectorLoop.apkButtonState)
            ? DirectorLoop.apkButtonState({ approved: !!(typeof __wsRelease !== 'undefined' && __wsRelease && __wsRelease.approved), devonPass: !!(typeof __wsRelease !== 'undefined' && __wsRelease && __wsRelease.devonVerdict === 'PASS'), zipSha256: (typeof __wsRelease !== 'undefined' && __wsRelease && __wsRelease.zipSha256) || '' })
            : { disabled: true, reason: 'APK stays locked until you approve this exact version.', label: 'Download APK' };
        var apkReason = apkUi.reason;
        var btnOn = 'bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold';
        var btnOff = 'bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-semibold opacity-60 cursor-not-allowed';
        hosts.forEach(function (host) {
            var p = host.id + '-reason';
            host.innerHTML =
                '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 text-left">'
                + '<div class="text-sm font-semibold text-white mb-1">Get your app</div>'
                + '<p class="text-[11px] text-slate-400 mb-3">'
                + (downloadOk ? 'Your approved build: ' + __esc237(rev.title || 'Untitled delivery')
                      : 'When the team finishes a build and you approve it, your download appears here.')
                + '</p>'
                + '<div class="flex flex-wrap gap-2">'
                + '<button onclick="openTestingRoom(' + (rev && typeof rev.id === 'number' ? Number(rev.id) : 'null') + ')" class="' + btnOn + '">Testing Room</button>'
                + (ok
                    ? '<button onclick="openDelivery(' + Number(rev.id) + ')" class="' + btnOn + '">Open</button>'
                    : '<button disabled aria-disabled="true" aria-describedby="' + p + '" class="' + btnOff + '">Open</button>')
                + (downloadOk
                    ? '<button onclick="downloadDelivery(' + Number(rev.id) + ')" class="' + btnOn + '">' + zipLabel + '</button>'
                    : (function(){ var prev = bundles.slice(1).filter(function(r){ return typeof r.id === 'number' && window.releaseGateOk && window.releaseGateOk(r, 'download'); })[0];
                        return prev ? '<button onclick="downloadDelivery(' + Number(prev.id) + ')" class="' + btnOn + '">Download previous approved ZIP</button>'
                                    : '<button disabled aria-disabled="true" aria-describedby="' + p + '" class="' + btnOff + '">' + zipLabel + '</button>'; })())
                + (apkUi.disabled
                    ? '<button disabled aria-disabled="true" aria-describedby="' + p + '-apk" class="' + btnOff + '">Download APK</button>'
                    : '<button onclick="__trWsApk()" aria-describedby="' + p + '-apk" class="' + btnOn + '">Download APK</button>')
                + '</div>'
                + '<p id="' + p + '" class="text-[11px] ' + (downloadOk ? 'text-slate-400' : 'text-amber-300') + ' mt-2">' + __esc237(zipReason) + '</p>'
                + '<p id="' + p + '-apk" class="text-[11px] text-slate-400 mt-1">' + __esc237(apkReason) + '</p>'
                + '</div>';
        });
    }
    window.renderDeliveryControls = renderDeliveryControls;


    // ---------- Testing Room (exact-build preview, Dec 19) ----------
    var __trState = { reviewId: null, panel: 'test', width: 'fit', identityOk: false,
        assembledDigest: null, contentSha256: null, codePath: null, report: '', note: '',
        visualSeenKey: null, visualSeen: {}, visualMsg: '', previewSession: {} };
    window.__testingRoom = __trState;
    var __wsRelease = null; var __wsCleared = false; var __wsApprovedRelease = null; var __wsBridge = null; var __wsManifest = null;
    window.__trWsSeal = function () { var b = document.querySelector('#ws-seal'); if (!b) return; if (b.disabled) { var g = document.querySelector('#ws-gate-reason'); if (g) g.scrollIntoView({block:'center'}); return; } b.click(); };
    window.__trWsApprove = function () { var b = document.querySelector('#ws-approve'); if (!b) return; if (b.disabled) { var g = document.querySelector('#ws-gate-reason'); if (g) g.scrollIntoView({block:'center'}); return; } b.click(); };
    window.__trWsDownload = function () { var b = document.querySelector('#ws-deliver'); if (b && !b.disabled) b.click(); };
    window.__trWsApk = function () {
        if (window.IDirectorWorkspace && typeof window.IDirectorWorkspace.downloadApk === 'function') return window.IDirectorWorkspace.downloadApk();
        var b = document.querySelector('#ws-apk');
        if (b && !b.disabled) b.click();
    };
    var __lastWsKey=''; window.addEventListener('idirector-workspace-release', function (e) {
        var __k=JSON.stringify(e&&e.detail||null); if(__k===__lastWsKey&&document.getElementById('tr-host'))return; __lastWsKey=__k;
        var __noteEl = document.getElementById('tr-note'); if (__noteEl) __trState.note = __noteEl.value;
        var __focusId = document.activeElement && document.activeElement.id;
        __wsRelease = (e && e.detail && e.detail.manifestDigest) ? e.detail : null; __wsCleared = false; __wsApprovedRelease = (e && e.detail && e.detail.approvedRelease) || null; __wsBridge = (e && e.detail && e.detail.bridge) || null; __wsManifest = (e && e.detail && e.detail.manifest) || null;
        var __typingNote = __focusId === 'tr-note';
        if (document.getElementById('tr-host') && !__typingNote) renderTestingRoom(false);
        if (__focusId && !__typingNote) { var __f = document.getElementById(__focusId); if (__f) __f.focus(); }
        if (typeof renderDeliveryControls === 'function') renderDeliveryControls();
    });
    function __trReview() {
        var reviews = [];
        try { reviews = (typeof appState !== 'undefined' && appState.reviews) || []; } catch (e) {}
        if (__trState.reviewId != null) {
            var found = reviews.filter(function (r) { return r && r.id === __trState.reviewId; })[0];
            if (found) return found;
        }
        return reviews.filter(function (r) { return r && r.content && (r.bundle || r.deliveryKind === 'bundle'); })[0] || null;
    }
    function __trDenied(rev) {
        if (!rev) return 'No build to test yet. When the team delivers a build, it appears here for testing before approval.';
        try {
            if (rev.bundle && typeof window.ensureRelease === 'function') {
                var __rel = window.ensureRelease(rev);
                if (__rel && __rel.state === 'denied') return 'This exact build was denied, so its preview and code stay locked. Checks and file metadata below show why.';
                if (__rel && __rel.state === 'superseded') return 'This exact version was superseded by changed bytes, so its preview and code stay locked. Test the new exact version.';
            }
        } catch (e) {}
        if (rev.status === 'rejected') return 'This build was denied, so its preview and code stay locked. Checks and file metadata below show why.';
        if (rev.shapeError) return 'This build was refused at intake: ' + rev.shapeError;
        if (Array.isArray(rev.checkErrors) && rev.checkErrors.length) return 'This build failed its checks, so its preview and code stay locked until a passing build is delivered.';
        if (!rev.bundle || typeof window.parseBundle !== 'function' || !window.parseBundle(rev.content || '')) return 'This delivery has no complete app bundle to preview.';
        try { if (typeof window.__idirectorContainsSecret === 'function' && window.__idirectorContainsSecret(rev.content || '')) return 'This build looks secret-shaped, so preview and code stay locked.'; } catch (e) { return 'Secret check unavailable, so preview stays locked.'; }
        return '';
    }
    function __trBtn(label, onclick, enabled, primary) {
        return '<button type="button" ' + (enabled ? 'onclick="' + onclick + '"' : 'disabled aria-disabled="true"') +
            ' class="tr-action ' + (primary && enabled ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : enabled ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-800 text-slate-500 opacity-60 cursor-not-allowed') +
            ' px-4 py-2 rounded-lg text-xs font-semibold">' + label + '</button>';
    }
    /* Visual-gate recording (Dec 19 fix): the gate required a PASS bound
       to this exact content hash, but nothing in the product could record
       one for a delivery that arrived without it, so approval could never
       clear. The Director now records the ruling here, only after the
       exact build was identity-checked and actually mounted at both
       390px and 320px layout widths. A recorded FAIL for the same bytes
       is never overwritten by a PASS here; FAIL can always downgrade. */
    function __trContentSha(rev) {
        return (rev && typeof window.sha256HexSync === 'function') ? window.sha256HexSync(rev.content || '') : null;
    }
    function __trAdoptSavedVisualGate(rev) {
        /* Another tab's save can drop a just-recorded visualGate (the
           pending/pending merge does not carry it); adopt the persisted
           record back when it is bound to these exact bytes. */
        try {
            if (!rev) return;
            var sha = __trContentSha(rev);
            if (rev.visualGate && rev.visualGate.artifactSha256 === sha) return;
            var saved = JSON.parse(localStorage.getItem('idirector-app-state-v1') || 'null');
            var sr = saved && Array.isArray(saved.reviews) ? saved.reviews.filter(function (r) { return r && r.id === rev.id; })[0] : null;
            if (sr && sr.visualGate && sr.visualGate.artifactSha256 === sha) rev.visualGate = sr.visualGate;
        } catch (e) {}
    }
    function __trVisualSeen(rev) {
        var sha = __trContentSha(rev);
        if (__trState.visualSeenKey !== sha) { __trState.visualSeenKey = sha; __trState.visualSeen = {}; }
        return __trState.visualSeen;
    }
    window.__trRecordVisual = function (verdict) {
        var rev = __trReview(); if (!rev || __trDenied(rev)) return;
        var sha = __trContentSha(rev); if (!sha) return;
        var seen = __trVisualSeen(rev);
        var existing = (rev.visualGate && rev.visualGate.artifactSha256 === sha) ? rev.visualGate.verdict : null;
        if (verdict === 'PASS') {
            if (!__trState.identityOk || !seen['390'] || !seen['320']) {
                __trState.visualMsg = 'Visual PASS not recorded: preview this exact build at 390px and at 320px first, then record what you saw.';
                renderTestingRoom(false); return;
            }
            if (existing) {
                __trState.visualMsg = 'Visual ' + existing + ' is already recorded for these exact bytes and cannot be overwritten here.';
                renderTestingRoom(false); return;
            }
        } else if (!seen['390'] && !seen['320']) {
            __trState.visualMsg = 'Visual FAIL not recorded: preview this exact build at 390px or 320px first.';
            renderTestingRoom(false); return;
        }
        rev.visualGate = { verdict: verdict, artifactSha256: sha, finalReviewId: rev.id,
            widths: ['390', '320'].filter(function (w) { return !!seen[w]; }).map(Number),
            recordedBy: 'Director', at: new Date().toISOString(),
            route: 'Testing Room Director visual check at phone widths' };
        /* Release law: Director visual ruling is preview evidence
           (PASS advances checked -> previewed with identity + real
           mounts; FAIL denies this exact version at either width,
           Quinn P8). Devon record is not overwritten: an existing
           bound PASS already refused above; a FAIL may downgrade. */
        try {
            if (typeof window.ensureRelease === 'function') window.ensureRelease(rev);
            if (rev.release && (rev.release.state === 'checked' || rev.release.state === 'previewed') &&
                typeof window.transitionRelease === 'function') {
                window.transitionRelease(rev, 'preview-recorded', { identityOk: !!__trState.identityOk,
                    root: rev.release.root, mountedWidths: rev.visualGate.widths.slice(),
                    source: 'director', by: 'Director',
                    basis: verdict === 'PASS'
                        ? 'Testing Room identity + 390/320 mounts (Director)'
                        : 'Testing Room visual FAIL at recorded width(s) (Director)',
                    visual: { verdict: verdict, artifactSha256: sha, finalReviewId: rev.id,
                        widths: rev.visualGate.widths.slice(), at: rev.visualGate.at, source: 'director' } });
            }
        } catch (e) {}
        /* logActivity persists app state (app-05 wrapper); verify by
           reading the saved record back, never claim persistence blind. */
        var persisted = false;
        try {
            if (typeof logActivity === 'function') logActivity('Visual check ' + verdict + ' recorded in Testing Room for "' + (rev.title || 'Untitled') + '" at ' + rev.visualGate.widths.join('/') + 'px.', verdict === 'PASS' ? 'success' : 'error');
            var saved = JSON.parse(localStorage.getItem('idirector-app-state-v1') || 'null');
            var sr = saved && Array.isArray(saved.reviews) ? saved.reviews.filter(function (r) { return r && r.id === rev.id; })[0] : null;
            persisted = !!(sr && sr.visualGate && sr.visualGate.verdict === verdict && sr.visualGate.artifactSha256 === sha);
        } catch (e) {}
        __trState.visualMsg = persisted
            ? 'Visual ' + verdict + ' recorded and saved for this exact build (' + rev.visualGate.widths.join('px + ') + 'px).'
            : 'Visual ' + verdict + ' recorded in this window, but saving it could not be verified — it may not survive a reload.';
        renderTestingRoom(false);
        if (typeof renderDecisions === 'function') renderDecisions();
        if (typeof renderDeliveryControls === 'function') renderDeliveryControls();
    };
    /* Preview storage: sandbox stays opaque-origin (never allow-same-
       origin, generated code must not reach Director keys/state), so
       native localStorage is denied inside the frame and CRUD apps
       crash or lose data. A harness shim gives the exact build isolated
       test storage keyed by bundle digest: writes postMessage to this
       room, which persists them namespaced; reload/width switches and
       page reloads restore them. Clear-test-data wipes only that key. */
    var __TR_STORE_KEY = 'idirector-tr-preview-v1';
    function __trStoreAll() {
        try { var o = JSON.parse(localStorage.getItem(__TR_STORE_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
    }
    function __trStoreSave(all) { try { localStorage.setItem(__TR_STORE_KEY, JSON.stringify(all)); } catch (e) {} }
    function __trDigest(rev) { return (rev && rev.bundle && rev.bundle.digest) || __trContentSha(rev) || 'none'; }
    if (!window.__trStorageListener) {
        window.__trStorageListener = true;
        window.addEventListener('message', function (e) {
            var frame = document.getElementById('tr-frame');
            if (!frame || e.source !== frame.contentWindow) return;
            var d = e.data;
            if (!d || d.__trStorage !== 1 || typeof d.digest !== 'string' || typeof d.key !== 'string') return;
            var rev = __trReview(); if (!rev || d.digest !== __trDigest(rev)) return;
            if (d.kind === 'session') {
                var sess = __trState.previewSession[d.digest] || (__trState.previewSession[d.digest] = {});
                if (d.clear) __trState.previewSession[d.digest] = {};
                else if (d.value == null) delete sess[d.key];
                else if (typeof d.value === 'string' && d.value.length <= 65536) sess[d.key] = d.value;
                return;
            }
            var all = __trStoreAll();
            var bucket = all[d.digest] || (all[d.digest] = {});
            if (d.clear) all[d.digest] = {};
            else if (d.value == null) delete bucket[d.key];
            else if (typeof d.value === 'string' && d.value.length <= 65536 &&
                     JSON.stringify(bucket).length <= 262144) bucket[d.key] = d.value;
            else return;
            __trStoreSave(all);
        });
    }
    window.__trClearPreviewData = function () {
        var rev = __trReview(); if (!rev) return;
        var all = __trStoreAll(); delete all[__trDigest(rev)]; __trStoreSave(all);
        delete __trState.previewSession[__trDigest(rev)];
        __trState.visualMsg = 'Preview test data cleared for this exact build. Reloading the preview empty.';
        renderTestingRoom(true);
    };
    function __trStorageShim(rev) {
        var digest = __trDigest(rev);
        var local = __trStoreAll()[digest] || {};
        var session = __trState.previewSession[digest] || {};
        var data = JSON.stringify({ digest: digest, local: local, session: session }).replace(/</g, '\\u003c');
        return '<script>(function(){var D=' + data + ';' +
        'function make(init,kind){var m={};Object.keys(init||{}).forEach(function(k){m[k]=String(init[k]);});' +
        'function send(key,value,clear){try{parent.postMessage({__trStorage:1,digest:D.digest,kind:kind,key:key,value:value,clear:!!clear},"*");}catch(e){}}' +
        'var api={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},' +
        'setItem:function(k,v){k=String(k);v=String(v);m[k]=v;send(k,v,false);},' +
        'removeItem:function(k){k=String(k);delete m[k];send(k,null,false);},' +
        'clear:function(){m={};send("",null,true);},' +
        'key:function(i){var ks=Object.keys(m);return i<ks.length?ks[i]:null;}};' +
        'Object.defineProperty(api,"length",{get:function(){return Object.keys(m).length;}});' +
        'if(typeof Proxy==="function"){return new Proxy(api,{get:function(t,p){if(p in t)return t[p];return m[p];},' +
        'set:function(t,p,v){if(p in t){t[p]=v;return true;}api.setItem(p,v);return true;},' +
        'deleteProperty:function(t,p){api.removeItem(p);return true;}});}' +
        'return api;}' +
        'try{Object.defineProperty(window,"localStorage",{value:make(D.local,"local"),configurable:true,writable:true});}catch(e){}' +
        'try{Object.defineProperty(window,"sessionStorage",{value:make(D.session,"session"),configurable:true,writable:true});}catch(e){}' +
        'var jar={};try{Object.defineProperty(document,"cookie",{configurable:true,' +
        'get:function(){return Object.keys(jar).map(function(k){return k+"="+jar[k];}).join("; ");},' +
        'set:function(v){var p=String(v).split(";")[0];var i=p.indexOf("=");if(i>0)jar[p.slice(0,i).trim()]=p.slice(i+1).trim();}});}catch(e){}' +
        '})();<\/script>';
    }
    function __trInjectShim(html, rev) {
        var shim = __trStorageShim(rev);
        var m = /<head[^>]*>/i.exec(html);
        if (m) return html.slice(0, m.index + m[0].length) + shim + html.slice(m.index + m[0].length);
        m = /<html[^>]*>/i.exec(html);
        if (m) return html.slice(0, m.index + m[0].length) + shim + html.slice(m.index + m[0].length);
        return shim + html;
    }
    window.openTestingRoom = function (id) {
        var nextId = (typeof id === 'number' && isFinite(id)) ? id : null;
        if (nextId !== __trState.reviewId) {
            __trState.identityOk = false; __trState.report = ''; __trState.note = '';
            __trState.visualMsg = ''; __trState.codePath = null;
        }
        __trState.reviewId = nextId;
        if (typeof switchTab === 'function') switchTab('testing-room');
        ['nav-surface','nav-project','nav-decisions','nav-settings','nav-testing-room'].forEach(function(id){ var n=document.getElementById(id); if(n) n.classList.remove('bg-indigo-600','text-white'); });
        var nav = document.getElementById('nav-testing-room');
        if (nav) nav.classList.add('bg-indigo-600', 'text-white');
        renderTestingRoom();
        var h = document.getElementById('tr-heading'); if (h) h.focus();
    };
    window.__trBack = function () { if (typeof switchTab === 'function') switchTab('surface'); };
    window.__trPanel = function (panel) { __trState.panel = panel; renderTestingRoom(false); };
    window.__trWidth = function (w) { __trState.width = w; renderTestingRoom(false); };
    window.__trReload = function () { if (window.IDirectorWorkspace && window.IDirectorWorkspace.reloadPreview && window.IDirectorWorkspace.reloadPreview()) { renderTestingRoom(false); return; } renderTestingRoom(true); };
    window.__trReset = function () {
        __trState.panel = 'test'; __trState.width = 'fit'; __trState.codePath = null;
        __trState.report = ''; __trState.note = ''; renderTestingRoom(true);
    };
    window.__trCode = function (sel) { __trState.codePath = sel.value; renderTestingRoom(false); };
    window.__trReport = function () {
        var rev = __trReview();
        if (__wsRelease || __wsApprovedRelease) {
            var rel = __wsRelease || __wsApprovedRelease;
            var noteEl2 = document.getElementById('tr-note');
            __trState.note = noteEl2 ? noteEl2.value : '';
            __trState.report = ['Testing Room report', 'Build: ' + (window.__IDIRECTOR_BUILD__ || ''),
                'Delivery: ' + (rel.title || 'Workspace app'),
                'Manifest SHA-256: ' + rel.manifestDigest,
                'ZIP SHA-256: ' + (rel.zipSha256 || 'UNRUN — not sealed'),
                'State: ' + (rel.approved ? 'approved exact digest' : rel.sealed ? 'sealed, awaiting Director approval' : 'built, not sealed'),
                'Devon verdict: ' + ((__wsRelease && __wsRelease.devonVerdict) || 'none for this digest'),
                'Preview bridge: ' + (__wsBridge && __wsBridge.ready ? (__wsBridge.dirty ? 'Saving/Error — seal blocked' : 'Saved') : 'not connected — start preview'),
                'Director note: ' + __trState.note].join('\n');
            __trState.panel = 'proof'; renderTestingRoom(false); return;
        }
        if (!rev) { __trState.report = 'Testing Room report\nDelivery: none yet — build an app first.'; __trState.panel = 'proof'; renderTestingRoom(false); return; }
        var noteEl = document.getElementById('tr-note');
        __trState.note = noteEl ? noteEl.value : '';
        __trState.report = ['Testing Room report', 'Build: ' + (window.__IDIRECTOR_BUILD__ || ''),
            'Delivery: ' + (rev.title || 'Untitled'), 'Status: ' + (rev.status || 'pending'),
            'Identity checked: ' + (__trState.identityOk ? 'yes' : 'no'),
            'Bundle digest: ' + ((rev.bundle && rev.bundle.digest) || 'none'),
            'Checks: ' + ((rev.checkErrors || []).length ? rev.checkErrors.join('; ') : '0 check errors'),
            'Visual gate: ' + ((rev.visualGate && rev.visualGate.verdict) || 'not recorded'),
            'Director note: ' + __trState.note].join('\n');
        __trState.panel = 'proof'; renderTestingRoom(false);
    };
    window.__trCopyReport = function () {
        var el = document.getElementById('tr-report-text'); if (!el) return;
        el.focus(); el.select();
        try { if (navigator.clipboard) navigator.clipboard.writeText(el.value); } catch (e) {}
    };
    window.__trApprove = function () {
        var rev = __trReview(); if (!rev) return;
        var noteEl = document.getElementById('tr-note');
        /* Director in-room evidence first: identity + both mounts are
           recorded as preview evidence even when a Devon PASS already
           advanced the release, without overwriting Devon's verdict. */
        try {
            var seen = __trVisualSeen(rev);
            if (typeof window.ensureRelease === 'function') window.ensureRelease(rev);
            if (rev.release && (rev.release.state === 'checked' || rev.release.state === 'previewed') &&
                __trState.identityOk && seen['390'] && seen['320'] &&
                rev.visualGate && rev.visualGate.verdict === 'PASS' &&
                rev.visualGate.artifactSha256 === __trContentSha(rev) &&
                typeof window.transitionRelease === 'function') {
                /* Mounts are the widths actually seen in this room;
                   visual widths are only what that verdict recorded
                   (a Devon PASS records none — never invented, P1). */
                window.transitionRelease(rev, 'preview-recorded', { identityOk: true,
                    root: rev.release.root,
                    mountedWidths: ['390', '320'].filter(function (w) { return !!seen[w]; }).map(Number),
                    source: 'director', by: 'Director',
                    basis: 'Testing Room identity + 390/320 mounts (Director)',
                    visual: { verdict: 'PASS', artifactSha256: rev.visualGate.artifactSha256,
                        finalReviewId: rev.id,
                        widths: Array.isArray(rev.visualGate.widths) ? rev.visualGate.widths.slice() : [],
                        at: rev.visualGate.at || null,
                        source: rev.visualGate.recordedBy === 'Director' ? 'director' : 'devon' } });
            }
        } catch (e) {}
        var done = function () {
            renderTestingRoom(false);
            if (typeof renderDeliveryControls === 'function') renderDeliveryControls();
            if (typeof renderDecisions === 'function') renderDecisions();
        };
        if (typeof approveReview === 'function') {
            var p = approveReview(rev.id, noteEl || undefined);
            if (p && p.then) { p.then(done, done); return; }
        }
        done();
    };
    function __trVisualPanel(rev, denied) {
        if (!rev || denied) return '';
        var sha = __trContentSha(rev);
        var seen = __trVisualSeen(rev);
        var vg = (rev.visualGate && rev.visualGate.artifactSha256 === sha) ? rev.visualGate : null;
        var stale = !!(rev.visualGate && !vg);
        var both = !!(seen['390'] && seen['320']);
        var canPass = !!(__trState.identityOk && both && !vg);
        var canFail = !!((seen['390'] || seen['320']) && (!vg || vg.verdict !== 'FAIL'));
        var line = vg
            ? 'Visual check recorded: ' + vg.verdict + (vg.widths ? ' at ' + vg.widths.join('px + ') + 'px' : '') +
              (vg.recordedBy ? ' by ' + vg.recordedBy : '') + (vg.at ? ' · ' + vg.at : '') + ' — bound to this exact build.'
            : (stale ? 'A visual check exists for different bytes, so it does not count for this build. '
                     : 'No visual check recorded for this exact build yet. ') +
              'Previewed at 390px: ' + (seen['390'] ? 'yes' : 'not yet') + ' · 320px: ' + (seen['320'] ? 'yes' : 'not yet') +
              '. Look at both widths, test add/edit/delete/filter, reload to check saved data, then record what you saw.';
        return '<div class="mt-3 border-t border-slate-800 pt-3">'
            + '<p id="tr-visual-line" class="text-[11px] text-slate-300 mb-2">' + __esc237(line) + '</p>'
            + (__trState.visualMsg ? '<p class="text-[11px] text-amber-300 mb-2" aria-live="polite">' + __esc237(__trState.visualMsg) + '</p>' : '')
            + '<div class="flex flex-wrap gap-2">'
            + __trBtn('Looks right at 390 + 320 — record visual PASS', "__trRecordVisual('PASS')", canPass, true).replace('<button', '<button data-tr-visual="pass"')
            + __trBtn('Record visual FAIL', "__trRecordVisual('FAIL')", canFail, false).replace('<button', '<button data-tr-visual="fail"')
            + __trBtn('Clear preview records only', '__trClearPreviewData()', true, false)
            + '</div><p class="text-[11px] text-slate-500 mt-2">Preview data is isolated test storage for this exact build — it never touches your keys or the team board, and it survives preview reloads until you clear it.</p></div>';
    }
    async function renderTestingRoom(remount) {
        var host = document.getElementById('tr-host'); if (!host) return;
        var rev = __trReview();
        __trAdoptSavedVisualGate(rev);
        var denied = __trDenied(rev);
        var panels = [['test','Test'],['checks','Checks'],['code','Code'],['files','Files'],['proof','Proof']];
        var tabs = panels.map(function (p) {
            var on = __trState.panel === p[0];
            return '<button type="button" role="tab" aria-selected="' + on + '" onclick="__trPanel(\'' + p[0] + '\')" class="tr-tab ' +
                (on ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-200') + ' px-4 py-2 rounded-lg text-xs font-semibold">' + p[1] + '</button>';
        }).join('');
        var gateOk = !!(rev && typeof window.releaseGateOk === 'function' && window.releaseGateOk(rev, 'preview'));
        var downloadOk = !!(rev && typeof window.releaseGateOk === 'function' && window.releaseGateOk(rev, 'download'));
        var gateForApproval = !!(rev && typeof window.bundleGateOkForApproval === 'function'
            ? window.bundleGateOkForApproval(rev) : gateOk);
        var __relState = (rev && rev.release && rev.release.state) || null;
        var __seenNow = rev ? __trVisualSeen(rev) : {};
        var __vgBoundPass = !!(rev && rev.visualGate && rev.visualGate.verdict === 'PASS' &&
            rev.visualGate.artifactSha256 === __trContentSha(rev));
        /* Approve unlocks from previewed, or from checked once the
           Director has really mounted both widths with identity PASS
           and a bound visual PASS — __trApprove records that preview
           evidence first (P1). Devon PASS alone never enables it. */
        var canApprove = !!(rev && gateForApproval && !downloadOk && rev.status !== 'rejected'
            && (__relState === 'previewed' ||
                (__relState === 'checked' && __trState.identityOk && __seenNow['390'] && __seenNow['320'] && __vgBoundPass))
            && ((rev.status || 'pending') === 'pending' || rev.status === 'approved'));
        var reason = rev && typeof window.bundleGateReason === 'function' ? window.bundleGateReason(rev) : denied;
        var head = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-3">'
            + '<div class="text-sm font-semibold text-white mb-1">' + __esc237(__wsRelease ? (__wsRelease.title || 'Workspace app') : (__wsApprovedRelease ? (__wsApprovedRelease.title || 'Previous approved release') : (rev ? (rev.title || 'Untitled delivery') : 'No build yet'))) + '</div>'
            + '<p class="text-[11px] text-slate-400 mb-3 break-all">' + __esc237(__wsRelease ? ('Execution Workspace release \u00b7 manifest SHA-256 ' + __wsRelease.manifestDigest + (__wsRelease.zipSha256 ? ' \u00b7 ZIP SHA-256 ' + __wsRelease.zipSha256 : '') + ' \u00b7 ' + (__wsRelease.approved ? 'approved exact digest \u2014 Download ZIP unlocked here, in Execution Workspace and Project.' : __wsRelease.sealed ? 'sealed \u2014 approve the exact digest in Execution Workspace.' : 'built \u2014 preview, seal and approve in Execution Workspace below.') + (__wsApprovedRelease && __wsApprovedRelease.manifestDigest !== __wsRelease.manifestDigest ? ' Previous approved release preserved: ' + (__wsApprovedRelease.title || 'Workspace app') + ' \u00b7 manifest SHA-256 ' + __wsApprovedRelease.manifestDigest + ' \u00b7 ZIP SHA-256 ' + (__wsApprovedRelease.zipSha256 || '') + '.' : '')) : (__wsApprovedRelease ? ('Previous approved release preserved \u00b7 manifest SHA-256 ' + __wsApprovedRelease.manifestDigest + ' \u00b7 ZIP SHA-256 ' + (__wsApprovedRelease.zipSha256 || '') + ' \u2014 a refused build never replaces it. Build again in Execution Workspace below.') : (rev ? ('Status: ' + (rev.status || 'pending') + ' \u00b7 ' + (downloadOk ? 'You approved this exact version. ZIP is unlocked; APK still needs the Android build service.' : 'ZIP and APK stay locked until you approve this exact version here.')) : denied))) + '</p>'
            + '<div class="tr-actions flex flex-wrap gap-2">'
            + __trBtn('Back', '__trBack()', true, false)
            + __trBtn('Reload preview', '__trReload()', !!__wsRelease || (!!rev && !denied), false)
            + __trBtn('Reset Testing Room panel only', '__trReset()', true, false)
            + (__wsRelease
                ? __trBtn(__wsRelease.approved ? 'Approved exact version' : !__wsRelease.sealed ? (__wsRelease.devonVerdict === 'PASS' ? 'Seal exact digest — ' + (__wsRelease.devonBasis || 'Devon PASS on this digest') + ' (preview Saved required)' : 'Seal exact digest (locked — ' + (__wsRelease.devonBasis || 'Devon: none for this digest — seal locked') + ')') : __wsRelease.devonVerdict !== 'PASS' ? 'Approve (Devon PASS required on this digest — Ask Devon in Execution Workspace)' : 'Approve exact digest in Execution Workspace', !__wsRelease.sealed && !__wsRelease.approved ? '__trWsSeal()' : '__trWsApprove()', __wsRelease.approved ? false : !__wsRelease.sealed ? (__wsRelease.devonVerdict === 'PASS' && !!(__wsBridge && __wsBridge.ready && !__wsBridge.dirty)) : __wsRelease.devonVerdict === 'PASS' && !(__wsBridge && __wsBridge.dirty), true)
                  + __trBtn(__wsRelease.approved && __wsRelease.zipSha256 ? 'Download ZIP' : (__wsApprovedRelease && __wsApprovedRelease.zipSha256 ? 'Download previous approved ZIP' : 'Download ZIP (approve first)'), '__trWsDownload()', !!((__wsRelease.approved && __wsRelease.zipSha256) || (__wsApprovedRelease && __wsApprovedRelease.zipSha256)), false)
                : __wsApprovedRelease
                ? __trBtn('Download previous approved ZIP', '__trWsDownload()', !!__wsApprovedRelease.zipSha256, false)
                : __trBtn(downloadOk ? 'Approved exact version' : 'Approve this exact version', '__trApprove()', canApprove, true).replace('<button', '<button data-tr-approve="1"'))
            + '</div>'
            + (rev && !downloadOk && !__wsRelease ? '<p class="text-[11px] text-amber-300 mt-2">' + __esc237(reason || '') + '</p>' : '')
            + '<label class="block text-[11px] font-medium text-slate-400 mt-3 mb-1" for="tr-note">Director note / report</label>'
            + '<textarea id="tr-note" rows="2" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200" placeholder="What did you test? What broke?">' + __esc237(__trState.note || '') + '</textarea>'
            + '<div class="mt-2">' + __trBtn('Create report', '__trReport()', !!rev || !!__wsRelease || !!__wsApprovedRelease, false) + '</div></div>';
        var body = '';
        if (__wsRelease) {
            var __wsFiles = (__wsManifest || []).map(function(f){ return '<p>' + __esc237(f.path) + ' \u00b7 ' + Number(f.bytes||0) + ' B \u00b7 sha256 ' + __esc237(f.sha256||'') + '</p>'; }).join('');
            body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 break-all">'
                + '<p><strong class="text-white">' + __esc237(__wsRelease.title || 'Workspace app') + '</strong> is the current Execution Workspace release.</p>'
                + '<p>Manifest SHA-256: ' + __esc237(__wsRelease.manifestDigest) + '</p>'
                + '<p>ZIP SHA-256: ' + __esc237(__wsRelease.zipSha256 || 'UNRUN \u2014 seal the release first') + '</p>'
                + (__wsApprovedRelease && __wsApprovedRelease.manifestDigest !== __wsRelease.manifestDigest ? '<p>Previous approved release preserved: ' + __esc237(__wsApprovedRelease.title || '') + ' \u00b7 manifest SHA-256 ' + __esc237(__wsApprovedRelease.manifestDigest) + ' \u00b7 ZIP SHA-256 ' + __esc237(__wsApprovedRelease.zipSha256 || '') + '</p>' : '')
                + (__trState.panel === 'files' ? '<p><strong class="text-white">Files</strong></p>' + (__wsFiles || '<p>File list loads with the workspace panel below.</p>')
                  : __trState.panel === 'proof' ? '<p><strong class="text-white">Proof:</strong> reviewed = previewed = packaged by manifest digest above; ZIP hash-verified on download.</p>' + (__trState.report ? '<p role="status" class="text-emerald-300"><strong>Report created</strong> — copy it below.</p><label class="block text-[11px] text-slate-400" for="tr-report-text">Report</label><textarea id="tr-report-text" rows="9" readonly class="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200">' + __esc237(__trState.report) + '</textarea><div class="mt-2">' + __trBtn('Copy report', '__trCopyReport()', true, false) + '</div>' : '<p class="text-slate-400">No report yet — write a Director note above and press Create report.</p>')
                  : __trState.panel === 'checks' ? '<p><strong class="text-white">Checks:</strong> spec-contract fields/search/edit/delete generated; bridge ' + __esc237(__wsBridge && __wsBridge.ready ? (__wsBridge.dirty ? 'Saving/Error — seal blocked' : 'Saved') : 'not connected — start preview below') + '.</p>'
                  : __trState.panel === 'code' ? '<p><strong class="text-white">Code:</strong> exact stored files are listed in Files; preview below runs those hash-verified bytes.</p>' + __wsFiles
                  : '<p>Test, seal and approve this exact release in the Execution Workspace panel below.</p>')
                + '</div>';
        } else if (__wsApprovedRelease) {
            body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 break-all">Previous approved release preserved: <strong class="text-white">' + __esc237(__wsApprovedRelease.title || 'Workspace app') + '</strong><p>Manifest SHA-256: ' + __esc237(__wsApprovedRelease.manifestDigest) + '</p><p>ZIP SHA-256: ' + __esc237(__wsApprovedRelease.zipSha256 || '') + '</p><p>A refused build never replaces your approved release. Build again in Execution Workspace below.</p></div>';
        } else if (__trState.panel === 'test') {
            body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4">'
                + '<div class="flex flex-wrap gap-2 mb-3" role="group" aria-label="Preview width">'
                + ['fit','390','320'].map(function (w) { return '<button type="button" aria-pressed="' + (__trState.width === w) + '" onclick="__trWidth(\'' + w + '\')" class="tr-action ' + (__trState.width === w ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-200') + ' px-4 py-2 rounded-lg text-xs font-semibold">' + (w === 'fit' ? 'Fit' : w + 'px') + '</button>'; }).join('')
                + '</div><p id="tr-preview-status" aria-live="polite" class="text-[11px] text-slate-400 mb-2">'
                + __esc237(denied || 'Checking exact-build identity before preview…') + '</p>'
                + '<div class="tr-frame-wrap" data-width="' + __trState.width + '"><iframe id="tr-frame" class="tr-frame" sandbox="allow-scripts allow-forms" style="pointer-events:auto;position:relative;z-index:1" title="Testing Room preview"></iframe></div>'
                + __trVisualPanel(rev, denied) + '</div>';
        } else if (__trState.panel === 'checks') {
            var rows = [];
            rows.push(['Checker', rev && !(rev.checkErrors || []).length && !rev.shapeError ? 'PASS — 0 check errors' : 'FAIL — ' + __esc237(((rev && rev.checkErrors) || []).join('; ') || (rev && rev.shapeError) || 'not checked')]);
            rows.push(['Verified', rev && rev.verified === true ? 'PASS' : 'FAIL / UNRUN']);
            rows.push(['Visual gate 390/320', rev && rev.visualGate && rev.visualGate.artifactSha256 === __trContentSha(rev)
                ? __esc237((rev.visualGate.verdict || 'UNRUN') + (rev.visualGate.widths ? ' at ' + rev.visualGate.widths.join('/') + 'px' : '') + (rev.visualGate.recordedBy ? ' by ' + rev.visualGate.recordedBy : '') + (rev.visualGate.at ? ' · ' + rev.visualGate.at : ''))
                : 'UNRUN — not recorded for this exact build (Test panel, 390px + 320px)']);
            rows.push(['Identity', __trState.identityOk ? 'PASS — previewed digest matches reviewed digest' : 'UNRUN — open Test to check identity']);
            rows.push(['Director approval', downloadOk ? 'PASS — exact version approved (ZIP hash bound)' : (__relState === 'previewed' ? 'UNRUN — previewed, approve this exact version' : 'UNRUN — not approved yet')]);
            rows.push(['Release state', __relState ? __esc237(__relState + ' (' + ((rev.release && rev.release.phase) || '') + ')') : 'UNRUN — no release record yet']);
            body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">' + rows.map(function (r) {
                return '<p class="text-xs text-slate-300"><strong class="text-white">' + r[0] + ':</strong> ' + r[1] + '</p>';
            }).join('') + '</div>';
        } else if (__trState.panel === 'code') {
            if (denied || !rev) body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-amber-300">' + __esc237(denied) + '</div>';
            else {
                var parsed = window.parseBundle(rev.content || '');
                var files = (parsed && parsed.files) || [];
                if (!__trState.codePath && files.length) __trState.codePath = (parsed.entry || files[0].path);
                var cur = files.filter(function (f) { return f.path === __trState.codePath; })[0] || files[0];
                body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4">'
                    + '<label class="block text-[11px] text-slate-400 mb-1" for="tr-code-file">File</label>'
                    + '<select id="tr-code-file" onchange="__trCode(this)" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 mb-3">'
                    + files.map(function (f) { return '<option value="' + __esc237(f.path) + '"' + (cur && f.path === cur.path ? ' selected' : '') + '>' + __esc237(f.path) + '</option>'; }).join('')
                    + '</select><pre class="tr-code text-[11px] text-slate-200 bg-slate-950 border border-slate-800 rounded-lg p-3">' + __esc237(cur ? cur.content : '') + '</pre></div>';
            }
        } else if (__trState.panel === 'files') {
            var mf = (rev && rev.bundle && rev.bundle.files) || [];
            body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 overflow-x-auto"><table class="tr-files w-full text-xs text-slate-300"><thead><tr><th class="text-left py-1">Path</th><th class="text-right py-1">Bytes</th></tr></thead><tbody>'
                + (mf.length ? mf.map(function (f) { return '<tr><td class="py-1 pr-3">' + __esc237(f.path) + (rev.bundle.entry === f.path ? ' · entry' : '') + '</td><td class="py-1 text-right">' + Number(f.bytes || 0) + '</td></tr>'; }).join('') : '<tr><td class="py-1">No files recorded.</td><td></td></tr>')
                + '</tbody></table></div>';
        } else {
            body = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2 text-xs text-slate-300">'
                + '<p><strong class="text-white">Build:</strong> ' + __esc237(window.__IDIRECTOR_BUILD__ || '') + '</p>'
                + '<p class="break-all"><strong class="text-white">Bundle digest:</strong> ' + __esc237((rev && rev.bundle && rev.bundle.digest) || 'none') + '</p>'
                + '<p class="break-all"><strong class="text-white">Content SHA-256:</strong> ' + __esc237(rev && typeof window.sha256HexSync === 'function' ? window.sha256HexSync(rev.content || '') : 'unavailable') + '</p>'
                + '<p><strong class="text-white">Reviewed = previewed:</strong> ' + (__trState.identityOk ? 'PASS' : 'UNRUN — open Test') + '</p>'
                + '<p><strong class="text-white">Release state:</strong> ' + __esc237((rev && rev.release) ? (rev.release.state + ' (' + (rev.release.phase || '') + ')') : 'UNRUN — no release record yet') + '</p>'
                + '<p class="break-all"><strong class="text-white">Release root:</strong> ' + __esc237((rev && rev.release && rev.release.root) || 'none') + '</p>'
                + '<p class="break-all"><strong class="text-white">Manifest SHA-256:</strong> ' + __esc237((rev && rev.release && rev.release.manifestSha256) || 'none') + '</p>'
                + '<p class="break-all"><strong class="text-white">Approved ZIP SHA-256:</strong> ' + __esc237((rev && rev.release && rev.release.approval && rev.release.approval.zipSha256) || 'UNRUN — approve exact version first') + '</p>'
                + '<p class="break-all"><strong class="text-white">Packaged ZIP identity:</strong> ' + __esc237((rev && rev.release && rev.release.zip) ? ('delivered ' + rev.release.zip.sha256 + ' · ' + rev.release.zip.bytes + ' bytes' + (rev.release.zip.externalRehash ? ' · external re-hash PASS' : ' · external re-hash UNRUN')) : (downloadOk ? 'UNRUN until ZIP is downloaded and re-hashed' : 'LOCKED — approve exact version first')) + '</p>'
            + (__wsRelease ? '<p class="break-all"><strong class="text-white">Execution Workspace manifest SHA-256:</strong> ' + __esc237(__wsRelease.manifestDigest) + '</p>'
                + '<p class="break-all"><strong class="text-white">Execution Workspace ZIP SHA-256:</strong> ' + __esc237(__wsRelease.zipSha256 || 'UNRUN \u2014 seal the release first') + '</p>'
                + '<p><strong class="text-white">Execution Workspace state:</strong> ' + __esc237(__wsRelease.approved ? 'approved exact digest' : __wsRelease.sealed ? 'sealed, awaiting approval' : 'built, not sealed') + '</p>' : '')
                + '<p><strong class="text-white">APK:</strong> ' + __esc237((rev && rev.release && rev.release.apk) ? ('interim receipt ' + rev.release.apk.packageId + ' ' + rev.release.apk.versionName + ' (' + rev.release.apk.versionCode + ') · ' + rev.release.apk.apkSha256) : 'not available yet — Android build service is not proven in product.') + '</p>'
                + (__trState.report ? '<p role="status" class="text-emerald-300"><strong>Report created</strong> — copy it below.</p><label class="block text-[11px] text-slate-400" for="tr-report-text">Report</label><textarea id="tr-report-text" rows="9" readonly class="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200">' + __esc237(__trState.report) + '</textarea><div class="mt-2">' + __trBtn('Copy report', '__trCopyReport()', true, false) + '</div>' : '')
                + '</div>';
        }
        host.innerHTML = head + '<div role="tablist" aria-label="Testing Room panels" class="tr-tabs flex flex-wrap gap-2 mb-3">' + tabs + '</div>' + body;
        if (__trState.panel === 'test' && rev && !denied) {
            try {
                var asm = await window.assembleDelivery(rev.content);
                var okId = !!(asm && asm.ok && typeof window.assembledMatchesRecord === 'function' && window.assembledMatchesRecord(asm, rev));
                __trState.identityOk = okId;
                __trState.assembledDigest = asm && asm.record ? asm.record.digest : null; if (okId && asm.record) rev.artifactRoot = asm.record.digest;
                __trState.contentSha256 = typeof window.sha256HexSync === 'function' ? window.sha256HexSync(rev.content || '') : null;
                var frame = document.getElementById('tr-frame');
                var status = document.getElementById('tr-preview-status');
                if (!okId) {
                    if (status) status.textContent = 'Identity FAIL — assembled files do not match the reviewed bundle, so nothing was previewed.';
                    return;
                }
                if (frame) {
                    /* Real phone layout width even on a narrower screen:
                       lay the frame out at 390/320 and scale it to fit,
                       instead of silently previewing a narrower width. */
                    var targetW = (__trState.width === '390' || __trState.width === '320') ? Number(__trState.width) : 0;
                    if (targetW) {
                        var wrap = frame.parentElement;
                        var avail = wrap ? wrap.clientWidth : targetW;
                        var scale = avail > 0 && avail < targetW ? avail / targetW : 1;
                        frame.style.width = targetW + 'px';
                        frame.style.transformOrigin = 'top left';
                        frame.style.transform = scale < 1 ? 'scale(' + scale + ')' : '';
                        if (wrap && scale < 1) wrap.style.height = Math.round(frame.offsetHeight * scale) + 'px';
                    }
                    frame.srcdoc = __trInjectShim(window.buildSandboxEntryHtml(asm), rev);
                    if (targetW && frame.clientWidth === targetW) __trVisualSeen(rev)[String(targetW)] = true;
                }
                if (status) status.textContent = 'Exact build preview · identity checked · frame ' + (frame ? frame.clientWidth : 0) + 'px wide. Test here, then approve this exact version.';
                var seenNow = __trVisualSeen(rev);
                var vgNow = rev.visualGate && rev.visualGate.artifactSha256 === __trContentSha(rev) ? rev.visualGate : null;
                var passBtn = document.querySelector('[data-tr-visual="pass"]');
                if (passBtn && seenNow['390'] && seenNow['320'] && !vgNow) {
                    passBtn.disabled = false; passBtn.removeAttribute('aria-disabled');
                    passBtn.setAttribute('onclick', "__trRecordVisual('PASS')");
                    passBtn.className = passBtn.className.replace('bg-slate-800 text-slate-500 opacity-60 cursor-not-allowed', 'bg-indigo-600 hover:bg-indigo-500 text-white');
                }
                var failBtn = document.querySelector('[data-tr-visual="fail"]');
                if (failBtn && (seenNow['390'] || seenNow['320']) && (!vgNow || vgNow.verdict !== 'FAIL')) {
                    failBtn.disabled = false; failBtn.removeAttribute('aria-disabled');
                    failBtn.setAttribute('onclick', "__trRecordVisual('FAIL')");
                    failBtn.className = failBtn.className.replace('bg-slate-800 text-slate-500 opacity-60 cursor-not-allowed', 'bg-slate-800 hover:bg-slate-700 text-slate-200');
                }
                var approveBtn = document.querySelector('[data-tr-approve="1"]');
                if (approveBtn && seenNow['390'] && seenNow['320'] && vgNow && vgNow.verdict === 'PASS' &&
                    rev.release && (rev.release.state === 'checked' || rev.release.state === 'previewed') &&
                    rev.status !== 'rejected') {
                    approveBtn.disabled = false; approveBtn.removeAttribute('aria-disabled');
                    approveBtn.setAttribute('onclick', '__trApprove()');
                    approveBtn.className = approveBtn.className.replace('bg-slate-800 text-slate-500 opacity-60 cursor-not-allowed', 'bg-indigo-600 hover:bg-indigo-500 text-white');
                }
                var vLine = document.getElementById('tr-visual-line');
                if (vLine && !vgNow) vLine.textContent = 'No visual check recorded for this exact build yet. Previewed at 390px: ' +
                    (seenNow['390'] ? 'yes' : 'not yet') + ' · 320px: ' + (seenNow['320'] ? 'yes' : 'not yet') +
                    '. Look at both widths, test add/edit/delete/filter, reload to check saved data, then record what you saw.';
            } catch (e) {
                __trState.identityOk = false;
                var st2 = document.getElementById('tr-preview-status');
                if (st2) st2.textContent = 'Preview failed: ' + (e && e.message ? e.message : e);
            }
        }
    }
    window.renderTestingRoom = renderTestingRoom;

    // ---------- Home strip ----------
    function updateHomeStrip() {
        var __state = (typeof appState !== 'undefined') ? appState : null;
        if (!__state) { try { __state = JSON.parse(localStorage.getItem('idirector-app-state-v1') || 'null'); } catch (e) {} }
        if (!__state) __state = { tasks: [], reviews: [], activity: [] };
        var pc = document.getElementById('home-pending-count');
        var __dc2 = (typeof __decisionCounts === 'function') ? __decisionCounts() : { total: 0, wsCard: false };
        var __wsCt = __dc2.wsCard ? 1 : 0;
        if (pc && pc.innerText !== String(__dc2.total)) pc.innerText = __dc2.total;
        var __db = document.getElementById('decisions-badge'); var __typingDec = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.getElementById('decisions-list') && document.getElementById('decisions-list').contains(document.activeElement); if (__db && !__typingDec && __db.innerText !== String(__dc2.total)) __db.innerText = __dc2.total;
        var bc = document.getElementById('home-board-counts');
        if (bc) {
            var c = { queued: 0, working: 0, blocked: 0, done: 0 };
            (__state.tasks || []).forEach(function (t) { if (t && !t.archived && t.status !== 'blocked' && c[t.status] !== undefined) c[t.status]++; }); c.blocked = __visibleBlocked(__state.tasks || []).length;
            var __bcTxt = c.queued + ' queued · ' + c.working + ' working · ' + c.blocked + ' blocked · ' + c.done + ' done'; if (bc.innerText !== __bcTxt) bc.innerText = __bcTxt;
            ['queued','working','blocked','done'].forEach(function (k) { var el = document.getElementById('surface-count-' + k); if (el && el.innerText !== String(c[k])) el.innerText = c[k]; });
        }
        var nd = document.getElementById('home-next-decision');
        if (nd) {
            var pend = __dc2.pending || [];
            var __blk = __dc2.blocked || [];
            var __ndTxt = __wsCt ? ' Next decision waiting: workspace app exact digest in Testing Room' : (pend.length ? ' Next decision waiting: "' + pend[0].title + '"' : (__blk.length ? ' Next decision waiting: blocked dispatch "' + __blk[0].title + '"' : '')); if (nd.innerText !== __ndTxt) nd.innerText = __ndTxt;
        }
        var lu = document.getElementById('home-last-update');
        if (lu && __state.activity && __state.activity.length && lu.innerText !== (__state.activity[0].time || '—')) lu.innerText = __state.activity[0].time || '—';
        renderDeliveryControls();
    }
    window.updateHomeStrip = updateHomeStrip;

    // ---------- Live refresh + cross-window signals ----------
    function __brainKeyPresent() {
        /* Own saved key only. The house server brain / SERVER-BRAIN
           sentinel must never read as "Brain Key Saved". */
        try { return __ownBrainKeyPresent(); } catch (e) { return false; }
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
        /* Server brain is dispatch-primary in test mode even when an
           own key is saved, so status/probe follow the same truth.
           Name kept for app-49 compatibility. */
        return !!window.__IDIRECTOR_SERVER_BRAIN__;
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
            if (__serverBrainOnly() && rec.engine !== 'server-brain' && rec.state !== 'active' && rec.state !== 'fallback')
                return { state: 'checking', engine: 'server-brain', at: 0 };
            if (!__brainKeyPresent() && vaultReady && rec.state !== 'offline' && !__serverBrainOnly())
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
        if (s.state === 'active' && s.engine === 'server-brain') { dot = 'bg-emerald-500'; cls = 'text-emerald-300'; label = 'Brain On — Ready' + when; }
        else if (s.state === 'active') { dot = 'bg-emerald-500'; cls = 'text-emerald-300'; label = 'Brain Active' + (name ? ' · ' + name : '') + when; }
        else if (s.state === 'offline' && s.engine === 'server-brain') { dot = 'bg-red-500'; cls = 'text-red-300'; label = 'Brain Offline' + when; }
        else if (s.state === 'checking' && s.engine === 'server-brain') { dot = 'bg-slate-400'; cls = 'text-slate-300'; label = 'Brain — Checking…'; }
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
        __updateBrainBadge(); try{updateHomeStrip();renderOfficeMap();}catch(e){}
        var pt = document.getElementById('tab-project');
        if (pt && !pt.classList.contains('hidden')) renderProjectFeed();
        var dt = document.getElementById('tab-decisions');
        if (dt && !dt.classList.contains('hidden')) renderDecisions();
        /* surface counts already written by updateHomeStrip above — no second write (live57 spam) */
    }
    window.renderLiveViews = renderLiveViews;
    window.__idirectorVersion = '2.49';
    __updateBrainBadge();
    renderDeliveryControls();
    __presenceBeat();
    setInterval(__presenceBeat, 2000);
    setInterval(__updateBrainBadge, 5000);
    setInterval(renderLiveViews, 2000);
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
