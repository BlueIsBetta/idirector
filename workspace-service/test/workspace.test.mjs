import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseIntent } from '../src/intent.mjs';
import { proof } from '../src/cli.mjs';

test('strict intent: exact evidence only, near-miss refused, generic via spec', () => {
  assert.equal(parseIntent('Garage Ledger vehicle fuel maintenance odometer MPG').kind, 'garage-ledger');
  assert.equal(parseIntent('Lantern Catch canvas game catch falling lanterns score lives').kind, 'lantern-catch');
  assert.equal(parseIntent('Trailhead gear booking inventory stock reserve').kind, 'trailhead-booking');
  for (const nearMiss of [
    'snake game with high scores',
    'Book a haircut appointment',
    'bakery inventory tracker',
    'quantum teleporter marketplace',
    'Track my car repairs and gas mileage',
    'lantern festival planner',
  ]) assert.equal(parseIntent(nearMiss).ok, false, nearMiss);
  const spec = parseIntent({ title: 'Recipe Box', entities: [{ name: 'Recipe', fields: [{ name: 'title', type: 'text', required: true }] }] });
  assert.equal(spec.kind, 'generic-crud');
  assert.equal(parseIntent({ title: 'Bad', entities: [{ name: 'X', fields: [{ name: 'Bad Field', type: 'text' }] }] }).ok, false);
});

test('try everything: 3 apps + generic + github + api through workspace loop', async () => {
  const base = await mkdtemp(join(tmpdir(), 'idirector-ws60-'));
  const out = await proof(base);
  assert.equal(out.results.length, 3);
  for (const r of out.results) {
    assert.equal(r.abProof.pass, true);
    assert.match(r.manifestDigest, /^[a-f0-9]{64}$/);
    assert.match(r.zipSha256, /^[a-f0-9]{64}$/);
  }
  assert.equal(out.generic.kind, 'generic-crud');
  assert.equal(out.githubSync.pushed, true);
  assert.match(out.apiProof.zipSha256, /^[a-f0-9]{64}$/);
  assert.equal(out.nearMissRefused, 4);
});
