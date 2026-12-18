"""Check definitions/execution/redaction/timeouts per packet 07 and 06."""
from __future__ import annotations
import hashlib
import ipaddress
import json
import os
import re
import subprocess
from datetime import datetime, timezone
from typing import Any

from .errors import InvalidError, BlockedError
from .schemas import validate_check_definition
from .secrets import SecretManager
from .db import now_iso
from .pinned_http import PinnedHTTPError, pinned_request

CHECK_KINDS = {
    "file_exists",
    "file_absent",
    "file_contains",
    "file_not_contains",
    "sha256_equals",
    "json_value_equals",
    "command",
    "http_get",
    "manifest_matches",
    "diff_counts_equal",
    "manual_evidence",
}

# Bundled gate definition files (Everest/tool). Denominators AND the exact
# (id, kind) row set are fixed here so a null or substituted config
# definitions_path can never silently shrink a gate or swap in trivial
# rows (defects D3/D4/D9): regression 80 (72 prior rows + command rows for
# the 6 test modules outside the gate + 1 license_email anchor + REG-80
# command row for tests.test_pinned_http), BUY8 8,
# L43 30 (all 15 builder seats x SEAT+PARALLEL; the old 4-of-15 subset could pass without
# whole-team parallel proof), Gate3 6, golden 6, Gemini fallback 5,
# browser 3 (17 views / 18 avatars / clean render; previously no gate row
# existed at all, so a view/avatar regression was gate-invisible).
GATE_DEFINITION_FILES = {
    "regression": "regression.json",
    "buy8": "buy8.json",
    "l43": "l43.json",
    "gate3": "gate3.json",
    "golden_parity": "golden.json",
    "gemini_fallback": "gemini-fallback.json",
    "browser": "browser.json",
}

BUILDER_SEATS = ["Elias", "Clara", "Marcus", "Finn", "Soren", "Priya",
                 "Owen", "Tessa", "Maya", "Zoe", "Devon", "Ivy", "Leo",
                 "Aria", "Nova"]
BROWSER_VIEWS = ["surface", "office", "chat", "team", "reviews",
                 "recurring", "brain", "memory", "channels", "activity",
                 "model", "operator", "project", "decisions", "settings",
                 "agentfs", "device"]
BROWSER_AVATARS = ["Director", "Assistant", "Operator"] + BUILDER_SEATS


def _expected_rows() -> dict[str, list[tuple[str, str]]]:
    regression = [(f"REG-{i:02d}", "command") for i in range(1, 15)]
    regression += [(f"REG-{i:02d}", "file_contains") for i in range(15, 64)]
    regression += [(f"REG-{i:02d}", "command") for i in range(64, 79)]
    regression += [(f"REG-{i:02d}", "file_contains") for i in range(79, 80)]
    regression += [("REG-80", "command")]
    l43: list[tuple[str, str]] = []
    for seat in BUILDER_SEATS:
        l43.append((f"L43-{seat.upper()}-PARALLEL", "manual_evidence"))
        l43.append((f"L43-{seat.upper()}-SEAT", "file_contains"))
    return {
        "regression": regression,
        "buy8": [("BUY-01", "file_contains"), ("BUY-02", "file_not_contains")]
                + [(f"BUY-{i:02d}", "manual_evidence") for i in range(3, 8)]
                + [("BUY-08", "http_get")],
        "l43": l43,
        "gate3": [("GATE3-01", "http_get")]
                 + [(f"GATE3-{i:02d}", "manual_evidence") for i in range(2, 6)]
                 + [("GATE3-06", "file_contains")],
        "golden_parity": [(f"GOLD-{i:02d}", "file_exists") for i in range(1, 4)]
                         + [(f"GOLD-{i:02d}", "manual_evidence")
                            for i in range(4, 7)],
        "gemini_fallback": [(f"GEM-{i:02d}", "manual_evidence")
                            for i in range(1, 6)],
        "browser": [(f"BROWSER-{i:02d}", "manual_evidence")
                    for i in range(1, 4)],
    }


GATE_EXPECTED_ROWS = _expected_rows()
GATE_DENOMINATORS = {gate: len(rows)
                     for gate, rows in GATE_EXPECTED_ROWS.items()}


def tree_fingerprint_and_count(root: str) -> tuple[str, int]:
    """(fingerprint, file_count) with tree_fingerprint's exact algorithm."""
    fp = tree_fingerprint(root)
    count = 0
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ("__pycache__", ".git")]
        count += sum(1 for fn in filenames if not fn.endswith(".pyc"))
    return fp, count


