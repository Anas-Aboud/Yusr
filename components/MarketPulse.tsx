'use client';

import { useEffect, useState } from 'react';
import type { MarketResult, MarketStats } from '@/lib/market';
import type { Activity } from '@/lib/types';

const MONTHS: Record<string, string> = {
  '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل', '05': 'مايو', '06': 'يونيو',
  '07': 'يوليو', '08': 'أغسطس', '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
};

const pct = (x: number) => `${(x * 100).toLocaleString('en-US', { maximumFractionDigits: x < 0.01 ? 2 : 1 })}%`;
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;
const short = (region: string) => region.replace(/^أمانة\s+/, '');

/** Plain-language reading of the numbers. Deliberately hedged: these are indicators, not a feasibility study. */
function readings(s: MarketStats): string[] {
  const out: string[] = [];
  const where = s.scope === 'region' ? short(s.scopeName) : 'المملكة';
  if (s.total === 0) return [`لم تصدر رخص لهذا النشاط في ${where} خلال الفترة المتاحة.`];
  if (s.growth === null) {
    if (s.first === 0 && s.last > 0) out.push('ظهر هذا النشاط في الربع الأخير فقط ضمن البيانات المتاحة.');
  }
  else if (s.marketGrowth !== null) {
    const diff = s.growth - s.marketGrowth;
    if (diff > 0.15) out.push(`يُرخَّص بوتيرة أسرع من سوق ${where} عموماً.`);
    else if (diff < -0.15) out.push(`نموه أبطأ من نمو كل الرخص في ${where}.`);
    else out.push(`نموه قريب من وتيرة السوق في ${where}.`);
  }
  if (s.scope === 'region' && s.nationalShare > 0) {
    const ratio = s.share / s.nationalShare;
    if (ratio > 1.25) out.push(`منتشر في ${where} أكثر من المعدل الوطني — المنافسة غالباً أعلى.`);
    else if (ratio < 0.8) out.push(`أقل انتشاراً في ${where} من المعدل الوطني — قد تكون فرصة، تأكد من وجود الطلب.`);
    else out.push('انتشاره قريب من المعدل الوطني.');
  }
  if (s.total < 20) out.push('عدد الرخص قليل، فالنسب هنا أقل دقة.');
  return out;
}

