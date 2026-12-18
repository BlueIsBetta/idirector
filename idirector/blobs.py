"""Text-part chunking + blob CAS / pinned-asset registry (pipeline organs).

One canonical envelope, mirrored by js/app-50.js:
  text_part: {path, kind:"text_part", part:{index,count,final}, content}
             content <= 24,576 UTF-8 bytes; parts 0..count-1 contiguous,
             exactly one final:true and it is the last part.
  blob_ref:  {path, kind:"blob_ref",
              blob:{sha256,bytes,media_type,source,ref}}
             reference only -- a seat never supplies the bytes.
  blob_b64:  {path, kind:"blob_b64", encoding:"base64", content_b64,
              sha256, bytes}  decoded <= 262,144 bytes into the CAS and
             stripped from stored artifacts thereafter (dispatch does this).

The CAS is content-addressed by sha256: identical bytes are stored once
no matter how many paths reference them. Resolution verifies byte count,
sha256, and magic bytes against the declared media type; unknown,
tampered, or native-executable blobs are named failures, never a
seat-supplied substitute.
"""
from __future__ import annotations

import hashlib
import os
import re
from typing import Any, Callable

from .errors import InvalidError

TEXT_PART_MAX_BYTES = 24_576
ARTIFACT_MAX_BYTES = 32_768
BLOB_B64_MAX_BYTES = 262_144
BLOB_MAX_BYTES = 2 * 1024 * 1024
BLOB_SOURCES = ("pinned", "generated", "vendored")

_MAGIC: dict[str, tuple[bytes, ...]] = {
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/jpeg": (b"\xff\xd8",),
    "image/x-icon": (b"\x00\x00\x01\x00",),
    "image/vnd.microsoft.icon": (b"\x00\x00\x01\x00",),
    "application/wasm": (b"\x00asm",),
}
_EXT_MEDIA = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".ico": "image/x-icon", ".wasm": "application/wasm",
    ".svg": "image/svg+xml",
}
_NATIVE_EXTS = (".exe", ".dll", ".so", ".dylib")
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sniff_media(data: bytes) -> str | None:
    for media, magics in _MAGIC.items():
        if any(data.startswith(m) for m in magics):
            return media
    head = data[:512].lstrip().lower()
    if head.startswith(b"<svg") or (head.startswith(b"<?xml") and b"<svg" in head):
        return "image/svg+xml"
    return None


def media_for_path(path: str) -> str | None:
    ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
    return _EXT_MEDIA.get(ext)


def validate_blob_bytes(path: str, data: bytes,
                        media_type: str | None = None) -> list[str]:
    """Named errors for raw blob bytes destined for `path`. Empty = ok."""
    errors: list[str] = []
    ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
    if ext in _NATIVE_EXTS:
        errors.append(f"blob_native_refused:{path}")
    if not data:
        errors.append(f"blob_empty:{path}")
    if len(data) > BLOB_MAX_BYTES:
        errors.append(f"blob_too_large:{path}")
    declared = media_type or media_for_path(path)
    sniffed = sniff_media(data)
    if declared in _MAGIC and sniffed != declared:
        errors.append(f"blob_magic_mismatch:{path}")
    if declared == "image/svg+xml" or ext == ".svg":
        text = data.decode("utf-8", "replace").lower()
        if "<script" in text or re.search(r"\bon\w+\s*=", text) or \
                re.search(r"(?:href|xlink:href)\s*=\s*[\"']https?://", text):
            errors.append(f"blob_svg_unsafe:{path}")
    return errors


# ---- text chunking -------------------------------------------------------

