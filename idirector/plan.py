"""Wave 0 build-plan validator (multi-round design section 2.2).

Maya owns the plan, Owen owns unknowns/provenance, Elias+Clara own the
interface list; the Operator validates deterministically here before any
author wave runs. A plan that fails validation never dispatches: every
rejection is a named rule in ``InvalidError.details["errors"]`` so the
repair task can quote the exact rule that failed.

Plan shape (schema_version "1.0")::

    {"schema_version": "1.0", "plan_id": "...", "project_id": "...",
     "entry": "index.html",
     "organs": [{"name": "dispatch", "owner": "Elias", "verifier": "Soren",
                 "acceptance": ["..."]}],
     "files": [{"path": "idirector/dispatch.py", "organ": "dispatch",
                "owner": "Finn", "verifier": "Devon",
                "kind": "text|blob|pinned", "est_bytes": 44313,
                "depends_on": ["idirector/contracts.py"],
                "interface_refs": ["dispatch.plan.v1"],
                "acceptance": ["..."]}],
     "assets": [{"path": "lib/oss/emscripten-module.wasm",
                 "source": "pinned|vendored|generated", "ref": "oss@<pin>",
                 "license": "...", "owner": "Zoe", "verifier": "Tessa"}],
     "budgets": {"max_waves": 24, "max_calls": 600,
                 "max_repairs_per_task": 2, "max_est_bytes": 20000000},
     "unknowns": [{"question": "...", "owner": "Owen"}]}

Structural guarantees on a valid plan: every path has exactly one owner,
owner != verifier, owners/verifiers are builder seats only (never
Director/Assistant/Operator), every one of the 15 builder seats owns at
least one file/asset and verifies at least one (15/15 is structural, not
hoped), dependencies are planned and acyclic, the entry is planned,
blob/pinned/vendored/generated refs resolve in the caller's registry
(fail closed when no registry is supplied), and estimated size fits the
Director-approved budget. ``plan_sha256`` freezes the plan; any change is
a new revision that must revalidate.
"""
from __future__ import annotations

import hashlib
import json
import re
from typing import Any, Iterable

from .errors import InvalidError
from .models import BUILDER_SEATS

PLAN_SCHEMA_VERSION = "1.0"
FILE_KINDS = {"text", "blob", "pinned"}
ASSET_SOURCES = {"pinned", "vendored", "generated"}
MAX_REPAIRS_PER_TASK = 2
_BUILDERS = set(BUILDER_SEATS)
_DRIVE_RE = re.compile(r"^[A-Za-z]:")


