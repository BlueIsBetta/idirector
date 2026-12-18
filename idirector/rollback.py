"""Staging-copy rollback records/restore/hash verify per packet 07."""
from __future__ import annotations
import hashlib
import json
import os
import shutil
import uuid
from typing import Any

from .db import Database, now_iso
from .events import EventLog
from .errors import InvalidError, UnsafeError, BlockedError


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


class RollbackService:
    def __init__(self, db: Database, events: EventLog) -> None:
        self.db = db
        self.events = events

    def snapshot(self, staging_path: str, reason: str,
                 backup_root: str) -> dict[str, Any]:
        if not os.path.isdir(staging_path):
            raise InvalidError(f"staging path not a directory: {staging_path}")
        rid = f"rb-{uuid.uuid4().hex[:12]}"
        backup_dir = os.path.join(backup_root, rid)
        os.makedirs(backup_dir, exist_ok=False)
        changed: list[dict[str, Any]] = []
        for dirpath, _dirs, files in os.walk(staging_path):
            for fn in files:
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, staging_path)
                dst = os.path.join(backup_dir, rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(full, dst)
                changed.append({"path": rel.replace(os.sep, "/"),
                                "bytes": os.path.getsize(full),
                                "sha256": _sha256(full)})
        dirs = sorted({os.path.relpath(dp, staging_path).replace(os.sep, "/")
                       for dp, _d, _f in os.walk(staging_path)} - {"."})
        with open(os.path.join(backup_dir, ".rollback-manifest.json"), "w", encoding="utf-8") as f:
            json.dump({"files": changed, "dirs": dirs}, f, indent=2, sort_keys=True)
        rec = self.db.save_rollback_record(rid, staging_path, reason, changed)
        self.events.record("rollback.snapshot", "Rollback", "rollback", rid,
                           {"staging_path": staging_path, "file_count": len(changed)})
        return rec

    def restore(self, rid: str, backup_root: str) -> dict[str, Any]:
        rec = self.db.get_rollback_record(rid)
        backup_dir = os.path.join(backup_root, rid)
        if not os.path.isdir(backup_dir):
            raise BlockedError(f"backup dir missing: {backup_dir}", field="backup_root")
        staging_path = rec["staging_path"]
        if not os.path.isdir(staging_path):
            raise InvalidError(f"staging path missing: {staging_path}")
        if os.path.abspath(staging_path) in ("/", os.path.expanduser("~")):
            raise UnsafeError("refusing rollback into unsafe staging path")
        if os.path.commonpath([os.path.abspath(staging_path), os.path.abspath(backup_dir)]) == os.path.abspath(staging_path):
            raise UnsafeError("backup dir inside staging path; refusing exact-tree restore")
        manifest_path = os.path.join(backup_dir, ".rollback-manifest.json")
        dirs: list[str] = []
        if os.path.exists(manifest_path):
            with open(manifest_path, encoding="utf-8") as f:
                dirs = json.load(f).get("dirs", [])
        # Verify backup integrity BEFORE touching staging (fail closed).
        for f in rec["changed_files"]:
            src = os.path.join(backup_dir, f["path"])
            if not os.path.exists(src) or _sha256(src) != f["sha256"]:
                raise BlockedError(f"backup file missing/corrupt: {f['path']}", field="backup")
        # Exact tree: remove everything currently in staging (added files/dirs too).
        for entry in os.listdir(staging_path):
            full = os.path.join(staging_path, entry)
            if os.path.isdir(full) and not os.path.islink(full):
                shutil.rmtree(full)
            else:
                os.remove(full)
        for d in dirs:
            os.makedirs(os.path.join(staging_path, d), exist_ok=True)
        for f in rec["changed_files"]:
            dst = os.path.join(staging_path, f["path"])
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(os.path.join(backup_dir, f["path"]), dst)
        # Verify exact tree: same path set, bytes, SHA; nothing extra.
        actual = []
        for dirpath, _dirs, files in os.walk(staging_path):
            for fn in files:
                full = os.path.join(dirpath, fn)
                actual.append({"path": os.path.relpath(full, staging_path).replace(os.sep, "/"),
                               "bytes": os.path.getsize(full), "sha256": _sha256(full)})
        actual.sort(key=lambda x: x["path"])
        expected = sorted(rec["changed_files"], key=lambda x: x["path"])
        if actual != expected:
            raise InvalidError("rollback exact-tree verification failed",
                               {"expected": expected, "actual": actual})
        mismatches: list[dict[str, Any]] = []
        self.db.mark_rollback_restored(rid)
        self.events.record("rollback.restored", "Rollback", "rollback", rid,
                           {"file_count": len(rec["changed_files"])})
        return {"id": rid, "restored": True, "files": len(rec["changed_files"])}
