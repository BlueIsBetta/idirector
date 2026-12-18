#!/usr/bin/env python3
import pathlib, sys
root = pathlib.Path(sys.argv[1])
def read(p): return (root/p).read_text(errors='replace')
idx, a03, a08, web = read('index.html'), read('js/app-03.js'), read('js/app-08.js'), read('web/index.html')
lic, api = read('idirector/license.py'), read('idirector/api.py')
checks = {
 'nvidia field identity': 'data-key-label="NVIDIA_API_KEY"' in idx,
 'gemini field identity': 'data-key-label="GEMINI_API_KEY"' in idx,
 'license masked app': '<input type="password" id="license-key-input"' in a08,
 'license masked web': 'id="license-key-input" type="password"' in web,
 'no DOM repopulate brain': 'keyEl.value = brain.key' not in a03 and 'nvKeyEl.value = nv.key' not in a03,
 'no teammate value repopulate': "value=\"' + esc(own.key" not in a03,
 'empty save keeps nvidia': 'value.trim() || nv.key' in a03,
 'cache bust app03': 'app-03.js?v=20261218-securefill1' in idx,
 'cache bust app08': 'app-08.js?v=20261218-securefill1' in idx,
 'no ephemeral secret': 'ephemeral_in_memory' not in lic and 'ephemeral_in_memory' not in api,
 'issue blocked absent': 'license secret missing' in lic,
 'prev kid': 'IDIRECTOR_LICENSE_SECRET_PREV' in lic,
 'checksum deleted': 'def checksum' not in lic,
}
for k,v in checks.items(): print(('PASS' if v else 'FAIL'), k)
print(f"{sum(checks.values())}/{len(checks)}")
sys.exit(0 if all(checks.values()) else 1)
