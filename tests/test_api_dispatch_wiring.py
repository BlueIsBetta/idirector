"""Everest/tool wiring tests: seat_models defaults, Assistant/Operator
pin enforcement, ledger secondary model, Gemini native shape, API
dispatch (Assistant augmentation + Operator 15-seat dispatch + bundle),
blocked-when-unconfigured. Fixture transport only; no live keys.
Evidence label: fixture/bench, not live proof."""
import json
import os
import re
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

from idirector.api import AppContext, make_server
from idirector.config import default_config, write_config, providers_configured
from idirector.db import Database
from idirector.dispatch import AggregationRefusedError, Dispatcher
from idirector.events import EventLog
from idirector.errors import BlockedError
from idirector.providers import BrainRouter, ProviderRegistry, missing_provider_fields
from idirector.secrets import SecretManager
from idirector.teams import builder_seats

SUPER_VL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
ULTRA = "nvidia/nemotron-3-ultra-550b-a55b"
LIGHTNING = "nvidia/nemotron-3.5-lightning-30b-a3b"
NANO_OMNI = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"
BOLT = "nvidia/nemotron-3.5-bolt-e4b"
QWEN = "qwen/qwen4-35b-a3b"
LAGUNA = "poolside/laguna-xs-2.1"
MINIMAX = "minimaxai/minimax-m3.1-flash"

