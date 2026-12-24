"""Leg B bench tests (fixture/mock only, no network, no real charge):
Open preview from verified bundle + tamper reject; checkout validation
plain verdicts before config; Stripe test-mode session request shape
via injected mock transport. Bench label: not live/buyer proof."""
import io, json, os, secrets, tempfile, threading, unittest
import urllib.parse, urllib.request, urllib.error, zipfile

from idirector.api import AppContext, make_server
from idirector.checkout import (StripeTestModeAdapter, validate_checkout_request)
from idirector.config import default_config, write_config
from idirector.errors import InvalidError


class LegBBase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        cfg = os.path.join(self.tmp.name, "config.json")
        write_config(cfg, default_config())
        # No checkout adapter injected and no env labels: checkout is
        # unconfigured, exactly the blocked live shape.
        self.ctx = AppContext(cfg, os.path.join(self.tmp.name, "t.db"),
            os.path.join(self.tmp.name, "bundles"), os.path.join(self.tmp.name, "open"),
            os.path.join(self.tmp.name, "web"), os.path.join(self.tmp.name, "auth.json"),
            director_bootstrap_code="test-bootstrap", license_secret="fixture-license-test")
        for d in (self.ctx.bundles_root, self.ctx.open_root, self.ctx.web_root):
            os.makedirs(d, exist_ok=True)
        self.httpd = make_server(self.ctx, "127.0.0.1", 0)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        sess = self.ctx.auth.create_session_with_csrf()
        self.H = {"Authorization": f"Bearer {sess['token']}",
                  "X-CSRF-Token": sess["csrf_token"]}

    def tearDown(self):
        for bid in list(self.ctx.bundles._open_servers):
            self.ctx.bundles.close_open(bid)
        self.httpd.shutdown(); self.httpd.server_close()
        self.ctx.db.close(); self.tmp.cleanup()

    def j(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data,
            headers={"Content-Type": "application/json", **(headers or {})},
            method=method)
        try:
            with urllib.request.urlopen(r, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode())

    def make_bundle(self, files):
        src = os.path.join(self.tmp.name, "src" + secrets.token_hex(3))
        os.makedirs(src)
        for n, c in files.items():
            p = os.path.join(src, n)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w") as fh:
                fh.write(c)
        s, b = self.j("POST", "/api/bundles",
                      {"project_id": "p1", "source_dir": src}, headers=self.H)
        assert s == 201, b
        return b["data"]["bundle_id"]

    def license(self):
        s, b = self.j("POST", "/api/license/activate",
                      {"key": self.ctx.license.issue_key("legb")}, headers=self.H)
        assert s == 200, b


class TestOpenPreview(LegBBase):
    def test_open_returns_preview_html_from_verified_bundle(self):
        bid = self.make_bundle({"index.html": "<h1>PREVIEW_MARKER</h1>"})
        self.license()
        s, b = self.j("POST", f"/api/bundles/{bid}/open", {}, headers=self.H)
        self.assertEqual(s, 200, b)
        self.assertIn("PREVIEW_MARKER", b["data"]["preview_html"])
        self.assertIn("preview ready", b["data"]["verdict"])
        self.assertTrue(b["data"]["run"]["ran"])

    def test_open_no_index_plain_note_not_silent(self):
        bid = self.make_bundle({"notes.txt": "hello"})
        self.license()
        s, b = self.j("POST", f"/api/bundles/{bid}/open", {}, headers=self.H)
        self.assertEqual(s, 200, b)
        self.assertIsNone(b["data"]["preview_html"])
        self.assertIn("no opening page to preview", b["data"]["preview_note"])

    def test_open_tampered_zip_rejected_no_preview(self):
        bid = self.make_bundle({"index.html": "<h1>OK</h1>"})
        self.license()
        zp = os.path.join(self.ctx.bundles_root, bid, "bundle.zip")
        with zipfile.ZipFile(zp) as z:
            items = {n: z.read(n) for n in z.namelist()}
        items["index.html"] = b"<h1>TAMPERED</h1>"
        with zipfile.ZipFile(zp, "w") as z:
            for n, d in items.items():
                z.writestr(n, d)
        s, b = self.j("POST", f"/api/bundles/{bid}/open", {}, headers=self.H)
        self.assertEqual(s, 400, b)
        self.assertNotIn("preview_html", json.dumps(b.get("data") or {}))
        self.assertNotIn("TAMPERED", json.dumps(b))


