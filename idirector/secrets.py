"""Secret references/status/redaction per packet 07. Values only from environment at call time, never persisted/logged."""
from __future__ import annotations
import os
import re
from typing import Any

from .errors import BlockedError

# The four staging app slots (env labels only; values are Billy-entered
# into the app process environment, never copied from connector/vault
# surrogates, which cannot populate these slots).
FOUR_SLOTS = (
    "IDIRECTOR_NVIDIA_API_KEY",
    "IDIRECTOR_GEMINI_API_KEY",
    "IDIRECTOR_STRIPE_WEBHOOK_SECRET",
    "IDIRECTOR_LICENSE_SECRET",
)


# Shared secret-shape scan (mirrors js/app-11.js + js/app-13.js
# SECRET_PATTERNS): one definition for agentfs/memory/bundles/inventory
# refusal and redaction. Shapes only; no values are stored here.
_SECRET_PATTERN_SOURCES = (
    r"sk-[A-Za-z0-9_-]{16,}",
    r"sk_(?:live|test)_[A-Za-z0-9]{16,}",
    r"rk_(?:live|test)_[A-Za-z0-9]{16,}",
    r"whsec_[A-Za-z0-9]{16,}",
    r"nvapi-[A-Za-z0-9_-]{10,}",
    r"AIza[A-Za-z0-9_-]{20,}",
    r"\bAKIA[A-Z0-9]{16}\b",
    r"\bASIA[A-Z0-9]{16}\b",
    r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b",
    r"github_pat_[A-Za-z0-9_]{20,}",
    r"glpat-[A-Za-z0-9_-]{16,}",
    r"xai-[A-Za-z0-9]{20,}",
    r"gh[pousr]_[A-Za-z0-9]{20,}",
    r"xox[baprs]-[A-Za-z0-9-]{10,}",
    r"\bIDR(?:-[A-Z0-9]{4}){4}\b",
    r"\bIDIR-[A-Za-z0-9._-]{12,}",
    r"\bIDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b",
    r"(?i)-----BEGIN [A-Z ]*PRIVATE KEY-----",
    r"(?i)Bearer\s+[A-Za-z0-9._-]{20,}",
    r"(?i)\b(api[_-]?key|password|passwd|secret|token|authorization|license[_-]?key|access[_-]?key|private[_-]?key)\s*[:=]\s*['\"]?[A-Za-z0-9._-]{12,}",
    r"(?i)\b(key|license|auth)\s*[:=]\s*['\"][A-Za-z0-9._-]{16,}['\"]",
    r"(?i)[a-z][a-z0-9+.-]*://[^\s/:@]+:[^\s/@]{8,}@",
)
SECRET_PATTERNS = tuple(re.compile(p) for p in _SECRET_PATTERN_SOURCES)
_SECRET_PATH_RE = re.compile(
    r"(^|/)([^/]*\.env(\.[^/]+)?|\.envrc|id_rsa|id_ed25519|[^/]+\.(pem|key|p12|pfx))$",
    re.I)
_SECRET_PATH_OK_RE = re.compile(r"\.(example|sample|template)$", re.I)


def is_secret_path(path: Any) -> bool:
    """True for .env-family / key-material paths (templates exempt)."""
    return (isinstance(path, str)
            and bool(_SECRET_PATH_RE.search(path.replace("\\", "/")))
            and not _SECRET_PATH_OK_RE.search(path))


def contains_secret(text: Any) -> bool:
    return isinstance(text, str) and any(p.search(text) for p in SECRET_PATTERNS)


def redact_secrets(text: str) -> str:
    out = text
    for pattern in SECRET_PATTERNS:
        out = pattern.sub("[REDACTED-SECRET]", out)
    return out


def _present(env_var_name: str) -> bool:
    value = os.environ.get(env_var_name)
    return bool(value and value.strip())


def slot_status() -> dict[str, Any]:
    """Four-slot status by label only: configured/BLOCKED, never a value,
    length, or prefix. Whitespace-only counts as absent (fail closed)."""
    slots = {}
    missing = []
    for name in FOUR_SLOTS:
        configured = _present(name)
        slots[f"env.{name}"] = {
            "env_var_name": name,
            "configured": configured,
            "status": "configured" if configured else "BLOCKED",
            "value": None,
        }
        if not configured:
            missing.append(f"env.{name}")
    return {
        "slots": slots,
        "missing": missing,
        "configured_count": len(FOUR_SLOTS) - len(missing),
        "total": len(FOUR_SLOTS),
        "status": "configured" if not missing else "BLOCKED",
    }


class SecretManager:
    def __init__(self, redaction_names: list[str] | None = None) -> None:
        self.redaction_names: list[str] = list(redaction_names or [])

    def get_value(self, env_var_name: str) -> str:
        value = os.environ.get(env_var_name)
        if not value or not value.strip():
            raise BlockedError(
                f"secret environment variable not set: {env_var_name}",
                field=f"env.{env_var_name}",
            )
        return value

    def redact(self, text: str) -> str:
        if not text:
            return text
        out = text
        for name in self.redaction_names:
            value = os.environ.get(name)
            if value:
                out = out.replace(value, f"[REDACTED:{name}]")
        out = re.sub(r"(?i)(bearer\s+)[A-Za-z0-9._\-]+", r"\1[REDACTED]", out)
        out = re.sub(r"(?i)(api[_-]?key\s*[:=]\s*)[^\s,;]+", r"\1[REDACTED]", out)
        return redact_secrets(out)

    def redact_obj(self, obj: Any) -> Any:
        if isinstance(obj, str):
            return self.redact(obj)
        if isinstance(obj, list):
            return [self.redact_obj(x) for x in obj]
        if isinstance(obj, tuple):
            return tuple(self.redact_obj(x) for x in obj)
        if isinstance(obj, (set, frozenset)):
            return type(obj)(self.redact_obj(x) for x in obj)
        if isinstance(obj, dict):
            out = {}
            for k, v in obj.items():
                lk = k.lower()
                parts = set(re.split(r"[^a-z0-9]+", lk))
                if (parts & {"key", "secret", "password", "passwd", "token",
                             "authorization", "auth", "license", "credential",
                             "credentials", "private"}
                        or any(t in lk for t in ("secret", "password", "token",
                                                 "api_key", "apikey", "authorization",
                                                 "license", "credential"))):
                    out[k] = "[REDACTED]"
                else:
                    out[k] = self.redact_obj(v)
            return out
        return obj

    def describe(self, env_var_name: str) -> dict[str, Any]:
        """Describe a secret reference without exposing its value."""
        configured = _present(env_var_name)
        return {
            "env_var_name": env_var_name,
            "configured": configured,
            "status": "configured" if configured else "BLOCKED",
            "value": None,
        }

    def slot_status(self) -> dict[str, Any]:
        return slot_status()
