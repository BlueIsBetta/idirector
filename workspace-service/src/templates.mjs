// Per-kind generated apps. Each delivered server contains ONLY its own
// tables/routes (no shared all-domain interior). Buyer-clean: no internal
// stamps, no schema/order residue in delivered files.
const BASE_CSS = `
*{box-sizing:border-box}html,body{background:#070814}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:var(--text);background:radial-gradient(920px 520px at 12% -12%,rgba(99,102,241,.34),transparent 58%),radial-gradient(780px 460px at 108% 0%,rgba(56,189,248,.18),transparent 55%),linear-gradient(180deg,#070814,#0c1020 52%,#080914);min-height:100vh;overflow-x:hidden}
main{max-width:980px;margin:auto;padding:28px 18px 48px}h1{font-size:clamp(2rem,6vw,3.6rem);line-height:1.02;margin:.2em 0;letter-spacing:-.035em}.sub{color:var(--muted);max-width:62ch;line-height:1.55}
.hero{padding:28px;border:1px solid rgba(255,255,255,.16);border-radius:28px;background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.03)),var(--hero);box-shadow:0 28px 64px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.22);backdrop-filter:blur(18px) saturate(1.25)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:16px;margin-top:16px}.card{padding:20px;border:1px solid rgba(255,255,255,.16);border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.03)),var(--card);box-shadow:0 18px 40px rgba(0,0,0,.34),inset 0 1px 0 rgba(255,255,255,.18);backdrop-filter:blur(18px);transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s ease}
@media(hover:hover){.card:hover{transform:translateY(-4px);box-shadow:0 26px 50px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.28)}}
label{display:block;font-size:.85rem;color:var(--muted);margin:10px 0 5px}input,select,textarea{width:100%;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(8,10,22,.72);color:var(--text);font:inherit}
button{min-height:44px;padding:11px 18px;border:0;border-radius:999px;background:linear-gradient(135deg,var(--accent),var(--accent2));color:#160d02;font-weight:800;cursor:pointer;box-shadow:0 10px 26px rgba(0,0,0,.35),0 0 22px rgba(255,255,255,.08)}button.secondary{background:rgba(255,255,255,.12);color:var(--text);box-shadow:none}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.stat{font-size:2rem;font-weight:900;font-variant-numeric:tabular-nums}.muted{color:var(--muted)}.err{color:#ff8fa3}.ok{color:#6df0b2}
.tablewrap{overflow-x:auto}table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
canvas{width:100%;max-width:640px;aspect-ratio:4/3;border-radius:22px;border:1px solid var(--line);touch-action:none;display:block}
@media(max-width:430px){main{padding:18px 14px 40px}}
@media(max-width:340px){main{padding:16px 10px 36px}.hero,.card{padding:16px;border-radius:18px}button{flex:1}}
@media(prefers-reduced-motion:reduce){.card,button{transition:none;transform:none}}
`;
const THEMES = {
  'garage-ledger': `:root{color-scheme:dark;--bg:radial-gradient(900px 500px at 15% -10%,#134e4a,transparent),radial-gradient(800px 500px at 110% 10%,#7c2d12,transparent),#071312;--card:rgba(20,40,38,.72);--line:rgba(94,234,212,.22);--text:#ecfdf5;--muted:#a7c4bc;--accent:#f59e0b;--accent2:#ea580c;--hero:linear-gradient(145deg,rgba(13,84,74,.85),rgba(20,20,20,.55))}`,
  'lantern-catch': `:root{color-scheme:dark;--bg:radial-gradient(900px 600px at 50% -20%,#312e81,transparent),radial-gradient(700px 500px at 90% 110%,#831843,transparent),#070714;--card:rgba(30,27,75,.66);--line:rgba(196,181,253,.28);--text:#f5f3ff;--muted:#c4b5fd;--accent:#fbbf24;--accent2:#f472b6;--hero:linear-gradient(160deg,rgba(49,46,129,.9),rgba(20,10,40,.6))}`,
  'trailhead-booking': `:root{color-scheme:dark;--bg:radial-gradient(900px 500px at 10% -10%,#14532d,transparent),radial-gradient(800px 500px at 110% 0%,#713f12,transparent),#0a120b;--card:rgba(24,42,28,.72);--line:rgba(134,239,172,.22);--text:#f0fdf4;--muted:#b5cdb9;--accent:#84cc16;--accent2:#eab308;--hero:linear-gradient(145deg,rgba(20,83,45,.85),rgba(30,25,10,.55))}`,
  'generic-crud': `:root{color-scheme:dark;--bg:radial-gradient(900px 500px at 15% -10%,#1e3a8a,transparent),radial-gradient(800px 500px at 110% 10%,#581c87,transparent),#0a0f1e;--card:rgba(23,32,58,.72);--line:rgba(147,197,253,.22);--text:#eff6ff;--muted:#b3c3e6;--accent:#38bdf8;--accent2:#a78bfa;--hero:linear-gradient(145deg,rgba(30,58,138,.85),rgba(20,16,48,.55))}`,
};
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function page(title, sub, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(title)}</title><link rel="stylesheet" href="/styles.css"></head><body><main><section class="hero"><h1>${escHtml(title)}</h1><p class="sub">${escHtml(sub)}</p>${body}</section><div id="app"></div></main><script src="/app.js"></script></body></html>\n`;
}
const ESC_JS = `const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));\n`;

const GARAGE_HTML = (t) => page(t, 'Fuel, service and repair history for every vehicle — real totals and MPG from your stored records.', `
<form id="entry-form"><div class="grid">
<div><label>Vehicle<input name="vehicle" required value="Truck"></label></div>
<div><label>Date<input name="date" type="date" required></label></div>
<div><label>Type<select name="type"><option>fuel</option><option>service</option><option>repair</option><option>other</option></select></label></div>
<div><label>Odometer<input name="odometer" type="number" min="0" step="0.1" required></label></div>
<div><label>Gallons<input name="gallons" type="number" min="0" step="0.01" value="0"></label></div>
<div><label>Cost<input name="cost" type="number" min="0" step="0.01" required></label></div>
</div><label>Notes<textarea name="notes" rows="2"></textarea></label>
<div class="row"><button type="submit" id="add-btn">Add entry</button><a href="/api/export.csv"><button type="button" class="secondary">Export CSV</button></a></div>
<p id="msg" role="status"></p></form>
<div class="grid"><div class="card"><div class="muted">Total cost</div><div class="stat" id="total-cost">$0.00</div></div>
<div class="card"><div class="muted">Average MPG</div><div class="stat" id="mpg">—</div></div>
<div class="card"><label>Search<input id="search" placeholder="vehicle, type, notes"></label>
<label>Filter type<select id="filter"><option value="">All types</option><option>fuel</option><option>service</option><option>repair</option><option>other</option></select></label></div></div>
<div class="card" style="margin-top:16px"><div id="entries">Loading…</div></div>`);
const GARAGE_JS = ESC_JS + `
const $=s=>document.querySelector(s);let editing=null;
async function api(path,opts={}){const r=await fetch(path,{headers:{'content-type':'application/json'},...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||r.status);return d}
async function load(){const q=encodeURIComponent($('#search').value||'');const t=encodeURIComponent($('#filter').value||'');const {entries,totals}=await api('/api/entries?q='+q+'&type='+t);
 $('#total-cost').textContent='$'+totals.cost.toFixed(2);$('#mpg').textContent=totals.mpg?totals.mpg.toFixed(1):'—';
 $('#entries').innerHTML=entries.length?'<div class="tablewrap"><table><tr><th>Date</th><th>Vehicle</th><th>Type</th><th>Odometer</th><th>Cost</th><th>Notes</th><th></th></tr>'+entries.map(e=>'<tr><td>'+esc(e.date)+'</td><td>'+esc(e.vehicle)+'</td><td>'+esc(e.type)+'</td><td>'+esc(e.odometer)+'</td><td>$'+Number(e.cost).toFixed(2)+'</td><td>'+esc(e.notes)+'</td><td><button class="secondary" data-edit="'+e.id+'">Edit</button> <button class="secondary" data-del="'+e.id+'">Delete</button></td></tr>').join('')+'</table></div>':'<p class="muted">No entries yet. Add your first fuel or service record above.</p>';
 document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{await api('/api/entries/'+b.dataset.del,{method:'DELETE'});load()});
 document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const e=entries.find(x=>x.id==b.dataset.edit);editing=e.id;for(const k of['vehicle','date','type','odometer','gallons','cost','notes'])document.querySelector('[name='+k+']').value=e[k]??'';$('#add-btn').textContent='Save entry'});}
