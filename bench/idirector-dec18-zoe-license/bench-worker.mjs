// Maya/Zoe Worker bench — prepared edge only, no deploy, fake secrets.
// HISTORICAL prepared-mirror bench. Run: WORKER=/path/to/worker.js node bench-worker.mjs
import { createHmac, createHash } from "node:crypto";
if (!process.env.WORKER) { console.error("BLOCKED: prepared Worker mirror not in tree/not deployed; set WORKER=/path/to/worker.js"); process.exit(2); }
const W = (await import(process.env.WORKER)).default;
const SECRET = "bench-secret-not-real";
const b64u = (b) => Buffer.from(b).toString("base64url");
const sha = (s) => createHash("sha256").update(s).digest("hex");
function sign(payload, secret = SECRET, rawBody = null) {
  const body = rawBody ?? b64u(JSON.stringify(payload));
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
      if (sql.includes("INSERT INTO verify_attempts")) { // atomic upsert RETURNING
        if (state.rateError) throw new Error("no table");
        const k = args[0] + args[1];
        const c = (state.attempts.get(k) || 0) + 1; state.attempts.set(k, c);
        return { count: c }; }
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
      let changes = 0;
      if (sql.includes("verify_attempts")) { if (state.rateError) throw new Error("no table");
        const k = args[0] + args[1]; state.attempts.set(k, (state.attempts.get(k) || 0) + 1); changes = 1; }
      else if (sql.startsWith("INSERT INTO license_revocations")) { state.revocations.set(args[0], args[1]); changes = 1; }
      else if (sql.startsWith("DELETE FROM license_revocations")) {
        // honor reason='chargeback' clause exactly as D1 would
        if (state.revocations.has(args[0]) &&
            (!sql.includes("reason = 'chargeback'") || state.revocations.get(args[0]) === "chargeback")) {
          state.revocations.delete(args[0]); changes = 1; } }
      else if (sql.startsWith("INSERT INTO license_reissues")) {
        if (state.reissues.has(args[0])) { if (!sql.includes("DO NOTHING")) throw new Error("PK"); }
        else { state.reissues.set(args[0], { legacy_key: args[0], buyer_email: args[1],
          signed_key: args[2], sent_at: args[3] ?? "", email_status: sql.includes("'pending'") ? "pending" : undefined });
          changes = 1; } }
      else if (sql.startsWith("UPDATE license_reissues")) {
        const r = state.reissues.get(args[1]); if (r) { r.email_status = "sent"; r.sent_at = args[0]; changes = 1; } }
      else if (sql.startsWith("INSERT INTO issued_keys")) {
        const row = { checkout_session_id: args[0], buyer_email: args[2], license_key: args[3],
          email_status: "pending", payment_intent_id: args[5] };
        state.bySession.set(args[0], row); state.issued.set(args[3], row); changes = 1; }
      else if (sql.includes("email_status = 'sent'")) { const r = state.bySession.get(args[2]); if (r) { r.email_status = "sent"; changes = 1; } }
      else if (sql.includes("email_status = 'failed'")) { const r = state.bySession.get(args[0]); if (r) { r.email_status = "failed"; changes = 1; } }
      return { meta: { changes } }; } };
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
let emailCalls = 0, emailFail = false, lastEmailKey = null;
globalThis.fetch = async (_url, opts) => { emailCalls++;
  lastEmailKey = /IDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.exec(opts?.body || "")?.[0] || lastEmailKey;
  return emailFail ? { ok: false, status: 500, json: async () => ({}) }
                   : { ok: true, status: 200, json: async () => ({ id: "em1" }) }; };
async function verify(env, key, origin = "https://getidirector.com") {
  const headers = { "content-type": "application/json", "cf-connecting-ip": "203.0.113.9" };
  if (origin !== null) headers.origin = origin;
  let r;
  try { r = await W.fetch(new Request("https://licenses.example/verify",
    { method: "POST", headers, body: JSON.stringify({ key }) }), env); }
  catch { return { status: 500, body: null, cors: null, cache: null }; } // uncaught throw = 500
  return { status: r.status, body: await r.json().catch(() => null),
           cors: r.headers.get("access-control-allow-origin"),
           cache: r.headers.get("cache-control") };
}
function stripeReq(env, event, ts = now) {
  const raw = JSON.stringify(event);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${ts}.${raw}`).digest("hex");
  return W.fetch(new Request("https://licenses.example/stripe-webhook", { method: "POST",
    headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: raw }), env);
}
let pass = 0, fail = 0;
const check = (name, cond, detail = "") => { cond ? pass++ : fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`); };

