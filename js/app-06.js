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
            thread.appendChild(bubble);
            thread.scrollTop = thread.scrollHeight;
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
            if (activeBrainKey().key) return true;
            if (getBrainConfig().key) return true;
            if (getDeepSeekConfig().key) return true;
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
            surfaceAppend('operator', firstSentence(after));
        }
        // v2.38: the app always opens on Home — the front door — whatever
        // view was open last time. A first-time visitor and the Director
        // alike start at "What would you like to build?".
        (function () {
            var _surfaceOnload = window.onload;
            window.onload = function () {
                if (_surfaceOnload) _surfaceOnload();
                try { switchTab('surface'); } catch (e) {}
            };
        })();
