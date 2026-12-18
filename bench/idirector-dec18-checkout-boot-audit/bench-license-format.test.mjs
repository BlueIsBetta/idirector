// Bench able to fail on f5ef299f views.js source: asserts IDR routing + preserve + plainError
import fs from 'fs';
const src = process.argv[2] ? fs.readFileSync(process.argv[2],'utf8') : '';
const checks = [
 ['IDR routing verdict', /activate it there on the Brain tab/.test(src)],
 ['preserve input on failure (no unconditional lic.value="")', !/activateLicense\(lic\.value\.trim\(\)\);\s*lic\.value = ""/.test(src)],
 ['plainError for non-invalid', /plainError\(r\.error\)/.test(src)],
];
let fail=0; for(const [n,ok] of checks){console.log((ok?'PASS ':'FAIL ')+n); if(!ok)fail++;}
process.exit(fail?1:0);
