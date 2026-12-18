#!/usr/bin/env python3
"""Devon QA + Clara verifier static bench for production a6c710a.
Reads repo files as TEXT only. Executes no repo code, imports nothing from repo.
Bench = 0 game points. Live/manual/command rows are UNRUN, never passes."""
import hashlib, json, pathlib, re, sys, collections
R = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/idirector-a6c710a/repo")
rows = []
def add(area, cid, ok, detail=""):
    rows.append((area, cid, "PASS" if ok else "FAIL", detail))
def unrun(area, cid, why):
    rows.append((area, cid, "UNRUN", why))
def txt(p):
    q = R / p
    return q.read_text(errors="ignore") if q.exists() else ""
idx, alljs = txt("index.html"), "\n".join(p.read_text(errors="ignore") for p in sorted((R/"js").glob("*.js")))
web = txt("web/index.html")

# BUY03-08: static anchors only; live evidence UNRUN (no secure fill / clean profile)
add("BUY", "BUY-01-name", "iDIRECTOR" in web)
add("BUY", "BUY-02-no-price-web", "14.99" not in web)
add("BUY", "BUY-02b-no-price-index", "14.99" not in idx)
for cid, anchor in [("BUY-03-checkout-anchor", "checkout"), ("BUY-04-license-anchor", "IDIR"),
                    ("BUY-05-demo-refusal-anchor", "demo"), ("BUY-06-download-anchor", "Download"),
                    ("BUY-07-open-anchor", "Open")]:
    add("BUY", cid, anchor.lower() in (alljs + idx + web).lower(), f"anchor={anchor}")
    unrun("BUY", cid + "-live", "live/clean-profile evidence owed; no secure fill in this leg")
unrun("BUY", "BUY-08-health-live", "http_get live endpoint not run in static bench")
add("BUY", "buyer-clean-githubio-index", "blueisbetta.github.io" not in idx)
add("BUY", "buyer-clean-githubio-js", "blueisbetta.github.io" not in alljs,
    "hits in js/app-01.js, js/app-44.js" if "blueisbetta.github.io" in alljs else "")
add("BUY", "no-tokenrouter", "tokenrouter" not in (idx + alljs).lower())
add("BUY", "no-riley", "Riley" not in idx + alljs)
add("BUY", "no-classic", "Classic" not in idx)
add("BUY", "no-checksum-activation", "licenseChecksum" not in alljs and "licenseLegacyChecksumOk" not in alljs)

# Gates definitions: schema able to fail
gate_rows = {}
for p in sorted((R/"gates").glob("*.json")):
    d = json.loads(p.read_text()); rr = d["checks"] if isinstance(d, dict) else d
    gate_rows[p.stem] = rr
    ids = [r["id"] for r in rr]
    add("GATES", f"{p.stem}-unique-ids", len(ids) == len(set(ids)), f"n={len(ids)}")
    add("GATES", f"{p.stem}-owner-verifier-distinct",
        all(r.get("owner") != r.get("verifier") for r in rr if r.get("owner") and r.get("verifier")))
    add("GATES", f"{p.stem}-required-bool", all(isinstance(r.get("required"), bool) for r in rr))

# L43 seat anchors (15) + parallel live UNRUN
teams = txt("idirector/teams.py")
seats = re.findall(r'\{"name": "(\w+)"', teams)
add("L43", "roster-15", len(seats) == 15, ",".join(seats))
for r in gate_rows.get("l43", []):
    if r["kind"] == "file_contains":
        add("L43", r["id"], r["parameters"]["needle"] in txt(r["parameters"]["path"].replace("{candidate_path}/", "")))
    else:
        unrun("L43", r["id"], "parallel live/staging evidence owed; no brain in this leg")

# Gate3 / golden
add("GATE3", "GATE3-06-dispatch-route", "/dispatch" in txt("web/js/api.js"))
for r in gate_rows.get("gate3", []):
    if r["kind"] != "file_contains":
        unrun("GATE3", r["id"], "live/staging evidence owed")
