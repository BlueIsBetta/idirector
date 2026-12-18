#!/usr/bin/env python3
"""Finn/Zoe bench: L43 (30) + Golden (6) on c448b87. Bench only, score 0.
Probes assert SECURE behavior: FAIL pre-patch, PASS post-patch."""
import json, os, sys, tempfile, pathlib
LEG = pathlib.Path(__file__).resolve().parent
REPO = LEG / "repo"
sys.path.insert(0, str(REPO))
MANIFEST_FP = "c436637bdc5e426f3fa05280157de9cdb15b200910e49e0947dfefe0092731da"
results = []
def rec(name, ok, detail=""):
    results.append((name, bool(ok), str(detail)[:500]))
    print(f"{'PASS' if ok else 'FAIL'} {name} {detail}")

from idirector.checks import (CheckRunner, load_gate_definitions,
    substitute_placeholders, tree_fingerprint, validate_manual_evidence,
    BUILDER_SEATS)
from idirector.teams import builder_seats, roster
from idirector.db import Database
from idirector.events import EventLog
from idirector.gates import GateService
from idirector.errors import BlockedError
from idirector.golden_parity import run_matrix, tree_fingerprint as gp_fp

# --- definitions / SEAT ---
l43 = load_gate_definitions("l43"); gold = load_gate_definitions("golden_parity")
rec("defs.l43_denominator_30", len(l43) == 30, len(l43))
rec("defs.golden_denominator_6", len(gold["checks"]) == 6 and gold["denominator"] == 6)
rec("defs.golden_zero_tolerances", gold["tolerances"] == {"differing_files":0,"only_in_staging":0,"only_in_golden":0} and gold["comparison_rules"]["allowed_differences"] == [])
rec("roster.exact_15", builder_seats() == BUILDER_SEATS and [r["name"] for r in roster()] == BUILDER_SEATS, builder_seats())
runner = CheckRunner(); seat_pass = 0
for d in l43:
    if d["id"].endswith("-SEAT"):
        r = runner.run(d, {"candidate_path": str(REPO)})
        seat_pass += r["status"] == "PASS"
        print(" ", d["id"], r["status"])
rec("l43.seat_15_of_15", seat_pass == 15, seat_pass)

fp = tree_fingerprint(str(REPO))
print("tree_fingerprint(clone)=", fp)
print("manifest_fingerprint   =", MANIFEST_FP)
rec("probeA.fingerprint_excludes_git", fp != "317b8de394bb61cfffcece6223b2fed57d5f84ffe0e00eb91c14935b79182b18", fp+" (pre-patch excl-.git == manifest c436.., proven in report; post-patch fp changes, remint owed)")
cnt, gfp = gp_fp(REPO)
print("golden_parity fingerprint", cnt, gfp)
rec("probeA2.golden_matrix_fingerprint_216_files", gfp == fp and cnt == 216, f"{cnt} {gfp}")

with tempfile.TemporaryDirectory() as tmp:
    db = Database(os.path.join(tmp, "t.db")); svc = GateService(db, EventLog(db))
    ev = os.path.join(tmp, "evidence"); os.makedirs(ev)
    shared = os.path.join(tmp, "shared-state.json"); pathlib.Path(shared).write_text("{}")
    cfg = {"evidence_root": ev,
           "regression": {"candidate_path": str(REPO), "candidate_fingerprint": fp},
           "candidate": {"staging_path": None, "production_path": None, "golden_path": None},
           "l43": {"mode": "parallel_team", "team_members": BUILDER_SEATS, "shared_state_path": shared},
           "golden_parity": {}}
    rep = svc.run_l43(cfg)
    print("run_l43 counts", rep["counts"], "status", rep["status"], "blockers", rep["blockers"])
    for c in rep["checks"]: print(" ", c["id"], c["status"])
    rec("l43.gate_15pass_15blocked_0fail", rep["counts"] == {"total":30,"passed":15,"failed":0,"blocked":15,"unrun":0,"denominator":30}, rep["counts"])
    try:
        svc.run_l43({**cfg, "l43": {**cfg["l43"], "mode": "solo"}}); rec("l43.solo_refused", False)
    except BlockedError as e: rec("l43.solo_refused", "solo" in str(e), e)
    grep = svc.run_golden_parity(cfg)
    print("run_golden unbound counts", grep["counts"], grep["status"], grep["blockers"])
    for c in grep["checks"]: print(" ", c["id"], c["status"], c["details"])
    rec("golden.unbound_0pass_6blocked", grep["counts"]["passed"] == 0 and grep["counts"]["blocked"] == 6, grep["counts"])
    db.close()

# --- behavior matrix ---
m = run_matrix()
print("matrix", m["counts"], "of", m["denominator"], m["candidate_file_count_pre_remint"], m["candidate_fingerprint_pre_remint"])
for r in m["rows"]: print(" ", r["id"], r["result"], r["gap"] or "")
rec("golden.matrix_21_0_2_of_23", m["counts"] == {"pass":21,"fail":0,"blocked":2} and m["denominator"] == 23, m["counts"])

