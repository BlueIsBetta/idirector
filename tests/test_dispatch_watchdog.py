import os
import tempfile
import unittest

from idirector.db import Database
from idirector.events import EventLog
from idirector.dispatch import Dispatcher
from idirector.watchdog import Watchdog
from idirector.errors import InvalidError


class TestDispatchWatchdog(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "test.db"))
        self.events = EventLog(self.db)
        self.dispatcher = Dispatcher(self.db, self.events)
        self.watchdog = Watchdog(self.db, self.events, timeout_seconds=0)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def _make_task(self):
        p = self.dispatcher.create_project("T", "I")
        self.dispatcher.augment(p["id"], lambda intent, project_id=None: {"augmented_spec": {}, "unknowns": []})
        self.dispatcher.approve_intent(p["id"])
        return self.dispatcher.create_task(p["id"], "t1", "build", "Elias", "Clara")

    def test_requeue_once_then_block(self):
        t = self._make_task()
        self.dispatcher.claim(t["id"], "Elias")
        actions = self.watchdog.sweep()
        self.assertEqual(actions[0]["action"], "requeued")
        # claim again and sweep again -> blocked
        t2 = self.dispatcher.get_task(t["id"])
        self.assertEqual(t2["status"], "queued")
        self.dispatcher.claim(t["id"], "Elias")
        actions2 = self.watchdog.sweep()
        self.assertEqual(actions2[0]["action"], "blocked")
        t3 = self.dispatcher.get_task(t["id"])
        self.assertEqual(t3["status"], "blocked")

    def test_complete_requires_lease(self):
        t = self._make_task()
        c = self.dispatcher.claim(t["id"], "Elias")
        with self.assertRaises(InvalidError):
            self.dispatcher.complete(t["id"], "wrong")


if __name__ == "__main__":
    unittest.main()
