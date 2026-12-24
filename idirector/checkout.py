"""Checkout socket (Everest/tool fix, staging). Standard adapter contract:
  create_session(email, idempotency_key) -> {id,url,status,payment_status,provider,livemode}
  verify_webhook(raw_body: bytes, signature_header) -> normalized event
    {event_id,type,session_id,payment_status,email}
Adapters are swappable without engine changes. StripeTestModeAdapter is
the real network socket: POST https://api.stripe.com/v1/checkout/sessions
with a test-mode key only (sk_test_/rk_test_; a live key is refused
before any network call), a price id, and success/cancel URLs, all named
by config/env labels whose values are injected by the caller. Its HTTP
transport is injectable for bench tests (same callable shape as
providers.BrainProvider: transport(url, headers, body, timeout) ->
{"status": int, "body": str}); without an injected transport it uses
pinned_http (DNS-pinned, no redirects; see pinned_http.py).
Missing/blank labels fail closed BLOCKED naming every missing
label, and no network call is made. StripeShapedAdapter mirrors Stripe's
webhook signing (t=,v1=HMAC_SHA256(secret,"t.raw")) and event shape but
makes NO network call: it stays as the explicit bench/swap twin, never
the default. StubAdapter is the other swap-test twin. License is issued
ONLY on a verified paid completed event; event/session idempotency is
enforced in CheckoutService."""
from __future__ import annotations
import hashlib, hmac, json, os, sqlite3, time, urllib.parse, uuid
from typing import Any, Callable, Protocol
from .errors import FailError, InvalidError, UnsafeError, BlockedError
from .pinned_http import PinnedHTTPError, pinned_request

# Config/env labels for the real Stripe test-mode socket. Values are
# Billy-entered into the app process environment / config only; they are
# never copied from connector/vault surrogates and never logged/returned.
STRIPE_SECRET_KEY_ENV = "IDIRECTOR_STRIPE_SECRET_KEY"
STRIPE_PRICE_ID_ENV = "IDIRECTOR_STRIPE_PRICE_ID"
STRIPE_WEBHOOK_SECRET_ENV = "IDIRECTOR_STRIPE_WEBHOOK_SECRET"
LICENSE_SECRET_ENV = "IDIRECTOR_LICENSE_SECRET"
STRIPE_API_BASE = "https://api.stripe.com"
STRIPE_CHECKOUT_SESSIONS_URL = STRIPE_API_BASE + "/v1/checkout/sessions"
# The one buyer price: $29 one time founding license. The price_id is opaque, so its
# amount/currency are asserted on every session Stripe returns and on
# every paid webhook before a license is issued; mode="payment" (below)
# is what makes a recurring price unusable for this checkout.
EXPECTED_AMOUNT_CENTS = 2900
EXPECTED_CURRENCY = "usd"

class CheckoutAdapter(Protocol):
    name: str
    def create_session(self, email: str, idempotency_key: str) -> dict[str, Any]: ...
    def verify_webhook(self, raw_body: bytes, signature_header: str | None) -> dict[str, Any]: ...

_EMAIL_RE = __import__("re").compile(
    r"^[^@\s.][^@\s]*@[^@\s.]+(\.[^@\s.]+)+$")

def _check_email_idem(email: Any, idem: Any) -> None:
    if not email or not isinstance(email, str) or not email.strip():
        raise InvalidError(
            "Enter the email your license should be sent to — it cannot be empty.",
            {"field": "email", "code": "email_required"})
    if not _EMAIL_RE.match(email.strip()):
        raise InvalidError(
            "That email does not look complete. Check it — your license "
            "is sent to this address.",
            {"field": "email", "code": "email_invalid"})
    if not idem or not isinstance(idem, str) or not idem.strip() or len(idem) > 255:
        # Blank keys collide across buyers; keys past Stripe's 255-char
        # header limit truncate there while staying distinct here.
        raise InvalidError(
            "Checkout could not start safely, so nothing was charged. "
            "Refresh the page and try again.",
            {"field": "idempotency_key", "code": "idempotency_key_invalid"})

def validate_checkout_request(email: Any, idempotency_key: Any) -> None:
    """Validate before any adapter/config check, so a bad email always
    gets the plain validation verdict — never a config/blocked error
    and never silence. Raises InvalidError; returns None when valid."""
    _check_email_idem(email, idempotency_key)

