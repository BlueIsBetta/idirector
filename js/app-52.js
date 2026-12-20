/* Execution Workspace client (msg063 honest wiring, test-mode-21).
   Talks to the FREE workspace Worker (Workers Free + D1 Free, no container):
   create workspace from Director order -> stored real files -> stored-bytes preview ->
   seal -> Director approval by exact manifest digest -> ZIP delivery (never rebuilds). Reject locks all.
   Honest states only: Supabase copy is conditional on /health supabaseConfigured.
   Preview = srcdoc built from stored bytes fetched via authed /files and sha256-
   verified per file against the manifest before rendering (no cookie dependence;
   sandboxed opaque origin, records authorized by short-lived preview token).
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
  var state = { workspace: null, manifestDigest: null, zipSha256: null, sealed: false, approved: false, title: null, kind: null, manifest: null };
  try { var saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); if (saved && saved.workspace) state = saved; } catch (e) {}
  function persist() { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) {} }
  function api(path, opts) {
    opts = opts || {};
    var c = cfg();
    if (!endpointOk(c.endpoint)) return Promise.reject(new Error('endpoint host is not allowlisted; token not sent. Use the free workspace endpoint.'));
    return fetch(c.endpoint.replace(/\/$/, '') + path, {
      method: opts.method || 'GET',
      headers: opts.noAuth ? { 'content-type': 'application/json' } : { 'content-type': 'application/json', authorization: 'Bearer ' + (c.token || '') },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.detail || d.error || ('HTTP ' + r.status));
        return d;
      });
    });
  }
  function render(host, statusHtml) {
    var c = cfg();
    host.innerHTML =
      '<div class="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 mt-4">' +
      '<h3 class="text-sm font-semibold text-white">Execution Workspace</h3>' +
      '<p class="text-[11px] text-slate-400 mb-2">Your order becomes real files in a free workspace (Cloudflare Workers + D1). <span id="ws-supabase-note">App data/auth backend state is shown after Check.</span> Preview runs the hash-verified stored files. Seal it, approve the exact digest here, and the ZIP delivered is those exact bytes — never a rebuild.</p>' +
      '<div class="flex flex-wrap gap-2 mb-2">' +
      '<input id="ws-endpoint" placeholder="Workspace service URL" value="' + esc(c.endpoint || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 flex-1 min-w-[180px]">' +
      '<input id="ws-token" type="password" placeholder="Workspace token or Supabase sign-in token" value="' + esc(c.token || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 w-44">' +
      '<button id="ws-save" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Save</button>' +
      '<button id="ws-health" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Check</button></div>' +
      '<div class="flex flex-wrap gap-2 mb-2">' +
      '<input id="ws-email" type="email" placeholder="Email for workspace sign-in" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 flex-1 min-w-[160px] min-h-[44px]">' +
      '<input id="ws-password" type="password" placeholder="Password" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 w-36 min-h-[44px]">' +
      '<button id="ws-signin" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold min-h-[44px]">Sign in</button>' +
      '<button id="ws-signup" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold min-h-[44px]">Create account</button></div>' +
      '<textarea id="ws-order" rows="3" placeholder="Describe the app in plain words — entities, actions, who signs in, what must never happen." class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-200"></textarea>' +
      '<div class="flex flex-wrap gap-2 mt-2">' +
      '<button id="ws-create" class="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl text-xs min-h-[44px] font-semibold">Build in workspace</button>' +
      '<button id="ws-preview" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Start preview</button>' +
      '<button id="ws-seal" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Seal release</button>' +
      '<button id="ws-approve" class="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Approve exact digest</button>' +
      '<button id="ws-reject" class="bg-rose-900 hover:bg-rose-800 text-rose-100 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Reject</button>' +
      '<button id="ws-deliver" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs min-h-[44px] font-semibold">Download ZIP</button></div>' +
      '<div id="ws-status" role="status" class="text-[11px] text-slate-300 mt-2">' + (statusHtml || 'Free workspace endpoint set. Check health, then build. Builds run only when the service answers — nothing is faked.') + '</div>' +
      '<div id="ws-files" class="text-[11px] text-slate-400 mt-2">' +
      (state.workspace ? esc('Restored release: ' + (state.title || state.workspace) + ' · manifest ' + String(state.manifestDigest || '').slice(0, 16) + '… · ' + (state.approved ? 'approved' : state.sealed ? 'sealed' : 'draft')) : '') + '</div>' +
      '<div id="ws-frame"></div></div>';
    function status(msg, ok) {
      var el = host.querySelector('#ws-status');
      el.innerHTML = esc(msg);
      el.className = 'text-[11px] mt-2 ' + (ok ? 'text-emerald-300' : 'text-amber-300');
    }
    function supabaseAuth(path) {
      var email = host.querySelector('#ws-email').value.trim();
      var password = host.querySelector('#ws-password').value;
      if (!email || !password) return status('Enter email and password first.', false);
      status('Contacting Supabase Auth…', true);
      fetch(SUPABASE_URL + '/auth/v1/' + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ email: email, password: password })
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (r) {
          if (r.d && r.d.access_token) {
            var c = cfg(); saveCfg({ endpoint: c.endpoint, token: r.d.access_token });
            host.querySelector('#ws-token').value = r.d.access_token;
            status('Signed in. Workspace calls now use your Supabase session.', true);
          } else if (r.ok) status('Account created. Check email to confirm, then sign in.', true);
          else status('Auth stopped: ' + ((r.d && (r.d.msg || r.d.message || r.d.error_description)) || 'unknown error'), false);
        }).catch(function (e) { status('Auth unreachable: ' + e.message, false); });
    }
    host.querySelector('#ws-signin').onclick = function () { supabaseAuth('token?grant_type=password'); };
    host.querySelector('#ws-signup').onclick = function () { supabaseAuth('signup'); };
    host.querySelector('#ws-save').onclick = function () {
      saveCfg({ endpoint: host.querySelector('#ws-endpoint').value.trim(), token: host.querySelector('#ws-token').value });
      status('Saved in this browser only.', true);
    };
    host.querySelector('#ws-health').onclick = function () {
      saveCfg({ endpoint: host.querySelector('#ws-endpoint').value.trim(), token: host.querySelector('#ws-token').value });
      api('/health', { noAuth: true }).then(function (d) { if (!d.ok) return status('Workspace service answered but is not ok.', false);
        var note = host.querySelector('#ws-supabase-note');
        if (note) note.textContent = d.supabaseConfigured ? 'Supabase sign-in is configured; app records run on the workspace service.' : 'Supabase sign-in is not configured yet — records run on the workspace service.';
        status('Workspace service answering (free Workers + D1, no container). Auth token configured: ' + (d.tokenConfigured ? 'yes' : 'no') + '. Supabase configured: ' + (d.supabaseConfigured ? 'yes' : 'not yet') + '.', true); })
        .catch(function (e) { status('Workspace service not reachable: ' + e.message, false); });
    };
    host.querySelector('#ws-create').onclick = function () {
      var order = host.querySelector('#ws-order').value.trim();
      if (!order) return status('Describe the app first.', false);
      status('Building in workspace…', true);
      api('/api/workspaces', { method: 'POST', body: { order: order } }).then(function (d) {
        state.workspace = d.workspace.id; state.manifestDigest = d.manifestDigest;
        state.zipSha256 = null; state.sealed = false; state.approved = false;
        state.title = d.workspace.title; state.kind = d.workspace.kind; state.manifest = d.manifest; persist();
        status('Built ' + d.workspace.title + ' (' + d.workspace.kind + ') as stored files. Manifest ' + d.manifestDigest.slice(0, 16) + '… Start the preview to test the hash-verified files.', true);
        host.querySelector('#ws-files').innerHTML = '<strong class="text-slate-200">Files</strong><br>' +
          d.manifest.map(function (f) { return esc(f.path) + ' · ' + f.bytes + ' B · sha256 ' + esc(f.sha256.slice(0, 12)) + '…'; }).join('<br>');
      }).catch(function (e) { status('Build stopped honestly: ' + e.message, false); });
    };
    host.querySelector('#ws-preview').onclick = function () {
      if (!state.workspace) return status('Build a workspace first.', false);
      status('Fetching stored bytes and verifying hashes…', true);
      api('/api/workspaces/' + state.workspace + '/files').then(function (d) {
        if (d.manifestDigest !== state.manifestDigest) throw new Error('manifest digest changed since build; refusing preview');
        var byPath = {}; d.files.forEach(function (f) { byPath[f.path] = f.content; });
        var checks = d.manifest.map(function (e) {
          if (!(e.path in byPath)) throw new Error('missing stored file ' + e.path);
          return sha256Hex(new TextEncoder().encode(byPath[e.path])).then(function (h) {
            if (h !== e.sha256) throw new Error('hash mismatch on ' + e.path + '; refusing preview');
          });
        });
        return Promise.all(checks).then(function () { return { d: d, byPath: byPath }; });
      }).then(function (r) {
        var html = r.byPath['index.html'], css = r.byPath['styles.css'] || '', js = r.byPath['app.js'] || '';
        if (!html) throw new Error('stored index.html missing');
        // Transport shim only: inline the exact verified css/js bytes and inject
        // the API origin + short-lived preview token. Stored bytes/digest unchanged.
        var apiBase = cfg().endpoint.replace(/\/$/, '') + '/api/workspaces/' + state.workspace;
        // Preview-only injection (never in stored/ZIP bytes): records API base +
        // short-lived preview grant only; owner credential is never injected, no grant = no preview.
        var before = js;
        js = js.replace("const API='';", function () { return 'const API=' + JSON.stringify(apiBase) + ';'; })
               .replace("const PT='';", function () { return 'const PT=' + JSON.stringify(r.d.previewToken || '') + ';'; })
               .replace("const AUTH='';", function () { return 'const AUTH=' + JSON.stringify('') + ';'; });
        if (!r.d.previewToken) throw new Error('no preview grant minted; refusing preview (owner credential is never injected)');
        if (js === before || js.indexOf("const API='';") >= 0 || js.indexOf("const PT='';") >= 0) throw new Error('preview records injection failed; refusing preview that would fall back to device storage');
        var doc = html.replace('<head>', function () { return '<head><meta http-equiv="Content-Security-Policy" content="connect-src ' + cfg().endpoint.replace(/\/$/, '') + '">'; })
          .replace('<link rel="stylesheet" href="styles.css">', function () { return '<style>' + css.replace(/<\/style/gi, '<\\/style') + '</style>'; })
          .replace('<script src="app.js"></script>', function () { return '<script>' + js.replace(/<\/script/gi, '<\\/script') + '<\/script>'; });
        host.querySelector('#ws-frame').innerHTML =
          '<div class="flex gap-2 mt-3"><button data-w="390" class="ws-w bg-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">390px</button>' +
          '<button data-w="320" class="ws-w bg-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">320px</button></div>' +
          '<iframe title="Workspace preview" sandbox="allow-scripts allow-forms allow-modals" style="width:390px;max-width:100%;height:640px;border:1px solid #334155;border-radius:24px;margin-top:8px;background:#fff"></iframe>';
        host.querySelector('iframe').srcdoc = doc;
        host.querySelectorAll('.ws-w').forEach(function (b) {
          b.onclick = function () { host.querySelector('iframe').style.width = b.dataset.w + 'px'; };
        });
        status('Preview running the hash-verified stored files (inlined for the sandbox; ZIP keeps the original files). Test it at 390px and 320px.', true);
      }).catch(function (e) { status('Preview failed honestly: ' + e.message, false); });
    };
    host.querySelector('#ws-seal').onclick = function () {
      if (!state.workspace) return status('Build a workspace first.', false);
      api('/api/workspaces/' + state.workspace + '/seal', { method: 'POST', body: {} }).then(function (d) {
        state.manifestDigest = d.manifestDigest; state.zipSha256 = d.zipSha256; state.sealed = true; persist();
        status('Sealed. Manifest ' + d.manifestDigest.slice(0, 16) + '… ZIP sha256 ' + String(d.zipSha256 || '').slice(0, 16) + '… MANIFEST.json inside ZIP carries this same manifest digest. Approve this exact digest to unlock download.', true);
      }).catch(function (e) { status('Seal failed: ' + e.message, false); });
    };
    host.querySelector('#ws-approve').onclick = function () {
      if (!state.workspace || !state.sealed) return status('Seal a release first.', false);
      api('/api/workspaces/' + state.workspace + '/approve', { method: 'POST', body: { manifestDigest: state.manifestDigest, zipSha256: state.zipSha256 } })
        .then(function () { state.approved = true; persist(); status('Approved exact digest. Download returns the sealed bytes, never a rebuild.', true); })
        .catch(function (e) { status('Approve failed: ' + e.message, false); });
    };
    host.querySelector('#ws-reject').onclick = function () {
      if (!state.workspace) return status('Build a workspace first.', false);
      api('/api/workspaces/' + state.workspace + '/reject', { method: 'POST', body: { manifestDigest: state.manifestDigest, reason: 'Director rejected in Testing Room' } })
        .then(function () { state.approved = false; persist(); status('Rejected. Preview, records and download are locked for this release.', false); })
        .catch(function (e) { status('Reject failed: ' + e.message, false); });
    };
    host.querySelector('#ws-deliver').onclick = function () {
      if (!state.workspace) return status('Build a workspace first.', false);
      if (!state.approved || !state.zipSha256) return status('Seal and approve the exact digest first; download is hash-bound.', false);
      var c2 = cfg();
      if (!endpointOk(c2.endpoint)) return status('Endpoint host is not allowlisted; token not sent.', false);
      fetch(c2.endpoint.replace(/\/$/, '') + '/api/workspaces/' + state.workspace + '/deliver?manifestDigest=' + encodeURIComponent(state.manifestDigest || ''), {
        headers: { authorization: 'Bearer ' + (c2.token || '') }
      }).then(function (r) {
        if (!r.ok) throw new Error('locked until you approve the exact sealed digest');
        var hdr = r.headers.get('x-zip-sha256');
        var name = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/);
        return r.arrayBuffer().then(function (buf) { return { buf: buf, hdr: hdr, name: name ? name[1] : (state.kind || 'app') + '.zip' }; });
      }).then(function (r) {
        return sha256Hex(r.buf).then(function (h) {
          if (h !== state.zipSha256) throw new Error('ZIP hash does not match the sealed zipSha256; not saved');
          if (r.hdr && h !== r.hdr) throw new Error('ZIP hash does not match server header; not saved');
          var a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([r.buf], { type: 'application/zip' }));
          a.download = r.name;
          a.click();
          status('ZIP delivered and hash-verified against the sealed release (' + h.slice(0, 16) + '…).', true);
        });
      }).catch(function (e) { status('Download stopped: ' + e.message, false); });
    };
  }
  function mount() {
    var section = document.getElementById('tab-testing-room');
    if (!section || document.getElementById('ws-host')) return;
    var host = document.createElement('div');
    host.id = 'ws-host';
    var inner = section.querySelector('.max-w-\\[860px\\]') || section.firstElementChild || section;
    inner.appendChild(host);
    render(host);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  window.IDirectorWorkspace = { mount: mount, _state: state };
})();
