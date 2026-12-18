"""JSON HTTP API and static serving per packet 07. Envelope: ok/data/error."""
from __future__ import annotations
import base64
import binascii
import hashlib
import hmac
import json
import os
import re
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote
from typing import Any

from .errors import IDirectorError, BlockedError, InvalidError, FailError, UnsafeError
from .auth import AuthStore
from .config import load_config, require_config_field, providers_configured
from .db import Database
from .events import EventLog
from .dispatch import Dispatcher
from .watchdog import Watchdog
from .reviews import ReviewService
from .decisions import DecisionService
from .memory import MemoryService
from .agentfs import AgentFS
from .bundles import BundleService
from .checks import CheckRunner
from .gates import GateService
from .license import LicenseService
from .augmentation import augment_intent
from .secrets import SecretManager, slot_status as _four_slot_status
from .providers import BrainRouter, ProviderRegistry, missing_provider_fields
from .teams import builder_seats
from .contracts import build_contract
from .checkout import (CheckoutService, checkout_missing_labels, make_adapter,
                       validate_checkout_request)
from .license_email import LicenseEmailError, ResendLicenseMailer
from .promotion import PromotionMachine
from .blobs import (BlobRegistry, BlobStore, assemble_text_parts,
                    seed_registry_from_manifest)
from .plan import validate_plan



def _confined_package_reader(package_root: str):
    """read_bytes(path) confined to package_root: traversal, absolute
    paths and symlink escapes are refused; size is capped at the blob
    cap before the bytes are trusted against the manifest."""
    from .blobs import BLOB_MAX_BYTES
    root = os.path.realpath(package_root)

    def read_bytes(rel: str) -> bytes:
        if not isinstance(rel, str) or rel.startswith("/") or "\\" in rel or \
                any(seg in ("", ".", "..") for seg in rel.split("/")):
            raise InvalidError(f"registry_seed_path_unsafe:{rel}")
        full = os.path.realpath(os.path.join(root, *rel.split("/")))
        if os.path.commonpath([root, full]) != root or \
                not os.path.isfile(full):
            raise InvalidError(f"registry_seed_unreadable:{rel}")
        if os.path.getsize(full) > BLOB_MAX_BYTES:
            raise InvalidError(f"blob_too_large:{rel}")
        with open(full, "rb") as fh:
            return fh.read(BLOB_MAX_BYTES + 1)

    return read_bytes


def _seed_blob_registry(registry, package_root: str | None) -> dict[str, Any]:
    """Seed pinned/generated/vendored entries from the package assembly
    manifest, verifying + CAS-ingesting the shipped bytes. A missing or
    unreadable manifest is a named report, never a startup crash and
    never an invented entry."""
    if not package_root:
        return {"seeded": 0, "skipped": 0, "unresolved": 0,
                "bytes_seeded": 0, "cas_deduped": 0, "by_source": {},
                "refs": [], "errors": ["registry_seed_manifest_missing"]}
    manifest_path = os.path.join(package_root, "ASSEMBLY-MANIFEST.json")
    try:
        if os.path.getsize(manifest_path) > 2 * 1024 * 1024:
            raise InvalidError("registry_seed_manifest_too_large")
        with open(manifest_path, "r", encoding="utf-8") as fh:
            manifest = json.load(fh)
    except Exception:
        return {"seeded": 0, "skipped": 0, "unresolved": 0,
                "bytes_seeded": 0, "cas_deduped": 0, "by_source": {},
                "refs": [], "errors": ["registry_seed_manifest_unreadable"]}
    return seed_registry_from_manifest(
        registry, manifest, _confined_package_reader(package_root))


def _rehydrate_blob_registry(registry, rows) -> list[str]:
    """Load persisted registry rows after the trusted manifest seed.
    Invalid or conflicting rows are rejected by name (returned), never
    crash startup and never override a seeded entry."""
    rejected: list[str] = []
    for entry in rows:
        try:
            registry.register(
                entry["ref"], path=entry["path"], sha256=entry["sha256"],
                size=entry["bytes"], media_type=entry["media_type"],
                source=entry["source"], license=entry["license"],
                url=entry["url"])
        except Exception as exc:
            rejected.append(str(exc))
    return rejected


