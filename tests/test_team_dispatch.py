import copy
import json
import os
import tempfile
import threading
import time
import unittest
from datetime import datetime

from idirector.db import Database
from idirector.events import EventLog
from idirector.dispatch import Dispatcher, AggregationRefusedError
from idirector.providers import BrainRouter, ProviderRegistry
from idirector.secrets import SecretManager
from idirector.teams import builder_seats
from idirector.errors import BlockedError
from idirector.checks import tree_fingerprint, validate_manual_evidence
from idirector.parallel_evidence import emit_l43_evidence

APP_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class RecordingDB:
    def __init__(self, inner):
        self.inner = inner
        self.ledger_rows = []

    def append_provider_ledger(self, seat, primary, secondary, reason, latency, result, label):
        row = {"seat": seat, "primary": primary, "secondary": secondary,
               "reason": reason, "latency": latency, "result": result, "label": label}
        self.ledger_rows.append(row)
        return self.inner.append_provider_ledger(seat, primary, secondary, reason, latency, result, label)

    def __getattr__(self, name):
        return getattr(self.inner, name)


def _transport(url, headers, body, timeout):
    payload = json.loads(body.decode("utf-8"))
    messages = payload.get("messages", [])
    text = "\n".join(str(m.get("content", "")) for m in messages)
    if "Review this artifact" in text:
        content = json.dumps({"verdict": "accepted", "checks": [{"name": "structured", "passed": True}], "reasons": []})
    else:
        content = json.dumps({"artifact": "fixture.txt", "files": [{"path": "fixture.txt", "content": "fixture contribution"}], "checks": ["built"], "summary": "fixture artifact"})
    return {"status": 200, "body": json.dumps({
        "model": "fixture-model",
        "choices": [{"message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
    })}


class TestTeamDispatch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.real = Database(os.path.join(self.tmp.name, "team.db"))
        self.db = RecordingDB(self.real)
        self.events = EventLog(self.db)
        self.dispatcher = Dispatcher(self.db, self.events)
        os.environ["FIXTURE_TEAM_KEY"] = "secret-team-value"
        cfg = {
            "providers": {
                "default_chain": ["deepseek"],
                "defaults": {"timeout_seconds": 2.0, "max_retries": 0, "backoff_base": 0.0},
                "deepseek": {"endpoint": "https://fixture.invalid/deepseek", "model": "deepseek-model",
                             "env_var": "FIXTURE_TEAM_KEY"},
                "nvidia": {"endpoint": None, "model_primary": None, "model_secondary": None, "env_var": None},
                "gemini": {"endpoint": None, "model": None, "env_var": None},
                "own_key": {"endpoint": None, "model": None, "env_var": None},
            }
        }
        secrets = SecretManager(["FIXTURE_TEAM_KEY"])
        reg = ProviderRegistry(cfg, secrets, transports={"deepseek": _transport})
        self.router = BrainRouter(cfg, secrets, db=self.db, registry=reg)

    def tearDown(self):
        os.environ.pop("FIXTURE_TEAM_KEY", None)
        self.real.close()
        self.tmp.cleanup()

    def _project(self):
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(p["id"], lambda intent, project_id=None: {"augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        return p

    def test_all_builders_dispatched_with_ledger(self):
        p = self._project()
        seats = builder_seats()
        self.assertEqual(len(seats), 15)
        out = self.dispatcher.dispatch_team(p["id"], "build the fixture app", self.router)
        self.assertEqual(out["proseApproved"], 0)
        self.assertEqual(out["aggregation"]["accepted_count"], 15)
        self.assertEqual(out["aggregation"]["proseApproved"], 0)
        self.assertEqual(len(out["aggregation"]["entries"]), 15)
        for entry in out["aggregation"]["entries"]:
            self.assertEqual(entry["verdict"], "accepted")
            self.assertTrue(entry["task_id"])
            self.assertEqual(len(entry["sha256"]), 64)
        self.assertEqual(len(out["artifacts"]), 15)
        self.assertEqual(len(out["results"]), 15)
        self.assertEqual(len({r["seat"] for r in out["results"]}), 15)
        for r in out["results"]:
            self.assertEqual(r["verdict"], "accepted")
            self.assertTrue(r["artifact_sha256"])
            self.assertEqual(r["provider"], "deepseek")
        self.assertEqual(len(self.db.ledger_rows), 30)
        seats_ledgered = {row["seat"] for row in self.db.ledger_rows}
        self.assertEqual(seats_ledgered, set(seats))
        for row in self.db.ledger_rows:
            self.assertEqual(row["primary"], "deepseek-model")
            self.assertEqual(row["label"], "fixture")
            self.assertIn(row["result"], ("ok", "review"))
        self.assertNotIn("secret-team-value", json.dumps(self.db.ledger_rows))

    def test_prose_review_rejected_and_proseApproved_zero(self):
        def prose_transport(url, headers, body, timeout):
            payload = json.loads(body.decode("utf-8"))
            text = "\n".join(str(m.get("content", "")) for m in payload.get("messages", []))
            if "Review this artifact" in text:
                content = "Looks good to me, approved in prose."
            else:
                content = json.dumps({"artifact": "x", "checks": [], "summary": "ok"})
            return {"status": 200, "body": json.dumps({
                "model": "fixture-model",
                "choices": [{"message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
            })}

        cfg = self.router.config
        secrets = SecretManager(["FIXTURE_TEAM_KEY"])
        reg = ProviderRegistry(cfg, secrets, transports={"deepseek": prose_transport})
        router = BrainRouter(cfg, secrets, db=self.db, registry=reg)
        p = self._project()
        # Prose reviews never count as accepted: 0 accepted < 2, so
        # Operator aggregation refuses with the named error.
        with self.assertRaises(AggregationRefusedError) as ctx:
            self.dispatcher.dispatch_team(p["id"], "build", router, seats=["Elias", "Clara"])
        self.assertEqual(ctx.exception.code, "aggregation_refused")
        self.assertEqual(ctx.exception.details["accepted_count"], 0)
        self.assertEqual(ctx.exception.details["proseApproved"], 0)

    def test_missing_provider_config_blocks_team(self):
        cfg = {"providers": {"default_chain": ["deepseek"], "deepseek": {}, "nvidia": {}, "gemini": {}, "own_key": {}}}
        reg = ProviderRegistry(cfg, SecretManager([]))
        router = BrainRouter(cfg, SecretManager([]), db=self.db, registry=reg)
        p = self._project()
        with self.assertRaises(BlockedError):
            self.dispatcher.dispatch_team(p["id"], "build", router, seats=["Elias", "Clara"])


# ---- parallel dispatch + L43 evidence (bench/fixture only; L43 gate
# rows stay BLOCKED until an own-slot live/staging run) ----

def _parse(ts):
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


class SleepRouter:
    """Artifact calls sleep so concurrent seats genuinely overlap in
    time; optionally one seat is blocked, or first drafts are rejected
    to exercise the repair loop under parallelism."""

    def __init__(self, artifact_sleep=0.15, blocked_seat=None, repair=False,
                 expected_concurrent=None):
        self.artifact_sleep = artifact_sleep
        self.blocked_seat = blocked_seat
        self.repair = repair
        self._lock = threading.Lock()
        self.current = 0
        self.peak = 0
        # Deterministic overlap: when the exact peak is asserted, artifact
        # calls rendezvous on a barrier so every expected seat is provably
        # inside route() before any returns. Sleep alone only encourages
        # overlap; under scheduler stagger early seats exit before late
        # seats enter and peak < expected flakes. Review calls and
        # sequential/subset runs (expected_concurrent=None) never wait.
        self._barrier = (threading.Barrier(expected_concurrent)
                         if expected_concurrent else None)

    def route(self, seat, prompt, system=None):
        with self._lock:
            self.current += 1
            self.peak = max(self.peak, self.current)
        try:
            if prompt.startswith("Review this artifact"):
                time.sleep(0.02)
                ok = ("FIXED" in prompt) if self.repair else True
                content = json.dumps({
                    "verdict": "accepted" if ok else "rejected",
                    "checks": [{"name": "structured", "passed": ok}],
                    "reasons": [] if ok else ["missing_fixed_marker"]})
            else:
                if self._barrier is not None:
                    # Bounded: a seat that never arrives breaks the barrier
                    # and fails visibly instead of hanging the suite.
                    self._barrier.wait(timeout=10)
                time.sleep(self.artifact_sleep)
                if seat == self.blocked_seat:
                    raise BlockedError("fixture seat blocked",
                                       field="providers.fixture")
                marker = "FIXED" if prompt.startswith("REPAIR:") else "draft"
                content = json.dumps({"artifact": f"{seat.lower()}.txt",
                                      "files": [{"path": f"{seat.lower()}.txt",
                                                 "content": marker}],
                                      "checks": ["built"], "summary": marker})
            return {"content": content, "provider": "fixture",
                    "model": "fixture-model", "primary_model": "fixture-model",
                    "secondary_model": None, "latency_ms": 1,
                    "fallback_used": False, "fallback_reason": None,
                    "evidence_label": "fixture"}
        finally:
            with self._lock:
                self.current -= 1


class TestParallelDispatch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "t.db"))
        self.dispatcher = Dispatcher(self.db, EventLog(self.db))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def _project(self):
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(
            p["id"], lambda intent, project_id=None:
            {"augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        return p

    def test_15_seats_real_temporal_overlap(self):
        router = SleepRouter(artifact_sleep=0.15, expected_concurrent=15)
        shared_path = os.path.join(self.tmp.name, "shared", "state.json")
        start = time.monotonic()
        out = self.dispatcher.dispatch_team(
            self._project()["id"], "build the fixture app", router,
            shared_state_path=shared_path)
        elapsed = time.monotonic() - start
        # Sequential would take >= 15 * 0.15 = 2.25s of artifact sleep.
        # Bound stays below that floor with load headroom; exact overlap
        # is proven by the barrier + peak asserts, not this clock.
        self.assertLess(elapsed, 2.0)
        self.assertEqual(out["mode"], "parallel_team")
        self.assertEqual(out["proseApproved"], 0)
        self.assertEqual(out["peak_concurrent"], 15)
        self.assertEqual(router.peak, 15)
        self.assertEqual(out["aggregation"]["accepted_count"], 15)
        self.assertEqual(out["seat_failures"], [])
        records = out["parallel_records"]
        self.assertEqual([r["member"] for r in records], builder_seats())
        starts = [_parse(r["started_at"]) for r in records]
        finishes = [_parse(r["finished_at"]) for r in records]
        for r, s, f in zip(records, starts, finishes):
            self.assertEqual(r["mode"], "parallel_team")
            self.assertTrue(r["task_id"])
            self.assertLess(s, f)
            self.assertTrue(r["overlapping_seats"], r["member"])
            self.assertNotIn(r["member"], r["overlapping_seats"])
            self.assertEqual(r["shared_state_path"], os.path.abspath(shared_path))
            self.assertEqual(r["verdict"], "accepted")
        # A common instant where every seat was working: not sequential.
        self.assertLess(max(starts), min(finishes))
        # Shared state file is consistent with the returned records.
        with open(shared_path, encoding="utf-8") as fh:
            state = json.load(fh)
        self.assertEqual(state["mode"], "parallel_team")
        self.assertEqual(state["peak_concurrent"], 15)
        self.assertEqual(set(state["seats"]), set(builder_seats()))
        for r in records:
            on_disk = state["seats"][r["member"]]
            self.assertEqual(on_disk["task_id"], r["task_id"])
            self.assertEqual(on_disk["started_at"], r["started_at"])
            self.assertEqual(on_disk["finished_at"], r["finished_at"])
            self.assertEqual(on_disk["overlapping_seats"], r["overlapping_seats"])
        # Results carry the same records; ledger rows per seat (artifact
        # + review each); tasks submitted in the db.
        for res in out["results"]:
            self.assertEqual(res["mode"], "parallel_team")
            self.assertTrue(res["overlapping_seats"])
            self.assertEqual(res["shared_state_path"], os.path.abspath(shared_path))
        self.assertEqual(len(out["ledger"]), 30)
        self.assertEqual({row["seat"] for row in out["ledger"]},
                         set(builder_seats()))
        tasks = {t["owner"]: t for t in self.db.list_tasks()}
        self.assertEqual(set(tasks), set(builder_seats()))
        for seat, t in tasks.items():
            self.assertEqual(t["status"], "submitted", seat)

    def test_default_shared_state_path_beside_db(self):
        out = self.dispatcher.dispatch_team(
            self._project()["id"], "build",
            SleepRouter(artifact_sleep=0.05, expected_concurrent=3),
            seats=["Elias", "Clara", "Marcus"])
        self.assertTrue(os.path.isfile(out["shared_state_path"]))
        self.assertEqual(os.path.dirname(out["shared_state_path"]),
                         os.path.abspath(self.tmp.name))
        self.assertEqual(out["peak_concurrent"], 3)

    def test_one_seat_failure_does_not_kill_others(self):
        router = SleepRouter(artifact_sleep=0.1, blocked_seat="Marcus",
                             expected_concurrent=15)
        out = self.dispatcher.dispatch_team(
            self._project()["id"], "build the fixture app", router)
        self.assertEqual(out["peak_concurrent"], 15)
        self.assertEqual(out["aggregation"]["accepted_count"], 14)
        self.assertEqual(out["proseApproved"], 0)
        self.assertEqual(len(out["seat_failures"]), 1)
        failure = out["seat_failures"][0]
        self.assertEqual(failure["seat"], "Marcus")
        self.assertEqual(failure["status"], "blocked")
        by_seat = {r["seat"]: r for r in out["results"]}
        self.assertEqual(by_seat["Marcus"]["verdict"], "blocked")
        for seat, res in by_seat.items():
            if seat != "Marcus":
                self.assertEqual(res["verdict"], "accepted", seat)
        # The failed seat still has a real overlapping parallel record.
        marcus = [r for r in out["parallel_records"]
                  if r["member"] == "Marcus"][0]
        self.assertTrue(marcus["overlapping_seats"])
        self.assertEqual(marcus["status"], "blocked")
        tasks = {t["owner"]: t for t in self.db.list_tasks()}
        self.assertEqual(tasks["Marcus"]["status"], "blocked")
        self.assertEqual(tasks["Elias"]["status"], "submitted")

    def test_repair_loop_still_works_in_parallel(self):
        router = SleepRouter(artifact_sleep=0.05, repair=True,
                             expected_concurrent=4)
        out = self.dispatcher.dispatch_team(
            self._project()["id"], "build it", router,
            seats=["Marcus", "Priya", "Owen", "Zoe"])
        self.assertEqual(out["peak_concurrent"], 4)
        self.assertEqual(out["aggregation"]["accepted_count"], 4)
        for res in out["results"]:
            self.assertTrue(res["repair_attempted"], res["seat"])
            self.assertEqual([a["verdict"] for a in res["attempts"]],
                             ["rejected", "accepted"], res["seat"])
            self.assertTrue(res["overlapping_seats"], res["seat"])

    def test_aggregation_refuses_below_two_with_failures_named(self):
        class TwoBlocked(SleepRouter):
            def route(self, seat, prompt, system=None):
                if seat in ("Clara", "Marcus") and not prompt.startswith(
                        "Review this artifact"):
                    time.sleep(0.05)
                    raise BlockedError("fixture blocked",
                                       field="providers.fixture")
                return super().route(seat, prompt, system=system)

        with self.assertRaises(AggregationRefusedError) as ctx:
            self.dispatcher.dispatch_team(
                self._project()["id"], "build", TwoBlocked(artifact_sleep=0.05),
                seats=["Elias", "Clara", "Marcus"])
        self.assertEqual(ctx.exception.details["accepted_count"], 1)
        self.assertEqual(ctx.exception.details["proseApproved"], 0)
        self.assertEqual(len(ctx.exception.details["seat_failures"]), 2)
        self.assertEqual(len(ctx.exception.details["parallel_records"]), 3)

    def test_all_seats_blocked_stays_blocked(self):
        class AllBlocked(SleepRouter):
            def route(self, seat, prompt, system=None):
                raise BlockedError("no provider", field="providers.fixture")

        with self.assertRaises(BlockedError):
            self.dispatcher.dispatch_team(
                self._project()["id"], "build", AllBlocked(),
                seats=["Elias", "Clara"])

    def test_sequential_workers_report_no_overlap_honestly(self):
        out = self.dispatcher.dispatch_team(
            self._project()["id"], "build", SleepRouter(artifact_sleep=0.03),
            seats=["Elias", "Clara", "Marcus"], max_workers=1)
        self.assertEqual(out["peak_concurrent"], 1)
        for rec in out["parallel_records"]:
            self.assertEqual(rec["overlapping_seats"], [], rec["member"])


class TestL43EvidenceEmission(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "t.db"))
        self.dispatcher = Dispatcher(self.db, EventLog(self.db))
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(
            p["id"], lambda intent, project_id=None:
            {"augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        self.shared_path = os.path.join(self.tmp.name, "shared-state.json")
        self.out = self.dispatcher.dispatch_team(
            p["id"], "build the fixture app",
            SleepRouter(artifact_sleep=0.08, expected_concurrent=15),
            shared_state_path=self.shared_path)
        self.fingerprint = tree_fingerprint(APP_ROOT)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_bench_records_emitted_but_gate_rejects_label(self):
        root = os.path.join(self.tmp.name, "evidence")
        written = emit_l43_evidence(
            self.out, root, candidate_fingerprint=self.fingerprint,
            candidate_path=APP_ROOT, recorded_by="bench-test")
        self.assertEqual(len(written), 15)
        for rec in written:
            self.assertTrue(os.path.isfile(rec["path"]))
            self.assertEqual(rec["evidence_label"], "bench")
            self.assertEqual(rec["result"], "pass")
            self.assertEqual(rec["mode"], "parallel_team")
            self.assertTrue(rec["overlapping_seats"])
            self.assertEqual(rec["shared_state_path"],
                             os.path.abspath(self.shared_path))
            self.assertEqual(rec["candidate_fingerprint"], self.fingerprint)
            self.assertEqual(rec["proseApproved"], 0)
        # Shape check against the real L43 gate definition: every field
        # is valid EXCEPT the bench label, which the gate (live/staging
        # only) refuses -- bench machinery proof, rows stay BLOCKED.
        with open(os.path.join(APP_ROOT, "gates", "l43.json"),
                  encoding="utf-8") as fh:
            definitions = json.load(fh)
        definition = copy.deepcopy(
            [d for d in definitions if d["id"] == "L43-ELIAS-PARALLEL"][0])
        definition["parameters"]["candidate_fingerprint"] = self.fingerprint
        definition["parameters"]["shared_state_path"] = os.path.abspath(
            self.shared_path)
        elias = [r for r in written if r["member"] == "Elias"][0]
        problems = validate_manual_evidence(definition, elias)
        self.assertEqual(len(problems), 1, problems)
        self.assertIn("evidence_label", problems[0])

    def test_live_label_refused_from_bench_run(self):
        for label in ("live", "staging"):
            with self.assertRaises(BlockedError):
                emit_l43_evidence(
                    self.out, os.path.join(self.tmp.name, "ev"),
                    candidate_fingerprint=self.fingerprint,
                    recorded_by="bench-test", evidence_label=label)

    def test_wrong_fingerprint_refused(self):
        with self.assertRaises(BlockedError):
            emit_l43_evidence(
                self.out, os.path.join(self.tmp.name, "ev"),
                candidate_fingerprint="0" * 64, candidate_path=APP_ROOT,
                recorded_by="bench-test")



if __name__ == "__main__":
    unittest.main()


class TestSubsetLabellingMayaDevon(unittest.TestCase):
    """Defect 3: subset dispatch labelled subset, never dispatch-15,
    and cannot emit L43 evidence."""

    def _run(self, tmp, seats=None):
        from idirector.parallel_evidence import emit_l43_evidence  # noqa: F401
        db = Database(os.path.join(tmp, "t.db"))
        self.addCleanup(db.close)
        d = Dispatcher(db, EventLog(db))
        p = d.create_project("T", "build")
        d.augment(p["id"], lambda intent, project_id=None:
                  {"augmented_spec": {}, "unknowns": []})
        d.approve_intent(p["id"])
        return d.dispatch_team(p["id"], "build", SleepRouter(0.01),
                               seats=seats)

    def test_subset_labelled_and_no_l43_evidence(self):
        from idirector.parallel_evidence import emit_l43_evidence
        with tempfile.TemporaryDirectory() as tmp:
            out = self._run(tmp, seats=["Elias", "Clara"])
            self.assertEqual(out["dispatch_scope"], "subset")
            self.assertFalse(out["is_full_team_dispatch"])
            self.assertEqual(out["builder_seats_total"], 15)
            self.assertEqual(out["seats_dispatched"], 2)
            self.assertEqual(len(out["missing_builder_seats"]), 13)
            self.assertEqual(out["aggregation"]["dispatch_scope"], "subset")
            for r in out["results"]:
                self.assertEqual(r["dispatch_scope"], "subset")
            with self.assertRaises(BlockedError):
                emit_l43_evidence(out, os.path.join(tmp, "ev"),
                                  candidate_fingerprint="0" * 64,
                                  recorded_by="bench")

    def test_full_team_labelled(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = self._run(tmp)
            self.assertEqual(out["dispatch_scope"], "full_team")
            self.assertTrue(out["is_full_team_dispatch"])
            self.assertEqual(out["missing_builder_seats"], [])
