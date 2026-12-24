"""Bench tests: four staging slots status/BLOCKED + checkout socket
negatives. Fixture secrets only; nothing here is live/BUY proof."""
import base64
import json
import os
import tempfile
import time
import unittest

from idirector.api import AppContext
from idirector.checkout import (CheckoutService, StripeShapedAdapter,
                                make_adapter, sign_webhook_payload)
from idirector.config import default_config, write_config
from idirector.db import Database
from idirector.errors import BlockedError, InvalidError, UnsafeError
from idirector.events import EventLog
from idirector.license import LicenseService, validate_license_key
from idirector.secrets import FOUR_SLOTS, SecretManager, slot_status

LABELS = [f"env.{n}" for n in FOUR_SLOTS]
# Extra real-Stripe labels (not part of the four-slot denominator):
# isolated too so a filled app env cannot change these bench results.
EXTRA_LABELS = ("IDIRECTOR_STRIPE_SECRET_KEY", "IDIRECTOR_STRIPE_PRICE_ID")


class EnvIsolated(unittest.TestCase):
    def setUp(self):
        self.saved = {v: os.environ.pop(v, None)
                      for v in FOUR_SLOTS + EXTRA_LABELS}

    def tearDown(self):
        for v in FOUR_SLOTS + EXTRA_LABELS:
            os.environ.pop(v, None)
            if self.saved[v] is not None:
                os.environ[v] = self.saved[v]


class TestSlotStatus(EnvIsolated):
    def test_all_absent_blocked_exact_labels_no_values(self):
        out = slot_status()
        self.assertEqual(out["status"], "BLOCKED")
        self.assertEqual(out["missing"], LABELS)
        self.assertEqual((out["configured_count"], out["total"]), (0, 4))
        for label in LABELS:
            self.assertEqual(out["slots"][label]["status"], "BLOCKED")
            self.assertIsNone(out["slots"][label]["value"])

    def test_present_and_whitespace_and_no_value_leak(self):
        os.environ["IDIRECTOR_NVIDIA_API_KEY"] = "fixture-nvidia-value"
        os.environ["IDIRECTOR_GEMINI_API_KEY"] = "   "  # whitespace = absent
        out = SecretManager([]).slot_status()
        self.assertEqual(out["configured_count"], 1)
        self.assertNotIn("env.IDIRECTOR_NVIDIA_API_KEY", out["missing"])
        self.assertIn("env.IDIRECTOR_GEMINI_API_KEY", out["missing"])
        self.assertNotIn("fixture-nvidia-value", json.dumps(out))
        with self.assertRaises(BlockedError) as cm:
            SecretManager([]).get_value("IDIRECTOR_GEMINI_API_KEY")
        self.assertEqual(cm.exception.details["field"], "env.IDIRECTOR_GEMINI_API_KEY")
        d = SecretManager([]).describe("IDIRECTOR_NVIDIA_API_KEY")
        self.assertEqual((d["configured"], d["status"], d["value"]),
                         (True, "configured", None))


