import hashlib
import io
import json
import os
import tempfile
import threading
import time
import unittest
import urllib.request
import urllib.error
import zipfile
from unittest import mock

from idirector.db import Database
from idirector.events import EventLog
from idirector.api import AppContext, make_server
from idirector.checkout import sign_webhook_payload
from idirector.config import default_config, write_config
from idirector.license import issue_license_key


class TestApiLicense(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        cfg_path = os.path.join(self.tmp.name, "config.json")
        write_config(cfg_path, default_config())
        self.ctx = AppContext(
            config_path=cfg_path,
            db_path=os.path.join(self.tmp.name, "test.db"),
            bundles_root=os.path.join(self.tmp.name, "bundles"),
            open_root=os.path.join(self.tmp.name, "open"),
            web_root=os.path.join(self.tmp.name, "web"),
            auth_path=os.path.join(self.tmp.name, "auth.json"),
            director_bootstrap_code="test-bootstrap", license_secret="fixture-license-test",
        )
        sess = self.ctx.auth.create_session_with_csrf()
        self.auth_headers = {"Authorization": f"Bearer {sess['token']}",
                             "X-CSRF-Token": sess["csrf_token"]}
        os.makedirs(self.ctx.bundles_root, exist_ok=True)
        os.makedirs(self.ctx.open_root, exist_ok=True)
        os.makedirs(self.ctx.web_root, exist_ok=True)
        self.httpd = make_server(self.ctx, "127.0.0.1", 0)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.ctx.db.close()
        self.tmp.cleanup()

    def _get(self, path):
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}",
                                     headers=self.auth_headers, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode("utf-8"))

    def _post(self, path, body):
        data = json.dumps(body).encode("utf-8")
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data,
                                     headers={"Content-Type": "application/json", **self.auth_headers}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode("utf-8"))

    def test_health(self):
        status, body = self._get("/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(body["data"]["status"], "ok")

    def test_state_envelope(self):
        status, body = self._get("/api/state")
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        self.assertIn("projects", body["data"])

    def test_project_create_requires_fields(self):
        status, body = self._post("/api/projects", {})
        self.assertEqual(status, 400)
        self.assertFalse(body["ok"])

    def test_project_create_and_augment(self):
        status, body = self._post("/api/projects", {"title": "T", "director_intent": "Build me a thing"})
        self.assertEqual(status, 201)
        pid = body["data"]["id"]
        status2, body2 = self._post(f"/api/projects/{pid}/augment", {})
        self.assertEqual(status2, 200)
        self.assertIn("augmented_spec", body2["data"])

    def test_license_state_demo(self):
        status, body = self._get("/api/license")
        self.assertEqual(status, 200)
        self.assertTrue(body["data"]["demo"])
        self.assertEqual(body["data"]["director_label"], "Director")

    def test_license_activate(self):
        key = self.ctx.license.issue_key("seed")
        status, body = self._post("/api/license/activate", {"key": key})
        self.assertEqual(status, 200)
        self.assertFalse(body["data"]["demo"])

    def test_license_activate_bad_key(self):
        status, body = self._post("/api/license/activate", {"key": "bogus"})
        self.assertEqual(status, 400)

    def test_unknown_route_404(self):
        status, body = self._get("/api/nope")
        self.assertEqual(status, 404)

    def test_events_endpoint(self):
        status, body = self._get("/api/events")
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])


# ---- BUY/Gate3 local-staging HTTP chain (bench only; closes no live rows).
# Fixture secrets live only in this process env. Checkout uses the explicit
# stripe_shaped bench twin; the fail-closed case uses the default stripe
# config with every checkout env label absent and asserts the HTTP error
# names ALL absent labels (regression: it once named only the first).
_CHECKOUT_ENV = ("IDIRECTOR_STRIPE_WEBHOOK_SECRET", "IDIRECTOR_LICENSE_SECRET",
                 "IDIRECTOR_STRIPE_SECRET_KEY", "IDIRECTOR_STRIPE_PRICE_ID")
