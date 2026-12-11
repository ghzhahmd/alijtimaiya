/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * نواة معالجة الروابط المختصرة المتسلسلة ووسوم Open Graph / Twitter Cards
 * متوافقة بالكامل مع Vercel Serverless Functions وخادم Express الموحد
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type CanonicalShareType = 'initiative' | 'campaign' | 'development' | 'media' | 'product';

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://mrvbuiameevozjbpqmvv.supabase.co';

const SUPABASE_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ydmJ1aWFtZWV2b3pqYnBxbXZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1MDY3OTYsImV4cCI6MjEwNzA4Mjc5Nn0.uNlooTxzGY9HyjzhY9nKAdwiQsJobvTWKk22LGUK3fQ';

let cachedClient: SupabaseClient | null = null;

export function getOgSupabaseClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  try {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false },
    });
  } catch {
    cachedClient = null;
  }
  return cachedClient;
}

export function escapeHtmlServer(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function extractYouTubeIdServer(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const regExp =
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|shorts\/|live\/)|youtu\.be\/)([^"&?/\s]{11})/i;
  const match = url.match(regExp);
  return match ? match[1] : null;
}

export function normalizeCanonicalType(raw?: string): CanonicalShareType | '' {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'i' || val === 'initiative' || val === 'initiatives') return 'initiative';
  if (val === 'c' || val === 'campaign' || val === 'campaigns') return 'campaign';
  if (val === 'p' || val === 'project' || val === 'projects' || val === 'development') return 'development';
  if (val === 'm' || val === 'media' || val === 'article' || val === 'awareness' || val === 'reel' || val === 'reels') return 'media';
  if (val === 'pr' || val === 'prod' || val === 'product' || val === 'products' || val === 'market') return 'product';
  return '';
}

function assignSequentialIdsServer<
  T extends { id: string; share_id?: number; created_at?: string; published_at?: string; reports?: any }
>(rows: T[]): Array<T & { resolved_share_id: number }> {
  const withMeta = rows.map((row) => {
    let explicitId: number | undefined =
      typeof row.share_id === 'number' && Number.isInteger(row.share_id) && row.share_id > 0
        ? row.share_id
        : undefined;

    if (!explicitId && Array.isArray(row.reports)) {
      const meta = row.reports.find((r: any) => r && r.type === 'campaign_meta');
      if (meta && typeof meta.share_id === 'number' && meta.share_id > 0) {
        explicitId = meta.share_id;
      }
    }

    return { row, explicitId };
  });

  const usedIds = new Set<number>();
  for (const item of withMeta) {
    if (item.explicitId) usedIds.add(item.explicitId);
  }

  const chronological = [...withMeta].sort((a, b) => {
    const timeA = new Date(a.row.created_at || a.row.published_at || 0).getTime() || 0;
    const timeB = new Date(b.row.created_at || b.row.published_at || 0).getTime() || 0;
    if (timeA !== timeB) return timeA - timeB;
    return String(a.row.id).localeCompare(String(b.row.id));
  });

  let nextId = 1;
  const assignedMap = new Map<string, number>();

  for (const item of chronological) {
    if (item.explicitId) {
      assignedMap.set(item.row.id, item.explicitId);
    } else {
      while (usedIds.has(nextId)) {
        nextId += 1;
      }
      assignedMap.set(item.row.id, nextId);
      usedIds.add(nextId);
      nextId += 1;
    }
  }

  return rows.map((row) => ({
    ...row,
    resolved_share_id: assignedMap.get(row.id) || 1,
  }));
}

function matchesRecordServer(
  row: { id: string; resolved_share_id: number; slug?: string; short_code?: string },
  cleanTarget: string
): boolean {
  const target = cleanTarget.trim().toLowerCase();
  if (!target) return false;

  if (/^\d+$/.test(target) && row.resolved_share_id === Number(target)) {
    return true;
  }

  const rec = (row.id || '').trim().toLowerCase();
  if (rec === target) return true;
  if (row.short_code && String(row.short_code).trim().toLowerCase() === target) return true;
  if (row.slug && String(row.slug).trim().toLowerCase() === target) return true;
  if (target.length >= 6 && rec.startsWith(target)) return true;

  return false;
}