$('#entry-form').addEventListener('submit',async ev=>{ev.preventDefault();const body=Object.fromEntries(new FormData(ev.target));for(const k of['odometer','gallons','cost'])body[k]=Number(body[k]);
 try{await api(editing?'/api/entries/'+editing:'/api/entries',{method:editing?'PUT':'POST',body:JSON.stringify(body)});editing=null;$('#add-btn').textContent='Add entry';$('#msg').textContent='Saved.';$('#msg').className='ok';ev.target.reset();document.querySelector('[name=date]').value=new Date().toISOString().slice(0,10);load()}catch(e){$('#msg').textContent=e.message;$('#msg').className='err'}});
$('#search').addEventListener('input',load);$('#filter').addEventListener('change',load);
document.querySelector('[name=date]').value=new Date().toISOString().slice(0,10);load();
`;

const LANTERN_HTML = (t) => page(t, 'Slide the catcher, gather the falling lanterns, and dodge the storm orbs. Three lives, rising speed, saved best scores.', `
<div class="row"><button id="start">Start game</button><button id="pause" class="secondary">Pause</button><button id="restart" class="secondary">Restart</button></div>
<div class="grid"><div class="card"><div class="muted">Score</div><div class="stat" id="score">0</div></div>
<div class="card"><div class="muted">Lives</div><div class="stat" id="lives">3</div></div>
<div class="card"><div class="muted">Level</div><div class="stat" id="level">1</div></div></div>
<p id="status" role="status">Press Start, then move with mouse, touch, or arrow keys.</p>
<canvas id="game" width="640" height="480" aria-label="Lantern Catch game canvas"></canvas>
<div class="card" style="margin-top:16px"><h2>Best scores</h2><div id="scores">Loading…</div>
<label>Player name<input id="player" value="Player"></label><label>Fall speed<select id="speed"><option value="1">Gentle</option><option value="1.5" selected>Brisk</option><option value="2.2">Storm</option></select></label></div>`);
const LANTERN_JS = ESC_JS + `
const c=document.querySelector('#game'),x=c.getContext('2d');let state='ready',score=0,lives=3,level=1,catcher=280,items=[],last=0,spawn=0;
const $=s=>document.querySelector(s);
function hud(){$('#score').textContent=score;$('#lives').textContent=lives;$('#level').textContent=level}
function draw(){const g=x.createLinearGradient(0,0,0,480);g.addColorStop(0,'#1e1b4b');g.addColorStop(1,'#3b0764');x.fillStyle=g;x.fillRect(0,0,640,480);
 for(let i=0;i<70;i++){x.fillStyle='rgba(255,255,255,.65)';x.fillRect((i*97)%640,(i*57)%300,2,2)}
 x.fillStyle='rgba(254,243,199,.9)';x.beginPath();x.arc(560,64,30,0,7);x.fill();
 for(const it of items){const rg=x.createRadialGradient(it.x,it.y,2,it.x,it.y,30);rg.addColorStop(0,it.bad?'#d8b4fe':'#fff3b0');rg.addColorStop(1,'transparent');x.fillStyle=rg;x.beginPath();x.arc(it.x,it.y,30,0,7);x.fill();x.fillStyle=it.bad?'#7c3aed':'#f59e0b';x.beginPath();x.ellipse(it.x,it.y,13,18,0,0,7);x.fill();x.strokeStyle='rgba(0,0,0,.35)';x.stroke()}
 x.fillStyle='#f472b6';x.beginPath();x.roundRect(catcher-55,432,110,22,11);x.fill();x.fillStyle='#1e1b4b';x.fillRect(catcher-42,438,84,5)}
