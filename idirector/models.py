"""Dataclasses/enums for seats, projects, tasks, contracts, deliveries, checks, gates, events."""
from __future__ import annotations
from dataclasses import dataclass, field, asdict
from enum import Enum
from typing import Any


class Seat(str, Enum):
    DIRECTOR = "Director"
    ASSISTANT = "Assistant"
    OPERATOR = "Operator"
    ELIAS = "Elias"
    CLARA = "Clara"
    MARCUS = "Marcus"
    FINN = "Finn"
    SOREN = "Soren"
    PRIYA = "Priya"
    OWEN = "Owen"
    TESSA = "Tessa"
    MAYA = "Maya"
    ZOE = "Zoe"
    DEVON = "Devon"
    IVY = "Ivy"
    LEO = "Leo"
    ARIA = "Aria"
    NOVA = "Nova"

    @classmethod
    def all(cls) -> list[str]:
        return [s.value for s in cls]


BUILDER_SEATS: list[str] = [s.value for s in Seat if s not in (Seat.DIRECTOR, Seat.ASSISTANT, Seat.OPERATOR)]
COORDINATOR_SEATS: list[str] = [Seat.ASSISTANT.value, Seat.OPERATOR.value]
ALL_SEATS: list[str] = Seat.all()


class ProjectStatus(str, Enum):
    DRAFT = "draft"
    AUGMENTED = "augmented"
    INTENT_APPROVED = "intent_approved"
    DISPATCHING = "dispatching"
    WORKING = "working"
    BLOCKED = "blocked"
    REVIEW = "review"
    REPAIR = "repair"
    BUNDLE_READY = "bundle_ready"
    CHAIR_APPROVED = "chair_approved"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


class TaskStatus(str, Enum):
    QUEUED = "queued"
    CLAIMED = "claimed"
    WORKING = "working"
    BLOCKED = "blocked"
    SUBMITTED = "submitted"
    VERIFYING = "verifying"
    REPAIR = "repair"
    DONE = "done"
    FAILED = "failed"


class DeliveryStatus(str, Enum):
    SUBMITTED = "submitted"
    VALIDATING = "validating"
    REJECTED = "rejected"
    VERIFIED = "verified"
    BUNDLED = "bundled"
    DOWNLOADABLE = "downloadable"
    OPENED = "opened"


class GateStatus(str, Enum):
    NOT_RUN = "not_run"
    RUNNING = "running"
    PASS = "pass"
    FAIL = "fail"
    BLOCKED = "blocked"
    HELD = "held"


class DecisionStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    DENIED = "denied"
    EXPIRED = "expired"


class CheckStatus(str, Enum):
    PASS = "PASS"
    FAIL = "FAIL"
    BLOCKED = "BLOCKED"
    UNRUN = "UNRUN"


@dataclass
class Project:
    id: str
    title: str
    director_intent: str
    augmented_spec: dict[str, Any] = field(default_factory=dict)
    unknowns: list[dict[str, Any]] = field(default_factory=list)
    status: str = ProjectStatus.DRAFT.value
    revision: int = 0
    created_at: str = ""
    updated_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Task:
    id: str
    project_id: str
    title: str
    kind: str
    owner: str
    verifier: str
    status: str = TaskStatus.QUEUED.value
    lease_id: str | None = None
    heartbeat_at: str | None = None
    attempts: int = 0
    contract_id: str | None = None
    revision: int = 0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Contract:
    schema_version: str
    contract_id: str
    kind: str
    project_id: str
    task_id: str | None
    from_seat: str
    to_seat: str
    owner: str
    verifier: str
    plain_director_view: str
    machine_payload: dict[str, Any]
    inputs: list[Any]
    outputs: list[Any]
    acceptance: list[str]
    evidence_required: list[str]
    unknowns: list[dict[str, Any]]
    revision: int = 0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class FileRecord:
    path: str
    bytes: int
    sha256: str
    owner: str
    status: str
    authorship: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Delivery:
    id: str
    project_id: str
    task_id: str | None
    author_seat: str
    verifier: str
    files: list[FileRecord]
    manifest_sha256: str
    fingerprint: str
    status: str = DeliveryStatus.SUBMITTED.value
    evidence: list[dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class CheckDefinition:
    id: str
    title: str
    kind: str
    required: bool
    owner: str
    verifier: str
    timeout_seconds: float
    parameters: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class CheckResult:
    id: str
    status: str
    evidence_label: str
    started_at: str
    finished_at: str
    duration_ms: int
    details: dict[str, Any]
    stdout_tail: str = ""
    stderr_tail: str = ""
    exit_code: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class GateReport:
    gate: str
    status: str
    checks: list[CheckResult]
    blockers: list[dict[str, Any]]
    fingerprint: str
    evidence_label: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Event:
    id: int
    type: str
    actor: str
    entity_type: str
    entity_id: str
    payload: dict[str, Any]
    created_at: str
    revision: int

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)
