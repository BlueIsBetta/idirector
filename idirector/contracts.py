"""Envelope validation, manifest validation, prose-only rejection per packet 07."""
from __future__ import annotations
from typing import Any
import base64 as _b64
import binascii as _binascii
import hashlib as _hashlib

from .errors import InvalidError, BlockedError
from .schemas import validate_contract, validate_file_record
from .blobs import (BLOB_B64_MAX_BYTES, validate_blob_bytes,
                    validate_blob_ref, validate_text_part)


def build_contract(kind: str, project_id: str, from_seat: str, to_seat: str,
                   owner: str, verifier: str, plain_director_view: str,
                   machine_payload: dict[str, Any], contract_id: str,
                   task_id: str | None = None,
                   inputs: list[Any] | None = None, outputs: list[Any] | None = None,
                   acceptance: list[str] | None = None,
                   evidence_required: list[str] | None = None,
                   unknowns: list[dict[str, Any]] | None = None,
                   schema_version: str = "1.0", revision: int = 0) -> dict[str, Any]:
    c = {
        "schema_version": schema_version,
        "contract_id": contract_id,
        "kind": kind,
        "project_id": project_id,
        "task_id": task_id,
        "from_seat": from_seat,
        "to_seat": to_seat,
        "owner": owner,
        "verifier": verifier,
        "plain_director_view": plain_director_view,
        "machine_payload": machine_payload,
        "inputs": inputs or [],
        "outputs": outputs or [],
        "acceptance": acceptance or [],
        "evidence_required": evidence_required or [],
        "unknowns": unknowns or [],
        "revision": revision,
    }
    return validate_contract(c)


PROSE_ONLY_MARKERS = (
    "i have created the files",
    "here is the code",
    "see attached",
    "attached is the full",
    "below is the code",
)


def reject_prose_only(delivery_files: list[dict[str, Any]], text: str = "") -> None:
    """Reject deliveries that are prose-only or missing files."""
    if not delivery_files:
        raise InvalidError("delivery rejected: no files (prose-only)", {"rule": "prose_only"})
    for f in delivery_files:
        validate_file_record(f)
        if f["bytes"] == 0:
            raise InvalidError(f"delivery rejected: empty file {f['path']}", {"path": f["path"]})
    low = (text or "").lower()
    if delivery_files and len(delivery_files) == 1 and delivery_files[0]["path"].endswith(".md"):
        for marker in PROSE_ONLY_MARKERS:
            if marker in low:
                raise InvalidError("delivery rejected: prose-only delivery", {"rule": "prose_only"})


def validate_manifest_matches(files: list[dict[str, Any]], manifest_files: list[dict[str, Any]]) -> None:
    """1:1 manifest match: same paths, same bytes, same sha256."""
    if len(files) != len(manifest_files):
        raise InvalidError("manifest count mismatch", {"files": len(files), "manifest": len(manifest_files)})
    if len({f["path"] for f in files}) != len(files):
        raise InvalidError("manifest duplicate path in delivery")
    if len({f["path"] for f in manifest_files}) != len(manifest_files):
        raise InvalidError("manifest duplicate path in manifest")
    a = {f["path"]: f for f in files}
    b = {f["path"]: f for f in manifest_files}
    if set(a) != set(b):
        raise InvalidError("manifest path set mismatch",
                           {"only_in_delivery": sorted(set(a) - set(b)),
                            "only_in_manifest": sorted(set(b) - set(a))})
    for p in a:
        if a[p]["bytes"] != b[p]["bytes"]:
            raise InvalidError(f"manifest bytes mismatch for {p}")
        if a[p]["sha256"] != b[p]["sha256"]:
            raise InvalidError(f"manifest sha256 mismatch for {p}")


# ---- Seat deliverable contract (deterministic, machine-checkable) ----
# Live dispatch 2026-12-17 accepted 11/15: the objective bounded each seat
# to exactly one seats/<seat>.txt file (<=30 words, summary <=15 words),
# but neither the seat system prompt nor the verifier prompt carried that
# contract, so verifiers judged bounded contributions as if each seat owed
# a full implementation (note-keeper.html, element ids, storage) and seats
# returned artifact names / empty checks that contradicted their files.
# The contract below is parsed only from explicit objective/deliverable
# wording; when no explicit constraint is stated, no deterministic gate is
# invented and the structured verifier verdict stands alone.

