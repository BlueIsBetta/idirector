// HISTORICAL: default patched dir lacks worker.js/app files; set IDIRECTOR_PATCHED_DIR to prepared candidate or expect BLOCKED.
// Devon QA bench (diagnostics only, score 0) — license bypass 6bf75e6.
// Fail-capable: RED on the current patched tree for the bypass + hardening
// gaps, GREEN where behaviour is already correct. Point at a fixed candidate
// with IDIRECTOR_PATCHED_DIR=/path/to/patched (must contain js/app-08.js,
// web/js/views.js, worker.js). No real secrets, no network: fetch + D1 mocked.
//
// Tags: [core] must be green before any promotion. [proposed] encodes a
// concrete hardening contract (CORS allowlist / rate threshold / refund+
// dispute mapping / kid env names) that still needs a Director/implementer
// ruling on exact constants — adapt the constants below, not the assertions'
// intent, if a different contract is chosen.
import { readFileSync } from "node:fs";
import { createHmac, createHash } from "node:crypto";
import vm from "node:vm";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PATCHED = process.env.IDIRECTOR_PATCHED_DIR
  || path.resolve(import.meta.dirname, "../../idirector-dec18-license-migration/patched");
const ALLOWED_ORIGINS = ["https://getidirector.com"]; // [proposed] exact list = decision owed
const RATE_MAX_OK = 60;                               // [proposed] 429 must arrive by request 61/min/IP
const KID_CURRENT = "2026-12", KID_PREVIOUS = "2026-06"; // [proposed]

let pass = 0, fail = 0, skip = 0; const failures = [];
const check = (tag, name, cond, detail = "") => {
  if (cond) { pass++; console.log(`PASS [${tag}] ${name}`); }
  else { fail++; failures.push(`[${tag}] ${name} ${detail}`); console.log(`FAIL [${tag}] ${name} ${detail}`); }
};
const skipped = (name, why) => { skip++; console.log(`SKIP ${name} — ${why}`); };
const b64u = (buf) => Buffer.from(buf).toString("base64url");
const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function fakeLegacy(first15) { // checksum-valid, never issued — proves no denylist fix
  let s = 0; for (const c of first15) s += CHARSET.indexOf(c);
  const chars = first15 + CHARSET[s % CHARSET.length];
  return `IDR-${chars.slice(0,4)}-${chars.slice(4,8)}-${chars.slice(8,12)}-${chars.slice(12,16)}`;
}
const FAKE_AAAA = "IDR-AAAA-AAAA-AAAA-AAAA";           // checksum-valid (A=0)
const FAKE_GEN = fakeLegacy("ZZZZYYYYXXXXWWW");        // checksum-valid, unissued
const PAYLOAD = { p: "idirector", e: "studio-command", term: "perpetual", iat: 1766000000, ref: "0123456789abcdef", n: "bench-nonce" };
const signedShape = (payload = PAYLOAD, sigBytes = 32) =>
  `IDIR1.${b64u(JSON.stringify(payload))}.${b64u(Buffer.alloc(sigBytes, 7))}`;
const signWith = (secret, payload) => {
  const body = b64u(JSON.stringify(payload));
  return `IDIR1.${body}.${createHmac("sha256", secret).update(`IDIR1.${body}`).digest("base64url")}`;
};

