"""Everest/tool fix tests: auth/CSRF, signed license, checkout socket+swap,
bundle bytes/tamper/open-run, exact rollback, promotion machine. Bench only."""
import hashlib, hmac, io, json, os, secrets, tempfile, threading, time, unittest
import urllib.request, urllib.error, zipfile
from idirector.api import AppContext, make_server
from idirector.config import default_config, write_config
from idirector.checkout import StripeShapedAdapter, StubAdapter, CheckoutService, sign_webhook_payload
from idirector.license import LicenseService, issue_license_key, validate_license_key
from idirector.db import Database
from idirector.events import EventLog
from idirector.promotion import PromotionMachine
from idirector.errors import BlockedError, InvalidError, UnsafeError

class FixBase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        cfg = os.path.join(self.tmp.name, "config.json"); write_config(cfg, default_config())
        self.wh_secret = secrets.token_hex(16)  # in-memory test secret only
        self.adapter = StripeShapedAdapter(self.wh_secret)
        self.ctx = AppContext(cfg, os.path.join(self.tmp.name,"t.db"),
            os.path.join(self.tmp.name,"bundles"), os.path.join(self.tmp.name,"open"),
            os.path.join(self.tmp.name,"web"), os.path.join(self.tmp.name,"auth.json"),
            checkout_adapter=self.adapter, director_bootstrap_code="test-bootstrap", license_secret="fixture-license-test")
        for d in (self.ctx.bundles_root, self.ctx.open_root, self.ctx.web_root): os.makedirs(d, exist_ok=True)
        self.httpd = make_server(self.ctx, "127.0.0.1", 0); self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        sess = self.ctx.auth.create_session_with_csrf()
        self.H = {"Authorization": f"Bearer {sess['token']}", "X-CSRF-Token": sess["csrf_token"]}
    def tearDown(self):
        for bid in list(self.ctx.bundles._open_servers): self.ctx.bundles.close_open(bid)
        self.httpd.shutdown(); self.httpd.server_close(); self.ctx.db.close(); self.tmp.cleanup()
    def req(self, method, path, body=None, headers=None, raw=None):
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        r = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data,
            headers={"Content-Type":"application/json", **(headers or {})}, method=method)
        try:
            with urllib.request.urlopen(r, timeout=5) as resp: return resp.status, dict(resp.headers), resp.read()
        except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()
    def j(self, *a, **k):
        s,h,b = self.req(*a, **k); return s, json.loads(b.decode())
    def make_bundle(self, files=None):
        src = os.path.join(self.tmp.name, "src"+secrets.token_hex(3)); os.makedirs(src)
        for n,c in (files or {"index.html":"<h1>RUNMARKER</h1>"}).items():
            p=os.path.join(src,n); os.makedirs(os.path.dirname(p),exist_ok=True)
            with open(p,"w") as fh: fh.write(c)
        s,b = self.j("POST","/api/bundles",{"project_id":"p1","source_dir":src},headers=self.H)
        assert s==201, b; return b["data"]["bundle_id"], src

class TestAuthLicense(FixBase):
    def test_unauth_project_create_rejected(self):
        s,b = self.j("POST","/api/projects",{"title":"T","director_intent":"x"})
        self.assertEqual(s,403)
    def test_auth_without_csrf_rejected(self):
        s,b = self.j("POST","/api/projects",{"title":"T","director_intent":"x"},
                     headers={"Authorization":self.H["Authorization"]})
        self.assertEqual(s,403)
    def test_auth_csrf_project_create_ok(self):
        s,b = self.j("POST","/api/projects",{"title":"T","director_intent":"x"},headers=self.H)
        self.assertEqual(s,201)
    def test_bootstrap_session_mint_and_bad_bootstrap(self):
        s,b = self.j("POST","/api/auth/session",{},headers={"X-Director-Bootstrap":"wrong"})
        self.assertEqual(s,403)
        s,b = self.j("POST","/api/auth/session",{},headers={"X-Director-Bootstrap":"test-bootstrap"})
        self.assertEqual(s,201); self.assertIn("csrf_token", b["data"])
    def test_arbitrary_and_tampered_rejected_perpetual_accepted(self):
        for key in ["IDIR-AAAA-AAAA-AAAA-AAAA"]:
            s,b = self.j("POST","/api/license/activate",{"key":key},headers=self.H); self.assertEqual(s,400)
        good = self.ctx.license.issue_key("x")
        tampered = good[:-1] + ("0" if good[-1]!="0" else "1")
        s,b = self.j("POST","/api/license/activate",{"key":tampered},headers=self.H); self.assertEqual(s,400)
        s,b = self.j("GET","/api/license",headers=self.H); self.assertTrue(b["data"]["demo"])
        old = self.ctx.license.issue_key("x", issued_at=1)
        s,b = self.j("POST","/api/license/activate",{"key":old},headers=self.H)
        self.assertEqual(s,200); self.assertTrue(b["data"]["licensed"])
        s,b = self.j("POST","/api/license/activate",{"key":good},headers=self.H)
        self.assertEqual(s,200); self.assertTrue(b["data"]["licensed"])
    def test_providers_configured_false_when_null(self):
        saved = {v: os.environ.pop(v, None) for v in
                 ("IDIRECTOR_NVIDIA_API_KEY", "IDIRECTOR_GEMINI_API_KEY")}
        try:
            s,b = self.j("GET","/api/state",headers=self.H)
        finally:
            for v, val in saved.items():
                if val is not None:
                    os.environ[v] = val
        self.assertFalse(b["data"]["providers_configured"])