_EXPECTED_MISSING = [
    "env.IDIRECTOR_STRIPE_WEBHOOK_SECRET",
    "env.IDIRECTOR_LICENSE_SECRET",
    "env.IDIRECTOR_STRIPE_SECRET_KEY",
    "env.IDIRECTOR_STRIPE_PRICE_ID",
    "checkout.success_url",
    "checkout.cancel_url",
]
_LIC = "fixture-license-local-staging"
_WH = "whsec_fixture_local_staging"


class _StagingServer:
    def __init__(self, tmp, config, env):
        cfg_path = os.path.join(tmp, "config.json")
        write_config(cfg_path, config)
        for sub in ("bundles", "open", "web"):
            os.makedirs(os.path.join(tmp, sub), exist_ok=True)
        with mock.patch.dict(os.environ, env, clear=False):
            for k in _CHECKOUT_ENV:
                if k not in env:
                    os.environ.pop(k, None)
            self.ctx = AppContext(
                config_path=cfg_path, db_path=os.path.join(tmp, "app.db"),
                bundles_root=os.path.join(tmp, "bundles"),
                open_root=os.path.join(tmp, "open"),
                web_root=os.path.join(tmp, "web"),
                auth_path=os.path.join(tmp, "auth.json"),
                director_bootstrap_code="fixture-bootstrap")
        self.httpd = make_server(self.ctx, "127.0.0.1", 0)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def close(self):
        self.httpd.shutdown(); self.httpd.server_close(); self.ctx.db.close()

    def req(self, method, path, body=None, headers=None, raw=None):
        data = raw if raw is not None else (
            json.dumps(body).encode() if body is not None else None)
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}",
                                     data=data, method=method, headers=headers or {})
        if data is not None and raw is None:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, r.read(), dict(r.headers)
        except urllib.error.HTTPError as e:
            return e.code, e.read(), dict(e.headers)

    def json(self, method, path, body=None, headers=None, raw=None):
        status, data, hdrs = self.req(method, path, body, headers, raw)
        return status, json.loads(data.decode()), hdrs


class TestCheckoutFailClosedNaming(unittest.TestCase):
    def test_checkout_and_webhook_name_every_absent_label(self):
        with tempfile.TemporaryDirectory() as tmp:
            srv = _StagingServer(tmp, default_config(), {})
            try:
                for path, kwargs in (
                        ("/api/checkout/sessions",
                         {"body": {"email": "b@example.test", "idempotency_key": "k1"}}),
                        ("/api/checkout/webhook",
                         {"raw": b"{}", "headers": {"Stripe-Signature": "t=1,v1=00"}})):
                    status, body, _ = srv.json("POST", path, **kwargs)
                    self.assertEqual(status, 409, body)
                    self.assertEqual(body["error"]["details"]["missing"],
                                     _EXPECTED_MISSING)
                    for label in _EXPECTED_MISSING:
                        self.assertNotIn(label, body["error"]["message"])
                    self.assertEqual(
                        body["error"]["message"],
                        "Checkout is not open yet — it is not configured "
                        "inside iDIRECTOR yet. Nothing was charged.")
            finally:
                srv.close()