def tree_fingerprint(root: str) -> str:
    """Candidate fingerprint of a tree, verified against the tree itself.

    Sorted relpath + NUL + sha256hex(file) + LF over every file except
    __pycache__/*.pyc (build residue, not candidate content). This is the
    algorithm that minted 6361c85e... for this candidate; a config-supplied
    fingerprint string is never trusted without this recomputation (D3).
    """
    if not os.path.isdir(root):
        raise BlockedError(f"candidate tree missing: {root}",
                           field="candidate_path")
    entries: list[tuple[str, str]] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ("__pycache__", ".git")]
        for fn in filenames:
            if fn.endswith(".pyc"):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            h = hashlib.sha256()
            with open(full, "rb") as f:
                for chunk in iter(lambda: f.read(65536), b""):
                    h.update(chunk)
            entries.append((rel, h.hexdigest()))
    entries.sort()
    outer = hashlib.sha256()
    for rel, digest in entries:
        outer.update(rel.encode("utf-8") + b"\x00"
                     + digest.encode("ascii") + b"\n")
    return outer.hexdigest()

_PLACEHOLDER = re.compile(r"\{([a-z_][a-z0-9_]*)\}")


def gates_dir() -> str:
    """Bundled gates/ directory: <app root>/gates (package parent)."""
    return os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "gates")


def bundled_definitions_path(gate: str) -> str:
    name = GATE_DEFINITION_FILES.get(gate)
    if not name:
        raise InvalidError(f"unknown gate: {gate}")
    return os.path.join(gates_dir(), name)


def load_gate_definitions(gate: str, path: str | None = None) -> Any:
    """Load a gate definition file; default is the bundled gates/ file.

    Returns a list of check definitions, except golden_parity which returns
    an object {denominator, comparison_rules, tolerances, checks}.
    Raises BlockedError naming the field when the file is missing, so a
    gate reports a named blocker instead of a null definition.
    """
    path = path or bundled_definitions_path(gate)
    if not os.path.exists(path):
        raise BlockedError(f"definitions file missing: {path}",
                           field=f"{gate}.definitions_path")
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if gate == "golden_parity":
        if not isinstance(data, dict) or not isinstance(data.get("checks"), list):
            raise InvalidError("golden definitions must be an object with a checks list")
        checks = data["checks"]
    else:
        if not isinstance(data, list):
            raise InvalidError("definitions must be a JSON list")
        checks = data
    for d in checks:
        validate_check_definition(d)
        if d["kind"] not in CHECK_KINDS:
            raise InvalidError(f"unknown check kind: {d['kind']}")
    expected = GATE_DENOMINATORS.get(gate)
    if expected is None:
        raise InvalidError(f"unknown gate: {gate}")
    if len(checks) != expected:
        raise InvalidError(
            f"{gate} definitions count mismatch: expected {expected}, got {len(checks)}",
            {"expected_total": expected, "actual": len(checks)})
    ids = [d["id"] for d in checks]
    if len(set(ids)) != len(ids):
        raise InvalidError(f"{gate} definitions contain duplicate ids")
    # Exact (id, kind) row set is pinned: a substituted definitions file
    # with the right count but trivial/renamed rows does not load (D3).
    actual_rows = [(d["id"], d["kind"]) for d in checks]
    if actual_rows != GATE_EXPECTED_ROWS[gate]:
        raise InvalidError(
            f"{gate} definitions row set mismatch: ids/kinds are pinned",
            {"expected": GATE_EXPECTED_ROWS[gate], "actual": actual_rows})
    if gate == "golden_parity" and data.get("denominator") != expected:
        raise InvalidError(
            f"golden denominator mismatch: declared {data.get('denominator')}, "
            f"pinned {expected}",
            {"expected_total": expected, "actual": data.get("denominator")})
    # Manual rows must declare their structured-evidence contract up front;
    # a manual row without required fields could junk-pass (D1).
    for d in checks:
        if d["kind"] == "manual_evidence":
            params = d.get("parameters") or {}
            if not params.get("required_fields"):
                raise InvalidError(
                    f"{d['id']} manual_evidence lacks required_fields")
            if "{candidate_fingerprint}" not in str(
                    params.get("candidate_fingerprint", "")):
                raise InvalidError(
                    f"{d['id']} manual_evidence is not fingerprint-bound")
    # Critical parameters are pinned too, not only (id, kind): a substituted
    # definitions file must not weaken needles, labels, expected values, or
    # golden tolerances while keeping the pinned row set.
    if gate == "l43":
        for d, seat in zip(checks, [s for s in BUILDER_SEATS for _ in (0, 1)]):
            params = d.get("parameters") or {}
            if params.get("member") != seat:
                raise InvalidError(f"{d['id']} member is pinned to {seat}")
            if d["kind"] == "file_contains":
                if params.get("needle") != f'"{seat}"' or params.get("path") != "{candidate_path}/idirector/teams.py":
                    raise InvalidError(f"{d['id']} seat needle/path is pinned")
            else:
                if params.get("allowed_evidence_labels") != ["live", "staging"]:
                    raise InvalidError(f"{d['id']} labels are pinned to live/staging")
                if params.get("expected_values") != {"member": seat, "mode": "parallel_team"}:
                    raise InvalidError(f"{d['id']} expected member/mode is pinned")
                if set(params.get("required_fields") or {}) != {"member", "mode", "task_id", "started_at", "finished_at", "overlapping_seats", "shared_state_path"}:
                    raise InvalidError(f"{d['id']} required_fields are pinned")
    if gate == "golden_parity":
        if data.get("tolerances") != {"differing_files": 0, "only_in_staging": 0, "only_in_golden": 0}:
            raise InvalidError("golden tolerances are pinned at zero")
        rules = data.get("comparison_rules") or {}
        if rules.get("allowed_differences") != [] or rules.get("identical_required") is not True or rules.get("only_in_staging_allowed") is not False or rules.get("only_in_golden_allowed") is not False:
            raise InvalidError("golden comparison_rules are pinned")
        by_id = {d["id"]: (d.get("parameters") or {}) for d in checks}
        for cid, ph in (("GOLD-01", "{golden_path}"), ("GOLD-02", "{staging_path}"), ("GOLD-03", "{production_path}")):
            if by_id[cid].get("path") != ph:
                raise InvalidError(f"{cid} path is pinned to {ph}")
        if by_id["GOLD-04"].get("allowed_evidence_labels") != ["bench", "staging"]:
            raise InvalidError("GOLD-04 labels are pinned")
        if by_id["GOLD-05"].get("allowed_evidence_labels") != ["director_decision"] or by_id["GOLD-05"].get("expected_any_of") != {"decision": ["allowed_differences_approved", "none"], "decided_by": ["Director", "Billy"]}:
            raise InvalidError("GOLD-05 Director decision contract is pinned")
        if by_id["GOLD-06"].get("allowed_evidence_labels") != ["director_decision", "staging"] or by_id["GOLD-06"].get("expected_values") != {"verdict": "pass"}:
            raise InvalidError("GOLD-06 verdict contract is pinned")
        contract = data.get("golden_binding_contract") or {}
        if contract.get("config_field") != "golden_parity.binding" or contract.get("required_fields") != {"reference": "string", "fingerprint": "sha256", "file_count": "positive_integer"}:
            raise InvalidError("golden binding contract is pinned")
    return data


