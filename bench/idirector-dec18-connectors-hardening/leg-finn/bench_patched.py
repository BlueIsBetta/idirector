#!/usr/bin/env python3
"""Finn diagnostics bench vs production a312dbda (bench only, score 0).
Able-to-fail: PASS = contract holds; FAIL = demonstrated defect/gap.
Exit 1 if any FAIL. No network/payment/secrets; temp dirs only."""
import os, sys, json, stat, shutil, tempfile, subprocess
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "patched"))
from idirector.db import Database
from idirector.events import EventLog
from idirector.rollback import RollbackService, _safe_rel

R = []
def check(name, ok, detail=""):
    R.append((name, bool(ok), detail)); print(("PASS " if ok else "FAIL ") + name + (f" :: {detail}" if detail else ""))

def fresh(tmp):
    db = Database(os.path.join(tmp, "t.db")); return db, RollbackService(db, EventLog(db))
def tree(root):
    out = {}
    for dp, dns, fns in os.walk(root):
        for f in fns:
            p = os.path.join(dp, f); out[os.path.relpath(p, root)] = open(p, "rb").read()
    return out

with tempfile.TemporaryDirectory() as tmp:
    # --- rollback contract that should hold ---
    db, rb = fresh(tmp)
    st = os.path.join(tmp, "staging"); bk = os.path.join(tmp, "backups")
    os.makedirs(os.path.join(st, "sub", "empty")); os.makedirs(bk)
    open(os.path.join(st, "a.txt"), "w").write("orig")
    open(os.path.join(st, ".rollback-manifest.json"), "w").write("keepme")
    open(os.path.join(st, "sub", "b.txt"), "w").write("B")
    rec = rb.snapshot(st, "t", bk)
    open(os.path.join(st, "a.txt"), "w").write("changed")
    open(os.path.join(st, "extra.txt"), "w").write("extra")
    os.chmod(st, 0o755)
    res = rb.restore(rec["id"], bk)
    t = tree(st)
    check("RB exact restore files+legacy-manifest preserved, extra removed",
          res["restored"] and t.get("a.txt") == b"orig" and t.get(".rollback-manifest.json") == b"keepme"
          and "extra.txt" not in t and t.get("sub/b.txt") == b"B")
    check("RB empty dirs restored", os.path.isdir(os.path.join(st, "sub", "empty")))
    check("RB staging root mode preserved (live-safe)", stat.S_IMODE(os.stat(st).st_mode) == 0o755,
          f"mode={oct(stat.S_IMODE(os.stat(st).st_mode))} (mkdtemp 0700 swapped in)")

    # corrupt backup -> staging untouched (verify before swap)
    rec2 = rb.snapshot(st, "t2", bk)
    victim = os.path.join(bk, rec2["id"], "a.txt"); open(victim, "w").write("corrupt!")
    before = tree(st)
    try: rb.restore(rec2["id"], bk); ok = False
    except Exception: ok = tree(st) == before
    check("RB corrupt backup refused, staging byte-identical", ok)

    # traversal / unsafe ids+paths refused before touch
    for bad in ["../x", "/abs", "a\\b", "a/../b", "C:/x", "", "a//b", "./a"]:
        try: _safe_rel(bad, "x"); ok = False
        except Exception: ok = True
        if not ok: break
    check("RB _safe_rel refuses traversal/abs/backslash/drive/empty-seg", ok)
    for bad in ["CON", "a./b", "a /b", "nul.txt"]:
        try: _safe_rel(bad, "x"); ok = False
        except Exception: ok = True
        if not ok: break
    check("RB _safe_rel refuses Windows reserved/trailing-dot/space", ok, "accepted (portability gap)")
    try: rb.restore("../../etc", bk); ok = False
    except Exception: ok = True
    check("RB traversal rid refused", ok)

    # symlink file/dir in staging refused at snapshot
    st2 = os.path.join(tmp, "st2"); os.makedirs(st2)
    open(os.path.join(tmp, "outside.txt"), "w").write("secret-ish")
    os.symlink(os.path.join(tmp, "outside.txt"), os.path.join(st2, "link.txt"))
    try: rb.snapshot(st2, "s", bk); ok = False
    except Exception: ok = True
    check("RB snapshot refuses symlinked file", ok)
    os.remove(os.path.join(st2, "link.txt")); os.symlink(tmp, os.path.join(st2, "linkdir"))
    try: rb.snapshot(st2, "s", bk); ok = False
    except Exception: ok = True
    check("RB snapshot refuses symlinked dir", ok)

    # backup root inside staging refused (lexical)
    try: rb.snapshot(st, "s", os.path.join(st, "bk")); ok = False
    except Exception: ok = True
    check("RB backup-inside-staging refused (lexical path)", ok)
    # ...but via symlink alias (_inside uses abspath, not realpath)
    st3 = os.path.join(tmp, "st3"); os.makedirs(os.path.join(st3, "sub"))
    alias = os.path.join(tmp, "alias"); os.symlink(os.path.join(st3, "sub"), alias)
    try:
        r3 = rb.snapshot(st3, "s", alias)
        polluted = os.path.isdir(os.path.join(st3, "sub", r3["id"]))
        ok = not polluted; detail = f"backup created INSIDE staging via symlink alias: sub/{r3['id']}"
    except Exception as e:
        ok, detail = True, f"refused: {e}"
    check("RB backup-inside-staging refused via symlink alias", ok, detail)

    # manifest dirs tamper: extra empty dir not in snapshot/record
    st4 = os.path.join(tmp, "st4"); os.makedirs(st4); open(os.path.join(st4, "x"), "w").write("1")
    r4 = rb.snapshot(st4, "s", bk)
    mp = os.path.join(bk, r4["id"] + ".manifest.json"); m = json.load(open(mp))
    m["dirs"] = ["tampered-empty"]; m["files"] = [{"path": "ghost", "bytes": 1, "sha256": "0"*64}]
    json.dump(m, open(mp, "w"))
    try: rb.restore(r4["id"], bk)
    except Exception: pass  # patched: refusal is the pass
    check("RB manifest dirs/files mismatch refused (exact tree incl dirs)",
          not os.path.exists(os.path.join(st4, "tampered-empty")),
          "tampered manifest dir created; manifest files never cross-checked vs record")

    # empty snapshot restore wipes later content with no guard/confirm
    st5 = os.path.join(tmp, "st5"); os.makedirs(st5)
    r5 = rb.snapshot(st5, "empty", bk)
    open(os.path.join(st5, "important.txt"), "w").write("work")
    try: rb.restore(r5["id"], bk)
    except Exception: pass  # patched: refusal is the pass
    check("RB empty-record restore cannot silently wipe staging",
          os.path.exists(os.path.join(st5, "important.txt")),
          "empty changed_files verified trivially, swap deleted all staging content")

    # DB failure after swap: restore already destructive, error surfaces as failure
    st6 = os.path.join(tmp, "st6"); os.makedirs(st6); open(os.path.join(st6, "x"), "w").write("orig")
    r6 = rb.snapshot(st6, "s", bk); open(os.path.join(st6, "x"), "w").write("newer")
    orig_mark = db.mark_rollback_restored
    db.mark_rollback_restored = lambda rid: (_ for _ in ()).throw(RuntimeError("db down"))
    try: rb.restore(r6["id"], bk); raised = False
    except RuntimeError: raised = True
    db.mark_rollback_restored = orig_mark
    check("RB post-swap DB failure does not report failure after destroying old tree",
          not (raised and open(os.path.join(st6, "x")).read() == "orig"),
          "swap+rmtree(old) done, then mark/events raise -> caller sees failure, no way back")

    # FIFO in staging: snapshot must refuse, not hang
    code = ("import sys,os;sys.path.insert(0,%r);"
            "from idirector.db import Database;from idirector.events import EventLog;"
            "from idirector.rollback import RollbackService;"
            "tmp=%r;st=os.path.join(tmp,'stfifo');os.makedirs(st);os.mkfifo(os.path.join(st,'pipe'));"
            "bk=os.path.join(tmp,'bkfifo');os.makedirs(bk);"
            "db=Database(os.path.join(tmp,'f.db'));RollbackService(db,EventLog(db)).snapshot(st,'s',bk);print('done')"
            ) % (os.path.join(os.path.dirname(__file__), "patched"), tmp)
    try:
        p = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=5)
        ok, detail = p.returncode != 0, (p.stdout + p.stderr)[-120:]
    except subprocess.TimeoutExpired:
        ok, detail = False, "snapshot hung >5s copying FIFO (no isfile/special-file check)"
    check("RB snapshot refuses FIFO/special file instead of hanging", ok, detail)
    db.close()

