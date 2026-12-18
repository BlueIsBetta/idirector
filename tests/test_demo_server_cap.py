"""Leg B bench tests: server-side demo cap 5/day, watermark state,
demo Download/Open refusal, licensed bypass. Fixture only; bench
label, not buyer proof. No secret values (fixture label only)."""
import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

from idirector.api import AppContext, make_server
from idirector.bundles import BundleService
from idirector.config import default_config, write_config
from idirector.db import Database
from idirector.errors import BlockedError
from idirector.events import EventLog
from idirector.license import (
    DEMO_DAILY_DISPATCH_LIMIT, DEMO_WATERMARK_LABEL, LicenseService)

FIXTURE_SECRET = "fixture-license-secret-label"
DAY1 = datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc)


class LicenseBase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp.name, "t.db")
        self.db = Database(self.db_path)
        self.events = EventLog(self.db)
        self.license = LicenseService(self.db, self.events, secret=FIXTURE_SECRET)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()


class TestDemoCapUnit(LicenseBase):
    def test_five_allowed_sixth_refused_same_utc_day(self):
        self.assertEqual(DEMO_DAILY_DISPATCH_LIMIT, 5)
        for i in range(5):
            out = self.license.reserve_demo_dispatch(f"p{i}", now=DAY1)
            self.assertTrue(out["counted"])
            self.assertEqual(out["used_today"], i + 1)
            self.assertEqual(out["remaining"], 5 - i - 1)
        with self.assertRaises(BlockedError) as cm:
            self.license.reserve_demo_dispatch("p6", now=DAY1)
        self.assertEqual(cm.exception.http_status, 409)
        self.assertEqual(cm.exception.details["field"], "license.demo_cap")
        self.assertEqual(cm.exception.details["demo_cap"]["remaining"], 0)
        self.assertEqual(cm.exception.details["demo_cap"]["used_today"], 5)
        # Refusal did not add a sixth counted slot.
        self.assertEqual(self.license.demo_cap_status(DAY1)["used_today"], 5)

    def test_next_utc_day_allowed_again(self):
        for i in range(5):
            self.license.reserve_demo_dispatch(f"p{i}", now=DAY1)
        out = self.license.reserve_demo_dispatch("p-next", now=DAY1 + timedelta(days=1))
        self.assertTrue(out["counted"])
        self.assertEqual(out["used_today"], 1)
        self.assertEqual(out["remaining"], 4)

    def test_cap_persists_across_restart(self):
        for i in range(5):
            self.license.reserve_demo_dispatch(f"p{i}", now=DAY1)
        self.db.close()
        db2 = Database(self.db_path)
        try:
            lic2 = LicenseService(db2, EventLog(db2), secret=FIXTURE_SECRET)
            self.assertEqual(lic2.demo_cap_status(DAY1)["remaining"], 0)
            with self.assertRaises(BlockedError):
                lic2.reserve_demo_dispatch("p6", now=DAY1)
        finally:
            db2.close()
            self.db = Database(self.db_path)  # tearDown closes this one

    def test_concurrent_reservations_never_exceed_cap(self):
        results = []

        def worker(n):
            try:
                self.license.reserve_demo_dispatch(f"p{n}", now=DAY1)
                results.append("ok")
            except BlockedError:
                results.append("blocked")

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(12)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(results.count("ok"), 5)
        self.assertEqual(results.count("blocked"), 7)
        self.assertEqual(self.license.demo_cap_status(DAY1)["used_today"], 5)

    def test_licensed_bypass_uncapped_and_uncounted(self):
        for i in range(5):
            self.license.reserve_demo_dispatch(f"p{i}", now=DAY1)
        self.license.activate(self.license.issue_key("bench"))
        for i in range(8):
            out = self.license.reserve_demo_dispatch(f"lic{i}", now=DAY1)
            self.assertFalse(out["counted"])
            self.assertFalse(out["applies"])
            self.assertIsNone(out["remaining"])
        self.assertEqual(self.license.demo_cap_status(DAY1)["used_today"], 5)

    def test_tampered_stored_key_still_demo_and_capped(self):
        self.db.set_license_state(demo=False, license_key="IDIR-00000000-00000000-00000000-00000000")
        st = self.license.state()
        self.assertTrue(st["demo"])
        self.assertTrue(st["demo_cap"]["applies"])

    def test_state_watermark_generic_director_no_price(self):
        # Even a non-generic stored label never reaches the buyer surface.
        self.db.set_license_state(demo=True, license_key=None, director_label="Someone Personal")
        st = self.license.state()
        self.assertEqual(st["director_label"], "Director")
        self.assertTrue(st["demo"])
        self.assertTrue(st["demo_watermark"])
        self.assertEqual(st["watermark_label"], DEMO_WATERMARK_LABEL)
        self.assertFalse(st["price_labels_present"])
        self.assertNotIn("14.99", json.dumps(st))
        self.license.activate(self.license.issue_key("bench"))
        st = self.license.state()
        self.assertFalse(st["demo_watermark"])
        self.assertIsNone(st["watermark_label"])
        self.assertEqual(st["director_label"], "Director")


