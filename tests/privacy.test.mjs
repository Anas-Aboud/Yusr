import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as analyze } from '../app/api/analyze/route.ts';
import { POST as feedback } from '../app/api/feedback/route.ts';

process.env.YUSR_LOG_TO_CONSOLE = '1';
process.env.DEEPSEEK_API_KEY = 'test-only';
for (const key of ['UPSTASH_REDIS_REST_TOKEN', 'UPSTASH_REDIS_REST_URL', 'KV_REST_API_TOKEN', 'KV_REST_API_URL']) delete process.env[key];
globalThis.fetch = async () => { throw new Error('Offline'); };
const origin = 'https://example.invalid';
const input = { description: 'أريد فتح محل حلاقة للرجال' };
const post = (data, headers = {}) => new Request(origin + '/api', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8', origin, ...headers },
  body: JSON.stringify(data),
});

test('browser and body checks run before analytics or AI calls', async t => {
  const network = t.mock.method(globalThis, 'fetch');
  const log = t.mock.method(console, 'info', () => {});
  for (const handler of [analyze, feedback]) {
    const data = { ...input, verdict: 'correct' };
    assert.equal((await handler(post(data, { origin: 'https://elsewhere.invalid' }))).status, 403);
    assert.equal((await handler(post(data, { 'sec-fetch-site': 'cross-site' }))).status, 403);
    assert.equal((await handler(post(data, { 'content-type': 'text/plain' }))).status, 415);
    assert.equal((await handler(post(data, { 'content-length': '90000' }))).status, 413);
    assert.equal((await handler(post({ ...data, extra: 'ا'.repeat(34000) }))).status, 413);
    assert.equal((await handler(post(null))).status, 400);
  }
  assert.equal((await analyze(post({ ...input, catalog_only: 'true' }))).status, 400);
  assert.equal(log.mock.callCount(), 0);
  assert.equal(network.mock.callCount(), 0);
});

test('the public host can differ from Next’s internal hostname', async t => {
  t.mock.method(console, 'info', () => {});
  const req = new Request('https://localhost/api/analyze', {
    method: 'POST', headers: { origin, host: 'example.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({ ...input, catalog_only: true }),
  });
  assert.equal((await analyze(req)).status, 200);
});

test('invalid manual confirmations never forward input to the provider', async t => {
  const network = t.mock.method(globalThis, 'fetch');
  const log = t.mock.method(console, 'info', () => {});
  const result = await analyze(post({ ...input, confirm: { selected: [], choices: [] } }));
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.source, 'local_fallback');
  assert.ok(!('dailyEventCount' in data));
  assert.equal(network.mock.callCount(), 0);
  assert.ok(!JSON.stringify(log.mock.calls.map(call => call.arguments)).includes(input.description));
});