def definition_summary(gate: str, path: str | None = None) -> dict[str, Any]:
    data = load_gate_definitions(gate, path)
    checks = data["checks"] if isinstance(data, dict) else data
    return {"gate": gate, "path": path or bundled_definitions_path(gate),
            "denominator": GATE_DENOMINATORS[gate],
            "ids": [d["id"] for d in checks],
            "kinds": sorted({d["kind"] for d in checks})}


def substitute_placeholders(value: Any, context: dict[str, Any]) -> tuple[Any, list[str]]:
    """Replace {name} placeholders from context; report unresolved names."""
    unresolved: list[str] = []
    if isinstance(value, str):
        def repl(m: re.Match) -> str:
            name = m.group(1)
            v = context.get(name)
            if v is None or v == "":
                if name not in unresolved:
                    unresolved.append(name)
                return m.group(0)
            return str(v)
        return _PLACEHOLDER.sub(repl, value), unresolved
    if isinstance(value, list):
        out = []
        for item in value:
            v, u = substitute_placeholders(item, context)
            out.append(v)
            unresolved.extend(x for x in u if x not in unresolved)
        return out, unresolved
    if isinstance(value, dict):
        out = {}
        for k, item in value.items():
            v, u = substitute_placeholders(item, context)
            out[k] = v
            unresolved.extend(x for x in u if x not in unresolved)
        return out, unresolved
    return value, unresolved


def _short(s: str, n: int = 2000) -> str:
    return s[-n:] if len(s) > n else s


# ---- structured manual evidence (D1) ----
# A manual row passes ONLY on a JSON object naming this check, bound to the
# verified candidate fingerprint, with result/recorded_at/recorded_by/
# evidence_label plus every per-row required field of the declared type
# and every expected value exact. Junk, stale-fingerprint, wrong-check, or
# prose evidence is BLOCKED naming each defect -- never a pass.
EVIDENCE_LABELS = {"live", "staging", "clean_profile", "browser_headless",
                   "director_decision", "bench"}
_SECRET_KEY = re.compile(r"(secret|password|api[_-]?key|private[_-]?key|"
                         r"bearer|credential)", re.IGNORECASE)
_SHA256 = re.compile(r"^[0-9a-f]{64}$")


