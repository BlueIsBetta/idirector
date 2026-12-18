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
import ipaddress
import subprocess
import urllib.request
import urllib.error
import urllib.parse
from typing import Any

from .errors import BlockedError, FailError, UnsafeError, InvalidError


RISKY_KINDS = {"write", "execute", "deploy", "spend", "credential",
               "publish", "public_commitment"}
KNOWN_KINDS = RISKY_KINDS | {"read"}


class Connector:
    def __init__(self, config: dict[str, Any], secrets=None, decisions=None) -> None:
        self.config = config
        self.secrets = secrets
        self.decisions = decisions

    def require_approval(self, decision_id: str | None, kind: str) -> None:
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
        if not url.startswith(("http://", "https://")):
            raise InvalidError("HTTP connector url must be absolute", {"url": url})
        if url != base and not url.startswith(base.rstrip("/") + "/"):
            raise UnsafeError("HTTP connector url outside configured base_url", {"url": url})
        t = timeout or cfg.get("timeout_seconds")
        if not t:
            raise BlockedError("connectors.http.timeout_seconds missing", field="connectors.http.timeout_seconds")
        self.require_approval(
            decision_id, kind or ("read" if method in ("GET", "HEAD", "OPTIONS") else "write"))
        data = None
        headers = {}
        if body is not None:
            import json as _json
            data = _json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=float(t)) as resp:
                return {"status": resp.status, "body": resp.read().decode("utf-8", "replace")}
        except urllib.error.HTTPError as e:
            raise FailError(f"HTTP connector error", {"status": e.code})
        except urllib.error.URLError as e:
            raise FailError(f"HTTP connector network error", {"reason": str(e.reason)})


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
        self.require_approval(decision_id, kind or "execute")
        t = timeout or 30.0
        try:
            proc = subprocess.run(argv, capture_output=True, text=True, timeout=float(t), shell=False)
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
        self.require_approval(decision_id, kind or "read")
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
        self.require_approval(decision_id, kind or "write")
        if self.secrets is None:
            raise BlockedError("secret manager not configured", field="secrets")
        token = self.secrets.get_value(env_var)
        import json as _json
        base_path = parsed.path.rstrip("/")
        url = urllib.parse.urlunparse(
            (parsed.scheme, parsed.netloc, base_path + "/" + rel, "", "", ""))
        data = _json.dumps(body or {}).encode("utf-8")
        req = urllib.request.Request(url, data=data,
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
                                     method="POST")
        try:
            with urllib.request.urlopen(req, timeout=30.0) as resp:
                return {"status": resp.status, "body": resp.read().decode("utf-8", "replace")}
        except urllib.error.HTTPError as e:
            raise FailError("daemon connector error", {"status": e.code})
        except Exception:
            # Never echo exception text: it can carry the endpoint, headers,
            # or other internals back to the caller.
            raise FailError("daemon connector error", {"reason": "daemon unreachable"})
