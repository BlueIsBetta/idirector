#!/usr/bin/env python3
"""Zoe/Owen buyer-clean bench. Usage: bench_zoe_owen.py <repo-root>
Fail-capable: run against pristine 9c6537d (expect FAIL) and patched copy (expect PASS).
Bench only, score 0. Executes app-01/app-44 in a node vm stub and the extracted
seed's own tests in a temp dir; no browser, no network, no secrets."""
import json, pathlib, re, subprocess, sys, tempfile

ROOT = pathlib.Path(sys.argv[1]).resolve()
results = []
def ck(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" :: {detail}" if detail and not cond else ""))

def read(p): return (ROOT / p).read_text(encoding="utf-8", errors="replace")

# 1. github.io / internal account name: zero in buyer-loaded + worker + manifest + pyproject
loaded = ["index.html", "site.webmanifest", "ui-theme.js", "ui-theme.css", "css/app.css",
          "worker/nvidia-relay.js", "ASSEMBLY-MANIFEST.json", "pyproject.toml"]
loaded += [str(p.relative_to(ROOT)) for p in sorted((ROOT / "js").glob("*.js"))]
loaded += [str(p.relative_to(ROOT)) for p in sorted((ROOT / "web").rglob("*"))
           if p.is_file() and p.suffix in (".html", ".js", ".css")]
for pat in (r"github\.io", r"blueisbetta"):
    hits = [f for f in loaded if re.search(pat, read(f), re.I)]
    ck(f"zero /{pat}/ in {len(loaded)} buyer-loaded/worker/manifest files", not hits, str(hits))

# 2. canonical guard behavior per host (node vm stub of js/app-01.js)
node_harness = r"""
const fs=require('fs'),vm=require('vm');
const code=fs.readFileSync(process.argv[2],'utf8');
function run(host){
  const store={}; const els={};
  const localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]},clear:()=>{}};
  function Storage(){} Storage.prototype.setItem=function(){};Storage.prototype.removeItem=function(){};Storage.prototype.clear=function(){};
  const document={readyState:'complete',body:{appendChild(el){els[el.id]=el}},
    getElementById:id=>els[id]||null,
    createElement:()=>({id:'',style:{},setAttribute(){},remove(){delete els[this.id]},textContent:''}),
    querySelectorAll:()=>[],addEventListener(){}};
  const window={localStorage,document,addEventListener(){},location:{hostname:host,origin:'https://'+host}};
  const ctx={window,document,localStorage,Storage,location:window.location,
    setInterval:()=>0,console,Date,Math,JSON,Promise};
  window.window=window; vm.createContext(ctx); vm.runInContext(code,ctx);
  const lock=window.__singleTabLock; const banner=els['idirector-single-tab-banner'];
  return {host,primary:lock.isPrimary(),blocked:lock.originBlocked,locked:lock.isLocked(),
          canonical:lock.canonicalOrigin,banner:banner?banner.textContent:null};
}
const hosts=['getidirector.com','www.getidirector.com','localhost','127.0.0.1','[::1]','',
             'blueisbetta.github'+'.io','evil.example','app.getidirector.com','getidirector.com.evil.example'];
console.log(JSON.stringify(hosts.map(run)));
"""
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as f:
    f.write(node_harness); harness = f.name
out = subprocess.run(["node", harness, str(ROOT / "js/app-01.js")],
                     capture_output=True, text=True, timeout=60)
ck("app-01 vm harness runs", out.returncode == 0, out.stderr[-400:])
rows = json.loads(out.stdout) if out.returncode == 0 else []
by = {r["host"]: r for r in rows}
for h in ("getidirector.com", "www.getidirector.com", "localhost", "127.0.0.1", "[::1]", ""):
    r = by.get(h, {})
    ck(f"host {h or '(file)'} primary, not blocked", r.get("primary") and not r.get("blocked"), str(r))
for h in ("blueisbetta.github.io", "evil.example", "app.getidirector.com", "getidirector.com.evil.example"):
    r = by.get(h, {})
    ck(f"host {h} read-only blocked", r.get("blocked") and r.get("locked") and not r.get("primary"), str(r))
    ck(f"host {h} banner points to getidirector.com only",
       bool(r.get("banner")) and "getidirector.com" in r["banner"] and "github" not in r["banner"], str(r))
ck("canonicalOrigin is getidirector.com", all(r["canonical"] == "getidirector.com" for r in rows) and bool(rows))

