import { NextResponse } from 'next/server';
import { MAX_DESCRIPTION, analyze } from '@/lib/analyze';
import { clientIp, rateLimited, record } from '@/lib/server-utils';
import type { AnalyzeRequest } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  if (rateLimited(`analyze:${clientIp(req)}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'طلبات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مجدداً.' }, { status: 429 });
  }

  let body: AnalyzeRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح.' }, { status: 400 });
  }

  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  if (description.length < 8) {
    return NextResponse.json({ error: 'اكتب وصفاً أوضح لمشروعك (8 أحرف على الأقل).' }, { status: 400 });
  }
  if (description.length > MAX_DESCRIPTION) {
    return NextResponse.json({ error: `الوصف أطول من ${MAX_DESCRIPTION} حرف. اختصره قليلاً.` }, { status: 400 });
  }

  const result = await analyze({ ...body, description });

  await record('interactions', {
    interaction_id: result.interaction_id,
    session_id: typeof body.session_id === 'string' ? body.session_id.slice(0, 64) : null,
    status: result.status,
    source: result.source,
    questions_asked: Array.isArray(body.asked_questions) ? body.asked_questions.length : 0,
    activities: result.activities.map((a) => a.activity_code),
    question: result.questions[0]?.text,
  });

  return NextResponse.json(result);
}