EXPECTED_SEAT_MODELS = {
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


class RecordingDB:
    def __init__(self):
        self.ledger_rows = []

    def append_provider_ledger(self, seat, primary, secondary, reason, latency, result, label):
        row = {"seat": seat, "primary_model": primary, "secondary_model": secondary,
               "reason": reason, "latency": latency, "result": result, "label": label}
        self.ledger_rows.append(row)
        return row


def _ok(content, model="fixture-model"):
    return {"status": 200, "body": json.dumps({
        "model": model,
        "choices": [{"message": {"role": "assistant", "content": content},
                     "finish_reason": "stop"}]})}


def _nvidia_cfg(chain=None, seat_models=None, force_failure=None):
    cfg = default_config()
    p = cfg["providers"]
    p["default_chain"] = chain or ["nvidia_primary", "nvidia_secondary", "gemini"]
    p["defaults"] = {"timeout_seconds": 2.0, "max_retries": 0, "backoff_base": 0.0,
                     "chat_path": "chat/completions"}
    p["nvidia"].update({"endpoint": "https://fixture.invalid/nvidia",
                        "model_primary": None, "model_secondary": None,
                        "env_var": "FIXTURE_NVIDIA_KEY"})
    if seat_models is not None:
        p["nvidia"]["seat_models"] = seat_models
    if force_failure is not None:
        p["force_failure"] = force_failure
    return cfg


class EnvGuard(unittest.TestCase):
    VARS = ("FIXTURE_NVIDIA_KEY", "FIXTURE_GEMINI_KEY")

    def setUp(self):
        self._saved = {v: os.environ.get(v) for v in self.VARS}
        os.environ["FIXTURE_NVIDIA_KEY"] = "fixture-nvidia-value"
        os.environ["FIXTURE_GEMINI_KEY"] = "fixture-gemini-value"

    def tearDown(self):
        for var, val in self._saved.items():
            if val is None:
                os.environ.pop(var, None)
            else:
                os.environ[var] = val

    def router(self, cfg, transports, db=None):
        secrets = SecretManager(list(self.VARS))
        reg = ProviderRegistry(cfg, secrets, transports=transports)
        return BrainRouter(cfg, secrets, db=db, registry=reg)


class TestSeatModelsAndConfigured(EnvGuard):
    def test_default_seat_models_all_17(self):
        seat_models = default_config()["providers"]["nvidia"]["seat_models"]
        self.assertEqual(seat_models, EXPECTED_SEAT_MODELS)
        self.assertEqual(len(seat_models), 17)
        self.assertEqual(set(seat_models), {"Assistant", "Operator"} | set(builder_seats()))
        for entry in seat_models.values():
            self.assertNotEqual(entry["primary"], entry["secondary"])

    def test_providers_configured_requires_env_present(self):
        cfg = _nvidia_cfg()
        self.assertTrue(providers_configured(cfg))
        os.environ.pop("FIXTURE_NVIDIA_KEY", None)
        self.assertFalse(providers_configured(cfg))
        os.environ["FIXTURE_NVIDIA_KEY"] = ""
        self.assertFalse(providers_configured(cfg))
        saved = {v: os.environ.pop(v, None) for v in
                 ("IDIRECTOR_NVIDIA_API_KEY", "IDIRECTOR_GEMINI_API_KEY")}
        try:
            self.assertFalse(providers_configured(default_config()))
        finally:
            for v, val in saved.items():
                if val is not None:
                    os.environ[v] = val
        self.assertFalse(providers_configured(None))

    def test_missing_provider_fields_names_exact_fields(self):
        # Default config now names endpoints/models/env labels; with the
        # env labels unset, missing names ONLY the exact env labels.
        saved = {v: os.environ.pop(v, None) for v in
                 ("IDIRECTOR_NVIDIA_API_KEY", "IDIRECTOR_GEMINI_API_KEY")}
        try:
            missing = missing_provider_fields(default_config())
        finally:
            for v, val in saved.items():
                if val is not None:
                    os.environ[v] = val
        self.assertEqual(missing, ["env.IDIRECTOR_NVIDIA_API_KEY",
                                   "env.IDIRECTOR_GEMINI_API_KEY"])
        cfg = _nvidia_cfg()
        self.assertEqual(missing_provider_fields(cfg), [])
        os.environ.pop("FIXTURE_NVIDIA_KEY", None)
        cfg["providers"]["default_chain"] = ["nvidia_primary"]
        self.assertEqual(missing_provider_fields(cfg), ["env.FIXTURE_NVIDIA_KEY"])


class TestPinAndLedger(EnvGuard):
    def test_pin_enforced_despite_config_edits(self):
        wrong = {seat: {"primary": "wrong/model", "secondary": SUPER_VL}
                 for seat in ("Assistant", "Operator")}
        cfg = _nvidia_cfg(chain=["gemini"], seat_models=wrong)
        sent = []

        def transport(url, headers, body, timeout):
            payload = json.loads(body.decode("utf-8"))
            sent.append(payload["model"])
            return _ok("pinned answer", payload["model"])

        router = self.router(cfg, {"nvidia_primary": transport,
                                   "nvidia_secondary": transport})
        for seat, secondary in (("Assistant", LIGHTNING), ("Operator", ULTRA)):
            res = router.route(seat, "hello")
            self.assertEqual(res["provider"], "nvidia_primary")
            self.assertEqual(res["model"], SUPER_VL)
            self.assertEqual(res["primary_model"], SUPER_VL)
            self.assertEqual(res["secondary_model"], secondary)
            self.assertNotEqual(res["secondary_model"], res["primary_model"])
        self.assertEqual(sent, [SUPER_VL, SUPER_VL])

    def test_pin_distinct_secondary_on_fallback(self):
        cfg = _nvidia_cfg(force_failure=["nvidia_primary"])
        sent = []

        def transport(url, headers, body, timeout):
            payload = json.loads(body.decode("utf-8"))
            sent.append(payload["model"])
            return _ok("secondary answer", payload["model"])

        db = RecordingDB()
        router = self.router(cfg, {"nvidia_secondary": transport}, db=db)
        res = router.route("Assistant", "hello")
        self.assertEqual(sent, [LIGHTNING])
        self.assertEqual(res["primary_model"], SUPER_VL)
        self.assertEqual(res["secondary_model"], LIGHTNING)
        self.assertTrue(res["fallback_used"])
        row = db.ledger_rows[0]
        self.assertEqual(row["primary_model"], SUPER_VL)
        self.assertEqual(row["secondary_model"], LIGHTNING)
        res = router.route("Operator", "hello")
        self.assertEqual(sent[-1], ULTRA)
        self.assertEqual(db.ledger_rows[-1]["secondary_model"], ULTRA)

    def test_ledger_secondary_is_configured_model_not_failed_provider(self):
        cfg = _nvidia_cfg()
        db = RecordingDB()
        transports = {
            "nvidia_primary": lambda *a: {"status": 500, "body": "boom"},
            "nvidia_secondary": lambda url, headers, body, timeout: _ok(
                "finn secondary", json.loads(body.decode("utf-8"))["model"]),
        }
        router = self.router(cfg, transports, db=db)
        res = router.route("Finn", "build it")
        self.assertEqual(res["provider"], "nvidia_secondary")
        self.assertEqual(res["model"], LAGUNA)
        self.assertEqual(res["primary_model"], QWEN)
        self.assertEqual(res["secondary_model"], LAGUNA)
        row = db.ledger_rows[0]
        self.assertEqual(row["primary_model"], QWEN)
        self.assertEqual(row["secondary_model"], LAGUNA)
        self.assertNotIn(row["secondary_model"], ("nvidia_primary", "nvidia_secondary"))
        self.assertIn("http_500", row["reason"])


class TestGeminiNative(EnvGuard):
    def _gemini_cfg(self, endpoint):
        cfg = default_config()
        cfg["providers"]["default_chain"] = ["gemini"]
        cfg["providers"]["defaults"] = {"timeout_seconds": 2.0, "max_retries": 0,
                                        "backoff_base": 0.0, "chat_path": "chat/completions"}
        cfg["providers"]["gemini"].update(
            {"endpoint": endpoint, "model": "gemini-fixture-model",
             "env_var": "FIXTURE_GEMINI_KEY"})
        return cfg

    def test_native_generate_content_shape_and_parse(self):
        seen = {}

        def transport(url, headers, body, timeout):
            seen["url"] = url
            seen["headers"] = headers
            seen["payload"] = json.loads(body.decode("utf-8"))
            return {"status": 200, "body": json.dumps({
                "candidates": [{"content": {"role": "model", "parts": [
                    {"text": "native "}, {"text": "answer"}]},
                    "finishReason": "STOP"}],
                "modelVersion": "gemini-fixture-model"})}

        cfg = self._gemini_cfg("https://generativelanguage.googleapis.com/v1beta")
        router = self.router(cfg, {"gemini": transport})
        res = router.route("Elias", "hello gemini", system="Be terse.")
        self.assertEqual(res["content"], "native answer")
        self.assertEqual(res["finish_reason"], "STOP")
        self.assertTrue(seen["url"].endswith(
            "/v1beta/models/gemini-fixture-model:generateContent"), seen["url"])
        self.assertEqual(seen["headers"].get("x-goog-api-key"), "fixture-gemini-value")
        self.assertNotIn("Authorization", seen["headers"])
        payload = seen["payload"]
        self.assertEqual(payload["contents"],
                         [{"role": "user", "parts": [{"text": "hello gemini"}]}])
        self.assertEqual(payload["systemInstruction"], {"parts": [{"text": "Be terse."}]})
        self.assertNotIn("messages", payload)
        self.assertNotIn("model", payload)

    def test_native_missing_candidates_is_structured_error(self):
        cfg = self._gemini_cfg("https://generativelanguage.googleapis.com")
        router = self.router(cfg, {"gemini": lambda *a: {
            "status": 200, "body": json.dumps({"candidates": []})}})
        with self.assertRaises(BlockedError) as ctx:
            router.route("Elias", "hello")
        self.assertEqual(ctx.exception.details["attempts"][0]["code"], "missing_candidates")

    def test_openai_surface_keeps_chat_shape(self):
        seen = {}

        def transport(url, headers, body, timeout):
            seen["url"] = url
            seen["headers"] = headers
            seen["payload"] = json.loads(body.decode("utf-8"))
            return _ok("openai shaped", "gemini-fixture-model")

        cfg = self._gemini_cfg("https://generativelanguage.googleapis.com/v1beta/openai")
        router = self.router(cfg, {"gemini": transport})
        res = router.route("Elias", "hello", system="Be terse.")
        self.assertEqual(res["content"], "openai shaped")
        self.assertIn("Authorization", seen["headers"])
        self.assertNotIn("x-goog-api-key", seen["headers"])
        self.assertEqual(seen["payload"]["model"], "gemini-fixture-model")
        self.assertEqual(seen["payload"]["messages"][0]["role"], "system")


def _team_transport(url, headers, body, timeout):
    """Fixture brain: Assistant augmentation, builder artifacts with
    parsed files, structured accepted reviews. Model echoed back."""
    payload = json.loads(body.decode("utf-8"))
    model = payload.get("model", "fixture-model")
    messages = payload.get("messages", [])
    text = "\n".join(str(m.get("content", "")) for m in messages)
    if "Assistant augmentation" in text:
        content = json.dumps({
            "augmented_spec": {"goal": "Build the fixture thing",
                               "scope": ["build"],
                               "deliverables": ["application_bundle"],
                               "acceptance_draft": ["works"]},
            "unknowns": []})
    elif "Review this artifact" in text:
        content = json.dumps({"verdict": "accepted", "checks": [{"name": "structured", "passed": True}],
                              "reasons": []})
    else:
        m = re.search(r"You are seat (\w+)", text)
        seat = m.group(1) if m else "Seat"
        content = json.dumps({
            "artifact": f"seats/{seat.lower()}.txt",
            "files": [{"path": f"seats/{seat.lower()}.txt",
                       "content": f"{seat} built this\n"}],
            "checks": ["built"], "summary": f"{seat} fixture artifact"})
    return _ok(content, model)


class ApiBase(EnvGuard):
    def make_ctx(self, cfg, **ctx_kwargs):
        self.tmp = tempfile.TemporaryDirectory()
        cfg_path = os.path.join(self.tmp.name, "config.json")
        write_config(cfg_path, cfg)
        self.ctx = AppContext(
            cfg_path, os.path.join(self.tmp.name, "t.db"),
            os.path.join(self.tmp.name, "bundles"),
            os.path.join(self.tmp.name, "open"),
            os.path.join(self.tmp.name, "web"),
            os.path.join(self.tmp.name, "auth.json"),
            director_bootstrap_code="test-bootstrap", **ctx_kwargs)
        for d in (self.ctx.bundles_root, self.ctx.open_root, self.ctx.web_root):
            os.makedirs(d, exist_ok=True)
        self.httpd = make_server(self.ctx, "127.0.0.1", 0)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        sess = self.ctx.auth.create_session_with_csrf()
        self.H = {"Authorization": f"Bearer {sess['token']}",
                  "X-CSRF-Token": sess["csrf_token"]}

    def tearDown(self):
        if getattr(self, "httpd", None) is not None:
            self.httpd.shutdown()
            self.httpd.server_close()
            self.ctx.db.close()
            self.tmp.cleanup()
        super().tearDown()

    def req(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}", data=data,
            headers={"Content-Type": "application/json", **(headers or {})},
            method=method)
        try:
            with urllib.request.urlopen(r, timeout=10) as resp:
                return resp.status, json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode())

    def create_project(self):
        s, b = self.req("POST", "/api/projects",
                        {"title": "Fixture", "director_intent": "Build me a fixture thing"},
                        headers=self.H)
        self.assertEqual(s, 201, b)
        return b["data"]["id"]


