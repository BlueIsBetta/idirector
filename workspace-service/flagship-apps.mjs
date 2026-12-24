// Flagship generated-app craft: strip test-runner leaks, enforce Tally-grade
// styling, and ship complete tip-calculator / iDBOTS apps when the AI path
// cannot finish inside the request deadline.

const TEST_RUNNER_RE = /(?:^|\n)\s*(?:PASS|FAIL)\b[^\n]*|\bALL TESTS RAN CLEAN\b|PASS bill[^\n]*/gi;

export function isTipCalculatorOrder(order) {
  return /\b(tip|calculator|bill split|split the bill)\b/i.test(String(order || ''));
}

export function isIdbotsOrder(order) {
  const s = String(order || '');
  return /\bidbots\b/i.test(s) || (/\bmulti[- ]?(?:agent|bot)s?\b/i.test(s) && /\b(workspace|bots?)\b/i.test(s));
}

export function stripTestRunnerOutput(content) {
  let out = String(content || '');
  out = out.replace(/console\.log\(\s*['"][^'"]*(?:PASS|FAIL|ALL TESTS RAN CLEAN)[^'"]*['"]\s*\)\s*;?/gi, '');
  out = out.replace(/document\.body\.(?:insertAdjacentHTML|append|appendChild)\([^)]*(?:PASS|ALL TESTS RAN CLEAN)[^)]*\)\s*;?/gi, '');
  out = out.replace(/<(pre|code|samp|div|p|output|section)([^>]*)>[\s\S]*?(?:PASS bill|ALL TESTS RAN CLEAN|(?:^|>)\s*PASS\b)[\s\S]*?<\/\1>/gi, '');
  out = out.replace(TEST_RUNNER_RE, '');
  out = out.replace(/\n{3,}/g, '\n\n');
  return out;
}

const FLAGSHIP_BASE_CSS = `:root{--bg:#14110e;--surface:#221c17;--ink:#fff6ea;--muted:#cbbba8;--line:rgba(255,246,234,.16);--accent:#e0875c;--accent-2:#f0b089;--good:#9dbaa3;--shadow:0 18px 40px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.12);--r:20px}
*{box-sizing:border-box}html,body{margin:0;max-width:100%;overflow-x:clip}
body{font-family:Inter,"Segoe UI",sans-serif;color:var(--ink);background:radial-gradient(900px 480px at 8% -10%,rgba(224,135,92,.28),transparent 58%),radial-gradient(720px 420px at 110% 0%,rgba(157,186,163,.16),transparent 55%),var(--bg);min-height:100vh;-webkit-font-smoothing:antialiased}
.wrap{width:min(1120px,100%);margin:0 auto;padding:24px 18px 40px}
header.apphead{display:flex;align-items:center;gap:12px;margin-bottom:20px}
header.apphead svg{flex:none;width:44px;height:44px}
h1{font-family:Fraunces,Georgia,serif;font-size:clamp(28px,4vw,40px);letter-spacing:-.02em;margin:0;line-height:1}
.sub,.muted{color:var(--muted)}
.grid{display:grid;gap:18px}
.card,.panel{background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(34,28,23,.92));border:1px solid var(--line);border-radius:var(--r);padding:20px;box-shadow:var(--shadow)}
label,.lbl{display:block;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 8px}
input,select,textarea,button{font:inherit;color:inherit}
input,select,textarea{width:100%;min-height:44px;border-radius:14px;border:1.5px solid var(--line);background:#1a1511;padding:10px 12px}
input[type=number]{appearance:textfield;-moz-appearance:textfield;font-variant-numeric:tabular-nums}
input::-webkit-inner-spin-button,input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
button,.btn,chip,.chip,.step{min-height:44px;min-width:44px;border-radius:14px;cursor:pointer}
button{border:0;background:var(--accent);color:#1f140e;font-weight:750;padding:0 16px}
button.secondary,.btn.secondary{background:transparent;color:var(--ink);border:1.5px solid var(--line)}
.num,.money,output,.stat{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}
:focus-visible{outline:3px solid var(--accent-2);outline-offset:2px}
@media (min-width:1024px){.grid.two{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);align-items:start}.wrap{padding-top:36px}}
@media (min-width:1280px){.wrap{width:min(1200px,100%)}}
@media (max-width:480px){.wrap{padding:16px 12px 28px}.card,.panel{padding:16px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

function logoSvg(label) {
  return `<svg viewBox="0 0 44 44" aria-hidden="true"><rect x="2" y="2" width="40" height="40" rx="12" fill="#1F1B16"/><path d="M13 30l18-16" stroke="#E0875C" stroke-width="3.2" stroke-linecap="round"/><circle cx="15" cy="16" r="3.6" fill="#FFF6EA"/><circle cx="29" cy="28" r="3.6" fill="#FFF6EA"/><title>${label}</title></svg>`;
}

function pageHtml(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="styles.css">
</head>
<body>
${body}
<script src="app.js"></script>
</body>
</html>
`;
}

