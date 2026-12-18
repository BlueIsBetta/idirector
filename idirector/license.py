"""Canonical signed license keys (Billy contract, Dec 18 2026).
Format IDIR1.<base64url payload>.<base64url HMAC-SHA256>
Payload binds product/edition/order-ref/issue-time, term="perpetual",
and carries NO exp claim: the one-time Studio & Command license never
expires. The 365-day expiry path is retired. Revocation is by issued-key
server record status (refund/chargeback/fraud/abuse), never blanket expiry.
Secret comes from caller/env secure server config only, by label/status,
never client/bundle/chat/log/memory. Legacy IDR- checksum keys are NOT
accepted here; they verify only against exact issued-key server records
during the 12-month transition (license-delivery Worker /verify)."""
from __future__ import annotations
import base64, hashlib, hmac, json, os, re, secrets, time
from datetime import datetime, timezone
from typing import Any
from .db import Database
from .events import EventLog
from .errors import InvalidError, BlockedError

LICENSE_RE = re.compile(r"^IDIR1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$")
LEGACY_RE = re.compile(r"^IDR-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}){3}$")
# Strict signed-payload schema: exactly the fields the issuer mints
# (issue_license_key), no extras -- a future field means a new key
# version prefix, not a silently-accepted IDIR1 payload. "exp" is
# therefore rejected as an extra field, as before.
_PAYLOAD_FIELDS = frozenset({"p", "e", "term", "kid", "iat", "ref", "n"})
_REF_RE = re.compile(r"^[0-9a-f]{16}$")          # sha256(order_ref)[:16]
_KID_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")   # same kid charset as Worker
_NONCE_RE = re.compile(r"^[A-Za-z0-9_-]{12}$")   # base64url(9 random bytes), unpadded
_FUTURE_IAT_SKEW_SECONDS = 300                   # issuer/verifier clock skew only

def _strict_payload_schema_ok(payload: dict[str, Any], now_i: int) -> bool:
    """Types/formats only for p/e/term: their VALUES are still judged
    after signature verification (wrong_product/wrong_edition stay
    reserved for validly signed keys). Everything else, including a
    future iat, is a schema failure here."""
    if set(payload) != _PAYLOAD_FIELDS:
        return False
    if not all(isinstance(payload[f], str) for f in ("p", "e", "term")):
        return False
    kid = payload["kid"]
    if not isinstance(kid, str) or not _KID_RE.match(kid):
        return False
    iat = payload["iat"]
    # type(...) is int, not isinstance: bool is an int subclass.
    # No lower bound beyond >0 and no expiry: perpetual keys issued
    # years ago stay valid; only future-dated keys are rejected.
    if type(iat) is not int or not 0 < iat <= now_i + _FUTURE_IAT_SKEW_SECONDS:
        return False
    if not isinstance(payload["ref"], str) or not _REF_RE.match(payload["ref"]):
        return False
    if not isinstance(payload["n"], str) or not _NONCE_RE.match(payload["n"]):
        return False
    return True

LICENSE_ERRORS = {
    "malformed": "That key does not look complete. Paste the whole key from your license email and try again — your key is still in the box.",
    "tampered": "That key does not verify — it may have been copied incompletely or changed. Paste the complete key exactly as it arrived in your email and try again. Your key stays in the box.",
    "wrong_product": "That is a valid key, but for a different product — not iDIRECTOR Studio & Command Edition. Check the key in your iDIRECTOR email and try again. Your key stays in the box.",
    "wrong_edition": "That is a valid key, but for a different iDIRECTOR edition — not Studio & Command. Check the key in your iDIRECTOR email and try again. Your key stays in the box.",
    "revoked": "That license key has been revoked and cannot activate iDIRECTOR. If you bought the Studio & Command Edition, email licenses@getidirector.com from your order email and we will sort it out. Your key stays in the box so you can compare it.",
    "legacy": "That earlier IDR key is checked against our issued-key records during the 12-month transition. If it is not accepted here, email licenses@getidirector.com for your signed replacement key. You do not need to buy again.",
}

# Server-side demo machinery (BUY-05): demo is a watermarked preview,
# capped at 5 dispatches per UTC day, and Download/Open are refused
# server-side until a license is activated. No price labels here.
DEMO_DAILY_DISPATCH_LIMIT = 5
DEMO_WATERMARK_LABEL = "Demo preview"
DEMO_DISPATCH_EVENT = "demo.dispatch_reserved"

def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

