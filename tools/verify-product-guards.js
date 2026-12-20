#!/usr/bin/env node
/* verify-product-guards (QA patch 8): deterministic product guards.
   Fail-closed law: a missing/unreadable/empty required file, a thrown
   check, an __error/missing case, or an empty case list is a FAILURE
   (exit 1), never a vacuous OK. Negative self-test cases must be
   DETECTED by the guard logic or the run fails.
   Usage: node tools/verify-product-guards.js [repoRoot] */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const failures = [];
let checksRun = 0;

function fail(name, detail) { failures.push(name + ': ' + detail); }
function check(name, fn) {
  checksRun++;
  try {
    const r = fn();
    if (r !== true) fail(name, typeof r === 'string' ? r : 'check did not return true (missing/__error case)');
  } catch (e) { fail(name, 'threw: ' + (e && e.message || e)); }
}
function readRequired(rel) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) throw new Error('missing required file ' + rel);
  const t = fs.readFileSync(p, 'utf8');
  if (!t || !t.trim()) throw new Error('empty required file ' + rel);
  if (t.indexOf('__error') !== -1 && /__error\s*[:=]/.test(t) && rel.endsWith('.json'))
    throw new Error('__error payload in ' + rel);
  return t;
}

/* Pure guard logic, exercised by negative self-tests below. */
const BANNED = ['Open Task Board', 'Add a Task', 'DIRECT THE TEAM', 'Get iDIRECTOR', 'assignee'];
function bannedHits(bundleText, orderText) {
  if (typeof bundleText !== 'string' || typeof orderText !== 'string' || !bundleText)
    throw new Error('bannedHits: missing bundle/order case');
  const norm = t => t.toLowerCase().replace(/\s+/g, ' ');
  const all = norm(bundleText), ord = norm(orderText);
  return BANNED.filter(b => all.indexOf(norm(b)) !== -1 && ord.indexOf(norm(b)) === -1);
}
function slugIsSubject(project, functional) {
  if (typeof project !== 'string' || !project) throw new Error('slugIsSubject: missing project case');
  if (functional && project === 'landing-page') return false;
  return /^[a-z0-9][a-z0-9-]*$/.test(project);
}

let app04, app05, app08, indexHtml, skeletonRaw;
check('read app-04', () => { app04 = readRequired('js/app-04.js'); return true; });
check('read app-05', () => { app05 = readRequired('js/app-05.js'); return true; });
check('read app-08', () => { app08 = readRequired('js/app-08.js'); return true; });
check('read index.html', () => { indexHtml = readRequired('index.html'); return true; });
check('read skeleton', () => { skeletonRaw = readRequired('assets/functional-skeleton.json'); return true; });

check('licensing OFF in test mode', () =>
  /LICENSE_GATE_ENABLED\s*=\s*false/.test(app08 || '') || 'LICENSE_GATE_ENABLED=false not found');
check('no Publish button/feature', () =>
  !/>Publish</i.test(indexHtml || '') && !/id="[^"]*publish/i.test(indexHtml || '') || 'Publish control found in index.html');
