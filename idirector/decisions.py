"""Decision queue, approve/deny, audit per packet 07."""
from __future__ import annotations
import uuid
from typing import Any

from .db import Database
from .events import EventLog
from .errors import InvalidError
from .models import DecisionStatus


class DecisionService:
    def __init__(self, db: Database, events: EventLog) -> None:
        self.db = db
        self.events = events

    def enqueue(self, title: str, description: str,
                project_id: str | None = None, task_id: str | None = None,
                evidence: list[dict[str, Any]] | None = None,
                kind: str | None = None,
                target: dict[str, Any] | None = None,
                expires_at: float | None = None) -> dict[str, Any]:
        if not title or not title.strip():
            raise InvalidError("decision title required", {"field": "title"})
        # Risky execution approvals must name kind + exact target at
        # enqueue time; the connector refuses unbound approvals.
        if kind is not None and target is None:
            raise InvalidError(
                "approval kind requires an exact target binding",
                {"field": "target", "kind": kind})
        if kind is not None and expires_at is None:
            raise InvalidError(
                "approval kind requires an expiry",
                {"field": "expires_at", "kind": kind})
        did = f"dec-{uuid.uuid4().hex[:12]}"
        d = self.db.create_decision(
            did, title.strip(), description, project_id, task_id, evidence,
            kind=kind, target=target, expires_at=expires_at)
        self.events.record("decision.enqueued", "Operator", "decision", did,
                           {"title": title, "project_id": project_id,
                            "kind": kind,
                            "target_sha256": (target or {}).get("sha256")})
        return d

    def approve(self, did: str, actor: str = "Director") -> dict[str, Any]:
        # Approval chair is Director-only; a builder/coordinator seat
        # deciding its own queue would break the golden chair behavior.
        if actor != "Director":
            raise InvalidError("only Director may approve a decision",
                               {"field": "actor", "actor": actor})
        d = self.db.decide(did, actor, "approved")
        self.events.record("decision.approved", actor, "decision", did, {"status": "approved"})
        return d

    def deny(self, did: str, actor: str = "Director") -> dict[str, Any]:
        if actor != "Director":
            raise InvalidError("only Director may deny a decision",
                               {"field": "actor", "actor": actor})
        d = self.db.decide(did, actor, "denied")
        self.events.record("decision.denied", actor, "decision", did, {"status": "denied"})
        return d

    def list_pending(self) -> list[dict[str, Any]]:
        return self.db.list_decisions(status=DecisionStatus.PENDING.value)

    def list_all(self) -> list[dict[str, Any]]:
        return self.db.list_decisions()
