import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../lib/analyze.ts';
import { CATALOG, LICENSE_USAGE, activityName } from '../lib/catalog.ts';
import { estimateFees, CITIES, HEALTH_CERTIFICATE_FEE } from '../lib/fees.ts';
import { marketFor } from '../lib/market.ts';
import { scrubPII, rateLimited } from '../lib/server-utils.ts';
import { buildPlan } from '../lib/plan.ts';

const request = { description: 'أريد فتح محل حلاقة للرجال', answers: {}, asked_questions: [] };
delete process.env.DEEPSEEK_API_KEY;
for (const key of ['YUSR_AI_DAILY_LIMIT', 'YUSR_AI_DAILY_LIMIT_PER_IP', 'YUSR_REQUIRE_SHARED_QUOTA',
  'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN',
  'VERCEL']) delete process.env[key];
globalThis.fetch = async () => { throw new Error('Network disabled in tests'); };

test('snapshot metadata matches the bundled data', () => {
  const codes = new Set(CATALOG.activities.map(a => a.activity_code));
  assert.equal(codes.size, CATALOG.count);
  assert.equal(CATALOG.activities.length, codes.size);
  assert.equal(Object.values(LICENSE_USAGE.codes).reduce((n, c) => n + c.n, 0), LICENSE_USAGE.licences);
});

test('keyless Arabic search provides suggestions only', async () => {
  const result = await analyze(request);
  assert.equal(result.source, 'local_fallback');
  assert.equal(result.status, 'needs_verification');
  assert.equal(result.activities.length, 0);
  assert.ok(result.candidates.some(c => c.activity_code === '960220'));
});

test('mask common identifiers in both digit systems', () => {
  assert.equal(scrubPII('demo@example.org ٠٥٠٠٠٠٠٠٠٠ 1000000000'), '[محذوف] [محذوف] [محذوف]');
});

test('confirmation validates codes and uses catalog names', async () => {
  const selected = ['960220', '960220', '999999', '960230x'];
  const result = await analyze({ ...request, confirm: {
    choices: selected.map(activity_code => ({ activity_code, activity_name: 'ignored' })), selected
  } });
  assert.equal(result.source, 'confirmation');
  assert.equal(result.activities.length, 1);
  assert.equal(result.activities[0].activity_name, activityName('960220'));
  assert.equal(result.ai_available, false);
});

test('market totals reconcile with the two quarters and fallback is labelled', () => {
  const national = marketFor(['960220'], 'unknown').stats['960220'];
  const local = marketFor(['960220'], 'أمانة محافظة جدة').stats['960220'];
  assert.equal(national.scope, 'national');
  assert.equal(local.scope, 'region');
  assert.ok(local.total > 0 && local.total <= national.total);
  assert.equal(national.total, national.first + national.last);
  assert.equal(national.total, national.months.reduce((n,m) => n + m.count, 0));
});

test('area limit and health certificate charges', () => {
  const input = { category: 'المحلات التجارية', city: CITIES[0], area: 5000,
    workers: 2, healthActivity: false, otherCategories: [] };
  const base = estimateFees(input);
  assert.ok(base.supported);
  const health = estimateFees({ ...input, healthActivity: true });
  assert.equal(health.total[0] - base.total[0], HEALTH_CERTIFICATE_FEE * 2);
  assert.equal(estimateFees({ ...input, area: 5001 }).supported, false);
});

test('rate limit isolates keys', () => {
  assert.equal(rateLimited('first', 1, 60000), false);
  assert.equal(rateLimited('first', 1, 60000), true);
  assert.equal(rateLimited('second', 1, 60000), false);
});

async function withModel(t, output, input = request) {
  process.env.DEEPSEEK_API_KEY = 'offline-test';
  t.after(() => { delete process.env.DEEPSEEK_API_KEY; });
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: JSON.stringify(output) } }]
  }));
  const result = await analyze(input);
  assert.equal(mock.mock.callCount(), 1);
  return result;
}

test('a single uncertain choice still requires confirmation', async t => {
  const result = await withModel(t, { decision: 'choose', choices: [{ code: '960220' }] });
  assert.equal(result.status, 'needs_choice');
  assert.equal(result.activities.length, 0);
});

test('invalid model response uses local fallback', async t => {
  assert.equal((await withModel(t, null)).source, 'local_fallback');
});

test('home production gets its own checklist', async t => {
  const result = await withModel(t, { decision: 'productive_family' });
  assert.equal(result.status, 'alternative_route');
  assert.ok(buildPlan(result, { cart: false, healthActivity: false }).length);
  assert.equal(result.activities.length, 0);
});

test('stop after four questions', async t => {
  const result = await withModel(t, { decision: 'ask', question: { text: 'More?', options: [
    { label: 'Yes' }, { label: 'No' }
  ] } }, { ...request, asked_questions: [{}, {}, {}, {}] });
  assert.equal(result.status, 'needs_verification');
  assert.equal(result.questions.length, 0);
});