# 3. app-44 seed: canonical citation host, no competitor/bench stamps, seed tests run
seed_harness = r"""
const fs=require('fs'),vm=require('vm'),path=require('path');
const window={}; const ctx={window,console}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),ctx);
const fix=window.IDirectorBotFix, outdir=process.argv[3];
const chunkOk={}; for(const f of fix.files){chunkOk[f]=fix.chunkOk(f,fix.seed[f]);
  fs.writeFileSync(path.join(outdir,f),fix.seed[f]);}
console.log(JSON.stringify({files:fix.files,chunkOk,
  readme:fix.seed['README.md'],bot:fix.seed['idirector_bot.py'],sources:fix.seed['sources.py']}));
"""
with tempfile.TemporaryDirectory() as td:
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as f:
        f.write(seed_harness); sh = f.name
    out = subprocess.run(["node", sh, str(ROOT / "js/app-44.js"), td],
                         capture_output=True, text=True, timeout=60)
    ck("app-44 vm harness runs", out.returncode == 0, out.stderr[-400:])
    seed = json.loads(out.stdout) if out.returncode == 0 else {}
    ck("seed chunkOk all 6 files", seed.get("chunkOk") and all(seed["chunkOk"].values())
       and len(seed["chunkOk"]) == 6, str(seed.get("chunkOk")))
    ck("seed citation BASE is getidirector.com",
       'BASE = "https://getidirector.com/test-fixtures/"' in seed.get("sources", ""))
    blob = seed.get("readme", "") + seed.get("bot", "")
    for pat in (r"test 6", r"competitor", r"deepseek", r"grokbot", r"bench", r"github\.io"):
        ck(f"seed README+bot zero /{pat}/", not re.search(pat, blob, re.I))
    ck("seed keeps Billy Fouts credit", "Billy Fouts" in blob)
    run = subprocess.run([sys.executable, "test_idirector_bot.py"], cwd=td,
                         capture_output=True, text=True, timeout=60)
    ck("extracted seed tests ALL TESTS RAN CLEAN",
       run.returncode == 0 and "ALL TESTS RAN CLEAN" in run.stdout,
       (run.stdout + run.stderr)[-400:])

# 4. manifest / pyproject / bundle-manifest authorship
man = json.loads(read("ASSEMBLY-MANIFEST.json"))
ck("manifest authorship buyer-clean", man.get("authorship") == "iDIRECTOR by Billy Fouts", man.get("authorship"))
ck("manifest tree buyer-clean", man.get("tree") == "getidirector.com", man.get("tree"))
ck("pyproject author is Billy Fouts", 'authors = [{ name = "Billy Fouts" }]' in read("pyproject.toml"))
py = subprocess.run([sys.executable, "-c",
    "from idirector.remint import canonical_manifest;"
    "m=canonical_manifest([{'path':'a.py','bytes':1,'sha256':'0'*64}]);"
    "print(m['authorship']);print(m['files'][0]['authorship'])"],
    cwd=ROOT, capture_output=True, text=True, timeout=60)
ck("bundle manifest default authorship buyer-clean",
   py.returncode == 0 and py.stdout.strip().splitlines() == ["iDIRECTOR by Billy Fouts"] * 2,
   (py.stdout + py.stderr)[-300:])

# 5. rendered stamps
idx = read("index.html")
ck("index has no version-stamp element", "version-stamp" not in idx)
text = re.sub(r"<!--.*?-->", "", idx, flags=re.S)
text = re.sub(r"<script.*?</script>", "", text, flags=re.S)
for pat in (r"github\.io", r"\bv\d+\.\d+\b", r"\bb\d{8}-", r"classic view", r"engine:\s*undefined", r"tokenrouter"):
    ck(f"index rendered text zero /{pat}/", not re.search(pat, text, re.I))
a4 = read("js/app-04.js")
ck("app-04 no __IDIRECTOR_BUILD assignment", "__IDIRECTOR_BUILD = " not in a4)
stamp_lines = [ln for ln in a4.splitlines()
               if ("logActivity(" in ln or "throw new Error(" in ln) and re.search(r"\bb\d{8}-", ln)]
ck("app-04 rendered log/error lines carry no build stamp", not stamp_lines, str(stamp_lines[:2]))
ck("ui-theme scrubber ships no literal build stamp",
   not re.search(r"\bb\d{8}-|v2\.49", read("ui-theme.js")))
for f in ("js/app-01.js", "js/app-04.js", "js/app-44.js", "ui-theme.js", "css/app.css"):
    ck(f"cache-bust present for {f}", f"{f}?v=" in idx)

# 6. worker relay origins exactly canonical pair
w = read("worker/nvidia-relay.js")
origins = re.findall(r"'(https://[^']+)'", w.split("ALLOWED_ORIGINS")[1].split("]")[0]) \
    if "ALLOWED_ORIGINS" in w else []
ck("worker ALLOWED_ORIGINS == canonical pair",
   sorted(origins) == ["https://getidirector.com", "https://www.getidirector.com"], str(origins))

# 7. changed JS parses
for f in ("js/app-01.js", "js/app-04.js", "js/app-44.js", "ui-theme.js", "worker/nvidia-relay.js"):
    r = subprocess.run(["node", "--check", str(ROOT / f)], capture_output=True, text=True, timeout=60)
    ck(f"node --check {f}", r.returncode == 0, r.stderr[-300:])

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} pass / {len(results)-passed} fail / {len(results)} total  root={ROOT}")
sys.exit(0 if passed == len(results) else 1)
