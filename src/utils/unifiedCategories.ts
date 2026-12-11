/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * المصدر الموحد للتصنيفات الموضوعية (Unified Categories Single Source of Truth)
 * يربط جدول `public.categories` بإعدادات العرض والنطاقات والألوان في `site_settings` (`unified_categories_config`)
 * لضمان توحيد التصنيفات عبر: شريط الأخبار والعاجل، الإعلام والتوعية، الصفحات، والمشاريع.
 */

import type { Category, CategoryModule } from '../types/database';
import type {
  NewsTickerCategoryColor,
  NewsTickerCustomCategory,
  NewsTickerSettings,
} from '../types/phase2';
import {
  normalizeArabicCategoryText,
  TICKER_CATEGORY_COLOR_PALETTE,
} from './newsTickerHelpers';

export type UnifiedCategoryGroup = 'priority' | 'news_field' | 'community_dev';

export type UnifiedCategoryScope = 'ticker' | 'awareness' | 'projects' | 'pages';

export type UnifiedCategoryColor = NewsTickerCategoryColor;

export interface UnifiedCategoryMetadata {
  group?: UnifiedCategoryGroup;
  color?: UnifiedCategoryColor;
  scopes?: UnifiedCategoryScope[];
  is_breaking?: boolean;
  breaking_kind?: 'urgent' | 'important' | null;
  default_badge?: string;
  default_action_url?: string;
}

export interface UnifiedCategoriesConfig {
  items: Record<string, UnifiedCategoryMetadata>;
  updated_at?: string;
}

export interface CanonicalUnifiedCategorySpec {
  id: string;
  name: string;
  slug: string;
  module: CategoryModule;
  group: UnifiedCategoryGroup;
  color: UnifiedCategoryColor;
  scopes: UnifiedCategoryScope[];
  is_breaking: boolean;
  breaking_kind: 'urgent' | 'important' | null;
  default_badge: string;
  default_action_url: string;
  sort_order: number;
  description: string;
  aliases: string[];
}

export interface UnifiedCategoryItem extends Category {
  group: UnifiedCategoryGroup;
  color: UnifiedCategoryColor;
  scopes: UnifiedCategoryScope[];
  is_breaking: boolean;
  breaking_kind: 'urgent' | 'important' | null;
  default_badge: string;
  default_action_url: string;
  is_canonical: boolean;
  canonical_slug: string;
}

export const UNIFIED_CATEGORY_GROUPS: ReadonlyArray<{
  key: UnifiedCategoryGroup;
  label: string;
  shortLabel: string;
  description: string;
  accentClass: string;
  headerBgClass: string;
}> = [
  {
    key: 'priority',
    label: 'أ) تصنيفات الأولوية والحالة',
    shortLabel: 'الأولوية والحالة',
    description: 'مخصصة لشريط الأخبار والعاجل العلوي والبيانات الرسمية العاجلة والهامة',
    accentClass: 'bg-rose-50 text-rose-800 border-rose-200',
    headerBgClass: 'from-rose-50/90 to-amber-50/50 border-rose-200/80',
  },
  {
    key: 'news_field',
    label: 'ب) التصنيفات الإخبارية والميدانية',
    shortLabel: 'الإخبارية والميدانية',
    description: 'تصنيفات مشتركة بين شريط الأخبار، قسم الإعلام والتوعية، وصفحات المنصة',
    accentClass: 'bg-blue-50 text-blue-800 border-blue-200',
    headerBgClass: 'from-blue-50/90 to-sky-50/60 border-blue-200/80',
  },
  {
    key: 'community_dev',
    label: 'ج) التصنيفات المجتمعية والتنموية',
    shortLabel: 'المجتمعية والتنموية',
    description: 'تصنيفات مشتركة بين شريط الأخبار، الإعلام والتوعية، والمشاريع والمبادرات',
    accentClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    headerBgClass: 'from-emerald-50/90 to-cyan-50/60 border-emerald-200/80',
  },
];

