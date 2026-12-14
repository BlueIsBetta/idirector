/* Stitch stage live sync: cue/voice/progress read real state only. */
(function () {
    function pad(x) { return String(x).padStart(2, '0'); }
    function sync() {
        try {
            var host = document.getElementById('living-operator-avatar');
            var state = host ? (host.getAttribute('data-state') || 'listening') : 'listening';
            var v = document.getElementById('sx-voice-label');
            if (v) v.textContent = state.toUpperCase();
            var cue = document.getElementById('sx-cue-label');
            if (cue) cue.textContent = 'CUE 01 · ' + (state === 'listening' ? 'STANDBY' : state.toUpperCase());
            var now = new Date();
            var clock = document.getElementById('sx-cue-clock');
            if (clock) clock.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' +
                pad(now.getSeconds()) + ':' + pad(Math.floor(now.getMilliseconds() / 10));
            var counts = ['queued', 'working', 'blocked', 'done'].map(function (k) {
                var el = document.getElementById('surface-count-' + k);
                return el ? (parseInt(el.textContent, 10) || 0) : 0;
            });
            var total = counts.reduce(function (a, b) { return a + b; }, 0);
            var pct = total ? Math.round(counts[3] / total * 100) : 0;
            var bar = document.getElementById('sx-cue-progress');
            if (bar) bar.style.width = pct + '%';
            var pctEl = document.getElementById('sx-cue-pct');
            if (pctEl) pctEl.textContent = pct + '%';
        } catch (e) {}
    }
    setInterval(sync, 250); sync();
})();