def split_text_parts(path: str, content: str,
                     max_bytes: int = TEXT_PART_MAX_BYTES) -> list[dict[str, Any]]:
    """Split `content` into text_part records of <= max_bytes UTF-8 each.

    Never splits a code point; prefers a newline boundary in the back
    half of a window. Reassembly is exact: "".join(part contents) is the
    original string, byte for byte."""
    if not isinstance(content, str):
        raise InvalidError("text_part content must be a string")
    if max_bytes < 16:
        raise InvalidError("text_part max_bytes too small", {"field": "max_bytes"})
    chunks: list[str] = []
    rest = content
    while rest:
        encoded = rest.encode("utf-8")
        if len(encoded) <= max_bytes:
            chunks.append(rest)
            break
        # Largest prefix fitting the byte cap (code-point safe).
        cut = encoded[:max_bytes].decode("utf-8", "ignore")
        nl = cut.rfind("\n")
        if nl >= len(cut) // 2:
            cut = cut[:nl + 1]
        if not cut:  # pragma: no cover - max_bytes >= 16 always fits a char
            cut = rest[0]
        chunks.append(cut)
        rest = rest[len(cut):]
    if not chunks:
        chunks = [""]
    count = len(chunks)
    return [{
        "path": path, "kind": "text_part",
        "part": {"index": i, "count": count, "final": i == count - 1},
        "content": chunk,
        "bytes": len(chunk.encode("utf-8")),
        "sha256": sha256_hex(chunk.encode("utf-8")),
    } for i, chunk in enumerate(chunks)]


def validate_text_part(record: Any) -> list[str]:
    if not isinstance(record, dict):
        return ["text_part_invalid:not an object"]
    path = record.get("path")
    if not isinstance(path, str) or not path.strip():
        return ["text_part_invalid:path"]
    part = record.get("part")
    if not isinstance(part, dict):
        return [f"text_part_invalid:{path}:part"]
    index, count, final = part.get("index"), part.get("count"), part.get("final")
    if not isinstance(index, int) or isinstance(index, bool) or index < 0:
        return [f"text_part_invalid:{path}:index"]
    if not isinstance(count, int) or isinstance(count, bool) or count < 1:
        return [f"text_part_invalid:{path}:count"]
    if index >= count:
        return [f"text_part_invalid:{path}:index_out_of_range"]
    if not isinstance(final, bool) or final != (index == count - 1):
        return [f"text_part_final_mismatch:{path}"]
    content = record.get("content")
    if not isinstance(content, str):
        return [f"text_part_invalid:{path}:content"]
    errors: list[str] = []
    size = len(content.encode("utf-8"))
    if size > TEXT_PART_MAX_BYTES:
        errors.append(f"text_part_too_large:{path}:{size}>{TEXT_PART_MAX_BYTES}")
    if record.get("bytes") is not None and record["bytes"] != size:
        errors.append(f"text_part_bytes_mismatch:{path}")
    if record.get("sha256") is not None and \
            record["sha256"] != sha256_hex(content.encode("utf-8")):
        errors.append(f"text_part_sha256_mismatch:{path}")
    return errors


def assemble_text_parts(records: list[dict[str, Any]]) -> dict[str, Any]:
    """Assemble one file from its text_part records, or raise InvalidError
    naming the exact defect (gap, duplicate, count drift, missing final).
    Returns {path, kind:"text", content, bytes, sha256, parts}."""
    if not records:
        raise InvalidError("text_part assembly: no parts")
    for rec in records:
        errors = validate_text_part(rec)
        if errors:
            raise InvalidError("text_part assembly refused: " + "; ".join(errors),
                               {"errors": errors})
    paths = {r["path"] for r in records}
    if len(paths) != 1:
        raise InvalidError(f"text_part assembly: mixed paths {sorted(paths)}")
    path = records[0]["path"]
    counts = {r["part"]["count"] for r in records}
    if len(counts) != 1:
        raise InvalidError(f"text_part_count_mismatch:{path}:{sorted(counts)}")
    count = counts.pop()
    by_index: dict[int, dict[str, Any]] = {}
    for rec in records:
        idx = rec["part"]["index"]
        if idx in by_index:
            if by_index[idx]["content"] != rec["content"]:
                raise InvalidError(f"text_part_duplicate_conflict:{path}:{idx}")
            continue  # identical re-delivery dedupes
        by_index[idx] = rec
    missing = [i for i in range(count) if i not in by_index]
    if missing:
        raise InvalidError(f"text_part_gap:{path}:missing {missing}",
                           {"path": path, "missing": missing})
    content = "".join(by_index[i]["content"] for i in range(count))
    data = content.encode("utf-8")
    return {"path": path, "kind": "text", "content": content,
            "bytes": len(data), "sha256": sha256_hex(data), "parts": count}


