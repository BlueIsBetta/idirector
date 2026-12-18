#!/usr/bin/env python3
"""Static bench: reads production text only, executes no repo code. Able to fail."""
import pathlib, re, sys
root = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/idirector-agentfs-leg')
def read(p): return (root/p).read_text(errors='replace')
idx, a03, a11, a12 = read('index.html'), read('js/app-03.js'), read('js/app-11.js'), read('js/app-12.js')
a13, lm = read('js/app-13.js'), read('long-memory.js')
checks=[]
def ck(name, cond): checks.append((name,bool(cond)))
# Buyer wording: hunt procedure internal only
ck('buyer Brain panel has no free-key hunt heading', 'free-key hunt' not in idx.lower())
ck('buyer Brain panel has no team procedure wording', 'team procedure' not in idx.lower())
ck('buyer panel plain add-key wording present', 'Add your brain key' in idx)
ck('shared-memory seed has no Free-Key Procedure heading', 'Free-Key Procedure' not in idx)
ck('shared-memory seed no key-ledger internal procedure', 'Keep the ledger' not in idx)
# Memory first-save: base must represent stored value (empty when absent), seed kept separate
ck('memory base empty when storage absent', "memoryBoxBase = ''" in a03 and 'memorySeedText' in a03)
ck('memory save compares stored vs base with seed fallback', 'storedNow !== memoryBoxBase' in a03)
# AgentFS cache only after persist / rollback on failure
ck('persistFile does not cache before durable write', 'cache[k] = content;\n        // Fallback' not in a11)
ck('persistFile caches after success', a11.count('cache[k] = content')>=1 and 'cacheAfter()' in a11 and a11.index('read-back mismatch') < a11.index('cacheAfter();', a11.index('read-back mismatch')))
ck('write read-back verifies', 'read-back' in a11 or 'readBack' in a11)
# Hosted truth
ck('helper offline optional wording', 'Not connected — optional' in a12)
ck('no hosted claim without probe', 'not been checked yet' in a12)
ck('unpreserved conflicts reported', 'could not be kept' in a12)
ck('partial init keeps main files', 'loadedMainFiles' in a11)
ck('stored empty memory truth', 'storedMemory' in a03)
ck('long memory stored first', 'stored!==null' in lm)
ck('clear key clears vault', 'BrainVault.clear' in a03 and 'clearVaultKey' in a13)
fails=[n for n,ok in checks if not ok]
for n,ok in checks: print(('PASS ' if ok else 'FAIL ')+n)
print(f"{len(checks)-len(fails)}/{len(checks)} pass")
sys.exit(1 if fails else 0)
