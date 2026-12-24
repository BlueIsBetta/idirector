"""Bench tests for blocker repairs (fixture only, no live keys/network):
(a) owning-seat repair loop, (b) config env-label defaults fail-closed,
(c) checkout idempotency persistence across restart, (d) golden
denominator == declared, (e) BM25 long-memory organ + shared path."""
import json
import os
import tempfile
import unittest

from idirector.checkout import CheckoutService, StripeShapedAdapter, sign_webhook_payload
from idirector.config import default_config, write_config
from idirector.db import Database
from idirector.dispatch import AggregationRefusedError, Dispatcher
from idirector.events import EventLog
from idirector.gates import GateService
from idirector.license import LicenseService
from idirector.long_memory import LongMemory, pack_shared_memory
from idirector.memory import MemoryService
from idirector.providers import missing_provider_fields

ENV_LABELS = ("IDIRECTOR_NVIDIA_API_KEY", "IDIRECTOR_GEMINI_API_KEY",
              "IDIRECTOR_STRIPE_WEBHOOK_SECRET", "IDIRECTOR_LICENSE_SECRET")


class FixtureRouter:
    """Rejects first artifact per seat unless it carries FIXED; repair
    prompt (contains REPAIR + reviewer reason) yields FIXED when fixable."""
    def __init__(self, fixable=True):
        self.fixable = fixable
        self.prompts = []

    def route(self, seat, prompt, system=None):
        self.prompts.append((seat, prompt))
        if prompt.startswith("Review this artifact"):
            ok = "FIXED" in prompt
            content = json.dumps({
                "verdict": "accepted" if ok else "rejected",
                "checks": [{"name": "structured", "passed": ok}],
                "reasons": [] if ok else ["missing_fixed_marker"]})
        elif prompt.startswith("REPAIR:"):
            assert "missing_fixed_marker" in prompt  # reviewer feedback fed back
            content = json.dumps({"artifact": f"{seat.lower()}.txt",
                                  "files": [{"path": f"{seat.lower()}.txt",
                                             "content": "FIXED" if self.fixable else "still bad"}],
                                  "checks": ["built"], "summary": "repair"})
        else:
            content = json.dumps({"artifact": f"{seat.lower()}.txt",
                                  "files": [{"path": f"{seat.lower()}.txt",
                                             "content": "first draft"}],
                                  "checks": ["built"], "summary": "draft"})
        return {"content": content, "provider": "fixture", "model": "fixture-model",
                "primary_model": "fixture-model", "secondary_model": None,
                "latency_ms": 1, "fallback_used": False, "fallback_reason": None,
                "evidence_label": "fixture"}


