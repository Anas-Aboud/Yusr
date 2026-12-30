import 'server-only';
import { networkId, redisCommand, redisConfig, today } from './redis';

export type QuotaStatus = 'allowed' | 'exhausted' | 'unavailable';

function dailyLimit(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const limit = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(limit) ? limit : 0;
}

let localDay = '';
let total = 0;
const byIp = new Map<string, number>();

// One atomic reservation across instances. Only successful reservations add fields.
const reserveScript = `
  local key = KEYS[1]
  local visitor = ARGV[1]
  local total = tonumber(redis.call('HGET', key, 'total') or '0')
  local used = tonumber(redis.call('HGET', key, visitor) or '0')
  if total >= tonumber(ARGV[2]) or used >= tonumber(ARGV[3]) then
    return 0
  end
  redis.call('HINCRBY', key, 'total', 1)
  redis.call('HINCRBY', key, visitor, 1)
  if total == 0 then redis.call('EXPIRE', key, 172800) end
  return 1
`;

/** Reserve before contacting DeepSeek. A timeout may still incur a charge. */
export async function reserveAiCall(ip: string): Promise<QuotaStatus> {
  const maxTotal = dailyLimit(process.env.YUSR_AI_DAILY_LIMIT, 50);
  const maxPerIp = dailyLimit(process.env.YUSR_AI_DAILY_LIMIT_PER_IP, 10);
  if (!maxTotal || !maxPerIp) return 'exhausted';
  const day = today();
  try {
    const redis = redisConfig();
    if (redis) {
      const visitor = networkId(redis.token, day, ip);
      const result = await redisCommand(redis, [
        'EVAL', reserveScript, 1, 'yusr:ai:' + day, visitor, maxTotal, maxPerIp,
      ]);
      if (result === 1) return 'allowed';
      if (result === 0) return 'exhausted';
      return 'unavailable';
    }
  } catch {
    return 'unavailable';
  }
  if (process.env.VERCEL === '1' || process.env.YUSR_REQUIRE_SHARED_QUOTA === '1') return 'unavailable';

  // Without a shared store the quota lasts only for this process.
  if (day !== localDay) {
    localDay = day;
    total = 0;
    byIp.clear();
  }
  const used = byIp.get(ip) ?? 0;
  if (total >= maxTotal || used >= maxPerIp) return 'exhausted';
  total++;
  byIp.set(ip, used + 1);
  return 'allowed';
}
