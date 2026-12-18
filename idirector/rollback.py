"""Staging-copy rollback records/restore/hash verify per packet 07.

Restore safety contract:
- Every path taken from a record or manifest (``rid``, ``changed_files``
  paths, manifest ``dirs``) is validated as a plain relative path before
  anything is read or written; traversal, absolute, drive, and backslash
  paths are refused and staging is untouched.
- The restored tree is built and exact-tree-verified in a sibling temp
  directory FIRST. Only a verified tree is swapped into place (rename
  staging aside, rename verified tree in, delete the old tree; a failed
  swap renames the old tree back). A build/verify failure therefore
  leaves the current staging tree exactly as it was -- restore never
  destroys staging before proving the replacement.
- The snapshot manifest lives beside the backup dir
  (``<backup_root>/<rid>.manifest.json``), never inside the backed-up
  tree, so a staging-root ``.rollback-manifest.json`` is preserved like
  any other file. Restore still reads the legacy in-tree manifest
  location for backups taken before this change.
- Snapshot refuses a backup root inside staging (or staging inside the
  backup root) and refuses symlinks instead of following them out of
  the tree.
"""
from __future__ import annotations
import hashlib
import json
import os
import re
import shutil
import stat
import tempfile
import uuid
from typing import Any

from .db import Database, now_iso
from .events import EventLog
from .errors import InvalidError, UnsafeError, BlockedError

_RID_RE = re.compile(r"^rb-[A-Za-z0-9][A-Za-z0-9_-]*$")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _safe_rel(path: Any, field: str) -> str:
    """Plain relative posix path or Unsafe. No absolute/drive/backslash/
    ``..``/``.``/empty segments, no control characters."""
    if not isinstance(path, str) or not path.strip():
        raise UnsafeError(f"rollback {field} path is not a plain relative path",
                          {"field": field})
    if (path.startswith(("/", "\\", "~")) or "\\" in path
            or re.match(r"^[A-Za-z]:", path)
            or any(ord(c) < 32 for c in path)):
        raise UnsafeError(f"rollback {field} path is not a plain relative path: {path}",
                          {"field": field, "path": path})
    parts = path.split("/")
    if any(p in ("", "..", ".") or p != p.strip() or p.endswith(".")
           or p.split(".")[0].upper() in ("CON", "PRN", "AUX", "NUL")
           or re.match(r"^(COM|LPT)[1-9]$", p.split(".")[0].upper())
           for p in parts):
        raise UnsafeError(f"rollback {field} path is not a plain relative path: {path}",
                          {"field": field, "path": path})
    return "/".join(parts)


def _inside(child: str, parent: str) -> bool:
    child_abs = os.path.realpath(child)
    parent_abs = os.path.realpath(parent)
    return os.path.commonpath([child_abs, parent_abs]) == parent_abs


def _exact_tree(root: str) -> list[dict[str, Any]]:
    actual = []
    for dirpath, _dirs, files in os.walk(root):
        for fn in files:
            full = os.path.join(dirpath, fn)
            actual.append({"path": os.path.relpath(full, root).replace(os.sep, "/"),
                           "bytes": os.path.getsize(full), "sha256": _sha256(full)})
    actual.sort(key=lambda x: x["path"])
    return actual


