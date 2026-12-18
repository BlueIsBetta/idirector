import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2];
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png','.ico':'image/x-icon','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname); if(p.endsWith('/'))p+='index.html'; const f=path.join(root,p); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('nf')} res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
const chrome=spawn('/home/hatch/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+fs.mkdtempSync('/tmp/idirector-layout-bench-'),'about:blank'],{stdio:['ignore','pipe','pipe']});
let wsUrl=''; chrome.stderr.on('data',d=>{const m=String(d).match(/DevTools listening on (ws:\/\/\S+)/); if(m)wsUrl=m[1];});
for(let i=0;i<100&&!wsUrl;i++)await new Promise(r=>setTimeout(r,100));
if(!wsUrl)throw new Error('no devtools ws');
const ws=new WebSocket(wsUrl); await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=0; const pending=new Map(); ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
const send=(method,params={},sessionId)=>new Promise(r=>{const i=++id;pending.set(i,r);ws.send(JSON.stringify({id:i,method,params,sessionId}));});
const {result:{targetId}}=await send('Target.createTarget',{url:`http://127.0.0.1:${port}/index.html`});
const {result:{sessionId}}=await send('Target.attachToTarget',{targetId,flatten:true});
const S=(m,p={})=>send(m,p,sessionId);
await S('Page.enable'); await S('Runtime.enable');
await new Promise(r=>setTimeout(r,3500));
async function ev(expr){const m=await S('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); if(m.result?.exceptionDetails)throw new Error(JSON.stringify(m.result.exceptionDetails)); return m.result?.result?.value;}
console.log('DIAG',await ev(`JSON.stringify({tw:!!window.tailwind,styles:[...document.styleSheets].map(s=>s.href),res:performance.getEntriesByType('resource').filter(r=>/tailwind|fonts/.test(r.name)).map(r=>r.name+' '+r.transferSize)})`));
let fails=0,total=0;
function check(name,ok,detail=''){total++; if(!ok)fails++; console.log(`${ok?'PASS':'FAIL'} ${name} ${detail}`);}
for(const w of [1280,1024,901,768,390,360]){
 await S('Emulation.setDeviceMetricsOverride',{width:w,height:844,deviceScaleFactor:1,mobile:w<768});
 await ev(`switchTab('surface'); true`); await new Promise(r=>setTimeout(r,500));
 let m=await ev(`(()=>{const de=document.documentElement;const nav=document.querySelector('#sx-header nav');const set=document.getElementById('nav-settings');const r=set.getBoundingClientRect();const orders=[...document.querySelectorAll('#tab-surface textarea')].filter(e=>e.offsetParent!==null);return{iw:innerWidth,sw:de.scrollWidth,bsw:document.body.scrollWidth,navSW:nav.scrollWidth,navCW:nav.clientWidth,setL:r.left,setR:r.right,setText:set.innerText,orders:orders.length,orderIds:orders.map(e=>e.id)} })()`);
 check(`${w} no page h-scroll`,m.sw<=m.iw+1&&m.bsw<=m.iw+1,JSON.stringify(m));
 check(`${w} nav no h-scroll`,m.navSW<=m.navCW+1,`nav ${m.navSW}/${m.navCW}`);
 check(`${w} Settings fully visible`,m.setL>=0&&m.setR<=m.iw&&/Settings/.test(m.setText),`${m.setL}-${m.setR}`);
 check(`${w} one Home order box`,m.orders===1,JSON.stringify(m.orderIds));
 m=await ev(`(()=>{const c=document.querySelector('.sx-composer-card').getBoundingClientRect(),k=document.querySelector('.sx-crew-card').getBoundingClientRect();return{composerTop:c.top,crewTop:k.top}})()`); if(w<768)check(`${w} composer before crew`,m.composerTop<m.crewTop,JSON.stringify(m));
 // office
 await ev(`(()=>{if(!document.getElementById('bench-tw')){const st=document.createElement('style');st.id='bench-tw';st.textContent='.absolute{position:absolute}.inset-12{inset:3rem}.grid{display:grid}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.gap-16{gap:4rem}.relative{position:relative}.office-sync{left:50%;top:50%;transform:translate(-50%,-50%)}.overflow-hidden{overflow:hidden}';document.head.appendChild(st)} switchTab('office'); return true})()`); await new Promise(r=>setTimeout(r,400));
 m=await ev(`(()=>{const desks=[...document.querySelectorAll('[aria-label$=" workstation"]')];const sync=document.querySelector('.office-sync');const overlaps=[];const rects=desks.map(d=>d.getBoundingClientRect());for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)overlaps.push(i+'-'+j)}let syncOver=0;if(sync){const s=sync.getBoundingClientRect();syncOver=rects.filter(a=>a.left<s.right&&s.left<a.right&&a.top<s.bottom&&s.top<a.bottom).length}const pillOver=desks.map(d=>{const role=d.querySelector('p');const pill=[...d.querySelectorAll('span')].find(s=>s.className.includes('font-mono')&&s.className.includes('truncate'));if(!role||!pill)return '?';const a=role.getBoundingClientRect(),b=pill.getBoundingClientRect();return a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom}).filter(Boolean).length;const finnIdle=document.querySelector('[data-office-online="Finn"]');let syncFinn=0;if(sync&&finnIdle){const s=sync.getBoundingClientRect(),a=finnIdle.getBoundingClientRect();syncFinn=(a.left<s.right&&s.left<a.right&&a.top<s.bottom&&s.top<a.bottom)?1:0}const syncPos=sync?getComputedStyle(sync).position:'missing';const head=document.getElementById('office-active-count')?.textContent;const zoeSvg=!!document.querySelector('[aria-label="Open Zoe workstation"] svg');return{iw:innerWidth,sw:document.documentElement.scrollWidth,desks:desks.length,overlaps,syncOver,syncFinn,syncPos,pillOver,head,zoeSvg,deskW:rects.map(r=>Math.round(r.width))}})()`);
 check(`${w} office no h-scroll`,m.sw<=m.iw+1,JSON.stringify(m));
 check(`${w} office desks no overlap`,m.overlaps.length===0,JSON.stringify(m.overlaps));
 check(`${w} office desk readable width`,Math.min(...m.deskW)>=240,JSON.stringify(m.deskW));
 check(`${w} SYNC static/no desk or Finn idle overlap`,m.syncPos==='static'&&m.syncOver===0&&m.syncFinn===0,`pos=${m.syncPos} syncOver=${m.syncOver} syncFinn=${m.syncFinn}`);
 check(`${w} model pill covers no role`,m.pillOver===0,`pillOver=${m.pillOver}`);
 check(`${w} office seats accounted`,/15|builders/.test(m.head||''),m.head);
 check(`${w} Zoe not ghost svg`,!m.zoeSvg,'');
 // dispatch
 await ev(`switchTab('dispatch'); true`); await new Promise(r=>setTimeout(r,400));
 m=await ev(`(()=>{const heads=['Queued','Working','Blocked','Done'].map(t=>{const h=[...document.querySelectorAll('#tab-dispatch h3')].find(e=>e.textContent.trim()===t);const r=h.getBoundingClientRect();return{t,w:r.width,sw:h.scrollWidth,cw:h.clientWidth,l:r.left,r:r.right}});return{iw:innerWidth,sw:document.documentElement.scrollWidth,heads,colW:[...document.querySelectorAll('#tab-dispatch .grid > div')].map(e=>Math.round(e.getBoundingClientRect().width))}})()`);
 check(`${w} dispatch no h-scroll`,m.sw<=m.iw+1,JSON.stringify(m));
 check(`${w} dispatch headers legible`,m.heads.every(h=>h.sw<=h.cw+1&&h.l>=0&&h.r<=m.iw)&&Math.min(...m.colW)>=140,JSON.stringify(m));
 // roster (surface team + team builder)
 await ev(`switchTab('team'); true`); await new Promise(r=>setTimeout(r,600));
 m=await ev(`(()=>{const cards=[...document.querySelectorAll('#team-roster-grid > div')];let over=0,checked=0;for(const c of cards){const name=c.querySelector('h4');const pill=name?.parentElement?.querySelector('span');if(!name||!pill)continue;checked++;const a=name.getBoundingClientRect(),b=pill.getBoundingClientRect();if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)over++}return{iw:innerWidth,sw:document.documentElement.scrollWidth,cards:cards.length,checked,over}})()`);
 check(`${w} roster no h-scroll/pill overlap`,m.sw<=m.iw+1&&m.over===0&&m.cards>=15,JSON.stringify(m));
 // settings heading after scroll away and return
 await ev(`switchTab('settings'); (()=>{const s=document.getElementById('tab-settings'); s.style.height='300px'; s.style.overflowY='auto'; s.scrollTop=600;})(); switchTab('surface'); switchTab('settings'); true`); await new Promise(r=>setTimeout(r,300));
 m=await ev(`(()=>{const s=document.getElementById('tab-settings');const h=s.querySelector('h2');const r=h.getBoundingClientRect();return{scrollTop:s.scrollTop,headTop:r.top,headBottom:r.bottom,text:h.textContent}})()`);
 check(`${w} Settings lands at heading`,m.scrollTop===0&&m.headTop>=0,JSON.stringify(m));
}
await ev(`switchTab('surface'); appState.tasks=[{id:'bench-blocked',title:'Bench blocked',status:'blocked',assignee:'Finn'}]; appState.reviews=[]; if(window.updateHomeStrip)updateHomeStrip(); true`); await new Promise(r=>setTimeout(r,300));
let sm=await ev(`(()=>{const line=document.querySelector('.sx-sub')?.innerText||'';const bc=document.getElementById('home-board-counts')?.innerText||'';return{line,bc}})()`);
check('summary uses Blocked vocabulary',/1 blocked/.test(sm.bc)&&!/waiting/i.test(sm.bc),JSON.stringify(sm));
console.log(`TOTAL ${total-fails}/${total} pass, ${fails} fail`);
ws.close(); chrome.kill(); server.close();
process.exit(fails?1:0);
