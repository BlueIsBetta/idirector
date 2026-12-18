#!/usr/bin/env python3
"""Clara fail-capable bench: connectors/browser/MCP hardening.

Usage: python3 bench_clara.py <repo_path>
Loopback-only HTTP servers, fake decision store, fake token. No secrets,
no external network (DNS check is monkeypatched), no live browser.

NOT EXECUTED by Clara: the source tree failed an execution-risk check, so
this bench was written from plain-text audit only. Parent must run it in a
clean clone (hooks .sample only) before/after applying patch-proposal.diff.
Expected on production a312dbda (static prediction): checks 1-10,14 FAIL;
11,12,15 PASS; 13 likely PASS already (urllib POST-302). After patch: 15/15.
"""
import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

repo = sys.argv[1]
sys.path.insert(0, repo)
from idirector.connectors import (  # noqa: E402
    BrowserConnector, CommandConnector, DaemonConnector, HTTPConnector,
    approval_target)
import idirector.connectors as connectors_mod  # noqa: E402
from idirector.errors import BlockedError, FailError, InvalidError, UnsafeError  # noqa: E402

RESULTS = []


def check(name, fn):
    try:
        fn()
        RESULTS.append((name, True, ""))
        print(f"PASS {name}")
    except Exception as e:  # bench must be able to fail, never crash out
        RESULTS.append((name, False, f"{type(e).__name__}: {e}"))
        print(f"FAIL {name} -- {type(e).__name__}: {e}")


def assert_(cond, msg):
    if not cond:
        raise AssertionError(msg)


def expect_refused(fn, kinds=(UnsafeError, BlockedError, InvalidError, FailError)):
    try:
        fn()
    except kinds:
        return
    raise AssertionError("call succeeded, expected refusal")


class Handler(BaseHTTPRequestHandler):
    hits = []
    redirect_to = None

    def _go(self):
        Handler.hits.append((self.command, self.path,
                             self.headers.get("Authorization")))
        if Handler.redirect_to and self.path.startswith("/api/redir"):
            self.send_response(302)
            self.send_header("Location", Handler.redirect_to)
            self.end_headers()
            return
        body = b'{"ok":true}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_POST = do_DELETE = _go

    def log_message(self, *a):
        pass


def serve():
    srv = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


class Decisions:
    """Kind/target-bound, single-use approval store (current product schema).

    A record is {status: approved, kind, target: approval_target(...)} and
    consume_decision atomically burns it exactly once for that kind+target
    sha. Legacy {status: approved} records fail closed in the product --
    that is the stale-schema failure this bench update fixes in the bench,
    not by weakening the product.
    """
    def __init__(self):
        self._records = {}
        self._consumed = set()

    def register(self, did, kind, target):
        self._records[did] = {"status": "approved", "kind": kind,
                              "target": target}

    def get_decision(self, did):
        return self._records.get(did)

    def consume_decision(self, did, kind, target_sha256, now):
        rec = self._records.get(did)
        if (rec is None or did in self._consumed
                or rec.get("status") != "approved"
                or rec.get("kind") != kind
                or (rec.get("target") or {}).get("sha256") != target_sha256):
            return False
        self._consumed.add(did)
        return True


STORE = Decisions()


class Secrets:
    def get_value(self, name):
        return "fake-token-for-bench"


def http_conn(port, allow_private=True):
    cfg = {"connectors": {"http": {
        "base_url": f"http://127.0.0.1:{port}/api", "timeout_seconds": 5,
        "allow_private_network": allow_private}}}
    return HTTPConnector(cfg, decisions=STORE)


