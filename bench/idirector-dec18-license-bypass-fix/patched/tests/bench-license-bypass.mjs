// Devon QA bench (score 0): bypass-fix behavioral proof, fail-capable.
// Loads patched app-08.js in a vm with DOM/localStorage/fetch stubs and
// the prepared worker.js with mock D1. Test-only secret below.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash, createHmac } from "node:crypto";
// HISTORICAL prepared-mirror bench; Worker not in tree/not deployed.
if (!process.env.WORKER) { console.error("BLOCKED: prepared Worker mirror not in tree/not deployed; set WORKER=/path/to/worker.js"); process.exit(2); }
const worker = (await import(process.env.WORKER)).default;

let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}`); };
const tick = () => new Promise(r => setTimeout(r, 10));

// ---------- app-08 client ----------
function loadApp({ stored = null, fetchImpl }) {
  const store = new Map();
  if (stored) store.set("idirector-license-v1", stored);
  const els = {
    "license-key-input": { value: "" },
    "license-status-line": { innerText: "" },
    "license-usage-line": { innerText: "" },
  };
  const sandbox = {
    console, setTimeout, atob, btoa,
    localStorage: {
      getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    document: {
      getElementById: id => els[id] || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      body: { insertAdjacentHTML() {}, appendChild() {} },
      createElement: () => ({ classList: { toggle() {} }, style: {}, click() {}, remove() {} }),
    },
    fetch: fetchImpl,
    alert() {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(new URL("../js/app-08.js", import.meta.url), "utf8"), sandbox);
  return { sandbox, els, store };
}
const unreachableFetch = async () => { throw new Error("network down"); };
const notFoundFetch = async () => ({ ok: false, status: 404, json: async () => null });

// Fake legacy key that passed the old checksum (all-A body, checksum char A).
const FAKE = "IDR-AAAA-AAAA-AAAA-AAAA";
for (const [label, fetchImpl] of [["fetch throws", unreachableFetch], ["verify 404", notFoundFetch]]) {
  const { sandbox, els, store } = loadApp({ fetchImpl });
  els["license-key-input"].value = FAKE;
  sandbox.window.activateLicense();
  await tick();
  check(`fake IDR checksum key NOT activated when unreachable (${label})`,
    !store.has("idirector-license-v1") && !sandbox.window.licenseIsActive());
  check(`unreachable honest not-checked + input preserved (${label})`,
    /not checked/.test(els["license-status-line"].innerText) &&
    els["license-key-input"].value === FAKE);
}
// Malformed signed: local distinct, zero network.
{
  let fetched = 0;
  const { sandbox, els, store } = loadApp({ fetchImpl: async () => { fetched++; throw new Error("x"); } });
  els["license-key-input"].value = "IDIR1.notjson.short";
  sandbox.window.activateLicense(); await tick();
  check("malformed IDIR1 local malformed, no network, input preserved",
    fetched === 0 && /starts like an iDIRECTOR signed key/.test(els["license-status-line"].innerText) &&
    els["license-key-input"].value === "IDIR1.notjson.short" && !store.has("idirector-license-v1"));
}
// Well-formed signed, server unreachable: not-checked, not tampered.
{
  const payload = Buffer.from(JSON.stringify({ p: "idirector", e: "studio-command", term: "perpetual", kid: "k1", iat: 1, ref: "x", n: "y" })).toString("base64url");
  const key = `IDIR1.${payload}.${Buffer.alloc(32, 7).toString("base64url")}`;
  const { sandbox, els, store } = loadApp({ fetchImpl: unreachableFetch });
  els["license-key-input"].value = key;
  sandbox.window.activateLicense(); await tick();
  check("well-formed signed unreachable = not checked, input preserved, not stored",
    /not checked/.test(els["license-status-line"].innerText) &&
    els["license-key-input"].value === key && !store.has("idirector-license-v1"));
}
// Stored Licensed preserved offline + through failed re-activation attempt.
{
  const stored = JSON.stringify({ key: FAKE, edition: "studio-command", term: "perpetual" });
  const { sandbox, els, store } = loadApp({ stored, fetchImpl: unreachableFetch });
  check("stored Licensed active offline", sandbox.window.licenseIsActive() === true);
  els["license-key-input"].value = "IDR-BBBB-BBBB-BBBB-BBBB";
  sandbox.window.activateLicense(); await tick();
  check("stored Licensed untouched by unreachable attempt",
    store.get("idirector-license-v1") === stored && sandbox.window.licenseIsActive());
}
// Server ok legacy exact -> activates (server verdict only).
{
  const { sandbox, els, store } = loadApp({
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, legacy: true }) }),
  });
  els["license-key-input"].value = "IDR-CCCC-CCCC-CCCC-CCCC";
  sandbox.window.activateLicense(); await tick();
  check("legacy activates only on server ok verdict", store.has("idirector-license-v1"));
}
check("no checksum activation code remains",
  !/licenseLegacyChecksumOk|licenseChecksum15/.test(
    readFileSync(new URL("../js/app-08.js", import.meta.url), "utf8")));

// ---------- prepared worker ----------
const issued = new Map([["IDR-AAAA-BBBB-CCCC-DDDD", { buyer_email: "legacy@example.com", payment_intent_id: "pi_test_1" }]]);
const revocations = new Map(), reissues = new Map(), attempts = new Map();
const emails = [];
globalThis.fetch = async (url, opts) => { emails.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({ id: "t" }) }; };
const env = {
  LICENSE_SIGNING_SECRET: "bench-only-secret",
  LICENSE_SIGNING_KID: "k1",
  RESEND_API_KEY: "bench-only",
  LEGACY_TRANSITION_END: "2027-12-18",
  DB: { prepare(sql) { return { bind(...a) { this.a = a; return this; },
    async first() {
      if (sql.includes("verify_attempts")) { const c = attempts.get(this.a[0]); return c ? { count: c } : null; }
      if (sql.includes("license_revocations")) return revocations.has(this.a[0]) ? { reason: revocations.get(this.a[0]) } : null;
      if (sql.includes("license_reissues")) return reissues.has(this.a[0]) ? { signed_key: reissues.get(this.a[0]) } : null;
      if (sql.includes("issued_keys")) { const r = issued.get(this.a[0]); return r ? { buyer_email: r.buyer_email } : null; }
      return null;
    },
    async all() {
      if (sql.includes("payment_intent_id")) {
        return { results: [...issued.entries()].filter(([, r]) => r.payment_intent_id === this.a[0]).map(([k]) => ({ license_key: k })) };
      }
      return { results: [] };
    },
    async run() {
      if (sql.includes("verify_attempts")) attempts.set(this.a[0], (attempts.get(this.a[0]) || 0) + 1);
      if (sql.includes("license_reissues")) reissues.set(this.a[0], this.a[2]);
      if (sql.includes("INSERT INTO license_revocations")) revocations.set(this.a[0], this.a[1]);
      if (sql.includes("DELETE FROM license_revocations")) revocations.delete(this.a[0]);
      if (sql.includes("INSERT INTO issued_keys")) issued.set(this.a[3], { buyer_email: this.a[2], payment_intent_id: this.a[6] });
      return {};
    } }; } },
};
const verify = async (key, headers = {}) => {
  const r = await worker.fetch(new Request("https://licenses.getidirector.com/verify",
    { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ key }) }), env);
  return { status: r.status, body: await r.json(), headers: r.headers };
};
let r = await verify(FAKE);
check("worker fake IDR (checksum-valid, no record) legacy_unknown", r.body.code === "legacy_unknown");
r = await verify("IDR-AAAA-BBBB-CCCC-DDDD", { origin: "https://getidirector.com" });
check("worker legacy exact D1 accepted", r.body.ok && r.body.legacy);
check("CORS allowlisted origin echoed", r.headers.get("access-control-allow-origin") === "https://getidirector.com");
r = await verify("bogus", { origin: "https://evil.example" });
check("CORS foreign origin not echoed", !r.headers.get("access-control-allow-origin"));
const signed = emails[0].text.match(/IDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)[0];
const payload = JSON.parse(Buffer.from(signed.split(".")[1], "base64url").toString());
check("payload kid + perpetual + no exp", payload.kid === "k1" && payload.term === "perpetual" && !("exp" in payload));
r = await verify(signed); check("signed verifies", r.body.ok);
// unknown kid, correctly signed with same secret -> fail closed
{
  const body = Buffer.from(JSON.stringify({ ...payload, kid: "kX" })).toString("base64url");
  const sig = createHmac("sha256", env.LICENSE_SIGNING_SECRET).update(`IDIR1.${body}`).digest("base64url");
  r = await verify(`IDIR1.${body}.${sig}`);
  check("unknown kid fail-closed tampered", r.body.code === "tampered");
}
// rate limit: 20/window/IP then 429 (fresh IP header)
{
  let last;
  for (let i = 0; i < 22; i++) last = await verify("bogus", { "cf-connecting-ip": "203.0.113.9" });
  check("rate limit 429 after limit", last.status === 429 && last.body.code === "rate_limited");
}
// refund revokes order keys; dispute won unrevokes
const stripeEvent = async (type, object) => {
  const raw = JSON.stringify({ type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  // no STRIPE_WEBHOOK_SECRET in bench env for signature: set + sign properly
  env.STRIPE_WEBHOOK_SECRET = "whsec_bench";
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${raw}`).digest("hex");
  const res = await worker.fetch(new Request("https://licenses.getidirector.com/stripe-webhook",
    { method: "POST", headers: { "stripe-signature": `t=${t},v1=${sig}` }, body: raw }), env);
  return { status: res.status, body: await res.json() };
};
let ev = await stripeEvent("charge.refunded", { payment_intent: "pi_test_1", amount: 1499, amount_refunded: 1499 });
check("refund webhook revokes order keys (legacy+reissue)", ev.body.revoked >= 2);
r = await verify("IDR-AAAA-BBBB-CCCC-DDDD");
check("refunded legacy key revoked distinct", r.body.code === "revoked");
r = await verify(signed);
check("refunded signed reissue revoked distinct", r.body.code === "revoked");
ev = await stripeEvent("charge.dispute.closed", { payment_intent: "pi_test_1", status: "won" });
r = await verify(signed);
check("dispute won unrevokes", ev.body.unrevoked >= 2 && r.body.ok);
ev = await stripeEvent("charge.dispute.created", { payment_intent: "pi_test_1" });
r = await verify(signed);
check("dispute created revokes chargeback", r.body.code === "revoked");

console.log(`\n${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
