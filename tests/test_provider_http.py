import json
import os
import unittest

from idirector.providers import BrainRouter, ProviderRegistry
from idirector.secrets import SecretManager
from idirector.errors import BlockedError


class RecordingDB:
    def __init__(self):
        self.ledger_rows = []

    def append_provider_ledger(self, seat, primary, secondary, reason, latency, result, label):
        row = {
            "seat": seat, "primary": primary, "secondary": secondary,
            "reason": reason, "latency": latency, "result": result, "label": label,
        }
        self.ledger_rows.append(row)
        return row


def _cfg(chain=None, **provider_sections):
    providers = {
        "default_chain": chain or ["deepseek", "gemini"],
        "defaults": {"timeout_seconds": 2.0, "max_retries": 0, "backoff_base": 0.0},
    }
    for name in ("deepseek", "nvidia", "gemini", "own_key"):
        sec = {
            "endpoint": f"https://fixture.invalid/{name}",
            "model": f"{name}-model",
            "env_var": f"FIXTURE_{name.upper()}_KEY",
        }
        sec.update(provider_sections.get(name, {}))
        providers[name] = sec
    providers["nvidia"].setdefault("model_primary", "nvidia-primary-model")
    providers["nvidia"].setdefault("model_secondary", "nvidia-secondary-model")
    providers["nvidia"].pop("model", None)
    return {"providers": providers}


