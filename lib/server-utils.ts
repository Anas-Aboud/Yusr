import 'server-only';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

// ── Personal data scrubbing ──────────────────────────────────────────────────
// Users are told not to enter personal data; this is a safety net before anything
// is sent to DeepSeek or stored.

const PII_PATTERNS: RegExp[] = [
  /[\w.+-]+@[\w-]+\.[\w.]+/g, // email
  /(?:\+?966|00966|0)?5\d{8}\b/g, // Saudi mobile
  /\bSA\d{22}\b/gi, // IBAN
  /\b[12]\d{9}\b/g, // national ID / iqama
  /\b\d{10}\b/g, // commercial registration and other 10-digit numbers
];

export function scrubPII(text: string): string {
  // Arabic-Indic digits → Latin so the patterns also catch "٠٥٥..." style numbers.
  const latin = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  return PII_PATTERNS.reduce((t, re) => t.replace(re, '[محذوف]'), latin);
}

// ── Logging interactions and feedback ────────────────────────────────────────
// Locally: appended to .data/<kind>.jsonl. On serverless hosts (read-only disk):
// written to the server log instead.

export async function record(kind: 'interactions' | 'feedback', entry: object) {
  const line = JSON.stringify({ at: new Date().toISOString(), ...entry });
  if (process.env.VERCEL || process.env.YUSR_LOG_TO_CONSOLE) {
    console.info(`[${kind}] ${line}`);
    return;
  }
  try {
    const dir = path.join(process.cwd(), '.data');
    await mkdir(dir, { recursive: true });
    await appendFile(path.join(dir, `${kind}.jsonl`), line + '\n', 'utf8');
  } catch {
    console.info(`[${kind}] ${line}`);
  }
}

export function newId(prefix = ''): string {
  return prefix + randomBytes(6).toString('hex');
}

// ── Rate limiting (per server instance) ──────────────────────────────────────
// Protects the DeepSeek key from being drained by a single visitor.

const hits = new Map<string, number[]>();

export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return recent.length > max;
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd?.split(',')[0] || req.headers.get('x-real-ip') || 'local').trim();
}
