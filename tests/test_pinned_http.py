"""DNS-pinning tests: resolve once, vet, dial only the vetted IP.

All DNS/sockets/TLS are monkeypatched; no network, no secrets. The
rebinding case is the point: a resolver whose second answer is private
must never be asked twice, and the private address must never be dialed.
"""
import io
import socket
import unittest
from unittest import mock

from idirector import pinned_http
from idirector.pinned_http import PinnedHTTPError, pinned_request
from idirector.connectors import HTTPConnector, DaemonConnector
from idirector.providers import BrainProvider
from idirector.errors import FailError


def _infos(*ips, port=443):
    out = []
    for ip in ips:
        if ":" in ip:
            out.append((socket.AF_INET6, socket.SOCK_STREAM, 6, "",
                        (ip, port, 0, 0)))
        else:
            out.append((socket.AF_INET, socket.SOCK_STREAM, 6, "",
                        (ip, port)))
    return out


class FakeSock:
    instances = []
    response = b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok"

    def __init__(self, family, _type):
        self.family = family
        self.connected_to = None
        self.sent = b""
        FakeSock.instances.append(self)

    def settimeout(self, _t):
        pass

    def connect(self, sockaddr):
        self.connected_to = sockaddr

    def sendall(self, data):
        self.sent += data

    def makefile(self, _mode):
        return io.BytesIO(FakeSock.response)

    def close(self):
        pass


class FakeContext:
    wrapped = []

    def set_alpn_protocols(self, _protos):
        pass

    def wrap_socket(self, sock, server_hostname=None):
        FakeContext.wrapped.append(server_hostname)
        return sock


class TestPinnedHTTP(unittest.TestCase):
    def setUp(self):
        FakeSock.instances = []
        FakeSock.response = (b"HTTP/1.1 200 OK\r\n"
                             b"Content-Length: 2\r\n\r\nok")
        FakeContext.wrapped = []

    def _run(self, url, answers, **kw):
        calls = {"n": 0}

        def fake_gai(host, port, type=0, proto=0):
            calls["n"] += 1
            return answers[min(calls["n"] - 1, len(answers) - 1)]

        with mock.patch.object(pinned_http.socket, "getaddrinfo", fake_gai), \
                mock.patch.object(pinned_http.socket, "socket", FakeSock), \
                mock.patch.object(pinned_http.ssl, "create_default_context",
                                  lambda: FakeContext()):
            result = pinned_request(kw.pop("method", "GET"), url,
                                    timeout=5.0, **kw)
        return result, calls["n"]

    def test_rebinding_second_answer_never_asked_or_dialed(self):
        # First (vetted) answer public; a re-resolution would get the
        # metadata address. Pinning must resolve exactly once.
        result, gai_calls = self._run(
            "https://provider.example/v1",
            [_infos("93.184.216.34"), _infos("169.254.169.254")],
            headers={"Authorization": "Bearer fixture"})
        self.assertEqual(gai_calls, 1)
        self.assertEqual(result.status, 200)
        self.assertEqual(FakeSock.instances[0].connected_to[0],
                         "93.184.216.34")
        # SNI/cert name and Host are the original hostname, not the IP.
        self.assertEqual(FakeContext.wrapped, ["provider.example"])
        self.assertIn(b"Host: provider.example\r\n",
                      FakeSock.instances[0].sent)

    def test_mixed_answer_refuses_and_authorize_not_called(self):
        authorized = []
        with self.assertRaises(PinnedHTTPError) as ctx:
            self._run("https://provider.example/v1",
                      [_infos("93.184.216.34", "127.0.0.1")],
                      authorize=lambda: authorized.append(True))
        self.assertEqual(ctx.exception.kind, "unsafe")
        self.assertEqual(authorized, [])
        self.assertEqual(FakeSock.instances, [])

    def test_non_public_forms_refused_under_public_policy(self):
        for ip in ("127.0.0.1", "10.0.0.5", "169.254.169.254",
                   "100.64.0.1", "::ffff:127.0.0.1", "2002:7f00:1::1",
                   "0.0.0.0", "224.0.0.1"):
            with self.subTest(ip=ip):
                FakeSock.instances = []
                with self.assertRaises(PinnedHTTPError):
                    self._run("https://provider.example/v1", [_infos(ip)])
                self.assertEqual(FakeSock.instances, [])

    def test_private_opt_in_and_loopback_and_private_only(self):
        result, _ = self._run("http://svc.local:8080/x",
                              [_infos("192.168.1.9", port=8080)],
                              policy="private")
        self.assertEqual(result.body, b"ok")
        self.assertIn(b"Host: svc.local:8080\r\n",
                      FakeSock.instances[0].sent)
        with self.assertRaises(PinnedHTTPError):
            self._run("http://svc.local/x",
                      [_infos("93.184.216.34", port=80)],
                      policy="private_only")
        result, _ = self._run("http://localhost:11434/api",
                              [_infos("127.0.0.1", port=11434)],
                              policy="loopback")
        self.assertEqual(result.status, 200)
        # localhost resolving off-loopback is refused, not dialed.
        with self.assertRaises(PinnedHTTPError):
            self._run("http://localhost:11434/api",
                      [_infos("192.168.1.9", port=11434)],
                      policy="loopback")

    def test_redirect_returned_never_followed(self):
        FakeSock.response = (b"HTTP/1.1 302 Found\r\n"
                             b"Location: http://169.254.169.254/\r\n"
                             b"Content-Length: 0\r\n\r\n")
        result, gai_calls = self._run(
            "https://provider.example/v1", [_infos("93.184.216.34")])
        self.assertEqual(result.status, 302)
        self.assertEqual(gai_calls, 1)
        self.assertEqual(len(FakeSock.instances), 1)

    def test_body_cap_and_caller_host_discarded(self):
        FakeSock.response = (b"HTTP/1.1 200 OK\r\n"
                             b"Content-Length: 100\r\n\r\n" + b"x" * 100)
        with self.assertRaises(PinnedHTTPError) as ctx:
            self._run("https://provider.example/v1",
                      [_infos("93.184.216.34")], max_body=10,
                      headers={"Host": "169.254.169.254"})
        self.assertEqual(ctx.exception.code, "response_too_large")
        self.assertIn(b"Host: provider.example\r\n",
                      FakeSock.instances[0].sent)
        self.assertNotIn(b"169.254", FakeSock.instances[0].sent)

    def test_userinfo_fragment_and_bad_timeout_refused(self):
        for url in ("https://user:pw@provider.example/",
                    "https://provider.example/#frag",
                    "ftp://provider.example/"):
            with self.subTest(url=url):
                with self.assertRaises(PinnedHTTPError):
                    self._run(url, [_infos("93.184.216.34")])
        with self.assertRaises(PinnedHTTPError):
            pinned_request("GET", "https://provider.example/",
                           timeout=float("inf"))


