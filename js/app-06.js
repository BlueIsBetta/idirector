        // ---------- Round 17: built-in Operator Surface ----------
        function switchSurfaceView(which) {
            var views = ['team', 'dispatch', 'reviews'];
            views.forEach(function (v) {
                var el = document.getElementById('surface-view-' + v);
                if (el) el.classList.add('hidden');
                var btn = document.getElementById('surface-sub-' + v);
                if (btn) { btn.classList.remove('bg-indigo-600', 'text-white', 'shadow-sm'); btn.classList.add('text-slate-400'); }
            });
            var show = document.getElementById('surface-view-' + which);
            if (show) show.classList.remove('hidden');
            var active = document.getElementById('surface-sub-' + which);
            if (active) { active.classList.add('bg-indigo-600', 'text-white', 'shadow-sm'); active.classList.remove('text-slate-400'); }
            window.__surfaceView = which;
            if (which === 'team') renderTeamRoster();
            else if (which === 'dispatch') renderDispatchBoard();
            else if (which === 'reviews') renderReviews();
        }
        function surfaceAppend(role, text) {
            var thread = document.getElementById('surface-thread');
            if (!thread) return;
            var bubble = document.createElement('div');
            if (role === 'visitor') bubble.className = 'surface-visitor-msg bg-indigo-600 text-white rounded-xl px-3 py-2 text-xs max-w-[92%] ml-auto';
            else bubble.className = 'surface-op-msg bg-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 max-w-[92%]';
            bubble.textContent = text;
            if (role !== 'visitor') bubble.style.whiteSpace = 'pre-wrap';
            thread.appendChild(bubble);
            thread.scrollTop = thread.scrollHeight;
            try {
                if (window.OrderControl) {
                    var hist = OrderControl.loadChat();
                    hist.push({ role: role, text: String(text || '') });
                    OrderControl.saveChat(null, hist.slice(-200));
                }
            } catch (eChat) {}
        }
        function surfaceShowNoKey() {
            var thread = document.getElementById('surface-thread');
            if (!thread || document.getElementById('surface-nokey')) return;
            var note = document.createElement('div');
            note.id = 'surface-nokey';
            note.className = 'bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 text-xs text-amber-200 max-w-[92%]';
            note.innerHTML = `No brain key found yet. Head over to the Brain tab to link one up. <button onclick="switchTab('brain')" class="mt-1 block bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-semibold">Open the Brain tab</button>`;
            thread.appendChild(note);
            thread.scrollTop = thread.scrollHeight;
        }
        function anyBrainKeySaved() {
            // The banner means "no brain at all" — a saved key from ANY
            // provider counts, not just the preferred brain's (round 26:
            // a saved NVIDIA key alone used to trip this banner).
            if (window.__IDIRECTOR_SERVER_BRAIN__) return true;
            if (activeBrainKey().key) return true;
            if (getBrainConfig().key) return true;
            if (getMetaMuseConfig().key) return true;
            if (getNvidiaConfig().key) return true;
            return false;
        }
        function renderSurfaceView() {
            if (!anyBrainKeySaved() && window.__vaultKeysLoaded) surfaceShowNoKey();
            if (anyBrainKeySaved()) { var nk = document.getElementById('surface-nokey'); if (nk) nk.remove(); }
            try { if (window.__refreshHomeTruth) window.__refreshHomeTruth(); } catch (e) {}
            switchSurfaceView(window.__surfaceView || 'dispatch');
        }
        async function submitSurfaceOrder() {
            var input = document.getElementById('surface-director-input');
            if (!input) return;
            var order = input.value.trim();
            if (!order) return;
            surfaceAppend('visitor', order);
            try {
                await submitOperatorOrder('surface');
            } catch (err) {
                surfaceAppend('operator', 'Something went wrong while I ran that — try the order again.');
                return;
            }
            var reportEl = document.getElementById('op-report');
            var after = reportEl ? (reportEl.innerText || reportEl.textContent || '').trim() : '';
            var refusal = window.__lastRefusal;
            if (refusal && refusal.order === order && (Date.now() - refusal.at) < 120000) {
                window.__lastRefusal = null;
                surfaceAppend('operator', 'That order didn\'t go through — ' + firstSentence(refusal.reason));
                return;
            }
            if (window.__planJustPosted === order) { window.__planJustPosted = null; return; }
            if (!after || after === 'No report yet.') return;
            if (after.indexOf('need a key') !== -1) { surfaceShowNoKey(); return; }
            if (/decision is needed|Plan presented|Live board:|Stopped\./i.test(after)) surfaceAppend('operator', after);
            else surfaceAppend('operator', firstSentence(after));
        }
        // v2.38: the app always opens on Home — the front door — whatever
        // view was open last time. A first-time visitor and the Director
        // alike start at "What would you like to build?".
        (function () {
            var _surfaceOnload = window.onload;
            var _bootChainRan = false;
            function _visibleTabId() {
                try {
                    var open = document.querySelector('.tab-content:not(.hidden)');
                    return open && open.id ? open.id.replace(/^tab-/, '') : '';
                } catch (e) { return ''; }
            }
            function _runBootChain() {
                if (_bootChainRan) return;
                _bootChainRan = true;
                try { if (_surfaceOnload) _surfaceOnload(); } catch (e) {}
                try { if (typeof window.updateHomeStrip === 'function') window.updateHomeStrip(); } catch (e) {}
                try {
                    var pending = window.__pendingTab;
                    window.__pendingTab = null;
                    var visible = _visibleTabId();
                    if (visible && visible !== 'surface') {
                        /* The user already opened a tab (e.g. Settings):
                           never yank them back to Home. */
                    } else if (pending) switchTab(pending);
                    else switchTab('surface');
                } catch (e) {}
            }
            /* Hydrate at DOMContentLoaded (all app scripts parsed, DOM
               ready) instead of window load (images/fonts/CDN), so the
               board/license truth is not gated on subresources. The
               chain itself is unchanged and runs once only; window
               load stays as the fallback trigger. */
            window.onload = _runBootChain;
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _runBootChain);
            /* A queued Settings click opens now that the real switchTab
               exists: Settings has no seed-state render branch, so this
               cannot paint false counts. Other queued tabs replay in
               _runBootChain after saved state loads. */
            try {
                if (window.__pendingTab === 'settings') {
                    window.__pendingTab = null;
                    switchTab('settings');
                }
            } catch (e) {}
        })();
