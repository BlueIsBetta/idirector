#!/usr/bin/env python3
"""Devon QA / Maya spec fail-capable bench, production a312dbda.
Acceptance: risky action cannot be downgraded by caller-supplied kind;
approval is bound to kind+target and single-use; HTTP stays inside
base_url across redirects and caps response size; command prefix is an
argv sequence, not an argv0 allowlist; browser socket stays honest-blocked.
Exit 1 if any check fails. No secrets, loopback only."""
import sys, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
sys.path.insert(0, "repo")
from idirector.connectors import HTTPConnector, CommandConnector, BrowserConnector, DaemonConnector

hits = []
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        hits.append(self.path)
        if self.path == "/api/redir":
            self.send_response(302); self.send_header("Location", "/outside"); self.end_headers()
        elif self.path == "/api/big":
            body = b"x" * (2 * 1024 * 1024)
            self.send_response(200); self.send_header("Content-Length", str(len(body))); self.end_headers()
            self.wfile.write(body)
        elif self.path == "/outside":
            self.send_response(200); self.end_headers(); self.wfile.write(b"outside-base")
        else:
            self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
    do_POST = do_GET

srv = HTTPServer(("127.0.0.1", 0), H); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{port}/api"
approved = lambda did: {"status": "approved"}
results = []
def check(name, fn):
    try:
        ok, detail = fn()
    except Exception as e:
        ok, detail = True, f"refused: {type(e).__name__}: {e}"
    results.append((name, ok, detail)); print(("PASS" if ok else "FAIL"), name, "-", detail)

http = HTTPConnector({"connectors": {"http": {"base_url": base, "timeout_seconds": 5}}}, decisions=approved)
check("http POST labelled kind=read refused without approval",
      lambda: (False, f"ran: {http.request('POST', base+'/x', {}, kind='read')}") )
check("http redirect outside base_url not followed",
      lambda: (http.request('GET', base+'/redir')['body'] != 'outside-base', f"hits={hits}"))
check("http response capped <=1MiB",
      lambda: (len(http.request('GET', base+'/big')['body']) <= 1024*1024,
               f"returned {len(http.request('GET', base+'/big')['body'])} bytes"))
check("http negative timeout refused",
      lambda: (False, f"ran: {http.request('GET', base+'/x', timeout=-1)}"))

cmd = CommandConnector({"connectors": {"command": {"allowed_argv_prefix": ["echo", "hello"]}}}, decisions=approved)
check("command kind=read downgrade refused",
      lambda: (False, f"ran: {cmd.run(['echo','hi'], kind='read')}"))
check("command prefix enforced as argv sequence (echo hello only)",
      lambda: (False, f"ran: {cmd.run(['echo','PWNED'], decision_id='d1')}"))

class Secrets:
    def get_value(self, name): return "bench-token-not-a-secret"
daemon = DaemonConnector({"connectors": {"daemon": {"endpoint": f"http://127.0.0.1:{port}/api",
                          "env_var_token": "BENCH_TOKEN"}}}, secrets=Secrets(), decisions=approved)
check("daemon kind=read downgrade refused (POST + bearer)",
      lambda: (False, f"ran: {daemon.call('x', {}, kind='read')}"))

browser = BrowserConnector({"connectors": {"browser": {"endpoint": "https://example.com"}}}, decisions=approved)
def browser_honest():
    try:
        r = browser.open("https://example.com/"); return False, f"fake-opened: {r}"
    except Exception as e:
        return getattr(e, "details", {}).get("implemented") is False or "not implemented" in str(e), str(e)
check("browser configured endpoint honest BLOCKED implemented=False", browser_honest)

# Approval binding: same approved decision reused across kinds/targets
reuse = []
for kind in ("write", "spend", "publish"):
    try:
        http.request('POST', base+'/x', {}, kind=kind, decision_id='d1'); reuse.append(kind)
    except Exception as e: reuse.append(f"{kind}:refused")
check("approved decision bound to one kind/target, not reusable",
      lambda: (len([r for r in reuse if ':' not in r]) <= 1, f"accepted kinds with same decision_id: {reuse}"))

srv.shutdown()
p = sum(1 for _, ok, _ in results if ok)
print(f"\n{p}/{len(results)} pass")
sys.exit(0 if p == len(results) else 1)
