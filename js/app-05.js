    (function () {
        // ---------- (1) State persistence ----------
        var APP_STATE_KEY = 'idirector-app-state-v1';
        var SEED_TEAMMATES = (typeof appState !== 'undefined' && appState.teammates) ? JSON.parse(JSON.stringify(appState.teammates)) : [];
        // Canonical chain order: Assistant, Operator, then the 5 builders in seed order.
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
                        var __savedDecided = (sr.status === 'approved' || sr.status === 'rejected' || sr.status === 'denied');
                        var __mineDecided = (mine.status === 'approved' || mine.status === 'rejected' || mine.status === 'denied');
                        if (__savedDecided && __at(sr) > __at(mine) && !(/^\s*VERDICT:\s*FAIL\b/im.test(String(mine.content||'')) && sr.status==='approved')) { /* stale saved ruling never clobbers a newer in-memory merge/gate verdict (run7/8: rejected+verified=false resurrected over PASS) */
                            Object.keys(sr).forEach(function (k) { mine[k] = sr[k]; });
                        } else if (!__mineDecided && !__savedDecided) {
                            if (sr.feedback && !mine.feedback) mine.feedback = sr.feedback;
                            if (sr.verified !== undefined && mine.verified === undefined) mine.verified = sr.verified;
                            if (sr.stackRun !== undefined) mine.stackRun = sr.stackRun;
                        }
                        /* Cross-tab visualGate: a gate verdict recorded
                           in another tab (Testing Room) must survive
                           this tab's save — the merge above never
                           carried it, so any stale-tab save wiped it.
                           Fill-only (a local gate is never overwritten
                           here) and identical content bytes only, so a
                           gate can never migrate onto another artifact;
                           use sites still re-check artifactSha256. */
                        if (!mine.visualGate && sr.visualGate && sr.visualGate.artifactSha256 &&
                            typeof sr.content === 'string' && sr.content && sr.content === mine.content)
                            mine.visualGate = sr.visualGate;
                        /* Cross-tab release record (049 slices 1-2): the
                           frozen manifest + state machine ride the same
                           save path. Adopt only for identical content
                           bytes; terminal (denied/superseded) wins over
                           a stale non-terminal copy of the same release;
                           same-release histories union append-only;
                           approval survives only when its root matches
                           the release root. */
                        if (sr.release && sr.release.schema === 'idirector-release/1' &&
                            typeof sr.content === 'string' && sr.content && sr.content === mine.content) {
                            var __srRel = sr.release, __myRel = mine.release;
                            var __terminal = function (r) { return r && (r.state === 'denied' || r.state === 'superseded'); };
                            var __rank = { candidate: 0, checked: 1, previewed: 2, 'director-approved': 3, 'zip-delivered': 4, 'apk-delivered': 5, 'device-confirmed': 6 };
                            if (!__myRel || __myRel.schema !== 'idirector-release/1') {
                                mine.release = __srRel;
                            } else if (__myRel.releaseId === __srRel.releaseId) {
                                if (__terminal(__srRel) && !__terminal(__myRel)) mine.release = __srRel;
                                else if (!__terminal(__myRel) && (__rank[__srRel.state] || 0) > (__rank[__myRel.state] || 0)) mine.release = __srRel;
                                else if (Array.isArray(__srRel.history) && Array.isArray(mine.release.history)) {
                                    var __seenHist = {};
                                    mine.release.history.forEach(function (h) { __seenHist[(h.at || '') + '|' + (h.event || '') + '|' + (h.to || '')] = true; });
                                    __srRel.history.forEach(function (h) {
                                        var __hk = (h.at || '') + '|' + (h.event || '') + '|' + (h.to || '');
                                        if (!__seenHist[__hk]) { mine.release.history.push(h); __seenHist[__hk] = true; }
                                    });
                                }
                            } else if (!__terminal(__myRel)) {
                                mine.release = __srRel;
                            }
                            if (mine.release && mine.release.approval &&
                                mine.release.approval.root !== mine.release.root)
                                mine.release.approval = null;
                            if (Array.isArray(sr.releaseHistory) && sr.releaseHistory.length &&
                                !(Array.isArray(mine.releaseHistory) && mine.releaseHistory.length))
                                mine.releaseHistory = sr.releaseHistory;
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
                    if (t.status !== 'working' && t.status !== 'queued') return;
                    t.status = 'blocked';
                    t.cancelled = true;
                    t.lease = null;
                    t.error = 'Stopped after refresh. Leftover queued/working jobs were reset so nothing stays running.';
                    t.buyerStatus = 'Stopped';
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
                /* Legacy migration (049 slices 1-2): records without a
                   release manifest mint from recorded evidence, capped
                   at previewed — legacy status/directorApproval never
                   upgrades silently to download; the Director
                   re-approves in the Testing Room to bind the ZIP hash. */
                try {
                    if (typeof window.ensureRelease === 'function')
                        (appState.reviews || []).forEach(function (rev) {
                            if (rev && rev.bundle) window.ensureRelease(rev);
                        });
                } catch (e) {}
                if (Array.isArray(saved.recurring)) appState.recurring = saved.recurring;
                if (Array.isArray(saved.channels)) appState.channels = saved.channels;
                if (saved.currentChannel) appState.currentChannel = saved.currentChannel;
                if (Array.isArray(saved.activity)) appState.activity = saved.activity;
                if (saved.modelData && Array.isArray(saved.modelData.examples)) appState.modelData = saved.modelData;
                return true;
            } catch (e) { return false; }
        }
        var _logActivity = (typeof logActivity === 'function') ? logActivity : function () {};
        var __logSeen = {};
        logActivity = function (text, type) { var k = String(type||'') + '|' + String(text||''); var now = Date.now(); if (__logSeen[k] && now - __logSeen[k] < 60000) return; __logSeen[k] = now; _logActivity(text, type); try { saveAppState(); } catch (e) {} }; /* live54 approval-spam dedupe */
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
                        var clean = rev.verified === true && !errs.length && !/^\s*VERDICT:\s*FAIL\b/im.test(String(rev.content||''));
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
            'Pick the best free brain for the work and name it in report: NVIDIA free (build.nvidia.com) for builds and code, Gemini free (AI Studio) for chat and research. If the best brain has no key saved for that teammate, say so by name and name the exact steps to get one, then fall back to the shared brain and say so. The fallback is automatic — if the brain you picked does not answer, the app tries your other saved keys and runs on the one that works, so never refuse work for a dead brain: dispatch on the key that works and say which one answered.',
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
            /* Operator receipt (internal only): every Operator brain
               attempt is recorded on window for evidence — never
               stamped into a seat brief, the generated app, or any
               preview surface. Previously this call passed no seat
               and no receiptBox, so Operator attempts recorded zero
               even when the brain answered. NVIDIA first, Gemini
               conditional only (brainGenerate leg law, seat pinned
               to Operator). */
            var __opBox = { legReceipts: [] };
            var __nano = !!(window.NanoOperator && NanoOperator.enabled());
            var plan = null;
            try {
                var reply = __nano
                    ? await NanoOperator.plan(prompt) : await brainGenerate(prompt, { seat: 'Operator', receiptBox: __opBox });
                plan = opParseReply(reply);
                if (!plan || !plan.action || ((plan.action === 'answer' || plan.action === 'status') && opLooksLikeWork(order))) {
                    opLog('First plan was not a dispatch — asking again, firmer…');
                    var firmer = prompt + '\n\nThat reply did not dispatch the work. This is a work order, not a question — reply with ONLY the JSON object, action "createDispatch", with the full brief for the teammate.';
                    reply = __nano ? await NanoOperator.plan(firmer) : await brainGenerate(firmer, { seat: 'Operator', receiptBox: __opBox });
                    plan = opParseReply(reply);
                }
                return plan;
            } finally {
                window.__lastOperatorPlan = {
                    attempts: __opBox.legReceipts.slice(),
                    receipt: __opBox.receipt || null,
                    nano: __nano,
                    action: (plan && plan.action) || null,
                    at: Date.now()
                };
            }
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
        var __opLogSeen = {};
        function opLog(text) {
            var __k = String(text || ''); var __now = Date.now(); if (__opLogSeen[__k] && __now - __opLogSeen[__k] < 60000) return; __opLogSeen[__k] = __now;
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
                appState.tasks.push({ id: Date.now(), title: 'Could not start: ' + String(orderText || '').slice(0, 80), brief: String(orderText || ''), assignee: 'Operator', status: 'blocked', error: text });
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
            if (/idirector[ -]?bot|cited research bot|idirector[ -]?build(?![a-z])|browser full-stack app builder|director[ -]?code|terminal[ -]native repo|repo(sitory)? agent|test 1 directorcode|test ladder level 30\b|ladder l30\b|human[ -]approved self[ -]recursive|self[ -]recursive improvement|self[ -]improv|test ladder level 29\b|ladder l29\b|sandbox self[ -]patch|test ladder level 28\b|ladder l28\b|failure triage|test ladder level 27\b|ladder l27\b|distillation|test ladder level 26\b|ladder l26\b|canary deployment|test ladder level 25\b|ladder l25\b|privacy data flywheel|data flywheel|test ladder level 24\b|ladder l24\b|policy[ \/-]safety|policy engine/.test(t) && /\b(rebuild|build|create|make|implement|develop|code)\b/.test(t)) return true;
            return /\b(rebuild|build|create|make|implement|develop|code)\b/.test(t)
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
        /* Functional-app order (governing spec Dec 19): plain-words app
           with real logic/persistence routes spec/unknowns ->
           architecture -> Maya/Aria/Leo prose -> Finn CHUNKED bundle ->
           Devon gate (the landing chain, functional mode), NEVER
           all-seat parallel solo bundles. Run1 failure: naming
           Maya..Devon as assignees + verb "assign/build" tripped
           opIsAllSeatOrder, bypassing Finn chunking + Devon gate;
           Finn non-chunk Laguna 240s legs never terminated. Naming
           teammates as app content/assignees is not a dispatch order. */
        function opIsFunctionalAppOrder(order) {
            var t = String(order || '');
            if (!t || opWantsPlanFirst(t)) return false;
            if (/FINAL CHECKLIST|\bL40\b|solo bundle/i.test(t)) return false; /* seat naming = one team build, never solo fan-out for app orders */
            if (typeof opIsLandingPageOrder === 'function' && opIsLandingPageOrder(t)
                && !/\b(fully functional|functional app|tracker|save|persist|browser|refresh|filter tasks|assign)\b/i.test(t)) return false;
            if (/\b(identify|what is|how do|explain)\b/i.test(t)) return false;
            return (/\b(rebuild|build|create|make|implement|develop|code|need|want|give me)\b/i.test(t) || /^\s*(an?|the)\s+app\b/i.test(t))
                && (/\b(fully functional app|functional app|working app|web app|app)\b/i.test(t)
                    || /\b(task tracker|tracker|to-?do|crud|records? app|notes? app|list app|inventory|journal|game|booking|reservation|rota|log|trading|dashboard|backtest|kill switch|paper broker|signals?)\b/i.test(t))
                && /\b(save|saved|persist|browser|refresh|localStorage|track|log|record|assign|filter|status|add|edit|delete|form|login|account|data|play|book|score|who is on|fields?|risk|journal|backtest|dashboard|signals?|broker)\b/i.test(t);
        }
        window.opIsFunctionalAppOrder = opIsFunctionalAppOrder;
        function opIsAllSeatOrder(order) {
            var t = String(order || '');
            if (!t || opWantsPlanFirst(t)) return false;
            if (opIsFunctionalAppOrder(t)) return false;
            /* Landing order naming teammates as page content (run26
               self-build) is the five-seat landing chain, never solo
               all-seat bundles per named seat. */
            if (typeof opIsLandingPageOrder === 'function' && opIsLandingPageOrder(t)) return false;
            var verb = /\b(dispatch|assign|send|give|task|jobs?|work|build|create|make|write|do|run|start|put)\b/i.test(t);
            if (!verb) return false;
            var named = OP_ALL_SEATS.filter(function (name) { return new RegExp('\\b' + name + '\\b', 'i').test(t); });
            if (named.length === OP_ALL_SEATS.length && /\b(each|every|individually|separately|solo)\b/i.test(t)) return true; /* naming team as process = one build */
            return /\b(?:all|every|each)(?:\s+of)?\s+(?:the\s+)?(?:15|fifteen|seats?|teammates?|team members?|crew|team)\b/i.test(t)
                || /\b(?:15|fifteen)\s+(?:seats?|teammates?|team members?)\b/i.test(t)
                || /\b(?:whole|entire|full)\s+team\b/i.test(t);
        }
        window.opIsAllSeatOrder = opIsAllSeatOrder;
        /* Operator single-flight (spam fix): one Director order runs
           at a time. There was no in-flight/idempotency guard, so
           resubmitting the same order while a chain ran (minutes)
           started a second full chain — one Garage order produced
           ~17 deliveries (3 prose + up to 3 Finn patch rounds + 2
           critique/QA, twice). Concurrent chains also clobber the
           shared Operator globals (__pendingOriginalOrder,
           __lastLandingChain) and title-matched reviews, which is
           how off-project bundles get merged. A duplicate/concurrent
           order is held with a plain report and NO new dispatch,
           task card, or delivery. Slot state is internal only —
           never stamped into a brief, generated app, or preview.
           Stop/diagnose orders are exempt in submitOperatorOrder:
           they act on the board and must work mid-chain. */
        function opOrderKey(order) {
            return String(order || '').toLowerCase().replace(/\s+/g, ' ').trim();
        }
        function opAcquireOrderSlot(order) {
            if (window.__operatorOrderInFlight) return null;
            var slot = { key: opOrderKey(order), startedAt: Date.now(), duplicates: 0 };
            window.__operatorOrderInFlight = slot;
            return slot;
        }
        function opReleaseOrderSlot(slot) {
            if (slot && window.__operatorOrderInFlight === slot) window.__operatorOrderInFlight = null;
        }
        function opHoldDuplicateOrder(order) {
            var held = window.__operatorOrderInFlight;
            if (held) held.duplicates++;
            var same = !!(held && held.key === opOrderKey(order));
            var text = same
                ? 'That order is already running — I did not start it twice. Wait for it to finish, then send it again if you still want another run.'
                : 'Another order is already running — I held this one instead of running both at once. Send it again when the current order finishes.';
            window.__lastOperatorDuplicate = { sameOrder: same, at: Date.now() };
            window.__lastRefusal = { order: String(order || ''), reason: text, at: Date.now() };
            opLog(text);
            opSetReport(text);
            return { duplicate: true, sameOrder: same };
        }
        window.opAcquireOrderSlot = opAcquireOrderSlot;
        window.opReleaseOrderSlot = opReleaseOrderSlot;
        async function opRunAllSeatFanOut(order, surface, __slot) {
            var __ownSlot = __slot || opAcquireOrderSlot(order);
            if (!__ownSlot) return opHoldDuplicateOrder(order);
            try { return await opRunAllSeatFanOutInner(order, surface); }
            finally { if (!__slot) opReleaseOrderSlot(__ownSlot); }
        }
        async function opRunAllSeatFanOutInner(order, surface) {
            if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Free demo limit reached — 2 demo builds per browser/IP. Studio & Command includes 20 builds; add your own AI key after that.'); opLog('Demo dispatch limit reached — all-seat order held, no dispatch created.'); return; }
            if (window.licenseIsActive && !licenseIsActive()) { opRefuseLoudly(order, 'Dispatching all 5 seats creates 5 individual jobs, past the free demo limit of 2 builds — upgrade to Studio & Command and give the order again. Nothing was created.'); opLog('All-seat order held on the free demo — 15 jobs would pass the 2-build demo limit, nothing created.'); return; }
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
                            'You are ' + mate.name + ' (' + (mate.role || 'teammate') + '), one of all 5 seats the Director dispatched individually. Do your own seat\'s part of this order and deliver your own result — do not wait for, merge with, or narrate another seat\'s work.\n\nDirector order (verbatim): ' + order + (seat === 'Devon' ? '\n\nReport only, plain text, never a bundle/code envelope. Judge the order for QA risks; first line exactly VERDICT: PASS or VERDICT: FAIL only if an exact artifact digest is named above, else state risks without a verdict.' : __contract),
                            mate.name, '');
                        task.originalOrder = String(order || '');
                        task.allSeatFanOut = true;
                        if (__artifact && seat !== 'Devon') { task.requireBundle = true; task.deliveryKind = 'bundle'; task.approvalChair = true; } if (seat === 'Devon') { task.requireBundle = false; task.deliveryKind = 'report'; task.approvalChair = false; }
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
                try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {}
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
                if (rev.bundle.digest) bits.push('digest ' + String(rev.bundle.digest));
                if (rev.bundle.fileBytes && rev.bundle.fileBytes.digest)
                    bits.push('fileBytes ' + String(rev.bundle.fileBytes.digest) + ' (' + (rev.bundle.fileBytes.files || []).length + ' files, CAS ' + rev.bundle.fileBytes.casBackend + ')');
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
            Maya: ['Write a product brief', 'Sections, exact copy lines, CTA pair, unknowns register, mobile 390/320 acceptance. RIFT ACCEPTANCE RUBRIC in spec: depth (layered scene/cards, shadows), lighting (gradient glow, contrast >=4.5), materials (glass/gloss/rounded shaped surfaces), typography (>=3-size hierarchy, clamp headline), motion (micro-interactions + reduced-motion), subject-specific visuals; flat slop/stick figures/generic template = FAIL. Buyer-clean: no internal stamps, no teammate/branding labels unless order explicitly asks to show them. Only facts in order; unknowns labeled to be confirmed. Terse bullets.'],
            Aria: ['Write a design spec', 'RIFT VISUAL SYSTEM for the subject IN THE ORDER (no other business): palette + lighting (layered dark gradients, radial glow, lit focal scene, contrast >=4.5), depth (foreground/mid/background planes, soft shadows, CSS-3D tilt), materials (glossy glass/metal/rounded cards, shaped buttons), typography (>=3-size hierarchy, clamp display headline, label tracking), subject-specific hero scene painted in filled shapes. Characters only if order explicitly asks to show team/teammates: filled rounded Pixar figures (big head/eyes, rosy cheeks, shaded body, soft shadow) — stick figures, flat template, generic stock scene FAIL. Motion notes + reduced-motion. No emoji, no stock claims, no internal stamps.'],
            Leo: ['Design a UI layout', 'MOTION + RESPONSIVE system: responsive 390/320 no h-scroll/occlusion, one column <=640px, tap >=48px, nav closed by default, type/spacing scale per width. Motion grammar: hover/press micro-interactions, transform-only transitions, IntersectionObserver reveal (never opacity-hidden), card tilt, animated counters/gauges where subject fits; @media (prefers-reduced-motion: reduce) stills all of it. Interactions app.js must wire: nav toggle, menu filter, add-to-order cart count/total, form validation+on-page success. Every button visible effect, no dead controls.'],
        };
        var FUNCTIONAL_SEAT_BRIEFS = {
            Maya: ['Write the app spec', 'END your reply with exactly one line: SPEC_JSON: {"title":"App Title","entities":[{"name":"Record","fields":[{"name":"name","type":"text"}]}]} — one entity, up to 12 fields derived only from the order (types text|number|date|boolean|email|choice with choices:[...] for ordered choices e.g. temperament calm/defensive; canonical names only, never alias duplicates brood+broodFrames honey+honeyFrames sawQueen+queenSeen, optional:true for blanks, never field names sample/status). This spec builds the app deterministically in the workspace; unknowns omitted, never invented. ' + 'Spec with unknowns named: user flows, data model (browser-local first, Worker+D1 only when accounts truly required), validation rules, loading/empty/error/success states, mobile 390/320 acceptance. RIFT ACCEPTANCE RUBRIC: subject dashboard over real records (stat cards/totals/derived values), depth/lighting/materials/typography/motion floors, reduced-motion, buyer-clean (no stamps/teammate labels/branding unless order explicitly asks to show them); flat form+list template is not acceptable. Do not emit VERDICT — Devon is QA. Only facts in order; unknowns labeled to be confirmed. Terse bullets.'],
            Aria: ['Write a design spec', 'RIFT VISUAL SYSTEM for the functional app IN THE ORDER: subject-specific dashboard identity (e.g. Garage Ledger = vehicle/fuel/maintenance language: odometer/MPG gauges, fuel-cost stat cards, ledger rows — never a generic task board), palette + lighting (layered gradients, glow, contrast >=4.5), depth (planes/shadows/CSS-3D tilt), materials (glossy rounded cards/inputs/buttons), typography (>=3-size hierarchy, clamp headline, tabular numerals for totals), painted subject scene in filled shapes. Flat slop, stick figures, generic template is not acceptable. Do not emit VERDICT — Devon is QA. No iDIRECTOR branding/teammate labels unless order explicitly asks to show them. Motion + reduced-motion. No emoji, no stock claims, no internal stamps.'],
            Leo: ['Design the app architecture + UI layout', 'Architecture: exact-3 files, domain schema (entity/fields/filter/totals/derived), state shape, localStorage save/restore + in-memory fallback, render/filter/form wiring, edit/delete delegation, clear/reset. MOTION + RESPONSIVE: dashboard layout 390/320 no h-scroll/occlusion, one column <=640px, tap >=48px, nav closed by default; micro-interactions on add/edit/delete/filter (transform-only transitions, animated totals/gauges from real data, IntersectionObserver reveal never opacity-hidden), reduced-motion stills animation. Every button visible effect, no dead controls.'],
        };
        async function opRunLandingChain(order, surface, mode, __slot) {
            var __ownSlot = __slot || opAcquireOrderSlot(order);
            if (!__ownSlot) return opHoldDuplicateOrder(order);
            /* New team run starts: clear any Stop left over from a previous run that
               ended before its wait loop consumed the flag (otherwise the next approved
               build is cancelled partway through). A Stop during THIS run is set later. */
            window.__directorStopRequested = false;
            try { return await opRunLandingChainInner(order, surface, mode); }
            finally { if (!__slot) opReleaseOrderSlot(__ownSlot); }
        }
        async function opRunLandingChainInner(order, surface, mode) {
            var __functionalMode = mode === 'functional' || opIsFunctionalAppOrder(order);
            function __orderStopped() {
                return !!(window.__directorStopRequested || (window.OrderControl && OrderControl.currentOrder() && OrderControl.currentOrder().cancelled));
            }
            /* Teammate-label law (Dec 19): a seat name in the order as
               process (Maya spec / Finn builds / Devon QA PASS /
               everyone answers) is NOT app content. A teammate label
               is required in the delivered bundle only when the
               Director explicitly asks the app/page to show the
               team/teammate characters or branding. Subject apps
               (Garage Ledger) pass with no seat labels at all. */
            function __requiredTeamLabels(ordText) {
                var names = ['Maya', 'Aria', 'Leo', 'Finn', 'Devon'];
                var required = {};
                var clauses = String(ordText || '').toLowerCase().split(/[.;\n|•·]+/);
                var strong = /\b(label|labels|labeled|labelled|character|characters|branding|team section|desk scene|hero scene|at (?:his|her|their) desks?|name pills?)\b/;
                var weak = /\b(show|shows|showing|display|displays|include|includes|including|feature|features|featuring|add|adds|put|place|present|render|draw|paint|depict|visible|in the hero|on the page|in the app)\b/;
                var process = /\b(qa|pass|passes|passed|fail|fails|failed|check|checks|checker|grade|grades|grading|answer|answers|spec|dispatch|assign|assigned|assignee|review|reviews|test|tests|verify|verifies|gate|critique|builds|writes|architect\w*|designs)\b/;
                var negated = function (clause, at) {
                    var before = clause.slice(Math.max(0, at - 45), at);
                    return /\b(no|not|never|without|do not|don't|dont|remove|exclude)\b[^,]*$/.test(before);
                };
                clauses.forEach(function (clause) {
                    var intentAt = clause.search(strong);
                    var isStrong = intentAt !== -1;
                    if (!isStrong) intentAt = clause.search(weak);
                    if (intentAt === -1 || negated(clause, intentAt)) return;
                    if (!isStrong && process.test(clause)) return;
                    var generic = /\b(?:show|display|include|feature|add|present|render|draw|paint|depict)\s+(?:the\s+|our\s+|all\s+|five\s+|5\s+|labeled\s+|labelled\s+|desk\s+|pixar\s+)*(?:team|teammates|characters|crew)\b/.test(clause)
                        || /\b(?:team section|teammate labels?|seat labels?|labeled characters|labelled characters|desk characters|character scene|team scene|team branding)\b/.test(clause);
                    var namedHere = names.filter(function (n) { return new RegExp('\\b' + n.toLowerCase() + '\\b').test(clause); });
                    if (generic && (!namedHere.length || /\b(?:five|5|all five|each teammate|every teammate|whole team|full team)\b/.test(clause)))
                        names.forEach(function (n) { required[n] = 1; });
                    names.forEach(function (n) {
                        var at = clause.search(new RegExp('\\b' + n.toLowerCase() + '\\b'));
                        if (at === -1 || negated(clause, at)) return;
                        if (new RegExp('\\b' + n.toLowerCase() + '\\s+(?:shows|checks|grades|answers|passes|fails|reviews|tests|verifies|builds|writes)\\b').test(clause) && !isStrong) return;
                        required[n] = 1;
                    });
                });
                return names.filter(function (n) { return required[n]; });
            }
            function __missingTeamLabels(idx, ordText) {
                return __requiredTeamLabels(ordText).filter(function (n) { return String(idx || '').indexOf(n) === -1; });
            }
            function __unorderedTeamLabels(idx, ordText) {
                var required = __requiredTeamLabels(ordText);
                var clauses = String(ordText || '').toLowerCase().split(/[.;\n|•·]+/);
                return ['Maya', 'Aria', 'Leo', 'Finn', 'Devon'].filter(function (n) {
                    if (required.indexOf(n) !== -1) return false;
                    if (!new RegExp('\\b' + n + '\\b').test(String(idx || ''))) return false;
                    /* Ordered as app data (assignee/seed/contact/member
                       near the name) is content, not branding. A process
                       mention (Devon QA PASS) never licenses the label. */
                    var dataOrdered = clauses.some(function (clause) {
                        var at = clause.search(new RegExp('\\b' + n.toLowerCase() + '\\b'));
                        if (at === -1) return false;
                        var near = clause.slice(Math.max(0, at - 40), at + n.length + 40);
                        return /\b(assignee|assign|assigned|seed|contact|member|user|owner|person|people)\b/.test(near);
                    });
                    return !dataOrdered;
                });
            }
            /* Internal-stamp law (Dec 19): generated apps are buyer-clean.
               Deploy/test fingerprints, artifact hashes, run packets,
               checker/Devon verdicts, seat/model telemetry and test-mode
               labels are internal machinery — present in the bundle or in
               rendered visible text they FAIL checker and Devon, even if
               the order mentioned them as process. Generic subject terms
               (a hash/checksum feature, a named model the order is about)
               are exempt only when the order itself names that subject. */
            function __internalStampHits(text, ordText) {
                var t = String(text || ''), ord = String(ordText || '');
                var cats = [
                    ['test-mode label', /\btest[- ]mode(?:[- ]\d+)?\b/i, null],
                    ['deploy fingerprint', /\b(?:deploy(?:ment)?\s+fingerprint|fingerprint\s*[:=]\s*[\w-]{4,})/i, null],
                    ['artifact hash stamp', /\b(?:artifact|bundle|build|file|zip|apk)\s+(?:sha-?256|hash)\b|\bsha-?256\s*[:=]\s*[0-9a-f]{16,}/i, null],
                    ['raw hash stamp', /\b[0-9a-f]{64}\b/i, /\b(hash|sha|checksum|crypto|bitcoin|wallet|digest)\b/i],
                    ['run packet stamp', /\brun\s*packet\b|\brun\d+\b/i, null],
                    ['checker/verdict telemetry', /\b(?:checker|checkerrors?|visual_verdict|approval chair|devon\s+(?:pass|fail|verdict|gate))\b/i, null],
                    ['seat/model telemetry', /\b(?:seat|teammate)\s+(?:telemetry|brain|model|status)\b|\bbrain\s+(?:online|offline|status)\b|\bmodel\s*[:=]\s*[\w./-]+\/[\w./-]+/i, null],
                    ['named-model telemetry', /\b(?:nemotron|laguna|poolside|kimi|qwen)[\w./-]*/i, /\b(nemotron|laguna|poolside|kimi|qwen)\b/i],
                    ['named-model telemetry', /\b(?:nvidia|gemini)\b[\w./-]*/i, /\b(nvidia|gemini)\b/i],
                    ['licensing/test stamp', /\blicensing\s+(?:off|paused)\b|\bselling paused\b/i, null]
                ];
                var hits = [];
                cats.forEach(function (c) {
                    if (c[2] && c[2].test(ord)) return;
                    var m = t.match(c[1]);
                    if (m) hits.push(c[0] + ' "' + m[0].slice(0, 60) + '"');
                });
                return hits;
            }
            /* Branding-requirement law (Dec 19): slogan/price/domain/
               credit mentioned as process or context in a functional
               subject order (e.g. "iDIRECTOR is $14.99 at
               getidirector.com, build me a Garage Ledger, no branding
               in the app") do NOT force iDIRECTOR branding into the
               subject app. Functional: required only on an explicit
               show/include/display ask. Landing: items listed in the
               order are page content and required. Negated items are
               never required. */
            function __requiredBranding(ordText, functional) {
                var items = {
                    slogan: /direct the team\.?\s*build the thing/i,
                    price: /\$14\.99/,
                    domain: /getidirector\.com/i,
                    credit: /billy\s+fouts/i
                };
                var clauses = String(ordText || '').split(/[;\n|•·]+/);
                var out = {};
                Object.keys(items).forEach(function (key) {
                    out[key] = clauses.some(function (clause) {
                        var at = clause.search(items[key]);
                        if (at === -1) return false;
                        var before = clause.slice(Math.max(0, at - 60), at).toLowerCase();
                        if (/\b(no|not|never|without|do not|don't|dont|remove|exclude|no branding)\b[^,]*$/.test(before)) return false;
                        if (!functional) return true;
                        var low = clause.toLowerCase();
                        return /\b(show|shows|showing|display|displays|include|includes|including|feature|features|add|adds|put|place|present|visible|branding|footer|hero|headline|slogan|credit|price|link)\b/.test(low.slice(0, at + 30));
                    });
                });
                /* Credit follows an explicit iDIRECTOR branding ask even
                   when Billy Fouts is not named separately. */
                if (!out.credit && (out.slogan || out.domain) && (!functional || /\b(branding|credit|footer)\b/i.test(String(ordText || '')))) out.credit = true;
                return out;
            }
            /* Generic checker domain adapter (Dec 19): subject/domain
               law derives from the Director order/spec itself —
               entity, ordered fields, ordered features — never from
               Garage-hardcoded terms. Garage Ledger is one fixture
               among recipe/inventory/habit/invoice subjects; the same
               adapter judges every functional subject app.
               Reference law: browser APIs/globals (Blob, URL,
               document, localStorage, ...) and scheme URLs (blob:,
               data:, https:) are NOT bundle files. A CSV export via
               new Blob + URL.createObjectURL must never be denied as
               a missing "blob" file; a real missing relative file
               (./scene.js, helper.js, img/logo.png) still FAILS.
               Twin of the canonical guard in js/app-03.js (root
               extractor); verify-product-guards fails on drift. */
            function __browserGlobalRef(spec) {
                var clean = String(spec || '').trim().split(/[?#]/)[0];
                if (!clean || clean.charAt(0) === '#') return true;
                if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(clean)) return true;
                if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) return true; /* blob: data: https: mailto: tel: */
                if (clean.indexOf('${') !== -1 || clean.indexOf('{{') !== -1) return true;
                var globals = { blob: 1, url: 1, document: 1, window: 1, localstorage: 1, sessionstorage: 1, navigator: 1, console: 1, fetch: 1, formdata: 1, filereader: 1, file: 1, intersectionobserver: 1, mutationobserver: 1, resizeobserver: 1, customevent: 1, event: 1, htmlelement: 1, node: 1, element: 1, image: 1, audio: 1, worker: 1, crypto: 1, performance: 1, history: 1, location: 1, indexeddb: 1, caches: 1, requestanimationframe: 1, getcomputedstyle: 1, alert: 1, confirm: 1, prompt: 1, json: 1, math: 1, date: 1, promise: 1, array: 1, object: 1, string: 1, number: 1, boolean: 1, regexp: 1, error: 1, set: 1, map: 1, weakmap: 1, symbol: 1, reflect: 1, proxy: 1, globalthis: 1, self: 1, top: 1, parent: 1, frames: 1, screen: 1, innerwidth: 1, innerheight: 1 };
                if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(clean) && globals[clean.toLowerCase()]) return true;
                /* Bare domain (getidirector.com) is an external URL
                   missing its scheme — judged by bare-domain law,
                   never as a bundle file to deliver. */
                if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(\/\S*)?$/i.test(clean) &&
                    !/\.(?:html?|css|m?js|json|png|jpe?g|gif|svg|webp|ico|txt|md|xml|woff2?|ttf|mp4|webm|csv)$/i.test(clean.split('/')[0])) return true;
                return false;
            }
            function __extractBundleRefs(files) {
                var list = Array.isArray(files) ? files : Object.keys(files || {}).map(function (k) { return { path: k, content: files[k] }; });
                var delivered = {};
                list.forEach(function (f) { delivered[f.path] = 1; });
                var missing = [];
                list.forEach(function (fl) {
                    var specs = [], m;
                    var re1 = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
                    while ((m = re1.exec(fl.content)) !== null) specs.push(m[1]);
                    var re2 = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bexport\s+[^"']*?\bfrom\s*)["']([^"']+)["']/g;
                    while ((m = re2.exec(fl.content)) !== null) specs.push(m[1]);
                    var re3 = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
                    while ((m = re3.exec(fl.content)) !== null) specs.push(m[1]);
                    specs.forEach(function (spec) {
                        var clean = String(spec || '').trim().split(/[?#]/)[0];
                        if (__browserGlobalRef(clean)) return;
                        var target = clean.replace(/^\.?\//, '');
                        if (delivered[target] || delivered[clean]) return;
                        var line = fl.path + ' references "' + clean + '" but ' + target + ' is not delivered in the bundle — deliver that exact file inside the envelope';
                        if (missing.indexOf(line) === -1) missing.push(line);
                    });
                });
                return missing;
            }
            function __dropFalseRefErrors(errors) {
                /* Intake (app-03) reference extraction predates the
                   browser-global law; drop only its false segments
                   naming a browser API/global, keep every real
                   missing-file segment verbatim. */
                var out = [];
                (errors || []).forEach(function (e) {
                    var text = String(e || '');
                    if (text.indexOf('is not delivered in the bundle') === -1) { out.push(text); return; }
                    var kept = text.split('; ').filter(function (seg) {
                        var m = seg.match(/references "([^"]+)"/);
                        return !(m && __browserGlobalRef(m[1]));
                    });
                    if (kept.length) out.push(kept.join('; '));
                });
                return out;
            }
            function __domainAdapter(ordText) {
                var ord = String(ordText || ''), low = ord.toLowerCase();
                var entityM = ord.match(/["“]([A-Z][A-Za-z0-9 '&-]{2,44})["”]/) ||
                    ord.match(/\b(?:build|create|make)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(?:fully\s+functional\s+|functional\s+|working\s+|premium\s+)?([A-Z][A-Za-z0-9]+(?:\s+[A-Z][A-Za-z0-9]+){0,3})\b/);
                var entity = entityM ? entityM[1].trim() : '';
                var fields = [];
                var fieldM = low.match(/(?:fields?|track|record|records?|entries|items?|with)\s*[:\-]\s*([a-z][a-z0-9 ,\/-]{2,120}?)(?:\.|;|\n|$)/) ||
                    low.match(/\bapp\s*[:\-]\s*([a-z][a-z0-9 ,\/-]{2,120}?)(?:\.|;|\n|$)/);
                if (fieldM) fields = fieldM[1].split(',').map(function (f) { return f.trim().replace(/\s+/g, ' '); })
                    .filter(function (f) { return f && f.length <= 32 && !/\b(save|filter|total|export|browser|refresh|delete|edit|search|sort)\b/.test(f); }).slice(0, 10);
                var featureWords = ['filter', 'search', 'sort', 'total', 'totals', 'export', 'csv', 'save', 'persistence', 'localstorage', 'add', 'edit', 'delete', 'chart', 'summary', 'dashboard', 'reminder', 'streak', 'status'];
                var features = featureWords.filter(function (w) { return new RegExp('\\b' + w + '\\b').test(low); });
                var stop = { build: 1, create: 1, make: 1, fully: 1, functional: 1, working: 1, please: 1, using: 1, saved: 1, save: 1, browser: 1, refresh: 1, filter: 1, filters: 1, records: 1, record: 1, entries: 1, entry: 1, totals: 1, total: 1, delete: 1, editing: 1, edit: 1, add: 1, premium: 1, quality: 1, visual: 1, visuals: 1, mobile: 1, responsive: 1, validation: 1, states: 1, empty: 1, error: 1, loading: 1, app: 1, tracker: 1, list: 1, page: 1, checker: 1, pass: 1, passes: 1, fail: 1, answers: 1, answer: 1, spec: 1, dispatch: 1, everyone: 1, maya: 1, aria: 1, leo: 1, finn: 1, devon: 1, idirector: 1, slogan: 1, branding: 1, team: 1, export: 1, csv: 1, search: 1, sort: 1, with: 1, from: 1, that: 1, this: 1, into: 1, show: 1, shows: 1, include: 1, including: 1, fields: 1, field: 1, track: 1, items: 1, item: 1, and: 1, the: 1, writes: 1, builds: 1, must: 1, for: 1, are: 1, you: 1, your: 1, all: 1, any: 1, per: 1, via: 1 };
                var terms = {};
                (low.match(/[a-z]{3,}/g) || []).forEach(function (w) { if (!stop[w]) terms[w] = 1; });
                return { entity: entity, fields: fields, features: features, terms: Object.keys(terms) };
            }
            function __domainCheckErrors(map, ordText) {
                var errs = [], idx = String((map || {})['index.html'] || ''), js = String((map || {})['app.js'] || '');
                var all = Object.keys(map || {}).map(function (k) { return map[k]; }).join('\n'), allLow = all.toLowerCase();
                var dom = __domainAdapter(ordText), ordLow = String(ordText || '').toLowerCase();
                var hits = dom.terms.filter(function (w) { return allLow.indexOf(w) !== -1; });
                if (dom.terms.length >= 3 && hits.length < 2)
                    errs.push('subject missing: only ' + hits.length + ' of ordered subject terms [' + dom.terms.slice(0, 8).join(', ') + '] present in bundle — wrong app delivered');
                if (dom.fields.length >= 3) {
                    var missingFields = dom.fields.filter(function (f) {
                        return f.split(' ').some(function (w) { return w.length >= 3 && allLow.indexOf(w) === -1; });
                    });
                    if (missingFields.length > dom.fields.length / 2)
                        errs.push('ordered fields missing: ' + missingFields.join(', ') + ' — the ordered ' + (dom.entity || 'subject') + ' fields must be in the app, not a generic template');
                }
                ['Open Task Board', 'Add a Task', 'DIRECT THE TEAM', 'Get iDIRECTOR', 'assignee'].forEach(function (b) {
                    var norm = function (t) { return String(t).toLowerCase().replace(/\s+/g, ' '); };
                    if (norm(all).indexOf(norm(b)) !== -1 && norm(ordLow).indexOf(norm(b)) === -1)
                        errs.push('subject hijack: template string "' + b + '" in bundle but not in Director order — build the ordered app, not the seed task board');
                });
                /* Dead-control law: a visible button wired to nothing
                   (no id/class/data hook in app.js, not a form submit
                   with a submit handler, no delegated click handler)
                   is a dead control and FAILS for any subject. */
                var delegated = /addEventListener\(\s*['"]click['"]/.test(js) && /(closest|dataset|data-)/.test(js);
                var submitWired = /addEventListener\(\s*['"]submit['"]/.test(js);
                var btnRe = /<button\b([^>]*)>/gi, bm;
                while ((bm = btnRe.exec(idx)) !== null) {
                    var attrs = bm[1];
                    if (/\bhidden\b|display\s*:\s*none/i.test(attrs)) continue;
                    if (/type\s*=\s*["']submit["']/i.test(attrs) && submitWired) continue;
                    var idM = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
                    var classM = attrs.match(/\bclass\s*=\s*["']([^"']+)["']/i);
                    var dataM = attrs.match(/\bdata-[a-z-]+\s*=/i);
                    var wired = delegated && !!dataM;
                    if (idM && js.indexOf(idM[1]) !== -1) wired = true;
                    if (classM && classM[1].split(/\s+/).some(function (c) { return c && js.indexOf(c) !== -1; })) wired = true;
                    if (!wired) errs.push('dead control: button ' + (idM ? '#' + idM[1] : (classM ? '.' + classM[1].split(/\s+/)[0] : '(no id/class)')) + ' in index.html is wired to nothing in app.js — every control must do something visible');
                }
                return errs;
            }
            if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Demo limit reached — upgrade to Studio & Command for the full team chain.'); return; }
            if (window.licenseIsActive && !licenseIsActive()) { opRefuseLoudly(order, 'The premium landing-page chain needs Studio & Command; nothing was created on the demo.'); return; }
            if (surface) switchSurfaceView('dispatch'); else switchTab('dispatch');
            var augmented = ''; opLog('Assistant intake working — seat chain starting (Assistant, Operator, Maya, Aria, Leo, Finn, Devon).'); try{if(window.renderDispatchBoard)renderDispatchBoard();if(window.renderOfficeMap)renderOfficeMap();}catch(e){}
            async function intakeRetry(fn, label) { var lastErr = null;
                for (var attempt = 1; attempt <= 3; attempt++) { try { var out = await fn();
                    if (out && String(out).trim()) { if (attempt > 1) opLog(label + ' intake retry succeeded on attempt ' + attempt + '/3.'); return out; }
                    lastErr = new Error(label + ' returned empty'); }
                  catch (e) { lastErr = e; }
                  /* 108n auth/config failure is terminal and named: no intake retry */
                  if (/\b(401|403|404)\b|api key|unauthorized|forbidden|model.*not found/i.test(String(lastErr && lastErr.message || lastErr)) && !/\b(408|425|429|5\d\d)\b/.test(String(lastErr && lastErr.message || lastErr))) { opLog(label + ' intake failed terminally (auth/config): ' + (lastErr && lastErr.message || lastErr) + ' — not retried.'); break; }
                  if (attempt < 3) { opLog(label + ' intake attempt ' + attempt + '/3 failed (' + (lastErr && lastErr.message || lastErr) + ') — retrying automatically with the same order.'); await new Promise(function (r) { setTimeout(r, 800 * attempt); }); } }
                throw lastErr || new Error(label + ' intake failed'); }
            var __asstBox = { legReceipts: [] }; /* internal receipt only — never in briefs/app/preview */
            /* 108n deterministic-kind preview on final brain failure:
               a functional order resolves to a deterministic Worker kind
               from the plain order alone, so an Assistant/Operator brain
               outage must not leave the Director with no preview. Build
               the workspace from the verbatim order, name every seat
               UNRUN (never fabricate a seat answer), Devon UNRUN, seal
               locked. A workspace refusal (capability/clarify) builds
               nothing and the caller reports the hold honestly. */
            async function __deterministicPreview108n(reason) {
                if (!__functionalMode) return false;
                if (!(window.IDirectorWorkspace && window.IDirectorWorkspace.build)) return false;
                try { if (window.IDirectorWorkspace.mount) window.IDirectorWorkspace.mount(); } catch (e) {}
                var __res = null;
                try { __res = await window.IDirectorWorkspace.build(order); } catch (e) { __res = null; }
                if (!__res || !__res.ok) return false;
                var __seatsUnrun = ['Assistant', 'Operator', 'Maya', 'Aria', 'Leo', 'Finn', 'Devon'];
                window.__lastLandingChain = { order: order, mode: 'functional', augmented: '', seats: __seatsUnrun.map(function (s) { return { seat: s, status: 'unrun', verdict: s === 'Devon' ? 'UNRUN' : undefined, reason: String(reason || 'brain failure') }; }), operator: null, assistant: { attempts: __asstBox.legReceipts.slice(), receipt: null }, deterministicPreview: true, manifestDigest: __res.manifestDigest, kind: __res.kind, at: Date.now() };
                window.__devonVerdict = { verdict: 'UNRUN', workspaceId: __res.workspaceId, manifestDigest: __res.manifestDigest, taskId: null, at: Date.now(), reason: 'Devon UNRUN: seats did not run (' + String(reason || 'brain failure') + '); deterministic preview only, seal/ZIP locked until Devon judges this exact digest.' };
                try { localStorage.setItem('idirector-devon-verdict', JSON.stringify(window.__devonVerdict)); window.dispatchEvent(new Event('idirector-devon-verdict')); if (window.IDirectorWorkspace.syncDevonGate) window.IDirectorWorkspace.syncDevonGate(); } catch (e) {}
                var __msg = 'Brain chain failed finally (' + String(reason || 'brain failure') + '), so the deterministic preview was built from your plain order alone: ' + __res.title + ' (' + (__res.kind || 'app') + '), manifest SHA-256 ' + __res.manifestDigest + '. Seats UNRUN: ' + __seatsUnrun.join(', ') + ' — no seat answer was fabricated. Devon UNRUN, seal/ZIP locked. Test the exact preview in the Testing Room; rerun the order when the brain answers for the full team chain.';
                opLog(__msg); opSetReport(__msg);
                try { if (window.renderDecisions) renderDecisions(); } catch (e) {}
                if (window.openTestingRoom) window.openTestingRoom(null);
                return true;
            }
            try {
                augmented = await intakeRetry(function () { return brainGenerate('You are the Director\'s Assistant in iDIRECTOR. Augment this plain order for the Operator: restate the goal, list every unknown by name (never invent name/address/phone/hours/prices/testimonials), name the architecture (browser-local data first; Cloudflare Worker + D1 only if real accounts are required — never claim unproven auth), and state the acceptance bar: ' + (__functionalMode ? 'FULLY FUNCTIONAL APP from plain words — real logic, persistence after refresh, validation with pending/error/success states, empty/loading/error states, filter/status wiring, Rift/Pixar premium visuals, no dead controls, no fake data' : 'PIXAR-QUALITY premium landing page — illustrated pictures of what the business makes, interaction, animations/micro-animations/transitions, never a stale background') + ' — mobile 390 and 320, honest CTA, grading/Open/Download evidence, APK/ZIP delivery only. Under 700 characters.\n\nDirector order (verbatim): ' + order, { seat: 'Assistant', maxTokens: 640, timeoutMs: 45000, totalTimeoutMs: 75000, receiptBox: __asstBox }); }, 'Assistant');
            } catch (e) {
                if (await __deterministicPreview108n('Assistant brain failure: ' + (e && e.message || e))) return;
                if (window.__approvedPlanHold) { appState.pendingPlan = window.__approvedPlanHold; if (window.__storePendingPlan) __storePendingPlan(); }
                opRefuseLoudly(order, 'I could not reach the brain, so nothing was built. Your order is saved. Try go ahead again when the brain is ready.');
                opLog('Landing chain held: Assistant failed.'); return;
            }
            if (window.logFeed) logFeed('plan-executing', 'Assistant', 'Augmented order for Operator:\n' + String(augmented).slice(0, 800), null, null);
            window.__lastLandingChain = { order: order, mode: __functionalMode ? 'functional' : 'landing', augmented: String(augmented), seats: [], operator: null, assistant: { attempts: __asstBox.legReceipts.slice(), receipt: __asstBox.receipt || null }, at: Date.now() };
            var __opBox = { legReceipts: [] }, __opAnswer = '';
            try {
                __opAnswer = await intakeRetry(function () { return brainGenerate('You are the Operator of iDIRECTOR. Dispatch spec for the five-seat team (Maya spec, Aria design, Leo architecture, Finn build, Devon QA): restate the exact app ordered, the acceptance bar (checker 0, Devon PASS 390/320, APK+ZIP identity), unknowns that must stay unknown, and each seat deliverable. Under 700 characters. Invent no facts, prices, or branding the order does not name.\n\nDirector order (verbatim): ' + order + '\n\nAssistant augmentation:\n' + String(augmented).slice(0, 800), { seat: 'Operator', maxTokens: 640, timeoutMs: 45000, totalTimeoutMs: 75000, receiptBox: __opBox }); }, 'Operator');
            } catch (e) { __opAnswer = ''; }
            window.__lastLandingChain.operator = { answer: String(__opAnswer || '').slice(0, 2000), attempts: __opBox.legReceipts.slice(), receipt: __opBox.receipt || null };
            if (!__opBox.legReceipts.length || !String(__opAnswer || '').trim()) {
                if (await __deterministicPreview108n('Operator brain failure: ' + __opBox.legReceipts.length + ' recorded attempt(s), answer ' + (String(__opAnswer || '').trim() ? 'nonempty' : 'empty'))) return;
                opRefuseLoudly(order, 'Operator dispatch evidence failure: ' + __opBox.legReceipts.length + ' recorded attempt(s), answer ' + (String(__opAnswer || '').trim() ? 'nonempty' : 'empty') + ' — chain held, no seat dispatched on an unrecorded Operator.');
                opLog('Landing chain held: Operator attempt evidence missing.'); return;
            }
            opLog('Assistant augmented the order; Operator answered (' + __opBox.legReceipts.length + ' attempt(s) recorded) and is dispatching the five-seat team.');
            var created = [];
            var __briefs = __functionalMode ? FUNCTIONAL_SEAT_BRIEFS : LANDING_SEAT_BRIEFS;
            Object.keys(__briefs).forEach(function (seat) {
                var spec = __briefs[seat];
                var task = window.iDirector.createDispatch(seat + (__functionalMode ? ' functional-app: ' : ' landing: ') + String(order).slice(0, 55),
                    'Your seat part of a ' + (__functionalMode ? 'fully functional app build (spec/unknowns -> architecture -> Finn chunked bundle -> Devon gate)' : 'premium landing page build') + '. ' + spec[1] + '\nReply under 700 characters, terse bullets, concrete and usable by the aggregation builder. No invented business facts; unknowns stay labeled unknown. Plain-text bullets only: NO HTML, NO code, NO tags, NO bundle from you in this step.\n\nDirector order (verbatim): ' + order + '\n\nAssistant augmentation:\n' + String(augmented).slice(0, 800),
                    seat, spec[0]);
                task.assignee = seat; /* landing chain owns seats; self-build seat guards must not reassign */
                task.planRole = 'landing-seat'; task.landingChain = true; task.functionalApp = __functionalMode; task.originalOrder = String(order || '');
                task.handoffFrom = 'Operator'; task.handoffTo = 'Finn';
                created.push(task);
            });
            var deadline = Date.now() + 1800000;
            while (Date.now() < deadline && created.some(function (t) { return t.status === 'queued' || t.status === 'working'; })) {
                if (__orderStopped()) { opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.'); return; }
                try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {}
                await new Promise(function (r) { setTimeout(r, 500); });
            }
            /* Exact task identity first: title+author matching picked up a
               same-title delivery from another run (off-project merge). */
            function reviewFor(task) { return appState.reviews.find(function (r) { return r.taskId != null && r.taskId === task.id; }) || appState.reviews.find(function (r) { return r.taskId == null && r.title === task.title && r.author === task.assignee; }) || null; }
            for (var __ri = 0; __ri < created.length; __ri++) { var __rt = created[__ri]; var __rr = reviewFor(__rt);
                var __errs = __rr ? [].concat(__rr.shapeError ? [__rr.shapeError] : [], __rr.checkErrors || []) : [];
                if (__errs.length) { opLog(__rt.assignee + ' delivery refused at intake: ' + __errs.join('; ') + ' — retrying same seat with exact errors.');
                    var __retry = window.iDirector.createDispatch(__rt.title + ' (intake retry)', 'Your delivery was refused at intake with exact errors: ' + __errs.join('; ') + '. Fix exactly those and redeliver.\n\nDirector order (verbatim): ' + order, __rt.assignee, 'Intake retry');
                    __retry.assignee = __rt.assignee; __retry.planRole = 'landing-seat'; __retry.landingChain = true; __retry.originalOrder = String(order || '');
                    var __rd = Date.now() + 600000;
                    while (Date.now() < __rd && (__retry.status === 'queued' || __retry.status === 'working')) { if (__orderStopped()) { opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.'); return; } try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                    created[__ri] = __retry; } }
            for (var __si = 0; __si < created.length; __si++) { var __st = created[__si]; var __sr = reviewFor(__st); var __stext = String(__sr ? __sr.content || '' : '');
                if (/^\s*VERDICT:\s*FAIL\b/im.test(__stext) || __st.status === 'failed' || __st.status === 'blocked') {
                    if (__sr) setReview(__sr, 'rejected', 'Seat returned VERDICT: FAIL — not approved. Retrying once.');
                    opLog(__st.assignee + ' returned VERDICT: FAIL — not approved; retrying once with exact quote.');
                    var __sretry = window.iDirector.createDispatch(__st.title + ' (verdict retry)', 'Your delivery said VERDICT: FAIL. You are not the QA seat; do not emit VERDICT. Deliver your spec/design/architecture for this order, naming missing ordered features as requirements to build, not as a verdict.\n\nDirector order (verbatim): ' + order, __st.assignee, 'Verdict retry');
                    __sretry.assignee = __st.assignee; __sretry.planRole = 'landing-seat'; __sretry.landingChain = true; __sretry.originalOrder = String(order || '');
                    var __sd = Date.now() + 600000;
                    while (Date.now() < __sd && (__sretry.status === 'queued' || __sretry.status === 'working')) { if (__orderStopped()) { opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.'); return; } try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                    var __srr = reviewFor(__sretry);
                    if (__srr && /^\s*VERDICT:\s*FAIL\b/im.test(String(__srr.content || ''))) setReview(__srr, 'rejected', 'Seat returned VERDICT: FAIL again — DENIED, not approved.');
                    
                    created[__si] = __sretry;
                }
            }
            var seatOutputs = created.map(function (t) {
                var r = reviewFor(t);
                window.__lastLandingChain.seats.push({ seat: t.assignee, status: t.status, reviewStatus: r ? r.status : null });
                return '### ' + t.assignee + ' (' + t.status + (r ? '/' + r.status : '/no review') + ')\n' + String(r ? r.content || '' : '(no delivery)').slice(0, t.assignee === 'Maya' ? 2400 : 800);
            }).join('\n\n');
            var doneCount = created.filter(function (t) { return t.status === 'done'; }).length;
            opLog('Landing seats finished: ' + doneCount + '/3 prose seats done. Finn aggregating bundle.');
            function paintChain(){try{if(window.saveAppState)saveAppState();}catch(e){}try{if(window.renderDispatchBoard)renderDispatchBoard();}catch(e){}try{if(window.renderReviews)renderReviews();}catch(e){}try{if(window.renderDecisions)renderDecisions();}catch(e){}try{if(window.renderOfficeMap)renderOfficeMap();}catch(e){}}
            function setReview(rev,status,gate){if(!rev)return;if(rev.status===status&&(!gate||rev.artifactGate===gate))return;rev.status=status;rev.approvalChair=false;if(gate)rev.artifactGate=gate;rev.decidedAt=new Date().toISOString();paintChain();}
            if (__functionalMode) {
                var __specMatch = /SPEC_JSON:\s*(\{[^\n]+\})/.exec(seatOutputs);
                var __wsOrder = null, __wsRoute = '';
                var __mayaParsed = window.OrderControl ? OrderControl.parseMayaSpec(__specMatch ? __specMatch[1] : seatOutputs) : { ok: false };
                if (window.OrderControl && /<!doctype html>|<html[\s>]|function\s+\w+\s*\(|<<<FILE/i.test(String(seatOutputs || '')) && !__mayaParsed.ok) {
                    opRefuseLoudly(order, 'Maya returned raw code instead of a structured checklist. Nothing was built.');
                    return;
                }
                var __tradingOrder = /\b(trading|paper broker|backtest|kill switch)\b/i.test(order); if (__specMatch && !__tradingOrder) { try { __wsOrder = JSON.parse(__specMatch[1]); __wsOrder.orderText = order; __wsRoute = 'Maya SPEC_JSON'; } catch (e) { __wsOrder = null; } } if (__tradingOrder) { __wsOrder = order; __wsRoute = 'trading fidelity: original order to workspace trading-paper (Maya spec advisory only)'; }
                if (!__wsOrder) { __wsOrder = order; __wsRoute = 'plain-words workspace intent'; }
                if (window.IDirectorWorkspace && window.IDirectorWorkspace.mount) { try { window.IDirectorWorkspace.mount(); } catch (e) {} }
                if (!(window.IDirectorWorkspace && window.IDirectorWorkspace.build)) { opRefuseLoudly(order,'Workspace build API missing — manifest unchanged, nothing substituted. Reload iDIRECTOR and retry.'); return; } if (window.IDirectorWorkspace && window.IDirectorWorkspace.build) {
                    var __finnTask = window.iDirector.createDispatch('Finn build: ' + String(order).slice(0, 55), 'You are Finn, build seat. Artifact contract: approval requires the exact workspace artifact manifest; prose alone is never approved. First line exactly CONFIRMED if the subject/files are buildable self-contained, else FAIL with reason. Reply under 500 characters.\n\nDirector order (verbatim): ' + order + '\n\nTeam inputs:\n' + seatOutputs.slice(0, 2400), 'Finn', 'Build the app bundle');
                    __finnTask.assignee = 'Finn'; __finnTask.artifactRequired = true; __finnTask.deliveryKind = 'report'; __finnTask.requireBundle = false; __finnTask.approvalChair = false; __finnTask.artifactContractAt = Date.now(); __finnTask.planRole = 'landing-seat'; __finnTask.landingChain = true; __finnTask.functionalApp = true; __finnTask.originalOrder = String(order || ''); __finnTask.handoffFrom = 'Operator'; __finnTask.handoffTo = 'Devon';
                    var __fd = Date.now() + 600000;
                    while (Date.now() < __fd && (__finnTask.status === 'queued' || __finnTask.status === 'working')) { if (__orderStopped()) { opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.'); return; } try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                    var __finnReview = reviewFor(__finnTask);
                    if (__finnReview && __finnReview.status === 'approved') { setReview(__finnReview,'pending','Finn held: no artifact yet — approval requires the exact workspace manifest.'); opLog('Finn prose held pending: approval requires the exact artifact manifest, prose alone is never approved.'); }
                    __finnTask.artifactRequired = true; __finnTask.deliveryKind = 'report';
                    window.__lastLandingChain.seats.push({ seat: 'Finn', status: __finnTask.status, taskId: __finnTask.id, artifactGate: 'pending-artifact' });
                    var __wsRes = await window.IDirectorWorkspace.build(__wsOrder);
                    if (__wsRes && __wsRes.ok) {
                        __finnTask.artifactManifest = __wsRes.manifestDigest; __finnTask.artifactKind = __wsRes.kind;
                        var __finnConfirmed = __finnTask.status === 'done' && /^CONFIRMED\s*$/m.test(String(__finnReview ? __finnReview.content || '' : '').split('\n').filter(function(l){return l.trim();})[0] || ''); if (__finnReview) { __finnReview.artifactAt = Date.now(); __finnReview.artifactFiles = (__wsRes.manifest || []).map(function(f){return f.path;}); __finnReview.artifactManifest = __wsRes.manifestDigest; setReview(__finnReview,'pending', __finnConfirmed ? 'Artifact bound to manifest ' + __wsRes.manifestDigest + ' — awaiting Devon verdict; Director approval happens in the Testing Room.' : 'Finn did not CONFIRM on first line — artifact bound to manifest ' + __wsRes.manifestDigest + ', awaiting Devon verdict.'); }
                        try { localStorage.setItem('idirector-devon-verdict', JSON.stringify({ verdict: 'PENDING', workspaceId: __wsRes.workspaceId, manifestDigest: __wsRes.manifestDigest })); window.dispatchEvent(new Event('idirector-devon-verdict')); } catch(e) {}
                        var __validityFacts = await __devonFacts(__wsRes.workspaceId, __wsRes.manifestDigest, 'Manifest entries ' + JSON.stringify(__wsRes.manifest || []) + '; fields ' + JSON.stringify((__wsRes.entities && __wsRes.entities[0] && __wsRes.entities[0].fields) || []));
                        if (!__validityFacts) { /* live99 blocker2: mirror __rerunDevon — null facts abort UNRUN, no Devon task, no verdict recorded */
                            var __devonUnrunReason = 'Devon UNRUN: preview not Saved / bundle facts unavailable for exact digest ' + __wsRes.manifestDigest + ' — Devon not dispatched blind, no verdict recorded; seal/ZIP blocked. Wait for preview Saved, then Ask Devon again.';
                            window.__devonVerdict = { verdict: 'UNRUN', workspaceId: __wsRes.workspaceId, manifestDigest: __wsRes.manifestDigest, taskId: null, at: Date.now(), reason: __devonUnrunReason };
                            try { localStorage.setItem('idirector-devon-verdict', JSON.stringify(window.__devonVerdict)); window.dispatchEvent(new Event('idirector-devon-verdict')); if (window.IDirectorWorkspace && window.IDirectorWorkspace.syncDevonGate) window.IDirectorWorkspace.syncDevonGate(); } catch(e) {}
                            if (__finnReview) setReview(__finnReview, 'pending', __devonUnrunReason);
                            window.__lastLandingChain.seats.push({ seat: 'Devon', status: 'unrun', taskId: null, manifestDigest: __wsRes.manifestDigest, verdict: 'UNRUN', reason: __devonUnrunReason });
                            var __dUnrunMsg = 'Built ' + __wsRes.title + ' manifest ' + __wsRes.manifestDigest + ' but ' + __devonUnrunReason;
                            opLog(__dUnrunMsg); opSetReport(__dUnrunMsg); paintChain(); if (window.openTestingRoom) window.openTestingRoom(null); return;
                        }
                        var __devonTask = window.iDirector.createDispatch('Plan QA: ' + String(order).slice(0, 55), __devonBrief(__wsRes.kind, __wsRes.title, __wsRes.manifestDigest, __validityFacts, order), 'Devon', 'Test a build and list failures');
                        __devonTask.assignee = 'Devon'; __devonTask.deliveryKind = 'report'; __devonTask.requireBundle = false; __devonTask.approvalChair = false; __devonTask.planRole = 'qa'; __devonTask.landingChain = true; __devonTask.functionalApp = true; __devonTask.handoffFrom = 'Finn'; __devonTask.handoffTo = 'Director';
                        var __dd = Date.now() + 600000;
                        while (Date.now() < __dd && (__devonTask.status === 'queued' || __devonTask.status === 'working')) { if (__orderStopped()) { opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.'); return; } try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                        var __devonReview = reviewFor(__devonTask);
                        var __devonText = String(__devonReview ? __devonReview.content || '' : '');
                        var __firstLine = __devonText.split('\n').filter(function(l){return l.trim();})[0] || '';
                        var __v56=__devonVerdictOf(__devonText); var __vm=__v56?['VERDICT: '+__v56,__v56]:null;
                        var __devonVerdict = (__devonTask.status !== 'done' || !__vm) ? 'UNRUN' : __vm[1];
                        if (__devonReview && !__vm && (__devonReview.shapeError || (__devonReview.checkErrors || []).length)) __devonVerdict = 'UNRUN'; /* live54: report verdict wins over bundle-shape intake noise */
                        for (var __dtry = 0; __devonVerdict === 'UNRUN' && __dtry < 2; __dtry++) {
                            opLog('Devon UNRUN reason: status=' + __devonTask.status + ' firstLine=' + JSON.stringify(__firstLine.slice(0,120)) + ' shapeError=' + (__devonReview && __devonReview.shapeError || 'none') + ' checkErrors=' + JSON.stringify((__devonReview && __devonReview.checkErrors) || []) + ' — redispatching verdict-only, attempt ' + (__dtry + 2) + '/3.');
                            var __dretry = window.iDirector.createDispatch('Plan QA verdict only: ' + String(order).slice(0, 45), __devonBrief(__wsRes.kind, __wsRes.title, __wsRes.manifestDigest, __validityFacts, order, true), 'Devon', 'Test a build and list failures');
                            __dretry.assignee = 'Devon'; __dretry.deliveryKind = 'report'; __dretry.requireBundle = false; __dretry.approvalChair = false; __dretry.planRole = 'qa'; __dretry.landingChain = true; __dretry.functionalApp = true; 
                            var __drd = Date.now() + 600000;
                            while (Date.now() < __drd && (__dretry.status === 'queued' || __dretry.status === 'working')) { if (__orderStopped()) { opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.'); return; } try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                            __devonTask = __dretry; __devonReview = reviewFor(__devonTask); __devonText = String(__devonReview ? __devonReview.content || '' : '');
                            __firstLine = __devonText.split('\n').filter(function(l){return l.trim();})[0] || ''; var __v56r=__devonVerdictOf(__devonText); __vm=__v56r?['VERDICT: '+__v56r,__v56r]:null;
                            __devonVerdict = (__devonTask.status !== 'done' || !__vm) ? 'UNRUN' : __vm[1];
                        }
                        if (window.IDirectorWorkspace && window.IDirectorWorkspace.recordDevonVerdict) { try { await window.IDirectorWorkspace.recordDevonVerdict(__wsRes.workspaceId, __wsRes.manifestDigest, __devonVerdict, String(__devonTask.id), await __sha256(__devonReasons(__devonText,__devonVerdict)), __devonReasons(__devonText,__devonVerdict)); } catch(e) { opLog('Devon verdict record failed: ' + (e && e.message || e) + ' — retrying once.'); try { await window.IDirectorWorkspace.recordDevonVerdict(__wsRes.workspaceId, __wsRes.manifestDigest, __devonVerdict, String(__devonTask.id), await __sha256(__devonReasons(__devonText,__devonVerdict)), __devonReasons(__devonText,__devonVerdict)); } catch(e2) { if (/DEVON_RERUN_REQUIRED|DEVON_VERDICT_LOCKED|already/i.test(String((e2&&e2.code)||(e2&&e2.message)||e2))) { opLog('Devon verdict already recorded for this task — keeping verdict.'); } else { opLog('Devon verdict NOT recorded [' + ((e2 && e2.status) || 0) + ' ' + ((e2 && e2.code) || (e2 && e2.message) || e2) + ']: ' + (e2 && e2.message || e2)); __devonVerdict = 'UNRUN'; } } } }
                        window.__devonVerdict = { verdict: __devonVerdict, workspaceId: __wsRes.workspaceId, manifestDigest: __wsRes.manifestDigest, taskId: __devonTask.id, at: Date.now() };
                        try { localStorage.setItem('idirector-devon-verdict', JSON.stringify(window.__devonVerdict)); window.dispatchEvent(new Event('idirector-devon-verdict')); if (window.IDirectorWorkspace && window.IDirectorWorkspace.syncDevonGate) window.IDirectorWorkspace.syncDevonGate(); } catch(e) {}
                        if (__devonReview) { __devonReview.feedback = 'VERDICT: ' + __devonVerdict + ' on manifest ' + __wsRes.manifestDigest; __devonReview.artifactManifest = __wsRes.manifestDigest; setReview(__devonReview, __devonVerdict === 'PASS' ? 'pending' : __devonVerdict === 'FAIL' ? 'rejected' : 'pending', 'Devon verdict ' + __devonVerdict + ' on manifest ' + __wsRes.manifestDigest); }
                        if (__finnReview) setReview(__finnReview, __devonVerdict === 'PASS' ? 'pending' : __devonVerdict === 'FAIL' ? 'rejected' : 'pending', __devonVerdict === 'PASS' ? 'Artifact bound to manifest ' + __wsRes.manifestDigest + ' — Devon PASS; Director approval happens in the Testing Room.' : 'Devon ' + __devonVerdict + ' on manifest ' + __wsRes.manifestDigest + ' — not sealable.');
                        paintChain();
                        window.__lastLandingChain.seats.push({ seat: 'Devon', status: __devonTask.status, taskId: __devonTask.id, manifestDigest: __wsRes.manifestDigest, verdict: __devonVerdict });
                        if (__devonVerdict !== 'PASS') { var __dMsg = 'Built ' + __wsRes.title + ' manifest ' + __wsRes.manifestDigest + ' but Devon QA verdict is ' + __devonVerdict + ' — seal/ZIP not presented ready. Devon: ' + __devonText.slice(0, 400); opLog(__dMsg); opSetReport(__dMsg); paintChain(); if (window.openTestingRoom) window.openTestingRoom(null); return; }
                        var __wsMsg = 'Built ' + __wsRes.title + ' (' + (__wsRes.kind || 'app') + ') in the Execution Workspace via ' + __wsRoute + ' — one build, seats Maya/Aria/Leo/Finn/Devon on this chain. Manifest SHA-256 ' + __wsRes.manifestDigest + '. Test the exact app in the Testing Room, seal and approve the exact digest, then Download ZIP unlocks.';
                        opLog(__wsMsg); opSetReport(__wsMsg);
                        if (window.openTestingRoom) window.openTestingRoom(null);
                        return;
                    }
                    if (__finnReview) setReview(__finnReview,'rejected','Denied: workspace build produced no artifact — Finn cannot be approved without an artifact.');
                    var __devonFailTask = window.iDirector.createDispatch('Plan QA (build refused): ' + String(order).slice(0, 55), 'You are Devon, QA seat. The workspace build was refused: ' + ((__wsRes && __wsRes.error) || 'unknown') + '. Judge the refusal only: was it honest, was any substitute built, what exact restatement unblocks it? State FAIL for the build with reasons. Reply under 500 characters.\n\nDirector order (verbatim): ' + order, 'Devon', 'Test a build and list failures');
                    __devonFailTask.assignee = 'Devon'; __devonFailTask.planRole = 'landing-seat'; __devonFailTask.landingChain = true; __devonFailTask.functionalApp = true; __devonFailTask.originalOrder = String(order || ''); __devonFailTask.handoffFrom = 'Finn'; __devonFailTask.handoffTo = 'Director'; __devonFailTask.deliveryKind = 'report'; __devonFailTask.requireBundle = false; __devonFailTask.approvalChair = false;
                    var __dfd = Date.now() + 600000;
                    while (Date.now() < __dfd && (__devonFailTask.status === 'queued' || __devonFailTask.status === 'working')) { if (__orderStopped()) { opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.'); return; } try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                    var __devonFailReview = reviewFor(__devonFailTask);
                    var __refText = String(__devonFailReview ? __devonFailReview.content || '' : '');
                    var __refVerdict = __devonFailTask.status !== 'done' ? 'UNRUN' : (/refusal (was )?(wrong|incorrect)|should have built/i.test(__refText) ? 'REFUSAL_WRONG' : 'REFUSAL_CORRECT');
                    if (__devonFailReview) { __devonFailReview.feedback = __refVerdict + ' (build refused)'; setReview(__devonFailReview, __refVerdict === 'REFUSAL_CORRECT' ? 'pending' : 'rejected', 'Devon judged refusal: ' + __refVerdict); }
                    paintChain();
                    window.__lastLandingChain.seats.push({ seat: 'Devon', status: __devonFailTask.status, taskId: __devonFailTask.id, verdict: __refVerdict, text: __refText.slice(0, 400) });
                    var __crudShaped = true; /* functional app orders never fall through to Finn bundle/skeleton */
                    if (__crudShaped) {
                        var __refMsg = 'Build refused honestly: ' + ((__wsRes && __wsRes.error) || 'workspace builder refused') + ' No substitute app was built and no prior approved ZIP was replaced. Restate the fields plainly (for example: build a Fishing Lures tracker with name, color and weight) or sign in and try again.';
                        opLog(__refMsg); opSetReport(__refMsg + ' Your order is restored in the order box — edit and retry.'); try { var __oi = document.getElementById('op-director-input') || document.getElementById('surface-director-input'); if (__oi) __oi.value = order; } catch(e) {} return;
                    }
                }
            }
            var buildReview = null, critiqueText = '';
            /* Run30 validity-first strict-improvement Operator merge:
               Run29 equal-score retention accepted broken JS, unlinked
               index.html, truncated CSS and invented prices. Now every
               candidate file/bundle is ranked lexicographically —
               (1) validity errors (exact-3 completeness/floors, link+
               script tags, JS parse, CSS closure, invented non-order
               prices/tiers), (2) total checkErrors count, (3) richness
               score — and replaces the prior only when STRICTLY better.
               Equal or worse keeps the prior file/bundle exactly, so a
               complete above-floor file beats a longer truncated one and
               Finn may safely regenerate the full linked exact-3 bundle
               each round: a worse regeneration cannot destroy the best. */
            var __REQ = ['app.js', 'index.html', 'styles.css'];
            var __FLOOR = { 'app.js': 1200, 'index.html': 3000, 'styles.css': 6000 };
            var __bestFiles = {}, __bestScore = -1, __lastFailing = [];
            function __extractFiles(content) {
                var map = {}, text = String(content || '');
                var pb = window.parseBundle ? parseBundle(text) : null;
                if (pb) { pb.files.forEach(function (f) { if (__REQ.indexOf(f.path) !== -1 && String(f.content || '').trim()) map[f.path] = String(f.content); }); if (Object.keys(map).length) return map; }
                var re = /<<<FILE\s+([^\s>]+)>>>\n?([\s\S]*?)(?=<<<FILE\s|<<<END BUNDLE>>>|$)/g, m;
                while ((m = re.exec(text))) { var p = m[1].trim().replace(/^["']|["']$/g, ''); if (__REQ.indexOf(p) !== -1) { var c = m[2].replace(/\n+$/, ''); if (c.trim()) map[p] = c; } }
                return map;
            }
            function __scoreFiles(map) {
                var s = 0;
                __REQ.forEach(function (p) { var c = map[p] || ''; if (c) s += 100000; s += Math.min(c.length, __FLOOR[p] + 1000); if (c.length >= __FLOOR[p]) s += 10000; });
                var idx = map['index.html'] || '', css = map['styles.css'] || '', js = map['app.js'] || '';
                s += Math.min((idx.match(/<svg/gi) || []).length, 5) * 500 + Math.min((css.match(/@keyframes/gi) || []).length, 5) * 500
                   + Math.min((css.match(/transition\s*:/gi) || []).length, 6) * 200 + Math.min((js.match(/addEventListener/g) || []).length, 5) * 200
                   + Math.min((css.match(/box-shadow\s*:/gi) || []).length, 6) * 100 + Math.min((idx.match(/<(rect|ellipse|circle|path|text)\b/gi) || []).length, 40) * 25;
                return s;
            }
            function __validityErrors(map) {
                var errs = [], idx = map['index.html'] || '', css = map['styles.css'] || '', js = map['app.js'] || '', all = idx + '\n' + css + '\n' + js, ord = String(order || '');
                { var __ext = all.match(/(?:src|href|action)\s*=\s*["'](?:https?:)?\/\/[^"']+|url\(\s*["']?(?:https?:)?\/\/[^)]+\)|fetch\(\s*["']https?:\/\/[^"']+/gi); if (__ext) errs.push('self-contained: external reference(s) ' + __ext.slice(0,3).join(', ') + ' — bundle must run standalone offline'); }
                __REQ.forEach(function (p) { if (!map[p]) errs.push('merged bundle missing ' + p); else { var __len = p === 'styles.css' ? map[p].replace(/\/\*[\s\S]*?\*\//g, '').length : map[p].length; if (__len < __FLOOR[p]) errs.push('premium floor: ' + p + ' ' + __len + (p === 'styles.css' ? ' non-comment' : '') + ' chars < ' + __FLOOR[p] + ' — complete file above floor required, comments do not count, truncated/shrunk file is invalid'); } });
                if (idx && !/<link\b[^>]*href\s*=\s*["']\.?\/?styles\.css["'][^>]*>/i.test(idx)) errs.push('validity: index.html missing <link rel="stylesheet" href="styles.css"> — unlinked page would render unstyled');
                if (idx && !/<script\b[^>]*src\s*=\s*["']\.?\/?app\.js["'][^>]*>/i.test(idx)) errs.push('validity: index.html missing <script src="app.js" defer></script> — unlinked page interactions would be dead');
                if (idx && !/<\/html>\s*$/i.test(idx)) errs.push('validity: index.html truncated — does not end with </html>');
                __extractBundleRefs(map).forEach(function (r) { errs.push('validity: ' + r); });
                if (js) { try { new Function(js); } catch (e) { errs.push('validity: app.js does not parse — ' + String(e && e.message || e).slice(0, 160)); } }
                if (css) {
                    var __cssBare = css.replace(/\/\*[\s\S]*?\*\//g, '');
                    var __open = (__cssBare.match(/\{/g) || []).length, __close = (__cssBare.match(/\}/g) || []).length;
                    if (/\/\*/.test(__cssBare)) errs.push('validity: styles.css has an unclosed comment — truncated CSS');
                    if (__open !== __close) errs.push('validity: styles.css braces unbalanced (' + __open + ' open vs ' + __close + ' close) — truncated CSS, complete above-floor CSS required');
                    if (!/\}\s*$/.test(css)) errs.push('validity: styles.css truncated — does not end with a closing }');
                }
                var __orderPrices = {};
                (ord.match(/\$\s?\d+(?:\.\d{1,2})?|\b\d+\.\d{2}\b/g) || []).forEach(function (p) { __orderPrices[parseFloat(p.replace(/[$\s]/g, '')).toFixed(2)] = true; });
                var __seenPrice = {};
                (all.match(/\$\s?\d+(?:\.\d{1,2})?/g) || []).forEach(function (p) { var v = parseFloat(p.replace(/[$\s]/g, '')).toFixed(2); if (v !== '0.00' && !__orderPrices[v] && !__seenPrice[v]) { __seenPrice[v] = true; errs.push('validity: invented price $' + v + ' not in Director order — only the order price verbatim, no invented prices or tiers'); } });
                if (/\$\s?\d+(?:\.\d{1,2})?\s*\/\s*(mo|month|yr|year)\b/i.test(all) && !/\$\s?\d+(?:\.\d{1,2})?\s*\/\s*(mo|month|yr|year)\b/i.test(ord)) errs.push('validity: invented recurring price period not in Director order');
                if (/\b(starter|basic|pro|premium|enterprise)\s+(plan|tier)\b/i.test(all) && !/\b(starter|basic|pro|enterprise)\s+(plan|tier)\b/i.test(ord)) errs.push('validity: invented pricing tier/plan not in Director order — no invented tiers');
                return errs;
            }
            function __projectSlug() {
                if (!__functionalMode) return 'landing-page';
                var m = String(order || '').match(/["“]([A-Z][A-Za-z0-9 '&-]{2,44})["”]/) || String(order || '').match(/\b(?:build|create|make)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?([A-Z][A-Za-z0-9]+(?:\s+[A-Z][A-Za-z0-9]+){0,3})\b/);
                var slug = String(m ? m[1] : 'functional-app').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
                return slug || 'functional-app';
            }
            function __buildEnvelope(map) {
                var out = '<<<BUNDLE {"project":"' + __projectSlug() + '","language":"html","entry":"index.html","required_files":["app.js","index.html","styles.css"]}>>>';
                __REQ.forEach(function (p) { if (map[p] != null) out += '\n<<<FILE ' + p + '>>>\n' + String(map[p]).replace(/\n+$/, ''); });
                return out + '\n<<<END BUNDLE>>>';
            }
            function __exact3(map) { return __REQ.every(function (p) { return !!(map[p] && String(map[p]).trim()); }); }
            async function __sha256(text) {
                try { if (window.crypto && crypto.subtle && window.TextEncoder) { var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))); return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); } } catch (e) {}
                return window.sha256HexSync ? sha256HexSync(String(text)) : null;
            }
            /* Run31 Devon gate, route (b) named honestly: Devon's brain
               in this chain is TEXT-ONLY (brainGenerate sends
               messages:[{role:'user',content:prompt}] — no image part),
               so the gate renders the exact artifact in a sandboxed
               srcdoc iframe (allow-scripts only, opaque origin, no
               parent access) at 390x844 and 320x700, captures a
               foreignObject screenshot of each viewport, computes
               visible-DOM facts (headline/names/buttons/form/SVG/cards
               bounding boxes in the first viewport), hashes each
               screenshot, and feeds facts + hashes to Devon, who must
               cite the headline text, named characters, and
               buttons/form seen. Forced FAIL — Devon PASS text can
               never override — when checkErrors are nonempty, the
               artifact is unverified/not exact-3, hash mismatches,
               screenshots are missing/blank, visible facts miss a
               floor, or Devon fails to cite the visible evidence.
               Verdict binds to envelope SHA-256 + finalReviewId. */
            function __devonProbeMain() {
                /* Run32 mirror of locked floors: effective contrast >=4.5
                   (>=3 large >=24px or >=18.66px bold; h1 >=24px), chain
                   opacity >=0.85, fonts >=12px, >=700 qualifying chars,
                   >=3 painted SVGs, >=3 deep cards, click/form truth.
                   Dec 19 veil relock: occlusion measured by paint order
                   (pointer-events:none veil, ancestor ::after veil and
                   backdrop-blur veil count for nothing / forced FAIL). */
                function norm(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
                function r2(x) { return Math.round(x * 100) / 100; }
                function parseColor(str) {
                    if (!str) return null; str = String(str).trim().toLowerCase();
                    if (str === 'transparent' || str === 'none') return [0, 0, 0, 0];
                    var m = str.match(/rgba?\(([^)]+)\)/);
                    if (m) { var q = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); if (q.length >= 3) return [q[0], q[1], q[2], q.length >= 4 ? q[3] : 1]; }
                    m = str.match(/^#([0-9a-f]{3,8})$/);
                    if (m) { var h = m[1]; if (h.length === 3 || h.length === 4) h = h.split('').map(function (c) { return c + c; }).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1]; }
                    return null;
                }
                function colorsIn(str) { var out = [], re = /rgba?\([^)]+\)/g, m; while ((m = re.exec(String(str || '')))) { var c = parseColor(m[0]); if (c) out.push(c); } return out; }
                function composite(fg, bg) { var a = fg[3] + bg[3] * (1 - fg[3]); if (a <= 0) return [0, 0, 0, 0]; return [0, 1, 2].map(function (i) { return (fg[i] * fg[3] + bg[i] * bg[3] * (1 - fg[3])) / a; }).concat([a]); }
                function lum(c) { function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
                function contrast(a, b) { var la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
                function cdist(a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); }
                function chainOpacity(el) {
                    var op = 1;
                    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
                        if (n.hasAttribute && n.hasAttribute('hidden')) return null;
                        if (n.getAttribute && n.getAttribute('aria-hidden') === 'true') return null;
                        var cs = getComputedStyle(n);
                        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return null;
                        var o = parseFloat(cs.opacity); if (!isNaN(o)) op *= o;
                    }
                    return op;
                }
                function effectiveBgs(el, includeSelf) {
                    var layers = [], coverage = 0;
                    for (var n = includeSelf ? el : el.parentElement; n && n.nodeType === 1; n = n.parentElement) {
                        var cs = getComputedStyle(n), img = cs.backgroundImage || '';
                        if (/gradient\(/.test(img)) { var stops = colorsIn(img); if (stops.length) { layers.push(stops); coverage = Math.max(coverage, Math.min.apply(null, stops.map(function (x) { return x[3]; }))); } }
                        var bgc = parseColor(cs.backgroundColor);
                        if (bgc && bgc[3] > 0) { layers.push([bgc]); coverage = Math.max(coverage, bgc[3]); }
                        if (coverage >= 0.999 && n !== el) break;
                    }
                    var cands = [[255, 255, 255, 1]];
                    for (var i = layers.length - 1; i >= 0; i--) { var next = []; cands.forEach(function (cand) { layers[i].forEach(function (col) { next.push(composite(col, cand)); }); }); cands = next.slice(0, 64); }
                    return cands;
                }
                function rectOf(el) { var r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; }
                function visRect(el) { if (!el || chainOpacity(el) === null) return null; var r = rectOf(el); if (r.w <= 0 || r.h <= 0 || r.right <= 0 || r.x >= innerWidth) return null; return r; }
                function inFirstR(r) { return !!r && r.bottom > 0 && r.y < innerHeight && r.right > 0 && r.x < innerWidth; }

                function backdropBlur(cs) { var b = 0, m, re = /blur\(\s*([\d.]+)px\s*\)/g, str = String(cs.backdropFilter || cs.webkitBackdropFilter || ''); while ((m = re.exec(str))) b = Math.max(b, parseFloat(m[1])); return b; }
                function paintAlphaOf(cs, el) {
                    var alpha = 0, bg = parseColor(cs.backgroundColor);
                    if (bg) alpha = Math.max(alpha, bg[3]);
                    var img = cs.backgroundImage || '';
                    if (img && img !== 'none') {
                        if (/url\(|image-set\(/.test(img)) alpha = 1;
                        colorsIn(img).forEach(function (c) { alpha = Math.max(alpha, c[3]); });
                    }
                    var shadow = String(cs.boxShadow || '');
                    if (/inset/.test(shadow)) {
                        var cols = colorsIn(shadow);
                        var lengths = (shadow.replace(/rgba?\([^)]+\)/g, '').match(/-?[\d.]+px/g) || []).map(function (x) { return parseFloat(x); });
                        if (lengths.length >= 4 && lengths[3] >= 40 && cols.length) alpha = Math.max(alpha, Math.max.apply(null, cols.map(function (c) { return c[3]; })));
                    }
                    if (el && /^(IMG|VIDEO|CANVAS|IFRAME|EMBED|OBJECT)$/.test(el.tagName)) alpha = 1;
                    return alpha;
                }
                function pseudoPaint(el) {
                    var alpha = 0, blur = 0, z = null, fixed = false;
                    ['::before', '::after'].forEach(function (which) {
                        var cs; try { cs = getComputedStyle(el, which); } catch (e) { return; }
                        if (!cs || !cs.content || cs.content === 'none' || cs.content === 'normal') return;
                        if (cs.display === 'none' || cs.visibility === 'hidden') return;
                        if (cs.position !== 'fixed' && cs.position !== 'absolute') return;
                        var w = parseFloat(cs.width), h = parseFloat(cs.height);
                        var left = parseFloat(cs.left), right = parseFloat(cs.right), top = parseFloat(cs.top), bottom = parseFloat(cs.bottom);
                        var er = el.getBoundingClientRect();
                        var coversW = (left <= 1 && right <= 1) || w >= Math.min(er.width, innerWidth) * 0.9;
                        var coversH = (top <= 1 && bottom <= 1) || h >= Math.min(er.height, innerHeight) * 0.9;
                        if (!coversW || !coversH) return;
                        var pa = paintAlphaOf(cs, null) * parseFloat(cs.opacity || '1');
                        if (pa >= alpha) { alpha = pa; var zz = parseInt(cs.zIndex, 10); z = isNaN(zz) ? null : zz; fixed = cs.position === 'fixed'; }
                        blur = Math.max(blur, backdropBlur(cs));
                    });
                    return { alpha: alpha, blur: blur, z: z, fixed: fixed };
                }
                var occluderCache = null;
                function occluders() {
                    if (occluderCache) return occluderCache;
                    occluderCache = [];
                    if (!document.body) return occluderCache;
                    [document.body].concat(Array.prototype.slice.call(document.body.querySelectorAll('*'))).forEach(function (el) {
                        if (/^(SCRIPT|STYLE|LINK|META|TITLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) return;
                        if (el.closest && el.closest('svg') && String(el.tagName).toLowerCase() !== 'svg') return;
                        var cs = getComputedStyle(el);
                        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return;
                        var chainO = chainOpacity(el);
                        if (chainO === null || chainO <= 0.05) return;
                        var pseudo = pseudoPaint(el);
                        var cls = el.className && el.className.baseVal !== undefined ? '' : String(el.className || '');
                        var desc = String(el.tagName).toLowerCase() + (cls ? '.' + cls.trim().split(/\s+/).join('.') : '') + (cs.position === 'fixed' ? ' (fixed)' : '');
                        var alpha = paintAlphaOf(cs, el) * chainO, blur = backdropBlur(cs);
                        if (alpha >= 0.35 || blur >= 3) occluderCache.push({ el: el, alpha: alpha, blur: blur, desc: desc, pseudo: false });
                        var pAlpha = pseudo.alpha * chainO;
                        if (pAlpha >= 0.35 || pseudo.blur >= 3) occluderCache.push({ el: el, alpha: pAlpha, blur: pseudo.blur, desc: desc + '::after/::before veil', pseudo: true, pseudoZ: pseudo.z, pseudoFixed: pseudo.fixed });
                    });
                    return occluderCache;
                }
                function occlusion(el, noScroll) {
                    var none = { occluded: false, by: '', alpha: 0 };
                    if (!el || !visRect(el)) return none;
                    var savedY = window.scrollY || 0;
                    try {
                        if (!noScroll) el.scrollIntoView({ block: 'center', behavior: 'instant' });
                        var r = el.getBoundingClientRect();
                        if (r.width <= 0 || r.height <= 0) return none;
                        var hitSamples = 0, centreAlpha = 0, maxAlpha = 0, by = '';
                        [[0.5,0.5],[0.25,0.25],[0.75,0.25],[0.25,0.75],[0.75,0.75]].forEach(function (f, i) {
                            var x = Math.min(Math.max(r.left + r.width * f[0], 1), innerWidth - 1);
                            var y = Math.min(Math.max(r.top + r.height * f[1], 1), innerHeight - 1);
                            if (x < r.left - 1 || x > r.right + 1 || y < r.top - 1 || y > r.bottom + 1) return;
                            var covering = occluders().filter(function (o) {
                                if (o.pseudo) { if (o.el === el || el.contains(o.el)) return false; }
                                else if (o.el === el || o.el.contains(el) || el.contains(o.el)) return false;
                                var or = o.el.getBoundingClientRect();
                                return or.width > 0 && or.height > 0 && x >= or.left && x <= or.right && y >= or.top && y <= or.bottom;
                            });
                            if (!covering.length) return;
                            var touched = [];
                            try {
                                covering.forEach(function (o) { touched.push([o.el, o.el.style.pointerEvents]); o.el.style.pointerEvents = 'auto'; });
                                touched.push([el, el.style.pointerEvents]); el.style.pointerEvents = 'auto';
                                var stack = document.elementsFromPoint(x, y);
                                var idx = -1;
                                for (var k = 0; k < stack.length; k++) { if (stack[k] === el || el.contains(stack[k]) || stack[k].contains(el)) { idx = k; break; } }
                                if (idx < 0) return;
                                var targetZ = 0;
                                for (var n = el; n && n.nodeType === 1; n = n.parentElement) { var ncs = getComputedStyle(n); if (ncs.position !== 'static') { var zz = parseInt(ncs.zIndex, 10); if (!isNaN(zz)) targetZ = Math.max(targetZ, zz); } }
                                var above = covering.filter(function (o) {
                                    return stack.slice(0, idx).indexOf(o.el) !== -1 ||
                                        (o.pseudo && ((o.pseudoZ !== null && o.pseudoZ > targetZ) || (o.pseudoFixed && targetZ <= 0)));
                                });
                                if (!above.length) return;
                                var remain = 1;
                                above.forEach(function (o) {
                                    remain *= (1 - Math.min(1, o.alpha));
                                    if (o.blur >= 3) remain = Math.min(remain, 0.1);
                                    if (o.alpha >= maxAlpha) { maxAlpha = o.alpha; by = o.desc + (o.blur >= 3 ? ' backdrop-blur ' + o.blur + 'px' : ''); }
                                });
                                var sampleAlpha = 1 - remain;
                                if (i === 0) centreAlpha = sampleAlpha;
                                if (sampleAlpha >= 0.35) hitSamples++;
                            } finally { touched.forEach(function (t) { t[0].style.pointerEvents = t[1]; }); }
                        });
                        return { occluded: hitSamples >= 3 || centreAlpha >= 0.85, by: by, alpha: r2(Math.max(maxAlpha, centreAlpha)) };
                    } catch (e) {
                        return { occluded: true, by: 'occlusion probe error', alpha: 1 };
                    } finally {
                        if (!noScroll) window.scrollTo({ top: savedY, behavior: 'instant' });
                    }
                }
                function textStyle(el) {
                    var cs = getComputedStyle(el), op = chainOpacity(el);
                    var fontSize = parseFloat(cs.fontSize) || 0;
                    var bold = (parseInt(cs.fontWeight, 10) >= 700) || cs.fontWeight === 'bold';
                    var threshold = (fontSize >= 24 || (fontSize >= 18.66 && bold)) ? 3 : 4.5;
                    var isSvgText = el.namespaceURI && el.namespaceURI.indexOf('svg') !== -1;
                    var fg = parseColor(isSvgText ? cs.fill : cs.color) || [0, 0, 0, 1];
                    var clipText = /text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '');
                    var bgs = effectiveBgs(el, !clipText), worst = 99;
                    if (clipText) { var stops = colorsIn(cs.backgroundImage); if (stops.length) fg = stops[0]; }
                    bgs.forEach(function (bg) {
                        var eff = composite([fg[0], fg[1], fg[2], fg[3] * (op === null ? 0 : op)], bg);
                        worst = Math.min(worst, contrast(eff, bg));
                    });
                    var occ = (op !== null && op >= 0.85 && fontSize >= 12) ? occlusion(el) : { occluded: false, by: '', alpha: 0 };
                    return { contrast: r2(worst), fontSize: r2(fontSize), opacity: op === null ? 0 : r2(op), threshold: threshold, occluded: occ.occluded, occludedBy: occ.by, occlusionAlpha: occ.alpha, qualifies: op !== null && op >= 0.85 && fontSize >= 12 && worst >= threshold && !occ.occluded };
                }
                var textNodes = [];
                function collectText() {
                    textNodes = [];
                    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), node;
                    while ((node = walker.nextNode())) {
                        var t = norm(node.nodeValue); if (!t) continue;
                        var el = node.parentElement; if (!el || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
                        var r = visRect(el); if (!r) continue;
                        textNodes.push({ text: t, el: el, bbox: r, firstViewport: inFirstR(r), style: textStyle(el) });
                    }
                }
                function findText(re) {
                    var hits = textNodes.filter(function (t) { return t.style.qualifies && re.test(t.text); });
                    var attempt = null;
                    textNodes.forEach(function (t) { if (re.test(t.text) && (!attempt || t.style.contrast > attempt.contrast)) attempt = { contrast: t.style.contrast, fontSize: t.style.fontSize, opacity: t.style.opacity, threshold: t.style.threshold }; });
                    if (!hits.length) return { found: false, firstViewport: false, attempt: attempt };
                    hits.sort(function (a, b) { return (b.firstViewport - a.firstViewport) || (b.style.contrast - a.style.contrast); });
                    var h = hits[0];
                    return { found: true, text: h.text.slice(0, 120), firstViewport: h.firstViewport, contrast: h.style.contrast, fontSize: h.style.fontSize, opacity: h.style.opacity, threshold: h.style.threshold, attempt: attempt };
                }
                var btnSel = 'button, [role="button"], input[type="submit"], input[type="button"], a[class*="btn"], a[class*="cta"], a[class*="button"]';
                function collect() {
                    collectText();
                    var facts = { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, hScroll: document.documentElement.scrollWidth > innerWidth + 1, title: document.title || '' };
                    var qualifying = textNodes.filter(function (t) { return t.style.qualifies; });
                    facts.visibleTextChars = qualifying.reduce(function (sum, t) { return sum + t.text.length; }, 0);
                    var __fsSet = {}; qualifying.forEach(function (t) { if (t.style.fontSize) __fsSet[Math.round(t.style.fontSize)] = 1; });
                    facts.fontSizeCount = Object.keys(__fsSet).length;
                    facts.occlusion = { occludedTextNodes: textNodes.filter(function (t) { return t.style.occluded; }).length, examples: textNodes.filter(function (t) { return t.style.occluded; }).slice(0, 5).map(function (t) { return { text: t.text.slice(0, 60), by: t.style.occludedBy, alpha: t.style.occlusionAlpha }; }) };
                    var h1 = document.querySelector('h1'), headline = null, attempt = null;
                    Array.prototype.slice.call(document.querySelectorAll('h1')).forEach(function (h) {
                        var st = textStyle(h), r = visRect(h);
                        if (norm(h.innerText || h.textContent).length >= 3 && (!attempt || st.contrast > attempt.contrast)) attempt = { contrast: st.contrast, fontSize: st.fontSize, opacity: st.opacity };
                        if (!headline && r && inFirstR(r) && st.qualifies && st.fontSize >= 24 && st.contrast >= 3) headline = { text: norm(h.innerText || h.textContent).slice(0, 160), rect: r, inFirstViewport: true, firstViewport: true, contrast: st.contrast, fontSize: st.fontSize, opacity: st.opacity, qualifies: true };
                    });
                    facts.headline = headline || (h1 ? { text: norm(h1.innerText || h1.textContent).slice(0, 160), rect: rectOf(h1), inFirstViewport: inFirstR(visRect(h1)), firstViewport: inFirstR(visRect(h1)), contrast: attempt ? attempt.contrast : 0, fontSize: attempt ? attempt.fontSize : 0, opacity: attempt ? attempt.opacity : 0, qualifies: false, attempt: attempt } : null);
                    facts.names = {};
                    ['Maya', 'Aria', 'Leo', 'Finn', 'Devon'].forEach(function (name) {
                        var f = findText(new RegExp('\\b' + name + '\\b'));
                        f.inFirstViewport = f.firstViewport; facts.names[name] = f;
                    });
                    facts.slogan = findText(/DIRECT THE TEAM\. BUILD THE THING\./);
                    facts.priceOneTime = findText(/\$14\.99\s+one\s+time/i);
                    facts.domain = findText(/getidirector\.com/i);
                    facts.credit = findText(/Billy Fouts/);
                    var allBtns = Array.prototype.slice.call(document.querySelectorAll(btnSel));
                    var btns = [];
                    allBtns.forEach(function (b, idx) {
                        var r = visRect(b), op = chainOpacity(b);
                        if (!r || r.w < 40 || r.h < 24 || op === null || op < 0.85) return;
                        if (occlusion(b).occluded) return;
                        var label = norm(b.innerText || b.value || b.getAttribute('aria-label') || '');
                        if (!label) return;
                        var inner = qualifying.filter(function (t) { return b.contains(t.el) && t.text.length >= 2; })[0];
                        if (!inner && !textStyle(b).qualifies) return;
                        btns.push({ idx: idx, label: label.slice(0, 60), firstViewport: inFirstR(r), contrast: inner ? inner.style.contrast : textStyle(b).contrast, fontSize: inner ? inner.style.fontSize : textStyle(b).fontSize, opacity: r2(op), menuOrCta: /menu|get|start|buy|join|order|cta/i.test(label + ' ' + (b.className || '')), isSubmit: !!b.closest('form') && ((b.getAttribute('type') || '').toLowerCase() === 'submit' || (b.tagName === 'BUTTON' && !b.getAttribute('type'))) });
                    });
                    facts.buttons = { visible: btns.length, inFirstViewport: btns.filter(function (b) { return b.firstViewport; }).length, labels: btns.map(function (b) { return b.label; }).slice(0, 8), measured: btns };
                    var forms = Array.prototype.slice.call(document.querySelectorAll('form'));
                    var formIdx = -1, formFields = 0;
                    forms.forEach(function (fm, i) { var r = visRect(fm), op = chainOpacity(fm); if (formIdx < 0 && r && op !== null && op >= 0.85 && !occlusion(fm).occluded) { formIdx = i; formFields = fm.querySelectorAll('input, select, textarea').length; } });
                    facts.form = { visible: formIdx >= 0 ? 1 : 0, fields: formFields };
                    facts.formIdx = formIdx;
                    function shapePainted(sh, bgCands) {
                        var cs = getComputedStyle(sh);
                        if (cs.display === 'none' || cs.visibility === 'hidden') return null;
                        var chain = 1;
                        for (var n = sh; n && n.nodeType === 1 && String(n.tagName).toLowerCase() !== 'svg'; n = n.parentElement) { var o = parseFloat(getComputedStyle(n).opacity); if (!isNaN(o)) chain *= o; }
                        if (chain < 0.5) return null;
                        var b = sh.getBoundingClientRect(); if (b.width <= 0 || b.height <= 0) return null;
                        var bboxArea = b.width * b.height;
                        function distinct(col) { return col && col[3] * chain >= 0.5 && bgCands.every(function (cand) { var eff = composite([col[0], col[1], col[2], col[3] * chain], cand); return cdist(eff, cand) >= 24 && contrast(eff, cand) >= 1.5; }); }
                        function paintOf(val) {
                            if (!val || val === 'none') return null;
                            var url = String(val).match(/url\(["']?#([^)"']+)["']?\)/);
                            if (url) { var grad = document.getElementById(url[1]); if (!grad) return null; var stops = Array.prototype.slice.call(grad.querySelectorAll('stop')).map(function (st) { var sc = getComputedStyle(st), c = parseColor(sc.stopColor); return c ? [c[0], c[1], c[2], c[3] * (parseFloat(sc.stopOpacity) || 1)] : null; }).filter(Boolean); return stops.filter(distinct)[0] || null; }
                            var c = parseColor(val); return distinct(c) ? c : null;
                        }
                        var area = 0, fillCol = paintOf(cs.fill), fillAlpha = parseFloat(cs.fillOpacity);
                        if (fillCol && (isNaN(fillAlpha) || fillAlpha >= 0.5)) area = Math.max(area, bboxArea);
                        var strokeCol = paintOf(cs.stroke), strokeW = parseFloat(cs.strokeWidth) || 0, strokeAlpha = parseFloat(cs.strokeOpacity);
                        if (strokeCol && strokeW >= 1 && (isNaN(strokeAlpha) || strokeAlpha >= 0.5)) area = Math.max(area, Math.min(bboxArea, 2 * (b.width + b.height) * strokeW));
                        if (String(sh.tagName).toLowerCase() === 'image' && chain >= 0.85) area = Math.max(area, bboxArea);
                        return area > 0 ? area : null;
                    }
                    var svgVisible = 0, svgFirst = 0, svgMeasured = [];
                    Array.prototype.slice.call(document.querySelectorAll('svg')).forEach(function (sv) {
                        var r = visRect(sv), op = chainOpacity(sv);
                        if (!r || r.w < 40 || r.h < 40 || r.w * r.h < 2500 || op === null || op < 0.85) return;
                        if (occlusion(sv).occluded) { svgMeasured.push({ w: r.w, h: r.h, paintedShapes: 0, paintedAreaFrac: 0, firstViewport: inFirstR(r), occluded: true }); return; }
                        var bgCands = effectiveBgs(sv, true), painted = 0, paintedArea = 0;
                        Array.prototype.slice.call(sv.querySelectorAll('circle,rect,path,ellipse,polygon,polyline,line,text,image,use')).forEach(function (sh) { var a = shapePainted(sh, bgCands); if (a) { painted++; paintedArea += a; } });
                        var frac = paintedArea / (r.w * r.h);
                        svgMeasured.push({ w: r.w, h: r.h, paintedShapes: painted, paintedAreaFrac: r2(Math.min(frac, 9)), firstViewport: inFirstR(r) });
                        if (painted < 2 || frac < 0.04) return;
                        svgVisible++; if (inFirstR(r)) svgFirst++;
                    });
                    facts.svg = { visible: svgVisible, inFirstViewport: svgFirst, measured: svgMeasured, sizedUses: Array.prototype.slice.call(document.querySelectorAll('use')).filter(function (u) { return u.getAttribute('width') && u.getAttribute('height'); }).length };
                    var pageBg = effectiveBgs(document.body, true)[0] || [255, 255, 255, 1];
                    var cardSel = '[class*="card"], [class*="tile"], [class*="panel"], [class*="feature"], [class*="character"], [class*="teammate"], [class*="desk"], article';
                    var cardAll = Array.prototype.slice.call(document.querySelectorAll(cardSel));
                    var cardEls = cardAll.filter(function (el) { return !cardAll.some(function (o) { return o !== el && el.contains(o); }); });
                    var deepCards = 0, cardMeasured = [];
                    cardEls.forEach(function (card) {
                        var r = visRect(card), op = chainOpacity(card);
                        if (!r || r.w < 100 || r.h < 60 || op === null || op < 0.85) return;
                        if (occlusion(card).occluded) { cardMeasured.push({ chars: 0, painted: false, opacity: r2(op), occluded: true }); return; }
                        var chars = qualifying.filter(function (t) { return card.contains(t.el); }).reduce(function (sum, t) { return sum + t.text.length; }, 0);
                        var cs = getComputedStyle(card), painted = false;
                        [parseColor(cs.backgroundColor), parseColor(cs.borderTopColor), parseColor(cs.borderLeftColor)].concat(colorsIn(cs.boxShadow)).forEach(function (c) { if (c && c[3] >= 0.5 && cdist(composite(c, pageBg), pageBg) >= 12) painted = true; });
                        if (/gradient\(/.test(cs.backgroundImage || '') && colorsIn(cs.backgroundImage).some(function (c) { return c[3] >= 0.5 && cdist(composite(c, pageBg), pageBg) >= 12; })) painted = true;
                        cardMeasured.push({ chars: chars, painted: painted, opacity: r2(op) });
                        if (chars >= 40 && painted) deepCards++;
                    });
                    facts.cards = deepCards; facts.cardMeasured = cardMeasured;
                    var header = document.querySelector('header, nav');
                    facts.header = header ? rectOf(header) : null;
                    facts.headerCtaOverlapHeadline = false;
                    if (header && h1) { var hr = h1.getBoundingClientRect(); Array.prototype.slice.call(header.querySelectorAll('a, button')).forEach(function (el) { var rr = el.getBoundingClientRect(); if (rr.width > 0 && rr.left < hr.right && rr.right > hr.left && rr.top < hr.bottom && rr.bottom > hr.top) facts.headerCtaOverlapHeadline = true; }); }
                    var hero = document.querySelector('[class*="hero"], section');
                    facts.heroHeight = hero ? Math.round(hero.getBoundingClientRect().height) : null;
                    var bodyText = norm(document.body.innerText || '');
                    facts.text = { slogan: facts.slogan.found, priceOneTime: facts.priceOneTime.found, credit: facts.credit.found, chars: facts.visibleTextChars, visible: bodyText.slice(0, 4000) };
                    var hrefs = Array.prototype.slice.call(document.querySelectorAll('a[href]')).map(function (a) { return a.getAttribute('href'); });
                    facts.links = { httpsGetidirector: hrefs.some(function (h) { return /^https:\/\/getidirector\.com\/?$/i.test(h || ''); }), bareDomain: hrefs.filter(function (h) { return /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+/i.test(h || '') && !/\.(html?|css|js)$/i.test(h || ''); }) };
                    return facts;
                }
                function gridPixelSample() {
                    /* In-page pixel spirit: sample first viewport on an 8px
                       grid via elementFromPoint, resolve painted colour at
                       each point (SVG fill, else effective background with
                       gradient interpolation by point position). */
                    var csCache = new Map();
                    function csOf(el) { if (!csCache.has(el)) csCache.set(el, getComputedStyle(el)); return csCache.get(el); }
                    function gradientColourAt(el, x, y) {
                        var cs = csOf(el), img = cs.backgroundImage || '';
                        if (!/gradient\(/.test(img)) return null;
                        var stops = colorsIn(img); if (!stops.length) return null;
                        var r = el.getBoundingClientRect();
                        var t = 0.5;
                        if (/radial-gradient/.test(img)) {
                            var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                            var maxR = Math.max(r.width, r.height) / 2 || 1;
                            t = Math.min(1, Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / maxR);
                        } else {
                            var ang = img.match(/linear-gradient\(\s*(-?[\d.]+)deg/);
                            var deg = ang ? parseFloat(ang[1]) : 180;
                            var rad = (deg - 90) * Math.PI / 180;
                            var dx = Math.cos(rad), dy = Math.sin(rad);
                            var denom = Math.abs(r.width * dx) + Math.abs(r.height * dy) || 1;
                            t = ((x - (r.left + r.width / 2)) * dx + (y - (r.top + r.height / 2)) * dy) / denom + 0.5;
                            t = Math.max(0, Math.min(1, t));
                        }
                        var pos = t * (stops.length - 1), lo = Math.floor(pos), hi = Math.min(stops.length - 1, lo + 1), frac = pos - lo;
                        return [0, 1, 2].map(function (i) { return stops[lo][i] + (stops[hi][i] - stops[lo][i]) * frac; }).concat([stops[lo][3] + (stops[hi][3] - stops[lo][3]) * frac]);
                    }
                    function colourAt(x, y) {
                        var el = document.elementFromPoint(x, y);
                        if (!el) return [255, 255, 255, 1];
                        if (el.namespaceURI && el.namespaceURI.indexOf('svg') !== -1 && String(el.tagName).toLowerCase() !== 'svg') {
                            var fill = parseColor(csOf(el).fill);
                            if (fill && fill[3] > 0.3) return fill;
                        }
                        for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
                            var g = gradientColourAt(n, x, y);
                            if (g && g[3] >= 0.92) return g;
                            var bg = parseColor(csOf(n).backgroundColor);
                            if (bg && bg[3] >= 0.92) return bg;
                            if (g && g[3] > 0.3) return composite(g, [255, 255, 255, 1]);
                            if (bg && bg[3] > 0.3) return composite(bg, [255, 255, 255, 1]);
                        }
                        return [255, 255, 255, 1];
                    }
                    var hist = {}, samples = [], sum = 0, sum2 = 0;
                    for (var y = 6; y < innerHeight; y += 12) {
                        for (var x = 6; x < innerWidth; x += 12) {
                            var px = colourAt(x, y).slice(0, 3).map(Math.round);
                            var key = px.join(','); hist[key] = (hist[key] || 0) + 1;
                            samples.push(px);
                            var v = (px[0] + px[1] + px[2]) / 3; sum += v; sum2 += v * v;
                        }
                    }
                    var n = samples.length, modalKey = null, modalCount = -1;
                    Object.keys(hist).forEach(function (k) { if (hist[k] > modalCount) { modalCount = hist[k]; modalKey = k; } });
                    var modal = modalKey ? modalKey.split(',').map(Number) : [255, 255, 255];
                    var nonBg = 0, colours = {};
                    samples.forEach(function (px) {
                        if (cdist(px, modal) > 16) nonBg++;
                        colours[(px[0] >> 4) + ',' + (px[1] >> 4) + ',' + (px[2] >> 4)] = 1;
                    });
                    var mean = n ? sum / n : 0, variance = n ? Math.round(sum2 / n - mean * mean) : 0;
                    return { nonBgFrac: r2(n ? nonBg / n : 0), quantizedDistinct: Object.keys(colours).length, lumStd: r2(Math.sqrt(Math.max(variance, 0))), modal: modal, samples: n, variance: variance };
                }
                function screenshot(done) {
                    /* Capture = serialized foreignObject SVG of the exact
                       viewport DOM (bytes + hash bound in gate) plus DOM
                       grid pixel sample. Canvas PNG readback of a
                       foreignObject is tainted in Chrome, so no PNG is
                       claimed in-page; harness CDP PNGs are the PNG proof. */
                    try {
                        window.scrollTo(0, 0);
                        var pixel = gridPixelSample();
                        var clone = document.documentElement.cloneNode(true);
                        Array.prototype.slice.call(clone.querySelectorAll('script')).forEach(function (el) { el.remove(); });
                        clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
                        clone.setAttribute('style', 'width:' + innerWidth + 'px;height:' + innerHeight + 'px;overflow:hidden;margin:0;');
                        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + innerWidth + '" height="' + innerHeight + '"><foreignObject width="100%" height="100%">' + new XMLSerializer().serializeToString(clone) + '</foreignObject></svg>';
                        done({ dataUrl: 'data:image/svg+xml;utf8,' + encodeURIComponent(svg), bytes: svg.length, variance: pixel.variance, pixel: pixel, capture: 'foreignObject-svg-serialized+dom-grid-pixel-sample' });
                    } catch (e) { done({ error: 'screenshot failed: ' + (e && e.message || e), bytes: 0, variance: 0 }); }
                }
                function clickTest(facts, done) {
                    var result = { buttonEffects: 0, firstViewportButtonEffect: false, menuOrCtaEffect: false, formEffect: false, details: [] };
                    var mutations = 0;
                    var observer = null;
                    try { observer = new MutationObserver(function (ms) { mutations += ms.length; }); observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true }); } catch (e) {}
                    document.addEventListener('click', function (ev) {
                        var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
                        if (a) ev.preventDefault();
                    }, false);
                    var formPrevented = null;
                    document.addEventListener('submit', function (ev) { formPrevented = ev.defaultPrevented; ev.preventDefault(); }, false);
                    function snap() { return { text: norm(document.body.innerText || ''), scrollY: window.scrollY || 0, hash: location.hash || '', mutations: mutations }; }
                    function changed(a, b) { return b.mutations > a.mutations || b.text !== a.text || Math.abs(b.scrollY - a.scrollY) > 24 || b.hash !== a.hash; }
                    var allBtns = Array.prototype.slice.call(document.querySelectorAll(btnSel));
                    var queue = (facts.buttons.measured || []).filter(function (b) { return !b.isSubmit; }).slice(0, 6);
                    function nextBtn(i) {
                        if (i >= queue.length) return doForm();
                        var m = queue[i], el = allBtns[m.idx];
                        if (!el) return nextBtn(i + 1);
                        var href = el.getAttribute && el.getAttribute('href');
                        if (href && /^https:\/\//i.test(href)) {
                            result.buttonEffects++; if (m.firstViewport) result.firstViewportButtonEffect = true; if (m.menuOrCta) result.menuOrCtaEffect = true;
                            result.details.push(m.label + ':https-href');
                            return nextBtn(i + 1);
                        }
                        try { el.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
                        setTimeout(function () {
                            var occ = occlusion(el, true);
                            if (occ.occluded) { result.details.push(m.label + ':occluded-by-veil'); return nextBtn(i + 1); }
                            mutations = 0;
                            var before = snap();
                            var hashTarget = !!(href && href.charAt(0) === '#' && href.length > 1 && document.querySelector(href));
                            try { el.click(); } catch (e) {}
                            setTimeout(function () {
                                var after = snap(), eff = hashTarget || changed(before, after);
                                if (eff) { result.buttonEffects++; if (m.firstViewport) result.firstViewportButtonEffect = true; if (m.menuOrCta) result.menuOrCtaEffect = true; }
                                result.details.push(m.label + ':' + (eff ? 'effect' : 'dead'));
                                nextBtn(i + 1);
                            }, 650);
                        }, 250);
                    }
                    function doForm() {
                        var forms = Array.prototype.slice.call(document.querySelectorAll('form'));
                        var form = facts.formIdx >= 0 ? forms[facts.formIdx] : null;
                        if (!form) { if (observer) observer.disconnect(); return done(result); }
                        var action = form.getAttribute('action') || '';
                        if (/^https:\/\//i.test(action)) { result.formEffect = true; result.details.push('form:https-action'); if (observer) observer.disconnect(); return done(result); }
                        Array.prototype.slice.call(form.querySelectorAll('input, textarea')).forEach(function (inp) {
                            var type = (inp.getAttribute('type') || 'text').toLowerCase();
                            if (type === 'email') inp.value = 'buyer@example.com';
                            else if (type === 'text' || type === 'search' || inp.tagName === 'TEXTAREA') inp.value = 'iDIRECTOR buyer';
                            else if (type === 'checkbox' || type === 'radio') inp.checked = true;
                            inp.dispatchEvent(new Event('input', { bubbles: true }));
                            inp.dispatchEvent(new Event('change', { bubbles: true }));
                        });
                        try { form.scrollIntoView({ block: 'center' }); } catch (e) {}
                        setTimeout(function () {
                            if (occlusion(form, true).occluded) { result.details.push('form:occluded-by-veil'); if (observer) observer.disconnect(); return done(result); }
                            mutations = 0; var before = snap(); formPrevented = null;
                            var submitBtn = form.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
                            try { if (form.requestSubmit && submitBtn) form.requestSubmit(submitBtn); else if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
                            catch (e) { try { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); } catch (e2) {} }
                            setTimeout(function () {
                                var after = snap();
                                result.formEffect = formPrevented === true && changed(before, after);
                                result.details.push('form:prevented=' + formPrevented + ',changed=' + changed(before, after));
                                if (observer) observer.disconnect();
                                done(result);
                            }, 650);
                        }, 60);
                    }
                    nextBtn(0);
                }
                setTimeout(function () {
                    var facts;
                    try { facts = collect(); } catch (e) { facts = { error: 'visible-facts failed: ' + (e && e.message || e) }; }
                    screenshot(function (shot) {
                        if (facts && !facts.error) {
                            try {
                                clickTest(facts, function (ct) {
                                    facts.clickTest = ct;
                                    parent.postMessage({ __devonProbe: 1, width: innerWidth, facts: facts, screenshot: shot }, '*');
                                });
                                return;
                            } catch (e) { facts.clickTest = { buttonEffects: 0, firstViewportButtonEffect: false, menuOrCtaEffect: false, formEffect: false, error: String(e && e.message || e) }; }
                        }
                        parent.postMessage({ __devonProbe: 1, width: innerWidth, facts: facts, screenshot: shot }, '*');
                    });
                }, 700);
            }
            function __devonVisibleFacts(map, width, height) {
                return new Promise(function (resolve) {
                    var idx = String(map['index.html'] || ''), css = String(map['styles.css'] || ''), js = String(map['app.js'] || '');
                    var probe = '<script>(' + __devonProbeMain.toString() + ')();<\/script>';
                    var doc = idx.replace(/<link\b[^>]*href\s*=\s*["']\.?\/?styles\.css["'][^>]*>/i, '<style>' + css.replace(/<\/style/gi, '<\\/style') + '<\/style>');
                    var inlineJs = '<script>' + js.replace(/<\/script/gi, '<\\/script') + '<\/script>' + probe;
                    if (/<script\b[^>]*src\s*=\s*["']\.?\/?app\.js["'][^>]*>\s*<\/script>/i.test(doc)) doc = doc.replace(/<script\b[^>]*src\s*=\s*["']\.?\/?app\.js["'][^>]*>\s*<\/script>/i, inlineJs);
                    else doc = doc.replace(/<\/body>/i, inlineJs + '</body>');
                    var frame = document.createElement('iframe');
                    frame.setAttribute('sandbox', 'allow-scripts allow-forms'); /* allow-forms so submit event fires for click-truth; probe bubble listener preventDefaults after page handlers, frame stays opaque-origin */
                    frame.setAttribute('aria-hidden', 'true');
                    frame.style.cssText = 'position:fixed;left:0;top:0;border:0;opacity:0;pointer-events:none;z-index:2147483647;width:' + width + 'px;height:' + height + 'px;'; /* onscreen-but-invisible so smooth-scroll/rAF actually run for click truth; offscreen frames freeze animation */
                    var settled = false;
                    function finish(result) { if (settled) return; settled = true; window.removeEventListener('message', onMsg); try { frame.remove(); } catch (e) {} resolve(result); }
                    function onMsg(ev) { if (ev.source !== frame.contentWindow || !ev.data || ev.data.__devonProbe !== 1) return; finish({ facts: ev.data.facts || null, screenshot: ev.data.screenshot || null }); }
                    window.addEventListener('message', onMsg);
                    setTimeout(function () { finish({ facts: null, screenshot: null, error: 'visible-facts probe timeout at ' + width + 'px' }); }, 15000);
                    frame.srcdoc = doc;
                    document.body.appendChild(frame);
                });
            }
            /* Devon verdict persistence (QA patch 3): the cache survives
               the chain and page reload via localStorage. The storage key
               binds artifactSha256 + finalReviewId + checker state
               (verified/checkErrorCount) + gate label (e.g. round vs
               final), and record validation re-checks all of sha, checker
               state, and label — a verdict rendered under one label is
               never reused under another. Lookup also reuses a stored
               verdict for the same sha + checker state + label recorded
               under a different finalReviewId, so identical bytes with
               identical checker state and label cannot flip FAIL->PASS
               (or PASS->FAIL) across rerun/reload/new review id; re-judge
               requires changed bytes, changed checker state, or a
               different label. The deterministic non-exact-3 FAIL (zero
               brain calls, missing-file list derived from the exact
               bytes the sha binds) IS cached like any rendered verdict.
               Brain-failure and probe-error results are NOT cached
               (store condition below): no Devon verdict was rendered for
               them, so a later run judges those bytes for the first
               time — a gate-malfunction retry, not a verdict flip. */
            var __devonVerdictBySha = {};
            var __DEVON_VERDICT_LS_PREFIX = 'idirector-devon-verdict-v1:';
            function __devonVerdictLabel(label) { return String(label == null ? '' : label); }
            function __devonVerdictKey(sha, finalReviewId, verified, checkErrorCount, label) {
                return __DEVON_VERDICT_LS_PREFIX + sha + ':' + String(finalReviewId == null ? '' : finalReviewId) +
                    ':' + (verified === true ? '1' : '0') + ':' + String(checkErrorCount | 0) +
                    ':' + encodeURIComponent(__devonVerdictLabel(label));
            }
            function __devonVerdictValid(v, sha, verified, checkErrorCount, label) {
                return !!(v && v.artifactSha256 === sha && typeof v.pass === 'boolean' &&
                    v.verified === (verified === true) && (v.checkErrorCount | 0) === (checkErrorCount | 0) &&
                    __devonVerdictLabel(v.label) === __devonVerdictLabel(label) && typeof v.label === 'string');
            }
            function __devonVerdictLookup(sha, finalReviewId, verified, checkErrorCount, label) {
                var key = __devonVerdictKey(sha, finalReviewId, verified, checkErrorCount, label), found = null, k;
                if (__devonVerdictValid(__devonVerdictBySha[key], sha, verified, checkErrorCount, label)) return __devonVerdictBySha[key];
                try {
                    var raw = localStorage.getItem(key);
                    if (raw) found = JSON.parse(raw);
                    if (!__devonVerdictValid(found, sha, verified, checkErrorCount, label)) {
                        found = null;
                        for (var i = 0; i < localStorage.length; i++) {
                            k = localStorage.key(i);
                            if (!k || k.indexOf(__DEVON_VERDICT_LS_PREFIX) !== 0) continue;
                            var v = null;
                            try { v = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e2) {}
                            if (__devonVerdictValid(v, sha, verified, checkErrorCount, label)) { found = v; break; }
                        }
                    }
                } catch (e) { found = null; }
                if (!found) for (k in __devonVerdictBySha) {
                    if (Object.prototype.hasOwnProperty.call(__devonVerdictBySha, k) &&
                        __devonVerdictValid(__devonVerdictBySha[k], sha, verified, checkErrorCount, label)) { found = __devonVerdictBySha[k]; break; }
                }
                if (found) __devonVerdictBySha[key] = found;
                return found;
            }
            function __devonVerdictStore(sha, finalReviewId, verified, checkErrorCount, label, verdict) {
                var key = __devonVerdictKey(sha, finalReviewId, verified, checkErrorCount, label);
                var record = { pass: verdict.pass, text: verdict.text, sha256: sha, artifactSha256: sha,
                    finalReviewId: finalReviewId == null ? null : finalReviewId,
                    label: __devonVerdictLabel(label),
                    verified: verified === true, checkErrorCount: checkErrorCount | 0,
                    facts: verdict.facts, screenshots: verdict.screenshots,
                    factErrors: verdict.factErrors, route: verdict.route, storedAt: Date.now() };
                __devonVerdictBySha[key] = record;
                try { localStorage.setItem(key, JSON.stringify(record)); }
                catch (e) {
                    /* Quota/unavailable: prune oldest verdict records once
                       and retry; in-memory cache still holds this chain. */
                    try {
                        var keys = [];
                        for (var i = 0; i < localStorage.length; i++) {
                            var k = localStorage.key(i);
                            if (k && k.indexOf(__DEVON_VERDICT_LS_PREFIX) === 0 && k !== key) keys.push(k);
                        }
                        keys.sort(function (a, b) {
                            var ta = 0, tb = 0;
                            try { ta = (JSON.parse(localStorage.getItem(a) || '{}').storedAt | 0); } catch (e2) {}
                            try { tb = (JSON.parse(localStorage.getItem(b) || '{}').storedAt | 0); } catch (e3) {}
                            return ta - tb;
                        });
                        keys.slice(0, Math.ceil(keys.length / 2)).forEach(function (k) { try { localStorage.removeItem(k); } catch (e4) {} });
                        localStorage.setItem(key, JSON.stringify(record));
                    } catch (e5) {}
                }
                return record;
            }
            async function __devonGateRun(content, verified, checkErrorCount, label, finalReviewId) {
                var map = __extractFiles(content || '');
                var sha = await __sha256(content || '');
                var __cached = sha ? __devonVerdictLookup(sha, finalReviewId, verified, checkErrorCount, label) : null;
                if (__cached) {
                    return { pass: __cached.pass, text: __cached.text, sha256: sha, facts: __cached.facts,
                        screenshots: __cached.screenshots, factErrors: (__cached.factErrors || []).slice(),
                        route: __cached.route + ' [verdict reused for identical artifact sha256 + checker state + label (verified=' +
                            String(__cached.verified) + ' checkErrorCount=' + String(__cached.checkErrorCount) +
                            ' label=' + JSON.stringify(__cached.label) +
                            ', bound finalReviewId=' + String(__cached.finalReviewId) + ') — re-judge requires changed bytes, checker state, or label]',
                        reusedVerdict: true, finalReviewId: __cached.finalReviewId };
                }
                if (!__exact3(map)) {
                    /* Devon never critiques a nonexistent bundle (Dec 19):
                       no exact-3 artifact = recorded gate FAIL, zero
                       Devon brain calls, no rendered-fiction critique.
                       Deterministic for the exact bytes the sha binds
                       (same bytes -> same missing list), so this FAIL is
                       cached under sha + checker state + label exactly
                       like a rendered verdict and reused verbatim. */
                    var __missing = __REQ.filter(function (path) { return !map[path]; });
                    var __noBundleVerdict = { pass: false,
                        text: 'VISUAL_VERDICT: FAIL\nNo exact-3 bundle exists (missing ' + __missing.join(', ') +
                            ') — Devon not consulted, no critique of a nonexistent bundle.',
                        sha256: sha, facts: null, screenshots: [],
                        factErrors: ['no exact-3 bundle: missing ' + __missing.join(', ')],
                        route: 'no bundle — Devon not consulted (deterministic non-exact-3 FAIL, cached)' };
                    if (sha) __devonVerdictStore(sha, finalReviewId, verified, checkErrorCount, label, __noBundleVerdict);
                    return __noBundleVerdict;
                }
                var r390 = await __devonVisibleFacts(map, 390, 844);
                var r320 = await __devonVisibleFacts(map, 320, 700);
                var shots = [];
                for (var __si = 0; __si < 2; __si++) {
                    var __r = __si === 0 ? r390 : r320, __w = __si === 0 ? 390 : 320;
                    var __shot = (__r && __r.screenshot) || null;
                    shots.push({ width: __w, hash: __shot && __shot.dataUrl ? await __sha256(__shot.dataUrl) : null, bytes: __shot ? (__shot.bytes || 0) : 0, variance: __shot ? (__shot.variance || 0) : 0, pixel: __shot ? (__shot.pixel || null) : null, error: (__r && __r.error) || (__shot && __shot.error) || null });
                }
                var f = r390.facts, f320 = r320.facts, factErrors = [], ord = String(order || ''); var __brand = __requiredBranding(ord, __functionalMode);
                if (!f || f.error) factErrors.push('390 visible facts missing: ' + ((f && f.error) || r390.error || 'no probe result'));
                if (!f320 || f320.error) factErrors.push('320 visible facts missing: ' + ((f320 && f320.error) || r320.error || 'no probe result'));
                shots.forEach(function (sh) { var px = sh.pixel || {}; if (!sh.hash || sh.bytes < 3000 || sh.variance < 10 || (px.nonBgFrac || 0) < 0.20 || (px.quantizedDistinct || 0) < 40 || (px.lumStd || 0) < 20) factErrors.push(sh.width + ' screenshot/pixel floor failed (bytes=' + sh.bytes + ' variance=' + sh.variance + ' nonBg=' + px.nonBgFrac + ' colours=' + px.quantizedDistinct + ' lumStd=' + px.lumStd + (sh.error ? ' error=' + sh.error : '') + ') — pixel floors nonBg>=0.20 grid-colours>=40 (in-page grid sample; locked PNG floor colours>=200) lumStd>=20'); });
                if (f && !f.error) {
                    if (!f.headline || !f.headline.text || !f.headline.inFirstViewport) factErrors.push('390 headline not visible in first viewport: ' + JSON.stringify(f.headline));
                    __requiredTeamLabels(ord).forEach(function (n) { if (!(f.names[n] && f.names[n].inFirstViewport)) factErrors.push('390 character label ' + n + ' not visible in first viewport'); });
                    if (!f.buttons || f.buttons.visible < 4) factErrors.push('390 visible buttons ' + (f.buttons ? f.buttons.visible : 0) + ' < 4');
                    if (!f.svg || f.svg.visible < 3) factErrors.push('390 visible inline SVG ' + (f.svg ? f.svg.visible : 0) + ' < 3');
                    if (f.cards < 3) factErrors.push('390 visible cards ' + f.cards + ' < 3');
                    if (!f.form || f.form.visible < 1) factErrors.push('390 no visible form');
                    if (f.hScroll) factErrors.push('390 horizontal scroll (scrollWidth=' + f.scrollWidth + ')');
                    if (f.headerCtaOverlapHeadline) factErrors.push('390 header CTA overlaps headline');
                    if (__brand.slogan && !f.text.slogan) factErrors.push('390 exact slogan DIRECT THE TEAM. BUILD THE THING. not visible');
                    if (__brand.price && !f.text.priceOneTime) factErrors.push('390 exact $14.99 one time not visible');
                    if (__brand.domain && !f.links.httpsGetidirector) factErrors.push('390 href="https://getidirector.com" link not present in rendered artifact');
                    if (f.links.bareDomain.length) factErrors.push('390 bare-domain href(s) rendered: ' + f.links.bareDomain.join(', ') + ' — external URL must be https://getidirector.com');
                    if (__brand.credit && !f.text.credit) factErrors.push('390 Billy Fouts credit not visible');
                }
                if (f320 && !f320.error) {
                    if (!f320.headline || !f320.headline.inFirstViewport) factErrors.push('320 headline not visible in first viewport');
                    if (f320.hScroll) factErrors.push('320 horizontal scroll (scrollWidth=' + f320.scrollWidth + ')');
                    if (f320.headerCtaOverlapHeadline) factErrors.push('320 header CTA overlaps headline (mobile header collision)');
                }
                /* Run32 locked-floor mirror: forced FAIL on any miss at
                   either width (contrast/opacity/font/qualifying chars/
                   painted SVG/deep cards/click-form truth). */
                [[f, 390], [f320, 320]].forEach(function (pair) {
                    var ff = pair[0], w = pair[1];
                    if (!ff || ff.error) return;
                    function measuredOk(item) { return !!(item && item.found && item.contrast >= (item.threshold || 4.5) && item.fontSize >= 12 && item.opacity >= 0.85); }
                    if (!ff.headline || !ff.headline.qualifies || ff.headline.contrast < 3 || ff.headline.fontSize < 24 || ff.headline.opacity < 0.85) factErrors.push(w + ' headline floors failed (contrast>=3 font>=24 opacity>=0.85): ' + JSON.stringify(ff.headline));
                    if (__brand.slogan && !measuredOk(ff.slogan)) factErrors.push(w + ' slogan not qualifying visible (contrast>=4.5 or >=3 large, font>=12, opacity>=0.85): ' + JSON.stringify(ff.slogan));
                    __requiredTeamLabels(ord).forEach(function (n) {
                        if (!measuredOk(ff.names && ff.names[n])) factErrors.push(w + ' name ' + n + ' not qualifying visible: ' + JSON.stringify(ff.names && ff.names[n]));
                        else if (w === 390 && !ff.names[n].firstViewport) factErrors.push('390 name ' + n + ' not in first viewport');
                    });
                    if (__brand.price && !measuredOk(ff.priceOneTime)) factErrors.push(w + ' $14.99 one time not qualifying visible: ' + JSON.stringify(ff.priceOneTime));
                    if (__brand.domain && !measuredOk(ff.domain)) factErrors.push(w + ' getidirector.com not qualifying visible: ' + JSON.stringify(ff.domain));
                    if (__brand.credit && !measuredOk(ff.credit)) factErrors.push(w + ' Billy Fouts credit not qualifying visible: ' + JSON.stringify(ff.credit));
                    if ((ff.visibleTextChars || 0) < 700) factErrors.push(w + ' qualifying visible text chars ' + (ff.visibleTextChars || 0) + ' < 700');
                    if ((ff.fontSizeCount || 0) < 3) factErrors.push(w + ' typography hierarchy: only ' + (ff.fontSizeCount || 0) + ' distinct rendered font sizes < 3 (flat single-size type is template slop)');
                    __internalStampHits(ff.text && ff.text.visible, ord).forEach(function (h) { factErrors.push(w + ' internal stamp visible in rendered text (screenshot/OCR-clean law): ' + h); });
                    __unorderedTeamLabels(ff.text && ff.text.visible, ord).forEach(function (n) { factErrors.push(w + ' unordered teammate label ' + n + ' visible in rendered text — subject app buyer-clean law'); });
                    if (ff.occlusion && ff.occlusion.occludedTextNodes > 0) factErrors.push(w + ' occluded by veil: ' + ff.occlusion.occludedTextNodes + ' text nodes human-invisible ' + JSON.stringify(ff.occlusion.examples || []));
                    if (!ff.svg || ff.svg.visible < 3) factErrors.push(w + ' painted SVG ' + (ff.svg ? ff.svg.visible : 0) + ' < 3 (>=2 painted shapes distinct from bg, area>=4%, opacity>=0.85)');
                    if (w === 390 && (!ff.svg || ff.svg.inFirstViewport < 1)) factErrors.push('390 painted SVG in first viewport < 1');
                    if (!ff.buttons || ff.buttons.visible < 4) factErrors.push(w + ' qualifying buttons ' + (ff.buttons ? ff.buttons.visible : 0) + ' < 4');
                    if ((ff.cards || 0) < 3) factErrors.push(w + ' deep cards ' + (ff.cards || 0) + ' < 3 (each >=40 qualifying chars + painted distinct surface)');
                    if (!ff.form || ff.form.visible < 1) factErrors.push(w + ' no qualifying visible form (opacity>=0.85)');
                    var ct = ff.clickTest || {};
                    if ((ct.buttonEffects || 0) < 2) factErrors.push(w + ' click truth button effects ' + (ct.buttonEffects || 0) + ' < 2: ' + JSON.stringify(ct.details || []));
                    if (!ct.menuOrCtaEffect && !ct.firstViewportButtonEffect) factErrors.push(w + ' click truth: no menu/CTA or first-viewport button effect');
                    if (!ct.formEffect) factErrors.push(w + ' click truth: form submit not preventDefault with visible state change');
                });
                var factsSummary = JSON.stringify({ at390: f, at320: f320, screenshots: shots }).slice(0, 3500);
                var qgText = '';
                try {
                    qgText = String(await brainGenerate('You are Devon, QA seat. ' + label + ' Judge this exact ' + (__functionalMode ? 'functional app bundle' : 'landing bundle') + ' vs order using the RENDERED visible facts and screenshot hashes below (390x844 and 320x700 renders of this exact artifact; your brain is text-only in this chain, so cite the facts, claim no image you did not see). Artifact SHA-256: ' + sha + ' — verdict binds to this exact artifact only. You MUST cite: the exact headline text seen, each explicitly-ordered show-team character seen in the 390 first viewport (none required for a subject app), and the buttons/form seen (labels/counts). VISIBLE EVIDENCE ONLY: judge the 390/320 screenshots/facts line by line against the rubric; deterministic floor counts are necessary, never sufficient — FAIL flat slop, generic template, or dark-void/blank hero even if counts pass, and never PASS on bundle code or seat claims. Locked floors you cite: effective contrast >=4.5 (>=3 large/h1>=24px), chain opacity >=0.85, fonts >=12px, >=700 qualifying chars, >=3 painted SVGs (>=1 in 390 first viewport), pixel nonBg>=0.20 colours>=200 lumStd>=20, >=3 cards >=40 qualifying chars, click truth >=2 button effects incl menu/CTA/first-viewport plus form preventDefault with state change, no occlusion veil covering text/SVG/buttons/form (paint-order measured), both 390/320. RIFT SCREENSHOT RUBRIC — cite depth (layered planes/shadows), lighting (gradient glow, contrast), materials (glossy rounded surfaces), typography (>=3 rendered sizes, headline hierarchy), motion/reduced-motion evidence in facts, crisp 390/320 (no h-scroll/clipping/occlusion), accessible contrast/focus evidence, and subject-specific dashboard (stat/total/gauge over the ordered subject, e.g. Garage vehicle/fuel/MPG — generic task board for a non-task subject FAILS). FAIL if any visible fact misses its floor, stick-figure/flat slop/no Pixar scene, stale background, plain/generic template, invented facts, emoji, internal stamps in visible text (test-mode/fingerprint/hash/run-packet/seat-model telemetry or teammate labels the order did not ask to show), or the facts do not support PASS. First line exactly VISUAL_VERDICT: PASS or VISUAL_VERDICT: FAIL, then cited evidence/fixes under 700 chars, plain text, never echo code.\nOrder: ' + order + '\nVisible facts + screenshot hashes: ' + factsSummary + '\nBundle (complete merged artifact):\n' + String(content || ''), { seat: 'Devon', timeoutMs: 45000, totalTimeoutMs: 75000, maxTokens: 640 }));
                } catch (e) { qgText = 'VISUAL_VERDICT: FAIL\nDevon gate brain failed: ' + (e && e.message || e); }
                var recomputed = await __sha256(content || '');
                var low = qgText.toLowerCase(), citations = [];
                if (f && f.headline && f.headline.text && low.indexOf(f.headline.text.slice(0, 24).toLowerCase()) === -1) citations.push('headline text not cited');
                __requiredTeamLabels(ord).forEach(function (n) { if (low.indexOf(n.toLowerCase()) === -1) citations.push(n + ' not cited'); });
                if (!/button|form/i.test(qgText)) citations.push('buttons/form not cited');
                var reasons = [];
                if (!/^VISUAL_VERDICT: (PASS|FAIL)\s*$/m.test(String(qgText).split('\n').filter(function(l){return l.trim();})[0]||'')) reasons.push('Devon gate echoed bundle/no first-line verdict — gate malfunction, PASS forbidden');
                if (checkErrorCount > 0) reasons.push('checkErrors nonempty (' + checkErrorCount + ') — forced FAIL regardless of Devon text');
                if (verified !== true) reasons.push('artifact not verified — forced FAIL');
                if (!__exact3(map)) reasons.push('artifact not exact-3 — forced FAIL');
                if (!sha || recomputed !== sha) reasons.push('artifact hash mismatch — forced FAIL');
                if (factErrors.length) reasons.push('visible-fact/screenshot floors failed: ' + factErrors.join('; '));
                if (citations.length) reasons.push('Devon citation missing: ' + citations.join(', '));
                var devonPass = /^VISUAL_VERDICT: PASS\s*$/m.test(String(qgText).split('\n').filter(function(l){return l.trim();})[0]||'');
                var pass = devonPass && reasons.length === 0;
                var text = pass ? qgText : ('VISUAL_VERDICT: FAIL\n' + (devonPass ? 'Devon text said PASS but gate forced FAIL: ' : 'Gate FAIL: ') + (reasons.length ? reasons.join(' | ') : 'Devon judged FAIL') + '. ' + qgText.slice(0, 600));
                var __verdict = { pass: pass, text: text.slice(0, 4000), sha256: sha, facts: { at390: f, at320: f320 }, screenshots: shots, factErrors: factErrors, route: 'visible-dom-facts+screenshot-hash (Devon brain text-only in this chain; screenshots captured in-page at 390/320, hashes fed to Devon)' };
                /* Only a rendered Devon verdict is persisted here (the
                   deterministic non-exact-3 FAIL is persisted above).
                   Brain failure / probe error = no verdict rendered,
                   deliberately not cached (see cache note above), so a
                   later run re-judges instead of reusing a malfunction. */
                if (sha && /VISUAL_VERDICT:/i.test(qgText) && qgText.indexOf('Devon gate brain failed') === -1 && f && !f.error && f320 && !f320.error)
                    __devonVerdictStore(sha, finalReviewId, verified, checkErrorCount, label, __verdict);
                return __verdict;
            }
            function __floorErrors(map) {
                var errs = __validityErrors(map), idxRaw = map['index.html'] || '', cssRaw = map['styles.css'] || '', js = map['app.js'] || '', ord = String(order || '');
                var idx = idxRaw.replace(/<!--[\s\S]*?-->/g, ''), css = cssRaw.replace(/\/\*[\s\S]*?\*\//g, ''), all = idx + '\n' + css + '\n' + js;
                var __visCount = function (re) { return (idx.match(re) || []).filter(function (t) { return !/\bhidden\b|display\s*:\s*none|visibility\s*:\s*hidden|aria-hidden\s*=\s*["']true/i.test(t); }).length; };
                if (/coffee/i.test(all) && !/coffee/i.test(ord)) errs.push('invented product: coffee not in order — remove it');
                if (/\b\d{1,2}\s*(am|pm)\b/i.test(all) && !/\b\d{1,2}\s*(am|pm)\b/i.test(ord)) errs.push('invented hours: clock times not in order — replace with Hours to be confirmed');
                if (/href\s*=\s*"tel:/i.test(all) && !/\d{3}[-. ]\d{3,4}/.test(ord)) errs.push('tel: link without a real number in order — anchor CTA to a section instead');
                if (/facebook|instagram|testimonial|map-placeholder/i.test(all)) errs.push('invented social/testimonial/map placeholder — remove');
                if (/href\s*=\s*"#"/i.test(all)) errs.push('rift floor: banned dead href="#" link — point CTA to an existing section id');
                var __bareHref = all.match(/href\s*=\s*["']((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^"']*)?)["']/gi) || [];
                __bareHref.forEach(function (h) { var __d = h.replace(/^href\s*=\s*["']/i, '').replace(/["']$/, ''); if (!/\.(?:html?|css|m?js|json|png|jpe?g|gif|svg|webp|ico)$/i.test(__d.split('/')[0])) errs.push('external URL must be https://' + __d.replace(/^www\./i, '') + ' — change href="' + __d + '" to href="https://' + __d.replace(/^www\./i, '') + '" (iDIRECTOR exactly href="https://getidirector.com"); never deliver a file named ' + __d); });
                var __svgVis = __visCount(/<svg\b[^>]*>/gi);
                if (__svgVis < 3) errs.push('pixar floor: only ' + __svgVis + ' visible inline SVG illustrations < 3 (comments/hidden do not count)');
                if ((css.match(/@keyframes/gi) || []).length < 3) errs.push('pixar floor: only ' + (css.match(/@keyframes/gi) || []).length + ' @keyframes < 3');
                if ((css.match(/transition\s*:/gi) || []).length < 4) errs.push('pixar floor: only ' + (css.match(/transition\s*:/gi) || []).length + ' transitions < 4');
                if (!/@media[^{]*prefers-reduced-motion\s*:\s*reduce/i.test(css)) errs.push('pixar floor: no @media (prefers-reduced-motion: reduce) fallback');
                if ((js.match(/addEventListener/g) || []).length < 3) errs.push('pixar floor: app.js only ' + (js.match(/addEventListener/g) || []).length + ' addEventListener < 3');
                if (!/IntersectionObserver/.test(js)) errs.push('pixar floor: app.js missing IntersectionObserver scroll-reveal interaction');
                if (!/<form/i.test(idx)) errs.push('pixar floor: no working order form in page');
                if (!/perspective|rotateX|rotateY|translateZ/i.test(css)) errs.push('pixar floor: no CSS 3D transforms (perspective/rotate)');
                if (!__functionalMode && !/menu/i.test(idx)) errs.push('pixar floor: no selling menu section (landing/menu subjects only)');
                if (((css + idx).match(/gradient\s*\(|<(?:linear|radial)Gradient/gi) || []).length < 3) errs.push('rift floor: gradients < 3 — layered depth/lighting mandatory');
                if ((css.match(/box-shadow\s*:/gi) || []).length < 3) errs.push('rift floor: box-shadows < 3');
                /* Rift visual-floor signals (deterministic): typography
                   hierarchy, material rounding, motion actually wired
                   (keyframes defined but never used = dead motion). */
                var __fontSizes = {}; (css.match(/font-size\s*:\s*[^;}]+/gi) || []).forEach(function (v) { __fontSizes[v.toLowerCase().replace(/\s+/g, '')] = 1; });
                if (Object.keys(__fontSizes).length < 3) errs.push('rift floor: typography hierarchy — only ' + Object.keys(__fontSizes).length + ' distinct font-size values < 3 (display/headline/body/label scale required, flat single-size type is template slop)');
                if (!/clamp\s*\(/i.test(css)) errs.push('rift floor: no clamp() fluid type — headline must scale 320 to desktop');
                if (!/font-family\s*:/i.test(css)) errs.push('rift floor: no font-family system — typography is unstyled default');
                if ((css.match(/border-radius\s*:/gi) || []).length < 3) errs.push('rift floor: materials — border-radius < 3 (sharp default boxes are flat template slop; cards/buttons/inputs need shaped material)');
                if ((css.match(/animation\s*:/gi) || []).length < 2) errs.push('rift floor: motion wired — animation declarations < 2 (keyframes defined but unused are dead motion)');
                if (!/:focus(-visible)?\b[^{]*\{[^}]*outline/i.test(css)) errs.push('rift floor: no visible :focus/:focus-visible outline rule — keyboard focus must be seen (accessible contrast/focus)');
                var __rmAt = css.search(/@media[^{]*prefers-reduced-motion\s*:\s*reduce/i);
                if (__rmAt !== -1 && !/(animation|transition)(-duration)?\s*:\s*(none|0|\.01ms|0\.01ms)/i.test(css.slice(__rmAt, __rmAt + 400))) errs.push('rift floor: prefers-reduced-motion block does not still animation/transition');
                var __hexSet = {}; (css.match(/#[0-9a-f]{3,8}\b/gi) || []).forEach(function (h) { __hexSet[h.toLowerCase()] = 1; });
                if (Object.keys(__hexSet).length < 18) errs.push('rift floor: only ' + Object.keys(__hexSet).length + ' distinct CSS hex colours < 18 — flat/dark-void palette, layered colour depth mandatory');
                var __shapes = (idx.match(/<(circle|rect|ellipse|path)\b/gi) || []).length;
                if (__shapes < 20) errs.push('rift floor: only ' + __shapes + ' direct painted SVG shapes < 20 — subject scene must be painted filled shapes, not a token icon');
                var __fillSet = {}; (idx.match(/fill\s*=\s*"#[0-9a-f]{3,8}"/gi) || []).forEach(function (f) { __fillSet[f.toLowerCase()] = 1; });
                if (Object.keys(__fillSet).length < 5) errs.push('rift floor: only ' + Object.keys(__fillSet).length + ' distinct SVG fill colours < 5 — monochrome/flat scene fails');
                var __btnVis = __visCount(/<button\b[^>]*>/gi);
                if (__btnVis < 4) errs.push('rift floor: only ' + __btnVis + ' visible buttons < 4 (comments/hidden do not count)');
                var __cardVis = __visCount(/<[a-z][^>]*class="[^"]*\bcard\b[^"]*"[^>]*>/gi);
                if (__cardVis < 3) errs.push('premium floor: only ' + __cardVis + ' visible cards < 3 (class="card" elements in index.html, comments/hidden do not count)');
                if (/\balert\s*\(/.test(js + idx)) errs.push('rift floor: banned alert(');
                if (/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(idx + css)) errs.push('rift floor: emoji icon found — hand-built SVG/CSS instead');
                var __brandF = __requiredBranding(ord, __functionalMode); if (__brandF.slogan && all.indexOf('DIRECT THE TEAM. BUILD THE THING.') === -1) errs.push('order contract: slogan DIRECT THE TEAM. BUILD THE THING. missing from bundle');
                if (__brandF.price && all.indexOf('$14.99') === -1) errs.push('order contract: $14.99 pricing missing from bundle');
                if (__brandF.domain && !/href\s*=\s*["']https:\/\/getidirector\.com\/?["']/i.test(idx)) errs.push('order contract: external URL must be https://getidirector.com — index.html must contain href="https://getidirector.com" (bare href="getidirector.com" is invalid)');
                if (__brandF.price && !/\$14\.99\s+one\s+time/i.test(all)) errs.push('order contract: exact "$14.99 one time" missing from bundle');
                if (__brandF.credit && all.indexOf('Billy Fouts') === -1) errs.push('order contract: Billy Fouts credit missing from bundle');
                if (!/<h1\b[^>]*>[^<]{3,}/i.test(idx)) errs.push('hero floor: no visible <h1> headline text in index.html — headline must be in the first viewport');
                __missingTeamLabels(idx, ord).forEach(function (n) { errs.push('order contract: teammate ' + n + ' label missing from index.html visible markup (name text beside/under the character, not only in app.js) — required only because the Director order explicitly asked to show team/teammate branding'); });
                __internalStampHits(all, ord).forEach(function (h) { errs.push('internal stamp: ' + h + ' in generated bundle — buyer-clean law: fingerprints/hashes/run packets/seat-model telemetry/test-mode labels never ship in a generated app'); });
                __unorderedTeamLabels(idx, ord).forEach(function (n) { errs.push('subject hijack: teammate ' + n + ' label in index.html but the Director order never asked to show team/teammate branding — a subject app must not carry unordered iDIRECTOR teammate labels'); });
                if (__functionalMode) {
                    /* Subject law (Dec 19): a functional app for the ordered
                       subject — template/iDIRECTOR task-board content the
                       order never asked for is a hijack and FAILS, and the
                       ordered subject terms must actually be present. */
                    var __banned = ['Open Task Board', 'Add a Task', 'DIRECT THE TEAM', 'Get iDIRECTOR', 'assignee'];
                    /* Whitespace-normalized (Quinn 1.3): collapse every
                       whitespace run (spaces/tabs/newlines/nbsp) to one
                       space on bundle, order and banned term alike, so
                       "Open  Task Board" cannot slip the subject law. */
                    var __normWs = function (s) { return String(s).toLowerCase().replace(/\s+/g, ' '); };
                    var __allLow = __normWs(all), __ordLow = __normWs(ord);
                    __banned.forEach(function (b) {
                        if (__allLow.indexOf(__normWs(b)) !== -1 && __ordLow.indexOf(__normWs(b)) === -1) errs.push('subject hijack: template string "' + b + '" in bundle but not in Director order — build the ordered app, not the seed task board');
                    });
                    if (/\$14\.99/.test(all) && !/\$14\.99/.test(ord)) errs.push('subject hijack: $14.99 iDIRECTOR pricing in bundle but not in Director order');
                    if (/getidirector\.com/i.test(all) && !/getidirector\.com/i.test(ord)) errs.push('subject hijack: getidirector.com in bundle but not in Director order');
                    if (!__brandF.slogan && /DIRECT THE TEAM/i.test(all) && /DIRECT THE TEAM/i.test(ord)) errs.push('subject hijack: slogan in functional bundle but Director order never asked to show iDIRECTOR branding');
                    if (!__brandF.price && /\$14\.99/.test(all) && /\$14\.99/.test(ord)) errs.push('subject hijack: $14.99 in functional bundle but Director order never asked to show iDIRECTOR pricing');
                    if (!__brandF.domain && /getidirector\.com/i.test(all) && /getidirector\.com/i.test(ord)) errs.push('subject hijack: getidirector.com in functional bundle but Director order never asked to show iDIRECTOR branding');
                    if (!/(stat|total|gauge|chart|meter|progress|dashboard|summary)/i.test(all)) errs.push('subject dashboard missing: no stat/total/gauge/chart/summary surface — a functional app is a subject dashboard over its real records, not a bare form/list template');
                    __domainCheckErrors(map, ord).forEach(function (e) { if (errs.indexOf(e) === -1) errs.push(e); });
                }
                return errs;
            }
            function __allCheckErrors(map) {
                var errs = [];
                if (window.validateBundleDelivery && Object.keys(map).length) { try { var __v = validateBundleDelivery(__buildEnvelope(map), order); if (!__v.ok) errs = errs.concat(__dropFalseRefErrors(__v.errors || [])); } catch (e) { errs.push('landing validation threw: ' + (e && e.message || e)); } }
                errs = errs.concat(__floorErrors(map));
                return errs.filter(function (e, i) { return errs.indexOf(e) === i; });
            }
            /* Run31 merge law: accept ONLY when the (validityErrors,
               checkErrors) tuple strictly decreases lexicographically
               vs the prior best. Richness score is informational only
               and NEVER accepts alone (run30 accepted index.html on a
               score tie-break with identical 1/5 errors — that is now
               kept-prior). Equal tuple keeps prior exactly. */
            function __rankFiles(map) { var __errs = __allCheckErrors(map); return { validity: __validityErrors(map).length, checkErrors: __errs.length, score: __scoreFiles(map), errors: __errs }; }
            function __rankBetter(cand, inc) { if (cand.validity !== inc.validity) return cand.validity < inc.validity; return cand.checkErrors < inc.checkErrors; }
            function __rankLine(r) { return 'validityErrors=' + r.validity + ' checkErrors=' + r.checkErrors + ' score=' + r.score + ' (score informational only)'; }
            var __blockedSignatures = [], __circuitBreak = null;
            for (var round = 1; round <= 3; round++) {
                var __patchBlock = '';
                if (round > 1) {
                    __patchBlock = '\n\nPATCH ROUND ' + round + ' — REGENERATE the complete linked exact-3 bundle (app.js, index.html, styles.css), editing the retained prior best below; do NOT return fragments or changed-files-only. The Operator keeps the prior bundle unless your regeneration strictly reduces the (validityErrors, checkErrors) tuple — a higher richness score alone NEVER accepts, equal errors are discarded. So fix the named errors themselves: never shrink, truncate, break JS, drop the styles.css link or app.js script, or invent prices/tiers. FAILING CHECKS ONLY (fix exactly these, change nothing else):\n- '
                        + (__lastFailing.length ? __lastFailing.join('\n- ') : critiqueText.slice(0, 1800))
                        + '\nREGENERATION LAW: full envelope, exact 3 files, each complete and above floor (index.html>=3000 ending </html> with <link rel="stylesheet" href="styles.css"> in head and <script src="app.js" defer></script> before </body>; styles.css>=6000, balanced braces, ending }; app.js>=1200 and parses). Visible SVG>=3, visible cards>=3, visible buttons>=4, css>=6000 non-comment, @keyframes>=3, box-shadow>=3, @media (prefers-reduced-motion: reduce) present, h1 visible in the 390 first viewport, plus five labeled desk characters (direct painted shapes per character, NO symbol/use, labels under each) ONLY when the order explicitly asks to show team/teammate characters or branding — a seat name mentioned as process (Devon QA PASS, Maya spec, Finn builds) is NOT a label order; a functional subject app shows its ordered subject, never seat characters/slogan/price/domain/credit the order did not explicitly ask to show (subject law, checker denies them) — hero not 100vh/blank, header CTA no collision at 320, and ONLY when the order explicitly asks to show each one (functional) or lists it as page content (landing): exact slogan DIRECT THE TEAM. BUILD THE THING. / $14.99 one time / href="https://getidirector.com" (never bare href="getidirector.com") / Billy Fouts credit, no invented $ amounts or tiers. Total merged bundle <=21000 chars.'
                        + (Object.keys(__bestFiles).length ? '\nCOMPLETE PRIOR BEST BUNDLE (regenerate this artifact improved; do not start over):\n' + __buildEnvelope(__bestFiles) : '\nNo prior bundle was retained; return the full envelope.');
                }
                var buildTask = window.iDirector.createDispatch(
                    (round > 1 ? (__functionalMode ? 'Functional patch round ' : 'Landing patch round ') + round + ': ' : (__functionalMode ? 'Functional app bundle: ' : 'Landing page bundle: ')) + String(order).slice(0, 55),
                    (__functionalMode ? 'Build ONE fully functional app bundle for the exact subject in the order (schema-driven skeleton; no iDIRECTOR task-board content unless ordered). Director order (verbatim): ' : 'Build ONE premium landing bundle from seat notes. Director order (verbatim): ') + order
                    + (round > 1 ? '' : '\nAssistant:\n' + String(augmented).slice(0, 700) + '\nSeat notes:\n' + seatOutputs.slice(0, 2600))
                    + '\nSIZE LAW (truncation kills bundles): TOTAL bundle <=21000 chars HARD CAP, count as you write. Budgets TARGET MIDDLE (floors index>=3000, css>=6000 NON-COMMENT chars — comments/hidden markup count for nothing, undershoot = denied): app.js 1800-2600, index.html 6000-7800, styles.css 6400-7200 non-comment one-line compact rules. COUNT BEFORE OUTPUT: css non-comment >=6300 target, visible inline SVG >=3, visible class=card >=3, visible <button> >=4 — if any count is under, add real visible content, never comments or hidden elements. localStorage ONLY when the Director order requires saved state/tracker/list/notes (browser-local first, try/catch + in-memory fallback + empty state + clear/reset); landing-only orders use no localStorage and fake no order/server. INDEX SIZE TRICK: repeated items (menu items for a selling/menu order, subject records/rows for a functional app) and cards are rendered by app.js from a data array into empty containers in index.html — do NOT hand-write repeated card/list markup in HTML. Static index keeps the head stylesheet link, header, hero h1 + 2 CTA buttons + hero SVG, 2 more visible SVGs, 3 card containers with class card AND visible fallback text inside each (app.js may enrich, never blank), list container for the ordered subject, form, footer (credit ONLY if the order names it), the app.js script tag, closing </body></html> (missing link/script/</html> = invalid, discarded). Compact CSS (group selectors, short values), Direct painted SVG shapes only: NO symbol/use/defs characters; five hand-written labeled desk characters ONLY if the order explicitly asks to show the five teammates/team characters, otherwise subject illustration(s) for the ordered app; >=50 direct shapes, >=12 distinct fills, >=4 inline SVGs. No comments, no blank-line padding.'
                    + '\nARTIFACT LAW: ONLY <<<BUNDLE {...}>>> envelope, first line BUNDLE, header {"project":"' + __projectSlug() + '","language":"html","entry":"index.html","required_files":["app.js","index.html","styles.css"]} (project is the ordered subject slug, e.g. garage-ledger for a Garage Ledger order, never the fixed template name landing-page for a functional app), then files IN THIS ORDER: <<<FILE app.js>>> first, <<<FILE index.html>>> second, <<<FILE styles.css>>> last, then <<<END BUNDLE>>>. app.js complete before anything else so truncation cannot lose it. LINKED EXACT3: index.html MUST contain <link rel="stylesheet" href="styles.css"> in <head> and <script src="app.js" defer></script> immediately before </body> — an unlinked bundle is invalid and the Operator discards it. No prose/fences/CDN/external images/fonts/manifest. Header has NO libraries field. NO three.js/WebGL/canvas-engine, NO Google Fonts (system font stack only), The ONLY external URL allowed is the exact selling link from the order as a full https anchor: href="https://getidirector.com" when the order names getidirector.com. Bare href="getidirector.com" (domain with no scheme) is INVALID and denied — external URL must be https://getidirector.com. No other https:// or http:// anywhere, no CDN/fonts/images; all other CTA hrefs only to existing #section ids.'
                    + '\nHERO GEOMETRY LAW (measured at 390x844 and 320 wide, dark-void/blank hero FAILS): header static (never fixed/sticky, no nav veil), height 56px, padding 0 16px, brand left font<=17px, header CTA right padding 10px 14px font 14px min-height 44px, hamburger 44x44px, gap 8px — at 320px brand+CTA+hamburger must fit with NO overlap (shorten brand text before shrinking tap targets). Hero is NOT 100vh and NOT blank: padding 20px 16px 24px, min-height auto, max-height none; h1 headline FIRST, font clamp(30px,9vw,44px), line-height 1.05, margin 0 0 10px, fully inside the first viewport at 390 and 320; subcopy <=2 lines; CTA row flex wrap gap 10px, each button min-height 48px padding 12px 18px; then the scene for the ordered subject (character scene only if the order explicitly asks to show characters). At 390 the first viewport (844px tall) must show ALL of: header, h1, both CTA buttons, and, only when the order explicitly asks to show team/teammate characters, the five labeled desk characters (otherwise the ordered subject scene). Hero scene SVG: viewBox="0 0 390 228" width 100% height auto display block; five characters (ONLY when the order explicitly asks to show the five teammates/team characters; a functional subject app paints its ordered subject instead, no seat names) as direct painted shape groups inside the viewBox (nothing clipped), each with shadow/head/eyes/highlights/cheeks/torso/arms/desk/monitor and a light-filled name <text> label. At 320 the SVG scales to ~288px wide / ~168px tall — labels must stay readable, so no smaller viewBox text. Character anatomy per direct group (named-character orders only): head circle cy=26 r=20, eyes, cheeks, torso, arms to desk rect y=78 height 10, monitor rect above desk, ellipse shadow cy=100. Two more visible inline SVGs below the hero (card/menu illustration), each with viewBox and width/height. No element wider than the viewport, no horizontal scroll at 390 or 320, one column <=640px.'
                    + '\nPAGE: hero (2 CTA buttons first viewport, layered gradient scene, not flat); for a selling/landing order, a selling menu/offerings section for what the ORDER sells (named items, descriptions, and the ONLY price(s) verbatim from the order — no showcase/example/invented prices, no pricing tiers or plans, no recurring period unless the order says it); for a functional app order, the working subject app itself (ordered records/fields, filter, totals, edit/delete, persistence) with NO selling menu, slogan, price, domain or credit unless the order names them; >=3 illustrated cards, working form section, footer. Semantic landmarks, aria labels, visible focus, every href to an existing section id, nav menu CLOSED by default with hamburger toggle.'
                    + '\nRIFT/PIXAR FLOOR (counted in code, plain/stick-figure FAILS): inline SVG >=3 including hero scene with filled rounded Pixar character(s) for the order subject — big head, big eyes with highlights, rosy cheeks, shaded clothing/body, soft ellipse shadow; if order explicitly asks to show Maya, Aria, Leo, Finn and Devon / the team characters, show ALL FIVE as distinct filled rounded Pixar characters, each labeled with visible name text beside or under the character, each seated at its own desk with a glowing monitor/screen and keyboard/tool shapes — five direct painted character groups with different fills (big head, big eyes with highlights, rosy cheeks, shaded torso/clothing, arms reaching the desk, desk and monitor rects, soft ellipse shadow under each character). NO stick figures, NO stroke-only or line-element limbs, NO emoji/checkmark/star characters, NO alert(), NO dead href="#". Include literal perspective:900px and a hover transform:rotateY(6deg) rotateX(4deg) rule. Gradients >=3, box-shadow >=3, buttons >=4, @keyframes>=3 (float, sparkle/steam, marquee; NEVER reveal/fade/opacity — required content opacity 1 initially), transition: >=4, box-shadow>=3, inline SVG>=3, CSS 3D (perspective+rotateX/rotateY tilt), and an @media (prefers-reduced-motion: reduce) block that stills animation and transition. Dark layered hero with ONLY dark gradient stops (#312e81 #155e75 #831843 #7c2d12 #1e3a8a #14532d; bright stops #22c55e/#fbbf24/#ec4899/#06b6d4 behind light text FAIL contrast). PALETTE LAW (deterministic shape-check rejects styles.css naming each offender, run7 10 contrast FAILs): EVERY background/background-color/background-image hex \u2014 sections, cards, CTAs, hover, every gradient stop \u2014 ONLY #0f172a #111827 #1e293b #312e81 #1e3a8a #14532d #064e3b #831843 #7c2d12 #155e75 #4c1d95 #3b0764 #9d174d #065f46; #be185d/#2563eb/#7c3aed only as solid CTA background under #f8fafc bold >=14px, never gradient/section stop, never under #e2e8f0/#cbd5e1; #ec4899 use #9d174d, #06b6d4 use #155e75, #0f766e use #065f46; bright hues only as border/outline/box-shadow/focus/SVG paint. FILTER CLICK-TRUTH LAW (run7 dead All): filter buttons carry aria-pressed (All starts active+true, others false), p#filterStatus aria-live=polite starts Showing N of N \u2014 All, and app.js on EVERY filter call sets aria-pressed/active to match and filterStatus textContent Showing X of Y \u2014 Label, so All is proven by sequence (other filter changes DOM+pressed+status, All back changes all three again), *{box-sizing:border-box} first CSS rule, radial glows, glossy cards, strong type hierarchy, cohesive palette from Aria note. CONTAINMENT/LINK/FORM LAW (run2 checker 4 errors): html,body overflow-x:clip; grids minmax(min(220px,100%),1fr); .menu-item/.card max-width:100% min-width:0, NO animation on menu-item/card, NO scale() above 1.02 (sparkle scale on menu items overflowed 320/390); explicit a{color:#fde68a} + a:visited same (unstyled link = ghost contrast 1.03); gradients >=3 separate declarations; form novalidate with named fields, app.js owns pending (disable submit + Working text) / error (visible text + aria-invalid) / success (distinct visible text) — native required-blocking with no visible change fails; IntersectionObserver required, transform-only. FUNCTIONAL-APP LAW (subject law) when the order is a working app/tracker: build the ORDERED subject app — its own named records/fields from the order (e.g. Garage Ledger: vehicle/date/type/odometer/gallons/cost), filter by an ordered category/type field, totals/derived values only where the order implies them, add/edit/delete delegated controls, localStorage save+restore after refresh, visible empty/loading/error states — browser-local first, never claim server/account/payment that does not exist. NEVER a task board, seat-name filters (maya/aria/leo/finn/devon), assignee/status task form, slogan, $14.99, getidirector.com or Billy Fouts credit unless the Director order explicitly asks the app to show them (process/negated mention is not content); the checker denies unordered template/iDIRECTOR strings. A task board is built only when the order actually asks for tasks. RIFT DASHBOARD RUBRIC (Finn build law, Devon judges it from screenshots): DEPTH layered planes (scene/cards/stat surfaces with soft shadows, CSS-3D tilt), LIGHTING gradient glow + lit focal subject with contrast >=4.5, MATERIALS glossy rounded shaped cards/inputs/buttons (border-radius>=3), TYPOGRAPHY >=3 distinct font sizes + clamp() fluid headline + font-family system + tabular numerals for totals, MOTION animation declarations>=2 actually using the @keyframes + transform transitions + reduced-motion stills them, SUBJECT-SPECIFIC dashboard over real records (stat/total/gauge/chart/summary surface; Garage Ledger = vehicle/fuel/maintenance gauges, MPG/cost totals, ledger rows — never generic task board). Flat single-colour template, stick figures, dead keyframes, single-size type = slop, checker/Devon FAIL.'
                    + '\nAPP.JS simple vanilla, NO backtick template literals (syntax-error source), string concatenation only (>=3 addEventListener + IntersectionObserver): nav toggle, filter tabs that filter the ordered subject list (menu items only for a selling/menu order), add-to-order cart count/total ONLY when the order sells items, otherwise the functional app logic the order requires (add/edit/delete records, totals, localStorage persistence), form validation + on-page success summary (no fake backend/payment claim), scroll reveal, card tilt. Every button does something visible.'
                    + '\nRUN32 VISIBLE-TRUTH MINIMUMS (measured rendered, forced FAIL): solid/dark-enough background behind required text — the headline and ordered-subject text, and EACH of slogan / Maya/Aria/Leo/Finn/Devon names / $14.99 one time / getidirector.com / Billy Fouts credit ONLY when the Director order explicitly asks the page/app to show that item (a seat/item mentioned as process, negated, or in checker context is not content; never add an unshown one — subject law denies it), needs at least one instance over a SOLID background (not only a light gradient stop) with effective contrast >=4.5 (>=3 only for large text >=24px, h1 >=24px); white/light text on white/light or gradient-worst-case fails. Opacity 1 everywhere required (chain opacity >=0.85; no ghost/faded text, SVG, cards, buttons or form). Fonts >=12px everywhere (name labels 15px in hero SVG when show-team characters are explicitly ordered, never shrink). >=700 qualifying visible chars total. Painted FILLED SVG shapes distinct from background (filled circles/rects/ellipses in character colours, not stroke-only, not white-on-white; >=3 SVGs >=40x40, >=2 painted shapes each, painted area >=4%, >=1 in 390 first viewport). Cards >=3, each >=40 real qualifying chars with a distinct painted background/border/shadow vs page bg. Buttons >=4 qualifying labels with REAL JS effects when clicked: hamburger/menu toggle mutates DOM (opens/closes nav), CTA scrolls to a section or changes state, filter/tab buttons change visible content — dead buttons fail; at least 2 button effects incl menu/CTA/first-viewport at BOTH 390 and 320. Form submit handler MUST preventDefault AND show a visible success state change (success message text appears/changes). Colourful first viewport: layered coloured scene/cards/glows filling >=20% non-background pixels, >=200 colours — dark void, blank white, or mostly-empty hero fails pixel truth.'
                    + '\nHONESTY: invent NOTHING beyond order — no name/address/phone/hours/social/testimonials/metrics not in order; unknowns labeled to be confirmed; no tel: without number in order; subject/products only from order; the team builds fully functional apps from a natural-language Director order, no example-page subject. Slogan/price/domain/credit: ONLY when the order explicitly asks to show them, or lists them as page content in an iDIRECTOR selling/landing order (a process/context mention in a functional subject order forces nothing), the artifact MUST show each named one exactly — slogan DIRECT THE TEAM. BUILD THE THING. as visible hero/headline text, $14.99 one time, a visible anchor href="https://getidirector.com" with link text getidirector.com, Billy Fouts credit in the footer; reproduce each exactly only when it is in the order, and never add a slogan, price, domain, credit or seat name the order did not explicitly ask to show (process mentions are not content orders); no other $ amount anywhere including app.js data or cart totals, and no Starter/Basic/Pro/Premium/Enterprise plan or tier. Mobile 390/320: one column <=640px, no horizontal scroll, tap >=48px. Self-check before output: exact 3 files linked (styles.css link and app.js script tags present), app.js parses, SVG>=3, @keyframes>=3, box-shadow>=3, @media (prefers-reduced-motion: reduce) present, five labeled desk characters inside the hero viewBox visible in the 390 first viewport if the order explicitly asks to show the five teammates, h1 in first viewport, css>=6000 non-comment, visible SVG>=3, visible cards>=3, visible buttons>=4, slogan/$14.99 one time/href="https://getidirector.com"/Billy Fouts exact when the order names them, no bare-domain href, no invented $ amounts or tiers, counts met, total <=21000, index.html ends </html>, styles.css balanced and ends }, <<<END BUNDLE>>> last line.' + (round > 1 ? __patchBlock : ' Output envelope only.'),
                    'Finn', 'Build project bundle');
                buildTask.assignee = 'Finn';
                buildTask.planRole = 'build'; buildTask.landingChain = true; buildTask.functionalApp = __functionalMode; buildTask.originalOrder = String(order || '');
                buildTask.requireBundle = true; buildTask.deliveryKind = 'bundle'; buildTask.approvalChair = true;
                buildTask.handoffFrom = 'Operator'; buildTask.handoffTo = 'Devon';
                var __finnT0 = Date.now();
                await window.iDirector.runDispatch(buildTask.id);
                buildReview = reviewFor(buildTask);
                if (buildReview) {
                    /* Validity-first strict-improvement merge: a returned
                       file replaces the prior only when the trial bundle
                       ranks strictly better (validity errors, then
                       checkErrors count, then score); equal/worse keeps
                       the prior file. The whole merged bundle likewise
                       replaces the retained best only on strict
                       improvement — equal/worse reverts to the best.
                       Sole exception: with no prior file/bundle retained
                       there is nothing to protect, so the first return
                       seeds retention (still graded, still denied if it
                       has checkErrors). */
                    var __returned = __extractFiles(buildReview.content || '');
                    var __merged = {}; __REQ.forEach(function (p) { if (__bestFiles[p] != null) __merged[p] = __bestFiles[p]; });
                    var __kept = [], __accepted = [];
                    Object.keys(__returned).forEach(function (p) {
                        var prior = __merged[p], next = __returned[p];
                        if (prior != null && prior === next) { __kept.push(p + ' (identical to prior, prior kept)'); return; }
                        if (prior == null) { __merged[p] = next; __accepted.push(p + ' (new file, no prior to protect)'); return; }
                        var __trial = Object.assign({}, __merged); __trial[p] = next;
                        var __candRank = __rankFiles(__trial), __incRank = __rankFiles(__merged);
                        if (!__rankBetter(__candRank, __incRank)) { __kept.push(p + ' (kept prior: candidate tuple (validityErrors=' + __candRank.validity + ', checkErrors=' + __candRank.checkErrors + ') does not strictly decrease vs prior (validityErrors=' + __incRank.validity + ', checkErrors=' + __incRank.checkErrors + '); score ' + __candRank.score + ' vs ' + __incRank.score + ' never accepts alone)'); return; }
                        __merged[p] = next; __accepted.push(p + ' (accepted: tuple (validityErrors=' + __candRank.validity + ', checkErrors=' + __candRank.checkErrors + ') strictly decreases vs prior (validityErrors=' + __incRank.validity + ', checkErrors=' + __incRank.checkErrors + '))');
                    });
                    __REQ.forEach(function (p) { if (__returned[p] == null && __merged[p] != null) __kept.push(p + ' (not returned, prior kept)'); });
                    var __mergedRank = __rankFiles(__merged), __bestRank = __rankFiles(__bestFiles), __reverted = false, __priorBestRank = __bestRank, __hadPriorBest = Object.keys(__bestFiles).length > 0;
                    if (!__hadPriorBest && Object.keys(__merged).length) { __bestFiles = Object.assign({}, __merged); __bestScore = __mergedRank.score; __bestRank = __mergedRank; }
                    else if (__rankBetter(__mergedRank, __bestRank)) { __bestFiles = Object.assign({}, __merged); __bestScore = __mergedRank.score; __bestRank = __mergedRank; }
                    else { __merged = Object.assign({}, __bestFiles); __reverted = true; __mergedRank = __bestRank; }
                    buildReview.operatorMerge = { round: round, returned: Object.keys(__returned), accepted: __accepted, keptPrior: __kept, revertedToBest: __reverted, strictImprovement: __hadPriorBest && !__reverted && __rankBetter(__mergedRank, __priorBestRank), score: __mergedRank.score, bestScore: __bestScore, validityErrors: __mergedRank.validity, checkErrorCount: __mergedRank.checkErrors, bestValidityErrors: __bestRank.validity, bestCheckErrorCount: __bestRank.checkErrors, exact3: __exact3(__merged), fileChars: __REQ.map(function (p) { return { path: p, chars: (__merged[p] || '').length }; }) };
                    window.__lastLandingChain.operatorMerge = buildReview.operatorMerge;
                    if (Object.keys(__merged).length) {
                        var __mergedContent = __buildEnvelope(__merged);
                        buildReview.content = __mergedContent;
                        var __errs = __mergedRank.errors.slice();
                        var __pass = __errs.length === 0 && __exact3(__merged);
                        buildReview.verified = __pass; buildReview.checkErrors = __errs;
                        var __asmMerged = null;
                        try { __asmMerged = await assembleDelivery(__mergedContent); } catch (__asmErr) { __asmMerged = null; }
                        buildReview.bundle = (__asmMerged && __asmMerged.ok) ? __asmMerged.record : (window.bundleRecordFor ? bundleRecordFor(__mergedContent) : buildReview.bundle);
                        buildReview.shapeError = __exact3(__merged) ? null : 'merged bundle incomplete: missing ' + __REQ.filter(function (p) { return !__merged[p]; }).join(', ');
                        buildReview.status = __pass ? 'pending' : 'rejected'; buildReview.approvalChair = __pass;
                        buildReview.decidedAt = new Date().toISOString();
                        buildReview.operatorRuling = { verdict: __pass ? 'approved-pending-director' : 'denied', kind: 'operator-merge', checks: [], regressions: [], feedback: __pass ? 'Operator merge: exact-3 bundle, checkErrors 0 — routed to Approval Chair; Devon visual gate decides.' : 'Operator merge denied: ' + __errs.join('; '), at: buildReview.decidedAt };
                        __lastFailing = __errs.concat(__kept);
                    } else {
                        buildReview.verified = false; buildReview.approvalChair = false; buildReview.status = 'rejected';
                        buildReview.checkErrors = __allCheckErrors(__merged);
                        __lastFailing = buildReview.checkErrors.concat(__kept);
                    }
                    opLog('Operator merge round ' + round + ': error-tuple strict-decrease merge (score never accepts alone) returned [' + Object.keys(__returned).join(', ') + '] accepted [' + __accepted.join(', ') + '] kept [' + __kept.join('; ') + ']' + (__reverted ? ' REVERTED to retained best (equal/worse keeps prior)' : '') + ' ' + __rankLine(__mergedRank) + ' exact3=' + __exact3(__merged) + ' verified=' + buildReview.verified + '.');
                }
                window.__lastLandingChain.finnTerminal = { round: round, taskId: buildTask.id, status: buildTask.status,
                    error: buildTask.error || null, elapsedMs: Date.now() - __finnT0,
                    heartbeatAt: buildTask.heartbeatAt || null, progressLabel: buildTask.progressLabel || null,
                    reviewStatus: buildReview ? buildReview.status : null,
                    checkErrors: buildReview ? (buildReview.checkErrors || []) : [] };
                opLog('Finn bundle terminal round ' + round + ': task ' + buildTask.status + ', review ' +
                    (buildReview ? buildReview.status : 'none') + ', ' + Math.round((Date.now() - __finnT0) / 1000) + 's' +
                    (buildTask.error ? ' — ' + buildTask.error : '') + '. Devon gate next.');
                window.__lastLandingChain.finnTerminal.legReceipts = (buildTask.legReceipts || (buildReview && buildReview.legReceipts) || []).slice();
                window.__lastLandingChain.finnTerminal.chunkBuild = buildTask.chunkBuild || (buildReview && buildReview.chunkBuild) || null;
                /* Circuit breaker (Dec 19): identical blocked rounds
                   (same normalized brain error + checkErrors + bundle
                   presence) break the loop — no third identical burn,
                   no Devon critique of a nonexistent bundle. */
                var __hasBundle = !!(buildReview && __exact3(__extractFiles(buildReview.content || '')));
                if (__hasBundle && round >= 2 && buildReview.operatorMerge && buildReview.operatorMerge.revertedToBest
                        && buildReview.status !== 'approved' && !(buildReview.status === 'pending' && buildReview.approvalChair)) {
                    /* Identical rejected round: candidate tuple did not
                       strictly improve on retained best (run1: 6/12 both
                       rounds, round3 burned ~5min). Circuit-break now;
                       final Devon gate still judges the retained bundle
                       once, no critique loop on identical evidence. */
                    __circuitBreak = { round: round,
                        signature: 'validity=' + buildReview.operatorMerge.validityErrors + ' checkErrors=' + buildReview.operatorMerge.checkErrorCount,
                        reason: 'identical rejected round (reverted to retained best, no strict improvement) — circuit breaker opened' };
                    window.__lastLandingChain.circuitBreak = __circuitBreak;
                    opLog('Circuit breaker: identical rejected Finn round ' + round + ' (' + __circuitBreak.signature + ') — loop stopped.');
                    break;
                }
                if (buildTask.status === 'blocked' || !__hasBundle) {
                    var __sig = String(buildTask.error || '').replace(/\d+s/g, 'Ns').replace(/\s+/g, ' ').trim()
                        + '|' + ((buildReview && buildReview.checkErrors) || []).join(';')
                        + '|bundle=' + __hasBundle;
                    if (__blockedSignatures.indexOf(__sig) !== -1) {
                        __circuitBreak = { round: round, signature: __sig.slice(0, 500),
                            reason: 'identical blocked round repeated — circuit breaker opened, loop stopped, Devon not consulted on nonexistent bundle' };
                        window.__lastLandingChain.circuitBreak = __circuitBreak;
                        opLog('Circuit breaker: identical blocked Finn round ' + round + ' — loop stopped. ' + __sig.slice(0, 300));
                        break;
                    }
                    __blockedSignatures.push(__sig);
                    window.__lastLandingChain.blockedSignatures = __blockedSignatures.slice();
                }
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
                    if (/href\s*=\s*"#"/i.test(__bc)) __honesty.push('rift floor: banned dead href="#" link — point CTA to an existing section id');
                    var __pb = window.parseBundle ? parseBundle(__bc) : null;
                    if (__pb) { var __idx = ((__pb.files.find(function(f){return f.path==='index.html';})||{}).content||'').replace(/<!--[\s\S]*?-->/g, ''); var __css = ((__pb.files.find(function(f){return f.path==='styles.css';})||{}).content||'').replace(/\/\*[\s\S]*?\*\//g, '');
                        var __visH = function (re) { return (__idx.match(re) || []).filter(function (t) { return !/\bhidden\b|display\s*:\s*none|visibility\s*:\s*hidden|aria-hidden\s*=\s*["']true/i.test(t); }).length; };
                        if (__idx.length < 3000) __honesty.push('premium floor: index.html ' + __idx.length + ' chars < 3000 — richer hero/cards/sections');
                        if (__css.length < 6000) __honesty.push('premium floor: styles.css ' + __css.length + ' non-comment chars < 6000 — richer premium styling, comments do not count');
                        var __cardsH = __visH(/<[a-z][^>]*class="[^"]*\bcard\b[^"]*"[^>]*>/gi);
                        if (__cardsH < 3) __honesty.push('premium floor: only ' + __cardsH + ' visible cards < 3 — visible class="card" elements required, comments/hidden do not count');
                        if (/href\s*=\s*["'](?:www\.)?getidirector\.com/i.test(__idx)) __honesty.push('external URL must be https://getidirector.com — bare href="getidirector.com" is invalid, change it to href="https://getidirector.com"');
                        var __js = (__pb.files.find(function(f){return f.path==='app.js';})||{}).content||'';
                        var __svg = __visH(/<svg\b[^>]*>/gi);
                        if (__svg < 3) __honesty.push('pixar floor: only ' + __svg + ' visible inline SVG illustrations < 3 (comments/hidden do not count) — pictures of the products are mandatory, stale background fails');
                        var __kf = (__css.match(/@keyframes/gi)||[]).length;
                        if (__kf < 3) __honesty.push('pixar floor: only ' + __kf + ' @keyframes < 3 — animations/micro-animations mandatory (steam, float, reveal, marquee)');
                        var __tr = (__css.match(/transition\s*:/gi)||[]).length;
                        if (__tr < 4) __honesty.push('pixar floor: only ' + __tr + ' transitions < 4 — hover/press/underline transitions mandatory');
                        if (!/prefers-reduced-motion/i.test(__css)) __honesty.push('pixar floor: no prefers-reduced-motion fallback');
                        var __ev = (__js.match(/addEventListener/g)||[]).length;
                        if (__ev < 3) __honesty.push('pixar floor: app.js only ' + __ev + ' addEventListener < 3 — real interaction mandatory');
                        if (!/IntersectionObserver/.test(__js)) __honesty.push('pixar floor: app.js missing IntersectionObserver scroll-reveal interaction');
                        if (!/<form/i.test(__idx)) __honesty.push('pixar floor: no working order form in page');
                        if (!/perspective|rotateX|rotateY|translateZ/i.test(__css)) __honesty.push('pixar floor: no CSS 3D transforms (perspective/rotate) — 3D visual design mandatory');
                        if (!__functionalMode && !/menu/i.test(__idx)) __honesty.push('pixar floor: no selling menu section (landing/menu subjects only)');
                        /* Rift floor (Billy Dec 18 2026): deterministic
                           counts stay achievable; Devon judged rubric
                           below still gates depth/character/lighting. */
                        var __grad = ((__css + __idx).match(/gradient\s*\(|<(?:linear|radial)Gradient/gi)||[]).length;
                        if (__grad < 3) __honesty.push('rift floor: only ' + __grad + ' gradients < 3 — layered multi-stop gradients for depth/lighting mandatory, flat background fails');
                        var __shadow = (__css.match(/box-shadow\s*:/gi)||[]).length;
                        if (__shadow < 3) __honesty.push('rift floor: only ' + __shadow + ' box-shadows < 3 — soft shadows on hero/cards/buttons mandatory for 3D depth');
                        var __btn = __visH(/<button\b[^>]*>/gi);
                        if (__btn < 4) __honesty.push('rift floor: only ' + __btn + ' visible buttons < 4 (comments/hidden do not count) — working CTA/menu/form/cart buttons mandatory, every button does something visible');
                        if (/\balert\s*\(/.test(__js + __idx)) __honesty.push('rift floor: banned alert( — use an on-page success/error state instead');
                        if (/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(__idx + __css)) __honesty.push('rift floor: emoji icon found — hand-built SVG/CSS illustration instead, no emoji icons');
                        __internalStampHits(__idx + '\n' + __css + '\n' + __js, order).forEach(function (h) { __honesty.push('internal stamp: ' + h + ' in generated bundle — buyer-clean law, internal machinery never ships'); });
                        __unorderedTeamLabels(__idx, order).forEach(function (n) { __honesty.push('subject hijack: unordered teammate ' + n + ' label in index.html — subject app buyer-clean law'); }); }
                    if (__honesty.length) {
                        buildReview.status = 'denied'; buildReview.approvalChair = false;
                        buildReview.checkErrors = (buildReview.checkErrors || []).concat(__honesty);
                        critiqueText = 'Deterministic honesty/premium floor FAIL:\n- ' + __honesty.join('\n- ');
                        __lastFailing = (buildReview.checkErrors || []).slice();
                        window.__lastLandingChain.visualGate = { round: round, verdict: 'FAIL', text: critiqueText, artifactSha256: await __sha256(buildReview.content || ''), finalReviewId: buildReview.id, visibleFacts: null, screenshots: [], factErrors: __honesty.slice(), route: 'deterministic honesty floor FAIL before Devon — forced FAIL, Devon not consulted, no PASS possible' };
                        buildReview.visualGate = { verdict: 'FAIL', artifactSha256: window.__lastLandingChain.visualGate.artifactSha256, finalReviewId: buildReview.id };
                        if (round >= 3) break;
                        continue;
                    }
                    /* Devon visual rubric BLOCKS chair (Billy Dec 18):
                       report approval != artifact pass. FAIL premium/
                       plain/honesty demotes bundle and patch loop
                       continues; only PASS reaches Approval Chair. */
                    /* Run31: Devon gate = rendered 390/320 visible facts
                       + screenshot hashes fed to text-only Devon, who
                       must cite headline/names/buttons-form; forced
                       FAIL on checkErrors/unverified/hash/fact/citation
                       failure. Devon PASS text never overrides. */
                    var __gate = await __devonGateRun(buildReview.content || '', buildReview.verified === true, (buildReview.checkErrors || []).length, 'Round ' + round + ' gate.', buildReview.id);
                    var qgText = __gate.text, __gatePass = __gate.pass;
                    window.__lastLandingChain.visualGate = { round: round, verdict: __gatePass ? 'PASS' : 'FAIL', text: qgText.slice(0, 4000), artifactSha256: __gate.sha256, finalReviewId: buildReview.id, visibleFacts: __gate.facts, screenshots: __gate.screenshots, factErrors: __gate.factErrors, route: __gate.route };
                    buildReview.visualGate = { verdict: __gatePass ? 'PASS' : 'FAIL', artifactSha256: __gate.sha256, finalReviewId: buildReview.id };
                    if (__gatePass) {
                        /* Release law: recorded Devon PASS is checked
                           evidence only — previewed requires real
                           Testing Room mounts by the Director (P1);
                           verdict logic itself is unchanged. */
                        try { if (typeof window.ensureRelease === 'function') window.ensureRelease(buildReview); } catch (e) {}
                        break;
                    }
                    buildReview.status = 'denied'; buildReview.approvalChair = false;
                    buildReview.checkErrors = (buildReview.checkErrors || []).concat(['Devon visual rubric FAIL blocks Approval Chair: ' + qgText.slice(0, 600)]);
                    critiqueText = qgText.slice(0, 5000); __lastFailing = buildReview.checkErrors.slice();
                    if (round >= 3) break;
                    continue;
                }
                if (round >= 3) break;
                if (!buildReview || !__exact3(__extractFiles(buildReview.content || ''))) {
                    /* No bundle: Devon critique is forbidden. Next round
                       (if any) is Finn-only with the named brain error;
                       identical repetition trips the circuit breaker. */
                    critiqueText = 'No exact-3 bundle returned round ' + round + ' — Devon critique skipped (nonexistent bundle). Finn error: ' +
                        String(buildTask.error || 'no review');
                    __lastFailing = [critiqueText];
                    opLog(critiqueText);
                    continue;
                }
                var critiqueTask = window.iDirector.createDispatch('Landing critique round ' + round + ': ' + String(order).slice(0, 45),
                    'Critique the DENIED landing bundle on exact evidence. Gate errors: ' + (((buildReview && buildReview.checkErrors) || []).concat(buildTask.error ? [buildTask.error] : [])).join(' | ')
                    + '\nName exact fixes. End with PATCH_PLAN JSON one line. No code. Claim no device test.\n\nDenied delivery (truncated):\n' + String(buildReview ? buildReview.content || '' : '').slice(0, 10000),
                    'Devon', 'Test a build and list failures');
                critiqueTask.assignee = 'Devon'; critiqueTask.requireBundle=false; critiqueTask.deliveryKind='report'; critiqueTask.approvalChair=false; /* critique is Devon, never builder Finn */
                critiqueTask.planRole = 'qa'; critiqueTask.requireBundle=false; critiqueTask.deliveryKind='report'; critiqueTask.approvalChair=false; critiqueTask.landingChain = true; critiqueTask.functionalApp = __functionalMode; critiqueTask.originalOrder = String(order || '');
                await window.iDirector.runDispatch(critiqueTask.id);
                var cr = reviewFor(critiqueTask);
                critiqueText = String(cr ? cr.content || '' : '').slice(0, 5000);
                if (buildReview && buildReview.checkErrors && buildReview.checkErrors.length) __lastFailing = buildReview.checkErrors.slice();
            }
            if (buildReview && (!window.__lastLandingChain.visualGate || window.__lastLandingChain.visualGate.round !== round || window.__lastLandingChain.visualGate.finalReviewId !== buildReview.id || !window.__lastLandingChain.visualGate.artifactSha256)) {
                var __fgGate = await __devonGateRun(buildReview.content || '', buildReview.verified === true, (buildReview.checkErrors || []).length, 'Final mandatory gate.', buildReview.id);
                window.__lastLandingChain.visualGate = { round: round, verdict: __fgGate.pass ? 'PASS' : 'FAIL', text: __fgGate.text.slice(0, 4000), artifactSha256: __fgGate.sha256, finalReviewId: buildReview.id, visibleFacts: __fgGate.facts, screenshots: __fgGate.screenshots, factErrors: __fgGate.factErrors, route: __fgGate.route };
                buildReview.visualGate = { verdict: __fgGate.pass ? 'PASS' : 'FAIL', artifactSha256: __fgGate.sha256, finalReviewId: buildReview.id };
                if (!__fgGate.pass && (buildReview.status === 'pending' || buildReview.status === 'approved')) { buildReview.status = 'denied'; buildReview.approvalChair = false; }
                if (__fgGate.pass) { try { if (typeof window.ensureRelease === 'function') window.ensureRelease(buildReview); } catch (e) {} }
            }
            /* Defense: a stored PASS that no longer matches the exact
               final artifact (hash, review id, verified, exact 3 files)
               is demoted to FAIL — PASS never floats free of the bytes. */
            if (buildReview && window.__lastLandingChain.visualGate && window.__lastLandingChain.visualGate.verdict === 'PASS') {
                var __nowSha = await __sha256(buildReview.content || '');
                var __vg = window.__lastLandingChain.visualGate;
                var __demoteWhy = [];
                if (__vg.artifactSha256 !== __nowSha) __demoteWhy.push('artifact hash mismatch');
                if (__vg.finalReviewId !== buildReview.id) __demoteWhy.push('review id mismatch');
                if (buildReview.verified !== true) __demoteWhy.push('verified is not true (' + String(buildReview.verified) + ')');
                if ((buildReview.checkErrors || []).length > 0) __demoteWhy.push('checkErrors nonempty: ' + (buildReview.checkErrors || []).join('; '));
                if (!__exact3(__extractFiles(buildReview.content || ''))) __demoteWhy.push('not exact-3');
                if ((__vg.factErrors || []).length > 0) __demoteWhy.push('visible-fact errors: ' + (__vg.factErrors || []).join('; '));
                if ((__vg.screenshots || []).length !== 2) __demoteWhy.push('screenshots ' + (__vg.screenshots || []).length + ' != 2');
                else if (!(__vg.screenshots || []).every(function (sh) { return sh.hash && sh.bytes >= 3000 && sh.variance >= 10; })) __demoteWhy.push('screenshot hash/bytes/variance floor failed');
                if (__demoteWhy.length) {
                    window.__lastLandingChain.visualGate.verdict = 'FAIL';
                    if (buildReview.visualGate) buildReview.visualGate.verdict = 'FAIL';
                    window.__lastLandingChain.visualGate.text = 'Gate PASS demoted: ' + __demoteWhy.join(' | ') + '. ' + String(window.__lastLandingChain.visualGate.text || '').slice(0, 500);
                    if (buildReview.status === 'pending' || buildReview.status === 'approved') { buildReview.status = 'denied'; buildReview.approvalChair = false; }
                }
            }
            var qaNote = '';
            if (buildReview && (buildReview.status === 'approved' || (buildReview.status === 'pending' && buildReview.approvalChair))) {
                var qaTask = window.iDirector.createDispatch('Landing QA: ' + String(order).slice(0, 55),
                    'Check the approved landing bundle evidence against the order. Bundle files: ' + (((buildReview.bundle || {}).files || []).map(function (f) { return f.path; }).join(', ') || 'see delivery')
                    + '. Grade VISUAL rubric explicitly: hero impact, hierarchy, palette cohesion, spacing, card/button polish, template-plain or premium verdict — plain fails. Report what evidence proves, what is unproven (mobile render, publish), exact next test. Claim NO device/browser test you did not run. No invented facts.\n\nDirector order: ' + order,
                    'Devon', 'Test a build and list failures');
                qaTask.assignee = 'Devon'; qaTask.requireBundle=false; qaTask.deliveryKind='report'; qaTask.approvalChair=false;
                qaTask.planRole = 'qa'; qaTask.requireBundle=false; qaTask.deliveryKind='report'; qaTask.approvalChair=false; qaTask.landingChain = true; qaTask.functionalApp = __functionalMode; qaTask.originalOrder = String(order || '');
                await window.iDirector.runDispatch(qaTask.id);
                var qr = reviewFor(qaTask);
                qaNote = ' Devon QA: ' + (qr ? qr.status : 'no review') + ', visual gate ' + ((window.__lastLandingChain.visualGate || {}).verdict || 'unrun') + '.';
            }
            window.__lastLandingChain.build = buildReview ? { reviewId: buildReview.id, status: buildReview.status, verified: buildReview.verified === true, approvalChair: !!buildReview.approvalChair, checkErrors: buildReview.checkErrors || [], bundle: buildReview.bundle || null, operatorMerge: buildReview.operatorMerge || null } : null;
            var report = 'Landing chain: Assistant augmented, Operator dispatched the five-seat team (' + doneCount + '/3 prose seats done), Finn bundle ' + (buildReview ? buildReview.status + (buildReview.approvalChair ? ' (Approval Chair)' : '') : 'no review') + '.' + (__circuitBreak ? ' Circuit breaker opened round ' + __circuitBreak.round + ': identical blocked rounds, loop stopped, Devon never critiqued a nonexistent bundle.' : '') + qaNote + ' Publish/mobile render still require live evidence.';
            opLog(report); opSetReport(report);
            if (window.logFeed) logFeed('decision', 'Operator', report, null, buildReview ? buildReview.id : null);
        }
        window.opRunLandingChain = opRunLandingChain;
        async function opRunBuildPlan(order, surface, __slot) {
            var __ownSlot = __slot || opAcquireOrderSlot(order);
            if (!__ownSlot) return opHoldDuplicateOrder(order);
            try { return await opRunBuildPlanInner(order, surface); }
            finally { if (!__slot) opReleaseOrderSlot(__ownSlot); }
        }
        async function opRunBuildPlanInner(order, surface) {
            if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Free demo limit reached — 2 demo builds per browser/IP. Studio & Command includes 20 builds; add your own AI key after that.'); opLog('Demo dispatch limit reached — build plan held, no dispatch created.'); return; }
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
            if (__directSkeleton && !window[__directSkeleton]) { logActivity('Skeleton ' + __directSkeleton + ' unavailable for this order — routing to Maya spec / workspace builder, not denying.', 'error'); __directSkeleton = ''; }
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
            /* Exact task identity first: title+author matching picked up a
               same-title delivery from another run (off-project merge). */
            function reviewFor(task) { return appState.reviews.find(function (r) { return r.taskId != null && r.taskId === task.id; }) || appState.reviews.find(function (r) { return r.taskId == null && r.title === task.title && r.author === task.assignee; }) || null; }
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
                if (window.__directorStopRequested || (window.OrderControl && OrderControl.currentOrder() && OrderControl.currentOrder().cancelled)) {
                    opSetReport('Stopped. Queued and running work was cancelled. Nothing new was started.');
                    return;
                }
                if (round > 1 && window.OrderControl && !OrderControl.canStartPatch({ status: (buildReview && (buildReview.status === 'pending' || buildReview.status === 'approved') && buildReview.decidedBy !== 'Director') ? 'Needs your review' : '', userAskedForChanges: !!(buildReview && (buildReview.status === 'rejected' || buildReview.status === 'denied')) })) {
                    opSetReport('This version is waiting for your review. Tell me what to change if you want a patch.');
                    break;
                }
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
                critiqueTask.planRole = 'qa'; critiqueTask.requireBundle=false; critiqueTask.deliveryKind='report'; critiqueTask.approvalChair=false;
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
                qaTask.planRole = 'qa'; qaTask.requireBundle=false; qaTask.deliveryKind='report'; qaTask.approvalChair=false;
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
        function __devonVerdictOf(text){var __fence=false;var lines=String(text||'').split('\n').filter(function(l){var t=l.trim();if(t.indexOf('```')===0){__fence=!__fence;return false;}return t&&!__fence&&t[0]!=='>';}).map(function(l){return l.trim().replace(/^[*_#\s]+|[*_\s]+$/g,'');});var vs=lines.map(function(l){var m=/^VERDICT:\s*(PASS|FAIL)$/i.exec(l);return m?m[1].toUpperCase():null;}).filter(Boolean);return vs.includes('FAIL')?'FAIL':vs.includes('PASS')?'PASS':null;}
        async function __devonFacts(wsId,digest,fallback){try{var __ws=window.IDirectorWorkspace;if(!__ws||!__ws.ensurePreviewSaved||!__ws.devonFacts)return null;var __pv=await __ws.ensurePreviewSaved(20000);if(!__pv||!__pv.ok)return null;var d=await __ws.devonFacts(wsId,digest);return (d&&d.facts)?d.facts:null;}catch(e){return null;}} /* live58/99 preview-first fail-closed: ensurePreviewSaved or devonFacts absent, preview not Saved, or empty facts => null; no fallback facts, Devon never blind */
        function __devonReasons(text,verdict){return (verdict==='PASS'||verdict==='FAIL')?String(text||'').slice(0,2000):'Devon reply contained no standalone VERDICT line (bundle/non-verdict reply rejected, '+String(text||'').length+' chars, not stored raw).';}
        function __devonBrief(kind,title,digest,facts,order,retry){if(!facts)return 'You are Devon, QA seat. Evidence facts are unavailable for manifest SHA-256 '+digest+', so no QA verdict can be given on this build. Do not emit a PASS or FAIL verdict and do not invent facts. First line exactly VERDICT: UNRUN, then state that preview-Saved evidence facts are required before Devon can judge. Reply under 500 characters.';var __c='OUTPUT CONTRACT — two parts only. Line 1 is exactly "VERDICT: PASS" or "VERDICT: FAIL"; then reasons under 400 characters naming the facts you judged. No code, no file contents, no envelope markers, nothing before line 1. ';return (retry?'Your previous reply was rejected: it contained no standalone VERDICT line. Same build, same facts — judge only, produce no artifact. ':'')+__c+'You are Devon, QA seat, judging only. Judge this exact build: kind '+(kind||'unknown')+(kind==='generic-crud'?' (a records tracker app, not a playable game)':kind==='chess-game'?' (a playable chess game; judge the chess evidence items in the facts, not record fields)':'')+', title '+(title||'app')+', manifest SHA-256 '+digest+'. Director order to judge against (already built; do not rebuild it): '+JSON.stringify(String(order||'(order not stored — judge fields/files for internal consistency and buyer-clean only, and say order fidelity is UNRUN)'))+'. Evidence facts from the stored bytes: '+facts+' If any ordered feature is MISSING or UNRUN in these facts, that is VERDICT: FAIL naming it — never UNRUN. Reasons: every ordered feature present, no unrequested/duplicate fields, choices are choices, human labels, buyer-clean. Never cite content the facts contradict. '+__c;}
        async function submitOperatorOrder(context) {
            /* Single-flight entry (all composers funnel here: Operator
               tab, Surface, Project). Peek without consuming: a held
               duplicate keeps its text so the Director can resend it
               after the running order finishes. Stop/diagnose orders
               never take the slot — they must work mid-chain. */
            var __peekEl = document.getElementById(context === 'surface' ? 'surface-director-input' : 'op-director-input');
            var __peek = __peekEl ? __peekEl.value.trim() : '';
            if (!__peek) return submitOperatorOrderInner(context, null);
            if (/^\s*(stop|cancel|halt)\b/i.test(__peek)
                || (/\b(diagnose|diagnosis|stuck|not advancing|watchdog|requeue)\b/i.test(__peek)
                    && /\b(queued|working|dispatch|board|terminal|seat|finn|maya|devon|advance|finish)\b/i.test(__peek)))
                return submitOperatorOrderInner(context, null);
            var __slot = opAcquireOrderSlot(__peek);
            if (!__slot) return opHoldDuplicateOrder(__peek);
            try { return await submitOperatorOrderInner(context, __slot); }
            finally { opReleaseOrderSlot(__slot); }
        }
        window.__rerunDevon = async function (workspaceId, manifestDigest, title, kind, order) {
            var __facts = await __devonFacts(workspaceId, manifestDigest, null);
            if (!__facts) throw new Error('bundle facts unavailable for exact digest — Devon not dispatched blind; check sign-in/workspace service, then Ask Devon again');
            var task = window.iDirector.createDispatch('Plan QA exact digest: ' + String(title || 'app').slice(0, 45),
                __devonBrief(kind, title, manifestDigest, __facts, order || '(Director order not stored for this restored workspace — judge fields/files for internal consistency and buyer-clean only, and say order fidelity is UNRUN)'),
                'Devon', 'Test a build and list failures');
            task.assignee = 'Devon'; task.deliveryKind = 'report'; task.requireBundle = false; task.approvalChair = false; task.planRole = 'qa'; task.landingChain = true; task.functionalApp = true;
            var deadline = Date.now() + 600000;
            while (Date.now() < deadline && (task.status === 'queued' || task.status === 'working')) { try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
            var rev = (appState.reviews || []).find(function (r) { return r.taskId != null && r.taskId === task.id; });
            var text = String(rev ? rev.content || '' : '');
            var first = text.split('\n').filter(function (l) { return l.trim(); })[0] || '';
            var __v56=__devonVerdictOf(text); var vm=__v56?['VERDICT: '+__v56,__v56]:null;
            var verdict = (task.status !== 'done' || !vm) ? 'UNRUN' : vm[1]; /* live54 verdict wins shape noise rerun */
            for (var __rtry = 0; verdict === 'UNRUN' && __rtry < 2; __rtry++) { /* live64: Ask Devon retry parity with landing chain */
                opLog('Devon rerun UNRUN status=' + task.status + ' firstLine=' + JSON.stringify(first.slice(0,120)) + ' len=' + text.length + ' — redispatching verdict-only.');
                var __rtask = window.iDirector.createDispatch('Plan QA verdict only: ' + String(title || 'app').slice(0, 45),
                    __devonBrief(kind, title, manifestDigest, __facts, order || '(Director order not stored for this restored workspace — judge fields/files for internal consistency and buyer-clean only, and say order fidelity is UNRUN)', true),
                    'Devon', 'Test a build and list failures');
                __rtask.assignee = 'Devon'; __rtask.deliveryKind = 'report'; __rtask.requireBundle = false; __rtask.approvalChair = false; __rtask.planRole = 'qa'; __rtask.landingChain = true; __rtask.functionalApp = true; 
                var __rd = Date.now() + 600000;
                while (Date.now() < __rd && (__rtask.status === 'queued' || __rtask.status === 'working')) { try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                task = __rtask; rev = (appState.reviews || []).find(function (r) { return r.taskId != null && r.taskId === task.id; });
                text = String(rev ? rev.content || '' : '');
                first = text.split('\n').filter(function (l) { return l.trim(); })[0] || '';
                __v56=__devonVerdictOf(text); vm=__v56?['VERDICT: '+__v56,__v56]:null;
                verdict = (task.status !== 'done' || !vm) ? 'UNRUN' : vm[1];
            }
            var __reasons = __devonReasons(text, verdict); /* live64: hash exactly the reasons sent, never the raw reply */
            var evidence = null;
            try { var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(__reasons)); evidence = Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); } catch (e) {}
            if ((verdict === 'PASS' || verdict === 'FAIL') && !evidence) { verdict = 'UNRUN'; __reasons = __devonReasons(text, verdict); evidence = null; }
            if (window.IDirectorWorkspace && window.IDirectorWorkspace.recordDevonVerdict)
                await window.IDirectorWorkspace.recordDevonVerdict(workspaceId, manifestDigest, verdict, String(task.id), evidence, __reasons);
            if (rev) { rev.feedback = 'VERDICT: ' + verdict + ' on manifest ' + manifestDigest + (text ? ' — ' + text.slice(0,600) : ''); rev.artifactManifest = manifestDigest; rev.status = verdict === 'FAIL' ? 'rejected' : 'pending'; rev.approvalChair = false; }
            try { if (window.saveAppState) saveAppState(); if (window.renderDecisions) renderDecisions(); } catch (e) {}
            return verdict;
        };
        async function submitOperatorOrderInner(context, __slot) {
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
                window.__directorStopRequested = true;
                try { if (window.OrderControl) OrderControl.stopOrder(null, order); } catch (eStop) {}
                try { window.__operatorOrderInFlight = null; } catch (eLock) {}
                var __stop = window.__stopDispatches(order);
                opLog(__stop.report); opSetReport(__stop.report);
                renderOperatorTab(); renderReviews(); renderDispatchBoard();
                return;
            }
            if (window.DirectorLoop && DirectorLoop.isStatusQuestion(order)) {
                var __live = DirectorLoop.statusAnswer(window.iDirector && window.iDirector.getState ? window.iDirector.getState() : appState);
                opLog(__live); opSetReport(__live);
                if (window.logFeed) logFeed('report', 'Operator', __live, null, null);
                renderOperatorTab(); renderReviews(); return;
            }
            if (window.__loadPendingPlan) __loadPendingPlan();
            if (window.DirectorLoop && DirectorLoop.shouldExecuteApprovedPlan(order, appState.pendingPlan)) {
                window.__approvedPlanHold = appState.pendingPlan;
                order = appState.pendingPlan.order || order;
                window.__pendingOriginalOrder = order;
                window.__directorStopRequested = false; /* an earlier Stop must not cancel this newly approved build */
                try { if (window.OrderControl) OrderControl.beginOrder(null, order); } catch (eOrd) {}
                opLog('Go-ahead received. Starting the approved plan.');
            } else if (window.DirectorLoop && (DirectorLoop.shouldPresentPlan(order, appState.pendingPlan) || DirectorLoop.isBuildLike(order) || opIsFunctionalAppOrder(order) || opIsBuildOrder(order) || opIsLandingPageOrder(order)) && !(appState.pendingPlan && appState.pendingPlan.plan && DirectorLoop.isGoAhead(order))) {
                try { if (window.__wsRefreshDemoState) await window.__wsRefreshDemoState(); } catch (eLim) {}
                if (typeof licenseCanDispatch === 'function' && !licenseCanDispatch()) {
                    opRefuseLoudly(order, 'Free demo limit reached — 2 demo builds per browser/IP. Studio & Command includes 20 builds; add your own AI key after that.');
                    opLog('Build limit reached before planning — no plan shown, nothing built.');
                    return;
                }
                var __builtPlan = DirectorLoop.assemblePlan(order);
                appState.pendingPlan = { order: order, plan: __builtPlan.text, raw: __builtPlan, ts: Date.now() };
                if (window.__storePendingPlan) __storePendingPlan();
                if (window.__removeFeedPlans) __removeFeedPlans();
                if (window.logFeed) logFeed('plan', 'Operator', 'Plan - not started yet. Your decision is needed. The team is waiting for your go-ahead.\n\n' + __builtPlan.text, null, null);
                if (typeof surfaceAppend === 'function') surfaceAppend('operator', __builtPlan.text);
                window.__planJustPosted = order;
                opSetReport('Your decision is needed. Plan presented — the team has NOT started. Reply go ahead to start, or tell me what to change.');
                opLog('Plan presented - waiting on the Director.');
                renderOperatorTab(); renderReviews(); return;
            }
            if (/^\s*\{/.test(order) && /"(entities|fields)"/.test(order)) {
                if (window.IDirectorWorkspace && window.IDirectorWorkspace.build) {
                    var __directRes = await window.IDirectorWorkspace.build(order);
                    if (__directRes && __directRes.ok) {
                        var __sdVerdict = 'UNRUN'; var __sdUnrunReason = '';
                        try {
                            var __sdFacts = await __devonFacts(__directRes.workspaceId, __directRes.manifestDigest, 'Manifest entries ' + JSON.stringify(__directRes.manifest || []) + '; fields ' + JSON.stringify((__directRes.entities && __directRes.entities[0] && __directRes.entities[0].fields) || []));
                            if (!__sdFacts) { /* live99 blocker2: mirror __rerunDevon — null facts abort UNRUN, no Devon task, no verdict recorded */
                                __sdVerdict = 'UNRUN';
                                __sdUnrunReason = 'Devon UNRUN: preview not Saved / bundle facts unavailable for exact digest ' + __directRes.manifestDigest + ' — Devon not dispatched blind, no verdict recorded; seal/ZIP blocked. Wait for preview Saved, then Ask Devon again.';
                                opLog(__sdUnrunReason);
                                try { localStorage.setItem('idirector-devon-verdict', JSON.stringify({ verdict: 'UNRUN', workspaceId: __directRes.workspaceId, manifestDigest: __directRes.manifestDigest, taskId: null, at: Date.now(), reason: __sdUnrunReason })); window.dispatchEvent(new Event('idirector-devon-verdict')); if (window.IDirectorWorkspace && window.IDirectorWorkspace.syncDevonGate) window.IDirectorWorkspace.syncDevonGate(); } catch(e) {}
                            } else { var __sdTask = window.iDirector.createDispatch('Plan QA: ' + String(__directRes.title).slice(0, 55), __devonBrief(__directRes.kind, __directRes.title, __directRes.manifestDigest, __sdFacts, order), 'Devon', 'Test a build and list failures');
                            __sdTask.assignee = 'Devon'; __sdTask.deliveryKind = 'report'; __sdTask.requireBundle = false; __sdTask.approvalChair = false; __sdTask.planRole = 'qa'; __sdTask.landingChain = true; __sdTask.functionalApp = true; 
                            var __sdd = Date.now() + 600000;
                            while (Date.now() < __sdd && (__sdTask.status === 'queued' || __sdTask.status === 'working')) { try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); if(window.renderOfficeMap)renderOfficeMap(); if(window.renderDispatchBoard)renderDispatchBoard(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); }
                            var __sdRev = (appState.reviews || []).find(function (r) { return r.taskId != null && r.taskId === __sdTask.id; });
                            var __sdText = String(__sdRev ? __sdRev.content || '' : '');
                            var __sdFirst = __sdText.split('\n').filter(function(l){return l.trim();})[0] || '';
                            var __v56=__devonVerdictOf(__sdText); var __sdVm=__v56?['VERDICT: '+__v56,__v56]:null;
                            __sdVerdict = (__sdTask.status !== 'done' || !__sdVm) ? 'UNRUN' : __sdVm[1]; /* live54 verdict wins shape noise structured */
                            for (var __sdtry = 0; __sdVerdict === 'UNRUN' && __sdtry < 2; __sdtry++) { opLog('Devon structured UNRUN status=' + __sdTask.status + ' firstLine=' + JSON.stringify(__sdFirst.slice(0,120)) + ' — redispatching verdict-only.'); var __sdretry = window.iDirector.createDispatch('Plan QA verdict only: ' + String(__directRes.title).slice(0, 45), __devonBrief(__directRes.kind, __directRes.title, __directRes.manifestDigest, __sdFacts, order, true), 'Devon', 'Test a build and list failures'); __sdretry.assignee = 'Devon'; __sdretry.deliveryKind = 'report'; __sdretry.requireBundle = false; __sdretry.approvalChair = false; __sdretry.planRole = 'qa'; __sdretry.landingChain = true; __sdretry.functionalApp = true; var __sdrd = Date.now() + 600000; while (Date.now() < __sdrd && (__sdretry.status === 'queued' || __sdretry.status === 'working')) { try { if (window.pumpQueuedDispatches) pumpQueuedDispatches(); } catch (e) {} await new Promise(function (r) { setTimeout(r, 500); }); } __sdTask = __sdretry; __sdRev = (appState.reviews || []).find(function (r) { return r.taskId != null && r.taskId === __sdTask.id; }); __sdText = String(__sdRev ? __sdRev.content || '' : ''); __sdFirst = __sdText.split('\n').filter(function(l){return l.trim();})[0] || ''; __v56=__devonVerdictOf(__sdText); __sdVm=__v56?['VERDICT: '+__v56,__v56]:null; __sdVerdict = (__sdTask.status !== 'done' || !__sdVm) ? 'UNRUN' : __sdVm[1]; }
                            opLog('Devon structured-spec verdict ' + __sdVerdict + ' status=' + __sdTask.status + ' firstLine=' + JSON.stringify(__sdFirst.slice(0,120)));
                            if (window.IDirectorWorkspace.recordDevonVerdict) { var __sdReasons = __devonReasons(__sdText, __sdVerdict); var __sdEvidence = await (async function(t){try{var b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(t)));return Array.prototype.map.call(new Uint8Array(b),function(x){return ('0'+x.toString(16)).slice(-2);}).join('');}catch(e){return window.sha256HexSync?sha256HexSync(String(t)):null;}})(__sdReasons); if ((__sdVerdict === 'PASS' || __sdVerdict === 'FAIL') && !__sdEvidence) { __sdVerdict = 'UNRUN'; __sdReasons = __devonReasons(__sdText, __sdVerdict); __sdEvidence = null; } await window.IDirectorWorkspace.recordDevonVerdict(__directRes.workspaceId, __directRes.manifestDigest, __sdVerdict, String(__sdTask.id), __sdEvidence, __sdReasons); }
                            try { localStorage.setItem('idirector-devon-verdict', JSON.stringify({ verdict: __sdVerdict, workspaceId: __directRes.workspaceId, manifestDigest: __directRes.manifestDigest, taskId: __sdTask.id, at: Date.now() })); window.dispatchEvent(new Event('idirector-devon-verdict')); } catch(e) {} }
                        } catch (e) { opLog('Devon structured-spec judge failed [' + ((e && e.status) || 0) + ' ' + ((e && e.code) || (e && e.message) || e) + '] — verdict UNRUN, seal blocked honestly.'); }
                        var __dMsg = 'Built ' + __directRes.title + ' from your structured spec in the Execution Workspace. Manifest SHA-256 ' + __directRes.manifestDigest + '. Devon verdict: ' + __sdVerdict + '.' + (__sdUnrunReason ? ' ' + __sdUnrunReason : '') + ' Test it in the Testing Room, seal and approve the exact digest, then Download ZIP unlocks.';
                        opLog(__dMsg); opSetReport(__dMsg);
                        if (window.openTestingRoom) window.openTestingRoom(null);
                    } else {
                        var __dRef = 'Structured spec refused: ' + ((__directRes && __directRes.error) || 'workspace builder refused') + ' Your spec is restored below; no substitute app was built and no prior approved ZIP was replaced.';
                        if (input) input.value = order;
                        opLog(__dRef); opSetReport(__dRef);
                    }
                } else { if (input) input.value = order; opSetReport('Workspace builder not loaded yet — your spec is restored below. Open the Testing Room once, then send it again.'); }
                renderOperatorTab(); renderReviews(); return;
            }
            var brainKey = activeBrainKey();
            if (!(window.NanoOperator && NanoOperator.enabled()) && !brainKey.key && !hasAnyBrainKey()) {
                if (window.__approvedPlanHold) { appState.pendingPlan = window.__approvedPlanHold; if (window.__storePendingPlan) __storePendingPlan(); }
                opRefuseLoudly(order, 'I need a working brain before the team can start. Your plan is still waiting. Save a key in Brain, then say go ahead again.');
                opLog('No brain key — waiting on the Director.');
                return;
            }
            if (window.__approvedPlanHold) {
                appState.pendingPlan = null; if (window.__storePendingPlan) __storePendingPlan();
            }
            if (window.__loadPendingPlan) __loadPendingPlan();
            /* New build order replaces stale pending plan + workspace order
               (order-replace transaction); bare go-ahead answers the plan. */
            if (appState.pendingPlan && appState.pendingPlan.plan && appState.pendingPlan.order !== order &&
                !/^\s*(yes|go ahead|proceed|approved|do it|build it)\b[.! ]*$/i.test(order) &&
                (opIsFunctionalAppOrder(order) || opIsBuildOrder(order))) {
                appState.pendingPlan = null; if (window.__storePendingPlan) __storePendingPlan();
            }
            if ((opIsFunctionalAppOrder(order) || opIsBuildOrder(order)) && window.IDirectorWorkspace && IDirectorWorkspace.replaceOrder) {
                try { IDirectorWorkspace.replaceOrder(order); } catch (e) {}
            }
            /* Functional-app + landing orders route the five-seat chain
               (spec/unknowns -> architecture -> Maya/Aria/Leo -> Finn
               chunked -> Devon gate) BEFORE all-seat fan-out: naming
               teammates as assignees/content is not a solo dispatch. */
            if (!window.__approvedPlanHold && !(appState.pendingPlan && appState.pendingPlan.plan) && (opIsFunctionalAppOrder(order) || opIsLandingPageOrder(order) || (window.DirectorLoop && DirectorLoop.isBuildLike(order)))) {
                if (typeof licenseCanDispatch === 'function' && !licenseCanDispatch()) {
                    opRefuseLoudly(order, 'Free demo limit reached — 2 demo builds per browser/IP. Studio & Command includes 20 builds; add your own AI key after that.');
                    return;
                }
                var __latePlan = window.DirectorLoop ? DirectorLoop.assemblePlan(order) : { text: 'Plan for ' + order, ok: true };
                appState.pendingPlan = { order: order, plan: __latePlan.text, raw: __latePlan, ts: Date.now() };
                if (window.__storePendingPlan) __storePendingPlan();
                if (window.logFeed) logFeed('plan', 'Operator', 'Plan - not started yet. Your decision is needed. The team is waiting for your go-ahead.\n\n' + __latePlan.text, null, null);
                if (typeof surfaceAppend === 'function') surfaceAppend('operator', __latePlan.text);
                opSetReport('Your decision is needed. Plan presented — the team has NOT started. Reply go ahead to start, or tell me what to change.');
                renderOperatorTab(); renderReviews(); return;
            }
            if (window.__approvedPlanHold && (opIsFunctionalAppOrder(order) || opIsLandingPageOrder(order))) {
                try { await opRunLandingChain(order, surface, opIsFunctionalAppOrder(order) ? 'functional' : 'landing', __slot); window.__approvedPlanHold = null; }
                catch (err) { if (window.__approvedPlanHold) { appState.pendingPlan = window.__approvedPlanHold; if (window.__storePendingPlan) __storePendingPlan(); } opSetReport('The team could not start yet. Your plan is still waiting. Try go ahead again when the brain is ready.'); opLog('Team chain failed: ' + (err.message || String(err))); }
                renderOperatorTab(); renderReviews(); return;
            }
            if (opIsAllSeatOrder(order)) {
                try { await opRunAllSeatFanOut(order, surface, __slot); }
                catch (err) { opSetReport('Something went wrong while I ran that: ' + (err.message || String(err))); opLog('All-seat dispatch failed: ' + (err.message || String(err))); }
                renderOperatorTab(); renderReviews(); return;
            }
            if (window.__approvedPlanHold && opIsBuildOrder(order)) {
                try {
                    /* Routing fix: Operator backend first, crew second.
                       A nano failure refuses loudly — never a silent
                       Gemini/crew fallback. */
                    await opRouteThroughNano(order);
                    await opRunBuildPlan(order, surface, __slot);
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
                opRefuseLoudly(order, 'That needs your word first — say approve, reject, or delete explicitly and I will do it.');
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
                    if (!licenseCanDispatch()) { opRefuseLoudly(order, 'Free demo limit reached — 2 demo builds per browser/IP. Studio & Command includes 20 builds; add your own AI key after that.'); opLog('Demo dispatch limit reached — order held, no dispatch created.'); renderOperatorTab(); renderReviews(); return; }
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
                    if (assignee === 'Devon') { task.requireBundle = false; task.deliveryKind = 'report'; task.approvalChair = false; }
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
