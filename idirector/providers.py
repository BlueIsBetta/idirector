"""Brain provider interface, registry, DeepSeek/NVIDIA/Gemini HTTP clients, circuit breaker, retry/backoff, ledger.
Fail closed absent config per packet 07 and packet 05.

One provider interface/registry. Provider selection is config-only:
  providers.default_chain / providers.seat_chains
  provider sections: deepseek, nvidia (model_primary/model_secondary), gemini, own_key
No provider is simulated. Missing config raises BlockedError naming the exact field.
"""
from __future__ import annotations

import ipaddress
import json
import os
import threading
import time
import urllib.parse
from typing import Any, Callable

from .config import ASSISTANT_OPERATOR_PINS
from .errors import BlockedError, FailError
from .pinned_http import PinnedHTTPError, pinned_request
from .secrets import SecretManager

# Provider replies were previously read unbounded; cap generously above
# any real completion (200k tokens of JSON is well under 1 MiB).
_MAX_PROVIDER_BODY = 8 * 1024 * 1024

# Golden brain chain: NVIDIA primary -> NVIDIA secondary -> Gemini
# overall fallback -> optional own key last. No other provider is in
# the default chain; explicit config chains remain config-only.
DEFAULT_CHAIN = ("nvidia_primary", "nvidia_secondary", "gemini", "own_key")
KNOWN_PROVIDER_KEYS = ("nvidia_primary", "nvidia_secondary", "gemini", "deepseek", "own_key")


class ProviderError(FailError):
    """Structured provider error: provider name, HTTP status, code, retryability."""

    def __init__(self, message: str, provider: str, *, status: int | None = None,
                 code: str | None = None, retryable: bool = True,
                 details: dict[str, Any] | None = None) -> None:
        payload: dict[str, Any] = {
            "provider": provider,
            "status": status,
            "code": code or "provider_error",
            "retryable": retryable,
        }
        if details:
            payload.update(details)
        super().__init__(message, payload)
        self.provider = provider
        self.status = status
        self.code = code or "provider_error"
        self.retryable = retryable


def _first_not_none(*values: Any, default: Any = None) -> Any:
    for v in values:
        if v is not None:
            return v
    return default