def _is_iso8601(value: Any) -> bool:
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def _field_type_ok(value: Any, type_name: str) -> bool:
    if type_name == "string":
        return isinstance(value, str) and bool(value.strip())
    if type_name == "boolean":
        return isinstance(value, bool)
    if type_name == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if type_name == "positive_integer":
        return (isinstance(value, int) and not isinstance(value, bool)
                and value > 0)
    if type_name == "number":
        return (isinstance(value, (int, float))
                and not isinstance(value, bool))
    if type_name == "list":
        return isinstance(value, list)
    if type_name == "nonempty_list":
        return isinstance(value, list) and len(value) > 0
    if type_name == "object":
        return isinstance(value, dict)
    if type_name == "sha256":
        return isinstance(value, str) and bool(_SHA256.match(value))
    if type_name == "iso8601":
        return _is_iso8601(value)
    return False


def validate_manual_evidence(definition: dict[str, Any],
                             evidence: Any) -> list[str]:
    """Return the list of defects in a manual-evidence object ([] = valid).

    `definition` must already have placeholders substituted, so
    parameters.candidate_fingerprint is the verified tree fingerprint the
    evidence must name exactly.
    """
    params = definition.get("parameters") or {}
    problems: list[str] = []
    if not isinstance(evidence, dict):
        return ["evidence is not a JSON object"]
    if evidence.get("check_id") != definition.get("id"):
        problems.append(
            f"check_id {evidence.get('check_id')!r} != {definition.get('id')!r}")
    expected_fp = params.get("candidate_fingerprint")
    if not expected_fp or not _SHA256.match(str(expected_fp)):
        problems.append("candidate fingerprint unbound in gate context")
    elif evidence.get("candidate_fingerprint") != expected_fp:
        problems.append("candidate_fingerprint mismatch (stale or wrong tree)")
    if evidence.get("result") not in ("pass", "fail"):
        problems.append("result must be exactly 'pass' or 'fail'")
    if not _is_iso8601(evidence.get("recorded_at")):
        problems.append("recorded_at must be an ISO-8601 timestamp")
    if not (isinstance(evidence.get("recorded_by"), str)
            and evidence["recorded_by"].strip()):
        problems.append("recorded_by must name who recorded the evidence")
    allowed_labels = params.get("allowed_evidence_labels") or sorted(EVIDENCE_LABELS)
    if evidence.get("evidence_label") not in allowed_labels:
        problems.append(
            f"evidence_label {evidence.get('evidence_label')!r} not in "
            f"{allowed_labels}")
    for field, type_name in (params.get("required_fields") or {}).items():
        if field not in evidence:
            problems.append(f"required field missing: {field}")
        elif not _field_type_ok(evidence[field], type_name):
            problems.append(f"field {field} must be {type_name}")
    for field, expected in (params.get("expected_values") or {}).items():
        actual = evidence.get(field)
        if isinstance(expected, list):
            ok = (isinstance(actual, list)
                  and sorted(map(str, actual)) == sorted(map(str, expected)))
        elif isinstance(expected, bool):
            ok = actual is expected
        else:
            ok = actual == expected
        if not ok:
            problems.append(f"field {field} must equal {expected!r}")
    for field, options in (params.get("expected_any_of") or {}).items():
        if evidence.get(field) not in options:
            problems.append(f"field {field} must be one of {options!r}")
    for field, param_name in (params.get("evidence_equals_params")
                              or {}).items():
        if evidence.get(field) != params.get(param_name):
            problems.append(
                f"field {field} must equal gate parameter {param_name}")
    distinct = params.get("distinct_fields") or []
    if len(distinct) == 2:
        a, b = distinct
        if evidence.get(a) is not None and evidence.get(a) == evidence.get(b):
            problems.append(f"fields {a} and {b} must differ")
    # Parallel-team evidence semantics: overlapping seats must be real
    # other builders (unique, never self/unknown) and the interval must
    # not finish before it starts; shape alone never proves overlap.
    overlap = evidence.get("overlapping_seats")
    if overlap is not None:
        if not isinstance(overlap, list) or not overlap:
            problems.append("overlapping_seats must be a nonempty list")
        else:
            if len(set(map(str, overlap))) != len(overlap):
                problems.append("overlapping_seats must not contain duplicates")
            unknown = [s for s in overlap if s not in BUILDER_SEATS]
            if unknown:
                problems.append(f"overlapping_seats not builder seats: {unknown!r}")
            if evidence.get("member") in overlap:
                problems.append("overlapping_seats must not include the member itself")
    started, finished = evidence.get("started_at"), evidence.get("finished_at")
    if _is_iso8601(started) and _is_iso8601(finished):
        s = datetime.fromisoformat(str(started).replace("Z", "+00:00"))
        f = datetime.fromisoformat(str(finished).replace("Z", "+00:00"))
        try:
            if f < s:
                problems.append("finished_at must not be before started_at")
        except TypeError:
            problems.append("started_at/finished_at timezones must be comparable")
    for key, value in evidence.items():
        if _SECRET_KEY.search(str(key)) and value not in (None, "", False, 0):
            problems.append(f"secret-looking field present: {key}")
    return problems


