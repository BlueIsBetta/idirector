'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Order = require('./order-control.js');
const Loop = require('./director-loop.js');

test('1. Stop cancels the whole order, releases the lock, and a new order is accepted', () => {
  const store = Order.createMemoryStore();
  const order = Order.beginOrder(store, 'Build a tip calculator');
  assert.ok(order.orderId);
  assert.equal(order.cancelled, false);
  assert.equal(Order.isOrderRunning(store), true);
  assert.equal(Order.canStartOrder(store), false);
  Order.registerAbort(store, order.orderId, { abort() { store.aborted = (store.aborted || 0) + 1; } });
  const stopped = Order.stopOrder(store, 'stop all');
  assert.equal(stopped.cancelled, true);
  assert.equal(Order.isCancelled(store, order.orderId), true);
  assert.equal(store.aborted, 1);
  assert.equal(Order.isOrderRunning(store), false);
  assert.equal(Order.canStartOrder(store), true);
  const next = Order.beginOrder(store, 'Build a notes app');
  assert.notEqual(next.orderId, order.orderId);
  assert.equal(Order.shouldContinue(store, order.orderId), false);
  assert.equal(Order.shouldContinue(store, next.orderId), true);
});

test('1b. cancelled orders refuse every later step, retry, critique, and patch', () => {
  const store = Order.createMemoryStore();
  const order = Order.beginOrder(store, 'Build a booking app');
  Order.stopOrder(store, 'stop');
  for (const step of ['plan', 'spec', 'build', 'retry', 'critique', 'patch', 'qa']) {
    assert.equal(Order.guardStep(store, order.orderId, step).ok, false, step);
  }
});

test('1c. page load resets leftover queued/working jobs so nothing stays running', () => {
  const state = {
    tasks: [
      { id: 1, status: 'queued', title: 'Maya spec' },
      { id: 2, status: 'working', title: 'Finn build' },
      { id: 3, status: 'done', title: 'Finished' },
      { id: 4, status: 'blocked', title: 'Already stopped' }
    ]
  };
  const cleaned = Order.resetStaleJobs(state);
  assert.equal(cleaned.tasks[0].status, 'blocked');
  assert.equal(cleaned.tasks[0].cancelled, true);
  assert.equal(cleaned.tasks[1].status, 'blocked');
  assert.equal(cleaned.tasks[2].status, 'done');
  assert.equal(cleaned.running, false);
});

test('2. one remaining-build counter is checked before planning and counts only completed user orders', () => {
  const ledger = Order.createBuildLedger({ demoTotal: 2, demoUsed: 0 });
  assert.equal(Order.remainingBuilds(ledger), 2);
  assert.equal(Order.canPlan(ledger).ok, true);
  Order.recordCompletedOrder(ledger, { kind: 'spec' });
  Order.recordCompletedOrder(ledger, { kind: 'critique' });
  Order.recordCompletedOrder(ledger, { kind: 'patch' });
  Order.recordCompletedOrder(ledger, { kind: 'retry' });
  Order.recordCompletedOrder(ledger, { kind: 'refusal' });
  assert.equal(Order.remainingBuilds(ledger), 2);
  Order.recordCompletedOrder(ledger, { kind: 'completed-order' });
  assert.equal(Order.remainingBuilds(ledger), 1);
  Order.recordCompletedOrder(ledger, { kind: 'completed-order' });
  assert.equal(Order.remainingBuilds(ledger), 0);
  const blocked = Order.canPlan(ledger);
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /limit/i);
});

test('2b. Home and Testing Room read the same remaining count', () => {
  const shared = Order.syncBuildMeters(
    { remaining: 1, total: 2, source: 'home-local' },
    { demoRemaining: 1, demoTotal: 2, source: 'workspace' }
  );
  assert.equal(shared.remaining, 1);
  assert.equal(shared.total, 2);
  assert.equal(shared.source, 'workspace');
});

