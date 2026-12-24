"""Golden behavior-parity matrix (bench label only, staging).

The candidate is a replacement tree vs production f0478be (common
README only, identical 0), so parity is judged on BEHAVIOR, not bytes:
Billy direction Dec 16-17, Studio golden frozen, never overwritten.
This module runs automated candidate-side checks for each golden
behavior and emits rows: behavior, golden/production behavior source,
candidate behavior, result pass/fail/blocked, exact gap if not pass.

Bench honesty: fixture routers/secrets here are bench fixtures, never
live-team, own-slot, or buyer proof. GOLD-05 (Director allowed-
differences decision record) and GOLD-06 (golden verdict) stay
BLOCKED rows: this module never invents a Director decision.
Production/golden trees are never read or written by these checks.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import tempfile
import zipfile
from pathlib import Path
from typing import Any, Callable

BASE_FINGERPRINT = (
    "88b9ddcc0a9ac002be400404ae242c21c6ec969512348f0b9584bfa4eea961d2")
EVIDENCE_LABEL = "bench"
APP_ROOT = Path(__file__).resolve().parent.parent
WEB_ROOT = APP_ROOT / "web"
_FORBIDDEN_ROUTER = "Token" + "Router"  # literal kept out of the tree


def tree_fingerprint(root: Path = APP_ROOT) -> tuple[int, str]:
    """Sorted relpath + NUL + sha256hex(file) + LF, __pycache__ excluded
    (same algorithm that minted the base fingerprint)."""
    files = sorted(
        p.relative_to(root).as_posix()
        for p in root.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts
        and ".git" not in p.parts
        and p.suffix != ".pyc")
    h = hashlib.sha256()
    for rel in files:
        fh = hashlib.sha256((root / rel).read_bytes()).hexdigest()
        h.update(rel.encode() + b"\x00" + fh.encode() + b"\n")
    return len(files), h.hexdigest()


class _FixtureRouter:
    """Bench fixture brain: structured artifact / structured review.
    Labelled fixture in every result; never live proof."""

    def __init__(self, verdict: str = "accepted") -> None:
        self.verdict = verdict
        self.calls: list[str] = []

    def route(self, seat: str, prompt: str, system: str = "") -> dict[str, Any]:
        self.calls.append(seat)
        if prompt.startswith("Review this artifact"):
            content = json.dumps({
                "verdict": self.verdict,
                "checks": [{"name": "fixture", "passed": self.verdict == "accepted"}],
                "reasons": [] if self.verdict == "accepted" else ["fixture reject"]})
        else:
            content = json.dumps({
                "artifact": f"{seat.lower()}.txt",
                "files": [{"path": f"{seat.lower()}.txt",
                           "content": f"{seat} fixture contribution"}],
                "checks": ["fixture"], "summary": "fixture contribution"})
        return {"content": content, "provider": "fixture",
                "provider_name": "fixture", "model": "fixture-model",
                "primary_model": "fixture-model",
                "secondary_model": "fixture-model",
                "fallback_used": False, "fallback_reason": None,
                "latency_ms": 0, "evidence_label": "fixture"}


def _world(tmp: str):
    from .db import Database
    from .events import EventLog
    from .dispatch import Dispatcher
    from .decisions import DecisionService
    from .license import LicenseService
    from .bundles import BundleService
    from .memory import MemoryService
    db = Database(os.path.join(tmp, "parity.db"))
    events = EventLog(db)
    lic = LicenseService(db, events, secret="bench-fixture-secret")
    bundles_root = os.path.join(tmp, "bundles")
    os.makedirs(bundles_root, exist_ok=True)
    return {
        "db": db, "events": events, "dispatcher": Dispatcher(db, events),
        "decisions": DecisionService(db, events), "license": lic,
        "bundles": BundleService(db, events, bundles_root, lic),
        "memory": MemoryService(db), "tmp": tmp,
    }


def _project(w) -> dict[str, Any]:
    from .augmentation import augment_intent
    d = w["dispatcher"]
    p = d.create_project("Parity", "Build a note keeper app")
    d.augment(p["id"], lambda intent, project_id=None: augment_intent(intent))
    d.approve_intent(p["id"])
    return p


def _expect_raises(fn: Callable[[], Any], kinds: tuple) -> str:
    try:
        fn()
    except kinds as e:  # type: ignore[misc]
        return str(e)
    raise AssertionError(f"expected {kinds} refusal, call succeeded")


# ---- checks: each returns (candidate_behavior, detail) or raises ----

def check_role_chain(w):
    from .errors import InvalidError
    d = w["dispatcher"]
    _expect_raises(lambda: d.create_project("T", "I", actor="Operator"),
                   (InvalidError,))
    p = d.create_project("T", "Build a thing")
    _expect_raises(lambda: d.augment(
        p["id"], lambda i, project_id=None: {"augmented_spec": {}, "unknowns": []},
        actor="Operator"), (InvalidError,))
    d.augment(p["id"], lambda i, project_id=None: {"augmented_spec": {}, "unknowns": []})
    _expect_raises(lambda: d.approve_intent(p["id"], actor="Assistant"),
                   (InvalidError,))
    d.approve_intent(p["id"])
    _expect_raises(lambda: d.create_task(p["id"], "t", "build", "Elias", "Clara",
                                         actor="Director"), (InvalidError,))
    _expect_raises(lambda: d.dispatch_team(p["id"], "x", _FixtureRouter(),
                                           actor="Assistant"), (InvalidError,))
    return ("Director creates/approves, Assistant augments, Operator "
            "tasks/dispatches; every wrong-role call refused",
            {"project_status": w["db"].get_project(p["id"])["status"]})


def check_augmentation(w):
    from .augmentation import augment_intent
    w["memory"].add_document("Bundle notes", "bundle zip manifest sha256 verify")
    out = augment_intent("Build an API app with a key and test it",
                         memory_pack_fn=w["memory"].pack)
    kinds = {u["kind"] for u in out["unknowns"]}
    assert {"endpoint", "key", "test_definition"} <= kinds, kinds
    spec = out["augmented_spec"]
    assert spec["goal"] and spec["acceptance_draft"], spec
    assert "memory_context" in spec, "memory pack not wired into augmentation"
    return ("plain intent -> goal/scope/deliverables/acceptance draft, "
            "endpoint/key/test unknowns explicit, memory_context attached",
            {"unknown_kinds": sorted(kinds)})


def check_dispatch_15(w):
    from .teams import builder_seats, roster
    p = _project(w)
    router = _FixtureRouter()
    out = w["dispatcher"].dispatch_team(p["id"], "build the fixture app", router)
    seats = builder_seats()
    assert out["seats"] == seats and len(seats) == 15, out["seats"]
    assert [r["name"] for r in roster()] == seats
    assert all(r["verdict"] == "accepted" for r in out["results"])
    assert all(r["verifier"] != r["seat"] for r in out["results"])
    assert out["proseApproved"] == 0
    assert out["aggregation"]["actor"] == "Operator"
    assert out["aggregation"]["accepted_count"] == 15
    assert out["evidence_label"] == "fixture", out["evidence_label"]
    contracts = [e for e in w["db"].list_events()
                 if e["type"] == "team.contract"]
    assert len(contracts) == 15, len(contracts)
    return ("Operator dispatched all 15 roster builders (bench fixture "
            "brain), distinct cyclic verifiers, 15 contract events, "
            "Operator aggregation 15/15, proseApproved 0, label fixture",
            {"seats": seats, "ledger_rows": len(out["ledger"])})


def check_dispatch_seat_guards(w):
    from .errors import InvalidError
    p = _project(w)
    d = w["dispatcher"]
    for bad in (["Director", "Elias"], ["Assistant", "Elias"],
                ["Operator", "Elias"], ["Elias", "Elias"], ["Nobody", "Elias"]):
        _expect_raises(lambda bad=bad: d.dispatch_team(
            p["id"], "x", _FixtureRouter(), seats=bad), (InvalidError,))
    return ("Director/Assistant/Operator/duplicate/unknown seats refused "
            "as builders before any task is created", {})


def check_contracts(w):
    from .contracts import build_contract, reject_prose_only
    from .errors import InvalidError
    from .teams import require_owner_verifier
    c = build_contract("dispatch", "p1", "Operator", "Elias", "Elias",
                       "Clara", "plain view", {"objective": "x"}, "c-1",
                       acceptance=["done"], evidence_required=["tests"])
    assert c["owner"] != c["verifier"]
    _expect_raises(lambda: require_owner_verifier("Elias", "Elias"),
                   (InvalidError,))
    _expect_raises(lambda: require_owner_verifier("Director", "Clara"),
                   (InvalidError,))
    _expect_raises(lambda: reject_prose_only([], "here is the code"),
                   (InvalidError,))
    _expect_raises(lambda: reject_prose_only(
        [{"path": "a.txt", "bytes": 0, "sha256": "0" * 64,
          "owner": "Elias", "status": "owned", "authorship": "Elias"}]),
        (InvalidError,))
    return ("contract envelope validated; owner!=verifier; Director never "
            "owner/verifier; prose-only and empty-file deliveries rejected", {})


def check_reviews_prose(w):
    from .reviews import parse_structured_review, ReviewService
    from .errors import InvalidError
    prose = parse_structured_review("Looks great, approved!")
    assert prose["verdict"] == "rejected" and prose["proseApproved"] == 0
    contra = parse_structured_review(json.dumps({
        "verdict": "accepted",
        "checks": [{"name": "x", "passed": False}], "reasons": []}))
    assert contra["verdict"] == "rejected", contra
    nochecks = parse_structured_review(
        json.dumps({"verdict": "accepted", "checks": [], "reasons": []}),
        require_checks=True)
    assert nochecks["verdict"] == "rejected", nochecks
    ok = parse_structured_review(json.dumps({
        "verdict": "accepted",
        "checks": [{"name": "x", "passed": True}], "reasons": []}),
        require_checks=True)
    assert ok["verdict"] == "accepted" and ok["proseApproved"] == 0
    svc = ReviewService(w["db"], w["events"])
    _expect_raises(lambda: svc.submit_review("Devon", "Works", 0, 0),
                   (InvalidError,))
    return ("prose review rejected, accepted-with-failed-check rejected, "
            "accepted-without-checks rejected under contract, structured "
            "accepted passes, Works on 0/0 refused, proseApproved always 0", {})


def check_aggregation_refusal(w):
    from .dispatch import AggregationRefusedError
    p = _project(w)
    msg = _expect_raises(lambda: w["dispatcher"].dispatch_team(
        p["id"], "build", _FixtureRouter(verdict="rejected"),
        seats=["Elias", "Clara"]), (AggregationRefusedError,))
    assert "fewer than 2 accepted" in msg, msg
    return ("Operator aggregation refuses below 2 accepted with named "
            "error; rejected prose never counts", {"error": msg})


def check_decisions_chair(w):
    from .errors import InvalidError
    svc = w["decisions"]
    d1 = svc.enqueue("Ship?", "chair evidence")
    assert svc.list_pending()[0]["id"] == d1["id"]
    for actor in ("Elias", "Assistant", "Operator"):
        _expect_raises(lambda actor=actor: svc.approve(d1["id"], actor=actor),
                       (InvalidError,))
        _expect_raises(lambda actor=actor: svc.deny(d1["id"], actor=actor),
                       (InvalidError,))
    approved = svc.approve(d1["id"])  # Director default
    assert approved["status"] == "approved"
    assert approved["decided_by"] == "Director"
    _expect_raises(lambda: svc.approve(d1["id"]), (InvalidError,))
    d2 = svc.enqueue("Other?", "x")
    assert svc.deny(d2["id"])["status"] == "denied"
    assert svc.list_pending() == []
    return ("pending queue; builder/Assistant/Operator approve+deny refused; "
            "Director approve/deny recorded with decided_by; re-decide refused",
            {})


def check_decisions_surface(w):
    index = (WEB_ROOT / "index.html").read_text()
    views = (WEB_ROOT / "js" / "views.js").read_text()
    api = (WEB_ROOT / "js" / "api.js").read_text()
    comps = (WEB_ROOT / "js" / "components.js").read_text()
    for needle in ('id="tab-decisions"', 'id="tpl-decisions"',
                   'id="decisions-list"', 'id="decisions-badge"'):
        assert needle in index, needle
    assert "decisions: renderDecisions" in views
    assert '"/api/decisions"' in api and "/approve" in api and "/deny" in api
    assert "approveDecision(d.id)" in comps and "denyDecision(d.id)" in comps
    return ("Decisions tab/template/list/badge, renderDecisions, "
            "GET /api/decisions + approve/deny endpoints, chair buttons wired",
            {})


def check_persistence_restart(w):
    from .db import Database
    from .events import EventLog
    from .license import LicenseService
    from .memory import MemoryService
    p = _project(w)
    d = w["decisions"].enqueue("Persist?", "x")
    w["memory"].add_document("Keep", "restart persistence bundle")
    for _ in range(5):
        w["license"].reserve_demo_dispatch(p["id"])
    path = os.path.join(w["tmp"], "parity.db")
    w["db"].close()
    db2 = Database(path)
    try:
        assert db2.get_project(p["id"])["status"] == "intent_approved"
        assert db2.get_decision(d["id"])["status"] == "pending"
        lic2 = LicenseService(db2, EventLog(db2), secret="bench-fixture-secret")
        cap = lic2.demo_cap_status()
        assert cap["used_today"] == 5 and cap["remaining"] == 0, cap
        packed = MemoryService(db2).pack("restart persistence")
        assert packed["items"], packed
    finally:
        db2.close()
        w["db"] = Database(path)  # keep world usable for later checks
    return ("project, pending decision, memory document and demo-cap "
            "count (5/5) all survive DB close/reopen (restart)", {})


def _source(w, name="src", index=True):
    src = os.path.join(w["tmp"], name)
    os.makedirs(src, exist_ok=True)
    if index:
        Path(src, "index.html").write_text("<h1>fixture app</h1>\n")
    Path(src, "main.txt").write_text("fixture bytes\n")
    return src


def _licensed_bundle(w):
    b = w["bundles"].create_bundle("p1", None, "Operator", "Assistant",
                                   _source(w))
    w["license"].activate(w["license"].issue_key("parity"))
    return b


def check_bundle_download_open(w):
    b = _licensed_bundle(w)
    data, delivery, manifest = w["bundles"].download_bytes(b["bundle_id"])
    assert delivery["fingerprint"] == manifest["fingerprint"]
    with zipfile.ZipFile(__import__("io").BytesIO(data)) as zf:
        names = sorted(zf.namelist())
    assert names == ["index.html", "main.txt", "manifest.json"], names
    opened = w["bundles"].open_bundle(b["bundle_id"],
                                      os.path.join(w["tmp"], "open"))
    try:
        assert opened["run"]["ran"] is True, opened
        assert opened["run"]["http_status"] == 200, opened
    finally:
        w["bundles"].close_open(b["bundle_id"])
    return ("licensed Download returns exact ZIP (index+main+manifest, "
            "fingerprint-bound); Open extracts and serves HTTP 200",
            {"zip_bytes": len(data), "run_mode": opened["run"]["mode"]})


def check_bundle_tamper(w):
    from .errors import InvalidError
    b = _licensed_bundle(w)
    zip_path = os.path.join(w["tmp"], "bundles", b["bundle_id"], "bundle.zip")
    with zipfile.ZipFile(zip_path, "a") as zf:
        zf.writestr("evil.txt", "tampered")
    _expect_raises(lambda: w["bundles"].download_bytes(b["bundle_id"]),
                   (InvalidError,))
    _expect_raises(lambda: w["bundles"].open_bundle(
        b["bundle_id"], os.path.join(w["tmp"], "open2")), (InvalidError,))
    return ("tampered ZIP (extra member) rejected on both Download and "
            "Open before extract/serve", {})


def check_rollback(w):
    from .rollback import RollbackService
    from .errors import BlockedError
    staging = os.path.join(w["tmp"], "staging")
    os.makedirs(os.path.join(staging, "sub"))
    Path(staging, "a.txt").write_text("v1\n")
    Path(staging, "sub", "b.txt").write_text("v1\n")
    svc = RollbackService(w["db"], w["events"])
    backups = os.path.join(w["tmp"], "backups")
    rec = svc.snapshot(staging, "parity", backups)
    Path(staging, "a.txt").write_text("v2\n")
    Path(staging, "added.txt").write_text("new\n")
    out = svc.restore(rec["id"], backups)
    assert out["restored"] is True and out["files"] == 2
    assert Path(staging, "a.txt").read_text() == "v1\n"
    assert not os.path.exists(os.path.join(staging, "added.txt"))
    # Corrupt backup must fail closed before touching staging.
    rec2 = svc.snapshot(staging, "parity2", backups)
    Path(backups, rec2["id"], "a.txt").write_text("corrupt\n")
    Path(staging, "a.txt").write_text("keep-me\n")
    _expect_raises(lambda: svc.restore(rec2["id"], backups), (BlockedError,))
    assert Path(staging, "a.txt").read_text() == "keep-me\n"
    return ("snapshot/restore exact tree (changed file reverted, added "
            "file removed, SHA-verified); corrupt backup refused before "
            "staging is touched", {})


def check_license_demo_cap(w):
    from .errors import BlockedError
    lic = w["license"]
    st = lic.state()
    assert st["demo"] is True and st["demo_watermark"] is True
    assert st["watermark_label"] == "Demo preview"
    assert st["director_label"] == "Director"
    assert st["price_labels_present"] is False
    for i in range(5):
        r = lic.reserve_demo_dispatch("p1")
        assert r["counted"] is True and r["used_today"] == i + 1
    msg = _expect_raises(lambda: lic.reserve_demo_dispatch("p1"),
                         (BlockedError,))
    assert "demo limit reached" in msg
    lic.activate(lic.issue_key("parity"))
    r = lic.reserve_demo_dispatch("p1")
    assert r["demo"] is False and r["counted"] is False
    assert lic.state()["demo_watermark"] is False
    return ("demo watermarked, server cap 5/day, 6th refused before work, "
            "licensed uncapped and unwatermarked, generic Director label", {})


def check_license_gates(w):
    from .errors import BlockedError, InvalidError
    lic = w["license"]
    b = w["bundles"].create_bundle("p1", None, "Operator", "Assistant",
                                   _source(w))
    _expect_raises(lambda: w["bundles"].download_bytes(b["bundle_id"]),
                   (BlockedError,))
    _expect_raises(lambda: w["bundles"].open_bundle(
        b["bundle_id"], os.path.join(w["tmp"], "open")), (BlockedError,))
    _expect_raises(lambda: lic.activate("IDIR-00000000-00000000-00000000-00000000"),
                   (InvalidError,))
    old = lic.issue_key("old", issued_at=1)
    assert lic.validate(old) is True
    assert lic.state()["demo"] is True
    return ("demo Download/Open refused server-side; forged key rejected; "
            "perpetual key never expires; still demo after refusals", {})


def _web_texts():
    out = {}
    for p in sorted(WEB_ROOT.rglob("*")):
        if p.is_file() and ".test." not in p.name and p.suffix in (".html", ".css", ".js"):
            out[p.relative_to(WEB_ROOT).as_posix()] = p.read_text(
                encoding="utf-8", errors="replace")
    return out


def check_views_17(w):
    from .checks import BROWSER_VIEWS
    texts = _web_texts()
    state = texts["js/state.js"]
    m = re.search(r"VIEW_NAMES = \[(.*?)\];", state, re.S)
    views = re.findall(r'"([a-z]+)"', m.group(1))
    assert views == BROWSER_VIEWS and len(views) == 17, views
    views_js = texts["js/views.js"]
    index = texts["index.html"]
    for v in views:
        assert f"{v}:" in views_js, f"renderer missing {v}"
        assert f'data-view="{v}"' in index, f"tab missing {v}"
        assert f'id="tpl-{v}"' in index, f"template missing {v}"
    return ("17 views exact and 1:1 across state list, renderer map, "
            "tabs and templates", {"views": views})


def check_avatars_18(w):
    from .checks import BROWSER_AVATARS
    texts = _web_texts()
    comps = texts["js/components.js"]
    block = re.search(r"AVATAR_STYLE = \{(.*?)\n  \};", comps, re.S).group(1)
    styled = re.findall(r"^\s{4}(\w+):", block, re.M)
    assert styled == BROWSER_AVATARS and len(styled) == 18, styled
    for name in ("Director", "Assistant", "Operator"):
        assert f'{{ name: "{name}"' in comps, name
    app = texts["js/app.js"]
    roster = re.findall(r'\{ name: "(\w+)", role:', app)
    assert roster == BROWSER_AVATARS[3:], roster
    assert "<svg" in comps
    return ("18 avatars exact (Director/Assistant/Operator + 15 builders), "
            "inline SVG portrait style per seat, roster matches",
            {"avatars": styled})


def check_buyer_clean(w):
    texts = _web_texts()
    hits = []
    for name, content in texts.items():
        scanned = content
        if name == "index.html":
            scanned = re.sub(r'<template id="tpl-settings">[\s\S]*?</template>', "", content)
        elif name == "js/views.js":
            scanned = content.split("Checkout could not open")[0]
        if re.search(r"\$\s?\d", scanned) or "14.99" in scanned:
            hits.append(f"price:{name}")
        if "github.io" in content:
            hits.append(f"github.io:{name}")
        if _FORBIDDEN_ROUTER in content:
            hits.append(f"forbidden-router:{name}")
    assert not hits, hits
    index = texts["index.html"]
    assert 'id="director-label" class="director-label">Director<' in index
    app = texts["js/app.js"]
    assert 'elLabel.textContent = "Director"' in app
    return ("buyer web assets: generic Director label, no price labels, "
            "no github.io, no forbidden router name", {"files_scanned": len(texts)})


def check_brain_chain(w):
    from .config import default_config, DEFAULT_SEAT_MODELS, SUPER_VL
    from .providers import DEFAULT_CHAIN, BrainRouter
    from .secrets import SecretManager
    want = ["nvidia_primary", "nvidia_secondary", "gemini", "own_key"]
    cfg = default_config()
    assert cfg["providers"]["default_chain"] == want, cfg["providers"]["default_chain"]
    assert list(DEFAULT_CHAIN) == want, DEFAULT_CHAIN
    router = BrainRouter(cfg, SecretManager([]))
    for seat in ("Assistant", "Operator", "Elias", "Nova"):
        assert router.chain_for(seat) == want, (seat, router.chain_for(seat))
    assert len(DEFAULT_SEAT_MODELS) == 17
    for seat in ("Assistant", "Operator"):
        assert DEFAULT_SEAT_MODELS[seat]["primary"] == SUPER_VL
        assert DEFAULT_SEAT_MODELS[seat]["secondary"] != SUPER_VL
    assert (DEFAULT_SEAT_MODELS["Assistant"]["secondary"]
            != DEFAULT_SEAT_MODELS["Operator"]["secondary"])
    # Forced failure of every leg: attempts must walk the exact chain.
    cfg2 = default_config()
    cfg2["providers"]["force_failure"] = list(want)
    router2 = BrainRouter(cfg2, SecretManager([]))
    from .errors import BlockedError
    try:
        router2.route("Elias", "hello")
        raise AssertionError("forced-failure route unexpectedly succeeded")
    except BlockedError as e:
        attempts = (e.details or {}).get("attempts", [])
        walked = [a.get("provider") for a in attempts]
        assert walked == want, walked
    return ("default chain NVIDIA primary -> NVIDIA secondary -> Gemini "
            "fallback -> own key last in config, router default and "
            "forced-failure walk; Assistant/Operator pinned Super VL with "
            "distinct secondaries; 17 seat model pairs",
            {"chain": want})


def check_forbidden_router_absent(w):
    hits = []
    for p in sorted(APP_ROOT.rglob("*")):
        if (p.is_file() and "__pycache__" not in p.parts
                and p.suffix in (".py", ".js", ".html", ".json", ".md", ".css")):
            if _FORBIDDEN_ROUTER in p.read_text(encoding="utf-8", errors="replace"):
                hits.append(p.relative_to(APP_ROOT).as_posix())
    assert not hits, hits
    return ("forbidden router name absent from every app text file", {})


def check_long_memory(w):
    w["memory"].add_document(
        "Bundle proof", "bundle zip manifest fingerprint sha256 download open verify")
    w["memory"].add_document(
        "Cooking", "pasta tomato basil dinner recipe")
    packed = w["memory"].pack("how is the bundle zip verified", budget=200)
    assert packed["engine"] == "bm25_long_memory", packed
    assert packed["items"] and packed["items"][0]["title"] == "Bundle proof"
    assert packed["items"][0]["citation"].startswith("[Bundle proof.md@")
    assert packed["tokens_used"] <= packed["budget"]
    assert len(packed["provenance"]) == len(packed["items"])
    from .augmentation import augment_intent
    out = augment_intent("Build bundle download", memory_pack_fn=w["memory"].pack)
    ctx = out["augmented_spec"]["memory_context"]
    assert ctx["engine"] == "bm25_long_memory" and ctx["items"], ctx
    return ("long-memory BM25 pack wired: relevant doc first with "
            "[source@offset] citation, provenance per item, budget held, "
            "and augmentation carries memory_context from the same pack",
            {"engine": packed["engine"], "items": len(packed["items"])})


def _blocked(gap: str):
    def run(w):
        return ("not run: " + gap, {"blocked_gap": gap})
    run.blocked_gap = gap  # type: ignore[attr-defined]
    return run


ROWS: list[dict[str, Any]] = [
    {"id": "GP-01", "behavior": "Director->Assistant augmentation->Operator->15 roster role chain",
     "source": "Golden/production behavior per Billy Dec 15-16: Director plain intent, Assistant translates, Operator distributes/aggregates, 15 builders build; never Everest/solo aggregation",
     "check": check_role_chain},
    {"id": "GP-02", "behavior": "Assistant augmentation spec + explicit unknowns",
     "source": "Production Assistant augmentation: plain words in, engineering spec + unknowns out, nothing invented silently",
     "check": check_augmentation},
    {"id": "GP-03", "behavior": "Operator dispatch of full 15-seat roster with contracts/reviews",
     "source": "Golden team dispatch: all 15 seats, owner/verifier distinct, structured reviews, Operator aggregation, proseApproved 0",
     "check": check_dispatch_15},
    {"id": "GP-04", "behavior": "Non-builder/duplicate seats cannot build",
     "source": "Golden roster law: Director/Assistant/Operator coordinate, only the 15 builders build",
     "check": check_dispatch_seat_guards},
    {"id": "GP-05", "behavior": "Dispatch contracts validated, prose-only delivery rejected",
     "source": "Golden contract law: envelope/manifest machine-checked, prose-only or empty delivery never accepted",
     "check": check_contracts},
    {"id": "GP-06", "behavior": "Structured reviews only; proseApproved stays 0",
     "source": "Golden verdict law: Verdict/Works/Improve from evidence, structured verifier verdict, prose never approves",
     "check": check_reviews_prose},
    {"id": "GP-07", "behavior": "Operator aggregation refuses below 2 accepted",
     "source": "Golden aggregation: merged bundle is Operator-aggregated from accepted artifacts only, refusal is named",
     "check": check_aggregation_refusal},
    {"id": "GP-08", "behavior": "Decisions/approval chair: Director-only approve/deny",
     "source": "Golden chair: Director decides real decisions; team queues, never self-approves",
     "check": check_decisions_chair},
    {"id": "GP-09", "behavior": "Decisions chair surface wired in UI/API",
     "source": "Production Decisions view with pending badge and approve/deny chair actions",
     "check": check_decisions_surface},
    {"id": "GP-10", "behavior": "Persistence across restart",
     "source": "Golden persistence: projects/decisions/memory/demo cap survive restart, server is system of record",
     "check": check_persistence_restart},
    {"id": "GP-11", "behavior": "Bundle Download/Open licensed, exact ZIP, served",
     "source": "Golden buyer chain: verified bundle ZIP downloads and opens/runs for licensed Director",
     "check": check_bundle_download_open},
    {"id": "GP-12", "behavior": "Bundle tamper rejected on Download and Open",
     "source": "Golden bundle integrity: manifest/fingerprint/per-file SHA recomputed, tamper fails closed",
     "check": check_bundle_tamper},
    {"id": "GP-13", "behavior": "Rollback snapshot/restore exact tree, corrupt backup fail-closed",
     "source": "Golden rollback: exact files/bytes/SHA restored, added files removed, corrupt backup never touches staging",
     "check": check_rollback},
    {"id": "GP-14", "behavior": "License/demo cap 5/day + watermark, licensed bypass",
     "source": "Production demo law: watermarked preview capped 5 dispatches/day, licensed uncapped (price never in app)",
     "check": check_license_demo_cap},
    {"id": "GP-15", "behavior": "Demo Download/Open refused; forged keys rejected; perpetual key never expires",
     "source": "Production license law: Full Source/verified Download licensed-only, signed perpetual keys, no exp claim",
     "check": check_license_gates},
    {"id": "GP-16", "behavior": "17 views exact across state/renderer/tabs/templates",
     "source": "Production Pixar UI: 17 views, same UI, additions match exactly",
     "check": check_views_17},
    {"id": "GP-17", "behavior": "18 avatars exact (leadership + 15 builders)",
     "source": "Production Pixar UI: teammates first, avatar per seat, generic Director",
     "check": check_avatars_18},
    {"id": "GP-18", "behavior": "Generic Director, no price labels, no internal address in buyer assets",
     "source": "Buyer-clean law Dec 14-15: getidirector.com only, no price/version/internal stamps in app, generic Director",
     "check": check_buyer_clean},
    {"id": "GP-19", "behavior": "Brain chain NVIDIA primary->secondary->Gemini fallback->own last",
     "source": "Brains law Dec 16: per-seat NVIDIA primary+secondary, Gemini overall fallback, optional own last; Assistant/Operator pinned Nemotron 3.5 Super VL",
     "check": check_brain_chain},
    {"id": "GP-20", "behavior": "Removed router absent from candidate tree",
     "source": "Brains law Dec 16: removed router stays removed altogether until iDIRECTOR 100% and Billy revives it",
     "check": check_forbidden_router_absent},
    {"id": "GP-21", "behavior": "Long-memory pack wired into memory + augmentation",
     "source": "Production long-memory organ (BM25 pack with citations/provenance) restored and wired, not unit-only",
     "check": check_long_memory},
    {"id": "GP-22", "behavior": "GOLD-05 Director allowed-differences / behavior-vs-byte decision record",
     "source": "gates/golden.json GOLD-05: only a structured Director decision record may supply allowed_differences/tolerances",
     "check": _blocked("Director decision record owed (GOLD-05); Billy direction "
                       "behavior-parity-not-byte-match is recorded in the task "
                       "brief but no decision record is invented here")},
    {"id": "GP-23", "behavior": "GOLD-06 golden parity verdict bound to candidate fingerprint",
     "source": "gates/golden.json GOLD-06: verdict bound to exact candidate fingerprint",
     "check": _blocked("golden verdict owed (GOLD-06) after GOLD-05 and remint; "
                       "this bench matrix is evidence input, not the verdict")},
]


def run_matrix(base_fingerprint: str = BASE_FINGERPRINT) -> dict[str, Any]:
    rows: list[dict[str, Any]] = []
    for spec in ROWS:
        check = spec["check"]
        gap = getattr(check, "blocked_gap", None)
        if gap:
            rows.append({
                "id": spec["id"], "behavior": spec["behavior"],
                "golden_source": spec["source"],
                "candidate_behavior": "not run (blocked, see gap)",
                "result": "blocked", "gap": gap,
                "evidence_label": EVIDENCE_LABEL, "detail": {}})
            continue
        with tempfile.TemporaryDirectory() as tmp:
            w = _world(tmp)
            try:
                candidate, detail = check(w)
                result, row_gap = "pass", None
            except AssertionError as e:
                candidate, detail = "check failed", {}
                result, row_gap = "fail", str(e) or "assertion failed"
            except Exception as e:  # named, never hidden
                candidate, detail = "check errored", {}
                result, row_gap = "fail", f"{type(e).__name__}: {e}"
            finally:
                try:
                    w["db"].close()
                except Exception:
                    pass
        rows.append({
            "id": spec["id"], "behavior": spec["behavior"],
            "golden_source": spec["source"],
            "candidate_behavior": candidate, "result": result,
            "gap": row_gap, "evidence_label": EVIDENCE_LABEL,
            "detail": detail})
    counts = {r: sum(1 for row in rows if row["result"] == r)
              for r in ("pass", "fail", "blocked")}
    file_count, current = tree_fingerprint()
    return {
        "matrix": "golden_behavior_parity",
        "evidence_label": EVIDENCE_LABEL,
        "standard": "behavior parity, not byte-match (Billy Dec 16-17); "
                    "Studio golden frozen, never overwritten; production untouched",
        "base_fingerprint": base_fingerprint,
        "candidate_fingerprint_pre_remint": current,
        "candidate_file_count_pre_remint": file_count,
        "fingerprint_note": (
            "Pre-remint: matrix ran on the leg-golden copy of base "
            f"{base_fingerprint} plus this leg's candidate-side fixes/tests. "
            "Tree fingerprint above is the current leg tree; remint + exact "
            "retest owed before any gate verdict. GOLD-05/GOLD-06 remain "
            "blocked; no Director decision record invented."),
        "denominator": len(rows),
        "counts": counts,
        "rows": rows,
    }


def render_markdown(matrix: dict[str, Any]) -> str:
    c = matrix["counts"]
    lines = [
        "# Golden behavior-parity matrix (bench)",
        "",
        f"- Standard: {matrix['standard']}",
        f"- Base fingerprint: `{matrix['base_fingerprint']}`",
        f"- Candidate fingerprint (pre-remint): "
        f"`{matrix['candidate_fingerprint_pre_remint']}` "
        f"({matrix['candidate_file_count_pre_remint']} files)",
        f"- {matrix['fingerprint_note']}",
        f"- Result: {c['pass']} pass / {c['fail']} fail / "
        f"{c['blocked']} blocked of {matrix['denominator']} rows",
        "- Fixture brains/secrets are bench fixtures only: not live-team, "
        "own-slot, or buyer proof. Production untouched, ship blocked, "
        "Gate 4 held.",
        "",
        "| ID | Behavior | Golden/production source | Candidate behavior | Result | Exact gap |",
        "|---|---|---|---|---|---|",
    ]
    for row in matrix["rows"]:
        cells = [row["id"], row["behavior"], row["golden_source"],
                 row["candidate_behavior"], row["result"],
                 row["gap"] or "-"]
        lines.append("| " + " | ".join(
            str(x).replace("|", "\\|").replace("\n", " ") for x in cells) + " |")
    lines.append("")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    import argparse
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out-dir", required=True,
                    help="directory for golden-parity-matrix.json/.md (leg dir)")
    ap.add_argument("--base-fingerprint", default=BASE_FINGERPRINT)
    args = ap.parse_args(argv)
    matrix = run_matrix(args.base_fingerprint)
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / "golden-parity-matrix.json").write_text(
        json.dumps(matrix, indent=2) + "\n")
    (out / "golden-parity-matrix.md").write_text(render_markdown(matrix))
    c = matrix["counts"]
    print(f"golden parity (bench): {c['pass']} pass / {c['fail']} fail / "
          f"{c['blocked']} blocked of {matrix['denominator']}; "
          f"pre-remint fingerprint {matrix['candidate_fingerprint_pre_remint']}")
    return 1 if c["fail"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