class AppContext:
    def __init__(self, config_path: str, db_path: str, bundles_root: str,
                 open_root: str, web_root: str, auth_path: str,
                 checkout_adapter=None, license_secret=None,
                 director_bootstrap_code=None,
                 brain_router=None, provider_transports=None,
                 checkout_transport=None, license_mailer=None,
                 sources_root: str | None = None,
                 package_root: str | None = None) -> None:
        self.config_path = config_path
        self.web_root = web_root
        self.config = load_config(config_path) if os.path.exists(config_path) else None
        self.db = Database(db_path)
        self.events = EventLog(self.db)
        # Brain router built from config + secrets + db (ledger).
        # Injectable for tests: a whole router, or per-provider fixture
        # transports. No live keys are read at build time; secret values
        # are fetched from the environment only when a route is sent.
        self.secrets = SecretManager(self.config.get("redaction") if self.config else [])
        self.router_injected = brain_router is not None
        if brain_router is not None:
            self.router = brain_router
        else:
            registry = (ProviderRegistry(self.config, self.secrets,
                                         transports=provider_transports)
                        if provider_transports is not None else None)
            self.router = BrainRouter(self.config, self.secrets, db=self.db,
                                      registry=registry)
        self.brain_router = self.router
        self.dispatcher = Dispatcher(self.db, self.events, router=self.router)
        self.watchdog = Watchdog(self.db, self.events)
        self.reviews = ReviewService(self.db, self.events)
        self.decisions = DecisionService(self.db, self.events)
        self.memory = MemoryService(self.db)
        self.agentfs = AgentFS(self.db)
        _lic_env = ((self.config.get("checkout") or {}).get("license_secret_env") if self.config else None)
        # Canonical env slot is read by LicenseService itself so its
        # source labels "env" truthfully; a non-canonical config label
        # is passed through as injected.
        _lic_injected = license_secret or (
            os.environ.get(_lic_env)
            if _lic_env and _lic_env != "IDIRECTOR_LICENSE_SECRET" else None)
        self.license = LicenseService(self.db, self.events, secret=_lic_injected)
        self.bundles = BundleService(self.db, self.events, bundles_root, self.license)
        self.gates = GateService(self.db, self.events)
        self.auth = AuthStore(auth_path)
        self.bundles_root = bundles_root
        self.open_root = open_root
        # Artifact source trees written by dispatch, next to bundles.
        self.sources_root = sources_root or os.path.join(
            os.path.dirname(os.path.abspath(bundles_root)), "sources")
        # Blob CAS + registry (pipeline organ): bytes live content-
        # addressed beside the db; registry rows persist in db v2 and
        # are rehydrated here. Resolution verifies sha/bytes/magic;
        # an unknown ref is a named conflict, never a seat substitute.
        self.blob_store = BlobStore(os.path.join(
            os.path.dirname(os.path.abspath(db_path)), "blobs"))
        self.blob_registry = BlobRegistry(self.blob_store)
        # Registry seeding (Zoe/Devon): trusted manifest seed first
        # (pinned/generated/vendored, bytes verified + CAS-ingested),
        # then persisted rows; a poisoned/conflicting db row is
        # rejected by name, never overrides the seed or crashes boot.
        # Seed rows are not persisted -- the manifest is the source of
        # truth and re-seeds every boot.
        self.package_root = package_root
        if self.package_root is None:
            for _cand in (os.path.dirname(os.path.abspath(web_root)),
                          os.path.abspath(web_root), os.getcwd()):
                if os.path.isfile(os.path.join(
                        _cand, "ASSEMBLY-MANIFEST.json")):
                    self.package_root = _cand
                    break
        self.blob_registry_seed = _seed_blob_registry(
            self.blob_registry, self.package_root)
        self.blob_registry_rejected = _rehydrate_blob_registry(
            self.blob_registry, self.db.list_blob_registry())
        # Director bootstrap: operator/Billy-entered env only; absent => session minting blocked.
        self.director_bootstrap_code = director_bootstrap_code or os.environ.get("IDIRECTOR_DIRECTOR_BOOTSTRAP")
        # Checkout socket: adapter injected (tests), or built from the
        # config provider + env/config labels only (default "stripe" =
        # real test-mode network socket; "stripe_shaped" bench twin).
        # Any missing/invalid label => routes BLOCKED fail closed,
        # naming every missing label; no network call without keys.
        # checkout_transport is bench-only injection (fixture transport).
        self.checkout = None
        self.checkout_provider = None
        self.checkout_blocked_reason = "checkout.webhook_secret_env"
        self.checkout_missing_labels: list[str] = []
        _checkout_store = os.path.join(
            os.path.dirname(os.path.abspath(db_path)), "checkout-idempotency.sqlite3")
        self.license_email_configured = license_mailer is not None
        if checkout_adapter is not None:
            self.checkout_provider = getattr(checkout_adapter, "name", "injected")
            self.checkout = CheckoutService(checkout_adapter, self.license, self.events,
                                            store_path=_checkout_store,
                                            license_mailer=license_mailer)
        elif self.config:
            _co = self.config.get("checkout") or {}
            self.checkout_provider = _co.get("provider", "stripe")
            # Paid events must never mint keys that die on restart:
            # an absent license secret counts as its label missing (fail closed).
            _missing = checkout_missing_labels(
                _co, license_configured=(
                    self.license.secret_source in ("env", "injected")))
            if _missing:
                self.checkout_missing_labels = _missing
                self.checkout_blocked_reason = _missing[0]
            else:
                _env = _co.get("webhook_secret_env") or "IDIRECTOR_STRIPE_WEBHOOK_SECRET"
                _secret_env = _co.get("secret_key_env") or "IDIRECTOR_STRIPE_SECRET_KEY"
                _price_env = _co.get("price_id_env") or "IDIRECTOR_STRIPE_PRICE_ID"
                try:
                    _adapter = make_adapter(
                        self.checkout_provider, os.environ.get(_env),
                        secret_key=os.environ.get(_secret_env),
                        price_id=os.environ.get(_price_env),
                        success_url=_co.get("success_url"),
                        cancel_url=_co.get("cancel_url"),
                        transport=checkout_transport,
                        webhook_secret_env=_env,
                        secret_key_env=_secret_env,
                        price_id_env=_price_env)
                except BlockedError as e:
                    # Present-but-invalid (e.g. live key): still fail
                    # closed, naming the exact label, never the value.
                    self.checkout_blocked_reason = (
                        e.details.get("field") or "checkout.provider")
                    self.checkout_missing_labels = list(
                        e.details.get("missing") or [self.checkout_blocked_reason])
                else:
                    _mailer = license_mailer
                    if _mailer is None:
                        _resend_env = (_co.get("resend_api_key_env")
                                       or "IDIRECTOR_RESEND_API_KEY")
                        try:
                            _mailer = ResendLicenseMailer(
                                os.environ.get(_resend_env),
                                sender=_co.get("license_email_from")
                                or "iDIRECTOR <licenses@getidirector.com>")
                        except LicenseEmailError:
                            # Honest status, never a sent claim; the
                            # missing label is named in slot_status.
                            _mailer = None
                    self.license_email_configured = _mailer is not None
                    self.checkout = CheckoutService(
                        _adapter, self.license, self.events,
                        store_path=_checkout_store, license_mailer=_mailer)
        _fp = ((self.config.get("regression") or {}).get("candidate_fingerprint") if self.config else None)
        self.promotion = PromotionMachine(_fp if isinstance(_fp, str) and len(_fp) == 64 else "0" * 64)

    def slot_status(self) -> dict[str, Any]:
        """Four staging slots by label/status only (never values), plus
        whether checkout/license issuance is actually wired. Connector
        surrogates do not count: only the app process env does."""
        out = _four_slot_status()
        out["checkout_configured"] = self.checkout is not None
        out["checkout_provider"] = self.checkout_provider
        out["checkout_blocked_reason"] = None if self.checkout is not None else self.checkout_blocked_reason
        out["checkout_missing_labels"] = (
            [] if self.checkout is not None else list(self.checkout_missing_labels))
        out["license_email_configured"] = bool(
            getattr(self, "license_email_configured", False))
        out["license_email_missing_labels"] = (
            [] if out["license_email_configured"]
            else ["env.IDIRECTOR_RESEND_API_KEY"])
        out["license"] = self.license.slot_status()
        return out


