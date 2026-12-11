/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لإدارة وعرض شريط أخبار الاجتماعية:
 * - التصنيفات العامة القابلة للإضافة والتعديل والحذف
 * - منطق إظهار/إخفاء التصنيف العام على مستوى الشريط وكل خبر
 * - الترتيب الصارم للأحدث نشراً أولاً (created_at DESC)
 * - حساب العناصر القديمة الزائدة عن max_items لإخفائها تلقائياً مع حفظها في الأرشيف
 */

import type {
  AwarenessArticle,
  BreakingTickerConfig,
  NewsTickerCategoryColor,
  NewsTickerCustomCategory,
  NewsTickerItem,
  NewsTickerSettings,
  SocialTickerBrandConfig,
  TickerBrandIconName,
} from '../types/phase2';
import type { TickerEnabledArticleEntry } from './authorAnalytics';

export const BUILTIN_TICKER_CATEGORY_SLUGS: ReadonlySet<string> = new Set([
  'news',
  'general',
  'campaign',
  'initiative',
  'project',
  'impact_maker',
]);

export const DEFAULT_TICKER_CATEGORIES: NewsTickerCustomCategory[] = [
  {
    id: 'cat-news',
    slug: 'news',
    name: 'خبر رسمي / إعلان',
    color: 'blue',
    default_badge: 'خبر رسمي',
    default_action_url: '/news-events',
    is_system: true,
  },
  {
    id: 'cat-general',
    slug: 'general',
    name: 'خبر عام',
    color: 'slate',
    default_badge: 'خبر عام',
    default_action_url: '/news-events',
    is_system: true,
  },
  {
    id: 'cat-campaign',
    slug: 'campaign',
    name: 'حملة جارية',
    color: 'amber',
    default_badge: 'حملة جارية',
    default_action_url: '#showcase-section',
    is_system: true,
  },
  {
    id: 'cat-initiative',
    slug: 'initiative',
    name: 'مبادرة مجتمعية',
    color: 'emerald',
    default_badge: 'مبادرة مجتمعية',
    default_action_url: '#showcase-section',
    is_system: true,
  },
  {
    id: 'cat-project',
    slug: 'project',
    name: 'مشروع تنموي',
    color: 'cyan',
    default_badge: 'مشروع تنموي',
    default_action_url: '#showcase-section',
    is_system: true,
  },
  {
    id: 'cat-impact-maker',
    slug: 'impact_maker',
    name: 'وسام الاجتماعية / صانع أثر',
    color: 'purple',
    default_badge: 'وسام الاجتماعية',
    default_action_url: '/impact',
    is_system: true,
  },
];

export const TICKER_CATEGORY_COLOR_PALETTE: Record<
  NewsTickerCategoryColor,
  {
    label: string;
    adminBadge: string;
    tickerBadge: string;
    dot: string;
    swatch: string;
  }
> = {
  blue: {
    label: 'أزرق رسمي',
    adminBadge: 'bg-blue-100 text-blue-800 border-blue-300',
    tickerBadge: 'bg-blue-500/15 text-blue-300 border-blue-400/40',
    dot: 'bg-blue-400',
    swatch: 'bg-blue-600',
  },
  amber: {
    label: 'ذهبي / كهرماني',
    adminBadge: 'bg-amber-100 text-amber-800 border-amber-300',
    tickerBadge: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
    dot: 'bg-amber-400',
    swatch: 'bg-amber-500',
  },
  emerald: {
    label: 'أخضر تنموي',
    adminBadge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    tickerBadge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
    dot: 'bg-emerald-400',
    swatch: 'bg-emerald-600',
  },
  cyan: {
    label: 'سماوي تقني',
    adminBadge: 'bg-cyan-100 text-cyan-800 border-cyan-300',
    tickerBadge: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40',
    dot: 'bg-cyan-400',
    swatch: 'bg-cyan-600',
  },
  purple: {
    label: 'بنفسجي أثر',
    adminBadge: 'bg-purple-100 text-purple-800 border-purple-300',
    tickerBadge: 'bg-purple-500/15 text-purple-300 border-purple-400/40',
    dot: 'bg-purple-400',
    swatch: 'bg-purple-600',
  },
  rose: {
    label: 'أحمر عاجل',
    adminBadge: 'bg-rose-100 text-rose-800 border-rose-300',
    tickerBadge: 'bg-rose-500/20 text-rose-200 border-rose-400/50',
    dot: 'bg-rose-400',
    swatch: 'bg-rose-600',
  },
  indigo: {
    label: 'نيلي عميق',
    adminBadge: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    tickerBadge: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/40',
    dot: 'bg-indigo-400',
    swatch: 'bg-indigo-600',
  },
  slate: {
    label: 'رمادي محايد',
    adminBadge: 'bg-slate-100 text-slate-800 border-slate-300',
    tickerBadge: 'bg-slate-500/20 text-slate-200 border-slate-400/40',
    dot: 'bg-slate-300',
    swatch: 'bg-slate-600',
  },
};