class BrainProvider:
    name = "abstract"
    family = "abstract"

    def __init__(self, endpoint: str | None, model: str | None, env_var: str | None,
                 secrets: SecretManager, *, timeout: float = 30.0, max_retries: int = 2,
                 backoff_base: float = 0.5, chat_path: str = "chat/completions",
                 transport: Callable[..., dict[str, Any]] | None = None,
                 config_section: str | None = None,
                 model_field: str = "model",
                 allow_private_network: bool = False) -> None:
        self.endpoint = endpoint
        self.model = model
        self.env_var = env_var
        self.secrets = secrets
        self.timeout = timeout
        self.max_retries = max_retries
        self.backoff_base = backoff_base
        self.chat_path = chat_path
        self._transport = transport
        self.config_section = config_section or self.name
        self.model_field = model_field
        self.allow_private_network = allow_private_network is True

    # -- configuration gate --
    def require_configured(self, model_override: str | None = None) -> None:
        if not self.endpoint:
            raise BlockedError(
                f"provider {self.name} endpoint missing",
                field=f"providers.{self.config_section}.endpoint",
            )
        # A per-seat model override (seat_models / Assistant-Operator pin)
        # satisfies the model requirement when the section model is null.
        if not (model_override or self.model):
            raise BlockedError(
                f"provider {self.name} model missing",
                field=f"providers.{self.config_section}.{self.model_field}",
            )
        if not self.env_var:
            raise BlockedError(
                f"provider {self.name} env_var missing",
                field=f"providers.{self.config_section}.env_var",
            )

    def _url(self) -> str:
        ep = str(self.endpoint).rstrip("/")
        cp = (self.chat_path or "").strip("/")
        if cp and not ep.endswith("/" + cp) and not ep.endswith(cp):
            return f"{ep}/{cp}"
        return ep

    # -- transport --
    def _http(self, url: str, headers: dict[str, str], body: bytes, timeout: float) -> dict[str, Any]:
        if self._transport is not None:
            out = self._transport(url, headers, body, timeout)
            if not isinstance(out, dict):
                return {"error": "transport", "body": ""}
            return out
        # DNS-pinned transport (see pinned_http): resolve once, vet
        # every answer, dial only the vetted IP with Host/SNI/cert name
        # = original host. Redirects are never followed (the old
        # urlopen followed them, bearer attached, to any host); a 3xx
        # returns as a status and _call_once refuses it non-retryably.
        parsed = urllib.parse.urlparse(url) if isinstance(url, str) else None
        host = (parsed.hostname or "").lower() if parsed else ""
        try:
            loopback = host == "localhost" or \
                ipaddress.ip_address(host).is_loopback
        except ValueError:
            loopback = False
        if parsed is not None and parsed.scheme == "https":
            policy = "loopback" if loopback else (
                "private" if self.allow_private_network else "public")
        elif parsed is not None and parsed.scheme == "http" and loopback:
            policy = "loopback"
        elif parsed is not None and parsed.scheme == "http" \
                and self.allow_private_network:
            # Explicit opt-in plaintext only ever to a private address;
            # a public answer refuses, so the key never crosses the WAN
            # in cleartext.
            policy = "private_only"
        else:
            return {"status": None, "body": "", "error": "unsafe",
                    "reason": "provider endpoint must be https (http only "
                              "for loopback or explicit "
                              "allow_private_network opt-in)"}
        try:
            resp = pinned_request(
                "POST", url, headers=headers, body=body, timeout=timeout,
                policy=policy, max_body=_MAX_PROVIDER_BODY,
                field=f"providers.{self.config_section}.endpoint")
        except PinnedHTTPError as e:
            if e.code == "timeout":
                return {"status": None, "body": "", "error": "timeout",
                        "reason": e.message}
            if e.kind in ("unsafe", "invalid") \
                    or e.code == "response_too_large":
                return {"status": None, "body": "", "error": "unsafe",
                        "reason": e.message}
            return {"status": None, "body": "", "error": "network",
                    "reason": e.message}
        return {"status": resp.status,
                "body": resp.body.decode("utf-8", "replace")}

    def _extract_content(self, data: dict[str, Any], status: int | None) -> tuple[str, str | None, str | None]:
        choices = data.get("choices")
        if not isinstance(choices, list) or not choices:
            raise ProviderError(
                f"provider {self.name} response has no choices",
                self.name, status=status, code="missing_choices", retryable=False,
            )
        first = choices[0]
        if not isinstance(first, dict):
            raise ProviderError(
                f"provider {self.name} choice is not an object",
                self.name, status=status, code="invalid_choice", retryable=False,
            )
        message = first.get("message")
        if isinstance(message, dict):
            content = message.get("content")
        else:
            content = first.get("content")
        finish_reason = first.get("finish_reason")
        model_echo = data.get("model")
        if content is None:
            raise ProviderError(
                f"provider {self.name} response has no content",
                self.name, status=status, code="missing_content", retryable=False,
                details={"finish_reason": finish_reason},
            )
        if not isinstance(content, str):
            raise ProviderError(
                f"provider {self.name} content is not a string",
                self.name, status=status, code="non_string_content", retryable=False,
                details={"content_type": type(content).__name__},
            )
        if content.strip() == "":
            raise ProviderError(
                f"provider {self.name} returned empty content",
                self.name, status=status, code="empty_content", retryable=False,
                details={"finish_reason": finish_reason},
            )
        return content, finish_reason, (str(model_echo) if model_echo else None)

    def _build_request(self, prompt: str, system: str | None, model: str,
                       key: str, max_output_tokens: int | None = None
                       ) -> tuple[str, dict[str, str], dict[str, Any]]:
        """OpenAI-compatible chat shape. Gemini native overrides this."""
        payload: dict[str, Any] = {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
        }
        if max_output_tokens is not None:
            payload["max_tokens"] = max_output_tokens
        if system:
            payload["messages"].insert(0, {"role": "system", "content": system})
        headers = {"Content-Type": "application/json", "Authorization": f"Bearer {key}"}
        return self._url(), headers, payload

    def _call_once(self, payload: dict[str, Any], key: str,
                   url: str | None = None, headers: dict[str, str] | None = None) -> dict[str, Any]:
        if headers is None:
            headers = {"Content-Type": "application/json", "Authorization": f"Bearer {key}"}
        body = json.dumps(payload).encode("utf-8")
        resp = self._http(url or self._url(), headers, body, self.timeout)
        err = resp.get("error")
        status = resp.get("status")
        if err == "unsafe":
            raise ProviderError(
                f"provider {self.name} destination refused",
                self.name, code="unsafe_destination", retryable=False,
                details={"reason": resp.get("reason")},
            )
        if err in ("network", "timeout", "transport"):
            raise ProviderError(
                f"provider {self.name} {err} error",
                self.name, code=err, retryable=True,
                details={"reason": resp.get("reason")},
            )
        if status is None:
            raise ProviderError(
                f"provider {self.name} transport error",
                self.name, code="transport", retryable=True,
            )
        if status < 200 or status >= 300:
            retryable = status == 429 or 500 <= status < 600
            snippet = (resp.get("body") or "")[:500]
            raise ProviderError(
                f"provider {self.name} HTTP {status}",
                self.name, status=status, code=f"http_{status}", retryable=retryable,
                details={"body_snippet": snippet},
            )
        raw_body = resp.get("body") or ""
        try:
            data = json.loads(raw_body) if raw_body else {}
        except json.JSONDecodeError:
            raise ProviderError(
                f"provider {self.name} invalid JSON response",
                self.name, status=status, code="invalid_json", retryable=False,
            )
        if not isinstance(data, dict):
            raise ProviderError(
                f"provider {self.name} response is not an object",
                self.name, status=status, code="invalid_shape", retryable=False,
            )
        content, finish_reason, model_echo = self._extract_content(data, status)
        return {"data": data, "content": content, "finish_reason": finish_reason, "model": model_echo}

    def send(self, prompt: str, *, system: str | None = None,
             model_override: str | None = None, **kwargs: Any) -> dict[str, Any]:
        max_output_tokens = kwargs.pop("max_output_tokens", None)
        if max_output_tokens is not None and (
                isinstance(max_output_tokens, bool)
                or not isinstance(max_output_tokens, int)
                or not 1 <= max_output_tokens <= 200_000):
            raise ProviderError(
                f"provider {self.name} max_output_tokens must be an int "
                "in 1..200000", self.name, code="invalid_max_output_tokens",
                retryable=False)
        self.require_configured(model_override=model_override)
        key = self.secrets.get_value(self.env_var)
        model = model_override or self.model
        url, headers, payload = self._build_request(
            prompt, system, str(model), key,
            max_output_tokens=max_output_tokens)
        t0 = time.time()
        last_error: ProviderError | None = None
        for attempt in range(self.max_retries + 1):
            try:
                out = self._call_once(payload, key, url=url, headers=headers)
                latency_ms = int((time.time() - t0) * 1000)
                return {
                    "ok": True,
                    "provider": self.name,
                    "model": out.get("model") or model,
                    "content": out["content"],
                    "finish_reason": out.get("finish_reason"),
                    "latency_ms": latency_ms,
                    "attempts": attempt + 1,
                    "raw": out["data"],
                    "evidence_label": "fixture" if self._transport is not None else "live",
                }
            except ProviderError as e:
                last_error = e
                if not e.retryable or attempt >= self.max_retries:
                    raise
                if self.backoff_base > 0:
                    time.sleep(self.backoff_base * (2 ** attempt))
        if last_error is not None:
            raise last_error
        raise ProviderError(f"provider {self.name} failed", self.name, code="unknown", retryable=False)


