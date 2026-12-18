// Reusable DOM components. No secret rendering. No price labels.
(function () {
  "use strict";

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "html") node.innerHTML = v;
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
        else if (v === true) node.setAttribute(k, "");
        else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, v);
      }
    }
    if (Array.isArray(children)) {
      for (const c of children) {
        if (c === null || c === undefined) continue;
        node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      }
    } else if (typeof children === "string") {
      node.textContent = children;
    }
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }


  // Inline SVG avatar portraits (Everest/tool): no external assets, no secrets.
  // Director is generic. Distinct palette/hair/accessory per seat so the team
  // reads as people first, before any label.
  const AVATAR_STYLE = {
    Director:  { bg: "#2b4c7e", skin: "#f2c9a4", hair: "#3a2a1c", shirt: "#ffb454", hairStyle: "short", accessory: "none" },
    Assistant: { bg: "#5b3a8e", skin: "#c68863", hair: "#17121f", shirt: "#7be0c1", hairStyle: "bun", accessory: "headset" },
    Operator:  { bg: "#14532d", skin: "#8d5a3b", hair: "#0f0f0f", shirt: "#4ea1ff", hairStyle: "crop", accessory: "glasses" },
    Elias:  { bg: "#274156", skin: "#e8b48c", hair: "#4a3220", shirt: "#4ea1ff", hairStyle: "short", accessory: "glasses" },
    Clara:  { bg: "#6d2b4f", skin: "#f6d2b3", hair: "#7a3b12", shirt: "#ff8fb2", hairStyle: "long", accessory: "none" },
    Marcus: { bg: "#3d3d5c", skin: "#7c4a2d", hair: "#111111", shirt: "#ffd166", hairStyle: "crop", accessory: "none" },
    Finn:   { bg: "#1f5f5b", skin: "#f2c9a4", hair: "#b3541e", shirt: "#7be0c1", hairStyle: "messy", accessory: "cap" },
    Soren:  { bg: "#44546a", skin: "#eec39f", hair: "#d9d9d9", shirt: "#9db2ce", hairStyle: "short", accessory: "glasses" },
    Priya:  { bg: "#7a3b2e", skin: "#a96a44", hair: "#1c1210", shirt: "#ffb454", hairStyle: "long", accessory: "none" },
    Owen:   { bg: "#556b2f", skin: "#f0c8a0", hair: "#5c4326", shirt: "#cfe08a", hairStyle: "messy", accessory: "none" },
    Tessa:  { bg: "#8e5b3a", skin: "#6e452a", hair: "#120d0b", shirt: "#f4a261", hairStyle: "bun", accessory: "glasses" },
    Maya:   { bg: "#274e13", skin: "#b07a52", hair: "#20140e", shirt: "#a7d97c", hairStyle: "long", accessory: "headset" },
    Zoe:    { bg: "#4a235a", skin: "#e8b48c", hair: "#232323", shirt: "#c39bd3", hairStyle: "crop", accessory: "none" },
    Devon:  { bg: "#7e5109", skin: "#8d5a3b", hair: "#0d0d0d", shirt: "#f9e79f", hairStyle: "short", accessory: "glasses" },
    Ivy:    { bg: "#145a32", skin: "#f6d2b3", hair: "#2e6b34", shirt: "#82e0aa", hairStyle: "long", accessory: "none" },
    Leo:    { bg: "#6e2c00", skin: "#c68863", hair: "#2b1a10", shirt: "#f0b27a", hairStyle: "messy", accessory: "cap" },
    Aria:   { bg: "#1a5276", skin: "#f2c9a4", hair: "#6c3483", shirt: "#aed6f1", hairStyle: "bun", accessory: "none" },
    Nova:   { bg: "#283747", skin: "#a96a44", hair: "#1b4f72", shirt: "#d6eaf8", hairStyle: "crop", accessory: "headset" },
  };
  const LEADERSHIP = [
    { name: "Director", role: "Directs the team in plain words", skills: ["intent", "decisions", "approval"], brain: "You decide" },
    { name: "Assistant", role: "Translates intent and flags unknowns", skills: ["translation", "clarifying", "plain English"], brain: "Nemotron 3.5 Super VL, then Nemotron Lightning, then Gemini" },
    { name: "Operator", role: "Distributes work and aggregates proof", skills: ["dispatch", "aggregation", "gates"], brain: "Nemotron 3.5 Super VL, then Nemotron Ultra, then Gemini" },
  ];

  function escapeXml(v) {
    return String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  }

  function avatarSvg(name) {
    const st = AVATAR_STYLE[name] || AVATAR_STYLE.Director;
    const label = escapeXml(name || "Director");
    let hair = "";
    if (st.hairStyle === "long") hair = `<path d="M28 78 V46 a22 22 0 0 1 44 0 V78 h-10 V50 a12 12 0 0 0 -24 0 V78 Z" fill="${st.hair}"/>`;
    else if (st.hairStyle === "bun") hair = `<circle cx="50" cy="24" r="9" fill="${st.hair}"/><path d="M30 48 a20 20 0 0 1 40 0 l-4 -2 a16 13 0 0 0 -32 0 Z" fill="${st.hair}"/>`;
    else if (st.hairStyle === "messy") hair = `<path d="M30 46 l4 -12 7 6 6 -10 7 8 8 -6 4 12 a20 16 0 0 0 -36 2 Z" fill="${st.hair}"/>`;
    else if (st.hairStyle === "crop") hair = `<path d="M31 44 a19 17 0 0 1 38 0 l-3 -3 a16 12 0 0 0 -32 0 Z" fill="${st.hair}"/>`;
    else hair = `<path d="M29 47 a21 19 0 0 1 42 0 l-5 -4 a16 13 0 0 0 -32 0 Z" fill="${st.hair}"/>`;
    let accessory = "";
    if (st.accessory === "glasses") accessory = `<g fill="none" stroke="#17202a" stroke-width="2.4"><circle cx="41" cy="54" r="6.5"/><circle cx="59" cy="54" r="6.5"/><path d="M47.5 54 h5"/></g>`;
    else if (st.accessory === "headset") accessory = `<path d="M29 54 a21 21 0 0 1 42 0" fill="none" stroke="#17202a" stroke-width="3.4"/><rect x="25" y="52" width="7" height="12" rx="3" fill="#17202a"/><path d="M29 64 q4 8 14 8" fill="none" stroke="#17202a" stroke-width="2.6"/><circle cx="45" cy="72" r="2.6" fill="#17202a"/>`;
    else if (st.accessory === "cap") accessory = `<path d="M29 42 a21 15 0 0 1 42 0 Z" fill="${st.shirt}"/><rect x="24" y="41" width="52" height="5" rx="2.5" fill="#17202a" opacity="0.55"/>`;
    return `<svg class="avatar-svg" viewBox="0 0 100 100" role="img" aria-label="${label} avatar" focusable="false">`
      + `<title>${label}</title>`
      + `<rect width="100" height="100" rx="18" fill="${st.bg}"/>`
      + `<circle cx="50" cy="46" r="34" fill="#ffffff" opacity="0.14"/>`
      + `<path d="M18 100 q4 -24 32 -24 q28 0 32 24 Z" fill="${st.shirt}"/>`
      + `<rect x="44" y="66" width="12" height="14" rx="5" fill="${st.skin}"/>`
      + `<ellipse cx="50" cy="52" rx="19" ry="21" fill="${st.skin}"/>`
      + hair
      + `<circle cx="42" cy="54" r="2.1" fill="#17202a"/><circle cx="58" cy="54" r="2.1" fill="#17202a"/>`
      + `<path d="M43 65 q7 6 14 0" fill="none" stroke="#17202a" stroke-width="2.4" stroke-linecap="round"/>`
      + `<circle cx="36" cy="62" r="3" fill="#ff9d9d" opacity="0.45"/><circle cx="64" cy="62" r="3" fill="#ff9d9d" opacity="0.45"/>`
      + accessory
      + `</svg>`;
  }

  // Real Pixar portraits for the hero cast (golden assets, relative paths).
  const PIXAR_PORTRAIT = {
    Director: "/web/assets/avatar-director-pixar-v3.jpg",
    Assistant: "/web/assets/avatar-assistant-pixar-v3.jpg",
    Operator: "/web/assets/avatar-operator-pixar-v3.jpg",
    Maya: "/web/assets/avatar-maya-pixar-v3.jpg",
    Finn: "/web/assets/avatar-finn-pixar-v3.jpg",
    Devon: "/web/assets/avatar-devon-pixar-v3.jpg",
    Elias: "/assets/avatar-elias-pixar-v4.jpg?v=20261218-pixar4",
    Clara: "/assets/avatar-clara-pixar-v4.jpg?v=20261218-pixar4",
    Marcus: "/assets/avatar-marcus-pixar-v4.jpg?v=20261218-pixar4",
    Soren: "/assets/avatar-soren-pixar-v4.jpg?v=20261218-pixar4",
    Priya: "/assets/avatar-priya-pixar-v4.jpg?v=20261218-pixar4",
    Owen: "/assets/avatar-owen-pixar-v4.jpg?v=20261218-pixar4",
    Tessa: "/assets/avatar-tessa-pixar-v4.jpg?v=20261218-pixar4",
    Zoe: "/assets/avatar-zoe-pixar-v4.jpg?v=20261218-pixar4",
    Ivy: "/assets/avatar-ivy-pixar-v4.jpg?v=20261218-pixar4",
    Leo: "/assets/avatar-leo-pixar-v4.jpg?v=20261218-pixar4",
    Aria: "/assets/avatar-aria-pixar-v4.jpg?v=20261218-pixar4",
    Nova: "/assets/avatar-nova-pixar-v4.jpg?v=20261218-pixar4",
  };

  function avatarPortrait(name, sizeClass) {
    const wrap = el("span", { class: "avatar-portrait " + (sizeClass || "avatar-md") });
    const src = PIXAR_PORTRAIT[name];
    if (src) {
      const img = el("img", { src, alt: (name || "Director") + ", your iDIRECTOR teammate", loading: "eager", width: 640, height: 640, decoding: "async" });
      img.onerror = () => { wrap.innerHTML = avatarSvg(name); };
      wrap.appendChild(img);
    } else {
      wrap.innerHTML = avatarSvg(name);
    }
    return wrap;
  }

  // Name above the head, never over the face.
  function nameplate(name) {
    return el("span", { class: "nameplate", text: name || "Director" });
  }

  function emptyState(name, message) {
    const src = PIXAR_PORTRAIT[name] || PIXAR_PORTRAIT.Assistant;
    const img = el("img", { src, alt: (name || "Assistant") + ", your iDIRECTOR teammate", loading: "eager", width: 640, height: 640, decoding: "async" });
    img.onerror = () => { img.replaceWith(avatarPortrait(name, "avatar-lg")); };
    return el("li", { class: "empty-state" }, [
      nameplate(name),
      img,
      el("p", { text: message }),
    ]);
  }

  const PLAIN_STATUS = { queued: "Queued", claimed: "Working", working: "Working",
    submitted: "Checking", verifying: "Checking", blocked: "Blocked", failed: "Blocked",
    rejected: "Rejected", done: "Done", approved: "Approved", completed: "Done",
    pending: "Waiting for you", pass: "PASS", fail: "FAIL" };
  function statusBadge(status) {
    const raw = String(status || "UNRUN");
    const cls = "status-" + raw;
    return el("span", { class: cls, text: PLAIN_STATUS[raw.toLowerCase()] || raw });
  }

  function plainError(error) {
    if (!error) return "Something stopped that step. Nothing was charged or lost.";
    const status = error.status || (error.details && error.details.status);
    const msg = String(error.message || "");
    if (error.code === "agentfs_not_connected") return "Teammate files from the hosted studio are not connected on this address yet — that connection is optional here, and nothing was lost. This view cannot check the copy saved in this browser, so it is not claiming those files are saving.";
    if (error.code === "agentfs_shape") return "Those teammate files did not come back in a readable shape, so nothing was shown as empty. Your work is not lost — try again.";
    if (error.code === "network") return "The studio backend is not answering. Your work is safe — check the connection and try again.";
    // Non-JSON answer (static hosting, e.g. POST -> 405) or a bare 405:
    // the Python backend is not running on this address. Say so plainly
    // for Open and checkout alike; never show bad_response/405 raw.
    if (error.code === "bad_response" || status === 405 || status === 501) {
      return "That part of the studio is not open on this address yet — the hosted iDIRECTOR backend is not answering here, so checkout and bundle open cannot run from this page yet. Nothing was charged and no work is lost.";
    }
    if (error.code === "bundle_id_required" || msg === "bundle_id_required") {
      return "Paste the bundle id from your delivery first, then tap Open bundle.";
    }
    if (/bundle rejected|tamper|manifest_sha256|fingerprint mismatch/i.test(msg)) {
      return "That bundle did not pass its safety check, so it was not opened. Nothing was lost — ask the team to deliver it again.";
    }
    if (/valid email|email.*required/i.test(msg)) {
      return "Enter a valid email — the address your license should be sent to.";
    }
    if (/not configured|missing:/i.test(msg)) {
      return "Checkout is not open yet — its configuration is not filled inside iDIRECTOR. Nothing was charged.";
    }
    if (status === 401 || status === 403) return "Sign in as Director first (Settings), then try again.";
    if (status === 404) return "That was not found. Check the id and try again.";
    if (status === 409) return "That step is blocked until its configuration is filled inside iDIRECTOR. Nothing was charged.";
    if (/load failed|failed to fetch|networkerror|daemon|unhealthy/i.test(msg)) {
      return "The studio backend is not answering. Your work is safe in this browser — check the connection and try again.";
    }
    if (/checkout|stripe|payment/i.test(msg)) {
      return "Checkout could not start, so nothing was charged. Try again in a moment.";
    }
    if (/seat|agentfs|unsafe|path/i.test(msg)) {
      return "Those teammate files could not be opened that way. Nothing was lost — pick a teammate and try again.";
    }
    // Only sentences already written for the buyer pass through; every
    // other backend/machine message becomes one plain verdict. Raw
    // codes, paths, env labels, and exception text never render.
    if (/^(Enter|That email|Those teammate files|Sign in|Paste|Checkout is|That bundle|That key|Demo|Nothing|Your|The studio backend is not answering)/.test(msg)
        && !/env\.|idempotency|sqlite|\/home\/|HTTP \d|_[a-z]+:/i.test(msg)) return msg;
    return "Something stopped that step. Nothing was charged or lost.";
  }

  function errorCard(error) {
    // Plain words only. Raw error details / codes / JSON never render.
    if (!error) return null;
    return el("div", { class: "card", role: "alert" }, [
      avatarPortrait("Operator", "avatar-sm"),
      el("strong", { text: error.code === "agentfs_not_connected" ? " Not connected (optional): " : " Stopped: " }),
      el("span", { text: plainError(error) }),
    ]);
  }

  function taskList(tasks) {
    if (!tasks || !tasks.length) return el("p", { class: "muted", text: "No tasks." });
    const ul = el("ul", { class: "list" });
    for (const t of tasks) {
      ul.appendChild(el("li", {}, [
        el("strong", { text: t.title || t.id }),
        el("span", { class: "muted", text: ` — ${t.owner} → verifier ${t.verifier} ` }),
        statusBadge(t.status),
      ]));
    }
    return ul;
  }

  function decisionItem(d) {
    const li = el("li", {}, [
      el("div", { class: "verdict-line" }, [
        avatarPortrait("Director", "avatar-sm"),
        el("strong", { text: d.title || "Decision" }),
        statusBadge(d.status),
      ]),
      el("div", { class: "muted", text: d.description || "" }),
    ]);
    // Evidence on screen before the Director approves — never blind.
    const ev = Array.isArray(d.evidence) ? (d.evidence[0] || "") : d.evidence;
    const evText = typeof ev === "string" ? ev
      : ev && typeof ev === "object"
        ? [ev.verdict, ev.score != null ? "score " + ev.score + "/100" : "",
           ev.works ? "Works: " + ev.works : "", ev.improve ? "Improve: " + ev.improve : "",
           ev.summary || ""].filter(Boolean).join(" · ")
        : "";
    if (evText) li.appendChild(el("div", { class: "decision-evidence" }, [
      el("strong", { text: "Evidence: " }), el("span", { text: evText }),
    ]));
    else if (d.status === "pending") li.appendChild(el("div", { class: "decision-evidence" }, [
      el("strong", { text: "Evidence: " }),
      el("span", { text: "none recorded — approving would be blind, so Approve is disabled." }),
    ]));
    const fmtWhen = (v) => { const w = v ? new Date(v) : null;
      return (w && !isNaN(w)) ? w.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""; };
    if (d.status === "pending") {
      const w = fmtWhen(d.created_at);
      if (w) li.appendChild(el("div", { class: "muted", text: "Waiting since " + w }));
    } else {
      const w = fmtWhen(d.decided_at);
      li.appendChild(el("div", { class: "muted",
        text: "Decided" + (w ? " " + w : "") + (d.decided_by ? " by " + d.decided_by : "") }));
    }
    if (d.status === "pending") {
      const note = el("p", { class: "field-error", role: "alert" });
      const approveBtn = el("button", { class: "primary", text: "Approve" });
      if (!evText) { approveBtn.disabled = true; approveBtn.title = "No evidence recorded"; }
      const denyBtn = el("button", { text: "Deny" });
      const act = async (label) => {
        approveBtn.disabled = true; denyBtn.disabled = true;
        approveBtn.textContent = label === "Approve" ? "Working…" : "Approve";
        denyBtn.textContent = label === "Deny" ? "Working…" : "Deny";
        await (label === "Approve" ? window.iDirectorActions.approveDecision(d.id)
          : window.iDirectorActions.denyDecision(d.id));
        const err = window.iDirectorState.get().lastError;
        if (err) {
          note.textContent = plainError(err);
          note.classList.add("show");
          approveBtn.disabled = false; denyBtn.disabled = false;
          approveBtn.textContent = "Approve"; denyBtn.textContent = "Deny";
        }
      };
      approveBtn.onclick = () => act("Approve");
      denyBtn.onclick = () => act("Deny");
      li.appendChild(el("div", { class: "row-buttons", style: "margin-top:10px;" }, [approveBtn, denyBtn]));
      li.appendChild(note);
    }
    return li;
  }

  function reviewItem(r) {
    const pct = r.total ? Math.round((100 * r.passed) / r.total) : 0;
    const verdict = String(r.verdict || "").toLowerCase();
    const label = verdict.includes("approv") || verdict === "pass" ? "PASS"
      : verdict.includes("reject") || verdict === "fail" ? "FAIL" : "BLOCKED";
    return el("li", {}, [
      el("div", { class: "verdict-line" }, [
        avatarPortrait("Devon", "avatar-sm"),
        el("strong", { text: "Devon graded: " }),
        statusBadge(label),
        el("span", { class: "score-chip", text: pct + " / 100" }),
        el("span", { class: "muted", text: `${r.passed} of ${r.total} checks passed, verified by ${r.verifier}` }),
      ]),
      r.works ? el("div", {}, [el("strong", { text: "Works: " }), el("span", { text: r.works })]) : null,
      r.improve ? el("div", {}, [el("strong", { text: "Improve: " }), el("span", { text: r.improve })]) : null,
    ]);
  }

  function seatCard(s) {
    return el("div", { class: "seat" }, [
      nameplate(s.name),
      avatarPortrait(s.name, "avatar-lg"),
      el("div", { class: "role", text: s.role }),
      el("div", { class: "skills", text: (s.skills || []).join(", ") }),
      s.brain ? el("div", { class: "brain-label", text: "Brain: " + s.brain }) : null,
    ]);
  }

  window.iDirectorComponents = { el, clear, statusBadge, errorCard, plainError, taskList, decisionItem, reviewItem, seatCard, avatarSvg, avatarPortrait, nameplate, emptyState, PIXAR_PORTRAIT, AVATAR_STYLE, LEADERSHIP };
})();