def validate_golden_binding(binding: Any, golden_path: Any) -> dict[str, Any]:
    """Resolve the golden artifact binding; never invent a golden tree.

    Binding lives in config ``golden_parity.binding`` =
    {reference, fingerprint, file_count}: reference names the frozen
    Studio golden artifact (immutable ref / Director-recorded name),
    fingerprint/file_count are its expected tree fingerprint (checks
    algorithm) and file count, candidate.golden_path is where that
    artifact is materialized locally. Returns status one of:
    "unbound" (absent/null fields -- honest BLOCKED, naming each field),
    "invalid" (malformed fields or golden_path missing/not a directory),
    "mismatch" (well-formed binding, but the materialized tree's
    recomputed fingerprint/file_count differ -- able to FAIL), or
    "bound" (all three verified against the tree itself). GOLD-05
    allowed-differences is a separate Director record; this resolver
    supplies none.
    """
    problems: list[dict[str, Any]] = []
    if not isinstance(binding, dict):
        return {"status": "unbound", "reference": None, "fingerprint": None,
                "file_count": None, "actual_fingerprint": None,
                "actual_file_count": None,
                "problems": [{"field": "golden_parity.binding",
                              "reason": "golden binding unbound: set "
                                        "golden_parity.binding {reference, "
                                        "fingerprint, file_count} for the "
                                        "frozen Studio golden artifact"}]}
    reference = binding.get("reference")
    fingerprint = binding.get("fingerprint")
    file_count = binding.get("file_count")
    if reference is None:
        problems.append({"field": "golden_parity.binding.reference",
                         "reason": "golden artifact reference unbound"})
    elif not (isinstance(reference, str) and reference.strip()):
        problems.append({"field": "golden_parity.binding.reference",
                         "reason": "reference must be a non-empty string "
                                   "naming the frozen golden artifact"})
    if fingerprint is None:
        problems.append({"field": "golden_parity.binding.fingerprint",
                         "reason": "golden fingerprint unbound"})
    elif not (isinstance(fingerprint, str) and _SHA256.match(fingerprint)):
        problems.append({"field": "golden_parity.binding.fingerprint",
                         "reason": "fingerprint must be a sha256 hex digest"})
    if file_count is None:
        problems.append({"field": "golden_parity.binding.file_count",
                         "reason": "golden file_count unbound"})
    elif not (isinstance(file_count, int)
              and not isinstance(file_count, bool) and file_count > 0):
        problems.append({"field": "golden_parity.binding.file_count",
                         "reason": "file_count must be a positive integer"})
    if problems:
        unbound = any("unbound" in p["reason"] for p in problems)
        return {"status": "unbound" if unbound else "invalid",
                "reference": reference, "fingerprint": fingerprint,
                "file_count": file_count, "actual_fingerprint": None,
                "actual_file_count": None, "problems": problems}
    if not golden_path or not os.path.isdir(str(golden_path)):
        return {"status": "invalid", "reference": reference,
                "fingerprint": fingerprint, "file_count": file_count,
                "actual_fingerprint": None, "actual_file_count": None,
                "problems": [{"field": "candidate.golden_path",
                              "reason": "bound golden artifact is not "
                                        f"materialized at {golden_path!r}"}]}
    actual_fp, actual_count = tree_fingerprint_and_count(str(golden_path))
    if actual_fp != fingerprint or actual_count != file_count:
        return {"status": "mismatch", "reference": reference,
                "fingerprint": fingerprint, "file_count": file_count,
                "actual_fingerprint": actual_fp,
                "actual_file_count": actual_count,
                "problems": [{"field": "golden_parity.binding",
                              "reason": "materialized golden tree does not "
                                        "match the bound fingerprint/file_count",
                              "expected_fingerprint": fingerprint,
                              "actual_fingerprint": actual_fp,
                              "expected_file_count": file_count,
                              "actual_file_count": actual_count}]}
    return {"status": "bound", "reference": reference,
            "fingerprint": fingerprint, "file_count": file_count,
            "actual_fingerprint": actual_fp,
            "actual_file_count": actual_count, "problems": []}