# ---- blob references + registry -------------------------------------------

def validate_blob_ref(record: Any) -> list[str]:
    """Shape-check a blob_ref file record. Reference only: any inline
    content/content_b64 is refused (bytes come from the registry/CAS)."""
    if not isinstance(record, dict):
        return ["blob_ref_invalid:not an object"]
    path = record.get("path")
    if not isinstance(path, str) or not path.strip():
        return ["blob_ref_invalid:path"]
    errors: list[str] = []
    if "content" in record or "content_b64" in record:
        errors.append(f"blob_ref_inline_bytes_refused:{path}")
    blob = record.get("blob")
    if not isinstance(blob, dict):
        return errors + [f"blob_ref_invalid:{path}:blob"]
    if not _SHA_RE.match(str(blob.get("sha256") or "")):
        errors.append(f"blob_ref_invalid:{path}:sha256")
    size = blob.get("bytes")
    if not isinstance(size, int) or isinstance(size, bool) or size <= 0:
        errors.append(f"blob_ref_invalid:{path}:bytes")
    elif size > BLOB_MAX_BYTES:
        errors.append(f"blob_too_large:{path}")
    if blob.get("source") not in BLOB_SOURCES:
        errors.append(f"blob_ref_invalid:{path}:source")
    if not isinstance(blob.get("ref"), str) or not blob["ref"].strip():
        errors.append(f"blob_ref_invalid:{path}:ref")
    media = blob.get("media_type")
    if media is not None and not isinstance(media, str):
        errors.append(f"blob_ref_invalid:{path}:media_type")
    expected_media = media_for_path(path)
    if expected_media and media and media != expected_media:
        errors.append(f"blob_media_mismatch:{path}")
    ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
    if ext in _NATIVE_EXTS:
        errors.append(f"blob_native_refused:{path}")
    return errors


class BlobStore:
    """Filesystem CAS: <root>/<sha256[:2]>/<sha256>. put() dedupes;
    get()/verify() re-hash on read so on-disk tamper fails closed."""

    def __init__(self, root: str) -> None:
        self.root = os.path.abspath(root)

    def _path(self, sha256: str) -> str:
        if not _SHA_RE.match(sha256 or ""):
            raise InvalidError(f"blob sha256 invalid: {sha256!r}")
        return os.path.join(self.root, sha256[:2], sha256)

    def put(self, data: bytes, *, path: str = "blob",
            media_type: str | None = None) -> dict[str, Any]:
        errors = validate_blob_bytes(path, data, media_type)
        if errors:
            raise InvalidError("blob refused: " + "; ".join(errors),
                               {"errors": errors})
        digest = sha256_hex(data)
        dest = self._path(digest)
        deduped = os.path.isfile(dest)
        if deduped:
            with open(dest, "rb") as fh:
                if sha256_hex(fh.read()) != digest:
                    raise InvalidError(f"blob_cas_tampered:{digest}")
        else:
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            tmp = f"{dest}.tmp-{os.getpid()}"
            with open(tmp, "wb") as fh:
                fh.write(data)
            os.replace(tmp, dest)
        return {"sha256": digest, "bytes": len(data),
                "media_type": media_type or sniff_media(data),
                "deduped": deduped}

    def has(self, sha256: str) -> bool:
        return _SHA_RE.match(sha256 or "") is not None and \
            os.path.isfile(self._path(sha256))

    def get(self, sha256: str) -> bytes:
        dest = self._path(sha256)
        if not os.path.isfile(dest):
            raise InvalidError(f"blob_not_in_cas:{sha256}")
        with open(dest, "rb") as fh:
            data = fh.read()
        if sha256_hex(data) != sha256:
            raise InvalidError(f"blob_cas_tampered:{sha256}")
        return data

    def verify(self, sha256: str, size: int | None = None) -> bool:
        try:
            data = self.get(sha256)
        except InvalidError:
            return False
        return size is None or len(data) == size


