/* iDIRECTOR Pixar UI enhancer — decorative only. No IDs/handlers/storage logic touched.
   Classic rollback: ?classic=1 or localStorage idirector-ui-classic=1 */
(function(){
  try{
    var q=new URLSearchParams(location.search);
    if(q.get('classic')==='1'){localStorage.setItem('idirector-ui-classic','1');return;}
    if(q.get('pixar')==='1'){localStorage.removeItem('idirector-ui-classic');}
    if(localStorage.getItem('idirector-ui-classic')==='1')return;
    document.body.classList.add('pixar-theme');
    var stage=document.querySelector('.sx-stage-card');
    if(stage&&!document.querySelector('.pixar-hero')){
      var hero=document.createElement('div');hero.className='pixar-hero';hero.setAttribute('aria-hidden','true');
      hero.innerHTML='<div class="pixar-slogan">Direct the team. <b>Build the thing.</b></div>'+
        '<figure class="pixar-office"><img src="assets/office-team.jpg?v=20261214-pixar3" alt="">'+
        '<figcaption>Maya writes the spec · Finn builds it · Devon tests it</figcaption></figure>';
      stage.insertBefore(hero,stage.firstChild);
    }

    [['.sx-orb-director','assets/avatar-director-pixar-v3.jpg?v=20261214-pixar3','Director'],
     ['.sx-orb-operator','assets/avatar-operator-pixar-v3.jpg?v=20261214-pixar3','Operator'],
     ['.sx-orb-assistant','assets/avatar-assistant-pixar-v3.jpg?v=20261214-pixar3','Assistant']].forEach(function(a){
      var orb=document.querySelector(a[0]); if(!orb||orb.querySelector('.pixar-avatar'))return;
      var img=document.createElement('img'); img.className='pixar-avatar'; img.src=a[1]; img.alt=a[2];
      var inner=orb.querySelector('.sx-orb-in')||orb;
      Array.prototype.forEach.call(inner.children,function(c){c.style.display='none';});
      inner.appendChild(img);
    });
    [['Maya','assets/avatar-maya-pixar-v3.jpg?v=20261214-pixar3'],['Finn','assets/avatar-finn-pixar-v3.jpg?v=20261214-pixar3'],['Devon','assets/avatar-devon-pixar-v3.jpg?v=20261214-pixar3']].forEach(function(a){
      document.querySelectorAll('.sx-crew').forEach(function(crew){
        var name=crew.querySelector('.sx-crew-name');
        if(!name||name.textContent.trim()!==a[0])return;
        var orb=crew.querySelector('.sx-crew-orb'); if(!orb||orb.querySelector('.pixar-avatar'))return;
        var img=document.createElement('img'); img.className='pixar-avatar'; img.src=a[1]; img.alt=a[0];
        var inner=orb.querySelector('.sx-orb-in')||orb;
        Array.prototype.forEach.call(inner.children,function(c){c.style.display='none';});
        inner.appendChild(img);
      });
    });
    var board=document.querySelector('.sx-board-card');
    if(board&&!document.querySelector('.pixar-approval')){
      var ap=document.createElement('div');ap.className='pixar-approval';
      ap.innerHTML='<div class="chair">🪑</div><div><strong>Approval Chair — your OK to ship</strong>'+
        '<span>Nothing ships without the Director.</span></div>'+
        '<button type="button">Review decisions ✓</button>';
      ap.querySelector('button').addEventListener('click',function(){if(window.switchTab)switchTab('decisions');});
      board.appendChild(ap);
      var ft=document.createElement('div');ft.className='pixar-footer';
      ft.innerHTML='<span>Created by Billy Fouts</span><span>blueisbetta.github.io/idirector</span>';
      board.appendChild(ft);
    }
    var head=document.querySelector('.sx-head-right');
    if(head&&!document.querySelector('.pixar-classic-btn')){
      var b=document.createElement('button');b.className='pixar-classic-btn';b.textContent='Classic view';
      b.title='Turn off the Pixar theme (rollback)';
      b.addEventListener('click',function(){localStorage.setItem('idirector-ui-classic','1');location.reload();});
      head.appendChild(b);
    }
  }catch(e){/* theme must never break the app */}
})();

/* Pixar portrait avatars stay the cast: Director/Operator/Assistant match Maya/Finn/Devon hero.
   Alive motion is CSS on the portraits; Operator glow follows its real data-state. */
(function(){try{
  if(localStorage.getItem('idirector-ui-classic')==='1')return;
  var op=document.querySelector('.sx-orb-operator');
  if(op&&window.MutationObserver){
    var sync=function(){op.classList.toggle('pixar-talking',/talk|speak|listen/i.test(op.getAttribute('data-state')||''));};
    new MutationObserver(sync).observe(op,{attributes:true,attributeFilter:['data-state']});sync();
  }
}catch(e){}})();

