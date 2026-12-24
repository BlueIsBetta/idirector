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

let app03, app04, app05, app07, app08, indexHtml, skeletonRaw;
check('read app-03', () => { app03 = readRequired('js/app-03.js'); return true; });
check('read app-04', () => { app04 = readRequired('js/app-04.js'); return true; });
check('read app-05', () => { app05 = readRequired('js/app-05.js'); return true; });
check('read app-07', () => { app07 = readRequired('js/app-07.js'); return true; });
check('read app-08', () => { app08 = readRequired('js/app-08.js'); return true; });
check('read index.html', () => { indexHtml = readRequired('index.html'); return true; });
check('read skeleton', () => { skeletonRaw = readRequired('assets/functional-skeleton.json'); return true; });

check('licensing ON for founding launch', () =>
  /LICENSE_GATE_ENABLED\s*=\s*true/.test(app08 || '') || 'LICENSE_GATE_ENABLED=true not found');
check('founding checkout URL is the live $29 Stripe link', () => {
  const url = 'https://buy.stripe.com/cNifZjba03P81D12kkgfu00';
  if ((app08 || '').indexOf(url) === -1) return 'LICENSE_CHECKOUT_URL is not the live $29 Stripe link';
  const views = readRequired('web/js/views.js');
  if (views.indexOf(url) === -1) return 'CHECKOUT_FALLBACK_URL is not the live $29 Stripe link';
  return true;
});
check('Home shows the offer above the fold; license UI stays price-free and links pricing/refunds', () => {
  /* Owner Dec 24 2026 visual-first Home: cinema title + 5-builder hero above the fold.
     Price, 20 builds, BYOK caveat, refund, and CTAs stay on Home in the bottom offer strip. */
  const html = indexHtml || '';
  const offerAt = html.indexOf('id="gb1-offer"');
  const heroAt = html.indexOf('id="gb1-hero-art"');
  const ctaAt = html.indexOf('id="gb1-offer-cta"');
  const stageAt = html.indexOf('class="sx-stage-grid"');
  if (offerAt === -1) return 'Home offer strip missing';
  if (heroAt === -1) return 'Home 5-builder hero missing';
  if (ctaAt === -1) return 'Home bottom offer/CTA strip missing';
  if (!(offerAt < heroAt && heroAt < stageAt)) return 'Home hero title and studio image are not above the dashboard';
  if (!(stageAt < ctaAt)) return 'Home offer/CTA strip is not at the bottom of Home';
  if (html.indexOf('Plain English in. Working app out.') !== -1) return 'Home still shows the removed sub-line';
  if (html.indexOf('DIRECT THE TEAM.') === -1 || html.indexOf('BUILD THE THING.') === -1) return 'Home cinema title missing';
  if (html.indexOf('assets/office-team-5.jpg') === -1) return 'Home 5-builder hero image missing';
  const cta = html.slice(ctaAt, ctaAt + 2500);
  const home = html.slice(offerAt, ctaAt + 2500);
  for (const need of ['$29', '20 builds', 'Gemini, Grok, or NVIDIA', 'usage limits and charges', '14-day', 'Try 2 Free Demo Builds', 'See Live Examples', 'Get Studio ($29)', 'examples/tip-calculator.html', 'examples/barber-booking.html', 'examples/spatial-studio.html'])
    if (home.indexOf(need) === -1) return 'Home offer strip missing: ' + need;
  const priceHits = (html.match(/\$\s?\d/g) || []).length;
  const offerHits = ((html.slice(offerAt, stageAt) + cta).match(/\$\s?\d/g) || []).length;
  if (priceHits !== offerHits) return 'price label found outside the Home offer strip';
  if ((app08 || '').indexOf('$14.99') !== -1 || (app08 || '').indexOf('$29') !== -1)
    return 'price string found in Studio license UI';
  if ((app08 || '').indexOf('/pricing.html') === -1) return 'Studio license UI missing /pricing.html';
  if ((app08 || '').indexOf('/refund.html') === -1) return 'Studio license UI missing /refund.html';
  return true;
});
check('trust pages show $29 founding launch and 14-day refund', () => {
  const pricing = readRequired('pricing.html');
  const refund = readRequired('refund.html');
  const terms = readRequired('terms.html');
  if (pricing.indexOf('$29') === -1) return 'pricing.html missing $29';
  if (pricing.indexOf('20 builds included') === -1) return 'pricing.html missing 20 included builds';
  if (pricing.indexOf('Bring your own key (Gemini, Grok, or NVIDIA)') === -1) return 'pricing.html missing BYOK copy';
  if (pricing.indexOf('usage limits and charges') === -1) return 'pricing.html missing BYOK provider caveat';
  for (const [name, page] of [['pricing.html', pricing], ['refund.html', refund], ['terms.html', terms]])
    if (/does not work as described/i.test(page)) return name + ' still limits the 14-day refund';
  if (!/no questions asked/i.test(refund)) return 'refund.html headline is not no-questions-asked';
  for (const p of ['about.html', 'privacy.html', 'faq.html', 'terms.html', 'pricing.html'])
    if (/waitlist/i.test(readRequired(p))) return p + ' still mentions a waitlist';
  if (/\$29–\$49|\$14\.99|not on sale|Selling paused/i.test(pricing)) return 'pricing.html still has paused/planned copy';
  if (pricing.indexOf('/refund.html') === -1) return 'pricing.html missing refund link';
  if (refund.indexOf('14') === -1 || refund.indexOf('licenses@getidirector.com') === -1)
    return 'refund.html missing 14-day refund terms';
  if (/Nothing charged|Nothing to refund|\$14\.99/.test(refund)) return 'refund.html still has placeholder copy';
  if (terms.indexOf('/refund.html') === -1) return 'terms.html missing refund link';
  return true;
});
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


/* Teammate-label law (Cora slice, Dec 19): seat names mentioned as
   process (Devon QA PASS / Maya spec / Finn builds) must NOT force
   teammate labels into a generated subject app; labels are required
   only on an explicit show-team/branding ask. The fixtures below run
   the REAL helper source extracted from app-04/app-05 (no mirrored
   logic to drift); a missing helper is a failure, never vacuous. */
