"""Bench for strict IDIR1 payload schema. Able to FAIL: every case is
asserted with its exact verdict code; any mismatch exits nonzero.
Most invalid cases are VALIDLY SIGNED with a bench-only dummy secret,
so only the schema/canonical/future-iat rules can reject them.
Usage: python3 bench_license_strict.py [path-to-license.py]
Default path is the shared clone (read/import only, never written);
point it at a patched COPY to prove the patch, and at the unpatched
file to watch it fail (missing/extra/type/future cases pass there).
"""
import base64, hashlib, hmac, importlib.util, json, os, sys, types

PATH = sys.argv[1] if len(sys.argv) > 1 else "/tmp/idirector-zoe/idirector/license.py"
os.environ["LICENSE_SIGNING_KID"] = "k1"
os.environ.pop("LICENSE_SIGNING_KID_PREV", None)

# Stub the package siblings so license.py loads without executing the
# package __init__ or any db/events code.
for name in ("idirector", "idirector.db", "idirector.events", "idirector.errors"):
    sys.modules[name] = types.ModuleType(name)
sys.modules["idirector.db"].Database = object
sys.modules["idirector.events"].EventLog = object
class _Err(Exception):
    def __init__(self, msg, *a, **kw): super().__init__(msg)
sys.modules["idirector.errors"].InvalidError = _Err
sys.modules["idirector.errors"].BlockedError = _Err
spec = importlib.util.spec_from_file_location("idirector.license", PATH)
lic = importlib.util.module_from_spec(spec); spec.loader.exec_module(lic)

SECRET = b"bench-only-dummy-secret-not-real"
NOW = 1_800_000_000
def b64(d): return base64.urlsafe_b64encode(d).rstrip(b"=").decode()
def sign_raw(payload_bytes, secret=SECRET):
    body = b64(payload_bytes)
    sig = hmac.new(secret, f"IDIR1.{body}".encode(), hashlib.sha256).digest()
    return f"IDIR1.{body}.{b64(sig)}"
def sign(payload, secret=SECRET):
    return sign_raw(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode(), secret)
BASE = {"p": "idirector", "e": "studio-command", "term": "perpetual",
        "kid": "k1", "iat": NOW - 60, "ref": "0123456789abcdef", "n": "Ab3_-xY9zQ01"}
def variant(**kw):
    p = dict(BASE); p.update(kw); return sign(p)
def without(field):
    p = dict(BASE); del p[field]; return sign(p)

CASES = []  # (name, key, expected_code)
def case(name, key, code): CASES.append((name, key, code))

case("valid exact schema", sign(BASE), "ok")
case("valid iat at now+300 boundary", variant(iat=NOW + 300), "ok")
case("valid perpetual iat 10y ago", variant(iat=NOW - 10 * 365 * 86400), "ok")
case("outer whitespace trimmed (existing)", "  " + sign(BASE) + " ", "ok")
for f in ("p", "e", "term", "kid", "iat", "ref", "n"):
    case(f"signed missing {f}", without(f), "tampered")
case("signed extra field", variant(x=1), "tampered")
case("signed extra exp", variant(exp=NOW + 86400), "tampered")
case("signed p int", variant(p=1), "tampered")
case("signed e null", variant(e=None), "tampered")
case("signed term int", variant(term=1), "tampered")
case("signed kid int", variant(kid=1), "tampered")
case("signed kid empty", variant(kid=""), "tampered")
case("signed kid with space", variant(kid="k 1"), "tampered")
case("signed kid 65 chars", variant(kid="k" * 65), "tampered")
case("signed kid unknown", variant(kid="k2"), "tampered")
case("signed iat string", variant(iat=str(NOW)), "tampered")
case("signed iat float", variant(iat=float(NOW)), "tampered")
case("signed iat bool", variant(iat=True), "tampered")
case("signed iat null", variant(iat=None), "tampered")
case("signed iat zero", variant(iat=0), "tampered")
case("signed iat negative", variant(iat=-1), "tampered")
case("signed iat now+301 future", variant(iat=NOW + 301), "tampered")
case("signed iat far future", variant(iat=NOW + 86400), "tampered")
case("signed ref int", variant(ref=123), "tampered")
case("signed ref uppercase", variant(ref="0123456789ABCDEF"), "tampered")
case("signed ref short", variant(ref="0123abcd"), "tampered")
case("signed ref non-hex", variant(ref="0123456789abcdeg"), "tampered")
case("signed n int", variant(n=123), "tampered")
case("signed n short", variant(n="Ab3_-xY9"), "tampered")
case("signed n long", variant(n="Ab3_-xY9zQ012"), "tampered")
case("signed n padded", variant(n="Ab3_-xY9zQ0="), "tampered")
case("signed wrong product value", variant(p="other"), "wrong_product")
case("signed wrong edition value", variant(e="lite"), "wrong_edition")
case("signed wrong term value", variant(term="365d"), "tampered")
case("unsigned schema-valid bad sig", sign(BASE, b"wrong-secret"), "tampered")
case("unsigned wrong product stays tampered", sign({**BASE, "p": "other"}, b"wrong-secret"), "tampered")
good = sign(BASE); head, body, sig = good.split(".")
case("padded payload segment", f"{head}.{body}=.{sig}", "malformed")
case("padded signature segment", f"{head}.{body}.{sig}=", "malformed")
case("internal whitespace", f"{head}. {body}.{sig}", "malformed")
alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
case("non-canonical sig trailing bits", f"{head}.{body}.{sig[:-1]}{alpha[alpha.index(sig[-1]) + 1]}", "tampered")
case("signed non-canonical JSON spaces", sign_raw(json.dumps(BASE, sort_keys=True).encode()), "tampered")
case("signed non-canonical JSON order", sign_raw(json.dumps(BASE, separators=(",", ":")).encode()), "tampered")
dup = json.dumps(BASE, separators=(",", ":"), sort_keys=True).replace(
    '"p":"idirector"', '"p":"idirector","p":"idirector"').encode()
case("signed duplicate p key", sign_raw(dup), "tampered")
case("signed UTF-16 payload", sign_raw(json.dumps(BASE, separators=(",", ":"), sort_keys=True).encode("utf-16")), "tampered")
case("signed payload array", sign_raw(b"[1,2,3]"), "malformed")
case("short signature", f"{head}.{body}.{b64(b'x' * 31)}", "malformed")

fails = 0
for name, key, want in CASES:
    got = lic.validate_license_key_detailed(key, SECRET, now=NOW)
    ok = got["code"] == want and got["ok"] == (want == "ok")
    fails += 0 if ok else 1
    print(f"{'PASS' if ok else 'FAIL'}  {name}: want {want}, got {got['code']}")
print(f"\n{len(CASES) - fails}/{len(CASES)} pass, {fails} fail  (file: {PATH})")
sys.exit(1 if fails else 0)
