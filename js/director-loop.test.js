'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Loop = require('./director-loop.js');

test('build orders present a plan with questions and steps', () => {
  const order = 'Build me a fully functional Garage Ledger app to track vehicle fuel and maintenance, save records in the browser.';
  assert.equal(Loop.isBuildLike(order), true);
  assert.equal(Loop.shouldPresentPlan(order, null), true);
  const plan = Loop.assemblePlan(order);
  assert.equal(plan.ok, true);
  assert.ok(plan.questions.length >= 1);
  assert.ok(plan.steps.length >= 2);
  assert.match(plan.text, /go ahead/i);
  assert.match(plan.text, /Your decision is needed/);
  assert.match(plan.text, /Testing Room/);
});

test('go ahead after a pending plan executes instead of re-planning', () => {
  const pending = { order: 'Build a notes app', plan: 'Plan text' };
  assert.equal(Loop.shouldPresentPlan('go ahead', pending), false);
  assert.equal(Loop.shouldExecuteApprovedPlan('go ahead', pending), true);
  assert.equal(Loop.shouldExecuteApprovedPlan('yes', pending), true);
});

test('status answers use live board counts, never invented totals', () => {
  const state = {
    tasks: [
      { status: 'queued' }, { status: 'working' }, { status: 'blocked' },
      { status: 'done' }, { status: 'done', archived: true }
    ],
    reviews: [{ status: 'pending' }]
  };
  assert.equal(Loop.isStatusQuestion('What is the board status?'), true);
  const line = Loop.statusAnswer(state);
  assert.match(line, /1 queued · 1 working · 1 blocked · 1 done/);
  assert.match(line, /Decisions waiting: 1/);
  assert.doesNotMatch(line, /134 done/);
});

test('readable delivery extracts HTML text instead of CSS soup', () => {
  const html = '<html><style>body{color:red}</style><body><h1>Garage Ledger</h1><p>Add a fuel record</p></body></html>';
  const out = Loop.readableDelivery(html);
  assert.match(out, /Garage Ledger/);
  assert.match(out, /Add a fuel record/);
  assert.doesNotMatch(out, /color:red/);
});

test('pending deliveries stay readable for a Director decision', () => {
  assert.equal(Loop.deliveryReadableForDecision({ content: 'Plan body', status: 'pending' }), true);
  assert.equal(Loop.deliveryReadableForDecision({ content: 'Plan body', status: 'rejected' }), false);
});

test('buyer feed hides internal task noise', () => {
  const events = [
    { kind: 'order', text: 'Build a notes app' },
    { kind: 'task', text: 'Dispatch Finn · working · Gemini 503' },
    { kind: 'plan', text: 'Plan waiting' },
    { kind: 'delivery', text: 'Delivery ready' },
    { kind: 'system', text: 'running in another window' }
  ];
  const kept = Loop.buyerFeedEvents(events).map((e) => e.kind);
  assert.deepEqual(kept, ['order', 'plan', 'delivery']);
});

test('demo day uses local calendar date, not UTC ISO date', () => {
  const local = Loop.licenseTodayLocal('2026-12-24T02:30:00');
  assert.match(local, /^\d{4}-\d{2}-\d{2}$/);
});

test('stale license records name a reset path', () => {
  const stale = Loop.staleLicenseState('{not json');
  assert.equal(stale.stale, true);
  assert.match(stale.reason, /Reset/);
});

test('APK lock reason stays honest until a matching package exists', () => {
  assert.match(Loop.apkLockReason({ approved: false }), /approve/);
  assert.match(Loop.apkLockReason({ approved: true, zipSha256: 'abc' }), /not available yet/);
  assert.equal(Loop.apkLockReason({ approved: true, zipSha256: 'abc', apkSha256: 'def' }), '');
});
