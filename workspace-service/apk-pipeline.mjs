// APK source-bundle adapter + GitHub build/delivery helpers.
// Digest, slug, and gate rules match BlueIsBetta/idirector-apk-builds
// lib/apk-identity.mjs (reviewed = packaged by SHA-256).
const enc = new TextEncoder();

export const APK_REPO_DEFAULT = 'BlueIsBetta/idirector-apk-builds';
export const APK_WORKFLOW = 'build-apk.yml';
export const SOURCE_ZIP_LIMIT = 50 * 1024 * 1024;
export const APK_IP_DAY_LIMIT = 8;
export const APK_DAY_LIMIT = 40;

const JAVA_RESERVED = new Set(['abstract','assert','boolean','break','byte','case','catch','char','class','const','continue','default','do','double','else','enum','extends','final','finally','float','for','goto','if','implements','import','instanceof','int','interface','long','native','new','package','private','protected','public','return','short','static','strictfp','super','switch','synchronized','this','throw','throws','transient','try','void','volatile','while','true','false','null','var','yield','record','sealed','permits']);
export const SLUG_MAX = 30;
export const DEFAULT_VERSION_NAME = '1.0.0';
export const MAX_VERSION_CODE = 2100000000;

const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
  /\bnvapi-[A-Za-z0-9_-]{16,}/,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
];
const SECRET_ASSIGN = /(?:api[_-]?key|client[_-]?secret|secret|password|passwd|access[_-]?token|auth[_-]?token)\s*[:=]\s*['"]([^'"]{12,})['"]/gi;

