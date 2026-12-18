"""Independent verifier reviews, scores from evidence only per packet 07."""
from __future__ import annotations
import uuid
from typing import Any

from .db import Database
from .events import EventLog
from .errors import InvalidError
from .teams import require_seat


class ReviewService:
    def __init__(self, db: Database, events: EventLog) -> None:
        self.db = db
        self.events = events

    def submit_review(self, verifier: str, verdict: str, passed: int, total: int,
                      task_id: str | None = None, delivery_id: str | None = None,
                      evidence: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        require_seat(verifier, "verifier")
        if verdict not in ("Verdict", "Works", "Improve"):
            raise InvalidError("verdict must be Verdict, Works, or Improve")
        if total < 0 or passed < 0 or passed > total:
            raise InvalidError("passed/total counts invalid")
        if total == 0 and verdict in ("Works", "Verdict"):
            raise InvalidError("cannot give Works/Verdict on absent evidence (0/0)")
        score = (passed / total) if total else 0.0
        if verdict == "Improve":
            score = 0.0
        rid = f"rev-{uuid.uuid4().hex[:12]}"
        r = self.db.create_review(rid, verifier=verifier, verdict=verdict, score=score,
                                  passed=passed, total=total, task_id=task_id,
                                  delivery_id=delivery_id, evidence=evidence or [])
        self.events.record("review.submitted", verifier, "review", rid,
                           {"task_id": task_id, "verdict": verdict, "passed": passed, "total": total})
        return r

    def list_reviews(self) -> list[dict[str, Any]]:
        return self.db.list_reviews()


def parse_structured_review(content, require_checks: bool = False) -> dict[str, Any]:
    """Structured verifier review only; prose never approves.

    Acceptance requires a JSON object, verdict accepted, and a non-empty
    checks list where every check is an object with a non-empty string
    name and passed exactly True (the {name, passed, detail} shape the
    verifier prompt orders). String checks, missing/bogus passed values
    ("false", "true", 1, null), unnamed checks, duplicate check names,
    and empty checks all reject an "accepted" verdict: acceptance must
    name the verifications that passed, never infer them. require_checks
    is kept for call-site compatibility; checks are always required."""
    import json as _json
    rejected = lambda reason: {"verdict": "rejected", "checks": [],
                               "reasons": [reason], "structured": False,
                               "proseApproved": 0}
    if not isinstance(content, str):
        return rejected("non_string_review")
    text = content.strip()
    if text.startswith("```"):
        text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
        nl = text.find("\n")
        if nl != -1 and text[:nl].strip().lower() in ("json", ""):
            text = text[nl + 1:]
    try:
        data = _json.loads(text)
    except _json.JSONDecodeError:
        return rejected("prose_not_accepted")
    if not isinstance(data, dict):
        return rejected("review_not_object")
    verdict = data.get("verdict")
    checks = data.get("checks") if isinstance(data.get("checks"), list) else []
    reasons = data.get("reasons") if isinstance(data.get("reasons"), list) else []
    reasons = [str(r) for r in reasons]
    if verdict not in ("accepted", "rejected"):
        verdict = "rejected"
        reasons = reasons or ["verdict_missing_or_invalid"]
    if verdict == "accepted":
        if not checks:
            verdict = "rejected"
            reasons = reasons + ["accepted_without_checks: acceptance requires "
                                 "a non-empty checks list"]
        bogus = [c for c in checks
                 if not isinstance(c, dict)
                 or not isinstance(c.get("name"), str)
                 or not c["name"].strip()
                 or c.get("passed") is not True]
        if bogus:
            verdict = "rejected"
            reasons = reasons + ["accepted_with_bogus_checks: every check must "
                                 "be {name, passed: true}; string checks and "
                                 "missing/non-boolean passed never approve"]
        names = [c["name"].strip() for c in checks
                 if isinstance(c, dict) and isinstance(c.get("name"), str)]
        if len(names) != len(set(names)):
            verdict = "rejected"
            reasons = reasons + ["accepted_with_duplicate_checks: check names "
                                 "must be distinct, never double-counted"]
    return {"verdict": verdict, "checks": checks, "reasons": reasons,
            "structured": True, "proseApproved": 0}