def _ok_body(content, model="fixture-model"):
    return {"status": 200, "body": json.dumps({
        "model": model,
        "choices": [{"message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
    })}


class TestProviderHTTP(unittest.TestCase):
    def setUp(self):
        self._env = {}
        for name in ("DEEPSEEK", "NVIDIA", "GEMINI", "OWN_KEY"):
            var = f"FIXTURE_{name}_KEY"
            self._env[var] = os.environ.get(var)
            os.environ[var] = f"secret-{name.lower()}-value"

    def tearDown(self):
        for var, val in self._env.items():
            if val is None:
                os.environ.pop(var, None)
            else:
                os.environ[var] = val

    def _router(self, cfg, transports, db=None):
        secrets = SecretManager(list(self._env.keys()))
        reg = ProviderRegistry(cfg, secrets, transports=transports)
        return BrainRouter(cfg, secrets, db=db, registry=reg)

    def test_content_preserved_exactly(self):
        exact = "  line1\n\tline2 — unicode ✓  \n"
        cfg = _cfg(chain=["deepseek"])
        db = RecordingDB()
        router = self._router(cfg, {"deepseek": lambda *a: _ok_body(exact, "deepseek-model")}, db)
        res = router.route("Elias", "hello")
        self.assertTrue(res["ok"])
        self.assertEqual(res["content"], exact)
        self.assertEqual(res["provider"], "deepseek")
        self.assertEqual(res["model"], "deepseek-model")
        self.assertEqual(res["evidence_label"], "fixture")
        self.assertEqual(len(db.ledger_rows), 1)
        self.assertEqual(db.ledger_rows[0]["result"], "ok")
        # Ledger primary/secondary are configured model ids, not provider keys.
        self.assertEqual(db.ledger_rows[0]["primary"], "deepseek-model")
        self.assertEqual(db.ledger_rows[0]["secondary"], "nvidia-secondary-model")
        self.assertEqual(res["primary_model"], "deepseek-model")
        self.assertEqual(res["secondary_model"], "nvidia-secondary-model")

    def test_fallback_and_ledger_reason(self):
        cfg = _cfg(chain=["nvidia_primary", "nvidia_secondary", "gemini"])
        db = RecordingDB()
        transports = {
            "nvidia_primary": lambda *a: {"status": 500, "body": "boom"},
            "nvidia_secondary": lambda *a: {"status": 500, "body": "boom"},
            "gemini": lambda *a: _ok_body("gemini answer", "gemini-model"),
        }
        router = self._router(cfg, transports, db)
        res = router.route("Elias", "hello")
        self.assertEqual(res["provider"], "gemini")
        self.assertTrue(res["fallback_used"])
        self.assertIn("http_500", res["fallback_reason"])
        self.assertEqual(res["content"], "gemini answer")
        row = db.ledger_rows[0]
        # Secondary is the configured secondary model, not the failed provider.
        self.assertEqual(row["primary"], "nvidia-primary-model")
        self.assertEqual(row["secondary"], "nvidia-secondary-model")
        self.assertEqual(res["primary_model"], "nvidia-primary-model")
        self.assertEqual(res["secondary_model"], "nvidia-secondary-model")
        self.assertIn("http_500", row["reason"])
        self.assertEqual(row["label"], "fixture")

    def test_blocked_config_names_missing_fields(self):
        cfg = {"providers": {"deepseek": {}, "nvidia": {}, "gemini": {}, "own_key": {}}}
        router = BrainRouter(cfg, SecretManager([]))
        with self.assertRaises(BlockedError) as ctx:
            router.route("Elias", "hello")
        self.assertEqual(ctx.exception.details.get("field"), "providers")
        missing = []
        for att in ctx.exception.details.get("attempts", []):
            missing.extend(att.get("missing", []))
        # Golden default chain: NVIDIA primary/secondary -> Gemini ->
        # own last; deepseek is explicit-config only, never default.
        self.assertFalse(any("providers.deepseek.endpoint" in m for m in missing))
        self.assertTrue(any("providers.nvidia.endpoint" in m for m in missing))
        self.assertTrue(any("providers.gemini.endpoint" in m for m in missing))

    def test_structured_provider_error_no_retry_on_4xx(self):
        calls = {"n": 0}

        def transport(*a):
            calls["n"] += 1
            return {"status": 401, "body": '{"error":"bad key"}'}

        cfg = _cfg(chain=["deepseek"])
        router = self._router(cfg, {"deepseek": transport})
        with self.assertRaises(BlockedError) as ctx:
            router.route("Elias", "hello")
        self.assertEqual(calls["n"], 1)
        att = ctx.exception.details["attempts"][0]
        self.assertEqual(att["code"], "http_401")

    def test_missing_content_is_structured_error(self):
        def transport(*a):
            return {"status": 200, "body": json.dumps({"choices": [{"message": {"role": "assistant"}}]})}

        cfg = _cfg(chain=["deepseek"])
        router = self._router(cfg, {"deepseek": transport})
        with self.assertRaises(BlockedError) as ctx:
            router.route("Elias", "hello")
        att = ctx.exception.details["attempts"][0]
        self.assertEqual(att["code"], "missing_content")

    def test_retry_then_success(self):
        calls = {"n": 0}

        def transport(*a):
            calls["n"] += 1
            if calls["n"] < 3:
                return {"status": 500, "body": "retry me"}
            return _ok_body("third time")

        cfg = _cfg(chain=["deepseek"])
        cfg["providers"]["deepseek"]["max_retries"] = 2
        router = self._router(cfg, {"deepseek": transport})
        res = router.route("Elias", "hello")
        self.assertEqual(res["content"], "third time")
        self.assertEqual(calls["n"], 3)

    def test_config_switching_without_code_change(self):
        cfg = _cfg(chain=["gemini"])
        transports = {
            "gemini": lambda *a: _ok_body("g"),
            "nvidia_primary": lambda *a: _ok_body("n"),
        }
        router = self._router(cfg, transports)
        self.assertEqual(router.route("Elias", "x")["provider"], "gemini")
        cfg2 = _cfg(chain=["gemini", "nvidia_primary"])
        router2 = self._router(cfg2, transports)
        self.assertEqual(router2.route("Elias", "x")["provider"],
                         "nvidia_primary")

    def test_per_seat_chain_switching(self):
        cfg = _cfg(chain=["deepseek"])
        cfg["providers"]["seat_chains"] = {"Elias": ["gemini"], "Clara": ["deepseek"]}
        transports = {
            "gemini": lambda *a: _ok_body("g"),
            "deepseek": lambda *a: _ok_body("d"),
        }
        router = self._router(cfg, transports)
        self.assertEqual(router.route("Elias", "x")["provider"], "gemini")
        self.assertEqual(router.route("Clara", "x")["provider"], "deepseek")

    def test_forced_failure_harness_then_restore(self):
        cfg = _cfg(chain=["nvidia_primary", "gemini"])
        cfg["providers"]["force_failure"] = ["nvidia_primary"]
        transports = {
            "nvidia_primary": lambda *a: _ok_body("nvidia should not be called"),
            "gemini": lambda *a: _ok_body("gemini catches"),
        }
        router = self._router(cfg, transports)
        res = router.route("Elias", "x")
        self.assertEqual(res["provider"], "gemini")
        self.assertIn("forced_failure", res["fallback_reason"])
        cfg2 = _cfg(chain=["nvidia_primary", "gemini"])
        router2 = self._router(cfg2, transports)
        res2 = router2.route("Elias", "x")
        self.assertEqual(res2["provider"], "nvidia_primary")
        self.assertEqual(res2["content"], "nvidia should not be called")

    def test_circuit_breaker_opens_after_threshold(self):
        calls = {"n": 0}

        def transport(*a):
            calls["n"] += 1
            return {"status": 500, "body": "down"}

        cfg = _cfg(chain=["deepseek"])
        router = self._router(cfg, {"deepseek": transport})
        for _ in range(3):
            with self.assertRaises(BlockedError):
                router.route("Elias", "x")
        self.assertEqual(calls["n"], 3)
        with self.assertRaises(BlockedError) as ctx:
            router.route("Elias", "x")
        atts = ctx.exception.details["attempts"]
        self.assertEqual(atts[-1]["result"], "circuit_open")
        self.assertEqual(calls["n"], 3)

    def test_ledger_contains_no_secret(self):
        cfg = _cfg(chain=["deepseek"])
        db = RecordingDB()
        router = self._router(cfg, {"deepseek": lambda *a: _ok_body("ok")}, db)
        router.route("Elias", "x")
        blob = json.dumps(db.ledger_rows)
        self.assertNotIn("secret-deepseek-value", blob)


if __name__ == "__main__":
    unittest.main()