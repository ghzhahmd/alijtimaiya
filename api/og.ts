export const config = {
  runtime: 'edge',
};

type CanonicalShareType = 'initiative' | 'campaign' | 'development' | 'media' | 'product';

interface ShareEntity {
  id: string;
  shareSegment: string;
  type: CanonicalShareType;
  title: string;
  description: string;
  rawImageUrl: string;
  shortPath: string;
  siteName: string;
  fallbackLogoUrl?: string;
  rawMediaUrl?: string;
  isVideo?: boolean;
  isReel?: boolean;
}

interface SupabaseCredential {
  url: string;
  key: string;
}

const DEFAULT_SUPABASE_URL = 'https://mrvbuiameevozjbpqmvv.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ydmJ1aWFtZWV2b3pqYnBxbXZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1MDY3OTYsImV4cCI6MjEwNzA4Mjc5Nn0.uNlooTxzGY9HyjzhY9nKAdwiQsJobvTWKk22LGUK3fQ';

function readEnvVar(name: string): string {
  try {
    if (typeof process !== 'undefined' && process.env && typeof process.env[name] === 'string') {
      return process.env[name]!.trim();
    }
  } catch {
    // ignore in Edge runtime
  }
  try {
    const g = (globalThis as any)?.process?.env;
    if (g && typeof g[name] === 'string') {
      return g[name].trim();
    }
  } catch {
    // ignore
  }
  return '';
}

function isValidHttpUrl(val: string): boolean {
  return /^https?:\/\/[a-zA-Z0-9.-]+/i.test(val);
}

function isUsableApiKey(val: string): boolean {
  if (!val || val.length < 20) return false;
  const lower = val.toLowerCase();
  if (lower.includes('dummy') || lower.includes('placeholder') || lower.includes('<')) return false;
  return true;
}

function getSupabaseCredentials(): SupabaseCredential[] {
  // Static env reads ensure Vercel Edge bundler can inline compile-time env vars when defined
  let staticUrl = '';
  let staticViteUrl = '';
  let staticAnon = '';
  let staticViteAnon = '';
  let staticService = '';
  try {
    staticUrl = (typeof process !== 'undefined' && process.env?.SUPABASE_URL) || '';
    staticViteUrl = (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL) || '';
    staticAnon = (typeof process !== 'undefined' && process.env?.SUPABASE_ANON_KEY) || '';
    staticViteAnon = (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY) || '';
    staticService = (typeof process !== 'undefined' && process.env?.SUPABASE_SERVICE_ROLE_KEY) || '';
  } catch {
    // ignore
  }

  const rawUrls = [
    staticUrl.trim(),
    staticViteUrl.trim(),
    readEnvVar('SUPABASE_URL'),
    readEnvVar('VITE_SUPABASE_URL'),
    DEFAULT_SUPABASE_URL,
  ].filter(isValidHttpUrl);

  const activeUrl = (rawUrls[0] || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');

  // Prioritize verified public Anon Keys first so a restricted/mismatched SERVICE_ROLE_KEY
  // in deployment env vars never blocks public Open Graph table reads, while keeping SERVICE_ROLE_KEY as fallback.
  const rawKeys = [
    staticAnon.trim(),
    staticViteAnon.trim(),
    readEnvVar('SUPABASE_ANON_KEY'),
    readEnvVar('VITE_SUPABASE_ANON_KEY'),
    DEFAULT_SUPABASE_ANON_KEY,
    staticService.trim(),
    readEnvVar('SUPABASE_SERVICE_ROLE_KEY'),
  ].filter(isUsableApiKey);

  const uniqueKeys = Array.from(new Set(rawKeys));
  const candidates: SupabaseCredential[] = uniqueKeys.map((key) => ({ url: activeUrl, key }));

  if (activeUrl !== DEFAULT_SUPABASE_URL) {
    candidates.push({ url: DEFAULT_SUPABASE_URL, key: DEFAULT_SUPABASE_ANON_KEY });
  }

  return candidates;
}

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeType(raw?: string | null): CanonicalShareType | '' {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'i' || val === 'initiative' || val === 'initiatives') return 'initiative';
  if (val === 'c' || val === 'campaign' || val === 'campaigns') return 'campaign';
  if (val === 'p' || val === 'project' || val === 'projects' || val === 'development') return 'development';
  if (val === 'm' || val === 'media' || val === 'article' || val === 'awareness' || val === 'reel' || val === 'reels') return 'media';
  if (val === 'pr' || val === 'prod' || val === 'product' || val === 'products' || val === 'market') return 'product';
  return '';
}

