# Third-party notices
Bundled in lib/oss (lazy-loaded): Zod (MIT), XState (MIT), Orama (Apache-2.0),
Dexie (Apache-2.0), Anime.js (MIT), Sucrase (MIT), Lucide (ISC), CodeMirror 6 (MIT),
xterm.js (MIT), QuickJS-emscripten (MIT; QuickJS MIT). Versions pinned
Dec 14 2026 proof: zod 4.6.7, xstate 5.33.5, @orama/orama 3.1.18,
dexie 4.4.7, animejs 5.0.1, sucrase 3.35.1, lucide 1.91.0, codemirror 6.0.2,
@xterm/xterm 6.0.0, quickjs-emscripten 0.32.0. Full license texts do not
ship in this repo: the lib/oss bundles retain only some upstream copyright
lines. The license names above are the record held here; obtain the full
upstream license texts before redistributing those bundles outside iDIRECTOR.
lib/oss/emscripten-module.wasm ships with the QuickJS-emscripten entry; no
separate Emscripten runtime provenance is recorded in this repo.

Vendored in lib/ (pinned; inserted into buyer bundles that declare it):
Three.js 0.187.0 (lib/three.module.js, lib/three.core.js) — MIT,
Copyright 2010-2026 Three.js Authors, per the @license header retained at
the top of both files.

stats.js is not a third-party library: it is iDIRECTOR's own draw-proof
canvas pixel sampler (see its file header), inserted alongside Three.js in
pinned bundles. It is not the third-party stats.js project and carries no
third-party license header.

Loaded at runtime from third-party CDNs, not vendored in this repo, with no
license text recorded in this repo: Tailwind CSS (cdn.tailwindcss.com),
Font Awesome 6.4.0 (cdnjs), Google Fonts (Sora, Spline Sans Mono,
Montserrat, Inter), and Pyodide 0.27.7 (cdn.jsdelivr.net, loaded on demand
for Python bundle checks). Verify each upstream license before
redistributing or self-hosting copies.

Teammate artwork in assets/ is recorded in this repo as iDIRECTOR generated
or pinned first-party assets (see ASSEMBLY-MANIFEST.json); no third-party
provenance for it is recorded here.
Dev/CI only (not shipped): axe-core, Promptfoo, Playwright.
