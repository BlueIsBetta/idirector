// Execution-workspace HTTP API. This is the service that runs inside the
// container host in production (one sandbox per project session); the
// production Pages UI talks to it through the workspace Worker gateway.
// Auth: bearer WORKSPACE_TOKEN (server config only). Kill switch:
// WORKSPACE_ENABLED=false. Quotas: max projects / file bytes.
import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Workspace, manifest } from './workspace.mjs';

export function createWorkspaceService({ baseDir, token, enabled = true, maxProjects = 50 }) {
  const ws = new Workspace(baseDir);
  const states = new Map();
  const send = (res, code, body, type = 'application/json') => {
    res.writeHead(code, { 'content-type': type, 'access-control-allow-origin': 'https://getidirector.com', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS' });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  const readBody = async (req) => { let s = ''; for await (const ch of req) { s += ch; if (s.length > 2e6) throw new Error('body too large'); } return s ? JSON.parse(s) : {}; };
  async function getState(id) {
    if (!states.has(id)) states.set(id, await ws.load(id));
    return states.get(id);
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'OPTIONS') return send(res, 204, '');
      if (url.pathname === '/health') return send(res, 200, { ok: true, enabled, service: 'idirector-workspace' });
      if (!enabled) return send(res, 503, { error: 'WORKSPACE_DISABLED' });
      if (token && req.headers.authorization !== 'Bearer ' + token) return send(res, 401, { error: 'unauthorized' });
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts[0] !== 'projects') return send(res, 404, { error: 'not found' });
      if (req.method === 'GET' && parts.length === 1) return send(res, 200, { projects: await ws.listProjects() });
      if (req.method === 'POST' && parts.length === 1) {
        if ((await ws.listProjects()).length >= maxProjects) return send(res, 429, { error: 'project quota reached' });
        const body = await readBody(req);
        const created = await ws.create(body.spec || body.order);
        if (!created.ok) return send(res, 422, created);
        states.set(created.state.id, created.state);
        return send(res, 201, { id: created.state.id, kind: created.state.intent.kind, title: created.state.intent.title, version: 1 });
      }
      const state = await getState(parts[1]);
      const action = parts[2];
      if (req.method === 'GET' && !action) {
        const m = await manifest(state.dir);
        return send(res, 200, { id: state.id, kind: state.intent.kind, title: state.intent.title, files: m.files, root: m.root, versions: state.versions.map(v => ({ n: v.n, label: v.label, root: v.root })), releases: Object.values(state.releases), approvedRelease: state.approvedRelease, logs: (state.logs || []).join('').split('\n').filter(Boolean).slice(-50) });
      }
      if (req.method === 'GET' && action === 'file') return send(res, 200, await ws.readFile(state, url.searchParams.get('path')), 'text/plain');
      if (req.method === 'PUT' && action === 'file') {
        const body = await readBody(req);
        if (String(body.content || '').length > 512000) return send(res, 413, { error: 'file too large' });
        const v = body.find !== undefined
          ? await ws.patchFile(state, body.path, body.find, body.replace)
          : await ws.writeFile(state, body.path, body.content);
        return send(res, 200, { version: v.n, root: v.root });
      }
      if (req.method === 'POST' && action === 'run') {
        const body = await readBody(req);
        return send(res, 200, await ws.run(state, body.argv || [], body.timeoutMs || 15000));
      }
      if (req.method === 'POST' && action === 'preview' && parts[3] === 'start') {
        const { url: previewUrl } = await ws.startServer(state);
        return send(res, 200, { previewUrl });
      }
      if (req.method === 'POST' && action === 'preview' && parts[3] === 'stop') { await ws.stopServer(state); return send(res, 200, { ok: true }); }
      if (req.method === 'POST' && action === 'snapshot') { const v = await ws.snapshot(state, (await readBody(req)).label || 'manual'); await ws.saveState(state); return send(res, 200, { version: v.n, root: v.root }); }
      if (req.method === 'POST' && action === 'restore') { const v = await ws.restore(state, (await readBody(req)).version); return send(res, 200, { version: v.n, root: v.root }); }
      if (req.method === 'POST' && action === 'seal') return send(res, 200, await ws.seal(state));
      if (req.method === 'POST' && action === 'approve') return send(res, 200, await ws.approve(state, (await readBody(req)).releaseId));
      if (req.method === 'GET' && action === 'deliver.zip') {
        const { release, zip } = await ws.deliver(state);
        res.writeHead(200, { 'content-type': 'application/zip', 'x-release-id': release.id, 'x-zip-sha256': release.zipSha256, 'access-control-allow-origin': 'https://getidirector.com' });
        return res.end(zip);
      }
      if (req.method === 'POST' && action === 'github') {
        const body = await readBody(req);
        return send(res, 200, await ws.syncGithub(state, body.remote || process.env.GITHUB_REMOTE || null));
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) { return send(res, 500, { error: String(e.message || e) }); }
  });
  return { server, ws };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const baseDir = process.env.WORKSPACE_DIR || join(process.cwd(), 'workspaces');
  await mkdir(baseDir, { recursive: true });
  const { server } = createWorkspaceService({
    baseDir,
    token: process.env.WORKSPACE_TOKEN || '',
    enabled: process.env.WORKSPACE_ENABLED !== 'false',
  });
  server.listen(process.env.PORT || 8788, '127.0.0.1', () => console.log('WORKSPACE LISTENING', server.address().port));
}