def main():
    srv, port = serve()
    srv2, port2 = serve()
    base = f"http://127.0.0.1:{port}/api"

    def c1():
        Handler.hits.clear()
        expect_refused(lambda: http_conn(port).request(
            "POST", base + "/thing", {"x": 1}, kind="read"))
        assert_(not Handler.hits, f"server hit: {Handler.hits}")
    check("1 http POST kind=read downgrade refused, server not hit", c1)

    def c2():
        cfg = {"connectors": {"command": {
            "allowed_argv_prefix": ["echo"],
            "allowed_argv_sequences": [["echo", "hi"]]}}}
        expect_refused(lambda: CommandConnector(cfg, decisions=STORE)
                       .run(["echo", "hi"], kind="read"))
    check("2 command kind=read downgrade refused", c2)

    def c3():
        Handler.hits.clear()
        cfg = {"connectors": {"daemon": {
            "endpoint": f"http://127.0.0.1:{port}/api",
            "env_var_token": "FAKE"}}}
        expect_refused(lambda: DaemonConnector(
            cfg, secrets=Secrets(), decisions=STORE)
            .call("status", kind="read"))
        assert_(not Handler.hits, f"server hit: {Handler.hits}")
    check("3 daemon kind=read downgrade refused, server not hit", c3)

    def c4():
        Handler.hits.clear()
        Handler.redirect_to = f"http://127.0.0.1:{port2}/admin"
        try:
            expect_refused(lambda: http_conn(port).request(
                "GET", base + "/redir"))
        finally:
            Handler.redirect_to = None
        assert_(all("/admin" not in h[1] for h in Handler.hits),
                f"redirect followed: {Handler.hits}")
    check("4 http redirect outside base not followed", c4)

    def c5():
        Handler.hits.clear()
        expect_refused(lambda: http_conn(port).request(
            "GET", base + "/../admin"))
        assert_(not Handler.hits, f"server hit: {Handler.hits}")
    check("5 http /api/../admin traversal refused", c5)

    def c6():
        Handler.hits.clear()
        expect_refused(lambda: http_conn(port).request(
            "GET", base + "/%2e%2e/admin"))
        assert_(not Handler.hits, f"server hit: {Handler.hits}")
    check("6 http encoded traversal refused", c6)

    def c7():
        Handler.hits.clear()
        expect_refused(lambda: http_conn(port, allow_private=False).request(
            "GET", base + "/thing"))
        assert_(not Handler.hits, f"server hit: {Handler.hits}")
    check("7 http private/loopback base refused without opt-in", c7)

    def c8():
        # Fake DNS: public name resolving to link-local metadata address.
        cfg = {"connectors": {"http": {
            "base_url": "https://public.example/api", "timeout_seconds": 5}}}
        conn = HTTPConnector(cfg, decisions=STORE)
        orig = connectors_mod.socket.getaddrinfo
        connectors_mod.socket.getaddrinfo = lambda *a, **k: [
            (2, 1, 6, "", ("169.254.169.254", 443))]
        try:
            expect_refused(lambda: conn.request(
                "GET", "https://public.example/api/thing"))
        finally:
            connectors_mod.socket.getaddrinfo = orig
    check("8 dns resolving to private/link-local refused pre-connect", c8)

    def c9():
        cfg = {"connectors": {"command": {"allowed_argv_prefix": ["echo"]}}}
        STORE.register("dec-legacy", "execute",
                       approval_target("command", argv=["echo", "hi"]))
        try:
            CommandConnector(cfg, decisions=STORE).run(
                ["echo", "hi"], decision_id="dec-legacy")
        except BlockedError as e:
            assert_("allowed_argv_sequences" in json.dumps(e.details),
                    f"blocked but wrong field: {e.details}")
            return
        raise AssertionError("legacy argv0-only allowlist ran the command")
    check("9 command legacy argv0-only = BLOCKED naming sequences field", c9)

    def c10():
        cfg = {"connectors": {"command": {
            "allowed_argv_prefix": ["echo"],
            "allowed_argv_sequences": [["echo", "hi"]]}}}
        conn = CommandConnector(cfg, decisions=STORE)
        STORE.register("dec-cmd", "execute",
                       approval_target("command", argv=["echo", "hi"]))
        out = conn.run(["echo", "hi"], decision_id="dec-cmd")
        assert_(out["exit_code"] == 0 and "hi" in out["stdout"], str(out))
        # replay of the consumed approval is refused
        expect_refused(lambda: conn.run(["echo", "hi"],
                                        decision_id="dec-cmd"))
        expect_refused(lambda: conn.run(["echo", "bye"],
                                        decision_id="dec-cmd"))
    check("10 command exact sequence runs, other args refused", c10)

    def c11():
        cfg = {"connectors": {"browser": {"endpoint": "https://example.com"}}}
        try:
            BrowserConnector(cfg, decisions=STORE).open(
                "https://example.com/")
        except BlockedError as e:
            assert_(e.details.get("implemented") is False, str(e.details))
            assert_(e.details.get("organ") == "browser", str(e.details))
            return
        raise AssertionError("browser open claimed success")
    check("11 browser socket honest BLOCKED implemented=False", c11)

    def c12():
        src = open(os.path.join(repo, "js/app-11.js"),
                   encoding="utf-8").read()
        assert_("mcpServers: {}" in src, "mcp seed not empty")
        assert_("none registered" in src, "mcp context not honest-empty")
    check("12 mcp seed empty + context says none registered", c12)

    def c13():
        Handler.hits.clear()
        Handler.redirect_to = f"http://127.0.0.1:{port2}/admin"
        cfg = {"connectors": {"daemon": {
            "endpoint": f"http://127.0.0.1:{port}/api",
            "env_var_token": "FAKE"}}}
        STORE.register("dec-daemon", "write", approval_target(
            "daemon", endpoint=f"http://127.0.0.1:{port}/api",
            path="redir", body_sha256=None))
        try:
            # daemon path must be plain relative; use redir segment
            expect_refused(lambda: DaemonConnector(
                cfg, secrets=Secrets(), decisions=STORE).call(
                "redir", decision_id="dec-daemon"))
        finally:
            Handler.redirect_to = None
        # approval must have passed and daemon POST reached loopback
        # (guards spurious pass from stale-approval refusal)
        assert_(any(h[1] == "/api/redir" for h in Handler.hits),
                f"daemon never reached server: {Handler.hits}")
        assert_(all("/admin" not in h[1] for h in Handler.hits),
                f"redirect followed: {Handler.hits}")
        assert_(all(h[2] is None for h in Handler.hits
                    if "/admin" in h[1]), "bearer token sent to redirect")
    check("13 daemon redirect not followed, token not replayed", c13)

    def c14():
        src = open(os.path.join(repo, "js/app-11.js"),
                   encoding="utf-8").read()
        assert_("mcpEnabled: true" not in src
                and "connectorsEnabled: true" not in src,
                "seed config claims mcp/connectors enabled, no organ exists")
    check("14 seed config does not claim mcp/connectors enabled", c14)

    def c15():
        # Honest blocked with zero config, every socket.
        expect_refused(lambda: HTTPConnector({"connectors": {"http": {}}})
                       .request("GET", "http://127.0.0.1/"),
                       kinds=(BlockedError,))
        expect_refused(lambda: CommandConnector(
            {"connectors": {"command": {}}}).run(["echo"]),
            kinds=(BlockedError,))
        expect_refused(lambda: BrowserConnector(
            {"connectors": {"browser": {}}}).open("https://example.com/"),
            kinds=(BlockedError,))
        expect_refused(lambda: DaemonConnector(
            {"connectors": {"daemon": {}}}).call("status"),
            kinds=(BlockedError,))
    check("15 zero-config all sockets BLOCKED naming field", c15)

    srv.shutdown(); srv2.shutdown()
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print(f"\nTOTAL: {passed} pass / {len(RESULTS) - passed} fail "
          f"/ {len(RESULTS)} total")
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
