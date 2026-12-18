// Zoe bench (able to fail, score 0): prepared Worker in license-bypass-fix.
// Expected = secure contract; FAIL lines are findings, not bench bugs.
import { createHmac, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
// HISTORICAL prepared-mirror bench; Worker not in tree/not deployed.
if (!process.env.WORKER) { console.error("BLOCKED: prepared Worker mirror not in tree/not deployed; set WORKER=/path/to/worker.js"); process.exit(2); }
const W = (await import(process.env.WORKER)).default;
const SECRET = "bench-secret-not-real";
const b64u = b => Buffer.from(b).toString("base64url");
const sha = s => createHash("sha256").update(s).digest("hex");
function sign(payload, secret = SECRET) {
  const body = b64u(JSON.stringify(payload));
  return `IDIR1.${body}.${createHmac("sha256", secret).update(`IDIR1.${body}`).digest("base64url")}`;
}
const now = Math.floor(Date.now() / 1000);
const base = { p: "idirector", e: "studio-command", term: "perpetual", kid: "k1", iat: now, ref: "0123456789abcdef", n: "nonce12345" };
const good = sign(base);
const LEGACY = "IDR-ABCD-EFGH-JKLM-NPQR";

function mockDB(state) {
  return { prepare(sql) { let args = []; const q = {
    bind(...a) { args = a; return q; },
    async first() {
      if (sql.includes("license_revocations")) { if (state.revokeError) throw new Error("no table");
        const r = state.revocations.get(args[0]); return r ? { reason: r } : null; }
      if (sql.includes("verify_attempts")) { if (state.rateError) throw new Error("no table");
        const c = state.attempts.get(args[0] + args[1]); return c ? { count: c } : null; }
      if (sql.includes("license_reissues")) return state.reissues.get(args[0]) || null;
      if (sql.includes("issued_keys WHERE license_key")) return state.issued.get(args[0]) || null;
      if (sql.includes("issued_keys WHERE checkout_session_id")) return state.bySession.get(args[0]) || null;
      return null; },
    async all() {
      if (sql.includes("payment_intent_id")) return { results: [...state.issued.values()].filter(r => r.payment_intent_id === args[0]) };
      return { results: [] }; },
    async run() {
      if (sql.includes("verify_attempts")) { if (state.rateError) throw new Error("no table");
        const k = args[0] + args[1]; state.attempts.set(k, (state.attempts.get(k) || 0) + 1); }
      else if (sql.startsWith("INSERT INTO license_revocations")) state.revocations.set(args[0], args[1]);
      else if (sql.startsWith("DELETE FROM license_revocations")) state.revocations.delete(args[0]);
      else if (sql.startsWith("INSERT INTO license_reissues")) {
        if (state.reissues.has(args[0])) throw new Error("PK");
        state.reissues.set(args[0], { legacy_key: args[0], buyer_email: args[1], signed_key: args[2] }); }
      else if (sql.startsWith("INSERT INTO issued_keys")) {
        const row = { checkout_session_id: args[0], buyer_email: args[2], license_key: args[3], email_status: "pending", payment_intent_id: args[5] };
        state.bySession.set(args[0], row); state.issued.set(args[3], row); }
      else if (sql.includes("email_status = 'sent'")) { const r = state.bySession.get(args[2]); if (r) r.email_status = "sent"; }
      else if (sql.includes("email_status = 'failed'")) { const r = state.bySession.get(args[0]); if (r) r.email_status = "failed"; }
      return {}; } };
    return q; } };
}
function fresh(over = {}) {
  const state = { revocations: new Map(), reissues: new Map(), attempts: new Map(),
    issued: new Map([[LEGACY, { license_key: LEGACY, buyer_email: "buyer@example.com", payment_intent_id: "pi_1" }]]),
    bySession: new Map(), ...over };
  const env = { DB: mockDB(state), LICENSE_SIGNING_SECRET: SECRET, RESEND_API_KEY: "bench",
    STRIPE_WEBHOOK_SECRET: "whsec_bench", LEGACY_TRANSITION_END: "2027-12-18T00:00:00Z" };
  return { state, env };
}
let emailCalls = 0, emailFail = false;
globalThis.fetch = async () => { emailCalls++;
  return emailFail ? { ok: false, status: 500, json: async () => ({}) }
                   : { ok: true, status: 200, json: async () => ({ id: "em1" }) }; };
async function verify(env, key, origin = "https://getidirector.com") {
  const r = await W.fetch(new Request("https://licenses.example/verify", { method: "POST",
    headers: { "content-type": "application/json", origin, "cf-connecting-ip": "203.0.113.9" },
    body: JSON.stringify({ key }) }), env);
  return { status: r.status, body: await r.json().catch(() => null), cors: r.headers.get("access-control-allow-origin") };
}
function stripeReq(env, event, ts = now) {
  const raw = JSON.stringify(event);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${ts}.${raw}`).digest("hex");
  return W.fetch(new Request("https://licenses.example/stripe-webhook", { method: "POST",
    headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: raw }), env);
}
let pass = 0, fail = 0;
function check(name, cond, detail = "") { cond ? pass++ : fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`); }

