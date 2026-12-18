// Devon/Finn bench: client license strictness (app-08.js + web/js/views.js)
// Usage: node bench.mjs [baseDir]   default ./patched ; point at the
// original clone as negative control (must FAIL the strictness cases).
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path";
const base = process.argv[2] || new URL("./patched", import.meta.url).pathname;
let pass = 0, fail = 0; const fails = [];
const check = (name, cond) => { if (cond) pass++; else { fail++; fails.push(name); } };
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const NOW = Math.floor(Date.now() / 1000);
const PAY = { p: "idirector", e: "studio-command", term: "perpetual", kid: "k1",
              iat: NOW - 3600, ref: "0123456789abcdef", n: "abcdefghijkl" };
const SIG = Buffer.alloc(32, 7).toString("base64url"); // 43 chars canonical
const key = (pay = PAY, sig = SIG) => `IDIR1.${b64(pay)}.${sig}`;
const VALID = key(), LEGACY = "IDR-ABCD-EFGH-JKLM-NPQR";
const flush = async () => { for (let i = 0; i < 10; i++) await new Promise(setImmediate); };

/* ---------- app-08 harness ---------- */
function loadApp08() {
  const store = new Map(), els = new Map();
  const el = () => ({ value: "", innerText: "", textContent: "", style: {},
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    setAttribute() {}, insertAdjacentHTML() {}, appendChild() {}, focus() {},
    scrollIntoView() {}, click() {}, remove() {} });
  const sandbox = { console, setTimeout, Date, JSON, Number, Math,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
                    setItem: (k, v) => store.set(k, String(v)),
                    removeItem: k => store.delete(k) },
    document: { getElementById: id => { if (!els.has(id)) els.set(id, el()); return els.get(id); },
                querySelector: () => null, querySelectorAll: () => [],
                createElement: () => el(), body: el() },
    fetch: null, alert() {} };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(base, "js/app-08.js"), "utf8"), sandbox);
  return { sandbox, store, els };
}
{ // stored shape
  const { sandbox, store } = loadApp08();
  const active = (lic) => { store.set("idirector-license-v1", JSON.stringify(lic));
                             return sandbox.window.iDirectorLicense.isActive(); };
  const wrap = (k, extra = {}) => ({ key: k, edition: "studio-command", term: "perpetual", ...extra });
  check("stored valid signed active", active(wrap(VALID)) === true);
  check("stored IDIR1.x.y forgery refused", active(wrap("IDIR1.x.y")) === false);
  check("stored sig 42 chars refused", active(wrap(key(PAY, SIG.slice(0, 42)))) === false);
  check("stored sig 44 chars refused", active(wrap(key(PAY, SIG + "A"))) === false);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const nonCanon = SIG.slice(0, 42) + chars[chars.indexOf(SIG[42]) + 1];
  check("stored non-canonical sig last char refused", active(wrap(key(PAY, nonCanon))) === false);
  for (const f of ["kid", "ref", "n", "iat", "term"]) {
    const p = { ...PAY }; delete p[f];
    check(`stored payload missing ${f} refused`, active(wrap(key(p))) === false);
  }
  check("stored future iat refused", active(wrap(key({ ...PAY, iat: NOW + 3600 }))) === false);
  check("stored iat within 5m skew accepted", active(wrap(key({ ...PAY, iat: NOW + 120 }))) === true);
  check("stored float iat refused", active(wrap(key({ ...PAY, iat: NOW - 0.5 }))) === false);
  check("stored string iat refused", active(wrap(key({ ...PAY, iat: String(NOW) }))) === false);
  check("stored exp claim refused", active(wrap(key({ ...PAY, exp: NOW + 99999 }))) === false);
  check("stored term annual refused", active(wrap(key({ ...PAY, term: "annual" }))) === false);
  check("stored wrong edition refused", active(wrap(key({ ...PAY, e: "starter" }))) === false);
  check("stored wrong product refused", active(wrap(key({ ...PAY, p: "other" }))) === false);
  check("stored legacy active (never downgraded)", active({ key: LEGACY }) === true);
  check("stored wrapper wrong edition refused", active(wrap(VALID, { edition: "starter" })) === false);
  check("stored wrapper wrong term refused", active(wrap(VALID, { term: "annual" })) === false);
  check("stored key with surrounding space refused", active(wrap(" " + VALID)) === false);
}
async function activate08(pasted, serverData) {
  const { sandbox, store, els } = loadApp08();
  let fetches = 0;
  sandbox.fetch = async () => { fetches++; return { ok: true, status: 200, json: async () => serverData }; };
  const input = sandbox.document.getElementById("license-key-input");
  input.value = pasted;
  sandbox.window.activateLicense(); await flush();
  return { fetches, input, store,
           status: sandbox.document.getElementById("license-status-line").innerText,
           active: sandbox.window.iDirectorLicense.isActive() };
}
{
  let r = await activate08(VALID, { ok: true, edition: "studio-command", term: "perpetual" });
  check("app08 server ok+edition+term saves+clears", r.active && r.input.value === "");
  r = await activate08(VALID, { ok: true, edition: "starter", term: "perpetual" });
  check("app08 server ok wrong edition: no save, key kept, distinct msg",
        !r.active && r.input.value === VALID && /different iDIRECTOR edition/.test(r.status));
  r = await activate08(VALID, { ok: true });
  check("app08 server ok missing edition/term: no save, key kept, not-checked msg",
        !r.active && r.input.value === VALID && /not checked/.test(r.status));
  r = await activate08(VALID, { ok: true, edition: "studio-command", term: "annual" });
  check("app08 server ok term annual: no save, key kept", !r.active && r.input.value === VALID);
  r = await activate08(key({ ...PAY, e: "starter" }), { ok: true, edition: "studio-command", term: "perpetual" });
  check("app08 local wrong_edition distinct, no network, key kept",
        r.fetches === 0 && /different iDIRECTOR edition/.test(r.status) && r.input.value !== "");
  r = await activate08(key({ ...PAY, p: "other" }), { ok: true, edition: "studio-command", term: "perpetual" });
  check("app08 local wrong_product distinct, no network",
        r.fetches === 0 && /different product —/.test(r.status));
  r = await activate08(key({ ...PAY, iat: NOW + 3600 }), { ok: true, edition: "studio-command", term: "perpetual" });
  check("app08 local future iat: no network, malformed-signed msg",
        r.fetches === 0 && /missing or damaged/.test(r.status));
  const p = { ...PAY }; delete p.n;
  r = await activate08(key(p), { ok: true, edition: "studio-command", term: "perpetual" });
  check("app08 local missing n: no network", r.fetches === 0 && !r.active);
  r = await activate08(LEGACY, { ok: true, legacy: true, edition: "studio-command", term: "perpetual" });
  check("app08 legacy + server edition/term saves", r.active && r.input.value === "");
}

