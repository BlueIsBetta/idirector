"""Plain intent -> engineering translation, unknowns, acceptance draft per packet 07."""
from __future__ import annotations
import re
from typing import Any

from .errors import InvalidError
from .contracts import parse_deliverable_contract


VERBS = ("build", "create", "add", "make", "implement", "fix", "change", "replace", "remove", "delete",
         "write", "generate", "design", "integrate", "connect", "refactor", "test", "document")

KNOWN_UNKNOWN_KINDS = (
    ("endpoint", "API endpoint not specified"),
    ("key", "Credential/API key not specified"),
    ("threshold", "Threshold not specified"),
    ("anchor", "Integration anchor not specified"),
    ("comparison_rule", "Comparison/tolerance rule not specified"),
    ("test_definition", "Test definition not specified"),
    ("data_source", "Data source not specified"),
)


def _split_intent(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def _extract_verbs(text: str) -> list[str]:
    low = text.lower()
    return [v for v in VERBS if re.search(rf"\b{re.escape(v)}\b", low)]


def _extract_entities(text: str) -> list[str]:
    """Naive extraction of quoted or capitalized nouns / file-like tokens."""
    entities: set[str] = set()
    for m in re.finditer(r'"([^"]{1,80})"', text):
        entities.add(m.group(1).strip())
    for m in re.finditer(r"'([^']{1,80})'", text):
        entities.add(m.group(1).strip())
    for m in re.finditer(r"\b([A-Z][a-zA-Z0-9_-]{1,40})\b", text):
        w = m.group(1)
        if w not in ("I", "A", "The", "This", "That", "It", "Director"):
            entities.add(w)
    for m in re.finditer(r"\b([a-zA-Z0-9_/.-]+\.(?:py|js|css|html|json|md|toml|txt|zip|db))\b", text):
        entities.add(m.group(1))
    return sorted(entities)


def _detect_unknowns(text: str, entities: list[str]) -> list[dict[str, Any]]:
    unknowns: list[dict[str, Any]] = []
    low = text.lower()
    if re.search(r"\b(api|endpoint|url|webhook|service)\b", low) and not re.search(r"https?://\S+", text):
        unknowns.append({"kind": "endpoint", "message": "API endpoint not specified", "field": "config.connectors.http.base_url"})
    if re.search(r"\b(key|token|credential|password|secret)\b", low):
        unknowns.append({"kind": "key", "message": "Credential/API key not specified", "field": "config.providers.*.env_var"})
    if re.search(r"\b(threshold|limit|timeout|retry|budget)\b", low) and not re.search(r"\b\d+\b", text):
        unknowns.append({"kind": "threshold", "message": "Threshold not specified", "field": "config.long_memory.budget_tokens"})
    if re.search(r"\b(test|verify|proof|check)\b", low) and "test" not in entities:
        unknowns.append({"kind": "test_definition", "message": "Test definition not specified", "field": "config.regression.definitions_path"})
    return unknowns


def augment_intent(intent: str, memory_pack_fn=None, project_id: str | None = None) -> dict[str, Any]:
    """Deterministic augmentation: goal, scope, deliverables, unknowns, acceptance draft."""
    if not isinstance(intent, str) or not intent.strip():
        raise InvalidError("director_intent must be a non-empty string", {"field": "director_intent"})
    sentences = _split_intent(intent)
    verbs = _extract_verbs(intent)
    entities = _extract_entities(intent)
    unknowns = _detect_unknowns(intent, entities)

    goal = sentences[0] if sentences else intent.strip()
    scope_terms = sorted({v for v in verbs})
    deliverables = [f"file:{e}" for e in entities if "." in e]
    if not deliverables:
        deliverables = ["application_bundle"]

    acceptance_draft = [
        "Every file in target tree returned complete.",
        "No TODO/FIXME/placeholder/stub/mock success in production code paths.",
        "Unknowns explicit config/BLOCKED/HELD.",
        "Production/golden read-only; no deployment/shipping action.",
    ]
    # Explicit bounded-deliverable wording becomes a machine-checkable
    # contract carried into seat/verifier/repair prompts, so a bounded
    # contribution is judged as bounded, not as a full implementation.
    deliverable_contract = parse_deliverable_contract(intent)
    if deliverable_contract:
        acceptance_draft.append(
            "Seat artifacts satisfy the stated deliverable contract exactly "
            f"({deliverable_contract}); verifier judges only that contract.")

    spec: dict[str, Any] = {
        "goal": goal,
        "scope": scope_terms,
        "entities": entities,
        "deliverables": deliverables,
        "acceptance_draft": acceptance_draft,
        "unknowns": unknowns,
    }
    if deliverable_contract:
        spec["deliverable_contract"] = deliverable_contract
    if memory_pack_fn is not None:
        try:
            spec["memory_context"] = memory_pack_fn(intent, budget=None)
        except Exception:
            spec["memory_context"] = {"items": [], "provenance": [], "note": "memory pack unavailable"}
    return {
        "augmented_spec": spec,
        "unknowns": unknowns,
    }


def summarize_for_director(augmented: dict[str, Any]) -> str:
    spec = augmented.get("augmented_spec", augmented)
    lines = []
    lines.append(f"Goal: {spec.get('goal', '')}")
    if spec.get("scope"):
        lines.append("Actions: " + ", ".join(spec["scope"]))
    if spec.get("deliverables"):
        lines.append("Deliverables: " + ", ".join(spec["deliverables"]))
    unknowns = spec.get("unknowns", [])
    if unknowns:
        lines.append("Unknowns that need config: " + "; ".join(u["message"] for u in unknowns))
    return "\n".join(lines)