def _loads_json_maybe_fenced(content: Any) -> Any:
    if not isinstance(content, str):
        return None
    text = content.strip()
    if text.startswith("```"):
        text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
        nl = text.find("\n")
        if nl != -1 and text[:nl].strip().lower() in ("json", ""):
            text = text[nl + 1:]
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def _assistant_augmentation(ctx: AppContext, project: dict[str, Any]) -> dict[str, Any]:
    """Assistant augmentation: brain route seat=Assistant when a provider
    is configured; otherwise the deterministic augmentation, labeled as
    such. Never silently presented as brain output."""
    intent = project["director_intent"]
    deterministic = augment_intent(intent, memory_pack_fn=ctx.memory.pack,
                                   project_id=project["id"])
    prompt = (
        "Assistant augmentation: translate this Director intent into an "
        "engineering spec. Return a JSON object with keys: augmented_spec "
        "(goal, scope, deliverables, acceptance_draft), unknowns (list). "
        f"Director intent: {intent}"
    )
    try:
        routed = ctx.router.route(
            "Assistant", prompt,
            system="You are seat Assistant. Return JSON only, no prose outside JSON.")
    except BlockedError as e:
        details = getattr(e, "details", {}) or {}
        missing: list[str] = []
        for att in details.get("attempts", []) if isinstance(details.get("attempts"), list) else []:
            if isinstance(att, dict):
                missing.extend(str(m) for m in att.get("missing", []) or [])
        info = {"source": "deterministic", "label": "deterministic",
                "seat": "Assistant", "evidence_label": "deterministic",
                "reason": "assistant_brain_unavailable", "missing": missing}
        spec = dict(deterministic["augmented_spec"])
        spec["augmentation"] = info
        return {"augmented_spec": spec, "unknowns": deterministic["unknowns"], "info": info}
    content = routed.get("content")
    parsed = _loads_json_maybe_fenced(content)
    spec = dict(deterministic["augmented_spec"])
    unknowns = deterministic["unknowns"]
    if isinstance(parsed, dict):
        brain_spec = parsed.get("augmented_spec") if isinstance(parsed.get("augmented_spec"), dict) else parsed
        for key in ("goal", "scope", "entities", "deliverables", "acceptance_draft"):
            if isinstance(brain_spec, dict) and brain_spec.get(key) is not None:
                spec[key] = brain_spec[key]
        if isinstance(parsed.get("unknowns"), list):
            unknowns = parsed["unknowns"]
            spec["unknowns"] = unknowns
    elif isinstance(content, str) and content.strip():
        spec["assistant_notes"] = content
    info = {"source": "brain", "label": "brain", "seat": "Assistant",
            "provider": routed.get("provider"), "model": routed.get("model"),
            "primary_model": routed.get("primary_model"),
            "secondary_model": routed.get("secondary_model"),
            "fallback_used": routed.get("fallback_used", False),
            "fallback_reason": routed.get("fallback_reason"),
            "evidence_label": routed.get("evidence_label")}
    spec["augmentation"] = info
    return {"augmented_spec": spec, "unknowns": unknowns, "info": info}


def _safe_rel_path(path: Any) -> str | None:
    if not isinstance(path, str):
        return None
    rel = path.strip().replace("\\", "/").lstrip("/")
    parts = [p for p in rel.split("/") if p not in ("", ".")]
    if not parts or any(p == ".." for p in parts) or ":" in parts[0]:
        return None
    return "/".join(parts)


