/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لإدارة مكتبة الوسائط ومزامنة ملفات Supabase Storage
 */

import type { MediaItem } from '../types/database';

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/ogg',
] as const;

export type MediaKindFilter = 'all' | 'image' | 'thumbnails' | 'document' | 'audio' | 'video';

export function isVideoThumbnailMediaTags(tags?: readonly string[]): boolean {
  if (!Array.isArray(tags)) return false;
  return tags.some((t) => {
    const low = String(t || '').trim().toLowerCase();
    return low === 'video_thumbnail' || low.startsWith('thumb_for:');
  });
}

export function isVideoThumbnailMediaCandidate(
  item?: Pick<MediaItem, 'tags' | 'title' | 'file_name' | 'mime_type' | 'file_extension'> | null
): boolean {
  if (!item) return false;
  if (isVideoThumbnailMediaTags(item.tags)) return true;

  const titleClean = String(item.title || '').trim();
  const fileNameClean = String(item.file_name || '').trim().toLowerCase();
  const kind = categorizeMediaKind(item.mime_type, item.file_extension);

  if (kind === 'image') {
    if (titleClean.startsWith('غلاف:')) return true;
    if (/^(?:\d{10,15}_[a-z0-9]{4,8}_|\d{10,15}_)?thumb_.+\.(webp|jpg|jpeg|png)$/i.test(fileNameClean)) {
      return true;
    }
    if (/^(?:\d{10,15}_)?video-thumb/i.test(fileNameClean)) {
      return true;
    }
  }
  return false;
}

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};

export function inferMimeTypeFromFileName(fileName: string, providedMime?: string): string {
  const cleanProvided = String(providedMime || '').trim().toLowerCase();
  if (cleanProvided && cleanProvided !== 'application/octet-stream') {
    return cleanProvided;
  }
  const ext = String(fileName || '').split('.').pop()?.toLowerCase() || '';
  return EXT_TO_MIME[ext] || 'application/octet-stream';
}

export function categorizeMediaKind(
  mimeType?: string,
  fileExtension?: string
): 'image' | 'document' | 'audio' | 'video' {
  const mime = String(mimeType || '').toLowerCase();
  const ext = String(fileExtension || '').toLowerCase();

  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) {
    return 'audio';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    return 'video';
  }
  return 'document';
}

export function normalizeMediaPathKey(filePath?: string): string {
  return String(filePath || '').trim().split('?')[0].toLowerCase();
}

export function buildDeterministicMediaId(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  const clean = String(seed || 'media-item');
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const hex3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const hex4 = ((h1 + h2) >>> 0).toString(16).padStart(8, '0');
  return `${hex1}-${hex2.slice(0, 4)}-4${hex2.slice(5, 8)}-8${hex3.slice(1, 4)}-${hex3.slice(4)}${hex4}`.slice(0, 36);
}

export function mapStorageObjectToMediaItem(params: {
  objectPath: string;
  publicUrl: string;
  name?: string;
  size?: number;
  mimeType?: string;
  createdAt?: string;
  updatedAt?: string;
}): MediaItem {
  const fileName = String(params.name || params.objectPath.split('/').pop() || 'file').trim();
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const mime = inferMimeTypeFromFileName(fileName, params.mimeType);
  const now = new Date().toISOString();
  return {
    id: buildDeterministicMediaId(params.objectPath || params.publicUrl),
    title: fileName.replace(/\.[^/.]+$/, '') || fileName,
    file_name: fileName,
    file_path: params.publicUrl,
    file_size: Math.max(0, Math.round(Number(params.size) || 0)),
    mime_type: mime,
    file_extension: ext,
    tags: ['Storage'],
    alt_text: fileName,
    is_archived: false,
    created_at: params.createdAt || now,
    updated_at: params.updatedAt || params.createdAt || now,
  };
}

function isRawStorageDiscoveryItem(item: Pick<MediaItem, 'tags'>): boolean {
  const tags = Array.isArray(item.tags) ? item.tags : [];
  return tags.length > 0 && tags.every((t) => String(t).trim().toLowerCase() === 'storage');
}

export function sortMediaNewestFirst(items: ReadonlyArray<MediaItem>): MediaItem[] {
  return [...items].sort((a, b) => {
    const tA = new Date(a.created_at || a.updated_at || 0).getTime() || 0;
    const tB = new Date(b.created_at || b.updated_at || 0).getTime() || 0;
    if (tB !== tA) return tB - tA;
    const uA = new Date(a.updated_at || 0).getTime() || 0;
    const uB = new Date(b.updated_at || 0).getTime() || 0;
    return uB - uA;
  });
}

