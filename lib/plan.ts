// Builds the user's licensing plan (خطة الترخيص) from an analysis result.
// Every step links to the official service; nothing is submitted on the user's behalf.
import { BALADY_HEALTH, BALADY_LICENSE, BALADY_SEARCH, MC_CR } from './data/cases';
import type { AnalyzeResult } from './types';

export type StepFee =
  | { kind: 'licence' } // filled from the fee estimate
  | { kind: 'health' } // health certificates × workers
  | { kind: 'text'; text: string }; // known fact (e.g. free) or "set by another agency"

export interface PlanStep {
  id: string;
  title: string;
  authority: string;
  link: string;
  docs: string[];
  note?: string;
  fee?: StepFee;
}

const AGENCY_FEE = (agency: string): StepFee => ({ kind: 'text', text: `الرسوم تحددها ${agency} — غير مشمولة في تقدير يُسر` });

const SHOP_DOCS = ['صورة خارجية للمحل واللوحة', 'عقد إيجار موثق أو صك ملكية / عقد استثمار', 'رخصة البناء', 'عقد نظافة إلكتروني (وإلا تُضاف رسوم نظافة)'];

// Balady "إصدار رخصة عربة متنقلة" (food trucks / carts for individuals), checked 2026-10-11.
const CART_LICENCE = 'https://balady.gov.sa/ar/services/إصدار-رخصة-عربة-متنقلة';
const CART_SITE = 'https://balady.gov.sa/ar/services/حجز-موقع-لرخصة-عربة-متنقلة';
const CART_CONDITIONS = [
  'سعودي الجنسية، وعمرك 18 سنة أو أكثر',
  'لست موظفاً حكومياً',
  'ليست لديك رخصة عربة متنقلة أو رخصة منفذ بيع أو رخصة تجارية',
  'لست ضمن قائمة الموقوفين لدى الأمانات',
];

/** True when an activity is licensed as a mobile cart / vehicle rather than a shop. */
export const isCart = (category: string) => category === 'العربات المتجولة';