export function parseTickerTimeMs(value?: unknown): number {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

export function resolveNewsTickerItemPublishedMs(
  item: { created_at?: string | null; updated_at?: string | null } | null | undefined
): number {
  if (!item) return 0;
  return parseTickerTimeMs(item.created_at) || parseTickerTimeMs(item.updated_at);
}

export function sortNewsTickerNewestFirst<
  T extends { id?: string; created_at?: string | null; updated_at?: string | null }
>(items: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    const aPub = resolveNewsTickerItemPublishedMs(a);
    const bPub = resolveNewsTickerItemPublishedMs(b);
    if (bPub !== aPub) return bPub - aPub;

    const aUpd = parseTickerTimeMs(a?.updated_at);
    const bUpd = parseTickerTimeMs(b?.updated_at);
    if (bUpd !== aUpd) return bUpd - aUpd;

    return String(b?.id || '').localeCompare(String(a?.id || ''));
  });
}

export function resolveTickerCategories(
  settings?: Partial<NewsTickerSettings> | null
): NewsTickerCustomCategory[] {
  const configured = settings?.ticker_categories;
  if (Array.isArray(configured) && configured.length > 0) {
    const seen = new Set<string>();
    const result: NewsTickerCustomCategory[] = [];
    for (const raw of configured) {
      if (!raw || typeof raw.name !== 'string') continue;
      const slug = String(raw.slug || raw.id || '').trim();
      const name = raw.name.trim();
      if (!slug || !name || seen.has(slug)) continue;
      seen.add(slug);
      result.push({
        id: String(raw.id || `cat-${slug}`),
        slug,
        name,
        color:
          raw.color && raw.color in TICKER_CATEGORY_COLOR_PALETTE
            ? raw.color
            : 'blue',
        default_badge: raw.default_badge?.trim() || name,
        default_action_url: isLegacyDefaultAboutUrl(raw.default_action_url)
          ? '/news-events'
          : raw.default_action_url?.trim() || '/news-events',
        is_system: Boolean(raw.is_system),
        created_at: raw.created_at,
      });
    }
    if (result.length > 0) return result;
  }
  return DEFAULT_TICKER_CATEGORIES.map((c) => ({ ...c }));
}

export function resolveEffectiveTickerCategory(
  item: Pick<NewsTickerItem, 'id' | 'category'> | null | undefined,
  settings?: Partial<NewsTickerSettings> | null
): string {
  if (!item) return 'news';
  const override = item.id ? settings?.item_category_overrides?.[item.id] : undefined;
  if (typeof override === 'string' && override.trim()) {
    return override.trim();
  }
  return String(item.category || 'news').trim() || 'news';
}

