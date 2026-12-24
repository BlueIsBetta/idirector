// FILE: web/js/app.test.js
// node:test frontend contract test. Python tests do not require Node.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const WEB_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function read(p) {
  return fs.readFileSync(path.join(WEB_ROOT, p), "utf8");
}

// Buyer-facing web assets are HTML/CSS/JS that ship to the Director/buyer.
// Test files (*.test.js) are not buyer-facing and are excluded from price-label scans.
function buyerAssets() {
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(html|css|js)$/.test(entry.name) && !entry.name.endsWith(".test.js")) {
        files.push(full);
      }
    }
  }
  walk(WEB_ROOT);
  return files;
}

test("index.html exists and has required ids", () => {
  const html = read("index.html");
  const required = [
    "tab-surface", "surface-director-input", "surface-send",
    "tab-office", "col-queued", "col-working", "col-blocked", "col-done",
    "tab-chat", "chat-messages", "chat-input",
    "tab-team", "team-roster-grid",
    "tab-reviews", "reviews-list",
    "tab-brain", "brain-provider-select",
    "tab-memory", "shared-memory-textarea",
    "tab-operator", "op-director-input", "op-approval-queue",
    "tab-project", "project-feed",
    "tab-decisions", "decisions-list",
    "tab-settings", "tab-agentfs", "agentfs-body",
    "device-modal", "btn-view-computer", "btn-view-phone",
  ];
  for (const id of required) {
    assert.ok(html.includes(`id="${id}"`), `missing id: ${id}`);
  }
});

test("checkout disclosure carries perpetual terms; Studio screen has no price labels", () => {
  const files = buyerAssets();
  assert.ok(files.length > 0, "no buyer-facing web assets scanned");
  const disclosure = "One-time perpetual license.</strong> No expiry, no subscription";
  let disclosures = 0;
  for (const f of files) {
    let content = fs.readFileSync(f, "utf8");
    if (content.includes(disclosure) || content.includes("Perpetual license: no expiry, no subscription")) disclosures += 1;
    content = content.split("$29 one time, perpetual founding license, no subscription").join("");
    content = content.split("$14.99 one time, perpetual license, no subscription").join("");
    content = content.split("$14.99 — one time.</strong> Perpetual license: no expiry, no subscription").join("");
    if (f.endsWith("views.js")) continue; // checkout fallback may name the Stripe amount
    assert.ok(!/\$\s?\d/.test(content), `price label outside checkout disclosure in ${f}`);
    assert.ok(!content.includes("14.99"), `price label outside checkout disclosure in ${f}`);
    assert.ok(!content.includes("$29"), `price label outside checkout disclosure in ${f}`);
  }
  assert.ok(disclosures >= 1, "web-shell checkout perpetual disclosure missing");
  const views = read("js/views.js");
  assert.ok(views.includes("licenses@getidirector.com after checkout"), "fallback verdict license email disclosure missing");
  assert.ok(views.includes('nvidia: "NVIDIA brain"'), "plain NVIDIA fallback label missing");
  assert.ok(views.includes('gemini: "Gemini backup"'), "plain Gemini fallback label missing");
  assert.ok(!views.includes('k + ": "'), "raw provider key rendered in fallback status");
});

test("api.js exposes fetch envelope and all api paths", () => {
  const api = read("js/api.js");
  for (const p of ["/api/health", "/api/state", "/api/projects", "/api/tasks",
                   "/api/decisions", "/api/reviews", "/api/memory",
                   "/api/agentfs", "/api/bundles", "/api/gates", "/api/license", "/api/events"]) {
    assert.ok(api.includes(p), `api path missing: ${p}`);
  }
});

test("views.js wires all 17 views", () => {
  const views = read("js/views.js");
  const expected = ["surface", "office", "chat", "team", "reviews", "recurring",
                    "brain", "memory", "channels", "activity", "model", "operator",
                    "project", "decisions", "settings", "agentfs", "device"];
  for (const v of expected) {
    assert.ok(views.includes(v + ":"), `view not wired: ${v}`);
  }
});

test("no secret values rendered in client code", () => {
  for (const f of ["js/views.js", "js/app.js", "js/components.js", "js/api.js"]) {
    const content = read(f);
    assert.ok(!content.includes("sk-"), `secret-like in ${f}`);
    assert.ok(!content.includes("nvapi-"), `secret-like in ${f}`);
  }
});

test("director label is generic Director in demo", () => {
  const html = read("index.html");
  assert.ok(html.includes('id="director-label"'));
  const app = read("js/app.js");
  assert.ok(app.includes('"Director"'));
});

