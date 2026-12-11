import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

export const config = {
  maxDuration: 15,
};

type CanonicalShareType = 'initiative' | 'campaign' | 'development' | 'media' | 'product';

const DEFAULT_SUPABASE_URL = 'https://mrvbuiameevozjbpqmvv.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ydmJ1aWFtZWV2b3pqYnBxbXZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1MDY3OTYsImV4cCI6MjEwNzA4Mjc5Nn0.uNlooTxzGY9HyjzhY9nKAdwiQsJobvTWKk22LGUK3fQ';

function readEnvVar(name: string): string {
  try {
    if (typeof process !== 'undefined' && process.env && typeof process.env[name] === 'string') {
      return process.env[name]!.trim();
    }
  } catch {}
  return '';
}

function isUsableApiKey(val: string): boolean {
  if (!val || val.length < 20) return false;
  const lower = val.toLowerCase();
  return !lower.includes('dummy') && !lower.includes('placeholder') && !lower.includes('<');
}

function getSupabaseCredentials(): Array<{ url: string; key: string }> {
  const candidateUrl =
    [
      readEnvVar('SUPABASE_URL'),
      readEnvVar('VITE_SUPABASE_URL'),
      DEFAULT_SUPABASE_URL,
    ].find((u) => /^https?:\/\/[a-zA-Z0-9.-]+/i.test(u)) || DEFAULT_SUPABASE_URL;

  const activeUrl = candidateUrl.replace(/\/+$/, '');
  const keys = Array.from(
    new Set(
      [
        readEnvVar('SUPABASE_ANON_KEY'),
        readEnvVar('VITE_SUPABASE_ANON_KEY'),
        DEFAULT_SUPABASE_ANON_KEY,
        readEnvVar('SUPABASE_SERVICE_ROLE_KEY'),
      ].filter(isUsableApiKey)
    )
  );

  const creds = keys.map((key) => ({ url: activeUrl, key }));
  if (activeUrl !== DEFAULT_SUPABASE_URL) {
    creds.push({ url: DEFAULT_SUPABASE_URL, key: DEFAULT_SUPABASE_ANON_KEY });
  }
  return creds;
}

function normalizeType(raw?: string | null): CanonicalShareType | '' {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'i' || val === 'initiative' || val === 'initiatives') return 'initiative';
  if (val === 'c' || val === 'campaign' || val === 'campaigns') return 'campaign';
  if (val === 'p' || val === 'project' || val === 'projects' || val === 'development') return 'development';
  if (val === 'm' || val === 'media' || val === 'article' || val === 'awareness') return 'media';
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
  if (!clean || clean === 'null' || clean === 'undefined') return true;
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
  if (/^\d+$/.test(target) && row.resolved_share_id === Number(target)) return true;
  const rec = String(row.id || '').trim().toLowerCase();
  if (rec === target) return true;
  if (row.short_code && String(row.short_code).trim().toLowerCase() === target) return true;
  if (row.slug && String(row.slug).trim().toLowerCase() === target) return true;
  if (target.length >= 6 && rec.startsWith(target)) return true;
  return false;
}

async function fetchSupabaseTableRows(tableName: string): Promise<any[]> {
  const credentials = getSupabaseCredentials();
  for (const cred of credentials) {
    try {
      const res = await fetch(`${cred.url}/rest/v1/${tableName}?select=*&limit=500`, {
        headers: {
          apikey: cred.key,
          Authorization: `Bearer ${cred.key}`,
          Accept: 'application/json',
        },
      });
      if (!res.ok) continue;
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        return rows;
      }
    } catch {}
  }
  return [];
}

function sendBuffer(res: any, buf: Buffer, contentType: string) {
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', String(buf.length));
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
  res.end(buf);
}

async function convertAndSendBuffer(
  res: any,
  inputBuf: Buffer,
  contentTypeHint: string,
  originalUrl: string
) {
  const lowerType = (contentTypeHint || '').toLowerCase();
  const lowerUrl = (originalUrl || '').split('?')[0].split('#')[0].toLowerCase();
  const needsJpegConversion =
    lowerType.includes('webp') ||
    lowerType.includes('avif') ||
    lowerType.includes('svg') ||
    lowerUrl.endsWith('.webp') ||
    lowerUrl.endsWith('.avif') ||
    lowerUrl.endsWith('.svg');

  if (needsJpegConversion) {
    try {
      const jpegBuf = await sharp(inputBuf)
        .rotate()
        .resize({ width: 1200, height: 630, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 86, mozjpeg: true })
        .toBuffer();
      return sendBuffer(res, jpegBuf, 'image/jpeg');
    } catch {
      // fall through to safe buffer output
    }
  }

  const safeMime = lowerType.includes('png') || lowerUrl.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return sendBuffer(res, inputBuf, safeMime);
}

function sendFallbackDefaultImage(res: any, baseUrl: string) {
  const defaultPngPath = path.resolve(process.cwd(), 'public', 'og-default.png');
  if (fs.existsSync(defaultPngPath)) {
    const buf = fs.readFileSync(defaultPngPath);
    return sendBuffer(res, buf, 'image/png');
  }
  res.statusCode = 302;
  res.setHeader('Location', `${baseUrl}/og-default.png`);
  res.end();
}