gold = json.loads(txt("gates/golden.json"))
add("GOLDEN", "denominator-6", gold.get("denominator") == len(gold["checks"]) == 6)
add("GOLDEN", "zero-tolerances", all(v == 0 for v in gold["tolerances"].values()))
unrun("GOLDEN", "GOLD-04-diff", "golden/staging trees not supplied to this leg")
unrun("GOLDEN", "GOLD-05-director-decision", "Director decision owed")

# Regression: command modules exist (execution UNRUN); file_contains rows evaluated
for r in gate_rows.get("regression", []):
    if r["kind"] == "command":
        mod = r["parameters"]["argv"][-1].replace("tests.", "")
        add("REGRESSION", r["id"] + "-module-exists", (R/"tests"/f"{mod}.py").exists(), mod)
        unrun("REGRESSION", r["id"] + "-execute", "repo-code execution blocked by execution-risk check; needs explicit go-ahead")
    elif r["kind"] == "file_contains":
        path = r["parameters"]["path"].replace("{candidate_path}/", "")
        add("REGRESSION", r["id"], r["parameters"]["needle"] in txt(path), path)

# Areas: anchors able to fail
areas = {
 "AGENTFS": ["agentfs", "AgentFS"], "MEMORY": ["long-memory", "memory"],
 "DISPATCH15": ["dispatch"], "GRADING": ["grade", "score"],
 "OPEN": ["Open"], "DOWNLOAD": ["Download"], "CONNECTORS": ["connector"],
 "ROLLBACK": ["rollback"], "CHECKOUT": ["checkout", "Stripe"],
}
hay = (idx + alljs + web + "\n".join(p.read_text(errors="ignore") for p in (R/"idirector").glob("*.py"))).lower()
for area, anchors in areas.items():
    for a in anchors:
        add(area, f"anchor-{a}", a.lower() in hay)
    unrun(area, "live-behaviour", "live behaviour not proven by static anchors; bench=0")
add("DISPATCH15", "seats-in-js", all(s in alljs + idx for s in seats),
    "missing=" + ",".join(s for s in seats if s not in alljs + idx))

# Index integrity
refs = [r.split("?")[0] for r in re.findall(r'(?:src|href)="([^"#]+)"', idx)
        if not r.startswith(("http", "data:", "mailto:"))]
add("REGRESSION", "index-refs-exist", all((R/r).exists() for r in refs),
    "missing=" + ",".join(r for r in refs if not (R/r).exists()))
ids = re.findall(r'id="([^"]+)"', idx)
add("REGRESSION", "index-ids-unique", len(ids) == len(set(ids)), f"ids={len(ids)}")
scripts = re.findall(r'js/app-(\d+)\.js', idx)
add("REGRESSION", "app-scripts-01-49-present", set(scripts) == {f"{i:02d}" for i in range(1, 50)})

# Manifest truth (its own note: lists every file except itself)
m = json.loads(txt("ASSEMBLY-MANIFEST.json"))
mismatch, missing = [], []
for f in m["files"]:
    p = R / f["path"]
    if not p.exists(): missing.append(f["path"])
    elif hashlib.sha256(p.read_bytes()).hexdigest() != f["sha256"] or p.stat().st_size != f["bytes"]:
        mismatch.append(f["path"])
listed = {f["path"] for f in m["files"]}
actual = {str(p.relative_to(R)) for p in R.rglob("*") if p.is_file() and ".git" not in p.parts}
unlisted = sorted(actual - listed - {"ASSEMBLY-MANIFEST.json"})
add("GOLDEN", "manifest-hashes-current", not mismatch and not missing,
    f"mismatch={len(mismatch)} {mismatch} missing={missing}")
add("GOLDEN", "manifest-lists-every-file", not unlisted, f"unlisted={len(unlisted)}")

by = collections.defaultdict(collections.Counter)
for area, cid, st, detail in rows:
    by[area][st] += 1
    print(f"{st:5} {area:12} {cid} {detail}")
print("\n== DENOMINATORS (bench=0, no live proof) ==")
tot = collections.Counter()
for area in sorted(by):
    c = by[area]; tot.update(c); n = sum(c.values())
    print(f"{area:12} pass={c['PASS']} fail={c['FAIL']} unrun={c['UNRUN']} total={n}")
print(f"{'TOTAL':12} pass={tot['PASS']} fail={tot['FAIL']} unrun={tot['UNRUN']} total={sum(tot.values())}")
