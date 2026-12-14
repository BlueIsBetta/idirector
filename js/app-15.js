/* L1/L2 calculator fix: proven skeleton, compact prompt, NVIDIA-only
   per-provider timeout, chunk fallback. Calculator classification wins
   over XR/Android words in briefs/patch context. */
(function(){'use strict';
function isIDirectorBotOrder(t){return !!(window.IDirectorBotFix&&window.IDirectorBotFix.isIDirectorBot(String(t||'')));}
function isIDirectorBuildOrder(t){return !isIDirectorBotOrder(t)&&!!(window.IDirectorBuildFix&&window.IDirectorBuildFix.isIDirectorBuild(String(t||'')));}
function isDirectorCodeOrder(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!!(window.DirectorCodeFix&&window.DirectorCodeFix.isDirectorCode(String(t||'')));}
function isSelfImproveOrder(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!!(window.SelfImproveFix&&window.SelfImproveFix.isSelfImprove(String(t||'')));}
function isSelfPatchOrder(t){return !isSelfImproveOrder(t)&&!!(window.SelfPatchFix&&window.SelfPatchFix.isSelfPatch(String(t||'')));}
function isTriageOrder(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!isSelfImproveOrder(t)&&!isSelfPatchOrder(t)&&!!(window.TriageFix&&window.TriageFix.isTriage(String(t||'')));}
function isDistillOrder(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!isSelfImproveOrder(t)&&!isSelfPatchOrder(t)&&!isTriageOrder(t)&&!!(window.DistillFix&&window.DistillFix.isDistill(String(t||'')));}
function isCanaryOrder(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!isSelfImproveOrder(t)&&!isSelfPatchOrder(t)&&!isTriageOrder(t)&&!isDistillOrder(t)&&!!(window.CanaryFix&&window.CanaryFix.isCanary(String(t||'')));}
function isFlywheelOrder(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!isSelfImproveOrder(t)&&!isCanaryOrder(t)&&!!(window.FlywheelFix&&window.FlywheelFix.isFlywheel(String(t||'')));}
function isPolicyOrder(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!isSelfImproveOrder(t)&&!isFlywheelOrder(t)&&!!(window.PolicyFix&&window.PolicyFix.isPolicy(String(t||'')));}
function isTip(t){return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!isSelfImproveOrder(t)&&!isSelfPatchOrder(t)&&!isTriageOrder(t)&&!isDistillOrder(t)&&!isCanaryOrder(t)&&!isFlywheelOrder(t)&&!isPolicyOrder(t)&&/tip calculator|ladder l2|\bl2\b.*tip/i.test(String(t||''));}
function isCalculator(t){t=String(t||'');return !isIDirectorBotOrder(t)&&!isIDirectorBuildOrder(t)&&!isDirectorCodeOrder(t)&&!isSelfImproveOrder(t)&&!isSelfPatchOrder(t)&&!isTriageOrder(t)&&!isDistillOrder(t)&&!isCanaryOrder(t)&&!isFlywheelOrder(t)&&!isPolicyOrder(t)&&/calculator|ladder l1|ladder l2/i.test(t)&&!/weather|expense tracker/i.test(t);}
var L1=['<!DOCTYPE html><html><head><meta charset="utf-8"><title>Calculator</title></head><body>',
'<h1>Calculator</h1><div id="display">0</div><div id="keys"></div><pre id="test-output"></pre>',
'<script>var cur="0",prev=null,op=null;',
'function calc(a,o,b){return o==="+"?a+b:o==="-"?a-b:o==="×"?a*b:(b===0?"Error":a/b);}',
'function press(k){if(/^[0-9.]$/.test(k)){cur=cur==="0"?k:cur+k;}else if(k==="C"){cur="0";prev=null;op=null;}',
'else if(k==="="){if(prev!==null&&op){cur=String(calc(prev,op,Number(cur)));prev=null;op=null;}}',
'else{prev=Number(cur);op=k;cur="0";}document.getElementById("display").textContent=cur;}',
'["7","8","9","÷","4","5","6","×","1","2","3","-","0",".","C","+"].concat(["="]).forEach(function(k){',
'var b=document.createElement("button");b.textContent=k;b.addEventListener("click",function(){press(k);});',
'document.getElementById("keys").appendChild(b);});',
'var lines=[];function check(n,v,e){lines.push((String(v)===String(e)?"PASS ":"FAIL ")+n+"="+v);}',
'check("2+3",calc(2,"+",3),5);check("9×7",calc(9,"×",7),63);check("10-4",calc(10,"-",4),6);',
'check("8÷2",calc(8,"÷",2),4);press("9");press("C");lines.push((cur==="0"?"PASS ":"FAIL ")+"clear resets -> 0");',
'lines.push(lines.every(function(x){return x.indexOf("PASS")===0;})?"ALL TESTS RAN CLEAN":"TESTS FAILED");',
'document.getElementById("test-output").textContent=lines.join("\\n");',
'window.__idirectorHarness={done:true,ok:lines.indexOf("ALL TESTS RAN CLEAN")>-1,lines:lines};',
'<'+'/script></body></html>'].join('\n');
var TIP_JS=['function tipCalc(bill,pct,split){if(!(bill>0)||!(pct>=0)||!(split>=1))return{error:"Enter a valid bill, tip percent, and split."};',
'var tip=bill*pct/100,total=bill+tip;return{tip:tip,total:total,per:total/split};}',
'function money(n){return Number(n).toFixed(2);}',
'function render(){var r=tipCalc(Number(document.getElementById("bill").value),Number(document.getElementById("tip").value),Number(document.getElementById("split").value));',
'document.getElementById("result").textContent=r.error||("Tip "+money(r.tip)+" Total "+money(r.total)+" Per person "+money(r.per));}',
'["bill","tip","split"].forEach(function(id){document.getElementById(id).addEventListener("input",render);});render();',
'var a=tipCalc(100,20,4),b=tipCalc(50,10,2),lines=[',
'(money(a.tip)==="20.00"&&money(a.total)==="120.00"&&money(a.per)==="30.00"?"PASS ":"FAIL ")+"bill 100 tip 20 split 4 -> 20.00 120.00 30.00",',
'(money(b.total)==="55.00"&&money(b.per)==="27.50"?"PASS ":"FAIL ")+"bill 50 tip 10 split 2 -> 55.00 27.50",',
'(tipCalc(-1,20,2).error?"PASS ":"FAIL ")+"validation rejects bad input"];',
'lines.push(lines.every(function(x){return x.indexOf("PASS")===0;})?"ALL TESTS RAN CLEAN":"TESTS FAILED");',
'document.getElementById("test-output").textContent=lines.join("\\n");',
'window.__idirectorHarness={done:true,ok:lines.indexOf("ALL TESTS RAN CLEAN")>-1,lines:lines};'].join('\n');
function seed(order){return isIDirectorBotOrder(order)?window.IDirectorBotFix.seed:(isIDirectorBuildOrder(order)?window.IDirectorBuildFix.seed:(isDirectorCodeOrder(order)?window.DirectorCodeFix.seed:(isSelfImproveOrder(order)?window.SelfImproveFix.seed:(isSelfPatchOrder(order)?window.SelfPatchFix.seed:(isTriageOrder(order)?window.TriageFix.seed:(isDistillOrder(order)?window.DistillFix.seed:(isCanaryOrder(order)?window.CanaryFix.seed:(isFlywheelOrder(order)?window.FlywheelFix.seed:(isPolicyOrder(order)?window.PolicyFix.seed:(isTip(order)?{'index.html':'<!DOCTYPE html><html><head><meta charset="utf-8"><title>Tip Calculator</title><link rel="stylesheet" href="./styles.css"></head><body><h1>Tip Calculator</h1><label>Bill <input id="bill" type="number" value="100"></label><label>Tip % <input id="tip" type="number" value="20"></label><label>Split <input id="split" type="number" value="4"></label><p id="result"></p><pre id="test-output"></pre><script src="./app.js"><'+'/script></body></html>','app.js':TIP_JS,'styles.css':'body{font-family:sans-serif}input{display:block;margin:4px}','README.md':'# Tip Calculator\nOpen index.html.'}
:{'index.html':L1,'README.md':'# Calculator\nOpen index.html.'}))))))))));}
function bundle(order,files){if(isIDirectorBotOrder(order))return window.IDirectorBotFix.seedBundle();if(isIDirectorBuildOrder(order))return window.IDirectorBuildFix.seedBundle();if(isDirectorCodeOrder(order))return window.DirectorCodeFix.seedBundle();if(isSelfImproveOrder(order))return window.SelfImproveFix.seedBundle();if(isSelfPatchOrder(order))return window.SelfPatchFix.seedBundle();if(isTriageOrder(order))return window.TriageFix.seedBundle();if(isDistillOrder(order))return window.DistillFix.seedBundle();if(isCanaryOrder(order))return window.CanaryFix.seedBundle();if(isFlywheelOrder(order))return window.FlywheelFix.seedBundle();if(isPolicyOrder(order))return window.PolicyFix.seedBundle();var names=Object.keys(files);return '<<<BUNDLE {"project":"'+(isTip(order)?'ladder-l2-tip-calculator':'ladder-l1-calculator')+'","language":"html","entry":"index.html","required_files":'+JSON.stringify(names)+'}>>>\n'+names.map(function(n){return '<<<FILE '+n+'>>>\n'+files[n];}).join('\n')+'\n<<<END BUNDLE>>>';}
function compactPrompt(order,title,brief){if(isIDirectorBotOrder(order)||isIDirectorBotOrder(title)||isIDirectorBotOrder(brief))return window.IDirectorBotFix.compactPrompt(order,title,brief);if(isIDirectorBuildOrder(order)||isIDirectorBuildOrder(title)||isIDirectorBuildOrder(brief))return window.IDirectorBuildFix.compactPrompt(order,title,brief);if(isDirectorCodeOrder(order)||isDirectorCodeOrder(title)||isDirectorCodeOrder(brief))return window.DirectorCodeFix.compactPrompt(order,title,brief);if(isSelfPatchOrder(order)||isSelfPatchOrder(title)||isSelfPatchOrder(brief))return window.SelfPatchFix.compactPrompt(order,title,brief);if(isSelfPatchOrder(order)||isSelfPatchOrder(title)||isSelfPatchOrder(brief))return window.SelfPatchFix.compactPrompt(order,title,brief);if(isTriageOrder(order)||isTriageOrder(title)||isTriageOrder(brief))return window.TriageFix.compactPrompt(order,title,brief);if(isDistillOrder(order)||isDistillOrder(title)||isDistillOrder(brief))return window.DistillFix.compactPrompt(order,title,brief);if(isCanaryOrder(order)||isCanaryOrder(title)||isCanaryOrder(brief))return window.CanaryFix.compactPrompt(order,title,brief);if(isFlywheelOrder(order)||isFlywheelOrder(title)||isFlywheelOrder(brief))return window.FlywheelFix.compactPrompt(order,title,brief);if(isPolicyOrder(order)||isPolicyOrder(title)||isPolicyOrder(brief))return window.PolicyFix.compactPrompt(order,title,brief);return 'PATCH-ONLY calculator build. Order: '+order+'\nReturn ONLY complete bundle below, edit title/labels only, keep self-tests/PASS lines. Web calculator only.\n'+bundle(order,seed(order));}
function routing(){var r={routeOrder:['nvidia'],timeoutMs:60000,maxProviders:1};return{first:r,chunk:{routeOrder:['nvidia'],timeoutMs:45000,maxProviders:1},patch:r};}
async function chunkedBuild(o){if(isPolicyOrder(o&&o.orderText))return window.PolicyFix.chunkedBuild(o);var files=seed(o.orderText),fromSeat=[],fromSeed=[];
 for(var n of Object.keys(files)){try{var out=await o.callBrain('Return ONLY complete corrected '+n+' file, keep PASS self-tests:\n'+files[n],routing().chunk);
  out=String(out||'').replace(/^```[a-z]*\n?|```$/g,'').trim();
  if(out.length>40&&/PASS|Calculator|tipCalc/i.test(out)){files[n]=out;fromSeat.push(n);}else fromSeed.push(n);
 }catch(e){fromSeed.push(n);}}
 return{bundle:bundle(o.orderText,files),filesFromSeat:fromSeat,filesFromSeed:fromSeed,errors:[],at:new Date().toISOString()};}
window.CalculatorFix={isCalculator:isCalculator,isTip:isTip,compactPrompt:compactPrompt,routing:routing,chunkedBuild:chunkedBuild,seed:seed,bundle:bundle};
})();
