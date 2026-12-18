"""Load/validate JSON config per packet 07. Explicit null unknowns; env-var names only; redaction list."""
from __future__ import annotations
import json
import os
from typing import Any

from .errors import BlockedError, InvalidError
from .schemas import validate_config, require_config_field

# Known model ids (full ids; nemotron ids carry the nvidia/ prefix).
SUPER_VL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
ULTRA = "nvidia/nemotron-3-ultra-550b-a55b"
LIGHTNING = "nvidia/nemotron-3.5-lightning-30b-a3b"
NANO_OMNI = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"
BOLT = "nvidia/nemotron-3.5-bolt-e4b"
QWEN = "qwen/qwen4-35b-a3b"
LAGUNA = "poolside/laguna-xs-2.1"
MINIMAX = "minimaxai/minimax-m3.1-flash"

# Default per-seat primary/secondary models for all 17 seats
# (Assistant + Operator + 15 builders). Assistant/Operator primary is
# pinned to Super VL; their secondaries are distinct per seat and are
# enforced in providers.BrainRouter regardless of config edits.
DEFAULT_SEAT_MODELS: dict[str, dict[str, str]] = {
    "Assistant": {"primary": SUPER_VL, "secondary": LIGHTNING},
    "Operator": {"primary": SUPER_VL, "secondary": ULTRA},
    "Elias": {"primary": LAGUNA, "secondary": QWEN},
    "Clara": {"primary": NANO_OMNI, "secondary": SUPER_VL},
    "Marcus": {"primary": ULTRA, "secondary": QWEN},
    "Finn": {"primary": QWEN, "secondary": LAGUNA},
    "Soren": {"primary": QWEN, "secondary": SUPER_VL},
    "Priya": {"primary": LIGHTNING, "secondary": ULTRA},
    "Owen": {"primary": ULTRA, "secondary": LIGHTNING},
    "Tessa": {"primary": MINIMAX, "secondary": LIGHTNING},
    "Maya": {"primary": LIGHTNING, "secondary": SUPER_VL},
    "Zoe": {"primary": ULTRA, "secondary": SUPER_VL},
    "Devon": {"primary": LAGUNA, "secondary": QWEN},
    "Ivy": {"primary": NANO_OMNI, "secondary": SUPER_VL},
    "Leo": {"primary": SUPER_VL, "secondary": BOLT},
    "Aria": {"primary": SUPER_VL, "secondary": NANO_OMNI},
    "Nova": {"primary": MINIMAX, "secondary": NANO_OMNI},
}

ASSISTANT_OPERATOR_PINS: dict[str, dict[str, str]] = {
    seat: dict(DEFAULT_SEAT_MODELS[seat]) for seat in ("Assistant", "Operator")
}


def load_config(path: str) -> dict[str, Any]:
    if not os.path.exists(path):
        raise BlockedError(f"config file not found: {path}", field="config.path")
    with open(path, "r", encoding="utf-8") as f:
        try:
            data = json.load(f)
        except json.JSONDecodeError as e:
            raise InvalidError(f"config is not valid JSON: {e}")
    return validate_config(data)


