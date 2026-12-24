// View renderers. Each view renders into #view-root.
(function () {
  "use strict";
  const { el, clear, statusBadge, errorCard, plainError, taskList, decisionItem, reviewItem, seatCard, avatarPortrait, emptyState } = window.iDirectorComponents;
  const S = window.iDirectorState;
  const api = window.iDirectorApi;

  // Verified live Stripe payment link (same route as the license modal):
  // the license key is emailed automatically after checkout. Used only
  // when backend checkout is unavailable, after the backend was tried
  // first — a working backend session always stays primary.
  const CHECKOUT_FALLBACK_URL = "https://buy.stripe.com/cNifZjba03P81D12kkgfu00";
  const CHECKOUT_FALLBACK_VERDICT = "Checkout could not open inside this page, so nothing was charged here. Continue on Stripe's secure page instead — $29 one time, perpetual founding license, no subscription. Use the same email there, and your license key is emailed automatically from licenses@getidirector.com after checkout.";
  // Backend checkout unavailable: static hosting answers the POST with
  // its own non-envelope page, the backend is unreachable, or checkout
  // is not configured inside iDIRECTOR yet. Validation and generic
  // checkout failures are not in this list — those keep their verdict.
  function checkoutUnavailable(error) {
    if (!error) return false;
    const status = error.status || (error.details && error.details.status);
    const msg = String(error.message || "");
    return error.code === "bad_response" || error.code === "network"
      || error.code === "blocked" || status === 405 || status === 501
      || status === 409 || /not configured|not open yet|missing:/i.test(msg);
  }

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
  function plainKey(k) {
    return String(k).replace(/_/g, " ").replace(/\bid\b/gi, "").trim();
  }
  function plainValue(v) {
    if (v === null || v === undefined || v === "") return "—";
    if (Array.isArray(v)) {
      if (!v.length) return "none yet";
      if (v.every(x => typeof x !== "object")) return v.join(", ");
      return v.length + " item(s)";
    }
    if (typeof v === "object") return Object.keys(v).length + " detail(s) recorded";
    if (typeof v === "boolean") return v ? "yes" : "no";
    return String(v);
  }
  const HIDDEN_KEYS = /^(id|.*_id|.*sha256|.*hash|fingerprint|token|secret|key|created_at|updated_at)$/i;
  function prettyJson(node, data) {
    // Plain English only: summary + readable rows. Raw JSON / IDs / hashes
    // never render on a buyer page.
    clear(node);
    const d = (data && typeof data === "object") ? data : {};
    const summary = d.summary || d.intent || d.translated_intent || d.title ||
      (Array.isArray(d.items) ? d.items.length + " remembered item(s) packed for the team." : null) ||
      (d.packed_context ? "Packed memory is ready for the team, with sources kept." : "Recorded for the team.");
    node.appendChild(el("p", { text: String(summary) }));
    const rows = el("div", { class: "record-rows" });
    let shown = 0;
    for (const [k, v] of Object.entries(d)) {
      if (HIDDEN_KEYS.test(k) || k === "summary" || k === "intent") continue;
      if (typeof v === "string" && v.length > 220) continue;
      rows.appendChild(el("div", { class: "rrow" }, [
        el("span", { class: "rkey", text: plainKey(k) }),
        el("span", { text: plainValue(v) }),
      ]));
      shown += 1;
      if (shown >= 10) break;
    }
    if (shown) node.appendChild(rows);
  }
  // Seat brain labels: human names, never secret values.
  const SEAT_BRAINS = {
    Director: "You decide", Assistant: "Nemotron 3.5 Super VL, then Nemotron Lightning, then Gemini",
    Operator: "Nemotron 3.5 Super VL, then Nemotron Ultra, then Gemini",
    Finn: "Qwen, then Laguna, then Gemini", Elias: "Laguna, then Qwen, then Gemini",
    Clara: "Nemotron Nano Omni, then Nemotron 3.5 Super VL, then Gemini",
    Marcus: "Nemotron Ultra, then Qwen, then Gemini", Soren: "Qwen, then Nemotron 3.5 Super VL, then Gemini",
    Maya: "Nemotron Lightning, then Nemotron 3.5 Super VL, then Gemini",
    Zoe: "Nemotron Ultra, then Nemotron 3.5 Super VL, then Gemini", Devon: "Laguna, then Qwen, then Gemini",
    Ivy: "Nemotron Nano Omni, then Nemotron 3.5 Super VL, then Gemini",
    Leo: "Nemotron 3.5 Super VL, then Nemotron Bolt, then Gemini", Aria: "Nemotron 3.5 Super VL, then Nemotron Nano Omni, then Gemini",
    Nova: "Minimax, then Nemotron Nano Omni, then Gemini", Priya: "Nemotron Lightning, then Nemotron Ultra, then Gemini",
    Owen: "Nemotron Ultra, then Nemotron Lightning, then Gemini", Tessa: "Minimax, then Nemotron Lightning, then Gemini",
  };
  function brainChain(name) {
    const chain = SEAT_BRAINS[name];
    if (!chain || name === "Director") {
      return el("div", { class: "brain-chain" }, [
        el("span", { class: "brain-step", text: "You decide — no brain key needed" })]);
    }
    const labels = ["Primary", "Secondary", "Fallback", "Optional"];
    const steps = chain.split(", then ").concat(["your own key (optional, last)"]);
    return el("div", { class: "brain-chain" }, steps.map((s, i) =>
      el("span", { class: "brain-step" }, [
        el("b", { text: labels[i] || "Then" }), el("span", { text: s })])));
  }
  function seatBrainRows() {
    const everyone = (window.iDirectorLeadership || []).concat(window.iDirectorRoster || []);
    return everyone.map(seat => el("li", {}, [
      el("div", { class: "verdict-line" }, [
        avatarPortrait(seat.name, "avatar-sm"),
        el("strong", { text: seat.name }),
        el("span", { class: "muted", text: seat.role }),
      ]),
      brainChain(seat.name),
    ]));
  }
  function goToView(view) {
    const tab = document.getElementById("tab-" + view);
    if (tab) tab.click();
  }

  function bucketOf(status) {
    const st = String(status || "").toLowerCase();
    if (st === "done" || st === "approved" || st === "completed") return "done";
    if (st === "blocked" || st === "failed" || st === "rejected") return "blocked";
    if (["working", "claimed", "submitted", "verifying", "in_progress"].includes(st)) return "working";
    if (["queued", "pending", "waiting", ""].includes(st)) return "queued";
    return "blocked"; // unknown status is never silently queued
  }
  function renderBoardCounts(tasks) {
    const counts = { queued: 0, working: 0, blocked: 0, done: 0 };
    for (const t of tasks || []) counts[bucketOf(t.status)] += 1;
    counts.total = (tasks || []).length;
    return counts;
  }
  function statChip(label, value) {
    return el("div", { class: "stat" }, [
      el("b", { text: String(value) }),
      el("span", { text: label }),
    ]);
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
        ul.appendChild(el("li", { text: String(u.message || u.kind || "Open question") }));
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
    if (pendingEl) pendingEl.textContent = String(pending);
    const c = renderBoardCounts(st.tasks);
    if (countsEl) {
      clear(countsEl);
      countsEl.appendChild(statChip("Queued", c.queued));
      countsEl.appendChild(statChip("Working", c.working));
      countsEl.appendChild(statChip("Blocked", c.blocked));
      countsEl.appendChild(statChip("Done", c.done));
      countsEl.appendChild(statChip("Decisions waiting", pending));
    }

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
    const c = renderBoardCounts(st.tasks);
    const signedOut = !st.signedIn || !!st.lastError;
    const summary = root.querySelector("#board-summary");
    if (summary) {
      clear(summary);
      summary.appendChild(statChip("Queued", c.queued));
      summary.appendChild(statChip("Working", c.working));
      summary.appendChild(statChip("Blocked", c.blocked));
      summary.appendChild(statChip("Done", c.done));
    }
    for (const bucket of Object.keys(cols)) {
      const head = root.querySelector("#" + cols[bucket] + " h2");
      if (head) {
        // Keep the Pixar column hero + label; only refresh the count.
        const old = head.querySelector(".col-count");
        if (old) old.remove();
        head.appendChild(el("span", { class: "col-count", text: String(c[bucket]) }));
      }
    }
    for (const t of st.tasks || []) {
      const col = root.querySelector("#" + cols[bucketOf(t.status)] + " ul");
      col.appendChild(el("li", {}, [
        el("strong", { text: t.title || "Team task" }),
        el("div", { class: "owner-line" }, [
          avatarPortrait(t.owner || "Operator", "avatar-sm"),
          el("span", { text: (t.owner || "Unassigned") + " \u2192 checked by " + (t.verifier || "no checker yet") }),
          statusBadge(t.status),
        ]),
      ]));
    }
    const emptyText = signedOut
      ? { queued: "Sign in to see the live board.", working: "Sign in to see who is working.", blocked: "Blocked work shows here after sign-in.", done: "Finished work shows here after sign-in." }
      : { queued: "Nothing waiting. Give the order in Studio.", working: "Nobody mid-task right now.", blocked: "Nothing blocked. Good.", done: "Finished work lands here with its proof." };
    for (const bucket of Object.keys(cols)) {
      const ul = root.querySelector("#" + cols[bucket] + " ul");
      if (!ul.children.length) ul.appendChild(el("li", { class: "board-empty", text: emptyText[bucket] }));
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
      nvidia: ["Nemotron 3.5 Super VL (Assistant + Operator)", "Nemotron Ultra", "Nemotron Lightning", "Qwen", "Laguna", "Nemotron Nano Omni", "Minimax", "Nemotron Bolt (Leo secondary)"],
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
    providerSel.disabled = true; modelSel.disabled = true;
    providerSel.setAttribute("aria-label", "Provider chain (display only)");
    modelSel.setAttribute("aria-label", "Models in the chain (display only)");
    clear(status);
    const pc = st.providersConfigured;
    const pcLabels = { nvidia: "NVIDIA brain", gemini: "Gemini backup", own_key: "Your own key (optional, last)" };
    const pcParts = pc && typeof pc === "object"
      ? Object.keys(pcLabels).filter((k) => k in pc)
          .map((k) => pcLabels[k] + ": " + (pc[k] ? "ready" : "not set up yet"))
      : [];
    const pcText = pcParts.length
      ? pcParts.join(" · ") + "."
      : "Brain status shows here once the studio backend answers.";
    status.appendChild(el("strong", { text: "Shared chain, a brain per seat. " }));
    status.appendChild(el("span", { text: "Keys live inside iDIRECTOR; values are never displayed. " + pcText }));
    status.appendChild(el("div", { class: "chain-steps" }, [
      el("span", { class: "brain-step" }, [el("b", { text: "1" }), el("span", { text: "NVIDIA primary (seat brain)" })]),
      el("span", { class: "brain-step" }, [el("b", { text: "2" }), el("span", { text: "NVIDIA secondary" })]),
      el("span", { class: "brain-step" }, [el("b", { text: "3" }), el("span", { text: "Gemini catches every seat" })]),
      el("span", { class: "brain-step" }, [el("b", { text: "4" }), el("span", { text: "Your own key (optional, last)" })]),
    ]));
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
    const st = S.get();
    const list = root.querySelector("#channel-list");
    const channels = st.channels || [];
    if (!channels.length) {
      for (const name of ["Email", "Messenger", "WhatsApp", "Slack"]) {
        list.appendChild(el("li", {}, [el("div", { class: "channel-row" }, [
          el("span", { class: "channel-dot" }),
          el("strong", { text: name }),
          el("span", { class: "muted", text: "not connected" }),
        ])]));
      }
    } else {
      for (const ch of channels) {
        list.appendChild(el("li", {}, [el("div", { class: "channel-row" }, [
          el("span", { class: "channel-dot" + (ch.connected ? " on" : "") }),
          el("strong", { text: ch.name || "Channel" }),
          el("span", { class: "muted", text: ch.connected ? "connected" : "not connected" }),
        ])]));
      }
    }
    const connected = channels.filter(c => c && c.connected);
    const msgs = root.querySelector("#channel-messages");
    clear(msgs);
    msgs.appendChild(emptyState("Maya", connected.length
      ? "Pick a connected channel and its messages land here."
      : "No channels connected yet. The team only talks outside when you connect one — nothing is sent anywhere until then."));
    const input = root.querySelector("#channel-input");
    const send = root.querySelector("#channel-send");
    if (!connected.length) {
      input.disabled = true;
      input.placeholder = "Connect a channel first — then messages can be sent from here.";
      send.disabled = true;
      send.textContent = "Connect a channel first";
      const go = el("button", { class: "primary go-settings", text: "Open Settings" });
      go.onclick = () => goToView("settings");
      msgs.appendChild(go);
    } else if (send) send.onclick = () => {
      if (!input.value.trim()) { showFieldError(root, "channel-error", "Write the channel message first."); input.focus(); return; }
      showFieldError(root, "channel-error", "Channel sending opens with the hosted backend — nothing was sent.");
    };
  }

  function renderActivity(root) {
    mount(root, "tpl-activity");
    const st = S.get();
    const ol = root.querySelector("#activity-log-list");
    const events = Array.isArray(st.events) ? st.events.filter(e => e && typeof e === "object") : [];
    const summary = root.querySelector("#activity-summary");
    if (summary) {
      clear(summary);
      summary.appendChild(statChip("Events recorded", events.length));
      summary.appendChild(statChip("Tasks on board", (st.tasks || []).length));
      summary.appendChild(statChip("Reviews graded", (st.reviews || []).length));
      summary.appendChild(statChip("Decisions waiting", (st.decisions || []).filter(d => d.status === "pending").length));
    }
    if (!events.length) {
      ol.appendChild(emptyState("Operator", "No activity yet. Every dispatch, verdict, and decision will be recorded here in plain words."));
      return;
    }
    const VERBS = {
      task_created: "queued a task", task_claimed: "picked up a task",
      task_submitted: "submitted work for checking", task_verified: "checked the work",
      task_done: "finished a task", task_blocked: "hit a blocker",
      decision_pending: "asked the Director for a decision",
      decision_approved: "approved a decision", decision_denied: "denied a decision",
      dispatch_started: "dispatched the team", dispatch_done: "brought back the team result",
      license_activated: "activated the license", checkout_started: "started checkout",
    };
    for (const e of events.slice(-100).reverse()) {
      const dt = e.created_at ? new Date(e.created_at) : null;
      const when = dt && !isNaN(dt) ? dt.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
      const what = VERBS[e.type] || String(e.type || "activity").replace(/[_\.]/g, " ");
      ol.appendChild(el("li", {}, [el("div", { class: "activity-row" }, [
        avatarPortrait(e.actor || "Operator", "avatar-sm"),
        el("div", {}, [
          el("strong", { text: (e.actor || "Operator") + " " }),
          el("span", { text: what + "." }),
        ]),
        el("span", { class: "muted when", text: when }),
      ])]));
    }
  }

  function renderModel(root) {
    mount(root, "tpl-model");
    const panel = root.querySelector("#model-panel");
    clear(panel);
    panel.appendChild(el("strong", { text: "One shared chain, a brain per seat. " }));
    panel.appendChild(el("span", { text: "Assistant and Operator think with Nemotron 3.5 Super VL. Every builder has a role-matched NVIDIA primary and secondary. Gemini catches any seat when NVIDIA fails. Your own key is optional and last. Secret values are never rendered." }));
    panel.appendChild(el("div", { class: "chain-steps" }, [
      el("span", { class: "brain-step" }, [el("b", { text: "Primary" }), el("span", { text: "Seat brain (NVIDIA)" })]),
      el("span", { class: "brain-step" }, [el("b", { text: "Secondary" }), el("span", { text: "Seat backup (NVIDIA)" })]),
      el("span", { class: "brain-step" }, [el("b", { text: "Fallback" }), el("span", { text: "Gemini, every seat" })]),
      el("span", { class: "brain-step" }, [el("b", { text: "Optional" }), el("span", { text: "Your own key, last" })]),
    ]));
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
      now.textContent = "Current build is open. The feed below shows every seat reporting in.";
    } else {
      now.textContent = "No build open yet. Describe it above, or give the order in Studio.";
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
    wireBundlePanel(root, "project");
  }

  function wireBundlePanel(root, prefix) {
    const input = root.querySelector("#" + prefix + "-bundle-id-input");
    const dl = root.querySelector("#" + prefix + "-bundle-download");
    const op = root.querySelector("#" + prefix + "-bundle-open");
    const out = root.querySelector("#" + prefix + "-bundle-result");
    if (!input || !dl || !op) return;
    const st = S.get();
    // Draft survives poll re-renders; Open never clears the entered id.
    input.value = st.bundleDraft || st.currentBundleId || "";
    input.oninput = () => { S.state.bundleDraft = input.value; };
    const saved = (st.bundlePanels || {})[prefix];
    const remember = (panel) => {
      const panels = Object.assign({}, S.get().bundlePanels || {});
      panels[prefix] = panel;
      S.state.bundlePanels = panels;
    };
    const show = (r, verb, replay) => {
      clear(out);
      if (!replay) remember({ verb, r });
      if (r.ok) {
        showFieldError(root, prefix + "-bundle-error", "");
        const run = (r.data && r.data.run) || {};
        const ran = verb !== "Open" || run.ran === true;
        out.appendChild(el("div", { class: "verdict-line" }, [
          avatarPortrait("Finn", "avatar-sm"),
          el("strong", { text: verb + (ran ? " worked. " : " extracted your build. ") }),
          statusBadge(ran ? "PASS" : "BLOCKED"),
        ]));
        if (verb === "Open" && r.data && r.data.preview_html) {
          // In-page sandboxed preview: works even when the backend's
          // loopback preview address cannot be reached by this browser.
          const frame = el("iframe", { class: "bundle-preview", title: "Your build, preview",
            sandbox: "allow-scripts", style: "width:100%;height:420px;border:0;border-radius:14px;background:#fff;margin-top:10px;" });
          frame.srcdoc = r.data.preview_html;
          out.appendChild(frame);
          out.appendChild(el("p", { class: "muted",
            text: "Preview of your build's opening page, running sandboxed here. Download the ZIP to keep every file." }));
        } else if (verb === "Open" && run.url && /^https?:\/\//.test(run.url)
            && !/127\.0\.0\.1|localhost/.test(run.url)) {
          const link = el("a", { href: run.url, class: "primary open-build-link",
            text: "Open your build", target: "_blank", rel: "noopener" });
          out.appendChild(el("div", { class: "row-buttons", style: "margin-top:10px;" }, [link]));
        } else if (verb === "Open") {
          out.appendChild(el("p", { class: "muted",
            text: (r.data && r.data.preview_note)
              || "Extracted only — this bundle has no running preview to open. Download the ZIP to keep the files." }));
        }
        const detail = el("div", {});
        const safe = Object.assign({}, r.data);
        delete safe.preview_html;
        if (safe.run && /127\.0\.0\.1|localhost/.test(String(safe.run.url || ""))) {
          safe.run = Object.assign({}, safe.run); delete safe.run.url;
        }
        prettyJson(detail, safe);
        out.appendChild(detail);
      } else {
        // Plain verdict in the panel itself, not only a field note that
        // a re-render could wipe. The entered id stays put.
        showFieldError(root, prefix + "-bundle-error", plainError(r.error));
        out.appendChild(errorCard(r.error));
      }
    };
    if (saved && saved.r) show(saved.r, saved.verb || "Open", true);
    const needId = (verb) => {
      const message = "Paste the bundle id from your delivery first. Demo download and open need an active license.";
      remember({ verb: verb || "Open", r: { ok: false, error: { code: "bundle_id_required", message } } });
      showFieldError(root, prefix + "-bundle-error", message);
      clear(out);
      out.appendChild(el("p", { class: "muted", text: message }));
      input.focus();
    };
    const runAction = async (btn, verb, action) => {
      const id = input.value.trim();
      if (!id) return needId(verb);
      S.state.bundleDraft = id;
      showFieldError(root, prefix + "-bundle-error", "");
      clear(out);
      out.appendChild(el("p", { class: "muted", text: verb + " working…" }));
      btn.disabled = true;
      S.state.panelBusy = (S.get().panelBusy || 0) + 1;
      try {
        show(await action(id), verb);
      } catch (e) {
        show({ ok: false, error: { code: "network", message: String(e) } }, verb);
      } finally {
        S.state.panelBusy = Math.max(0, (S.get().panelBusy || 1) - 1);
        btn.disabled = false;
        if (!input.value.trim()) input.value = id;
      }
    };
    dl.onclick = () => runAction(dl, "Download", (id) => window.iDirectorActions.downloadBundle(id));
    op.onclick = () => runAction(op, "Open", (id) => window.iDirectorActions.openBundle(id));
    input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); op.click(); } };
  }

  function renderDecisions(root) {
    mount(root, "tpl-decisions");
    const st = S.get();
    const all = st.decisions || [];
    const pending = all.filter(d => d.status === "pending");
    const decided = all.filter(d => d.status !== "pending");
    root.querySelector("#decisions-badge").textContent = st.signedIn ? pending.length + " pending" : "sign in";
    const list = root.querySelector("#decisions-list");
    if (!st.signedIn) {
      list.appendChild(emptyState("Director",
        "Sign in as Director to see decisions waiting in the Approval Chair. Nothing ships without your OK."));
      const go = el("button", { class: "primary go-settings", text: "Open Settings to sign in" });
      go.onclick = () => goToView("settings");
      list.appendChild(el("li", { class: "empty-state" }, [go]));
      return;
    }
    if (!pending.length) {
      list.appendChild(emptyState("Director", "No pending decisions. When the team needs your OK, it waits here in the Approval Chair."));
    }
    for (const d of pending) list.appendChild(decisionItem(d));
    if (decided.length) {
      list.appendChild(el("li", {}, [el("strong", {
        text: "Decided — showing " + Math.min(20, decided.length) + " of " + decided.length + ", newest first" })]));
      for (const d of decided.slice(0, 20)) list.appendChild(decisionItem(d));
    }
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
    // Email, validation error, and verdict survive poll re-renders;
    // checkout never silently clears the field.
    email.value = S.get().checkoutEmail || "";
    email.oninput = () => { S.state.checkoutEmail = email.value; };
    email.onkeydown = (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); root.querySelector("#checkout-start").click(); }
    };
    const showCheckout = (panel, replay) => {
      if (!replay) S.state.checkoutPanel = panel;
      clear(coOut);
      if (panel.error) {
        showFieldError(root, "checkout-error", panel.error);
        coOut.appendChild(el("div", { class: "card", role: "alert" }, [
          avatarPortrait("Operator", "avatar-sm"),
          el("strong", { text: " Stopped: " }),
          el("span", { text: panel.error }),
        ]));
        // A verdict can still carry a working route (Stripe payment
        // link when backend checkout is unavailable): show both.
        if (panel.url) {
          coOut.appendChild(el("a", { href: panel.url, class: "primary", text: "Continue to secure checkout" }));
        }
      } else if (panel.url) {
        showFieldError(root, "checkout-error", "");
        coOut.appendChild(el("a", { href: panel.url, class: "primary", text: "Continue to secure checkout" }));
      }
    };
    if (S.get().checkoutPanel) showCheckout(S.get().checkoutPanel, true);
    root.querySelector("#checkout-start").onclick = async () => {
      const value = email.value.trim();
      S.state.checkoutEmail = email.value;
      if (!value) {
        showCheckout({ error: "Enter the email your license should be sent to — it cannot be empty." });
        email.focus();
        return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
        showCheckout({ error: "That email does not look complete. Check it — your license is sent to this address." });
        email.focus();
        return;
      }
      showFieldError(root, "checkout-error", "");
      clear(coOut);
      coOut.appendChild(el("p", { class: "muted", text: "Starting secure checkout…" }));
      const btn = root.querySelector("#checkout-start");
      btn.disabled = true;
      S.state.panelBusy = (S.get().panelBusy || 0) + 1;
      let r;
      try {
        r = await window.iDirectorActions.startCheckout(value);
      } catch (e) {
        r = { ok: false, error: { code: "network", message: String(e) } };
      } finally {
        S.state.panelBusy = Math.max(0, (S.get().panelBusy || 1) - 1);
        btn.disabled = false;
        if (!email.value.trim()) email.value = value;
      }
      if (r.ok && r.data && /^https:\/\//.test(r.data.url || "")) {
        showCheckout({ url: r.data.url });
      } else if (r.ok) {
        // A session without a secure page is a plain stop, never silence.
        showCheckout({ error: "Checkout did not return a secure payment page, so nothing was charged. Try again in a moment." });
      } else if (checkoutUnavailable(r.error)) {
        // Backend checkout unavailable: plain verdict plus the verified
        // Stripe payment link, so checkout still reaches Stripe and the
        // license key is emailed after checkout. Clear lastError so a
        // poll re-render does not append a contradictory stopped card
        // under the working link.
        S.state.lastError = null;
        showCheckout({ error: CHECKOUT_FALLBACK_VERDICT, url: CHECKOUT_FALLBACK_URL });
      } else {
        showCheckout({ error: plainError(r.error) });
      }
    };
    const lic = root.querySelector("#license-key-input");
    lic.type = "password";
    root.querySelector("#license-activate").onclick = async () => {
      if (!lic.value.trim()) { showFieldError(root, "license-error", "Paste your license key first — it arrived by email."); lic.focus(); return; }
      // Local structure check only: a malformed signed key gets its own
      // message here and is never sent onward, so it cannot come back
      // misreported as unreachable. No client-side activation fallback.
      const pastedKey = lic.value.trim();
      if (pastedKey.startsWith("IDIR1.")) {
        const parts = pastedKey.split(".");
        let problem = null;
        try {
          const dec = (seg) => {
            if (!/^[A-Za-z0-9_-]+$/.test(seg) || seg.length % 4 === 1) throw new Error("b64");
            const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
            let out = "", bits = 0, val = 0;
            for (const ch of seg) { val = (val << 6) | chars.indexOf(ch); bits += 6;
              if (bits >= 8) { bits -= 8; out += String.fromCharCode((val >> bits) & 255); } }
            return out;
          };
          if (parts.length !== 3) problem = "malformed";
          else {
            const payload = JSON.parse(dec(parts[1]));
            const b64chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
            const pmod = parts[1].length % 4;
            const plast = b64chars.indexOf(parts[1].charAt(parts[1].length - 1));
            if (!payload || typeof payload !== "object" || Array.isArray(payload)) problem = "malformed";
            else if (typeof payload.p !== "string" || typeof payload.e !== "string") problem = "malformed";
            else if (payload.p !== "idirector") problem = "wrong_product";
            else if (payload.e !== "studio-command") problem = "wrong_edition";
            else if (payload.term !== "perpetual" || ("exp" in payload)) problem = "malformed";
            // Issued-payload schema (idirector/license.py): kid/ref/n
            // present and well-formed; iat integer, not future (+5m skew).
            else if (typeof payload.kid !== "string" || !/^[A-Za-z0-9_-]{1,32}$/.test(payload.kid)) problem = "malformed";
            else if (typeof payload.ref !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(payload.ref)) problem = "malformed";
            else if (typeof payload.n !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(payload.n)) problem = "malformed";
            else if (!Number.isInteger(payload.iat) || payload.iat <= 0 ||
                     payload.iat > Math.floor(Date.now() / 1000) + 300) problem = "malformed";
            // Canonical base64url only: sig is exactly 43 chars (32 bytes)
            // with zero unused bits; same rule for the payload segment.
            else if (parts[2].length !== 43 || dec(parts[2]).length !== 32 ||
                     b64chars.indexOf(parts[2].charAt(42)) % 4 !== 0) problem = "malformed";
            else if ((pmod === 2 && plast % 16 !== 0) || (pmod === 3 && plast % 4 !== 0)) problem = "malformed";
          }
        } catch (e) { problem = "malformed"; }
        if (problem) {
          showFieldError(root, "license-error", problem === "wrong_product"
            ? "That is a valid key, but for a different product — not iDIRECTOR Studio & Command Edition. Check the key in your iDIRECTOR email and try again. Your key stays in the box."
            : problem === "wrong_edition"
            ? "That is a valid key, but for a different iDIRECTOR edition — not Studio & Command. Check the key in your iDIRECTOR email and try again. Your key stays in the box."
            : "That key starts like an iDIRECTOR signed key, but part of it is missing or damaged, so we did not check it. Paste the whole key from your license email, exactly as it arrived, and press Activate again. Your key stays in the box.");
          lic.focus(); return;
        }
      }
      showFieldError(root, "license-error", "");
      let r;
      try {
        r = await window.iDirectorActions.activateLicense(lic.value.trim());
      } catch (e) {
        r = { ok: false, error: { code: "unreachable" } };
      }
      if (r.ok && r.data && r.data.edition === "studio-command" && r.data.term === "perpetual") {
        lic.value = ""; // cleared only on success; recoverable errors keep the key
        renderSettings(root);
      } else if (r.ok && r.data && typeof r.data.edition === "string" && r.data.edition !== "studio-command") {
        // Server said ok for a DIFFERENT edition: keep the key, name it.
        showFieldError(root, "license-error",
          "That is a valid key, but for a different iDIRECTOR edition — not Studio & Command. Check the key in your iDIRECTOR email and try again. Your key stays in the box.");
        lic.focus();
      } else if (r.ok) {
        // Incomplete verdict (edition/term missing or term not perpetual):
        // key was not properly checked and has not been refused.
        showFieldError(root, "license-error",
          "We could not check your key just now — license checking is unavailable, so your key was not checked and has not been refused. Your key stays in the box — wait a few minutes and press Activate again. If this device was already Licensed, it stays Licensed.");
        lic.focus();
      } else {
        const code = (r.error && r.error.code) || "";
        const messages = {
          malformed_signed: "That key starts like an iDIRECTOR signed key, but part of it is missing or damaged, so we did not check it. Paste the whole key from your license email, exactly as it arrived, and press Activate again. Your key stays in the box.",
          server_not_configured: "We could not check your key just now — license checking is unavailable, so your key was not checked and has not been refused. Your key stays in the box — wait a few minutes and press Activate again. If this device was already Licensed, it stays Licensed.",
          rate_limited: "Too many license checks from this connection. Wait a few minutes and press Activate again — your key stays in the box and has not been refused.",
          legacy_unknown: "We could not find that older key in our issued-key records. Paste it exactly as emailed, or email licenses@getidirector.com and we will reissue your key. Do not buy again.",
          malformed: "That key does not look complete. Paste the whole key from your license email and try again — your key is still in the box.",
          tampered: "That key does not verify — it may have been copied incompletely or changed. Paste the complete key exactly as it arrived in your email and try again. Your key stays in the box.",
          wrong_product: "That is a valid key, but for a different product — not iDIRECTOR Studio & Command Edition. Check the key in your iDIRECTOR email and try again. Your key stays in the box.",
          wrong_edition: "That is a valid key, but for a different iDIRECTOR edition — not Studio & Command. Check the key in your iDIRECTOR email and try again. Your key stays in the box.",
          revoked: "That license key has been revoked and cannot activate iDIRECTOR. If you bought the Studio & Command Edition, email licenses@getidirector.com from your order email and we will sort it out. Your key stays in the box so you can compare it.",
          legacy: "That earlier IDR key is past the 12-month transition window, so it can no longer activate iDIRECTOR by itself. Your purchase has not expired — email licenses@getidirector.com for your signed replacement key. You do not need to buy again.",
          legacy_past_window: "That earlier IDR key is past the 12-month transition window, so it can no longer activate iDIRECTOR by itself. Your purchase has not expired — email licenses@getidirector.com for your signed replacement key. You do not need to buy again.",
          unreachable: "We could not reach the license server, so your key was not checked and has not been refused. Your key stays in the box — check your connection and press Activate again. If this device was already Licensed, it stays Licensed while offline.",
          network: "We could not reach the license server, so your key was not checked and has not been refused. Your key stays in the box — check your connection and press Activate again. If this device was already Licensed, it stays Licensed while offline.",
        };
        showFieldError(root, "license-error",
          messages[code] || (r.error && r.error.message) ||
          "That key was not accepted. Paste the complete key exactly as it arrived in your email and try again. Your key stays in the box.");
        lic.focus();
      }
    };
    const licState = root.querySelector("#license-state");
    licState.textContent = st.license && !st.license.demo ? "Licensed — Studio & Command Edition. Your perpetual license is active: unlimited dispatches, full team, approvals, every export format. No expiry, no subscription." : "Demo: download and open need an active license.";
    wireBundlePanel(root, "settings");
  }

  function renderAgentFS(root) {
    mount(root, "tpl-agentfs");
    const body = root.querySelector("#agentfs-body");
    const seats = (window.iDirectorLeadership || []).concat(window.iDirectorRoster || [])
      .map(s => s.name).filter(n => n !== "Director");
    const sel = root.querySelector("#agentfs-seat-select") || el("select", {});
    for (const s of seats) sel.appendChild(el("option", { value: s, text: s }));
    sel.value = seats.includes(S.get().agentfsSeat) ? S.get().agentfsSeat : (seats[0] || "");
    let requestToken = 0;
    const load = async () => {
      const token = ++requestToken;
      const seat = sel.value;
      S.set({ agentfsSeat: seat });
      clear(body);
      body.appendChild(el("div", { class: "verdict-line" }, [
        avatarPortrait(seat, "avatar-md"),
        el("strong", { text: seat + "'s files" }),
        el("span", { class: "muted", text: SEAT_BRAINS[seat] || "" }),
      ]));
      if (!api.hasSession || !api.hasSession()) {
        body.appendChild(el("p", { class: "muted",
          text: "Sign in as Director to see teammate files. Each teammate keeps their own files, seat by seat." }));
        const go = el("button", { class: "primary go-settings", text: "Open Settings to sign in" });
        go.onclick = () => goToView("settings");
        body.appendChild(go);
        return;
      }
      body.appendChild(el("p", { class: "muted", text: "Loading " + seat + "'s files…" }));
      const r = await api.agentfs(seat);
      if (token !== requestToken) return; // stale response, newer seat chosen
      clear(body);
      body.appendChild(el("div", { class: "verdict-line" }, [
        avatarPortrait(seat, "avatar-md"),
        el("strong", { text: seat + "'s files" }),
      ]));
      if (!r.ok) {
        const err = r.error || {};
        const absent = err.code === "network" || err.code === "bad_response"
          || err.status === 404 || err.status === 405 || err.status === 501;
        body.appendChild(errorCard(absent ? { code: "agentfs_not_connected" } : err));
        return;
      }
      const files = r.data && (r.data.files || r.data.entries);
      if (!Array.isArray(files)) {
        // A malformed answer is a plain stop, never dressed up as
        // "no files yet" (that would hide lost work).
        body.appendChild(errorCard({ code: "agentfs_shape" }));
        return;
      }
      if (!files.length) {
        const ul = el("ul", { class: "list" });
        ul.appendChild(emptyState(seat, seat + " has no files yet. Delivered work lands here."));
        body.appendChild(ul);
        return;
      }
      body.appendChild(el("p", { class: "muted", text: files.length + " file(s). Tap a file to preview it." }));
      const preview = el("div", { class: "card file-preview", hidden: true });
      for (const f of files) {
        const isObj = f && typeof f === "object";
        const path = isObj ? (f.path || f.name || "file") : String(f);
        const content = isObj && typeof f.content === "string" ? f.content : "";
        const bytes = isObj && f.size ? f.size : content.length;
        const size = bytes ? Math.max(1, Math.round(bytes / 1024)) + " KB" : "";
        const row = el("button", { class: "file-row file-open" }, [
          el("strong", { text: path }),
          el("span", { class: "fsize", text: size }),
        ]);
        row.onclick = () => {
          clear(preview);
          preview.hidden = false;
          preview.appendChild(el("strong", { text: path }));
          preview.appendChild(el("pre", { class: "terminal",
            text: content ? content.slice(0, 20000) : "No preview text for this file." }));
          preview.scrollIntoView({ behavior: "smooth", block: "nearest" });
        };
        body.appendChild(row);
      }
      body.appendChild(preview);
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
