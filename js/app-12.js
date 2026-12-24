/* AgentDaemon bridge — browser <-> local iDIRECTOR daemon (Billy,
   Dec 11 2026). The daemon owns the true per-agent filesystem on disk
   (~/.idirector/agents/<id>/.mote). IndexedDB AgentFS remains the
   offline fallback/cache: every seat keeps working with no daemon,
   and syncs three-way (base-hash) when the daemon returns. Conflicts
   are never silently overwritten — the daemon copy lands beside the
   local file as <path>.conflict-daemon for the Director to merge.
   Pairing token: sessionStorage only, never rendered back, never in a
   prompt/export/log. Secret values move only Operator -> daemon vault
   over loopback when the Operator sets one; names come back. */
(function () {
    'use strict';
    var URL_KEY = 'idirector-daemon-url';
    var TOKEN_KEY = 'idirector-daemon-token';
    var BASE_KEY = 'idirector-daemon-base-v1';
    var state = { status: 'unknown', detail: '', lastSync: null, conflicts: 0 };
    var syncTimer = null;
    var syncing = false;

    var DEFAULT_DAEMON_URL = 'http://127.0.0.1:7331';
    function pageAllowsLocalBridge() {
        try {
            var h = String(location.hostname || '').toLowerCase();
            return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1' || h === '';
        } catch (e) { return false; }
    }
    function isLoopbackUrl(u) {
        try {
            var p = new URL(u);
            return (p.protocol === 'http:' || p.protocol === 'https:') &&
                (p.hostname === '127.0.0.1' || p.hostname === 'localhost' || p.hostname === '::1' || p.hostname === '[::1]');
        } catch (e) { return false; }
    }
    function baseUrl() {
        // The pairing token and secret values move only over loopback.
        // A stored non-local address is ignored, never contacted.
        try {
            var stored = (localStorage.getItem(URL_KEY) || DEFAULT_DAEMON_URL).replace(/\/+$/, '');
            return isLoopbackUrl(stored) ? stored : null;
        } catch (e) { return DEFAULT_DAEMON_URL; }
    }
    function localCopyDetail() {
        // Only claim the browser copy is saving when AgentFS actually
        // probed it. Unknown or failed storage is said plainly.
        var h = (window.AgentFS && AgentFS.localHealth) ? AgentFS.localHealth() : null;
        if (h && h.ok) return 'Your teammate files are saving in this browser, on this device. They will also sync to disk here if you connect the optional helper.';
        if (h && !h.ok) return 'This browser would not save teammate files (storage is full or blocked), so the latest change is only on screen and will not survive a reload. Free up space or allow site storage, then save again.';
        return 'The copy of teammate files in this browser has not been checked yet, so iDIRECTOR is not claiming it is saving.';
    }
    function token() { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
    function loadBase() {
        try { return JSON.parse(localStorage.getItem(BASE_KEY) || '{}'); } catch (e) { return {}; }
    }
    function saveBase(b) { try { localStorage.setItem(BASE_KEY, JSON.stringify(b)); } catch (e) {} }
    function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'seat'; }
    async function sha256(text) {
        var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
        return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    async function api(method, path, body) {
        if (!pageAllowsLocalBridge() || !baseUrl()) {
            throw new Error('That helper address is not on this computer, so nothing was sent there.');
        }
        var headers = { 'Content-Type': 'application/json' };
        if (token()) headers['Authorization'] = 'Bearer ' + token();
        var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
        var r;
        try {
            r = await fetch(baseUrl() + path, {
                method: method, headers: headers,
                signal: ctrl ? ctrl.signal : undefined,
                body: body === undefined ? undefined : JSON.stringify(body)
            });
        } catch (e) {
            throw new Error('The helper on this computer is not answering.');
        } finally { if (timer) clearTimeout(timer); }
        var text = await r.text();
        var json = null;
        try { json = JSON.parse(text); } catch (e) { /* non-JSON */ }
        if (!r.ok) throw new Error(r.status === 401 || r.status === 403
            ? 'The helper on this computer refused that pairing token. Pair again, then sync.'
            : 'The helper on this computer stopped that step. Nothing was lost.');
        if (!json || typeof json !== 'object') {
            throw new Error('The helper on this computer sent an answer iDIRECTOR could not read. Nothing was lost.');
        }
        return json;
    }
    async function probe() {
        try {
            var h = await api('GET', '/v1/health');
            if (!h || (h.status !== 'ok' && !h.version)) {
                throw new Error('not the iDIRECTOR helper');
            }
            state.status = token() ? 'paired' : 'found-unpaired';
            state.detail = token()
                ? 'Paired with the helper on this computer. Sync has not run yet in this check.'
                : 'The helper on this computer is running but not paired yet. Paste the pairing token to sync teammate files to disk.';
            return true;
        } catch (e) {
            state.status = 'offline';
            state.detail = localCopyDetail();
            return false;
        }
    }
    function seatPayload(name) {
        var mate = null;
        try {
            mate = (appState.teammates || []).find(function (m) { return m.name === name; }) || null;
        } catch (e) { /* Assistant may not be a teammate row */ }
        var skills = [];
        if (window.AgentFS) {
            AgentFS.list(name).forEach(function (f) {
                var m = f.path.match(/^skills\/([^/]+)\/SKILL\.md$/);
                if (m) skills.push({ name: m[1], desc: m[1], instructions: '' });
            });
        }
        return { name: name, role: mate ? mate.role : (name === 'Assistant' ? "Director's Assistant" : ''), skills: skills };
    }
    async function syncSeat(name, base) {
        var id = slug(name);
        var bundle = AgentFS.exportSeat(name);
        var files = {};
        for (var path in bundle.files) {
            files[path] = { content: bundle.files[path], baseHash: base[id + '/' + path] };
        }
        var pushed = await api('POST', '/v1/agents/' + id + '/sync', { files: files });
        if (!pushed || typeof pushed !== 'object' || Array.isArray(pushed)) {
            throw new Error('sync answer unreadable');
        }
        var conflictList = Array.isArray(pushed.conflicts) ? pushed.conflicts : [];
        var conflicts = 0;
        var unpreserved = 0;
        for (var i = 0; i < conflictList.length; i++) {
            var c = conflictList[i];
            if (c && typeof c.path === 'string' && typeof c.daemonContent === 'string') {
                try { await AgentFS.write(name, c.path + '.conflict-daemon', c.daemonContent); conflicts++; }
                catch (e) { unpreserved++; }
            }
        }
        // Pull: daemon files the browser has not changed since base.
        var manifest = (pushed.manifest && typeof pushed.manifest === 'object') ? pushed.manifest : {};
        for (var p in manifest) {
            var localHash = bundle.files[p] !== undefined ? await sha256(bundle.files[p]) : null;
            if (localHash === manifest[p].sha256) { base[id + '/' + p] = manifest[p].sha256; continue; }
            var baseHash = base[id + '/' + p];
            var localUnchanged = (localHash === null && baseHash === undefined) || localHash === baseHash;
            var conflicted = conflictList.some(function (c) { return c && c.path === p; });
            if (localUnchanged && !conflicted) {
                var got = await api('GET', '/v1/agents/' + id + '/file?path=' + encodeURIComponent(p));
                if (!got || typeof got.content !== 'string') continue;
                await AgentFS.write(name, p, got.content);
                base[id + '/' + p] = got.sha256;
            } else if (!conflicted && localHash !== null) {
                // Accepted push: base advances to the pushed hash.
                base[id + '/' + p] = localHash;
            }
        }
        return { conflicts: conflicts, unpreserved: unpreserved };
    }
    async function syncNow() {
        if (syncing) return state;
        if (!token()) { await probe(); renderPanel(); return state; }
        syncing = true;
        try {
            await AgentFS.ready;
            var seats = AgentFS.seats();
            await api('POST', '/v1/agents/ensure', { seats: seats.map(seatPayload) });
            var base = loadBase();
            var conflicts = 0;
            var unpreserved = 0;
            for (var i = 0; i < seats.length; i++) {
                var seatResult = await syncSeat(seats[i], base);
                conflicts += seatResult.conflicts;
                unpreserved += seatResult.unpreserved;
            }
            saveBase(base);
            state.status = 'synced';
            state.conflicts = conflicts;
            state.lastSync = new Date().toISOString();
            state.detail = seats.length + ' teammates synced with the helper on this computer' +
                (conflicts ? ' · ' + conflicts + ' conflict(s) kept beside the original file for you to merge' : ' · no conflicts') +
                (unpreserved ? ' · ' + unpreserved + ' conflict copy/copies could not be kept in this browser — export your work before closing this tab' : '') + '.';
        } catch (e) {
            state.status = 'offline';
            state.detail = 'Sync did not finish. ' + localCopyDetail();
        } finally {
            syncing = false;
            renderPanel();
        }
        return state;
    }
    function queueSync() {
        if (!token()) return;
        clearTimeout(syncTimer);
        syncTimer = setTimeout(function () { syncNow(); }, 800);
    }
    function wrapAgentFs() {
        if (!window.AgentFS || AgentFS.__daemonWrapped) return;
        AgentFS.__daemonWrapped = true;
        ['write', 'appendBody', 'recordOutcome', 'importSeat'].forEach(function (fn) {
            var orig = AgentFS[fn];
            if (typeof orig !== 'function') return;
            AgentFS[fn] = function () {
                var out = orig.apply(AgentFS, arguments);
                if (out && typeof out.then === 'function') out.then(queueSync, function () {});
                else queueSync();
                return out;
            };
        });
        var origSetSecret = AgentFS.setSecret;
        AgentFS.setSecret = async function (seat, path, name, value) {
            var names = await origSetSecret(seat, path, name, value);
            if (token()) {
                try {
                    await api('POST', '/v1/agents/' + slug(seat) + '/secrets', { path: path, name: name, value: value });
                    state.detail = 'Secret ' + name + ' saved in the vault on this computer (only its name ever comes back).';
                } catch (e) {
                    state.detail = 'That secret was kept in this browser\'s vault only — the helper on this computer did not answer. Nothing was shown or sent anywhere else.';
                }
                renderPanel();
            }
            return names;
        };
        var origRender = AgentFS.render;
        AgentFS.render = function () { origRender(); renderPanel(); };
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }
    function renderPanel() {
        var host = document.getElementById('agentfs-body');
        if (!host) return;
        var panel = document.getElementById('agentdaemon-panel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'agentdaemon-panel';
            panel.className = 'bg-slate-900 border border-slate-800 rounded-xl p-3 mt-3';
            host.appendChild(panel);
        }
        var statusColor = state.status === 'synced' || state.status === 'paired' ? 'text-emerald-300' : 'text-slate-300';
        var statusLabel = { synced: 'Synced', paired: 'Connected', 'found-unpaired': 'Running, not connected yet',
            offline: 'Not connected — optional', unknown: 'Checking…' }[state.status] || 'Checking…';
        panel.innerHTML =
            '<p class="text-xs font-semibold text-white mb-1">Helper on this computer — teammate files on disk</p>' +
            '<p class="text-[11px] text-slate-400 mb-2">Optional: a helper program on this computer can also keep teammate files on disk and sync them. ' +
            'Without it, files stay in this browser and everything here keeps working. If you run the helper, paste its pairing code here.</p>' +
            '<p class="text-[11px] mb-2"><span class="' + statusColor + ' font-semibold">' + esc(statusLabel) + '</span>' +
            ' <span class="text-slate-400">' + esc(state.detail) + '</span></p>' +
            '<div class="flex flex-wrap gap-2 items-center">' +
            '<input id="agentdaemon-url" type="hidden" value="' + esc(baseUrl() || DEFAULT_DAEMON_URL) + '">' +
            '<input id="agentdaemon-token" type="password" placeholder="pairing code" autocomplete="off" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-200 w-[210px]" aria-label="Pairing code">' +
            '<button onclick="AgentDaemon.connectFromPanel()" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Connect + sync</button>' +
            '<button onclick="AgentDaemon.syncNow()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">Sync now</button>' +
            '<button onclick="AgentDaemon.disconnect()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">Disconnect</button>' +
            '</div>';
    }
    window.AgentDaemon = {
        probe: probe,
        syncNow: syncNow,
        status: function () { return Object.assign({}, state); },
        connect: async function (url, tok) {
            if (url && !isLoopbackUrl(url.replace(/\/+$/, ''))) {
                state.status = 'offline';
                state.detail = 'That address is not on this computer, so iDIRECTOR will not send the pairing code or secrets there. ' + localCopyDetail();
                renderPanel();
                return Object.assign({}, state);
            }
            try {
                if (url) localStorage.setItem(URL_KEY, url.replace(/\/+$/, ''));
                if (tok) sessionStorage.setItem(TOKEN_KEY, tok);
            } catch (e) { /* storage unavailable */ }
            var ok = await probe();
            if (ok && token()) await syncNow();
            renderPanel();
            return Object.assign({}, state);
        },
        connectFromPanel: function () {
            var url = document.getElementById('agentdaemon-url');
            var tok = document.getElementById('agentdaemon-token');
            return window.AgentDaemon.connect(url ? url.value.trim() : '', tok ? tok.value.trim() : '');
        },
        disconnect: function () {
            try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
            clearTimeout(syncTimer);
            state.status = 'offline';
            state.detail = 'Disconnected. ' + localCopyDetail();
            renderPanel();
            return Object.assign({}, state);
        },
        renderPanel: renderPanel
    };
    function boot() {
        wrapAgentFs();
        if (!pageAllowsLocalBridge()) {
            state.status = 'offline';
            state.detail = localCopyDetail();
            renderPanel();
            return;
        }
        probe().then(function (ok) { if (ok && token()) syncNow(); });
    }
    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', boot);
})();

