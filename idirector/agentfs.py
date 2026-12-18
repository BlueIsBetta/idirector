"""Per-seat workspace files/revisions/path safety/secret references per packet 07.

Cross-seat contract: a file lives in one seat's folder. Only that seat,
or a coordinator (Assistant/Operator, who issue files into seat folders),
may write it -- one builder seat cannot write into another builder's
folder by naming itself owner. ``visibility`` is ``seat`` (default: only
the owning seat and coordinators may read/list it) or ``team`` (any seat
may read it); any other value is refused instead of stored unchecked.
Reads take an explicit ``reader``; the default is the folder's own seat,
so existing self-reads keep working while cross-seat reads must name
the reader and are checked.
"""
from __future__ import annotations
import hashlib
import re
from typing import Any

from .db import Database
from .errors import InvalidError, UnsafeError
from .models import COORDINATOR_SEATS
from .secrets import contains_secret, is_secret_path
from .teams import require_seat

FORBIDDEN_PATH_RE = re.compile(r"(^/|\.\.|\\|^~|^[A-Za-z][A-Za-z0-9+.-]*://|^[A-Za-z]:)")
VISIBILITIES = {"seat", "team"}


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

    def _reader_may_read(self, seat: str, reader: str, visibility: str) -> bool:
        return (visibility == "team" or reader == seat
                or reader in COORDINATOR_SEATS)

    def list_files(self, seat: str, reader: str | None = None) -> list[dict[str, Any]]:
        require_seat(seat, "seat")
        reader = require_seat(reader or seat, "reader")
        return [f for f in self.db.list_agent_files(seat)
                if not is_secret_path(f.get("path", ""))
                and self._reader_may_read(seat, reader, f.get("visibility", "seat"))]

    def get_file(self, seat: str, path: str, reader: str | None = None) -> dict[str, Any]:
        require_seat(seat, "seat")
        reader = require_seat(reader or seat, "reader")
        path = validate_relative_path(path)
        if is_secret_path(path):
            raise UnsafeError(
                "That is a secret file, so it was not opened. Only secret "
                "names are recorded; values live in the vault.",
                {"field": "path", "seat": seat, "reader": reader})
        rec = self.db.get_agent_file(seat, path)
        if not self._reader_may_read(seat, reader, rec.get("visibility", "seat")):
            raise UnsafeError(
                f"That file is private to {seat}'s folder, so it was not opened for {reader}.",
                {"field": "reader", "seat": seat, "reader": reader})
        return rec

    def put_file(self, seat: str, path: str, content: str, owner: str,
                 visibility: str = "seat") -> dict[str, Any]:
        require_seat(seat, "seat")
        require_seat(owner, "owner")
        if visibility not in VISIBILITIES:
            raise InvalidError(
                "That file visibility is not allowed, so nothing was written. "
                "Use 'seat' (private to the teammate) or 'team' (shared).",
                {"field": "visibility"})
        if owner != seat and owner not in COORDINATOR_SEATS:
            raise UnsafeError(
                f"{owner} cannot write into {seat}'s folder, so nothing was "
                "written. A teammate writes its own folder; the Assistant or "
                "Operator may issue files into a teammate's folder.",
                {"field": "owner", "seat": seat, "owner": owner})
        path = validate_relative_path(path)
        if not isinstance(content, str):
            raise InvalidError("That file's content could not be read as text, so nothing was written.")
        if is_secret_path(path) or self.is_secret_reference(path):
            raise UnsafeError(
                "That is a secret file, so nothing was written. Secret "
                "values belong in the vault; only their names are recorded.",
                {"field": "path", "seat": seat, "owner": owner})
        if contains_secret(content):
            raise UnsafeError(
                "That file looks like it contains a secret, so nothing "
                "was written. Remove the secret and save again.",
                {"field": "content", "seat": seat, "owner": owner})
        sha = hashlib.sha256(content.encode("utf-8")).hexdigest()
        return self.db.put_agent_file(seat, path, content, sha, owner, visibility)

    def is_secret_reference(self, path: str) -> bool:
        if not isinstance(path, str):
            return False
        low = path.lower()
        return any(k in low for k in ("secret", "password", "token", "key")) and low.endswith((".ref", ".meta"))

    def seed_default(self, seat: str, role: str) -> list[dict[str, Any]]:
        """Seed role/soul/skill/config/calendar files for a seat.

        Create-only: a file the seat already has is never overwritten by
        re-seeding. Failures are reported by name after every file has
        been attempted, never swallowed into a silent partial seed.
        Returns the records actually created."""
        require_seat(seat, "seat")
        created = []
        failed = []
        for name, content in [
            ("role.md", f"# Role\n{seat}: {role}\n"),
            ("soul.md", f"# Soul\n{seat} identity and principles.\n"),
            ("skills.md", f"# Skills\n{seat} skills.\n"),
            ("config.json", '{"seat":"%s"}\n' % seat),
            ("calendar.md", "# Calendar\n"),
        ]:
            try:
                self.db.get_agent_file(seat, name)
                continue  # already exists: seat's own file wins
            except InvalidError:
                pass
            try:
                created.append(self.put_file(seat, name, content, owner=seat))
            except Exception:
                failed.append(name)
        if failed:
            raise InvalidError(
                "Some starter files could not be created for "
                f"{seat}: {', '.join(failed)}. The rest were created; "
                "nothing existing was overwritten.",
                {"field": "seed", "failed": failed})
        return created
