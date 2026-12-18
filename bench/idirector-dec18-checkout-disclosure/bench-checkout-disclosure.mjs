// Bench only, score 0. Usage: node bench-checkout-disclosure.mjs <app-08.js>
import {readFileSync} from 'fs';
const src=readFileSync(process.argv[2],'utf8');
const grab=n=>{const m=src.match(new RegExp(n+" = `([\\s\\S]*?)`;"));return m?m[1]:''};
const modal=grab('LICENSE_MODAL_HTML'), section=grab('LICENSE_SECTION_HTML');
const req=['$14.99','one time','perpetual','no expiry','no subscription','stripe','licenses@getidirector.com','settings','brain'];
const forb=['per month','renews','365','github.io'];
let fail=0;
for(const [name,html] of [['modal',modal],['section',section]]){
  if(!html){console.log(`FAIL ${name} not found`);fail++;continue}
  const t=html.replace(/onclick="[^"]*"/g,'').toLowerCase().replace(/\s+/g,' ');
  for(const r of req) if(!t.includes(r)){console.log(`FAIL ${name} missing: ${r}`);fail++}
  for(const f of forb) if(t.includes(f)){console.log(`FAIL ${name} forbidden: ${f}`);fail++}
  const prices=[...t.matchAll(/\$\d+\.\d{2}/g)].map(x=>x[0]);
  if(prices.length!==1||prices[0]!=='$14.99'){console.log(`FAIL ${name} prices=${prices}`);fail++}
}
const linkIdx=modal.toLowerCase().indexOf('continue to secure checkout');
if(linkIdx<0||modal.toLowerCase().indexOf('$14.99')>linkIdx){console.log('FAIL modal price not before checkout link');fail++}
console.log(fail?`RESULT FAIL (${fail}) bench0`:'RESULT PASS bench0');
process.exit(fail?1:0);
