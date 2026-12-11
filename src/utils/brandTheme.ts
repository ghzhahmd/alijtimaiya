/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * نظام الألوان الرسمي المطابق لهوية شعار منصة «الاجتماعية»
 * القيم مستخلصة بدقة من الشعار الرسمي للمنصة:
 * - الأزرق الملكي الحيوي للشعار: #0956e8
 * - الأزرق الملكي المتوسط والعميق للخلفيات والبنرات والفوتر: #0742b5 / #06328a / #05276b
 * - الذهبي للشعار مع تباين متزن: #c59b27 / #d49f2a / #e5b842
 * - الأبيض والرمادي الفاتح النظيف للخلفيات: #ffffff / #f8fafc
 */

export const LOGO_BRAND_COLORS = {
  PRIMARY_BLUE: '#0956e8',
  PRIMARY_BLUE_DARK: '#063fb0',
  PRIMARY_BLUE_LIGHT: '#2b72f6',
  BLUE_MID: '#0742b5',
  BLUE_DEEP: '#06328a',
  BLUE_SURFACE: '#05276b',
  GOLD: '#c59b27',
  GOLD_LOGO: '#d49f2a',
  GOLD_DARK: '#a07c1b',
  GOLD_LIGHT: '#e5b842',
  NAVY_DEEP: '#06328a',
  NAVY_MID: '#0742b5',
  IVORY: '#f8fafc',
} as const;

export const LEGACY_DEFAULT_PRIMARY = '#0d5cde';

const HEX_6_RE = /^#[0-9a-f]{6}$/i;

export function isValidHexColor(value?: string | null): value is string {
  return typeof value === 'string' && HEX_6_RE.test(value.trim());
}

/**
 * يرجع اللون الرئيسي الفعّال:
 * - إذا كان الإعداد فارغاً أو لا يزال يحمل القيمة الافتراضية القديمة (#0d5cde)،
 *   يُعتمد اللون الأزرق الملكي المطابق لشعار «الاجتماعية» (#0956e8).
 * - إذا اختار مدير المنصة لوناً مخصصاً آخر، يتم احترام اختياره.
 */
export function resolveEffectivePrimaryColor(configured?: string | null): string {
  const trimmed = typeof configured === 'string' ? configured.trim() : '';
  if (!isValidHexColor(trimmed)) {
    return LOGO_BRAND_COLORS.PRIMARY_BLUE;
  }
  if (trimmed.toLowerCase() === LEGACY_DEFAULT_PRIMARY) {
    return LOGO_BRAND_COLORS.PRIMARY_BLUE;
  }
  return trimmed;
}

export function resolveEffectiveAccentColor(configured?: string | null): string {
  const trimmed = typeof configured === 'string' ? configured.trim() : '';
  if (!isValidHexColor(trimmed)) {
    return LOGO_BRAND_COLORS.GOLD;
  }
  return trimmed;
}

export interface StyleTarget {
  setProperty: (name: string, value: string) => void;
  removeProperty: (name: string) => void;
}

/**
 * تطبيق متغيرات CSS الرسمية وتدرجات Tailwind Blue/Amber بحيث تتناغم
 * كافة الأزرار والروابط والخلفيات مع اللون الرئيسي للشعار.
 */
export function applyBrandThemeVariables(
  rootStyle: StyleTarget,
  configuredPrimary?: string | null,
  configuredAccent?: string | null
): { primary: string; accent: string } {
  const primary = resolveEffectivePrimaryColor(configuredPrimary);
  const accent = resolveEffectiveAccentColor(configuredAccent);

  rootStyle.setProperty('--brand-blue', primary);
  rootStyle.setProperty('--brand-blue-dark', `color-mix(in srgb, ${primary} 76%, black)`);
  rootStyle.setProperty('--brand-blue-light', `color-mix(in srgb, ${primary} 82%, white)`);
  rootStyle.setProperty('--brand-blue-mid', LOGO_BRAND_COLORS.BLUE_MID);
  rootStyle.setProperty('--brand-blue-deep', LOGO_BRAND_COLORS.BLUE_DEEP);
  rootStyle.setProperty('--brand-gold', accent);

  rootStyle.setProperty('--color-blue-500', `color-mix(in srgb, ${primary} 86%, white)`);
  rootStyle.setProperty('--color-blue-600', primary);
  rootStyle.setProperty('--color-blue-700', `color-mix(in srgb, ${primary} 88%, black)`);
  rootStyle.setProperty('--color-blue-800', `color-mix(in srgb, ${primary} 72%, black)`);
  rootStyle.setProperty('--color-blue-900', `color-mix(in srgb, ${primary} 54%, black)`);

  if (accent.toLowerCase() !== LOGO_BRAND_COLORS.GOLD.toLowerCase()) {
    rootStyle.setProperty('--color-amber-300', `color-mix(in srgb, ${accent} 70%, white)`);
    rootStyle.setProperty('--color-amber-400', `color-mix(in srgb, ${accent} 88%, white)`);
    rootStyle.setProperty('--color-amber-500', accent);
    rootStyle.setProperty('--color-amber-600', `color-mix(in srgb, ${accent} 85%, black)`);
  } else {
    rootStyle.removeProperty('--color-amber-300');
    rootStyle.removeProperty('--color-amber-400');
    rootStyle.removeProperty('--color-amber-500');
    rootStyle.removeProperty('--color-amber-600');
  }

  return { primary, accent };
}
