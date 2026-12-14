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
        '<figure class="pixar-office"><img src="assets/office-team.jpg" alt="">'+
        '<figcaption>Maya writes the spec · Finn builds it · Devon tests it</figcaption></figure>';
      stage.insertBefore(hero,stage.firstChild);
    }

    [['.sx-orb-director','assets/avatar-director.jpg','Director'],
     ['.sx-orb-operator','assets/avatar-operator.jpg','Operator'],
     ['.sx-orb-assistant','assets/avatar-assistant.jpg','Assistant']].forEach(function(a){
      var orb=document.querySelector(a[0]); if(!orb||orb.querySelector('.pixar-avatar'))return;
      var img=document.createElement('img'); img.className='pixar-avatar'; img.src=a[1]; img.alt=a[2];
      var inner=orb.querySelector('.sx-orb-in')||orb;
      Array.prototype.forEach.call(inner.children,function(c){c.style.display='none';});
      inner.appendChild(img);
    });
    [['Maya','assets/avatar-maya.jpg'],['Finn','assets/avatar-finn.jpg'],['Devon','assets/avatar-devon.jpg']].forEach(function(a){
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
  if(logo&&!logo.querySelector('img')){
    logo.textContent='';
    var li=document.createElement('img');li.src='assets/favicon-192.png';li.alt='iDIRECTOR';
    logo.appendChild(li);
  }
  document.querySelectorAll('.pixar-avatar').forEach(function(img){
    img.loading='eager';img.decoding='async';
  });
}catch(e){}})();