import json as _json
import re as _re

_PLACEHOLDER_MARKERS = ("todo", "fixme", "placeholder", "lorem ipsum", "tbd")

# Zoe/Devon pipeline organ: finish_reason + security/QA contracts.
# A truncated or provider-blocked generation is a deterministic reject,
# never verifier-judged (design: finish_reason=="length" => truncated,
# repair = split/shrink). Unknown finish reasons fail closed.
_OK_FINISH_REASONS = {"", "stop", "end_turn", "stop_sequence"}
_TRUNCATED_FINISH_REASONS = {"length", "max_tokens", "max_output_tokens",
                             "max_completion_tokens"}
_BLOCKED_FINISH_REASONS = {"content_filter", "safety", "recitation",
                           "blocklist", "prohibited_content", "spii"}


def finish_reason_error(finish_reason: Any) -> str | None:
    """Deterministic error for a non-clean finish, else None.

    None (provider/fixture reported none) is clean for back-compat;
    OpenAI "length" and Gemini "MAX_TOKENS" both mean truncated."""
    if finish_reason is None:
        return None
    norm = str(finish_reason).strip().lower()
    if norm in _OK_FINISH_REASONS:
        return None
    if norm in _TRUNCATED_FINISH_REASONS:
        return (f"truncated:finish_reason={norm} output was cut off; "
                "split or shrink the deliverable, never submit a fragment")
    if norm in _BLOCKED_FINISH_REASONS:
        return f"finish_blocked:finish_reason={norm} provider blocked the output"
    return f"finish_reason_unknown:{norm} unrecognized finish reason fails closed"


# Secret shapes that must never ride inside a seat artifact. The error
# names the path only, never the matched value.
_SECRET_PATTERNS = (
    _re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"),
    _re.compile(r"\bnvapi-[A-Za-z0-9_-]{20,}\b"),
    _re.compile(r"\bAIza[0-9A-Za-z_-]{20,}\b"),
    _re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"),
    _re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b"),
    _re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    _re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
    _re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
)


def _secret_in(text: str) -> bool:
    return any(p.search(text) for p in _SECRET_PATTERNS)


def _path_unsafe(path: str) -> bool:
    if path != path.strip() or "\\" in path or path.startswith("/"):
        return True
    if _re.match(r"^[A-Za-z]:", path):
        return True
    if any(ord(c) < 32 or ord(c) == 127 for c in path):
        return True
    return any(seg in ("", ".", "..") for seg in path.split("/"))


_SVG_UNSAFE = _re.compile(
    r"<\s*script\b|<\s*foreignObject\b|\bon\w+\s*=|javascript\s*:"
    r"|(?:xlink:)?href\s*=\s*[\"']\s*(?:https?:)?//", _re.I)


def parse_deliverable_contract(text: str, seat: str | None = None) -> dict[str, Any] | None:
    """Extract explicit machine-checkable constraints from objective text.

    Recognizes: "exactly one file", "path <template>.<ext>" where a
    <...> segment means the seat's own lowercase name, "content is at
    most N words", and "summary at most N words". Returns None when the
    text states none of these (no invented contract)."""
    if not isinstance(text, str) or not text.strip():
        return None
    contract: dict[str, Any] = {}
    if _re.search(r"\bexactly one file\b", text, _re.I):
        contract["file_count"] = 1
    m = _re.search(r"\bpath\s+([A-Za-z0-9_./<> -]+?\.(?:txt|md|html|js|css|py|json))\b", text)
    if m:
        template = m.group(1).strip()
        contract["path_template"] = template
        if seat:
            contract["path"] = _re.sub(r"<[^>]+>", seat.lower(), template)
    m = _re.search(r"\bcontent is at most\s+(\d+)\s+words\b", text, _re.I)
    if m:
        contract["content_max_words"] = int(m.group(1))
    m = _re.search(r"\bsummary at most\s+(\d+)\s+words\b", text, _re.I)
    if m:
        contract["summary_max_words"] = int(m.group(1))
    return contract or None