function extractYouTubeId(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const regExp =
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|shorts\/|live\/)|youtu\.be\/)([^"&?/\s]{11})/i;
  const match = url.match(regExp);
  return match ? match[1] : null;
}

function isIgnoredGenericAsset(url: string): boolean {
  const clean = url.split('?')[0].split('#')[0].trim().toLowerCase();
  if (!clean) return true;
  if (clean === 'null' || clean === 'undefined') return true;
  if (clean === '/logo-reform.svg' || clean.endsWith('/logo-reform.svg') || clean === 'logo-reform.svg') {
    return true;
  }
  if (clean === '/og-default.png' || clean.endsWith('/og-default.png')) return true;
  if (clean.endsWith('.svg') || clean.startsWith('data:image/svg+xml')) return true;
  return false;
}

function pickValidImage(...candidates: unknown[]): string {
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed || isIgnoredGenericAsset(trimmed)) continue;
    return trimmed;
  }
  return '';
}

function extractDirectMediaImage(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || isIgnoredGenericAsset(trimmed)) return '';
  const cleanPath = trimmed.split('?')[0].split('#')[0].toLowerCase();
  if (/\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a|pdf|doc|docx|svg)$/i.test(cleanPath)) return '';
  if (/(youtube\.com|youtu\.be|vimeo\.com)/i.test(trimmed)) return '';
  if (/\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(cleanPath) || trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  return '';
}

