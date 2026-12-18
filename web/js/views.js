// View renderers. Each view renders into #view-root.
(function () {
  "use strict";
  const { el, clear, statusBadge, errorCard, taskList, decisionItem, reviewItem, seatCard, avatarPortrait } = window.iDirectorComponents;
  const S = window.iDirectorState;
  const api = window.iDirectorApi;

  function cloneTemplate(id) {
    const tpl = document.getElementById(id);
    if (!tpl) return el("div", { class: "view" }, [el("p", { text: "Template missing: " + id })]);
    return document.importNode(tpl.content, true);
  }

  function mount(root, id) {
    clear(root);
    root.appendChild(cloneTemplate(id));
  }

  function renderBoardCounts(tasks) {
    const counts = { queued: 0, working: 0, blocked: 0, done: 0 };
    for (const t of tasks || []) {
      if (t.status === "queued" || t.status === "claimed") counts.queued += 1;
      else if (t.status === "working" || t.status === "submitted" || t.status === "verifying") counts.working += 1;
      else if (t.status === "blocked" || t.status === "failed") counts.blocked += 1;
      else if (t.status === "done") counts.done += 1;
    }
    return counts;
  }

  function renderSurface(root) {
    mount(root, "tpl-surface");
    const st = S.get();
    const input = root.querySelector("#surface-director-input");
    const send = root.querySelector("#surface-send");
    const translation = root.querySelector("#surface-translation");
    const unknowns = root.querySelector("#surface-unknowns");
    const pendingEl = root.querySelector("#home-pending-count");
    const countsEl = root.querySelector("#home-board-counts");

    if (st.currentTranslation) {
      translation.hidden = false;
      translation.textContent = JSON.stringify(st.currentTranslation, null, 2);
    }
    if (st.currentUnknowns && st.currentUnknowns.length) {
      unknowns.hidden = false;
      clear(unknowns);
      unknowns.appendChild(el("strong", { text: "Unknowns to resolve in config: " }));
      const ul = el("ul");
      for (const u of st.currentUnknowns) {
        ul.appendChild(el("li", { text: `${u.kind}: ${u.message} (${u.field || ""})` }));
      }
      unknowns.appendChild(ul);
    }
    const capEl = root.querySelector("#surface-demo-cap");
    const isDemo = !st.license || st.license.demo;
    // Server is the record for the demo cap; local count is display
    // fallback only until /api/state answers.
    const serverCap = st.license && st.license.demo_cap;
    const capRemaining = serverCap && typeof serverCap.remaining === "number"
      ? serverCap.remaining : S.demoCap.remaining();
    const capLimit = serverCap && serverCap.limit ? serverCap.limit : S.demoCap.limit;
    if (capEl) {
      capEl.textContent = isDemo
        ? `Demo preview: ${capRemaining} of ${capLimit} demo submissions left today.`
        : "";
      if (isDemo && capRemaining <= 0) send.disabled = true;
    }
    const pending = (st.decisions || []).filter(d => d.status === "pending").length;
    pendingEl.textContent = String(pending);
    const c = renderBoardCounts(st.tasks);
    countsEl.textContent = `queued ${c.queued} / working ${c.working} / blocked ${c.blocked} / done ${c.done}`;

    send.onclick = async () => {
      const intent = input.value.trim();
      if (!intent) return;
      const demo = !S.get().license || S.get().license.demo;
      if (demo && S.demoCap.remaining() <= 0) {
        translation.hidden = false;
        translation.textContent = "Demo limit reached for today. Activate a license to keep building.";
        return;
      }
      const created = await api.createProject(intent.slice(0, 60) || "Untitled", intent);
      if (!created.ok) { S.set({ lastError: created.error }); return; }
      const pid = created.data.id;
      const aug = await api.augment(pid);
      if (!aug.ok) { S.set({ lastError: aug.error }); return; }
      if (demo) S.demoCap.record();
      S.set({
        currentProjectId: pid,
        currentTranslation: aug.data.augmented_spec,
        currentUnknowns: aug.data.unknowns || [],
      });
      window.iDirectorActions.refreshState();
    };
  }

  function renderOffice(root) {
    mount(root, "tpl-office");
    const st = S.get();
    const cols = { queued: "col-queued", working: "col-working", blocked: "col-blocked", done: "col-done" };
    for (const t of st.tasks || []) {
      let bucket = "queued";
      if (t.status === "working" || t.status === "submitted" || t.status === "verifying" || t.status === "claimed") bucket = "working";
      else if (t.status === "blocked" || t.status === "failed") bucket = "blocked";
      else if (t.status === "done") bucket = "done";
      const col = root.querySelector("#" + cols[bucket] + " ul");
      col.appendChild(el("li", {}, [el("strong", { text: t.title }), el("br"), statusBadge(t.status)]));
    }
  }

  function renderChat(root) {
    mount(root, "tpl-chat");
    const st = S.get();
    const list = root.querySelector("#chat-teammate-list");
    const roster = window.iDirectorRoster || [];
    const everyone = (window.iDirectorLeadership || []).concat(roster);
    for (const seat of everyone) {
      const btn = el("button", { class: "chat-seat", onclick: () => {
        S.set({ currentTeammate: seat.name });
        renderChat(root);
      } }, [avatarPortrait(seat.name, "avatar-sm"), el("span", { text: seat.name })]);
      list.appendChild(el("li", {}, [btn]));
    }
    const msgs = root.querySelector("#chat-messages");
    if (st.currentTeammate) {
      msgs.appendChild(el("div", { class: "chat-head" }, [
        avatarPortrait(st.currentTeammate, "avatar-md"),
        el("strong", { text: st.currentTeammate }),
        avatarPortrait("Director", "avatar-sm"),
        el("span", { class: "muted", text: "Director" }),
      ]));
      const thread = st.chatMessages[st.currentTeammate] || [];
      for (const m of thread) msgs.appendChild(el("div", { class: "msg", text: m }));
    }
  }

  function renderTeam(root) {
    mount(root, "tpl-team");
    const grid = root.querySelector("#team-roster-grid");
    const roster = window.iDirectorRoster || [];
    const leaders = root.querySelector("#team-leadership-grid");
    if (leaders) for (const s of (window.iDirectorLeadership || [])) leaders.appendChild(seatCard(s));
    for (const s of roster) grid.appendChild(seatCard(s));
    const brains = root.querySelector("#teammate-brains-list");
    brains.appendChild(el("li", { text: "Brain configuration is in Settings; values are never displayed." }));
  }

  function renderReviews(root) {
    mount(root, "tpl-reviews");
    const st = S.get();
    const list = root.querySelector("#reviews-list");
    if (!st.reviews || !st.reviews.length) {
      list.appendChild(el("li", { class: "muted", text: "No reviews yet." }));
      return;
    }
    for (const r of st.reviews) list.appendChild(reviewItem(r));
  }

  function renderRecurring(root) {
    mount(root, "tpl-recurring");
    const list = root.querySelector("#recurring-list");
    list.appendChild(el("li", { class: "muted", text: "Recurring scheduling requires explicit configuration; none configured." }));
  }

  function renderBrain(root) {
    mount(root, "tpl-brain");
    const st = S.get();
    const providerSel = root.querySelector("#brain-provider-select");
    const modelSel = root.querySelector("#brain-model-select");
    const status = root.querySelector("#brain-fallback-status");
    for (const p of ["nvidia", "gemini", "own_key"]) {
      providerSel.appendChild(el("option", { value: p, text: p }));
    }
    status.textContent = "Provider/model status is served from configuration. No secret values are rendered.";
    providerSel.onchange = () => {
      modelSel.innerHTML = "";
      modelSel.appendChild(el("option", { value: "", text: "Select model (from config)" }));
    };
  }

  function renderMemory(root) {
    mount(root, "tpl-memory");
    const st = S.get();
    const textarea = root.querySelector("#shared-memory-textarea");
    const unsaved = root.querySelector("#memory-unsaved");
    const save = root.querySelector("#memory-save");
    const packed = root.querySelector("#memory-packed-provenance");
    textarea.oninput = () => { unsaved.hidden = false; };
    save.onclick = async () => {
      const content = textarea.value;
      if (!content.trim()) return;
      const r = await api.putMemory("shared-memory", content, { source: "memory-editor" });
      if (r.ok) {
        unsaved.hidden = true;
        window.iDirectorActions.refreshState();
      } else {
        S.set({ lastError: r.error });
      }
    };
    if (api.hasSession && api.hasSession()) api.packMemory("idirector", 200).then(r => {
      if (r.ok) {
        clear(packed);
        packed.appendChild(el("pre", { text: JSON.stringify(r.data, null, 2) }));
      }
    });
  }

  function renderChannels(root) {
    mount(root, "tpl-channels");
    const list = root.querySelector("#channel-list");
    list.appendChild(el("li", { class: "muted", text: "Channels require explicit connector configuration." }));
  }

  function renderActivity(root) {
    mount(root, "tpl-activity");
    const st = S.get();
    const ol = root.querySelector("#activity-log-list");
    if (!st.events || !st.events.length) {
      ol.appendChild(el("li", { class: "muted", text: "No events." }));
      return;
    }
    for (const e of st.events.slice(-100).reverse()) {
      ol.appendChild(el("li", { text: `${e.created_at} ${e.type} by ${e.actor} (${e.entity_type}:${e.entity_id})` }));
    }
  }

  function renderModel(root) {
    mount(root, "tpl-model");
    const panel = root.querySelector("#model-panel");
    panel.textContent = "Model panel: provider/model names and status only. Secret values are never rendered.";
  }

  function renderOperator(root) {
    mount(root, "tpl-operator");
    const st = S.get();
    const log = root.querySelector("#op-translation-log");
    const report = root.querySelector("#op-report");
    const queue = root.querySelector("#op-approval-queue");
    log.textContent = st.currentTranslation ? JSON.stringify(st.currentTranslation, null, 2) : "No translation yet.";
    report.textContent = "Operator report: see Activity and Decisions.";
    for (const d of (st.decisions || []).filter(x => x.status === "pending")) {
      queue.appendChild(decisionItem(d));
    }
  }

  function renderProject(root) {
    mount(root, "tpl-project");
    const st = S.get();
    const now = root.querySelector("#project-now");
    const feed = root.querySelector("#project-feed");
    if (st.currentProjectId) {
      now.textContent = "Current project: " + st.currentProjectId;
    } else {
      now.textContent = "No project selected. Describe intent on Surface.";
    }
    for (const t of st.tasks || []) {
      feed.appendChild(el("li", { text: `${t.title} — ${t.status}` }));
    }
    wireBundlePanel(root);
  }

  function wireBundlePanel(root) {
    const input = root.querySelector("#bundle-id-input");
    const dl = root.querySelector("#bundle-download");
    const op = root.querySelector("#bundle-open");
    const out = root.querySelector("#bundle-result");
    if (!input || !dl || !op) return;
    const st = S.get();
    if (st.currentBundleId) input.value = st.currentBundleId;
    const show = (r) => {
      clear(out);
      out.appendChild(el("pre", { text: JSON.stringify(r.ok ? r.data : r.error, null, 2) }));
    };
    const needId = () => show({ ok: false, error: { code: "bundle_id_required", message: "Enter a bundle ID first. Demo download and open need an active license." } });
    dl.onclick = async () => { if (input.value.trim()) show(await window.iDirectorActions.downloadBundle(input.value.trim())); else needId(); };
    op.onclick = async () => { if (input.value.trim()) show(await window.iDirectorActions.openBundle(input.value.trim())); else needId(); };
  }

  function renderDecisions(root) {
    mount(root, "tpl-decisions");
    const st = S.get();
    const pending = (st.decisions || []).filter(d => d.status === "pending");
    root.querySelector("#decisions-badge").textContent = String(pending.length);
    const list = root.querySelector("#decisions-list");
    if (!pending.length) {
      list.appendChild(el("li", { class: "muted", text: "No pending decisions." }));
      return;
    }
    for (const d of pending) list.appendChild(decisionItem(d));
  }

  function renderSettings(root) {
    mount(root, "tpl-settings");
    const st = S.get();
    const body = root.querySelector("#settings-body");
    body.textContent = "Settings: configuration is a Director-controlled config.json.";
    const status = root.querySelector("#auth-status");
    status.textContent = st.signedIn ? "Signed in as Director." : "Not signed in. Enter the Director bootstrap code to start a session.";
    const boot = root.querySelector("#auth-bootstrap-input");
    root.querySelector("#auth-sign-in").onclick = async () => {
      const r = await window.iDirectorActions.signIn(boot.value);
      boot.value = "";
      if (r.ok) renderSettings(root);
    };
    root.querySelector("#auth-sign-out").onclick = () => { window.iDirectorActions.signOut(); renderSettings(root); };
    const email = root.querySelector("#checkout-email-input");
    const coOut = root.querySelector("#checkout-result");
    root.querySelector("#checkout-start").onclick = async () => {
      const r = await window.iDirectorActions.startCheckout(email.value.trim());
      clear(coOut);
      if (r.ok && r.data && /^https:\/\//.test(r.data.url || "")) {
        coOut.appendChild(el("a", { href: r.data.url, text: "Continue to checkout" }));
      } else {
        coOut.appendChild(el("pre", { text: JSON.stringify(r.ok ? r.data : r.error, null, 2) }));
      }
    };
    const lic = root.querySelector("#license-key-input");
    root.querySelector("#license-activate").onclick = async () => {
      const r = await window.iDirectorActions.activateLicense(lic.value.trim());
      lic.value = "";
      if (r.ok) renderSettings(root);
    };
    const licState = root.querySelector("#license-state");
    licState.textContent = st.license && !st.license.demo ? "License active." : "Demo: download and open need an active license.";
    wireBundlePanel(root);
  }

  function renderAgentFS(root) {
    mount(root, "tpl-agentfs");
    const body = root.querySelector("#agentfs-body");
    const seats = (window.iDirectorRoster || []).map(s => s.name);
    const sel = el("select", {});
    for (const s of seats) sel.appendChild(el("option", { value: s, text: s }));
    sel.onchange = async () => {
      const r = await api.agentfs(sel.value);
      clear(body);
      if (r.ok) {
        body.appendChild(el("pre", { text: JSON.stringify(r.data, null, 2) }));
      } else {
        body.appendChild(errorCard(r.error));
      }
    };
    body.appendChild(sel);
  }

  function renderDevice(root) {
    mount(root, "tpl-device");
    root.querySelector("#device-open-modal").onclick = () => {
      document.getElementById("device-modal").hidden = false;
    };
  }

  const views = {
    surface: renderSurface,
    office: renderOffice,
    chat: renderChat,
    team: renderTeam,
    reviews: renderReviews,
    recurring: renderRecurring,
    brain: renderBrain,
    memory: renderMemory,
    channels: renderChannels,
    activity: renderActivity,
    model: renderModel,
    operator: renderOperator,
    project: renderProject,
    decisions: renderDecisions,
    settings: renderSettings,
    agentfs: renderAgentFS,
    device: renderDevice,
  };

  function render(root, view) {
    const fn = views[view] || renderSurface;
    fn(root);
    const err = S.get().lastError;
    if (err) root.appendChild(errorCard(err));
  }

  window.iDirectorViews = { render, viewNames: Object.keys(views) };
})();
