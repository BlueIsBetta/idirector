"""Wave 0 plan validator tests: valid plan passes, every named rule can fail."""
import copy
import unittest

from idirector.errors import InvalidError
from idirector.models import BUILDER_SEATS
from idirector.plan import plan_complete, plan_sha256, ready_tasks, validate_plan
from idirector.schemas import CONTRACT_KINDS


def valid_plan():
    files = []
    for i, seat in enumerate(BUILDER_SEATS):
        verifier = BUILDER_SEATS[(i + 1) % len(BUILDER_SEATS)]
        files.append({
            "path": "index.html" if i == 0 else f"src/part-{i}.py",
            "organ": "core", "owner": seat, "verifier": verifier,
            "kind": "text", "est_bytes": 1000,
            "depends_on": [] if i == 0 else ["index.html"],
            "interface_refs": ["core.v1"],
            "acceptance": ["does the named thing"],
        })
    return {
        "schema_version": "1.0", "plan_id": "plan-1", "project_id": "proj-1",
        "entry": "index.html",
        "organs": [{"name": "core", "owner": "Elias", "verifier": "Soren",
                    "acceptance": ["core works"]}],
        "files": files, "assets": [],
        "budgets": {"max_waves": 24, "max_calls": 600,
                    "max_repairs_per_task": 2, "max_est_bytes": 100000},
        "unknowns": [{"question": "host?", "owner": "Owen"}],
    }


def rules(plan, **kw):
    try:
        validate_plan(plan, **kw)
    except InvalidError as exc:
        return {e["rule"] for e in exc.details["errors"]}
    return set()


class PlanValidatorTests(unittest.TestCase):
    def test_valid_plan_passes_and_freezes(self):
        plan = valid_plan()
        out = validate_plan(plan)
        self.assertEqual(out["plan_sha256"], plan_sha256(plan))
        self.assertEqual(out["est_total_bytes"], 15000)
        reordered = dict(reversed(list(plan.items())))
        self.assertEqual(plan_sha256(reordered), plan_sha256(plan))

    def test_plan_is_a_contract_kind(self):
        self.assertIn("plan", CONTRACT_KINDS)

    def test_duplicate_path_rejected(self):
        plan = valid_plan(); plan["files"][1]["path"] = "index.html"
        self.assertIn("duplicate_path", rules(plan))

    def test_owner_equals_verifier_rejected(self):
        plan = valid_plan()
        plan["files"][0]["verifier"] = plan["files"][0]["owner"]
        self.assertIn("owner_equals_verifier", rules(plan))

    def test_management_seat_cannot_own(self):
        for seat in ("Director", "Assistant", "Operator", "Nobody"):
            plan = valid_plan(); plan["files"][0]["owner"] = seat
            self.assertIn("seat_not_builder", rules(plan), seat)

    def test_seat_owning_nothing_rejected(self):
        plan = valid_plan()
        plan["files"] = [f for f in plan["files"] if f["owner"] != "Nova"]
        self.assertIn("seat_owns_nothing", rules(plan))

    def test_seat_verifying_nothing_rejected(self):
        plan = valid_plan()
        for f in plan["files"]:
            if f["verifier"] == "Nova":
                f["verifier"] = "Leo"
        self.assertIn("seat_verifies_nothing", rules(plan))

    def test_dependency_cycle_and_unplanned_rejected(self):
        plan = valid_plan()
        plan["files"][0]["depends_on"] = ["src/part-1.py"]
        self.assertIn("dependency_cycle", rules(plan))
        plan = valid_plan()
        plan["files"][1]["depends_on"] = ["src/ghost.py"]
        self.assertIn("dependency_unplanned", rules(plan))

    def test_entry_not_planned_rejected(self):
        plan = valid_plan(); plan["entry"] = "main.py"
        self.assertIn("entry_not_planned", rules(plan))

    def test_unsafe_paths_rejected(self):
        for bad in ("../escape.py", "/abs.py", "a\\b.py", "a//b.py",
                    "x/__pycache__/y.pyc", "C:/win.py"):
            plan = valid_plan(); plan["files"][1]["path"] = bad
            self.assertIn("unsafe_path", rules(plan), bad)

    def test_blob_ref_fails_closed_without_registry(self):
        plan = valid_plan()
        plan["files"][1].update(kind="pinned", ref="avatar-pack/maya-v3")
        self.assertIn("blob_ref_unresolvable", rules(plan))
        self.assertEqual(rules(plan, registry_refs={"avatar-pack/maya-v3"}),
                         set())

    def test_vendored_asset_needs_license_and_ref(self):
        plan = valid_plan()
        plan["assets"] = [{"path": "lib/oss.wasm", "source": "vendored",
                           "ref": "oss@pin", "owner": "Zoe",
                           "verifier": "Tessa", "est_bytes": 10}]
        self.assertIn("asset_license_missing",
                      rules(plan, registry_refs={"oss@pin"}))
        plan["assets"][0]["license"] = "MIT"
        self.assertEqual(rules(plan, registry_refs={"oss@pin"}), set())

    def test_budget_exceeded_and_repairs_capped(self):
        plan = valid_plan(); plan["budgets"]["max_est_bytes"] = 100
        self.assertIn("budget_exceeded", rules(plan))
        self.assertIn("budget_exceeded",
                      rules(valid_plan(), approved_max_est_bytes=100))
        plan = valid_plan(); plan["budgets"]["max_repairs_per_task"] = 3
        self.assertIn("budget_invalid", rules(plan))

    def test_ready_and_complete_are_exact(self):
        plan = validate_plan(valid_plan())
        self.assertEqual(ready_tasks(plan, []), ["index.html"])
        rest = ready_tasks(plan, ["index.html"])
        self.assertEqual(len(rest), 14)
        all_paths = [f["path"] for f in plan["files"]]
        self.assertFalse(plan_complete(plan, all_paths[:-1]))
        self.assertTrue(plan_complete(plan, all_paths))
        self.assertFalse(plan_complete({"files": [], "assets": []}, []))

    def test_mutation_changes_frozen_sha(self):
        plan = valid_plan(); before = plan_sha256(plan)
        plan["files"][0]["est_bytes"] += 1
        self.assertNotEqual(plan_sha256(plan), before)


if __name__ == "__main__":
    unittest.main()
