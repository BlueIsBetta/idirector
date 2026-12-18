"""Hand-written validators for every schema per packet 07. No jsonschema dependency."""
from __future__ import annotations
from typing import Any
from .errors import InvalidError, BlockedError


def _require(obj: dict[str, Any], keys: list[str], name: str) -> None:
    if not isinstance(obj, dict):
        raise InvalidError(f"{name} must be an object")
    missing = [k for k in keys if k not in obj]
    if missing:
        raise InvalidError(f"{name} missing keys: {missing}", {"missing": missing})


def validate_config(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["schema_version", "candidate", "assignments", "providers", "connectors",
            "regression", "l43", "buy8", "gate3", "gemini_fallback", "golden_parity",
            "long_memory", "redaction"]
    _require(obj, keys, "config")
    if not isinstance(obj["redaction"], list):
        raise InvalidError("config.redaction must be a list")
    if not isinstance(obj["providers"], dict):
        raise InvalidError("config.providers must be an object")
    if not isinstance(obj["assignments"], dict):
        raise InvalidError("config.assignments must be an object")
    return obj


def validate_project(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["id", "title", "director_intent", "augmented_spec", "unknowns",
            "status", "revision", "created_at", "updated_at"]
    _require(obj, keys, "project")
    return obj


def validate_task(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["id", "project_id", "title", "kind", "owner", "verifier", "status",
            "lease_id", "heartbeat_at", "attempts", "contract_id", "revision"]
    _require(obj, keys, "task")
    return obj


CONTRACT_KINDS = {"dispatch", "handoff", "checklist", "repair", "aggregation", "ledger", "review", "decision", "plan"}


def validate_contract(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["schema_version", "contract_id", "kind", "project_id", "task_id",
            "from_seat", "to_seat", "owner", "verifier", "plain_director_view",
            "machine_payload", "inputs", "outputs", "acceptance", "evidence_required",
            "unknowns", "revision"]
    _require(obj, keys, "contract")
    if obj["kind"] not in CONTRACT_KINDS:
        raise InvalidError(f"contract.kind must be one of {sorted(CONTRACT_KINDS)}")
    if obj["owner"] == obj["verifier"]:
        raise InvalidError("contract owner and verifier must be distinct seats")
    return obj


def validate_delivery(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["id", "project_id", "task_id", "author_seat", "verifier", "files",
            "manifest_sha256", "fingerprint", "status", "evidence"]
    _require(obj, keys, "delivery")
    if not isinstance(obj["files"], list):
        raise InvalidError("delivery.files must be a list")
    for f in obj["files"]:
        validate_file_record(f)
    return obj


FILE_KINDS = {"text", "text_part", "blob_ref", "blob_b64"}


def validate_file_record(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["path", "bytes", "sha256", "owner", "status", "authorship"]
    _require(obj, keys, "file_record")
    if not isinstance(obj["bytes"], int) or obj["bytes"] < 0:
        raise InvalidError("file_record.bytes must be a non-negative int")
    if not isinstance(obj["sha256"], str) or len(obj["sha256"]) != 64:
        raise InvalidError("file_record.sha256 must be a 64-char hex digest")
    if obj.get("kind") is not None and obj["kind"] not in FILE_KINDS:
        raise InvalidError(f"file_record.kind must be one of {sorted(FILE_KINDS)}")
    if obj.get("source") is not None and \
            obj["source"] not in ("pinned", "generated", "vendored"):
        raise InvalidError("file_record.source invalid")
    return obj


def validate_text_part(obj: dict[str, Any]) -> dict[str, Any]:
    from .blobs import validate_text_part as _check
    errors = _check(obj)
    if errors:
        raise InvalidError("text_part invalid: " + "; ".join(errors),
                           {"errors": errors})
    return obj


def validate_blob_ref(obj: dict[str, Any]) -> dict[str, Any]:
    from .blobs import validate_blob_ref as _check
    errors = _check(obj)
    if errors:
        raise InvalidError("blob_ref invalid: " + "; ".join(errors),
                           {"errors": errors})
    return obj


def validate_check_definition(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["id", "title", "kind", "required", "owner", "verifier", "timeout_seconds", "parameters"]
    _require(obj, keys, "check_definition")
    if obj["owner"] == obj["verifier"]:
        raise InvalidError("check_definition owner and verifier must be distinct seats")
    if not isinstance(obj["timeout_seconds"], (int, float)) or obj["timeout_seconds"] <= 0:
        raise InvalidError("check_definition.timeout_seconds must be positive")
    return obj


def validate_check_result(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["id", "status", "evidence_label", "started_at", "finished_at",
            "duration_ms", "details", "stdout_tail", "stderr_tail", "exit_code"]
    _require(obj, keys, "check_result")
    if obj["status"] not in {"PASS", "FAIL", "BLOCKED", "UNRUN"}:
        raise InvalidError("check_result.status invalid")
    return obj


def validate_gate_report(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["gate", "status", "checks", "blockers", "fingerprint", "evidence_label"]
    _require(obj, keys, "gate_report")
    if obj["status"] not in {"not_run", "running", "pass", "fail", "blocked", "held"}:
        raise InvalidError("gate_report.status invalid")
    return obj


def validate_event(obj: dict[str, Any]) -> dict[str, Any]:
    keys = ["id", "type", "actor", "entity_type", "entity_id", "payload", "created_at", "revision"]
    _require(obj, keys, "event")
    return obj


def require_config_field(config: dict[str, Any], *path: str) -> Any:
    """Return nested config value or raise BlockedError naming the exact field."""
    cur: Any = config
    for i, key in enumerate(path):
        if not isinstance(cur, dict) or key not in cur:
            field = ".".join(path[: i + 1])
            raise BlockedError(f"config field missing: {field}", field=field)
        cur = cur[key]
    if cur is None:
        field = ".".join(path)
        raise BlockedError(f"config field is null: {field}", field=field)
    return cur