function step(t){if(state!=='playing')return;const dt=Math.min(50,t-last||16);last=t;spawn-=dt;
 if(spawn<=0){items.push({x:30+Math.random()*580,y:-25,bad:Math.random()<.22,v:(.12+level*.025)*Number($('#speed').value)});spawn=Math.max(280,650-level*35)}
 for(const it of items)it.y+=it.v*dt;
 items=items.filter(it=>{if(it.y>425&&it.y<465&&Math.abs(it.x-catcher)<62){if(it.bad){lives--;$('#status').textContent='Storm orb! '+lives+' lives left.'}else{score+=10;if(score%100===0)level++}hud();if(lives<=0)end();return false}
  if(it.y>500){if(!it.bad){lives--;hud();if(lives<=0)end()}return false}return true});
 draw();requestAnimationFrame(step)}
async function end(){state='over';$('#status').textContent='Game over — score '+score+'. Saving…';
 await fetch('/api/scores',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({player:$('#player').value,score,level})});loadScores();$('#status').textContent='Game over — score '+score+' saved. Press Restart.'}
async function loadScores(){const {scores}=await(await fetch('/api/scores')).json();$('#scores').innerHTML=scores.length?scores.map(s=>'<p>'+esc(s.player)+' — <strong>'+esc(s.score)+'</strong> (level '+esc(s.level)+')</p>').join(''):'<p class="muted">No scores yet.</p>'}
function reset(){score=0;lives=3;level=1;items=[];state='ready';hud();draw();$('#status').textContent='Fresh game ready. Press Start.'}
$('#start').onclick=()=>{if(state==='over')reset();state='playing';last=performance.now();$('#status').textContent='Playing — catch the lanterns, avoid the storm orbs.';requestAnimationFrame(step)};
$('#pause').onclick=()=>{if(state==='playing'){state='paused';$('#status').textContent='Paused — score '+score+', lives '+lives+'. Press Start to resume.'}};
$('#restart').onclick=reset;
c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect();catcher=(e.clientX-r.left)/r.width*640;draw()});
addEventListener('keydown',e=>{if(e.key==='ArrowLeft')catcher-=28;if(e.key==='ArrowRight')catcher+=28;catcher=Math.max(55,Math.min(585,catcher));draw()});
reset();loadScores();
`;

const TRAIL_HTML = (t) => page(t, 'Real gear, real stock, real bookings. Sign in, pick a date, and reserve exactly what is available — never more.', `
<div class="grid"><form class="card" id="auth-form"><h2>Account</h2><p id="who" class="muted">Not signed in.</p>
<label>Email<input name="email" type="email" required autocomplete="email"></label>
<label>Password<input name="password" type="password" required minlength="8" autocomplete="current-password"></label>
<div class="row"><button type="submit" data-mode="sign-in">Sign in</button><button type="submit" data-mode="sign-up" class="secondary">Create account</button><button type="button" id="sign-out" class="secondary">Sign out</button></div>
<p id="auth-msg" role="status"></p></form>
<form class="card" id="book-form"><h2>Reserve gear</h2><label>Gear<select name="itemId" id="gear"></select></label>
<label>Date<input name="date" type="date" required></label><label>Quantity<input name="quantity" type="number" min="1" value="1" required></label>
<button type="submit">Reserve</button><p id="book-msg" role="status"></p></form></div>
<div class="card" style="margin-top:16px"><h2>Gear &amp; stock</h2><div id="catalog">Loading…</div></div>
<div class="card" style="margin-top:16px"><h2>My bookings</h2><div id="mine">Sign in to see bookings.</div></div>`);
const TRAIL_JS = ESC_JS + `
const $=s=>document.querySelector(s);let mode='sign-in';
async function api(path,opts={}){const r=await fetch(path,{headers:{'content-type':'application/json'},...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||r.status);return d}
async function load(){const {items}=await api('/api/gear');$('#gear').innerHTML=items.map(i=>'<option value="'+i.id+'">'+esc(i.name)+' — $'+esc(i.pricePerDay)+'/day, stock '+esc(i.stock)+'</option>').join('');
 $('#catalog').innerHTML=items.map(i=>'<p><strong>'+esc(i.name)+'</strong> · stock '+esc(i.stock)+' · $'+esc(i.pricePerDay)+'/day</p>').join('');
 try{const {user,bookings}=await api('/api/me');$('#who').textContent='Signed in as '+user.email+' ('+user.role+')';
  $('#mine').innerHTML=bookings.length?bookings.map(b=>'<p>'+esc(b.date)+' · '+esc(b.quantity)+' × '+esc(b.name)+' · '+esc(b.status)+(b.status==='booked'?' <button class="secondary" data-cancel="'+b.id+'">Cancel</button>':'')+'</p>').join(''):'<p class="muted">No bookings yet.</p>';
  document.querySelectorAll('[data-cancel]').forEach(btn=>btn.onclick=async()=>{await api('/api/bookings/'+btn.dataset.cancel,{method:'DELETE'});load()});
 }catch{$('#who').textContent='Not signed in.';$('#mine').textContent='Sign in to see bookings.'}}
document.querySelectorAll('#auth-form [data-mode]').forEach(b=>b.onclick=()=>mode=b.dataset.mode);
$('#auth-form').addEventListener('submit',async e=>{e.preventDefault();const body=Object.fromEntries(new FormData(e.target));
 try{await api('/api/'+mode,{method:'POST',body:JSON.stringify(body)});$('#auth-msg').textContent='Welcome.';$('#auth-msg').className='ok';load()}catch(err){$('#auth-msg').textContent=err.message;$('#auth-msg').className='err'}});
$('#sign-out').onclick=async()=>{await api('/api/sign-out',{method:'POST',body:'{}'});load()};
$('#book-form').addEventListener('submit',async e=>{e.preventDefault();const body=Object.fromEntries(new FormData(e.target));body.itemId=Number(body.itemId);body.quantity=Number(body.quantity);
 try{const d=await api('/api/bookings',{method:'POST',body:JSON.stringify(body)});$('#book-msg').textContent='Booked — '+d.booking.quantity+' × '+d.booking.name+' on '+d.booking.date+'.';$('#book-msg').className='ok';load()}catch(err){$('#book-msg').textContent=err.message;$('#book-msg').className='err'}});
document.querySelector('[name=date]').value=new Date(Date.now()+864e5).toISOString().slice(0,10);load();
`;

function crudHtml(intent) {
  const e = intent.entities[0];
  const fields = e.fields.map((f) => {
    const type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : 'text';
    const input = f.type === 'boolean'
      ? `<select name="${f.name}"><option value="true">Yes</option><option value="false">No</option></select>`
      : `<input name="${f.name}" type="${type}" ${f.required ? 'required' : ''}>`;
    return `<div><label>${escHtml(f.name)}${input}</label></div>`;
  }).join('');
  const auth = intent.auth ? `<form class="card" id="auth-form"><h2>Account</h2><p id="who" class="muted">Not signed in.</p>
<label>Email<input name="email" type="email" required></label><label>Password<input name="password" type="password" required minlength="8"></label>
<div class="row"><button type="submit" data-mode="sign-in">Sign in</button><button type="submit" data-mode="sign-up" class="secondary">Create account</button><button type="button" id="sign-out" class="secondary">Sign out</button></div><p id="auth-msg" role="status"></p></form>` : '';
  return page(intent.title, `${e.name} records — create, search, edit, delete and export, saved in your database.`,
    `${auth}<form id="rec-form"><div class="grid">${fields}</div>
<div class="row"><button type="submit" id="add-btn">Add ${escHtml(e.name)}</button><a href="/api/export.csv"><button type="button" class="secondary">Export CSV</button></a></div><p id="msg" role="status"></p></form>
<div class="card" style="margin-top:16px"><label>Search<input id="search"></label><div id="records">Loading…</div></div>`);
}
function crudJs(intent) {
  return ESC_JS + `
const FIELDS=${JSON.stringify(intent.entities[0].fields)};const AUTH=${intent.auth ? 'true' : 'false'};
const $=s=>document.querySelector(s);let editing=null,mode='sign-in';
async function api(path,opts={}){const r=await fetch(path,{headers:{'content-type':'application/json'},...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||r.status);return d}
async function load(){try{const q=encodeURIComponent($('#search').value||'');const {records}=await api('/api/records?q='+q);
 $('#records').innerHTML=records.length?'<div class="tablewrap"><table><tr>'+FIELDS.map(f=>'<th>'+esc(f.name)+'</th>').join('')+'<th></th></tr>'+records.map(r=>'<tr>'+FIELDS.map(f=>'<td>'+esc(r.data[f.name])+'</td>').join('')+'<td><button class="secondary" data-edit="'+r.id+'">Edit</button> <button class="secondary" data-del="'+r.id+'">Delete</button></td></tr>').join('')+'</table></div>':'<p class="muted">No records yet.</p>';
 document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{await api('/api/records/'+b.dataset.del,{method:'DELETE'});load()});
 document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const r=records.find(x=>x.id==b.dataset.edit);editing=r.id;for(const f of FIELDS)document.querySelector('[name='+f.name+']').value=r.data[f.name]??'';$('#add-btn').textContent='Save'});}catch(e){$('#records').innerHTML='<p class="err">'+esc(e.message)+'</p>'}}
