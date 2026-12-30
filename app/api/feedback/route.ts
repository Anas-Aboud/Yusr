import { readJson } from '@/lib/request';
import { NextResponse } from 'next/server';
import { clientIp, rateLimited, record } from '@/lib/server-utils';
import { countUsage } from '@/lib/usage';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (rateLimited(`feedback:${clientIp(req)}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'طلبات كثيرة.' }, { status: 429 });
  }
  const input = await readJson<Record<string, unknown>>(req, 1024);
  if ('response' in input) return input.response;
  const body = input.data;
  if (body?.verdict !== 'correct' && body?.verdict !== 'incorrect') {
    return NextResponse.json({ error: 'تقييم غير صالح.' }, { status: 400 });
  }

  await Promise.all([
    record('feedback', { verdict: body.verdict }),
    countUsage({ event: body.verdict === 'correct' ? 'feedback_correct' : 'feedback_incorrect' }),
  ]);

  return NextResponse.json({ ok: true });
}
