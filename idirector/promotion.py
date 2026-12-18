"""Promotion state machine (Everest/tool fix): bench -> staging -> gate4_held
-> production. Skips/backwards refused. Production requires Billy's exact
full candidate fingerprint; without it (or mismatched) transition is refused
and state stays gate4_held. This module never touches production itself."""
from __future__ import annotations
import re
from typing import Any
from .errors import InvalidError, BlockedError
STATES = ("bench", "staging", "gate4_held", "production")
ALLOWED = {"bench": {"staging"}, "staging": {"gate4_held"}, "gate4_held": {"production"}, "production": set()}
class PromotionMachine:
    def __init__(self, candidate_fingerprint: str, state: str = "bench") -> None:
        if state not in STATES: raise InvalidError(f"unknown promotion state: {state}")
        self.candidate_fingerprint = candidate_fingerprint
        self.state = state
        self.history: list[dict[str, Any]] = [{"state": state}]
    def transition(self, target: str, billy_fingerprint: str | None = None) -> dict[str, Any]:
        if target not in STATES:
            raise InvalidError(f"unknown promotion state: {target}", {"field": "target"})
        if target not in ALLOWED[self.state]:
            raise BlockedError(f"promotion {self.state} -> {target} refused (allowed: {sorted(ALLOWED[self.state]) or 'none'})",
                               field="promotion.target")
        if target == "production":
            if not billy_fingerprint or not re.fullmatch(r"[0-9a-f]{64}", billy_fingerprint):
                raise BlockedError("production refused: Billy exact full fingerprint required; Gate 4 held",
                                   field="billy_fingerprint")
            if billy_fingerprint != self.candidate_fingerprint:
                raise BlockedError("production refused: fingerprint does not match candidate; Gate 4 held",
                                   field="billy_fingerprint")
        self.state = target
        self.history.append({"state": target})
        return {"state": self.state, "candidate_fingerprint": self.candidate_fingerprint,
                "history": list(self.history), "production_untouched": target != "production"}
