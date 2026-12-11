/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * أداة تنسيق وحل تخصيصات عناوين الأقسام الرئيسية - منصة الاجتماعية
 */

import type React from 'react';
import type { HomeSectionTitleKey, HomeSectionTitleStyle, HomeSectionTitlesConfig, SiteSettings } from '../types/database';

export interface HomeSectionMeta {
  key: HomeSectionTitleKey;
  label: string;
  defaultTitle: string;
  isDarkBg?: boolean;
}

export const HOME_SECTIONS_META: HomeSectionMeta[] = [
  {
    key: 'news_events',
    label: 'الأخبار والفعاليات',
    defaultTitle: 'الأخبار والفعاليات',
  },
  {
    key: 'showcase',
    label: 'المشاريع والمبادرات',
    defaultTitle: 'المشاريع والمبادرات',
  },
  {
    key: 'media_podcast',
    label: 'الأخبار والمقالات',
    defaultTitle: 'الأخبار والمقالات',
    isDarkBg: false,
  },
  {
    key: 'productive_families',
    label: 'سوق الاجتماعية',
    defaultTitle: 'سوق الاجتماعية',
  },
  {
    key: 'volunteering',
    label: 'الفرص',
    defaultTitle: 'الفرص',
  },
  {
    key: 'events',
    label: 'فعاليات وأنشطة قادمة',
    defaultTitle: 'فعاليات وأنشطة قادمة',
  },
  {
    key: 'metrics',
    label: 'عدادات الأثر',
    defaultTitle: 'عدادات الأثر',
    isDarkBg: true,
  },
  {
    key: 'impact',
    label: 'قصص الأثر',
    defaultTitle: 'قصص الأثر',
  },
  {
    key: 'partners',
    label: 'شركاؤنا',
    defaultTitle: 'شركاؤنا',
  },
  {
    key: 'cta',
    label: 'الدعوة للمشاركة',
    defaultTitle: 'كن جزءاً من مسيرة البناء والإصلاح الاجتماعي',
    isDarkBg: true,
  },
  {
    key: 'achievements',
    label: 'إنجازاتنا',
    defaultTitle: 'إنجازاتنا',
  },
];

const LEGACY_SECTION_TITLE_RENAMES: Partial<Record<HomeSectionTitleKey, Record<string, string>>> = {
  showcase: {
    'المشاريع، المبادرات، والحملات الاجتماعية': 'المشاريع والمبادرات',
  },
  productive_families: {
    'سوق الاجتماعية ودعم الأسر المنتجة': 'سوق الاجتماعية',
  },
  metrics: {
    'عدادات الأثر الرقمية المعتمدة': 'عدادات الأثر',
  },
  volunteering: {
    'الفرص التطوعية': 'الفرص',
  },
  events: {
    'الفعاليات والبرامج المجتمعية': 'فعاليات وأنشطة قادمة',
  },
  partners: {
    'شركاؤنا في المسيرة': 'شركاؤنا',
  },
};

export function normalizeLegacySectionTitle(
  key: HomeSectionTitleKey,
  rawText: string | undefined,
  fallbackText: string
): string {
  const trimmed = rawText?.trim();
  if (!trimmed) return fallbackText;
  const legacyMap = LEGACY_SECTION_TITLE_RENAMES[key];
  if (legacyMap && legacyMap[trimmed]) {
    return legacyMap[trimmed];
  }
  return trimmed;
}

export const SECTION_TITLE_SIZE_OPTIONS = [
  { value: 'default', label: 'افتراضي متجاوب (الموصى به)' },
  { value: 'clamp(1.05rem, 2.2vw, 1.25rem)', label: 'صغير مدمج (Small - ~19px)' },
  { value: 'clamp(1.15rem, 2.5vw, 1.5rem)', label: 'متوسط (Medium - ~23px)' },
  { value: 'clamp(1.35rem, 3vw, 1.85rem)', label: 'كبير (Large - ~28px)' },
  { value: 'clamp(1.65rem, 3.8vw, 2.25rem)', label: 'كبير جداً (Extra Large - ~34px)' },
  { value: 'clamp(1.95rem, 4.5vw, 2.75rem)', label: 'ضخم وبارز (Huge - ~42px)' },
];

export const PLATFORM_FONT_OPTIONS = [
  { value: '', label: 'الخط الافتراضي للمنصة (الرسمي)' },
  { value: 'Aref Ruqaa', label: 'خط رقعة/ديواني (Aref Ruqaa) - كلاسيكي وفني' },
  { value: 'Changa', label: 'خط كوفي حاد (Changa) - هندسي وقوي' },
  { value: 'Cairo', label: 'خط القاهرة (Cairo) - موصى به ورسمي' },
  { value: 'Tajawal', label: 'خط تجوال (Tajawal) - هندسي معاصر' },
  { value: 'Almarai', label: 'المراعي (Almarai) - أنيق ومريح للقراءة' },
  { value: 'IBM Plex Sans Arabic', label: 'IBM Plex Sans Arabic - تقني ومحكم' },
  { value: 'Readex Pro', label: 'Readex Pro - عصري وشاب' },
];

export function resolveHomeSectionTitle(
  settingsValue: SiteSettings['value'] | undefined,
  key: HomeSectionTitleKey,
  fallbackText: string
): {
  text: string;
  style: React.CSSProperties;
  hasCustomSize: boolean;
  hasCustomColor: boolean;
} {
  const cfg: HomeSectionTitlesConfig | undefined = settingsValue?.section_titles_style;
  const item: HomeSectionTitleStyle | undefined = cfg?.[key];

  const text = normalizeLegacySectionTitle(key, item?.text, fallbackText);
  const font = item?.font?.trim() || cfg?.global_font?.trim() || '';
  const size =
    item?.size && item.size !== 'default'
      ? item.size
      : cfg?.global_size && cfg.global_size !== 'default'
        ? cfg.global_size
        : '';
  const color = item?.color?.trim() || cfg?.global_color?.trim() || '';

  const style: React.CSSProperties = {};
  if (font) {
    style.fontFamily = `'${font}', system-ui, sans-serif`;
  }
  if (size) {
    style.fontSize = size;
  }
  if (color) {
    style.color = color;
  }

  return {
    text,
    style,
    hasCustomSize: Boolean(size),
    hasCustomColor: Boolean(color),
  };
}
