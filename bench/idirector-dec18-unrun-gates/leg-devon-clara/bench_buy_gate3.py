"""Devon/Clara bench: BUY03-08 + Gate3 on exported c448b87 tree.
Bench only = 0 points. No live/clean-profile evidence is created or counted.
Usage: python3 bench_buy_gate3.py /tmp/idirector-c448/tree
"""
import copy, json, os, sys, tempfile
sys.path.insert(0, sys.argv[1])
os.chdir(sys.argv[1])
from idirector.checks import tree_fingerprint, validate_manual_evidence, load_gate_definitions, substitute_placeholders
from idirector.db import Database
from idirector.events import EventLog
from idirector.gates import GateService
from idirector.license import issue_license_key, validate_license_key

FP = "c436637bdc5e426f3fa05280157de9cdb15b200910e49e0947dfefe0092731da"
results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok), detail)); print(("PASS" if ok else "FAIL"), name, detail)

check("tree_fingerprint==manifest", tree_fingerprint(sys.argv[1]) == FP)

with tempfile.TemporaryDirectory() as tmp:
    db = Database(os.path.join(tmp, "g.db")); svc = GateService(db, EventLog(db))
    ev = os.path.join(tmp, "evidence"); os.makedirs(ev)  # fresh, empty: no evidence invented
    cfg = {"regression": {"candidate_path": sys.argv[1], "candidate_fingerprint": FP},
           "evidence_root": ev, "buy8": {"expected_count": 8},
           "gate3": {"candidate_package_path": None, "live_dispatch_endpoint": None}}
    for gate, fn in [("buy8", svc.run_buy8), ("gate3", svc.run_gate3)]:
        rep = fn(copy.deepcopy(cfg))
        print(f"\n{gate} status={rep['status']} counts={rep['counts']}")
        for b in rep["blockers"]: print("  blocker:", b)
        for c in rep["checks"]:
            print(f"  {c['id']} {c['status']} {json.dumps(c['details'])[:220]}")
    db.close()

# Evidence-validator negative probes (must reject; able to fail)
defs = {d["id"]: d for d in load_gate_definitions("buy8")}
ctx = {"candidate_path": sys.argv[1], "candidate_fingerprint": FP, "evidence_root": "/tmp/ev"}
d, un = substitute_placeholders(defs["BUY-06"], ctx)
good = {"check_id": "BUY-06", "candidate_fingerprint": FP, "result": "pass",
        "recorded_at": "2026-12-18T12:00:00Z", "recorded_by": "probe",
        "evidence_label": "clean_profile", "bundle_id": "b1", "zip_bytes": 10,
        "zip_sha256": "a" * 64}
check("validator accepts well-formed shape (shape only, not evidence)", validate_manual_evidence(d, good) == [])
for name, mut in [("bench label rejected", {"evidence_label": "bench"}),
                  ("stale fingerprint rejected", {"candidate_fingerprint": "0" * 64}),
                  ("bool zip_bytes rejected", {"zip_bytes": True}),
                  ("secret field rejected", {"api_key": "x"}),
                  ("bad sha256 rejected", {"zip_sha256": "zz"})]:
    e = dict(good); e.update(mut)
    check(name, len(validate_manual_evidence(d, e)) > 0, str(validate_manual_evidence(d, e)))

# BUY-04 dependency: non-canonical signature variant must be refused.
# 32-byte sig = 43 base64url chars; last char has 2 unused bits, so
# variants in the same group of 4 decode to identical bytes.
key = issue_license_key("bench-fixture-secret", seed="probe")
chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
i = chars.index(key[-1]); variant = key[:-1] + chars[(i & ~3) | ((i + 1) & 3)]
check("issued key validates", validate_license_key(key, "bench-fixture-secret"))
check("non-canonical sig variant refused (BUY-04 wrong-key)", variant != key and not validate_license_key(variant, "bench-fixture-secret"), f"last {key[-1]}->{variant[-1]}")

fails = [r for r in results if not r[1]]
print(f"\nBENCH {len(results)-len(fails)}/{len(results)} pass, {len(fails)} fail (bench=0 points)")
sys.exit(1 if fails else 0)
