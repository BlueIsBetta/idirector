// iDIRECTOR free execution workspace Worker v2 (msg063 honest wiring).
// NO container, NO paid plan, NO R2. Pages panel -> Worker Free -> D1 Free.
// Supabase Free is the generated-app Postgres/Auth target; this Worker verifies
// Supabase JWTs (HS256 via SUPABASE_JWT_SECRET, or RS256/ES256 via SUPABASE_URL
// JWKS) when configured and NEVER fakes Supabase state in /health.
// Honest limits: no arbitrary Linux shell / npm / long dev server. Allowlisted
// tasks only: intent, generate, preview (stored bytes), records, seal, approve
// (digest-bound), reject, deliver (ZIP of stored bytes, never rebuilds), logs.
const KINDS = [
 {kind:'garage-ledger',title:'Garage Ledger',theme:'theme-garage',layout:'fx-layout--dashboard',
  test:s=>/\b(vehicle|car|truck|garage)\b/i.test(s)&&/\b(fuel|maintenance|service|repair)\b/i.test(s)&&/\b(odometer|mpg|gallons|mileage)\b/i.test(s)&&!/\b(book|booking|reserve|appointment)\b/i.test(s),
  entities:[{name:'ServiceEntry',fields:[{name:'vehicle',type:'text'},{name:'date',type:'date'},{name:'type',type:'text'},{name:'odometer',type:'number'},{name:'gallons',type:'number'},{name:'cost',type:'number'},{name:'notes',type:'text'}]}]},
 {kind:'lantern-catch',title:'Lantern Catch',theme:'theme-lantern',layout:'fx-layout--stage',
  test:s=>/\blanterns?\b/i.test(s)&&/\b(catch\w*|basket|collect\w*|fall\w*|storm|canvas|game|scor\w*|lives|glow\w*|orbs?|slide|night)\b/i.test(s),
  entities:[{name:'Score',fields:[{name:'player',type:'text'},{name:'score',type:'number'},{name:'level',type:'number'}]}]},
 {kind:'trailhead-booking',title:'Trailhead Gear Booking',theme:'theme-trailhead',layout:'fx-layout--catalog',
  test:s=>((/\btrailhead\b/i.test(s)&&/\b(gear|equipment|book\w*|reserv\w*|rent\w*|tents?|backpacks?|stoves?|camping|hiking|outdoor)\b/i.test(s))||(/\b(gear|equipment|tents?|backpacks?|stoves?|camping|hiking|outdoor)\b/i.test(s)&&/\b(book\w*|reserv\w*|rent\w*)\b/i.test(s))),
  entities:[{name:'Booking',fields:[{name:'gear',type:'text'},{name:'date',type:'date'},{name:'quantity',type:'number'},{name:'status',type:'text'}]}]},
 {kind:'snake-game',title:'Snake',theme:'theme-arcade',layout:'fx-layout--stage',
  test:s=>/\bsnake\b/i.test(s)&&(/\b(game|play\w*|canvas|scor\w*|eat\w*|grow\w*|grid|classic|arcade|apple|nokia|arrow|touch|controls?|yourself|longer)\b/i.test(s)||/^\s*(build|make|create)?\s*(me\s+)?(a\s+|the\s+)?snake(\s+game)?(\s+please)?\s*[.!]?\s*$/i.test(s))&&!/\b(identify|identification|species|venom|pet|feeding|terrarium|beans?)\b/i.test(s),
  entities:[{name:'Score',fields:[{name:'player',type:'text'},{name:'score',type:'number'},{name:'length',type:'number'}]}]},
 {kind:'haircut-booking',title:'Haircut Booking',theme:'theme-salon',layout:'fx-layout--appointment',
  test:s=>/\b(haircut|barber|salon|stylist)\b/i.test(s)&&/\b(book|booking|appointment|reserve|schedule)\b/i.test(s)&&/\b(time|slot|date|service|chair)\b/i.test(s),
  entities:[{name:'Appointment',fields:[{name:'client',type:'text'},{name:'service',type:'text'},{name:'stylist',type:'text'},{name:'date',type:'date'},{name:'time',type:'text'},{name:'status',type:'text'}]}]},
 {kind:'recipe-box',title:'Recipe Box',theme:'theme-kitchen',layout:'fx-layout--catalog',
  test:s=>/\b(recipes?|cookbook|recipe box)\b/i.test(s)&&/\b(ingredients?|cook|bake|meal|dish|kitchen|save|collect|organize|search)\b/i.test(s)&&!/\b(inventory|stock|bakery)\b/i.test(s),
  entities:[{name:'Recipe',fields:[{name:'title',type:'text'},{name:'ingredients',type:'text'},{name:'steps',type:'text'},{name:'minutes',type:'number'},{name:'category',type:'text'}]}]},
 {kind:'habit-tracker',title:'Habit Tracker',theme:'theme-crud',layout:'fx-layout--dashboard',
  test:s=>/\bhabits?\b/i.test(s)&&/\b(track|tracker|daily|streak|check[- ]?in|routine|goal)\b/i.test(s),
  entities:[{name:'CheckIn',fields:[{name:'habit',type:'text'},{name:'date',type:'date'},{name:'done',type:'boolean'},{name:'note',type:'text'}]}]},
 {kind:'pantry-inventory',title:'Pantry Inventory',theme:'theme-kitchen',layout:'fx-layout--dashboard',
  test:s=>/\bpantry\b/i.test(s)&&/\b(inventory|stock|items?|food|grocer|expir|quantity|track)\b/i.test(s),
  entities:[{name:'PantryItem',fields:[{name:'name',type:'text'},{name:'quantity',type:'number'},{name:'unit',type:'text'},{name:'category',type:'text'},{name:'expiry',type:'date',optional:true},{name:'location',type:'text'}]}]},
 {kind:'bakery-inventory',title:'Bakery Inventory',theme:'theme-kitchen',layout:'fx-layout--dashboard',
  test:s=>/\bbakery\b/i.test(s)&&/\b(inventory|stock|ingredients?|flour|orders?)\b/i.test(s),
  entities:[{name:'Ingredient',fields:[{name:'name',type:'text'},{name:'quantity',type:'number'},{name:'unit',type:'text'},{name:'reorderAt',type:'number'}]}]},
];

