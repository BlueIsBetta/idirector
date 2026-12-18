"""Generic HTTP/command/browser/daemon connector interfaces; explicit config; approval required for risky actions.

Approval contract (enforced here, not advisory): every action carries a
``kind``. ``read`` needs no approval. Every other kind is risky and needs
``decision_id`` naming a decision record whose status is ``approved`` in
the decision store wired into the connector (``decisions=``: an object
with ``get_decision(id) -> {"status": ...}`` or a callable with that
shape). A risky action with no decision, a denied/pending/unknown
decision, or no decision store to verify against is refused BEFORE the
action runs (Unsafe, or Blocked naming ``connectors.decisions`` when the
store itself is missing). Unknown kinds are refused so a typo cannot
downgrade a risky action to a read. Defaults: HTTP GET/HEAD/OPTIONS is
``read``, other HTTP methods ``write``; command is ``execute``; daemon
call is ``write``; browser open is ``read``.

The browser socket has no automation organ in this build: with an
endpoint configured it still returns BLOCKED labelled
``implemented: False`` rather than faking a browser.
"""
from __future__ import annotations
import hashlib
import ipaddress
import json
import math
import os
import subprocess
import urllib.parse
from typing import Any

from .errors import BlockedError, FailError, UnsafeError, InvalidError
from .pinned_http import PinnedHTTPError, pinned_request


RISKY_KINDS = {"write", "execute", "deploy", "spend", "credential",
               "publish", "public_commitment"}
KNOWN_KINDS = RISKY_KINDS | {"read"}

_MAX_BODY = 1_000_000

def _effective_kind(caller_kind, intrinsic):
    if caller_kind is None:
        return intrinsic
    if not isinstance(caller_kind, str) or caller_kind not in KNOWN_KINDS:
        raise InvalidError(f"unknown connector action kind: {caller_kind!r}", {"kind": caller_kind, "field": "kind"})
    if intrinsic in RISKY_KINDS and caller_kind == "read":
        return intrinsic
    return caller_kind

def approval_target(connector: str, **fields: Any) -> dict[str, Any]:
    """Canonical exact-target binding for a risky connector action.

    The decision record must carry this exact object (kind is checked
    separately); sha256 is over the canonical JSON of connector+fields
    so an approval for one URL/argv/body/amount cannot replay onto
    another. Body bytes are hashed, never stored in the target.
    """
    target = {"connector": connector, **fields}
    canonical = json.dumps(target, sort_keys=True, separators=(",", ":"),
                           default=str)
    target["sha256"] = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return target


def _body_sha256(body: Any) -> str | None:
    if body is None:
        return None
    return hashlib.sha256(json.dumps(
        body, sort_keys=True, separators=(",", ":"), default=str
    ).encode("utf-8")).hexdigest()


def _canonical_target(target: Any) -> str | None:
    if isinstance(target, str):
        try:
            target = json.loads(target)
        except ValueError:
            return None
    if not isinstance(target, dict) or not target:
        return None
    return json.dumps(target, sort_keys=True, separators=(",", ":"),
                      default=str)


def _pinned(method, url, *, headers, body, timeout, policy, field,
            label, echo_reason, authorize=None):
    """One DNS-pinned request (see pinned_http): resolve once, vet every
    answer, dial only the vetted IP with Host/SNI/cert name = original
    host. Redirects are never followed: 3xx fails here exactly as the
    old no-redirect opener raised HTTPError for it."""
    try:
        resp = pinned_request(method, url, headers=headers, body=body,
                              timeout=timeout, policy=policy,
                              max_body=_MAX_BODY, field=field,
                              authorize=authorize)
    except PinnedHTTPError as e:
        details = {"field": field, "code": e.code}
        if e.kind == "unsafe":
            raise UnsafeError(e.message, details)
        if e.kind == "invalid":
            raise InvalidError(e.message, details)
        if echo_reason:
            raise FailError(f"{label} network error",
                            {**details, "reason": e.message})
        # Daemon errors never echo internals back to the caller.
        raise FailError(f"{label} error",
                        {**details, "reason": "daemon unreachable"})
    if resp.status >= 300:
        raise FailError(f"{label} error", {"status": resp.status})
    return {"status": resp.status, "body": _decode_capped(resp.body)}

def _clamp_timeout(value, default, field):
    t = default if value is None else value
    if isinstance(t, bool) or not isinstance(t, (int, float)) or not math.isfinite(float(t)) or not (0 < float(t) <= 120):
        raise InvalidError("connector timeout must be in (0, 120] seconds", {"field": field})
    return float(t)