// 1 future-iat / strict schema / padded
{ const { env } = fresh();
  check("signed perpetual ok", (await verify(env, good)).body?.ok === true);
  check("iat +299s skew ok", (await verify(env, sign({ ...base, iat: now + 299 }))).body?.ok === true);
  check("future iat +10y refused", (await verify(env, sign({ ...base, iat: now + 10 * 365 * 86400 }))).body?.ok === false);
  check("iat 0 refused", (await verify(env, sign({ ...base, iat: 0 }))).body?.ok === false);
  check("iat float refused", (await verify(env, sign({ ...base, iat: now + 0.5 }))).body?.ok === false);
  check("iat string refused", (await verify(env, sign({ ...base, iat: String(now) }))).body?.ok === false);
  check("missing ref/n/iat refused", (await verify(env, sign({ p: "idirector", e: "studio-command", term: "perpetual", kid: "k1" }))).body?.ok === false);
  check("missing kid refused", (await verify(env, sign({ p: "idirector", e: "studio-command", term: "perpetual", iat: now, ref: base.ref, n: base.n }))).body?.ok === false);
  check("extra field refused", (await verify(env, sign({ ...base, admin: true }))).body?.ok === false);
  check("exp field refused", (await verify(env, sign({ ...base, exp: now + 86400 }))).body?.ok === false);
  check("ref non-hex/short refused", (await verify(env, sign({ ...base, ref: "XYZ" }))).body?.ok === false);
  check("n too short refused", (await verify(env, sign({ ...base, n: "abc" }))).body?.ok === false);
  check("payload array refused (no 500)", (await verify(env, sign(null, SECRET, b64u("[1,2]")))).status === 403);
  check("payload null refused (no 500)", (await verify(env, sign(null, SECRET, b64u("null")))).status === 403);
  check("padded sig refused", (await verify(env, good + "=")).body?.ok === false);
  const [pre, body, sig] = good.split(".");
  check("padded body refused", (await verify(env, `${pre}.${body}=.${sig}`)).body?.ok === false);
  check("sig +/ alphabet refused", (await verify(env, `${pre}.${body}.${sig.slice(0, 42)}+`)).body?.ok === false);
  check("wrong_product distinct (signed)", (await verify(env, sign({ ...base, p: "other" }))).body?.code === "wrong_product");
  check("forged wrong_product = tampered", (await verify(env, sign({ ...base, p: "other" }, "wrong"))).body?.code === "tampered");
  check("unknown kid refused", (await verify(env, sign({ ...base, kid: "kX" }))).body?.ok === false);
  check("no-store on verify", (await verify(env, good)).cache === "no-store");
}
// 2 foreign Origin 403
{ const { env } = fresh();
  const f = await verify(env, good, "https://evil.example");
  check("foreign Origin POST 403 forbidden_origin, no ACAO",
    f.status === 403 && f.body?.code === "forbidden_origin" && !f.cors, `status=${f.status}`);
  check("github.io Origin 403", (await verify(env, good, "https://blueisbetta.github.io")).status === 403);
  check("www Origin ok", (await verify(env, good, "https://www.getidirector.com")).body?.ok === true);
  check("missing Origin allowed (non-browser ceiling)", (await verify(env, good, null)).body?.ok === true);
  const opt = await W.fetch(new Request("https://licenses.example/verify",
    { method: "OPTIONS", headers: { origin: "https://evil.example" } }), env);
  check("foreign Origin OPTIONS 403", opt.status === 403);
  const optOk = await W.fetch(new Request("https://licenses.example/verify",
    { method: "OPTIONS", headers: { origin: "https://getidirector.com" } }), env);
  check("allowed Origin OPTIONS 204", optOk.status === 204);
}
// 3 revoked lowercase
{ const { env, state } = fresh();
  state.revocations.set(sha(LEGACY), "refund");
  check("revoked legacy uppercase refused", (await verify(env, LEGACY)).body?.code === "revoked");
  check("revoked legacy lowercase refused", (await verify(env, LEGACY.toLowerCase())).body?.code === "revoked");
  check("revoked legacy mixed-case refused", (await verify(env, "Idr-AbCd-EfGh-JkLm-NpQr")).body?.code === "revoked");
}
{ const { env, state } = fresh(); // stored lowercase, refund revokes normalized
  state.issued.set(LEGACY.toLowerCase(),
    { license_key: LEGACY.toLowerCase(), buyer_email: "b@example.com", payment_intent_id: "pi_low" });
  await stripeReq(env, { id: "evt_r", type: "charge.refunded",
    data: { object: { amount: 1499, amount_refunded: 1499, payment_intent: "pi_low" } } });
  check("refund of lowercase-stored legacy revokes uppercase presentation",
    (await verify(env, LEGACY)).body?.code === "revoked");
}
// 4 rate fail-closed
{ const { env } = fresh({ rateError: true });
  const r = await verify(env, good);
  check("rate-limiter DB error 503 fail-closed (not 200/429)", r.status === 503 && r.body?.ok === false,
    `status=${r.status} code=${r.body?.code}`);
}
{ const { env } = fresh(); let last, okCount = 0;
  for (let i = 0; i < 22; i++) { last = await verify(env, good); if (last.body?.ok) okCount++; }
  check("rate limit: 20 ok then 429", okCount === 20 && last.status === 429, `ok=${okCount} last=${last.status}`);
}
// 5 reissue retry
{ const { env, state } = fresh(); emailFail = true; const before = emailCalls;
  const r1 = await verify(env, LEGACY);
  check("legacy ok despite reissue email failure, replacement_sent=false",
    r1.body?.ok === true && r1.body?.replacement_sent === false);
  const storedKey = state.reissues.get(LEGACY)?.signed_key;
  check("reissue row pending after failure", state.reissues.get(LEGACY)?.email_status === "pending");
  emailFail = false;
  const r2 = await verify(env, LEGACY);
  check("reissue retried + sent on next verify",
    emailCalls === before + 2 && r2.body?.replacement_sent === true, `calls=${emailCalls - before}`);
  check("retry resends SAME stored key", lastEmailKey === storedKey && !!storedKey);
  check("reissue row sent after retry", state.reissues.get(LEGACY)?.email_status === "sent");
  const r3 = await verify(env, LEGACY);
  check("no third email once sent", emailCalls === before + 2 && r3.body?.replacement_sent === false);
  check("resent signed key itself verifies", (await verify(env, storedKey)).body?.ok === true);
}
// 6 $0 no key / paid issues / replay
{ const { env, state } = fresh();
  const zero = { id: "evt0", type: "checkout.session.completed", data: { object:
    { id: "cs_0", payment_status: "no_payment_required", amount_total: 0, currency: "usd",
      customer_details: { email: "z@example.com" } } } };
  const zr = await (await stripeReq(env, zero)).json();
  check("$0 no_payment_required issues no key, no email row", !state.bySession.has("cs_0") && zr.ignored === "filter");
  const zeroPaid = { id: "evt0b", type: "checkout.session.completed", data: { object:
    { id: "cs_0b", payment_status: "paid", amount_total: 0, currency: "usd",
      customer_details: { email: "z@example.com" } } } };
  await stripeReq(env, zeroPaid);
  check("$0 paid-status issues no key", !state.bySession.has("cs_0b"));
  const ev = { id: "evt1", type: "checkout.session.completed", data: { object:
    { id: "cs_1", payment_status: "paid", amount_total: 1499, currency: "usd",
      payment_intent: "pi_9", customer_details: { email: "b@example.com" } } } };
  const before = emailCalls;
  await stripeReq(env, ev); await stripeReq(env, ev);
  check("paid $14.99 replay: one key, one email", state.bySession.has("cs_1") && emailCalls === before + 1);
  check("issued key verifies + strict shape", (await verify(env, state.bySession.get("cs_1").license_key)).body?.ok === true);
}
// 7 dispute-won only chargeback
{ const { env, state } = fresh();
  state.revocations.set(sha(LEGACY), "refund");
  const r = await (await stripeReq(env, { id: "evt_d1", type: "charge.dispute.closed",
    data: { object: { status: "won", payment_intent: "pi_1" } } })).json();
  check("dispute-won does NOT clear refund revocation",
    state.revocations.get(sha(LEGACY)) === "refund" && r.unrevoked === 0, JSON.stringify(r));
  check("still revoked after dispute-won", (await verify(env, LEGACY)).body?.code === "revoked");
  state.revocations.set(sha(LEGACY), "chargeback");
  const r2 = await (await stripeReq(env, { id: "evt_d2", type: "charge.dispute.closed",
    data: { object: { status: "won", payment_intent: "pi_1" } } })).json();
  check("dispute-won clears chargeback revocation", !state.revocations.has(sha(LEGACY)) && r2.unrevoked === 1);
  state.revocations.set(sha(LEGACY), "fraud");
  await stripeReq(env, { id: "evt_d3", type: "charge.dispute.closed",
    data: { object: { status: "won", payment_intent: "pi_1" } } });
  check("dispute-won does NOT clear fraud revocation", state.revocations.get(sha(LEGACY)) === "fraud");
  const r4 = await (await stripeReq(env, { id: "evt_d4", type: "charge.dispute.closed",
    data: { object: { status: "lost", payment_intent: "pi_1" } } })).json();
  check("dispute-lost unrevokes nothing", state.revocations.get(sha(LEGACY)) === "fraud" && r4.ignored === "dispute_closed_lost");
}
console.log(`\n${pass} pass / ${fail} fail  (worker: ${process.env.WORKER})`);
process.exit(fail ? 1 : 0);
