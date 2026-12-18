"""Plan dispatch wiring: scheduler waves, per-wave state keys, DB
ledger/resume, budgets, deterministic plan-ownership override.
Fixture router only; bench label, never live proof."""
import hashlib
import json
import os
import re
import tempfile
import unittest

from idirector.db import SCHEMA_VERSION, TABLES, Database
from idirector.dispatch import Dispatcher
from idirector.errors import BlockedError, InvalidError
from idirector.events import EventLog
from idirector.models import BUILDER_SEATS

PLANNED_RE = re.compile(r"planned file: `([^`]+)`")


def make_plan(project_id, *, max_waves=24, max_calls=600,
              max_repairs=2, assets=None):
    files = []
    for i, seat in enumerate(BUILDER_SEATS):
        files.append({
            "path": "index.html" if i == 0 else f"src/part-{i}.py",
            "organ": "core", "owner": seat,
            "verifier": BUILDER_SEATS[(i + 1) % len(BUILDER_SEATS)],
            "kind": "text", "est_bytes": 1000,
            "depends_on": [] if i == 0 else ["index.html"],
            "interface_refs": ["core.v1"],
            "acceptance": ["does the named thing"],
        })
    return {
        "schema_version": "1.0", "plan_id": "plan-1",
        "project_id": project_id, "entry": "index.html",
        "organs": [{"name": "core", "owner": "Elias",
                    "verifier": "Soren", "acceptance": ["core works"]}],
        "files": files, "assets": assets or [],
        "budgets": {"max_waves": max_waves, "max_calls": max_calls,
                    "max_repairs_per_task": max_repairs,
                    "max_est_bytes": 100000},
        "unknowns": [],
    }


class PlanRouter:
    """Author returns exactly the planned file named in its objective;
    verifier accepts structured. Knobs make named failures happen."""

    def __init__(self, *, wrong_path_for=None, reject_once_for=None):
        self.wrong_path_for = wrong_path_for
        self.reject_once_for = reject_once_for
        self._rejected = set()
        self.author_calls = {}
        self.calls = 0

    def route(self, seat, prompt, system=None, **kw):
        self.calls += 1
        match = PLANNED_RE.search(prompt)
        path = match.group(1) if match else "fixture.txt"
        if prompt.startswith("Review this artifact"):
            if path == self.reject_once_for \
                    and path not in self._rejected:
                self._rejected.add(path)
                content = json.dumps({
                    "verdict": "rejected",
                    "checks": [{"name": "acceptance", "passed": False,
                                "detail": "not yet"}],
                    "reasons": ["acceptance not met"]})
            else:
                content = json.dumps({
                    "verdict": "accepted",
                    "checks": [{"name": "acceptance", "passed": True}],
                    "reasons": []})
        else:
            self.author_calls[path] = self.author_calls.get(path, 0) + 1
            delivered = "src/other.py" if path == self.wrong_path_for \
                else path
            content = json.dumps({
                "artifact": delivered,
                "files": [{"path": delivered,
                           "content": f"# {delivered}\nbuilt by {seat}\n"}],
                "checks": ["planned file delivered"],
                "summary": f"delivered {delivered}"})
        return {"content": content, "provider": "fixture",
                "model": "fixture-model", "evidence_label": "fixture",
                "finish_reason": "stop", "latency_ms": 1}


class PlanDispatchTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "plan.db"))
        self.dispatcher = Dispatcher(self.db, EventLog(self.db))
        p = self.dispatcher.create_project("T", "build it")
        self.dispatcher.augment(
            p["id"], lambda intent, project_id=None: {
                "augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        self.pid = p["id"]
        self.state = os.path.join(self.tmp.name, "shared-state.json")

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def run_plan(self, plan, router, **kw):
        return self.dispatcher.dispatch_plan(
            self.pid, plan, router, shared_state_path=self.state, **kw)

    def test_schema_v3_plan_tables(self):
        self.assertEqual(SCHEMA_VERSION, 3)
        for table in ("build_plans", "plan_files", "plan_waves"):
            self.assertIn(table, TABLES)

    def test_waves_complete_with_per_wave_state_keys(self):
        router = PlanRouter()
        out = self.run_plan(make_plan(self.pid), router)
        self.assertTrue(out["complete"], out["conflicts"])
        self.assertEqual(out["aggregation"]["accepted_fraction"], "15/15")
        self.assertEqual(out["waves_used"], 2)  # entry, then dependents
        self.assertEqual(out["calls_used"], 30)  # author+verifier x15
        self.assertEqual(len(self.db.accepted_plan_paths("plan-1")), 15)
        self.assertEqual(self.db.get_plan("plan-1")["status"], "complete")
        for wave in (1, 2):
            path = f"{self.state}.wave{wave}"
            self.assertTrue(os.path.isfile(path), path)
            with open(path) as fh:
                state = json.load(fh)
            self.assertEqual(state["wave"], wave)
            for key, rec in state["seats"].items():
                self.assertEqual(
                    key, f"plan-1:wave-{wave}:{rec['member']}")
                self.assertEqual(rec["state_key"], key)
        with open(f"{self.state}.wave1") as fh:
            wave1 = json.load(fh)
        self.assertEqual(len(wave1["seats"]), 1)  # only entry ready

    def test_wrong_path_overrides_verifier_accept(self):
        router = PlanRouter(wrong_path_for="src/part-3.py")
        out = self.run_plan(make_plan(self.pid, max_repairs=0), router)
        self.assertFalse(out["complete"])
        self.assertIn("src/part-3.py",
                      out["aggregation"]["missing_paths"])
        self.assertTrue(any(c["reason"] == "plan_artifact_invalid"
                            for c in out["conflicts"]))
        row = [r for r in self.db.list_plan_files("plan-1")
               if r["path"] == "src/part-3.py"][0]
        self.assertEqual(row["status"], "rejected")
        self.assertTrue(any("plan_path_unplanned" in r
                            for r in row["last_reasons"]))

    def test_call_budget_trims_then_stops_named(self):
        router = PlanRouter()
        out = self.run_plan(make_plan(self.pid, max_calls=4), router)
        self.assertFalse(out["complete"])
        self.assertEqual(out["stop_reason"], "budget_exceeded")
        self.assertLessEqual(out["calls_used"], 4)
        self.assertLessEqual(router.calls, 4)

    def test_repair_reenters_next_wave_and_completes(self):
        router = PlanRouter(reject_once_for="src/part-1.py")
        out = self.run_plan(make_plan(self.pid), router)
        self.assertTrue(out["complete"], out["conflicts"])
        self.assertEqual(out["waves_used"], 3)
        row = [r for r in self.db.list_plan_files("plan-1")
               if r["path"] == "src/part-1.py"][0]
        self.assertEqual(row["attempts"], 2)
        self.assertEqual(router.author_calls["index.html"], 1)

    def test_resume_never_reauthors_accepted(self):
        plan = make_plan(self.pid)
        first = self.run_plan(plan, PlanRouter())
        self.assertTrue(first["complete"])

        class ExplodingRouter:
            def route(self, *a, **kw):
                raise AssertionError("accepted work re-authored")

        second = self.run_plan(plan, ExplodingRouter())
        self.assertTrue(second["complete"])
        self.assertEqual(second["calls_used"], first["calls_used"])
        self.assertEqual(len(second["artifacts"]), 15)

    def test_changed_plan_same_id_refused(self):
        plan = make_plan(self.pid)
        self.run_plan(plan, PlanRouter())
        plan["files"][0]["est_bytes"] += 1
        with self.assertRaises(InvalidError) as ctx:
            self.run_plan(plan, PlanRouter())
        self.assertIn("plan_revision_conflict", str(ctx.exception))

    def test_asset_resolved_mechanically_or_named_unresolved(self):
        data = b"\x00asm\x01\x00\x00\x00"
        asset = {"path": "lib/oss.wasm", "source": "vendored",
                 "ref": "oss@pin", "license": "MIT", "owner": "Zoe",
                 "verifier": "Tessa", "est_bytes": len(data)}
        plan = make_plan(self.pid, assets=[asset])
        out = self.run_plan(
            plan, PlanRouter(), registry_refs={"oss@pin"},
            asset_resolver=lambda ref, a: {
                "sha256": hashlib.sha256(data).hexdigest(),
                "bytes": len(data), "media_type": "application/wasm",
                "source": "vendored", "ref": ref})
        self.assertTrue(out["complete"], out["conflicts"])
        self.assertEqual(out["aggregation"]["accepted_fraction"], "16/16")

    def test_wave_gate_block_stops_resumable(self):
        router = PlanRouter()

        def gate(wave):
            if wave == 2:
                raise BlockedError("demo limit reached",
                                   field="license.demo_cap")

        out = self.run_plan(make_plan(self.pid), router, wave_gate=gate)
        self.assertFalse(out["complete"])
        self.assertEqual(out["stop_reason"], "wave_gate_blocked")
        resumed = self.run_plan(make_plan(self.pid), router)
        self.assertTrue(resumed["complete"], resumed["conflicts"])
        self.assertEqual(router.author_calls["index.html"], 1)


if __name__ == "__main__":
    unittest.main()
