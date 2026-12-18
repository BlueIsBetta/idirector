import unittest

from idirector.augmentation import augment_intent
from idirector.contracts import build_contract, reject_prose_only, validate_manifest_matches
from idirector.errors import InvalidError


class TestAugmentationContracts(unittest.TestCase):
    def test_unknown_endpoint_flagged(self):
        res = augment_intent("Build an API integration with the service")
        kinds = {u["kind"] for u in res["unknowns"]}
        self.assertIn("endpoint", kinds)

    def test_unknown_key_flagged(self):
        res = augment_intent("Use my API key to connect")
        kinds = {u["kind"] for u in res["unknowns"]}
        self.assertIn("key", kinds)

    def test_empty_intent_rejected(self):
        with self.assertRaises(InvalidError):
            augment_intent("")

    def test_prose_only_rejected(self):
        with self.assertRaises(InvalidError):
            reject_prose_only([], "here is the code")

    def test_manifest_mismatch(self):
        files = [{"path": "a.py", "bytes": 3, "sha256": "a" * 64}]
        manifest = [{"path": "a.py", "bytes": 4, "sha256": "a" * 64}]
        with self.assertRaises(InvalidError):
            validate_manifest_matches(files, manifest)

    def test_contract_build_valid(self):
        c = build_contract(
            "dispatch", "p1", "Operator", "Elias", "Elias", "Clara",
            "plain", {"x": 1}, "c1",
        )
        self.assertEqual(c["kind"], "dispatch")


if __name__ == "__main__":
    unittest.main()
