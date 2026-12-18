import json
import os
import tempfile
import unittest

from idirector.db import Database
from idirector.events import EventLog
from idirector.inventory import inventory_dir, diff_inventories
from idirector.remint import remint_directory, load_manifest, changed_paths, fingerprint
from idirector.rollback import RollbackService
from idirector.errors import InvalidError


class TestInventoryRemintRollback(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "test.db"))
        self.events = EventLog(self.db)
        self.rb = RollbackService(self.db, self.events)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def _mk(self, name, files):
        d = os.path.join(self.tmp.name, name)
        os.makedirs(d, exist_ok=True)
        for fn, content in files.items():
            with open(os.path.join(d, fn), "w") as f:
                f.write(content)
        return d

    def test_inventory_counts(self):
        d = self._mk("a", {"x.py": "1", "y.py": "2"})
        inv = inventory_dir(d)
        self.assertEqual(inv["count"], 2)

    def test_diff_identical_and_differing(self):
        a = self._mk("a", {"x.py": "1"})
        b = self._mk("b", {"x.py": "2"})
        diff = diff_inventories(inventory_dir(a), inventory_dir(b))
        self.assertEqual(diff["counts"]["differing"], 1)

    def test_remint_writes_manifest(self):
        d = self._mk("a", {"x.py": "1"})
        out = os.path.join(self.tmp.name, "manifest.json")
        m = remint_directory(d, manifest_path=out)
        self.assertIn("fingerprint", m)
        loaded = load_manifest(out)
        self.assertEqual(loaded["fingerprint"], m["fingerprint"])

    def test_changed_paths_detects_added(self):
        d1 = self._mk("d1", {"x.py": "1"})
        d2 = self._mk("d2", {"x.py": "1", "y.py": "2"})
        m1 = remint_directory(d1)
        m2 = remint_directory(d2)
        ch = changed_paths(m1, m2)
        self.assertEqual(ch["counts"]["added"], 1)

    def test_rollback_snapshot_and_restore(self):
        staging = self._mk("staging", {"x.py": "orig"})
        backup_root = os.path.join(self.tmp.name, "backups")
        os.makedirs(backup_root, exist_ok=True)
        rec = self.rb.snapshot(staging, "test", backup_root)
        with open(os.path.join(staging, "x.py"), "w") as f:
            f.write("modified")
        result = self.rb.restore(rec["id"], backup_root)
        self.assertTrue(result["restored"])
        with open(os.path.join(staging, "x.py")) as f:
            self.assertEqual(f.read(), "orig")

    def test_remint_fingerprint_changes_when_file_changes(self):
        d = self._mk("a", {"x.py": "1"})
        m1 = remint_directory(d)
        with open(os.path.join(d, "x.py"), "w") as f:
            f.write("2")
        m2 = remint_directory(d)
        self.assertNotEqual(m1["fingerprint"], m2["fingerprint"])


if __name__ == "__main__":
    unittest.main()
