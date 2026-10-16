import { NextResponse } from 'next/server';
import { clientIp, rateLimited, record, scrubPII } from '@/lib/server-utils';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (rateLimited(`feedback:${clientIp(req)}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'طلبات كثيرة.' }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح.' }, { status: 400 });
  }
  if (body.verdict !== 'correct' && body.verdict !== 'incorrect') {
    return NextResponse.json({ error: 'تقييم غير صالح.' }, { status: 400 });
  }

  const result = (body.result ?? {}) as { activities?: { activity_code?: string }[] };
  await record('feedback', {
    interaction_id: String(body.interaction_id ?? '').slice(0, 40),
    session_id: String(body.session_id ?? '').slice(0, 64),
    verdict: body.verdict,
    description: scrubPII(String(body.description ?? '').slice(0, 1200)),
    answers: body.answers && typeof body.answers === 'object' ? body.answers : {},
    activities: Array.isArray(result.activities) ? result.activities.map((a) => a.activity_code).slice(0, 6) : [],
  });

  return NextResponse.json({ ok: true });
}
