/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال وثوابت مساعدة لعرض الفرص التطوعية وحالاتها وإعداداتها - منصة الاجتماعية
 */

import type {
  KnownOpportunityType,
  ManagedOpportunityType,
  NationalityRequirement,
  OpportunityEventType,
  OpportunityType,
  RequiredGender,
  VolunteerApplication,
  VolunteerCardVisibilityConfig,
  VolunteerOpportunity,
  VolunteerShowcaseConfig,
} from '../types/phase2';

export const VOLUNTEER_SHOWCASE_CONFIG_VERSION = 3;

export const VOLUNTEER_TYPE_LABELS: Record<KnownOpportunityType, string> = {
  field: 'تطوع ميداني',
  virtual: 'تطوع افتراضي (عن بُعد)',
  specialized: 'تطوع تخصصي / مهني',
  administrative: 'إداري وتنظيمي',
  media: 'إعلامي وتوعوي',
  initiative: 'مبادرات مجتمعية',
  educational: 'تعليمية / منح دراسية',
};

export const DEFAULT_MANAGED_OPPORTUNITY_TYPES: ManagedOpportunityType[] = (
  Object.entries(VOLUNTEER_TYPE_LABELS) as [KnownOpportunityType, string][]
).map(([id, label], idx) => ({
  id,
  label,
  is_visible: true,
  order_index: idx,
  is_system: true,
}));

export const EVENT_TYPE_LABELS: Record<OpportunityEventType, string> = {
  opportunity: 'فرصة',
  training: 'تدريب',
};

export const REQUIRED_GENDER_LABELS: Record<RequiredGender, string> = {
  male: 'ذكر',
  female: 'أنثى',
  both: 'كلا الجنسين',
};

export const NATIONALITY_REQUIREMENT_LABELS: Record<NationalityRequirement, string> = {
  yemeni: 'الجنسية اليمنية',
  any: 'أي جنسية',
  custom: 'جنسية محددة',
};

export const DEFAULT_VOLUNTEER_CARD_VISIBILITY: VolunteerCardVisibilityConfig = {
  image: true,
  title: true,
  description: true,
  type: true,
  event_type: true,
  organizer_name: true,
  location: true,
  required_gender: false,
  required_nationality: false,
  required_count: true,
  credit_hours: true,
  points_reward: true,
  start_date: false,
  end_date: false,
  conditions: false,
  status: true,
  remaining_days: true,
};

export const DEFAULT_VOLUNTEER_SHOWCASE_CONFIG: VolunteerShowcaseConfig = {
  slide_interval_seconds: 5,
  max_home_cards: 10,
  visibility: { ...DEFAULT_VOLUNTEER_CARD_VISIBILITY },
  opportunity_types: DEFAULT_MANAGED_OPPORTUNITY_TYPES.map((t) => ({ ...t })),
  custom_nationalities: [],
  config_version: VOLUNTEER_SHOWCASE_CONFIG_VERSION,
};

export function normalizeManagedOpportunityTypes(
  rawTypes?: ManagedOpportunityType[] | null
): ManagedOpportunityType[] {
  if (!Array.isArray(rawTypes) || rawTypes.length === 0) {
    return DEFAULT_MANAGED_OPPORTUNITY_TYPES.map((t) => ({ ...t }));
  }

  const seen = new Set<string>();
  const systemIds = new Set(Object.keys(VOLUNTEER_TYPE_LABELS));
  const cleaned: ManagedOpportunityType[] = [];

  const sortedRaw = [...rawTypes].sort(
    (a, b) => (Number(a?.order_index) || 0) - (Number(b?.order_index) || 0)
  );

  for (const item of sortedRaw) {
    const id = String(item?.id || '').trim();
    const label = String(item?.label || '').trim();
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    cleaned.push({
      id,
      label,
      is_visible: item?.is_visible !== false,
      order_index: cleaned.length,
      is_system: item?.is_system ?? systemIds.has(id),
    });
  }

  if (cleaned.length === 0) {
    return DEFAULT_MANAGED_OPPORTUNITY_TYPES.map((t) => ({ ...t }));
  }

  return cleaned;
}

