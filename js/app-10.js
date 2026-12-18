/* Stitch stage live sync: status delegated to app-49 single source;
   progress below reads real board counts only. */
(function () {
    function pad(x) { return String(x).padStart(2, '0'); }
    function sync() {
        try {
            /* Status truth has ONE source: __refreshHomeTruth (app-49)
               derives Operator/voice/cue/clock/crew/health from the
               license, saved keys, the observed brain record and real
               working tasks. This sync never invents LISTENING or a
               wall-clock timer; before app-49 loads, Checking stands. */
            if (window.__refreshHomeTruth) window.__refreshHomeTruth();
            var counts = ['queued', 'working', 'blocked', 'done'].map(function (k) {
                var el = document.getElementById('surface-count-' + k);
                return el ? (parseInt(el.textContent, 10) || 0) : 0;
            });
            var total = counts.reduce(function (a, b) { return a + b; }, 0);
            /* Progress % is real only while work is actually working
               and a board denominator exists. Idle/offline/checking
               shows \u2014, never a manufactured 0%. */
            var pct = (counts[1] > 0 && total > 0) ? Math.round(counts[3] / total * 100) : null;
            var bar = document.getElementById('sx-cue-progress');
            if (bar) bar.style.width = (pct === null ? 0 : pct) + '%';
            var pctEl = document.getElementById('sx-cue-pct');
            if (pctEl) pctEl.textContent = pct === null ? '\u2014' : pct + '%';
        } catch (e) {}
    }
    setInterval(sync, 250); sync();
})();
