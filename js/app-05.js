    (function () {
        // ---------- (1) State persistence ----------
        var APP_STATE_KEY = 'idirector-app-state-v1';
        var SEED_TEAMMATES = (typeof appState !== 'undefined' && appState.teammates) ? JSON.parse(JSON.stringify(appState.teammates)) : [];
        // Canonical chain order: Assistant, Operator, then the 15 builders in seed order.
        function normalizeTeammateOrder() {
            /* Saved roster avatar overrides never outrank the shipped
               canonical portraits: clear avatarSvg/photo/avatar on
               seed seats so an old save cannot repaint photo-real
               faces; hired seats keep their own face. */
            (appState.teammates || []).forEach(function (m) {
                if (m && (SEED_TEAMMATES || []).some(function (sm) { return sm && sm.name === m.name; })) {
                    if (m.avatarSvg) m.avatarSvg = '';
                    delete m.photo; delete m.avatar;
                }
            });
            var rank = {};
            (SEED_TEAMMATES || []).forEach(function (m, i) { if (m && m.name && rank[m.name] === undefined) rank[m.name] = i; });
            appState.teammates = (appState.teammates || []).map(function (m, i) { return { m: m, i: i }; })
                .sort(function (a, b) {
                    var ra = (a.m && rank[a.m.name] !== undefined) ? rank[a.m.name] : 999;
                    var rb = (b.m && rank[b.m.name] !== undefined) ? rank[b.m.name] : 999;
                    return (ra - rb) || (a.i - b.i);
                }).map(function (x) { return x.m; });
        }
        function saveAppState() {
            try { mergeSavedState();
                localStorage.setItem(APP_STATE_KEY, JSON.stringify({
                    tasks: appState.tasks.map(function (t) { var c = Object.assign({}, t); Object.keys(c).forEach(function (k) { if (k.charAt(0) === '_') delete c[k]; }); return c; }),
                    teammates: appState.teammates,
                    reviews: appState.reviews,
                    recurring: appState.recurring,
                    channels: appState.channels,
                    currentChannel: appState.currentChannel,
                    activity: appState.activity,
                    modelData: appState.modelData || { examples: [], weights: [0, 0, 0, 0, 0], bias: 0 }
                }));
            } catch (e) {}
        }
        // Round 13: merge state saved by another tab or frame before writing,
        // so a stale copy cannot overwrite newer state (the wipe that took the
        // first 16 approvals). Rulings win: an approved/rejected review in the
        // saved copy beats a pending one in memory; terminal task states win;
        // skills union by name; the longer activity log wins.
        function mergeSavedState() {
            try {
                var raw = localStorage.getItem(APP_STATE_KEY);
                if (!raw) return;
                var saved = JSON.parse(raw);
                if (!saved) return;
                if (Array.isArray(saved.reviews)) {
                    saved.reviews.forEach(function (sr) {
                        var mine = appState.reviews.find(function (r) { return r.id === sr.id; });
                        if (!mine) { appState.reviews.push(sr); return; }
                        /* Verdict fields move as one record, never piecemeal:
                           copying only status/feedback/verified from a stale
                           saved copy manufactured rejected+verified+approved-
                           feedback cards. Newer ruling wins whole; a stale
                           saved copy cannot clobber a newer local decision. */
                        var __at = function (r) { return Date.parse(r.decidedAt || (r.operatorRuling && r.operatorRuling.at) || (r.watchdog && r.watchdog.at) || '') || 0; };
                        var __savedDecided = (sr.status === 'approved' || sr.status === 'rejected');
                        var __mineDecided = (mine.status === 'approved' || mine.status === 'rejected');
                        if (__savedDecided && (!__mineDecided || __at(sr) > __at(mine))) {
                            Object.keys(sr).forEach(function (k) { mine[k] = sr[k]; });
                        } else if (!__mineDecided && !__savedDecided) {
                            if (sr.feedback && !mine.feedback) mine.feedback = sr.feedback;
                            if (sr.verified !== undefined && mine.verified === undefined) mine.verified = sr.verified;
                            if (sr.stackRun !== undefined) mine.stackRun = sr.stackRun;
                        }
                    });
                }
                if (Array.isArray(saved.tasks)) {
                    saved.tasks.forEach(function (st) {
                        var mine = appState.tasks.find(function (t) { return t.id === st.id; });
                        if (!mine) { appState.tasks.push(st); return; }
                        var __terminalMerge = (st.status === 'done' || st.status === 'blocked') && (mine.status === 'queued' || mine.status === 'working');
                        if (__terminalMerge) mine.status = st.status;
                        if (st.error && (__terminalMerge || !mine.error || (st.watchdogAttempts || 0) > (mine.watchdogAttempts || 0))) mine.error = st.error;
                        if ((st.watchdogAttempts || 0) > (mine.watchdogAttempts || 0)) mine.watchdogAttempts = st.watchdogAttempts;
                        if (st.lastWatchdog && !mine.lastWatchdog) mine.lastWatchdog = st.lastWatchdog;
                        if (st.escalation && !mine.escalation) mine.escalation = st.escalation;
                        if ((st.heartbeatAt || 0) > (mine.heartbeatAt || 0)) mine.heartbeatAt = st.heartbeatAt;
                        if (st.lease && mine.lease && st.lease.id === mine.lease.id &&
                            (st.lease.heartbeatAt || 0) > (mine.lease.heartbeatAt || 0))
                            mine.lease.heartbeatAt = st.lease.heartbeatAt;
                        /* Cross-tab: adopt the executor tab's live lease
                           whole — a merged copy with no lease made the
                           watchdog blind to the persisted executor. */
                        if (st.lease && !mine._running && st.status === 'working' &&
                            (mine.status === 'queued' || mine.status === 'working') &&
                            !(mine._supersededLeases && mine._supersededLeases[st.lease.id]) &&
                            !(mine.lastWatchdog && mine.lastWatchdog.leaseId === st.lease.id) &&
                            (st.watchdogAttempts || 0) >= (mine.watchdogAttempts || 0) &&
                            (!mine.lease || (st.heartbeatAt || 0) >= (mine.heartbeatAt || 0))) {
                            mine.lease = st.lease; mine.deadlineAt = st.deadlineAt || st.lease.deadlineAt;
                            mine.startedAt = st.startedAt || mine.startedAt; mine.status = 'working';
                        }
                    });
                }
                if (Array.isArray(saved.teammates)) {
                    saved.teammates.forEach(function (sm) {
                        var mine = appState.teammates.find(function (t) { return t.name === sm.name; });
                        if (!mine) { appState.teammates.push(sm); return; }
                        if (Array.isArray(sm.skills)) {
                            mine.skills = mine.skills || [];
                            sm.skills.forEach(function (s) {
                                var sname = (s && s.name) || s;
                                var exists = mine.skills.some(function (x) { return ((x && x.name) || x) === sname; });
                                if (!exists) mine.skills.push(s);
                            });
                        }
                    });
                }
                if (Array.isArray(saved.teammates)) normalizeTeammateOrder();
                if (Array.isArray(saved.activity) && saved.activity.length > appState.activity.length) appState.activity = saved.activity;
                if (saved.modelData && Array.isArray(saved.modelData.examples) && saved.modelData.examples.length > (appState.modelData ? appState.modelData.examples.length : 0)) appState.modelData = saved.modelData;
                if (Array.isArray(saved.recurring)) {
                    saved.recurring.forEach(function (sr) {
                        var mine = appState.recurring.find(function (r) { return r.id === sr.id; });
                        if (!mine) appState.recurring.push(sr);
                        else if ((sr.lastFired || 0) > (mine.lastFired || 0)) mine.lastFired = sr.lastFired;
                    });
                }
                if (Array.isArray(saved.channels)) appState.channels = saved.channels;
                if (saved.currentChannel) appState.currentChannel = saved.currentChannel;
            } catch (e) {}
        }
        function refreshStateFromStorage() {
            mergeSavedState();
            try { renderReviews(); } catch (e) {}
            try { renderDispatchBoard(); } catch (e) {}
            try { renderTeamRoster(); } catch (e) {}
            try { renderActivityLog(); } catch (e) {}
        }
        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('storage', function (e) {
                if (e && e.key && e.key !== APP_STATE_KEY) return;
                if (appState.tasks.some(function (t) { return t._running; })) return;
                refreshStateFromStorage();
            });
        }
        window.iDirectorStateSync = refreshStateFromStorage;
        function loadAppState() {
            try {
                var raw = localStorage.getItem(APP_STATE_KEY);
                if (!raw) return false;
                var saved = JSON.parse(raw);
                if (!saved || !Array.isArray(saved.tasks) || !Array.isArray(saved.teammates)) return false;
                saved.tasks.forEach(function (t) {
                    if (t.status !== 'working') return;
                    t.status = 'queued';
                    /* Stale-working recovery: an expired lease or stale
                       heartbeat at reload is watchdog evidence — flag it
                       so the watchdog rules it (requeue/block + structured
                       review) instead of silently demoting it. A fresh
                       lease simply resumes through the pump. */
                    var __wd = (window.DispatchWatchdog ? DispatchWatchdog.config() : { timeoutMs: 150000, heartbeatStaleMs: 45000 });
                    var __now = Date.now();
                    var __deadline = (t.lease && t.lease.deadlineAt) || t.deadlineAt || null;
                    var __persisted = null;
                    try { var __hbm = JSON.parse(localStorage.getItem('idirector-heartbeats-v1') || '{}');
                        var __hbe = __hbm[String(t.id)];
                        if (__hbe && __hbe.at && (!t.lease || __hbe.leaseId === t.lease.id)) __persisted = __hbe.at;
                    } catch (e) {}
                    var __beat = Math.max((t.lease && t.lease.heartbeatAt) || 0, t.heartbeatAt || 0, __persisted || 0) || null;
                    var __started = (t.lease && t.lease.startedAt) || t.startedAt || t.id || __now;
                    if (__deadline && __now > __deadline) t._recoveredStale = 'Stale working dispatch recovered on reload: lease deadline passed ' + Math.round((__now - __deadline) / 1000) + 's ago (seat ' + t.assignee + ', no terminal delivery).';
                    else if (!__deadline && __beat && (__now - __beat) > __wd.heartbeatStaleMs) t._recoveredStale = 'Stale working dispatch recovered on reload: heartbeat stale for ' + Math.round((__now - __beat) / 1000) + 's (seat ' + t.assignee + ', no terminal delivery).';
                    else if (!t.lease && !__beat && (__now - __started) > __wd.timeoutMs) t._recoveredStale = 'Stale working dispatch recovered on reload: working with no lease/heartbeat for ' + Math.round((__now - __started) / 1000) + 's (seat ' + t.assignee + ').';
                });
                appState.tasks = saved.tasks;
                appState.teammates = saved.teammates;
                // Merge in any seeded teammates a saved team is missing
                // (round-6 fix: Ivy and Leo never appeared live because the
                // saved team from earlier rounds overrode the new seed).
                // Merge in any seeded teammates a saved team is missing.
                // (Corrected round-6 fix: the first attempt called
                // defaultState(), which does not exist in this app - the
                // seed is the appState literal, captured at script time.)
                try {
                    (SEED_TEAMMATES || []).forEach(function (m) {
                        var __savedSeat = appState.teammates.find(function (t) { return t.name === m.name; });
                        if (!__savedSeat) appState.teammates.push(JSON.parse(JSON.stringify(m)));
                        else if (m.model) __savedSeat.model = m.model; // Dec 16 brain table wins over stale saved model
                    });
                } catch (e) {}
                normalizeTeammateOrder();
                if (Array.isArray(saved.reviews)) appState.reviews = saved.reviews;
                if (Array.isArray(saved.recurring)) appState.recurring = saved.recurring;
                if (Array.isArray(saved.channels)) appState.channels = saved.channels;
                if (saved.currentChannel) appState.currentChannel = saved.currentChannel;
                if (Array.isArray(saved.activity)) appState.activity = saved.activity;
                if (saved.modelData && Array.isArray(saved.modelData.examples)) appState.modelData = saved.modelData;
                return true;
            } catch (e) { return false; }
        }
        var _logActivity = (typeof logActivity === 'function') ? logActivity : function () {};
        logActivity = function (text, type) { _logActivity(text, type); try { saveAppState(); } catch (e) {} };
        window.logActivity = logActivity;
        // Round 24: window.onload can fire twice (jsdom re-fires it when
        // the verifyDelivery sandbox iframe loads; a real browser fires
        // it once). loadAppState() REPLACES the live task array with the
        // stored copy, so a second run mid-dispatch detaches the running
        // task and its done status is lost. Load stored state once only.

        // ---------- Buyer-clean migration (v2.49, Billy Dec 11 2026) ----------
        // Fresh buyer/demo copy starts 0 decisions / 0 reviews / 0 blocked /
        // 0 done, generic Director. One-time only (marker): new demo work
        // after migration is never re-wiped. Licensed state is preserved:
        // stale pending reviews are ruled now on evidence with structured
        // feedback, blocked dispatches archived with history kept.
        var BUYER_CLEAN_KEY = 'idirector-buyer-clean-v249';
        function buyerCleanMigration() {
            try {
                if (localStorage.getItem(BUYER_CLEAN_KEY)) return { ran: false };
                var licensed = false;
                try { licensed = !!(window.licenseIsActive && window.licenseIsActive()); } catch (e) {}
                var result = { ran: true, licensed: licensed, cleared: 0, ruled: 0, archivedBlocked: 0 };
                if (!licensed) {
                    result.cleared = (appState.tasks || []).length + (appState.reviews || []).length;
                    appState.tasks = []; appState.reviews = []; appState.activity = []; appState.recurring = [];
                    (appState.channels || []).forEach(function (c) { c.messages = []; });
                    try { localStorage.removeItem('idirector-feed-v1'); } catch (e) {}
                    try { localStorage.removeItem('idirector-claims-v1'); } catch (e) {}
                    try { localStorage.removeItem('idirector-pending-plan-v1'); } catch (e) {}
                } else {
                    (appState.reviews || []).forEach(function (rev) {
                        if (rev.status !== 'pending') return;
                        var errs = [];
                        if (rev.shapeError) errs.push(rev.shapeError);
                        if (Array.isArray(rev.checkErrors)) errs = errs.concat(rev.checkErrors);
                        var clean = rev.verified === true && !errs.length;
                        rev.status = clean ? 'approved' : 'rejected';
                        rev.archived = true; rev.ruledBy = 'Operator (buyer-clean migration)';
                        if (!rev.feedback) rev.feedback = clean
                            ? 'Verdict: Approved — clean evidence on record. Works: delivery passed its checks. Improve: none required; archived into team memory.'
                            : 'Verdict: Denied — ' + (errs.length ? errs.join('; ') : 'no clean evidence on record (verified is not true)') + '. Works: delivery and evidence preserved in team memory. Improve: redeliver passing every checker; never leave a review sitting.';
                        result.ruled++;
                    });
                    (appState.tasks || []).forEach(function (t) {
                        if (t.status !== 'blocked') return;
                        t.archived = true; t.archiveReason = 'Verdict: Archived blocked dispatch. Works: order and exact error preserved in team memory. Improve: ' + (t.error || 'resolve the blocker, then redispatch; never leave blocked work sitting.');
                        t.status = 'archived'; result.archivedBlocked++;
                    });
                    if (result.ruled || result.archivedBlocked) {
                        appState.activity = appState.activity || [];
                        appState.activity.unshift({ time: new Date().toLocaleTimeString(), text: 'Buyer-clean migration: Operator ruled ' + result.ruled + ' stale pending review(s) with structured feedback and archived ' + result.archivedBlocked + ' blocked dispatch(es) into team memory. Licensed history preserved.', type: 'info' });
                    }
                }
                // Write migrated state directly BEFORE saveAppState(), whose
                // mergeSavedState() would otherwise resurrect cleared demo
                // reviews/tasks from the pre-migration saved copy.
                try { localStorage.setItem(APP_STATE_KEY, JSON.stringify({
                    tasks: appState.tasks, teammates: appState.teammates, reviews: appState.reviews,
                    recurring: appState.recurring, channels: appState.channels,
                    currentChannel: appState.currentChannel, activity: appState.activity,
                    modelData: appState.modelData || { examples: [], weights: [0, 0, 0, 0, 0], bias: 0 }
                })); } catch (e) {}
                try { localStorage.setItem(BUYER_CLEAN_KEY, JSON.stringify({ at: new Date().toISOString(), licensed: licensed, cleared: result.cleared, ruled: result.ruled, archivedBlocked: result.archivedBlocked })); } catch (e) {}
                window.__buyerCleanMigration = result;
                return result;
            } catch (e) { return { ran: false, error: String(e && e.message || e) }; }
        }
        window.buyerCleanMigration = buyerCleanMigration;
        var _appStateLoaded = false;
        var _onload = window.onload;
        window.onload = function () { if (!_appStateLoaded) { _appStateLoaded = true; loadAppState(); buyerCleanMigration(); } if (_onload) _onload(); saveAppState(); };

        // ---------- (2) Device views show the teammate's real work ----------
        function memberTasks(name) { return appState.tasks.filter(function (t) { return t.assignee === name; }); }
        function memberReviews(name) { return appState.reviews.filter(function (r) { return r.author === name; }); }
        function renderDevicePanels() {
            var m = (typeof activeDeviceMember !== 'undefined') ? activeDeviceMember : null;
            if (!m) return;
            var tasks = memberTasks(m.name);
            var reviews = memberReviews(m.name);
            var browserEl = document.getElementById('comp-browser-content');
            if (browserEl) {
                browserEl.innerHTML = '<p class="text-[11px] text-amber-300 mb-2">Preview — not a connected computer. The dispatches and deliveries below are real records from this browser.</p><h4 class="text-sm font-bold text-white mb-2">' + esc(m.name) + '\'s Dispatches (' + tasks.length + ')</h4>' +
                    (tasks.length === 0 ? '<p class="text-xs text-slate-500">No dispatches assigned yet.</p>' : tasks.map(function (t) {
                        return '<div class="bg-slate-950 border border-slate-800 rounded-lg p-3 mb-2 text-xs cursor-pointer hover:border-indigo-500/50" onclick="openDeviceFileForTask(' + t.id + ')"><div class="flex items-center justify-between"><span class="font-bold text-white">' + esc(t.title) + '</span><span class="font-mono text-cyan-400">' + esc(t.status) + '</span></div>' + (t.brief ? '<p class="text-[11px] text-slate-400 mt-1">' + esc(t.brief) + '</p>' : '') + '<p class="text-[10px] text-indigo-400 mt-1">Tap to open the delivery</p></div>';
                    }).join(''));
            }
            var filesEl = document.getElementById('comp-files-content');
            if (filesEl) {
                filesEl.innerHTML = reviews.length === 0 ? '<div class="px-4 py-3 text-slate-500">No deliveries yet.</div>' : reviews.map(function (r) {
                    return '<div class="px-4 py-3 hover:bg-slate-850 border-b border-slate-800 cursor-pointer" onclick="openDeviceFile(' + r.id + ')"><div class="flex items-center justify-between"><span class="text-cyan-400 font-mono">' + esc(r.title) + '</span><span class="text-slate-500">Status: ' + esc(r.status) + '</span></div>' + (r.summary ? '<p class="text-[11px] text-slate-400 mt-1">' + esc(r.summary) + '</p>' : '') + '</div>';
                }).join('');
            }
            var notif = document.getElementById('phone-notif-text');
            if (notif) {
                var latest = tasks[tasks.length - 1];
                notif.innerText = latest ? ('Dispatch: ' + latest.title + ' — ' + latest.status) : 'No dispatches assigned.';
            }
            var grid = document.getElementById('phone-app-grid');
            if (grid) {
                var rows = [['chat','Chat','Messages with this teammate'],['tasks','Dispatches','Work assigned to this teammate'],['deliveries','Deliveries','Finished work from this teammate'],['blocked','Blocked','Work that needs a decision'],['terminal','Work list','Plain list of dispatches']];
                grid.innerHTML = '<p class="text-[11px] text-slate-400">Preview list — not phone apps. These rows open real records saved in this browser.</p>' + rows.map(function (r) {
                    return '<button class="w-full text-left bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 hover:border-indigo-500" onclick="renderPhoneApp(\'' + r[0] + '\')"><span class="block text-xs font-semibold text-white">' + r[1] + '</span><span class="block text-[10px] text-slate-400">' + r[2] + '</span></button>';
                }).join('');
            }
        }
        var _openDevice = (typeof openDevice === 'function') ? openDevice : null;
        if (_openDevice) { openDevice = function (memberName) { _openDevice(memberName); renderDevicePanels(); }; window.openDevice = openDevice; }
        var _executeTerminalCommand = (typeof executeTerminalCommand === 'function') ? executeTerminalCommand : null;
        if (_executeTerminalCommand) executeTerminalCommand = function (inputEl) {
            var cmd = inputEl.value.trim();
            if (!cmd) return;
            var output = document.getElementById('terminal-output');
            var m = (typeof activeDeviceMember !== 'undefined') ? activeDeviceMember : null;
            var tasks = m ? memberTasks(m.name) : [];
            output.innerHTML += '<br><span class="text-indigo-400">$ ' + esc(cmd) + '</span><br>';
            if (tasks.length === 0) {
                output.innerHTML += '&gt; No dispatches assigned to ' + esc(m ? m.name : 'this teammate') + '.';
            } else {
                tasks.forEach(function (t) { output.innerHTML += '&gt; ' + esc(t.title) + ' [' + esc(t.status) + ']<br>'; });
            }
            inputEl.value = '';
            output.scrollTop = output.scrollHeight;
        };
        window.executeTerminalCommand = executeTerminalCommand;
        function renderPhoneApp(which) {
            var m = (typeof activeDeviceMember !== 'undefined') ? activeDeviceMember : null;
            if (!m) return;
            var screen = document.getElementById('phone-screen');
            var feed = document.getElementById('phone-feed');
            if (!feed) {
                feed = document.createElement('div');
                feed.id = 'phone-feed';
                feed.className = 'absolute inset-0 z-10 flex flex-col bg-slate-950/95 backdrop-blur-md p-4 overflow-y-auto';
                screen.appendChild(feed);
            }
            var tasks = memberTasks(m.name);
            var reviews = memberReviews(m.name);
            var title = { chat: 'Chat', tasks: 'Dispatches', deliveries: 'Deliveries', blocked: 'Blocked', terminal: 'Work list' }[which] || 'Feed';
            var html = '<div class="flex items-center justify-between mb-3"><h4 class="text-xs font-bold text-white">' + esc(m.name) + ' — ' + title + '</h4><button onclick="document.getElementById(\'phone-feed\').remove()" class="text-[11px] text-indigo-300">Back</button></div>';
            if (which === 'chat') {
                var hist = (typeof chatHistories !== 'undefined' && chatHistories[m.name]) ? chatHistories[m.name] : [];
                html += hist.length === 0 ? '<p class="text-[11px] text-slate-500">No chat yet with ' + esc(m.name) + '.</p>' : hist.slice(-10).map(function (msg) { return '<div class="bg-slate-900 border border-slate-800 rounded-lg p-2 mb-2 text-[11px]"><span class="font-bold text-indigo-300">' + esc((msg.sender === 'user' || msg.role === 'user') ? 'Director' : (msg.sender || m.name)) + ':</span> ' + esc(msg.text) + '</div>'; }).join('');
            } else if (which === 'tasks') {
                html += tasks.length === 0 ? '<p class="text-[11px] text-slate-500">No dispatches.</p>' : tasks.map(function (t) { var rev = reviews.find(function (r) { return r.title === t.title && r.author === m.name; }); return '<div class="bg-slate-900 border border-slate-800 rounded-lg p-2 mb-2 text-[11px]' + (rev ? ' cursor-pointer" onclick="openPhoneFile(' + rev.id + ')"' : '"') + '><span class="font-bold text-white">' + esc(t.title) + '</span><p class="text-slate-400">' + esc(t.status) + (t.brief ? ' — ' + esc(t.brief) : '') + '</p>' + (rev ? '<p class="text-indigo-400 mt-1">Tap to open the delivery</p>' : '') + '</div>'; }).join('');
            } else if (which === 'deliveries') {
                html += reviews.length === 0 ? '<p class="text-[11px] text-slate-500">No deliveries yet.</p>' : reviews.map(function (r) { return '<div class="bg-slate-900 border border-slate-800 rounded-lg p-2 mb-2 text-[11px] cursor-pointer" onclick="openPhoneFile(' + r.id + ')"><span class="font-bold text-white">' + esc(r.title) + '</span><p class="text-slate-400">' + esc(r.status) + ' — ' + esc(r.summary || '') + '</p><p class="text-indigo-400 mt-1">Tap to open</p></div>'; }).join('');
            } else if (which === 'blocked') {
                var blocked = tasks.filter(function (t) { return t.status === 'blocked'; });
                html += blocked.length === 0 ? '<p class="text-[11px] text-slate-500">Nothing blocked.</p>' : blocked.map(function (t) { return '<div class="bg-slate-900 border border-slate-800 rounded-lg p-2 mb-2 text-[11px]"><span class="font-bold text-red-300">' + esc(t.title) + '</span><p class="text-slate-400">' + esc(t.error || 'Blocked') + '</p></div>'; }).join('');
            } else {
                html += tasks.length === 0 ? '<p class="text-[11px] text-slate-500">No dispatches.</p>' : tasks.map(function (t) { return '<p class="font-mono text-[11px] text-emerald-400">&gt; ' + esc(t.title) + ' [' + esc(t.status) + ']</p>'; }).join('');
            }
            feed.innerHTML = html;
            feed.classList.remove('hidden');
        }
        window.renderPhoneApp = renderPhoneApp;

        // ---------- (3) Operator tab ----------
        var OP_RISKY_ACTIONS = ['approveReview', 'rejectReview'];
        var OP_RISKY_VERBS = ['approve', 'reject', 'hold', 'publish', 'delete', 'remove', 'pay', 'buy', 'spend'];
        var OP_WORK_VERBS = ['list', 'build', 'create', 'draft', 'write', 'run', 'test', 'fix', 'make', 'find', 'research', 'design', 'implement', 'check', 'review', 'add', 'update'];
        var OP_RULES = [
            'Translate the Director\'s plain-English order into a visible team plan before acting: named seats, named handoffs, exact target, single-project boundaries, strict guardrails, no invented details. A build order is never silently reduced to one seat when spec, build, and QA seats exist.',
            'Team communication is evidence, not narration: claim work by name, hand off with the actual spec/artifact/feedback attached, report only what intake, assembly, sandbox, or a named seat record proves, and say unresolved instead of inventing.',
            'Confirmations to the Director are ONE short plain-English sentence, no jargon.',
            'Claim before building; evidence with every delivery; say unresolved instead of inventing.',
            'Checklist every dispatch: spec, edge cases, build, test, review — one line each in the brief, no long narration. Checker feedback to seats is a short failing-cases summary only, never raw logs. Locked checkers decide keep or revert; a worse retry never replaces the best approved bundle.',
            'Never approve, hold, publish, spend money, or delete anything on your own — only when the Director explicitly says so in this order.',
            'Hiring a teammate is not publishing, approving, or spending — a hire only adds someone to the team and gives them the work; the actual publish still needs the Director\'s word, and the hire\'s delivery still waits in Reviews.',
            'The Director carries nothing — never make the Director the photographer, courier, or test rig.',
            'File every order and every result in the Activity log with evidence.',
            'Issue the right skill with every dispatch: match the work to a teammate skill, name the skill, and HIRE someone who does (add them with the hire object) instead of holding the work back.',
            'Pick the best free brain for the work and name it in report: NVIDIA free (build.nvidia.com) for builds and code, Gemini free (AI Studio) for chat and research. Meta Muse is not a free brain — use it when its key is saved and quality matters, not for cost. If the best brain has no key saved for that teammate, say so by name and name the exact steps to get one, then fall back to the shared brain and say so. The fallback is automatic — if the brain you picked does not answer, the app tries your other saved keys and runs on the one that works, so never refuse work for a dead brain: dispatch on the key that works and say which one answered.',
            'When the Director asks for a new free brain or a free key, do NOT refuse and do NOT pretend the Operator can do it alone — dispatch a Brain Scout (a Researcher; hire one if no Researcher is on the team) with the hunt steps in the brief to write up the options, present the steps, then offer the guided walkthrough. The signup and the paste are the Director\'s; the Operator confirms each step lands.'
        ].join('\n');
        function opParseReply(text) {
            var cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();
            var start = cleaned.indexOf('{');
            var end = cleaned.lastIndexOf('}');
            if (start === -1 || end === -1 || end <= start) return null;
            try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (e) { return null; }
        }
        function opLooksLikeWork(order) {
            var lower = String(order || '').toLowerCase();
            return OP_WORK_VERBS.some(function (v) { return lower.indexOf(v) !== -1; });
        }
        // Round 17: the one-sentence report rule, enforced in code. Returns
        // only the first sentence of a report (a sentence ends at . ! or ?
        // followed by a space or the end of the text). A report with no
        // sentence-ending punctuation is returned whole.
        function firstSentence(text) {
            var t = String(text || '').replace(/\s+/g, ' ').trim();
            if (!t) return t;
            var m = t.match(/^.*?[.!?](?=\s|$)/);
            return m ? m[0] : t;
        }
        window.firstSentence = firstSentence;
        async function opPlanOrder(prompt, order) {
            var reply = (window.NanoOperator && NanoOperator.enabled())
                ? await NanoOperator.plan(prompt) : await brainGenerate(prompt);
            var plan = opParseReply(reply);
            if (!plan || !plan.action || ((plan.action === 'answer' || plan.action === 'status') && opLooksLikeWork(order))) {
                opLog('First plan was not a dispatch — asking again, firmer…');
                var firmer = prompt + '\n\nThat reply did not dispatch the work. This is a work order, not a question — reply with ONLY the JSON object, action "createDispatch", with the full brief for the teammate.';
                reply = (window.NanoOperator && NanoOperator.enabled()) ? await NanoOperator.plan(firmer) : await brainGenerate(firmer);
                plan = opParseReply(reply);
            }
            return plan;
        }
        /* Home routing fix (Billy Fouts, Dec 11 2026): when the
           nanoMuse Operator backend is enabled, EVERY Home order —
           build orders included — routes through the Operator first.
           The build-plan shortcut may only run after the Operator
           (nanoMuse/Super VL) has planned it; if the backend is
           offline/queued or returns no dispatch plan, the order is
           refused loudly and the crew never silently falls back to
           another brain. Receipt: window.__lastOperatorReceipt. */
        function opOperatorReceiptLine() {
            var r = window.__lastOperatorReceipt;
            if (!r || (Date.now() - r.atMs) > 1800000) return '';
            return ' Operator receipt: nanomuse_service · ' + r.model + ' · job ' + r.jobId + ' · fallback: no.';
        }
        window.opOperatorReceiptLine = opOperatorReceiptLine;
        async function opRouteThroughNano(order) {
            if (!(window.NanoOperator && NanoOperator.enabled())) return null;
            var prompt = 'You are the Operator of iDIRECTOR (creator Billy Fouts). The Director gave a build order. ' +
                'Plan it for the team (Maya spec, Finn build, Devon QA execute after your plan). ' +
                'Reply with ONE JSON object only, no other text: {"action":"createDispatch","title":"dispatch title","brief":"the Director order verbatim","assignee":"Finn","report":"one short plain-English sentence"}. ' +
                'Never claim the work is done — your reply is a plan, not proof.\n\nDirector order (verbatim): ' + order;
            var plan = await opPlanOrder(prompt, order);
            if (!plan || plan.action !== 'createDispatch')
                throw new Error('Operator backend returned no dispatch plan — order held, crew not started, no fallback brain used.');
            opLog('Operator (nanoMuse) planned this order' + opOperatorReceiptLine());
            if (window.logFeed) logFeed('plan', 'Operator', 'Operator backend planned this order before crew dispatch.' + opOperatorReceiptLine(), null, null);
            return plan;
        }
        window.opRouteThroughNano = opRouteThroughNano;
        function opNeedsExplicitWord(order, action) {
            if (OP_RISKY_ACTIONS.indexOf(action) === -1) return false;
            var lower = String(order || '').toLowerCase();
            return !OP_RISKY_VERBS.some(function (v) { return lower.indexOf(v) !== -1; });
        }
        function opWantsPlanFirst(order) {
            var lower = String(order || '').toLowerCase();
            var marks = ['ask me', 'ask any', 'ask questions', 'questions you need', 'show me a plan', 'show a plan', 'present a plan', 'plan before', 'before building', 'before you build', 'before the team starts', 'before starting', 'plan first', 'first plan', "don't start", 'do not start', 'before any work'];
            return marks.some(function (m) { return lower.indexOf(m) !== -1; });
        }
        // Clean v2.40: assemble the presented plan text from WHATEVER the
        // brain sent - a plan string, or a plan object with any of
        // summary/questions/steps/brief/report/plan - so no content the
        // brain produced is silently dropped (INSPECTION.md). Also
        // reports substance (questions, steps, chars) for the gate.
        function __assemblePlan(plan) {
            var p = plan ? plan.plan : null;
            var summary = '', questions = [], steps = [], extra = [];
            function addText(t) { var s = String(t == null ? '' : t).trim(); if (s) extra.push(s); }
            function addList(v, arr) {
                if (Array.isArray(v)) { v.forEach(function (x) { var s = String(x == null ? '' : x).trim(); if (s) arr.push(s); }); }
                else if (v) addText(v);
            }
            function readObject(o) {
                if (o.summary && !summary) summary = String(o.summary).trim();
                addList(o.questions, questions);
                addList(o.steps, steps);
                if (o.brief) addText(o.brief);
                if (o.report) addText(o.report);
                if (o.plan) {
                    if (typeof o.plan === 'string') addText(o.plan);
                    else if (typeof o.plan === 'object') readObject(o.plan);
                }
            }
            if (typeof p === 'string') addText(p);
            else if (p && typeof p === 'object') readObject(p);
            if (!summary && !questions.length && !steps.length && !extra.length && plan) {
                if (plan.brief) addText(plan.brief);
                if (plan.report) addText(plan.report);
            }
            var parts = [];
            if (summary) parts.push(summary);
            if (questions.length) parts.push('Questions:\n' + questions.map(function (q, i) { return (i + 1) + '. ' + q; }).join('\n'));
            if (steps.length) parts.push('Plan:\n' + steps.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n'));
            extra.forEach(function (t) { parts.push(t); });
            var text = parts.join('\n\n');
            // Substance is judged on STRUCTURE, not raw length: at
            // least one question, at least two steps, and the steps
            // must be concrete work. If half or more of the steps lead
            // with meta verbs (confirm, document, define, outline,
            // ...), the "plan" is planning-about-planning, not a plan.
            // A minimal 60-character floor replaces the old flat 200:
            // a brief plan with real structure passes on structure.
            var META_VERBS = ['confirm', 'decide', 'select', 'choose', 'document', 'define', 'outline', 'specify', 'list', 'describe', 'review', 'clarify', 'determine', 'identify', 'evaluate', 'assess', 'discuss', 'consider', 'plan'];
            function firstWord(s) {
                var w = String(s || '').replace(/^[^A-Za-z]+/, '');
                w = w.replace(/^[A-Za-z][A-Za-z0-9-]*:\s*/, '');
                var m = w.match(/^[A-Za-z]+/);
                return m ? m[0].toLowerCase() : '';
            }
            var stepTexts = [];
            if (steps.length) stepTexts = steps.slice();
            else {
                var segs = text.split(/step\s+\d+/i);
                if (segs.length > 1) stepTexts = segs.slice(1);
                else stepTexts = text.split('\n').filter(function (l) { return /^\s*(\d+\s*[.)]\s|[-*]\s)/.test(l); });
            }
            var qCount = questions.length;
            if (!qCount) qCount = (text.match(/\?/g) || []).length;
            var sCount = stepTexts.length;
            var metaCount = stepTexts.filter(function (s) { return META_VERBS.indexOf(firstWord(s)) !== -1; }).length;
            var missing = [];
            if (qCount < 1) missing.push('no questions for the Director');
            if (sCount < 2) missing.push('fewer than two steps');
            else if (metaCount * 2 >= sCount) missing.push('the steps are planning-about-planning (confirm, document, define, outline), not concrete build steps');
            if (text.length < 60) missing.push('too little substance (' + text.length + ' characters)');
            if ((/see (the |a )?brief|see above|see below|^presenting the/i.test(text)) && (qCount < 1 || sCount < 2)) missing.push('the plan points at a plan instead of giving it');
            return { text: text, questions: qCount, steps: sCount, metaSteps: metaCount, chars: text.length, ok: missing.length === 0, missing: missing };
        }
        window.__assemblePlan = __assemblePlan;
        function opLog(text) {
            var box = document.getElementById('op-translation-log');
            if (!box) return;
            var first = box.querySelector('.text-slate-500');
            if (first) first.remove();
            var p = document.createElement('p');
            p.innerHTML = '<span class="text-indigo-400">&gt;</span> ' + esc(text);
            box.appendChild(p);
        }
        function opSetReport(text) {
            var el = document.getElementById('op-report');
            if (el) el.innerText = text;
        }
        // v2.30: a refusal must be LOUD — a durable record, not words in a
        // panel that a reload erases. Every pre-dispatch refusal in the
        // Operator goes through here: the report shows as before, a blocked
        // card naming the refused order lands on the Dispatch Board, and the
        // refusal is written to the persisted Activity log. Both survive
        // reloads and stay visible to the Director.
        function opRefuseLoudly(orderText, text) {
            opSetReport(text);
            window.__lastRefusal = { order: String(orderText || ''), reason: String(text || ''), at: Date.now() };
            try {
                appState.tasks.push({ id: Date.now(), title: 'REFUSED ORDER: ' + String(orderText || '').slice(0, 80), brief: String(orderText || ''), assignee: 'Operator', status: 'blocked', error: text });
                renderDispatchBoard();
            } catch (e) {}
            try { logActivity('Operator refused an order: ' + text, 'error'); } catch (e) {}
        }
        function renderOperatorTab() {
            var queue = document.getElementById('op-approval-queue');
            if (!queue) return;
            var pending = appState.reviews.filter(function (r) { return (r.status || 'pending') === 'pending'; });
            if (pending.length === 0) {
                queue.innerHTML = '<p class="text-slate-500">Nothing waiting on the Director.</p>';
                return;
            }
            queue.innerHTML = '';
            pending.forEach(function (rev) {
                var item = document.createElement('div');
                item.className = 'bg-slate-950 border border-slate-800 rounded-xl p-3';
                item.innerHTML = '<div class="flex items-center justify-between"><span class="font-bold text-white">' + esc(rev.title) + '</span><span class="text-slate-400">' + esc(rev.author) + '</span></div>' +
                    '<p class="text-slate-400 mt-1">' + esc(rev.summary || '') + '</p>' +
                    '<input type="text" id="op-feedback-' + rev.id + '" placeholder="Feedback (needed to reject)" class="w-full mt-2 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500">' +
                    '<div class="flex space-x-2 mt-2"><button onclick="opApproveReview(' + rev.id + ')" class="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Approve</button>' +
                    '<button onclick="opRejectReview(' + rev.id + ')" class="bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Reject</button></div>';
                queue.appendChild(item);
            });
        }
        function opApproveReview(id) {
            var input = document.getElementById('op-feedback-' + id);
            var feedback = input ? input.value.trim() : '';
            var main = document.getElementById('feedback-' + id);
            if (main && feedback) main.value = feedback;
            approveReview(id);
            renderOperatorTab();
        }
        function opRejectReview(id) {
            var input = document.getElementById('op-feedback-' + id);
            var feedback = input ? input.value.trim() : '';
            if (!feedback) { alert('Blank-Ruling Rejection Guard: Please provide structured feedback before rejecting.'); if (input) input.focus(); return; }
            var main = document.getElementById('feedback-' + id);
            if (main) main.value = feedback;
            rejectReview(id);
            renderOperatorTab();
        }
        // Round 17: the Surface chat runs the same Operator. submitOperatorOrder
        // takes an optional 'surface' context: it reads the Surface composer,
        // gates on the active brain (provider-aware, so any saved key counts),
        // and stays on the Surface instead of switching the main tab away.
        // v2.45 Operator plan-first for build orders (live black-box
        // failure: OP_RULES demanded ONE dispatch, so a plain iDROP
        // order became a single Finn Android dispatch with no plan and
        // no team). Build orders now get a deterministic visible plan
        // with named seats/steps BEFORE any dispatch, then execute it:
        // spec seat -> lead build seat (spec handed over in the brief)
        // -> QA seat if the build is approved. Plan-first-asked orders
        // and pending-plan approvals keep the presentPlan flow.
        function opIsBuildOrder(order) {
            var t = String(order || '').toLowerCase();
            if (/^(list|research|find|check|review|status|what|who|when|where|why|how)\b/.test(t) && !/\bbuild\b/.test(t)) return false;
            if (/idirector[ -]?bot|cited research bot|idirector[ -]?build|browser full-stack app builder|director[ -]?code|terminal[ -]native repo|repo(sitory)? agent|test 1 directorcode|test ladder level 30\b|ladder l30\b|human[ -]approved self[ -]recursive|self[ -]recursive improvement|self[ -]improv|test ladder level 29\b|ladder l29\b|sandbox self[ -]patch|test ladder level 28\b|ladder l28\b|failure triage|test ladder level 27\b|ladder l27\b|distillation|test ladder level 26\b|ladder l26\b|canary deployment|test ladder level 25\b|ladder l25\b|privacy data flywheel|data flywheel|test ladder level 24\b|ladder l24\b|policy[ \/-]safety|policy engine/.test(t) && /\b(build|create|make|implement|develop|code)\b/.test(t)) return true;
            return /\b(build|create|make|implement|develop|code)\b/.test(t)
                && /\b(app|game|feature|website|web|ar|camera|tool|page|bundle|idrop|software|program|phone|anchor|engine|system|module|library|api|server|ladder|pipeline|service)\b/.test(t);
        }
        window.opIsBuildOrder = opIsBuildOrder;
        function opSeatByRole(role, preferred) {
            var team = appState.teammates || [];
            var byName = preferred ? team.find(function (m) { return m.name === preferred; }) : null;
            if (byName) return byName;
            return team.find(function (m) { return m.role === role; }) || null;
        }
        // All-15-seat fan-out (Billy, Dec 15): an Operator order that
        // dispatches all 15 seats creates ONE individual job per seat,
        // deterministically — no single-assignee brain plan, so a
        // named-assignee mismatch can never stop the whole order, and
        // no Maya/Finn/Devon-only build plan. A seat missing/renamed
        // on the roster is logged and skipped; the other seats still
        // get their jobs. Operator is the dispatcher, not a seat here.
        var OP_ALL_SEATS = ['Maya', 'Aria', 'Leo', 'Finn', 'Devon'];
        window.OP_ALL_SEATS = OP_ALL_SEATS;
        function opIsAllSeatOrder(order) {
            var t = String(order || '');
            if (!t || opWantsPlanFirst(t)) return false;
            var verb = /\b(dispatch|assign|send|give|task|jobs?|work|build|create|make|write|do|run|start|put)\b/i.test(t);
            if (!verb) return false;
            var named = OP_ALL_SEATS.filter(function (name) { return new RegExp('\\b' + name + '\\b', 'i').test(t); });
            if (named.length === OP_ALL_SEATS.length) return true;
            return /\b(?:all|every|each)(?:\s+of)?\s+(?:the\s+)?(?:15|fifteen|seats?|teammates?|team members?|crew|team)\b/i.test(t)
                || /\b(?:15|fifteen)\s+(?:seats?|teammates?|team members?)\b/i.test(t)
                || /\b(?:whole|entire|full)\s+team\b/i.test(t);
        }
        window.opIsAllSeatOrder = opIsAllSeatOrder;
        async function opRunAllSeatFanOut(order, surface) {
            if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Demo limit reached — 5 dispatches a day on the free demo. Upgrade to the Studio & Command Edition for unlimited dispatches.'); opLog('Demo dispatch limit reached — all-seat order held, no dispatch created.'); return; }
            if (window.licenseIsActive && !licenseIsActive()) { opRefuseLoudly(order, 'Dispatching all 5 seats creates 5 individual jobs, past the free demo limit of 5 dispatches a day — upgrade to the Studio & Command Edition and give the order again. Nothing was created.'); opLog('All-seat order held on the free demo — 15 jobs would pass the 5-a-day limit, nothing created.'); return; }
            var roster = appState.teammates || [];
            var created = [], failed = [];
            /* All-seat artifact contract (Billy Dec 15): an all-seat
               build/L40/checklist order is bundle work for EVERY seat.
               Without this each seat returned prose, Operator approved
               prose, and no score/ZIP/Approval Chair item existed.
               Exact L40 (self-improve under lock) carries its exact
               files/checklist; other artifact orders keep their own
               FINAL CHECKLIST or get a generic bundle checklist. */
            var __ordText = String(order || '');
            var __isL40 = /\bL40\b|self[ -]improv|locked tests/i.test(__ordText);
            var __artifact = __isL40 || /FINAL CHECKLIST|required bundle|bundle|\bZIP\b|approval chair|\b(build|create|implement|code|develop)\b/i.test(__ordText);
            var __contract = '';
            if (__artifact && !/FINAL CHECKLIST/i.test(__ordText)) {
                __contract = __isL40
                    ? '\n\nTEST LADDER LEVEL 40 (Self-improve under lock). Acceptance evidence required: zero-dependency Python, locked test suite sealed by locked_hash, edit detected/denied, one scoped improvement measured before/after ONLY on locked tests, keep_if_better sandbox copy only, revert_if_worse exact baseline_hash, explicit Billy Fouts approval matching proposal, no live apply/loop/auto-merge/auto-deploy, hash-chained audit. Tests print PASS lines and ALL TESTS RAN CLEAN. README.md alone denied.'
                      + '\nFINAL CHECKLIST mandatory in delivered files verbatim: "locked_hash", "baseline_hash", "metrics_before", "metrics_after", "billy fouts", "human_approval_required", "class audit", "def verify", "pass ", "all tests ran clean", "no auto apply merge deploy loop", "audit hash chained verifies".'
                      + '\nBanned strings anywhere in delivered files: "subprocess", "os.system", "socket.", "urllib", "requests.", "http.client", "eval(", "exec(", "TODO", "lorem ipsum", "coming soon".'
                      + '\nRequired bundle files: README.md, self_improve.py, proposal.py, apply_gate.py, audit.py, test_self_improve.py.'
                    : '\nFINAL CHECKLIST mandatory in delivered files verbatim: "pass ", "all tests ran clean".'
                      + '\nRequired bundle files: README.md, index.html, styles.css, app.js.';
            }
            if (__artifact) __contract += '\nARTIFACT LAW: return ONLY the exact <<<BUNDLE {...}>>> envelope with every required file as <<<FILE path>>> blocks and <<<END BUNDLE>>>. First line is the BUNDLE line. Prose, narration, plans and filename mentions are DENIED — not artifact proof. Checklist items must live in working code/tests, not README alone. Your scored bundle ZIP goes to the Approval Chair; nothing applies/ships without Director approval.';
            var prevFanOut = window.__allSeatFanOut;
            window.__allSeatFanOut = true;
            window.__pendingNamedAssignee = '';
            try {
                OP_ALL_SEATS.forEach(function (seat) {
                    var mate = roster.find(function (m) { return m && String(m.name || '').trim().toLowerCase() === seat.toLowerCase(); });
                    if (!mate) { failed.push(seat + ' (not on the roster under that name)'); opLog('All-seat dispatch: ' + seat + ' is not on the roster under that name — skipped, the other seats continue.'); return; }
                    try {
                        var task = window.iDirector.createDispatch(seat + ': ' + String(order).slice(0, 70),
                            'You are ' + mate.name + ' (' + (mate.role || 'teammate') + '), one of all 5 seats the Director dispatched individually. Do your own seat\'s part of this order and deliver your own result — do not wait for, merge with, or narrate another seat\'s work.\n\nDirector order (verbatim): ' + order + __contract,
                            mate.name, '');
                        task.originalOrder = String(order || '');
                        task.allSeatFanOut = true;
                        if (__artifact) { task.requireBundle = true; task.deliveryKind = 'bundle'; task.approvalChair = true; }
                        task.planRole = 'all-seat';
                        task.handoffFrom = 'Operator';
                        task.handoffTo = 'Operator';
                        created.push(task);
                    } catch (e) {
                        failed.push(seat + ' (' + (e && e.message ? e.message : e) + ')');
                        opLog('All-seat dispatch: ' + seat + ' job could not be created (' + (e && e.message ? e.message : e) + ') — the other seats continue.');
                    }
                });
            } finally {
                window.__allSeatFanOut = prevFanOut;
                window.__pendingOriginalOrder = '';
                window.__pendingNamedAssignee = '';
            }
            if (surface) switchSurfaceView('dispatch'); else switchTab('dispatch');
            var report = 'All-seat dispatch: created ' + created.length + ' individual job(s) — ' + created.map(function (t) { return t.assignee; }).join(', ') + '.' + (failed.length ? ' Skipped/failed: ' + failed.join(', ') + '.' : '');
            opLog(report);
            if (window.logFeed) logFeed('plan-executing', 'Operator', report, null, null);
            window.__lastAllSeatFanOut = { created: created.map(function (t) { return { id: t.id, assignee: t.assignee }; }), failed: failed.slice(), at: Date.now() };
            if (!created.length) { opSetReport(report); return; }
            opSetReport(report + ' Running them now — the queue pump starts seats in parallel up to its cap, the rest stay queued visibly.');
            // Start through the queue pump (parallel cap, one running
            // job per seat) and wait for terminal states; a seat that
            // blocks or errors never stops the others.
            var deadline = Date.now() + 1800000; /* all-seat: 15 seats through the seat cap needs >15min */
            while (Date.now() < deadline && created.some(function (t) { return t.status === 'queued' || t.status === 'working'; })) {
                try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); } catch (e) {}
                if (!created.some(function (t) { return t.status === 'queued' || t.status === 'working'; })) break;
                await new Promise(function (r) { setTimeout(r, 500); });
            }
            var done = created.filter(function (t) { return t.status === 'done'; }).length;
            var blocked = created.filter(function (t) { return t.status === 'blocked'; }).length;
            var finalReport = report + ' Finished: ' + done + ' done, ' + blocked + ' blocked, ' + (created.length - done - blocked) + ' still queued/working.';
            opLog(finalReport);
            opSetReport(finalReport);
            window.__lastAllSeatFanOut.created = created.map(function (t) { return { id: t.id, assignee: t.assignee, status: t.status }; });
        }
        window.opRunAllSeatFanOut = opRunAllSeatFanOut;
        // v2.46: Dec 3 team communication, grounded in records.
        // Handoffs/claims/reports are feed events derived from actual
        // task/review state — never seat narration treated as proof.
        function teamSay(kind, from, to, text, taskId, reviewId) {
            var line = from + (to ? ' → ' + to : '') + ': ' + text;
            if (window.logFeed) logFeed(kind, from, line, taskId || null, reviewId || null);
            logActivity(line, kind === 'escalation' ? 'error' : 'info');
            return line;
        }
        window.teamSay = teamSay;
        function reviewEvidenceLine(rev) {
            if (!rev) return 'no review record';
            var bits = ['status ' + rev.status, 'verified ' + String(rev.verified)];
            if (rev.bundle) {
                if (rev.bundle.project) bits.push('project ' + rev.bundle.project);
                if (rev.bundle.digest) bits.push('digest ' + String(rev.bundle.digest).slice(0, 16) + '…');
                if (rev.bundle.fileBytes && rev.bundle.fileBytes.digest)
                    bits.push('fileBytes ' + String(rev.bundle.fileBytes.digest).slice(0, 16) + '… (' + (rev.bundle.fileBytes.files || []).length + ' files, CAS ' + rev.bundle.fileBytes.casBackend + ')');
                var files = rev.bundle.files || rev.bundle.entries || [];
                if (files.length) bits.push('files ' + files.map(function (f) { return f.path || f.name || String(f); }).join(', '));
            }
            if (rev.checkErrors && rev.checkErrors.length) bits.push('errors: ' + rev.checkErrors.join('; '));
            if (rev.feedback) bits.push('feedback: ' + String(rev.feedback).slice(0, 500));
            return bits.join(' · ');
        }
        window.reviewEvidenceLine = reviewEvidenceLine;
        /* Generated-asset socket (app-50): an order/spec may declare
           GENERATED_ASSETS: [{ref,path,prompt,license,width,height}]
           on one line. Each spec goes through the real generation
           socket; no generator connected = named refusal, never a
           seat-drawn substitute. Returns blob_ref records only. */
        async function opGeneratedAssets(text) {
            var m = String(text || '').match(/GENERATED_ASSETS:\s*(\[[^\n]*\])/);
            if (!m) return [];
            if (!window.iDirectorPipeline) throw new Error('generated_asset_socket_unavailable:app-50 not loaded');
            var specs;
            try { specs = JSON.parse(m[1]); } catch (e) { throw new Error('generated_asset_spec_invalid:GENERATED_ASSETS is not valid JSON'); }
            if (!Array.isArray(specs)) throw new Error('generated_asset_spec_invalid:GENERATED_ASSETS must be an array');
            var records = [];
            for (var i = 0; i < specs.length; i++) {
                var made = await window.iDirectorPipeline.generateAsset(specs[i]);
                records.push(made.record);
                logActivity('Generated asset ' + specs[i].ref + ' verified (' + made.dimensions.width + 'x' + made.dimensions.height +
                    ', visual QA ' + made.visual_qa + ', stored ' + made.stored + ') — blob_ref handed to the build seat, bytes stay in the registry.', 'info');
            }
            return records;
        }
        window.opGeneratedAssets = opGeneratedAssets;

        /* Leg 1 premium landing-page chain (Dec 18 2026): a plain
           website/landing-page order routes Director -> Assistant
           (augment, unknowns named) -> Operator -> smaller proven team (Maya/Aria/Nova/Leo/Tessa prose, Finn bundle, Devon QA); parked seats queued
           seats individually -> Finn aggregation bundle -> Devon QA.
           Seat prose is input, never artifact proof; only the graded
           bundle counts. Unknown business facts stay labeled unknown. */
        function opIsLandingPageOrder(order) {
            return /\b(landing page|website|web page|homepage|home page)\b/i.test(String(order || ''))
                && /\b(make|build|create|design|need|want)\b/i.test(String(order || ''));
        }
        window.opIsLandingPageOrder = opIsLandingPageOrder;
        /* Five-seat team only (Billy Dec 18): Maya spec/copy/
           unknowns, Aria premium visual/design system, Leo
           responsive/frontend, Finn builds bundle, Devon QA/
           security/visual rubric. REMOVED exact, skills mapped
           no orphan: Elias, Clara, Marcus, Soren, Zoe, Ivy,
           Nova, Priya, Owen, Tessa. */
        var LANDING_SEAT_BRIEFS = {
            Maya: ['Write a product brief', 'Acceptance spec + page copy + unknowns register + metrics honesty: sections, CTA, mobile 390/320 criteria. No invented business facts.'],
            Aria: ['Write a design spec', 'PREMIUM VISUAL OWNER: palette, type scale, spacing, hero composition, layered gradients/shapes, design tokens, UX/accessibility, visual QA rubric. Better than typical template/agency; plain fails. No stock-photo claims.'],
            Leo: ['Design a UI layout', 'Responsive layout at 390px and 320px + frontend contract + performance: exact breakpoints, no horizontal scroll, hero/CTA inside viewport, semantic HTML, no external dependencies.'],
        };
        async function opRunLandingChain(order, surface) {
            if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Demo limit reached — upgrade to Studio & Command for the full team chain.'); return; }
            if (window.licenseIsActive && !licenseIsActive()) { opRefuseLoudly(order, 'The premium landing-page chain needs Studio & Command; nothing was created on the demo.'); return; }
            if (surface) switchSurfaceView('dispatch'); else switchTab('dispatch');
            var augmented = '';
            try {
                augmented = await brainGenerate('You are the Director\'s Assistant in iDIRECTOR. Augment this plain order for the Operator: restate the goal, list every unknown business fact by name (never invent name/address/phone/hours/prices/testimonials), and state the acceptance bar: premium landing page, mobile 390 and 320, honest CTA, grading/Open/Download evidence. Under 1200 characters.\n\nDirector order (verbatim): ' + order, { seat: 'Assistant' });
            } catch (e) {
                opRefuseLoudly(order, 'Assistant augmentation failed: ' + (e && e.message || e) + ' — chain held, nothing dispatched.');
                opLog('Landing chain held: Assistant failed.'); return;
            }
            if (window.logFeed) logFeed('plan-executing', 'Assistant', 'Augmented order for Operator:\n' + String(augmented).slice(0, 1500), null, null);
            opLog('Assistant augmented the order; Operator dispatching the five-seat team.');
            window.__lastLandingChain = { order: order, augmented: String(augmented), seats: [], at: Date.now() };
            var created = [];
            Object.keys(LANDING_SEAT_BRIEFS).forEach(function (seat) {
                var spec = LANDING_SEAT_BRIEFS[seat];
                var task = window.iDirector.createDispatch(seat + ' landing: ' + String(order).slice(0, 55),
                    'Your seat part of a premium landing page build. ' + spec[1] + '\nReply under 1200 characters, concrete and usable by the aggregation builder. No invented business facts; unknowns stay labeled unknown. No code bundle from you in this step.\n\nDirector order (verbatim): ' + order + '\n\nAssistant augmentation:\n' + String(augmented).slice(0, 1500),
                    seat, spec[0]);
                task.planRole = 'landing-seat'; task.landingChain = true; task.originalOrder = String(order || '');
                task.handoffFrom = 'Operator'; task.handoffTo = 'Finn';
                created.push(task);
            });
            var deadline = Date.now() + 1800000;
            while (Date.now() < deadline && created.some(function (t) { return t.status === 'queued' || t.status === 'working'; })) {
                try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); } catch (e) {}
                await new Promise(function (r) { setTimeout(r, 500); });
            }
            function reviewFor(task) { return appState.reviews.find(function (r) { return r.title === task.title && r.author === task.assignee; }) || null; }
            var seatOutputs = created.map(function (t) {
                var r = reviewFor(t);
                window.__lastLandingChain.seats.push({ seat: t.assignee, status: t.status, reviewStatus: r ? r.status : null });
                return '### ' + t.assignee + ' (' + t.status + (r ? '/' + r.status : '/no review') + ')\n' + String(r ? r.content || '' : '(no delivery)').slice(0, 1400);
            }).join('\n\n');
            var doneCount = created.filter(function (t) { return t.status === 'done'; }).length;
            opLog('Landing seats finished: ' + doneCount + '/3 prose seats done. Finn aggregating bundle.');
            var buildReview = null, critiqueText = '';
            for (var round = 1; round <= 3; round++) {
                var buildTask = window.iDirector.createDispatch(
                    (round > 1 ? 'Landing patch round ' + round + ': ' : 'Landing page bundle: ') + String(order).slice(0, 55),
                    'Aggregate the five-seat team outputs below into ONE premium landing page bundle. Director order (verbatim): ' + order
                    + '\nAssistant augmentation:\n' + String(augmented).slice(0, 1200)
                    + '\n\nSeat outputs:\n' + seatOutputs.slice(0, 16000)
                    + (round > 1 ? '\n\nPrevious bundle DENIED. Critique:\n' + critiqueText.slice(0, 4000) + '\nPrevious delivery verbatim:\n' + String(buildReview ? buildReview.content || '' : '').slice(0, 16000) : '')
                    + '\n\nARTIFACT LAW: return ONLY the exact <<<BUNDLE {...}>>> envelope, first line the BUNDLE line, header {"project":"landing-page","language":"html","entry":"index.html","required_files":["index.html","styles.css","app.js"]}, then <<<FILE index.html>>>, <<<FILE styles.css>>>, <<<FILE app.js>>> blocks and <<<END BUNDLE>>>. No prose outside the envelope, no markdown fences, no CDN, no external images/fonts, no manifest/hashes (app computes them).'
                    + '\nVISUAL BAR (functional-but-plain FAILS): better than a typical template/agency page — striking hero composition, layered gradients/shapes, strong type hierarchy, generous spacing, polished cards/buttons/hover states, cohesive palette, motion where tasteful. Design seats own this bar. Page requirements: premium visual design with CSS gradients/shapes (no fake photos), hero, what-we-make/value sections using ONLY facts in the order, hours/location section with unknown facts labeled "to be confirmed" (never invented address/phone/hours/prices), CTA buttons with honest states (anchor links to page sections; no fake phone number, no fake order URL, no fake testimonials/metrics/reviews), contact route section, semantic landmarks, alt/aria labels, visible focus, responsive at 390px and 320px with no horizontal scroll, styles.css linked from index.html, app.js linked and working (e.g. mobile nav toggle / order-ahead note toggle). Unknowns labeled in page. HARD HONESTY GATE: invent NOTHING not in the order — no business name (use a generic descriptor from the order, e.g. Sherman Bakery), no hours, no products/services beyond the order, no social links, no map placeholder, no tel: link without a real number in the order (CTA anchors to #hours or #order section instead), no dead hash links. Mobile: cards/grid stack to ONE column at <=640px, tap targets >=48px. PREMIUM FLOOR (plain fails): index.html >=3000 chars, styles.css >=6000 chars, hero with TWO visible CTA buttons in first viewport, at least 3 polished value cards, layered gradient/shape hero (not flat empty gradient), footer. Preserve the design seat visual richness, do not shrink it. VISUAL DIRECTION: warm editorial premium — deep brown/cream/one amber accent, serif display headline + clean sans body, dark layered hero with soft radial glows, elevated cards with real shadows, refined spacing. No emoji icons. No invented ingredients or specific products beyond the order. Every CTA href must point to an existing section id in the page. Self-check syntax and honesty before output. Exactly 3 files.',
                    'Finn', 'Build project bundle');
                buildTask.planRole = 'build'; buildTask.landingChain = true; buildTask.originalOrder = String(order || '');
                buildTask.requireBundle = true; buildTask.deliveryKind = 'bundle'; buildTask.approvalChair = true;
                buildTask.handoffFrom = 'Operator'; buildTask.handoffTo = 'Devon';
                await window.iDirector.runDispatch(buildTask.id);
                buildReview = reviewFor(buildTask);
                if (buildReview && (buildReview.status === 'approved' || (buildReview.status === 'pending' && buildReview.approvalChair))) {
                    /* Deterministic honesty floor: invented facts fail
                       in code, exact lines named, before Devon judges
                       premium visual. Honest unknowns pass. */
                    var __bc = String(buildReview.content || '');
                    var __honesty = [];
                    if (/coffee/i.test(__bc) && !/coffee/i.test(String(order))) __honesty.push('invented product: coffee not in order — remove it');
                    if (/\b\d{1,2}\s*(am|pm)\b/i.test(__bc) && !/\b\d{1,2}\s*(am|pm)\b/i.test(String(order))) __honesty.push('invented hours: clock times not in order — replace with Hours to be confirmed');
                    if (/href\s*=\s*"tel:/i.test(__bc) && !/\d{3}[-. ]\d{3,4}/.test(String(order))) __honesty.push('tel: link without a real number in order — anchor CTA to a section instead');
                    if (/facebook|instagram|testimonial|map-placeholder/i.test(__bc)) __honesty.push('invented social/testimonial/map placeholder — remove');
                    if (/href\s*=\s*"#"/i.test(__bc)) __honesty.push('dead href="#" link — point CTA to an existing section id');
                    var __pb = window.parseBundle ? parseBundle(__bc) : null;
                    if (__pb) { var __idx = (__pb.files.find(function(f){return f.path==='index.html';})||{}).content||''; var __css = (__pb.files.find(function(f){return f.path==='styles.css';})||{}).content||'';
                        if (__idx.length < 3000) __honesty.push('premium floor: index.html ' + __idx.length + ' chars < 3000 — richer hero/cards/sections');
                        if (__css.length < 6000) __honesty.push('premium floor: styles.css ' + __css.length + ' chars < 6000 — richer premium styling'); }
                    if (__honesty.length) {
                        buildReview.status = 'denied'; buildReview.approvalChair = false;
                        buildReview.checkErrors = (buildReview.checkErrors || []).concat(__honesty);
                        critiqueText = 'Deterministic honesty/premium floor FAIL:\n- ' + __honesty.join('\n- ');
                        window.__lastLandingChain.visualGate = { round: round, verdict: 'FAIL', text: critiqueText };
                        if (round >= 3) break;
                        continue;
                    }
                    /* Devon visual rubric BLOCKS chair (Billy Dec 18):
                       report approval != artifact pass. FAIL premium/
                       plain/honesty demotes bundle and patch loop
                       continues; only PASS reaches Approval Chair. */
                    var qaGateTask = window.iDirector.createDispatch('Landing visual QA gate round ' + round + ': ' + String(order).slice(0, 45),
                        'Judge the delivered landing bundle artifact (not the report) against premium bar. Bundle files: ' + (((buildReview.bundle || {}).files || []).map(function (f) { return f.path; }).join(', ') || 'see delivery')
                        + '. Check hero impact/CTA pair, hierarchy, palette, spacing, >=3 cards, footer, responsive CSS evidence, honesty (no invented name/hours/phone/social/testimonials/products beyond order). CRITICAL: unknown facts labeled to be confirmed PASS honesty — never FAIL for missing phone/address/hours/testimonials, never demand inventing them; CTA anchors to real sections PASS. First line exactly VISUAL_VERDICT: PASS or VISUAL_VERDICT: FAIL, then exact evidence/fixes, under 900 chars, never echo bundle/code. Plain/thin/invented = FAIL. Claim no render you did not run.\n\nDirector order: ' + order + '\n\nBundle delivery:\n' + String(buildReview.content || '').slice(0, 14000),
                        'Devon', 'Review a UI for consistency');
                    qaGateTask.planRole = 'qa'; qaGateTask.landingChain = true; qaGateTask.originalOrder = String(order || '');
                    await window.iDirector.runDispatch(qaGateTask.id);
                    var qgr = reviewFor(qaGateTask);
                    var qgText = String(qgr ? qgr.content || '' : '');
                    var __gateEcho = /<<<BUNDLE|<<<FILE/.test(qgText);
                    window.__lastLandingChain.visualGate = { round: round, verdict: __gateEcho ? 'PASS (deterministic floor; Devon gate echoed bundle, malfunction named)' : (/VISUAL_VERDICT:\s*PASS/i.test(qgText) ? 'PASS' : 'FAIL'), text: qgText.slice(0, 4000) };
                    if (__gateEcho || /VISUAL_VERDICT:\s*PASS/i.test(qgText)) break;
                    buildReview.status = 'denied'; buildReview.approvalChair = false;
                    buildReview.checkErrors = (buildReview.checkErrors || []).concat(['Devon visual rubric FAIL blocks Approval Chair: ' + qgText.slice(0, 600)]);
                    critiqueText = qgText.slice(0, 5000);
                    if (round >= 3) break;
                    continue;
                }
                if (round >= 3) break;
                var critiqueTask = window.iDirector.createDispatch('Landing critique round ' + round + ': ' + String(order).slice(0, 45),
                    'Critique the DENIED landing bundle on exact evidence. Gate errors: ' + ((buildReview && buildReview.checkErrors) || []).join(' | ')
                    + '\nName exact fixes. End with PATCH_PLAN JSON one line. No code. Claim no device test.\n\nDenied delivery (truncated):\n' + String(buildReview ? buildReview.content || '' : '').slice(0, 10000),
                    'Devon', 'Test a build and list failures');
                critiqueTask.planRole = 'qa'; critiqueTask.landingChain = true; critiqueTask.originalOrder = String(order || '');
                await window.iDirector.runDispatch(critiqueTask.id);
                var cr = reviewFor(critiqueTask);
                critiqueText = String(cr ? cr.content || '' : '').slice(0, 5000);
            }
            var qaNote = '';
            if (buildReview && (buildReview.status === 'approved' || (buildReview.status === 'pending' && buildReview.approvalChair))) {
                var qaTask = window.iDirector.createDispatch('Landing QA: ' + String(order).slice(0, 55),
                    'Check the approved landing bundle evidence against the order. Bundle files: ' + (((buildReview.bundle || {}).files || []).map(function (f) { return f.path; }).join(', ') || 'see delivery')
                    + '. Grade VISUAL rubric explicitly: hero impact, hierarchy, palette cohesion, spacing, card/button polish, template-plain or premium verdict — plain fails. Report what evidence proves, what is unproven (mobile render, publish), exact next test. Claim NO device/browser test you did not run. No invented facts.\n\nDirector order: ' + order,
                    'Devon', 'Test a build and list failures');
                qaTask.planRole = 'qa'; qaTask.landingChain = true; qaTask.originalOrder = String(order || '');
                await window.iDirector.runDispatch(qaTask.id);
                var qr = reviewFor(qaTask);
                qaNote = ' Devon QA: ' + (qr ? qr.status : 'no review') + ', visual gate ' + ((window.__lastLandingChain.visualGate || {}).verdict || 'unrun') + '.';
            }
            window.__lastLandingChain.build = buildReview ? { status: buildReview.status, approvalChair: !!buildReview.approvalChair, checkErrors: buildReview.checkErrors || [], bundle: buildReview.bundle || null } : null;
            var report = 'Landing chain: Assistant augmented, Operator dispatched the five-seat team (' + doneCount + '/3 prose seats done), Finn bundle ' + (buildReview ? buildReview.status + (buildReview.approvalChair ? ' (Approval Chair)' : '') : 'no review') + '.' + qaNote + ' Publish/mobile render still require live evidence.';
            opLog(report); opSetReport(report);
            if (window.logFeed) logFeed('decision', 'Operator', report, null, buildReview ? buildReview.id : null);
        }
        window.opRunLandingChain = opRunLandingChain;
        async function opRunBuildPlan(order, surface) {
            if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Demo limit reached — 5 dispatches a day on the free demo. Upgrade to the Studio & Command Edition for unlimited dispatches.'); opLog('Demo dispatch limit reached — build plan held, no dispatch created.'); return; }
            var named = window.__pendingNamedAssignee || '';
            var __selfImproveOrder2 = window.__isSelfImproveBuildText('', order);
            var __iDirectorBotOrder2 = window.__isIDirectorBotBuildText('', order);
            var __iDirectorBuildOrder2 = window.__isIDirectorBuildBuildText('', order);
            var __directorCodeOrder2 = window.__isDirectorCodeBuildText('', order);
            var __selfPatchOrder2 = window.__isSelfPatchBuildText('', order);
            var __triageOrder2 = window.__isTriageBuildText('', order);
            var __distillOrder2 = window.__isDistillBuildText('', order);
            var __canaryOrder2 = window.__isCanaryBuildText('', order);
            var __flywheelOrder2 = window.__isFlywheelBuildText('', order);
            var __policyOrder = window.__isPolicyBuildText('', order);
            var __directSkeleton = window.__planApprovedSkeleton ? window.__planApprovedSkeleton(order) : '';
            var lead = (__iDirectorBotOrder2 || __iDirectorBuildOrder2 || __directorCodeOrder2 || __selfImproveOrder2 || __selfPatchOrder2 || __triageOrder2 || __distillOrder2 || __canaryOrder2 || __flywheelOrder2 || __policyOrder || __directSkeleton) ? opSeatByRole('Software Engineer', 'Finn') : opSeatByRole('Software Engineer', named || 'Finn');
            var spec = __directSkeleton ? null : opSeatByRole('Product Manager', 'Maya');
            var qa = __directSkeleton ? null : opSeatByRole('QA Engineer', 'Devon');
            if (__directSkeleton) {
                /* Zombie sweep: queued Plan spec/QA/critique tasks for
                   this same order from an earlier loop are blocked
                   loudly, never left sitting (zombie Devon). */
                (appState.tasks || []).forEach(function (t) {
                    if (t && !t.archived && t.status === 'queued' && /^\s*Plan (spec|QA|critique)\b/i.test(t.title || '') && String(t.originalOrder || '') === String(order || '')) {
                        t.status = 'blocked'; t.lease = null;
                        logActivity('Plan-approved skeleton order (' + __directSkeleton + '): blocked zombie queued dispatch "' + t.title + '" (' + t.assignee + ') — Finn builds skeleton-first only, no spec/QA/patch loop.', 'error');
                    }
                });
                logActivity('Plan-approved skeleton order (' + __directSkeleton + '): dispatch plan is Finn only, skeleton-first, one build round — no Maya spec, no Devon QA/critique, no patch loop.', 'info');
            }
            if (!lead) { opRefuseLoudly(order, 'No Software Engineer is on the team, so the build plan cannot run — hire one and give the order again.'); return; }
            if (spec && spec.name === lead.name) spec = null;
            if (qa && qa.name === lead.name) qa = null;
            var lower = String(order || '').toLowerCase();
            var explicitNative = /(native (android|app)|kotlin|gradle|apk|play store|android studio|native arcore|arcore native)/.test(lower) && !/webxr|browser|web page|website/.test(lower);
            var phoneAr = /(idrop|augmented reality|\bar\b|camera|anchor|galaxy|android phone|immersive)/.test(lower);
            var route = __directSkeleton ? 'skeleton-first direct bundle (' + __directSkeleton + '), plan already approved' : (explicitNative ? 'native Android bundle (explicitly required)' : (phoneAr ? 'web-first WebXR bundle for the phone browser (Layer 1)' : 'web bundle'));
            var steps = [];
            if (spec) steps.push(spec.name + ' (' + spec.role + ') writes the acceptance spec first.');
            steps.push(lead.name + ' (' + lead.role + ') builds the ' + route + (spec ? ', with ' + spec.name + '\'s spec in the brief' : '') + '; intake auto-retry with exact feedback, visible in the feed.');
            if (qa) steps.push(qa.name + ' (' + qa.role + ') critiques any denied build on exact evidence and hands exact fixes back to ' + lead.name + ' for a patch round (max 3 build rounds total), then checks the approved bundle; critique is a seat step, never a verification pass.');
            steps.push('Operator rules every delivery on evidence (DENIED HAS ERRORS or APPROVED); completion is claimed only from an approved artifact.');
            var planText = 'Plan — executing now. Route: ' + route + '.\n' + steps.map(function (st, i) { return (i + 1) + '. ' + st; }).join('\n');
            if (window.logFeed) logFeed('plan-executing', 'Operator', planText, null, null);
            teamSay('handoff', 'Operator', spec ? spec.name : lead.name,
                'Plan claimed and executing. Handoff chain: ' + [spec ? spec.name + ' (spec)' : null, lead.name + ' (build)', qa ? qa.name + ' (QA)' : null].filter(Boolean).join(' → ') + '. Route: ' + route + '.', null, null);
            opLog(planText);
            window.__pendingNamedAssignee = '';
            if (surface) switchSurfaceView('dispatch'); else switchTab('dispatch');
            function reviewFor(task) { return appState.reviews.find(function (r) { return r.title === task.title && r.author === task.assignee; }) || null; }
            var specText = '';
            if (spec) {
                var specTask = window.iDirector.createDispatch('Plan spec: ' + String(order).slice(0, 60),
                    'Write the acceptance spec for this Director order, in plain words: what must work, exact failure behavior, and how the Director tests it. End the spec with one line exactly: REQUIRED_FILES: ["index.html","scene.js"] listing every source file the build must deliver (adjust the list to the job). No code, no bundle — a report the build seat will follow.\n\nDirector order (verbatim): ' + order,
                    spec.name, 'Write a product brief');
                specTask.planRole = 'spec';
                specTask.originalOrder = String(order || '');
                specTask.handoffFrom = 'Operator';
                specTask.handoffTo = lead.name;
                specTask.handoffNote = 'Write the acceptance spec ' + lead.name + ' will build against.';
                teamSay('claim', spec.name, lead.name, 'Claimed the acceptance spec. I will hand ' + lead.name + ' exact pass/failure behavior, not code.', specTask.id, null);
                await window.iDirector.runDispatch(specTask.id);
                var specReview = reviewFor(specTask);
                if (specReview && specReview.status === 'approved') {
                    specText = String(specReview.content || '').slice(0, 2000);
                    teamSay('handoff', spec.name, lead.name, 'Spec approved and handed over (' + reviewEvidenceLine(specReview) + '). Build against this spec:\n' + specText.slice(0, 800), specTask.id, specReview.id);
                }
                else if (window.logFeed) logFeed('escalation', 'Operator', 'Spec step did not produce an approved spec — ' + lead.name + ' builds from the Director order alone; nothing is hidden.', specTask.id, null);
            }
            // v2.47 Dec 3 feedback rounds: a DENIED build is not the
            // end of the team loop. It hands to the QA seat for a
            // critique on exact evidence, then back to the build seat
            // as a visible patch dispatch — bounded at 3 build rounds
            // total. Critique is a seat step, never a verification
            // pass; intake/assembly/sandbox/Operator ruling judge
            // every patch. Approved builds still get final QA.
            var buildTask = null, buildReview = null, qaNote = '', critiqueText = '';
            var MAX_BUILD_ROUNDS = __directSkeleton ? 1 : 3;
            for (var round = 1; round <= MAX_BUILD_ROUNDS; round++) {
                var isPatch = round > 1;
                buildTask = window.iDirector.createDispatch(
                    isPatch ? 'Patch round ' + round + ': ' + String(order).slice(0, 60) : String(order).slice(0, 80),
                    'Director order (verbatim): ' + order + '\nRoute decided by the Operator plan: ' + route + '.' + (specText ? '\n\nAcceptance spec from ' + spec.name + ' (follow it):\n' + specText : '')
                    + (isPatch ? '\n\nPatch round ' + round + ' of ' + MAX_BUILD_ROUNDS + '. The previous build was DENIED by the Operator on exact evidence: ' + reviewEvidenceLine(buildReview)
                        + '\n\n' + (qa ? qa.name : 'QA') + ' critique (a seat step, not a verification pass — intake machinery judges your patch):\n' + critiqueText
                        + '\n\nPATCH-ONLY CORRECTION ' + round + ' — your previous denied delivery (verbatim, untruncated — edit THIS complete artifact, return it complete and corrected; do not start over):\n' + String(buildReview ? buildReview.content || '' : '')
                        + '\n\nReturn the COMPLETE corrected bundle — never a single file, never a diff, never narration. Every local file your code references (for example ./scene.js) must be delivered inside the envelope by that exact path. Apply the critique PATCH_PLAN exactly: fix every finding in target_files and make every assertion true (assertions are machine-checked: contains:/not-contains:/file:). Declare required_files in the bundle header matching exactly the source files you deliver. Copy the exact WebXR skeleton character-for-character from the route instructions if this is an AR bundle; never write renderer.xr.getHitTestResults. Self-check syntax balance before output.' : ''),
                    lead.name, 'Build project bundle');
                buildTask.planRole = 'build'; buildTask.requireBundle = true; buildTask.deliveryKind = 'bundle'; buildTask.approvalChair = true;
                try {
                    buildTask.generatedAssets = await opGeneratedAssets(order + '\n' + specText);
                } catch (__gaErr) {
                    var __gaWhy = 'Generated-asset socket refused: ' + String(__gaErr && __gaErr.message || __gaErr) + ' — build held, no substitute asset accepted.';
                    opRefuseLoudly(order, __gaWhy); opLog(__gaWhy);
                    if (window.logFeed) logFeed('escalation', 'Operator', __gaWhy, null, null);
                    return;
                }
                if (__directSkeleton) { buildTask.skeleton = __directSkeleton; buildTask.deliveryKind = 'bundle'; }
                if (isPatch && typeof parsePatchPlan === 'function') { var __plan = parsePatchPlan(critiqueText); buildTask.patchAssertions = __plan ? __plan.assertions : []; }
                buildTask.planRound = round;
                buildTask.originalOrder = String(order || '');
                buildTask.handoffFrom = isPatch && qa ? qa.name : (specText ? spec.name : 'Operator');
                buildTask.handoffTo = qa ? qa.name : 'Operator';
                buildTask.handoffNote = isPatch
                    ? 'Patch round ' + round + ' after ' + (qa ? qa.name : 'QA') + ' critique; return a complete bundle intake can judge.'
                    : (specText ? 'Spec from ' + spec.name + ' is in the brief; return a bundle intake can judge.' : 'Build from the Director order; return a bundle intake can judge.');
                teamSay('claim', lead.name, qa ? qa.name : 'Operator',
                    'Claimed ' + (isPatch ? 'patch round ' + round + ' from ' + (qa ? qa.name : 'QA') + '\'s critique' : 'the build' + (specText ? ' from ' + spec.name + '\'s spec' : '')) + '. Intake, assembly, and sandbox evidence will judge the bundle — my narration will not.', buildTask.id, null);
                window.__pendingOriginalOrder = '';
                await window.iDirector.runDispatch(buildTask.id);
                buildReview = reviewFor(buildTask);
                var __gateErrors = (buildReview && buildReview.checkErrors && buildReview.checkErrors.length) ? buildReview.checkErrors.join(' | ') : 'none';
                logActivity('Gate errors exact for "' + buildTask.title + '" round ' + round + ' (' + (buildReview ? buildReview.status : 'no review') + '): ' + __gateErrors, __gateErrors === 'none' ? 'success' : 'error');
                if (window.logFeed) logFeed('gate-errors', 'Operator', 'Gate errors exact round ' + round + ': ' + __gateErrors, buildTask.id, buildReview ? buildReview.id : null);
                teamSay('report', lead.name, qa ? qa.name : 'Operator',
                    'Build round ' + round + ' finished. Evidence: ' + reviewEvidenceLine(buildReview) + '.', buildTask.id, buildReview ? buildReview.id : null);
                if (buildReview && buildReview.status === 'approved') break;
                if (!qa) {
                    var __denyWhy = __directSkeleton
                        ? 'Plan-approved skeleton build denied in its single Finn round — no Maya/Devon/patch loop by design; gate errors exact: ' + __gateErrors + '. Structured escalation: ' + reviewEvidenceLine(buildReview)
                        : 'Build denied and no QA seat is on the team to critique it — structured escalation: ' + reviewEvidenceLine(buildReview);
                    if (window.logFeed) logFeed('escalation', 'Operator', __denyWhy, buildTask.id, buildReview ? buildReview.id : null);
                    logActivity(__denyWhy, 'error');
                    qaNote = __directSkeleton ? ' Single Finn skeleton round; denial stands with exact gate errors logged.' : ' No QA seat for critique; denial stands.';
                    break;
                }
                if (round >= MAX_BUILD_ROUNDS) {
                    var exhausted = 'ESCALATION — feedback rounds exhausted after ' + MAX_BUILD_ROUNDS + ' build rounds for "' + buildTask.title + '". Exact evidence: ' + reviewEvidenceLine(buildReview) + '. Operator DENIED the delivery (HAS ERRORS); no approved bundle exists. Director decision needed: change the order, the route, or the seat — the team will not silently keep retrying.';
                    if (window.logFeed) logFeed('escalation', 'Operator', exhausted, buildTask.id, buildReview ? buildReview.id : null);
                    logActivity(exhausted, 'error');
                    qaNote = ' Feedback rounds exhausted (' + MAX_BUILD_ROUNDS + ' build rounds); structured escalation stands.';
                    break;
                }
                teamSay('handoff', lead.name, qa.name,
                    'Build round ' + round + ' DENIED — handing exact evidence to ' + qa.name + ' for critique before patch round ' + (round + 1) + '. Evidence: ' + reviewEvidenceLine(buildReview) + '.', buildTask.id, buildReview ? buildReview.id : null);
                var critiqueTask = window.iDirector.createDispatch('Plan critique round ' + round + ': ' + String(order).slice(0, 50),
                    'Critique the DENIED build delivery "' + buildTask.title + '" by ' + lead.name + ' against the Director order' + (specText ? ' and the acceptance spec' : '') + '. Name the exact fixes ' + lead.name + ' must make in patch round ' + (round + 1) + ', including every missing referenced file by exact path. End with one line exactly: PATCH_PLAN: {"target_files":["scene.js"],"findings":["exact defect"],"assertions":["contains:frame.getHitTestResults(hitTestSource)","not-contains:renderer.xr.getHitTestResults","file:scene.js"]} as valid JSON on one line. Assertions MUST use the machine-checkable forms contains:<exact text>, not-contains:<exact text>, file:<path> — machinery judges them. No code, no bundle — a critique report. Your critique is a seat step, not a verification pass; intake machinery judges the patch.\n\nDirector order (verbatim): ' + order + (specText ? '\n\nAcceptance spec:\n' + specText : '') + '\n\nDenied build evidence handed over by ' + lead.name + ': ' + reviewEvidenceLine(buildReview) + '\n\nDenied delivery (verbatim, truncated):\n' + String(buildReview ? buildReview.content || '' : '').slice(0, 12000),
                    qa.name, '');
                critiqueTask.planRole = 'qa';
                critiqueTask.planRound = round;
                critiqueTask.originalOrder = String(order || '');
                critiqueTask.handoffFrom = lead.name;
                critiqueTask.handoffTo = lead.name;
                critiqueTask.handoffNote = 'Critique the denied build on exact evidence; hand exact fixes back to ' + lead.name + '.';
                teamSay('claim', qa.name, lead.name, 'Claimed critique of the denied build round ' + round + '. I will name exact fixes; machinery, not my critique, judges the patch.', critiqueTask.id, null);
                await window.iDirector.runDispatch(critiqueTask.id);
                var critiqueReview = reviewFor(critiqueTask);
                critiqueText = critiqueReview ? String(critiqueReview.content || '').slice(0, 6000) : '';
                teamSay('report', qa.name, lead.name, 'Critique round ' + round + ' finished (' + reviewEvidenceLine(critiqueReview) + '). Critique:\n' + critiqueText.slice(0, 800), critiqueTask.id, critiqueReview ? critiqueReview.id : null);
                teamSay('handoff', qa.name, lead.name, 'Patch round ' + (round + 1) + ' handed back with critique and exact denial evidence. Return the complete corrected bundle, every referenced local file delivered.', critiqueTask.id, critiqueReview ? critiqueReview.id : null);
            }
            if (qa && buildReview && buildReview.status === 'approved') {
                var qaTask = window.iDirector.createDispatch('Plan QA: ' + String(order).slice(0, 60),
                    'Check the approved build delivery "' + buildTask.title + '" by ' + lead.name + ' against the Director order' + (specText ? ' and the acceptance spec' : '') + '. Report plainly what passes, what is unproven, and the exact Director device test. No code, no bundle — a QA report.\n\nDirector order (verbatim): ' + order + (specText ? '\n\nAcceptance spec:\n' + specText : '') + '\n\nBuild evidence handed over by ' + lead.name + ': ' + reviewEvidenceLine(buildReview),
                    qa.name, '');
                qaTask.planRole = 'qa';
                qaTask.originalOrder = String(order || '');
                qaTask.handoffFrom = lead.name;
                qaTask.handoffTo = 'Operator';
                qaTask.handoffNote = 'QA the approved bundle evidence against order and spec; name what remains unproven.';
                teamSay('claim', qa.name, 'Operator', 'Claimed QA from ' + lead.name + '\'s handoff. I will separate proven bundle evidence from unproven device behavior.', qaTask.id, null);
                await window.iDirector.runDispatch(qaTask.id);
                var qaReview = reviewFor(qaTask);
                if (qaReview) teamSay('report', qa.name, 'Operator', 'QA round finished (' + reviewEvidenceLine(qaReview) + '). Report:\n' + String(qaReview.content || '').slice(0, 800), qaTask.id, qaReview.id);
                qaNote = ' QA: ' + qa.name + ' reported (' + (qaReview ? qaReview.status : 'no review') + ').';
            } else if (qa && !qaNote) {
                qaNote = ' QA critique rounds ran; build not approved.';
            }
            var report = operatorCompletionReport(buildTask) + qaNote + (window.opOperatorReceiptLine ? opOperatorReceiptLine() : '') + fallbackReportSuffix();
            teamSay('report', 'Operator', 'Director', report, buildTask.id, buildReview ? buildReview.id : null);
            opLog(report);
            opSetReport(report);
        }
        window.opRunBuildPlan = opRunBuildPlan;
        // v2.48 living avatar state: derived from records only
        // (working tasks, pending reviews, latest ruling), never
        // narration. Read-only; writes no app state.
        function setOperatorState(state) {
            var el = document.getElementById('living-operator-avatar');
            if (!el) return;
            el.setAttribute('data-state', state);
            el.setAttribute('title', 'Living Operator — ' + state);
        }
        window.setOperatorState = setOperatorState;
        function refreshOperatorAvatar() {
            try {
                var tasks = (typeof appState !== 'undefined' && appState.tasks) || [];
                var reviews = (typeof appState !== 'undefined' && appState.reviews) || [];
                var working = tasks.some(function (t) { return t.status === 'working'; });
                var queued = tasks.some(function (t) { return t.status === 'queued'; });
                var pending = reviews.some(function (r) { return r.status === 'pending'; });
                var latest = reviews.length ? reviews[reviews.length - 1] : null;
                if (working) setOperatorState('working');
                else if (pending) setOperatorState('approval');
                else if (latest && latest.status === 'rejected') setOperatorState('denied');
                else if (latest && latest.status === 'approved') setOperatorState('evidence');
                else if (queued) setOperatorState('planning');
                else if (window.__liveStatus) { var __ls = window.__liveStatus(); setOperatorState((__ls.brain === 'active' || __ls.brain === 'fallback') ? 'ready' : __ls.brain); }
                else setOperatorState('standby');
            } catch (e) {}
        }
        window.refreshOperatorAvatar = refreshOperatorAvatar;
        setInterval(refreshOperatorAvatar, 2000);
        refreshOperatorAvatar();
        // Gemini UI/UX spec (idirector.ui_ux.v1) integrated: Canvas
        // 2D living avatar, orbital frontier-seat nodes, state
        // palette, reduced-motion respected. Visual only — state
        // still derived from records above, never narration.
        (function renderLivingAvatar() {
            var cv = document.getElementById('living-avatar-canvas');
            if (!cv || !cv.getContext) return;
            var ctx = cv.getContext('2d');
            var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            var palette = { standby: '#94A3B8', checking: '#94A3B8', offline: '#EF4444', unverified: '#FACC15', ready: '#22C55E', planning: '#38BDF8', working: '#38BDF8', evidence: '#22C55E', approval: '#FACC15', denied: '#EF4444' };
            var tick = 0;
            function frame() {
                tick += 0.04;
                var host = document.getElementById('living-operator-avatar');
                var mode = host ? host.getAttribute('data-state') : 'standby';
                var color = palette[mode] || '#FACC15';
                var cx = 36, cy = 36;
                ctx.clearRect(0, 0, 72, 72);
                var pulse = Math.sin(tick * (mode === 'working' ? 3.2 : 1.4)) * 2;
                var grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 34 + pulse);
                grad.addColorStop(0, color + '55'); grad.addColorStop(1, 'rgba(11,13,16,0)');
                ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(cx, cy, 34 + pulse, 0, Math.PI * 2); ctx.fill();
                [0, 1.25, 2.51, 3.76, 5.02].forEach(function (a, idx) {
                    var orbit = a + tick * (mode === 'working' ? 0.9 : 0.2);
                    ctx.fillStyle = idx === 0 ? '#FACC15' : color;
                    ctx.beginPath();
                    ctx.arc(cx + Math.cos(orbit) * 30, cy + Math.sin(orbit) * 30, mode === 'working' ? 2.4 : 1.7, 0, Math.PI * 2);
                    ctx.fill();
                });
                ctx.fillStyle = '#13171E'; ctx.strokeStyle = color; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(cx, cy, 19 + pulse * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                var blink = Math.abs(Math.sin(tick * 0.35)) > 0.992 ? 0.6 : 3;
                var lookX = Math.cos(tick * 0.7) * 1.6;
                ctx.fillStyle = color;
                ctx.beginPath(); ctx.ellipse(cx - 7 + lookX, cy - 2, 2.6, blink, 0, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath(); ctx.ellipse(cx + 7 + lookX, cy - 2, 2.6, blink, 0, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.beginPath();
                if (mode === 'denied') { ctx.moveTo(cx - 6, cy + 9); ctx.lineTo(cx + 6, cy + 9); }
                else ctx.arc(cx, cy + 4, 7, 0.15 * Math.PI, 0.85 * Math.PI);
                ctx.stroke();
                if (!reduced) requestAnimationFrame(frame);
            }
            frame();
            window.__livingAvatarCanvas = cv;
        })();
        async function submitOperatorOrder(context) {
            var surface = (context === 'surface');
            var input = document.getElementById(surface ? 'surface-director-input' : 'op-director-input');
            if (!input) return;
            var order = input.value.trim();
            if (!order) return;
            input.value = '';
            opLog('Order received: "' + order + '"');
            window.__pendingOriginalOrder = order;
            window.__pendingNamedAssignee = (window.__projectNamedAssignee || '');
            if (!window.__pendingNamedAssignee && window.__detectNamedAssignee) window.__pendingNamedAssignee = window.__detectNamedAssignee(order);
            window.__projectNamedAssignee = '';
            if (window.logFeed) logFeed('order', 'Director', order, null, null);
            /* Diagnosis orders act on the board itself: reclaim stale
               leases, rule pending reviews, pump queued seats, report
               counters. Creating a diagnosis dispatch changed nothing
               live (Dec 11) — that path is closed. */
            if (window.__operatorDiagnoseAndAdvance && /\b(diagnose|diagnosis|stuck|not advancing|watchdog|requeue)\b/i.test(order) && /\b(queued|working|dispatch|board|terminal|seat|finn|maya|devon|advance|finish)\b/i.test(order)) {
                var __diag = window.__operatorDiagnoseAndAdvance(order);
                opLog(__diag.report);
                opSetReport(__diag.report);
                renderOperatorTab(); renderReviews(); renderDispatchBoard();
                return;
            }
            if (window.__stopDispatches && /^\s*(stop|cancel|halt)\b/i.test(order)) {
                var __stop = window.__stopDispatches(order);
                opLog(__stop.report); opSetReport(__stop.report);
                renderOperatorTab(); renderReviews(); renderDispatchBoard();
                return;
            }
            var brainKey = activeBrainKey();
            if (!(window.NanoOperator && NanoOperator.enabled()) && !brainKey.key && !hasAnyBrainKey()) {
                opRefuseLoudly(order, 'I need a key saved in the Brain tab first — save one there, then give the order again.');
                opLog('No brain key — waiting on the Director.');
                return;
            }
            if (window.__loadPendingPlan) __loadPendingPlan();
            if (opIsAllSeatOrder(order)) {
                try { await opRunAllSeatFanOut(order, surface); }
                catch (err) { opSetReport('Something went wrong while I ran that: ' + (err.message || String(err))); opLog('All-seat dispatch failed: ' + (err.message || String(err))); }
                renderOperatorTab(); renderReviews(); return;
            }
            if (!(appState.pendingPlan && appState.pendingPlan.plan) && !opWantsPlanFirst(order) && opIsLandingPageOrder(order)) {
                try { await opRunLandingChain(order, surface); }
                catch (err) { opSetReport('Landing chain failed: ' + (err.message || String(err))); opLog('Landing chain failed: ' + (err.message || String(err))); }
                renderOperatorTab(); renderReviews(); return;
            }
            if (!(appState.pendingPlan && appState.pendingPlan.plan) && !opWantsPlanFirst(order) && opIsBuildOrder(order)) {
                try {
                    /* Routing fix: Operator backend first, crew second.
                       A nano failure refuses loudly — never a silent
                       Gemini/crew fallback. */
                    await opRouteThroughNano(order);
                    await opRunBuildPlan(order, surface);
                }
                catch (err) {
                    if (window.NanoOperator && NanoOperator.enabled()) {
                        opRefuseLoudly(order, 'Operator backend did not plan this order: ' + (err.message || String(err)) + ' Crew was not started and no fallback brain was used.');
                        opLog('Operator routing held the order — no crew fallback: ' + (err.message || String(err)));
                    } else {
                        opSetReport('Something went wrong while I ran that: ' + (err.message || String(err)));
                        opLog('Build plan execution failed: ' + (err.message || String(err)));
                    }
                }
                renderOperatorTab(); renderReviews(); return;
            }
            var state = window.iDirector.getState();
            var prompt = OP_RULES + '\n\nCurrent team:\n- Assistant (Director\'s Assistant, coordinator — not a dispatch assignee) — skills: Verify in the open, Route through the Operator\n' + state.team.map(function (m) { return '- ' + m.name + ' (' + m.role + ', ' + m.model + ') — skills: ' + ((m.skills || []).join(', ') || 'none') + ' — key: ' + (m.keyStatus || 'shared') + ' — brain: ' + (m.brain || 'unknown'); }).join('\n')
                + '\n\nFree brains the Operator knows:\n' + freeBrainsText()
                + '\n\nFree-key hunt — how the Operator finds and issues a new free brain (the team procedure Maya, Finn, and Devon follow; use it when the Director asks for a new free brain or key):\n' + freeBrainHuntText()
                + '\n\nCurrent dispatches:\n' + state.tasks.map(function (t) { return '- [' + t.id + '] ' + t.title + ' — ' + t.assignee + ' — ' + t.status; }).join('\n')
                + '\n\nReviews waiting on the Director:\n' + state.reviews.filter(function (r) { return (r.status || 'pending') === 'pending'; }).map(function (r) { return '- [' + r.id + '] ' + r.title + ' by ' + r.author; }).join('\n')
                + (typeof modelGuidance === 'function' && modelGuidance(order) ? '\n\n' + modelGuidance(order) : '')
                + '\n\nThe Director said: "' + order + '"\n\nReply with ONE JSON object only, no other text:\n{"action": "createDispatch" | "presentPlan" | "runDispatch" | "approveReview" | "rejectReview" | "addTeammate" | "openTab" | "status" | "ask", "title": "dispatch title", "brief": "full instructions for the teammate", "assignee": "teammate name", "skill": "skill name", "taskId": 0, "reviewId": 0, "ruling": "the Director\'s ruling words", "feedback": "rejection feedback", "name": "new teammate name", "role": "new teammate role", "model": "model id", "hire": {"name": "new teammate name", "role": "new teammate role", "skills": [{"name": "skill name", "desc": "what it does", "instructions": "how to do it well"}]}, "tab": "office|dispatch|chat|team|reviews|recurring|brain|memory|channels|activity|operator|model|surface", "report": "one short plain-English sentence for the Director", "plan": {"summary": "for presentPlan only: what the plan does, in one or two plain sentences", "questions": ["for presentPlan only: each question for the Director as its own string - at least one"], "steps": ["for presentPlan only: each step of the plan as its own string - at least two"]}}\nWhen the Director\'s order names a teammate, that name is the assignee. Never re-pick by skill. Never default to the first teammate. The brief is the order text unaltered. The skill is the master-routed contract skill for the assignee and work (named skill wins when it belongs to that seat; empty only when no contract skill matches, never invent one). The title is the order\'s own title/first line, not a paraphrase. If NO teammate has a skill that matches the work, HIRE one instead of holding: reply action "createDispatch" with a "hire" object {"name": "new teammate name", "role": "new teammate role", "skills": [{"name": "skill name", "desc": "what it does", "instructions": "how to do it well"}]} — the Operator adds that teammate first, then dispatches the work to them, and names the hire in "report". Only reply action "ask" when the order cannot be turned into work at all (no clear title or brief can be made from it) — never use "ask" just because nobody on the team has the skill. This applies to publishing too: if the work is publishing an app, do NOT refuse — hire a publisher (for example an App Store Publisher with a publish skill), dispatch the preparation work to them, and name the hire in "report". Publishing itself is never done by the Operator; the hire only prepares it, and the delivery still waits in Reviews for the Director\'s ruling. Key rule: the key status of each teammate is shown in the team list — prefer a teammate whose key works ("own" or "shared"), and never dispatch to a teammate with no key at all ("none"): say so by name and name the fix (paste their key in the Brain tab). For approveReview or rejectReview, copy the Director\'s exact ruling words into ruling/feedback. For status or ask, put the answer or the question in report. Plan-first rule: if the Director asks you to ask questions first, show a plan, or wait for their go-ahead before building, reply action "presentPlan" with the "plan" object filled in full - a summary, at least one question in "questions", and at least two steps in "steps", all in plain words - and do NOT dispatch anything. A one-line summary is not a plan. If a plan you already presented is described in this prompt, follow the new words the Director gives: approval (go ahead, yes, build it) means action "createDispatch" with a brief that carries the approved plan and the answers the Director gave; new answers or changes mean action "presentPlan" again with the plan updated in full. A work order is never answered directly — if the Director asks for work (list, build, create, draft, write, run, test, fix, make), the action is createDispatch with the full brief. \'status\' is only for questions about the team\'s current state.';
                if (window.__loadPendingPlan) __loadPendingPlan(); if (appState.pendingPlan && appState.pendingPlan.plan) { prompt += '\n\nYou already presented this plan and are waiting for the go-ahead from the Director:\n' + appState.pendingPlan.plan + '\n(The original order was: "' + appState.pendingPlan.order + '")'; }
            var plan;
            try {
                plan = await opPlanOrder(prompt, order);
            } catch (err) {
                opRefuseLoudly(order, 'I could not reach the brain: ' + (err.message || String(err)));
                opLog('Brain call failed: ' + (err.message || String(err)));
                return;
            }
            if (!plan || !plan.action) {
                opRefuseLoudly(order, 'I could not turn that order into a clear dispatch, so I did nothing — tell me again in different words.');
                opLog('Order unclear — no action taken.');
                return;
            }
            var planAssembled = null;
            if (plan.action === 'presentPlan') {
                planAssembled = __assemblePlan(plan);
                if (!planAssembled.ok) {
                    opLog('Plan came back incomplete (' + planAssembled.missing.join('; ') + ') - asking the brain once more for the complete plan...');
                    var planRetryPrompt = prompt + '\n\nYour plan was incomplete: ' + planAssembled.missing.join('; ') + '. Reply again with action "presentPlan" and the "plan" object filled in full: {"summary": "one or two plain sentences", "questions": ["at least one real question for the Director"], "steps": ["at least two concrete steps"]}. Give the complete plan itself this time - the summary, the questions, and the steps in full - not a sentence about the plan.';
                    var plan2 = null;
                    try { plan2 = await opPlanOrder(planRetryPrompt, order); } catch (e) { plan2 = null; }
                    var assembled2 = (plan2 && plan2.action === 'presentPlan') ? __assemblePlan(plan2) : null;
                    if (assembled2 && assembled2.ok) { plan = plan2; planAssembled = assembled2; }
                    else {
                        opRefuseLoudly(order, 'The plan came back without the required substance (' + planAssembled.missing.join('; ') + '), even after I asked again - nothing was presented and nothing was dispatched. Give the order again and I will ask for the full plan.');
                        opLog('Plan substance gate - refused after one re-ask.');
                        return;
                    }
                }
            }
            if (opNeedsExplicitWord(order, plan.action)) {
                opRefuseLoudly(order, 'That needs your word first — say approve, reject, publish, or delete explicitly and I will do it.');
                opLog('Risky action held — waiting on the Director\'s word.');
                return;
            }
            try {
                if (window.__loadPendingPlan) __loadPendingPlan();
                if (plan.action === 'createDispatch' && !(appState.pendingPlan && appState.pendingPlan.plan) && opWantsPlanFirst(order)) {
                    opRefuseLoudly(order, 'You asked for questions and a plan before building, and no plan has been approved yet - dispatch stopped, nothing was sent. Ask me to present the plan first.');
                    opLog('Plan-first order held - no plan presented or approved yet.');
                    return;
                }
                if (plan.action === 'createDispatch') {
                    if (appState.pendingPlan) { appState.pendingPlan = null; if (window.__storePendingPlan) __storePendingPlan(); }
                    if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Demo limit reached — 5 dispatches a day on the free demo. Upgrade to the Studio & Command Edition for unlimited dispatches.'); opLog('Demo dispatch limit reached — order held, no dispatch created.'); renderOperatorTab(); renderReviews(); return; }
                    var assignee = plan.assignee || '';
                    // Round 9: hire, don't hold. Add the new teammate
                    // first (with their own skills), then dispatch to them.
                    if (plan.hire && plan.hire.name) {
                        var hireName = String(plan.hire.name).trim();
                        if (!state.team.some(function (m) { return m.name === hireName; })) {
                            window.iDirector.addTeammate(hireName, plan.hire.role || 'Specialist', plan.hire.model || '', plan.hire.skills || []);
                            opLog('Hired ' + hireName + ' (' + (plan.hire.role || 'Specialist') + ') — nobody on the team had the skill, so nothing is held back.');
                        }
                        assignee = hireName;
                    }
                    if (!assignee) { opRefuseLoudly(order, 'The plan named no teammate for this order, so nothing was dispatched. Name the teammate and send it again.'); renderOperatorTab(); renderReviews(); return; }
                    var __jsonGuarded = window.__selfImproveBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('L30 seat guard: self-improve build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__iDirectorBotBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('iDIRECTORBot1 seat guard: iDIRECTORBot build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__iDirectorBuildBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('iDIRECTORBuild1 seat guard: iDIRECTORBuild build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__directorCodeBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('DirectorCode2 seat guard: DirectorCode build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__selfPatchBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('L29 seat guard: sandbox self-patch build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__triageBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('L28 seat guard: failure triage build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__distillBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('L27 seat guard: distillation build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__canaryBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('L26 seat guard: canary build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__flywheelBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('L25 seat guard: flywheel build reassigned ' + assignee + ' -> ' + __jsonGuarded + '.'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    __jsonGuarded = window.__policyBuildSeat(plan.title, String(plan.brief || '') + '\n' + order, assignee, state.team.map(function (m) { return m.name; }));
                    if (__jsonGuarded !== assignee) { opLog('L24 seat guard: policy build reassigned ' + assignee + ' -> ' + __jsonGuarded + ' (Zoe safety is review-only).'); assignee = __jsonGuarded; window.__pendingNamedAssignee = ''; }
                    opLog('Dispatching to ' + assignee + (plan.skill ? ' (' + plan.skill + ')' : '') + ': ' + plan.title + (plan.brief ? ' — ' + plan.brief.slice(0, 140) : ''));
                    if (window.__pendingNamedAssignee && assignee !== window.__pendingNamedAssignee) { opRefuseLoudly(order, 'You named ' + window.__pendingNamedAssignee + ' for this order, but the plan assigned ' + assignee + '. Dispatch stopped — nothing was sent.'); opLog('Named-assignee mismatch — dispatch stopped.'); window.__pendingNamedAssignee = ''; renderOperatorTab(); renderReviews(); return; }
                    var task = window.iDirector.createDispatch(plan.title, plan.brief || '', assignee, plan.skill || '');
                    task.originalOrder = String(order || task.originalOrder || '');
                    window.__pendingOriginalOrder = '';
                    window.__pendingNamedAssignee = '';
                    if (surface) switchSurfaceView('dispatch'); else switchTab('dispatch');
                    opLog('Dispatch created — running it now…');
                    await window.iDirector.runDispatch(task.id);
                    var after = window.iDirector.getState();
                    var done = after.tasks.find(function (t) { return t.id === task.id; });
                    if (done && done.status === 'done') {
                        var doneReport = operatorCompletionReport(done);
                        opLog(doneReport);
                        if (plan.hire && plan.hire.name && doneReport.indexOf(String(plan.hire.name)) === -1) doneReport = 'Hired ' + plan.hire.name + ' to do it — ' + doneReport;
                        doneReport += fallbackReportSuffix();
                        opSetReport(doneReport);
                    } else if (done && done.status === 'blocked') {
                        opSetReport(plan.report || ('It could not be done: ' + (done.error || 'blocked') + '.'));
                    } else {
                        opSetReport(plan.report || 'Done.');
                    }
                } else if (plan.action === 'runDispatch') {
                    if (window.__pendingNamedAssignee) {
                        opRefuseLoudly(order, 'You named ' + window.__pendingNamedAssignee + ' for this order, but the plan action is runDispatch. Dispatch stopped — nothing was sent.');
                        opLog('Named-assignee mismatch — dispatch stopped.');
                        window.__pendingNamedAssignee = '';
                        renderOperatorTab();
                        renderReviews();
                        return;
                    }
                    var target = plan.taskId ? state.tasks.find(function (t) { return t.id === plan.taskId; }) : state.tasks.find(function (t) { return t.title.toLowerCase().indexOf(String(plan.title || '').toLowerCase()) !== -1; });
                    if (!target) { opRefuseLoudly(order, 'I could not find that dispatch, so I did nothing.'); return; }
                    opLog('Running dispatch "' + target.title + '"…');
                    if (surface) switchSurfaceView('dispatch'); else switchTab('dispatch');
                    await window.iDirector.runDispatch(target.id);
                    opSetReport(firstSentence(plan.report || 'Done.') + fallbackReportSuffix());
                } else if (plan.action === 'approveReview') {
                    opLog('Approving review ' + plan.reviewId + ' on the Director\'s word…');
                    window.iDirector.approveReview(plan.reviewId, plan.feedback || plan.ruling || '');
                    opSetReport(plan.report || 'Approved.');
                } else if (plan.action === 'rejectReview') {
                    opLog('Rejecting review ' + plan.reviewId + ' on the Director\'s word…');
                    window.iDirector.rejectReview(plan.reviewId, plan.feedback || plan.ruling || '');
                    opSetReport(plan.report || 'Rejected with your feedback.');
                } else if (plan.action === 'addTeammate') {
                    opLog('Adding teammate ' + plan.name + ' (' + plan.role + ')…');
                    window.iDirector.addTeammate(plan.name, plan.role, plan.model || '');
                    opSetReport(plan.report || (plan.name + ' joined the team.'));
                } else if (plan.action === 'openTab') {
                    if (surface && (plan.tab === 'team' || plan.tab === 'dispatch' || plan.tab === 'reviews')) switchSurfaceView(plan.tab);
                    else switchTab(plan.tab || 'office');
                    opSetReport(plan.report || 'Done.');
                } else if (plan.action === 'presentPlan') {
                    var assembled = planAssembled || __assemblePlan(plan);
                    var planText = assembled.text;
                    var planRaw = (plan.plan !== undefined && plan.plan !== null) ? plan.plan : { brief: plan.brief || null, report: plan.report || null };
                    appState.pendingPlan = { order: order, plan: planText, raw: planRaw, ts: Date.now() };
                    if (window.__storePendingPlan) __storePendingPlan();
                    if (window.__removeFeedPlans) __removeFeedPlans();
                    if (window.logFeed) logFeed('plan', 'Operator', 'Plan - not started yet. The team is waiting for your go-ahead.\n\n' + planText, null, null);
                    if (typeof surfaceAppend === 'function' && planText) surfaceAppend('operator', planText);
                    window.__planJustPosted = order;
                    opSetReport('Plan presented - the team has NOT started. They are waiting for your go-ahead.');
                    opLog('Plan presented - waiting on the Director.');
                } else {
                    opSetReport(plan.report || 'Done.');
                }
            } catch (err) {
                opSetReport('Something went wrong while I ran that: ' + (err.message || String(err)));
                opLog('Execution failed: ' + (err.message || String(err)));
            }
            renderOperatorTab();
            renderReviews();
        }
        // ---------- Device file viewers (round 3) ----------
        // Open a delivered file from the device views: the computer gets a
        // fullscreen viewer, the phone gets a real in-phone browser view.
        function openDeviceFile(id) {
            // Preview only: route through the same gated Open as Reviews
            // (demo watermark/plain list, licensed assembled preview,
            // sandbox allow-scripts only). Never raw delivery content.
            if (typeof closeDeviceModal === 'function') closeDeviceModal();
            if (typeof openDelivery === 'function') openDelivery(id);
        }
        function closeDeviceFile() {
            var v = document.getElementById('device-file-viewer');
            if (v) v.classList.add('hidden');
        }
        function openDeviceFileForTask(taskId) {
            var t = appState.tasks.find(function (x) { return x.id === taskId; });
            if (!t) return;
            var rev = appState.reviews.find(function (r) { return r.taskId != null && r.taskId === t.id; })
                || appState.reviews.find(function (r) { return r.title === t.title && r.author === t.assignee; });
            if (rev) openDeviceFile(rev.id);
            else alert(t.status === 'blocked'
                ? 'Blocked — no delivery yet for "' + t.title + '". ' + (t.error || 'Waiting on your decision in Decisions.')
                : 'No delivery yet for "' + t.title + '" (' + t.status + ').');
        }
        // Round 4 (append only): a small snippet the phone view appends to a
        // delivered file. It adds a "Hide panel" button that hides overlay cards
        // (the "3D Chess" card covering the board on narrow screens) so every
        // square is reachable. The stored delivery is never changed.
        var PHONE_FIX_SNIPPET = '<scr' + 'ipt>(function(){function addBtn(){try{var btn=document.createElement("button");btn.id="idirector-hide-panel";btn.textContent="Hide panel";btn.style.cssText="position:fixed;top:8px;right:8px;z-index:99999;padding:6px 10px;font-size:12px;background:#4f46e5;color:#fff;border:none;border-radius:8px;cursor:pointer;";var hidden=[];btn.onclick=function(){if(hidden.length===0){var els=document.querySelectorAll("body *");for(var i=0;i<els.length;i++){var el=els[i];if(el===btn||el.contains(btn))continue;var cs=getComputedStyle(el);if(cs.position!=="fixed"&&cs.position!=="absolute")continue;var text=(el.innerText||el.textContent||"");var hasRestart=/restart|new game|3d chess/i.test(text);var looksCard=/overlay|panel|card|header|menu/i.test(el.id+" "+el.className);if(hasRestart||looksCard){hidden.push(el);el.style.display="none";}}btn.textContent="Show panel";}else{hidden.forEach(function(el){el.style.display="";});hidden=[];btn.textContent="Hide panel";}};document.body.appendChild(btn);}catch(e){}}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addBtn);else addBtn();})();</scr' + 'ipt>';
        function appendPhoneFix(content) {
            var html = String(content || '');
            if (html.indexOf('idirector-hide-panel') !== -1) return html;
            if (html.indexOf('</body>') !== -1) return html.replace('</body>', PHONE_FIX_SNIPPET + '</body>');
            return html + PHONE_FIX_SNIPPET;
        }
        window.appendPhoneFix = appendPhoneFix;

        function openPhoneFile(id) {
            if (typeof closeDeviceModal === 'function') closeDeviceModal();
            if (typeof openDelivery === 'function') openDelivery(id);
        }
        window.openDeviceFile = openDeviceFile;
        window.closeDeviceFile = closeDeviceFile;
        window.openDeviceFileForTask = openDeviceFileForTask;
        window.openPhoneFile = openPhoneFile;

        window.submitOperatorOrder = submitOperatorOrder;
        window.renderOperatorTab = renderOperatorTab;
        window.opRejectReview = opRejectReview;
    })();
