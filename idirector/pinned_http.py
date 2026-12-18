"""DNS-pinned HTTP(S) transport: resolve once, vet every answer, dial only
a vetted IP. Stdlib only.

Why this exists: checking ``getaddrinfo`` and then handing the hostname to
``urlopen`` re-resolves at connect time (TOCTOU / DNS rebinding) -- the
second answer, never vetted, is the one dialed, with credentials attached.
Here the single resolution is the connection: the socket connects to a
vetted sockaddr, while the HTTP ``Host`` header, TLS SNI, and certificate
hostname verification all use the original hostname. Redirects are never
followed (a 3xx is returned to the caller as-is), the response body is
capped, and one total deadline covers resolve + connect + TLS + read.

Destination policies (fail closed; every resolved address must satisfy
the policy, a mixed answer refuses the whole request):

- ``"public"`` (default): every address globally routable. This is
  stricter than the old private/loopback/link-local denylist: shared
  address space (100.64.0.0/10), documentation/benchmarking ranges, and
  IPv4-embedded IPv6 forms (mapped/6to4/Teredo) of non-public addresses
  are refused too. Director-owned local services opt in explicitly.
- ``"private"``: explicit ``allow_private_network`` opt-in; any unicast
  address, public or private.
- ``"private_only"``: opt-in plaintext to a private destination only;
  a public answer refuses (credentials never go cleartext to the WAN).
- ``"loopback"``: every address loopback (local daemon/provider).

Unspecified and multicast addresses are refused under every policy.

``authorize`` (optional) runs after resolution+vetting and before any
connection, so approval consumption keeps its old order: an unsafe
destination never burns an approval, and the callback cannot re-resolve
because the vetted sockaddr is already fixed. Exceptions raised by the
callback propagate unchanged.
"""
from __future__ import annotations

import http.client
import ipaddress
import math
import socket
import ssl
import threading
import time
import urllib.parse
from typing import Any, Callable

POLICIES = ("public", "private", "private_only", "loopback")


