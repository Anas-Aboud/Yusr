'use client';

import { useEffect, useState } from 'react';
import type { AnalyzeResult, Answers, Question } from '@/lib/types';
import PlanZone, { STORAGE_KEY } from './PlanZone';
import SourceLink from './SourceLink';

const MAX_DESCRIPTION = 1200;
const NOT_SURE = 'not_sure';
const LAST_KEY = 'yusr_last_result_v1';
const MAX_QUESTIONS = 4;
const BALADY_SEARCH = 'https://apps.balady.gov.sa/LicenseStandard/';
const BALADY_HEALTH = 'https://www.balady.gov.sa/services/10592';

const EXAMPLES = [
  { label: 'ورشة متنقلة', text: 'أبغى أسوي ورشة متنقلة لتغيير زيت المحرك والسيور، وإصلاح أعطال المحرك، ومساعدة الطريق مثل تغيير الكفر عند الانفجار.' },
  { label: 'مطعم وعصائر', text: 'أبغى أفتح مطعم يبيع برجر وكبسة ومقالي، ويقدم عصائر طبيعية.' },
  { label: 'كوفي ومحاصيل', text: 'أبغى أفتح كافيه، وأبيع محاصيل قهوة خاصة داخل المحل وعن طريق الموقع الإلكتروني.' },
  { label: 'كمبيوتر وصيانة', text: 'محل يبيع قطع PC ويقدم أيضاً صيانة أجهزة الكمبيوتر واللابتوبات.' },
  { label: 'صالون ومنزلي', text: 'أبغى أفتح محل حلاقة، ونقدم أيضاً خدمة الحلاقة في منزل العميل.' },
];

type FeedbackState = 'idle' | 'saving' | 'correct' | 'incorrect' | 'failed';

function hasAnswer(v: Answers[string] | undefined) {
  return Array.isArray(v) ? v.length > 0 : Boolean(v);
}

function answerLabel(q: Question, v: Answers[string] | undefined) {
  const values = Array.isArray(v) ? v : v ? [v] : [];
  return values.map((x) => q.options.find((o) => o.value === x)?.label ?? x).join('، ');
}

function scrollToId(id: string) {
  window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
}