class _Base:
    name = "base"; prefix = "cs"
    def __init__(self) -> None:
        self._by_idem: dict[str, dict[str, Any]] = {}
    def create_session(self, email: str, idempotency_key: str) -> dict[str, Any]:
        _check_email_idem(email, idempotency_key)
        email = email.strip()
        prior = self._by_idem.get(idempotency_key)
        if prior:
            if prior["email"] != email:
                raise InvalidError("That checkout attempt was already used for a different email, so nothing was charged. Refresh the page and try again.", {"field": "idempotency_key"})
            return dict(prior, idempotent_replay=True)
        sid = f"{self.prefix}_{uuid.uuid4().hex[:24]}"
        sess = {"id": sid, "url": f"staging://checkout/{self.name}/{sid}", "status": "open",
                "payment_status": "unpaid", "provider": self.name, "livemode": False,
                "email": email, "idempotent_replay": False}
        self._by_idem[idempotency_key] = sess
        return dict(sess)
    def _normalize(self, obj: dict[str, Any]) -> dict[str, Any]:
        data = (obj.get("data") or {}).get("object") or obj
        return {"event_id": obj.get("id"), "type": obj.get("type"),
                "session_id": data.get("id"), "payment_status": data.get("payment_status"),
                "amount_total": data.get("amount_total"),
                "currency": data.get("currency"),
                "livemode": data.get("livemode"),
                "email": data.get("customer_email") or (data.get("customer_details") or {}).get("email")}