export interface CrawlerShareEntity {
  id: string;
  shareSegment: string;
  type: CanonicalShareType;
  categoryLabel: string;
  title: string;
  description: string;
  raw_image_url: string;
  shortPath: string;
  siteName: string;
  fallbackLogoUrl?: string;
  raw_media_url?: string;
  isVideo?: boolean;
  isReel?: boolean;
}

export async function fetchPlatformMeta(): Promise<{ siteName: string; logoUrl?: string }> {
  const client = getOgSupabaseClient();
  if (!client) return { siteName: 'الاجتماعية' };

  try {
    const { data } = await client
      .from('site_settings')
      .select('value')
      .eq('key', 'platform_identity')
      .maybeSingle();

    const val = (data as any)?.value;
    if (val && typeof val === 'object') {
      return {
        siteName: String(val.name || 'الاجتماعية').trim() || 'الاجتماعية',
        logoUrl: typeof val.logo_url === 'string' ? val.logo_url.trim() : undefined,
      };
    }
  } catch {
    // ignore fallback
  }
  return { siteName: 'الاجتماعية' };
}

export async function fetchShareEntityServer(
  query: Record<string, any> = {},
  reqPath: string = ''
): Promise<CrawlerShareEntity | null> {
  const client = getOgSupabaseClient();
  if (!client) return null;

  const rawExplicitType = String(query.t || '').trim();
  let entityType: CanonicalShareType | '' = normalizeCanonicalType(rawExplicitType);
  let targetCode = String(query.id || '').trim();

  // التقاط المسار النظيف /initiative/:id ، /campaign/:id ، /development/:id ، /media/:id ، /reels/:id ، /product/:id
  let isReelPath = false;
  if (reqPath) {
    const cleanPath = reqPath.split('?')[0];
    const parts = cleanPath.split('/').filter(Boolean);
    isReelPath = parts.length >= 2 && (parts[0].toLowerCase() === 'reel' || parts[0].toLowerCase() === 'reels');
    if (parts.length >= 2 && parts[0].toLowerCase() !== 'api') {
      const parsedType = normalizeCanonicalType(parts[0]);
      if (parsedType) {
        entityType = parsedType;
        targetCode = parts[1];
      }
    }
  }

  // التوافق مع المعاملات التقليدية مع عزل الأقسام وعدم إسقاط أي t غير معرف على قسم الإعلام
  if (!entityType && !rawExplicitType) {
    if (query.camp_id || query.campaign) {
      entityType = 'campaign';
      targetCode = String(query.camp_id || query.campaign);
    } else if (query.init_id || query.initiative) {
      entityType = 'initiative';
      targetCode = String(query.init_id || query.initiative);
    } else if (query.proj_id || query.project || query.development) {
      entityType = 'development';
      targetCode = String(query.proj_id || query.project || query.development);
    } else if (query.prod_id || query.product) {
      entityType = 'product';
      targetCode = String(query.prod_id || query.product);
    } else if (query.id || query.article || query.art_id || query.media) {
      entityType = 'media';
      targetCode = String(query.id || query.article || query.art_id || query.media);
    }
  }

  if (!entityType || !targetCode) return null;
  let cleanCode = targetCode;
  try {
    cleanCode = decodeURIComponent(targetCode).trim();
  } catch {
    cleanCode = targetCode.trim();
  }

  const platformMeta = await fetchPlatformMeta();

  try {
    if (entityType === 'campaign') {
      const { data: rows } = await client.from('campaigns').select('*').limit(500);
      const indexed = assignSequentialIdsServer((rows || []) as any[]);
      const found = indexed.find((r) => matchesRecordServer(r, cleanCode));
      if (found) {
        const segment = String(found.resolved_share_id);
        const img =
          found.cover_image && found.cover_image !== '/logo-reform.svg'
            ? found.cover_image
            : found.image_url && found.image_url !== '/logo-reform.svg'
              ? found.image_url
              : '';
        return {
          id: found.id,
          shareSegment: segment,
          type: 'campaign',
          categoryLabel: 'حملة اجتماعية',
          title: found.title,
          description: found.goal_statement || found.title,
          raw_image_url: img,
          shortPath: `/campaign/${segment}`,
          siteName: platformMeta.siteName,
          fallbackLogoUrl: platformMeta.logoUrl,
        };
      }
    }

    if (entityType === 'initiative') {
      const { data: rows } = await client.from('initiatives').select('*').limit(500);
      const indexed = assignSequentialIdsServer((rows || []) as any[]);
      const found = indexed.find((r) => matchesRecordServer(r, cleanCode));
      if (found) {
        const segment = String(found.resolved_share_id);
        const img =
          found.cover_image && found.cover_image !== '/logo-reform.svg'
            ? found.cover_image
            : found.image_url && found.image_url !== '/logo-reform.svg'
              ? found.image_url
              : '';
        return {
          id: found.id,
          shareSegment: segment,
          type: 'initiative',
          categoryLabel: 'مبادرة مجتمعية',
          title: found.name,
          description: found.goal || found.solutions || found.problem || found.name,
          raw_image_url: img,
          shortPath: `/initiative/${segment}`,
          siteName: platformMeta.siteName,
          fallbackLogoUrl: platformMeta.logoUrl,
        };
      }
    }

    if (entityType === 'development') {
      const { data: rows } = await client.from('projects').select('*').limit(500);
      const indexed = assignSequentialIdsServer((rows || []) as any[]);
      const found = indexed.find((r) => matchesRecordServer(r, cleanCode));
      if (found) {
        const segment = String(found.resolved_share_id);
        const firstArrImg =
          Array.isArray(found.images) && found.images.length > 0 ? found.images[0] : '';
        const img =
          found.image_url && found.image_url !== '/logo-reform.svg'
            ? found.image_url
            : firstArrImg && firstArrImg !== '/logo-reform.svg'
              ? firstArrImg
              : '';
        return {
          id: found.id,
          shareSegment: segment,
          type: 'development',
          categoryLabel: 'مشروع تنموي',
          title: found.title,
          description: found.description || found.goal || found.title,
          raw_image_url: img,
          shortPath: `/development/${segment}`,
          siteName: platformMeta.siteName,
          fallbackLogoUrl: platformMeta.logoUrl,
        };
      }
    }

    if (entityType === 'media') {
      const cleanArt = cleanCode.replace(/^media-/, '');
      const { data: rows } = await client.from('awareness_articles').select('*').limit(500);
      const publicRows = ((rows || []) as any[]).filter(
        (r) => r && !r.deleted_at && r.is_published !== false && r.is_visible !== false
      );
      const indexed = assignSequentialIdsServer(publicRows);
      const found = indexed.find(
        (r) =>
          matchesRecordServer(r, cleanArt) || matchesRecordServer(r, `art-${cleanArt}`)
      );
      if (found) {
        const segment = String(found.resolved_share_id);
        const ytId = extractYouTubeIdServer(found.media_url);
        const ytThumb = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '';
        const rawMediaUrl = typeof found.media_url === 'string' ? found.media_url.trim() : '';
        const cleanMediaPath = rawMediaUrl.split('?')[0].split('#')[0].toLowerCase();
        const directMediaImg =
          rawMediaUrl &&
          !ytId &&
          !/\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a|pdf|doc|docx|svg)$/i.test(cleanMediaPath) &&
          (/\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(cleanMediaPath) || rawMediaUrl.startsWith('data:image/'))
            ? rawMediaUrl
            : '';
        const candidateImg = [found.image_url, found.thumbnail_url, ytThumb, directMediaImg].find(
          (val) =>
            typeof val === 'string' &&
            val.trim() &&
            val.trim() !== '/logo-reform.svg' &&
            !val.trim().toLowerCase().endsWith('.svg')
        );
        const meta = found.metadata && typeof found.metadata === 'object' ? found.metadata : {};
        const isVideoKind = found.type === 'video' || found.type === 'livestream';
        const isReelFlag = Boolean(found.is_reel === true || meta.is_reel === true || isReelPath);

        return {
          id: found.id,
          shareSegment: segment,
          type: 'media',
          categoryLabel: found.category || 'أخبار ومقالات',
          title: found.seo_title || meta.seo_title || found.title,
          description: found.seo_description || meta.seo_description || found.excerpt || found.subtitle || meta.subtitle || found.title,
          raw_image_url: candidateImg ? candidateImg.trim() : '',
          shortPath: isReelPath ? `/reels/${segment}` : `/media/${segment}`,
          siteName: platformMeta.siteName,
          fallbackLogoUrl: platformMeta.logoUrl,
          raw_media_url: isVideoKind && rawMediaUrl ? rawMediaUrl : undefined,
          isVideo: isVideoKind,
          isReel: isReelFlag,
        };
      }
    }

    if (entityType === 'product') {
      const { data: rows } = await client.from('products').select('*').limit(500);
      const activeRows = ((rows || []) as any[]).filter((r) => !(r && r.deleted_at));
      const indexed = assignSequentialIdsServer(activeRows);
      const cleanProd = cleanCode.replace(/^product-/, '').replace(/^prod-/, '');
      const found = indexed.find((r) => matchesRecordServer(r, cleanCode) || matchesRecordServer(r, cleanProd));
      if (found) {
        const segment = String(found.resolved_share_id);
        let firstImg = '';
        if (Array.isArray(found.images) && found.images.length > 0) {
          firstImg = String(found.images[0] || '').trim();
        } else if (typeof found.images === 'string' && found.images.trim().startsWith('[')) {
          try {
            const parsed = JSON.parse(found.images);
            if (Array.isArray(parsed) && parsed.length > 0) {
              firstImg = String(parsed[0] || '').trim();
            }
          } catch {}
        } else if (typeof found.images === 'string') {
          firstImg = found.images.trim();
        }
        const img =
          firstImg && firstImg !== '/logo-reform.svg'
            ? firstImg
            : found.image_url && found.image_url !== '/logo-reform.svg'
              ? found.image_url
              : '';
        return {
          id: found.id,
          shareSegment: segment,
          type: 'product',
          categoryLabel: found.category || 'منتج أسر منتجة',
          title: found.name,
          description: found.description || found.name,
          raw_image_url: img,
          shortPath: `/product/${segment}`,
          siteName: platformMeta.siteName,
          fallbackLogoUrl: platformMeta.logoUrl,
        };
      }
    }
  } catch {
    // ignore db error
  }

  return null;
}

