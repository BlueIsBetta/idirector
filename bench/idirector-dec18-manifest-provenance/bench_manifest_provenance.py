#!/usr/bin/env python3
"""Manifest provenance bench (authored Dec 18 2026, bench only, score 0).

Static/data checks only: reads ASSEMBLY-MANIFEST.json and the file tree as
data, executes no product code. Able to fail: the pre-fix manifest claimed
it listed every file except itself while bench/ and __pycache__/ were
unlisted, and this bench rejects that wording and any scope/count drift.

Usage: python3 bench/idirector-dec18-manifest-provenance/bench_manifest_provenance.py [root]
"""
import hashlib
import json
import os
import sys

ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", ".."))
MANIFEST = "ASSEMBLY-MANIFEST.json"
FAILURES = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + detail) if detail else ""))
    if not ok:
        FAILURES.append(name)


def in_excluded_scope(rel):
    return (rel == MANIFEST or rel.startswith("bench/")
            or "__pycache__/" in rel or rel.startswith("__pycache__/"))


def main():
    with open(os.path.join(ROOT, MANIFEST), encoding="utf-8") as f:
        man = json.load(f)
    files = man.get("files", [])
    paths = [e.get("path") for e in files]

    check("listed sorted+unique", paths == sorted(paths) and len(set(paths)) == len(paths),
          f"listed={len(paths)}")
    check("listed_files matches", man.get("listed_files") == len(paths))
    check("total_bytes_listed matches",
          man.get("total_bytes_listed") == sum(e.get("bytes", 0) for e in files))
    check("total_files_in_tree is listed+manifest only",
          man.get("total_files_in_tree") == len(paths) + 1,
          f"total={man.get('total_files_in_tree')} listed={len(paths)}")
    check("excluded_self exact", man.get("excluded_self") == [MANIFEST])
    check("excluded_scope exact",
          man.get("excluded_scope") == ["bench/", "__pycache__/"],
          f"excluded_scope={man.get('excluded_scope')!r}")
    note = man.get("note", "")
    check("note has no false every-file claim",
          "lists every file except itself" not in note)
    check("note names excluded scope",
          "bench/" in note and "__pycache__/" in note and "excludes itself" in note)
    check("note fingerprint exception truthful",
          "*.pyc" in note and "including bench/" in note)

    on_disk = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d != ".git"]
        for fn in filenames:
            rel = os.path.relpath(os.path.join(dirpath, fn), ROOT).replace(os.sep, "/")
            on_disk.append(rel)
    in_scope = sorted(p for p in on_disk if not in_excluded_scope(p))
    excluded = sorted(p for p in on_disk if in_excluded_scope(p))
    check("in-scope tree == listed exactly", in_scope == sorted(paths),
          f"in_scope={len(in_scope)} listed={len(paths)} "
          f"unlisted_in_scope={sorted(set(in_scope) - set(paths))[:5]} "
          f"listed_missing={sorted(set(paths) - set(in_scope))[:5]}")
    check("excluded files are self/bench/pycache only",
          all(in_excluded_scope(p) for p in excluded),
          f"excluded={len(excluded)}")

    bad = []
    for e in files:
        full = os.path.join(ROOT, e["path"])
        if not os.path.isfile(full):
            bad.append((e["path"], "missing"))
            continue
        data = open(full, "rb").read()
        if len(data) != e["bytes"] or hashlib.sha256(data).hexdigest() != e["sha256"]:
            bad.append((e["path"], "bytes/sha256 mismatch"))
    check("every listed bytes+sha256 matches disk", not bad, f"bad={bad[:5]}")

    print(f"RESULT {'PASS' if not FAILURES else 'FAIL'} "
          f"failures={len(FAILURES)} listed={len(paths)} excluded={len(excluded)}")
    return 1 if FAILURES else 0


if __name__ == "__main__":
    raise SystemExit(main())
