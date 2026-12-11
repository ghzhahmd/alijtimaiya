/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لإدارة وتنسيق وربط أنواع المحتوى الإعلامي ديناميكياً
 */

import { DEFAULT_CONTENT_TYPES } from '../data/awareness_articles_default';
import type { AwarenessArticle, ContentTypeItem } from '../types/phase2';
import { isExplicitReelArticle } from './reelsHelpers';

export interface ContentTypeDisplayMeta {
  key: string;
  label: string;
  iconName: string;
  adminBadgeClass: string;
  stripIconBoxClass: string;
  stripBorderClass: string;
}

const BUILTIN_STYLE_MAP: Record<
  string,
  Pick<ContentTypeDisplayMeta, 'iconName' | 'adminBadgeClass' | 'stripIconBoxClass' | 'stripBorderClass'>
> = {
  article: {
    iconName: 'BookOpen',
    adminBadgeClass: 'text-blue-700 bg-blue-50',
    stripIconBoxClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    stripBorderClass: 'border-blue-900/40',
  },
  video: {
    iconName: 'Video',
    adminBadgeClass: 'text-emerald-700 bg-emerald-50',
    stripIconBoxClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    stripBorderClass: 'border-emerald-900/40',
  },
  livestream: {
    iconName: 'Video',
    adminBadgeClass: 'text-emerald-700 bg-emerald-50',
    stripIconBoxClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    stripBorderClass: 'border-emerald-900/40',
  },
  podcast: {
    iconName: 'Mic',
    adminBadgeClass: 'text-amber-700 bg-amber-50',
    stripIconBoxClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    stripBorderClass: 'border-amber-900/40',
  },
  infographic: {
    iconName: 'Image',
    adminBadgeClass: 'text-purple-700 bg-purple-50',
    stripIconBoxClass: 'bg-[#0956e8]/30 text-[#e5b842] border-[#e5b842]/45',
    stripBorderClass: 'border-blue-300/25',
  },
};

const CUSTOM_FALLBACK_STYLE: Pick<
  ContentTypeDisplayMeta,
  'iconName' | 'adminBadgeClass' | 'stripIconBoxClass' | 'stripBorderClass'
> = {
  iconName: 'FileText',
  adminBadgeClass: 'text-indigo-700 bg-indigo-50',
  stripIconBoxClass: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
  stripBorderClass: 'border-blue-400/25',
};

export function resolveContentTypeDisplayMeta(
  key: string,
  contentTypes: ContentTypeItem[]
): ContentTypeDisplayMeta {
  const normalizedKey = (key || '').trim();
  const matched =
    contentTypes.find((c) => c.key === normalizedKey) ||
    (normalizedKey === 'livestream' ? contentTypes.find((c) => c.key === 'video') : undefined);

  const defaultDef = DEFAULT_CONTENT_TYPES.find((d) => d.key === normalizedKey);
  const style = BUILTIN_STYLE_MAP[normalizedKey] || CUSTOM_FALLBACK_STYLE;

  const fallbackLabel =
    defaultDef?.name ||
    (normalizedKey === 'livestream'
      ? contentTypes.find((c) => c.key === 'video')?.name || 'فيديو'
      : normalizedKey || 'محتوى');

  return {
    key: normalizedKey,
    label: matched?.name?.trim() || fallbackLabel,
    iconName: matched?.icon?.trim() || style.iconName,
    adminBadgeClass: style.adminBadgeClass,
    stripIconBoxClass: style.stripIconBoxClass,
    stripBorderClass: style.stripBorderClass,
  };
}

export interface ContentTypeStrip {
  contentType: ContentTypeItem;
  meta: ContentTypeDisplayMeta;
  articles: AwarenessArticle[];
  includeVideoAds: boolean;
}

export function articleMatchesContentType(articleType: string, contentTypeKey: string): boolean {
  if (articleType === contentTypeKey) return true;
  if (contentTypeKey === 'video' && articleType === 'livestream') return true;
  return false;
}

export function resolveVisibleContentTypeStrips(
  contentTypes: ContentTypeItem[],
  visibleArticles: AwarenessArticle[],
  videoAdsCount = 0,
  maxPerStrip = 4,
  options?: { reelsCount?: number }
): ContentTypeStrip[] {
  const sourceTypes =
    contentTypes && contentTypes.length > 0 ? contentTypes : DEFAULT_CONTENT_TYPES;

  const orderedVisible = [...sourceTypes]
    .filter((ct) => ct.isVisible !== false)
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));

  const strips: ContentTypeStrip[] = [];
  const reelsCount = Math.max(0, Number(options?.reelsCount || 0));

  for (const ct of orderedVisible) {
    const isVideoBucket = ct.key === 'video' || ct.key === 'livestream';
    const matchedArticles = visibleArticles
      .filter((a) => {
        if (!articleMatchesContentType(a.type, ct.key)) return false;
        // Strict separation: never duplicate explicit short reels inside the regular 16:9 video carousel
        if (isVideoBucket && isExplicitReelArticle(a)) return false;
        return true;
      })
      .slice(0, maxPerStrip);

    const includeVideoAds = ct.key === 'video' && videoAdsCount > 0;
    const hasReelsForVideoStrip = isVideoBucket && reelsCount > 0;
    if (matchedArticles.length === 0 && !includeVideoAds && !hasReelsForVideoStrip) {
      continue;
    }

    strips.push({
      contentType: ct,
      meta: resolveContentTypeDisplayMeta(ct.key, orderedVisible),
      articles: matchedArticles,
      includeVideoAds,
    });
  }

  return strips;
}
