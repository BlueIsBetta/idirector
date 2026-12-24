"""Leg B seat/demo repair (bench/fixture only, no live claim).

Reproduces the 2026-12-17 live surrogate failure shape (accepted 11/15;
Marcus/Zoe/Devon/Ivy rejected) with fixture routers: bounded one-file
contract, artifact-name mismatch, empty checks, summary overclaim, and
verifier prompts that previously carried no objective/contract.
"""
import json
import os
import re
import tempfile
import unittest

from idirector.augmentation import augment_intent
from idirector.contracts import parse_deliverable_contract, validate_seat_artifact
from idirector.db import Database
from idirector.dispatch import AggregationRefusedError, Dispatcher
from idirector.events import EventLog
from idirector.reviews import parse_structured_review

OBJECTIVE = (
    "Build me a tiny note keeper page where I can type a note and see it "
    "listed. Keep it as small as possible. Your one deliverable: a JSON "
    "object with keys artifact, files, checks, summary. files must contain "
    "exactly one file at path seats/<your own seat name in lowercase>.txt "
    "whose content is at most 30 words saying what your seat contributes "
    "to this note keeper. summary at most 15 words. No prose outside the JSON."
)

GOOD = lambda seat: json.dumps({
    "artifact": f"seats/{seat.lower()}.txt",
    "files": [{"path": f"seats/{seat.lower()}.txt",
               "content": f"{seat} contributes careful design and checking so "
                          "typed notes are trimmed, listed clearly, and never lost."}],
    "checks": ["path exact", "word count within cap", "summary matches content"],
    "summary": f"{seat} contribution to the note keeper.",
})
# Marcus/Zoe/Devon/Ivy first-attempt shape: artifact names a page that is
# not delivered, checks empty.
BAD = lambda seat: json.dumps({
    "artifact": "note-keeper.html",
    "files": [{"path": f"seats/{seat.lower()}.txt",
               "content": "Minimal UI and storage logic for notes."}],
    "checks": [],
    "summary": "Tiny note keeper with add and list.",
})


class ContractRouter:
    """Fixture brain: bad first artifact per seat, good on REPAIR; verifier
    accepts anything structured (deterministic gate must still reject BAD).
    Records prompts so tests can prove contract reaches seat+verifier."""

    def __init__(self):
        self.prompts = []

    def route(self, seat, prompt, system=None):
        self.prompts.append((seat, prompt, system or ""))
        if prompt.startswith("Review this artifact"):
            content = json.dumps({"verdict": "accepted",
                                  "checks": [{"name": "structured", "passed": True}],
                                  "reasons": []})
        elif prompt.startswith("REPAIR:"):
            content = GOOD(seat)
        else:
            content = BAD(seat)
        return {"content": content, "provider": "fixture",
                "model": "fixture-model", "primary_model": "fixture-model",
                "secondary_model": None, "latency_ms": 1,
                "fallback_used": False, "fallback_reason": None,
                "evidence_label": "fixture"}


class TestSeatContract(unittest.TestCase):
    def test_parse_live_objective_contract(self):
        c = parse_deliverable_contract(OBJECTIVE, "Marcus")
        self.assertEqual(c["file_count"], 1)
        self.assertEqual(c["path"], "seats/marcus.txt")
        self.assertEqual(c["content_max_words"], 30)
        self.assertEqual(c["summary_max_words"], 15)

    def test_no_explicit_contract_no_invented_gate(self):
        # No explicit contract invents no extra terms (path/count/caps),
        # but the baseline structured-artifact shape always applies:
        # prose and file-less JSON are rejected, never approved.
        self.assertIsNone(parse_deliverable_contract("build it", "Marcus"))
        self.assertTrue(validate_seat_artifact("anything", "Marcus", None))
        good = json.dumps({"artifact": "marcus.txt",
                           "files": [{"path": "marcus.txt",
                                      "content": "real contribution"}],
                           "checks": ["built"], "summary": "marcus summary"})
        self.assertEqual(validate_seat_artifact(good, "Marcus", None), [])

    def test_bad_shape_rejected_deterministically(self):
        c = parse_deliverable_contract(OBJECTIVE, "Zoe")
        errors = validate_seat_artifact(BAD("Zoe"), "Zoe", c)
        self.assertTrue(any(e.startswith("artifact_name_mismatch") for e in errors), errors)
        self.assertTrue(any(e.startswith("checks_empty") for e in errors), errors)

    def test_word_caps_and_path_enforced(self):
        c = parse_deliverable_contract(OBJECTIVE, "Devon")
        over = json.dumps({"artifact": "seats/devon.txt",
                           "files": [{"path": "seats/other.txt",
                                      "content": "word " * 31}],
                           "checks": ["x"], "summary": "word " * 16})
        errors = validate_seat_artifact(over, "Devon", c)
        for prefix in ("path_mismatch", "content_word_cap", "summary_word_cap"):
            self.assertTrue(any(e.startswith(prefix) for e in errors), (prefix, errors))

    def test_good_shape_passes(self):
        for seat in ("Marcus", "Zoe", "Devon", "Ivy"):
            c = parse_deliverable_contract(OBJECTIVE, seat)
            self.assertEqual(validate_seat_artifact(GOOD(seat), seat, c), [])

    def test_augmentation_carries_contract(self):
        spec = augment_intent(OBJECTIVE)["augmented_spec"]
        self.assertEqual(spec["deliverable_contract"]["file_count"], 1)
        self.assertTrue(any("deliverable contract" in a
                            for a in spec["acceptance_draft"]))


