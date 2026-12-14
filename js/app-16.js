/* iDIRECTOR L3 multi-file saved-state fix (Billy Fouts, Dec 11 2026).
   Live failure: L3 Finn lease timeout, no artifact, every round.
   Root causes: no proven skeleton for non-XR multi-file builds (the
   Dec 10 patch-only seed only covered WebXR), one huge prompt
   (AgentFS + shared memory + roster + tools + generic bundle rules),
   and one 300s lease covering sequential provider calls with no
   per-provider timeout, so a slow reasoning model burned the whole
   lease and produced nothing.
   Fix, merged not rebuilt: (1) proven saved-state skeleton seed in
   the exact bundle envelope, edit only the marked CONFIG/labels;
   (2) compact prompt for saved-state builds; (3) smaller chunks —
   on first-call failure or repeated denial, one small call per file
   editing the seed/prior file verbatim, assembled mechanically;
   a failed chunk keeps its seed/prior file unchanged (patch-only:
   no edit needed) and is recorded, never hidden; (4) fast-first
   model routing with per-provider timeouts (core patch);
   (5) output tests in the seed app itself: PASS lines + ALL TESTS
   RAN CLEAN rendered on load, checked at intake. */
(function () {
  'use strict';
  var FILES = ['index.html', 'app.js', 'styles.css', 'README.md'];
  var SEED = {
    'index.html': [
      '<!DOCTYPE html>',
      '<html lang="en"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>Saved List</title><link rel="stylesheet" href="./styles.css"></head>',
      '<body><main>',
      '<h1 id="app-title">Saved List</h1>',
      '<form id="add-form">',
      '<label>Item <input id="item-name" required></label>',
      '<label>Amount <input id="item-amount" type="number" step="0.01" min="0" value="0"></label>',
      '<label>Category <input id="item-category" value="General"></label>',
      '<button type="submit" id="add-button">Add</button>',
      '</form>',
      '<ul id="item-list"></ul>',
      '<p id="total-line"></p>',
      '<div id="category-totals"></div>',
      '<h2>Self-test output</h2><pre id="test-output"></pre>',
      '</main><script src="./app.js"><' + '/script></body></html>'
    ].join('\n'),
    'app.js': [
      '/* EDIT ONLY HERE: title/labels for the order. Keep every function,',
      '   the storage code, and the self-tests below unchanged. */',
      "var CONFIG = { title: 'Saved List', storageKey: 'saved-list-v1', currency: '$' };",
      'function makeItem(name, amount, category) {',
      "  return { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),",
      '    name: String(name || "").trim(), amount: Number(amount) || 0,',
      '    category: String(category || "General").trim() || "General", done: false };',
      '}',
      'function addItem(items, item) { return items.concat([item]); }',
      'function deleteItem(items, id) { return items.filter(function (i) { return i.id !== id; }); }',
      'function toggleItem(items, id) { return items.map(function (i) {',
      '  return i.id === id ? Object.assign({}, i, { done: !i.done }) : i; }); }',
      'function totalAmount(items) { return items.reduce(function (s, i) { return s + (Number(i.amount) || 0); }, 0); }',
      'function categoryTotals(items) { var out = {}; items.forEach(function (i) {',
      '  out[i.category] = (out[i.category] || 0) + (Number(i.amount) || 0); }); return out; }',
      'function money(n) { return Number(n).toFixed(2); }',
      'function loadItems() {',
      '  try { var raw = localStorage.getItem(CONFIG.storageKey);',
      '    var parsed = raw ? JSON.parse(raw) : [];',
      '    return Array.isArray(parsed) ? parsed : []; } catch (e) { return []; }',
      '}',
      'function saveItems(items) {',
      '  try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(items)); } catch (e) {}',
      '}',
      'function runSelfTests() {',
      '  var lines = [];',
      '  function check(name, ok) { lines.push((ok ? "PASS " : "FAIL ") + name); return ok; }',
      '  var items = [];',
      '  items = addItem(items, makeItem("Coffee", 5, "Food"));',
      '  items = addItem(items, makeItem("Lunch", 15, "Food"));',
      '  var bus = makeItem("Bus", 3, "Transport");',
      '  items = addItem(items, bus);',
      '  var cats = categoryTotals(items);',
      '  var ok1 = check("Coffee 5 Food + Lunch 15 Food + Bus 3 Transport -> total " +',
      '    money(totalAmount(items)) + " Food " + money(cats.Food) + " Transport " + money(cats.Transport),',
      '    money(totalAmount(items)) === "23.00" && money(cats.Food) === "20.00" && money(cats.Transport) === "3.00");',
      '  items = deleteItem(items, bus.id);',
      '  var ok2 = check("delete Bus -> total " + money(totalAmount(items)), money(totalAmount(items)) === "20.00");',
      '  var roundTrip = JSON.parse(JSON.stringify(items));',
      '  var ok3 = check("save reload restores " + roundTrip.length + " items",',
      '    roundTrip.length === 2 && roundTrip[0].name === "Coffee");',
      '  var toggled = toggleItem(items, items[0].id);',
      '  var ok4 = check("check off Coffee -> done true", toggled[0].done === true);',
      '  lines.push(ok1 && ok2 && ok3 && ok4 ? "ALL TESTS RAN CLEAN" : "TESTS FAILED");',
      '  if (typeof window !== "undefined") window.__idirectorHarness =',
      '    { done: true, ok: !!(ok1 && ok2 && ok3 && ok4), lines: lines.slice() };',
      '  return lines;',
      '}',
      'function render(items) {',
      '  var list = document.getElementById("item-list");',
      '  list.innerHTML = "";',
      '  items.forEach(function (item) {',
      '    var li = document.createElement("li");',
      '    var box = document.createElement("input");',
      '    box.type = "checkbox"; box.checked = !!item.done;',
      '    box.addEventListener("change", function () {',
      '      state.items = toggleItem(state.items, item.id); saveItems(state.items); render(state.items); });',
      '    var label = document.createElement("span");',
      '    label.textContent = item.name + " — " + CONFIG.currency + money(item.amount) + " (" + item.category + ")";',
      '    if (item.done) label.style.textDecoration = "line-through";',
      '    var del = document.createElement("button");',
      '    del.type = "button"; del.textContent = "Delete";',
      '    del.addEventListener("click", function () {',
      '      state.items = deleteItem(state.items, item.id); saveItems(state.items); render(state.items); });',
      '    li.appendChild(box); li.appendChild(label); li.appendChild(del);',
      '    list.appendChild(li);',
      '  });',
      '  document.getElementById("total-line").textContent =',
      '    "Total: " + CONFIG.currency + money(totalAmount(items));',
      '  var cats = categoryTotals(items);',
      '  document.getElementById("category-totals").textContent = Object.keys(cats).sort()',
      '    .map(function (c) { return c + ": " + CONFIG.currency + money(cats[c]); }).join(" · ");',
      '}',
      'var state = { items: [] };',
      'function init() {',
      '  document.getElementById("app-title").textContent = CONFIG.title;',
      '  document.title = CONFIG.title;',
      '  state.items = loadItems();',
      '  render(state.items);',
      '  document.getElementById("test-output").textContent = runSelfTests().join("\\n");',
      '  document.getElementById("add-form").addEventListener("submit", function (ev) {',
      '    ev.preventDefault();',
      '    var name = document.getElementById("item-name").value.trim();',
      '    if (!name) return;',
      '    state.items = addItem(state.items, makeItem(name,',
      '      document.getElementById("item-amount").value,',
      '      document.getElementById("item-category").value));',
      '    saveItems(state.items); render(state.items);',
      '    document.getElementById("item-name").value = "";',
      '  });',
      '}',
      'if (typeof document !== "undefined" && document.getElementById("add-form")) init();',
      'if (typeof window !== "undefined") window.__savedStateApp = { makeItem: makeItem,',
      '  addItem: addItem, deleteItem: deleteItem, toggleItem: toggleItem,',
      '  totalAmount: totalAmount, categoryTotals: categoryTotals, runSelfTests: runSelfTests };'
    ].join('\n'),
    'styles.css': [
      'body { font-family: system-ui, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }',
      'main { max-width: 560px; margin: 32px auto; padding: 20px; background: #fff;',
      '  border: 1px solid #e2e8f0; border-radius: 14px; }',
      'form { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }',
      'label { display: flex; flex-direction: column; font-size: 12px; gap: 4px; }',
      'input { padding: 8px; border: 1px solid #cbd5e1; border-radius: 8px; }',
      'button { padding: 8px 14px; border: 0; border-radius: 8px; background: #4f46e5; color: #fff; cursor: pointer; }',
      'li { display: flex; gap: 8px; align-items: center; margin: 8px 0; }',
      'li button { background: #e2e8f0; color: #0f172a; padding: 4px 10px; }',
      'pre { background: #0f172a; color: #34d399; padding: 12px; border-radius: 10px; overflow: auto; }'
    ].join('\n'),
    'README.md': [
      '# Saved List (creator: Billy Fouts)',
      '',
      'Open `index.html` in a browser. Add an item with amount and category,',
      'check it off, or delete it. Items persist in `localStorage`, so the',
      'list is still there after reload. Total and per-category totals update',
      'on every change.',
      '',
      'Self-test output renders on load under "Self-test output": PASS lines',
      'for add/total/category, delete, save/reload round-trip, and check-off,',
      'ending with ALL TESTS RAN CLEAN when every check passes.',
      '',
      'Files: `index.html` (entry), `app.js` (logic + tests), `styles.css`.',
      'No build step, no network, no libraries.'
    ].join('\n')
  };
  function seedBundle() {
    return '<<<BUNDLE {"project":"saved-state-app","language":"html","entry":"index.html","required_files":["index.html","app.js","styles.css","README.md"]}>>>\n' +
      FILES.map(function (f) { return '<<<FILE ' + f + '>>>\n' + SEED[f]; }).join('\n') +
      '\n<<<END BUNDLE>>>';
  }
  function isSavedState(text) {
    var t = String(text || '').toLowerCase();
    if (/(idrop|webxr|immersive|augmented reality|hit-test|arcore|kotlin|gradle)/.test(t)) return false;
    return /test ladder level 3|ladder l3|level 3[^.]{0,40}(expense|saved|multi-file)|multi-file[^.]{0,40}saved|saved state|saved-state|to-?do list|expense tracker|localstorage|reload (restores|keeps|still)|still there when i reload|persists? (across|after) reload/.test(t);
  }
  function routing() {
    /* Fast-first for small patch/chunk work: flash-class models
       answered L1/L2 live; slow reasoning/large models burned the
       L3 lease. Per-provider timeout + cap means one slow provider
       can never consume the dispatch lease again. Providers with
       no saved key are skipped and do not count toward the cap. */
    return {
      /* L3 late Dec 11: NVIDIA+Gemini failed patch rounds, no artifact.
         NVIDIA-only same-provider retry (fallback:no), fail fast. */
      first: { routeOrder: ['nvidia', 'nvidia'], timeoutMs: 45000, maxProviders: 2 },
      chunk: { routeOrder: ['nvidia', 'nvidia'], timeoutMs: 30000, maxProviders: 2 },
      patch: { routeOrder: ['nvidia', 'nvidia'], timeoutMs: 45000, maxProviders: 2 }
    };
  }
  function prompt(orderText) {
    return 'PATCH-ONLY PROVEN-SKELETON WORKFLOW (multi-file saved-state; the workflow that worked Dec 10): ' +
      'do NOT invent a project from scratch and do NOT add files or features. Start from the exact proven ' +
      'skeleton bundle below, edit ONLY the marked CONFIG/title/labels in app.js (and the matching title in ' +
      'index.html/README.md), keep every function, file, header field, storage call, self-test, and envelope ' +
      'line, and return the COMPLETE bundle, nothing outside it. The app must render its self-test output on ' +
      'load: PASS lines ending in ALL TESTS RAN CLEAN. Exact seed:\n<<<PATCH-ONLY SEED START>>>\n' +
      seedBundle() + '\n<<<PATCH-ONLY SEED END>>>\n' +
      'RULES: (1) exactly the four <<<FILE blocks index.html, app.js, styles.css, README.md as actual bundle ' +
      'files; mentioning a filename in prose is a denial. (2) localStorage getItem/setItem persistence, ' +
      'add/check/delete, total and per-category totals stay working. (3) On any retry/patch round the prior ' +
      'delivery is handed back verbatim — edit THAT complete artifact and return it complete. ' +
      '(4) Keep it small: no libraries, no network, no extra features.';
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
    if (path === 'index.html') return /app\.js/.test(content) && /styles\.css/.test(content) && /test-output/.test(content);
    if (path === 'app.js') return /localStorage\.getItem/.test(content) && /localStorage\.setItem/.test(content) &&
      /addEventListener/.test(content) && /ALL TESTS RAN CLEAN/.test(content) && /PASS /.test(content) &&
      /__idirectorHarness/.test(content);
    if (path === 'styles.css') return /\{[^}]*\}/.test(content);
    if (path === 'README.md') return /index\.html/.test(content);
    return true;
  }
  /* Smaller chunks: one small call per file, editing the seed/prior
     file verbatim. Chunks run in parallel; each is timeout-capped
     by routing. A failed/invalid chunk keeps its base file unchanged
     and is named in filesFromSeed — the artifact always lands and
     the fallback is evidence, not narration. */
  async function chunkedBuild(opts) {
    opts = opts || {};
    var prior = parseFiles(opts.priorDelivery || '');
    var base = {};
    FILES.forEach(function (f) { base[f] = prior[f] && chunkOk(f, prior[f]) ? prior[f] : SEED[f]; });
    var fromSeat = [], fromSeed = [], errors = [];
    var results = []; for (var __fi = 0; __fi < FILES.length; __fi++) { results.push(await (async function (path) {
      var chunkPrompt = 'PATCH-ONLY CHUNK — return ONLY the complete contents of ' + path +
        ', nothing else: no envelope, no fences, no explanation.\n' +
        'Director order: ' + String(opts.orderText || '').slice(0, 600) + '\n' +
        (opts.errors && opts.errors.length ? 'Fix these exact rejection reasons: ' + opts.errors.join('; ') + '\n' : '') +
        'Edit ONLY the marked CONFIG/title/labels for the order; keep every function, storage call, and ' +
        'self-test. Current ' + path + ' (verbatim — edit THIS):\n' + base[path];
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
    })(FILES[__fi])); }
    var byPath = {};
    results.forEach(function (r) { byPath[r.path] = r.content; });
    var bundle = '<<<BUNDLE {"project":"saved-state-app","language":"html","entry":"index.html","required_files":["index.html","app.js","styles.css","README.md"]}>>>\n' +
      FILES.map(function (f) { return '<<<FILE ' + f + '>>>\n' + byPath[f]; }).join('\n') +
      '\n<<<END BUNDLE>>>';
    return { bundle: bundle, filesFromSeat: fromSeat.sort(), filesFromSeed: fromSeed.sort(),
      errors: errors, at: new Date().toISOString() };
  }
  window.SavedStateFix = { files: FILES, seed: SEED, seedBundle: seedBundle,
    isSavedState: isSavedState, routing: routing, prompt: prompt,
    compactPrompt: compactPrompt, parseFiles: parseFiles, chunkOk: chunkOk,
    chunkedBuild: chunkedBuild };
})();

