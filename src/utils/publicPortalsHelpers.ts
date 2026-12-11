/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال نقية لبوابات العرض المستقلة وقسم «صور الاجتماعية»
 */

import type {
  AwarenessArticle,
  Campaign,
  EventItem,
  Initiative,
  NewsTickerItem,
  Product,
  ProductiveFamily,
  Project,
} from '../types/phase2';
import { getStableShareId } from './shareLinks';
import {
  filterPublicCampaigns,
  filterPublicInitiatives,
  filterPublicNewsTicker,
  filterPublicProductiveFamilies,
  filterPublicProducts,
  filterPublicProjects,
  hasSoftDelete,
} from './supabaseCacheValidators';
import { normalizeAssetUrlKey } from './mediaCleanup';

export interface SocialPhotoGalleryItem {
  id: string;
  title: string;
  imageUrl: string;
  category: string;
  caption?: string;
  photoCredit?: string;
  dateIso?: string;
  sourceType: 'photo_article' | 'article_photo' | 'event_photo' | 'event_media';
  sharePath: string;
  article?: AwarenessArticle;
}

const PHOTO_TYPE_SLUGS = new Set([
  'photo',
  'photos',
  'photo_report',
  'photo-report',
  'gallery',
  'images',
]);

export function isValidPublicPhotoUrl(url?: string | null): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (clean === '/logo-reform.svg' || clean === '/logo-alijtimaiah.png' || clean === '/og-default.png') {
    return false;
  }
  return (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('/') ||
    clean.startsWith('data:image/')
  );
}

export function isPhotoReportArticle(article: Partial<AwarenessArticle> | null | undefined): boolean {
  if (!article) return false;
  const typeNorm = String(article.type || '').trim().toLowerCase();
  if (PHOTO_TYPE_SLUGS.has(typeNorm)) return true;
  if (typeNorm === 'infographic' || typeNorm === 'video' || typeNorm === 'podcast' || typeNorm === 'livestream') {
    return false;
  }
  const cat = String(article.category || '').trim();
  return cat.includes('صور') || cat.includes('تصوير') || cat.includes('عدسة');
}

export function collectSocialPhotosGallery(params: {
  articles?: ReadonlyArray<AwarenessArticle>;
  events?: ReadonlyArray<EventItem>;
  eventMedia?: ReadonlyArray<{
    id?: string;
    event_id?: string;
    media_url?: string;
    media_type?: string;
    caption?: string;
    created_at?: string;
  }>;
}): SocialPhotoGalleryItem[] {
  const result: SocialPhotoGalleryItem[] = [];
  const seenKeys = new Set<string>();

  const tryPush = (item: SocialPhotoGalleryItem) => {
    if (!isValidPublicPhotoUrl(item.imageUrl)) return;
    const key = normalizeAssetUrlKey(item.imageUrl) || item.imageUrl.trim();
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    result.push(item);
  };

  const publishedArticles = (params.articles || []).filter(
    (a) => a && a.is_published !== false && a.is_visible !== false && !hasSoftDelete(a as any)
  );

  const publishedEvents = (params.events || []).filter(
    (e) => e && e.is_published !== false && !hasSoftDelete(e as any)
  );
  const eventMap = new Map<string, EventItem>(publishedEvents.map((e) => [e.id, e]));

  // 1. الأولوية لتقارير ومقالات الصور الصريحة
  for (const art of publishedArticles) {
    if (!isPhotoReportArticle(art)) continue;
    const imgUrl = (art.image_url || art.thumbnail_url || '').trim();
    tryPush({
      id: `photo-art-${art.id}`,
      title: art.title,
      imageUrl: imgUrl,
      category: art.category || 'صور الاجتماعية',
      caption: art.excerpt || '',
      photoCredit: (art.photo_credit || art.author || art.author_name || '').trim() || undefined,
      dateIso: art.published_at,
      sourceType: 'photo_article',
      sharePath: `/media/${getStableShareId(art)}`,
      article: art,
    });
  }

  // 2. صور وسائط الفعاليات المعتمدة
  for (const em of params.eventMedia || []) {
    if (!em || (em.media_type && em.media_type !== 'image')) continue;
    const parentEvent = em.event_id ? eventMap.get(em.event_id) : undefined;
    if (em.event_id && !parentEvent && publishedEvents.length > 0) continue;
    const imgUrl = (em.media_url || '').trim();
    tryPush({
      id: `event-media-${em.id || imgUrl}`,
      title: em.caption || parentEvent?.title || 'توثيق ميداني',
      imageUrl: imgUrl,
      category: 'الفعاليات الميدانية',
      caption: parentEvent?.location || '',
      dateIso: em.created_at || parentEvent?.date,
      sourceType: 'event_media',
      sharePath: '/photos',
    });
  }

  // 3. صور أغلفة الفعاليات المنشورة
  for (const ev of publishedEvents) {
    const imgUrl = (ev.image_url || ev.cover_image || '').trim();
    tryPush({
      id: `event-photo-${ev.id}`,
      title: ev.title,
      imageUrl: imgUrl,
      category: 'الفعاليات والأنشطة',
      caption: ev.objective || ev.location || '',
      dateIso: ev.date,
      sourceType: 'event_photo',
      sharePath: '/news-events',
    });
  }

  // 4. صور المواد الإعلامية المنشورة (المقالات والتغطيات ذات الصور الخاصة)
  for (const art of publishedArticles) {
    if (art.type === 'infographic' || art.type === 'video' || art.type === 'livestream') continue;
    const imgUrl = (art.image_url || art.thumbnail_url || '').trim();
    tryPush({
      id: `art-photo-${art.id}`,
      title: art.title,
      imageUrl: imgUrl,
      category: art.category || 'تغطيات المنصة',
      caption: art.excerpt || '',
      photoCredit: (art.photo_credit || '').trim() || undefined,
      dateIso: art.published_at,
      sourceType: 'article_photo',
      sharePath: `/media/${getStableShareId(art)}`,
      article: art,
    });
  }

  return result;
}

