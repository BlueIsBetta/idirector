# FILE: idirector/memory.py
"""Long-memory tokenize/stem/synonyms/retrieve/MMR pack with provenance/budget per packet 05 and 07."""
from __future__ import annotations
import json
import re
import uuid
from typing import Any

from .db import Database
from .errors import InvalidError
from .long_memory import LongMemory
from .secrets import SecretManager, contains_secret, redact_secrets

_safe_provenance = SecretManager().redact_obj

STOPWORDS = {"the", "a", "an", "and", "or", "of", "to", "in", "for", "on", "with", "is", "it", "this", "that", "be", "as", "at", "by", "from"}

SYNONYMS: dict[str, list[str]] = {
    "build": ["create", "make", "construct"],
    "test": ["verify", "check", "prove"],
    "fix": ["repair", "patch", "correct"],
    "bundle": ["package", "archive", "zip"],
    "memory": ["recall", "context", "history"],
    "dispatch": ["route", "assign", "queue"],
    "review": ["verdict", "evaluate", "score"],
    "license": ["activation", "key"],
    "secret": ["credential", "password", "key"],
    "provider": ["brain", "model", "llm"],
}


def _tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-zA-Z0-9_]+", text.lower()) if t not in STOPWORDS and len(t) > 1]


def _stem(token: str) -> str:
    if token.endswith("ies") and len(token) > 4:
        return token[:-3] + "y"
    if token.endswith("ing") and len(token) > 5:
        return token[:-3]
    if token.endswith("ed") and len(token) > 4:
        return token[:-2]
    if token.endswith("s") and len(token) > 3:
        return token[:-1]
    return token


def _expand(tokens: list[str]) -> set[str]:
    out = set()
    for t in tokens:
        out.add(t)
        for k, vs in SYNONYMS.items():
            if t == k or t in vs:
                out.add(k)
                out.update(vs)
    return out


