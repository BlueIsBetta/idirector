import base64
import hashlib
import json
import os
import tempfile
import unittest

from idirector.blobs import (BlobRegistry, BlobStore, assemble_text_parts,
                             split_text_parts, validate_blob_ref,
                             validate_text_part)
from idirector.contracts import validate_seat_artifact
from idirector.db import Database
from idirector.dispatch import Dispatcher
from idirector.errors import InvalidError
from idirector.events import EventLog

PNG = b"\x89PNG\r\n\x1a\npipeline-fixture"
WASM = b"\x00asm\x01\x00\x00\x00"


def artifact(files):
    return json.dumps({"artifact": files[0]["path"], "files": files,
                       "checks": ["pipeline"], "summary": "pipeline fixture"})


class TestTextChunking(unittest.TestCase):
    def test_split_assemble_exact_over_32kib(self):
        content = ("line of code; // é✓\n" * 4000)  # >32 KiB, multibyte
        parts = split_text_parts("js/big.js", content)
        self.assertGreater(len(parts), 2)
        for p in parts:
            self.assertLessEqual(len(p["content"].encode()), 24576)
            self.assertEqual(validate_text_part(p), [])
        whole = assemble_text_parts(list(reversed(parts)))
        self.assertEqual(whole["content"], content)
        self.assertEqual(whole["sha256"],
                         hashlib.sha256(content.encode()).hexdigest())

    def test_gap_duplicate_final_rejected(self):
        parts = split_text_parts("a.txt", "x" * 60000)
        with self.assertRaises(InvalidError):
            assemble_text_parts(parts[:-1])  # missing final
        bad = [dict(p) for p in parts]
        bad[1] = dict(bad[1], content="different")
        with self.assertRaises(InvalidError):
            assemble_text_parts(parts + [bad[1]])  # duplicate conflict
        bad2 = json.loads(json.dumps(parts))
        bad2[0]["part"]["final"] = True
        self.assertTrue(validate_text_part(bad2[0]))

    def test_contract_accepts_parts_rejects_oversize(self):
        parts = split_text_parts("js/big.js", "y" * 30000)
        self.assertEqual(validate_seat_artifact(artifact(parts), "Finn", None), [])
        over = [{"path": "js/big.js", "kind": "text_part",
                 "part": {"index": 0, "count": 1, "final": True},
                 "content": "y" * 24577}]
        errors = validate_seat_artifact(artifact(over), "Finn", None)
        self.assertTrue(any("text_part_too_large" in e for e in errors))


