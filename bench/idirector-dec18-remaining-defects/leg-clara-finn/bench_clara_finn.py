#!/usr/bin/env python3
"""Fail-capable bench for Clara/Finn leg: AgentFS(py) + connectors + rollback.

Usage: bench_clara_finn.py <repo_path>
Prints PASS/FAIL per check and denominators per area. Exit 1 if any FAIL.
Runs against baseline (expect FAILs = defects reproduced) and patched tree.
Local loopback server only; no external network, no secrets (fake token).
"""
import hashlib
import inspect
import json
import os
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

REPO = os.path.abspath(sys.argv[1])
sys.path.insert(0, REPO)

from idirector.agentfs import AgentFS
from idirector.connectors import (BrowserConnector, CommandConnector,
                                  DaemonConnector, HTTPConnector)
from idirector.db import Database
from idirector.errors import BlockedError, InvalidError, UnsafeError
from idirector.events import EventLog
from idirector.rollback import RollbackService

RESULTS = []


def check(area, name, fn):
    try:
        fn()
        RESULTS.append((area, name, True, ""))
        print(f"PASS {area} {name}")
    except Exception as e:  # noqa: BLE001 - bench records any failure
        RESULTS.append((area, name, False, f"{type(e).__name__}: {e}"))
        print(f"FAIL {area} {name} -- {type(e).__name__}: {e}")


def raises(exc, fn, *a, **kw):
    try:
        fn(*a, **kw)
    except exc:
        return
    raise AssertionError(f"expected {exc}, call succeeded")


class FakeSecrets:
    def get_value(self, env_var):
        return "fake-token-for-bench"


class FakeDecisions:
    def __init__(self, table):
        self.table = table

    def get_decision(self, did):
        if did not in self.table:
            raise InvalidError(f"decision not found: {did}")
        return {"id": did, "status": self.table[did]}


HITS = []


class Handler(BaseHTTPRequestHandler):
    def _reply(self):
        HITS.append((self.command, self.path))
        body = b'{"ok":true}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_GET = _reply
    do_POST = _reply

    def log_message(self, *a):
        pass


