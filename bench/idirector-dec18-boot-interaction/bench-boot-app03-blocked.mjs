import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from '/opt/muse/assets/spaces/ts-runtime/dist/node_modules/playwright-core/index.mjs';
const root=process.argv[2]||'/tmp/idirector-9ee';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname); if(p.endsWith('/'))p+='index.html'; const f=path.join(root,p); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('nf')} res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','cache-control':'no-store'}); fs.createReadStream(f).pipe(res)});
await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const url=`http://127.0.0.1:${srv.address().port}/`;
const browser=await chromium.launch({executablePath:'/home/hatch/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1280,height:900}});
const errors=[]; page.on('pageerror',e=>errors.push('PAGEERROR '+e.message+'\n'+(e.stack||''))); page.on('console',m=>{if(m.type()==='error')errors.push('CONSOLE '+m.text())});
let checks=[]; const ck=(n,ok,d='')=>checks.push([n,!!ok,d]);
await page.route('**/js/app-03.js*',r=>r.abort()); await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000}); await page.waitForTimeout(2500);
async function snap(label){return await page.evaluate((label)=>{const t=id=>document.getElementById(id)?.textContent?.trim();return{label,title:document.title,pending:t('home-pending-count'),board:t('home-board-counts'),last:t('home-last-update'),queued:t('surface-count-queued'),working:t('surface-count-working'),blocked:t('surface-count-blocked'),done:t('surface-count-done'),pill:t('sx-mode-pill'),operator:t('sx-operator-pill'),switchTab:typeof window.switchTab,openLicenseModal:typeof window.openLicenseModal,refreshHomeTruth:typeof window.__refreshHomeTruth,visibleTabs:[...document.querySelectorAll('.tab-content:not(.hidden)')].map(e=>e.id),licenseModal:!!document.getElementById('license-modal'),licenseHidden:document.getElementById('license-modal')?.classList.contains('hidden')}},label)}
let s1=await snap('first'); console.log(JSON.stringify(s1,null,2));
await page.reload({waitUntil:'domcontentloaded'}); await page.waitForTimeout(2500); let s2=await snap('refresh'); console.log(JSON.stringify(s2,null,2));
ck('home pending numeric',/^\d+$/.test(s2.pending||''),s2.pending); ck('home board not dash',s2.board&&s2.board!=='—',s2.board); ck('board counts numeric',[s2.queued,s2.working,s2.blocked,s2.done].every(x=>/^\d+$/.test(x||'')),JSON.stringify(s2)); ck('switchTab function',s2.switchTab==='function',s2.switchTab); ck('openLicenseModal function',s2.openLicenseModal==='function',s2.openLicenseModal);
let navOk=false,navDetail=''; try{await page.locator("header nav button",{hasText:'Settings'}).first().click({timeout:5000}); await page.waitForTimeout(700); let s=await snap('nav'); navDetail=JSON.stringify(s.visibleTabs); navOk=s.visibleTabs.some(x=>/settings|brain/.test(x));}catch(e){navDetail=e.message} ck('nav Settings click',navOk,navDetail);
try{await page.locator("header nav button",{hasText:'Home'}).first().click({timeout:5000}); await page.waitForTimeout(500);}catch(e){}
let modalOk=false,modalDetail=''; try{await page.locator('button.sx-activate-btn').first().click({timeout:5000}); await page.waitForTimeout(700); let s=await snap('modal'); modalDetail=JSON.stringify(s); modalOk=s.licenseModal&&s.licenseHidden===false;}catch(e){modalDetail=e.message} ck('Activate modal opens',modalOk,modalDetail);
console.log('ERRORS\n'+errors.join('\n---\n'));
let pass=checks.filter(c=>c[1]).length; checks.forEach(c=>console.log((c[1]?'PASS ':'FAIL ')+c[0]+' :: '+c[2])); console.log(`RESULT ${pass}/${checks.length} pass, ${checks.length-pass} fail`);
await browser.close(); srv.close(); process.exit(pass===checks.length?0:1);
