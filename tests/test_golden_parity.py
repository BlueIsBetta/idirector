"""Golden behavior-parity matrix tests (bench label).

Matrix rows are automated candidate checks; GOLD-05/GOLD-06 must stay
blocked (no invented Director decision/verdict). Fixture brains in the
matrix are bench fixtures, never live/own-slot/buyer proof.
"""
import json
import unittest

from idirector.golden_parity import (
    BASE_FINGERPRINT, render_markdown, run_matrix, tree_fingerprint)
from idirector.config import default_config
from idirector.providers import DEFAULT_CHAIN
from idirector.decisions import DecisionService
from idirector.db import Database
from idirector.events import EventLog
from idirector.errors import InvalidError
import os
import tempfile


class TestGoldenParityMatrix(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.matrix = run_matrix()

    def test_counts_and_denominator(self):
        m = self.matrix
        self.assertEqual(m["denominator"], 23)
        self.assertEqual(m["counts"], {"pass": 21, "fail": 0, "blocked": 2})
        self.assertEqual(m["evidence_label"], "bench")
        self.assertEqual(m["base_fingerprint"], BASE_FINGERPRINT)

    def test_every_row_shape(self):
        for row in self.matrix["rows"]:
            for key in ("id", "behavior", "golden_source",
                        "candidate_behavior", "result", "gap",
                        "evidence_label"):
                self.assertIn(key, row)
            self.assertIn(row["result"], ("pass", "fail", "blocked"))
            if row["result"] != "pass":
                self.assertTrue(row["gap"], row["id"])

    def test_gold05_gold06_blocked_not_invented(self):
        by_id = {r["id"]: r for r in self.matrix["rows"]}
        self.assertEqual(by_id["GP-22"]["result"], "blocked")
        self.assertIn("GOLD-05", by_id["GP-22"]["gap"])
        self.assertEqual(by_id["GP-23"]["result"], "blocked")
        self.assertIn("GOLD-06", by_id["GP-23"]["gap"])

    def test_required_behaviors_present(self):
        text = " ".join(r["behavior"] for r in self.matrix["rows"]).lower()
        for needle in ("augmentation", "15", "contract", "proseapproved",
                       "chair", "persistence", "bundle", "tamper",
                       "rollback", "demo cap", "watermark", "17 views",
                       "18 avatars", "generic director", "brain chain",
                       "long-memory"):
            self.assertIn(needle, text)

    def test_markdown_and_json_render(self):
        md = render_markdown(self.matrix)
        self.assertIn("21 pass / 0 fail / 2 blocked of 23", md)
        self.assertIn("pre-remint", md)
        json.dumps(self.matrix)  # serializable, no fixture secrets

    def test_fingerprint_matches_tree(self):
        count, fp = tree_fingerprint()
        self.assertEqual(count, self.matrix["candidate_file_count_pre_remint"])
        self.assertEqual(fp, self.matrix["candidate_fingerprint_pre_remint"])


class TestGoldenParityFixes(unittest.TestCase):
    def test_brain_chain_default_exact(self):
        want = ["nvidia_primary", "nvidia_secondary", "gemini", "own_key"]
        self.assertEqual(default_config()["providers"]["default_chain"], want)
        self.assertEqual(list(DEFAULT_CHAIN), want)

    def test_chair_director_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            try:
                svc = DecisionService(db, EventLog(db))
                d = svc.enqueue("Ship?", "x")
                for actor in ("Elias", "Assistant", "Operator"):
                    with self.assertRaises(InvalidError):
                        svc.approve(d["id"], actor=actor)
                    with self.assertRaises(InvalidError):
                        svc.deny(d["id"], actor=actor)
                self.assertEqual(svc.approve(d["id"])["decided_by"], "Director")
            finally:
                db.close()


if __name__ == "__main__":
    unittest.main()
