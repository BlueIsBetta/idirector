#!/usr/bin/env python3
"""Clara/Devon bench: adjacent urlopen sites routed through pinned_http.

Able to fail: every case asserts dialed IP / SNI / Host / socket count /
error shape, DNS and sockets and TLS are mocked (no network, fixture
keys only), and urllib.request.urlopen is patched to raise in every
case, so any surviving unpinned call fails loudly. The one real-socket
case is bundles.open_bundle against its own loopback preview server.

Run AFTER applying clara-devon-pinned-urlopen.patch to ./repo:
    python3 bench_clara_devon.py
Import note: this harness imports idirector.bundles / checkout /
checks / license_email / pinned_http from ./repo (that is the point:
it benches the patched modules). It makes no network call: DNS,
socket, and TLS are mocked except the loopback self-serve case.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import socket
import sys
import tempfile
import urllib.request
from contextlib import contextmanager
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.environ.get("IDIRECTOR_REPO", os.path.join(HERE, "repo"))
sys.path.insert(0, REPO)

from idirector import bundles as bundles_mod  # noqa: E402
from idirector import pinned_http  # noqa: E402
from idirector.checkout import StripeTestModeAdapter  # noqa: E402
from idirector.checks import CheckRunner  # noqa: E402
from idirector.errors import FailError, InvalidError  # noqa: E402
from idirector.license_email import LicenseEmailError, ResendLicenseMailer  # noqa: E402
from idirector.pinned_http import PinnedHTTPError, PinnedResponse  # noqa: E402

PUBLIC_IP = "93.184.216.34"
RESULTS: list[tuple[str, bool, str]] = []


def case(name):
    def deco(fn):
        try:
            fn()
        except BaseException as exc:  # a bench case must be able to fail
            RESULTS.append((name, False, f"{type(exc).__name__}: {exc}"))
        else:
            RESULTS.append((name, True, ""))
        return fn
    return deco


def infos(*ips, port=443):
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
    instances: list = []
    response: bytes = b""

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
    wrapped: list = []

    def set_alpn_protocols(self, _protos):
        pass

    def wrap_socket(self, sock, server_hostname=None):
        FakeContext.wrapped.append(server_hostname)
        return sock


def http_response(status, body=b"", extra_headers=()):
    reasons = {200: "OK", 302: "Found", 402: "Payment Required",
               404: "Not Found", 422: "Unprocessable Entity"}
    lines = [f"HTTP/1.1 {status} {reasons.get(status, 'X')}"]
    lines += [f"{k}: {v}" for k, v in extra_headers]
    lines.append(f"Content-Length: {len(body)}")
    return ("\r\n".join(lines) + "\r\n\r\n").encode() + body


@contextmanager
def mocked_net(answers, response):
    """Mock DNS/socket/TLS; urlopen raises if anything still calls it."""
    FakeSock.instances = []
    FakeSock.response = response
    FakeContext.wrapped = []
    calls = {"gai": 0}

    def fake_gai(host, port, type=0, proto=0):
        calls["gai"] += 1
        return answers[min(calls["gai"] - 1, len(answers) - 1)]

    def forbidden_urlopen(*a, **kw):
        raise AssertionError("urllib.request.urlopen called (unpinned)")

    with mock.patch.object(pinned_http.socket, "getaddrinfo", fake_gai), \
            mock.patch.object(pinned_http.socket, "socket", FakeSock), \
            mock.patch.object(pinned_http.ssl, "create_default_context",
                              lambda: FakeContext()), \
            mock.patch.object(urllib.request, "urlopen",
                              forbidden_urlopen):
        yield calls


# --- static: no unpinned call survives in the four modules -------------
for _rel in ("idirector/bundles.py", "idirector/checkout.py",
             "idirector/checks.py", "idirector/license_email.py"):
    def _static(rel=_rel):
        text = open(os.path.join(REPO, rel), encoding="utf-8").read()
        assert "urllib.request.urlopen" not in text, f"{rel} still urlopens"
        assert "urllib.request.Request" not in text, f"{rel} still Requests"
        assert "pinned_request" in text, f"{rel} does not use pinned_http"
    case(f"static no-urlopen + pinned wired: {_rel}")(_static)


def make_checkout(timeout=5.0):
    return StripeTestModeAdapter(
        "whsec_fixture", secret_key="sk_test_fixture",
        price_id="price_fixture",
        success_url="https://example.com/success",
        cancel_url="https://example.com/cancel",
        timeout_seconds=timeout)


# --- checkout (Stripe, bearer key, fixed https host) -------------------
@case("checkout success dials vetted IP, SNI/Host=api.stripe.com, gai once")
def _():
    body = json.dumps({
        "id": "cs_test_fixture", "url": "https://checkout.stripe.com/c/pay/x",
        "status": "open", "payment_status": "unpaid", "livemode": False,
        "amount_total": 1499, "currency": "usd"}).encode()
    with mocked_net([infos(PUBLIC_IP)], http_response(200, body)) as calls:
        sess = make_checkout().create_session("buyer@example.com", "idem-1")
    assert sess["id"] == "cs_test_fixture" and sess["livemode"] is False
    assert calls["gai"] == 1, calls
    assert FakeSock.instances[0].connected_to[0] == PUBLIC_IP
    assert FakeContext.wrapped == ["api.stripe.com"], FakeContext.wrapped
    sent = FakeSock.instances[0].sent
    assert b"Host: api.stripe.com\r\n" in sent
    assert b"Authorization: Bearer sk_test_fixture\r\n" in sent
    assert b"Idempotency-Key: idem-1\r\n" in sent


@case("checkout mixed DNS (public+metadata) refuses, no dial, no key echo")
def _():
    with mocked_net([infos(PUBLIC_IP, "169.254.169.254")],
                    http_response(200, b"{}")):
        try:
            make_checkout().create_session("buyer@example.com", "idem-2")
        except FailError as e:
            assert e.details.get("code") == "unsafe", e.details
            assert "sk_test_fixture" not in str(e.details)
        else:
            raise AssertionError("mixed DNS answer was not refused")
    assert FakeSock.instances == [], "socket dialed on unsafe DNS"


@case("checkout redirect 302 never followed, refused as http_302")
def _():
    resp = http_response(302, b"", [("Location", "http://169.254.169.254/")])
    with mocked_net([infos(PUBLIC_IP)], resp) as calls:
        try:
            make_checkout().create_session("buyer@example.com", "idem-3")
        except FailError as e:
            assert e.details.get("code") == "http_302", e.details
            assert e.details.get("retryable") is False
        else:
            raise AssertionError("redirect was followed or accepted")
    assert calls["gai"] == 1 and len(FakeSock.instances) == 1


@case("checkout HTTP 402 body/code preserved")
def _():
    body = json.dumps({"error": {"code": "fixture_declined",
                                 "type": "card_error",
                                 "message": "fixture"}}).encode()
    with mocked_net([infos(PUBLIC_IP)], http_response(402, body)):
        try:
            make_checkout().create_session("buyer@example.com", "idem-4")
        except FailError as e:
            assert e.details.get("code") == "fixture_declined", e.details
            assert e.details.get("status") == 402
        else:
            raise AssertionError("402 was not refused")


@case("checkout plain-http endpoint refused unsafe, no dial")
def _():
    with mocked_net([infos(PUBLIC_IP, port=80)],
                    http_response(200, b"{}")) as calls:
        out = make_checkout()._http("http://api.stripe.com/v1/x", {}, b"")
    assert out["error"] == "unsafe" and out["status"] is None, out
    assert calls["gai"] == 0 and FakeSock.instances == []


@case("checkout invalid timeout fails closed, no dial")
def _():
    with mocked_net([infos(PUBLIC_IP)], http_response(200, b"{}")):
        try:
            make_checkout(timeout=0).create_session(
                "buyer@example.com", "idem-5")
        except FailError as e:
            assert e.details.get("code") == "unsafe", e.details
        else:
            raise AssertionError("zero timeout was accepted")
    assert FakeSock.instances == []


# --- license_email (Resend, bearer key, fixed https host) --------------
def make_mailer():
    return ResendLicenseMailer(api_key="re_fixture_key", timeout_seconds=5.0)


@case("license_email success dials vetted IP, SNI/Host=api.resend.com")
def _():
    with mocked_net([infos(PUBLIC_IP)],
                    http_response(200, b'{"id":"re_fixture"}')) as calls:
        out = make_mailer().send_license_email(
            email="buyer@example.com", license_key="IDIR-FIXTURE",
            session_id="cs_test_fixture")
    assert out == {"sent": True, "provider": "resend", "status": 200}, out
    assert calls["gai"] == 1
    assert FakeSock.instances[0].connected_to[0] == PUBLIC_IP
    assert FakeContext.wrapped == ["api.resend.com"]
    sent = FakeSock.instances[0].sent
    assert b"Host: api.resend.com\r\n" in sent
    assert b"Authorization: Bearer re_fixture_key\r\n" in sent
    assert b"Idempotency-Key: license-cs_test_fixture\r\n" in sent


@case("license_email mixed DNS refuses, no dial, no key echo")
def _():
    with mocked_net([infos(PUBLIC_IP, "127.0.0.1")],
                    http_response(200, b"{}")):
        try:
            make_mailer().send_license_email(
                email="buyer@example.com", license_key="IDIR-FIXTURE",
                session_id="cs_test_fixture")
        except LicenseEmailError as e:
            assert "unsafe_destination" in str(e), e
            assert "re_fixture_key" not in str(e)
        else:
            raise AssertionError("mixed DNS answer was not refused")
    assert FakeSock.instances == []


@case("license_email redirect 302 never followed, refused status 302")
def _():
    resp = http_response(302, b"", [("Location", "http://127.0.0.1/")])
    with mocked_net([infos(PUBLIC_IP)], resp) as calls:
        try:
            make_mailer().send_license_email(
                email="buyer@example.com", license_key="IDIR-FIXTURE",
                session_id="cs_test_fixture")
        except LicenseEmailError as e:
            assert "status 302" in str(e), e
        else:
            raise AssertionError("redirect was followed or accepted")
    assert calls["gai"] == 1 and len(FakeSock.instances) == 1


@case("license_email HTTP 422 refused status 422 (old shape)")
def _():
    with mocked_net([infos(PUBLIC_IP)], http_response(422, b"{}")):
        try:
            make_mailer().send_license_email(
                email="buyer@example.com", license_key="IDIR-FIXTURE",
                session_id="cs_test_fixture")
        except LicenseEmailError as e:
            assert "status 422" in str(e), e
        else:
            raise AssertionError("422 was accepted as sent")


# --- checks http_get -----------------------------------------------------
def http_def(url, expected=200, needle="ok", **params):
    p = {"url": url, "expected_status": expected,
         "expected_body_contains": needle}
    p.update(params)
    return {"id": "H-BENCH", "title": "health", "kind": "http_get",
            "required": True, "owner": "Devon", "verifier": "Clara",
            "timeout_seconds": 5, "parameters": p}


@case("checks public https PASS, gai once, SNI/Host=original")
def _():
    with mocked_net([infos(PUBLIC_IP)], http_response(200, b"ok")) as calls:
        r = CheckRunner().run(
            http_def("https://health.example/api/health"), {})
    assert r["status"] == "PASS", r
    assert calls["gai"] == 1
    assert FakeSock.instances[0].connected_to[0] == PUBLIC_IP
    assert FakeContext.wrapped == ["health.example"]
    assert b"Host: health.example\r\n" in FakeSock.instances[0].sent


@case("checks rebinding mixed answer FAILs, no dial")
def _():
    with mocked_net([infos(PUBLIC_IP, "127.0.0.1")],
                    http_response(200, b"ok")):
        r = CheckRunner().run(
            http_def("https://health.example/api/health"), {})
    assert r["status"] == "FAIL", r
    assert r["details"].get("code") == "unsafe_destination", r["details"]
    assert FakeSock.instances == []


@case("checks private answer under public policy FAILs, no dial")
def _():
    with mocked_net([infos("192.168.1.9")], http_response(200, b"ok")):
        r = CheckRunner().run(
            http_def("https://health.example/api/health"), {})
    assert r["status"] == "FAIL" and FakeSock.instances == [], r


@case("checks loopback without allow_localhost BLOCKED, no resolve/dial")
def _():
    with mocked_net([infos("127.0.0.1", port=9)],
                    http_response(200, b"ok")) as calls:
        r = CheckRunner().run(http_def("http://127.0.0.1:9/api/health"), {})
    assert r["status"] == "BLOCKED", r
    assert calls["gai"] == 0 and FakeSock.instances == []


@case("checks allow_localhost localhost->127 PASSes loopback policy")
def _():
    with mocked_net([infos("127.0.0.1", port=8080)],
                    http_response(200, b"ok")):
        r = CheckRunner().run(
            http_def("http://localhost:8080/health", allow_localhost=True),
            {})
    assert r["status"] == "PASS", r
    assert FakeSock.instances[0].connected_to[0] == "127.0.0.1"
    assert FakeContext.wrapped == []  # plain http, no TLS
    assert b"Host: localhost:8080\r\n" in FakeSock.instances[0].sent


@case("checks allow_localhost localhost->LAN FAILs, no dial")
def _():
    with mocked_net([infos("192.168.1.9", port=8080)],
                    http_response(200, b"ok")):
        r = CheckRunner().run(
            http_def("http://localhost:8080/health", allow_localhost=True),
            {})
    assert r["status"] == "FAIL" and FakeSock.instances == [], r


@case("checks redirect 302 judged as 302, never followed")
def _():
    resp = http_response(302, b"ok", [("Location", "https://health.example/")])
    with mocked_net([infos(PUBLIC_IP)], resp) as calls:
        r = CheckRunner().run(
            http_def("https://health.example/api/health"), {})
    assert r["status"] == "FAIL" and r["details"]["status"] == 302, r
    assert calls["gai"] == 1 and len(FakeSock.instances) == 1


@case("checks expected 404 with needle PASSes (HTTPError-era semantics)")
def _():
    with mocked_net([infos(PUBLIC_IP)], http_response(404, b"missing ok")):
        r = CheckRunner().run(
            http_def("https://health.example/api/health", expected=404), {})
    assert r["status"] == "PASS", r


@case("checks needle past first 8192 bytes still FAILs (slice preserved)")
def _():
    body = b"x" * 9000 + b"ok"
    with mocked_net([infos(PUBLIC_IP)], http_response(200, body)):
        r = CheckRunner().run(
            http_def("https://health.example/api/health"), {})
    assert r["status"] == "FAIL", r["details"]
    assert r["details"]["body_contains_expected"] is False


@case("checks body over 1MB cap FAILs response_too_large")
def _():
    body = b"ok" + b"x" * 1_000_000
    with mocked_net([infos(PUBLIC_IP)], http_response(200, body)):
        r = CheckRunner().run(
            http_def("https://health.example/api/health"), {})
    assert r["status"] == "FAIL", r["details"]
    assert r["details"].get("code") == "response_too_large", r["details"]


@case("checks allow_private_network LAN endpoint PASSes private policy")
def _():
    with mocked_net([infos("192.168.1.9", port=8080)],
                    http_response(200, b"ok")):
        r = CheckRunner().run(
            http_def("http://svc.local:8080/health",
                     allow_private_network=True), {})
    assert r["status"] == "PASS", r
    assert FakeSock.instances[0].connected_to[0] == "192.168.1.9"


@case("checks allow_private_network plaintext rebound to public FAILs")
def _():
    with mocked_net([infos(PUBLIC_IP, port=8080)],
                    http_response(200, b"ok")):
        r = CheckRunner().run(
            http_def("http://svc.local:8080/health",
                     allow_private_network=True), {})
    assert r["status"] == "FAIL" and FakeSock.instances == [], r


@case("checks same LAN endpoint without opt-in FAILs, no dial")
def _():
    with mocked_net([infos("192.168.1.9", port=8080)],
                    http_response(200, b"ok")):
        r = CheckRunner().run(http_def("http://svc.local:8080/health"), {})
    assert r["status"] == "FAIL" and FakeSock.instances == [], r


# --- bundles open_bundle (self-served loopback preview) ------------------
class FakeDB:
    def __init__(self):
        self.deliveries = {}

    def save_delivery(self, d):
        self.deliveries[d["id"]] = d

    def get_delivery(self, bid):
        return self.deliveries[bid]


class FakeEvents:
    def record(self, *a, **kw):
        pass


class FakeLicense:
    def require_licensed(self):
        pass


def make_bundle(tmp, index_html="<h1>ok</h1>"):
    src = os.path.join(tmp, "src")
    os.makedirs(src)
    with open(os.path.join(src, "index.html"), "w", encoding="utf-8") as fh:
        fh.write(index_html)
    svc = bundles_mod.BundleService(
        FakeDB(), FakeEvents(), os.path.join(tmp, "bundles"), FakeLicense())
    made = svc.create_bundle("proj", "task", "Clara", "Devon", src)
    return svc, made["bundle_id"], index_html


@case("bundles open serves via pinned loopback, urlopen forbidden")
def _():
    with tempfile.TemporaryDirectory() as tmp:
        svc, bid, index_html = make_bundle(tmp)
        def forbidden(*a, **kw):
            raise AssertionError("urllib.request.urlopen called (unpinned)")
        try:
            with mock.patch.object(urllib.request, "urlopen", forbidden):
                out = svc.open_bundle(bid, os.path.join(tmp, "open"))
        finally:
            svc.close_open(bid)
    run = out["run"]
    assert run["mode"] == "served_http" and run["ran"] is True, run
    assert run["http_status"] == 200, run
    assert run["served_bytes"] == len(index_html.encode()), run
    assert run["served_sha256"] == hashlib.sha256(
        index_html.encode()).hexdigest(), run
    assert "ok" in (out["preview_html"] or "")


@case("bundles pinned failure fail-closed, loopback policy + index cap")
def _():
    seen = {}

    def fake_pinned(method, url, **kw):
        seen.update(method=method, url=url, **kw)
        raise PinnedHTTPError("destination unreachable", kind="fail",
                              code="connect", field=kw.get("field"))

    with tempfile.TemporaryDirectory() as tmp:
        svc, bid, index_html = make_bundle(tmp)
        try:
            with mock.patch.object(bundles_mod, "pinned_request",
                                   fake_pinned):
                try:
                    svc.open_bundle(bid, os.path.join(tmp, "open"))
                except InvalidError as e:
                    assert "did not answer safely (connect)" in e.message, e
                else:
                    raise AssertionError("pinned failure was not fail-closed")
        finally:
            svc.close_open(bid)
    assert seen["method"] == "GET" and seen["policy"] == "loopback", seen
    assert seen["timeout"] == 5, seen
    assert seen["max_body"] == len(index_html.encode()), seen
    assert seen["url"].startswith("http://127.0.0.1:"), seen


@case("bundles non-200 (redirect) refused, never ran=True")
def _():
    fake = lambda *a, **kw: PinnedResponse(  # noqa: E731
        302, [("Location", "http://169.254.169.254/")], b"")
    with tempfile.TemporaryDirectory() as tmp:
        svc, bid, _html = make_bundle(tmp)
        try:
            with mock.patch.object(bundles_mod, "pinned_request", fake):
                try:
                    svc.open_bundle(bid, os.path.join(tmp, "open"))
                except InvalidError as e:
                    assert "HTTP 302" in e.message, e
                else:
                    raise AssertionError("302 preview was accepted")
        finally:
            svc.close_open(bid)


def main():
    passed = sum(1 for _n, ok, _d in RESULTS if ok)
    for name, ok, detail in RESULTS:
        print(f"{'PASS' if ok else 'FAIL'}  {name}"
              + (f"  -- {detail}" if detail else ""))
    print(f"\n{passed}/{len(RESULTS)} passed, "
          f"{len(RESULTS) - passed} failed")
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