class DeepSeekProvider(BrainProvider):
    name = "deepseek"
    family = "deepseek"


class NVIDIAProvider(BrainProvider):
    name = "nvidia"
    family = "nvidia"


class GeminiProvider(BrainProvider):
    name = "gemini"
    family = "gemini"

    def _is_native(self) -> bool:
        """Native generateContent shape when the endpoint is the Google
        generativelanguage host and not its OpenAI-compatible surface."""
        ep = str(self.endpoint or "").lower()
        return "generativelanguage.googleapis.com" in ep and "openai" not in ep

    def _native_url(self, model: str) -> str:
        ep = str(self.endpoint).rstrip("/")
        if ":generateContent" in ep:
            return ep
        bare_model = model[len("models/"):] if model.startswith("models/") else model
        quoted = urllib.parse.quote(bare_model, safe="-._~")
        path = urllib.parse.urlparse(ep).path.rstrip("/")
        if "/models/" in path:
            return f"{ep}:generateContent"
        if path in ("", "/"):
            return f"{ep}/v1beta/models/{quoted}:generateContent"
        # e.g. .../v1beta or .../v1
        return f"{ep}/models/{quoted}:generateContent"

    def _build_request(self, prompt: str, system: str | None, model: str,
                       key: str, max_output_tokens: int | None = None
                       ) -> tuple[str, dict[str, str], dict[str, Any]]:
        if not self._is_native():
            return super()._build_request(prompt, system, model, key,
                                          max_output_tokens=max_output_tokens)
        payload: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        }
        if max_output_tokens is not None:
            payload["generationConfig"] = {"maxOutputTokens": max_output_tokens}
        if system:
            payload["systemInstruction"] = {"parts": [{"text": system}]}
        headers = {"Content-Type": "application/json", "x-goog-api-key": key}
        return self._native_url(model), headers, payload

    def _extract_content(self, data: dict[str, Any], status: int | None) -> tuple[str, str | None, str | None]:
        if not self._is_native():
            return super()._extract_content(data, status)
        candidates = data.get("candidates")
        if not isinstance(candidates, list) or not candidates:
            raise ProviderError(
                f"provider {self.name} response has no candidates",
                self.name, status=status, code="missing_candidates", retryable=False,
            )
        first = candidates[0]
        if not isinstance(first, dict):
            raise ProviderError(
                f"provider {self.name} candidate is not an object",
                self.name, status=status, code="invalid_candidate", retryable=False,
            )
        finish_reason = first.get("finishReason") or first.get("finish_reason")
        content_obj = first.get("content")
        parts = content_obj.get("parts") if isinstance(content_obj, dict) else None
        if not isinstance(parts, list) or not parts:
            raise ProviderError(
                f"provider {self.name} response has no content parts",
                self.name, status=status, code="missing_content", retryable=False,
                details={"finish_reason": finish_reason},
            )
        texts = [str(p["text"]) for p in parts if isinstance(p, dict) and isinstance(p.get("text"), str)]
        content = "".join(texts)
        if content.strip() == "":
            raise ProviderError(
                f"provider {self.name} returned empty content",
                self.name, status=status, code="empty_content", retryable=False,
                details={"finish_reason": finish_reason},
            )
        model_echo = data.get("modelVersion") or data.get("model")
        return content, finish_reason, (str(model_echo) if model_echo else None)


