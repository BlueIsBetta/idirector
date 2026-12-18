#!/usr/bin/env python3
"""Fail-capable bench for Maya/Devon defects vs production 9c6537d.

Usage: python3 bench_maya_devon.py [repo_path]
Exit 0 only if every check passes. On unpatched 9c6537d it MUST fail
(each defect is exercised behaviourally, not by string presence).
Bench/fixture only: score 0, no live claim.
"""
import json
import os
import sys
import tempfile

REPO = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.getcwd()
sys.path.insert(0, REPO)

RESULTS = []  # (defect, name, ok, detail)


def check(defect, name, fn):
    try:
        ok, detail = fn()
    except Exception as exc:  # noqa: BLE001 - bench records, never hides
        ok, detail = False, f"{type(exc).__name__}: {exc}"
    RESULTS.append((defect, name, bool(ok), str(detail)[:300]))


def good_router(accept_seats=None, prose_artifact=False):
    class Router:
        def route(self, seat, prompt, system=None):
            if prompt.startswith("Review this artifact"):
                ok = True
                if accept_seats is not None:
                    ok = any(f"{s.lower()}.txt" in prompt for s in accept_seats)
                content = json.dumps({
                    "verdict": "accepted" if ok else "rejected",
                    "checks": [{"name": "structured", "passed": ok}],
                    "reasons": [] if ok else ["fixture_reject"]})
            elif prose_artifact:
                content = "I built it, trust me. Here is the code in prose."
            else:
                content = json.dumps({
                    "artifact": f"{seat.lower()}.txt",
                    "files": [{"path": f"{seat.lower()}.txt",
                               "content": f"{seat} contribution"}],
                    "checks": ["built"], "summary": f"{seat} summary"})
            return {"content": content, "provider": "fixture",
                    "model": "fixture-model", "primary_model": "fixture-model",
                    "secondary_model": None, "latency_ms": 1,
                    "fallback_used": False, "fallback_reason": None,
                    "evidence_label": "fixture"}
    return Router()


def make_dispatcher(tmp):
    from idirector.db import Database
    from idirector.dispatch import Dispatcher
    from idirector.events import EventLog
    db = Database(os.path.join(tmp, "t.db"))
    d = Dispatcher(db, EventLog(db))
    p = d.create_project("T", "build a fixture thing")
    d.augment(p["id"], lambda intent, project_id=None:
              {"augmented_spec": {}, "unknowns": []})
    d.approve_intent(p["id"])
    return db, d, p


# ---- Defect 1: grading bogus/string checks ----
def defect1():
    from idirector.reviews import parse_structured_review

    def rev(checks):
        return parse_structured_review(json.dumps(
            {"verdict": "accepted", "checks": checks, "reasons": []}))

    bogus = [
        ("passed_string_false", [{"name": "x", "passed": "false"}]),
        ("passed_string_true", [{"name": "x", "passed": "true"}]),
        ("passed_int_1", [{"name": "x", "passed": 1}]),
        ("passed_missing", [{"name": "x"}]),
        ("passed_none", [{"name": "x", "passed": None}]),
        ("string_check", ["structured"]),
        ("empty_checks", []),
        ("duplicate_names", [{"name": "x", "passed": True},
                             {"name": "x", "passed": True}]),
        ("missing_name", [{"passed": True}]),
        ("non_dict_check", [42]),
    ]
    for name, checks in bogus:
        check("1-grading", name,
              lambda c=checks: (rev(c)["verdict"] == "rejected", rev(c)))
    check("1-grading", "valid_accepted_passes",
          lambda: (rev([{"name": "x", "passed": True}])["verdict"] == "accepted",
                   rev([{"name": "x", "passed": True}])))
    check("1-grading", "failed_check_rejected",
          lambda: (rev([{"name": "x", "passed": False}])["verdict"] == "rejected",
                   rev([{"name": "x", "passed": False}])))