class TestDemoDownloadRefusal(LicenseBase):
    def _bundle(self):
        src = os.path.join(self.tmp.name, "src")
        os.makedirs(src)
        with open(os.path.join(src, "index.html"), "w") as f:
            f.write("<h1>fixture</h1>\n")
        bundles = BundleService(self.db, self.events,
                                os.path.join(self.tmp.name, "bundles"), self.license)
        created = bundles.create_bundle("p1", None, "Operator", "Assistant", src)
        return bundles, created["bundle_id"]

    def test_demo_download_and_open_blocked_licensed_ok(self):
        bundles, bid = self._bundle()
        for call in (lambda: bundles.download_bytes(bid),
                     lambda: bundles.open_bundle(bid, os.path.join(self.tmp.name, "open"))):
            with self.assertRaises(BlockedError) as cm:
                call()
            self.assertEqual(cm.exception.details["field"], "license")
            self.assertTrue(cm.exception.details["demo_watermark"])
            self.assertIn("watermarked", cm.exception.message)
        self.license.activate(self.license.issue_key("bench"))
        data, delivery, _m = bundles.download_bytes(bid)
        self.assertTrue(data.startswith(b"PK"))
        self.assertEqual(delivery["id"], bid)


class FakeRouter:
    def __init__(self):
        self.calls = 0

    def route(self, seat, prompt, system=None):
        self.calls += 1
        if "Review this artifact" in prompt:
            content = json.dumps({"verdict": "accepted", "checks": [{"name": "structured", "passed": True}], "reasons": []})
        elif seat == "Assistant":
            content = json.dumps({"augmented_spec": {"goal": "fixture"}, "unknowns": []})
        else:
            content = json.dumps({
                "artifact": f"{seat.lower()}.txt",
                "files": [{"path": f"{seat.lower()}.txt", "content": seat}],
                "checks": ["built"], "summary": "fake"})
        return {"ok": True, "provider": "fake", "provider_name": "fake",
                "model": "fake-model", "primary_model": "fake-primary",
                "secondary_model": "fake-secondary", "content": content,
                "latency_ms": 1, "fallback_used": False,
                "fallback_reason": None, "evidence_label": "fixture"}