function MonthBars({ s, firstLabel, lastLabel }: { s: MarketStats; firstLabel: string; lastLabel: string }) {
  const max = Math.max(1, ...s.months.map((m) => m.count));
  const peak = s.months.reduce((best, m, i) => (m.count > s.months[best].count ? i : best), 0);
  // Insert a visible gap where months are missing (e.g. the third quarter is not published).
  const items: ({ kind: 'bar'; i: number } | { kind: 'gap' })[] = [];
  s.months.forEach((m, i) => {
    if (i > 0) {
      const prev = Number(s.months[i - 1].month.slice(5));
      const cur = Number(m.month.slice(5));
      if (cur - prev > 1) items.push({ kind: 'gap' });
    }
    items.push({ kind: 'bar', i });
  });
  return (
    <figure className="pulse-chart">
      <div className="pulse-bars" aria-hidden="true">
        {items.map((it, k) =>
          it.kind === 'gap' ? (
            <div className="pulse-gap" key={`g${k}`}><span>لا تتوفر بيانات</span></div>
          ) : (
            <div className="pulse-col" key={s.months[it.i].month} title={`${MONTHS[s.months[it.i].month.slice(5)]}: ${s.months[it.i].count} رخصة`}>
              <span className="pulse-value">{it.i === peak && s.months[it.i].count > 0 ? s.months[it.i].count : ''}</span>
              <span className="pulse-bar" style={{ height: `${(s.months[it.i].count / max) * 100}%` }} />
              <span className="pulse-month">{MONTHS[s.months[it.i].month.slice(5)]}</span>
            </div>
          ),
        )}
      </div>
      <figcaption>رخص هذا النشاط شهرياً — {firstLabel} و{lastLabel} (مرّر على العمود لرؤية العدد)</figcaption>
      <table className="sr-only">
        <caption>عدد الرخص شهرياً</caption>
        <tbody>
          {s.months.map((m) => (
            <tr key={m.month}><th scope="row">{MONTHS[m.month.slice(5)]} {m.month.slice(0, 4)}</th><td>{m.count}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export default function MarketPulse({ activities, region, cityName }: { activities: Activity[]; region?: string; cityName: string }) {
  const [loaded, setLoaded] = useState<{ query: string; data: MarketResult } | null>(null);
  const [error, setError] = useState(false);
  const codes = activities.map((a) => a.activity_code).join(',');
  const query = new URLSearchParams({ codes, ...(region ? { region } : {}) }).toString();
  const data = loaded?.query === query ? loaded.data : null;

  useEffect(() => {
    if (!codes) return;
    let cancelled = false;
    setError(false);
    fetch(`/api/market?${query}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: MarketResult) => !cancelled && setLoaded({ query, data: d }))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [codes, query]);

  if (!codes) return null;
  if (error) return <div className="pulse-card"><p className="estimate-note">تعذر تحميل بيانات السوق الآن.</p></div>;
  if (!data) return <div className="pulse-card"><p className="estimate-note">جارٍ تحميل نبض السوق…</p></div>;

  const primary = activities[0];
  const s = data.stats[primary.activity_code];
  const others = activities.slice(1).filter((a) => data.stats[a.activity_code]);
  const where = s.scope === 'region' ? short(s.scopeName) : 'المملكة';

  return (
    <section className="pulse-card" aria-labelledby="pulse-title">
      <div className="pulse-head">
        <div>
          <h3 id="pulse-title">نبض السوق</h3>
          <p>
            كم رخصة أصدرتها بلدي لنشاطك في {where}
            {s.scope === 'national' && cityName !== 'محافظة أو قرية أخرى' ? ` (لا تتوفر بيانات منفصلة لـ${cityName})` : ''}، من
            البيانات المفتوحة للرخص الصادرة.
          </p>
        </div>
        <span className="pulse-badge">مؤشر للاسترشاد</span>
      </div>

      <p className="pulse-activity">{primary.activity_name}</p>

      <div className="pulse-tiles">
        <div>
          <span>رخص صدرت</span>
          <strong>{s.total.toLocaleString('en-US')}</strong>
          <small>{data.periods.first}: {s.first.toLocaleString('en-US')} · {data.periods.last}: {s.last.toLocaleString('en-US')}</small>
        </div>
        <div>
          <span>ترتيبه بين الأنشطة</span>
          <strong dir="ltr">{s.rank ? `#${s.rank}` : '—'}</strong>
          <small>من {s.activities.toLocaleString('en-US')} نشاطاً صدرت لها رخص في {where}</small>
        </div>
        <div>
          <span>النمو بين الربعين</span>
          <strong dir="ltr">{s.growth !== null ? signed(s.growth) : s.first === 0 && s.last > 0 ? 'جديد' : '—'}</strong>
          <small>{s.marketGrowth === null ? '' : <>مقابل <bdi dir="ltr">{signed(s.marketGrowth)}</bdi> لكل رخص {where}</>}</small>
        </div>
        <div>
          <span>حصته من رخص {where}</span>
          <strong dir="ltr">{pct(s.share)}</strong>
          <small>{s.scope === 'region' ? <>المعدل الوطني <bdi dir="ltr">{pct(s.nationalShare)}</bdi></> : 'على مستوى المملكة'}</small>
        </div>
      </div>

      <ul className="pulse-readings">
        {readings(s).map((r) => <li key={r}>{r}</li>)}
      </ul>

      <MonthBars s={s} firstLabel={data.periods.first} lastLabel={data.periods.last} />

      {others.length > 0 && (
        <div className="pulse-others">
          <span>أنشطتك الأخرى في {where}:</span>
          <ul>
            {others.map((a) => {
              const o = data.stats[a.activity_code];
              return (
                <li key={a.activity_code}>
                  <b>{a.activity_name}</b>
                  <span>
                    {o.total.toLocaleString('en-US')} رخصة{o.rank ? ` · #${o.rank}` : ''}
                    {o.growth !== null ? <> · <bdi dir="ltr">{signed(o.growth)}</bdi></> : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="estimate-note">
        المصدر: {data.source} ({data.periods.first} و{data.periods.last}؛ الربع الثالث غير منشور ضمن الملفات المتاحة). الأرقام لرخص صادرة وقد
        تشمل التجديدات، وتغطي نطاق الأمانة كاملاً لا الحي. مؤشر للاسترشاد وليس دراسة جدوى.
      </p>
    </section>
  );
}
