// Routing/bootstrap/event wiring. Avatars-first team presentation.
(function () {
  "use strict";
  const S = window.iDirectorState;
  const api = window.iDirectorApi;
  const { el, clear } = window.iDirectorComponents;

  // Roster is the same 15 builders + Director/Assistant/Operator per packet 01.
  window.iDirectorRoster = [
    { name: "Elias", role: "software engineer", skills: ["architecture", "backend", "integration", "exact-match patching"], brain: "Qwen chain + Gemini fallback" },
    { name: "Clara", role: "software engineer", skills: ["frontend", "state", "contracts", "regression repair"], brain: "Nano Omni chain + Gemini fallback" },
    { name: "Marcus", role: "software engineer", skills: ["backend", "APIs", "persistence", "deployment preparation"], brain: "Ultra chain + Gemini fallback" },
    { name: "Finn", role: "software engineer", skills: ["coding", "build systems", "bundle generation", "never audio"], brain: "Qwen chain + Gemini fallback" },
    { name: "Soren", role: "software engineer", skills: ["systems", "concurrency", "runtime", "performance"], brain: "Qwen chain + Gemini fallback" },
    { name: "Priya", role: "data analyst", skills: ["data models", "metrics", "evidence analysis", "dataset validation"], brain: "Lightning chain + Gemini fallback" },
    { name: "Owen", role: "researcher", skills: ["primary-source research", "competitor capability evidence", "unknowns"], brain: "Ultra chain + Gemini fallback" },
    { name: "Tessa", role: "content and technical writer", skills: ["plain-English documentation", "release notes", "Director-facing explanations"], brain: "Minimax chain + Gemini fallback" },
    { name: "Maya", role: "product manager", skills: ["specification", "acceptance criteria", "sequencing", "scope control"], brain: "Lightning chain + Gemini fallback" },
    { name: "Zoe", role: "security lead", skills: ["threat modeling", "secret hygiene", "approval edges", "sandbox policy"], brain: "Ultra chain + Gemini fallback" },
    { name: "Devon", role: "QA engineer", skills: ["test design", "regression", "negative proof", "evidence verification"], brain: "Laguna chain + Gemini fallback" },
    { name: "Ivy", role: "designer", skills: ["UX flows", "visual system", "accessibility"], brain: "Nano Omni chain + Gemini fallback" },
    { name: "Leo", role: "designer", skills: ["interaction design", "responsive layout", "motion"], brain: "Super VL chain + Gemini fallback" },
    { name: "Aria", role: "designer", skills: ["cinematic UI", "avatars", "visual polish"], brain: "Super VL chain + Gemini fallback" },
    { name: "Nova", role: "designer", skills: ["3D/design systems", "visual QA", "asset consistency"], brain: "Minimax chain + Gemini fallback" },
  ];

  window.iDirectorLeadership = window.iDirectorComponents.LEADERSHIP;

  window.iDirectorActions = {
    async refreshState() {
      if (!api.hasSession()) {
        S.set({ signedIn: false, lastError: null, tasks: [], decisions: [], reviews: [], events: [] });
        window.iDirectorViews.render(document.getElementById("view-root"), S.get().view);
        updateDirectorLabel();
        return;
      }
      const st = await api.state();
      if (!st.ok) { S.set({ signedIn: api.hasSession(), lastError: st.error }); return; }
      S.set({ signedIn: true });
      S.set({
        projects: st.data.projects || [],
        tasks: st.data.tasks || [],
        decisions: st.data.decisions || [],
        reviews: st.data.reviews || [],
        license: st.data.license || { demo: true, director_label: "Director" },
        lastError: null,
      });
      const ev = await api.events();
      if (ev.ok) S.set({ events: Array.isArray(ev.data) ? ev.data : (ev.data && Array.isArray(ev.data.events) ? ev.data.events : []) });
      window.iDirectorViews.render(document.getElementById("view-root"), S.get().view);
      updateDirectorLabel();
    },
    async approveDecision(id) {
      const r = await api.approveDecision(id);
      if (!r.ok) S.set({ lastError: r.error });
      window.iDirectorActions.refreshState();
    },
    async denyDecision(id) {
      const r = await api.denyDecision(id);
      if (!r.ok) S.set({ lastError: r.error });
      window.iDirectorActions.refreshState();
    },
    async signIn(bootstrapCode) {
      const r = await api.createSession(bootstrapCode);
      if (!r.ok) { S.set({ signedIn: false, lastError: r.error }); return r; }
      S.set({ signedIn: true, lastError: null });
      await window.iDirectorActions.refreshState();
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
      else await window.iDirectorActions.refreshState();
      return r;
    },
    async downloadBundle(id) {
      const r = await api.downloadBundle(id);
      S.set({ bundleResult: r.ok ? r.data : null, lastError: r.ok ? null : r.error });
      return r;
    },
    async openBundle(id) {
      const r = await api.openBundle(id);
      S.set({ bundleResult: r.ok ? r.data : null, lastError: r.ok ? null : r.error });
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

  function updateDirectorLabel() {
    const st = S.get();
    // Generic Director in demo and licensed alike; never a personal name.
    const elLabel = document.getElementById("director-label");
    if (elLabel) elLabel.textContent = "Director";
    const banner = document.getElementById("demo-banner");
    if (banner) banner.hidden = !!(st.license && !st.license.demo);
  }

  function wireTabs() {
    const tabs = document.querySelectorAll(".tabs button");
    tabs.forEach(btn => {
      btn.addEventListener("click", () => {
        const view = btn.getAttribute("data-view");
        tabs.forEach(b => b.setAttribute("aria-selected", b === btn ? "true" : "false"));
        S.setView(view);
        window.iDirectorViews.render(document.getElementById("view-root"), view);
      });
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
    banner.textContent = "Studio backend is not answering on this address yet — the team, dispatch, checkout, and license need the hosted iDIRECTOR backend. Nothing is charged and no work is lost.";
  }

  async function boot() {
    wireTabs();
    checkBackend();
    wireDeviceModal();
    const initial = S.restoreView();
    document.querySelectorAll(".tabs button").forEach(b => {
      b.setAttribute("aria-selected", b.getAttribute("data-view") === initial ? "true" : "false");
    });
    await window.iDirectorActions.refreshState();
    window.iDirectorViews.render(document.getElementById("view-root"), initial);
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
