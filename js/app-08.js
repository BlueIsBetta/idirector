    // LICENSE — canonical signed contract (Billy, Dec 18 2026): signed
    // server-verified perpetual keys (term perpetual, no expiry), verified
    // at licenses.getidirector.com/verify. Legacy IDR- keys verify only on
    // exact issued-key server-record match during the 12-month transition.
    // Already-Licensed devices stay Licensed offline — never downgraded.
    (function () {
        // FOUNDING LAUNCH (Billy, Dec 24 2026): licensing is ON.
        // LICENSE_GATE_ENABLED=true restores the Studio license gate:
        // demo limits, Activate/checkout, and verify calls to
        // licenses.getidirector.com/verify. Already-Licensed devices
        // stay Licensed offline. Flip back to false only to reopen
        // the unlocked test Studio.
        var LICENSE_GATE_ENABLED = true;
        var TEST_MODE_UNLOCKED = !LICENSE_GATE_ENABLED;
        var BUILD_FINGERPRINT = '2026-12-24';
        window.__IDIRECTOR_TEST_MODE__ = TEST_MODE_UNLOCKED;
        // Server brain stays available for the open Studio workspace;
        // licensing now gates Studio & Command, not the house key.
        window.__IDIRECTOR_SERVER_BRAIN__ = true;
        window.__IDIRECTOR_BUILD__ = BUILD_FINGERPRINT;
        var LICENSE_LS_KEY = 'idirector-license-v1';
        var LICENSE_USAGE_LS_KEY = 'idirector-license-usage-v1';
        var LICENSE_CHECKOUT_URL = 'https://buy.stripe.com/cNifZjba03P81D12kkgfu00';
        var LICENSE_VERIFY_URL = 'https://licenses.getidirector.com/verify';
        var LICENSE_DEMO_AGENTS = ['Finn', 'Maya', 'Devon'];
        var LICENSE_DEMO_PER_DAY = 2;
        var LICENSE_DEMO_BUILDS = 2;
        var LICENSE_WATERMARK = 'Made with iDIRECTOR Demo';

        function licenseIsLegacyKey(key) {
            return !!key && typeof key === 'string' &&
                /^IDR-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}){3}$/.test(key.trim().toUpperCase());
        }
        function licenseIsSignedKey(key) {
            return !!key && typeof key === 'string' &&
                /^IDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key.trim());
        }
        // Stored-key shape is STRICT: an already-activated device stays
        // Licensed offline, but only for a legacy IDR- key or a signed key
        // passing the full local schema below (canonical 43-char sig,
        // payload schema, non-future iat). A stored IDIR1.x.y forgery or a
        // truncated/tampered-shape key never activates offline; the server
        // verdict still gates NEW activation (signature is server-side).
        function licenseValidateKey(key) {
            if (licenseIsLegacyKey(key)) return true;
            return licenseIsSignedKey(key) && key === key.trim() &&
                licenseSignedKeyProblem(key) === null;
        }
        // Local structure check for signed keys ONLY (no trust decision):
        // a malformed IDIR1 key is refused here with its own message and
        // never sent to the server, so it can never be misreported as
        // "unreachable". Signature/product verdicts remain server-side.
        function licenseSignedKeyProblem(key) {
            var parts = key.trim().split('.');
            if (parts.length !== 3 || parts[0] !== 'IDIR1') return 'malformed';
            function dec(seg) {
                if (!/^[A-Za-z0-9_-]+$/.test(seg) || seg.length % 4 === 1) throw new Error('b64');
                var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
                var out = '', bits = 0, val = 0;
                for (var i = 0; i < seg.length; i++) {
                    val = (val << 6) | chars.indexOf(seg.charAt(i));
                    bits += 6;
                    if (bits >= 8) { bits -= 8; out += String.fromCharCode((val >> bits) & 255); }
                }
                return out;
            }
            var payload;
            try { payload = JSON.parse(dec(parts[1])); } catch (e) { return 'malformed'; }
            if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return 'malformed';
            if (typeof payload.p !== 'string' || typeof payload.e !== 'string') return 'malformed';
            if (payload.p !== 'idirector') return 'wrong_product';
            if (payload.e !== 'studio-command') return 'wrong_edition';
            if (payload.term !== 'perpetual' || ('exp' in payload)) return 'malformed';
            // Issued-payload schema (idirector/license.py issue_license_key):
            // kid/ref/n present and well-formed, iat an integer issue time
            // that is not in the future (5-minute clock-skew allowance).
            if (typeof payload.kid !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(payload.kid)) return 'malformed';
            if (typeof payload.ref !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(payload.ref)) return 'malformed';
            if (typeof payload.n !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(payload.n)) return 'malformed';
            if (!Number.isInteger(payload.iat) || payload.iat <= 0 ||
                payload.iat > Math.floor(Date.now() / 1000) + 300) return 'malformed';
            try { if (dec(parts[2]).length !== 32) return 'malformed'; } catch (e) { return 'malformed'; }
            // Canonical base64url only: 32-byte sig = 43 chars, last char
            // index must be a multiple of 4 (2 unused bits zero), else a
            // changed last character decodes to the identical signature.
            // Same canonical rule for the payload segment's unused bits.
            var b64chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
            if (parts[2].length !== 43 || b64chars.indexOf(parts[2].charAt(42)) % 4 !== 0) return 'malformed';
            var pmod = parts[1].length % 4;
            var plast = b64chars.indexOf(parts[1].charAt(parts[1].length - 1));
            if ((pmod === 2 && plast % 16 !== 0) || (pmod === 3 && plast % 4 !== 0)) return 'malformed';
            return null;
        }
        function licenseLoad() {
            try {
                var raw = localStorage.getItem(LICENSE_LS_KEY);
                if (!raw) return null;
                var lic = JSON.parse(raw);
                if (!lic || typeof lic !== 'object' || Array.isArray(lic)) return null;
                if (lic.deactivated) return null;
                // Wrapper edition/term, when present, must be the perpetual
                // Studio & Command values we saved; absent stays accepted
                // so already-Licensed legacy devices are never downgraded.
                if (('edition' in lic) && lic.edition !== 'studio-command') return null;
                if (('term' in lic) && lic.term !== 'perpetual') return null;
                if (typeof lic.key === 'string' && lic.key) {
                    // Pre-migration plaintext record, preserved verbatim
                    // until BrainVault migration verifies ciphertext and
                    // scrubs it. Never rewritten from here.
                    if (lic.key !== lic.key.trim() || !licenseValidateKey(lic.key)) return null;
                    return lic;
                }
                if (lic.keyInVault === 'LICENSE_KEY') {
                    // Masked marker: written only after a verified vault
                    // set. Once the vault check has settled, the marker
                    // alone is not enough — the vaulted key must exist
                    // and validate. Before it settles (this file loads
                    // before the vault), an already-Licensed device
                    // stays Licensed offline, never downgraded.
                    var vaulted = (window.BrainVault && BrainVault.key)
                        ? BrainVault.key('LICENSE_KEY', 'Operator') : '';
                    if (vaulted) {
                        return licenseValidateKey(vaulted)
                            ? Object.assign({}, lic, { key: vaulted }) : null;
                    }
                    if (window.__vaultKeysLoaded && !window.__vaultKeysTimedOut && window.BrainVault) return null;
                    return lic;
                }
                return null;
            } catch (e) { return null; }
        }
        function licenseIsActive() {
            if (TEST_MODE_UNLOCKED) return true;
            return !!licenseLoad();
        }
        function licenseToday() {
            if (window.DirectorLoop && DirectorLoop.licenseTodayLocal) return DirectorLoop.licenseTodayLocal();
            var d = new Date();
            var m = d.getMonth() + 1, day = d.getDate();
            return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
        }
        function licenseUsage() {
            try {
                var raw = localStorage.getItem(LICENSE_USAGE_LS_KEY);
                var u = raw ? JSON.parse(raw) : null;
                if (!u || u.date !== licenseToday()) return { date: licenseToday(), count: 0 };
                return { date: u.date, count: (u.count || 0) };
            } catch (e) { return { date: licenseToday(), count: 0 }; }
        }
        function licenseRecordDispatch() {
            try {
                var u = licenseUsage();
                u.count = (u.count || 0) + 1;
                localStorage.setItem(LICENSE_USAGE_LS_KEY, JSON.stringify(u));
            } catch (e) {}
        }
        function licenseCanDispatch() {
            if (licenseIsActive()) return true;
            /* The workspace server's demo counter (shown in Testing Room as
               "Free demo builds remaining") is the source of truth when known,
               so Home and Testing Room can never disagree. */
            var ds = window.__IDIRECTOR_DEMO_STATE__;
            if (ds && ds.licensed) return true;
            if (ds && typeof ds.remaining === 'number' && Date.now() - (ds.at || 0) < 10 * 60 * 1000) {
                try { localStorage.setItem(LICENSE_USAGE_LS_KEY, JSON.stringify({ date: licenseToday(), count: Math.max(0, (ds.total || LICENSE_DEMO_PER_DAY) - ds.remaining) })); } catch (e) {}
                return ds.remaining > 0;
            }
            return licenseUsage().count < LICENSE_DEMO_PER_DAY;
        }
        function licenseState() {
            var active = licenseIsActive();
            var u = licenseUsage();
            return {
                active: active,
                testMode: TEST_MODE_UNLOCKED,
                gateEnabled: LICENSE_GATE_ENABLED,
                build: BUILD_FINGERPRINT,
                edition: TEST_MODE_UNLOCKED ? 'studio-command' : (active ? 'studio-command' : null),
                demoLimits: {
                    dispatchesPerDay: TEST_MODE_UNLOCKED ? null : LICENSE_DEMO_PER_DAY,
                    usedToday: u.count,
                    remainingToday: active ? null : Math.max(0, LICENSE_DEMO_PER_DAY - u.count),
                    demoAgents: LICENSE_DEMO_AGENTS.slice(),
                    reviewsViewOnly: !active,
                    exports: active ? 'all' : 'txt-only',
                    watermark: !active
                }
            };
        }
        function licenseWatermarkText(content) {
            var text = String(content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            return LICENSE_WATERMARK + '\n\n' + text;
        }
        function licenseWatermarkHtml(content) {
            return '<!-- ' + LICENSE_WATERMARK + ' -->\n' + String(content || '');
        }
        function ensureTestModeBanner() { var b=document.getElementById('test-mode-banner'); if(b)b.remove(); }
        function refreshLicenseUI() {
            try {
                if (TEST_MODE_UNLOCKED) {
                    ensureTestModeBanner();
                    ['license-upgrade-btn','license-modal','license-section','license-checkout-link','license-checkout-note'].forEach(function(id){
                        var el = document.getElementById(id); if (el) el.classList.add('hidden');
                    });
                    document.querySelectorAll('.sx-activate').forEach(function(el){ el.classList.add('hidden'); });
                    var pillT = document.getElementById('sx-mode-pill');
                    if (pillT) pillT.textContent = 'Studio & Command';
                    var badgeT = document.getElementById('license-badge');
                    if (badgeT) { badgeT.classList.add('hidden'); badgeT.textContent = ''; }
                    document.querySelectorAll('span').forEach(function(el){
                        if (el.children.length === 0 && /Licensed export is a real/.test(el.textContent || ''))
                            el.textContent = 'Export is a real .zip with work and deliveries. No secret values.';
                    });
                    return;
                }
                var active = licenseIsActive();
                var upBtn = document.getElementById('license-upgrade-btn');
                var badge = document.getElementById('license-badge');
                if (upBtn) upBtn.classList.toggle('hidden', active);
                if (badge) badge.classList.toggle('hidden', !active);
                var pill = document.getElementById('sx-mode-pill');
                if (pill) pill.textContent = active ? 'Licensed \u00b7 Studio & Command' : 'Studio & Command';
                document.querySelectorAll('.sx-activate').forEach(function(el){ el.classList.toggle('hidden', active); });
                var coLink = document.getElementById('license-checkout-link');
                if (coLink) coLink.classList.toggle('hidden', active);
                var coNote = document.getElementById('license-checkout-note');
                if (coNote && active) coNote.innerText = 'This browser is already Licensed with a perpetual license — do not buy again. Your key stays in your license email if you switch browsers.';
                var st = document.getElementById('license-status-line');
                if (st) {
                    if (active) st.innerText = 'Licensed — Studio & Command Edition. 20 included builds, then your own AI key, full team, approvals, every export format.';
                    else st.innerText = 'Free demo — 2 real builds per browser/IP. Studio & Command unlocks 20 included builds, then BYOK for more.';
                }
                var us = document.getElementById('license-usage-line');
                if (us) {
                    if (active) us.innerText = 'Licensed — 20 included builds, then your own AI key.';
                    else {
                        var u = licenseUsage();
                        us.innerText = 'Demo: ' + u.count + ' of ' + LICENSE_DEMO_PER_DAY + ' dispatches used today.';
                    }
                }
            } catch (e) {}
        }
        var LICENSE_ERROR_MESSAGES = {
            malformed_signed: 'That key starts like an iDIRECTOR signed key, but part of it is missing or damaged, so we did not check it. Paste the whole key from your license email, exactly as it arrived, and press Activate again. Your key stays in the box.',
            server_not_configured: 'We could not check your key just now — license checking is unavailable, so your key was not checked and has not been refused. Your key stays in the box — wait a few minutes and press Activate again. If this device was already Licensed, it stays Licensed.',
            rate_limited: 'Too many license checks from this connection. Wait a few minutes and press Activate again — your key stays in the box and has not been refused.',
            malformed: 'That key does not look complete. Paste the whole key from your license email and try again — your key is still in the box.',
            INVALID_KEY: 'That key does not verify — it may have been copied incompletely or changed. Paste the complete key exactly as it arrived in your email and try again. Your key stays in the box.',
            tampered: 'That key does not verify — it may have been copied incompletely or changed. Paste the complete key exactly as it arrived in your email and try again. Your key stays in the box.',
            wrong_product: 'That is a valid key, but for a different product — not iDIRECTOR Studio & Command Edition. Check the key in your iDIRECTOR email and try again. Your key stays in the box.',
            wrong_edition: 'That is a valid key, but for a different iDIRECTOR edition — not Studio & Command. Check the key in your iDIRECTOR email and try again. Your key stays in the box.',
            revoked: 'That license key has been revoked and cannot activate iDIRECTOR. If you bought the Studio & Command Edition, email licenses@getidirector.com from your order email and we will sort it out. Your key stays in the box so you can compare it.',
            LICENSE_REVOKED: 'That license key has been revoked and cannot activate iDIRECTOR. If you bought the Studio & Command Edition, email licenses@getidirector.com from your order email and we will sort it out. Your key stays in the box so you can compare it.',
            legacy_unknown: 'We could not find that older key in our issued-key records. Paste it exactly as emailed, or email licenses@getidirector.com and we will reissue your key. Do not buy again.',
            legacy_past_window: 'That earlier IDR key is past the 12-month transition window, so it can no longer activate iDIRECTOR by itself. Your purchase has not expired — email licenses@getidirector.com for your signed replacement key. You do not need to buy again.',
            unreachable: 'We could not reach the license server, so your key was not checked and has not been refused. Your key stays in the box — check your connection and press Activate again. If this device was already Licensed, it stays Licensed while offline.'
        };
        async function licenseSaveAndShow(input, st, key, legacy) {
            // Vault-first, fail-closed: the license key is never written
            // to localStorage. Only a masked marker ({key:'',keyInVault})
            // rests there, and only after a verified durable vault set.
            // On any failure the typed key stays in the box and nothing
            // is activated or claimed saved.
            var result = null;
            try {
                if (!window.BrainVault || !BrainVault.set) throw new Error('vault-unavailable');
                result = await BrainVault.set('LICENSE_KEY', 'Operator', key);
                if (!result || !result.durable) throw new Error('vault-not-durable');
                localStorage.setItem(LICENSE_LS_KEY, JSON.stringify({ key: '', keyInVault: 'LICENSE_KEY', edition: 'studio-command', term: 'perpetual', activatedAt: new Date().toISOString() }));
                var back = JSON.parse(localStorage.getItem(LICENSE_LS_KEY) || 'null');
                if (!back || back.key || back.keyInVault !== 'LICENSE_KEY') throw new Error('license marker read-back mismatch');
            } catch (e) {
                if (st) st.innerText = 'That key checks out, but this browser would not save it in the secure vault, so the demo is still running and your key was not stored anywhere else. Allow site storage, then press Activate again. Your key stays in the box.';
                return;
            }
            if (!licenseIsActive()) {
                if (st) st.innerText = 'That key checks out, but this browser would not save it (storage is full or blocked), so the demo is still running. Free up space or allow site storage, then paste the key again. Your key stays in the box.';
                return;
            }
            input.value = ''; // cleared only on verified success
            refreshLicenseUI();
            try { renderReviews(); } catch (e) {}
            if (st) st.innerText = legacy
                ? 'Licensed \u2014 Studio & Command Edition. Your earlier IDR key was accepted during the transition, and a signed replacement key is being emailed to you \u2014 use the new key next time. Your perpetual license does not expire: 20 included builds, then your own AI key, full team, approvals, every export format.'
                : 'Licensed \u2014 Studio & Command Edition. Your perpetual license is active: 20 included builds, then your own AI key, full team, approvals, every export format. No expiry, no subscription.';
        }
        function activateLicense() {
            if (TEST_MODE_UNLOCKED) return;
            var input = document.getElementById('license-key-input');
            var st = document.getElementById('license-status-line');
            if (!input) return;
            var key = (input.value || '').trim();
            if (!key) {
                if (st) st.innerText = 'Paste your license key first — it arrived by email after checkout.';
                return;
            }
            if (key.indexOf('IDIR1.') === 0) {
                var problem = licenseSignedKeyProblem(key);
                if (problem) {
                    if (st) st.innerText = LICENSE_ERROR_MESSAGES[problem === 'malformed' ? 'malformed_signed' : problem];
                    return; // malformed/wrong-product locally, input preserved, no network
                }
            } else if (!licenseIsLegacyKey(key)) {
                if (st) st.innerText = LICENSE_ERROR_MESSAGES.malformed;
                return; // input preserved
            }
            if (st) st.innerText = 'Checking your key…';
            fetch(LICENSE_VERIFY_URL, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ key: licenseIsLegacyKey(key) ? key.toUpperCase() : key })
            }).then(function (res) {
                return res.json().catch(function () { return null; }).then(function (data) {
                    if (res.ok && data && data.ok && data.valid !== false && data.edition === 'studio-command' && data.term === 'perpetual') {
                        licenseSaveAndShow(input, st, licenseIsLegacyKey(key) ? key.toUpperCase() : key, !!data.legacy);
                    } else if (res.ok && data && data.ok && typeof data.edition === 'string' && data.edition !== 'studio-command') {
                        // Server said ok for a DIFFERENT edition: never save,
                        // never clear the input, name it distinctly.
                        if (st) st.innerText = LICENSE_ERROR_MESSAGES.wrong_edition;
                    } else if (res.ok && data && data.ok) {
                        // Incomplete verdict (edition/term missing or term not
                        // perpetual): key was not properly checked, not refused.
                        if (st) st.innerText = LICENSE_ERROR_MESSAGES.server_not_configured;
                    } else if (data && (data.code || data.error) && LICENSE_ERROR_MESSAGES[data.code || data.error]) {
                        if (st) st.innerText = LICENSE_ERROR_MESSAGES[data.code || data.error];
                    } else if (res.status === 404 || res.status >= 500 || !data) {
                        // Unreadable verdict = not checked, never tampered.
                        licenseVerifyUnreachable(input, st, key);
                    } else {
                        if (st) st.innerText = data.message || LICENSE_ERROR_MESSAGES.tampered;
                    }
                });
            }).catch(function () { licenseVerifyUnreachable(input, st, key); });
        }
        function licenseVerifyUnreachable(input, st, key) {
            // Fail closed for NEW activation: no checksum or any other
            // client-side fallback ever activates a key. Legacy IDR- keys
            // activate only on exact issued-key server-record match.
            // The key was NOT checked; input preserved. An already-stored
            // Licensed state is untouched and stays Licensed offline.
            if (st) st.innerText = LICENSE_ERROR_MESSAGES.unreachable;
        }
        async function deactivateLicense() {
            if (TEST_MODE_UNLOCKED) return;
            var st = document.getElementById('license-status-line');
            // Tombstone first (masked, no key value): even if the vault
            // clear below cannot be verified, this device reads as
            // deactivated and the marker can never heal back. The
            // plaintext legacy copy, if any, dies with this write.
            try {
                localStorage.setItem(LICENSE_LS_KEY, JSON.stringify({ key: '', deactivated: true, edition: 'studio-command', term: 'perpetual', deactivatedAt: new Date().toISOString() }));
            } catch (e) {
                if (st) st.innerText = 'This browser would not save that change, so nothing was deactivated. Allow site storage, then press Deactivate again.';
                return;
            }
            var cleared = true;
            try {
                if (!window.BrainVault || !BrainVault.clear) throw new Error('vault-unavailable');
                await BrainVault.clear('LICENSE_KEY', 'Operator');
            } catch (e) { cleared = false; }
            refreshLicenseUI();
            try { renderReviews(); } catch (e) {}
            if (st) st.innerText = cleared
                ? 'Deactivated in this browser. Your perpetual license key stays in your license email if you want to activate again.'
                : 'Deactivated in this browser. The vault copy could not be cleared just now, but it will not reactivate this browser; your key stays in your license email.';
        }
        function openLicenseModal() {
            if (TEST_MODE_UNLOCKED) { ensureTestModeBanner(); return; }
            if (licenseIsActive()) { goToLicenseEntry(); return; }
            var m = document.getElementById('license-modal');
            if (m) m.classList.remove('hidden');
        }
        function closeLicenseModal() {
            var m = document.getElementById('license-modal');
            if (m) m.classList.add('hidden');
        }
        var LICENSE_MODAL_HTML = `<div id="license-modal" class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md hidden flex items-center justify-center p-4"><div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl"><h3 class="text-sm font-bold text-white mb-1">Studio &amp; Command Edition</h3><p class="text-xs text-slate-400 mb-4">The full iDIRECTOR.</p><div class="grid grid-cols-2 gap-3 mb-4"><div class="bg-slate-950/60 border border-slate-800 rounded-xl p-3"><h4 class="text-xs font-bold text-slate-200 mb-2">Free demo</h4><ul class="text-[11px] text-slate-400 space-y-1 list-disc list-inside"><li>2 free demo builds</li><li>Hero crew shown: Finn, Maya, Aria and Devon — 4 of 5 builders</li><li>Reviews view-only</li><li>Exports as .txt, demo watermark</li></ul></div><div class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3"><h4 class="text-xs font-bold text-amber-300 mb-2">Studio &amp; Command</h4><ul class="text-[11px] text-slate-300 space-y-1 list-disc list-inside"><li>20 included builds, then BYOK</li><li>All 5 builders + team builder</li><li>Full reviews with approvals</li><li>Every export format, no watermark</li></ul></div></div><p class="text-[11px] text-slate-400 mb-4">Perpetual founding license: no expiry, no subscription, and you will not be charged again for this license. Current price and checkout live on <a href="/pricing.html" class="text-amber-300 underline">Pricing</a>. 14-day full refund terms are on <a href="/refund.html" class="text-amber-300 underline">Refunds</a>. Secure checkout by Stripe. After checkout, your license key is emailed automatically from licenses@getidirector.com to the email you use at Stripe checkout — check spam if it does not arrive, and email licenses@getidirector.com if it still has not arrived; do not buy again. Activation is verified with our license server (internet needed once); this device then stays Licensed, including offline. Then open Settings &gt; Brain, paste your license key, and activate.</p><div class="flex items-center space-x-3"><a href="${LICENSE_CHECKOUT_URL}" target="_blank" rel="noopener noreferrer" class="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2 rounded-xl text-xs font-semibold">Continue to Secure Checkout</a><button onclick="goToLicenseEntry()" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold">I already have a key</button><button onclick="closeLicenseModal()" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold">Close</button></div></div></div>`;
        var LICENSE_SECTION_HTML = `<div id="license-section" class="p-4 bg-slate-950/60 border border-amber-500/30 rounded-xl"><h4 class="text-xs font-bold text-slate-200 mb-1">Studio &amp; Command Edition — license</h4><p class="text-[11px] text-slate-400">Free demo: 2 real builds per browser/IP, hero crew Finn, Maya, Aria and Devon shown (4 of 5 builders), reviews view-only, exports as .txt with a demo watermark. Studio &amp; Command: 20 included builds, then your own AI key, all 5 builders plus the team builder, full reviews with approvals, every export format, no watermark.</p><p class="text-[11px] text-slate-400 mt-1">Your key is a signed perpetual license, verified with our license server when you activate; this device then stays Licensed, including offline. Older IDR keys keep working during the 12-month transition and a signed replacement is emailed automatically. Keep that email — the same key can be re-entered if you switch browsers.</p><p class="text-[11px] text-slate-400 mb-4">Perpetual founding license: no expiry, no subscription, and you will not be charged again for this license. Current price and checkout live on <a href="/pricing.html" class="text-amber-300 underline">Pricing</a>. 14-day full refund terms are on <a href="/refund.html" class="text-amber-300 underline">Refunds</a>. Secure checkout by Stripe. After checkout, your license key is emailed automatically from licenses@getidirector.com. Then open Settings &gt; Brain, paste your license key, and activate.</p><div class="flex flex-wrap items-center gap-3 mt-3"><a id="license-checkout-link" href="${LICENSE_CHECKOUT_URL}" target="_blank" rel="noopener noreferrer" class="inline-block bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all">Continue to Secure Checkout</a><p id="license-checkout-note" class="text-[11px] text-slate-400">Your license key is emailed after checkout. If this browser is already Licensed, checkout is hidden so you do not buy again.</p></div><div class="flex space-x-2 mt-3"><input type="password" id="license-key-input" name="license-key" aria-label="License key" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Paste your license key" class="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500 font-mono"><button onclick="activateLicense()" class="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all">Activate</button><button onclick="deactivateLicense()" class="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all border border-slate-700">Deactivate</button></div><p id="license-status-line" class="text-[11px] text-slate-400 mt-1">No license saved in this browser yet — running the free demo.</p><p id="license-usage-line" class="text-[11px] text-slate-400 mt-1"></p></div>`;
        function licenseEnsureSection() {
            if (TEST_MODE_UNLOCKED) return false;
            if (document.getElementById('license-section')) return true;
            var help = document.getElementById('brain-key-help');
            if (help) { help.insertAdjacentHTML('afterend', LICENSE_SECTION_HTML); return true; }
            var brain = document.querySelector('#tab-brain .space-y-5');
            if (brain) { brain.insertAdjacentHTML('beforeend', LICENSE_SECTION_HTML); return true; }
            var hunt = document.getElementById('hunt-section');
            if (hunt) { hunt.insertAdjacentHTML('afterend', LICENSE_SECTION_HTML); return true; }
            var tab = document.getElementById('tab-brain');
            if (tab) { tab.insertAdjacentHTML('beforeend', LICENSE_SECTION_HTML); return true; }
            return false;
        }
        function goToLicenseEntry() {
            if (TEST_MODE_UNLOCKED) return;
            closeLicenseModal();
            try { switchTab('brain'); } catch (e) {}
            licenseEnsureSection();
            refreshLicenseUI();
            setTimeout(function () {
                var input = document.getElementById('license-key-input');
                if (!input) return;
                try { input.scrollIntoView({ block: 'center' }); } catch (e) { try { input.scrollIntoView(); } catch (e2) {} }
                try { input.focus({ preventScroll: true }); } catch (e) { try { input.focus(); } catch (e2) {} }
            }, 50);
        }
        (function licenseInjectUI() {
            if (TEST_MODE_UNLOCKED) { refreshLicenseUI(); return; }
            var btn = document.getElementById('sx-studio-slot') || document.querySelector('button[onclick="openNewTaskModal()"]');
            if (btn) btn.insertAdjacentHTML('beforebegin', '<button id="license-upgrade-btn" onclick="openLicenseModal()" class="bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-md transition-all"><svg class="sx-bolt" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="#2b1700" d="M9.2 1.1 3.4 8.6c-.2.3 0 .7.4.7h3.3l-1.1 5.4c-.1.5.5.8.8.4l6.1-7.6c.2-.3 0-.7-.4-.7H9.1l1.2-5.3c.1-.5-.6-.8-.9-.4z"/></svg> iDIRECTOR Studio</button><span id="license-badge" class="hidden text-[10px] bg-amber-500/20 text-amber-300 font-bold px-2.5 py-1 rounded-full border border-amber-500/40">★ Studio &amp; Command</span>');
            document.body.insertAdjacentHTML('beforeend', LICENSE_MODAL_HTML);
            licenseEnsureSection();
            refreshLicenseUI();
        })();
        // Control API: report the license; count every dispatch (never block here).
        if (window.iDirector && window.iDirector.getState) {
            var _licGetState = window.iDirector.getState;
            window.iDirector.getState = function () {
                var s = _licGetState();
                s.license = licenseState();
                return s;
            };
            var _licCreateDispatch = window.iDirector.createDispatch;
            window.iDirector.createDispatch = function (title, brief, assignee, skill) {
                var task = _licCreateDispatch(title, brief, assignee, skill);
                if (TEST_MODE_UNLOCKED && task && typeof task === 'object') task.testMode = true;
                /* Specs, critiques, patches, retries and refusals are not user builds. */
                return task;
            };
        }
        // Visitor entry points: the cap binds here.
        var _licSubmitNewTask = (typeof submitNewTask === 'function') ? submitNewTask : null;
        if (_licSubmitNewTask) submitNewTask = function () {
            var statusEl = document.getElementById('new-task-status');
            var status = statusEl ? statusEl.value : 'queued';
            if ((status === 'queued' || status === 'working') && !licenseCanDispatch()) {
                try { logActivity('Order refused at the New Task form: demo limit reached — 2 free demo builds per browser/IP.', 'error'); } catch (e) {}
                alert('Free demo limit reached — 2 demo builds per browser/IP. Studio & Command includes 20 builds; add your own AI key after that.');
                return;
            }
            return _licSubmitNewTask();
        };
        // Team Builder add form: in the demo only Devon may be added by hand.
        // Operator hires (window.__pendingHire) are the owner path and pass.
        var _licSubmitNewTeammate = (typeof submitNewTeammate === 'function') ? submitNewTeammate : null;
        if (_licSubmitNewTeammate) submitNewTeammate = function () {
            var pending = (typeof window !== 'undefined') ? (window.__pendingHire || null) : null;
            if (!pending && !licenseIsActive()) {
                var nameEl = document.getElementById('new-team-name');
                var name = nameEl ? (nameEl.value || '').trim() : '';
                if (name && LICENSE_DEMO_AGENTS.indexOf(name) === -1) {
                    alert('Free demo shows hero crew Finn, Maya and Devon — 3 of 5 builders. Upgrade to Studio & Command to build with all 5 builders.');
                    return;
                }
            }
            return _licSubmitNewTeammate();
        };
        // Reviews view-only in the demo: buttons + inputs disabled, with a note.
        // The approve/reject FUNCTIONS stay open (owner path via control API).
        var _licRenderReviewsInto = (typeof renderReviewsInto === 'function') ? renderReviewsInto : null;
        if (_licRenderReviewsInto) renderReviewsInto = function (list, idPrefix) {
            _licRenderReviewsInto(list, idPrefix);
            if (!list || licenseIsActive()) return;
            var note = document.createElement('div');
            note.className = 'bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 mb-3';
            note.setAttribute('data-license-note', 'demo');
            note.innerHTML = '<p class="text-xs text-amber-300">Free demo — reviews are view-only. Upgrade to the Studio &amp; Command Edition to approve with feedback.</p>';
            list.insertBefore(note, list.firstChild);
            var btns = list.querySelectorAll('button');
            for (var i = 0; i < btns.length; i++) {
                var t = (btns[i].innerText || btns[i].textContent || '').trim();
                if (t === 'Approve' || t.indexOf('Reject') === 0) btns[i].disabled = true;
            }
            var inputs = list.querySelectorAll('input');
            for (var j = 0; j < inputs.length; j++) inputs[j].disabled = true;
        };
        // Exports: demo downloads .txt with the watermark; licensed keeps .html.
        var _licDownloadDelivery = (typeof downloadDelivery === 'function') ? downloadDelivery : null;
        if (_licDownloadDelivery) downloadDelivery = function (id) {
            var rev = appState.reviews.find(function (r) { return r.id === id; });
            /* Release law: bundle bytes (incl. demo .txt) unlock only
               at director-approved or beyond — chair/Operator pending
               never downloads. Licensing flag/banner untouched. */
            var __dlOk = rev && rev.bundle
                ? (typeof window.releaseGateOk === 'function' && window.releaseGateOk(rev, 'download'))
                : (typeof window.bundleGateOk === 'function' && window.bundleGateOk(rev));
            if (!__dlOk) { alert('Download stopped: test this exact build in the Testing Room and approve that exact version first. Chair/Operator approval, prose, rejected, denied, or changed bytes cannot download.'); return; }
            if (!rev.content) return;
            if (licenseIsActive()) return _licDownloadDelivery(id);
            if (typeof window.__idirectorContainsSecret !== 'function' || window.__idirectorContainsSecret(rev.content)) {
                alert('Download stopped: this delivery looks like it contains a secret, so nothing was downloaded. Remove it and deliver again.');
                return;
            }
            var blob = new Blob([licenseWatermarkText(rev.content)], { type: 'text/plain' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = rev.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60) + '.txt';
            document.body.appendChild(a);
            a.click();
            a.remove();
        };
        var _licOpenDelivery = (typeof openDelivery === 'function') ? openDelivery : null;
        if (_licOpenDelivery) openDelivery = function (id) {
            var rev = appState.reviews.find(function (r) { return r.id === id; });
            var __openOk = rev && rev.bundle
                ? (typeof window.releaseGateOk === 'function' && window.releaseGateOk(rev, 'preview'))
                : (typeof window.bundleGateOk === 'function' && window.bundleGateOk(rev));
            if (!__openOk) { alert('Open stopped: only a previewed verified bundle can be opened. Prose, rejected, denied, or pending-unverified work is not buyer proof.'); return; }
            if (!String(rev.content || '').trim()) {
                alert('Open stopped: this delivery has no content to open yet. Nothing was lost.');
                return;
            }
            if (licenseIsActive()) return _licOpenDelivery(id);
            // Demo Open: always the in-page preview dialog, content
            // escaped as text with the demo watermark visible. A blob
            // tab showed nothing live Dec 17 and raw prose was read
            // as HTML; neither happens here.
            var __esc = function (t) { return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
            // Bundle delivery: show the build's files plainly,
            // never the raw envelope markers as if they were it.
            var __bundle = (typeof window.parseBundle === 'function') ? window.parseBundle(rev.content) : null;
            var __body;
            if (__bundle) {
                __body = '<p>Your team built <strong>' + __esc(__bundle.project) + '</strong> (' + __esc(__bundle.language) + '). ' + __bundle.files.length + ' file' + (__bundle.files.length === 1 ? '' : 's') + ' inside:</p>'
                    + '<ul>' + __bundle.files.map(function (fl) { return '<li>' + __esc(fl.path) + (fl.path === __bundle.entry ? ' — start here' : '') + '</li>'; }).join('') + '</ul>'
                    + '<p>Demo preview: download the watermarked copy, or upgrade to open and download the full build.</p>';
            } else if (/<<<BUNDLE|<<<FILE/.test(rev.content)) {
                __body = '<p>Open stopped: this bundle is malformed (its envelope does not parse), so it was not previewed as if complete. Nothing was lost.</p>';
            } else {
                __body = '<pre style="white-space:pre-wrap;font:14px/1.6 system-ui">' + __esc(rev.content) + '</pre>';
            }
            var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + __esc(rev.title || 'Delivery') + '</title></head>'
                + '<body style="font-family:system-ui;background:#0b1d3a;color:#f2f6ff;padding:24px">'
                + '<p style="color:#fbbf24;font-weight:700">' + __esc(LICENSE_WATERMARK) + '</p>'
                + '<h1 style="font-size:18px">' + __esc(rev.title || 'Delivery') + '</h1>'
                + __body + '</body></html>';
            if (typeof window.showDeliveryPreview === 'function') window.showDeliveryPreview(rev.title || 'your build', html);
            else alert('Open failed: the preview could not be shown. Nothing was lost.');

        };
        window.iDirectorLicenseKey = function () { var lic = licenseLoad(); return (lic && lic.key) ? lic.key : ''; };
        window.iDirectorLicense = {
            validateKey: licenseValidateKey,
            isActive: licenseIsActive,
            canDispatch: licenseCanDispatch,
            recordDispatch: licenseRecordDispatch,
            usage: licenseUsage,
            state: licenseState,
            watermarkText: licenseWatermarkText,
            watermarkHtml: licenseWatermarkHtml,
            activate: activateLicense,
            deactivate: deactivateLicense,
            gateEnabled: LICENSE_GATE_ENABLED,
            testMode: TEST_MODE_UNLOCKED,
            build: BUILD_FINGERPRINT,
            CHECKOUT_URL: TEST_MODE_UNLOCKED ? null : LICENSE_CHECKOUT_URL,
            licenseKey: function () { var lic = licenseLoad(); return (lic && lic.key) ? lic.key : ''; },
            DEMO_AGENTS: LICENSE_DEMO_AGENTS,
            DEMO_PER_DAY: LICENSE_DEMO_PER_DAY
        };
        window.__refreshLicenseUI = refreshLicenseUI;
        window.licenseCanDispatch = licenseCanDispatch;
        window.licenseIsActive = licenseIsActive;
        window.activateLicense = activateLicense;
        window.deactivateLicense = deactivateLicense;
        window.openLicenseModal = openLicenseModal;
        window.closeLicenseModal = closeLicenseModal;
        window.goToLicenseEntry = goToLicenseEntry;
    })();

