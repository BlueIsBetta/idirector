# clean1 + exec1 — file hygiene and execution gate receipt

By Billy Fouts, creator of iDIRECTOR. December 12, 2026.

## The defect that was caught in public

An independent rerun of the published Test Ladder repositories found
L17, L21, and L23 failed as published: model narration and manifest
text had reached the code files, so they failed on import even though
their READMEs claimed 100%. Graded bytes were not published bytes.

## clean1 (commit 84d9d8e, marker b20261212-clean1)

- Universal Python sanitizer strips narration/manifest/fence prefixes
  from model chunks; narration-wrapped chunks recover the first code
  suffix that parses.
- Every chunk check rejects prose-prefix / non-parsing Python, so a
  contaminated chunk falls back to the proven seed file by name.
- Bundle parsing cleans every `.py` file; the grader requires every
  `.py` file to pass a Python syntax check (valid top-level starts,
  no fence/manifest lines, balanced brackets/quotes).
- Bench: 24/24, including the exact L17 bare-filename, L21 manifest,
  L23 reasoning, and L26 narration shapes being rejected/stripped.
- Live proof: L26 rerun under clean1 delivered complete clean files;
  the downloaded artifact compiled and its tests passed locally
  (10 PASS + ALL TESTS RAN CLEAN). L17/L21/L23 repos were cleaned and
  an independent post-fix rerun passed all nine standalone repos
  exactly as published: 46/46 Python files parsed, 9/9 test suites
  exited 0 ending ALL TESTS RAN CLEAN.

## exec1 (marker b20261212-exec1) — no static-only Python approval

Static string checks alone never approve a Python bundle.

- Approval requires execution: the bundle's `test_*.py` files run
  in-browser in an isolated Web Worker (no DOM, no localStorage, no
  keys) under Pyodide 0.27.7 loaded from CDN. Network is disabled
  inside the Worker after the runtime loads (numpy is preloaded only
  when the bundle imports it).
- Denied on: test failure, FAIL lines, missing ALL TESTS RAN CLEAN,
  zero PASS lines, non-zero exit, timeout (240s, Worker terminated),
  missing test file, runtime load failure, or no run at all.
- The Operator ruling is fail-closed: a Python review without a
  recorded passing in-browser execution is denied, and a pending
  Python review never shows RAN CLEAN without that evidence.
- Every delivery records its contribution — filesFromSeat vs
  filesFromSeed (pure-seed fallback named as such) — in the review,
  the Operator feedback, and the downloaded bundle manifest, together
  with the Python execution evidence.
- Bench: 28/28. The exact embedded execution harness was run against
  the real L27 artifact files (12 PASS, exit 0) and against
  deliberately broken and PASS-strings-then-assert fixtures (both
  denied). Live CDN execution in the Director's browser is the
  remaining proof step after deploy; until that run is recorded, no
  Python level is claimed execution-proven in-browser.