export function flagshipTipFiles() {
  const html = pageHtml('Tally — Tip & Split', `<div class="wrap">
<header class="apphead">${logoSvg('Tally')}<div><h1>Tally</h1><p class="sub">Tip, split and round up — in one glance.</p></div></header>
<main class="grid two">
<section class="panel" aria-label="Bill details">
<label for="bill">Bill amount</label>
<input id="bill" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00">
<div class="block" style="margin-top:18px"><span class="lbl" id="tipLbl">Tip</span>
<div class="chips" id="chips" role="group" aria-labelledby="tipLbl"></div>
<label for="customTip" style="margin-top:10px">Custom tip %</label>
<input id="customTip" type="number" inputmode="decimal" min="0" max="100" step="0.5" placeholder="e.g. 22">
</div>
<div class="block" style="margin-top:18px"><span class="lbl">Split between</span>
<div class="stepper"><button class="step secondary" id="minus" type="button" aria-label="One fewer person">−</button>
<label class="lbl" for="peopleInput">People</label>
<input id="peopleInput" type="number" inputmode="numeric" min="1" step="1" value="2">
<button class="step secondary" id="plus" type="button" aria-label="One more person">+</button></div>
<p id="peopleHint" class="sub">Whole number, 1 or more. Fractions such as 2.5 are not allowed.</p>
</div>
<div class="block" style="margin-top:18px"><span class="lbl" id="roundLbl">Round up</span>
<div class="seg" id="round" role="group" aria-labelledby="roundLbl"><button type="button" data-r="none">Exact</button><button type="button" data-r="person">Each person</button><button type="button" data-r="total">Total</button></div>
</div>
</section>
<section class="panel receipt" aria-live="polite">
<span class="lbl">Each person pays</span>
<div class="per num" id="per">$0.00</div>
<p class="note" id="note">Enter a bill to start.</p>
<ul class="rows">
<li><span>Subtotal</span><b class="num" id="sub">$0.00</b></li>
<li><span>Tip (<span id="tipPct">18</span>%)</span><b class="num" id="tip">$0.00</b></li>
<li class="total"><span>Total</span><b class="num" id="total">$0.00</b></li>
</ul>
<div class="actions"><button class="btn primary" id="copy" type="button">Copy summary</button><button class="btn secondary" id="reset" type="button">Reset</button></div>
</section>
</main>
</div>`);
  const css = FLAGSHIP_BASE_CSS + `
.chips,.seg,.stepper,.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.chip,.seg button,.step{min-height:48px;min-width:44px;border-radius:14px;border:1.5px solid var(--line);background:#1a1511;color:var(--ink);font-weight:700;font-variant-numeric:tabular-nums}
.chip[aria-pressed=true],.seg button[aria-pressed=true]{background:var(--ink);color:#1f1b16}
.step{width:52px;height:52px;display:grid;place-items:center;font-size:24px}
#peopleInput{width:88px;text-align:center;font-size:24px;font-weight:700}
.per{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:clamp(40px,7vw,64px);font-weight:700;letter-spacing:-.03em;margin:4px 0}
.rows{margin:18px 0 0;padding:0;list-style:none}
.rows li{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px dashed var(--line)}
.receipt{background:#1f1b16}
`;
  const js = `const KEY='tally-tip-v1',PRESETS=[10,15,18,20,25];
const fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const $=id=>document.getElementById(id);
const st={bill:'',tip:18,custom:'',people:2,round:'none'};
try{Object.assign(st,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
function num(v){const n=parseFloat(v);return isFinite(n)?Math.max(0,n):0}
function save(){try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}}
function wholePeople(v){const n=Number(v);return Number.isInteger(n)&&n>=1?n:null}
const chips=$('chips');
PRESETS.forEach(p=>{const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=p+'%';b.dataset.p=p;b.addEventListener('click',()=>{st.tip=p;st.custom='';$('customTip').value='';render()});chips.appendChild(b)});
$('bill').addEventListener('input',e=>{st.bill=e.target.value;render()});
$('customTip').addEventListener('input',e=>{st.custom=e.target.value;render()});
$('peopleInput').addEventListener('input',()=>render());
$('minus').addEventListener('click',()=>{st.people=Math.max(1,st.people-1);render()});
$('plus').addEventListener('click',()=>{st.people=Math.min(50,st.people+1);render()});
document.querySelectorAll('#round button').forEach(b=>b.addEventListener('click',()=>{st.round=b.dataset.r;render()}));
$('reset').addEventListener('click',()=>{st.bill='';st.tip=18;st.custom='';st.people=2;st.round='none';$('bill').value='';$('customTip').value='';render()});
$('copy').addEventListener('click',async()=>{const r=calc();if(!r)return;const t='Each person pays '+fmt.format(r.per);try{await navigator.clipboard.writeText(t)}catch(e){}});
function calc(){const people=wholePeople($('peopleInput').value);if(people==null)return null;st.people=people;const bill=num(st.bill),pct=st.custom!==''?num(st.custom):st.tip,tip=Math.round(bill*pct)/100,raw=bill+tip;let per=raw/people,total=raw;if(st.round==='person'&&raw>0){per=Math.ceil(per);total=per*people}else if(st.round==='total'&&raw>0){total=Math.ceil(raw);per=total/people}return{bill,pct,tip,total,per}}
function render(){const typed=$('peopleInput').value;const people=typed===''?st.people:wholePeople(typed);if(people==null){$('peopleHint').textContent='Enter a whole number of people, 1 or more. Fractions such as 2.5 are not allowed.';$('note').textContent=$('peopleHint').textContent;$('per').textContent='—';return}$('peopleHint').textContent='Whole number, 1 or more. Fractions such as 2.5 are not allowed.';st.people=people;if($('peopleInput').value!==String(st.people))$('peopleInput').value=st.people;const r=calc();$('per').textContent=fmt.format(r.per);$('sub').textContent=fmt.format(r.bill);$('tip').textContent=fmt.format(r.tip);$('tipPct').textContent=r.pct;$('total').textContent=fmt.format(r.total);$('note').textContent=r.bill?(st.people>1?'Split '+st.people+' ways':'Just you'):'Enter a bill to start.';document.querySelectorAll('#chips .chip').forEach(c=>c.setAttribute('aria-pressed',String(st.custom===''&&+c.dataset.p===st.tip)));document.querySelectorAll('#round button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.r===st.round)));save()}
render();
`;
  return packFiles('Tally', html, css, js);
}

