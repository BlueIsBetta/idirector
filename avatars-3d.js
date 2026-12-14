/* iDIRECTOR live 3D avatars — decorative theme layer only.
   Procedural Three.js cartoon busts: blink, gaze, breathing, lip-sync mouth,
   typing arms, state reactions read from existing DOM text. Static Pixar
   poster stays underneath; any failure leaves the poster. No app logic. */
import * as THREE from './lib/three.module.js';

const CAST = {
  Director:  { skin:0xf2b98a, hair:0x3a2a1c, outfit:0x16316f, accent:0xf5b544, style:'director' },
  Operator:  { skin:0xe8a87c, hair:0x1c1c22, outfit:0x2f6bff, accent:0x8db4ff, style:'headset' },
  Assistant: { skin:0xf6c79b, hair:0x6b3f22, outfit:0x38bdf8, accent:0xffffff, style:'tablet' },
  Maya:      { skin:0xc68863, hair:0x241612, outfit:0x7c5cff, accent:0xc4b5fd, style:'bun' },
  Finn:      { skin:0xf2b98a, hair:0x8a5a2b, outfit:0x2563eb, accent:0x93c5fd, style:'hoodie' },
  Devon:     { skin:0x8d5a3b, hair:0x14100c, outfit:0x16a34a, accent:0x86efac, style:'glasses' }
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mat = c => new THREE.MeshStandardMaterial({ color:c, roughness:.55, metalness:.05 });
const sphere = (r,c,x=0,y=0,z=0,sx=1,sy=1,sz=1) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r,28,22), mat(c));
  m.position.set(x,y,z); m.scale.set(sx,sy,sz); return m;
};
const box = (w,h,d,c,x=0,y=0,z=0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat(c));
  m.position.set(x,y,z); return m;
};

