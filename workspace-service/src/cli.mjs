import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Workspace, sha256 } from './workspace.mjs';

const ORDERS = [
  'Build Garage Ledger: vehicle fuel and maintenance entries with date, odometer, gallons, cost, notes, search, MPG, totals and CSV export.',
  'Build Lantern Catch: a canvas game where I catch falling lanterns, dodge storm orbs, score, lives, levels, pause, restart and saved best scores.',
  'Build Trailhead Gear Booking: accounts with sign in, gear inventory with stock, reserve gear by date and quantity, cancel bookings, never overbook.',
];

async function req(url, path, opts = {}) {
  const r = await fetch(url + path, { headers: { 'content-type': 'application/json', ...(opts.headers || {}) }, ...opts });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, headers: r.headers };
}
const assert = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); };

async function proveGarage(ws, state, url) {
  let r = await req(url, '/api/entries', { method: 'POST', body: JSON.stringify({ vehicle: 'Truck', date: '2026-12-01', type: 'fuel', odometer: 10000, gallons: 10, cost: 35, notes: 'fill' }) });
  assert(r.status === 201, 'garage add 1');
  r = await req(url, '/api/entries', { method: 'POST', body: JSON.stringify({ vehicle: 'Truck', date: '2026-12-10', type: 'fuel', odometer: 10300, gallons: 10, cost: 36, notes: 'fill2' }) });
  const id2 = r.data.id;
  r = await req(url, '/api/entries?q=Truck');
  assert(r.data.entries.length === 2 && Math.abs(r.data.totals.mpg - 30) < 0.01, 'garage MPG 30, got ' + JSON.stringify(r.data.totals));
  r = await req(url, `/api/entries/${id2}`, { method: 'PUT', body: JSON.stringify({ vehicle: 'Truck', date: '2026-12-10', type: 'fuel', odometer: 10300, gallons: 10, cost: 40, notes: 'corrected' }) });
  assert(r.status === 200, 'garage edit');
  r = await req(url, '/api/export.csv');
  assert(String(r.data).includes('corrected'), 'garage CSV');
  r = await req(url, '/api/entries', { method: 'POST', body: JSON.stringify({ vehicle: 'Truck', date: '2026-12-11', type: 'fuel', odometer: -1, gallons: 1, cost: 1 }) });
  assert(r.status === 400, 'garage validation rejects negative odometer');
  r = await req(url, `/api/entries/${id2}`, { method: 'PUT', body: JSON.stringify({ vehicle: 'Truck', date: '2026-12-10', type: 'bogus', odometer: -5, gallons: 1, cost: -9 }) });
  assert(r.status === 400, 'garage PUT validation rejects bogus');
  r = await req(url, '/api/gear'); assert(r.status === 404, 'garage has no gear route');
  r = await req(url, '/api/sign-up', { method: 'POST', body: JSON.stringify({ email: 'x@example.com', password: 'password123' }) });
  assert(r.status === 404, 'garage has no auth route');
  return { mpg: 30, entries: 2, putValidation: true, crossDomain404: true };
}

async function proveLantern(ws, state, url) {
  const home = await req(url, '/');
  assert(String(home.data).includes('<canvas'), 'lantern canvas present');
  assert(!/Amount|Category|Add entry/.test(String(home.data)), 'lantern is not a ledger');
  let r = await req(url, '/api/scores', { method: 'POST', body: JSON.stringify({ player: 'Billy', score: 120, level: 2 }) });
  assert(r.status === 201, 'lantern score save');
  r = await req(url, '/api/scores');
  assert(r.data.scores[0].score === 120, 'lantern leaderboard');
  return { canvas: true, score: 120 };
}

