"""CLI per packet 07: init-config, serve, inventory, diff, audit-long-memory,
restore-long-memory, remint, validate-config, run-regression, run-l43, run-buy8,
run-gate3, run-gemini-fallback, golden-parity, gate4-packet, rollback."""
from __future__ import annotations
import argparse
import json
import os
import sys
from typing import Any

from .config import load_config, default_config, write_config
from .errors import IDirectorError, BlockedError, InvalidError
from .db import Database
from .events import EventLog
from .inventory import inventory_dir, inventory_zip, diff_inventories, write_inventory
from .remint import remint_directory, load_manifest, remint, changed_paths
from .memory import MemoryService
from .agentfs import AgentFS
from .rollback import RollbackService
from .gates import GateService
from .api import AppContext, serve
from .hosting import HostingConfig, health_report, backup_sqlite


def _out(data: Any) -> None:
    print(json.dumps(data, indent=2, sort_keys=True))


def _fail(e: IDirectorError) -> int:
    print(json.dumps(e.to_dict(), indent=2, sort_keys=True))
    return 1


def cmd_init_config(args: argparse.Namespace) -> int:
    cfg = default_config()
    write_config(args.out, cfg)
    _out({"ok": True, "data": {"path": args.out, "config": cfg}, "error": None})
    return 0


def cmd_validate_config(args: argparse.Namespace) -> int:
    try:
        cfg = load_config(args.config)
    except IDirectorError as e:
        return _fail(e)
    _out({"ok": True, "data": {"valid": True, "config": cfg}, "error": None})
    return 0


def _hosting(args: argparse.Namespace) -> HostingConfig:
    return HostingConfig.from_env(overrides={
        "host": getattr(args, "host", None),
        "port": getattr(args, "port", None),
        "db_path": getattr(args, "db", None),
        "bundles_root": getattr(args, "bundles_root", None),
        "open_root": getattr(args, "open_root", None),
        "web_root": getattr(args, "web_root", None),
        "config_path": getattr(args, "config", None),
    })


def cmd_serve(args: argparse.Namespace) -> int:
    hosting = _hosting(args)
    ctx = AppContext(
        config_path=hosting.config_path,
        db_path=hosting.db_path,
        bundles_root=hosting.bundles_root,
        open_root=hosting.open_root,
        web_root=hosting.web_root,
        auth_path=args.auth_path,
    )
    serve(ctx, host=hosting.host, port=hosting.port)
    return 0


def cmd_hosting(args: argparse.Namespace) -> int:
    """Hosting config from IDIRECTOR_* env names + TLS/supervision/backup notes."""
    try:
        hosting = _hosting(args)
    except ValueError as e:
        print(json.dumps({"ok": False, "error": {"code": "invalid", "message": str(e)}}, indent=2))
        return 1
    _out({"ok": True, "data": hosting.public_dict(), "error": None})
    return 0


def cmd_health(args: argparse.Namespace) -> int:
    """Deep health (database integrity/journal + persistent paths).

    Exit 0 only when every check passes; named blockers otherwise. The
    shallow HTTP /api/health route stays in api.py; this is the deep check.
    """
    try:
        report = health_report(_hosting(args))
    except ValueError as e:
        print(json.dumps({"ok": False, "error": {"code": "invalid", "message": str(e)}}, indent=2))
        return 1
    _out({"ok": report["status"] == "ok", "data": report, "error": None})
    return 0 if report["status"] == "ok" else 2


def cmd_backup_db(args: argparse.Namespace) -> int:
    try:
        result = backup_sqlite(_hosting(args).db_path, args.out)
    except (OSError, RuntimeError, ValueError) as e:
        print(json.dumps({"ok": False, "error": {"code": "backup_failed", "message": str(e)}}, indent=2))
        return 1
    _out({"ok": True, "data": result, "error": None})
    return 0


def cmd_inventory(args: argparse.Namespace) -> int:
    try:
        if args.archive:
            inv = inventory_zip(args.archive)
        elif args.dir:
            inv = inventory_dir(args.dir)
        else:
            raise InvalidError("inventory requires --dir or --archive")
        if args.out:
            write_inventory(args.out, inv)
        _out({"ok": True, "data": {"count": inv["count"], "out": args.out}, "error": None})
        return 0
    except IDirectorError as e:
        return _fail(e)


def cmd_diff(args: argparse.Namespace) -> int:
    try:
        a = inventory_dir(args.a) if args.a else inventory_zip(args.a_archive)
        b = inventory_dir(args.b) if args.b else inventory_zip(args.b_archive)
        diff = diff_inventories(a, b)
        _out({"ok": True, "data": diff, "error": None})
        return 0
    except IDirectorError as e:
        return _fail(e)


