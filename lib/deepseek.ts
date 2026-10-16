// Server-only DeepSeek client. The API key is read from the environment and never sent to the browser.
import 'server-only';

const BASE_URL = 'https://api.deepseek.com/chat/completions';

export const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-flash';

export function deepseekConfigured(): boolean {
  return Boolean(process.env.DEEPSEEK_API_KEY);
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export class DeepSeekError extends Error {}

export async function deepseekJSON<T>(messages: ChatMessage[], { timeoutMs = 60_000 } = {}): Promise<T> {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new DeepSeekError('DEEPSEEK_API_KEY is not set');

  const reasoning = (process.env.DEEPSEEK_REASONING || 'low').toLowerCase();
  const thinking = reasoning === 'none' ? { type: 'disabled' } : { type: 'enabled', reasoning_effort: reasoning };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(BASE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages,
        response_format: { type: 'json_object' },
        temperature: 0.2,
        // Thinking tokens count toward the limit, so leave room when reasoning is on.
        max_tokens: reasoning === 'none' ? 2000 : 8000,
        thinking,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new DeepSeekError(`DeepSeek ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    const content: string | undefined = data?.choices?.[0]?.message?.content;
    if (!content) throw new DeepSeekError('DeepSeek returned an empty response');
    const usage = data.usage;
    if (usage) {
      console.info(
        `[deepseek] prompt=${usage.prompt_tokens} cache_hit=${usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.prompt_cache_hit_tokens ?? '?'} completion=${usage.completion_tokens}`,
      );
    }
    return JSON.parse(content) as T;
  } catch (err) {
    if (err instanceof DeepSeekError) throw err;
    throw new DeepSeekError(err instanceof Error ? err.message : String(err));
  } finally {
    clearTimeout(timer);
  }
}
