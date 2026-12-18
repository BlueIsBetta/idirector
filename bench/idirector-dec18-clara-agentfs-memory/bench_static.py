#!/usr/bin/env python3
"""Clara static bench: reads production source as TEXT only, executes none of it.
Usage: bench_static.py <repo-dir>   Exit 1 if any check fails (able to fail)."""
import pathlib, re, sys
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
def read(p):
    try: return (root / p).read_text(errors='replace')
    except OSError: return ''
app11, app12, app48 = read('js/app-11.js'), read('js/app-12.js'), read('js/app-48.js')
app03, app05, index, lm = read('js/app-03.js'), read('js/app-05.js'), read('index.html'), read('long-memory.js')
checks = []
def chk(name, ok): checks.append((name, bool(ok)))

# AgentFS persistence
chk('persistFile does not cache before durable write succeeds',
    'function persistFile(k, content) {\n        cache[k] = content;' not in app11)
chk('init keeps loaded IDB files if secrets read fails (no seed-overwrite path)',
    'loadedFiles' in app11)
chk('cross-tab AgentFS invalidation exists (BroadcastChannel)',
    'BroadcastChannel' in app11)
chk('fallback reconcile by updatedAt present (prior Clara/Finn fix)',
    'lsFileRecord' in app11 and ">= (main.updatedAt" in app11)
chk('secret ciphertext never falls back to localStorage',
    'rec.ct && backend !==' in app11)
chk('local health is a real probe, not assumed',
    '__health_probe__' in app11 and 'lastLocalHealth = null' in app11)

# Shared / long memory persistence
chk('sharedMemoryText: stored empty string is truth, no default-text fallback',
    "if (s !== null && s !== undefined) return" in app03 or 'storedIsTruth' in app03)
chk('long-memory pack prefers stored memory over textarea',
    lm.find("localStorage.getItem('idirector-memory-v1')") < lm.find('el.value')
    and "full=(el&&el.value)" not in lm)
chk('shared memory save verified by read-back under lock',
    'read-back mismatch' in app03 and '__withMemoryLock' in app03)

# Hosted/helper backend truth wording
chk('no buyer-visible nanomuse/daemon-serve instruction (app-48)',
    'nanomuse serve' not in app48 and 'Pair the daemon first' not in app48
    and 'not loopback' not in app48)
chk('app-48 health verifies operator payload before claiming connected',
    'r.operator' in app48 and re.search(r'if \(!r\.operator\)', app48) is not None)
chk('app-12 probe requires status ok (not any version field)',
    "h.version" not in app12.split('async function probe')[1].split('} catch')[0]
    if 'async function probe' in app12 else False)
chk('app-12 does not claim paired/syncing from token presence alone',
    'Paired with the helper on this computer. Teammate files sync to disk here.' not in app12)
chk('optional-helper plain wording present (app-12 panel)',
    'Without it, files stay in this browser' in app12)

# Buyer-visible free-key hunt / internal procedure
chk('index: no free-key hunt team-procedure section',
    'free-key hunt' not in index and 'Maya, Finn, and Devon follow this team procedure' not in index)
chk('index: shared-memory default has no internal key procedure',
    'Free-Key Procedure' not in index and 'Key Governance' not in index
    and 'Manager' not in index.split('shared-memory-textarea')[1].split('</textarea>')[0]
    if 'shared-memory-textarea' in index else False)
chk('index: teammate keys not presented as own-key-each procedure',
    'Teammate keys — your own key each' not in index)
chk('index: shared-chain wording present (own key last)',
    'then an own key last' in index)
chk('prompt hunt text uses plain buyer words, not Director procedure',
    'walks the Director through' not in app03 and 'Brain Scout' not in app05)

fails = [n for n, ok in checks if not ok]
for n, ok in checks: print(('PASS ' if ok else 'FAIL ') + n)
print(f'{len(checks)-len(fails)}/{len(checks)} pass, {len(fails)} fail')
sys.exit(1 if fails else 0)