function extractFn(src, name) {
  /* Indent-anchored extraction: helper regexes contain {n,m} braces,
     so naive brace counting miscounts. The closing brace sits at the
     same indent as the function line in both app-04 and app-05. */
  const lines = String(src || '').split('\n');
  const start = lines.findIndex(l => l.indexOf('function ' + name + '(') !== -1);
  if (start === -1) throw new Error('helper ' + name + ' missing');
  const indent = lines[start].match(/^\s*/)[0];
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i] === indent + '}') return lines.slice(start, i + 1).join('\n');
  }
  throw new Error('helper ' + name + ' closing brace not found');
}
let req05, req04, missing05, unordered05, stamp05, brand05;
check('extract teammate-label helpers from app-04/app-05', () => {
  req04 = new Function(extractFn(app04, '__requiredTeamLabels') + '; return __requiredTeamLabels;')();
  const all05 = ['__requiredTeamLabels', '__missingTeamLabels', '__unorderedTeamLabels', '__internalStampHits', '__requiredBranding']
    .map(n => extractFn(app05, n)).join('\n');
  const fns = new Function(all05 + '; return { r: __requiredTeamLabels, m: __missingTeamLabels, u: __unorderedTeamLabels, s: __internalStampHits, b: __requiredBranding };')();
  req05 = fns.r; missing05 = fns.m; unordered05 = fns.u; stamp05 = fns.s; brand05 = fns.b;
  return typeof req04 === 'function' && typeof req05 === 'function';
});
const GARAGE_PROCESS_ORDER = 'Build a fully functional Garage Ledger app: vehicle, date, type, odometer, gallons, cost. ' +
  'Save in browser, filter by type, totals and MPG. Maya writes the spec, Aria design, Leo architecture, ' +
  'Finn builds, Devon QA must PASS at 390 and 320, checker 0, everyone answers.';
const LABEL_FIXTURES = [
  ['garage process mentions require no labels', GARAGE_PROCESS_ORDER, []],
  ['garage plain order requires no labels', 'Build Garage Ledger tracker, save entries, Devon check it', []],
  ['negated branding requires no labels', 'Build Garage Ledger, no iDIRECTOR branding, do not show Devon or team labels. Devon QA passes.', []],
  ['slogan alone requires no seat labels', 'DIRECT THE TEAM. BUILD THE THING. $14.99 one time getidirector.com Billy Fouts', []],
  ['explicit five labeled characters required', 'Build iDIRECTOR landing page showing Maya, Aria, Leo, Finn and Devon as labeled characters at their desks', ['Maya', 'Aria', 'Leo', 'Finn', 'Devon']],
  ['team section subset required only', 'Include a team section with Devon and Maya', ['Maya', 'Devon']],
  ['generic five desk characters required', 'Build a page, show the five labeled desk characters in the hero', ['Maya', 'Aria', 'Leo', 'Finn', 'Devon']],
  ['explicit team branding required', 'Garage Ledger with iDIRECTOR team branding in the hero', ['Maya', 'Aria', 'Leo', 'Finn', 'Devon']],
];
LABEL_FIXTURES.forEach(([name, ord, exp]) => check('teammate-label: ' + name, () => {
  const got = req05(ord);
  return JSON.stringify(got) === JSON.stringify(exp) ||
    'required=' + JSON.stringify(got) + ' expected=' + JSON.stringify(exp);
}));
check('teammate-label: app-04 and app-05 helpers agree on every fixture', () =>
  LABEL_FIXTURES.every(([, ord]) => JSON.stringify(req04(ord)) === JSON.stringify(req05(ord))) ||
  'app-04/app-05 __requiredTeamLabels drift');
check('teammate-label: Garage skeleton without Devon label passes label check', () => {
  const idx = JSON.parse(skeletonRaw).files['index.html'];
  if (/\bDevon\b/.test(idx)) return 'skeleton unexpectedly carries a Devon label';
  const missing = missing05(idx, GARAGE_PROCESS_ORDER);
  return missing.length === 0 || 'label check denied Garage bundle: missing ' + missing.join(', ');
});
check('teammate-label: explicit branding order missing label is detected', () => {
  const missing = missing05('<h1>Garage Ledger</h1>', 'Feature Devon label in the app');
  return missing.indexOf('Devon') !== -1 || 'missing Devon label not detected';
});
check('subject law: branding-forced Garage bundle still fails', () => {
  const idx = JSON.parse(skeletonRaw).files['index.html'] +
    '<text>Devon</text><p>DIRECT THE TEAM. BUILD THE THING.</p><p>Open Task Board</p>';
  const unordered = unordered05(idx, 'Build a Garage Ledger app with vehicle fuel maintenance records');
  const banned = bannedHits(idx, 'Build a Garage Ledger app with vehicle fuel maintenance records');
  if (unordered.indexOf('Devon') === -1) return 'unordered Devon label not flagged as subject hijack';
  return banned.length > 0 || 'branding/task-board strings not flagged by subject law';
});
check('subject law: aria-label is not an Aria teammate label', () =>
  unordered05('<button aria-label="Menu">Menu</button>', 'Build Garage Ledger').length === 0 ||
  'aria-label false-positive as Aria label');
check('teammate-label: no mention-equals-content checker remains', () => {
  if ((app05 || '').indexOf('test(ord) && idx.indexOf(n)') !== -1) return 'app-05 floor label check still keyed on mere mention';
  if ((app05 || '').indexOf('test(ord) && !(f.names') !== -1) return 'app-05 visible-fact label check still keyed on mere mention';
  if ((app04 || '').indexOf("['Maya', 'Aria', 'Leo', 'Finn', 'Devon'].forEach") !== -1) return 'app-04 shape label check still unconditional';
  if ((app04 || '').indexOf('__requiredTeamLabels(task.originalOrder') === -1) return 'app-04 shape label check not gated on explicit branding ask';
  return true;
});


