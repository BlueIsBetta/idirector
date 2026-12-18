"""Signed, expiring license keys (Everest/tool fix, staging).
Format IDIR-EEEEEEEE-NNNNNNNN-SSSSSSSS-SSSSSSSS
E=expiry epoch hex, N=nonce hex, S=HMAC-SHA256(secret,"IDIR:E:N")[:16] hex.
Secret comes from caller/env; if none, an ephemeral in-memory secret is
generated per service instance (issued keys die on restart -- fail-closed,
never a known/default secret). Real deployment: Billy-entered env secret."""
from __future__ import annotations
import hashlib, hmac, json, os, re, secrets, time
from datetime import datetime, timezone
from typing import Any
from .db import Database
from .events import EventLog
from .errors import InvalidError, BlockedError

LICENSE_RE = re.compile(r"^IDIR-([0-9A-F]{8})-([0-9A-F]{8})-([0-9A-F]{8})-([0-9A-F]{8})$")

# Server-side demo machinery (BUY-05): demo is a watermarked preview,
# capped at 5 dispatches per UTC day, and Download/Open are refused
# server-side until a license is activated. No price labels here.
DEMO_DAILY_DISPATCH_LIMIT = 5
DEMO_WATERMARK_LABEL = "Demo preview"
DEMO_DISPATCH_EVENT = "demo.dispatch_reserved"

def _sig(secret: bytes, expiry_hex: str, nonce_hex: str) -> str:
    return hmac.new(secret, f"IDIR:{expiry_hex}:{nonce_hex}".encode(), hashlib.sha256).hexdigest()[:16].upper()

def _secret_bytes(secret: str | bytes | None) -> bytes | None:
    if secret is None: return None
    return secret.encode() if isinstance(secret, str) else secret

def issue_license_key(secret: str | bytes, seed: str = "", ttl_seconds: int = 365*86400,
                      expires_at: int | None = None) -> str:
    s = _secret_bytes(secret)
    if not s: raise BlockedError("license secret missing", field="license.secret")
    exp = int(expires_at if expires_at is not None else time.time() + ttl_seconds)
    expiry_hex = f"{exp:08X}"
    nonce_hex = (hashlib.sha256(f"{seed}:{secrets.token_hex(8)}".encode()).hexdigest()[:8].upper()
                 if seed else secrets.token_hex(4).upper())
    sig = _sig(s, expiry_hex, nonce_hex)
    return f"IDIR-{expiry_hex}-{nonce_hex}-{sig[:8]}-{sig[8:]}"

def format_license_key(seed: str, secret: str | bytes | None = None, **kw) -> str:
    """Back-compat name; now REQUIRES the signing secret (no unsigned keys)."""
    if secret is None:
        raise BlockedError("license secret required to issue a key", field="license.secret")
    return issue_license_key(secret, seed=seed, **kw)

def validate_license_key(key: str, secret: str | bytes | None = None, now: int | None = None) -> bool:
    s = _secret_bytes(secret)
    if s is None or not isinstance(key, str): return False
    m = LICENSE_RE.match(key.strip().upper())
    if not m: return False
    expiry_hex, nonce_hex, sig = m.group(1), m.group(2), m.group(3) + m.group(4)
    if not hmac.compare_digest(sig, _sig(s, expiry_hex, nonce_hex)): return False
    return int(expiry_hex, 16) > int(now if now is not None else time.time())

def checksum(payload: str) -> str:  # retained helper, no longer the validation
    return hashlib.sha256(payload.encode()).hexdigest()[:8].upper()

