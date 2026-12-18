# Devon QA bench (score 0): backend perpetual verifier, simulated future dates.
import importlib.util, pathlib, sys, time, types
# stub package deps so license.py loads standalone
for name in ("idirector", "idirector.db", "idirector.events", "idirector.errors"):
    sys.modules[name] = types.ModuleType(name)
sys.modules["idirector.db"].Database = object
sys.modules["idirector.events"].EventLog = object
class E(Exception):
    def __init__(self, msg, *a, **k): super().__init__(msg)
sys.modules["idirector.errors"].InvalidError = E
sys.modules["idirector.errors"].BlockedError = E
path = pathlib.Path(__file__).parent.parent / "idirector" / "license.py"
spec = importlib.util.spec_from_file_location("idirector.license", path)
lic = importlib.util.module_from_spec(spec); spec.loader.exec_module(lic)

S = "bench-test-secret-not-real"
results = []
def check(name, cond): results.append(cond); print(("PASS " if cond else "FAIL ") + name)
key = lic.issue_license_key(S, order_ref="cs_test_123")
check("signed format", key.startswith("IDIR1."))
now = int(time.time())
for years in (0, 1, 5, 10):
    v = lic.validate_license_key_detailed(key, S, now=now + years * 365 * 86400)
    check(f"perpetual at +{years}yr", v["ok"] and v["term"] == "perpetual")
check("tampered distinct", lic.validate_license_key_detailed(key[:-2] + "AA", S)["code"] == "tampered")
check("wrong secret tampered", lic.validate_license_key_detailed(key, "other")["code"] == "tampered")
check("legacy distinct not accepted", lic.validate_license_key_detailed("IDR-AAAA-BBBB-CCCC-DDDD", S)["code"] == "legacy")
check("malformed distinct", lic.validate_license_key_detailed("bogus", S)["code"] == "malformed")
check("no 365 ttl param", "ttl_seconds" not in lic.issue_license_key.__code__.co_varnames)
print(f"\n{sum(results)} pass / {len(results)-sum(results)} fail")
sys.exit(0 if all(results) else 1)
