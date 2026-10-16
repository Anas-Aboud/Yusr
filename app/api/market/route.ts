import { NextResponse } from 'next/server';
import { marketFor } from '@/lib/market';
import { clientIp, rateLimited } from '@/lib/server-utils';

export const runtime = 'nodejs';

// GET /api/market?codes=960220,561010&region=أمانة محافظة جدة
export async function GET(req: Request) {
  if (rateLimited(`market:${clientIp(req)}`, 120, 10 * 60_000)) {
    return NextResponse.json({ error: 'طلبات كثيرة.' }, { status: 429 });
  }
  const url = new URL(req.url);
  const codes = (url.searchParams.get('codes') ?? '')
    .split(',')
    .map((c) => c.replace(/\D/g, ''))
    .filter(Boolean);
  if (codes.length === 0) return NextResponse.json({ error: 'لا توجد أنشطة.' }, { status: 400 });
  const region = url.searchParams.get('region')?.slice(0, 80) || undefined;
  return NextResponse.json(marketFor(codes, region));
}