export function resolveTickerCategoryStyle(
  categorySlug: string,
  settings?: Partial<NewsTickerSettings> | null,
  unifiedOverrides?: ReadonlyArray<{
    slug: string;
    name: string;
    color?: NewsTickerCategoryColor;
    default_badge?: string;
    default_action_url?: string;
  }> | null
) {
  const cleanKey = String(categorySlug || '').trim();
  const normKey = normalizeArabicCategoryText(cleanKey);

  const matchedUnified = Array.isArray(unifiedOverrides)
    ? unifiedOverrides.find(
        (u) =>
          u.slug === cleanKey ||
          u.name === cleanKey ||
          normalizeArabicCategoryText(u.name) === normKey
      )
    : undefined;

  const cats = resolveTickerCategories(settings);
  const matchedSettings = cats.find(
    (c) =>
      c.slug === cleanKey ||
      c.name === cleanKey ||
      normalizeArabicCategoryText(c.name) === normKey
  );

  const matched = matchedUnified || matchedSettings;

  const fallbackColor: NewsTickerCategoryColor =
    cleanKey === 'urgent' || normKey === 'عاجل' || normKey === 'خبر عاجل'
      ? 'rose'
      : cleanKey === 'important' || normKey === 'هام'
        ? 'amber'
        : cleanKey === 'campaign'
          ? 'amber'
          : cleanKey === 'initiative'
            ? 'emerald'
            : cleanKey === 'project' || cleanKey === 'events-activities'
              ? 'cyan'
              : cleanKey === 'impact_maker'
                ? 'purple'
                : cleanKey === 'world-news' || normKey === 'دوليه' || normKey === 'اخبار العالم'
                  ? 'indigo'
                  : cleanKey === 'reports-docs' || normKey === 'تقارير' || normKey === 'تقارير ووثائق'
                    ? 'slate'
                    : cleanKey === 'general'
                      ? 'blue'
                      : 'blue';

  const colorKey: NewsTickerCategoryColor =
    matched?.color && matched.color in TICKER_CATEGORY_COLOR_PALETTE
      ? matched.color
      : fallbackColor;

  const fallbackLabel =
    cleanKey === 'urgent'
      ? 'عاجل'
      : cleanKey === 'important'
        ? 'هام'
        : cleanKey === 'news'
          ? 'إعلان'
          : cleanKey === 'yemen-news'
            ? 'أخبار اليمن'
            : cleanKey === 'world-news' || normKey === 'دوليه'
              ? 'أخبار العالم'
              : cleanKey === 'events-activities'
                ? 'الفعاليات والأنشطة'
                : cleanKey === 'reports-docs' || normKey === 'تقارير'
                  ? 'تقارير ووثائق'
                  : cleanKey === 'general'
                    ? 'توعية مجتمعية'
                    : cleanKey || 'إعلان';

  const palette = TICKER_CATEGORY_COLOR_PALETTE[colorKey];
  return {
    slug: matched?.slug || cleanKey || 'news',
    label: matched?.default_badge || matched?.name || fallbackLabel,
    name: matched?.name || fallbackLabel,
    color: colorKey,
    adminBadge: palette.adminBadge,
    tickerBadge: palette.tickerBadge,
    dotColor: palette.dot,
    swatch: palette.swatch,
    defaultActionUrl:
      matched?.default_action_url && !isLegacyDefaultAboutUrl(matched.default_action_url)
        ? matched.default_action_url
        : '/news-events',
  };
}

export function makeCustomTickerCategorySlug(name: string, existingSlugs: ReadonlySet<string>): string {
  const asciiBase = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = asciiBase ? `cat_${asciiBase}` : `cat_${Date.now().toString(36)}`;
  if (!existingSlugs.has(base)) return base;
  let idx = 2;
  while (existingSlugs.has(`${base}_${idx}`)) idx++;
  return `${base}_${idx}`;
}

export function isBuiltinTickerCategoryForDb(slug: string): boolean {
  return BUILTIN_TICKER_CATEGORY_SLUGS.has(String(slug || '').trim());
}

export function shouldShowTickerCategoryBadge(
  itemOrShowFlag: { id?: string; show_category?: boolean | null } | boolean | null | undefined,
  settings?: Partial<NewsTickerSettings> | null,
  explicitItemId?: string
): boolean {
  if (settings && settings.show_category_badge === false) {
    return false;
  }

  if (typeof itemOrShowFlag === 'boolean') {
    return itemOrShowFlag;
  }

  const itemId = explicitItemId || itemOrShowFlag?.id;
  if (itemId && settings?.item_show_category && typeof settings.item_show_category[itemId] === 'boolean') {
    if (typeof itemOrShowFlag?.show_category === 'boolean') {
      return itemOrShowFlag.show_category;
    }
    return settings.item_show_category[itemId];
  }

  if (typeof itemOrShowFlag?.show_category === 'boolean') {
    return itemOrShowFlag.show_category;
  }

  return true;
}

