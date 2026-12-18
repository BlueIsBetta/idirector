#!/usr/bin/env node
/* Devon verifier bench (score 0, diagnostics only) — checkout disclosure.
   Usage: node bench-devon-checkout-disclosure.mjs <dir-with-app-08.js+index.html>
          node bench-devon-checkout-disclosure.mjs --self-test <dir>
   Contract: contract.json dec18-checkout-disclosure-01 (A1-A4 bench part).
   Executes REAL app-08.js in stub DOM, licensed+unlicensed; asserts rendered
   modal AND section. A5-A8 (live/mobile/Stripe page/regression) NOT bench. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import crypto from 'node:crypto';
const URL0='https://buy.stripe.com/00w3cx0vm3P84Pdgbagfu01', OLD_V='53fec4b2c3';
const REQ=['$14.99','one time','perpetual','no expiry','no subscription',
  'secure checkout by stripe','licenses@getidirector.com','settings','brain'];
const FORB=/per month|\/mo\b|renews|365|expires in|trial converts|github\.io|recurring|monthly|annual/i;
const CS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const key=()=>{const f='A'.repeat(15);let s=0;for(const c of f)s+=CS.indexOf(c);
  const ch=f+CS[s%CS.length];return `IDR-${ch.slice(0,4)}-${ch.slice(4,8)}-${ch.slice(8,12)}-${ch.slice(12,16)}`;};
class El{constructor(id=''){this.id=id;this.innerText='';this.value='';this.inserted=[];
  this.classes=new Set(id==='license-badge'?['hidden']:[]);
  this.classList={toggle:(n,f)=>{f?this.classes.add(n):this.classes.delete(n);},
    add:n=>this.classes.add(n),remove:n=>this.classes.delete(n),contains:n=>this.classes.has(n)};}
  insertAdjacentHTML(w,h){this.inserted.push(h);} querySelectorAll(){return[];}}
function run(src,licensed){
  const store=new Map([['sentinel-nvidia','masked'],['sentinel-gemini','masked']]);
  if(licensed)store.set('idirector-license-v1',JSON.stringify({key:key(),edition:'studio-command'}));
  const before=JSON.stringify([...store]),els=new Map();
  const get=id=>{if(!els.has(id))els.set(id,new El(id));return els.get(id);};
  const btn=new El('t'),hunt=get('hunt-section'),body=new El('body');
  const sb={console,Blob,URL,alert(){},submitNewTask(){},submitNewTeammate(){},
    renderReviewsInto(){},downloadDelivery(){},openDelivery(){},appState:{reviews:[]},
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),
      removeItem:k=>store.delete(k)},
    document:{body,querySelector:s=>s.includes('openNewTaskModal')?btn:null,
      querySelectorAll:()=>[],getElementById:get,createElement:()=>new El()}};
  sb.window=sb;vm.createContext(sb);vm.runInContext(src,sb,{filename:'app-08.js'});
  return{modal:body.inserted.join('\n'),section:hunt.inserted.join('\n'),
    store,before,api:sb.iDirectorLicense};}
function evaluate(src,index){
  const R=[],ck=(n,c,d='')=>R.push({n,ok:!!c,d});
  for(const lic of[false,true]){const L=lic?'licensed':'unlicensed',r=run(src,lic);
    for(const[surf,html]of[['modal',r.modal],['section',r.section]]){
      const t=html.replace(/onclick="[^"]*"/g,'').replace(/<[^>]*>/g,' ')
        .replace(/&gt;/g,'>').toLowerCase().replace(/\s+/g,' ');
      ck(`${L} ${surf} rendered`,html.includes(`id="license-${surf}"`));
      for(const s of REQ)ck(`${L} ${surf} disclosure "${s}"`,t.includes(s));
      const prices=[...t.matchAll(/\$\d+\.\d{2}/g)].map(m=>m[0]);
      ck(`${L} ${surf} price exactly once =$14.99`,prices.length===1&&prices[0]==='$14.99',prices.join(','));
      ck(`${L} ${surf} no expiry/subscription contradiction`,!FORB.test(t),(t.match(FORB)||[])[0]||'');
      ck(`${L} ${surf} href exact Stripe URL once`,
        html.includes(`href="${URL0}"`)&&(html.match(/buy\.stripe\.com/g)||[]).length===1);
      ck(`${L} ${surf} target/rel preserved`,/target="_blank" rel="noopener noreferrer"/.test(html));
      // A1: every disclosure fact precedes the checkout link in DOM order
      const link=html.toLowerCase().indexOf('continue to secure checkout');
      ck(`${L} ${surf} disclosure before checkout link`,
        link>0&&REQ.every(s=>{const i=t.indexOf(s);return i>=0&&i<t.indexOf('continue to secure checkout');}));
    }
    ck(`${L} CHECKOUT_URL export unchanged`,r.api?.CHECKOUT_URL===URL0);
    ck(`${L} storage byte-identical`,JSON.stringify([...r.store])===r.before);
  }
  ck('source Stripe URL defined once',(src.match(/buy\.stripe\.com/g)||[]).length===1);
  const v=(index.match(/js\/app-08\.js\?v=([A-Za-z0-9_-]+)/)||[])[1]||'';
  const sha=crypto.createHash('sha256').update(src).digest('hex').slice(0,10);
  const blob=crypto.createHash('sha1').update(`blob ${Buffer.byteLength(src)}\0`)
    .update(src).digest('hex').slice(0,10);
  ck('remint ?v= differs from prod 53fec4b2c3',!!v&&v!==OLD_V,`v=${v}`);
  ck('remint ?v= = sha256[:10]|blob[:10] of candidate',v===sha||v===blob,`v=${v} sha=${sha} blob=${blob}`);
  ck('remint exactly one app-08 tag',(index.match(/js\/app-08\.js/g)||[]).length===1);
  return R;}
const a=process.argv.slice(2),self=a[0]==='--self-test',dir=self?a[1]:a[0];
if(!dir){console.error('usage: [--self-test] <dir>');process.exit(2);}
const src=fs.readFileSync(path.join(dir,'app-08.js'),'utf8');
const index=fs.readFileSync(path.join(dir,'index.html'),'utf8');
if(!self){const R=evaluate(src,index);
  for(const r of R)console.log(`${r.ok?'PASS':'FAIL'} ${r.n}${r.ok||!r.d?'':' :: '+r.d}`);
  const f=R.filter(r=>!r.ok).length;
  console.log(`\n${R.length-f}/${R.length} pass, ${f} fail (bench, score 0)`);
  process.exit(f?1:0);}
/* Self-test mutations on the candidate in memory: each must fail; a synthetic
   contract-complete insertion must pass (proves bench is able to pass+fail). */
