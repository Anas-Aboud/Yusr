// نبض السوق — how often Balady licensed an activity, by region and month, from the quarterly open data.
// These are issued licences (they may include renewals), not a count of active businesses or a feasibility study.
import 'server-only';
import marketData from './data/market.json';

const DATA = marketData as {
  source: string;
  generated: string;
  licences: number;
  months: string[];
  regions: string[];
  codes: Record<string, Record<string, number[]>>;
};

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const zeros = () => new Array(DATA.months.length).fill(0) as number[];

// Month indexes per quarter, e.g. { '2025-Q2': [0,1,2], '2025-Q4': [3,4,5] }.
const QUARTERS: { id: string; label: string; idx: number[] }[] = [];
for (const [i, m] of DATA.months.entries()) {
  const [y, mm] = m.split('-').map(Number);
  const q = Math.ceil(mm / 3);
  const id = `${y}-Q${q}`;
  let entry = QUARTERS.find((x) => x.id === id);
  if (!entry) {
    entry = { id, label: `الربع ${['الأول', 'الثاني', 'الثالث', 'الرابع'][q - 1]} ${y}`, idx: [] };
    QUARTERS.push(entry);
  }
  entry.idx.push(i);
}
const FIRST = QUARTERS[0];
const LAST = QUARTERS[QUARTERS.length - 1];

// Pre-computed totals and per-region rankings.
const regionTotals = DATA.regions.map(() => zeros());
const nationalByCode = new Map<string, number[]>();
for (const [code, byRegion] of Object.entries(DATA.codes)) {
  const nat = zeros();
  for (const [r, series] of Object.entries(byRegion)) {
    series.forEach((v, i) => {
      regionTotals[Number(r)][i] += v;
      nat[i] += v;
    });
  }
  nationalByCode.set(code, nat);
}
const nationalTotal = zeros();
regionTotals.forEach((s) => s.forEach((v, i) => (nationalTotal[i] += v)));

const rankings = DATA.regions.map((_, r) =>
  Object.entries(DATA.codes)
    .map(([code, byRegion]) => [code, sum(byRegion[r] ?? [])] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([code]) => code),
);
const nationalRanking = [...nationalByCode.entries()].sort((a, b) => sum(b[1]) - sum(a[1])).map(([code]) => code);

const MIN_FOR_GROWTH = 5;
const pick = (series: number[], idx: number[]) => idx.reduce((t, i) => t + series[i], 0);
const growth = (series: number[]) => {
  const a = pick(series, FIRST.idx);
  const b = pick(series, LAST.idx);
  // A percentage on a handful of licences is noise; below 5 in the first quarter, report no growth figure.
  return a >= MIN_FOR_GROWTH ? (b - a) / a : null;
};

export interface MarketStats {
  scope: 'region' | 'national';
  scopeName: string;
  months: { month: string; count: number }[];
  first: number;
  last: number;
  total: number;
  share: number; // of all licences in scope
  rank: number | null; // among activities licensed in scope
  activities: number; // number of activities licensed in scope
  growth: number | null; // activity, first → last quarter
  marketGrowth: number | null; // all licences in scope
  nationalShare: number;
}

export interface MarketResult {
  periods: { first: string; last: string; months: string[] };
  source: string;
  stats: Record<string, MarketStats>;
}

export function marketFor(codes: string[], region?: string): MarketResult {
  const r = region ? DATA.regions.indexOf(region) : -1;
  const stats: Record<string, MarketStats> = {};
  for (const code of codes.slice(0, 6)) {
    const national = nationalByCode.get(code) ?? zeros();
    const nationalShare = sum(nationalTotal) ? sum(national) / sum(nationalTotal) : 0;
    const series = r >= 0 ? (DATA.codes[code]?.[r] ?? zeros()) : national;
    const totalSeries = r >= 0 ? regionTotals[r] : nationalTotal;
    const ranking = r >= 0 ? rankings[r] : nationalRanking;
    const pos = ranking.indexOf(code);
    stats[code] = {
      scope: r >= 0 ? 'region' : 'national',
      scopeName: r >= 0 ? DATA.regions[r] : 'المملكة',
      months: DATA.months.map((month, i) => ({ month, count: series[i] })),
      first: pick(series, FIRST.idx),
      last: pick(series, LAST.idx),
      total: sum(series),
      share: sum(totalSeries) ? sum(series) / sum(totalSeries) : 0,
      rank: pos >= 0 ? pos + 1 : null,
      activities: ranking.length,
      growth: growth(series),
      marketGrowth: growth(totalSeries),
      nationalShare,
    };
  }
  return {
    periods: { first: FIRST.label, last: LAST.label, months: DATA.months },
    source: DATA.source,
    stats,
  };
}
