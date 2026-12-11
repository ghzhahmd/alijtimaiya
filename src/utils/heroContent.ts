/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لحل نصوص قسم الواجهة الرئيسية (Hero) ودمج إعدادات المنصة المشتركة
 */

import { normalizePlatformAddress, normalizePlatformEmail } from './platformContact';

export interface HeroTextSource {
  hero_title?: string | null;
  hero_subtitle?: string | null;
  hero_description?: string | null;
  show_hero_description?: boolean;
}

export interface ResolvedHeroTexts {
  title: string;
  showTitle: boolean;
  subtitle: string;
  showSubtitle: boolean;
  description: string;
  showDescription: boolean;
  hasAnyText: boolean;
}

/**
 * يعرض كل نص في واجهة الهيرو فقط إذا أدخل الأدمن نصاً فعلياً غير فارغ بعد إزالة المسافات،
 * ويُخفيه تماماً بدون أي نص افتراضي بديل إذا كان فارغاً أو ممسوحاً.
 */
export function resolveHeroTexts(source?: HeroTextSource | null): ResolvedHeroTexts {
  const title = typeof source?.hero_title === 'string' ? source.hero_title.trim() : '';
  const subtitle = typeof source?.hero_subtitle === 'string' ? source.hero_subtitle.trim() : '';
  const description = typeof source?.hero_description === 'string' ? source.hero_description.trim() : '';

  const showTitle = title.length > 0;
  const showSubtitle = subtitle.length > 0;
  const showDescription = source?.show_hero_description !== false && description.length > 0;

  return {
    title,
    showTitle,
    subtitle,
    showSubtitle,
    description,
    showDescription,
    hasAnyText: showTitle || showSubtitle || showDescription,
  };
}

export interface SiteSettingRowLike {
  id?: string;
  key?: string;
  value?: Record<string, any> | null;
  updated_at?: string | null;
}

/**
 * دمج صفوف الإعدادات السحابية (general / platform_identity / seo_defaults) مع القيم الافتراضية
 * مع احترام أحدث تعديل زمني وأولوية الهوية المعتمدة والحفاظ على القيم النصية الفارغة المتعمدة ("").
 */
export function mergeCloudSiteSettingsValue(
  baseDefaultValue: Record<string, any>,
  rows: SiteSettingRowLike[]
): {
  mergedValue: Record<string, any>;
  id?: string;
  updated_at?: string;
} {
  const identityRow = rows.find((r) => r?.key === 'platform_identity');
  const generalRow = rows.find((r) => r?.key === 'general');
  const seoRow = rows.find((r) => r?.key === 'seo_defaults');

  const identityMs = identityRow?.updated_at ? Date.parse(identityRow.updated_at) || 0 : 0;
  const generalMs = generalRow?.updated_at ? Date.parse(generalRow.updated_at) || 0 : 0;

  let mergedValue: Record<string, any> = { ...baseDefaultValue };

  // ترتيب الدمج يضمن تغلب الصف الأحدث في حال اختلاف التوقيت، وأولوية platform_identity عند التساوي
  if (generalMs > identityMs) {
    if (identityRow?.value && typeof identityRow.value === 'object') {
      mergedValue = { ...mergedValue, ...identityRow.value };
    }
    if (generalRow?.value && typeof generalRow.value === 'object') {
      mergedValue = { ...mergedValue, ...generalRow.value };
    }
  } else {
    if (generalRow?.value && typeof generalRow.value === 'object') {
      mergedValue = { ...mergedValue, ...generalRow.value };
    }
    if (identityRow?.value && typeof identityRow.value === 'object') {
      mergedValue = { ...mergedValue, ...identityRow.value };
    }
  }

  if (seoRow?.value && typeof seoRow.value === 'object') {
    if (seoRow.value.meta_title && !mergedValue.meta_title) {
      mergedValue.meta_title = seoRow.value.meta_title;
    }
    if (seoRow.value.meta_description && !mergedValue.meta_description) {
      mergedValue.meta_description = seoRow.value.meta_description;
    }
  }

  if (typeof mergedValue.email === 'string') {
    mergedValue.email = normalizePlatformEmail(mergedValue.email);
  }
  if (
    mergedValue.address === undefined ||
    mergedValue.address === null ||
    String(mergedValue.address).trim() === '' ||
    String(mergedValue.address).trim() === 'المقر الإداري المعتمد'
  ) {
    mergedValue.address = normalizePlatformAddress(mergedValue.address);
  }

  const latestMs = Math.max(identityMs, generalMs);
  const latestUpdatedAt =
    identityMs >= generalMs
      ? identityRow?.updated_at || generalRow?.updated_at || undefined
      : generalRow?.updated_at || identityRow?.updated_at || undefined;

  return {
    mergedValue,
    id: identityRow?.id || generalRow?.id,
    updated_at: latestMs > 0 && latestUpdatedAt ? latestUpdatedAt : identityRow?.updated_at || generalRow?.updated_at || undefined,
  };
}