export interface UnifiedNewsEventEntry {
  kind: 'news' | 'event';
  id: string;
  title: string;
  summary: string;
  categoryLabel: string;
  isUrgent?: boolean;
  dateIso?: string;
  dateTimestamp: number;
  imageUrl?: string;
  location?: string;
  time?: string;
  actionUrl?: string;
  newsItem?: NewsTickerItem;
  eventItem?: EventItem;
}

export function buildNewsEventsFeed(params: {
  newsItems?: ReadonlyArray<NewsTickerItem>;
  events?: ReadonlyArray<EventItem>;
  nowMs?: number;
  tab?: 'all' | 'news' | 'events';
  query?: string;
}): UnifiedNewsEventEntry[] {
  const nowMs = params.nowMs ?? Date.now();
  const visibleNews = filterPublicNewsTicker(params.newsItems || [], nowMs);
  const visibleEvents = (params.events || []).filter(
    (e) => e && e.is_published !== false && !hasSoftDelete(e as any)
  );

  const entries: UnifiedNewsEventEntry[] = [];

  if (params.tab !== 'events') {
    for (const item of visibleNews) {
      const cat = String(item.category || '').trim();
      const isUrgent = cat === 'urgent' || cat === 'عاجل' || cat === 'important' || cat === 'هام';
      const ts = Date.parse(item.created_at || item.updated_at || '') || 0;
      entries.push({
        kind: 'news',
        id: `news-${item.id}`,
        title: item.title,
        summary: item.summary || '',
        categoryLabel: item.badge_text?.trim() || (isUrgent ? 'عاجل' : 'خبر رسمي'),
        isUrgent,
        dateIso: item.created_at || item.updated_at,
        dateTimestamp: ts,
        imageUrl: isValidPublicPhotoUrl(item.image_url) ? item.image_url : undefined,
        actionUrl: item.action_url,
        newsItem: item,
      });
    }
  }

  if (params.tab !== 'news') {
    for (const ev of visibleEvents) {
      const ts = Date.parse(ev.date || ev.created_at || '') || 0;
      const rawImg = (ev.image_url || ev.cover_image || '').trim();
      entries.push({
        kind: 'event',
        id: `event-${ev.id}`,
        title: ev.title,
        summary: ev.objective || '',
        categoryLabel: 'فعالية مجتمعية',
        dateIso: ev.date || ev.created_at,
        dateTimestamp: ts,
        imageUrl: isValidPublicPhotoUrl(rawImg) ? rawImg : undefined,
        location: ev.location,
        time: ev.time,
        eventItem: ev,
      });
    }
  }

  const q = (params.query || '').trim().toLowerCase();
  const filtered = q
    ? entries.filter(
        (entry) =>
          entry.title.toLowerCase().includes(q) ||
          entry.summary.toLowerCase().includes(q) ||
          (entry.location || '').toLowerCase().includes(q) ||
          entry.categoryLabel.toLowerCase().includes(q)
      )
    : entries;

  return filtered.sort((a, b) => {
    if ((b.isUrgent ? 1 : 0) !== (a.isUrgent ? 1 : 0)) {
      return (b.isUrgent ? 1 : 0) - (a.isUrgent ? 1 : 0);
    }
    return b.dateTimestamp - a.dateTimestamp;
  });
}

