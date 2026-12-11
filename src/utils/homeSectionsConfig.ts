/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * السجل الموحد لأقسام المنصة، خيارات إظهار/إخفاء الأقسام الفرعية، وإعادة ترتيب أقسام الصفحة الرئيسية
 */

export type HomeBodySectionId =
  | 'campaigns_bar'
  | 'featured_news'
  | 'news_events'
  | 'showcase'
  | 'between_ads'
  | 'media_podcast'
  | 'social_photos'
  | 'productive_families'
  | 'metrics'
  | 'volunteering'
  | 'events'
  | 'impact'
  | 'partners'
  | 'cta'
  | 'achievements';

export const DEFAULT_HOME_SECTIONS_ORDER: ReadonlyArray<HomeBodySectionId> = [
  'campaigns_bar',
  'featured_news',
  'news_events',
  'showcase',
  'between_ads',
  'media_podcast',
  'social_photos',
  'productive_families',
  'metrics',
  'volunteering',
  'events',
  'impact',
  'partners',
  'cta',
  'achievements',
];

export const HOME_BODY_SECTION_META: Record<
  HomeBodySectionId,
  { label: string; desc: string; settingKey: string }
> = {
  campaigns_bar: {
    label: 'شريط أخبار الاجتماعية والحملات',
    desc: 'الشريط المتحرك للأخبار والتنبيهات وحملات التبرع المباشرة',
    settingKey: 'show_campaigns_bar',
  },
  featured_news: {
    label: 'بطاقة الخبر الرئيسية (السلايدر)',
    desc: 'العرض الرئيسي المتحرك للأخبار والمواد الإعلامية المميزة أسفل الشريط',
    settingKey: 'show_featured_news_section',
  },
  news_events: {
    label: 'قسم الأخبار والفعاليات',
    desc: 'أحدث الأخبار والبيانات والتغطيات والفعاليات القادمة قبل المشاريع',
    settingKey: 'show_news_events_section',
  },
  showcase: {
    label: 'قسم استعراض المشاريع والمبادرات',
    desc: 'استعراض البرامج والمشاريع والمبادرات المجتمعية ببطاقات تفاعلية',
    settingKey: 'show_showcase_section',
  },
  between_ads: {
    label: 'الفاصل الإعلاني بين الأقسام',
    desc: 'مساحة الإعلانات والفرص الترويجية الوسطية بين المشاريع والمنبر الإعلامي',
    settingKey: 'show_between_ads_banner',
  },
  media_podcast: {
    label: 'قسم منبر الاجتماعية (الإعلام والتوعية)',
    desc: 'مقالات الرأي، الريلز، الفيديو، الإنفوجرافيك وبودكاست المنصة',
    settingKey: 'show_media_podcast_section',
  },
  social_photos: {
    label: 'قسم صور الاجتماعية',
    desc: 'معرض الصور الميدانية والتوثيقية (Bento Photography Gallery)',
    settingKey: 'show_social_photos_section',
  },
  productive_families: {
    label: 'قسم سوق الاجتماعية والأسر المنتجة',
    desc: 'معرض منتجات الأسر التنموية وفرص التمكين الاقتصادي والإنتاج',
    settingKey: 'show_productive_families_section',
  },
  metrics: {
    label: 'عدادات الأثر الرقمية',
    desc: 'إحصائيات المبالغ المحققة، أعداد المستفيدين، وساعات التطوع الموثقة',
    settingKey: 'show_metrics_section',
  },
  volunteering: {
    label: 'قسم الفرص التطوعية',
    desc: 'بطاقات استعراض الفرص التطوعية والانضمام الميداني المباشر',
    settingKey: 'show_volunteering_section',
  },
  events: {
    label: 'قسم فعاليات وأنشطة قادمة',
    desc: 'جدول الفعاليات والورش الميدانية والأنشطة المجتمعية المرتقبة',
    settingKey: 'show_events_section',
  },
  impact: {
    label: 'قسم قصص وملخصات الأثر',
    desc: 'استعراض قصص النجاح والتحول الإيجابي في حياة المستفيدين والمجتمع',
    settingKey: 'show_impact_summary',
  },
  partners: {
    label: 'قسم الشركاء ورعاة الخير',
    desc: 'شبكة الشركاء المؤسسيين والجهات الداعمة وبطاقة دعوة الشراكة',
    settingKey: 'show_partners_section',
  },
  cta: {
    label: 'قسم دعوة للمشاركة والانضمام',
    desc: 'الشريط الختامي للدعوة إلى الانضمام والمشاركة في مسيرة البناء',
    settingKey: 'show_cta_section',
  },
  achievements: {
    label: 'قسم إنجازاتنا والمخرجات المعتمدة',
    desc: 'سجل المخرجات المعتمدة والتقارير الدورية لنتائج العمل المؤسسي',
    settingKey: 'show_achievements_section',
  },
};

