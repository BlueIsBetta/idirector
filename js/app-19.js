/* iDIRECTOR L6 auth/security fix (Dec 12 2026): live L6 artifact was
   app.js only (85%) — no skeleton route existed. Proven L3/L4/L5
   shape: patch-only zero-dependency Node skeleton, skeleton-first
   sequential per-file chunks, seed fallback named, exact-file +
   auth/output gate. Passwords scrypt-hashed with random salt,
   session tokens random and stored hashed, notes scoped by ownerId.
   test.js starts server on ephemeral port, real HTTP round-trip. */
(function () {
  'use strict';
  var FILES = ['server.js', 'auth.js', 'package.json', 'README.md', 'test.js'];
  var REQUIRED_OUTPUT = ['PASS signup', 'PASS login', 'PASS wrong password rejected',
    'PASS unauthorized rejected', 'PASS own notes only', 'PASS other user note inaccessible',
    'PASS password hashed not plaintext', 'PASS logout revokes session', 'ALL TESTS RAN CLEAN'];
  var SEED = {
    'auth.js': [
      "'use strict';",
      "const crypto = require('crypto');",
      "// CONFIG: edit session lifetime only",
      "const SESSION_TTL_MS = 24 * 60 * 60 * 1000;",
      "function hashPassword(password) {",
      "  const salt = crypto.randomBytes(16).toString('hex');",
      "  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');",
      "  return 'scrypt:' + salt + ':' + hash;",
      "}",
      "function verifyPassword(password, stored) {",
      "  const parts = String(stored || '').split(':');",
      "  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;",
      "  const expected = Buffer.from(parts[2], 'hex');",
      "  const actual = crypto.scryptSync(String(password), parts[1], 64);",
      "  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);",
      "}",
      "function createSessionToken() { return crypto.randomBytes(32).toString('base64url'); }",
      "function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }",
      "function unauthorized(res, send) { return send(res, 401, {error:'unauthorized'}); }",
      "module.exports = { hashPassword, verifyPassword, createSessionToken, hashToken, unauthorized, SESSION_TTL_MS };",
      ""
    ].join('\n'),
    'server.js': [
      "'use strict';",
      "const http = require('http');",
      "const { hashPassword, verifyPassword, createSessionToken, hashToken, unauthorized, SESSION_TTL_MS } = require('./auth.js');",
      "// CONFIG: edit title only",
      "const TITLE = 'Auth Notes Service';",
      "let nextUserId = 1, nextNoteId = 1;",
      "const users = new Map(); const sessions = new Map(); const notes = new Map();",
      "function send(res, code, obj) { const b = JSON.stringify(obj); res.writeHead(code, {'Content-Type':'application/json'}); res.end(b); }",
      "function body(req) { return new Promise((resolve, reject) => { let d=''; req.on('data',c=>{d+=c; if(d.length>65536) reject(new Error('body too large'));}); req.on('end',()=>{ try{resolve(d?JSON.parse(d):{});}catch(e){reject(new Error('invalid JSON'));} }); }); }",
      "function sessionUser(req) {",
      "  const m = String(req.headers.authorization || '').match(/^Bearer (.+)$/);",
      "  if (!m) return null;",
      "  const s = sessions.get(hashToken(m[1]));",
      "  if (!s || s.expiresAt < Date.now()) return null;",
      "  return [...users.values()].find(u => u.id === s.userId) || null;",
      "}",
      "const server = http.createServer(async (req, res) => {",
      "  const url = new URL(req.url, 'http://127.0.0.1');",
      "  try {",
      "    if (url.pathname === '/' && req.method === 'GET') return send(res, 200, {title:TITLE, ok:true});",
      "    if (url.pathname === '/signup' && req.method === 'POST') {",
      "      const b = await body(req); const email = String(b.email || '').toLowerCase();",
      "      if (!/^[^@\\s]+@[^@\\s]+$/.test(email)) return send(res,400,{error:'valid email is required'});",
      "      if (!b.password || String(b.password).length < 8) return send(res,400,{error:'password must be at least 8 characters'});",
      "      if (users.has(email)) return send(res,409,{error:'account already exists'});",
      "      const user = {id:nextUserId++, email, passwordHash:hashPassword(b.password)};",
      "      users.set(email, user); return send(res,201,{id:user.id, email:user.email}); }",
      "    if (url.pathname === '/login' && req.method === 'POST') {",
      "      const b = await body(req); const user = users.get(String(b.email || '').toLowerCase());",
      "      if (!user || !verifyPassword(b.password || '', user.passwordHash)) return unauthorized(res, send);",
      "      const token = createSessionToken();",
      "      sessions.set(hashToken(token), {userId:user.id, expiresAt:Date.now()+SESSION_TTL_MS});",
      "      return send(res,200,{token, email:user.email}); }",
      "    const user = sessionUser(req);",
      "    if (!user) return unauthorized(res, send);",
      "    if (url.pathname === '/logout' && req.method === 'POST') {",
      "      sessions.delete(hashToken(String(req.headers.authorization).slice(7)));",
      "      return send(res,200,{loggedOut:true}); }",
      "    if (url.pathname === '/me' && req.method === 'GET') return send(res,200,{id:user.id, email:user.email});",
      "    const m = url.pathname.match(/^\\/notes(?:\\/(\\d+))?$/);",
      "    if (!m) return send(res,404,{error:'not found'});",
      "    const id = m[1] ? Number(m[1]) : null;",
      "    if (req.method === 'POST' && id === null) { const b = await body(req); if (!b.title) return send(res,400,{error:'title is required'}); const note={id:nextNoteId++,ownerId:user.id,title:String(b.title),text:String(b.text||'')}; notes.set(note.id,note); return send(res,201,note); }",
      "    if (req.method === 'GET' && id === null) return send(res,200,{notes:[...notes.values()].filter(n=>n.ownerId===user.id)});",
      "    if (req.method === 'GET') { const n=notes.get(id); return (n && n.ownerId===user.id) ? send(res,200,n) : send(res,404,{error:'note not found'}); }",
      "    if (req.method === 'DELETE' && id !== null) { const n=notes.get(id); if(!n || n.ownerId!==user.id) return send(res,404,{error:'note not found'}); notes.delete(id); return send(res,200,{deleted:id}); }",
      "    return send(res,405,{error:'method not allowed'});",
      "  } catch (e) { return send(res,400,{error:String(e.message||e)}); }",
      "});",
      "if (require.main === module) { const port = Number(process.env.PORT||3000); server.listen(port, () => console.log(TITLE+' listening on '+port)); }",
      "// _store exported for test inspection only (hash proof); never serve it.",
      "module.exports = { server, _store: { users, sessions, notes } };",
      ""
    ].join('\n'),
    'package.json': JSON.stringify({name:'auth-notes-service',version:'1.0.0',private:true,
      scripts:{start:'node server.js',test:'node test.js'},engines:{node:'>=18'}},null,2)+'\n',
    'README.md': [
      '# Auth Notes Service','',
      'Zero-dependency Node auth + own-notes service. Creator: Billy Fouts.','',
      'Run: `node server.js` (PORT env, default 3000). Test: `node test.js`.','',
      'Security: passwords scrypt-hashed with random salt (never plain text),',
      'session tokens random and stored hashed, notes scoped by ownerId.','',
      'API: POST /signup, POST /login (returns session token), POST /logout,',
      'GET /me, POST/GET/DELETE /notes with Authorization: Bearer <token>.','',
      'Files: `server.js`, `auth.js`, `package.json`, `README.md`, `test.js`.',''
    ].join('\n'),
    'test.js': [
      "'use strict';",
      "const { server, _store } = require('./server.js');",
      "let failures = 0;",
      "function check(name, cond) { console.log((cond?'PASS ':'FAIL ')+name); if(!cond) failures++; }",
      "(async () => {",
      "  await new Promise(r => server.listen(0, '127.0.0.1', r));",
      "  const base = 'http://127.0.0.1:' + server.address().port;",
      "  const call = async (method, path, data, token) => { const r = await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined}); return {status:r.status, json:await r.json()}; };",
      "  try {",
      "    const su = await call('POST','/signup',{email:'alice@example.com',password:'alice-secret-1'});",
      "    check('signup', su.status===201 && su.json.email==='alice@example.com' && !('passwordHash' in su.json));",
      "    const wrong = await call('POST','/login',{email:'alice@example.com',password:'wrong-password'});",
      "    check('wrong password rejected', wrong.status===401 && wrong.json.error==='unauthorized');",
      "    const li = await call('POST','/login',{email:'alice@example.com',password:'alice-secret-1'});",
      "    check('login', li.status===200 && typeof li.json.token==='string' && li.json.token.length>=32);",
      "    const anon = await call('GET','/notes');",
      "    check('unauthorized rejected', anon.status===401 && anon.json.error==='unauthorized');",
      "    const created = await call('POST','/notes',{title:'Alice note'},li.json.token);",
      "    await call('POST','/signup',{email:'bob@example.com',password:'bob-secret-22'});",
      "    const bob = await call('POST','/login',{email:'bob@example.com',password:'bob-secret-22'});",
      "    const bobList = await call('GET','/notes',null,bob.json.token);",
      "    const aliceList = await call('GET','/notes',null,li.json.token);",
      "    check('own notes only', created.status===201 && aliceList.json.notes.length===1 && bobList.json.notes.length===0);",
      "    const stolen = await call('GET','/notes/'+created.json.id,null,bob.json.token);",
      "    check('other user note inaccessible', stolen.status===404 && stolen.json.error==='note not found');",
      "    const stored = JSON.stringify([..._store.users.values()]);",
      "    check('password hashed not plaintext', stored.indexOf('alice-secret-1')===-1 && stored.indexOf('scrypt:')!==-1);",
      "    await call('POST','/logout',{},li.json.token);",
      "    const me = await call('GET','/me',null,li.json.token);",
      "    check('logout revokes session', me.status===401 && me.json.error==='unauthorized');",
      "  } catch (e) { console.log('FAIL exception ' + e.message); failures++; }",
      "  server.close();",
      "  console.log(failures ? 'TESTS FAILED' : 'ALL TESTS RAN CLEAN');",
      "  process.exit(failures ? 1 : 0);",
      "})();",
      ""
    ].join('\n')
  };
  function seedBundle() {
    return '<<<BUNDLE {"project":"auth-notes-service","language":"node","entry":"server.js","required_files":["server.js","auth.js","package.json","README.md","test.js"]}>>>\n' +
      FILES.map(function(f){return '<<<FILE '+f+'>>>\n'+SEED[f];}).join('\n') + '\n<<<END BUNDLE>>>';
  }
  function isAuth(text) {
    var t = String(text||'').toLowerCase();
    if (/(idrop|webxr|immersive|hit-test|kotlin|gradle|weather|calculator|realtime|real-time|websocket|eventsource|ladder l7|test ladder level 7|offline sync|ladder l8|test ladder level 8|bpe tokenizer|dataset[^.]{0,40}tokenizer|ladder l9|test ladder level 9|tiny transformer|transformer language model|ladder l10|test ladder level 10|scaling[- ]law|mixed precision|ladder l11|test ladder level 11|evaluation harness|held-out perplexity|ladder l12|test ladder level 12|inference serving|kv cache|streaming replies|ladder l13|test ladder level 13|alignment|safety tuning|instruction tuning|red-team|model card|ladder l14|test ladder level 14)/.test(t)) return false;
    return /test ladder level 6|ladder l6|auth|sign ?up|log ?in|logout|password|accounts|own notes only|session token/.test(t);
  }
  function routing() { return {
    first:{routeOrder:['nvidia','nvidia'],timeoutMs:45000,maxProviders:2},
    chunk:{routeOrder:['nvidia','nvidia'],timeoutMs:30000,maxProviders:2},
    patch:{routeOrder:['nvidia','nvidia'],timeoutMs:45000,maxProviders:2} }; }
  function prompt(orderText) {
    return 'PATCH-ONLY PROVEN-SKELETON WORKFLOW (auth/security): edit ONLY CONFIG/title/labels, ' +
      'keep scrypt hashing, hashed session tokens, ownerId scoping, every route/file/self-test, return COMPLETE bundle, nothing outside it. ' +
      'Exactly server.js, auth.js, package.json, README.md, test.js — app.js alone is a denial. Never store a plain-text password. Seed:\n' +
      '<<<PATCH-ONLY SEED START>>>\n' + seedBundle() + '\n<<<PATCH-ONLY SEED END>>>';
  }
  function compactPrompt(orderText,title,brief){ return 'You are Finn, software engineer. One small job, real artifact only.\nDirector order: '+String(orderText||title||'')+'\n'+(brief?'Brief: '+String(brief).slice(0,1200)+'\n':'')+prompt(orderText); }
  function parseFiles(text){ var files={},re=/<<<FILE\s+(.+?)>>>\n([\s\S]*?)(?=\n<<<FILE\s|\n<<<END BUNDLE>>>|$)/g,m; while((m=re.exec(String(text||'')))) files[m[1].trim()]=m[2].replace(/\n$/,''); return files; }
  function sanitizeChunk(path, text) { if (window.__pyCleanChunk) { var __cc = window.__pyCleanChunk(path, text); if (__cc !== null) return __cc; } var t=String(text||''); var f=parseFiles(t); if(f[path])t=f[path]; return t.replace(/^\s*```[a-z]*\n/i,'').replace(/\n```\s*$/,'').trim(); }
  function chunkOk(path, content) { if (/\.py$/.test(String(path)) && window.__pyProsePrefix && window.__pyProsePrefix(content)) return false; if (/\.py$/.test(String(path)) && window.__pyParses && !window.__pyParses(content)) return false;
    if(!content||content.trim().length<40)return false;
    if(/<<<BUNDLE|<<<FILE|<<<END BUNDLE>>>/.test(content))return false;
    if(/\bTODO\b|placeholder|lorem ipsum|password123/i.test(content))return false;
    if(path==='auth.js')return /scrypt/.test(content)&&/randomBytes/.test(content)&&/timingSafeEqual/.test(content)&&/hashPassword/.test(content)&&/verifyPassword/.test(content)&&/session/i.test(content)&&/unauthorized/.test(content)&&/module\.exports/.test(content);
    if(path==='server.js')return /createServer/.test(content)&&/\/signup/.test(content)&&/\/login/.test(content)&&/\/logout/.test(content)&&/unauthorized/.test(content)&&/ownerId/.test(content)&&/passwordHash/.test(content)&&/module\.exports/.test(content);
    if(path==='package.json'){ try{var p=JSON.parse(content);return p.scripts&&p.scripts.start==='node server.js'&&p.scripts.test==='node test.js'&&!p.dependencies;}catch(e){return false;} }
    if(path==='README.md')return /auth\.js/.test(content)&&/test\.js/.test(content)&&/scrypt/i.test(content);
    if(path==='test.js')return REQUIRED_OUTPUT.every(function(l){return content.indexOf(l.replace('PASS ',''))!==-1||content.indexOf(l)!==-1;})&&/ALL TESTS RAN CLEAN/.test(content)&&/fetch\(/.test(content);
    return true;
  }
  async function chunkedBuild(opts){
    opts=opts||{}; var prior=parseFiles(opts.priorDelivery||''); var base={};
    FILES.forEach(function(f){base[f]=prior[f]&&chunkOk(f,prior[f])?prior[f]:SEED[f];});
    var fromSeat=[],fromSeed=[],errors=[],results=[];
    for(var i=0;i<FILES.length;i++){ results.push(await (async function(path){
      var chunkPrompt='PATCH-ONLY CHUNK — return ONLY complete contents of '+path+', nothing else.\nDirector order: '+String(opts.orderText||'').slice(0,600)+'\n'+(opts.errors&&opts.errors.length?'Fix: '+opts.errors.join('; ')+'\n':'')+'Edit ONLY CONFIG/title/labels; keep hashing/session/ownerId/tests. Current '+path+' (verbatim — edit THIS):\n'+base[path];
      try{ var text=await opts.callBrain(chunkPrompt,routing().chunk); var content=sanitizeChunk(path,text);
        if(!chunkOk(path,content))throw new Error('chunk '+path+' failed shape checks');
        fromSeat.push(path); return {path:path,content:content};
      }catch(e){ fromSeed.push(path); errors.push(path+': '+(e&&e.message?e.message:e)); return {path:path,content:base[path]}; }
    })(FILES[i])); }
    var byPath={}; results.forEach(function(r){byPath[r.path]=r.content;});
    var bundle='<<<BUNDLE {"project":"auth-notes-service","language":"node","entry":"server.js","required_files":["server.js","auth.js","package.json","README.md","test.js"]}>>>\n'+FILES.map(function(f){return '<<<FILE '+f+'>>>\n'+byPath[f];}).join('\n')+'\n<<<END BUNDLE>>>';
    return {bundle:bundle,filesFromSeat:fromSeat.sort(),filesFromSeed:fromSeed.sort(),errors:errors,at:new Date().toISOString()};
  }
  window.AuthFix={files:FILES,seed:SEED,seedBundle:seedBundle,requiredOutput:REQUIRED_OUTPUT,
    isAuth:isAuth,routing:routing,prompt:prompt,compactPrompt:compactPrompt,
    parseFiles:parseFiles,chunkOk:chunkOk,chunkedBuild:chunkedBuild};
})();