export type UnifiedProjectPortalEntry =
  | { kind: 'project'; id: string; title: string; summary: string; imageUrl?: string; routePath: string; item: Project }
  | { kind: 'initiative'; id: string; title: string; summary: string; imageUrl?: string; routePath: string; item: Initiative }
  | { kind: 'campaign'; id: string; title: string; summary: string; imageUrl?: string; routePath: string; item: Campaign };

export function buildUnifiedProjectsFeed(params: {
  projects?: ReadonlyArray<Project>;
  initiatives?: ReadonlyArray<Initiative>;
  campaigns?: ReadonlyArray<Campaign>;
  tab?: 'all' | 'projects' | 'initiatives' | 'campaigns';
  query?: string;
}): UnifiedProjectPortalEntry[] {
  const pubProjects = filterPublicProjects(params.projects || []);
  const pubInitiatives = filterPublicInitiatives(params.initiatives || []);
  const pubCampaigns = filterPublicCampaigns(params.campaigns || []).filter(
    (c) => c.status === 'active' || c.status === 'completed' || c.status === 'upcoming'
  );

  const items: UnifiedProjectPortalEntry[] = [];

  if (params.tab === 'all' || !params.tab || params.tab === 'campaigns') {
    for (const c of pubCampaigns) {
      const img = (c.cover_image || c.image_url || '').trim();
      items.push({
        kind: 'campaign',
        id: c.id,
        title: c.title,
        summary: c.goal_statement || '',
        imageUrl: isValidPublicPhotoUrl(img) ? img : undefined,
        routePath: `/campaign/${getStableShareId(c)}`,
        item: c,
      });
    }
  }

  if (params.tab === 'all' || !params.tab || params.tab === 'initiatives') {
    for (const i of pubInitiatives) {
      const img = (i.cover_image || i.image_url || '').trim();
      items.push({
        kind: 'initiative',
        id: i.id,
        title: i.name,
        summary: i.goal || i.problem || '',
        imageUrl: isValidPublicPhotoUrl(img) ? img : undefined,
        routePath: `/initiative/${getStableShareId(i)}`,
        item: i,
      });
    }
  }

  if (params.tab === 'all' || !params.tab || params.tab === 'projects') {
    for (const p of pubProjects) {
      const img = (String((p as any).cover_image || '') || p.image_url || '').trim();
      items.push({
        kind: 'project',
        id: p.id,
        title: p.title,
        summary: p.description || p.goal || '',
        imageUrl: isValidPublicPhotoUrl(img) ? img : undefined,
        routePath: `/development/${getStableShareId(p)}`,
        item: p,
      });
    }
  }

  const q = (params.query || '').trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (it) =>
      it.title.toLowerCase().includes(q) ||
      it.summary.toLowerCase().includes(q)
  );
}

export function filterMarketCatalog(params: {
  products: ReadonlyArray<Product>;
  families: ReadonlyArray<ProductiveFamily>;
  category?: string;
  familyId?: string;
  query?: string;
  sortBy?: 'featured' | 'price_asc' | 'price_desc';
}): Product[] {
  const activeFamilies = new Set(filterPublicProductiveFamilies(params.families).map((f) => f.id));
  const publicProducts = filterPublicProducts(params.products).filter(
    (p) => !p.family_id || activeFamilies.size === 0 || activeFamilies.has(p.family_id)
  );

  const cleanCat = (params.category || '').trim();
  const cleanFamily = (params.familyId || '').trim();
  const q = (params.query || '').trim().toLowerCase();

  let list = publicProducts.filter((p) => {
    if (cleanCat && cleanCat !== 'all' && (p.category || '').trim() !== cleanCat) {
      return false;
    }
    if (cleanFamily && cleanFamily !== 'all' && p.family_id !== cleanFamily) {
      return false;
    }
    if (q) {
      const hay = `${p.name} ${p.description || ''} ${p.family_name || ''} ${p.category || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (params.sortBy === 'price_asc') {
    list = [...list].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  } else if (params.sortBy === 'price_desc') {
    list = [...list].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
  }

  return list;
}