class TestApiDispatch(ApiBase):
    def test_dispatch_15_seats_bundle_aggregation(self):
        self.make_ctx(_nvidia_cfg(),
                      provider_transports={"nvidia_primary": _team_transport,
                                           "nvidia_secondary": _team_transport})
        pid = self.create_project()
        s, b = self.req("POST", f"/api/projects/{pid}/dispatch", {}, headers=self.H)
        self.assertEqual(s, 200, b)
        data = b["data"]
        # Assistant augmentation via brain route, pinned model.
        self.assertEqual(data["augmentation"]["source"], "brain")
        self.assertEqual(data["augmentation"]["seat"], "Assistant")
        self.assertEqual(data["augmentation"]["model"], SUPER_VL)
        self.assertEqual(data["augmentation"]["primary_model"], SUPER_VL)
        self.assertEqual(data["augmentation"]["secondary_model"], LIGHTNING)
        # Operator dispatch: all 15 builders, aggregation, proseApproved 0.
        dispatch = data["dispatch"]
        self.assertEqual(dispatch["seats"], builder_seats())
        self.assertEqual(len(dispatch["results"]), 15)
        self.assertEqual(dispatch["proseApproved"], 0)
        agg = dispatch["aggregation"]
        self.assertEqual(agg["actor"], "Operator")
        self.assertEqual(agg["accepted_count"], 15)
        self.assertEqual(agg["proseApproved"], 0)
        self.assertEqual({e["seat"] for e in agg["entries"]}, set(builder_seats()))
        for entry in agg["entries"]:
            self.assertEqual(entry["verdict"], "accepted")
            self.assertTrue(entry["task_id"])
            self.assertEqual(len(entry["sha256"]), 64)
        for art in dispatch["artifacts"]:
            self.assertEqual(len(art["files"]), 1)
            self.assertTrue(art["files"][0]["path"].startswith("seats/"))
        # Bundle from written artifacts.
        bundle = data["bundle"]
        self.assertTrue(bundle["bundle_id"])
        self.assertEqual(bundle["delivery"]["status"], "verified")
        self.assertTrue(bundle["manifest"]["fingerprint"])
        self.assertEqual(bundle["manifest"]["file_count"], 16)  # 15 seat files + aggregation
        self.assertTrue(os.path.isfile(
            os.path.join(bundle["source_dir"], "operator-aggregation.json")))
        self.assertTrue(os.path.isfile(
            os.path.join(bundle["source_dir"], "seats", "finn.txt")))
        self.assertEqual(data["project"]["status"], "bundle_ready")
        # Ledger: Assistant + 15 artifacts + 15 reviews, model ids only.
        ledger = self.ctx.db.list_provider_ledger()
        self.assertEqual(len(ledger), 31)
        assistant_rows = [r for r in ledger if r["seat"] == "Assistant"]
        self.assertEqual(len(assistant_rows), 1)
        self.assertEqual(assistant_rows[0]["primary_model"], SUPER_VL)
        self.assertEqual(assistant_rows[0]["secondary_model"], LIGHTNING)
        finn_rows = [r for r in ledger if r["seat"] == "Finn"]
        self.assertTrue(any(r["primary_model"] == QWEN and
                            r["secondary_model"] == LAGUNA for r in finn_rows))
        self.assertNotIn("fixture-nvidia-value", json.dumps(ledger))

    def test_dispatch_blocked_when_unconfigured(self):
        for v in ("IDIRECTOR_NVIDIA_API_KEY", "IDIRECTOR_GEMINI_API_KEY"):
            os.environ.pop(v, None)
        self.make_ctx(default_config())
        pid = self.create_project()
        # Auth/CSRF still enforced on dispatch.
        s, _ = self.req("POST", f"/api/projects/{pid}/dispatch", {})
        self.assertEqual(s, 403)
        s, b = self.req("POST", f"/api/projects/{pid}/dispatch", {}, headers=self.H)
        self.assertEqual(s, 409, b)
        self.assertFalse(b["ok"])
        self.assertEqual(b["error"]["code"], "blocked")
        missing = b["error"]["details"]["missing"]
        # Defaults name endpoints/models; only exact env labels are missing.
        self.assertEqual(missing, ["env.IDIRECTOR_NVIDIA_API_KEY",
                                   "env.IDIRECTOR_GEMINI_API_KEY"])
        # Never queued-only fake success: no tasks, project untouched.
        self.assertEqual(self.ctx.db.list_tasks(), [])
        self.assertEqual(self.ctx.db.get_project(pid)["status"], "draft")

    def test_dispatch_deterministic_augmentation_labeled(self):
        class FakeRouter:
            def route(self, seat, prompt, system=None):
                if seat == "Assistant":
                    raise BlockedError("no assistant brain", field="providers")
                if "Review this artifact" in prompt:
                    content = json.dumps({"verdict": "accepted", "checks": [{"name": "structured", "passed": True}],
                                          "reasons": []})
                else:
                    content = json.dumps({
                        "artifact": f"{seat.lower()}.txt",
                        "files": [{"path": f"{seat.lower()}.txt", "content": seat}],
                        "checks": ["built"], "summary": "fake"})
                return {"ok": True, "provider": "fake", "provider_name": "fake",
                        "model": "fake-model", "primary_model": "fake-primary",
                        "secondary_model": "fake-secondary", "content": content,
                        "latency_ms": 1, "fallback_used": False,
                        "fallback_reason": None, "evidence_label": "fixture"}

        self.make_ctx(default_config(), brain_router=FakeRouter())
        pid = self.create_project()
        s, b = self.req("POST", f"/api/projects/{pid}/dispatch", {}, headers=self.H)
        self.assertEqual(s, 200, b)
        self.assertEqual(b["data"]["augmentation"]["source"], "deterministic")
        self.assertEqual(b["data"]["augmentation"]["label"], "deterministic")
        self.assertEqual(len(b["data"]["dispatch"]["results"]), 15)
        self.assertEqual(b["data"]["dispatch"]["aggregation"]["accepted_count"], 15)
        self.assertTrue(b["data"]["bundle"]["bundle_id"])


