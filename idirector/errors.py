"""Structured exceptions per packet 07: Blocked/Fail/Invalid/Unsafe with details."""
from __future__ import annotations
from typing import Any


class IDirectorError(Exception):
    code = "error"
    http_status = 500

    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details: dict[str, Any] = details or {}

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": False,
            "error": {"code": self.code, "message": self.message, "details": self.details},
        }


class BlockedError(IDirectorError):
    code = "blocked"
    http_status = 409

    def __init__(self, message: str, field: str | None = None, **details: Any) -> None:
        d = dict(details)
        if field is not None:
            d["field"] = field
        super().__init__(message, d)


class FailError(IDirectorError):
    code = "fail"
    http_status = 422


class InvalidError(IDirectorError):
    code = "invalid"
    http_status = 400


class UnsafeError(IDirectorError):
    code = "unsafe"
    http_status = 403