class TestDemoCapApi(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        cfg_path = os.path.join(self.tmp.name, "config.json")
        write_config(cfg_path, default_config())
        self.router = FakeRouter()
        self.ctx = AppContext(
            cfg_path, os.path.join(self.tmp.name, "t.db"),
            os.path.join(self.tmp.name, "bundles"),
            os.path.join(self.tmp.name, "open"),
            os.path.join(self.tmp.name, "web"),
            os.path.join(self.tmp.name, "auth.json"),
            director_bootstrap_code="test-bootstrap",
            license_secret=FIXTURE_SECRET, brain_router=self.router)
        for d in (self.ctx.bundles_root, self.ctx.open_root, self.ctx.web_root):
            os.makedirs(d, exist_ok=True)
        self.httpd = make_server(self.ctx, "127.0.0.1", 0)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        sess = self.ctx.auth.create_session_with_csrf()
        self.H = {"Authorization": f"Bearer {sess['token']}",
                  "X-CSRF-Token": sess["csrf_token"]}

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.ctx.db.close()
        self.tmp.cleanup()

    def req(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}", data=data,
            headers={"Content-Type": "application/json", **(headers or {})},
            method=method)
        try:
            with urllib.request.urlopen(r, timeout=10) as resp:
                raw = resp.read()
                try:
                    return resp.status, json.loads(raw.decode())
                except Exception:
                    return resp.status, raw
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw.decode())
            except Exception:
                return e.code, raw

    def _project(self):
        s, b = self.req("POST", "/api/projects",
                        {"title": "Fixture", "director_intent": "Build a fixture"},
                        headers=self.H)
        self.assertEqual(s, 201, b)
        return b["data"]["id"]

    def test_api_sixth_demo_dispatch_refused_before_brain_then_licensed_bypass(self):
        pid = self._project()
        # Fill today's server cap (bench seeding of the durable ledger).
        for i in range(5):
            self.ctx.license.reserve_demo_dispatch(f"seed{i}")
        s, b = self.req("GET", "/api/license", headers=self.H)
        self.assertEqual(s, 200)
        self.assertTrue(b["data"]["demo_watermark"])
        self.assertEqual(b["data"]["demo_cap"]["remaining"], 0)
        self.assertEqual(b["data"]["director_label"], "Director")
        calls_before = self.router.calls
        s, b = self.req("POST", f"/api/projects/{pid}/dispatch", {}, headers=self.H)
        self.assertEqual(s, 409, b)
        self.assertEqual(b["error"]["details"]["field"], "license.demo_cap")
        self.assertEqual(self.router.calls, calls_before)  # refused before brain spend
        self.assertEqual(self.ctx.db.list_tasks(), [])
        # Licensed bypass through the same API route.
        s, b = self.req("POST", "/api/license/activate",
                        {"key": self.ctx.license.issue_key("bench")}, headers=self.H)
        self.assertEqual(s, 200, b)
        self.assertFalse(b["data"]["demo_watermark"])
        s, b = self.req("POST", f"/api/projects/{pid}/dispatch", {}, headers=self.H)
        self.assertEqual(s, 200, b)
        self.assertFalse(b["data"]["demo_cap"]["counted"])
        self.assertEqual(len(b["data"]["dispatch"]["results"]), 15)

    def test_api_demo_download_open_refused_licensed_download_zip(self):
        src = os.path.join(self.tmp.name, "src")
        os.makedirs(src)
        with open(os.path.join(src, "index.html"), "w") as f:
            f.write("<h1>fixture</h1>\n")
        created = self.ctx.bundles.create_bundle("p1", None, "Operator", "Assistant", src)
        bid = created["bundle_id"]
        for sub in ("download", "open"):
            s, b = self.req("GET", f"/api/bundles/{bid}/{sub}", headers=self.H)
            self.assertEqual(s, 409, (sub, b))
            self.assertTrue(b["error"]["details"]["demo_watermark"])
        self.ctx.license.activate(self.ctx.license.issue_key("bench"))
        s, raw = self.req("GET", f"/api/bundles/{bid}/download", headers=self.H)
        self.assertEqual(s, 200)
        self.assertTrue(raw.startswith(b"PK"))


class TestMissingConfigDoesNotConsumeCap(unittest.TestCase):
    def test_provider_refusal_leaves_cap_untouched(self):
        saved = {v: os.environ.pop(v, None) for v in
                 ("IDIRECTOR_NVIDIA_API_KEY", "IDIRECTOR_GEMINI_API_KEY")}
        try:
            with tempfile.TemporaryDirectory() as tmp:
                cfg_path = os.path.join(tmp, "config.json")
                write_config(cfg_path, default_config())
                ctx = AppContext(
                    cfg_path, os.path.join(tmp, "t.db"),
                    os.path.join(tmp, "bundles"), os.path.join(tmp, "open"),
                    os.path.join(tmp, "web"), os.path.join(tmp, "auth.json"),
                    director_bootstrap_code="test-bootstrap",
                    license_secret=FIXTURE_SECRET)
                try:
                    from idirector.api import _dispatch_project
                    p = ctx.dispatcher.create_project("Fixture", "Build a fixture")
                    with self.assertRaises(BlockedError) as cm:
                        _dispatch_project(ctx, p["id"], {})
                    self.assertIn("missing", cm.exception.details)
                    self.assertEqual(ctx.license.demo_cap_status()["used_today"], 0)
                finally:
                    ctx.db.close()
        finally:
            for v, val in saved.items():
                if val is not None:
                    os.environ[v] = val


if __name__ == "__main__":
    unittest.main()