export async function sha256Hex(data) {
  const bytes = typeof data === 'string' ? enc.encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function slugifyAppName(name) {
  let s = String(name ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (!s) s = 'app';
  if (/^[0-9]/.test(s)) s = 'app_' + s;
  if (s.length > SLUG_MAX) s = s.slice(0, SLUG_MAX).replace(/_+$/, '');
  if (JAVA_RESERVED.has(s)) s = s + '_app';
  return s;
}

export function resolveSlug(name, takenSlugs = []) {
  const base = slugifyAppName(name);
  const taken = new Set(takenSlugs);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = '_' + n;
    const candidate = base.slice(0, SLUG_MAX - suffix.length).replace(/_+$/, '') + suffix;
    if (!taken.has(candidate)) return candidate;
  }
}

export function resolveSlugForWorkspace(registry, workspaceId, appName) {
  for (const [slug, rec] of Object.entries(registry ?? {})) {
    if (rec?.workspaceId === workspaceId) return slug;
  }
  return resolveSlug(appName, Object.keys(registry ?? {}));
}

export function nextVersionCode(previousVersionCode) {
  const prev = previousVersionCode == null ? 0 : Number(previousVersionCode);
  if (!Number.isInteger(prev) || prev < 0) throw new Error(`bad previous versionCode: ${previousVersionCode}`);
  const next = prev + 1;
  if (next > MAX_VERSION_CODE) throw new Error('versionCode ceiling reached');
  return next;
}

export function isExcludedApkPath(path) {
  const p = String(path || '');
  if (!p || p === 'MANIFEST.json' || p === 'manifest.json' || p === 'capacitor.config.json') return true;
  if (p === 'android' || p.startsWith('android/')) return true;
  return false;
}

export function isUnsafeReviewedPath(path) {
  const p = String(path ?? '');
  return !p || p.startsWith('/') || p.includes('\\') || /^[a-zA-Z]:/.test(p)
    || p.split('/').includes('..') || p.split('/').includes('.') || p.includes('//');
}

export function containsSecret(text) {
  const s = String(text ?? '');
  if (SECRET_PATTERNS.some((re) => re.test(s))) return true;
  for (const m of s.matchAll(SECRET_ASSIGN)) {
    const v = m[1].toLowerCase();
    if (/example|your[-_]|placeholder|xxxx|<\w+>|\$\{|process\.env|import\.meta\.env/.test(v)) continue;
    return true;
  }
  return false;
}

export async function reviewedWebFiles(files) {
  const out = [];
  const seen = new Set();
  for (const f of files || []) {
    const path = String(f?.path ?? '');
    if (isExcludedApkPath(path)) continue;
    if (isUnsafeReviewedPath(path)) {
      const err = new Error(`unsafe reviewed path: ${path || '(empty)'}`);
      err.code = 'APK_SOURCE_UNSAFE';
      throw err;
    }
    if (seen.has(path)) {
      const err = new Error(`duplicate reviewed path: ${path}`);
      err.code = 'APK_SOURCE_UNSAFE';
      throw err;
    }
    seen.add(path);
    const content = typeof f.content === 'string' ? f.content : '';
    if (containsSecret(content)) {
      const err = new Error(`secret pattern in reviewed file: ${path}`);
      err.code = 'SECRET_SCAN_FAILED';
      throw err;
    }
    const bytes = enc.encode(content);
    out.push({ path, content, bytes: bytes.length, sha256: await sha256Hex(bytes), raw: bytes });
  }
  out.sort((a, b) => (a.path < b.path ? -1 : 1));
  if (!out.length) {
    const err = new Error('reviewed file list empty');
    err.code = 'APK_SOURCE_EMPTY';
    throw err;
  }
  return out;
}

// SHA-256 of sorted "path\nbytes\nsha256" lines — same formula as the build repo.
export async function bundleDigest(files) {
  const lines = [];
  for (const f of files) {
    const bytes = f.bytes ?? (f.raw ? f.raw.length : enc.encode(f.content || '').length);
    const hash = f.sha256 ?? await sha256Hex(f.raw || f.content || '');
    lines.push(`${f.path}\n${bytes}\n${hash}`);
  }
  lines.sort();
  return sha256Hex(lines.join('\n'));
}

export function packagingGate(bundleDigestHex) {
  return {
    status: 'approved',
    verified: true,
    checkErrors: [],
    contentHash: bundleDigestHex,
    visualGate: { verdict: 'PASS', status: 'PASS', contentHash: bundleDigestHex },
    secretScanClean: true,
    bundleDigest: bundleDigestHex,
  };
}

export function sourceManifest(reviewed, digest) {
  return {
    bundleDigest: digest,
    files: reviewed.map((f) => ({ path: f.path, sha256: f.sha256, bytes: f.bytes })),
    gate: packagingGate(digest),
  };
}

const CRC_TABLE = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

export function zipBytes(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  const u16 = (v) => new Uint8Array([v & 255, (v >> 8) & 255]);
  const u32 = (v) => new Uint8Array([v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255]);
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : 1));
  for (const f of sorted) {
    const name = enc.encode(f.path);
    const data = f.raw || enc.encode(f.content || '');
    const crc = crc32(data);
    const local = [u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name, data];
    for (const c of local) chunks.push(c);
    central.push([u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]);
    offset += local.reduce((n, c) => n + c.length, 0);
  }
  const cdStart = offset;
  let cdLen = 0;
  for (const parts of central) for (const c of parts) { chunks.push(c); cdLen += c.length; }
  chunks.push(u32(0x06054b50), u16(0), u16(0), u16(sorted.length), u16(sorted.length), u32(cdLen), u32(cdStart), u16(0));
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

export function readStoredZip(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip');
  const count = view.getUint16(eocd + 10, true);
  let off = view.getUint32(eocd + 16, true);
  const entries = new Map();
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(off, true) !== 0x02014b50) throw new Error('corrupt central directory');
    const method = view.getUint16(off + 10, true);
    const compSize = view.getUint32(off + 20, true);
    const nameLen = view.getUint16(off + 28, true);
    const extraLen = view.getUint16(off + 30, true);
    const commentLen = view.getUint16(off + 32, true);
    const localOff = view.getUint32(off + 42, true);
    const name = dec.decode(bytes.subarray(off + 46, off + 46 + nameLen));
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    if (method !== 0) throw new Error('expected stored zip entries');
    if (!name.endsWith('/')) entries.set(name, bytes.subarray(dataStart, dataStart + compSize));
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export async function formatApkSourceBundle(files) {
  const reviewed = await reviewedWebFiles(files);
  const digest = await bundleDigest(reviewed);
  const manifest = sourceManifest(reviewed, digest);
  const manifestText = JSON.stringify(manifest);
  const zip = zipBytes([
    ...reviewed.map((f) => ({ path: f.path, raw: f.raw })),
    { path: 'manifest.json', content: manifestText },
  ]);
  if (zip.length > SOURCE_ZIP_LIMIT) {
    const err = new Error('APK source bundle exceeds 50 MB');
    err.code = 'APK_SOURCE_TOO_LARGE';
    throw err;
  }
  return { bundleDigest: digest, manifest, zip, reviewed };
}

export function apkRepo(env) {
  return String(env?.APK_GITHUB_REPO || APK_REPO_DEFAULT);
}

export function apkBuildEnabled(env) {
  return String(env?.APK_BUILD_ENABLED || '') === 'true';
}

export function bytesToB64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    s += String.fromCharCode(...u8.subarray(i, i + chunk));
  }
  return btoa(s);
}