class TestLocalStagingChain(unittest.TestCase):
    def test_demo_refused_paid_license_download_open_tamper(self):
        cfg = default_config()
        cfg["checkout"]["provider"] = "stripe_shaped"
        env = {"IDIRECTOR_LICENSE_SECRET": _LIC,
               "IDIRECTOR_STRIPE_WEBHOOK_SECRET": _WH}
        with tempfile.TemporaryDirectory() as tmp:
            srv = _StagingServer(tmp, cfg, env)
            try:
                status, body, _ = srv.json("GET", "/api/health")
                self.assertEqual((status, body["data"]["status"]), (200, "ok"))
                sess = srv.ctx.auth.create_session_with_csrf()
                auth = {"Authorization": f"Bearer {sess['token']}",
                        "X-CSRF-Token": sess["csrf_token"]}
                status, body, _ = srv.json(
                    "POST", "/api/projects",
                    {"title": "T", "director_intent": "page"}, auth)
                pid = body["data"]["id"]
                src = os.path.join(tmp, "src"); os.makedirs(src)
                with open(os.path.join(src, "index.html"), "w") as f:
                    f.write("<h1>delivered</h1>\n")
                status, body, _ = srv.json(
                    "POST", "/api/bundles",
                    {"project_id": pid, "source_dir": src,
                     "author_seat": "Operator", "verifier": "Assistant"}, auth)
                self.assertEqual(status, 201, body)
                bid = body["data"]["bundle_id"]

                status, body, _ = srv.json("GET", f"/api/bundles/{bid}/download",
                                           headers=auth)
                self.assertEqual(status, 409)  # demo refused

                status, body, _ = srv.json(
                    "POST", "/api/checkout/sessions",
                    {"email": "b@example.test", "idempotency_key": "k1"})
                self.assertEqual(status, 201, body)
                sid = body["data"]["id"]

                def webhook(eid, pay):
                    raw = json.dumps({
                        "id": eid, "type": "checkout.session.completed",
                        "data": {"object": {"id": sid, "payment_status": pay,
                                            "amount_total": 2900,
                                            "currency": "usd",
                                            "customer_email": "b@example.test"}}}).encode()
                    return srv.json("POST", "/api/checkout/webhook", raw=raw,
                                    headers={"Stripe-Signature":
                                             sign_webhook_payload(_WH, raw)})

                status, body, _ = webhook("evt_unpaid", "unpaid")
                self.assertFalse(body["data"]["license_issued"])
                status, body, _ = webhook("evt_paid", "paid")
                self.assertTrue(body["data"]["license_issued"])
                key = body["data"]["license_key"]
                status, body, _ = webhook("evt_paid", "paid")
                self.assertTrue(body["data"]["duplicate"])
                self.assertEqual(body["data"]["license_key"], key)

                # Perpetual contract: no expiry claim; legacy IDR and
                # tampered/malformed keys are refused with distinct errors.
                tampered = key[:-2] + "AA"
                for bad in ("IDR-AAAA-BBBB-CCCC-DDDD",
                            tampered, "bogus"):
                    status, _b, _h = srv.json("POST", "/api/license/activate",
                                              {"key": bad}, auth)
                    self.assertEqual(status, 400, bad)
                status, body, _ = srv.json("POST", "/api/license/activate",
                                           {"key": key}, auth)
                self.assertEqual(status, 200)
                self.assertTrue(body["data"]["licensed"])

                status, data, hdrs = srv.req("GET", f"/api/bundles/{bid}/download",
                                             headers=auth)
                self.assertEqual(status, 200)
                self.assertEqual(hdrs["X-Bundle-Sha256"],
                                 hashlib.sha256(data).hexdigest())
                with zipfile.ZipFile(io.BytesIO(data)) as zf:
                    manifest = json.loads(zf.read("manifest.json"))
                    for f in manifest["files"]:
                        blob = zf.read(f["path"])
                        self.assertEqual(len(blob), f["bytes"])
                        self.assertEqual(hashlib.sha256(blob).hexdigest(), f["sha256"])

                status, body, _ = srv.json("GET", f"/api/bundles/{bid}/open",
                                           headers=auth)
                self.assertEqual(status, 200, body)
                self.assertTrue(body["data"]["run"]["ran"])
                srv.ctx.bundles.close_open(bid)

                zip_path = os.path.join(srv.ctx.bundles_root, bid, "bundle.zip")
                with zipfile.ZipFile(zip_path) as zf:
                    members = {i.filename: zf.read(i.filename)
                               for i in zf.infolist()}
                members["index.html"] = b"tampered"
                with zipfile.ZipFile(zip_path, "w") as zf:
                    for name, blob in members.items():
                        zf.writestr(name, blob)
                status, _b, _h = srv.json("GET", f"/api/bundles/{bid}/download",
                                          headers=auth)
                self.assertEqual(status, 400)  # tamper rejected
            finally:
                srv.close()


if __name__ == "__main__":
    unittest.main()
