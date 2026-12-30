import 'server-only';
import { createHmac } from 'node:crypto';

const riyadhDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Riyadh' });
export const today = () => riyadhDate.format(Date.now());

// Vercel Marketplace can inject KV_REST_API_* instead of UPSTASH_REDIS_REST_*.
export function redisConfig() {
  const env = process.env;
  const upstash = env.UPSTASH_REDIS_REST_URL || env.UPSTASH_REDIS_REST_TOKEN;
  const url = upstash ? env.UPSTASH_REDIS_REST_URL : env.KV_REST_API_URL;
  const token = upstash ? env.UPSTASH_REDIS_REST_TOKEN : env.KV_REST_API_TOKEN;
  if (!url && !token) return null;
  if (!url?.startsWith('https://') || !token) throw new Error('Incomplete Redis configuration');
  return { url, token };
}

export function networkId(token: string, day: string, ip: string) {
  return createHmac('sha256', token).update(day + ':' + ip).digest('hex');
}

export async function redisCommand(config: { url: string; token: string }, command: (string | number)[]) {
  const response = await fetch(config.url, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(2000),
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error('Redis unavailable');
  const data = await response.json();
  if (data?.error || data?.result == null) throw new Error('Redis command failed');
  return data.result as unknown;
}
