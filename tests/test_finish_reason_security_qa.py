"""Zoe/Devon: finish_reason truncation + security/QA seat contracts.

Negative controls: every refusal below must stay refused; a pass on any
of them is a bench failure. Fixture router only, labelled bench.
"""
import json
import os
import tempfile
import unittest

from idirector.contracts import finish_reason_error, validate_seat_artifact
from idirector.db import Database
from idirector.dispatch import AggregationRefusedError, Dispatcher
from idirector.events import EventLog


def art(path="zoe/note.txt", content="clean note", checks=None, summary="done"):
    return json.dumps({
        "artifact": path, "files": [{"path": path, "content": content}],
        "checks": checks if checks is not None else [{"name": "read", "passed": True}],
        "summary": summary})


class TestFinishReason(unittest.TestCase):
    def test_clean_reasons(self):
        for r in (None, "", "stop", "STOP", "end_turn"):
            self.assertIsNone(finish_reason_error(r), r)

    def test_truncated_reasons(self):
        for r in ("length", "MAX_TOKENS", "max_output_tokens"):
            self.assertIn("truncated:", finish_reason_error(r))
            errors = validate_seat_artifact(art(), "Zoe", None, finish_reason=r)
            self.assertTrue(any(e.startswith("truncated:") for e in errors))

    def test_blocked_and_unknown_fail_closed(self):
        self.assertIn("finish_blocked:", finish_reason_error("SAFETY"))
        self.assertIn("finish_reason_unknown:", finish_reason_error("weird"))


class TestSecurityQaContracts(unittest.TestCase):
    def assertRefused(self, content, needle):
        errors = validate_seat_artifact(content, "Zoe", None)
        self.assertTrue(any(needle in e for e in errors), errors)

    def test_clean_passes(self):
        self.assertEqual(validate_seat_artifact(art(), "Zoe", None), [])

    def test_path_safety(self):
        for p in ("../evil.txt", "/etc/passwd", "a\\b.txt", "a//b.txt", "C:/x.txt"):
            self.assertRefused(art(p), "path_unsafe")

    def test_secret_refused_without_echo(self):
        secret = "sk-" + "A" * 30
        errors = validate_seat_artifact(art(content=f"key {secret}"), "Zoe", None)
        self.assertTrue(any("secret_in_artifact" in e for e in errors))
        self.assertNotIn(secret, " ".join(errors))

    def test_svg_unsafe(self):
        self.assertRefused(art("i.svg", "<svg><script>x</script></svg>"), "svg_unsafe")
        self.assertRefused(art("i.svg", '<svg onload="x()"></svg>'), "svg_unsafe")
        self.assertEqual(validate_seat_artifact(
            art("i.svg", '<svg><rect width="1"/></svg>'), "Zoe", None), [])

    def test_checks_qa(self):
        self.assertRefused(art(checks=[{"name": "gate", "passed": False}]),
                           "checks_failed:gate")
        self.assertRefused(art(checks=[{"name": "gate", "passed": "true"}]),
                           "checks_invalid")


class TruncatingRouter:
    """Seat always truncates; verifier must never be called."""
    def __init__(self):
        self.review_calls = 0

    def route(self, seat, prompt, system=None, **kwargs):
        if "Review this artifact" in prompt:
            self.review_calls += 1
        return {"content": art(f"{seat.lower()}/note.txt"),
                "provider": "fixture", "model": "fixture-model",
                "evidence_label": "fixture", "finish_reason": "length"}


class TestDispatchTruncation(unittest.TestCase):
    def test_truncated_never_verifier_judged(self):
        tmp = tempfile.TemporaryDirectory()
        db = Database(os.path.join(tmp.name, "zoe.db"))
        try:
            dispatcher = Dispatcher(db, EventLog(db))
            project = dispatcher.create_project("T", "I")
            dispatcher.augment(project["id"], lambda intent, project_id=None: {
                "augmented_spec": {}, "unknowns": []})
            dispatcher.approve_intent(project["id"])
            router = TruncatingRouter()
            # 0 accepted: aggregation refuses by name, never bundle-ready.
            with self.assertRaises(AggregationRefusedError):
                dispatcher.dispatch_team(
                    project["id"], "notes", router, seats=["Zoe", "Devon"])
            self.assertEqual(router.review_calls, 0)
        finally:
            db.close()
            tmp.cleanup()


if __name__ == "__main__":
    unittest.main()