async function proveTrailhead(ws, state, url) {
  let r = await req(url, '/api/sign-up', { method: 'POST', body: JSON.stringify({ email: 'a@example.com', password: 'password123' }) });
  assert(r.status === 200, 'trail sign-up');
  const cookieA = r.headers.get('set-cookie').split(';')[0];
  r = await req(url, '/api/sign-in', { method: 'POST', body: JSON.stringify({ email: 'a@example.com', password: 'wrong-password' }) });
  assert(r.status === 401, 'trail wrong password refused');
  const gear = (await req(url, '/api/gear')).data.items[0];
  const date = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  r = await req(url, '/api/bookings', { method: 'POST', headers: { cookie: cookieA }, body: JSON.stringify({ itemId: gear.id, date, quantity: gear.stock + 1 }) });
  assert(r.status === 409, 'trail overbook refused');
  r = await req(url, '/api/bookings', { method: 'POST', headers: { cookie: cookieA }, body: JSON.stringify({ itemId: gear.id, date, quantity: 2 }) });
  assert(r.status === 201, 'trail book');
  const bookingId = r.data.booking.id;
  r = await req(url, '/api/sign-up', { method: 'POST', body: JSON.stringify({ email: 'b@example.com', password: 'password456' }) });
  const cookieB = r.headers.get('set-cookie').split(';')[0];
  r = await req(url, '/api/me', { headers: { cookie: cookieB } });
  assert(r.data.bookings.length === 0, 'trail account isolation');
  r = await req(url, `/api/bookings/${bookingId}`, { method: 'DELETE', headers: { cookie: cookieA } });
  assert(r.status === 200, 'trail cancel');
  r = await req(url, '/api/bookings', { method: 'POST', headers: { cookie: cookieA }, body: JSON.stringify({ itemId: gear.id, date, quantity: gear.stock }) });
  assert(r.status === 201, 'trail rebook full stock after cancel');
  const meA = await req(url, '/api/me', { headers: { cookie: cookieA } });
  assert(meA.data.user.role === 'customer', 'first user is not admin');
  r = await req(url, '/api/entries'); assert(r.status === 404, 'trailhead has no entries route');
  r = await req(url, `/api/bookings/99999`, { method: 'DELETE', headers: { cookie: cookieA } });
  assert(r.status === 404, 'cancel nonexistent booking 404');
  return { auth: true, stock: gear.stock, firstUserRole: 'customer' };
}

const PROVERS = { 'garage-ledger': proveGarage, 'lantern-catch': proveLantern, 'trailhead-booking': proveTrailhead };