def validate_seat_artifact(content: Any, seat: str,
                           contract: dict[str, Any] | None,
                           finish_reason: Any = None) -> list[str]:
    """Deterministic acceptance errors for a seat artifact. Empty list =
    satisfied. The baseline always applies, contract or not: a JSON
    object with artifact/files/checks/summary, a non-empty files list of
    {path, content} with real content, non-empty checks, and a summary.
    Prose, file-less JSON, and empty checks are rejected even when the
    objective stated no explicit deliverable contract -- no contract
    means no *extra* invented terms, never prose approval. Explicit
    contract terms (count/path/word caps) are checked on top. This only
    rejects; acceptance still requires the verifier seat's structured
    accepted verdict (proseApproved stays 0)."""
    finish_err = finish_reason_error(finish_reason)
    if finish_err:
        return [finish_err]
    contract = contract or {}
    errors: list[str] = []
    data = None
    if isinstance(content, str):
        text = content.strip()
        if text.startswith("```"):
            text = text[3:].strip()
            if text.endswith("```"):
                text = text[:-3].strip()
            nl = text.find("\n")
            if nl != -1 and text[:nl].strip().lower() in ("json", ""):
                text = text[nl + 1:]
        try:
            data = _json.loads(text)
        except _json.JSONDecodeError:
            data = None
    if not isinstance(data, dict):
        return ["artifact_not_json_object: return one JSON object with keys "
                "artifact, files, checks, summary; no prose outside JSON"]
    for key in ("artifact", "files", "checks", "summary"):
        if key not in data:
            errors.append(f"missing_key:{key}")
    files = data.get("files")
    if not isinstance(files, list) or not files:
        errors.append("files_missing: files must be a non-empty list of {path, content}")
        files = []
    want_count = contract.get("file_count")
    if want_count is not None and len(files) != want_count:
        errors.append(f"file_count: contract requires exactly {want_count} file(s), got {len(files)}")
    want_path = contract.get("path")
    paths: list[str] = []
    for f in files:
        if not isinstance(f, dict) or not isinstance(f.get("path"), str):
            errors.append("file_record_invalid: each file needs string path and content")
            continue
        _kind = f.get("kind")
        if _path_unsafe(f["path"]):
            errors.append(f"path_unsafe:{f['path']}")
        # text_part records legitimately share one path (chunked file);
        # every other kind must be unique, casefold included.
        if _kind != "text_part":
            if f["path"].strip() in paths or \
                    any(p.casefold() == f["path"].strip().casefold() for p in paths):
                errors.append(f"path_duplicate:{f['path']}")
            paths.append(f["path"].strip())
        elif f["path"].strip() not in paths:
            paths.append(f["path"].strip())
        if _kind == "text_part":
            errors.extend(validate_text_part(f))
            continue
        if _kind == "blob_ref":
            errors.extend(validate_blob_ref(f))
            continue
        if _kind not in (None, "text", "blob_b64"):
            errors.append(f"file_kind_unknown:{f['path']}:{_kind}")
            continue
        if f.get("encoding") == "base64" or "content_b64" in f:
            # Binary organ: {path, encoding:"base64", content_b64,
            # sha256?, bytes?}. Strict decode, size cap, and declared
            # hash/bytes must match the decoded bytes exactly.
            raw_b64 = f.get("content_b64")
            if f.get("encoding") != "base64" or not isinstance(raw_b64, str) or not raw_b64.strip():
                errors.append(f"binary_record_invalid:{f['path']}")
                continue
            try:
                decoded = _b64.b64decode(raw_b64.strip(), validate=True)
            except (_binascii.Error, ValueError):
                errors.append(f"binary_base64_invalid:{f['path']}")
                continue
            if not decoded:
                errors.append(f"file_content_empty:{f['path']}")
            if len(decoded) > 5_000_000:
                errors.append(f"binary_too_large:{f['path']}")
            if _kind == "blob_b64" and len(decoded) > BLOB_B64_MAX_BYTES:
                errors.append(f"blob_b64_too_large:{f['path']}")
            errors.extend(validate_blob_bytes(
                f["path"], decoded, f.get("media_type")))
            if f.get("bytes") is None or f.get("sha256") is None:
                errors.append(f"binary_record_invalid:{f['path']} "
                              "sha256 and bytes are required")
            if f.get("bytes") is not None and f.get("bytes") != len(decoded):
                errors.append(f"binary_bytes_mismatch:{f['path']}")
            if f.get("sha256") is not None and f.get("sha256") != _hashlib.sha256(decoded).hexdigest():
                errors.append(f"binary_sha256_mismatch:{f['path']}")
            _magic = {".png": b"\x89PNG\r\n\x1a\n", ".jpg": b"\xff\xd8",
                      ".jpeg": b"\xff\xd8", ".ico": b"\x00\x00\x01\x00",
                      ".wasm": b"\x00asm"}
            _ext = "." + f["path"].rsplit(".", 1)[-1].lower() if "." in f["path"] else ""
            if _ext in _magic and not decoded.startswith(_magic[_ext]):
                errors.append(f"binary_magic_mismatch:{f['path']}")
            if _ext in (".exe", ".dll", ".so", ".dylib"):
                errors.append(f"binary_native_refused:{f['path']}")
            elif _ext not in _magic:
                errors.append(f"binary_extension_refused:{f['path']} "
                              "binary allowlist is png/jpg/jpeg/ico/wasm")
            continue
        if not isinstance(f.get("content"), str):
            errors.append("file_record_invalid: each file needs string path and content")
            continue
        if not f["content"].strip():
            errors.append(f"file_content_empty:{f['path']}")
        cap = contract.get("content_max_words")
        if cap is not None and len(f["content"].split()) > cap:
            errors.append(f"content_word_cap: {f['path']} has "
                          f"{len(f['content'].split())} words, cap is {cap}")
        low = f["content"].lower()
        for marker in _PLACEHOLDER_MARKERS:
            if _re.search(rf"\b{_re.escape(marker)}\b", low):
                errors.append(f"placeholder_content:{marker} in {f['path']}")
        if _secret_in(f["content"]):
            errors.append(f"secret_in_artifact:{f['path']}")
        if f["path"].strip().lower().endswith(".svg") and _SVG_UNSAFE.search(f["content"]):
            errors.append(f"svg_unsafe:{f['path']} script/handlers/external "
                          "href are refused")
    if want_path is not None and paths and want_path not in paths:
        errors.append(f"path_mismatch: contract path is {want_path}, got {paths}")
    artifact = data.get("artifact")
    if not isinstance(artifact, str) or not artifact.strip():
        errors.append("artifact_missing: artifact must be a non-empty string "
                      "naming the delivered file")
    if isinstance(artifact, str) and _re.search(r"\.[A-Za-z0-9]{1,8}$", artifact.strip()):
        if artifact.strip() not in paths:
            errors.append(f"artifact_name_mismatch: artifact names {artifact.strip()!r} "
                          f"but files are {paths}; artifact must name the delivered file")
    checks = data.get("checks")
    if not isinstance(checks, list) or not checks:
        errors.append("checks_empty: checks must be a non-empty list naming "
                      "the verifications performed")
    elif any(not ((isinstance(c, str) and c.strip()) or
                  (isinstance(c, dict) and isinstance(c.get("name"), str)
                   and c["name"].strip()))
             for c in checks):
        errors.append("checks_invalid: each check must name a verification "
                      "performed (non-empty string or {name, ...})")
    else:
        for c in checks:
            if isinstance(c, dict) and "passed" in c:
                if c["passed"] is False:
                    errors.append(f"checks_failed:{c['name'].strip()} seat "
                                  "reports a failing check")
                elif c["passed"] is not True:
                    errors.append(f"checks_invalid:{c['name'].strip()} passed "
                                  "must be exactly true or false")
    summary = data.get("summary")
    if isinstance(summary, str) and _secret_in(summary):
        errors.append("secret_in_artifact:summary")
    if not isinstance(summary, str) or not summary.strip():
        errors.append("summary_missing: summary must be a non-empty string")
    else:
        cap = contract.get("summary_max_words")
        if cap is not None and len(summary.split()) > cap:
            errors.append(f"summary_word_cap: summary has {len(summary.split())} "
                          f"words, cap is {cap}")
    return errors