def default_config() -> dict[str, Any]:
    """A config with every unknown explicitly null. Every missing value returns BLOCKED."""
    return {
        "schema_version": "1.0",
        "candidate": {"archive": None, "sha256": None, "staging_path": None, "production_path": None, "golden_path": None},
        "assignments": {
            "default_owner": None,
            "default_verifier": None,
            "seats": {},
        },
        "providers": {
            "defaults": {
                "timeout_seconds": 30.0,
                "max_retries": 2,
                "backoff_base": 0.5,
                "chat_path": "chat/completions",
                "allow_private_network": False,
            },
            "default_chain": ["nvidia_primary", "nvidia_secondary", "gemini", "own_key"],
            "seat_chains": {},
            "force_failure": [],
            "assistant_operator": {
                "provider_key": "nvidia_primary",
                "model": SUPER_VL,
                "seats": {seat: dict(models) for seat, models in ASSISTANT_OPERATOR_PINS.items()},
            },
            "deepseek": {
                "endpoint": None, "model": None, "env_var": None,
                "chat_path": None, "timeout_seconds": None,
                "max_retries": None, "backoff_base": None,
            },
            "nvidia": {
                "endpoint": "https://integrate.api.nvidia.com/v1/chat/completions",
                "model_primary": None,
                "model_secondary": None,
                "env_var": "IDIRECTOR_NVIDIA_API_KEY",
                "seat_models": {seat: dict(models) for seat, models in DEFAULT_SEAT_MODELS.items()},
                "chat_path": None, "timeout_seconds": None,
                "max_retries": None, "backoff_base": None,
            },
            "gemini": {
                "endpoint": "https://generativelanguage.googleapis.com",
                "model": "gemini-3.5-flash-lite",
                "env_var": "IDIRECTOR_GEMINI_API_KEY",
                "chat_path": None, "timeout_seconds": None,
                "max_retries": None, "backoff_base": None,
            },
            "own_key": {
                "endpoint": None, "model": None, "env_var": None,
                "chat_path": None, "timeout_seconds": None,
                "max_retries": None, "backoff_base": None,
            },
        },
        "connectors": {
            "http": {"base_url": None, "timeout_seconds": None,
                     "allow_private_network": False},
            "command": {"allowed_argv_prefix": None},
            "browser": {"endpoint": None},
            "daemon": {"endpoint": None, "env_var_token": None,
                       "allow_private_network": False},
        },
        "regression": {
            "definitions_path": None,
            "expected_total": None,
            "candidate_fingerprint": None,
        },
        "l43": {
            "mode": None,
            "team_members": [],
            "shared_state_path": None,
        },
        "buy8": {
            "definitions_path": None,
            "expected_count": 8,
        },
        "gate3": {
            "candidate_package_path": None,
            "live_dispatch_endpoint": None,
            "buyer_path_definition": None,
            "cdn_path": None,
            "pyodide_buyer_scope": None,
        },
        "gemini_fallback": {
            "forced_failure_method": None,
            "staging_only": True,
        },
        "golden_parity": {
            "comparison_rules": None,
            "tolerances": None,
            # Frozen Studio golden binding: reference/fingerprint/file_count
            # stay null (honest BLOCKED) until Billy/Director binds the
            # exact golden artifact; never invented here.
            "binding": {"reference": None, "fingerprint": None,
                        "file_count": None},
        },
        "long_memory": {
            "budget_tokens": None,
            "anchors": None,
        },
        # Real Stripe test-mode socket by default ("stripe_shaped" is
        # the explicit bench/swap twin only). Labels only: secret key
        # and price id values live in the app process env, never in
        # config; success/cancel URLs are null until Billy sets them.
        "checkout": {"provider": "stripe",
                     "webhook_secret_env": "IDIRECTOR_STRIPE_WEBHOOK_SECRET",
                     "license_secret_env": "IDIRECTOR_LICENSE_SECRET",
                     "secret_key_env": "IDIRECTOR_STRIPE_SECRET_KEY",
                     "price_id_env": "IDIRECTOR_STRIPE_PRICE_ID",
                     "resend_api_key_env": "IDIRECTOR_RESEND_API_KEY",
                     "license_email_from": "iDIRECTOR <licenses@getidirector.com>",
                     "success_url": None,
                     "cancel_url": None},
        "redaction": [],
    }


def write_config(path: str, config: dict[str, Any]) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2, sort_keys=False)
        f.write("\n")
    os.replace(tmp, path)


def providers_configured(config: dict[str, Any] | None) -> bool:
    """True only when a provider has endpoint + model + env_var named
    AND that env var is actually present (non-empty) in os.environ.
    Naming an env var in config is not configuration. For NVIDIA the
    per-seat seat_models primary counts as the model when
    model_primary is null (the router sends the seat model)."""
    if not isinstance(config, dict):
        return False
    p = config.get("providers", {})
    if not isinstance(p, dict):
        return False
    for name in ("nvidia", "gemini", "deepseek", "own_key"):
        sub = p.get(name)
        if not isinstance(sub, dict) or not sub.get("endpoint"):
            continue
        env_var = sub.get("env_var")
        if not env_var or not os.environ.get(str(env_var)):
            continue
        if name == "nvidia":
            seat_models = sub.get("seat_models")
            has_seat_primary = isinstance(seat_models, dict) and any(
                isinstance(entry, dict) and (entry.get("primary") or entry.get("model_primary"))
                for entry in seat_models.values()
            )
            if sub.get("model_primary") or has_seat_primary:
                return True
        elif sub.get("model"):
            return True
    return False


__all__ = ["load_config", "default_config", "write_config", "providers_configured",
           "require_config_field", "DEFAULT_SEAT_MODELS", "ASSISTANT_OPERATOR_PINS",
           "SUPER_VL", "ULTRA", "LIGHTNING", "NANO_OMNI", "BOLT", "QWEN", "LAGUNA", "MINIMAX"]