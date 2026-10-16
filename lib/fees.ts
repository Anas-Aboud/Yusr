// Municipal fee ESTIMATE from the Municipal Services Fees Regulation
// (لائحة رسوم الخدمات البلدية — ministerial decision 23542, amended by 1/762126 on 24/10/1444).
// Only the first area bracket (premises up to 5,000 m²) is used; larger premises are referred to Balady's calculator.
// This is an estimate: Balady's platform computes the final amount when the user applies.
import feeCategoriesData from './data/fee-categories.json';

export const FEE_REGULATION_URL = 'https://momah.gov.sa/sites/default/files/2025-11/layht%20rswm%20alkhdmat%20albldyt.pdf';
export const BALADY_FEE_CALCULATOR = 'https://apps.balady.gov.sa/Eservices/FeesCalculator';
export const MAX_ESTIMATE_AREA = 5000;
export const INSPECTION_FEE = 20; // item 11-1: per inspection visit, all classes
export const HEALTH_CERTIFICATE_FEE = 60; // item 12-1: per certificate, all classes

export type CityClass = 1 | 2 | 3 | 4 | 5;

/** Fee categories as they appear in "اسم النشاط الرئيسي" on issued licences. */
export type FeeCategory =
  | 'المحلات التجارية'
  | 'المطابخ و المطاعم و ما في حكمها'
  | 'الورش المهنية'
  | 'محلات تغيير الزيوت و الشحوم و غسيل السيارات'
  | 'الأنشطة الطبية'
  | 'الأنشطة التعليمية'
  | 'المستودعات'
  | 'محلات التشليح'
  | 'الأنشطة الأخرى'
  | 'قصور الأفراح'
  | 'الاستراحات'
  | 'مدن الملاهي و الترفيه'
  | 'العربات المتجولة'
  | 'محطات الوقود ( داخل النطاق العمراني )'
  | 'الفنادق و الشقق الفندقية و المنتجعات و ما في حكمها'
  | 'إصدار التراخيص بتأسيس أو تشغيل الصراف الألي';

interface Rate {
  /** Short label shown to users. */
  label: string;
  /** Annual licence fee per m² (bracket 1) for classes 1..5, or a flat fee per licence. */
  licence?: { perM2?: number[]; flat?: number[]; item: string };
  /** Annual commercial waste-collection fee per m² (bracket 1) for classes 1..5, or flat. */
  waste?: { perM2?: number[]; flat?: number[]; item: string };
}

