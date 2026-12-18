"""Canonical manifest/fingerprint/remint/changed paths per packet 07."""
from __future__ import annotations
import hashlib
import json
import os
import uuid
from typing import Any

from .errors import BlockedError, InvalidError
from .inventory import inventory_dir
from .db import now_iso


def canonical_manifest(files: list[dict[str, Any]], owner_map: dict[str, str] | None = None,
                       authorship: str = "DeepSeek-authored code is not iDIRECTOR team proof, Everest proof, or Jewel-authored work.") -> dict[str, Any]:
    """Build the canonical manifest: 1:1 files with path/bytes/sha256/owner/status/authorship."""
    owner_map = owner_map or {}
    recs = []
    for f in sorted(files, key=lambda x: x["path"]):
        recs.append({
            "path": f["path"],
            "bytes": f["bytes"],
            "sha256": f["sha256"],
            "owner": owner_map.get(f["path"], "Unassigned"),
            "status": "owned",
            "authorship": authorship,
        })
    return {
        "schema_version": "1.0",
        "files": recs,
        "file_count": len(recs),
        "generated_at": now_iso(),
        "authorship": authorship,
    }


def manifest_sha256(manifest: dict[str, Any]) -> str:
    canonical = json.dumps({"files": manifest["files"]}, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def fingerprint(manifest: dict[str, Any]) -> str:
    msha = manifest_sha256(manifest)
    payload = {"manifest_sha256": msha, "file_count": manifest.get("file_count", len(manifest["files"]))}
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def remint(manifest: dict[str, Any]) -> dict[str, Any]:
    """Recompute manifest sha256 and fingerprint. Freshness only, not correctness."""
    m = dict(manifest)
    m["manifest_sha256"] = manifest_sha256(m)
    m["fingerprint"] = fingerprint(m)
    m["reminted_at"] = now_iso()
    return m


def changed_paths(old: dict[str, Any], new: dict[str, Any]) -> dict[str, Any]:
    a = {f["path"]: f for f in old.get("files", [])}
    b = {f["path"]: f for f in new.get("files", [])}
    added = sorted(set(b) - set(a))
    removed = sorted(set(a) - set(b))
    modified = sorted(p for p in (set(a) & set(b)) if a[p]["sha256"] != b[p]["sha256"])
    return {"added": added, "removed": removed, "modified": modified,
            "counts": {"added": len(added), "removed": len(removed), "modified": len(modified)}}


def remint_directory(root: str, manifest_path: str | None = None,
                     owner_map: dict[str, str] | None = None) -> dict[str, Any]:
    inv = inventory_dir(root)
    manifest = canonical_manifest(inv["files"], owner_map=owner_map)
    manifest = remint(manifest)
    if manifest_path:
        tmp = manifest_path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2, sort_keys=True)
            f.write("\n")
        os.replace(tmp, manifest_path)
    return manifest


def load_manifest(path: str) -> dict[str, Any]:
    if not os.path.exists(path):
        raise BlockedError(f"manifest not found: {path}", field="manifest.path")
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def require_match(manifest: dict[str, Any], expected_fingerprint: str | None) -> None:
    if not expected_fingerprint:
        raise BlockedError("expected fingerprint missing", field="config.regression.candidate_fingerprint")
    if manifest.get("file_count", len(manifest["files"])) != len(manifest["files"]):
        raise InvalidError("manifest file_count mismatch")
    actual = fingerprint(manifest)
    if actual != expected_fingerprint:
        raise InvalidError("fingerprint mismatch", {"expected": expected_fingerprint, "actual": actual})
