#!/usr/bin/env python3
"""Finn/Devon/Maya bench vs production 1e26e0f (static, bench score 0).

Usage: bench_finn_devon_maya.py <tree-root>
Tree root must contain idirector/checkout.py and
bench/idirector-dec18-connectors-hardening/leg-clara/bench_clara.py
(exact files fetched via gh api at the named commit, or a patched copy).
No network, no payment, no secrets, imports nothing from the tree.
Exit 1 if any check FAILs: PASS = contract holds in the exact text.
"""
import os, sys

ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.getcwd()
R = []
def check(name, ok, detail=""):
    R.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f" :: {detail}" if detail and not ok else ""))
def read(rel):
    p = os.path.join(ROOT, rel)
    return open(p, encoding="utf-8", errors="replace").read() if os.path.exists(p) else ""

checkout = read("idirector/checkout.py")
mailer = read("idirector/license_email.py")
api = read("idirector/api.py")
config = read("idirector/config.py")
clara = read("bench/idirector-dec18-connectors-hardening/leg-clara/bench_clara.py")
tests = read("tests/test_stripe_test_mode_checkout.py")

# 1. Opaque price_id: $14.99 asserted, not assumed.
check("PRICE expected amount/currency named in checkout (1499/usd)",
      "EXPECTED_AMOUNT_CENTS = 1499" in checkout and 'EXPECTED_CURRENCY = "usd"' in checkout,
      "price_id is opaque env; amount/currency unverified in code")
check("PRICE session response amount/currency asserted before URL handed out",
      'data.get("amount_total") != EXPECTED_AMOUNT_CENTS' in checkout
      and "price_amount_mismatch" in checkout
      and checkout.index("price_amount_mismatch") < checkout.index('sess = {"id": sid, "url": url,'),
      "wrong-amount price would hand buyer a live checkout URL")
check("PRICE mode=payment retained (recurring price unusable)",
      '"mode": "payment"' in checkout)
check("PRICE webhook normalizes amount_total/currency",
      '"amount_total": data.get("amount_total")' in checkout
      and '"currency": data.get("currency")' in checkout,
      "_normalize drops amount fields, paid event cannot be checked")
check("PRICE paid webhook wrong amount issues no license (fail closed)",
      'ev.get("amount_total") != EXPECTED_AMOUNT_CENTS' in checkout
      and "no license issued" in checkout,
      "any paid amount mints a perpetual license")
# Predicate table the assertion must implement (bench-side simulation).
def price_ok(amount, currency):
    return amount == 1499 and currency == "usd"
check("PRICE predicate table: only 1499/usd passes",
      price_ok(1499, "usd") and not any(price_ok(a, c) for a, c in
          [(100, "usd"), (1499, "eur"), (None, "usd"), (1499, None), (0, "usd")]))

# 2. In-tree license-email sender: claim verifiable at the exact commit.
check("EMAIL sender exists in tree (idirector/license_email.py)",
      bool(mailer), "no mailer in tree; worker/ is nvidia-relay only, "
      "emailed-automatically depends on out-of-tree Worker")
check("EMAIL sender is Resend from licenses@getidirector.com, env-labelled key",
      "https://api.resend.com/emails" in mailer
      and "licenses@getidirector.com" in mailer
      and "IDIRECTOR_RESEND_API_KEY" in mailer)
check("EMAIL sender idempotent per session, transport injectable, key never returned",
      "Idempotency-Key" in mailer and "license-{session_id}" in mailer
      and "transport" in mailer and "__repr__" in mailer)
check("EMAIL wired into CheckoutService send-once with retry on redelivery",
      "license_mailer" in checkout and "_send_license_email" in checkout
      and "checkout_license_emails" in checkout
      and 'license_email_status="not_configured"' in checkout.replace(" ", "")
      or "not_configured" in checkout,
      "issued key is returned to webhook caller only, never emailed")
check("EMAIL api/config wiring names missing label honestly",
      "ResendLicenseMailer" in api and "license_email_missing_labels" in api
      and "IDIRECTOR_RESEND_API_KEY" in config,
      "no config/env label for the sender in tree")
check("EMAIL+PRICE regression tests present (wrong amount, send-once/retry)",
      "test_wrong_amount_or_currency_session_refused" in tests
      and "test_paid_webhook_wrong_amount_issues_no_license" in tests
      and "test_license_email_sent_once_and_failure_retries" in tests)

# 3. Bench approval schema: current kind/target/single-use, not legacy.
check("APPROVAL bench_clara uses kind/target-bound approval_target",
      "approval_target" in clara and '"kind": kind' in clara
      and '"target": target' in clara,
      "stale bench schema {status: approved} only; product fails closed")
check("APPROVAL bench_clara implements single-use consume_decision + replay refused",
      "def consume_decision" in clara and "replay" in clara)
check("APPROVAL no legacy dec-ok approved-only record remains",
      '"dec-ok": {"status": "approved"}' not in clara
      and 'decision_id="dec-ok"' not in clara)
check("APPROVAL daemon check proves approval passed (server actually hit)",
      "daemon never reached server" in clara,
      "check could pass spuriously on stale-approval refusal")

fails = [n for n, ok in R if not ok]
print(f"\n{len(R)-len(fails)}/{len(R)} pass, {len(fails)} FAIL (bench 0, root={ROOT})")
sys.exit(1 if fails else 0)
