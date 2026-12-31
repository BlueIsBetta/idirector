import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateMayaSpec,
  mayaPrompt,
  mayaRegenerationPrompt,
  MAYA_PRD_SECTIONS,
  MAYA_SLOP_PHRASES,
  runAiBuild,
} from '../ai-builder.mjs';
import { validMayaPrd, validMayaSpec } from './maya-prd-fixture.mjs';

test('mayaPrompt requires a complete 10-section PRD and keeps downstream fields', () => {
  const prompt = mayaPrompt('build a tip calculator');
  assert.match(prompt, /You are Maya/);
  for (const field of ['title', 'archetype', 'medium', 'screens', 'flows', 'dataModel', 'seedData', 'mustWork']) {
    assert.match(prompt, new RegExp('"' + field + '"'));
  }
  assert.match(prompt, /"prd"/);
  for (const section of MAYA_PRD_SECTIONS) assert.match(prompt, new RegExp(section));
  assert.match(prompt, /FR-1/);
  assert.match(prompt, /Pass\/Fail|Given\/When\/Then/);
});

test('valid 10-section PRD passes and keeps backward-compatible downstream fields', () => {
  const spec = validMayaSpec();
  const result = validateMayaSpec(spec);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.checklist, ['bill', 'tip', 'split', 'Enter bill, tip, tax and split, then read the per-person total']);
  assert.equal(result.spec.title, 'Tip Calculator');
  assert.equal(result.spec.archetype, 'calculator');
  assert.equal(result.spec.medium, '2d');
  assert.deepEqual(result.spec.screens, ['Calculator']);
  assert.ok(Array.isArray(result.spec.flows) && result.spec.flows.length);
  assert.ok(Array.isArray(result.spec.dataModel) && result.spec.dataModel[0].name === 'TipSession');
  assert.ok(Array.isArray(result.spec.seedData) && result.spec.seedData.length);
  assert.deepEqual(result.spec.mustWork, ['bill', 'tip', 'split']);
  assert.equal(MAYA_PRD_SECTIONS.length, 10);
  for (const section of MAYA_PRD_SECTIONS) assert.ok(result.spec.prd[section]);
});

test('existing structured-checklist checks still reject raw code and empty checklists', () => {
  assert.equal(validateMayaSpec('<!doctype html><html></html>').ok, false);
  assert.equal(validateMayaSpec({ files: [{ path: 'app.js', content: 'x' }] }).ok, false);
  assert.equal(validateMayaSpec({ title: 'Tip', mustWork: [] }).ok, false);
  const missingChecklist = validateMayaSpec({ title: 'Tip', prd: validMayaPrd() });
  assert.equal(missingChecklist.ok, false);
  assert.match(missingChecklist.reason, /checklist/i);
});

test('each missing PRD section fails with a specific reason', () => {
  for (const section of MAYA_PRD_SECTIONS) {
    const spec = validMayaSpec();
    delete spec.prd[section];
    const result = validateMayaSpec(spec);
    assert.equal(result.ok, false, section);
    assert.ok(result.reasons.some((r) => r.includes(section)), JSON.stringify(result));
  }
});

test('each empty PRD section fails', () => {
  for (const section of MAYA_PRD_SECTIONS) {
    const spec = validMayaSpec();
    spec.prd[section] = Array.isArray(spec.prd[section]) ? [] : (typeof spec.prd[section] === 'object' ? {} : '   ');
    const result = validateMayaSpec(spec);
    assert.equal(result.ok, false, section);
    assert.ok(result.reasons.some((r) => r.includes(section)), JSON.stringify(result));
  }
});

test('missing prd object fails', () => {
  const spec = validMayaSpec();
  delete spec.prd;
  const result = validateMayaSpec(spec);
  assert.equal(result.ok, false);
  assert.ok(result.reasons.some((r) => /PRD object is missing/i.test(r)));
});

test('each forbidden slop phrase fails case-insensitively', () => {
  for (const phrase of MAYA_SLOP_PHRASES) {
    const spec = validMayaSpec();
    spec.prd.executiveSummaryAndIcp = 'Ship a ' + phrase.toUpperCase() + ' experience for diners.';
    const result = validateMayaSpec(spec);
    assert.equal(result.ok, false, phrase);
    assert.ok(result.reasons.some((r) => r.toLowerCase().includes(phrase.toLowerCase())), JSON.stringify(result));
  }
});

test('missing FR- IDs or binary acceptance criteria fails', () => {
  const noIds = validMayaSpec();
  noIds.prd.functionalRequirements = [
    { id: 'REQ-1', requirement: 'Compute the tip.', acceptance: 'Pass: tip is shown. Fail: tip is blank.' },
  ];
  const noIdsResult = validateMayaSpec(noIds);
  assert.equal(noIdsResult.ok, false);
  assert.ok(noIdsResult.reasons.some((r) => /functionalRequirements/.test(r)));

  const noAc = validMayaSpec();
  noAc.prd.functionalRequirements = [
    { id: 'FR-1', requirement: 'Compute the tip from the bill.', acceptance: 'The tip should look correct.' },
  ];
  const noAcResult = validateMayaSpec(noAc);
  assert.equal(noAcResult.ok, false);
  assert.ok(noAcResult.reasons.some((r) => /functionalRequirements/.test(r)));
});