# --- checkout disclosure (static, a312 src) ---
src = os.path.join(os.path.dirname(__file__), "patched")
app08 = open(os.path.join(src, "js/app-08.js")).read()
index = open(os.path.join(src, "index.html")).read()
checkout = open(os.path.join(src, "idirector/checkout.py")).read()
license_py = open(os.path.join(src, "idirector/license.py")).read()
license_email = open(os.path.join(src, "idirector/license_email.py")).read()
for label, marker in [("modal", "LICENSE_MODAL_HTML"), ("section", "LICENSE_SECTION_HTML")]:
    seg = app08[app08.index(marker):app08.index(marker) + 4000]
    need = ["$14.99", "one time", "Perpetual license: no expiry, no subscription",
            "will not be charged again", "Secure checkout by Stripe",
            "emailed automatically from licenses@getidirector.com", "Settings &gt; Brain"]
    check(f"CO {label} disclosure complete", all(n in seg for n in need),
          "missing: " + ",".join(n for n in need if n not in seg))
    check(f"CO {label} disclosure before checkout link",
          seg.index("$14.99") < seg.index("Continue to Secure Checkout"))
check("CO checkout URL https Stripe + noopener",
      "https://buy.stripe.com/" in app08 and 'rel="noopener noreferrer"' in app08)