$('#rec-form').addEventListener('submit',async ev=>{ev.preventDefault();const body=Object.fromEntries(new FormData(ev.target));
 for(const f of FIELDS){if(f.type==='number')body[f.name]=Number(body[f.name]);if(f.type==='boolean')body[f.name]=body[f.name]==='true'}
 try{await api(editing?'/api/records/'+editing:'/api/records',{method:editing?'PUT':'POST',body:JSON.stringify(body)});editing=null;$('#add-btn').textContent='Add';$('#msg').textContent='Saved.';$('#msg').className='ok';ev.target.reset();load()}catch(e){$('#msg').textContent=e.message;$('#msg').className='err'}});
$('#search').addEventListener('input',load);
if(AUTH){document.querySelectorAll('#auth-form [data-mode]').forEach(b=>b.onclick=()=>mode=b.dataset.mode);
 $('#auth-form').addEventListener('submit',async e=>{e.preventDefault();try{const d=await api('/api/'+mode,{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});$('#who').textContent='Signed in as '+d.user.email;load()}catch(err){$('#auth-msg').textContent=err.message;$('#auth-msg').className='err'}});
 $('#sign-out').onclick=async()=>{await api('/api/sign-out',{method:'POST',body:'{}'});$('#who').textContent='Not signed in.';load()};}
