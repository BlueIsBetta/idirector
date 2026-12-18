// Client state/cache. Server is the system of record; this is view cache + preferences.
(function () {
  "use strict";

  // The 17 views. Tabs (index.html), templates (tpl-*), and the views.js
  // renderer map must stay 1:1 with this list. (18 is the people count:
  // Director/Assistant/Operator + 15 builders, not a view count.)
  const VIEW_NAMES = ["surface", "office", "chat", "team", "reviews",
    "recurring", "brain", "memory", "channels", "activity", "model",
    "operator", "project", "decisions", "settings", "agentfs", "device"];

  const listeners = new Set();
  const state = {
    view: "surface",
    projects: [],
    tasks: [],
    decisions: [],
    reviews: [],
    memoryDocs: [],
    license: { demo: true, director_label: "Director" },
    events: [],
    channels: [],
    currentProjectId: null,
    currentTranslation: null,
    currentUnknowns: [],
    chatMessages: {},
    currentTeammate: null,
    selectedSeat: null,
    agentfsSeat: "Devon",
    currentBundleId: null,
    // Panel drafts/results survive the 5s poll re-render: typing, a
    // validation error, or an Open/checkout verdict must never be
    // wiped (or written into detached DOM) by a background refresh.
    bundleDraft: "",
    checkoutEmail: "",
    bundlePanels: {},
    checkoutPanel: null,
    panelBusy: 0,
    providersConfigured: null,
    gateReports: {},
    lastError: null,
  };

  function notify() {
    for (const fn of listeners) {
      try { fn(state); } catch (e) { /* ignore */ }
    }
  }

  const store = {
    state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    set(patch) {
      Object.assign(state, patch);
      notify();
    },
    get() { return state; },
    setView(view) {
      state.view = view;
      try { localStorage.setItem("idirector.view", view); } catch (e) {}
      notify();
    },
    restoreView() {
      try {
        const v = localStorage.getItem("idirector.view");
        if (v && VIEW_NAMES.includes(v)) state.view = v;
      } catch (e) {}
      return state.view;
    },
    viewNames: VIEW_NAMES,
    // Demo cap display fallback: at most 5 demo dispatches per UTC
    // day, enforced server-side (license.demo_cap in /api/state).
    // This local count never grants or resets anything; licensed
    // use is uncapped.
    demoCap: {
      limit: 5,
      _key() { return "idirector.demoSubmissions." + new Date().toISOString().slice(0, 10); },
      usedToday() {
        try { return parseInt(localStorage.getItem(this._key()) || "0", 10) || 0; }
        catch (e) { return 0; }
      },
      remaining() { return Math.max(0, this.limit - this.usedToday()); },
      record() {
        try { localStorage.setItem(this._key(), String(this.usedToday() + 1)); } catch (e) {}
        return this.remaining();
      },
    },
  };

  window.iDirectorState = store;
})();
