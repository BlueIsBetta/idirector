/* Self-improve under lock — proposal, proof, approval, sandbox only. */
(function(){'use strict';
function hash(s){var h=5381;for(var i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(16).padStart(8,'0');}
var audit=[];try{audit=JSON.parse(localStorage.getItem('selfImproveAudit')||'[]');}catch(e){}
function log(ev,data){var prev=audit.length?audit[audit.length-1].hash:'0';var e={at:new Date().toISOString(),ev:ev,data:data,prev:prev};e.hash=hash(JSON.stringify(e));audit.push(e);try{localStorage.setItem('selfImproveAudit',JSON.stringify(audit));}catch(x){}return e;}
window.selfImproveGate={
 propose:function(patch,baseline,before,after,scope){
  if(/gate|approval|self.?mod/i.test(scope||''))return{ok:false,reason:'forbidden scope'};
  var pkt={patchHash:hash(patch),baselineHash:hash(baseline),scope:scope,before:before,after:after,nonce:hash(patch+Date.now()+Math.random())};
  pkt.keep=after>before;log('propose',pkt);return{ok:true,packet:pkt,verdict:pkt.keep?'keep candidate':'revert'};},
 apply:function(pkt,approval,sandbox){
  if(!pkt||!pkt.keep)return{ok:false,reason:'reverted: no measured improvement'};
  if(!approval||approval.by!=='Billy Fouts'||approval.patchHash!==pkt.patchHash||approval.baselineHash!==pkt.baselineHash||approval.scope!==pkt.scope||!approval.at)return{ok:false,reason:'approval denied'};
  var used=[];try{used=JSON.parse(localStorage.getItem('selfImproveUsed')||'[]');}catch(e){}
  if(used.indexOf(pkt.nonce)>-1)return{ok:false,reason:'one-shot: already applied'};
  used.push(pkt.nonce);try{localStorage.setItem('selfImproveUsed',JSON.stringify(used));}catch(e){}
  if(sandbox)sandbox.applied=pkt.patchHash;log('apply-sandbox',pkt);return{ok:true,sandboxOnly:true};},
 audit:function(){return audit.slice();}
};
function panel(){try{if(new URLSearchParams(location.search).get('dev')==='1')localStorage.setItem('idirector-dev-tools-v1','1');if(localStorage.getItem('idirector-dev-tools-v1')!=='1')return;}catch(e){return;}if(document.getElementById('self-improve-lock'))return;
 var d=document.createElement('section');d.id='self-improve-lock';
 d.style.cssText='background:#0B1D3A;color:#fff;border:1px solid #2E9BFF;border-radius:16px;padding:16px;margin:16px;font-family:Inter,system-ui,sans-serif';
 d.innerHTML='<h2 style="font-family:Montserrat,Inter,sans-serif;margin:0 0 8px">Self-improve under lock</h2><p style="margin:0">Propose a change, prove it better on locked tests, revert if worse. Nothing applies without Director approval — sandbox only.</p>';
 (document.querySelector('main')||document.body).appendChild(d);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',panel);else panel();
})();
