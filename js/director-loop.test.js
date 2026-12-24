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

test('simple calculator orders are build-like and always present a plan first', () => {
  const order = 'Build a tip calculator';
  assert.equal(Loop.isBuildLike(order), true);
  assert.equal(Loop.shouldPresentPlan(order, null), true);
  const plan = Loop.assemblePlan(order);
  assert.ok(plan.checklist && plan.checklist.length >= 2);
  assert.match(plan.projectName, /tip calculator/i);
  assert.ok(plan.projectName.length < order.length + 5);
});

test('calculator, booking and 3D orders get domain plans, never generic records/CRUD', () => {
  const cases = [
    ['Build a sleek tactile tip calculator with bill split and round up', /tip presets|round-up/i],
    ['Build a sleek neighborhood barber shop booking app with service menu, barber selection, interactive date & time slot picker, and instant booking confirmation', /booking code|time slot/i],
    ['Build an interactive 3D WebGL product configurator', /orbit/i],
  ];
  for (const [order, expect] of cases) {
    const plan = Loop.assemblePlan(order);
    assert.equal(plan.ok, true);
    assert.match(plan.text, expect, order);
    assert.doesNotMatch(plan.text, /add, edit, delete|records stay on this device|see or change the records/i, order);
  }
  assert.equal(Loop.orderArchetype('Build a tip calculator'), 'calculator');
  assert.equal(Loop.orderArchetype('Build a salon appointment app'), 'booking');
  assert.equal(Loop.orderArchetype('Build a garage ledger to track fuel records'), 'records');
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
  assert.match(Loop.apkLockReason({ approved: true, devonPass: false, zipSha256: 'abc' }), /Devon PASS/);
  assert.equal(Loop.apkLockReason({ approved: true, devonPass: true, zipSha256: 'abc' }), '');
});

test('APK button state machine locks, builds, and maps human errors', () => {
  const locked = Loop.apkButtonState({ approved: false });
  assert.equal(locked.disabled, true);
  assert.equal(locked.phase, 'locked');
  const devon = Loop.apkButtonState({ approved: true, devonPass: false, zipSha256: 'abc' });
  assert.equal(devon.disabled, true);
  assert.match(devon.reason, /Devon PASS/);
  const idle = Loop.apkButtonState({ approved: true, devonPass: true, zipSha256: 'abc' });
  assert.equal(idle.disabled, false);
  assert.equal(idle.phase, 'idle');
  const building = Loop.apkButtonState({ approved: true, devonPass: true, zipSha256: 'abc', building: true });
  assert.equal(building.disabled, true);
  assert.equal(building.reason, 'Building signed Android APK…');
  assert.equal(Loop.apkProgressCopy('queued'), 'Building signed Android APK…');
  assert.match(Loop.apkHumanError('APK_BUILD_DISABLED'), /turned off/);
  assert.match(Loop.apkHumanError('APK_BUILD_NOT_WIRED'), /not connected/);
  assert.match(Loop.apkHumanError('DEVON_PASS_REQUIRED'), /Devon must PASS/);
  assert.match(Loop.apkHumanError('MANIFEST_DRIFT'), /no longer match/);
  assert.match(Loop.apkHumanError('RATE_LIMITED'), /Too many/);
  assert.doesNotMatch(Loop.apkHumanError('APK_BUILD_DISABLED'), /without a lock reason/);
});
