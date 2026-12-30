import { readJson } from '@/lib/request';
import { NextResponse } from 'next/server';
import { MAX_DESCRIPTION, analyze } from '@/lib/analyze';
import { clientIp, rateLimited, record } from '@/lib/server-utils';
import type { AnalyzeRequest } from '@/lib/types';
import { countUsage } from '@/lib/usage';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (rateLimited(`analyze:${ip}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'طلبات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مجدداً.' }, { status: 429 });
  }

  const input = await readJson<AnalyzeRequest>(req, 64 * 1024);
  if ('response' in input) return input.response;
  const body = input.data;

  if ('catalog_only' in body && typeof body.catalog_only !== 'boolean') {
    return NextResponse.json({ error: 'طلب غير صالح.' }, { status: 400 });
  }
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  if (description.length < 8) {
    return NextResponse.json({ error: 'اكتب وصفاً أوضح لمشروعك (8 أحرف على الأقل).' }, { status: 400 });
  }
  if (description.length > MAX_DESCRIPTION) {
    return NextResponse.json({ error: `الوصف أطول من ${MAX_DESCRIPTION} حرف. اختصره قليلاً.` }, { status: 400 });
  }

  const result = await analyze({ ...body, description }, ip);

  const event = body.catalog_only === true ? 'search'
    : result.source === 'confirmation' ? 'confirm'
    : body.rejected ? 'retry'
    : Array.isArray(body.asked_questions) && body.asked_questions.length ? 'follow_up' : 'start';
  const summary = { event, status: result.status, source: result.source } as const;
  const dailyEventCount = await countUsage({ ...summary, ip });
  await record('interactions', { ...summary, dailyEventCount: dailyEventCount ?? null });

  return NextResponse.json(result);
}