export function selectNewsTickerOverflowIdsToHide(
  items: readonly NewsTickerItem[] | null | undefined,
  maxItems: number,
  nowMs: number = Date.now()
): string[] {
  const limit = Number(maxItems) || 0;
  if (limit <= 0 || !Array.isArray(items) || items.length <= limit) return [];

  const visibleActive = items.filter((item) => {
    if (!item || !item.id) return false;
    if (item.is_active === false || item.is_visible === false) return false;
    if (item.start_date) {
      const startMs = parseTickerTimeMs(item.start_date);
      if (startMs > nowMs) return false;
    }
    if (item.expires_at) {
      const expMs = parseTickerTimeMs(item.expires_at);
      if (expMs > 0 && expMs <= nowMs) return false;
    }
    if (item.end_date) {
      const endDate = new Date(item.end_date);
      const endMs = Number.isFinite(endDate.getTime())
        ? endDate.setHours(23, 59, 59, 999)
        : 0;
      if (endMs > 0 && endMs < nowMs) return false;
    }
    return true;
  });

  if (visibleActive.length <= limit) return [];

  const sortedNewest = sortNewsTickerNewestFirst(visibleActive);
  return sortedNewest.slice(limit).map((item) => item.id);
}

export type UnifiedPublicTickerEntry =
  | { kind: 'news'; item: NewsTickerItem; publishedMs: number }
  | { kind: 'article'; entry: TickerEnabledArticleEntry; publishedMs: number };

export function mergeAndLimitPublicTickerEntries(
  newsItems: readonly NewsTickerItem[],
  articleEntries: readonly TickerEnabledArticleEntry[],
  maxItems: number
): UnifiedPublicTickerEntry[] {
  const combined: UnifiedPublicTickerEntry[] = [
    ...(newsItems || []).map((item) => ({
      kind: 'news' as const,
      item,
      publishedMs: resolveNewsTickerItemPublishedMs(item),
    })),
    ...(articleEntries || []).map((entry) => {
      const art = entry.article as AwarenessArticle & { created_at?: string; updated_at?: string };
      return {
        kind: 'article' as const,
        entry,
        publishedMs:
          parseTickerTimeMs(art.published_at) ||
          parseTickerTimeMs(art.created_at) ||
          parseTickerTimeMs(art.updated_at),
      };
    }),
  ];

  combined.sort((a, b) => b.publishedMs - a.publishedMs);

  const limit = Number(maxItems) || 0;
  return limit > 0 ? combined.slice(0, limit) : combined;
}

// ==============================================================================
// تخصيص شارة شريط "الاجتماعية" + محرك شريط الأخبار العاجلة والهامة
// ==============================================================================

export const ALLOWED_TICKER_BRAND_ICONS: readonly TickerBrandIconName[] = [
  'Newspaper',
  'Radio',
  'Megaphone',
  'Bell',
  'Globe',
  'Sparkles',
  'Zap',
  'ShieldCheck',
  'Flame',
] as const;

export const DEFAULT_SOCIAL_TICKER_BRAND: SocialTickerBrandConfig = {
  title: 'أخبار الاجتماعية',
  icon: 'Newspaper',
  text_color: '#ffffff',
};

export const DEFAULT_BREAKING_TICKER_CONFIG: BreakingTickerConfig = {
  is_enabled: true,
  default_duration_minutes: 360, // 6 ساعات افتراضياً
  speed: 'normal',
  speed_seconds: 38,
  max_items: 5,
  pause_on_hover: true,
  urgent_bg_color: '#dc2626',
  urgent_text_color: '#ffffff',
  important_bg_color: '#d97706',
  important_text_color: '#ffffff',
  item_expires_at: {},
};

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function computeAccessibleContrastTextColor(hexBgColor: string): '#ffffff' | '#0f172a' {
  const hex = normalizeHexColor(hexBgColor, '#dc2626');
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.42 ? '#0f172a' : '#ffffff';
}

export function resolveSocialTickerBrand(
  settings?: Partial<NewsTickerSettings> | null
): SocialTickerBrandConfig {
  const raw = settings?.ticker_brand;
  const title =
    typeof raw?.title === 'string' && raw.title.trim().length > 0
      ? raw.title.trim()
      : DEFAULT_SOCIAL_TICKER_BRAND.title;
  const icon =
    raw?.icon && (ALLOWED_TICKER_BRAND_ICONS as readonly string[]).includes(raw.icon)
      ? raw.icon
      : DEFAULT_SOCIAL_TICKER_BRAND.icon;
  const text_color = normalizeHexColor(raw?.text_color, DEFAULT_SOCIAL_TICKER_BRAND.text_color);
  return { title, icon, text_color };
}