class TestConnectorProviderWiring(unittest.TestCase):
    def test_http_connector_uses_pinned_public_policy(self):
        seen = {}

        def fake_pinned(method, url, **kw):
            seen.update(method=method, url=url, **kw)
            kw["authorize"]()
            return pinned_http.PinnedResponse(200, [], b"{}")

        cfg = {"connectors": {"http": {
            "base_url": "https://svc.example/api", "timeout_seconds": 5}}}
        with mock.patch("idirector.connectors.pinned_request", fake_pinned):
            out = HTTPConnector(cfg).request(
                "GET", "https://svc.example/api/items")
        self.assertEqual(out, {"status": 200, "body": "{}"})
        self.assertEqual(seen["policy"], "public")
        self.assertEqual(seen["max_body"], 1_000_000)

    def test_http_connector_redirect_is_fail_not_followed(self):
        cfg = {"connectors": {"http": {
            "base_url": "https://svc.example/api", "timeout_seconds": 5,
            "allow_private_network": True}}}
        fake = lambda *a, **kw: pinned_http.PinnedResponse(
            302, [("Location", "http://127.0.0.1/")], b"")
        with mock.patch("idirector.connectors.pinned_request", fake):
            with self.assertRaises(FailError) as ctx:
                HTTPConnector(cfg).request(
                    "GET", "https://svc.example/api/items")
        self.assertEqual(ctx.exception.details.get("status"), 302)

    def test_daemon_loopback_policy_and_token_after_vet(self):
        seen = {}

        def fake_pinned(method, url, **kw):
            seen.update(url=url, **kw)
            self.assertNotIn("Authorization", kw["headers"])
            kw["authorize"]()
            self.assertEqual(kw["headers"]["Authorization"],
                             "Bearer fixture-token")
            return pinned_http.PinnedResponse(200, [], b"{}")

        class Secrets:
            def get_value(self, _name):
                return "fixture-token"

        class Decisions:
            def get_decision(self, _id):
                return {"status": "approved", "kind": "write",
                        "target": seen_target}

            def consume_decision(self, *_a):
                return True

        from idirector.connectors import approval_target, _body_sha256
        seen_target = approval_target(
            "daemon", endpoint="http://127.0.0.1:9000",
            path="status", body_sha256=_body_sha256(None))
        cfg = {"connectors": {"daemon": {
            "endpoint": "http://127.0.0.1:9000", "env_var_token": "TOK"}}}
        conn = DaemonConnector(cfg, secrets=Secrets(), decisions=Decisions())
        with mock.patch("idirector.connectors.pinned_request", fake_pinned):
            out = conn.call("status", decision_id="d1")
        self.assertEqual(out["status"], 200)
        self.assertEqual(seen["policy"], "loopback")

    def test_provider_http_public_plaintext_refused_no_dial(self):
        provider = BrainProvider(
            "http://provider.example", "m", "KEY", secrets=None)
        out = provider._http("http://provider.example/chat",
                             {"Authorization": "Bearer fixture"},
                             b"{}", 5.0)
        self.assertEqual(out["error"], "unsafe")
        self.assertIsNone(out["status"])

    def test_provider_private_opt_in_plaintext_private_only(self):
        seen = {}

        def fake_pinned(method, url, **kw):
            seen.update(kw)
            return pinned_http.PinnedResponse(200, [], b"{}")

        provider = BrainProvider(
            "http://192.168.1.9:11434", "m", "KEY", secrets=None,
            allow_private_network=True)
        with mock.patch("idirector.providers.pinned_request", fake_pinned):
            out = provider._http("http://192.168.1.9:11434/chat",
                                 {}, b"{}", 5.0)
        self.assertEqual(out["status"], 200)
        self.assertEqual(seen["policy"], "private_only")


if __name__ == "__main__":
    unittest.main()
