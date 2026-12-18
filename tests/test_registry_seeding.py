"""Registry seeding + security/QA (Zoe/Devon). Suite leg runs these;
bench leg is static-only, no cloned execution."""
import hashlib
import json
import os
import tempfile
import unittest

from idirector.api import _rehydrate_blob_registry, _seed_blob_registry
from idirector.blobs import (BlobRegistry, BlobStore, classify_seed_path,
                             seed_ref_for, seed_registry_from_manifest,
                             validate_registry_entry)
from idirector.db import Database
from idirector.errors import InvalidError

PNG = b"\x89PNG\r\n\x1a\nseed-fixture"
JPG = b"\xff\xd8\xff\xe0seed-fixture"
WASM = b"\x00asm\x01\x00\x00\x00"
JS = b"export const vendored = true;\n"


def entry(path, data):
    return {"path": path, "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest()}


def manifest(files):
    return {"listed_files": len(files),
            "total_bytes_listed": sum(f["bytes"] for f in files),
            "files": files}


class TestSeedClassification(unittest.TestCase):
    def test_pinned_generated_vendored_and_never_seed(self):
        self.assertEqual(classify_seed_path("assets/icon.png")[0], "pinned")
        self.assertEqual(
            classify_seed_path("assets/avatar-maya-pixar-v3.jpg")[0],
            "generated")
        self.assertEqual(classify_seed_path("lib/oss/oss-core.js")[0],
                         "vendored")
        self.assertEqual(classify_seed_path("lib/three.module.js")[0],
                         "vendored")
        for path in ("idirector/api.py", "tests/test_x.py", "gates/buy8.json",
                     "worker/nvidia-relay.js", "js/app-03.js", "index.html",
                     "assets/notes.txt", "lib/evil.exe"):
            self.assertIsNone(classify_seed_path(path), path)
        self.assertEqual(seed_ref_for("vendored", "lib/three.core.js"),
                         "three@0.187.0:lib/three.core.js")
        self.assertEqual(seed_ref_for("pinned", "assets/icon.png"),
                         "pinned:assets/icon.png")


class TestSeedFromManifest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = BlobStore(os.path.join(self.tmp.name, "blobs"))
        self.registry = BlobRegistry(self.store)
        self.bytes = {"assets/icon.png": PNG,
                      "assets/avatar-maya-pixar-v3.jpg": JPG,
                      "lib/oss/engine.wasm": WASM,
                      "lib/three.module.js": JS,
                      "idirector/api.py": b"# never seeds\n"}

    def tearDown(self):
        self.tmp.cleanup()

    def _manifest(self):
        return manifest([entry(p, d) for p, d in self.bytes.items()])

    def test_seed_verifies_ingests_and_resolves_without_fetcher(self):
        report = seed_registry_from_manifest(
            self.registry, self._manifest(),
            lambda p: self.bytes[p])
        self.assertEqual(report["errors"], [])
        self.assertEqual(report["seeded"], 4)
        self.assertEqual(report["skipped"], 1)
        self.assertEqual(report["unresolved"], 0)
        self.assertEqual(report["by_source"],
                         {"pinned": 1, "generated": 1, "vendored": 2})
        self.assertEqual(
            self.registry.resolve("pinned:assets/icon.png"), PNG)
        self.assertEqual(
            self.registry.resolve("three@0.187.0:lib/three.module.js"), JS)
        # Re-seed is idempotent (same refs, CAS dedupe).
        again = seed_registry_from_manifest(
            self.registry, self._manifest(), lambda p: self.bytes[p])
        self.assertEqual(again["errors"], [])
        self.assertEqual(again["seeded"], 4)
        self.assertGreaterEqual(again["cas_deduped"], 1)

    def test_tampered_bytes_named_and_not_registered(self):
        bad = dict(self.bytes)
        bad["assets/icon.png"] = b"\x89PNG\r\n\x1a\ntampered!!"
        report = seed_registry_from_manifest(
            self.registry, self._manifest(), lambda p: bad[p])
        self.assertTrue(any("registry_seed_bytes_mismatch" in e
                            for e in report["errors"]))
        self.assertIsNone(self.registry.get("pinned:assets/icon.png"))
        self.assertEqual(report["seeded"], 3)

    def test_manifest_count_drift_refused_whole(self):
        m = self._manifest()
        m["listed_files"] += 1
        report = seed_registry_from_manifest(
            self.registry, m, lambda p: self.bytes[p])
        self.assertEqual(report["seeded"], 0)
        self.assertIn("registry_seed_manifest_count_mismatch",
                      report["errors"])

    def test_metadata_only_seed_reports_unresolved(self):
        report = seed_registry_from_manifest(self.registry, self._manifest())
        self.assertEqual(report["seeded"], 4)
        self.assertEqual(report["unresolved"], 4)
        with self.assertRaises(InvalidError):
            self.registry.resolve("pinned:assets/icon.png")


class TestRegistryEntrySecurity(unittest.TestCase):
    def test_traversal_native_url_media_bool_refused(self):
        digest = hashlib.sha256(PNG).hexdigest()
        cases = [
            ("x", "../evil.png", digest, len(PNG), "image/png", "pinned",
             None, None),
            ("x", "/abs/icon.png", digest, len(PNG), "image/png", "pinned",
             None, None),
            ("x", "assets\\icon.png", digest, len(PNG), "image/png",
             "pinned", None, None),
            ("x", "assets/evil.exe", digest, len(PNG), None, "pinned",
             None, None),
            ("x", "assets/icon.png", digest, True, "image/png", "pinned",
             None, None),
            ("x", "assets/icon.png", digest, len(PNG), "image/jpeg",
             "pinned", None, None),
            ("x", "assets/icon.png", digest, len(PNG), "image/png",
             "vendored", None, None),
            ("x", "assets/icon.png", digest, len(PNG), "image/png",
             "pinned", None, "javascript:alert(1)"),
            ("x", "assets/icon.png", digest, len(PNG), "image/png",
             "pinned", None, "//evil.example/icon.png"),
            ("x", "assets/icon.png", digest, len(PNG), "image/png",
             "pinned", None, "https://user@evil.example/icon.png"),
            ("bad ref", "assets/icon.png", digest, len(PNG), "image/png",
             "pinned", None, None),
        ]
        for args in cases:
            self.assertTrue(validate_registry_entry(*args), args)
        self.assertEqual(validate_registry_entry(
            "pinned:assets/icon.png", "assets/icon.png", digest, len(PNG),
            "image/png", "pinned", None, "assets/icon.png"), [])


class TestDbAndApiSeeding(unittest.TestCase):
    def test_db_register_validates_and_full_conflict(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "p.db"))
            digest = hashlib.sha256(PNG).hexdigest()
            db.register_blob("pack:icon", "assets/icon.png", digest,
                             len(PNG), "image/png", "pinned")
            with self.assertRaises(InvalidError):  # license/source drift
                db.register_blob("pack:icon", "assets/icon.png", digest,
                                 len(PNG), "image/png", "vendored", "MIT")
            with self.assertRaises(InvalidError):  # traversal refused
                db.register_blob("evil", "../icon.png", digest, len(PNG),
                                 "image/png", "pinned")
            with self.assertRaises(InvalidError):  # bad sha refused
                db.register_blob("evil2", "assets/icon.png", "nope", 3,
                                 "image/png", "pinned")
            db.close()

    def test_api_seed_confined_and_poisoned_row_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, "assets"))
            with open(os.path.join(tmp, "assets", "icon.png"), "wb") as fh:
                fh.write(PNG)
            with open(os.path.join(tmp, "ASSEMBLY-MANIFEST.json"),
                      "w", encoding="utf-8") as fh:
                json.dump(manifest([entry("assets/icon.png", PNG)]), fh)
            store = BlobStore(os.path.join(tmp, "blobs"))
            registry = BlobRegistry(store)
            report = _seed_blob_registry(registry, tmp)
            self.assertEqual(report["seeded"], 1)
            self.assertEqual(registry.resolve("pinned:assets/icon.png"), PNG)
            poisoned = [{"ref": "pinned:assets/icon.png",
                         "path": "assets/icon.png",
                         "sha256": "0" * 64, "bytes": 3,
                         "media_type": "image/png", "source": "pinned",
                         "license": None, "url": None},
                        {"ref": "evil", "path": "../secret.png",
                         "sha256": "0" * 64, "bytes": 3,
                         "media_type": "image/png", "source": "pinned",
                         "license": None, "url": None}]
            rejected = _rehydrate_blob_registry(registry, poisoned)
            self.assertEqual(len(rejected), 2)
            # Trusted seed still resolves; poison never overrode it.
            self.assertEqual(registry.resolve("pinned:assets/icon.png"), PNG)
            missing = _seed_blob_registry(BlobRegistry(store), None)
            self.assertEqual(missing["errors"],
                             ["registry_seed_manifest_missing"])


if __name__ == "__main__":
    unittest.main()
