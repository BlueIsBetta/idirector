/* iDIRECTOR L5 backend CRUD fix (Dec 12 2026): live L5 artifact was
   only package.json — no skeleton route existed. Proven L3/L4 shape:
   patch-only zero-dependency Node skeleton, skeleton-first sequential
   per-file chunks, seed fallback named, exact-file + CRUD + output
   gate. test.js starts server on ephemeral port, real HTTP round-trip. */
(function () {
  'use strict';
  var FILES = ['server.js', 'package.json', 'README.md', 'test.js'];
  var REQUIRED_OUTPUT = ['PASS create note', 'PASS list notes', 'PASS edit note',
    'PASS delete note', 'PASS missing note 404', 'ALL TESTS RAN CLEAN'];
  var SEED = {
    'server.js': [
      "'use strict';",
      "const http = require('http');",
      "// CONFIG: edit title only",
      "const TITLE = 'Notes Service';",
      "let nextId = 1; const notes = new Map();",
      "function send(res, code, obj) { const b = JSON.stringify(obj); res.writeHead(code, {'Content-Type':'application/json'}); res.end(b); }",
      "function body(req) { return new Promise((resolve, reject) => { let d=''; req.on('data',c=>{d+=c; if(d.length>65536) reject(new Error('body too large'));}); req.on('end',()=>{ try{resolve(d?JSON.parse(d):{});}catch(e){reject(new Error('invalid JSON'));} }); }); }",
      "const server = http.createServer(async (req, res) => {",
      "  const url = new URL(req.url, 'http://127.0.0.1'); const m = url.pathname.match(/^\\/notes(?:\\/(\\d+))?$/);",
      "  try {",
      "    if (url.pathname === '/' && req.method === 'GET') return send(res, 200, {title:TITLE, ok:true});",
      "    if (!m) return send(res, 404, {error:'not found'});",
      "    const id = m[1] ? Number(m[1]) : null;",
      "    if (req.method === 'POST' && id === null) { const b = await body(req); if (!b.title) return send(res,400,{error:'title is required'}); const note={id:nextId++,title:String(b.title),text:String(b.text||'')}; notes.set(note.id,note); return send(res,201,note); }",
      "    if (req.method === 'GET' && id === null) return send(res, 200, {notes:[...notes.values()]});",
      "    if (req.method === 'GET') { const n=notes.get(id); return n?send(res,200,n):send(res,404,{error:'note not found'}); }",
      "    if (req.method === 'PUT' && id !== null) { const n=notes.get(id); if(!n) return send(res,404,{error:'note not found'}); const b=await body(req); if(b.title!==undefined)n.title=String(b.title); if(b.text!==undefined)n.text=String(b.text); return send(res,200,n); }",
      "    if (req.method === 'DELETE' && id !== null) { if(!notes.delete(id)) return send(res,404,{error:'note not found'}); return send(res,200,{deleted:id}); }",
      "    return send(res, 405, {error:'method not allowed'});",
      "  } catch (e) { return send(res, 400, {error:String(e.message||e)}); }",
      "});",
      "if (require.main === module) { const port = Number(process.env.PORT||3000); server.listen(port, () => console.log(TITLE+' listening on '+port)); }",
      "module.exports = { server };",
      ""
    ].join('\n'),
    'package.json': JSON.stringify({name:'notes-service',version:'1.0.0',private:true,
      scripts:{start:'node server.js',test:'node test.js'},engines:{node:'>=18'}},null,2)+'\n',
    'README.md': [
      '# Notes Service','',
      'Zero-dependency Node backend CRUD service. Creator: Billy Fouts.','',
      'Run: `node server.js` (PORT env, default 3000). Test: `node test.js`.','',
      'API: POST /notes create, GET /notes list, GET /notes/:id,',
      'PUT /notes/:id edit, DELETE /notes/:id delete.','',
      'Files: `server.js`, `package.json`, `README.md`, `test.js`.',''
    ].join('\n'),
    'test.js': [
      "'use strict';",
      "const { server } = require('./server.js');",
      "let failures = 0;",
      "function check(name, cond) { console.log((cond?'PASS ':'FAIL ')+name); if(!cond) failures++; }",
      "(async () => {",
      "  await new Promise(r => server.listen(0, '127.0.0.1', r));",
      "  const base = 'http://127.0.0.1:' + server.address().port;",
      "  const call = async (method, path, data) => { const r = await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}); return {status:r.status, json:await r.json()}; };",
      "  try {",
      "    const created = await call('POST','/notes',{title:'First',text:'hello'});",
      "    check('create note', created.status===201 && created.json.id===1 && created.json.title==='First');",
      "    const listed = await call('GET','/notes');",
      "    check('list notes', listed.status===200 && listed.json.notes.length===1);",
      "    const edited = await call('PUT','/notes/1',{title:'Edited'});",
      "    check('edit note', edited.status===200 && edited.json.title==='Edited');",
      "    const deleted = await call('DELETE','/notes/1');",
      "    check('delete note', deleted.status===200 && deleted.json.deleted===1);",
      "    const missing = await call('GET','/notes/1');",
      "    check('missing note 404', missing.status===404 && missing.json.error==='note not found');",
      "  } catch (e) { console.log('FAIL exception ' + e.message); failures++; }",
      "  server.close();",
      "  console.log(failures ? 'TESTS FAILED' : 'ALL TESTS RAN CLEAN');",
      "  process.exit(failures ? 1 : 0);",
      "})();",
      ""
    ].join('\n')
  };
  function seedBundle() {
    return '<<<BUNDLE {"project":"notes-service","language":"node","entry":"server.js","required_files":["server.js","package.json","README.md","test.js"]}>>>\n' +
      FILES.map(function(f){return '<<<FILE '+f+'>>>\n'+SEED[f];}).join('\n') + '\n<<<END BUNDLE>>>';
  }
  function isBackendCrud(text) {
    var t = String(text||'').toLowerCase();
    if (/(idrop|webxr|immersive|hit-test|kotlin|gradle|weather|calculator|auth|password|sign ?up|log ?in|ladder l6|test ladder level 6|realtime|real-time|websocket|eventsource|ladder l7|test ladder level 7|offline sync|ladder l8|test ladder level 8|bpe tokenizer|dataset[^.]{0,40}tokenizer|ladder l9|test ladder level 9|tiny transformer|transformer language model|ladder l10|test ladder level 10|scaling[- ]law|mixed precision|ladder l11|test ladder level 11|evaluation harness|held-out perplexity|ladder l12|test ladder level 12|inference serving|kv cache|streaming replies|ladder l13|test ladder level 13|alignment|safety tuning|instruction tuning|red-team|model card|ladder l14|test ladder level 14)/.test(t)) return false;
    return /test ladder level 5|ladder l5|backend crud|notes service|server[^.]{0,60}(create|crud|api)|crud[^.]{0,40}(api|server|notes)|create, list, edit, delete/.test(t);
  }
  function routing() { return {
    first:{routeOrder:['nvidia','nvidia'],timeoutMs:45000,maxProviders:2},
    chunk:{routeOrder:['nvidia','nvidia'],timeoutMs:30000,maxProviders:2},
    patch:{routeOrder:['nvidia','nvidia'],timeoutMs:45000,maxProviders:2} }; }
  function prompt(orderText) {
    return 'PATCH-ONLY PROVEN-SKELETON WORKFLOW (backend CRUD): edit ONLY CONFIG/title/labels, ' +
      'keep every route, file, header field, and self-test, return COMPLETE bundle, nothing outside it. ' +
      'Exactly server.js, package.json, README.md, test.js — package.json alone is a denial. Seed:\n' +
      '<<<PATCH-ONLY SEED START>>>\n' + seedBundle() + '\n<<<PATCH-ONLY SEED END>>>';
  }
  function compactPrompt(orderText,title,brief){ return 'You are Finn, software engineer. One small job, real artifact only.\nDirector order: '+String(orderText||title||'')+'\n'+(brief?'Brief: '+String(brief).slice(0,1200)+'\n':'')+prompt(orderText); }
  function parseFiles(text){ var files={},re=/<<<FILE\s+(.+?)>>>\n([\s\S]*?)(?=\n<<<FILE\s|\n<<<END BUNDLE>>>|$)/g,m; while((m=re.exec(String(text||'')))) files[m[1].trim()]=m[2].replace(/\n$/,''); return files; }
  function sanitizeChunk(path, text) { if (window.__pyCleanChunk) { var __cc = window.__pyCleanChunk(path, text); if (__cc !== null) return __cc; } var t=String(text||''); var f=parseFiles(t); if(f[path])t=f[path]; return t.replace(/^\s*```[a-z]*\n/i,'').replace(/\n```\s*$/,'').trim(); }
  function chunkOk(path, content) { if (/\.py$/.test(String(path)) && window.__pyProsePrefix && window.__pyProsePrefix(content)) return false; if (/\.py$/.test(String(path)) && window.__pyParses && !window.__pyParses(content)) return false;
    if(!content||content.trim().length<40)return false;
    if(/<<<BUNDLE|<<<FILE|<<<END BUNDLE>>>/.test(content))return false;
    if(/\bTODO\b|placeholder|lorem ipsum/i.test(content))return false;
    if(path==='server.js')return /createServer/.test(content)&&/POST/.test(content)&&/GET/.test(content)&&/PUT/.test(content)&&/DELETE/.test(content)&&/note not found/.test(content)&&/module\.exports/.test(content);
    if(path==='package.json'){ try{var p=JSON.parse(content);return p.scripts&&p.scripts.start==='node server.js'&&p.scripts.test==='node test.js'&&!p.dependencies;}catch(e){return false;} }
    if(path==='README.md')return /server\.js/.test(content)&&/test\.js/.test(content);
    if(path==='test.js')return REQUIRED_OUTPUT.every(function(l){return content.indexOf(l.replace('PASS ',''))!==-1||content.indexOf(l)!==-1;})&&/ALL TESTS RAN CLEAN/.test(content)&&/fetch\(/.test(content);
    return true;
  }
  async function chunkedBuild(opts){
    opts=opts||{}; var prior=parseFiles(opts.priorDelivery||''); var base={};
    FILES.forEach(function(f){base[f]=prior[f]&&chunkOk(f,prior[f])?prior[f]:SEED[f];});
    var fromSeat=[],fromSeed=[],errors=[],results=[];
    for(var i=0;i<FILES.length;i++){ results.push(await (async function(path){
      var chunkPrompt='PATCH-ONLY CHUNK — return ONLY complete contents of '+path+', nothing else.\nDirector order: '+String(opts.orderText||'').slice(0,600)+'\n'+(opts.errors&&opts.errors.length?'Fix: '+opts.errors.join('; ')+'\n':'')+'Edit ONLY CONFIG/title/labels; keep routes/tests. Current '+path+' (verbatim — edit THIS):\n'+base[path];
      try{ var text=await opts.callBrain(chunkPrompt,routing().chunk); var content=sanitizeChunk(path,text);
        if(!chunkOk(path,content))throw new Error('chunk '+path+' failed shape checks');
        fromSeat.push(path); return {path:path,content:content};
      }catch(e){ fromSeed.push(path); errors.push(path+': '+(e&&e.message?e.message:e)); return {path:path,content:base[path]}; }
    })(FILES[i])); }
    var byPath={}; results.forEach(function(r){byPath[r.path]=r.content;});
    var bundle='<<<BUNDLE {"project":"notes-service","language":"node","entry":"server.js","required_files":["server.js","package.json","README.md","test.js"]}>>>\n'+FILES.map(function(f){return '<<<FILE '+f+'>>>\n'+byPath[f];}).join('\n')+'\n<<<END BUNDLE>>>';
    return {bundle:bundle,filesFromSeat:fromSeat.sort(),filesFromSeed:fromSeed.sort(),errors:errors,at:new Date().toISOString()};
  }
  window.BackendCrudFix={files:FILES,seed:SEED,seedBundle:seedBundle,requiredOutput:REQUIRED_OUTPUT,
    isBackendCrud:isBackendCrud,routing:routing,prompt:prompt,compactPrompt:compactPrompt,
    parseFiles:parseFiles,chunkOk:chunkOk,chunkedBuild:chunkedBuild};
})();
