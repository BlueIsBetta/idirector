# Rift-Quality 3D Curriculum — mandatory addendum (Billy Dec 18 2026)

Billy: "Meta makes the Oculus Rift. I want Rift quality graphics. From now on expect
nothing less from you or from iDIRECTOR." Missing skills named by Billy, now mandatory:
3D web experience, Web3D integration, cinematic motion, lighting, Three.js performance
+ asset pipeline, Spline interaction, Pixar look, Blender character-artist design, WebGL.
Product law unchanged: 100% functional iDIRECTOR is the product; examples run through
iDIRECTOR improve iDIRECTOR itself. Live patch/test only, no bench/staging/simulation.

## 1. 3D web experience / Web3D integration
- Presence, not decoration: layered depth (fg/mg/bg parallax), volumetric-feeling
  subjects, gaze/pose acting, scene tells the product story in first viewport.
- Integration contract: 3D canvas is one organ in the page — lazy-init after first
  paint, pauses offscreen (IntersectionObserver + visibilitychange), graceful 2D/SVG
  fallback when WebGL unavailable, never blocks text/CTA, DPR capped (<=2, <=1.5 mobile).
- Pointer parallax/tilt subtle (<=6deg), touch-safe, reduced-motion = static scene.

## 2. WebGL / Three.js performance + asset pipeline
- Vendored Three.js already in iDIRECTOR source `lib/three.core.js` — use it, no CDN.
- Budgets: <=150k triangles hero scene, <=8 draw calls per subject group, instancing
  for repeats, merged geometry, texture <=1024 (512 mobile), KTX2/WebP where possible.
- Pipeline: model -> glTF/GLB (Draco/meshopt) -> validated (gltf-validator) ->
  lazy load with honest loading state -> dispose geometries/materials on teardown.
- Frame discipline: requestAnimationFrame, delta-time, no layout thrash, transform/
  opacity only in DOM layer, 60fps target / 30fps floor on mid phone, thermal-aware
  (reduce DPR/particles if frame time >24ms sustained).
- Shaders: custom only when material/lighting needs it; compile-warm, no per-frame
  allocation, uniform updates batched.

## 3. Cinematic motion
- Camera language: slow dolly/pan, ease cubic-bezier(0.16,1,0.3,1), overshoot pops
  (0.34,1.56,0.64,1), stagger 30-80ms, exits 30% faster, anticipation + follow-through.
- Idle life: breathing bob, blink, steam/particles, sparkle; scroll = camera move
  through scene sections; hover = light/pose response, not just scale.
- Reduced-motion: full static equivalent, zero information loss.

## 4. Lighting (the Rift read)
- Three-point: warm key, cool fill, rim/back for silhouette separation; soft shadows
  (PCFSoft, shadow map <=1024), baked AO/gradient where static, emissive accents.
- Color grading: filmic tone mapping (ACES), exposure tuned, <=3 hues 60-30-10,
  contrast >=4.5:1 text, no neon/AI-gradient cliche, text never over faces.

## 5. Spline interaction (pattern; account is a Billy edge)
- Spline-style grammar: drag-orbit subject, hover states per part, scroll-driven
  scene states, cursor-follow light. Rebuild original in Three.js/WebGL — no Spline
  account/embed dependency in buyer product without Billy order (accounts edge).
- Interaction honesty: every interactive element responds + does real work
  (menu/form/CTA); decorative orbit never traps scroll on mobile.

## 6. Pixar look + Blender character-artist design
- Character design: squash-and-stretch proportions, big readable silhouette at 120px,
  large expressive eyes, appeal shapes (round = friendly), pose line of action,
  gaze toward headline/CTA, materials: subsurface-feeling skin, glossy eyes, matte cloth.
- Blender pipeline (artist workflow, taught): blockout -> sculpt -> retopo ->
  UV -> texture paint -> rig/pose -> glTF export. Blender binary not installed on
  this VM (named gap); until installed, characters are hand-built SVG/Three.js
  primitives with same design rules, and glTF assets enter only via pipeline above.
- Products advertised by name from the order only; imaginary products illustrated,
  copy invents no facts/prices/hours; unknowns labeled.

## 7. Ownership
- Frontend agent + Aria: scene design, Pixar look, lighting, cinematic motion.
- Coding agent + Finn/Leo: Three.js/WebGL integration, performance budgets, pipeline.
- Backend agent + Maya: asset/contract integrity, honest loading/fallback states.
- QA agent + Devon: Rift checklist gate — depth, character, materials, lighting,
  motion, interaction, 390/320, fps/DPR, reduced-motion, fallback; flat/stale = FAIL.
- Assistant/Operator briefs must demand Rift floor; deterministic gate counts canvas/
  SVG/keyframes/transitions/form/menu before chair pass.

## 8. Acceptance (self-build + any example)
Depth layers move; character with face/gaze/pose; materials+lighting read 3D;
motion throughout + micro-interactions; working buttons/menu/forms; mobile clean;
reduced-motion + WebGL fallback honest; performance budgets met. Anything flat,
stale, static, emoji-icon, dead-CTA = FAIL -1, owner named, fix, rerun live.