class BlobRegistry:
    """ref -> {path, sha256, bytes, media_type, source, license, url}.
    Sources: pinned (same-origin/package asset), vendored (third-party,
    license required), generated (tool socket output, license/provenance
    recorded). resolve() returns verified bytes or raises named errors;
    there is no seat-supplied substitute path."""

    def __init__(self, store: BlobStore | None = None) -> None:
        self.store = store
        self._entries: dict[str, dict[str, Any]] = {}

    def register(self, ref: str, *, path: str, sha256: str, size: int,
                 media_type: str | None = None, source: str = "pinned",
                 license: str | None = None,
                 url: str | None = None) -> dict[str, Any]:
        errors = validate_registry_entry(ref, path, sha256, size,
                                         media_type, source, license, url)
        if errors:
            raise InvalidError("blob registry refused: " + "; ".join(errors),
                               {"errors": errors})
        entry = {"ref": ref, "path": path, "sha256": sha256, "bytes": size,
                 "media_type": media_type or media_for_path(path),
                 "source": source, "license": license, "url": url}
        prior = self._entries.get(ref)
        if prior and prior != entry:
            raise InvalidError(f"blob_registry_ref_conflict:{ref}")
        self._entries[ref] = entry
        return dict(entry)

    def get(self, ref: str) -> dict[str, Any] | None:
        entry = self._entries.get(ref)
        return dict(entry) if entry else None

    def entries(self) -> list[dict[str, Any]]:
        return [dict(self._entries[k]) for k in sorted(self._entries)]

    def resolve(self, ref: str,
                fetcher: Callable[[dict[str, Any]], bytes] | None = None,
                *, expect_sha256: str | None = None,
                expect_bytes: int | None = None,
                path: str | None = None) -> bytes:
        entry = self._entries.get(ref)
        if entry is None:
            raise InvalidError(f"blob_ref_unknown:{ref}")
        if expect_sha256 is not None and expect_sha256 != entry["sha256"]:
            raise InvalidError(f"blob_ref_sha_mismatch:{ref}")
        if expect_bytes is not None and expect_bytes != entry["bytes"]:
            raise InvalidError(f"blob_ref_bytes_mismatch:{ref}")
        data: bytes | None = None
        if self.store is not None and self.store.has(entry["sha256"]):
            data = self.store.get(entry["sha256"])  # re-hashes; tamper raises
        elif fetcher is not None:
            data = fetcher(dict(entry))
            if not isinstance(data, (bytes, bytearray)):
                raise InvalidError(f"blob_fetch_invalid:{ref}")
            data = bytes(data)
            if self.store is not None:
                self.store.put(data, path=path or entry["path"],
                               media_type=entry["media_type"])
        else:
            raise InvalidError(f"blob_unresolved:{ref}:no CAS copy and no fetcher")
        if len(data) != entry["bytes"]:
            raise InvalidError(f"blob_bytes_mismatch:{ref}")
        if sha256_hex(data) != entry["sha256"]:
            raise InvalidError(f"blob_sha256_mismatch:{ref}")
        errors = validate_blob_bytes(path or entry["path"], data,
                                     entry["media_type"])
        if errors:
            raise InvalidError("blob refused: " + "; ".join(errors),
                               {"errors": errors})
        return data

    def resolve_record(self, record: dict[str, Any],
                       fetcher: Callable[[dict[str, Any]], bytes] | None = None
                       ) -> bytes:
        errors = validate_blob_ref(record)
        if errors:
            raise InvalidError("blob_ref refused: " + "; ".join(errors),
                               {"errors": errors})
        blob = record["blob"]
        return self.resolve(blob["ref"], fetcher,
                            expect_sha256=blob["sha256"],
                            expect_bytes=blob["bytes"], path=record["path"])