/* Supreme Pixar cast + logo: detailed portraits are steady state, no toy overlay swap. */
(function(){try{
  if(localStorage.getItem('idirector-ui-classic')==='1')return;
  document.querySelectorAll('.pixar-3d').forEach(function(c){c.remove();});
  var logo=document.querySelector('.sx-logo');
  if(logo){
    var li=logo.querySelector('img');
    if(!li){logo.textContent='';li=document.createElement('img');logo.appendChild(li);}
    li.src='assets/favicon-192.png?v=20261214-pixar3';li.alt='iDIRECTOR';
  }
  document.querySelectorAll('.pixar-avatar').forEach(function(img){
    img.loading='eager';img.decoding='async';
  });
}catch(e){}})();

/* Steady state: Pixar portraits never swap back to toy/canvas/letter orbs. */
(function(){try{
  if(localStorage.getItem('idirector-ui-classic')==='1')return;
  var CAST={director:'assets/avatar-director-pixar-v3.jpg?v=20261214-pixar3',
    operator:'assets/avatar-operator-pixar-v3.jpg?v=20261214-pixar3',
    assistant:'assets/avatar-assistant-pixar-v3.jpg?v=20261214-pixar3',
    Maya:'assets/avatar-maya-pixar-v3.jpg?v=20261214-pixar3',
    Finn:'assets/avatar-finn-pixar-v3.jpg?v=20261214-pixar3',
    Devon:'assets/avatar-devon-pixar-v3.jpg?v=20261214-pixar3'};
  function paint(orb,src,alt){
    if(!orb)return;
    orb.querySelectorAll('.pixar-3d,canvas').forEach(function(c){c.style.display='none';});
    var inner=orb.querySelector('.sx-orb-in')||orb;
    var img=inner.querySelector('img.pixar-avatar');
    if(!img){img=document.createElement('img');img.className='pixar-avatar';inner.appendChild(img);}
    if(img.getAttribute('src')!==src)img.src=src;
    img.alt=alt;img.loading='eager';img.decoding='async';img.style.display='block';
    Array.prototype.forEach.call(inner.children,function(c){if(c!==img)c.style.display='none';});
  }
  function apply(){
    paint(document.querySelector('.sx-orb-director'),CAST.director,'Director');
    paint(document.querySelector('.sx-orb-operator'),CAST.operator,'Operator');
    paint(document.querySelector('.sx-orb-assistant'),CAST.assistant,'Assistant');
    document.querySelectorAll('.sx-crew').forEach(function(crew){
      var name=crew.querySelector('.sx-crew-name');
      if(name&&CAST[name.textContent.trim()])paint(crew.querySelector('.sx-crew-orb'),CAST[name.textContent.trim()],name.textContent.trim());
    });
    document.querySelectorAll('.pixar-3d').forEach(function(c){c.remove();});
  }
  apply();
  var t=null;
  new MutationObserver(function(){clearTimeout(t);t=setTimeout(apply,60);})
    .observe(document.body,{childList:true,subtree:true});
  setInterval(apply,2000);
}catch(e){}})();

/* Billy Dec 14 2026: no version/build wording visible anywhere in the UI.
   Decorative text scrub only — machinery, IDs, storage, dispatch untouched. */
(function(){try{
  var PATTERNS=[/v2\.49\s*·\s*b20261212-idirectorbot2/g,/b20261212-idirectorbot2/g,/\bv2\.49\b/g,/idirectorbot2/gi];
  var busy=false;
  function scrub(){
    if(busy)return; busy=true;
    try{
      var stamp=document.getElementById('version-stamp');
      if(stamp)stamp.remove();
      document.querySelectorAll('span').forEach(function(s){
        if(s.textContent.indexOf('Seat Quality + Truthful Status')>-1){
          var card=s.closest('.bg-slate-900'); if(card)card.style.display='none';
        }
      });
      var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
      var nodes=[]; while(walker.nextNode())nodes.push(walker.currentNode);
      nodes.forEach(function(n){
        var t=n.nodeValue, out=t;
        PATTERNS.forEach(function(p){out=out.replace(p,'');});
        if(out!==t)n.nodeValue=out.replace(/\s{2,}/g,' ').trim()?out:'';
      });
    }catch(e){}
    busy=false;
  }
  scrub();
  var t=null;
  new MutationObserver(function(){clearTimeout(t);t=setTimeout(scrub,80);})
    .observe(document.body,{childList:true,subtree:true,characterData:true});
}catch(e){}})();