export function resolveBreakingTickerConfig(
  settings?: Partial<NewsTickerSettings> | null
): BreakingTickerConfig {
  const raw = settings?.breaking_ticker;
  const rawDuration = Number(raw?.default_duration_minutes);
  const default_duration_minutes =
    Number.isFinite(rawDuration) && rawDuration >= 0
      ? Math.min(43200, Math.round(rawDuration))
      : DEFAULT_BREAKING_TICKER_CONFIG.default_duration_minutes;

  const speed =
    raw?.speed === 'slow' || raw?.speed === 'normal' || raw?.speed === 'fast' || raw?.speed === 'custom'
      ? raw.speed
      : DEFAULT_BREAKING_TICKER_CONFIG.speed;

  const rawSec = Number(raw?.speed_seconds);
  const speed_seconds =
    Number.isFinite(rawSec) && rawSec >= 10
      ? Math.max(12, Math.min(180, Math.round(rawSec)))
      : DEFAULT_BREAKING_TICKER_CONFIG.speed_seconds;

  const rawMax = Number(raw?.max_items);
  const max_items =
    Number.isFinite(rawMax) && rawMax >= 1
      ? Math.max(1, Math.min(10, Math.round(rawMax)))
      : DEFAULT_BREAKING_TICKER_CONFIG.max_items;

  const urgent_bg_color = normalizeHexColor(raw?.urgent_bg_color, DEFAULT_BREAKING_TICKER_CONFIG.urgent_bg_color);
  const urgent_text_color = normalizeHexColor(
    raw?.urgent_text_color,
    computeAccessibleContrastTextColor(urgent_bg_color)
  );
  const important_bg_color = normalizeHexColor(
    raw?.important_bg_color,
    DEFAULT_BREAKING_TICKER_CONFIG.important_bg_color
  );
  const important_text_color = normalizeHexColor(
    raw?.important_text_color,
    computeAccessibleContrastTextColor(important_bg_color)
  );

  return {
    is_enabled: raw?.is_enabled !== false,
    default_duration_minutes,
    speed,
    speed_seconds,
    max_items,
    pause_on_hover: raw?.pause_on_hover !== false,
    urgent_bg_color,
    urgent_text_color,
    important_bg_color,
    important_text_color,
    item_expires_at:
      raw?.item_expires_at && typeof raw.item_expires_at === 'object' ? { ...raw.item_expires_at } : {},
  };
}

export function resolveBreakingTickerDurationSeconds(config: BreakingTickerConfig): number {
  if (config.speed === 'slow') return 58;
  if (config.speed === 'normal') return 38;
  if (config.speed === 'fast') return 22;
  return Math.max(12, Math.min(180, Number(config.speed_seconds) || 38));
}

export function normalizeArabicCategoryText(value?: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\u0640/g, '') // إزالة التطويل مثل هـام -> هام
    .replace(/[\u064B-\u065F\u0670]/g, '') // إزالة التشكيل
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const URGENT_TOKENS = new Set(['عاجل', 'عاجله', 'urgent', 'breaking', 'flash']);
const IMPORTANT_TOKENS = new Set(['هام', 'هامه', 'مهم', 'مهمه', 'important']);

function classifyNormalizedCandidate(rawCandidate?: unknown): 'urgent' | 'important' | null {
  const norm = normalizeArabicCategoryText(rawCandidate);
  if (!norm) return null;

  const tokens = norm
    .split(/[\s|/\\\-_,.;:!؟()[\]]+/)
    .map((t) => {
      const clean = t.trim();
      if (clean.length > 3 && clean.startsWith('ال')) {
        return clean.slice(2);
      }
      return clean;
    })
    .filter(Boolean);

  for (const token of tokens) {
    if (URGENT_TOKENS.has(token)) return 'urgent';
  }
  for (const token of tokens) {
    if (IMPORTANT_TOKENS.has(token)) return 'important';
  }
  return null;
}

export type BreakingNewsKind = 'urgent' | 'important';

export interface BreakingCategoryOverrideHint {
  slug: string;
  name: string;
  is_breaking?: boolean;
  breaking_kind?: 'urgent' | 'important' | null;
}

