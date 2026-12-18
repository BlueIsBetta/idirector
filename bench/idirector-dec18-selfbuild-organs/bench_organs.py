import pathlib, re, sys
root=pathlib.Path(sys.argv[1])
def txt(p):
    f=root/p
    return f.read_text(errors='replace') if f.exists() else ''
checks=[
 ('multi-round method', 'def dispatch_rounds' in txt('idirector/dispatch.py')),
 ('rounds ownership conflicts', 'outside_ownership' in txt('idirector/dispatch.py')),
 ('rounds supersedes recorded', 'superseded' in txt('idirector/dispatch.py')),
 ('api rounds wired', 'dispatch_rounds' in txt('idirector/api.py')),
 ('binary contract strict', 'binary_sha256_mismatch' in txt('idirector/contracts.py')),
 ('binary parse caps', '25_000_000' in txt('idirector/dispatch.py')),
 ('binary write bytes', 'content_b64' in txt('idirector/api.py') and '"wb"' in txt('idirector/api.py')),
 ('approval target helper', 'def approval_target' in txt('idirector/connectors.py')),
 ('approval fail closed unbound', 'is not bound to this exact target' in txt('idirector/connectors.py')),
 ('decision schema target', 'target TEXT' in txt('idirector/db.py') or '"target"' in txt('idirector/db.py')),
 ('decision enqueue binding', 'exact target binding' in txt('idirector/decisions.py')),
 ('BrainVault.set exported', 'set: setVaultKey' in txt('js/app-13.js')),
 ('vault verified roundtrip', 'vault round-trip mismatch' in txt('js/app-13.js')),
 ('no plaintext key LS writes', not re.search(r"localStorage\.setItem\([^)]*key:\s*(key|brain\.key|String\(key)", txt('js/app-03.js'))),
 ('metadata keyInVault', txt('js/app-03.js').count('keyInVault')>=5),
 ('cache bust organs1', 'organs1' in txt('index.html')),
]
passed=sum(1 for _,ok in checks if ok)
for name,ok in checks: print(('PASS' if ok else 'FAIL'),name)
print(f"{passed}/{len(checks)}")
sys.exit(0 if passed==len(checks) else 1)