check("CO unlicensed: upgrade+Activate Studio open modal, demo terms shown",
      "openLicenseModal()" in index and "5 dispatches a day" in app08)
modal_fn = app08[app08.index("function openLicenseModal"):app08.index("function closeLicenseModal")]
check("CO licensed: openLicenseModal guards already-licensed (no re-sell pitch)",
      "licenseIsActive" in modal_fn, "no licensed check in openLicenseModal; identical $14.99 pitch")
refresh = app08[app08.index("function refreshLicenseUI"):app08.index("var LICENSE_ERROR_MESSAGES")]
check("CO licensed: section checkout link hidden/disabled/warned do-not-buy-again",
      "license-checkout-link" in refresh,
      "refresh hides upgrade/sx-activate only; Settings checkout stays live, copy says 'stays available whether licensed or demo', no already-own warning by link")
check("CO modal: email recovery (same email as checkout / spam / not arrived)",
      any(w in app08[app08.index("LICENSE_MODAL_HTML"):app08.index("LICENSE_SECTION_HTML")]
          for w in ["spam", "same email", "does not arrive", "doesn't arrive"]),
      "modal only says emailed automatically; no typo/spam/recovery path")
check("CO modal: activation needs internet/server verify disclosed",
      "verified with our license server" in app08[app08.index("LICENSE_MODAL_HTML"):app08.index("LICENSE_SECTION_HTML")],
      "disclosed in section only, not modal")
check("CO perpetual issuer: term perpetual, no exp, exp rejected",
      '"term": "perpetual"' in license_py and 'payload.get("term") != "perpetual" or "exp" in payload' in license_py)
check("CO python Stripe: mode=payment, test-key only, livemode refused",
      '"mode": "payment"' in checkout and "sk_test_/rk_test_" in checkout and 'data.get("livemode") is not False' in checkout)
check("CO python checkout asserts $14.99/1499 amount+currency of price",
      "1499" in checkout, "price_id is opaque env; amount/recurring nature unverified in code")
check("CO license-email sender exists in tree (idirector/license_email.py)",
      "resend" in license_email.lower() and "licenses@getidirector.com" in license_email,
      "sender needle stale: expected Resend sender in idirector/license_email.py")

fails = [n for n, ok, _ in R if not ok]
print(f"\n{len(R)-len(fails)}/{len(R)} pass, {len(fails)} FAIL (bench 0)")
sys.exit(1 if fails else 0)