class TestCheckoutValidation(LegBBase):
    def test_empty_email_plain_verdict_before_config_block(self):
        s, b = self.j("POST", "/api/checkout/sessions",
                      {"email": "", "idempotency_key": "k-empty"})
        self.assertEqual(s, 400, b)
        self.assertIn("cannot be empty", b["error"]["message"])
        self.assertEqual(b["error"]["details"]["field"], "email")

    def test_invalid_email_plain_verdict_before_config_block(self):
        for bad in ("not-an-email", "a@b", "a b@example.com", "a@example"):
            s, b = self.j("POST", "/api/checkout/sessions",
                          {"email": bad, "idempotency_key": "k-" + bad})
            self.assertEqual(s, 400, (bad, b))
            self.assertIn("does not look complete", b["error"]["message"])

    def test_valid_email_unconfigured_is_blocked_not_charged(self):
        s, b = self.j("POST", "/api/checkout/sessions",
                      {"email": "buyer@example.com", "idempotency_key": "k-ok"})
        self.assertEqual(s, 409, b)  # blocked: labels absent, no session
        self.assertIn("not configured", b["error"]["message"])

    def test_validate_checkout_request_unit(self):
        validate_checkout_request("buyer@example.com", "k1")  # no raise
        with self.assertRaises(InvalidError):
            validate_checkout_request(None, "k1")
        with self.assertRaises(InvalidError):
            validate_checkout_request("buyer@example.com", None)


class TestStripeTestModeShape(unittest.TestCase):
    def test_session_request_shape_mock_transport(self):
        calls = []

        def transport(url, headers, body, timeout):
            calls.append((url, headers, body))
            return {"status": 200, "body": json.dumps({
                "id": "cs_test_legb123", "livemode": False, "status": "open",
                "payment_status": "unpaid",
                "url": "https://checkout.stripe.com/c/pay/cs_test_legb123",
                "amount_total": 2900, "currency": "usd"})}

        adapter = StripeTestModeAdapter(
            webhook_secret="whsec_fixture", secret_key="sk_test_fixture",
            price_id="price_fixture",
            success_url="https://getidirector.com/success",
            cancel_url="https://getidirector.com/cancel",
            transport=transport)
        sess = adapter.create_session("buyer@example.com", "idem-legb-1")
        self.assertEqual(sess["url"],
                         "https://checkout.stripe.com/c/pay/cs_test_legb123")
        self.assertFalse(sess["livemode"])
        self.assertEqual(len(calls), 1)
        url, headers, body = calls[0]
        self.assertEqual(url, "https://api.stripe.com/v1/checkout/sessions")
        self.assertEqual(headers["Idempotency-Key"], "idem-legb-1")
        self.assertEqual(headers["Content-Type"],
                         "application/x-www-form-urlencoded")
        form = dict(urllib.parse.parse_qsl(body.decode()))
        self.assertEqual(form["mode"], "payment")
        self.assertEqual(form["line_items[0][price]"], "price_fixture")
        self.assertEqual(form["line_items[0][quantity]"], "1")
        self.assertEqual(form["customer_email"], "buyer@example.com")
        self.assertEqual(form["success_url"], "https://getidirector.com/success")
        self.assertEqual(form["cancel_url"], "https://getidirector.com/cancel")

    def test_invalid_email_never_reaches_transport(self):
        calls = []
        adapter = StripeTestModeAdapter(
            webhook_secret="whsec_fixture", secret_key="sk_test_fixture",
            price_id="price_fixture",
            success_url="https://getidirector.com/success",
            cancel_url="https://getidirector.com/cancel",
            transport=lambda *a: calls.append(a) or {"status": 200, "body": "{}"})
        with self.assertRaises(InvalidError):
            adapter.create_session("", "idem-legb-2")
        self.assertEqual(calls, [])


if __name__ == "__main__":
    unittest.main()