class TestCheckout(FixBase):
    def event(self, eid="evt_1", paid="paid", sid="cs_test_1"):
        return json.dumps({"id":eid,"type":"checkout.session.completed",
            "data":{"object":{"id":sid,"payment_status":paid,"amount_total":1499,"currency":"usd","customer_email":"b@example.com"}}}).encode()
    def test_checkout_session_idempotent(self):
        s1,b1 = self.j("POST","/api/checkout/sessions",{"email":"b@example.com","idempotency_key":"k1"})
        s2,b2 = self.j("POST","/api/checkout/sessions",{"email":"b@example.com","idempotency_key":"k1"})
        self.assertEqual((s1,s2),(201,201)); self.assertEqual(b1["data"]["id"],b2["data"]["id"])
        self.assertTrue(b2["data"]["idempotent_replay"]); self.assertFalse(b1["data"]["livemode"])
        s3,_ = self.j("POST","/api/checkout/sessions",{"email":"other@example.com","idempotency_key":"k1"})
        self.assertEqual(s3,400)
    def test_webhook_paid_issues_license_once_duplicate_same(self):
        raw=self.event(); sig=sign_webhook_payload(self.wh_secret, raw)
        s,b = self.j("POST","/api/stripe/webhook",raw=raw,headers={"Stripe-Signature":sig})
        self.assertEqual(s,200); self.assertTrue(b["data"]["license_issued"])
        key=b["data"]["license_key"]; self.assertTrue(self.ctx.license.validate(key))
        s,b2 = self.j("POST","/api/stripe/webhook",raw=raw,headers={"Stripe-Signature":sig})
        self.assertTrue(b2["data"]["duplicate"]); self.assertEqual(b2["data"]["license_key"],key)
    def test_webhook_unpaid_no_license_and_bad_sig_rejected(self):
        raw=self.event(eid="evt_u",paid="unpaid",sid="cs_test_u")
        s,b = self.j("POST","/api/stripe/webhook",raw=raw,
                     headers={"Stripe-Signature":sign_webhook_payload(self.wh_secret,raw)})
        self.assertEqual(s,200); self.assertFalse(b["data"]["license_issued"]); self.assertNotIn("license_key",b["data"])
        raw2=self.event(eid="evt_bad")
        s,b = self.j("POST","/api/stripe/webhook",raw=raw2,headers={"Stripe-Signature":"t=1,v1=deadbeef"})
        self.assertEqual(s,403)
        s,b = self.j("POST","/api/stripe/webhook",raw=raw2)  # no signature
        self.assertEqual(s,403)
    def test_adapter_swap_stub_vs_stripe_same_engine(self):
        # Same CheckoutService engine, two adapters: contract holds for both.
        for adapter, sign in [(StripeShapedAdapter(self.wh_secret),
                               lambda raw: sign_webhook_payload(self.wh_secret,raw)),
                              (StubAdapter(self.wh_secret),
                               lambda raw: hmac.new(self.wh_secret.encode(),raw,hashlib.sha256).hexdigest())]:
            svc = CheckoutService(adapter, self.ctx.license, self.ctx.events)
            sess = svc.create_session("b@example.com","swap-"+adapter.name)
            self.assertEqual(sess["provider"],adapter.name)
            raw=self.event(eid="evt_swap_"+adapter.name, sid=sess["id"])
            out=svc.handle_webhook(raw, sign(raw))
            self.assertTrue(out["license_issued"], adapter.name)
            self.assertTrue(self.ctx.license.validate(out["license_key"]))