load();
`;
}

// ---- Per-kind server generation: only that kind's tables/routes ship. ----
const SERVER_HEAD = `
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const db = new DatabaseSync(join(root, 'data.db'));
db.exec('PRAGMA journal_mode=WAL;');
const send = (res, code, body, type='application/json', extra={}) => { res.writeHead(code, {'content-type': type, ...extra}); res.end(type==='application/json' ? JSON.stringify(body) : body); };
const readBody = async req => { let s=''; for await (const ch of req) { s += ch; if (s.length > 1e6) throw new Error('body too large'); } return s ? JSON.parse(s) : {}; };
const hashPw = pw => { const salt = randomBytes(16).toString('hex'); return salt + ':' + scryptSync(pw, salt, 32).toString('hex'); };
const checkPw = (pw, stored) => { const [salt, h] = String(stored).split(':'); if(!salt||!h) return false; return timingSafeEqual(scryptSync(pw, salt, 32), Buffer.from(h, 'hex')); };
const sessionUser = req => { const m = /(?:^|; )session=([a-f0-9]+)/.exec(req.headers.cookie || ''); if (!m) return null; return db.prepare('SELECT users.* FROM sessions JOIN users ON users.id=sessions.userId WHERE token=?').get(m[1]) || null; };
async function authRoute(req, res, url) {
  const b = await readBody(req);
  if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(b.email||'') || (b.password||'').length < 8) return send(res,400,{error:'Valid email and password of 8+ characters required.'});
  let user = db.prepare('SELECT * FROM users WHERE email=?').get(b.email);
  if (url.pathname === '/api/sign-up') {
    if (user) return send(res,409,{error:'Account already exists. Sign in instead.'});
    const role = process.env.ADMIN_EMAIL && b.email === process.env.ADMIN_EMAIL ? 'admin' : 'customer';
    const r = db.prepare('INSERT INTO users(email,passwordHash,role) VALUES(?,?,?)').run(b.email, hashPw(b.password), role);
    user = { id: Number(r.lastInsertRowid), email: b.email, role };
  } else if (!user || !checkPw(b.password, user.passwordHash)) return send(res,401,{error:'Email or password is incorrect.'});
  const token = randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions(token,userId) VALUES(?,?)').run(token, user.id);
  return send(res,200,{user:{email:user.email,role:user.role}},'application/json',{'set-cookie':'session='+token+'; HttpOnly; SameSite=Lax; Path=/'});
}
function signOut(req, res) {
  const m = /(?:^|; )session=([a-f0-9]+)/.exec(req.headers.cookie||'');
  if (m) db.prepare('DELETE FROM sessions WHERE token=?').run(m[1]);
  return send(res,200,{ok:true},'application/json',{'set-cookie':'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});
}
const csvCell = v => '"' + String(v ?? '').replace(/"/g,'""') + '"';
`;
const SERVER_TAIL = `
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    console.log(req.method, url.pathname);
    if (url.pathname === '/health') return send(res, 200, { ok: true, kind: KIND });
    if (url.pathname === '/' || url.pathname === '/index.html') return send(res, 200, await readFile(join(root,'public/index.html'),'utf8'), 'text/html');
    if (url.pathname === '/styles.css') return send(res, 200, await readFile(join(root,'public/styles.css'),'utf8'), 'text/css');
    if (url.pathname === '/app.js') return send(res, 200, await readFile(join(root,'public/app.js'),'utf8'), 'text/javascript');
    const handled = await routes(req, res, url);
    if (!handled) return send(res,404,{error:'Not found'});
  } catch (e) { console.error('ERROR', e.stack); return send(res,500,{error:'Server error'}); }
});
server.listen(process.env.PORT || 0, '127.0.0.1', () => console.log('LISTENING', server.address().port));
`;

const GARAGE_SERVER = `
const KIND = 'garage-ledger';
db.exec('CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY, vehicle TEXT, date TEXT, type TEXT, odometer REAL, gallons REAL, cost REAL, notes TEXT);');
const validEntry = b => b && typeof b.vehicle==='string' && b.vehicle.trim() && /^\\d{4}-\\d{2}-\\d{2}$/.test(b.date||'') && ['fuel','service','repair','other'].includes(b.type) && Number.isFinite(b.odometer) && b.odometer>=0 && Number.isFinite(b.gallons) && b.gallons>=0 && Number.isFinite(b.cost) && b.cost>=0;
async function routes(req, res, url) {
  if (url.pathname === '/api/entries' && req.method === 'GET') {
    const q = '%' + (url.searchParams.get('q') || '') + '%';
    const type = url.searchParams.get('type') || '';
    const entries = db.prepare('SELECT * FROM entries WHERE (vehicle LIKE ? OR type LIKE ? OR notes LIKE ?) AND (? = \\'\\' OR type = ?) ORDER BY date, odometer').all(q,q,q,type,type);
    const all = db.prepare('SELECT * FROM entries ORDER BY odometer').all();
    const cost = all.reduce((a,e)=>a+e.cost,0);
    const fuel = all.filter(e=>e.type==='fuel' && e.gallons>0);
    let mpg = null;
    if (fuel.length > 1) { const miles = fuel[fuel.length-1].odometer - fuel[0].odometer; const gal = fuel.slice(1).reduce((a,e)=>a+e.gallons,0); if (gal>0 && miles>0) mpg = miles/gal; }
    send(res, 200, { entries, totals: { cost, mpg } }); return true;
  }
  if (url.pathname === '/api/entries' && req.method === 'POST') {
    const b = await readBody(req);
    if (!validEntry(b)) { send(res,400,{error:'Invalid entry: vehicle, date, valid type and non-negative numbers required.'}); return true; }
    const r = db.prepare('INSERT INTO entries(vehicle,date,type,odometer,gallons,cost,notes) VALUES(?,?,?,?,?,?,?)').run(b.vehicle,b.date,b.type,b.odometer,b.gallons,b.cost,String(b.notes||''));
    send(res, 201, { id: Number(r.lastInsertRowid) }); return true;
  }
  const m = /^\\/api\\/entries\\/(\\d+)$/.exec(url.pathname);
  if (m && req.method === 'PUT') {
    const b = await readBody(req);
    if (!validEntry(b)) { send(res,400,{error:'Invalid entry: vehicle, date, valid type and non-negative numbers required.'}); return true; }
    const r = db.prepare('UPDATE entries SET vehicle=?,date=?,type=?,odometer=?,gallons=?,cost=?,notes=? WHERE id=?').run(b.vehicle,b.date,b.type,b.odometer,b.gallons,b.cost,String(b.notes||''),m[1]);
    if (!r.changes) { send(res,404,{error:'Entry not found.'}); return true; }
    send(res,200,{ok:true}); return true;
  }
  if (m && req.method === 'DELETE') { db.prepare('DELETE FROM entries WHERE id=?').run(m[1]); send(res,200,{ok:true}); return true; }
  if (url.pathname === '/api/export.csv') {
    const rows = db.prepare('SELECT * FROM entries ORDER BY date').all();
    const csv = 'vehicle,date,type,odometer,gallons,cost,notes\\n' + rows.map(r=>[r.vehicle,r.date,r.type,r.odometer,r.gallons,r.cost,r.notes||''].map(csvCell).join(',')).join('\\n');
    send(res,200,csv,'text/csv'); return true;
  }
  return false;
}
`;
const LANTERN_SERVER = `
const KIND = 'lantern-catch';
db.exec('CREATE TABLE IF NOT EXISTS scores(id INTEGER PRIMARY KEY, player TEXT, score INTEGER, level INTEGER, createdAt TEXT);');
async function routes(req, res, url) {
  if (url.pathname === '/api/scores' && req.method === 'GET') { send(res,200,{scores: db.prepare('SELECT * FROM scores ORDER BY score DESC LIMIT 10').all()}); return true; }
  if (url.pathname === '/api/scores' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b.player || !Number.isInteger(b.score) || b.score < 0) { send(res,400,{error:'Invalid score.'}); return true; }
    db.prepare('INSERT INTO scores(player,score,level,createdAt) VALUES(?,?,?,?)').run(String(b.player).slice(0,40), b.score, Math.max(1, Math.floor(b.level||1)), new Date().toISOString());
    send(res,201,{ok:true}); return true;
  }
  return false;
}
`;
const TRAIL_SERVER = `
const KIND = 'trailhead-booking';
db.exec('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, passwordHash TEXT, role TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, userId INTEGER); CREATE TABLE IF NOT EXISTS gear(id INTEGER PRIMARY KEY, name TEXT, stock INTEGER, pricePerDay REAL); CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, userId INTEGER, itemId INTEGER, date TEXT, quantity INTEGER, status TEXT);');
if (db.prepare('SELECT COUNT(*) c FROM gear').get().c === 0) {
  const ins = db.prepare('INSERT INTO gear(name,stock,pricePerDay) VALUES(?,?,?)');
  ins.run('Trail tent (2-person)', 3, 18); ins.run('Bear canister', 5, 6); ins.run('Trekking poles', 8, 5);
}
async function routes(req, res, url) {
  if ((url.pathname === '/api/sign-up' || url.pathname === '/api/sign-in') && req.method === 'POST') { await authRoute(req,res,url); return true; }
  if (url.pathname === '/api/sign-out' && req.method === 'POST') { signOut(req,res); return true; }
  if (url.pathname === '/api/gear') { send(res,200,{items: db.prepare('SELECT * FROM gear ORDER BY id').all()}); return true; }
  if (url.pathname === '/api/me') {
    const user = sessionUser(req); if(!user){ send(res,401,{error:'Sign in required.'}); return true; }
    const bookings = db.prepare('SELECT bookings.*, gear.name FROM bookings JOIN gear ON gear.id=bookings.itemId WHERE userId=? ORDER BY date').all(user.id);
    send(res,200,{user:{email:user.email,role:user.role},bookings}); return true;
  }
  if (url.pathname === '/api/bookings' && req.method === 'POST') {
    const user = sessionUser(req); if(!user){ send(res,401,{error:'Sign in required.'}); return true; }
    const b = await readBody(req); const item = db.prepare('SELECT * FROM gear WHERE id=?').get(b.itemId);
    if(!item){ send(res,404,{error:'Gear not found.'}); return true; }
    if(!Number.isInteger(b.quantity) || b.quantity<1 || !/^\\d{4}-\\d{2}-\\d{2}$/.test(b.date||'') || b.date < new Date().toISOString().slice(0,10)) { send(res,400,{error:'Quantity must be 1+ and date must not be in the past.'}); return true; }
    const used = db.prepare("SELECT COALESCE(SUM(quantity),0) s FROM bookings WHERE itemId=? AND date=? AND status='booked'").get(b.itemId,b.date).s;
    if (used + b.quantity > item.stock) { send(res,409,{error:'Only '+(item.stock-used)+' left of '+item.name+' on '+b.date+'. Nothing was saved.'}); return true; }
    const r = db.prepare("INSERT INTO bookings(userId,itemId,date,quantity,status) VALUES(?,?,?,?,'booked')").run(user.id,b.itemId,b.date,b.quantity);
    send(res,201,{booking:{id:Number(r.lastInsertRowid),name:item.name,date:b.date,quantity:b.quantity}}); return true;
  }
  const m = /^\\/api\\/bookings\\/(\\d+)$/.exec(url.pathname);
  if (m && req.method === 'DELETE') {
    const user = sessionUser(req); if(!user){ send(res,401,{error:'Sign in required.'}); return true; }
    const r = db.prepare("UPDATE bookings SET status='cancelled' WHERE id=? AND userId=? AND status='booked'").run(m[1],user.id);
    if (!r.changes) { send(res,404,{error:'Booking not found.'}); return true; }
    send(res,200,{ok:true}); return true;
  }
  return false;
}
`;
function crudServer(intent) {
  return `