check('skeleton JSON parses with exact-3 files', () => {
  const sk = JSON.parse(skeletonRaw);
  if (sk.__error) return 'skeleton carries __error';
  const f = sk && sk.files;
  if (!f || !f['index.html'] || !f['styles.css'] || !f['app.js']) return 'skeleton files missing';
  return true;
});
check('skeleton has no task-board/branding residue', () => {
  const sk = JSON.parse(skeletonRaw);
  const all = Object.values(sk.files).join('\n');
  const hits = bannedHits(all, 'Garage Ledger vehicle fuel maintenance');
  return hits.length === 0 || 'skeleton banned hits: ' + hits.join(', ');
});
check('app-04 skeleton failure is honest hold, no chunked fallback', () => {
  if ((app04 || '').indexOf('falling back to per-file chunked build') !== -1)
    return 'skeleton failure still falls back to per-file chunked build';
  if ((app04 || '').indexOf('honest hold, no task-board fallback') === -1)
    return 'honest-hold throw missing in app-04';
  return true;
});
check('app-04 __shapeErrors has no task-board requirements', () => {
  const seg = (app04 || '').slice((app04 || '').indexOf('var __shapeErrors'));
  if (!seg) return '__shapeErrors missing';
  const bad = ['functional task board missing filter-btn',
    'functional form needs select name="assignee"',
    'functional form needs select name="status"',
    'functional tasks need assignee',
    'must save AND restore tasks'];
  const found = bad.filter(b => seg.indexOf(b) !== -1);
  return found.length === 0 || 'task-board shape requirements remain: ' + found.join('; ');
});
check('app-04 fallback contracts carry no task-board wiring', () => {
  const bad = ['FUNCTIONAL TASK BOARD (exact wiring)',
    'section id="offer" IS the task board',
    'data-filter="all|maya|aria|leo|finn|devon"'];
  const found = bad.filter(b => (app04 || '').indexOf(b) !== -1);
  return found.length === 0 || 'task-board contract residue: ' + found.join('; ');
});
check('app-05 ARTIFACT LAW uses subject slug, not landing-page', () => {
  const i = (app05 || '').indexOf('ARTIFACT LAW: ONLY <<<BUNDLE');
  if (i === -1) return 'ARTIFACT LAW prompt region missing';
  const seg = app05.slice(i, i + 600);
  if (seg.indexOf('"project":"landing-page"') !== -1) return 'ARTIFACT LAW still instructs project landing-page';
  if (seg.indexOf('__projectSlug()') === -1) return 'ARTIFACT LAW does not interpolate __projectSlug()';
  return true;
});
check('app-05 subject-law banned check is case+whitespace-insensitive', () => {
  if ((app05 || '').indexOf('all.indexOf(b) !== -1 && ord.indexOf(b) === -1') !== -1)
    return 'case-sensitive banned check remains';
  if ((app05 || '').indexOf('__allLow.indexOf(__normWs(b))') === -1 ||
      (app05 || '').indexOf('__allLow = __normWs(all)') === -1)
    return 'case+whitespace-insensitive banned check missing';
  return true;
});

/* Negative / missing self-tests: each MUST be detected. A guard that
   passes these is vacuous and this run fails. */
const negativeCases = [
  ['banned ADD A TASK variant detected', () => bannedHits('ADD A TASK now', 'Garage Ledger').length > 0],
  ['banned Assignee variant detected', () => bannedHits('Assignee: Finn', 'Garage Ledger').length > 0],
  ['banned double-space variant detected', () => bannedHits('Open  Task   Board', 'Garage Ledger').length > 0],
  ['banned newline/tab variant detected', () => bannedHits('Add\na\tTask', 'Garage Ledger').length > 0],
  ['banned ordered term allowed', () => bannedHits('assignee', 'build a task board with assignee').length === 0],
  ['functional landing-page slug rejected', () => slugIsSubject('landing-page', true) === false],
  ['subject slug accepted', () => slugIsSubject('garage-ledger', true) === true],
  ['missing bundle case throws', () => { try { bannedHits(null, 'x'); return false; } catch (e) { return true; } }],
  ['missing slug case throws', () => { try { slugIsSubject('', true); return false; } catch (e) { return true; } }],
  ['missing file case throws', () => { try { readRequired('js/__missing_case__.js'); return false; } catch (e) { return true; } }],
];
if (!negativeCases.length) fail('negative cases', 'case list empty - vacuous guard');
negativeCases.forEach(([name, fn]) => check('self-test: ' + name, fn));

if (checksRun === 0) fail('checks', 'no checks ran - vacuous guard');
if (failures.length) {
  console.error('verify-product-guards: FAIL (' + failures.length + ' of ' + checksRun + ' checks)');
  failures.forEach(f => console.error('  - ' + f));
  process.exit(1);
}
console.log('verify-product-guards: PASS (' + checksRun + ' checks, incl. ' + negativeCases.length + ' negative/missing self-tests)');
