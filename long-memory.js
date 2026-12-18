/* iDIRECTOR Long Memory (Billy Dec 15).
   Retrieval layer only, not model weights: BM25 + dedupe + synonyms +
   budget packing with citations. Zero dependencies, text never executed.
   DIRECT THE TEAM. BUILD THE THING. Created by Billy Fouts. */
(function () {
  'use strict';
  var STOP = {what:1,is:1,the:1,a:1,an:1,of:1,for:1,to:1,in:1,does:1,did:1,was:1,were:1,which:1,who:1,how:1,must:1,through:1,it:1,its:1,on:1,and:1,or:1,be:1,by:1,at:1,from:1,with:1,that:1,this:1,are:1,as:1,into:1,about:1};
  var SYN = {write:['spec','draft'],spec:['write','plan'],check:['quality','review','reject'],quality:['check'],bad:['reject','fail'],reject:['bad','denied'],provider:['brain','model'],brain:['provider','model','key'],internal:['never','private'],never:['internal'],show:['display','visible'],format:['pattern','license'],license:['format','key'],build:['make','create'],price:['cost','pay']};
  function stem(t){ if(t.length>4&&/ies$/.test(t))return t.slice(0,-3)+'y'; if(t.length>5&&/ing$/.test(t))return t.slice(0,-3); if(t.length>4&&/ed$/.test(t))return t.slice(0,-2); if(t.length>4&&/(sses|xes|zes|ches|shes)$/.test(t))return t.slice(0,-2); if(t.length>3&&/s$/.test(t)&&!/ss$/.test(t))return t.slice(0,-1); return t; }
  function tokens(s){ var out=[],m,re=/[a-z0-9][a-z0-9_.\/-]*/g; s=String(s||'').toLowerCase(); while((m=re.exec(s))){ var t=m[0].replace(/^[.\/]+|[.\/]+$/g,''); if(t)out.push(stem(t)); } return out; }
  function hash(s){ var h=5381,i; for(i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0; return h.toString(16); }
  function LongMemory(){ this.chunks=[]; this.df={}; this.avglen=0; this.seen={}; this.N=0; }
  LongMemory.prototype.addDocument=function(source,text){
    text=String(text||''); var size=700,step=450,i,piece,h,tf,toks,j;
    for(i=0;i<text.length;i+=step){ piece=text.slice(i,i+size); h=hash(piece.toLowerCase().replace(/\s+/g,' '));
      if(this.seen[h]){ if(i+size>=text.length)break; continue; } this.seen[h]=1;
      tf={}; toks=tokens(piece); for(j=0;j<toks.length;j++)tf[toks[j]]=(tf[toks[j]]||0)+1;
      if(!toks.length){ if(i+size>=text.length)break; continue; }
      this.chunks.push({source:source,offset:i,text:piece,tf:tf,len:toks.length});
      for(var k in tf)this.df[k]=(this.df[k]||0)+1;
      if(i+size>=text.length)break; }
    return this; };
  LongMemory.prototype.build=function(){ var s=0,i; for(i=0;i<this.chunks.length;i++)s+=this.chunks[i].len; this.N=this.chunks.length; this.avglen=s/Math.max(1,this.N); return this; };
  LongMemory.prototype.idf=function(t){ var df=this.df[t]||0; return Math.log(1+(this.N-df+0.5)/(df+0.5)); };
  LongMemory.prototype.pack=function(query,budget){
    budget=budget||4000; var qw={},qt=tokens(query),i,j;
    for(i=0;i<qt.length;i++){ if(STOP[qt[i]])continue; qw[qt[i]]=(qw[qt[i]]||0)+1;
      var syn=SYN[qt[i]]||[]; for(j=0;j<syn.length;j++)qw[stem(syn[j])]=(qw[stem(syn[j])]||0)+0.45; }
    var self=this,scored=this.chunks.map(function(c){ var s=0;
      for(var t in qw){ var f=c.tf[t]; if(!f)continue; s+=qw[t]*self.idf(t)*f*2.2/(f+1.2*(0.25+0.75*c.len/Math.max(1,self.avglen))); }
      if(/\.(md|txt)$/i.test(c.source))s*=1.15; return {c:c,s:s}; })
      .filter(function(x){return x.s>0;}).sort(function(a,b){return b.s-a.s;});
    var out=[],used=0,picked=[];
    for(i=0;i<scored.length;i++){ var c=scored[i].c;
      var flat=c.text.replace(/\s+/g,' ').trim(); var at=-1;
      for(var q in qw){ var ix=flat.toLowerCase().indexOf(q); if(ix!==-1&&(at===-1||ix<at))at=ix; }
      var snip=flat.slice(Math.max(0,at-120),Math.max(0,at-120)+420);
      var line='['+c.source+'@'+c.offset+'] '+snip;
      if(used+line.length+1>budget)continue;
      // MMR-lite: skip near-duplicate snippets already picked
      var dup=false; for(j=0;j<picked.length;j++){ if(picked[j].slice(0,200)===snip.slice(0,200)){dup=true;break;} }
      if(dup)continue; picked.push(snip); out.push(line); used+=line.length+1; }
    return out.join('\n'); };
  // Convenience: pack shared memory + task history for a query, budget-capped.
  // Falls back to full text when memory is already small (no regression).
  function packSharedMemory(query,budget){
    budget=budget||4000; if(budget<0)return ''; var full='';
    var stored=null; try{ stored=localStorage.getItem('idirector-memory-v1'); }catch(e){}
    if(stored!==null&&stored!==undefined) full=stored;
    else { var el=(typeof document!=='undefined')&&document.getElementById('shared-memory-textarea'); full=(el&&el.value)?el.value:''; }
    if(!query||full.length<=budget)return full;
    var lm=new LongMemory(); lm.addDocument('shared-memory.md',full).build();
    var head=full.slice(0,Math.min(800,budget)); // directives head always kept, within budget
    var packed=lm.pack(query,Math.max(0,budget-head.length-1));
    return packed?(head+'\n'+packed):full.slice(0,budget); }
  var api={LongMemory:LongMemory,packSharedMemory:packSharedMemory,tokens:tokens,stem:stem};
  if(typeof window!=='undefined'){ window.LongMemory=api; window.LongMemoryPack=packSharedMemory; }
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