function isSvgUrl(url: string): boolean {
  const lower = url.split('?')[0].trim().toLowerCase();
  return lower.endsWith('.svg') || url.startsWith('data:image/svg+xml');
}

export function resolveCanonicalOgOrigin(reqHost: string, protocol: string): {
  host: string;
  protocol: string;
  base: string;
} {
  const trimmedHost = String(reqHost || '').split(',')[0].trim();
  const isLegacyOrDefault =
    !trimmedHost ||
    /(?:al-ejtimaiya\.vercel\.app|alijtimaiah\.org|alijtimaiya\.org)$/i.test(trimmedHost);
  const resolvedHost = isLegacyOrDefault ? 'alijtimaiya.com' : trimmedHost;
  const resolvedProtocol = isLegacyOrDefault ? 'https' : protocol || 'https';
  return {
    host: resolvedHost,
    protocol: resolvedProtocol,
    base: `${resolvedProtocol}://${resolvedHost}`,
  };
}

export function resolveOgImageDetails(
  rawImg: string,
  type: CanonicalShareType,
  shareSegment: string,
  reqHost: string,
  protocol: string,
  fallbackLogoUrl?: string
): { url: string; mime: string } {
  const { protocol: effProto, base } = resolveCanonicalOgOrigin(reqHost, protocol);
  const clean = (rawImg || '').trim();

  if (clean.startsWith('data:image/') && !clean.startsWith('data:image/svg+xml')) {
    return {
      url: `${base}/api/og-image?t=${type}&id=${encodeURIComponent(shareSegment)}`,
      mime: 'image/jpeg',
    };
  }

  const lowerPath = clean.split('?')[0].split('#')[0].toLowerCase();
  const isWebpOrAvif = lowerPath.endsWith('.webp') || lowerPath.endsWith('.avif');
  if (isWebpOrAvif) {
    return {
      url: `${base}/api/og-image?t=${type}&id=${encodeURIComponent(shareSegment)}`,
      mime: 'image/jpeg',
    };
  }

  if (clean && (clean.startsWith('http://') || clean.startsWith('https://')) && !isSvgUrl(clean)) {
    return {
      url: effProto === 'https' && clean.startsWith('http://') ? clean.replace(/^http:\/\//i, 'https://') : clean,
      mime: lowerPath.endsWith('.png') ? 'image/png' : 'image/jpeg',
    };
  }

  if (clean && clean.startsWith('/') && !isSvgUrl(clean)) {
    return {
      url: `${base}${clean}`,
      mime: lowerPath.endsWith('.png') ? 'image/png' : 'image/jpeg',
    };
  }

  const cleanFallback = (fallbackLogoUrl || '').trim();
  if (
    cleanFallback &&
    !isSvgUrl(cleanFallback) &&
    !cleanFallback.startsWith('data:image/svg+xml')
  ) {
    if (cleanFallback.startsWith('data:image/')) {
      return {
        url: `${base}/api/og-image?t=${type}&id=${encodeURIComponent(shareSegment)}`,
        mime: 'image/png',
      };
    }
    if (cleanFallback.startsWith('http://') || cleanFallback.startsWith('https://')) {
      return { url: cleanFallback, mime: 'image/png' };
    }
    if (cleanFallback.startsWith('/')) {
      return { url: `${base}${cleanFallback}`, mime: 'image/png' };
    }
  }

  return {
    url: `${base}/og-default.png`,
    mime: 'image/png',
  };
}

export function buildOgTagsBlock(
  entity: CrawlerShareEntity,
  reqHost: string,
  protocol: string
): string {
  const siteName = entity.siteName || 'الاجتماعية';
  const fullTitle = `${entity.title} | ${siteName}`;
  const rawDesc = (entity.description || entity.title).replace(/\s+/g, ' ').trim();
  const description = rawDesc.length > 210 ? `${rawDesc.slice(0, 207).trim()}...` : rawDesc;

  const { host: effHost, protocol: effProto, base } = resolveCanonicalOgOrigin(reqHost, protocol);
  const { url: imageUrl, mime: imageMime } = resolveOgImageDetails(
    entity.raw_image_url,
    entity.type,
    entity.shareSegment,
    effHost,
    effProto,
    entity.fallbackLogoUrl
  );
  const canonicalUrl = `${base}${entity.shortPath}`;

  const cleanMedia = (entity.raw_media_url || '').trim();
  const ytId = cleanMedia ? extractYouTubeIdServer(cleanMedia) : null;
  let videoUrl = '';
  let videoMime = 'video/mp4';
  if (entity.isVideo && cleanMedia) {
    if (ytId) {
      videoUrl = `https://www.youtube.com/embed/${ytId}`;
      videoMime = 'text/html';
    } else if (/^https?:\/\//i.test(cleanMedia)) {
      videoUrl =
        effProto === 'https' && cleanMedia.startsWith('http://')
          ? cleanMedia.replace(/^http:\/\//i, 'https://')
          : cleanMedia;
      const lowerVid = videoUrl.split('?')[0].toLowerCase();
      videoMime = lowerVid.endsWith('.webm') ? 'video/webm' : 'video/mp4';
    }
  }

  const ogType = entity.type === 'product' ? 'product' : videoUrl ? 'video.other' : 'article';
  const vidWidth = entity.isReel ? '720' : '1280';
  const vidHeight = entity.isReel ? '1280' : '720';
  const videoMetaTags = videoUrl
    ? `\n    <meta property="og:video" content="${escapeHtmlServer(videoUrl)}" />
    <meta property="og:video:url" content="${escapeHtmlServer(videoUrl)}" />
    <meta property="og:video:secure_url" content="${escapeHtmlServer(videoUrl)}" />
    <meta property="og:video:type" content="${escapeHtmlServer(videoMime)}" />
    <meta property="og:video:width" content="${vidWidth}" />
    <meta property="og:video:height" content="${vidHeight}" />`
    : '';

  return `<title>${escapeHtmlServer(fullTitle)}</title>
    <meta name="description" content="${escapeHtmlServer(description)}" />
    <meta property="og:site_name" content="${escapeHtmlServer(siteName)}" />
    <meta property="og:locale" content="ar_AR" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:title" content="${escapeHtmlServer(fullTitle)}" />
    <meta property="og:description" content="${escapeHtmlServer(description)}" />
    <meta property="og:url" content="${escapeHtmlServer(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtmlServer(imageUrl)}" />
    <meta property="og:image:secure_url" content="${escapeHtmlServer(imageUrl)}" />
    <meta property="og:image:type" content="${escapeHtmlServer(imageMime)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtmlServer(entity.title)}" />${videoMetaTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtmlServer(fullTitle)}" />
    <meta name="twitter:description" content="${escapeHtmlServer(description)}" />
    <meta name="twitter:image" content="${escapeHtmlServer(imageUrl)}" />
    <meta name="twitter:url" content="${escapeHtmlServer(canonicalUrl)}" />
    <link rel="canonical" href="${escapeHtmlServer(canonicalUrl)}" />`;
}

export function injectOgMetaTagsServer(
  html: string,
  entity: CrawlerShareEntity,
  reqHost: string,
  protocol: string
): string {
  if (!entity) return html;

  const tags = buildOgTagsBlock(entity, reqHost, protocol);

  let updated = html;
  updated = updated.replace(/<title>[\s\S]*?<\/title>/i, '');
  updated = updated.replace(/<meta\s+name=["']description["'][^>]*>/gi, '');
  updated = updated.replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, '');
  updated = updated.replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, '');
  updated = updated.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '');

  // وضع وسوم OpenGraph مباشرة في أعلى <head> لضمان قراءتها فوراً من زواحف واتساب وتلجرام وفيسبوك
  if (/<head[^>]*>/i.test(updated)) {
    return updated.replace(/<head[^>]*>/i, (match) => `${match}\n    ${tags}`);
  }
  if (updated.includes('</head>')) {
    return updated.replace('</head>', `    ${tags}\n  </head>`);
  }
  return `${tags}\n${updated}`;
}

export function buildCrawlerOgHtml(
  entity: CrawlerShareEntity | null,
  reqHost: string,
  protocol: string
): string {
  const { base } = resolveCanonicalOgOrigin(reqHost, protocol);
  if (!entity) {
    const title = 'الاجتماعية';
    const desc = 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.';
    const img = `${base}/og-default.png`;
    return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <title>${title}</title>
    <meta name="description" content="${desc}" />
    <meta property="og:site_name" content="${title}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:url" content="${base}/" />
    <meta property="og:image" content="${img}" />
    <meta property="og:image:secure_url" content="${img}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${desc}" />
    <meta name="twitter:image" content="${img}" />
    <meta name="twitter:url" content="${base}/" />
    <link rel="canonical" href="${base}/" />
  </head>
  <body></body>
</html>`;
  }

  const tags = buildOgTagsBlock(entity, reqHost, protocol);
  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    ${tags}
  </head>
  <body>
    <h1>${escapeHtmlServer(entity.title)}</h1>
    <p>${escapeHtmlServer(entity.description)}</p>
  </body>
</html>`;
}

export function isSocialCrawlerUserAgent(ua?: string): boolean {
  if (!ua) return false;
  return /(whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|linkedinbot|slackbot|discordbot|pinterest|googlebot|applebot|vkshare|skypeuripreview|viber|snapchat|embedly|quora|outbrain|crawler|spider|bot\b|curl|wget)/i.test(
    ua
  );
}