class TestApiSlotWiring(EnvIsolated):
    def _ctx(self, tmp):
        cfg = os.path.join(tmp, "config.json")
        write_config(cfg, default_config())
        return AppContext(cfg, os.path.join(tmp, "t.db"),
                          os.path.join(tmp, "bundles"), os.path.join(tmp, "open"),
                          os.path.join(tmp, "web"), os.path.join(tmp, "auth.json"))

    def test_no_slots_checkout_blocked_stripe_label(self):
        with tempfile.TemporaryDirectory() as tmp:
            ctx = self._ctx(tmp)
            try:
                self.assertIsNone(ctx.checkout)
                self.assertEqual(ctx.checkout_blocked_reason,
                                 "env.IDIRECTOR_STRIPE_WEBHOOK_SECRET")
                st = ctx.slot_status()
                self.assertEqual(st["missing"], LABELS)
                self.assertFalse(st["checkout_configured"])
                self.assertEqual(st["license"]["status"], "BLOCKED")
                self.assertEqual(st["license"]["source"], "absent")
            finally:
                ctx.db.close()

    def test_webhook_slot_only_still_blocked_license_label(self):
        os.environ["IDIRECTOR_STRIPE_WEBHOOK_SECRET"] = "fixture-wh"
        with tempfile.TemporaryDirectory() as tmp:
            ctx = self._ctx(tmp)
            try:
                self.assertIsNone(ctx.checkout)  # no ephemeral-key issuance
                self.assertEqual(ctx.checkout_blocked_reason,
                                 "env.IDIRECTOR_LICENSE_SECRET")
            finally:
                ctx.db.close()

    def test_both_checkout_slots_fixture_env_still_blocked_secret_key(self):
        # Default provider is the real Stripe test-mode socket: the two
        # four-slot checkout labels alone no longer build a (fake)
        # socket; it stays BLOCKED naming the next exact labels.
        os.environ["IDIRECTOR_STRIPE_WEBHOOK_SECRET"] = "fixture-wh"
        os.environ["IDIRECTOR_LICENSE_SECRET"] = "fixture-lic"
        with tempfile.TemporaryDirectory() as tmp:
            ctx = self._ctx(tmp)
            try:
                self.assertIsNone(ctx.checkout)
                st = ctx.slot_status()
                self.assertFalse(st["checkout_configured"])
                self.assertEqual(st["checkout_provider"], "stripe")
                self.assertEqual(st["checkout_blocked_reason"],
                                 "env.IDIRECTOR_STRIPE_SECRET_KEY")
                self.assertEqual(st["checkout_missing_labels"], [
                    "env.IDIRECTOR_STRIPE_SECRET_KEY",
                    "env.IDIRECTOR_STRIPE_PRICE_ID",
                    "checkout.success_url",
                    "checkout.cancel_url"])
                self.assertEqual(st["license"]["source"], "env")
                self.assertNotIn("fixture-wh", json.dumps(st))
                self.assertNotIn("fixture-lic", json.dumps(st))
            finally:
                ctx.db.close()


    def test_slots_status_route_requires_auth(self):
        import threading
        import urllib.error
        import urllib.request
        from idirector.api import make_server
        with tempfile.TemporaryDirectory() as tmp:
            ctx = self._ctx(tmp)
            os.makedirs(ctx.web_root, exist_ok=True)
            httpd = make_server(ctx, "127.0.0.1", 0)
            port = httpd.server_address[1]
            threading.Thread(target=httpd.serve_forever, daemon=True).start()
            try:
                url = f"http://127.0.0.1:{port}/api/slots/status"
                with self.assertRaises(urllib.error.HTTPError) as cm:
                    urllib.request.urlopen(url, timeout=5)
                self.assertEqual(cm.exception.code, 403)
                sess = ctx.auth.create_session_with_csrf()
                req = urllib.request.Request(
                    url, headers={"Authorization": f"Bearer {sess['token']}"})
                with urllib.request.urlopen(req, timeout=5) as resp:
                    body = json.loads(resp.read().decode())
                self.assertEqual(body["data"]["missing"], LABELS)
                self.assertEqual(body["data"]["status"], "BLOCKED")
            finally:
                httpd.shutdown(); httpd.server_close(); ctx.db.close()


