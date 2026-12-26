import catalogData from './data/catalog.json';
import usageData from './data/license-usage.json';
import type { Candidate } from './types';

/** How each activity appears on commercial licences Balady actually issued (aggregated, no personal data). */
export const LICENSE_USAGE = usageData as {
  source: string;
  licences: number;
  generated: string;
  codes: Record<string, { n: number; aliases?: string[]; type?: 'صحي' | 'مهني' }>;
};

export function licenseUsage(code: string) {
  return LICENSE_USAGE.codes[code];
}

interface CatalogEntry {
  activity_code: string;
  official_activity_name: string;
}

export const CATALOG = catalogData as {
  source_url: string;
  source_page_url: string;
  source_title: string;
  code_system: string;
  date_fetched: string;
  count: number;
  activities: CatalogEntry[];
};

const byCode = new Map(CATALOG.activities.map((a) => [a.activity_code, a.official_activity_name]));

export function activityName(code: string): string | undefined {
  return byCode.get(code.trim());
}

/**
 * Compact listing sent to the model: "code|name", plus how many issued licences use it and the names
 * Balady licences it under in practice. Stable across requests so DeepSeek can cache it.
 */
export const CATALOG_LINES = CATALOG.activities
  .map((a) => {
    const u = LICENSE_USAGE.codes[a.activity_code];
    if (!u) return `${a.activity_code}|${a.official_activity_name}`;
    const aka = u.aliases?.length ? ` {يُرخّص أيضاً باسم: ${u.aliases.join('؛ ')}}` : '';
    return `${a.activity_code}|${a.official_activity_name} [رخص: ${u.n}]${aka}`;
  })
  .join('\n');

// ── Local search (used only when the AI is unavailable) ─────────────────────

export function normalizeArabic(text: string): string {
  return text
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const STOPWORDS = new Set(
  'ابغى ابغي ابي ودي نبغى نبغي ابغا اسوي نسوي افتح نفتح محل مشروع شركه منشاه في من الى على عن مع او و ثم ايضا كذلك بشكل عام خاص خاصه عند العميل العملاء عن طريق يقدم نقدم يبيع نبيع بيع وايضا داخل خارج كل هذا هذه الذي التي انا احنا نحن متنقله متنقل طبيعيه طبيعي الالكتروني الكتروني الموقع موقع خدمه خدمات تغيير طريق الطريق مثل اجهزه قطع خاصه عالي'
    .split(' ')
    .map(normalizeArabic),
);

// Everyday words → the wording Balady uses.
const SYNONYMS: Record<string, string[]> = {
  كفر: ['اطارات'], كفرات: ['اطارات'], بنشر: ['اطارات', 'البنشر'],
  جوال: ['الهواتف', 'المحموله'], جوالات: ['الهواتف', 'المحموله'],
  لابتوب: ['الحواسيب'], لابتوبات: ['الحواسيب'], كمبيوتر: ['الحواسيب'], pc: ['الحواسيب'],
  كوفي: ['الكوفي'], كافيه: ['الكوفي'], كافي: ['الكوفي'], قهوه: ['البن'],
  حلاق: ['الصالونات'], حلاقه: ['الصالونات'], ورشه: ['اصلاح'], زيت: ['الزيوت'],
  محرك: ['ميكانيكا', 'السيارات'], المحرك: ['ميكانيكا', 'السيارات'], اعطال: ['اصلاح'],
  برجر: ['الوجبات'], كبسه: ['المطاعم'], مطعم: ['المطاعم'],
  عصير: ['العصائر'], عصاير: ['العصائر'], مغسله: ['غسيل'], سياره: ['السيارات'],
  كيك: ['الحلويات'], توصيل: ['التوصيل'], تطبيق: ['المنصات', 'الالكترونيه'],
};

function stem(token: string): string {
  return token.replace(/^(وال|بال|كال|فال|لل|ال)/, '');
}

function tokens(text: string): string[] {
  return normalizeArabic(text)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

const indexed = CATALOG.activities.map((a) => ({
  ...a,
  stems: [...new Set(tokens(a.official_activity_name).map(stem))].filter((s) => s.length >= 3),
}));

const docFreq = new Map<string, number>();
for (const a of indexed) for (const s of a.stems) docFreq.set(s, (docFreq.get(s) ?? 0) + 1);

export function searchCatalog(query: string, limit = 8): Candidate[] {
  const q = new Set<string>();
  for (const t of tokens(query)) {
    q.add(stem(t));
    if (Object.hasOwn(SYNONYMS, t)) {
      for (const syn of SYNONYMS[t]) q.add(stem(normalizeArabic(syn)));
    }
  }
  const queryStems = [...q].filter((s) => s.length >= 3);
  if (queryStems.length === 0) return [];

  const scored = indexed
    .map((a) => {
      let score = 0;
      for (const qs of queryStems) {
        for (const s of a.stems) {
          if (s === qs || (qs.length >= 4 && (s.startsWith(qs) || qs.startsWith(s)))) {
            score += Math.log(CATALOG.activities.length / (docFreq.get(s) ?? 1));
            break;
          }
        }
      }
      // Activities that real businesses are licensed under rank above rarely used ones.
      const used = LICENSE_USAGE.codes[a.activity_code]?.n ?? 0;
      return { a, score: (score / Math.sqrt(a.stems.length || 1)) * (1 + Math.log10(1 + used) / 2) };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, limit);

  return scored.map(({ a }) => ({ activity_code: a.activity_code, activity_name: a.official_activity_name }));
}
