"""Hosting + bundled gate definitions (Everest/tool). Bench only.

Proves: definitions load with pinned denominators/row sets (regression 80,
BUY8 8, L43 30 full roster, Gate3 6, golden 6, Gemini 5, browser 3),
manual evidence junk/stale/wrong-check never passes, fingerprint is
verified against the tree, undefined Gate3 fields and GOLD-05 stay BLOCKED
naming the Director decision owed, gates on empty/null config report named
blockers with zero UNRUN, hosting env names resolve, deep health names
blockers, and the SQLite WAL backup helper produces a verified copy.
"""
import json
import os
import sqlite3
import tempfile
import unittest

from idirector.checks import (BUILDER_SEATS, BROWSER_AVATARS, BROWSER_VIEWS,
                              CheckRunner, GATE_DENOMINATORS,
                              definition_summary, load_gate_definitions,
                              tree_fingerprint, tree_fingerprint_and_count,
                              validate_golden_binding)
from idirector.errors import InvalidError
from idirector.db import Database
from idirector.events import EventLog
from idirector.gates import GateService
from idirector.hosting import (ENV_NAMES, HostingConfig, backup_sqlite,
                               health_report)


class TestGateDefinitions(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "t.db"))
        self.gates = GateService(self.db, EventLog(self.db))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_definitions_load_with_denominators(self):
        self.assertEqual(GATE_DENOMINATORS,
                         {"regression": 80, "buy8": 8, "l43": 30,
                          "gate3": 6, "golden_parity": 6,
                          "gemini_fallback": 5, "browser": 3})
        for gate, denominator in GATE_DENOMINATORS.items():
            self.assertEqual(definition_summary(gate)["denominator"],
                             denominator)
        golden = load_gate_definitions("golden_parity")
        self.assertEqual(golden["denominator"], 6)
        self.assertIn("comparison_rules", golden)
        self.assertIn("tolerances", golden)
        self.assertEqual(
            golden["golden_binding_contract"]["config_field"],
            "golden_parity.binding")
        self.assertEqual(
            golden["golden_binding_contract"]["required_fields"],
            {"reference": "string", "fingerprint": "sha256",
             "file_count": "positive_integer"})

    def test_regression_covers_every_test_module(self):
        # D9: no test module may sit outside the regression gate.
        app_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        modules = {f"tests.{name[:-3]}" for name in
                   os.listdir(os.path.join(app_root, "tests"))
                   if name.startswith("test_") and name.endswith(".py")}
        covered = {d["parameters"]["argv"][-1]
                   for d in load_gate_definitions("regression")
                   if d["kind"] == "command"}
        self.assertEqual(modules - covered, set())

    def test_browser_gate_pins_17_views_18_avatars(self):
        defs = {d["id"]: d for d in load_gate_definitions("browser")}
        self.assertEqual(
            defs["BROWSER-01"]["parameters"]["expected_values"]["view_names"],
            BROWSER_VIEWS)
        self.assertEqual(len(BROWSER_VIEWS), 17)
        self.assertEqual(
            defs["BROWSER-02"]["parameters"]["expected_values"]["avatar_names"],
            BROWSER_AVATARS)
        self.assertEqual(len(BROWSER_AVATARS), 18)

    def test_substituted_trivial_definitions_rejected(self):
        # D3: right count, wrong rows must not load as BUY8.
        trivial = [{"id": f"X-{i}", "title": "x", "kind": "file_exists",
                    "required": True, "owner": "Devon", "verifier": "Clara",
                    "timeout_seconds": 5,
                    "parameters": {"path": "/tmp"}} for i in range(8)]
        path = os.path.join(self.tmp.name, "trivial.json")
        with open(path, "w") as f:
            json.dump(trivial, f)
        with self.assertRaises(InvalidError):
            load_gate_definitions("buy8", path)

    def test_buy04_is_clean_profile_activation_wrong_key_refused(self):
        defs = load_gate_definitions("buy8")
        buy04 = [d for d in defs if d["id"] == "BUY-04"]
        self.assertEqual(len(buy04), 1)
        self.assertIn("Clean-profile", buy04[0]["title"])
        self.assertIn("wrong key is refused", buy04[0]["title"])

    def test_l43_definitions_cover_full_roster(self):
        defs = load_gate_definitions("l43")
        members = {d["parameters"].get("member") for d in defs}
        members.discard(None)
        self.assertEqual(members, set(BUILDER_SEATS))
        self.assertEqual(len(members), 15)

    def test_gates_empty_config_named_blockers_zero_unrun(self):
        for fn, denominator in ((self.gates.run_buy8, 8),
                                (self.gates.run_l43, 30),
                                (self.gates.run_gate3, 6),
                                (self.gates.run_golden_parity, 6),
                                (self.gates.run_gemini_fallback, 5),
                                (self.gates.run_browser, 3)):
            rep = fn({})
            self.assertEqual(rep["status"], "blocked", rep)
            self.assertEqual(rep["counts"]["denominator"], denominator)
            self.assertEqual(rep["counts"]["unrun"], 0)
            self.assertEqual(rep["counts"]["total"], denominator)
            self.assertTrue(rep["blockers"], "blockers must be named, not null")
            self.assertTrue(rep["definitions_path"].endswith(".json"))

    def test_null_definitions_path_falls_back_to_bundled(self):
        cfg = {"buy8": {"definitions_path": None, "expected_count": 8},
               "regression": {"definitions_path": None, "expected_total": None,
                              "candidate_fingerprint": None}}
        rep = self.gates.run_buy8(cfg)
        self.assertIn("gates", rep["definitions_path"])
        self.assertEqual(rep["counts"]["denominator"], 8)

    def _manual_definition(self, evidence, fingerprint):
        return {"id": "M1", "title": "live proof", "kind": "manual_evidence",
                "required": True, "owner": "Devon", "verifier": "Clara",
                "timeout_seconds": 5,
                "parameters": {"blocker": "live evidence owed",
                               "evidence_required": "record",
                               "evidence_path": evidence,
                               "candidate_fingerprint": fingerprint,
                               "required_fields": {"session_id": "string",
                                                   "zip_bytes":
                                                       "positive_integer"},
                               "allowed_evidence_labels": ["clean_profile"]}}

    def _valid_evidence(self, fingerprint, **overrides):
        record = {"check_id": "M1", "candidate_fingerprint": fingerprint,
                  "result": "pass", "recorded_at": "2026-12-17T18:00:00-06:00",
                  "recorded_by": "Devon", "evidence_label": "clean_profile",
                  "session_id": "cs_test_1", "zip_bytes": 1234}
        record.update(overrides)
        return record

    def test_manual_evidence_junk_never_passes(self):
        # D1: 1-byte junk, {"ok": true}, stale fingerprint, wrong check,
        # missing/mistyped fields all stay BLOCKED; only a structured,
        # fingerprint-bound record passes; honest fail is FAIL.
        evidence = os.path.join(self.tmp.name, "ev.json")
        fingerprint = "a" * 64
        definition = self._manual_definition(evidence, fingerprint)
        runner = CheckRunner()
        self.assertEqual(runner.run(definition, {})["status"], "BLOCKED")
        for junk in ("x", json.dumps({"ok": True}),
                     json.dumps(self._valid_evidence("b" * 64)),
                     json.dumps(self._valid_evidence(fingerprint,
                                                     check_id="BUY-03")),
                     json.dumps(self._valid_evidence(fingerprint,
                                                     session_id="")),
                     json.dumps(self._valid_evidence(fingerprint,
                                                     zip_bytes=0)),
                     json.dumps(self._valid_evidence(
                         fingerprint, evidence_label="bench")),
                     json.dumps(self._valid_evidence(
                         fingerprint, stripe_secret="sk_live_nope"))):
            with open(evidence, "w") as f:
                f.write(junk)
            result = runner.run(definition, {})
            self.assertEqual(result["status"], "BLOCKED", junk)
            self.assertTrue(result["details"]["problems"], junk)
        with open(evidence, "w") as f:
            json.dump(self._valid_evidence(fingerprint), f)
        self.assertEqual(runner.run(definition, {})["status"], "PASS")
        with open(evidence, "w") as f:
            json.dump(self._valid_evidence(fingerprint, result="fail"), f)
        self.assertEqual(runner.run(definition, {})["status"], "FAIL")

    def test_fingerprint_verified_against_tree(self):
        app_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        actual = tree_fingerprint(app_root)
        cfg = {"regression": {"candidate_fingerprint": "0" * 64},
               "evidence_root": self.tmp.name}
        rep = self.gates.run_buy8(cfg)
        self.assertEqual(rep["status"], "blocked")
        self.assertEqual(rep["fingerprint"], actual)
        self.assertTrue(any("does not match the tree" in b.get("reason", "")
                            for b in rep["blockers"]))

    def test_gate3_junk_fields_stay_blocked_naming_director_decision(self):
        cfg = {"gate3": {"candidate_package_path": self.tmp.name,
                         "buyer_path_definition": "junk",
                         "cdn_path": "junk",
                         "pyodide_buyer_scope": "junk"},
               "evidence_root": self.tmp.name}
        rep = self.gates.run_gate3(cfg)
        self.assertEqual(rep["status"], "blocked")
        reasons = " ".join(b.get("reason", "") for b in rep["blockers"])
        for field in ("buyer_path_definition", "cdn_path",
                      "pyodide_buyer_scope"):
            self.assertIn(f"Director decision owed: gate3.{field}", reasons)

    def test_l43_subset_roster_never_shrinks_denominator(self):
        cfg = {"l43": {"team_members": ["Elias", "Nobody"],
                       "shared_state_path": self.tmp.name},
               "evidence_root": self.tmp.name}
        rep = self.gates.run_l43(cfg)
        self.assertEqual(rep["counts"]["denominator"], 30)
        self.assertEqual(rep["counts"]["total"], 30)
        self.assertEqual(rep["status"], "blocked")
        roster = [b for b in rep["blockers"]
                  if b.get("field") == "l43.team_members"]
        self.assertTrue(roster and "Nobody" in roster[0]["unknown"])

    def test_http_get_localhost_blocked_not_live(self):
        definition = {"id": "H1", "title": "health", "kind": "http_get",
                      "required": True, "owner": "Devon", "verifier": "Clara",
                      "timeout_seconds": 5,
                      "parameters": {"url": "http://127.0.0.1:9/api/health",
                                     "expected_status": 200,
                                     "expected_body_contains": "ok"}}
        result = CheckRunner().run(definition, {})
        self.assertEqual(result["status"], "BLOCKED")

    def test_golden_junk_evidence_and_tolerance_override_never_pass(self):
        # D2/D3: absent trees + junk gold-04 evidence stays BLOCKED;
        # config tolerances cannot force GOLD-04 pass over a real diff;
        # FAIL outranks BLOCKED in the summary (D7).
        evidence_root = os.path.join(self.tmp.name, "evidence")
        os.makedirs(evidence_root)
        with open(os.path.join(evidence_root, "gold-04.json"), "w") as f:
            f.write("x")
        cfg = {"candidate": {"staging_path": os.path.join(self.tmp.name, "nope"),
                             "golden_path": os.path.join(self.tmp.name, "nope2"),
                             "production_path": self.tmp.name},
               "evidence_root": evidence_root}
        rep = self.gates.run_golden_parity(cfg)
        gold04 = [c for c in rep["checks"] if c["id"] == "GOLD-04"][0]
        self.assertEqual(gold04["status"], "BLOCKED")
        staging = os.path.join(self.tmp.name, "staging")
        golden = os.path.join(self.tmp.name, "golden")
        for path, body in ((staging, "a"), (golden, "b")):
            os.makedirs(path)
            with open(os.path.join(path, "README.md"), "w") as f:
                f.write(body)
        golden_fp, golden_count = tree_fingerprint_and_count(golden)
        cfg = {"candidate": {"staging_path": staging, "golden_path": golden,
                             "production_path": golden},
               "golden_parity": {"binding": {
                                     "reference": "bench-fixture-golden",
                                     "fingerprint": golden_fp,
                                     "file_count": golden_count},
                                 "tolerances": {"differing_files": 999,
                                                "only_in_staging": 999,
                                                "only_in_golden": 999}},
               "evidence_root": evidence_root}
        rep = self.gates.run_golden_parity(cfg)
        gold04 = [c for c in rep["checks"] if c["id"] == "GOLD-04"][0]
        self.assertEqual(gold04["status"], "FAIL")
        self.assertEqual(rep["status"], "fail")  # not masked as blocked
        self.assertTrue(any("overrides are rejected" in b.get("reason", "")
                            for b in rep["blockers"]))
        gold05 = [c for c in rep["checks"] if c["id"] == "GOLD-05"][0]
        self.assertEqual(gold05["status"], "BLOCKED")
        self.assertIn("Director decision owed",
                      gold05["details"]["blocker"])

    def test_golden_binding_unbound_blocked_bound_runnable(self):
        # Unbound: path existence alone never passes GOLD-01 and GOLD-04
        # does not run; every missing binding field is named. Bound with
        # the tree's own fingerprint/file_count: GOLD-01 passes and the
        # GOLD-04 inventory diff runs. GOLD-05 stays BLOCKED throughout
        # (Director record owed, never invented).
        golden = os.path.join(self.tmp.name, "golden")
        staging = os.path.join(self.tmp.name, "staging")
        for path in (golden, staging):
            os.makedirs(path)
            with open(os.path.join(path, "README.md"), "w") as fh:
                fh.write("same")
        evidence_root = os.path.join(self.tmp.name, "evidence")
        os.makedirs(evidence_root)
        base_cfg = {"candidate": {"staging_path": staging,
                                  "golden_path": golden,
                                  "production_path": golden},
                    "evidence_root": evidence_root}
        rep = self.gates.run_golden_parity(dict(base_cfg))
        by_id = {c["id"]: c for c in rep["checks"]}
        self.assertEqual(by_id["GOLD-01"]["status"], "BLOCKED")
        self.assertEqual(by_id["GOLD-04"]["status"], "BLOCKED")
        self.assertEqual(by_id["GOLD-04"]["details"]["binding_status"],
                         "unbound")
        fields = {b.get("field") for b in rep["blockers"]}
        self.assertIn("golden_parity.binding", fields)
        fp, count = tree_fingerprint_and_count(golden)
        cfg = dict(base_cfg)
        cfg["golden_parity"] = {"binding": {
            "reference": "bench-fixture-golden", "fingerprint": fp,
            "file_count": count}}
        rep = self.gates.run_golden_parity(cfg)
        by_id = {c["id"]: c for c in rep["checks"]}
        self.assertEqual(by_id["GOLD-01"]["status"], "PASS")
        self.assertEqual(by_id["GOLD-01"]["details"]["reference"],
                         "bench-fixture-golden")
        self.assertEqual(by_id["GOLD-04"]["status"], "PASS")
        self.assertEqual(by_id["GOLD-04"]["details"]["identical"], 1)
        self.assertEqual(by_id["GOLD-04"]["details"]["differing"], [])
        self.assertEqual(by_id["GOLD-05"]["status"], "BLOCKED")
        self.assertEqual(rep["status"], "blocked")  # GOLD-05/06 still owed

    def test_golden_binding_validation_able_to_fail(self):
        golden = os.path.join(self.tmp.name, "golden")
        os.makedirs(golden)
        with open(os.path.join(golden, "README.md"), "w") as fh:
            fh.write("golden")
        fp, count = tree_fingerprint_and_count(golden)
        good = {"reference": "bench-fixture-golden", "fingerprint": fp,
                "file_count": count}
        self.assertEqual(validate_golden_binding(good, golden)["status"],
                         "bound")
        self.assertEqual(validate_golden_binding(None, golden)["status"],
                         "unbound")
        self.assertEqual(validate_golden_binding(
            {"reference": None, "fingerprint": None, "file_count": None},
            golden)["status"], "unbound")
        for mutant, want in (
                (dict(good, fingerprint="0" * 64), "mismatch"),
                (dict(good, file_count=count + 1), "mismatch"),
                (dict(good, fingerprint="not-a-sha"), "invalid"),
                (dict(good, file_count=0), "invalid"),
                (dict(good, file_count=True), "invalid"),
                (dict(good, reference="  "), "invalid")):
            self.assertEqual(
                validate_golden_binding(mutant, golden)["status"], want,
                mutant)
        self.assertEqual(validate_golden_binding(
            good, os.path.join(self.tmp.name, "missing"))["status"],
            "invalid")
        # Tampering the tree after binding flips bound -> mismatch.
        with open(os.path.join(golden, "README.md"), "w") as fh:
            fh.write("tampered")
        self.assertEqual(validate_golden_binding(good, golden)["status"],
                         "mismatch")

    def test_gate4_rejects_stale_prerequisite_reports(self):
        app_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        fingerprint = tree_fingerprint(app_root)
        stale = {"gate": "buy8", "status": "pass", "checks": [],
                 "blockers": [], "fingerprint": "0" * 64,
                 "evidence_label": "candidate",
                 "counts": {"total": 8, "passed": 8, "failed": 0,
                            "blocked": 0, "unrun": 0, "denominator": 8}}
        self.db.save_gate_report("run-stale", stale)
        cfg = {"regression": {"candidate_fingerprint": fingerprint},
               "evidence_root": self.tmp.name}
        rep = self.gates.run_gate4_packet(cfg)
        self.assertEqual(rep["status"], "held")
        self.assertTrue(rep["ship_blocked"])
        self.assertTrue(any(b.get("gate") == "buy8" and
                            b.get("reason") ==
                            "stale_report_fingerprint_mismatch"
                            for b in rep["blockers"]))

    def test_command_check_honors_cwd_placeholder(self):
        definition = {"id": "C1", "title": "x", "kind": "command",
                      "required": True, "owner": "Devon", "verifier": "Clara",
                      "timeout_seconds": 30,
                      "parameters": {"argv": ["python3", "-c",
                                              "import os,sys; sys.exit(0 if os.path.exists('web/index.html') else 3)"],
                                     "cwd": "{candidate_path}"}}
        app_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        r = CheckRunner().run(definition, {"candidate_path": app_root})
        self.assertEqual(r["status"], "PASS", r)

    def test_unresolved_placeholder_is_named_blocker_not_unrun(self):
        definition = {"id": "P1", "title": "x", "kind": "http_get",
                      "required": True, "owner": "Devon", "verifier": "Clara",
                      "timeout_seconds": 5,
                      "parameters": {"url": "{live_dispatch_endpoint}/api/health",
                                     "expected_status": 200}}
        r = CheckRunner().run(definition, {"live_dispatch_endpoint": None})
        self.assertEqual(r["status"], "BLOCKED")
        self.assertEqual(r["details"]["blockers"][0]["field"],
                         "live_dispatch_endpoint")