function buildCharacter(name, cfg){
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  // torso / outfit
  const torso = sphere(.62, cfg.outfit, 0,-.95,0, 1.15,.95,.72); body.add(torso);
  body.add(box(.16,.5,.06, cfg.accent, 0,-.82,.42)); // shirt stripe / tie
  // arms (typing pivots)
  const arms = [];
  [-1,1].forEach(s=>{
    const pivot = new THREE.Group(); pivot.position.set(.58*s,-.72,.08);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.13,.42,6,14), mat(cfg.outfit));
    arm.position.set(.08*s,-.28,.12); arm.rotation.z = .5*s; arm.rotation.x = -.7;
    const hand = sphere(.14, cfg.skin, .2*s,-.52,.38);
    pivot.add(arm, hand); body.add(pivot); arms.push(pivot);
  });
  // laptop for crew/operator feel
  if (['Operator','Maya','Finn','Devon'].includes(name)){
    const lap = new THREE.Group(); lap.position.set(0,-1.28,.52); lap.rotation.x=-.35;
    lap.add(box(.78,.52,.05,0x1e293b,0,.18,0));
    const screen = box(.68,.42,.02,0x8db4ff,0,.18,.035);
    screen.material = new THREE.MeshStandardMaterial({color:0x8db4ff, emissive:0x2f6bff, emissiveIntensity:.55, roughness:.3});
    lap.add(screen); body.add(lap);
  }
  if (cfg.style==='tablet') body.add(box(.5,.66,.05,0x1e293b,.42,-1.05,.5));

  const head = new THREE.Group(); head.position.y = .12; g.add(head);
  head.add(sphere(.62, cfg.skin, 0,0,0, .92,1.02,.9));            // skull/face
  head.add(sphere(.16, cfg.skin, -.58,-.02,0));                    // ears
  head.add(sphere(.16, cfg.skin,  .58,-.02,0));
  head.add(sphere(.11, cfg.skin, 0,-.14,.56, .8,1.15,.8));         // nose
  const cheekL = sphere(.13,0xf59e8c,-.34,-.26,.48,1,.7,.45);
  const cheekR = sphere(.13,0xf59e8c, .34,-.26,.48,1,.7,.45);
  cheekL.material.transparent = cheekR.material.transparent = true;
  cheekL.material.opacity = cheekR.material.opacity = .55;
  head.add(cheekL, cheekR);
  // hair cap + styles
  const hair = sphere(.66, cfg.hair, 0,.2,-.1, .96,.82,.94); head.add(hair);
  const faceCut = sphere(.6, cfg.skin, 0,-.06,.14, .88,.96,.86); head.add(faceCut);
  if (cfg.style==='bun') head.add(sphere(.26,cfg.hair,0,.72,-.28));
  if (cfg.style==='hoodie'){ const hood = new THREE.Mesh(new THREE.TorusGeometry(.62,.16,14,32), mat(cfg.outfit));
    hood.position.set(0,.05,-.08); head.add(hood); }
  if (cfg.style==='director'){ const cap = box(.7,.1,.5,cfg.accent,0,.62,.18); cap.rotation.x=-.15; head.add(cap); }
  if (cfg.style==='headset'){
    const band = new THREE.Mesh(new THREE.TorusGeometry(.64,.055,12,36,Math.PI), mat(0x1e293b));
    band.position.y=.08; head.add(band);
    head.add(sphere(.17,0x1e293b,-.6,-.05,.05, .55,1,1));
    head.add(sphere(.17,0x1e293b, .6,-.05,.05, .55,1,1));
    const mic = new THREE.Mesh(new THREE.CapsuleGeometry(.035,.34,4,10), mat(0x1e293b));
    mic.position.set(.48,-.38,.42); mic.rotation.z=1.1; head.add(mic);
    head.add(sphere(.07,cfg.accent,.3,-.46,.52));
  }
  if (cfg.style==='glasses'){
    [-1,1].forEach(s=>{
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.17,.028,10,28), mat(0x1e293b));
      ring.position.set(.24*s,.08,.55); head.add(ring);
    });
    head.add(box(.16,.04,.03,0x1e293b,0,.1,.56));
  }
  // eyes: white, iris, pupil, highlight — blink by scaling group
  const eyes = [];
  [-1,1].forEach(s=>{
    const eye = new THREE.Group(); eye.position.set(.24*s,.06,.52);
    eye.add(sphere(.135,0xffffff,0,0,0, .9,1.15,.55));
    const iris = sphere(.07,0x2b1a12,0,0,.075,1,1,.5); eye.add(iris);
    eye.add(sphere(.028,0xffffff,.03,.045,.13));
    const brow = box(.22,.045,.04,cfg.hair,0,.24,.03); brow.rotation.z=-.12*s; eye.add(brow);
    head.add(eye); eyes.push(eye);
  });
  // mouth: lip-sync by scaling open cavity + smile arc
  const mouth = new THREE.Group(); mouth.position.set(0,-.38,.54); head.add(mouth);
  const cavity = sphere(.11,0x7f1d2d,0,0,0,1.25,.35,.4); mouth.add(cavity);
  const teeth = box(.16,.045,.02,0xffffff,0,.035,.045); mouth.add(teeth);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(.13,.028,10,28,Math.PI), mat(0xc25e6e));
  lip.rotation.z = Math.PI; lip.position.z=.03; mouth.add(lip);
  return { group:g, head, body, eyes, mouth, cavity, arms };
}

function stateFor(name, el){
  const t = (document.body.innerText || '').toUpperCase();
  if (name==='Operator'){ const ds=(document.querySelector('#living-operator-avatar')||{}).dataset?.state||''; return /work|plan|speak|listen|talk/i.test(ds)||t.includes('LISTENING') ? 'speaking' : 'idle'; }
  const crew = el.closest('.sx-crew');
  const s = crew ? crew.textContent.toUpperCase() : '';
  if (/WORKING|BUILDING|TYPING/.test(s)) return 'typing';
  if (/BLOCKED|ERROR/.test(s)) return 'blocked';
  if (/DONE|READY/.test(s)) return 'happy';
  if (/LISTENING|STANDBY/.test(s)) return 'listening';
  return 'idle';
}