/* ---------- views harness ---------- */
function loadViews(actionResult) {
  const els = new Map();
  const el = () => ({ value: "", textContent: "", style: {}, children: [],
    classList: { toggle() {}, add() {}, remove() {} },
    appendChild(c) { this.children.push(c); return c; }, setAttribute() {},
    focus() {}, click() { if (this.onclick) return this.onclick(); } });
  const state = { signedIn: true, license: { demo: true }, checkoutEmail: "",
                  bundlePanels: {}, lastError: null };
  let calls = 0;
  const sandbox = { console, setTimeout, Date, JSON, Number, Math,
    document: { getElementById: () => null, importNode: () => el() } };
  sandbox.window = sandbox;
  sandbox.iDirectorComponents = { el: () => el(), clear() {}, statusBadge: () => el(),
    errorCard: () => el(), plainError: e => String((e && e.message) || e || ""),
    taskList: () => el(), decisionItem: () => el(), reviewItem: () => el(),
    seatCard: () => el(), avatarPortrait: () => el(), emptyState: () => el() };
  sandbox.iDirectorState = { get: () => state, state };
  sandbox.iDirectorApi = {};
  sandbox.iDirectorActions = { activateLicense: async () => { calls++; return actionResult; },
                               refreshState: async () => {}, signIn: async () => ({ ok: true }),
                               signOut() {}, startCheckout: async () => ({ ok: false, error: {} }) };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(base, "web/js/views.js"), "utf8"), sandbox);
  const root = { querySelector: sel => { if (!els.has(sel)) els.set(sel, el()); return els.get(sel); },
                 appendChild() {} };
  sandbox.iDirectorViews.render(root, "settings");
  return { els, calls: () => calls };
}
async function activateViews(pasted, result) {
  const { els, calls } = loadViews(result);
  const lic = els.get("#license-key-input"); lic.value = pasted;
  await els.get("#license-activate").onclick(); await flush();
  return { lic, calls: calls(), err: els.get("#license-error").textContent };
}
{
  let r = await activateViews(VALID, { ok: true, data: { edition: "studio-command", term: "perpetual" } });
  check("views server ok+edition+term clears", r.calls === 1 && r.lic.value === "");
  r = await activateViews(VALID, { ok: true, data: { edition: "starter", term: "perpetual" } });
  check("views server ok wrong edition: key kept, distinct msg",
        r.lic.value === VALID && /different iDIRECTOR edition/.test(r.err));
  r = await activateViews(VALID, { ok: true, data: { demo: false, licensed: true } });
  check("views server ok missing edition/term: key kept, not-checked msg",
        r.lic.value === VALID && /not checked/.test(r.err));
  r = await activateViews(VALID, { ok: true, data: { edition: "studio-command", term: "annual" } });
  check("views server ok term annual: key kept", r.lic.value === VALID);
  r = await activateViews(key({ ...PAY, e: "starter" }), { ok: true, data: {} });
  check("views local wrong_edition distinct, no server call, key kept",
        r.calls === 0 && /different iDIRECTOR edition/.test(r.err) && r.lic.value !== "");
  r = await activateViews(key({ ...PAY, p: "other" }), { ok: true, data: {} });
  check("views local wrong_product distinct, no server call",
        r.calls === 0 && /different product —/.test(r.err));
  r = await activateViews(key({ ...PAY, iat: NOW + 3600 }), { ok: true, data: {} });
  check("views local future iat: no server call, malformed msg",
        r.calls === 0 && /missing or damaged/.test(r.err));
  r = await activateViews(key(PAY, SIG.slice(0, 42)), { ok: true, data: {} });
  check("views local sig 42 chars: no server call", r.calls === 0 && /missing or damaged/.test(r.err));
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const nonCanon = SIG.slice(0, 42) + chars[chars.indexOf(SIG[42]) + 1];
  r = await activateViews(key(PAY, nonCanon), { ok: true, data: {} });
  check("views local non-canonical sig: no server call", r.calls === 0);
  const p = { ...PAY }; delete p.kid;
  r = await activateViews(key(p), { ok: true, data: {} });
  check("views local missing kid: no server call", r.calls === 0);
}
console.log(`base=${base} pass=${pass} fail=${fail}`);
for (const f of fails) console.log("FAIL:", f);
process.exit(fail ? 1 : 0);