class RollbackService:
    def __init__(self, db: Database, events: EventLog) -> None:
        self.db = db
        self.events = events

    def snapshot(self, staging_path: str, reason: str,
                 backup_root: str) -> dict[str, Any]:
        if not os.path.isdir(staging_path) or os.path.islink(staging_path):
            raise InvalidError(f"staging path not a directory: {staging_path}")
        if _inside(backup_root, staging_path) or _inside(staging_path, backup_root):
            raise UnsafeError(
                "backup root and staging path overlap; refusing snapshot that "
                "would copy itself or be copied")
        rid = f"rb-{uuid.uuid4().hex[:12]}"
        backup_dir = os.path.join(backup_root, rid)
        os.makedirs(backup_dir, exist_ok=False)
        changed: list[dict[str, Any]] = []
        try:
            for dirpath, dirs, files in os.walk(staging_path):
                for d in dirs:
                    if os.path.islink(os.path.join(dirpath, d)):
                        raise UnsafeError(
                            "staging contains a symlinked directory; refusing "
                            f"to follow it out of the tree: "
                            f"{os.path.relpath(os.path.join(dirpath, d), staging_path)}")
                for fn in files:
                    full = os.path.join(dirpath, fn)
                    if os.path.islink(full):
                        raise UnsafeError(
                            "staging contains a symlinked file; refusing to "
                            f"follow it out of the tree: "
                            f"{os.path.relpath(full, staging_path)}")
                    rel = os.path.relpath(full, staging_path)
                    dst = os.path.join(backup_dir, rel)
                    os.makedirs(os.path.dirname(dst), exist_ok=True)
                    shutil.copy2(full, dst)
                    changed.append({"path": rel.replace(os.sep, "/"),
                                    "bytes": os.path.getsize(full),
                                    "sha256": _sha256(full)})
            dirs = sorted({os.path.relpath(dp, staging_path).replace(os.sep, "/")
                           for dp, _d, _f in os.walk(staging_path)} - {"."})
            manifest_path = os.path.join(backup_root, f"{rid}.manifest.json")
            with open(manifest_path, "w", encoding="utf-8") as f:
                json.dump({"files": changed, "dirs": dirs}, f, indent=2, sort_keys=True)
        except Exception:
            shutil.rmtree(backup_dir, ignore_errors=True)
            try:
                os.remove(os.path.join(backup_root, f"{rid}.manifest.json"))
            except OSError:
                pass
            raise
        rec = self.db.save_rollback_record(rid, staging_path, reason, changed)
        self.events.record("rollback.snapshot", "Rollback", "rollback", rid,
                           {"staging_path": staging_path, "file_count": len(changed)})
        return rec

    def restore(self, rid: str, backup_root: str, allow_empty_wipe: bool = False) -> dict[str, Any]:
        if not isinstance(rid, str) or not _RID_RE.match(rid):
            raise UnsafeError(f"rollback id is not a plain record id: {rid!r}",
                              {"field": "rid"})
        rec = self.db.get_rollback_record(rid)
        backup_dir = os.path.join(backup_root, rid)
        if not os.path.isdir(backup_dir) or os.path.islink(backup_dir):
            raise BlockedError(f"backup dir missing: {backup_dir}", field="backup_root")
        staging_path = rec["staging_path"]
        if not os.path.isdir(staging_path) or os.path.islink(staging_path):
            raise InvalidError(f"staging path missing: {staging_path}")
        if os.path.abspath(staging_path) in ("/", os.path.expanduser("~")):
            raise UnsafeError("refusing rollback into unsafe staging path")
        if _inside(backup_dir, staging_path) or _inside(staging_path, backup_dir):
            raise UnsafeError("backup dir and staging path overlap; refusing exact-tree restore")

        # Validate every record/manifest path BEFORE touching anything.
        changed = rec["changed_files"]
        if not isinstance(changed, list):
            raise InvalidError("rollback record changed_files is not a list")
        expected: list[dict[str, Any]] = []
        seen: set[str] = set()
        for f in changed:
            if not isinstance(f, dict):
                raise InvalidError("rollback record changed_files entry is not an object")
            rel = _safe_rel(f.get("path"), "changed_files")
            if rel in seen:
                raise InvalidError(f"rollback record lists {rel} twice; refusing restore")
            seen.add(rel)
            if not isinstance(f.get("sha256"), str) or not _SHA256_RE.match(f["sha256"]):
                raise InvalidError(f"rollback record sha256 for {rel} is not a SHA-256 hex digest")
            if not isinstance(f.get("bytes"), int) or isinstance(f.get("bytes"), bool) \
                    or f["bytes"] < 0:
                raise InvalidError(f"rollback record bytes for {rel} is not a byte count")
            expected.append({"path": rel, "bytes": f["bytes"], "sha256": f["sha256"]})
        expected.sort(key=lambda x: x["path"])

        dirs: list[str] = []
        manifest_path = os.path.join(backup_root, f"{rid}.manifest.json")
        if not os.path.exists(manifest_path):
            legacy = os.path.join(backup_dir, ".rollback-manifest.json")
            # Legacy manifest sits inside the backup tree; it is metadata,
            # not a backed-up file, only when the record does not list it.
            if os.path.exists(legacy) and ".rollback-manifest.json" not in seen:
                manifest_path = legacy
        if os.path.exists(manifest_path):
            with open(manifest_path, encoding="utf-8") as fh:
                raw_dirs = json.load(fh).get("dirs", [])
            if not isinstance(raw_dirs, list):
                raise InvalidError("rollback manifest dirs is not a list")
            dirs = [_safe_rel(d, "manifest dirs") for d in raw_dirs]
            if len(set(dirs)) != len(dirs) or set(dirs) & seen:
                raise InvalidError("rollback manifest dirs duplicate or collide with files")
            raw_files = json.load(open(manifest_path, encoding="utf-8")).get("files")
            if raw_files is not None:
                mf = sorted(({"path": _safe_rel(f.get("path"), "manifest files"),
                              "bytes": f.get("bytes"), "sha256": f.get("sha256")}
                             for f in raw_files if isinstance(f, dict)),
                            key=lambda x: x["path"])
                if mf != expected:
                    raise InvalidError("rollback manifest files do not match record; refusing restore")

        # Verify backup integrity BEFORE touching staging (fail closed).
        backup_real = os.path.realpath(backup_dir)
        for f in expected:
            src = os.path.join(backup_dir, *f["path"].split("/"))
            if os.path.islink(src) or not os.path.isfile(src) \
                    or not _inside(os.path.realpath(src), backup_real) \
                    or os.path.getsize(src) != f["bytes"] \
                    or _sha256(src) != f["sha256"]:
                raise BlockedError(f"backup file missing/corrupt: {f['path']}", field="backup")

        if not expected and not allow_empty_wipe and _exact_tree(staging_path):
            raise UnsafeError("rollback record is empty but staging is not; "
                              "refusing silent wipe (pass allow_empty_wipe to confirm)")
        # Build + verify the restored tree beside staging. Staging itself
        # is not modified until the replacement is proven exact.
        parent = os.path.dirname(os.path.abspath(staging_path))
        build_dir = tempfile.mkdtemp(prefix=".rollback-restore-", dir=parent)
        os.chmod(build_dir, stat.S_IMODE(os.stat(staging_path).st_mode))
        try:
            for d in dirs:
                os.makedirs(os.path.join(build_dir, *d.split("/")), exist_ok=True)
            for f in expected:
                dst = os.path.join(build_dir, *f["path"].split("/"))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(os.path.join(backup_dir, *f["path"].split("/")), dst)
            if _exact_tree(build_dir) != expected:
                raise InvalidError(
                    "rollback exact-tree verification failed before swap; "
                    "current staging left untouched")
        except Exception:
            shutil.rmtree(build_dir, ignore_errors=True)
            raise

        # Swap verified tree in; rename old tree back if the swap fails.
        old_dir = build_dir + "-old"
        os.rename(staging_path, old_dir)
        try:
            os.rename(build_dir, staging_path)
        except Exception:
            os.rename(old_dir, staging_path)
            shutil.rmtree(build_dir, ignore_errors=True)
            raise
        shutil.rmtree(old_dir, ignore_errors=True)
        warning = None
        try:
            self.db.mark_rollback_restored(rid)
            self.events.record("rollback.restored", "Rollback", "rollback", rid,
                               {"file_count": len(expected)})
        except Exception as e:  # swap already done; never report it as failed
            warning = f"restored, but record/event update failed: {e}"
        out = {"id": rid, "restored": True, "files": len(expected)}
        if warning:
            out["record_warning"] = warning
        return out
