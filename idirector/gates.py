"""Regression/L43/BUY8/Gate3/browser/fallback/golden/Gate4 packet logic.

Gate-definition repair (leg C, defects D1-D9): denominators and (id, kind)
row sets are pinned in checks.GATE_EXPECTED_ROWS; the candidate fingerprint
is recomputed from the tree itself and a config string that does not match
blocks the gate; manual evidence must be structured and fingerprint-bound
(checks.validate_manual_evidence); unrun/blocked/fail can never summarize
as pass, and fail is never masked by blocked. Missing Director decisions
stay BLOCKED naming the decision owed -- no value is invented here.
Production untouched; Gate 4 is always HELD for Billy.
"""
from __future__ import annotations
import json
import os
import uuid
from typing import Any
from urllib.parse import urlparse

from .db import Database, now_iso
from .events import EventLog
from .errors import BlockedError, InvalidError
from .checks import (BUILDER_SEATS, CheckRunner, GATE_DENOMINATORS,
                     bundled_definitions_path, gates_dir,
                     load_gate_definitions, substitute_placeholders,
                     tree_fingerprint, validate_golden_binding,
                     validate_manual_evidence)
from .inventory import inventory_dir, diff_inventories


class GateService:
    def __init__(self, db: Database, events: EventLog) -> None:
        self.db = db
        self.events = events

    def _config_field(self, config: dict[str, Any], *path: str) -> Any:
        cur: Any = config
        for i, key in enumerate(path):
            if not isinstance(cur, dict) or key not in cur or cur[key] is None:
                field = ".".join(path[: i + 1])
                raise BlockedError(f"config field missing: {field}", field=field)
            cur = cur[key]
        return cur

    def _run_definitions(self, gate: str, defs: list[dict[str, Any]],
                         context: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        runner = CheckRunner()
        results = []
        for d in defs:
            r = runner.run(d, context or {})
            self.db.save_check_result(gate, r)
            results.append(r)
        return results

    # ---- bundled definitions + verified context ----
    def _definitions(self, gate: str, config: dict[str, Any],
                     section: str) -> tuple[Any, str]:
        configured = ((config.get(section) or {}).get("definitions_path")
                      if isinstance(config.get(section), dict) else None)
        path = configured or bundled_definitions_path(gate)
        return load_gate_definitions(gate, path), path

    def _prepare(self, config: dict[str, Any]) -> tuple[dict[str, Any],
                                                         list[dict[str, Any]],
                                                         str]:
        """Build check context with the fingerprint verified against the tree.

        Returns (context, blockers, verified_fingerprint). The context
        candidate_fingerprint is always the recomputed tree fingerprint, so
        manual evidence binds to the actual tree; a missing or mismatching
        config fingerprint is a named blocker and the gate cannot pass.
        Evidence root has no in-tree default (writing evidence inside the
        candidate would change its fingerprint and invite stale evidence):
        unbound evidence_root blocks every manual row by name.
        """
        candidate = config.get("candidate") if isinstance(config.get("candidate"), dict) else {}
        regression = config.get("regression") if isinstance(config.get("regression"), dict) else {}
        gate3 = config.get("gate3") if isinstance(config.get("gate3"), dict) else {}
        l43 = config.get("l43") if isinstance(config.get("l43"), dict) else {}
        app_root = os.path.dirname(gates_dir())
        candidate_path = (regression.get("candidate_path")
                          or candidate.get("staging_path") or app_root)
        blockers: list[dict[str, Any]] = []
        verified_fp = ""
        try:
            verified_fp = tree_fingerprint(candidate_path)
        except BlockedError as e:
            blockers.append({"field": "candidate_path", "reason": e.message})
        configured_fp = regression.get("candidate_fingerprint")
        if not configured_fp:
            blockers.append({"field": "regression.candidate_fingerprint",
                             "reason": "candidate fingerprint missing; gate is unbound"})
        elif verified_fp and configured_fp != verified_fp:
            blockers.append({
                "field": "regression.candidate_fingerprint",
                "reason": "candidate fingerprint does not match the tree",
                "configured": configured_fp, "tree": verified_fp})
        evidence_root = config.get("evidence_root")
        if not evidence_root:
            blockers.append({"field": "evidence_root",
                             "reason": "evidence_root unbound; bind a fresh "
                                       "external evidence root (no in-tree default)"})
        elif verified_fp and os.path.abspath(str(evidence_root)).startswith(
                os.path.abspath(candidate_path) + os.sep):
            blockers.append({"field": "evidence_root",
                             "reason": "evidence_root is inside the candidate "
                                       "tree; evidence must live outside it"})
            evidence_root = None
        context = {
            "candidate_path": candidate_path,
            "candidate_fingerprint": verified_fp or None,
            "evidence_root": evidence_root,
            "live_dispatch_endpoint": gate3.get("live_dispatch_endpoint"),
            "candidate_package_path": gate3.get("candidate_package_path"),
            "shared_state_path": l43.get("shared_state_path"),
            "golden_path": candidate.get("golden_path"),
            "staging_path": candidate.get("staging_path"),
            "production_path": candidate.get("production_path"),
        }
        return context, blockers, verified_fp

    def _blocked_definitions(self, gate: str, e: BlockedError,
                             fingerprint_value: str) -> dict[str, Any]:
        return self._summarize(gate, [], fingerprint_value,
                               [{"field": e.details.get("field", f"{gate}.definitions_path"),
                                 "reason": e.message}],
                               denominator=GATE_DENOMINATORS.get(gate))

    def _summarize(self, gate: str, results: list[dict[str, Any]], fingerprint_value: str,
                   blockers: list[dict[str, Any]] | None = None,
                   denominator: int | None = None,
                   definitions_path: str | None = None) -> dict[str, Any]:
        # D7: fail outranks blocked (a FAIL row is never masked), and
        # pass requires every pinned row accounted for and passing:
        # unrun/blocked/fail/short-count can never summarize as pass.
        total = len(results)
        passed = sum(1 for r in results if r["status"] == "PASS")
        failed = sum(1 for r in results if r["status"] == "FAIL")
        blocked = sum(1 for r in results if r["status"] == "BLOCKED")
        unrun = sum(1 for r in results if r["status"] == "UNRUN")
        denominator = GATE_DENOMINATORS.get(gate, denominator)
        blockers = list(blockers or [])
        if denominator is not None and total != denominator:
            blockers.append({"reason": "row_count_mismatch",
                             "denominator": denominator, "total": total})
        if failed:
            status = "fail"
        elif blockers or blocked or unrun or total == 0:
            status = "blocked"
            if total == 0 and not blockers:
                blockers.append({"reason": "no_checks_ran"})
        elif denominator is not None and passed == denominator:
            status = "pass"
        else:
            status = "blocked"
            blockers.append({"reason": "not_all_rows_passed",
                             "passed": passed, "denominator": denominator})
        report = {
            "gate": gate,
            "status": status,
            "checks": results,
            "blockers": blockers,
            "fingerprint": fingerprint_value,
            "evidence_label": "candidate",
            "counts": {"total": total, "passed": passed, "failed": failed,
                       "blocked": blocked, "unrun": unrun,
                       "denominator": denominator if denominator is not None else total},
            "definitions_path": definitions_path,
        }
        run_id = f"run-{uuid.uuid4().hex[:12]}"
        self.db.save_gate_report(run_id, report)
        self.events.record("gate.run", "Operator", "gate", gate,
                           {"status": status, "passed": passed, "total": total})
        return report

    def _run_gate(self, gate: str, config: dict[str, Any], section: str,
                  extra_blockers: list[dict[str, Any]] | None = None
                  ) -> dict[str, Any]:
        context, blockers, fp = self._prepare(config)
        blockers.extend(extra_blockers or [])
        try:
            defs, path = self._definitions(gate, config, section)
        except BlockedError as e:
            return self._blocked_definitions(gate, e, fp)
        results = self._run_definitions(gate, defs, context)
        return self._summarize(gate, results, fp, blockers,
                               denominator=GATE_DENOMINATORS[gate],
                               definitions_path=path)

    # ---- regression (pinned denominator, all test modules covered) ----
    def run_regression(self, config: dict[str, Any]) -> dict[str, Any]:
        section = config.get("regression") if isinstance(config.get("regression"), dict) else {}
        expected_total = section.get("expected_total") or GATE_DENOMINATORS["regression"]
        if expected_total != GATE_DENOMINATORS["regression"]:
            raise InvalidError(
                f"regression denominator is exactly "
                f"{GATE_DENOMINATORS['regression']} accounted rows, got {expected_total}",
                {"expected_total": expected_total})
        return self._run_gate("regression", config, "regression")

    # ---- L43: full 15-builder roster, denominator fixed at 30 (D4) ----
    def run_l43(self, config: dict[str, Any]) -> dict[str, Any]:
        section = config.get("l43") if isinstance(config.get("l43"), dict) else {}
        mode = section.get("mode") or "parallel_team"
        if mode != "parallel_team":
            raise BlockedError(
                "L43 solo pass cannot satisfy gate; mode must be parallel_team",
                field="l43.mode",
            )
        blockers: list[dict[str, Any]] = []
        team_members = section.get("team_members")
        if team_members:
            # A subset/unknown/duplicate roster is a named blocker; the
            # denominator never shrinks to fit the config.
            if not isinstance(team_members, list):
                blockers.append({"field": "l43.team_members",
                                 "reason": "team_members must list all 15 builder seats"})
            else:
                missing = [s for s in BUILDER_SEATS if s not in team_members]
                extra = [s for s in team_members if s not in BUILDER_SEATS]
                dupes = sorted({s for s in team_members
                                if team_members.count(s) > 1})
                if missing or extra or dupes:
                    blockers.append({
                        "field": "l43.team_members",
                        "reason": "L43 roster is pinned to all 15 builder seats",
                        "missing": missing, "unknown": extra,
                        "duplicates": dupes})
        shared = section.get("shared_state_path")
        if not shared:
            blockers.append({"field": "l43.shared_state_path",
                             "reason": "shared state path missing; parallel evidence unbound"})
        elif not os.path.exists(str(shared)):
            # D5: any non-empty string used to clear this; the shared state
            # must actually exist, and each seat's evidence must name it.
            blockers.append({"field": "l43.shared_state_path",
                             "reason": f"shared state path does not exist: {shared}"})
        return self._run_gate("l43", config, "l43", blockers)

    # ---- BUY8 ----
    def run_buy8(self, config: dict[str, Any]) -> dict[str, Any]:
        section = config.get("buy8") if isinstance(config.get("buy8"), dict) else {}
        expected_count = section.get("expected_count") or GATE_DENOMINATORS["buy8"]
        if expected_count != GATE_DENOMINATORS["buy8"]:
            raise InvalidError("BUY8 must be exactly eight checks",
                               {"expected_count": expected_count})
        return self._run_gate("buy8", config, "buy8")

    # ---- Gate 3 (D5: undefined fields cannot be cleared by junk) ----
    def run_gate3(self, config: dict[str, Any]) -> dict[str, Any]:
        context, blockers, fp = self._prepare(config)
        section = config.get("gate3") if isinstance(config.get("gate3"), dict) else {}
        package = section.get("candidate_package_path")
        if not package:
            blockers.append({"field": "gate3.candidate_package_path",
                             "reason": "config field missing: gate3.candidate_package_path"})
        elif not os.path.exists(str(package)):
            blockers.append({"field": "gate3.candidate_package_path",
                             "reason": f"candidate package does not exist: {package}"})
        endpoint = section.get("live_dispatch_endpoint")
        if not endpoint:
            blockers.append({"field": "gate3.live_dispatch_endpoint",
                             "reason": "config field missing: gate3.live_dispatch_endpoint"})
        else:
            host = (urlparse(str(endpoint)).hostname or "").lower()
            if not str(endpoint).startswith(("http://", "https://")) or \
                    host in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
                blockers.append({"field": "gate3.live_dispatch_endpoint",
                                 "reason": "live dispatch endpoint must be a "
                                           "non-loopback http(s) URL"})
        # buyer_path_definition / cdn_path / pyodide_buyer_scope had no
        # defined satisfying value: any non-empty string cleared them.
        # They now require a recorded Director decision bound to this
        # candidate; absent that, BLOCKED naming the decision owed.
        for field in ("buyer_path_definition", "cdn_path",
                      "pyodide_buyer_scope"):
            value = section.get(field)
            ok = (isinstance(value, dict)
                  and isinstance(value.get("definition"), str)
                  and bool(value["definition"].strip())
                  and isinstance(value.get("director_decision_ref"), str)
                  and bool(value["director_decision_ref"].strip())
                  and fp and value.get("candidate_fingerprint") == fp)
            if not ok:
                blockers.append({
                    "field": f"gate3.{field}",
                    "reason": f"Director decision owed: gate3.{field} must be "
                              f"a recorded decision {{definition, "
                              f"director_decision_ref, candidate_fingerprint}} "
                              f"bound to the verified candidate fingerprint; "
                              f"a bare value does not clear it"})
        try:
            defs, path = self._definitions("gate3", config, "gate3")
        except BlockedError as e:
            return self._blocked_definitions("gate3", e, fp)
        results = self._run_definitions("gate3", defs, context)
        return self._summarize("gate3", results, fp, blockers,
                               denominator=GATE_DENOMINATORS["gate3"],
                               definitions_path=path)

    # ---- browser views/avatars/clean-render (D9: gate now exists) ----
    def run_browser(self, config: dict[str, Any]) -> dict[str, Any]:
        return self._run_gate("browser", config, "browser")

    # ---- forced Gemini fallback ----
    def run_gemini_fallback(self, config: dict[str, Any]) -> dict[str, Any]:
        section = config.get("gemini_fallback") if isinstance(config.get("gemini_fallback"), dict) else {}
        if section.get("staging_only") is False:
            raise BlockedError("gemini_fallback.staging_only must be true",
                               field="gemini_fallback.staging_only")
        blockers: list[dict[str, Any]] = []
        if not section.get("forced_failure_method"):
            blockers.append({"field": "gemini_fallback.forced_failure_method",
                             "reason": "forced failure method missing"})
        return self._run_gate("gemini_fallback", config, "gemini_fallback",
                              blockers)

    # ---- golden parity (D2/D3: GOLD-04 runner-computed, no junk pass,
    # no config tolerance override; GOLD-05 is the only source of
    # allowed differences, GOLD-06 cannot pass over a failing diff) ----
    def run_golden_parity(self, config: dict[str, Any]) -> dict[str, Any]:
        context, blockers, fp = self._prepare(config)
        try:
            bundle, path = self._definitions("golden_parity", config,
                                             "golden_parity")
        except BlockedError as e:
            return self._blocked_definitions("golden_parity", e, fp)
        section = config.get("golden_parity") if isinstance(config.get("golden_parity"), dict) else {}
        if section.get("comparison_rules") or section.get("tolerances"):
            blockers.append({
                "field": "golden_parity.comparison_rules/tolerances",
                "reason": "config comparison_rules/tolerances overrides are "
                          "rejected; only a valid GOLD-05 Director decision "
                          "record may supply allowed_differences/tolerances"})
        candidate = config.get("candidate") if isinstance(config.get("candidate"), dict) else {}
        for field in ("golden_path", "production_path", "staging_path"):
            if not candidate.get(field):
                blockers.append({"field": f"candidate.{field}",
                                 "reason": f"candidate.{field} missing; golden parity unbound"})
        # Golden binding mechanism: GOLD-01 passes only when the bound
        # reference/fingerprint/file_count verify against the materialized
        # golden tree; unbound/invalid is honest BLOCKED naming each field,
        # a well-formed binding over the wrong tree is FAIL. GOLD-04's
        # inventory diff is runnable only once bound. GOLD-05 stays a
        # separate Billy/Director record; nothing is invented here.
        binding = validate_golden_binding(section.get("binding"),
                                          candidate.get("golden_path"))
        if binding["status"] in ("unbound", "invalid"):
            blockers.extend(binding["problems"])
        defs = bundle["checks"]
        results = self._run_definitions("golden_parity", defs, context)
        by_id = {r["id"]: r for r in results}
        gold01 = by_id["GOLD-01"]
        if binding["status"] == "bound":
            gold01["status"] = "PASS"
            gold01["evidence_label"] = "golden_binding"
            gold01["details"] = {"reference": binding["reference"],
                                 "fingerprint": binding["fingerprint"],
                                 "file_count": binding["file_count"],
                                 "golden_path": candidate.get("golden_path")}
        elif binding["status"] == "mismatch":
            gold01["status"] = "FAIL"
            gold01["evidence_label"] = "golden_binding"
            gold01["details"] = {"blocker": "bound golden fingerprint/"
                                            "file_count do not match the "
                                            "materialized golden tree",
                                 "problems": binding["problems"]}
        else:
            gold01["status"] = "BLOCKED"
            gold01["evidence_label"] = "blocked_evidence_owed"
            gold01["details"] = {"blocker": "golden artifact unbound; "
                                            "GOLD-01 cannot pass on path "
                                            "existence alone",
                                 "problems": binding["problems"]}
        self.db.save_check_result("golden_parity", gold01)
        staging_path, golden_path = candidate.get("staging_path"), candidate.get("golden_path")
        diff = None
        if binding["status"] == "bound" and staging_path and golden_path \
                and os.path.isdir(staging_path) \
                and os.path.isdir(golden_path):
            diff = diff_inventories(inventory_dir(staging_path),
                                    inventory_dir(golden_path))
            # Allowed differences/tolerances come only from a structured,
            # fingerprint-bound GOLD-05 Director decision record.
            allowed: list[str] = []
            tolerances = {"differing_files": 0, "only_in_staging": 0,
                          "only_in_golden": 0}
            if by_id.get("GOLD-05", {}).get("status") == "PASS":
                decision = self._read_evidence(defs, "GOLD-05", context)
                # decision="none" approves nothing: any allowed list or
                # tolerances riding along are ignored, never applied.
                if decision and decision.get("decision") == "allowed_differences_approved":
                    allowed = [str(p) for p in
                               decision.get("allowed_differences") or []]
                    raw_tol = decision.get("tolerances") or {}
                    for key in tolerances:
                        value = raw_tol.get(key, 0)
                        if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
                            tolerances[key] = value
            disallowed = [p for p in diff["differing"] if p not in allowed]
            only_staging = diff.get("only_a", [])
            only_golden = diff.get("only_b", [])
            # A Director-approved allowed list names exact paths in any
            # bucket (differing / only-in-staging / only-in-golden);
            # tolerances then apply only to what remains unapproved.
            unapproved_staging = [p for p in only_staging if p not in allowed]
            unapproved_golden = [p for p in only_golden if p not in allowed]
            ok = (len(disallowed) <= tolerances["differing_files"]
                  and len(unapproved_staging) <= tolerances["only_in_staging"]
                  and len(unapproved_golden) <= tolerances["only_in_golden"])
            if disallowed or unapproved_staging or unapproved_golden:
                blockers.append({"reason": "disallowed_differences",
                                 "paths": disallowed,
                                 "only_in_staging": unapproved_staging,
                                 "only_in_golden": unapproved_golden})
            row = by_id["GOLD-04"]
            row["status"] = "PASS" if ok else "FAIL"
            row["evidence_label"] = "inventory_diff"
            row["details"] = {"identical": len(diff.get("identical", [])),
                              "differing": diff["differing"],
                              "only_in_staging": only_staging,
                              "only_in_golden": only_golden,
                              "allowed_differences": allowed,
                              "tolerances": tolerances}
            self.db.save_check_result("golden_parity", row)
        else:
            # D2: absent trees previously fell back to manual evidence, so
            # a junk file passed GOLD-04 with no diff computed. Now BLOCKED.
            row = by_id["GOLD-04"]
            row["status"] = "BLOCKED"
            row["evidence_label"] = "blocked_evidence_owed"
            row["details"] = {
                "blocker": "golden binding not bound or golden/staging "
                           "trees missing; inventory diff cannot be "
                           "computed and an evidence file never "
                           "passes GOLD-04",
                "binding_status": binding["status"],
                "binding_problems": binding["problems"],
                "staging_path": staging_path, "golden_path": golden_path}
            self.db.save_check_result("golden_parity", row)
        # GOLD-06 verdict must agree with the computed diff and cannot
        # pass while GOLD-04 fails/blocks.
        gold06 = by_id.get("GOLD-06", {})
        if gold06.get("status") == "PASS":
            verdict = self._read_evidence(defs, "GOLD-06", context) or {}
            counts_match = diff is not None and (
                verdict.get("identical") == len(diff.get("identical", []))
                and verdict.get("differing") == len(diff["differing"])
                and verdict.get("only_in_staging") == len(diff.get("only_a", []))
                and verdict.get("only_in_golden") == len(diff.get("only_b", [])))
            if by_id["GOLD-04"]["status"] != "PASS" or not counts_match:
                gold06["status"] = "BLOCKED"
                gold06["evidence_label"] = "blocked_evidence_owed"
                gold06["details"] = {
                    "blocker": "GOLD-06 verdict does not match the computed "
                               "diff or GOLD-04 has not passed",
                    "gold04_status": by_id["GOLD-04"]["status"],
                    "counts_match": counts_match}
                self.db.save_check_result("golden_parity", gold06)
        return self._summarize("golden_parity", results, fp, blockers,
                               denominator=GATE_DENOMINATORS["golden_parity"],
                               definitions_path=path)

    def _read_evidence(self, defs: list[dict[str, Any]], check_id: str,
                       context: dict[str, Any]) -> dict[str, Any] | None:
        """Read a manual-evidence file only if it fully validates."""
        for d in defs:
            if d["id"] != check_id:
                continue
            substituted, unresolved = substitute_placeholders(d, context)
            if unresolved:
                return None
            evidence_path = (substituted.get("parameters") or {}).get(
                "evidence_path")
            try:
                with open(evidence_path, "r", encoding="utf-8") as f:
                    evidence = json.load(f)
            except (OSError, ValueError, TypeError):
                return None
            if validate_manual_evidence(substituted, evidence):
                return None
            return evidence
        return None

    # ---- Gate 4 ----
    def run_gate4_packet(self, config: dict[str, Any]) -> dict[str, Any]:
        """Gate 4 is HELD for Billy's exact full fingerprint. Never auto-approved.

        Prerequisites must be pass reports bound to this exact verified
        tree fingerprint with the full pinned denominator passing and zero
        unrun; a stale pass from another candidate counts for nothing.
        """
        _context, fp_blockers, verified_fp = self._prepare(config)
        configured_fp = self._config_field(config, "regression",
                                           "candidate_fingerprint")
        prerequisites = ("regression", "l43", "buy8", "gate3", "browser",
                         "gemini_fallback", "golden_parity")
        gate_reports = {name: self.db.get_gate_report(name)
                        for name in prerequisites}
        blockers: list[dict[str, Any]] = list(fp_blockers)
        for name, rep in gate_reports.items():
            if rep is None:
                blockers.append({"gate": name, "reason": "not_run"})
                continue
            counts = rep.get("counts") or {}
            if rep.get("fingerprint") != verified_fp or not verified_fp:
                blockers.append({
                    "gate": name,
                    "reason": "stale_report_fingerprint_mismatch",
                    "report_fingerprint": rep.get("fingerprint"),
                    "candidate_fingerprint": verified_fp})
            elif rep["status"] != "pass":
                blockers.append({"gate": name,
                                 "reason": f"status={rep['status']}",
                                 "counts": counts})
            elif counts.get("passed") != GATE_DENOMINATORS[name] \
                    or counts.get("denominator") != GATE_DENOMINATORS[name] \
                    or counts.get("unrun") != 0 \
                    or counts.get("failed") != 0 \
                    or counts.get("blocked") != 0:
                blockers.append({"gate": name,
                                 "reason": "counts_not_full_pass",
                                 "counts": counts})
        report = {
            "gate": "gate4",
            "status": "held",
            "checks": [],
            "blockers": blockers,
            "fingerprint": verified_fp or configured_fp,
            "evidence_label": "held_for_billy",
            "candidate_fingerprint": verified_fp or configured_fp,
            "configured_fingerprint": configured_fp,
            "authorship": "DeepSeek-authored code is not iDIRECTOR team proof, Everest proof, or Jewel-authored work.",
            "prerequisites": gate_reports,
            "production_untouched": True,
            "ship_blocked": True,
        }
        run_id = f"run-{uuid.uuid4().hex[:12]}"
        self.db.save_gate_report(run_id, report)
        self.events.record("gate.held", "Operator", "gate", "gate4",
                           {"fingerprint": verified_fp,
                            "blockers": len(blockers)})
        return report

    def get_gate(self, gate: str) -> dict[str, Any]:
        rep = self.db.get_gate_report(gate)
        if rep is None:
            return {"gate": gate, "status": "not_run", "checks": [],
                    "blockers": [], "fingerprint": "", "evidence_label": "not_run"}
        return rep