class TestAggregationRefusal(unittest.TestCase):
    def test_refuses_below_two_accepted_and_parses_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "agg.db"))
            try:
                dispatcher = Dispatcher(db, EventLog(db))
                p = dispatcher.create_project("T", "Build")
                dispatcher.augment(p["id"], lambda intent, project_id=None: {
                    "augmented_spec": {}, "unknowns": []})
                dispatcher.approve_intent(p["id"])

                class Router:
                    def route(self, seat, prompt, system=None):
                        if "Review this artifact" in prompt:
                            # Accept Elias's artifact only: 1 accepted < 2.
                            verdict = "accepted" if "elias.txt" in prompt else "rejected"
                            content = json.dumps({"verdict": verdict, "checks": [{"name": "structured", "passed": verdict == "accepted"}],
                                                  "reasons": []})
                        else:
                            content = json.dumps({
                                "artifact": f"{seat.lower()}.txt",
                                "files": [{"path": f"{seat.lower()}.txt",
                                           "content": seat}],
                                "checks": ["built"], "summary": "x"})
                        return {"ok": True, "provider": "fake", "model": "fake-model",
                                "primary_model": "fake-primary",
                                "secondary_model": "fake-secondary",
                                "content": content, "latency_ms": 1,
                                "fallback_used": False, "fallback_reason": None,
                                "evidence_label": "fixture"}

                with self.assertRaises(AggregationRefusedError) as ctx:
                    dispatcher.dispatch_team(p["id"], "build", Router(),
                                             seats=["Elias", "Clara"])
                self.assertEqual(ctx.exception.code, "aggregation_refused")
                self.assertEqual(ctx.exception.details["accepted_count"], 1)
                self.assertEqual(ctx.exception.details["required"], 2)
                self.assertEqual(ctx.exception.details["proseApproved"], 0)
                self.assertEqual(len(ctx.exception.details["entries"]), 1)
                self.assertEqual(ctx.exception.details["entries"][0]["seat"], "Elias")
            finally:
                db.close()