class TestHosting(unittest.TestCase):
    def test_env_names_only_and_resolution(self):
        self.assertEqual(ENV_NAMES, (
            "IDIRECTOR_HOST", "IDIRECTOR_PORT", "IDIRECTOR_DB_PATH",
            "IDIRECTOR_BUNDLES_ROOT", "IDIRECTOR_OPEN_ROOT",
            "IDIRECTOR_WEB_ROOT", "IDIRECTOR_CONFIG_PATH"))
        cfg = HostingConfig.from_env({
            "IDIRECTOR_HOST": "0.0.0.0", "IDIRECTOR_PORT": "9001",
            "IDIRECTOR_DB_PATH": "/data/idirector.db",
            "IDIRECTOR_BUNDLES_ROOT": "/data/bundles",
            "IDIRECTOR_OPEN_ROOT": "/data/open",
            "IDIRECTOR_WEB_ROOT": "/srv/web",
            "IDIRECTOR_CONFIG_PATH": "/data/config.json",
        })
        self.assertEqual((cfg.host, cfg.port), ("0.0.0.0", 9001))
        self.assertEqual(cfg.db_path, "/data/idirector.db")
        public = cfg.public_dict()
        for topic in ("tls", "supervision", "backup", "persistent_paths"):
            self.assertTrue(public["notes"][topic], topic)
        with self.assertRaises(ValueError):
            HostingConfig.from_env({"IDIRECTOR_PORT": "not-a-port"})

    def test_deep_health_names_missing_database(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = HostingConfig.from_env({}, overrides={
                "db_path": os.path.join(tmp, "missing.db"),
                "bundles_root": os.path.join(tmp, "bundles"),
                "open_root": os.path.join(tmp, "open"),
                "web_root": os.path.join(
                    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                    "web"),
                "config_path": os.path.join(tmp, "config.json"),
            })
            report = health_report(cfg)
            self.assertEqual(report["status"], "blocked")
            self.assertEqual(report["depth"], "deep")
            self.assertIn("IDIRECTOR_DB_PATH",
                          [b["field"] for b in report["blockers"]])

    def test_sqlite_wal_backup_verified_copy(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "live.db")
            db = Database(src)  # WAL journal mode
            db.create_project("p1", "Title", "Build the thing")
            dest = os.path.join(tmp, "backups", "copy.db")
            result = backup_sqlite(src, dest)
            db.close()
            self.assertEqual(result["integrity_check"], "ok")
            self.assertEqual(result["journal_mode"], "wal")
            self.assertGreater(result["bytes"], 0)
            self.assertEqual(len(result["sha256"]), 64)
            conn = sqlite3.connect(dest)
            try:
                rows = conn.execute("SELECT title FROM projects").fetchall()
            finally:
                conn.close()
            self.assertEqual(rows, [("Title",)])
            with self.assertRaises(ValueError):
                backup_sqlite(src, src)


if __name__ == "__main__":
    unittest.main()
