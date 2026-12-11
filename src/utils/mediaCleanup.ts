/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لتنظيف الملفات والمرفقات والسجلات المرتبطة بأمان دون كسر أي مراجع مستخدمة في المنصة.
 */

import type {
  AwarenessArticle,
  Campaign,
  EventItem,
  Initiative,
  NewsTickerItem,
  Partner,
  Product,
  ProductiveFamily,
  Project,
} from '../types/phase2';

export interface StorageObjectKey {
  bucket: string;
  objectPath: string;
  canonical: string;
}

const PROTECTED_STATIC_PATHS = new Set([
  '/logo-reform.svg',
  '/logo-alijtimaiah.png',
  '/og-default.png',
  '/favicon.ico',
]);

export function isProtectedStaticAssetUrl(url: string): boolean {
  const clean = url.trim().toLowerCase();
  if (!clean) return true;
  if (PROTECTED_STATIC_PATHS.has(clean)) return true;
  if (clean.startsWith('/icons/')) return true;
  return false;
}

export function extractStorageObjectKey(fileUrl?: string | null): StorageObjectKey | null {
  if (!fileUrl || typeof fileUrl !== 'string') return null;
  const trimmed = fileUrl.trim();
  if (!trimmed) return null;
  const match = trimmed.match(
    /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/([^?#]+)/i
  );
  if (!match) return null;
  const bucket = match[1].trim();
  let objectPath = match[2].trim();
  try {
    objectPath = decodeURIComponent(objectPath);
  } catch {
    // keep raw path if malformed URI sequence
  }
  if (!bucket || !objectPath) return null;
  return {
    bucket,
    objectPath,
    canonical: `storage:${bucket.toLowerCase()}/${objectPath}`,
  };
}

export function normalizeAssetUrlKey(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || isProtectedStaticAssetUrl(trimmed)) return '';

  const storageKey = extractStorageObjectKey(trimmed);
  if (storageKey) return storageKey.canonical;

  if (trimmed.startsWith('data:')) return '';
  return trimmed.replace(/#.*$/, '');
}

export function collectEntityAssetUrls(
  entity: Record<string, any> | null | undefined,
  options: { includeAuthorAvatar?: boolean } = {}
): string[] {
  if (!entity || typeof entity !== 'object') return [];
  const rawCandidates: unknown[] = [
    entity.image_url,
    entity.thumbnail_url,
    entity.media_url,
    entity.cover_image,
    entity.file_path,
    entity.avatar_url,
    entity.logo_url,
  ];
  if (options.includeAuthorAvatar) {
    rawCandidates.push(entity.author_avatar);
  }
  if (Array.isArray(entity.images)) {
    rawCandidates.push(...entity.images);
  }
  if (Array.isArray(entity.documents)) {
    for (const doc of entity.documents) {
      if (doc && typeof doc === 'object' && typeof doc.url === 'string') {
        rawCandidates.push(doc.url);
      }
    }
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const cand of rawCandidates) {
    if (typeof cand !== 'string') continue;
    const clean = cand.trim();
    const key = normalizeAssetUrlKey(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

export interface ActiveAssetsSnapshot {
  siteSettingsValue?: Record<string, any> | null;
  awarenessArticles?: ReadonlyArray<Partial<AwarenessArticle> & { deleted_at?: unknown }>;
  projects?: ReadonlyArray<Partial<Project> & { deleted_at?: unknown }>;
  initiatives?: ReadonlyArray<Partial<Initiative> & { deleted_at?: unknown }>;
  campaigns?: ReadonlyArray<Partial<Campaign> & { deleted_at?: unknown }>;
  events?: ReadonlyArray<Partial<EventItem> & { deleted_at?: unknown }>;
  eventMedia?: ReadonlyArray<{ media_url?: string; url?: string; deleted_at?: unknown }>;
  products?: ReadonlyArray<Partial<Product> & { deleted_at?: unknown }>;
  productiveFamilies?: ReadonlyArray<Partial<ProductiveFamily> & { deleted_at?: unknown }>;
  partners?: ReadonlyArray<Partial<Partner> & { deleted_at?: unknown }>;
  impactMakers?: ReadonlyArray<{ avatar_url?: string; image_url?: string; deleted_at?: unknown }>;
  newsTickerItems?: ReadonlyArray<Partial<NewsTickerItem>>;
}

export function collectActiveAssetReferenceKeys(snapshot: ActiveAssetsSnapshot): Set<string> {
  const keys = new Set<string>();

  const addUrl = (url: unknown) => {
    if (typeof url !== 'string') return;
    const key = normalizeAssetUrlKey(url);
    if (key) keys.add(key);
  };

  if (snapshot.siteSettingsValue) {
    const s = snapshot.siteSettingsValue;
    addUrl(s.logo_url);
    addUrl(s.logo_icon_url);
    addUrl(s.hero_bg_image_url);
    addUrl(s.hero_image_url);
    addUrl(s.default_og_image);
    addUrl(s.favicon_url);
  }

  const addList = (
    items: ReadonlyArray<Record<string, any>> | undefined,
    includeAuthorAvatar = false
  ) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item || item.deleted_at) continue;
      const urls = collectEntityAssetUrls(item, { includeAuthorAvatar });
      for (const u of urls) {
        const k = normalizeAssetUrlKey(u);
        if (k) keys.add(k);
      }
      if (typeof item.url === 'string') addUrl(item.url);
    }
  };

  addList(snapshot.awarenessArticles as any, true);
  addList(snapshot.projects as any);
  addList(snapshot.initiatives as any);
  addList(snapshot.campaigns as any);
  addList(snapshot.events as any);
  addList(snapshot.eventMedia as any);
  addList(snapshot.products as any);
  addList(snapshot.productiveFamilies as any);
  addList(snapshot.partners as any);
  addList(snapshot.impactMakers as any);
  addList(snapshot.newsTickerItems as any);

  return keys;
}

export function filterOrphanedStorageUrls(
  candidateUrls: ReadonlyArray<string>,
  activeReferenceKeys: ReadonlySet<string>
): string[] {
  const seenKeys = new Set<string>();
  const orphaned: string[] = [];

  for (const rawUrl of candidateUrls) {
    if (typeof rawUrl !== 'string') continue;
    const clean = rawUrl.trim();
    const key = normalizeAssetUrlKey(clean);
    if (!key || seenKeys.has(key)) continue;
    if (activeReferenceKeys.has(key)) continue;
    if (!extractStorageObjectKey(clean)) continue;
    seenKeys.add(key);
    orphaned.push(clean);
  }

  return orphaned;
}

export function matchesLinkedNewsTickerItem(
  tickerItem: Partial<NewsTickerItem> | null | undefined,
  targetId: string,
  options?: {
    entityPrefix?: 'campaign' | 'initiative' | 'development' | 'project' | 'media' | 'article' | 'product';
    shareId?: number;
    slug?: string;
  }
): boolean {
  if (!tickerItem || !targetId) return false;
  const cleanId = targetId.trim();
  if (!cleanId) return false;

  if (tickerItem.target_id && tickerItem.target_id.trim() === cleanId) {
    return true;
  }

  const actionUrl = (tickerItem.action_url || '').trim();
  if (!actionUrl) return false;

  if (actionUrl.includes(cleanId)) {
    return true;
  }

  const routePrefixes: Record<string, string[]> = {
    campaign: ['campaign', 'c', 'camp'],
    initiative: ['initiative', 'i', 'init'],
    development: ['development', 'project', 'p', 'proj'],
    project: ['development', 'project', 'p', 'proj'],
    media: ['media', 'm', 'article', 'art'],
    article: ['media', 'm', 'article', 'art'],
    product: ['product', 'pr', 'prod'],
  };

  const prefixes = options?.entityPrefix ? routePrefixes[options.entityPrefix] || [] : [];
  const identifiers = [
    options?.shareId && Number.isInteger(options.shareId) ? String(options.shareId) : '',
    options?.slug ? options.slug.trim() : '',
  ].filter(Boolean);

  for (const ident of identifiers) {
    for (const pref of prefixes) {
      if (
        actionUrl === `/${pref}/${ident}` ||
        actionUrl.startsWith(`/${pref}/${ident}?`) ||
        actionUrl.startsWith(`/${pref}/${ident}#`) ||
        actionUrl === `#${pref}-${ident}`
      ) {
        return true;
      }
    }
  }

  return false;
}
