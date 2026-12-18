import os
import tempfile
import unittest

from idirector.db import Database
from idirector.memory import MemoryService
from idirector.agentfs import AgentFS
from idirector.errors import InvalidError, UnsafeError


class TestMemoryAgentFS(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "test.db"))
        self.memory = MemoryService(self.db)
        self.agentfs = AgentFS(self.db)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_memory_pack_provenance(self):
        self.memory.add_document("Build notes", "We will build a bundle with tests.")
        self.memory.add_document("Review notes", "Review verdict was Works with 5/5 evidence.")
        packed = self.memory.pack("build bundle tests", budget=200)
        self.assertGreaterEqual(len(packed["items"]), 1)
        self.assertTrue(packed["provenance"])

    def test_memory_budget_caps(self):
        for i in range(20):
            self.memory.add_document(f"doc{i}", "build " * 500)
        packed = self.memory.pack("build", budget=50)
        self.assertLessEqual(packed["tokens_used"], 50 + 100)

    def test_memory_audit_reports_wired(self):
        self.memory.add_document("T", "content about idirector")
        audit = self.memory.audit()
        self.assertEqual(audit["state"], "wired")
        self.assertTrue(audit["provenance_emitted"])

    def test_agentfs_path_traversal_rejected(self):
        with self.assertRaises(UnsafeError):
            self.agentfs.put_file("Elias", "../etc/passwd", "x", owner="Elias")

    def test_agentfs_absolute_path_rejected(self):
        with self.assertRaises(UnsafeError):
            self.agentfs.put_file("Elias", "/etc/passwd", "x", owner="Elias")

    def test_agentfs_put_and_get(self):
        rec = self.agentfs.put_file("Elias", "notes.md", "hello", owner="Elias")
        got = self.agentfs.get_file("Elias", "notes.md")
        self.assertEqual(got["content"], "hello")
        self.assertEqual(rec["revision"], 0)
        rec2 = self.agentfs.put_file("Elias", "notes.md", "hello2", owner="Elias")
        self.assertEqual(rec2["revision"], 1)

    def test_agentfs_unknown_seat_rejected(self):
        with self.assertRaises(InvalidError):
            self.agentfs.list_files("NotASeat")


if __name__ == "__main__":
    unittest.main()
