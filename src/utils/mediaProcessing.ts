/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * أدوات معالجة الوسائط، استخراج صور الفيديو المصغرة ومددها، بصمة SHA-256، ومنع التكرار
 */

import type { MediaItem } from '../types/database';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  categorizeMediaKind,
  inferMimeTypeFromFileName,
  isVideoThumbnailMediaCandidate,
  normalizeMediaPathKey,
} from './mediaHelpers';

export const DEFAULT_MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const VIDEO_MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB للفيديو والريلز

export const SHA256_TAG_PREFIX = 'sha256:';
export const THUMB_URL_TAG_PREFIX = 'thumb_url:';
export const THUMB_FOR_TAG_PREFIX = 'thumb_for:';
export const DURATION_TAG_PREFIX = 'duration:';
export const VIDEO_THUMBNAIL_TAG = 'video_thumbnail';

export interface UploadProgressInfo {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  stage: 'preparing' | 'uploading' | 'downloading' | 'completed' | 'error';
  label?: string;
}

export interface VideoMetadataExtractionResult {
  thumbnailFile?: File;
  previewDataUrl?: string;
  durationFormatted?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  corsRestricted?: boolean;
}

export interface MediaDuplicateGroup {
  reason: 'sha256' | 'file_path' | 'name_and_size' | 'mime_and_size';
  key: string;
  keepItem: MediaItem;
  duplicateItems: MediaItem[];
}

export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (safe >= 1024) {
    return `${Math.round(safe / 1024)} KB`;
  }
  return `${Math.round(safe)} B`;
}

export function formatMediaDurationMmSs(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isDirectVideoUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean || clean.startsWith('javascript:')) return false;
  if (/youtube\.com|youtu\.be|vimeo\.com/i.test(clean)) return false;
  const pathOnly = clean.split('?')[0].split('#')[0].toLowerCase();
  return /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(pathOnly);
}

export function validateMediaFileSelection(
  file: File,
  options?: {
    expectedKind?: 'any' | 'image' | 'video' | 'audio' | 'document';
    maxBytes?: number;
  }
): { isValid: boolean; error?: string; resolvedMime: string; kind: 'image' | 'document' | 'audio' | 'video' } {
  const resolvedMime = inferMimeTypeFromFileName(file.name, file.type);
  const kind = categorizeMediaKind(resolvedMime, file.name.split('.').pop());
  const expected = options?.expectedKind || 'any';

  if (expected === 'image') {
    if (kind !== 'image') {
      return {
        isValid: false,
        resolvedMime,
        kind,
        error: `نوع الملف غير مدعوم للصور (${file.name}). الصيغ المدعومة: JPG, PNG, WebP, GIF, SVG.`,
      };
    }
  } else if (expected === 'video') {
    const isVideoExt = /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(file.name);
    if (kind !== 'video' && !resolvedMime.startsWith('video/') && !isVideoExt) {
      return {
        isValid: false,
        resolvedMime,
        kind,
        error: `نوع الفيديو غير مدعوم (${file.name}). الصيغ المدعومة: MP4, WebM, MOV, M4V.`,
      };
    }
  } else if (
    !ALLOWED_MEDIA_MIME_TYPES.includes(resolvedMime as any) &&
    !resolvedMime.startsWith('video/') &&
    !resolvedMime.startsWith('image/') &&
    !resolvedMime.startsWith('audio/')
  ) {
    return {
      isValid: false,
      resolvedMime,
      kind,
      error: `نوع الملف غير مسموح به (${file.type || resolvedMime}). الأنواع المدعومة: JPG, PNG, WebP, GIF, SVG, PDF, Word, MP3, WAV, MP4, WebM, MOV.`,
    };
  }

  const maxLimit =
    options?.maxBytes ??
    (kind === 'video' ? VIDEO_MAX_FILE_SIZE_BYTES : DEFAULT_MAX_FILE_SIZE_BYTES);

  if (file.size > maxLimit) {
    const maxLabel = formatBytesCompact(maxLimit);
    const actualLabel = formatBytesCompact(file.size);
    return {
      isValid: false,
      resolvedMime,
      kind,
      error: `حجم الملف (${actualLabel}) يتجاوز الحد الأقصى المسموح به (${maxLabel}).`,
    };
  }

  return { isValid: true, resolvedMime, kind };
}