export function isBreakingNewsCategoryMatch(
  categorySlug: string,
  settings?: Partial<NewsTickerSettings> | null,
  badgeText?: string | null,
  unifiedOverrides?: ReadonlyArray<BreakingCategoryOverrideHint> | null
): BreakingNewsKind | null {
  const badgeRes = classifyNormalizedCandidate(badgeText);
  if (badgeRes) return badgeRes;

  const trimmedBadge = typeof badgeText === 'string' ? badgeText.trim() : '';
  const isBuiltinFallbackSlug =
    categorySlug === 'news' || categorySlug === 'general' || !categorySlug;
  if (trimmedBadge && isBuiltinFallbackSlug) {
    return null;
  }

  const matchedUnified = Array.isArray(unifiedOverrides)
    ? unifiedOverrides.find(
        (u) =>
          u.slug === categorySlug ||
          u.name === categorySlug ||
          normalizeArabicCategoryText(u.name) === normalizeArabicCategoryText(categorySlug)
      )
    : undefined;

  if (matchedUnified?.is_breaking === true) {
    return matchedUnified.breaking_kind || 'urgent';
  }
  if (matchedUnified?.is_breaking === false) {
    return null;
  }

  const categories = resolveTickerCategories(settings);
  const matchedCat = categories.find((c) => c.slug === categorySlug || c.name === categorySlug);

  const candidates = [
    matchedUnified?.name,
    matchedCat?.name,
    matchedCat?.default_badge,
    categorySlug,
  ];

  let foundImportant = false;
  for (const cand of candidates) {
    const res = classifyNormalizedCandidate(cand);
    if (res === 'urgent') return 'urgent';
    if (res === 'important') foundImportant = true;
  }
  return foundImportant ? 'important' : null;
}

export function classifyBreakingNewsKind(
  item: Pick<NewsTickerItem, 'id' | 'category' | 'badge_text'> | null | undefined,
  settings?: Partial<NewsTickerSettings> | null,
  unifiedOverrides?: ReadonlyArray<BreakingCategoryOverrideHint> | null
): BreakingNewsKind | null {
  if (!item) return null;
  const effectiveCat = resolveEffectiveTickerCategory(item, settings);
  return isBreakingNewsCategoryMatch(effectiveCat, settings, item.badge_text, unifiedOverrides);
}

function parseFlexibleTickerDateMs(value: string, isEndBoundary: boolean): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  // تاريخ يوم فقط YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = isEndBoundary
      ? new Date(y, m - 1, d, 23, 59, 59, 999)
      : new Date(y, m - 1, d, 0, 0, 0, 0);
    const ms = dt.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : 0;
}

export function resolveBreakingItemExpiresAtMs(
  item: Pick<NewsTickerItem, 'id' | 'expires_at' | 'end_date' | 'created_at' | 'updated_at'> | null | undefined,
  settings?: Partial<NewsTickerSettings> | null
): number | null {
  if (!item) return null;

  if (typeof item.expires_at === 'string' && item.expires_at.trim()) {
    const ms = parseFlexibleTickerDateMs(item.expires_at, true);
    if (ms > 0) return ms;
  }

  const mappedExpiry = item.id ? settings?.breaking_ticker?.item_expires_at?.[item.id] : undefined;
  if (typeof mappedExpiry === 'string' && mappedExpiry.trim()) {
    const ms = parseFlexibleTickerDateMs(mappedExpiry, true);
    if (ms > 0) return ms;
  }

  if (typeof item.end_date === 'string' && item.end_date.trim()) {
    const ms = parseFlexibleTickerDateMs(item.end_date, true);
    if (ms > 0) return ms;
  }

  const config = resolveBreakingTickerConfig(settings);
  if (config.default_duration_minutes > 0) {
    const publishedMs = resolveNewsTickerItemPublishedMs(item);
    if (publishedMs > 0) {
      return publishedMs + config.default_duration_minutes * 60_000;
    }
  }

  return null;
}

export function isBreakingNewsItemActive(
  item: NewsTickerItem | null | undefined,
  settings?: Partial<NewsTickerSettings> | null,
  nowMs: number = Date.now(),
  unifiedOverrides?: ReadonlyArray<BreakingCategoryOverrideHint> | null
): boolean {
  if (!item) return false;
  if (item.is_active === false || item.is_visible === false) return false;
  if (!classifyBreakingNewsKind(item, settings, unifiedOverrides)) return false;

  if (typeof item.start_date === 'string' && item.start_date.trim()) {
    const startMs = parseFlexibleTickerDateMs(item.start_date, false);
    if (startMs > 0 && startMs > nowMs) return false;
  }

  const expiresAtMs = resolveBreakingItemExpiresAtMs(item, settings);
  if (expiresAtMs !== null && expiresAtMs <= nowMs) return false;

  return true;
}