def sign_webhook_payload(secret: str | bytes, raw_body: bytes, timestamp: int | None = None) -> str:
    """Test/staging helper producing a Stripe-shaped signature header."""
    t = int(timestamp if timestamp is not None else time.time())
    key = secret.encode() if isinstance(secret, str) else secret
    sig = hmac.new(key, f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return f"t={t},v1={sig}"

class StripeShapedAdapter(_Base):
    name = "stripe_shaped"; prefix = "cs_test"
    def __init__(self, webhook_secret: str | bytes | None, tolerance_seconds: int = 300) -> None:
        super().__init__()
        if not webhook_secret or (isinstance(webhook_secret, str) and not webhook_secret.strip()):
            raise BlockedError("checkout webhook secret missing",
                               field="env.IDIRECTOR_STRIPE_WEBHOOK_SECRET")
        self._secret = webhook_secret.encode() if isinstance(webhook_secret, str) else webhook_secret
        self.tolerance = tolerance_seconds
    def verify_webhook(self, raw_body: bytes, signature_header: str | None) -> dict[str, Any]:
        if not signature_header:
            raise UnsafeError("missing webhook signature", {"field": "Stripe-Signature"})
        # Stripe may send several v1 values during secret rotation;
        # accept if ANY v1 matches (constant-time per candidate).
        t = None; v1s: list[str] = []
        for p in signature_header.split(","):
            if "=" not in p:
                continue
            k, v = p.split("=", 1)
            if k.strip() == "t":
                try: t = int(v)
                except ValueError: t = None
            elif k.strip() == "v1":
                v1s.append(v.strip())
        if t is None or not v1s:
            raise UnsafeError("malformed webhook signature", {"field": "Stripe-Signature"})
        if abs(time.time() - t) > self.tolerance:
            raise UnsafeError("webhook timestamp outside tolerance", {"field": "Stripe-Signature"})
        expected = hmac.new(self._secret, f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
        if not any(hmac.compare_digest(expected, v1) for v1 in v1s):
            raise UnsafeError("webhook signature verification failed", {"field": "Stripe-Signature"})
        try:
            obj = json.loads(raw_body.decode("utf-8"))
        except Exception:
            raise InvalidError("webhook body is not valid JSON")
        ev = self._normalize(obj)
        if not ev["event_id"] or not ev["type"]:
            raise InvalidError("webhook event missing id/type")
        return ev

def _blank(value: Any) -> bool:
    return not isinstance(value, str) or not value.strip()


def _valid_return_url(value: Any) -> bool:
    if _blank(value):
        return False
    parsed = urllib.parse.urlparse(value.strip())
    if parsed.scheme == "https" and parsed.netloc:
        return True
    # Local staging return URLs only; never plain-http remote.
    return (parsed.scheme == "http"
            and parsed.hostname in ("localhost", "127.0.0.1", "::1"))


class StripeTestModeAdapter(StripeShapedAdapter):
    """Real Stripe Checkout Session socket, test mode only.

    Construction validates every label before any network call:
    webhook secret (whsec_...), secret key (sk_test_/rk_test_ only --
    sk_live_/rk_live_ refused, so this socket can never place a real
    charge), price id (price_...), success_url, cancel_url. Missing or
    blank values raise BlockedError naming ALL missing labels in
    details["missing"] (field = first). Present-but-wrong-format values
    raise BlockedError naming that label; values are never echoed.
    Webhook verification is inherited unchanged from StripeShapedAdapter.
    """
    name = "stripe"; prefix = "cs_test"

    def __init__(self, webhook_secret: str | bytes | None,
                 secret_key: str | None = None,
                 price_id: str | None = None,
                 success_url: str | None = None,
                 cancel_url: str | None = None,
                 transport: Callable[..., dict[str, Any]] | None = None,
                 timeout_seconds: float = 30.0,
                 webhook_secret_env: str = STRIPE_WEBHOOK_SECRET_ENV,
                 secret_key_env: str = STRIPE_SECRET_KEY_ENV,
                 price_id_env: str = STRIPE_PRICE_ID_ENV,
                 tolerance_seconds: int = 300) -> None:
        missing: list[str] = []
        if isinstance(webhook_secret, bytes):
            webhook_blank = not webhook_secret.strip()
        else:
            webhook_blank = _blank(webhook_secret)
        if webhook_blank:
            missing.append(f"env.{webhook_secret_env}")
        if _blank(secret_key):
            missing.append(f"env.{secret_key_env}")
        if _blank(price_id):
            missing.append(f"env.{price_id_env}")
        if _blank(success_url):
            missing.append("checkout.success_url")
        if _blank(cancel_url):
            missing.append("checkout.cancel_url")
        if missing:
            raise BlockedError(
                "stripe test-mode checkout BLOCKED, missing: " + ", ".join(missing),
                field=missing[0], missing=missing, status="BLOCKED")
        wh = webhook_secret.decode() if isinstance(webhook_secret, bytes) else webhook_secret.strip()
        if not wh.startswith("whsec_"):
            raise BlockedError("stripe webhook secret must be a whsec_ value",
                               field=f"env.{webhook_secret_env}",
                               reason="webhook_secret_format", status="BLOCKED")
        key = secret_key.strip()
        if not (key.startswith("sk_test_") or key.startswith("rk_test_")):
            # Refuse live (and any non-test) keys before any network
            # call: this socket is test-mode only, no real charge.
            raise BlockedError("stripe secret key must be test-mode (sk_test_/rk_test_)",
                               field=f"env.{secret_key_env}",
                               reason="test_mode_key_required", status="BLOCKED")
        price = price_id.strip()
        if not price.startswith("price_"):
            raise BlockedError("stripe price id must be a price_ value",
                               field=f"env.{price_id_env}",
                               reason="price_id_format", status="BLOCKED")
        for label, url in (("checkout.success_url", success_url),
                           ("checkout.cancel_url", cancel_url)):
            if not _valid_return_url(url):
                raise BlockedError(f"{label} must be an https URL (http localhost only)",
                                   field=label, reason="return_url_format",
                                   status="BLOCKED")
        super().__init__(wh, tolerance_seconds=tolerance_seconds)
        self._secret_key = key
        self._price_id = price
        self._success_url = success_url.strip()
        self._cancel_url = cancel_url.strip()
        self._transport = transport
        self.timeout_seconds = timeout_seconds

    def __repr__(self) -> str:  # never leak key/price values
        return "<StripeTestModeAdapter provider=stripe livemode=False>"

    def _http(self, url: str, headers: dict[str, str], body: bytes) -> dict[str, Any]:
        if self._transport is not None:
            out = self._transport(url, headers, body, self.timeout_seconds)
            return out if isinstance(out, dict) else {"error": "transport", "body": ""}
        # DNS-pinned transport (see pinned_http): resolve once, vet
        # every answer, dial only the vetted IP with Host/SNI/cert
        # name = original host, so the bearer key can never be
        # rebound onto a private/metadata address. Redirects are
        # never followed (a 3xx returns as a status and the caller
        # refuses it); body capped; one total deadline. The
        # return-dict shape is the old one: HTTP error statuses
        # carry error="http" with the body, transport failures
        # carry status=None. Unsafe/invalid destinations (mixed
        # or non-public DNS, TLS failure, bad timeout) fail closed
        # as error="unsafe" before any dial, mirroring providers.
        if not isinstance(url, str) or not url.startswith("https://"):
            return {"status": None, "body": "", "error": "unsafe",
                    "reason": "checkout endpoint must be https"}
        try:
            resp = pinned_request(
                "POST", url, headers=headers, body=body,
                timeout=self.timeout_seconds, policy="public",
                max_body=1_000_000, field="checkout.endpoint")
        except PinnedHTTPError as e:
            if e.code == "timeout":
                return {"status": None, "body": "", "error": "timeout"}
            if e.kind in ("unsafe", "invalid") \
                    or e.code == "response_too_large":
                return {"status": None, "body": "", "error": "unsafe",
                        "reason": e.message}
            return {"status": None, "body": "", "error": "network",
                    "reason": e.message}
        out = {"status": resp.status,
               "body": resp.body.decode("utf-8", "replace")}
        if resp.status >= 300:
            out["error"] = "http"
        return out

    def _fail(self, message: str, **details: Any) -> FailError:
        # Scrub the exact secret value if a transport/Stripe message
        # ever echoes it; details carry labels/status/codes only.
        clean = {k: (v.replace(self._secret_key, "[REDACTED]")
                     if isinstance(v, str) else v)
                 for k, v in details.items()}
        return FailError(message.replace(self._secret_key, "[REDACTED]"),
                         {"provider": self.name, **clean})

    def create_session(self, email: str, idempotency_key: str) -> dict[str, Any]:
        _check_email_idem(email, idempotency_key)
        email = email.strip()
        prior = self._by_idem.get(idempotency_key)
        if prior:
            if prior["email"] != email:
                raise InvalidError("That checkout attempt was already used for a different email, so nothing was charged. Refresh the page and try again.",
                                   {"field": "idempotency_key"})
            return dict(prior, idempotent_replay=True)
        form = urllib.parse.urlencode({
            "mode": "payment",
            "line_items[0][price]": self._price_id,
            "line_items[0][quantity]": "1",
            "customer_email": email,
            "success_url": self._success_url,
            "cancel_url": self._cancel_url,
        }).encode("utf-8")
        headers = {
            "Authorization": f"Bearer {self._secret_key}",
            "Content-Type": "application/x-www-form-urlencoded",
            "Idempotency-Key": idempotency_key[:255],
        }
        try:
            resp = self._http(STRIPE_CHECKOUT_SESSIONS_URL, headers, form)
        except Exception as e:  # injected transport raised: no session cached
            raise self._fail("Checkout could not start, so nothing was charged. Try again in a moment.",
                             code="transport", retryable=True,
                             reason=type(e).__name__)
        status = resp.get("status")
        if isinstance(status, bool) or not isinstance(status, int):
            try:
                status = int(status)
            except (TypeError, ValueError):
                status = None
        if resp.get("error") in ("network", "timeout", "transport") or status is None:
            raise self._fail("Checkout could not reach the secure payment page, so nothing was charged. Check the connection and try again.",
                             code=str(resp.get("error") or "transport"),
                             status=status, retryable=True,
                             reason=resp.get("reason"))
        raw = resp.get("body") or ""
        if isinstance(raw, (bytes, bytearray)):
            raw = bytes(raw).decode("utf-8", "replace")
        try:
            data = json.loads(raw) if isinstance(raw, str) and raw else {}
        except json.JSONDecodeError:
            data = None
        if not (200 <= int(status) < 300):
            err = (data or {}).get("error") if isinstance(data, dict) else None
            err = err if isinstance(err, dict) else {}
            raise self._fail(
                "Checkout could not start, so nothing was charged. Try again in a moment.",
                code=str(err.get("code") or f"http_{status}"),
                stripe_type=err.get("type"), status=int(status),
                retryable=int(status) == 429 or int(status) >= 500,
                stripe_message=str(err.get("message") or "")[:300] or None)
        if not isinstance(data, dict):
            raise self._fail("Checkout sent an answer iDIRECTOR could not read, so nothing was charged. Try again in a moment.",
                             code="invalid_json", status=int(status), retryable=False)
        sid, url = data.get("id"), data.get("url")
        if data.get("livemode") is not False or not (
                isinstance(sid, str) and sid.startswith("cs_test_")):
            # A live-mode (or unlabelled) session is never handed out.
            raise self._fail("Checkout was refused before any charge, so nothing was charged.",
                             code="not_test_mode", status=int(status), retryable=False)
        if (data.get("amount_total") != EXPECTED_AMOUNT_CENTS
                or data.get("currency") != EXPECTED_CURRENCY):
            # Opaque price_id pointed at the wrong amount/currency (or
            # Stripe omitted them): never hand out that checkout URL.
            # The session is unpaid, so refusing charges nothing.
            raise self._fail("Checkout was refused before any charge, so nothing was charged.",
                             code="price_amount_mismatch", status=int(status),
                             retryable=False,
                             expected_amount_cents=EXPECTED_AMOUNT_CENTS,
                             expected_currency=EXPECTED_CURRENCY,
                             actual_amount_cents=data.get("amount_total"),
                             actual_currency=data.get("currency"))
        parsed = urllib.parse.urlparse(url) if isinstance(url, str) else None
        if not parsed or parsed.scheme != "https" or parsed.hostname != "checkout.stripe.com":
            raise self._fail("Checkout did not return a secure payment page, so nothing was charged. Try again in a moment.",
                             code="missing_checkout_url", status=int(status),
                             retryable=False)
        sess = {"id": sid, "url": url,
                "status": data.get("status") or "open",
                "payment_status": data.get("payment_status") or "unpaid",
                "provider": self.name, "livemode": False,
                "amount_total": EXPECTED_AMOUNT_CENTS,
                "currency": EXPECTED_CURRENCY,
                "email": email, "idempotent_replay": False}
        self._by_idem[idempotency_key] = sess
        return dict(sess)


def checkout_missing_labels(checkout_cfg: dict[str, Any] | None,
                            environ: Any = None,
                            license_configured: bool = True) -> list[str]:
    """Exact missing labels for the configured checkout provider, in
    wiring order. Presence only (non-blank); format is validated by the
    adapter constructor. Values are never returned."""
    cfg = checkout_cfg or {}
    env = os.environ if environ is None else environ
    provider = cfg.get("provider", "stripe")
    missing: list[str] = []
    webhook_env = cfg.get("webhook_secret_env") or STRIPE_WEBHOOK_SECRET_ENV
    if _blank(env.get(webhook_env)):
        missing.append(f"env.{webhook_env}")
    if not license_configured:
        license_env = cfg.get("license_secret_env") or LICENSE_SECRET_ENV
        missing.append(f"env.{license_env}")
    if provider == "stripe":
        secret_env = cfg.get("secret_key_env") or STRIPE_SECRET_KEY_ENV
        if _blank(env.get(secret_env)):
            missing.append(f"env.{secret_env}")
        price_env = cfg.get("price_id_env") or STRIPE_PRICE_ID_ENV
        if _blank(env.get(price_env)):
            missing.append(f"env.{price_env}")
        if _blank(cfg.get("success_url")):
            missing.append("checkout.success_url")
        if _blank(cfg.get("cancel_url")):
            missing.append("checkout.cancel_url")
    return missing


class StubAdapter(_Base):
    """Swap-test adapter: same contract, trivial shared-token signature."""
    name = "stub"; prefix = "stub"
    def __init__(self, webhook_secret: str | bytes | None = "stub") -> None:
        super().__init__()
        self._secret = webhook_secret.encode() if isinstance(webhook_secret, str) else (webhook_secret or b"stub")
    def verify_webhook(self, raw_body: bytes, signature_header: str | None) -> dict[str, Any]:
        expected = hmac.new(self._secret, raw_body, hashlib.sha256).hexdigest()
        if not signature_header or not hmac.compare_digest(expected, signature_header.strip()):
            raise UnsafeError("webhook signature verification failed", {"field": "X-Stub-Signature"})
        obj = json.loads(raw_body.decode("utf-8"))
        ev = self._normalize(obj)
        if not ev["event_id"] or not ev["type"]:
            raise InvalidError("webhook event missing id/type")
        return ev

def make_adapter(provider: str, webhook_secret: str | bytes | None,
                 **kwargs: Any) -> CheckoutAdapter:
    """Build the configured checkout socket. "stripe" is the real
    test-mode network adapter (kwargs: secret_key, price_id,
    success_url, cancel_url, transport, timeout_seconds, *_env label
    names); "stripe_shaped"/"stub" remain swappable bench twins."""
    if provider == "stripe":
        return StripeTestModeAdapter(webhook_secret, **kwargs)
    if provider == "stripe_shaped": return StripeShapedAdapter(webhook_secret)
    if provider == "stub": return StubAdapter(webhook_secret)
    raise BlockedError(f"unknown checkout provider: {provider}", field="checkout.provider")

class CheckoutService:
    """Idempotency maps persist to a SQLite store (app data dir) when
    store_path is given, so a restart replay returns the same license
    and never double-issues. Without store_path: in-memory (tests)."""
    def __init__(self, adapter: CheckoutAdapter, license_service, events=None,
                 store_path: str | None = None, license_mailer=None) -> None:
        self.adapter, self.license, self.events = adapter, license_service, events
        # In-tree license-email sender socket (idirector/license_email.py);
        # None = not configured, reported honestly, never claimed sent.
        self.license_mailer = license_mailer
        self._emailed_sessions: set[str] = set()
        self.store_path = store_path
        self._seen_events: dict[str, dict[str, Any]] = {}
        self._issued_sessions: dict[str, str] = {}
        self._created_sessions: dict[str, dict[str, Any]] = {}
        if store_path:
            parent = os.path.dirname(os.path.abspath(store_path))
            os.makedirs(parent, exist_ok=True)
            with sqlite3.connect(store_path) as conn:
                conn.execute("CREATE TABLE IF NOT EXISTS checkout_seen_events "
                             "(event_id TEXT PRIMARY KEY, result_json TEXT NOT NULL)")
                conn.execute("CREATE TABLE IF NOT EXISTS checkout_issued_sessions "
                             "(session_id TEXT PRIMARY KEY, license_key TEXT NOT NULL)")
                conn.execute("CREATE TABLE IF NOT EXISTS checkout_created_sessions "
                             "(idempotency_key TEXT PRIMARY KEY, result_json TEXT NOT NULL)")
                conn.execute("CREATE TABLE IF NOT EXISTS checkout_license_emails "
                             "(session_id TEXT PRIMARY KEY, status TEXT NOT NULL)")
                for eid, raw in conn.execute(
                        "SELECT event_id, result_json FROM checkout_seen_events"):
                    try:
                        self._seen_events[eid] = json.loads(raw)
                    except (ValueError, TypeError):
                        continue
                for sid, key in conn.execute(
                        "SELECT session_id, license_key FROM checkout_issued_sessions"):
                    self._issued_sessions[sid] = key
                for ikey, raw in conn.execute(
                        "SELECT idempotency_key, result_json FROM checkout_created_sessions"):
                    try:
                        self._created_sessions[ikey] = json.loads(raw)
                    except (ValueError, TypeError):
                        continue
                for sid, status in conn.execute(
                        "SELECT session_id, status FROM checkout_license_emails"):
                    if status == "sent":
                        self._emailed_sessions.add(sid)
    def _persist(self) -> None:
        if not self.store_path:
            return
        with sqlite3.connect(self.store_path) as conn:
            conn.executemany(
                "INSERT OR REPLACE INTO checkout_seen_events(event_id, result_json) "
                "VALUES (?, ?)",
                [(eid, json.dumps(res)) for eid, res in self._seen_events.items()])
            conn.executemany(
                "INSERT OR REPLACE INTO checkout_issued_sessions(session_id, license_key) "
                "VALUES (?, ?)",
                list(self._issued_sessions.items()))
            conn.executemany(
                "INSERT OR REPLACE INTO checkout_created_sessions(idempotency_key, result_json) "
                "VALUES (?, ?)",
                [(k, json.dumps(v)) for k, v in self._created_sessions.items()])
            conn.executemany(
                "INSERT OR REPLACE INTO checkout_license_emails(session_id, status) "
                "VALUES (?, 'sent')",
                [(sid,) for sid in self._emailed_sessions])
    def create_session(self, email: str, idempotency_key: str) -> dict[str, Any]:
        _check_email_idem(email, idempotency_key)
        email = email.strip()
        prior = self._created_sessions.get(idempotency_key)
        if prior:
            if prior.get("email") != email:
                raise InvalidError("That checkout attempt was already used for a different email, so nothing was charged. Refresh the page and try again.",
                                   {"field": "idempotency_key"})
            return dict(prior, idempotent_replay=True)
        sess = self.adapter.create_session(email, idempotency_key)
        self._created_sessions[idempotency_key] = dict(sess)
        self._persist()
        return sess
    def _send_license_email(self, session_id, email, key, result):
        """Send the issued key once per session; failure stays retryable
        on webhook redelivery and never un-issues the license."""
        if session_id in self._emailed_sessions:
            result.update(license_email_sent=True,
                          license_email_status="sent")
            return
        if self.license_mailer is None:
            result.update(license_email_sent=False,
                          license_email_status="not_configured")
            return
        try:
            self.license_mailer.send_license_email(
                email=email, license_key=key, session_id=session_id)
        except Exception:
            result.update(license_email_sent=False,
                          license_email_status="failed")
            return
        self._emailed_sessions.add(session_id)
        result.update(license_email_sent=True, license_email_status="sent")
        if self.events:
            self.events.record("checkout.license_emailed", "Checkout",
                               "checkout", str(session_id), {})
    def handle_webhook(self, raw_body: bytes, signature_header: str | None) -> dict[str, Any]:
        ev = self.adapter.verify_webhook(raw_body, signature_header)
        if ev["event_id"] in self._seen_events:
            prior = dict(self._seen_events[ev["event_id"]], duplicate=True)
            if (prior.get("license_issued") and prior.get("license_key")
                    and prior.get("email") and prior.get("session_id")):
                # Redelivery is the retry path for a failed email send.
                self._send_license_email(prior["session_id"], prior["email"],
                                         prior["license_key"], prior)
                self._seen_events[ev["event_id"]] = {
                    k: v for k, v in prior.items() if k != "duplicate"}
                self._persist()
            return prior
        result: dict[str, Any] = {"received": True, "duplicate": False, "event_id": ev["event_id"],
                                  "type": ev["type"], "license_issued": False}
        paid = ev["type"] == "checkout.session.completed" and ev["payment_status"] == "paid"
        if paid and (not ev["session_id"] or not ev.get("email")):
            # Never issue against a paid event we cannot attribute to a
            # session/buyer; not recorded as seen, so a corrected
            # redelivery can still succeed.
            raise InvalidError("paid checkout event missing session_id/email",
                               {"field": "data.object"})
        if paid and (ev.get("amount_total") != EXPECTED_AMOUNT_CENTS
                     or ev.get("currency") != EXPECTED_CURRENCY):
            # Paid, but not the $29 one-time price (wrong price_id,
            # discount to another total, or missing fields): no license.
            # Not recorded as seen, so a corrected event can still issue.
            raise InvalidError(
                "paid checkout event amount/currency is not the "
                "one-time license price; no license issued",
                {"field": "data.object.amount_total",
                 "code": "price_amount_mismatch",
                 "expected_amount_cents": EXPECTED_AMOUNT_CENTS,
                 "expected_currency": EXPECTED_CURRENCY,
                 "actual_amount_cents": ev.get("amount_total"),
                 "actual_currency": ev.get("currency")})
        if paid:
            if ev["session_id"] in self._issued_sessions:
                result.update(license_issued=True, license_key=self._issued_sessions[ev["session_id"]], duplicate_session=True)
            else:
                key = self.license.issue_key(seed=f"checkout:{ev['session_id']}:{ev.get('email') or ''}")
                self._issued_sessions[ev["session_id"]] = key
                result.update(license_issued=True, license_key=key)
                if self.events:
                    self.events.record("checkout.license_issued", "Checkout", "checkout",
                                       str(ev["session_id"]), {"event_id": ev["event_id"]})
            result.update(session_id=ev["session_id"], email=ev.get("email"),
                          amount_total=ev.get("amount_total"),
                          currency=ev.get("currency"))
            self._send_license_email(ev["session_id"], ev.get("email"),
                                     result["license_key"], result)
        self._seen_events[ev["event_id"]] = dict(result)
        self._persist()
        return result
