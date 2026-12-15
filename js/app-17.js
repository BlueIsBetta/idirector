/* iDIRECTOR L4 API/data/error-states fix (Billy Fouts, Dec 11 2026).
   DeepSeek L4 test run live: Maya spec and Finn build lease-timed
   out, patch loop, no approved output. Same root shape as L3: no
   proven skeleton for this route, huge prompt, slow provider burn.
   Corrections merged, not rebuilt: (1) proven weather skeleton seed
   in the exact bundle envelope with a DETERMINISTIC stub API (no
   network, no key, fixed fixtures/delays: Austin 72F Sunny success,
   loading, 500-then-retry, empty, stale last-good, malformed,
   timeout, unknown-city 404, duplicate saved city, negative/invalid
   temperature, empty city — negative errors verbatim); (2) async
   self-tests render PASS lines into #test-output and set
   window.__idirectorHarness {done, ok, lines} only when finished;
   the sandbox harness gate awaits that completion and grades the
   RENDERED output text, fail-closed — PASS strings sitting in
   source are never output evidence (false-clean denial);
   (3) compact prompt, fast-first routing/per-provider timeouts and
   smaller per-file chunks, same proven machinery as the L3 fix. */
(function () {
  'use strict';
  var FILES = ['index.html', 'app.js', 'styles.css', 'README.md'];
  var SEED = {
    'index.html': [
      '<!DOCTYPE html>',
      '<html lang="en"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>Weather Page</title><link rel="stylesheet" href="./styles.css"></head>',
      '<body><main>',
      '<h1 id="app-title">Weather Page</h1>',
      '<form id="weather-form">',
      '<label>City <input id="city-input" value="Austin"></label>',
      '<button type="submit" id="load-button">Load forecast</button>',
      '<button type="button" id="retry-button" hidden>Retry</button>',
      '<button type="button" id="save-city-button">Save city</button>',
      '</form>',
      '<p id="status-line" role="status"></p>',
      '<p id="result-line"></p>',
      '<p id="saved-cities"></p>',
      '<h2>Self-test output</h2><pre id="test-output"></pre>',
      '</main><script src="./app.js"><' + '/script></body></html>'
    ].join('\n'),
    'app.js': [
      '/* EDIT ONLY HERE: title/labels for the order. Keep the stub API,',
      '   every state handler, and the async self-tests below unchanged. */',
      "var CONFIG = { title: 'Weather Page', defaultCity: 'Austin' };",
      '/* Deterministic stub API: no network, no key, fixed fixtures and',
      '   fixed delays, so every run produces identical output. */',
      'var stubAttempts = {};',
      'function tickDelay(ticks) { var p = Promise.resolve();',
      '  for (var i = 0; i < ticks; i++) p = p.then(function () {}); return p; }',
      'async function fetchWeather(city, scenario) {',
      '  var name = String(city || "").trim();',
      '  if (!name) throw new Error("city is required");',
      '  scenario = scenario || "success";',
      '  stubAttempts[scenario] = (stubAttempts[scenario] || 0) + 1;',
      '  /* Tick delays, not wall timers: deterministic ordering, and',
      '     async completion cannot be starved by sandbox timer throttling. */',
      '  if (scenario === "timeout") { await tickDelay(1000); }',
      '  else { await tickDelay(5); }',
      '  if (scenario === "failure" && stubAttempts[scenario] === 1)',
      '    throw new Error("weather service failed (500)");',
      '  if (scenario === "empty") return null;',
      '  if (scenario === "malformed") return "{not json";',
      '  if (scenario === "negative") return { city: "Austin", tempF: -500, condition: "Sunny" };',
      '  if (scenario === "unknown" || name.toLowerCase() !== "austin")',
      '    throw new Error("city not found (404)");',
      '  return { city: "Austin", tempF: 72, condition: "Sunny" };',
      '}',
      'function withTimeout(promise, ticks) {',
      '  return Promise.race([promise, tickDelay(ticks).then(function () {',
      '    throw new Error("weather request timed out"); })]);',
      '}',
      'function validateWeather(data) {',
      '  if (data === null || data === undefined) return null;',
      '  var parsed = data;',
      '  if (typeof data === "string") {',
      '    try { parsed = JSON.parse(data); }',
      '    catch (e) { throw new Error("malformed weather data"); }',
      '  }',
      '  if (!parsed || typeof parsed.city !== "string" || typeof parsed.condition !== "string")',
      '    throw new Error("malformed weather data");',
      '  if (typeof parsed.tempF !== "number" || !isFinite(parsed.tempF) ||',
      '      parsed.tempF < -459.67 || parsed.tempF > 140)',
      '    throw new Error("invalid temperature");',
      '  return parsed;',
      '}',
      'function saveCity(list, city) {',
      '  var name = String(city || "").trim();',
      '  if (!name) return list.slice();',
      '  var exists = list.some(function (c) { return c.toLowerCase() === name.toLowerCase(); });',
      '  return exists ? list.slice() : list.concat([name]);',
      '}',
      'var state = { lastGood: null, savedCities: [] };',
      'function el(id) { return document.getElementById(id); }',
      'function renderSaved() {',
      '  el("saved-cities").textContent = state.savedCities.length',
      '    ? "Saved: " + state.savedCities.join(", ") : "";',
      '}',
      'async function loadWeather(city, scenario) {',
      '  el("status-line").textContent = "Loading...";',
      '  el("retry-button").hidden = true;',
      '  try {',
      '    var raw = await withTimeout(fetchWeather(city, scenario), 50);',
      '    var data = validateWeather(raw);',
      '    if (!data) {',
      '      el("result-line").textContent = "";',
      '      el("status-line").textContent = "No forecast available.";',
      '      return { empty: true };',
      '    }',
      '    state.lastGood = data;',
      '    el("result-line").textContent = data.city + " " + data.tempF + "F " + data.condition;',
      '    el("status-line").textContent = "Loaded.";',
      '    return { data: data };',
      '  } catch (e) {',
      '    var message = e && e.message ? e.message : String(e);',
      '    el("retry-button").hidden = false;',
      '    if (state.lastGood) {',
      '      el("result-line").textContent = state.lastGood.city + " " + state.lastGood.tempF +',
      '        "F " + state.lastGood.condition + " (stale)";',
      '      el("status-line").textContent = "Refresh failed: " + message +',
      '        " — showing last good result (stale).";',
      '    } else {',
      '      el("result-line").textContent = "";',
      '      el("status-line").textContent = "Error: " + message;',
      '    }',
      '    return { error: message };',
      '  }',
      '}',
      'async function runSelfTests() {',
      '  var lines = [];',
      '  function check(name, ok) { lines.push((ok ? "PASS " : "FAIL ") + name);',
      '    el("test-output").textContent = lines.join("\\n"); return ok; }',
      '  var all = true;',
      '  stubAttempts = {}; state.lastGood = null;',
      '  var pending = loadWeather("Austin", "success");',
      '  all = check("loading shown before success",',
      '    el("status-line").textContent === "Loading...") && all;',
      '  var okRes = await pending;',
      '  all = check("success Austin 72F Sunny", !!okRes.data &&',
      '    el("result-line").textContent === "Austin 72F Sunny") && all;',
      '  stubAttempts = {}; state.lastGood = null;',
      '  var failRes = await loadWeather("Austin", "failure");',
      '  var failShown = el("status-line").textContent === "Error: weather service failed (500)" &&',
      '    el("retry-button").hidden === false;',
      '  var retryRes = await loadWeather("Austin", "failure");',
      '  all = check("failure shows error and retry recovers Austin 72F Sunny",',
      '    !!failRes.error && failShown && !!retryRes.data &&',
      '    el("result-line").textContent === "Austin 72F Sunny") && all;',
      '  state.lastGood = null;',
      '  var emptyRes = await loadWeather("Austin", "empty");',
      '  all = check("empty result shown plainly: " + el("status-line").textContent,',
      '    emptyRes.empty === true && el("status-line").textContent === "No forecast available.") && all;',
      '  stubAttempts = {};',
      '  await loadWeather("Austin", "success");',
      '  stubAttempts = {};',
      '  var staleRes = await loadWeather("Austin", "failure");',
      '  all = check("stale last good kept marked stale: " + el("result-line").textContent,',
      '    !!staleRes.error && el("result-line").textContent === "Austin 72F Sunny (stale)") && all;',
      '  state.lastGood = null;',
      '  await loadWeather("Austin", "malformed");',
      '  all = check("malformed data rejected verbatim: " + el("status-line").textContent,',
      '    el("status-line").textContent === "Error: malformed weather data") && all;',
      '  await loadWeather("Austin", "timeout");',
      '  all = check("timeout shown verbatim: " + el("status-line").textContent,',
      '    el("status-line").textContent === "Error: weather request timed out") && all;',
      '  await loadWeather("Nowhere", "unknown");',
      '  all = check("unknown city 404 verbatim: " + el("status-line").textContent,',
      '    el("status-line").textContent === "Error: city not found (404)") && all;',
      '  var saved = saveCity(saveCity([], "Austin"), "austin");',
      '  all = check("duplicate saved city does not duplicate",',
      '    saved.length === 1 && saved[0] === "Austin") && all;',
      '  await loadWeather("Austin", "negative");',
      '  all = check("negative temperature rejected verbatim: " + el("status-line").textContent,',
      '    el("status-line").textContent === "Error: invalid temperature") && all;',
      '  await loadWeather("", "success");',
      '  all = check("empty city rejected verbatim: " + el("status-line").textContent,',
      '    el("status-line").textContent === "Error: city is required") && all;',
      '  lines.push(all ? "ALL TESTS RAN CLEAN" : "TESTS FAILED");',
      '  el("test-output").textContent = lines.join("\\n");',
      '  window.__idirectorHarness = { done: true, ok: all, lines: lines.slice() };',
      '  return lines;',
      '}',
      'function init() {',
      '  el("app-title").textContent = CONFIG.title;',
      '  document.title = CONFIG.title;',
      '  window.__idirectorHarness = { done: false, ok: false, lines: [] };',
      '  el("weather-form").addEventListener("submit", function (ev) {',
      '    ev.preventDefault();',
      '    loadWeather(el("city-input").value, "success");',
      '  });',
      '  el("retry-button").addEventListener("click", function () {',
      '    loadWeather(el("city-input").value, "success");',
      '  });',
      '  el("save-city-button").addEventListener("click", function () {',
      '    state.savedCities = saveCity(state.savedCities, el("city-input").value);',
      '    renderSaved();',
      '  });',
      '  runSelfTests().then(function () {',
      '    stubAttempts = {}; state.lastGood = null;',
      '    return loadWeather(CONFIG.defaultCity, "success");',
      '  });',
      '}',
      'if (typeof document !== "undefined" && document.getElementById("weather-form")) init();',
      'if (typeof window !== "undefined") window.__weatherApp = { fetchWeather: fetchWeather,',
      '  validateWeather: validateWeather, saveCity: saveCity, loadWeather: loadWeather,',
      '  runSelfTests: runSelfTests };'
    ].join('\n'),
    'styles.css': [
      'body { font-family: system-ui, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }',
      'main { max-width: 560px; margin: 32px auto; padding: 20px; background: #fff;',
      '  border: 1px solid #e2e8f0; border-radius: 14px; }',
      'form { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }',
      'label { display: flex; flex-direction: column; font-size: 12px; gap: 4px; }',
      'input { padding: 8px; border: 1px solid #cbd5e1; border-radius: 8px; }',
      'button { padding: 8px 14px; border: 0; border-radius: 8px; background: #4f46e5; color: #fff; cursor: pointer; }',
      'pre { background: #0f172a; color: #34d399; padding: 12px; border-radius: 10px; overflow: auto; }'
    ].join('\n'),
    'README.md': [
      '# Weather Page (creator: Billy Fouts)',
      '',
      'Open `index.html` in a browser. The forecast loads from a deterministic',
      'stub API inside `app.js` — no network, no API key, identical output on',
      'every run (Austin 72F Sunny). Loading, success, failure with retry,',
      'empty, stale last-good, malformed data, timeout, and unknown-city 404',
      'states are all handled plainly; negative errors are shown verbatim.',
      '',
      'Async self-test output renders on load under "Self-test output": PASS',
      'lines for every state above ending with ALL TESTS RAN CLEAN, and',
      '`window.__idirectorHarness` reports done only when the tests finish.',
      '',
      'Files: `index.html` (entry), `app.js` (stub API + states + tests),',
      '`styles.css`. No build step, no network, no libraries.'
    ].join('\n')
  };
  var REQUIRED_OUTPUT = [
    'PASS loading shown before success',
    'PASS success Austin 72F Sunny',
    'PASS failure shows error and retry recovers Austin 72F Sunny',
    'PASS empty result shown plainly: No forecast available.',
    'PASS stale last good kept marked stale: Austin 72F Sunny (stale)',
    'PASS malformed data rejected verbatim: Error: malformed weather data',
    'PASS timeout shown verbatim: Error: weather request timed out',
    'PASS unknown city 404 verbatim: Error: city not found (404)',
    'PASS duplicate saved city does not duplicate',
    'PASS negative temperature rejected verbatim: Error: invalid temperature',
    'PASS empty city rejected verbatim: Error: city is required',
    'ALL TESTS RAN CLEAN'
  ];
  function seedBundle() {
    return '<<<BUNDLE {"project":"weather-stub-app","language":"html","entry":"index.html","required_files":["index.html","app.js","styles.css","README.md"]}>>>\n' +
      FILES.map(function (f) { return '<<<FILE ' + f + '>>>\n' + SEED[f]; }).join('\n') +
      '\n<<<END BUNDLE>>>';
  }
  function isWeather(text) {
    var t = String(text || '').toLowerCase();
    if (/(idrop|webxr|immersive|augmented reality|hit-test|arcore|kotlin|gradle)/.test(t)) return false;
    return /test ladder level 4\b|weather page|weather app|forecast data|stubbed weather|api \+ data|api\/data\/error|error states/.test(t);
  }
  function routing() {
    /* Same fast-first caps as the L3 fix: one slow provider can
       never burn the whole dispatch lease again. */
    return {
      first: { routeOrder: ['nvidia', 'gemini', 'deepseek', 'metamuse'], timeoutMs: 60000, maxProviders: 2 },
      chunk: { routeOrder: ['nvidia', 'gemini', 'deepseek', 'metamuse'], timeoutMs: 45000, maxProviders: 2 },
      patch: { routeOrder: ['nvidia', 'gemini', 'deepseek', 'metamuse'], timeoutMs: 60000, maxProviders: 2 }
    };
  }
  function prompt(orderText) {
    return 'PATCH-ONLY PROVEN-SKELETON WORKFLOW (API/data/error states, deterministic weather stub): ' +
      'do NOT invent a project from scratch, do NOT call a real network API, and do NOT add files or features. ' +
      'Start from the exact proven skeleton bundle below, edit ONLY the marked CONFIG/title/labels in app.js ' +
      '(and the matching title in index.html/README.md), keep every stub fixture, state handler, async self-test, ' +
      'harness flag, file, header field, and envelope line, and return the COMPLETE bundle, nothing outside it. ' +
      'The async self-tests must finish and render PASS lines (success Austin 72F Sunny, negative errors verbatim) ' +
      'ending in ALL TESTS RAN CLEAN, setting window.__idirectorHarness done only at completion — the sandbox ' +
      'harness gate awaits that and grades the rendered output, fail-closed. Exact seed:\n<<<PATCH-ONLY SEED START>>>\n' +
      seedBundle() + '\n<<<PATCH-ONLY SEED END>>>\n' +
      'RULES: (1) exactly the four <<<FILE blocks index.html, app.js, styles.css, README.md as actual bundle ' +
      'files; mentioning a filename in prose is a denial. (2) Deterministic stub only: no network, no API key, ' +
      'no randomness in fixtures or tests. (3) Loading/success/failure+retry/empty/stale/malformed/timeout/404 ' +
      'states and verbatim negative errors stay working. (4) On any retry/patch round the prior delivery is ' +
      'handed back verbatim — edit THAT complete artifact and return it complete. (5) Keep it small.';
  }
  function compactPrompt(orderText, title, brief) {
    return 'You are Finn, software engineer. One small job, real artifact only.\n' +
      'Director order (verbatim): ' + String(orderText || title || '') + '\n' +
      (brief ? 'Brief: ' + String(brief).slice(0, 1200) + '\n' : '') +
      prompt(orderText);
  }
  function parseFiles(text) {
    var files = {}, re = /<<<FILE\s+(.+?)>>>\n([\s\S]*?)(?=\n<<<FILE\s|\n<<<END BUNDLE>>>|$)/g, m;
    while ((m = re.exec(String(text || '')))) files[m[1].trim()] = m[2].replace(/\n$/, '');
    return files;
  }
  function sanitizeChunk(path, text) { if (window.__pyCleanChunk) { var __cc = window.__pyCleanChunk(path, text); if (__cc !== null) return __cc; }
    var t = String(text || '');
    var files = parseFiles(t);
    if (files[path]) t = files[path];
    t = t.replace(/^\s*```[a-z]*\n/i, '').replace(/\n```\s*$/, '').trim();
    return t;
  }
  function chunkOk(path, content) { if (/\.py$/.test(String(path)) && window.__pyProsePrefix && window.__pyProsePrefix(content)) return false; if (/\.py$/.test(String(path)) && window.__pyParses && !window.__pyParses(content)) return false;
    if (!content || content.trim().length < 40) return false;
    if (/<<<BUNDLE|<<<FILE|<<<END BUNDLE>>>/.test(content)) return false;
    if (/\bTODO\b|placeholder|lorem ipsum/i.test(content)) return false;
    if (path === 'index.html') return /app\.js/.test(content) && /styles\.css/.test(content) &&
      /test-output/.test(content) && /retry/i.test(content);
    if (path === 'app.js') return /fetchWeather/.test(content) && /__idirectorHarness/.test(content) &&
      /ALL TESTS RAN CLEAN/.test(content) && /Austin/.test(content) && /72/.test(content) &&
      /malformed weather data/.test(content) && /weather request timed out/.test(content) &&
      /city not found \(404\)/.test(content) && /invalid temperature/.test(content) &&
      !/fetch\(\s*['"]https?:/.test(content);
    if (path === 'styles.css') return /\{[^}]*\}/.test(content);
    if (path === 'README.md') return /index\.html/.test(content);
    return true;
  }
  /* Smaller chunks, same proven shape as L3: one small parallel
     call per file editing seed/prior verbatim; a failed chunk keeps
     its base file and is named in filesFromSeed — artifact always
     lands, fallback recorded, never hidden. */
  async function chunkedBuild(opts) {
    opts = opts || {};
    var prior = parseFiles(opts.priorDelivery || '');
    var base = {};
    FILES.forEach(function (f) { base[f] = prior[f] && chunkOk(f, prior[f]) ? prior[f] : SEED[f]; });
    var fromSeat = [], fromSeed = [], errors = [];
    var results = await Promise.all(FILES.map(async function (path) {
      var chunkPrompt = 'PATCH-ONLY CHUNK — return ONLY the complete contents of ' + path +
        ', nothing else: no envelope, no fences, no explanation.\n' +
        'Director order: ' + String(opts.orderText || '').slice(0, 600) + '\n' +
        (opts.errors && opts.errors.length ? 'Fix these exact rejection reasons: ' + opts.errors.join('; ') + '\n' : '') +
        'Edit ONLY the marked CONFIG/title/labels for the order; keep every stub fixture, state handler, ' +
        'async self-test, and harness flag. Current ' + path + ' (verbatim — edit THIS):\n' + base[path];
      try {
        var text = await opts.callBrain(chunkPrompt, routing().chunk);
        var content = sanitizeChunk(path, text);
        if (!chunkOk(path, content)) throw new Error('chunk ' + path + ' failed shape checks');
        fromSeat.push(path);
        return { path: path, content: content };
      } catch (e) {
        fromSeed.push(path);
        errors.push(path + ': ' + (e && e.message ? e.message : e));
        return { path: path, content: base[path] };
      }
    }));
    var byPath = {};
    results.forEach(function (r) { byPath[r.path] = r.content; });
    var bundle = '<<<BUNDLE {"project":"weather-stub-app","language":"html","entry":"index.html","required_files":["index.html","app.js","styles.css","README.md"]}>>>\n' +
      FILES.map(function (f) { return '<<<FILE ' + f + '>>>\n' + byPath[f]; }).join('\n') +
      '\n<<<END BUNDLE>>>';
    return { bundle: bundle, filesFromSeat: fromSeat.sort(), filesFromSeed: fromSeed.sort(),
      errors: errors, at: new Date().toISOString() };
  }
  window.WeatherFix = { files: FILES, seed: SEED, seedBundle: seedBundle,
    requiredOutput: REQUIRED_OUTPUT, isWeather: isWeather, routing: routing,
    prompt: prompt, compactPrompt: compactPrompt, parseFiles: parseFiles,
    chunkOk: chunkOk, chunkedBuild: chunkedBuild };
})();

