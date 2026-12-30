import 'server-only';
import { NextResponse } from 'next/server';

// These endpoints are public. Browser protections complement the server quota.
export async function readJson<T>(req: Request, limit: number): Promise<{ data: T } | { response: NextResponse }> {
  const reject = (status: number) => ({
    response: NextResponse.json({ error: 'طلب غير صالح.' }, { status }),
  });
  const site = req.headers.get('sec-fetch-site');
  const origin = req.headers.get('origin');
  if (site && site !== 'same-origin' && site !== 'none') return reject(403);
  if (origin) {
    // Next can use an internal localhost URL behind the public host.
    const url = new URL(req.url);
    const host = req.headers.get('host') || url.host;
    const protocol = process.env.VERCEL === '1' ? 'https:' : url.protocol;
    if (origin !== protocol + '//' + host) return reject(403);
  }
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reject(415);
  }
  if (Number(req.headers.get('content-length')) > limit) return reject(413);
  if (!req.body) return reject(400);

  // Enforce the byte limit even when content-length is absent.
  const reader = req.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        void reader.cancel().catch(() => {});
        return reject(413);
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    if (!data || typeof data !== 'object' || Array.isArray(data)) return reject(400);
    return { data };
  } catch {
    return reject(400);
  } finally {
    reader.releaseLock();
  }
}
