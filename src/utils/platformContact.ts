/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال نقية لتوحيد وتصحيح بيانات التواصل المعتمدة لمنصة الاجتماعية
 */

export const OFFICIAL_PLATFORM_DOMAIN = 'alijtimaiya.com';
export const OFFICIAL_PLATFORM_URL = 'https://alijtimaiya.com';
export const OFFICIAL_PLATFORM_COUNTRY = 'الجمهورية اليمنية';
export const OFFICIAL_PLATFORM_ADDRESS = 'مأرب (مؤقتاً)';
export const OFFICIAL_PLATFORM_EMAIL = 'info@alijtimaiya.com';
export const OFFICIAL_PLATFORM_PHONE = '+967712369214';

const LEGACY_PLATFORM_EMAIL_PATTERNS = [
  /^alljtimaiya@gmail\.com$/i,
  /^alijtimaiya@gmail\.com$/i,
  /^contact@alijtimaiah\.org$/i,
  /^info@alijtimaiah\.org$/i,
  /^contact@alijtimaiya\.org$/i,
  /^info@alijtimaiya\.org$/i,
];

const LEGACY_PLATFORM_HOSTS_REGEX =
  /^(?:www\.)?(?:alijtimaiah\.org|alijtimaiya\.org|al-ejtimaiya\.vercel\.app)$/i;

export interface PlatformContactSource {
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

export interface ResolvedPlatformContactInfo {
  country: string;
  address: string;
  email: string;
  phone: string;
}

/**
 * توحيد النطاق الرسمي للمنصة مع تحويل النطاقات القديمة تلقائياً إلى https://alijtimaiya.com
 */
export function normalizePlatformUrl(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return OFFICIAL_PLATFORM_URL;
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (
      LEGACY_PLATFORM_HOSTS_REGEX.test(parsed.hostname) ||
      parsed.hostname.toLowerCase() === `www.${OFFICIAL_PLATFORM_DOMAIN}` ||
      parsed.hostname.toLowerCase() === OFFICIAL_PLATFORM_DOMAIN
    ) {
      const normalizedPath = parsed.pathname === '/' ? '' : parsed.pathname;
      return `${OFFICIAL_PLATFORM_URL}${normalizedPath}${parsed.search}${parsed.hash}`;
    }
    return trimmed;
  } catch {
    return OFFICIAL_PLATFORM_URL;
  }
}

/**
 * تصحيح البريد الإلكتروني القديم أو الأخطاء الإملائية إلى البريد الرسمي المعتمد info@alijtimaiya.com مع الإبقاء على أي بريد مخصص آخر
 */
export function normalizePlatformEmail(rawEmail?: string | null): string {
  const trimmed = String(rawEmail || '').trim();
  if (!trimmed) return OFFICIAL_PLATFORM_EMAIL;

  if (LEGACY_PLATFORM_EMAIL_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return OFFICIAL_PLATFORM_EMAIL;
  }

  return trimmed;
}

/**
 * توحيد صياغة العنوان المعتمد مع قيمة افتراضية دقيقة (مأرب (مؤقتاً))
 */
export function normalizePlatformAddress(rawAddress?: string | null): string {
  const trimmed = String(rawAddress || '').trim();
  if (!trimmed || trimmed === 'المقر الإداري المعتمد') {
    return OFFICIAL_PLATFORM_ADDRESS;
  }
  return trimmed;
}

/**
 * إرجاع بيانات التواصل المعتمدة بالترتيب الرسمي المعتمد للعرض في التذييل وبقية المنصة
 */
export function resolvePlatformContactInfo(
  source?: PlatformContactSource | null
): ResolvedPlatformContactInfo {
  const rawPhone = String(source?.phone || '').trim();
  return {
    country: OFFICIAL_PLATFORM_COUNTRY,
    address: normalizePlatformAddress(source?.address),
    email: normalizePlatformEmail(source?.email),
    phone: rawPhone || OFFICIAL_PLATFORM_PHONE,
  };
}
