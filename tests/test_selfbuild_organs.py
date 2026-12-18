import base64
import hashlib
import json
import os
import tempfile
import time
import unittest

from idirector.connectors import CommandConnector, approval_target
from idirector.contracts import validate_seat_artifact
from idirector.db import Database
from idirector.decisions import DecisionService
from idirector.dispatch import Dispatcher
from idirector.errors import UnsafeError
from idirector.events import EventLog


PNG = b"\x89PNG\r\n\x1a\nfixture-bytes"


def binary_artifact(path="assets/icon.png", data=PNG):
    return json.dumps({
        "artifact": path,
        "files": [{"path": path, "encoding": "base64",
                   "content_b64": base64.b64encode(data).decode("ascii"),
                   "sha256": hashlib.sha256(data).hexdigest(),
                   "bytes": len(data)}],
        "checks": ["binary sha matches"], "summary": "binary fixture"})


class FakeRouter:
    def route(self, seat, prompt, system=None):
        if "Review this artifact" in prompt:
            content = json.dumps({"verdict": "accepted",
                                  "checks": [{"name": "structured",
                                              "passed": True}],
                                  "reasons": []})
        elif "round-two" in prompt:
            content = binary_artifact(f"{seat.lower()}/icon.png")
        else:
            content = json.dumps({
                "artifact": f"{seat.lower()}/note.txt",
                "files": [{"path": f"{seat.lower()}/note.txt",
                           "content": f"{seat} round one"}],
                "checks": ["built"], "summary": "round one fixture"})
        return {"content": content, "provider": "fixture",
                "model": "fixture-model", "evidence_label": "fixture"}


class TestSelfBuildOrgans(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "organs.db"))
        self.events = EventLog(self.db)
        self.dispatcher = Dispatcher(self.db, self.events)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def _project(self):
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(
            p["id"], lambda intent, project_id=None: {
                "augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        return p

    def test_binary_artifact_contract(self):
        self.assertEqual(validate_seat_artifact(binary_artifact(), "Finn", None), [])
        bad = json.loads(binary_artifact())
        bad["files"][0]["sha256"] = "0" * 64
        errors = validate_seat_artifact(json.dumps(bad), "Finn", None)
        self.assertTrue(any("binary_sha256_mismatch" in e for e in errors))
        bad2 = json.loads(binary_artifact())
        bad2["files"][0]["content_b64"] = "not!base64"
        errors = validate_seat_artifact(json.dumps(bad2), "Finn", None)
        self.assertTrue(any("binary_base64_invalid" in e for e in errors))

    def test_multi_round_dispatch_merges_binary(self):
        p = self._project()
        out = self.dispatcher.dispatch_rounds(p["id"], [
            {"objective": "round-one notes", "seats": ["Finn", "Maya"]},
            {"objective": "round-two icons", "seats": ["Finn", "Maya"],
             "ownership": {"Finn": ["finn"], "Maya": ["maya"]}},
        ], FakeRouter())
        self.assertTrue(out["complete"], out["conflicts"])
        self.assertEqual(out["dispatch_scope"], "multi_round_subset")
        self.assertFalse(out["is_full_team_dispatch"])
        self.assertIn("finn/icon.png", out["merged_files"])
        self.assertEqual(out["merged_files"]["finn/icon.png"]["sha256"],
                         hashlib.sha256(PNG).hexdigest())
        self.assertEqual(out["aggregation"]["accepted_count"], 4)

    def test_multi_round_collision_conflicts(self):
        p = self._project()
        out = self.dispatcher.dispatch_rounds(p["id"], [
            {"objective": "round-one notes", "seats": ["Finn", "Maya"]},
            {"objective": "round-one notes again", "seats": ["Finn", "Maya"]},
        ], FakeRouter())
        # Same bytes at same paths dedupe, no conflict.
        self.assertTrue(out["complete"], out["conflicts"])

    def test_approval_target_binding(self):
        decisions = DecisionService(self.db, self.events)
        argv = ["python3", "-m", "unittest"]
        target = approval_target("command", argv=argv)
        d = decisions.enqueue("run tests", "exact argv", kind="execute",
                              target=target, expires_at=time.time() + 3600)
        decisions.approve(d["id"])
        record = self.db.get_decision(d["id"])
        self.assertEqual(record["kind"], "execute")
        self.assertEqual(record["target"]["sha256"], target["sha256"])
        cfg = {"connectors": {"command": {
            "allowed_argv_prefix": ["python3"],
            "allowed_argv_sequences": [argv, ["python3", "-m", "pytest"]]}}}
        conn = CommandConnector(cfg, decisions=self.db)
        # Wrong target replay refused before execution.
        with self.assertRaises(UnsafeError):
            conn.run(["python3", "-m", "pytest"], decision_id=d["id"])
        # Legacy unbound approval refused.
        legacy = decisions.enqueue("legacy", "no binding")
        decisions.approve(legacy["id"])
        with self.assertRaises(UnsafeError):
            conn.run(argv, decision_id=legacy["id"])


if __name__ == "__main__":
    unittest.main()
