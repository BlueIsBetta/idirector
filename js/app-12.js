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

    function baseUrl() {
        try { return (localStorage.getItem(URL_KEY) || 'http://127.0.0.1:7331').replace(/\/+$/, ''); }
        catch (e) { return 'http://127.0.0.1:7331'; }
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
        var headers = { 'Content-Type': 'application/json' };
        if (token()) headers['Authorization'] = 'Bearer ' + token();
        var r = await fetch(baseUrl() + path, {
            method: method, headers: headers,
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        var text = await r.text();
        var json = null;
        try { json = JSON.parse(text); } catch (e) { /* non-JSON */ }
        if (!r.ok) throw new Error((json && json.error) || ('daemon HTTP ' + r.status));
        return json;
    }
    async function probe() {
        try {
            var h = await api('GET', '/v1/health');
            state.status = token() ? 'paired' : 'found-unpaired';
            state.detail = 'daemon v' + h.version + ' at ' + baseUrl();
            return true;
        } catch (e) {
            state.status = 'offline';
            state.detail = 'IndexedDB copy active — syncs when the daemon returns';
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
        var conflicts = 0;
        for (var i = 0; i < (pushed.conflicts || []).length; i++) {
            var c = pushed.conflicts[i];
            if (c.daemonContent !== undefined) {
                try { await AgentFS.write(name, c.path + '.conflict-daemon', c.daemonContent); } catch (e) { /* surfaced via count */ }
            }
            conflicts++;
        }
        // Pull: daemon files the browser has not changed since base.
        var manifest = pushed.manifest || {};
        for (var p in manifest) {
            var localHash = bundle.files[p] !== undefined ? await sha256(bundle.files[p]) : null;
            if (localHash === manifest[p].sha256) { base[id + '/' + p] = manifest[p].sha256; continue; }
            var baseHash = base[id + '/' + p];
            var localUnchanged = (localHash === null && baseHash === undefined) || localHash === baseHash;
            var conflicted = (pushed.conflicts || []).some(function (c) { return c.path === p; });
            if (localUnchanged && !conflicted) {
                var got = await api('GET', '/v1/agents/' + id + '/file?path=' + encodeURIComponent(p));
                await AgentFS.write(name, p, got.content);
                base[id + '/' + p] = got.sha256;
            } else if (!conflicted && localHash !== null) {
                // Accepted push: base advances to the pushed hash.
                base[id + '/' + p] = localHash;
            }
        }
        return conflicts;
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
            for (var i = 0; i < seats.length; i++) conflicts += await syncSeat(seats[i], base);
            saveBase(base);
            state.status = 'synced';
            state.conflicts = conflicts;
            state.lastSync = new Date().toISOString();
            state.detail = seats.length + ' seats synced with ' + baseUrl() +
                (conflicts ? ' · ' + conflicts + ' conflict(s) preserved as .conflict-daemon files' : ' · no conflicts');
        } catch (e) {
            state.status = 'offline';
            state.detail = 'sync failed (' + e.message + ') — IndexedDB copy active';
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
                    state.detail = 'secret ' + name + ' vaulted in daemon (names only returned)';
                } catch (e) {
                    state.detail = 'daemon vault write failed (' + e.message + ') — browser vault copy kept';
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
        var statusColor = state.status === 'synced' || state.status === 'paired' ? 'text-emerald-300'
            : state.status === 'offline' ? 'text-amber-300' : 'text-slate-300';
        panel.innerHTML =
            '<p class="text-xs font-semibold text-white mb-1">Local daemon — true filesystem on disk</p>' +
            '<p class="text-[11px] text-slate-400 mb-2">Run <span class="font-mono">idirector-daemon start</span> on your computer, then ' +
            '<span class="font-mono">idirector-daemon pair</span> and paste the pairing token. Agent folders live at ' +
            '<span class="font-mono">~/.idirector/agents/&lt;seat&gt;/.mote</span>. No daemon? IndexedDB copy keeps working and syncs later.</p>' +
            '<p class="text-[11px] mb-2"><span class="' + statusColor + ' font-semibold">' + esc(state.status) + '</span>' +
            ' <span class="text-slate-400">' + esc(state.detail) + '</span></p>' +
            '<div class="flex flex-wrap gap-2 items-center">' +
            '<input id="agentdaemon-url" value="' + esc(baseUrl()) + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-200 w-[210px]" aria-label="Daemon URL">' +
            '<input id="agentdaemon-token" type="password" placeholder="pairing token" autocomplete="off" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-200 w-[210px]" aria-label="Pairing token">' +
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
            state.status = 'offline';
            state.detail = 'disconnected — IndexedDB copy active';
            renderPanel();
            return Object.assign({}, state);
        },
        renderPanel: renderPanel
    };
    function boot() {
        wrapAgentFs();
        probe().then(function (ok) { if (ok && token()) syncNow(); });
    }
    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', boot);
})();