class TestStructuredReview(unittest.TestCase):
    def test_prose_never_approves(self):
        r = parse_structured_review("Looks good, approved.")
        self.assertEqual(r["verdict"], "rejected")
        self.assertEqual(r["proseApproved"], 0)

    def test_accepted_without_checks_rejected(self):
        r = parse_structured_review(json.dumps(
            {"verdict": "accepted", "checks": [], "reasons": []}),
            require_checks=True)
        self.assertEqual(r["verdict"], "rejected")

    def test_bogus_string_checks_never_approve(self):
        # Maya/Devon defect 1: string checks and bogus passed values
        # ("false"/"true"/1/missing/null), empty/duplicate/unnamed
        # checks all reject an accepted verdict.
        for checks in ([{"name": "x", "passed": "false"}],
                       [{"name": "x", "passed": "true"}],
                       [{"name": "x", "passed": 1}],
                       [{"name": "x"}],
                       [{"name": "x", "passed": None}],
                       ["structured"], [], [42],
                       [{"passed": True}],
                       [{"name": "x", "passed": True},
                        {"name": "x", "passed": True}]):
            r = parse_structured_review(json.dumps(
                {"verdict": "accepted", "checks": checks, "reasons": []}))
            self.assertEqual(r["verdict"], "rejected", checks)
            self.assertEqual(r["proseApproved"], 0)
        r = parse_structured_review(json.dumps(
            {"verdict": "accepted",
             "checks": [{"name": "path exact", "passed": True}],
             "reasons": []}))
        self.assertEqual(r["verdict"], "accepted")

    def test_accepted_with_failed_check_rejected(self):
        r = parse_structured_review(json.dumps(
            {"verdict": "accepted",
             "checks": [{"name": "path", "passed": False}], "reasons": []}))
        self.assertEqual(r["verdict"], "rejected")


