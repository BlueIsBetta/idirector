"""Bench tests: real Stripe test-mode checkout socket (fixture values +
injected transport only; NO network, NO real charge, not BUY proof).
Missing labels fail closed BLOCKED naming exact labels; a live key is
refused before any transport call; stripe_shaped/stub stay swappable."""
import json
import os
import tempfile
import unittest
import urllib.parse

from idirector.api import AppContext
from idirector.checkout import (CheckoutService, StripeShapedAdapter,
                                StripeTestModeAdapter, StubAdapter,
                                checkout_missing_labels, make_adapter,
                                sign_webhook_payload)
from idirector.config import default_config, write_config
from idirector.db import Database
from idirector.errors import BlockedError, FailError, InvalidError
from idirector.events import EventLog
from idirector.license import LicenseService

ENV_LABELS = ("IDIRECTOR_NVIDIA_API_KEY", "IDIRECTOR_GEMINI_API_KEY",
              "IDIRECTOR_STRIPE_WEBHOOK_SECRET", "IDIRECTOR_LICENSE_SECRET",
              "IDIRECTOR_STRIPE_SECRET_KEY", "IDIRECTOR_STRIPE_PRICE_ID")
ALL_MISSING = ["env.IDIRECTOR_STRIPE_WEBHOOK_SECRET",
               "env.IDIRECTOR_LICENSE_SECRET",
               "env.IDIRECTOR_STRIPE_SECRET_KEY",
               "env.IDIRECTOR_STRIPE_PRICE_ID",
               "checkout.success_url", "checkout.cancel_url"]
FIXTURE = dict(webhook_secret="whsec_fixture",
               secret_key="sk_test_fixture",
               price_id="price_fixture",
               success_url="https://example.com/ok",
               cancel_url="https://example.com/cancel")


def ok_transport(calls, payload=None, status=200):
    def transport(url, headers, body, timeout):
        calls.append({"url": url, "headers": dict(headers),
                      "body": body, "timeout": timeout})
        data = payload if payload is not None else {
            "id": "cs_test_fixture123", "object": "checkout.session",
            "url": "https://checkout.stripe.com/c/pay/cs_test_fixture123",
            "status": "open", "payment_status": "unpaid", "livemode": False,
            "amount_total": 2900, "currency": "usd"}
        return {"status": status,
                "body": data if isinstance(data, str) else json.dumps(data)}
    return transport


class EnvIsolated(unittest.TestCase):
    def setUp(self):
        self.saved = {v: os.environ.pop(v, None) for v in ENV_LABELS}

    def tearDown(self):
        for v in ENV_LABELS:
            os.environ.pop(v, None)
            if self.saved[v] is not None:
                os.environ[v] = self.saved[v]