# ---- generated-asset socket (mirror of js/app-50.js generateAsset) ----
def image_dimensions(data: bytes, media_type: str | None = None) -> dict[str, int] | None:
    """PNG IHDR / JPEG SOF dimensions, else None (never guessed)."""
    media = media_type or sniff_media(data)
    if media == "image/png" and len(data) >= 24 and data[12:16] == b"IHDR":
        return {"width": int.from_bytes(data[16:20], "big"),
                "height": int.from_bytes(data[20:24], "big")}
    if media == "image/jpeg":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                return None
            marker = data[i + 1]
            if marker in (0xC0, 0xC2):
                return {"height": int.from_bytes(data[i + 5:i + 7], "big"),
                        "width": int.from_bytes(data[i + 7:i + 9], "big")}
            seg = int.from_bytes(data[i + 2:i + 4], "big")
            if seg < 2:
                return None
            i += 2 + seg
    return None


def validate_generated_asset_spec(spec: Any) -> list[str]:
    if not isinstance(spec, dict):
        return ["generated_asset_spec_invalid:not an object"]
    errors: list[str] = []
    if not str(spec.get("ref") or "").strip():
        errors.append("generated_asset_spec_invalid:ref")
    if not str(spec.get("path") or "").strip():
        errors.append("generated_asset_spec_invalid:path")
    if not str(spec.get("prompt") or spec.get("spec") or "").strip():
        errors.append("generated_asset_spec_invalid:prompt")
    if not str(spec.get("license") or "").strip():
        errors.append("generated_asset_spec_invalid:license")
    media = spec.get("media_type") or media_for_path(str(spec.get("path") or ""))
    if media not in ("image/png", "image/jpeg"):
        errors.append(f"generated_asset_media_refused:{spec.get('path') or '?'}:{media or 'unknown'}")
    for key in ("width", "height"):
        v = spec.get(key)
        if v is not None and (not isinstance(v, int) or isinstance(v, bool) or v <= 0):
            errors.append(f"generated_asset_spec_invalid:{key}")
    return errors


class GeneratedAssetSocket:
    """Seat writes the spec, a real generation tool produces bytes.

    No generator = named unavailable, never an SVG/seat substitute.
    Bytes are magic/dimension checked, CAS-stored, registered
    source="generated" with license/provenance. Visual QA is a caller
    callback: supplied+failed refuses registration; absent reports
    visual_qa="unrun", never claimed passed."""

    def __init__(self, registry: BlobRegistry,
                 generator: Callable[[dict[str, Any]], Any] | None = None,
                 visual_qa: Callable[[dict[str, Any], dict[str, Any]], Any] | None = None) -> None:
        self.registry = registry
        self.generator = generator
        self.visual_qa = visual_qa

    def generate(self, spec: dict[str, Any]) -> dict[str, Any]:
        errors = validate_generated_asset_spec(spec)
        if errors:
            raise InvalidError("generated_asset refused: " + "; ".join(errors),
                               {"errors": errors})
        if self.generator is None:
            raise InvalidError(
                f"generated_asset_socket_unavailable:{spec['ref']}:"
                "no generation tool connected; no substitute accepted")
        media = spec.get("media_type") or media_for_path(spec["path"])
        out = self.generator({**spec, "media_type": media})
        raw = out.get("bytes") if isinstance(out, dict) else out
        if not isinstance(raw, (bytes, bytearray)):
            raise InvalidError(f"generated_asset_bytes_invalid:{spec['ref']}")
        data = bytes(raw)
        errs = validate_blob_bytes(spec["path"], data, media)
        if errs:
            raise InvalidError("generated_asset refused: " + "; ".join(errs),
                               {"errors": errs})
        dims = image_dimensions(data, media)
        if dims is None:
            raise InvalidError(f"generated_asset_dimensions_unreadable:{spec['ref']}")
        if (spec.get("width") and dims["width"] != spec["width"]) or \
           (spec.get("height") and dims["height"] != spec["height"]):
            raise InvalidError(
                f"generated_asset_dimensions_mismatch:{spec['ref']}:"
                f"{dims['width']}x{dims['height']}")
        file_rec = {"path": spec["path"], "bytes": data, "mechanical": True}
        if self.visual_qa is not None:
            verdict = self.visual_qa(file_rec, spec)
            if not isinstance(verdict, dict) or verdict.get("ok") is not True:
                qa_errors = (verdict or {}).get("errors") or []
                raise InvalidError(
                    f"generated_asset_visual_qa_failed:{spec['ref']}:"
                    + "; ".join(str(e) for e in qa_errors))
            qa_status, qa_evidence = "passed", verdict.get("evidence")
        else:
            qa_status, qa_evidence = "unrun", None
        store = self.registry.store
        if store is None:
            raise InvalidError(f"generated_asset_cas_unavailable:{spec['ref']}")
        stored = store.put(data, path=spec["path"], media_type=media)
        license_ = (out.get("license") if isinstance(out, dict) else None) or spec["license"]
        self.registry.register(spec["ref"], path=spec["path"],
                               sha256=stored["sha256"], size=len(data),
                               media_type=media, source="generated",
                               license=license_)
        return {
            "record": {"path": spec["path"], "kind": "blob_ref",
                       "blob": {"sha256": stored["sha256"], "bytes": len(data),
                                "media_type": media, "source": "generated",
                                "ref": spec["ref"]}},
            "file": file_rec, "dimensions": dims,
            "visual_qa": qa_status, "visual_qa_evidence": qa_evidence,
            "provider": (out.get("provider") if isinstance(out, dict) else None)
                        or spec.get("provider"),
        }

