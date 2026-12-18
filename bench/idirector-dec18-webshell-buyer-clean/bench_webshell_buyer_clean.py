#!/usr/bin/env python3
"""Bench: web shell demo must not expose extra tabs or Director bootstrap.
Reads files under root arg (default /tmp/webshell). Able to fail."""
import re, sys, pathlib
root = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "/tmp/webshell")
html = (root/"web/index.html").read_text()
app = (root/"web/js/app.js").read_text()
fails=[]
GATED=["memory","model","operator","project","agentfs","device"]
for v in GATED:
    m=re.search(r'<button[^>]*data-view="%s"[^>]*>'%v, html)
    if not m: fails.append(f"tab {v} missing")
    elif "hidden" not in m.group(0): fails.append(f"tab {v} not hidden by default (demo)")
    elif "data-licensed-only" not in m.group(0): fails.append(f"tab {v} lacks data-licensed-only marker")
for v in ["surface","office","chat","team","brain","settings"]:
    m=re.search(r'<button[^>]*data-view="%s"[^>]*>'%v, html)
    if not m or "hidden" in m.group(0): fails.append(f"core tab {v} must stay visible in demo")
# Director bootstrap card hidden by default + marked
m=re.search(r'<div[^>]*id="director-session-card"[^>]*>', html)
if not m: fails.append("director-session-card id missing")
elif "hidden" not in m.group(0) or "data-licensed-only" not in m.group(0):
    fails.append("director bootstrap card not hidden/marked by default")
if 'id="auth-bootstrap-input"' not in html: fails.append("bootstrap input removed (must stay for licensed)")
# app.js gating logic
for needle in ["data-licensed-only","!lic.demo","GATED_VIEWS"]:
    if needle not in app: fails.append(f"app.js missing gating needle {needle}")
# navigate must refuse gated view in demo (redirect surface)
if not re.search(r"GATED_VIEWS\.includes\(view\)[^\n]*\n?[^\n]*surface", app):
    fails.append("navigate() does not redirect gated demo view to surface")
if fails:
    print("FAIL %d"%len(fails)); [print(" -",f) for f in fails]; sys.exit(1)
print("PASS webshell buyer-clean: 6 gated tabs + bootstrap hidden in demo, core tabs visible, navigate guard present")