/* ---------------- client harness: real app-08.js in a VM ---------------- */
const appSrc = readFileSync(path.join(PATCHED, "js/app-08.js"), "utf8");
function loadClient({ fetchImpl, stored = null }) {
  const ls = new Map(); if (stored) ls.set("idirector-license-v1", stored);
  const els = {};
  const mkEl = () => ({ value: "", innerText: "", textContent: "",
    classList: { toggle() {}, add() {}, remove() {} }, insertAdjacentHTML() {}, focus() {} });
  for (const id of ["license-key-input", "license-status-line", "license-usage-line",
                    "license-upgrade-btn", "license-badge", "sx-mode-pill"]) els[id] = mkEl();
  const calls = [];
  const sandbox = {
    console, setTimeout, clearTimeout, Date, JSON, Promise,
    localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)),
                    removeItem: (k) => ls.delete(k) },
    document: { getElementById: (id) => els[id] ?? null, querySelector: () => null,
                querySelectorAll: () => [], createElement: mkEl,
                body: { insertAdjacentHTML() {}, appendChild() {} } },
    fetch: (...a) => { calls.push(a); return fetchImpl(...a); },
    alert() {},
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox); vm.runInContext(appSrc, sandbox);
  return { sandbox, els, ls, calls,
           stored: () => ls.get("idirector-license-v1") ?? null,
           active: () => sandbox.window.iDirectorLicense.isActive() };
}
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };
async function activate(c, key) { c.els["license-key-input"].value = key; c.sandbox.window.activateLicense(); await flush();
  return { input: c.els["license-key-input"].value, status: c.els["license-status-line"].innerText }; }
const reject = async () => { throw new TypeError("fetch failed"); };
const respond = (status, data) => async () => ({ ok: status >= 200 && status < 300, status,
  json: async () => { if (data === null) throw new Error("not json"); return data; } });
const NOT_CHECKED = /not checked|has not been refused|could not reach/i;
const MALFORMED = /does not look complete/i;

/* C1 — THE BYPASS: fake checksum-valid IDR + unreachable must NOT activate/store */
for (const [label, fetchImpl] of [["fetch rejects", reject], ["404", respond(404, null)],
                                  ["500 non-JSON", respond(500, null)], ["503 server_not_configured", respond(503, { ok: false, code: "server_not_configured" })]]) {
  for (const key of [FAKE_AAAA, FAKE_GEN]) {
    const c = loadClient({ fetchImpl }); const r = await activate(c, key);
    check("core", `C1 fake ${key} + ${label}: not stored, not Licensed, input preserved, not-checked`,
      c.stored() === null && !c.active() && r.input === key && NOT_CHECKED.test(r.status) && !/^Licensed/.test(r.status),
      `stored=${c.stored()} status="${r.status}"`);
  }
}
/* C2 — legacy exact, server says ok: activates, stores uppercase, clears input */
{
  const c = loadClient({ fetchImpl: respond(200, { ok: true, legacy: true }) });
  const r = await activate(c, "idr-aaaa-bbbb-cccc-dddd");
  check("core", "C2 legacy exact server-ok activates+stores+clears, one verify call with normalised key",
    c.active() && JSON.parse(c.stored()).key === "IDR-AAAA-BBBB-CCCC-DDDD" && r.input === "" &&
    c.calls.length === 1 && JSON.parse(c.calls[0][1].body).key === "IDR-AAAA-BBBB-CCCC-DDDD", `stored=${c.stored()}`);
}
/* C3 — legacy unknown (server verdict): distinct, no store, input preserved */
{
  const c = loadClient({ fetchImpl: respond(403, { ok: false, code: "legacy_unknown" }) });
  const r = await activate(c, FAKE_GEN);
  check("core", "C3 legacy_unknown distinct, no store, input preserved",
    c.stored() === null && r.input === FAKE_GEN && /could not find/i.test(r.status) && !NOT_CHECKED.test(r.status), `status="${r.status}"`);
}
/* C4 — malformed IDIR1: LOCAL distinct verdict, ZERO network, even while offline */
const malformedKeys = ["IDIR1.", "IDIR1.onlypayload", "IDIR1..sig", "IDIR1.!!!.@@@",
  `IDIR1.${b64u("not json")}.${b64u(Buffer.alloc(32, 1))}`,
  `IDIR1.${b64u(JSON.stringify({ hello: 1 }))}.${b64u(Buffer.alloc(32, 1))}`, // missing p/e/term
  signedShape(PAYLOAD, 3),                                                     // sig not 32 bytes
  `IDIR2.${b64u(JSON.stringify(PAYLOAD))}.${b64u(Buffer.alloc(32, 1))}`,
  signedShape().toLowerCase().replace("idir1", "idir1"),                       // lowercase prefix
  "IDR-IIII-OOOO-0000-1111", "IDR-AAAA-BBBB", "hello world"];