# ---- registry entry validation + manifest seeding (Zoe/Devon) ----------
# Seeding law: the assembly manifest is the source of truth for bytes that
# already ship in the package. Only blob-suitable paths seed -- own assets
# (pinned), Pixar teammate art (generated, provenance recorded), and the
# vendored library tree (vendored, license/provenance recorded). Source
# code, tests, gates, worker and config never seed, so a blob_ref can
# never resolve to application code or secrets through the seed. An entry
# whose bytes do not verify against the manifest (size, sha256, magic)
# is refused by name and not registered; the rest of the seed proceeds.

_REGISTRY_MEDIA = {
    "image/png", "image/jpeg", "image/x-icon", "image/vnd.microsoft.icon",
    "image/svg+xml", "application/wasm", "text/javascript",
    "application/javascript",
}
_SEED_ASSET_EXTS = (".png", ".jpg", ".jpeg", ".ico", ".svg", ".wasm")
_SEED_MAX_ENTRIES = 10_000
_GENERATED_LICENSE = ("iDIRECTOR generated asset (Billy Fouts); "
                      "provenance: ASSEMBLY-MANIFEST.json")
_VENDORED_OSS_LICENSE = ("Vendored; see THIRD-PARTY-NOTICES.md for "
                         "per-package MIT/Apache-2.0/ISC terms")
_VENDORED_THREE_LICENSE = ("Vendored three@0.187.0 (MIT, Copyright "
                           "2010-2026 Three.js Authors); see "
                           "THIRD-PARTY-NOTICES.md")
_FIRST_PARTY_STATS_LICENSE = ("iDIRECTOR first-party canvas sampler; see "
                              "stats.js header and THIRD-PARTY-NOTICES.md")


def _registry_path_error(path: Any) -> str | None:
    if not isinstance(path, str) or not path.strip() or len(path) > 512:
        return "path"
    if "\\" in path or ":" in path or path.startswith("/"):
        return "path"
    if any(ord(c) < 0x20 or ord(c) == 0x7f for c in path):
        return "path"
    if any(seg in ("", ".", "..") for seg in path.split("/")):
        return "path"
    ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
    if ext in _NATIVE_EXTS:
        return "native"
    return None