class OwnKeyProvider(BrainProvider):
    name = "own_key"
    family = "own_key"


PROVIDER_CLASSES: dict[str, type[BrainProvider]] = {
    "deepseek": DeepSeekProvider,
    "nvidia": NVIDIAProvider,
    "gemini": GeminiProvider,
    "own_key": OwnKeyProvider,
}


class ProviderRegistry:
    """Builds all provider adapters from config. Provider-agnostic; config selects the chain."""

    def __init__(self, config: dict[str, Any] | None, secrets: SecretManager,
                 transports: dict[str, Callable[..., dict[str, Any]]] | None = None) -> None:
        self.config = config or {}
        self.secrets = secrets
        self.transports = transports or {}
        self._providers: dict[str, BrainProvider] = {}
        self._build()

    def _section(self, name: str) -> dict[str, Any]:
        p = self.config.get("providers") or {}
        s = p.get(name)
        return s if isinstance(s, dict) else {}

    def _defaults(self) -> dict[str, Any]:
        p = self.config.get("providers") or {}
        d = p.get("defaults")
        return d if isinstance(d, dict) else {}

    def _common(self, section: dict[str, Any], key: str) -> dict[str, Any]:
        d = self._defaults()
        timeout = _first_not_none(section.get("timeout_seconds"), d.get("timeout_seconds"), default=30.0)
        max_retries = _first_not_none(section.get("max_retries"), d.get("max_retries"), default=2)
        backoff = _first_not_none(section.get("backoff_base"), d.get("backoff_base"), default=0.5)
        chat_path = _first_not_none(section.get("chat_path"), d.get("chat_path"), default="chat/completions")
        return {
            "timeout": float(timeout),
            "max_retries": int(max_retries),
            "backoff_base": float(backoff),
            "chat_path": str(chat_path),
            "transport": self.transports.get(key),
            "allow_private_network": section.get("allow_private_network") is True
            or d.get("allow_private_network") is True,
        }

    def _build(self) -> None:
        d = self._section("deepseek")
        self._providers["deepseek"] = DeepSeekProvider(
            d.get("endpoint"), d.get("model"), d.get("env_var"), self.secrets,
            config_section="deepseek", model_field="model", **self._common(d, "deepseek"),
        )
        n = self._section("nvidia")
        self._providers["nvidia_primary"] = NVIDIAProvider(
            n.get("endpoint"), n.get("model_primary"), n.get("env_var"), self.secrets,
            config_section="nvidia", model_field="model_primary", **self._common(n, "nvidia_primary"),
        )
        self._providers["nvidia_secondary"] = NVIDIAProvider(
            n.get("endpoint"), n.get("model_secondary"), n.get("env_var"), self.secrets,
            config_section="nvidia", model_field="model_secondary", **self._common(n, "nvidia_secondary"),
        )
        g = self._section("gemini")
        self._providers["gemini"] = GeminiProvider(
            g.get("endpoint"), g.get("model"), g.get("env_var"), self.secrets,
            config_section="gemini", model_field="model", **self._common(g, "gemini"),
        )
        o = self._section("own_key")
        self._providers["own_key"] = OwnKeyProvider(
            o.get("endpoint"), o.get("model"), o.get("env_var"), self.secrets,
            config_section="own_key", model_field="model", **self._common(o, "own_key"),
        )

    def get(self, key: str) -> BrainProvider | None:
        return self._providers.get(key)

    def keys(self) -> list[str]:
        return list(self._providers.keys())

    def configured_keys(self) -> list[str]:
        out = []
        for key, prov in self._providers.items():
            if not prov.endpoint or not prov.env_var:
                continue
            if not os.environ.get(str(prov.env_var)):
                continue  # named env var must actually be present
            model = prov.model
            if not model and key in ("nvidia_primary", "nvidia_secondary"):
                # Per-seat seat_models (or the Assistant/Operator pin)
                # supply the model the router will send.
                field = "primary" if key == "nvidia_primary" else "secondary"
                seat_models = self._section("nvidia").get("seat_models")
                if isinstance(seat_models, dict) and any(
                        isinstance(e, dict) and e.get(field) for e in seat_models.values()):
                    model = field
                elif key == "nvidia_primary":
                    model = ASSISTANT_OPERATOR_PINS["Assistant"]["primary"]
            if model:
                out.append(key)
        return out