for (const key of malformedKeys) {
  const c = loadClient({ fetchImpl: reject }); const r = await activate(c, key);
  check("core", `C4 malformed local/no-network: ${key.slice(0, 42)}`,
    c.calls.length === 0 && c.stored() === null && r.input === key && MALFORMED.test(r.status) && !NOT_CHECKED.test(r.status),
    `calls=${c.calls.length} status="${r.status}"`);
}
/* C5 — tampered signed (structurally valid, server 403): distinct, 1 call, no store */
{
  const key = signedShape(); const c = loadClient({ fetchImpl: respond(403, { ok: false, code: "tampered" }) });
  const r = await activate(c, key);
  check("core", "C5 tampered distinct, no store, input preserved",
    c.calls.length === 1 && c.stored() === null && r.input === key && /does not verify/i.test(r.status) && !MALFORMED.test(r.status));
}
/* C6 — unreachable signed: not-checked, no store, input preserved (all failure shapes) */
for (const [label, fetchImpl] of [["reject", reject], ["404", respond(404, null)], ["502 non-JSON", respond(502, null)],
                                  ["200 garbage body", respond(200, null)]]) {
  const key = signedShape(); const c = loadClient({ fetchImpl }); const r = await activate(c, key);
  check("core", `C6 unreachable signed (${label}): not-checked, no store, input preserved`,
    c.stored() === null && !c.active() && r.input === key && NOT_CHECKED.test(r.status) && !/does not verify/i.test(r.status),
    `status="${r.status}"`);
}
/* C7 — unreachable legacy, then retry when server returns: no lockout, via retry not checksum */
{
  let down = true;
  const c = loadClient({ fetchImpl: async (...a) => down ? reject() : respond(200, { ok: true, legacy: true })(...a) });
  // NB: use a checksum-VALID legacy key here — the worker-bench seed
  // IDR-AAAA-BBBB-CCCC-DDDD is checksum-invalid, so it never exercises the fallback.
  const r1 = await activate(c, FAKE_GEN);
  const midOk = c.stored() === null && r1.input === FAKE_GEN && NOT_CHECKED.test(r1.status);
  down = false; const r2 = await activate(c, r1.input);
  check("core", "C7 legacy unreachable -> not-checked+preserved; retry on recovery activates",
    midOk && c.active() && r2.input === "", `mid stored=${c.stored()}`);
}
/* C8 — stored Licensed preserved offline; failed new attempt never overwrites it */
{
  const stored = JSON.stringify({ key: signedShape(), edition: "studio-command", term: "perpetual", activatedAt: "2026-12-18T00:00:00Z" });
  const c = loadClient({ fetchImpl: reject, stored });
  const before = c.active() && c.sandbox.window.iDirectorLicense.canDispatch() && c.calls.length === 0;
  const r = await activate(c, FAKE_AAAA); // bypass attempt on an already-Licensed device
  const c2 = loadClient({ fetchImpl: reject, stored: c.stored() }); // "refresh" offline
  check("core", "C8 stored Licensed offline preserved byte-identical; fake attempt cannot overwrite; refresh stays Licensed, zero network on load",
    before && c.stored() === stored && c.active() && c2.active() && c2.calls.length === 0,
    `stored=${c.stored()} status="${r.status}"`);
}
/* C9 — empty input: no network. C10 — server_not_configured has its own buyer message */
{
  const c = loadClient({ fetchImpl: reject }); const r = await activate(c, "   ");
  check("core", "C9 empty input: no network, no store", c.calls.length === 0 && c.stored() === null && /paste your license key/i.test(r.status));
  const key = signedShape();
  const c2 = loadClient({ fetchImpl: respond(503, { ok: false, code: "server_not_configured" }) });
  const r2 = await activate(c2, key);
  check("core", "C10 signed + 503 server_not_configured: not-checked distinct, no store, input preserved",
    c2.stored() === null && r2.input === key && NOT_CHECKED.test(r2.status), `status="${r2.status}"`);
}
/* C11 — web shell (views.js) maps every distinct code; input cleared only on ok (static, labelled) */
{
  const views = readFileSync(path.join(PATCHED, "web/js/views.js"), "utf8");
  for (const code of ["malformed", "tampered", "wrong_product", "wrong_edition", "revoked",
                      "legacy_unknown", "legacy_past_window", "server_not_configured", "unreachable"])
    check("core", `C11 views.js distinct message for ${code} (static)`, new RegExp(`\\b${code}:`).test(views));
  check("core", "C11 views.js clears input only inside r.ok branch (static)",
    /if \(r\.ok\) \{\s*lic\.value = ""/.test(views));
}
skipped("C12 verify timeout (fetch hangs)", "needs AbortController contract (proposed 10s -> unreachable, input preserved); static signal check only until implemented");

/* ---------------- worker harness: mock D1 + Resend ---------------- */
const worker = (await import(pathToFileURL(path.join(PATCHED, "worker.js")))).default;
const SECRET = "bench-test-secret-not-real", SECRET_OLD = "bench-old-secret-not-real";
function mockEnv(over = {}) {
  const issued = new Map([["IDR-AAAA-BBBB-CCCC-DDDD", { buyer_email: "legacy@example.com", license_key: "IDR-AAAA-BBBB-CCCC-DDDD", email_status: "sent" }]]);
  const revocations = new Set(), reissues = new Map(), emails = [], queries = [];
  globalThis.fetch = async (url, opts) => { emails.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({ id: "bench" }) }; };
  const env = { LICENSE_SIGNING_SECRET: SECRET, RESEND_API_KEY: "bench", STRIPE_WEBHOOK_SECRET: "whsec_bench",
    LEGACY_TRANSITION_END: "2027-12-18",
    DB: { prepare(sql) { return { bind(...a) { this.a = a; queries.push({ sql, a }); return this; },
      async first() {
        if (sql.includes("license_revocations")) { if (over.revocationDbThrows) throw new Error("d1 down");
          return revocations.has(this.a[0]) ? { reason: "refund" } : null; }
        if (sql.includes("license_reissues")) return reissues.has(this.a[0]) ? { legacy_key: this.a[0] } : null;
        if (sql.includes("issued_keys")) {
          for (const row of issued.values())
            if ([row.license_key, row.checkout_session_id, row.payment_intent, row.charge_id].includes(this.a[0])) return row;
          const e = issued.get(this.a[0]); return e || null; }
        return null; },
      async run() {
        if (sql.includes("INSERT INTO license_revocations")) revocations.add(this.a[0]);
        if (sql.includes("DELETE FROM license_revocations")) revocations.delete(this.a[0]);
        if (sql.includes("license_reissues")) reissues.set(this.a[0], this.a[2]);
        if (sql.includes("INSERT INTO issued_keys")) issued.set(this.a[3], { buyer_email: this.a[2], license_key: this.a[3], checkout_session_id: this.a[0], email_status: "pending" });
        if (sql.includes("UPDATE issued_keys")) { for (const r of issued.values()) if (r.license_key === this.a.at(-1)) r.email_status = "sent"; }
        return {}; } }; } },
    ...over.env };
  return { env, issued, revocations, reissues, emails, queries };
}
const verify = async (key, env, headers = {}) => {
  const r = await worker.fetch(new Request("https://licenses.getidirector.com/verify",
    { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ key }) }), env);
  return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
};
const stripeHook = async (env, event) => {
  const raw = JSON.stringify(event), t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${raw}`).digest("hex");
  const r = await worker.fetch(new Request("https://licenses.getidirector.com/stripe-webhook",
    { method: "POST", headers: { "stripe-signature": `t=${t},v1=${sig}` }, body: raw }), env);
  return { status: r.status, body: await r.json().catch(() => null) };
};

/* W1/W2 — server side already discriminates exact vs fake legacy (bypass is client-only) */
{
  const { env, emails } = mockEnv();
  let r = await verify("IDR-AAAA-BBBB-CCCC-DDDD", env);
  check("core", "W1 legacy exact D1 ok + one signed replacement email", r.body.ok && r.body.legacy && emails.length === 1 && /IDIR1\./.test(emails[0].text));
  r = await verify(FAKE_AAAA, env);
  check("core", "W2 fake checksum-valid AAAA server-side legacy_unknown 403", r.status === 403 && r.body.code === "legacy_unknown");
  r = await verify(FAKE_GEN, env);
  check("core", "W2 generated fake legacy_unknown 403", r.status === 403 && r.body.code === "legacy_unknown");
  const signed = signWith(SECRET, PAYLOAD);
  r = await verify(signed, env); check("core", "W3 signed ok", r.body.ok && !r.body.legacy);
  r = await verify(signed.slice(0, -2) + "AA", env); check("core", "W3 tampered distinct", r.body.code === "tampered");
  r = await verify(`IDIR1.${b64u("not json")}.${b64u(Buffer.alloc(32, 1))}`, env);
  check("core", "W3 malformed payload distinct", r.body.code === "malformed");
  r = await verify(signWith(SECRET, { ...PAYLOAD, p: "other" }), env);
  check("core", "W3 wrong_product distinct", r.body.code === "wrong_product");
  r = await verify(signed, { ...env, LICENSE_SIGNING_SECRET: undefined });
  check("core", "W3 secret absent fail-closed 503 server_not_configured", r.status === 503 && r.body.code === "server_not_configured");
}
/* W4 — revocation lookup failure must fail CLOSED, never verify a possibly-revoked key */
{
  const { env } = mockEnv({ revocationDbThrows: true });
  const r = await verify(signWith(SECRET, PAYLOAD), env);
  check("core", "W4 revocation DB error: not ok (fail-closed 5xx distinct)", !r.body?.ok && r.status >= 500,
    `status=${r.status} body=${JSON.stringify(r.body)}`);
}
/* W5 — CORS [proposed]: allowlist echo + Vary, never *, evil origin gets nothing */
{
  const { env } = mockEnv();
  for (const origin of ALLOWED_ORIGINS) {
    const pre = await worker.fetch(new Request("https://licenses.getidirector.com/verify",
      { method: "OPTIONS", headers: { origin, "access-control-request-method": "POST" } }), env);
    check("proposed", `W5 CORS preflight ${origin}: exact echo, POST, Vary: Origin`,
      pre.headers.get("access-control-allow-origin") === origin && /POST/.test(pre.headers.get("access-control-allow-methods") || "")
      && /origin/i.test(pre.headers.get("vary") || ""), `acao=${pre.headers.get("access-control-allow-origin")}`);
    const r = await verify(FAKE_AAAA, env, { origin });
    check("proposed", `W5 CORS actual+error response ${origin}: exact echo (not *)`,
      r.headers.get("access-control-allow-origin") === origin, `acao=${r.headers.get("access-control-allow-origin")}`);
  }
  const evil = await verify(FAKE_AAAA, env, { origin: "https://evil.example" });
  check("proposed", "W5 CORS evil origin: no ACAO echo/*",
    ![ "*", "https://evil.example"].includes(evil.headers.get("access-control-allow-origin")),
    `acao=${evil.headers.get("access-control-allow-origin")}`);
}
/* W6 — rate limit [proposed]: enumeration oracle throttled per IP, 429 + Retry-After, other IP unaffected */
{
  const { env } = mockEnv(); let first429 = -1, retryAfter = null;
  for (let i = 1; i <= RATE_MAX_OK + 5; i++) {
    const r = await verify(FAKE_GEN, env, { "cf-connecting-ip": "203.0.113.9" });
    if (r.status === 429 && first429 < 0) { first429 = i; retryAfter = r.headers.get("retry-after"); }
  }
  const other = await verify(FAKE_GEN, env, { "cf-connecting-ip": "203.0.113.10" });
  check("proposed", `W6 rate: 429 by request ${RATE_MAX_OK + 1}/min/IP with Retry-After; other IP still answered`,
    first429 > 0 && first429 <= RATE_MAX_OK + 1 && !!retryAfter && other.status === 403,
    `first429=${first429} retryAfter=${retryAfter} other=${other.status}`);
}
/* W7/W8 — refund + dispute webhooks revoke the mapped key [proposed mapping: payment_intent stored at issuance] */
for (const [label, type, obj, reason] of [
  ["refund", "charge.refunded", { payment_intent: "pi_bench_refund", amount: 1499, amount_refunded: 1499, refunded: true }, "refund"],
  ["dispute", "charge.dispute.created", { payment_intent: "pi_bench_dispute", amount: 1499, reason: "fraudulent" }, "chargeback"],
]) {
  const { env, issued, revocations } = mockEnv();
  const key = signWith(SECRET, { ...PAYLOAD, ref: label });
  issued.set(key, { buyer_email: "buyer@example.com", license_key: key, payment_intent: obj.payment_intent, email_status: "sent" });
  const hook = await stripeHook(env, { id: `evt_bench_${label}`, type, data: { object: obj } });
  const hash = createHash("sha256").update(key).digest("hex");
  const r = await verify(key, env);
  check("proposed", `W7/W8 ${label} webhook revokes mapped key (${reason}); verify then 403 revoked; replay idempotent`,
    hook.status === 200 && revocations.has(hash) && r.status === 403 && r.body.code === "revoked",
    `hook=${hook.status} ${JSON.stringify(hook.body)} revokedRow=${revocations.has(hash)} verify=${r.status}/${r.body?.code}`);
  const replay = await stripeHook(env, { id: `evt_bench_${label}`, type, data: { object: obj } });
  check("proposed", `W7/W8 ${label} replay: 200, still revoked, no error`, replay.status === 200 && revocations.has(hash));
}
skipped("W8b dispute closed-won reinstatement", "decision owed: auto-reinstate vs manual support reissue; partial-refund threshold likewise");
/* W9 — kid rotation [proposed]: issuance stamps kid, previous kid verifies, unknown kid rejected */
{
  const { env, emails } = mockEnv({ env: { LICENSE_KID_CURRENT: KID_CURRENT, LICENSE_KID_PREVIOUS: KID_PREVIOUS,
                                            LICENSE_SIGNING_SECRET_PREVIOUS: SECRET_OLD } });
  await verify("IDR-AAAA-BBBB-CCCC-DDDD", env); // triggers replacement issuance
  const issuedKey = emails[0]?.text.match(/IDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)?.[0];
  const payload = issuedKey ? JSON.parse(Buffer.from(issuedKey.split(".")[1], "base64url")) : {};
  check("proposed", "W9 issued payload carries current kid", payload.kid === KID_CURRENT, `kid=${payload.kid}`);
  let r = await verify(signWith(SECRET_OLD, { ...PAYLOAD, kid: KID_PREVIOUS }), env);
  check("proposed", "W9 previous-kid key still verifies during rotation", r.body?.ok === true, JSON.stringify(r.body));
  r = await verify(signWith(SECRET, { ...PAYLOAD, kid: "2099-01" }), env);
  check("proposed", "W9 unknown kid rejected distinct, not 500, not ok", !r.body?.ok && r.status < 500, `status=${r.status} ${JSON.stringify(r.body)}`);
  r = await verify(signWith(SECRET_OLD, { ...PAYLOAD, kid: KID_CURRENT }), env);
  check("proposed", "W9 kid/secret mismatch (old secret, current kid) tampered", r.body?.code === "tampered", JSON.stringify(r.body));
}
skipped("W9b pre-kid signed keys after rotation", "decision owed: transition window for kid-less keys vs reissue");

console.log(`\n${pass} pass / ${fail} fail / ${skip} skip  (patched dir: ${PATCHED})`);
if (failures.length) console.log("FAILURES:\n- " + failures.join("\n- "));
process.exit(fail ? 1 : 0);