test('3. planner writes a numbered checklist from the buyer request and a short project name', () => {
  const order = 'Build a sleek tactile tip calculator with bill split, custom tip percent and round-up for my food truck.';
  assert.equal(Loop.isBuildLike(order), true);
  assert.equal(Loop.shouldPresentPlan(order, null), true);
  const plan = Loop.assemblePlan(order);
  assert.equal(plan.ok, true);
  assert.ok(Array.isArray(plan.checklist) && plan.checklist.length >= 3);
  assert.match(plan.text, /1\.\s+/);
  assert.match(plan.projectName, /tip calculator/i);
  assert.ok(plan.projectName.length <= 40);
  assert.doesNotMatch(plan.projectName, /food truck/i);
  assert.doesNotMatch(plan.text, /add, edit, delete, and saved records/i);
  plan.checklist.forEach((item) => assert.equal(typeof item, 'string'));
});

test('3b. simple calculator orders still wait for approval before any build', () => {
  const order = 'Build a tip calculator';
  assert.equal(Loop.shouldPresentPlan(order, null), true);
  assert.equal(Loop.shouldExecuteApprovedPlan(order, null), false);
  const pending = { order: order, plan: Loop.assemblePlan(order).text };
  assert.equal(Loop.shouldPresentPlan('go ahead', pending), false);
  assert.equal(Loop.shouldExecuteApprovedPlan('go ahead', pending), true);
});

test('3c. CRUD language appears only when the buyer asked for records', () => {
  const records = Loop.assemblePlan('Build a notes app to add, edit, and delete saved records in the browser.');
  assert.match(records.text, /add|edit|delete|record/i);
  const calc = Loop.assemblePlan('Build a tip calculator with bill split');
  assert.doesNotMatch(calc.text, /add, edit, delete/i);
});

test('4. Maya spec must be a structured checklist; raw code is rejected', () => {
  const good = Order.parseMayaSpec({
    title: 'Tip Calculator',
    mustWork: ['Enter a bill', 'Choose a tip percent', 'Split between people'],
    screens: ['Calculator']
  });
  assert.equal(good.ok, true);
  assert.ok(good.checklist.length >= 3);
  const raw = Order.parseMayaSpec('<!doctype html><html><body>code</body></html>');
  assert.equal(raw.ok, false);
  assert.match(raw.reason, /checklist|code/i);
  const codeObj = Order.parseMayaSpec({ files: [{ path: 'app.js', content: 'console.log(1)' }] });
  assert.equal(codeObj.ok, false);
});

test('4b. a newer version that meets fewer checklist items is rejected', () => {
  const checklist = ['bill amount', 'tip percent', 'split people', 'round up'];
  const better = Order.scoreChecklist(checklist, 'bill amount tip percent split people round up');
  const worse = Order.scoreChecklist(checklist, 'bill amount tip percent');
  assert.ok(better.passed > worse.passed);
  const kept = Order.keepBetterVersion(
    { files: 'v1', score: better },
    { files: 'v2', score: worse }
  );
  assert.equal(kept.files, 'v1');
  assert.equal(kept.rejectedWorse, true);
});