/* Internal-stamp law: fingerprints/hashes/run packets/seat-model
   telemetry/test-mode labels in a generated app FAIL checker/Devon;
   rendered visible text (screenshot/OCR-equivalent) must be clean. */
const STAMP_FIXTURES = [
  ['clean Garage visible text passes', '<h1>Garage Ledger</h1><p>Track fuel, maintenance, odometer and cost.</p>', GARAGE_PROCESS_ORDER, false],
  ['test-mode label fails even when order mentioned it as process', '<footer>test-mode-13</footer>', GARAGE_PROCESS_ORDER, true],
  ['deploy fingerprint fails', '<p>Deploy fingerprint: 2026-12-19-test-mode-13</p>', GARAGE_PROCESS_ORDER, true],
  ['artifact hash stamp fails', '<p>Artifact SHA-256: ' + 'a'.repeat(64) + '</p>', GARAGE_PROCESS_ORDER, true],
  ['raw 64-hex hash stamp fails', '<p>' + 'b'.repeat(64) + '</p>', GARAGE_PROCESS_ORDER, true],
  ['ordered hash feature is subject content, not a stamp', '<p>' + 'b'.repeat(64) + '</p>', 'Build a SHA-256 hash checksum tool', false],
  ['run packet / checker / Devon verdict telemetry fails', '<p>Run packet run32 checker 0 Devon PASS</p>', GARAGE_PROCESS_ORDER, true],
  ['seat/model telemetry fails', '<p>Model: nvidia/nemotron-3.5-super-vl seat telemetry brain online</p>', GARAGE_PROCESS_ORDER, true],
  ['ordered model subject is not telemetry', '<p>Gemini and NVIDIA compared</p>', 'Build a page comparing Gemini and NVIDIA models', false],
  ['licensing/test stamp fails', '<p>Licensing OFF, selling paused</p>', GARAGE_PROCESS_ORDER, true],
  ['fingerprint-auth subject is not a deploy stamp', '<p>Fingerprint unlock for your journal</p>', 'Build a journal with fingerprint unlock', false],
];
STAMP_FIXTURES.forEach(([name, text, ord, shouldHit]) => check('internal-stamp: ' + name, () => {
  const hits = stamp05(text, ord);
  return (hits.length > 0) === shouldHit ||
    'hits=' + JSON.stringify(hits) + ' expectedHit=' + shouldHit;
}));
check('internal-stamp: Garage skeleton bundle is stamp-clean', () => {
  const all = Object.values(JSON.parse(skeletonRaw).files).join('\n');
  const hits = stamp05(all, GARAGE_PROCESS_ORDER);
  return hits.length === 0 || 'skeleton stamp hits: ' + hits.join('; ');
});
check('internal-stamp: checker + Devon visible-text gates wired in app-05', () => {
  if ((app05 || '').indexOf('__internalStampHits(all, ord)') === -1) return 'floor checker stamp scan missing';
  if ((app05 || '').indexOf('__internalStampHits(ff.text && ff.text.visible, ord)') === -1) return 'Devon visible-text stamp scan missing';
  if ((app05 || '').indexOf('visible: bodyText.slice(0, 4000)') === -1) return 'probe does not return rendered visible text';
  return true;
});
check('teammate-label: process mention does not license a visible label', () => {
  const hits = unordered05('<h1>Garage Ledger</h1><text>Devon</text>', GARAGE_PROCESS_ORDER);
  return hits.indexOf('Devon') !== -1 || 'Devon label licensed by process mention';
});
check('teammate-label: ordered assignee data is content, not branding', () => {
  const hits = unordered05('<p>Assignee: Devon</p>', 'Build a task tracker, assign tasks to Devon, filter by assignee, save in browser');
  return hits.length === 0 || 'ordered assignee name flagged: ' + hits.join(', ');
});


/* Branding-requirement law: slogan/price/domain/credit mentioned as
   process/context in a functional order force nothing into the
   subject app; explicit show-ask (functional) or listed page
   content (landing) requires them; negations never do. */
