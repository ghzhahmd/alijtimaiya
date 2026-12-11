/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لبطاقة الخبر الرئيسي (Slider / Carousel) المرتبطة بالبيانات الحية المنشورة
 */

import type { AwarenessArticle, ContentTypeItem, NewsTickerItem, NewsTickerSettings } from '../types/phase2';
import { resolveContentTypeDisplayMeta } from './contentTypeHelpers';
import {
  resolveTickerActionDestination,
  resolveTickerItemShowInFeatured,
} from './newsTickerHelpers';
import { filterPublicNewsTicker, resolveSafeImageUrl } from './supabaseCacheValidators';

export interface FeaturedNewsSlide {
  id: string;
  source: 'article' | 'ticker';
  title: string;
  summary: string;
  categoryLabel: string;
  dateIso: string;
  imageUrl: string;
  isFeatured: boolean;
  actionUrl?: string;
  article?: AwarenessArticle;
  tickerItem?: NewsTickerItem;
}

export interface BuildFeaturedSlidesInput {
  articles: readonly AwarenessArticle[];
  newsTickerItems?: readonly NewsTickerItem[];
  newsTickerSettings?: Partial<NewsTickerSettings> | null;
  contentTypes?: readonly ContentTypeItem[];
  maxSlides?: number;
  nowMs?: number;
}

export type ResolvedTickerSlideAction =
  | { kind: 'article'; article: AwarenessArticle }
  | { kind: 'scroll'; selector: string }
  | { kind: 'navigate'; path: string }
  | { kind: 'modal'; tickerItem: NewsTickerItem };

const DEFAULT_PLACEHOLDER_TICKER_IDS: ReadonlySet<string> = new Set([
  'ticker-1-platform-launch',
  'ticker-2-winter-campaign',
  'ticker-3-family-initiative',
  'ticker-4-productive-project',
  'ticker-5-impact-makers',
]);