def main():
    tmp = tempfile.TemporaryDirectory()
    root = tmp.name
    db = Database(os.path.join(root, "t.db"))
    afs = AgentFS(db)
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"

    # ---------- AgentFS py: cross-seat / visibility / seed ----------
    def a_cross_seat_write_refused():
        raises(UnsafeError, afs.put_file, "Finn", "notes.md", "x", owner="Clara")
    check("agentfs-py", "cross-seat write (owner!=seat builder) refused", a_cross_seat_write_refused)

    def a_coordinator_write_allowed():
        rec = afs.put_file("Finn", "issued.md", "from operator", owner="Operator")
        assert rec["owner"] == "Operator"
    check("agentfs-py", "coordinator (Operator) may issue into seat folder", a_coordinator_write_allowed)

    def a_visibility_allowlist():
        raises((InvalidError, UnsafeError), afs.put_file, "Finn", "v.md", "x",
               owner="Finn", visibility="public-everyone")
    check("agentfs-py", "unknown visibility refused", a_visibility_allowlist)

    def a_seat_visibility_read():
        afs.put_file("Finn", "private.md", "finn only", owner="Finn", visibility="seat")
        raises(UnsafeError, afs.get_file, "Finn", "private.md", reader="Clara")
        assert afs.get_file("Finn", "private.md", reader="Finn")["content"] == "finn only"
        assert afs.get_file("Finn", "private.md", reader="Operator")["content"] == "finn only"
    check("agentfs-py", "seat-visibility read: other builder refused, self/coordinator ok", a_seat_visibility_read)

    def a_team_visibility_read():
        afs.put_file("Finn", "shared.md", "team", owner="Finn", visibility="team")
        assert afs.get_file("Finn", "shared.md", reader="Clara")["content"] == "team"
    check("agentfs-py", "team-visibility read by other builder ok", a_team_visibility_read)

    def a_list_filters_private():
        paths = [f["path"] for f in afs.list_files("Finn", reader="Clara")]
        assert "private.md" not in paths and "shared.md" in paths, paths
    check("agentfs-py", "list_files filters seat-private for other builder", a_list_filters_private)

    def a_seed_no_overwrite():
        afs.put_file("Clara", "role.md", "MY EDITED ROLE", owner="Clara")
        afs.seed_default("Clara", "software engineer")
        assert afs.get_file("Clara", "role.md")["content"] == "MY EDITED ROLE"
        assert afs.get_file("Clara", "soul.md")["content"]  # missing ones seeded
    check("agentfs-py", "seed_default does not overwrite existing seat files", a_seed_no_overwrite)

    # ---------- Connectors: approval ----------
    decisions = FakeDecisions({"dec-ok": "approved", "dec-no": "denied", "dec-pend": "pending"})
    http_cfg = {"connectors": {"http": {"base_url": base, "timeout_seconds": 5}}}


    def _make(cls, cfg, **kw):
        try:
            return cls(cfg, **kw)
        except TypeError:
            kw.pop("decisions", None)
            return cls(cfg, **kw)

    def c0_http_write_no_approval_probe():
        # Baseline-compatible: old signature has no approval surface at all.
        before = len(HITS)
        conn = _make(HTTPConnector, http_cfg, decisions=decisions)
        try:
            conn.request("POST", base + "/publish", {"x": 1})
        except UnsafeError:
            assert len(HITS) == before
            return
        raise AssertionError("unapproved HTTP write executed (server hit=%s)" % (len(HITS) > before))
    check("connectors", "probe: unapproved HTTP write does not execute", c0_http_write_no_approval_probe)

    def c0_daemon_traversal_probe():
        cfg = {"connectors": {"daemon": {"endpoint": base + "/api", "env_var_token": "FAKE"}}}
        conn = _make(DaemonConnector, cfg, secrets=FakeSecrets(), decisions=decisions)
        before = len(HITS)
        try:
            conn.call("../admin", {})
        except (UnsafeError, InvalidError):
            assert len(HITS) == before
            return
        except Exception:
            pass
        raise AssertionError("daemon ../ traversal executed (hits=%s)" % (HITS[before:],))
    check("connectors", "probe: daemon ../ traversal does not execute", c0_daemon_traversal_probe)

    def c_http_read_no_approval():
        conn = HTTPConnector(http_cfg, decisions=decisions)
        assert conn.request("GET", base + "/status")["status"] == 200
    check("connectors", "HTTP read needs no approval", c_http_read_no_approval)

    def c_http_write_unapproved_no_hit():
        before = len(HITS)
        conn = HTTPConnector(http_cfg, decisions=decisions)
        raises(UnsafeError, conn.request, "POST", base + "/publish", {"x": 1})
        assert len(HITS) == before, "unapproved write reached server"
    check("connectors", "HTTP write without decision refused, server not hit", c_http_write_unapproved_no_hit)

    def c_http_write_denied_and_pending():
        conn = HTTPConnector(http_cfg, decisions=decisions)
        raises(UnsafeError, conn.request, "POST", base + "/publish", {}, decision_id="dec-no")
        raises(UnsafeError, conn.request, "POST", base + "/publish", {}, decision_id="dec-pend")
        raises(UnsafeError, conn.request, "POST", base + "/publish", {}, decision_id="dec-ghost")
    check("connectors", "denied/pending/unknown decision refused", c_http_write_denied_and_pending)

    def c_http_write_approved():
        conn = HTTPConnector(http_cfg, decisions=decisions)
        assert conn.request("POST", base + "/publish", {}, decision_id="dec-ok")["status"] == 200
    check("connectors", "HTTP write with approved decision runs", c_http_write_approved)

    def c_risky_without_verifier_blocked():
        conn = HTTPConnector(http_cfg)  # no decision store wired
        raises(BlockedError, conn.request, "POST", base + "/publish", {},
               kind="deploy", decision_id="dec-ok")
    check("connectors", "risky kind with no decision store = BLOCKED naming field", c_risky_without_verifier_blocked)

    def c_unknown_kind_refused():
        conn = HTTPConnector(http_cfg, decisions=decisions)
        raises((InvalidError, UnsafeError), conn.request, "POST", base + "/x", {}, kind="deplpy")
    check("connectors", "unknown/typo kind refused (no approval bypass)", c_unknown_kind_refused)

    def c_command_unapproved_not_executed():
        marker = os.path.join(root, "cmd-marker")
        conn = CommandConnector({"connectors": {"command": {"allowed_argv_prefix": ["touch"]}}},
                                decisions=decisions)
        raises(UnsafeError, conn.run, ["touch", marker])
        assert not os.path.exists(marker)
        out = conn.run(["touch", marker], decision_id="dec-ok")
        assert out["exit_code"] == 0 and os.path.exists(marker)
    check("connectors", "command execute: unapproved not run, approved runs", c_command_unapproved_not_executed)

    # ---------- Connectors: daemon traversal / error leak ----------
    daemon_cfg = {"connectors": {"daemon": {"endpoint": base + "/api", "env_var_token": "FAKE"}}}

    def c_daemon_traversal_refused():
        conn = DaemonConnector(daemon_cfg, secrets=FakeSecrets(), decisions=decisions)
        before = len(HITS)
        for bad in ("../admin", "a/../../admin", "..\\admin", "%2e%2e/admin",
                    "%2e%2e%2fadmin", "https://evil.example/x", "//evil.example/x",
                    "status?x=1", "status#frag", "/abs/../admin"):
            raises((UnsafeError, InvalidError), conn.call, bad, {}, decision_id="dec-ok")
        assert len(HITS) == before, f"traversal reached server: {HITS[before:]}"
    check("connectors", "daemon path traversal/absolute/encoded refused, server not hit", c_daemon_traversal_refused)

    def c_daemon_approved_ok_and_unapproved_refused():
        conn = DaemonConnector(daemon_cfg, secrets=FakeSecrets(), decisions=decisions)
        raises(UnsafeError, conn.call, "status", {})
        assert conn.call("status", {}, decision_id="dec-ok")["status"] == 200
        assert HITS[-1] == ("POST", "/api/status"), HITS[-1]
    check("connectors", "daemon call confined under endpoint path, approval enforced", c_daemon_approved_ok_and_unapproved_refused)

    def c_daemon_plain_http_remote_refused():
        cfg = {"connectors": {"daemon": {"endpoint": "http://192.0.2.10:9000/api",
                                         "env_var_token": "FAKE"}}}
        conn = DaemonConnector(cfg, secrets=FakeSecrets(), decisions=decisions)
        raises((UnsafeError, BlockedError), conn.call, "status", {}, decision_id="dec-ok")
    check("connectors", "daemon bearer token not sent over plain http to non-loopback", c_daemon_plain_http_remote_refused)

    def c_daemon_error_no_leak():
        cfg = {"connectors": {"daemon": {"endpoint": "http://127.0.0.1:1/api",
                                         "env_var_token": "FAKE"}}}
        conn = DaemonConnector(cfg, secrets=FakeSecrets(), decisions=decisions)
        try:
            conn.call("status", {}, decision_id="dec-ok")
            raise AssertionError("expected failure")
        except Exception as e:
            text = str(e) + json.dumps(getattr(e, "details", {}))
            assert "fake-token" not in text and "Connection refused" not in text and "Errno" not in text, text
    check("connectors", "daemon error does not leak exception/token text", c_daemon_error_no_leak)

    # ---------- Connectors: browser honest blocked ----------
    def c_browser_honest_blocked():
        conn = BrowserConnector({"connectors": {"browser": {"endpoint": "http://127.0.0.1:9222"}}},
                                decisions=decisions)
        try:
            conn.open(base + "/")
            raise AssertionError("browser stub claimed success")
        except BlockedError as e:
            d = e.details
            assert d.get("implemented") is False, f"not labelled unimplemented: {d}"
            assert "not implemented" in e.message.lower() or "no browser" in e.message.lower(), e.message
    check("connectors", "browser socket honest BLOCKED (organ not implemented, labelled)", c_browser_honest_blocked)

    def c_browser_bad_url_and_risky():
        conn = BrowserConnector({"connectors": {"browser": {"endpoint": "http://127.0.0.1:9222"}}},
                                decisions=decisions)
        raises((InvalidError, UnsafeError), conn.open, "file:///etc/passwd")
        raises(UnsafeError, conn.open, base + "/", kind="publish")
    check("connectors", "browser bad scheme refused; risky kind needs approval first", c_browser_bad_url_and_risky)

    # ---------- Rollback ----------
    rb = RollbackService(db, EventLog(db))

    def mk(name, files):
        d = os.path.join(root, name)
        os.makedirs(d, exist_ok=True)
        for fn, content in files.items():
            p = os.path.join(d, fn)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w") as f:
                f.write(content)
        return d

    def snapshot(name, files):
        staging = mk(name, files)
        backups = os.path.join(root, name + "-backups")
        os.makedirs(backups, exist_ok=True)
        rec = rb.snapshot(staging, "bench", backups)
        return staging, backups, rec

    def tamper_record(rid, mutate):
        rec = db.get_rollback_record(rid)
        changed = mutate(json.loads(json.dumps(rec["changed_files"])))
        with db.transaction() as c:
            c.execute("UPDATE rollback_records SET changed_files=? WHERE id=?",
                      (json.dumps(changed), rid))

    def r_roundtrip_and_manifest_collision():
        staging, backups, rec = snapshot("rb1", {"x.py": "orig", ".rollback-manifest.json": "USER FILE",
                                                 "sub/y.py": "y"})
        with open(os.path.join(staging, "x.py"), "w") as f:
            f.write("modified")
        with open(os.path.join(staging, "extra.py"), "w") as f:
            f.write("extra")
        out = rb.restore(rec["id"], backups)
        assert out["restored"] is True
        assert open(os.path.join(staging, "x.py")).read() == "orig"
        assert open(os.path.join(staging, ".rollback-manifest.json")).read() == "USER FILE"
        assert not os.path.exists(os.path.join(staging, "extra.py"))
    check("rollback", "snapshot/restore roundtrip incl. staging .rollback-manifest.json preserved", r_roundtrip_and_manifest_collision)

    def r_changed_files_traversal():
        staging, backups, rec = snapshot("rb2", {"x.py": "orig"})
        outside = os.path.join(root, "rb2-outside.txt")
        with open(outside, "w") as f:
            f.write("outside")
        sha = hashlib.sha256(b"outside").hexdigest()
        # backup copy placed where traversal would read/write
        evil_src = os.path.join(backups, rec["id"], "..", "evil.txt")
        with open(os.path.normpath(evil_src), "w") as f:
            f.write("outside")
        tamper_record(rec["id"], lambda ch: ch + [{"path": "../evil.txt", "bytes": 7, "sha256": sha}])
        with open(os.path.join(staging, "x.py"), "w") as f:
            f.write("keepme")
        raises((UnsafeError, InvalidError, BlockedError), rb.restore, rec["id"], backups)
        assert open(os.path.join(staging, "x.py")).read() == "keepme", "staging touched"
        assert not os.path.exists(os.path.join(root, "evil.txt")) or \
            open(os.path.join(root, "evil.txt")).read() == "outside"
    check("rollback", "changed_files ../ traversal refused, staging untouched", r_changed_files_traversal)

    def r_manifest_dirs_traversal():
        staging, backups, rec = snapshot("rb3", {"x.py": "orig"})
        # write traversal into whichever manifest location the code reads
        for cand in (os.path.join(backups, rec["id"] + ".manifest.json"),
                     os.path.join(backups, rec["id"], ".rollback-manifest.json")):
            if os.path.exists(cand):
                m = json.load(open(cand))
                m["dirs"] = ["../../rb3-evil-dir"]
                json.dump(m, open(cand, "w"))
        raises((UnsafeError, InvalidError, BlockedError), rb.restore, rec["id"], backups)
        assert not os.path.exists(os.path.join(root, "rb3-evil-dir"))
        assert open(os.path.join(staging, "x.py")).read() == "orig"
    check("rollback", "manifest dirs ../../ traversal refused, nothing created outside", r_manifest_dirs_traversal)

    def r_rid_traversal():
        raises((UnsafeError, InvalidError, BlockedError), rb.restore, "../rb1", root)
    check("rollback", "rid traversal refused", r_rid_traversal)

    def r_failed_restore_leaves_staging_intact():
        # dirs entry colliding with a file path makes tree build fail midway.
        staging, backups, rec = snapshot("rb4", {"x.py": "orig", "y.py": "y"})
        for cand in (os.path.join(backups, rec["id"] + ".manifest.json"),
                     os.path.join(backups, rec["id"], ".rollback-manifest.json")):
            if os.path.exists(cand):
                m = json.load(open(cand))
                m["dirs"] = ["x.py/sub"]
                json.dump(m, open(cand, "w"))
        with open(os.path.join(staging, "x.py"), "w") as f:
            f.write("current-work")
        with open(os.path.join(staging, "only-here.py"), "w") as f:
            f.write("do not lose me")
        raises(Exception, rb.restore, rec["id"], backups)
        xp = os.path.join(staging, "x.py")
        assert os.path.isfile(xp) and open(xp).read() == "current-work", "staging destroyed"
        op = os.path.join(staging, "only-here.py")
        assert os.path.isfile(op) and open(op).read() == "do not lose me", "staging destroyed"
    check("rollback", "failed restore (build/verify) leaves current staging intact", r_failed_restore_leaves_staging_intact)

    def r_corrupt_backup_leaves_staging_intact():
        staging, backups, rec = snapshot("rb5", {"x.py": "orig"})
        with open(os.path.join(backups, rec["id"], "x.py"), "w") as f:
            f.write("corrupt")
        with open(os.path.join(staging, "x.py"), "w") as f:
            f.write("current")
        raises(BlockedError, rb.restore, rec["id"], backups)
        assert open(os.path.join(staging, "x.py")).read() == "current"
    check("rollback", "corrupt backup refused before touching staging", r_corrupt_backup_leaves_staging_intact)

    def r_snapshot_backup_inside_staging_refused():
        staging = mk("rb6", {"x.py": "orig"})
        raises((UnsafeError, InvalidError), rb.snapshot, staging, "bench",
               os.path.join(staging, "backups"))
    check("rollback", "snapshot with backup_root inside staging refused", r_snapshot_backup_inside_staging_refused)

    def r_snapshot_symlink_refused():
        staging = mk("rb7", {"x.py": "orig"})
        target = os.path.join(root, "rb7-target.txt")
        with open(target, "w") as f:
            f.write("outside content")
        os.symlink(target, os.path.join(staging, "link.txt"))
        backups = os.path.join(root, "rb7-backups")
        os.makedirs(backups, exist_ok=True)
        raises((UnsafeError, InvalidError), rb.snapshot, staging, "bench", backups)
    check("rollback", "snapshot refuses symlinked file (no follow out of tree)", r_snapshot_symlink_refused)

    def r_duplicate_changed_files_refused():
        staging, backups, rec = snapshot("rb8", {"x.py": "orig"})
        tamper_record(rec["id"], lambda ch: ch + ch)
        with open(os.path.join(staging, "x.py"), "w") as f:
            f.write("current")
        raises((UnsafeError, InvalidError, BlockedError), rb.restore, rec["id"], backups)
        assert open(os.path.join(staging, "x.py")).read() == "current", "staging touched"
    check("rollback", "duplicate changed_files paths refused", r_duplicate_changed_files_refused)

    server.shutdown()
    db.close()
    tmp.cleanup()

    print("\n== denominators ==")
    areas = sorted({a for a, _, _, _ in RESULTS})
    total_p = total_f = 0
    for area in areas:
        rows = [r for r in RESULTS if r[0] == area]
        p = sum(1 for r in rows if r[2])
        f = len(rows) - p
        total_p += p
        total_f += f
        print(f"{area}: {p} pass / {f} fail / {len(rows)} total")
    print(f"TOTAL: {total_p} pass / {total_f} fail / {total_p + total_f} total")
    return 1 if total_f else 0


if __name__ == "__main__":
    sys.exit(main())