// Values copied from Table 1 of the regulation (Class 1 → Class 5).
export const RATES: Partial<Record<FeeCategory, Rate>> = {
  'المحلات التجارية': { label: 'محل تجاري', licence: { perM2: [6, 4.8, 3.6, 2.4, 1.2], item: '6-4' }, waste: { perM2: [3.5, 2.8, 2.1, 1.4, 0.7], item: '15-3' } },
  'محلات تغيير الزيوت و الشحوم و غسيل السيارات': { label: 'تغيير زيوت وغسيل سيارات', licence: { perM2: [6, 4.8, 3.6, 2.4, 1.2], item: '6-5' }, waste: { perM2: [5.4, 4.3, 3.2, 2.2, 1.1], item: '15-4' } },
  'الورش المهنية': { label: 'ورشة مهنية', licence: { perM2: [6, 4.8, 3.6, 2.4, 1.2], item: '6-6' }, waste: { perM2: [4.2, 3.3, 2.5, 1.7, 0.8], item: '15-5' } },
  'قصور الأفراح': { label: 'قصر أفراح', licence: { perM2: [3, 2.4, 1.8, 1.2, 0.6], item: '6-7-1' }, waste: { perM2: [6.5, 5.2, 3.9, 2.6, 1.3], item: '15-6' } },
  'الاستراحات': { label: 'استراحة', licence: { perM2: [3, 2.4, 1.8, 1.2, 0.6], item: '6-7-2' }, waste: { perM2: [6.5, 5.2, 3.9, 2.6, 1.3], item: '15-6' } },
  'المطابخ و المطاعم و ما في حكمها': { label: 'مطبخ أو مطعم', licence: { perM2: [8, 6.4, 4.8, 3.2, 1.6], item: '6-8' }, waste: { perM2: [10, 8, 6, 4, 2], item: '15-7' } },
  'مدن الملاهي و الترفيه': { label: 'ترفيه', licence: { perM2: [3, 2.4, 1.8, 1.2, 0.6], item: '6-9-1' }, waste: { perM2: [3.6, 2.9, 2.2, 1.4, 0.7], item: '15-8-1' } },
  'الأنشطة الطبية': { label: 'نشاط طبي', licence: { perM2: [3, 2.4, 1.8, 1.2, 0.6], item: '6-10' }, waste: { perM2: [5, 4, 3, 2, 1], item: '15-9' } },
  'الأنشطة التعليمية': { label: 'نشاط تعليمي', licence: { perM2: [3, 2.4, 1.8, 1.2, 0.6], item: '6-11-1' }, waste: { perM2: [3.4, 2.7, 2, 1.3, 0.7], item: '15-10' } },
  'المستودعات': { label: 'مستودع', licence: { perM2: [1, 0.8, 0.6, 0.4, 0.2], item: '6-11-2' } },
  'محلات التشليح': { label: 'تشليح', licence: { perM2: [1, 0.8, 0.6, 0.4, 0.2], item: '6-11-3' } },
  'الأنشطة الأخرى': { label: 'نشاط آخر', licence: { perM2: [3, 2.4, 1.8, 1.2, 0.6], item: '6-11-4' } },
  'العربات المتجولة': { label: 'عربة متجولة', licence: { flat: [200, 200, 200, 200, 200], item: '6-2' } },
  'محطات الوقود ( داخل النطاق العمراني )': { label: 'محطة وقود', licence: { flat: [5000, 4000, 3000, 2000, 1000], item: '6-1' }, waste: { flat: [600, 480, 360, 240, 120], item: '15-1' } },
  // Hotels / serviced apartments (per unit and tourism grade) and ATMs are not estimated here.
};

// ── Cities (Table 2) ──────────────────────────────────────────────────────────

export interface City {
  id: string;
  name: string;
  /** Exact class, or a range when the user picks "another city". */
  cls: CityClass | [CityClass, CityClass];
  /** The municipality (الأمانة) as named in the licence open data, for market figures. */
  region?: string;
}

const R = {
  riyadh: 'أمانة منطقة الرياض',
  jeddah: 'أمانة محافظة جدة',
  makkah: 'أمانة العاصمة المقدسة',
  madinah: 'أمانة منطقة المدينة المنورة',
  east: 'أمانة المنطقة الشرقية',
  taif: 'أمانة محافظة الطائف',
  qassim: 'أمانة منطقة القصيم',
  hail: 'أمانة منطقة حائل',
  jouf: 'أمانة منطقة الجوف',
  asir: 'أمانة منطقة عسير',
  tabuk: 'أمانة منطقة تبوك',
  baha: 'أمانة منطقة الباحة',
  ahsa: 'أمانة منطقة الاحساء',
  jazan: 'أمانة منطقة جازان',
  najran: 'أمانة منطقة نجران',
  north: 'أمانة الحدود الشمالية',
  hafr: 'أمانة حفر الباطن',
};

const city = (id: string, name: string, cls: CityClass, region?: string): City => ({ id, name, cls, region });