_KEY_SECTION = {
    "nvidia_primary": ("nvidia", "model_primary"),
    "nvidia_secondary": ("nvidia", "model_secondary"),
    "gemini": ("gemini", "model"),
    "deepseek": ("deepseek", "model"),
    "own_key": ("own_key", "model"),
}


def missing_provider_fields(config: dict[str, Any] | None) -> list[str]:
    """Exact config/env fields blocking every provider in the default
    chain. Empty list means at least one chain provider is fully
    configured (endpoint + model + env_var named and present)."""
    cfg = config if isinstance(config, dict) else {}
    providers = cfg.get("providers") if isinstance(cfg.get("providers"), dict) else {}
    chain = providers.get("default_chain")
    keys = [str(k) for k in chain] if isinstance(chain, list) and chain else list(DEFAULT_CHAIN)
    # own_key is the OPTIONAL last leg: its absence never blocks dispatch
    # and is never named as a required missing field.
    keys = [k for k in keys if k != "own_key"] or keys
    missing: list[str] = []
    for key in keys:
        section_name, model_field = _KEY_SECTION.get(key, (key, "model"))
        section = providers.get(section_name)
        section = section if isinstance(section, dict) else {}
        key_missing: list[str] = []
        if not section.get("endpoint"):
            key_missing.append(f"providers.{section_name}.endpoint")
        model = section.get(model_field)
        if not model and section_name == "nvidia":
            field = "primary" if key == "nvidia_primary" else "secondary"
            seat_models = section.get("seat_models")
            if isinstance(seat_models, dict) and any(
                    isinstance(e, dict) and e.get(field) for e in seat_models.values()):
                model = field  # seat model will be sent by the router
        if not model:
            key_missing.append(f"providers.{section_name}.{model_field}")
        env_var = section.get("env_var")
        if not env_var:
            key_missing.append(f"providers.{section_name}.env_var")
        elif not os.environ.get(str(env_var)):
            key_missing.append(f"env.{env_var}")
        if not key_missing:
            return []
        for field in key_missing:
            if field not in missing:
                missing.append(field)
    return missing or ["providers"]