def _write_artifacts_source(ctx: AppContext, project_id: str,
                            dispatch: dict[str, Any],
                            augmentation_info: dict[str, Any],
                            plan_mode: bool = False) -> tuple[str, list[dict[str, Any]], dict[str, str], list[dict[str, Any]]]:
    """Write accepted artifacts' parsed files to a fresh source dir for
    BundleService. Rejected artifacts are not merged. Path collisions
    with different bytes are namespaced by seat, never overwritten --
    except in plan mode, where a collision is a named conflict and
    nothing is renamed: the bundle must match the plan exactly."""
    source_dir = os.path.join(ctx.sources_root, f"{project_id}-{uuid.uuid4().hex[:8]}")
    os.makedirs(source_dir, exist_ok=False)
    written: list[dict[str, Any]] = []
    owner_map: dict[str, str] = {}
    conflicts: list[dict[str, Any]] = []
    seen: dict[str, str] = {}
    # Text chunking: assemble accepted text_part records across
    # artifacts/rounds into whole files before writing; an incomplete
    # part set is a named conflict and writes nothing for that path.
    _parts: dict[str, list[dict[str, Any]]] = {}
    _part_seat: dict[str, str] = {}
    for _art in dispatch.get("artifacts", []):
        if _art.get("verdict") != "accepted":
            continue
        for _f in _art.get("files") or []:
            if _f.get("kind") == "text_part":
                _rel = _safe_rel_path(_f.get("path"))
                if _rel is not None:
                    _parts.setdefault(_rel, []).append(_f)
                    _part_seat[_rel] = str(_art.get("seat", "Operator"))
    _assembled: dict[str, dict[str, Any]] = {}
    for _rel, _records in sorted(_parts.items()):
        try:
            _assembled[_rel] = assemble_text_parts(_records)
        except Exception as _exc:
            conflicts.append({"seat": _part_seat.get(_rel), "path": _rel,
                              "reason": "text_part_incomplete",
                              "detail": str(_exc)})
    for art in dispatch.get("artifacts", []):
        if art.get("verdict") != "accepted":
            continue
        seat = str(art.get("seat", "Operator"))
        files = art.get("files") or [{
            "path": f"{seat.lower()}/artifact.json",
            "content": art.get("content") or "",
        }]
        for f in files:
            rel = _safe_rel_path(f.get("path"))
            if rel is None:
                conflicts.append({"seat": seat, "path": f.get("path"), "reason": "unsafe_path"})
                continue
            if rel == "manifest.json":
                if plan_mode:
                    conflicts.append({"seat": seat, "path": rel,
                                      "reason": "plan_manifest_collision"})
                    continue
                rel = f"{seat.lower()}/manifest.json"
            if f.get("kind") == "text_part":
                whole = _assembled.pop(rel, None)
                if whole is None:
                    continue  # incomplete (conflict named) or already written
                f = whole
            if f.get("kind") == "blob_ref":
                registry = getattr(ctx, "blob_registry", None)
                if registry is None:
                    conflicts.append({"seat": seat, "path": rel,
                                      "reason": "blob_unresolved"})
                    continue
                try:
                    data = registry.resolve_record(f)
                except Exception as _exc:
                    conflicts.append({"seat": seat, "path": rel,
                                      "reason": "blob_unresolved",
                                      "detail": str(_exc)})
                    continue
                content = None
            elif f.get("encoding") == "base64" or "content_b64" in f:
                raw_b64 = f.get("content_b64")
                if f.get("encoding") != "base64" or not isinstance(raw_b64, str):
                    conflicts.append({"seat": seat, "path": rel,
                                      "reason": "binary_record_invalid"})
                    continue
                try:
                    data = base64.b64decode(raw_b64.strip(), validate=True)
                except (binascii.Error, ValueError):
                    conflicts.append({"seat": seat, "path": rel,
                                      "reason": "binary_base64_invalid"})
                    continue
                if not data or len(data) > 5_000_000:
                    conflicts.append({"seat": seat, "path": rel,
                                      "reason": "binary_size_invalid"})
                    continue
                content = None
            else:
                content = f.get("content")
                if not isinstance(content, str):
                    continue
                data = content.encode("utf-8")
            sha = hashlib.sha256(data).hexdigest()
            if f.get("sha256") is not None and f.get("sha256") != sha:
                conflicts.append({"seat": seat, "path": rel,
                                  "reason": "sha256_mismatch"})
                continue
            if rel in seen and seen[rel] != sha:
                conflicts.append({"seat": seat, "path": rel, "reason": "path_collision"})
                if plan_mode:
                    continue  # reject, never rename a planned path
                rel = f"{seat.lower()}/{rel}"
                if rel in seen and seen[rel] != sha:
                    rel = f"{seat.lower()}/{art.get('task_id')}/{os.path.basename(rel)}"
            if rel in seen and seen[rel] == sha:
                continue
            dest = os.path.join(source_dir, *rel.split("/"))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "wb") as fh:
                fh.write(data)
            seen[rel] = sha
            owner_map[rel] = seat
            written.append({"path": rel, "seat": seat, "sha256": sha,
                            "bytes": len(data),
                            "encoding": f.get("encoding") or "utf-8"})
    aggregation_doc = {
        "aggregation": dispatch.get("aggregation"),
        "augmentation": augmentation_info,
        "proseApproved": 0,
    }
    agg_rel = "operator-aggregation.json"
    with open(os.path.join(source_dir, agg_rel), "w", encoding="utf-8") as fh:
        json.dump(aggregation_doc, fh, indent=2, sort_keys=True)
        fh.write("\n")
    owner_map[agg_rel] = "Operator"
    with open(os.path.join(source_dir, agg_rel), "rb") as fh:
        agg_bytes = fh.read()
    written.append({"path": agg_rel, "seat": "Operator",
                    "sha256": hashlib.sha256(agg_bytes).hexdigest(),
                    "bytes": len(agg_bytes)})
    return source_dir, written, owner_map, conflicts


