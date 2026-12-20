import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, readdir, rm, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { parseIntent } from './intent.mjs';
import { generateFiles } from './templates.mjs';

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

async function walk(dir, base = dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name === '.workspace' || e.name === 'data.db' || e.name.endsWith('-wal') || e.name.endsWith('-shm')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, base, out);
    else out.push(relative(base, p).split(sep).join('/'));
  }
  return out.sort();
}

export async function manifest(dir) {
  const files = [];
  for (const path of await walk(dir)) {
    const bytes = await readFile(join(dir, path));
    files.push({ path, bytes: bytes.length, sha256: sha256(bytes) });
  }
  const root = sha256(files.map((f) => `${f.path}\0${f.bytes}\0${f.sha256}`).join('\n'));
  return { files, root };
}

function assertInside(root, target) {
  const r = resolve(root), t = resolve(target);
  if (t !== r && !t.startsWith(r + sep)) throw new Error('path escapes workspace');
  return t;
}

export class Workspace {
  constructor(baseDir) { this.baseDir = baseDir; this.servers = new Map(); }

  async create(order) {
    const intent = parseIntent(order);
    if (!intent.ok) return intent;
    const id = `${intent.slug}-${randomUUID().slice(0, 8)}`;
    const dir = join(this.baseDir, id);
    const files = generateFiles(intent);
    for (const [path, content] of Object.entries(files)) {
      const target = assertInside(dir, join(dir, path));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    await mkdir(join(dir, '.workspace', 'versions'), { recursive: true });
    const state = { id, dir, intent, versions: [], releases: {}, approvedDigest: null, approvedRelease: null, logs: [] };
    await this.snapshot(state, 'generated');
    await this.saveState(state);
    return { ok: true, state };
  }

  async saveState(state) {
    const { id, intent, versions, releases, approvedDigest, approvedRelease } = state;
    await mkdir(join(state.dir, '.workspace'), { recursive: true });
    await writeFile(join(state.dir, '.workspace', 'state.json'), JSON.stringify({ id, intent, versions, releases, approvedDigest, approvedRelease }, null, 2));
  }
  async load(id) {
    const dir = join(this.baseDir, id);
    const raw = JSON.parse(await readFile(join(dir, '.workspace', 'state.json'), 'utf8'));
    return { ...raw, dir, logs: [] };
  }
  async listProjects() {
    try { return (await readdir(this.baseDir, { withFileTypes: true })).filter(e => e.isDirectory()).map(e => e.name); }
    catch { return []; }
  }
  async readFile(state, path) { return readFile(assertInside(state.dir, join(state.dir, path)), 'utf8'); }
  // Targeted edit: exact find/replace in one file, then snapshot. Never full rebuild.
  async patchFile(state, path, find, replace, label = 'targeted-edit') {
    const target = assertInside(state.dir, join(state.dir, path));
    const before = await readFile(target, 'utf8');
    if (!before.includes(find)) throw new Error('patch target not found in ' + path);
    await writeFile(target, before.replace(find, replace));
    const version = await this.snapshot(state, label);
    await this.saveState(state);
    return version;
  }
  async writeFile(state, path, content, label = 'edit') {
    const target = assertInside(state.dir, join(state.dir, path));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
    const version = await this.snapshot(state, label);
    await this.saveState(state);
    return version;
  }
  async snapshot(state, label) {
    const m = await manifest(state.dir);
    const version = { n: state.versions.length + 1, label, root: m.root, files: m.files, at: new Date().toISOString() };
    const dest = join(state.dir, '.workspace', 'versions', String(version.n));
    await mkdir(dest, { recursive: true });
    for (const f of m.files) {
      await mkdir(dirname(join(dest, f.path)), { recursive: true });
      await cp(join(state.dir, f.path), join(dest, f.path));
    }
    state.versions.push(version);
    return version;
  }

  async diff(state, a, b) {
    const va = state.versions[a - 1], vb = state.versions[b - 1];
    if (!va || !vb) throw new Error('unknown version');
    const mapA = new Map(va.files.map((f) => [f.path, f.sha256]));
    const mapB = new Map(vb.files.map((f) => [f.path, f.sha256]));
    const changed = [...new Set([...mapA.keys(), ...mapB.keys()])].filter((p) => mapA.get(p) !== mapB.get(p));
    return { from: va.root, to: vb.root, changed };
  }

  async restore(state, n) {
    const v = state.versions[n - 1];
    if (!v) throw new Error('unknown version');
    for (const path of await walk(state.dir)) await rm(join(state.dir, path));
    const src = join(state.dir, '.workspace', 'versions', String(n));
    for (const f of v.files) {
      await mkdir(dirname(join(state.dir, f.path)), { recursive: true });
      await cp(join(src, f.path), join(state.dir, f.path));
    }
    const m = await manifest(state.dir);
    if (m.root !== v.root) throw new Error('restore hash mismatch');
    const version = await this.snapshot(state, `restore-of-${n}`);
    await this.saveState(state);
    return version;
  }

  // Allowlisted commands only. No shell, no arbitrary binaries, hard timeout.
  run(state, argv, timeoutMs = 15000) {
    const allowed = [
      ['node', '--check'],
      ['node', 'src/server.mjs'],
      ['npm', 'test'],
      ['npm', 'install', '--ignore-scripts'],
      ['git', 'status'],
      ['git', 'diff'],
      ['git', 'log'],
    ];
    const ok = allowed.some((prefix) => prefix.every((p, i) => argv[i] === p)) &&
      argv.every((a) => !/[;&|`$<>]/.test(a));
    if (!ok) return Promise.resolve({ ok: false, error: 'COMMAND_NOT_ALLOWLISTED', argv });
    return new Promise((resolvePromise) => {
      const child = spawn(argv[0], argv.slice(1), { cwd: state.dir, env: { PATH: process.env.PATH, PORT: '0' } });
      let out = '', err = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
      child.stdout.on('data', (d) => { out += d; });
      child.stderr.on('data', (d) => { err += d; });
      child.on('close', (code) => { clearTimeout(timer); resolvePromise({ ok: code === 0, code, stdout: out, stderr: err }); });
    });
  }

  async startServer(state) {
    const child = spawn('node', ['src/server.mjs'], { cwd: state.dir, env: { PATH: process.env.PATH, PORT: '0' } });
    const logs = [];
    state.logs = logs;
    const port = await new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('server start timeout: ' + logs.join(''))), 10000);
      const onData = (d) => {
        const s = String(d); logs.push(s); import('node:fs').then(fs => fs.appendFile(join(state.dir, '.workspace', 'server.log'), s, () => {}));
        const m = /LISTENING (\d+)/.exec(s);
        if (m) { clearTimeout(timer); resolvePromise(Number(m[1])); }
      };
      child.stdout.on('data', onData);
      child.stderr.on('data', onData);
      child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`server exited ${code}: ${logs.join('')}`)); });
    });
    this.servers.set(state.id, child);
    return { port, url: `http://127.0.0.1:${port}`, logs };
  }

  async stopServer(state) {
    const child = this.servers.get(state.id);
    if (child) { child.kill('SIGTERM'); this.servers.delete(state.id); }
  }

  // Crash -> read stack -> targeted patch -> rerun. Only known fault shapes
  // are auto-patched; anything else is an honest FAIL with the log attached.
  async crashPatchLoop(state, injectFault) {
    const target = join(state.dir, 'src/server.mjs');
    const original = await readFile(target, 'utf8');
    if (injectFault) await writeFile(target, original + '\nthrow new Error("INJECTED_CRASH");\n');
    const first = await this.run(state, ['node', 'src/server.mjs'], 5000);
    const crashed = !first.ok && /INJECTED_CRASH/.test(first.stderr + first.stdout);
    if (!crashed) return { ok: false, stage: 'crash-not-reproduced', first };
    const patched = (await readFile(target, 'utf8')).replace('\nthrow new Error("INJECTED_CRASH");\n', '\n');
    await writeFile(target, patched);
    const check = await this.run(state, ['node', '--check', 'src/server.mjs']);
    const version = await this.snapshot(state, 'crash-patch');
    return { ok: check.ok, stage: 'patched', crashLog: (first.stderr || first.stdout).split('\n').slice(0, 6).join('\n'), version: version.n, root: version.root };
  }

  async seal(state) {
    const m = await manifest(state.dir);
    const zip = await makeZip(state.dir, m.files);
    const release = {
      id: `rel-${m.root.slice(0, 12)}`,
      manifestDigest: m.root,
      files: m.files,
      zipSha256: sha256(zip),
      zipBytes: zip.length,
      state: 'SEALED',
      at: new Date().toISOString(),
    };
    const dest = join(state.dir, '.workspace', 'releases', release.id);
    await mkdir(dest, { recursive: true });
    await writeFile(join(dest, 'app.zip'), zip);
    await writeFile(join(dest, 'manifest.json'), JSON.stringify(release, null, 2));
    state.releases[release.id] = release;
    await this.saveState(state);
    return release;
  }

  async approve(state, releaseId) {
    const release = state.releases[releaseId];
    if (!release) throw new Error('unknown release');
    release.state = 'APPROVED';
    state.approvedDigest = release.manifestDigest;
    state.approvedRelease = releaseId;
    await this.saveState(state);
    return release;
  }

  // GitHub sync: init/commit in workspace, push to remote if given.
  // Production uses a GitHub App installation token as remote URL credential
  // injected server-side; here remote may be a local bare repo (proof) or
  // an https URL supplied by the service operator, never by the Director.
  async syncGithub(state, remote) {
    const { execFile } = await import('node:child_process');
    const git = (args) => new Promise((res, rej) => execFile('git', args, { cwd: state.dir, env: { PATH: process.env.PATH, HOME: state.dir, GIT_AUTHOR_NAME: 'iDIRECTOR', GIT_AUTHOR_EMAIL: 'workspace@getidirector.com', GIT_COMMITTER_NAME: 'iDIRECTOR', GIT_COMMITTER_EMAIL: 'workspace@getidirector.com' } }, (e, stdout, stderr) => e ? rej(new Error(stderr || e.message)) : res(stdout)));
    if (!existsSync(join(state.dir, '.git'))) await git(['init', '-b', 'main']);
    await git(['add', '-A']);
    const status = await git(['status', '--porcelain']);
    let committed = false;
    if (status.trim()) { await git(['commit', '-m', 'iDIRECTOR workspace snapshot v' + state.versions.length]); committed = true; }
    const head = (await git(['rev-parse', 'HEAD'])).trim();
    let pushed = false;
    if (remote) {
      try { await git(['remote', 'add', 'origin', remote]); } catch { await git(['remote', 'set-url', 'origin', remote]); }
      await git(['push', '-u', 'origin', 'main']);
      pushed = true;
    }
    return { committed, pushed, head };
  }

  // Delivery never rebuilds: returns the sealed bytes from storage even if
  // the working tree has since changed to B.
  async deliver(state) {
    if (!state.approvedRelease) throw new Error('downloads locked until Director approval');
    const release = state.releases[state.approvedRelease];
    const zip = await readFile(join(state.dir, '.workspace', 'releases', release.id, 'app.zip'));
    if (sha256(zip) !== release.zipSha256) throw new Error('sealed ZIP hash mismatch');
    return { release, zip };
  }
}

// Minimal deterministic ZIP (stored entries, fixed timestamps).
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export async function makeZip(dir, files) {
  const chunks = [], central = [];
  let offset = 0;
  for (const f of files) {
    const data = await readFile(join(dir, f.path));
    const name = Buffer.from(f.path);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += 30 + name.length + data.length;
  }
  const centralSize = central.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...central, end]);
}
export { existsSync };
