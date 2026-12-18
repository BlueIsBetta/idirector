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
    { name: "Director", role: "Directs the team in plain words", skills: ["intent", "decisions", "approval"] },
    { name: "Assistant", role: "Translates intent and flags unknowns", skills: ["translation", "clarifying", "plain English"] },
    { name: "Operator", role: "Distributes work and aggregates proof", skills: ["dispatch", "aggregation", "gates"] },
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

  function avatarPortrait(name, sizeClass) {
    const wrap = el("span", { class: "avatar-portrait " + (sizeClass || "avatar-md") });
    wrap.innerHTML = avatarSvg(name);
    return wrap;
  }

  function statusBadge(status) {
    const cls = "status-" + String(status || "UNRUN");
    return el("span", { class: cls, text: String(status || "UNRUN") });
  }

  function errorCard(error) {
    if (!error) return null;
    const code = error.code || "error";
    const msg = error.message || "";
    const details = error.details ? JSON.stringify(error.details, null, 2) : "";
    return el("div", { class: "card", style: "border-color: var(--warn);" }, [
      el("strong", { text: `Error (${code}): ` }),
      el("span", { text: msg }),
      details ? el("pre", { text: details }) : null,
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
      el("strong", { text: d.title }),
      el("div", { class: "muted", text: d.description || "" }),
      el("div", { class: "muted", text: `status: ${d.status}` }),
    ]);
    if (d.status === "pending") {
      const approveBtn = el("button", { class: "primary", text: "Approve",
        onclick: () => window.iDirectorActions.approveDecision(d.id) });
      const denyBtn = el("button", { text: "Deny",
        onclick: () => window.iDirectorActions.denyDecision(d.id) });
      li.appendChild(el("div", { style: "display:flex; gap:6px; margin-top:6px;" }, [approveBtn, denyBtn]));
    }
    return li;
  }

  function reviewItem(r) {
    return el("li", {}, [
      el("strong", { text: `${r.verdict} ` }),
      el("span", { class: "muted", text: `score ${r.score.toFixed(2)} (${r.passed}/${r.total}) by ${r.verifier}` }),
    ]);
  }

  function seatCard(s) {
    return el("div", { class: "seat" }, [
      avatarPortrait(s.name, "avatar-lg"),
      el("div", { class: "name", text: s.name }),
      el("div", { class: "role", text: s.role }),
      el("div", { class: "skills", text: (s.skills || []).join(", ") }),
    ]);
  }

  window.iDirectorComponents = { el, clear, statusBadge, errorCard, taskList, decisionItem, reviewItem, seatCard, avatarSvg, avatarPortrait, AVATAR_STYLE, LEADERSHIP };
})();
