#!/usr/bin/env python3
"""Static bench for license-entry regression. Reads text only; executes no app code."""
import pathlib, sys
root = pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path('/tmp/lic')
app = (root/'js/app-08.js').read_text()
index = (root/'index.html').read_text()
checks = {
 'brain anchor exists': 'id="tab-brain"' in index and 'space-y-5' in index,
 'section injected into Brain tab': "#tab-brain .space-y-5" in app and "insertAdjacentHTML('afterend', LICENSE_SECTION_HTML)" in app,
 'ensure is idempotent': "getElementById('license-section')" in app and 'function licenseEnsureSection()' in app,
 'modal already-key routes to entry': 'onclick="goToLicenseEntry()"' in app and 'I already have a key' in app,
 'entry focuses input': "getElementById('license-key-input')" in app and '.focus(' in app and 'scrollIntoView' in app,
 'licensed modal no double buy': "if (licenseIsActive()) { goToLicenseEntry(); return; }" in app,
 'checkout hidden when licensed': "coLink.classList.toggle('hidden', active)" in app and 'do not buy again' in app,
 'no checksum fallback': 'licenseChecksum' not in app and 'LICENSE_CHARSET' not in app,
 'input preserved errors': 'Your key stays in the box' in app,
 'cache bust updated': 'app-08.js?v=20261218-license-entry1' in index,
}
failed=[k for k,v in checks.items() if not v]
for k,v in checks.items(): print(('PASS' if v else 'FAIL'),k)
print(f"{len(checks)-len(failed)}/{len(checks)}")
sys.exit(1 if failed else 0)