export type MediaSubSectionKey =
  | 'show_media_sub_articles'
  | 'show_media_sub_reels'
  | 'show_media_sub_videos'
  | 'show_media_sub_infographics'
  | 'show_media_sub_podcast';

export const MEDIA_SUB_SECTION_TOGGLES: ReadonlyArray<{
  key: MediaSubSectionKey;
  label: string;
  desc: string;
}> = [
  {
    key: 'show_media_sub_articles',
    label: 'كتابات ومقالات الرأي',
    desc: 'إظهار شريط المقالات وكتابات الرأي داخل منبر الاجتماعية',
  },
  {
    key: 'show_media_sub_reels',
    label: 'فيديوهات الريلز القصيرة',
    desc: 'إظهار شريط الفيديوهات العمودية السريعة (Reels)',
  },
  {
    key: 'show_media_sub_videos',
    label: 'مكتبة الفيديو والتوثيق',
    desc: 'إظهار شريط الفيديوهات والتغطيات المرئية',
  },
  {
    key: 'show_media_sub_infographics',
    label: 'الإنفوجرافيك والتصاميم',
    desc: 'إظهار شريط بطاقات الإنفوجرافيك والملصقات التوعوية',
  },
  {
    key: 'show_media_sub_podcast',
    label: 'البودكاست والصوتيات',
    desc: 'إظهار شريط الحلقات الصوتية وبودكاست المنصة',
  },
];

const KNOWN_SECTION_SET = new Set<string>(DEFAULT_HOME_SECTIONS_ORDER);

export function normalizeHomeSectionsOrder(rawOrder?: ReadonlyArray<string> | null): HomeBodySectionId[] {
  const seen = new Set<HomeBodySectionId>();
  const result: HomeBodySectionId[] = [];

  if (Array.isArray(rawOrder)) {
    for (const item of rawOrder) {
      const clean = String(item || '').trim() as HomeBodySectionId;
      if (KNOWN_SECTION_SET.has(clean) && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
  }

  for (const fallback of DEFAULT_HOME_SECTIONS_ORDER) {
    if (!seen.has(fallback)) {
      seen.add(fallback);
      result.push(fallback);
    }
  }

  return result;
}

export function moveHomeSectionByStep(
  order: ReadonlyArray<string>,
  sectionId: HomeBodySectionId,
  direction: 'up' | 'down'
): HomeBodySectionId[] {
  const normalized = normalizeHomeSectionsOrder(order);
  const idx = normalized.indexOf(sectionId);
  if (idx === -1) return normalized;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= normalized.length) return normalized;

  const copy = [...normalized];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}

export function reorderHomeSectionIds(
  order: ReadonlyArray<string>,
  sourceId: HomeBodySectionId,
  targetId: HomeBodySectionId
): HomeBodySectionId[] {
  const normalized = normalizeHomeSectionsOrder(order);
  if (sourceId === targetId) return normalized;
  const fromIdx = normalized.indexOf(sourceId);
  const toIdx = normalized.indexOf(targetId);
  if (fromIdx === -1 || toIdx === -1) return normalized;

  const copy = [...normalized];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

export function isMediaContentTypeVisible(
  typeKey: string,
  settingsValue?: Record<string, any> | null
): boolean {
  const val = settingsValue || {};
  const clean = String(typeKey || '').trim().toLowerCase();
  if (clean === 'article') return val.show_media_sub_articles !== false;
  if (clean === 'video' || clean === 'livestream') return val.show_media_sub_videos !== false;
  if (clean === 'infographic') return val.show_media_sub_infographics !== false;
  if (clean === 'podcast') return val.show_media_sub_podcast !== false;
  return true;
}
