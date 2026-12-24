/* Execution Workspace client (msg063 honest wiring, test-mode-70).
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
    var multiEnt = Array.isArray(entities) && entities.length > 1;
    var dupForm = multiEnt ? [] : dupOf(namedControls.map(function (c) { return c.name; }));
    var dupFields = multiEnt ? [] : (fields ? dupOf(fields.map(function (f) { return f.name; })) : []);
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
    var fieldsLine = multiEnt ? entities.map(function (e) { return e.name + '(' + (e.fields || []).map(function (f) { return f.name + ':' + f.type + (f.optional ? ' optional' : ' required'); }).join(', ') + ')'; }).join(' · ')
      : fields ? fields.map(function (f) { return f.name + ':' + f.type + (f.choices ? '(' + f.choices.join('/') + ')' : '') + (f.optional ? ' optional' : ' required') + (f.min !== undefined ? ' min ' + f.min : '') + (f.integer ? ' whole' : ''); }).join(', ')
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
      var _gt = ((/<title>([^<]*)<\/title>/i.exec(idx || '') || [])[1] || '').trim()
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
      /* live69 packet title line, derived not listed: subject words come from
         the order's subject noun phrase only; every field name/label,
         quantity-unit word and capability-clause token is excluded from
         counting as subject. present only on a subject-head word (plus a
         non-excluded subject modifier when the head is also a unit word),
         so field-word / unit-word / novel-capability titles can never mask
         a wrong subject, whatever vocabulary they use. */
      function _stem(w) { w = String(w || '').toLowerCase();
        if (/ies$/.test(w) && w.length > 3) w = w.slice(0, -3) + 'y';
        else if (/(s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
        else if (/s$/.test(w) && !/ss$/.test(w) && w.length > 2) w = w.slice(0, -1);
        return w; }
      function _toks(t) { return String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 2 && !/^\d+$/.test(w); }); }
      function _camelToks(n) { return _toks(String(n || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ')); }
      var _scaffold = { build:1, create:1, make:1, app:1, tracker:1, inventory:1, stock:1, log:1, list:1, collection:1, ledger:1, planner:1, journal:1, register:1, catalog:1, catalogue:1, box:1, for:1, each:1, my:1, the:1, a:1, an:1, our:1, keep:1, with:1, and:1, of:1, records:1, record:1, item:1, items:1, thing:1, things:1, please:1, me:1, game:1, desk:1, inspections:1, inspection:1, tests:1, rota:1, fields:1, field:1, index:1, indexes:1, indices:1, archive:1, archives:1, diary:1, diaries:1, organizer:1, organiser:1, binder:1, notebook:1, cabinet:1, board:1, database:1, registry:1, directory:1 };
      /* live69 status-tail grammar mirror of worker statusTailAt: a
         subject NP's trailing status postmodifier (adjective/participle
         + infinitive, passive infinitive, participle phrase, status
         adjective + PP, copula/relative/adverbial tail) is scaffolding,
         whatever words it uses; the packet head word is the subject
         head, never the tail. */
      function _statusTailAt(words) {
        var PART_IRREG = /^(bound|set|laid|kept|held|left|gone|done|made|put|taken|given|shown|built|sent|sold|bought|brought|caught|taught|written|chosen|frozen|broken|spoken|worn|torn|grown|known|drawn|driven|hidden|beaten|forgotten|begun|run|come|become|paid|met|swept|dealt|meant|spent|lost|found|told|thought|understood|stood|sat|won|read|led|fed)$/;
        function isPart(w) { return PART_IRREG.test(w) || (w.length >= 5 && /ing$/.test(w) && !/^(king|ring|thing|string|spring|morning|evening|ceiling|building|painting|drawing|clothing|lighting|wedding|meeting|opening|closing)$/.test(w)) || (w.length >= 4 && /(ed|en)$/.test(w) && !/^(red|bed|shed|seed|weed|deed|speed|breed|garden|kitchen|children|wooden|golden|woollen|woolen|linen|oaken|earthen|leaden|silken|waxen|ashen|brazen|flaxen|hempen)$/.test(w)); }
        var STATUS = /^(ready|due|about|set|bound|fit|free|clear|ripe|good|able|willing|eager|keen|likely|certain|sure|safe|open|shut|full|empty|available|pending|present|absent|complete|up|out|off|away|back|home|ashore|aboard|overseas|upstairs|downstairs|outside|inside|nearby|elsewhere|done|gone|left|held|stored|stocked|remaining)$/;
        var PREP = /^(for|of|in|on|at|by|under|over|into|onto|upon|from|against|among|between|behind|beside|near|with|without|within|across|through|along|around|before|after)$/;
        var PARTICLE = /^(out|up|off|away|back|down|over|aside|apart|together|along|through|in|on|forward|forth|home)$/;
        function ADV(w) { return (/ly$/.test(w) && w.length > 3) || /^(now|still|already|almost|just|yet|soon|today|tomorrow|yesterday|tonight|presently|currently|recently|newly|freshly|finally|nearly|quite|very|well|long|once|twice|again)$/.test(w); }
        function plural(w) { return /(s|ae|i)$/.test(w) && !/(ss|us|is|os)$/.test(w) && w.length > 2; }
        var FUNC = /^(a|an|the|my|our|your|this|these|those|each|every|of|for|in|on|at|to|with|and|or|by|from|into|over|under|after|before|is|are|was|were|be|been|being)$/;
        for (var i = 1; i < words.length; i++) {
          var w = words[i], prev = words[i - 1], next = words[i + 1];
          if (/^(that|which|who)$/.test(w) && next) return i;
          if (/^(is|are|was|were|be|been|being)$/.test(w) && next && (STATUS.test(next) || isPart(next) || ADV(next) || PREP.test(next) || next === 'to')) return i;
          if (w === 'not' && next && (/^(yet|still)$/.test(next) || isPart(next) || STATUS.test(next))) return i;
          if (w === 'yet' && next === 'to') return i;
          if (w === 'still' && next && (isPart(next) || STATUS.test(next) || PREP.test(next)) && (i >= 2 || plural(prev))) return i;
          if (ADV(w) && !next) return i;
          if (ADV(w) && next && (isPart(next) || STATUS.test(next) || PREP.test(next)) && (i >= 2 || plural(prev))) return i;
          if (w === 'to' && next && !FUNC.test(prev) && !/^(what|which|who|whom|whose|when|where|why|how|it|this|that|them|us|me|you|him|her|one|something|anything|nothing|everything)$/.test(prev)) {
            var b = i;
            if (STATUS.test(prev) || isPart(prev)) { b = i - 1; if (b >= 2 && ADV(words[b - 1])) b--; }
            if (b >= 1) return b;
          }
          if (isPart(w)) {
            if (!next) { if (i >= 2) return i; }
            else if (PREP.test(next) || PARTICLE.test(next)) return i;
            else if (next === 'and' && words[i + 2] && (STATUS.test(words[i + 2]) || isPart(words[i + 2]))) return i;
            else if (ADV(next)) return i;
            else if (/ing$/.test(w) && !FUNC.test(next) && ((i >= 2 && (plural(prev) || i >= 3)) || (i === 1 && plural(prev) && (!plural(next) || /^(awaiting|undergoing|receiving|expecting|needing|wanting|seeking|facing|entering|leaving|joining|reaching|approaching)$/.test(w))))) return i;
          }
          if (STATUS.test(w)) {
            if (!next) { if (i >= 2) return i; }
            else if (PREP.test(next) || PARTICLE.test(next) || ADV(next)) return i;
            else if (next === 'and' && words[i + 2] && (STATUS.test(words[i + 2]) || isPart(words[i + 2]))) return i;
          }
          if (next === 'and' && words[i + 2] && (STATUS.test(words[i + 2]) || isPart(words[i + 2])) && (i >= 2 || plural(prev)) && !FUNC.test(w) && !isPart(w)) return i;
          if (/^(in|on|at|by|under|over|behind|beside|near|among|between|from)$/.test(w) && next && (i >= 2 || plural(prev))) {
            if (!words.slice(i + 1).some(function (x) { return /^(keep|fields?|with|that|which|who|when|will|would|can|could|should|but|then|filter|search)$/.test(x); })) return i;
          }
          if (/^(upstairs|downstairs|outside|inside|ashore|aboard|overseas|nearby|elsewhere)$/.test(w) && (!next || PREP.test(next))) return i;
        }
        return -1;
      }
      function _isStatusTailWord(w) {
        w = String(w || '').toLowerCase();
        return /^(ready|due|about|set|bound|fit|free|clear|ripe|good|able|willing|eager|keen|likely|certain|sure|safe|open|shut|full|empty|available|pending|present|absent|complete|up|out|off|away|back|home|ashore|aboard|overseas|upstairs|downstairs|outside|inside|nearby|elsewhere|done|gone|left|held|stored|stocked|remaining|now|still|already|almost|just|yet|soon|today|tomorrow|yesterday|tonight|presently|currently|recently|newly|freshly|finally|nearly)$/.test(w)
          || /ly$/.test(w)
          || /^(laid|kept|made|put|taken|given|shown|built|sent|sold|bought|brought|caught|taught|written|chosen|frozen|broken|spoken|worn|torn|grown|known|drawn|driven|hidden|beaten|forgotten|begun|run|come|become|paid|met|swept|dealt|meant|spent|lost|found|told|thought|understood|stood|sat|won|read|led|fed)$/.test(w)
          || (w.length >= 5 && /ing$/.test(w) && !/^(king|ring|thing|string|spring|morning|evening|ceiling|building|painting|drawing|clothing|lighting|wedding|meeting|opening|closing)$/.test(w))
          || (w.length >= 4 && /(ed|en)$/.test(w) && !/^(red|bed|shed|seed|weed|deed|speed|breed|garden|kitchen|children|wooden|golden|woollen|woolen|linen|oaken|earthen|leaden|silken|waxen|ashen|brazen|flaxen|hempen)$/.test(w));
      }
      function _stripStatusTail(np) {
        var orig = String(np || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
        var flat = [], owner = [];
        orig.forEach(function (word, oi) { word.toLowerCase().split(/[^a-z']+/).filter(Boolean).forEach(function (part) { flat.push(part.replace(/^'+|'+$/g, '')); owner.push(oi); }); });
        var b = _statusTailAt(flat);
        if (b <= 0) return orig.join(' ');
        return orig.slice(0, owner[b]).join(' ');
      }
      function _stripTail(np) { var t = String(np || '').trim().replace(/\s+/g, ' ');
        for (var i = 0; i < 6; i++) { var before = t;
          t = _stripStatusTail(t).replace(/\s+(?:and|or)$/i, '');
          t = t.replace(/\s+(?:currently|presently|now|today)\s+(?:in|on|at)\s+(?:the\s+|a\s+|an\s+)?[a-z][a-z-]*(?:\s+[a-z][a-z-]*)?$/i, '');
          t = t.replace(/\s+(?:in|on|at|to)\s+(?:the\s+|a\s+|an\s+)?(?:stock|hand|storage|inventory|store|site)$/i, '');
          t = t.replace(/\s+(?:currently\s+|presently\s+|now\s+)?(?:held|available|remaining|stored|stocked|left)$/i, function (mm) { return t.slice(0, t.length - mm.length).trim().split(/\s+/).length >= 2 ? '' : mm; });
          t = t.replace(/\s+(?:we|i|you|they)(?:'ve| have| hold| keep| stock| got)+$/i, function (mm) { return t.slice(0, t.length - mm.length).trim().split(/\s+/).length >= 2 ? '' : mm; });
          var m = /^(.*\S)\s+(?:in|on|at)\s+(?:the\s+|a\s+|an\s+)?[a-z][a-z-]*(?:\s+[a-z][a-z-]*)?$/i.exec(t);
          if (m && (m[1].trim().split(/\s+/).length >= 2 || (/(?:s|ae|i)$/i.test(m[1].trim().split(/\s+/).pop()) && !/(?:ss|us|is|os)$/i.test(m[1].trim().split(/\s+/).pop())))) t = m[1].trim();
          if (t === before) break; }
        return t; }
      function _callItTitle(s) {
        var m = /\bcall(?:ed)?\s+it\b/i.exec(s); if (!m) return null;
        var i = m.index + m[0].length;
        while (i < s.length && /\s/.test(s[i])) i++;
        if (s[i] === ':' || s[i] === '=') { i++; while (i < s.length && /\s/.test(s[i])) i++; }
        var pairs = { '"': '"', "'": "'", '‘': '’', '“': '”', '`': '`' };
        if (pairs[s[i]]) { var close = pairs[s[i]];
          for (var j = i + 1; j < s.length; j++) { if (s[j] !== close) continue;
            var after = s.slice(j + 1);
            if (!after.trim() || /^\s*[,;.:!?)\]}]/.test(after)) return s.slice(i + 1, j);
            var wm = /^\s+([A-Za-z]+)\b/.exec(after);
            if (wm && /^(?:keep|with|and|warning|warn|alert|flag|filter|search|fields?|add|edit|delete|for|then|please|stock|inventory|tracker|log|list|collection|app|records?)$/i.test(wm[1])) return s.slice(i + 1, j); }
          return null; }
        /* unquoted colon is subtitle punctuation unless a strong clause
           introducer follows it (mirror of worker extractCallIt); a
           colon-plus-comma-list ambiguity returns null, never truncated */
        var rest0 = s.slice(i);
        var strong = /^(?:keep\b|fields?\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b|for\s+each|then|please|(?:build|create|make)\s+(?:me\s+)?(?:a|an|the)\b|add\s+(?:a|an|the|records?|items?|entries)\b|edit\b|delete\b)/i;
        var pos = 0, raw = null, subtitle = false, internalComma = false, internalSemi = false;
        var commaClause = /^(?:and\s+)?(?:keep\b|with\b|fields?\b|columns?\b|warning\b|warn\b|alert\b|flag\b|filter\b|search\b|add\b|edit\b|delete\b|for\s+each|then|please|build\b|create\b|make\b|track\b|log\b|record\b|no\b|not\b|never\b|without\b|zero\b|paper\s+only\b|simulated\s+only\b)|^[a-z]+(?:-[a-z]+)*-(?:free|less)\b|^(?:broker|forecast|guarantee|trade|trading|margin|signal|prediction|bot|credential|password|leverage|automation|speculation|derivative)less\b|^non-(?:broker|trading|live|forecast|guarantee)\b|^(?:avoid|shun|eschew|forgo|forego|omit|exclude|excluding|skip|abstain|refrain|desist|steer|stay|leave|away\s+from|under\s+no|in\s+no|by\s+no|not\s+in\s+any|on\s+no\s+account|hands\s+off|opt\s+out|far\s+from|anything\s+but|instead\s+of|rather\s+than|this\s+is\s+not|keep\s+(?:brokers?|trading|forecasts?|predictions?|live|margin|speculation|signals?)\s+(?:out|away|clear)|(?:brokers?|trading|forecasts?|predictions?|signals?|margin|leverage|speculation|guaranteed\s+\w+|live\s+\w+)\s+(?:is|are|stays?|remains?)\s+(?:forbidden|banned|prohibited|excluded|barred|off|not)|(?:brokers?|trading|forecasts?|predictions?)\s+(?:forbidden|banned|prohibited|excluded))\b|^(?:broker\w*\s+access|brokerage|live\s+quotes?|trading|forecasts?|brokers?|margin|speculation)\s*:/i;
        /* semicolon inside an unquoted Director title is title
           punctuation taken whole to its clause boundary (mirror of
           worker extractCallIt); a strong clause introducer after
           it still ends the title, never silently truncated */
        var semiClause = /^(?:and\s+)?(?:keep\b|fields?\b|columns?\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b|for\s+each|then|please|(?:build|create|make)\s+(?:me\s+)?(?:a|an|the)\b|add\s+(?:a|an|the|records?|items?|entries)\b|edit\b|delete\b|track\b|log\b|record\b|no\b|not\b|never\b|without\b|zero\b|paper\s+only\b|simulated\s+only\b)|^[a-z]+(?:-[a-z]+)*-(?:free|less)\b|^(?:broker|forecast|guarantee|trade|trading|margin|signal|prediction|bot|credential|password|leverage|automation|speculation|derivative)less\b|^non-(?:broker|trading|live|forecast|guarantee)\b|^(?:avoid|shun|eschew|forgo|forego|omit|exclude|excluding|skip|abstain|refrain|desist|steer|stay|leave|away\s+from|under\s+no|in\s+no|by\s+no|not\s+in\s+any|on\s+no\s+account|hands\s+off|opt\s+out|far\s+from|anything\s+but|instead\s+of|rather\s+than|this\s+is\s+not|keep\s+(?:brokers?|trading|forecasts?|predictions?|live|margin|speculation|signals?)\s+(?:out|away|clear)|(?:brokers?|trading|forecasts?|predictions?|signals?|margin|leverage|speculation|guaranteed\s+\w+|live\s+\w+)\s+(?:is|are|stays?|remains?)\s+(?:forbidden|banned|prohibited|excluded|barred|off|not)|(?:brokers?|trading|forecasts?|predictions?)\s+(?:forbidden|banned|prohibited|excluded))\b|^(?:broker\w*\s+access|brokerage|live\s+quotes?|trading|forecasts?|brokers?|margin|speculation)\s*:/i;
        while (raw === null) {
          var seg = rest0.slice(pos);
          var dm = (subtitle
            ? /[,;.!?\n:]|\s+and\s+(?:keep|with|filter|search|warning|warn|alert|flag|add|edit|delete)\b|\s+(?:keep\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|fields?\b|for\s+each\b|then\b|please\b|with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b)/i
            : /[,;.!?\n:]|\s+and\s+(?:keep|with|filter|search|warning|warn|alert|flag|add|edit|delete)\b|\s+(?:keep\b|with\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|fields?\b|add\b|edit\b|delete\b|for\s+each\b|then\b|please\b)/i).exec(seg);
          if (!dm) { raw = rest0; break; }
          var at = pos + dm.index, ch = rest0[at];
          if (ch === ':') {
            var afterC = rest0.slice(at + 1).replace(/^\s+/, '');
            if (!afterC || strong.test(afterC)) { raw = rest0.slice(0, at); break; }
            subtitle = true; pos = at + 1; continue;
          }
          /* terminal punctuation belongs to the title (mirror of
             worker extractCallIt): ! ? ellipsis and abbreviation/
             decimal periods never truncate; a lone sentence period
             after an ordinary word still delimits */
          if (ch === '!' || ch === '?' || ch === '.') {
            var runEnd = at; while (runEnd < rest0.length && /[.!?]/.test(rest0[runEnd])) runEnd++;
            var run = rest0.slice(at, runEnd);
            var beforeTok = (rest0.slice(0, at).match(/([A-Za-z]+(?:\.[A-Za-z]+)*|\d+)$/) || [])[1] || '';
            var abbrev = run === '.' && (/^\d+$/.test(beforeTok) && /^\d/.test(rest0[runEnd] || '') || beforeTok.length === 1 || beforeTok.indexOf('.') >= 0 || /^(?:co|st|dr|mr|mrs|ms|miss|messrs|mesdames|inc|ltd|corp|jr|sr|no|vs|etc|approx|appt|dept|est|fig|govt|gov|hon|insp|jun|sen|rep|sgt|capt|lieut|lt|col|gen|prof|rev|vol|pp|ed|al|mt|ft|ave|blvd|rd)$/i.test(beforeTok));
            var titlePunct = /[!?]/.test(run) || run.length >= 2 || abbrev || /^\s*[,;]/.test(rest0.slice(runEnd));
            if (titlePunct) {
              var afterRun = rest0.slice(runEnd).replace(/^[)\]}>»”’']+/, '').replace(/^\s+/, '');
              if ((!afterRun || /^(?:keep|fields?|columns?|with|warning|warn|alert|flag|filter|search|add|edit|delete|for\s+each|then|please|build|create|make|track|log|record)\b/i.test(afterRun)) && /[!?]/.test(run)) {
                var e2 = runEnd; while (e2 < rest0.length && /[)\]}>»”’']/.test(rest0[e2])) e2++;
                raw = rest0.slice(0, e2); break; }
              pos = runEnd; continue;
            }
          }
          if (ch === ';') {
            var afterSemi = rest0.slice(at + 1).replace(/^\s+/, '');
            if (afterSemi && !semiClause.test(afterSemi)) { internalSemi = true; pos = at + 1; continue; }
          }
          if (ch === ',') {
            var afterComma = rest0.slice(at + 1).replace(/^\s+/, '');
            if (subtitle) {
              if (afterComma && !commaClause.test(afterComma)) return null;
            } else if (afterComma && !commaClause.test(afterComma)) {
              /* comma inside an unquoted Director title is title
                 punctuation unless a clause introducer follows it
                 (mirror of worker extractCallIt): exact title whole,
                 truncated title never present */
              internalComma = true; pos = at + 1; continue;
            }
          }
          if (internalComma && /^\s/.test(dm[0])) { pos = at + dm[0].length; continue; }
          if (internalSemi && /^\s+with\b/i.test(dm[0]) && !/^\s+with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b/i.test(rest0.slice(at))) { pos = at + dm[0].length; continue; }
          raw = rest0.slice(0, at);
        }
        if (internalSemi) {
          var _semiSegs = raw.split(';');
          if (_semiSegs.length >= 3 && _semiSegs.slice(1).every(function (x) { return /^\s*[A-Za-z][A-Za-z' -]*$/.test(x) && x.trim().split(/\s+/).length <= 3; })) return null;
        }
        var _unq = raw.trim();
        return _unq ? _unq.replace(/^(\w+)(?:\s+\1)+$/i, '$1') : null; }
      var _callTitle = _callItTitle(ord);
      /* live69 denied proposition mirror: a front denied clause
         (avoid/steer-clear/forecasts-are-forbidden/under-no-
         circumstances/keep-out/this-is-not-for morphology) is
         never the ordered subject; subject derivation runs on
         the remaining ordered app exactly as the worker does */
      var _ordSubj = ord;
      for (var _ds = 0; _ds < 3; _ds++) {
        var _dm = /^\s*([^,;.]{1,80})[,;.]\s*/.exec(_ordSubj);
        if (!_dm) break;
        var _seg = _dm[1].trim();
        if (!/^(?:avoid|shun|eschew|forgo|forego|omit|exclude|excluding|skip|abstain|refrain|desist|steer|stay|leave|away\s+from|under\s+no|in\s+no|by\s+no|not\s+in\s+any|on\s+no\s+account|hands\s+off|opt\s+out|far\s+from|anything\s+but|instead\s+of|rather\s+than|this\s+is\s+not|no|not|never|without|zero|free\s+(?:of|from)|keep\s+(?:brokers?|trading|forecasts?|predictions?|live|margin|speculation|signals?)\s+(?:out|away|clear)|(?:brokers?|trading|forecasts?|predictions?|signals?|margin|leverage|speculation|guaranteed\s+\w+|live\s+\w+)\s+(?:is|are|stays?|remains?)?\s*(?:forbidden|banned|prohibited|excluded|barred|off|not)|(?:broker\w*\s+access|brokerage|live\s+quotes?|trading|forecasts?|brokers?)\s*:)/i.test(_seg)) break;
        if (!/\b(brokers?|brokerage|trading|forecasts?|predictions?|signals?|margin|leverage|speculation|guaranteed|profits?|live|quotes?|orders?|credentials?|passwords?|bots?|automation|tips?|advice)\b/i.test(_seg)) break;
        _ordSubj = _ordSubj.slice(_dm[0].length);
      }
      var _subjNp = null;
      var _fe = /\bfor each ([a-z0-9][a-z0-9' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(_ordSubj);
      if (_fe && !/\bkeep\b/i.test(_ordSubj.slice(0, _fe.index))) _subjNp = _fe[1];
      if (!_subjNp) { var _hf = /\b(?:tracker|inventory|log|list|collection|register|catalogue|catalog|ledger|planner|journal|archive|diary|organizer|organiser|rota|binder|notebook|cabinet|board|database|registry|directory|index|records?|stock|app)\s+for\s+(?:each\s+|my\s+|the\s+|our\s+)?([a-z][a-z' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(_ordSubj);
        if (_hf && !/\bkeep\b/i.test(_ordSubj.slice(0, _hf.index))) _subjNp = _hf[1].trim().replace(/\s+(?:stock|inventory)$/i, ''); }
      if (!_subjNp) { var _km = /\bkeep\b[\s\S]*?\bfor (?:each )?([a-z][a-z' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+with\b)/i.exec(_ordSubj);
        if (_km && !/^(items?|records?|one|entry|entries|things?)$/i.test(_km[1].trim()) && !/(?:not|never|no|nothing|avoid|excluding|exclude|abstain|refrain|steer|stay|leave|away|under\s+no|in\s+no|by\s+no|this\s+is\s+not|hands\s+off|opt\s+out|far\s+from|anything\s+but|instead\s+of|rather\s+than)\b[^,;]*\bfor\s+(?:each\s+)?$/i.test(_km[0].slice(0, _km[0].length - _km[1].length)) && !/^(?:live\s+|real\s+)?(?:trading|brokers?|brokerage|forecasts?|predictions?|margin|quotes?|speculation|signals?|leverage|guaranteed\s+\w+|broker\s+access)$/i.test(_km[1].trim())) _subjNp = _km[1]; }
      /* record head + of + subject NP (mirror of worker derivation):
         the of-NP is the subject, never the bare head alone */
      if (!_subjNp) { var _ho = /(?:^|[:;]\s*|\b(?:a|an|the|my|our|your|for|each|build|create|make|design|develop)\s+)(?:(?!(?:build|create|make|design|develop|please|me|i|we|need|want|keep|with|for|a|an|the|my|our|your|each)\b)[a-z][a-z-]*\s+){0,3}?(?:inventory|inventories|logs?|registers?|lists?|catalogs?|catalogues?|ledgers?|trackers?|records?|index|indexes|indices|collections?|journals?|planners?|archives?|box|boxes|diary|diaries|organizers?|organisers?|rotas?|binders?|notebooks?|cabinets?|boards?|databases?|registry|registries|directory|directories|stock)\s+of\s+(?:each\s+|my\s+|the\s+|our\s+)?([a-z0-9][a-z0-9' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(_ordSubj);
        if (_ho) { var _beforeHo = _ordSubj.slice(0, _ho.index);
          if (!/\bkeep\b/i.test(_beforeHo) || (/\bkeep\s*$/i.test(_beforeHo) && !/[,;]/.test(_beforeHo))) _subjNp = _ho[1].trim().replace(/\s+(?:stock|inventory)$/i, ''); } }
      /* opening head-of/for any head + subject-first NP (mirror of
         worker clause-role derivation): the complement / opening NP is
         the subject; the head phrase tokens are scaffolding for this
         order, so a bare-head title is GENERIC whatever the head words */
      if (!_subjNp) { var _ah = /^\s*(?:please\s+)?(?:(?:build|create|make|design|develop)\s+(?:me\s+)?|(?:i|we)\s+(?:need|want)\s+|keep\s+(?:an|a|the|my|our|your)\s+|for\s+)?(?:(?:an|a|the|my|our|your|each)\s+)?((?:(?!(?:build|create|make|design|develop|please|me|i|we|you|need|want|keep|with|and|or|to|in|on|at|by|from|track|log|record|save|manage|organize|plan|help|fields?|columns?|add|edit|delete|a|an|the|my|our|your|each|of|for)\b)[a-z][a-z'-]*\s+){0,3}?(?!(?:build|create|make|design|develop|please|me|i|we|you|need|want|keep|with|and|or|to|in|on|at|by|from|track|log|record|save|manage|organize|plan|help|fields?|columns?|add|edit|delete|a|an|the|my|our|your|each|of|for)\b)[a-z][a-z'-]*)\s+(?:of|for)\s+(?:each\s+|my\s+|the\s+|our\s+|your\s+)?([a-z0-9][a-z0-9' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(_ordSubj);
        if (_ah && !_isStatusTailWord(_ah[1].trim().split(/\s+/).pop()) && !/\b(?:tracker|stock|inventory|collection|log|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)\s*$/i.test(_ah[2].trim())) {
          _toks(_ah[1]).forEach(function (w) { _scaffold[w] = 1; });
          _subjNp = _ah[2].trim().replace(/\s+(?:stock|inventory)$/i, ''); } }
      if (!_subjNp) { var _sf = /^\s*(?:please\s+)?(?:(?:on\s+hand|in\s+stock|at\s+hand|in\s+storage)\s*[,;:]?\s+)?(?:(?:build|create|make)\s+(?:me\s+)?|(?:i|we)\s+(?:need|want)\s+|for\s+(?:each\s+)?|keep\s+(?:an|a|the|my|our|your)\s+|keep\s+(?=[a-z][a-z' -]*?[,;]\s*(?:keep|fields?)\b)|(?:track|log|record|save|manage)\s+(?:my\s+|the\s+|our\s+)?)?(?:(?:an|a|the|my|our|your|each)\s+)?([a-z][a-z'-]*(?:\s+(?!(?:keep|fields?|columns?|with)\b)[a-z][a-z'-]*){0,14}?)(?=\s*[,;:]\s*(?:keep|fields?|columns?|with)\b|\s*\.\s*(?:keep|fields?|columns?)\b|\s+(?:keep|fields?|columns?|with)\b)/i.exec(_ordSubj);
        if (_sf && !/^(build|create|make|track|log|record|keep|with|fields?|filter|search|warning|warn|alert|flag|cost|price|add|edit|delete|i|we|you|it|this|that|app)\b/i.test(_sf[1].trim()) && !/\b(?:so|can|could|will|would|i|we|you|track|tracking|log|logging|record|recording|manage|organize|help|want|need)\b/i.test(_sf[1])) _subjNp = _sf[1]; }
      if (!_subjNp) { var _lead = /^\s*(?:build|create|make)?\s*(?:me\s+)?(?:a\s+|an\s+|the\s+)?([a-z][a-z' -]{1,120}?)\s+(?:inventory|stock|collection|log|tracker|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)\b/i.exec(_ordSubj);
        if (_lead && !/\bapp (to|for)\b/i.test(_lead[1]) && !/^for each\b/i.test(_lead[1])) _subjNp = _lead[1]; }
      if (!_subjNp) { var _bf = /\b(?:build|create|make)\s+(?:me\s+)?(?:an?\s+|the\s+)?(?:app\s+for\s+(?:my\s+|the\s+|our\s+)?)?([a-z][a-z' -]{1,120}?)(?=\s+(?:app|tracker|log|inventory|stock|collection|list|planner|game)\b|\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(_ordSubj); if (_bf) _subjNp = _bf[1]; }
      if (!_subjNp) { var _tr = /\b(?:track|log|record|keep track of)\s+(?:my\s+|the\s+|our\s+)?([a-z][a-z' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:with|keep|fields?)\b)/i.exec(_ordSubj); if (_tr) _subjNp = _tr[1]; }
      if (!_subjNp) _subjNp = _ordSubj.split(/[,;.:]/)[0];
      var _preStripNp = String(_subjNp).replace(/^(?:build|create|make)\s+(?:me\s+)?(?:an?\s+|the\s+)?(?:app\s+)?(?:for\s+)?/i, '')
        .replace(/\s+(?:inventory|stock|collection|log|tracker|list|ledger|planner|journal|register|catalogue|catalog|box|app|records?|game|desk|inspections|tests|rota|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)$/i, '').trim().replace(/\s+/g, ' ');
      _subjNp = _stripTail(_preStripNp);
      var _tailToks = [];
      if (_subjNp && _preStripNp.toLowerCase().indexOf(_subjNp.toLowerCase() + ' ') === 0) {
        var _tailPhrase = _preStripNp.slice(_subjNp.length).trim();
        if (_stripTail(_preStripNp) === _subjNp || /^(?:on hand|in stock|at hand|in storage)\b/i.test(_tailPhrase))
          _tailToks = _toks(_tailPhrase).map(function (w) { return _stem(w); });
      }
      var _subjWords = _toks(_subjNp).filter(function (w) { return !_scaffold[w]; });
      var _headWords = [];
      if (_subjWords.length) { _headWords.push(_subjWords[_subjWords.length - 1]);
        if (/\bof\b/i.test(_subjNp) && _subjWords[0] !== _headWords[0]) _headWords.push(_subjWords[0]); }
      var _excluded = {}; var _fieldExcluded = {};
      function _exclude(toks) { toks.forEach(function (w) { _excluded[_stem(w)] = 1; }); }
      function _excludeField(toks) { toks.forEach(function (w) { _excluded[_stem(w)] = 1; _fieldExcluded[_stem(w)] = 1; }); }
      (fields || []).concat(entityFields || []).forEach(function (f) { _excludeField(_camelToks(f.name)); if (f.unit) _excludeField(_toks(f.unit)); if (f.choices) f.choices.forEach(function (c) { _excludeField(_toks(c)); }); });
      namedControls.forEach(function (c) { _excludeField(_camelToks(c.name)); });
      var _unitM; var _unitRe = /\bquantity\s+([a-z]+)/gi;
      while ((_unitM = _unitRe.exec(ord))) _excludeField([_unitM[1]]);
      var _capToks = [];
      (ord.match(/\b(?:warning|warn|alert|flag)\b[^,;.]*|\bfilter by\s+[a-z][a-z ]*|\bsearch by\s+[a-z][a-z ]*|\bwith\s+(?:total\s+)?(?:cost|price)\b|\btotal cost\b/gi) || [])
        .forEach(function (cl) { _capToks = _capToks.concat(_toks(cl)); });
      _exclude(_capToks);
      var _keepAt = ord.search(/\b(?:keep|fields?)\b/i);
      if (_keepAt >= 0) _toks(ord.slice(_keepAt)).forEach(function (w) {
        if (_subjWords.indexOf(w) < 0) _excluded[_stem(w)] = 1; });
      var _tw = _toks(_gt);
      var _titleStems = {}; _tw.forEach(function (w) { _titleStems[_stem(w)] = 1; });
      var _titleVerdict;
      if (!_gt) _titleVerdict = 'MISSING';
      else if (_callTitle) _titleVerdict = (_gt === _callTitle) ? 'present' : 'MISMATCH';
      else {
        var _present = _headWords.some(function (h) {
          if (!_titleStems[_stem(h)]) return false;
          if (!_excluded[_stem(h)]) return true;
          return _subjWords.some(function (w) { return w !== h && _titleStems[_stem(w)] && !_excluded[_stem(w)]; }); });
        var _titleStemSeq = _tw.map(function (w) { return _stem(w); });
        var _tailLeak = _tailToks.length > 0 && _titleStemSeq.some(function (w, i) {
          return _tailToks.every(function (tw, j) { return _titleStemSeq[i + j] === tw; }); });
        if (_present && (/^(?:for|each)\s+/i.test(_gt) || /\b(?:on\s+hand|in\s+stock|at\s+hand|in\s+storage)\b/i.test(_gt) || _tailLeak)) _titleVerdict = 'MISMATCH';
        else if (_present) _titleVerdict = 'present';
        else {
          var _generic = { total:1, totals:1, alert:1, alerts:1, warning:1, warnings:1, summary:1, dashboard:1, notice:1, notices:1, pricing:1, price:1, cost:1, search:1, searchable:1, filter:1, per:1, by:1, above:1, below:1, average:1, count:1, counts:1, untitled:1 };
          var _capStem = {}; _capToks.forEach(function (w) { _capStem[_stem(w)] = 1; });
          var _fieldWord = _tw.some(function (w) { return _fieldExcluded[_stem(w)] && !_generic[w]; });
          _titleVerdict = (!_fieldWord && _tw.length && _tw.every(function (w) { return _scaffold[w] || _generic[w] || _capStem[_stem(w)]; })) ? 'GENERIC' : 'MISMATCH';
        } }
      capLines.push('generated title ' + (_gt ? '"' + _gt + '" ' + _titleVerdict : 'MISSING'));
      /* 122 quince scope gate: order naming 2+ record groups requires
         2+ entities in bundle; bot-only/single substitute = MISSING. */
      {var _groups=(ord.match(/\b[a-z]+(?: [a-z]+){0,2} with\s+[a-z]/gi)||[]).length;
       if(_groups>=2)capLines.push('ordered record groups '+_groups+' entities '+(Array.isArray(entities)&&entities.length>=2?'present '+entities.map(function(e){return e.name;}).join('+'):'MISSING (bundle has '+(Array.isArray(entities)?entities.length:0)+' entities; scope collapse, FAIL)')); }
      if (/\b(cost|price)\b/i.test(ord)) { var _calcs=jsonAfter(appJs,'const CALCS='); var _fn=(fields||[]).map(function(f){return f.name;}); var _valid=Array.isArray(_calcs)&&_calcs.length&&_calcs.every(function(c){return _fn.includes(c.a)&&_fn.includes(c.b);})&&/calcVal/.test(appJs||''); capLines.push('ordered cost calculation ' + (_valid ? 'present CALCS '+JSON.stringify(_calcs) : 'MISSING')); }
      if (/\b(warn|warning|alert|flag)\b/i.test(ord)) capLines.push('ordered warning rule ' + ((Array.isArray(rules) && rules.length) ? 'present RULES ' + JSON.stringify(rules) : 'MISSING (RULES empty)'));
      if (/\bfilter\b/i.test(ord)) { var _fb=/filter by\s+([a-z][a-z ]{0,20})/i.exec(ord); var _ff=_fb?_fb[1].trim().split(/\s+/)[0].toLowerCase():null; var _ok=_ff?new RegExp('id="statusfilter"[^>]*data-field="'+_ff+'"').test(idx||''): /id="(warnfilter|statusfilter)"/.test(idx||''); capLines.push('ordered filter control'+(_ff?' for '+_ff:'')+' ' + (_ok ? 'present' : 'MISSING (search alone does not satisfy filter)')); }
      /* 108n ordered selection (menu/cart/total) by role, mirror of worker
         selectionOrdered: negated selection clauses stripped segment by
         segment, so no-cart/no-checkout never triggers it; present only
         from stored bytes -- SEL config with price/qty fields in FIELDS,
         selection-total element, stepper controls, selection writer. A
         planted generic tracker yields MISSING, never present. */
      var _selSegNeg=/\b(no|not|never|without|don't|do not|doesn't|does not|exclude|excluding|skip|omit|avoid|remove|drop)\b[^,;.]{0,40}\b(cart|basket|trolley|checkout|menu|order|total|quantit\w*|add|choose|select|pick|browse|prices?|cost)\b|\b(cart|basket|trolley|checkout|menu)\b[^,;.]{0,20}\b(is|are)\s+(not|never|unwanted|excluded|forbidden)\b|\b(cart|basket|trolley|checkout|menu)[- ]?(free|less)\b/i;
      var _selSrc=ord.split(/[,;.]|\s+and\s+|\s+but\s+/i).filter(function(seg){return !_selSegNeg.test(seg);}).join(', ').toLowerCase();
      var _selAcc=/\b(add|put|place|choose|select|pick|collect)\b[^.;]{0,50}\b(to|into|in)\s+(a\s+|an\s+|the\s+|my\s+|your\s+)?(cart|basket|trolley|order|checkout|list)\b/.test(_selSrc);
      var _selStrong=/\b(cart|checkout|trolley)\b/.test(_selSrc), _selWeak=/\b(menu|basket|shopping list|order form|pick list)\b/.test(_selSrc);
      var _selBrowse=/\b(browse|view|see|show|look through|scroll through)\b[^.;]{0,50}\b(menu|list|catalogue|catalog|prices?|items?)\b/.test(_selSrc)||/\bbrowse\b/.test(_selSrc);
      var _selChoose=/\b(choose|select|pick)\b/.test(_selSrc);
      var _selQty=/\b(change|adjust|set|increase|decrease|edit)\s+(the\s+)?quantit\w*\b|\bquantity stepper\b|\bstepper\b|\bhow many of each\b/.test(_selSrc);
      var _selTotal=/\brunning total\b|\border total\b|\bgrand total\b|\b(selected|chosen|picked) total\b|\btotal of\s+(the\s+)?(chosen|selected|picked|cart|basket|order)\b|\btotal\s+(updates?|changes?)\b|\b(show|see|display)\s+(the\s+|a\s+)?(running\s+)?total\b/.test(_selSrc);
      var _selGame=/\b(game|playable|score|lives|canvas|catch\w*|falling)\b/.test(_selSrc)&&!/\b(cart|checkout)\b/.test(_selSrc);
      var _selOrdered=!_selGame&&(_selAcc||(_selStrong&&(_selTotal||_selQty||_selBrowse||_selChoose))||(_selWeak&&((_selTotal&&(_selQty||_selChoose||_selBrowse))||(_selQty&&_selChoose)))||(_selBrowse&&_selTotal&&(_selQty||_selChoose))||(_selQty&&_selTotal&&/\b(chosen|selected|picked|order|cart|basket|menu)\b/.test(_selSrc)));
      if (_selOrdered) {
        var _selCfg=null; try{var _selM=/const SEL=(\{[^}]*\})/.exec(appJs||''); if(_selM)_selCfg=JSON.parse(_selM[1]);}catch(e){_selCfg=null;}
        var _selFn=(fields||[]).map(function(f){return f.name;});
        var _selCfgOk=!!(_selCfg&&typeof _selCfg==='object'&&!Array.isArray(_selCfg)&&_selCfg.priceField&&_selCfg.qty&&_selFn.includes(_selCfg.priceField)&&_selFn.includes(_selCfg.qty));
        var _selTotalEl=/id="selection-total"/.test(idx||'');
        var _selStepper=_selCfgOk&&/data-sel="(add|inc|dec|remove)"/.test(appJs||'')&&/fx-stepper/.test(appJs||'');
        var _selWriter=_selCfgOk&&/__selSet/.test(appJs||'')&&/updateRecord\(/.test(appJs||'')&&/\[SEL\.qty\]/.test(appJs||'');
        var _selOk=_selCfgOk&&_selTotalEl&&_selStepper&&_selWriter;
        capLines.push('ordered selection (menu/cart/total) ' + (_selOk ? 'present SEL '+JSON.stringify(_selCfg)+' stepper controls present, selection-total present, selection writer present' : 'MISSING ('+[!_selCfgOk?'SEL config/price/qty fields':null,!_selTotalEl?'selection-total element':null,!_selStepper?'stepper controls':null,!_selWriter?'selection writer':null].filter(Boolean).join(', ')+' absent from stored bytes)'));
      }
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
  var state = { workspace: null, manifestDigest: null, zipSha256: null, sealed: false, approved: false, title: null, kind: null, manifest: null, approvedRelease: null, apkBuilding: false, apkSha256: null };
  var apkBusy = false;
  function apkHuman(code, detail) {
    if (window.DirectorLoop && DirectorLoop.apkHumanError) return DirectorLoop.apkHumanError(code, detail);
    return detail || code || 'APK could not be downloaded. ZIP download still works.';
  }
  function setWsStatus(msg, ok) {
    var el = document.querySelector('#ws-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'text-[11px] mt-2 ' + (ok ? 'text-emerald-300' : 'text-amber-300');
  }
  function devonPassNow() {
    return !!(serverDevon && serverDevon.workspace === state.workspace && serverDevon.manifestDigest === state.manifestDigest && serverDevon.verdict === 'PASS');
  }
  function apkRequest(path, opts) {
    opts = opts || {};
    var c = cfg();
    if (!endpointOk(c.endpoint)) return Promise.reject(new Error('Endpoint host is not allowlisted; token not sent.'));
    return fetch(c.endpoint.replace(/\/$/, '') + path, {
      method: opts.method || 'GET',
      headers: authHeaders(),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (opts.blob) {
        if (!r.ok) return r.json().catch(function () { return {}; }).then(function (d) {
          var e = new Error(apkHuman(d.error, d.detail));
          e.code = d.error || null;
          throw e;
        });
        return r.arrayBuffer().then(function (buf) {
          var name = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/);
          return { buf: buf, name: name ? name[1] : 'app.apk', sha: r.headers.get('x-apk-sha256') };
        });
      }
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok && r.status !== 202) {
          var e = new Error(apkHuman(d.error, d.detail));
          e.code = d.error || null;
          e.status = r.status;
          throw e;
        }
        return d;
      });
    });
  }
  function downloadApk() {
    if (apkBusy) return Promise.resolve();
    var ui = (window.DirectorLoop && DirectorLoop.apkButtonState)
      ? DirectorLoop.apkButtonState({ approved: !!state.approved, devonPass: devonPassNow(), zipSha256: state.zipSha256, building: false })
      : { disabled: !(state.approved && devonPassNow()), reason: 'Approve this exact version and wait for Devon PASS first.' };
    if (ui.disabled) { setWsStatus(ui.reason, false); return Promise.resolve(); }
    apkBusy = true;
    state.apkBuilding = true;
    setWsStatus((window.DirectorLoop && DirectorLoop.apkProgressCopy) ? DirectorLoop.apkProgressCopy('building') : 'Building signed Android APK…', true);
    var digest = state.manifestDigest;
    var ws = state.workspace;
    function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
    var pollStarted = Date.now();
    function poll(started) {
      if (started && started.status === 'ready') return started;
      if (Date.now() - pollStarted > 30 * 60 * 1000) throw new Error('The signed Android build is taking longer than 30 minutes. Try Download APK again.');
      return apkRequest('/api/workspaces/' + ws + '/apk/status?buildId=' + encodeURIComponent(started.buildId) + '&manifestDigest=' + encodeURIComponent(digest)).then(function (st) {
        if (st.status === 'ready') return st;
        if (st.status === 'failed' || st.ok === false) {
          var e = new Error(apkHuman(st.error, st.detail));
          e.code = st.error || null;
          throw e;
        }
        setWsStatus('Building signed Android APK…', true);
        return wait(5000).then(function () { return poll(started); });
      });
    }
    return apkRequest('/api/workspaces/' + ws + '/apk?manifestDigest=' + encodeURIComponent(digest), { method: 'POST', body: { manifestDigest: digest } })
      .then(poll)
      .then(function (ready) {
        return apkRequest('/api/workspaces/' + ws + '/apk/download?buildId=' + encodeURIComponent(ready.buildId) + '&manifestDigest=' + encodeURIComponent(digest), { blob: true }).then(function (file) {
          return sha256Hex(file.buf).then(function (h) {
            if (file.sha && h !== file.sha) throw new Error(apkHuman('APK_HASH_MISMATCH'));
            var a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([file.buf], { type: 'application/vnd.android.package-archive' }));
            a.download = file.name || ((state.title || 'app') + '.apk');
            a.click();
            state.apkSha256 = h;
            setWsStatus('Signed Android APK downloaded.', true);
          });
        });
      })
      .catch(function (e) { setWsStatus((e && e.message) || apkHuman(e && e.code), false); })
      .then(function () { apkBusy = false; state.apkBuilding = false; });
  }
  /*108n seal shown-state: serverDevon is the ONLY enabling verdict source
    (GET/POST devon-verdict responses). localStorage copy is display-only;
    a planted local PASS with server none must never enable Seal;
    keep local PASS display-only and clear it when the server verdict differs.*/
  var serverDevon = null; /* {workspace, checkedDigest, verdict, manifestDigest, at, reasons} */
  /*108n-devon-gate-start*/
  function devonBasisText(sd, ws, digest) {
      if (!ws || !digest) return 'Devon: no build yet — seal locked';
      if (!sd || sd.workspace !== ws || sd.checkedDigest !== digest) return 'Devon: checking server verdict for this digest — seal locked';
      if (sd.manifestDigest === digest && sd.verdict === 'PASS') return 'Devon PASS on digest ' + String(digest) + ' recorded ' /*108o full digest shown, never truncated*/ + (sd.at ? new Date(sd.at).toLocaleString() : 'time not recorded');
      if (sd.manifestDigest === digest && sd.verdict) return 'Devon ' + sd.verdict + ' on this digest — seal locked';
      return 'Devon: none for this digest — seal locked';
    }
  function devonGateReason(sd, ws, digest) {
      if (sd && sd.workspace === ws && sd.checkedDigest === digest && sd.manifestDigest === digest && sd.verdict === 'PASS') return null;
      var basis = devonBasisText(sd, ws, digest);
      var reasons = (sd && sd.manifestDigest === digest && sd.reasons) ? '. Devon reasons: ' + String(sd.reasons).slice(0, 600) : '';
      return basis + '. Devon QA PASS required on this exact digest — seal/approve blocked' + reasons + '. Use Ask Devon to judge this exact digest — rebuilding creates a new digest and loses this preview. Devon PASS on this digest unlocks seal, then approve.';
    }
  /*108n-devon-gate-end*/
  function identity() {
    try { var sess = JSON.parse(localStorage.getItem('idirector-auth-session-v1') || 'null');
      if(sess&&sess.sub&&sess.access_token){var exp=sess.expires_at;if(!exp){try{exp=JSON.parse(atob(sess.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).exp;}catch(e){}}if(exp&&exp*1000>Date.now())return sess;if(window.IDirectorAuth&&window.IDirectorAuth.session)window.IDirectorAuth.session();} } catch (e) {}
    // Open access (test-mode-70): signed-out is a full anonymous test
    // workspace scoped to this browser's anon id. Sign-in is optional.
    try {
      var anonId = (window.IDirectorAuth && window.IDirectorAuth.anonId) ? window.IDirectorAuth.anonId()
        : localStorage.getItem('idirector-anon-id-v1');
      if (!anonId || !/^[A-Za-z0-9][A-Za-z0-9-]{15,63}$/.test(anonId)) {
        anonId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
          : 'anon-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 10);
        localStorage.setItem('idirector-anon-id-v1', anonId);
      }
      return { sub: 'anon:' + anonId, anon: true, anonId: anonId, access_token: null, email: null, name: null };
    } catch (e) { if (!window.__idirectorEphemeralAnonId) window.__idirectorEphemeralAnonId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'anon-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 10); var __eid = window.__idirectorEphemeralAnonId; return { sub: 'anon:' + __eid, anon: true, anonId: __eid, access_token: null, email: null, name: null }; }
  }
  function authHeaders(extra) {
    var id = identity();
    var h = { 'content-type': 'application/json' };
    if (id && id.access_token) h.authorization = 'Bearer ' + id.access_token;
    else if (id && id.anonId) h['x-idirector-anon-id'] = id.anonId;
    try {
      var lic = (typeof window.iDirectorLicenseKey === 'function') ? window.iDirectorLicenseKey() : '';
      if (lic) h['x-license-key'] = lic;
      var byok = JSON.parse(localStorage.getItem('idirector-byok-v1') || 'null');
      if (byok && byok.key && byok.provider) {
        h['x-user-ai-provider'] = byok.provider;
        h['x-user-ai-key'] = byok.key;
        h['x-user-ai-tier'] = byok.tier || 'better';
      }
    } catch (e) {}
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  function maskKey(key) {
    var s = String(key || '');
    if (s.length < 8) return 'saved';
    return s.slice(0, 3) + '…' + s.slice(-2);
  }
  function byokState() {
    try { return JSON.parse(localStorage.getItem('idirector-byok-v1') || 'null'); } catch (e) { return null; }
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
      var __dvSync=(serverDevon&&serverDevon.workspace===state.workspace&&serverDevon.manifestDigest===state.manifestDigest)?serverDevon:null; var detailObj={devonVerdict:__dvSync?__dvSync.verdict:null,devonAt:__dvSync?(__dvSync.at||null):null,devonBasis:devonBasisText(serverDevon,state.workspace,state.manifestDigest),workspace:state.workspace,title:state.title,kind:state.kind,manifestDigest:state.manifestDigest,zipSha256:state.zipSha256,sealed:state.sealed,approved:state.approved,approvedRelease:state.approvedRelease||null,cleared:false,bridge:window.__wsBridge||null,manifest:state.manifest||null};
      var syncKey=JSON.stringify(detailObj)+'|'+!!document.getElementById('tr-host');
      if(window.__wsSyncKey!==syncKey){ window.__wsSyncKey=syncKey; window.dispatchEvent(new CustomEvent('idirector-workspace-release',{detail:detailObj})); }
    } catch(e) {}
  }
  function persist() { syncSurfaces(); var k = stateKey(); if (!k) return;
    try { var out = {}; for (var f in state) out[f] = state[f]; out.owner = identity().sub;
      localStorage.setItem(k, JSON.stringify(out)); } catch (e) {} }
  /* One demo counter: the workspace server's count (per browser + IP) is the
     source of truth for both this meter and licenseCanDispatch() on Home. */
  function publishDemoState(d) {
    if (!d) return;
    if (typeof d.demoRemaining === 'number') {
      window.__IDIRECTOR_DEMO_STATE__ = { remaining: d.demoRemaining, total: d.demoTotal || 2, used: typeof d.demoUsed === 'number' ? d.demoUsed : Math.max(0, (d.demoTotal || 2) - d.demoRemaining), at: Date.now() };
      try { window.dispatchEvent(new CustomEvent('idirector-demo-state', { detail: window.__IDIRECTOR_DEMO_STATE__ })); } catch (e) {}
    } else if (d.licensed) {
      window.__IDIRECTOR_DEMO_STATE__ = { licensed: true, at: Date.now() };
    }
  }
  window.__wsRefreshDemoState = function () { return api('/api/entitlement').then(function (d) { publishDemoState(d); return window.__IDIRECTOR_DEMO_STATE__; }).catch(function () { return null; }); };
  function api(path, opts) {
    opts = opts || {};
    var c = cfg();
    if (!endpointOk(c.endpoint)) return Promise.reject(new Error('endpoint host is not allowlisted; token not sent. Use the free workspace endpoint.'));
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    try { if (ctl && window.OrderControl && OrderControl.currentOrder()) OrderControl.registerAbort(null, OrderControl.currentOrder().orderId, ctl); } catch (eAb) {}
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, opts.timeoutMs || 15000) : null;
    return fetch(c.endpoint.replace(/\/$/, '') + path, {
      method: opts.method || 'GET',
      headers: opts.noAuth ? { 'content-type': 'application/json' } : authHeaders(),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var human = d.detail || (d.repair && d.repair.plain) || d.error || ('HTTP ' + r.status); var e = new Error(String(human).replace(/CAPABILITY_FAIL(?::[A-Za-z0-9_-]+)?/g, '').replace(/ORDER_REFUSED:?\s*/g, '').trim() || 'Build refused'); e.status = r.status; e.code = d.error || null; e.repair = d.repair || null; throw e; }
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
       '<h3 class="text-sm font-semibold text-white">Execution Workspace </h3>' +
      '<p class="text-[11px] text-slate-400 mb-2">Your order becomes real files in a free workspace (Cloudflare Workers + D1). <span id="ws-supabase-note">App data/auth backend state is shown after Check.</span> Preview runs the hash-verified stored files. Seal it, approve the exact digest here, and the ZIP delivered is those exact bytes — never a rebuild.</p>' +
      '<div id="ws-build-meter" class="text-[11px] text-amber-200 mb-2">Free demo: 2 real builds per browser/IP. Licensed Studio &amp; Command: 20 included builds on the house AI crew, then your own Gemini, Grok, or NVIDIA key for unlimited builds (subject to your AI provider\'s own usage limits and charges).</div>' +
      '<div id="ws-byok" class="mb-2 p-2 border border-slate-700 rounded-lg">' +
      '<div class="text-[11px] text-slate-300 mb-1">Bring your own key — Gemini, Grok, or NVIDIA. Unlimited builds on your key, subject to that provider\'s own usage limits and charges. The key stays in this browser, is masked after save, and is never written into generated apps.</div>' +
      '<div class="flex flex-wrap gap-2">' +
      '<select id="ws-byok-provider" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200"><option value="gemini">Gemini</option><option value="grok">Grok / xAI</option><option value="nvidia">NVIDIA</option></select>' +
      '<select id="ws-byok-tier" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200"><option value="fast">Fast</option><option value="better" selected>Better</option><option value="best">Best</option></select>' +
      '<input id="ws-byok-key" type="password" autocomplete="off" placeholder="Paste Gemini, Grok, or NVIDIA key" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 flex-1 min-w-[160px]">' +
      '<button id="ws-byok-save" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Save key</button>' +
      '<button id="ws-byok-test" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Test Key</button>' +
      '<button id="ws-byok-delete" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Delete key</button></div>' +
      '<div id="ws-byok-status" class="text-[11px] text-slate-400 mt-1"></div>' +
      '<div id="ws-pipeline" class="text-[11px] text-slate-300 mt-1"></div></div>' +
      '<div class="flex flex-wrap gap-2 mb-2">' +
      '<input id="ws-endpoint" type="hidden" placeholder="Workspace service URL" value="' + esc(c.endpoint || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 flex-1 min-w-[180px]">' +
      '<input id="ws-token" type="hidden" placeholder="Workspace token or Supabase sign-in token" value="' + esc(c.token || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 w-44">' +
      '<button id="ws-save" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Save</button>' +
      '<button id="ws-health" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Check</button></div>' +
      '<div id="ws-identity" class="text-[11px] text-slate-300 mb-2">' +
      (identity() && !identity().anon ? esc('Signed in as ' + (identity().name ? identity().name + ' (' + (identity().email || '') + ')' : (identity().email || 'your account')) + ' — only your workspaces, records and ZIPs are shown.') : 'No sign-in needed. This browser has its own workspace; only its workspaces, records and ZIPs are shown. Sign in at the top only if you want your account workspace instead.') + '</div>' +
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
      var groups=(d.workspace.entities||[]).map(function(e){
        return humanField(e.name)+': '+(e.fields||[]).map(function(f){
          return humanField(f.name)+' ('+(f.type==='boolean'?'yes/no':f.type)+(f.choices?': '+f.choices.join('/'):'')+(f.optional?', optional':'')+')';}).join(', ');}).join(' · ');
      var named=d.workspace.derived==='plain-words-fields'||d.workspace.derived==='multi-entity-words';
      var html='<strong>'+esc(d.workspace.title)+'</strong><br>'+(named?'Fields you named: ':'Fields chosen for you: ')+esc(groups)+'.';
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
    (function wireByok() {
      var saved = byokState();
      var st = host.querySelector('#ws-byok-status');
      var keyBox = host.querySelector('#ws-byok-key');
      if (saved && saved.masked && st) st.textContent = 'Saved ' + saved.provider + ' key ' + saved.masked + ' · ' + (saved.tier || 'better');
      if (saved && host.querySelector('#ws-byok-provider')) host.querySelector('#ws-byok-provider').value = saved.provider || 'gemini';
      if (saved && host.querySelector('#ws-byok-tier')) host.querySelector('#ws-byok-tier').value = saved.tier || 'better';
      if (keyBox && saved) keyBox.placeholder = 'Key saved and masked';
      var saveBtn = host.querySelector('#ws-byok-save');
      if (saveBtn) saveBtn.onclick = function () {
        var key = (keyBox && keyBox.value || '').trim();
        if (!key) { if (st) st.textContent = 'Paste a key first.'; return; }
        var rec = { provider: host.querySelector('#ws-byok-provider').value, tier: host.querySelector('#ws-byok-tier').value, key: key, masked: maskKey(key) };
        localStorage.setItem('idirector-byok-v1', JSON.stringify(rec));
        if (keyBox) keyBox.value = '';
        if (st) st.textContent = 'Saved ' + rec.provider + ' key ' + rec.masked + '. The full key will not be shown again.';
      };
      var delBtn = host.querySelector('#ws-byok-delete');
      if (delBtn) delBtn.onclick = function () {
        localStorage.removeItem('idirector-byok-v1');
        if (keyBox) keyBox.value = '';
        if (st) st.textContent = 'Key deleted from this browser.';
      };
      var testBtn = host.querySelector('#ws-byok-test');
      if (testBtn) testBtn.onclick = function () {
        if (st) st.textContent = 'Testing key…';
        api('/api/ai/test-key', { method: 'POST', body: {}, timeoutMs: 30000 }).then(function (d) {
          if (st) st.textContent = d.ok ? 'This key works.' : (d.detail || 'This key did not work.');
        }).catch(function (e) { if (st) st.textContent = e.message || 'This key did not work.'; });
      };
      api('/api/entitlement').then(function (d) {
        var meter = host.querySelector('#ws-build-meter');
        if (!meter || !d) return;
        publishDemoState(d);
        if (d.licensed) meter.textContent = 'Included builds remaining: ' + d.includedRemaining + ' of ' + d.includedTotal + '. BYOK builds do not use this balance.';
        else meter.textContent = 'Free demo builds remaining: ' + d.demoRemaining + ' of ' + d.demoTotal + '. Studio & Command includes 20 builds.';
      }).catch(function () {});
    })();
    host.querySelector('#ws-health').onclick = function () {
      saveCfg({ endpoint: host.querySelector('#ws-endpoint').value.trim(), token: host.querySelector('#ws-token').value });
      api('/health', { noAuth: true }).then(function (d) { if (!d.ok) return status('Workspace service answered but is not ok.', false); if(identity()){api('/api/entitlement').then(function(){status('Workspace service answering and your workspace identity is accepted (probe OK).',true);}).catch(function(e){status('Workspace answering but identity NOT accepted: '+e.message+' — reload, or sign in again in the account bar.',false);});}
        var note = host.querySelector('#ws-supabase-note');
        if (note) note.textContent = d.supabaseConfigured ? 'Supabase sign-in is configured; app records run on the workspace service.' : 'Supabase sign-in is not configured yet — records run on the workspace service.';
        status('Workspace ready. ' + (identity() && !identity().anon ? 'Signed in.' : 'Your workspace is ready, no sign-in needed.'), true); })
        .catch(function (e) { status('Workspace service not reachable: ' + e.message, false); });
    };
    var buildInFlight = false;
    function approvedSnapshot() {
      if (state.approved && state.workspace && state.manifestDigest)
        return { workspace: state.workspace, manifestDigest: state.manifestDigest, zipSha256: state.zipSha256, sealed: true, approved: true, title: state.title, kind: state.kind, manifest: state.manifest };
      return state.approvedRelease || null;
    }
    function refuseBuild(reason, statusCode, repair) { if(repair){ var rh='<strong>Build stopped.</strong><br>'+esc(repair.plain||'I could not repair that build automatically; nothing was replaced.')+(repair.learned?' I recorded why, so a similar order can benefit.':'')+'<br>Change: name the subject and the fields it should keep, then build again.'; state.repairCard=rh; repairCard(rh); persist(); }
      var prefix = statusCode===401 ? (/AUTH_EXPIRED/.test(reason)?'Identity expired — reload or sign in again, then rebuild. ':'Identity not accepted by workspace ('+String(reason).slice(0,80)+') — reload, or sign in in the account bar, then rebuild. ') : (statusCode===429 ? 'Workspace service is rate-limited — wait a minute, then rebuild. ' : (!statusCode || statusCode>=500 ? 'Workspace service unreachable — nothing was replaced; try again when it answers. ' : ''));
      reason = prefix + reason;
      try { var id1 = identity(); if (id1) localStorage.removeItem('idirector-workspace-cleared:' + id1.sub); } catch (e) {}
      var prev = approvedSnapshot();
      if (prev) state.approvedRelease = prev;
      persist(); bridgeButtons();
      status('Build refused — nothing was replaced. ' + reason + (prev ? ' Your previous approved release is preserved unchanged: ' + (prev.title || prev.kind || 'Workspace app') + ' · manifest SHA-256 ' + prev.manifestDigest + ' · ZIP SHA-256 ' + (prev.zipSha256 || '') + '. “Download previous approved ZIP” still returns those exact approved bytes, not a new build.' : ' No approved release existed to preserve.'), false);
      return { ok: false, error: String(reason || 'Build refused'), approvedRelease: prev };
    }
    function buildWorkspace(orderInput) {
      if (window.OrderControl && OrderControl.currentOrder() && OrderControl.currentOrder().cancelled) { status('Stopped. Nothing new was started.', false); return Promise.resolve({ ok: false, error: 'Stopped' }); }
      if (buildInFlight) { status('Build already running — wait for it to finish.', false); return Promise.resolve({ ok: false, error: 'Build already running' }); }
      if (typeof licenseCanDispatch === 'function' && !licenseCanDispatch()) { status('Build limit reached. No remaining demo or included builds.', false); return Promise.resolve({ ok: false, error: 'Build limit reached' }); }
      if (bridgeDirty()) { var msg='Build paused: preview has unsaved/Error saves, so your previous release is preserved unchanged. Wait for Saved or restart preview to discard to the last saved snapshot.'; status(msg,false); return Promise.resolve({ ok:false, error:msg, approvedRelease: approvedSnapshot() }); }
      var order = (typeof orderInput === 'string') ? orderInput.trim() : orderInput;
      if (!order || (typeof order === 'string' && !order.trim())) { status('Describe the app first.', false); return Promise.resolve({ ok:false, error:'Describe the app first.' }); }
      if (!identity()) { var sm='Workspace identity unavailable in this browser. Your order is preserved.'; status(sm,false); return Promise.resolve({ ok:false, error:sm }); }
      if (typeof order === 'string' && order.charAt(0) === '{') { try { order = JSON.parse(order); }
        catch (e) { return Promise.resolve(refuseBuild('Structured spec is not valid JSON: ' + e.message)); } }
      state.order = typeof order === 'string' ? order : (order && order.orderText) || state.order || '';
      state.pendingOrder = state.order;
      try { localStorage.setItem('idirector-ws-order-draft:' + ((identity() && identity().sub) || 'anon'), state.order); var __wo2 = host.querySelector('#ws-order'); if (__wo2 && __wo2.value !== state.order) __wo2.value = state.order; } catch (e) {}
      persist(); syncSurfaces();
      buildInFlight = true; var btn=host.querySelector('#ws-create'); if(btn) btn.disabled = true;
      var byok = byokState();
      if (byok && byok.key) status('BYOK build — estimated a few cents on your ' + byok.provider + ' key. Set a monthly spending limit with Google or xAI. Maya → Aria → Leo → Finn → Devon…', true);
      else status('Building — Maya → Aria → Leo → Finn → Devon…', true);
      var buildOwner = identity() && identity().sub;
      return api('/api/workspaces', { method: 'POST', body: { order: order }, timeoutMs: 480000 /* five-seat AI build incl. repairs */ }).then(function (d) {
        if (!identity() || identity().sub !== buildOwner) return refuseBuild('Account changed during build; the new workspace was not adopted into this account.');
        var prev = approvedSnapshot(); if (prev) state.approvedRelease = prev;
        state.workspace = d.workspace.id; state.manifestDigest = d.manifestDigest; state.order = typeof order === 'string' ? order : (order && order.orderText) || '';
        state.zipSha256 = null; state.sealed = false; state.approved = false; state.rejected = false;
        state.title = d.workspace.title; state.kind = d.workspace.kind; state.manifest = d.manifest;
        try { var id2 = identity(); if (id2) localStorage.removeItem('idirector-workspace-cleared:' + id2.sub); } catch (e) {}
        showBuildCard(d); persist(); bridgeButtons();
        var pipe = host.querySelector('#ws-pipeline');
        if (pipe && d.pipeline) pipe.textContent = d.pipeline.map(function (p) { return p.seat + ' ' + p.status; }).join(' → ');
        var meter = host.querySelector('#ws-build-meter');
        if (meter) {
          if (typeof d.includedRemaining === 'number') meter.textContent = 'Included builds remaining: ' + d.includedRemaining + ' of ' + (d.includedTotal || 20) + '.';
          else if (typeof d.demoRemaining === 'number') meter.textContent = 'Free demo builds remaining: ' + d.demoRemaining + ' of ' + (d.demoTotal || 2) + '.';
        }
        publishDemoState(d);
        try { if (window.__orderControlRefresh) window.__orderControlRefresh(); } catch (ePrev) {}
        var readyBtn = document.getElementById('home-preview-ready');
        if (readyBtn) { readyBtn.style.display = 'inline-flex'; readyBtn.textContent = 'Preview ready'; }
        var pv=host.querySelector('#ws-preview'); if(pv) setTimeout(function(){pv.click();},50);
        status((prev&&prev.manifestDigest===d.manifestDigest?'Rebuilt identical bytes — manifest unchanged (same digest, not a new version). ':'')+'Built ' + d.workspace.title + ' as stored files. ' + (d.workspace.derived==='plain-words-fields'?'Fields you named: ':'Fields chosen for you: ') + ((d.workspace.entities&&d.workspace.entities[0]&&d.workspace.entities[0].fields||[]).map(function(f){return humanField(f.name);}).join(', ')) + '. Manifest SHA-256 ' + d.manifestDigest + '. Start the preview to test the hash-verified files.' + (d.repair ? ' ' + (d.repair.plain || 'I fixed a build snag automatically and continued.') + (d.repair.appliedMemory ? ' A previous repair helped this build.' : '') : '') + (prev && prev.manifestDigest !== d.manifestDigest ? ' Previous approved release remains preserved and downloadable until you approve this exact new digest.' : ''), true);
        host.querySelector('#ws-files').innerHTML = '<strong class="text-slate-200">Files</strong><br>' +
          d.manifest.map(function (f) { return esc(f.path) + ' · ' + f.bytes + ' B · sha256 ' + esc(f.sha256); }).join('<br>');
        return { ok:true, workspaceId:d.workspace.id, kind:d.workspace.kind, title:d.workspace.title, manifestDigest:d.manifestDigest, manifest:d.manifest, entities:d.workspace.entities||null, derived:d.workspace.derived||null, operatorSpec:d.operatorSpec||null, approvedRelease:state.approvedRelease||null };
      }).catch(function (e) {
        if (e && (e.code === 'BYOK_KEY_FAILED' || /BYOK_KEY_FAILED/.test(e.message || ''))) {
          var ask = 'Your own AI key failed. Fix the key, or switch to one of your included builds. No included build was spent.';
          if (window.confirm(ask + ' Press OK to keep using BYOK after you fix the key, or Cancel to clear the key and use an included/demo build next time.')) return refuseBuild(e.message, e.status, e.repair);
          try { localStorage.removeItem('idirector-byok-v1'); } catch (e2) {}
        }
        return refuseBuild(e.message, e.status, e.repair);
      })
        .then(function (r) { buildInFlight = false; var b2=host.querySelector('#ws-create'); if(b2) b2.disabled = false; return r; });
    }
    host.querySelector('#ws-create').onclick = function () { var o=host.querySelector('#ws-order').value; try{localStorage.setItem('idirector-ws-order-draft:'+((identity()&&identity().sub)||'anon'),o);}catch(e){} buildWorkspace(o); }; var __wo=host.querySelector('#ws-order'); if(__wo){ if(!__wo.value){try{__wo.value=localStorage.getItem('idirector-ws-order-draft:'+((identity()&&identity().sub)||'anon'))||'';}catch(e){}} __wo.addEventListener('input',function(){try{localStorage.setItem('idirector-ws-order-draft:'+((identity()&&identity().sub)||'anon'),__wo.value);}catch(e){}}); }
    window.IDirectorWorkspace = { mount: mount, _state: state, build: buildWorkspace, sync: syncSurfaces, downloadApk: downloadApk,
      replaceOrder: function (orderText) { var o = String(orderText || ''); state.order = o; state.pendingOrder = o;
        try { localStorage.setItem('idirector-ws-order-draft:' + ((identity() && identity().sub) || 'anon'), o);
          var wo = host.querySelector('#ws-order'); if (wo) wo.value = o; } catch (e) {}
        persist(); syncSurfaces(); return o; }, recordDevonVerdict: function (wsId, digest, verdict, taskId, evidenceSha256, reasons) { return api('/api/workspaces/' + wsId + '/devon-verdict', { method: 'POST', body: { manifestDigest: digest, verdict: verdict, taskId: String(taskId), evidenceSha256: evidenceSha256, reasons: reasons ? String(reasons).slice(0,2000) : undefined } }).then(function(r){try{if(r&&r.devonVerdict){serverDevon={workspace:wsId,checkedDigest:digest,verdict:r.devonVerdict.verdict,manifestDigest:r.devonVerdict.manifestDigest,at:r.devonVerdict.at||null,reasons:r.devonVerdict.reasons||null};localStorage.setItem('idirector-devon-verdict',JSON.stringify({verdict:r.devonVerdict.verdict,reasons:r.devonVerdict.reasons||null,workspaceId:wsId,manifestDigest:r.devonVerdict.manifestDigest,taskId:r.devonVerdict.taskId,at:r.devonVerdict.at}));}window.dispatchEvent(new Event('idirector-devon-verdict'));}catch(e){}bridgeButtons();syncSurfaces();return r;}); }, devonFacts: function (wsId, digest) { return api('/api/workspaces/' + wsId + '/files').then(function (d) {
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
    function paintBtn(el){ if(!el) return; el.style.opacity=el.disabled?'0.45':'1'; el.style.cursor=el.disabled?'not-allowed':'pointer'; el.style.filter=el.disabled?'grayscale(0.6)':'none'; /*108n*/ el.style.border=el.disabled?'1px dashed currentColor':''; el.style.textDecoration=el.disabled?'line-through':''; if(el.disabled) el.setAttribute('aria-disabled','true'); else el.removeAttribute('aria-disabled'); }
    var devonReconcileBusy=false; var autoRepairKeys=window.__wsAutoRepairKeys||(window.__wsAutoRepairKeys={});
    function reconcileDevon(){ if(devonReconcileBusy||!state.workspace||!identity())return; devonReconcileBusy=true; var __ws=state.workspace, __dg=state.manifestDigest;
      api('/api/workspaces/'+__ws+'/devon-verdict').then(function(d){var dv=d&&d.devonVerdict;
        /*108n server answer replaces enabling source even when none/other
          digest; local copy kept display-only (deleting caused re-ask loop)*/
        serverDevon={workspace:__ws,checkedDigest:__dg,verdict:dv?dv.verdict:null,manifestDigest:dv?dv.manifestDigest:null,at:dv?(dv.at||null):null,reasons:dv?(dv.reasons||null):null};
        if(dv&&dv.manifestDigest===__dg){try{localStorage.setItem('idirector-devon-verdict',JSON.stringify({verdict:dv.verdict,reasons:dv.reasons||null,workspaceId:__ws,manifestDigest:dv.manifestDigest,taskId:dv.taskId,at:dv.at}));}catch(e){}}
        bridgeButtons();syncSurfaces();}).catch(function(){}).then(function(){devonReconcileBusy=false;}); }
    function devonGate() { return devonGateReason(serverDevon, state.workspace, state.manifestDigest); }
    function bridgeButtons() { window.__wsBridge = { workspace: bridge.workspace, ready: bridge.ready, dirty: bridgeDirty(), pending: bridgePending(), error: bridge.error }; if (window.__wsLastBridgeKey !== JSON.stringify(window.__wsBridge)) { window.__wsLastBridgeKey = JSON.stringify(window.__wsBridge); syncSurfaces(); }
      var seal = host.querySelector('#ws-seal'), approve = host.querySelector('#ws-approve');
      var gate = bridgeGate('Seal');
      var __devonBlock = state.sealed || state.approved ? null : devonGate();
      if (seal) { seal.disabled = !state.workspace || !!gate || !!__devonBlock || state.sealed || state.approved || state.rejected; if(__devonBlock && !gate)gate=__devonBlock; seal.title = state.approved ? 'Already approved exact digest' : state.sealed ? 'Already sealed' : (gate || 'Seal the exact previewed release');
        var __basis=devonBasisText(serverDevon,state.workspace,state.manifestDigest);
        seal.textContent = state.approved ? '✓ Sealed + approved — '+__basis : state.sealed ? '✓ Sealed — '+__basis : __devonBlock ? 'Seal release (locked — '+__basis+')' : gate ? 'Seal release (start preview first — '+__basis+')' : 'Seal release — '+__basis; if(state.sealed||state.approved){seal.style.opacity='1';seal.style.filter='none';seal.style.background='#065f46';seal.style.color='#d1fae5';} }
      var ag = null;
      if (approve) { ag = (state.approved ? null : devonGate()) || ((bridge.workspace===state.workspace && bridgeDirty()) ? bridgeGate('Approve') : null) || (!state.sealed ? 'Seal this exact digest first, then approve.' : null);
        approve.disabled = !state.workspace || !state.sealed || !!ag || state.approved || state.rejected;
        approve.title = state.approved ? 'Already approved exact digest' : (ag || 'Approve the exact sealed digest'); approve.textContent = state.approved ? '✓ Approved exact digest' : 'Approve exact digest'; if(state.approved){approve.style.opacity='1';approve.style.filter='none';} }
      paintBtn(seal); paintBtn(approve); if(state.sealed||state.approved){seal.style.opacity='1';seal.style.filter='none';} if(state.approved){approve.style.opacity='1';approve.style.filter='none';}
      var gr=host.querySelector('#ws-gate-reason'); if(gr) gr.textContent=(state.rejected?'Rejected — this release cannot be sealed, approved or downloaded. Build a new version.':state.approved?'Sealed and approved — Download ZIP returns the exact approved bytes.':state.sealed?(ag||'Sealed — approve the exact digest to unlock Download ZIP.'):(gate||'Preview Saved — you can seal this exact release.'))+' ['+devonBasisText(serverDevon,state.workspace,state.manifestDigest)+']';
      var devonBtn = host.querySelector('#ws-devon'); if (devonBtn) { var showDevon = !!(state.workspace && !state.approved && !state.rejected && devonGate()); devonBtn.style.display = showDevon ? '' : 'none'; devonBtn.disabled = !showDevon || !!bridgeGate('Devon'); devonBtn.title = bridgeGate('Devon') || 'Devon judges the previewed exact digest with bundle facts'; paintBtn(devonBtn); } var reject = host.querySelector('#ws-reject'); if (reject) { reject.disabled = state.approved || state.rejected || !state.workspace; reject.title = state.approved ? 'Approved release cannot be rejected; build a new version' : 'Reject this release'; } var deliver = host.querySelector('#ws-deliver'); if (deliver) { var canDl = !!(state.approved && state.zipSha256) || !!(state.approvedRelease && state.approvedRelease.zipSha256); deliver.disabled = !canDl; deliver.textContent = (!(state.approved && state.zipSha256) && canDl && state.approvedRelease) ? 'Download previous approved ZIP' : 'Download ZIP'; deliver.title = canDl ? ((!state.approved && state.approvedRelease) ? 'Download PREVIOUS approved ZIP only (' + (state.approvedRelease.title||'Workspace app') + ' manifest ' + state.approvedRelease.manifestDigest + ') — current build not approved yet' : 'Download approved exact ZIP') : 'Approve exact digest first'; } paintBtn(reject); paintBtn(deliver);
      var apkBtn = host.querySelector('#ws-apk'); if (!apkBtn && deliver && deliver.parentNode) { apkBtn = document.createElement('button'); apkBtn.id = 'ws-apk'; apkBtn.className = deliver.className; apkBtn.type = 'button'; deliver.parentNode.appendChild(apkBtn); }
      if (apkBtn) { var apkUi = (window.DirectorLoop && DirectorLoop.apkButtonState) ? DirectorLoop.apkButtonState({ approved: !!state.approved, devonPass: devonPassNow(), zipSha256: state.zipSha256, building: !!state.apkBuilding, ready: !!state.apkSha256 }) : { disabled: !(state.approved && devonPassNow()), label: 'Download APK', reason: state.approved ? 'Devon PASS required' : 'Approve exact digest first' }; apkBtn.disabled = !!apkUi.disabled; apkBtn.textContent = apkUi.label || 'Download APK'; apkBtn.title = apkUi.reason || 'Download APK'; if (apkUi.disabled) apkBtn.setAttribute('aria-disabled', 'true'); else apkBtn.removeAttribute('aria-disabled'); apkBtn.onclick = function () { downloadApk(); }; paintBtn(apkBtn); }
    }
    window.IDirectorWorkspace.ensurePreviewSaved = function (timeoutMs) { return new Promise(function (resolve) { var t0 = Date.now(); (function poll() { if (!bridgeGate('Devon')) return resolve({ ok: true, at: new Date().toISOString() }); if (bridgeDirty()) return resolve({ ok: false, error: bridgeGate('Devon') }); var b = host.querySelector('#ws-preview'); if (b && bridge.workspace !== state.workspace) b.click(); if (Date.now() - t0 > (timeoutMs || 20000)) return resolve({ ok: false, error: bridgeGate('Devon') || 'preview not Saved in time' }); setTimeout(poll, 400); })(); }); };
    window.IDirectorWorkspace.reloadPreview = function () { var b = host.querySelector('#ws-preview'); if (!b || !state.workspace || state.rejected) return false; b.click(); return true; };
    function bridgeStatus() {
      bridgeButtons();
      if (bridge.error) { status('Preview crash/save Error: ' + bridge.error + ' — execution loop repairing: restarting preview from last saved snapshot automatically (seal blocked until Saved).', false); var rk=(state.workspace||'')+'|'+(state.manifestDigest||'')+'|'+bridge.error; if (!autoRepairKeys[rk]) { autoRepairKeys[rk]=1; setTimeout(function(){ var b=document.querySelector('#ws-preview'); if(b){bridge.restartArmed=true;b.click();} }, 600); } else status('Preview Error persists after one automatic restart: '+bridge.error+' — seal blocked; fix the cause or rebuild. No further auto-restarts for this error.',false); }
      else if (!bridge.ready) status('Preview connecting storage bridge… seal/approve blocked until Saved.', true);
      else if (bridgePending() > 0) status('Preview Saving… (' + bridgePending() + ' pending) — seal/approve blocked until Saved.', true);
      else { status('Preview Saved. Records persist in your workspace.', true); }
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
      if (!identity()) return status('Workspace identity unavailable — the parent panel holds your identity and bridges preview saves. No credential goes into the preview.', false);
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
        status('Preview running hash-verified stored files' + (legacyGen ? ' (approved generation ' + clientGen + ' bytes previewed exactly as sealed; rebuild only for a new release)' : '') + ', connecting storage. Test at 390px and 320px.', true);
        bridgeButtons();
      }).catch(function (e) { status('Preview failed honestly: ' + e.message, false); });
    };
    host.querySelector('#ws-seal').onclick = function () {
      var __dg = devonGate(); if (__dg) { api('/api/workspaces/latest-approved').then(function(d){var r=d&&d.approvedRelease;if(r&&r.manifestDigest===state.manifestDigest){state.zipSha256=r.zipSha256;state.sealed=true;state.approved=true;state.approvedRelease=r;if(window.__ruleWorkspaceDecision)window.__ruleWorkspaceDecision(state.manifestDigest,'approved','Verdict: Approved exact digest '+state.manifestDigest+' (server adopt) / Works: ZIP '+r.zipSha256+' / Improve: none recorded');persist();bridgeButtons();status('Server already approved this exact digest — adopted. ZIP SHA-256 '+r.zipSha256+'.',true);}else status(__dg,false);}).catch(function(){status(__dg,false);}); return; }
      if (!state.workspace) return status('Build a workspace first.', false);
      var gate = bridgeGate('Seal'); if (gate) return status(gate, false);
      api('/api/workspaces/' + state.workspace + '/seal', { method: 'POST', body: { manifestDigest: state.manifestDigest } }).then(function (d) {
        if (d.manifestDigest !== state.manifestDigest) { status('Seal NOT confirmed: server digest differs from previewed digest.', false); return; } state.zipSha256 = d.zipSha256; state.sealed = true; persist(); bridgeButtons();
        status('Sealed. Manifest SHA-256 ' + d.manifestDigest + ' · ZIP SHA-256 ' + String(d.zipSha256 || '') + '. MANIFEST.json inside ZIP carries this same manifest digest. Approve this exact digest to unlock download.', true);
      }).catch(function (e) { if(/ALREADY_APPROVED|already approved/i.test(e.message||'')){api('/api/workspaces/latest-approved').then(function(d){var r=d&&d.approvedRelease;if(r&&r.manifestDigest===state.manifestDigest){state.zipSha256=r.zipSha256;state.sealed=true;state.approved=true;state.approvedRelease=r;if(window.__ruleWorkspaceDecision)window.__ruleWorkspaceDecision(state.manifestDigest,'approved','Verdict: Approved exact digest '+state.manifestDigest+' (server adopt) / Works: ZIP '+r.zipSha256+' / Improve: none recorded');persist();bridgeButtons();status('Server already approved this exact digest — adopted server state with ZIP SHA-256 '+r.zipSha256+'.',true);}else status('Server approved a different digest — not adopted; rebuild or check Decisions.',false);}).catch(function(e2){status('Seal adopt failed: '+e2.message,false);});return;} status('Seal failed: ' + e.message, false); });
    };
    host.querySelector('#ws-approve').onclick = function () {
      var __dg2 = devonGate(); if (__dg2) { status(__dg2, false); return; }
      if (!state.workspace || !state.sealed) return status('Seal a release first.', false);
      var gate = (bridge.workspace===state.workspace && bridgeDirty()) ? bridgeGate('Approve') : null; if (gate) return status(gate, false);
      api('/api/workspaces/' + state.workspace + '/approve', { method: 'POST', body: { manifestDigest: state.manifestDigest, zipSha256: state.zipSha256 } })
        .then(function (d) { if (!d || d.state !== 'approved' || d.manifestDigest !== state.manifestDigest || d.zipSha256 !== state.zipSha256) { status('Approve NOT confirmed by server echo — not painted approved.', false); return; } state.approved = true; if(window.__ruleWorkspaceDecision)window.__ruleWorkspaceDecision(state.manifestDigest,'approved','Verdict: Approved exact digest '+state.manifestDigest+' / Works: Devon PASS, sealed, ZIP '+state.zipSha256+' / Improve: none recorded'); state.approvedRelease = { workspace: state.workspace, manifestDigest: state.manifestDigest, zipSha256: state.zipSha256, sealed: true, approved: true, title: state.title, kind: state.kind, manifest: state.manifest }; persist(); bridgeButtons(); status('Approved exact digest. Manifest SHA-256 ' + state.manifestDigest + ' · ZIP SHA-256 ' + state.zipSha256 + '. Download returns the sealed bytes, never a rebuild.', true); })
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
        .then(function () { state.approved = false; state.sealed = false; state.rejected = true; if(window.__ruleWorkspaceDecision)window.__ruleWorkspaceDecision(state.manifestDigest,'rejected','Verdict: Rejected exact digest '+state.manifestDigest+' in Testing Room / Works: prior approved preserved / Improve: rebuild naming the defect'); persist(); bridgeButtons(); status('Rejected. Preview, records and download are locked for this release.', false); })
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
        headers: authHeaders()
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
  setTimeout(function () { try { window.__wsRefreshDemoState(); } catch (e) {} }, 800);
  window.IDirectorWorkspace = Object.assign(window.IDirectorWorkspace||{},{ mount: mount, _state: state, sync: syncSurfaces, downloadApk: downloadApk });
})();