def _decode_capped(body):
    if len(body) > _MAX_BODY:
        raise FailError("connector response too large", {"limit_bytes": _MAX_BODY})
    return body.decode("utf-8", "replace")

def _confine_http_url(base, url):
    b = urllib.parse.urlparse(base) if isinstance(base, str) else None
    u = urllib.parse.urlparse(url) if isinstance(url, str) else None
    if b is None or b.scheme not in ("http", "https") or not b.hostname or b.username or b.password or b.query or b.fragment:
        raise InvalidError("connectors.http.base_url must be a plain http(s) URL without credentials/query/fragment", {"field": "connectors.http.base_url"})
    if u is None or u.scheme != b.scheme or u.hostname != b.hostname or u.port != b.port or u.username or u.password or u.fragment:
        raise UnsafeError("HTTP connector url outside configured base_url", {"url": url})
    raw = u.path or "/"
    decoded = raw
    for _ in range(3):
        nxt = urllib.parse.unquote(decoded)
        if nxt == decoded:
            break
        decoded = nxt
    if "\\" in decoded or any(ord(c) < 32 for c in decoded) or any(seg in ("..", ".") for seg in decoded.split("/")) or "%2f" in raw.lower() or "%5c" in raw.lower():
        raise UnsafeError("HTTP connector url path escapes base_url", {"url": url})
    base_path = (b.path or "/").rstrip("/")
    if decoded != base_path and not decoded.startswith(base_path + "/"):
        raise UnsafeError("HTTP connector url outside configured base_url", {"url": url})
    return b



class Connector:
    def __init__(self, config: dict[str, Any], secrets=None, decisions=None) -> None:
        self.config = config
        self.secrets = secrets
        self.decisions = decisions
        self._consumed_decisions = set()

    def require_approval(self, decision_id: str | None, kind: str,
                         target: dict[str, Any] | None = None) -> None:
        if not isinstance(kind, str) or kind not in KNOWN_KINDS:
            raise InvalidError(
                f"unknown connector action kind: {kind!r}",
                {"kind": kind, "field": "kind"},
            )
        if kind not in RISKY_KINDS:
            return
        if not decision_id:
            raise UnsafeError(
                f"risky connector action '{kind}' requires an approved decision record",
                {"kind": kind, "field": "decision_id"},
            )
        if self.decisions is None:
            raise BlockedError(
                "connectors.decisions missing: risky connector actions need a "
                "decision store to verify approval against",
                field="connectors.decisions",
            )
        getter = getattr(self.decisions, "get_decision", None) or self.decisions
        try:
            record = getter(decision_id)
        except Exception:
            record = None
        status = record.get("status") if isinstance(record, dict) else None
        if isinstance(record, dict) and status == "approved":
            bound_kind = record.get("kind") or record.get("action_kind")
            if bound_kind != kind:
                raise UnsafeError(f"decision {decision_id} approved kind {bound_kind!r}, not {kind!r}", {"kind": kind, "field": "decision_id", "decision_id": decision_id})
            # Target binding: an approval is for one exact target
            # (URL/argv/body/amount), never a kind-wide pass. Legacy
            # records without a target fail closed for risky kinds.
            if _canonical_target(record.get("target")) is None or \
                    _canonical_target(record.get("target")) != _canonical_target(target):
                raise UnsafeError(
                    f"decision {decision_id} is not bound to this exact target",
                    {"kind": kind, "field": "target",
                     "decision_id": decision_id,
                     "target_sha256": (target or {}).get("sha256")})
            exp = record.get("expires_at")
            if exp is not None:
                import time as _time
                try:
                    expired = float(exp) < _time.time()
                except (TypeError, ValueError):
                    expired = True
                if expired:
                    raise UnsafeError(f"decision {decision_id} approval expired", {"kind": kind, "field": "decision_id", "decision_id": decision_id})
            consume = getattr(self.decisions, "consume_decision", None)
            if consume is None:
                raise BlockedError(
                    "connectors.decisions.consume_decision missing: "
                    "approvals must be consumed atomically in the store",
                    field="connectors.decisions.consume_decision")
            import time as _time2
            if not consume(decision_id, kind,
                           (target or {}).get("sha256"), _time2.time()):
                raise UnsafeError(
                    f"decision {decision_id} approval is consumed, expired, "
                    "or not bound to this exact target",
                    {"kind": kind, "field": "decision_id",
                     "decision_id": decision_id})
        if status != "approved":
            raise UnsafeError(
                f"connector action '{kind}' refused: decision {decision_id} "
                f"is not approved (status: {status or 'not found'})",
                {"kind": kind, "field": "decision_id", "decision_id": decision_id},
            )