export default function Yusr({ catalogCount, recordCount }: { catalogCount: number; recordCount: number }) {
  const [description, setDescription] = useState('');
  const [answers, setAnswers] = useState<Answers>({});
  const [asked, setAsked] = useState<Question[]>([]);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState>('idle');
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correction, setCorrection] = useState('');
  const [sameAgain, setSameAgain] = useState(false);
  const [clearMessage, setClearMessage] = useState('');
  const [planVersion, setPlanVersion] = useState(0);
  const [hasSaved, setHasSaved] = useState(false);
  const [savedResult, setSavedResult] = useState<AnalyzeResult | null>(null);
  const [restoreProgress, setRestoreProgress] = useState(false);

  // Do not put a previous visitor's plan on screen automatically.
  useEffect(() => {
    try { setHasSaved(Boolean(window.localStorage.getItem(LAST_KEY))); } catch {}
  }, []);

  const restore = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(LAST_KEY) || 'null');
      if (!['matched', 'alternative_route'].includes(saved?.result?.status) ||
          !Array.isArray(saved.result.activities) || typeof saved.description !== 'string') {
        throw new Error('Invalid plan');
      }
      reset(saved.description);
      setAsked(Array.isArray(saved.asked) ? saved.asked : []);
      setAnswers(saved.answers && typeof saved.answers === 'object' ? saved.answers : {});
      setResult(saved.result);
      setSavedResult(saved.result);
      setRestoreProgress(true);
      scrollToId('result');
    } catch {
      setError('تعذّر فتح الخطة المحفوظة.');
    }
  };

  const savePlan = () => {
    if (!result || (result.status !== 'matched' && result.status !== 'alternative_route')) return;
    try {
      window.localStorage.setItem(LAST_KEY, JSON.stringify({ description, result, asked, answers }));
      setSavedResult(result);
      setHasSaved(true);
      setClearMessage('');
    } catch {
      setClearMessage('تعذّر حفظ الخطة في المتصفح.');
    }
  };

  const run = async (
    nextAnswers: Answers,
    nextAsked: Question[],
    retryReason?: string,
    questionTotal?: number,
    rejected?: { codes: string[]; note?: string },
    catalogOnly = false,
  ) => {
    setLoading(true);
    setClearMessage('');
    setError('');
    setFeedback('idle');
    setPicked([]);
    setSameAgain(false);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          description,
          catalog_only: catalogOnly,
          answers: nextAnswers,
          asked_questions: nextAsked,
          question_total: questionTotal,
          retry_reason: retryReason,
          rejected,
        }),
      });
      const data: AnalyzeResult = await res.json();
      if (!res.ok) throw new Error((data as unknown as { error?: string }).error || 'تعذر تحليل المشروع.');
      if (rejected && data.status === 'matched') {
        const key = (codes: string[]) => [...codes].sort().join(',');
        setSameAgain(key(data.activities.map((a) => a.activity_code)) === key(rejected.codes));
      }
      setRestoreProgress(false);
      setResult(data);
      setCorrectionOpen(false);
      setCorrection('');
      scrollToId('result');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تحليل المشروع. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  };

  const reset = (text = description) => {
    setDescription(text);
    setAnswers({});
    setAsked([]);
    setResult(null);
    setError('');
    setFeedback('idle');
    setPicked([]);
    setCorrectionOpen(false);
    setCorrection('');
    setSameAgain(false);
    setSavedResult(null);
    setRestoreProgress(false);
    setPlanVersion(version => version + 1);
  };

  const clearSavedPlan = () => {
    reset('');
    try {
      window.localStorage.removeItem(LAST_KEY);
      window.localStorage.removeItem(STORAGE_KEY);
      setHasSaved(false);
      setClearMessage('مُسحت بيانات يُسر المحفوظة في هذا المتصفح.');
    } catch {
      setClearMessage('تعذّر الوصول إلى التخزين. امسح بيانات الموقع من إعدادات المتصفح.');
    }
  };

  const start = (catalogOnly: boolean) => {
    if (description.trim().length < 8 || description.length > MAX_DESCRIPTION || loading) return;
    setAnswers({});
    setAsked([]);
    setResult(null);
    void run({}, [], undefined, undefined, undefined, catalogOnly);
  };

  const currentQuestion = result?.status === 'needs_clarification' ? result.questions[0] : undefined;
  const currentAnswered = currentQuestion ? hasAnswer(answers[currentQuestion.id]) : false;

  const onContinue = () => {
    if (!currentQuestion || !currentAnswered || loading) return;
    const nextAsked = asked.some((q) => q.id === currentQuestion.id) ? asked : [...asked, currentQuestion];
    setAsked(nextAsked);
    run(answers, nextAsked, undefined, result?.question_total);
  };

  const onBack = () => {
    if (asked.length === 0 || loading) return;
    const nextAsked = asked.slice(0, -1);
    const removed = asked[asked.length - 1];
    const nextAnswers = { ...answers };
    if (currentQuestion) delete nextAnswers[currentQuestion.id];
    setAsked(nextAsked);
    setAnswers(nextAnswers);
    setResult({
      ...(result as AnalyzeResult),
      status: 'needs_clarification',
      questions: [removed],
      question_number: nextAsked.length + 1,
      activities: [],
      warnings: [],
    });
  };

  const choose = (q: Question, value: string) => {
    setAnswers((prev) => {
      if (q.type !== 'multi_select') return { ...prev, [q.id]: value };
      // "Not sure" can't be combined with other answers.
      if (value === NOT_SURE) return { ...prev, [q.id]: prev[q.id]?.includes(NOT_SURE) ? [] : [NOT_SURE] };
      const list = (Array.isArray(prev[q.id]) ? (prev[q.id] as string[]) : []).filter((x) => x !== NOT_SURE);
      return { ...prev, [q.id]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] };
    });
  };

  const toggleChoice = (code: string) =>
    setPicked((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));

  const confirmChoices = async () => {
    if (!result || result.status !== 'needs_choice' || loading) return;
    if (picked.length === 0 && result.activities.length === 0) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          description,
          answers,
          asked_questions: asked,
          confirm: {
            choices: result.choices,
            selected: picked,
            certain: result.activities.map((a) => ({ activity_code: a.activity_code, reason: a.reason })),
            detected_components: result.detected_components,
            warnings: result.warnings,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر اعتماد الاختيار.');
      setRestoreProgress(false);
      setResult(data);
      setPicked([]);
      scrollToId('result');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر اعتماد الاختيار.');
    } finally {
      setLoading(false);
    }
  };

  const sendFeedback = async (verdict: 'correct' | 'incorrect') => {
    if (!result || feedback === 'saving') return;
    setFeedback('saving');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ verdict }),
      });
      if (!res.ok) throw new Error();
      setFeedback(verdict);
      if (verdict === 'incorrect') setCorrectionOpen(true);
    } catch {
      setFeedback('failed');
    }
  };

  const reanalyze = () => {
    if (!result || loading) return;
    void run(answers, asked, undefined, result.question_total, {
      codes: result.activities.map((a) => a.activity_code),
      note: correction.trim() || undefined,
    });
  };

  const copyCodes = async () => {
    if (!result) return;
    const text = result.activities.map((a) => `${a.activity_code} — ${a.activity_name}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const sourceLabel =
    result?.source === 'confirmation' ? 'تأكيد الاختيارات' :
    result?.source === 'ai' ? 'تحليل بواسطة DeepSeek' : 'بحث في الكتالوج';
  const questionNumber = result?.question_number ?? 0;
  const questionTotal = Math.max(questionNumber, result?.question_total ?? questionNumber);
  const overLimit = description.length > MAX_DESCRIPTION;

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#main" aria-label="يُسر">
          <span className="brand-mark" aria-hidden="true">ي</span>
          <span>يُسر</span>
        </a>
        <a className="verification-note" href="#method">AI + مصادر رسمية</a>
      </header>

      <section className="hero" id="main" aria-labelledby="page-title">
        <div className="hero-copy">
          <h1 id="page-title">صف مشروعك..<br />والنظام يختار نشاطك.</h1>
          <p className="lead">
            اكتب فكرتك بلغتك المعتادة. يحللها الذكاء الاصطناعي، ويسألك فقط عن المعلومات المؤثرة، ثم يختار النشاط
            الأساسي والإضافي من كتالوج بلدي الرسمي.
          </p>
        </div>
        <aside className="scope-card" id="method" aria-label="طريقة عمل الدليل">
          <p className="scope-label">طريقة العمل</p>
          <div className="stat-row">
            <strong>{catalogCount.toLocaleString('en-US')}</strong>
            <span>نشاط رسمي<br />داخل محرك البحث</span>
          </div>
          <div className="stat-row">
            <strong>{MAX_QUESTIONS}</strong>
            <span>أسئلة كحد أقصى<br />سؤال واحد كل مرة</span>
          </div>
          <div className="scope-rule" />
          <p>أنت تصف عملك فقط. النظام يفهم الإجابات ويختار الأنشطة تلقائياً، ولا يقبل أي رمز غير موجود في الكتالوج الرسمي.</p>
        </aside>
      </section>

      <section className="workspace" aria-label="تحليل وصف المشروع">
        <form className="analysis-card" onSubmit={(e) => { e.preventDefault(); start(false); }}>
          <div className="field-heading">
            <label htmlFor="project-description">اشرح مشروعك بطريقتك</label>
            <span className={overLimit ? 'over' : undefined}>
              {description.length.toLocaleString('en-US')} / {MAX_DESCRIPTION.toLocaleString('en-US')} حرف
            </span>
          </div>
          <textarea
            id="project-description"
            autoComplete="off"
            disabled={loading}
            value={description}
            onChange={(e) => {
              if (result || error) reset(e.target.value);
              else setDescription(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                start(false);
              }
            }}
            placeholder="مثال: أبغى ورشة متنقلة تغيّر الزيت والكفر وتصلح أعطال المحرك عند العميل"
            rows={5}
          />
          <div className="privacy-note">
            <span aria-hidden="true">◉</span>
            <span>
              جرّب وصفاً افتراضياً دون بيانات شخصية أو سرية. باختيار التحليل الذكي توافق على إرسال الوصف والإجابات والتصحيحات إلى DeepSeek، وقد تُعالج خارج المملكة.
              حفظ الخطة في متصفحك اختياري. نُحصي زيارات الصفحات وأنواع العمليات ونتائجها.{' '}
              <a className="policy-link" href="/privacy" target="_blank" rel="noreferrer">الخصوصية وشروط الاستخدام</a>
            </span>
          </div>
          {hasSaved && !description && !result && !loading && (
            <button type="button" className="policy-link" onClick={restore}>فتح الخطة المحفوظة على هذا الجهاز</button>
          )}
          <div className="form-footer">
            <button type="button" className="catalog-search" disabled={description.trim().length < 8 || overLimit || loading}
              onClick={() => start(true)}>بحث في الكتالوج دون ذكاء اصطناعي</button>
            <button type="submit" disabled={description.trim().length < 8 || overLimit || loading}>
              {loading && !result ? 'جارٍ البحث…' : 'حلّل مشروعي بالذكاء الاصطناعي'}
              <span aria-hidden="true">←</span>
            </button>
          </div>
          {loading && !result && <div className="loading-bar" aria-hidden="true" />}
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>

        <div className="example-row" aria-label="أمثلة جاهزة">
          <span>جرّب مثالاً:</span>
          {EXAMPLES.map((ex) => (
            <button key={ex.label} disabled={loading} type="button" onClick={() => reset(ex.text)}>{ex.label}</button>
          ))}
        </div>
      </section>

      {result && (
        <section className="results" id="result" aria-live="polite">
          <div className="result-heading">
            <div>
              <p className="section-index">نتيجة التحليل · {sourceLabel}</p>
              <h2>
                {result.status === 'needs_clarification'
                  ? 'سؤال واحد حتى نختار بدقة'
                  : result.status === 'matched'
                    ? 'هذه الأنشطة الأنسب لمشروعك'
                    : result.status === 'needs_choice'
                      ? 'اختر ما ينطبق على مشروعك'
                      : result.status === 'alternative_route'
                        ? `مشروعك يتبع ${result.path?.title ?? 'مساراً مختلفاً'}`
                        : 'نحتاج تحققاً إضافياً'}
              </h2>
            </div>
            <div className="heading-actions">
              <span className={`status-pill ${result.status}`}>
                {result.status === 'matched'
                  ? result.user_selected
                    ? 'اكتمل باختيارك'
                    : 'اختيار تلقائي'
                  : result.status === 'needs_clarification'
                    ? questionTotal > questionNumber
                      ? `السؤال ${questionNumber} من ${questionTotal} تقريباً`
                      : `السؤال ${questionNumber}`
                    : result.status === 'needs_choice'
                      ? 'لم نخمّن — اختر أنت'
                      : result.status === 'alternative_route'
                        ? 'ليس نشاطاً بلدياً لمحل'
                        : 'لم نخمّن'}
              </span>
              <button type="button" className="ghost-button" disabled={loading} onClick={() => { reset(''); scrollToId('main'); }}>
                ابدأ من جديد
              </button>
            </div>
          </div>

          {result.detected_components.length > 0 && (
            <div className="components" aria-label="مكونات المشروع المكتشفة">
              <span className="component-title">فهمنا من وصفك</span>
              {result.detected_components.slice(0, 8).map((c) => (
                <span className="component" key={c}>{c}</span>
              ))}
            </div>
          )}

          {currentQuestion && (
            <div className="questions-card">
              {asked.length > 0 && (
                <ul className="answers-recap" aria-label="إجاباتك السابقة">
                  {asked.map((q) => (
                    <li key={q.id}><span>{q.text}</span><b>{answerLabel(q, answers[q.id])}</b></li>
                  ))}
                </ul>
              )}
              <fieldset>
                <legend><span>{questionNumber}</span>{currentQuestion.text}</legend>
                {currentQuestion.help_text && <p className="question-help">{currentQuestion.help_text}</p>}
                {currentQuestion.type === 'multi_select' && <p className="multi-note">يمكنك اختيار أكثر من إجابة.</p>}
                <div className="option-grid">
                  {currentQuestion.options.map((o) => {
                    const v = answers[currentQuestion.id];
                    const selected = Array.isArray(v) ? v.includes(o.value) : v === o.value;
                    return (
                      <label key={o.value} className={selected ? 'option selected' : 'option'}>
                        <input
                          type={currentQuestion.type === 'multi_select' ? 'checkbox' : 'radio'}
                          name={currentQuestion.id}
                          value={o.value}
                          checked={selected}
                          onChange={() => choose(currentQuestion, o.value)}
                        />
                        <span className={currentQuestion.type === 'multi_select' ? 'check-mark' : 'radio-mark'} aria-hidden="true" />
                        {o.label}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <div className="question-actions">
                <button className="confirm-button" type="button" disabled={!currentAnswered || loading} onClick={onContinue}>
                  {loading ? 'جارٍ تحليل الإجابة…' : 'متابعة'}
                  <span aria-hidden="true">←</span>
                </button>
                {asked.length > 0 && (
                  <button type="button" className="ghost-button" disabled={loading} onClick={onBack}>
                    → السؤال السابق
                  </button>
                )}
              </div>
              {loading && <div className="loading-bar" aria-hidden="true" />}
            </div>
          )}

          {result.status === 'needs_choice' && (
            <div className="catalog-choice">
              {asked.length > 0 && (
                <ul className="answers-recap" aria-label="إجاباتك السابقة">
                  {asked.map((q) => (
                    <li key={q.id}><span>{q.text}</span><b>{answerLabel(q, answers[q.id])}</b></li>
                  ))}
                </ul>
              )}
              <div className="choice-intro">
                <h3>لم نختر بدلاً عنك لأن الإجابة تغيّر رمز النشاط</h3>
                <span>
                  {picked.length > 0
                    ? `اخترت ${picked.length}`
                    : result.activities.length > 0
                      ? 'اختياري'
                      : 'اختر واحداً أو أكثر'}
                </span>
              </div>
              <p className="choice-note">{result.choice_note}</p>
              {result.activities.length > 0 && (
                <div className="certain-list">
                  <span>مؤكدة من وصفك:</span>
                  {result.activities.map((a) => (
                    <span key={a.activity_code} className="component">
                      {a.activity_name} · <b dir="ltr">{a.activity_code}</b>
                    </span>
                  ))}
                </div>
              )}
              <div className="catalog-grid">
                {result.choices.map((c) => {
                  const selected = picked.includes(c.activity_code);
                  return (
                    <label key={c.activity_code} className={selected ? 'catalog-card selected' : 'catalog-card'}>
                      <input type="checkbox" checked={selected} onChange={() => toggleChoice(c.activity_code)} />
                      <div className="candidate-label">
                        <span className="check-mark" aria-hidden="true" />
                        <strong dir="ltr">{c.activity_code}</strong>
                      </div>
                      <h4>{c.activity_name}</h4>
                      <p>{c.when}</p>
                    </label>
                  );
                })}
              </div>
              <div className="question-actions catalog-confirm">
                <button
                  className="confirm-button"
                  type="button"
                  disabled={(picked.length === 0 && result.activities.length === 0) || loading}
                  onClick={() => void confirmChoices()}
                >
                  {loading ? 'جارٍ الاعتماد…' : picked.length === 0 && result.activities.length > 0 ? 'اعتمد المؤكدة فقط' : 'اعتمد اختياري'}
                  <span aria-hidden="true">←</span>
                </button>
                {asked.length > 0 && (
                  <button type="button" className="ghost-button" disabled={loading} onClick={onBack}>
                    → السؤال السابق
                  </button>
                )}
              </div>
            </div>
          )}

          {result.status === 'matched' && result.activities.length > 0 && (
            <section className="matched-section" aria-labelledby="activities-title">
              <div className="section-heading-row">
                <div>
                  <p className="section-index">01</p>
                  <h2 id="activities-title">الأنشطة الرسمية المختارة</h2>
                </div>
                <div className="heading-actions">
                  <button type="button" className="ghost-button" onClick={copyCodes}>
                    {copied ? 'نُسخت ✓' : 'نسخ الأكواد'}
                  </button>
                  <span className="status-pill matched">
                    {result.activities.length} {result.activities.length === 1 ? 'نشاط' : 'أنشطة'}
                  </span>
                </div>
              </div>
              <div className="activity-grid">
                {result.activities.map((a) => (
                  <article key={a.activity_code} className={a.role === 'primary' ? 'activity-card primary' : 'activity-card'}>
                    <div className="activity-top">
                      <span className="verified-badge">✓ اسم ورمز رسميان</span>
                      <span className="confidence">{a.role === 'primary' ? 'النشاط الأساسي' : 'نشاط إضافي'}</span>
                    </div>
                    <h3>{a.activity_name}</h3>
                    <div className="code-row">
                      <span>رمز النشاط</span>
                      <strong dir="ltr">{a.activity_code}</strong>
                    </div>
                    {a.reason && <p className="reason">{a.reason}</p>}
                    <p className="usage">
                      {a.license_count
                        ? `استُخدم في ${a.license_count.toLocaleString('en-US')} رخصة صدرت في 2025–2026`
                        : 'لم يظهر في بيانات الرخص الصادرة 2025–2026 — تحقق منه قبل التقديم'}
                      {a.activity_type === 'صحي' && (
                        <>
                          {' · '}
                          <a href={BALADY_HEALTH} target="_blank" rel="noreferrer" className="health-tag">
                            مصنّف «نشاط صحي»: غالباً يلزم العاملين شهادات صحية ↗
                          </a>
                        </>
                      )}
                    </p>
                    <p className="authority">الجهة: {a.authority}</p>
                    <SourceLink href={a.source}>المصدر الرسمي</SourceLink>
                  </article>
                ))}
              </div>

              {result.permits.length > 0 && (
                <div className="permits-box">
                  <h3>تصاريح أو اعتمادات قد ترتبط بمشروعك</h3>
                  <ul>
                    {result.permits.map((p) => (
                      <li key={p.title}>
                        <div>
                          <strong>{p.title}</strong>
                          <br />
                          <span>{p.status}</span>
                        </div>
                        <SourceLink href={p.source_url} subtle>المصدر الرسمي</SourceLink>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {sameAgain && (
                <div className="same-again" role="status">
                  <strong>أعاد النظام النتيجة نفسها بعد ملاحظتك.</strong>
                  <p>غالباً هذه أقرب الأنشطة لما وصفته. إذا ما زلت تراها خاطئة: أضف في الوصف ما تبيعه أو تنفذه فعلاً ومكان العمل، أو تحقق من النشاط في البحث الرسمي لبلدي أو عبر 199040.</p>
                </div>
              )}

              <div className="feedback-card" aria-label="تقييم النتيجة">
                <div>
                  <strong>هل فهم النظام مشروعك بشكل صحيح؟</strong>
                  <p>تقييمك يُحفظ للمراجعة. وإذا كانت النتيجة خاطئة أخبرنا بما لم يضبط وسيعيد الذكاء الاصطناعي التحليل.</p>
                </div>
                {feedback === 'correct' ? (
                  <span className="feedback-message">شكراً، حُفظ التقييم ✓</span>
                ) : !correctionOpen ? (
                  <div className="feedback-actions">
                    <button type="button" disabled={feedback === 'saving' || loading} onClick={() => void sendFeedback('correct')}>
                      نعم، صحيحة
                    </button>
                    <button className="negative" type="button" disabled={feedback === 'saving' || loading} onClick={() => void sendFeedback('incorrect')}>
                      {feedback === 'saving' ? 'جارٍ الحفظ…' : 'لا، أعد التحليل'}
                    </button>
                  </div>
                ) : null}
                {feedback === 'failed' && <span className="feedback-error">تعذر حفظ التقييم الآن. حاول مرة أخرى.</span>}
              </div>

              {correctionOpen && (
                <div className="correction-box">
                  <label htmlFor="correction">وش اللي ما ضبط؟ <span>(اختياري لكنه يساعد كثيراً)</span></label>
                  <textarea
                    id="correction"
                    rows={2}
                    maxLength={400}
                    value={correction}
                    onChange={(e) => setCorrection(e.target.value)}
                    placeholder="مثال: ما أسوي صيانة، أبيع بس — أو: المحل للنساء مو للرجال"
                  />
                  <div className="question-actions">
                    <button className="confirm-button" type="button" disabled={loading} onClick={reanalyze}>
                      {loading ? 'جارٍ إعادة التحليل…' : 'أعد التحليل'}
                      <span aria-hidden="true">←</span>
                    </button>
                    <button type="button" className="ghost-button" disabled={loading} onClick={() => setCorrectionOpen(false)}>
                      إلغاء
                    </button>
                  </div>
                  {loading && <div className="loading-bar" aria-hidden="true" />}
                </div>
              )}
            </section>
          )}

          {result.warnings.length > 0 && (
            <div className="warning-box">
              <span aria-hidden="true">!</span>
              <div>
                <strong>تنبيه مهم</strong>
                {result.warnings.map((w) => <p key={w}>{w}</p>)}
              </div>
            </div>
          )}

          {result.status === 'needs_verification' && (
            <div className="no-match">
              <span aria-hidden="true">؟</span>
              <div>
                <h3>لم نعتمد نشاطاً تقريبياً</h3>
                <p>{result.verification_message}</p>
                {result.verification_actions && result.verification_actions.length > 0 && (
                  <ul>{result.verification_actions.map((a) => <li key={a}>{a}</li>)}</ul>
                )}
                {result.candidates.length > 0 && (
                  <div className="candidate-list">
                    <span>أقرب نتائج في الكتالوج (للاسترشاد فقط — غير معتمدة):</span>
                    <ol>
                      {result.candidates.map((c) => (
                        <li key={c.activity_code}>
                          <span>{c.activity_name}</span>
                          <strong dir="ltr">{c.activity_code}</strong>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                <SourceLink href={BALADY_SEARCH}>البحث الرسمي في بلدي</SourceLink>
              </div>
            </div>
          )}
        </section>
      )}

      <PlanZone key={planVersion} result={result} persist={!!result && savedResult === result}
        restoreProgress={restoreProgress} onSave={savePlan} hasSaved={hasSaved} />

      <footer>
        <div>
          <strong>يُسر</strong>
          <p>مساعد ذكي أولي لا يغني عن قرار الجهة الحكومية المختصة.</p>
          <div className="privacy-controls">
            <a className="policy-link" href="/privacy" target="_blank" rel="noreferrer">الخصوصية وشروط الاستخدام</a>
            <button type="button" className="policy-link" disabled={loading} onClick={clearSavedPlan}>مسح بياناتي من هذا المتصفح</button>
          </div>
          <p role="status">{clearMessage}</p>
        </div>
        <div className="footer-meta">
          <span>{catalogCount.toLocaleString('en-US')} نشاطاً رسمياً · {recordCount} سجل تحقق تفصيلي</span>
          <span>التحليل دون تسجيل · التوثيق مطلوب عند الربط الرسمي</span>
        </div>
      </footer>
    </main>
  );
}