def validate_registry_entry(ref: Any, path: Any, sha256: Any, size: Any,
                            media_type: Any = None, source: Any = "pinned",
                            license: Any = None, url: Any = None) -> list[str]:
    """Named errors for one registry entry. Empty = registerable.
    Shared by BlobRegistry.register and db.register_blob so the in-memory
    and persisted registries enforce identical law (a poisoned db row can
    no longer rehydrate into a live entry, or crash startup)."""
    label = ref if isinstance(ref, str) and ref.strip() else "?"
    errors: list[str] = []
    if not isinstance(ref, str) or not ref.strip() or len(ref) > 256 or \
            any(c.isspace() or ord(c) < 0x20 or ord(c) == 0x7f for c in ref) or \
            "\\" in ref or ref.startswith(("/", ".")) or "//" in ref:
        errors.append(f"blob_registry_ref_invalid:{label}")
    path_err = _registry_path_error(path)
    if path_err == "native":
        errors.append(f"blob_native_refused:{path}")
    elif path_err:
        errors.append(f"blob_registry_path_invalid:{label}")
    if source not in BLOB_SOURCES:
        errors.append(f"blob_registry_source_invalid:{label}")
    if source in ("vendored", "generated") and \
            not (isinstance(license, str) and license.strip()):
        errors.append(f"blob_registry_license_required:{label}")
    if isinstance(license, str) and len(license) > 512:
        errors.append(f"blob_registry_license_invalid:{label}")
    if not isinstance(sha256, str) or not _SHA_RE.match(sha256):
        errors.append(f"blob_registry_sha256_invalid:{label}")
    if not isinstance(size, int) or isinstance(size, bool) or \
            size <= 0 or size > BLOB_MAX_BYTES:
        errors.append(f"blob_registry_bytes_invalid:{label}")
    if media_type is not None:
        expected = media_for_path(path) if isinstance(path, str) else None
        js_ok = isinstance(path, str) and path.lower().endswith(".js") and \
            media_type in ("text/javascript", "application/javascript")
        if media_type not in _REGISTRY_MEDIA or \
                (expected and media_type != expected) or \
                (not expected and not js_ok):
            errors.append(f"blob_registry_media_invalid:{label}")
    if url is not None:
        url_ok = isinstance(url, str) and 0 < len(url) <= 1024 and \
            not any(c.isspace() or ord(c) < 0x20 or ord(c) == 0x7f
                    for c in url) and "\\" not in url
        if url_ok and url.startswith("https://"):
            netloc = url[len("https://"):].split("/", 1)[0]
            url_ok = bool(netloc) and "@" not in netloc
        elif url_ok:
            # Same-origin relative only: no scheme, no protocol-relative.
            url_ok = _registry_path_error(url.split("?", 1)[0]) is None and \
                "://" not in url
        if not url_ok:
            errors.append(f"blob_registry_url_invalid:{label}")
    return errors


def classify_seed_path(path: str) -> tuple[str, str | None] | None:
    """(source, license) for a manifest path, or None = never seeds."""
    ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
    if path in ("lib/three.module.js", "lib/three.core.js"):
        return ("vendored", _VENDORED_THREE_LICENSE)
    if path == "stats.js":
        return ("pinned", _FIRST_PARTY_STATS_LICENSE)
    if path.startswith("lib/") and ext in (".js", ".wasm"):
        return ("vendored", _VENDORED_OSS_LICENSE)
    if (path.startswith("assets/") or path.startswith("web/assets/")
            or path == "favicon.ico") and ext in _SEED_ASSET_EXTS:
        if "-pixar-" in path:
            return ("generated", _GENERATED_LICENSE)
        return ("pinned", None)
    return None


def seed_ref_for(source: str, path: str) -> str:
    # Three.js refs match the JS PINNED_LIBRARIES registry exactly, so a
    # plan/blob_ref naming one resolves identically on both sides.
    if path in ("lib/three.module.js", "lib/three.core.js"):
        return f"three@0.187.0:{path}"
    return f"{source}:{path}"