class CircuitBreaker:
    def __init__(self, failure_threshold: int = 3, cooldown_seconds: float = 30.0) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self.failures: dict[str, int] = {}
        self.open_until: dict[str, float] = {}
        # Seats route concurrently (parallel team dispatch); guard the
        # shared counters so failure counts cannot be lost to races.
        self._lock = threading.Lock()

    def is_open(self, key: str) -> bool:
        with self._lock:
            until = self.open_until.get(key, 0.0)
        return time.time() < until

    def record_success(self, key: str) -> None:
        with self._lock:
            self.failures[key] = 0
            self.open_until.pop(key, None)

    def record_failure(self, key: str) -> None:
        with self._lock:
            n = self.failures.get(key, 0) + 1
            self.failures[key] = n
            if n >= self.failure_threshold:
                self.open_until[key] = time.time() + self.cooldown_seconds

    def reset(self) -> None:
        with self._lock:
            self.failures.clear()
            self.open_until.clear()


class BrainRouter:
    """Routes a seat's prompt along the configured brain chain.
    Provider selection is config-only: providers.seat_chains[seat] or providers.default_chain.
    Every attempt is ledgered (provider/model, fallback reason, latency, result, label). No secrets in ledger."""

    def __init__(self, config: dict[str, Any] | None, secrets: SecretManager, db=None,
                 registry: ProviderRegistry | None = None) -> None:
        self.config = config or {}
        self.secrets = secrets
        self.db = db
        self.cb = CircuitBreaker()
        self.registry = registry or ProviderRegistry(self.config, self.secrets)
        self.force_failure = self._force_failure()

    def _force_failure(self) -> set[str]:
        p = self.config.get("providers") or {}
        ff = p.get("force_failure")
        if isinstance(ff, str) and ff:
            return {ff}
        if isinstance(ff, list):
            return {str(x) for x in ff if x}
        return set()

    def chain_for(self, seat: str) -> list[str]:
        p = self.config.get("providers") or {}
        seat_chains = p.get("seat_chains")
        chain: list[str] | None = None
        if isinstance(seat_chains, dict):
            sc = seat_chains.get(seat)
            if isinstance(sc, list) and sc:
                chain = [str(k) for k in sc]
        if chain is None:
            dc = p.get("default_chain")
            chain = [str(k) for k in dc] if isinstance(dc, list) and dc else list(DEFAULT_CHAIN)
        # Brain law order is fixed for law legs: a configured chain
        # may select a subset, never reorder law legs, duplicate a
        # leg, or put own_key anywhere but last. Explicit-config-only
        # providers (e.g. deepseek socket, never in the default
        # chain) keep their configured place after Gemini, before
        # own_key, so an explicit deepseek-only chain still works.
        rank = {k: i for i, k in enumerate(DEFAULT_CHAIN)}
        seen = []
        for k in chain:
            if k not in seen:
                seen.append(k)
        law = sorted([k for k in seen if k in rank and k != "own_key"],
                     key=lambda k: rank[k])
        # Explicit socket-only chain (no law legs, e.g. deepseek
        # fixture) is honored as configured; once any law leg is
        # present, non-law providers cannot join the shared chain.
        extra = [k for k in seen if k not in rank] if not law else []
        chain = law + extra + (["own_key"] if "own_key" in seen else [])
        chain = chain or list(DEFAULT_CHAIN)
        if seat in ASSISTANT_OPERATOR_PINS:
            # Pin enforcement: Assistant/Operator always try the pinned
            # NVIDIA primary, then their distinct pinned secondary,
            # before any configured fallback (e.g. Gemini overall).
            pinned = ["nvidia_primary", "nvidia_secondary"]
            chain = pinned + [k for k in chain if k not in pinned]
        return chain

    def _seat_model(self, seat: str, key: str) -> str | None:
        if seat in ASSISTANT_OPERATOR_PINS:
            pin = ASSISTANT_OPERATOR_PINS[seat]
            if key == "nvidia_primary":
                return pin["primary"]
            if key == "nvidia_secondary":
                # Distinct secondary, enforced even if config edits
                # seat_models to the primary or anything else.
                return pin["secondary"] if pin["secondary"] != pin["primary"] else None
            return None
        providers = self.config.get("providers")
        if not isinstance(providers, dict):
            return None
        n = providers.get("nvidia")
        if not isinstance(n, dict):
            return None
        sm = n.get("seat_models")
        if not isinstance(sm, dict):
            return None
        entry = sm.get(seat)
        if not isinstance(entry, dict):
            return None
        if key == "nvidia_primary":
            return entry.get("primary") or entry.get("model_primary")
        if key == "nvidia_secondary":
            return entry.get("secondary") or entry.get("model_secondary")
        return None

    def _model_for_key(self, seat: str, key: str) -> str | None:
        model = self._seat_model(seat, key)
        if model:
            return str(model)
        provider = self.registry.get(key)
        if provider is not None and provider.model:
            return str(provider.model)
        return None

    def configured_models(self, seat: str,
                          chain: list[str] | None = None) -> tuple[str | None, str | None]:
        """(primary_model, secondary_model) configured for this seat's
        route: the model configured for the chain head and for the
        next chain provider (pin/seat_models on the NVIDIA legs).
        With a single-provider chain, secondary is the seat's
        configured secondary model. These are model ids, never
        provider keys."""
        chain = chain if chain is not None else self.chain_for(seat)
        primary = self._model_for_key(seat, chain[0]) if chain else None
        if len(chain) > 1:
            secondary = self._model_for_key(seat, chain[1])
        else:
            secondary = self._seat_model(seat, "nvidia_secondary")
            if not secondary:
                providers = self.config.get("providers")
                n = providers.get("nvidia") if isinstance(providers, dict) else None
                if isinstance(n, dict):
                    secondary = n.get("model_secondary")
        return (str(primary) if primary else None,
                str(secondary) if secondary else None)

    def missing_fields(self) -> list[str]:
        return missing_provider_fields(self.config)

    def is_configured(self) -> bool:
        return not self.missing_fields()

    def _missing_of(self, e: BlockedError) -> list[str]:
        details = getattr(e, "details", {}) or {}
        out: list[str] = []
        field = details.get("field")
        if field:
            out.append(str(field))
        missing = details.get("missing")
        if isinstance(missing, list):
            out.extend(str(x) for x in missing)
        return out or ["providers"]

    def _ledger(self, seat: str, primary: str, secondary: str | None,
                reason: str | None, latency: int | None, result: str, label: str) -> None:
        if self.db is not None:
            self.db.append_provider_ledger(seat, primary, secondary, reason, latency, result, label)

    def route(self, seat: str, prompt: str, **kwargs: Any) -> dict[str, Any]:
        chain = self.chain_for(seat)
        primary_model, secondary_model = self.configured_models(seat, chain)
        attempts: list[dict[str, Any]] = []
        first_failure: dict[str, str] | None = None
        last_failure: dict[str, str] | None = None
        for key in chain:
            provider = self.registry.get(key)
            if provider is None:
                attempts.append({"provider": key, "result": "unknown_provider"})
                last_failure = {"provider": key, "reason": "unknown_provider"}
                if first_failure is None:
                    first_failure = last_failure
                continue
            if key in self.force_failure:
                self.cb.record_failure(key)
                attempts.append({"provider": key, "result": "fail: forced_failure"})
                last_failure = {"provider": key, "reason": "forced_failure"}
                if first_failure is None:
                    first_failure = last_failure
                continue
            if self.cb.is_open(key):
                attempts.append({"provider": key, "result": "circuit_open"})
                last_failure = {"provider": key, "reason": "circuit_open"}
                if first_failure is None:
                    first_failure = last_failure
                continue
            model_override = self._seat_model(seat, key)
            try:
                res = provider.send(prompt, model_override=model_override, **kwargs)
                self.cb.record_success(key)
                label = res.get("evidence_label", "live")
                model_used = res.get("model") or model_override or provider.model or ""
                # Ledger primary/secondary are the seat's configured
                # models (pin/seat_models), never the failed provider
                # key. Primary falls back to the model actually used
                # when no seat/section primary is configured.
                ledger_primary = primary_model or str(model_used)
                reason = last_failure["reason"] if last_failure is not None else None
                # Ledger schema has no provider column: name the actual
                # answering provider/model in the reason so a Gemini
                # fallback never reads as the seat primary answering.
                _m = str(model_used or "")
                _answered = _m if "/" in _m or "-" in _m else f"{key}/{_m}"
                ledger_reason = f"{reason}; answered={_answered}" if reason else None
                self._ledger(seat, ledger_primary, secondary_model, ledger_reason,
                             res.get("latency_ms"), "ok", label)
                return {
                    "ok": True,
                    "provider": key,
                    "provider_name": res.get("provider", provider.name),
                    "model": model_used,
                    "primary_model": primary_model or str(model_used),
                    "secondary_model": secondary_model,
                    "content": res.get("content"),
                    "latency_ms": res.get("latency_ms"),
                    "attempts": attempts,
                    "evidence_label": label,
                    "fallback_used": first_failure is not None,
                    "fallback_reason": reason,
                    "finish_reason": res.get("finish_reason"),
                }
            except BlockedError as e:
                missing = self._missing_of(e)
                attempts.append({"provider": key, "result": "blocked", "missing": missing})
                last_failure = {"provider": key, "reason": "blocked:" + ",".join(missing)}
                if first_failure is None:
                    first_failure = last_failure
                continue
            except FailError as e:
                self.cb.record_failure(key)
                details = getattr(e, "details", {}) or {}
                code = details.get("code") or "fail"
                attempts.append({"provider": key, "result": f"fail: {getattr(e, 'message', str(e))}", "code": code})
                last_failure = {"provider": key, "reason": f"fail:{code}"}
                if first_failure is None:
                    first_failure = last_failure
                continue
        self._ledger(
            seat, primary_model or "", secondary_model,
            "all_providers_unavailable", None, "blocked", "blocked",
        )
        raise BlockedError(
            "no brain provider configured or reachable",
            field="providers",
            attempts=attempts,
            chain=chain,
            primary_model=primary_model,
            secondary_model=secondary_model,
        )