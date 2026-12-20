# iDIRECTOR Execution Workspace service

Runs inside the container host (one isolated sandbox per project session).
Production Pages UI (`js/app-52.js`, Testing Room) talks to this HTTP API.

Run: `WORKSPACE_TOKEN=<secret> WORKSPACE_DIR=/data/workspaces node src/service.mjs`
Kill switch: `WORKSPACE_ENABLED=false`. Secrets only in server config.

Loop: intent (strict evidence, no template substitution) -> entities/schema
-> real files -> SQLite DB + migrations -> dev server + logs -> targeted
edits/versions/restore -> seal (manifest+ZIP digest) -> Director approval
by digest -> delivery returns sealed bytes, never rebuilds. GitHub sync via
`POST /projects/:id/github` (GitHub App token injected server-side in prod).

Tests: `npm test` (try-everything proof: Garage, Lantern, Trailhead,
generic structured-spec CRUD, near-miss refusal, GitHub sync, HTTP API).