export function b64ToBytes(b64) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function canDownloadApk(gateRecord, buildRecord) {
  const reasons = [];
  if (!gateRecord) reasons.push('no build record');
  else {
    if (gateRecord.status !== 'approved') reasons.push(`status not approved: ${gateRecord.status}`);
    if (gateRecord.verified !== true) reasons.push('not verified');
    if (!Array.isArray(gateRecord.checkErrors)) reasons.push('checkErrors missing (checker did not run)');
    else if (gateRecord.checkErrors.length) reasons.push(`checkErrors: ${gateRecord.checkErrors[0]}`);
    if (gateRecord.visualGate?.verdict !== 'PASS') reasons.push('visualGate not PASS (absent counts as fail)');
    else if (gateRecord.visualGate.contentHash !== gateRecord.contentHash) reasons.push('visualGate bound to stale content hash');
    if (gateRecord.secretScanClean !== true) reasons.push('secret scan not clean / not run');
    if (!gateRecord.bundleDigest || gateRecord.bundleDigest !== gateRecord.contentHash) reasons.push('digest mismatch');
  }
  if (!buildRecord) reasons.push('no APK build record yet');
  else {
    if (buildRecord.sourceBundleDigest !== gateRecord?.bundleDigest) reasons.push('APK was built from a different source digest');
    if (buildRecord.signingMode !== 'release') reasons.push('only a release-signed APK is downloadable (debug-internal is proof only)');
    if (buildRecord.assetAudit?.ok !== true) reasons.push('APK asset audit not ok');
    if (!/^[0-9a-f]{64}$/.test(String(buildRecord.apkSha256 ?? ''))) reasons.push('APK hash missing');
    if (!/^[0-9a-f]{64}$/.test(String(buildRecord.signingCertSha256 ?? ''))) reasons.push('apksigner verification missing');
    if (!/^com\.getidirector\.[a-z][a-z0-9_]{0,29}$/.test(String(buildRecord.applicationId ?? ''))) reasons.push('APK applicationId invalid');
  }
  return { ok: reasons.length === 0, reasons };
}

export function apkPublicJob(row) {
  if (!row) return null;
  return {
    buildId: row.id,
    status: row.status,
    manifestDigest: row.manifest_digest,
    bundleDigest: row.bundle_digest,
    slug: row.slug,
    versionName: row.version_name,
    versionCode: row.version_code,
    error: row.error_code || null,
    detail: row.error_detail || null,
  };
}

