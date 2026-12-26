import { NextResponse } from 'next/server';
import { clientIp, rateLimited, record } from '@/lib/server-utils';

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
  if (body?.verdict !== 'correct' && body?.verdict !== 'incorrect') {
    return NextResponse.json({ error: 'تقييم غير صالح.' }, { status: 400 });
  }

  const id = body.interaction_id;
  await record('feedback', {
    interaction_id: typeof id === 'string' && /^i_[a-f0-9]{12}$/.test(id) ? id : null,
    verdict: body.verdict,
  });

  return NextResponse.json({ ok: true });
}