test('missing concrete schema or control names fails', () => {
  const noSchema = validMayaSpec();
  noSchema.prd.dataModelAndPersistence = { persistence: 'browser', notes: 'Store the values somewhere.' };
  const noSchemaResult = validateMayaSpec(noSchema);
  assert.equal(noSchemaResult.ok, false);
  assert.ok(noSchemaResult.reasons.some((r) => /dataModelAndPersistence/.test(r)));

  const noControls = validMayaSpec();
  noControls.prd.screenAndControlInventory = [{ screen: 'Home', controls: ['button', 'input'] }];
  const noControlsResult = validateMayaSpec(noControls);
  assert.equal(noControlsResult.ok, false);
  assert.ok(noControlsResult.reasons.some((r) => /screenAndControlInventory/.test(r)));
});

test('mayaRegenerationPrompt feeds failure reasons back into the next Maya call', () => {
  const prompt = mayaRegenerationPrompt('build a tip calculator', ['PRD section missing or empty: qaAndVerificationMatrix']);
  assert.match(prompt, /You are Maya/);
  assert.match(prompt, /anti-slop validation gate/);
  assert.match(prompt, /qaAndVerificationMatrix/);
});

function craftTipFiles() {
  return {
    title: 'Tip Calculator',
    files: [
      { path: 'index.html', content: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tip Calculator</title><link rel="stylesheet" href="styles.css"></head><body><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/></svg><h1>Tip Calculator</h1><label>Bill <input id="bill" type="number" min="0"></label><label>Tip % <input id="tip" type="number" min="0" value="18"></label><label>Tax % <input id="tax" type="number" min="0" value="8"></label><label>Split <input id="split" type="number" min="0" value="2"></label><p id="out"></p><p id="splitHint"></p><script src="app.js"></script></body></html>' },
      { path: 'styles.css', content: ':root{--bg:#140b08;--accent:#f59e0b}body{background:var(--bg);color:#fff;font-family:"Space Grotesk",Inter,sans-serif}.num{font-variant-numeric:tabular-nums}input::-webkit-inner-spin-button,input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}input[type=number]{appearance:textfield}button{min-height:44px;min-width:44px}button:hover{transform:translateY(-1px)}@media(max-width:430px){body{padding:12px}}@media(min-width:1024px){main{display:grid;grid-template-columns:1fr 1fr}}' },
      { path: 'app.js', content: 'const bill=()=>Number(document.getElementById("bill").value||0);function calc(){const tip=bill()*Number(document.getElementById("tip").value||0)/100;const tax=bill()*Number(document.getElementById("tax").value||0)/100;const raw=Number(document.getElementById("split").value||1);if(!Number.isInteger(raw)||raw<1){document.getElementById("splitHint").textContent="Enter a whole number of people, 1 or more.";return}const split=raw;document.getElementById("out").textContent=((bill()+tip+tax)/split).toFixed(2)}document.getElementById("bill").addEventListener("input",calc);' },
    ],
  };
}

test('runAiBuild regenerates Maya once with failure reasons, then continues', async () => {
  const prompts = [];
  let mayaCalls = 0;
  const fetchImpl = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : {};
    const prompt = (((((body.contents || [])[0] || {}).parts || [])[0] || {}).text || '');
    prompts.push(prompt);
    let text = '{"ok":true}';
    if (/You are Maya/.test(prompt)) {
      mayaCalls++;
      if (mayaCalls === 1) {
        const bad = validMayaSpec();
        delete bad.prd.qaAndVerificationMatrix;
        text = JSON.stringify(bad);
      } else {
        text = JSON.stringify(validMayaSpec());
      }
    } else if (/You are Aria/.test(prompt)) {
      text = JSON.stringify({ palette: ['#140b08', '#fff', '#f59e0b'], type: 'system-ui', layout: 'stack', motion: 'hover', icons: 'svg' });
    } else if (/You are Leo/.test(prompt)) {
      text = JSON.stringify({ desktop: '2-column split at >=1024px', mobile: 'single column at 390px', components: ['bill'], states: ['empty'], breakpoints: ['390', '1024'], interactions: ['input'] });
    } else if (/You are Finn/.test(prompt)) {
      text = JSON.stringify(craftTipFiles());
    } else if (/You are Devon/.test(prompt)) {
      text = '{"pass":true,"fixes":[]}';
    }
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const built = await runAiBuild({ order: 'build a tip calculator', env: { GEMINI_API_KEY: 'house' }, fetchImpl });
  assert.equal(built.ok, true);
  assert.equal(mayaCalls, 2);
  assert.ok(prompts.some((p) => /qaAndVerificationMatrix/.test(p) && /anti-slop validation gate/.test(p)));
});

test('runAiBuild fails cleanly when regenerated Maya spec is still invalid', async () => {
  let mayaCalls = 0;
  const fetchImpl = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : {};
    const prompt = (((((body.contents || [])[0] || {}).parts || [])[0] || {}).text || '');
    let text = '{"ok":true}';
    if (/You are Maya/.test(prompt)) {
      mayaCalls++;
      const bad = validMayaSpec();
      bad.prd.executiveSummaryAndIcp = 'TBD later';
      text = JSON.stringify(bad);
    }
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  await assert.rejects(
    () => runAiBuild({ order: 'build a tip calculator', env: { GEMINI_API_KEY: 'house' }, fetchImpl }),
    (e) => e.code === 'MAYA_SPEC_INVALID' && /TBD/i.test(String(e.message) + JSON.stringify(e.reasons || [])),
  );
  assert.equal(mayaCalls, 2);
});