def _b64url_decode(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def _secret_bytes(secret: str | bytes | None) -> bytes | None:
    if secret is None: return None
    return secret.encode() if isinstance(secret, str) else secret

def canonical_payload_bytes(payload: dict[str, Any]) -> bytes:
    """THE canonical payload JSON, byte-identical in Worker and Python:
    sorted keys, compact separators, ensure-ascii escaping. The Worker
    must emit and require exactly these bytes (its pre-patch
    JSON.stringify insertion order p,e,term,kid,iat,ref,n made every
    Worker-issued key read "tampered" here)."""
    return json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()

def issue_license_key(secret: str | bytes, seed: str = "", order_ref: str = "",
                      issued_at: int | None = None) -> str:
    s = _secret_bytes(secret)
    if not s: raise BlockedError("license secret missing", field="license.secret")
    payload = {"p": "idirector", "e": "studio-command", "term": "perpetual",
               "kid": os.environ.get("LICENSE_SIGNING_KID") or "k1",
               "iat": int(issued_at if issued_at is not None else time.time()),
               "ref": hashlib.sha256(str(order_ref or seed).encode()).hexdigest()[:16],
               "n": _b64url(secrets.token_bytes(9))}
    body = _b64url(canonical_payload_bytes(payload))
    sig = hmac.new(s, f"IDIR1.{body}".encode(), hashlib.sha256).digest()
    return f"IDIR1.{body}.{_b64url(sig)}"

def format_license_key(seed: str, secret: str | bytes | None = None, **kw) -> str:
    """Back-compat name; now REQUIRES the signing secret (no unsigned keys)."""
    if secret is None:
        raise BlockedError("license secret required to issue a key", field="license.secret")
    return issue_license_key(secret, seed=seed, **kw)

def validate_license_key_detailed(key: str, secret: str | bytes | None = None,
                                  now: int | None = None,
                                  prev_secret: str | bytes | None = None) -> dict[str, Any]:
    """Distinct honest verdicts. `now` is accepted for QA simulated dates;
    a perpetual key validates at +1/+5/+10 years — there is no expiry."""
    s = _secret_bytes(secret)
    if not isinstance(key, str) or not key.strip():
        return {"ok": False, "code": "malformed", "message": LICENSE_ERRORS["malformed"]}
    k = key.strip()
    if LEGACY_RE.match(k.upper()):
        return {"ok": False, "code": "legacy", "message": LICENSE_ERRORS["legacy"]}
    m = LICENSE_RE.match(k)
    if not m:
        return {"ok": False, "code": "malformed", "message": LICENSE_ERRORS["malformed"]}
    # Structural classification first: a malformed signed key is
    # malformed even when the server secret is absent — never
    # misreported as server_not_configured/unreachable.
    if len(m.group(1)) % 4 == 1 or len(m.group(2)) % 4 == 1:
        return {"ok": False, "code": "malformed", "message": LICENSE_ERRORS["malformed"]}
    try:
        payload_bytes = _b64url_decode(m.group(1))
        # UTF-8 fatal, exactly like the Worker's TextDecoder: json.loads
        # on raw bytes would otherwise sniff UTF-16/32 and diverge.
        payload = json.loads(payload_bytes.decode("utf-8"))
        given = _b64url_decode(m.group(2))
    except Exception:
        return {"ok": False, "code": "malformed", "message": LICENSE_ERRORS["malformed"]}
    # Canonical base64url only: a 32-byte signature encodes to 43 chars
    # whose last char carries 2 unused bits, so non-canonical variants
    # decode to identical bytes and must not verify as a different key.
    # Encoding defects are "malformed" in both verifiers (Worker parity).
    if _b64url(payload_bytes) != m.group(1) or _b64url(given) != m.group(2):
        return {"ok": False, "code": "malformed", "message": LICENSE_ERRORS["malformed"]}
    if not isinstance(payload, dict) or len(given) != 32:
        return {"ok": False, "code": "malformed", "message": LICENSE_ERRORS["malformed"]}
    # Strict schema + canonical payload JSON, classified tampered like
    # the canonical-base64url check above (padded segments never reach
    # here: LICENSE_RE excludes "=", so padding stays malformed).
    # Re-serializing exactly as the issuer does (sort_keys, compact
    # separators, ensure_ascii) rejects reordered/whitespace/duplicate-
    # key/non-UTF-8 payloads that json.loads would otherwise accept.
    # Runs before the secret check, same as the structural checks
    # above, so verdicts do not depend on server configuration.
    now_i = int(time.time()) if now is None else int(now)
    if (canonical_payload_bytes(payload) != payload_bytes
            or not _strict_payload_schema_ok(payload, now_i)):
        return {"ok": False, "code": "tampered", "message": LICENSE_ERRORS["tampered"]}
    kid = payload.get("kid")
    if kid is not None and kid == os.environ.get("LICENSE_SIGNING_KID_PREV") and prev_secret:
        s = _secret_bytes(prev_secret)  # rotation overlap: previous kid, previous secret label only
    elif kid is not None and kid != (os.environ.get("LICENSE_SIGNING_KID") or "k1"):
        return {"ok": False, "code": "tampered", "message": LICENSE_ERRORS["tampered"]}
    if s is None:
        return {"ok": False, "code": "server_not_configured",
                "message": "License verification is not available right now. Your key is still in the box; try again in a few minutes. This does not mean your key is invalid."}
    expected = hmac.new(s, f"IDIR1.{m.group(1)}".encode(), hashlib.sha256).digest()
    if not hmac.compare_digest(given, expected):
        return {"ok": False, "code": "tampered", "message": LICENSE_ERRORS["tampered"]}
    if payload.get("p") != "idirector":
        return {"ok": False, "code": "wrong_product", "message": LICENSE_ERRORS["wrong_product"]}
    if payload.get("e") != "studio-command":
        return {"ok": False, "code": "wrong_edition", "message": LICENSE_ERRORS["wrong_edition"]}
    if payload.get("term") != "perpetual" or "exp" in payload:
        return {"ok": False, "code": "tampered", "message": LICENSE_ERRORS["tampered"]}
    return {"ok": True, "code": "ok", "edition": "studio-command", "term": "perpetual"}

def validate_license_key(key: str, secret: str | bytes | None = None, now: int | None = None) -> bool:
    return validate_license_key_detailed(key, secret, now)["ok"]

class LicenseService:
    def __init__(self, db: Database, events: EventLog, secret: str | bytes | None = None) -> None:
        self.db, self.events = db, events
        env_secret = os.environ.get("IDIRECTOR_LICENSE_SECRET")
        if env_secret is not None and not env_secret.strip():
            env_secret = None  # whitespace-only slot is absent, fail closed
        self._secret = secret or env_secret or None  # fail closed: no ephemeral secret, ever
        self.secret_source = "injected" if secret else ("env" if env_secret else "absent")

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
        if not self._secret:
            raise BlockedError("license secret missing: env.IDIRECTOR_LICENSE_SECRET",
                               field="env.IDIRECTOR_LICENSE_SECRET")
        return issue_license_key(self._secret, seed=seed, **kw)

    def validate(self, key: str) -> bool:
        prev = os.environ.get("IDIRECTOR_LICENSE_SECRET_PREV")
        return validate_license_key_detailed(
            key, self._secret, prev_secret=prev if prev and prev.strip() else None)["ok"]

    def _licensed(self) -> bool:
        st = self.db.get_license_state()
        if st["demo"] or not st["license_key"]:
            return False
        # Offline Licensed is never downgraded for a stored SIGNED key:
        # it is preserved without re-verifying the signature against a
        # possibly rotated secret, but it must still be a strict
        # canonical-schema Studio & Command perpetual payload with a
        # canonical 32-byte signature segment. A correctly-shaped forged
        # signed key remains the named offline-preserve ceiling.
        # A stored LEGACY key is NEVER licensed by shape: this backend
        # has no issued-key records, so any IDR-XXXX-... string (fake
        # ones included) would otherwise grant uncapped dispatch and
        # Download. Legacy verifies only against exact issued records
        # on the license-delivery Worker, which emails the signed
        # replacement; that signed key is what activates here. Stored
        # legacy therefore reads demo + stored_legacy_needs_reactivation
        # (see state()) until the replacement is activated -- fail
        # closed, never a checksum/shape bypass.
        key = st["license_key"].strip()
        if LEGACY_RE.match(key.upper()):
            return False
        m = LICENSE_RE.match(key)
        if not m or len(m.group(1)) % 4 == 1 or len(m.group(2)) != 43:
            return False
        try:
            payload_bytes = _b64url_decode(m.group(1))
            payload = json.loads(payload_bytes.decode("utf-8"))
            given = _b64url_decode(m.group(2))
        except Exception:
            return False
        return (isinstance(payload, dict)
                and _b64url(payload_bytes) == m.group(1)
                and _b64url(given) == m.group(2) and len(given) == 32
                and canonical_payload_bytes(payload) == payload_bytes
                and _strict_payload_schema_ok(payload, int(time.time()))
                and payload.get("p") == "idirector"
                and payload.get("e") == "studio-command"
                and payload.get("term") == "perpetual")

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
                # Honest surfacing, not silent demo: a stored legacy key
                # needs the Worker-verified signed replacement activated.
                "stored_legacy_needs_reactivation": bool(
                    st["license_key"]
                    and LEGACY_RE.match(st["license_key"].strip().upper())),
                "demo_watermark": not licensed,
                "watermark_label": None if licensed else DEMO_WATERMARK_LABEL,
                "demo_cap": self.demo_cap_status()}

    def activate(self, key: str, actor: str = "Director") -> dict[str, Any]:
        verdict = validate_license_key_detailed(key, self._secret, prev_secret=os.environ.get("IDIRECTOR_LICENSE_SECRET_PREV"))
        if not verdict["ok"]:
            raise InvalidError(verdict["message"], {"field": "key", "code": verdict["code"]})
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.db.set_license_state(demo=False, license_key=key.strip(), activated_at=ts)
        self.events.record("license.activated", actor, "license", "state", {"key_masked": key[:9] + "..."})
        return {**self.state(), "edition": verdict["edition"], "term": verdict["term"]}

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
