// Refreshes lib/data/catalog.json from Balady's public activity list.
// Usage: npm run update-catalog
import { writeFile } from 'node:fs/promises';

const SOURCE = 'https://apps.balady.gov.sa/LicenseStandard/Default/GetISICActivities';

const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`Balady returned ${res.status}`);
const { data } = await res.json();
if (!Array.isArray(data) || data.length < 1000) throw new Error('Unexpected response shape; catalog not updated.');

const byCode = new Map();
for (const a of data) {
  const code = String(a.id ?? '').trim();
  const name = String(a.name ?? '').replace(/\s+/g, ' ').trim();
  if (code && name && !byCode.has(code)) byCode.set(code, name);
}

if (byCode.size < 1000) throw new Error('Too few distinct activities. Existing catalog unchanged.');
const out = {
  source_url: SOURCE,
  source_page_url: 'https://apps.balady.gov.sa/LicenseStandard/',
  source_title: 'الأنشطة التجارية والاشتراطات البلدية — بلدي',
  code_system: 'ISIC4/بلدي',
  date_fetched: new Date().toISOString().slice(0, 10),
  count: byCode.size,
  activities: [...byCode].map(([activity_code, official_activity_name]) => ({ activity_code, official_activity_name })),
};

await writeFile(new URL('../lib/data/catalog.json', import.meta.url), JSON.stringify(out));
console.log(`Saved ${out.count} activities.`);
