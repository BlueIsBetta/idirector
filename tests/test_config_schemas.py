import json
import os
import tempfile
import unittest

from idirector.config import default_config, load_config, write_config
from idirector.schemas import validate_config, validate_contract, validate_file_record
from idirector.errors import InvalidError, BlockedError
from idirector.config import require_config_field


class TestConfigSchemas(unittest.TestCase):
    def test_default_config_validates(self):
        cfg = default_config()
        validate_config(cfg)

    def test_write_and_load_config(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "config.json")
            write_config(p, default_config())
            loaded = load_config(p)
            self.assertEqual(loaded["schema_version"], "1.0")

    def test_missing_field_blocked(self):
        cfg = default_config()
        with self.assertRaises(BlockedError) as ctx:
            require_config_field(cfg, "connectors", "http", "base_url")
        self.assertEqual(ctx.exception.details.get("field"), "connectors.http.base_url")

    def test_null_field_blocked(self):
        cfg = default_config()
        with self.assertRaises(BlockedError):
            require_config_field(cfg, "regression", "expected_total")

    def test_contract_owner_verifier_distinct(self):
        c = {
            "schema_version": "1.0", "contract_id": "c1", "kind": "dispatch",
            "project_id": "p1", "task_id": None, "from_seat": "Operator",
            "to_seat": "Elias", "owner": "Elias", "verifier": "Elias",
            "plain_director_view": "x", "machine_payload": {},
            "inputs": [], "outputs": [], "acceptance": [],
            "evidence_required": [], "unknowns": [], "revision": 0,
        }
        with self.assertRaises(InvalidError):
            validate_contract(c)

    def test_file_record_sha_length(self):
        with self.assertRaises(InvalidError):
            validate_file_record({"path": "a", "bytes": 1, "sha256": "short",
                                  "owner": "Elias", "status": "owned", "authorship": "x"})


if __name__ == "__main__":
    unittest.main()