const BRAND_FIXTURES = [
  ['functional context mention forces no branding', 'Build Garage Ledger app, save entries. iDIRECTOR is $14.99 at getidirector.com; Devon QA PASS, checker 0', true, { slogan: false, price: false, domain: false, credit: false }],
  ['functional negated branding forces nothing', 'Build Garage Ledger, no slogan, no $14.99, no getidirector.com, no Billy Fouts in the app', true, { slogan: false, price: false, domain: false, credit: false }],
  ['functional explicit show-branding required', 'Build Garage Ledger and show iDIRECTOR branding in the footer: slogan DIRECT THE TEAM. BUILD THE THING., $14.99 one time, link getidirector.com, credit Billy Fouts', true, { slogan: true, price: true, domain: true, credit: true }],
  ['landing listed branding required', 'Build iDIRECTOR landing page. Slogan DIRECT THE TEAM. BUILD THE THING. $14.99 one time. getidirector.com. Billy Fouts.', false, { slogan: true, price: true, domain: true, credit: true }],
  ['landing slogan+domain implies credit', 'Build iDIRECTOR landing page with DIRECT THE TEAM. BUILD THE THING. and getidirector.com', false, { slogan: true, price: false, domain: true, credit: true }],
  ['landing negated branding not required', 'Build a bakery landing page, no price, without getidirector.com', false, { slogan: false, price: false, domain: false, credit: false }],
];
BRAND_FIXTURES.forEach(([name, ord, functional, exp]) => check('branding-law: ' + name, () => {
  const got = brand05(ord, functional);
  return JSON.stringify(got) === JSON.stringify(exp) ||
    'required=' + JSON.stringify(got) + ' expected=' + JSON.stringify(exp);
}));
check('branding-law: checker/Devon wired to __requiredBranding, no mention-keyed branding remains', () => {
  if ((app05 || '').indexOf('__requiredBranding(ord, __functionalMode)') === -1) return 'Devon gate branding requirement missing';
  if ((app05 || '').indexOf('__brandF = __requiredBranding(ord, __functionalMode)') === -1) return 'floor branding requirement missing';
  if (/test\(ord\) && !f\.text\.slogan|test\(ord\) && !measuredOk\(ff\.priceOneTime\)/.test(app05 || '')) return 'mention-keyed branding check remains';
  return true;
});
/* Rift visual teaching + deterministic visual floors. */
check('rift rubric: seat briefs teach depth/lighting/materials/typography/motion/subject dashboard', () => {
  const need = ['RIFT VISUAL SYSTEM', 'RIFT ACCEPTANCE RUBRIC', 'MOTION + RESPONSIVE',
    'Garage Ledger = vehicle/fuel/maintenance', 'stick figures, flat template',
    'reduced-motion', 'explicitly asks to show team'];
  const missing = need.filter(t => (app05 || '').indexOf(t) === -1);
  return missing.length === 0 || 'seat-brief rubric missing: ' + missing.join('; ');
});
check('rift rubric: Finn dashboard law + Devon screenshot rubric in prompts', () => {
  const need = ['RIFT DASHBOARD RUBRIC (Finn build law', 'RIFT SCREENSHOT RUBRIC',
    'subject-specific dashboard', 'Flat single-colour template, stick figures, dead keyframes'];
  const missing = need.filter(t => (app05 || '').indexOf(t) === -1);
  return missing.length === 0 || 'Finn/Devon rubric missing: ' + missing.join('; ');
});
check('rift floor: deterministic visual signals wired (typography/materials/motion-use/dashboard)', () => {
  const need = ['typography hierarchy', 'no clamp() fluid type', 'materials — border-radius',
    'motion wired — animation declarations', 'subject dashboard missing',
    'facts.fontSizeCount', 'distinct rendered font sizes'];
  const missing = need.filter(t => (app05 || '').indexOf(t) === -1);
  return missing.length === 0 || 'visual floor signal missing: ' + missing.join('; ');
});
check('rift floor: Garage skeleton passes new visual-floor signals', () => {
  const sk = JSON.parse(skeletonRaw), css = sk.files['styles.css'];
  const sizes = new Set((css.match(/font-size\s*:\s*[^;}]+/gi) || []).map(v => v.toLowerCase().replace(/\s+/g, '')));
  if (sizes.size < 3) return 'skeleton font sizes ' + sizes.size + ' < 3';
  if (!/clamp\s*\(/i.test(css)) return 'skeleton has no clamp()';
  if (!/font-family\s*:/i.test(css)) return 'skeleton has no font-family';
  if ((css.match(/border-radius\s*:/gi) || []).length < 3) return 'skeleton border-radius < 3';
  if ((css.match(/animation\s*:/gi) || []).length < 2) return 'skeleton animation declarations < 2';
  const all = Object.values(sk.files).join('\n');
  if (!/(stat|total|gauge|chart|meter|progress|dashboard|summary)/i.test(all)) return 'skeleton has no dashboard surface';
  return true;
});
check('finn prompt: label wording aligned to explicit-show-team', () => {
  if ((app05 || '').indexOf('ONLY when the order names Maya/Aria/Leo/Finn/Devon') !== -1) return 'mention-keyed Finn label wording remains in app-05';
  if ((app05 || '').indexOf('explicitly asks to show team/teammate characters or branding') === -1) return 'explicit-show-team wording missing in app-05';
  if ((app04 || '').indexOf('BRANDING LAW:') === -1) return 'app-04 Finn contract branding law missing';
  return true;
});

/* Rift teaching + checker/Devon signals (Cora slice): rubric must be
   embedded in Aria/Leo/Finn/Devon internal prompts, Devon judges
   screenshots on visible evidence only, and the deterministic floor
   signals must pass the known-good Garage skeleton (necessary, never
   sufficient — no count here is an aesthetic PASS). */
