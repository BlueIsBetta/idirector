// Bench (able to fail): Worker canonical JSON parity with Python.
// Usage: node bench-zoe-clara-worker.mjs <path-to-worker.js>
// Exit 1 on any FAIL. Bench-only secret literal; no deploy, no network
// (fetch to Resend is never reached: only /verify signed/legacy-unknown).
import { createHmac } from "node:crypto";
import { pathToFileURL } from "node:url";

if (!process.argv[2]) { console.error("BLOCKED: prepared Worker mirror not in tree/not deployed; pass /path/to/worker.js"); process.exit(2); }
const worker = (await import(pathToFileURL(process.argv[2]).href)).default;
const SECRET = "bench-only-secret-not-a-real-key";
const NOW = Math.floor(Date.now() / 1000);
let fails = 0;
function check(name, got, want) {
  const ok = got === want;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: got=${got} want=${want}`);
  if (!ok) fails++;
}
const b64 = (b) => Buffer.from(b).toString("base64url");
function mint(payloadText, secret = SECRET) {
  const body = b64(payloadText);
  const sig = createHmac("sha256", secret).update(`IDIR1.${body}`).digest();
  return `IDIR1.${body}.${b64(sig)}`;
}
function payload(over = {}) {
  return { p: "idirector", e: "studio-command", term: "perpetual",
    kid: "k1", iat: NOW - 60, ref: "0123456789abcdef", n: "abcdefghijkl",
    ...over };
}
// The one canonical form: sorted keys, compact, ensure-ascii escaping
// (identical to Python json.dumps(..., separators, sort_keys=True)).
function canonical(p) {
  const sorted = {};
  for (const k of Object.keys(p).sort()) sorted[k] = p[k];
  return JSON.stringify(sorted).replace(/[\u007f-\uffff]/g,
    (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}
// Fake D1: rate-limit upsert returns count 1; revocation/legacy lookups miss.
const env = {
  LICENSE_SIGNING_SECRET: SECRET,
  LEGACY_TRANSITION_END: "2027-12-18T00:00:00Z",
  DB: { prepare(sql) { return { bind() { return {
    async first() {
      return sql.includes("verify_attempts") ? { count: 1 } : null;
    },
    async run() { return { meta: { changes: 0 } }; },
    async all() { return { results: [] }; },
  }; } }; } },
};
async function verify(key, e = env) {
  const res = await worker.fetch(new Request("https://x/verify", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ key }),
  }), e);
  const data = await res.json();
  return data.ok ? "ok" : data.code;
}

check("canonical-sorted verifies", await verify(mint(canonical(payload()))), "ok");
check("insertion-order (pre-patch Worker mint) tampered",
  await verify(mint(JSON.stringify(payload()))), "tampered");
check("whitespace payload tampered",
  await verify(mint(JSON.stringify(payload(), null, 2))), "tampered");
check("duplicate-key payload tampered",
  await verify(mint(canonical(payload()).slice(0, -1) + ',"p":"idirector"}')),
  "tampered");
check("unicode-escaped value tampered",
  await verify(mint(canonical(payload()).replace('"idirector"', '"\\u0069director"'))),
  "tampered");
check("future iat tampered",
  await verify(mint(canonical(payload({ iat: NOW + 10 * 365 * 86400 })))),
  "tampered");
check("extra field tampered",
  await verify(mint(canonical({ ...payload(), exp: 9999999999 }))), "tampered");
const noN = payload(); delete noN.n;
check("missing field tampered", await verify(mint(canonical(noN))), "tampered");
check("short nonce tampered",
  await verify(mint(canonical(payload({ n: "abcdefgh" })))), "tampered");
check("long kid tampered",
  await verify(mint(canonical(payload({ kid: "k".repeat(33) })))), "tampered");
check("wrong product signed",
  await verify(mint(canonical(payload({ p: "other" })))), "wrong_product");
check("wrong edition signed",
  await verify(mint(canonical(payload({ e: "basic" })))), "wrong_edition");
check("wrong term signed tampered",
  await verify(mint(canonical(payload({ term: "annual" })))), "tampered");
check("unknown kid tampered",
  await verify(mint(canonical(payload({ kid: "k9" })))), "tampered");
check("bad sig tampered",
  await verify(mint(canonical(payload()), "other-bench-secret")), "tampered");
const good = mint(canonical(payload()));
check("padded sig malformed", await verify(good + "="), "malformed");
check("non-json payload malformed", await verify(mint("not json")), "malformed");
check("array payload malformed", await verify(mint("[1,2]")), "malformed");
check("fake legacy unknown (exact-record only)",
  await verify("IDR-AAAA-AAAA-AAAA-AAAA"), "legacy_unknown");
// Structural verdicts must not depend on server configuration (Python parity):
const noSecret = { ...env, LICENSE_SIGNING_SECRET: undefined };
check("malformed before secret check", await verify("bogus", noSecret), "malformed");
check("canonical valid, no secret",
  await verify(mint(canonical(payload())), noSecret), "server_not_configured");
check("unknown kid, no secret, still tampered",
  await verify(mint(canonical(payload({ kid: "k9" }))), noSecret), "tampered");

console.log(`\n${fails} FAIL`);
process.exit(fails ? 1 : 0);