def cmd_audit_long_memory(args: argparse.Namespace) -> int:
    try:
        db = Database(args.db)
        mem = MemoryService(db)
        _out({"ok": True, "data": mem.audit(), "error": None})
        db.close()
        return 0
    except IDirectorError as e:
        return _fail(e)


def cmd_restore_long_memory(args: argparse.Namespace) -> int:
    try:
        db = Database(args.db)
        mem = MemoryService(db)
        doc = mem.add_document(args.title, args.content or "", {"source": "restore-long-memory"})
        _out({"ok": True, "data": doc, "error": None})
        db.close()
        return 0
    except IDirectorError as e:
        return _fail(e)


def cmd_remint(args: argparse.Namespace) -> int:
    try:
        if args.dir:
            m = remint_directory(args.dir, manifest_path=args.out)
        elif args.manifest:
            old = load_manifest(args.manifest)
            m = remint(old)
            if args.out:
                with open(args.out, "w", encoding="utf-8") as f:
                    json.dump(m, f, indent=2, sort_keys=True)
            if args.previous:
                prev = load_manifest(args.previous)
                m["changed_paths"] = changed_paths(prev, m)
        else:
            raise InvalidError("remint requires --dir or --manifest")
        _out({"ok": True, "data": {"manifest_sha256": m.get("manifest_sha256"),
                                    "fingerprint": m.get("fingerprint"),
                                    "file_count": m.get("file_count")}, "error": None})
        return 0
    except IDirectorError as e:
        return _fail(e)


def _gate_run(config_path: str, gate: str, db_path: str) -> int:
    try:
        cfg = load_config(config_path)
        db = Database(db_path)
        events = EventLog(db)
        gates = GateService(db, events)
        if gate == "regression":
            rep = gates.run_regression(cfg)
        elif gate == "l43":
            rep = gates.run_l43(cfg)
        elif gate == "buy8":
            rep = gates.run_buy8(cfg)
        elif gate == "gate3":
            rep = gates.run_gate3(cfg)
        elif gate == "gemini_fallback":
            rep = gates.run_gemini_fallback(cfg)
        elif gate == "golden_parity":
            rep = gates.run_golden_parity(cfg)
        elif gate == "gate4":
            rep = gates.run_gate4_packet(cfg)
        else:
            raise InvalidError(f"unknown gate: {gate}")
        _out({"ok": True, "data": rep, "error": None})
        db.close()
        return 0 if rep["status"] in ("pass", "held") else 2
    except IDirectorError as e:
        return _fail(e)


def cmd_run_regression(args: argparse.Namespace) -> int:
    return _gate_run(args.config, "regression", args.db)


def cmd_run_l43(args: argparse.Namespace) -> int:
    return _gate_run(args.config, "l43", args.db)


def cmd_run_buy8(args: argparse.Namespace) -> int:
    return _gate_run(args.config, "buy8", args.db)


def cmd_run_gate3(args: argparse.Namespace) -> int:
    return _gate_run(args.config, "gate3", args.db)


def cmd_run_gemini_fallback(args: argparse.Namespace) -> int:
    return _gate_run(args.config, "gemini_fallback", args.db)


def cmd_golden_parity(args: argparse.Namespace) -> int:
    return _gate_run(args.config, "golden_parity", args.db)


def cmd_gate4_packet(args: argparse.Namespace) -> int:
    return _gate_run(args.config, "gate4", args.db)