export async function proof(baseDir) {
  await mkdir(baseDir, { recursive: true });
  const ws = new Workspace(baseDir);
  const results = [];
  for (const order of ORDERS) {
    const created = await ws.create(order);
    assert(created.ok, 'create ' + order);
    const state = created.state;
    const check = await ws.run(state, ['node', '--check', 'src/server.mjs']);
    assert(check.ok, 'syntax check ' + state.intent.kind);
    const denied = await ws.run(state, ['rm', '-rf', '/']);
    assert(!denied.ok && denied.error === 'COMMAND_NOT_ALLOWLISTED', 'shell allowlist');
    const { url, logs } = await ws.startServer(state);
    let detail;
    try {
      const health = await req(url, '/health');
      assert(health.data.kind === state.intent.kind, 'health kind');
      detail = await PROVERS[state.intent.kind](ws, state, url);
    } finally { await ws.stopServer(state); }
    // Restart persistence: data.db survives, server comes back.
    const again = await ws.startServer(state);
    try {
      const health = await req(again.url, '/health');
      assert(health.data.ok, 'restart health ' + state.intent.kind);
    } finally { await ws.stopServer(state); }
    const crash = await ws.crashPatchLoop(state, true);
    assert(crash.ok, 'crash patch loop ' + state.intent.kind);
    const releaseA = await ws.seal(state);
    await ws.approve(state, releaseA.id);
    // Change workspace to B after approval; delivery must still return A.
    await writeFile(join(state.dir, 'public/app.js'), (await readFile(join(state.dir, 'public/app.js'), 'utf8')) + '\n// B change\n');
    const versionB = await ws.snapshot(state, 'B-after-approval');
    const delivered = await ws.deliver(state);
    assert(sha256(delivered.zip) === releaseA.zipSha256, 'A/B delivery returns A');
    assert(versionB.root !== releaseA.manifestDigest, 'B root differs from A');
    const restored = await ws.restore(state, 1);
    const diff = await ws.diff(state, 1, versionB.n);
    results.push({
      kind: state.intent.kind, title: state.intent.title, workspace: state.id,
      schema: { entities: state.intent.entities.map((e) => e.name), actions: state.intent.actions },
      detail, logs: logs.join('').split('\n').filter(Boolean).slice(0, 4),
      crashPatch: { ok: crash.ok, version: crash.version },
      manifestDigest: releaseA.manifestDigest, zipSha256: releaseA.zipSha256, zipBytes: releaseA.zipBytes,
      abProof: { aDigest: releaseA.manifestDigest, bRoot: versionB.root, deliveredZipSha256: sha256(delivered.zip), pass: true },
      restoreRoot: restored.root, diffChanged: diff.changed,
    });
  }
  for (const nearMiss of ['Build a snake game with high scores', 'Book a haircut appointment app', 'Bakery inventory tracker', 'Build a quantum teleporter marketplace with time travel checkout.']) {
    const u = await ws.create(nearMiss);
    assert(!u.ok, 'near-miss refused, not substituted: ' + nearMiss);
  }
  // Generic any-app CRUD from structured spec (recipe box, auth on).
  const spec = { title: 'Recipe Box', auth: true, entities: [{ name: 'Recipe', fields: [
    { name: 'title', type: 'text', required: true }, { name: 'minutes', type: 'number', required: true },
    { name: 'vegetarian', type: 'boolean' }, { name: 'notes', type: 'text' } ] }] };
  const gen = await ws.create(spec);
  assert(gen.ok && gen.state.intent.kind === 'generic-crud', 'generic CRUD create');
  const gs = gen.state;
  const g = await ws.startServer(gs);
  let generic;
  try {
    let r = await req(g.url, '/api/records');
    assert(r.status === 401, 'generic auth required');
    r = await req(g.url, '/api/sign-up', { method: 'POST', body: JSON.stringify({ email: 'cook@example.com', password: 'password123' }) });
    const cookie = r.headers.get('set-cookie').split(';')[0];
    r = await req(g.url, '/api/records', { method: 'POST', headers: { cookie }, body: JSON.stringify({ title: '<script>alert(1)</script> Soup', minutes: 25, vegetarian: true }) });
    assert(r.status === 201, 'generic create');
    const recId = r.data.id;
    r = await req(g.url, '/api/records', { method: 'POST', headers: { cookie }, body: JSON.stringify({ title: 'Bad', minutes: 'soon' }) });
    assert(r.status === 400, 'generic type validation');
    r = await req(g.url, '/api/records?q=Soup', { headers: { cookie } });
    assert(r.data.records.length === 1, 'generic search');
    r = await req(g.url, `/api/records/${recId}`, { method: 'PUT', headers: { cookie }, body: JSON.stringify({ title: 'Soup', minutes: 30, vegetarian: true }) });
    assert(r.status === 200, 'generic update');
    const home = await req(g.url, '/');
    assert(String(home.data).includes('Recipe Box') && !/Garage|Lantern|Trailhead/.test(String(home.data)), 'generic distinct, no substitution');
    generic = { kind: 'generic-crud', title: 'Recipe Box', auth: true };
  } finally { await ws.stopServer(gs); }
  const grel = await ws.seal(gs); await ws.approve(gs, grel.id);
  generic.manifestDigest = grel.manifestDigest; generic.zipSha256 = grel.zipSha256;
  // GitHub sync mechanism against a local bare remote (production: GitHub App).
  const { execFile } = await import('node:child_process');
  const bare = resolve(join(baseDir, 'remote.git'));
  await new Promise((res, rej) => execFile('git', ['init', '--bare', bare], (e) => e ? rej(e) : res()));
  const sync = await ws.syncGithub(gs, bare);
  assert(sync.pushed && sync.head, 'github sync push');
  // Workspace HTTP API end-to-end.
  const { createWorkspaceService } = await import('./service.mjs');
  const svc = createWorkspaceService({ baseDir: join(baseDir, 'api'), token: 'test-token' });
  await new Promise((res) => svc.server.listen(0, '127.0.0.1', res));
  const apiBase = 'http://127.0.0.1:' + svc.server.address().port;
  const auth = { authorization: 'Bearer test-token' };
  let apiProof;
  try {
    let r = await req(apiBase, '/projects', { method: 'POST', body: JSON.stringify({ order: ORDERS[0] }) });
    assert(r.status === 401, 'api auth required');
    r = await req(apiBase, '/projects', { method: 'POST', headers: auth, body: JSON.stringify({ order: ORDERS[0] }) });
    assert(r.status === 201, 'api create project');
    const pid = r.data.id;
    r = await req(apiBase, `/projects/${pid}/preview/start`, { method: 'POST', headers: auth, body: '{}' });
    assert(r.data.previewUrl, 'api preview start');
    const health = await req(r.data.previewUrl, '/health');
    assert(health.data.kind === 'garage-ledger', 'api preview health');
    r = await req(apiBase, `/projects/${pid}/preview/stop`, { method: 'POST', headers: auth, body: '{}' });
    r = await req(apiBase, `/projects/${pid}/seal`, { method: 'POST', headers: auth, body: '{}' });
    const rel = r.data;
    r = await req(apiBase, `/projects/${pid}/deliver.zip`, { headers: auth });
    assert(r.status === 500, 'api deliver locked before approval');
    r = await req(apiBase, `/projects/${pid}/approve`, { method: 'POST', headers: auth, body: JSON.stringify({ releaseId: rel.id }) });
    assert(r.status === 200, 'api approve');
    apiProof = { project: pid, manifestDigest: rel.manifestDigest, zipSha256: rel.zipSha256 };
  } finally { svc.server.close(); }
  return { ok: true, at: new Date().toISOString(), results, generic, githubSync: sync, apiProof, nearMissRefused: 4 };
}

if (process.argv[2] === 'proof') {
  const base = process.argv[3] || join(process.cwd(), 'workspaces');
  const out = await proof(base);
  console.log(JSON.stringify(out, null, 2));
} else if (process.argv[2] === 'serve') {
  console.log('Workspace service slice: run `npm run proof`. Production hosting is a separate deployment decision.');
}
