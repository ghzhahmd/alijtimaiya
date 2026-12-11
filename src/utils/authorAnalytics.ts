/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * محرك إحصائيات ومتابعة الكتّاب والمراسلين (Author Analytics & Tracking Pure Helpers)
 * يحسب المؤشرات الفعلية بدقة من المواد المنشورة وسجلات المتابعة المعتمدة (Zero Mock Data).
 */

import type { AwarenessArticle, ContentTypeItem, NewsTickerItem } from '../types/phase2';
import { resolveContentTypeDisplayMeta } from './contentTypeHelpers';
import { upgradeYouTubeThumbnailUrl } from './featuredNewsSlider';

export interface AuthorProfileSummary {
  authorKey: string;
  authorName: string;
  authorAvatar: string;
  authorRole: string;
  publishedCount: number;
  articlesOnlyCount: number;
  totalViews: number;
  averageViews: number;
  followersCount: number;
  isFollowing: boolean;
  topArticle: AwarenessArticle | null;
  latestPublishedAt: string;
  articles: AwarenessArticle[];
}

export interface TickerEnabledArticleEntry {
  id: string;
  article: AwarenessArticle;
  title: string;
  summary: string;
  badgeText: string;
  imageUrl: string;
}

export function normalizeAuthorKey(authorName?: string | null): string {
  return String(authorName || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function resolveArticleAuthorName(article: Partial<AwarenessArticle> | null | undefined): string {
  if (!article) return '';
  return String(article.author || article.author_name || '').trim();
}

export function computeAuthorStats(
  authorName: string,
  articles: readonly AwarenessArticle[],
  followerCountsByKey: Record<string, number> = {},
  followedAuthorKeys: ReadonlySet<string> = new Set()
): AuthorProfileSummary {
  const cleanName = authorName.trim();
  const key = normalizeAuthorKey(cleanName);

  const matching = (articles || [])
    .filter((a) => {
      if (!a || a.is_published === false || a.is_visible === false) return false;
      return normalizeAuthorKey(resolveArticleAuthorName(a)) === key;
    })
    .sort((a, b) => {
      const timeB = Date.parse(b.published_at || '') || 0;
      const timeA = Date.parse(a.published_at || '') || 0;
      return timeB - timeA;
    });

  let avatar = '';
  let role = '';
  let totalViews = 0;
  let articlesOnlyCount = 0;
  let topArticle: AwarenessArticle | null = null;

  for (const art of matching) {
    if (!avatar && art.author_avatar?.trim()) {
      avatar = art.author_avatar.trim();
    }
    if (!role && art.author_role?.trim()) {
      role = art.author_role.trim();
    }
    if (art.type === 'article') {
      articlesOnlyCount++;
    }
    const views = Number(art.views_count) || 0;
    totalViews += views;
    if (!topArticle || views > (Number(topArticle.views_count) || 0)) {
      topArticle = art;
    }
  }

  const publishedCount = matching.length;
  const averageViews = publishedCount > 0 ? Math.round(totalViews / publishedCount) : 0;
  const rawFollowers = Number(followerCountsByKey[key] ?? followerCountsByKey[cleanName] ?? 0);
  const followersCount = Number.isFinite(rawFollowers) && rawFollowers >= 0 ? Math.round(rawFollowers) : 0;

  return {
    authorKey: key,
    authorName: cleanName,
    authorAvatar: avatar,
    authorRole: role,
    publishedCount,
    articlesOnlyCount,
    totalViews,
    averageViews,
    followersCount,
    isFollowing: followedAuthorKeys.has(key),
    topArticle,
    latestPublishedAt: matching[0]?.published_at || '',
    articles: matching,
  };
}

export function computeAllAuthorSummaries(
  articles: readonly AwarenessArticle[],
  followerCountsByKey: Record<string, number> = {},
  followedAuthorKeys: ReadonlySet<string> = new Set()
): AuthorProfileSummary[] {
  const seenNames = new Map<string, string>();
  for (const art of articles || []) {
    if (!art || art.is_published === false || art.is_visible === false) continue;
    const name = resolveArticleAuthorName(art);
    if (!name) continue;
    const key = normalizeAuthorKey(name);
    if (key && !seenNames.has(key)) {
      seenNames.set(key, name);
    }
  }

  const list: AuthorProfileSummary[] = [];
  for (const name of seenNames.values()) {
    list.push(computeAuthorStats(name, articles, followerCountsByKey, followedAuthorKeys));
  }

  return list.sort((a, b) => {
    if (b.totalViews !== a.totalViews) return b.totalViews - a.totalViews;
    if (b.publishedCount !== a.publishedCount) return b.publishedCount - a.publishedCount;
    return b.followersCount - a.followersCount;
  });
}

export function applyAuthorFollowToggle(
  currentFollowersCount: number,
  currentlyFollowing: boolean
): { followersCount: number; isFollowing: boolean } {
  const base = Math.max(0, Math.round(Number(currentFollowersCount) || 0));
  if (currentlyFollowing) {
    return {
      followersCount: Math.max(0, base - 1),
      isFollowing: false,
    };
  }
  return {
    followersCount: base + 1,
    isFollowing: true,
  };
}

export function buildTickerArticlesEntries(
  articles: readonly AwarenessArticle[],
  existingTickerItems: readonly NewsTickerItem[] = [],
  contentTypes: readonly ContentTypeItem[] = []
): TickerEnabledArticleEntry[] {
  const existingTargetIds = new Set<string>();
  const existingTitles = new Set<string>();

  for (const t of existingTickerItems || []) {
    if (t?.target_id) existingTargetIds.add(String(t.target_id));
    if (t?.title?.trim()) existingTitles.add(t.title.trim().replace(/\s+/g, ' ').toLowerCase());
  }

  const entries: TickerEnabledArticleEntry[] = [];
  for (const art of articles || []) {
    if (!art) continue;
    if (art.is_published === false || art.is_visible === false) continue;
    if (art.show_in_ticker !== true) continue;
    const cleanTitle = (art.title || '').trim();
    if (!cleanTitle) continue;
    if (existingTargetIds.has(art.id)) continue;

    const normTitle = cleanTitle.replace(/\s+/g, ' ').toLowerCase();
    if (existingTitles.has(normTitle)) continue;

    const meta = resolveContentTypeDisplayMeta(art.type, [...contentTypes]);
    const rawImg = (art.image_url || art.thumbnail_url || '').trim();
    const imgUrl = rawImg && rawImg !== '/logo-reform.svg' ? upgradeYouTubeThumbnailUrl(rawImg, 'mqdefault') : '';

    entries.push({
      id: art.id,
      article: art,
      title: cleanTitle,
      summary: (art.excerpt || '').trim(),
      badgeText: (art.category || meta.label || 'خبر المنصة').trim(),
      imageUrl: imgUrl,
    });
  }

  return entries;
}