def _dispatch_project(ctx: AppContext, pid: str, body: dict[str, Any]) -> dict[str, Any]:
    """POST dispatch: Assistant augmentation -> approve if needed ->
    Operator dispatch_team (all 15 builders) -> artifacts to a source
    dir -> bundle. Missing provider config is BLOCKED naming the exact
    fields, before any task is queued; never queued-only fake success."""
    project = ctx.db.get_project(pid)
    if project["status"] in ("cancelled", "delivered"):
        raise InvalidError(f"cannot dispatch in status {project['status']}")
    if not ctx.router_injected:
        missing = missing_provider_fields(ctx.config)
        if missing:
            raise BlockedError(
                "missing provider config: " + ", ".join(missing),
                field=missing[0], missing=missing)
    # Server-side demo cap (5 dispatches/UTC day), reserved before any
    # brain/team work so a refused demo dispatch spends nothing.
    # Licensed dispatch is uncapped. Config/provider refusal above
    # happens first and does not consume a demo slot.
    rounds = body.get("rounds")
    if rounds is not None and (not isinstance(rounds, list)
                               or not (1 <= len(rounds) <= 12)):
        raise InvalidError("rounds must be a list of 1..12 round objects",
                           {"field": "rounds"})
    plan = body.get("plan")
    if plan is not None and rounds:
        raise InvalidError("send either rounds or a plan, not both",
                           {"field": "plan"})
    if plan is not None and (not isinstance(plan, dict)
                             or plan.get("project_id") != pid):
        raise InvalidError("plan.project_id must match this project",
                           {"field": "plan.project_id"})
    demo_cap = None
    if plan is None:
        for _ in range(len(rounds) if rounds else 1):
            demo_cap = ctx.license.reserve_demo_dispatch(pid)
    # Plan mode reserves demo dispatches per author wave inside
    # dispatch_plan (wave_gate below), so waves cannot bypass the
    # 5/day demo cap and unused waves are never charged. Validate
    # first so an invalid plan spends no augmentation/demo slot;
    # dispatch_plan revalidates deterministically before dispatch.
    if plan is not None:
        _refs = {e["ref"] for e in ctx.db.list_blob_registry()}
        _refs.update(e["ref"] for e in ctx.blob_registry.entries())
        validate_plan(plan, registry_refs=_refs)
    augmentation = _assistant_augmentation(ctx, project)
    ctx.dispatcher.augment(
        pid,
        lambda intent, project_id=None: {
            "augmented_spec": augmentation["augmented_spec"],
            "unknowns": augmentation["unknowns"],
        },
        actor="Assistant")
    ctx.dispatcher.approve_intent(pid)
    objective = body.get("objective") or (
        f"{project['director_intent']}\nAugmented spec: "
        + json.dumps(augmentation["augmented_spec"], sort_keys=True)[:4000])
    shared_path = ((ctx.config.get("l43") or {}).get("shared_state_path")
                   if isinstance(ctx.config.get("l43"), dict) else None)
    if plan is not None:
        registry_refs = {e["ref"] for e in ctx.db.list_blob_registry()}
        registry_refs.update(e["ref"]
                             for e in ctx.blob_registry.entries())

        def _resolve_asset(ref, asset):
            data = ctx.blob_registry.resolve(ref, path=asset["path"])
            entry = ctx.blob_registry.get(ref) or {}
            return {"sha256": hashlib.sha256(data).hexdigest(),
                    "bytes": len(data),
                    "media_type": entry.get("media_type"),
                    "source": entry.get("source")
                    or asset.get("source"),
                    "ref": ref}

        def _wave_gate(wave):
            nonlocal demo_cap
            demo_cap = ctx.license.reserve_demo_dispatch(pid)

        dispatch = ctx.dispatcher.dispatch_plan(
            pid, plan, ctx.router, actor="Operator",
            registry_refs=registry_refs,
            asset_resolver=_resolve_asset,
            shared_state_path=shared_path, wave_gate=_wave_gate)
    elif rounds:
        dispatch = ctx.dispatcher.dispatch_rounds(
            pid, rounds, ctx.router, actor="Operator",
            shared_state_path=shared_path)
    else:
        dispatch = ctx.dispatcher.dispatch_team(
            pid, str(objective), ctx.router, actor="Operator",
            seats=builder_seats(), shared_state_path=shared_path)
    source_dir, written, owner_map, conflicts = _write_artifacts_source(
        ctx, pid, dispatch, augmentation["info"],
        plan_mode=plan is not None)
    if plan is not None:
        conflicts = list(dispatch.get("conflicts") or []) + conflicts
    created = ctx.bundles.create_bundle(
        pid, None, "Operator", "Assistant", source_dir, owner_map=owner_map)
    # bundle_ready means the whole team landed: a partial aggregation
    # (e.g. 2/15 accepted) keeps its bundle for inspection/repair but
    # the project stays in repair, never bundle_ready.
    aggregation = dispatch.get("aggregation") or {}
    if rounds or plan is not None:
        complete = bool(dispatch.get("complete")) and \
            bool(dispatch.get("is_full_team_dispatch")) and \
            not conflicts
    else:
        complete = bool(aggregation.get("complete")) and \
            aggregation.get("accepted_count") == len(builder_seats()) and \
            aggregation.get("total") == len(builder_seats())
    fresh = ctx.db.get_project(pid)
    updated = ctx.db.update_project(
        pid, fresh["revision"],
        status="bundle_ready" if complete else "repair")
    bundle = {"bundle_id": created["bundle_id"], "manifest": created["manifest"],
              "delivery": created["delivery"], "source_dir": source_dir,
              "written_files": written, "conflicts": conflicts,
              "complete": complete,
              "accepted_fraction": aggregation.get("accepted_fraction"),
              "incomplete_seats": aggregation.get("incomplete_seats", [])}
    return {"project": updated, "augmentation": augmentation["info"],
            "dispatch": dispatch, "bundle": bundle, "demo_cap": demo_cap,
            "license": ctx.license.state()}


