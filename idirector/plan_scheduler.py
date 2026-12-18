"""Pure wave-scheduler rules for plan dispatch (multi-round design 2.3).

Maya/Owen leg: this module is deliberately dependency-free (stdlib only,
no package imports) so the scheduling rules can be benched on their own
and reused unchanged by ``Dispatcher.dispatch_plan``. It decides *what
runs in a wave* and *whether a returned artifact is the planned file*;
it never calls a brain, touches the database, or writes state files.

Rules enforced here, deterministically, before/after any seat call:

- A file is ready only when every ``depends_on`` path is accepted.
- At most one task per owner seat per wave (plan order wins; the rest
  are deferred to a later wave, never dropped).
- A task that has used ``1 + max_repairs_per_task`` attempts is
  exhausted: named, never silently re-dispatched, and its dependents
  stay waiting (never accepted by association).
- Call budget is reserved worst-case before a wave runs: an author
  call plus a verifier call per task. A wave that does not fit is
  trimmed in plan order; when nothing fits the caller stops named
  ``budget_exceeded`` instead of spending past the plan budget.
- Per-wave shared-state keys are ``<plan_id>:wave-<n>:<member>`` so a
  seat's record in wave 2 can never overwrite or impersonate its
  wave 1 record, and the wave's state file is ``<base>.wave<n>``.
- An accepted artifact must deliver exactly the planned path, in the
  planned kind: text (whole or a complete contiguous text_part set),
  or a blob_ref naming the planned ref. Extra/unplanned paths, a
  wrong ref, or an incomplete part set are named errors that override
  a verifier accept (deterministic fail is never verifier-judged).
- Aggregation is complete only when every planned file and asset is
  accepted, there are no conflicts, and every planned owner and
  verifier actually contributed. Partial is labelled with its exact
  fraction and is never complete / bundle-ready. proseApproved is 0.
"""
from __future__ import annotations

import hashlib
from typing import Any, Iterable

CALLS_PER_TASK = 2  # author + verifier, reserved worst-case per attempt


def plan_state_key(plan_id: str, wave: int, member: str) -> str:
    """Shared-state record key for one seat in one wave of one plan."""
    if not isinstance(plan_id, str) or not plan_id.strip():
        raise ValueError("plan_id required for a per-wave state key")
    if isinstance(wave, bool) or not isinstance(wave, int) or wave < 1:
        raise ValueError(f"wave must be a positive int, got {wave!r}")
    if not isinstance(member, str) or not member.strip() or ":" in member:
        raise ValueError(f"member must be a plain seat name, got {member!r}")
    return f"{plan_id.strip()}:wave-{wave}:{member.strip()}"


def wave_shared_state_path(base_path: str, wave: int) -> str:
    """Per-wave state file beside the run's base shared-state path, so
    starting wave n+1 never truncates wave n's records."""
    if not isinstance(base_path, str) or not base_path.strip():
        raise ValueError("base shared-state path required")
    if isinstance(wave, bool) or not isinstance(wave, int) or wave < 1:
        raise ValueError(f"wave must be a positive int, got {wave!r}")
    return f"{base_path}.wave{wave}"


def select_wave(files: list[dict[str, Any]],
                accepted_paths: Iterable[str], *,
                attempts: dict[str, int] | None = None,
                max_attempts: int = 3,
                blocked_paths: Iterable[str] = ()) -> dict[str, Any]:
    """Pick one wave from planned files (assets are resolved
    mechanically by the caller, never seat-authored here).

    Returns {selected, deferred, exhausted, waiting}: selected file
    records in plan order with distinct owners; deferred paths ready
    but held because their owner already has a task this wave;
    exhausted paths out of attempts; waiting paths whose dependencies
    are not all accepted (or that are blocked upstream)."""
    accepted = set(accepted_paths)
    blocked = set(blocked_paths)
    attempts = attempts or {}
    if isinstance(max_attempts, bool) or not isinstance(max_attempts, int) \
            or max_attempts < 1:
        raise ValueError("max_attempts must be a positive int")
    selected: list[dict[str, Any]] = []
    deferred: list[str] = []
    exhausted: list[str] = []
    waiting: list[str] = []
    owners_in_wave: set[str] = set()
    for planned in files:
        path = planned["path"]
        if path in accepted:
            continue
        if attempts.get(path, 0) >= max_attempts:
            exhausted.append(path)
            continue
        deps = planned.get("depends_on") or []
        if path in blocked or any(d not in accepted for d in deps):
            waiting.append(path)
            continue
        owner = planned["owner"]
        if owner in owners_in_wave:
            deferred.append(path)
            continue
        owners_in_wave.add(owner)
        selected.append(planned)
    return {"selected": selected, "deferred": deferred,
            "exhausted": exhausted, "waiting": waiting}


