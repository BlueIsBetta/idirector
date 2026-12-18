"""License-email sender socket (in-tree canonical source).

The buyer copy promises the license key is "emailed automatically from
licenses@getidirector.com". That sender lives here, in the tree, so the
claim is verifiable at the exact commit -- not only in an out-of-tree
Worker. Resend is the transport: POST https://api.resend.com/emails
with the API key named by env label IDIRECTOR_RESEND_API_KEY (value
injected by the caller, never logged/returned). Without an injected
transport it uses pinned_http (DNS-pinned, no redirects; see
pinned_http.py). The HTTP transport is injectable for bench tests
with the same callable shape as checkout:
transport(url, headers, body, timeout) -> {"status": int, "body": str}.
Send-once/idempotency per checkout session is enforced by
CheckoutService plus the Resend Idempotency-Key below. This module
sends nothing on import and deploys nothing.
"""
from __future__ import annotations
import json
from typing import Any, Callable

from .pinned_http import PinnedHTTPError, pinned_request

RESEND_API_KEY_ENV = "IDIRECTOR_RESEND_API_KEY"
RESEND_EMAILS_URL = "https://api.resend.com/emails"
LICENSE_EMAIL_FROM = "iDIRECTOR <licenses@getidirector.com>"


class LicenseEmailError(Exception):
    """Send failed; caller keeps the license and retries on redelivery."""


class ResendLicenseMailer:
    name = "resend"

    def __init__(self, api_key: str | None = None,
                 sender: str = LICENSE_EMAIL_FROM,
                 transport: Callable[..., dict[str, Any]] | None = None,
                 timeout_seconds: float = 30.0,
                 api_key_env: str = RESEND_API_KEY_ENV) -> None:
        if not isinstance(api_key, str) or not api_key.strip():
            raise LicenseEmailError(
                f"license email BLOCKED, missing: env.{api_key_env}")
        if "licenses@getidirector.com" not in (sender or ""):
            raise LicenseEmailError(
                "license email sender must be licenses@getidirector.com")
        self._api_key = api_key.strip()
        self._sender = sender
        self._transport = transport
        self.timeout_seconds = timeout_seconds

    def __repr__(self) -> str:  # never leak the key value
        return "<ResendLicenseMailer provider=resend>"

    def send_license_email(self, email: str, license_key: str,
                           session_id: str) -> dict[str, Any]:
        if not email or "@" not in email or not license_key or not session_id:
            raise LicenseEmailError("license email needs email, key, session")
        payload = {
            "from": self._sender,
            "to": [email],
            "subject": "Your iDIRECTOR license key",
            "text": (
                "Thank you for buying iDIRECTOR Studio & Command Edition.\n\n"
                f"Your license key:\n{license_key}\n\n"
                "Open https://getidirector.com, choose Activate Studio, "
                "and paste the whole key exactly as shown. Keep this "
                "email -- it is your proof of purchase and your way back "
                "in. If the key does not arrive in your inbox, check spam "
                "for licenses@getidirector.com.\n"),
        }
        body = json.dumps(payload).encode("utf-8")
        headers = {"Authorization": f"Bearer {self._api_key}",
                   "Content-Type": "application/json",
                   "Idempotency-Key": f"license-{session_id}"[:255]}
        if self._transport is not None:
            resp = self._transport(RESEND_EMAILS_URL, headers, body,
                                   self.timeout_seconds)
        else:
            # DNS-pinned transport (see pinned_http): resolve once,
            # vet every answer, dial only the vetted IP with
            # Host/SNI/cert name = api.resend.com, so the bearer
            # key can never be rebound onto a private/metadata
            # address. Redirects are never followed (a 3xx is
            # refused below as its own status); body capped; one
            # total deadline. Error shape is the old one: an HTTP
            # error status returns with an empty body and is
            # refused below, a transport failure raises
            # LicenseEmailError naming only the pinned error code
            # (never the key, never a resolver/socket internal).
            try:
                pinned = pinned_request(
                    "POST", RESEND_EMAILS_URL, headers=headers,
                    body=body, timeout=self.timeout_seconds,
                    policy="public", max_body=1_000_000,
                    field="license_email.endpoint")
            except PinnedHTTPError as e:
                raise LicenseEmailError(
                    f"license email transport failed: {e.code}")
            resp = {"status": pinned.status,
                    "body": pinned.body.decode("utf-8", "replace")
                    if pinned.status < 300 else ""}
        status = resp.get("status") if isinstance(resp, dict) else None
        if not (isinstance(status, int) and 200 <= status < 300):
            raise LicenseEmailError(
                f"license email refused by provider (status {status})")
        return {"sent": True, "provider": self.name, "status": status}