class TestMissingLabelsFailClosed(EnvIsolated):
    def test_all_missing_blocked_exact_labels_no_transport(self):
        calls = []
        with self.assertRaises(BlockedError) as cm:
            make_adapter("stripe", None, transport=ok_transport(calls))
        self.assertEqual(cm.exception.details["field"], ALL_MISSING[0])
        # Adapter-level missing excludes the license label (service-level).
        self.assertEqual(cm.exception.details["missing"],
                         [m for m in ALL_MISSING
                          if m != "env.IDIRECTOR_LICENSE_SECRET"])
        self.assertEqual(cm.exception.details["status"], "BLOCKED")
        self.assertEqual(calls, [])  # no network without keys

    def test_each_missing_label_named(self):
        cases = [("webhook_secret", "env.IDIRECTOR_STRIPE_WEBHOOK_SECRET"),
                 ("secret_key", "env.IDIRECTOR_STRIPE_SECRET_KEY"),
                 ("price_id", "env.IDIRECTOR_STRIPE_PRICE_ID"),
                 ("success_url", "checkout.success_url"),
                 ("cancel_url", "checkout.cancel_url")]
        for key, label in cases:
            for bad in (None, "", "   "):
                kwargs = dict(FIXTURE, **{key: bad})
                with self.assertRaises(BlockedError) as cm:
                    StripeTestModeAdapter(transport=ok_transport([]), **kwargs)
                self.assertEqual(cm.exception.details["missing"], [label])

    def test_checkout_missing_labels_helper_order_and_shaped(self):
        cfg = default_config()["checkout"]
        self.assertEqual(checkout_missing_labels(cfg, environ={},
                                                 license_configured=False),
                         ALL_MISSING)
        env = {"IDIRECTOR_STRIPE_WEBHOOK_SECRET": "whsec_fixture",
               "IDIRECTOR_STRIPE_SECRET_KEY": "sk_test_fixture",
               "IDIRECTOR_STRIPE_PRICE_ID": "price_fixture"}
        self.assertEqual(checkout_missing_labels(cfg, environ=env),
                         ["checkout.success_url", "checkout.cancel_url"])
        shaped = dict(cfg, provider="stripe_shaped")
        self.assertEqual(checkout_missing_labels(shaped, environ={}),
                         ["env.IDIRECTOR_STRIPE_WEBHOOK_SECRET"])

    def test_live_key_and_bad_formats_refused_no_transport(self):
        calls = []
        cases = [(dict(secret_key="sk_live_fixture"),
                  "env.IDIRECTOR_STRIPE_SECRET_KEY", "test_mode_key_required"),
                 (dict(secret_key="rk_live_fixture"),
                  "env.IDIRECTOR_STRIPE_SECRET_KEY", "test_mode_key_required"),
                 (dict(secret_key="not-a-key"),
                  "env.IDIRECTOR_STRIPE_SECRET_KEY", "test_mode_key_required"),
                 (dict(price_id="prod_fixture"),
                  "env.IDIRECTOR_STRIPE_PRICE_ID", "price_id_format"),
                 (dict(webhook_secret="fixture-wh"),
                  "env.IDIRECTOR_STRIPE_WEBHOOK_SECRET", "webhook_secret_format"),
                 (dict(success_url="http://example.com/ok"),
                  "checkout.success_url", "return_url_format"),
                 (dict(cancel_url="not a url"),
                  "checkout.cancel_url", "return_url_format")]
        for override, label, reason in cases:
            with self.assertRaises(BlockedError) as cm:
                StripeTestModeAdapter(transport=ok_transport(calls),
                                      **dict(FIXTURE, **override))
            self.assertEqual(cm.exception.details["field"], label)
            self.assertEqual(cm.exception.details["reason"], reason)
            self.assertNotIn("fixture", json.dumps(cm.exception.details)
                             .replace(label, ""))
        self.assertEqual(calls, [])
        # rk_test_ restricted test key and http://localhost are allowed.
        StripeTestModeAdapter(transport=ok_transport([]),
                              **dict(FIXTURE, secret_key="rk_test_fixture",
                                     success_url="http://localhost:8000/ok"))