const LINE='<p>$14.99 one time. Perpetual license, no expiry, no subscription. '+
 'Secure checkout by Stripe. License key emailed from licenses@getidirector.com; '+
 'activate in Settings &gt; Brain.</p>';
const base=fs.existsSync(path.join(dir,'app-08.orig.js'))
  ?fs.readFileSync(path.join(dir,'app-08.orig.js'),'utf8'):src;
const good=base.replace('The full iDIRECTOR.</p>',()=>'The full iDIRECTOR.</p>'+LINE)
  .replace(/(Studio &amp; Command Edition — license<\/h4>)/,m=>m+LINE);
const goodIdx=index.replace(/js\/app-08\.js\?v=[A-Za-z0-9_-]+/,
  'js/app-08.js?v='+crypto.createHash('sha256').update(good).digest('hex').slice(0,10));
const cases=[['synthetic contract-complete passes',good,goodIdx,0],
 ['price mutated fails',good.replaceAll('$14.99','$19.99'),goodIdx,1],
 ['per-month fails',good.replaceAll('one time','per month'),goodIdx,1],
 ['365-day expiry fails',good.replaceAll('no expiry','expires in 365 days'),goodIdx,1],
 ['Stripe URL mutated fails',good.replace('gfu01','gfu99'),goodIdx,1],
 ['stale ?v= fails remint',good,goodIdx.replace(/js\/app-08\.js\?v=[A-Za-z0-9_-]+/,'js/app-08.js?v='+OLD_V),1],
 ['candidate-as-is result recorded (fail expected if incomplete)',src,index,null]];
let bad=0;
for(const[name,s,i,want]of cases){const R=evaluate(s,i),f=R.filter(r=>!r.ok);
  const ok=want===null?true:(want?f.length>0:f.length===0);if(!ok)bad++;
  console.log(`${ok?'PASS':'FAIL'} self-test ${name}: ${R.length-f.length}/${R.length}`+
    (f.length?' first: '+f.slice(0,3).map(r=>r.n).join(' | '):''));}
process.exit(bad?1:0);
