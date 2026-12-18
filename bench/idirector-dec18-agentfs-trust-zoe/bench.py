#!/usr/bin/env python3
"""Zoe trust bench: static invariants, able to fail. Usage: bench.py <src-root>
No repo code executed, no secret values (synthetic shapes only in comments)."""
import re, sys, pathlib
root = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/zoe/src')
def read(p): return (root/p).read_text(errors='ignore')
app03, app11, app13, index = read('js/app-03.js'), read('js/app-11.js'), read('js/app-13.js'), read('index.html')
checks = []
def chk(name, ok, where): checks.append((name, bool(ok), where))
# 1 plaintext key writes to localStorage in save paths
chk('no plaintext brain key written to localStorage',
    not re.search(r'localStorage\.setItem\((BRAIN_LS_KEY|METAMUSE_LS_KEY|NVIDIA_LS_KEY|TEAMMATE_BRAINS_LS_KEY)[^\n]*key\s*:\s*(key|brain\.key)', app03),
    'js/app-03.js saveApiKey/saveMetaMuseKey/saveNvidiaKey/saveTeammateBrain/updateDefaultModel/setBrainProvider')
# 2 clear also clears vault
chk('clear-key also deletes vault copy', 'setSecret' in app03.split('function clearApiKey')[1].split('function ')[0] if 'function clearApiKey' in app03 else False,
    'js/app-03.js clearApiKey/clearMetaMuseKey/clearNvidiaKey')
# 3 shared memory secret scan before persist + prompt injection
chk('shared-memory save scans for secrets', '__idirectorContainsSecret' in app03.split('async function saveSharedMemory')[1].split('function showMemoryConflict')[0],
    'js/app-03.js saveSharedMemory/runTool save_memory')
# 4 buyer copy: no free-key hunt / internal procedure seed
chk('buyer Brain tab has no free-key hunt section', 'free-key hunt' not in index.lower(), 'index.html:446-456')
chk('shared-memory seed has no internal key procedure', 'Free-Key Procedure' not in index and "Director's NVIDIA account" not in index, 'index.html:525-543')
# 5 relay disclosed / not personal subdomain
chk('NVIDIA relay not on personal workers.dev subdomain', 'workers.dev' not in app03, 'js/app-03.js:3844')
# 6 secret pattern coverage (shapes: stripe live, AWS, JWT)
chk('secret patterns cover sk_live/AKIA/JWT', all(s in app11 for s in ('sk_live','AKIA','eyJ')), 'js/app-11.js:40-47, js/app-13.js:19-25')
# 7 secret path coverage
chk('isSecretPath covers .env.local and *.env', '.env.' in app11.split('function isSecretPath')[1].split('\n')[0], 'js/app-11.js:33')
# 8 non-bundle download scanned
seg = app03.split('async function downloadDelivery')[1].split('try {')[0]
chk('non-bundle download secret-scanned', 'ContainsSecret' in seg or 'containsSecret' in seg, 'js/app-03.js:5288-5298')
# 9 python organs scan
chk('python put_file/add_document/create_bundle secret-scan',
    'contains_secret' in read('idirector/agentfs.py') and 'contains_secret' in read('idirector/memory.py') and 'contains_secret' in read('idirector/bundles.py'),
    'idirector/agentfs.py:66 memory.py:59 bundles.py:37')
# 10 prompt() not used for secret value
chk('secret entry not via visible prompt()', "prompt('Value for" not in app11, 'js/app-11.js promptSecret')
# 11 buyer-clean passes expected
chk('no github.io in buyer files', 'github.io' not in index and 'github.io' not in app03, 'index.html/js')
chk('no version stamp in index.html', not re.search(r'\bv\d+\.\d+\b', index), 'index.html')
fails = [c for c in checks if not c[1]]
for name, ok, where in checks: print(('PASS' if ok else 'FAIL'), name, '|', where)
print(f"{len(checks)-len(fails)}/{len(checks)} pass")
sys.exit(1 if fails else 0)