class TestCreateSessionBenchTransport(EnvIsolated):
    def adapter(self, calls, **kw):
        return StripeTestModeAdapter(transport=ok_transport(calls, **kw),
                                     **FIXTURE)

    def test_create_session_request_shape_and_normalized_result(self):
        calls = []
        sess = self.adapter(calls).create_session("b@example.com", "k1")
        self.assertEqual(sess, {
            "id": "cs_test_fixture123",
            "url": "https://checkout.stripe.com/c/pay/cs_test_fixture123",
            "status": "open", "payment_status": "unpaid",
            "provider": "stripe", "livemode": False,
            "amount_total": 2900, "currency": "usd",
            "email": "b@example.com", "idempotent_replay": False})
        self.assertEqual(len(calls), 1)
        call = calls[0]
        self.assertEqual(call["url"],
                         "https://api.stripe.com/v1/checkout/sessions")
        self.assertEqual(call["headers"]["Authorization"],
                         "Bearer sk_test_fixture")
        self.assertEqual(call["headers"]["Content-Type"],
                         "application/x-www-form-urlencoded")
        self.assertEqual(call["headers"]["Idempotency-Key"], "k1")
        form = urllib.parse.parse_qs(call["body"].decode())
        self.assertEqual(form, {
            "mode": ["payment"],
            "line_items[0][price]": ["price_fixture"],
            "line_items[0][quantity]": ["1"],
            "customer_email": ["b@example.com"],
            "success_url": ["https://example.com/ok"],
            "cancel_url": ["https://example.com/cancel"]})
        self.assertNotIn("sk_test_fixture", json.dumps(sess))
        self.assertNotIn("sk_test_fixture", repr(self.adapter([])))

    def test_idempotent_replay_no_second_transport(self):
        calls = []
        adapter = self.adapter(calls)
        s1 = adapter.create_session("b@example.com", "k1")
        s2 = adapter.create_session("b@example.com", "k1")
        self.assertEqual(s1["id"], s2["id"])
        self.assertTrue(s2["idempotent_replay"])
        self.assertEqual(len(calls), 1)
        with self.assertRaises(InvalidError):
            adapter.create_session("other@example.com", "k1")
        with self.assertRaises(InvalidError):
            adapter.create_session("not-an-email", "k2")
        self.assertEqual(len(calls), 1)

    def test_http_error_fail_no_secret_leak_retry_not_cached(self):
        calls = []
        state = {"fail": True}

        def transport(url, headers, body, timeout):
            calls.append(1)
            if state["fail"]:
                return {"status": 402, "body": json.dumps({"error": {
                    "code": "card_declined", "type": "card_error",
                    "message": "declined for sk_test_fixture"}})}
            return ok_transport([])(url, headers, body, timeout)

        adapter = StripeTestModeAdapter(transport=transport, **FIXTURE)
        with self.assertRaises(FailError) as cm:
            adapter.create_session("b@example.com", "k1")
        self.assertEqual(cm.exception.details["code"], "card_declined")
        self.assertEqual(cm.exception.details["status"], 402)
        self.assertNotIn("sk_test_fixture",
                         json.dumps(cm.exception.to_dict()))
        state["fail"] = False
        sess = adapter.create_session("b@example.com", "k1")  # retry works
        self.assertEqual(sess["id"], "cs_test_fixture123")
        self.assertEqual(len(calls), 2)

    def test_network_and_transport_errors_fail_retryable(self):
        for transport in (
                lambda *a: {"status": None, "body": "", "error": "network",
                            "reason": "fixture"},
                lambda *a: (_ for _ in ()).throw(OSError("fixture"))):
            adapter = StripeTestModeAdapter(transport=transport, **FIXTURE)
            with self.assertRaises(FailError) as cm:
                adapter.create_session("b@example.com", "k1")
            self.assertTrue(cm.exception.details["retryable"])

    def test_live_or_malformed_session_response_rejected(self):
        base = {"id": "cs_test_fixture123",
                "url": "https://checkout.stripe.com/c/pay/x",
                "status": "open", "payment_status": "unpaid",
                "livemode": False, "amount_total": 2900, "currency": "usd"}
        cases = [(dict(base, livemode=True), "not_test_mode"),
                 (dict(base, id="cs_live_fixture"), "not_test_mode"),
                 ({k: v for k, v in base.items() if k != "livemode"},
                  "not_test_mode"),
                 (dict(base, url="https://example.com/pay"),
                  "missing_checkout_url"),
                 (dict(base, url=None), "missing_checkout_url"),
                 ("not json", "invalid_json")]
        for payload, code in cases:
            adapter = self.adapter([], payload=payload)
            with self.assertRaises(FailError) as cm:
                adapter.create_session("b@example.com", "k1")
            self.assertEqual(cm.exception.details["code"], code)


