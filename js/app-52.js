/* Execution Workspace client (msg060, test-mode-18).
   Talks to the workspace service (container host) through its HTTP API:
   create project from Director order -> real files -> dev-server preview ->
   logs -> seal -> Director approval by digest -> ZIP delivery (never rebuilds).
   Honest states only: no endpoint configured or service down = plainly
   offline, never a fake Ready. Endpoint + token live in this browser only. */
(function () {
  'use strict';
  var LS_KEY = 'idirector-workspace-endpoint';
  function cfg() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveCfg(c) { try { localStorage.setItem(LS_KEY, JSON.stringify(c)); } catch (e) {} }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var state = { project: null, release: null, previewUrl: null };
  function api(path, opts) {
    opts = opts || {};
    var c = cfg();
    if (!c.endpoint) return Promise.reject(new Error('No workspace endpoint configured.'));
    return fetch(c.endpoint.replace(/\/$/, '') + path, {
      method: opts.method || 'GET',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (c.token || '') },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || d.detail || ('HTTP ' + r.status));
        return d;
      });
    });
  }
  function render(host, statusHtml) {
    var c = cfg();
    host.innerHTML =
      '<div class="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 mt-4">' +
      '<h3 class="text-sm font-semibold text-white">Execution Workspace</h3>' +
      '<p class="text-[11px] text-slate-400 mb-2">Your order becomes real files in an isolated workspace: database, dev server, preview, logs, versions. Seal it, approve the exact digest here, and the ZIP delivered is those exact bytes.</p>' +
      '<div class="flex flex-wrap gap-2 mb-2">' +
      '<input id="ws-endpoint" placeholder="Workspace service URL" value="' + esc(c.endpoint || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 flex-1 min-w-[180px]">' +
      '<input id="ws-token" type="password" placeholder="Workspace token" value="' + esc(c.token || '') + '" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-200 w-36">' +
      '<button id="ws-save" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold">Save</button>' +
      '<button id="ws-health" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold">Check</button></div>' +
      '<textarea id="ws-order" rows="3" placeholder="Describe the app in plain words — entities, actions, who signs in, what must never happen." class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-200"></textarea>' +
      '<div class="flex flex-wrap gap-2 mt-2">' +
      '<button id="ws-create" class="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl text-xs font-semibold">Build in workspace</button>' +
      '<button id="ws-preview" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold">Start preview</button>' +
      '<button id="ws-seal" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold">Seal release</button>' +
      '<button id="ws-approve" class="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs font-semibold">Approve exact digest</button>' +
      '<button id="ws-deliver" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold">Download ZIP</button></div>' +
      '<div id="ws-status" role="status" class="text-[11px] text-slate-300 mt-2">' + (statusHtml || (c.endpoint ? 'Endpoint saved. Check health, then build.' : 'Workspace service not connected yet — no endpoint configured. Nothing is faked: builds run only when the service answers.')) + '</div>' +
      '<div id="ws-files" class="text-[11px] text-slate-400 mt-2"></div>' +
      '<div id="ws-frame"></div></div>';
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
      api('/health').then(function (d) { status(d.enabled ? 'Workspace service is on and answering.' : 'Workspace service answered but is switched off.', !!d.enabled); })
        .catch(function (e) { status('Workspace service not reachable: ' + e.message, false); });
    };
    host.querySelector('#ws-create').onclick = function () {
      var order = host.querySelector('#ws-order').value.trim();
      if (!order) return status('Describe the app first.', false);
      status('Building in workspace…', true);
      api('/projects', { method: 'POST', body: { order: order } }).then(function (d) {
        state.project = d.id; state.release = null;
        status('Built ' + d.title + ' (' + d.kind + ') as real files. Start the preview to test it.', true);
        return api('/projects/' + d.id);
      }).then(function (d) {
        host.querySelector('#ws-files').innerHTML = '<strong class="text-slate-200">Files</strong><br>' +
          d.files.map(function (f) { return esc(f.path) + ' · ' + f.bytes + ' B'; }).join('<br>');
      }).catch(function (e) { status('Build stopped honestly: ' + e.message, false); });
    };
    host.querySelector('#ws-preview').onclick = function () {
      if (!state.project) return status('Build a project first.', false);
      api('/projects/' + state.project + '/preview/start', { method: 'POST', body: {} }).then(function (d) {
        state.previewUrl = d.previewUrl;
        host.querySelector('#ws-frame').innerHTML =
          '<div class="flex gap-2 mt-3"><button data-w="390" class="ws-w bg-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">390px</button>' +
          '<button data-w="320" class="ws-w bg-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold">320px</button></div>' +
          '<iframe title="Workspace preview" sandbox="allow-scripts allow-forms allow-modals" src="' + esc(d.previewUrl) + '" style="width:390px;max-width:100%;height:640px;border:1px solid #334155;border-radius:24px;margin-top:8px;background:#fff"></iframe>';
        host.querySelectorAll('.ws-w').forEach(function (b) {
          b.onclick = function () { host.querySelector('iframe').style.width = b.dataset.w + 'px'; };
        });
        status('Preview running the exact workspace build. Test it at 390px and 320px.', true);
      }).catch(function (e) { status('Preview failed: ' + e.message, false); });
    };
    host.querySelector('#ws-seal').onclick = function () {
      if (!state.project) return status('Build a project first.', false);
      api('/projects/' + state.project + '/seal', { method: 'POST', body: {} }).then(function (d) {
        state.release = d;
        status('Sealed. Manifest ' + d.manifestDigest.slice(0, 16) + '… ZIP ' + d.zipSha256.slice(0, 16) + '… Approve this exact digest to unlock download.', true);
      }).catch(function (e) { status('Seal failed: ' + e.message, false); });
    };
    host.querySelector('#ws-approve').onclick = function () {
      if (!state.project || !state.release) return status('Seal a release first.', false);
      api('/projects/' + state.project + '/approve', { method: 'POST', body: { releaseId: state.release.id } })
        .then(function () { status('Approved exact digest. Download returns the sealed bytes, never a rebuild.', true); })
        .catch(function (e) { status('Approve failed: ' + e.message, false); });
    };
    host.querySelector('#ws-deliver').onclick = function () {
      if (!state.project) return status('Build a project first.', false);
      var c2 = cfg();
      fetch(c2.endpoint.replace(/\/$/, '') + '/projects/' + state.project + '/deliver.zip', {
        headers: { authorization: 'Bearer ' + (c2.token || '') }
      }).then(function (r) {
        if (!r.ok) throw new Error('locked until you approve the exact sealed digest');
        return r.blob();
      }).then(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = state.project + '.zip';
        a.click();
        status('ZIP delivered from sealed storage.', true);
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
