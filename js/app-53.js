/* iDIRECTOR account isolation (msg071, test-mode-34).
   One Supabase session owns this browser's workspace. Account-owned
   localStorage keys are scoped by auth sub; signed-out reads/writes of
   account data are dropped (empty shell, nothing leaked). Legacy unscoped
   state is quarantined: invisible until its owner explicitly claims it. */
(function () {
  'use strict';
  var SUPABASE_URL = 'https://qwcaedittggnpkdoqzhk.supabase.co';
  var PUBLISHABLE = 'sb_publishable_15eorZK4HYm-MhkJ08pMjA_P4GLCtnJ';
  var SESSION_KEY = 'idirector-auth-session-v1';
  var CLAIM_KEY = 'idirector-legacy-claim-v1';
  var raw = {
    get: localStorage.getItem.bind(localStorage),
    set: localStorage.setItem.bind(localStorage),
    remove: localStorage.removeItem.bind(localStorage)
  };
  function session() {
    try { var s = JSON.parse(raw.get(SESSION_KEY) || 'null');
      if (!s || !s.sub) return null;
      var exp = s.expires_at || (decodeSub(s.access_token || '') || {}).exp;
      if (!exp || exp * 1000 <= Date.now()) { refresh(s); return null; }
      return s; } catch (e) { return null; }
  }
  var refreshing = false;
  function refresh(s) {
    if (refreshing || !s.refresh_token) return; refreshing = true;
    fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.access_token) {
        var dec = decodeSub(d.access_token) || {};
        raw.set(SESSION_KEY, JSON.stringify({ access_token: d.access_token, refresh_token: d.refresh_token || s.refresh_token, sub: s.sub, email: s.email, expires_at: dec.exp }));
        try { sessionStorage.setItem('idirector-workspace-endpoint-token', d.access_token); } catch (e) {}
        location.reload();
      } else { raw.remove(SESSION_KEY); try { sessionStorage.removeItem('idirector-workspace-endpoint-token'); } catch (e) {} location.reload(); }
    }).catch(function () { refreshing = false; });
  }
  function decodeSub(token) {
    try {
      var p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return { sub: p.sub, email: p.email || null, exp: p.exp };
    } catch (e) { return null; }
  }
  function b64url(buf){var b='';new Uint8Array(buf).forEach(function(c){b+=String.fromCharCode(c);});return btoa(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  function googleOAuth() {
    var verifier=b64url(crypto.getRandomValues(new Uint8Array(32)).buffer);
    try{sessionStorage.setItem('idirector-pkce-verifier',verifier);}catch(e){}
    crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)).then(function(h){
      location.href=SUPABASE_URL+'/auth/v1/authorize?provider=google&prompt=select_account&code_challenge='+b64url(h)+'&code_challenge_method=s256&redirect_to='+encodeURIComponent('https://getidirector.com/');
    });
  }
  window.__idirectorGoogleOAuth = googleOAuth;
  (function captureOAuth() {
    try {
      if(location.hash&&location.hash.indexOf('access_token')!==-1){history.replaceState(null,'',location.pathname+location.search);} var q=new URLSearchParams(location.search||'');
      var err=q.get('error_description')||q.get('error');
      if(err){sessionStorage.setItem('idirector-oauth-error',err);history.replaceState(null,'',location.pathname);return;}
      var code=q.get('code'); if(!code) return;
      var verifier=null; try{verifier=sessionStorage.getItem('idirector-pkce-verifier');sessionStorage.removeItem('idirector-pkce-verifier');}catch(e){}
      history.replaceState(null,'',location.pathname);
      if(!verifier) return;
      fetch(SUPABASE_URL+'/auth/v1/token?grant_type=pkce',{method:'POST',headers:{'content-type':'application/json',apikey:PUBLISHABLE},body:JSON.stringify({auth_code:code,code_verifier:verifier})})
      .then(function(r){return r.json();}).then(function(d){
        if(!d||!d.access_token) throw new Error((d&&(d.error_description||d.msg))||'Google sign-in exchange failed');
        var dec=decodeSub(d.access_token); if(!dec||!dec.sub) throw new Error('invalid session');
        raw.set(SESSION_KEY,JSON.stringify({access_token:d.access_token,refresh_token:d.refresh_token||'',expires_at:d.expires_at||dec.exp,sub:dec.sub,email:dec.email,provider:'google'}));
        try{sessionStorage.setItem('idirector-workspace-endpoint-token',d.access_token);}catch(e){}
        location.reload();
      }).catch(function(e){try{sessionStorage.setItem('idirector-oauth-error',e.message);}catch(x){} location.reload();});
    } catch(e) {}
  })();
  // Migrate panel sessionStorage token into the shared session record.
  (function adoptPanelToken() {
    if (session()) return;
    try {
      var t = sessionStorage.getItem('idirector-workspace-endpoint-token');
      var d = t && decodeSub(t);
      if (d && d.sub && d.exp * 1000 > Date.now())
        raw.set(SESSION_KEY, JSON.stringify({ access_token: t, sub: d.sub, email: d.email, expires_at: d.exp }));
    } catch (e) {}
  })();
  var SCOPED = ['idirector-app-state-v1', 'idirector-chat-v1', 'idirector-memory-v1',
    'idirector-memory-ops-v1', 'idirector-feed-v1', 'idirector-claims-v1',
    'idirector-pending-plan-v1', 'idirector-tr-preview-v1', 'idirector-workspace-release',
    'idirector-finn-checkpoint', 'idirector-operator-receipts-v1', 'idirector-brain-receipts-v1',
    'idirector-brain-leg-receipts-v1', 'idirector-heartbeats-v1', 'idirector-presence-v1',
    'idirector-brain-v1', 'idirector-teammate-brains-v1', 'idirector-nvidia-v1',
    'idirector-metamuse-v1', 'idirector-deepseek-v1', 'idirector-daemon-token',
    'idirector-operator-backend-v1', 'idirector-agentfs-v1', 'idirector-archive',
    'idirector-blobs', 'idirector-export-v1', 'idirector-test-ladder-v1'];
  function isScoped(key) {
    return SCOPED.some(function (b) { return key === b || key.indexOf(b + '-') === 0; });
  }
  function scopedKey(key) {
    var s = session();
    return s && s.sub ? key + ':' + s.sub : null;
  }
  localStorage.getItem = function (key) {
    if (isScoped(key)) { var k = scopedKey(key); return k ? raw.get(k) : null; }
    return raw.get(key);
  };
  localStorage.setItem = function (key, value) {
    if (isScoped(key)) { var k = scopedKey(key); if (k) raw.set(k, value); return; }
    raw.set(key, value);
  };
  localStorage.removeItem = function (key) {
    if (isScoped(key)) { var k = scopedKey(key); if (k) raw.remove(k); return; }
    raw.remove(key);
  };
  function legacyPresent() {
    for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i);
      if (kk && isScoped(kk) && kk.indexOf(':') === -1) return true; }
    return false;
  }
  function legacyKeys() {
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i);
      if (kk && isScoped(kk) && kk.indexOf(':') === -1) keys.push(kk); }
    return keys;
  }
  function claimRecord() { try { return JSON.parse(raw.get(CLAIM_KEY) || '{}'); } catch (e) { return {}; } }
  function isEmptyShell(v) {
    if (v === null) return true;
    var s = String(v).trim();
    if (!s || s === 'null' || s === '{}' || s === '[]' || s === '""') return true;
    try { var o = JSON.parse(s);
      if (Array.isArray(o)) return o.length === 0;
      if (o && typeof o === 'object') return Object.keys(o).every(function (k) {
        var x = o[k]; return x === null || x === '' || x === 0 || x === false ||
          (Array.isArray(x) && x.length === 0) ||
          (x && typeof x === 'object' && Object.keys(x).length === 0); });
    } catch (e) {}
    return false;
  }
  function claimPlan(sub) {
    var plan = { importable: [], conflict: [], identical: [] };
    legacyKeys().forEach(function (b) {
      var v = raw.get(b), dest = raw.get(b + ':' + sub);
      if (dest === null || isEmptyShell(dest)) plan.importable.push(b);
      else if (dest === v) plan.identical.push(b);
      else plan.conflict.push(b);
    });
    return plan;
  }
  // In-page two-step confirm: native dialog is dismissed in some
  // browsers/sandboxes, which left the prompt stuck with no import.
  // test26 quota fix: byte preflight, identical-first + ascending-size
  // order, per-key isolation, ephemeral prune, and IndexedDB staging
  // move (stage+verify -> remove legacy -> write dest -> verify) so a
  // near-full localStorage never needs copy-then-delete headroom.
  var EPHEMERAL = ['idirector-heartbeats-v1', 'idirector-presence-v1'];
  function bytesOf(k, v) { return ((k ? k.length : 0) + (v ? String(v).length : 0)) * 2; }
  function claimInventory(sub) {
    var rows = legacyKeys().map(function (b) {
      var v = raw.get(b) || '', dest = raw.get(b + ':' + sub);
      return { key: b, bytes: bytesOf(b, v), kind: dest !== null && dest === v ? 'identical'
        : EPHEMERAL.indexOf(b) !== -1 ? 'prune'
        : (window.indexedDB && (v.length > 262144 || b.indexOf('checkpoint') !== -1)) ? 'vault'
        : (dest === null || isEmptyShell(dest)) ? 'import' : 'conflict' };
    });
    rows.sort(function (a, b2) {
      var rank = { identical: 0, prune: 1, vault: 2, import: 3, conflict: 4 };
      return rank[a.kind] - rank[b2.kind] || a.bytes - b2.bytes;
    });
    var total = 0; for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i); if (kk) total += bytesOf(kk, raw.get(kk)); }
    return { rows: rows, totalBytes: total,
      legacyBytes: rows.reduce(function (n, r) { return n + r.bytes; }, 0) };
  }
  function idbStage(op, key, value) {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      var req = indexedDB.open('idirector-claim-stage', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('stage'); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB open failed')); };
      req.onsuccess = function () {
        var db = req.result;
        var tx = db.transaction('stage', op === 'get' ? 'readonly' : 'readwrite');
        var store = tx.objectStore('stage'); var r;
        if (op === 'put') r = store.put(value, key);
        else if (op === 'get') r = store.get(key);
        else r = store.delete(key);
        r.onsuccess = function () { db.close(); resolve(r.result); };
        r.onerror = function () { db.close(); reject(r.error || new Error('IndexedDB ' + op + ' failed')); };
      };
    });
  }
  // Move legacy value to destKey without copy-peak: stage in IDB,
  // verify staged copy, remove legacy (frees quota), write dest,
  // verify; on any failure restore legacy from staging. Never
  // overwrites a non-empty dest (caller picks quarantine key then).
  function stagedMove(b, destKey, sub) {
    var v = raw.get(b); if (v === null) return Promise.resolve('gone');
    var sk = sub + ':' + b;
    return idbStage('put', sk, v).then(function () { return idbStage('get', sk); })
      .then(function (staged) {
        if (staged !== v) throw new Error('staging verify failed for ' + b);
        var cur = session(); if (!cur || cur.sub !== sub) return idbStage('del', sk).then(function () { throw new Error('account changed; staging cleared, legacy untouched'); });
        raw.remove(b);
        try { raw.set(destKey, v); } catch (e) {
          try { raw.set(b, v); } catch (e2) { throw new Error('quota: ' + b + ' kept in staging — Retry claim resumes it'); }
          return idbStage('del', sk).then(function () { throw e; }, function () { throw e; });
        }
        if (raw.get(destKey) !== v) { try { raw.remove(destKey); raw.set(b, v); } catch (e) {} throw new Error('verify failed for ' + b); }
        return idbStage('del', sk).then(function () { return 'moved'; }, function () { return 'moved'; });
      });
  }
  function resumeStaged(sub) {
    if (!window.indexedDB) return Promise.resolve(0);
    return new Promise(function (resolve) {
      var req = indexedDB.open('idirector-claim-stage', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('stage'); };
      req.onerror = function () { resolve(0); };
      req.onsuccess = function () {
        var db = req.result; var r = db.transaction('stage', 'readonly').objectStore('stage').getAllKeys();
        r.onerror = function () { db.close(); resolve(0); };
        r.onsuccess = function () {
          var keys = (r.result || []).filter(function (k) { return String(k).indexOf(sub + ':') === 0; });
          db.close();
          var n = 0, ch = Promise.resolve();
          keys.forEach(function (sk) {
            var b = String(sk).slice(sub.length + 1);
            ch = ch.then(function () {
              var curS=session(); if(!curS||curS.sub!==sub) return; if (raw.get(b) !== null) return idbStage('del', sk); // legacy intact; staged is duplicate
              return idbStage('get', sk).then(function (v) {
                if (v == null) return;
                var destKey = b + ':' + sub;
                if (raw.get(destKey) !== null && !isEmptyShell(raw.get(destKey))) return; // keep staged, conflict
                raw.set(destKey, v);
                if (raw.get(destKey) === v) { n++; return idbStage('del', sk); }
              });
            }).catch(function () {});
          });
          ch.then(function () { resolve(n); });
        };
      };
    });
  }
  function claimLegacy() {
    var s = session(); if (!s || !s.sub) return;
    var inv = claimInventory(s.sub); var plan = claimPlan(s.sub);
    var bar = document.getElementById('idirector-account-bar');
    var slot = document.getElementById('ida-claim-confirm');
    if (!bar) return;
    if (slot) slot.remove();
    slot = document.createElement('span');
    slot.id = 'ida-claim-confirm'; slot.setAttribute('role', 'alertdialog');
    slot.setAttribute('aria-label', 'Confirm claiming earlier workspace');
    slot.setAttribute('style', 'display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center;background:#1e293b;border:1px solid #f59e0b;border-radius:10px;padding:8px;max-width:100%;overflow-wrap:anywhere');
    var mb = function (n) { return (n / 1048576).toFixed(2) + ' MB'; };
    var eph = inv.rows.filter(function (r) { return r.kind === 'prune'; }); var cnt=function(k){return inv.rows.filter(function(r){return r.kind===k;}).length;};
    var largest = inv.rows.reduce(function (m, r) { return Math.max(m, r.bytes); }, 0);
    var fit = window.indexedDB ? 'Fit: largest area ' + mb(largest) + ' moves via staging, so no copy headroom is needed.'
      : 'Warning: staging (IndexedDB) unavailable in this browser; a near-full store may block large areas and retry will not help until space is freed.';
    slot.innerHTML = '<span>Claim ' + inv.rows.length + ' earlier stored area(s) (' + mb(inv.legacyBytes) + ' of ' + mb(inv.totalBytes) + ' stored on this browser, incl. any saved keys) into <strong>' + esc(s.email || s.sub) + '</strong>? Plan: ' + cnt('import') + ' import, ' + cnt('vault') + ' oversized vault to IndexedDB, ' + cnt('conflict') + ' conflict-quarantine (not overwritten), ' + cnt('identical') + ' identical, ' + cnt('prune') + ' ephemeral prune. ' + (eph.length ? eph.length + ' ephemeral heartbeat/presence area(s) (' + mb(eph.reduce(function(n,r){return n+r.bytes;},0)) + ') will be pruned, not imported (they regenerate). ' : '') + fit + ' Oversized/checkpoint areas are vaulted to IndexedDB (kept, restorable from the account bar, not loaded into localStorage). Only if it is yours.</span>' +
      '<button id="ida-claim-yes" style="min-height:44px;font-weight:700">Yes, claim it</button>' +
      '<button id="ida-claim-no" style="min-height:44px">Cancel</button>';
    bar.appendChild(slot);
    document.getElementById('ida-claim-no').onclick = function () { slot.remove(); var m=document.getElementById('ida-msg'); if(m)m.textContent='Claim cancelled — nothing moved.'; }; slot.onkeydown=function(e){if(e.key==='Escape')document.getElementById('ida-claim-no').click();};
    document.getElementById('ida-claim-yes').onclick = function () {
      var now = session(); if (!now || now.sub !== s.sub) { slot.innerHTML = '<span role="alert">Claim stopped: the signed-in account changed. Nothing was imported.</span>'; return; }
      var yes = document.getElementById('ida-claim-yes'); if (yes) { yes.disabled = true; yes.textContent = 'Claiming…'; }
      var noBtn = document.getElementById('ida-claim-no'); if (noBtn) { noBtn.disabled = true; noBtn.textContent = 'Claiming…'; }
      var imported = 0, quarantined = 0, identical = 0, pruned = 0, vaulted = 0, failed = [], stamp = Date.now();
      var rows = claimInventory(s.sub).rows;
      var sig = function (rs) { return rs.map(function (r) { return r.key + ':' + r.bytes + ':' + r.kind; }).join('|'); };
      if (sig(rows) !== sig(inv.rows)) { slot.innerHTML = '<span role="alert">Earlier areas changed since this plan was shown. Nothing moved — review the updated plan.</span>'; setTimeout(claimLegacy, 600); return; }
      var chain = resumeStaged(s.sub).then(function (n) { imported += n; }, function () {});
      rows.forEach(function (row) {
        chain = chain.then(function () {
          var cur = session(); if (!cur || cur.sub !== s.sub) throw new Error('account changed mid-claim');
          var b = row.key, v = raw.get(b); if (v === null) return;
          var destKey = b + ':' + s.sub, dest = raw.get(destKey);
          if (dest !== null && dest === v) { identical++; raw.remove(b); return; }
          if (EPHEMERAL.indexOf(b) !== -1) { pruned++; raw.remove(b); return; }
          var target = destKey, isQ = false;
          if (dest !== null && !isEmptyShell(dest)) {
            target = b + ':legacy-quarantine:' + s.sub + ':' + stamp;
            if (raw.get(target) !== null) target += ':' + Math.random().toString(36).slice(2, 8);
            isQ = true;
          } else if (dest !== null) raw.remove(destKey); // empty shell frees space
          var done = function () { if (isQ) quarantined++; else imported++; };
          if (window.indexedDB && (v.length > 262144 || b.indexOf('checkpoint') !== -1)) {
            var vk = 'vault:' + s.sub + ':' + b;
            return idbStage('put', vk, v).then(function(){return idbStage('get',vk);}).then(function(got){
              if(got!==v) throw new Error('vault verify failed for '+b);
              var cur2=session(); if(!cur2||cur2.sub!==s.sub) throw new Error('account changed; vault kept, legacy untouched');
              raw.remove(b); vaulted++;
            }).catch(function(e3){ failed.push(b+' ('+(e3&&e3.message||e3)+') — oversized area: retry, or Not mine to hide it; freeing browser storage also helps'); });
          }
          if (window.indexedDB && v.length > 131072) {
            return stagedMove(b, target, s.sub).then(done, function (e3) { failed.push(b + ' (' + (e3 && e3.message || e3) + ')'); });
          }
          try {
            raw.set(target, v);
            if (raw.get(target) !== v) throw new Error('verify failed for ' + b);
            raw.remove(b); done(); return;
          } catch (e) {
            try { raw.remove(target); } catch (e2) {}
            return stagedMove(b, target, s.sub).then(done, function (e3) {
              failed.push(b + ' (' + (e3 && e3.message || e3) + ')');
            });
          }
        }).catch(function (e) { failed.push(row.key + ' (' + (e && e.message || e) + ')'); });
      });
      chain.then(function () {
        try {
          var rec = claimRecord();
          rec.claims = rec.claims || {}; rec.claims[s.sub] = { email: s.email, imported: imported, vaulted: vaulted, quarantined: quarantined, identical: identical, pruned: pruned, failed: failed.length, at: new Date().toISOString() };
          rec.sub = s.sub; rec.email = s.email; rec.at = rec.claims[s.sub].at;
          raw.set(CLAIM_KEY, JSON.stringify(rec));
        } catch (e) { failed.push('claim record could not be saved (' + (e && e.message || e) + '); import outcome above still stands'); }
        if (failed.length) {
          slot.innerHTML = '<span role="alert">Claim partly done: ' + imported + ' imported, ' + vaulted + ' oversized vaulted to IndexedDB (kept, not loaded into localStorage), ' + quarantined + ' quarantined, ' + identical + ' identical, ' + pruned + ' ephemeral pruned. Still blocked: ' + esc(failed.join('; ')) + '. Those earlier areas are untouched (or kept in staging) — retry, or hide with Not mine.</span>' +
            '<button id="ida-claim-retry" style="min-height:44px;font-weight:700">Retry claim</button>' +
            '<button id="ida-claim-close" style="min-height:44px">Close</button>';
          document.getElementById('ida-claim-retry').onclick = claimLegacy;
          document.getElementById('ida-claim-close').onclick = function () { slot.remove(); };
        } else {
          slot.innerHTML = '<span role="status">Claimed: ' + imported + ' imported, ' + vaulted + ' oversized vaulted to IndexedDB (kept safely, frees localStorage), ' + quarantined + ' quarantined as conflicts (not overwritten), ' + identical + ' identical, ' + pruned + ' ephemeral pruned.</span>' +
            '<button id="ida-claim-reload" style="min-height:44px;font-weight:700">Reload to use imported workspace</button>';
          document.getElementById('ida-claim-reload').onclick = function () { location.reload(); };
        }
      });
    };
    var no = document.getElementById('ida-claim-no'); if (no) no.focus();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function auth(path, email, password, msg) {
    msg('Contacting Supabase Auth…');
    fetch(SUPABASE_URL + '/auth/v1/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: PUBLISHABLE },
      body: JSON.stringify({ email: email, password: password })
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (r) {
        if (r.d && r.d.access_token) {
          var d = decodeSub(r.d.access_token) || {};
          raw.set(SESSION_KEY, JSON.stringify({
            access_token: r.d.access_token, refresh_token: r.d.refresh_token || null,
            sub: (r.d.user && r.d.user.id) || d.sub, email: (r.d.user && r.d.user.email) || email,
            expires_at: d.exp
          }));
          try { sessionStorage.setItem('idirector-workspace-endpoint-token', r.d.access_token); } catch (e) {}
          location.reload();
        } else if (r.ok && r.d && r.d.user && Array.isArray(r.d.user.identities) && r.d.user.identities.length === 0)
          msg('That email is already registered or invited. Sign in, or use forgot-password in Supabase. No new account was created.');
        else if (r.ok) msg('Account created. If email confirmation is required, confirm then sign in.');
        else msg('Auth stopped: ' + ((r.d && (r.d.msg || r.d.message || r.d.error_description)) || 'unknown error'));
      }).catch(function (e) { msg('Auth unreachable: ' + e.message); });
  }
  function mountBar() {
    if (document.getElementById('idirector-account-bar')) return;
    var s = session();
    var bar = document.createElement('div');
    bar.id = 'idirector-account-bar';
    bar.setAttribute('style', 'position:sticky;top:0;z-index:9999;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;background:#0b1220;color:#e2e8f0;font:12px system-ui;border-bottom:1px solid #1e293b');
    if (s && s.sub) {
      bar.innerHTML = '<strong>Account:</strong><span id="ida-email">' + esc(s.email || s.sub) + '</span>' +
        '<span style="color:#94a3b8">test-mode-34 · your workspace only</span>' +
        (legacyPresent() && !((claimRecord().declined || {})[s.sub] || claimRecord().declinedBy === s.sub) ? '<button id="ida-claim" style="min-height:44px">Claim earlier workspace on this browser</button><button id="ida-notmine" style="min-height:44px">Not mine — hide it</button>' : '') +
        '<button id="ida-vault" style="min-height:36px">Restore vaulted areas</button><button id="ida-signout" style="min-height:36px">Sign out</button><span id="ida-msg" role="status"></span>';
    } else {
      bar.innerHTML = '<strong>Sign in to your workspace</strong>' +
        '<button id="ida-google" style="min-height:44px;font-weight:700;background:#fff;color:#111;border-radius:999px;padding:0 16px">Continue with Google</button>' +
        '<span style="color:#94a3b8">or email</span><span style="color:#94a3b8">By continuing you agree to <a href="/terms.html" style="color:#7dd3fc">Terms</a> and <a href="/privacy.html" style="color:#7dd3fc">Privacy</a>.</span>' +
        '<span style="color:#94a3b8">test-mode-34 · signed out: no projects, decisions or records are shown</span>' +
        '<input id="ida-email-in" type="email" placeholder="Email" aria-label="Email" style="min-height:36px">' +
        '<input id="ida-pass-in" type="password" placeholder="Password" aria-label="Password" style="min-height:36px">' +
        '<button id="ida-signin" style="min-height:36px">Sign in</button>' +
        '<button id="ida-signup" style="min-height:36px">Create account</button>' +
        '<span id="ida-msg" role="status"></span>';
    }
    document.body.insertBefore(bar, document.body.firstChild);
    var msg = function (t) { var el = document.getElementById('ida-msg'); if (el) el.textContent = t; };
    var creds = function () {
      return { email: document.getElementById('ida-email-in').value.trim(), password: document.getElementById('ida-pass-in').value };
    };
    var go = document.getElementById('ida-google'); if (go) go.onclick = googleOAuth;
    try { var oe = sessionStorage.getItem('idirector-oauth-error'); if (oe) { sessionStorage.removeItem('idirector-oauth-error'); msg('Google sign-in stopped: ' + oe + ' Email sign-in still works below.'); } } catch (e) {}
    var si = document.getElementById('ida-signin');
    if (si) si.onclick = function () { var c = creds(); if (!c.email || !c.password) return msg('Enter email and password first.'); auth('token?grant_type=password', c.email, c.password, msg); };
    var su = document.getElementById('ida-signup');
    if (su) su.onclick = function () { var c = creds(); if (!c.email || !c.password) return msg('Enter email and password first.'); auth('signup', c.email, c.password, msg); };
    var so = document.getElementById('ida-signout');
    if (so) so.onclick = function () {
      raw.remove(SESSION_KEY);
      try { sessionStorage.removeItem('idirector-workspace-endpoint-token'); } catch (e) {}
      location.reload();
    };
    var vb = document.getElementById('ida-vault');
    if (vb) vb.onclick = function () {
      var cur = session(); if (!cur || !cur.sub) return msg('Sign in first.');
      if (!window.indexedDB) return msg('IndexedDB unavailable; vault cannot be read here.');
      var req = indexedDB.open('idirector-claim-stage', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('stage'); };
      req.onerror = function () { msg('Vault open failed.'); };
      req.onsuccess = function () {
        var db = req.result; var r = db.transaction('stage','readonly').objectStore('stage').getAllKeys();
        r.onsuccess = function () {
          var keys = (r.result||[]).filter(function(k){return String(k).indexOf('vault:'+cur.sub+':')===0;}); db.close();
          if (!keys.length) return msg('No vaulted areas for this account.');
          var done=0, kept=[];
          var chain=Promise.resolve();
          keys.forEach(function(vk){ chain=chain.then(function(){
            var b=String(vk).slice(('vault:'+cur.sub+':').length);
            return idbStage('get',vk).then(function(v){
              var dest=b+':'+cur.sub;
              if (raw.get(dest)!==null && !isEmptyShell(raw.get(dest))) { kept.push(b+' (account copy exists)'); return; }
              try { raw.set(dest,v); } catch(e){ kept.push(b+' (still too large for localStorage; kept in vault)'); return; }
              if (raw.get(dest)!==v){ kept.push(b+' (verify failed; kept)'); return; }
              done++; return idbStage('del',vk);
            });
          }).catch(function(e){ kept.push(String(vk)+' ('+(e&&e.message||e)+')'); }); });
          chain.then(function(){ msg('Vault restore: '+done+' restored'+(kept.length?'; kept in vault: '+kept.join('; '):'')+'. Reload to use restored areas.'); });
        };
      };
    };
    var cl = document.getElementById('ida-claim');
    if (cl) cl.onclick = claimLegacy;
    var nm = document.getElementById('ida-notmine');
    if (nm) nm.onclick = function () { var prev = {}; try { prev = JSON.parse(raw.get(CLAIM_KEY) || '{}'); } catch (e) {} prev.declined = prev.declined || {}; prev.declined[(session() || {}).sub || ''] = true; prev.declinedBy = (session() || {}).sub || null; prev.at = new Date().toISOString(); raw.set(CLAIM_KEY, JSON.stringify(prev)); location.reload(); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBar);
  else mountBar();
  window.IDirectorAuth = { session: session, scopedKey: scopedKey };
})();
