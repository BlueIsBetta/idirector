"""Generated-asset socket (Clara/Finn wiring leg): spec in, verified
blob_ref out; no generator / bad bytes / failed visual QA refuse by name."""
import struct
import tempfile
import unittest
import zlib

from idirector.blobs import (BlobRegistry, BlobStore, GeneratedAssetSocket,
                             image_dimensions, validate_generated_asset_spec)
from idirector.errors import InvalidError


def png(width=2, height=3):
    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    raw = b"".join(b"\x00" + b"\x00\x00\x00" * width for _ in range(height))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


SPEC = {"ref": "hero:maya", "path": "assets/maya.png",
        "prompt": "cartoon teammate at a desk", "license": "generated for Billy Fouts",
        "width": 2, "height": 3}


class GeneratedAssetSocketTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.registry = BlobRegistry(BlobStore(self.tmp.name))

    def tearDown(self):
        self.tmp.cleanup()

    def test_generate_registers_blob_ref_and_resolves(self):
        sock = GeneratedAssetSocket(self.registry, generator=lambda spec: png())
        out = sock.generate(dict(SPEC))
        self.assertEqual(out["record"]["kind"], "blob_ref")
        self.assertEqual(out["record"]["blob"]["source"], "generated")
        self.assertEqual(out["dimensions"], {"width": 2, "height": 3})
        self.assertEqual(out["visual_qa"], "unrun")  # absent QA never claimed
        self.assertEqual(self.registry.resolve_record(out["record"]), png())

    def test_no_generator_named_unavailable_no_substitute(self):
        sock = GeneratedAssetSocket(self.registry)
        with self.assertRaisesRegex(InvalidError, "generated_asset_socket_unavailable:hero:maya"):
            sock.generate(dict(SPEC))
        self.assertIsNone(self.registry.get("hero:maya"))

    def test_svg_and_bad_magic_and_wrong_dims_refused(self):
        self.assertTrue(any("generated_asset_media_refused" in e for e in
                            validate_generated_asset_spec({**SPEC, "path": "assets/maya.svg"})))
        sock = GeneratedAssetSocket(self.registry, generator=lambda spec: b"not a png")
        with self.assertRaisesRegex(InvalidError, "blob_magic_mismatch"):
            sock.generate(dict(SPEC))
        sock = GeneratedAssetSocket(self.registry, generator=lambda spec: png(9, 9))
        with self.assertRaisesRegex(InvalidError, "generated_asset_dimensions_mismatch:hero:maya:9x9"):
            sock.generate(dict(SPEC))

    def test_visual_qa_failure_refuses_registration_pass_records_evidence(self):
        sock = GeneratedAssetSocket(
            self.registry, generator=lambda spec: png(),
            visual_qa=lambda f, s: {"ok": False, "errors": ["text over face"]})
        with self.assertRaisesRegex(InvalidError, "generated_asset_visual_qa_failed.*text over face"):
            sock.generate(dict(SPEC))
        self.assertIsNone(self.registry.get("hero:maya"))
        sock = GeneratedAssetSocket(
            self.registry, generator=lambda spec: {"bytes": png(), "provider": "bench-gen"},
            visual_qa=lambda f, s: {"ok": True, "evidence": "checked on screen"})
        out = sock.generate(dict(SPEC))
        self.assertEqual((out["visual_qa"], out["provider"]), ("passed", "bench-gen"))

    def test_image_dimensions_jpeg_sof(self):
        jpeg = b"\xff\xd8\xff\xc0\x00\x11\x08\x00\x10\x00\x20\x03" + b"\x00" * 9
        self.assertEqual(image_dimensions(jpeg), {"width": 32, "height": 16})
        self.assertIsNone(image_dimensions(b"\x89PNG truncated"))


if __name__ == "__main__":
    unittest.main()