def cmd_rollback(args: argparse.Namespace) -> int:
    try:
        db = Database(args.db)
        events = EventLog(db)
        rb = RollbackService(db, events)
        if args.snapshot:
            rec = rb.snapshot(args.staging, args.reason or "manual", args.backup_root)
            _out({"ok": True, "data": rec, "error": None})
        elif args.restore:
            _out({"ok": True, "data": rb.restore(args.restore, args.backup_root), "error": None})
        else:
            raise InvalidError("rollback requires --snapshot or --restore")
        db.close()
        return 0
    except IDirectorError as e:
        return _fail(e)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="idirector", description="iDIRECTOR CLI")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("init-config")
    s.add_argument("--out", required=True)
    s.set_defaults(func=cmd_init_config)

    s = sub.add_parser("validate-config")
    s.add_argument("--config", required=True)
    s.set_defaults(func=cmd_validate_config)

    s = sub.add_parser("serve")
    s.add_argument("--config", default=None, help="default: IDIRECTOR_CONFIG_PATH or config.json")
    s.add_argument("--db", default=None, help="default: IDIRECTOR_DB_PATH or idirector.db")
    s.add_argument("--host", default=None, help="default: IDIRECTOR_HOST or 127.0.0.1")
    s.add_argument("--port", type=int, default=None, help="default: IDIRECTOR_PORT or 8000")
    s.add_argument("--bundles-root", default=None, help="default: IDIRECTOR_BUNDLES_ROOT or ./bundles")
    s.add_argument("--open-root", default=None, help="default: IDIRECTOR_OPEN_ROOT or ./open")
    s.add_argument("--web-root", default=None)
    s.add_argument("--auth-path", default="./auth.json")
    s.set_defaults(func=cmd_serve)

    for name, fn in (("hosting", cmd_hosting), ("health", cmd_health)):
        s = sub.add_parser(name)
        s.add_argument("--config", default=None)
        s.add_argument("--db", default=None)
        s.add_argument("--host", default=None)
        s.add_argument("--port", type=int, default=None)
        s.add_argument("--bundles-root", default=None)
        s.add_argument("--open-root", default=None)
        s.add_argument("--web-root", default=None)
        s.set_defaults(func=fn)

    s = sub.add_parser("backup-db")
    s.add_argument("--db", default=None, help="default: IDIRECTOR_DB_PATH or idirector.db")
    s.add_argument("--out", required=True)
    s.set_defaults(func=cmd_backup_db)

    s = sub.add_parser("inventory")
    s.add_argument("--dir")
    s.add_argument("--archive")
    s.add_argument("--out")
    s.set_defaults(func=cmd_inventory)

    s = sub.add_parser("diff")
    s.add_argument("--a")
    s.add_argument("--a-archive")
    s.add_argument("--b")
    s.add_argument("--b-archive")
    s.set_defaults(func=cmd_diff)

    s = sub.add_parser("audit-long-memory")
    s.add_argument("--db", required=True)
    s.set_defaults(func=cmd_audit_long_memory)

    s = sub.add_parser("restore-long-memory")
    s.add_argument("--db", required=True)
    s.add_argument("--title", required=True)
    s.add_argument("--content")
    s.set_defaults(func=cmd_restore_long_memory)

    s = sub.add_parser("remint")
    s.add_argument("--dir")
    s.add_argument("--manifest")
    s.add_argument("--previous")
    s.add_argument("--out")
    s.set_defaults(func=cmd_remint)

    s = sub.add_parser("run-regression")
    s.add_argument("--config", required=True)
    s.add_argument("--db", default="idirector.db")
    s.set_defaults(func=cmd_run_regression)

    s = sub.add_parser("run-l43")
    s.add_argument("--config", required=True)
    s.add_argument("--db", default="idirector.db")
    s.set_defaults(func=cmd_run_l43)

    s = sub.add_parser("run-buy8")
    s.add_argument("--config", required=True)
    s.add_argument("--db", default="idirector.db")
    s.set_defaults(func=cmd_run_buy8)

    s = sub.add_parser("run-gate3")
    s.add_argument("--config", required=True)
    s.add_argument("--db", default="idirector.db")
    s.set_defaults(func=cmd_run_gate3)

    s = sub.add_parser("run-gemini-fallback")
    s.add_argument("--config", required=True)
    s.add_argument("--db", default="idirector.db")
    s.set_defaults(func=cmd_run_gemini_fallback)

    s = sub.add_parser("golden-parity")
    s.add_argument("--config", required=True)
    s.add_argument("--db", default="idirector.db")
    s.set_defaults(func=cmd_golden_parity)

    s = sub.add_parser("gate4-packet")
    s.add_argument("--config", required=True)
    s.add_argument("--db", default="idirector.db")
    s.set_defaults(func=cmd_gate4_packet)

    s = sub.add_parser("rollback")
    s.add_argument("--db", default="idirector.db")
    s.add_argument("--snapshot", action="store_true")
    s.add_argument("--restore")
    s.add_argument("--staging")
    s.add_argument("--reason")
    s.add_argument("--backup-root", default="./backups")
    s.set_defaults(func=cmd_rollback)

    return p


def main(argv: list[str] | None = None) -> None:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.cmd in ("serve", "hosting", "health") and getattr(args, "web_root", None) is None \
            and not os.environ.get("IDIRECTOR_WEB_ROOT"):
        args.web_root = os.path.join(os.getcwd(), "web")
    rc = args.func(args)
    sys.exit(rc)


if __name__ == "__main__":
    main()
