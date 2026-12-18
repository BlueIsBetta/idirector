"""Local Director session token hashing/expiry per packet 07. No invented external identity provider."""
from __future__ import annotations
import hashlib
import hmac
import os
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from .errors import InvalidError, UnsafeError


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


class AuthStore:
    def __init__(self, path: str, ttl_seconds: int = 3600) -> None:
        self.path = path
        self.ttl_seconds = ttl_seconds

    def _load(self) -> dict[str, Any]:
        if not os.path.exists(self.path):
            return {"sessions": {}}
        with open(self.path, "r", encoding="utf-8") as f:
            return json.load(f)

    def _save(self, data: dict[str, Any]) -> None:
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.replace(tmp, self.path)

    def create_session(self) -> str:
        return self.create_session_with_csrf()["token"]

    def create_session_with_csrf(self) -> dict[str, str]:
        token = secrets.token_urlsafe(32)
        csrf = secrets.token_urlsafe(32)
        hashed = hashlib.sha256(token.encode("utf-8")).hexdigest()
        data = self._load()
        now = _now()
        data["sessions"][hashed] = {
            "created_at": _iso(now),
            "expires_at": _iso(now + timedelta(seconds=self.ttl_seconds)),
            "csrf_sha256": hashlib.sha256(csrf.encode("utf-8")).hexdigest(),
        }
        self._save(data)
        return {"token": token, "csrf_token": csrf,
                "expires_at": _iso(now + timedelta(seconds=self.ttl_seconds))}

    def verify_csrf(self, token: str | None, csrf: str | None) -> bool:
        if not token or not csrf or not self.verify(token):
            return False
        hashed = hashlib.sha256(token.encode("utf-8")).hexdigest()
        sess = self._load().get("sessions", {}).get(hashed) or {}
        expected = sess.get("csrf_sha256")
        if not expected:
            return False
        actual = hashlib.sha256(csrf.encode("utf-8")).hexdigest()
        return hmac.compare_digest(actual, expected)

    def require_csrf(self, token: str | None, csrf: str | None) -> None:
        self.require(token)
        if not self.verify_csrf(token, csrf):
            raise UnsafeError("invalid or missing CSRF token", {"field": "X-CSRF-Token"})

    def verify(self, token: str | None) -> bool:
        if not token:
            return False
        hashed = hashlib.sha256(token.encode("utf-8")).hexdigest()
        data = self._load()
        sess = data.get("sessions", {}).get(hashed)
        if not sess:
            return False
        try:
            expires = datetime.strptime(sess["expires_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        except Exception:
            return False
        if expires < _now():
            data["sessions"].pop(hashed, None)
            self._save(data)
            return False
        return True

    def revoke(self, token: str) -> None:
        hashed = hashlib.sha256(token.encode("utf-8")).hexdigest()
        data = self._load()
        data.get("sessions", {}).pop(hashed, None)
        self._save(data)

    def require(self, token: str | None) -> None:
        if not self.verify(token):
            raise UnsafeError("invalid or expired Director session token", {"field": "Authorization"})
