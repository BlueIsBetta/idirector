// View renderers. Each view renders into #view-root.
(function () {
  "use strict";
  const { el, clear, statusBadge, errorCard, plainError, taskList, decisionItem, reviewItem, seatCard, avatarPortrait, emptyState } = window.iDirectorComponents;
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

  function showFieldError(root, id, message) {
    const e = root.querySelector("#" + id);
    if (!e) return;
    e.textContent = message || "";
    e.classList.toggle("show", !!message);
  }
  function prettyJson(node, data) {
    // Plain-English summary first; raw record collapsed as terminal details.
    clear(node);
    const d = data || {};
    const summary = d.summary || d.intent || d.translated_intent || d.title ||
      (Array.isArray(d.items) ? d.items.length + " remembered item(s) packed for the team." : null) ||
      (d.packed_context ? "Packed memory is ready for the team, with sources kept." : "Recorded. Open details for the full record.");
    node.appendChild(el("p", { text: String(summary) }));
    const det = el("details", {}, [el("summary", { text: "Full record (details)" })]);
    det.appendChild(el("pre", { class: "terminal", text: JSON.stringify(data, null, 2) }));
    node.appendChild(det);
  }
  // Seat brain labels: human names, never secret values.
  const SEAT_BRAINS = {
    Director: "You decide", Assistant: "Nemotron 3.5 Super VL, then Lightning, then Gemini",
    Operator: "Nemotron 3.5 Super VL, then Ultra, then Gemini",
    Finn: "Qwen, then Laguna, then Gemini", Elias: "Laguna, then Qwen, then Gemini",
    Clara: "Nemotron Nano Omni, then Super VL, then Gemini",
    Marcus: "Nemotron Ultra, then Qwen, then Gemini", Soren: "Qwen, then Super VL, then Gemini",
    Maya: "Nemotron Lightning, then Super VL, then Gemini",
    Zoe: "Nemotron Ultra, then Super VL, then Gemini", Devon: "Laguna, then Qwen, then Gemini",
    Ivy: "Nemotron Nano Omni, then Super VL, then Gemini",
    Leo: "Super VL, then Bolt, then Gemini", Aria: "Super VL, then Nano Omni, then Gemini",
    Nova: "Minimax, then Nano Omni, then Gemini", Priya: "Lightning, then Ultra, then Gemini",
    Owen: "Ultra, then Lightning, then Gemini", Tessa: "Minimax, then Lightning, then Gemini",
  };
  function seatBrainRows() {
    const everyone = (window.iDirectorLeadership || []).concat(window.iDirectorRoster || []);
    return everyone.map(seat => el("li", {}, [
      el("div", { class: "verdict-line" }, [
        avatarPortrait(seat.name, "avatar-sm"),
        el("strong", { text: seat.name }),
        el("span", { class: "muted", text: seat.role }),
      ]),
      el("div", { class: "muted", text: "Brain: " + (SEAT_BRAINS[seat.name] || "NVIDIA primary, NVIDIA secondary, Gemini fallback") }),
    ]));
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
      prettyJson(translation, st.currentTranslation);
    }
    if (st.currentUnknowns && st.currentUnknowns.length) {
      unknowns.hidden = false;
      clear(unknowns);
      unknowns.appendChild(el("strong", { text: "Open questions for the Director: " }));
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

    const decisionsBtn = root.querySelector("#surface-open-decisions");
    if (decisionsBtn) decisionsBtn.onclick = () => {
      const tab = document.getElementById("tab-decisions");
      if (tab) tab.click();
    };
    send.onclick = async () => {
      const intent = input.value.trim();
      if (!intent) {
        showFieldError(root, "surface-error", "Tell the Assistant what to build first — one plain sentence is enough.");
        input.focus();
        return;
      }
      showFieldError(root, "surface-error", "");
      const demo = !S.get().license || S.get().license.demo;
      if (demo && S.demoCap.remaining() <= 0) {
        translation.hidden = false;
        translation.textContent = "Demo limit reached for today. Activate a license to keep building.";
        return;
      }
      send.disabled = true;
      const created = await api.createProject(intent.slice(0, 60) || "Untitled", intent);
      if (!created.ok) { send.disabled = false; showFieldError(root, "surface-error", plainError(created.error)); S.set({ lastError: created.error }); return; }
      const pid = created.data.id;
      const aug = await api.augment(pid);
      send.disabled = false;
      if (!aug.ok) { showFieldError(root, "surface-error", plainError(aug.error)); S.set({ lastError: aug.error }); return; }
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
      col.appendChild(el("li", {}, [
        el("strong", { text: t.title }),
        el("div", { class: "owner-line" }, [
          avatarPortrait(t.owner || "Operator", "avatar-sm"),
          el("span", { text: (t.owner || "Operator") + " \u2192 verifier " + (t.verifier || "Devon") }),
          statusBadge(t.status),
        ]),
      ]));
    }
    for (const bucket of Object.keys(cols)) {
      const ul = root.querySelector("#" + cols[bucket] + " ul");
      if (!ul.children.length) {
        ul.appendChild(el("li", { class: "muted", text: "Nothing here yet." }));
      }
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
    if (!st.currentTeammate) {
      msgs.appendChild(el("div", { class: "empty-state" }, [
        el("span", { class: "nameplate", text: "Assistant" }),
        el("img", { src: "/web/assets/avatar-assistant-pixar-v3.jpg", alt: "Assistant, your iDIRECTOR teammate" }),
        el("p", { text: "Pick a teammate on the left and say hello." }),
      ]));
    }
    if (st.currentTeammate) {
      msgs.appendChild(el("div", { class: "chat-head" }, [
        avatarPortrait(st.currentTeammate, "avatar-md"),
        el("strong", { text: st.currentTeammate }),
        avatarPortrait("Director", "avatar-sm"),
        el("span", { class: "muted", text: "Director" }),
      ]));
      const thread = st.chatMessages[st.currentTeammate] || [];
      if (!thread.length) msgs.appendChild(el("div", { class: "msg", text: st.currentTeammate + " is at their desk. Send the first message." }));
      for (const m of thread) msgs.appendChild(el("div", { class: "msg self", text: m }));
    }
    const chatInput = root.querySelector("#chat-input");
    const chatSend = root.querySelector("#chat-send");
    const sendChat = () => {
      const text = chatInput.value.trim();
      if (!st.currentTeammate) { showFieldError(root, "chat-error", "Pick a teammate first."); return; }
      if (!text) { showFieldError(root, "chat-error", "Write the message first."); chatInput.focus(); return; }
      showFieldError(root, "chat-error", "");
      const all = Object.assign({}, S.get().chatMessages);
      all[st.currentTeammate] = (all[st.currentTeammate] || []).concat([text]);
      S.set({ chatMessages: all });
      renderChat(root);
    };
    if (chatSend) chatSend.onclick = sendChat;
    if (chatInput) chatInput.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); } };
  }

  function renderTeam(root) {
    mount(root, "tpl-team");
    const grid = root.querySelector("#team-roster-grid");
    const roster = window.iDirectorRoster || [];
    const leaders = root.querySelector("#team-leadership-grid");
    if (leaders) for (const s of (window.iDirectorLeadership || [])) leaders.appendChild(seatCard(s));
    for (const s of roster) grid.appendChild(seatCard(s));
    const brains = root.querySelector("#teammate-brains-list");
    for (const row of seatBrainRows()) brains.appendChild(row);
  }

  function renderReviews(root) {
    mount(root, "tpl-reviews");
    const st = S.get();
    const list = root.querySelector("#reviews-list");
    if (!st.reviews || !st.reviews.length) {
      list.appendChild(emptyState("Devon", "No reviews yet. When the team delivers, Devon grades it here — verdict, score, works, improve."));
      return;
    }
    for (const r of st.reviews) list.appendChild(reviewItem(r));
  }

  function renderRecurring(root) {
    mount(root, "tpl-recurring");
    const list = root.querySelector("#recurring-list");
    list.appendChild(emptyState("Assistant", "Nothing runs on a schedule yet. Recurring work starts only when you set it up."));
  }

  function renderBrain(root) {
    mount(root, "tpl-brain");
    const st = S.get();
    const providerSel = root.querySelector("#brain-provider-select");
    const modelSel = root.querySelector("#brain-model-select");
    const status = root.querySelector("#brain-fallback-status");
    const PROVIDERS = [
      ["nvidia", "NVIDIA — primary and secondary brains"],
      ["gemini", "Gemini — overall fallback for every seat"],
      ["own_key", "Your own key — optional, last in the chain"],
    ];
    const MODELS = {
      nvidia: ["Nemotron 3.5 Super VL (Assistant + Operator)", "Nemotron Ultra", "Nemotron Lightning", "Qwen", "Laguna", "Nemotron Nano Omni", "Minimax"],
      gemini: ["Gemini Flash Lite — catches every seat when NVIDIA fails"],
      own_key: ["Your chosen model"],
    };
    for (const [value, label] of PROVIDERS) {
      providerSel.appendChild(el("option", { value, text: label }));
    }
    const fillModels = () => {
      modelSel.innerHTML = "";
      for (const m of MODELS[providerSel.value] || []) {
        modelSel.appendChild(el("option", { value: m, text: m }));
      }
    };
    fillModels();
    status.textContent = "Chain: NVIDIA primary, then NVIDIA secondary, then Gemini catches every seat, then your own key. Keys live inside iDIRECTOR; values are never displayed.";
    providerSel.onchange = fillModels;
    const seatList = root.querySelector("#brain-seat-list");
    if (seatList) for (const row of seatBrainRows()) seatList.appendChild(row);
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
      if (!content.trim()) { showFieldError(root, "memory-error", "Write what the team should remember first."); textarea.focus(); return; }
      showFieldError(root, "memory-error", "");
      const r = await api.putMemory("shared-memory", content, { source: "memory-editor" });
      if (r.ok) {
        unsaved.hidden = true;
        window.iDirectorActions.refreshState();
      } else {
        showFieldError(root, "memory-error", plainError(r.error));
        S.set({ lastError: r.error });
      }
    };
    packed.textContent = "Sign in as Director and the packed context the team actually receives shows here, with provenance.";
    if (api.hasSession && api.hasSession()) api.packMemory("idirector", 200).then(r => {
      if (r.ok) prettyJson(packed, r.data);
      else packed.textContent = plainError(r.error);
    });
  }

  function renderChannels(root) {
    mount(root, "tpl-channels");
    const list = root.querySelector("#channel-list");
    list.appendChild(emptyState("Maya", "No channels connected yet. The team only talks outside when you connect a channel."));
    const msgs = root.querySelector("#channel-messages");
    msgs.appendChild(el("div", { class: "msg", text: "Connect a channel and its messages land here." }));
    const input = root.querySelector("#channel-input");
    const send = root.querySelector("#channel-send");
    if (send) send.onclick = () => {
      if (!input.value.trim()) { showFieldError(root, "channel-error", "Write the channel message first."); input.focus(); return; }
      showFieldError(root, "channel-error", "No channel is connected yet, so nothing was sent.");
    };
  }

  function renderActivity(root) {
    mount(root, "tpl-activity");
    const st = S.get();
    const ol = root.querySelector("#activity-log-list");
    if (!st.events || !st.events.length) {
      ol.appendChild(emptyState("Operator", "No activity yet. Every dispatch, verdict, and decision will be recorded here."));
      return;
    }
    for (const e of st.events.slice(-100).reverse()) {
      const when = e.created_at ? new Date(e.created_at).toLocaleString() : "";
      const what = String(e.type || "activity").replace(/_/g, " ");
      ol.appendChild(el("li", {}, [
        el("div", { class: "verdict-line" }, [avatarPortrait(e.actor || "Operator", "avatar-sm"),
          el("strong", { text: e.actor || "Operator" }),
          el("span", { text: what })]),
        el("div", { class: "muted", text: when }),
      ]));
    }
  }

  function renderModel(root) {
    mount(root, "tpl-model");
    const panel = root.querySelector("#model-panel");
    clear(panel);
    panel.appendChild(el("strong", { text: "One shared chain, a brain per seat. " }));
    panel.appendChild(el("span", { text: "Assistant and Operator think with Nemotron 3.5 Super VL. Every builder has a role-matched NVIDIA primary and secondary. Gemini catches any seat when NVIDIA fails. Your own key is optional and last. Secret values are never rendered." }));
    const list = root.querySelector("#model-seat-list");
    if (list) for (const row of seatBrainRows()) list.appendChild(row);
  }

  function renderOperator(root) {
    mount(root, "tpl-operator");
    const st = S.get();
    const log = root.querySelector("#op-translation-log");
    const report = root.querySelector("#op-report");
    const queue = root.querySelector("#op-approval-queue");
    if (st.currentTranslation) prettyJson(log, st.currentTranslation);
    else log.textContent = "No translation yet. Give the order above and the Assistant translation lands here.";
    report.textContent = "Dispatch runs all fifteen builders. Accepted and rejected seats, the ledger, and the bundle report back here and in Activity. Nothing approves on prose.";
    const pending = (st.decisions || []).filter(x => x.status === "pending");
    if (!pending.length) queue.appendChild(emptyState("Operator", "Approval queue is clear. Decisions that need the Director appear here."));
    for (const d of pending) queue.appendChild(decisionItem(d));
    const opInput = root.querySelector("#op-director-input");
    const opBtn = root.querySelector("#op-dispatch");
    if (opBtn) opBtn.onclick = async () => {
      const intent = opInput.value.trim();
      if (!intent) { showFieldError(root, "op-error", "Give the Operator the order first, in plain words."); opInput.focus(); return; }
      showFieldError(root, "op-error", "");
      opBtn.disabled = true;
      const created = await api.createProject(intent.slice(0, 60) || "Untitled", intent);
      if (!created.ok) { opBtn.disabled = false; showFieldError(root, "op-error", plainError(created.error)); return; }
      const pid = created.data.id;
      const aug = await api.augment(pid);
      if (!aug.ok) { opBtn.disabled = false; showFieldError(root, "op-error", plainError(aug.error)); return; }
      const disp = await api.dispatch(pid);
      opBtn.disabled = false;
      if (!disp.ok) { showFieldError(root, "op-error", plainError(disp.error)); S.set({ lastError: disp.error }); return; }
      S.set({ currentProjectId: pid, currentTranslation: aug.data.augmented_spec, currentUnknowns: aug.data.unknowns || [] });
      window.iDirectorActions.refreshState();
    };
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
    const tasks = st.tasks || [];
    if (!tasks.length) feed.appendChild(emptyState("Finn", "No build feed yet. Start the build and every seat reports here."));
    for (const t of tasks) {
      feed.appendChild(el("li", {}, [
        el("div", { class: "verdict-line" }, [
          avatarPortrait(t.owner || "Finn", "avatar-sm"),
          el("strong", { text: t.title }),
          statusBadge(t.status),
        ]),
      ]));
    }
    const orderInput = root.querySelector("#project-order-input");
    const startBtn = root.querySelector("#project-start");
    if (startBtn) startBtn.onclick = async () => {
      const intent = orderInput.value.trim();
      if (!intent) { showFieldError(root, "project-error", "Describe the build first, Director."); orderInput.focus(); return; }
      showFieldError(root, "project-error", "");
      startBtn.disabled = true;
      const created = await api.createProject(intent.slice(0, 60) || "Untitled", intent);
      startBtn.disabled = false;
      if (!created.ok) { showFieldError(root, "project-error", plainError(created.error)); return; }
      S.set({ currentProjectId: created.data.id });
      window.iDirectorActions.refreshState();
    };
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
    const show = (r, verb) => {
      clear(out);
      if (r.ok) {
        out.appendChild(el("div", { class: "verdict-line" }, [
          avatarPortrait("Finn", "avatar-sm"),
          el("strong", { text: verb + " worked. " }),
          statusBadge("PASS"),
        ]));
        out.appendChild(el("pre", { class: "terminal", text: JSON.stringify(r.data, null, 2) }));
      } else {
        showFieldError(root, "bundle-error", plainError(r.error));
        out.appendChild(errorCard(r.error));
      }
    };
    const needId = () => {
      showFieldError(root, "bundle-error", "Paste the bundle id from your delivery first. Demo download and open need an active license.");
      input.focus();
    };
    dl.onclick = async () => {
      if (!input.value.trim()) return needId();
      showFieldError(root, "bundle-error", "");
      dl.disabled = true;
      show(await window.iDirectorActions.downloadBundle(input.value.trim()), "Download");
      dl.disabled = false;
    };
    op.onclick = async () => {
      if (!input.value.trim()) return needId();
      showFieldError(root, "bundle-error", "");
      op.disabled = true;
      show(await window.iDirectorActions.openBundle(input.value.trim()), "Open");
      op.disabled = false;
    };
  }

  function renderDecisions(root) {
    mount(root, "tpl-decisions");
    const st = S.get();
    const pending = (st.decisions || []).filter(d => d.status === "pending");
    root.querySelector("#decisions-badge").textContent = String(pending.length);
    const list = root.querySelector("#decisions-list");
    if (!pending.length) {
      list.appendChild(emptyState("Director", "No pending decisions. When the team needs your OK, it waits here in the Approval Chair."));
      return;
    }
    for (const d of pending) list.appendChild(decisionItem(d));
  }

  function renderSettings(root) {
    mount(root, "tpl-settings");
    const st = S.get();
    const body = root.querySelector("#settings-body");
    clear(body);
    body.appendChild(el("strong", { text: "Keys live inside iDIRECTOR. " }));
    body.appendChild(el("span", { text: "Brain keys, license, and checkout are configured inside the studio — never pasted into outside dashboards, never displayed back." }));
    const status = root.querySelector("#auth-status");
    status.textContent = st.signedIn ? "Signed in as Director." : "Not signed in. Enter the Director bootstrap code to start a session.";
    const boot = root.querySelector("#auth-bootstrap-input");
    root.querySelector("#auth-sign-in").onclick = async () => {
      if (!boot.value.trim()) { showFieldError(root, "auth-error", "Enter your Director bootstrap code first."); boot.focus(); return; }
      showFieldError(root, "auth-error", "");
      const r = await window.iDirectorActions.signIn(boot.value);
      boot.value = "";
      if (r.ok) renderSettings(root);
      else showFieldError(root, "auth-error", plainError(r.error));
    };
    root.querySelector("#auth-sign-out").onclick = () => { window.iDirectorActions.signOut(); renderSettings(root); };
    const email = root.querySelector("#checkout-email-input");
    const coOut = root.querySelector("#checkout-result");
    root.querySelector("#checkout-start").onclick = async () => {
      const value = email.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
        showFieldError(root, "checkout-error", "Enter the email your license should be sent to.");
        email.focus();
        return;
      }
      showFieldError(root, "checkout-error", "");
      const btn = root.querySelector("#checkout-start");
      btn.disabled = true;
      const r = await window.iDirectorActions.startCheckout(value);
      btn.disabled = false;
      clear(coOut);
      if (r.ok && r.data && /^https:\/\//.test(r.data.url || "")) {
        coOut.appendChild(el("a", { href: r.data.url, class: "primary", text: "Continue to secure checkout" }));
      } else {
        showFieldError(root, "checkout-error", plainError(r.error));
        coOut.appendChild(errorCard(r.error));
      }
    };
    const lic = root.querySelector("#license-key-input");
    lic.type = "password";
    root.querySelector("#license-activate").onclick = async () => {
      if (!lic.value.trim()) { showFieldError(root, "license-error", "Paste your license key first — it arrived by email."); lic.focus(); return; }
      showFieldError(root, "license-error", "");
      const r = await window.iDirectorActions.activateLicense(lic.value.trim());
      lic.value = "";
      if (r.ok) renderSettings(root);
      else showFieldError(root, "license-error", "That key was refused. Check it against the email and try again — wrong, tampered, and expired keys never activate.");
    };
    const licState = root.querySelector("#license-state");
    licState.textContent = st.license && !st.license.demo ? "License active." : "Demo: download and open need an active license.";
    wireBundlePanel(root);
  }

  function renderAgentFS(root) {
    mount(root, "tpl-agentfs");
    const body = root.querySelector("#agentfs-body");
    const seats = (window.iDirectorLeadership || []).concat(window.iDirectorRoster || []).map(s => s.name);
    const sel = root.querySelector("#agentfs-seat-select") || el("select", {});
    for (const s of seats) sel.appendChild(el("option", { value: s, text: s }));
    const load = async () => {
      clear(body);
      body.appendChild(el("div", { class: "verdict-line" }, [
        avatarPortrait(sel.value, "avatar-md"),
        el("strong", { text: sel.value + "'s files" }),
      ]));
      if (!api.hasSession || !api.hasSession()) {
        body.appendChild(el("p", { class: "muted", text: "Sign in as Director (Settings) to see teammate files." }));
        return;
      }
      const r = await api.agentfs(sel.value);
      if (r.ok) {
        const files = (r.data && (r.data.files || r.data.entries)) || [];
        if (Array.isArray(files) && !files.length) {
          body.appendChild(el("p", { class: "muted", text: sel.value + " has no files yet. Delivered work lands here." }));
        } else {
          body.appendChild(el("pre", { class: "terminal", text: JSON.stringify(r.data, null, 2) }));
        }
      } else {
        body.appendChild(errorCard(r.error));
      }
    };
    sel.onchange = load;
    load();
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