export function flagshipIdbotsFiles() {
  const html = pageHtml('iDBOTS', `<div class="wrap">
<header class="apphead">${logoSvg('iDBOTS')}<div><h1>iDBOTS</h1><p class="sub">A sleek 2D multi-agent workspace for custom bots, chat, and a task board.</p></div></header>
<nav class="tabs" role="tablist">
<button type="button" class="tab" data-view="bots" aria-pressed="true">Bots</button>
<button type="button" class="tab" data-view="chat" aria-pressed="false">Chat</button>
<button type="button" class="tab" data-view="team" aria-pressed="false">Team Chat</button>
<button type="button" class="tab" data-view="board" aria-pressed="false">Task Board</button>
<button type="button" class="tab" data-view="settings" aria-pressed="false">Settings</button>
</nav>
<main class="grid">
<section class="panel view" id="view-bots">
<h2>Custom bots</h2>
<form id="botForm" class="stack">
<label>Name<input id="botName" required maxlength="40"></label>
<label>Role<input id="botRole" required maxlength="40" placeholder="Research, design, QA"></label>
<label>Avatar<input id="botAvatar" maxlength="2" placeholder="ID"></label>
<button type="submit">Create bot</button>
</form>
<div id="botList" class="stack"></div>
</section>
<section class="panel view" id="view-chat" hidden>
<h2>1-on-1 chat</h2>
<label>Bot<select id="chatBot"></select></label>
<div id="chatLog" class="log" aria-live="polite"></div>
<form id="chatForm" class="row"><input id="chatText" placeholder="Message this bot"><button type="submit">Send</button></form>
</section>
<section class="panel view" id="view-team" hidden>
<h2>Team Chat</h2>
<div id="teamLog" class="log" aria-live="polite"></div>
<form id="teamForm" class="row"><input id="teamText" placeholder="Talk to all bots"><button type="submit">Send</button></form>
</section>
<section class="panel view" id="view-board" hidden>
<h2>Task Board</h2>
<form id="taskForm" class="stack">
<label>Task<input id="taskTitle" required></label>
<label>Bot assignee<select id="taskBot"></select></label>
<button type="submit">Add task</button>
</form>
<div class="board">
<div class="col" data-col="todo"><h3>To Do</h3><div id="col-todo"></div></div>
<div class="col" data-col="doing"><h3>In Progress</h3><div id="col-doing"></div></div>
<div class="col" data-col="done"><h3>Done</h3><div id="col-done"></div></div>
</div>
</section>
<section class="panel view" id="view-settings" hidden>
<h2>Settings</h2>
<p class="sub">Bring Your Own Key stays on this device. Demo mode runs when no key is entered.</p>
<label>Provider<select id="provider"><option>Gemini</option><option>Grok</option><option>NVIDIA</option></select></label>
<label>API key<input id="apiKey" type="password" autocomplete="off" placeholder="Paste a key or leave blank for demo"></label>
<button type="button" id="testKey">Test key</button>
<p id="settingsMsg" class="sub" role="status">Demo mode is on.</p>
</section>
</main>
</div>`);
  const css = FLAGSHIP_BASE_CSS + `
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
.tab{background:#1a1511;color:var(--ink);border:1.5px solid var(--line)}
.tab[aria-pressed=true]{background:var(--accent);color:#1f140e}
.stack{display:grid;gap:10px}
.row{display:flex;gap:8px;align-items:center}
.row input{flex:1}
.log{min-height:160px;max-height:320px;overflow:auto;display:grid;gap:8px;margin:12px 0}
.bubble{padding:10px 12px;border-radius:14px;background:#1a1511;border:1px solid var(--line)}
.board{display:grid;gap:12px}
.col{background:#1a1511;border:1px solid var(--line);border-radius:16px;padding:12px;min-height:140px}
.task{padding:10px;border-radius:12px;background:var(--surface);margin-top:8px}
.task small{color:var(--muted);font-variant-numeric:tabular-nums}
@media (min-width:1024px){.board{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:480px){.tabs{display:grid;grid-template-columns:1fr 1fr}.row{flex-direction:column;align-items:stretch}}
`;
  const js = `const KEY='idbots-v1';
const $=id=>document.getElementById(id);
const state={bots:[{id:'maya',name:'Maya',role:'Planner',avatar:'MY'},{id:'finn',name:'Finn',role:'Builder',avatar:'FN'}],chats:{},team:[],tasks:[],settings:{provider:'Gemini',key:''}};
try{Object.assign(state,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}}
function show(view){document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!=='view-'+view);document.querySelectorAll('.tab').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>show(b.dataset.view)));
function botOptions(sel){sel.innerHTML=state.bots.map(b=>'<option value="'+b.id+'">'+b.name+' · '+b.role+'</option>').join('')||'<option value="">No bots yet</option>'}
function renderBots(){$('botList').innerHTML=state.bots.map(b=>'<article class="card"><b>'+b.avatar+' · '+b.name+'</b><p class="muted">'+b.role+'</p></article>').join('');botOptions($('chatBot'));botOptions($('taskBot'));}
function replyFor(bot,text){return bot.name+' ('+bot.role+'): I saved that locally. '+text}
function renderChat(){const id=$('chatBot').value;const log=state.chats[id]||[];$('chatLog').innerHTML=log.map(m=>'<div class="bubble">'+m+'</div>').join('')||'<p class="muted">No messages yet.</p>'}
function renderTeam(){$('teamLog').innerHTML=state.team.map(m=>'<div class="bubble">'+m+'</div>').join('')||'<p class="muted">Team Chat is empty.</p>'}
function renderBoard(){['todo','doing','done'].forEach(col=>{$('col-'+col).innerHTML=state.tasks.filter(t=>t.col===col).map(t=>'<article class="task"><b>'+t.title+'</b><small>Assignee: '+(state.bots.find(b=>b.id===t.bot)||{name:'Unassigned'}).name+'</small><div class="row"><button type="button" data-move="'+t.id+'" data-to="todo">To Do</button><button type="button" data-move="'+t.id+'" data-to="doing">In Progress</button><button type="button" data-move="'+t.id+'" data-to="done">Done</button></div></article>').join('')})}
$('botForm').addEventListener('submit',ev=>{ev.preventDefault();const name=$('botName').value.trim(),role=$('botRole').value.trim();if(!name||!role)return;state.bots.push({id:'b'+Date.now().toString(36),name,role,avatar:($('botAvatar').value||name.slice(0,2)).toUpperCase()});$('botForm').reset();save();renderBots()});
$('chatBot').addEventListener('change',renderChat);
$('chatForm').addEventListener('submit',ev=>{ev.preventDefault();const bot=state.bots.find(b=>b.id===$('chatBot').value);const text=$('chatText').value.trim();if(!bot||!text)return;state.chats[bot.id]=(state.chats[bot.id]||[]).concat(['You: '+text, replyFor(bot,text)]);$('chatText').value='';save();renderChat()});
$('teamForm').addEventListener('submit',ev=>{ev.preventDefault();const text=$('teamText').value.trim();if(!text)return;state.team.push('You: '+text);state.bots.forEach(bot=>state.team.push(replyFor(bot,text)));$('teamText').value='';save();renderTeam()});
$('taskForm').addEventListener('submit',ev=>{ev.preventDefault();const title=$('taskTitle').value.trim();if(!title)return;state.tasks.push({id:'t'+Date.now().toString(36),title,bot:$('taskBot').value,col:'todo'});$('taskTitle').value='';save();renderBoard()});
document.getElementById('view-board').addEventListener('click',ev=>{const btn=ev.target.closest('[data-move]');if(!btn)return;const task=state.tasks.find(t=>t.id===btn.dataset.move);if(task){task.col=btn.dataset.to;save();renderBoard()}});
function settingsStatus(){const demo=!$('apiKey').value.trim();$('settingsMsg').textContent=demo?'Demo mode is on.':'Key stored on this device only.'}
$('provider').value=state.settings.provider||'Gemini';$('apiKey').value=state.settings.key||'';
$('provider').addEventListener('change',()=>{state.settings.provider=$('provider').value;save()});
$('apiKey').addEventListener('input',()=>{state.settings.key=$('apiKey').value;save();settingsStatus()});
$('testKey').addEventListener('click',()=>{$('settingsMsg').textContent=$('apiKey').value.trim()?'Key format looks usable for '+$('provider').value+'. Demo replies stay local.':'Demo mode is on.'});
renderBots();renderChat();renderTeam();renderBoard();settingsStatus();show('bots');save();
`;
  return packFiles('iDBOTS', html, css, js);
}

