"""Safe archive/directory inventory/diff per packet 07 and 03/09."""
from __future__ import annotations
import hashlib
import json
import os
import zipfile
from typing import Any

from .errors import InvalidError, UnsafeError, BlockedError
from .secrets import is_secret_path


def _sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _safe_member(name: str) -> str:
    parts = name.split("/") if isinstance(name, str) else []
    if not parts or name.startswith("/") or "\\" in name \
            or any(p in ("", ".", "..") for p in parts) \
            or (len(parts[0]) >= 2 and parts[0][1] == ":"):
        raise UnsafeError(f"unsafe archive member: {name}", {"member": name})
    return name


def inventory_dir(root: str) -> dict[str, Any]:
    if not os.path.isdir(root):
        raise InvalidError(f"not a directory: {root}")
    files: list[dict[str, Any]] = []
    secret_paths_excluded: list[str] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d != ".git"]
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            if is_secret_path(rel):
                # Names only, never hashed into a manifest or bundle.
                secret_paths_excluded.append(rel)
                continue
            files.append({"path": rel, "bytes": os.path.getsize(full), "sha256": _sha256_file(full)})
    files.sort(key=lambda f: f["path"])
    return {"root": root, "files": files, "count": len(files),
            "secret_paths_excluded": sorted(secret_paths_excluded)}


def inventory_zip(path: str) -> dict[str, Any]:
    if not os.path.exists(path):
        raise InvalidError(f"archive not found: {path}")
    files: list[dict[str, Any]] = []
    secret_paths_excluded: list[str] = []
    with zipfile.ZipFile(path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            name = _safe_member(info.filename)
            if is_secret_path(name):
                secret_paths_excluded.append(name)
                continue
            data = zf.read(info.filename)
            files.append({"path": name, "bytes": len(data),
                          "sha256": hashlib.sha256(data).hexdigest()})
    files.sort(key=lambda f: f["path"])
    return {"archive": path, "files": files, "count": len(files),
            "secret_paths_excluded": sorted(secret_paths_excluded)}


def diff_inventories(a: dict[str, Any], b: dict[str, Any]) -> dict[str, Any]:
    ia = {f["path"]: f for f in a.get("files", [])}
    ib = {f["path"]: f for f in b.get("files", [])}
    common = sorted(set(ia) & set(ib))
    differing = [p for p in common if ia[p]["sha256"] != ib[p]["sha256"]]
    identical = [p for p in common if ia[p]["sha256"] == ib[p]["sha256"]]
    only_a = sorted(set(ia) - set(ib))
    only_b = sorted(set(ib) - set(ia))
    return {
        "differing": differing,
        "identical": identical,
        "only_a": only_a,
        "only_b": only_b,
        "secret_paths_excluded": {
            "a": a.get("secret_paths_excluded", []),
            "b": b.get("secret_paths_excluded", []),
        },
        "counts": {
            "differing": len(differing),
            "identical": len(identical),
            "only_a": len(only_a),
            "only_b": len(only_b),
        },
    }


def write_inventory(path: str, inv: dict[str, Any]) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(inv, f, indent=2, sort_keys=True)
        f.write("\n")
    os.replace(tmp, path)


def require_path(config: dict[str, Any], key: str) -> str:
    p = (config.get("candidate") or {}).get(key)
    if not p:
        raise BlockedError(f"config.candidate.{key} missing", field=f"candidate.{key}")
    return p
