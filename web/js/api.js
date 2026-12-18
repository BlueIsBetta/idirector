// iDIRECTOR API client. JSON envelope: {ok, data, error}.
// Auth: Director session token + CSRF token live only in sessionStorage
// (cleared when the tab closes) and are sent as headers, never rendered.
(function () {
  "use strict";

  const SESSION_KEY = "idirector.session";
  let memorySession = null;

  function loadSession() {
    if (memorySession) return memorySession;
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) memorySession = JSON.parse(raw);
    } catch (e) { /* storage unavailable: memory only */ }
    return memorySession;
  }
  function saveSession(sess) {
    memorySession = sess || null;
    try {
      if (sess) sessionStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) { /* memory only */ }
  }
  function hasSession() {
    const s = loadSession();
    return !!(s && s.token && s.csrf_token);
  }

  async function request(method, path, body, extraHeaders) {
    const opts = { method, headers: Object.assign({}, extraHeaders || {}) };
    const sess = loadSession();
    const isPublic = path === "/api/health" || path === "/api/auth/session"
      || path === "/api/checkout" || path === "/api/checkout/sessions";
    if (sess && sess.token && !isPublic) {
      opts.headers["Authorization"] = "Bearer " + sess.token;
      if (method !== "GET" && sess.csrf_token) {
        opts.headers["X-CSRF-Token"] = sess.csrf_token;
      }
    }
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    let resp;
    try {
      resp = await fetch(path, opts);
    } catch (e) {
      return { ok: false, error: { code: "network", message: String(e) } };
    }
    let data = null;
    try { data = await resp.json(); } catch (e) { /* non-json */ }
    // Only the {ok, data, error} envelope is a studio answer. Static
    // hosting / proxies answer 405/404 with their own JSON ({detail},
    // {message}) and a bare 200 can be any other service: all of those
    // are "backend not answering here", never a silent half-success
    // and never raw text for the buyer.
    const badResponse = () => ({ ok: false, error: { code: "bad_response",
      message: "The studio backend is not answering on this address yet.",
      status: resp.status } });
    if (!data || typeof data !== "object" || typeof data.ok !== "boolean") {
      return badResponse();
    }
    if ((resp.status === 401 || resp.status === 403) && !isPublic) {
      saveSession(null);
    }
    if (data.ok && !(resp.status >= 200 && resp.status < 300)) return badResponse();
    if (!data.ok) {
      const err = data.error;
      if (!err || typeof err !== "object") {
        data.error = { code: "bad_response",
          message: "The studio backend is not answering on this address yet.",
          status: resp.status };
      } else if (!err.status) err.status = resp.status;
    }
    return data;
  }

  async function createSession(bootstrapCode) {
    const r = await request("POST", "/api/auth/session", {},
      { "X-Director-Bootstrap": bootstrapCode || "" });
    if (r.ok && r.data && r.data.token && r.data.csrf_token) {
      saveSession({ token: r.data.token, csrf_token: r.data.csrf_token,
                    expires_at: r.data.expires_at || null });
      return { ok: true, data: { signed_in: true, expires_at: r.data.expires_at || null }, error: null };
    }
    return r;
  }

  function signOut() { saveSession(null); }

  async function downloadBundle(id) {
    const sess = loadSession();
    const headers = {};
    if (sess && sess.token) headers["Authorization"] = "Bearer " + sess.token;
    let resp;
    try {
      resp = await fetch(`/api/bundles/${encodeURIComponent(id)}/download`, { headers });
    } catch (e) {
      return { ok: false, error: { code: "network", message: String(e) } };
    }
    const ct = resp.headers.get("Content-Type") || "";
    if (!resp.ok || ct.includes("application/json")) {
      let data = null;
      try { data = await resp.json(); } catch (e) { /* ignore */ }
      if (resp.status === 401 || resp.status === 403) saveSession(null);
      return data && data.error ? data
        : { ok: false, error: { code: "download_failed", message: "download refused", status: resp.status } };
    }
    const blob = await resp.blob();
    const disp = resp.headers.get("Content-Disposition") || "";
    const m = disp.match(/filename="([^"]+)"/);
    const filename = m ? m[1] : `${id}.zip`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, data: { filename, bytes: blob.size,
             sha256: resp.headers.get("X-Bundle-Sha256") || null }, error: null };
  }

  const api = {
    request,
    get: (p) => request("GET", p),
    post: (p, b) => request("POST", p, b || {}),
    put: (p, b) => request("PUT", p, b || {}),

    health: () => request("GET", "/api/health"),
    state: () => request("GET", "/api/state"),

    createSession,
    signOut,
    hasSession,
    startCheckout: (email, idempotencyKey) =>
      request("POST", "/api/checkout/sessions",
        { email, idempotency_key: idempotencyKey || undefined }),

    createProject: (title, director_intent) =>
      request("POST", "/api/projects", { title, director_intent }),
    getProject: (id) => request("GET", `/api/projects/${encodeURIComponent(id)}`),
    augment: (id) => request("POST", `/api/projects/${encodeURIComponent(id)}/augment`, {}),
    approveIntent: (id) => request("POST", `/api/projects/${encodeURIComponent(id)}/approve-intent`, {}),
    dispatch: (id) => request("POST", `/api/projects/${encodeURIComponent(id)}/dispatch`, {}),

    tasks: () => request("GET", "/api/tasks"),
    heartbeat: (tid, lease_id) => request("POST", `/api/tasks/${encodeURIComponent(tid)}/heartbeat`, { lease_id }),
    complete: (tid, lease_id, output) => request("POST", `/api/tasks/${encodeURIComponent(tid)}/complete`, { lease_id, output }),

    decisions: () => request("GET", "/api/decisions"),
    approveDecision: (id) => request("POST", `/api/decisions/${encodeURIComponent(id)}/approve`, {}),
    denyDecision: (id) => request("POST", `/api/decisions/${encodeURIComponent(id)}/deny`, {}),

    reviews: () => request("GET", "/api/reviews"),
    memory: () => request("GET", "/api/memory"),
    putMemory: (title, content, provenance) => request("PUT", "/api/memory", { title, content, provenance }),
    hasSession,
    packMemory: (query, budget) => request("POST", "/api/memory/pack", { query, budget }),

    agentfs: (seat) => request("GET", `/api/agentfs/${encodeURIComponent(seat)}`),
    putAgentFiles: (seat, files, owner) => request("PUT", `/api/agentfs/${encodeURIComponent(seat)}/files`, { files, owner }),

    bundle: (id) => request("GET", `/api/bundles/${encodeURIComponent(id)}`),
    download: downloadBundle,
    downloadBundle,
    openBundle: (id) => request("POST", `/api/bundles/${encodeURIComponent(id)}/open`, {}),

    runGate: (gate) => request("POST", `/api/gates/${encodeURIComponent(gate)}/run`, {}),
    getGate: (gate) => request("GET", `/api/gates/${encodeURIComponent(gate)}`),

    license: () => request("GET", "/api/license"),
    activateLicense: (key) => request("POST", "/api/license/activate", { key }),

    events: () => request("GET", "/api/events"),
  };

  window.iDirectorApi = api;
})();