class HTTPConnector(Connector):
    def request(self, method: str, url: str, body: dict[str, Any] | None = None,
                timeout: float | None = None, *, kind: str | None = None,
                decision_id: str | None = None) -> dict[str, Any]:
        cfg = (self.config.get("connectors") or {}).get("http") or {}
        base = cfg.get("base_url")
        if not base:
            raise BlockedError("connectors.http.base_url missing", field="connectors.http.base_url")
        if not isinstance(method, str) or method.upper() not in (
                "GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"):
            raise InvalidError("HTTP connector method not allowed", {"method": method})
        method = method.upper()
        parsed_base = _confine_http_url(base, url)
        if cfg.get("timeout_seconds") is None and timeout is None:
            raise BlockedError("connectors.http.timeout_seconds missing", field="connectors.http.timeout_seconds")
        t = _clamp_timeout(timeout, cfg.get("timeout_seconds"), "connectors.http.timeout_seconds")
        data = None
        headers = {}
        if body is not None:
            import json as _json
            data = _json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        # Approval is consumed inside authorize: after the destination
        # is resolved+vetted, before the vetted IP is dialed. An unsafe
        # destination never burns an approval (old order preserved).
        return _pinned(
            method, url, headers=headers, body=data, timeout=t,
            policy="private" if cfg.get("allow_private_network") is True else "public",
            field="connectors.http.base_url", label="HTTP connector",
            echo_reason=True,
            authorize=lambda: self.require_approval(
                decision_id, _effective_kind(kind, "read" if method in ("GET", "HEAD", "OPTIONS") else "write"),
                target=approval_target("http", method=method, url=url,
                                       body_sha256=_body_sha256(body))))


class CommandConnector(Connector):
    def run(self, argv: list[str], timeout: float | None = None, *,
            kind: str | None = None,
            decision_id: str | None = None) -> dict[str, Any]:
        if not isinstance(argv, list) or not argv:
            raise InvalidError("command connector requires non-empty argv list")
        cfg = (self.config.get("connectors") or {}).get("command") or {}
        prefix = cfg.get("allowed_argv_prefix")
        if not prefix:
            raise BlockedError("connectors.command.allowed_argv_prefix missing", field="connectors.command.allowed_argv_prefix")
        if not isinstance(prefix, (list, tuple)) or not all(isinstance(p, str) for p in prefix) \
                or not all(isinstance(a, str) for a in argv):
            raise UnsafeError("command connector argv and allowed_argv_prefix must be strings")
        if argv[0] not in prefix:
            raise UnsafeError("command not in allowed_argv_prefix", {"argv0": argv[0]})
        sequences = cfg.get("allowed_argv_sequences")
        if not sequences:
            raise BlockedError("connectors.command.allowed_argv_sequences missing: argv[0]-only allowlisting does not confine arguments", field="connectors.command.allowed_argv_sequences")
        if not isinstance(sequences, (list, tuple)) or not any(isinstance(s, (list, tuple)) and s and all(isinstance(x, str) for x in s) and argv[:len(s)] == list(s) and len(argv) == len(s) for s in sequences):
            raise UnsafeError("command argv is not an allowed exact sequence", {"argv0": argv[0]})
        self.require_approval(
            decision_id, _effective_kind(kind, "execute"),
            target=approval_target("command", argv=list(argv)))
        t = _clamp_timeout(timeout, 30.0, "timeout")
        try:
            proc = subprocess.run(argv, capture_output=True, text=True, timeout=t, shell=False, stdin=subprocess.DEVNULL, env={"PATH": os.environ.get("PATH", "/usr/bin:/bin")})
            return {"exit_code": proc.returncode, "stdout": proc.stdout[-4000:], "stderr": proc.stderr[-4000:]}
        except subprocess.TimeoutExpired:
            raise FailError("command connector timeout", {"timeout": t})


