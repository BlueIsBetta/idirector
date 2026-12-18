"""Generic HTTP/command/browser/daemon connector interfaces; explicit config; approval required for risky actions."""
from __future__ import annotations
import subprocess
import urllib.request
import urllib.error
from typing import Any

from .errors import BlockedError, FailError, UnsafeError, InvalidError


RISKY_KINDS = {"deploy", "spend", "credential", "publish", "public_commitment"}


class Connector:
    def __init__(self, config: dict[str, Any], secrets=None) -> None:
        self.config = config
        self.secrets = secrets

    def require_approval(self, decision_id: str | None, kind: str) -> None:
        if kind in RISKY_KINDS and not decision_id:
            raise UnsafeError(
                f"risky connector action '{kind}' requires an approved decision record",
                {"kind": kind, "field": "decision_id"},
            )


class HTTPConnector(Connector):
    def request(self, method: str, url: str, body: dict[str, Any] | None = None,
                timeout: float | None = None) -> dict[str, Any]:
        cfg = (self.config.get("connectors") or {}).get("http") or {}
        base = cfg.get("base_url")
        if not base:
            raise BlockedError("connectors.http.base_url missing", field="connectors.http.base_url")
        if not url.startswith(("http://", "https://")):
            raise InvalidError("HTTP connector url must be absolute", {"url": url})
        if url != base and not url.startswith(base.rstrip("/") + "/"):
            raise UnsafeError("HTTP connector url outside configured base_url", {"url": url})
        t = timeout or cfg.get("timeout_seconds")
        if not t:
            raise BlockedError("connectors.http.timeout_seconds missing", field="connectors.http.timeout_seconds")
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
    def run(self, argv: list[str], timeout: float | None = None) -> dict[str, Any]:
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
        t = timeout or 30.0
        try:
            proc = subprocess.run(argv, capture_output=True, text=True, timeout=float(t), shell=False)
            return {"exit_code": proc.returncode, "stdout": proc.stdout[-4000:], "stderr": proc.stderr[-4000:]}
        except subprocess.TimeoutExpired:
            raise FailError("command connector timeout", {"timeout": t})


class BrowserConnector(Connector):
    def open(self, url: str) -> dict[str, Any]:
        cfg = (self.config.get("connectors") or {}).get("browser") or {}
        endpoint = cfg.get("endpoint")
        if not endpoint:
            raise BlockedError("connectors.browser.endpoint missing", field="connectors.browser.endpoint")
        raise BlockedError("browser connector requires a configured automation endpoint; none available",
                           field="connectors.browser.endpoint")


class DaemonConnector(Connector):
    def call(self, path: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        cfg = (self.config.get("connectors") or {}).get("daemon") or {}
        endpoint = cfg.get("endpoint")
        env_var = cfg.get("env_var_token")
        if not endpoint:
            raise BlockedError("connectors.daemon.endpoint missing", field="connectors.daemon.endpoint")
        if not env_var:
            raise BlockedError("connectors.daemon.env_var_token missing", field="connectors.daemon.env_var_token")
        if self.secrets is None:
            raise BlockedError("secret manager not configured", field="secrets")
        token = self.secrets.get_value(env_var)
        import json as _json
        url = endpoint.rstrip("/") + "/" + path.lstrip("/")
        data = _json.dumps(body or {}).encode("utf-8")
        req = urllib.request.Request(url, data=data,
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
                                     method="POST")
        try:
            with urllib.request.urlopen(req, timeout=30.0) as resp:
                return {"status": resp.status, "body": resp.read().decode("utf-8", "replace")}
        except Exception as e:
            raise FailError("daemon connector error", {"reason": str(e)})
