"""Per-seat workspace files/revisions/path safety/secret references per packet 07."""
from __future__ import annotations
import hashlib
import re
from typing import Any

from .db import Database
from .errors import InvalidError, UnsafeError
from .teams import require_seat

FORBIDDEN_PATH_RE = re.compile(r"(^/|\.\.|\\|^~|^[A-Za-z][A-Za-z0-9+.-]*://|^[A-Za-z]:)")


def validate_relative_path(path: str) -> str:
    plain = ("That file path is not allowed, so nothing was opened or "
             "written. Use a plain relative path inside the teammate's folder.")
    if not isinstance(path, str) or not path.strip():
        raise InvalidError("Enter a file path inside the teammate's folder first.")
    if FORBIDDEN_PATH_RE.search(path):
        raise UnsafeError(plain, {"field": "path"})
    parts = [p for p in path.split("/") if p]
    if not parts or any(p in ("..", ".") for p in parts):
        raise UnsafeError(plain, {"field": "path"})
    if any(ord(c) < 32 for c in path):
        raise UnsafeError(plain, {"field": "path"})
    return "/".join(parts)


class AgentFS:
    def __init__(self, db: Database) -> None:
        self.db = db

    def list_files(self, seat: str) -> list[dict[str, Any]]:
        require_seat(seat, "seat")
        return self.db.list_agent_files(seat)

    def get_file(self, seat: str, path: str) -> dict[str, Any]:
        require_seat(seat, "seat")
        return self.db.get_agent_file(seat, validate_relative_path(path))

    def put_file(self, seat: str, path: str, content: str, owner: str,
                 visibility: str = "seat") -> dict[str, Any]:
        require_seat(seat, "seat")
        require_seat(owner, "owner")
        path = validate_relative_path(path)
        if not isinstance(content, str):
            raise InvalidError("That file's content could not be read as text, so nothing was written.")
        sha = hashlib.sha256(content.encode("utf-8")).hexdigest()
        return self.db.put_agent_file(seat, path, content, sha, owner, visibility)

    def is_secret_reference(self, path: str) -> bool:
        if not isinstance(path, str):
            return False
        low = path.lower()
        return any(k in low for k in ("secret", "password", "token", "key")) and low.endswith((".ref", ".meta"))

    def seed_default(self, seat: str, role: str) -> list[dict[str, Any]]:
        """Seed role/soul/skill/config/calendar files for a seat."""
        created = []
        for name, content in [
            ("role.md", f"# Role\n{seat}: {role}\n"),
            ("soul.md", f"# Soul\n{seat} identity and principles.\n"),
            ("skills.md", f"# Skills\n{seat} skills.\n"),
            ("config.json", '{"seat":"%s"}\n' % seat),
            ("calendar.md", "# Calendar\n"),
        ]:
            try:
                created.append(self.put_file(seat, name, content, owner=seat))
            except Exception:
                continue
        return created