export default async function handler(req: any, res: any): Promise<void> {
  const rawHeaderProto = req.headers?.['x-forwarded-proto'] || 'https';
  const proto = String(rawHeaderProto).split(',')[0].trim() || 'https';
  const rawHeaderHost = req.headers?.['x-forwarded-host'] || req.headers?.host || 'alijtimaiya.com';
  const host = String(rawHeaderHost).split(',')[0].trim() || 'alijtimaiya.com';
  const baseUrl = `${proto}://${host}`;

  const parsedUrl = new URL(req.url || '/', baseUrl);
  let entityType = normalizeType(parsedUrl.searchParams.get('t') || req.query?.t);
  let targetId = String(parsedUrl.searchParams.get('id') || req.query?.id || '').trim();

  if (!entityType || !targetId) {
    const segs = parsedUrl.pathname.split('/').filter(Boolean);
    if (segs.length >= 4 && segs[0] === 'api' && segs[1] === 'og-image') {
      entityType = normalizeType(segs[2]);
      targetId = segs[3];
    }
  }

  if (!entityType || !targetId) {
    sendFallbackDefaultImage(res, baseUrl);
    return;
  }

  const tableMap: Record<CanonicalShareType, string> = {
    campaign: 'campaigns',
    initiative: 'initiatives',
    development: 'projects',
    media: 'awareness_articles',
    product: 'products',
  };

  try {
    const rawRows = await fetchSupabaseTableRows(tableMap[entityType]);
    if (rawRows.length > 0) {
      const activeRows = rawRows.filter((r) => {
        if (!r || r.deleted_at) return false;
        if (entityType === 'media') {
          if (r.is_published === false || r.is_visible === false) return false;
        }
        return true;
      });
      const indexed = assignSequentialIds(activeRows);
      let cleanCode = targetId;
      try {
        cleanCode = decodeURIComponent(targetId).trim();
      } catch {}

      const found = indexed.find(
        (r) => matchesRecord(r, cleanCode) || matchesRecord(r, `art-${cleanCode}`)
      );

      if (found) {
        let rawImg = '';
        if (entityType === 'development') {
          let firstArr = '';
          if (Array.isArray(found.images)) {
            firstArr = pickValidImage(...found.images);
          } else if (typeof found.images === 'string' && found.images.trim().startsWith('[')) {
            try {
              const parsed = JSON.parse(found.images);
              if (Array.isArray(parsed)) firstArr = pickValidImage(...parsed);
            } catch {}
          }
          rawImg = pickValidImage(found.image_url, firstArr);
        } else if (entityType === 'media') {
          const ytId = extractYouTubeId(found.media_url);
          const ytThumb = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '';
          const directMediaImg = extractDirectMediaImage(found.media_url);
          rawImg = pickValidImage(found.image_url, found.thumbnail_url, ytThumb, directMediaImg);
        } else if (entityType === 'product') {
          let firstProdArr = '';
          if (Array.isArray(found.images)) {
            firstProdArr = pickValidImage(...found.images);
          } else if (typeof found.images === 'string' && found.images.trim().startsWith('[')) {
            try {
              const parsed = JSON.parse(found.images);
              if (Array.isArray(parsed)) firstProdArr = pickValidImage(...parsed);
            } catch {}
          } else if (typeof found.images === 'string') {
            firstProdArr = pickValidImage(found.images);
          }
          rawImg = pickValidImage(firstProdArr, found.image_url);
        } else {
          rawImg = pickValidImage(found.cover_image, found.image_url);
        }

        if (rawImg.startsWith('data:image/') && !rawImg.startsWith('data:image/svg+xml')) {
          const match = rawImg.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (match && match[2]) {
            const buf = Buffer.from(match[2], 'base64');
            await convertAndSendBuffer(res, buf, match[1], '');
            return;
          }
        }

        if (rawImg && (rawImg.startsWith('http://') || rawImg.startsWith('https://'))) {
          const upstream = await fetch(rawImg);
          if (upstream.ok) {
            const buf = Buffer.from(await upstream.arrayBuffer());
            const ct = upstream.headers.get('content-type') || '';
            await convertAndSendBuffer(res, buf, ct, rawImg);
            return;
          }
        }

        if (rawImg) {
          const normPath = rawImg.startsWith('/') ? rawImg : `/${rawImg}`;
          const localFile = path.resolve(process.cwd(), 'public', normPath.replace(/^\/+/, ''));
          if (fs.existsSync(localFile)) {
            const buf = fs.readFileSync(localFile);
            await convertAndSendBuffer(res, buf, '', normPath);
            return;
          }
          const upstream = await fetch(`${baseUrl}${normPath}`);
          if (upstream.ok) {
            const buf = Buffer.from(await upstream.arrayBuffer());
            await convertAndSendBuffer(res, buf, upstream.headers.get('content-type') || '', normPath);
            return;
          }
        }
      }
    }
  } catch {
    // fallback below
  }

  sendFallbackDefaultImage(res, baseUrl);
}
