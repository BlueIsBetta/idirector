"""Hosting configuration, deep health, and SQLite WAL backup (Everest/tool).

Environment variable *names* only are defined here; no secret values are
read, stored, or reported. Paths/host/port are non-secret deployment facts.
Production untouched; Gate 4 held. This module does not deploy anything.
"""
from __future__ import annotations

import hashlib
import os
import sqlite3
from dataclasses import dataclass, field
from typing import Any, Mapping

ENV_NAMES = (
    "IDIRECTOR_HOST",
    "IDIRECTOR_PORT",
    "IDIRECTOR_DB_PATH",
    "IDIRECTOR_BUNDLES_ROOT",
    "IDIRECTOR_OPEN_ROOT",
    "IDIRECTOR_WEB_ROOT",
    "IDIRECTOR_CONFIG_PATH",
)

TLS_NOTES = (
    "Terminate TLS at a reverse proxy in front of iDIRECTOR; the app itself "
    "serves plain HTTP on IDIRECTOR_HOST:IDIRECTOR_PORT and must not be "
    "exposed directly to the internet without that proxy.",
    "Bind IDIRECTOR_HOST to loopback (127.0.0.1) behind the proxy unless the "
    "deployment deliberately puts the app on a private network interface.",
    "Set secure cookie/header policy at the proxy; session and CSRF tokens "
    "travel as headers and must only cross TLS in production.",
)
SUPERVISION_NOTES = (
    "Run under a process supervisor (systemd, launchd, or container restart "
    "policy) that restarts on crash and starts on boot; do not run the "
    "server in an interactive shell as the production process.",
    "Health-probe the deep health command/endpoint after every restart; a "
    "process that is up but whose database or bundle roots are unwritable "
    "is not healthy.",
    "Capture stdout/stderr to the supervisor journal; never log secret "
    "values, session tokens, CSRF tokens, or license keys.",
)
BACKUP_NOTES = (
    "Back up the SQLite database with backup_sqlite() (online backup API, "
    "WAL-safe) on a schedule, plus IDIRECTOR_BUNDLES_ROOT and the config "
    "file; auth/session state may be excluded so restores force re-sign-in.",
    "Verify each backup with PRAGMA integrity_check (backup_sqlite does "
    "this and refuses to report success on a corrupt copy) and keep at "
    "least one copy off the host.",
    "Test a restore into a scratch directory before relying on backups; an "
    "untested backup is a named blocker, not proof.",
)
PERSISTENT_PATH_NOTES = (
    "IDIRECTOR_DB_PATH, IDIRECTOR_BUNDLES_ROOT, IDIRECTOR_OPEN_ROOT, and "
    "IDIRECTOR_CONFIG_PATH must live on a persistent volume that survives "
    "redeploys; ephemeral container filesystems lose licenses, bundles, "
    "and memory on restart.",
    "IDIRECTOR_WEB_ROOT is read-only shipped assets and may be replaced on "
    "deploy; the other paths must not be overwritten by a deploy.",
    "The database directory must be writable by the service user so SQLite "
    "can create -wal and -shm sidecar files.",
)


@dataclass(frozen=True)
class HostingConfig:
    host: str = "127.0.0.1"
    port: int = 8000
    db_path: str = "idirector.db"
    bundles_root: str = "./bundles"
    open_root: str = "./open"
    web_root: str = "./web"
    config_path: str = "config.json"
    env_present: tuple[str, ...] = field(default=())

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None,
                 overrides: Mapping[str, Any] | None = None) -> "HostingConfig":
        env = os.environ if env is None else env
        values: dict[str, Any] = {}
        present = []
        mapping = {
            "IDIRECTOR_HOST": "host",
            "IDIRECTOR_PORT": "port",
            "IDIRECTOR_DB_PATH": "db_path",
            "IDIRECTOR_BUNDLES_ROOT": "bundles_root",
            "IDIRECTOR_OPEN_ROOT": "open_root",
            "IDIRECTOR_WEB_ROOT": "web_root",
            "IDIRECTOR_CONFIG_PATH": "config_path",
        }
        for name in ENV_NAMES:
            raw = env.get(name)
            if raw is None or raw == "":
                continue
            present.append(name)
            values[mapping[name]] = raw
        for key, value in (overrides or {}).items():
            if value is not None:
                values[key] = value
        if "port" in values:
            try:
                values["port"] = int(values["port"])
            except (TypeError, ValueError):
                raise ValueError("IDIRECTOR_PORT must be an integer")
            if not 1 <= values["port"] <= 65535:
                raise ValueError("IDIRECTOR_PORT must be between 1 and 65535")
        return cls(env_present=tuple(present), **values)

    def public_dict(self) -> dict[str, Any]:
        """Non-secret deployment facts plus env names present (never values
        of anything secret; these seven names carry no secrets)."""
        return {
            "host": self.host,
            "port": self.port,
            "db_path": self.db_path,
            "bundles_root": self.bundles_root,
            "open_root": self.open_root,
            "web_root": self.web_root,
            "config_path": self.config_path,
            "env_names": list(ENV_NAMES),
            "env_present": list(self.env_present),
            "notes": {
                "tls": list(TLS_NOTES),
                "supervision": list(SUPERVISION_NOTES),
                "backup": list(BACKUP_NOTES),
                "persistent_paths": list(PERSISTENT_PATH_NOTES),
            },
        }