class TestDispatchRepairLoop(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "t.db"))
        self.dispatcher = Dispatcher(self.db, EventLog(self.db))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_deterministic_gate_forces_repair_then_accepts(self):
        p = self.dispatcher.create_project("Tiny note keeper", OBJECTIVE)
        self.dispatcher.augment(p["id"], lambda intent, project_id=None:
                                {"augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        router = ContractRouter()
        out = self.dispatcher.dispatch_team(
            p["id"], OBJECTIVE, router,
            seats=["Marcus", "Zoe", "Devon", "Ivy"])
        self.assertEqual(out["proseApproved"], 0)
        self.assertEqual(out["aggregation"]["accepted_count"], 4)
        for r in out["results"]:
            self.assertTrue(r["repair_attempted"], r["seat"])
            self.assertEqual([a["verdict"] for a in r["attempts"]],
                             ["rejected", "accepted"], r["seat"])
            self.assertTrue(r["attempts"][0]["deterministic_errors"], r["seat"])
            self.assertEqual(r["deterministic_errors"], [])
            self.assertEqual(r["seat_contract"]["path"],
                             f"seats/{r['seat'].lower()}.txt")
        # Contract reaches seat system prompt, verifier prompt, repair prompt.
        systems = " ".join(s for _, _, s in router.prompts)
        self.assertIn("machine-checked", systems)
        reviews = [pr for _, pr, _ in router.prompts
                   if pr.startswith("Review this artifact")]
        # First attempts fail the deterministic contract and spend no
        # verifier call; only the repaired artifacts are reviewed.
        self.assertEqual(len(reviews), 4)
        for pr in reviews:
            self.assertIn("Objective:", pr)
            self.assertIn("do not require code", pr)
            self.assertIn("Deterministic contract errors:", pr)
        repairs = [pr for _, pr, _ in router.prompts if pr.startswith("REPAIR:")]
        self.assertEqual(len(repairs), 4)
        for pr in repairs:
            self.assertIn("artifact_name_mismatch", pr)
            self.assertIn("checks_empty", pr)


class TestNoContractProseMayaDevon(unittest.TestCase):
    """Defect 5: prose artifact + accepting verifier still never
    accepted when no explicit contract was stated."""

    def test_prose_artifact_never_accepted_in_dispatch(self):
        class ProseRouter:
            def route(self, seat, prompt, system=None):
                if prompt.startswith("Review this artifact"):
                    content = json.dumps({"verdict": "accepted", "checks": [
                        {"name": "structured", "passed": True}],
                        "reasons": []})
                else:
                    content = "I built it, trust me. Prose only."
                return {"content": content, "provider": "fixture",
                        "model": "fixture-model",
                        "primary_model": "fixture-model",
                        "secondary_model": None, "latency_ms": 1,
                        "fallback_used": False, "fallback_reason": None,
                        "evidence_label": "fixture"}

        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            self.addCleanup(db.close)
            d = Dispatcher(db, EventLog(db))
            p = d.create_project("T", "build")
            d.augment(p["id"], lambda intent, project_id=None:
                      {"augmented_spec": {}, "unknowns": []})
            d.approve_intent(p["id"])
            with self.assertRaises(AggregationRefusedError) as ctx:
                d.dispatch_team(p["id"], "build", ProseRouter(),
                                seats=["Elias", "Clara"])
            self.assertEqual(ctx.exception.details["accepted_count"], 0)
            self.assertEqual(ctx.exception.details["proseApproved"], 0)


WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")


def _read(rel):
    with open(os.path.join(WEB, rel), encoding="utf-8") as f:
        return f.read()


class TestDemoAndViews(unittest.TestCase):
    def test_views_tabs_templates_reconciled_17(self):
        html = _read("index.html")
        tabs = re.findall(r'data-view="([a-z]+)"', html)
        templates = re.findall(r'<template id="tpl-([a-z]+)"', html)
        views_js = _read("js/views.js")
        block = views_js.split("const views = {", 1)[1].split("};", 1)[0]
        renderers = re.findall(r"^\s+([a-z]+):", block, re.M)
        state = _read("js/state.js")
        listed = re.findall(r'"([a-z]+)"',
                            state.split("VIEW_NAMES = [", 1)[1].split("];", 1)[0])
        self.assertEqual(len(tabs), 17)
        self.assertEqual(tabs, templates)
        self.assertEqual(tabs, renderers)
        self.assertEqual(tabs, listed)

    def test_demo_banner_cap_generic_director_no_price(self):
        html = _read("index.html")
        self.assertIn('id="demo-banner"', html)
        self.assertIn("Demo preview", html)
        self.assertIn('id="surface-demo-cap"', html)
        state = _read("js/state.js")
        self.assertIn("limit: 5", state)
        self.assertIn("demoCap", _read("js/views.js"))
        app = _read("js/app.js")
        self.assertIn('"Director"', app)
        self.assertIn("demo-banner", app)
        for root, _dirs, files in os.walk(WEB):
            for fn in files:
                if fn.endswith(".test.js") or not fn.endswith((".html", ".css", ".js")):
                    continue
                with open(os.path.join(root, fn), encoding="utf-8") as f:
                    content = f.read()
                visible = re.sub(r"<!--[\s\S]*?-->", "", content)
                visible = re.sub(r"/\*[\s\S]*?\*/", "", visible)
                self.assertNotIn("Billy", visible, fn)
                if fn == "index.html":
                    visible = re.sub(r'<template id="tpl-settings">[\s\S]*?</template>', "", visible)
                if fn == "views.js":
                    visible = visible.split("Checkout could not open")[0]
                self.assertNotRegex(visible, r"\$\s?\d", fn)
                self.assertNotIn("14.99", visible, fn)
                self.assertNotIn("$29", visible, fn)


if __name__ == "__main__":
    unittest.main()