test('5. feature checks report pass/fail/not-tested and README lists only real files and checks', () => {
  const files = [
    { path: 'index.html', content: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tip</title></head><body><input id="bill"><button id="split">Split</button></body></html>' },
    { path: 'styles.css', content: '@media (max-width:390px){body{padding:8px}}@media (max-width:320px){body{padding:4px}}' },
    { path: 'app.js', content: 'document.getElementById("split")' }
  ];
  const report = Order.runFeatureChecks({
    checklist: ['bill amount', 'split people', 'save to the cloud'],
    files: files,
    ranViewports: [390]
  });
  const byName = Object.fromEntries(report.items.map((i) => [i.name, i.result]));
  assert.equal(byName['bill amount'], 'pass');
  assert.equal(byName['viewport 390'], 'pass');
  assert.equal(byName['viewport 320'], 'not-tested');
  assert.ok(['fail', 'not-tested'].includes(byName['save to the cloud']));
  const readme = Order.buildHonestReadme({
    title: 'Tip Calculator',
    files: files,
    checks: report.items
  });
  assert.match(readme, /index\.html/);
  assert.match(readme, /styles\.css/);
  assert.match(readme, /app\.js/);
  assert.doesNotMatch(readme, /scene\.js/);
  assert.doesNotMatch(readme, /src\/App\.jsx/);
  assert.match(readme, /not-tested|viewport 320/i);
});

test('6. unified status never shows Approved before the user approves', () => {
  assert.equal(Order.unifiedStatus({ building: true }), 'Building');
  assert.equal(Order.unifiedStatus({ checking: true }), 'Checking');
  assert.equal(Order.unifiedStatus({ pendingReview: true, userApproved: false }), 'Needs your review');
  assert.equal(Order.unifiedStatus({ pendingReview: true, devonPass: true, userApproved: false }), 'Needs your review');
  assert.equal(Order.unifiedStatus({ userApproved: true }), 'Approved');
  assert.equal(Order.unifiedStatus({ rejected: true }), 'Rejected');
  assert.equal(Order.unifiedStatus({ stopped: true }), 'Stopped');
  assert.equal(Order.canStartPatch({ status: 'Needs your review', userAskedForChanges: false }), false);
  assert.equal(Order.canStartPatch({ status: 'Needs your review', userAskedForChanges: true }), true);
});

test('7. board cards use a one-line summary and hide prompts, code, AR internals, and test logs', () => {
  const card = Order.boardCardSummary({
    title: 'Plan spec: Build a tip calculator',
    brief: 'You are Maya. Reply JSON only. Director order (verbatim): Build a tip calculator\nfunction leak(){}',
    originalOrder: 'Build a tip calculator'
  });
  assert.ok(card.length <= 90);
  assert.doesNotMatch(card, /You are Maya|Reply JSON|function leak|verbatim/i);
  assert.match(card, /tip calculator/i);
  const files = Order.stripCustomerLeaks([
    { path: 'app.js', content: 'console.log("PASS bill 100 tip 18");\nfunction ok(){}' },
    { path: 'README.md', content: 'Open scene.js and call getHitTestResults for WebXR.' }
  ], 'Build a tip calculator');
  assert.doesNotMatch(files.find((f) => f.path === 'app.js').content, /PASS bill 100/);
  assert.doesNotMatch(files.find((f) => f.path === 'README.md').content, /scene\.js|getHitTestResults|WebXR/);
  const ar = Order.stripCustomerLeaks([
    { path: 'README.md', content: 'Enter AR, then place the object. Uses scene.js and getHitTestResults.' }
  ], 'Build an AR try-on with WebXR');
  assert.match(ar[0].content, /scene\.js|getHitTestResults|AR/);
});

test('8. progress copy updates elapsed time and current step; preview ready is explicit', () => {
  const started = 1_000;
  const line = Order.progressLine({ startedAt: started, now: started + 12000, step: 'Maya is writing the checklist' });
  assert.match(line, /12s|0:12/);
  assert.match(line, /Maya is writing the checklist/);
  assert.equal(Order.previewReadyLabel({ ready: true }), 'Preview ready');
  assert.equal(Order.previewReadyLabel({ ready: false }), '');
});

test('8b. chat history round-trips through storage', () => {
  const mem = {};
  const storage = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); }
  };
  Order.saveChat(storage, [
    { role: 'visitor', text: 'Build a tip calculator' },
    { role: 'operator', text: 'Here is the plan.' }
  ]);
  const loaded = Order.loadChat(storage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].text, 'Build a tip calculator');
  assert.equal(loaded[1].role, 'operator');
});

test('9. split people must be a whole number >= 1', () => {
  assert.equal(Order.validateSplitPeople(1).ok, true);
  assert.equal(Order.validateSplitPeople(4).ok, true);
  const frac = Order.validateSplitPeople(2.5);
  assert.equal(frac.ok, false);
  assert.match(frac.message, /whole number/i);
  const zero = Order.validateSplitPeople(0);
  assert.equal(zero.ok, false);
  const neg = Order.validateSplitPeople(-1);
  assert.equal(neg.ok, false);
});
