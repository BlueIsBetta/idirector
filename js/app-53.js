/* iDIRECTOR account isolation (msg071, test-mode-24).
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
  function claimLegacy() {
    var s = session(); if (!s || !s.sub) return;
    var counts = 0; for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i); if (kk && isScoped(kk) && kk.indexOf(':') === -1) counts++; }
    if (!confirm('Claim the earlier workspace on this browser (' + counts + ' stored areas, incl. any saved keys) into account ' + (s.email || s.sub) + '? Only claim if it is yours. This cannot be undone.')) return;
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i);
      if (kk && isScoped(kk) && kk.indexOf(':') === -1) keys.push(kk); }
    keys.forEach(function (b) {
      var v = raw.get(b);
      if (v !== null) {
        if (raw.get(b + ':' + s.sub) === null) { raw.set(b + ':' + s.sub, v); raw.remove(b); }
        else raw.set(b + ':legacy-quarantine:' + s.sub, v), raw.remove(b);
      }
    });
    raw.set(CLAIM_KEY, JSON.stringify({ sub: s.sub, email: s.email, at: new Date().toISOString() }));
    location.reload();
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
        '<span style="color:#94a3b8">test-mode-24 · your workspace only</span>' +
        (legacyPresent() && !(JSON.parse(raw.get(CLAIM_KEY) || '{}').declinedBy === s.sub) && !(JSON.parse(raw.get(CLAIM_KEY) || '{}').sub) ? '<button id="ida-claim" style="min-height:36px">Claim earlier workspace on this browser</button><button id="ida-notmine" style="min-height:36px">Not mine — hide it</button>' : '') +
        '<button id="ida-signout" style="min-height:36px">Sign out</button><span id="ida-msg" role="status"></span>';
    } else {
      bar.innerHTML = '<strong>Sign in to your workspace</strong>' +
        '<span style="color:#94a3b8">test-mode-24 · signed out: no projects, decisions or records are shown</span>' +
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
    var cl = document.getElementById('ida-claim');
    if (cl) cl.onclick = claimLegacy;
    var nm = document.getElementById('ida-notmine');
    if (nm) nm.onclick = function () { var prev = {}; try { prev = JSON.parse(raw.get(CLAIM_KEY) || '{}'); } catch (e) {} prev.declinedBy = (session() || {}).sub || null; prev.at = new Date().toISOString(); raw.set(CLAIM_KEY, JSON.stringify(prev)); location.reload(); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBar);
  else mountBar();
  window.IDirectorAuth = { session: session, scopedKey: scopedKey };
})();