export function mergeMediaCollections(existing: MediaItem[], incoming: MediaItem[]): MediaItem[] {
  const byPath = new Map<string, MediaItem>();
  const byId = new Map<string, MediaItem>();
  const ordered: MediaItem[] = [];

  const addOrMerge = (item: MediaItem, preferIncoming: boolean) => {
    if (!item || !item.file_path) return;
    const normalizedItem: MediaItem = {
      ...item,
      tags: Array.isArray(item.tags) ? item.tags : [],
      mime_type: inferMimeTypeFromFileName(item.file_name, item.mime_type),
      file_extension:
        String(item.file_extension || item.file_name?.split('.').pop() || '').toLowerCase(),
    };

    const pathKey = normalizeMediaPathKey(normalizedItem.file_path);
    const matched = byId.get(normalizedItem.id) || (pathKey ? byPath.get(pathKey) : undefined);
    if (!matched) {
      byId.set(normalizedItem.id, normalizedItem);
      if (pathKey) byPath.set(pathKey, normalizedItem);
      ordered.push(normalizedItem);
      return;
    }

    if (preferIncoming) {
      const matchedIsRawStorage = isRawStorageDiscoveryItem(matched);
      const incomingIsRawStorage = isRawStorageDiscoveryItem(normalizedItem);

      // إذا كان السجل الوارد مجرد مسح خام من Storage، احتفظ بكافة بيانات السجل الأصلي من قاعدة البيانات (العنوان، التصنيف، الوسوم، النص البديل، وتاريخ الإنشاء) حتى لو كانت وسومه فارغة
      if (incomingIsRawStorage && !matchedIsRawStorage) {
        const enriched: MediaItem = {
          ...matched,
          file_size: matched.file_size > 0 ? matched.file_size : normalizedItem.file_size,
          mime_type: matched.mime_type !== 'application/octet-stream' ? matched.mime_type : normalizedItem.mime_type,
        };
        const idx = ordered.findIndex((o) => o.id === matched.id);
        if (idx !== -1) ordered[idx] = enriched;
        byId.set(matched.id, enriched);
        if (pathKey) byPath.set(pathKey, enriched);
        return;
      }

      const merged: MediaItem = {
        ...matched,
        ...normalizedItem,
        title: normalizedItem.title || matched.title,
        category_id: normalizedItem.category_id ?? matched.category_id,
        alt_text: normalizedItem.alt_text || matched.alt_text,
        tags:
          normalizedItem.tags && normalizedItem.tags.length > 0 && !incomingIsRawStorage
            ? normalizedItem.tags
            : matched.tags && matched.tags.length > 0 && !matchedIsRawStorage
              ? matched.tags
              : normalizedItem.tags || matched.tags || [],
      };
      const idx = ordered.findIndex((o) => o.id === matched.id);
      if (idx !== -1) ordered[idx] = merged;
      byId.set(matched.id, merged);
      if (pathKey) byPath.set(pathKey, merged);
    }
  };

  for (const item of existing) addOrMerge(item, false);
  for (const item of incoming) addOrMerge(item, true);

  return sortMediaNewestFirst(ordered);
}

export function filterMediaItems(
  items: MediaItem[],
  filter?: { categoryId?: string; search?: string; type?: MediaKindFilter }
): MediaItem[] {
  let result = sortMediaNewestFirst(
    (Array.isArray(items) ? items : []).filter((m) => !m.is_archived && !m.deleted_at)
  );

  if (filter?.categoryId && filter.categoryId !== 'all') {
    result = result.filter((m) => m.category_id === filter.categoryId);
  }

  const targetType = filter?.type || 'all';
  if (targetType === 'thumbnails') {
    result = result.filter((m) => isVideoThumbnailMediaCandidate(m));
  } else if (targetType === 'all') {
    // إخفاء أغلفة الفيديو المستخرجة تلقائياً من العرض العام لتجنب ظهور بطاقات أغلفة منفصلة مكسورة
    result = result.filter((m) => !isVideoThumbnailMediaCandidate(m));
  } else if (targetType === 'image') {
    result = result.filter(
      (m) =>
        categorizeMediaKind(m.mime_type, m.file_extension) === 'image' &&
        !isVideoThumbnailMediaCandidate(m)
    );
  } else {
    result = result.filter((m) => categorizeMediaKind(m.mime_type, m.file_extension) === targetType);
  }

  if (filter?.search && filter.search.trim()) {
    const q = filter.search.trim().toLowerCase();
    result = result.filter(
      (m) =>
        String(m.title || '').toLowerCase().includes(q) ||
        String(m.file_name || '').toLowerCase().includes(q) ||
        String(m.alt_text || '').toLowerCase().includes(q) ||
        (Array.isArray(m.tags) && m.tags.some((t) => String(t).toLowerCase().includes(q)))
    );
  }

  return result;
}

export function computeVisibleMediaStats(items: ReadonlyArray<MediaItem>): {
  total: number;
  images: number;
  documents: number;
  av: number;
} {
  const active = (Array.isArray(items) ? items : []).filter(
    (m) => !m.is_archived && !m.deleted_at && !isVideoThumbnailMediaCandidate(m)
  );
  const images = active.filter((m) => categorizeMediaKind(m.mime_type, m.file_extension) === 'image').length;
  const documents = active.filter((m) => categorizeMediaKind(m.mime_type, m.file_extension) === 'document').length;
  const av = active.filter((m) => {
    const k = categorizeMediaKind(m.mime_type, m.file_extension);
    return k === 'audio' || k === 'video';
  }).length;

  return {
    total: active.length,
    images,
    documents,
    av,
  };
}