export const UNIFIED_CATEGORY_SCOPES: ReadonlyArray<{
  key: UnifiedCategoryScope;
  label: string;
  shortLabel: string;
  badgeClass: string;
}> = [
  {
    key: 'ticker',
    label: 'شريط الأخبار والعاجل',
    shortLabel: 'الشريط',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    key: 'awareness',
    label: 'الإعلام والتوعية',
    shortLabel: 'الإعلام',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    key: 'projects',
    label: 'المشاريع والمبادرات',
    shortLabel: 'المشاريع',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    key: 'pages',
    label: 'الصفحات والمحتوى العام',
    shortLabel: 'الصفحات',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
];

export const CANONICAL_UNIFIED_CATEGORIES: ReadonlyArray<CanonicalUnifiedCategorySpec> = [
  // أ) تصنيفات الأولوية والحالة (لشريط الأخبار والعاجل)
  {
    id: 'cat-unified-urgent',
    name: 'عاجل',
    slug: 'urgent',
    module: 'news_ticker',
    group: 'priority',
    color: 'rose',
    scopes: ['ticker'],
    is_breaking: true,
    breaking_kind: 'urgent',
    default_badge: 'عاجل',
    default_action_url: '/news-events',
    sort_order: 1,
    description: 'يفعّل شريط الأخبار العاجلة العلوي تلقائياً باللون الأحمر',
    aliases: ['خبر عاجل', 'عاجله', 'عاجلة', 'breaking', 'urgent', 'flash'],
  },
  {
    id: 'cat-unified-important',
    name: 'هام',
    slug: 'important',
    module: 'news_ticker',
    group: 'priority',
    color: 'amber',
    scopes: ['ticker'],
    is_breaking: true,
    breaking_kind: 'important',
    default_badge: 'هام',
    default_action_url: '/news-events',
    sort_order: 2,
    description: 'يفعّل شريط الأخبار العاجلة/الهامة العلوي بتنبيه مخصص',
    aliases: ['هامه', 'هامة', 'مهم', 'مهمه', 'مهمة', 'important'],
  },
  {
    id: 'cat-unified-announcement',
    name: 'إعلان',
    slug: 'news',
    module: 'news_ticker',
    group: 'priority',
    color: 'blue',
    scopes: ['ticker', 'awareness', 'pages'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'إعلان',
    default_action_url: '/news-events',
    sort_order: 3,
    description: 'الإعلانات والبيانات الرسمية والتعميمات على المنصة',
    aliases: ['اعلان', 'خبر رسمي', 'خبر رسمي / اعلان', 'اعلانات', 'الاخبار والمستجدات', 'news'],
  },

  // ب) التصنيفات الإخبارية والميدانية (مشتركة بين الشريط والإعلام والصفحات)
  {
    id: 'cat-unified-yemen-news',
    name: 'أخبار اليمن',
    slug: 'yemen-news',
    module: 'articles',
    group: 'news_field',
    color: 'blue',
    scopes: ['ticker', 'awareness', 'pages'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'أخبار اليمن',
    default_action_url: '/news-events',
    sort_order: 4,
    description: 'الأخبار والتغطيات المحلية والميدانية داخل اليمن',
    aliases: ['اخبار اليمن', 'اليمن', 'yemen-news', 'cat_yemen'],
  },
  {
    id: 'cat-unified-world-news',
    name: 'أخبار العالم',
    slug: 'world-news',
    module: 'articles',
    group: 'news_field',
    color: 'indigo',
    scopes: ['ticker', 'awareness', 'pages'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'أخبار العالم',
    default_action_url: '/news-events',
    sort_order: 5,
    description: 'الأخبار والتطورات الإقليمية والدولية (يشمل التصنيف السابق: دولية)',
    aliases: ['اخبار العالم', 'دوليه', 'دولية', 'اخبار دوليه', 'عالميه', 'world-news'],
  },
  {
    id: 'cat-unified-events-activities',
    name: 'الفعاليات والأنشطة',
    slug: 'events-activities',
    module: 'articles',
    group: 'news_field',
    color: 'cyan',
    scopes: ['ticker', 'awareness', 'pages'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'الفعاليات والأنشطة',
    default_action_url: '/news-events',
    sort_order: 6,
    description: 'الفعاليات، الندوات، البرامج والأنشطة الميدانية (يشمل: الفعاليات والبرامج)',
    aliases: [
      'الفعاليات والانشطه',
      'الفعاليات والبرامج',
      'فعاليات وانشطه',
      'فعاليات',
      'events',
      'events-activities',
    ],
  },
  {
    id: 'cat-unified-reports-docs',
    name: 'تقارير ووثائق',
    slug: 'reports-docs',
    module: 'media',
    group: 'news_field',
    color: 'slate',
    scopes: ['ticker', 'awareness', 'pages'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'تقارير ووثائق',
    default_action_url: '/news-events',
    sort_order: 7,
    description: 'التقارير الميدانية والوثائق والإصدارات (يشمل: تقارير، التقارير والوثائق)',
    aliases: ['تقارير ووثائق', 'التقارير والوثائق', 'تقارير', 'التقارير', 'reports', 'reports-docs'],
  },

  // ج) التصنيفات المجتمعية والتنموية (مشتركة بين الشريط والإعلام والمشاريع)
  {
    id: 'cat-unified-community-awareness',
    name: 'توعية مجتمعية',
    slug: 'general',
    module: 'awareness',
    group: 'community_dev',
    color: 'blue',
    scopes: ['ticker', 'awareness', 'projects', 'pages'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'توعية مجتمعية',
    default_action_url: '/news-events',
    sort_order: 8,
    description: 'مواد التوعية المجتمعية والتثقيف والمقالات العامة',
    aliases: ['توعيه مجتمعيه', 'خبر عام', 'توعيه', 'general', 'awareness', 'community-awareness'],
  },
  {
    id: 'cat-unified-campaign',
    name: 'حملة جارية',
    slug: 'campaign',
    module: 'campaigns',
    group: 'community_dev',
    color: 'amber',
    scopes: ['ticker', 'awareness', 'projects'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'حملة جارية',
    default_action_url: '#showcase-section',
    sort_order: 9,
    description: 'الحملات الاجتماعية والإغاثية الجارية على المنصة',
    aliases: ['حمله جاريه', 'حملات', 'حمله', 'campaign', 'campaigns'],
  },
  {
    id: 'cat-unified-initiative',
    name: 'مبادرة مجتمعية',
    slug: 'initiative',
    module: 'initiatives',
    group: 'community_dev',
    color: 'emerald',
    scopes: ['ticker', 'awareness', 'projects', 'pages'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'مبادرة مجتمعية',
    default_action_url: '#showcase-section',
    sort_order: 10,
    description: 'المبادرات المجتمعية والمؤسسية (يشمل: المبادرات المؤسسية)',
    aliases: [
      'مبادره مجتمعيه',
      'المبادرات المؤسسيه',
      'مبادرات',
      'مبادره',
      'initiative',
      'initiatives',
    ],
  },
  {
    id: 'cat-unified-project',
    name: 'مشروع تنموي',
    slug: 'project',
    module: 'projects',
    group: 'community_dev',
    color: 'cyan',
    scopes: ['ticker', 'awareness', 'projects'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'مشروع تنموي',
    default_action_url: '#showcase-section',
    sort_order: 11,
    description: 'المشاريع التنموية والبرامج المستدامة',
    aliases: ['مشروع تنموي', 'مشاريع تنمويه', 'المشاريع التنمويه', 'مشاريع', 'project', 'projects'],
  },
  {
    id: 'cat-unified-impact-maker',
    name: 'وسام الاجتماعية / صانع أثر',
    slug: 'impact_maker',
    module: 'awareness',
    group: 'community_dev',
    color: 'purple',
    scopes: ['ticker', 'awareness', 'projects'],
    is_breaking: false,
    breaking_kind: null,
    default_badge: 'وسام الاجتماعية',
    default_action_url: '/impact',
    sort_order: 12,
    description: 'قصص وتكريمات صنّاع الأثر المجتمعي ووسام الاجتماعية',
    aliases: ['وسام الاجتماعيه / صانع اثر', 'وسام الاجتماعيه', 'صانع اثر', 'صناع الاثر', 'impact_maker'],
  },
];

const CANONICAL_ALIAS_LOOKUP: ReadonlyMap<string, CanonicalUnifiedCategorySpec> = (() => {
  const map = new Map<string, CanonicalUnifiedCategorySpec>();
  for (const spec of CANONICAL_UNIFIED_CATEGORIES) {
    const keys = [spec.slug, spec.name, spec.default_badge, ...spec.aliases];
    for (const key of keys) {
      const norm = normalizeArabicCategoryText(key);
      if (norm) map.set(norm, spec);
      const rawLower = String(key || '').trim().toLowerCase();
      if (rawLower) map.set(rawLower, spec);
    }
  }
  return map;
})();

export function findCanonicalSpec(rawNameOrSlug?: unknown): CanonicalUnifiedCategorySpec | null {
  if (typeof rawNameOrSlug !== 'string') return null;
  const trimmed = rawNameOrSlug.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const norm = normalizeArabicCategoryText(trimmed);
  return CANONICAL_ALIAS_LOOKUP.get(lower) || CANONICAL_ALIAS_LOOKUP.get(norm) || null;
}

export function normalizeLegacyCategoryName(rawName?: unknown): string {
  if (typeof rawName !== 'string') return 'توعية مجتمعية';
  const trimmed = rawName.trim();
  if (!trimmed) return 'توعية مجتمعية';
  const canonical = findCanonicalSpec(trimmed);
  return canonical ? canonical.name : trimmed;
}

export function inferDefaultScopesForModule(moduleKey?: unknown): UnifiedCategoryScope[] {
  const mod = String(moduleKey || '').trim().toLowerCase();
  if (mod === 'news_ticker') return ['ticker'];
  if (mod === 'news' || mod === 'articles') return ['ticker', 'awareness', 'pages'];
  if (mod === 'awareness') return ['ticker', 'awareness', 'projects'];
  if (mod === 'projects' || mod === 'initiatives' || mod === 'campaigns') return ['ticker', 'awareness', 'projects'];
  if (mod === 'media') return ['awareness', 'pages'];
  if (mod === 'pages') return ['pages', 'awareness'];
  if (mod === 'products') return ['projects'];
  return ['ticker', 'awareness', 'pages'];
}

export function inferDefaultGroupForCategory(
  cat: Pick<Category, 'name' | 'slug' | 'module'>,
  meta?: UnifiedCategoryMetadata | null
): UnifiedCategoryGroup {
  if (meta?.group === 'priority' || meta?.group === 'news_field' || meta?.group === 'community_dev') {
    return meta.group;
  }
  const canonical = findCanonicalSpec(cat.slug) || findCanonicalSpec(cat.name);
  if (canonical) return canonical.group;

  const mod = String(cat.module || '').trim().toLowerCase();
  if (mod === 'news_ticker') return 'priority';
  if (mod === 'projects' || mod === 'initiatives' || mod === 'campaigns' || mod === 'products') {
    return 'community_dev';
  }
  return 'news_field';
}

export function inferDefaultColorForCategory(
  cat: Pick<Category, 'name' | 'slug' | 'module'>,
  meta?: UnifiedCategoryMetadata | null
): UnifiedCategoryColor {
  if (meta?.color && meta.color in TICKER_CATEGORY_COLOR_PALETTE) {
    return meta.color;
  }
  const canonical = findCanonicalSpec(cat.slug) || findCanonicalSpec(cat.name);
  if (canonical) return canonical.color;

  const mod = String(cat.module || '').trim().toLowerCase();
  if (mod === 'campaigns') return 'amber';
  if (mod === 'initiatives') return 'emerald';
  if (mod === 'projects') return 'cyan';
  if (mod === 'media') return 'purple';
  if (mod === 'news_ticker') return 'rose';
  return 'blue';
}

export function lookupCategoryMetadata(
  cat: Pick<Category, 'id' | 'slug' | 'name'>,
  config?: Partial<UnifiedCategoriesConfig> | null
): UnifiedCategoryMetadata | null {
  const items = config?.items;
  if (!items || typeof items !== 'object') return null;

  const candidates = [
    cat.slug,
    cat.id,
    cat.name,
    String(cat.slug || '').trim().toLowerCase(),
    normalizeArabicCategoryText(cat.name),
  ].filter(Boolean) as string[];

  for (const key of candidates) {
    if (items[key] && typeof items[key] === 'object') {
      return items[key];
    }
  }
  return null;
}

export function resolvePrimaryModuleForScopes(
  scopes: readonly UnifiedCategoryScope[],
  fallbackModule?: CategoryModule
): CategoryModule {
  if (fallbackModule && !['news_ticker', 'articles', 'awareness', 'pages', 'projects', 'media'].includes(String(fallbackModule))) {
    return fallbackModule;
  }
  if (scopes.includes('ticker') && scopes.length === 1) return 'news_ticker';
  if (scopes.includes('awareness') && !scopes.includes('projects')) return 'articles';
  if (scopes.includes('projects')) return 'projects';
  if (scopes.includes('ticker')) return 'news_ticker';
  if (scopes.includes('pages')) return 'pages';
  return fallbackModule || 'articles';
}

export function categoryMatchesScope(
  cat: UnifiedCategoryItem,
  scope: UnifiedCategoryScope | string
): boolean {
  if (cat.scopes.includes(scope as UnifiedCategoryScope)) return true;
  const mod = String(cat.module || '').trim().toLowerCase();
  if (scope === 'ticker') {
    return mod === 'news_ticker' || mod === 'news';
  }
  if (scope === 'awareness') {
    return mod === 'awareness' || mod === 'articles' || mod === 'news';
  }
  if (scope === 'projects') {
    return mod === 'projects' || mod === 'initiatives' || mod === 'campaigns';
  }
  if (scope === 'pages') {
    return mod === 'pages' || mod === 'articles' || mod === 'media';
  }
  return mod === String(scope).trim().toLowerCase();
}

export function enrichCategoryRecord(
  cat: Category,
  config?: Partial<UnifiedCategoriesConfig> | null
): UnifiedCategoryItem {
  const meta = lookupCategoryMetadata(cat, config);
  const canonical = findCanonicalSpec(cat.slug) || findCanonicalSpec(cat.name);

  const scopes: UnifiedCategoryScope[] =
    Array.isArray(meta?.scopes) && meta.scopes.length > 0
      ? (meta.scopes.filter((s) =>
          ['ticker', 'awareness', 'projects', 'pages'].includes(s)
        ) as UnifiedCategoryScope[])
      : canonical
        ? [...canonical.scopes]
        : inferDefaultScopesForModule(cat.module);

  const group = inferDefaultGroupForCategory(cat, meta);
  const color = inferDefaultColorForCategory(cat, meta);

  const inferredBreakingKind: 'urgent' | 'important' | null =
    meta?.breaking_kind !== undefined
      ? meta.breaking_kind
      : canonical
        ? canonical.breaking_kind
        : normalizeArabicCategoryText(cat.name) === 'عاجل'
          ? 'urgent'
          : normalizeArabicCategoryText(cat.name) === 'هام'
            ? 'important'
            : null;

  const isBreaking =
    typeof meta?.is_breaking === 'boolean'
      ? meta.is_breaking
      : Boolean(inferredBreakingKind);

  return {
    ...cat,
    group,
    color,
    scopes: scopes.length > 0 ? scopes : ['awareness'],
    is_breaking: isBreaking,
    breaking_kind: isBreaking ? (inferredBreakingKind || 'urgent') : null,
    default_badge: meta?.default_badge?.trim() || canonical?.default_badge || cat.name.trim(),
    default_action_url:
      meta?.default_action_url?.trim() ||
      canonical?.default_action_url ||
      '/news-events',
    is_canonical: Boolean(canonical),
    canonical_slug: canonical?.slug || cat.slug,
  };
}

/**
 * استخراج القائمة الموحدة من جدول `public.categories` مع حقن التصنيفات المعيارية عند عدم وجودها بعد،
 * وإزالة أي تكرار ناتج عن المرادفات القديمة في قوائم الاختيار والفلترة.
 */
export function resolveUnifiedCategories(
  dbCategories: readonly Category[] | null | undefined,
  config?: Partial<UnifiedCategoriesConfig> | null,
  options?: {
    scope?: UnifiedCategoryScope | 'all';
    onlyActive?: boolean;
    deduplicateAliases?: boolean;
    includeCanonicalFallbacks?: boolean;
  }
): UnifiedCategoryItem[] {
  const onlyActive = options?.onlyActive ?? false;
  const scope = options?.scope ?? 'all';
  const deduplicateAliases = options?.deduplicateAliases ?? true;
  const includeCanonicalFallbacks = options?.includeCanonicalFallbacks ?? true;

  const rawList = Array.isArray(dbCategories) ? dbCategories : [];
  const enrichedDb = rawList
    .filter((c) => c && typeof c.name === 'string' && c.name.trim().length > 0)
    .map((c) => enrichCategoryRecord(c, config));

  // إضافة المفقود فقط من التصنيفات الـ 12 المعيارية في حال عدم تهيئة الجدول بالكامل
  const merged: UnifiedCategoryItem[] = [...enrichedDb];
  if (includeCanonicalFallbacks) {
    for (const spec of CANONICAL_UNIFIED_CATEGORIES) {
      const existsInDb = merged.some((item) => {
        if (item.slug.toLowerCase() === spec.slug.toLowerCase()) return true;
        const specNorm = normalizeArabicCategoryText(spec.name);
        if (normalizeArabicCategoryText(item.name) === specNorm) return true;
        const itemCanonical = findCanonicalSpec(item.slug) || findCanonicalSpec(item.name);
        return itemCanonical?.slug === spec.slug;
      });
      if (!existsInDb) {
        const now = new Date().toISOString();
        merged.push(
          enrichCategoryRecord(
            {
              id: spec.id,
              name: spec.name,
              slug: spec.slug,
              module: spec.module,
              description: spec.description,
              sort_order: spec.sort_order,
              is_active: true,
              created_at: now,
              updated_at: now,
            },
            config
          )
        );
      }
    }
  }

  // إزالة التكرار الدلالي مع تفضيل التسمية المعيارية النظيفة (مثلاً "أخبار العالم" على "دولية")
  let finalList = merged;
  if (deduplicateAliases) {
    const byCanonicalKey = new Map<string, UnifiedCategoryItem>();
    for (const item of merged) {
      const canonical = findCanonicalSpec(item.slug) || findCanonicalSpec(item.name);
      const dedupeKey = canonical
        ? `canon:${canonical.slug}`
        : `name:${normalizeArabicCategoryText(item.name) || item.slug.toLowerCase()}`;

      const existing = byCanonicalKey.get(dedupeKey);
      if (!existing) {
        byCanonicalKey.set(dedupeKey, item);
        continue;
      }

      // التفضيل للتصنيف الذي يطابق الاسم المعياري أو الـ slug المعياري ويكون مفعّلاً
      const itemScore =
        (item.is_active !== false ? 10 : 0) +
        (canonical && normalizeArabicCategoryText(item.name) === normalizeArabicCategoryText(canonical.name) ? 5 : 0) +
        (canonical && item.slug.toLowerCase() === canonical.slug.toLowerCase() ? 4 : 0) +
        (!item.id.startsWith('cat-unified-') ? 2 : 0);

      const existingScore =
        (existing.is_active !== false ? 10 : 0) +
        (canonical && normalizeArabicCategoryText(existing.name) === normalizeArabicCategoryText(canonical.name) ? 5 : 0) +
        (canonical && existing.slug.toLowerCase() === canonical.slug.toLowerCase() ? 4 : 0) +
        (!existing.id.startsWith('cat-unified-') ? 2 : 0);

      if (itemScore > existingScore) {
        byCanonicalKey.set(dedupeKey, item);
      }
    }
    finalList = Array.from(byCanonicalKey.values());
  }

  return finalList
    .filter((item) => {
      if (onlyActive && item.is_active === false) return false;
      if (scope !== 'all' && !categoryMatchesScope(item, scope)) return false;
      return true;
    })
    .sort((a, b) => {
      const groupRank: Record<UnifiedCategoryGroup, number> = {
        priority: 1,
        news_field: 2,
        community_dev: 3,
      };
      const ga = groupRank[a.group] || 99;
      const gb = groupRank[b.group] || 99;
      if (ga !== gb) return ga - gb;
      const sa = Number(a.sort_order) || 999;
      const sb = Number(b.sort_order) || 999;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name, 'ar');
    });
}

export function toTickerCategoriesFromUnified(
  unifiedItems: readonly UnifiedCategoryItem[]
): NewsTickerCustomCategory[] {
  return unifiedItems
    .filter((item) => item.is_active !== false && categoryMatchesScope(item, 'ticker'))
    .map((item) => ({
      id: item.id,
      slug: item.slug,
      name: item.name,
      color: item.color,
      default_badge: item.default_badge || item.name,
      default_action_url: item.default_action_url || '/news-events',
      is_system: item.is_canonical,
      created_at: item.created_at,
    }));
}

export function resolveUnifiedCategoryStyleByKey(
  rawKey: string | null | undefined,
  dbCategories: readonly Category[] | null | undefined,
  config?: Partial<UnifiedCategoriesConfig> | null,
  tickerSettings?: Partial<NewsTickerSettings> | null
) {
  const key = String(rawKey || '').trim();
  const unified = resolveUnifiedCategories(dbCategories, config, {
    deduplicateAliases: false,
    includeCanonicalFallbacks: true,
  });

  const canonical = findCanonicalSpec(key);
  const matched =
    unified.find((u) => u.slug === key || u.name === key) ||
    unified.find(
      (u) =>
        normalizeArabicCategoryText(u.name) === normalizeArabicCategoryText(key) ||
        (canonical && (u.slug === canonical.slug || u.canonical_slug === canonical.slug))
    );

  const fallbackTickerCat = tickerSettings?.ticker_categories?.find(
    (c) => c.slug === key || c.name === key
  );

  const color: UnifiedCategoryColor =
    matched?.color ||
    (fallbackTickerCat?.color && fallbackTickerCat.color in TICKER_CATEGORY_COLOR_PALETTE
      ? fallbackTickerCat.color
      : canonical?.color || 'blue');

  const palette = TICKER_CATEGORY_COLOR_PALETTE[color] || TICKER_CATEGORY_COLOR_PALETTE.blue;
  const displayName = matched?.name || canonical?.name || fallbackTickerCat?.name || key || 'توعية مجتمعية';

  return {
    slug: matched?.slug || canonical?.slug || key || 'general',
    name: displayName,
    label: matched?.default_badge || displayName,
    color,
    group: matched?.group || canonical?.group || 'news_field',
    is_breaking: matched?.is_breaking ?? canonical?.is_breaking ?? false,
    breaking_kind: matched?.breaking_kind ?? canonical?.breaking_kind ?? null,
    adminBadge: palette.adminBadge,
    tickerBadge: palette.tickerBadge,
    dotColor: palette.dot,
    swatch: palette.swatch,
    defaultActionUrl: matched?.default_action_url || canonical?.default_action_url || '/news-events',
  };
}

export interface DuplicateCategoryReportItem {
  duplicate: Category;
  canonicalTarget: CanonicalUnifiedCategorySpec;
  reason: string;
}

export function detectDuplicateOrLegacyCategories(
  dbCategories: readonly Category[] | null | undefined
): DuplicateCategoryReportItem[] {
  const list = Array.isArray(dbCategories) ? dbCategories : [];
  const report: DuplicateCategoryReportItem[] = [];
  const seenCanonicalSlugs = new Map<string, Category>();

  // فرز بحيث يُفضّل السجل ذو الاسم/الـ slug المطابق للمعيار أولاً
  const sorted = [...list].sort((a, b) => {
    const ca = findCanonicalSpec(a.slug) || findCanonicalSpec(a.name);
    const cb = findCanonicalSpec(b.slug) || findCanonicalSpec(b.name);
    const scoreA =
      (ca && normalizeArabicCategoryText(a.name) === normalizeArabicCategoryText(ca.name) ? 4 : 0) +
      (ca && a.slug.toLowerCase() === ca.slug.toLowerCase() ? 2 : 0);
    const scoreB =
      (cb && normalizeArabicCategoryText(b.name) === normalizeArabicCategoryText(cb.name) ? 4 : 0) +
      (cb && b.slug.toLowerCase() === cb.slug.toLowerCase() ? 2 : 0);
    return scoreB - scoreA;
  });

  for (const cat of sorted) {
    const canonical = findCanonicalSpec(cat.slug) || findCanonicalSpec(cat.name);
    if (!canonical) continue;

    const existingPrimary = seenCanonicalSlugs.get(canonical.slug);
    if (!existingPrimary) {
      seenCanonicalSlugs.set(canonical.slug, cat);
      // تحقق إن كان اسمه مرادفاً قديماً مختلفاً عن الاسم المعتمد
      if (normalizeArabicCategoryText(cat.name) !== normalizeArabicCategoryText(canonical.name)) {
        report.push({
          duplicate: cat,
          canonicalTarget: canonical,
          reason: `اسم قديم («${cat.name}») يُوحّد إلى «${canonical.name}»`,
        });
      }
      continue;
    }

    report.push({
      duplicate: cat,
      canonicalTarget: canonical,
      reason: `مكرر مع «${existingPrimary.name}» ضمن التصنيف الموحد «${canonical.name}»`,
    });
  }

  return report;
}

export function buildMissingCanonicalSeedCategories(
  existingDbCategories: readonly Category[] | null | undefined
): Category[] {
  const existing = Array.isArray(existingDbCategories) ? existingDbCategories : [];
  const missing: Category[] = [];
  const now = new Date().toISOString();

  for (const spec of CANONICAL_UNIFIED_CATEGORIES) {
    const alreadyPresent = existing.some((c) => {
      if (c.slug.toLowerCase() === spec.slug.toLowerCase()) return true;
      const canon = findCanonicalSpec(c.slug) || findCanonicalSpec(c.name);
      return canon?.slug === spec.slug;
    });
    if (!alreadyPresent) {
      missing.push({
        id: spec.id,
        name: spec.name,
        slug: spec.slug,
        module: spec.module,
        description: spec.description,
        sort_order: spec.sort_order,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    }
  }

  return missing;
}

/**
 * تحديد ما إذا كان سجل إعلامي يطابق تصفية تصنيف موحد محدد (يدعم التسمية الجديدة والقديمة)
 */
export function articleMatchesUnifiedCategoryFilter(
  articleCategory: string | null | undefined,
  filterValue: string,
  dbCategories: readonly Category[] | null | undefined
): boolean {
  if (!filterValue || filterValue === 'all') return true;
  const artRaw = String(articleCategory || '').trim();
  const filterRaw = String(filterValue || '').trim();
  if (!artRaw) return false;
  if (artRaw === filterRaw) return true;

  const artNorm = normalizeArabicCategoryText(artRaw);
  const filterNorm = normalizeArabicCategoryText(filterRaw);
  if (artNorm === filterNorm) return true;

  const artCanonical = findCanonicalSpec(artRaw);
  const filterCanonical = findCanonicalSpec(filterRaw);
  if (artCanonical && filterCanonical && artCanonical.slug === filterCanonical.slug) {
    return true;
  }

  const matchedDb = (dbCategories || []).find(
    (c) => c.slug === filterRaw || normalizeArabicCategoryText(c.name) === filterNorm
  );
  if (matchedDb) {
    const dbCanon = findCanonicalSpec(matchedDb.slug) || findCanonicalSpec(matchedDb.name);
    if (
      artNorm === normalizeArabicCategoryText(matchedDb.name) ||
      (dbCanon && artCanonical && dbCanon.slug === artCanonical.slug)
    ) {
      return true;
    }
  }

  return false;
}
