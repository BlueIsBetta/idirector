"""Append-only event log and replay/audit queries per packet 07."""
from __future__ import annotations
from typing import Any
from .db import Database


class EventLog:
    def __init__(self, db: Database) -> None:
        self.db = db

    def record(self, etype: str, actor: str, entity_type: str, entity_id: str,
               payload: dict[str, Any] | None = None, revision: int = 0) -> dict[str, Any]:
        return self.db.append_event(etype, actor, entity_type, entity_id, payload or {}, revision)

    def list(self, limit: int = 500) -> list[dict[str, Any]]:
        return self.db.list_events(limit)

    def replay(self, entity_type: str, entity_id: str) -> list[dict[str, Any]]:
        rows = self.db.query(
            "SELECT * FROM events WHERE entity_type = ? AND entity_id = ? ORDER BY id ASC",
            (entity_type, entity_id),
        )
        import json
        return [{"id": r["id"], "type": r["type"], "actor": r["actor"],
                 "entity_type": r["entity_type"], "entity_id": r["entity_id"],
                 "payload": json.loads(r["payload"]), "created_at": r["created_at"],
                 "revision": r["revision"]} for r in rows]