def plan_sha256(plan: dict[str, Any]) -> str:
    """Canonical digest of a plan, independent of key order/whitespace."""
    canonical = json.dumps(plan, sort_keys=True, separators=(",", ":"),
                           ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _path_error(path: Any) -> str | None:
    if not isinstance(path, str) or not path.strip():
        return "path must be a non-empty string"
    if path != path.strip() or "\\" in path or _DRIVE_RE.match(path):
        return f"unsafe path: {path!r}"
    if path.startswith("/") or path.endswith("/"):
        return f"unsafe path: {path!r}"
    parts = path.split("/")
    if any(p in ("", ".", "..") for p in parts):
        return f"unsafe path: {path!r}"
    if "__pycache__" in parts:
        return f"path must not plan build cache: {path!r}"
    return None


def _seat_errors(errors: list[dict[str, Any]], where: str,
                 owner: Any, verifier: Any) -> None:
    for field, seat in (("owner", owner), ("verifier", verifier)):
        if seat not in _BUILDERS:
            errors.append({"rule": "seat_not_builder", "where": where,
                           "field": field, "seat": seat,
                           "detail": f"{where} {field} {seat!r} is not a "
                                     "builder seat (Director/Assistant/"
                                     "Operator/unknown cannot own or "
                                     "verify build work)"})
    if owner is not None and owner == verifier:
        errors.append({"rule": "owner_equals_verifier", "where": where,
                       "seat": owner,
                       "detail": f"{where} owner and verifier are both "
                                 f"{owner!r}"})


def _acceptance_errors(errors: list[dict[str, Any]], where: str,
                       value: Any) -> None:
    if (not isinstance(value, list) or not value
            or not all(isinstance(a, str) and a.strip() for a in value)):
        errors.append({"rule": "acceptance_missing", "where": where,
                       "detail": f"{where} needs a non-empty acceptance "
                                 "list of plain strings"})


def validate_plan(plan: Any, *,
                  registry_refs: Iterable[str] | None = None,
                  approved_max_est_bytes: int | None = None
                  ) -> dict[str, Any]:
    """Validate a Wave 0 plan. Returns the plan plus ``plan_sha256`` and
    ``est_total_bytes``; raises InvalidError naming every failed rule."""
    errors: list[dict[str, Any]] = []

    def fail(rule: str, detail: str, **extra: Any) -> None:
        errors.append({"rule": rule, "detail": detail, **extra})

    if not isinstance(plan, dict):
        raise InvalidError("plan must be an object",
                           {"errors": [{"rule": "plan_not_object",
                                        "detail": "plan must be an object"}]})
    if plan.get("schema_version") != PLAN_SCHEMA_VERSION:
        fail("schema_version",
             f"plan.schema_version must be {PLAN_SCHEMA_VERSION!r}")
    for key in ("plan_id", "project_id", "entry"):
        if not isinstance(plan.get(key), str) or not plan[key].strip():
            fail("missing_field", f"plan.{key} must be a non-empty string",
                 field=key)
    organs = plan.get("organs")
    files = plan.get("files")
    assets = plan.get("assets", [])
    budgets = plan.get("budgets")
    unknowns = plan.get("unknowns", [])
    if not isinstance(organs, list) or not organs:
        fail("organs_missing", "plan.organs must be a non-empty list")
        organs = []
    if not isinstance(files, list) or not files:
        fail("files_missing", "plan.files must be a non-empty list")
        files = []
    if not isinstance(assets, list):
        fail("assets_not_list", "plan.assets must be a list")
        assets = []
    if not isinstance(unknowns, list):
        fail("unknowns_not_list", "plan.unknowns must be a list")
        unknowns = []
    for i, u in enumerate(unknowns):
        if (not isinstance(u, dict)
                or not isinstance(u.get("question"), str)
                or not u["question"].strip()):
            fail("unknown_malformed",
                 f"unknowns[{i}] needs a non-empty question string",
                 where=f"unknowns[{i}]")

    organ_names: set[str] = set()
    for i, organ in enumerate(organs):
        where = f"organs[{i}]"
        if not isinstance(organ, dict):
            fail("organ_not_object", f"{where} must be an object", where=where)
            continue
        name = organ.get("name")
        if not isinstance(name, str) or not name.strip():
            fail("organ_name_missing", f"{where}.name is required", where=where)
        elif name in organ_names:
            fail("duplicate_organ", f"duplicate organ name {name!r}",
                 where=where, organ=name)
        else:
            organ_names.add(name)
            where = f"organ {name!r}"
        _seat_errors(errors, where, organ.get("owner"), organ.get("verifier"))
        _acceptance_errors(errors, where, organ.get("acceptance"))

    registry = set(registry_refs) if registry_refs is not None else None
    seen_paths: dict[str, str] = {}
    owned: set[str] = set()
    verifying: set[str] = set()
    deps: dict[str, list[str]] = {}
    est_total = 0

    def claim_path(where: str, path: Any) -> str | None:
        problem = _path_error(path)
        if problem:
            fail("unsafe_path", f"{where}: {problem}", where=where, path=path)
            return None
        if path in seen_paths:
            fail("duplicate_path",
                 f"path {path!r} planned twice ({seen_paths[path]} and "
                 f"{where}); exactly one owner per path",
                 where=where, path=path)
            return None
        seen_paths[path] = where
        return path

    for i, f in enumerate(files):
        where = f"files[{i}]"
        if not isinstance(f, dict):
            fail("file_not_object", f"{where} must be an object", where=where)
            continue
        path = claim_path(where, f.get("path"))
        if path:
            where = f"file {path!r}"
        _seat_errors(errors, where, f.get("owner"), f.get("verifier"))
        if f.get("owner") in _BUILDERS:
            owned.add(f["owner"])
        if f.get("verifier") in _BUILDERS:
            verifying.add(f["verifier"])
        if f.get("kind") not in FILE_KINDS:
            fail("file_kind", f"{where}.kind must be one of "
                              f"{sorted(FILE_KINDS)}", where=where)
        est = f.get("est_bytes")
        if not isinstance(est, int) or isinstance(est, bool) or est <= 0:
            fail("est_bytes", f"{where}.est_bytes must be a positive int",
                 where=where)
        else:
            est_total += est
        organ = f.get("organ")
        if organ is not None and organ not in organ_names:
            fail("unknown_organ", f"{where} names unplanned organ {organ!r}",
                 where=where, organ=organ)
        _acceptance_errors(errors, where, f.get("acceptance"))
        refs = f.get("interface_refs", [])
        if (not isinstance(refs, list)
                or not all(isinstance(r, str) and r.strip() for r in refs)):
            fail("interface_refs",
                 f"{where}.interface_refs must be a list of strings",
                 where=where)
        dep_list = f.get("depends_on", [])
        if (not isinstance(dep_list, list)
                or not all(isinstance(d, str) for d in dep_list)):
            fail("depends_on", f"{where}.depends_on must be a list of paths",
                 where=where)
            dep_list = []
        if path:
            deps[path] = list(dep_list)
            if path in dep_list:
                fail("dependency_self", f"{where} depends on itself",
                     where=where, path=path)
        if f.get("kind") in ("blob", "pinned"):
            ref = f.get("ref")
            if not isinstance(ref, str) or not ref.strip():
                fail("blob_ref_missing",
                     f"{where} kind {f.get('kind')!r} needs a registry ref",
                     where=where)
            elif registry is None or ref not in registry:
                fail("blob_ref_unresolvable",
                     f"{where} ref {ref!r} does not resolve in the "
                     "registry (fail closed)", where=where, ref=ref)

    for i, a in enumerate(assets):
        where = f"assets[{i}]"
        if not isinstance(a, dict):
            fail("asset_not_object", f"{where} must be an object", where=where)
            continue
        path = claim_path(where, a.get("path"))
        if path:
            where = f"asset {path!r}"
        _seat_errors(errors, where, a.get("owner"), a.get("verifier"))
        if a.get("owner") in _BUILDERS:
            owned.add(a["owner"])
        if a.get("verifier") in _BUILDERS:
            verifying.add(a["verifier"])
        if a.get("source") not in ASSET_SOURCES:
            fail("asset_source", f"{where}.source must be one of "
                                 f"{sorted(ASSET_SOURCES)}", where=where)
        ref = a.get("ref")
        if not isinstance(ref, str) or not ref.strip():
            fail("asset_ref_missing", f"{where} needs a registry ref",
                 where=where)
        elif registry is None or ref not in registry:
            fail("asset_ref_unresolvable",
                 f"{where} ref {ref!r} does not resolve in the registry "
                 "(fail closed)", where=where, ref=ref)
        if a.get("source") == "vendored" and not (
                isinstance(a.get("license"), str) and a["license"].strip()):
            fail("asset_license_missing",
                 f"{where} is vendored and must name its license",
                 where=where)
        est = a.get("est_bytes", 0)
        if not isinstance(est, int) or isinstance(est, bool) or est < 0:
            fail("est_bytes", f"{where}.est_bytes must be a non-negative int",
                 where=where)
        else:
            est_total += est

    entry = plan.get("entry")
    if isinstance(entry, str) and entry.strip() and entry not in seen_paths:
        fail("entry_not_planned", f"entry {entry!r} is not a planned path",
             path=entry)

    for path, dep_list in deps.items():
        for dep in dep_list:
            if dep not in seen_paths:
                fail("dependency_unplanned",
                     f"file {path!r} depends on unplanned path {dep!r}",
                     path=path, dependency=dep)
    # Cycle check over planned file dependencies (iterative DFS).
    state: dict[str, int] = {}

    def visit(node: str, stack: list[str]) -> None:
        state[node] = 1
        for dep in deps.get(node, []):
            if dep not in deps:
                continue
            if state.get(dep) == 1:
                cycle = stack[stack.index(dep):] + [dep] if dep in stack \
                    else [node, dep]
                fail("dependency_cycle",
                     "dependency cycle: " + " -> ".join(cycle),
                     cycle=cycle)
            elif state.get(dep, 0) == 0:
                visit(dep, stack + [dep])
        state[node] = 2

    for node in deps:
        if state.get(node, 0) == 0:
            visit(node, [node])

    for seat in BUILDER_SEATS:
        if seat not in owned:
            fail("seat_owns_nothing",
                 f"builder seat {seat} owns no planned file or asset; "
                 "15/15 contribution is structural", seat=seat)
        if seat not in verifying:
            fail("seat_verifies_nothing",
                 f"builder seat {seat} verifies no planned file or asset; "
                 "15/15 verification is structural", seat=seat)

    if not isinstance(budgets, dict):
        fail("budgets_missing", "plan.budgets must be an object")
        budgets = {}
    for key in ("max_waves", "max_calls"):
        value = budgets.get(key)
        if not isinstance(value, int) or isinstance(value, bool) or value <= 0:
            fail("budget_invalid", f"budgets.{key} must be a positive int",
                 field=key)
    repairs = budgets.get("max_repairs_per_task")
    if (not isinstance(repairs, int) or isinstance(repairs, bool)
            or repairs < 0 or repairs > MAX_REPAIRS_PER_TASK):
        fail("budget_invalid",
             f"budgets.max_repairs_per_task must be 0.."
             f"{MAX_REPAIRS_PER_TASK}", field="max_repairs_per_task")
    cap = approved_max_est_bytes
    if cap is None:
        cap = budgets.get("max_est_bytes")
    if cap is not None:
        if not isinstance(cap, int) or isinstance(cap, bool) or cap <= 0:
            fail("budget_invalid", "max_est_bytes must be a positive int",
                 field="max_est_bytes")
        elif est_total > cap:
            fail("budget_exceeded",
                 f"estimated {est_total} bytes exceeds approved budget "
                 f"{cap} bytes", est_total_bytes=est_total, cap=cap)

    if errors:
        raise InvalidError(
            f"plan rejected: {len(errors)} rule(s) failed: "
            + ", ".join(sorted({e['rule'] for e in errors})),
            {"errors": errors})
    return {**plan, "plan_sha256": plan_sha256(plan),
            "est_total_bytes": est_total}


def ready_tasks(plan: dict[str, Any],
                accepted_paths: Iterable[str]) -> list[str]:
    """Planned file paths whose dependencies are all accepted and which
    are not yet accepted, in plan order. Wave scheduler input; the plan
    must already have passed ``validate_plan``."""
    accepted = set(accepted_paths)
    return [f["path"] for f in plan.get("files", [])
            if f["path"] not in accepted
            and all(d in accepted for d in f.get("depends_on", []))]


def plan_complete(plan: dict[str, Any],
                  accepted_paths: Iterable[str]) -> bool:
    """True only when every planned file and asset path is accepted.
    Partial acceptance is never complete and never bundle-ready."""
    accepted = set(accepted_paths)
    planned = [f["path"] for f in plan.get("files", [])]
    planned += [a["path"] for a in plan.get("assets", [])]
    return bool(planned) and all(p in accepted for p in planned)
