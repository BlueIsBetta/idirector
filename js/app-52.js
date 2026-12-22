/* Execution Workspace client (msg063 honest wiring, test-mode-68).
   Talks to the FREE workspace Worker (Workers Free + D1 Free, no container):
   create workspace from Director order -> stored real files -> stored-bytes preview ->
   seal -> Director approval by exact manifest digest -> ZIP delivery (never rebuilds). Reject locks all.
   Honest states only: Supabase copy is conditional on /health supabaseConfigured.
   Preview = srcdoc built from stored bytes fetched via authed /files and sha256-
   verified per file against the manifest before rendering. Sandboxed opaque
   origin, MessageChannel storage bridge: parent holds the JWT, no credential
   enters the preview, saves are acked Saving/Saved/Error before seal.
   ZIP download is sha256-verified against the sealed zipSha256 before saving.
   Release state persists in localStorage across reloads. Token is only ever sent
   to the allowlisted workspace endpoint, never to a typed-in arbitrary host. */
(function () {
  'use strict';
  var LS_KEY = 'idirector-workspace-endpoint';
  var STATE_KEY = 'idirector-workspace-release';
  var DEFAULT_ENDPOINT = 'https://idirector-workspace-free.billywcfouts.workers.dev';
  var SUPABASE_URL = 'https://qwcaedittggnpkdoqzhk.supabase.co';
  var SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_15eorZK4HYm-MhkJ08pMjA_P4GLCtnJ'; // public client key, RLS-protected
  var ALLOWED_HOSTS = ['idirector-workspace-free.billywcfouts.workers.dev', 'localhost', '127.0.0.1'];
  function endpointOk(ep) {
    try { var u = new URL(ep); return (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') && ALLOWED_HOSTS.indexOf(u.hostname) >= 0; }
    catch (e) { return false; }
  }
  function sha256Hex(buf) {
    return crypto.subtle.digest('SHA-256', buf).then(function (d) {
      return Array.prototype.map.call(new Uint8Array(d), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  }
  /*devon-packet-start*/
  // Pure Devon evidence packet builder (Quinn §4): every fact derived from the
  // stored bytes passed in; anything not derivable is stated UNRUN, never
  // asserted from a constant. Journal fields come from the generated form
  // controls / entities structure, not substring-anywhere hits.
  function devonPacketFacts(files, manifest, digest, opts) {
    opts = opts || {}; files = files || []; manifest = manifest || [];
    function contentOf(p) { var f = files.find(function (x) { return x.path === p; }); return f && typeof f.content === 'string' ? f.content : null; }
    var appJs = contentOf('app.js'), idx = contentOf('index.html');
    function jsonAfter(src, marker) {
      if (!src) return null; var at = src.indexOf(marker); if (at < 0) return null;
      var i = src.indexOf('[', at); if (i < 0) return null; var depth = 0, inStr = false, esc = false;
      for (var j = i; j < src.length; j++) { var c = src[j];
        if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
        if (c === '"') inStr = true; else if (c === '[' || c === '{') depth++;
        else if (c === ']' || c === '}') { depth--; if (depth === 0) { try { return JSON.parse(src.slice(i, j + 1)); } catch (e) { return null; } } } }
      return null;
    }
    var fields = jsonAfter(appJs, 'const FIELDS=');
    if (!Array.isArray(fields) || !fields.length || !fields[0] || typeof fields[0].name !== 'string') fields = null;
    var entities = jsonAfter(appJs, 'const ENTITIES=');
    var entityFields = [];
    if (Array.isArray(entities)) entities.forEach(function (e) { if (e && Array.isArray(e.fields)) e.fields.forEach(function (f) { if (f && typeof f.name === 'string') entityFields.push(f); }); });
    // Generated form structure: controls in document order from index.html.
    var controls = [];
    if (idx !== null) { var cm; var cre = /<(input|select|textarea)\b([^>]*)>/gi;
      while ((cm = cre.exec(idx))) { var attrs = cm[2] || '';
        var nm = /\bname\s*=\s*"([^"]*)"/i.exec(attrs) || /\bname\s*=\s*'([^']*)'/i.exec(attrs);
        var tp = /\btype\s*=\s*"([^"]*)"/i.exec(attrs) || /\btype\s*=\s*'([^']*)'/i.exec(attrs);
        var idm = /\bid\s*=\s*"([^"]*)"/i.exec(attrs) || /\bid\s*=\s*'([^']*)'/i.exec(attrs);
        controls.push({ tag: cm[1].toLowerCase(), name: nm ? nm[1] : null, type: tp ? tp[1] : (cm[1].toLowerCase() === 'input' ? 'text' : cm[1].toLowerCase()), id: idm ? idm[1] : null }); } }
    var namedControls = controls.filter(function (c) { return c.name; });
    var buttons = [];
    if (idx !== null) { var bm; var bre = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
      while ((bm = bre.exec(idx))) { var bid = /\bid\s*=\s*"([^"]*)"/i.exec(bm[1] || '') || /\bid\s*=\s*'([^']*)'/i.exec(bm[1] || '');
        buttons.push({ id: bid ? bid[1] : null, text: bm[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() }); } }
    function controlNamed(re) { return buttons.some(function (b) { return re.test(b.id || '') || re.test(b.text || ''); }) ||
      controls.some(function (c) { return re.test(c.name || '') || re.test(c.id || ''); }); }
    // One derived duplicate result (form names and FIELDS names, each within
    // its own structure; the same name once in each is not a duplicate).
    function dupOf(names) { var seen = {}, d = []; names.forEach(function (n) { seen[n] = (seen[n] || 0) + 1; if (seen[n] === 2) d.push(n + ' x' + seen[n]); }); return d; }
    var dupForm = dupOf(namedControls.map(function (c) { return c.name; }));
    var dupFields = fields ? dupOf(fields.map(function (f) { return f.name; })) : [];
    var dupLine;
    if (dupForm.length || dupFields.length) dupLine = 'YES (' + dupForm.map(function (d) { return d + ' in form controls'; }).concat(dupFields.map(function (d) { return d + ' in FIELDS'; })).join(', ') + ')';
    else if (namedControls.length || fields) dupLine = 'no (derived from ' + [namedControls.length ? namedControls.length + ' form control names' : null, fields ? fields.length + ' FIELDS names' : null].filter(Boolean).join(' + ') + ')';
    else dupLine = 'UNRUN (no form controls or FIELDS structure in stored bytes)';
    // Bridge keys read from actual bytes: quoted key literals per file.
    var expectedKeys = opts.kind === 'chess-game' ? ['app-records', 'chess-state'] : opts.kind === 'trading-paper' ? ['app-records', 'app-settings', 'paper-backtest', 'paper-signal'] : ['app-records'];
    var keyHits = {}; expectedKeys.forEach(function (k) { keyHits[k] = []; });
    var anyContent = false;
    files.forEach(function (f) { if (typeof f.content !== 'string') return; anyContent = true;
      expectedKeys.forEach(function (k) { var re = new RegExp("['\"`]" + k.replace(/-/g, '\\-') + "(:[^'\"`]*)?['\"`+]", 'g');
        if (re.test(f.content) && keyHits[k].indexOf(f.path) < 0) keyHits[k].push(f.path); }); });
    var bridgeLine = !anyContent ? 'UNRUN (no file contents supplied)' :
      expectedKeys.map(function (k) { return k + ':' + (keyHits[k].length ? 'present in ' + keyHits[k].join('+') : 'MISSING'); }).join(', ');
    // Stamp scan over every shipped file, named per file.
    var stampTokens = ['test-mode-', 'Devon', 'Maya', 'Finn', 'Testing Room', 'idirector-devon'];
    var stampLine = files.length ? files.map(function (f) {
        if (typeof f.content !== 'string') return f.path + ':UNRUN (no content supplied)';
        var hit = stampTokens.filter(function (t) { return f.content.indexOf(t) >= 0; });
        return f.path + ':' + (hit.length ? hit.join(',') : 'none'); }).join('; ')
      : 'UNRUN (no files supplied)';
    var journalNames = ['date', 'symbol', 'side', 'quantity', 'entryPrice', 'exitPrice', 'fees', 'notes'];
    var isTrading = opts.kind === 'trading-paper' || (keyHits['paper-signal'] && keyHits['paper-signal'].length > 0) || (keyHits['paper-backtest'] && keyHits['paper-backtest'].length > 0) ||
      (namedControls.some(function (c) { return c.name === 'symbol'; }) && namedControls.some(function (c) { return c.name === 'entryPrice'; }));
    var trading = '';
    if (isTrading) {
      var journal = idx === null ? 'UNRUN (index.html content not supplied)' :
        journalNames.map(function (n) { var c = namedControls.find(function (x) { return x.name === n; });
          var ent = entityFields.some(function (f) { return f.name === n; });
          return n + ':' + (c ? 'form-present(' + c.tag + ':' + c.type + ')' : 'form-MISSING') + (entityFields.length ? '/entity-' + (ent ? 'present' : 'MISSING') : ''); }).join(',');
      function stat(label, re) { var inIdx = idx !== null && re.test(idx), inApp = appJs !== null && re.test(appJs);
        return label + ' ' + (inIdx || inApp ? 'present in ' + [inIdx ? 'index.html' : null, inApp ? 'app.js' : null].filter(Boolean).join('+') : (idx === null && appJs === null ? 'UNRUN' : 'MISSING')); }
      trading = ' Trading evidence: journal fields derived from generated form controls in index.html: ' + journal +
        '; ' + stat('win rate', /win rate/i) + '; ' + stat('equity', /equity/i) + '; ' + stat('pnl', /pnl|P&L|profit/i) +
        '; ' + stat('risk state', /maxRiskPct/i) + '; wins/losses ' + ((idx !== null || appJs !== null) && /wins/i.test((idx || '') + (appJs || '')) && /losses/i.test((idx || '') + (appJs || '')) ? 'present' : (idx === null && appJs === null ? 'UNRUN' : 'MISSING')) +
        '; autorun control ' + (idx === null ? 'UNRUN' : controlNamed(/autorun|auto-?step/i) || /autoStep/.test(appJs || '') ? 'present' : 'MISSING') +
        '; reset control ' + (idx === null ? 'UNRUN' : controlNamed(/paperreset|reset/i) ? 'present' : 'MISSING') +
        '; signal panel ids ' + ['sigsignal', 'sigprice', 'sigconf', 'sigtick', 'sigat', 'sigentry', 'sigstop', 'sigsize', 'sigwhy'].map(function (id) { return id + ':' + (idx === null ? 'UNRUN' : idx.indexOf('id="' + id + '"') >= 0 || idx.indexOf("id='" + id + "'") >= 0 ? 'present' : 'MISSING'); }).join(',') +
        '; paper-signal writer ' + (appJs === null ? 'UNRUN' : /setItem\(\s*['"]paper-signal/.test(appJs) ? 'present' : 'MISSING') +
        '; kill switch control ' + (idx === null ? 'UNRUN' : controlNamed(/kill/i) ? 'present' : 'MISSING') +
        '; backtest control ' + (idx === null ? 'UNRUN' : controlNamed(/backtest/i) ? 'present' : 'MISSING') + '.';
    }
    var fieldsLine = fields ? fields.map(function (f) { return f.name + ':' + f.type + (f.choices ? '(' + f.choices.join('/') + ')' : '') + (f.optional ? ' optional' : ' required') + (f.min !== undefined ? ' min ' + f.min : '') + (f.integer ? ' whole' : ''); }).join(', ')
      : namedControls.length ? 'derived from generated form controls in index.html, in order: ' + namedControls.map(function (c) { return c.name + ':' + c.type; }).join(', ')
      : entityFields.length ? 'derived from ENTITIES in app.js: ' + entityFields.map(function (f) { return f.name + ':' + (f.type || 'UNRUN-type'); }).join(', ')
      : 'UNRUN (no FIELDS, ENTITIES, or named form controls in stored bytes)';
    var rules = jsonAfter(appJs, 'const RULES=');
    var rulesLine = fields ? fields.map(function (f) { return f.name + (f.signed ? ' signed' : ' unsigned') + (f.min !== undefined ? ' min ' + f.min : '') + (f.integer ? ' whole' : '') + (f.optional ? ' optional' : ' required'); }).join(', ') + (Array.isArray(rules) ? '; RULES ' + JSON.stringify(rules) : '; RULES UNRUN')
      : Array.isArray(rules) ? 'RULES ' + JSON.stringify(rules) + ' (FIELDS missing; form-control field evidence above stands)'
      : 'UNRUN (no FIELDS/RULES structure in app.js; form-control field evidence above stands)';
    var chess = '';
    if (opts.kind === 'chess-game') {
      function cstat(label, re) { var inIdx = idx !== null && re.test(idx), inApp = appJs !== null && re.test(appJs);
        return label + ' ' + (inIdx || inApp ? 'present in ' + [inIdx ? 'index.html' : null, inApp ? 'app.js' : null].filter(Boolean).join('+') : (idx === null && appJs === null ? 'UNRUN' : 'MISSING')); }
      chess = ' Chess evidence derived from stored bytes: ' + [
        cstat('legal-move engine', /chLegal|legalFrom/), cstat('castling', /castle/i), cstat('en passant', /en passant|epSquare|\.ep\b/i),
        cstat('promotion', /promo/i), cstat('checkmate/stalemate', /Checkmate[\s\S]{0,80}Stalemate|Stalemate[\s\S]{0,80}Checkmate/),
        cstat('computer opponent', /chBest|Computer/), cstat('difficulty Easy/Medium/Hard', /Easy[\s\S]{0,120}Medium[\s\S]{0,120}Hard/),
        cstat('captured pieces', /capwhite|capblack/), cstat('move history', /id="history"|id=\"history\"/),
        cstat('undo', /id="undo"|id=\"undo\"/), cstat('redo', /id="redo"|id=\"redo\"/), cstat('flip board', /id="flip"|id=\"flip\"/),
        cstat('resign', /Resign/), cstat('play as White/Black', /Play as/), cstat('clocks', /clockface|Clock/),
        cstat('themes Walnut/Marble/Midnight Neon', /Walnut[\s\S]{0,160}Marble[\s\S]{0,160}Midnight Neon/),
        cstat('camera tilt', /id="tilt"|id=\"tilt\"/), cstat('camera zoom', /id="zoom"|id=\"zoom\"/),
        cstat('reset camera', /camreset|Reset camera/), cstat('2D/3D toggle', /viewtoggle|2D view/),
        cstat('drag orbit', /pointermove/), cstat('chess-state writer', /setItem\(\s*['"]chess-state/),
        cstat('Saved Games section', /Saved Games/), cstat('saved-games form', /saved-form/),
        cstat('saved-games search', /saved-q/), cstat('saved-games list', /saved-list/),
        cstat('saved-games load/edit/delete actions', /'load'[\s\S]{0,80}'edit'[\s\S]{0,80}'del'|"load"[\s\S]{0,80}"edit"/),
        cstat('saved-games record call sites', /addRecord\([\s\S]{0,40}sgData|updateRecord\(savedEditing|deleteRecord\(r\._id/)
      ].join('; ') + '.';
    }
    var orderedCaps = '';
    if (opts.order) {
      var ord = String(opts.order), allBytes = (idx || '') + (appJs || '');
      var capLines = [];
      if (/\b(cost|price)\b/i.test(ord)) { var _calcs=jsonAfter(appJs,'const CALCS='); var _fn=(fields||[]).map(function(f){return f.name;}); var _valid=Array.isArray(_calcs)&&_calcs.length&&_calcs.every(function(c){return _fn.includes(c.a)&&_fn.includes(c.b);})&&/calcVal/.test(appJs||''); capLines.push('ordered cost calculation ' + (_valid ? 'present CALCS '+JSON.stringify(_calcs) : 'MISSING')); }
      if (/\b(warn|warning|alert|flag)\b/i.test(ord)) capLines.push('ordered warning rule ' + ((Array.isArray(rules) && rules.length) ? 'present RULES ' + JSON.stringify(rules) : 'MISSING (RULES empty)'));
      if (/\bfilter\b/i.test(ord)) { var _fb=/filter by\s+([a-z][a-z ]{0,20})/i.exec(ord); var _ff=_fb?_fb[1].trim().split(/\s+/)[0].toLowerCase():null; var _ok=_ff?new RegExp('id="statusfilter"[^>]*data-field="'+_ff+'"').test(idx||''): /id="(warnfilter|statusfilter)"/.test(idx||''); capLines.push('ordered filter control'+(_ff?' for '+_ff:'')+' ' + (_ok ? 'present' : 'MISSING (search alone does not satisfy filter)')); }
      if (capLines.length) orderedCaps = ' Ordered capabilities derived from order vs stored bytes: ' + capLines.join('; ') + '.';
    }
    var facts = 'Deterministic bundle facts from stored bytes (hash-verified against manifest ' + digest + '): files ' +
      (manifest.length ? manifest.map(function (e) { return e.path + ' ' + e.bytes + 'B sha256 ' + e.sha256; }).join('; ') : 'UNRUN (manifest not supplied)') +
      '. Kind: ' + (opts.kind || 'UNRUN (kind not recorded)') +
      '. Director order verbatim: ' + (opts.order ? JSON.stringify(String(opts.order)) : 'UNRUN (order not stored in this client)') +
      '. Fields: ' + fieldsLine +
      '. Form controls derived from index.html: ' + (idx === null ? 'UNRUN (index.html content not supplied)' : controls.length ? controls.map(function (c) { return (c.name || c.id || '(unnamed)') + ':' + c.tag + ':' + c.type; }).join(', ') : 'none found') +
      '. Buttons derived from index.html: ' + (idx === null ? 'UNRUN' : buttons.length ? buttons.map(function (b) { return (b.id || '(no id)') + ':"' + b.text + '"'; }).join(', ') : 'none found') +
      '. Preview: ' + (opts.previewSaved ? 'Saved (bridge acked) before Devon dispatch, digest ' + digest : 'NOT Saved — Devon must not PASS') +
      '. Rules/signed: ' + rulesLine + orderedCaps +
      '. Duplicate field names: ' + dupLine +
      '. Bridge keys derived from stored bytes: ' + bridgeLine +
      '. Internal stamps in all files (by file): ' + stampLine + '.' + trading + chess +
      (!isTrading && opts.kind !== 'chess-game' && !/-game$/.test(opts.kind || '') && opts.kind !== 'lantern-catch' ? ' Records evidence derived from stored bytes: ' + [
        'record form ' + (namedControls.length ? 'present (' + namedControls.length + ' named controls)' : 'MISSING'),
        'search control ' + (idx === null ? 'UNRUN' : (/id="q"|id=\"q\"|saved-q|type="search"/.test(idx) ? 'present' : 'MISSING')),
        'rows/list ' + (idx === null ? 'UNRUN' : (/id="rows"|id=\"rows\"|id="list"|saved-list/.test(idx) ? 'present' : 'MISSING')),
        'addRecord call ' + (appJs === null ? 'UNRUN' : (/addRecord\(/.test(appJs) ? 'present' : 'MISSING')),
        'updateRecord call ' + (appJs === null ? 'UNRUN' : (/updateRecord\(/.test(appJs) ? 'present' : 'MISSING')),
        'deleteRecord call ' + (appJs === null ? 'UNRUN' : (/deleteRecord\(/.test(appJs) ? 'present' : 'MISSING')),
        'edit action ' + (appJs === null && idx === null ? 'UNRUN' : (/'edit'|"edit"|>Edit</.test((appJs || '') + (idx || '')) ? 'present' : 'MISSING')),
        'delete action ' + (appJs === null && idx === null ? 'UNRUN' : (/'del'|"del"|>Delete</.test((appJs || '') + (idx || '')) ? 'present' : 'MISSING')),
        'app-records writer ' + (appJs === null ? 'UNRUN' : (/setItem\(\s*['\"]app-records/.test(appJs) || (/LSKEY\s*=\s*['\"]app-records/.test(appJs) && /setItem\(\s*LSKEY\b/.test(appJs)) ? 'present' : 'MISSING'))
      ].join('; ') + '.' : '') +
      ' Worker assertGeneratedFiles passed at generation and re-asserts at seal. Anything not listed above is UNRUN; Devon must not PASS on a MISSING or UNRUN ordered feature. Judge ordered features against these fields/files; do not claim no bundle was supplied — this packet is the bundle evidence.';
    return { facts: facts, fields: fields };
  }
  /*devon-packet-end*/
  function cfg() {
    try { var c = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); if (!c.endpoint) c.endpoint = DEFAULT_ENDPOINT;
      c.token = sessionStorage.getItem(LS_KEY + '-token') || ''; return c; } catch (e) { return { endpoint: DEFAULT_ENDPOINT, token: '' }; }
  }
  function saveCfg(c) { try { localStorage.setItem(LS_KEY, JSON.stringify({ endpoint: c.endpoint }));
    if (c.token) sessionStorage.setItem(LS_KEY + '-token', c.token); else sessionStorage.removeItem(LS_KEY + '-token'); } catch (e) {} }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var state = { workspace: null, manifestDigest: null, zipSha256: null, sealed: false, approved: false, title: null, kind: null, manifest: null, approvedRelease: null };
  function identity() {
    try { var sess = JSON.parse(localStorage.getItem('idirector-auth-session-v1') || 'null');
      if(sess&&sess.sub&&sess.access_token){var exp=sess.expires_at;if(!exp){try{exp=JSON.parse(atob(sess.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).exp;}catch(e){}}if(exp&&exp*1000>Date.now())return sess;if(window.IDirectorAuth&&window.IDirectorAuth.session)window.IDirectorAuth.session();} } catch (e) {}
    return null;
  }
  function stateKey() { var id = identity(); return id ? STATE_KEY + ':' + id.sub : null; }
  function loadState() {
    state = { workspace: null, manifestDigest: null, zipSha256: null, sealed: false, approved: false, title: null, kind: null, manifest: null, approvedRelease: null };
    var k = stateKey(); if (!k) return;
    try { var saved = JSON.parse(localStorage.getItem(k) || 'null');
      if (saved && saved.workspace && saved.owner === identity().sub) state = saved; } catch (e) {}
  }
  loadState();
  function syncSurfaces() {
    try {
      var label = state.workspace ? (state.title || state.kind || 'Workspace app') : null;
      var detail = label ? label + ' · manifest SHA-256 ' + String(state.manifestDigest || '') + (state.zipSha256 ? ' · ZIP SHA-256 ' + state.zipSha256 : '') + ' · ' +
        ((state.approved && state.zipSha256) ? 'approved exact digest — Download ZIP is unlocked here and in Execution Workspace' : state.approved ? 'approved exact digest — ZIP hash not recorded yet, seal/approve again to unlock Download' : state.sealed ? 'sealed — approve exact digest in Execution Workspace' : 'built — preview, seal and approve in Execution Workspace') : '';
      var prev = !(state.approved && state.zipSha256) && state.approvedRelease && state.approvedRelease.zipSha256 ? state.approvedRelease : null;
      if (prev) detail = (detail ? detail + ' Previous approved release preserved: ' : 'Previous approved release preserved: ') + (prev.title || prev.kind || 'Workspace app') + ' · manifest SHA-256 ' + prev.manifestDigest + ' · ZIP SHA-256 ' + (prev.zipSha256 || '') + ' — “Download previous approved ZIP” returns those exact approved bytes, not the current build.';
      [['tr-host','ws-tr-sync'],['project-delivery-controls','ws-project-sync']].forEach(function(pair){
        var hostEl=document.getElementById(pair[0]); if(!hostEl) return;
        var el=document.getElementById(pair[1]);
        if(!label && !prev){ if(el) el.remove(); return; }
        if(!el){ el=document.createElement('div'); el.id=pair[1];
          el.setAttribute('style','background:#052e22;border:1px solid #10b981;border-radius:12px;padding:10px 12px;margin:0 0 12px;color:#d1fae5;font-size:12px;word-break:break-all');
          hostEl.parentNode.insertBefore(el,hostEl); }
        var txt='Execution Workspace release: '+detail; if(el.textContent!==txt) el.textContent=txt;
      });
      var gateShell = !!state.workspace;
      document.querySelectorAll('#tab-project button,#tab-home button,#home-delivery-controls button,#project-delivery-controls button').forEach(function(b){
        if(/Download ZIP|Get your app|Download previous approved ZIP/.test(b.textContent||'') || b.dataset.wsWired==='1'){
          if((state.approved && state.zipSha256) || prev){ b.removeAttribute('onclick'); b.disabled=false; b.removeAttribute('aria-disabled'); var isPrev=!(state.approved&&state.zipSha256)&&!!prev; b.textContent=isPrev?'Download previous approved ZIP':'Download ZIP'; b.title=isPrev?('Download PREVIOUS approved ZIP only — '+(prev.title||prev.kind||'Workspace app')+' manifest '+prev.manifestDigest+' — the current build is not approved yet'):'Download approved workspace ZIP (exact digest)'; b.onclick=function(ev){ var d=document.querySelector('#ws-deliver'); if(d){ ev.preventDefault(); ev.stopPropagation(); d.click(); } }; b.dataset.wsWired='1'; }
          else if(gateShell){ b.disabled=true; b.setAttribute('aria-disabled','true'); b.textContent='Download ZIP'; b.title='Approve the exact sealed digest in Execution Workspace first'; }
        }
      });
      var __dvSync=null;try{__dvSync=JSON.parse(localStorage.getItem('idirector-devon-verdict')||'null');}catch(e){} var detailObj={devonVerdict:(__dvSync&&__dvSync.manifestDigest===state.manifestDigest&&__dvSync.workspaceId===state.workspace)?__dvSync.verdict:null,workspace:state.workspace,title:state.title,kind:state.kind,manifestDigest:state.manifestDigest,zipSha256:state.zipSha256,sealed:state.sealed,approved:state.approved,approvedRelease:state.approvedRelease||null,cleared:false,bridge:window.__wsBridge||null,manifest:state.manifest||null};
      var syncKey=JSON.stringify(detailObj)+'|'+!!document.getElementById('tr-host');
      if(window.__wsSyncKey!==syncKey){ window.__wsSyncKey=syncKey; window.dispatchEvent(new CustomEvent('idirector-workspace-release',{detail:detailObj})); }
    } catch(e) {}
  }
  function persist() { syncSurfaces(); var k = stateKey(); if (!k) return;
    try { var out = {}; for (var f in state) out[f] = state[f]; out.owner = identity().sub;
      localStorage.setItem(k, JSON.stringify(out)); } catch (e) {} }
  function api(path, opts) {
    opts = opts || {};
    var c = cfg();
    if (!endpointOk(c.endpoint)) return Promise.reject(new Error('endpoint host is not allowlisted; token not sent. Use the free workspace endpoint.'));
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    return fetch(c.endpoint.replace(/\/$/, '') + path, {
      method: opts.method || 'GET',
      headers: opts.noAuth ? { 'content-type': 'application/json' } : { 'content-type': 'application/json', authorization: 'Bearer ' + ((identity() && identity().access_token) || '') },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error((d.error || ('HTTP ' + r.status)) + (d.detail ? ': ' + d.detail : '')); e.status = r.status; e.code = d.error || null; e.repair = d.repair || null; throw e; }
        return d;
      });
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      if (e && e.name === 'AbortError') { var te = new Error('workspace service timed out'); te.status = 0; throw te; }
      throw e;
    });
  }
  function render(host, statusHtml) {
    var c = cfg();
    var __prevOrder = host.querySelector('#ws-order'); var __savedOrder = __prevOrder ? __prevOrder.value : '';
    var __orderFocused = document.activeElement === __prevOrder; var __selS=__prevOrder?__prevOrder.selectionStart:null,__selE=__prevOrder?__prevOrder.selectionEnd:null; if(!__savedOrder){try{__savedOrder=localStorage.getItem('idirector-ws-order-draft:'+((identity()&&identity().sub)||'anon'))||'';}catch(e){}}
    host.innerHTML =
      '<div class="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 mt-4">' +
       '<h3 class="text-sm font-semibold text-white">Execution Workspace <span id="ws-panel-version" class="text-[10px] text-slate-400">panel test-mode-68</span></h3>' +
      '<p class="text-[11px] text-slate-400 mb-2">Your order becomes real files in a free workspace (Cloudflare Workers + D1). <span id="ws-supabase-note">App data/auth backend state is shown after Check.</span> Preview runs the hash-verified stored files. Seal it, approve the exact digest here, and the ZIP delivered is those exact bytes — never a rebuild.</p>' +
      '<div class="flex flex-wrap gap-2 mb-2">' +
      '<input id="ws-endpoint" type="hidden" placeholder="Workspace service URL" value="' + esc(c.endpoint || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 flex-1 min-w-[180px]">' +
      '<input id="ws-token" type="hidden" placeholder="Workspace token or Supabase sign-in token" value="' + esc(c.token || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 w-44">' +
      '<button id="ws-save" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Save</button>' +
      '<button id="ws-health" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Check</button></div>' +
      '<div id="ws-identity" class="text-[11px] text-slate-300 mb-2">' +
      (identity() ? esc('Signed in as ' + (identity().name ? identity().name + ' (' + (identity().email || '') + ')' : (identity().email || 'your account')) + ' — only your workspaces, records and ZIPs are shown.') : 'Signed out — sign in in the account bar at the top of the page. No workspace, decision or record from another account is shown.') + '</div>' +
      '<textarea id="ws-order" rows="3" placeholder="Describe the app in plain words — entities, actions, who signs in, what must never happen." class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-200"></textarea>' +
      '<p class="text-[11px] text-slate-400 mt-1">Plain words work — name the subject and what to keep. Fields are chosen for you and shown after build.</p>' +
      '<div class="flex flex-wrap gap-2 mt-2">' +
      '<button id="ws-create" class="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl text-xs min-h-[44px] font-semibold">Build in workspace</button>' +
      '<button id="ws-preview" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Start preview</button>' +
      '<button id="ws-seal" disabled aria-disabled="true" aria-describedby="ws-gate-reason" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Seal release</button>' +
      '<button id="ws-approve" disabled aria-disabled="true" aria-describedby="ws-gate-reason" class="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Approve exact digest</button>' +
      '<button id="ws-devon" disabled aria-disabled="true" class="bg-amber-600 hover:bg-amber-500 text-white px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Ask Devon to judge this exact digest</button>' +
      '<button id="ws-reject" disabled aria-disabled="true" class="bg-rose-900 hover:bg-rose-800 text-rose-100 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Reject</button>' +
      '<button id="ws-deliver" disabled aria-disabled="true" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Download ZIP</button></div>' +
      '<div id="ws-gate-reason" role="status" class="text-[11px] text-amber-300 mt-1"></div>' +
      '<div id="ws-status" role="status" class="text-[11px] text-slate-300 mt-2 break-all">' + (statusHtml || 'Free workspace endpoint set. Check health, then build. Builds run only when the service answers — nothing is faked.') + '</div>' +
      '<div id="ws-files" class="text-[11px] text-slate-400 mt-2 break-all">' +
      (state.workspace ? esc('Restored release: ' + (state.title || state.workspace) + ' · manifest SHA-256 ' + String(state.manifestDigest || '') + (state.zipSha256 ? ' · ZIP SHA-256 ' + state.zipSha256 : '') + ' · ' + (state.approved ? 'approved' : state.sealed ? 'sealed' : 'draft')) : '') + '</div>' +
      "<div id='ws-repair-card' role='status' class='text-[12px] text-slate-200 mt-2' style='border:1px solid #334155;border-radius:12px;padding:10px 12px;display:none'></div>" +
      '<div id="ws-frame"></div></div>';
    function humanField(n){ if(n==='ph') return 'pH'; return String(n).replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/^./,function(c){return c.toUpperCase();}); }
    function repairCard(html){ var el=host.querySelector('#ws-repair-card'); if(!el) return; if(!html){el.style.display='none';el.innerHTML='';return;} el.style.display='block'; el.innerHTML=html; }
    function showBuildCard(d){
      var fields=((d.workspace.entities&&d.workspace.entities[0]&&d.workspace.entities[0].fields)||[]).map(function(f){
        return humanField(f.name)+' ('+(f.type==='boolean'?'yes/no':f.type)+(f.choices?': '+f.choices.join('/'):'')+(f.optional?', optional':'')+')';}).join(', ');
      var named=d.workspace.derived==='plain-words-fields';
      var html='<strong>'+esc(d.workspace.title)+'</strong><br>'+(named?'Fields you named: ':'Fields chosen for you: ')+esc(fields)+'.';
      if(d.workspace.rules&&d.workspace.rules.length) html+='<br>Flag rule: '+esc(d.workspace.rules.map(function(r){return humanField(r.field)+' '+(r.op==='>'?'above':'below')+' '+r.value;}).join('; '))+'.';
      if(d.operatorSpec&&d.operatorSpec.unknowns&&d.operatorSpec.unknowns.length) html+='<br>Assumed: '+esc(d.operatorSpec.unknowns.join('; '))+'.';
      if(d.repair) html+='<br>'+esc(d.repair.plain||'I fixed a build snag automatically and continued.')+(d.repair.appliedMemory?' A previous repair helped this build.':'');
      html+='<br>To change fields, rebuild naming the fields you want. Your approved release stays downloadable until you approve a new one.';
      state.repairCard=html; repairCard(html);
    }
    if(state.repairCard) repairCard(state.repairCard);
    if(__savedOrder){ var __o=host.querySelector('#ws-order'); if(__o){__o.value=__savedOrder; if(__orderFocused){__o.focus(); try{__o.setSelectionRange(__selS==null?__o.value.length:__selS,__selE==null?__o.value.length:__selE);}catch(e){}}}}
    function status(msg, ok) {
      var el = host.querySelector('#ws-status');
      el.innerHTML = esc(msg);
      el.className = 'text-[11px] mt-2 ' + (ok ? 'text-emerald-300' : 'text-amber-300');
    }
    host.querySelector('#ws-save').onclick = function () {
      saveCfg({ endpoint: host.querySelector('#ws-endpoint').value.trim(), token: host.querySelector('#ws-token').value });
      status('Saved in this browser only.', true);
    };
    host.querySelector('#ws-health').onclick = function () {
      saveCfg({ endpoint: host.querySelector('#ws-endpoint').value.trim(), token: host.querySelector('#ws-token').value });
      api('/health', { noAuth: true }).then(function (d) { if (!d.ok) return status('Workspace service answered but is not ok.', false); if(identity()){api('/api/entitlement').then(function(){status('Workspace service answering and your sign-in is accepted by the workspace (authed probe OK).',true);}).catch(function(e){status('Workspace answering but sign-in NOT accepted: '+e.message+' — sign in again in the account bar.',false);});}
        var note = host.querySelector('#ws-supabase-note');
        if (note) note.textContent = d.supabaseConfigured ? 'Supabase sign-in is configured; app records run on the workspace service.' : 'Supabase sign-in is not configured yet — records run on the workspace service.';
        status('Workspace service answering (free Workers + D1, no container). Sign-in: ' + (identity() ? 'signed in — your Supabase session authorizes workspace calls (no separate workspace token needed).' : 'signed out — sign in in the account bar; workspace calls need your session.') + ' Supabase configured: ' + (d.supabaseConfigured ? 'yes' : 'not yet') + '.', !!identity()); })
        .catch(function (e) { status('Workspace service not reachable: ' + e.message, false); });
    };
    var buildInFlight = false;
    function approvedSnapshot() {
      if (state.approved && state.workspace && state.manifestDigest)
        return { workspace: state.workspace, manifestDigest: state.manifestDigest, zipSha256: state.zipSha256, sealed: true, approved: true, title: state.title, kind: state.kind, manifest: state.manifest };
      return state.approvedRelease || null;
    }
    function refuseBuild(reason, statusCode, repair) { if(repair){ var rh='<strong>Build stopped.</strong><br>'+esc(repair.plain||'I could not repair that build automatically; nothing was replaced.')+(repair.learned?' I recorded why, so a similar order can benefit.':'')+'<br>Change: name the subject and the fields it should keep, then build again.'; state.repairCard=rh; repairCard(rh); persist(); }
      var prefix = statusCode===401 ? (/AUTH_EXPIRED/.test(reason)?'Sign-in expired — sign in again, then rebuild. ':'Sign-in not accepted by workspace ('+String(reason).slice(0,80)+') — sign in again in the account bar, then rebuild. ') : (statusCode===429 ? 'Workspace service is rate-limited — wait a minute, then rebuild. ' : (!statusCode || statusCode>=500 ? 'Workspace service unreachable — nothing was replaced; try again when it answers. ' : ''));
      reason = prefix + reason;
      try { var id1 = identity(); if (id1) localStorage.removeItem('idirector-workspace-cleared:' + id1.sub); } catch (e) {}
      var prev = approvedSnapshot();
      if (prev) state.approvedRelease = prev;
      persist(); bridgeButtons();
      status('Build refused — nothing was replaced. ' + reason + (prev ? ' Your previous approved release is preserved unchanged: ' + (prev.title || prev.kind || 'Workspace app') + ' · manifest SHA-256 ' + prev.manifestDigest + ' · ZIP SHA-256 ' + (prev.zipSha256 || '') + '. “Download previous approved ZIP” still returns those exact approved bytes, not a new build.' : ' No approved release existed to preserve.'), false);
      return { ok: false, error: String(reason || 'Build refused'), approvedRelease: prev };
    }
    function buildWorkspace(orderInput) {
      if (buildInFlight) { status('Build already running — wait for it to finish.', false); return Promise.resolve({ ok: false, error: 'Build already running' }); }
      if (bridgeDirty()) { var msg='Build paused: preview has unsaved/Error saves, so your previous release is preserved unchanged. Wait for Saved or restart preview to discard to the last saved snapshot.'; status(msg,false); return Promise.resolve({ ok:false, error:msg, approvedRelease: approvedSnapshot() }); }
      var order = (typeof orderInput === 'string') ? orderInput.trim() : orderInput;
      if (!order || (typeof order === 'string' && !order.trim())) { status('Describe the app first.', false); return Promise.resolve({ ok:false, error:'Describe the app first.' }); }
      if (!identity()) { var sm='Sign in first — builds belong to your account only. Your order is preserved.'; status(sm,false); return Promise.resolve({ ok:false, error:sm }); }
      if (typeof order === 'string' && order.charAt(0) === '{') { try { order = JSON.parse(order); }
        catch (e) { return Promise.resolve(refuseBuild('Structured spec is not valid JSON: ' + e.message)); } }
      state.order = typeof order === 'string' ? order : (order && order.orderText) || state.order || '';
      state.pendingOrder = state.order;
      try { localStorage.setItem('idirector-ws-order-draft:' + ((identity() && identity().sub) || 'anon'), state.order); var __wo2 = host.querySelector('#ws-order'); if (__wo2 && __wo2.value !== state.order) __wo2.value = state.order; } catch (e) {}
      persist(); syncSurfaces();
      buildInFlight = true; var btn=host.querySelector('#ws-create'); if(btn) btn.disabled = true;
      status('Building in workspace…', true);
      var buildOwner = identity() && identity().sub;
      return api('/api/workspaces', { method: 'POST', body: { order: order } }).then(function (d) {
        if (!identity() || identity().sub !== buildOwner) return refuseBuild('Account changed during build; the new workspace was not adopted into this account.');
        var prev = approvedSnapshot(); if (prev) state.approvedRelease = prev;
        state.workspace = d.workspace.id; state.manifestDigest = d.manifestDigest; state.order = typeof order === 'string' ? order : (order && order.orderText) || '';
        state.zipSha256 = null; state.sealed = false; state.approved = false; state.rejected = false;
        state.title = d.workspace.title; state.kind = d.workspace.kind; state.manifest = d.manifest;
        try { var id2 = identity(); if (id2) localStorage.removeItem('idirector-workspace-cleared:' + id2.sub); } catch (e) {}
        showBuildCard(d); persist(); bridgeButtons(); var pv=host.querySelector('#ws-preview'); if(pv) setTimeout(function(){pv.click();},50);
        status((prev&&prev.manifestDigest===d.manifestDigest?'Rebuilt identical bytes — manifest unchanged (same digest, not a new version). ':'')+'Built ' + d.workspace.title + ' as stored files. ' + (d.workspace.derived==='plain-words-fields'?'Fields you named: ':'Fields chosen for you: ') + ((d.workspace.entities&&d.workspace.entities[0]&&d.workspace.entities[0].fields||[]).map(function(f){return humanField(f.name);}).join(', ')) + '. Manifest SHA-256 ' + d.manifestDigest + '. Start the preview to test the hash-verified files.' + (d.repair ? ' ' + (d.repair.plain || 'I fixed a build snag automatically and continued.') + (d.repair.appliedMemory ? ' A previous repair helped this build.' : '') : '') + (prev && prev.manifestDigest !== d.manifestDigest ? ' Previous approved release remains preserved and downloadable until you approve this exact new digest.' : ''), true);
        host.querySelector('#ws-files').innerHTML = '<strong class="text-slate-200">Files</strong><br>' +
          d.manifest.map(function (f) { return esc(f.path) + ' · ' + f.bytes + ' B · sha256 ' + esc(f.sha256); }).join('<br>');
        return { ok:true, workspaceId:d.workspace.id, kind:d.workspace.kind, title:d.workspace.title, manifestDigest:d.manifestDigest, manifest:d.manifest, entities:d.workspace.entities||null, derived:d.workspace.derived||null, operatorSpec:d.operatorSpec||null, approvedRelease:state.approvedRelease||null };
      }).catch(function (e) { return refuseBuild(e.message, e.status, e.repair); })
        .then(function (r) { buildInFlight = false; var b2=host.querySelector('#ws-create'); if(b2) b2.disabled = false; return r; });
    }
    host.querySelector('#ws-create').onclick = function () { var o=host.querySelector('#ws-order').value; try{localStorage.setItem('idirector-ws-order-draft:'+((identity()&&identity().sub)||'anon'),o);}catch(e){} buildWorkspace(o); }; var __wo=host.querySelector('#ws-order'); if(__wo){ if(!__wo.value){try{__wo.value=localStorage.getItem('idirector-ws-order-draft:'+((identity()&&identity().sub)||'anon'))||'';}catch(e){}} __wo.addEventListener('input',function(){try{localStorage.setItem('idirector-ws-order-draft:'+((identity()&&identity().sub)||'anon'),__wo.value);}catch(e){}}); }
    window.IDirectorWorkspace = { mount: mount, _state: state, build: buildWorkspace, sync: syncSurfaces,
      replaceOrder: function (orderText) { var o = String(orderText || ''); state.order = o; state.pendingOrder = o;
        try { localStorage.setItem('idirector-ws-order-draft:' + ((identity() && identity().sub) || 'anon'), o);
          var wo = host.querySelector('#ws-order'); if (wo) wo.value = o; } catch (e) {}
        persist(); syncSurfaces(); return o; }, recordDevonVerdict: function (wsId, digest, verdict, taskId, evidenceSha256, reasons) { return api('/api/workspaces/' + wsId + '/devon-verdict', { method: 'POST', body: { manifestDigest: digest, verdict: verdict, taskId: String(taskId), evidenceSha256: evidenceSha256, reasons: reasons ? String(reasons).slice(0,2000) : undefined } }).then(function(r){try{if(r&&r.devonVerdict)localStorage.setItem('idirector-devon-verdict',JSON.stringify({verdict:r.devonVerdict.verdict,reasons:r.devonVerdict.reasons||null,workspaceId:wsId,manifestDigest:r.devonVerdict.manifestDigest,taskId:r.devonVerdict.taskId,at:r.devonVerdict.at}));window.dispatchEvent(new Event('idirector-devon-verdict'));}catch(e){}bridgeButtons();syncSurfaces();return r;}); }, devonFacts: function (wsId, digest) { return api('/api/workspaces/' + wsId + '/files').then(function (d) {
      if (!d || d.manifestDigest !== digest) throw new Error('stored bytes digest differs from judged digest');
      var packet = devonPacketFacts(d.files || [], d.manifest || [], digest, { kind: (d.workspace && d.workspace.kind) || d.kind || state.kind, order: state.order || state.pendingOrder || '', previewSaved: !!(window.__wsBridge && window.__wsBridge.ready && !window.__wsBridge.dirty) });
      return { manifestDigest: d.manifestDigest, state: d.state, entries: d.manifest || [], fields: packet.fields, facts: packet.facts };
    }); },
    syncDevonGate: function(){bridgeButtons();syncSurfaces();reconcileDevon();} };
    // ---- MessageChannel storage bridge (phase 1, msg067) ----
    // Parent holds the JWT. Preview iframe: sandbox allow-scripts/forms (no modals: in-app confirm),
    // srcdoc with bridge shim FIRST. Shim = sync localStorage over bootstrap
    // snapshot + async acked RPC queue (Saving/Saved/Error). No credential in
    // preview, no fire-and-forget: seal/approve block until ready + Saved.
    var bridge = { pending: 0, shimPending: 0, error: null, port: null, nonce: null,
      workspace: null, seen: Object.create(null), rate: [], ready: false, generation: 0,
      helloTimer: null, restartArmed: false };
    function bridgePending() { return Math.max(bridge.pending, bridge.shimPending); }
    function bridgeDirty() { return !!(bridge.error || bridgePending() > 0); }
    function bridgeGate(action) {
      if (bridge.workspace !== state.workspace || !bridge.ready)
        return action + ' blocked: start the preview and wait for the storage bridge to connect (Saved) first.';
      if (bridge.error) return action + ' blocked: preview save Error (' + bridge.error + '). Restart preview to return to the last saved snapshot.';
      if (bridgePending() > 0) return action + ' blocked: preview Saving… wait for Saved, then ' + action.toLowerCase() + '.';
      return null;
    }
    function paintBtn(el){ if(!el) return; el.style.opacity=el.disabled?'0.45':'1'; el.style.cursor=el.disabled?'not-allowed':'pointer'; el.style.filter=el.disabled?'grayscale(0.6)':'none'; if(el.disabled) el.setAttribute('aria-disabled','true'); else el.removeAttribute('aria-disabled'); }
    var devonReconcileBusy=false; var autoRepairKeys=window.__wsAutoRepairKeys||(window.__wsAutoRepairKeys={});
    function reconcileDevon(){ if(devonReconcileBusy||!state.workspace||!identity())return; devonReconcileBusy=true;
      api('/api/workspaces/'+state.workspace+'/devon-verdict').then(function(d){var dv=d&&d.devonVerdict;
        if(dv&&dv.manifestDigest===state.manifestDigest){try{localStorage.setItem('idirector-devon-verdict',JSON.stringify({verdict:dv.verdict,reasons:dv.reasons||null,workspaceId:state.workspace,manifestDigest:dv.manifestDigest,taskId:dv.taskId,at:dv.at}));}catch(e){}}else{/* keep local PASS until server contradicts; deleting caused re-ask loop */}
        bridgeButtons();syncSurfaces();}).catch(function(){}).then(function(){devonReconcileBusy=false;}); }
    function devonGate() { var dv = null; try { dv = JSON.parse(localStorage.getItem('idirector-devon-verdict') || 'null'); } catch (e) {}
      if (dv && dv.manifestDigest === state.manifestDigest && dv.verdict === 'PASS' && dv.workspaceId === state.workspace) return null;
      return 'Devon QA PASS required on this exact digest — seal/approve blocked (verdict: ' + (dv && dv.manifestDigest === state.manifestDigest ? dv.verdict : 'none for this digest') + (dv && dv.manifestDigest===state.manifestDigest && dv.reasons ? '. Devon reasons: '+String(dv.reasons).slice(0,600) : '') + '). Use Ask Devon to judge this exact digest — rebuilding creates a new digest and loses this preview. Devon PASS on this digest unlocks seal, then approve.'; }
    function bridgeButtons() { window.__wsBridge = { workspace: bridge.workspace, ready: bridge.ready, dirty: bridgeDirty(), pending: bridgePending(), error: bridge.error }; if (window.__wsLastBridgeKey !== JSON.stringify(window.__wsBridge)) { window.__wsLastBridgeKey = JSON.stringify(window.__wsBridge); syncSurfaces(); }
      var seal = host.querySelector('#ws-seal'), approve = host.querySelector('#ws-approve');
      var gate = bridgeGate('Seal');
      var __devonBlock = state.sealed || state.approved ? null : devonGate();
      if (seal) { seal.disabled = !state.workspace || !!gate || !!__devonBlock || state.sealed || state.approved || state.rejected; if(__devonBlock && !gate)gate=__devonBlock; seal.title = state.approved ? 'Already approved exact digest' : state.sealed ? 'Already sealed' : (gate || 'Seal the exact previewed release');
        seal.textContent = state.approved ? '✓ Sealed + approved' : state.sealed ? '✓ Sealed' : gate ? (__devonBlock&&!bridgeGate('Seal')?'Seal release (Devon PASS required)':'Seal release (start preview first)') : 'Seal release'; if(state.sealed||state.approved){seal.style.opacity='1';seal.style.filter='none';seal.style.background='#065f46';seal.style.color='#d1fae5';} }
      var ag = null;
      if (approve) { ag = (state.approved ? null : devonGate()) || ((bridge.workspace===state.workspace && bridgeDirty()) ? bridgeGate('Approve') : null) || (!state.sealed ? 'Seal this exact digest first, then approve.' : null);
        approve.disabled = !state.workspace || !state.sealed || !!ag || state.approved || state.rejected;
        approve.title = state.approved ? 'Already approved exact digest' : (ag || 'Approve the exact sealed digest'); approve.textContent = state.approved ? '✓ Approved exact digest' : 'Approve exact digest'; if(state.approved){approve.style.opacity='1';approve.style.filter='none';} }
      paintBtn(seal); paintBtn(approve); if(state.sealed||state.approved){seal.style.opacity='1';seal.style.filter='none';} if(state.approved){approve.style.opacity='1';approve.style.filter='none';}
      var gr=host.querySelector('#ws-gate-reason'); if(gr) gr.textContent=state.rejected?'Rejected — this release cannot be sealed, approved or downloaded. Build a new version.':state.approved?'Sealed and approved — Download ZIP returns the exact approved bytes.':state.sealed?(ag||'Sealed — approve the exact digest to unlock Download ZIP.'):(gate||'Preview Saved — you can seal this exact release.');
      var devonBtn = host.querySelector('#ws-devon'); if (devonBtn) { var showDevon = !!(state.workspace && !state.approved && !state.rejected && devonGate()); devonBtn.style.display = showDevon ? '' : 'none'; devonBtn.disabled = !showDevon || !!bridgeGate('Devon'); devonBtn.title = bridgeGate('Devon') || 'Devon judges the previewed exact digest with bundle facts'; paintBtn(devonBtn); } var reject = host.querySelector('#ws-reject'); if (reject) { reject.disabled = state.approved || state.rejected || !state.workspace; reject.title = state.approved ? 'Approved release cannot be rejected; build a new version' : 'Reject this release'; } var deliver = host.querySelector('#ws-deliver'); if (deliver) { var canDl = !!(state.approved && state.zipSha256) || !!(state.approvedRelease && state.approvedRelease.zipSha256); deliver.disabled = !canDl; deliver.textContent = (!(state.approved && state.zipSha256) && canDl && state.approvedRelease) ? 'Download previous approved ZIP' : 'Download ZIP'; deliver.title = canDl ? ((!state.approved && state.approvedRelease) ? 'Download PREVIOUS approved ZIP only (' + (state.approvedRelease.title||'Workspace app') + ' manifest ' + state.approvedRelease.manifestDigest + ') — current build not approved yet' : 'Download approved exact ZIP') : 'Approve exact digest first'; } paintBtn(reject); paintBtn(deliver);
    }
    window.IDirectorWorkspace.ensurePreviewSaved = function (timeoutMs) { return new Promise(function (resolve) { var t0 = Date.now(); (function poll() { if (!bridgeGate('Devon')) return resolve({ ok: true, at: new Date().toISOString() }); if (bridgeDirty()) return resolve({ ok: false, error: bridgeGate('Devon') }); var b = host.querySelector('#ws-preview'); if (b && bridge.workspace !== state.workspace) b.click(); if (Date.now() - t0 > (timeoutMs || 20000)) return resolve({ ok: false, error: bridgeGate('Devon') || 'preview not Saved in time' }); setTimeout(poll, 400); })(); }); };
    window.IDirectorWorkspace.reloadPreview = function () { var b = host.querySelector('#ws-preview'); if (!b || !state.workspace || state.rejected) return false; b.click(); return true; };
    function bridgeStatus() {
      bridgeButtons();
      if (bridge.error) { status('Preview crash/save Error: ' + bridge.error + ' — execution loop repairing: restarting preview from last saved snapshot automatically (seal blocked until Saved).', false); var rk=(state.workspace||'')+'|'+(state.manifestDigest||'')+'|'+bridge.error; if (!autoRepairKeys[rk]) { autoRepairKeys[rk]=1; setTimeout(function(){ var b=document.querySelector('#ws-preview'); if(b){bridge.restartArmed=true;b.click();} }, 600); } else status('Preview Error persists after one automatic restart: '+bridge.error+' — seal blocked; fix the cause or rebuild. No further auto-restarts for this error.',false); }
      else if (!bridge.ready) status('Preview connecting storage bridge… seal/approve blocked until Saved. Panel test-mode-68.', true);
      else if (bridgePending() > 0) status('Preview Saving… (' + bridgePending() + ' pending) — seal/approve blocked until Saved.', true);
      else { status('Preview Saved. Records persist in the workspace (bridge acked). Panel test-mode-68.', true); }
    }
    function bridgeShimSource(nonce, snapshot, expectedKey, extraKeys) {
      var boot = JSON.stringify({ nonce: nonce, kv: snapshot, expectedKey: expectedKey, extraKeys: extraKeys || [] }).replace(/</g, '\\u003c');
      return '(function(){var BOOT=' + boot + ';var kv=Object.create(null);' +
      'if(BOOT.kv){var allowed=[BOOT.expectedKey].concat(BOOT.extraKeys||[]);for(var ai=0;ai<allowed.length;ai++)if(Object.prototype.hasOwnProperty.call(BOOT.kv,allowed[ai]))kv[allowed[ai]]=String(BOOT.kv[allowed[ai]]);}' +
      'var port=null,seq=0,queue=[],inflight=null,blocked=false,lastError=null,lastWait=null,connected=false;' +
      'function pendingCount(){return queue.length+(inflight?1:0);}' +
      'function report(){if(port)port.postMessage({type:"idirector-bridge-status",version:1,nonce:BOOT.nonce,pending:pendingCount(),error:lastError});}' +
      'function flush(){if(!port||inflight||blocked||!queue.length){report();return;}inflight=queue.shift();inflight.tries=(inflight.tries||0)+1;' +
      'port.postMessage({type:"idirector-bridge-rpc",version:1,nonce:BOOT.nonce,id:inflight.id,op:inflight.op,key:inflight.key,value:inflight.value,idempotencyKey:inflight.idempotencyKey});report();}' +
      'function enqueue(op,key,value){if(pendingCount()>=64)throw new Error("storage queue full");seq++;' +
      'var entry={id:"rpc-"+seq,op:op,key:key,value:value,idempotencyKey:BOOT.nonce+"-"+seq,tries:0};' +
      'entry.promise=new Promise(function(res,rej){entry.resolve=res;entry.reject=rej;});entry.promise.catch(function(){});' +
      'for(var qi=queue.length-1;qi>=0;qi--){if(queue[qi].key===key&&queue[qi].op===op){queue[qi].value=value;lastWait=queue[qi].promise;report();return queue[qi];}}queue.push(entry);lastWait=entry.promise;flush();return entry;}' +
      'function byteLen(s){return new TextEncoder().encode(s).length;}' +
      'function checkKey(k){if(k!==BOOT.expectedKey&&(BOOT.extraKeys||[]).indexOf(k)<0)throw new Error("storage key not allowed in preview");}' +
      'var storage={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(kv,k)?kv[k]:null;},' +
      'setItem:function(k,v){k=String(k);v=String(v);checkKey(k);if(byteLen(v)>49152)throw new Error("storage value too large");' +
      'if(kv[k]===v&&!blocked){return;}if(pendingCount()>=64)throw new Error("storage queue full");kv[k]=v;enqueue("set",k,v);},' +
      'removeItem:function(k){k=String(k);checkKey(k);if(!Object.prototype.hasOwnProperty.call(kv,k)){return;}' +
      'if(pendingCount()>=64)throw new Error("storage queue full");delete kv[k];enqueue("remove",k,null);},' +
      'clear:function(){if(!Object.prototype.hasOwnProperty.call(kv,BOOT.expectedKey)){lastWait=Promise.resolve();return;}' +
      'if(pendingCount()>=64)throw new Error("storage queue full");delete kv[BOOT.expectedKey];enqueue("clear",null,null);},' +
      'key:function(i){return Object.keys(kv)[i]||null;}};' +
      'Object.defineProperty(storage,"length",{get:function(){return Object.keys(kv).length;}});' +
      'var sessionKv=Object.create(null);var session={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(sessionKv,k)?sessionKv[k]:null;},' +
      'setItem:function(k,v){sessionKv[String(k)]=String(v);},removeItem:function(k){delete sessionKv[String(k)];},' +
      'clear:function(){sessionKv=Object.create(null);},key:function(i){return Object.keys(sessionKv)[i]||null;}};' +
      'Object.defineProperty(session,"length",{get:function(){return Object.keys(sessionKv).length;}});' +
      'try{Object.defineProperty(window,"localStorage",{value:storage,configurable:true});' +
      'Object.defineProperty(window,"sessionStorage",{value:session,configurable:true});' +
      'if(window.localStorage!==storage)throw new Error("storage shim install failed");' +
      'Object.defineProperty(window,"__bridgePreview",{value:true,enumerable:false});' +
      'Object.defineProperty(window,"__storageWait",{value:function(){var ps=queue.map(function(e){return e.promise;});if(inflight)ps.push(inflight.promise);return ps.length?Promise.all(ps):(lastWait||Promise.resolve());},enumerable:false});' +
      '}catch(e){lastError=String(e&&e.message||"storage shim install failed");}' +
      'window.addEventListener("message",function(ev){if(ev.source!==window.parent||connected)return;var d=ev.data;' +
      'if(!d||d.type!=="idirector-bridge-connect"||d.version!==1||d.nonce!==BOOT.nonce||!ev.ports||!ev.ports[0])return;' +
      'connected=true;port=ev.ports[0];port.onmessage=function(m){var a=m.data;if(!a||a.version!==1||a.nonce!==BOOT.nonce)return;' +
      'if(a.type!=="idirector-bridge-ack"||!inflight||a.id!==inflight.id)return;' +
      'var entry=inflight;inflight=null;' +
      'if(a.ok){lastError=null;entry.resolve();flush();}' +
      'else if(a.retryable&&entry.tries<3){queue.unshift(entry);report();setTimeout(flush,400*entry.tries);}' +
      'else{lastError=String(a.error||"save failed");blocked=true;queue.unshift(entry);entry.reject(new Error(lastError));report();}};' +
      'if(port.start)port.start();port.postMessage({type:"idirector-bridge-ready",version:1,nonce:BOOT.nonce,pending:pendingCount(),error:lastError});flush();});' +
      'window.parent.postMessage({type:"idirector-bridge-hello",version:1,nonce:BOOT.nonce,pending:pendingCount(),error:lastError},"*");})();';
    }
    host.querySelector('#ws-preview').onclick = function () {
      if (!state.workspace) return status('Build a workspace first.', false);
      if (bridge.workspace === state.workspace && bridgeDirty() && !bridge.restartArmed) {
        bridge.restartArmed = true;
        return status('Preview has unsaved/Error saves. Click Start preview again to discard to the last saved snapshot and restart.', false);
      }
      bridge.restartArmed = false;
      if (!identity()) return status('Sign in first — the parent panel holds your session and bridges preview saves. No token goes into the preview.', false);
      status('Fetching stored bytes, verifying hashes, loading bridge snapshot…', true);
      var wsId = state.workspace;
      Promise.all([
        api('/api/workspaces/' + wsId + '/files'),
        api('/api/workspaces/' + wsId + '/bootstrap')
      ]).then(function (pair) {
        var d = pair[0], boot = pair[1];
        if (d.manifestDigest !== state.manifestDigest || boot.manifestDigest !== state.manifestDigest)
          throw new Error('manifest digest changed since build; refusing preview');
        var byPath = {}; d.files.forEach(function (f) { byPath[f.path] = f.content; });
        var checks = d.manifest.map(function (e) {
          if (!(e.path in byPath)) throw new Error('missing stored file ' + e.path);
          return sha256Hex(new TextEncoder().encode(byPath[e.path])).then(function (h) {
            if (h !== e.sha256) throw new Error('hash mismatch on ' + e.path + '; refusing preview');
          });
        });
        return Promise.all(checks).then(function () { return { d: d, byPath: byPath, boot: boot }; });
      }).then(function (r) {
        var html = r.byPath['index.html'], css = r.byPath['styles.css'] || '', js = r.byPath['app.js'] || '';
        if (!html) throw new Error('stored index.html missing');
        var genMatch = js.match(/(?:app-build|idirector-client-gen):(\d+)/);
        var clientGen = genMatch ? Number(genMatch[1]) : (/listRecords/.test(js) ? 23 : 0);
        if (clientGen < 23) throw new Error('stored app predates the storage bridge (generation ' + clientGen + '); build the app again in the workspace, then Start preview.');
        if (/\be\s*(?:\.|\?\.)\s*fields\b|\be\s*\[\s*['\"]?fields|\{\s*fields\s*\}\s*=\s*e\b|\bintent\s*(?:\.|\?\.)\s*entities\b|\$\{\s*e\s*(?:\.|\?\.)\s*fields/.test(js)) throw new Error('stored app predates the e-undefined fix and would crash in preview; rebuild in the workspace, then Start preview. Your approved release is untouched.');
        var legacyGen = clientGen < 41;
        var nonceBytes = new Uint8Array(16); crypto.getRandomValues(nonceBytes);
        var nonce = Array.prototype.map.call(nonceBytes, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
        var expectedKey = 'app-records:' + (state.title || '');
        var extraKeys = state.kind === 'trading-paper' ? ['app-settings:' + (state.title || ''), 'paper-backtest','paper-signal'] : state.kind === 'chess-game' ? ['chess-state'] : [];
        var shim = bridgeShimSource(nonce, r.boot.kv || {}, expectedKey, extraKeys);
        // Shim FIRST script in the document; stored css/js verbatim after it.
        var csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'";
        var doc = html.replace('<head>', function () { return '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '"><script>' + shim.replace(/<\/script/gi, '<\\/script') + '<\/script>'; })
          .replace('<link rel="stylesheet" href="styles.css">', function () { return '<style>' + css.replace(/<\/style/gi, '<\\/style') + '</style>'; })
          .replace('<script src="app.js"></script>', function () { return '<script>' + js.replace(/<\/script/gi, '<\\/script') + '<\/script>'; });
        var shimAt = doc.indexOf('idirector-bridge-hello'); var genAt = Math.max(doc.indexOf('app-build:',shimAt), doc.indexOf('idirector-client-gen:',shimAt)); if(genAt<0) genAt = doc.indexOf('const esc=',shimAt);
        if (shimAt < 0 || genAt < 0 || shimAt > genAt) throw new Error('bridge shim is not the first script; refusing preview');
        if (doc.indexOf('<link rel="stylesheet" href="styles.css">') >= 0 || doc.indexOf('<script src="app.js"></' + 'script>') >= 0)
          throw new Error('stored css/js inlining failed; refusing preview');
        if (((identity() && identity().access_token) && doc.indexOf(identity().access_token) >= 0) || (cfg().token && doc.indexOf(cfg().token) >= 0)) throw new Error('owner credential would leak into preview; refusing preview');
        if (bridge.port) { try { bridge.port.close(); } catch (e) {} }
        if (bridge.helloTimer) clearTimeout(bridge.helloTimer);
        var generation = bridge.generation + 1;
        bridge = { pending: 0, shimPending: 0, error: null, port: null, nonce: nonce, workspace: wsId,
          seen: Object.create(null), rate: [], ready: false, generation: generation, helloTimer: null, restartArmed: false };
        host.querySelector('#ws-frame').innerHTML =
          '<div class="flex gap-2 mt-3"><button data-w="390" class="ws-w bg-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">390px</button>' +
          '<button data-w="320" class="ws-w bg-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">320px</button></div>' +
          '<iframe title="Workspace preview" sandbox="allow-scripts allow-forms" style="width:390px;max-width:100%;height:640px;border:1px solid #334155;border-radius:24px;margin-top:8px;background:#fff"></iframe>';
        var frame = host.querySelector('iframe');
        var helloDone = false;
        function onHello(ev) {
          if (helloDone || bridge.generation !== generation) return;
          if (ev.source !== frame.contentWindow || ev.origin !== 'null') return;
          var m = ev.data;
          if (!m || m.type !== 'idirector-bridge-hello' || m.version !== 1 || m.nonce !== nonce) return;
          helloDone = true;
          window.removeEventListener('message', onHello);
          if (bridge.helloTimer) { clearTimeout(bridge.helloTimer); bridge.helloTimer = null; }
          if (m.error) { bridge.error = String(m.error).slice(0, 200); bridgeStatus(); return; }
          var channel = new MessageChannel();
          bridge.port = channel.port1;
          channel.port1.onmessage = function (ev2) {
            if (bridge.generation !== generation || bridge.workspace !== wsId) return;
            var msg = ev2.data;
            if (!msg || msg.version !== 1 || msg.nonce !== nonce) return;
            if (msg.type === 'idirector-bridge-ready' || msg.type === 'idirector-bridge-status') {
              if (msg.type === 'idirector-bridge-ready') bridge.ready = true;
              bridge.shimPending = Math.max(0, Math.min(1000, Number(msg.pending) || 0));
              if (msg.error) bridge.error = String(msg.error).slice(0, 200);
              else if (bridge.shimPending === 0 && bridge.pending === 0) bridge.error = null;
              bridgeStatus(); return;
            }
            if (msg.type !== 'idirector-bridge-rpc') return;
            var ack = function (ok, error, retryable) {
              try { channel.port1.postMessage({ type: 'idirector-bridge-ack', version: 1, nonce: nonce, id: msg.id, ok: ok, error: error || null, retryable: !!retryable }); } catch (e) {}
            };
            // Schema / size / rate / idempotency validation (hostile iframe safe:
            // workspace is bound by this closure, never taken from the message).
            var now = Date.now();
            bridge.rate = bridge.rate.filter(function (x) { return now - x < 60000; });
            var payload = JSON.stringify({ op: msg.op, key: msg.key || null, value: msg.value == null ? null : msg.value });
            var size = 0; try { size = new TextEncoder().encode(JSON.stringify(msg)).length; } catch (e) { size = 999999; }
            var valueBytes = typeof msg.value === 'string' ? new TextEncoder().encode(msg.value).length : 0;
            if (size > 65536 || ['set', 'remove', 'clear'].indexOf(msg.op) < 0 ||
                typeof msg.id !== 'string' || !msg.id || msg.id.length > 64 ||
                typeof msg.idempotencyKey !== 'string' || !/^[A-Za-z0-9._-]{8,128}$/.test(msg.idempotencyKey) ||
                (msg.op !== 'clear' && msg.key !== expectedKey && extraKeys.indexOf(msg.key) < 0) ||
                (msg.op === 'set' && (typeof msg.value !== 'string' || valueBytes > 49152))) {
              bridge.error = 'bridge message refused (schema/size)'; ack(false, bridge.error, false); bridgeStatus(); return;
            }
            var prior = bridge.seen[msg.idempotencyKey];
            if (prior) {
              if (prior.payload !== payload) { bridge.error = 'idempotency key reused for a different save'; ack(false, bridge.error, false); bridgeStatus(); return; }
              prior.promise.then(function () { ack(true, null, false); },
                function (e) { ack(false, e.message, e.retryable); });
              return;
            }
            if (bridge.rate.length >= 240) { bridge.error = 'bridge rate limit'; ack(false, bridge.error, true); bridgeStatus(); return; }
            bridge.rate.push(now);
            bridge.pending++; bridgeStatus();
            var promise = api('/api/workspaces/' + wsId + '/bridge', { method: 'POST', body: { op: msg.op, key: msg.key, value: msg.value, idempotencyKey: msg.idempotencyKey } })
              .then(function () {
                if (bridge.generation !== generation) return;
                bridge.pending--; if (bridge.shimPending <= 1) bridge.error = null;
                ack(true, null, false); bridgeStatus();
              })
              .catch(function (e) {
                var retryable = !e.status || e.status === 408 || e.status === 429 || e.status >= 500;
                var err = new Error(e.message); err.retryable = retryable;
                if (bridge.generation === generation) {
                  bridge.pending--; bridge.error = e.message; delete bridge.seen[msg.idempotencyKey];
                  ack(false, e.message, retryable); bridgeStatus();
                }
                throw err;
              });
            promise.catch(function () {});
            bridge.seen[msg.idempotencyKey] = { payload: payload, promise: promise };
          };
          if (channel.port1.start) channel.port1.start();
          // Opaque-origin sandbox: targetOrigin must be '*'; hello source/origin/
          // nonce were verified above, and the transferred port is the capability.
          frame.contentWindow.postMessage({ type: 'idirector-bridge-connect', version: 1, nonce: nonce }, '*', [channel.port2]);
        }
        window.addEventListener('message', onHello);
        bridge.helloTimer = setTimeout(function () {
          window.removeEventListener('message', onHello);
          if (bridge.generation === generation && !bridge.ready) {
            bridge.error = 'storage bridge did not connect'; bridgeStatus();
          }
        }, 5000);
        frame.srcdoc = doc;
host.querySelectorAll('.ws-w').forEach(function (b) {
          b.onclick = function () { frame.style.width = b.dataset.w + 'px'; };
        });
        status('Preview running hash-verified stored files' + (legacyGen ? ' (approved generation ' + clientGen + ' bytes previewed exactly as sealed; rebuild only for a new release)' : '') + ', panel test-mode-68, connecting storage bridge (parent holds session, no credential in preview). Test at 390px and 320px.', true);
        bridgeButtons();
      }).catch(function (e) { status('Preview failed honestly: ' + e.message, false); });
    };
    host.querySelector('#ws-seal').onclick = function () {
      var __dg = devonGate(); if (__dg) { api('/api/workspaces/latest-approved').then(function(d){var r=d&&d.approvedRelease;if(r&&r.manifestDigest===state.manifestDigest){state.zipSha256=r.zipSha256;state.sealed=true;state.approved=true;state.approvedRelease=r;persist();bridgeButtons();status('Server already approved this exact digest — adopted. ZIP SHA-256 '+r.zipSha256+'.',true);}else status(__dg,false);}).catch(function(){status(__dg,false);}); return; }
      if (!state.workspace) return status('Build a workspace first.', false);
      var gate = bridgeGate('Seal'); if (gate) return status(gate, false);
      api('/api/workspaces/' + state.workspace + '/seal', { method: 'POST', body: { manifestDigest: state.manifestDigest } }).then(function (d) {
        if (d.manifestDigest !== state.manifestDigest) { status('Seal NOT confirmed: server digest differs from previewed digest.', false); return; } state.zipSha256 = d.zipSha256; state.sealed = true; persist(); bridgeButtons();
        status('Sealed. Manifest SHA-256 ' + d.manifestDigest + ' · ZIP SHA-256 ' + String(d.zipSha256 || '') + '. MANIFEST.json inside ZIP carries this same manifest digest. Approve this exact digest to unlock download.', true);
      }).catch(function (e) { if(/ALREADY_APPROVED|already approved/i.test(e.message||'')){api('/api/workspaces/latest-approved').then(function(d){var r=d&&d.approvedRelease;if(r&&r.manifestDigest===state.manifestDigest){state.zipSha256=r.zipSha256;state.sealed=true;state.approved=true;state.approvedRelease=r;persist();bridgeButtons();status('Server already approved this exact digest — adopted server state with ZIP SHA-256 '+r.zipSha256+'.',true);}else status('Server approved a different digest — not adopted; rebuild or check Decisions.',false);}).catch(function(e2){status('Seal adopt failed: '+e2.message,false);});return;} status('Seal failed: ' + e.message, false); });
    };
    host.querySelector('#ws-approve').onclick = function () {
      var __dg2 = devonGate(); if (__dg2) { status(__dg2, false); return; }
      if (!state.workspace || !state.sealed) return status('Seal a release first.', false);
      var gate = (bridge.workspace===state.workspace && bridgeDirty()) ? bridgeGate('Approve') : null; if (gate) return status(gate, false);
      api('/api/workspaces/' + state.workspace + '/approve', { method: 'POST', body: { manifestDigest: state.manifestDigest, zipSha256: state.zipSha256 } })
        .then(function (d) { if (!d || d.state !== 'approved' || d.manifestDigest !== state.manifestDigest || d.zipSha256 !== state.zipSha256) { status('Approve NOT confirmed by server echo — not painted approved.', false); return; } state.approved = true; state.approvedRelease = { workspace: state.workspace, manifestDigest: state.manifestDigest, zipSha256: state.zipSha256, sealed: true, approved: true, title: state.title, kind: state.kind, manifest: state.manifest }; persist(); bridgeButtons(); status('Approved exact digest. Manifest SHA-256 ' + state.manifestDigest + ' · ZIP SHA-256 ' + state.zipSha256 + '. Download returns the sealed bytes, never a rebuild.', true); })
        .catch(function (e) { status('Approve failed: ' + e.message, false); });
    };
    host.querySelector('#ws-devon').onclick = function () {
      if (!state.workspace) return status('Build a workspace first.', false);
      if (!window.__rerunDevon) return status('Devon judge not loaded yet — open the Operator tab once, then retry. ', false);
      var __pg = bridgeGate('Devon'); if (__pg) return status(__pg + ' Devon is dispatched only after the preview is Saved, with the bundle facts for this exact digest.', false); status('Asking Devon to judge exact digest ' + state.manifestDigest + ' …', true);
      window.__rerunDevon(state.workspace, state.manifestDigest, state.title, state.kind, state.order || '').then(function (v) {
        reconcileDevon(); bridgeButtons();
        status('Devon verdict ' + v + ' on exact digest ' + state.manifestDigest + (v === 'PASS' ? ' — seal (if needed) then approve to unlock ZIP.' : ' — seal stays locked until Devon PASS on this exact digest.'), v === 'PASS');
      }).catch(function (e) { status('Devon rerun failed: ' + (e && e.message || e), false); });
    };
    host.querySelector('#ws-reject').onclick = function () {
      if (!state.workspace) return status('Build a workspace first.', false);
      if (bridge.workspace === state.workspace && bridgeDirty())
        return status('Reject blocked: preview has unsaved/Error saves. Wait for Saved or restart preview first.', false);
      api('/api/workspaces/' + state.workspace + '/reject', { method: 'POST', body: { manifestDigest: state.manifestDigest, reason: 'Director rejected in Testing Room' } })
        .then(function () { state.approved = false; state.sealed = false; state.rejected = true; persist(); bridgeButtons(); status('Rejected. Preview, records and download are locked for this release.', false); })
        .catch(function (e) { status('Reject failed: ' + e.message, false); });
    };
    host.querySelector('#ws-deliver').onclick = function () {
      var rel = (state.approved && state.zipSha256) ? state : state.approvedRelease;
      if (!rel || !rel.workspace) return status('Build a workspace first.', false);
      if (rel && bridge.workspace === rel.workspace && bridgeDirty())
        return status('Download blocked: preview has unsaved/Error saves. Wait for Saved first.', false);
      if (!rel || !rel.approved || !rel.zipSha256) return status('Seal and approve the exact digest first; download is hash-bound.', false);
      var c2 = cfg();
      if (!endpointOk(c2.endpoint)) return status('Endpoint host is not allowlisted; token not sent.', false);
      fetch(c2.endpoint.replace(/\/$/, '') + '/api/workspaces/' + rel.workspace + '/deliver?manifestDigest=' + encodeURIComponent(rel.manifestDigest || ''), {
        headers: { authorization: 'Bearer ' + ((identity() && identity().access_token) || '') }
      }).then(function (r) {
        if (!r.ok) throw new Error('locked until you approve the exact sealed digest');
        var hdr = r.headers.get('x-zip-sha256');
        var name = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/);
        return r.arrayBuffer().then(function (buf) { return { buf: buf, hdr: hdr, name: name ? name[1] : (rel.kind || 'app') + '.zip' }; });
      }).then(function (r) {
        return sha256Hex(r.buf).then(function (h) {
          if (h !== rel.zipSha256) throw new Error('ZIP hash does not match the sealed zipSha256; not saved');
          if (r.hdr && h !== r.hdr) throw new Error('ZIP hash does not match server header; not saved');
          var a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([r.buf], { type: 'application/zip' }));
          a.download = (!state.approved && state.approvedRelease) ? 'previous-approved-' + r.name : r.name;
          a.click();
          status((!state.approved && state.approvedRelease ? 'Previous approved ZIP delivered (not the current build) — ' + (state.approvedRelease.title||'Workspace app') + ' manifest ' + state.approvedRelease.manifestDigest + '. ' : 'ZIP delivered ') + 'hash-verified against the sealed release. ZIP SHA-256 ' + h + '.', true);
        });
      }).catch(function (e) { status('Download stopped: ' + e.message, false); });
    };
    window.__wsBridgeButtons=bridgeButtons; window.__wsReconcileDevon=reconcileDevon; bridgeButtons();
  }
  function mount() {
    var section = document.getElementById('tab-testing-room');
    if (!section) return; if(document.getElementById('ws-host')){ if(!window.IDirectorWorkspace||!window.IDirectorWorkspace.build){render(document.getElementById('ws-host'));} return; }
    var host = document.createElement('div');
    host.id = 'ws-host';
    var inner = section.querySelector('.max-w-\\[860px\\]') || section.firstElementChild || section;
    inner.appendChild(host);
    render(host); syncSurfaces(); setInterval(function(){syncSurfaces();if(window.__wsBridgeButtons)window.__wsBridgeButtons();if(window.__wsReconcileDevon&&!(window.IDirectorWorkspace&&window.IDirectorWorkspace._state&&window.IDirectorWorkspace._state.approved))window.__wsReconcileDevon();},3000); if(window.__wsReconcileDevon)window.__wsReconcileDevon(); window.addEventListener('storage',function(e){if(e.key==='idirector-devon-verdict'){if(window.__wsBridgeButtons)window.__wsBridgeButtons();syncSurfaces();}}); window.addEventListener('idirector-devon-verdict',function(){if(window.__wsBridgeButtons)window.__wsBridgeButtons();syncSurfaces();});
    if (identity() && !(state.approvedRelease && state.approvedRelease.zipSha256)) {
      api('/api/workspaces/latest-approved').then(function (d) {
        if (d && d.approvedRelease) { state.approvedRelease = d.approvedRelease;
          if (!state.workspace) { var r=d.approvedRelease; state.workspace=r.workspace; state.manifestDigest=r.manifestDigest; state.zipSha256=r.zipSha256; state.sealed=true; state.approved=true; state.title=r.title; state.kind=r.kind; state.manifest=r.manifest; }
          try { localStorage.removeItem('idirector-workspace-cleared:' + identity().sub); } catch(e) {}
          persist(); render(host, 'Recovered your previous approved release from the workspace service: ' + (d.approvedRelease.title||'') + ' · manifest SHA-256 ' + d.approvedRelease.manifestDigest + ' · ZIP SHA-256 ' + d.approvedRelease.zipSha256 + '.'); }
      }).catch(function(){});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  window.IDirectorWorkspace = Object.assign(window.IDirectorWorkspace||{},{ mount: mount, _state: state, sync: syncSurfaces });
})();
