"""Bundle manifest, ZIP creation/verification, Download/Open metadata, exact-byte proof per packet 05 and 07."""
from __future__ import annotations
import hashlib
import json
import os
import shutil
import subprocess
import sys
import threading
import uuid
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from .db import Database, now_iso
from .events import EventLog
from .errors import InvalidError, BlockedError, UnsafeError
from .inventory import inventory_dir, _safe_member
from .remint import canonical_manifest, manifest_sha256, fingerprint
from .contracts import validate_manifest_matches
from .secrets import contains_secret, is_secret_path
from .pinned_http import PinnedHTTPError, pinned_request


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


class BundleService:
    def __init__(self, db: Database, events: EventLog, bundles_root: str, license_service) -> None:
        self.db = db
        self.events = events
        self.bundles_root = bundles_root
        self.license = license_service
        self._open_servers: dict[str, Any] = {}

    def create_bundle(self, project_id: str, task_id: str | None, author_seat: str,
                      verifier: str, source_dir: str,
                      owner_map: dict[str, str] | None = None) -> dict[str, Any]:
        if not os.path.isdir(source_dir):
            raise InvalidError(f"source_dir not a directory: {source_dir}")
        bid = f"bun-{uuid.uuid4().hex[:12]}"
        bundle_dir = os.path.join(self.bundles_root, bid)
        if os.path.exists(bundle_dir):
            raise InvalidError(f"bundle id collision: {bid}")
        inv = inventory_dir(source_dir)
        if inv.get("secret_paths_excluded"):
            raise UnsafeError(
                "A secret file (" + ", ".join(inv["secret_paths_excluded"])
                + ") is in that folder, so no bundle was made. Remove it "
                "and build again; secret values never ship in a ZIP.",
                {"field": "source_dir", "members": inv["secret_paths_excluded"]})
        for f in inv["files"]:
            if is_secret_path(f["path"]):
                raise UnsafeError(
                    f"{f['path']} is a secret file, so no bundle was made.",
                    {"field": "source_dir", "member": f["path"]})
            with open(os.path.join(source_dir, f["path"]), "rb") as fh:
                if contains_secret(fh.read().decode("utf-8", "ignore")):
                    raise UnsafeError(
                        f"{f['path']} looks like it contains a secret, so "
                        "no bundle was made. Remove it and build again.",
                        {"field": "source_dir", "member": f["path"]})
        os.makedirs(bundle_dir, exist_ok=False)
        manifest = canonical_manifest(inv["files"], owner_map=owner_map)
        manifest["manifest_sha256"] = manifest_sha256(manifest)
        manifest["fingerprint"] = fingerprint(manifest)
        manifest_path = os.path.join(bundle_dir, "manifest.json")
        with open(manifest_path, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2, sort_keys=True)
            f.write("\n")
        # ZIP the source tree + manifest
        zip_path = os.path.join(bundle_dir, "bundle.zip")
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            for f in inv["files"]:
                src = os.path.join(source_dir, f["path"])
                zf.write(src, arcname=f["path"])
            zf.write(manifest_path, arcname="manifest.json")
        # Verify exact bytes
        with zipfile.ZipFile(zip_path, "r") as zf:
            extracted_files = []
            for info in zf.infolist():
                if info.is_dir():
                    continue
                name = _safe_member(info.filename)
                if name == "manifest.json":
                    continue
                data = zf.read(info.filename)
                extracted_files.append({"path": name, "bytes": len(data),
                                        "sha256": _sha256_bytes(data)})
        validate_manifest_matches(extracted_files, manifest["files"])

        delivery = {
            "id": bid,
            "project_id": project_id,
            "task_id": task_id,
            "author_seat": author_seat,
            "verifier": verifier,
            "files": manifest["files"],
            "manifest_sha256": manifest["manifest_sha256"],
            "fingerprint": manifest["fingerprint"],
            "status": "verified",
            "evidence": [{"kind": "manifest_match", "count": manifest["file_count"]}],
        }
        self.db.save_delivery(delivery)
        self.events.record("bundle.created", author_seat, "bundle", bid,
                           {"fingerprint": manifest["fingerprint"], "files": manifest["file_count"]})
        return {"bundle_id": bid, "manifest": manifest, "zip_path": zip_path,
                "delivery": self.db.get_delivery(bid)}

    def get_bundle(self, bid: str) -> dict[str, Any]:
        d = self.db.get_delivery(bid)
        bundle_dir = os.path.join(self.bundles_root, bid)
        if not os.path.isdir(bundle_dir):
            raise InvalidError(f"bundle dir missing: {bid}")
        manifest_path = os.path.join(bundle_dir, "manifest.json")
        with open(manifest_path, "r", encoding="utf-8") as f:
            manifest = json.load(f)
        return {"delivery": d, "manifest": manifest, "bundle_dir": bundle_dir}

    def _verified_zip(self, bid: str) -> tuple[bytes, dict[str, Any], dict[str, Any]]:
        """Fail closed on any tamper: delivery record, in-zip manifest
        sha/fingerprint recomputation, and per-file bytes/SHA must all agree."""
        d = self.db.get_delivery(bid)
        zip_path = os.path.join(self.bundles_root, bid, "bundle.zip")
        if not os.path.exists(zip_path):
            raise InvalidError(f"bundle zip missing: {bid}")
        with open(zip_path, "rb") as f:
            data = f.read()
        try:
            zf = zipfile.ZipFile(__import__("io").BytesIO(data))
            names = [i.filename for i in zf.infolist() if not i.is_dir()]
            for n in names:
                if is_secret_path(n) or contains_secret(zf.read(n).decode("utf-8", "ignore")):
                    raise InvalidError("bundle rejected: a file in the zip looks like it contains a secret, so nothing was downloaded or opened")
            if "manifest.json" not in names:
                raise InvalidError("bundle rejected: manifest.json missing in zip")
            manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
            extracted = [{"path": _safe_member(n), "bytes": len(zf.read(n)),
                          "sha256": _sha256_bytes(zf.read(n))} for n in names if n != "manifest.json"]
        except InvalidError:
            raise
        except Exception as e:
            raise InvalidError(f"bundle rejected: unreadable zip ({e})")
        if manifest.get("manifest_sha256") != manifest_sha256(manifest):
            raise InvalidError("bundle rejected: manifest_sha256 mismatch (tampered manifest)")
        if manifest.get("fingerprint") != fingerprint(manifest):
            raise InvalidError("bundle rejected: fingerprint mismatch (tampered manifest)")
        if manifest.get("fingerprint") != d["fingerprint"] or manifest.get("manifest_sha256") != d["manifest_sha256"]:
            raise InvalidError("bundle rejected: manifest does not match delivery record")
        validate_manifest_matches(extracted, manifest["files"])
        validate_manifest_matches(extracted, d["files"])
        return data, d, manifest

    def download(self, bid: str) -> dict[str, Any]:
        data, d, _m = self.download_bytes(bid)
        return {"bundle_id": bid, "bytes": len(data), "sha256": _sha256_bytes(data),
                "fingerprint": d["fingerprint"], "content_type": "application/zip"}

    def download_bytes(self, bid: str) -> tuple[bytes, dict[str, Any], dict[str, Any]]:
        self.license.require_licensed()
        data, d, manifest = self._verified_zip(bid)
        self.events.record("bundle.downloaded", "Director", "bundle", bid,
                           {"sha256": _sha256_bytes(data), "bytes": len(data)})
        return data, d, manifest

    def open_bundle(self, bid: str, open_root: str) -> dict[str, Any]:
        self.license.require_licensed()
        data, d, manifest = self._verified_zip(bid)  # tamper check BEFORE extract/run
        open_dir = os.path.join(open_root, bid)
        if os.path.exists(open_dir):
            shutil.rmtree(open_dir)
        os.makedirs(open_dir, exist_ok=False)
        import io as _io
        with zipfile.ZipFile(_io.BytesIO(data)) as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                name = _safe_member(info.filename)
                dst = os.path.join(open_dir, name)
                if os.path.commonpath([os.path.abspath(open_dir), os.path.abspath(dst)]) != os.path.abspath(open_dir):
                    raise UnsafeError(f"zip extraction escape: {name}", {"member": name})
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                with open(dst, "wb") as f:
                    f.write(zf.read(info.filename))
        # Actually run/serve the extracted app (licensed+authenticated caller only).
        run: dict[str, Any] = {"mode": "extracted_only", "ran": False}
        index = os.path.join(open_dir, "index.html")
        main_py = next((os.path.join(open_dir, n) for n in ("main.py", "app.py")
                        if os.path.isfile(os.path.join(open_dir, n))), None)
        if os.path.isfile(index):
            self.close_open(bid)
            class _Q(SimpleHTTPRequestHandler):
                def log_message(self, *a): pass
            srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(_Q, directory=open_dir))
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            self._open_servers[bid] = srv
            url = f"http://127.0.0.1:{srv.server_address[1]}/"
            # DNS-pinned loopback (see pinned_http): dial only the
            # vetted 127.0.0.1 literal, never follow a redirect off
            # this self-served preview, cap the body at the index
            # file's own size, one 5s deadline. Fail closed: a
            # pinned-transport error or any non-200 answer refuses
            # the open instead of reporting ran=True.
            try:
                resp = pinned_request(
                    "GET", url, timeout=5, policy="loopback",
                    max_body=max(1, os.path.getsize(index)),
                    field="bundle.open")
            except PinnedHTTPError as e:
                raise InvalidError(
                    "open failed: the served preview did not answer "
                    f"safely ({e.code})", {"run": run})
            if resp.status != 200:
                raise InvalidError(
                    "open failed: the served preview answered "
                    f"HTTP {resp.status}", {"run": run})
            body = resp.body
            run = {"mode": "served_http", "ran": True, "url": url, "http_status": resp.status,
                   "served_bytes": len(body), "served_sha256": _sha256_bytes(body)}
        elif main_py:
            proc = subprocess.run([sys.executable, main_py], cwd=open_dir, capture_output=True,
                                  text=True, timeout=10)
            run = {"mode": "subprocess", "ran": True, "exit_code": proc.returncode,
                   "stdout_tail": proc.stdout[-500:], "stderr_tail": proc.stderr[-500:]}
            if proc.returncode != 0:
                raise InvalidError("open failed: extracted app exited non-zero", {"run": run})
        # In-page preview from the VERIFIED zip bytes (never the
        # extracted dir, so post-extract tamper cannot reach the
        # preview): the buyer browser may not be able to reach this
        # backend's loopback preview address when hosted remotely.
        preview_html = None
        preview_note = None
        with zipfile.ZipFile(_io.BytesIO(data)) as zf:
            names = [i.filename for i in zf.infolist() if not i.is_dir()]
            entry = next((n for n in ("index.html", "index.htm") if n in names), None)
            if entry is not None:
                raw = zf.read(entry)
                if len(raw) <= 512_000:
                    preview_html = raw.decode("utf-8", "replace")
                else:
                    preview_note = ("Extracted and verified — the opening page is "
                                    "too large for an in-page preview. Download "
                                    "the ZIP to keep and open every file.")
            elif run["mode"] == "extracted_only":
                preview_note = ("Extracted and verified — this bundle has no "
                                "opening page to preview. Download the ZIP to "
                                "keep the files.")
        self.events.record("bundle.opened", "Director", "bundle", bid,
                           {"file_count": manifest["file_count"], "run_mode": run["mode"]})
        return {"bundle_id": bid, "file_count": manifest["file_count"],
                "manifest_sha256": manifest.get("manifest_sha256"),
                "fingerprint": manifest.get("fingerprint"), "run": run,
                "preview_html": preview_html, "preview_note": preview_note,
                "verdict": ("Open worked — preview ready." if preview_html
                            else "Open extracted and verified your build.")}

    def close_open(self, bid: str) -> None:
        srv = self._open_servers.pop(bid, None)
        if srv is not None:
            srv.shutdown(); srv.server_close()