def _path_check(name: str, path: str, *, must_exist: bool,
                writable: bool) -> dict[str, Any]:
    exists = os.path.exists(path)
    is_dir = os.path.isdir(path)
    parent = os.path.dirname(os.path.abspath(path))
    can_write = os.access(path if exists else parent, os.W_OK)
    ok = (exists or not must_exist) and (can_write or not writable)
    return {"name": name, "path": path, "exists": exists, "is_dir": is_dir,
            "writable": bool(can_write), "ok": bool(ok)}


def health_report(config: HostingConfig) -> dict[str, Any]:
    """Deep health: database integrity/journal mode plus every persistent
    path. Reports named blockers; never secret values."""
    checks: list[dict[str, Any]] = []
    blockers: list[dict[str, Any]] = []

    db: dict[str, Any] = {"name": "database", "path": config.db_path,
                          "exists": os.path.exists(config.db_path)}
    if db["exists"]:
        try:
            conn = sqlite3.connect(f"file:{config.db_path}?mode=ro", uri=True)
            try:
                db["integrity_check"] = conn.execute(
                    "PRAGMA integrity_check").fetchone()[0]
                db["journal_mode"] = conn.execute(
                    "PRAGMA journal_mode").fetchone()[0]
                db["tables"] = conn.execute(
                    "SELECT count(*) FROM sqlite_master WHERE type='table'"
                ).fetchone()[0]
            finally:
                conn.close()
            db["ok"] = db["integrity_check"] == "ok"
        except sqlite3.Error as e:
            db["ok"] = False
            db["error"] = f"{type(e).__name__}: {e}"
    else:
        db["ok"] = False
        db["integrity_check"] = None
        db["journal_mode"] = None
    checks.append(db)
    if not db["ok"]:
        blockers.append({"field": "IDIRECTOR_DB_PATH",
                         "reason": "database missing or integrity_check not ok"})

    for name, path, must_exist, writable in (
        ("bundles_root", config.bundles_root, False, True),
        ("open_root", config.open_root, False, True),
        ("web_root", config.web_root, True, False),
        ("config_path", config.config_path, False, False),
    ):
        c = _path_check(name, path, must_exist=must_exist, writable=writable)
        checks.append(c)
        if not c["ok"]:
            blockers.append({"field": f"hosting.{name}",
                             "reason": f"{name} missing or not writable: {path}"})
    web_index = os.path.join(config.web_root, "index.html")
    index_ok = os.path.isfile(web_index)
    checks.append({"name": "web_index", "path": web_index,
                   "exists": index_ok, "ok": index_ok})
    if not index_ok:
        blockers.append({"field": "IDIRECTOR_WEB_ROOT",
                         "reason": "web/index.html missing under web root"})

    return {
        "status": "ok" if not blockers else "blocked",
        "depth": "deep",
        "checks": checks,
        "blockers": blockers,
        "host": config.host,
        "port": config.port,
        "env_names": list(ENV_NAMES),
        "env_present": list(config.env_present),
    }


def backup_sqlite(db_path: str, dest_path: str) -> dict[str, Any]:
    """WAL-safe online backup via sqlite3 backup API.

    Checkpoints the WAL first, copies with the backup API (consistent even
    while the app is running), then verifies the copy. Refuses to overwrite
    the source and refuses a corrupt result.
    """
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"database not found: {db_path}")
    if os.path.abspath(db_path) == os.path.abspath(dest_path):
        raise ValueError("backup destination must differ from source database")
    dest_dir = os.path.dirname(os.path.abspath(dest_path))
    os.makedirs(dest_dir, exist_ok=True)
    src = sqlite3.connect(db_path)
    try:
        journal_mode = src.execute("PRAGMA journal_mode").fetchone()[0]
        src.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        dest = sqlite3.connect(dest_path)
        try:
            src.backup(dest)
        finally:
            dest.close()
    finally:
        src.close()
    check = sqlite3.connect(f"file:{dest_path}?mode=ro", uri=True)
    try:
        integrity = check.execute("PRAGMA integrity_check").fetchone()[0]
        tables = check.execute(
            "SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0]
    finally:
        check.close()
    if integrity != "ok":
        raise RuntimeError(f"backup integrity_check failed: {integrity}")
    with open(dest_path, "rb") as fh:
        data = fh.read()
    return {
        "source": db_path,
        "backup": dest_path,
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "journal_mode": journal_mode,
        "integrity_check": integrity,
        "tables": tables,
    }