if __name__ == "__main__":
    unittest.main()


class TestAggregationCompletenessMayaDevon(unittest.TestCase):
    """Defect 2: partial aggregation labelled incomplete, never
    bundle_ready; only complete 15/15 lands bundle_ready."""

    class _Router:
        def __init__(self, accept_seats=None):
            self.accept_seats = accept_seats

        def route(self, seat, prompt, system=None):
            if prompt.startswith("Review this artifact"):
                ok = self.accept_seats is None or any(
                    f"{s.lower()}.txt" in prompt for s in self.accept_seats)
                content = json.dumps({
                    "verdict": "accepted" if ok else "rejected",
                    "checks": [{"name": "structured", "passed": ok}],
                    "reasons": [] if ok else ["fixture_reject"]})
            else:
                content = json.dumps({
                    "artifact": f"{seat.lower()}.txt",
                    "files": [{"path": f"{seat.lower()}.txt",
                               "content": f"{seat} contribution"}],
                    "checks": ["built"], "summary": f"{seat} summary"})
            return {"content": content, "provider": "fixture",
                    "model": "fixture-model",
                    "primary_model": "fixture-model",
                    "secondary_model": None, "latency_ms": 1,
                    "fallback_used": False, "fallback_reason": None,
                    "evidence_label": "fixture"}

    def _dispatch_via_api(self, accept_seats):
        from idirector.api import AppContext, _dispatch_project
        from idirector.config import default_config, write_config
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        cfg = os.path.join(tmp.name, "config.json")
        write_config(cfg, default_config())
        ctx = AppContext(cfg, os.path.join(tmp.name, "t.db"),
                         os.path.join(tmp.name, "b"),
                         os.path.join(tmp.name, "o"),
                         os.path.join(tmp.name, "w"),
                         os.path.join(tmp.name, "a.json"),
                         director_bootstrap_code="bench",
                         brain_router=self._Router(accept_seats))
        self.addCleanup(ctx.db.close)
        proj = ctx.dispatcher.create_project("T", "Build fixture")
        return _dispatch_project(ctx, proj["id"], {})

    def test_partial_dispatch_stays_in_repair(self):
        out = self._dispatch_via_api({"Elias", "Clara"})
        agg = out["dispatch"]["aggregation"]
        self.assertEqual(agg["accepted_count"], 2)
        self.assertFalse(agg["complete"])
        self.assertEqual(agg["accepted_fraction"], "2/15")
        self.assertEqual(len(agg["incomplete_seats"]), 13)
        self.assertEqual(out["project"]["status"], "repair")
        self.assertFalse(out["bundle"]["complete"])

    def test_full_dispatch_bundle_ready(self):
        out = self._dispatch_via_api(None)
        self.assertTrue(out["dispatch"]["aggregation"]["complete"])
        self.assertEqual(out["project"]["status"], "bundle_ready")
        self.assertTrue(out["bundle"]["complete"])
