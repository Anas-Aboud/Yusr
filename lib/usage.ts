import 'server-only';
import { networkId, redisCommand, redisConfig, today } from './redis';
import type { AnalyzeResult } from './types';

// Count networks once per Riyadh day. Only aggregate counters outlive the daily set.
const countScript = `
  if ARGV[1] ~= '' and redis.call('SADD', KEYS[2], ARGV[1]) == 1 then
    redis.call('HINCRBY', KEYS[1], 'active_networks', 1)
    redis.call('EXPIREAT', KEYS[2], ARGV[2])
  end
  for i = 3, #ARGV do
    redis.call('HINCRBY', KEYS[1], ARGV[i], 1)
  end
  redis.call('EXPIRE', KEYS[1], 2592000)
  return tonumber(redis.call('HGET', KEYS[1], ARGV[3]))
`;

type Usage =
  | { event: 'search' | 'start' | 'follow_up' | 'confirm' | 'retry'; ip: string;
      status: AnalyzeResult['status']; source: AnalyzeResult['source'] }
  | { event: 'feedback_correct' | 'feedback_incorrect' | 'market_request' };

export async function countUsage(usage: Usage) {
  try {
    const redis = redisConfig();
    if (!redis) return;
    const day = today();
    const midnight = Date.parse(day + 'T00:00:00+03:00') / 1000 + 86400;
    const visitor = 'ip' in usage ? networkId(redis.token, day, usage.ip) : '';
    const counters = 'ip' in usage
      ? [usage.event, 'result_' + usage.status, 'source_' + usage.source]
      : [usage.event];
    const count = await redisCommand(redis, [
      'EVAL', countScript, 2, 'yusr:usage:{' + day + '}', 'yusr:networks:{' + day + '}',
      visitor, midnight, ...counters,
    ]);
    if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) return count;
    throw new Error('Invalid usage counter');
  } catch {
    // Missing metrics must never prevent someone from receiving a result.
    console.warn('[usage] Daily counters unavailable');
  }
}