export function buildPlan(result: AnalyzeResult, opts: { healthActivity: boolean; cart: boolean }): PlanStep[] {
  // Productive families: the verified regulation path, with its known fee facts.
  if (result.status === 'alternative_route' && result.path) {
    return result.path.steps.map((s, i) => ({
      id: `pf-${s.step_number}`,
      title: s.step_name,
      authority: s.authority,
      link: s.official_link,
      docs: s.documents,
      note: s.notes,
      fee:
        i === 0
          ? { kind: 'text', text: 'التسجيل لدى البنك دون مقابل (المادة 4 من اللائحة)' }
          : i === 2
            ? { kind: 'text', text: 'رسوم الترخيص عند البيع خارج منافذ البنك غير مقدّرة في يُسر' }
            : undefined,
    }));
  }

  const steps: PlanStep[] = [];

  if (result.path) {
    // A documented path from the verified cases.
    for (const s of result.path.steps) {
      const name = s.step_name;
      let fee: StepFee | undefined;
      if (/الشهادات الصحية/.test(name)) fee = { kind: 'health' };
      else if (/الرخصة|رخصة/.test(name) && /بلدي|البلديات/.test(s.authority) && !/تصريح/.test(name)) fee = { kind: 'licence' };
      else if (/التجارة/.test(s.authority)) fee = AGENCY_FEE('وزارة التجارة');
      else if (/الغذاء والدواء/.test(s.authority)) fee = AGENCY_FEE('الهيئة العامة للغذاء والدواء');
      else if (/الزكاة|سابر|المواصفات/.test(s.authority)) fee = AGENCY_FEE('الجهة المختصة');
      // The documented paths say "fee not verified"; on the step where Yusr shows an estimate, say so precisely.
      const note = fee?.kind === 'licence' ? s.notes.replace('المدة والرسم: غير متحقق.', 'المدة غير متحققة، والرسم أدناه تقديري.') : s.notes;
      steps.push({ id: `p-${s.step_number}`, title: name, authority: s.authority, link: s.official_link, docs: s.documents, note, fee });
    }
    // Health activities need worker health certificates even when the documented path does not list them.
    if (opts.healthActivity && !steps.some((s) => s.fee?.kind === 'health')) {
      steps.push({
        id: 'g-health',
        title: 'إصدار الشهادات الصحية للعاملين',
        authority: 'وزارة البلديات والإسكان — بلدي',
        link: BALADY_HEALTH,
        docs: ['فحص طبي من مركز صحي معتمد', 'اختبار تثقيف صحي إذا كانت المدينة ضمن البرنامج'],
        note: 'نشاطك مصنّف «نشاط صحي» في الرخص الصادرة.',
        fee: { kind: 'health' },
      });
    }
  } else if (opts.cart) {
    // Mobile cart / food truck: an individual licence, no commercial registration.
    steps.push(
      {
        id: 'c-eligibility',
        title: 'تأكد من شروط المتقدم',
        authority: 'منصة بلدي',
        link: CART_LICENCE,
        docs: CART_CONDITIONS,
        note: 'رخصة العربة المتنقلة للأفراد، وتُصدر رخصة واحدة فقط على الهوية الوطنية.',
        fee: { kind: 'text', text: 'دون رسوم' },
      },
      {
        id: 'c-rules',
        title: 'اقرأ اشتراطات نشاطك',
        authority: 'منصة بلدي',
        link: BALADY_SEARCH,
        docs: [],
        note: 'ابحث برمز النشاط في صفحة الأنشطة والاشتراطات البلدية.',
        fee: { kind: 'text', text: 'دون رسوم' },
      },
      {
        id: 'c-site',
        title: 'حجز موقع للعربة (عند الحاجة)',
        authority: 'منصة بلدي',
        link: CART_SITE,
        docs: [],
        fee: { kind: 'text', text: 'الرسوم غير مقدّرة في يُسر' },
      },
      {
        id: 'c-licence',
        title: 'إصدار رخصة العربة المتنقلة',
        authority: 'وزارة البلديات والإسكان — بلدي',
        link: CART_LICENCE,
        docs: ['صورة استمارة المركبة وبيانات اللوحة (للمركبة فقط — المقطورة لا تتطلبها)'],
        note: 'لا يلزم سجل تجاري، وتصدر شهادة العمل الحر تلقائياً. مدة الرخصة سنة هجرية، ويوجد ربط إلكتروني مع المرور.',
        fee: { kind: 'licence' },
      },
    );
    if (opts.healthActivity) {
      steps.push({
        id: 'g-health',
        title: 'إصدار الشهادات الصحية للعاملين',
        authority: 'وزارة البلديات والإسكان — بلدي',
        link: BALADY_HEALTH,
        docs: ['فحص طبي من مركز صحي معتمد', 'اختبار تثقيف صحي إذا كانت المدينة ضمن البرنامج'],
        note: 'نشاطك مصنّف «نشاط صحي» في الرخص الصادرة.',
        fee: { kind: 'health' },
      });
    }
  } else {
    steps.push(
      {
        id: 'g-rules',
        title: 'اقرأ اشتراطات أنشطتك',
        authority: 'منصة بلدي',
        link: BALADY_SEARCH,
        docs: [],
        note: 'ابحث برمز كل نشاط في صفحة الأنشطة والاشتراطات البلدية، واقرأ اشتراطات الموقع والمساحة قبل توقيع أي عقد إيجار.',
        fee: { kind: 'text', text: 'دون رسوم' },
      },
      {
        id: 'g-cr',
        title: 'إصدار السجل التجاري بالأنشطة المختارة',
        authority: 'وزارة التجارة / المركز السعودي للأعمال',
        link: MC_CR,
        docs: ['بيانات المالك وبيانات الاتصال', 'العنوان الوطني للمنشأة', 'رموز الأنشطة الظاهرة أعلاه', 'بيانات التجارة الإلكترونية إن وجدت', 'رأس المال والاسم التجاري'],
        fee: AGENCY_FEE('وزارة التجارة'),
      },
      {
        id: 'g-site',
        title: 'تجهيز الموقع والمستندات',
        authority: 'المنشأة / المؤجر',
        link: BALADY_LICENSE,
        docs: SHOP_DOCS,
        note: 'المستندات من بطاقة خدمة إصدار الرخصة التجارية في بلدي.',
      },
      {
        id: 'g-licence',
        title: 'إصدار الرخصة التجارية (ومعها تصريح السلامة)',
        authority: 'وزارة البلديات والإسكان — بلدي',
        link: BALADY_LICENSE,
        docs: [],
        note: 'يصدر تصريح السلامة من الدفاع المدني مع الرخصة لكثير من الأنشطة.',
        fee: { kind: 'licence' },
      },
    );
    if (opts.healthActivity) {
      steps.push({
        id: 'g-health',
        title: 'إصدار الشهادات الصحية للعاملين',
        authority: 'وزارة البلديات والإسكان — بلدي',
        link: BALADY_HEALTH,
        docs: ['فحص طبي من مركز صحي معتمد', 'اختبار تثقيف صحي إذا كانت المدينة ضمن البرنامج'],
        note: 'نشاطك مصنّف «نشاط صحي» في الرخص الصادرة.',
        fee: { kind: 'health' },
      });
    }
  }

  // Permits linked to the chosen activities that the path does not already cover.
  for (const p of result.permits) {
    if (steps.some((s) => s.title.includes(p.title) || p.title.includes(s.title))) continue;
    steps.push({
      id: `permit-${p.title}`,
      title: `${p.title} (عند الحاجة)`,
      authority: 'حسب الجهة المختصة',
      link: p.source_url,
      docs: [],
      note: p.status,
      fee: { kind: 'text', text: 'الرسوم غير مقدّرة في يُسر' },
    });
  }

  return steps;
}