function plainGenericIntent(order){
 const s=String(order||'');
 if(!/\b(build|create|make|track|save|record|log|manage|organize|list|app|rota|tracker)\b/i.test(s))return null;
 if(/\b(identify|what is|how do|explain|landing page|website)\b/i.test(s))return null;
 let seg=null;
 const pats=[/\bwith fields?\s*[:\-]?\s*([^.;]+)/i,/\bfields?\s*[:\-]\s*([^.;]+)/i,/\beach (?:one )?(?:with|has)\s+([^.;]+)/i,/\bwith\s+([a-z][a-z ]{1,30}(?:,\s*[a-z][a-z ]{1,30})+(?:,?\s+and\s+[a-z][a-z ]{1,30})?)/i,/\btrack(?:ing)?\b[^:.;]*:\s*([^.;]+)/i,/[\u2014\-]\s*([a-z][a-z ]{0,20}(?:,\s*[a-z][a-z ]{0,20}){1,11})\s*(?:\u2014|-|\band\b|\.|;|$)/i,/:\s*([a-z][a-z ]{0,30}(?:,\s*[a-z][a-z ]{0,30}){1,11})/i];
 for(const p of pats){const m=p.exec(s);if(m){seg=m[1];break;}}
 if(!seg){ if(/\b(rota|shift)\b/i.test(s)&&/\b(app|who|schedule|volunteer|team)\b/i.test(s))seg='person, shift, date'; else return null; }
 seg=seg.replace(/\s+(and )?(search|filter|edit|delete|add|save|persist\w*|validation|totals?|dashboard|flag|show|who is)\b.*$/i,'');
 const raw=seg.split(/\s*,\s*|\s+and\s+/i).map(x=>x.trim()).filter(Boolean);
 if(raw.length<2||raw.length>12)return null;
 const fields=[];const seen=new Set();
 for(let item of raw){
  item=item.replace(/^(and|or)\s+/i,'').replace(/^(a|an|the|its|their)\s+/i,'').replace(/\b(field|column)s?\b/gi,'').trim();
  item=item.replace(/^(who is on which|who|which)\s+/i,''); if(!/^[a-z][a-z ]{0,30}$/i.test(item))return null;
  const words=item.toLowerCase().split(/\s+/).filter(x=>!['of','for','optional'].includes(x));
  if(!words.length||words.length>3)return null;
  let name=words[0]+words.slice(1).map(x=>x[0].toUpperCase()+x.slice(1)).join('');
  if(name==='status')name='statusLabel'; if(name==='sample')name='sampleLabel';
  if(seen.has(name))continue; seen.add(name);
  let type='text';
  if(/\b(date|day|expiry|expires|due|when)\b/.test(item.toLowerCase()))type='date';
  else if(/\b(email)\b/.test(item.toLowerCase()))type='email';
  else if(/\b(done|complete|completed|retired|active|checked|favorite|favourite|yes|no|boolean)\b/.test(item.toLowerCase()))type='boolean';
  else if(/\b(number|quantity|qty|amount|count|weight|price|cost|total|score|minutes|hours|age|size|length|rating|level|odometer|gallons|ph|ammonia|nitrite|nitrate|year|temperature|temp)\b/.test(item.toLowerCase()))type='number';
  fields.push({name,type,...(/\boptional\b/.test(item.toLowerCase())?{optional:true}:{})});
 }
 if(fields.length<2)return null;
 let title=null,custom=false;
 const cm=/call(?:ed)? it ["']?([A-Za-z0-9][A-Za-z0-9 _-]{1,40}?)(?:["']|\s+with\b|\s*:|[.;]|$)/i.exec(s);
 const tm=cm||/["“]([A-Z][A-Za-z0-9 '&-]{2,44})["”]/.exec(s)||/\b(?:track|log|record|save|manage)\s+(?:my\s+|the\s+|our\s+)?([a-z][a-z ]{1,34}?)(?:\s+with\b|\s+on\b|\s+in\b|\s+at\b|\s*:|\s+\u2014|\s+-\s|[.;]|$)/i.exec(s)||/\b(shift rota|volunteer rota)\b/i.exec(s)||/\b(?:build|create|make)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?([A-Za-z][A-Za-z0-9 ]{1,40}?)\s+(?:app|tracker|list)\b/i.exec(s)||/\b(volunteer rota|shift rota|rota)\b/i.exec(s);
 if(tm){title=tm[1].trim().replace(/\s+/g,' ');custom=!!cm;}
 if((!title||/^(a|an|the|app|tracker|records)$/i.test(title))&&/\b(shift rota|volunteer rota)\b/i.test(s))title=/volunteer/i.test(s)?'Volunteer Rota':'Shift Rota';
 if(!title||/^(a|an|the|app|tracker)$/i.test(title))title='My Records';
 title=title.replace(/\b\w/g,c=>c.toUpperCase());
 if(!custom&&!/\b(app|tracker|list|box|ledger|inventory|log|rota)\b/i.test(title))title+=' Tracker';
 const entity=title.replace(/\b(Tracker|App|List)\b/gi,'').trim().replace(/s$/,'').replace(/[^A-Za-z0-9 ]/g,'').split(/\s+/).map(x=>x[0].toUpperCase()+x.slice(1)).join('')||'Record';
 return{ok:true,kind:'generic-crud',title:title.slice(0,60),theme:'theme-crud',layout:'fx-layout--dashboard',entities:[{name:entity.slice(0,41),fields}],auth:false,derived:'plain-words-fields',derivedLogic:/\b(flag|out of range|overdue|total|average|summary|low stock)\b/i.test(s)};
}
export function parseIntent(order){
 if(typeof order==='string'&&order.trim().startsWith('{')){
  try{order=JSON.parse(order);}catch(e){return{ok:false,error:'CLARIFY_INTENT',detail:'Structured spec JSON invalid: '+e.message};}
 }
 if(order&&typeof order==='object'){
  const ALIAS={string:'text',str:'text',integer:'number',int:'number',float:'number',decimal:'number',bool:'boolean',datetime:'date'};
  // Documented structured CRUD spec (also shown in the workspace panel):
  // {"title":"My App","entities":[{"name":"Item","fields":[{"name":"name","type":"text"}]}]}
  // Accepted aliases: title|name|app; entities[] | entity{} | fields[] at top
  // level; field "name:type" strings; fields as {name:type} map; optional:true.
  order.title=order.title||order.name||order.app;
  if(!Array.isArray(order.entities)){
   if(order.entity&&typeof order.entity==='object')order.entities=[order.entity];
   else if(order.fields)order.entities=[{name:order.entityName||'Record',fields:order.fields}];
  }
  if(Array.isArray(order.entities))for(const e of order.entities){
   if(e&&e.fields&&!Array.isArray(e.fields)&&typeof e.fields==='object')
    e.fields=Object.entries(e.fields).map(([name,type])=>({name,type:String(type)}));
   if(e&&Array.isArray(e.fields))e.fields=e.fields.map(f=>{
    if(typeof f==='string'){const [nm0,tp]=f.split(':');const clean=nm0.replace(/[^a-zA-Z0-9_]/g,'').replace(/^and(?=[A-Z])/,'').replace(/^pH$/,'ph');
     return{name:clean.charAt(0).toLowerCase()+clean.slice(1),type:ALIAS[String(tp||'text').trim().toLowerCase()]||String(tp||'text').trim().toLowerCase()};}
    if(!f)return f;let nm=String(f.name||'').replace(/[^a-zA-Z0-9_]/g,'');nm=nm.replace(/^and(?=[A-Z])/,'').replace(/^pH$/,'ph');
    return{name:nm.charAt(0).toLowerCase()+nm.slice(1),type:ALIAS[String(f.type||'text').toLowerCase()]||String(f.type||'text').toLowerCase(),...(f.optional?{optional:true}:{})};
   });
  }
  if(!String(order.title||'').trim()||!Array.isArray(order.entities)||!order.entities.length)return{ok:false,error:'CLARIFY_INTENT',detail:'Structured spec requires title + entities, e.g. {"title":"My App","entities":[{"name":"Item","fields":[{"name":"name","type":"text"},{"name":"quantity","type":"number"}]}]}. Types: text, number, date, boolean, email.'};
  const types=['text','number','date','boolean','email'];
  for(const e of order.entities){
   if(!e||!/^[A-Za-z][A-Za-z0-9 _-]{0,40}$/.test(e.name||'')||!Array.isArray(e.fields)||!e.fields.length||e.fields.length>12)
    return{ok:false,error:'CLARIFY_INTENT',detail:'Entity invalid: '+(e&&e.name)};
   const seen=new Set();
   for(const f of e.fields){
    if(!f||!/^[a-z][a-zA-Z0-9_]{0,30}$/.test(f.name||'')||!types.includes(f.type))
     return{ok:false,error:'CLARIFY_INTENT',detail:'Field invalid in '+e.name+': '+(f&&f.name)+' (types: text, number, date, boolean, email)'};
    if(seen.has(f.name))return{ok:false,error:'CLARIFY_INTENT',detail:'Duplicate field name: '+f.name};
    if(f.name==='sample'||f.name==='status')return{ok:false,error:'CLARIFY_INTENT',detail:'Field name reserved: '+f.name+' — rename it (e.g. '+f.name+'Label)'};
    seen.add(f.name);
   }
  }
  if(order.entities.length>1)return{ok:false,error:'CLARIFY_INTENT',detail:'Multi-entity generic UI not built yet; refusing to silently drop entities. Submit one entity per app.'};
  if(order.auth)return{ok:false,error:'CLARIFY_INTENT',detail:'Generic auth UI not built yet; Supabase Auth wiring pending. Refusing to fake sign-in.'};
  return{ok:true,kind:'generic-crud',title:String(order.title).slice(0,60),theme:'theme-crud',layout:'fx-layout--dashboard',entities:order.entities,auth:false};
 }
 if(typeof order!=='string'||order.trim().length<8)return{ok:false,error:'UNSUPPORTED_INTENT',detail:'Order too short to derive entities/actions.'};
 if(/\b(teleport|time travel|mind read|levitat)/i.test(order))return{ok:false,error:'CAPABILITY_FAIL',detail:'No physical integration exists for this order. Explicit capability FAIL; no substitute app generated.'};
 const NEG={recipe:'recipe-box',habit:'habit-tracker',garage:'garage-ledger',ledger:'garage-ledger',snake:'snake-game',lantern:'lantern-catch',haircut:'haircut-booking',bakery:'bakery-inventory'};
 const negKinds=new Set([...order.matchAll(/\b(?:not|no|never|isn't|is not|don't|do not)\b[^.,;]{0,30}?\b(recipe|habit|garage|ledger|snake|lantern|haircut|bakery)\b/gi)].map(m=>NEG[m[1].toLowerCase()]));
 for(const m of order.matchAll(/\b(recipe|habit|garage|ledger|snake|lantern|haircut|bakery)\b[^.,;]{0,30}?\b(?:is not|isn't|not) what (?:i|we) (?:want|need|asked)/gi))negKinds.add(NEG[m[1].toLowerCase()]);
 let hits=KINDS.filter(k=>k.test(order));
 if(negKinds.size){const kept=hits.filter(k=>!negKinds.has(k.kind));
  if(kept.length===1)hits=kept;
  else if(hits.length){const gen=plainGenericIntent(order);if(gen)return gen;return{ok:false,error:'CLARIFY_INTENT',detail:'That says what not to build without naming the alternative clearly. Name the app and its fields, for example: build a shift rota app with person, shift and date.'};}}
 if(hits.length===1){const gen=plainGenericIntent(order);if(gen){const kindFields=new Set(hits[0].entities[0].fields.map(f=>f.name));const genFields=gen.entities[0].fields.map(f=>f.name);const bait=/\b(on|in|at) the (pantry|garage|kitchen|salon) (shelf|room|corner)\b/i.test(order);if(bait||genFields.filter(f=>!kindFields.has(f)).length>=3)return gen;}}
 if(hits.length!==1){const gen=hits.length?null:plainGenericIntent(order);if(gen)return gen;return{ok:false,error:hits.length?'CLARIFY_INTENT':'UNSUPPORTED_INTENT',detail:hits.length?'That could be more than one kind of app. Restate which one to build, with its fields.':'I could not tell what records this app should keep. Name the app and its fields plainly, for example: build a Fishing Lures tracker with name, color and weight. No substitute app was built.'};}
 const k=hits[0];
 const m=/call(?:ed)? it ["']?([A-Za-z0-9][A-Za-z0-9 _-]{1,40})["']?/i.exec(order);
 let title=m?m[1].trim():k.title;title=title.replace(/^(\w+)(?:\s+\1)+(?=\s|$)/i,'$1');return{ok:true,kind:k.kind,title,theme:k.theme,layout:k.layout,entities:k.entities};
}
// ---------- helpers ----------
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=new TextEncoder();
async function shaHex(data){const b=typeof data==='string'?enc.encode(data):data;const d=await crypto.subtle.digest('SHA-256',b);return[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('');}
const b64uToBytes=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const bin=atob(s);return Uint8Array.from(bin,c=>c.charCodeAt(0));};
const bytesToB64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const json=(o,s=200,extra={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','access-control-allow-origin':'https://getidirector.com','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS','access-control-expose-headers':'x-zip-sha256,x-manifest-digest,x-content-sha256','vary':'origin','x-content-type-options':'nosniff',...extra}});
// Preview iframe has no credential and makes no network calls (CSP connect-src
// 'none'); the parent panel calls this Worker. Only the production origin (and
// loopback test copies) get CORS echo. Opaque origin is never echoed.
function corsFor(req,extra={}){const o=req.headers.get('origin');
 if(o==='https://getidirector.com'||o==='https://www.getidirector.com')return{'access-control-allow-origin':o,...extra};
 if(o&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))return{'access-control-allow-origin':o,...extra};
 return extra;}
function originAllowed(req){const o=req.headers.get('origin');if(!o)return true;
 return o==='https://getidirector.com'||o==='https://www.getidirector.com'||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);}
function timingSafeEq(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
// ---------- auth: WORKSPACE_TOKEN (server secret) OR Supabase JWT ----------
const JWKS_CACHE=new Map();
async function loadJwks(url){
 const hit=JWKS_CACHE.get(url);
 if(hit&&hit.exp>Date.now())return hit.data;
 const r=await fetch(url);if(!r.ok)throw new Error('jwks fetch failed');
 const data=await r.json();
 JWKS_CACHE.set(url,{exp:Date.now()+10*60*1000,data});
 return data;
}
async function verifySupabaseJwt(token,env){
 const parts=token.split('.');if(parts.length!==3)return null;
 let header,payload;
 try{header=JSON.parse(new TextDecoder().decode(b64uToBytes(parts[0])));payload=JSON.parse(new TextDecoder().decode(b64uToBytes(parts[1])));}catch{return null;}
 const now=Math.floor(Date.now()/1000);
 if(!payload.sub||typeof payload.exp!=='number'||payload.exp<now)return null;
 if(payload.nbf!==undefined&&(typeof payload.nbf!=='number'||payload.nbf>now))return null;
 if(payload.aud!=='authenticated')return null;
 if(!env.SUPABASE_URL)return null; // fail closed: no any-project issuer acceptance
 if(payload.iss!==env.SUPABASE_URL.replace(/\/$/,'')+'/auth/v1')return null;
 if(!header.kid&&header.alg!=='HS256')return null;
 const signed=enc.encode(parts[0]+'.'+parts[1]);const sig=b64uToBytes(parts[2]);
 try{
  if(header.alg==='HS256'&&env.SUPABASE_JWT_SECRET){
   const key=await crypto.subtle.importKey('raw',enc.encode(env.SUPABASE_JWT_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
   if(await crypto.subtle.verify('HMAC',key,sig,signed))return{sub:payload.sub,email:payload.email||null,via:'supabase-jwt-hs256'};
   return null;
  }
  if(header.alg==='RS256'||header.alg==='ES256'){
   const jwks=await loadJwks(env.SUPABASE_URL.replace(/\/$/,'')+'/auth/v1/.well-known/jwks.json');
   const jwk=(jwks.keys||[]).find(k=>k.kid===header.kid);if(!jwk)return null;
   if(jwk.use&&jwk.use!=='sig')return null;
   if(jwk.alg&&jwk.alg!==header.alg)return null;
   if(header.alg==='RS256'&&jwk.kty!=='RSA')return null;
   if(header.alg==='ES256'&&(jwk.kty!=='EC'||jwk.crv!=='P-256'))return null;
   const alg=header.alg==='RS256'?{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}:{name:'ECDSA',namedCurve:'P-256'};
   const key=await crypto.subtle.importKey('jwk',jwk,alg,false,['verify']);
   const verifyAlg=header.alg==='RS256'?'RSASSA-PKCS1-v1_5':{name:'ECDSA',hash:'SHA-256'};
   if(await crypto.subtle.verify(verifyAlg,key,sig,signed))return{sub:payload.sub,email:payload.email||null,via:'supabase-jwt-jwks'};
  }
 }catch{return null;}
 return null;
}
async function principal(req,env){
 const h=req.headers.get('authorization')||'';
 if(!h.startsWith('Bearer '))return null;
 const token=h.slice(7);
 if(env.WORKSPACE_TOKEN&&timingSafeEq(token,env.WORKSPACE_TOKEN))return{sub:'workspace-token',via:'workspace-token'};
 if(token.split('.').length===3)return verifySupabaseJwt(token,env);
 return null;
}
// ---------- rate limit (D1 fixed window per IP+bucket) ----------
async function rateLimited(db,ip,bucket,limit){
 const win=Math.floor(Date.now()/60000);
 const row=await db.prepare('SELECT count FROM rate WHERE ip=? AND bucket=? AND win=?').bind(ip,bucket,win).first();
 const count=(row?row.count:0)+1;
 await db.prepare('INSERT INTO rate VALUES(?,?,?,?) ON CONFLICT(ip,bucket,win) DO UPDATE SET count=?').bind(ip,bucket,win,count,count).run();
 return count>limit;
}
// ---------- ZIP (stored, deterministic: fixed 1980 timestamp, sorted paths) ----------
const CRC_TABLE=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
export function crc32(bytes){let c=0xFFFFFFFF;for(const b of bytes)c=CRC_TABLE[(c^b)&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0;}
export function zipStored(files){ // files: [{path,content:string}] -> Uint8Array
 const chunks=[];const central=[];let offset=0;
 const u16=v=>new Uint8Array([v&255,(v>>8)&255]);
 const u32=v=>new Uint8Array([v&255,(v>>8)&255,(v>>16)&255,(v>>24)&255]);
 for(const f of[...files].sort((a,b)=>a.path<b.path?-1:1)){
  const name=enc.encode(f.path);const data=enc.encode(f.content);const crc=crc32(data);
  const local=[u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data];
  for(const c of local)chunks.push(c);
  central.push([u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]);
  offset+=local.reduce((n,c)=>n+c.length,0);
 }
 const cdStart=offset;let cdLen=0;
 for(const parts of central)for(const c of parts){chunks.push(c);cdLen+=c.length;}
 chunks.push(u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(cdLen),u32(cdStart),u16(0));
 const out=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let p=0;
 for(const c of chunks){out.set(c,p);p+=c.length;}
 return out;
}
export async function manifestOf(files){ // payload per-file sha256 + canonical digest (MANIFEST.json excluded, carries this digest)
 const entries=[];
 for(const f of[...files].filter(f=>f.path!=='MANIFEST.json').sort((a,b)=>a.path<b.path?-1:1))
  entries.push({path:f.path,bytes:enc.encode(f.content).length,sha256:await shaHex(f.content)});
 const digest=await shaHex(JSON.stringify(entries));
 return{entries,digest};
}

// Felix v2 visual system (061 generated-ui-v2.css, embedded verbatim; shipped as styles.css in every generated app, theme/layout class per kind).
const FELIX_V2_CSS=`/* Generated-app visual system v2. Embed whole file (or ship as styles.css);
   put ONE .theme-* class + ONE .fx-layout--* class on <body>/root.
   No external fonts/assets/network: system stacks + CSS art only, so
   offline/ZIP/APK identity is unaffected. Buyer-clean: no internal labels.
   DISTINCTNESS LAW: kind = layout primitive + material + type + motion,
   never the same shell recolored. See FELIX-VISUAL-V2.md composition map. */
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:clip}
img,svg,canvas,video{max-width:100%;display:block}
button,input,select,textarea{font:inherit}
:focus-visible{outline:3px solid var(--fx-focus);outline-offset:2px}
::selection{background:var(--fx-accent-solid);color:var(--fx-on-accent)}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}

/* ================= base shell ================= */
.fx-app{min-height:100dvh;background:var(--fx-bg);color:var(--fx-text);
  font-family:var(--fx-font);line-height:1.45;-webkit-font-smoothing:antialiased;
  padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
.fx-wrap{width:100%;max-width:560px;margin-inline:auto;padding:18px 16px 110px;min-width:0}
.fx-wrap--wide{max-width:760px}
.fx-eyebrow{font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--fx-accent-2);margin:0 0 8px}
.fx-title{font-family:var(--fx-font-display);font-size:clamp(30px,9vw,44px);line-height:.98;letter-spacing:-.02em;margin:0;overflow-wrap:anywhere}
.fx-sub{margin:10px 0 0;font-size:15px;color:var(--fx-hero-muted,var(--fx-muted));max-width:36ch}
.fx-muted{color:var(--fx-muted)} .fx-money{font-family:var(--fx-font-num);font-variant-numeric:tabular-nums;font-weight:850}
.fx-row{display:flex;gap:10px;align-items:center;min-width:0}.fx-row>*{min-width:0}
.fx-grow{flex:1 1 auto}.fx-end{margin-left:auto;text-align:right}
.fx-section{margin:26px 0 12px;display:flex;align-items:baseline;gap:10px;min-width:0}
.fx-section h2{margin:0;font-family:var(--fx-font-display);font-size:21px;line-height:1.15;overflow-wrap:anywhere}
.fx-section .fx-end{font-size:13px;font-weight:750;color:var(--fx-muted)}

/* app bar + bottom tab bar (app chrome, not a hero) */
.fx-appbar{position:sticky;top:0;z-index:25;display:flex;align-items:center;gap:12px;min-width:0;
  padding:12px 16px;padding-top:max(12px,env(safe-area-inset-top));
  background:var(--fx-bar);color:var(--fx-bar-text);backdrop-filter:blur(14px);
  border-bottom:1px solid var(--fx-border);box-shadow:0 10px 30px rgba(0,0,0,.18)}
.fx-appbar .fx-mark{flex:0 0 auto;width:40px;height:40px;border-radius:var(--fx-radius-mark);
  background:var(--fx-mark-art);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px rgba(0,0,0,.3)}
.fx-appbar b{font-family:var(--fx-font-display);font-size:18px;line-height:1.1;overflow-wrap:anywhere}
.fx-appbar small{display:block;font-size:12px;font-weight:700;color:var(--fx-bar-muted)}
.fx-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:25;display:flex;gap:4px;
  padding:8px 10px calc(8px + env(safe-area-inset-bottom));
  background:var(--fx-bar);border-top:1px solid var(--fx-border);backdrop-filter:blur(14px)}
.fx-tabbar button{flex:1;min-width:0;min-height:52px;border:0;cursor:pointer;background:transparent;
  color:var(--fx-bar-muted);font-size:12px;font-weight:800;border-radius:14px;padding:6px 2px}
.fx-tabbar button[aria-current="page"]{background:var(--fx-accent);color:var(--fx-on-accent);box-shadow:var(--fx-shadow-btn)}

/* hero variants: band (catalog), panel (dashboard), minimal (stage/appointment) */
.fx-hero{position:relative;overflow:hidden;isolation:isolate;background:var(--fx-hero);
  color:var(--fx-hero-text);border-radius:var(--fx-radius-hero);padding:26px 22px;box-shadow:var(--fx-shadow-hero)}
.fx-hero::after{content:"";position:absolute;inset:0;background:var(--fx-hero-art);pointer-events:none;z-index:-1}
.fx-hero--band{border-radius:0 0 var(--fx-radius-hero) var(--fx-radius-hero);padding:34px 22px 56px;margin:-18px -16px 0}
.fx-hero--compact{padding:18px 20px}
.fx-hero--compact .fx-title{font-size:clamp(24px,7vw,32px)}
.fx-overlap{margin-top:-38px;position:relative;z-index:2}

/* cards / lists / rows (material set per theme) */
.fx-card{min-width:0;background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);padding:18px;
  box-shadow:var(--fx-shadow);margin:12px 0;position:relative}
.fx-card h2,.fx-card h3{margin:0 0 6px;font-family:var(--fx-font-display);line-height:1.15;overflow-wrap:anywhere}
.fx-list{list-style:none;margin:0;padding:0;display:grid;gap:12px}.fx-list>li{min-width:0}
.fx-entry{display:flex;gap:12px;align-items:center;min-width:0;padding:14px 16px;
  background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);box-shadow:var(--fx-shadow)}
.fx-entry b{display:block;overflow-wrap:anywhere}.fx-entry small{color:var(--fx-muted);font-weight:650}
.fx-avatar{flex:0 0 auto;width:46px;height:46px;display:grid;place-items:center;border-radius:var(--fx-radius-mark);
  background:var(--fx-mark-art);color:var(--fx-on-accent);font-weight:900;font-size:17px;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 8px 16px rgba(0,0,0,.22)}
.fx-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;
  font-size:12px;font-weight:850;letter-spacing:.05em;text-transform:uppercase;
  background:var(--fx-badge-bg);color:var(--fx-badge-text);white-space:nowrap}
.fx-badge--out{background:var(--fx-badge-out-bg);color:var(--fx-badge-out-text)}
.fx-badge--ok{background:var(--fx-badge-ok-bg);color:var(--fx-badge-ok-text)}

/* numbers: stat tiles, gauge, bar chart, progress */
.fx-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}
.fx-stat{min-width:0;background:var(--fx-stat-bg,var(--fx-surface));color:var(--fx-stat-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);padding:14px 12px;box-shadow:var(--fx-shadow)}
.fx-stat b{display:block;font-family:var(--fx-font-num);font-size:22px;line-height:1.05;overflow-wrap:anywhere}
.fx-stat span{display:block;margin-top:5px;font-size:12px;font-weight:750;letter-spacing:.06em;
  color:var(--fx-stat-muted,var(--fx-muted))}
.fx-gauge{--value:0;position:relative;width:148px;height:148px;margin-inline:auto;border-radius:50%;
  background:conic-gradient(var(--fx-accent-solid) calc(var(--value)*1%),var(--fx-track) 0);
  box-shadow:var(--fx-shadow),inset 0 2px 10px rgba(0,0,0,.25)}
.fx-gauge::before{content:"";position:absolute;inset:14px;border-radius:50%;background:var(--fx-gauge-face);
  box-shadow:inset 0 3px 12px rgba(0,0,0,.3)}
.fx-gauge b{position:absolute;inset:0;display:grid;place-items:center;text-align:center;
  font-family:var(--fx-font-num);font-size:26px;color:var(--fx-gauge-text,var(--fx-text))}
.fx-gauge small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--fx-stat-muted,var(--fx-muted))}
.fx-chart{display:flex;align-items:flex-end;gap:8px;height:118px;padding-top:14px}
.fx-chart i{flex:1;min-width:0;height:calc(var(--h,20)*1%);min-height:6px;border-radius:8px 8px 3px 3px;
  background:linear-gradient(180deg,var(--fx-accent-solid),var(--fx-chart-deep,var(--fx-accent-solid)));
  box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 8px 16px rgba(0,0,0,.22);
  animation:fx-rise .7s cubic-bezier(.2,.9,.3,1.2) both}
.fx-chart-labels{display:flex;gap:8px;margin-top:7px;font-size:11px;font-weight:750;color:var(--fx-muted);text-align:center}
.fx-chart-labels span{flex:1;min-width:0;overflow-wrap:anywhere}
@keyframes fx-rise{from{transform:scaleY(.15);transform-origin:bottom;opacity:.4}}
.fx-progress{height:10px;border-radius:999px;background:var(--fx-track);overflow:hidden}
.fx-progress>i{display:block;height:100%;background:var(--fx-accent);border-radius:inherit;transition:width .5s ease}

/* actions */
.fx-btn{appearance:none;border:0;cursor:pointer;min-height:50px;padding:13px 20px;
  border-radius:var(--fx-radius-btn);background:var(--fx-accent);color:var(--fx-on-accent);
  font-weight:850;font-size:16px;box-shadow:var(--fx-shadow-btn);
  transition:transform .15s ease,filter .15s ease;touch-action:manipulation}
.fx-btn:hover{filter:brightness(1.06)} .fx-btn:active{transform:translateY(2px) scale(.99)}
.fx-btn:disabled{opacity:.55;cursor:not-allowed;box-shadow:none;transform:none}
.fx-btn--ghost{background:transparent;color:var(--fx-text);border:2px solid var(--fx-border);box-shadow:none}
.fx-btn--danger{background:var(--fx-danger);color:#fff}
.fx-btn--block{width:100%}
.fx-actionbar{position:fixed;left:0;right:0;bottom:0;z-index:26;display:flex;gap:10px;align-items:center;
  padding:12px 16px calc(12px + env(safe-area-inset-bottom));
  background:var(--fx-bar);border-top:1px solid var(--fx-border);backdrop-filter:blur(14px)}
.fx-actionbar .fx-btn{flex:1}.fx-actionbar .fx-total{min-width:0}
.fx-actionbar .fx-total small{display:block;font-size:11px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--fx-bar-muted)}
.fx-actionbar .fx-total b{font-family:var(--fx-font-num);font-size:21px;color:var(--fx-bar-text)}
.fx-chips{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 10px;scrollbar-width:none}
.fx-chips::-webkit-scrollbar{display:none}
.fx-chip{flex:0 0 auto;min-height:44px;padding:10px 16px;border-radius:999px;cursor:pointer;
  border:2px solid var(--fx-border);background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));font-weight:800}
.fx-chip[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);border-color:transparent;box-shadow:var(--fx-shadow-btn)}
.fx-segmented{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:4px;
  background:var(--fx-track);border-radius:var(--fx-radius-btn)}
.fx-segmented button{min-height:44px;border:0;border-radius:calc(var(--fx-radius-btn) - 4px);cursor:pointer;
  background:transparent;color:var(--fx-muted);font-weight:800;padding:8px 4px;overflow-wrap:anywhere}
.fx-segmented button[aria-pressed="true"]{background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));box-shadow:var(--fx-shadow)}
.fx-stepper{display:inline-flex;align-items:center;gap:2px;border:2px solid var(--fx-border);
  border-radius:999px;background:var(--fx-input);padding:3px}
.fx-stepper button{width:42px;height:42px;border:0;border-radius:50%;cursor:pointer;
  background:var(--fx-accent);color:var(--fx-on-accent);font-size:20px;font-weight:900;line-height:1}
.fx-stepper button:disabled{opacity:.45}
.fx-stepper output{min-width:34px;text-align:center;font-family:var(--fx-font-num);font-weight:850;color:var(--fx-card-text,var(--fx-text))}

/* forms */
.fx-field{display:block;margin:14px 0;min-width:0}
.fx-field>span{display:block;font-size:13px;font-weight:800;letter-spacing:.04em;margin-bottom:7px}
.fx-input{width:100%;min-width:0;min-height:52px;padding:13px 15px;font-size:16px;
  color:var(--fx-input-text,var(--fx-text));background:var(--fx-input);
  border:2px solid var(--fx-border);border-radius:var(--fx-radius-input)}
textarea.fx-input{min-height:84px;resize:vertical}
.fx-input::placeholder{color:var(--fx-muted)}
.fx-input[aria-invalid="true"]{border-color:var(--fx-danger)}
.fx-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
.fx-error{color:var(--fx-danger);font-size:14px;font-weight:750;margin:7px 0 0}
.fx-search{position:relative}.fx-search .fx-input{padding-left:44px;border-radius:999px}
.fx-search::before{content:"";position:absolute;left:17px;top:50%;width:15px;height:15px;margin-top:-9px;
  border:3px solid var(--fx-muted);border-radius:50%;pointer-events:none}
.fx-search::after{content:"";position:absolute;left:31px;top:50%;width:9px;height:3px;margin-top:5px;
  background:var(--fx-muted);transform:rotate(45deg);border-radius:2px;pointer-events:none}

/* states: empty / loading / toast / sheet */
.fx-empty{text-align:center;padding:38px 22px;border:2px dashed var(--fx-border);
  border-radius:var(--fx-radius);background:var(--fx-surface);color:var(--fx-muted)}
.fx-empty b{display:block;color:var(--fx-card-text,var(--fx-text));font-family:var(--fx-font-display);font-size:21px;margin-bottom:6px}
.fx-empty .fx-art{width:76px;height:76px;margin:0 auto 14px;border-radius:var(--fx-radius-mark);background:var(--fx-mark-art);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 14px 28px rgba(0,0,0,.25)}
.fx-skeleton{min-height:96px;border-radius:var(--fx-radius);
  background:linear-gradient(100deg,var(--fx-surface) 40%,var(--fx-border) 50%,var(--fx-surface) 60%);
  background-size:200% 100%;animation:fx-shimmer 1.2s infinite}
@keyframes fx-shimmer{to{background-position:-200% 0}}
.fx-toast{position:fixed;left:16px;right:16px;bottom:calc(88px + env(safe-area-inset-bottom));z-index:40;
  max-width:528px;margin-inline:auto;padding:15px 18px;border-radius:var(--fx-radius);
  background:var(--fx-toast-bg);color:var(--fx-toast-text);font-weight:750;box-shadow:var(--fx-shadow-hero);
  animation:fx-pop .35s cubic-bezier(.2,.9,.3,1.3) both}
@keyframes fx-pop{from{transform:translateY(16px) scale(.97);opacity:0}}
.fx-sheet{border-radius:28px 28px var(--fx-radius) var(--fx-radius)}
.fx-sheet::before{content:"";display:block;width:46px;height:5px;border-radius:99px;
  background:var(--fx-border);margin:-6px auto 14px}
.fx-reveal{animation:fx-reveal .55s cubic-bezier(.2,.8,.3,1) both}
.fx-reveal:nth-child(2){animation-delay:.06s}.fx-reveal:nth-child(3){animation-delay:.12s}
.fx-reveal:nth-child(4){animation-delay:.18s}.fx-reveal:nth-child(5){animation-delay:.24s}
@keyframes fx-reveal{from{transform:translateY(14px);opacity:0}}

/* ================= LAYOUT PRIMITIVES (the anti-recolor layer) =================
   Each kind composes DIFFERENT primitives. Same primitive + new hue = FAIL. */

/* dashboard: appbar, gauge cluster first, chart, entry rows; form in sheet */
.fx-layout--dashboard .fx-cluster{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  gap:12px;align-items:stretch;margin:14px 0}
.fx-layout--dashboard .fx-cluster .fx-card{margin:0;display:grid;place-items:center;text-align:center}
.fx-layout--dashboard .fx-cluster .fx-stats{grid-template-columns:minmax(0,1fr);margin:0}
.fx-layout--dashboard .fx-gauge{width:min(148px,38vw);height:min(148px,38vw)}

/* stage: game surface IS the first screen; HUD floats over it; dock below */
.fx-stage{position:relative;overflow:hidden;isolation:isolate;border-radius:var(--fx-radius-hero);
  border:1px solid var(--fx-border);background:var(--fx-stage-art);box-shadow:var(--fx-shadow-hero)}
.fx-stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.fx-layout--stage .fx-stage{min-height:min(62dvh,560px)}
.fx-layout--stage .fx-wrap{padding-top:12px}
.fx-hud{position:absolute;top:12px;left:12px;right:12px;z-index:3;display:flex;gap:8px;pointer-events:none}
.fx-hud .fx-stat{flex:1;text-align:center;padding:9px 4px;background:var(--fx-hud-bg);
  color:var(--fx-hud-text);border-color:transparent;backdrop-filter:blur(8px)}
.fx-hud .fx-stat b{font-size:19px}.fx-hud .fx-stat span{color:var(--fx-hud-muted)}
.fx-stage-overlay{position:absolute;inset:0;z-index:4;display:grid;place-items:center;text-align:center;
  padding:24px;background:var(--fx-overlay);color:var(--fx-hud-text)}
.fx-stage-overlay h2{font-family:var(--fx-font-display);font-size:34px;margin:0 0 8px;overflow-wrap:anywhere}
.fx-dock{display:flex;gap:10px;margin-top:14px}.fx-dock .fx-btn{flex:1;min-width:0}
/* arcade square board + D-pad (snake / grid games) */
.fx-layout--arcade .fx-stage{aspect-ratio:1/1;min-height:0;width:min(100%,62dvh);margin-inline:auto}
.fx-dpad{display:grid;grid-template-columns:repeat(3,64px);grid-template-rows:repeat(3,56px);
  gap:6px;justify-content:center;margin:16px auto 4px}
.fx-dpad button{border:0;border-radius:16px;cursor:pointer;font-size:20px;font-weight:900;
  background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));box-shadow:var(--fx-shadow);
  touch-action:manipulation}
.fx-dpad button:active{background:var(--fx-accent);color:var(--fx-on-accent)}
.fx-dpad .fx-up{grid-area:1/2}.fx-dpad .fx-left{grid-area:2/1}
.fx-dpad .fx-right{grid-area:2/3}.fx-dpad .fx-down{grid-area:3/2}

/* catalog-booking: hero band, overlap sheet, art-tile cards, date strip */
.fx-catalog{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.fx-item{min-width:0;background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);overflow:hidden;box-shadow:var(--fx-shadow)}
.fx-item .fx-art{height:104px;background:var(--fx-art-1);position:relative}
.fx-item:nth-child(3n+2) .fx-art{background:var(--fx-art-2)}
.fx-item:nth-child(3n) .fx-art{background:var(--fx-art-3)}
.fx-item .fx-art .fx-badge{position:absolute;top:10px;left:10px}
.fx-item .fx-body{padding:14px}.fx-item h3{margin:0 0 4px;font-family:var(--fx-font-display);overflow-wrap:anywhere}
.fx-item .fx-price{font-family:var(--fx-font-num);font-weight:900;font-size:18px}
.fx-item .fx-price small{font-size:12px;color:var(--fx-muted);font-weight:700}
.fx-datestrip{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 10px;scrollbar-width:none}
.fx-datestrip::-webkit-scrollbar{display:none}
.fx-date{flex:0 0 auto;width:58px;min-height:66px;border-radius:16px;cursor:pointer;text-align:center;
  border:2px solid var(--fx-border);background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));padding:8px 2px}
.fx-date small{display:block;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--fx-muted)}
.fx-date b{font-family:var(--fx-font-num);font-size:19px}
.fx-date[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);border-color:transparent;box-shadow:var(--fx-shadow-btn)}
.fx-date[aria-pressed="true"] small{color:var(--fx-on-accent)}
.fx-date:disabled{opacity:.42;cursor:not-allowed;text-decoration:line-through}

/* appointment: arch hero, service rows, 7-col calendar grid, time slots */
.fx-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.fx-cal .fx-dow{text-align:center;font-size:11px;font-weight:850;letter-spacing:.05em;
  text-transform:uppercase;color:var(--fx-muted);padding:4px 0}
.fx-cal button{min-height:46px;border-radius:14px;cursor:pointer;border:2px solid transparent;
  background:var(--fx-track);color:var(--fx-card-text,var(--fx-text));
  font-family:var(--fx-font-num);font-weight:800;padding:4px 0}
.fx-cal button[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);box-shadow:var(--fx-shadow-btn)}
.fx-cal button:disabled{opacity:.35;cursor:not-allowed;background:transparent}
.fx-cal .fx-blank{background:transparent;border:0;cursor:default}
.fx-slots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.fx-slot{min-height:50px;border-radius:999px;cursor:pointer;border:2px solid var(--fx-border);
  background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  font-family:var(--fx-font-num);font-weight:850;padding:8px 2px}
.fx-slot[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);border-color:transparent;box-shadow:var(--fx-shadow-btn)}
.fx-slot:disabled{opacity:.4;cursor:not-allowed;text-decoration:line-through}
.fx-service{display:flex;gap:12px;align-items:center;width:100%;text-align:left;cursor:pointer;
  padding:16px;background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:2px solid var(--fx-border);border-radius:var(--fx-radius);box-shadow:var(--fx-shadow)}
.fx-service[aria-pressed="true"]{border-color:var(--fx-accent-solid);box-shadow:var(--fx-shadow),0 0 0 3px var(--fx-ring)}
.fx-service b{display:block;font-family:var(--fx-font-display);font-size:17px;overflow-wrap:anywhere}
.fx-service small{color:var(--fx-muted);font-weight:650}

/* collection: search hero, two-col art cards (recipes, inventory, gallery) */
.fx-layout--collection .fx-catalog .fx-item .fx-art{height:128px}
.fx-meta{display:flex;gap:12px;flex-wrap:wrap;font-size:13px;font-weight:750;color:var(--fx-muted);margin-top:6px}
.fx-meta b{color:var(--fx-card-text,var(--fx-text));font-family:var(--fx-font-num)}

/* ledger rows replace wide tables on phone (no horizontal table scroll) */
.fx-ledger{display:grid;gap:10px}
.fx-ledger .fx-entry .fx-amount{font-family:var(--fx-font-num);font-weight:900;font-size:17px;white-space:nowrap}
.fx-ledger .fx-entry .fx-amount--in{color:var(--fx-positive)}
.fx-ledger .fx-entry .fx-amount--out{color:var(--fx-danger)}

/* ================= THEMES (material + type + light, per kind) =================
   Token contract identical; geometry comes from layout primitive above. */

/* GARAGE — automotive dimensional: charcoal bay, amber work-light, cream
   job cards, steel gauge face, rivets, squared corners, mono numerals. */
.theme-garage{color-scheme:dark;--fx-toast-bg:#fff6e5;--fx-toast-text:#241a0e;
--fx-bg:radial-gradient(640px 340px at 90% -6%,rgba(255,150,30,.28),transparent 60%),linear-gradient(180deg,#17130f,#241b12 55%,#17130f);
--fx-surface:linear-gradient(160deg,#fff8ec,#f3e3c8);--fx-card-text:#241a0e;--fx-input:#fffdf7;--fx-input-text:#241a0e;
--fx-text:#fff6e5;--fx-muted:#7a5f36;--fx-border:#d8bd8f;--fx-track:#e7d3ac;
--fx-accent:linear-gradient(180deg,#ffb02e,#f07800);--fx-accent-solid:#f07800;--fx-on-accent:#2a1600;
--fx-accent-2:#ffc766;--fx-chart-deep:#9a4a00;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#ffb02e;--fx-ring:rgba(240,120,0,.35);
--fx-badge-bg:#2b2115;--fx-badge-text:#ffc766;--fx-badge-out-bg:#f6e3da;--fx-badge-out-text:#8c3a1d;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(155deg,#3a2c1c,#17110b 72%);--fx-hero-text:#fff6e5;--fx-hero-muted:#e8d3ae;
--fx-hero-art:repeating-linear-gradient(0deg,transparent 0 26px,rgba(255,255,255,.055) 26px 28px),radial-gradient(420px 190px at 88% -10%,rgba(255,176,46,.6),transparent 65%);
--fx-bar:rgba(28,20,12,.92);--fx-bar-text:#fff6e5;--fx-bar-muted:#d9bd8a;
--fx-mark-art:radial-gradient(circle at 32% 28%,#ffe3a3,#f07800 58%,#8a3c00);
--fx-stat-bg:linear-gradient(165deg,#3a2c1c,#21180f);--fx-stat-text:#fff6e5;--fx-stat-muted:#ffc766;
--fx-gauge-face:radial-gradient(circle at 50% 38%,#4a3823,#241a0e 75%);--fx-gauge-text:#fff6e5;
--fx-art-1:linear-gradient(150deg,#ffb02e,#8a3c00);--fx-art-2:linear-gradient(150deg,#5b4a30,#241a0e);
--fx-art-3:linear-gradient(150deg,#f07800,#5c2400);
--fx-radius:14px;--fx-radius-hero:18px;--fx-radius-btn:12px;--fx-radius-input:10px;--fx-radius-mark:12px;
--fx-shadow:0 10px 24px rgba(0,0,0,.3),inset 0 1px 0 #fff;
--fx-shadow-hero:0 22px 44px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.25);
--fx-shadow-btn:0 7px 0 #9a4a00,0 16px 28px rgba(0,0,0,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:"Arial Narrow",system-ui,sans-serif;--fx-font-num:ui-monospace,"SF Mono",Consolas,monospace}
.theme-garage .fx-title{text-transform:uppercase;letter-spacing:.01em}
.theme-garage .fx-card,.theme-garage .fx-entry{border-left:8px solid #f07800}
.theme-garage .fx-btn{text-transform:uppercase;letter-spacing:.05em}
.theme-garage .fx-btn:active{transform:translateY(5px);box-shadow:0 2px 0 #9a4a00}
.theme-garage .fx-hero::before{content:"";position:absolute;top:12px;right:14px;width:10px;height:10px;border-radius:50%;
  background:radial-gradient(circle at 35% 30%,#fff,#8a7a5c 60%,#3d3222);box-shadow:-20px 0 0 -1px #6d5c40,-40px 0 0 -1px #6d5c40}
.theme-garage .fx-muted{color:#96753f}
.theme-garage .fx-section .fx-end{color:#d9b678}

/* LANTERN — luminous night game: indigo sky, glass HUD, pill glow controls. */
.theme-lantern{color-scheme:dark;--fx-toast-bg:#fff8e6;--fx-toast-text:#14104a;
--fx-bg:radial-gradient(700px 420px at 80% -5%,#3b2a7a,transparent 60%),linear-gradient(180deg,#070b2a,#14104a 55%,#2a145e);
--fx-surface:rgba(24,20,72,.86);--fx-card-text:#fff8e6;--fx-input:rgba(10,10,44,.92);--fx-input-text:#fff8e6;
--fx-text:#fff8e6;--fx-muted:#c9c2ff;--fx-border:rgba(255,209,102,.38);--fx-track:rgba(255,255,255,.16);
--fx-accent:linear-gradient(180deg,#ffd166,#ff8a3d);--fx-accent-solid:#ff9a3d;--fx-on-accent:#331a00;
--fx-accent-2:#ffd166;--fx-danger:#ff8fa3;--fx-positive:#6df0b2;--fx-focus:#ffd166;--fx-ring:rgba(255,209,102,.4);
--fx-badge-bg:rgba(255,209,102,.18);--fx-badge-text:#ffd166;--fx-badge-out-bg:rgba(255,122,144,.2);--fx-badge-out-text:#ffb3c1;
--fx-badge-ok-bg:rgba(109,240,178,.18);--fx-badge-ok-text:#6df0b2;
--fx-hero:linear-gradient(180deg,rgba(20,16,74,.45),rgba(42,20,94,.6));--fx-hero-text:#fff8e6;--fx-hero-muted:#ddd6ff;
--fx-hero-art:radial-gradient(2px 2px at 12% 22%,#fff,transparent),radial-gradient(2px 2px at 72% 14%,#fff,transparent),radial-gradient(1.5px 1.5px at 44% 36%,#ffe9a8,transparent),radial-gradient(2px 2px at 88% 44%,#fff,transparent),radial-gradient(120px 120px at 86% 8%,rgba(255,248,214,.95),rgba(255,209,102,.25) 45%,transparent 70%);
--fx-stage-art:radial-gradient(2px 2px at 18% 16%,#fff,transparent),radial-gradient(2px 2px at 64% 10%,#fff,transparent),radial-gradient(1.5px 1.5px at 38% 30%,#ffe9a8,transparent),radial-gradient(2px 2px at 84% 26%,#fff,transparent),radial-gradient(500px 300px at 50% 112%,rgba(255,138,61,.42),transparent 65%),linear-gradient(180deg,#0a0e3a,#1d1560 60%,#33186e);
--fx-hud-bg:rgba(8,8,40,.68);--fx-hud-text:#fff8e6;--fx-hud-muted:#ffd166;--fx-overlay:rgba(7,8,38,.55);
--fx-bar:rgba(12,10,48,.92);--fx-bar-text:#fff8e6;--fx-bar-muted:#c9c2ff;
--fx-mark-art:radial-gradient(circle at 50% 42%,#fff6d8,#ffd166 48%,#ff8a3d 85%);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#2a1e6e,#14104a 78%);--fx-gauge-text:#fff8e6;
--fx-art-1:radial-gradient(circle at 50% 60%,#ffd166,#7a3cff 78%);--fx-art-2:radial-gradient(circle at 30% 30%,#ff9a3d,#14104a 80%);
--fx-art-3:radial-gradient(circle at 70% 40%,#fff3b0,#33186e 80%);
--fx-radius:24px;--fx-radius-hero:30px;--fx-radius-btn:999px;--fx-radius-input:16px;--fx-radius-mark:50%;
--fx-shadow:0 18px 40px rgba(2,0,30,.5),inset 0 1px 0 rgba(255,255,255,.18);
--fx-shadow-hero:0 24px 54px rgba(2,0,30,.62);
--fx-shadow-btn:0 0 28px rgba(255,160,60,.55),0 12px 26px rgba(0,0,0,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Times New Roman",serif;--fx-font-num:ui-monospace,Consolas,monospace}
.theme-lantern .fx-card{backdrop-filter:blur(10px)}
.theme-lantern .fx-lantern{width:58px;height:72px;margin-inline:auto;border-radius:46% 46% 42% 42%/58% 58% 38% 38%;
  background:radial-gradient(circle at 50% 42%,#fff6d8,#ffd166 45%,#ff8a3d 84%);
  box-shadow:0 0 46px 16px rgba(255,170,60,.65);animation:fx-float 3.2s ease-in-out infinite}
@keyframes fx-float{50%{transform:translateY(-10px) rotate(2deg)}}

/* ARCADE — snake / grid games: near-black green board, neon grid, chunky
   square geometry, pixel-mono HUD. Distinct from Lantern: square, gridded. */
.theme-arcade{color-scheme:dark;--fx-toast-bg:#eaffea;--fx-toast-text:#062b12;
--fx-bg:radial-gradient(620px 360px at 50% -8%,rgba(34,255,140,.2),transparent 60%),linear-gradient(180deg,#04140a,#07240f 60%,#04140a);
--fx-surface:#0b2e17;--fx-card-text:#eaffea;--fx-input:#06200f;--fx-input-text:#eaffea;
--fx-text:#eaffea;--fx-muted:#9fd8ae;--fx-border:rgba(74,255,160,.4);--fx-track:rgba(74,255,160,.16);
--fx-accent:linear-gradient(180deg,#5cff9d,#12c95e);--fx-accent-solid:#22e06e;--fx-on-accent:#03240f;
--fx-accent-2:#ffe45c;--fx-danger:#ff8fa3;--fx-positive:#5cff9d;--fx-focus:#ffe45c;--fx-ring:rgba(92,255,157,.4);
--fx-badge-bg:rgba(92,255,157,.16);--fx-badge-text:#5cff9d;--fx-badge-out-bg:rgba(255,143,163,.18);--fx-badge-out-text:#ffb3c1;
--fx-badge-ok-bg:rgba(92,255,157,.16);--fx-badge-ok-text:#5cff9d;
--fx-hero:linear-gradient(160deg,#0b3d1e,#04140a 75%);--fx-hero-text:#eaffea;--fx-hero-muted:#b9ecc6;
--fx-hero-art:repeating-linear-gradient(0deg,transparent 0 23px,rgba(92,255,157,.14) 23px 24px),repeating-linear-gradient(90deg,transparent 0 23px,rgba(92,255,157,.14) 23px 24px);
--fx-stage-art:repeating-linear-gradient(0deg,transparent 0 23px,rgba(92,255,157,.16) 23px 24px),repeating-linear-gradient(90deg,transparent 0 23px,rgba(92,255,157,.16) 23px 24px),radial-gradient(420px 300px at 50% 40%,#0e4423,#04140a 78%);
--fx-hud-bg:rgba(4,26,12,.78);--fx-hud-text:#eaffea;--fx-hud-muted:#5cff9d;--fx-overlay:rgba(3,18,8,.62);
--fx-bar:rgba(5,28,13,.94);--fx-bar-text:#eaffea;--fx-bar-muted:#9fd8ae;
--fx-mark-art:linear-gradient(135deg,#5cff9d 0 45%,#ffe45c 46% 70%,#12c95e 71%);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#14532d,#062b12 78%);--fx-gauge-text:#eaffea;
--fx-art-1:linear-gradient(150deg,#22e06e,#062b12);--fx-art-2:linear-gradient(150deg,#ffe45c,#7a5c00);
--fx-art-3:linear-gradient(150deg,#5cff9d,#0b3d1e);
--fx-radius:10px;--fx-radius-hero:14px;--fx-radius-btn:10px;--fx-radius-input:10px;--fx-radius-mark:8px;
--fx-shadow:0 14px 30px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.14);
--fx-shadow-hero:0 24px 50px rgba(0,0,0,.6),0 0 0 2px rgba(92,255,157,.25);
--fx-shadow-btn:0 6px 0 #0a7a3a,0 14px 26px rgba(0,0,0,.45);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:ui-monospace,"SF Mono",Consolas,monospace;--fx-font-num:ui-monospace,Consolas,monospace}
.theme-arcade .fx-title{text-transform:uppercase;letter-spacing:.03em}
.theme-arcade .fx-stage{border:3px solid rgba(92,255,157,.55)}
.theme-arcade .fx-btn{text-transform:uppercase;letter-spacing:.06em}
.theme-arcade .fx-btn:active{transform:translateY(4px);box-shadow:0 2px 0 #0a7a3a}

/* TRAILHEAD — outdoor booking: forest + cream paper, serif, organic radius,
   topo rings, hero band + overlap sheet, art-tile catalog. */
.theme-trailhead{color-scheme:light;--fx-toast-bg:#17301f;--fx-toast-text:#fffdf0;
--fx-bg:linear-gradient(180deg,#eaf3e4,#f7f1df 60%);
--fx-surface:#fffdf4;--fx-card-text:#17301f;--fx-input:#ffffff;--fx-input-text:#17301f;
--fx-text:#17301f;--fx-muted:#4a6a52;--fx-border:#c9d8bd;--fx-track:#e2ecd6;
--fx-accent:linear-gradient(180deg,#2e7d46,#175c2e);--fx-accent-solid:#1e6b38;--fx-on-accent:#ffffff;
--fx-accent-2:#ffd98a;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#175c2e;--fx-ring:rgba(46,125,70,.32);
--fx-badge-bg:#e2f0d8;--fx-badge-text:#175c2e;--fx-badge-out-bg:#f6e3da;--fx-badge-out-text:#8c3a1d;
--fx-badge-ok-bg:#e2f0d8;--fx-badge-ok-text:#175c2e;
--fx-hero:linear-gradient(160deg,#123d24,#1e5c36 55%,#7a5a2e 135%);--fx-hero-text:#fffdf0;--fx-hero-muted:#d9ecd2;
--fx-hero-art:repeating-radial-gradient(circle at 88% -24%,transparent 0 34px,rgba(255,255,255,.1) 34px 36px),radial-gradient(380px 210px at 6% 0%,rgba(255,217,138,.45),transparent 65%);
--fx-bar:rgba(255,253,244,.94);--fx-bar-text:#17301f;--fx-bar-muted:#4a6a52;
--fx-mark-art:radial-gradient(circle at 32% 26%,#ffe9b0,#8fbf6f 55%,#2e7d46);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#fffdf4,#eaf3e4 80%);--fx-gauge-text:#17301f;
--fx-art-1:radial-gradient(circle at 30% 24%,#ffe9b0,transparent 55%),linear-gradient(160deg,#7fb069,#1e5c36);
--fx-art-2:radial-gradient(circle at 74% 20%,#ffd98a,transparent 52%),linear-gradient(160deg,#588157,#123d24);
--fx-art-3:radial-gradient(circle at 24% 78%,#f2cc8f,transparent 55%),linear-gradient(160deg,#3a7d5c,#7a5a2e);
--fx-radius:24px;--fx-radius-hero:32px;--fx-radius-btn:16px;--fx-radius-input:14px;--fx-radius-mark:16px;
--fx-shadow:0 14px 32px rgba(23,48,31,.16),inset 0 1px 0 #fff;
--fx-shadow-hero:0 24px 48px rgba(18,61,36,.4);
--fx-shadow-btn:0 10px 22px rgba(23,92,46,.38);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Iowan Old Style",serif;--fx-font-num:Georgia,serif}

/* SALON — haircut / appointment booking: warm ivory + espresso + rose-gold,
   arch shapes, elegant serif, pill slots. Never a ledger, never a catalog. */
.theme-salon{color-scheme:light;--fx-toast-bg:#2b1a1e;--fx-toast-text:#fff6f0;
--fx-bg:radial-gradient(560px 320px at 92% -6%,rgba(232,160,140,.4),transparent 62%),linear-gradient(180deg,#fdf3ec,#f9e8dd 60%);
--fx-surface:#fffaf6;--fx-card-text:#2b1a1e;--fx-input:#ffffff;--fx-input-text:#2b1a1e;
--fx-text:#2b1a1e;--fx-muted:#7d5a5e;--fx-border:#eccfc2;--fx-track:#f4ded2;
--fx-accent:linear-gradient(135deg,#8c3a4a,#c05a6e);--fx-accent-solid:#a8485c;--fx-on-accent:#ffffff;
--fx-accent-2:#f2c4a7;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#8c3a4a;--fx-ring:rgba(192,90,110,.32);
--fx-badge-bg:#f9e2d8;--fx-badge-text:#8c3a4a;--fx-badge-out-bg:#f1e4e0;--fx-badge-out-text:#7d5a5e;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(155deg,#3d2129,#8c3a4a 62%,#c98a5e 135%);--fx-hero-text:#fff6f0;--fx-hero-muted:#f6d9cd;
--fx-hero-art:radial-gradient(150px 230px at 88% 118%,rgba(255,246,240,.34),transparent 70%),repeating-linear-gradient(90deg,transparent 0 30px,rgba(255,255,255,.05) 30px 31px);
--fx-bar:rgba(255,250,246,.94);--fx-bar-text:#2b1a1e;--fx-bar-muted:#7d5a5e;
--fx-mark-art:radial-gradient(circle at 34% 26%,#ffd9c2,#c05a6e 60%,#6e2a3a);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#fffaf6,#f9e8dd 80%);--fx-gauge-text:#2b1a1e;
--fx-art-1:linear-gradient(160deg,#e8a08c,#8c3a4a);--fx-art-2:linear-gradient(160deg,#f2c4a7,#c98a5e);
--fx-art-3:linear-gradient(160deg,#c05a6e,#3d2129);
--fx-radius:22px;--fx-radius-hero:110px 110px 28px 28px;--fx-radius-btn:999px;--fx-radius-input:16px;--fx-radius-mark:50%;
--fx-shadow:0 16px 36px rgba(92,44,54,.16),inset 0 1px 0 #fff;
--fx-shadow-hero:0 26px 52px rgba(92,44,54,.38);
--fx-shadow-btn:0 12px 26px rgba(140,58,74,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Iowan Old Style",serif;--fx-font-num:system-ui,sans-serif}
.theme-salon .fx-hero{text-align:center;padding-top:40px}
.theme-salon .fx-sub{margin-inline:auto}
.theme-salon .fx-eyebrow{color:#f2c4a7}
.theme-salon .fx-service{border-radius:22px}

/* KITCHEN — recipes / food collection: warm cream, tomato + basil, chunky
   art cards, search-first. (Generic food orders land here, not in a ledger.) */
.theme-kitchen{color-scheme:light;--fx-toast-bg:#33160c;--fx-toast-text:#fff4e8;
--fx-bg:radial-gradient(560px 320px at 8% -6%,rgba(255,170,60,.35),transparent 62%),linear-gradient(180deg,#fff6ea,#fdeeda 60%);
--fx-surface:#fffdf8;--fx-card-text:#33160c;--fx-input:#ffffff;--fx-input-text:#33160c;
--fx-text:#33160c;--fx-muted:#8a5f45;--fx-border:#f0d9bd;--fx-track:#f6e3cb;
--fx-accent:linear-gradient(135deg,#e4572e,#c23b1c);--fx-accent-solid:#d64a24;--fx-on-accent:#ffffff;
--fx-accent-2:#ffb35c;--fx-danger:#b42318;--fx-positive:#2e7d46;--fx-focus:#c23b1c;--fx-ring:rgba(228,87,46,.32);
--fx-badge-bg:#ffe8d2;--fx-badge-text:#9a3412;--fx-badge-out-bg:#f1e4e0;--fx-badge-out-text:#7d5a5e;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(150deg,#7a2a10,#c23b1c 58%,#e8930c 135%);--fx-hero-text:#fff4e8;--fx-hero-muted:#ffdfc2;
--fx-hero-art:radial-gradient(120px 120px at 90% 8%,rgba(255,230,180,.85),transparent 68%),repeating-radial-gradient(circle at 6% 118%,transparent 0 30px,rgba(255,255,255,.09) 30px 32px);
--fx-bar:rgba(255,253,248,.94);--fx-bar-text:#33160c;--fx-bar-muted:#8a5f45;
--fx-mark-art:radial-gradient(circle at 34% 28%,#ffd9a0,#e4572e 62%,#8a2a10);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#fffdf8,#fdeeda 80%);--fx-gauge-text:#33160c;
--fx-art-1:radial-gradient(circle at 50% 62%,#ffe3b3 0 26%,transparent 27%),linear-gradient(160deg,#f2a541,#c23b1c);
--fx-art-2:radial-gradient(circle at 50% 62%,#eaf6df 0 26%,transparent 27%),linear-gradient(160deg,#7fb069,#2e7d46);
--fx-art-3:radial-gradient(circle at 50% 62%,#fff0d6 0 26%,transparent 27%),linear-gradient(160deg,#e8a08c,#8c3a4a);
--fx-radius:22px;--fx-radius-hero:28px;--fx-radius-btn:16px;--fx-radius-input:16px;--fx-radius-mark:18px;
--fx-shadow:0 16px 36px rgba(122,58,16,.16),inset 0 1px 0 #fff;
--fx-shadow-hero:0 26px 52px rgba(122,42,16,.4);
--fx-shadow-btn:0 12px 26px rgba(194,59,28,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Iowan Old Style",serif;--fx-font-num:system-ui,sans-serif}

/* CRUD — generic productivity (any other order): violet-slate, dimensional,
   no costume. Re-token accent/hero per brand; keep primitive composition. */
.theme-crud{color-scheme:light;--fx-toast-bg:#1c1b33;--fx-toast-text:#ffffff;
--fx-bg:linear-gradient(180deg,#eef0ff,#f6f4ff 55%,#eef7f4);
--fx-surface:#ffffff;--fx-card-text:#1c1b33;--fx-input:#fbfbff;--fx-input-text:#1c1b33;
--fx-text:#1c1b33;--fx-muted:#565475;--fx-border:#dcd9f5;--fx-track:#e6e3fa;
--fx-accent:linear-gradient(135deg,#6d4aff,#8a3ffc);--fx-accent-solid:#6d4aff;--fx-on-accent:#ffffff;
--fx-accent-2:#cfc4ff;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#6d4aff;--fx-ring:rgba(109,74,255,.3);
--fx-badge-bg:#ece8ff;--fx-badge-text:#4a2fd6;--fx-badge-out-bg:#f6e3da;--fx-badge-out-text:#8c3a1d;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(140deg,#241a5e,#5b34d6 60%,#0e7a6d 140%);--fx-hero-text:#ffffff;--fx-hero-muted:#ddd6ff;
--fx-hero-art:radial-gradient(360px 200px at 92% -10%,rgba(255,255,255,.34),transparent 65%),repeating-linear-gradient(115deg,transparent 0 22px,rgba(255,255,255,.05) 22px 24px);
--fx-bar:rgba(255,255,255,.94);--fx-bar-text:#1c1b33;--fx-bar-muted:#565475;
--fx-mark-art:linear-gradient(135deg,#8a6cff,#0e7a6d);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#ffffff,#eef0ff 80%);--fx-gauge-text:#1c1b33;
--fx-art-1:linear-gradient(150deg,#8a6cff,#241a5e);--fx-art-2:linear-gradient(150deg,#2ec4a6,#0e5a4d);
--fx-art-3:linear-gradient(150deg,#ff9a7a,#8a2a5e);
--fx-radius:18px;--fx-radius-hero:26px;--fx-radius-btn:14px;--fx-radius-input:12px;--fx-radius-mark:14px;
--fx-shadow:0 12px 30px rgba(36,26,94,.13),inset 0 1px 0 #fff;
--fx-shadow-hero:0 24px 48px rgba(36,26,94,.36);
--fx-shadow-btn:0 12px 26px rgba(109,74,255,.38);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:system-ui,-apple-system,"Segoe UI",sans-serif;--fx-font-num:ui-monospace,Consolas,monospace}
.theme-crud .fx-card{border-top:4px solid #6d4aff}

/* ================= 390 / 320 geometry (320 is its own layout) ================= */
@media(max-width:430px){.fx-wrap{padding:14px 14px 108px}.fx-hero{padding:24px 20px}
  .fx-hero--band{margin:-14px -14px 0;padding:30px 20px 54px}}
@media(max-width:360px){
  .fx-wrap{padding:12px 12px 104px}.fx-hero{padding:20px 16px}
  .fx-hero--band{margin:-12px -12px 0;padding:26px 16px 52px}
  .fx-title{font-size:29px}.theme-salon .fx-title{font-size:28px}
  .fx-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fx-stats>:last-child:nth-child(odd){grid-column:1/-1}
  .fx-layout--dashboard .fx-cluster{grid-template-columns:minmax(0,1fr)}
  .fx-layout--dashboard .fx-cluster .fx-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fx-catalog{grid-template-columns:minmax(0,1fr)}
  .fx-item{display:grid;grid-template-columns:96px minmax(0,1fr)}
  .fx-item .fx-art{height:auto;min-height:104px}
  .fx-grid2{grid-template-columns:minmax(0,1fr)}
  .fx-slots{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fx-cal button{min-height:42px;border-radius:11px}
  .fx-hud .fx-stat b{font-size:16px}
  .fx-dock{flex-wrap:wrap}.fx-dock .fx-btn{flex:1 1 40%}
  .fx-actionbar{flex-wrap:wrap}.fx-actionbar .fx-btn{flex:1 1 100%}
  .fx-row--stack{flex-direction:column;align-items:stretch}.fx-row--stack .fx-btn{width:100%}
  .fx-dpad{grid-template-columns:repeat(3,58px);grid-template-rows:repeat(3,52px)}
}
@media(forced-colors:active){.fx-btn,.fx-chip,.fx-slot,.fx-date,.fx-cal button{border:2px solid ButtonText}}
`;
// ---------- archetype generators: distinct bytes per kind, Felix v2 styles ----------
// Each kind has its own HTML body + client logic. No shared one-shell preview:
// preview serves these stored files byte-for-byte (see /preview route).
const CLIENT_COMMON = `/*idirector-client-gen:38*/
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LSKEY='app-records:'+document.title;
// Storage: localStorage only (device storage standalone; bridged storage in preview).
let memCache=null;
const storeOK=(()=>{try{localStorage.getItem('__probe');return true;}catch(e){return false;}})();
const localAll=()=>{if(memCache)return memCache;try{return JSON.parse(localStorage.getItem(LSKEY)||'[]');}catch(e){return[];}};
const localSave=r=>{if(!storeOK)return false;try{localStorage.setItem(LSKEY,JSON.stringify(r));memCache=r;if(!window.__bridgePreview)window.__flightSeq=(window.__flightSeq||0)+1;return true;}catch(e){return false;}};
const storageAck=async()=>{if(window.__storageWait)await window.__storageWait();window.__flightSeq=(window.__flightSeq||0)+1;};
const uid=()=>'local-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
window.__inflight=0;window.__flightSeq=0;
async function listRecords(){return localAll();}
async function addRecord(data){const rec=Object.assign({_id:uid(),_local:1},data);const all=localAll().concat(rec);
  if(!localSave(all))throw new Error('Save failed: storage unavailable.');
  try{await storageAck();}catch(e){throw new Error('Save failed: '+(e&&e.message||'not saved'));}
  if(!window.__bridgePreview)window.__localSave=true;return{record:rec,local:!window.__bridgePreview};}
async function updateRecord(id,data){const rec=Object.assign({_id:id,_local:1},data);
  if(!localSave(localAll().map(r=>r._id===id?rec:r)))throw new Error('Save failed: storage unavailable.');
  try{await storageAck();}catch(e){throw new Error('Save failed: '+(e&&e.message||'not saved'));}
  if(!window.__bridgePreview)window.__localSave=true;return{record:rec,local:!window.__bridgePreview};}
const confirmAction=(message,label)=>new Promise(resolve=>{const prev=document.querySelector('.fx-confirm-backdrop');if(prev)prev.remove();
 const bd=document.createElement('div');bd.className='fx-confirm-backdrop';bd.setAttribute('style','position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,10,20,.55)');
 bd.innerHTML='<div role="alertdialog" aria-modal="true" aria-label="'+esc(message)+'" style="max-width:340px;width:100%;background:var(--fx-surface,#fff);color:var(--fx-card-text,#111);border-radius:18px;padding:20px;box-shadow:0 24px 48px rgba(0,0,0,.35)"><p style="margin:0 0 16px;font-weight:600">'+esc(message)+'</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" data-cf="cancel" style="flex:1;min-height:44px;border-radius:12px">Cancel</button><button type="button" data-cf="ok" style="flex:1;min-height:44px;border-radius:12px;background:var(--fx-danger,#b42318);color:#fff;border:0;font-weight:700">'+esc(label||'Confirm')+'</button></div></div>';
 const opener=document.activeElement;const done=v=>{document.removeEventListener('keydown',kd,true);bd.remove();if(opener&&opener.focus)opener.focus();resolve(v);};
 const kd=e=>{if(e.key==='Escape'){e.preventDefault();done(false);}if(e.key==='Tab'){const bs=[...bd.querySelectorAll('button')];const i=bs.indexOf(document.activeElement);e.preventDefault();bs[(i+(e.shiftKey?-1:1)+bs.length)%bs.length].focus();}};
 document.addEventListener('keydown',kd,true);
 bd.addEventListener('click',e=>{if(e.target===bd)done(false);const b=e.target.closest('[data-cf]');if(b)done(b.dataset.cf==='ok');});
 document.body.appendChild(bd);const c=bd.querySelector('[data-cf=cancel]');if(c)c.focus();});
async function deleteRecord(id){if(!await confirmAction('Delete this record? This cannot be undone.','Delete'))throw new Error('Delete cancelled.');
 {const f=document.querySelector('#f');if(f&&f.dataset.editing===id)resetForm(f,(f.querySelector('[type=submit]')||{}).dataset?.addLabel||'Add');}
  {const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleting… Saving…';}
  if(!localSave(localAll().filter(r=>r._id!==id)))throw new Error('Delete failed: storage unavailable.');
  try{await storageAck();}catch(e){throw new Error('Delete failed: '+(e&&e.message||'not saved'));}
  return{ok:true};}
document.addEventListener('input',e=>{if(e.target&&e.target.id==='q'&&typeof render==='function')render();});
document.addEventListener('submit',e=>{const b=e.target.querySelector('[type=submit]');
 if(b){if(b.disabled){e.preventDefault();e.stopImmediatePropagation();return;}
  b.disabled=true;const msg=document.querySelector('#msg,#status');
  if(msg)msg.textContent=window.__bridgePreview?'Saving…':'';
  const seq0=window.__flightSeq;
  const iv=setInterval(()=>{
   if(window.__inflight>0)return;
   if(window.__flightSeq>seq0){clearInterval(iv);b.disabled=false;return;}
   if(msg&&msg.textContent&&!/Showing on-device|Saving…/.test(msg.textContent)){
    clearInterval(iv);b.disabled=false;}
  },200);}},true);
const typing=e=>!!(e.target&&(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable));
const searchAll=(r,q)=>{if(!q)return true;const vals=Object.entries(r).filter(([k])=>!k.startsWith('_')&&k!=='sample').map(([,v])=>String(v??'').toLowerCase());return q.split(/\s+/).every(t=>vals.some(v=>v.includes(t)));};
const searchVal=()=>{const el=document.querySelector('#q');return el?(el.value||'').trim().toLowerCase():'';};
const rowBtns=(r,cancel,noEdit)=>'<span class="fx-rowbtns">'+(noEdit?'':'<button type="button" class="fx-mini" data-act="edit" data-id="'+esc(r._id||'')+'">Edit</button>')
 +(cancel?'<button type="button" class="fx-mini" data-act="cancel" data-id="'+esc(r._id||'')+'">Cancel</button>':'')
 +'<button type="button" class="fx-mini fx-mini--danger" data-act="del" data-id="'+esc(r._id||'')+'">Delete</button></span>';
function fillForm(form,data){const _m=document.querySelector('#msg,#status');if(_m)_m.textContent='';for(const el of form.elements){if(el.name&&data[el.name]!==undefined){if(el.type==='checkbox')el.checked=!!data[el.name];else el.value=data[el.name];}}
 form.dataset.editing=data._id||'';const _sb=form.querySelector('[type=submit]');if(_sb&&!_sb.dataset.addLabel)_sb.dataset.addLabel=_sb.textContent;form.scrollIntoView({behavior:'smooth',block:'start'});
 const b=form.querySelector('[type=submit]');if(b)b.textContent='Save changes';
 if(!form.querySelector('#cancel-edit')){const cb=document.createElement('button');cb.type='button';cb.id='cancel-edit';cb.className='fx-btn fx-btn--ghost';cb.textContent='Cancel edit';cb.onclick=()=>{const lbl=b&&b.dataset.addLabel;resetForm(form,lbl||'Add');};if(b)b.after(cb);}const h=form.querySelector('h2');if(h){if(!h.dataset.addTitle)h.dataset.addTitle=h.textContent;h.textContent=h.dataset.addTitle.replace(/^Add /,'Edit ').replace(/^Book /,'Edit ').replace(/^Reserve gear$/,'Edit booking').replace(/^Reserve /,'Edit ').replace(/^Daily check-in$/,'Edit check-in').replace(/^Save /,'Edit ');if(!/^Edit /.test(h.textContent))h.textContent='Edit — '+h.dataset.addTitle;}}
function resetForm(form,label){const cb=form.querySelector('#cancel-edit');if(cb)cb.remove();form.reset();for(const el of form.elements){if(el.name&&el.type!=='submit')el.value=el.defaultValue||'';}delete form.dataset.editing;
 const b=form.querySelector('[type=submit]');if(b&&label)b.textContent=label;const h=form.querySelector('h2');if(h&&h.dataset.addTitle)h.textContent=h.dataset.addTitle;}
const localDay=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
`;
const HERO_SVG={
 'garage-ledger':'<svg viewBox="0 0 120 80" role="img" aria-label="Speedometer"><path d="M15 68a48 48 0 0 1 90 0" fill="none" stroke="#ffb02e" stroke-width="9" stroke-linecap="round"/><path d="M60 66L88 34" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="60" cy="66" r="8" fill="#f07800"/></svg>',
 'lantern-catch':'<svg viewBox="0 0 120 80" role="img" aria-label="Glowing lantern"><ellipse cx="60" cy="42" rx="24" ry="30" fill="#ffd166"/><ellipse cx="60" cy="42" rx="13" ry="30" fill="#ffb02e" opacity=".65"/><rect x="48" y="6" width="24" height="8" rx="3" fill="#8a5a00"/><path d="M60 72v6" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/><circle cx="22" cy="20" r="3" fill="#fff"/><circle cx="98" cy="16" r="3" fill="#fff"/><circle cx="104" cy="52" r="2.5" fill="#fff"/></svg>',
 'snake-game':'<svg viewBox="0 0 120 80" role="img" aria-label="Snake and apple"><path d="M14 62h34V38h30V20h22" fill="none" stroke="#4ade80" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><circle cx="102" cy="20" r="8" fill="#bbf7d0"/><circle cx="105" cy="17" r="2" fill="#052e16"/><circle cx="34" cy="18" r="9" fill="#facc15"/><path d="M34 9q4-7 11-6" stroke="#4ade80" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
 'trailhead-booking':'<svg viewBox="0 0 120 80" role="img" aria-label="Mountain tent"><path d="M4 72L44 18l24 34 14-18 34 38z" fill="#2e7d46" opacity=".9"/><path d="M44 18l10 14-10 4-9-5z" fill="#fffdf0"/><path d="M42 72l18-30 18 30z" fill="#e8833a"/><path d="M60 42l9 30H51z" fill="#7a3b12"/><circle cx="100" cy="16" r="9" fill="#ffd98a"/></svg>',
 'haircut-booking':'<svg viewBox="0 0 120 80" role="img" aria-label="Scissors"><circle cx="34" cy="62" r="11" fill="none" stroke="#c96f4a" stroke-width="6"/><circle cx="34" cy="20" r="11" fill="none" stroke="#c96f4a" stroke-width="6"/><path d="M42 55L96 16M42 27l54 37" stroke="#5b3a2e" stroke-width="6" stroke-linecap="round"/><circle cx="62" cy="41" r="4" fill="#c96f4a"/></svg>',
 'recipe-box':'<svg viewBox="0 0 120 80" role="img" aria-label="Cooking pot"><path d="M28 34h64l-6 38H34z" fill="#c7512c"/><rect x="22" y="26" width="76" height="10" rx="5" fill="#7a2d12"/><path d="M44 18q6-8 0-14M62 18q6-8 0-14M80 18q6-8 0-14" stroke="#ffb35c" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="60" cy="54" r="7" fill="#ffd9a8"/></svg>',
 'habit-tracker':'<svg viewBox="0 0 120 80" role="img" aria-label="Streak ring"><circle cx="60" cy="40" r="30" fill="none" stroke="#cfc4ff" stroke-width="10"/><path d="M60 10a30 30 0 1 1-21 51" fill="none" stroke="#6d4aff" stroke-width="10" stroke-linecap="round"/><path d="M44 41l11 11 22-24" fill="none" stroke="#159a6c" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 'bakery-inventory':'<svg viewBox="0 0 120 80" role="img" aria-label="Loaf of bread"><path d="M22 44a20 16 0 0 1 14-20 26 18 0 0 1 48 0 20 16 0 0 1 14 20l-4 24H26z" fill="#d99a4e"/><path d="M42 36l8 8M60 32l8 8M78 36l8 8" stroke="#fff0d6" stroke-width="6" stroke-linecap="round"/></svg>',
 'generic-crud':'<svg viewBox="0 0 120 80" role="img" aria-label="Records"><rect x="26" y="12" width="68" height="56" rx="10" fill="#6d4aff"/><rect x="38" y="26" width="44" height="7" rx="3.5" fill="#fff"/><rect x="38" y="40" width="32" height="7" rx="3.5" fill="#cfc4ff"/><rect x="38" y="54" width="38" height="7" rx="3.5" fill="#9fe8cf"/></svg>'};
function page(intent,sub,body){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8">'
 +'<meta name="viewport" content="width=device-width,initial-scale=1">'
 +'<title>'+esc(intent.title)+'</title><link rel="stylesheet" href="styles.css"></head>'
 +'<body class="fx-app '+esc(intent.theme)+' '+esc(intent.layout)+'"><div class="fx-wrap">'
 +'<header class="fx-hero"><div class="fx-hero-art">'+(HERO_SVG[intent.kind]||HERO_SVG['generic-crud'])+'</div>'
 +'<h1 class="fx-title">'+esc(intent.title)+'</h1><p class="fx-sub">'+esc(sub)+'</p></header>'
 +body+'</div><script src="app.js"></script></body></html>\n';
}
const GEN = {
 'garage-ledger': intent => ({
  sub:'Fuel, service and repair history for every vehicle — totals and MPG from your stored records.',
  body:`<form id="f" class="fx-card"><h2>Add entry</h2>
   <label>Vehicle<input name="vehicle" required value="Truck"></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Type<select name="type"><option>fuel</option><option>service</option><option>repair</option><option>other</option></select></label>
   <label>Odometer<input name="odometer" type="number" min="0" step="0.1" required></label>
   <label>Gallons<input name="gallons" type="number" min="0" step="0.01" value="0"></label>
   <label>Cost<input name="cost" type="number" min="0" step="0.01" required></label>
   <label>Notes<textarea name="notes" rows="2"></textarea></label>
   <div class="fx-row"><button class="fx-btn" type="submit">Add entry</button>
   <button class="fx-btn fx-btn--ghost" type="button" id="csv">Export CSV</button></div>
   <p id="msg" role="status"></p></form>
   <div class="fx-stats"><div class="fx-stat"><b id="total">$0.00</b><span>Total cost</span></div>
   <div class="fx-stat"><b id="mpg">—</b><span>Average MPG</span></div>
   <div class="fx-stat"><b id="count">0</b><span>Entries</span></div></div>
   <div class="fx-card"><label>Search<input id="q" placeholder="Search all fields"></label>
   <div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const q=($('#q').value||'').toLowerCase();
     const gt=document.querySelector('#gtotal');if(gt)gt.textContent=all.length;
     const gd=document.querySelector('#gderived'),gl=document.querySelector('#gderivedlabel');
     if(gd){const numF=FIELDS.find(f=>f.type==='number');const dateF=FIELDS.find(f=>f.type==='date');
      const hasWater=FIELDS.some(f=>f.name==='ph'||f.name==='ammonia');
      const dueF=FIELDS.find(f=>f.type==='date'&&/^(due|expiry|deadline|dueDate)$/.test(f.name));
      const flagged=all.filter(r=>(r.ph!==undefined&&r.ph!==''&&(Number(r.ph)<6.5||Number(r.ph)>8.5))||(r.ammonia!==undefined&&r.ammonia!==''&&Number(r.ammonia)>0.25)||(dueF&&r[dueF.name]&&String(r[dueF.name])<localDay())).length;
      const fmt=v=>String(Math.round(v*100)/100);
      const gf=document.querySelector('#gflagged'),gfl=document.querySelector('#gflaggedlabel');
      if(gf){gf.textContent=flagged;if(gfl)gfl.textContent=hasWater?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':'Flagged / overdue';}
      if(numF){const vals=all.filter(r=>r[numF.name]!==''&&r[numF.name]!==undefined&&r[numF.name]!==null).map(r=>Number(r[numF.name])).filter(v=>Number.isFinite(v));const avg=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level)$/.test(numF.name);
       gd.textContent=vals.length?fmt(avg?vals.reduce((a,b)=>a+b,0)/vals.length:vals.reduce((a,b)=>a+b,0)):'—';
       if(gl)gl.textContent=(avg?'Average ':'Total ')+(typeof FLBL==='function'?FLBL(numF.name):(numF.name==='ph'?'pH':numF.name));}
      else{gd.textContent='—';if(gl)gl.textContent='Summary';}}
    const rows=all.filter(e=>searchAll(e,q));
    const cost=all.reduce((n,e)=>n+Number(e.cost||0),0);
    const byVeh={};for(const e of all.filter(e=>e.type==='fuel'&&Number(e.gallons)>0)){const k=String(e.vehicle).trim().toLowerCase();(byVeh[k]=byVeh[k]||[]).push(e);}
    const mpgParts=[];let mpg=null;
    for(const v of Object.keys(byVeh)){const f=byVeh[v].sort((a,b)=>a.odometer-b.odometer);
     if(f.length>1){const miles=f[f.length-1].odometer-f[0].odometer;const gal=f.slice(1).reduce((n,e)=>n+Number(e.gallons),0);
      if(gal>0&&miles>0){mpgParts.push(f[0].vehicle+' '+(miles/gal).toFixed(1));if(mpg===null)mpg=miles/gal;}}}
    $('#total').textContent='$'+cost.toFixed(2);$('#count').textContent=all.length;
    $('#mpg').textContent=mpgParts.length?mpgParts.join(' · '):'—';
    $('#rows').innerHTML=rows.length?rows.map(e=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(e.vehicle)+' · '+esc(e.type)+'</b><small>'+esc(e.date)+' · '+esc(e.odometer)+' mi · '+esc(e.notes||'')+'</small></div><span class="fx-money">$'+Number(e.cost).toFixed(2)+'</span>'+rowBtns(e)+'</div>').join('')
     :'<p class="fx-muted">No entries yet. Add your first fuel or service record above.</p>';}
   async function load(){all=await listRecords();render();}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    for(const k of['odometer','gallons','cost'])b[k]=Number(b[k]);
    b.vehicle=String(b.vehicle||'').trim();
    if(!b.vehicle||!(b.odometer>=0)||!(b.gallons>=0)||!(b.cost>=0)||(b.type==='fuel'&&!(b.gallons>0)))
     {$('#msg').textContent='Vehicle, odometer, gallons and cost must be valid (fuel needs gallons above 0).';return;}
    const maxOdo=Math.max(0,...all.filter(x=>x._id!==ev.target.dataset.editing&&String(x.vehicle).trim().toLowerCase()===b.vehicle.toLowerCase()).map(x=>Number(x.odometer)||0));
    if(b.odometer<maxOdo){$('#msg').textContent='Odometer regression: below existing '+maxOdo+' for that vehicle.';return;}
    try{const id=ev.target.dataset.editing;
     if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Add entry');}
     else{const r=await addRecord(b);all.push(r.record);}
     render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   $('#q').addEventListener('input',render);
   $('#csv').onclick=()=>{const head='vehicle,date,type,odometer,gallons,cost,notes';
    const cell=v=>{v=String(v??'');if(/^[=+\-@]/.test(v)||v.charCodeAt(0)===9||v.charCodeAt(0)===13)v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};const lines=all.map(e=>[e.vehicle,e.date,e.type,e.odometer,e.gallons,e.cost,e.notes||''].map(cell).join(','));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[head].concat(lines).join('\\n')],{type:'text/csv'}));
    a.download='garage-ledger.csv';a.click();};
   document.querySelector('[name=date]').value=localDay();load();`,
 }),
 'lantern-catch': intent => ({
  sub:'Slide the basket, gather the falling lanterns, dodge the storm orbs. Three lives, rising speed.',
  body:`<div class="fx-lantern" aria-hidden="true"></div>
   <div class="fx-row"><button class="fx-btn" id="start">Start game</button>
   <button class="fx-btn fx-btn--ghost" id="pause">Pause</button>
   <button class="fx-btn fx-btn--ghost" id="restart">Restart</button></div>
   <div class="fx-stats"><div class="fx-stat"><b id="score">0</b><span>Score</span></div>
   <div class="fx-stat"><b id="lives">3</b><span>Lives</span></div>
   <div class="fx-stat"><b id="level">1</b><span>Level</span></div></div>
   <p id="status" role="status">Press Start, then move with mouse, touch, or arrow keys.</p>
   <canvas id="game" class="fx-stage" width="640" height="480" tabindex="0" aria-label="Lantern Catch game canvas — move the basket with mouse, touch, or arrow keys"></canvas>
   <div class="fx-card"><h2>Best scores</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="scores">Loading…</div>
   <label>Player name<input id="player" value="Player" maxlength="40"></label></div>`,
  js:`const c=document.querySelector('#game'),x=c.getContext('2d');const $=s=>document.querySelector(s);
   let state='ready',score=0,lives=3,level=1,catcher=320,items=[],last=0,spawn=0;
   function hud(){$('#score').textContent=score;$('#lives').textContent=lives;$('#level').textContent=level;}
   function draw(){const g=x.createLinearGradient(0,0,0,480);g.addColorStop(0,'#1e1b4b');g.addColorStop(1,'#3b0764');
    x.fillStyle=g;x.fillRect(0,0,640,480);
    for(let i=0;i<70;i++){x.fillStyle='rgba(255,255,255,.65)';x.fillRect((i*97)%640,(i*57)%300,2,2);}
    x.fillStyle='rgba(254,243,199,.9)';x.beginPath();x.arc(560,64,30,0,7);x.fill();
    for(const it of items){const rg=x.createRadialGradient(it.x,it.y,2,it.x,it.y,30);
     rg.addColorStop(0,it.bad?'#d8b4fe':'#fff3b0');rg.addColorStop(1,'transparent');x.fillStyle=rg;
     x.beginPath();x.arc(it.x,it.y,30,0,7);x.fill();x.fillStyle=it.bad?'#7c3aed':'#f59e0b';
     if(it.bad){x.beginPath();for(let k=0;k<8;k++){const a2=k*Math.PI/4;x.moveTo(it.x+Math.cos(a2)*8,it.y+Math.sin(a2)*8);x.lineTo(it.x+Math.cos(a2+.3)*20,it.y+Math.sin(a2+.3)*20);x.lineTo(it.x+Math.cos(a2+.6)*8,it.y+Math.sin(a2+.6)*8);}x.closePath();x.fill();}
     else{x.beginPath();x.ellipse(it.x,it.y,13,18,0,0,7);x.fill();x.fillStyle='#8a5a00';x.fillRect(it.x-7,it.y-23,14,6);x.fillRect(it.x-2,it.y+17,4,7);x.fillStyle='rgba(255,243,176,.95)';x.beginPath();x.ellipse(it.x,it.y,6,10,0,0,7);x.fill();}}
    // woven basket: rim, tapered body, weave bands, handle arc
    x.strokeStyle='rgba(255,209,102,.85)';x.lineWidth=5;x.beginPath();x.arc(catcher,436,46,Math.PI*1.08,Math.PI*1.92);x.stroke();
    const bg=x.createLinearGradient(0,428,0,472);bg.addColorStop(0,'#d99a4e');bg.addColorStop(1,'#8a5a00');x.fillStyle=bg;
    x.beginPath();x.moveTo(catcher-58,430);x.lineTo(catcher+58,430);x.lineTo(catcher+42,470);x.quadraticCurveTo(catcher,478,catcher-42,470);x.closePath();x.fill();
    x.strokeStyle='rgba(90,52,0,.55)';x.lineWidth=3;
    for(const wy of[442,454,465]){x.beginPath();x.moveTo(catcher-56+(wy-430)*.4,wy);x.lineTo(catcher+56-(wy-430)*.4,wy);x.stroke();}
    for(const wx of[-36,-18,0,18,36]){x.beginPath();x.moveTo(catcher+wx,431);x.lineTo(catcher+wx*.72,469);x.stroke();}
    x.fillStyle='#f6c453';x.beginPath();x.roundRect(catcher-62,424,124,12,6);x.fill();
    x.fillStyle='rgba(255,255,255,.35)';x.beginPath();x.roundRect(catcher-62,424,124,4,2);x.fill();}
   function step(t){if(state!=='playing')return;const dt=Math.min(50,t-last||16);last=t;spawn-=dt;
    if(spawn<=0){items.push({x:30+Math.random()*580,y:-25,bad:Math.random()<.22,v:.14+level*.03});spawn=Math.max(280,650-level*35);}
    for(const it of items)it.y+=it.v*dt;
    items=items.filter(it=>{if(it.y>418&&it.y<452&&Math.abs(it.x-catcher)<60){
      if(it.bad){lives--;$('#status').textContent='Storm orb caught — lives '+lives+'. Dodge the purple spiked orbs.';}else{score+=10;if(score%100===0)level++;$('#status').textContent='Lantern caught in the basket — score '+score+'.';}hud();if(lives<=0)end();return false;}
     if(it.y>500){if(!it.bad){lives--;$('#status').textContent='Lantern missed the basket — lives '+lives+'.';hud();if(lives<=0)end();}return false;}return true;});
    draw();requestAnimationFrame(step);}
   let saved=false;
   async function end(){if(state==='over')return;state='over';$('#status').textContent='Game over — score '+score+'. Saving…';
    if(!saved){saved=true;try{const sv=await addRecord({player:$('#player').value.slice(0,40)||'Player',score,level});
     $('#status').textContent='Game over — score '+score+(sv.local?' saved on this device.':' saved.')+' Press Restart.';}
     catch(e){saved=false;$('#status').textContent='Game over — score '+score+'. Save failed: '+String(e.message).replace(/^Save failed: /,'');}}
    await loadScores();}
   async function loadScores(){try{const s=(await listRecords()).filter(r=>searchAll(r,searchVal())).sort((a,b)=>b.score-a.score).slice(0,10);
    $('#scores').innerHTML=s.length?s.map(r=>'<p>'+esc(r.player)+' — <strong>'+esc(r.score)+'</strong> (level '+esc(r.level)+') '+rowBtns(r,false,true)+'</p>').join(''):'<p class="fx-muted">No scores yet.</p>';
    }catch(e){$('#scores').textContent=e.message;}}
   function reset(){score=0;lives=3;level=1;items=[];state='ready';saved=false;hud();draw();$('#status').textContent='Fresh game ready. Press Start.';}
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    if(btn.dataset.act==='del'){try{await deleteRecord(btn.dataset.id);}catch(err){$('#status').textContent=err.message;return;}await loadScores();$('#status').textContent='Score deleted. Saved.';}
    if(btn.dataset.act==='edit'){$('#player').focus();$('#status').textContent='Edit the player name, then Restart to play under it.';}});
   $('#start').onclick=()=>{if(state==='over')reset();state='playing';$('#status').textContent='Playing — catch the gold lanterns, dodge the purple storm orbs.';last=performance.now();requestAnimationFrame(step);};
   $('#pause').onclick=()=>{if(state==='playing'){state='paused';$('#pause').textContent='Resume';$('#status').textContent='Paused — press Resume to keep playing.';}else if(state==='paused'){state='playing';$('#pause').textContent='Pause';last=performance.now();requestAnimationFrame(step);$('#status').textContent='Playing — catch the gold lanterns in the basket.';}};
   $('#restart').onclick=reset;
   const moveBasket=e=>{const r=c.getBoundingClientRect();catcher=Math.max(62,Math.min(578,(e.clientX-r.left)/r.width*640));draw();};
   c.style.touchAction='none';c.addEventListener('pointerdown',moveBasket);c.addEventListener('pointermove',moveBasket);
   addEventListener('keydown',e=>{if(typing(e))return;
    if(e.key==='ArrowLeft'){catcher-=28;e.preventDefault();}if(e.key==='ArrowRight'){catcher+=28;e.preventDefault();}
    catcher=Math.max(62,Math.min(578,catcher));draw();});
   document.querySelector('#q').addEventListener('input',loadScores);reset();loadScores();`,
 }),
 'snake-game': intent => ({
  sub:'Eat, grow, and do not bite yourself. Arrow keys, WASD, or swipe — best scores saved.',
  body:`<div class="fx-row"><button class="fx-btn" id="start">Start game</button>
   <button class="fx-btn fx-btn--ghost" id="pause">Pause</button>
   <button class="fx-btn fx-btn--ghost" id="restart">Restart</button></div>
   <div class="fx-stats"><div class="fx-stat"><b id="score">0</b><span>Score</span></div>
   <div class="fx-stat"><b id="length">3</b><span>Length</span></div></div>
   <p id="status" role="status">Press Start, then steer with arrow keys or swipe.</p>
   <canvas id="game" class="fx-stage" width="480" height="480" aria-label="Snake game canvas"></canvas>
   <div class="fx-card"><h2>Best scores</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="scores">Loading…</div>
   <label>Player name<input id="player" value="Player" maxlength="40"></label>
   <label>Speed<select id="speed"><option value="170">Gentle</option><option value="120" selected>Brisk</option><option value="80">Fast</option></select></label></div>`,
  js:`const c=document.querySelector('#game'),x=c.getContext('2d'),N=24,C=20;const $=s=>document.querySelector(s);
   let snake,dir,next,food,score,state='ready',timer=null;
   function place(){do{food={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)};}
    while(snake.some(p=>p.x===food.x&&p.y===food.y));}
   function draw(){x.fillStyle='#052e16';x.fillRect(0,0,480,480);x.strokeStyle='rgba(74,222,128,.12)';
    for(let i=0;i<=N;i++){x.beginPath();x.moveTo(i*C,0);x.lineTo(i*C,480);x.stroke();
     x.beginPath();x.moveTo(0,i*C);x.lineTo(480,i*C);x.stroke();}
    x.fillStyle='#facc15';x.beginPath();x.arc(food.x*C+10,food.y*C+10,7,0,7);x.fill();
    snake.forEach((p,i)=>{x.fillStyle=i===0?'#bbf7d0':'#4ade80';
     x.beginPath();x.roundRect(p.x*C+1,p.y*C+1,C-2,C-2,6);x.fill();});}
   function hud(){$('#score').textContent=score;$('#length').textContent=snake.length;}
   let queue=[];
   function tick(){if(queue.length)dir=queue.shift();next=dir;const h={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
    if(h.x<0||h.y<0||h.x>=N||h.y>=N||snake.some(p=>p.x===h.x&&p.y===h.y)){end();return;}
    snake.unshift(h);if(h.x===food.x&&h.y===food.y){score+=10;place();}else snake.pop();hud();draw();}
   let saved=false;
   async function end(){if(state==='over')return;state='over';clearInterval(timer);
    if(!saved){saved=true;try{const sv=await addRecord({player:$('#player').value.slice(0,40)||'Player',score,length:snake.length});
     $('#status').textContent='Game over — score '+score+(sv.local?' saved on this device.':' saved.')+' Press Restart.';}
     catch(e){saved=false;$('#status').textContent='Game over — score '+score+'. Save failed: '+String(e.message).replace(/^Save failed: /,'');}}
    await loadScores();}
   async function loadScores(){try{const s=(await listRecords()).filter(r=>searchAll(r,searchVal())).sort((a,b)=>b.score-a.score).slice(0,10);
    $('#scores').innerHTML=s.length?s.map(r=>'<p>'+esc(r.player)+' — <strong>'+esc(r.score)+'</strong> (length '+esc(r.length)+') '+rowBtns(r,false,true)+'</p>').join(''):'<p class="fx-muted">No scores yet.</p>';
    }catch(e){$('#scores').textContent=e.message;}}
   function reset(){snake=[{x:12,y:12},{x:11,y:12},{x:10,y:12}];dir={x:1,y:0};next=dir;score=0;
    state='ready';saved=false;queue=[];clearInterval(timer);place();hud();draw();$('#status').textContent='Fresh game ready. Press Start.';}
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    if(btn.dataset.act==='del'){try{await deleteRecord(btn.dataset.id);}catch(err){$('#status').textContent=err.message;return;}await loadScores();$('#status').textContent='Score deleted. Saved.';}
    if(btn.dataset.act==='edit'){$('#player').focus();$('#status').textContent='Edit the player name, then Restart to play under it.';}});
   document.querySelector('#q').addEventListener('input',loadScores);$('#speed').addEventListener('change',()=>{if(state==='playing'){clearInterval(timer);timer=setInterval(tick,Number($('#speed').value));}});
   $('#start').onclick=()=>{if(state==='over')reset();if(state==='playing')return;state='playing';
    clearInterval(timer);timer=setInterval(tick,Number($('#speed').value));};
   $('#pause').onclick=()=>{if(state==='playing'){state='paused';clearInterval(timer);$('#status').textContent='Paused — press Start to resume.';}};
   $('#restart').onclick=reset;
   const DIRS={ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1},ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},w:{x:0,y:-1},s:{x:0,y:1},a:{x:-1,y:0},d:{x:1,y:0}};
   addEventListener('keydown',e=>{if(typing(e))return;const d=DIRS[e.key]||DIRS[String(e.key).toLowerCase()];
    if(!d)return;e.preventDefault();const last=queue.length?queue[queue.length-1]:dir;
    if(!(d.x===-last.x&&d.y===-last.y)&&!(d.x===last.x&&d.y===last.y)&&queue.length<2)queue.push(d);});
   let tx=0,ty=0;c.addEventListener('touchstart',e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY;},{passive:true});
   c.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-tx,dy=e.changedTouches[0].clientY-ty;
    const d=Math.abs(dx)>Math.abs(dy)?{x:Math.sign(dx),y:0}:{x:0,y:Math.sign(dy)};
    const last=queue.length?queue[queue.length-1]:dir;
    if((d.x||d.y)&&!(d.x===-last.x&&d.y===-last.y)&&queue.length<2)queue.push(d);});
   reset();loadScores();`,
 }),
 'trailhead-booking': intent => ({
  sub:'Real gear, real stock, real bookings. Reserve exactly what is available — never more.',
  body:`<form id="f" class="fx-card"><h2>Reserve gear</h2>
   <label>Gear<select name="gear"><option>Tent (2-person)</option><option>Backpack 65L</option><option>Trekking poles</option><option>Sleeping bag</option></select></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Quantity<input name="quantity" type="number" min="1" max="10" value="1" required></label>
   <button class="fx-btn" type="submit">Reserve</button><p id="msg" role="status"></p></form>
   <div class="fx-card"><h2>Bookings</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};let all=[];
   function render(){const rows=all.filter(r=>searchAll(r,searchVal()));$('#rows').innerHTML=rows.length?rows.map(b=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(b.gear)+'</b><small>'+esc(b.date)+' · qty '+esc(b.quantity)+' · '+esc(b.status)+'</small></div>'+rowBtns(b,b.status==='booked')+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching bookings.':'No bookings yet.')+'</p>';}
   async function load(){all=await listRecords();render();}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.quantity=Number(b.quantity);b.status=(ev.target.dataset.editing?(all.find(r=>r._id===ev.target.dataset.editing)||{}).status:'booked')||'booked';
    if(!Number.isInteger(b.quantity)||b.quantity<1){$('#msg').textContent='Quantity must be a whole number of at least 1.';return;}
    if(b.date<localDay()){$('#msg').textContent='Pick a date that is not in the past.';return;}
    try{const id=ev.target.dataset.editing;const fresh=await listRecords();
     const taken=fresh.filter(r=>r._id!==id&&r.gear===b.gear&&r.date===b.date&&r.status==='booked')
      .reduce((n,r)=>n+Number(r.quantity),0);
     if(taken+b.quantity>STOCK[b.gear]){$('#msg').textContent='Only '+(STOCK[b.gear]-taken)+' left that day.';window.__storageWarn=false;all=fresh;render();return;}
     if(id){const r=await updateRecord(id,b);all=fresh.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Reserve');}
     else{const r=await addRecord(b);all=fresh.concat(r.record);}
     render();await load();$('#msg').textContent=window.__localSave?'Booked on this device.':'Booked.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;await load();window.__storageWarn=false;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='cancel'){let r;try{r=await updateRecord(rec._id,Object.assign({},rec,{status:'cancelled'}));}catch(err){$('#msg').textContent=err.message;return;}
     all=all.map(x=>x._id===rec._id?r.record:x);render();await load();$('#msg').textContent=window.__localSave?'Cancelled on this device.':'Cancelled — stock freed.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   document.querySelector('[name=date]').value=localDay(new Date(Date.now()+864e5));load();`,
 }),
 'haircut-booking': intent => ({
  sub:'Pick a service, stylist, date and time slot. A taken slot is refused — never double-booked.',
  body:`<form id="f" class="fx-card"><h2>Book appointment</h2>
   <label>Client name<input name="client" required placeholder="Your name" maxlength="60"></label>
   <label>Service<select name="service"><option>Cut</option><option>Cut + beard</option><option>Color</option></select></label>
   <label>Stylist<select name="stylist"><option>Sam</option><option>Jo</option><option>Rae</option></select></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Time<select name="time"><option>09:00</option><option>10:00</option><option>11:00</option><option>13:00</option><option>14:00</option><option>15:00</option></select></label>
   <button class="fx-btn" type="submit">Book</button><p id="msg" role="status"></p></form>
   <div class="fx-card"><h2>Appointments</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const rows=all.filter(r=>searchAll(r,searchVal()));$('#rows').innerHTML=rows.length?rows.map(b=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(b.client||'Walk-in')+' - '+esc(b.service)+' with '+esc(b.stylist)+'</b><small>'+esc(b.date)+' '+esc(b.time)+' · '+esc(b.status)+'</small></div>'+rowBtns(b,b.status==='booked')+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching appointments.':'No appointments yet.')+'</p>';}
   async function load(){all=await listRecords();render();}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.status=(ev.target.dataset.editing?(all.find(r=>r._id===ev.target.dataset.editing)||{}).status:'booked')||'booked';b.client=String(b.client||'').trim();
    if(!b.client||b.client.length>60){$('#msg').textContent='Client name is required (max 60).';return;}
    if(b.date<localDay()){$('#msg').textContent='Pick a date that is not in the past.';return;}
    try{const id=ev.target.dataset.editing;const fresh=await listRecords();
     const clash=fresh.some(r=>r._id!==id&&String(r.stylist).toLowerCase()===String(b.stylist).toLowerCase()&&r.date===b.date&&r.time===b.time&&r.status==='booked');
     if(clash){$('#msg').textContent='That slot is taken.';window.__storageWarn=false;all=fresh;render();return;}
     if(id){const r=await updateRecord(id,b);all=fresh.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Book');}
     else{const r=await addRecord(b);all=fresh.concat(r.record);}
     render();await load();$('#msg').textContent=window.__localSave?'Booked on this device.':'Booked.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;await load();window.__storageWarn=false;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='cancel'){let r;try{r=await updateRecord(rec._id,Object.assign({},rec,{status:'cancelled'}));}catch(err){$('#msg').textContent=err.message;return;}
     all=all.map(x=>x._id===rec._id?r.record:x);render();await load();$('#msg').textContent=window.__localSave?'Cancelled on this device.':'Cancelled — slot freed.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   document.querySelector('[name=date]').value=localDay(new Date(Date.now()+864e5));load();`,
 }),
 'bakery-inventory': intent => ({
  sub:'Ingredients, quantities and reorder points — see what is low before you run out.',
  body:`<form id="f" class="fx-card"><h2>Add ingredient</h2>
   <label>Name<input name="name" required></label>
   <label>Quantity<input name="quantity" type="number" min="0" step="0.1" required></label>
   <label>Unit<input name="unit" required value="kg"></label>
   <label>Reorder at<input name="reorderAt" type="number" min="0" step="0.1" value="1"></label>
   <button class="fx-btn" type="submit">Add</button><p id="msg" role="status"></p></form>
   <div class="fx-card"><h2>Stock</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const rows=all.filter(r=>searchAll(r,searchVal()));$('#rows').innerHTML=rows.length?rows.map(b=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(b.name)+'</b><small>'+esc(b.quantity)+' '+esc(b.unit)+'</small></div>'
     +(Number(b.quantity)<=Number(b.reorderAt)?'<span class="fx-badge fx-badge--out">Reorder</span>':'<span class="fx-badge fx-badge--ok">OK</span>')+rowBtns(b)+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching ingredients.':'No ingredients yet.')+'</p>';}
   async function load(){all=await listRecords();render();}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.quantity=Number(b.quantity);b.reorderAt=Number(b.reorderAt);
    try{const id=ev.target.dataset.editing;
     if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Add');}
     else{const r=await addRecord(b);all.push(r.record);ev.target.reset();}
     render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   load();`,
 }),
 'recipe-box': intent => ({
  sub:'Your recipes in one warm box — ingredients, steps and cook time, searchable by dish or ingredient.',
  body:`<form id="f" class="fx-card"><h2>Add recipe</h2>
   <label>Title<input name="title" required placeholder="Tomato basil pasta"></label>
   <label>Ingredients<textarea name="ingredients" rows="3" required placeholder="pasta, tomatoes, basil, garlic"></textarea></label>
   <label>Steps<textarea name="steps" rows="3" required></textarea></label>
   <label>Minutes<input name="minutes" type="number" min="1" max="1440" required></label>
   <label>Category<select name="category"><option>dinner</option><option>breakfast</option><option>lunch</option><option>dessert</option><option>snack</option></select></label>
   <button class="fx-btn" type="submit">Save recipe</button><p id="msg" role="status"></p></form>
   <div class="fx-stats"><div class="fx-stat"><b id="count">0</b><span>Recipes</span></div>
   <div class="fx-stat"><b id="quick">0</b><span>Under 30 min</span></div></div>
   <div class="fx-card"><label>Search<input id="q" placeholder="Search all fields"></label>
   <div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const q=($('#q').value||'').toLowerCase();
     const gt=document.querySelector('#gtotal');if(gt)gt.textContent=all.length;
     const gd=document.querySelector('#gderived'),gl=document.querySelector('#gderivedlabel');
     if(gd){const numF=FIELDS.find(f=>f.type==='number');const dateF=FIELDS.find(f=>f.type==='date');
      const hasWater=FIELDS.some(f=>f.name==='ph'||f.name==='ammonia');
      const dueF=FIELDS.find(f=>f.type==='date'&&/^(due|expiry|deadline|dueDate)$/.test(f.name));
      const flagged=all.filter(r=>(r.ph!==undefined&&r.ph!==''&&(Number(r.ph)<6.5||Number(r.ph)>8.5))||(r.ammonia!==undefined&&r.ammonia!==''&&Number(r.ammonia)>0.25)||(dueF&&r[dueF.name]&&String(r[dueF.name])<localDay())).length;
      const fmt=v=>String(Math.round(v*100)/100);
      const gf=document.querySelector('#gflagged'),gfl=document.querySelector('#gflaggedlabel');
      if(gf){gf.textContent=flagged;if(gfl)gfl.textContent=hasWater?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':'Flagged / overdue';}
      if(numF){const vals=all.filter(r=>r[numF.name]!==''&&r[numF.name]!==undefined&&r[numF.name]!==null).map(r=>Number(r[numF.name])).filter(v=>Number.isFinite(v));const avg=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level)$/.test(numF.name);
       gd.textContent=vals.length?fmt(avg?vals.reduce((a,b)=>a+b,0)/vals.length:vals.reduce((a,b)=>a+b,0)):'—';
       if(gl)gl.textContent=(avg?'Average ':'Total ')+(typeof FLBL==='function'?FLBL(numF.name):(numF.name==='ph'?'pH':numF.name));}
      else{gd.textContent='—';if(gl)gl.textContent='Summary';}}
    const rows=all.filter(r=>searchAll(r,q));
    $('#count').textContent=all.length;$('#quick').textContent=all.filter(r=>Number(r.minutes)<30).length;
    $('#rows').innerHTML=rows.length?rows.map(r=>'<article class="fx-entry"><div class="fx-grow"><b>'+esc(r.title)+'</b><small>'+esc(r.category)+' · '+esc(r.minutes)+' min</small><p>'+esc(r.ingredients)+'</p><p class="fx-muted">'+esc(r.steps)+'</p></div>'+rowBtns(r)+'</article>').join('')
     :'<p class="fx-muted">No recipes yet. Save your first dish above.</p>';}
   async function load(){all=await listRecords();render();}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    for(const k of['title','ingredients','steps'])b[k]=String(b[k]||'').trim();
    b.minutes=Number(b.minutes);
    if(!b.title||!b.ingredients||!b.steps){$('#msg').textContent='Title, ingredients and steps are required.';return;}
    if(!Number.isInteger(b.minutes)||b.minutes<1||b.minutes>1440){$('#msg').textContent='Minutes must be a whole number 1-1440.';return;}
    try{const id=ev.target.dataset.editing;
     if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Save recipe');}
     else{const r=await addRecord(b);all.push(r.record);ev.target.reset();}
     render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   $('#q').addEventListener('input',render);load();`,
 }),
 'habit-tracker': intent => ({
  sub:'Check in daily, keep the streak alive. Today counts — one honest tap at a time.',
  body:`<form id="f" class="fx-card"><h2>Daily check-in</h2>
   <label>Habit<input name="habit" required placeholder="Morning walk"></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Note<input name="note" placeholder="optional"></label>
   <button class="fx-btn" type="submit">Mark done today</button><p id="msg" role="status"></p></form>
   <div class="fx-stats"><div class="fx-stat"><b id="streak">0</b><span id="streaklabel">Best day streak</span></div>
   <div class="fx-stat"><b id="today">0</b><span>Done today</span></div>
   <div class="fx-stat"><b id="total">0</b><span>Check-ins</span></div></div>
   <div class="fx-card"><h2>Recent check-ins</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   const dayStr=d=>localDay(d);
   function streak(){const byHabit={};for(const r of all){const k=String(r.habit).trim().toLowerCase();
     (byHabit[k]=byHabit[k]||new Set()).add(r.date);}
    let best=0,bestName='';window.__streaks={};
    for(const k of Object.keys(byHabit)){const days=byHabit[k];let n=0;const d=new Date();
     if(!days.has(dayStr(d)))d.setDate(d.getDate()-1);
     while(days.has(dayStr(d))){n++;d.setDate(d.getDate()-1);}
     window.__streaks[k]=n;if(n>best){best=n;bestName=k;}}
    const lbl=document.querySelector('#streaklabel');
    if(lbl)lbl.textContent=bestName?('Best streak · '+bestName):'Best day streak';
    return best;}
   function render(){const today=dayStr(new Date());
    $('#streak').textContent=streak();$('#total').textContent=all.length;
    $('#today').textContent=all.filter(r=>r.date===today).length;
    const rows=[...all].filter(r=>searchAll(r,searchVal())).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,30);
    $('#rows').innerHTML=rows.length?rows.map(r=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(r.habit)+'</b><small>'+esc(r.date)+(r.note?' · '+esc(r.note):'')+'</small></div><span class="fx-chip">done</span>'+rowBtns(r)+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching check-ins.':'No check-ins yet. Mark your first habit done above.')+'</p>';}
   async function load(){all=await listRecords();render();}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.habit=String(b.habit||'').trim();b.done=true;
    if(!b.habit){$('#msg').textContent='Habit name is required.';return;}
    if(b.date>localDay()){$('#msg').textContent='Check-in date cannot be in the future.';return;}
    try{const id=ev.target.dataset.editing;const fresh=await listRecords();
     if(fresh.some(r=>r._id!==id&&String(r.habit).trim().toLowerCase()===b.habit.toLowerCase()&&r.date===b.date))
      {$('#msg').textContent='Already checked in for that habit that day.';window.__storageWarn=false;all=fresh;render();return;}
     if(id){const r=await updateRecord(id,b);all=fresh.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Mark done today');
      document.querySelector('[name=date]').value=localDay();}
     else{const r=await addRecord(b);all=fresh.concat(r.record);ev.target.reset();document.querySelector('[name=date]').value=localDay();}
     render();await load();$('#msg').textContent=window.__localSave?'Checked in on this device.':'Checked in. Streak updated.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;await load();window.__storageWarn=false;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   document.querySelector('[name=date]').value=localDay();load();`,
 }),
 'generic-crud': intent => {
  const e=intent.entities[0];
  const human=n=>{const s=String(n).replace(/^and(?=[A-Z])/,'').replace(/^optional(?=[A-Z])/,'');if(s==='ph')return 'pH';return s.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/\bph\b/gi,'pH').replace(/^./,c=>c.toUpperCase()).replace(/^PH\b/,'pH');};
  const fields=e.fields.map(f=>f.type==='boolean'?'<label>'+esc(human(f.name))+'<input name="'+esc(f.name)+'" type="checkbox" value="true"></label>':f.name==='category'&&intent.kind==='pantry-inventory'?'<label>Category<select name="category" required><option>Grains</option><option>Canned</option><option>Breakfast</option><option>Produce</option><option>Dairy</option><option>Snacks</option><option>Other</option></select></label>':'<label>'+esc(human(f.name))+(f.optional?' (optional)':'')+'<input name="'+esc(f.name)+'" type="'+(f.type==='number'?'number':f.type==='date'?'date':f.type==='email'?'email':'text')+'"'+(f.type==='number'?' step="any" inputmode="decimal"'+(f.name==='ph'?' min="0" max="14"':/^(ammonia|nitrite|nitrate)$/.test(f.name)?' min="0"':''):'')+(f.optional?'':' required')+'></label>').join('');
  return {
   sub:e.name+' records — create, edit, search all fields and delete, saved on this device.',
   body:'<form id="f" class="fx-card"><h2>Add '+esc(human(e.name))+'</h2>'+fields
    +'<button class="fx-btn" type="submit">Add</button>'+(intent.kind==='pantry-inventory'?'<button class="fx-btn fx-btn--ghost" type="button" id="samples">Add sample items</button>':'')+'<p id="msg" role="status"></p></form>'
    +'<div class="fx-stats"><div class="fx-stat"><b id="gtotal">0</b><span>Records</span></div><div class="fx-stat"><b id="gderived">—</b><span id="gderivedlabel">'+esc((()=>{const nf=e.fields.find(f=>f.type==='number');return nf?(/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level)$/.test(nf.name)?'Average ':'Total ')+human(nf.name):'Summary';})())+'</span></div><div class="fx-stat"><b id="gflagged">0</b><span id="gflaggedlabel">'+(e.fields.some(f=>f.name==='ph'||f.name==='ammonia')?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':'Flagged / overdue')+'</span></div></div>'
    +'<div class="fx-card"><label>Search<input id="q" placeholder="Search all fields"></label>'+(intent.kind==='pantry-inventory'?'<label><input type="checkbox" id="lowonly"> Low stock only (quantity \u22641)</label><p id="lowcount" role="status"></p>':'')+'<div id="rows">Loading…</div></div>',
   js:`const $=s=>document.querySelector(s);const FIELDS=${JSON.stringify(e.fields)};const FLBL=n=>{const s=String(n).replace(/^and(?=[A-Z])/,'').replace(/^optional(?=[A-Z])/,'');if(s==='ph')return 'pH';return s.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/\bph\b/gi,'pH').replace(/^./,c=>c.toUpperCase()).replace(/^PH\b/,'pH');};let all=[];
    function render(){const q=($('#q').value||'').toLowerCase();
     const gt=document.querySelector('#gtotal');if(gt)gt.textContent=all.length;
     const gd=document.querySelector('#gderived'),gl=document.querySelector('#gderivedlabel');
     if(gd){const numF=FIELDS.find(f=>f.type==='number');const dateF=FIELDS.find(f=>f.type==='date');
      const hasWater=FIELDS.some(f=>f.name==='ph'||f.name==='ammonia');
      const dueF=FIELDS.find(f=>f.type==='date'&&/^(due|expiry|deadline|dueDate)$/.test(f.name));
      const flagged=all.filter(r=>(r.ph!==undefined&&r.ph!==''&&(Number(r.ph)<6.5||Number(r.ph)>8.5))||(r.ammonia!==undefined&&r.ammonia!==''&&Number(r.ammonia)>0.25)||(dueF&&r[dueF.name]&&String(r[dueF.name])<localDay())).length;
      const fmt=v=>String(Math.round(v*100)/100);
      const gf=document.querySelector('#gflagged'),gfl=document.querySelector('#gflaggedlabel');
      if(gf){gf.textContent=flagged;if(gfl)gfl.textContent=hasWater?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':'Flagged / overdue';}
      if(numF){const vals=all.filter(r=>r[numF.name]!==''&&r[numF.name]!==undefined&&r[numF.name]!==null).map(r=>Number(r[numF.name])).filter(v=>Number.isFinite(v));const avg=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level)$/.test(numF.name);
       gd.textContent=vals.length?fmt(avg?vals.reduce((a,b)=>a+b,0)/vals.length:vals.reduce((a,b)=>a+b,0)):'—';
       if(gl)gl.textContent=(avg?'Average ':'Total ')+(typeof FLBL==='function'?FLBL(numF.name):(numF.name==='ph'?'pH':numF.name));}
      else{gd.textContent='—';if(gl)gl.textContent='Summary';}}
     const low=document.querySelector('#lowonly');const rows=all.filter(r=>searchAll(r,q)&&(!low||!low.checked||Number(r.quantity)<=1));const lc=document.querySelector('#lowcount');if(lc)lc.textContent=rows.length+' shown · '+all.filter(r=>Number(r.quantity)<=1).length+' low-stock (quantity \u22641).';
     $('#rows').innerHTML=rows.length?rows.map(r=>'<div class="fx-entry"><div class="fx-grow">'
      +FIELDS.map(f=>'<b>'+esc(FLBL(f.name))+':</b> '+esc(r[f.name])).join(' · ')+(Number(r.quantity)<=1&&'quantity' in r?' <span class="fx-chip">Low stock</span>':'')+(r.sample?' <span class="fx-chip">Sample</span>':'')+'</div>'+rowBtns(r)+'</div>').join('')
      :'<p class="fx-muted">'+(all.length?'No matching records.':'No records yet.')+'</p>';}
    async function load(){all=await listRecords();render();}
    $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
     for(const f of FIELDS){if(f.type==='number')b[f.name]=(b[f.name]===''||b[f.name]===undefined)?'':Number(b[f.name]);if(f.type==='boolean')b[f.name]=b[f.name]==='true';}
     if(b.ph!==undefined&&b.ph!==''&&(b.ph<0||b.ph>14)){$('#msg').textContent='pH must be between 0 and 14.';return;}
     for(const k of['ammonia','nitrite','nitrate'])if(b[k]!==undefined&&b[k]!==''&&b[k]<0){$('#msg').textContent=FLBL(k)+' cannot be negative.';return;}
     try{const id=ev.target.dataset.editing;
      if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Add');}
      else{const r=await addRecord(b);all.push(r.record);resetForm(ev.target,'Add');}
      render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
    document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
     const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
     if(btn.dataset.act==='edit')fillForm($('#f'),rec);
     if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
    $('#q').addEventListener('input',render);const _lo=document.querySelector('#lowonly');if(_lo)_lo.addEventListener('change',render);const _sb=$('#samples');if(_sb)_sb.addEventListener('click',async()=>{const S=[{name:'Rice',quantity:2,unit:'bags',category:'Grains',expiry:'',location:'Pantry shelf',sample:true},{name:'Beans',quantity:4,unit:'cans',category:'Canned',expiry:'',location:'Pantry shelf',sample:true},{name:'Oats',quantity:1,unit:'box',category:'Breakfast',expiry:'',location:'Pantry shelf',sample:true}];try{for(const s of S){if(!all.some(r=>String(r.name).toLowerCase()===s.name.toLowerCase())){const r=await addRecord(s);all.push(r.record);}}render();await load();$('#msg').textContent='Sample items added. Saved.';}catch(e){$('#msg').textContent=e.message;}});load();`,
  };
 },
};
const FELIX_UPLIFT_CSS=`
.fx-hero{background:radial-gradient(120% 90% at 85% -10%,rgba(255,255,255,.28),transparent 55%),radial-gradient(90% 80% at 0% 110%,rgba(0,0,0,.32),transparent 60%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.22)),var(--fx-hero);border:1px solid rgba(255,255,255,.22);box-shadow:0 24px 48px rgba(0,0,0,.34),0 6px 14px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.45),inset 0 -18px 32px rgba(0,0,0,.22)}
.fx-hero .fx-eyebrow{display:inline-block;padding:6px 11px;border-radius:999px;background:rgba(0,0,0,.34);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 4px 10px rgba(0,0,0,.22)}
.fx-hero .fx-title{text-shadow:0 2px 0 rgba(0,0,0,.18),0 10px 26px rgba(0,0,0,.34)}
.fx-hero .fx-sub{text-shadow:0 1px 8px rgba(0,0,0,.4)}
.fx-card,.fx-entry,.fx-stat,.fx-item,.fx-service{box-shadow:0 16px 32px rgba(0,0,0,.16),0 3px 8px rgba(0,0,0,.1),inset 0 1px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(0,0,0,.08)}
.fx-entry,.fx-stat,.fx-service{position:relative}
.fx-btn{box-shadow:0 12px 24px rgba(0,0,0,.26),inset 0 1px 0 rgba(255,255,255,.55),inset 0 -3px 0 rgba(0,0,0,.22)}
.fx-btn:active{transform:translateY(2px);box-shadow:0 4px 10px rgba(0,0,0,.26),inset 0 1px 0 rgba(255,255,255,.4),inset 0 -1px 0 rgba(0,0,0,.2)}
.fx-avatar,.fx-mark{box-shadow:inset 0 2px 3px rgba(255,255,255,.55),inset 0 -6px 10px rgba(0,0,0,.24),0 10px 20px rgba(0,0,0,.28)}
.fx-input{box-shadow:inset 0 2px 6px rgba(0,0,0,.1),0 1px 0 rgba(255,255,255,.5)}
.fx-input:focus{border-color:var(--fx-accent-solid);box-shadow:0 0 0 4px var(--fx-ring),inset 0 2px 6px rgba(0,0,0,.08)}
.fx-stage{box-shadow:0 26px 52px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.35),inset 0 -24px 44px rgba(0,0,0,.3)}
.fx-item .fx-art{box-shadow:inset 0 -26px 34px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.45)}
@media(hover:hover){.fx-card,.fx-entry,.fx-item,.fx-service{transition:transform .18s ease,box-shadow .18s ease}.fx-card:hover,.fx-entry:hover,.fx-item:hover,.fx-service:hover{transform:translateY(-3px);box-shadow:0 22px 40px rgba(0,0,0,.2),0 5px 12px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.65)}}
.theme-garage .fx-hero{background:repeating-linear-gradient(90deg,rgba(255,255,255,.05) 0 1px,transparent 1px 26px),radial-gradient(120% 90% at 85% -10%,rgba(255,176,46,.34),transparent 55%),linear-gradient(165deg,rgba(255,255,255,.12),transparent 42%,rgba(0,0,0,.3)),var(--fx-hero)}
.theme-garage .fx-card,.theme-garage .fx-entry{background:linear-gradient(160deg,#fffaf0,#f6e7cb 58%,#ecd9b4);border-left:10px solid #d96f00}
.theme-garage .fx-stat{background:linear-gradient(180deg,#3a2c1c,#241a0e);color:#fff6e5;border-color:#6d5c40}
.theme-garage .fx-card .fx-muted,.theme-garage .fx-entry small,.theme-garage .fx-service small,.theme-garage .fx-item .fx-price small{color:#6e5226}
.theme-lantern .fx-hero{background:radial-gradient(60% 55% at 82% 0%,rgba(255,209,102,.42),transparent 62%),radial-gradient(70% 60% at 8% 108%,rgba(120,90,255,.4),transparent 62%),linear-gradient(165deg,rgba(255,255,255,.16),transparent 45%,rgba(0,0,0,.28)),var(--fx-hero)}
.theme-lantern .fx-card,.theme-lantern .fx-entry,.theme-lantern .fx-service{background:linear-gradient(160deg,rgba(58,48,140,.82),rgba(24,20,72,.9));border-color:rgba(255,209,102,.5);box-shadow:0 18px 38px rgba(4,2,32,.5),0 0 24px rgba(255,180,80,.16),inset 0 1px 0 rgba(255,255,255,.32)}
.theme-lantern .fx-stat{background:linear-gradient(180deg,rgba(255,209,102,.2),rgba(24,20,72,.88));border-color:rgba(255,209,102,.45)}
.theme-arcade .fx-hero{background:repeating-linear-gradient(0deg,rgba(92,255,157,.07) 0 2px,transparent 2px 6px),radial-gradient(110% 90% at 50% -12%,rgba(92,255,157,.3),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.1),transparent 42%,rgba(0,0,0,.34)),var(--fx-hero);border-radius:14px}
.theme-arcade .fx-card,.theme-arcade .fx-entry,.theme-arcade .fx-stat{border-radius:10px;background:linear-gradient(180deg,#0f3a1e,#0b2e17);box-shadow:0 0 0 1px rgba(92,255,157,.22),0 14px 30px rgba(0,0,0,.44),0 0 22px rgba(34,224,110,.18),inset 0 1px 0 rgba(160,255,200,.28)}
.theme-arcade .fx-stage{box-shadow:0 0 34px rgba(34,224,110,.34),0 24px 48px rgba(0,0,0,.5),inset 0 0 44px rgba(0,0,0,.42)}
.theme-trailhead .fx-hero{background:repeating-radial-gradient(circle at 88% -18%,transparent 0 34px,rgba(255,253,240,.13) 34px 36px),radial-gradient(110% 90% at 85% -10%,rgba(255,217,138,.4),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero)}
.theme-trailhead .fx-card,.theme-trailhead .fx-entry,.theme-trailhead .fx-item{background:linear-gradient(180deg,#fffef8,#f7f1df);border-top:5px solid #2e7d46}
.theme-trailhead .fx-stat{background:linear-gradient(180deg,#eef6e6,#e2ecd6);border-color:#b7cfa8}
.theme-salon .fx-hero{background:linear-gradient(115deg,transparent 30%,rgba(255,240,230,.34) 46%,transparent 62%),radial-gradient(110% 90% at 85% -10%,rgba(242,196,167,.42),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero);border-radius:34px}
.theme-salon .fx-card,.theme-salon .fx-entry,.theme-salon .fx-service{background:linear-gradient(150deg,#fffdfa,#fdf0e7 62%,#f9e2d4);border-radius:26px}
.theme-salon .fx-stat{background:linear-gradient(180deg,#fdf3ec,#f6ded2);border-radius:20px}
.theme-kitchen .fx-hero{background:repeating-linear-gradient(0deg,rgba(255,255,255,.08) 0 1px,transparent 1px 30px),repeating-linear-gradient(90deg,rgba(255,255,255,.08) 0 1px,transparent 1px 30px),radial-gradient(110% 90% at 12% -10%,rgba(255,179,92,.46),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero)}
.theme-kitchen .fx-card,.theme-kitchen .fx-entry,.theme-kitchen .fx-item{background:radial-gradient(130% 100% at 18% 0%,#ffffff,#fff6ea 55%,#fdeeda);border-radius:22px}
.theme-kitchen .fx-stat{background:linear-gradient(180deg,#fff1de,#fbe3c4);border-color:#eecfa8}
.theme-crud .fx-hero{background:radial-gradient(rgba(255,255,255,.22) 1.2px,transparent 1.3px) 0 0/18px 18px,radial-gradient(110% 90% at 85% -10%,rgba(140,110,255,.44),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero)}
.theme-crud .fx-card,.theme-crud .fx-entry,.theme-crud .fx-service{background:linear-gradient(160deg,#ffffff,#f3f1ff 62%,#e9f6f1);border-top:5px solid #6d4aff}
.theme-crud .fx-stat{background:linear-gradient(180deg,#efeaff,#e2f2ec);border-color:#cfc4ff}
button,input,select,textarea,a[href],[role="button"],.fx-chip,.fx-slot,.fx-date,.fx-cal button,.fx-segmented button,.fx-tabbar button{min-height:44px}
.fx-stepper button{width:44px;height:44px;min-width:44px;min-height:44px}
.fx-dpad button{min-width:44px;min-height:44px}
.fx-chip,.fx-slot,.fx-date{scroll-snap-align:start}
.fx-chips,.fx-datestrip{scroll-snap-type:x proximity}
@media(max-width:430px){.fx-wrap{padding-inline:14px}.fx-hero{padding:24px 19px}.fx-hero--band{margin-inline:-14px;padding-inline:19px}.fx-card{padding:16px}.fx-entry{padding:13px 14px}}
@media(max-width:380px){.fx-wrap{padding-inline:12px}.fx-hero{padding:21px 16px}.fx-hero--band{margin-inline:-12px;padding-inline:16px}.fx-title{font-size:clamp(27px,8.6vw,34px)}.fx-sub{font-size:14.5px}.fx-stats{gap:8px}.fx-stat{padding:11px 7px}.fx-stat b{font-size:19px}.fx-slots{grid-template-columns:repeat(2,minmax(0,1fr))}.fx-card{padding:15px}.fx-section h2{font-size:19px}.fx-dpad{grid-template-columns:repeat(3,56px);grid-template-rows:repeat(3,50px)}}
@media(max-width:340px){.fx-wrap{padding-inline:10px}.fx-hero{padding:19px 14px;border-radius:20px}.fx-hero--band{margin-inline:-10px;padding-inline:14px}.fx-title{font-size:26px}.fx-eyebrow{font-size:11px;letter-spacing:.11em}.fx-card,.fx-entry{padding:13px}.fx-stats{gap:6px}.fx-stat{padding:10px 5px}.fx-stat b{font-size:17px}.fx-btn{padding-inline:14px;font-size:15px}.fx-dpad{grid-template-columns:repeat(3,52px);grid-template-rows:repeat(3,48px)}}
@media(prefers-reduced-motion:reduce){.fx-card,.fx-entry,.fx-item,.fx-service,.fx-btn{transition:none!important;transform:none!important}}
`;
export function pruneCss(css,theme){
 // Ship only this app's theme: drop rules whose selector names another .theme-*.
 const themes=['theme-garage','theme-lantern','theme-arcade','theme-trailhead','theme-salon','theme-kitchen','theme-crud'];
 let out='';let i=0;
 while(i<css.length){
  const open=css.indexOf('{',i);if(open<0){out+=css.slice(i);break;}
  const sel=css.slice(i,open);
  let depth=0,j=open;for(;j<css.length;j++){if(css[j]==='{')depth++;else if(css[j]==='}'){depth--;if(!depth){j++;break;}}}
  const block=css.slice(i,j);
  if(sel.trim().startsWith('@media')||sel.trim().startsWith('@keyframes')||sel.trim().startsWith('@supports')){
   const inner=css.slice(open+1,j-1);
   out+=sel+'{'+pruneCss(inner,theme)+'}';
  }else{
   const named=themes.filter(t=>sel.includes('.'+t));
   if(!named.length||named.includes(theme))out+=block;
  }
  i=j;
 }
 return out;
}
const KIND_TAIL={
 'garage-ledger':'.fx-hero-art svg{filter:drop-shadow(0 10px 18px rgba(240,120,0,.45))}.fx-entry{border-left:10px solid #d96f00}',
 'lantern-catch':'.fx-hero-art svg{filter:drop-shadow(0 0 22px rgba(255,209,102,.8))}.fx-stage{aspect-ratio:4/3}',
 'snake-game':'.fx-hero-art svg{filter:drop-shadow(0 0 18px rgba(74,222,128,.65))}.fx-stage{aspect-ratio:1/1}',
 'trailhead-booking':'.fx-hero-art svg{filter:drop-shadow(0 12px 18px rgba(46,125,70,.4))}.fx-entry{border-top:5px solid #2e7d46}',
 'haircut-booking':'.fx-hero-art svg{filter:drop-shadow(0 10px 16px rgba(201,111,74,.45))}.fx-entry{border-radius:26px}',
 'recipe-box':'.fx-hero-art svg{filter:drop-shadow(0 12px 18px rgba(199,81,44,.45))}.fx-entry{border-radius:22px}',
 'habit-tracker':'.fx-hero-art svg{filter:drop-shadow(0 10px 18px rgba(109,74,255,.45))}.fx-chip{background:#e9f6f1}',
 'bakery-inventory':'.fx-hero-art svg{filter:drop-shadow(0 12px 18px rgba(217,154,78,.5))}',
 'generic-crud':'.fx-hero-art svg{filter:drop-shadow(0 10px 18px rgba(109,74,255,.4))}'};
export async function generateFiles(intent,wsId){
 const g=(GEN[intent.kind]||GEN['generic-crud'])(intent);
 const apiBase=''; // records endpoint injected at preview; standalone uses on-device storage
 const sql='-- Supabase Postgres + RLS for '+String(intent.title).replace(/[^A-Za-z0-9 _-]/g,' ').slice(0,60)+'\n'
  +intent.entities.map(e=>'create table if not exists public.'+e.name.toLowerCase().replace(/[^a-z0-9]+/g,'_')
   +' (id uuid primary key default gen_random_uuid(), owner uuid references auth.users, data jsonb not null, created_at timestamptz default now());\n'
   +'alter table public.'+e.name.toLowerCase().replace(/[^a-z0-9]+/g,'_')+' enable row level security;\n'
   +'create policy "owner rows" on public.'+e.name.toLowerCase().replace(/[^a-z0-9]+/g,'_')
   +' for all using (auth.uid() = owner) with check (auth.uid() = owner);\n').join('');
 const files=[
  {path:'index.html',content:page(intent,g.sub,g.body)},
  {path:'styles.css',content:pruneCss(FELIX_V2_CSS.replace(/^\/\*[\s\S]*?\*\//,'')+FELIX_UPLIFT_CSS,intent.theme)
   +'\n.fx-hero-art{width:132px;max-width:44vw;margin:0 0 10px}.fx-hero-art svg{width:100%;height:auto;display:block}'
   +'\n.fx-rowbtns{display:inline-flex;gap:6px;margin-left:8px;flex-wrap:wrap}.fx-mini{min-height:44px;min-width:44px;padding:6px 10px;border-radius:999px;border:1px solid rgba(0,0,0,.18);background:rgba(255,255,255,.75);font:inherit;font-size:13px;cursor:pointer}.fx-mini--danger{color:#b42318}'
   +'\n.fx-layout--catalog .fx-wrap{max-width:760px}.fx-layout--appointment .fx-wrap{max-width:520px}.fx-layout--stage canvas{width:100%;height:auto}.fx-layout--dashboard .fx-wrap{max-width:760px}button,input,select,textarea{min-height:44px}label{display:block;margin:10px 0}input,select,textarea{width:100%;padding:10px;border-radius:12px}\n'
   +(KIND_TAIL[intent.kind]||KIND_TAIL['generic-crud'])+'\n'},
  {path:'app.js',content:CLIENT_COMMON+g.js+'\n'},
  {path:'README.md',content:'# '+String(intent.title).replace(/[\r\n#]/g,' ').slice(0,60)+'\n\nYour app, owned by you. Open index.html in a browser — it works standalone: records save on this device (browser storage) with create, edit and delete. Records save on this device only in this standalone copy; clear browser storage for this file to erase them.\n'+(intent.kind==='generic-crud'?'\nBuilt from a structured CRUD spec: {\"title\":\"'+String(intent.title).replace(/[\"\\]/g,'')+'\",\"entities\":[{\"name\":\"'+intent.entities[0].name+'\",\"fields\":'+JSON.stringify(intent.entities[0].fields)+'}]}. Paste that shape (types: text, number, date, boolean, email; optional:true allowed) into Build in workspace to rebuild or extend it.\n':'')+'\nMANIFEST.json lists every shipped file with its SHA-256 and the manifest digest of the exact approved build; rehash the files to verify this ZIP.\n'},
 ];
 // Seal identity inside the ZIP: manifest.json lists the payload files (itself
 // excluded to avoid self-reference) + contentDigest over those entries. The
 // workspace manifestDigest additionally covers manifest.json itself; seal
 // response + deliver headers carry both digests and the ZIP sha256.
 const payload=await manifestOf(files);
 files.push({path:'MANIFEST.json',content:JSON.stringify({app:String(intent.title).slice(0,60),
  slug:intent.kind,kind:intent.kind,version:'1.0.0',sealedAt:new Date().toISOString(),
  manifestDigest:payload.digest,contentDigest:payload.digest,
  digestAlgorithm:'SHA-256 of JSON.stringify(sorted [{path,bytes,sha256}]) over payload files (MANIFEST.json excluded)',
  files:payload.entries},null,2)+'\n'});
 return files;
}

// ---------- preview bridge domain validation (phase 1) ----------
// preview_records is canonical for preview data. A bridge set of the app's
// records key is validated as a whole array against the workspace kind before
// any byte is written; invalid sets are rejected with kv unchanged.
const BRIDGE_MAX_KEYS=256, BRIDGE_MAX_TOTAL_BYTES=262144, BRIDGE_MAX_VALUE_BYTES=49152;
const byteLen=s=>enc.encode(s).length;
function validDateStr(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function validatePreviewRecords(row,arr){
 if(!Array.isArray(arr))return 'records value must be a JSON array';
 if(arr.length>1000)return 'records array exceeds 1000';
 const ids=new Set();
 for(const rec of arr){
  if(!rec||typeof rec!=='object'||Array.isArray(rec))return 'each record must be an object';
  if(typeof rec._id!=='string'||!rec._id||rec._id.length>128)return 'each record needs a string _id';
  if(ids.has(rec._id))return 'duplicate record _id '+rec._id;
  ids.add(rec._id);
  if(byteLen(JSON.stringify(rec))>16384)return 'record exceeds 16384 bytes';
  if(rec.quantity!==undefined&&(!Number.isFinite(Number(rec.quantity))||Number(rec.quantity)<0||Number(rec.quantity)>1000))
   return 'quantity out of range';
 }
 const yesterday=new Date(Date.now()-864e5).toISOString().slice(0,10);
 const kind=row.kind;
 if(kind==='garage-ledger'){
  const maxByVehicle=new Map();
  for(const r of arr){
   if(!String(r.vehicle||'').trim()||!validDateStr(r.date)||!String(r.type||'').trim()||
      !(Number(r.odometer)>=0)||!(Number(r.gallons)>=0)||!(Number(r.cost)>=0)||
      (r.type==='fuel'&&!(Number(r.gallons)>0)))
    return 'vehicle, date, type, odometer, gallons and cost must be valid (fuel needs gallons above 0)';
   const v=String(r.vehicle).trim().toLowerCase();
   if(Number(r.odometer)<(maxByVehicle.get(v)||0))return 'odometer regression for '+r.vehicle;
   maxByVehicle.set(v,Number(r.odometer));
  }
 }else if(kind==='lantern-catch'){
  for(const r of arr)if(!String(r.player||'').trim()||String(r.player).length>60||!(Number(r.score)>=0)||!Number.isInteger(Number(r.level))||Number(r.level)<1)
   return 'player, score and level must be valid';
 }else if(kind==='snake-game'){
  for(const r of arr)if(!String(r.player||'').trim()||String(r.player).length>60||!(Number(r.score)>=0)||!Number.isInteger(Number(r.length))||Number(r.length)<1)
   return 'player, score and length must be valid';
 }else if(kind==='trailhead-booking'){
  const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
  const taken=new Map();
  for(const r of arr){
   const status=r.status||'booked';
   if(!(r.gear in STOCK)||!validDateStr(r.date)||!Number.isInteger(Number(r.quantity))||Number(r.quantity)<1||!['booked','cancelled'].includes(status))
    return 'gear, date, whole quantity>=1 and status booked/cancelled required';
   if(status==='booked'){
    if(r.date<yesterday)return 'booked date is in the past';
    const k=r.gear+'|'+r.date;const n=(taken.get(k)||0)+Number(r.quantity);
    if(n>STOCK[r.gear])return 'insufficient stock that day for '+r.gear;
    taken.set(k,n);
   }
  }
 }else if(kind==='haircut-booking'){
  const slots=new Set();
  for(const r of arr){
   const status=r.status||'booked';
   if(!String(r.client||'').trim()||String(r.client).trim().length>60||
      !['Cut','Cut + beard','Color'].includes(r.service)||!['Sam','Jo','Rae'].includes(r.stylist)||
      !['09:00','10:00','11:00','13:00','14:00','15:00'].includes(r.time)||!validDateStr(r.date)||
      !['booked','cancelled'].includes(status))
    return 'client (max 60), known service/stylist/time, real date and status required';
   if(status==='booked'){
    if(r.date<yesterday)return 'booked date is in the past';
    const k=String(r.stylist).toLowerCase()+'|'+r.date+'|'+r.time;
    if(slots.has(k))return 'slot taken';
    slots.add(k);
   }
  }
 }else if(kind==='recipe-box'){
  for(const r of arr)if(!String(r.title||'').trim()||!String(r.ingredients||'').trim()||!String(r.steps||'').trim()||
      !Number.isInteger(Number(r.minutes))||Number(r.minutes)<1||Number(r.minutes)>1440)
   return 'title, ingredients, steps and whole minutes 1-1440 required';
 }else if(kind==='habit-tracker'){
  const seen=new Set();
  for(const r of arr){
   if(!String(r.habit||'').trim()||!validDateStr(r.date)||Date.parse(r.date)>Date.now()+86400000)
    return 'habit and a real, non-future date required';
   const k=String(r.habit).trim().toLowerCase()+'|'+r.date;
   if(seen.has(k))return 'already checked in that day';
   seen.add(k);
  }
 }else if(kind==='bakery-inventory'){
  for(const r of arr)if(!String(r.name||'').trim()||!(Number(r.quantity)>=0)||!String(r.unit||'').trim()||!(Number(r.reorderAt)>=0))
   return 'name, quantity, unit and reorderAt must be valid';
 }else{ // generic-crud: validate against the stored entity schema
  let entities=[];try{entities=JSON.parse(row.entities||'[]');}catch{}
  const fields=(entities[0]&&entities[0].fields)||[];
  for(const r of arr){
   for(const f of fields){
    const v=r[f.name];
    if(v===undefined||v===null||v===''){if(!f.optional)return f.name+' is required';continue;}
    if(f.type==='number'){if(typeof v==='boolean'||Array.isArray(v)||typeof v==='object'||!Number.isFinite(Number(v)))return f.name+' must be a number';
     if(f.name==='ph'&&(Number(v)<0||Number(v)>14))return 'pH must be between 0 and 14';
     if(/^(ammonia|nitrite|nitrate)$/.test(f.name)&&Number(v)<0)return f.name+' cannot be negative';}
    if(f.type==='boolean'&&!(typeof v==='boolean'||v==='true'||v==='false'))return f.name+' must be boolean';
    if(f.type==='date'&&!validDateStr(String(v)))return f.name+' must be a real date';
    if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v)))return f.name+' must be an email';
    if(f.type==='text'&&typeof v==='object')return f.name+' must be text';
   }
  }
 }
 return null;
}
// ---------- schema + routes ----------
let INDEX_STATUS='unknown';
async function ensureSchema(db){
 await db.batch([
  db.prepare(`CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,kind TEXT,title TEXT,theme TEXT,entities TEXT,state TEXT,manifest TEXT,manifest_json TEXT,owner TEXT,created INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS files(ws TEXT,path TEXT,content TEXT,sha TEXT,PRIMARY KEY(ws,path))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS versions(ws TEXT,n INTEGER,manifest TEXT,created INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS logs(ws TEXT,at INTEGER,line TEXT)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,ws TEXT,data TEXT,created INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS rate(ip TEXT,bucket TEXT,win INTEGER,count INTEGER,PRIMARY KEY(ip,bucket,win))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS preview_kv(ws TEXT,k TEXT,v TEXT,updated INTEGER,PRIMARY KEY(ws,k))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS preview_records(ws TEXT,id TEXT,data TEXT,created INTEGER,PRIMARY KEY(ws,id))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS bridge_idempotency(ws TEXT,idem TEXT,response TEXT,created INTEGER,request_hash TEXT,exp INTEGER,PRIMARY KEY(ws,idem))`),
 ]);
 // msg062 tables may exist without new columns; add if missing (idempotent-ish).
 for(const col of ['manifest_json TEXT','owner TEXT','approved_at INTEGER']){
  try{await db.prepare('ALTER TABLE workspaces ADD COLUMN '+col).run();}catch{}
 }
 for(const col of ['request_hash TEXT','exp INTEGER']){
  try{await db.prepare('ALTER TABLE bridge_idempotency ADD COLUMN '+col).run();}catch{}
 }
 for(const idx of [
  "CREATE UNIQUE INDEX IF NOT EXISTS records_slot_unique ON records(ws,lower(json_extract(data,'$.stylist')),json_extract(data,'$.date'),json_extract(data,'$.time')) WHERE json_extract(data,'$.status')='booked' AND json_extract(data,'$.stylist') IS NOT NULL",
  "CREATE UNIQUE INDEX IF NOT EXISTS records_habit_unique ON records(ws,lower(trim(json_extract(data,'$.habit'))),json_extract(data,'$.date')) WHERE json_extract(data,'$.habit') IS NOT NULL"]){
  try{await db.prepare(idx).run();if(INDEX_STATUS==='unknown')INDEX_STATUS='ok';}catch(e){INDEX_STATUS='failed: '+String(e&&e.message).slice(0,120);}
 }
}
const CONTENT_TYPES={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',md:'text/markdown; charset=utf-8',sql:'text/plain; charset=utf-8',json:'application/json'};
export default{async fetch(req,env){
 const url=new URL(req.url);
 if(req.method==='OPTIONS')return json({},200,corsFor(req));
 if(env.KILL_SWITCH==='off')return json({ok:false,error:'KILL_SWITCH_OFF'},503);
 if(url.pathname==='/health'){if(env.DB)await ensureSchema(env.DB);if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET'});return json({ok:true,service:'idirector-workspace-free',version:'063-wiring-38',clientGen:38,bridge:'messagechannel-v1',enabled:true,container:false,paid:false,auth_mode:(env.SUPABASE_URL?'supabase-jwt-jwks (bridge/bootstrap) + workspace-token (owner routes)':'workspace-token'),
  stack:['Workers Free','D1 Free'].concat(env.SUPABASE_URL?['Supabase Free (configured)']:[]),
  tokenConfigured:!!env.WORKSPACE_TOKEN,atomicIndexes:INDEX_STATUS,
  supabaseConfigured:!!env.SUPABASE_URL,
  supabaseJwtConfigured:!!env.SUPABASE_URL,previewRecordsCanonical:true,
  panelConnectedCriteria:'endpoint reachable + authed principal (workspace token or Supabase JWT); Supabase shown configured only when SUPABASE_URL is set'});}
 if(!env.DB)return json({ok:false,error:'D1_NOT_BOUND'},503);
 await ensureSchema(env.DB);
 const ip=req.headers.get('cf-connecting-ip')||'local';
 if(url.pathname==='/api/intent'){
  if(req.method!=='POST')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'POST'});
  if(await rateLimited(env.DB,ip,'intent',60))return json({ok:false,error:'RATE_LIMITED'},429,{'retry-after':'60'});
  const raw=await req.text();if(raw.length>65536)return json({ok:false,error:'body too large'},413);
  let b;try{b=JSON.parse(raw);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}
  return json(parseIntent(b.order));
 }
 if(await rateLimited(env.DB,ip,'general',240))return json({ok:false,error:'RATE_LIMITED'},429,{'retry-after':'60'});
 const me=await principal(req,env);
 if(url.pathname==='/api/entitlement'){if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405);if(!me)return json({ok:false,error:'AUTH_REQUIRED'},401,corsFor(req));return json({ok:true,owner:me.sub||me.id||null,plan:'test',licensed:false,sellingPaused:true,licenceGate:false,priceUsd:14.99,perpetual:true,note:'Licensing off in test mode; entitlement is server truth when selling resumes.'},200,corsFor(req));}
 let m;
 if(url.pathname==='/api/workspaces/latest-approved'&&req.method==='GET'){
  if(!me)return json({ok:false,error:'AUTH_REQUIRED'},401,corsFor(req));
  const row=await env.DB.prepare("SELECT * FROM workspaces WHERE owner=? AND state='approved' ORDER BY COALESCE(approved_at,created) DESC,created DESC LIMIT 1").bind(me.sub).first();
  if(!row)return json({ok:true,approvedRelease:null},200,corsFor(req));
  const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=? ORDER BY path').bind(row.id).all();
  const manifest=await manifestOf(f.results);
  if(manifest.digest!==row.manifest)return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored approved bytes drifted; recovery refused, never rebuilt.'},409,corsFor(req));
  return json({ok:true,approvedRelease:{workspace:row.id,kind:row.kind,title:row.title,manifestDigest:row.manifest,zipSha256:await shaHex(zipStored(f.results)),sealed:true,approved:true,manifest:manifest.entries,approvedAt:row.approved_at||null}},200,corsFor(req));
 }
 if(url.pathname==='/api/workspaces'&&req.method==='POST'){
  if(!me)return json({ok:false,error:'AUTH_REQUIRED',detail:'Bearer WORKSPACE_TOKEN (server secret) or Supabase JWT required. Fail closed; no token is baked into client code.'},401);
  if(await rateLimited(env.DB,ip,'create',20))return json({ok:false,error:'RATE_LIMITED'},429,{'retry-after':'60'});
  const raw=await req.text();if(raw.length>65536)return json({ok:false,error:'body too large'},413);let b;try{b=JSON.parse(raw);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}const intent=parseIntent(b.order);
  if(!intent.ok)return json(intent,422);
  const id=crypto.randomUUID();
  const files=await generateFiles(intent,id);
  const manifest=await manifestOf(files);
  await env.DB.prepare('INSERT INTO workspaces(id,kind,title,theme,entities,state,manifest,manifest_json,owner,created) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .bind(id,intent.kind,intent.title,intent.theme,JSON.stringify(intent.entities),'draft',manifest.digest,JSON.stringify(manifest.entries),me.sub,Date.now()).run();
  for(const f of files){
   await env.DB.prepare('INSERT INTO files VALUES(?,?,?,?)').bind(id,f.path,f.content,await shaHex(f.content)).run();
  }
  await env.DB.prepare('INSERT INTO versions VALUES(?,?,?,?)').bind(id,1,manifest.digest,Date.now()).run();
  await env.DB.prepare('INSERT INTO logs VALUES(?,?,?)').bind(id,Date.now(),'intent->schema->generate stored files kind='+intent.kind+' owner='+me.via).run();
  return json({ok:true,workspace:{id,kind:intent.kind,title:intent.title,entities:intent.entities},
   manifestDigest:manifest.digest,manifest:manifest.entries,state:'draft',bridge:'messagechannel-v1',
   files:manifest.entries.map(e=>e.path)});
 }
 // Stored-bytes preview: serves exactly the files table bytes. previewed = packaged.
 if(m=url.pathname.match(/^\/preview\/([\w-]+)(?:\/(.*))?$/)){
  const id=m[1];const rel=(m[2]||'index.html').replace(/^\/+/,'')||'index.html';
  const row=await env.DB.prepare('SELECT * FROM workspaces WHERE id=?').bind(id).first();
  if(!row)return new Response('not found',{status:404});
  if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET'});
  const isOwnerPrev=me&&(me.sub===row.owner||me.via==='workspace-token');
  const allowed=isOwnerPrev;
  if(!allowed)return json({ok:false,error:'PREVIEW_AUTH_REQUIRED',detail:'Owner bearer (token/Supabase JWT) required. Preview runs in Testing Room via MessageChannel bridge; no token is placed in preview.'},401);
  if(row.state==='rejected')return new Response('rejected release is not previewable',{status:403});
  if(rel==='index.html')return json({ok:false,error:'BRIDGE_REQUIRED',detail:'Open this app in the Testing Room preview (MessageChannel storage bridge). Direct preview would fall back to device storage.'},409);
  const f=await env.DB.prepare('SELECT content,sha FROM files WHERE ws=? AND path=?').bind(id,rel).first();
  if(!f)return new Response('not found',{status:404});
  const manifestEntry=(JSON.parse(row.manifest_json||'[]')).find(e=>e.path===rel);
  if(!manifestEntry||await shaHex(f.content)!==manifestEntry.sha256||f.sha!==manifestEntry.sha256)
   return json({ok:false,error:'STORED_BYTES_DRIFT',detail:'Stored bytes do not match the sealed manifest; refusing to serve.'},409);
  const ext=rel.split('.').pop();
  const headers={'content-type':CONTENT_TYPES[ext]||'text/plain; charset=utf-8',
   'x-content-sha256':f.sha,'x-manifest-digest':row.manifest,'x-content-type-options':'nosniff','x-robots-tag':'noindex',
   'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors https://getidirector.com",
   'cache-control':'no-store'};
  return new Response(f.content,{headers});
 }
 if(m=url.pathname.match(/^\/api\/workspaces\/([\w-]+)\/(records|logs|seal|approve|reject|deliver|manifest|preview-token|files|bootstrap|bridge)$/)){
  const[,id,action]=m;
  const row=await env.DB.prepare('SELECT * FROM workspaces WHERE id=?').bind(id).first();
  if(!row)return json({ok:false,error:'not found'},404,corsFor(req));
  const isOwner=me&&(me.sub===row.owner||me.via==='workspace-token');
  if(action==='records'){
   if(row.state==='rejected')return json({ok:false,error:'rejected release'},403,corsFor(req));
   if(!isOwner)return json({ok:false,error:'RECORDS_AUTH_REQUIRED',detail:'Owner bearer required; records are never public.'},401,corsFor(req));
   if(req.method==='GET'){const r=await env.DB.prepare('SELECT id,data FROM records WHERE ws=? ORDER BY created').bind(id).all();
    return json({records:r.results.map(x=>Object.assign({_id:x.id},JSON.parse(x.data)))},200,{...corsFor(req),'cache-control':'no-store'});}
   if(req.method==='POST'){
    if(await rateLimited(env.DB,ip,'records',120))return json({ok:false,error:'RATE_LIMITED'},429,{...corsFor(req),'retry-after':'60'});
    const rawRec=await req.text();if(rawRec.length>16384)return json({ok:false,error:'record too large'},413,corsFor(req));
    let b;try{b=JSON.parse(rawRec);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
    if(!b.data||typeof b.data!=='object'||Array.isArray(b.data))return json({ok:false,error:'data object required'},422,corsFor(req));
    if(b.data.quantity!==undefined&&(!Number.isFinite(Number(b.data.quantity))||Number(b.data.quantity)<0||Number(b.data.quantity)>1000))
     return json({ok:false,error:'quantity out of range'},422,corsFor(req));
    if(row.kind==='trailhead-booking'){
     if(!b.data.gear||!/^\d{4}-\d{2}-\d{2}$/.test(String(b.data.date||''))||isNaN(Date.parse(b.data.date))||new Date(b.data.date).toISOString().slice(0,10)!==b.data.date||!Number.isInteger(Number(b.data.quantity))||Number(b.data.quantity)<1)return json({ok:false,error:'gear, date and whole quantity>=1 required'},422,corsFor(req));
     if(b.data.date<new Date(Date.now()-864e5).toISOString().slice(0,10))return json({ok:false,error:'date is in the past'},422,corsFor(req));
     if(!b.data.status)b.data.status='booked';
     const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
     if(!(b.data.gear in STOCK))return json({ok:false,error:'unknown gear'},422,corsFor(req));
     const ex=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     const taken=ex.results.map(x=>JSON.parse(x.data)).filter(r=>r.gear===b.data.gear&&r.date===b.data.date&&r.status==='booked').reduce((n,r)=>n+Number(r.quantity||0),0);
     if(taken+Number(b.data.quantity||0)>STOCK[b.data.gear])return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
    }
    if(row.kind==='haircut-booking'){
     if(!String(b.data.client||'').trim()||String(b.data.client).trim().length>60||!b.data.stylist||!b.data.date||!b.data.time||isNaN(Date.parse(b.data.date))||new Date(b.data.date).toISOString().slice(0,10)!==b.data.date)return json({ok:false,error:'client name (max 60), stylist, a real date and time required'},422,corsFor(req));
     if(String(b.data.date)<new Date(Date.now()-864e5).toISOString().slice(0,10))return json({ok:false,error:'date is in the past'},422,corsFor(req));
     if(!['Cut','Cut + beard','Color'].includes(b.data.service)||!['Sam','Jo','Rae'].includes(b.data.stylist)||!['09:00','10:00','11:00','13:00','14:00','15:00'].includes(b.data.time))
      return json({ok:false,error:'unknown service, stylist or time'},422,corsFor(req));
     if(!b.data.status)b.data.status='booked';
     const ex=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     if(ex.results.map(x=>JSON.parse(x.data)).some(r=>String(r.stylist).toLowerCase()===String(b.data.stylist).toLowerCase()&&r.date===b.data.date&&r.time===b.data.time&&r.status==='booked'))
      return json({ok:false,error:'slot taken'},409,corsFor(req));
    }
    if(row.kind==='habit-tracker'){
     if(!b.data.habit||!/^\d{4}-\d{2}-\d{2}$/.test(String(b.data.date||''))||isNaN(Date.parse(b.data.date))||Date.parse(b.data.date)>Date.now()+86400000)return json({ok:false,error:'habit and a real, non-future date required'},422,corsFor(req));
     const ex=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     if(ex.results.map(x=>JSON.parse(x.data)).some(r=>String(r.habit).toLowerCase()===String(b.data.habit).toLowerCase()&&r.date===b.data.date))
      return json({ok:false,error:'already checked in that day'},409,corsFor(req));
    }
    if(row.kind==='garage-ledger'){
     if(!String(b.data.vehicle||'').trim()||!(Number(b.data.odometer)>=0)||!(Number(b.data.gallons)>=0)||!(Number(b.data.cost)>=0)||(b.data.type==='fuel'&&!(Number(b.data.gallons)>0)))
      return json({ok:false,error:'vehicle, odometer, gallons and cost must be valid'},422,corsFor(req));
     const exG=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     const maxOdo=Math.max(0,...exG.results.map(x=>JSON.parse(x.data))
      .filter(r=>String(r.vehicle).trim().toLowerCase()===String(b.data.vehicle).trim().toLowerCase()).map(r=>Number(r.odometer)||0));
     if(Number(b.data.odometer)<maxOdo)return json({ok:false,error:'odometer regression: below existing '+maxOdo+' for that vehicle'},422,corsFor(req));
    }
    if(row.kind==='recipe-box'&&(!b.data.title||!b.data.ingredients||!b.data.steps||!Number.isInteger(Number(b.data.minutes))||Number(b.data.minutes)<1||Number(b.data.minutes)>1440))
     return json({ok:false,error:'title and minutes 1-1440 required'},422,corsFor(req));
    if(row.kind==='generic-crud'||row.kind==='pantry-inventory'){delete b.data._id;const verr=validatePreviewRecords(row,[Object.assign({_id:'server-assigned'},b.data)]);if(verr)return json({ok:false,error:verr},422,corsFor(req));}
    const recId=crypto.randomUUID();
    try{
     if(row.kind==='trailhead-booking'&&b.data.status==='booked'){
      const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
      const res=await env.DB.prepare(`INSERT INTO records(id,ws,data,created) SELECT ?,?,?,?
       WHERE (SELECT COALESCE(SUM(CAST(json_extract(data,'$.quantity') AS INTEGER)),0) FROM records
        WHERE ws=? AND json_extract(data,'$.gear')=? AND json_extract(data,'$.date')=? AND json_extract(data,'$.status')='booked') + ? <= ?`)
       .bind(recId,id,JSON.stringify(b.data),Date.now(),id,b.data.gear,b.data.date,Number(b.data.quantity),STOCK[b.data.gear]).run();
      if(!res.meta||res.meta.changes!==1)return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
     }else{
      await env.DB.prepare('INSERT INTO records VALUES(?,?,?,?)').bind(recId,id,JSON.stringify(b.data),Date.now()).run();
     }
    }catch(e){
     if(/unique|constraint/i.test(String(e&&e.message)))return json({ok:false,error:row.kind==='habit-tracker'?'already checked in that day':'slot taken'},409,corsFor(req));
     throw e;
    }
    return json({ok:true,record:Object.assign({_id:recId},b.data)},200,{...corsFor(req),'cache-control':'no-store'});
   }
   if(req.method==='PUT'||req.method==='DELETE'){
    const rawU=await req.text();if(rawU.length>16384)return json({ok:false,error:'record too large'},413,corsFor(req));
    let b;try{b=JSON.parse(rawU);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
    if(!b.id)return json({ok:false,error:'id required'},422,corsFor(req));
    const ex=await env.DB.prepare('SELECT id,data FROM records WHERE ws=?').bind(id).all();
    const cur=ex.results.find(x=>x.id===b.id);
    if(!cur)return json({ok:false,error:'record not found'},404,corsFor(req));
    if(req.method==='DELETE'){
     await env.DB.prepare('DELETE FROM records WHERE id=? AND ws=?').bind(b.id,id).run();
     return json({ok:true,deleted:b.id},200,{...corsFor(req),'cache-control':'no-store'});
    }
    if(!b.data||typeof b.data!=='object'||Array.isArray(b.data))return json({ok:false,error:'data object required'},422,corsFor(req));
    const data={...b.data};delete data._id;delete data._local;
    const others=ex.results.filter(x=>x.id!==b.id).map(x=>JSON.parse(x.data));
    if(row.kind==='trailhead-booking'&&data.status==='booked'){
     const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
     if(!(data.gear in STOCK)||!Number.isInteger(Number(data.quantity))||Number(data.quantity)<1)
      return json({ok:false,error:'gear and whole quantity>=1 required'},422,corsFor(req));
     const taken=others.filter(r=>r.gear===data.gear&&r.date===data.date&&r.status==='booked').reduce((n,r)=>n+Number(r.quantity||0),0);
     if(taken+Number(data.quantity)>STOCK[data.gear])return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
    }
    if(row.kind==='haircut-booking'&&data.status==='booked'&&
     others.some(r=>String(r.stylist).toLowerCase()===String(data.stylist).toLowerCase()&&r.date===data.date&&r.time===data.time&&r.status==='booked'))
     return json({ok:false,error:'slot taken'},409,corsFor(req));
    if(row.kind==='habit-tracker'&&
     others.some(r=>String(r.habit).trim().toLowerCase()===String(data.habit||'').trim().toLowerCase()&&r.date===data.date))
     return json({ok:false,error:'already checked in that day'},409,corsFor(req));
    if(row.kind==='garage-ledger'){
     if(!String(data.vehicle||'').trim()||!(Number(data.odometer)>=0)||!(Number(data.gallons)>=0)||!(Number(data.cost)>=0)||(data.type==='fuel'&&!(Number(data.gallons)>0)))
      return json({ok:false,error:'vehicle, odometer, gallons and cost must be valid'},422,corsFor(req));
     const maxOdo=Math.max(0,...others.filter(r=>String(r.vehicle).trim().toLowerCase()===String(data.vehicle).trim().toLowerCase()).map(r=>Number(r.odometer)||0));
     if(Number(data.odometer)<maxOdo)return json({ok:false,error:'odometer regression: below existing '+maxOdo+' for that vehicle'},422,corsFor(req));
    }
    if(row.kind==='haircut-booking'&&
     (!String(data.client||'').trim()||String(data.client).trim().length>60||!['Cut','Cut + beard','Color'].includes(data.service)||!['Sam','Jo','Rae'].includes(data.stylist)||!['09:00','10:00','11:00','13:00','14:00','15:00'].includes(data.time)||!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date||''))||isNaN(Date.parse(data.date))||new Date(data.date).toISOString().slice(0,10)!==data.date||(data.status==='booked'&&String(data.date)<new Date(Date.now()-864e5).toISOString().slice(0,10))))
     return json({ok:false,error:'unknown service, stylist, time or past date'},422,corsFor(req));
    if(row.kind==='trailhead-booking'){
     const STOCK2={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
     if(!(data.gear in STOCK2)||!Number.isInteger(Number(data.quantity))||Number(data.quantity)<1||!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date||''))||isNaN(Date.parse(data.date))||new Date(data.date).toISOString().slice(0,10)!==data.date)
      return json({ok:false,error:'gear, whole quantity and a real date required'},422,corsFor(req));
     if(data.status==='booked'&&String(data.date)<new Date(Date.now()-864e5).toISOString().slice(0,10))
      return json({ok:false,error:'date is in the past'},422,corsFor(req));
    }
    if(row.kind==='habit-tracker'&&(!String(data.habit||'').trim()||!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date||''))||isNaN(Date.parse(data.date))||Date.parse(data.date)>Date.now()+86400000))
     return json({ok:false,error:'habit and a real, non-future date required'},422,corsFor(req));
    if(row.kind==='recipe-box'&&(!String(data.title||'').trim()||!String(data.ingredients||'').trim()||!String(data.steps||'').trim()||!Number.isInteger(Number(data.minutes))||Number(data.minutes)<1||Number(data.minutes)>1440))
     return json({ok:false,error:'title, ingredients, steps and whole minutes 1-1440 required'},422,corsFor(req));
    if(row.kind==='generic-crud'||row.kind==='pantry-inventory'){const verr=validatePreviewRecords(row,[Object.assign({_id:b.id},data)]);if(verr)return json({ok:false,error:verr},422,corsFor(req));}
    try{
     if(row.kind==='trailhead-booking'&&data.status==='booked'){
      const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
      const res=await env.DB.prepare(`UPDATE records SET data=? WHERE id=? AND ws=?
       AND (SELECT COALESCE(SUM(CAST(json_extract(data,'$.quantity') AS INTEGER)),0) FROM records
        WHERE ws=? AND id<>? AND json_extract(data,'$.gear')=? AND json_extract(data,'$.date')=? AND json_extract(data,'$.status')='booked') + ? <= ?`)
       .bind(JSON.stringify(data),b.id,id,id,b.id,data.gear,data.date,Number(data.quantity),STOCK[data.gear]).run();
      if(!res.meta||res.meta.changes!==1)return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
     }else{
      await env.DB.prepare('UPDATE records SET data=? WHERE id=? AND ws=?').bind(JSON.stringify(data),b.id,id).run();
     }
    }
    catch(e){if(/unique|constraint/i.test(String(e&&e.message)))
      return json({ok:false,error:row.kind==='habit-tracker'?'already checked in that day':'slot taken'},409,corsFor(req));throw e;}
    return json({ok:true,record:Object.assign({_id:b.id},data)},200,{...corsFor(req),'cache-control':'no-store'});
   }
   return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET,POST,PUT,DELETE',...corsFor(req)});
  }
  if(action==='files'){
   if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET',...corsFor(req)});
   if(!isOwner)return json({ok:false,error:'FILES_AUTH_REQUIRED',detail:'Stored files (incl. README/SQL) are owner-only.'},401,corsFor(req));
   if(row.state==='rejected')return json({ok:false,error:'rejected release'},403,corsFor(req));
   const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
   const manifest=await manifestOf(f.results);
   if(manifest.digest!==row.manifest)return json({ok:false,error:'MANIFEST_DRIFT'},409,corsFor(req));
   return json({ok:true,state:row.state,manifestDigest:row.manifest,manifest:manifest.entries,
    files:f.results,bridge:'messagechannel-v1',clientGen:(()=>{const a=f.results.find(x=>x.path==='app.js');const m=a&&a.content.match(/idirector-client-gen:(\d+)/);return m?Number(m[1]):0;})()},200,corsFor(req));
  }
  if(!isOwner)return json({ok:false,error:'OWNER_AUTH_REQUIRED',detail:'Bearer WORKSPACE_TOKEN or owning Supabase JWT required.'},401);
  if(['seal','approve','reject','preview-token'].includes(action)&&req.method!=='POST')
   return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'POST'});
  if(['logs','manifest','deliver'].includes(action)&&req.method!=='GET')
   return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET'});
  if(action==='logs'){const r=await env.DB.prepare('SELECT at,line FROM logs WHERE ws=? ORDER BY at').bind(id).all();return json({logs:r.results});}
  if(action==='manifest')return json({ok:true,state:row.state,manifestDigest:row.manifest,manifest:JSON.parse(row.manifest_json||'[]')});
  if(action==='preview-token')return json({ok:false,error:'BRIDGE_REQUIRED',detail:'Preview tokens are retired. Testing Room preview uses the MessageChannel storage bridge; parent holds the JWT.'},410);
  if(action==='bootstrap'||action==='bridge'){
   // Bridge surface: parent panel only, owning Supabase JWT verified via JWKS.
   // No workspace token, no token in preview, no Origin:null.
   if(!originAllowed(req))return json({ok:false,error:'ORIGIN_NOT_ALLOWED'},403,corsFor(req));
   if(!me||me.via!=='supabase-jwt-jwks'||me.sub!==row.owner)
    return json({ok:false,error:'BRIDGE_AUTH_REQUIRED',detail:'Owning Supabase JWT (JWKS-verified) required; parent panel holds the session.'},401,corsFor(req));
   if(row.state==='rejected')return json({ok:false,error:'rejected release'},403,corsFor(req));
  }
  if(action==='bootstrap'){
   if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET',...corsFor(req)});
   const kvRows=await env.DB.prepare('SELECT k,v FROM preview_kv WHERE ws=?').bind(id).all();
   const kv=Object.create(null);let total=0;
   for(const r of kvRows.results){kv[r.k]=r.v;total+=byteLen(r.k)+byteLen(r.v);}
   if(kvRows.results.length>BRIDGE_MAX_KEYS||total>BRIDGE_MAX_TOTAL_BYTES)
    return json({ok:false,error:'BRIDGE_SNAPSHOT_TOO_LARGE',detail:'Preview snapshot exceeds phase-1 caps; refusing to inject an oversized snapshot.'},413,corsFor(req));
   const recRows=await env.DB.prepare('SELECT id,data FROM preview_records WHERE ws=? ORDER BY created').bind(id).all();
   let records=recRows.results.map(x=>Object.assign({_id:x.id},JSON.parse(x.data)));
   const recordsKey='app-records:'+row.title;
   if(!(recordsKey in kv)){
    // Legacy seed: pre-bridge owner records appear once, only until the first
    // bridge write (idempotency row) makes preview_records canonical.
    const bridged=await env.DB.prepare('SELECT idem FROM bridge_idempotency WHERE ws=? LIMIT 1').bind(id).first();
    if(!bridged){
     const legacy=await env.DB.prepare('SELECT id,data FROM records WHERE ws=? ORDER BY created').bind(id).all();
     if(legacy.results.length){
      records=legacy.results.map(x=>Object.assign({_id:x.id},JSON.parse(x.data)));
      kv[recordsKey]=JSON.stringify(records);
     }
    }
   }
   return json({ok:true,manifestDigest:row.manifest,kv,records},200,{...corsFor(req),'cache-control':'no-store'});
  }
  if(action==='bridge'){
   if(req.method!=='POST')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'POST',...corsFor(req)});
   if(await rateLimited(env.DB,ip,'bridge',240))return json({ok:false,error:'RATE_LIMITED'},429,{...corsFor(req),'retry-after':'60'});
   const raw=await req.text();if(byteLen(raw)>65536)return json({ok:false,error:'BRIDGE_TOO_LARGE'},413,corsFor(req));
   let b;try{b=JSON.parse(raw);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
   const ops=['set','remove','clear'];
   const recordsKey='app-records:'+row.title;
   if(!b||typeof b!=='object'||Array.isArray(b)||!ops.includes(b.op)||typeof b.idempotencyKey!=='string'||!/^[A-Za-z0-9._-]{8,128}$/.test(b.idempotencyKey))
    return json({ok:false,error:'BRIDGE_SCHEMA',detail:'op set|remove|clear and idempotencyKey required.'},422,corsFor(req));
   if(b.op!=='clear'&&b.key!==recordsKey)
    return json({ok:false,error:'BRIDGE_SCHEMA',detail:'key must be the app records key for this workspace.'},422,corsFor(req));
   if(b.op==='set'&&(typeof b.value!=='string'||byteLen(b.value)>BRIDGE_MAX_VALUE_BYTES))
    return json({ok:false,error:'BRIDGE_SCHEMA',detail:'value string <=49152 bytes required.'},422,corsFor(req));
   let parsedRecords=null;
   if(b.op==='set'){
    try{parsedRecords=JSON.parse(b.value);}catch{return json({ok:false,error:'BRIDGE_DOMAIN',detail:'records value must be valid JSON.'},422,corsFor(req));}
    const domainError=validatePreviewRecords(row,parsedRecords);
    if(domainError)return json({ok:false,error:'BRIDGE_DOMAIN',detail:domainError},422,corsFor(req));
    const kvRows=await env.DB.prepare('SELECT k,v FROM preview_kv WHERE ws=?').bind(id).all();
    let count=0,total=0,seen=false;
    for(const r of kvRows.results){count++;if(r.k===b.key){seen=true;total+=byteLen(r.k)+byteLen(b.value);}else total+=byteLen(r.k)+byteLen(r.v);}
    if(!seen){count++;total+=byteLen(b.key)+byteLen(b.value);}
    if(count>BRIDGE_MAX_KEYS||total>BRIDGE_MAX_TOTAL_BYTES)
     return json({ok:false,error:'BRIDGE_QUOTA',detail:'Preview storage cap exceeded (256 keys / 256 KiB per workspace).'},413,corsFor(req));
   }
   const now=Date.now();
   const requestHash=await shaHex(JSON.stringify({op:b.op,key:b.key||null,value:b.value??null}));
   await env.DB.prepare('DELETE FROM bridge_idempotency WHERE ws=? AND exp<?').bind(id,now).run();
   const prior=await env.DB.prepare('SELECT response,request_hash,exp FROM bridge_idempotency WHERE ws=? AND idem=?').bind(id,b.idempotencyKey).first();
   if(prior){
    if(prior.request_hash!==requestHash)
     return json({ok:false,error:'IDEMPOTENCY_MISMATCH',detail:'Idempotency key was already used for a different bridge write.'},409,corsFor(req));
    return json(Object.assign(JSON.parse(prior.response),{idempotentReplay:true}),200,corsFor(req));
   }
   const ack={ok:true,op:b.op,key:b.key||null,ackedAt:now};
   const stmts=[];
   if(b.op==='set'){
    stmts.push(env.DB.prepare('INSERT INTO preview_kv VALUES(?,?,?,?) ON CONFLICT(ws,k) DO UPDATE SET v=excluded.v,updated=excluded.updated').bind(id,b.key,b.value,now));
    stmts.push(env.DB.prepare('DELETE FROM preview_records WHERE ws=?').bind(id));
    for(const rec of parsedRecords)
     stmts.push(env.DB.prepare('INSERT INTO preview_records VALUES(?,?,?,?)').bind(id,String(rec._id),JSON.stringify(rec),now));
   }else if(b.op==='remove'){
    stmts.push(env.DB.prepare('DELETE FROM preview_kv WHERE ws=? AND k=?').bind(id,b.key));
    stmts.push(env.DB.prepare('DELETE FROM preview_records WHERE ws=?').bind(id));
   }else{
    stmts.push(env.DB.prepare('DELETE FROM preview_kv WHERE ws=?').bind(id));
    stmts.push(env.DB.prepare('DELETE FROM preview_records WHERE ws=?').bind(id));
   }
   stmts.push(env.DB.prepare('INSERT INTO bridge_idempotency VALUES(?,?,?,?,?,?)').bind(id,b.idempotencyKey,JSON.stringify(ack),now,requestHash,now+7*24*3600*1000));
   try{await env.DB.batch(stmts);}
   catch(e){
    const again=await env.DB.prepare('SELECT response,request_hash,exp FROM bridge_idempotency WHERE ws=? AND idem=?').bind(id,b.idempotencyKey).first();
    if(again&&again.request_hash===requestHash)
     return json(Object.assign(JSON.parse(again.response),{idempotentReplay:true}),200,corsFor(req));
    if(again)return json({ok:false,error:'IDEMPOTENCY_MISMATCH',detail:'Idempotency key was already used for a different bridge write.'},409,corsFor(req));
    throw e;
   }
   return json(ack,200,corsFor(req));
  }
  if(action==='seal'){
   if(row.state==='rejected')return json({ok:false,error:'rejected release cannot seal'},409);
   if(row.state==='approved')return json({ok:false,error:'already approved'},409);
   // Recompute from stored bytes; seal only if identity still matches generation manifest.
   const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
   const manifest=await manifestOf(f.results);
   if(manifest.digest!==row.manifest)return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored bytes no longer match generation manifest; refusing to seal.'},409);
   await env.DB.prepare("UPDATE workspaces SET state='sealed' WHERE id=?").bind(id).run();
   const mf=f.results.find(x=>x.path==='MANIFEST.json');
   let contentDigest=null;try{contentDigest=mf?JSON.parse(mf.content).contentDigest:null;}catch{}
   return json({ok:true,state:'sealed',manifestDigest:row.manifest,contentDigest,manifest:manifest.entries,
    zipSha256:await shaHex(zipStored(f.results)),
    identity:'manifestDigest == MANIFEST.json manifestDigest == payload digest; zipSha256 is the delivered ZIP bytes'});
  }
  if(action==='approve'){
   const rawA=await req.text();if(rawA.length>4096)return json({ok:false,error:'body too large'},413);
   let b;try{b=JSON.parse(rawA);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}
   if(row.state!=='sealed')return json({ok:false,error:'seal first (state='+row.state+')'},409);
   if(!b.manifestDigest||!timingSafeEq(String(b.manifestDigest),row.manifest))
    return json({ok:false,error:'DIGEST_MISMATCH',detail:'Approval must name the exact sealed manifestDigest.'},409);
   if(!b.zipSha256)return json({ok:false,error:'ZIP_DIGEST_REQUIRED',detail:'Approval must bind the sealed zipSha256 from seal.'},409);
   {const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
    if(!timingSafeEq(String(b.zipSha256),await shaHex(zipStored(f.results))))
     return json({ok:false,error:'ZIP_DIGEST_MISMATCH'},409);}
   await env.DB.prepare("UPDATE workspaces SET state='approved',approved_at=? WHERE id=?").bind(Date.now(),id).run();
   await env.DB.prepare('INSERT INTO logs VALUES(?,?,?)').bind(id,Date.now(),'approved digest='+row.manifest+' actor='+me.sub).run();
   return json({ok:true,state:'approved',manifestDigest:row.manifest,zipSha256:b.zipSha256});
  }
  if(action==='reject'){
   const rawR=await req.text();if(rawR.length>4096)return json({ok:false,error:'body too large'},413);
   let rb;try{rb=JSON.parse(rawR);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}
   if(!rb.manifestDigest||!timingSafeEq(String(rb.manifestDigest),row.manifest))
    return json({ok:false,error:'DIGEST_MISMATCH',detail:'Reject must name the exact manifestDigest.'},409);
   if(!rb.reason||!String(rb.reason).trim())return json({ok:false,error:'REASON_REQUIRED',detail:'Reject must state a reason.'},422);
   if(row.state==='approved')return json({ok:false,error:'approved release cannot be rejected; create a new version'},409);
   if(row.state==='rejected')return json({ok:false,error:'already rejected'},409);
   await env.DB.prepare("UPDATE workspaces SET state='rejected' WHERE id=?").bind(id).run();
   await env.DB.prepare('INSERT INTO logs VALUES(?,?,?)').bind(id,Date.now(),'rejected digest='+row.manifest+' reason='+String(rb.reason).slice(0,200)+' actor='+me.sub).run();
   return json({ok:true,state:'rejected',manifestDigest:row.manifest,detail:'Rejected release: preview, records and delivery locked.'});
  }
  if(action==='deliver'){
   if(row.state!=='approved')return json({ok:false,error:'delivery locked until approval of exact manifest digest (state='+row.state+')'},403);
   const digest=url.searchParams.get('manifestDigest');
   if(!digest||!timingSafeEq(digest,row.manifest))return json({ok:false,error:'DIGEST_REQUIRED',detail:'Delivery must name the approved manifestDigest.'},409);
   const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
   const manifest=await manifestOf(f.results);
   if(manifest.digest!==row.manifest)return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored bytes drifted after approval; delivery refused, never rebuilt.'},409);
   const zip=zipStored(f.results);
   return new Response(zip,{headers:{'content-type':'application/zip',
    'content-disposition':'attachment; filename="'+row.kind+'-'+id.slice(0,8)+'.zip"',
    'x-manifest-digest':row.manifest,'x-zip-sha256':await shaHex(zip),'cache-control':'no-store',
    'access-control-allow-origin':'https://getidirector.com','access-control-expose-headers':'x-zip-sha256,x-manifest-digest','x-content-type-options':'nosniff'}});
  }
 }
 return json({ok:false,error:'not found'},404);
}};