ROUTE_RE = re.compile(r"^/api/projects/([^/]+)(?:/([^/]+))?$")
TASK_RE = re.compile(r"^/api/tasks/([^/]+)(?:/([^/]+))?$")
DEC_RE = re.compile(r"^/api/decisions/([^/]+)/(approve|deny)$")
BUNDLE_RE = re.compile(r"^/api/bundles/([^/]+)(?:/([^/]+))?$")
GATE_RE = re.compile(r"^/api/gates/([^/]+)(?:/([^/]+))?$")
AGENTFS_RE = re.compile(r"^/api/agentfs/([^/]+)(?:/files)?$")


def make_handler(ctx: AppContext):
    class Handler(BaseHTTPRequestHandler):
        server_version = "iDIRECTOR/1.0"

        def log_message(self, fmt: str, *args: Any) -> None:
            pass

        def _send_json(self, status: int, payload: dict[str, Any]) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)

        def _ok(self, data: Any, status: int = 200) -> None:
            self._send_json(status, {"ok": True, "data": data, "error": None})

        def _err(self, e: IDirectorError) -> None:
            self._send_json(e.http_status, e.to_dict())

        def _send_file(self, path: str, content_type: str) -> None:
            if not os.path.exists(path) or not os.path.isfile(path):
                self._send_json(404, {"ok": False, "error": {"code": "not_found", "message": "file not found"}})
                return
            with open(path, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _raw_body(self) -> bytes:
            if getattr(self, "_raw_cache", None) is None:
                try:
                    length = int(self.headers.get("Content-Length", "0") or 0)
                except (TypeError, ValueError):
                    raise InvalidError("That request could not be read, so nothing was charged or changed. Refresh the page and try again.")
                if length < 0 or length > 10 * 1024 * 1024:
                    raise InvalidError("That request was too large to read safely, so nothing was charged or changed.")
                self._raw_cache = self.rfile.read(length) if length else b""
            return self._raw_cache

        def _body(self) -> dict[str, Any]:
            raw = self._raw_body()
            if not raw:
                return {}
            try:
                parsed = json.loads(raw.decode("utf-8"))
            except Exception:
                raise InvalidError("That request could not be read, so nothing was charged or changed. Refresh the page and try again.")
            if not isinstance(parsed, dict):
                raise InvalidError("That request could not be read, so nothing was charged or changed. Refresh the page and try again.")
            return parsed

        def _token(self) -> str | None:
            auth = self.headers.get("Authorization", "")
            return auth[7:].strip() if auth.lower().startswith("bearer ") else None

        def _require_auth(self, csrf: bool = False) -> None:
            if csrf:
                ctx.auth.require_csrf(self._token(), self.headers.get("X-CSRF-Token"))
            else:
                ctx.auth.require(self._token())

        def _send_bytes(self, data: bytes, content_type: str, filename: str,
                        extra: dict[str, str] | None = None) -> None:
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            try:
                self._handle_get()
            except IDirectorError as e:
                self._err(e)
            except Exception as e:
                self._send_json(500, {"ok": False, "error": {"code": "server_error", "message": "Something stopped that step inside iDIRECTOR. Nothing was charged or lost — try again in a moment."}})

        def do_POST(self) -> None:
            try:
                self._handle_post()
            except IDirectorError as e:
                self._err(e)
            except Exception as e:
                self._send_json(500, {"ok": False, "error": {"code": "server_error", "message": "Something stopped that step inside iDIRECTOR. Nothing was charged or lost — try again in a moment."}})

        def do_PUT(self) -> None:
            try:
                self._handle_put()
            except IDirectorError as e:
                self._err(e)
            except Exception as e:
                self._send_json(500, {"ok": False, "error": {"code": "server_error", "message": "Something stopped that step inside iDIRECTOR. Nothing was charged or lost — try again in a moment."}})

        # ---- static ----
        def _serve_static(self, path: str) -> bool:
            if path == "/" or path == "":
                path = "/web/index.html"
            if not path.startswith("/web/"):
                return False
            rel = path[len("/web/"):]
            if ".." in rel.split("/") or rel.startswith("/"):
                raise UnsafeError("unsafe static path")
            full = os.path.join(ctx.web_root, rel)
            if not os.path.isfile(full):
                return False
            ext = os.path.splitext(rel)[1].lower()
            ct = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                  ".js": "application/javascript; charset=utf-8", ".json": "application/json",
                  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg"}.get(ext, "application/octet-stream")
            self._send_file(full, ct)
            return True

        # ---- GET ----
        def _handle_get(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            if self._serve_static(path):
                return
            if path == "/api/health":
                checkout_open = ctx.checkout is not None
                self._ok({
                    "status": "ok", "schema_version": "1.0",
                    "backend": "answering",
                    "checkout_open": checkout_open,
                    "message": ("The studio backend is answering and checkout is open."
                                if checkout_open else
                                "The studio backend is answering, but checkout is not open yet — its configuration is not filled inside iDIRECTOR. Nothing is charged."),
                })
                return
            self._require_auth()  # every other /api GET needs a Director session
            if path == "/api/state":
                self._ok({
                    "projects": ctx.db.list_projects(),
                    "tasks": ctx.db.list_tasks(),
                    "decisions": ctx.db.list_decisions(),
                    "reviews": ctx.db.list_reviews(),
                    "license": ctx.license.state(),
                    "providers_configured": providers_configured(ctx.config) if ctx.config else False,
                })
                return
            m = ROUTE_RE.match(path)
            if m:
                pid, sub = m.group(1), m.group(2)
                if sub is None:
                    self._ok(ctx.db.get_project(pid))
                    return
            if path == "/api/tasks":
                self._ok(ctx.db.list_tasks())
                return
            if path == "/api/decisions":
                self._ok(ctx.db.list_decisions())
                return
            if path == "/api/reviews":
                self._ok(ctx.db.list_reviews())
                return
            if path == "/api/memory":
                self._ok({"documents": ctx.memory.list_documents()})
                return
            m = AGENTFS_RE.match(path)
            if m:
                seat = unquote(m.group(1))
                self._ok({"seat": seat, "files": ctx.agentfs.list_files(seat)})
                return
            m = BUNDLE_RE.match(path)
            if m:
                bid, sub = m.group(1), m.group(2)
                if sub is None:
                    self._ok(ctx.bundles.get_bundle(bid))
                    return
                if sub == "download":
                    data, delivery, _m = ctx.bundles.download_bytes(bid)
                    import hashlib as _h
                    self._send_bytes(data, "application/zip", f"{bid}.zip",
                                     {"X-Bundle-Sha256": _h.sha256(data).hexdigest(),
                                      "X-Bundle-Fingerprint": delivery["fingerprint"]})
                    return
                if sub == "open":
                    self._ok(ctx.bundles.open_bundle(bid, ctx.open_root))
                    return
            m = GATE_RE.match(path)
            if m:
                gate, sub = m.group(1), m.group(2)
                self._ok(ctx.gates.get_gate(gate))
                return
            if path == "/api/license":
                self._ok(ctx.license.state())
                return
            if path == "/api/slots/status":
                self._ok(ctx.slot_status())
                return
            if path == "/api/events":
                self._ok(ctx.events.list())
                return
            self._send_json(404, {"ok": False, "error": {"code": "not_found", "message": "That was not found. Check it and try again."}})

        # ---- POST ----
        def _handle_post(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            if path == "/api/auth/session":
                if not ctx.director_bootstrap_code:
                    raise BlockedError("director bootstrap not configured", field="IDIRECTOR_DIRECTOR_BOOTSTRAP")
                given = self.headers.get("X-Director-Bootstrap", "")
                if not hmac.compare_digest(given, ctx.director_bootstrap_code):
                    raise UnsafeError("invalid Director bootstrap code", {"field": "X-Director-Bootstrap"})
                self._ok(ctx.auth.create_session_with_csrf(), status=201)
                return
            if path in ("/api/checkout", "/api/checkout/sessions"):
                body = self._body()
                # Validation first: empty/invalid email gets the plain
                # verdict even when checkout config is absent.
                validate_checkout_request(
                    body.get("email"),
                    body.get("idempotency_key") or self.headers.get("Idempotency-Key"))
                if ctx.checkout is None:
                    _missing = list(ctx.checkout_missing_labels
                                    or [ctx.checkout_blocked_reason])
                    raise BlockedError(
                        "Checkout is not open yet — it is not configured inside iDIRECTOR yet. Nothing was charged.",
                        field=ctx.checkout_blocked_reason, missing=_missing)
                self._ok(ctx.checkout.create_session(
                    body.get("email"), body.get("idempotency_key") or self.headers.get("Idempotency-Key")), status=201)
                return
            if path in ("/api/checkout/webhook", "/api/stripe/webhook", "/api/webhooks/stripe"):
                if ctx.checkout is None:
                    _missing = list(ctx.checkout_missing_labels
                                    or [ctx.checkout_blocked_reason])
                    raise BlockedError(
                        "Checkout is not open yet — it is not configured inside iDIRECTOR yet. Nothing was charged.",
                        field=ctx.checkout_blocked_reason, missing=_missing)
                sig = self.headers.get("Stripe-Signature") or self.headers.get("X-Stub-Signature")
                self._ok(ctx.checkout.handle_webhook(self._raw_body(), sig))
                return
            self._require_auth(csrf=True)  # all remaining POSTs mutate: session + CSRF
            body = self._body()
            if path == "/api/bundles":
                for f in ("project_id", "source_dir"):
                    if not body.get(f):
                        raise InvalidError(f"{f} required", {"field": f})
                created = ctx.bundles.create_bundle(
                    body["project_id"], body.get("task_id"),
                    body.get("author_seat", "Director"), body.get("verifier", "Director"),
                    body["source_dir"], owner_map=body.get("owner_map"))
                self._ok({"bundle_id": created["bundle_id"], "manifest": created["manifest"],
                          "delivery": created["delivery"]}, status=201)
                return
            if path == "/api/promotion/transition":
                self._ok(ctx.promotion.transition(body.get("target"), body.get("billy_fingerprint")))
                return
            m = BUNDLE_RE.match(path)
            if m and m.group(2) == "open":
                self._ok(ctx.bundles.open_bundle(m.group(1), ctx.open_root))
                return
            if path == "/api/projects":
                title = body.get("title")
                intent = body.get("director_intent")
                if not title:
                    raise InvalidError("title required", {"field": "title"})
                if not intent:
                    raise InvalidError("director_intent required", {"field": "director_intent"})
                p = ctx.dispatcher.create_project(title, intent)
                self._ok(p, status=201)
                return
            m = ROUTE_RE.match(path)
            if m:
                pid, sub = m.group(1), m.group(2)
                if sub == "augment":
                    p = ctx.db.get_project(pid)
                    result = augment_intent(p["director_intent"], memory_pack_fn=ctx.memory.pack, project_id=pid)
                    updated = ctx.db.update_project(
                        pid, p["revision"],
                        augmented_spec=result["augmented_spec"],
                        unknowns=result["unknowns"],
                        status="augmented",
                    )
                    self._ok(updated)
                    return
                if sub == "approve-intent":
                    self._ok(ctx.dispatcher.approve_intent(pid))
                    return
                if sub == "dispatch":
                    self._ok(_dispatch_project(ctx, pid, body))
                    return
            m = TASK_RE.match(path)
            if m:
                tid, sub = m.group(1), m.group(2)
                if sub == "heartbeat":
                    lease = body.get("lease_id")
                    if not lease:
                        raise InvalidError("lease_id required", {"field": "lease_id"})
                    self._ok(ctx.dispatcher.heartbeat(tid, lease))
                    return
                if sub == "complete":
                    lease = body.get("lease_id")
                    if not lease:
                        raise InvalidError("lease_id required", {"field": "lease_id"})
                    self._ok(ctx.dispatcher.complete(tid, lease, body.get("output")))
                    return
            m = DEC_RE.match(path)
            if m:
                did, action = m.group(1), m.group(2)
                if action == "approve":
                    self._ok(ctx.decisions.approve(did))
                    return
                if action == "deny":
                    self._ok(ctx.decisions.deny(did))
                    return
            if path == "/api/memory/pack":
                query = body.get("query")
                if not query:
                    raise InvalidError("query required", {"field": "query"})
                budget = body.get("budget")
                self._ok(ctx.memory.pack(query, budget=budget))
                return
            m = GATE_RE.match(path)
            if m:
                gate, sub = m.group(1), m.group(2)
                if sub == "run":
                    if ctx.config is None:
                        raise BlockedError("config missing", field="config")
                    if gate == "regression":
                        self._ok(ctx.gates.run_regression(ctx.config))
                        return
                    if gate == "l43":
                        self._ok(ctx.gates.run_l43(ctx.config))
                        return
                    if gate == "buy8":
                        self._ok(ctx.gates.run_buy8(ctx.config))
                        return
                    if gate == "gate3":
                        self._ok(ctx.gates.run_gate3(ctx.config))
                        return
                    if gate == "gemini_fallback":
                        self._ok(ctx.gates.run_gemini_fallback(ctx.config))
                        return
                    if gate == "golden_parity":
                        self._ok(ctx.gates.run_golden_parity(ctx.config))
                        return
                    if gate == "gate4":
                        self._ok(ctx.gates.run_gate4_packet(ctx.config))
                        return
                    raise InvalidError(f"unknown gate: {gate}")
            if path == "/api/license/activate":
                key = body.get("key")
                if not key:
                    raise InvalidError("key required", {"field": "key"})
                self._ok(ctx.license.activate(key))
                return
            self._send_json(404, {"ok": False, "error": {"code": "not_found", "message": "That was not found. Check it and try again."}})

        # ---- PUT ----
        def _handle_put(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            self._require_auth(csrf=True)
            body = self._body()
            if path == "/api/memory":
                title = body.get("title")
                content = body.get("content")
                if not title or content is None:
                    raise InvalidError("title and content required")
                self._ok(ctx.memory.add_document(title, content, body.get("provenance")))
                return
            m = AGENTFS_RE.match(path)
            if m:
                seat = unquote(m.group(1))
                files = body.get("files")
                if not isinstance(files, list):
                    raise InvalidError("files must be a list", {"field": "files"})
                owner = body.get("owner", seat)
                for f in files:
                    if not isinstance(f, dict) or "path" not in f or "content" not in f:
                        raise InvalidError("Each file needs a path and its content, so nothing was written. Check the list and try again.")
                out = []
                for f in files:
                    out.append(ctx.agentfs.put_file(seat, f["path"], f["content"], owner=owner))
                self._ok({"seat": seat, "files": out})
                return
            self._send_json(404, {"ok": False, "error": {"code": "not_found", "message": "That was not found. Check it and try again."}})

    return Handler


def make_server(ctx: AppContext, host: str = "127.0.0.1", port: int = 8000) -> ThreadingHTTPServer:
    handler = make_handler(ctx)
    return ThreadingHTTPServer((host, port), handler)


def serve(ctx: AppContext, host: str = "127.0.0.1", port: int = 8000) -> None:
    httpd = make_server(ctx, host, port)
    try:
        httpd.serve_forever()
    finally:
        httpd.server_close()
