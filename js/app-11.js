/* AgentFS — per-seat agent filesystem (Billy, Dec 11 2026).
   Every seat owns ~/.mote/: SOUL.md + BODY.md (ride in every request,
   BODY top 4,000 chars), CONTRACT.md (the seat contract, seeded
   from the one contract source), users/<id>.md (when that person writes),
   skills/<name>/SKILL.md (catalog first, full text only when issued)
   + skills/<name>/.env (secret, never shown to the model, never in
   git/export), calendar/<name>.md, mcp.json, connectors/<name>.env
   (secret), config.json (21 settings), sessions/ (JSONL transcripts).
   Copy the folder and you have copied the agent — minus secrets,
   which never leave the vault. Storage: IndexedDB (transactional,
   origin quota; localStorage is ~5MiB strings-only and already holds
   app state/keys), localStorage fallback only if IndexedDB is absent.
   Secrets: AES-GCM ciphertext under a non-extractable WebCrypto key
   kept in IndexedDB; only secret NAMES are ever listed. No secret
   value enters a prompt, an export, a session log, or the DOM. */
(function () {
    'use strict';
    var DB_NAME = 'idirector-agentfs-v1';
    var LS_FALLBACK = 'idirector-agentfs-fallback-v1';
    var MIGRATION_KEY = 'idirector-agentfs-migration-v1';
    var cache = {};            // 'seat/path' -> content (non-secret only)
    var secretMeta = {};       // 'seat/path' -> {names:[], updatedAt}
    var backend = 'indexeddb';
    var dbPromise = null;
    var readyResolve;
    var ready = new Promise(function (r) { readyResolve = r; });
    var selectedSeat = 'Finn';
    var selectedPath = 'SOUL.md';

    function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'seat'; }
    function seatSlug(name) { return slug(name); }
    function key(seat, path) { return seatSlug(seat) + '/' + path; }
    function isSecretPath(path) { return /(^|\/)([^/]*\.env(\.[^/]+)?|\.envrc|id_rsa|id_ed25519|[^/]+\.(pem|key|p12|pfx))$/i.test(path) && !/\.(example|sample|template)$/i.test(path); }
    function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    var storageError = '';
    var lastLocalHealth = null; // null = not checked yet; never assumed
    function plainStorageError() {
        return 'This browser would not save teammate files (storage is full or blocked), so the latest change is only on screen and will not survive a reload. Free up space or allow site storage, then save again.';
    }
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
    function redact(text) {
        var t = String(text == null ? '' : text);
        SECRET_PATTERNS.forEach(function (re) { t = t.replace(new RegExp(re.source, 'gi'), '[REDACTED-SECRET]'); });
        return t;
    }
    function validPath(path) {
        return typeof path === 'string' && path.length > 0 && path.length < 240 &&
            !/^\//.test(path) && !/(^|\/)\.\.(\/|$)/.test(path) && !/[\0\\]/.test(path);
    }

    // ---------- storage layer ----------
    function openDb() {
        if (dbPromise) return dbPromise;
        dbPromise = new Promise(function (resolve, reject) {
            if (typeof indexedDB === 'undefined') { reject(new Error('no indexeddb')); return; }
            var req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = function () {
                var db = req.result;
                if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'key' });
                if (!db.objectStoreNames.contains('secrets')) db.createObjectStore('secrets', { keyPath: 'key' });
                if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys', { keyPath: 'id' });
            };
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error); };
            req.onblocked = function () { reject(new Error('storage blocked by another tab')); };
        });
        return dbPromise;
    }
    function idb(store, mode, fn) {
        return openDb().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(store, mode);
                var out;
                try { out = fn(tx.objectStore(store)); } catch (e) { reject(e); return; }
                tx.oncomplete = function () { resolve(out && out._value !== undefined ? out._value : out); };
                tx.onerror = function () { reject(tx.error); };
                tx.onabort = function () { reject(tx.error || new Error('idb abort')); };
            });
        });
    }
    function idbGet(store, k) {
        return openDb().then(function (db) {
            return new Promise(function (resolve, reject) {
                var r = db.transaction(store, 'readonly').objectStore(store).get(k);
                r.onsuccess = function () { resolve(r.result || null); };
                r.onerror = function () { reject(r.error); };
            });
        });
    }
    function idbAll(store) {
        return openDb().then(function (db) {
            return new Promise(function (resolve, reject) {
                var r = db.transaction(store, 'readonly').objectStore(store).getAll();
                r.onsuccess = function () { resolve(r.result || []); };
                r.onerror = function () { reject(r.error); };
            });
        });
    }
    function lsLoad() {
        try { return JSON.parse(localStorage.getItem(LS_FALLBACK) || '{"files":{},"secrets":{}}'); }
        catch (e) { return { files: {}, secrets: {} }; }
    }
    function lsSave(data) {
        try { localStorage.setItem(LS_FALLBACK, JSON.stringify(data)); }
        catch (e) { storageError = plainStorageError(); throw new Error(storageError); }
    }

    function persistFile(k, content) {
        // Choke point for every non-secret file write (seeds, sessions,
        // BODY, chat import, write): secret paths never persist as
        // files, and secret-shaped text is redacted before it rests.
        // write() refuses earlier with a plainer message.
        if (isSecretPath(k.slice(k.indexOf('/') + 1))) return Promise.reject(new Error('secret file: values live only in the vault, never in a file'));
        content = redact(String(content));
        // Cache only after the durable write is read back and matches.
        // Caching first made an unsaved change look saved on screen and
        // in exports, then vanish on reload (split-brain).
        var rec = { key: k, content: content, bytes: content.length, updatedAt: new Date().toISOString() };
        function cacheAfter() { cache[k] = content; }
        if (backend === 'indexeddb') {
            return idb('files', 'readwrite', function (s) { s.put(rec); })
                .then(function () { return idbGet('files', k); })
                .then(function (back) {
                    if (!back || back.content !== content) throw new Error('read-back mismatch');
                    cacheAfter();
                })
                .catch(function () { backend = 'localstorage'; return persistFile(k, content); });
        }
        var d = lsLoad(); d.files[k] = rec; lsSave(d);
        var backRec = lsFileRecord(lsLoad().files[k]);
        if (!backRec || backRec.content !== content) {
            storageError = plainStorageError();
            return Promise.reject(new Error(storageError));
        }
        cacheAfter();
        return Promise.resolve();
    }
    function persistSecretMeta(k, rec) {
        // Ciphertext NEVER falls back to backup storage: the vault key
        // lives only in the main store, so a fallback ciphertext record
        // would be invisible on the next main-store boot (split-brain)
        // or undecryptable under any later key. Fail loud instead; the
        // caller reports not-saved and nothing is half-stored. Names-only
        // placeholders (no ciphertext) may still use backup storage.
        if (rec.ct && backend !== 'indexeddb') {
            storageError = plainStorageError();
            return Promise.reject(new Error(storageError));
        }
        if (backend === 'indexeddb') {
            return idb('secrets', 'readwrite', function (s) { s.put(rec); })
                .then(function () { secretMeta[k] = { names: rec.names.slice(), updatedAt: rec.updatedAt }; })
                .catch(function () {
                    if (rec.ct) { storageError = plainStorageError(); throw new Error(storageError); }
                    backend = 'localstorage'; return persistSecretMeta(k, rec);
                });
        }
        var d = lsLoad(); d.secrets[k] = rec; lsSave(d);
        secretMeta[k] = { names: rec.names.slice(), updatedAt: rec.updatedAt };
        return Promise.resolve();
    }

    // ---------- secret vault (AES-GCM, non-extractable key) ----------
    var masterKeyPromise = null;
    function masterKey() {
        if (masterKeyPromise) return masterKeyPromise;
        masterKeyPromise = (async function () {
            if (backend === 'indexeddb') {
                var existing = await idbGet('keys', 'master');
                if (existing && existing.key) return existing.key;
                var k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
                await idb('keys', 'readwrite', function (s) { s.put({ id: 'master', key: k }); });
                return k;
            }
            // Backup storage has nowhere durable to keep a vault key. A
            // fresh ephemeral key per load would encrypt secrets that no
            // later load can ever open, so refuse instead of faking it.
            throw new Error('The secret vault needs the main browser store, which is unavailable right now, so no secret was saved or opened. Nothing was changed; try again once site storage is allowed.');
        })();
        return masterKeyPromise;
    }
    function b64(buf) { var s = ''; new Uint8Array(buf).forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s); }
    function unb64(s) { var bin = atob(s); var a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
    async function encryptJson(obj) {
        var k = await masterKey();
        var iv = crypto.getRandomValues(new Uint8Array(12));
        var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
        return { iv: b64(iv), ct: b64(ct) };
    }
    async function decryptJson(rec) {
        if (!rec || !rec.ct) return {};
        var k = await masterKey();
        var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, k, unb64(rec.ct));
        return JSON.parse(new TextDecoder().decode(pt));
    }
    async function getSecretRecord(k) {
        if (backend === 'indexeddb') return idbGet('secrets', k);
        return lsLoad().secrets[k] || null;
    }
    // Director/Operator-only write path. Value is encrypted immediately;
    // it is never rendered, logged, prompted, or exported.
    async function setSecret(seat, path, name, value) {
        if (!isSecretPath(path)) throw new Error('secrets only live in .env paths');
        if (!/^[A-Z][A-Z0-9_]*$/.test(name)) throw new Error('secret name must be UPPER_SNAKE');
        if (backend !== 'indexeddb') {
            throw new Error('The secret vault needs the main browser store, which is unavailable right now, so that secret was not saved and nothing already saved was changed. Allow site storage, then have the Operator issue it again.');
        }
        var k = key(seat, path);
        var rec = await getSecretRecord(k);
        var obj = {};
        if (rec && rec.ct) {
            try { obj = await decryptJson(rec); }
            catch (e) {
                // Never wipe: replacing an unopenable record would erase
                // every other secret in this file. Keep it untouched and
                // say so; re-issue is a deliberate Operator decision.
                throw new Error('That saved secret file could not be opened in this browser, so nothing was changed or erased. The Operator needs to re-issue those secrets deliberately.');
            }
        }
        if (value) obj[name] = String(value); else delete obj[name];
        var enc = await encryptJson(obj);
        var next = { key: k, names: Object.keys(obj).sort(), iv: enc.iv, ct: enc.ct, updatedAt: new Date().toISOString() };
        await persistSecretMeta(k, next);
        return next.names.slice();
    }

    /* Brain-vault read: the ONE value-returning path, for provider
       calls only. Decrypts into memory; never rendered, logged,
       prompted, or exported. Same-origin scripts could call this —
       ciphertext at rest still beats plaintext localStorage, and the
       daemon vault (write-only over HTTP) is the stronger home. */
    async function brainVaultRead(seat, path, name) {
        if (!isSecretPath(path)) throw new Error('secrets only live in .env paths');
        var rec = await getSecretRecord(key(seat, path));
        if (!rec || !rec.ct) return '';
        var obj;
        try { obj = await decryptJson(rec); }
        catch (e) { throw new Error('That saved secret could not be opened in this browser, so it was not used and nothing was changed.'); }
        return obj[name] || '';
    }
    function secretNames(seat, path) {
        var meta = secretMeta[key(seat, path)];
        return meta ? meta.names.slice() : [];
    }

    // ---------- seat seeds (migration: create only what is missing) ----------
    function roleSoul(mate) {
        var lines = [
            '# SOUL — ' + mate.name, '',
            'You are ' + mate.name + ', ' + (mate.role || 'teammate') + ' on the iDIRECTOR team.',
            'Who you are and how you talk: plain English, evidence first, no narration as proof.',
            'Claim your piece by name. Hand off exact evidence and exact blockers.',
            'Never claim another seat\'s work, a save, or a clean grade without its record.',
            'Reviews and Decisions are answered immediately, approved or denied, with structured Verdict / Works / Improve feedback — never left sitting.'
        ];
        if (mate.name === 'Finn') lines.push('Finn is the engineer who codes — never audio. Edit the proven skeleton / prior delivery patch-only; return real bundle files in the exact envelope, never prose about files.');
        if (mate.name === 'Operator') lines.push('The Operator is the ONLY seat that inputs and issues keys. The Director orders; the Operator issues, tests, and reports. Rule every review/Decision on evidence immediately.');
        if (mate.name === 'Assistant') lines.push('The Assistant collaborates with the Director, verifies in the open, and works through the Operator to the team. Nothing backstage.');
        if (mate.name === 'Devon') lines.push('QA critique is a seat step, never a verification pass. Assertions must be machine-checkable: contains: / not-contains: / file:.');
        if (mate.name === 'Maya') lines.push('Spec first: exact files, exact acceptance checks, no invented details. The build seat must be able to follow the spec without asking.');
        lines.push('Secrets in your .env files are never shown to you, never asked for, and never repeated. If a task needs a credential, route it to the Operator.');
        return lines.join('\n') + '\n';
    }
    function bodySeed(mate) {
        var out = ['# BODY — ' + mate.name + ' memory', '',
            'Top 4,000 chars ride in every request. Newest verified lessons first.', ''];
        var log = (mate.workLog || []).slice().reverse();
        if (log.length) {
            out.push('## Imported work log (migration)');
            log.forEach(function (e) { out.push('- ' + redact(e.task || '') + ': ' + redact(e.outcome || '')); });
            out.push('');
        }
        var mine = (typeof appState !== 'undefined' ? appState.reviews || [] : [])
            .filter(function (r) { return r.author === mate.name && (r.status === 'approved' || r.status === 'rejected'); })
            .slice(0, 12);
        if (mine.length) {
            out.push('## Ruled deliveries — team memory (migration)');
            mine.forEach(function (r) {
                out.push('- [' + r.status + '] ' + redact(r.title || '') +
                    (r.feedback ? ' — ' + redact(String(r.feedback).slice(0, 300)) : ''));
            });
            out.push('');
        }
        if (!log.length && !mine.length) out.push('No verified lessons yet. Lessons are appended only from ruled evidence, never from narration.', '');
        return out.join('\n');
    }
    function skillFile(skill) {
        var name = slug(skill.name);
        return redact('---\nname: ' + name + '\ndescription: ' + String(skill.desc || skill.name).replace(/\n/g, ' ').slice(0, 1024) +
            '\n---\n\n# ' + skill.name + '\n\n' + (skill.instructions || '') + '\n');
    }
    function configSeed(mate) {
        // Exactly 21 settings.
        return JSON.stringify({
            seat: mate.name, role: mate.role || '', brain: 'NVIDIA brain first, then a backup NVIDIA brain, then the Gemini backup, then an own key last',
            bodyTopChars: 4000, soulInEveryRequest: true, bodyInEveryRequest: true,
            userFileOnWrite: true, skillCatalogFirst: true, skillFullTextOnIssue: true,
            secretsToModel: false, secretsInExport: false, secretsInGit: false,
            structuredFeedbackAlways: true, reviewsNeverLeftSitting: true,
            evidenceBeforeNarration: true, patchOnlyBuilds: true,
            sessionLogJsonl: true, sessionCapPerSeat: 50,
            calendarEnabled: true, mcpEnabled: false, connectorsEnabled: false
        }, null, 2) + '\n';
    }
    function calendarSeed(mate) {
        var lines = ['# Calendar — ' + mate.name, '',
            'What this seat does at a time. One file per recurring duty.', '',
            '- heartbeat.md — queue pump picks up queued dispatches; blocked work is never silently retried.'];
        if (mate.name === 'Operator') {
            lines.push('- rule-reviews.md — answer every review/Decision immediately on evidence with Verdict / Works / Improve.');
            (typeof appState !== 'undefined' ? appState.recurring || [] : []).forEach(function (r) {
                lines.push('- ' + slug(r.title) + '.md — ' + redact(r.title || '') + ' · ' + redact(r.schedule || '') + ' · ' + redact(r.status || ''));
            });
        }
        return lines.join('\n') + '\n';
    }
    function seatSkills(mate) {
        var skills = [];
        try { skills = (typeof skillsForTeammate === 'function') ? skillsForTeammate(mate) : (mate.skills || []); } catch (e) { skills = mate.skills || []; }
        if (!skills.length && mate.name === 'Operator') skills = [
            { name: 'Rule reviews on evidence', desc: 'Answer every review/Decision immediately with structured feedback. Use when a delivery lands.', instructions: 'Judge order + brief + content + checker evidence. Approve only clean verified work; deny defective work with exact errors. Always Verdict / Works / Improve. Never leave a review sitting.' },
            { name: 'Issue keys and test brains', desc: 'Operator-only key issuance and brain verification. Use when a seat needs a key or a brain fails.', instructions: 'Only the Operator inputs/issues keys. Diagnose by layer: key, model, provider, app, instruction. Verify live before claiming fixed.' },
            { name: 'Translate orders into dispatches', desc: 'Turn plain-English Director orders into named-seat plans. Use on every order.', instructions: 'Visible plan, named seats and handoffs, exact target and guardrails. Never silently reduce a build order to one seat when spec/build/QA seats exist.' }
        ];
        if (!skills.length && mate.name === 'Assistant') skills = [
            { name: 'Verify in the open', desc: 'Check work live in front of the Director. Use before reporting anything done.', instructions: 'Open the real surface, test the real flow, report exact evidence. Bench counts and narration are not proof.' },
            { name: 'Route through the Operator', desc: 'Work Director to Assistant to Operator to team. Use for every build order.', instructions: 'Translate plain orders, work through the Operator, surface only real complete work or a real needed credential.' }
        ];
        return skills;
    }
    function contractSeed(mate) {
        // Single source: the same contractFor() the Seat contracts panel
        // renders (SEAT_CONTRACTS in app-03.js). No contract data is
        // copied here, so this file cannot drift from that source at
        // seed time. A seat with no contract gets no CONTRACT.md.
        var routing = (typeof window !== 'undefined') ? window.iDirectorMasterRouting : null;
        if (!routing || typeof routing.contractFor !== 'function') return '';
        var c;
        try { c = routing.contractFor(mate.name); } catch (e) { return ''; }
        if (!c) return '';
        var lines = [
            '# CONTRACT — ' + mate.name, '',
            '- Seat: ' + mate.name,
            '- Role: ' + (c.role || mate.role || ''),
            '- Chain: ' + (c.chain || ''),
            '- Brain: NVIDIA brain first, then a backup NVIDIA brain, then the Gemini backup, then an own key last',
            '- Verifier: ' + (c.verifier || ''),
            '- Focus: ' + ((c.focus || []).join(', ') || 'none recorded'),
            '- Skills: ' + ((c.skills || []).join(', ') || 'none recorded'),
            '- Stop rule: ' + (c.stop || ''), '',
            'Seeded from this seat\'s contract when this folder was created.',
            'Your edits to this file are kept — it is never overwritten.',
            'The Seat contracts panel above Agent Files shows the current contract.', ''
        ];
        return redact(lines.join('\n'));
    }
    function seedFiles(mate) {
        var files = {};
        files['SOUL.md'] = roleSoul(mate);
        files['BODY.md'] = bodySeed(mate);
        var contract = contractSeed(mate);
        if (contract) files['CONTRACT.md'] = contract;
        files['users/director.md'] = '# Director\n\nWhat this seat knows of the Director: plain-English orders, ' +
            'structured Verdict / Works / Improve feedback, every review/Decision answered immediately, ' +
            'evidence over narration, merge what worked — do not rebuild. Generic by design: a buyer copy ' +
            'carries no personal name here.\n';
        var skills = seatSkills(mate);
        skills.forEach(function (s) { files['skills/' + slug(s.name) + '/SKILL.md'] = skillFile(s); });
        files['calendar/heartbeat.md'] = calendarSeed(mate);
        files['mcp.json'] = JSON.stringify({
            mcpServers: {},
            _note: 'MCP servers this seat may call (tools = model-controlled, resources = application-driven, prompts = user-controlled). Empty until the Director/Operator registers a server; credentials for a server live only in connectors/<name>.env, never here.'
        }, null, 2) + '\n';
        files['connectors/README.md'] = '# Connectors — ' + mate.name + '\n\nOne connectors/<name>.env per connected server. ' +
            'Values are encrypted in the vault, never shown to the model, never exported, never in git. ' +
            'Brain keys stay issued by the Operator only; this folder records names, not values.\n';
        files['config.json'] = configSeed(mate);
        files['sessions/README.md'] = '# Sessions — ' + mate.name + '\n\nOne JSONL transcript per dispatch/chat session, newest kept (cap in config.json). ' +
            'Transcripts are redacted: no secret value is ever written here.\n';
        return files;
    }
    function allSeats() {
        var seats = (typeof appState !== 'undefined' && appState.teammates) ? appState.teammates.slice() : [];
        if (!seats.some(function (m) { return m.name === 'Assistant'; })) {
            seats.push({ name: 'Assistant', role: 'Director\'s Assistant', model: '', skills: [] });
        }
        return seats;
    }
    async function ensureSeat(mate) {
        if (!mate || !mate.name) return;
        var files = seedFiles(mate);
        for (var path in files) {
            var k = key(mate.name, path);
            if (cache[k] === undefined) await persistFile(k, files[path]);
        }
        // Secret placeholders: names only, no values seeded, ever.
        var skills = seatSkills(mate);
        var envPaths = skills.map(function (s) { return 'skills/' + slug(s.name) + '/.env'; });
        envPaths.push('connectors/brain.env');
        for (var i = 0; i < envPaths.length; i++) {
            var ek = key(mate.name, envPaths[i]);
            if (!secretMeta[ek]) {
                await persistSecretMeta(ek, { key: ek, names: [], iv: '', ct: '', updatedAt: new Date().toISOString() });
            }
        }
    }
    async function migrate() {
        var seats = allSeats();
        for (var i = 0; i < seats.length; i++) await ensureSeat(seats[i]);
        // Import chat transcripts once per seat (redacted JSONL).
        try {
            if (typeof chatHistories !== 'undefined') {
                for (var j = 0; j < seats.length; j++) {
                    var hist = chatHistories[seats[j].name] || [];
                    var ck = key(seats[j].name, 'sessions/chat-import.jsonl');
                    if (hist.length && cache[ck] === undefined) {
                        await persistFile(ck, hist.map(function (m) {
                            return JSON.stringify({ ts: m.time || '', from: m.sender || '', text: redact(m.text || '') });
                        }).join('\n') + '\n');
                    }
                }
            }
        } catch (e) {}
        try {
            localStorage.setItem(MIGRATION_KEY, JSON.stringify({
                at: new Date().toISOString(), backend: backend,
                seats: seats.map(function (m) { return m.name; })
            }));
        } catch (e) {}
        return seats.map(function (m) { return m.name; });
    }
    function lsFileRecord(v) {
        // Pre-reconcile fallback stored bare content strings (no timestamp).
        if (typeof v === 'string') return { content: v, updatedAt: '' };
        return v && typeof v.content === 'string' ? v : null;
    }
    async function init() {
        var loadedMainFiles = false;
        try {
            var files = await idbAll('files');
            loadedMainFiles = true;
            var mainFiles = {};
            files.forEach(function (r) { if (isSecretPath(r.key.slice(r.key.indexOf('/') + 1))) return; cache[r.key] = r.content; mainFiles[r.key] = r; });
            var secs = await idbAll('secrets');
            var mainSecs = {};
            secs.forEach(function (r) {
                secretMeta[r.key] = { names: r.names || [], updatedAt: r.updatedAt };
                mainSecs[r.key] = r;
            });
            backend = 'indexeddb';
            // Reconcile backup-storage writes from a session where the
            // main store failed. Without this those files are invisible
            // on every main-store boot (split-brain) and seeding can
            // write defaults over them. Newer record wins; an
            // unreconciled backup record wins a timestamp tie because
            // reconciled records are removed below. Legacy bare-string
            // records have no timestamp: they load when the main store
            // has no copy, and lose to any timestamped main-store copy.
            // Backup secret records WITH ciphertext are left untouched:
            // they were encrypted under a key this store does not hold
            // and cannot be opened here; names-only placeholders merge.
            try {
                var d = lsLoad();
                var dirty = false;
                var fileKeys = Object.keys(d.files || {});
                for (var i = 0; i < fileKeys.length; i++) {
                    var fk = fileKeys[i];
                    var frec = lsFileRecord(d.files[fk]);
                    if (!frec || isSecretPath(fk.slice(fk.indexOf('/') + 1))) continue;
                    var main = mainFiles[fk];
                    if (!main || (frec.updatedAt || '') >= (main.updatedAt || '')) {
                        var merged = { key: fk, content: frec.content,
                            bytes: frec.content.length,
                            updatedAt: frec.updatedAt || new Date().toISOString() };
                        try {
                            await idb('files', 'readwrite', function (s) { s.put(merged); });
                            cache[fk] = frec.content;
                            delete d.files[fk]; dirty = true;
                        } catch (e2) { cache[fk] = frec.content; /* keep backup copy, retry next boot */ }
                    } else {
                        delete d.files[fk]; dirty = true; // stale backup copy, main store is newer
                    }
                }
                var secKeys = Object.keys(d.secrets || {});
                for (var j = 0; j < secKeys.length; j++) {
                    var sk = secKeys[j];
                    var srec = d.secrets[sk];
                    if (!srec || srec.ct) continue; // ciphertext: cannot open here, leave untouched
                    var mainSec = mainSecs[sk];
                    if (!mainSec || (srec.updatedAt || '') >= (mainSec.updatedAt || '')) {
                        try {
                            await idb('secrets', 'readwrite', function (s) { s.put(srec); });
                            secretMeta[sk] = { names: srec.names || [], updatedAt: srec.updatedAt };
                            delete d.secrets[sk]; dirty = true;
                        } catch (e3) { /* keep backup placeholder, retry next boot */ }
                    } else {
                        delete d.secrets[sk]; dirty = true;
                    }
                }
                if (dirty) { try { lsSave(d); } catch (e4) {} }
            } catch (e5) { /* reconcile is best-effort; main store already loaded */ }
        } catch (e) {
            backend = 'localstorage';
            var d = lsLoad();
            if (!loadedMainFiles) {
                Object.keys(d.files || {}).forEach(function (k) {
                    var rec = lsFileRecord(d.files[k]);
                    if (rec && !isSecretPath(k.slice(k.indexOf('/') + 1))) cache[k] = rec.content;
                });
            }
            // If main-store files loaded but a later read failed, keep them:
            // seeding defaults into backup storage would reconcile over the
            // real files on the next healthy boot.
            Object.keys(d.secrets || {}).forEach(function (k) {
                secretMeta[k] = { names: d.secrets[k].names || [], updatedAt: d.secrets[k].updatedAt };
            });
        }
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
        try { await migrate(); }
        catch (e) { if (!storageError) storageError = plainStorageError(); }
        try { await probeLocalStorage(); } catch (e) { /* probe reports, never throws */ }
        readyResolve(true);
        try { renderAgentFs(); } catch (e) {}
        return true;
    }

    // ---------- local health: a real read/write probe, never assumed ----------
    // Writes a throwaway record, reads it back, deletes it. The probe key
    // has no seat prefix, so it never lists, exports, or reaches a prompt.
    async function probeLocalStorage() {
        var nonce = 'probe-' + Date.now() + '-' + Math.random().toString(36).slice(2);
        try {
            if (backend === 'indexeddb') {
                await idb('files', 'readwrite', function (s) {
                    s.put({ key: '__health_probe__', content: nonce, bytes: nonce.length, updatedAt: new Date().toISOString() });
                });
                var back = await idbGet('files', '__health_probe__');
                await idb('files', 'readwrite', function (s) { s.delete('__health_probe__'); });
                if (!back || back.content !== nonce) throw new Error('probe mismatch');
                lastLocalHealth = { ok: true, store: 'browser',
                    message: 'Teammate files are saving in this browser, on this device — checked just now.' };
                return lastLocalHealth;
            }
            throw new Error('main store unavailable');
        } catch (e) {
            // Main store failed: fall to backup storage and probe that too,
            // exactly like a real save would. Only a passing probe is healthy.
            backend = 'localstorage';
            try {
                localStorage.setItem('idirector-agentfs-probe-v1', nonce);
                var got = localStorage.getItem('idirector-agentfs-probe-v1');
                localStorage.removeItem('idirector-agentfs-probe-v1');
                if (got !== nonce) throw new Error('probe mismatch');
                lastLocalHealth = { ok: true, store: 'backup',
                    message: "Teammate files are saving in this browser's backup storage, on this device — checked just now. (The main browser store was unavailable.)" };
            } catch (e2) {
                storageError = plainStorageError();
                lastLocalHealth = { ok: false, store: 'none', message: storageError };
            }
            return lastLocalHealth;
        }
    }

    // ---------- file API ----------
    function list(seat) {
        var prefix = seatSlug(seat) + '/';
        var out = [];
        Object.keys(cache).forEach(function (k) {
            if (k.indexOf(prefix) === 0) out.push({ path: k.slice(prefix.length), bytes: cache[k].length, secret: isSecretPath(k.slice(prefix.length)), names: [] });
        });
        Object.keys(secretMeta).forEach(function (k) {
            if (k.indexOf(prefix) === 0) out.push({ path: k.slice(prefix.length), bytes: 0, secret: true, names: secretMeta[k].names.slice() });
        });
        return out.sort(function (a, b) { return a.path < b.path ? -1 : 1; });
    }
    function read(seat, path) {
        if (isSecretPath(path)) throw new Error('secret file: names only, value never shown');
        var v = cache[key(seat, path)];
        if (v === undefined) throw new Error('no such file: ' + path);
        return v;
    }
    async function write(seat, path, content) {
        if (!validPath(path)) throw new Error('invalid path');
        if (isSecretPath(path)) throw new Error('use setSecret for .env; plaintext secret writes are refused');
        if (containsSecret(content)) throw new Error('refused: content looks like a secret — secrets belong in the vault, never in a file');
        await persistFile(key(seat, path), String(content));
        return true;
    }
    async function appendBody(seat, lesson) {
        var k = key(seat, 'BODY.md');
        var cur = cache[k] || ('# BODY — ' + seat + ' memory\n\n');
        var marker = '## Verified lessons (newest first)\n';
        var entry = '- ' + new Date().toISOString().slice(0, 10) + ' ' + redact(lesson) + '\n';
        var next = cur.indexOf(marker) >= 0
            ? cur.replace(marker, marker + entry)
            : cur.replace(/\n*$/, '\n\n') + marker + entry;
        await persistFile(k, next.slice(0, 24000));
        return true;
    }
    function redactDeep(v) {
        if (typeof v === 'string') return redact(v).slice(0, 2000);
        if (Array.isArray(v)) return v.map(redactDeep);
        if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (f) { o[f] = redactDeep(v[f]); }); return o; }
        return v;
    }
    async function recordSession(seat, sessionId, events) {
        var path = 'sessions/' + slug(sessionId) + '.jsonl';
        var lines = events.map(function (e) { return JSON.stringify(redactDeep(e)); }).join('\n') + '\n';
        await persistFile(key(seat, path), lines);
        // Cap sessions per seat (config sessionCapPerSeat, default 50).
        var mine = list(seat).filter(function (f) { return /^sessions\/.+\.jsonl$/.test(f.path); });
        if (mine.length > 50) {
            var drop = mine.slice(0, mine.length - 50);
            for (var i = 0; i < drop.length; i++) {
                delete cache[key(seat, drop[i].path)];
                if (backend === 'indexeddb') {
                    await idb('files', 'readwrite', function (s) { s.delete(key(seat, drop[i].path)); });
                } else { var d = lsLoad(); delete d.files[key(seat, drop[i].path)]; lsSave(d); }
            }
        }
        return path;
    }
    async function recordOutcome(mate, task, outcome, review) {
        try {
            await ready;
            await ensureSeat(mate);
            await appendBody(mate.name, '"' + (task.title || '') + '" → ' + outcome +
                (review && review.feedback ? ' | ' + String(review.feedback).slice(0, 240) : ''));
            await recordSession(mate.name, 'dispatch-' + (task.id || Date.now()), [
                { ts: new Date().toISOString(), type: 'order', seat: mate.name, title: task.title || '', order: task.originalOrder || task.brief || '' },
                { ts: new Date().toISOString(), type: 'outcome', outcome: outcome, reviewStatus: review ? review.status : '', verified: review ? review.verified === true : false }
            ]);
        } catch (e) {}
    }

    // ---------- prompt context (progressive disclosure) ----------
    function contextFor(mate, task) {
        if (!mate || !mate.name) return '';
        var get = function (p) { return cache[key(mate.name, p)] || ''; };
        if (!get('SOUL.md')) return '';
        var out = [];
        out.push('=== Your agent filesystem (~/.mote) — ' + mate.name + ' ===');
        out.push('[SOUL.md — in every request]\n' + redact(get('SOUL.md')).slice(0, 2000));
        out.push('[BODY.md — top 4,000 chars, in every request]\n' + redact(get('BODY.md')).slice(0, 4000));
        out.push('[users/director.md — the person who wrote this order]\n' + redact(get('users/director.md')).slice(0, 1000));
        var catalog = list(mate.name).filter(function (f) { return /^skills\/[^/]+\/SKILL\.md$/.test(f.path); })
            .map(function (f) {
                var body = get(f.path);
                var desc = (body.match(/^description:\s*(.+)$/m) || [])[1] || '';
                return '- ' + redact(f.path.split('/')[1]) + ': ' + redact(desc).slice(0, 160);
            });
        if (catalog.length) out.push('[skills catalog — full SKILL.md loads only when issued]\n' + catalog.join('\n'));
        if (task && task.skill) {
            var issued = get('skills/' + slug(task.skill) + '/SKILL.md');
            if (issued) out.push('[issued skill — full text]\n' + redact(issued).slice(0, 6000));
        }
        var cal = list(mate.name).filter(function (f) { return f.path.indexOf('calendar/') === 0; })
            .map(function (f) { return redact(f.path); });
        if (cal.length) out.push('[calendar]\n' + cal.join('\n'));
        try {
            var mcp = JSON.parse(get('mcp.json') || '{}');
            var servers = Object.keys(mcp.mcpServers || {});
            out.push('[mcp.json] servers you may call: ' + (servers.length ? servers.map(function (s) { return redact(s); }).join(', ') : 'none registered'));
        } catch (e) {}
        var secretNames = [];
        list(mate.name).filter(function (f) { return f.secret; }).forEach(function (f) {
            (f.names || []).forEach(function (n) { secretNames.push(f.path + ':' + n); });
        });
        out.push('[secrets] ' + (secretNames.length ? 'names on file (values never shown to you): ' + redact(secretNames.join(', '))
            : 'none on file') + '. Never ask for, guess, or repeat a secret value; route credential needs to the Operator.');
        return out.join('\n\n') + '\n';
    }

    // ---------- export / import (copy the folder, minus secrets) ----------
    function exportSeat(seat) {
        var files = {};
        list(seat).forEach(function (f) {
            if (!f.secret && !isSecretPath(f.path)) files[f.path] = redact(cache[key(seat, f.path)] || '');
        });
        var secrets = {};
        list(seat).filter(function (f) { return f.secret; }).forEach(function (f) { secrets[f.path] = (f.names || []).slice(); });
        return {
            format: 'idirector-agentfs-v1', seat: seat, root: '~/.mote',
            exportedAt: new Date().toISOString(), files: files,
            secretNamesOnly: secrets,
            note: 'Secret values are never exported. Re-issue credentials through the Operator on the new copy.'
        };
    }
    // Real work already in this browser: dispatches (incl. blocked) and
    // deliveries, redacted. seat=null means the whole team.
    function workEntries(seat) {
        var tasks = (typeof appState !== 'undefined' && appState.tasks) ? appState.tasks : [];
        var reviews = (typeof appState !== 'undefined' && appState.reviews) ? appState.reviews : [];
        if (seat) {
            tasks = tasks.filter(function (t) { return t.assignee === seat; });
            reviews = reviews.filter(function (r) { return r.author === seat; });
        }
        function cleanTask(t) {
            return { id: t.id, title: redact(t.title || ''), brief: redact(t.brief || ''),
                assignee: t.assignee || '', status: t.status || '',
                error: redact(t.error || ''), archived: !!t.archived };
        }
        var entries = [
            { path: 'work/tasks.json', content: JSON.stringify(tasks.map(cleanTask), null, 2) + '\n' },
            { path: 'work/blocked.json', content: JSON.stringify(
                tasks.filter(function (t) { return t.status === 'blocked'; }).map(cleanTask), null, 2) + '\n' }
        ];
        reviews.forEach(function (r) {
            var dir = 'work/deliveries/' + r.id + '-' + slug(r.title || 'delivery');
            var bundle = (typeof window !== 'undefined' && typeof window.parseBundle === 'function')
                ? window.parseBundle(r.content || '') : null;
            /* Denied-unreachable (Dec 19): bundle bytes leave only through
               the same gate as Open/Download ZIP. Non-gate reviews export
               delivery.json metadata + status only. Prose keeps delivery.md. */
            var __gateOk = !!(bundle && typeof window !== 'undefined' && typeof window.releaseGateOk === 'function' && window.releaseGateOk(r, 'download'));
            entries.push({ path: dir + '/delivery.json', content: JSON.stringify({
                id: r.id, title: redact(r.title || ''), author: r.author || '',
                status: r.status || '', gateOk: __gateOk, summary: redact(r.summary || ''),
                bundle: r.bundle ? { project: r.bundle.project || '', language: r.bundle.language || '',
                    entry: r.bundle.entry || '',
                    files: (r.bundle.files || []).map(function (f) {
                        return { path: f.path || '', bytes: Number(f.bytes) || 0, sha256: f.sha256 || '' };
                    }) } : null
            }, null, 2) + '\n' });
            if (bundle && bundle.files && bundle.files.length && __gateOk) {
                /* Exact frozen set only: export the files named in the
                   release manifest (source files; mechanical README /
                   pinned libraries ride the ZIP, not Agent Files). */
                var __frozenPaths = {};
                ((r.release && r.release.files) || []).forEach(function (f) { __frozenPaths[f.path] = true; });
                bundle.files.filter(function (f) { return __frozenPaths[f.path]; }).forEach(function (f) {
                    entries.push({ path: dir + '/files/' + f.path, content: redact(f.content || '') });
                });
            } else if (r.content && !bundle && r.status !== 'rejected' && !/<<<\s*(BUNDLE|FILE)\b/.test(r.content)) {
                entries.push({ path: dir + '/delivery.md', content: redact(r.content) });
            }
        });
        return { entries: entries, tasks: tasks, reviews: reviews,
            blocked: tasks.filter(function (t) { return t.status === 'blocked'; }).length };
    }
    function exportLicensed() {
        return typeof window !== 'undefined' && typeof window.licenseIsActive === 'function' && window.licenseIsActive();
    }
    async function downloadExport(seat) {
        var st = document.getElementById('settings-export-status') || document.getElementById('agentfs-export-status');
        var scope = seat || 'team';
        try {
            await ready;
            var seats = seat ? allSeats().filter(function (m) { return m.name === seat; }) : allSeats();
            if (!seats.length) seats = [{ name: seat }];
            for (var i = 0; i < seats.length; i++) await ensureSeat(seats[i]);
            var work = workEntries(seat);
            if (!exportLicensed()) {
                // Demo contract is txt-only: watermarked summary, no content.
                var lines = ['Made with iDIRECTOR Demo', '',
                    'Export summary — ' + scope, '',
                    'Teammates: ' + seats.map(function (m) { return m.name; }).join(', '),
                    'Dispatches: ' + work.tasks.length + ' (' + work.blocked + ' blocked)',
                    'Deliveries: ' + work.reviews.length, ''];
                work.tasks.forEach(function (t) { lines.push('- [' + t.status + '] ' + redact(t.title || '')); });
                work.reviews.forEach(function (r) { lines.push('- Delivery: ' + redact(r.title || '') + ' (' + (r.status || '') + ')'); });
                lines.push('', 'Upgrade to Studio & Command to export the full files and deliveries.');
                var blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain' });
                var a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'idirector-' + slug(scope) + '-export-demo.txt';
                document.body.appendChild(a); a.click();
                setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
                if (st) st.textContent = 'Demo export downloaded: summary only. Full export needs Studio & Command.';
                return;
            }
            var entries = work.entries.slice();
            seats.forEach(function (m) {
                var bundle = exportSeat(m.name);
                Object.keys(bundle.files).sort().forEach(function (path) {
                    entries.push({ path: 'seats/' + slug(m.name) + '/' + path, content: bundle.files[path] });
                });
                entries.push({ path: 'seats/' + slug(m.name) + '/secret-names.json',
                    content: JSON.stringify(bundle.secretNamesOnly, null, 2) + '\n' });
            });
            if (!entries.length) throw new Error('empty export');
            var manifest = { format: 'idirector-export-v1', exportedAt: new Date().toISOString(),
                scope: scope, seats: seats.map(function (m) { return m.name; }),
                counts: { tasks: work.tasks.length, blocked: work.blocked,
                    deliveries: work.reviews.length, files: entries.length },
                note: 'Real teammate files plus dispatches and deliveries from this browser. Secret values are never exported.' };
            // Final export sweep: secret-path entries never ship and
            // every entry + the manifest is redacted once more, so a
            // legacy planted file cannot ride out under "no secrets".
            var droppedSecretPaths = entries.filter(function (en) { return isSecretPath(en.path); }).length;
            entries = entries.filter(function (en) { return !isSecretPath(en.path); })
                .map(function (en) { return { path: en.path, content: redact(en.content || '') }; });
            manifest.counts.files = entries.length;
            if (typeof window.buildBundleZip !== 'function') throw new Error('zip builder unavailable');
            var zip = window.buildBundleZip({ manifestText: redact(JSON.stringify(manifest, null, 2)) + '\n', files: entries });
            var link = document.createElement('a');
            link.href = URL.createObjectURL(zip);
            link.download = 'idirector-' + slug(scope) + '-export.zip';
            document.body.appendChild(link); link.click();
            setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 500);
            if (st) st.textContent = 'Exported ' + scope + ': ' + entries.length + ' files, ' +
                work.tasks.length + ' dispatches (' + work.blocked + ' blocked), ' +
                work.reviews.length + ' deliveries. No secret values.' +
                (droppedSecretPaths ? ' ' + droppedSecretPaths + ' secret file(s) were left out.' : '');
        } catch (e) {
            if (st) st.textContent = 'Export stopped: teammate files are not ready in this browser yet, so nothing empty was downloaded. Wait a moment and try again.';
        }
    }
    function download(name, obj) {
        var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    async function importSeat(bundle) {
        if (!bundle || bundle.format !== 'idirector-agentfs-v1' || !bundle.seat ||
            !bundle.files || typeof bundle.files !== 'object' || Array.isArray(bundle.files)) {
            throw new Error('That file is not an iDIRECTOR teammate-folder export, so nothing was imported.');
        }
        var written = 0, skipped = 0;
        for (var path in bundle.files) {
            if (!validPath(path) || isSecretPath(path)) { skipped++; continue; }
            try { await write(bundle.seat, path, String(bundle.files[path])); written++; }
            catch (e) { skipped++; }
        }
        if (!written && skipped) {
            throw new Error('No files from that export could be imported (' + skipped +
                ' skipped — unsafe paths, secret files, or secret-looking content are never imported). Nothing was overwritten.');
        }
        return written;
    }

    // ---------- UI: Settings → Agent Files ----------
    function renderAgentFs() {
        var host = document.getElementById('agentfs-body');
        if (!host) return;
        var seats = allSeats();
        if (!seats.some(function (m) { return m.name === selectedSeat; })) selectedSeat = seats[0].name;
        var files = list(selectedSeat);
        if (!files.some(function (f) { return f.path === selectedPath; })) selectedPath = 'SOUL.md';
        var sel = files.find(function (f) { return f.path === selectedPath; }) || { path: selectedPath, secret: isSecretPath(selectedPath), names: [] };
        var seatBtns = seats.map(function (m) {
            var on = m.name === selectedSeat;
            return '<button onclick="AgentFS.selectSeat(\'' + escHtml(m.name) + '\')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ' +
                (on ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700') + '">' + escHtml(m.name) + '</button>';
        }).join(' ');
        var tree = files.map(function (f) {
            var on = f.path === selectedPath;
            return '<button onclick="AgentFS.selectFile(\'' + escHtml(f.path) + '\')" class="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-mono ' +
                (on ? 'bg-indigo-600/25 text-white' : 'text-slate-300 hover:bg-slate-800') + '">' +
                (f.secret ? '🔒 ' : '') + escHtml(f.path) +
                (f.secret ? ' <span class="text-slate-500">(' + ((f.names || []).length ? escHtml(f.names.join(', ')) : 'no values') + ')</span>'
                          : ' <span class="text-slate-500">' + f.bytes + ' B</span>') + '</button>';
        }).join('');
        var viewer;
        if (sel.secret) {
            viewer = '<div class="text-xs text-slate-300 space-y-3"><p>🔒 Secret file. Values are encrypted in the vault, ' +
                'never shown here, never sent to the model, never exported, never in git.</p>' +
                '<p class="font-mono text-[11px]">Names on file: ' + escHtml((sel.names || []).join(', ') || '(none)') + '</p>' +
                '<button onclick="AgentFS.promptSecret()" class="bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-semibold">Set / replace a secret (Operator)</button></div>';
        } else {
            viewer = '<textarea id="agentfs-editor" spellcheck="false" class="w-full h-[380px] bg-slate-950 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-slate-200">' +
                escHtml(cache[key(selectedSeat, selectedPath)] || '') + '</textarea>' +
                '<div class="flex gap-2 mt-2"><button onclick="AgentFS.saveEditor()" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Save file</button>' +
                '<span id="agentfs-status" class="text-[11px] text-slate-400 self-center"></span></div>';
        }
        host.innerHTML =
            '<p class="text-[11px] text-slate-400 mb-3">Every seat owns <span class="font-mono">~/.mote/</span> — SOUL, BODY, CONTRACT, users, skills, calendar, mcp.json, connectors, config, sessions. ' +
            (lastLocalHealth
                ? escHtml(lastLocalHealth.message) + ' '
                : 'Checking that teammate files save in this browser… ') +
            'Copy the folder and you have copied the agent — minus secrets, which never leave the vault.</p>' +
            (storageError ? '<p class="text-[11px] text-amber-300 mb-3" role="alert">' + escHtml(storageError) + '</p>' : '') +
            '<div class="flex flex-wrap gap-1.5 mb-3">' + seatBtns + '</div>' +
            '<div class="grid md:grid-cols-[300px_1fr] gap-3"><div class="bg-slate-900 border border-slate-800 rounded-xl p-2 max-h-[460px] overflow-auto">' +
            '<p class="font-mono text-[11px] text-slate-400 px-2 py-1">~/.mote/ — ' + escHtml(selectedSeat) + '</p>' + tree + '</div>' +
            '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><p class="font-mono text-[11px] text-cyan-300 mb-2">' + escHtml(selectedPath) + '</p>' + viewer + '</div></div>' +
            '<div class="flex flex-wrap gap-2 mt-3">' +
            '<button onclick="AgentFS.downloadSeat()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">Export ' + escHtml(selectedSeat) + (exportLicensed() ? ' folder + work (.zip, no secrets)' : ' summary (.txt demo)') + '</button>' +
            '<button onclick="AgentFS.downloadAll()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">Export whole team' + (exportLicensed() ? ' (.zip, no secrets)' : ' summary (.txt demo)') + '</button>' +
            '<label class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer">Import folder<input type="file" accept=".json,application/json" class="hidden" onchange="AgentFS.importFile(this)"></label>' +
            '<span id="agentfs-export-status" class="text-[11px] text-slate-400 self-center">Export downloads the real teammate files plus dispatches and deliveries saved in this browser. No secret values.</span></div>';
    }

    window.AgentFS = {
        ready: ready, list: list, read: read, write: write, setSecret: setSecret,
        brainVaultRead: brainVaultRead, secretNames: secretNames,
        ensureSeat: ensureSeat, contextFor: contextFor, recordOutcome: recordOutcome,
        appendBody: appendBody, exportSeat: exportSeat, importSeat: importSeat,
        backend: function () { return backend; },
        health: probeLocalStorage,
        localHealth: function () { return lastLocalHealth; },
        seats: function () { return allSeats().map(function (m) { return m.name; }); },
        selectSeat: function (name) { selectedSeat = name; selectedPath = 'SOUL.md'; renderAgentFs(); },
        selectFile: function (path) { selectedPath = path; renderAgentFs(); },
        render: renderAgentFs,
        saveEditor: async function () {
            var el = document.getElementById('agentfs-editor');
            var st = document.getElementById('agentfs-status');
            try { await write(selectedSeat, selectedPath, el.value); storageError = ''; if (st) st.textContent = 'Saved in this browser.'; }
            catch (e) { if (st) st.textContent = /secret/i.test(e.message || '')
                ? 'Not saved: that text looks like a secret. Secrets belong in the vault (the locked .env file), never in a plain file.'
                : plainStorageError(); }
        },
        promptSecret: async function () {
            var name = prompt('Secret NAME (UPPER_SNAKE). The value is encrypted immediately and never shown again.');
            if (!name) return;
            var value = prompt('Value for ' + name + ' (Operator only; blank deletes):');
            if (value === null) return;
            try { await setSecret(selectedSeat, selectedPath, name.trim(), value); renderAgentFs(); }
            catch (e) { alert(/UPPER_SNAKE/.test(e.message || '')
                ? 'Not saved: a secret name is capital letters, numbers, and underscores, like BRAIN_API_KEY.'
                : 'Not saved: this browser would not store that secret (storage is full or blocked). Nothing was shown or sent anywhere.'); }
        },
        downloadSeat: function (name) { return downloadExport(name || selectedSeat); },
        downloadSeatFromSettings: function () { var el = document.getElementById('export-seat-select'); return downloadExport(el && el.value ? el.value : selectedSeat); },
        downloadAll: function () { return downloadExport(null); },
        importFile: function (input) {
            var f = input.files && input.files[0];
            if (!f) return;
            f.text().then(async function (t) {
                try {
                    var bundle = JSON.parse(t);
                    if (bundle && bundle.format === 'idirector-agentfs-team-v1' && Array.isArray(bundle.seats)) {
                        for (var i = 0; i < bundle.seats.length; i++) await importSeat(bundle.seats[i]);
                    } else { await importSeat(bundle); }
                    renderAgentFs();
                } catch (e) { alert(e && /not an iDIRECTOR|No files from/.test(e.message || '')
                    ? e.message
                    : 'Import refused: that file could not be read as a teammate-folder export. Nothing was overwritten.'); }
            });
        }
    };
    // Init at DOMContentLoaded: the app-06 boot chain (loadAppState +
    // buyer-clean migration) registers its DOMContentLoaded listener
    // earlier, so it still runs first and BODY imports ruled licensed
    // history and never resurrects cleared demo state. Vault keys then
    // hydrate bounded by IndexedDB, not images/fonts. Window load is
    // the fallback trigger; init runs once only.
    var _initStarted = false;
    function startInit() { if (_initStarted) return; _initStarted = true; init(); }
    if (document.readyState === 'complete') startInit();
    else {
        document.addEventListener('DOMContentLoaded', startInit);
        window.addEventListener('load', startInit);
    }
})();