# ---- Defect 2: aggregation 2/15 bundle_ready ----
def defect2():
    from idirector.teams import builder_seats
    with tempfile.TemporaryDirectory() as tmp:
        db, d, p = make_dispatcher(tmp)
        try:
            arts = [{"seat": s, "task_id": f"t-{s}",
                     "content_sha256": "0" * 64,
                     "verdict": "accepted" if i < 2 else "rejected",
                     "files": []}
                    for i, s in enumerate(builder_seats())]
            agg = d._aggregate(p["id"], arts)
            check("2-aggregation", "2of15_not_complete",
                  lambda: (agg.get("complete") is False, agg.get("complete")))
            check("2-aggregation", "2of15_fraction_labelled",
                  lambda: (agg.get("accepted_fraction") == "2/15",
                           agg.get("accepted_fraction")))
            check("2-aggregation", "2of15_incomplete_seats_named",
                  lambda: (len(agg.get("incomplete_seats") or []) == 13,
                           agg.get("incomplete_seats")))
            full = [dict(a, verdict="accepted") for a in arts]
            agg15 = d._aggregate(p["id"], full)
            check("2-aggregation", "15of15_complete",
                  lambda: (agg15.get("complete") is True
                           and agg15.get("accepted_fraction") == "15/15", agg15))
        finally:
            db.close()
    # API: partial dispatch must not land bundle_ready; full must.
    from idirector.api import AppContext, _dispatch_project
    from idirector.config import default_config, write_config
    for label, accept, want_status in (
            ("partial_not_bundle_ready", {"Elias", "Clara"}, "repair"),
            ("full_bundle_ready", None, "bundle_ready")):
        def run(accept=accept, want_status=want_status):
            with tempfile.TemporaryDirectory() as tmp:
                cfg = os.path.join(tmp, "config.json")
                write_config(cfg, default_config())
                ctx = AppContext(
                    cfg, os.path.join(tmp, "t.db"), os.path.join(tmp, "b"),
                    os.path.join(tmp, "o"), os.path.join(tmp, "w"),
                    os.path.join(tmp, "a.json"),
                    director_bootstrap_code="bench",
                    brain_router=good_router(accept_seats=accept))
                try:
                    proj = ctx.dispatcher.create_project("T", "Build fixture")
                    out = _dispatch_project(ctx, proj["id"], {})
                    status = out["project"]["status"]
                    complete = out["bundle"].get("complete")
                    want_complete = want_status == "bundle_ready"
                    return (status == want_status and complete is want_complete,
                            f"status={status} bundle.complete={complete} "
                            f"accepted={out['dispatch']['aggregation']['accepted_count']}")
                finally:
                    ctx.db.close()
        check("2-aggregation", label, run)


# ---- Defect 3: subset dispatch unlabeled ----
def defect3():
    with tempfile.TemporaryDirectory() as tmp:
        db, d, p = make_dispatcher(tmp)
        try:
            out = d.dispatch_team(p["id"], "build", good_router(),
                                  seats=["Elias", "Clara"])
            check("3-subset", "subset_scope_labelled",
                  lambda: (out.get("dispatch_scope") == "subset",
                           out.get("dispatch_scope")))
            check("3-subset", "subset_not_dispatch15",
                  lambda: (out.get("is_full_team_dispatch") is False
                           and out.get("builder_seats_total") == 15
                           and len(out.get("missing_builder_seats") or []) == 13,
                           {k: out.get(k) for k in
                            ("is_full_team_dispatch", "builder_seats_total")}))
            check("3-subset", "subset_aggregation_labelled",
                  lambda: (out["aggregation"].get("dispatch_scope") == "subset",
                           out["aggregation"].get("dispatch_scope")))
            from idirector.parallel_evidence import emit_l43_evidence
            def emit_subset():
                try:
                    emit_l43_evidence(out, os.path.join(tmp, "ev"),
                                      candidate_fingerprint="0" * 64,
                                      recorded_by="bench")
                    return False, "subset emitted L43 evidence"
                except Exception as exc:  # noqa: BLE001
                    return True, f"refused: {exc}"
            check("3-subset", "subset_l43_evidence_refused", emit_subset)
        finally:
            db.close()
    with tempfile.TemporaryDirectory() as tmp:
        db, d, p = make_dispatcher(tmp)
        try:
            out = d.dispatch_team(p["id"], "build", good_router())
            check("3-subset", "full15_scope_labelled",
                  lambda: (out.get("dispatch_scope") == "full_team"
                           and out.get("is_full_team_dispatch") is True
                           and out.get("missing_builder_seats") == [],
                           out.get("dispatch_scope")))
        finally:
            db.close()


