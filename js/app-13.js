/* Tools merge (Billy Dec 11 2026) — merged, not rebuilt.
   1) Legacy brain keys migrate out of plaintext localStorage into the
      AgentFS AES-GCM vault (Operator connectors/brain.env + per-seat
      connectors/brain.env); plaintext is deleted only after a decrypt
      round-trip verifies, and only on the IndexedDB backend whose
      non-extractable master key persists. Values load into memory for
      provider calls; names only in UI/export/prompts/logs.
   2) Calendar scheduler runner: appState.recurring duties actually
      fire (every Nm/Nh/Nd, daily HH:MM, weekly day HH:MM), exactly
      once per occurrence, single-tab + license gated, never silently
      retrying blocked work. Daemon queue is pulled/acked when paired.
   3) API tool adapters (DeepSeek/Grok/Gemini) run server-side in the
      local daemon behind the Operator approval gate + redactor
      (DeepSeek consult: official APIs, never browser sessions). This
      panel is the gate surface: request -> Operator approve/deny ->
      single-use call. No key ever enters this page for tool calls. */
(function () {
    'use strict';
    var SECRET_PATTERNS = [
        /sk-[A-Za-z0-9_-]{16,}/, /nvapi-[A-Za-z0-9_-]{10,}/, /AIza[A-Za-z0-9_-]{20,}/,
        /sk_(live|test)_[A-Za-z0-9]{16,}/, /rk_(live|test)_[A-Za-z0-9]{16,}/, /whsec_[A-Za-z0-9]{16,}/,
        /\bAKIA[A-Z0-9]{16}\b/, /\bASIA[A-Z0-9]{16}\b/,
        /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
        /github_pat_[A-Za-z0-9_]{20,}/, /glpat-[A-Za-z0-9_-]{16,}/, /xai-[A-Za-z0-9]{20,}/,
        /gh[pousr]_[A-Za-z0-9]{20,}/, /xox[baprs]-[A-Za-z0-9-]{10,}/,
        /\bIDR(?:-[A-Z0-9]{4}){4}\b/, /\bIDIR-[A-Za-z0-9._-]{12,}/, /\bIDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/,
        /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /Bearer\s+[A-Za-z0-9._-]{20,}/,
        /\b(api[_-]?key|password|passwd|secret|token|authorization|license[_-]?key|access[_-]?key|private[_-]?key)\s*[:=]\s*['"]?[A-Za-z0-9._-]{12,}/i,
        /\b(key|license|auth)\s*[:=]\s*['"][A-Za-z0-9._-]{16,}['"]/i,
        /[a-z][a-z0-9+.-]*:\/\/[^\s\/:@]+:[^\s\/@]{8,}@/i
    ];
    function containsSecret(text) {
        var t = String(text || '');
        return SECRET_PATTERNS.some(function (re) { return re.test(t); });
    }
    function redactText(text) {
        var t = String(text == null ? '' : text);
        SECRET_PATTERNS.forEach(function (re) { t = t.replace(new RegExp(re.source, 'gi'), '[REDACTED-SECRET]'); });
        return t;
    }
    window.__idirectorRedact = redactText;
    window.__idirectorContainsSecret = containsSecret;

    // ---------- truthful engine labels ----------
    // Persisted rosters from older builds carry invented engine names
    // (codex/claude/gpt-4o/r1) no receipt ever evidenced. Label = what
    // resolveBrainFor will actually call + last receipt for the seat.
    var FAKE_ENGINES = /^(codex|claude|gpt-|r1-)/i;
    // Dec 16 brain table primaries (must match the app-03 roster seed).
    var ASSIGNED = {};
    try { var __assign = (window.iDirectorModelAssignment || {}).assignment || {};
        Object.keys(__assign).forEach(function (n) { ASSIGNED[n] = __assign[n].primary; }); } catch (e) {}
    var DEAD_ENGINES = ['mistralai/mistral-large-4-1t-a52b', 'google/gemma-3-12b-it'];
    function migrateFakeEngineLabels() {
        var changed = 0;
        try {
            (appState.teammates || []).forEach(function (m) {
                if (m.model && (FAKE_ENGINES.test(m.model) || DEAD_ENGINES.indexOf(m.model) !== -1)) {
                    m.model = ASSIGNED[m.name] || 'gemini-3.5-flash-lite'; changed++;
                }
            });
        } catch (e) {}
        return changed;
    }
    function lastReceiptFor(seat) {
        try {
            var ledger = JSON.parse(localStorage.getItem('idirector-brain-receipts-v1') || '[]');
            for (var i = ledger.length - 1; i >= 0; i--) if (ledger[i].seat === seat) return ledger[i];
        } catch (e) {}
        return null;
    }
    // One label law: never stack provider on a model that already
    // carries a vendor prefix (nvidia/nvidia/..., gemini/gemini-...).
    function providerModelLabel(provider, model) {
        provider = String(provider || '').trim().toLowerCase();
        model = String(model || '').trim();
        if (!model) return provider;
        var m = model;
        while (provider && m.toLowerCase().indexOf(provider + '/') === 0) m = m.slice(provider.length + 1);
        if (provider && m.toLowerCase().indexOf(provider + '-') === 0) return model;
        return provider ? provider + ' · ' + m : m;
    }
    window.providerModelLabel = providerModelLabel;
    function engineLabelFor(member) {
        if (!member) return '';
        var plain = (window.iDirectorModelAssignment || {}).plainBrainLabel;
        var resolved = null;
        try { resolved = (typeof resolveBrainFor === 'function') ? resolveBrainFor(member.name) : null; } catch (e) {}
        if (resolved && resolved.key) return plain ? plain(resolved.model) : 'Team brain';
        if (ASSIGNED[member.name]) return 'NVIDIA brain';
        return plain ? plain(member.model) : 'Team brain';
    }
    window.engineLabelFor = engineLabelFor;
    window.migrateFakeEngineLabels = migrateFakeEngineLabels;

    // ---------- legacy brain-key vault migration ----------
    var LEGACY = [
        { ls: 'idirector-brain-v1', name: 'GEMINI_API_KEY', seat: 'Operator' },
        { ls: 'idirector-metamuse-v1', name: 'METAMUSE_API_KEY', seat: 'Operator' },
        { ls: 'idirector-nvidia-v1', name: 'NVIDIA_API_KEY', seat: 'Operator' },
        { ls: 'idirector-license-v1', name: 'LICENSE_KEY', seat: 'Operator', license: true }
    ];
    var vaultCache = {}; // name/seat -> value, memory only
    var vaultQueue = Promise.resolve();
    var sessionDirty = {}; // names saved/cleared this session win boot races
    var sessionOnly = {}; // slots held in memory only (non-durable backend)
    function queueVault(fn) {
        var run = vaultQueue.then(fn, fn);
        vaultQueue = run.then(function () {}, function () {});
        return run;
    }
    var VAULT_NAMES = { GEMINI_API_KEY: 1, NVIDIA_API_KEY: 1,
        METAMUSE_API_KEY: 1, BRAIN_API_KEY: 1, LICENSE_KEY: 1 };
    var migrationReport = { migrated: [], keptPlaintext: [], at: null };
    function lsRecord(ls) {
        try { var r = JSON.parse(localStorage.getItem(ls) || 'null');
            return (r && typeof r === 'object' && !Array.isArray(r)) ? r : null; }
        catch (e) { return null; }
    }
    function licenseKeyShape(key) {
        return /^IDR-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}){3}$/.test(key) ||
            /^IDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key);
    }
    function writeScrubbedRecord(ls, rec) {
        // Masked metadata only: never a key value. Verified by read-back
        // before any caller may claim the plaintext copy is gone.
        if (rec.key) throw new Error('refusing to write a plaintext key record');
        localStorage.setItem(ls, JSON.stringify(rec));
        var back = lsRecord(ls);
        if (!back || back.key) throw new Error('scrubbed record read-back mismatch');
    }
    function isClearedRecord(rec) {
        // Clear writes {key:'', model/provider...} with no keyInVault
        // (brain/teammate) or {deactivated:true} (license): a tombstone
        // that must win over any vault copy a failed clear left behind.
        return !!rec && !rec.key && !rec.keyInVault &&
            (!!rec.deactivated || 'model' in rec || 'provider' in rec);
    }
    async function clearDurableSecret(seat, name) {
        try {
            if (AgentFS.backend() === 'indexeddb') {
                await AgentFS.setSecret(seat, 'connectors/brain.env', name, '');
                if (await AgentFS.brainVaultRead(seat, 'connectors/brain.env', name)) {
                    throw new Error('vault clear not verified');
                }
            }
        } catch (e) { /* loading stays fail-closed either way */ }
        delete vaultCache[(name === 'BRAIN_API_KEY' && seat ? seat + ':' : '') + name];
        delete sessionOnly[(name === 'BRAIN_API_KEY' && seat ? seat + ':' : '') + name];
    }
    // Migration and load run on the same queue as set/clear, so a save or
    // clear typed during boot can never be overwritten or resurrected by
    // a legacy plaintext copy read moments earlier. Values are never
    // logged; the report carries names only.
    async function migrateLegacyBrainKeys() { return queueVault(migrateLegacyBrainKeysNow); }
    async function migrateLegacyBrainKeysNow() {
        migrationReport = { migrated: [], keptPlaintext: [], at: null };
        if (!window.AgentFS || !AgentFS.brainVaultRead || !AgentFS.setSecret) {
            LEGACY.forEach(function (item) {
                var rec = lsRecord(item.ls);
                if (rec && rec.key) migrationReport.keptPlaintext.push(item.name + ' (vault unavailable; plaintext left untouched)');
            });
            var tb0 = lsRecord('idirector-teammate-brains-v1');
            if (tb0) Object.keys(tb0).forEach(function (seat) {
                if (tb0[seat] && tb0[seat].key) migrationReport.keptPlaintext.push(seat + ':BRAIN_API_KEY (vault unavailable; plaintext left untouched)');
            });
            migrationReport.at = new Date().toISOString();
            return migrationReport;
        }
        await AgentFS.ready;
        var durable = AgentFS.backend() === 'indexeddb';
        for (var i = 0; i < LEGACY.length; i++) {
            var item = LEGACY[i];
            var parsed = lsRecord(item.ls);
            if (!parsed || !parsed.key || parsed.deactivated || sessionDirty[item.name]) continue;
            if (item.license && !licenseKeyShape(String(parsed.key))) {
                migrationReport.keptPlaintext.push(item.name + ' (stored key shape not recognized; left untouched)');
                continue;
            }
            if (!durable) {
                // Session memory only; the plaintext record is the only
                // durable copy, so it is preserved verbatim, never
                // rewritten and never deleted on a non-durable backend.
                vaultCache[item.name] = parsed.key;
                sessionOnly[item.name] = true;
                migrationReport.keptPlaintext.push(item.name + ' (localStorage fallback backend: master key does not persist)');
                continue;
            }
            try {
                await AgentFS.setSecret(item.seat, 'connectors/brain.env', item.name, parsed.key);
                var back = await AgentFS.brainVaultRead(item.seat, 'connectors/brain.env', item.name);
                if (back !== parsed.key) throw new Error('vault round-trip mismatch');
                vaultCache[item.name] = parsed.key;
                delete sessionOnly[item.name];
                // Plaintext dies only after verified ciphertext exists.
                var kept = Object.assign({}, parsed); delete kept.key;
                kept.key = ''; kept.keyInVault = item.name;
                writeScrubbedRecord(item.ls, kept);
                migrationReport.migrated.push(item.name);
            } catch (e) {
                migrationReport.keptPlaintext.push(item.name + ' (' + redactText(e.message) + ')');
            }
        }
        // Per-seat own keys: idirector-teammate-brains-v1 {name:{key,model,provider}}
        try {
            var tb = lsRecord('idirector-teammate-brains-v1');
            if (tb) {
                var changed = false, keptSeats = false, pending = [];
                for (var seat in tb) {
                    var entry = tb[seat];
                    if (!entry || typeof entry !== 'object') continue;
                    if (entry.provider === 'deepseek' || String(entry.model || '').indexOf('deepseek/') === 0) {
                        // Removed provider: scrub, never vault its key.
                        if (entry.key) { tb[seat] = { key: '', model: '', provider: '' }; changed = true; }
                        continue;
                    }
                    if (!entry.key) continue;
                    if (sessionDirty[seat + ':BRAIN_API_KEY']) { keptSeats = true; continue; }
                    if (!durable) {
                        vaultCache[seat + ':BRAIN_API_KEY'] = entry.key;
                        sessionOnly[seat + ':BRAIN_API_KEY'] = true;
                        keptSeats = true;
                        migrationReport.keptPlaintext.push(seat + ':BRAIN_API_KEY (localStorage fallback backend: master key does not persist)');
                        continue;
                    }
                    try {
                        await AgentFS.setSecret(seat, 'connectors/brain.env', 'BRAIN_API_KEY', entry.key);
                        var back2 = await AgentFS.brainVaultRead(seat, 'connectors/brain.env', 'BRAIN_API_KEY');
                        if (back2 !== entry.key) throw new Error('vault round-trip mismatch for ' + seat);
                        vaultCache[seat + ':BRAIN_API_KEY'] = entry.key;
                        delete sessionOnly[seat + ':BRAIN_API_KEY'];
                        entry.key = ''; entry.keyInVault = 'BRAIN_API_KEY';
                        changed = true; pending.push(seat + ':BRAIN_API_KEY');
                    } catch (e3) {
                        keptSeats = true;
                        migrationReport.keptPlaintext.push(seat + ':BRAIN_API_KEY (' + redactText(e3.message) + ')');
                    }
                }
                var remainingPlaintext = Object.keys(tb).some(function (s) { return tb[s] && tb[s].key; });
                if (changed && !keptSeats && !remainingPlaintext) {
                    try {
                        localStorage.setItem('idirector-teammate-brains-v1', JSON.stringify(tb));
                        var tbBack = lsRecord('idirector-teammate-brains-v1');
                        if (!tbBack || Object.keys(tbBack).some(function (s) { return tbBack[s] && tbBack[s].key; })) {
                            throw new Error('teammate record read-back mismatch');
                        }
                        pending.forEach(function (p) { migrationReport.migrated.push(p); });
                    } catch (e4) {
                        pending.forEach(function (p) {
                            migrationReport.keptPlaintext.push(p + ' (' + redactText(e4.message) + ')');
                        });
                    }
                } else if (pending.length) {
                    // Withhold the whole-record write: rewriting it would
                    // re-write a kept seat's plaintext. The legacy record
                    // stays untouched; verified vault copies retry the
                    // scrub next boot. Nothing is claimed migrated.
                    pending.forEach(function (p) {
                        migrationReport.keptPlaintext.push(p + ' (vaulted; plaintext copy kept until every seat migrates)');
                    });
                }
            }
        } catch (e) {
            migrationReport.keptPlaintext.push('teammate-brains (' + redactText(e.message) + ')');
        }
        migrationReport.at = new Date().toISOString();
        return migrationReport;
    }
    /* Brain config readers consult memory cache first, then legacy LS,
       so calls keep working after plaintext deletion. */
    function vaultKey(name, seat) {
        return vaultCache[(seat ? seat + ':' : '') + name] || vaultCache[name] || '';
    }
    async function loadVaultKeys() { return queueVault(loadVaultKeysNow); }
    async function loadVaultKeysNow() {
        if (!window.AgentFS || !AgentFS.brainVaultRead) return;
        await AgentFS.ready;
        for (var i = 0; i < LEGACY.length; i++) {
            var item = LEGACY[i];
            if (sessionDirty[item.name]) continue;
            var rec = lsRecord(item.ls);
            if (isClearedRecord(rec)) { await clearDurableSecret(item.seat, item.name); continue; }
            try {
                var v = await AgentFS.brainVaultRead(item.seat, 'connectors/brain.env', item.name);
                if (v && (!item.license || licenseKeyShape(v))) vaultCache[item.name] = v;
                else if (v && item.license) delete vaultCache[item.name];
            } catch (e) {}
            // Heal a missing masked license marker from a verified vault
            // copy (e.g. marker write failed after activation vaulting).
            // A tombstone above already returned, so a deactivated
            // license can never heal back.
            if (item.license && !rec && vaultCache[item.name]) {
                try {
                    writeScrubbedRecord(item.ls, { key: '', keyInVault: 'LICENSE_KEY',
                        edition: 'studio-command', term: 'perpetual',
                        activatedAt: new Date().toISOString() });
                } catch (e) {}
            }
        }
        try {
            var tb = lsRecord('idirector-teammate-brains-v1');
            var seats = AgentFS.seats();
            for (var s = 0; s < seats.length; s++) {
                if (sessionDirty[seats[s] + ':BRAIN_API_KEY']) continue;
                var entry = tb ? tb[seats[s]] : null;
                if (isClearedRecord(entry)) { await clearDurableSecret(seats[s], 'BRAIN_API_KEY'); continue; }
                try {
                    var v2 = await AgentFS.brainVaultRead(seats[s], 'connectors/brain.env', 'BRAIN_API_KEY');
                    if (v2) vaultCache[seats[s] + ':BRAIN_API_KEY'] = v2;
                } catch (e) {}
            }
        } catch (e) {}
    }
    function cacheSlot(name, seat) {
        return (seat && name === 'BRAIN_API_KEY') ? seat + ':' + name : name;
    }
    async function setVaultKey(name, seat, value) {
        // Save-time vaulting organ: verified ciphertext on the durable
        // backend, session-memory-only (labelled) otherwise. Never
        // writes plaintext localStorage, never fakes a save.
        if (!VAULT_NAMES[name]) throw new Error('vault name not allowed');
        value = String(value || '').trim();
        if (!value) throw new Error('vault value empty');
        return queueVault(async function () {
            if (!window.AgentFS || !AgentFS.setSecret || !AgentFS.brainVaultRead) {
                throw new Error('vault-unavailable');
            }
            await AgentFS.ready;
            var durable = AgentFS.backend() === 'indexeddb';
            if (durable) {
                await AgentFS.setSecret(seat || 'Operator', 'connectors/brain.env', name, value);
                var back = await AgentFS.brainVaultRead(seat || 'Operator', 'connectors/brain.env', name);
                if (back !== value) throw new Error('vault round-trip mismatch');
            }
            vaultCache[cacheSlot(name, seat)] = value;
            sessionDirty[cacheSlot(name, seat)] = true;
            if (durable) delete sessionOnly[cacheSlot(name, seat)];
            else sessionOnly[cacheSlot(name, seat)] = true;
            return { stored: durable ? 'vault' : 'session', durable: durable };
        });
    }
    async function clearVaultKey(name, seat) {
        // Fail-closed: a clear that cannot be verified against the
        // durable vault throws, so callers keep the typed input and
        // never claim "removed" for a key that would resurrect on the
        // next load. A session-only slot has no durable copy to clear.
        return queueVault(async function () {
            var slot = cacheSlot(name, seat);
            if (!window.AgentFS || !AgentFS.setSecret || !AgentFS.brainVaultRead) {
                if (!sessionOnly[slot]) throw new Error('vault-unavailable');
            } else {
                await AgentFS.ready;
                if (AgentFS.backend() === 'indexeddb') {
                    await AgentFS.setSecret(seat || 'Operator', 'connectors/brain.env', name, '');
                    var back = await AgentFS.brainVaultRead(seat || 'Operator', 'connectors/brain.env', name);
                    if (back) throw new Error('vault clear not verified');
                } else if (!sessionOnly[slot]) {
                    throw new Error('vault-unavailable');
                }
            }
            delete vaultCache[slot];
            delete sessionOnly[slot];
            sessionDirty[slot] = true;
            return true;
        });
    }
    window.BrainVault = { migrate: migrateLegacyBrainKeys, load: loadVaultKeys, key: vaultKey,
        set: setVaultKey, clear: clearVaultKey,
        durable: function (name, seat) { var slot = cacheSlot(name, seat); return !!vaultCache[slot] && !sessionOnly[slot]; },
        report: function () { return migrationReport; } };

    // ---------- calendar scheduler runner ----------
    var DAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    function parseSchedule(spec) {
        var s = String(spec || '').trim().toLowerCase(), m;
        m = s.match(/^every\s+(\d+)\s*(m|min|mins|minutes?|h|hours?|d|days?)$/);
        if (m && Number(m[1]) > 0) return { kind: 'interval', everyMs: Number(m[1]) * (/^m/.test(m[2]) ? 60000 : /^h/.test(m[2]) ? 3600000 : 86400000) };
        m = s.match(/^daily\s+(\d{1,2}):(\d{2})$/);
        if (m && Number(m[1]) < 24 && Number(m[2]) < 60) return { kind: 'daily', hh: Number(m[1]), mm: Number(m[2]) };
        m = s.match(/^(?:weekly|every)\s+(sun|mon|tue|wed|thu|fri|sat)\w*\s+(?:at\s+)?(\d{1,2}):(\d{2})$/);
        if (m && Number(m[2]) < 24 && Number(m[3]) < 60) return { kind: 'weekly', day: DAYS[m[1]], hh: Number(m[2]), mm: Number(m[3]) };
        return null;
    }
    function lastOccurrence(sched, now, firstSeen) {
        if (!sched) return null;
        if (sched.kind === 'interval') {
            var anchor = firstSeen || now;
            if (now < anchor + sched.everyMs) return null;
            return anchor + Math.floor((now - anchor) / sched.everyMs) * sched.everyMs;
        }
        var d = new Date(now);
        var cand = new Date(d.getFullYear(), d.getMonth(), d.getDate(), sched.hh, sched.mm, 0, 0);
        if (sched.kind === 'daily') {
            if (cand.getTime() > now) cand.setDate(cand.getDate() - 1);
            return cand.getTime();
        }
        cand.setDate(cand.getDate() - ((d.getDay() - sched.day + 7) % 7));
        if (cand.getTime() > now) cand.setDate(cand.getDate() - 7);
        return cand.getTime();
    }
    function readOnlyTab() {
        try { return !!document.querySelector('[data-idirector-readonly="1"]') ||
            /READ-ONLY/.test((document.getElementById('single-tab-banner') || {}).textContent || ''); }
        catch (e) { return false; }
    }
    function calendarTick(now) {
        now = now || Date.now();
        var fired = [];
        if (typeof appState === 'undefined' || !Array.isArray(appState.recurring)) return fired;
        if (readOnlyTab()) return fired;
        appState.recurring.forEach(function (rec) {
            if (!rec || rec.status === 'paused' || rec.status === 'done') return;
            var sched = parseSchedule(rec.schedule);
            if (!sched) { rec.scheduleError = 'unparseable schedule: ' + rec.schedule; return; }
            if (!rec.firstSeen) rec.firstSeen = now;
            var occ = lastOccurrence(sched, now, rec.firstSeen);
            if (!occ || occ <= (rec.lastFired || 0)) return;
            var occKey = rec.id + '@' + occ;
            if ((appState.tasks || []).some(function (t) { return t.occurrenceKey === occKey; })) { rec.lastFired = occ; return; }
            if (typeof licenseCanDispatch === 'function' && !licenseCanDispatch()) {
                rec.scheduleError = 'due ' + new Date(occ).toISOString() + ' held: demo dispatch limit';
                return; // held visibly, not silently dropped or retried
            }
            rec.lastFired = occ; rec.nextDue = null; delete rec.scheduleError;
            var assignee = rec.assignee || 'Operator';
            var task = window.iDirector.createDispatch(rec.title, rec.prompt || rec.title, assignee, rec.skill || '');
            task.occurrenceKey = occKey; task.calendarDueAt = new Date(occ).toISOString();
            fired.push({ occurrenceKey: occKey, title: rec.title, assignee: assignee, taskId: task.id });
            if (typeof logActivity === 'function') logActivity('Calendar duty fired: "' + rec.title + '" -> ' + assignee + ' (occurrence ' + occKey + ').', 'info');
            if (window.iDirector && window.iDirector.runDispatch) {
                Promise.resolve(window.iDirector.runDispatch(task.id)).catch(function () {});
            }
        });
        if (fired.length && typeof renderRecurring === 'function') renderRecurring();
        return fired;
    }
    window.CalendarRunner = { parseSchedule: parseSchedule, lastOccurrence: lastOccurrence, tick: calendarTick };

    // ---------- API tool gate panel (daemon adapters) ----------
    function pageAllowsLocalBridge() {
        try {
            var h = String(location.hostname || '').toLowerCase();
            return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1' || h === '';
        } catch (e) { return false; }
    }
    function daemonBase() {
        // Loopback only: the pairing token never leaves this computer.
        // Public origins never probe a local helper.
        if (!pageAllowsLocalBridge()) return null;
        try {
            var stored = (localStorage.getItem('idirector-daemon-url') || 'http://127.0.0.1:7331').replace(/\/+$/, '');
            var p = new URL(stored);
            var local = (p.protocol === 'http:' || p.protocol === 'https:') &&
                (p.hostname === '127.0.0.1' || p.hostname === 'localhost' || p.hostname === '::1' || p.hostname === '[::1]');
            return local ? stored : null;
        } catch (e) { return 'http://127.0.0.1:7331'; }
    }
    function daemonToken() { try { return sessionStorage.getItem('idirector-daemon-token') || ''; } catch (e) { return ''; } }
    async function daemonApi(method, path, body) {
        if (!daemonBase()) {
            throw new Error('That helper address is not on this computer, so nothing was sent there. Use the local helper address (127.0.0.1 or localhost).');
        }
        var headers = { 'Content-Type': 'application/json' };
        if (daemonToken()) headers['Authorization'] = 'Bearer ' + daemonToken();
        var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
        var r;
        try {
            r = await fetch(daemonBase() + path, { method: method, headers: headers,
                signal: ctrl ? ctrl.signal : undefined,
                body: body === undefined ? undefined : JSON.stringify(body) });
        } catch (e) {
            throw new Error('The helper on this computer is not answering — start it and pair first. Nothing was sent anywhere else.');
        } finally { if (timer) clearTimeout(timer); }
        var json = null;
        try { json = await r.json(); } catch (e) {}
        if (!r.ok) throw new Error('The helper on this computer stopped that step. Nothing was lost.');
        return json;
    }
    var pendingApproval = null;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    var toolPanelNode = null;
    var agentFsObserver = null;
    var agentFsObservedHost = null;
    function renderContractPanel(host) {
        if (!host) return;
        var routing = window.iDirectorMasterRouting;
        if (!routing || !routing.contracts || !routing.contractFor) return;
        var rows = Object.keys(routing.contracts).map(function (n) {
            try {
                var c = routing.contractFor(n) || routing.contracts[n];
                return '<div data-seat-contract="' + esc(n) + '" class="text-[11px] text-slate-300 py-1 border-b border-slate-800"><span class="font-semibold text-white">' + esc(n) + ' contract</span> · ' + esc(c.role) +
                    ' · NVIDIA brain first → backup NVIDIA brain → Gemini backup → own key last' +
                    ' · verifier ' + esc(c.verifier) + '<br><span class="text-slate-400">Skills: ' + esc((c.skills || []).join(', ')) +
                    '<br>Focus: ' + esc((c.focus || []).join(', ')) + ' · Stop: ' + esc(c.stop) + '</span></div>';
            } catch (e) {
                return '<div data-seat-contract="' + esc(n) + '" class="text-[11px] text-red-300 py-1 border-b border-slate-800"><span class="font-semibold text-white">' + esc(n) + ' contract</span> · could not render this contract — other seats below are unaffected.</div>';
            }
        }).join('');
        var html = '<p class="text-xs font-semibold text-white mb-1">Seat contracts (7) — Assistant, Operator + 5 builders · role, models, skills, verifier, stop rule</p>' + rows;
        var panel = document.getElementById('seat-contracts-panel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'seat-contracts-panel';
            panel.className = 'bg-slate-900 border border-slate-800 rounded-xl p-3 mt-3';
        }
        if (panel._contractsSig !== html) { panel.innerHTML = html; panel._contractsSig = html; }
        if (panel.parentNode !== host) host.insertBefore(panel, host.firstChild);
    }
    function renderToolPanel() {
        var host = document.getElementById('agentfs-body');
        if (!host) return;
        // Contracts live in their own host outside the AgentFS rerender
        // body, so file rerenders can never wipe them.
        renderContractPanel(document.getElementById('seat-contracts-host') || host);
        if (document.getElementById('apitools-panel')) return;
        if (toolPanelNode) { host.appendChild(toolPanelNode); return; }
        var panel = document.createElement('div');
        panel.id = 'apitools-panel';
        panel.className = 'bg-slate-900 border border-slate-800 rounded-xl p-3 mt-3';
        panel.innerHTML =
            '<p class="text-xs font-semibold text-white mb-1">API tools — Gemini backup (Operator-gated)</p>' +
            '<p class="text-[11px] text-slate-400 mb-2">Runs through the helper on this computer. ' +
            'Keys never enter this page. ' +
            'Every call needs Operator approval and is screened before it runs.</p>' +
            '<div class="flex flex-wrap gap-2 mb-2">' +
            '<select id="apitool-provider" class="bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-[11px] text-slate-200">' +
            '<option value="gemini">Gemini backup</option></select>' +
            '<input data-dev-only="1" id="apitool-model" class="bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-[11px] text-slate-200" placeholder="Leave blank for the team brain">' +
            '<button onclick="ApiTools.request()" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Request Operator approval</button>' +
            '<button onclick="ApiTools.status()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">Tool status</button></div>' +
            '<textarea id="apitool-prompt" rows="3" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200" placeholder="Structured-JSON prompt for the tool. No secrets — the redactor blocks secret-shaped text."></textarea>' +
            '<div id="apitool-gate" class="mt-2"></div>' +
            '<pre id="apitool-out" class="text-[11px] text-slate-300 bg-slate-950/60 p-3 rounded-lg border border-slate-800 overflow-auto max-h-64 whitespace-pre-wrap font-mono mt-2"></pre>';
        toolPanelNode = panel;
        host.appendChild(panel);
    }
    function watchAgentFsHost() {
        var host = document.getElementById('agentfs-body');
        if (!host) return false;
        try { renderToolPanel(); } catch (e) { /* one bad render must not kill the watch */ }
        if (typeof MutationObserver !== 'undefined' && agentFsObservedHost !== host) {
            if (agentFsObserver) agentFsObserver.disconnect();
            agentFsObservedHost = host;
            agentFsObserver = new MutationObserver(function () {
                if (!document.getElementById('seat-contracts-panel') ||
                        !document.getElementById('apitools-panel')) renderToolPanel();
            });
            agentFsObserver.observe(host, { childList: true });
        }
        return true;
    }
    function toolOut(obj) {
        var el = document.getElementById('apitool-out');
        if (el) el.textContent = redactText(typeof obj === 'string' ? obj : JSON.stringify(obj, null, 1));
    }
    window.ApiTools = {
        status: async function () {
            try { toolOut(await daemonApi('GET', '/v1/tools')); }
            catch (e) { toolOut(e.message); }
        },
        request: async function () {
            var provider = document.getElementById('apitool-provider').value;
            var model = document.getElementById('apitool-model').value.trim() || undefined;
            var prompt = document.getElementById('apitool-prompt').value;
            if (containsSecret(prompt)) { toolOut({ ok: false, decision: 'denied_by_redaction', error: 'secret-shaped prompt blocked in browser before daemon' }); return; }
            try {
                var res = await daemonApi('POST', '/v1/tools/approvals', { provider: provider, model: model, prompt: prompt, seat: 'Operator' });
                pendingApproval = res.approval;
                var gate = document.getElementById('apitool-gate');
                gate.innerHTML = '<p class="text-[11px] text-amber-300 mb-1">Operator gate: approve ' +
                    esc((window.iDirectorModelAssignment||{}).plainBrainLabel ? window.iDirectorModelAssignment.plainBrainLabel(pendingApproval.model) : 'Team brain') +
                    ' · ' + (pendingApproval.promptChars || 0) + ' chars · sha256 ' +
                    esc(String(pendingApproval.promptSha256 || 'not recorded').slice(0, 16)) + '…</p>' +
                    '<div class="flex gap-2"><button onclick="ApiTools.decide(true)" class="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Operator approve + call</button>' +
                    '<button onclick="ApiTools.decide(false)" class="bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Deny</button></div>';
                toolOut({ pendingApproval: pendingApproval });
            } catch (e) { toolOut(e.message); }
        },
        decide: async function (approved) {
            if (!pendingApproval) return;
            var appr = pendingApproval; pendingApproval = null;
            document.getElementById('apitool-gate').innerHTML = '';
            try {
                await daemonApi('POST', '/v1/tools/approvals/' + encodeURIComponent(appr.id) + '/' + (approved ? 'approve' : 'deny'), { by: 'Operator' });
                if (!approved) { toolOut({ ok: false, decision: 'denied_by_approval', approval_id: appr.id }); return; }
                var prompt = document.getElementById('apitool-prompt').value;
                toolOut(await daemonApi('POST', '/v1/tools/' + appr.provider + '/call',
                    { model: appr.model, prompt: prompt, seat: 'Operator', approvalId: appr.id }));
            } catch (e) { toolOut('That tool call did not finish. Nothing was lost — check the helper on this computer is running and paired, then try again.'); }
        },
        /* Programmatic path for Finn/Operator dispatches: same gate,
           approval still required (returns denied_by_approval + id). */
        call: function (provider, prompt, opts) {
            opts = opts || {};
            if (containsSecret(prompt)) return Promise.resolve({ ok: false, provider: provider, decision: 'denied_by_redaction', content: null });
            return daemonApi('POST', '/v1/tools/' + provider + '/call',
                { model: opts.model, prompt: prompt, seat: opts.seat || 'Operator', approvalId: opts.approvalId });
        }
    };

    function boot() {
        migrateFakeEngineLabels();
        /* Bounded Checking: a hung vault load (IndexedDB blocked)
           must not pin every status word on Checking forever. After
           8s the banner settles from the signals that exist; if the
           vault settles late, the .then below upgrades in place. */
        setTimeout(function () {
            if (!window.__vaultKeysLoaded) {
                window.__vaultKeysLoaded = true;
                window.__vaultKeysTimedOut = true;
                try { if (window.__updateBrainBadge) window.__updateBrainBadge(); } catch (e) {}
                try { if (window.__refreshHomeTruth) window.__refreshHomeTruth(); } catch (e) {}
                try { if (window.__refreshLicenseUI) window.__refreshLicenseUI(); } catch (e) {}
            }
        }, 8000);
        loadVaultKeys().then(migrateLegacyBrainKeys).then(function (rep) {
            window.__vaultKeysLoaded = true;
            try { if (window.__updateBrainBadge) window.__updateBrainBadge(); } catch (e) {}
            try { if (window.__refreshHomeTruth) window.__refreshHomeTruth(); } catch (e) {}
            try { if (window.__refreshLicenseUI) window.__refreshLicenseUI(); } catch (e) {}
            if (rep.migrated.length && typeof logActivity === 'function') {
                logActivity('Keys vaulted (names only): ' + rep.migrated.join(', ') + '. Plaintext localStorage copies deleted after verified round-trip.', 'success');
            }
            try { if (typeof loadBrainConfig === 'function') loadBrainConfig(); } catch (e) {}
            try { if (typeof renderTeamRoster === 'function') renderTeamRoster(); } catch (e) {}
        }).catch(function () { window.__vaultKeysLoaded = true; try { if (window.__updateBrainBadge) window.__updateBrainBadge(); } catch (e) {} try { if (window.__refreshHomeTruth) window.__refreshHomeTruth(); } catch (e) {} try { if (typeof loadBrainConfig === 'function') loadBrainConfig(); } catch (e) {} });
        calendarTick();
        setInterval(function () { try { calendarTick(); } catch (e) {} }, 30000);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) calendarTick(); });
        // Agent Files rerenders its body; keep contracts/tools visible
        // after every rerender instead of only during the first boot.
        watchAgentFsHost();
        setInterval(watchAgentFsHost, 1000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();

