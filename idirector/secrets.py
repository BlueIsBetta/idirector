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
        return out

    def redact_obj(self, obj: Any) -> Any:
        if isinstance(obj, str):
            return self.redact(obj)
        if isinstance(obj, list):
            return [self.redact_obj(x) for x in obj]
        if isinstance(obj, dict):
            out = {}
            for k, v in obj.items():
                lk = k.lower()
                if any(t in lk for t in ("secret", "password", "token", "api_key", "apikey")):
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