def seed_registry_from_manifest(registry: "BlobRegistry", manifest: Any,
                                read_bytes: Callable[[str], bytes] | None = None
                                ) -> dict[str, Any]:
    """Seed `registry` from an ASSEMBLY-MANIFEST dict. With `read_bytes`
    (path -> bytes, caller-confined to the package root) every seeded
    entry is verified size+sha256+magic and ingested into the registry
    CAS, so resolve() works with no fetcher. Without it, metadata only
    seeds and resolve still needs a CAS copy/fetcher -- reported as
    `unresolved`, never claimed resolved. Bad entries are named in
    `errors` and skipped; a manifest whose own counts disagree with its
    file list is refused whole (tamper/drift fails closed)."""
    report: dict[str, Any] = {"seeded": 0, "skipped": 0, "unresolved": 0,
                              "bytes_seeded": 0, "cas_deduped": 0,
                              "by_source": {}, "refs": [], "errors": []}
    if not isinstance(manifest, dict) or \
            not isinstance(manifest.get("files"), list):
        report["errors"].append("registry_seed_manifest_invalid")
        return report
    files = manifest["files"]
    if len(files) > _SEED_MAX_ENTRIES:
        report["errors"].append("registry_seed_manifest_too_large")
        return report
    listed = manifest.get("listed_files")
    if isinstance(listed, int) and not isinstance(listed, bool) and \
            listed != len(files):
        report["errors"].append("registry_seed_manifest_count_mismatch")
        return report
    total = manifest.get("total_bytes_listed")
    sizes = [f.get("bytes") for f in files if isinstance(f, dict)]
    if isinstance(total, int) and not isinstance(total, bool) and \
            len(sizes) == len(files) and \
            all(isinstance(s, int) and not isinstance(s, bool) for s in sizes) and \
            total != sum(sizes):
        report["errors"].append("registry_seed_manifest_bytes_mismatch")
        return report
    seen_paths: set[str] = set()
    for entry in files:
        if not isinstance(entry, dict) or \
                not isinstance(entry.get("path"), str):
            report["errors"].append("registry_seed_entry_invalid")
            continue
        path = entry["path"]
        classified = classify_seed_path(path)
        if classified is None:
            report["skipped"] += 1
            continue
        if path in seen_paths:
            report["errors"].append(f"registry_seed_duplicate_path:{path}")
            continue
        seen_paths.add(path)
        source, license_ = classified
        ref = seed_ref_for(source, path)
        media = media_for_path(path) or (
            "text/javascript" if path.endswith(".js") else None)
        errors = validate_registry_entry(
            ref, path, entry.get("sha256"), entry.get("bytes"),
            media, source, license_, path)
        if errors:
            report["errors"].extend(errors)
            continue
        if read_bytes is not None:
            try:
                data = read_bytes(path)
            except Exception:
                report["errors"].append(f"registry_seed_unreadable:{path}")
                continue
            if not isinstance(data, (bytes, bytearray)) or \
                    len(data) != entry["bytes"] or \
                    sha256_hex(bytes(data)) != entry["sha256"]:
                report["errors"].append(f"registry_seed_bytes_mismatch:{path}")
                continue
            byte_errors = validate_blob_bytes(path, bytes(data), media)
            if byte_errors:
                report["errors"].extend(byte_errors)
                continue
            if registry.store is not None:
                try:
                    put = registry.store.put(bytes(data), path=path,
                                             media_type=media)
                except InvalidError as exc:
                    report["errors"].append(str(exc))
                    continue
                if put.get("deduped"):
                    report["cas_deduped"] += 1
        else:
            report["unresolved"] += 1
        try:
            registry.register(ref, path=path, sha256=entry["sha256"],
                              size=entry["bytes"], media_type=media,
                              source=source, license=license_, url=path)
        except InvalidError as exc:
            report["errors"].append(str(exc))
            continue
        report["seeded"] += 1
        report["bytes_seeded"] += entry["bytes"]
        report["by_source"][source] = report["by_source"].get(source, 0) + 1
        report["refs"].append(ref)
    report["refs"].sort()
    return report