export function extractTagWithPrefix(tags: readonly string[] | undefined, prefix: string): string {
  if (!Array.isArray(tags)) return '';
  const lowerPrefix = prefix.toLowerCase();
  for (const tag of tags) {
    const raw = String(tag || '').trim();
    if (raw.toLowerCase().startsWith(lowerPrefix)) {
      return raw.slice(prefix.length).trim();
    }
  }
  return '';
}

export function extractSha256FromTags(tags?: readonly string[]): string {
  return extractTagWithPrefix(tags, SHA256_TAG_PREFIX).toLowerCase();
}

export function extractThumbnailUrlFromTags(tags?: readonly string[]): string {
  return extractTagWithPrefix(tags, THUMB_URL_TAG_PREFIX);
}

export function extractThumbForFromTags(tags?: readonly string[]): string {
  return extractTagWithPrefix(tags, THUMB_FOR_TAG_PREFIX);
}

export function isVideoThumbnailMediaItem(
  item?: Pick<MediaItem, 'tags' | 'title' | 'file_name' | 'mime_type' | 'file_extension'> | null
): boolean {
  return isVideoThumbnailMediaCandidate(item);
}

export function mergeDedupeTags(
  existingTags: readonly string[] | undefined,
  incomingTags: readonly string[] | undefined
): string[] {
  const out: string[] = [];
  const seenExact = new Set<string>();
  const singlePrefixSeen = new Map<string, number>();
  const uniquePrefixes = [SHA256_TAG_PREFIX, THUMB_URL_TAG_PREFIX, THUMB_FOR_TAG_PREFIX, DURATION_TAG_PREFIX];

  for (const rawTag of [...(existingTags || []), ...(incomingTags || [])]) {
    const clean = String(rawTag || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    const matchedPrefix = uniquePrefixes.find((p) => lower.startsWith(p));
    if (matchedPrefix) {
      if (singlePrefixSeen.has(matchedPrefix)) {
        const idx = singlePrefixSeen.get(matchedPrefix)!;
        out[idx] = clean;
      } else {
        singlePrefixSeen.set(matchedPrefix, out.length);
        out.push(clean);
      }
      continue;
    }
    if (!seenExact.has(lower)) {
      seenExact.add(lower);
      out.push(clean);
    }
  }
  return out;
}

export function resolveVideoThumbnailForItem(
  videoItem: MediaItem,
  allItems: readonly MediaItem[]
): string {
  const directThumb = extractThumbnailUrlFromTags(videoItem.tags);
  if (directThumb) return directThumb;

  const videoSha = extractSha256FromTags(videoItem.tags);
  const videoPathKey = normalizeMediaPathKey(videoItem.file_path);
  const videoBaseName = String(videoItem.file_name || '')
    .replace(/\.[^/.]+$/, '')
    .trim()
    .toLowerCase();

  for (const candidate of allItems) {
    if (!candidate || candidate.is_archived || candidate.deleted_at || candidate.id === videoItem.id) continue;
    if (!isVideoThumbnailMediaItem(candidate)) continue;
    const thumbFor = extractThumbForFromTags(candidate.tags).toLowerCase();
    if (thumbFor) {
      if (videoSha && thumbFor === videoSha) {
        return candidate.file_path;
      }
      if (videoPathKey && normalizeMediaPathKey(thumbFor) === videoPathKey) {
        return candidate.file_path;
      }
      if (videoBaseName && thumbFor === videoBaseName) {
        return candidate.file_path;
      }
    }

    const candBase = String(candidate.file_name || '')
      .toLowerCase()
      .replace(/^(?:\d{10,15}_[a-z0-9]{4,8}_|\d{10,15}_)?thumb_/, '')
      .replace(/\.[^/.]+$/, '')
      .trim();
    if (videoBaseName && candBase && candBase === videoBaseName) {
      return candidate.file_path;
    }
  }

  return '';
}

function stripUploadTimestampPrefix(fileName: string): string {
  return String(fileName || '')
    .trim()
    .toLowerCase()
    .replace(/^\d{10,15}_[a-z0-9]{4,8}_/, '')
    .replace(/^\d{10,15}_/, '');
}

function scoreMediaRichness(item: MediaItem): number {
  let score = 0;
  const tags = Array.isArray(item.tags) ? item.tags : [];
  if (tags.length > 0 && !tags.every((t) => t === 'Storage')) score += 4;
  if (extractSha256FromTags(tags)) score += 3;
  if (extractThumbnailUrlFromTags(tags)) score += 2;
  if (item.category_id) score += 2;
  if (item.title && item.title !== item.file_name) score += 1;
  if (/^https?:\/\//i.test(item.file_path || '')) score += 2;
  return score;
}

export function findDuplicateMediaGroups(items: readonly MediaItem[]): MediaDuplicateGroup[] {
  const active = (Array.isArray(items) ? items : []).filter((m) => m && !m.is_archived);
  const groups: MediaDuplicateGroup[] = [];
  const assignedDuplicateIds = new Set<string>();

  const pushGroup = (reason: MediaDuplicateGroup['reason'], key: string, bucket: MediaItem[]) => {
    if (bucket.length < 2) return;
    const sorted = [...bucket].sort((a, b) => {
      const diff = scoreMediaRichness(b) - scoreMediaRichness(a);
      if (diff !== 0) return diff;
      const tA = new Date(a.created_at || 0).getTime() || 0;
      const tB = new Date(b.created_at || 0).getTime() || 0;
      return tA - tB;
    });
    const keepItem = sorted[0];
    const dupes = sorted.slice(1).filter((d) => !assignedDuplicateIds.has(d.id));
    if (dupes.length === 0) return;
    dupes.forEach((d) => assignedDuplicateIds.add(d.id));
    groups.push({ reason, key, keepItem, duplicateItems: dupes });
  };

  // 1. مطابقة ببصمة SHA-256
  const bySha = new Map<string, MediaItem[]>();
  for (const item of active) {
    const sha = extractSha256FromTags(item.tags);
    if (!sha) continue;
    const arr = bySha.get(sha) || [];
    arr.push(item);
    bySha.set(sha, arr);
  }
  for (const [sha, bucket] of bySha.entries()) {
    pushGroup('sha256', sha, bucket);
  }

  // 2. مطابقة بمسار الرابط الموحد
  const byPath = new Map<string, MediaItem[]>();
  for (const item of active) {
    if (assignedDuplicateIds.has(item.id)) continue;
    const pathKey = normalizeMediaPathKey(item.file_path);
    if (!pathKey || pathKey.startsWith('data:')) continue;
    const arr = byPath.get(pathKey) || [];
    arr.push(item);
    byPath.set(pathKey, arr);
  }
  for (const [pathKey, bucket] of byPath.entries()) {
    pushGroup('file_path', pathKey, bucket);
  }

  // 3. مطابقة بالاسم الأساسي والحجم (للملفات المرفوعة مسبقاً قبل تفعيل SHA-256)
  const byNameSize = new Map<string, MediaItem[]>();
  for (const item of active) {
    if (assignedDuplicateIds.has(item.id)) continue;
    const size = Math.round(Number(item.file_size) || 0);
    const cleanName = stripUploadTimestampPrefix(item.file_name || item.title || '');
    if (!cleanName || size <= 0) continue;
    const compositeKey = `${cleanName}::${size}`;
    const arr = byNameSize.get(compositeKey) || [];
    arr.push(item);
    byNameSize.set(compositeKey, arr);
  }
  for (const [compositeKey, bucket] of byNameSize.entries()) {
    pushGroup('name_and_size', compositeKey, bucket);
  }

  // 4. مطابقة الملفات العشوائية التسمية (timestamp_rand.ext) أو العنوان المتطابق مع حجم ونوع مطابقين (>= 2KB)
  const isGeneratedUploadName = (name: string) =>
    /^\d{10,15}_[a-z0-9]{4,8}\.[a-z0-9]+$/i.test(String(name || '').trim());
  const byMimeSize = new Map<string, MediaItem[]>();
  for (const item of active) {
    if (assignedDuplicateIds.has(item.id)) continue;
    const size = Math.round(Number(item.file_size) || 0);
    if (size < 2048) continue;
    const mime = String(item.mime_type || '').trim().toLowerCase();
    if (!mime) continue;
    const fName = String(item.file_name || '').trim();
    const keyTag = isGeneratedUploadName(fName)
      ? '__gen__'
      : stripUploadTimestampPrefix(item.title || fName).toLowerCase();
    if (!keyTag) continue;
    const compositeKey = `${mime}::${size}::${keyTag}`;
    const arr = byMimeSize.get(compositeKey) || [];
    arr.push(item);
    byMimeSize.set(compositeKey, arr);
  }
  for (const [compositeKey, bucket] of byMimeSize.entries()) {
    pushGroup('mime_and_size', compositeKey, bucket);
  }

  return groups;
}

export async function computeBlobSha256(blob: Blob): Promise<string> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle || typeof blob.arrayBuffer !== 'function') {
      return '';
    }
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const bytes = Array.from(new Uint8Array(digest));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

export async function extractVideoMetadataAndThumbnail(
  source: File | string,
  options?: {
    maxWidth?: number;
    timeoutMs?: number;
  }
): Promise<VideoMetadataExtractionResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {};
  }

  const maxWidth = options?.maxWidth ?? 720;
  const timeoutMs = options?.timeoutMs ?? 12000;
  const isFile = typeof source !== 'string';
  const objectUrl = isFile ? URL.createObjectURL(source) : '';
  const srcUrl = isFile ? objectUrl : source.trim();

  if (!srcUrl) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    return {};
  }

  return new Promise<VideoMetadataExtractionResult>((resolve) => {
    const video = document.createElement('video');
    let settled = false;

    const cleanup = () => {
      video.removeAttribute('src');
      try {
        video.load();
      } catch {}
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };

    const finish = (result: VideoMetadataExtractionResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(result);
    };

    const timer = window.setTimeout(() => {
      finish({});
    }, timeoutMs);

    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    if (!isFile && /^https?:\/\//i.test(srcUrl)) {
      video.crossOrigin = 'anonymous';
    }

    let extractedDuration: number | undefined;
    let fallbackTimer: number | undefined;

    const readCurrentDuration = () => {
      const rawDuration = Number(video.duration);
      if (Number.isFinite(rawDuration) && rawDuration > 0) {
        return rawDuration;
      }
      try {
        if (video.seekable && video.seekable.length > 0) {
          const end = Number(video.seekable.end(video.seekable.length - 1));
          if (Number.isFinite(end) && end > 0) return end;
        }
      } catch {}
      return undefined;
    };

    video.onloadedmetadata = () => {
      extractedDuration = readCurrentDuration();
      const targetSeek = extractedDuration
        ? Math.min(0.8, Math.max(0.1, extractedDuration * 0.15))
        : 0.15;

      try {
        video.currentTime = targetSeek;
      } catch {
        captureFrame();
      }
    };

    video.onloadeddata = () => {
      if (settled) return;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(() => {
        if (!settled) captureFrame();
      }, 600);
    };

    const captureFrame = () => {
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      const vw = video.videoWidth || 0;
      const vh = video.videoHeight || 0;
      const durationSeconds = extractedDuration ?? readCurrentDuration();
      const durationFormatted = durationSeconds
        ? formatMediaDurationMmSs(durationSeconds)
        : undefined;

      if (!vw || !vh) {
        finish({ durationSeconds, durationFormatted });
        return;
      }

      try {
        const scale = vw > maxWidth ? maxWidth / vw : 1;
        const width = Math.max(1, Math.round(vw * scale));
        const height = Math.max(1, Math.round(vh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ durationSeconds, durationFormatted, width: vw, height: vh });
          return;
        }
        ctx.drawImage(video, 0, 0, width, height);

        let previewDataUrl = '';
        try {
          previewDataUrl = canvas.toDataURL('image/webp', 0.85);
          if (!previewDataUrl.startsWith('data:image/webp')) {
            previewDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          }
        } catch {
          // CORS tainted canvas
          finish({
            durationSeconds,
            durationFormatted,
            width: vw,
            height: vh,
            corsRestricted: true,
          });
          return;
        }

        const baseName = isFile
          ? source.name.replace(/\.[^/.]+$/, '').replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'video'
          : 'video_url';

        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size === 0) {
              finish({
                previewDataUrl,
                durationSeconds,
                durationFormatted,
                width: vw,
                height: vh,
              });
              return;
            }
            const mime = blob.type || 'image/webp';
            const ext = mime.includes('png') ? 'png' : mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'webp';
            const thumbnailFile = new File([blob], `thumb_${baseName}_${Date.now()}.${ext}`, {
              type: mime,
              lastModified: Date.now(),
            });
            finish({
              thumbnailFile,
              previewDataUrl,
              durationSeconds,
              durationFormatted,
              width: vw,
              height: vh,
            });
          },
          'image/webp',
          0.85
        );
      } catch {
        finish({
          durationSeconds,
          durationFormatted,
          width: vw,
          height: vh,
          corsRestricted: true,
        });
      }
    };

    video.onseeked = captureFrame;
    video.onerror = () => finish({});
    video.src = srcUrl;
  });
}