class TestRepairLoop(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "t.db"))
        self.dispatcher = Dispatcher(self.db, EventLog(self.db))

    def tearDown(self):
        self.db.close(); self.tmp.cleanup()

    def _project(self):
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(p["id"], lambda intent, project_id=None:
                                {"augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        return p

    def test_repair_loop_accepts_after_fix(self):
        out = self.dispatcher.dispatch_team(
            self._project()["id"], "build it", FixtureRouter(fixable=True),
            seats=["Marcus", "Priya"])
        self.assertEqual(out["proseApproved"], 0)
        self.assertEqual(out["aggregation"]["accepted_count"], 2)
        for r in out["results"]:
            self.assertEqual(r["verdict"], "accepted")
            self.assertTrue(r["repair_attempted"])
            self.assertEqual([a["verdict"] for a in r["attempts"]],
                             ["rejected", "accepted"])
            self.assertEqual(r["attempts"][0]["reasons"], ["missing_fixed_marker"])
            self.assertEqual(r["review_reasons"], [])

    def test_repair_loop_still_rejects_persistent_bad(self):
        with self.assertRaises(AggregationRefusedError) as ctx:
            self.dispatcher.dispatch_team(
                self._project()["id"], "build it", FixtureRouter(fixable=False),
                seats=["Marcus", "Priya"])
        self.assertEqual(ctx.exception.details["accepted_count"], 0)
        self.assertEqual(ctx.exception.details["proseApproved"], 0)


class TestConfigDefaults(unittest.TestCase):
    def test_defaults_names_only_and_missing_names_env_labels(self):
        cfg = default_config()
        self.assertEqual(cfg["providers"]["nvidia"]["endpoint"],
                         "https://integrate.api.nvidia.com/v1/chat/completions")
        self.assertEqual(cfg["providers"]["nvidia"]["env_var"],
                         "IDIRECTOR_NVIDIA_API_KEY")
        self.assertEqual(cfg["providers"]["gemini"]["endpoint"],
                         "https://generativelanguage.googleapis.com")
        self.assertEqual(cfg["providers"]["gemini"]["model"],
                         "gemini-3.5-flash-lite")
        self.assertEqual(cfg["providers"]["gemini"]["env_var"],
                         "IDIRECTOR_GEMINI_API_KEY")
        self.assertEqual(cfg["checkout"]["webhook_secret_env"],
                         "IDIRECTOR_STRIPE_WEBHOOK_SECRET")
        self.assertEqual(cfg["checkout"]["license_secret_env"],
                         "IDIRECTOR_LICENSE_SECRET")
        saved = {v: os.environ.pop(v, None) for v in ENV_LABELS}
        try:
            self.assertEqual(missing_provider_fields(cfg),
                             ["env.IDIRECTOR_NVIDIA_API_KEY",
                              "env.IDIRECTOR_GEMINI_API_KEY"])
        finally:
            for v, val in saved.items():
                if val is not None:
                    os.environ[v] = val

    def test_checkout_blocked_names_exact_env_label(self):
        from idirector.api import AppContext
        saved = {v: os.environ.pop(v, None) for v in ENV_LABELS}
        try:
            with tempfile.TemporaryDirectory() as tmp:
                cfg = os.path.join(tmp, "config.json")
                write_config(cfg, default_config())
                ctx = AppContext(cfg, os.path.join(tmp, "t.db"),
                                 os.path.join(tmp, "bundles"),
                                 os.path.join(tmp, "open"),
                                 os.path.join(tmp, "web"),
                                 os.path.join(tmp, "auth.json"))
                try:
                    self.assertIsNone(ctx.checkout)  # fail-closed
                    self.assertEqual(ctx.checkout_blocked_reason,
                                     "env.IDIRECTOR_STRIPE_WEBHOOK_SECRET")
                finally:
                    ctx.db.close()
        finally:
            for v, val in saved.items():
                if val is not None:
                    os.environ[v] = val


class TestCheckoutPersistence(unittest.TestCase):
    def test_restart_replay_same_license_no_double_issue(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            lic = LicenseService(db, EventLog(db), secret="fixture-license-secret")
            store = os.path.join(tmp, "checkout-idempotency.sqlite3")
            secret = "fixture-webhook-secret"

            def event(eid, sid="cs_test_1"):
                return json.dumps({"id": eid, "type": "checkout.session.completed",
                                   "data": {"object": {
                                       "id": sid, "payment_status": "paid",
                                       "amount_total": 1499, "currency": "usd",
                                       "customer_email": "b@example.com"}}}).encode()

            svc = CheckoutService(StripeShapedAdapter(secret), lic,
                                  store_path=store)
            raw = event("evt_1")
            out1 = svc.handle_webhook(raw, sign_webhook_payload(secret, raw))
            self.assertTrue(out1["license_issued"])
            # Restart: new service instance on same store.
            svc2 = CheckoutService(StripeShapedAdapter(secret), lic,
                                   store_path=store)
            out2 = svc2.handle_webhook(raw, sign_webhook_payload(secret, raw))
            self.assertTrue(out2["duplicate"])
            self.assertEqual(out2["license_key"], out1["license_key"])
            # Same session, new event id: same key, no double-issue.
            raw3 = event("evt_2")
            out3 = svc2.handle_webhook(raw3, sign_webhook_payload(secret, raw3))
            self.assertTrue(out3["duplicate_session"])
            self.assertEqual(out3["license_key"], out1["license_key"])
            db.close()


class TestGoldenDenominator(unittest.TestCase):
    def test_emitted_rows_match_declared_denominator(self):
        with tempfile.TemporaryDirectory() as tmp:
            staging = os.path.join(tmp, "staging"); golden = os.path.join(tmp, "golden")
            for d, body in ((staging, "a"), (golden, "b")):
                os.makedirs(d)
                with open(os.path.join(d, "README.md"), "w") as f:
                    f.write(body)
            db = Database(os.path.join(tmp, "t.db"))
            gates = GateService(db, EventLog(db))
            cfg = default_config()
            cfg["candidate"].update({"staging_path": staging,
                                     "golden_path": golden,
                                     "production_path": golden})
            rep = gates.run_golden_parity(cfg)
            self.assertEqual(rep["counts"]["denominator"], 6)
            self.assertEqual(rep["counts"]["total"], 6)
            self.assertEqual(len(rep["checks"]), 6)
            self.assertNotIn("GOLD-DIFF", [c["id"] for c in rep["checks"]])
            gold04 = [c for c in rep["checks"] if c["id"] == "GOLD-04"][0]
            self.assertEqual(gold04["status"], "BLOCKED")  # unbound trees cannot invent a FAIL/PASS
            self.assertEqual(gold04["details"]["binding_status"], "unbound")
            db.close()


class TestLongMemory(unittest.TestCase):
    def test_bm25_pack_citations_budget_dedupe(self):
        lm = LongMemory()
        lm.add_document("notes.md", "The license format uses a key pattern. " * 30)
        lm.add_document("notes.md", "The license format uses a key pattern. " * 30)
        lm.add_document("other.txt", "Cooking rice needs water and heat. " * 30)
        lm.build()
        packed = lm.pack("license format key", budget=600)
        self.assertIn("[notes.md@", packed)
        self.assertLessEqual(len(packed), 600)
        self.assertNotIn("Cooking", packed)

    def test_pack_shared_memory_fallback_and_head(self):
        self.assertEqual(pack_shared_memory("q", "small", budget=4000), "small")
        full = "DIRECTIVE HEAD " + ("filler words here. " * 400) + \
               " provider brain model key details " * 20
        packed = pack_shared_memory("provider brain", full, budget=1200)
        self.assertTrue(packed.startswith("DIRECTIVE HEAD"))
        self.assertLessEqual(len(packed), 1200 + 800)

    def test_memory_service_shared_path_bm25(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            mem = MemoryService(db)
            mem.add_document("Build notes", "We will build a bundle with tests.")
            mem.add_document("Cooking", "Rice and water in a pot.")
            packed = mem.pack("build bundle", budget=200)
            self.assertEqual(packed["engine"], "bm25_long_memory")
            self.assertTrue(packed["items"])
            self.assertIn("@", packed["provenance"][0]["citation"])
            self.assertLessEqual(packed["tokens_used"], 200)
            db.close()


if __name__ == "__main__":
    unittest.main()


class TestContractBlockNoInventionMayaDevon(unittest.TestCase):
    """Defect 4: contract block states only stated terms."""

    block = staticmethod(Dispatcher._contract_block)

    def test_cap_only_no_invented_path_or_count(self):
        text = self.block("Maya", {"summary_max_words": 15})
        self.assertNotIn("<contract path>", text)
        self.assertNotIn("exactly 1 file", text)
        self.assertIn("15 words", text)

    def test_path_only_no_invented_count(self):
        text = self.block("Maya", {"path": "seats/maya.txt"})
        self.assertIn("seats/maya.txt", text)
        self.assertNotIn("exactly 1 file", text)

    def test_count_only_no_invented_path(self):
        text = self.block("Maya", {"file_count": 1})
        self.assertIn("exactly 1 file", text)
        self.assertNotIn("<contract path>", text)

    def test_full_contract_still_exact(self):
        text = self.block("Maya", {"file_count": 1,
                                   "path": "seats/maya.txt",
                                   "content_max_words": 30,
                                   "summary_max_words": 15})
        self.assertIn("exactly 1 file at path seats/maya.txt", text)
        self.assertIn("machine-checked", text)