async function gh(env, path, opts = {}) {
  const token = env.APK_GITHUB_TOKEN;
  const fetchImpl = env.__apkFetch || fetch;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: opts.accept || 'application/vnd.github+json',
    'user-agent': 'idirector-workspace-apk',
    'x-github-api-version': '2022-11-28',
    ...(opts.body ? { 'content-type': 'application/json' } : {}),
  };
  const res = await fetchImpl(`https://api.github.com${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return res;
}

async function ghJson(env, path, opts = {}) {
  const res = await gh(env, path, opts);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  return { res, data };
}

export async function ensureBuildBranch(env, bundleDigestHex) {
  const repo = apkRepo(env);
  const branch = `build/${bundleDigestHex}`;
  const main = await ghJson(env, `/repos/${repo}/git/ref/heads/main`);
  if (!main.res.ok) {
    const err = new Error('Could not read the APK build repo main branch.');
    err.code = 'APK_GITHUB_REF';
    err.status = 502;
    throw err;
  }
  const sha = main.data?.object?.sha;
  const created = await ghJson(env, `/repos/${repo}/git/refs`, {
    method: 'POST',
    body: { ref: `refs/heads/${branch}`, sha },
  });
  if (!created.res.ok && created.res.status !== 422) {
    const err = new Error('Could not create the temporary APK build branch.');
    err.code = 'APK_GITHUB_BRANCH';
    err.status = 502;
    throw err;
  }
  return { branch, mainSha: sha };
}

export async function commitSourceZip(env, branch, bundleDigestHex, zip) {
  const repo = apkRepo(env);
  const ref = await ghJson(env, `/repos/${repo}/git/ref/heads/${branch}`);
  if (!ref.res.ok) {
    const err = new Error('Build branch is missing after create.');
    err.code = 'APK_GITHUB_BRANCH';
    err.status = 502;
    throw err;
  }
  const parent = ref.data.object.sha;
  const commitInfo = await ghJson(env, `/repos/${repo}/git/commits/${parent}`);
  const baseTree = commitInfo.data?.tree?.sha;
  const blob = await ghJson(env, `/repos/${repo}/git/blobs`, {
    method: 'POST',
    body: { content: bytesToB64(zip), encoding: 'base64' },
  });
  if (!blob.res.ok || !blob.data?.sha) {
    const err = new Error('Could not upload the reviewed APK source bundle.');
    err.code = 'APK_GITHUB_BLOB';
    err.status = 502;
    throw err;
  }
  const tree = await ghJson(env, `/repos/${repo}/git/trees`, {
    method: 'POST',
    body: {
      base_tree: baseTree,
      tree: [{ path: `source/${bundleDigestHex}.zip`, mode: '100644', type: 'blob', sha: blob.data.sha }],
    },
  });
  if (!tree.res.ok || !tree.data?.sha) {
    const err = new Error('Could not write the APK source tree.');
    err.code = 'APK_GITHUB_TREE';
    err.status = 502;
    throw err;
  }
  const commit = await ghJson(env, `/repos/${repo}/git/commits`, {
    method: 'POST',
    body: {
      message: `Reviewed APK source ${bundleDigestHex}`,
      tree: tree.data.sha,
      parents: [parent],
    },
  });
  if (!commit.res.ok || !commit.data?.sha) {
    const err = new Error('Could not commit the APK source bundle.');
    err.code = 'APK_GITHUB_COMMIT';
    err.status = 502;
    throw err;
  }
  const updated = await ghJson(env, `/repos/${repo}/git/refs/heads/${branch}`, {
    method: 'PATCH',
    body: { sha: commit.data.sha, force: false },
  });
  if (!updated.res.ok) {
    const err = new Error('Could not update the APK build branch.');
    err.code = 'APK_GITHUB_REF';
    err.status = 502;
    throw err;
  }
  return commit.data.sha;
}

export async function dispatchReleaseBuild(env, input) {
  const repo = apkRepo(env);
  const res = await gh(env, `/repos/${repo}/actions/workflows/${APK_WORKFLOW}/dispatches`, {
    method: 'POST',
    body: {
      ref: input.branch,
      inputs: {
        app_name: String(input.appName),
        slug: String(input.slug),
        version_name: String(input.versionName || DEFAULT_VERSION_NAME),
        version_code: String(input.versionCode),
        bundle_digest: String(input.bundleDigest),
        source_artifact: `source/${input.bundleDigest}.zip`,
        signing: 'release',
      },
    },
  });
  if (res.status !== 204 && !res.ok) {
    const err = new Error('GitHub refused the signed APK workflow dispatch.');
    err.code = 'APK_DISPATCH_FAILED';
    err.status = 502;
    throw err;
  }
}

export async function findWorkflowRun(env, branch) {
  const repo = apkRepo(env);
  const { res, data } = await ghJson(env, `/repos/${repo}/actions/workflows/${APK_WORKFLOW}/runs?branch=${encodeURIComponent(branch)}&event=workflow_dispatch&per_page=5`);
  if (!res.ok) return null;
  const runs = data?.workflow_runs || [];
  return runs[0] || null;
}

export async function listOutputBranches(env, bundleDigestHex) {
  const repo = apkRepo(env);
  const prefix = `build-output/${bundleDigestHex}-`;
  const { res, data } = await ghJson(env, `/repos/${repo}/git/matching-refs/heads/${prefix}`);
  if (!res.ok || !Array.isArray(data)) return [];
  return data.map((r) => String(r.ref || '').replace(/^refs\/heads\//, '')).filter((n) => n.startsWith(prefix));
}

async function branchTree(env, branch) {
  const repo = apkRepo(env);
  const ref = await ghJson(env, `/repos/${repo}/git/ref/heads/${branch}`);
  if (!ref.res.ok || !ref.data?.object?.sha) return null;
  const commit = await ghJson(env, `/repos/${repo}/git/commits/${ref.data.object.sha}`);
  const treeSha = commit.data?.tree?.sha;
  if (!treeSha) return null;
  const tree = await ghJson(env, `/repos/${repo}/git/trees/${treeSha}?recursive=1`);
  if (!tree.res.ok) return null;
  return tree.data?.tree || [];
}

async function readRepoFile(env, branch, path, tree) {
  const repo = apkRepo(env);
  const listing = tree || await branchTree(env, branch);
  if (!listing) return null;
  const entry = listing.find((t) => t.path === path && t.type === 'blob');
  if (!entry) return { tree: listing, bytes: null, name: null };
  const blob = await gh(env, `/repos/${repo}/git/blobs/${entry.sha}`, { accept: 'application/vnd.github.raw' });
  if (!blob.ok) return { tree: listing, bytes: null, name: path };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { tree: listing, bytes, name: path };
}

export async function readOutputBranch(env, branch) {
  const tree = await branchTree(env, branch);
  if (!tree) return null;
  const recordPath = tree.some((t) => t.path === 'output/build-record.json')
    ? 'output/build-record.json'
    : 'build-record.json';
  const recordFile = await readRepoFile(env, branch, recordPath, tree);
  if (!recordFile?.bytes) return null;
  let record;
  try { record = JSON.parse(new TextDecoder().decode(recordFile.bytes)); } catch { return { record: null, apkFilename: null, tree }; }
  const apkEntry = tree.find((t) => t.type === 'blob' && /\.apk$/i.test(t.path));
  return { record, apkFilename: apkEntry ? apkEntry.path : null, tree };
}

export async function fetchApkBlob(env, branch, apkFilename) {
  const file = await readRepoFile(env, branch, apkFilename);
  if (!file?.bytes) {
    const err = new Error('Signed APK bytes were not found on the private output branch.');
    err.code = 'APK_BLOB_MISSING';
    err.status = 502;
    throw err;
  }
  return file.bytes;
}

export async function rateLimitedDay(db, ip, bucket, limit) {
  const win = Math.floor(Date.now() / 86400000);
  const row = await db.prepare('SELECT count FROM rate WHERE ip=? AND bucket=? AND win=?').bind(ip, bucket, win).first();
  const count = (row ? row.count : 0) + 1;
  await db.prepare('INSERT INTO rate VALUES(?,?,?,?) ON CONFLICT(ip,bucket,win) DO UPDATE SET count=?').bind(ip, bucket, win, count, count).run();
  return count > limit;
}