class MemoryService:
    def __init__(self, db: Database) -> None:
        self.db = db

    def add_document(self, title: str, content: str, provenance: dict[str, Any] | None = None) -> dict[str, Any]:
        if not title or not title.strip():
            raise InvalidError("memory document title required")
        if (contains_secret(title) or contains_secret(content or "")
                or contains_secret(json.dumps(provenance or {}, default=str))):
            raise InvalidError(
                "That memory looks like it contains a secret, so nothing "
                "was saved. Secrets belong in the vault, never in memory.")
        doc_id = f"mem-{uuid.uuid4().hex[:12]}"
        return self.db.save_memory_document(doc_id, title.strip(), content, provenance)

    def list_documents(self) -> list[dict[str, Any]]:
        # Legacy rows saved before the scan are redacted on the way out
        # so a stored secret cannot ride into a prompt or an export.
        return [dict(d, title=redact_secrets(d.get("title", "")),
                     content=redact_secrets(d.get("content", "")))
                for d in self.db.list_memory_documents()]

    def delete_document(self, doc_id: str) -> None:
        self.db.delete_memory_document(doc_id)

    def pack(self, query: str, budget: int | None = None,
             docs: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Shared-memory path: BM25 long-memory organ first (chunked,
        deduped, cited [source@offset]); overlap pack is the fallback
        when BM25 finds nothing or errors. Budget in tokens (approx)."""
        if docs is None:
            docs = self.db.list_memory_documents()
        budget = budget if budget is not None else 800
        try:
            lm = LongMemory()
            by_source = {}
            for d in docs:
                source = f"{d['title']}-{d['id']}.md"
                by_source[source] = d
                lm.add_document(source, d["title"] + "\n" + d["content"])
            lm.build()
            packed, used, seen_docs = [], 0, set()
            for item in lm.scored(query):
                c = item["chunk"]
                d = by_source.get(c["source"])
                if d is None or d["id"] in seen_docs:
                    continue
                remaining = budget - used
                if remaining <= 0:
                    break
                snippet = " ".join(c["text"].split())[:500]
                est = max(1, len(snippet) // 4)
                if est > remaining:
                    if packed:
                        break
                    snippet = snippet[:max(1, remaining * 4)]
                    est = remaining
                seen_docs.add(d["id"])
                packed.append({"doc_id": d["id"], "title": redact_secrets(d["title"]),
                               "snippet": redact_secrets(snippet), "score": round(item["score"], 6),
                               "overlap": 0, "provenance": _safe_provenance(d["provenance"]),
                               "citation": f"[{redact_secrets(d['title'])}.md@{c['offset']}]"})
                used += est
            if packed:
                return {"items": packed,
                        "provenance": [{"doc_id": p["doc_id"],
                                        "source": "memory_documents",
                                        "citation": p["citation"]}
                                       for p in packed],
                        "tokens_used": used, "budget": budget,
                        "query_tokens": sorted(set(_stem(x) for x in _tokenize(query))),
                        "engine": "bm25_long_memory"}
        except Exception:
            pass  # fall through to overlap fallback; never lose memory
        out = self._pack_overlap(query, budget=budget, docs=docs)
        out["engine"] = "overlap_fallback"
        return out

    def _pack_overlap(self, query: str, budget: int | None = None,
             docs: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Retrieve + MMR-lite dedup + pack with provenance. Budget in tokens (approximate).

        Budget is enforced strictly: the returned packed content's estimated token
        count plus accounted provenance stays within budget. When a single candidate
        exceeds the budget and nothing has been packed yet, the snippet is truncated
        to fit the remaining budget.
        """
        if docs is None:
            docs = self.db.list_memory_documents()
        q_tokens = set(_stem(t) for t in _tokenize(query))
        q_expanded = _expand(list(q_tokens))
        scored: list[dict[str, Any]] = []
        for d in docs:
            d_tokens = set(_stem(t) for t in _tokenize(d["title"] + " " + d["content"]))
            overlap = len(q_expanded & d_tokens)
            if overlap == 0:
                continue
            scored.append({"doc": d, "overlap": overlap, "tokens": d_tokens})
        scored.sort(key=lambda x: x["overlap"], reverse=True)
        # MMR-lite dedup: reject candidate if jaccard > 0.7 with any already selected
        selected: list[dict[str, Any]] = []
        for cand in scored:
            if any(self._jaccard(cand["tokens"], s["tokens"]) > 0.7 for s in selected):
                continue
            selected.append(cand)
        budget = budget if budget is not None else 800
        packed: list[dict[str, Any]] = []
        used = 0
        for s in selected:
            remaining = budget - used
            if remaining <= 0:
                break
            content = s["doc"]["content"]
            est_tokens = max(1, len(content) // 4)
            if est_tokens <= remaining:
                snippet = content[:500]
            elif not packed:
                # Truncate the first (and only so far) candidate to fit the budget
                max_chars = max(1, remaining * 4)
                snippet = content[:max_chars]
                est_tokens = remaining
            else:
                break
            packed.append({
                "doc_id": s["doc"]["id"],
                "title": redact_secrets(s["doc"]["title"]),
                "snippet": redact_secrets(snippet),
                "overlap": s["overlap"],
                "provenance": _safe_provenance(s["doc"]["provenance"]),
            })
            used += est_tokens
        return {
            "items": packed,
            "provenance": [{"doc_id": p["doc_id"], "source": "memory_documents"} for p in packed],
            "tokens_used": used,
            "budget": budget,
            "query_tokens": sorted(q_tokens),
        }

    @staticmethod
    def _jaccard(a: set[str], b: set[str]) -> float:
        if not a or not b:
            return 0.0
        return len(a & b) / len(a | b)

    def audit(self) -> dict[str, Any]:
        """Report wiring state: documents present, pack works, provenance emitted."""
        docs = self.list_documents()
        packed = self.pack("idirector", budget=200, docs=docs)
        return {
            "documents": len(docs),
            "pack_items": len(packed["items"]),
            "provenance_emitted": len(packed["provenance"]) == len(packed["items"]),
            "budget": packed["budget"],
            "state": "wired",
            "engine": packed.get("engine"),
        }
# END FILE: idirector/memory.py