def affordable_wave(selected: list[dict[str, Any]], calls_used: int,
                    max_calls: int, *,
                    calls_per_task: int = CALLS_PER_TASK
                    ) -> dict[str, Any]:
    """Trim a selected wave to the remaining call budget, plan order.

    Reservation is worst-case (author + verifier) so a wave can never
    spend past ``max_calls`` even when every artifact is clean enough
    to earn a verifier call. ``kept`` empty with ``dropped`` non-empty
    means the budget is exhausted: stop named, do not dispatch."""
    if calls_used < 0 or max_calls < 1 or calls_per_task < 1:
        raise ValueError("calls_used >= 0, max_calls >= 1, "
                         "calls_per_task >= 1 required")
    remaining = max_calls - calls_used
    keep = max(0, remaining // calls_per_task)
    kept = list(selected[:keep])
    return {"kept": kept, "dropped": [f["path"] for f in selected[keep:]],
            "reserved_calls": len(kept) * calls_per_task,
            "remaining_calls": remaining}


def _summarize_text(planned_path: str,
                    records: list[dict[str, Any]]) -> dict[str, Any]:
    parts = [r for r in records if r.get("kind") == "text_part"]
    whole = [r for r in records if r.get("kind") != "text_part"]
    if parts and whole:
        return {"errors": [f"plan_kind_mixed:{planned_path} text and "
                           "text_part records for one planned file"]}
    if whole:
        if len(whole) != 1:
            return {"errors": [f"plan_file_duplicate:{planned_path}"]}
        content = whole[0].get("content")
        if not isinstance(content, str) or not content:
            return {"errors": [f"plan_file_content_missing:{planned_path}"]}
        data = content.encode("utf-8")
        return {"errors": [], "sha256": hashlib.sha256(data).hexdigest(),
                "bytes": len(data), "kind": "text"}
    # text_part set: contiguous 0..count-1, exactly one final, one count.
    errors: list[str] = []
    by_index: dict[int, dict[str, Any]] = {}
    counts: set[int] = set()
    finals = 0
    for rec in parts:
        part = rec.get("part") or {}
        index, count, final = part.get("index"), part.get("count"), \
            part.get("final")
        if not isinstance(index, int) or isinstance(index, bool) \
                or not isinstance(count, int) or isinstance(count, bool) \
                or count < 1 or not 0 <= index < count \
                or not isinstance(rec.get("content"), str):
            errors.append(f"text_part_invalid:{planned_path}")
            continue
        counts.add(count)
        finals += 1 if final is True else 0
        prior = by_index.get(index)
        if prior is not None and prior.get("content") != rec["content"]:
            errors.append(f"text_part_duplicate_conflict:"
                          f"{planned_path}:{index}")
        by_index[index] = rec
    if errors:
        return {"errors": errors}
    if len(counts) != 1:
        return {"errors": [f"text_part_count_mismatch:{planned_path}"]}
    count = counts.pop()
    if sorted(by_index) != list(range(count)) or finals != 1 \
            or by_index[count - 1].get("part", {}).get("final") is not True:
        return {"errors": [f"text_part_incomplete:{planned_path} "
                           f"{len(by_index)}/{count} parts"]}
    data = "".join(by_index[i]["content"] for i in range(count)) \
        .encode("utf-8")
    return {"errors": [], "sha256": hashlib.sha256(data).hexdigest(),
            "bytes": len(data), "kind": "text", "parts": count}


def summarize_plan_files(planned: dict[str, Any],
                         artifact_files: list[dict[str, Any]]
                         ) -> dict[str, Any]:
    """Deterministic plan-ownership check for one seat artifact.

    ``planned`` is the plan file/asset record the seat owns;
    ``artifact_files`` are the parsed file records it returned (the
    caller may merge previously stored text_parts in first). Returns
    {errors, sha256, bytes, kind} -- errors non-empty means the
    artifact is rejected no matter what the verifier said."""
    path = planned["path"]
    kind = planned.get("kind") or ("asset" if "source" in planned
                                   else "text")
    records = [f for f in artifact_files if isinstance(f, dict)]
    errors: list[str] = []
    for rec in records:
        if rec.get("path") != path:
            errors.append(f"plan_path_unplanned:{rec.get('path')!r} "
                          f"(seat owns only {path})")
    mine = [r for r in records if r.get("path") == path]
    if not mine:
        errors.append(f"plan_file_missing:{path}")
        return {"errors": errors}
    if errors:
        return {"errors": errors}
    if kind == "text":
        if any(r.get("kind") in ("blob_ref", "blob_b64")
               or r.get("encoding") == "base64" for r in mine):
            return {"errors": [f"plan_kind_mismatch:{path} planned text, "
                               "delivered binary/blob"]}
        return _summarize_text(path, mine)
    # blob / pinned file or asset: reference only, planned ref exact.
    if len(mine) != 1 or mine[0].get("kind") != "blob_ref":
        return {"errors": [f"plan_kind_mismatch:{path} planned {kind}, "
                           "deliver one blob_ref record, never bytes"]}
    blob = mine[0].get("blob") or {}
    planned_ref = planned.get("ref")
    if planned_ref and blob.get("ref") != planned_ref:
        return {"errors": [f"plan_blob_ref_mismatch:{path} planned ref "
                           f"{planned_ref!r}, delivered "
                           f"{blob.get('ref')!r}"]}
    sha, size = blob.get("sha256"), blob.get("bytes")
    if not isinstance(sha, str) or len(sha) != 64 \
            or not isinstance(size, int) or isinstance(size, bool) \
            or size <= 0:
        return {"errors": [f"plan_blob_ref_invalid:{path}"]}
    return {"errors": [], "sha256": sha, "bytes": size, "kind": kind}


def plan_aggregation(plan: dict[str, Any],
                     accepted_records: dict[str, dict[str, Any]],
                     conflicts: list[dict[str, Any]] | None = None
                     ) -> dict[str, Any]:
    """Operator aggregation for a plan run. Complete only when every
    planned file and asset is accepted at this plan revision, no
    conflicts stand, and every planned owner and verifier contributed
    (with a valid plan that is the full 15/15, structurally)."""
    planned = list(plan.get("files") or []) + list(plan.get("assets") or [])
    planned_paths = [p["path"] for p in planned]
    accepted = [p for p in planned_paths if p in accepted_records]
    missing = [p for p in planned_paths if p not in accepted_records]
    owners_planned = {p["owner"] for p in planned}
    verifiers_planned = {p["verifier"] for p in planned}
    owners_done = {accepted_records[p]["owner"] for p in accepted
                   if accepted_records[p].get("owner")}
    verifiers_done = {accepted_records[p]["verifier"] for p in accepted
                      if accepted_records[p].get("verifier")}
    conflicts = list(conflicts or [])
    complete = bool(planned_paths) and not missing and not conflicts \
        and owners_done == owners_planned \
        and verifiers_done == verifiers_planned
    return {
        "plan_id": plan.get("plan_id"),
        "accepted_count": len(accepted),
        "rejected_count": len(missing),
        "total": len(planned_paths),
        "accepted_fraction": f"{len(accepted)}/{len(planned_paths)}",
        "complete": complete,
        "missing_paths": missing,
        "conflicts": conflicts,
        "owners_contributed": sorted(owners_done),
        "owners_missing": sorted(owners_planned - owners_done),
        "verifiers_contributed": sorted(verifiers_done),
        "verifiers_missing": sorted(verifiers_planned - verifiers_done),
        "proseApproved": 0,
    }