test("css files present", () => {
  assert.ok(fs.existsSync(path.join(WEB_ROOT, "css", "app.css")));
  assert.ok(fs.existsSync(path.join(WEB_ROOT, "css", "theme.css")));
});
test("avatars-first: inline SVG portraits for leadership and all 15 builders", () => {
  const components = read("js/components.js");
  const names = ["Director", "Assistant", "Operator",
    "Elias", "Clara", "Marcus", "Finn", "Soren", "Priya", "Owen", "Tessa",
    "Maya", "Zoe", "Devon", "Ivy", "Leo", "Aria", "Nova"];
  for (const n of names) assert.ok(components.includes(n + ":"), `avatar missing: ${n}`);
  assert.ok(components.includes("avatarSvg"));
  assert.ok(components.includes("avatarPortrait(s.name"), "seatCard must show avatar first");
  assert.ok(components.includes("<svg"), "avatars must be inline SVG");
  assert.ok(!/https?:\/\//.test(components), "no external avatar assets");
  const views = read("js/views.js");
  assert.ok(views.includes("team-leadership-grid"), "team view shows leadership avatars");
  assert.ok(views.includes("avatarPortrait(seat.name"), "chat view shows seat avatars");
  assert.ok(views.includes('avatarPortrait("Director"'), "chat shows generic Director avatar");
});

test("auth session, checkout, bundle download/open wired with CSRF", () => {
  const api = read("js/api.js");
  for (const needle of ["/api/auth/session", "X-Director-Bootstrap", "X-CSRF-Token",
                        "Authorization", "/api/checkout/sessions", "downloadBundle",
                        "/download", "/open", "sessionStorage", "createSession",
                        "startCheckout", "hasSession"]) {
    assert.ok(api.includes(needle), `api wiring missing: ${needle}`);
  }
  const app = read("js/app.js");
  for (const needle of ["signIn", "startCheckout", "downloadBundle", "openBundle", "activateLicense"]) {
    assert.ok(app.includes(needle), `app action missing: ${needle}`);
  }
  const html = read("index.html");
  for (const id of ["tab-device", "team-leadership-grid", "auth-bootstrap-input",
                    "auth-sign-in", "checkout-email-input", "checkout-start",
                    "license-key-input", "license-activate",
                    "project-bundle-id-input", "project-bundle-download", "project-bundle-open",
                    "settings-bundle-id-input", "settings-bundle-download", "settings-bundle-open"]) {
    assert.ok(html.includes(`id="${id}"`), `missing id: ${id}`);
  }
  assert.ok(html.includes('data-view="device"'), "device view must be reachable by tab");
});
// END FILE: web/js/app.test.js
import vm from "node:vm";
test("plainError: backend-absent 405/bad_response is plain, never raw code", () => {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(read("js/components.js"), sandbox);
  const plainError = sandbox.window.iDirectorComponents.plainError;
  for (const err of [
    { code: "bad_response", message: "non-JSON response", status: 405 },
    { code: "bad_response", message: "non-JSON response", status: 404 },
    { message: "whatever", status: 405 },
  ]) {
    const text = plainError(err);
    assert.ok(text.includes("not open on this address"), text);
    assert.ok(text.includes("Nothing was charged"), text);
    assert.ok(!text.includes("bad_response") && !text.includes("405"), text);
  }
  assert.ok(plainError({ code: "bundle_id_required" }).includes("Paste the bundle id"));
  assert.ok(plainError({ message: "checkout not configured; missing: env.X" })
    .includes("Nothing was charged"));
  assert.ok(!plainError({ message: "checkout not configured; missing: env.X" }).includes("env.X"));
  assert.ok(plainError(null).includes("Nothing was charged"));
  assert.ok(plainError({ message: "some_machine_code" }).includes("Nothing was charged"));
});

test("open/checkout panels survive poll: drafts, busy guard, preview, plain stops", () => {
  const views = read("js/views.js");
  for (const needle of ["bundleDraft", "checkoutEmail", "bundlePanels",
                        "checkoutPanel", "panelBusy", "preview_html",
                        "bundle-preview", "cannot be empty",
                        "does not look complete",
                        "did not return a secure payment page"]) {
    assert.ok(views.includes(needle), `views missing: ${needle}`);
  }
  const app = read("js/app.js");
  assert.ok(app.includes("panelBusy"), "poll must not re-render mid-action");
  const state = read("js/state.js");
  for (const needle of ["bundleDraft", "checkoutEmail", "panelBusy"]) {
    assert.ok(state.includes(needle), `state missing: ${needle}`);
  }
});

test("backend-absent bad_response renders plain words, never raw code text", () => {
  const components = read("js/components.js");
  assert.ok(components.includes('error.code === "bad_response"'),
    "plainError must map bad_response (static host HTML for /api) to plain words");
  assert.ok(components.includes("backend is not answering here"));
  const api = read("js/api.js");
  assert.ok(!api.includes("non-JSON"), "raw non-JSON wording must not reach buyers");
  assert.ok(!components.includes("non-JSON"), "raw non-JSON wording must not render");
});