export function resolveVolunteerShowcaseConfig(
  raw?: Partial<VolunteerShowcaseConfig> | null
): VolunteerShowcaseConfig {
  const rawSecondsInput = raw?.slide_interval_seconds;
  const hasExplicitSeconds =
    rawSecondsInput !== undefined &&
    rawSecondsInput !== null &&
    String(rawSecondsInput).trim() !== '';
  const rawSeconds = hasExplicitSeconds ? Number(rawSecondsInput) : NaN;
  const clampedSeconds =
    hasExplicitSeconds && rawSeconds === 0
      ? 0
      : Number.isFinite(rawSeconds) && rawSeconds >= 2
        ? Math.min(60, Math.round(rawSeconds))
        : DEFAULT_VOLUNTEER_SHOWCASE_CONFIG.slide_interval_seconds;

  const rawMaxCards = Number(raw?.max_home_cards);
  const clampedMaxCards =
    Number.isFinite(rawMaxCards) && rawMaxCards >= 1
      ? Math.min(50, Math.round(rawMaxCards))
      : 10;

  const configVersion = Number(raw?.config_version) || 1;
  const isV3OrLater = configVersion >= VOLUNTEER_SHOWCASE_CONFIG_VERSION;
  const vis = raw?.visibility || ({} as Partial<VolunteerCardVisibilityConfig>);

  const customNationalities = Array.isArray(raw?.custom_nationalities)
    ? Array.from(
        new Set(
          raw.custom_nationalities
            .map((item) => String(item || '').trim())
            .filter(Boolean)
        )
      )
    : [];

  return {
    slide_interval_seconds: clampedSeconds,
    max_home_cards: clampedMaxCards,
    visibility: {
      image: vis.image !== false,
      title: vis.title !== false,
      description: vis.description !== false,
      type: vis.type !== false,
      event_type: vis.event_type !== false,
      organizer_name: vis.organizer_name !== false,
      location: vis.location !== false,
      required_gender: isV3OrLater ? vis.required_gender === true : false,
      required_nationality: isV3OrLater ? vis.required_nationality === true : false,
      required_count: vis.required_count !== false,
      credit_hours: vis.credit_hours !== false,
      points_reward: vis.points_reward !== false,
      start_date: isV3OrLater ? vis.start_date === true : false,
      end_date: isV3OrLater ? vis.end_date === true : false,
      conditions: isV3OrLater ? vis.conditions === true : false,
      status: vis.status !== false,
      remaining_days: vis.remaining_days !== false,
    },
    opportunity_types: normalizeManagedOpportunityTypes(raw?.opportunity_types),
    custom_nationalities: customNationalities,
    config_version: VOLUNTEER_SHOWCASE_CONFIG_VERSION,
    updated_at: raw?.updated_at,
  };
}

export function resolveManagedOpportunityTypes(
  config?: Partial<VolunteerShowcaseConfig> | null
): ManagedOpportunityType[] {
  return normalizeManagedOpportunityTypes(config?.opportunity_types);
}

export function getOpportunityTypeLabel(
  type: OpportunityType | string | undefined | null,
  config?: Partial<VolunteerShowcaseConfig> | null
): string {
  const key = String(type || '').trim();
  if (!key) return '';
  const managed = resolveManagedOpportunityTypes(config);
  const found = managed.find((item) => item.id === key);
  if (found?.label) return found.label;
  if (key in VOLUNTEER_TYPE_LABELS) {
    return VOLUNTEER_TYPE_LABELS[key as KnownOpportunityType];
  }
  return key;
}

