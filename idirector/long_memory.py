"""Long-memory organ (Python port of production long-memory.js, f0478be).

Retrieval layer only, not model weights: BM25 + dedupe + synonyms +
budget packing with citations. Zero dependencies, text never executed.
Socket contract: add_document(source, text) -> self; build() -> self;
pack(query, budget_chars) -> str with [source@offset] citations;
pack_shared_memory(query, full, budget_chars) -> str (head kept,
falls back to full text when small / no hits).
"""
from __future__ import annotations
import math
import re
from typing import Any

STOP = {"what", "is", "the", "a", "an", "of", "for", "to", "in", "does",
        "did", "was", "were", "which", "who", "how", "must", "through",
        "it", "its", "on", "and", "or", "be", "by", "at", "from", "with",
        "that", "this", "are", "as", "into", "about"}
SYN = {"write": ["spec", "draft"], "spec": ["write", "plan"],
       "check": ["quality", "review", "reject"], "quality": ["check"],
       "bad": ["reject", "fail"], "reject": ["bad", "denied"],
       "provider": ["brain", "model"], "brain": ["provider", "model", "key"],
       "internal": ["never", "private"], "never": ["internal"],
       "show": ["display", "visible"], "format": ["pattern", "license"],
       "license": ["format", "key"], "build": ["make", "create"],
       "price": ["cost", "pay"]}
_TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9_.\/-]*")


def stem(t: str) -> str:
    if len(t) > 4 and t.endswith("ies"):
        return t[:-3] + "y"
    if len(t) > 5 and t.endswith("ing"):
        return t[:-3]
    if len(t) > 4 and t.endswith("ed"):
        return t[:-2]
    if len(t) > 4 and re.search(r"(sses|xes|zes|ches|shes)$", t):
        return t[:-2]
    if len(t) > 3 and t.endswith("s") and not t.endswith("ss"):
        return t[:-1]
    return t


def tokens(s: Any) -> list[str]:
    out = []
    for m in _TOKEN_RE.finditer(str(s or "").lower()):
        t = m.group(0).strip("./")
        if t:
            out.append(stem(t))
    return out


def _hash(s: str) -> str:
    h = 5381
    for ch in s:
        h = (((h << 5) + h + ord(ch)) & 0xFFFFFFFF)
    return format(h, "x")


class LongMemory:
    """BM25 pack, chunked 700/450 with dedupe, mirroring long-memory.js."""

    def __init__(self) -> None:
        self.chunks: list[dict[str, Any]] = []
        self.df: dict[str, int] = {}
        self.avglen = 0.0
        self.seen: set[str] = set()
        self.N = 0

    def add_document(self, source: str, text: str) -> "LongMemory":
        text = str(text or "")
        size, step = 700, 450
        i = 0
        while i < len(text):
            piece = text[i:i + size]
            h = _hash(re.sub(r"\s+", " ", piece.lower()))
            last = i + size >= len(text)
            if h in self.seen:
                if last:
                    break
                i += step
                continue
            self.seen.add(h)
            tf: dict[str, int] = {}
            toks = tokens(piece)
            for t in toks:
                tf[t] = tf.get(t, 0) + 1
            if not toks:
                if last:
                    break
                i += step
                continue
            self.chunks.append({"source": source, "offset": i, "text": piece,
                                "tf": tf, "len": len(toks)})
            for k in tf:
                self.df[k] = self.df.get(k, 0) + 1
            if last:
                break
            i += step
        return self

    def build(self) -> "LongMemory":
        self.N = len(self.chunks)
        self.avglen = (sum(c["len"] for c in self.chunks)
                       / max(1, self.N))
        return self

    def idf(self, t: str) -> float:
        df = self.df.get(t, 0)
        return math.log(1 + (self.N - df + 0.5) / (df + 0.5))

    def scored(self, query: str) -> list[dict[str, Any]]:
        qw: dict[str, float] = {}
        for t in tokens(query):
            if t in STOP:
                continue
            qw[t] = qw.get(t, 0) + 1
            for syn in SYN.get(t, []):
                qw[stem(syn)] = qw.get(stem(syn), 0) + 0.45
        out = []
        for c in self.chunks:
            s = 0.0
            for t, w in qw.items():
                f = c["tf"].get(t)
                if not f:
                    continue
                s += (w * self.idf(t) * f * 2.2
                      / (f + 1.2 * (0.25 + 0.75 * c["len"]
                                    / max(1.0, self.avglen))))
            if re.search(r"\.(md|txt)$", str(c["source"]), re.I):
                s *= 1.15
            if s > 0:
                out.append({"chunk": c, "score": s, "query_weights": qw})
        out.sort(key=lambda x: x["score"], reverse=True)
        return out

    def pack(self, query: str, budget: int = 4000) -> str:
        budget = budget or 4000
        out: list[str] = []
        used = 0
        picked: list[str] = []
        for item in self.scored(query):
            c, qw = item["chunk"], item["query_weights"]
            flat = re.sub(r"\s+", " ", c["text"]).strip()
            at = -1
            low = flat.lower()
            for q in qw:
                ix = low.find(q)
                if ix != -1 and (at == -1 or ix < at):
                    at = ix
            start = max(0, at - 120)
            snip = flat[start:start + 420]
            line = f"[{c['source']}@{c['offset']}] {snip}"
            if used + len(line) + 1 > budget:
                continue
            if any(p[:200] == snip[:200] for p in picked):  # MMR-lite
                continue
            picked.append(snip)
            out.append(line)
            used += len(line) + 1
        return "\n".join(out)


def pack_shared_memory(query: str, full: str, budget: int = 4000) -> str:
    """Pack shared memory for a query, budget-capped (chars).
    Falls back to full text when memory is already small (no regression)."""
    budget = budget or 4000
    full = str(full or "")
    if not query or len(full) <= budget:
        return full
    lm = LongMemory()
    lm.add_document("shared-memory.md", full).build()
    head = full[:800]  # directives head always kept
    packed = lm.pack(query, max(0, budget - len(head) - 1))
    return (head + "\n" + packed) if packed else full[:budget]


__all__ = ["LongMemory", "pack_shared_memory", "tokens", "stem"]