# ---- Defect 4: contract-block invented path/count ----
def defect4():
    from idirector.dispatch import Dispatcher
    block = Dispatcher._contract_block
    cap_only = block("Maya", {"summary_max_words": 15})
    check("4-contract-block", "cap_only_no_invented_path",
          lambda: ("<contract path>" not in cap_only, cap_only))
    check("4-contract-block", "cap_only_no_invented_count",
          lambda: ("exactly 1 file" not in cap_only
                   and "15 words" in cap_only, cap_only))
    path_only = block("Maya", {"path": "seats/maya.txt"})
    check("4-contract-block", "path_only_no_invented_count",
          lambda: ("seats/maya.txt" in path_only
                   and "exactly 1 file" not in path_only, path_only))
    count_only = block("Maya", {"file_count": 1})
    check("4-contract-block", "count_only_no_invented_path",
          lambda: ("exactly 1 file" in count_only
                   and "<contract path>" not in count_only, count_only))
    full = block("Maya", {"file_count": 1, "path": "seats/maya.txt",
                          "content_max_words": 30, "summary_max_words": 15})
    check("4-contract-block", "full_contract_exact",
          lambda: ("exactly 1 file at path seats/maya.txt" in full
                   and "30 words" in full and "15 words" in full, full))


# ---- Defect 5: no-contract prose accepted ----
def defect5():
    from idirector.contracts import validate_seat_artifact
    check("5-no-contract-prose", "prose_rejected_without_contract",
          lambda: (bool(validate_seat_artifact("trust me, built it",
                                               "Maya", None)),
                   validate_seat_artifact("trust me, built it", "Maya", None)))
    no_files = json.dumps({"artifact": "x", "files": [], "checks": [],
                           "summary": "done"})
    check("5-no-contract-prose", "json_no_files_rejected",
          lambda: (bool(validate_seat_artifact(no_files, "Maya", None)),
                   validate_seat_artifact(no_files, "Maya", None)))
    good = json.dumps({"artifact": "maya.txt",
                       "files": [{"path": "maya.txt", "content": "real"}],
                       "checks": ["built"], "summary": "maya summary"})
    check("5-no-contract-prose", "good_baseline_passes",
          lambda: (validate_seat_artifact(good, "Maya", None) == [],
                   validate_seat_artifact(good, "Maya", None)))
    with tempfile.TemporaryDirectory() as tmp:
        db, d, p = make_dispatcher(tmp)
        try:
            def prose_dispatch():
                try:
                    out = d.dispatch_team(
                        p["id"], "build",
                        good_router(prose_artifact=True),
                        seats=["Elias", "Clara"])
                    return (all(r["verdict"] != "accepted"
                                for r in out["results"]),
                            [r["verdict"] for r in out["results"]])
                except Exception as exc:  # noqa: BLE001
                    # Aggregation refusal (0 accepted) is also a pass here.
                    return ("aggregation" in str(exc).lower()
                            or getattr(exc, "code", "") == "aggregation_refused",
                            f"{type(exc).__name__}: {exc}")
            check("5-no-contract-prose",
                  "prose_artifact_never_accepted_in_dispatch", prose_dispatch)
        finally:
            db.close()


def main():
    for fn in (defect1, defect2, defect3, defect4, defect5):
        fn()
    defects = sorted({d for d, *_ in RESULTS})
    total_pass = total_fail = 0
    for defect in defects:
        rows = [r for r in RESULTS if r[0] == defect]
        passed = sum(1 for r in rows if r[2])
        total_pass += passed
        total_fail += len(rows) - passed
        print(f"{defect}: {passed} pass / {len(rows) - passed} fail / {len(rows)}")
        for _, name, ok, detail in rows:
            print(f"  {'PASS' if ok else 'FAIL'} {name} :: {detail}")
    print(f"TOTAL: {total_pass} pass / {total_fail} fail / {len(RESULTS)} "
          f"(repo={REPO})")
    return 0 if total_fail == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