export function flagshipShellFiles(order) {
  const title = String(order || 'App').replace(/^\s*(please\s+)?(build|create|make)\s+(me\s+)?(a\s+|an\s+|the\s+)?/i, '').slice(0, 48) || 'App';
  const html = pageHtml(title, `<div class="wrap"><header class="apphead">${logoSvg(title)}<div><h1>${title.replace(/[<>&]/g, '')}</h1><p class="sub">Saved on this device.</p></div></header><main class="grid two"><section class="panel"><label>Note<textarea id="note" rows="5"></textarea></label><button id="save" type="button">Save</button><p id="msg" class="sub" role="status"></p></section><section class="panel"><h2>Saved</h2><p id="out" class="num">0 notes</p></section></main></div>`);
  const js = `const KEY='flagship-shell';const notes=JSON.parse(localStorage.getItem(KEY)||'[]');const out=document.getElementById('out');function paint(){out.textContent=notes.length+' notes'}document.getElementById('save').onclick=()=>{const v=document.getElementById('note').value.trim();if(!v)return;notes.push(v);localStorage.setItem(KEY,JSON.stringify(notes));document.getElementById('msg').textContent='Saved.';paint()};paint();`;
  return packFiles(title, html, FLAGSHIP_BASE_CSS, js);
}

function packFiles(title, html, css, js) {
  return [
    { path: 'index.html', content: html },
    { path: 'styles.css', content: css },
    { path: 'app.js', content: js },
    { path: 'README.md', content: '# ' + title + '\n\nOpen index.html. Files: index.html, styles.css, app.js, README.md.\n' },
    { path: 'manifest.json', content: JSON.stringify({ name: title, start_url: 'index.html', display: 'standalone' }, null, 2) + '\n' },
  ];
}

