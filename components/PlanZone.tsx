'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BALADY_FEE_CALCULATOR,
  CITIES,
  FEE_REGULATION_URL,
  HEALTH_CERTIFICATE_FEE,
  RATES,
  estimateFees,
  feeCategoryFor,
} from '@/lib/fees';
import { buildPlan, isCart, type PlanStep } from '@/lib/plan';
import type { AnalyzeResult } from '@/lib/types';
import MarketPulse from './MarketPulse';
import SourceLink from './SourceLink';

export const STORAGE_KEY = 'yusr_plan_v1';
const latinDigits = (value: string) => value.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15));

interface Saved {
  key: string;
  done: string[];
  city: string;
  area: string;
  workers: string;
}

const sar = (n: number) => `${Math.round(n).toLocaleString('en-US')} ريال`;
const sarRange = ([a, b]: [number, number]) => (Math.round(a) === Math.round(b) ? sar(a) : `${Math.round(a).toLocaleString('en-US')}–${sar(b)}`);

function load(): Saved | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

interface PlanProps {
  result: AnalyzeResult | null;
  persist: boolean;
  restoreProgress: boolean;
  onSave: () => void;
  hasSaved: boolean;
}

export default function PlanZone({ result, persist, restoreProgress, onSave, hasSaved }: PlanProps) {
  const show = Boolean(result && (result.status === 'matched' || (result.status === 'alternative_route' && result.path)));
  const productiveFamily = result?.status === 'alternative_route';
  const activities = result?.activities ?? [];

  // Plan identity: same activities → same saved progress.
  const planKey = productiveFamily ? 'productive-family' : activities.map((a) => a.activity_code).sort().join(',');

  const primary = activities[0];
  const fee = useMemo(() => (primary ? feeCategoryFor(primary.activity_code) : null), [primary]);
  const otherCategories = useMemo(() => activities.slice(1).map((a) => feeCategoryFor(a.activity_code).category), [activities]);
  const healthActivity = activities.some((a) => a.activity_type === 'صحي');
  const cart = fee ? isCart(fee.category) : false;
  const flat = fee ? Boolean(RATES[fee.category]?.licence?.flat) : false;

  const [cityId, setCityId] = useState('jeddah');
  const [area, setArea] = useState('');
  const [workers, setWorkers] = useState('1');
  const [done, setDone] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  // Read stored details only when the visitor explicitly reopens a plan.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    if (!show) return;
    const saved = restoreProgress ? load() : null;
    const data = saved?.key === planKey ? saved : null;
    setDone(Array.isArray(data?.done) ? data.done : []);
    setCityId(typeof data?.city === 'string' ? data.city : 'jeddah');
    setArea(typeof data?.area === 'string' ? data.area : '');
    setWorkers(typeof data?.workers === 'string' ? data.workers : '1');
    setReady(true);
  }, [show, planKey, restoreProgress]);

  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    if (!show || !persist || !ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: planKey, done, city: cityId, area, workers } satisfies Saved));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [show, persist, ready, planKey, done, cityId, area, workers]);

  const city = CITIES.find((c) => c.id === cityId) ?? CITIES[0];
  const areaNum = Number(area.replace(/[^\d.]/g, ''));
  const workersNum = Math.max(0, Math.min(200, Math.floor(Number(workers) || 0)));

  const estimate = useMemo(() => {
    if (!fee || productiveFamily) return null;
    if (!flat && !(areaNum > 0)) return null;
    return estimateFees({ category: fee.category, city, area: flat ? 0 : areaNum, workers: workersNum, healthActivity, otherCategories });
  }, [fee, productiveFamily, flat, areaNum, city, workersNum, healthActivity, otherCategories]);

  const steps: PlanStep[] = useMemo(
    () => (result ? buildPlan(result, { healthActivity, cart }) : []),
    [result, healthActivity, cart],
  );

  if (!show || !result) return null;

  const licenceLines = estimate?.supported ? estimate.lines.filter((l) => l.label !== 'الشهادات الصحية للعاملين') : [];
  const licenceAmount = licenceLines.reduce<[number, number]>((t, l) => [t[0] + l.amount[0], t[1] + l.amount[1]], [0, 0]);
  const healthAmount = HEALTH_CERTIFICATE_FEE * workersNum;

  const allIds = steps.flatMap((s) => [s.id, ...s.docs.map((_, i) => `${s.id}#${i}`)]);
  const doneSteps = steps.filter((s) => done.includes(s.id)).length;
  const toggle = (id: string) => setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  const feeChip = (s: PlanStep) => {
    if (!s.fee) return null;
    if (s.fee.kind === 'text') return <span className="fee-chip muted">{s.fee.text}</span>;
    if (s.fee.kind === 'health') return <span className="fee-chip">≈ {sar(healthAmount)} تقديري ({workersNum} × {HEALTH_CERTIFICATE_FEE})</span>;
    if (estimate?.supported) return <span className="fee-chip">≈ {sarRange(licenceAmount)} سنوياً — تقديري</span>;
    if (estimate && !estimate.supported) return <span className="fee-chip muted">احسبها في حاسبة بلدي</span>;
    return <span className="fee-chip muted">أدخل المساحة لتقدير الرسوم</span>;
  };

  const planText = () => {
    const lines = [`خطة الترخيص — يُسر`, ''];
    if (!productiveFamily) lines.push(`الأنشطة: ${activities.map((a) => `${a.activity_code} ${a.activity_name}`).join('، ')}`);
    if (estimate?.supported) {
      lines.push('', `تقدير الرسوم البلدية السنوية (تقديري فقط) — ${city.name}${flat ? '' : `، ${areaNum} م²`}:`);
      for (const l of estimate.lines) lines.push(`- ${l.label}: ${sarRange(l.amount)}${l.optional ? ' (عند الحاجة)' : ''}`);
      lines.push(`المجموع التقريبي: ${sarRange(estimate.total)}`, 'المبلغ النهائي تحدده منصة بلدي عند التقديم.');
    }
    lines.push('', 'الخطوات:');
    steps.forEach((s, i) => {
      lines.push(`${done.includes(s.id) ? '✓' : '○'} ${i + 1}. ${s.title} — ${s.authority}`, `   ${s.link}`);
      for (const d of s.docs) lines.push(`   - ${d}`);
    });
    return lines.join('\n');
  };

  const copyPlan = async () => {
    try {
      await navigator.clipboard.writeText(planText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <section className="plan-zone" id="plan" aria-labelledby="plan-title">
      <div className="plan-head">
        <div>
          <p className="section-index">{productiveFamily ? '01' : '02'} · من التحليل إلى التنفيذ</p>
          <h2 id="plan-title">خطة الترخيص</h2>
          <p>
            خطوات مرتبة بروابط الخدمات الرسمية ومستنداتها{productiveFamily ? '' : '، مع تقدير للرسوم البلدية'}. علّم ما أنجزته
            من الخطوات. يُسر لا يقدّم أي طلب نيابة عنك.
          </p>
          <div className="privacy-note no-print">
            {persist ? (
              <div role="status">{saveFailed ? 'تعذّر حفظ تقدّمك.' : 'الخطة محفوظة في هذا المتصفح. يمكنك مسحها من أسفل الصفحة.'}</div>
            ) : (
              <div>
                <p>الحفظ يشمل الوصف والإجابات والتقدّم وتقديرات الرسوم. يستطيع أي شخص يستخدم هذا المتصفح فتحها. لا تحفظها على جهاز مشترك.</p>
                <button type="button" className="policy-link" onClick={onSave}>
                  {hasSaved ? 'استبدال الخطة المحفوظة بهذه الخطة' : 'حفظ الخطة في هذا المتصفح'}
                </button>
              </div>
            )}
          </div>
          {result.path?.scope_note && <p className="plan-scope">{result.path.scope_note}</p>}
        </div>
        <div className="heading-actions no-print">
          <button type="button" className="ghost-button" onClick={() => void copyPlan()}>{copied ? 'نُسخت ✓' : 'نسخ الخطة'}</button>
          <button type="button" className="ghost-button" onClick={() => window.print()}>طباعة / PDF</button>
        </div>
      </div>

      {!productiveFamily && fee && (
        <div className="estimate-card">
          <div className="estimate-banner">
            <strong>تقدير فقط</strong>
            <span>
              محسوب من لائحة رسوم الخدمات البلدية. المبلغ النهائي تحدده منصة بلدي عند التقديم، ويتغير بحسب الموقع ومساحة كل نشاط ومدة
              الترخيص.
            </span>
          </div>

          <div className="estimate-inputs no-print">
            <label htmlFor="plan-city">
              <span>المدينة</span>
              <select id="plan-city" value={cityId} onChange={(e) => setCityId(e.target.value)}>
                {CITIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            {!flat && (
              <label htmlFor="plan-area">
                <span>مساحة المحل (م²)</span>
                <input
                  id="plan-area"
                  inputMode="decimal"
                  value={area}
                  onChange={(e) => {
                    const value = latinDigits(e.target.value).replace('٫', '.');
                    if (/^\d*\.?\d*$/.test(value) && value.length <= 7) setArea(value);
                  }}
                  placeholder="مثال: 60"
                />
              </label>
            )}
            {healthActivity && (
              <label htmlFor="plan-workers">
                <span>عدد العاملين</span>
                <input
                  id="plan-workers"
                  inputMode="numeric"
                  value={workers}
                  onChange={(e) => {
                    const value = latinDigits(e.target.value);
                    if (/^\d{0,3}$/.test(value) && Number(value) <= 200) setWorkers(value);
                  }}
                />
              </label>
            )}
          </div>

          <p className="estimate-category">
            فئة الرسوم: <b>{RATES[fee.category]?.label ?? fee.category}</b>
            {fee.source === 'licences' ? ' — كما صدرت بها الرخص الفعلية لهذا النشاط' : ' — مفترضة من رمز النشاط، تحقق منها'}
            {' · '}
            {Array.isArray(city.cls) ? `تصنيف البلدية: ${city.cls[0]}–${city.cls[1]} (تقدير بمدى)` : `تصنيف البلدية: ${city.cls}`}
          </p>

          {!estimate && <p className="estimate-empty">أدخل مساحة المحل لعرض التقدير.</p>}

          {estimate && !estimate.supported && (
            <p className="estimate-empty">
              {estimate.reason} <SourceLink href={BALADY_FEE_CALCULATOR} subtle>حاسبة بلدي</SourceLink>
            </p>
          )}

          {estimate?.supported && (
            <>
              <table className="estimate-table">
                <tbody>
                  {estimate.lines.map((l) => (
                    <tr key={l.label}>
                      <th scope="row">
                        {l.label}
                        {l.optional && <small> (عند الحاجة)</small>}
                        <span>{l.detail}</span>
                      </th>
                      <td>{sarRange(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">المجموع التقريبي سنوياً</th>
                    <td>≈ {sarRange(estimate.total)}</td>
                  </tr>
                </tfoot>
              </table>
              {estimate.notes.map((n) => (
                <p className="estimate-note" key={n}>{n}</p>
              ))}
              <p className="estimate-note">
                غير مشمول: رسوم السجل التجاري والغرفة التجارية، الإيجار، اللوحة الإعلانية، رسوم الجهات الأخرى، ورسم النظافة إذا لم يوجد
                عقد نظافة إلكتروني.
              </p>
            </>
          )}

          <div className="estimate-sources">
            <SourceLink href={FEE_REGULATION_URL} subtle>لائحة رسوم الخدمات البلدية</SourceLink>
            <SourceLink href={BALADY_FEE_CALCULATOR} subtle>حاسبة الرسوم الرسمية في بلدي</SourceLink>
          </div>
        </div>
      )}

      {!productiveFamily && activities.length > 0 && <MarketPulse activities={activities} region={city.region} cityName={city.name} />}

      <div className="plan-progress" aria-label="التقدم">
        <div><span style={{ width: `${steps.length ? (doneSteps / steps.length) * 100 : 0}%` }} /></div>
        <p>أنجزت {doneSteps} من {steps.length} خطوات</p>
      </div>

      <ol className="plan-steps">
        {steps.map((s, i) => {
          const stepDone = done.includes(s.id);
          return (
            <li key={s.id} className={stepDone ? 'done' : undefined}>
              <label className="step-check">
                <input type="checkbox" checked={stepDone} onChange={() => toggle(s.id)} />
                <span aria-hidden="true">{stepDone ? '✓' : i + 1}</span>
                <span className="sr-only">تم إنجاز الخطوة</span>
              </label>
              <div className="plan-step-body">
                <div className="plan-step-head">
                  <h3>{s.title}</h3>
                  <span>{s.authority}</span>
                </div>
                {s.note && <p>{s.note}</p>}
                {s.docs.length > 0 && (
                  <ul className="plan-docs">
                    {s.docs.map((d, j) => {
                      const id = `${s.id}#${j}`;
                      const checked = done.includes(id);
                      return (
                        <li key={id}>
                          <label className={checked ? 'checked' : undefined}>
                            <input type="checkbox" checked={checked} onChange={() => toggle(id)} />
                            <span aria-hidden="true">{checked ? '✓' : ''}</span>
                            {d}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="plan-step-foot">
                  {feeChip(s)}
                  <SourceLink href={s.link} subtle>افتح الخدمة الرسمية</SourceLink>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {done.some((d) => allIds.includes(d)) && (
        <button type="button" className="ghost-button no-print" onClick={() => setDone([])}>
          مسح التقدم
        </button>
      )}
    </section>
  );
}
