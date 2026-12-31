import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateMayaSpec,
  keepBetterBuild,
  featureCheckReport,
  honestReadme,
  stripBuildLeaks,
  devonJudge,
  runAiBuild,
} from '../ai-builder.mjs';
import { validMayaSpec } from './maya-prd-fixture.mjs';

test('Maya spec rejects raw code and accepts a structured checklist', () => {
  assert.equal(validateMayaSpec(validMayaSpec({ title: 'Tip', mustWork: ['bill', 'tip'] })).ok, true);
  assert.equal(validateMayaSpec({ title: 'Tip', mustWork: ['bill', 'tip'] }).ok, false);
  assert.equal(validateMayaSpec('<!doctype html><html></html>').ok, false);
  assert.equal(validateMayaSpec({ files: [{ path: 'app.js', content: 'x' }] }).ok, false);
});

test('a worse repair round is rejected in favor of the previous build', () => {
  const prev = { files: [{ path: 'index.html', content: 'bill tip split round' }] };
  const next = { files: [{ path: 'index.html', content: 'bill only' }] };
  const kept = keepBetterBuild(prev, next, ['bill', 'tip', 'split', 'round']);
  assert.equal(kept.rejectedWorse, true);
  assert.match(kept.files[0].content, /split/);
});

test('feature checks and README stay honest about files and unrun viewports', () => {
  const files = [
    { path: 'index.html', content: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>bill tip split</body></html>' },
    { path: 'styles.css', content: '@media (max-width:480px){body{padding:8px}}' },
    { path: 'app.js', content: 'Number.isInteger(people)' },
  ];
  const checks = featureCheckReport(files, 'build a tip calculator with split', ['bill', 'tip', 'split']);
  assert.equal(checks.find((c) => c.name === 'viewport tag').result, 'pass');
  assert.equal(checks.find((c) => c.name === 'viewport 390').result, 'pass');
  assert.equal(checks.find((c) => c.name === 'viewport 320').result, 'pass');
  assert.equal(checks.find((c) => c.name === 'whole-number split people').result, 'pass');
  const readme = honestReadme('Tip Calculator', files, checks);
  assert.match(readme, /index\.html/);
  assert.doesNotMatch(readme, /scene\.js/);
  assert.doesNotMatch(readme, /src\/App\.jsx/);
});

test('non-AR builds strip WebXR internals and PASS test logs', () => {
  const cleaned = stripBuildLeaks([
    { path: 'app.js', content: 'console.log("PASS bill 100");\nfunction ok(){}' },
    { path: 'README.md', content: 'Open scene.js and call getHitTestResults.\nKeep the tip math.' },
  ], 'build a tip calculator');
  assert.doesNotMatch(cleaned[0].content, /PASS bill 100/);
  assert.doesNotMatch(cleaned[1].content, /scene\.js|getHitTestResults/);
  const ar = stripBuildLeaks([
    { path: 'README.md', content: 'Enter AR with scene.js and getHitTestResults.' },
  ], 'Build an AR try-on with WebXR');
  assert.match(ar[0].content, /scene\.js/);
});

test('Devon fails a build that has no viewport tag', () => {
  const files = [
    { path: 'index.html', content: '<!doctype html><html><head><title>Tip</title><link rel="stylesheet" href="styles.css"></head><body><svg></svg><script src="app.js"></script></body></html>' },
    { path: 'styles.css', content: ':root{--bg:#140b08}body{font-family:Inter,sans-serif}@media(min-width:1024px){main{display:grid}}@media(max-width:430px){body{padding:8px}}button:hover{opacity:.9}' },
    { path: 'app.js', content: 'document.title="Tip"' },
  ];
  const v = devonJudge(files, 'build a tip calculator');
  assert.equal(v.ok, false);
  assert.match(v.hard.join(' '), /viewport/);
});

test('runAiBuild refuses a Maya reply that is raw code', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '<!doctype html><html><body>nope</body></html>' }] } }],
  }), { status: 200 });
  await assert.rejects(
    () => runAiBuild({ order: 'build a tip calculator', env: { GEMINI_API_KEY: 'house' }, fetchImpl }),
    (e) => e.code === 'AI_BAD_JSON' || e.code === 'MAYA_SPEC_INVALID' || e.code === 'AI_PROVIDER_FAILED'
  );
});
