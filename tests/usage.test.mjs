import test from 'node:test';
import assert from 'node:assert/strict';
import { countUsage } from '../lib/usage.ts';
import { POST } from '../app/api/analyze/route.ts';

process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.invalid';
process.env.UPSTASH_REDIS_REST_TOKEN = 'offline-test';
process.env.YUSR_LOG_TO_CONSOLE = '1';
globalThis.fetch = async () => { throw new Error('Offline'); };

test('only aggregate labels and a rotating network identifier reach usage storage', async t => {
  const network = t.mock.method(globalThis, 'fetch', async () => Response.json({ result: 1 }));
  const log = t.mock.method(console, 'info', () => {});
  const clock = t.mock.method(Date, 'now', () => Date.parse('2026-12-26T20:59:59Z'));
  const description = 'تجربة مشروع محل حلاقة';
  const ip = '192.0.2.25';
  const submit = () => POST(new Request('https://example.invalid/api/analyze', {
    method: 'POST', headers: { 'x-forwarded-for': ip, 'content-type': 'application/json' },
    body: JSON.stringify({ description, catalog_only: true, event: 'fake', answers: { a: 'private' } }),
  }));
  await submit();
  await submit();
  clock.mock.mockImplementation(() => Date.parse('2026-12-26T21:00:00Z'));
  await submit();
  const commands = network.mock.calls.map(call => JSON.parse(call.arguments[1].body));
  assert.match(log.mock.calls[0].arguments[0], /"dailyEventCount":1/);
  assert.equal(commands.length, 3);
  assert.equal(commands[0][3], 'yusr:usage:{2026-12-26}');
  assert.equal(commands[2][3], 'yusr:usage:{2026-12-27}');
  assert.equal(commands[0][5], commands[1][5]);
  assert.notEqual(commands[0][5], commands[2][5]);
  assert.deepEqual(commands[0].slice(7), ['search', 'result_needs_verification', 'source_local_fallback']);
  for (const value of [description, ip, 'fake', 'private', 'offline-test']) {
    assert.ok(!JSON.stringify([commands, log.mock.calls.map(c => c.arguments)]).includes(value));
  }
  await countUsage({ event: 'feedback_correct' });
  assert.equal(JSON.parse(network.mock.calls[3].arguments[1].body)[5], '');
});

test('a usage storage failure still returns catalog matches', async t => {
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', () => {});
  const response = await POST(new Request('https://example.invalid/api/analyze', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ description: 'أريد فتح محل حلاقة للرجال', catalog_only: true }),
  }));
  assert.equal(response.status, 200);
  assert.ok((await response.json()).candidates.length > 0);
});
