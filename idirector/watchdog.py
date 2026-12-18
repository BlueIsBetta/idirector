"""Stale detection, requeue once then block, structured review per packet 07."""
from __future__ import annotations
import uuid
from datetime import datetime, timezone
from typing import Any

from .db import Database, now_iso
from .events import EventLog
from .models import TaskStatus


def _parse_iso(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


class Watchdog:
    def __init__(self, db: Database, events: EventLog, timeout_seconds: int = 120) -> None:
        self.db = db
        self.events = events
        self.timeout_seconds = timeout_seconds

    def sweep(self) -> list[dict[str, Any]]:
        """Detect stale leases and act: requeue once, then block. Returns list of watchdog actions."""
        now = datetime.now(timezone.utc)
        actions: list[dict[str, Any]] = []
        for t in self.db.list_tasks():
            if t["status"] not in (TaskStatus.CLAIMED.value, TaskStatus.WORKING.value):
                continue
            hb = t.get("heartbeat_at")
            if not hb:
                stale = True
            else:
                age = (now - _parse_iso(hb)).total_seconds()
                stale = age > self.timeout_seconds
            if not stale:
                continue
            actions.append(self._act_on_stale(t))
        return actions

    def _act_on_stale(self, t: dict[str, Any]) -> dict[str, Any]:
        attempts = t["attempts"]
        if attempts == 0:
            updated = self.db.update_task(
                t["id"], t["revision"],
                status=TaskStatus.QUEUED.value, lease_id=None, heartbeat_at=None, attempts=1,
            )
            self.events.record("watchdog.requeued", "Watchdog", "task", t["id"],
                               {"reason": "stale_lease", "attempt": 1}, revision=updated["revision"])
            return {"task_id": t["id"], "action": "requeued", "attempt": 1}
        else:
            updated = self.db.update_task(
                t["id"], t["revision"],
                status=TaskStatus.BLOCKED.value, lease_id=None, heartbeat_at=None,
            )
            self.events.record("watchdog.blocked", "Watchdog", "task", t["id"],
                               {"reason": "stale_lease_after_requeue"}, revision=updated["revision"])
            rid = f"rev-{uuid.uuid4().hex[:12]}"
            self.db.create_review(
                rid, verifier="Watchdog", verdict="Improve", score=0.0, passed=0, total=0,
                task_id=t["id"],
                evidence=[{"kind": "watchdog", "detail": "stale lease after requeue"}],
            )
            return {"task_id": t["id"], "action": "blocked", "review_id": rid}
