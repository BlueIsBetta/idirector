import pathlib, re, sys
root=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/idirector-fix')
idx=(root/'web/index.html').read_text(); views=(root/'web/js/views.js').read_text(); test=(root/'web/js/app.test.js').read_text()
checks=[
 ("disclosure price", "$14.99 — one time" in idx),
 ("perpetual", "Perpetual license: no expiry, no subscription" in idx),
 ("not charged again", "you will not be charged again" in idx),
 ("stripe secure", "Secure checkout by Stripe" in idx),
 ("license email", "licenses@getidirector.com" in idx),
 ("fallback verdict price", "$14.99 one time, perpetual license" in views),
 ("fallback verdict email", "licenses@getidirector.com after checkout" in views),
 ("plain nvidia label", 'nvidia: "NVIDIA brain"' in views),
 ("plain gemini label", 'gemini: "Gemini backup"' in views),
 ("plain own label", 'own_key: "Your own key (optional, last)"' in views),
 ("no raw k render", 'k + ": "' not in views),
 ("unknown filtered", "Object.keys(pcLabels).filter" in views),
 ("test disclosure", "checkout disclosure carries $14.99" in test),
]
for n,ok in checks: print(("PASS " if ok else "FAIL ")+n)
print(f"{sum(ok for _,ok in checks)}/{len(checks)}")
sys.exit(0 if all(ok for _,ok in checks) else 1)