// signed perpetual / tamper / wrong product+edition / future / exp(365 retired)
{ const { env } = fresh();
  check("signed perpetual ok", (await verify(env, good)).body?.ok === true);
  check("replay same key ok (intended, perpetual)", (await verify(env, good)).body?.ok === true);
  const tampered = good.slice(0, -2) + (good.endsWith("AA") ? "BB" : "AA");
  check("tampered sig refused", (await verify(env, tampered)).body?.code === "tampered");
  check("signed wrong_product distinct", (await verify(env, sign({ ...base, p: "other" }))).body?.code === "wrong_product");
  check("signed wrong_edition distinct", (await verify(env, sign({ ...base, e: "basic" }))).body?.code === "wrong_edition");
  check("forged wrong_product = tampered (no oracle)", (await verify(env, sign({ ...base, p: "other" }, "wrong"))).body?.code === "tampered");
  check("exp claim refused (365 retired)", (await verify(env, sign({ ...base, exp: now + 365 * 86400 }))).body?.ok === false);
  check("future iat +10y refused", (await verify(env, sign({ ...base, iat: now + 10 * 365 * 86400 }))).body?.ok === false,
    JSON.stringify((await verify(env, sign({ ...base, iat: now + 10 * 365 * 86400 }))).body));
  check("missing ref/n/iat refused (strict schema)", (await verify(env, sign({ p: "idirector", e: "studio-command", term: "perpetual", kid: "k1" }))).body?.ok === false);
  check("unknown kid refused", (await verify(env, sign({ ...base, kid: "kX" }))).body?.code === "tampered");
  check("padded sig segment refused (canonical)", (await verify(env, good + "=")).body?.ok === false);
  check("foreign Origin POST rejected 403", (await verify(env, good, "https://evil.example")).status === 403,
    "status=" + (await verify(env, good, "https://evil.example")).status);
}
// legacy + revocation
{ const { env, state } = fresh();
  check("legacy exact D1 ok + replacement emailed", (await verify(env, LEGACY)).body?.legacy === true && emailCalls >= 1);
  check("legacy unknown refused", (await verify(env, "IDR-AAAA-AAAA-AAAA-AAAA")).body?.code === "legacy_unknown");
  state.revocations.set(sha(LEGACY), "refund");
  check("revoked legacy refused", (await verify(env, LEGACY)).body?.code === "revoked");
  check("revoked legacy lowercase refused", (await verify(env, LEGACY.toLowerCase())).body?.code === "revoked",
    JSON.stringify((await verify(env, LEGACY.toLowerCase())).body));
  state.revocations.set(sha(good), "fraud");
  check("revoked signed refused", (await verify(env, good)).body?.code === "revoked");
}
{ const { env } = fresh(); env.LEGACY_TRANSITION_END = "2020-01-01T00:00:00Z";
  check("legacy past window refused", (await verify(env, LEGACY)).body?.code === "legacy_past_window"); }
{ const { env } = fresh(); delete env.LEGACY_TRANSITION_END;
  check("legacy no transition-end fail-closed 503", (await verify(env, LEGACY)).status === 503); }
{ const { env } = fresh({ revokeError: true });
  check("revocation DB error fail-closed 503", (await verify(env, good)).status === 503); }
{ const { env } = fresh({ rateError: true });
  check("rate-limiter DB error fail-closed (not silent open)", (await verify(env, good)).status === 503,
    "status=" + (await verify(env, good)).status); }
{ const { env } = fresh(); let last;
  for (let i = 0; i < 22; i++) last = await verify(env, "IDR-AAAA-AAAA-AAAA-AAAA");
  check("rate limit 429 after 20/10min", last.status === 429, "status=" + last.status); }
