"""Zoe bench (able to fail): patched license.py with stubbed db/events/errors."""
import base64, hashlib, hmac, importlib.util, json, os, sys, types
pkg = types.ModuleType("idirector"); pkg.__path__ = []
sys.modules["idirector"] = pkg
for name, attrs in [("db", {"Database": object}), ("events", {"EventLog": object}),
                    ("errors", {"InvalidError": type("InvalidError", (Exception,), {}),
                                "BlockedError": type("BlockedError", (Exception,), {})})]:
    m = types.ModuleType(f"idirector.{name}")
    for k, v in attrs.items(): setattr(m, k, v)
    sys.modules[f"idirector.{name}"] = m
spec = importlib.util.spec_from_file_location(
    "idirector.license",
    os.path.expanduser("~/workspace/idirector-dec18-license-bypass-fix/patched/idirector/license.py"))
lic = importlib.util.module_from_spec(spec); spec.loader.exec_module(lic)
S = "bench-secret-not-real"
def sign(payload, secret=S):
    body = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b"=").decode()
    sig = hmac.new(secret.encode(), f"IDIR1.{body}".encode(), hashlib.sha256).digest()
    return f"IDIR1.{body}.{base64.urlsafe_b64encode(sig).rstrip(b'=').decode()}"
base = {"p": "idirector", "e": "studio-command", "term": "perpetual", "kid": "k1",
        "iat": 1766000000, "ref": "0123456789abcdef", "n": "nonce12345"}
good = sign(base)
p = f = 0
def check(name, cond, detail=""):
    global p, f
    p, f = p + bool(cond), f + (not cond)
    print(f"{'PASS' if cond else 'FAIL'} {name}" + (f" :: {detail}" if detail else ""))
check("perpetual validates +10y (now ignored)", lic.validate_license_key(good, S, now=1766000000 + 10*365*86400))
check("tampered refused", lic.validate_license_key_detailed(good[:-2] + "AA", S)["code"] == "tampered")
check("wrong_product distinct", lic.validate_license_key_detailed(sign({**base, "p": "x"}), S)["code"] == "wrong_product")
check("wrong_edition distinct", lic.validate_license_key_detailed(sign({**base, "e": "basic"}), S)["code"] == "wrong_edition")
check("exp refused (365 retired)", not lic.validate_license_key(sign({**base, "exp": 9999999999}), S))
check("future iat refused", not lic.validate_license_key(sign({**base, "iat": 9999999999}), S),
      str(lic.validate_license_key_detailed(sign({**base, "iat": 9999999999}), S)))
check("prev-kid key verifies during rotation (Worker parity)",
      lic.validate_license_key(sign({**base, "kid": "k0"}), S),
      str(lic.validate_license_key_detailed(sign({**base, "kid": "k0"}), S)))
check("no secret = server_not_configured", lic.validate_license_key_detailed(good, None)["code"] == "server_not_configured")
# Service with no env secret: must fail closed, not invent ephemeral secret
os.environ.pop("IDIRECTOR_LICENSE_SECRET", None)
class DB:
    def get_license_state(self): return {"demo": False, "license_key": "IDR-AAAA-AAAA-AAAA-AAAA", "activated_at": "x"}
svc = lic.LicenseService(DB(), object())
check("service absent secret fail-closed (no ephemeral)", svc.secret_source != "ephemeral_in_memory",
      f"source={svc.secret_source} slot={svc.slot_status()}")
check("stored fake legacy shape NOT licensed", svc._licensed() is False,
      "shape-only stored Licensed: planted IDR-AAAA stays Licensed offline")
print(f"\n{p} pass / {f} fail"); sys.exit(1 if f else 0)
