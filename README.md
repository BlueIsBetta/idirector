# iDIRECTOR

**Authorship disclosure:** DeepSeek-authored code is not iDIRECTOR team proof, Everest proof, or Jewel-authored work.

## What iDIRECTOR is

iDIRECTOR lets an ordinary person direct a capable software development team in plain words and receive an actual fully functioning application. The Director describes intent, sees an augmented engineering translation, approves intent, watches progress, and receives a working bundle.

## Seats

- **Director** — owns intent, scope, spending, accounts, credentials, prices, roster, public commitments, and production release.
- **Director's Assistant** — plain-talk intake, terminology augmentation, unknown flagging, operates Operator, verifies work, returns complete work or a real secured credential request.
- **Operator** — chief of staff/coordinator: decomposes approved intent, assigns team, enforces contracts/gates, rules evidence-based pending decisions, escalates only Director-level decisions.
- **Team** (15 builders): Elias, Clara, Marcus, Finn, Soren, Priya, Owen, Tessa, Maya, Zoe, Devon, Ivy, Leo, Aria, Nova.

## Director Amendment — documented engineering decisions

The Director amendment allows sound engineering decisions where the white paper leaves implementation choice open, documented here with reasons.

### Decision 1: Single-process Python + SQLite backend serves the browser frontend

The white paper describes a split-runtime browser-hosted workbench (packets 02, 03) that has known failings: browser state, localStorage/IndexedDB, daemon sync, provider calls, and static hosting are not one durable server system of record. Packet 05 specifies the target: **SQLite system of record in a Python backend; browser localStorage only cache/preferences; every mutation event-logged and versioned; optimistic concurrency with revision numbers; backup/restore.** I implemented that target directly: `http.server.ThreadingHTTPServer` serving `/api/*` JSON endpoints and `/web/*` static files, with `sqlite3` as the single durable system of record. The browser keeps only UI preferences and cached view state.

### Decision 2: Hand-written schema validators instead of jsonschema

Packet 07 specifies `schemas.py` "Hand-written validators for every schema; no jsonschema dependency." Implemented exactly.

### Decision 3: Long-memory is wired into context packing from the start

Packet 05 requires long-memory "Wired into Assistant/Operator/team context packing with explicit budget, provenance, redaction, tests for absent/present-unloaded/loaded-unwired/wired." The browser module `long-memory.js` was unwired in production/staging. In the target architecture, `idirector/memory.py` implements tokenize/stem/synonyms/retrieve/MMR-lite pack with provenance and budget, exposed via `GET /api/memory`, `PUT /api/memory`, and `POST /api/memory/pack`. `dispatch` and `augmentation` call `memory.pack(...)` when building context for a task.

### Decision 4: Provider/connector fail-closed

No endpoint/model/key config yields `BlockedError` naming the exact field, HTTP 409. No simulated provider/connector success in production paths. Test doubles live only in `tests/` and are labeled test evidence.

### Decision 5: Auth is a local Director session token

Packet 07: "Local Director session token hashing/expiry; no invented external identity provider." Implemented as a SHA-256 hashed token stored in a JSON config file the Director controls, with expiry.

### Decision 6: License activation is a checksummed format; no invented payment endpoint

Packet 05: "Real-money checkout/webhook/honor-system closure not established; do not invent payment endpoint or claim sale proof." Implementation validates the recorded license format/checksum client-side and server-side. No payment endpoint exists. No price labels appear anywhere in the UI.

### Decision 7: Bundle Open is an executable verified-tree extraction

Packet 05: "Standalone Open path must initialize/run, not merely display receipt." `GET /api/bundles/{id}/open` verifies the ZIP manifest hashes against extracted bytes, then returns the extraction path and start instructions. The bundle is a real project bundle in the correct language with vendored libraries inside.

## Install and run

```bash
python3 -m idirector serve
```

Open `http://127.0.0.1:8000/web/index.html`.

## CLI

`init-config`, `serve`, `inventory`, `diff`, `audit-long-memory`, `restore-long-memory`, `remint`, `validate-config`, `run-regression`, `run-l43`, `run-buy8`, `run-gate3`, `run-gemini-fallback`, `golden-parity`, `gate4-packet`, `rollback`.

## Tests

```bash
python3 -m unittest discover -s tests -v
node --test web/js/app.test.js
```

Python tests use `unittest` and `http.server` localhost fixtures; no external dependencies. `web/js/app.test.js` is a `node:test` file, included but Python tests do not require Node.

## Unknowns remain explicit

Any missing endpoint, key, threshold, test definition, anchor, or comparison rule is an explicit null in `config.json` and returns `BLOCKED` (HTTP 409) with the exact field name. Nothing is invented.

## Gate discipline

- Regression: denominators reported; pass/fail/blocked/unrun; fingerprint mismatch fails.
- L43: solo cannot pass; parallel/team all-member proof required.
- BUY8: exactly eight buyer-path checks.
- Gate 3: candidate package, live dispatch, buyer path, CDN path, Pyodide buyer scope — each explicit config; missing returns BLOCKED naming the field.
- Forced Gemini fallback: staging-only explicit method config; otherwise BLOCKED.
- Golden parity: comparison rules from config; no invented tolerances.
- Gate 4: held for Billy exact full fingerprint. Never auto-approved.
- Ship blocked until Billy's word.

## Production/golden read-only

No mutation, deployment, or shipping action is performed by this code. Staging copy operations require explicit staging paths in config.
