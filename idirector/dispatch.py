"""Project/task lifecycle, queue, claims/leases/heartbeats, parallel team execution orchestration per packet 07."""
from __future__ import annotations
import base64
import binascii
import hashlib
import json
import os
import tempfile
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any

from .db import Database, now_iso
from .events import EventLog
from .errors import InvalidError, BlockedError
from .models import ProjectStatus, TaskStatus
from .teams import require_owner_verifier, require_seat, builder_seats
from .contracts import (finish_reason_error, parse_deliverable_contract,
                        validate_seat_artifact)
from .blobs import (BLOB_B64_MAX_BYTES, assemble_text_parts,
                    validate_blob_ref, validate_text_part)
from .reviews import parse_structured_review
from .plan import plan_complete, ready_tasks, validate_plan
from .plan_scheduler import (affordable_wave, plan_aggregation,
                             plan_state_key, select_wave,
                             summarize_plan_files,
                             wave_shared_state_path)


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def _iso_ms() -> str:
    """ISO-8601 UTC with millisecond precision (overlap evidence needs
    sub-second resolution; db.now_iso is second-precision)."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def compute_overlapping_seats(records: list[dict[str, Any]]) -> dict[str, list[str]]:
    """member -> sorted other members whose [started, finished) monotonic
    interval actually overlaps theirs. Computed from recorded intervals
    only; never asserted."""
    out: dict[str, list[str]] = {}
    for rec in records:
        others = []
        for other in records:
            if other["member"] == rec["member"]:
                continue
            if (rec["_started_mono"] < other["_finished_mono"]
                    and other["_started_mono"] < rec["_finished_mono"]):
                others.append(other["member"])
        out[rec["member"]] = sorted(others)
    return out


class SharedTeamState:
    """One JSON file shared by all seats of a parallel team run.

    Every seat writes its own record (member, mode=parallel_team,
    task_id, started_at, finished_at, status/verdict) under a lock with
    atomic replace, so concurrent writers cannot tear the file or lose
    each other's records. overlapping_seats is filled in at finalize()
    from the recorded monotonic intervals."""

    def __init__(self, path: str, project_id: str, *,
                 wave: int | None = None,
                 plan_id: str | None = None) -> None:
        self.path = os.path.abspath(path)
        self.wave = wave
        self.plan_id = plan_id
        self._lock = threading.Lock()
        self._records: dict[str, dict[str, Any]] = {}
        self._data: dict[str, Any] = {
            "project_id": project_id,
            "mode": "parallel_team",
            "shared_state_path": self.path,
            "proseApproved": 0,
            "seats": {},
        }
        if wave is not None:
            # Per-wave state: records are keyed
            # "<plan_id>:wave-<n>:<member>" (plan_scheduler) so one
            # wave's record can never overwrite another wave's, even
            # for the same seat. Legacy single-wave runs keep the
            # plain member keys and exact legacy record shape.
            self._data["wave"] = wave
            self._data["plan_id"] = plan_id
            self._data["mode"] = "plan_wave"
        parent = os.path.dirname(self.path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with self._lock:
            self._write_locked()

    def _write_locked(self) -> None:
        tmp = f"{self.path}.tmp-{os.getpid()}-{threading.get_ident()}"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(self._data, fh, indent=2, sort_keys=True)
            fh.write("\n")
        os.replace(tmp, self.path)

    @staticmethod
    def _public(rec: dict[str, Any]) -> dict[str, Any]:
        return {k: v for k, v in rec.items() if not k.startswith("_")}

    def _key(self, member: str) -> str:
        if self.wave is None:
            return member
        return plan_state_key(self.plan_id or "", self.wave, member)

    def record_start(self, member: str, task_id: str) -> None:
        rec = {
            "member": member,
            "mode": "parallel_team",
            "task_id": task_id,
            "started_at": _iso_ms(),
            "finished_at": None,
            "overlapping_seats": [],
            "shared_state_path": self.path,
            "status": "working",
            "verdict": None,
            "_started_mono": time.monotonic(),
            "_finished_mono": None,
        }
        key = self._key(member)
        if self.wave is not None:
            rec.update({"wave": self.wave, "plan_id": self.plan_id,
                        "state_key": key})
        with self._lock:
            self._records[key] = rec
            self._data["seats"][key] = self._public(rec)
            self._write_locked()

    def record_finish(self, member: str, status: str, verdict: str | None) -> None:
        key = self._key(member)
        with self._lock:
            rec = self._records[key]
            rec["finished_at"] = _iso_ms()
            rec["_finished_mono"] = time.monotonic()
            rec["status"] = status
            rec["verdict"] = verdict
            rec["duration_ms"] = round(
                (rec["_finished_mono"] - rec["_started_mono"]) * 1000, 3)
            self._data["seats"][key] = self._public(rec)
            self._write_locked()

    def finalize(self, seat_order: list[str], peak_concurrent: int) -> list[dict[str, Any]]:
        """Compute overlapping_seats from actual intervals, persist, and
        return public records in seat order."""
        with self._lock:
            records = [self._records[self._key(m)] for m in seat_order
                       if self._key(m) in self._records]
            overlaps = compute_overlapping_seats(records)
            for rec in records:
                rec["overlapping_seats"] = overlaps[rec["member"]]
                self._data["seats"][self._key(rec["member"])] = \
                    self._public(rec)
            self._data["peak_concurrent"] = peak_concurrent
            self._data["finalized_at"] = _iso_ms()
            self._write_locked()
            return [self._public(r) for r in records]

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return json.loads(json.dumps(self._data))


class AggregationRefusedError(BlockedError):
    """Operator aggregation refused: fewer than 2 accepted artifacts.
    Prose never counts as accepted (proseApproved stays 0)."""

    code = "aggregation_refused"
    http_status = 409


class Dispatcher:
    def __init__(self, db: Database, events: EventLog, router=None) -> None:
        self.db = db
        self.events = events
        self.router = router

    # ---- project lifecycle ----
    def create_project(self, title: str, director_intent: str, actor: str = "Director") -> dict[str, Any]:
        if actor != "Director":
            raise InvalidError("only Director creates a project from intent",
                               {"field": "actor", "actor": actor})
        if not title or not title.strip():
            raise InvalidError("title required", {"field": "title"})
        if not director_intent or not director_intent.strip():
            raise InvalidError("director_intent required", {"field": "director_intent"})
        pid = _uid("proj")
        p = self.db.create_project(pid, title.strip(), director_intent)
        self.events.record("project.created", actor, "project", pid, {"title": title})
        return p

    def augment(self, pid: str, augment_fn, actor: str = "Assistant") -> dict[str, Any]:
        if actor != "Assistant":
            raise InvalidError("only Assistant augments Director intent",
                               {"field": "actor", "actor": actor})
        p = self.db.get_project(pid)
        result = augment_fn(p["director_intent"], project_id=pid)
        updated = self.db.update_project(
            pid, p["revision"],
            augmented_spec=result["augmented_spec"],
            unknowns=result["unknowns"],
            status=ProjectStatus.AUGMENTED.value,
        )
        self.events.record("project.augmented", actor, "project", pid,
                           {"unknowns_count": len(result["unknowns"])}, revision=updated["revision"])
        return updated

    def approve_intent(self, pid: str, actor: str = "Director") -> dict[str, Any]:
        if actor != "Director":
            raise InvalidError("only Director approves intent",
                               {"field": "actor", "actor": actor})
        p = self.db.get_project(pid)
        if p["status"] not in (ProjectStatus.AUGMENTED.value, ProjectStatus.DRAFT.value):
            raise InvalidError(f"cannot approve intent in status {p['status']}")
        updated = self.db.update_project(pid, p["revision"], status=ProjectStatus.INTENT_APPROVED.value)
        self.events.record("project.intent_approved", actor, "project", pid, revision=updated["revision"])
        return updated

    # ---- task lifecycle ----
    def create_task(self, project_id: str, title: str, kind: str, owner: str, verifier: str,
                    actor: str = "Operator") -> dict[str, Any]:
        if actor != "Operator":
            raise InvalidError("only Operator creates team tasks",
                               {"field": "actor", "actor": actor})
        p = self.db.get_project(project_id)
        if p["status"] not in (ProjectStatus.INTENT_APPROVED.value, ProjectStatus.DISPATCHING.value,
                               ProjectStatus.WORKING.value, ProjectStatus.REPAIR.value):
            raise InvalidError(f"cannot create task in project status {p['status']}")
        require_owner_verifier(owner, verifier)
        tid = _uid("task")
        t = self.db.create_task(tid, project_id, title, kind, owner, verifier)
        self.events.record("task.created", actor, "task", tid,
                           {"project_id": project_id, "owner": owner, "verifier": verifier})
        if p["status"] == ProjectStatus.INTENT_APPROVED.value:
            self.db.update_project(project_id, p["revision"], status=ProjectStatus.DISPATCHING.value)
        return t

    def claim(self, task_id: str, seat: str, lease_seconds: int = 120) -> dict[str, Any]:
        require_seat(seat, "seat")
        t = self.db.get_task(task_id)
        if t["status"] not in (TaskStatus.QUEUED.value, TaskStatus.REPAIR.value):
            raise InvalidError(f"task {task_id} not claimable in status {t['status']}")
        if t["owner"] != seat:
            raise InvalidError(f"seat {seat} is not owner of task {task_id}")
        lease_id = _uid("lease")
        updated = self.db.update_task(
            task_id, t["revision"],
            status=TaskStatus.CLAIMED.value, lease_id=lease_id, heartbeat_at=now_iso(),
        )
        self.events.record("task.claimed", seat, "task", task_id, {"lease_id": lease_id}, revision=updated["revision"])
        return updated

    def heartbeat(self, task_id: str, lease_id: str) -> dict[str, Any]:
        t = self.db.get_task(task_id)
        if t["lease_id"] != lease_id:
            raise InvalidError("lease mismatch on heartbeat")
        if t["status"] not in (TaskStatus.CLAIMED.value, TaskStatus.WORKING.value):
            raise InvalidError(f"heartbeat not accepted in status {t['status']}")
        updated = self.db.update_task(task_id, t["revision"], heartbeat_at=now_iso())
        return updated

    def complete(self, task_id: str, lease_id: str, output: dict[str, Any] | None = None) -> dict[str, Any]:
        t = self.db.get_task(task_id)
        if t["lease_id"] != lease_id:
            raise InvalidError("lease mismatch on complete")
        if t["status"] not in (TaskStatus.CLAIMED.value, TaskStatus.WORKING.value):
            raise InvalidError(f"cannot complete in status {t['status']}")
        updated = self.db.update_task(
            task_id, t["revision"],
            status=TaskStatus.SUBMITTED.value, lease_id=None, heartbeat_at=None,
        )
        self.events.record("task.submitted", t["owner"], "task", task_id,
                           {"output": output or {}}, revision=updated["revision"])
        return updated

    def pump_queued(self) -> list[dict[str, Any]]:
        """Look for queued tasks whose owner is available. This method only observes; actual work happens in the runner."""
        out = []
        for t in self.db.list_tasks():
            if t["status"] == TaskStatus.QUEUED.value:
                out.append(t)
        return out

    def list_tasks(self) -> list[dict[str, Any]]:
        return self.db.list_tasks()

    def get_task(self, task_id: str) -> dict[str, Any]:
        return self.db.get_task(task_id)

    # ---- team dispatch (provider-agnostic) ----
    def _missing(self, e: BlockedError) -> list[str]:
        details = getattr(e, "details", {}) or {}
        out: list[str] = []
        field = details.get("field")
        if field:
            out.append(str(field))
        missing = details.get("missing")
        if isinstance(missing, list):
            out.extend(str(x) for x in missing)
        return out or ["providers"]

    @staticmethod
    def _loads_json(content: Any) -> Any:
        if not isinstance(content, str):
            return None
        text = content.strip()
        if text.startswith("```"):
            text = text[3:]
            if text.endswith("```"):
                text = text[:-3]
            text = text.strip()
            nl = text.find("\n")
            if nl != -1 and text[:nl].strip().lower() in ("json", ""):
                text = text[nl + 1:]
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            return None

    def _parse_artifact_files(self, content: Any) -> list[dict[str, Any]]:
        """Parsed files when the artifact JSON provides them:
        {"files":[{"path","content"}]}, {"files":{path:content}},
        {"artifact":{"files":[...]}}, or a single {"path","content"}.
        Only string path/content pairs are kept; paths are validated
        again at bundle-write time."""
        data = self._loads_json(content)
        if not isinstance(data, dict):
            return []
        raw: Any = data.get("files")
        if raw is None and isinstance(data.get("artifact"), dict):
            raw = data["artifact"].get("files")
        pairs: list[tuple[Any, Any]] = []
        if isinstance(raw, list):
            for item in raw:
                if isinstance(item, dict):
                    pairs.append((item.get("path"), item))
        elif isinstance(raw, dict):
            pairs.extend((k, {"path": k, "content": v}) for k, v in raw.items())
        elif isinstance(data.get("path"), str) and isinstance(data.get("content"), str):
            pairs.append((data["path"], data))
        files: list[dict[str, Any]] = []
        total = 0
        for path, item in pairs:
            if not isinstance(path, str) or not path.strip():
                continue
            if item.get("kind") == "text_part":
                if validate_text_part(item):
                    continue
                encoded = item["content"].encode("utf-8")
                total += len(encoded)
                if total > 25_000_000:
                    break
                files.append({
                    "path": path.strip(), "kind": "text_part",
                    "part": dict(item["part"]), "content": item["content"],
                    "sha256": hashlib.sha256(encoded).hexdigest(),
                    "bytes": len(encoded),
                })
                continue
            if item.get("kind") == "blob_ref":
                if validate_blob_ref(item):
                    continue
                blob = item["blob"]
                files.append({
                    "path": path.strip(), "kind": "blob_ref",
                    "blob": dict(blob), "sha256": blob["sha256"],
                    "bytes": blob["bytes"],
                })
                continue
            if item.get("encoding") == "base64" or "content_b64" in item:
                raw_b64 = item.get("content_b64")
                if item.get("encoding") != "base64" or not isinstance(raw_b64, str):
                    continue
                try:
                    decoded = base64.b64decode(raw_b64.strip(), validate=True)
                except (binascii.Error, ValueError):
                    continue
                if not decoded or len(decoded) > 5_000_000:
                    continue
                if item.get("kind") == "blob_b64" and \
                        len(decoded) > BLOB_B64_MAX_BYTES:
                    continue
                digest = hashlib.sha256(decoded).hexdigest()
                if item.get("sha256") is not None and item.get("sha256") != digest:
                    continue
                if item.get("bytes") is not None and item.get("bytes") != len(decoded):
                    continue
                total += len(decoded)
                if total > 25_000_000:
                    break
                files.append({
                    "path": path.strip(), "encoding": "base64",
                    "kind": item.get("kind") or "blob_b64",
                    "content_b64": base64.b64encode(decoded).decode("ascii"),
                    "sha256": digest, "bytes": len(decoded),
                })
                continue
            file_content = item.get("content")
            if not isinstance(file_content, str):
                continue
            encoded = file_content.encode("utf-8")
            total += len(encoded)
            if total > 25_000_000:
                break
            files.append({
                "path": path.strip(),
                "content": file_content,
                "sha256": hashlib.sha256(encoded).hexdigest(),
                "bytes": len(encoded),
            })
        return files

    def _aggregate(self, project_id: str, artifacts: list[dict[str, Any]],
                   actor: str = "Operator",
                   min_accepted: int = 2) -> dict[str, Any]:
        """Operator aggregation: merged manifest entries for accepted
        artifacts only. Refuses (named error) below 2 accepted. A partial
        aggregation (e.g. 2/15) is labelled complete=False with its exact
        fraction and the incomplete seats named; only accepted == total
        is complete, and only a complete full-team aggregation may land
        a project in bundle_ready (see api._dispatch_project)."""
        entries = []
        for art in artifacts:
            if art.get("verdict") != "accepted":
                continue
            entries.append({
                "seat": art["seat"],
                "task_id": art["task_id"],
                "task": art["task_id"],
                "sha256": art["content_sha256"],
                "sha": art["content_sha256"],
                "verdict": art["verdict"],
                "files": [{"path": f["path"], "sha256": f["sha256"], "bytes": f["bytes"]}
                          for f in art.get("files", [])],
            })
        accepted = len(entries)
        incomplete = [art["seat"] for art in artifacts
                      if art.get("verdict") != "accepted"]
        aggregation = {
            "actor": actor,
            "project_id": project_id,
            "entries": entries,
            "accepted_count": accepted,
            "rejected_count": len(artifacts) - accepted,
            "total": len(artifacts),
            "accepted_fraction": f"{accepted}/{len(artifacts)}",
            "complete": bool(artifacts) and accepted == len(artifacts),
            "incomplete_seats": incomplete,
            "proseApproved": 0,
        }
        if accepted < min_accepted:
            self.events.record("operator.aggregation_refused", actor, "project",
                               project_id, aggregation)
            raise AggregationRefusedError(
                f"Operator aggregation refused: fewer than {min_accepted} "
                f"accepted artifacts (accepted={accepted}, "
                f"required={min_accepted})",
                field="aggregation.accepted_count",
                accepted_count=accepted, required=min_accepted,
                rejected_count=aggregation["rejected_count"],
                entries=entries, proseApproved=0,
            )
        self.events.record("operator.aggregation", actor, "project", project_id, aggregation)
        return aggregation

    def _parse_review(self, content: Any,
                      require_checks: bool = False) -> dict[str, Any]:
        """Structured review only (see reviews.parse_structured_review).
        Prose reviews are rejected; proseApproved is always 0."""
        return parse_structured_review(content, require_checks=require_checks)

    @staticmethod
    def _contract_block(seat: str, contract: dict[str, Any] | None) -> str:
        """Exact deliverable contract text shared by seat, verifier, and
        repair prompts so all three judge/produce against the same spec."""
        if not contract:
            return ("Contract: return a JSON object with keys artifact, files "
                    "(list of {path, content}), checks (non-empty list naming "
                    "verifications performed), summary. artifact must not name "
                    "a file that is not in files. summary must claim only what "
                    "the file contents support. Binary files use {path, encoding:\"base64\", content_b64, sha256, bytes} with strict base64. "
                    "Files over 24,576 bytes use text_part records {path, kind:\"text_part\", part:{index,count,final}, content} (content <=24,576 UTF-8 bytes, contiguous parts, exactly one final). "
                    "Pinned/generated/vendored assets use blob_ref records {path, kind:\"blob_ref\", blob:{sha256,bytes,media_type,source,ref}} -- reference only, never inline bytes. Binary png/jpg/jpeg/ico/wasm only. Paths are relative, no .. or duplicates. No secret keys in any file or summary. SVG carries no script, handlers, or external href. A truncated (finish_reason length) artifact is rejected deterministically. No prose outside JSON.")
        # State only the terms the parsed contract actually stated.
        # Inventing a path or file count the objective never ordered
        # prompts seats/verifiers against a spec that does not exist
        # (parse_deliverable_contract's no-invented-contract rule).
        path = contract.get("path")
        count = contract.get("file_count")
        cap = contract.get("content_max_words")
        scap = contract.get("summary_max_words")
        lines = ["Contract (exact, machine-checked): return a JSON object "
                 "with keys artifact, files (list of {path, content}), "
                 "checks (non-empty list naming verifications performed), "
                 "summary."]
        if count is not None and path:
            lines.append(f"files contains exactly {count} file"
                         f"{'s' if count != 1 else ''} at path {path}.")
        elif count is not None:
            lines.append(f"files contains exactly {count} file"
                         f"{'s' if count != 1 else ''}; choose the path"
                         f"{'s' if count != 1 else ''} yourself and name "
                         "the delivered file in artifact.")
        elif path:
            lines.append(f"files must include a file at path {path}.")
        if cap:
            lines.append(f"File content is at most {cap} words (aim for "
                         f"{max(1, cap // 2)}-{cap} words: a complete bounded "
                         "contribution, not a fragment).")
        if scap:
            lines.append(f"summary is at most {scap} words and claims only what "
                         "the file content itself says; do not claim a UI, "
                         "storage, or implementation that is not in the file.")
        if path:
            lines.append(
                'Exact shape: {"artifact": "' + path + '", "files": [{"path": "'
                + path + '", "content": "<contribution>"}], "checks": '
                '["path exact", "word count within cap", "summary matches content"], '
                '"summary": "<short summary>"}')
            lines.append("artifact must be exactly " + path + ".")
        else:
            lines.append("artifact must not name a file that is not in "
                         "files. summary must claim only what the file "
                         "contents support.")
        lines.append("checks must be a non-empty list. No prose outside JSON.")
        return " ".join(lines)

    def dispatch_rounds(self, project_id: str, rounds: list[dict[str, Any]],
                        router: Any, *, actor: str = "Operator",
                        shared_state_path: str | None = None,
                        max_workers: int | None = None,
                        max_output_tokens: int | None = None) -> dict[str, Any]:
        """Sequenced multi-round dispatch (self-build organ).

        Each round is {objective, seats?, deliverable?, ownership?,
        supersedes?}: rounds run in order, each a full dispatch_team
        (parallel seats, verifier, one repair retry, aggregation).
        ownership maps seat -> allowed path prefixes; an accepted file
        outside its seat's prefixes is a named conflict, never merged
        silently. Merged files are tracked path -> sha/seat/round; a
        later round delivering different bytes at a merged path is a
        conflict unless that round declares supersedes=True, in which
        case the replacement is recorded. complete only when every
        round's aggregation is complete and there are no conflicts.
        A subset union is labelled subset, never full-team proof.
        """
        if actor != "Operator":
            raise InvalidError("only Operator dispatches the team",
                               {"field": "actor", "actor": actor})
        if not isinstance(rounds, list) or not (1 <= len(rounds) <= 12):
            raise InvalidError("rounds must be a list of 1..12 round objects",
                               {"field": "rounds"})
        round_results: list[dict[str, Any]] = []
        all_artifacts: list[dict[str, Any]] = []
        merged: dict[str, dict[str, Any]] = {}
        conflicts: list[dict[str, Any]] = []
        superseded: list[dict[str, Any]] = []
        union_seats: set[str] = set()
        part_records: dict[str, list[dict[str, Any]]] = {}
        part_owner: dict[str, tuple[str, int]] = {}
        for idx, spec in enumerate(rounds, start=1):
            if not isinstance(spec, dict) or not str(spec.get("objective") or "").strip():
                raise InvalidError(f"round {idx} requires a non-empty objective",
                                   {"field": "rounds", "round": idx})
            ownership = spec.get("ownership") or {}
            if not isinstance(ownership, dict):
                raise InvalidError(f"round {idx} ownership must be an object",
                                   {"field": "rounds.ownership", "round": idx})
            state_path = (f"{shared_state_path}.round{idx}"
                          if shared_state_path else None)
            result = self.dispatch_team(
                project_id, str(spec["objective"]), router, actor=actor,
                seats=spec.get("seats"),
                deliverable=str(spec.get("deliverable") or "structured artifact"),
                shared_state_path=state_path, max_workers=max_workers,
                max_output_tokens=spec.get("max_output_tokens",
                                           max_output_tokens))
            union_seats.update(result.get("seats") or [])
            for art in result.get("artifacts", []):
                art = {**art, "round": idx}
                all_artifacts.append(art)
                if art.get("verdict") != "accepted":
                    continue
                seat = str(art.get("seat"))
                prefixes = ownership.get(seat)
                for f in art.get("files", []):
                    path = str(f.get("path") or "")
                    if prefixes is not None and not any(
                            path == pre or path.startswith(str(pre).rstrip("/") + "/")
                            for pre in prefixes):
                        conflicts.append({"round": idx, "seat": seat,
                                          "path": path,
                                          "reason": "outside_ownership"})
                        continue
                    if f.get("kind") == "text_part":
                        part_records.setdefault(path, []).append(f)
                        part_owner[path] = (seat, idx)
                        try:
                            self.db.record_part(project_id, f, seat=seat)
                        except Exception:
                            conflicts.append({"round": idx, "seat": seat,
                                              "path": path,
                                              "reason": "text_part_duplicate_conflict"})
                        continue
                    prior = merged.get(path)
                    if prior and prior["sha256"] != f.get("sha256"):
                        if spec.get("supersedes") is True:
                            superseded.append({"path": path,
                                               "from_round": prior["round"],
                                               "to_round": idx,
                                               "seat": seat})
                            merged[path] = {"sha256": f.get("sha256"),
                                            "bytes": f.get("bytes"),
                                            "seat": seat, "round": idx}
                        else:
                            conflicts.append({"round": idx, "seat": seat,
                                              "path": path,
                                              "reason": "path_collision",
                                              "prior_round": prior["round"]})
                        continue
                    merged[path] = {"sha256": f.get("sha256"),
                                    "bytes": f.get("bytes"),
                                    "seat": seat, "round": idx}
            round_results.append({
                "round": idx,
                "objective": str(spec["objective"]),
                "seats": result.get("seats"),
                "dispatch_scope": result.get("dispatch_scope"),
                "aggregation": result.get("aggregation"),
                "seat_failures": result.get("seat_failures"),
            })
        for path, records in sorted(part_records.items()):
            seat, idx = part_owner[path]
            try:
                assembled = assemble_text_parts(records)
            except InvalidError as exc:
                conflicts.append({"round": idx, "seat": seat, "path": path,
                                  "reason": "text_part_incomplete",
                                  "detail": str(exc)})
                continue
            prior = merged.get(path)
            if prior and prior["sha256"] != assembled["sha256"]:
                conflicts.append({"round": idx, "seat": seat, "path": path,
                                  "reason": "path_collision"})
                continue
            merged[path] = {"sha256": assembled["sha256"],
                            "bytes": assembled["bytes"], "seat": seat,
                            "round": idx, "kind": "text",
                            "parts": assembled["parts"]}
        accepted = sum(1 for a in all_artifacts if a.get("verdict") == "accepted")
        rounds_complete = all(
            (r.get("aggregation") or {}).get("complete") for r in round_results)
        complete = bool(round_results) and rounds_complete and not conflicts
        all_builders = builder_seats()
        is_full = union_seats == set(all_builders)
        aggregation = {
            "actor": actor, "project_id": project_id,
            "accepted_count": accepted,
            "rejected_count": len(all_artifacts) - accepted,
            "total": len(all_artifacts),
            "accepted_fraction": f"{accepted}/{len(all_artifacts)}",
            "complete": complete,
            "incomplete_seats": sorted({str(a.get("seat")) for a in all_artifacts
                                        if a.get("verdict") != "accepted"}),
            "rounds": len(round_results),
            "conflicts": conflicts, "superseded": superseded,
            "proseApproved": 0,
        }
        self.events.record("operator.multi_round", actor, "project",
                           project_id, aggregation)
        return {
            "project_id": project_id, "mode": "multi_round_team",
            "dispatch_scope": "multi_round_full_team" if is_full else "multi_round_subset",
            "is_full_team_dispatch": is_full,
            "builder_seats_total": len(all_builders),
            "seats_dispatched": len(union_seats),
            "seats": sorted(union_seats),
            "missing_builder_seats": [s for s in all_builders
                                      if s not in union_seats],
            "rounds": round_results, "artifacts": all_artifacts,
            "merged_files": merged, "conflicts": conflicts,
            "superseded": superseded, "complete": complete,
            "aggregation": aggregation, "proseApproved": 0,
        }


    def dispatch_team(self, project_id: str, objective: str, router: Any, *,
                      actor: str = "Operator", seats: list[str] | None = None,
                      deliverable: str = "structured artifact",
                      shared_state_path: str | None = None,
                      max_workers: int | None = None,
                      max_output_tokens: int | None = None,
                      assignments: dict[str, dict[str, Any]] | None = None,
                      wave: int | None = None,
                      plan_id: str | None = None,
                      max_attempts: int = 2,
                      min_accepted: int = 2) -> dict[str, Any]:
        """Dispatch all named builder seats CONCURRENTLY (thread pool, one
        worker per seat by default) through the configured provider router.
        Tasks/contracts/claims are created first, then every seat runs in
        parallel; each seat records started_at/finished_at in the shared
        state file and overlapping_seats is computed from the actual
        intervals. Writes contracts, artifacts, reviews; proseApproved
        stays 0; every seat route is ledgered by the router.
        Owning-seat repair loop: a rejected seat gets the reviewer's
        structured feedback (checks/reasons) and ONE bounded retry,
        then re-review by the same verifier. Accepted/rejected reasons
        are recorded per attempt; prose never counts as accepted.
        One seat's failure is recorded against that seat and does not
        kill the others; if EVERY seat is blocked the first BlockedError
        is raised (total provider outage stays BLOCKED, never fake
        success). Aggregation still refuses below 2 accepted."""
        if actor != "Operator":
            raise InvalidError("only Operator dispatches the team",
                               {"field": "actor", "actor": actor})
        if router is None:
            raise BlockedError("router required for team dispatch", field="providers")
        p = self.db.get_project(project_id)
        if p["status"] not in (ProjectStatus.INTENT_APPROVED.value, ProjectStatus.DISPATCHING.value,
                               ProjectStatus.WORKING.value, ProjectStatus.REPAIR.value):
            raise InvalidError(f"cannot dispatch team in project status {p['status']}")
        team = list(seats) if seats else builder_seats()
        if not team:
            raise BlockedError("no builder seats configured", field="assignments.seats")
        if len(team) < 2 and not assignments:
            raise InvalidError("team dispatch requires at least two distinct seats for owner/verifier",
                               {"field": "seats"})
        if isinstance(max_attempts, bool) or not isinstance(max_attempts, int) \
                or not 1 <= max_attempts <= 3:
            raise InvalidError("max_attempts must be an int in 1..3",
                               {"field": "max_attempts"})
        if isinstance(min_accepted, bool) or not isinstance(min_accepted, int) \
                or min_accepted < 0:
            raise InvalidError("min_accepted must be an int >= 0",
                               {"field": "min_accepted"})
        if wave is not None and not plan_id:
            raise InvalidError("plan_id required with wave (per-wave "
                               "state keys are plan-scoped)",
                               {"field": "plan_id"})
        if len(set(team)) != len(team):
            raise InvalidError("team dispatch seats must be distinct (shared-state records are per member)",
                               {"field": "seats", "seats": team})
        if max_workers is not None and max_workers < 1:
            raise InvalidError("max_workers must be >= 1", {"field": "max_workers"})
        if shared_state_path is None:
            db_path = getattr(self.db, "path", None)
            if db_path and db_path != ":memory:":
                shared_state_path = os.path.join(
                    os.path.dirname(os.path.abspath(db_path)),
                    f"shared-state-{project_id}.json")
            else:
                shared_state_path = os.path.join(
                    tempfile.gettempdir(), f"idirector-shared-state-{project_id}.json")
        if max_output_tokens is not None and (
                isinstance(max_output_tokens, bool)
                or not isinstance(max_output_tokens, int)
                or not 1 <= max_output_tokens <= 200_000):
            raise InvalidError("max_output_tokens must be an int in 1..200000",
                               {"field": "max_output_tokens"})
        route_kwargs: dict[str, Any] = (
            {"max_output_tokens": max_output_tokens}
            if max_output_tokens is not None else {})
        shared = SharedTeamState(shared_state_path, project_id,
                                 wave=wave, plan_id=plan_id)
        # Setup phase (sequential): every task/contract/claim exists
        # before any seat starts, so the parallel phase is pure seat work
        # and project-status revision updates cannot race.
        specs: list[dict[str, Any]] = []
        non_builders = [s for s in team if s not in builder_seats()]
        if non_builders:
            raise InvalidError(
                "team dispatch seats must be builder seats "
                "(Director/Assistant/Operator never build)",
                {"field": "seats", "seats": non_builders})
        # Scope truth: a subset run is labelled subset everywhere it is
        # reported and never counts as dispatch-15 / full-team proof.
        all_builders = builder_seats()
        is_full_team = set(team) == set(all_builders)
        dispatch_scope = "full_team" if is_full_team else "subset"
        missing_builder_seats = [s for s in all_builders if s not in team]
        for i, seat in enumerate(team):
            # Plan waves pass per-seat assignments: the plan-named
            # verifier and that seat's own objective/deliverable.
            # Without assignments the legacy rotation + shared
            # objective are byte-for-byte the old behavior.
            assignment = (assignments or {}).get(seat) or {}
            verifier = assignment.get("verifier") or team[(i + 1) % len(team)]
            seat_objective = str(assignment.get("objective") or objective)
            seat_deliverable = str(assignment.get("deliverable")
                                   or deliverable)
            if verifier == seat or verifier not in builder_seats():
                raise InvalidError("owner and verifier must be distinct "
                                   "builder seats",
                                   {"field": "verifier", "owner": seat,
                                    "verifier": verifier})
            t = self.create_task(
                project_id,
                str(assignment.get("title")
                    or f"{seat}: {seat_objective[:60]}"),
                "team-work", seat, verifier, actor=actor,
            )
            seat_contract = assignment["seat_contract"] \
                if "seat_contract" in assignment else \
                parse_deliverable_contract(
                    seat_objective + "\n" + seat_deliverable, seat)
            contract = {
                "task_id": t["id"],
                "seat": seat,
                "verifier": verifier,
                "objective": seat_objective,
                "deliverable": seat_deliverable,
                "seat_contract": seat_contract,
                "require_structured": True,
                "proseApproved": 0,
            }
            if wave is not None:
                contract.update({
                    "wave": wave, "plan_id": plan_id,
                    "state_key": plan_state_key(plan_id or "", wave, seat),
                    "planned_path": assignment.get("planned_path"),
                })
            self.events.record("team.contract", actor, "task", t["id"], contract)
            claimed = self.claim(t["id"], seat)
            contract_block = self._contract_block(seat, seat_contract)
            system = (f"You are seat {seat}. " + contract_block)
            specs.append({
                "seat": seat, "verifier": verifier, "task": t,
                "objective": seat_objective,
                "deliverable": seat_deliverable,
                "claimed": claimed, "seat_contract": seat_contract,
                "contract_block": contract_block, "system": system,
                "ledger_rows": [], "attempts": [],
            })

        def _run_one(spec: dict[str, Any]) -> dict[str, Any]:
            seat = spec["seat"]
            verifier = spec["verifier"]
            t = spec["task"]
            claimed = spec["claimed"]
            seat_contract = spec["seat_contract"]
            contract_block = spec["contract_block"]
            system = spec["system"]
            ledger_rows = spec["ledger_rows"]
            attempts = spec["attempts"]
            seat_objective = spec["objective"]
            seat_deliverable = spec["deliverable"]
            prompt = seat_objective
            artifact = review = routed = rev_routed = None
            # Default 2 = initial + one bounded repair retry (legacy).
            # Plan waves pass 1: the scheduler owns repairs across
            # waves so budget/attempt accounting stays exact.
            for attempt_no in range(1, max_attempts + 1):
                try:
                    routed = router.route(seat, prompt, system=system,
                                          **route_kwargs)
                except BlockedError as e:
                    self.events.record("team.blocked", actor, "task", t["id"],
                                       {"seat": seat, "missing": self._missing(e)})
                    raise
                content = routed.get("content")
                if not isinstance(content, str) or content == "":
                    self.events.record("team.artifact_rejected", actor, "task", t["id"],
                                       {"seat": seat, "reason": "no_string_content",
                                        "attempt": attempt_no})
                    raise BlockedError(f"seat {seat} produced no string content", field="providers")
                parsed_files = self._parse_artifact_files(content)
                artifact = {
                    "task_id": t["id"],
                    "seat": seat,
                    "content": content,
                    "content_sha256": hashlib.sha256(content.encode("utf-8")).hexdigest(),
                    "content_len": len(content),
                    "files": parsed_files,
                    "provider": routed.get("provider"),
                    "provider_name": routed.get("provider_name"),
                    "model": routed.get("model"),
                    "primary_model": routed.get("primary_model"),
                    "secondary_model": routed.get("secondary_model"),
                    "fallback_used": routed.get("fallback_used", False),
                    "fallback_reason": routed.get("fallback_reason"),
                    "evidence_label": routed.get("evidence_label"),
                    "finish_reason": routed.get("finish_reason"),
                    "attempt": attempt_no,
                    "proseApproved": 0,
                }
                deterministic_errors = validate_seat_artifact(
                    content, seat, seat_contract,
                    finish_reason=routed.get("finish_reason"))
                artifact["deterministic_errors"] = deterministic_errors
                artifact["seat_contract"] = seat_contract
                self.events.record("team.artifact", seat, "task", t["id"], artifact)
                rev_routed = None
                if deterministic_errors:
                    # Deterministic fail (incl. truncated finish_reason)
                    # is never verifier-judged and spends no verifier call.
                    review = {"verdict": "rejected", "checks": [],
                              "reasons": list(deterministic_errors),
                              "structured": False, "proseApproved": 0,
                              "deterministic": True, "task_id": t["id"],
                              "verifier": verifier, "attempt": attempt_no}
                    self.events.record("team.review", verifier, "task",
                                       t["id"], review)
                else:
                    review_prompt = (
                        "Review this artifact JSON against the objective and contract "
                        "below, and only against them. Return a JSON object with keys: "
                        "verdict (accepted|rejected), checks (list of "
                        "{name, passed, detail}), reasons (list). "
                        f"Objective: {seat_objective}\n"
                        f"Deliverable: {seat_deliverable}\n"
                        + contract_block + "\n"
                        "Judge only the stated contract: when the contract bounds the "
                        "seat to one contribution file, that file IS the complete "
                        "deliverable; do not require code, a page, element ids, UI, or "
                        "storage unless the contract explicitly requires that file to "
                        "contain them. Reject if the summary claims more than the file "
                        "content supports, checks is empty, artifact names a file not "
                        "in files, or content is placeholder/fragmentary. "
                        f"Deterministic contract errors: {json.dumps(deterministic_errors)}. "
                        "Artifact: " + content)
                    try:
                        rev_routed = router.route(verifier, review_prompt, system="Return JSON only.")
                    except BlockedError as e:
                        self.events.record("team.review_blocked", actor, "task", t["id"],
                                           {"verifier": verifier, "missing": self._missing(e)})
                        raise
                    review = self._parse_review(rev_routed.get("content"),
                                                require_checks=seat_contract is not None)
                    if deterministic_errors and review.get("verdict") == "accepted":
                        review = {**review, "verdict": "rejected",
                                  "reasons": list(review.get("reasons", []))
                                  + deterministic_errors}
                    review.update({
                        "task_id": t["id"],
                        "verifier": verifier,
                        "provider": rev_routed.get("provider"),
                        "model": rev_routed.get("model"),
                        "primary_model": rev_routed.get("primary_model"),
                        "secondary_model": rev_routed.get("secondary_model"),
                        "fallback_used": rev_routed.get("fallback_used", False),
                        "fallback_reason": rev_routed.get("fallback_reason"),
                        "evidence_label": rev_routed.get("evidence_label"),
                        "attempt": attempt_no,
                        "proseApproved": 0,
                    })
                    rev_finish_err = finish_reason_error(
                        (rev_routed or {}).get("finish_reason"))
                    if rev_finish_err:
                        review = {**review, "verdict": "rejected",
                                  "structured": False,
                                  "reasons": list(review.get("reasons", []))
                                  + [f"verifier_{rev_finish_err}"]}
                    self.events.record("team.review", verifier, "task",
                                       t["id"], review)
                attempts.append({
                    "attempt": attempt_no,
                    "verdict": review.get("verdict"),
                    "structured_review": review.get("structured"),
                    "checks": review.get("checks", []),
                    "reasons": review.get("reasons", []),
                    "artifact_sha256": artifact["content_sha256"],
                    "finish_reason": routed.get("finish_reason"),
                    "verifier_called": rev_routed is not None,
                    "deterministic_errors": deterministic_errors,
                    "proseApproved": 0,
                })
                ledger_rows.append({
                    "seat": seat, "provider": routed.get("provider"), "model": routed.get("model"),
                    "primary_model": routed.get("primary_model"),
                    "secondary_model": routed.get("secondary_model"),
                    "fallback_reason": routed.get("fallback_reason"), "latency_ms": routed.get("latency_ms"),
                    "result": "ok" if attempt_no == 1 else "repair", "label": routed.get("evidence_label"),
                })
                if rev_routed is not None:
                    ledger_rows.append({
                        "seat": verifier, "provider": rev_routed.get("provider"), "model": rev_routed.get("model"),
                        "primary_model": rev_routed.get("primary_model"),
                        "secondary_model": rev_routed.get("secondary_model"),
                        "fallback_reason": rev_routed.get("fallback_reason"), "latency_ms": rev_routed.get("latency_ms"),
                        "result": "review", "label": rev_routed.get("evidence_label"),
                    })
                if review.get("verdict") == "accepted" \
                        or attempt_no == max_attempts:
                    break
                # Owning-seat repair: same seat, reviewer feedback verbatim.
                feedback = json.dumps({"checks": review.get("checks", []),
                                       "reasons": review.get("reasons", []),
                                       "deterministic_errors": deterministic_errors})
                self.events.record("team.repair_requested", actor, "task", t["id"],
                                   {"seat": seat, "verifier": verifier,
                                    "feedback": feedback, "proseApproved": 0})
                split_note = (" Your output was TRUNCATED: split or shrink "
                              "the deliverable so the whole JSON fits."
                              if any(e.startswith("truncated:")
                                     for e in deterministic_errors) else "")
                prompt = (f"REPAIR: your previous artifact for this objective was REJECTED "
                          f"by verifier {verifier}. Objective: {seat_objective}\n"
                          f"Reviewer feedback (checks/reasons): {feedback}\n"
                          f"Previous artifact: {content}\n"
                          + contract_block + " "
                          "Fix every named reason;" + split_note + " change nothing the contract "
                          "does not require. No prose outside JSON.")
            self.complete(t["id"], claimed["lease_id"], output={
                "artifact_sha256": artifact["content_sha256"],
                "review_verdict": review.get("verdict"),
                "review_reasons": review.get("reasons", []),
                "attempts": attempts,
                "proseApproved": 0,
            })
            result = {
                "seat": seat,
                "task_id": t["id"],
                "verifier": verifier,
                "verdict": review.get("verdict"),
                "structured_review": review.get("structured"),
                "review_checks": review.get("checks", []),
                "review_reasons": review.get("reasons", []),
                "attempts": attempts,
                "repair_attempted": len(attempts) > 1,
                "seat_contract": seat_contract,
                "deterministic_errors": artifact.get("deterministic_errors", []),
                "provider": routed.get("provider"),
                "model": routed.get("model"),
                "primary_model": routed.get("primary_model"),
                "secondary_model": routed.get("secondary_model"),
                "latency_ms": routed.get("latency_ms"),
                "fallback_used": routed.get("fallback_used", False),
                "fallback_reason": routed.get("fallback_reason"),
                "evidence_label": routed.get("evidence_label"),
                "artifact_sha256": artifact["content_sha256"],
                "content_len": artifact["content_len"],
                "files": artifact["files"],
                "finish_reason": routed.get("finish_reason"),
                "review_provider": (rev_routed or {}).get("provider"),
                "review_model": (rev_routed or {}).get("model"),
                "review_primary_model": (rev_routed or {}).get("primary_model"),
                "review_secondary_model": (rev_routed or {}).get("secondary_model"),
                "review_latency_ms": (rev_routed or {}).get("latency_ms"),
                "review_evidence_label": (rev_routed or {}).get("evidence_label"),
            }
            final_artifact = {
                **artifact,
                "verifier": verifier,
                "verdict": review.get("verdict"),
                "structured_review": review.get("structured"),
                "review_checks": review.get("checks", []),
                "review_reasons": review.get("reasons", []),
                "attempts": attempts,
            }
            return {"seat": seat, "result": result, "artifact": final_artifact,
                    "ledger": ledger_rows, "failure": None, "_exc": None}

        concurrency = {"current": 0, "peak": 0}
        concurrency_lock = threading.Lock()

        def _run_guarded(spec: dict[str, Any]) -> dict[str, Any]:
            seat = spec["seat"]
            t = spec["task"]
            with concurrency_lock:
                concurrency["current"] += 1
                concurrency["peak"] = max(concurrency["peak"], concurrency["current"])
            shared.record_start(seat, t["id"])
            try:
                outcome = _run_one(spec)
                shared.record_finish(seat, "submitted", outcome["result"].get("verdict"))
                return outcome
            except Exception as exc:  # one seat failure never kills the team
                blocked = isinstance(exc, BlockedError)
                failure = {
                    "seat": seat,
                    "task_id": t["id"],
                    "verifier": spec["verifier"],
                    "status": "blocked" if blocked else "failed",
                    "error_type": type(exc).__name__,
                    "code": getattr(exc, "code", "error"),
                    "message": str(exc),
                    "missing": self._missing(exc) if blocked else [],
                    "proseApproved": 0,
                }
                self.events.record("team.seat_failed", actor, "task", t["id"], failure)
                try:
                    self.db.update_task(
                        t["id"], None,
                        status=TaskStatus.BLOCKED.value if blocked else TaskStatus.FAILED.value,
                        lease_id=None, heartbeat_at=None)
                except Exception:
                    pass  # failure record above is the evidence; never mask it
                shared.record_finish(seat, failure["status"], failure["status"])
                result = {
                    "seat": seat, "task_id": t["id"], "verifier": spec["verifier"],
                    "verdict": failure["status"], "structured_review": False,
                    "review_checks": [], "review_reasons": [failure["message"]],
                    "attempts": spec["attempts"],
                    "repair_attempted": len(spec["attempts"]) > 1,
                    "seat_contract": spec["seat_contract"],
                    "deterministic_errors": [],
                    "provider": None, "model": None, "primary_model": None,
                    "secondary_model": None, "latency_ms": None,
                    "fallback_used": False, "fallback_reason": None,
                    "evidence_label": "blocked",
                    "artifact_sha256": hashlib.sha256(b"").hexdigest(),
                    "content_len": 0, "files": [],
                    "review_provider": None, "review_model": None,
                    "review_primary_model": None, "review_secondary_model": None,
                    "review_latency_ms": None, "review_evidence_label": None,
                    "failure": failure,
                }
                artifact = {
                    "task_id": t["id"], "seat": seat, "content": "",
                    "content_sha256": result["artifact_sha256"],
                    "content_len": 0, "files": [], "provider": None,
                    "model": None, "evidence_label": "blocked",
                    "attempt": len(spec["attempts"]), "proseApproved": 0,
                    "verifier": spec["verifier"], "verdict": failure["status"],
                    "structured_review": False, "review_checks": [],
                    "review_reasons": [failure["message"]],
                    "attempts": spec["attempts"], "failure": failure,
                }
                return {"seat": seat, "result": result, "artifact": artifact,
                        "ledger": spec["ledger_rows"], "failure": failure,
                        "_exc": exc}
            finally:
                with concurrency_lock:
                    concurrency["current"] -= 1

        workers = max_workers or len(team)
        with ThreadPoolExecutor(max_workers=workers,
                                thread_name_prefix="idirector-seat") as pool:
            outcomes = list(pool.map(_run_guarded, specs))
        parallel_records = shared.finalize(team, concurrency["peak"])
        by_member = {r["member"]: r for r in parallel_records}
        results: list[dict[str, Any]] = []
        artifacts: list[dict[str, Any]] = []
        ledger_rows: list[dict[str, Any]] = []
        seat_failures: list[dict[str, Any]] = []
        for outcome in outcomes:
            rec = by_member[outcome["seat"]]
            outcome["result"].update({
                "mode": "plan_wave" if wave is not None else "parallel_team",
                "wave": wave, "plan_id": plan_id,
                "state_key": (plan_state_key(plan_id or "", wave,
                                             outcome["seat"])
                              if wave is not None else outcome["seat"]),
                "dispatch_scope": dispatch_scope,
                "is_full_team_dispatch": is_full_team,
                "started_at": rec["started_at"],
                "finished_at": rec["finished_at"],
                "overlapping_seats": rec["overlapping_seats"],
                "shared_state_path": shared.path,
            })
            results.append(outcome["result"])
            artifacts.append(outcome["artifact"])
            ledger_rows.extend(outcome["ledger"])
            if outcome["failure"] is not None:
                seat_failures.append(outcome["failure"])
        self.events.record("team.parallel_run", actor, "project", project_id, {
            "mode": "parallel_team", "seats": team,
            "dispatch_scope": dispatch_scope,
            "is_full_team_dispatch": is_full_team,
            "builder_seats_total": len(all_builders),
            "missing_builder_seats": missing_builder_seats,
            "peak_concurrent": concurrency["peak"],
            "shared_state_path": shared.path,
            "seat_failures": seat_failures, "proseApproved": 0,
        })
        if seat_failures and len(seat_failures) == len(team) and all(
                isinstance(o["_exc"], BlockedError) for o in outcomes):
            # Total outage: BLOCKED naming the first missing field, as
            # before; partial failure falls through to aggregation.
            raise outcomes[0]["_exc"]
        # Operator aggregation over the team results; refuses below 2
        # accepted (named AggregationRefusedError), proseApproved 0.
        try:
            aggregation = self._aggregate(project_id, artifacts,
                                          actor=actor,
                                          min_accepted=min_accepted)
            aggregation = {**aggregation,
                           "dispatch_scope": dispatch_scope,
                           "is_full_team_dispatch": is_full_team,
                           "builder_seats_total": len(all_builders),
                           "missing_builder_seats": missing_builder_seats}
        except AggregationRefusedError as exc:
            exc.details.update({
                "seat_failures": seat_failures,
                "parallel_records": parallel_records,
                "shared_state_path": shared.path,
            })
            raise
        labels = {r.get("evidence_label") for r in results
                  if r.get("failure") is None}
        return {
            "project_id": project_id,
            "objective": objective,
            "mode": "plan_wave" if wave is not None else "parallel_team",
            "wave": wave, "plan_id": plan_id,
            "dispatch_scope": dispatch_scope,
            "is_full_team_dispatch": is_full_team,
            "builder_seats_total": len(all_builders),
            "seats_dispatched": len(team),
            "missing_builder_seats": missing_builder_seats,
            "seats": [r["seat"] for r in results],
            "results": results,
            "artifacts": artifacts,
            "aggregation": aggregation,
            "proseApproved": 0,
            "ledger": ledger_rows,
            "seat_failures": seat_failures,
            "parallel_records": parallel_records,
            "shared_state_path": shared.path,
            "peak_concurrent": concurrency["peak"],
            "evidence_label": "live" if labels == {"live"} else ("fixture" if "fixture" in labels else "blocked"),
        }

    # ---- plan dispatch: Wave-0 plan -> author waves (scheduler) ----
    def dispatch_plan(self, project_id: str, plan: dict[str, Any],
                      router: Any, *, actor: str = "Operator",
                      registry_refs: Any = None,
                      asset_resolver: Any = None,
                      approved_max_est_bytes: int | None = None,
                      shared_state_path: str | None = None,
                      max_workers: int | None = None,
                      max_output_tokens: int | None = None,
                      max_waves: int | None = None,
                      max_calls: int | None = None,
                      wave_gate: Any = None) -> dict[str, Any]:
        """Run a validated Wave-0 plan in author waves until complete,
        exhausted, or budget-blocked. The DB plan ledger is the source
        of truth: accepted paths are never re-authored on resume, and
        attempts/calls/waves persist across runs of the same plan_id
        + plan_sha256 (a changed plan is a new revision and is
        refused under the same plan_id by db.save_plan).

        Each wave: ready files (deps accepted) with distinct owners,
        trimmed to the remaining call budget (author+verifier reserved
        per task), dispatched in parallel via dispatch_team with the
        plan-named verifier and a per-seat objective naming exactly
        the planned file. Repairs are scheduler-owned across waves
        (dispatch_team max_attempts=1): a rejected task re-enters a
        later wave with the verifier/deterministic reasons verbatim,
        at most budgets.max_repairs_per_task times, then is exhausted
        named and its dependents stay waiting. Assets are resolved
        mechanically through asset_resolver(ref, asset) -> record
        {sha256, bytes, media_type, source, ref}; no resolver or a
        failed resolve is a named conflict, never a seat substitute.
        wave_gate(wave), when given, runs before each author wave
        (api.py reserves one demo dispatch per wave there); a
        BlockedError from it stops the run incomplete and resumable.
        Complete only via plan_aggregation + plan_complete: partial
        is labelled exact fraction, never bundle-ready."""
        if actor != "Operator":
            raise InvalidError("only Operator dispatches the plan",
                               {"field": "actor", "actor": actor})
        if router is None:
            raise BlockedError("router required for plan dispatch",
                               field="providers")
        project = self.db.get_project(project_id)
        if project["status"] in (ProjectStatus.CANCELLED.value,
                                 ProjectStatus.DELIVERED.value):
            raise InvalidError(
                f"cannot dispatch plan in project status "
                f"{project['status']}")
        if not isinstance(plan, dict) \
                or plan.get("project_id") != project_id:
            raise InvalidError(
                "plan.project_id must match the dispatched project",
                {"field": "plan.project_id",
                 "plan_project_id": (plan or {}).get("project_id")
                 if isinstance(plan, dict) else None,
                 "project_id": project_id})
        validated = validate_plan(
            plan, registry_refs=registry_refs,
            approved_max_est_bytes=approved_max_est_bytes)
        budgets = validated["budgets"]
        eff_max_waves = budgets["max_waves"]
        eff_max_calls = budgets["max_calls"]
        for name, override in (("max_waves", max_waves),
                               ("max_calls", max_calls)):
            if override is not None:
                if isinstance(override, bool) \
                        or not isinstance(override, int) or override < 1:
                    raise InvalidError(f"{name} must be a positive int",
                                       {"field": name})
                if name == "max_waves":
                    eff_max_waves = min(eff_max_waves, override)
                else:
                    eff_max_calls = min(eff_max_calls, override)
        max_attempts = 1 + budgets["max_repairs_per_task"]
        plan_id = validated["plan_id"]
        stored = self.db.save_plan(validated)
        waves_used = int(stored.get("waves_used") or 0)
        calls_used = int(stored.get("calls_used") or 0)
        self.events.record("operator.plan_validated", actor, "project",
                           project_id, {
                               "plan_id": plan_id,
                               "plan_sha256": validated["plan_sha256"],
                               "est_total_bytes":
                                   validated["est_total_bytes"],
                               "files": len(validated["files"]),
                               "assets": len(validated.get("assets") or []),
                               "max_waves": eff_max_waves,
                               "max_calls": eff_max_calls,
                               "proseApproved": 0})
        base_state = shared_state_path
        if base_state is None:
            db_path = getattr(self.db, "path", None)
            if db_path and db_path != ":memory:":
                base_state = os.path.join(
                    os.path.dirname(os.path.abspath(db_path)),
                    f"shared-state-{project_id}.json")
            else:
                base_state = os.path.join(
                    tempfile.gettempdir(),
                    f"idirector-shared-state-{project_id}.json")
        conflicts: list[dict[str, Any]] = []
        wave_results: list[dict[str, Any]] = []
        run_artifacts: list[dict[str, Any]] = []
        ledger_rows: list[dict[str, Any]] = []
        seat_failures: list[dict[str, Any]] = []
        stop_reason: str | None = None

        def ledger() -> dict[str, dict[str, Any]]:
            return {r["path"]: r
                    for r in self.db.list_plan_files(plan_id)}

        def accepted_records() -> dict[str, dict[str, Any]]:
            return {p: r for p, r in ledger().items()
                    if r["status"] == "accepted"}

        # Assets: mechanical resolution, credited to the plan
        # owner/verifier only when the resolver verifies the bytes.
        for asset in validated.get("assets") or []:
            if asset["path"] in accepted_records():
                continue
            record = None
            if asset_resolver is not None:
                try:
                    record = asset_resolver(asset.get("ref"), asset)
                except Exception as exc:  # named, never substituted
                    conflicts.append({"path": asset["path"],
                                      "seat": asset["owner"],
                                      "reason": "asset_unresolved",
                                      "detail": str(exc)})
            else:
                conflicts.append({"path": asset["path"],
                                  "seat": asset["owner"],
                                  "reason": "asset_unresolved",
                                  "detail": "no asset resolver wired"})
            if not record:
                continue
            blob_file = {"path": asset["path"], "kind": "blob_ref",
                         "blob": {"sha256": record.get("sha256"),
                                  "bytes": record.get("bytes"),
                                  "media_type": record.get("media_type"),
                                  "source": record.get("source")
                                  or asset.get("source"),
                                  "ref": record.get("ref")
                                  or asset.get("ref")},
                         "sha256": record.get("sha256"),
                         "bytes": record.get("bytes")}
            summary = summarize_plan_files(asset, [blob_file])
            if summary["errors"]:
                conflicts.append({"path": asset["path"],
                                  "seat": asset["owner"],
                                  "reason": "asset_record_invalid",
                                  "detail": "; ".join(summary["errors"])})
                continue
            self.db.record_plan_file_result(
                plan_id, asset["path"], status="accepted",
                wave=waves_used + 1, sha256=summary["sha256"],
                size=summary["bytes"],
                state_key=plan_state_key(plan_id, waves_used + 1,
                                         asset["owner"]),
                artifact={"seat": asset["owner"],
                          "verifier": asset["verifier"],
                          "task_id": None, "verdict": "accepted",
                          "files": [blob_file],
                          "content_sha256": summary["sha256"],
                          "proseApproved": 0})

        while stop_reason is None:
            rows = ledger()
            accepted = {p for p, r in rows.items()
                        if r["status"] == "accepted"}
            if plan_complete(validated, accepted):
                break
            wave = waves_used + 1
            if wave > eff_max_waves:
                stop_reason = "max_waves_exceeded"
                break
            attempts = {p: int(r.get("attempts") or 0)
                        for p, r in rows.items()}
            selection = select_wave(validated["files"], accepted,
                                    attempts=attempts,
                                    max_attempts=max_attempts)
            if not selection["selected"]:
                stop_reason = ("tasks_exhausted" if selection["exhausted"]
                               else "dependencies_waiting")
                wave_results.append({"wave": wave, "selected": [],
                                     "deferred": selection["deferred"],
                                     "exhausted": selection["exhausted"],
                                     "waiting": selection["waiting"],
                                     "stop_reason": stop_reason})
                break
            afford = affordable_wave(selection["selected"], calls_used,
                                     eff_max_calls)
            if not afford["kept"]:
                stop_reason = "budget_exceeded"
                break
            selected = afford["kept"]
            if wave_gate is not None:
                try:
                    wave_gate(wave)
                except BlockedError as exc:
                    stop_reason = "wave_gate_blocked"
                    conflicts.append({"wave": wave,
                                      "reason": "wave_gate_blocked",
                                      "detail": str(exc),
                                      "missing": self._missing(exc)})
                    break
            accepted_sha = {p: rows[p].get("artifact_sha256")
                            for p in accepted}
            assignments: dict[str, dict[str, Any]] = {}
            for planned in selected:
                prior = rows.get(planned["path"]) or {}
                feedback = prior.get("last_reasons") or []
                deps = {d: accepted_sha.get(d)
                        for d in planned.get("depends_on") or []}
                objective = (
                    f"Plan {plan_id} wave {wave}. Build exactly the "
                    f"planned file: `{planned['path']}` "
                    f"(organ {planned.get('organ')}, kind "
                    f"{planned.get('kind')}, estimated "
                    f"{planned.get('est_bytes')} bytes). Acceptance: "
                    + "; ".join(planned.get("acceptance") or [])
                    + f". Interface refs: "
                    f"{planned.get('interface_refs') or []}. "
                    f"Accepted dependencies (path: sha256): "
                    f"{json.dumps(deps, sort_keys=True)}. Deliver only "
                    f"that planned file and no other file; a text file "
                    f"over 24,576 bytes uses contiguous text_part "
                    f"records for that same planned file; a blob/pinned "
                    f"file uses one blob_ref record naming ref "
                    f"{planned.get('ref')!r}, never inline bytes.")
                if feedback:
                    objective += (
                        " REPAIR: the previous attempt was rejected; "
                        "fix every named reason and change nothing "
                        "else. Reasons: "
                        + json.dumps(feedback))
                assignments[planned["owner"]] = {
                    "verifier": planned["verifier"],
                    "objective": objective,
                    "deliverable": f"planned file {planned['path']}",
                    "title": f"{planned['owner']}: wave {wave} "
                             f"{planned['path']}",
                    "planned_path": planned["path"],
                    "seat_contract": None,
                }
            state_path = wave_shared_state_path(base_state, wave)
            self.db.record_plan_wave(
                plan_id, wave, status="running",
                shared_state_path=state_path,
                selected=[p["path"] for p in selected],
                calls_reserved=afford["reserved_calls"])
            try:
                result = self.dispatch_team(
                    project_id,
                    f"Plan {plan_id} wave {wave}",
                    router, actor=actor,
                    seats=[p["owner"] for p in selected],
                    deliverable="planned file per assignment",
                    shared_state_path=state_path,
                    max_workers=max_workers,
                    max_output_tokens=max_output_tokens,
                    assignments=assignments, wave=wave, plan_id=plan_id,
                    max_attempts=1, min_accepted=0)
            except BlockedError as exc:
                # Total provider outage this wave: attempts are not
                # burned (no artifact was judged), reserved calls are
                # counted conservatively, run stops resumable.
                calls_used += afford["reserved_calls"]
                waves_used = wave
                self.db.record_plan_wave(
                    plan_id, wave, status="blocked",
                    shared_state_path=state_path,
                    selected=[p["path"] for p in selected],
                    failed=[p["path"] for p in selected],
                    calls_reserved=afford["reserved_calls"])
                self.db.update_plan_progress(
                    plan_id, waves_used=waves_used,
                    calls_used=calls_used, status="blocked")
                conflicts.append({"wave": wave,
                                  "reason": "provider_blocked",
                                  "detail": str(exc),
                                  "missing": self._missing(exc)})
                stop_reason = "provider_blocked"
                break
            ledger_rows.extend(result.get("ledger") or [])
            calls_used += len(result.get("ledger") or [])
            seat_failures.extend(result.get("seat_failures") or [])
            by_owner = {p["owner"]: p for p in selected}
            wave_accepted: list[str] = []
            wave_failed: list[str] = []
            for artifact in result.get("artifacts", []):
                planned = by_owner[artifact["seat"]]
                files = list(artifact.get("files") or [])
                # Merge stored text_parts so a continuation attempt
                # can complete a chunked file across waves; new
                # parts are recorded first (duplicate = conflict).
                part_records = [f for f in files
                                if f.get("kind") == "text_part"]
                if part_records:
                    for rec in part_records:
                        try:
                            self.db.record_part(project_id, rec,
                                                seat=artifact["seat"])
                        except Exception as exc:
                            conflicts.append({
                                "wave": wave, "path": planned["path"],
                                "seat": artifact["seat"],
                                "reason": "text_part_duplicate_conflict",
                                "detail": str(exc)})
                    stored_parts = self.db.list_parts(
                        project_id, planned["path"])
                    seen_parts = {(f["part"]["index"], f["content"])
                                  for f in part_records}
                    files = [f for f in files
                             if f.get("kind") != "text_part"] + [
                                 f for f in stored_parts
                                 if (f["part"]["index"], f["content"])
                                 not in seen_parts] + part_records
                summary = summarize_plan_files(planned, files)
                if not summary["errors"] and planned.get("kind") in (
                        "blob", "pinned"):
                    # A blob_ref is only a claim until the registry
                    # resolver verifies the actual bytes match it.
                    verified = None
                    if asset_resolver is not None:
                        try:
                            verified = asset_resolver(
                                planned.get("ref"), planned)
                        except Exception as exc:
                            summary = {"errors": [
                                f"blob_unresolved:{planned['path']}:{exc}"]}
                    if asset_resolver is None:
                        summary = {"errors": [
                            f"blob_unverified:{planned['path']} no "
                            "asset resolver wired"]}
                    elif verified and (verified.get("sha256")
                                       != summary.get("sha256")
                                       or verified.get("bytes")
                                       != summary.get("bytes")):
                        summary = {"errors": [
                            f"blob_registry_mismatch:{planned['path']}"]}
                reasons = list(artifact.get("review_reasons") or [])
                verdict = artifact.get("verdict")
                if verdict == "accepted" and summary["errors"]:
                    # Deterministic plan-ownership fail overrides a
                    # verifier accept; recorded, never merged.
                    verdict = "rejected"
                    reasons = summary["errors"] + reasons
                    conflicts.append({
                        "wave": wave, "path": planned["path"],
                        "seat": artifact["seat"],
                        "reason": "plan_artifact_invalid",
                        "detail": "; ".join(summary["errors"])})
                elif verdict != "accepted" and summary["errors"]:
                    reasons = summary["errors"] + reasons
                status = "accepted" if verdict == "accepted" else (
                    "blocked" if verdict in ("blocked", "failed")
                    else "rejected")
                stored_artifact = None
                if status == "accepted":
                    stored_artifact = {
                        "seat": artifact["seat"],
                        "verifier": planned["verifier"],
                        "task_id": artifact.get("task_id"),
                        "verdict": "accepted", "files": files,
                        "content": artifact.get("content"),
                        "content_sha256":
                            artifact.get("content_sha256"),
                        "proseApproved": 0}
                    wave_accepted.append(planned["path"])
                else:
                    wave_failed.append(planned["path"])
                self.db.record_plan_file_result(
                    plan_id, planned["path"], status=status, wave=wave,
                    attempts_delta=1,
                    sha256=summary.get("sha256"),
                    size=summary.get("bytes"),
                    task_id=artifact.get("task_id"),
                    state_key=plan_state_key(plan_id, wave,
                                             artifact["seat"]),
                    reasons=reasons, artifact=stored_artifact)
                run_artifacts.append({**artifact, "wave": wave,
                                      "planned_path": planned["path"],
                                      "plan_verdict": verdict,
                                      "plan_errors": summary["errors"]})
            waves_used = wave
            self.db.record_plan_wave(
                plan_id, wave, status="finished",
                shared_state_path=state_path,
                selected=[p["path"] for p in selected],
                accepted=wave_accepted, failed=wave_failed,
                calls_reserved=afford["reserved_calls"])
            self.db.update_plan_progress(
                plan_id, waves_used=waves_used, calls_used=calls_used,
                status="working")
            wave_results.append({
                "wave": wave,
                "selected": [p["path"] for p in selected],
                "deferred": selection["deferred"],
                "exhausted": selection["exhausted"],
                "waiting": selection["waiting"],
                "budget_dropped": afford["dropped"],
                "accepted": wave_accepted, "failed": wave_failed,
                "shared_state_path": state_path,
                "state_keys": [plan_state_key(plan_id, wave, p["owner"])
                               for p in selected],
                "aggregation": result.get("aggregation"),
                "seat_failures": result.get("seat_failures"),
            })
            self.events.record("operator.plan_wave", actor, "project",
                               project_id, {
                                   "plan_id": plan_id, "wave": wave,
                                   "selected": [p["path"]
                                                for p in selected],
                                   "accepted": wave_accepted,
                                   "failed": wave_failed,
                                   "calls_used": calls_used,
                                   "proseApproved": 0})

        records = accepted_records()
        aggregation = plan_aggregation(validated, records, conflicts)
        complete = bool(aggregation["complete"]) and plan_complete(
            validated, records.keys())
        if stop_reason is None and not complete:
            stop_reason = "incomplete"
        status = "complete" if complete else (
            "blocked" if stop_reason in ("provider_blocked",
                                         "wave_gate_blocked",
                                         "budget_exceeded",
                                         "max_waves_exceeded")
            else "repair")
        self.db.update_plan_progress(plan_id, waves_used=waves_used,
                                     calls_used=calls_used,
                                     status=status)
        # Artifacts for bundle writing: every accepted planned file
        # (this run + resumed ledger), then this run's non-accepted.
        artifacts: list[dict[str, Any]] = []
        for path in sorted(records):
            stored_artifact = records[path].get("artifact")
            if stored_artifact:
                artifacts.append(stored_artifact)
        artifacts.extend(a for a in run_artifacts
                         if a.get("plan_verdict") != "accepted")
        owners_done = aggregation["owners_contributed"]
        all_builders = builder_seats()
        self.events.record("operator.plan_aggregation", actor, "project",
                           project_id, {**aggregation,
                                        "complete": complete,
                                        "stop_reason": stop_reason,
                                        "waves_used": waves_used,
                                        "calls_used": calls_used})
        return {
            "project_id": project_id, "mode": "plan_team",
            "plan_id": plan_id,
            "plan_sha256": validated["plan_sha256"],
            "dispatch_scope": "plan_full_team" if complete
            else "plan_incomplete",
            "is_full_team_dispatch": owners_done == sorted(all_builders),
            "builder_seats_total": len(all_builders),
            "seats_dispatched": len(owners_done),
            "seats": owners_done,
            "missing_builder_seats": [s for s in all_builders
                                      if s not in owners_done],
            "waves": wave_results, "waves_used": waves_used,
            "max_waves": eff_max_waves,
            "calls_used": calls_used, "max_calls": eff_max_calls,
            "artifacts": artifacts, "aggregation": aggregation,
            "complete": complete, "stop_reason": stop_reason,
            "conflicts": conflicts, "ledger": ledger_rows,
            "seat_failures": seat_failures, "proseApproved": 0,
        }