export function buildOpportunityTypeSlug(label: string, existingIds: string[]): string {
  const used = new Set(existingIds.map((id) => id.toLowerCase()));
  const asciiBase = String(label || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);

  const prefix = asciiBase.length >= 3 ? asciiBase : `type_${Date.now().toString(36)}`;
  let candidate = prefix.slice(0, 44);
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${prefix.slice(0, 38)}_${counter}`;
    counter += 1;
  }
  return candidate;
}

export function extractUniqueCustomNationalities(
  opps: Partial<VolunteerOpportunity>[],
  config?: Partial<VolunteerShowcaseConfig> | null
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const push = (val?: string | null) => {
    const clean = String(val || '').trim();
    if (!clean) return;
    if (clean === 'أي جنسية' || clean === 'الجنسية اليمنية' || clean === 'يحددها الأدمن يدوياً') return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  (config?.custom_nationalities || []).forEach((n) => push(n));
  (opps || []).forEach((opp) => {
    if (opp.nationality_requirement === 'custom' && opp.custom_nationality) {
      push(opp.custom_nationality);
    }
  });
  return result;
}

export function selectHomeVolunteerOpportunities(
  opps: VolunteerOpportunity[],
  config?: Partial<VolunteerShowcaseConfig> | null
): VolunteerOpportunity[] {
  const resolved = resolveVolunteerShowcaseConfig(config);
  const maxCards = Math.max(1, resolved.max_home_cards || 10);
  return [...opps]
    .filter((opp) => {
      if (opp.is_open === false) return false;
      const rawStatus = String((opp as any).status || '').toLowerCase();
      if (rawStatus && rawStatus !== 'open' && rawStatus !== 'filled') return false;
      return true;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, maxCards);
}

export interface RemainingRegistrationDaysInfo {
  days: number;
  label: string;
  badgeText: string;
  state: 'active' | 'urgent' | 'last_day' | 'expired';
  endDate: string;
}

function parseIsoDateOnly(raw?: string | null): { year: number; month: number; day: number; formatted: string } | null {
  const clean = String(raw || '').trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day, formatted: clean };
}

export function computeRemainingRegistrationDays(
  opp: Partial<Pick<VolunteerOpportunity, 'end_date' | 'start_date'>>,
  referenceDate?: Date | string
): RemainingRegistrationDaysInfo | null {
  const parsedEnd = parseIsoDateOnly(opp?.end_date);
  if (!parsedEnd) return null;

  let refUtcMidnight: number;
  if (typeof referenceDate === 'string') {
    const parsedRef = parseIsoDateOnly(referenceDate);
    if (!parsedRef) return null;
    refUtcMidnight = Date.UTC(parsedRef.year, parsedRef.month - 1, parsedRef.day);
  } else {
    const d = referenceDate instanceof Date ? referenceDate : new Date();
    refUtcMidnight = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }

  const endUtcMidnight = Date.UTC(parsedEnd.year, parsedEnd.month - 1, parsedEnd.day);
  const diffDays = Math.round((endUtcMidnight - refUtcMidnight) / 86400000);

  if (diffDays < 0) {
    return {
      days: 0,
      label: 'انتهى التسجيل',
      badgeText: 'انتهى التسجيل',
      state: 'expired',
      endDate: parsedEnd.formatted,
    };
  }
  if (diffDays === 0) {
    return {
      days: 0,
      label: 'اليوم الأخير للتسجيل',
      badgeText: 'اليوم الأخير',
      state: 'last_day',
      endDate: parsedEnd.formatted,
    };
  }
  if (diffDays === 1) {
    return {
      days: 1,
      label: 'باقي يوم واحد',
      badgeText: 'باقي يوم واحد',
      state: 'urgent',
      endDate: parsedEnd.formatted,
    };
  }
  if (diffDays === 2) {
    return {
      days: 2,
      label: 'باقي يومان',
      badgeText: 'باقي يومان',
      state: 'urgent',
      endDate: parsedEnd.formatted,
    };
  }
  if (diffDays <= 10) {
    return {
      days: diffDays,
      label: `باقي ${diffDays} أيام`,
      badgeText: `باقي ${diffDays} أيام`,
      state: diffDays <= 5 ? 'urgent' : 'active',
      endDate: parsedEnd.formatted,
    };
  }
  return {
    days: diffDays,
    label: `باقي ${diffDays} يوماً`,
    badgeText: `باقي ${diffDays} يوماً`,
    state: 'active',
    endDate: parsedEnd.formatted,
  };
}

export function generateCertificateVerificationCode(seed?: string, now: Date = new Date()): string {
  const year = now.getFullYear();
  const cleanSeed = String(seed || '');
  let hash = 2166136261;
  for (let i = 0; i < cleanSeed.length; i++) {
    hash ^= cleanSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const seedPart = (hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
  const timePart = (now.getTime() % 1679616).toString(36).toUpperCase().padStart(4, '0').slice(-4);
  return `ALJ-${year}-${seedPart}${timePart}`;
}

export function resolveOpportunityStatus(
  opp: VolunteerOpportunity,
  referenceDate?: Date | string
): {
  code: 'open' | 'filled' | 'expired' | 'closed';
  label: string;
  canApply: boolean;
} {
  if (opp.is_open === false) {
    return { code: 'closed', label: 'مغلقة مؤقتاً', canApply: false };
  }
  const remainingInfo = computeRemainingRegistrationDays(opp, referenceDate);
  if (remainingInfo?.state === 'expired') {
    return { code: 'expired', label: 'انتهى التسجيل', canApply: false };
  }
  const reqCount = Math.max(1, Number(opp.required_volunteers) || 1);
  const regCount = Math.max(0, Number(opp.registered_volunteers) || 0);
  if (regCount >= reqCount) {
    return { code: 'filled', label: 'مكتملة العدد', canApply: false };
  }
  return { code: 'open', label: 'متاحة للتسجيل', canApply: true };
}

export function formatNationalityLabel(opp: Partial<VolunteerOpportunity>): string {
  const req = opp.nationality_requirement;
  if (!req) return '';
  if (req === 'yemeni') return 'الجنسية اليمنية';
  if (req === 'any') return 'أي جنسية';
  if (req === 'custom') return String(opp.custom_nationality || '').trim();
  return '';
}

export function normalizeNationalityToken(val?: string | null): string {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return '';
  if (/(يمن|yemen|ye\b)/i.test(s)) return 'yemeni';
  return s.replace(/\s+/g, ' ');
}

export function isNationalityCompatible(
  applicantNationality: string | null | undefined,
  opp: Partial<VolunteerOpportunity>
): { compatible: boolean; reason?: string } {
  const req = opp.nationality_requirement;
  if (!req || req === 'any') return { compatible: true };

  // إذا كانت جنسية المتقدم غير مسجلة فعلياً، لا نحجبها تعسفياً ولا نختلقها
  const cleanUserNat = String(applicantNationality || '').trim();
  if (!cleanUserNat) return { compatible: true };

  const userToken = normalizeNationalityToken(cleanUserNat);
  if (req === 'yemeni') {
    if (userToken === 'yemeni') return { compatible: true };
    return {
      compatible: false,
      reason: 'هذه الفرصة مخصصة لحاملي الجنسية اليمنية وفق شروط التقديم المعتمدة.',
    };
  }

  if (req === 'custom') {
    const customLabel = String(opp.custom_nationality || '').trim();
    if (!customLabel) return { compatible: true };
    const customTokens = customLabel
      .split(/[,،/|]/)
      .map((item) => normalizeNationalityToken(item))
      .filter(Boolean);
    if (
      customTokens.length === 0 ||
      customTokens.some((tok) => tok === userToken || userToken.includes(tok) || tok.includes(userToken))
    ) {
      return { compatible: true };
    }
    return {
      compatible: false,
      reason: `هذه الفرصة تتطلب الجنسية المحددة: ${customLabel}.`,
    };
  }

  return { compatible: true };
}

export interface OpportunityGenderStats {
  requiredTotal: number;
  registeredTotal: number;
  approvedTotal: number;
  remainingTotal: number;
  maleRequired: number | null;
  femaleRequired: number | null;
  maleApplicants: number;
  femaleApplicants: number;
  unspecifiedApplicants: number;
  maleApproved: number;
  femaleApproved: number;
  unspecifiedApproved: number;
  maleRemaining: number | null;
  femaleRemaining: number | null;
}

export function computeOpportunityGenderStats(
  opp: VolunteerOpportunity,
  applications: VolunteerApplication[]
): OpportunityGenderStats {
  const oppApps = applications.filter((a) => a.opportunity_id === opp.id && a.status !== 'rejected');
  const requiredTotal = Math.max(1, Number(opp.required_volunteers) || 1);

  let maleApplicants = 0;
  let femaleApplicants = 0;
  let unspecifiedApplicants = 0;
  let maleApproved = 0;
  let femaleApproved = 0;
  let unspecifiedApproved = 0;

  for (const app of oppApps) {
    const isApproved = app.status === 'accepted' || app.status === 'completed';
    if (app.applicant_gender === 'male') {
      maleApplicants += 1;
      if (isApproved) maleApproved += 1;
    } else if (app.applicant_gender === 'female') {
      femaleApplicants += 1;
      if (isApproved) femaleApproved += 1;
    } else {
      unspecifiedApplicants += 1;
      if (isApproved) unspecifiedApproved += 1;
    }
  }

  const approvedTotal = Math.max(
    Number(opp.registered_volunteers) || 0,
    maleApproved + femaleApproved + unspecifiedApproved
  );

  let maleRequired: number | null =
    opp.male_count !== undefined && opp.male_count !== null && Number.isFinite(Number(opp.male_count))
      ? Math.max(0, Math.round(Number(opp.male_count)))
      : null;
  let femaleRequired: number | null =
    opp.female_count !== undefined && opp.female_count !== null && Number.isFinite(Number(opp.female_count))
      ? Math.max(0, Math.round(Number(opp.female_count)))
      : null;

  if (opp.required_gender === 'male' && maleRequired === null) {
    maleRequired = requiredTotal;
  } else if (opp.required_gender === 'female' && femaleRequired === null) {
    femaleRequired = requiredTotal;
  }

  return {
    requiredTotal,
    registeredTotal: oppApps.length,
    approvedTotal,
    remainingTotal: Math.max(0, requiredTotal - approvedTotal),
    maleRequired,
    femaleRequired,
    maleApplicants,
    femaleApplicants,
    unspecifiedApplicants,
    maleApproved,
    femaleApproved,
    unspecifiedApproved,
    maleRemaining: maleRequired !== null ? Math.max(0, maleRequired - maleApproved) : null,
    femaleRemaining: femaleRequired !== null ? Math.max(0, femaleRequired - femaleApproved) : null,
  };
}

export function sanitizeVolunteerImageUrl(url?: string | null): string {
  const clean = String(url || '').trim();
  if (!clean || clean === '/logo-reform.svg') return '';
  if (clean.startsWith('blob:')) return '';
  return clean;
}

export function sanitizeVolunteerLocation(raw?: string | null): string {
  let s = String(raw || '').trim();
  if (!s) return '';
  // إزالة عبارات "عن بُعد" / "عن بعد" وما يرتبط بها من أقواس أو "(افتراضي)"
  s = s.replace(/(?:\(\s*)?عن\s*ب[\u064b-\u065f]*ع[\u064b-\u065f]*د\s*(?:\(\s*افتراضي\s*\)\s*)?(?:\))?/gi, '');
  s = s.replace(/\(\s*افتراضي\s*\)/gi, '');
  // تنظيف الفواصل والنقاط والشرطات المتبقية في البداية أو النهاية أو المكررة
  s = s
    .replace(/\s*[./\\|،,-]+\s*(?=$)/g, '')
    .replace(/^[./\\|،,-]+\s*/g, '')
    .replace(/\s*([./\\|،-])\s*\1+\s*/g, ' $1 ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s;
}