export interface ActiveBreakingNewsEntry {
  item: NewsTickerItem;
  kind: BreakingNewsKind;
  expiresAtMs: number | null;
}

export function selectActiveBreakingNewsItems(
  items: readonly NewsTickerItem[] | null | undefined,
  settings?: Partial<NewsTickerSettings> | null,
  nowMs: number = Date.now(),
  unifiedOverrides?: ReadonlyArray<BreakingCategoryOverrideHint> | null
): ActiveBreakingNewsEntry[] {
  const config = resolveBreakingTickerConfig(settings);
  if (!config.is_enabled || !Array.isArray(items) || items.length === 0) {
    return [];
  }

  const active = items.filter((item) =>
    isBreakingNewsItemActive(item, settings, nowMs, unifiedOverrides)
  );
  if (active.length === 0) return [];

  const sorted = sortNewsTickerNewestFirst(active);
  const capped = sorted.slice(0, config.max_items);

  return capped.map((item) => ({
    item,
    kind: classifyBreakingNewsKind(item, settings, unifiedOverrides) || 'urgent',
    expiresAtMs: resolveBreakingItemExpiresAtMs(item, settings),
  }));
}

export function formatRemainingBreakingDurationArabic(
  expiresAtMs: number | null,
  nowMs: number = Date.now()
): string | null {
  if (expiresAtMs === null || !Number.isFinite(expiresAtMs)) return null;
  const diffMs = expiresAtMs - nowMs;
  if (diffMs <= 0) return 'منتهي الصلاحية';

  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `ينتهي خلال ${days}ي ${hours}س` : `ينتهي خلال ${days} يوم`;
  }
  if (hours > 0) {
    return minutes > 0 ? `ينتهي خلال ${hours}س ${minutes}د` : `ينتهي خلال ${hours} ساعة`;
  }
  return `ينتهي خلال ${minutes} دقيقة`;
}

// ==============================================================================
// تصنيفات الأخبار المخصصة + صلاحية الظهور في الخبر الرئيسي + التوجيه الدقيق
// ==============================================================================

export function isLegacyDefaultAboutUrl(url?: unknown): boolean {
  if (typeof url !== 'string') return false;
  const cleaned = url
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '');
  return cleaned === 'page/about';
}

