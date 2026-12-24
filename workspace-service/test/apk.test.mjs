import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { manifestOf } from '../free-worker.mjs';
import {
  formatApkSourceBundle, readStoredZip, bundleDigest, canDownloadApk,
  packagingGate, slugifyAppName,
} from '../apk-pipeline.mjs';

const TOKEN = 'test-workspace-token';

function d1(db) {
  const wrap = (sql, args = []) => ({
    bind: (...next) => wrap(sql, next),
    first: async () => db.prepare(sql).get(...args) || null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: () => {
      const info = db.prepare(sql).run(...args);
      return Promise.resolve({ meta: { changes: Number(info.changes || 0) } });
    },
  });
  return {
    prepare: (sql) => wrap(sql),
    batch: async (stmts) => {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

function authHeaders(extra = {}) {
  return { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json', ...extra };
}

async function seedApproved(env, files, opts = {}) {
  const manifest = await manifestOf(files);
  const id = opts.id || 'ws-apk-1';
  await worker.fetch(new Request('https://workspace.test/health'), env);
  env.DB.prepare('INSERT INTO workspaces(id,kind,title,theme,entities,state,manifest,manifest_json,owner,created,devon_verdict) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, 'habit-tracker', opts.title || 'Habit Tracker', 'theme-app', '[]', opts.state || 'approved', manifest.digest, JSON.stringify(manifest.entries), 'workspace-token', Date.now(), JSON.stringify(opts.devon === undefined ? { verdict: 'PASS', manifestDigest: manifest.digest } : opts.devon))
    .run();
  for (const f of files) {
    const sha = manifest.entries.find((e) => e.path === f.path)?.sha256 || '0'.repeat(64);
    env.DB.prepare('INSERT INTO files VALUES(?,?,?,?)').bind(id, f.path, f.content, sha).run();
  }
  return { id, manifest };
}

function sampleFiles() {
  return [
    { path: 'index.html', content: '<!doctype html><title>Habit Tracker</title>' },
    { path: 'app.js', content: 'console.log("habits")' },
    { path: 'styles.css', content: 'body{margin:0}' },
    { path: 'MANIFEST.json', content: '{"manifestDigest":"workspace"}' },
    { path: 'android/app/build.gradle', content: 'android {}' },
    { path: 'capacitor.config.json', content: '{"appId":"x"}' },
  ];
}

function releaseRecord(bundleDigest, apkSha256, extra = {}) {
  return {
    schemaVersion: 1,
    applicationId: 'com.getidirector.habit_tracker',
    appName: 'Habit Tracker',
    versionName: '1.0.0',
    versionCode: 1,
    sourceBundleDigest: bundleDigest,
    apkSha256,
    signingCertSha256: 'a'.repeat(64),
    signingMode: 'release',
    assetAudit: { ok: true, checkedFiles: 3, prefix: 'assets/public/' },
    toolchain: { capacitor: '6.2.0', jdk: '17', androidSdkPlatform: 'android-34', gradle: '8.2.1' },
    builtAt: '2026-12-24T00:00:00.000Z',
    ...extra,
  };
}

function githubMock(state) {
  return async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || 'GET';
    state.calls.push({ method, url: u, body: opts.body ? JSON.parse(opts.body) : null, accept: opts.headers?.accept || opts.headers?.get?.('accept') });
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
    if (u.endsWith('/git/ref/heads/main') && method === 'GET') return json({ object: { sha: 'mainsha' } });
    if (u.endsWith('/git/refs') && method === 'POST') {
      const body = JSON.parse(opts.body);
      state.branches.add(body.ref.replace('refs/heads/', ''));
      return json({ ref: body.ref }, 201);
    }
    const refMatch = u.match(/\/git\/ref\/heads\/(.+)$/);
    if (refMatch && method === 'GET') {
      const branch = decodeURIComponent(refMatch[1]);
      if (branch === 'main') return json({ object: { sha: 'mainsha' } });
      if (state.output[branch]) return json({ object: { sha: state.output[branch].commit } });
      if (state.branches.has(branch)) return json({ object: { sha: state.branchSha[branch] || 'mainsha' } });
      return json({ message: 'not found' }, 404);
    }
    if (u.includes('/git/commits/') && method === 'GET') {
      const sha = u.split('/git/commits/')[1];
      const tree = sha === 'mainsha' ? 'maintree' : (state.commitTree[sha] || 'outtree');
      return json({ sha, tree: { sha: tree } });
    }
    if (u.endsWith('/git/blobs') && method === 'POST') {
      state.sourceB64 = JSON.parse(opts.body).content;
      return json({ sha: 'zipblob' }, 201);
    }
    if (u.endsWith('/git/trees') && method === 'POST') return json({ sha: 'sourcetree' }, 201);
    if (u.endsWith('/git/commits') && method === 'POST') {
      state.branchSha['build/' + state.digest] = 'buildcommit';
      state.commitTree.buildcommit = 'sourcetree';
      return json({ sha: 'buildcommit' }, 201);
    }
    if (u.includes('/git/refs/heads/') && method === 'PATCH') return json({ object: { sha: 'buildcommit' } });
    if (u.includes('/dispatches') && method === 'POST') {
      state.dispatches.push(JSON.parse(opts.body));
      return new Response(null, { status: 204 });
    }
    if (u.includes('/actions/workflows/build-apk.yml/runs')) return json({ workflow_runs: state.run ? [state.run] : [] });
    if (u.includes('/git/matching-refs/heads/build-output/')) {
      return json(Object.keys(state.output).map((name) => ({ ref: 'refs/heads/' + name })));
    }
    if (u.includes('/git/trees/') && method === 'GET') {
      const sha = u.split('/git/trees/')[1].split('?')[0];
      const branch = Object.keys(state.output).find((name) => state.output[name].tree === sha || state.output[name].commit === sha);
      const out = branch ? state.output[branch] : null;
      if (!out) return json({ tree: [] });
      return json({ tree: [
        { path: 'output/build-record.json', type: 'blob', sha: out.recordSha },
        { path: out.apkPath, type: 'blob', sha: out.apkSha },
      ] });
    }
    if (u.includes('/git/blobs/') && method === 'GET') {
      const sha = u.split('/git/blobs/')[1];
      for (const out of Object.values(state.output)) {
        if (sha === out.recordSha) return new Response(out.recordBytes);
        if (sha === out.apkSha) return new Response(out.apkBytes);
      }
      return new Response('missing', { status: 404 });
    }
    return json({ message: 'unmocked ' + method + ' ' + u }, 500);
  };
}

async function shaHex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

test('source bundle keeps reviewed web files, lowercase manifest, and build-repo digest', async () => {
  const bundle = await formatApkSourceBundle(sampleFiles());
  const entries = readStoredZip(bundle.zip);
  assert.equal(entries.has('manifest.json'), true);
  assert.equal(entries.has('MANIFEST.json'), false);
  assert.equal(entries.has('capacitor.config.json'), false);
  assert.equal([...entries.keys()].some((p) => p.startsWith('android/')), false);
  assert.equal(entries.has('index.html'), true);
  const manifest = JSON.parse(new TextDecoder().decode(entries.get('manifest.json')));
  assert.equal(manifest.bundleDigest, bundle.bundleDigest);
  assert.equal(manifest.gate.status, 'approved');
  assert.equal(manifest.gate.verified, true);
  assert.deepEqual(manifest.gate.checkErrors, []);
  assert.equal(manifest.gate.visualGate.verdict, 'PASS');
  assert.equal(manifest.gate.visualGate.contentHash, bundle.bundleDigest);
  assert.equal(manifest.gate.secretScanClean, true);
  assert.equal(manifest.files.some((f) => f.path === 'manifest.json'), false);
  const recomputed = await bundleDigest(manifest.files);
  assert.equal(recomputed, bundle.bundleDigest);
  assert.equal(slugifyAppName('Habit Tracker'), 'habit_tracker');
  assert.equal(canDownloadApk(packagingGate(bundle.bundleDigest), releaseRecord(bundle.bundleDigest, 'b'.repeat(64))).ok, true);
  assert.equal(canDownloadApk(packagingGate(bundle.bundleDigest), releaseRecord(bundle.bundleDigest, 'b'.repeat(64), { signingMode: 'debug-internal' })).ok, false);
});

test('async APK routes dispatch, verify release output, stream blob, and reuse', async () => {
  const sqlite = new DatabaseSync(':memory:');
  const env = {
    DB: d1(sqlite),
    WORKSPACE_TOKEN: TOKEN,
    APK_BUILD_ENABLED: 'true',
    APK_GITHUB_TOKEN: 'gh-test-token',
    APK_GITHUB_REPO: 'BlueIsBetta/idirector-apk-builds',
  };
  const files = sampleFiles().filter((f) => !f.path.startsWith('android/') && f.path !== 'capacitor.config.json');
  const seeded = await seedApproved(env, files);
  const bundle = await formatApkSourceBundle(files);
  const apkBytes = new Uint8Array(1024 * 1024 + 32);
  apkBytes.fill(7);
  const apkSha = await shaHex(apkBytes);
  const record = releaseRecord(bundle.bundleDigest, apkSha);
  const state = {
    calls: [], branches: new Set(['main']), branchSha: {}, commitTree: { mainsha: 'maintree' },
    dispatches: [], digest: bundle.bundleDigest, output: {}, run: null, sourceB64: null,
  };
  const original = globalThis.fetch;
  globalThis.fetch = githubMock(state);
  env.__apkFetch = globalThis.fetch;
  try {
    const unauth = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, { method: 'POST' }), env);
    assert.equal(unauth.status, 401);
    assert.equal((await unauth.json()).error, 'OWNER_AUTH_REQUIRED');

    const started = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ manifestDigest: seeded.manifest.digest }),
    }), env);
    assert.equal(started.status, 202);
    const job = await started.json();
    assert.equal(job.status, 'queued');
    assert.equal(job.bundleDigest, bundle.bundleDigest);
    assert.equal(job.slug, 'habit_tracker');
    assert.equal(job.versionCode, 1);
    assert.equal(state.dispatches.length, 1);
    assert.equal(state.dispatches[0].ref, 'build/' + bundle.bundleDigest);
    assert.equal(state.dispatches[0].inputs.signing, 'release');
    assert.equal(state.dispatches[0].inputs.source_artifact, 'source/' + bundle.bundleDigest + '.zip');
    assert.ok(state.calls.some((c) => c.url.endsWith('/git/blobs') && c.method === 'POST'));

    const again = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ manifestDigest: seeded.manifest.digest }),
    }), env);
    assert.equal(again.status, 202);
    assert.equal(state.dispatches.length, 1);

    const outputBranch = `build-output/${bundle.bundleDigest}-99`;
    state.run = { id: 99, status: 'completed', conclusion: 'success' };
    state.output[outputBranch] = {
      commit: 'outcommit', tree: 'outtree', recordSha: 'recordblob', apkSha: 'apkblob',
      apkPath: 'output/idirector-habit_tracker-1.0.0-1-TEST.apk',
      recordBytes: new TextEncoder().encode(JSON.stringify(record)),
      apkBytes,
    };
    state.commitTree.outcommit = 'outtree';

    const status = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk/status?buildId=${job.buildId}&manifestDigest=${seeded.manifest.digest}`, {
      headers: authHeaders(),
    }), env);
    assert.equal(status.status, 200);
    const ready = await status.json();
    assert.equal(ready.status, 'ready');

    const download = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk/download?buildId=${job.buildId}&manifestDigest=${seeded.manifest.digest}`, {
      headers: authHeaders(),
    }), env);
    assert.equal(download.status, 200);
    assert.equal(download.headers.get('content-type'), 'application/vnd.android.package-archive');
    assert.match(download.headers.get('content-disposition'), /habit_tracker-1\.0\.0\.apk/);
    assert.equal(download.headers.get('cache-control'), 'no-store');
    const got = new Uint8Array(await download.arrayBuffer());
    assert.equal(got.length, apkBytes.length);
    assert.equal(await shaHex(got), apkSha);
    assert.ok(state.calls.some((c) => c.url.includes('/git/blobs/apkblob')));

    const reused = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ manifestDigest: seeded.manifest.digest }),
    }), env);
    assert.equal(reused.status, 200);
    assert.equal((await reused.json()).status, 'ready');
    assert.equal(state.dispatches.length, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test('APK gates: kill switch, missing token, Devon, drift, debug-internal, hash mismatch, rate limit', async () => {
  const files = sampleFiles().filter((f) => !f.path.startsWith('android/') && f.path !== 'capacitor.config.json');

  async function fresh(extra = {}) {
    const sqlite = new DatabaseSync(':memory:');
    const env = { DB: d1(sqlite), WORKSPACE_TOKEN: TOKEN, APK_GITHUB_TOKEN: 'gh-test-token', APK_BUILD_ENABLED: 'true', ...extra };
    const seeded = await seedApproved(env, files, extra.seed || {});
    return { env, seeded };
  }

  {
    const { env, seeded } = await fresh({ APK_BUILD_ENABLED: 'false' });
    const res = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders(), body: '{}',
    }), env);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'APK_BUILD_DISABLED');
  }
  {
    const { env, seeded } = await fresh({ APK_GITHUB_TOKEN: '' });
    const res = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders(), body: '{}',
    }), env);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'APK_BUILD_NOT_WIRED');
  }
  {
    const { env, seeded } = await fresh({ seed: { devon: { verdict: 'FAIL', manifestDigest: 'nope' } } });
    const res = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders(), body: '{}',
    }), env);
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error, 'DEVON_PASS_REQUIRED');
  }
  {
    const { env, seeded } = await fresh();
    env.DB.prepare('UPDATE files SET content=? WHERE ws=? AND path=?').bind('tampered', seeded.id, 'app.js').run();
    const res = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders(), body: '{}',
    }), env);
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error, 'MANIFEST_DRIFT');
  }
  {
    const { env, seeded } = await fresh();
    const bundle = await formatApkSourceBundle(files);
    const apkBytes = new TextEncoder().encode('apk-bytes');
    const apkSha = await shaHex(apkBytes);
    const state = {
      calls: [], branches: new Set(['main']), branchSha: {}, commitTree: {},
      dispatches: [], digest: bundle.bundleDigest, output: {}, run: { id: 7, status: 'completed', conclusion: 'success' },
    };
    const original = globalThis.fetch;
    globalThis.fetch = githubMock(state);
    env.__apkFetch = globalThis.fetch;
    try {
      const started = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
        method: 'POST', headers: authHeaders(), body: '{}',
      }), env);
      const job = await started.json();
      const branch = `build-output/${bundle.bundleDigest}-7`;
      state.output[branch] = {
        commit: 'c7', tree: 't7', recordSha: 'r7', apkSha: 'a7',
        apkPath: 'output/idirector-habit_tracker-1.0.0-1-TEST.apk',
        recordBytes: new TextEncoder().encode(JSON.stringify(releaseRecord(bundle.bundleDigest, apkSha, { signingMode: 'debug-internal' }))),
        apkBytes,
      };
      state.commitTree.c7 = 't7';
      const status = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk/status?buildId=${job.buildId}&manifestDigest=${seeded.manifest.digest}`, { headers: authHeaders() }), env);
      assert.equal(status.status, 409);
      assert.equal((await status.json()).error, 'APK_NOT_RELEASE');
    } finally {
      globalThis.fetch = original;
    }
  }
  {
    const { env, seeded } = await fresh();
    const bundle = await formatApkSourceBundle(files);
    const apkBytes = new TextEncoder().encode('real-apk');
    const wrong = releaseRecord(bundle.bundleDigest, 'c'.repeat(64));
    const state = {
      calls: [], branches: new Set(['main']), branchSha: {}, commitTree: {},
      dispatches: [], digest: bundle.bundleDigest, output: {}, run: { id: 8, status: 'in_progress' },
    };
    const original = globalThis.fetch;
    globalThis.fetch = githubMock(state);
    env.__apkFetch = globalThis.fetch;
    try {
      const started = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
        method: 'POST', headers: authHeaders(), body: '{}',
      }), env);
      const job = await started.json();
      const branch = `build-output/${bundle.bundleDigest}-8`;
      state.output[branch] = {
        commit: 'c8', tree: 't8', recordSha: 'r8', apkSha: 'a8',
        apkPath: 'output/app-TEST.apk',
        recordBytes: new TextEncoder().encode(JSON.stringify(wrong)),
        apkBytes,
      };
      state.commitTree.c8 = 't8';
      const status = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk/status?buildId=${job.buildId}&manifestDigest=${seeded.manifest.digest}`, { headers: authHeaders() }), env);
      assert.equal((await status.json()).status, 'ready');
      const download = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk/download?buildId=${job.buildId}&manifestDigest=${seeded.manifest.digest}`, { headers: authHeaders() }), env);
      assert.equal(download.status, 409);
      assert.equal((await download.json()).error, 'APK_HASH_MISMATCH');
    } finally {
      globalThis.fetch = original;
    }
  }
  {
    const { env, seeded } = await fresh();
    const win = Math.floor(Date.now() / 86400000);
    env.DB.prepare('INSERT INTO rate VALUES(?,?,?,?)').bind('local', 'apk-ip-day', win, 8).run();
    const res = await worker.fetch(new Request(`https://workspace.test/api/workspaces/${seeded.id}/apk?manifestDigest=${seeded.manifest.digest}`, {
      method: 'POST', headers: authHeaders({ 'cf-connecting-ip': 'local' }), body: '{}',
    }), env);
    assert.equal(res.status, 429);
    assert.equal((await res.json()).error, 'RATE_LIMITED');
  }
});
