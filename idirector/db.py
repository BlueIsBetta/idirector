"""SQLite migrations, transactions, repositories, optimistic concurrency per packet 07."""
from __future__ import annotations
import sqlite3
import json
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from .blobs import validate_registry_entry
from .errors import InvalidError

SCHEMA_VERSION = 3

TABLES = [
    "projects", "tasks", "contracts", "deliveries", "delivery_files", "events",
    "decisions", "reviews", "memory_documents", "agent_files", "secret_references",
    "provider_ledger", "check_results", "gate_reports", "rollback_records", "license_state",
    "blobs", "blob_registry", "artifact_parts",
    "build_plans", "plan_files", "plan_waves",
]

MIGRATION_SQL = """
CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  director_intent TEXT NOT NULL,
  augmented_spec TEXT NOT NULL DEFAULT '{}',
  unknowns TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  owner TEXT NOT NULL,
  verifier TEXT NOT NULL,
  status TEXT NOT NULL,
  lease_id TEXT,
  heartbeat_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  contract_id TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (project_id) REFERENCES projects(id)
);

CREATE TABLE IF NOT EXISTS contracts (
  contract_id TEXT PRIMARY KEY,
  schema_version TEXT NOT NULL,
  kind TEXT NOT NULL,
  project_id TEXT NOT NULL,
  task_id TEXT,
  from_seat TEXT NOT NULL,
  to_seat TEXT NOT NULL,
  owner TEXT NOT NULL,
  verifier TEXT NOT NULL,
  plain_director_view TEXT NOT NULL,
  machine_payload TEXT NOT NULL,
  inputs TEXT NOT NULL,
  outputs TEXT NOT NULL,
  acceptance TEXT NOT NULL,
  evidence_required TEXT NOT NULL,
  unknowns TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  task_id TEXT,
  author_seat TEXT NOT NULL,
  verifier TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL,
  evidence TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS delivery_files (
  delivery_id TEXT NOT NULL,
  path TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  owner TEXT NOT NULL,
  status TEXT NOT NULL,
  authorship TEXT NOT NULL,
  PRIMARY KEY (delivery_id, path),
  FOREIGN KEY (delivery_id) REFERENCES deliveries(id)
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  actor TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  task_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  evidence TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  kind TEXT,
  target TEXT,
  expires_at REAL,
  target_sha256 TEXT,
  consumed_at TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  task_id TEXT,
  delivery_id TEXT,
  verifier TEXT NOT NULL,
  verdict TEXT NOT NULL,
  score REAL NOT NULL,
  passed INTEGER NOT NULL,
  total INTEGER NOT NULL,
  evidence TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  provenance TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS agent_files (
  seat TEXT NOT NULL,
  path TEXT NOT NULL,
  content TEXT NOT NULL,
  content_sha256 TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  owner TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'seat',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (seat, path)
);

CREATE TABLE IF NOT EXISTS secret_references (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  env_var_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unconfigured',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS provider_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seat TEXT NOT NULL,
  primary_model TEXT NOT NULL,
  secondary_model TEXT,
  fallback_reason TEXT,
  latency_ms INTEGER,
  result TEXT NOT NULL,
  evidence_label TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS check_results (
  id TEXT PRIMARY KEY,
  gate TEXT,
  status TEXT NOT NULL,
  evidence_label TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  stdout_tail TEXT NOT NULL DEFAULT '',
  stderr_tail TEXT NOT NULL DEFAULT '',
  exit_code INTEGER
);

CREATE TABLE IF NOT EXISTS gate_reports (
  gate TEXT NOT NULL,
  run_id TEXT NOT NULL,
  status TEXT NOT NULL,
  checks TEXT NOT NULL DEFAULT '[]',
  blockers TEXT NOT NULL DEFAULT '[]',
  fingerprint TEXT NOT NULL,
  evidence_label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (gate, run_id)
);

CREATE TABLE IF NOT EXISTS rollback_records (
  id TEXT PRIMARY KEY,
  staging_path TEXT NOT NULL,
  reason TEXT NOT NULL,
  changed_files TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  restored_at TEXT
);

CREATE TABLE IF NOT EXISTS license_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  demo INTEGER NOT NULL DEFAULT 1,
  license_key TEXT,
  activated_at TEXT,
  director_label TEXT NOT NULL DEFAULT 'Director'
);

INSERT OR IGNORE INTO license_state (id, demo, director_label) VALUES (1, 1, 'Director');

CREATE TABLE IF NOT EXISTS blobs (
  sha256 TEXT PRIMARY KEY,
  bytes INTEGER NOT NULL,
  media_type TEXT,
  source TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blob_registry (
  ref TEXT PRIMARY KEY,
  path TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  media_type TEXT,
  source TEXT NOT NULL,
  license TEXT,
  url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS build_plans (
  plan_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  plan_sha256 TEXT NOT NULL,
  plan_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'validated',
  waves_used INTEGER NOT NULL DEFAULT 0,
  calls_used INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id)
);

CREATE TABLE IF NOT EXISTS plan_files (
  plan_id TEXT NOT NULL,
  path TEXT NOT NULL,
  owner TEXT NOT NULL,
  verifier TEXT NOT NULL,
  kind TEXT NOT NULL,
  organ TEXT,
  depends_on_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'planned',
  attempts INTEGER NOT NULL DEFAULT 0,
  wave_last INTEGER,
  artifact_sha256 TEXT,
  bytes INTEGER,
  task_id TEXT,
  state_key TEXT,
  last_reasons_json TEXT NOT NULL DEFAULT '[]',
  artifact_json TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (plan_id, path),
  FOREIGN KEY (plan_id) REFERENCES build_plans(plan_id)
);

CREATE TABLE IF NOT EXISTS plan_waves (
  plan_id TEXT NOT NULL,
  wave INTEGER NOT NULL,
  status TEXT NOT NULL,
  shared_state_path TEXT,
  selected_json TEXT NOT NULL DEFAULT '[]',
  accepted_json TEXT NOT NULL DEFAULT '[]',
  failed_json TEXT NOT NULL DEFAULT '[]',
  calls_reserved INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  PRIMARY KEY (plan_id, wave),
  FOREIGN KEY (plan_id) REFERENCES build_plans(plan_id)
);

CREATE TABLE IF NOT EXISTS artifact_parts (
  project_id TEXT NOT NULL,
  path TEXT NOT NULL,
  part_index INTEGER NOT NULL,
  part_count INTEGER NOT NULL,
  final INTEGER NOT NULL,
  content TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  seat TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (project_id, path, part_index)
);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Database:
    def __init__(self, path: str) -> None:
        self.path = path
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON")
        self._conn.execute("PRAGMA journal_mode = WAL")
        self._migrate()

    def _migrate(self) -> None:
        with self._lock:
            self._conn.executescript(MIGRATION_SQL)
            _cols = {r[1] for r in self._conn.execute(
                "PRAGMA table_info(decisions)")}
            for _col, _decl in (("kind", "TEXT"), ("target", "TEXT"),
                                ("expires_at", "REAL"),
                                ("target_sha256", "TEXT"),
                                ("consumed_at", "TEXT")):
                if _col not in _cols:
                    self._conn.execute(
                        f"ALTER TABLE decisions ADD COLUMN {_col} {_decl}")
            cur = self._conn.execute("SELECT version FROM schema_version")
            row = cur.fetchone()
            if row is None:
                self._conn.execute("INSERT INTO schema_version(version) VALUES (?)", (SCHEMA_VERSION,))
            elif row["version"] < SCHEMA_VERSION:
                self._conn.execute("UPDATE schema_version SET version = ?", (SCHEMA_VERSION,))

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                yield self._conn
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def execute(self, sql: str, params: tuple = ()) -> sqlite3.Cursor:
        with self._lock:
            return self._conn.execute(sql, params)

    def query(self, sql: str, params: tuple = ()) -> list[sqlite3.Row]:
        with self._lock:
            return list(self._conn.execute(sql, params).fetchall())

    def query_one(self, sql: str, params: tuple = ()) -> sqlite3.Row | None:
        with self._lock:
            return self._conn.execute(sql, params).fetchone()

    # ---- projects ----
    def create_project(self, pid: str, title: str, intent: str) -> dict[str, Any]:
        ts = now_iso()
        with self.transaction() as c:
            c.execute(
                "INSERT INTO projects (id,title,director_intent,augmented_spec,unknowns,status,revision,created_at,updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (pid, title, intent, "{}", "[]", "draft", 0, ts, ts),
            )
        return self.get_project(pid)

    def get_project(self, pid: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
        if row is None:
            raise InvalidError(f"project not found: {pid}")
        return self._project_row(row)

    def _project_row(self, row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"], "title": row["title"], "director_intent": row["director_intent"],
            "augmented_spec": json.loads(row["augmented_spec"]),
            "unknowns": json.loads(row["unknowns"]),
            "status": row["status"], "revision": row["revision"],
            "created_at": row["created_at"], "updated_at": row["updated_at"],
        }

    def list_projects(self) -> list[dict[str, Any]]:
        return [self._project_row(r) for r in self.query("SELECT * FROM projects ORDER BY created_at DESC")]

    def update_project(self, pid: str, expected_revision: int, **fields: Any) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
        if row is None:
            raise InvalidError(f"project not found: {pid}")
        if row["revision"] != expected_revision:
            raise InvalidError(f"project {pid} revision conflict", {"expected": expected_revision, "actual": row["revision"]})
        sets, params = [], []
        for k, v in fields.items():
            if k in ("augmented_spec", "unknowns"):
                sets.append(f"{k} = ?")
                params.append(json.dumps(v))
            else:
                sets.append(f"{k} = ?")
                params.append(v)
        sets.append("revision = revision + 1")
        sets.append("updated_at = ?")
        params.append(now_iso())
        params.append(pid)
        params.append(expected_revision)
        self.execute(f"UPDATE projects SET {', '.join(sets)} WHERE id = ? AND revision = ?", tuple(params))
        return self.get_project(pid)

    # ---- tasks ----
    def create_task(self, tid: str, project_id: str, title: str, kind: str, owner: str, verifier: str) -> dict[str, Any]:
        with self.transaction() as c:
            c.execute(
                "INSERT INTO tasks (id,project_id,title,kind,owner,verifier,status,attempts,revision) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (tid, project_id, title, kind, owner, verifier, "queued", 0, 0),
            )
        return self.get_task(tid)

    def get_task(self, tid: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM tasks WHERE id = ?", (tid,))
        if row is None:
            raise InvalidError(f"task not found: {tid}")
        return self._task_row(row)

    def _task_row(self, row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"], "project_id": row["project_id"], "title": row["title"],
            "kind": row["kind"], "owner": row["owner"], "verifier": row["verifier"],
            "status": row["status"], "lease_id": row["lease_id"], "heartbeat_at": row["heartbeat_at"],
            "attempts": row["attempts"], "contract_id": row["contract_id"], "revision": row["revision"],
        }

    def list_tasks(self) -> list[dict[str, Any]]:
        return [self._task_row(r) for r in self.query("SELECT * FROM tasks ORDER BY rowid")]

    def update_task(self, tid: str, expected_revision: int | None = None, **fields: Any) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM tasks WHERE id = ?", (tid,))
        if row is None:
            raise InvalidError(f"task not found: {tid}")
        if expected_revision is not None and row["revision"] != expected_revision:
            raise InvalidError(f"task {tid} revision conflict", {"expected": expected_revision, "actual": row["revision"]})
        sets, params = [], []
        for k, v in fields.items():
            sets.append(f"{k} = ?")
            params.append(v)
        sets.append("revision = revision + 1")
        params.append(tid)
        if expected_revision is not None:
            params.append(expected_revision)
            self.execute(f"UPDATE tasks SET {', '.join(sets)} WHERE id = ? AND revision = ?", tuple(params))
        else:
            self.execute(f"UPDATE tasks SET {', '.join(sets)} WHERE id = ?", tuple(params))
        return self.get_task(tid)

    # ---- contracts ----
    def save_contract(self, c: dict[str, Any]) -> dict[str, Any]:
        with self.transaction() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO contracts (contract_id,schema_version,kind,project_id,task_id,"
                "from_seat,to_seat,owner,verifier,plain_director_view,machine_payload,inputs,outputs,"
                "acceptance,evidence_required,unknowns,revision) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (c["contract_id"], c["schema_version"], c["kind"], c["project_id"], c.get("task_id"),
                 c["from_seat"], c["to_seat"], c["owner"], c["verifier"], c["plain_director_view"],
                 json.dumps(c["machine_payload"]), json.dumps(c["inputs"]), json.dumps(c["outputs"]),
                 json.dumps(c["acceptance"]), json.dumps(c["evidence_required"]), json.dumps(c["unknowns"]),
                 c.get("revision", 0)),
            )
        return c

    def get_contract(self, contract_id: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM contracts WHERE contract_id = ?", (contract_id,))
        if row is None:
            raise InvalidError(f"contract not found: {contract_id}")
        return {
            "contract_id": row["contract_id"], "schema_version": row["schema_version"], "kind": row["kind"],
            "project_id": row["project_id"], "task_id": row["task_id"], "from_seat": row["from_seat"],
            "to_seat": row["to_seat"], "owner": row["owner"], "verifier": row["verifier"],
            "plain_director_view": row["plain_director_view"],
            "machine_payload": json.loads(row["machine_payload"]), "inputs": json.loads(row["inputs"]),
            "outputs": json.loads(row["outputs"]), "acceptance": json.loads(row["acceptance"]),
            "evidence_required": json.loads(row["evidence_required"]), "unknowns": json.loads(row["unknowns"]),
            "revision": row["revision"],
        }

    # ---- deliveries ----
    def save_delivery(self, d: dict[str, Any]) -> dict[str, Any]:
        with self.transaction() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO deliveries (id,project_id,task_id,author_seat,verifier,"
                "manifest_sha256,fingerprint,status,evidence) VALUES (?,?,?,?,?,?,?,?,?)",
                (d["id"], d["project_id"], d.get("task_id"), d["author_seat"], d["verifier"],
                 d["manifest_sha256"], d["fingerprint"], d["status"], json.dumps(d.get("evidence", []))),
            )
            conn.execute("DELETE FROM delivery_files WHERE delivery_id = ?", (d["id"],))
            for f in d["files"]:
                conn.execute(
                    "INSERT INTO delivery_files (delivery_id,path,bytes,sha256,owner,status,authorship) "
                    "VALUES (?,?,?,?,?,?,?)",
                    (d["id"], f["path"], f["bytes"], f["sha256"], f["owner"], f["status"], f["authorship"]),
                )
        return self.get_delivery(d["id"])

    def get_delivery(self, did: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM deliveries WHERE id = ?", (did,))
        if row is None:
            raise InvalidError(f"delivery not found: {did}")
        files = self.query("SELECT * FROM delivery_files WHERE delivery_id = ? ORDER BY path", (did,))
        return {
            "id": row["id"], "project_id": row["project_id"], "task_id": row["task_id"],
            "author_seat": row["author_seat"], "verifier": row["verifier"],
            "files": [{"path": f["path"], "bytes": f["bytes"], "sha256": f["sha256"],
                       "owner": f["owner"], "status": f["status"], "authorship": f["authorship"]} for f in files],
            "manifest_sha256": row["manifest_sha256"], "fingerprint": row["fingerprint"],
            "status": row["status"], "evidence": json.loads(row["evidence"]),
        }

    # ---- events ----
    def append_event(self, etype: str, actor: str, entity_type: str, entity_id: str,
                     payload: dict[str, Any] | None = None, revision: int = 0) -> dict[str, Any]:
        ts = now_iso()
        with self.transaction() as c:
            cur = c.execute(
                "INSERT INTO events (type,actor,entity_type,entity_id,payload,created_at,revision) "
                "VALUES (?,?,?,?,?,?,?)",
                (etype, actor, entity_type, entity_id, json.dumps(payload or {}), ts, revision),
            )
            eid = cur.lastrowid
        return {"id": eid, "type": etype, "actor": actor, "entity_type": entity_type,
                "entity_id": entity_id, "payload": payload or {}, "created_at": ts, "revision": revision}

    def list_events(self, limit: int = 500) -> list[dict[str, Any]]:
        rows = self.query("SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,))
        out = []
        for r in reversed(rows):
            out.append({"id": r["id"], "type": r["type"], "actor": r["actor"],
                        "entity_type": r["entity_type"], "entity_id": r["entity_id"],
                        "payload": json.loads(r["payload"]), "created_at": r["created_at"],
                        "revision": r["revision"]})
        return out

    # ---- decisions ----
    def create_decision(self, did: str, title: str, description: str,
                        project_id: str | None = None, task_id: str | None = None,
                        evidence: list[dict[str, Any]] | None = None,
                        kind: str | None = None,
                        target: dict[str, Any] | None = None,
                        expires_at: float | None = None) -> dict[str, Any]:
        ts = now_iso()
        with self.transaction() as c:
            c.execute(
                "INSERT INTO decisions (id,project_id,task_id,title,description,evidence,status,kind,target,expires_at,target_sha256,created_at,revision) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (did, project_id, task_id, title, description,
                 json.dumps(evidence or []), "pending", kind,
                 json.dumps(target, sort_keys=True) if target is not None else None,
                 expires_at, (target or {}).get("sha256"), ts, 0),
            )
        return self.get_decision(did)

    @staticmethod
    def _decision_row(row: Any) -> dict[str, Any]:
        target = None
        raw_target = row["target"] if "target" in row.keys() else None
        if raw_target:
            try:
                target = json.loads(raw_target)
            except (TypeError, ValueError):
                target = None
        return {"id": row["id"], "project_id": row["project_id"],
                "task_id": row["task_id"], "title": row["title"],
                "description": row["description"],
                "evidence": json.loads(row["evidence"]),
                "status": row["status"],
                "kind": row["kind"] if "kind" in row.keys() else None,
                "target": target,
                "expires_at": row["expires_at"] if "expires_at" in row.keys() else None,
                "target_sha256": row["target_sha256"] if "target_sha256" in row.keys() else None,
                "consumed_at": row["consumed_at"] if "consumed_at" in row.keys() else None,
                "created_at": row["created_at"],
                "decided_at": row["decided_at"],
                "decided_by": row["decided_by"],
                "revision": row["revision"]}

    def get_decision(self, did: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM decisions WHERE id = ?", (did,))
        if row is None:
            raise InvalidError(f"decision not found: {did}")
        return self._decision_row(row)

    def list_decisions(self, status: str | None = None) -> list[dict[str, Any]]:
        if status:
            rows = self.query("SELECT * FROM decisions WHERE status = ? ORDER BY created_at DESC", (status,))
        else:
            rows = self.query("SELECT * FROM decisions ORDER BY created_at DESC")
        return [self._decision_row(r) for r in rows]

    def decide(self, did: str, actor: str, decision: str) -> dict[str, Any]:
        if decision not in ("approved", "denied"):
            raise InvalidError("decision must be approved or denied")
        row = self.query_one("SELECT * FROM decisions WHERE id = ?", (did,))
        if row is None:
            raise InvalidError(f"decision not found: {did}")
        if row["status"] != "pending":
            raise InvalidError(f"decision {did} is not pending (status={row['status']})")
        self.execute(
            "UPDATE decisions SET status = ?, decided_at = ?, decided_by = ?, revision = revision + 1 WHERE id = ?",
            (decision, now_iso(), actor, did),
        )
        return self.get_decision(did)

    def consume_decision(self, did: str, kind: str,
                         target_sha256: str | None, now: float) -> bool:
        """Atomic single-use consumption: exactly one caller wins,
        across connector instances and restarts. Legacy/unbound,
        expired, kind/target mismatch, and replay all match 0 rows."""
        if not target_sha256:
            return False
        with self.transaction() as c:
            cur = c.execute(
                "UPDATE decisions SET consumed_at = ?, revision = revision + 1 "
                "WHERE id = ? AND status = 'approved' AND kind = ? "
                "AND target_sha256 = ? AND expires_at IS NOT NULL "
                "AND expires_at > ? AND consumed_at IS NULL",
                (now_iso(), did, kind, target_sha256, now))
            return cur.rowcount == 1

    # ---- reviews ----
    def create_review(self, rid: str, verifier: str, verdict: str, score: float,
                      passed: int, total: int, task_id: str | None = None,
                      delivery_id: str | None = None,
                      evidence: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        if total < 0 or passed < 0 or passed > total:
            raise InvalidError("review counts invalid")
        ts = now_iso()
        with self.transaction() as c:
            c.execute(
                "INSERT INTO reviews (id,task_id,delivery_id,verifier,verdict,score,passed,total,evidence,created_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (rid, task_id, delivery_id, verifier, verdict, float(score), passed, total,
                 json.dumps(evidence or []), ts),
            )
        return {"id": rid, "task_id": task_id, "delivery_id": delivery_id, "verifier": verifier,
                "verdict": verdict, "score": float(score), "passed": passed, "total": total,
                "evidence": evidence or [], "created_at": ts}

    def list_reviews(self) -> list[dict[str, Any]]:
        rows = self.query("SELECT * FROM reviews ORDER BY created_at DESC")
        return [{"id": r["id"], "task_id": r["task_id"], "delivery_id": r["delivery_id"],
                 "verifier": r["verifier"], "verdict": r["verdict"], "score": r["score"],
                 "passed": r["passed"], "total": r["total"], "evidence": json.loads(r["evidence"]),
                 "created_at": r["created_at"]} for r in rows]

    # ---- memory ----
    def save_memory_document(self, doc_id: str, title: str, content: str,
                             provenance: dict[str, Any] | None = None) -> dict[str, Any]:
        ts = now_iso()
        with self.transaction() as c:
            c.execute(
                "INSERT OR REPLACE INTO memory_documents (id,title,content,provenance,created_at,revision) "
                "VALUES (?,?,?,?,?,COALESCE((SELECT revision+1 FROM memory_documents WHERE id=?),0))",
                (doc_id, title, content, json.dumps(provenance or {}), ts, doc_id),
            )
        return self.get_memory_document(doc_id)

    def get_memory_document(self, doc_id: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM memory_documents WHERE id = ?", (doc_id,))
        if row is None:
            raise InvalidError(f"memory document not found: {doc_id}")
        return {"id": row["id"], "title": row["title"], "content": row["content"],
                "provenance": json.loads(row["provenance"]), "created_at": row["created_at"],
                "revision": row["revision"]}

    def list_memory_documents(self) -> list[dict[str, Any]]:
        rows = self.query("SELECT * FROM memory_documents ORDER BY created_at DESC")
        return [{"id": r["id"], "title": r["title"], "content": r["content"],
                 "provenance": json.loads(r["provenance"]), "created_at": r["created_at"],
                 "revision": r["revision"]} for r in rows]

    def delete_memory_document(self, doc_id: str) -> None:
        with self.transaction() as c:
            c.execute("DELETE FROM memory_documents WHERE id = ?", (doc_id,))

    # ---- agentfs ----
    def list_agent_files(self, seat: str) -> list[dict[str, Any]]:
        rows = self.query("SELECT * FROM agent_files WHERE seat = ? ORDER BY path", (seat,))
        return [{"seat": r["seat"], "path": r["path"], "content": r["content"],
                 "content_sha256": r["content_sha256"], "revision": r["revision"],
                 "owner": r["owner"], "visibility": r["visibility"], "updated_at": r["updated_at"]}
                for r in rows]

    def get_agent_file(self, seat: str, path: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM agent_files WHERE seat = ? AND path = ?", (seat, path))
        if row is None:
            raise InvalidError(f"agent file not found: {seat}/{path}")
        return {"seat": row["seat"], "path": row["path"], "content": row["content"],
                "content_sha256": row["content_sha256"], "revision": row["revision"],
                "owner": row["owner"], "visibility": row["visibility"], "updated_at": row["updated_at"]}

    def put_agent_file(self, seat: str, path: str, content: str, content_sha256: str,
                       owner: str, visibility: str = "seat") -> dict[str, Any]:
        ts = now_iso()
        with self.transaction() as c:
            existing = c.execute("SELECT revision FROM agent_files WHERE seat=? AND path=?", (seat, path)).fetchone()
            rev = (existing["revision"] + 1) if existing else 0
            c.execute(
                "INSERT OR REPLACE INTO agent_files (seat,path,content,content_sha256,revision,owner,visibility,updated_at) "
                "VALUES (?,?,?,?,?,?,?,?)",
                (seat, path, content, content_sha256, rev, owner, visibility, ts),
            )
        return self.get_agent_file(seat, path)

    # ---- secret references ----
    def put_secret_reference(self, ref_id: str, name: str, provider: str, env_var_name: str) -> dict[str, Any]:
        ts = now_iso()
        status = "configured" if env_var_name else "unconfigured"
        with self.transaction() as c:
            c.execute(
                "INSERT OR REPLACE INTO secret_references (id,name,provider,env_var_name,status,created_at) "
                "VALUES (?,?,?,?,?,?)",
                (ref_id, name, provider, env_var_name, status, ts),
            )
        return {"id": ref_id, "name": name, "provider": provider, "env_var_name": env_var_name,
                "status": status, "created_at": ts}

    def list_secret_references(self) -> list[dict[str, Any]]:
        rows = self.query("SELECT * FROM secret_references ORDER BY name")
        return [{"id": r["id"], "name": r["name"], "provider": r["provider"],
                 "env_var_name": r["env_var_name"], "status": r["status"],
                 "created_at": r["created_at"]} for r in rows]

    # ---- provider ledger ----
    def append_provider_ledger(self, seat: str, primary_model: str, secondary_model: str | None,
                               fallback_reason: str | None, latency_ms: int | None,
                               result: str, evidence_label: str) -> None:
        with self.transaction() as c:
            c.execute(
                "INSERT INTO provider_ledger (seat,primary_model,secondary_model,fallback_reason,"
                "latency_ms,result,evidence_label,created_at) VALUES (?,?,?,?,?,?,?,?)",
                (seat, primary_model, secondary_model, fallback_reason, latency_ms,
                 result, evidence_label, now_iso()),
            )

    def list_provider_ledger(self, limit: int = 500) -> list[dict[str, Any]]:
        rows = self.query("SELECT * FROM provider_ledger ORDER BY id DESC LIMIT ?", (limit,))
        return [{"seat": r["seat"], "primary_model": r["primary_model"],
                 "secondary_model": r["secondary_model"], "fallback_reason": r["fallback_reason"],
                 "latency_ms": r["latency_ms"], "result": r["result"],
                 "evidence_label": r["evidence_label"], "created_at": r["created_at"]}
                for r in reversed(rows)]

    # ---- check results / gate reports ----
    def save_check_result(self, gate: str | None, r: dict[str, Any]) -> None:
        with self.transaction() as c:
            c.execute(
                "INSERT OR REPLACE INTO check_results (id,gate,status,evidence_label,started_at,"
                "finished_at,duration_ms,details,stdout_tail,stderr_tail,exit_code) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (r["id"], gate, r["status"], r["evidence_label"], r["started_at"], r["finished_at"],
                 r["duration_ms"], json.dumps(r.get("details", {})), r.get("stdout_tail", ""),
                 r.get("stderr_tail", ""), r.get("exit_code")),
            )

    def save_gate_report(self, run_id: str, r: dict[str, Any]) -> None:
        with self.transaction() as c:
            c.execute(
                "INSERT OR REPLACE INTO gate_reports (gate,run_id,status,checks,blockers,fingerprint,"
                "evidence_label,created_at) VALUES (?,?,?,?,?,?,?,?)",
                (r["gate"], run_id, r["status"], json.dumps(r["checks"]),
                 json.dumps(r["blockers"]), r["fingerprint"], r["evidence_label"], now_iso()),
            )

    def get_gate_report(self, gate: str) -> dict[str, Any] | None:
        row = self.query_one(
            "SELECT * FROM gate_reports WHERE gate = ? ORDER BY created_at DESC LIMIT 1", (gate,))
        if row is None:
            return None
        return {"gate": row["gate"], "run_id": row["run_id"], "status": row["status"],
                "checks": json.loads(row["checks"]), "blockers": json.loads(row["blockers"]),
                "fingerprint": row["fingerprint"], "evidence_label": row["evidence_label"],
                "created_at": row["created_at"]}

    # ---- rollback ----
    def save_rollback_record(self, rid: str, staging_path: str, reason: str,
                             changed_files: list[dict[str, Any]]) -> dict[str, Any]:
        ts = now_iso()
        with self.transaction() as c:
            c.execute(
                "INSERT INTO rollback_records (id,staging_path,reason,changed_files,created_at) "
                "VALUES (?,?,?,?,?)",
                (rid, staging_path, reason, json.dumps(changed_files), ts),
            )
        return self.get_rollback_record(rid)

    def get_rollback_record(self, rid: str) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM rollback_records WHERE id = ?", (rid,))
        if row is None:
            raise InvalidError(f"rollback record not found: {rid}")
        return {"id": row["id"], "staging_path": row["staging_path"], "reason": row["reason"],
                "changed_files": json.loads(row["changed_files"]), "created_at": row["created_at"],
                "restored_at": row["restored_at"]}

    def mark_rollback_restored(self, rid: str) -> None:
        self.execute("UPDATE rollback_records SET restored_at = ? WHERE id = ?", (now_iso(), rid))

    # ---- license ----
    # ---- pipeline organs: blob CAS registry + text parts ----
    def put_blob_ref(self, sha256: str, size: int,
                     media_type: str | None = None,
                     source: str | None = None) -> dict[str, Any]:
        errors = validate_registry_entry(
            "cas:blob", "blob.png" if media_type in (None, "image/png")
            else "blob.bin", sha256, size,
            media_type if media_type in (None, "image/png") else None,
            source or "pinned",
            "provenance" if source in ("vendored", "generated") else None)
        # CAS rows carry no path/ref; only sha/size/source/media law applies.
        if media_type is not None and media_type not in (
                "image/png", "image/jpeg", "image/x-icon",
                "image/vnd.microsoft.icon", "image/svg+xml",
                "application/wasm", "text/javascript",
                "application/javascript"):
            errors.append("blob_registry_media_invalid:cas:blob")
        errors = [e for e in errors if "path" not in e]
        if errors:
            raise InvalidError("blob refused: " + "; ".join(errors),
                               {"errors": errors})
        with self._lock:
            self._conn.execute(
                "INSERT OR IGNORE INTO blobs(sha256, bytes, media_type,"
                " source, created_at) VALUES (?,?,?,?,?)",
                (sha256, size, media_type, source, now_iso()))
        return self.get_blob_ref(sha256)

    def get_blob_ref(self, sha256: str) -> dict[str, Any] | None:
        row = self.query_one("SELECT * FROM blobs WHERE sha256 = ?", (sha256,))
        return dict(row) if row else None

    def register_blob(self, ref: str, path: str, sha256: str, size: int,
                      media_type: str | None = None, source: str = "pinned",
                      license: str | None = None,
                      url: str | None = None) -> dict[str, Any]:
        errors = validate_registry_entry(ref, path, sha256, size,
                                         media_type, source, license, url)
        if errors:
            raise InvalidError("blob registry refused: " + "; ".join(errors),
                               {"errors": errors})
        with self._lock:
            prior = self.query_one(
                "SELECT * FROM blob_registry WHERE ref = ?", (ref,))
            if prior and (prior["sha256"] != sha256 or prior["bytes"] != size
                          or prior["path"] != path
                          or prior["media_type"] != media_type
                          or prior["source"] != source
                          or prior["license"] != license
                          or prior["url"] != url):
                raise InvalidError(f"blob_registry_ref_conflict:{ref}")
            self._conn.execute(
                "INSERT OR IGNORE INTO blob_registry(ref, path, sha256,"
                " bytes, media_type, source, license, url, created_at)"
                " VALUES (?,?,?,?,?,?,?,?,?)",
                (ref, path, sha256, size, media_type, source, license, url,
                 now_iso()))
        return self.get_blob_registry(ref)

    def get_blob_registry(self, ref: str) -> dict[str, Any] | None:
        row = self.query_one(
            "SELECT * FROM blob_registry WHERE ref = ?", (ref,))
        return dict(row) if row else None

    def list_blob_registry(self) -> list[dict[str, Any]]:
        return [dict(r) for r in self.query(
            "SELECT * FROM blob_registry ORDER BY ref")]

    def record_part(self, project_id: str, record: dict[str, Any],
                    seat: str | None = None) -> dict[str, Any]:
        part = record["part"]
        with self._lock:
            prior = self.query_one(
                "SELECT * FROM artifact_parts WHERE project_id = ?"
                " AND path = ? AND part_index = ?",
                (project_id, record["path"], part["index"]))
            if prior and prior["content"] != record["content"]:
                raise InvalidError(
                    f"text_part_duplicate_conflict:{record['path']}:"
                    f"{part['index']}")
            self._conn.execute(
                "INSERT OR IGNORE INTO artifact_parts(project_id, path,"
                " part_index, part_count, final, content, sha256, seat,"
                " created_at) VALUES (?,?,?,?,?,?,?,?,?)",
                (project_id, record["path"], part["index"], part["count"],
                 1 if part["final"] else 0, record["content"],
                 record.get("sha256") or "", seat, now_iso()))
        return {"project_id": project_id, "path": record["path"],
                "part": part, "recorded": True}

    def list_parts(self, project_id: str,
                   path: str) -> list[dict[str, Any]]:
        rows = self.query(
            "SELECT * FROM artifact_parts WHERE project_id = ? AND path = ?"
            " ORDER BY part_index", (project_id, path))
        return [{"path": r["path"], "kind": "text_part",
                 "part": {"index": r["part_index"], "count": r["part_count"],
                          "final": bool(r["final"])},
                 "content": r["content"], "sha256": r["sha256"]}
                for r in rows]

    # ---- build plans: Wave-0 plan ledger (schema v3) ----
    def save_plan(self, validated_plan: dict[str, Any]) -> dict[str, Any]:
        """Persist a validated plan + one ledger row per planned
        file/asset. Idempotent for the same plan_id + plan_sha256
        (resume); a different sha under the same plan_id is a new
        revision and is refused named, never silently swapped."""
        plan_id = validated_plan["plan_id"]
        sha = validated_plan["plan_sha256"]
        ts = now_iso()
        with self.transaction() as c:
            prior = c.execute(
                "SELECT * FROM build_plans WHERE plan_id = ?",
                (plan_id,)).fetchone()
            if prior is not None:
                if prior["plan_sha256"] != sha:
                    raise InvalidError(
                        f"plan_revision_conflict:{plan_id} stored "
                        f"{prior['plan_sha256'][:12]} != {sha[:12]}; "
                        "a changed plan needs a new plan_id",
                        {"field": "plan.plan_id", "plan_id": plan_id})
                if prior["project_id"] != validated_plan["project_id"]:
                    raise InvalidError(
                        f"plan_project_conflict:{plan_id}",
                        {"field": "plan.project_id", "plan_id": plan_id})
            else:
                c.execute(
                    "INSERT INTO build_plans(plan_id, project_id,"
                    " plan_sha256, plan_json, status, waves_used,"
                    " calls_used, revision, created_at, updated_at)"
                    " VALUES (?,?,?,?, 'validated', 0, 0, 0, ?, ?)",
                    (plan_id, validated_plan["project_id"], sha,
                     json.dumps(validated_plan, sort_keys=True), ts, ts))
            for planned in list(validated_plan.get("files") or []) + \
                    list(validated_plan.get("assets") or []):
                kind = planned.get("kind") or planned.get("source") \
                    or "text"
                c.execute(
                    "INSERT OR IGNORE INTO plan_files(plan_id, path,"
                    " owner, verifier, kind, organ, depends_on_json,"
                    " status, attempts, updated_at)"
                    " VALUES (?,?,?,?,?,?,?, 'planned', 0, ?)",
                    (plan_id, planned["path"], planned["owner"],
                     planned["verifier"], kind, planned.get("organ"),
                     json.dumps(planned.get("depends_on") or []), ts))
        return self.get_plan(plan_id)

    def get_plan(self, plan_id: str) -> dict[str, Any] | None:
        row = self.query_one(
            "SELECT * FROM build_plans WHERE plan_id = ?", (plan_id,))
        if row is None:
            return None
        out = dict(row)
        out["plan"] = json.loads(out.pop("plan_json"))
        return out

    def update_plan_progress(self, plan_id: str, *, waves_used: int,
                             calls_used: int,
                             status: str) -> dict[str, Any]:
        with self.transaction() as c:
            cur = c.execute(
                "UPDATE build_plans SET waves_used = ?, calls_used = ?,"
                " status = ?, revision = revision + 1, updated_at = ?"
                " WHERE plan_id = ?",
                (waves_used, calls_used, status, now_iso(), plan_id))
            if cur.rowcount != 1:
                raise InvalidError(f"plan not found: {plan_id}")
        return self.get_plan(plan_id)

    def record_plan_file_result(self, plan_id: str, path: str, *,
                                status: str, wave: int | None = None,
                                attempts_delta: int = 0,
                                sha256: str | None = None,
                                size: int | None = None,
                                task_id: str | None = None,
                                state_key: str | None = None,
                                reasons: list[Any] | None = None,
                                artifact: dict[str, Any] | None = None
                                ) -> dict[str, Any]:
        """Ledger one planned path's outcome. An accepted path is
        never downgraded by a later record (resume idempotency: the
        accepted artifact of record stands)."""
        with self.transaction() as c:
            prior = c.execute(
                "SELECT * FROM plan_files WHERE plan_id = ? AND path = ?",
                (plan_id, path)).fetchone()
            if prior is None:
                raise InvalidError(
                    f"plan_file_not_planned:{plan_id}:{path}")
            if prior["status"] == "accepted" and status != "accepted":
                return self._plan_file_row(prior)
            c.execute(
                "UPDATE plan_files SET status = ?,"
                " attempts = attempts + ?, wave_last = ?,"
                " artifact_sha256 = COALESCE(?, artifact_sha256),"
                " bytes = COALESCE(?, bytes),"
                " task_id = COALESCE(?, task_id),"
                " state_key = COALESCE(?, state_key),"
                " last_reasons_json = ?,"
                " artifact_json = COALESCE(?, artifact_json),"
                " updated_at = ? WHERE plan_id = ? AND path = ?",
                (status, attempts_delta, wave, sha256, size, task_id,
                 state_key, json.dumps(reasons or []),
                 json.dumps(artifact, sort_keys=True)
                 if artifact is not None else None,
                 now_iso(), plan_id, path))
        row = self.query_one(
            "SELECT * FROM plan_files WHERE plan_id = ? AND path = ?",
            (plan_id, path))
        return self._plan_file_row(row)

    @staticmethod
    def _plan_file_row(row: Any) -> dict[str, Any]:
        out = dict(row)
        out["depends_on"] = json.loads(out.pop("depends_on_json") or "[]")
        out["last_reasons"] = json.loads(
            out.pop("last_reasons_json") or "[]")
        artifact_json = out.pop("artifact_json")
        out["artifact"] = json.loads(artifact_json) \
            if artifact_json else None
        return out

    def list_plan_files(self, plan_id: str) -> list[dict[str, Any]]:
        return [self._plan_file_row(r) for r in self.query(
            "SELECT * FROM plan_files WHERE plan_id = ? ORDER BY path",
            (plan_id,))]

    def accepted_plan_paths(self, plan_id: str) -> list[str]:
        return [r["path"] for r in self.query(
            "SELECT path FROM plan_files WHERE plan_id = ?"
            " AND status = 'accepted' ORDER BY path", (plan_id,))]

    def record_plan_wave(self, plan_id: str, wave: int, *,
                         status: str,
                         shared_state_path: str | None = None,
                         selected: list[str] | None = None,
                         accepted: list[str] | None = None,
                         failed: list[str] | None = None,
                         calls_reserved: int = 0) -> dict[str, Any]:
        ts = now_iso()
        finished = ts if status in ("finished", "blocked") else None
        with self.transaction() as c:
            c.execute(
                "INSERT INTO plan_waves(plan_id, wave, status,"
                " shared_state_path, selected_json, accepted_json,"
                " failed_json, calls_reserved, started_at, finished_at)"
                " VALUES (?,?,?,?,?,?,?,?,?,?)"
                " ON CONFLICT(plan_id, wave) DO UPDATE SET"
                " status = excluded.status,"
                " shared_state_path = COALESCE(excluded.shared_state_path,"
                " plan_waves.shared_state_path),"
                " selected_json = excluded.selected_json,"
                " accepted_json = excluded.accepted_json,"
                " failed_json = excluded.failed_json,"
                " calls_reserved = excluded.calls_reserved,"
                " finished_at = excluded.finished_at",
                (plan_id, wave, status, shared_state_path,
                 json.dumps(selected or []), json.dumps(accepted or []),
                 json.dumps(failed or []), calls_reserved, ts, finished))
        return self.get_plan_wave(plan_id, wave)

    def get_plan_wave(self, plan_id: str,
                      wave: int) -> dict[str, Any] | None:
        row = self.query_one(
            "SELECT * FROM plan_waves WHERE plan_id = ? AND wave = ?",
            (plan_id, wave))
        if row is None:
            return None
        out = dict(row)
        for key in ("selected", "accepted", "failed"):
            out[key] = json.loads(out.pop(f"{key}_json") or "[]")
        return out

    def list_plan_waves(self, plan_id: str) -> list[dict[str, Any]]:
        rows = self.query(
            "SELECT wave FROM plan_waves WHERE plan_id = ? ORDER BY wave",
            (plan_id,))
        return [self.get_plan_wave(plan_id, r["wave"]) for r in rows]

    def get_license_state(self) -> dict[str, Any]:
        row = self.query_one("SELECT * FROM license_state WHERE id = 1")
        return {"demo": bool(row["demo"]), "license_key": row["license_key"],
                "activated_at": row["activated_at"], "director_label": row["director_label"]}

    def set_license_state(self, demo: bool, license_key: str | None = None,
                          activated_at: str | None = None, director_label: str | None = None) -> dict[str, Any]:
        self.execute(
            "UPDATE license_state SET demo = ?, license_key = ?, activated_at = ?, "
            "director_label = COALESCE(?, director_label) WHERE id = 1",
            (1 if demo else 0, license_key, activated_at, director_label),
        )
        return self.get_license_state()
