// Builds lib/data/market.json (نبض السوق) from Balady's quarterly commercial-licence open data.
// Usage: npm run build-market -- "C:/path/to/folder"
//
// Reads every .csv / .xlsx in the folder that has the columns:
//   الامانة / الأمانة, تاريخ اصدار الرخصة ميلادي, نشاط الايزك / مسمى نشاط الايزك
// and counts issued licences per activity, region (الأمانة) and month. Only aggregated counts are stored.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import XLSX from 'xlsx';

const folder = process.argv[2];
if (!folder) {
  console.error('Pass the folder that contains the quarterly licence files.');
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

const pick = (row, keys) => {
  for (const k of Object.keys(row)) if (keys.includes(k.trim())) return row[k];
  return '';
};

/** Accepts "2025-04-17", "4/17/25" or an Excel serial number; returns "YYYY-MM". */
function month(v) {
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return d.toISOString().slice(0, 7);
  }
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, '0')}`;
  return null;
}

function readRows(file) {
  if (/\.csv$/i.test(file)) {
    return parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), { columns: true, skip_empty_lines: true, relax_column_count: true, trim: true });
  }
  const wb = XLSX.readFile(file);
  return wb.SheetNames.flatMap((s) => XLSX.utils.sheet_to_json(wb.Sheets[s], { defval: '' }));
}

const counts = new Map(); // `${region}|${code}|${month}` → n
const regionSet = new Set();
const monthSet = new Set();
let used = 0;
const seenFiles = [];

for (const f of readdirSync(folder).filter((f) => /\.(csv|xlsx)$/i.test(f))) {
  const rows = readRows(path.join(folder, f));
  if (!rows.length || !pick(rows[0], ['الامانة', 'الأمانة']) || !pick(rows[0], ['تاريخ اصدار الرخصة ميلادي'])) continue;
  // Skip a file whose rows duplicate one already read (e.g. the same quarter as CSV and XLSX).
  // Dates may be stored differently between CSV and XLSX, so compare row count + text columns only.
  const signature = rows
    .slice(0, 5)
    .map((r) => `${pick(r, ['الامانة', 'الأمانة'])}|${pick(r, ['نشاط الايزك', 'مسمى نشاط الايزك'])}`)
    .join(';') + `#${rows.length}`;
  if (seenFiles.includes(signature)) {
    console.log(`${f}: duplicate of an earlier file, skipped`);
    continue;
  }
  seenFiles.push(signature);
  let n = 0;
  for (const r of rows) {
    const region = String(pick(r, ['الامانة', 'الأمانة'])).trim();
    const code = codeByName.get(norm(pick(r, ['نشاط الايزك', 'مسمى نشاط الايزك'])));
    const m = month(pick(r, ['تاريخ اصدار الرخصة ميلادي']));
    if (!region || !code || !m) continue;
    regionSet.add(region);
    monthSet.add(m);
    const key = `${region}|${code}|${m}`;
    counts.set(key, (counts.get(key) || 0) + 1);
    n++;
  }
  used += n;
  console.log(`${f}: ${n} licences counted`);
}

const months = [...monthSet].sort();
if (!used || months.length < 2) throw new Error('Insufficient market data. Existing snapshot unchanged.');
const regions = [...regionSet].sort((a, b) => a.localeCompare(b, 'ar'));
const codes = {};
for (const [key, n] of counts) {
  const [region, code, m] = key.split('|');
  const byRegion = (codes[code] ??= {});
  const series = (byRegion[regions.indexOf(region)] ??= new Array(months.length).fill(0));
  series[months.indexOf(m)] += n;
}

writeFileSync(
  new URL('../lib/data/market.json', import.meta.url),
  JSON.stringify({
    source: 'بيانات الرخص التجارية الصادرة — منصة بلدي (بيانات مفتوحة)',
    generated: new Date().toISOString().slice(0, 10),
    licences: used,
    months,
    regions,
    codes,
  }),
);
console.log(`Saved ${used} licences, ${Object.keys(codes).length} activities, ${regions.length} regions, months ${months.join(', ')}.`);