class TestCheckoutSocket(EnvIsolated):
    def setUp(self):
        super().setUp()
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "t.db"))
        self.lic = LicenseService(self.db, EventLog(self.db),
                                  secret="fixture-license-secret")
        self.secret = "fixture-webhook-secret"
        self.store = os.path.join(self.tmp.name, "idem.sqlite3")

    def tearDown(self):
        self.db.close(); self.tmp.cleanup(); super().tearDown()

    def svc(self):
        return CheckoutService(StripeShapedAdapter(self.secret), self.lic,
                               store_path=self.store)

    @staticmethod
    def event(eid="evt_1", sid="cs_test_1", paid="paid", email="b@example.com"):
        obj = {"id": sid, "payment_status": paid,
               "amount_total": 2900, "currency": "usd"}
        if email:
            obj["customer_email"] = email
        return json.dumps({"id": eid, "type": "checkout.session.completed",
                           "data": {"object": obj}}).encode()

    def test_missing_webhook_secret_blocked_exact_label(self):
        for bad in (None, "", "   "):
            with self.assertRaises(BlockedError) as cm:
                make_adapter("stripe_shaped", bad)
            self.assertEqual(cm.exception.details["field"],
                             "env.IDIRECTOR_STRIPE_WEBHOOK_SECRET")

    def test_signature_negatives_and_rotation_multi_v1(self):
        svc = self.svc(); raw = self.event()
        good = sign_webhook_payload(self.secret, raw)
        t = good.split(",")[0]
        rotated = f"{t},v1={'0' * 64},{good.split(',', 1)[1]}"
        out = svc.handle_webhook(raw, rotated)  # any matching v1 wins
        self.assertTrue(out["license_issued"])
        for hdr, body in [(f"{t},v1={'0' * 64}", raw),          # wrong sig
                          (sign_webhook_payload(self.secret, raw,
                                                timestamp=int(time.time()) - 3600), raw),
                          (good, raw.replace(b"paid", b"paix")),  # tampered body
                          ("garbage", raw), (None, raw)]:
            with self.assertRaises(UnsafeError):
                svc.handle_webhook(body, hdr)

    def test_paid_missing_session_or_email_rejected_no_issue(self):
        svc = self.svc()
        for raw in (self.event(sid=None), self.event(email=None)):
            with self.assertRaises(InvalidError):
                svc.handle_webhook(raw, sign_webhook_payload(self.secret, raw))
        self.assertEqual(svc._issued_sessions, {})
        self.assertEqual(svc._seen_events, {})  # redelivery can succeed

    def test_create_session_idempotency_persists_restart(self):
        s1 = self.svc().create_session("b@example.com", "k1")
        svc2 = self.svc()  # restart on same store, fresh adapter
        s2 = svc2.create_session("b@example.com", "k1")
        self.assertEqual(s1["id"], s2["id"])
        self.assertTrue(s2["idempotent_replay"])
        with self.assertRaises(InvalidError):
            svc2.create_session("other@example.com", "k1")

    def test_webhook_replay_and_unpaid_then_paid_once(self):
        svc = self.svc()
        raw_u = self.event(eid="evt_u", paid="unpaid")
        out = svc.handle_webhook(raw_u, sign_webhook_payload(self.secret, raw_u))
        self.assertFalse(out["license_issued"])
        raw = self.event(eid="evt_p")
        out1 = svc.handle_webhook(raw, sign_webhook_payload(self.secret, raw))
        out2 = self.svc().handle_webhook(raw, sign_webhook_payload(self.secret, raw))
        self.assertTrue(out2["duplicate"])
        self.assertEqual(out1["license_key"], out2["license_key"])
        self.assertTrue(self.lic.validate(out1["license_key"]))


class TestLicenseRejection(EnvIsolated):
    def test_wrong_secret_perpetual_tampered_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            lic = LicenseService(db, EventLog(db), secret="fixture-a")
            key = lic.issue_key("seed")
            self.assertTrue(lic.validate(key))
            self.assertFalse(validate_license_key(key, "fixture-b"))
            self.assertFalse(validate_license_key(key, None))
            tampered = key[:-1] + ("0" if key[-1] != "0" else "1")
            self.assertFalse(lic.validate(tampered))
            payload = json.loads(base64.urlsafe_b64decode(
                key.split(".")[1] + "=="))
            self.assertEqual(payload["term"], "perpetual")
            self.assertNotIn("exp", payload)
            self.assertTrue(validate_license_key(
                key, lic._secret,
                now=int(time.time()) + 10 * 365 * 86400))
            with self.assertRaises(TypeError):
                lic.issue_key("seed", expires_at=int(time.time()) - 10)
            with self.assertRaises(InvalidError):
                lic.activate(tampered)
            self.assertTrue(lic.state()["demo"])
            db.close()

    def test_slot_status_env_vs_ephemeral(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            eph = LicenseService(db, EventLog(db))
            self.assertEqual(eph.slot_status()["status"], "BLOCKED")
            os.environ["IDIRECTOR_LICENSE_SECRET"] = "fixture-env-lic"
            env_lic = LicenseService(db, EventLog(db))
            st = env_lic.slot_status()
            self.assertEqual((st["configured"], st["status"], st["source"]),
                             (True, "configured", "env"))
            self.assertNotIn("fixture-env-lic", json.dumps(st))
            db.close()


if __name__ == "__main__":
    unittest.main()
