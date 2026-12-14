/* v2.44c SELFTEST (creator Billy Fouts): ?selftest=1 only. Absent the
   parameter this block is inert — no DOM, no listeners, no payload
   execution. With it, two buttons run the exact bench fixtures through
   the real createDispatch/runDispatch pipeline with an in-memory stub
   brain (no key or config is read), then restore state and verify the
   restore. Evidence lives in the panel only, never in state. */
(function () {
    if (new URLSearchParams(window.location.search).get('selftest') !== '1') return;
    var BAD_FIXTURE = "PROJECT: iDIRECTOR Android\nFILE: settings.gradle\nrootProject.name = \"iDIRECTOR\"\ninclude \":app\"\nFILE: app/build.gradle\nandroid { compileSdk 34 }\nFILE: app/src/main/java/com/billyfouts/idirector/MainActivity.kt\nclass MainActivity\n";
    var GOOD_FIXTURE = "<<<BUNDLE {\"project\":\"assembly-fixture\",\"language\":\"javascript\",\"entry\":\"index.html\",\"libraries\":[\"three@0.187.0\"]}>>>\n<<<FILE index.html>>>\n<!DOCTYPE html>\n<html><head><meta charset=\"utf-8\"><title>Assembly Fixture</title>\n<style>html,body{margin:0;height:100%;overflow:hidden;background:#102040}.overlay{position:absolute;top:16px;left:16px;color:#fff;font-family:sans-serif;z-index:2}</style>\n</head><body>\n<div class=\"overlay\"><h1>Assembly fixture scene</h1><p>A benign Three.js scene that draws colored boxes.</p></div>\n<script type=\"module\" src=\"./scene.js\"><\/script>\n</body></html>\n<<<FILE scene.js>>>\nimport * as THREE from './lib/three.module.js';\nconst scene = new THREE.Scene();\nscene.background = new THREE.Color(0x102040);\nconst camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);\ncamera.position.set(0, 0, 6);\nconst renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });\nrenderer.setSize(innerWidth, innerHeight);\ndocument.body.appendChild(renderer.domElement);\nscene.add(new THREE.AmbientLight(0xffffff, 1.2));\nconst colors = [0xff3333, 0x33ff66, 0x3366ff, 0xffcc00, 0xff33cc, 0x00cccc];\nconst boxes = colors.map((c, i) => {\n  const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), new THREE.MeshStandardMaterial({ color: c }));\n  m.position.set(-2.5 + i, (i % 2) ? 0.9 : -0.9, 0);\n  scene.add(m);\n  return m;\n});\nconst light = new THREE.DirectionalLight(0xffffff, 2);\nlight.position.set(3, 4, 5);\nscene.add(light);\nfunction tick() { boxes.forEach((b, i) => { b.rotation.x += 0.01 + i * 0.002; b.rotation.y += 0.013; }); renderer.render(scene, camera); requestAnimationFrame(tick); }\ntick();\n<<<FILE lib/three.module.js>>>\nexport const FAKE_STUB = true; // seat-supplied fake\n<<<FILE manifest.json>>>\n{\"project\":\"fake\",\"files\":[],\"bundleDigest\":\"deadbeef\"}\n<<<END BUNDLE>>>";
    var LS_KEYS = ['idirector-app-state-v1', 'idirector-feed-v1', 'idirector-claims-v1', 'idirector-license-usage-v1'];
    var running = false;

    var panel = document.createElement('div');
    panel.id = 'idirector-selftest-panel';
    panel.setAttribute('style', 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#111827;color:#f9fafb;font-family:monospace;font-size:13px;padding:10px 14px;border-bottom:3px solid #f59e0b;max-height:70vh;overflow:auto;');
    panel.innerHTML = '<div id="idirector-selftest-banner" style="font-weight:bold;color:#fbbf24;">SELFTEST — machinery proof only: stub brain, exact bench fixtures, real dispatch pipeline, state restored after. Not product proof.</div>' +
        '<div style="margin:8px 0;"><button id="selftest-run-bad" type="button">Run known-bad</button> ' +
        '<button id="selftest-run-good" type="button">Run known-good</button></div>' +
        '<pre id="selftest-results" style="white-space:pre-wrap;margin:0;">SELFTEST ready. No run yet.</pre>';
    document.body.appendChild(panel);
    var resultsEl = document.getElementById('selftest-results');

    function pendingCount() { return appState.reviews.filter(function (r) { return r.status === 'pending'; }).length; }
    function sha256Hex(buf) {
        if (!window.crypto || !crypto.subtle) return Promise.resolve('unavailable (no crypto.subtle)');
        return crypto.subtle.digest('SHA-256', buf).then(function (h) {
            return Array.prototype.map.call(new Uint8Array(h), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        });
    }
    function zipEntries(buf) {
        var dv = new DataView(buf); var entries = []; var off = 0;
        while (off + 30 <= buf.byteLength && dv.getUint32(off, true) === 0x04034b50) {
            var size = dv.getUint32(off + 18, true);
            var nameLen = dv.getUint16(off + 26, true);
            var extraLen = dv.getUint16(off + 28, true);
            var name = new TextDecoder().decode(new Uint8Array(buf, off + 30, nameLen));
            var start = off + 30 + nameLen + extraLen;
            entries.push({ path: name, bytes: size, data: buf.slice(start, start + size) });
            off = start + size;
        }
        return entries;
    }

    async function run(kind) {
        var lines = [];
        function show() { resultsEl.textContent = lines.join('\n'); }
        if (running) { lines.push('SELFTEST REFUSED: a selftest run is already in progress.'); show(); return { refused: 'already-running' }; }
        if (window.__singleTabLock && window.__singleTabLock.isLocked()) {
            lines.push('SELFTEST REFUSED: this tab is READ-ONLY (single-tab lock). Run selftest in the primary tab.');
            show(); return { refused: 'read-only-tab' };
        }
        var busy = appState.tasks.filter(function (t) { return t.status === 'queued' || t.status === 'working'; });
        if (busy.length) {
            lines.push('SELFTEST REFUSED: board not idle — ' + busy.length + ' queued/working dispatch(es): ' +
                busy.map(function (t) { return '"' + t.title + '" (' + t.status + ')'; }).join(', ') + '. Nothing was stubbed or dispatched.');
            show(); return { refused: 'not-idle', busy: busy.length };
        }
        running = true;
        var fixture = kind === 'bad' ? BAD_FIXTURE : GOOD_FIXTURE;
        var title = kind === 'bad' ? 'SELFTEST known-bad broken-delivery check' : 'SELFTEST known-good three scene fixture';
        var brief = kind === 'bad' ? 'Android Kotlin ARCore bundle test' : 'Build the web three scene fixture bundle';
        var stateBefore = JSON.stringify(appState);
        var reviewsBefore = JSON.stringify(appState.reviews.map(function (r) { return [r.id, r.status, r.feedback || '']; }));
        var lsBefore = {};
        LS_KEYS.forEach(function (k) { lsBefore[k] = localStorage.getItem(k); });
        var pendingBefore = pendingCount();
        var origBrain = window.brainGenerate;
        var origResolve = window.resolveBrainFor;
        var origHasKey = window.hasAnyBrainKey;
        var origOrder = window.__pendingOriginalOrder;
        var calls = 0;
        var result = { kind: kind, calls: 0 };
        try {
            window.brainGenerate = async function () { calls++; return fixture; };
            window.resolveBrainFor = function () { return { provider: 'selftest', key: 'SELFTEST-STUB-NOT-A-KEY', model: 'selftest-fixture' }; };
            window.hasAnyBrainKey = function () { return true; };
            window.__pendingOriginalOrder = '';
            var task = window.iDirector.createDispatch(title, brief, 'Finn');
            await window.iDirector.runDispatch(task.id);
            var rev = null;
            for (var i = 0; i < appState.reviews.length; i++) { if (appState.reviews[i].title === title) { rev = appState.reviews[i]; break; } }
            result.calls = calls;
            result.taskStatus = task.status;
            lines.push('SELFTEST ' + kind.toUpperCase() + ' — actual pipeline result');
            lines.push('brain stub calls: ' + calls);
            lines.push('task status: ' + task.status);
            if (!rev) {
                lines.push('review: NONE CREATED — HAS ERRORS');
                result.review = null;
            } else {
                result.review = { status: rev.status, verified: rev.verified === true, checkErrors: rev.checkErrors || [], feedback: rev.feedback || '', line: pendingReviewLine(rev) };
                lines.push('review status: ' + rev.status);
                lines.push('verified: ' + (rev.verified === true));
                lines.push('line: ' + pendingReviewLine(rev));
                lines.push('check errors: ' + ((rev.checkErrors && rev.checkErrors.length) ? rev.checkErrors.join('; ') : '(none)'));
                lines.push('feedback: ' + (rev.feedback || '(none)'));
                if (kind === 'good') {
                    var asm = await assembleDelivery(rev.content);
                    result.assemblyOk = !!(asm && asm.ok);
                    if (asm && asm.ok) {
                        result.bundleDigest = asm.manifest && asm.manifest.bundleDigest;
                        result.files = asm.manifest.files.map(function (f) { return { path: f.path, bytes: f.bytes, sha256: f.sha256 }; });
                        lines.push('assembly: ok, project ' + asm.project + ', bundleDigest ' + result.bundleDigest);
                        result.files.forEach(function (f) { lines.push('  file ' + f.path + ' ' + f.bytes + ' bytes sha256 ' + f.sha256); });
                        var blob = buildBundleZip(asm);
                        var buf = await blob.arrayBuffer();
                        var entries = zipEntries(buf);
                        result.zipBytes = buf.byteLength;
                        result.zipEntries = [];
                        lines.push('ZIP: ' + buf.byteLength + ' bytes, ' + entries.length + ' entries');
                        for (var e = 0; e < entries.length; e++) {
                            var h = await sha256Hex(entries[e].data);
                            result.zipEntries.push({ path: entries[e].path, bytes: entries[e].bytes, sha256: h });
                            lines.push('  zip ' + entries[e].path + ' ' + entries[e].bytes + ' bytes sha256 ' + h);
                        }
                        var a = document.createElement('a');
                        a.href = URL.createObjectURL(blob);
                        a.download = 'selftest-' + String(asm.project || 'bundle').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.zip';
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        result.downloadTrigger = a.download;
                        lines.push('download trigger: clicked ' + a.download + ' (evidence in panel only, never written to state)');
                        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
                    } else {
                        lines.push('assembly: FAILED — ' + ((asm && asm.errors) || []).join('; '));
                    }
                } else {
                    lines.push('ZIP: none — intake refused the delivery');
                }
            }
            result.pendingDelta = pendingCount() - pendingBefore;
            lines.push('pending Decisions delta: ' + result.pendingDelta);
        } catch (err) {
            result.error = String(err && err.message ? err.message : err);
            lines.push('SELFTEST ERROR: ' + result.error);
        } finally {
            window.brainGenerate = origBrain;
            window.resolveBrainFor = origResolve;
            window.hasAnyBrainKey = origHasKey;
            window.__pendingOriginalOrder = origOrder;
            var restored = JSON.parse(stateBefore);
            Object.keys(appState).forEach(function (k) { delete appState[k]; });
            Object.assign(appState, restored);
            LS_KEYS.forEach(function (k) {
                if (lsBefore[k] === null) localStorage.removeItem(k);
                else localStorage.setItem(k, lsBefore[k]);
            });
            try { renderDispatchBoard(); } catch (e) {}
            try { renderReviews(); } catch (e) {}
            try { renderActivityLog(); } catch (e) {}
            var stateOk = JSON.stringify(appState) === stateBefore;
            var reviewsOk = JSON.stringify(appState.reviews.map(function (r) { return [r.id, r.status, r.feedback || '']; })) === reviewsBefore;
            var lsOk = LS_KEYS.every(function (k) { return localStorage.getItem(k) === lsBefore[k]; });
            var stubsOk = window.brainGenerate === origBrain && window.resolveBrainFor === origResolve && window.hasAnyBrainKey === origHasKey;
            result.restore = { state: stateOk, reviews: reviewsOk, localStorage: lsOk, stubs: stubsOk, verified: stateOk && reviewsOk && lsOk && stubsOk };
            lines.push('restore: state ' + (stateOk ? 'exact' : 'MISMATCH') + ', old reviews ' + (reviewsOk ? 'untouched' : 'CHANGED') +
                ', localStorage ' + (lsOk ? 'exact' : 'MISMATCH') + ', stubs ' + (stubsOk ? 'removed' : 'STILL INSTALLED'));
            lines.push(result.restore.verified ? 'RESTORE VERIFIED' : 'RESTORE FAILED — HAS ERRORS');
            running = false;
            window.__selftest.last = result;
            show();
        }
        return result;
    }

    document.getElementById('selftest-run-bad').addEventListener('click', function () { run('bad'); });
    document.getElementById('selftest-run-good').addEventListener('click', function () { run('good'); });
    window.__selftest = { run: run, fixtures: { bad: BAD_FIXTURE, good: GOOD_FIXTURE }, last: null, isRunning: function () { return running; } };
})();
