// Routing/bootstrap/event wiring. Avatars-first team presentation.
(function () {
  "use strict";
  const S = window.iDirectorState;
  const api = window.iDirectorApi;
  const { el, clear } = window.iDirectorComponents;

  // Roster is the same 15 builders + Director/Assistant/Operator per packet 01.
  window.iDirectorRoster = [
    { name: "Elias", role: "software engineer", skills: ["architecture", "backend", "integration", "exact-match patching"], brain: "Laguna, then Qwen, then Gemini" },
    { name: "Clara", role: "software engineer", skills: ["frontend", "state", "contracts", "regression repair"], brain: "Nemotron Nano Omni, then Nemotron 3.5 Super VL, then Gemini" },
    { name: "Marcus", role: "software engineer", skills: ["backend", "APIs", "persistence", "deployment preparation"], brain: "Nemotron Ultra, then Qwen, then Gemini" },
    { name: "Finn", role: "software engineer", skills: ["coding", "build systems", "bundle generation", "never audio"], brain: "Qwen, then Laguna, then Gemini" },
    { name: "Soren", role: "software engineer", skills: ["systems", "concurrency", "runtime", "performance"], brain: "Qwen, then Nemotron 3.5 Super VL, then Gemini" },
    { name: "Priya", role: "data analyst", skills: ["data models", "metrics", "evidence analysis", "dataset validation"], brain: "Nemotron Lightning, then Nemotron Ultra, then Gemini" },
    { name: "Owen", role: "researcher", skills: ["primary-source research", "competitor capability evidence", "unknowns"], brain: "Nemotron Ultra, then Nemotron Lightning, then Gemini" },
    { name: "Tessa", role: "content and technical writer", skills: ["plain-English documentation", "release notes", "Director-facing explanations"], brain: "Minimax, then Nemotron Lightning, then Gemini" },
    { name: "Maya", role: "product manager", skills: ["specification", "acceptance criteria", "sequencing", "scope control"], brain: "Nemotron Lightning, then Nemotron 3.5 Super VL, then Gemini" },
    { name: "Zoe", role: "security lead", skills: ["threat modeling", "secret hygiene", "approval edges", "sandbox policy"], brain: "Nemotron Ultra, then Nemotron 3.5 Super VL, then Gemini" },
    { name: "Devon", role: "QA engineer", skills: ["test design", "regression", "negative proof", "evidence verification"], brain: "Laguna, then Qwen, then Gemini" },
    { name: "Ivy", role: "designer", skills: ["UX flows", "visual system", "accessibility"], brain: "Nemotron Nano Omni, then Nemotron 3.5 Super VL, then Gemini" },
    { name: "Leo", role: "designer", skills: ["interaction design", "responsive layout", "motion"], brain: "Nemotron 3.5 Super VL, then Nemotron Bolt, then Gemini" },
    { name: "Aria", role: "designer", skills: ["cinematic UI", "avatars", "visual polish"], brain: "Nemotron 3.5 Super VL, then Nemotron Nano Omni, then Gemini" },
    { name: "Nova", role: "designer", skills: ["3D/design systems", "visual QA", "asset consistency"], brain: "Minimax, then Nemotron Nano Omni, then Gemini" },
  ];

  window.iDirectorLeadership = window.iDirectorComponents.LEADERSHIP;

  let lastStateHash = "";
  function userIsTyping() {
    const a = document.activeElement;
    const rootEl = document.getElementById("view-root");
    return !!(a && rootEl && rootEl.contains(a) &&
      ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName));
  }
  window.iDirectorActions = {
    async refreshState(force) {
      if (!api.hasSession()) {
        S.set({ signedIn: false, tasks: [], decisions: [], reviews: [], events: [] });
        updateDirectorLabel();
        return;
      }
      const st = await api.state();
      if (!st.ok) { S.set({ signedIn: api.hasSession(), lastError: st.error }); return; }
      const ev = await api.events();
      const patch = {
        signedIn: true,
        projects: st.data.projects || [],
        tasks: st.data.tasks || [],
        decisions: st.data.decisions || [],
        reviews: st.data.reviews || [],
        license: st.data.license || { demo: true, director_label: "Director" },
        providersConfigured: st.data.providers_configured || null,
        events: ev.ok ? (Array.isArray(ev.data) ? ev.data : (ev.data && Array.isArray(ev.data.events) ? ev.data.events : [])) : S.get().events,
      };
      const hash = JSON.stringify(patch);
      S.set(patch);
      updateDirectorLabel();
      // Poll must never wipe typing, focus, or a seat/bundle selection:
      // re-render only when server data actually changed and the
      // Director is not mid-edit. Explicit actions pass force=true.
      // While an Open/Download/checkout action is in flight its result
      // is written into the live panel; re-rendering mid-flight would
      // detach that panel and the verdict would vanish silently.
      const panelBusy = (S.get().panelBusy || 0) > 0;
      if ((force || hash !== lastStateHash) && !userIsTyping() && !panelBusy) {
        window.iDirectorViews.render(document.getElementById("view-root"), S.get().view);
        lastStateHash = hash;
      } else if (!panelBusy && !userIsTyping()) {
        lastStateHash = hash;
      }
    },
    async approveDecision(id) {
      const r = await api.approveDecision(id);
      if (!r.ok) S.set({ lastError: r.error });
      await window.iDirectorActions.refreshState(true);
    },
    async denyDecision(id) {
      const r = await api.denyDecision(id);
      if (!r.ok) S.set({ lastError: r.error });
      await window.iDirectorActions.refreshState(true);
    },
    async signIn(bootstrapCode) {
      const r = await api.createSession(bootstrapCode);
      if (!r.ok) { S.set({ signedIn: false, lastError: r.error }); return r; }
      S.set({ signedIn: true, lastError: null });
      await window.iDirectorActions.refreshState(true);
      return r;
    },
    signOut() {
      api.signOut();
      S.set({ signedIn: false, projects: [], tasks: [], decisions: [], reviews: [], events: [] });
      window.iDirectorViews.render(document.getElementById("view-root"), S.get().view);
    },
    async startCheckout(email) {
      const key = "checkout-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
      const r = await api.startCheckout(email, key);
      S.set({ checkout: r.ok ? r.data : null, lastError: r.ok ? null : r.error });
      return r;
    },
    async activateLicense(key) {
      const r = await api.activateLicense(key);
      if (!r.ok) S.set({ lastError: r.error });
      else if (r.data && r.data.edition === "studio-command" && r.data.term === "perpetual") await window.iDirectorActions.refreshState(true);
      return r;
    },
    async downloadBundle(id) {
      const r = await api.downloadBundle(id);
      S.set({ bundleResult: r.ok ? r.data : null, currentBundleId: id, lastError: r.ok ? null : r.error });
      return r;
    },
    async openBundle(id) {
      const r = await api.openBundle(id);
      S.set({ bundleResult: r.ok ? r.data : null, currentBundleId: id, lastError: r.ok ? null : r.error });
      return r;
    },
    async openDeviceView(kind) {
      const preview = document.getElementById("device-preview");
      clear(preview);
      preview.className = "device-preview " + kind;
      preview.appendChild(el("img", { src: "/web/assets/office-team.jpg", alt: "Your iDIRECTOR team at their computers in the studio office" }));
      preview.appendChild(el("p", { text: kind === "phone"
        ? "Phone preview: the same studio, responsive. No Director data or keys in demo."
        : "Computer preview: the same studio, wide layout. Delivered files appear here." }));
    },
  };

  // Buyer-clean demo: internal/extra surfaces stay hidden until licensed.
  const GATED_VIEWS = ["memory", "model", "operator", "project", "agentfs", "device"];
  function isLicensed() {
    const lic = S.get().license;
    return !!(lic && !lic.demo);
  }
  function updateDirectorLabel() {
    const st = S.get();
    // Generic Director in demo and licensed alike; never a personal name.
    const elLabel = document.getElementById("director-label");
    if (elLabel) elLabel.textContent = "Director";
    const banner = document.getElementById("demo-banner");
    if (banner) banner.hidden = isLicensed();
    document.querySelectorAll("[data-licensed-only]").forEach(el => {
      el.hidden = !isLicensed();
    });
    if (!isLicensed() && GATED_VIEWS.includes(st.view)) navigate("surface");
  }

  const VIEW_ALIASES = { studio: "surface", home: "surface", build: "project", files: "agentfs" };
  function viewFromHash() {
    const raw = (window.location.hash || "").replace(/^#\/?/, "").split(/[/?&]/)[0].toLowerCase();
    const view = VIEW_ALIASES[raw] || raw;
    return S.viewNames.includes(view) ? view : null;
  }
  function navigate(view, opts) {
    const options = opts || {};
    if (!S.viewNames.includes(view)) view = "surface";
    if (!isLicensed() && GATED_VIEWS.includes(view)) view = "surface";
    document.querySelectorAll(".tabs button").forEach(b => {
      const active = b.getAttribute("data-view") === view;
      b.setAttribute("aria-selected", active ? "true" : "false");
      if (active) b.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    });
    S.setView(view);
    if (options.updateHash !== false && window.location.hash !== "#/" + view) {
      window.history.replaceState(null, "", "#/" + view);
    }
    window.iDirectorViews.render(document.getElementById("view-root"), view);
    if (options.scroll !== false) window.scrollTo({ top: 0, behavior: "auto" });
  }
  window.iDirectorNavigate = navigate;
  function wireTabs() {
    document.querySelectorAll(".tabs button").forEach(btn => {
      btn.addEventListener("click", () => navigate(btn.getAttribute("data-view")));
    });
    window.addEventListener("hashchange", () => {
      const view = viewFromHash();
      if (view && view !== S.get().view) navigate(view, { updateHash: false });
    });
  }

  function wireDeviceModal() {
    const modal = document.getElementById("device-modal");
    const close = document.getElementById("device-modal-close");
    if (close) close.onclick = () => { modal.hidden = true; };
    const btnC = document.getElementById("btn-view-computer");
    const btnP = document.getElementById("btn-view-phone");
    if (btnC) btnC.onclick = () => window.iDirectorActions.openDeviceView("computer");
    if (btnP) btnP.onclick = () => window.iDirectorActions.openDeviceView("phone");
  }

  async function checkBackend() {
    const banner = document.getElementById("backend-banner");
    if (!banner) return;
    const r = await api.health();
    if (r.ok) { banner.hidden = true; return; }
    banner.hidden = false;
    banner.textContent = "Studio backend is not answering on this address yet — the team, dispatch, and license need the hosted iDIRECTOR backend. Checkout can still finish from Settings. Nothing is charged and no work is lost.";
  }

  async function boot() {
    wireTabs();
    checkBackend();
    wireDeviceModal();
    let initial = viewFromHash() || S.restoreView();
    try {
      const asked = new URLSearchParams(location.search).get("view");
      if (!viewFromHash() && asked && S.viewNames.includes(asked)) initial = asked;
    } catch (e) {}
    await window.iDirectorActions.refreshState();
    navigate(initial);
    updateDirectorLabel();
    // Poll for updates every 5s (view cache refresh; server is system of record).
    setInterval(() => window.iDirectorActions.refreshState(), 5000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