# --- Probe C: fabricated L43 parallel evidence must be rejected ---
ctx = {"evidence_root": "/tmp/ev", "shared_state_path": "/tmp/shared.json", "candidate_fingerprint": fp}
par = next(d for d in l43 if d["id"] == "L43-ELIAS-PARALLEL")
sub, un = substitute_placeholders(par, ctx)
fake = {"check_id":"L43-ELIAS-PARALLEL","member":"Elias","mode":"parallel_team",
        "task_id":"t1","started_at":"2026-12-18T12:00:00+00:00",
        "finished_at":"2026-12-18T11:00:00+00:00",  # finishes before start
        "overlapping_seats":["Nobody","Elias","Nobody"],
        "shared_state_path":"/tmp/shared.json","candidate_fingerprint":fp,
        "evidence_label":"live","result":"pass",
        "recorded_at":"2026-12-18T12:05:00+00:00","recorded_by":"bench-probe"}
probs = validate_manual_evidence(sub, fake)
print("probeC problems", probs)
rec("probeC.fake_parallel_rejected", len(probs) >= 2, probs)
good = {**fake, "finished_at":"2026-12-18T12:10:00+00:00", "overlapping_seats":["Clara","Finn"]}
rec("probeC.good_parallel_shape_accepted", validate_manual_evidence(sub, good) == [], validate_manual_evidence(sub, good))

# --- Probe B/D: GOLD-05 'none' must not smuggle tolerances; allowed list covers only_in ---
def golden_run(decision, allowed, tolerances, extra_staging=False):
    with tempfile.TemporaryDirectory() as tmp:
        staging = pathlib.Path(tmp)/"staging"; golden = pathlib.Path(tmp)/"golden"
        staging.mkdir(); golden.mkdir()
        (staging/"a.txt").write_text("new"); (golden/"a.txt").write_text("old")
        (staging/"same.txt").write_text("x"); (golden/"same.txt").write_text("x")
        if extra_staging: (staging/"added.txt").write_text("added")
        ev = pathlib.Path(tmp)/"ev"; ev.mkdir()
        base = {"candidate_fingerprint": fp, "evidence_label":"director_decision",
                "result":"pass","recorded_at":"2026-12-18T12:00:00+00:00","recorded_by":"bench-probe"}
        (ev/"gold-05.json").write_text(json.dumps({**base,"check_id":"GOLD-05",
            "decision":decision,"decision_ref":"probe","decided_by":"Director",
            "allowed_differences":allowed,"tolerances":tolerances}))
        db = Database(os.path.join(tmp,"t.db")); svc = GateService(db, EventLog(db))
        cfg = {"evidence_root":str(ev),
               "regression":{"candidate_path":str(REPO),"candidate_fingerprint":fp},
               "candidate":{"staging_path":str(staging),"production_path":str(REPO),"golden_path":str(golden)},
               "golden_parity":{}}
        rep = svc.run_golden_parity(cfg); db.close()
        return {c["id"]:c for c in rep["checks"]}, rep
rows, rep = golden_run("none", ["a.txt"], {"differing_files":99,"only_in_staging":99,"only_in_golden":99})
print("probeB GOLD-04", rows["GOLD-04"]["status"], rows["GOLD-04"]["details"])
rec("probeB.gold05_none_cannot_pass_diff", rows["GOLD-04"]["status"] == "FAIL", rows["GOLD-04"]["status"])
rows, rep = golden_run("allowed_differences_approved", ["a.txt","added.txt"],
                       {"differing_files":0,"only_in_staging":0,"only_in_golden":0}, extra_staging=True)
print("probeD GOLD-04", rows["GOLD-04"]["status"], rows["GOLD-04"]["details"])
rec("probeD.allowed_list_covers_only_in_staging", rows["GOLD-04"]["status"] == "PASS", rows["GOLD-04"]["status"])
rows, rep = golden_run("allowed_differences_approved", [], {"differing_files":True})
print("probeB2 bool tolerance GOLD-04", rows["GOLD-04"]["status"], rows["GOLD-04"]["details"].get("tolerances"))
rec("probeB2.bool_tolerance_rejected", rows["GOLD-04"]["status"] == "FAIL", rows["GOLD-04"]["details"].get("tolerances"))

# --- Probe E: substituted definitions weakening pinned parameters must be rejected ---
with tempfile.TemporaryDirectory() as tmp:
    weak = json.loads(json.dumps(gold))
    for c in weak["checks"]:
        if c["id"] == "GOLD-05":
            c["parameters"]["expected_any_of"]["decided_by"] = ["Eve"]
            c["parameters"]["allowed_evidence_labels"] = ["bench"]
    weak["tolerances"] = {"differing_files":999,"only_in_staging":999,"only_in_golden":999}
    p = os.path.join(tmp,"golden.json"); pathlib.Path(p).write_text(json.dumps(weak))
    try:
        load_gate_definitions("golden_parity", p); rec("probeE.weakened_golden_defs_rejected", False, "loaded")
    except Exception as e: rec("probeE.weakened_golden_defs_rejected", True, e)
    weak43 = json.loads(json.dumps(l43))
    for c in weak43:
        if c["id"].endswith("-SEAT"): c["parameters"]["needle"] = "e"
        if c["id"].endswith("-PARALLEL"): c["parameters"]["allowed_evidence_labels"] = ["bench"]
    p2 = os.path.join(tmp,"l43.json"); pathlib.Path(p2).write_text(json.dumps(weak43))
    try:
        load_gate_definitions("l43", p2); rec("probeE2.weakened_l43_defs_rejected", False, "loaded")
    except Exception as e: rec("probeE2.weakened_l43_defs_rejected", True, e)

fails = [n for n,ok,_ in results if not ok]
print(f"\nBENCH {sum(ok for _,ok,_ in results)} pass / {len(fails)} fail / {len(results)} total; fails={fails}")
sys.exit(1 if fails else 0)