const KIND = 'generic-crud';
const FIELDS = ${JSON.stringify(intent.entities[0].fields)};
const AUTH = ${intent.auth ? 'true' : 'false'};
db.exec('CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY, ownerId INTEGER, data TEXT);' + (AUTH ? ' CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, passwordHash TEXT, role TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, userId INTEGER);' : ''));
function validate(b) {
  if (!b || typeof b !== 'object') return 'Record object required.';
  for (const k of Object.keys(b)) if (!FIELDS.some(f => f.name === k)) return 'Unknown field: ' + k;
  for (const f of FIELDS) {
    const v = b[f.name];
    if (v === undefined || v === null || v === '') { if (f.required) return f.name + ' is required.'; continue; }
    if (f.type === 'number' && !Number.isFinite(v)) return f.name + ' must be a number.';
    if (f.type === 'boolean' && typeof v !== 'boolean') return f.name + ' must be true/false.';
    if (f.type === 'date' && !/^\\d{4}-\\d{2}-\\d{2}$/.test(v)) return f.name + ' must be a date.';
    if (f.type === 'email' && !/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(v)) return f.name + ' must be an email.';
    if (f.type === 'text' && typeof v !== 'string') return f.name + ' must be text.';
  }
  return null;
}
async function routes(req, res, url) {
  if (AUTH && (url.pathname === '/api/sign-up' || url.pathname === '/api/sign-in') && req.method === 'POST') { await authRoute(req,res,url); return true; }
  if (AUTH && url.pathname === '/api/sign-out' && req.method === 'POST') { signOut(req,res); return true; }
  const user = AUTH ? sessionUser(req) : null;
  if (url.pathname.startsWith('/api/records') || url.pathname === '/api/export.csv') {
    if (AUTH && !user) { send(res,401,{error:'Sign in required.'}); return true; }
    const owner = user ? user.id : 0;
    if (url.pathname === '/api/records' && req.method === 'GET') {
      const q = (url.searchParams.get('q') || '').toLowerCase();
      let records = db.prepare('SELECT * FROM records WHERE ownerId=? ORDER BY id').all(owner).map(r => ({ id: r.id, data: JSON.parse(r.data) }));
      if (q) records = records.filter(r => JSON.stringify(r.data).toLowerCase().includes(q));
      send(res,200,{records}); return true;
    }
    if (url.pathname === '/api/records' && req.method === 'POST') {
      const b = await readBody(req); const err = validate(b);
      if (err) { send(res,400,{error:err}); return true; }
      const r = db.prepare('INSERT INTO records(ownerId,data) VALUES(?,?)').run(owner, JSON.stringify(b));
      send(res,201,{id:Number(r.lastInsertRowid)}); return true;
    }
    const m = /^\\/api\\/records\\/(\\d+)$/.exec(url.pathname);
    if (m && req.method === 'PUT') {
      const b = await readBody(req); const err = validate(b);
      if (err) { send(res,400,{error:err}); return true; }
      const r = db.prepare('UPDATE records SET data=? WHERE id=? AND ownerId=?').run(JSON.stringify(b), m[1], owner);
      if (!r.changes) { send(res,404,{error:'Record not found.'}); return true; }
      send(res,200,{ok:true}); return true;
    }
    if (m && req.method === 'DELETE') {
      const r = db.prepare('DELETE FROM records WHERE id=? AND ownerId=?').run(m[1], owner);
      if (!r.changes) { send(res,404,{error:'Record not found.'}); return true; }
      send(res,200,{ok:true}); return true;
    }
    if (url.pathname === '/api/export.csv') {
      const records = db.prepare('SELECT * FROM records WHERE ownerId=? ORDER BY id').all(owner).map(r => JSON.parse(r.data));
      const csv = FIELDS.map(f=>f.name).join(',') + '\\n' + records.map(r => FIELDS.map(f=>csvCell(r[f.name])).join(',')).join('\\n');
      send(res,200,csv,'text/csv'); return true;
    }
  }
  return false;
}
`;
}
const MIGRATIONS = {
  'garage-ledger': 'CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY, vehicle TEXT, date TEXT, type TEXT, odometer REAL, gallons REAL, cost REAL, notes TEXT);\n',
  'lantern-catch': 'CREATE TABLE IF NOT EXISTS scores(id INTEGER PRIMARY KEY, player TEXT, score INTEGER, level INTEGER, createdAt TEXT);\n',
  'trailhead-booking': 'CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, passwordHash TEXT, role TEXT);\nCREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, userId INTEGER);\nCREATE TABLE IF NOT EXISTS gear(id INTEGER PRIMARY KEY, name TEXT, stock INTEGER, pricePerDay REAL);\nCREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, userId INTEGER, itemId INTEGER, date TEXT, quantity INTEGER, status TEXT);\n',
};
export function generateFiles(intent) {
  const pages = {
    'garage-ledger': [GARAGE_HTML(intent.title), GARAGE_JS, GARAGE_SERVER],
    'lantern-catch': [LANTERN_HTML(intent.title), LANTERN_JS, LANTERN_SERVER],
    'trailhead-booking': [TRAIL_HTML(intent.title), TRAIL_JS, TRAIL_SERVER],
    'generic-crud': [crudHtml(intent), crudJs(intent), crudServer(intent)],
  };
  const [html, js, server] = pages[intent.kind];
  const migration = intent.kind === 'generic-crud'
    ? 'CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY, ownerId INTEGER, data TEXT);\n' + (intent.auth ? MIGRATIONS['trailhead-booking'].split('\n').slice(0, 2).join('\n') + '\n' : '')
    : MIGRATIONS[intent.kind];
  return {
    'package.json': JSON.stringify({ name: intent.slug, version: '1.0.0', private: true, type: 'module', scripts: { start: 'node src/server.mjs' }, dependencies: {} }, null, 2) + '\n',
    'package-lock.json': JSON.stringify({ name: intent.slug, version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: intent.slug, version: '1.0.0' } } }, null, 2) + '\n',
    'app.json': JSON.stringify({ title: intent.title, kind: intent.kind, version: '1.0.0' }, null, 2) + '\n',
    'migrations/001_init.sql': migration,
    'public/index.html': html,
    'public/styles.css': THEMES[intent.kind] + BASE_CSS,
    'public/app.js': js,
    'src/server.mjs': SERVER_HEAD + server + SERVER_TAIL,
    'README.md': `# ${intent.title}\n\nRun: \`node src/server.mjs\` (PORT env optional). Data persists in data.db.\n`,
    '.gitignore': 'data.db\ndata.db-wal\ndata.db-shm\nnode_modules/\n',
  };
}
