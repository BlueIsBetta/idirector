import hashlib
import json
import os
import tempfile
import unittest

from idirector.db import Database
from idirector.events import EventLog
from idirector.bundles import BundleService
from idirector.license import LicenseService, validate_license_key
from idirector.checks import CheckRunner
from idirector.gates import GateService
from idirector.errors import BlockedError, InvalidError


class TestBundlesChecksGates(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "test.db"))
        self.events = EventLog(self.db)
        self.license = LicenseService(self.db, self.events, secret="fixture-license-secret")
        self.bundles_root = os.path.join(self.tmp.name, "bundles")
        self.open_root = os.path.join(self.tmp.name, "open")
        os.makedirs(self.bundles_root, exist_ok=True)
        os.makedirs(self.open_root, exist_ok=True)
        self.bundles = BundleService(self.db, self.events, self.bundles_root, self.license)
        self.gates = GateService(self.db, self.events)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def _make_source(self):
        src = os.path.join(self.tmp.name, "src")
        os.makedirs(src, exist_ok=True)
        with open(os.path.join(src, "main.py"), "w") as f:
            f.write("print('hello')\n")
        with open(os.path.join(src, "README.md"), "w") as f:
            f.write("# Project\n")
        return src

    def test_license_format_roundtrip(self):
        key = self.license.issue_key("seed-1")
        self.assertTrue(self.license.validate(key))
        self.assertFalse(validate_license_key(key))  # no secret => fail closed
        self.assertFalse(self.license.validate("IDIR-AAAA-AAAA-AAAA-AAAA"))
        self.assertFalse(self.license.validate("bad-key"))

    def test_demo_blocks_download(self):
        src = self._make_source()
        b = self.bundles.create_bundle("p1", None, "Elias", "Clara", src)
        with self.assertRaises(BlockedError):
            self.bundles.download(b["bundle_id"])

    def test_activate_then_download_and_open(self):
        src = self._make_source()
        b = self.bundles.create_bundle("p1", None, "Elias", "Clara", src)
        self.license.activate(self.license.issue_key("seed-2"))
        dl = self.bundles.download(b["bundle_id"])
        self.assertGreater(dl["bytes"], 0)
        opened = self.bundles.open_bundle(b["bundle_id"], self.open_root)
        self.assertGreaterEqual(opened["file_count"], 2)

    def test_bundle_manifest_matches_source(self):
        src = self._make_source()
        b = self.bundles.create_bundle("p1", None, "Elias", "Clara", src)
        manifest = b["manifest"]
        self.assertEqual(manifest["file_count"], 2)
        for f in manifest["files"]:
            self.assertEqual(len(f["sha256"]), 64)

    def test_check_runner_file_exists(self):
        p = os.path.join(self.tmp.name, "x.txt")
        with open(p, "w") as f:
            f.write("hi")
        runner = CheckRunner()
        r = runner.run({"id": "c1", "title": "exists", "kind": "file_exists",
                        "required": True, "owner": "Devon", "verifier": "Clara",
                        "timeout_seconds": 5, "parameters": {"path": p}})
        self.assertEqual(r["status"], "PASS")

    def test_check_runner_sha_equals(self):
        p = os.path.join(self.tmp.name, "y.txt")
        data = b"hello"
        with open(p, "wb") as f:
            f.write(data)
        sha = hashlib.sha256(data).hexdigest()
        runner = CheckRunner()
        r = runner.run({"id": "c2", "title": "sha", "kind": "sha256_equals",
                        "required": True, "owner": "Devon", "verifier": "Clara",
                        "timeout_seconds": 5, "parameters": {"path": p, "sha256": sha}})
        self.assertEqual(r["status"], "PASS")

    def test_check_runner_blocked_on_missing_param(self):
        runner = CheckRunner()
        r = runner.run({"id": "c3", "title": "x", "kind": "file_exists",
                        "required": True, "owner": "Devon", "verifier": "Clara",
                        "timeout_seconds": 5, "parameters": {}})
        self.assertEqual(r["status"], "BLOCKED")

    def test_gate4_held_never_approved(self):
        cfg = {"candidate": {}, "regression": {"candidate_fingerprint": "abc"}}
        rep = self.gates.run_gate4_packet(cfg)
        self.assertEqual(rep["status"], "held")
        self.assertTrue(rep["production_untouched"])
        self.assertTrue(rep["ship_blocked"])

    def test_buy8_must_be_eight(self):
        with self.assertRaises(InvalidError):
            self.gates.run_buy8({"buy8": {"definitions_path": "/nope", "expected_count": 9},
                                 "regression": {"candidate_fingerprint": "abc"}})


if __name__ == "__main__":
    unittest.main()