class PinnedHTTPError(Exception):
    """kind: 'invalid' | 'unsafe' | 'fail'; code: machine-readable cause."""

    def __init__(self, message: str, *, kind: str, code: str,
                 field: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.kind = kind
        self.code = code
        self.field = field


class PinnedResponse:
    __slots__ = ("status", "headers", "body")

    def __init__(self, status: int, headers: list[tuple[str, str]],
                 body: bytes) -> None:
        self.status = status
        self.headers = headers
        self.body = body


def _embedded_ipv4(ip: ipaddress.IPv4Address | ipaddress.IPv6Address):
    """Unwrap IPv4 embedded in IPv6 (mapped / 6to4 / Teredo) for vetting."""
    if isinstance(ip, ipaddress.IPv6Address):
        for embedded in (ip.ipv4_mapped, ip.sixtofour,
                         ip.teredo[1] if ip.teredo else None):
            if embedded is not None:
                return embedded
    return ip


def _vet(ip_text: str, policy: str, field: str | None) -> None:
    try:
        ip = ipaddress.ip_address(ip_text)
    except ValueError:
        raise PinnedHTTPError("destination address did not parse",
                              kind="fail", code="dns", field=field)
    bare = _embedded_ipv4(ip)
    if bare.is_unspecified or bare.is_multicast or ip.is_multicast:
        raise PinnedHTTPError(
            "destination resolves to an unspecified/multicast address",
            kind="unsafe", code="unsafe_destination", field=field)
    if policy == "public":
        ok = bare.is_global
    elif policy == "loopback":
        ok = bare.is_loopback
    elif policy == "private_only":
        ok = not bare.is_global
    else:  # "private": explicit opt-in, any unicast
        ok = True
    if not ok:
        raise PinnedHTTPError(
            "destination resolves to an address outside the allowed "
            f"network policy ({policy}); set allow_private_network only "
            "for a Director-owned local service",
            kind="unsafe", code="unsafe_destination", field=field)


def _resolve(host_ascii: str, port: int, deadline: float,
             field: str | None) -> list[tuple[int, tuple]]:
    """One getaddrinfo, bounded by the deadline. A timed-out resolver
    thread is abandoned (daemon); its answer is never dialed."""
    try:
        literal = ipaddress.ip_address(host_ascii)
    except ValueError:
        literal = None
    if literal is not None:
        family = socket.AF_INET6 if literal.version == 6 else socket.AF_INET
        sockaddr: tuple = ((host_ascii, port, 0, 0) if literal.version == 6
                           else (host_ascii, port))
        return [(family, sockaddr)]
    box: dict[str, Any] = {}

    def _run() -> None:
        try:
            box["infos"] = socket.getaddrinfo(
                host_ascii, port, type=socket.SOCK_STREAM,
                proto=socket.IPPROTO_TCP)
        except BaseException as exc:  # surfaced below, never swallowed
            box["error"] = exc

    worker = threading.Thread(target=_run, daemon=True)
    worker.start()
    worker.join(max(0.0, deadline - time.monotonic()))
    if worker.is_alive():
        raise PinnedHTTPError("destination host resolution timed out",
                              kind="fail", code="timeout", field=field)
    if "error" in box or not box.get("infos"):
        raise PinnedHTTPError("destination host did not resolve",
                              kind="fail", code="dns", field=field)
    seen: set[tuple] = set()
    candidates: list[tuple[int, tuple]] = []
    for family, _type, _proto, _canon, sockaddr in box["infos"]:
        key = (family, sockaddr)
        if key not in seen:
            seen.add(key)
            candidates.append((family, sockaddr))
    return candidates


def _remaining(deadline: float, field: str | None) -> float:
    left = deadline - time.monotonic()
    if left <= 0:
        raise PinnedHTTPError("request timed out", kind="fail",
                              code="timeout", field=field)
    return left


def pinned_request(method: str, url: str, *,
                   headers: dict[str, str] | None = None,
                   body: bytes | None = None,
                   timeout: float,
                   policy: str = "public",
                   max_body: int = 1_000_000,
                   field: str | None = None,
                   authorize: Callable[[], None] | None = None,
                   ) -> PinnedResponse:
    """One HTTP(S) request to a vetted, pinned IP. Never follows redirects.

    ``headers`` is read after ``authorize`` runs, so the callback may add
    credentials once the destination is vetted. Caller ``Host`` /
    ``Content-Length`` / ``Transfer-Encoding`` / ``Connection`` headers
    are discarded: Host is always the original authority, framing is
    always ours.
    """
    if policy not in POLICIES:
        raise PinnedHTTPError(f"unknown destination policy {policy!r}",
                              kind="invalid", code="invalid_policy",
                              field=field)
    if (isinstance(timeout, bool) or not isinstance(timeout, (int, float))
            or not math.isfinite(float(timeout)) or float(timeout) <= 0):
        raise PinnedHTTPError("timeout must be a positive finite number",
                              kind="invalid", code="invalid_timeout",
                              field=field)
    if not isinstance(max_body, int) or isinstance(max_body, bool) \
            or max_body <= 0:
        raise PinnedHTTPError("max_body must be a positive int",
                              kind="invalid", code="invalid_max_body",
                              field=field)
    parsed = urllib.parse.urlparse(url) if isinstance(url, str) else None
    if parsed is None or parsed.scheme not in ("http", "https") \
            or not parsed.hostname or parsed.username or parsed.password \
            or parsed.fragment:
        raise PinnedHTTPError(
            "url must be a plain http(s) URL without credentials/fragment",
            kind="invalid", code="invalid_url", field=field)
    try:
        port = parsed.port
    except ValueError:
        raise PinnedHTTPError("url port is invalid", kind="invalid",
                              code="invalid_url", field=field)
    default_port = 443 if parsed.scheme == "https" else 80
    port = port or default_port
    host = parsed.hostname.rstrip(".").lower()
    try:
        host_ascii = host.encode("idna").decode("ascii")
    except (UnicodeError, ValueError):
        raise PinnedHTTPError("url host is invalid", kind="invalid",
                              code="invalid_url", field=field)
    if not host_ascii or any(ord(c) < 33 or ord(c) == 127
                             for c in host_ascii):
        raise PinnedHTTPError("url host is invalid", kind="invalid",
                              code="invalid_url", field=field)
    path = parsed.path or "/"
    if parsed.query:
        path = f"{path}?{parsed.query}"
    if any(ord(c) < 33 or ord(c) == 127 for c in path):
        raise PinnedHTTPError("url path is invalid", kind="invalid",
                              code="invalid_url", field=field)

    deadline = time.monotonic() + float(timeout)
    candidates = _resolve(host_ascii, port, deadline, field)
    for _family, sockaddr in candidates:
        _vet(str(sockaddr[0]), policy, field)
    if authorize is not None:
        authorize()

    authority = f"[{host_ascii}]" if ":" in host_ascii else host_ascii
    if port != default_port:
        authority = f"{authority}:{port}"
    send_headers = {
        k: v for k, v in (headers or {}).items()
        if k.lower() not in ("host", "content-length",
                             "transfer-encoding", "connection")
    }
    send_headers["Host"] = authority
    send_headers["Connection"] = "close"

    last_error: Exception | None = None
    for family, sockaddr in candidates:
        sock: socket.socket | None = None
        sent = False
        try:
            sock = socket.socket(family, socket.SOCK_STREAM)
            sock.settimeout(_remaining(deadline, field))
            sock.connect(sockaddr)  # the vetted IP; no second resolution
            if parsed.scheme == "https":
                context = ssl.create_default_context()
                context.set_alpn_protocols(["http/1.1"])
                # SNI + certificate hostname check against the original
                # name, never the pinned IP (IP literals verify IP SANs).
                sock = context.wrap_socket(sock, server_hostname=host_ascii)
                sock.settimeout(_remaining(deadline, field))
            conn = http.client.HTTPConnection(
                str(sockaddr[0]), port, timeout=_remaining(deadline, field))
            conn.sock = sock
            sock = None  # conn owns it now
            try:
                if conn.sock is not None:
                    conn.sock.settimeout(_remaining(deadline, field))
                sent = True  # no replay past this point, even on reset
                conn.request(method, path, body=body, headers=send_headers)
                resp = conn.getresponse()
                declared = resp.getheader("Content-Length")
                if declared is not None:
                    try:
                        if int(declared) > max_body:
                            raise PinnedHTTPError(
                                "response too large", kind="fail",
                                code="response_too_large", field=field)
                    except ValueError:
                        pass  # framing errors surface on read below
                chunks: list[bytes] = []
                total = 0
                while True:
                    if conn.sock is not None:
                        conn.sock.settimeout(_remaining(deadline, field))
                    chunk = resp.read(min(65536, max_body + 1 - total))
                    if not chunk:
                        break
                    chunks.append(chunk)
                    total += len(chunk)
                    if total > max_body:
                        raise PinnedHTTPError(
                            "response too large", kind="fail",
                            code="response_too_large", field=field)
                return PinnedResponse(resp.status, resp.getheaders(),
                                      b"".join(chunks))
            finally:
                conn.close()
        except PinnedHTTPError:
            raise
        except ssl.SSLCertVerificationError:
            raise PinnedHTTPError(
                "TLS certificate verification failed for destination host",
                kind="unsafe", code="tls_certificate", field=field)
        except (TimeoutError, socket.timeout) as exc:
            last_error = exc
            raise PinnedHTTPError("request timed out", kind="fail",
                                  code="timeout", field=field)
        except ValueError:
            # http.client header/framing validation; nothing was sent.
            raise PinnedHTTPError("request headers are invalid",
                                  kind="invalid", code="invalid_headers",
                                  field=field)
        except (OSError, http.client.HTTPException) as exc:
            last_error = exc
            if sent:
                raise PinnedHTTPError("request failed", kind="fail",
                                      code="protocol", field=field)
            continue  # connect/TLS phase: next vetted candidate
        finally:
            if sock is not None:
                try:
                    sock.close()
                except OSError:
                    pass
    raise PinnedHTTPError(
        f"destination unreachable ({type(last_error).__name__})"
        if last_error else "destination unreachable",
        kind="fail", code="connect", field=field)