class TestBlobCasRegistry(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = BlobStore(os.path.join(self.tmp.name, "blobs"))
        self.registry = BlobRegistry(self.store)

    def tearDown(self):
        self.tmp.cleanup()

    def test_cas_dedupe_and_tamper(self):
        a = self.store.put(PNG, path="assets/a.png")
        b = self.store.put(PNG, path="assets/b.png")
        self.assertEqual(a["sha256"], b["sha256"])
        self.assertTrue(b["deduped"])
        self.assertEqual(self.store.get(a["sha256"]), PNG)
        dest = os.path.join(self.store.root, a["sha256"][:2], a["sha256"])
        with open(dest, "wb") as fh:
            fh.write(b"\x89PNG\r\n\x1a\ntampered!")
        with self.assertRaises(InvalidError):
            self.store.get(a["sha256"])

    def test_registry_resolve_and_refusals(self):
        digest = hashlib.sha256(WASM).hexdigest()
        self.registry.register("oss:engine.wasm", path="lib/engine.wasm",
                               sha256=digest, size=len(WASM),
                               source="vendored", license="Apache-2.0")
        self.assertEqual(self.registry.resolve(
            "oss:engine.wasm", lambda e: WASM), WASM)
        with self.assertRaises(InvalidError):  # unknown ref
            self.registry.resolve("nope", lambda e: WASM)
        with self.assertRaises(InvalidError):  # vendored needs license
            self.registry.register("x", path="x.wasm", sha256=digest,
                                   size=len(WASM), source="vendored")
        with self.assertRaises(InvalidError):  # magic mismatch on fetch
            self.registry.register("bad:icon.png", path="icon.png",
                                   sha256=hashlib.sha256(b"notpng!!").hexdigest(),
                                   size=8, source="pinned")
            self.registry.resolve("bad:icon.png", lambda e: b"notpng!!")
        with self.assertRaises(InvalidError):  # native refused
            self.store.put(b"MZ....", path="evil.exe")

    def test_blob_ref_contract_reference_only(self):
        record = {"path": "assets/a.png", "kind": "blob_ref",
                  "blob": {"sha256": hashlib.sha256(PNG).hexdigest(),
                           "bytes": len(PNG), "media_type": "image/png",
                           "source": "pinned", "ref": "pack:a"}}
        self.assertEqual(validate_blob_ref(record), [])
        self.assertEqual(validate_seat_artifact(artifact([record]), "Clara", None), [])
        inline = dict(record, content="seat bytes")
        self.assertTrue(any("inline" in e for e in validate_blob_ref(inline)))

    def test_blob_b64_cap(self):
        big = b"\x89PNG\r\n\x1a\n" + b"z" * 262144
        record = {"path": "assets/big.png", "kind": "blob_b64",
                  "encoding": "base64",
                  "content_b64": base64.b64encode(big).decode(),
                  "sha256": hashlib.sha256(big).hexdigest(), "bytes": len(big)}
        errors = validate_seat_artifact(artifact([record]), "Finn", None)
        self.assertTrue(any("blob_b64_too_large" in e for e in errors))


class PartRouter:
    """Round 1 delivers part 0, round 2 the rest + a blob_ref."""
    def __init__(self, parts, blob_record):
        self.parts, self.blob_record = parts, blob_record

    def route(self, seat, prompt, system=None):
        if "Review this artifact" in prompt:
            content = json.dumps({"verdict": "accepted",
                                  "checks": [{"name": "ok", "passed": True}],
                                  "reasons": []})
        elif "parts-round-two" in prompt:
            files = self.parts[1:] + [self.blob_record]
            content = artifact(files)
        else:
            content = artifact([self.parts[0]])
        return {"content": content, "provider": "fixture",
                "model": "fixture", "evidence_label": "fixture"}


class TestDispatchPipeline(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "p.db"))
        self.dispatcher = Dispatcher(self.db, EventLog(self.db))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_parts_assemble_across_rounds_blob_merged(self):
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(p["id"], lambda intent, project_id=None: {
            "augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        content = "z" * 60000
        parts = split_text_parts("finn/big.js", content)
        blob_record = {"path": "finn/icon.png", "kind": "blob_ref",
                       "blob": {"sha256": hashlib.sha256(PNG).hexdigest(),
                                "bytes": len(PNG), "media_type": "image/png",
                                "source": "pinned", "ref": "pack:icon"}}
        out = self.dispatcher.dispatch_rounds(p["id"], [
            {"objective": "parts-round-one", "seats": ["Finn", "Maya"]},
            {"objective": "parts-round-two", "seats": ["Finn", "Maya"]},
        ], PartRouter(parts, blob_record))
        self.assertTrue(out["complete"], out["conflicts"])
        merged = out["merged_files"]["finn/big.js"]
        self.assertEqual(merged["sha256"],
                         hashlib.sha256(content.encode()).hexdigest())
        self.assertEqual(merged["parts"], len(parts))
        self.assertIn("finn/icon.png", out["merged_files"])
        # Parts persisted in db v2 ledger.
        self.assertEqual(len(self.db.list_parts(p["id"], "finn/big.js")),
                         len(parts))

    def test_db_registry_roundtrip(self):
        digest = hashlib.sha256(PNG).hexdigest()
        self.db.register_blob("pack:icon", "assets/icon.png", digest,
                              len(PNG), "image/png", "pinned")
        row = self.db.get_blob_registry("pack:icon")
        self.assertEqual(row["sha256"], digest)
        with self.assertRaises(InvalidError):
            self.db.register_blob("pack:icon", "assets/other.png",
                                  "0" * 64, 3, "image/png", "pinned")


if __name__ == "__main__":
    unittest.main()
