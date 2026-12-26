// Rebuilds lib/data/license-usage.json from Balady's open commercial-licence data files.
// Usage: npm run build-license-usage -- "C:/path/to/folder/with/csv-and-xlsx-files"
//
// Reads every .csv / .xlsx in the folder. Recognised columns (Arabic headers as published):
//   ISIC name:        مسمى نشاط الايزك | نشاط الايزك
//   detailed name:    مسمى النشاط الفرعي | مسمى النشاط التفصيلي | النشاط التفصيلي | اسم النشاط الرئيسي
//   activity type:    نوع النشاط (نشاط صحي / نشاط مهني) — optional
// Only aggregated counts and activity names are kept; no personal data is stored.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import XLSX from 'xlsx';

const folder = process.argv[2];
if (!folder) {
  console.error('Pass the folder that contains the licence files.');
  process.exit(1);
}

const norm = (s) =>
  String(s ?? '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const catalog = JSON.parse(readFileSync(new URL('../lib/data/catalog.json', import.meta.url), 'utf8')).activities;
const codeByName = new Map(catalog.map((a) => [norm(a.official_activity_name), a.activity_code]));
const nameByCode = new Map(catalog.map((a) => [a.activity_code, a.official_activity_name]));

// Broad licence categories that say nothing about the specific activity.
const GENERIC = new Set(
  ['المحلات التجارية', 'المطابخ و المطاعم و ما في حكمها', 'الورش المهنية', 'الأنشطة الأخرى', 'المستودعات', 'الأنشطة التعليمية', 'الأنشطة الطبية', 'العربات المتجولة', 'محطات الوقود ( داخل النطاق العمراني )', 'الفنادق و الشقق الفندقية و المنتجعات و ما في حكمها', 'قصور الأفراح', 'مدن الملاهي و الترفيه', 'محلات التشليح', 'محلات تغيير الزيوت و الشحوم و غسيل السيارات', 'إصدار التراخيص بتأسيس أو تشغيل الصراف الألي'].map(norm),
);

const pick = (row, keys) => {
  for (const k of Object.keys(row)) if (keys.includes(k.trim())) return row[k];
  return '';
};

function readRows(file) {
  if (/\.csv$/i.test(file)) {
    return parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), { columns: true, skip_empty_lines: true, relax_column_count: true, trim: true });
  }
  const wb = XLSX.readFile(file);
  return wb.SheetNames.flatMap((s) => XLSX.utils.sheet_to_json(wb.Sheets[s], { defval: '' }));
}

const codes = {};
let total = 0;
let unmatched = 0;
for (const f of readdirSync(folder).filter((f) => /\.(csv|xlsx)$/i.test(f))) {
  const rows = readRows(path.join(folder, f));
  for (const r of rows) {
    const code = codeByName.get(norm(pick(r, ['مسمى نشاط الايزك', 'نشاط الايزك'])));
    if (!code) {
      unmatched++;
      continue;
    }
    total++;
    const c = (codes[code] ??= { n: 0, aliases: {}, health: 0, prof: 0 });
    c.n++;
    const detail = String(pick(r, ['مسمى النشاط الفرعي', 'مسمى النشاط التفصيلي', 'النشاط التفصيلي', 'اسم النشاط الرئيسي']) ?? '').replace(/\s+/g, ' ').trim();
    const nd = norm(detail);
    if (detail && nd !== norm(nameByCode.get(code)) && !GENERIC.has(nd)) c.aliases[detail] = (c.aliases[detail] || 0) + 1;
    const type = pick(r, ['نوع النشاط']);
    if (type === 'نشاط صحي') c.health++;
    else if (type === 'نشاط مهني') c.prof++;
  }
  console.log(`${f}: ${rows.length} rows`);
}

if (!total) throw new Error('No matching licences. Existing snapshot unchanged.');
const out = {};
for (const [code, c] of Object.entries(codes)) {
  const aliases = Object.entries(c.aliases).filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
  const typed = c.health + c.prof;
  out[code] = {
    n: c.n,
    ...(aliases.length ? { aliases } : {}),
    ...(typed >= 2 && c.health / typed >= 0.9 ? { type: 'صحي' } : typed >= 2 && c.prof / typed >= 0.9 ? { type: 'مهني' } : {}),
  };
}

writeFileSync(
  new URL('../lib/data/license-usage.json', import.meta.url),
  JSON.stringify({ source: 'بيانات الرخص التجارية الصادرة من منصة بلدي', licences: total, generated: new Date().toISOString().slice(0, 10), codes: out }),
);
console.log(`Saved usage for ${Object.keys(out).length} activities from ${total} licences (${unmatched} rows had an unknown activity name).`);
