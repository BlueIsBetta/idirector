"""Roster, skills, assignments, owner/verifier validation per packet 07."""
from __future__ import annotations
from typing import Any

from .errors import InvalidError, BlockedError
from .models import ALL_SEATS, BUILDER_SEATS, COORDINATOR_SEATS

ROSTER: list[dict[str, Any]] = [
    {"name": "Elias", "role": "software engineer", "skills": ["architecture", "backend", "integration", "exact-match patching"]},
    {"name": "Clara", "role": "software engineer", "skills": ["frontend", "state", "contracts", "regression repair"]},
    {"name": "Marcus", "role": "software engineer", "skills": ["backend", "APIs", "persistence", "deployment preparation"]},
    {"name": "Finn", "role": "software engineer", "skills": ["coding", "build systems", "bundle generation", "never audio"]},
    {"name": "Soren", "role": "software engineer", "skills": ["systems", "concurrency", "runtime", "performance"]},
    {"name": "Priya", "role": "data analyst", "skills": ["data models", "metrics", "evidence analysis", "dataset validation"]},
    {"name": "Owen", "role": "researcher", "skills": ["primary-source research", "competitor capability evidence", "unknowns"]},
    {"name": "Tessa", "role": "content and technical writer", "skills": ["plain-English documentation", "release notes", "Director-facing explanations"]},
    {"name": "Maya", "role": "product manager", "skills": ["specification", "acceptance criteria", "sequencing", "scope control"]},
    {"name": "Zoe", "role": "security lead", "skills": ["threat modeling", "secret hygiene", "approval edges", "sandbox policy"]},
    {"name": "Devon", "role": "QA engineer", "skills": ["test design", "regression", "negative proof", "evidence verification"]},
    {"name": "Ivy", "role": "designer", "skills": ["UX flows", "visual system", "accessibility"]},
    {"name": "Leo", "role": "designer", "skills": ["interaction design", "responsive layout", "motion"]},
    {"name": "Aria", "role": "designer", "skills": ["cinematic UI", "avatars", "visual polish"]},
    {"name": "Nova", "role": "designer", "skills": ["3D/design systems", "visual QA", "asset consistency"]},
]


def seat_is_valid(seat: str) -> bool:
    return seat in ALL_SEATS


def require_seat(seat: str, field: str = "seat") -> str:
    if not seat_is_valid(seat):
        raise InvalidError(f"unknown seat: {seat}", {"field": field})
    return seat


def require_owner_verifier(owner: str, verifier: str) -> tuple[str, str]:
    require_seat(owner, "owner")
    require_seat(verifier, "verifier")
    if owner == verifier:
        raise InvalidError("owner and verifier must be distinct seats",
                           {"field": "verifier", "owner": owner})
    if owner == "Director" or verifier == "Director":
        raise InvalidError("Director cannot be owner or verifier of build work",
                           {"field": "owner" if owner == "Director" else "verifier"})
    return owner, verifier


def pick_assignments(config: dict[str, Any], title: str) -> tuple[str, str]:
    """Choose owner/verifier from config. Missing config => BLOCKED naming field."""
    assignments = config.get("assignments")
    if not isinstance(assignments, dict):
        raise BlockedError("config.assignments missing", field="assignments")
    owner = assignments.get("default_owner")
    verifier = assignments.get("default_verifier")
    if not owner:
        raise BlockedError("config.assignments.default_owner missing", field="assignments.default_owner")
    if not verifier:
        raise BlockedError("config.assignments.default_verifier missing", field="assignments.default_verifier")
    return require_owner_verifier(owner, verifier)


def roster() -> list[dict[str, Any]]:
    return list(ROSTER)


def builder_seats() -> list[str]:
    return list(BUILDER_SEATS)


def coordinator_seats() -> list[str]:
    return list(COORDINATOR_SEATS)