class TestBundleRollbackPromotion(FixBase):
    def license(self):
        s,b=self.j("POST","/api/license/activate",{"key":self.ctx.license.issue_key("dl")},headers=self.H)
        assert s==200,b
    def test_bundle_api_create_download_zip_bytes_licensed_only(self):
        bid,_=self.make_bundle()
        s,h,b=self.req("GET",f"/api/bundles/{bid}/download",headers=self.H)
        self.assertEqual(s,409)  # demo: licensed only
        self.license()
        s,h,b=self.req("GET",f"/api/bundles/{bid}/download",headers=self.H)
        self.assertEqual(s,200); self.assertTrue(b.startswith(b"PK"))
        self.assertIn("application/zip",h["Content-Type"])
        self.assertEqual(h["X-Bundle-Sha256"],hashlib.sha256(b).hexdigest())
        names=zipfile.ZipFile(io.BytesIO(b)).namelist()
        self.assertIn("manifest.json",names); self.assertIn("index.html",names)
        s,h,b=self.req("GET",f"/api/bundles/{bid}/download")  # unauth
        self.assertEqual(s,403)
    def test_open_serves_extracted_app(self):
        bid,_=self.make_bundle(); self.license()
        s,b=self.j("POST",f"/api/bundles/{bid}/open",{},headers=self.H)
        self.assertEqual(s,200); run=b["data"]["run"]
        self.assertTrue(run["ran"]); self.assertEqual(run["mode"],"served_http")
        with urllib.request.urlopen(run["url"],timeout=5) as r:
            self.assertIn(b"RUNMARKER",r.read())
    def test_open_runs_main_py(self):
        bid,_=self.make_bundle({"main.py":"print('RUNMARKER_PY')\n"}); self.license()
        s,b=self.j("POST",f"/api/bundles/{bid}/open",{},headers=self.H)
        self.assertEqual(b["data"]["run"]["exit_code"],0)
        self.assertIn("RUNMARKER_PY",b["data"]["run"]["stdout_tail"])
    def test_tampered_zip_rejected_download_and_open(self):
        bid,_=self.make_bundle(); self.license()
        zp=os.path.join(self.ctx.bundles_root,bid,"bundle.zip")
        with zipfile.ZipFile(zp) as z: items={n:z.read(n) for n in z.namelist()}
        items["index.html"]=b"<h1>TAMPERED</h1>"
        with zipfile.ZipFile(zp,"w") as z:
            for n,d in items.items(): z.writestr(n,d)
        s,h,b=self.req("GET",f"/api/bundles/{bid}/download",headers=self.H); self.assertEqual(s,400)
        s,b=self.j("POST",f"/api/bundles/{bid}/open",{},headers=self.H); self.assertEqual(s,400)
    def test_rollback_exact_tree_removes_added(self):
        from idirector.rollback import RollbackService
        rb=RollbackService(self.ctx.db,self.ctx.events)
        stage=os.path.join(self.tmp.name,"stage"); os.makedirs(os.path.join(stage,"sub"))
        with open(os.path.join(stage,"x.py"),"w") as fh: fh.write("orig")
        with open(os.path.join(stage,"sub","y.py"),"w") as fh: fh.write("y")
        rec=rb.snapshot(stage,"t",os.path.join(self.tmp.name,"backups"))
        with open(os.path.join(stage,"x.py"),"w") as fh: fh.write("mod")
        with open(os.path.join(stage,"added.py"),"w") as fh: fh.write("new")
        os.makedirs(os.path.join(stage,"newdir"))
        with open(os.path.join(stage,"newdir","z.py"),"w") as fh: fh.write("z")
        os.remove(os.path.join(stage,"sub","y.py"))
        out=rb.restore(rec["id"],os.path.join(self.tmp.name,"backups"))
        self.assertTrue(out["restored"])
        found=sorted(os.path.relpath(os.path.join(dp,f),stage) for dp,_,fs in os.walk(stage) for f in fs)
        self.assertEqual(found,["sub/y.py","x.py"])
        with open(os.path.join(stage,"x.py")) as fh:
            self.assertEqual(fh.read(),"orig")
    def test_promotion_machine_gate4_held(self):
        m=PromotionMachine("a"*64)
        with self.assertRaises(BlockedError): m.transition("gate4_held")  # skip
        self.assertEqual(m.transition("staging")["state"],"staging")
        self.assertEqual(m.transition("gate4_held")["state"],"gate4_held")
        with self.assertRaises(BlockedError): m.transition("production")  # no Billy fingerprint
        with self.assertRaises(BlockedError): m.transition("production", billy_fingerprint="b"*64)
        with self.assertRaises(BlockedError): m.transition("staging")  # backwards
        self.assertEqual(m.state,"gate4_held")
        s,b=self.j("POST","/api/promotion/transition",{"target":"production"},headers=self.H)
        self.assertEqual(s,409)

if __name__=="__main__": unittest.main()
