import os
import tempfile
import unittest

from idirector.db import Database
from idirector.events import EventLog
from idirector.dispatch import Dispatcher
from idirector.errors import InvalidError


class TestDbEvents(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "test.db"))
        self.events = EventLog(self.db)
        self.dispatcher = Dispatcher(self.db, self.events)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_project_create_and_event(self):
        p = self.dispatcher.create_project("Build X", "Build me X")
        self.assertEqual(p["status"], "draft")
        evs = self.events.list()
        self.assertTrue(any(e["type"] == "project.created" for e in evs))

    def test_optimistic_concurrency_conflict(self):
        p = self.dispatcher.create_project("T", "I")
        with self.assertRaises(InvalidError):
            self.db.update_project(p["id"], p["revision"] + 5, title="Hacked")

    def test_event_replay(self):
        p = self.dispatcher.create_project("T", "I")
        self.db.update_project(p["id"], p["revision"], title="T2")
        replayed = self.events.replay("project", p["id"])
        self.assertGreaterEqual(len(replayed), 1)

    def test_task_heartbeat_lease_mismatch(self):
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(p["id"], lambda intent, project_id=None: {"augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        t = self.dispatcher.create_task(p["id"], "t1", "build", "Elias", "Clara")
        claimed = self.dispatcher.claim(t["id"], "Elias")
        with self.assertRaises(InvalidError):
            self.dispatcher.heartbeat(t["id"], "wrong-lease")


if __name__ == "__main__":
    unittest.main()
