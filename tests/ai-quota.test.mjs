import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../lib/analyze.ts';
import { reserveAiCall } from '../lib/ai-quota.ts';

const request = { description: 'أريد فتح محل حلاقة للرجال' };
const ip = '192.0.2.1';
process.env.DEEPSEEK_API_KEY = 'offline-test';
globalThis.fetch = async () => { throw new Error('Network disabled in tests'); };

test.beforeEach(() => {
  for (const key of ['YUSR_AI_DAILY_LIMIT', 'YUSR_AI_DAILY_LIMIT_PER_IP', 'YUSR_REQUIRE_SHARED_QUOTA',
    'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN',
    'VERCEL']) delete process.env[key];
});

test('concurrent callers respect both daily caps until Riyadh midnight', async t => {
  const midnight = Date.parse('2026-12-27T00:00:00+03:00');
  const clock = t.mock.method(Date, 'now', () => midnight - 1);
  const attempts = await Promise.all(Array.from({ length: 20 }, () => reserveAiCall(ip)));
  assert.equal(attempts.filter(x => x === 'allowed').length, 10);
  const others = await Promise.all(Array.from({ length: 60 }, (_, i) => reserveAiCall('visitor-' + i)));
  assert.equal(others.filter(x => x === 'allowed').length, 40);
  clock.mock.mockImplementation(() => midnight);
  assert.equal(await reserveAiCall(ip), 'allowed');
});

test('a confirmation is free and a failed provider call uses the last slot', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-28T12:00:00Z'));
  process.env.YUSR_AI_DAILY_LIMIT = '1';
  const network = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  const confirmed = await analyze({ ...request, confirm: {
    choices: [{ activity_code: '960220' }], selected: ['960220'],
  } }, ip);
  assert.equal(confirmed.source, 'confirmation');
  assert.equal(network.mock.callCount(), 0);
  await analyze(request, ip);
  const blocked = await analyze(request, '192.0.2.2');
  assert.equal(network.mock.callCount(), 1);
  assert.equal(blocked.source, 'local_fallback');
  assert.equal(blocked.ai_available, false);
  assert.match(blocked.verification_message, /الحد اليومي/);
  assert.ok(blocked.candidates.some(c => c.activity_code === '960220'));
});

test('zero and invalid settings suppress paid calls', async () => {
  for (const value of ['0', '-1', '1.5', 'oops', '']) {
    process.env.YUSR_AI_DAILY_LIMIT_PER_IP = value;
    assert.equal(await reserveAiCall(ip), 'exhausted');
  }
});

test('explicit catalog search bypasses DeepSeek and quota storage', async t => {
  process.env.VERCEL = '1';
  const network = t.mock.method(globalThis, 'fetch');
  const result = await analyze({ ...request, catalog_only: true }, ip);
  assert.ok(result.candidates.some(candidate => candidate.activity_code === '960220'));
  assert.equal(result.source, 'local_fallback');
  assert.match(result.verification_message, /دون إرسال/);
  assert.equal(network.mock.callCount(), 0);
});

test('Vercel without Redis serves catalog matches without contacting DeepSeek', async t => {
  process.env.VERCEL = '1';
  const network = t.mock.method(globalThis, 'fetch');
  assert.equal(await reserveAiCall(ip), 'unavailable');
  const result = await analyze(request, ip);
  assert.equal(result.source, 'local_fallback');
  assert.ok(result.candidates.length > 0);
  assert.equal(network.mock.callCount(), 0);
});

test('Vercel Marketplace credentials work and a partial setup blocks paid calls', async t => {
  process.env.VERCEL = '1';
  process.env.KV_REST_API_URL = 'https://redis.example.invalid';
  assert.equal(await reserveAiCall(ip), 'unavailable');
  process.env.KV_REST_API_TOKEN = 'offline-test';
  const network = t.mock.method(globalThis, 'fetch', async () => Response.json({ result: 1 }));
  assert.equal(await reserveAiCall(ip), 'allowed');
  assert.equal(network.mock.calls[0].arguments[0], process.env.KV_REST_API_URL);
});

test('shared quota requires a positive reservation before DeepSeek', async t => {
  process.env.YUSR_REQUIRE_SHARED_QUOTA = '1';
  assert.equal(await reserveAiCall(ip), 'unavailable');
  const url = 'https://quota.example.invalid';
  process.env.UPSTASH_REDIS_REST_URL = url;
  assert.equal(await reserveAiCall(ip), 'unavailable');
  process.env.UPSTASH_REDIS_REST_TOKEN = 'fake-test-token';
  const replies = [0, null, 1];
  const network = t.mock.method(globalThis, 'fetch', async target => {
    if (target === url) return Response.json({ result: replies.shift() });
    return Response.json({ choices: [{ message: { content: '{"decision":"productive_family"}' } }] });
  });
  assert.equal((await analyze(request, ip)).source, 'local_fallback');
  assert.equal((await analyze(request, ip)).source, 'local_fallback');
  assert.equal(network.mock.callCount(), 2);
  const body = network.mock.calls[0].arguments[1].body;
  assert.ok(!body.includes(ip) && !body.includes(request.description));
  assert.equal((await analyze(request, ip)).source, 'ai');
  assert.equal(network.mock.callCount(), 4);
  network.mock.mockImplementation(async () => { throw new Error('offline'); });
  assert.equal((await analyze(request, ip)).source, 'local_fallback');
  assert.equal(network.mock.callCount(), 5);
});