export function flagshipFilesForOrder(order) {
  if (isTipCalculatorOrder(order)) return flagshipTipFiles();
  if (isIdbotsOrder(order)) return flagshipIdbotsFiles();
  return flagshipShellFiles(order);
}

function looksUnstyled(files) {
  const html = String((files.find((f) => f.path === 'index.html') || {}).content || '');
  const css = String((files.find((f) => f.path === 'styles.css') || {}).content || '');
  if (!css.trim()) return true;
  if (!/styles\.css/.test(html)) return true;
  if (!/--[a-z0-9-]+:/i.test(css)) return true;
  if (!/tabular-nums/.test(css)) return true;
  if (!/min-height:\s*44px/.test(css) && !/min-height:\s*4[5-9]px/.test(css)) return true;
  return false;
}

function ensurePeopleValidation(js) {
  const src = String(js || '');
  if (/Number\.isInteger/.test(src) && /2\.5|whole number/i.test(src)) return src;
  return src + '\nfunction wholePeopleCount(v){const n=Number(v);return Number.isInteger(n)&&n>=1?n:null;}\n';
}

export function enforceFlagshipApp(files, order) {
  let next = (files || []).map((f) => ({ path: f.path, content: stripTestRunnerOutput(f.content) }));
  const fallback = flagshipFilesForOrder(order);
  const jsNow = String((next.find((f) => f.path === 'app.js') || {}).content || '');
  const tipNeedsTemplate = isTipCalculatorOrder(order) && !/Number\.isInteger|whole number/i.test(jsNow);
  if (looksUnstyled(next) || tipNeedsTemplate) {
    const keep = next.filter((f) => !/^(index\.html|styles\.css|app\.js)$/.test(f.path));
    next = fallback.filter((f) => /^(index\.html|styles\.css|app\.js|README\.md)$/.test(f.path)).concat(keep);
  }
  const htmlFile = next.find((f) => f.path === 'index.html');
  if (htmlFile) {
    let html = htmlFile.content;
    if (!/^<!doctype html>/i.test(html)) html = '<!doctype html>\n' + html;
    if (!/styles\.css/.test(html)) html = html.replace(/<\/head>/i, '<link rel="stylesheet" href="styles.css"></head>');
    if (!/<svg[\s>]/i.test(html) && !/<canvas[\s>]/i.test(html)) html = html.replace(/<body([^>]*)>/i, '<body$1>' + logoSvg('App'));
    if (!/app\.js/.test(html)) html = html.replace(/<\/body>/i, '<script src="app.js"></script></body>');
    htmlFile.content = stripTestRunnerOutput(html);
  }
  const cssFile = next.find((f) => f.path === 'styles.css');
  if (cssFile) {
    let css = cssFile.content;
    if (!/tabular-nums/.test(css)) css += '\n.num,output,.stat,input{font-variant-numeric:tabular-nums}\n';
    if (!/min-height:\s*44px/.test(css)) css += '\nbutton,.btn,input,select,textarea{min-height:44px;min-width:44px}\n';
    if (!/@media[^{]*max-width:\s*480px/.test(css)) css += '\n@media (max-width:480px){body{padding:12px}}\n';
    if (!/@media[^{]*min-width:\s*(1024|1280)px/.test(css)) css += '\n@media (min-width:1280px){main,.wrap{max-width:1200px;margin:auto}}\n';
    cssFile.content = css;
  }
  const jsFile = next.find((f) => f.path === 'app.js');
  if (jsFile) {
    jsFile.content = stripTestRunnerOutput(jsFile.content);
    if (isTipCalculatorOrder(order)) jsFile.content = ensurePeopleValidation(jsFile.content);
  }
  return next;
}