class BrowserConnector(Connector):
    """Socket only. No browser automation organ exists in this build, so a
    configured endpoint still yields an honest BLOCKED, never a fake open."""

    def open(self, url: str, *, kind: str | None = None,
             decision_id: str | None = None) -> dict[str, Any]:
        cfg = (self.config.get("connectors") or {}).get("browser") or {}
        endpoint = cfg.get("endpoint")
        if not endpoint:
            raise BlockedError("connectors.browser.endpoint missing", field="connectors.browser.endpoint",
                               implemented=False, organ="browser")
        if not isinstance(endpoint, str) or not endpoint.startswith(("http://", "https://")):
            raise InvalidError("connectors.browser.endpoint must be an http(s) URL",
                               {"field": "connectors.browser.endpoint"})
        if not isinstance(url, str) or not url.startswith(("http://", "https://")):
            raise InvalidError("browser connector url must be http(s)", {"url": url})
        self.require_approval(
            decision_id, _effective_kind(kind, "read"),
            target=approval_target("browser", url=url))
        raise BlockedError(
            "browser connector is not implemented in this build: the socket is "
            "present but no browser automation organ is wired to the configured "
            "endpoint, so nothing was opened",
            field="connectors.browser.endpoint", implemented=False, organ="browser")


def _daemon_path(path: Any) -> str:
    """Validate a daemon call path: a plain relative path that stays under
    the configured endpoint. Encoded traversal is decoded before checking,
    so %2e%2e / %2f / %5c cannot smuggle a segment past the check."""
    plain = "daemon connector path must be a plain relative path under the configured endpoint"
    if not isinstance(path, str) or not path.strip():
        raise InvalidError(plain, {"field": "path"})
    decoded = path
    for _ in range(3):
        nxt = urllib.parse.unquote(decoded)
        if nxt == decoded:
            break
        decoded = nxt
    if (decoded != path and any(c in decoded for c in "/\\")
            and any(seg in ("..", ".") for seg in decoded.replace("\\", "/").split("/"))):
        raise UnsafeError(plain, {"field": "path"})
    if any(c in path for c in "\\?#") or "://" in path or path.startswith("//"):
        raise UnsafeError(plain, {"field": "path"})
    if any(ord(c) < 32 for c in path):
        raise UnsafeError(plain, {"field": "path"})
    parts = [p for p in path.strip("/").split("/") if p]
    if not parts or any(p in ("..", ".") for p in parts):
        raise UnsafeError(plain, {"field": "path"})
    return "/".join(urllib.parse.quote(p, safe="-._~") for p in parts)


def _is_loopback(host: str | None) -> bool:
    if not host:
        return False
    if host in ("localhost",):
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


class DaemonConnector(Connector):
    def call(self, path: str, body: dict[str, Any] | None = None, *,
             kind: str | None = None,
             decision_id: str | None = None) -> dict[str, Any]:
        cfg = (self.config.get("connectors") or {}).get("daemon") or {}
        endpoint = cfg.get("endpoint")
        env_var = cfg.get("env_var_token")
        if not endpoint:
            raise BlockedError("connectors.daemon.endpoint missing", field="connectors.daemon.endpoint")
        if not env_var:
            raise BlockedError("connectors.daemon.env_var_token missing", field="connectors.daemon.env_var_token")
        parsed = urllib.parse.urlparse(endpoint) if isinstance(endpoint, str) else None
        if parsed is None or parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise InvalidError("connectors.daemon.endpoint must be an http(s) URL",
                               {"field": "connectors.daemon.endpoint"})
        if parsed.scheme == "http" and not _is_loopback(parsed.hostname):
            raise UnsafeError(
                "daemon bearer token is not sent over plain http to a non-loopback "
                "endpoint; configure an https endpoint",
                {"field": "connectors.daemon.endpoint"})
        rel = _daemon_path(path)
        import json as _json
        base_path = parsed.path.rstrip("/")
        url = urllib.parse.urlunparse(
            (parsed.scheme, parsed.netloc, base_path + "/" + rel, "", "", ""))
        data = _json.dumps(body or {}).encode("utf-8")
        headers = {"Content-Type": "application/json"}

        def _authorize():
            # Runs after resolve+vet, before dialing: approval order and
            # token handling match the old code, but the bearer is only
            # attached once the destination is vetted and pinned.
            self.require_approval(
                decision_id, _effective_kind(kind, "write"),
                target=approval_target("daemon", endpoint=endpoint, path=rel,
                                       body_sha256=_body_sha256(body)))
            if self.secrets is None:
                raise BlockedError("secret manager not configured", field="secrets")
            headers["Authorization"] = f"Bearer {self.secrets.get_value(env_var)}"

        if _is_loopback(parsed.hostname):
            policy = "loopback"
        elif cfg.get("allow_private_network") is True:
            policy = "private"
        else:
            policy = "public"
        return _pinned("POST", url, headers=headers, body=data,
                       timeout=30.0, policy=policy,
                       field="connectors.daemon.endpoint",
                       label="daemon connector", echo_reason=False,
                       authorize=_authorize)