class CheckRunner:
    def __init__(self, secrets: SecretManager | None = None) -> None:
        self.secrets = secrets or SecretManager()

    def run(self, definition: dict[str, Any],
            context: dict[str, Any] | None = None) -> dict[str, Any]:
        validate_check_definition(definition)
        definition, unresolved = substitute_placeholders(definition, context or {})
        if unresolved:
            # Zero-unrun-or-named-blocked: an unresolved placeholder is a
            # named blocker, never a silent UNRUN or a guessed value.
            return {
                "id": definition["id"], "status": "BLOCKED",
                "evidence_label": "blocked_missing_context",
                "started_at": now_iso(), "finished_at": now_iso(),
                "duration_ms": 0,
                "details": {"blockers": [
                    {"field": name, "reason": f"context value missing: {name}"}
                    for name in unresolved]},
                "stdout_tail": "", "stderr_tail": "", "exit_code": None,
            }
        kind = definition["kind"]
        if kind not in CHECK_KINDS:
            raise InvalidError(f"unknown check kind: {kind}")
        started = now_iso()
        t0 = datetime.now(timezone.utc)
        try:
            if kind == "file_exists":
                r = self._file_exists(definition)
            elif kind == "file_absent":
                r = self._file_absent(definition)
            elif kind == "file_contains":
                r = self._file_contains(definition)
            elif kind == "file_not_contains":
                r = self._file_not_contains(definition)
            elif kind == "sha256_equals":
                r = self._sha256_equals(definition)
            elif kind == "json_value_equals":
                r = self._json_value_equals(definition)
            elif kind == "command":
                r = self._command(definition)
            elif kind == "http_get":
                r = self._http_get(definition)
            elif kind == "manifest_matches":
                r = self._manifest_matches(definition)
            elif kind == "diff_counts_equal":
                r = self._diff_counts_equal(definition)
            elif kind == "manual_evidence":
                r = self._manual_evidence(definition)
            else:
                r = {"status": "BLOCKED", "details": {"error": f"unimplemented kind: {kind}"}}
        except BlockedError as e:
            r = {"status": "BLOCKED", "details": {"error": e.message, **e.details}}
        except Exception as e:
            r = {"status": "FAIL", "details": {"error": f"{type(e).__name__}: {e}"}}
        t1 = datetime.now(timezone.utc)
        finished = now_iso()
        duration_ms = int((t1 - t0).total_seconds() * 1000)
        stdout_tail = self.secrets.redact(r.get("stdout_tail", ""))
        stderr_tail = self.secrets.redact(r.get("stderr_tail", ""))
        details = self.secrets.redact_obj(r.get("details", {}))
        return {
            "id": definition["id"],
            "status": r["status"],
            "evidence_label": r.get("evidence_label", "checked"),
            "started_at": started,
            "finished_at": finished,
            "duration_ms": duration_ms,
            "details": details,
            "stdout_tail": stdout_tail,
            "stderr_tail": stderr_tail,
            "exit_code": r.get("exit_code"),
        }

    def _param(self, definition: dict[str, Any], name: str) -> Any:
        params = definition.get("parameters") or {}
        if name not in params or params[name] is None:
            raise BlockedError(f"check parameter missing: {name}", field=f"parameters.{name}")
        return params[name]

    def _timeout(self, definition: dict[str, Any]) -> float:
        params = definition.get("parameters") or {}
        if "timeout_seconds" in params and params["timeout_seconds"] is not None:
            return float(params["timeout_seconds"])
        return float(definition["timeout_seconds"])

    def _file_exists(self, d: dict[str, Any]) -> dict[str, Any]:
        path = self._param(d, "path")
        if os.path.exists(path):
            return {"status": "PASS", "evidence_label": "bench_presence",
                "details": {"path": path, "exists": True}}
        return {"status": "FAIL", "evidence_label": "bench_presence",
                "details": {"path": path, "exists": False}}

    def _file_absent(self, d: dict[str, Any]) -> dict[str, Any]:
        path = self._param(d, "path")
        if not os.path.exists(path):
            return {"status": "PASS", "evidence_label": "bench_presence",
                "details": {"path": path, "exists": False}}
        return {"status": "FAIL", "evidence_label": "bench_presence",
                "details": {"path": path, "exists": True}}

    def _file_contains(self, d: dict[str, Any]) -> dict[str, Any]:
        path = self._param(d, "path")
        needle = self._param(d, "needle")
        if not os.path.exists(path):
            raise BlockedError(f"file missing: {path}", field="parameters.path")
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        found = needle in content
        return {"status": "PASS" if found else "FAIL",
                "evidence_label": "bench_presence",
                "details": {"path": path, "found": found}}

    def _file_not_contains(self, d: dict[str, Any]) -> dict[str, Any]:
        path = self._param(d, "path")
        needle = self._param(d, "needle")
        if not os.path.exists(path):
            raise BlockedError(f"file missing: {path}", field="parameters.path")
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        found = needle in content
        return {"status": "FAIL" if found else "PASS",
                "evidence_label": "bench_presence",
                "details": {"path": path, "found": found}}

    def _sha256_equals(self, d: dict[str, Any]) -> dict[str, Any]:
        path = self._param(d, "path")
        expected = self._param(d, "sha256")
        if not os.path.exists(path):
            raise BlockedError(f"file missing: {path}", field="parameters.path")
        h = hashlib.sha256()
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        actual = h.hexdigest()
        return {"status": "PASS" if actual == expected else "FAIL",
                "details": {"path": path, "expected": expected, "actual": actual}}

    def _json_value_equals(self, d: dict[str, Any]) -> dict[str, Any]:
        path = self._param(d, "path")
        pointer = self._param(d, "pointer")
        expected = self._param(d, "expected")
        if not os.path.exists(path):
            raise BlockedError(f"file missing: {path}", field="parameters.path")
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        cur: Any = data
        for part in [p for p in pointer.split("/") if p]:
            if isinstance(cur, dict) and part in cur:
                cur = cur[part]
            elif isinstance(cur, list):
                try:
                    cur = cur[int(part)]
                except Exception:
                    return {"status": "FAIL", "details": {"pointer": pointer, "found": False}}
            else:
                return {"status": "FAIL", "details": {"pointer": pointer, "found": False}}
        return {"status": "PASS" if cur == expected else "FAIL",
                "details": {"pointer": pointer, "actual": cur, "expected": expected}}

    def _command(self, d: dict[str, Any]) -> dict[str, Any]:
        argv = self._param(d, "argv")
        if not isinstance(argv, list) or not argv:
            raise InvalidError("command check requires non-empty argv list")
        timeout = self._timeout(d)
        try:
            proc = subprocess.run(argv, capture_output=True, text=True, timeout=timeout, shell=False,
                                  cwd=(d.get('parameters') or {}).get('cwd') or None)
        except subprocess.TimeoutExpired:
            return {"status": "FAIL", "details": {"timeout": timeout}}
        ok = proc.returncode == 0
        return {
            "status": "PASS" if ok else "FAIL",
            "details": {"argv": argv, "returncode": proc.returncode},
            "stdout_tail": _short(proc.stdout),
            "stderr_tail": _short(proc.stderr),
            "exit_code": proc.returncode,
        }

    def _http_get(self, d: dict[str, Any]) -> dict[str, Any]:
        # D6: status alone never passes. The body must contain the declared
        # needle, and a loopback URL is BLOCKED (not live proof) unless the
        # definition explicitly allows localhost -- bundled live rows do not.
        url = self._param(d, "url")
        expected = self._param(d, "expected_status")
        params = d.get("parameters") or {}
        timeout = self._timeout(d)
        if not url.startswith(("http://", "https://")):
            raise InvalidError("http_get url must be absolute")
        from urllib.parse import urlparse
        host = (urlparse(url).hostname or "").lower().rstrip(".")
        try:
            loopback_host = host == "localhost" or \
                ipaddress.ip_address(host).is_loopback
        except ValueError:
            loopback_host = False
        if (loopback_host or host == "0.0.0.0") \
                and not params.get("allow_localhost"):
            return {"status": "BLOCKED", "evidence_label": "blocked_not_live",
                    "details": {"url": url,
                                "blocker": "live endpoint is loopback; "
                                           "localhost health is not live proof"}}
        # DNS-pinned transport (see pinned_http): resolve once, vet
        # every answer, dial only the vetted IP with Host/SNI/cert
        # name = original host. A public name rebound to a private/
        # loopback/metadata address (or a mixed answer) FAILs
        # without dialing; redirects are never followed, so a 3xx
        # is judged as its own status. Loopback is reachable only
        # via the explicit allow_localhost opt-in above, a private
        # LAN endpoint only via explicit allow_private_network
        # (plaintext LAN checks are private_only, mirroring
        # providers, so they cannot be rebound to the WAN); both
        # still vet every resolved address. Body capped at
        # 1 MB, then sliced to the same first 8192 bytes the old
        # read judged, so needle semantics are unchanged.
        if loopback_host:
            policy = "loopback"
        elif params.get("allow_private_network"):
            policy = "private" if url.startswith("https://") \
                else "private_only"
        else:
            policy = "public"
        try:
            resp = pinned_request("GET", url, timeout=timeout,
                                  policy=policy,
                                  max_body=1_000_000,
                                  field="parameters.url")
        except PinnedHTTPError as e:
            return {"status": "FAIL", "evidence_label": "live_http",
                    "details": {"url": url, "error": e.message,
                                "code": e.code}}
        status = resp.status
        body = resp.body[:8192].decode("utf-8", "replace")
        needle = params.get("expected_body_contains")
        body_ok = needle is None or needle in body
        return {"status": "PASS" if status == expected and body_ok else "FAIL",
                "evidence_label": "live_http",
                "details": {"url": url, "status": status, "expected": expected,
                            "expected_body_contains": needle,
                            "body_contains_expected": body_ok},
                "stdout_tail": _short(body)}

    def _manifest_matches(self, d: dict[str, Any]) -> dict[str, Any]:
        manifest_path = self._param(d, "manifest_path")
        root = self._param(d, "root")
        if not os.path.exists(manifest_path):
            raise BlockedError(f"manifest missing: {manifest_path}", field="parameters.manifest_path")
        with open(manifest_path, "r", encoding="utf-8") as f:
            manifest = json.load(f)
        files = manifest.get("files") or manifest
        if not isinstance(files, list):
            raise InvalidError("manifest files must be a list")
        mismatches = []
        for rec in files:
            path = rec["path"]
            full = os.path.join(root, path)
            if not os.path.exists(full):
                mismatches.append({"path": path, "reason": "missing"})
                continue
            with open(full, "rb") as fh:
                data = fh.read()
            if len(data) != rec["bytes"]:
                mismatches.append({"path": path, "reason": "bytes",
                                   "expected": rec["bytes"], "actual": len(data)})
                continue
            if hashlib.sha256(data).hexdigest() != rec["sha256"]:
                mismatches.append({"path": path, "reason": "sha256"})
        return {"status": "PASS" if not mismatches else "FAIL",
                "details": {"mismatches": mismatches, "count": len(files)}}

    def _manual_evidence(self, d: dict[str, Any]) -> dict[str, Any]:
        """Live/manual proof: PASS only on structured, fingerprint-bound
        evidence (D1). Existence/non-emptiness of a file proves nothing:
        a 1-byte junk file previously passed BUY-03. Missing, unparsable,
        stale-fingerprint, wrong-check, or field-deficient evidence is
        BLOCKED naming every defect; an honest result="fail" record is
        FAIL. Unrun/blocked can never become PASS here.
        """
        params = d.get("parameters") or {}
        blocker = params.get("blocker") or "live evidence required"
        evidence_path = params.get("evidence_path")

        def blocked(problems: list[str]) -> dict[str, Any]:
            return {"status": "BLOCKED",
                    "evidence_label": "blocked_evidence_owed",
                    "details": {"blocker": blocker,
                                "evidence_required":
                                    params.get("evidence_required"),
                                "evidence_path": evidence_path,
                                "required_fields":
                                    params.get("required_fields"),
                                "problems": problems}}

        if not evidence_path or not os.path.isfile(evidence_path):
            return blocked(["evidence file missing"])
        try:
            with open(evidence_path, "r", encoding="utf-8") as f:
                evidence = json.load(f)
        except (OSError, ValueError) as e:
            return blocked([f"evidence is not valid JSON: {e}"])
        problems = validate_manual_evidence(d, evidence)
        if problems:
            return blocked(problems)
        if evidence.get("result") == "fail":
            return {"status": "FAIL", "evidence_label": "structured_evidence",
                    "details": {"evidence_path": evidence_path,
                                "recorded_by": evidence.get("recorded_by"),
                                "recorded_at": evidence.get("recorded_at")}}
        return {"status": "PASS", "evidence_label": "structured_evidence",
                "details": {"evidence_path": evidence_path,
                            "candidate_fingerprint":
                                evidence.get("candidate_fingerprint"),
                            "recorded_by": evidence.get("recorded_by"),
                            "recorded_at": evidence.get("recorded_at"),
                            "evidence_label": evidence.get("evidence_label")}}

    def _diff_counts_equal(self, d: dict[str, Any]) -> dict[str, Any]:
        a = self._param(d, "a")
        b = self._param(d, "b")
        expected = self._param(d, "expected")
        if not (os.path.isdir(a) and os.path.isdir(b)):
            raise BlockedError("diff_counts_equal requires two directories", field="parameters")
        from .inventory import inventory_dir
        ia = {f["path"]: f for f in inventory_dir(a)["files"]}
        ib = {f["path"]: f for f in inventory_dir(b)["files"]}
        common = set(ia) & set(ib)
        differing = sum(1 for p in common if ia[p]["sha256"] != ib[p]["sha256"])
        only_a = len(set(ia) - set(ib))
        only_b = len(set(ib) - set(ia))
        identical = len(common) - differing
        return {"status": "PASS" if differing == expected else "FAIL",
                "details": {"differing": differing, "identical": identical,
                            "only_a": only_a, "only_b": only_b, "expected": expected}}