export function normalizeTickerActionUrl(rawUrl?: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || isLegacyDefaultAboutUrl(trimmed)) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed.replace(/^\/+/, '')}`;
  if (normalized.length > 1 && normalized.endsWith('/')) {
    return normalized.replace(/\/+$/, '');
  }
  return normalized;
}

export function resolveTickerItemShowInFeatured(
  item: Pick<NewsTickerItem, 'id' | 'show_in_featured'> | null | undefined,
  settings?: Partial<NewsTickerSettings> | null
): boolean {
  if (!item) return false;
  if (typeof item.show_in_featured === 'boolean') {
    return item.show_in_featured === true;
  }
  if (item.id && settings?.item_show_featured && typeof settings.item_show_featured[item.id] === 'boolean') {
    return settings.item_show_featured[item.id] === true;
  }
  return false;
}

export function resolveCustomNewsCategories(
  settings?: Partial<NewsTickerSettings> | null,
  dbModuleCategories?: ReadonlyArray<{ id?: string; slug?: string; name?: string; is_active?: boolean; created_at?: string }> | null
): NewsTickerCustomCategory[] {
  const mapList = (
    rawList: ReadonlyArray<{
      id?: string;
      slug?: string;
      name?: string;
      color?: NewsTickerCategoryColor;
      default_badge?: string;
      default_action_url?: string;
      is_active?: boolean;
      created_at?: string;
    }>
  ): NewsTickerCustomCategory[] => {
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const result: NewsTickerCustomCategory[] = [];
    for (const raw of rawList) {
      if (!raw || raw.is_active === false) continue;
      const name = typeof raw.name === 'string' ? raw.name.trim() : '';
      if (!name) continue;
      const normName = name.toLowerCase();
      const id = String(raw.id || raw.slug || `custom-${result.length}`).trim();
      if (seenIds.has(id) || seenNames.has(normName)) continue;
      seenIds.add(id);
      seenNames.add(normName);
      result.push({
        id,
        slug: String(raw.slug || id).trim(),
        name,
        color:
          raw.color && raw.color in TICKER_CATEGORY_COLOR_PALETTE
            ? raw.color
            : 'blue',
        default_badge: raw.default_badge?.trim() || name,
        default_action_url: normalizeTickerActionUrl(raw.default_action_url) || undefined,
        is_system: false,
        created_at: raw.created_at,
      });
    }
    return result;
  };

  if (Array.isArray(settings?.custom_categories)) {
    return mapList(settings.custom_categories);
  }
  if (Array.isArray(dbModuleCategories) && dbModuleCategories.length > 0) {
    return mapList(dbModuleCategories);
  }
  return [];
}

export type ResolvedTickerDestination =
  | { kind: 'article'; article: AwarenessArticle }
  | { kind: 'scroll'; selector: string; filter?: 'campaigns' | 'initiatives' | 'projects' }
  | { kind: 'navigate'; path: string }
  | { kind: 'external'; url: string }
  | { kind: 'news-portal'; path: string };

export function resolveTickerActionDestination(
  item: NewsTickerItem,
  articles: readonly AwarenessArticle[] = [],
  entities?: {
    campaigns?: readonly { id: string; slug?: string; share_id?: number }[];
    initiatives?: readonly { id: string; slug?: string; share_id?: number }[];
    projects?: readonly { id: string; slug?: string; share_id?: number }[];
  }
): ResolvedTickerDestination {
  const normalizedUrl = normalizeTickerActionUrl(item.action_url);
  const articlePathMatch = normalizedUrl.match(/^\/(?:m|media|article)\/([^/?#]+)/i);
  let urlArticleId: string | null = null;
  if (articlePathMatch?.[1]) {
    try {
      urlArticleId = decodeURIComponent(articlePathMatch[1]);
    } catch {
      urlArticleId = articlePathMatch[1];
    }
  }

  const candidateId = item.target_id || urlArticleId;
  if (candidateId) {
    const matchedArticle = articles.find(
      (a) =>
        a.id === candidateId ||
        a.slug === candidateId ||
        (a.share_id !== undefined && String(a.share_id) === String(candidateId))
    );
    if (matchedArticle) {
      return { kind: 'article', article: matchedArticle };
    }
  }

  if (item.target_id && entities) {
    const camp = entities.campaigns?.find((c) => c.id === item.target_id);
    if (camp) {
      return { kind: 'navigate', path: `/campaign/${camp.share_id ?? camp.id}` };
    }
    const init = entities.initiatives?.find((i) => i.id === item.target_id);
    if (init) {
      return { kind: 'navigate', path: `/initiative/${init.share_id ?? init.id}` };
    }
    const proj = entities.projects?.find((p) => p.id === item.target_id);
    if (proj) {
      return { kind: 'navigate', path: `/development/${proj.share_id ?? proj.id}` };
    }
  }

  if (normalizedUrl.startsWith('https://') || normalizedUrl.startsWith('http://')) {
    return { kind: 'external', url: normalizedUrl };
  }

  if (normalizedUrl.startsWith('#') && normalizedUrl.length > 1) {
    const filter =
      item.category === 'campaign'
        ? 'campaigns'
        : item.category === 'initiative'
          ? 'initiatives'
          : item.category === 'project'
            ? 'projects'
            : undefined;
    return { kind: 'scroll', selector: normalizedUrl, filter };
  }

  if (normalizedUrl.startsWith('/')) {
    return { kind: 'navigate', path: normalizedUrl };
  }

  if (item.category === 'campaign') {
    return { kind: 'scroll', selector: '#showcase-section', filter: 'campaigns' };
  }
  if (item.category === 'initiative') {
    return { kind: 'scroll', selector: '#showcase-section', filter: 'initiatives' };
  }
  if (item.category === 'project') {
    return { kind: 'scroll', selector: '#showcase-section', filter: 'projects' };
  }
  if (item.category === 'impact_maker') {
    return { kind: 'navigate', path: '/impact' };
  }

  const newsPortalPath = item.id
    ? `/news-events?item=${encodeURIComponent(item.id)}`
    : '/news-events';
  return { kind: 'news-portal', path: newsPortalPath };
}