check('rift teaching: Aria/Leo/Finn/Devon prompts carry the rubric', () => {
  const need = ['RIFT VISUAL SYSTEM for the subject', 'RIFT VISUAL SYSTEM for the functional app',
    'MOTION + RESPONSIVE system', 'MOTION + RESPONSIVE: dashboard',
    'RIFT DASHBOARD RUBRIC (Finn build law', 'RIFT SCREENSHOT RUBRIC',
    'Garage Ledger = vehicle/fuel/maintenance', 'flat slop', 'stick figures', 'generic template'];
  const missing = need.filter(n => (app05 || '').indexOf(n) === -1);
  return missing.length === 0 || 'rubric teaching missing: ' + missing.join('; ');
});
check('rift teaching: Devon judges screenshots on visible evidence only', () => {
  if ((app05 || '').indexOf('VISIBLE EVIDENCE ONLY') === -1) return 'Devon visible-evidence law missing';
  if ((app05 || '').indexOf('deterministic floor counts are necessary, never sufficient') === -1) return 'Devon counts-not-sufficient law missing';
  if ((app05 || '').indexOf('each named character seen') !== -1) return 'Devon citation still mention-keyed';
  return true;
});
check('rift floor: checker signals wired + skeleton passes them', () => {
  const need = ['no visible :focus/:focus-visible outline', 'does not still animation/transition',
    'distinct CSS hex colours < 18', 'direct painted SVG shapes < 20', 'distinct SVG fill colours < 5'];
  const missing = need.filter(n => (app05 || '').indexOf(n) === -1);
  if (missing.length) return 'checker signal missing: ' + missing.join('; ');
  const sk = JSON.parse(skeletonRaw), css = sk.files['styles.css'], idx = sk.files['index.html'];
  if (!/:focus(-visible)?\b[^{]*\{[^}]*outline/i.test(css)) return 'skeleton fails focus-outline signal';
  const hex = new Set((css.match(/#[0-9a-f]{3,8}\b/gi) || []).map(h => h.toLowerCase()));
  if (hex.size < 18) return 'skeleton distinct hex ' + hex.size + ' < 18';
  const shapes = (idx.match(/<(circle|rect|ellipse|path)\b/gi) || []).length;
  if (shapes < 20) return 'skeleton painted shapes ' + shapes + ' < 20';
  const fills = new Set((idx.match(/fill\s*=\s*"#[0-9a-f]{3,8}"/gi) || []).map(f => f.toLowerCase()));
  if (fills.size < 5) return 'skeleton distinct fills ' + fills.size + ' < 5';
  return true;
});
check('finn prompt: no mere-name content wording remains', () => {
  const bad = ['character scene only if the order names characters',
    'ONLY when the Director order names that item', 'when named characters are ordered'];
  const found = bad.filter(b => (app05 || '').indexOf(b) !== -1);
  return found.length === 0 || 'mere-name Finn wording remains: ' + found.join('; ');
});


/* Generic domain adapter + reference law (Cora slice, Dec 19):
   checker subject law derives from order/spec (entity/fields/
   features), Garage is one fixture. Browser APIs/globals (Blob CSV
   export) are not bundle files; real missing relative files FAIL.
   Fixtures run the REAL helpers extracted from app-05. */
let refFn, dropFn, domFn, domCheckFn, globalFn;
check('extract domain-adapter helpers from app-05', () => {
  const src = ['__browserGlobalRef', '__extractBundleRefs', '__dropFalseRefErrors', '__domainAdapter', '__domainCheckErrors']
    .map(n => extractFn(app05, n)).join('\n');
  const f = new Function(src + '; return { g: __browserGlobalRef, r: __extractBundleRefs, d: __dropFalseRefErrors, a: __domainAdapter, c: __domainCheckErrors };')();
  globalFn = f.g; refFn = f.r; dropFn = f.d; domFn = f.a; domCheckFn = f.c;
  return [globalFn, refFn, dropFn, domFn, domCheckFn].every(x => typeof x === 'function');
});
const BLOB_CSV_JS = "var blob = new Blob([csv], {type:'text/csv'}); var url = URL.createObjectURL(blob); " +
  "var a = document.createElement('a'); a.href = url; a.download = 'export.csv'; a.click(); " +
  "localStorage.setItem('k', JSON.stringify(rows)); var saved = localStorage.getItem('k');";
check('reference law: Blob CSV API is not a missing bundle file', () => {
  const missing = refFn({ 'index.html': '<link href="styles.css"><script src="app.js"></script><a href="#top">Top</a>', 'styles.css': 'body{}', 'app.js': BLOB_CSV_JS });
  return missing.length === 0 || 'false missing refs: ' + missing.join('; ');
});
check('reference law: browser globals/schemes are not bundle files', () => {
  const specs = ['blob', 'Blob', 'URL', 'document', 'localStorage', 'sessionStorage', 'navigator', 'FormData', 'IntersectionObserver', 'blob:https://x/1', 'data:text/csv;base64,AA', 'https://getidirector.com', '#hero', 'mailto:a@b.c'];
  const bad = specs.filter(s => !globalFn(s));
  return bad.length === 0 || 'treated as bundle files: ' + bad.join(', ');
});
check('reference law: real missing relative files still FAIL', () => {
  const missing = refFn({ 'index.html': '<script src="./scene.js"></script><img src="img/logo.png">', 'app.js': "import x from './helper.js'; var y = 'blob';" });
  const joined = missing.join('; ');
  return missing.length === 3 && /scene\.js/.test(joined) && /logo\.png/.test(joined) && /helper\.js/.test(joined) ||
    'missing=' + JSON.stringify(missing);
});
check('reference law: intake false blob segment dropped, real segment kept', () => {
  const err = 'Every local import/reference resolves: app.js references "blob" but blob is not delivered in the bundle — deliver that exact file; app.js references "./scene.js" but scene.js is not delivered in the bundle — deliver that exact file';
  const out = dropFn([err, 'unrelated error']);
  return out.length === 2 && out[0].indexOf('"blob"') === -1 && out[0].indexOf('scene.js') !== -1 && out[1] === 'unrelated error' ||
    'out=' + JSON.stringify(out);
});
check('reference law: checker wired (validity refs + false-ref filter)', () => {
  if ((app05 || '').indexOf('__extractBundleRefs(map)') === -1) return 'validity reference check missing';
  if ((app05 || '').indexOf('__dropFalseRefErrors(__v.errors') === -1) return 'intake false-ref filter missing';
  if ((app05 || '').indexOf('__domainCheckErrors(map, ord)') === -1) return 'floor domain adapter missing';
  return true;
});

/* Root extractor (app-03 validateBundleDelivery) carries the same
   browser-global/scheme guard as app-05, so intake itself never
   false-denies "blob" for any caller. The two copies must not drift:
   behaviour parity over the corpus below, extracted from real source. */
check('reference law: app-03 root guard parity with app-05 (no drift)', () => {
  const g03 = new Function(extractFn(app03, '__browserGlobalRef') + '; return __browserGlobalRef;')();
  const corpus = ['blob', 'Blob', 'URL', 'document', 'window', 'localStorage', 'sessionStorage',
    'navigator', 'console', 'fetch', 'FormData', 'FileReader', 'IntersectionObserver',
    'blob:https://x/1', 'data:text/csv;base64,AA', 'https://getidirector.com',
    '//cdn.example.com/x.js', '#hero', 'mailto:a@b.c', 'tel:+15551234567',
    '${downloadUrl}', '{{file}}', 'getidirector.com', 'www.example.com/page',
    './scene.js', 'scene.js', 'helper.js', 'styles.css', 'index.html', 'img/logo.png',
    'lib/three.module.js', 'data.json', 'export.csv', 'three', 'my-module', ''];
  const drift = corpus.filter(s => g03(s) !== globalFn(s));
  if (drift.length) return 'app-03/app-05 guard drift on: ' + drift.join(', ');
  const mustSkip = ['blob', 'Blob', 'blob:https://x/1', 'data:text/csv;base64,AA'];
  const mustFail = ['./scene.js', 'helper.js', 'img/logo.png', 'styles.css'];
  const bad = mustSkip.filter(s => !g03(s)).concat(mustFail.filter(s => g03(s)));
  return bad.length === 0 || 'app-03 guard wrong on: ' + bad.join(', ');
});
check('reference law: app-03 local-references loop guard after bare-domain law', () => {
  const src = app03 || '';
  const bare = src.indexOf('has bare-domain href');
  const guard = src.indexOf('if (__browserGlobalRef(clean)) return;');
  const add = src.indexOf("add('local-references'");
  if (bare === -1 || guard === -1 || add === -1) return 'loop wiring missing (bare=' + bare + ' guard=' + guard + ' add=' + add + ')';
  /* Guard before bare-domain law would silently pass href="getidirector.com". */
  return (bare < guard && guard < add) || 'guard not between bare-domain law and local-references verdict';
});

/* Cross-tab visualGate merge (app-05 mergeSavedState, real source):
   a gate recorded in another tab survives a stale tab's save, never
   migrates to different bytes, never overwrites a local gate. */
check('state merge: cross-tab visualGate adopted, fill-only, same bytes only', () => {
  const mergeSrc = extractFn(app05, 'mergeSavedState');
  const gate = { verdict: 'PASS', artifactSha256: 'a'.repeat(64), finalReviewId: 'r1' };
  const run = (mine, savedReview) => {
    const appState = { reviews: [mine], tasks: [], teammates: [], activity: [], recurring: [], channels: [] };
    const localStorage = { getItem: () => JSON.stringify({ reviews: [savedReview] }) };
    const merge = new Function('APP_STATE_KEY', 'localStorage', 'appState', 'normalizeTeammateOrder',
      mergeSrc + '; return mergeSavedState;')('k', localStorage, appState, () => {});
    merge();
    return appState.reviews[0];
  };
  const adopted = run({ id: 'r1', status: 'pending', content: 'BUNDLE-A' },
    { id: 'r1', status: 'pending', content: 'BUNDLE-A', visualGate: gate });
  if (!adopted.visualGate || adopted.visualGate.verdict !== 'PASS') return 'saved visualGate not adopted by stale tab';
  const migrated = run({ id: 'r1', status: 'pending', content: 'BUNDLE-B' },
    { id: 'r1', status: 'pending', content: 'BUNDLE-A', visualGate: gate });
  if (migrated.visualGate) return 'visualGate migrated onto different content bytes';
  const local = { verdict: 'FAIL', artifactSha256: 'b'.repeat(64), finalReviewId: 'r1' };
  const kept = run({ id: 'r1', status: 'pending', content: 'BUNDLE-A', visualGate: local },
    { id: 'r1', status: 'pending', content: 'BUNDLE-A', visualGate: gate });
  if (!kept.visualGate || kept.visualGate.verdict !== 'FAIL') return 'local visualGate overwritten by saved copy';
  const retained = run({ id: 'r1', status: 'pending', content: 'BUNDLE-A', visualGate: gate },
    { id: 'r1', status: 'pending', content: 'BUNDLE-A' });
  if (!retained.visualGate || retained.visualGate.verdict !== 'PASS') return 'local visualGate dropped when saved copy lacks it';
  return true;
});

/* Non-Garage subject fixtures: clean subject app passes the domain
   adapter; wrong-subject / template / internal-stamp / unordered
   teammate label / missing-file / dead-control variants FAIL. */
function subjectBundle(title, fields, extraIdx, extraJs) {
  const labels = fields.map(f => '<label>' + f + '<input name="' + f.replace(/\s+/g, '') + '"></label>').join('');
  return {
    'index.html': '<h1>' + title + '</h1><p>Summary total dashboard for your ' + title.toLowerCase() + ' records.</p>' +
      '<form id="entryForm">' + labels + '<button type="submit">Save</button></form>' +
      '<button id="exportBtn" type="button">Export CSV</button><button id="clearBtn" type="button">Clear</button>' + (extraIdx || ''),
    'styles.css': 'body{font-family:sans-serif}',
    'app.js': "document.getElementById('exportBtn').addEventListener('click', function(){ " + BLOB_CSV_JS + " });" +
      "document.getElementById('clearBtn').addEventListener('click', function(){});" +
      "document.getElementById('entryForm').addEventListener('submit', function(e){ e.preventDefault(); });" + (extraJs || '')
  };
}
const DOMAIN_FIXTURES = [
  ['recipe box', 'Build a fully functional Recipe Box app: name, ingredients, minutes, rating. Save in browser, filter, totals, export CSV. Devon QA PASS, checker 0.', 'Recipe Box', ['name', 'ingredients', 'minutes', 'rating']],
  ['inventory', 'Build a fully functional Inventory app: item, sku, quantity, location. Save in browser, search, totals, export CSV. Finn builds, Devon QA PASS.', 'Inventory', ['item', 'sku', 'quantity', 'location']],
  ['habit tracker', 'Build a fully functional Habit Tracker app: habit, streak, goal, reminder. Save in browser, filter, summary. Maya spec, Devon QA PASS.', 'Habit Tracker', ['habit', 'streak', 'goal', 'reminder']],
  ['invoice app', 'Build a fully functional Invoice app: client, amount, due, status. Save in browser, totals, export CSV. Everyone answers, Devon QA PASS.', 'Invoice', ['client', 'amount', 'due', 'status']],
  ['garage ledger (one fixture among many)', GARAGE_PROCESS_ORDER, 'Garage Ledger', ['vehicle', 'date', 'type', 'odometer', 'gallons', 'cost']],
];
DOMAIN_FIXTURES.forEach(([name, ord, title, fields]) => {
  check('domain adapter: clean ' + name + ' passes (Blob CSV included)', () => {
    const bundle = subjectBundle(title, fields);
    const errs = domCheckFn(bundle, ord).concat(refFn(bundle));
    const stamps = stamp05(Object.values(bundle).join('\n'), ord);
    const labels = unordered05(bundle['index.html'], ord);
    return errs.length === 0 && stamps.length === 0 && labels.length === 0 ||
      'errs=' + JSON.stringify(errs) + ' stamps=' + JSON.stringify(stamps) + ' labels=' + JSON.stringify(labels);
  });
  check('domain adapter: ' + name + ' entity/fields derived from order', () => {
    const dom = domFn(ord);
    return dom.fields.length >= 3 && dom.terms.length >= 3 ||
      'adapter=' + JSON.stringify(dom);
  });
});
check('domain adapter: wrong-subject bundle FAILS (garage for recipe order)', () => {
  const errs = domCheckFn(subjectBundle('Garage Ledger', ['vehicle', 'odometer', 'gallons', 'cost']), DOMAIN_FIXTURES[0][1]);
  return errs.some(e => /subject missing|ordered fields missing/.test(e)) || 'errs=' + JSON.stringify(errs);
});
check('domain adapter: template task-board variant FAILS (inventory order)', () => {
  const b = subjectBundle('Inventory', ['item', 'sku', 'quantity', 'location'], '<h2>Open Task Board</h2><p>Add a Task, assignee</p>');
  const errs = domCheckFn(b, DOMAIN_FIXTURES[1][1]);
  return errs.some(e => /subject hijack/.test(e)) || 'errs=' + JSON.stringify(errs);
});
check('domain adapter: internal-stamp variant FAILS (habit order)', () => {
  const b = subjectBundle('Habit Tracker', ['habit', 'streak', 'goal', 'reminder'], '<footer>test-mode-13 run packet checker 0 Devon PASS</footer>');
  const hits = stamp05(Object.values(b).join('\n'), DOMAIN_FIXTURES[2][1]);
  return hits.length > 0 || 'stamp variant not detected';
});
check('domain adapter: unordered teammate label FAILS (invoice order)', () => {
  const b = subjectBundle('Invoice', ['client', 'amount', 'due', 'status'], '<text>Devon</text>');
  const hits = unordered05(b['index.html'], DOMAIN_FIXTURES[3][1]);
  return hits.indexOf('Devon') !== -1 || 'unordered Devon label not detected';
});
check('domain adapter: missing-file variant FAILS (recipe order)', () => {
  const b = subjectBundle('Recipe Box', ['name', 'ingredients', 'minutes', 'rating'], '<script src="./recipes.js"></script>');
  const missing = refFn(b);
  return missing.some(m => /recipes\.js/.test(m)) || 'missing=' + JSON.stringify(missing);
});
check('domain adapter: dead-control variant FAILS (inventory order)', () => {
  const b = subjectBundle('Inventory', ['item', 'sku', 'quantity', 'location'], '<button id="printBtn" type="button">Print</button>');
  const errs = domCheckFn(b, DOMAIN_FIXTURES[1][1]);
  return errs.some(e => /dead control: button #printBtn/.test(e)) || 'errs=' + JSON.stringify(errs);
});
check('domain adapter: delegated data-action controls are not dead', () => {
  const b = subjectBundle('Habit Tracker', ['habit', 'streak', 'goal', 'reminder'],
    '<button data-action="done" type="button">Done</button>',
    "document.addEventListener('click', function(e){ var t = e.target.closest('[data-action]'); if (t) t.dataset.done = '1'; });");
  const errs = domCheckFn(b, DOMAIN_FIXTURES[2][1]);
  return !errs.some(e => /dead control/.test(e)) || 'errs=' + JSON.stringify(errs);
});


/* Finn builder/checker contract (Dec 19): the Finn brief phrase for the
   team building apps must never classify a subject exact-3 web bundle
   as the iDIRECTORBuild six-file Python skeleton. Classifier needs a
   word boundary (verb "builds" is not the Test-2 product name), the
   brief must not carry the poison phrase, and validateBundleDelivery
   must suppress six-file flags for subject web apps while explicit
   Test/ladder orders still trigger them. Skeleton CTA/filter gradient
   stops must each clear 4.5:1 against their light text. */
check('finn contract: classifier word boundary in every copy', () => {
  const files = { 'app-03': app03, 'app-04': app04, 'app-05': app05,
    'app-44': readRequired('js/app-44.js'), 'app-45': readRequired('js/app-45.js') };
  for (const [name, src] of Object.entries(files)) {
    if (/idirector\[ -\]\?build(?!\()/.test(src || ''))
      return name + ' still has unbounded idirector-build classifier';
    if ((src || '').indexOf('idirector[ -]?build(?![a-z])') === -1)
      return name + ' missing bounded idirector-build classifier';
  }
  const re = /idirector[ -]?build(?![a-z])/i;
  if (!re.test('iDIRECTORBuild') || !re.test('iDIRECTOR build'))
    return 'bounded classifier no longer matches Test-2 name';
  if (re.test('iDIRECTOR builds itself') || re.test('iDIRECTOR building apps'))
    return 'bounded classifier still matches verb form';
  return true;
});
check('finn contract: brief carries no poison phrase, validator suppresses six-file for subject web', () => {
  if ((app05 || '').indexOf('iDIRECTOR builds itself') !== -1)
    return 'Finn brief still carries poison phrase';
  for (const needle of ['__subjectWebApp', '__explicitSixFile', '__exact3Web0'])
    if ((app03 || '').indexOf(needle) === -1) return 'validator missing ' + needle;
  if ((app03 || '').indexOf('if (__subjectWebApp) { __isIDirectorBotBundle') === -1)
    return 'bundle-flag clearing not widened to subject web app';
  return true;
});
check('finn contract: skeleton CTA/filter gradient contrast >= 4.5', () => {
  const css = JSON.parse(skeletonRaw).files['styles.css'];
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  for (const sel of ['.btn-solid,#orderForm button,header .header-cta',
                     'button.filter-btn.active,.filter-btn.active,.filter-btn[aria-pressed="true"]']) {
    let at = css.indexOf(sel), rule = '';
    while (at !== -1) {
      const r = css.slice(at, css.indexOf('}', at));
      if (/linear-gradient/.test(r)) rule = r; /* final cascade rule wins */
      at = css.indexOf(sel, at + 1);
    }
    if (!rule) return 'skeleton gradient rule missing: ' + sel;
    const textCol = (rule.match(/color\s*:\s*(#[0-9a-f]{6})/i) || [])[1] || '#f8fafc';
    const stops = rule.match(/linear-gradient\(180deg,(#[0-9a-f]{6}),(#[0-9a-f]{6})\)/i);
    if (!stops) return 'skeleton gradient not found: ' + sel;
    for (const stop of [stops[1], stops[2]])
      if (ratio(stop, textCol) < 4.5)
        return sel + ' stop ' + stop + ' contrast ' + ratio(stop, textCol).toFixed(2) + ' < 4.5 vs ' + textCol;
  }
  return true;
});

/* Release law Quinn P1/P2/P8/P11 (test-mode-17): source guards, fail-closed.
   Behaviour proof is the Bruno harness; these stop the exact regressions
   re-entering production source. */
check('release P1: no invented mounted/visual widths default', () => {
  for (const [name, src] of [['app-03', app03], ['app-07', app07]]) {
    if (/mountedWidths:\s*\[390,\s*320\]/.test(src || '')) return name + ' invents mountedWidths [390,320]';
    if (/widths:\s*\[390,\s*320\]/.test(src || '')) return name + ' invents visual widths [390,320]';
    if (/vg\.widths[^\n]*:\s*\[390,\s*320\]/.test(src || '')) return name + ' defaults missing widths to [390,320]';
  }
  if ((app03 || '').indexOf("vg.recordedBy === 'Director'") === -1)
    return 'ensureRelease no longer requires Director-recorded mounts for previewed';
  return true;
});
check('release P8: visual FAIL denies before both-widths check', () => {
  const src = app03 || '';
  const failAt = src.indexOf("visual.verdict === 'FAIL'");
  const widthsAt = src.indexOf("widths.indexOf(390) === -1 || widths.indexOf(320) === -1");
  if (failAt === -1 || widthsAt === -1) return 'preview-recorded FAIL/widths branches missing';
  return failAt < widthsAt || 'both-widths check precedes visual FAIL deny (P8 regression)';
});
check('release P2: mint consults denied history + directorDenial', () => {
  const src = app03 || '';
  if (src.indexOf('priorDenial') === -1) return 'denied-resurrection guard missing in mintRelease';
  if (src.indexOf("h.state === 'denied' && __relSameIdentity(h, frozen)") === -1)
    return 'mint does not scan releaseHistory for denied exact identity';
  if (src.indexOf('rev.directorDenial.root === frozen.root') === -1)
    return 'mint does not consult directorDenial';
  return true;
});
check('release P11: IDs carry task/review/supersedes lineage', () => {
  const src = app03 || '';
  for (const needle of ['task:', 'review:', 'supersedes:', 'lineage)'])
    if (src.indexOf(needle) === -1) return 'lineage missing from release IDs: ' + needle;
  return true;
});
check('release fingerprint current, licensing ON', () => {
  if ((indexHtml || '').indexOf('director-loop.js') === -1) return 'director-loop.js not loaded';
  if ((indexHtml || '').indexOf('home-hero-promise') === -1) return 'Home hero promise missing';
  if ((indexHtml || '').indexOf('home-stop-btn') === -1) return 'Home stop control missing';
  if (!/LICENSE_GATE_ENABLED\s*=\s*true/.test(app08 || '')) return 'licensing not ON';
  return true;
});
check('generated apps ship cinematic spatial CSS', () => {
  const worker = readRequired('workspace-service/free-worker.mjs');
  if (worker.indexOf('CINEMATIC_SPATIAL_CSS') === -1) return 'CINEMATIC_SPATIAL_CSS missing from free-worker';
  if (worker.indexOf('backdrop-filter') === -1) return 'generated CSS missing frosted glass';
  if (worker.indexOf('priceUsd:29') === -1) return 'entitlement priceUsd is not 29';
  if (worker.indexOf('sellingPaused:false') === -1) return 'entitlement sellingPaused is not false';
  if (worker.indexOf('licenceGate:true') === -1) return 'entitlement licenceGate is not true';
  return true;
});
check('P0 plan-before-build and live board counts wired', () => {
  const loop = require('fs').readFileSync(require('path').join(root, 'js/director-loop.js'), 'utf8');
  if (loop.indexOf('shouldPresentPlan') === -1) return 'plan-before-build helper missing';
  if ((app05 || '').indexOf('DirectorLoop.shouldPresentPlan') === -1) return 'Operator does not present a plan before build';
  if ((app05 || '').indexOf('DirectorLoop.isStatusQuestion') === -1) return 'status answers are not bound to live board counts';
  if ((app07 || '').indexOf('deliveryReadableForDecision') === -1) return 'Decisions cannot read pending deliveries';
  return true;
});
check('release P1: Decisions approve refuses plain without room', () =>
  (app03 || '').indexOf('Approve stopped: open the Testing Room first, preview this exact build at 390px and 320px') !== -1 ||
  'plain Testing Room approve refusal missing');

/* Execution Workspace (msg060): service + client present, honest offline,
   no template substitution in intent, delivery locked until approval. */
check('workspace service + client integrated', () => {
  const fs2 = require('fs');
  for (const f of ['workspace-service/src/intent.mjs','workspace-service/src/templates.mjs','workspace-service/src/workspace.mjs','workspace-service/src/service.mjs','js/app-52.js'])
    if (!fs2.existsSync(f)) return 'missing ' + f;
  const intent = fs2.readFileSync('workspace-service/src/intent.mjs','utf8');
  if (intent.indexOf('UNSUPPORTED_INTENT') === -1) return 'intent has no explicit unsupported fail';
  if (/match:\s*\//.test(intent)) return 'single-keyword template routing back in intent';
  const client = fs2.readFileSync('js/app-52.js','utf8');
  if (client.indexOf('hash-verified') === -1 || client.indexOf('srcdoc') === -1) return 'workspace client lost hash-verified srcdoc preview';
  if (client.indexOf('Supabase for app data/auth') !== -1) return 'workspace client claims Supabase unconditionally';
  if (client.indexOf('qwcaedittggnpkdoqzhk.supabase.co') === -1) return 'workspace client missing Supabase Auth config';
  if ((indexHtml || '').indexOf('app-52.js') === -1) return 'index does not load workspace client';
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