export const CITIES: City[] = [
  city('jeddah', 'جدة', 1, R.jeddah),
  city('riyadh', 'الرياض', 1, R.riyadh),
  city('makkah', 'مكة المكرمة', 1, R.makkah),
  city('madinah', 'المدينة المنورة', 1, R.madinah),
  city('dammam', 'الدمام / الخبر / الظهران', 1, R.east),
  city('taif', 'الطائف', 2, R.taif),
  city('buraidah', 'بريدة', 2, R.qassim),
  city('hail', 'حائل', 2, R.hail),
  city('sakaka', 'سكاكا', 2, R.jouf),
  city('abha', 'أبها', 2, R.asir),
  city('tabuk', 'تبوك', 2, R.tabuk),
  city('baha', 'الباحة', 2, R.baha),
  city('hofuf', 'الهفوف', 2, R.ahsa),
  city('jazan', 'جازان', 2, R.jazan),
  city('najran', 'نجران', 2, R.najran),
  city('arar', 'عرعر', 2, R.north),
  city('hafr', 'حفر الباطن', 2, R.hafr),
  city('kharj', 'الخرج', 3, R.riyadh),
  city('yanbu', 'ينبع', 3, R.madinah),
  city('qatif', 'القطيف', 3, R.east),
  city('unaizah', 'عنيزة', 3, R.qassim),
  city('khamis', 'خميس مشيط', 3, R.asir),
  city('jubail', 'الجبيل', 3, R.east),
  city('rass', 'الرس', 3, R.qassim),
  city('majmaah', 'المجمعة', 3, R.riyadh),
  city('zulfi', 'الزلفي', 3, R.riyadh),
  city('diriyah', 'الدرعية', 3, R.riyadh),
  city('dawadmi', 'الدوادمي', 3, R.riyadh),
  city('rabigh', 'رابغ', 3),
  city('ula', 'العلا', 3, R.madinah),
  city('khafji', 'الخفجي', 3, R.east),
  city('bisha', 'بيشة', 3, R.asir),
  city('qurayyat', 'القريات', 3, R.jouf),
  { id: 'other', name: 'محافظة أو قرية أخرى', cls: [4, 5] },
];

// ── Activity → fee category ───────────────────────────────────────────────────

const FROM_LICENCES = feeCategoriesData as Record<string, FeeCategory>;

/**
 * The fee category for an activity: taken from issued licences when the activity appears there,
 * otherwise inferred from its ISIC code (and flagged as assumed).
 */
export function feeCategoryFor(code: string): { category: FeeCategory; source: 'licences' | 'assumed' } {
  const known = FROM_LICENCES[code];
  if (known) return { category: known, source: 'licences' };
  const c = code.padStart(6, '0');
  let category: FeeCategory = 'المحلات التجارية';
  if (c === '561050' || c === '561060') category = 'العربات المتجولة';
  else if (c.startsWith('56') || c.startsWith('1071')) category = 'المطابخ و المطاعم و ما في حكمها';
  else if (c.startsWith('86') || c.startsWith('75')) category = 'الأنشطة الطبية';
  else if (c.startsWith('85')) category = 'الأنشطة التعليمية';
  else if (c.startsWith('5210')) category = 'المستودعات';
  else if (c.startsWith('4520') || c.startsWith('4540') || c.startsWith('95')) category = 'الورش المهنية';
  else if (c.startsWith('551')) category = 'الفنادق و الشقق الفندقية و المنتجعات و ما في حكمها';
  return { category, source: 'assumed' };
}

// ── Estimate ──────────────────────────────────────────────────────────────────

export interface FeeLine {
  label: string;
  detail: string;
  /** [min, max] SAR per year (equal when the city class is known). */
  amount: [number, number];
  optional?: boolean;
}

export interface FeeEstimate {
  supported: boolean;
  reason?: string;
  lines: FeeLine[];
  total: [number, number];
  notes: string[];
}

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const classIndex = (cls: CityClass) => cls - 1;

