import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { tradingCapabilityFail, tradingCapabilityFamily, financeDomain } from '../free-worker.mjs';
import relay, { prepareNvidiaPayload, wantsThinkingOff } from '../../worker/nvidia-relay.js';

function d1(db) {
  const wrap = (sql, args = []) => ({
    bind: (...next) => wrap(sql, next),
    first: async () => db.prepare(sql).get(...args) || null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: () => { const info = db.prepare(sql).run(...args); return Promise.resolve({ meta: { changes: Number(info.changes || 0) } }); },
  });
  return { prepare: (sql) => wrap(sql), batch: async (stmts) => { const out = []; for (const s of stmts) out.push(await s.run()); return out; } };
}
const envFor = () => ({ DB: d1(new DatabaseSync(':memory:')), OPEN_ACCESS_TEST_MODE: 'on', AI_BUILDER_OFFLINE_FALLBACK: 'true' });

const EVERYDAY = [
  'Build a sleek neighborhood barber shop booking app with service menu, barber selection, interactive date & time slot picker, and instant booking confirmation',
  'Sleek tactile tip calculator with bill split, custom tip percent and round-up',
  'Salon appointment booking app with stylist selection and live availability',
  'Restaurant menu and table reservation app with instant order confirmation',
  'Coffee shop ordering app with live order status and pickup times',
  'Build an interactive 3D WebGL product configurator with orbit controls',
];

test('everyday booking, calculator, salon, restaurant and 3D orders never hit the trading refusal', () => {
  for (const order of EVERYDAY) {
    assert.equal(tradingCapabilityFail(order), false, order);
    assert.equal(tradingCapabilityFamily(order), null, order);
    assert.equal(financeDomain(order), false, order);
  }
});

test('genuine live-money trading requests are still refused', () => {
  for (const order of [
    'Build a bot that trades stocks on my Robinhood account automatically and guarantees profits',
    'Make a crypto trading bot that connects to my Binance account and places real orders',
    'Build an app that predicts which stocks to buy tomorrow and guarantees returns',
  ]) {
    assert.equal(financeDomain(order), true, order);
    assert.equal(tradingCapabilityFail(order), true, order);
  }
});

test('the barber booking order builds instead of returning 422 CAPABILITY_FAIL', async () => {
  const env = envFor();
  await worker.fetch(new Request('https://workspace.test/health'), env);
  const res = await worker.fetch(new Request('https://workspace.test/api/workspaces', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-idirector-anon-id': 'anon-barber-cap-0001' }, body: JSON.stringify({ order: EVERYDAY[0] }),
  }), env);
  const data = await res.json();
  assert.notEqual(data.error, 'CAPABILITY_FAIL', JSON.stringify(data).slice(0, 400));
  assert.equal(res.status, 200, JSON.stringify(data).slice(0, 400));
});

test('relay: Nemotron 3.5 / 3 Nano get thinking off, Laguna and Kimi do not; caps applied', () => {
  assert.equal(wantsThinkingOff('nvidia/nemotron-3.5-lightning-30b-a3b'), true);
  assert.equal(wantsThinkingOff('nvidia/nemotron-3.5-super-vl-120b-a12b'), true);
  assert.equal(wantsThinkingOff('nvidia/nemotron-3-nano-omni-30b-a3b-reasoning'), true);
  assert.equal(wantsThinkingOff('poolside/laguna-xs-2.1'), false);
  assert.equal(wantsThinkingOff('moonshotai/kimi-k3.1-pro'), false);
  const p = prepareNvidiaPayload({ model: 'nvidia/nemotron-3.5-lightning-30b-a3b', max_tokens: 999999, reasoning_budget: 4000, api_key: 'x', messages: [] });
  assert.deepEqual(p.chat_template_kwargs, { enable_thinking: false });
  assert.equal(p.max_tokens, 16384);
  assert.equal(p.api_key, undefined);
  assert.equal(p.reasoning_budget, undefined);
  const keep = prepareNvidiaPayload({ model: 'nvidia/nemotron-3.5-lightning-30b-a3b', chat_template_kwargs: { enable_thinking: true }, messages: [] });
  assert.equal(keep.chat_template_kwargs.enable_thinking, true, 'explicit caller choice is kept');
  const lag = prepareNvidiaPayload({ model: 'poolside/laguna-xs-2.1', messages: [] });
  assert.equal(lag.chat_template_kwargs, undefined);
});

test('relay allowlists the five-seat lineup plus Kimi and forwards thinking-off to NVIDIA', async () => {
  const health = await (await relay.fetch(new Request('https://relay.test/health'), { TEST_BRAIN_ENABLED: 'true', NVIDIA_API_KEY: 'k', GEMINI_API_KEY: 'g' })).json();
  for (const m of ['nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', 'poolside/laguna-xs-2.1', 'moonshotai/kimi-k3.1-pro'])
    assert.ok(health.models.includes(m), m);
  const realFetch = globalThis.fetch; let sent = null;
  globalThis.fetch = async (url, opts) => { sent = JSON.parse(opts.body); return new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  try {
    const res = await relay.fetch(new Request('https://relay.test/v1/chat/completions', { method: 'POST', headers: { origin: 'https://getidirector.com', 'content-type': 'application/json' }, body: JSON.stringify({ model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', messages: [{ role: 'user', content: 'hi' }] }) }), { TEST_BRAIN_ENABLED: 'true', NVIDIA_API_KEY: 'k' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-iDIRECTOR-Model'), 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
    assert.deepEqual(sent.chat_template_kwargs, { enable_thinking: false });
  } finally { globalThis.fetch = realFetch; }
});