class TestWebhookAndSwap(EnvIsolated):
    def test_paid_webhook_issues_license_once_via_real_adapter(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            lic = LicenseService(db, EventLog(db), secret="fixture-lic")
            svc = CheckoutService(
                StripeTestModeAdapter(transport=ok_transport([]), **FIXTURE),
                lic, store_path=os.path.join(tmp, "idem.sqlite3"))
            raw = json.dumps({
                "id": "evt_fixture", "type": "checkout.session.completed",
                "data": {"object": {"id": "cs_test_fixture123",
                                    "payment_status": "paid",
                                    "amount_total": 2900, "currency": "usd",
                                    "customer_email": "b@example.com"}}}).encode()
            sig = sign_webhook_payload(FIXTURE["webhook_secret"], raw)
            out1 = svc.handle_webhook(raw, sig)
            out2 = svc.handle_webhook(raw, sig)
            self.assertTrue(out1["license_issued"])
            self.assertTrue(out2["duplicate"])
            self.assertEqual(out1["license_key"], out2["license_key"])
            db.close()

    def test_stripe_shaped_and_stub_still_swappable(self):
        shaped = make_adapter("stripe_shaped", "fixture-wh")
        self.assertIsInstance(shaped, StripeShapedAdapter)
        sess = shaped.create_session("b@example.com", "k1")
        self.assertEqual(sess["provider"], "stripe_shaped")
        self.assertTrue(sess["url"].startswith("staging://checkout/"))
        stub = make_adapter("stub", "fixture")
        self.assertIsInstance(stub, StubAdapter)
        self.assertEqual(stub.create_session("b@example.com", "k1")["provider"],
                         "stub")
        with self.assertRaises(BlockedError) as cm:
            make_adapter("nope", "fixture")
        self.assertEqual(cm.exception.details["field"], "checkout.provider")


class TestApiWiring(EnvIsolated):
    def _ctx(self, tmp, cfg=None, transport=None):
        path = os.path.join(tmp, "config.json")
        write_config(path, cfg or default_config())
        return AppContext(path, os.path.join(tmp, "t.db"),
                          os.path.join(tmp, "bundles"),
                          os.path.join(tmp, "open"),
                          os.path.join(tmp, "web"),
                          os.path.join(tmp, "auth.json"),
                          checkout_transport=transport)

    def test_default_config_labels_only(self):
        co = default_config()["checkout"]
        self.assertEqual(co, {
            "provider": "stripe",
            "webhook_secret_env": "IDIRECTOR_STRIPE_WEBHOOK_SECRET",
            "license_secret_env": "IDIRECTOR_LICENSE_SECRET",
            "secret_key_env": "IDIRECTOR_STRIPE_SECRET_KEY",
            "price_id_env": "IDIRECTOR_STRIPE_PRICE_ID",
            "success_url": None, "cancel_url": None,
            "resend_api_key_env": "IDIRECTOR_RESEND_API_KEY",
            "license_email_from": "iDIRECTOR <licenses@getidirector.com>"})

    def test_no_env_blocked_all_labels_no_transport(self):
        calls = []
        with tempfile.TemporaryDirectory() as tmp:
            ctx = self._ctx(tmp, transport=ok_transport(calls))
            try:
                self.assertIsNone(ctx.checkout)
                self.assertEqual(ctx.checkout_blocked_reason, ALL_MISSING[0])
                self.assertEqual(ctx.checkout_missing_labels, ALL_MISSING)
                st = ctx.slot_status()
                self.assertEqual(st["checkout_missing_labels"], ALL_MISSING)
                self.assertEqual(st["checkout_provider"], "stripe")
                self.assertEqual(calls, [])
            finally:
                ctx.db.close()

    def test_full_fixture_env_builds_socket_bench_transport(self):
        os.environ["IDIRECTOR_STRIPE_WEBHOOK_SECRET"] = "whsec_fixture"
        os.environ["IDIRECTOR_LICENSE_SECRET"] = "fixture-lic"
        os.environ["IDIRECTOR_STRIPE_SECRET_KEY"] = "sk_test_fixture"
        os.environ["IDIRECTOR_STRIPE_PRICE_ID"] = "price_fixture"
        cfg = default_config()
        cfg["checkout"]["success_url"] = "https://example.com/ok"
        cfg["checkout"]["cancel_url"] = "https://example.com/cancel"
        calls = []
        with tempfile.TemporaryDirectory() as tmp:
            ctx = self._ctx(tmp, cfg=cfg, transport=ok_transport(calls))
            try:
                self.assertIsNotNone(ctx.checkout)
                self.assertEqual(ctx.checkout_missing_labels, [])
                sess = ctx.checkout.create_session("b@example.com", "k1")
                self.assertEqual(sess["provider"], "stripe")
                self.assertFalse(sess["livemode"])
                self.assertEqual(len(calls), 1)
                st = json.dumps(ctx.slot_status())
                for value in ("whsec_fixture", "fixture-lic",
                              "sk_test_fixture", "price_fixture"):
                    self.assertNotIn(value, st)
            finally:
                ctx.db.close()

    def test_live_key_env_blocked_no_transport(self):
        os.environ["IDIRECTOR_STRIPE_WEBHOOK_SECRET"] = "whsec_fixture"
        os.environ["IDIRECTOR_LICENSE_SECRET"] = "fixture-lic"
        os.environ["IDIRECTOR_STRIPE_SECRET_KEY"] = "sk_live_fixture"
        os.environ["IDIRECTOR_STRIPE_PRICE_ID"] = "price_fixture"
        cfg = default_config()
        cfg["checkout"]["success_url"] = "https://example.com/ok"
        cfg["checkout"]["cancel_url"] = "https://example.com/cancel"
        calls = []
        with tempfile.TemporaryDirectory() as tmp:
            ctx = self._ctx(tmp, cfg=cfg, transport=ok_transport(calls))
            try:
                self.assertIsNone(ctx.checkout)
                self.assertEqual(ctx.checkout_blocked_reason,
                                 "env.IDIRECTOR_STRIPE_SECRET_KEY")
                self.assertEqual(calls, [])
                self.assertNotIn("sk_live_fixture",
                                 json.dumps(ctx.slot_status()))
            finally:
                ctx.db.close()


if __name__ == "__main__":
    unittest.main()


class TestPriceAssertionAndLicenseEmail(EnvIsolated):
    def test_wrong_amount_or_currency_session_refused(self):
        for payload in ({"amount_total": 100, "currency": "usd"},
                        {"amount_total": 2900, "currency": "eur"},
                        {"currency": "usd"}, {"amount_total": 2900}):
            data = {"id": "cs_test_fixture123",
                    "url": "https://checkout.stripe.com/c/pay/x",
                    "status": "open", "payment_status": "unpaid",
                    "livemode": False, **payload}
            adapter = StripeTestModeAdapter(
                transport=ok_transport([], payload=data), **FIXTURE)
            with self.assertRaises(FailError) as cm:
                adapter.create_session("b@example.com", "k1")
            self.assertEqual(cm.exception.details["code"],
                             "price_amount_mismatch")
            self.assertFalse(cm.exception.details["retryable"])

    def test_paid_webhook_wrong_amount_issues_no_license(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            lic = LicenseService(db, EventLog(db), secret="fixture-license")
            svc = CheckoutService(
                StripeTestModeAdapter(transport=ok_transport([]), **FIXTURE),
                lic, store_path=os.path.join(tmp, "idem.sqlite3"))
            raw = json.dumps({
                "id": "evt_wrong", "type": "checkout.session.completed",
                "data": {"object": {"id": "cs_test_fixture123",
                                    "payment_status": "paid",
                                    "amount_total": 100, "currency": "usd",
                                    "customer_email": "b@example.com"}}}).encode()
            sig = sign_webhook_payload(FIXTURE["webhook_secret"], raw)
            with self.assertRaises(InvalidError) as cm:
                svc.handle_webhook(raw, sig)
            self.assertEqual(cm.exception.details["code"],
                             "price_amount_mismatch")
            db.close()

    def test_license_email_sent_once_and_failure_retries(self):
        from idirector.license_email import ResendLicenseMailer
        calls = []
        state = {"fail": True}
        def mail_transport(url, headers, body, timeout):
            calls.append((url, headers, json.loads(body)))
            return {"status": 500 if state["fail"] else 200, "body": "{}"}
        mailer = ResendLicenseMailer("re_fixture",
                                     transport=mail_transport)
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "t.db"))
            lic = LicenseService(db, EventLog(db), secret="fixture-license")
            svc = CheckoutService(
                StripeTestModeAdapter(transport=ok_transport([]), **FIXTURE),
                lic, store_path=os.path.join(tmp, "idem.sqlite3"),
                license_mailer=mailer)
            raw = json.dumps({
                "id": "evt_mail", "type": "checkout.session.completed",
                "data": {"object": {"id": "cs_test_fixture123",
                                    "payment_status": "paid",
                                    "amount_total": 2900, "currency": "usd",
                                    "customer_email": "b@example.com"}}}).encode()
            sig = sign_webhook_payload(FIXTURE["webhook_secret"], raw)
            out1 = svc.handle_webhook(raw, sig)
            self.assertTrue(out1["license_issued"])
            self.assertEqual(out1["license_email_status"], "failed")
            state["fail"] = False
            out2 = svc.handle_webhook(raw, sig)  # redelivery retries email
            self.assertTrue(out2["duplicate"])
            self.assertEqual(out2["license_email_status"], "sent")
            out3 = svc.handle_webhook(raw, sig)  # never sends twice
            self.assertEqual(out3["license_email_status"], "sent")
            self.assertEqual(len(calls), 2)
            url, headers, payload = calls[-1]
            self.assertEqual(url, "https://api.resend.com/emails")
            self.assertIn("licenses@getidirector.com", payload["from"])
            self.assertEqual(payload["to"], ["b@example.com"])
            self.assertIn(out1["license_key"], payload["text"])
            self.assertNotIn("re_fixture", json.dumps(out2))
            db.close()