export function estimateFees(input: {
  category: FeeCategory;
  city: City;
  area: number;
  workers: number;
  healthActivity: boolean;
  otherCategories: FeeCategory[];
}): FeeEstimate {
  const rate = RATES[input.category];
  const classes: CityClass[] = Array.isArray(input.city.cls)
    ? ([input.city.cls[0], input.city.cls[1]] as CityClass[])
    : [input.city.cls, input.city.cls];
  const notes: string[] = [];

  if (!rate?.licence) {
    return {
      supported: false,
      reason: 'رسوم هذا النوع من الرخص تُحسب بطريقة خاصة (مثل عدد الوحدات أو التصنيف السياحي)، لذلك لا نقدّرها هنا.',
      lines: [],
      total: [0, 0],
      notes,
    };
  }
  const flat = Boolean(rate.licence.flat);
  if (!flat && input.area > MAX_ESTIMATE_AREA) {
    return { supported: false, reason: `المساحات فوق ${fmt(MAX_ESTIMATE_AREA)} م² تُحسب بشرائح متعددة؛ استخدم حاسبة بلدي الرسمية.`, lines: [], total: [0, 0], notes };
  }

  const range = (values: number[], times = 1): [number, number] => {
    const a = values[classIndex(classes[0])] * times;
    const b = values[classIndex(classes[1])] * times;
    return [Math.min(a, b), Math.max(a, b)];
  };
  const classText = classes[0] === classes[1] ? `التصنيف ${classes[0]}` : `التصنيف ${classes[0]}–${classes[1]}`;

  const lines: FeeLine[] = [];
  if (rate.licence.perM2) {
    const per = range(rate.licence.perM2);
    lines.push({
      label: 'رسم رخصة النشاط',
      detail: `${per[0] === per[1] ? fmt(per[0]) : `${fmt(per[0])}–${fmt(per[1])}`} ريال × ${fmt(input.area)} م² (${rate.label}، ${classText}، بند ${rate.licence.item})`,
      amount: range(rate.licence.perM2, input.area),
    });
  } else if (rate.licence.flat) {
    lines.push({ label: 'رسم رخصة النشاط', detail: `رسم ثابت للرخصة (${rate.label}، بند ${rate.licence.item})`, amount: range(rate.licence.flat) });
  }

  if (rate.waste?.perM2) {
    const per = range(rate.waste.perM2);
    lines.push({
      label: 'رسم جمع النفايات التجارية',
      detail: `${per[0] === per[1] ? fmt(per[0]) : `${fmt(per[0])}–${fmt(per[1])}`} ريال × ${fmt(input.area)} م² (بند ${rate.waste.item})`,
      amount: range(rate.waste.perM2, input.area),
    });
  } else if (rate.waste?.flat) {
    lines.push({ label: 'رسم جمع النفايات التجارية', detail: `رسم ثابت (بند ${rate.waste.item})`, amount: range(rate.waste.flat) });
  } else if (!flat) {
    notes.push('رسم جمع النفايات لهذه الفئة غير مشمول في التقدير.');
  }

  lines.push({ label: 'رسم المعاينة (الكشف)', detail: `${INSPECTION_FEE} ريال للزيارة، عند طلب معاينة ميدانية (بند 11-1)`, amount: [INSPECTION_FEE, INSPECTION_FEE], optional: true });

  if (input.healthActivity) {
    const n = Math.max(0, Math.floor(input.workers));
    lines.push({
      label: 'الشهادات الصحية للعاملين',
      detail: `${HEALTH_CERTIFICATE_FEE} ريال × ${n} ${n === 1 ? 'عامل' : 'عمال'} (بند 12-1) — لا تشمل رسوم الفحص الطبي`,
      amount: [HEALTH_CERTIFICATE_FEE * n, HEALTH_CERTIFICATE_FEE * n],
    });
  }

  if (input.otherCategories.some((c) => c !== input.category)) {
    notes.push('أنشطة رخصتك من فئات رسوم مختلفة؛ قد تحسب بلدي مساحة كل نشاط بسعر فئته، فيتغير المبلغ.');
  }

  const total = lines.reduce<[number, number]>((t, l) => [t[0] + l.amount[0], t[1] + l.amount[1]], [0, 0]);
  return { supported: true, lines, total, notes };
}