function mount(name, orb){
  if (!orb || orb.querySelector('.pixar-3d')) return;
  const inner = orb.querySelector('.sx-orb-in') || orb;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true }); }
  catch(e){ return; } // static poster remains
  renderer.setPixelRatio(Math.min(devicePixelRatio||1, 1.5));
  const size = Math.max(72, Math.min(220, orb.clientWidth||120));
  renderer.setSize(size, size);
  renderer.domElement.className = 'pixar-3d';
  renderer.domElement.setAttribute('aria-hidden','true');
  inner.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(34, 1, .1, 20);
  cam.position.set(0,.05,4.4); cam.lookAt(0,-.15,0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2f4a8a, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.5,3,4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8db4ff, 1.1); rim.position.set(-3,1.5,-2); scene.add(rim);
  const ch = buildCharacter(name, CAST[name]);
  ch.group.position.y = .28; scene.add(ch.group);

  let visible = true, hover = false, last = 0, state = 'idle', stateAt = 0;
  let nextBlink = performance.now() + 1200 + Math.random()*3000;
  const phase = Math.random()*Math.PI*2;
  new IntersectionObserver(es=>{ visible = es[0].isIntersecting; }).observe(orb);
  orb.addEventListener('pointerenter', ()=> hover = true);
  orb.addEventListener('pointerleave', ()=> hover = false);
  renderer.domElement.addEventListener('webglcontextlost', e=>{ e.preventDefault(); renderer.domElement.remove(); });

  function frame(now){
    requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    if (now - last < 33) return; last = now;               // ~30fps idle cap
    if (now - stateAt > 900){ state = hover ? 'speaking' : stateFor(name, orb); stateAt = now; }
    const t = now/1000 + phase;
    // breathing + sway + gaze wander
    ch.group.position.y = .28 + Math.sin(t*1.6)*.035;
    ch.head.rotation.y = Math.sin(t*.55)*.16;
    ch.head.rotation.x = Math.sin(t*.8)*.05 + (state==='typing' ? .14 : 0);
    ch.head.rotation.z = Math.sin(t*.45)*.035 + (state==='blocked' ? Math.sin(t*14)*.03 : 0);
    if (state==='happy') ch.head.position.y = .12 + Math.abs(Math.sin(t*4))*.05;
    // blink: scheduled 140ms, not sine
    let blink = 1;
    const bt = (now - nextBlink)/140;
    if (bt >= 0 && bt < 1) blink = Math.max(.08, 1 - Math.sin(bt*Math.PI));
    if (bt >= 1) nextBlink = now + 2400 + Math.random()*2800;
    ch.eyes.forEach(e=> e.scale.y = blink);
    // lip sync: viseme-ish cycling while speaking/listening-hover
    const talk = state==='speaking' ? (Math.sin(t*11)*.5+.5)*(Math.sin(t*3.7)*.5+.5) : 0;
    ch.cavity.scale.y = .35 + talk*1.5;
    ch.cavity.scale.x = 1.25 - talk*.35;
    ch.mouth.position.y = -.38 - talk*.03;
    // typing arms
    const typing = state==='typing' || state==='speaking';
    ch.arms.forEach((a,i)=>{ a.rotation.x = typing ? Math.sin(t*9 + i*Math.PI)*.16 : Math.sin(t*1.6+i)*.03; });
    renderer.render(scene, cam);
    if (reduced) return;
  }
  renderer.render(scene, cam);
  if (!reduced) requestAnimationFrame(frame);
}

export function mountLiveAvatars(){
  try{
    [['.sx-orb-director','Director'],['.sx-orb-operator','Operator'],['.sx-orb-assistant','Assistant']]
      .forEach(([sel,name])=> mount(name, document.querySelector(sel)));
    document.querySelectorAll('.sx-crew').forEach(crew=>{
      const n = crew.querySelector('.sx-crew-name');
      const name = n && n.textContent.trim();
      if (CAST[name]) mount(name, crew.querySelector('.sx-crew-orb'));
    });
  }catch(e){/* posters remain */}
}
mountLiveAvatars();
