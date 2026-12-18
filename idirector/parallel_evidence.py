"""Emit fingerprint-bound L43 parallel-run evidence records from a REAL
dispatch_team result.

Honesty rules (bench is never live):
- Records are copied from the run's own parallel_records (member,
  mode=parallel_team, task_id, started_at, finished_at,
  overlapping_seats computed from actual intervals, shared_state_path);
  nothing is invented here.
- evidence_label "live"/"staging" is refused unless the run itself was
  labelled "live" by the router (real provider routes). A fixture/bench
  run can only emit "bench" records, which the L43 gate definition
  (allowed labels live/staging) will not accept -- those rows stay
  BLOCKED until an own-slot live/staging run produces them. Do not
  place bench records in a gate evidence_root.
- candidate_fingerprint must be a sha256 hex string; when
  candidate_path is given it is recomputed from that tree and must
  match exactly, so evidence cannot be bound to the wrong tree.
"""
from __future__ import annotations

import json
import os
import re
from typing import Any

from .checks import tree_fingerprint
from .db import now_iso
from .errors import BlockedError, InvalidError

_SHA256 = re.compile(r"^[0-9a-f]{64}$")
_LABELS = {"live", "staging", "bench"}


def emit_l43_evidence(dispatch: dict[str, Any], evidence_root: str, *,
                      candidate_fingerprint: str,
                      recorded_by: str,
                      evidence_label: str | None = None,
                      candidate_path: str | None = None) -> list[dict[str, Any]]:
    """Write {evidence_root}/l43-<member>.json per seat from a dispatch
    result; return the records written (with "path" added)."""
    if not isinstance(candidate_fingerprint, str) or not _SHA256.match(candidate_fingerprint):
        raise InvalidError("candidate_fingerprint must be a sha256 hex string",
                           {"field": "candidate_fingerprint"})
    if candidate_path is not None:
        actual = tree_fingerprint(candidate_path)
        if actual != candidate_fingerprint:
            raise BlockedError(
                "candidate_fingerprint does not match candidate tree; "
                "refusing to bind evidence to the wrong tree",
                field="candidate_fingerprint",
                expected=actual, provided=candidate_fingerprint)
    if not recorded_by or not str(recorded_by).strip():
        raise InvalidError("recorded_by must name who recorded the evidence",
                           {"field": "recorded_by"})
    run_label = dispatch.get("evidence_label")
    if evidence_label is None:
        evidence_label = "live" if run_label == "live" else "bench"
    if evidence_label not in _LABELS:
        raise InvalidError(f"evidence_label must be one of {sorted(_LABELS)}",
                           {"field": "evidence_label"})
    if evidence_label in ("live", "staging") and run_label != "live":
        raise BlockedError(
            f"refusing {evidence_label} L43 evidence from a run labelled "
            f"{run_label!r}; live/staging evidence requires a real "
            "own-slot provider run (bench/fixture is never live proof)",
            field="evidence_label", run_evidence_label=run_label)
    records = dispatch.get("parallel_records") or []
    if not records:
        raise BlockedError("dispatch result carries no parallel_records; "
                           "no parallel run to emit evidence from",
                           field="parallel_records")
    if dispatch.get("dispatch_scope") == "subset" or \
            dispatch.get("is_full_team_dispatch") is False or \
            len(records) != 15:
        raise BlockedError(
            "subset dispatch cannot emit L43 evidence: L43 requires all "
            f"15 builder seats, this run dispatched {len(records)}",
            field="dispatch_scope",
            dispatch_scope=dispatch.get("dispatch_scope"),
            seats_dispatched=len(records), builder_seats_total=15)
    os.makedirs(evidence_root, exist_ok=True)
    written: list[dict[str, Any]] = []
    for rec in records:
        member = rec["member"]
        passed = (rec.get("mode") == "parallel_team"
                  and bool(rec.get("overlapping_seats"))
                  and rec.get("verdict") == "accepted")
        evidence = {
            "check_id": f"L43-{member.upper()}-PARALLEL",
            "member": member,
            "mode": rec.get("mode"),
            "task_id": rec.get("task_id"),
            "started_at": rec.get("started_at"),
            "finished_at": rec.get("finished_at"),
            "overlapping_seats": list(rec.get("overlapping_seats") or []),
            "shared_state_path": rec.get("shared_state_path"),
            "candidate_fingerprint": candidate_fingerprint,
            "evidence_label": evidence_label,
            "result": "pass" if passed else "fail",
            "recorded_at": now_iso(),
            "recorded_by": recorded_by,
            "project_id": dispatch.get("project_id"),
            "peak_concurrent": dispatch.get("peak_concurrent"),
            "proseApproved": 0,
        }
        path = os.path.join(evidence_root, f"l43-{member.lower()}.json")
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(evidence, fh, indent=2, sort_keys=True)
            fh.write("\n")
        os.replace(tmp, path)
        written.append({**evidence, "path": path})
    return written