function extractFirstProjectImage(imagesField: unknown): string {
  if (Array.isArray(imagesField)) {
    return pickValidImage(...imagesField);
  }
  if (typeof imagesField === 'string' && imagesField.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(imagesField);
      if (Array.isArray(parsed)) {
        return pickValidImage(...parsed);
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return '';
}

function assignSequentialIds(rows: any[]): Array<any & { resolved_share_id: number }> {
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

function matchesRecord(row: any, cleanTarget: string): boolean {
  const target = cleanTarget.trim().toLowerCase();
  if (!target) return false;

  if (/^\d+$/.test(target) && row.resolved_share_id === Number(target)) {
    return true;
  }

  const rec = String(row.id || '').trim().toLowerCase();
  if (rec === target) return true;
  if (row.short_code && String(row.short_code).trim().toLowerCase() === target) return true;
  if (row.slug && String(row.slug).trim().toLowerCase() === target) return true;
  if (target.length >= 6 && rec.startsWith(target)) return true;

  return false;
}

async function fetchSupabaseRows(pathWithQuery: string): Promise<any[]> {
  const credentials = getSupabaseCredentials();
  for (const cred of credentials) {
    try {
      const res = await fetch(`${cred.url}/rest/v1/${pathWithQuery}`, {
        headers: {
          apikey: cred.key,
          Authorization: `Bearer ${cred.key}`,
          Accept: 'application/json',
        },
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    } catch {
      // try next candidate credential
    }
  }
  return [];
}

async function resolveShareEntity(url: URL): Promise<ShareEntity | null> {
  const params = url.searchParams;
  const rawExplicitType = (params.get('t') || '').trim();
  let entityType: CanonicalShareType | '' = normalizeType(rawExplicitType);
  let targetCode = (params.get('id') || '').trim();

  // دعم قراءة المسار مباشرة /campaign/1 ، /initiative/1 ، /development/1 ، /media/1 ، /reels/1 ، /product/1
  const parts = url.pathname.split('/').filter(Boolean);
  const isReelPath =
    parts.length >= 2 && (parts[0].toLowerCase() === 'reel' || parts[0].toLowerCase() === 'reels');
  if (parts.length >= 2 && parts[0].toLowerCase() !== 'api') {
    const parsed = normalizeType(parts[0]);
    if (parsed) {
      entityType = parsed;
      targetCode = parts[1];
    }
  }

  // عزل تام بين الأقسام: إذا مُرر معامل t غير معروف لا نسقطه أبداً إلى قسم الإعلام بالخطأ
  if (!entityType && !rawExplicitType) {
    if (params.get('camp_id') || params.get('campaign')) {
      entityType = 'campaign';
      targetCode = params.get('camp_id') || params.get('campaign') || '';
    } else if (params.get('init_id') || params.get('initiative')) {
      entityType = 'initiative';
      targetCode = params.get('init_id') || params.get('initiative') || '';
    } else if (params.get('proj_id') || params.get('project') || params.get('development')) {
      entityType = 'development';
      targetCode = params.get('proj_id') || params.get('project') || params.get('development') || '';
    } else if (params.get('prod_id') || params.get('product')) {
      entityType = 'product';
      targetCode = params.get('prod_id') || params.get('product') || '';
    } else if (params.get('id') || params.get('article') || params.get('art_id') || params.get('media')) {
      entityType = 'media';
      targetCode = params.get('id') || params.get('article') || params.get('art_id') || params.get('media') || '';
    }
  }

  if (!entityType || !targetCode) return null;

  let cleanCode = targetCode.trim();
  try {
    cleanCode = decodeURIComponent(cleanCode).trim();
  } catch {
    // keep raw
  }

  const tableMap: Record<CanonicalShareType, string> = {
    campaign: 'campaigns',
    initiative: 'initiatives',
    development: 'projects',
    media: 'awareness_articles',
    product: 'products',
  };

  const [settingsRows, rawEntityRows] = await Promise.all([
    fetchSupabaseRows('site_settings?select=value&key=eq.platform_identity&limit=1'),
    fetchSupabaseRows(`${tableMap[entityType]}?select=*&limit=500`),
  ]);

  const settingsVal = settingsRows[0]?.value;
  const siteName =
    settingsVal && typeof settingsVal === 'object' && settingsVal.name
      ? String(settingsVal.name).trim()
      : 'الاجتماعية';
  const fallbackLogoUrl =
    settingsVal && typeof settingsVal === 'object' && typeof settingsVal.logo_url === 'string'
      ? settingsVal.logo_url.trim()
      : undefined;

  const activeRows = rawEntityRows.filter((row) => {
    if (!row || row.deleted_at) return false;
    if (entityType === 'media') {
      if (row.is_published === false || row.is_visible === false) return false;
    }
    return true;
  });

  const indexed = assignSequentialIds(activeRows);

  if (entityType === 'campaign') {
    const found = indexed.find((r) => matchesRecord(r, cleanCode));
    if (!found) return null;
    const segment = String(found.resolved_share_id);
    const img = pickValidImage(found.cover_image, found.image_url);
    return {
      id: found.id,
      shareSegment: segment,
      type: 'campaign',
      title: String(found.title || siteName),
      description: String(found.goal_statement || found.title || ''),
      rawImageUrl: img,
      shortPath: `/campaign/${segment}`,
      siteName,
      fallbackLogoUrl,
    };
  }

  if (entityType === 'initiative') {
    const found = indexed.find((r) => matchesRecord(r, cleanCode));
    if (!found) return null;
    const segment = String(found.resolved_share_id);
    const img = pickValidImage(found.cover_image, found.image_url);
    return {
      id: found.id,
      shareSegment: segment,
      type: 'initiative',
      title: String(found.name || siteName),
      description: String(found.goal || found.solutions || found.problem || found.name || ''),
      rawImageUrl: img,
      shortPath: `/initiative/${segment}`,
      siteName,
      fallbackLogoUrl,
    };
  }

  if (entityType === 'development') {
    const found = indexed.find((r) => matchesRecord(r, cleanCode));
    if (!found) return null;
    const segment = String(found.resolved_share_id);
    const firstArrImg = extractFirstProjectImage(found.images);
    const img = pickValidImage(found.image_url, firstArrImg);
    return {
      id: found.id,
      shareSegment: segment,
      type: 'development',
      title: String(found.title || siteName),
      description: String(found.description || found.goal || found.title || ''),
      rawImageUrl: img,
      shortPath: `/development/${segment}`,
      siteName,
      fallbackLogoUrl,
    };
  }

  if (entityType === 'media') {
    const cleanArt = cleanCode.replace(/^media-/, '');
    const found = indexed.find(
      (r) => matchesRecord(r, cleanArt) || matchesRecord(r, `art-${cleanArt}`)
    );
    if (!found) return null;
    const segment = String(found.resolved_share_id);
    const ytId = extractYouTubeId(found.media_url);
    const ytThumb = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '';
    const directMediaImg = extractDirectMediaImage(found.media_url);
    const img = pickValidImage(found.image_url, found.thumbnail_url, ytThumb, directMediaImg);
    const meta = found.metadata && typeof found.metadata === 'object' ? found.metadata : {};
    const isVideoKind = found.type === 'video' || found.type === 'livestream';
    const isReelFlag = Boolean(found.is_reel === true || meta.is_reel === true || isReelPath);
    return {
      id: found.id,
      shareSegment: segment,
      type: 'media',
      title: String(found.seo_title || meta.seo_title || found.title || siteName),
      description: String(
        found.seo_description ||
          meta.seo_description ||
          found.excerpt ||
          found.subtitle ||
          meta.subtitle ||
          found.title ||
          ''
      ),
      rawImageUrl: img,
      shortPath: isReelPath ? `/reels/${segment}` : `/media/${segment}`,
      siteName,
      fallbackLogoUrl,
      rawMediaUrl: isVideoKind && typeof found.media_url === 'string' ? found.media_url.trim() : undefined,
      isVideo: isVideoKind,
      isReel: isReelFlag,
    };
  }

  if (entityType === 'product') {
    const cleanProd = cleanCode.replace(/^product-/, '').replace(/^prod-/, '');
    const found = indexed.find(
      (r) => matchesRecord(r, cleanCode) || matchesRecord(r, cleanProd)
    );
    if (!found) return null;
    const segment = String(found.resolved_share_id);
    const firstArrImg = extractFirstProjectImage(found.images);
    const img = pickValidImage(firstArrImg, found.image_url);
    return {
      id: found.id,
      shareSegment: segment,
      type: 'product',
      title: String(found.name || siteName),
      description: String(found.description || found.name || ''),
      rawImageUrl: img,
      shortPath: `/product/${segment}`,
      siteName,
      fallbackLogoUrl,
    };
  }

  return null;
}

function isSvg(url: string): boolean {
  const lower = url.split('?')[0].split('#')[0].trim().toLowerCase();
  return lower.endsWith('.svg') || url.startsWith('data:image/svg+xml');
}

function detectMimeType(url: string): string {
  const lower = url.split('?')[0].trim().toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function resolveOgImage(entity: ShareEntity, baseUrl: string): { url: string; mime: string } {
  const clean = (entity.rawImageUrl || '').trim();

  if (clean.startsWith('data:image/') && !clean.startsWith('data:image/svg+xml')) {
    return {
      url: `${baseUrl}/api/og-image?t=${entity.type}&id=${encodeURIComponent(entity.shareSegment)}`,
      mime: 'image/jpeg',
    };
  }

  const lowerPath = clean.split('?')[0].split('#')[0].trim().toLowerCase();
  if (lowerPath.endsWith('.webp') || lowerPath.endsWith('.avif')) {
    return {
      url: `${baseUrl}/api/og-image?t=${entity.type}&id=${encodeURIComponent(entity.shareSegment)}`,
      mime: 'image/jpeg',
    };
  }

  if (clean && (clean.startsWith('http://') || clean.startsWith('https://')) && !isSvg(clean)) {
    const safeUrl =
      baseUrl.startsWith('https://') && clean.startsWith('http://')
        ? clean.replace(/^http:\/\//i, 'https://')
        : clean;
    return {
      url: safeUrl,
      mime: detectMimeType(safeUrl),
    };
  }

  if (clean && !isSvg(clean)) {
    const normalizedPath = clean.startsWith('/') ? clean : `/${clean}`;
    const fullUrl = `${baseUrl}${normalizedPath}`;
    return {
      url: fullUrl,
      mime: detectMimeType(normalizedPath),
    };
  }

  const fb = (entity.fallbackLogoUrl || '').trim();
  if (fb && !isIgnoredGenericAsset(fb)) {
    if (fb.startsWith('data:image/')) {
      return {
        url: `${baseUrl}/api/og-image?t=${entity.type}&id=${encodeURIComponent(entity.shareSegment)}`,
        mime: 'image/png',
      };
    }
    if (fb.startsWith('http://') || fb.startsWith('https://')) {
      return { url: fb, mime: detectMimeType(fb) };
    }
    const normalizedFb = fb.startsWith('/') ? fb : `/${fb}`;
    return { url: `${baseUrl}${normalizedFb}`, mime: detectMimeType(normalizedFb) };
  }

  return {
    url: `${baseUrl}/og-default.png`,
    mime: 'image/png',
  };
}

function buildOgTagsBlock(entity: ShareEntity, baseUrl: string): string {
  const siteName = entity.siteName || 'الاجتماعية';
  const fullTitle = `${entity.title} | ${siteName}`;
  const rawDesc = (entity.description || entity.title).replace(/\s+/g, ' ').trim();
  const description = rawDesc.length > 210 ? `${rawDesc.slice(0, 207).trim()}...` : rawDesc;
  const { url: imageUrl, mime: imageMime } = resolveOgImage(entity, baseUrl);
  const canonicalUrl = `${baseUrl}${entity.shortPath}`;

  const cleanMedia = (entity.rawMediaUrl || '').trim();
  const ytId = cleanMedia ? extractYouTubeId(cleanMedia) : null;
  let videoUrl = '';
  let videoMime = 'video/mp4';
  if (entity.isVideo && cleanMedia) {
    if (ytId) {
      videoUrl = `https://www.youtube.com/embed/${ytId}`;
      videoMime = 'text/html';
    } else if (/^https?:\/\//i.test(cleanMedia)) {
      videoUrl =
        baseUrl.startsWith('https://') && cleanMedia.startsWith('http://')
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
    ? `\n    <meta property="og:video" content="${escapeHtml(videoUrl)}" />
    <meta property="og:video:url" content="${escapeHtml(videoUrl)}" />
    <meta property="og:video:secure_url" content="${escapeHtml(videoUrl)}" />
    <meta property="og:video:type" content="${escapeHtml(videoMime)}" />
    <meta property="og:video:width" content="${vidWidth}" />
    <meta property="og:video:height" content="${vidHeight}" />`
    : '';

  return `<title>${escapeHtml(fullTitle)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:site_name" content="${escapeHtml(siteName)}" />
    <meta property="og:locale" content="ar_AR" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:title" content="${escapeHtml(fullTitle)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(imageUrl)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(imageUrl)}" />
    <meta property="og:image:type" content="${escapeHtml(imageMime)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(entity.title)}" />${videoMetaTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(fullTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
    <meta name="twitter:url" content="${escapeHtml(canonicalUrl)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`;
}

function buildCrawlerHtml(entity: ShareEntity | null, baseUrl: string): string {
  if (!entity) {
    const title = 'الاجتماعية';
    const desc = 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.';
    const img = `${baseUrl}/og-default.png`;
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
    <meta property="og:url" content="${baseUrl}/" />
    <meta property="og:image" content="${img}" />
    <meta property="og:image:secure_url" content="${img}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${desc}" />
    <meta name="twitter:image" content="${img}" />
    <meta name="twitter:url" content="${baseUrl}/" />
    <link rel="canonical" href="${baseUrl}/" />
  </head>
  <body></body>
</html>`;
  }

  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    ${buildOgTagsBlock(entity, baseUrl)}
  </head>
  <body>
    <h1>${escapeHtml(entity.title)}</h1>
    <p>${escapeHtml(entity.description)}</p>
  </body>
</html>`;
}

function injectOgIntoSpaHtml(html: string, entity: ShareEntity, baseUrl: string): string {
  const tags = buildOgTagsBlock(entity, baseUrl);
  let updated = html;
  updated = updated.replace(/<title>[\s\S]*?<\/title>/i, '');
  updated = updated.replace(/<meta\s+name=["']description["'][^>]*>/gi, '');
  updated = updated.replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, '');
  updated = updated.replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, '');
  updated = updated.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '');

  if (/<head[^>]*>/i.test(updated)) {
    return updated.replace(/<head[^>]*>/i, (match) => `${match}\n    ${tags}`);
  }
  return `${tags}\n${updated}`;
}

function isSocialCrawler(ua: string): boolean {
  if (!ua.trim()) return true;
  return /(whatsapp|facebookexternalhit|facebot|meta-externalfetcher|meta-externalagent|twitterbot|telegrambot|linkedinbot|slackbot|discordbot|pinterest|googlebot|applebot|vkshare|skypeuripreview|viber|snapchat|embedly|quora|outbrain|metainspector|iframely|linkpreview|bingbot|yandex|duckduckbot|redditbot|tumblr|kakaotalk|line\/|python-requests|go-http-client|okhttp|axios|node-fetch|undici|crawler|spider|bot\b|curl|wget)/i.test(
    ua
  );
}

export default async function handler(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const proto = (request.headers.get('x-forwarded-proto') || reqUrl.protocol.replace(':', '') || 'https')
    .split(',')[0]
    .trim();
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || reqUrl.host || 'alijtimaiya.com')
    .split(',')[0]
    .trim();
  const fetchBaseUrl = `${proto}://${host}`;
  const isLegacyOrDefaultHost =
    !host ||
    /(?:al-ejtimaiya\.vercel\.app|alijtimaiah\.org|alijtimaiya\.org)$/i.test(host);
  const baseUrl = isLegacyOrDefaultHost ? 'https://alijtimaiya.com' : `${proto}://${host}`;

  const entity = await resolveShareEntity(reqUrl);
  const ua = request.headers.get('user-agent') || '';
  const cacheHeader = entity
    ? 'public, s-maxage=60, stale-while-revalidate=300'
    : 'no-store, max-age=0';

  // 1. استجابة فورية خفيفة لزواحف التواصل الاجتماعي لضمان قراءة الصورة المصغرة والعنوان والوصف 100%
  if (isSocialCrawler(ua)) {
    return new Response(buildCrawlerHtml(entity, baseUrl), {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': cacheHeader,
      },
    });
  }

  // 2. للمتصفحات الفعلية: جلب واجهة التطبيق المبنية (index.html) وحقن وسوم OpenGraph بداخلها
  try {
    const indexResp = await fetch(`${fetchBaseUrl}/index.html`, {
      headers: { Accept: 'text/html' },
    });
    if (indexResp.ok) {
      let html = await indexResp.text();
      if (entity) {
        html = injectOgIntoSpaHtml(html, entity, baseUrl);
      }
      return new Response(html, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': cacheHeader,
        },
      });
    }
  } catch {
    // fallback below
  }

  return new Response(buildCrawlerHtml(entity, baseUrl), {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': cacheHeader,
    },
  });
}
