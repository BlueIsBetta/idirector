/* iDIRECTOR Rift-quality interaction layer (Billy Dec 18 2026).
   Decorative/interaction only: no IDs, handlers, storage, or dispatch logic.
   Depth parallax + sparkle lighting on the hero scene, scroll reveal,
   card tilt. Reduced-motion = static scene; fallback is the Pixar
   portrait cast already in ui-theme.js. */
(function(){try{
  if(localStorage.getItem('idirector-ui-classic')==='1')return;
  var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var office=document.querySelector('.pixar-office');
  if(office&&!office.querySelector('.rift-layer')){
    ['rift-layer rift-glow','rift-layer rift-vignette'].forEach(function(c){
      var d=document.createElement('div');d.className=c;d.setAttribute('aria-hidden','true');
      office.appendChild(d);});
    var sp=document.createElement('div');sp.className='rift-layer rift-sparkles';
    sp.setAttribute('aria-hidden','true');
    for(var i=0;i<14;i++){var s=document.createElement('i');
      s.style.left=(6+((i*67)%88))+'%';s.style.top=(8+((i*41)%76))+'%';
      s.style.animationDelay=(-i*0.37)+'s';sp.appendChild(s);}
    office.appendChild(sp);
    if(!reduced){
      var layers=office.querySelectorAll('.rift-layer'),img=office.querySelector('img'),raf=0;
      office.addEventListener('pointermove',function(e){
        if(raf)return;raf=requestAnimationFrame(function(){raf=0;
          var r=office.getBoundingClientRect();
          var x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
          layers.forEach(function(l,j){l.style.transform=
            'translate3d('+(x*(j+1)*9)+'px,'+(y*(j+1)*7)+'px,0)';});
          if(img)img.style.transform='translate3d('+(-x*8)+'px,'+(-y*6)+'px,0) scale(1.06)';
        });});
      office.addEventListener('pointerleave',function(){
        layers.forEach(function(l){l.style.transform='';});
        if(img)img.style.transform='';});
    }
  }
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){
      if(e.isIntersecting){e.target.classList.add('rift-in');io.unobserve(e.target);}});},
      {threshold:.12});
    document.querySelectorAll('.sx-card,.sx-crew,.office-desk').forEach(function(el){
      el.classList.add('rift-reveal');io.observe(el);});
  }
}catch(e){/* Rift layer must never break the app */}})();