class LicenseService:
    def __init__(self, db: Database, events: EventLog, secret: str | bytes | None = None) -> None:
        self.db, self.events = db, events
        env_secret = os.environ.get("IDIRECTOR_LICENSE_SECRET")
        if env_secret is not None and not env_secret.strip():
            env_secret = None  # whitespace-only slot is absent, fail closed
        self._secret = _secret_bytes(secret) or (env_secret.encode() if env_secret else secrets.token_bytes(32))
        self.secret_source = "injected" if secret else ("env" if env_secret else "ephemeral_in_memory")

    def slot_status(self) -> dict[str, Any]:
        """env.IDIRECTOR_LICENSE_SECRET by label/status/source only.
        Ephemeral (slot absent, nothing injected) is BLOCKED for any
        real issuance path: keys would die on restart."""
        configured = self.secret_source in ("env", "injected")
        return {"env_var_name": "IDIRECTOR_LICENSE_SECRET",
                "configured": self.secret_source == "env",
                "status": "configured" if configured else "BLOCKED",
                "source": self.secret_source, "value": None}

    def issue_key(self, seed: str = "", **kw) -> str:
        return issue_license_key(self._secret, seed=seed, **kw)

    def validate(self, key: str) -> bool:
        return validate_license_key(key, self._secret)

    def _licensed(self) -> bool:
        st = self.db.get_license_state()
        # Re-validate stored key: a tampered/expired stored key is not licensed.
        return (not st["demo"]) and bool(st["license_key"]) and self.validate(st["license_key"])

    @staticmethod
    def _utc_day(now: datetime | None = None) -> str:
        return (now or datetime.now(timezone.utc)).strftime("%Y-%m-%d")

    def demo_cap_status(self, now: datetime | None = None) -> dict[str, Any]:
        """Server record of today's demo dispatches (UTC day), counted
        from the durable events ledger so it survives restart and
        cannot be reset by clearing browser storage."""
        day = self._utc_day(now)
        row = self.db.query_one(
            "SELECT COUNT(*) AS n FROM events WHERE type = ? "
            "AND substr(created_at, 1, 10) = ?", (DEMO_DISPATCH_EVENT, day))
        used = int(row["n"]) if row is not None else 0
        licensed = self._licensed()
        return {"applies": not licensed, "limit": DEMO_DAILY_DISPATCH_LIMIT,
                "used_today": used, "day_utc": day,
                "remaining": None if licensed else max(0, DEMO_DAILY_DISPATCH_LIMIT - used)}

    def reserve_demo_dispatch(self, project_id: str,
                              now: datetime | None = None) -> dict[str, Any]:
        """Atomically count one demo dispatch against the 5/day cap.

        Licensed use is uncapped and not counted. Demo use reserves a
        slot in the events ledger inside one immediate transaction
        (count + insert serialized), so concurrent dispatches cannot
        both take the last slot. The 6th demo dispatch in a UTC day
        is refused before any brain/team work runs. A reserved slot
        stays counted even if that dispatch later fails."""
        if self._licensed():
            return {"demo": False, "counted": False, **self.demo_cap_status(now)}
        day = self._utc_day(now)
        ts = (now or datetime.now(timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self.db.transaction() as conn:
            used = int(conn.execute(
                "SELECT COUNT(*) FROM events WHERE type = ? "
                "AND substr(created_at, 1, 10) = ?",
                (DEMO_DISPATCH_EVENT, day)).fetchone()[0])
            if used >= DEMO_DAILY_DISPATCH_LIMIT:
                raise BlockedError(
                    f"demo limit reached: {DEMO_DAILY_DISPATCH_LIMIT} demo "
                    "dispatches per day; activate a license to keep building",
                    field="license.demo_cap",
                    demo_cap={"applies": True, "limit": DEMO_DAILY_DISPATCH_LIMIT,
                              "used_today": used, "day_utc": day, "remaining": 0})
            conn.execute(
                "INSERT INTO events (type,actor,entity_type,entity_id,payload,created_at,revision) "
                "VALUES (?,?,?,?,?,?,?)",
                (DEMO_DISPATCH_EVENT, "Director", "project", project_id,
                 json.dumps({"day_utc": day, "used_after": used + 1,
                             "limit": DEMO_DAILY_DISPATCH_LIMIT}), ts, 0))
        return {"demo": True, "counted": True, **self.demo_cap_status(now)}

    def state(self) -> dict[str, Any]:
        st = self.db.get_license_state()
        licensed = self._licensed()
        return {"demo": not licensed, "licensed": licensed,
                # Generic Director always; never a personal name.
                "director_label": "Director", "activated_at": st["activated_at"],
                "has_key": bool(st["license_key"]), "price_labels_present": False,
                "demo_watermark": not licensed,
                "watermark_label": None if licensed else DEMO_WATERMARK_LABEL,
                "demo_cap": self.demo_cap_status()}

    def activate(self, key: str, actor: str = "Director") -> dict[str, Any]:
        if not isinstance(key, str) or not LICENSE_RE.match(key.strip().upper()):
            raise InvalidError("license key format invalid; expected IDIR-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX", {"field": "key"})
        if not self.validate(key):
            raise InvalidError("license key rejected: bad signature or expired", {"field": "key"})
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.db.set_license_state(demo=False, license_key=key.strip().upper(), activated_at=ts)
        self.events.record("license.activated", actor, "license", "state", {"key_masked": key[:9] + "..."})
        return self.state()

    def deactivate(self, actor: str = "Director") -> dict[str, Any]:
        self.db.set_license_state(demo=True, license_key=None, activated_at=None)
        self.events.record("license.deactivated", actor, "license", "state", {})
        return self.state()

    def can_download(self) -> bool:
        return self.state()["licensed"]

    def require_licensed(self) -> None:
        if not self.can_download():
            raise BlockedError(
                "demo preview (watermarked): Download/Open of verified "
                "bundles requires an activated license",
                field="license", demo=True, demo_watermark=True,
                watermark_label=DEMO_WATERMARK_LABEL)

    def buyer_clean_director_label(self) -> str:
        return "Director"
