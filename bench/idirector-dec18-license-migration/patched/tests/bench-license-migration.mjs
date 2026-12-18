// Devon QA bench (score 0): worker issuer/verifier with mock D1, test secret only.
// HISTORICAL prepared-mirror bench; Worker not in tree/not deployed.
if (!process.env.WORKER) { console.error("BLOCKED: prepared Worker mirror not in tree/not deployed; set WORKER=/path/to/worker.js"); process.exit(2); }
const worker = (await import(process.env.WORKER)).default;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}`); };

const issued = new Map(); // license_key -> buyer_email
issued.set("IDR-AAAA-BBBB-CCCC-DDDD", "legacy@example.com");
const revocations = new Set();
const reissues = new Map();
const emails = [];
globalThis.fetch = async (url, opts) => { emails.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({ id: "test" }) }; };
const env = {
  LICENSE_SIGNING_SECRET: "bench-test-secret-not-real",
  RESEND_API_KEY: "bench", STRIPE_WEBHOOK_SECRET: "bench",
  LEGACY_TRANSITION_END: "2027-12-18",
  DB: { prepare(sql) { return { bind(...a) { this.a = a; return this; },
    async first() {
      if (sql.includes("license_revocations")) return revocations.has(this.a[0]) ? { reason: "refund" } : null;
      if (sql.includes("license_reissues")) return reissues.has(this.a[0]) ? { legacy_key: this.a[0] } : null;
      if (sql.includes("issued_keys")) { const e = issued.get(this.a[0]); return e ? { buyer_email: e } : null; }
      return null;
    },
    async run() {
      if (sql.includes("license_reissues")) reissues.set(this.a[0], this.a[2]);
      if (sql.includes("INSERT INTO issued_keys")) issued.set(this.a[3], this.a[2]);
      return {};
    } }; } },
};
const verify = async (key, e = env) => {
  const r = await worker.fetch(new Request("https://licenses.getidirector.com/verify",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key }) }), e);
  return { status: r.status, body: await r.json() };
};
// issue via legacy reissue path to obtain a signed key end-to-end
let r = await verify("IDR-AAAA-BBBB-CCCC-DDDD");
check("legacy exact D1 accepted", r.body.ok && r.body.legacy);
check("replacement email sent signed perpetual", emails.length === 1 && /IDIR1\./.test(emails[0].text) && /does not expire/.test(emails[0].text) && /keeps working until 2027-12-18/.test(emails[0].text));
const signed = emails[0].text.match(/IDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)[0];
const payload = JSON.parse(Buffer.from(signed.split(".")[1], "base64url").toString());
check("payload term perpetual no exp", payload.term === "perpetual" && !("exp" in payload) && payload.p === "idirector" && payload.e === "studio-command");
r = await verify(signed); check("signed verifies", r.body.ok && !r.body.legacy);
r = await verify(signed.slice(0, -2) + "AA"); check("tampered distinct", r.body.code === "tampered");
r = await verify("IDR-ZZZZ-ZZZZ-ZZZZ-ZZZZ"); check("legacy non-record distinct", r.body.code === "legacy_unknown");
r = await verify("bogus"); check("malformed distinct", r.body.code === "malformed");
r = await verify("IDR-AAAA-BBBB-CCCC-DDDD", { ...env, LEGACY_TRANSITION_END: "2020-01-01" });
check("legacy past window distinct, no expired accusation", r.body.code === "legacy_past_window" && !/expired key/i.test(r.body.message));
const { createHash } = await import("node:crypto");
revocations.add(createHash("sha256").update(signed).digest("hex"));
r = await verify(signed); check("revoked distinct + support", r.body.code === "revoked" && /licenses@getidirector\.com/.test(r.body.message));
revocations.clear();
r = await verify(signed, { ...env, LICENSE_SIGNING_SECRET: undefined });
check("secret absent fail-closed distinct", r.body.code === "server_not_configured");
console.log(`\n${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