function extractYouTubeIdPure(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const regExp =
    /^.*(?:youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=|shorts\/|live\/)([^#&?]{11}).*/;
  const match = url.match(regExp);
  return match && match[1] ? match[1] : null;
}

const YT_IMG_REGEX =
  /^https?:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/([^/?#]+)\/(hqdefault|sddefault|default|mqdefault|maxresdefault)\.jpg(?:\?.*)?$/i;

/**
 * ترقية صور مصغرات يوتيوب من 4:3 (hqdefault/sddefault ذات الأشرطة السوداء) إلى 16:9 عالية الدقة (maxresdefault)
 */
export function upgradeYouTubeThumbnailUrl(
  url?: string | null,
  quality: 'maxresdefault' | 'mqdefault' = 'maxresdefault'
): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  const match = trimmed.match(YT_IMG_REGEX);
  if (match && match[1]) {
    if (match[2].toLowerCase() === 'mqdefault' && quality === 'maxresdefault') {
      return trimmed;
    }
    return `https://img.youtube.com/vi/${match[1]}/${quality}.jpg`;
  }
  return trimmed;
}

export function resolveYouTubeFallbackUrl(currentUrl?: string | null, mediaUrl?: string | null): string {
  const fromImg = (currentUrl || '').match(YT_IMG_REGEX);
  if (fromImg && fromImg[1] && fromImg[2].toLowerCase() !== 'mqdefault') {
    return `https://img.youtube.com/vi/${fromImg[1]}/mqdefault.jpg`;
  }
  const ytId = extractYouTubeIdPure(mediaUrl);
  if (ytId && (!currentUrl || !currentUrl.includes('mqdefault.jpg'))) {
    return `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`;
  }
  return '';
}

export function sanitizeSlideImageUrl(rawUrl?: string | null): string {
  const safe = resolveSafeImageUrl(rawUrl, '');
  if (!safe || safe === '/logo-reform.svg') return '';
  return upgradeYouTubeThumbnailUrl(safe, 'maxresdefault');
}

export function resolveSlideImageFromArticle(article: AwarenessArticle): string {
  if (!article) return '';

  if (article.type === 'infographic') {
    return (
      sanitizeSlideImageUrl(article.image_url) ||
      sanitizeSlideImageUrl(article.media_url) ||
      sanitizeSlideImageUrl(article.thumbnail_url)
    );
  }

  const direct = sanitizeSlideImageUrl(article.image_url);
  if (direct) return direct;

  if (article.type === 'video' || article.type === 'livestream') {
    const ytId = extractYouTubeIdPure(article.media_url);
    if (ytId) {
      return `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`;
    }
  }

  return sanitizeSlideImageUrl(article.thumbnail_url);
}

export function isPlaceholderDefaultTickerItem(item: NewsTickerItem | null | undefined): boolean {
  if (!item) return true;
  if (!DEFAULT_PLACEHOLDER_TICKER_IDS.has(item.id)) return false;
  return sanitizeSlideImageUrl(item.image_url) === '';
}

function normalizeTitleForDedup(title: string): string {
  return (title || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function extractArticleIdentifierFromActionUrl(actionUrl?: string): string | null {
  if (!actionUrl || typeof actionUrl !== 'string') return null;
  const trimmed = actionUrl.trim();
  const match = trimmed.match(/^\/(?:m|media|article)\/([^/?#]+)/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return null;
}

export function formatArabicNewsDate(dateIso?: string | null): string {
  if (!dateIso || typeof dateIso !== 'string' || !dateIso.trim()) {
    return 'تحديث معتمد';
  }
  const ms = Date.parse(dateIso);
  if (!Number.isFinite(ms)) return 'تحديث معتمد';
  try {
    return new Date(ms).toLocaleDateString('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return new Date(ms).toLocaleDateString('ar-SA');
  }
}

export function stepCarouselIndex(
  currentIndex: number,
  total: number,
  direction: 'next' | 'prev'
): number {
  if (total <= 1) return 0;
  const safeCurrent = ((currentIndex % total) + total) % total;
  if (direction === 'next') {
    return (safeCurrent + 1) % total;
  }
  return (safeCurrent - 1 + total) % total;
}

export function resolveTickerSlideAction(
  tickerItem: NewsTickerItem,
  articles: readonly AwarenessArticle[]
): ResolvedTickerSlideAction {
  const dest = resolveTickerActionDestination(tickerItem, articles);
  if (dest.kind === 'article') {
    return { kind: 'article', article: dest.article };
  }
  if (dest.kind === 'scroll') {
    return { kind: 'scroll', selector: dest.selector };
  }
  if (dest.kind === 'navigate') {
    return { kind: 'navigate', path: dest.path };
  }
  return { kind: 'modal', tickerItem };
}

export function isArticleEnabledForFeatured(article: Pick<AwarenessArticle, 'show_in_featured'>): boolean {
  return article.show_in_featured !== false;
}

export function isArticleEnabledForTicker(article: Pick<AwarenessArticle, 'show_in_ticker'>): boolean {
  return article.show_in_ticker === true;
}

export function buildFeaturedNewsSlides({
  articles,
  newsTickerItems = [],
  newsTickerSettings = null,
  contentTypes = [],
  maxSlides = 6,
  nowMs = Date.now(),
}: BuildFeaturedSlidesInput): FeaturedNewsSlide[] {
  const slides: FeaturedNewsSlide[] = [];
  const seenTitles = new Set<string>();
  const excludedArticleIds = new Set<string>();
  const seenArticleIds = new Set<string>();

  for (const art of articles || []) {
    if (art && art.show_in_featured === false) {
      excludedArticleIds.add(art.id);
    }
  }

  const publicArticles = (articles || []).filter(
    (art) =>
      art &&
      art.is_published !== false &&
      art.is_visible !== false &&
      isArticleEnabledForFeatured(art) &&
      art.title?.trim()
  );

  for (const art of publicArticles) {
    const meta = resolveContentTypeDisplayMeta(art.type, [...contentTypes]);
    const imageUrl = resolveSlideImageFromArticle(art);
    const normTitle = normalizeTitleForDedup(art.title);
    seenTitles.add(normTitle);
    seenArticleIds.add(art.id);

    slides.push({
      id: `art-${art.id}`,
      source: 'article',
      title: art.title.trim(),
      summary: (art.excerpt || '').trim(),
      categoryLabel: (art.category || meta.label || 'أخبار المنصة').trim(),
      dateIso: art.published_at || '',
      imageUrl,
      isFeatured: Boolean(art.is_featured),
      article: art,
    });
  }

  const activeTickerItems = filterPublicNewsTicker(newsTickerItems, nowMs);
  for (const item of activeTickerItems) {
    if (!item.title?.trim()) continue;
    if (isPlaceholderDefaultTickerItem(item)) continue;

    // القاعدة الصارمة: يُعرض خبر شريط الأخبار في بطاقة الخبر الرئيسية فقط عند تفعيل الخيار + وجود صورة حقيقية (غير فارغة وليست شعار المنصة)
    if (!resolveTickerItemShowInFeatured(item, newsTickerSettings)) continue;
    const validSlideImageUrl = sanitizeSlideImageUrl(item.image_url);
    if (!validSlideImageUrl) continue;

    const linkedId =
      item.target_id || extractArticleIdentifierFromActionUrl(item.action_url);
    if (linkedId && (seenArticleIds.has(linkedId) || excludedArticleIds.has(linkedId))) continue;

    const normTitle = normalizeTitleForDedup(item.title);
    if (seenTitles.has(normTitle)) continue;
    seenTitles.add(normTitle);

    const resolvedAction = resolveTickerActionDestination(item, publicArticles);
    const displayActionUrl =
      resolvedAction.kind === 'navigate'
        ? resolvedAction.path
        : resolvedAction.kind === 'scroll'
          ? resolvedAction.selector
          : resolvedAction.kind === 'external'
            ? resolvedAction.url
            : resolvedAction.kind === 'news-portal'
              ? resolvedAction.path
              : undefined;

    slides.push({
      id: `ticker-${item.id}`,
      source: 'ticker',
      title: item.title.trim(),
      summary: (item.summary || '').trim(),
      categoryLabel: (item.badge_text || 'خبر رسمي').trim(),
      dateIso: item.updated_at || item.created_at || '',
      imageUrl: validSlideImageUrl,
      isFeatured: true,
      actionUrl: displayActionUrl,
      tickerItem: item,
    });
  }

  const sorted = slides.sort((a, b) => {
    const featDiff = (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
    if (featDiff !== 0) return featDiff;

    const imgDiff = (b.imageUrl ? 1 : 0) - (a.imageUrl ? 1 : 0);
    if (imgDiff !== 0) return imgDiff;

    const aMs = Date.parse(a.dateIso || '') || 0;
    const bMs = Date.parse(b.dateIso || '') || 0;
    if (bMs !== aMs) return bMs - aMs;

    const aPriority = a.source === 'ticker' ? Number(a.tickerItem?.priority || 0) : 0;
    const bPriority = b.source === 'ticker' ? Number(b.tickerItem?.priority || 0) : 0;
    return bPriority - aPriority;
  });

  const safeMax = Math.max(1, maxSlides);
  return sorted.slice(0, safeMax);
}
