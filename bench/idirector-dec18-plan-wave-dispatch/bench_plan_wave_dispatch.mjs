#!/usr/bin/env node
/* Plan-wave dispatch bench (authored Dec 18 2026, bench only, score 0).
   Finn/Zoe/Devon diagnostics, authorship disclosed, not team proof.
   Claim under test: pumpQueuedDispatches (js/app-04.js) now lets the
   plan-scheduler organ (js/app-51.js selectWave) decide each pump wave
   -- one queued dispatch per owner seat, busy seats + ladder barrier as
   blockedPaths, fail-open fallback to the proven queue -- and the
   started set/order is identical to the pre-fix hand-rolled pump.
   Able to fail: pre-fix app-04 has no selectWave call, no __waveQueued,
   and the old cache tag, so the static checks fail there. Executes only
   the authored app-51 organ; no cloned-code suite is run.
   Usage: node bench/idirector-dec18-plan-wave-dispatch/bench_plan_wave_dispatch.mjs [root] */
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..', '..');
let failures = 0, checks = 0;
function check(name, ok, detail = '') {
  checks++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
  if (!ok) failures++;
}
const app04 = readFileSync(join(root, 'js/app-04.js'), 'utf8');
const index = readFileSync(join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(readFileSync(join(root, 'ASSEMBLY-MANIFEST.json'), 'utf8'));

/* ---- static wiring checks (fail on pre-fix tree) ---- */
check('app-04 calls selectWave', app04.includes('__sched.selectWave(__planned, [], { blockedPaths: __blockedPaths })'));
check('app-04 reads window.iDirectorPlanScheduler', app04.includes('window.iDirectorPlanScheduler'));
check('pump iterates the wave, not the raw queue', app04.includes('for (var qi = 0; qi < __waveQueued.length; qi++)'));
check('fail-open fallback to proven queue', app04.includes('catch (e) { __waveQueued = queued; }'));
check('busy+ladder are blockedPaths', app04.includes('busySeats[t.assignee] || (__ladderWorking'));
check('no attempts passed (watchdog unchanged)', !/selectWave\([^)]*attempts/.test(app04));
check('seat cap + busy check retained below wave', app04.includes('if (running.length + started.length >= maxParallel) break;') && app04.includes('if (busySeats[qt.assignee]) continue;'));
check('index loads app-51 organ', /js\/app-51\.js\?v=/.test(index));
check('index cache-busts patched app-04', index.includes('js/app-04.js?v=20261218-planwave1'));
for (const p of ['js/app-04.js', 'index.html']) {
  const data = readFileSync(join(root, p));
  const e = manifest.files.find((f) => f.path === p);
  check('manifest truth ' + p, !!e && e.bytes === data.length &&
    e.sha256 === createHash('sha256').update(data).digest('hex'),
    e ? `bytes=${e.bytes}` : 'missing entry');
}
check('manifest total_bytes_listed reconciles',
  manifest.total_bytes_listed === manifest.files.reduce((a, f) => a + f.bytes, 0));

/* ---- behavior equivalence: old pump vs wave pump (real selectWave) ---- */
const sched = createRequire(import.meta.url)(join(root, 'js/app-51.js'));
check('app-51 exports selectWave', typeof sched.selectWave === 'function');
const ladder = (t) => /ladder|TEST LADDER/i.test((t.title || '') + ' ' + (t.brief || ''));
function oldPump(queued, busy, ladderWorking, running, maxParallel) {
  const busySeats = { ...busy }, started = [];
  for (const qt of queued) {
    if (running + started.length >= maxParallel) break;
    if (ladderWorking && !qt.allSeatFanOut && ladder(qt)) continue;
    if (busySeats[qt.assignee]) continue;
    busySeats[qt.assignee] = true; started.push(qt.id);
  }
  return started;
}
function wavePump(queued, busy, ladderWorking, running, maxParallel) {
  const busySeats = { ...busy }, started = [];
  let waveQueued = queued;
  try {
    const byPath = {};
    const planned = queued.map((t, ti) => {
      const path = 'task-' + ti + '-' + t.id; byPath[path] = t;
      return { path, owner: t.assignee, depends_on: [] };
    });
    const blockedPaths = queued.filter((t) =>
      busySeats[t.assignee] || (ladderWorking && !t.allSeatFanOut && ladder(t)))
      .map((t) => 'task-' + queued.indexOf(t) + '-' + t.id);
    waveQueued = sched.selectWave(planned, [], { blockedPaths }).selected.map((f) => byPath[f.path]);
  } catch (e) { waveQueued = queued; }
  for (const qt of waveQueued) {
    if (running + started.length >= maxParallel) break;
    if (ladderWorking && !qt.allSeatFanOut && ladder(qt)) continue;
    if (busySeats[qt.assignee]) continue;
    busySeats[qt.assignee] = true; started.push(qt.id);
  }
  return started;
}
/* deterministic PRNG, fixed seed: reproducible cases */
let seed = 20261218;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const seats = ['Maya', 'Finn', 'Devon', 'Owen', 'Zoe'];
let mismatches = 0, cases = 0;
for (let c = 0; c < 600; c++) {
  const n = Math.floor(rnd() * 18);
  const queued = Array.from({ length: n }, (_, i) => ({
    id: 1000 + i, assignee: seats[Math.floor(rnd() * seats.length)],
    title: rnd() < 0.25 ? 'TEST LADDER level ' + i : 'Build thing ' + i,
    brief: '', allSeatFanOut: rnd() < 0.3,
  }));
  const busy = {}; seats.forEach((s) => { if (rnd() < 0.3) busy[s] = true; });
  const lw = rnd() < 0.5, running = Math.floor(rnd() * 5), cap = 1 + Math.floor(rnd() * 9);
  const a = oldPump(queued, busy, lw, running, cap);
  const b = wavePump(queued, busy, lw, running, cap);
  cases++;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    mismatches++;
    if (mismatches <= 3) console.log('  mismatch', JSON.stringify({ queued, busy, lw, running, cap, a, b }));
  }
}
check('wave pump == old pump started set/order', mismatches === 0, `cases=${cases} mismatches=${mismatches}`);
/* named edge cases */
const T = (id, assignee, extra = {}) => ({ id, assignee, title: 'x', brief: '', ...extra });
check('empty queue starts nothing', wavePump([], {}, false, 0, 4).length === 0);
check('one per seat, first wins', JSON.stringify(wavePump([T(1, 'Finn'), T(2, 'Finn'), T(3, 'Maya')], {}, false, 0, 8)) === '[1,3]');
check('busy seat blocked, others start', JSON.stringify(wavePump([T(1, 'Finn'), T(2, 'Maya')], { Finn: true }, false, 0, 8)) === '[2]');
check('ladder barrier blocks ladder, all-seat exempt',
  JSON.stringify(wavePump([T(1, 'Finn', { title: 'TEST LADDER L9' }), T(2, 'Maya', { title: 'TEST LADDER L9', allSeatFanOut: true })], {}, true, 0, 8)) === '[2]');
check('cap respected', wavePump([T(1, 'Finn'), T(2, 'Maya'), T(3, 'Devon')], {}, false, 3, 4).length === 1);
/* negative: malformed owner makes selectWave throw -> shipped catch falls back */
let threw = false;
try { sched.selectWave([{ path: 'task-0-1', depends_on: [] }], [], {}); } catch (e) { threw = /owner required/.test(e.message); }
check('selectWave rejects ownerless task (fallback trigger)', threw);

console.log(`RESULT ${failures ? 'FAIL' : 'PASS'} checks=${checks} failures=${failures} equivalence_cases=${cases}`);
process.exit(failures ? 1 : 0);
