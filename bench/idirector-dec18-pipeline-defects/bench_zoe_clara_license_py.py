"""Bench (able to fail): Worker<->Python canonical JSON parity + stored
fake legacy acceptance. Parent: run in a clean clone / patched tree only.

Usage: python3 bench_zoe_clara_license_py.py <repo-or-patched-root>
  root = full repo root (license.py imports .db/.events/.errors), run
  before applying license.patch (expect FAILs) and after (expect 0).
Exit 1 if any check fails. Test secret is a bench-only literal.
"""
import base64, hashlib, hmac, json, os, sys, time

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
sys.path.insert(0, ROOT)
os.environ.pop("LICENSE_SIGNING_KID", None)
os.environ.pop("LICENSE_SIGNING_KID_PREV", None)

from idirector.license import (  # noqa: E402
    LicenseService, issue_license_key, validate_license_key_detailed)

SECRET = "bench-only-secret-not-a-real-key"
NOW = int(time.time())
fails = []

def check(name, got, want):
    ok = got == want
    print(f"{'PASS' if ok else 'FAIL'} {name}: got={got!r} want={want!r}")
    if not ok:
        fails.append(name)

def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()

def mint(payload_bytes, secret=SECRET):
    body = b64(payload_bytes)
    sig = hmac.new(secret.encode(), f"IDIR1.{body}".encode(),
                   hashlib.sha256).digest()
    return f"IDIR1.{body}.{b64(sig)}"

def payload(**over):
    p = {"p": "idirector", "e": "studio-command", "term": "perpetual",
         "kid": "k1", "iat": NOW - 60, "ref": "0123456789abcdef",
         "n": "abcdefghijkl"}
    p.update(over)
    return p

def canonical(p):  # the one canonical form both verifiers must share
    return json.dumps(p, separators=(",", ":"), sort_keys=True).encode()

def code(key, secret=SECRET):
    return validate_license_key_detailed(key, secret)["code"]

# --- canonical parity -------------------------------------------------
# Worker pre-patch emitted JSON.stringify insertion order p,e,term,kid,
# iat,ref,n; Python canonical is sort_keys. A Worker-issued key must
# verify in Python after the patch (Worker emits canonical bytes).
check("canonical-sorted verifies", code(mint(canonical(payload()))), "ok")
worker_order = json.dumps(payload(), separators=(",", ":")).encode()
check("worker-insertion-order is NOT canonical (tampered)",
      code(mint(worker_order)), "tampered")
check("python-issued verifies", code(issue_license_key(SECRET)), "ok")
issued_body = issue_license_key(SECRET).split(".")[1]
issued_raw = base64.urlsafe_b64decode(issued_body + "=" * (-len(issued_body) % 4))
check("python-issued payload is canonical bytes",
      issued_raw, canonical(json.loads(issued_raw)))
check("whitespace payload tampered",
      code(mint(json.dumps(payload(), sort_keys=True).encode())), "tampered")
dup = canonical(payload())[:-1] + b',"p":"idirector"}'
check("duplicate-key payload tampered", code(mint(dup)), "tampered")
esc = canonical(payload()).replace(b'"idirector"', b'"\\u0069director"')
check("unicode-escaped value tampered", code(mint(esc)), "tampered")
check("future iat tampered",
      code(mint(canonical(payload(iat=NOW + 10 * 365 * 86400)))), "tampered")
check("float iat tampered",
      code(mint(canonical(payload()).replace(
          str(NOW - 60).encode(), b"1700000000.0"))), "tampered")
check("extra field tampered",
      code(mint(canonical({**payload(), "exp": 9999999999}))), "tampered")
p = payload(); del p["n"]
check("missing field tampered", code(mint(canonical(p))), "tampered")
check("short nonce tampered",
      code(mint(canonical(payload(n="abcdefgh")))), "tampered")
check("long kid tampered",
      code(mint(canonical(payload(kid="k" * 33)))), "tampered")
check("unicode kid tampered",
      code(mint(canonical(payload(kid="ké")))), "tampered")
check("wrong product signed", code(mint(canonical(payload(p="other")))),
      "wrong_product")
check("wrong edition signed", code(mint(canonical(payload(e="basic")))),
      "wrong_edition")
check("wrong term signed tampered",
      code(mint(canonical(payload(term="annual")))), "tampered")
check("unknown kid tampered",
      code(mint(canonical(payload(kid="k9")))), "tampered")
check("bad sig tampered",
      code(mint(canonical(payload()), secret="other-bench-secret")),
      "tampered")
# encoding classification must match the Worker: malformed, not tampered
good = mint(canonical(payload()))
parts = good.split(".")
check("padded sig malformed", code(good + "="), "malformed")
noncanon_sig = parts[2][:-1] + ("B" if parts[2][-1] in "AEIMQUYcgkosw048" else "A")
check("non-canonical sig b64 malformed",
      code(".".join([parts[0], parts[1], noncanon_sig])), "malformed")
check("utf16 payload malformed",
      code(mint(canonical(payload()).decode().encode("utf-16"))), "malformed")
check("non-json payload malformed", code(mint(b"not json")), "malformed")
check("array payload malformed", code(mint(b"[1,2]")), "malformed")
check("legacy activate code", code("IDR-AAAA-AAAA-AAAA-AAAA"), "legacy")
check("malformed before secret check", code("bogus", secret=None), "malformed")
check("canonical valid, no secret",
      code(mint(canonical(payload())), secret=None), "server_not_configured")

# --- stored fake legacy / stored shape --------------------------------
class StubDB:
    def __init__(self, key):
        self.key = key
    def get_license_state(self):
        return {"demo": False, "license_key": self.key,
                "activated_at": "2026-12-18T00:00:00Z",
                "director_label": "Director"}
    def query_one(self, sql, params=()):
        return {"n": 0}

class StubEvents:
    def record(self, *a, **k): pass

def stored_state(key):
    return LicenseService(StubDB(key), StubEvents(), secret=SECRET).state()

for fake in ("IDR-AAAA-AAAA-AAAA-AAAA", "idr-aaaa-aaaa-aaaa-aaaa",
             "IDR-2345-6789-ABCD-EFGH"):
    st = stored_state(fake)
    check(f"stored fake legacy {fake} is demo", st["demo"], True)
    check(f"stored fake legacy {fake} cap applies",
          st["demo_cap"]["applies"], True)
check("stored fake legacy flagged for reactivation",
      stored_state("IDR-AAAA-AAAA-AAAA-AAAA")
      .get("stored_legacy_needs_reactivation"), True)
svc = LicenseService(StubDB("IDR-AAAA-AAAA-AAAA-AAAA"), StubEvents(),
                     secret=SECRET)
check("stored fake legacy cannot download", svc.can_download(), False)
real = issue_license_key(SECRET)
check("stored real signed licensed", stored_state(real)["licensed"], True)
check("stored wrong-product signed is demo",
      stored_state(mint(canonical(payload(p="other"))))["demo"], True)
check("stored empty-object signed shape is demo",
      stored_state(mint(b"{}"))["demo"], True)
check("stored unsorted signed shape is demo",
      stored_state(mint(worker_order))["demo"], True)

print(f"\n{len(fails)} FAIL" + (f": {fails}" if fails else ""))
sys.exit(1 if fails else 0)