// reissue email failure retry
{ const { env, state } = fresh(); emailFail = true; const before = emailCalls;
  await verify(env, LEGACY); emailFail = false;
  const r2 = await verify(env, LEGACY);
  check("reissue email retried after Resend failure", emailCalls >= before + 2 && r2.body?.replacement_sent === true,
    `calls=${emailCalls - before} replacement_sent=${r2.body?.replacement_sent} stored=${!!state.reissues.get(LEGACY)}`); }
// webhook: replay, $0, dispute-won vs refund
{ const { env, state } = fresh();
  const ev = { id: "evt1", type: "checkout.session.completed", data: { object:
    { id: "cs_1", payment_status: "paid", amount_total: 1499, currency: "usd",
      payment_intent: "pi_9", customer_details: { email: "b@example.com" } } } };
  const before = emailCalls;
  await stripeReq(env, ev); await stripeReq(env, ev);
  check("checkout webhook replay: one key, one email", state.bySession.size === 1 && emailCalls === before + 1);
  check("stale Stripe timestamp rejected", (await stripeReq(env, ev, now - 3600)).status === 400);
  const zero = { id: "evt2", type: "checkout.session.completed", data: { object:
    { id: "cs_0", payment_status: "no_payment_required", amount_total: 0, currency: "usd",
      customer_details: { email: "z@example.com" } } } };
  await stripeReq(env, zero);
  check("$0 checkout issues no key", !state.bySession.has("cs_0"));
  // refund then dispute-closed-won replay must not unrevoke refund
  state.revocations.set(sha(LEGACY), "refund");
  await stripeReq(env, { id: "evt3", type: "charge.dispute.closed",
    data: { object: { status: "won", payment_intent: "pi_1" } } });
  check("dispute-won does not clear refund revocation", state.revocations.get(sha(LEGACY)) === "refund",
    "reason=" + state.revocations.get(sha(LEGACY)));
}
// static client/backend checks
const app = readFileSync(new URL("../../idirector-dec18-license-bypass-fix/patched/js/app-08.js", import.meta.url), "utf8");
const py = readFileSync(new URL("../../idirector-dec18-license-bypass-fix/patched/idirector/license.py", import.meta.url), "utf8");
check("client: no checksum fallback", !/licenseChecksum|licenseLegacyChecksumOk/.test(app));
check("client: acceptance requires edition+term", /data\.edition === 'studio-command'/.test(app));
check("client: wrong_edition distinct locally", /payload\.e !== 'studio-command'\) return 'wrong_edition'/.test(app));
check("client: stored shape strict (43-char sig)", /A-Za-z0-9_-\]\{43\}/.test(app));
check("365 retired in patched license files", !/\b365\b/.test(app + py.replace("365-day expiry path is retired", "")));
console.log(`\n${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
