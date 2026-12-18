import os
import unittest

from idirector.providers import BrainRouter
from idirector.secrets import SecretManager
from idirector.connectors import HTTPConnector, CommandConnector, BrowserConnector, DaemonConnector
from idirector.errors import BlockedError, UnsafeError


class TestProvidersConnectors(unittest.TestCase):
    def test_brain_router_blocked_without_config(self):
        cfg = {"providers": {"nvidia": {}, "gemini": {}, "own_key": {}}}
        router = BrainRouter(cfg, SecretManager([]))
        with self.assertRaises(BlockedError) as ctx:
            router.route("Elias", "hello")
        self.assertIn("providers", ctx.exception.details.get("field", ""))

    def test_http_connector_blocked_without_config(self):
        conn = HTTPConnector({"connectors": {"http": {}}})
        with self.assertRaises(BlockedError):
            conn.request("GET", "http://localhost:1")

    def test_command_connector_blocked_without_prefix(self):
        conn = CommandConnector({"connectors": {"command": {}}})
        with self.assertRaises(BlockedError):
            conn.run(["echo", "hi"])

    def test_command_connector_unsafe_not_in_prefix(self):
        conn = CommandConnector({"connectors": {"command": {"allowed_argv_prefix": ["ls"]}}})
        with self.assertRaises(UnsafeError):
            conn.run(["rm", "-rf", "/"])

    def test_browser_connector_blocked(self):
        conn = BrowserConnector({"connectors": {"browser": {}}})
        with self.assertRaises(BlockedError):
            conn.open("http://localhost:8000")

    def test_daemon_connector_blocked(self):
        conn = DaemonConnector({"connectors": {"daemon": {}}})
        with self.assertRaises(BlockedError):
            conn.call("/status")

    def test_secret_redaction(self):
        os.environ["TEST_SECRET_VALUE"] = "supersecret123"
        sm = SecretManager(["TEST_SECRET_VALUE"])
        redacted = sm.redact("the value is supersecret123")
        self.assertNotIn("supersecret123", redacted)
        self.assertIn("[REDACTED:TEST_SECRET_VALUE]", redacted)
        del os.environ["TEST_SECRET_VALUE"]

    def test_secret_get_value_blocked(self):
        sm = SecretManager([])
        with self.assertRaises(BlockedError):
            sm.get_value("DEFINITELY_NOT_SET_ENV_VAR_XYZ")


if __name__ == "__main__":
    unittest.main()
