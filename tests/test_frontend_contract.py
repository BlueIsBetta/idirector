# FILE: tests/test_frontend_contract.py
import os
import re
import unittest


WEB_ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")

# Buyer-facing web assets are HTML/CSS/JS that ship to the Director/buyer.
# Test files (*.test.js) are not buyer-facing and are excluded from price-label scans.
BUYER_ASSET_EXTS = (".html", ".css", ".js")


def read(path):
    with open(os.path.join(WEB_ROOT, path), "r", encoding="utf-8") as f:
        return f.read()


def buyer_assets():
    """Yield (filename, full_path) for buyer-facing web assets, excluding test files."""
    for root, _dirs, files in os.walk(WEB_ROOT):
        for fn in files:
            if not fn.endswith(BUYER_ASSET_EXTS):
                continue
            if fn.endswith(".test.js"):
                continue
            yield fn, os.path.join(root, fn)


class TestFrontendContract(unittest.TestCase):
    def test_index_html_exists(self):
        self.assertTrue(os.path.exists(os.path.join(WEB_ROOT, "index.html")))

    def test_required_ids_present(self):
        html = read("index.html")
        required = [
            "tab-surface", "surface-director-input", "surface-send",
            "home-pending-count", "home-board-counts",
            "tab-office", "col-queued", "col-working", "col-blocked", "col-done",
            "tab-chat", "chat-teammate-list", "chat-messages", "chat-input",
            "tab-team", "team-roster-grid", "teammate-brains-list",
            "tab-reviews", "reviews-list",
            "tab-recurring", "recurring-list",
            "tab-brain", "brain-provider-select", "brain-model-select", "brain-fallback-status",
            "tab-memory", "shared-memory-textarea", "memory-conflict-panel",
            "tab-channels", "channel-list", "channel-messages", "channel-input",
            "tab-activity", "activity-log-list",
            "tab-model", "model-panel",
            "tab-operator", "op-director-input", "op-translation-log", "op-report", "op-approval-queue",
            "tab-project", "project-order-input", "project-feed", "project-now",
            "tab-decisions", "decisions-list", "decisions-badge",
            "tab-settings",
            "tab-agentfs", "agentfs-body",
            "device-modal", "btn-view-computer", "btn-view-phone",
        ]
        for rid in required:
            self.assertIn(f'id="{rid}"', html, f"missing id: {rid}")

    def test_no_price_labels(self):
        # Scan buyer-facing web assets only; test files (*.test.js) are excluded.
        scanned = 0
        for fn, full in buyer_assets():
            scanned += 1
            with open(full, "r", encoding="utf-8") as f:
                content = f.read()
            if fn in ("index.html", "views.js"):
                # Prices belong on checkout/settings only, never the Studio surface.
                studio = content
                if fn == "index.html":
                    studio = re.sub(r'<template id="tpl-settings">[\s\S]*?</template>', "", content)
                else:
                    studio = content.split("Checkout could not open")[0]
                self.assertNotRegex(studio, r"\$\s?\d", f"price label on Studio surface in {fn}")
                continue
            self.assertNotRegex(content, r"\$\s?\d", f"price label in {fn}")
            self.assertNotIn("14.99", content, f"price label in {fn}")
            self.assertNotIn("$29", content, f"price label in {fn}")
        self.assertGreater(scanned, 0, "no buyer-facing web assets scanned")

    def test_no_secret_values_rendered_in_js(self):
        js = read("js/views.js") + read("js/app.js") + read("js/components.js")
        self.assertNotIn("sk-", js)
        self.assertNotIn("nvapi-", js)

    def test_js_files_present(self):
        for fn in ["api.js", "state.js", "components.js", "views.js", "app.js"]:
            self.assertTrue(os.path.exists(os.path.join(WEB_ROOT, "js", fn)), f"missing js: {fn}")

    def test_css_files_present(self):
        for fn in ["app.css", "theme.css"]:
            self.assertTrue(os.path.exists(os.path.join(WEB_ROOT, "css", fn)), f"missing css: {fn}")

    def test_views_listed_in_views_js(self):
        views = read("js/views.js")
        for v in ["surface", "office", "chat", "team", "reviews", "recurring", "brain",
                  "memory", "channels", "activity", "model", "operator", "project",
                  "decisions", "settings", "agentfs", "device"]:
            self.assertIn(v + ":", views, f"view not wired: {v}")

    def test_api_paths_used(self):
        api = read("js/api.js")
        for p in ["/api/health", "/api/state", "/api/projects", "/api/tasks",
                  "/api/decisions", "/api/reviews", "/api/memory", "/api/memory/pack",
                  "/api/agentfs", "/api/bundles", "/api/gates", "/api/license", "/api/events"]:
            self.assertIn(p, api, f"api path missing: {p}")

    def test_director_label_generic_in_demo(self):
        html = read("index.html")
        self.assertIn('id="director-label"', html)
        self.assertNotRegex(html, r"Billy\s*next\s*to\s*Director")
        app = read("js/app.js")
        self.assertIn('"Director"', app)

    def test_root_license_entry_anchor_contract(self):
        repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(repo, "index.html"), encoding="utf-8") as f:
            html = f.read()
        with open(os.path.join(repo, "js", "app-08.js"), encoding="utf-8") as f:
            app = f.read()
        self.assertEqual(html.count('id="tab-brain"'), 1)
        self.assertEqual(html.count('id="brain-key-help"'), 1)
        self.assertIn("getElementById('brain-key-help')", app)
        self.assertIn("querySelector('#tab-brain .space-y-5')", app)
        self.assertIn('id="license-section"', app)
        self.assertIn('id="license-key-input"', app)
        self.assertIn('onclick="goToLicenseEntry()"', app)
        self.assertIn("window.goToLicenseEntry = goToLicenseEntry", app)
        self.assertIn("coLink.classList.toggle('hidden', active)", app)
        self.assertIn("LICENSE_GATE_ENABLED = true", app)
        self.assertIn("https://buy.stripe.com/cNifZjba03P81D12kkgfu00", app)
        self.assertNotIn("$14.99", app)
        self.assertNotIn("$29", app)
        self.assertIn("/pricing.html", app)
        self.assertIn("/refund.html", app)

    def test_nav_deeplink_scroll_board_decisions(self):
        css = read("css/app.css")
        self.assertIn("overflow-x:auto", css)
        self.assertIn("col-hero", css)
        app = read("js/app.js")
        self.assertIn("viewFromHash", app)
        self.assertIn("hashchange", app)
        self.assertIn("window.scrollTo({ top: 0", app)
        html = read("index.html")
        self.assertIn("decisions-list", html)
        self.assertEqual(html.count('id="settings-bundle-id-input"'), 1)


if __name__ == "__main__":
    unittest.main()
# END FILE: tests/test_frontend_contract.py