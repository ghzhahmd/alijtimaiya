/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * خدمة إدارة الوسائط والملفات - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import { MediaItem } from '../types/database';
import { dbService } from './db';
import { dbPhase2 } from './db_phase2';
import { offlineSync } from './offline_sync_bridge';
import {
  MediaKindFilter,
  filterMediaItems,
  inferMimeTypeFromFileName,
  normalizeMediaPathKey,
} from '../utils/mediaHelpers';
import {
  SHA256_TAG_PREFIX,
  THUMB_FOR_TAG_PREFIX,
  THUMB_URL_TAG_PREFIX,
  UploadProgressInfo,
  VIDEO_THUMBNAIL_TAG,
  extractSha256FromTags,
  findDuplicateMediaGroups,
  mergeDedupeTags,
  validateMediaFileSelection,
} from '../utils/mediaProcessing';

export interface UploadResult {
  success: boolean;
  item?: MediaItem;
  error?: string;
  cloudStorage?: boolean;
  deduplicated?: boolean;
  queuedAttachmentId?: string;
}

export class MediaService {
  public validateFile(
    file: File,
    options?: { expectedKind?: 'any' | 'image' | 'video' | 'audio' | 'document'; maxBytes?: number }
  ): { isValid: boolean; error?: string } {
    const res = validateMediaFileSelection(file, options);
    return { isValid: res.isValid, error: res.error };
  }

  public async uploadFile(
    file: File,
    meta?: {
      title?: string;
      categoryId?: string;
      tags?: string[];
      altText?: string;
      skipWebpConversion?: boolean;
      preservePngTransparency?: boolean;
      deduplicate?: boolean;
      onProgress?: (info: UploadProgressInfo) => void;
    }
  ): Promise<UploadResult> {
    const validation = this.validateFile(file);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }

    try {
      const uploaded = await dbPhase2.uploadMediaFile(file, {
        skipWebpConversion: meta?.skipWebpConversion,
        preservePngTransparency: meta?.preservePngTransparency ?? true,
        deduplicate: meta?.deduplicate ?? true,
        onProgress: meta?.onProgress,
      });
      if (!uploaded.success || !uploaded.url) {
        return { success: false, error: uploaded.message || 'فشل رفع الملف للتخزين السحابي' };
      }

      const uploadedPathKey = normalizeMediaPathKey(uploaded.url);
      const existingList = dbService.getMedia();
      const existingMatch = existingList.find(
        (m) =>
          !m.is_archived &&
          ((uploaded.sha256 && extractSha256FromTags(m.tags) === uploaded.sha256) ||
            (uploadedPathKey && normalizeMediaPathKey(m.file_path) === uploadedPathKey))
      );

      const finalTags = mergeDedupeTags(
        existingMatch?.tags,
        [...(meta?.tags || []), ...(uploaded.sha256 ? [`${SHA256_TAG_PREFIX}${uploaded.sha256}`] : [])]
      );

      if (existingMatch) {
        if (JSON.stringify(finalTags) !== JSON.stringify(existingMatch.tags || [])) {
          await dbService.updateMediaItemAsync(existingMatch.id, { tags: finalTags }).catch(() => {});
        }
        return {
          success: true,
          item: { ...existingMatch, tags: finalTags },
          cloudStorage: /^https?:\/\//i.test(uploaded.url),
          deduplicated: true,
        };
      }

      const extension = file.name.split('.').pop()?.toLowerCase() || '';
      const resolvedMime = inferMimeTypeFromFileName(file.name, file.type);

      const item = dbService.saveMediaItem({
        title: meta?.title?.trim() || file.name,
        file_name: file.name,
        file_path: uploaded.url,
        file_size: file.size,
        mime_type: resolvedMime,
        file_extension: extension,
        category_id: meta?.categoryId,
        tags: finalTags,
        alt_text: meta?.altText || file.name,
        is_archived: false,
      });

      let queuedAttachmentId: string | undefined;
      if (!uploaded.isCloud) {
        try {
          const att = await offlineSync.saveOfflineAttachment(file, 'media', item.id);
          queuedAttachmentId = att.id;
        } catch {}
      }

      return {
        success: true,
        item,
        cloudStorage: /^https?:\/\//i.test(uploaded.url),
        ...(queuedAttachmentId ? { queuedAttachmentId } : {}),
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'حدث خطأ أثناء رفع وحفظ الملف',
      };
    }
  }

  public async registerUploadedAssetMetadata(params: {
    url: string;
    fileName: string;
    fileSize: number;
    mimeType?: string;
    title?: string;
    tags?: string[];
  }): Promise<MediaItem | null> {
    const cleanUrl = String(params.url || '').trim();
    if (!cleanUrl || cleanUrl.startsWith('data:') || cleanUrl.startsWith('blob:')) {
      return null;
    }
    const pathKey = normalizeMediaPathKey(cleanUrl);
    const existing = dbService
      .getMedia()
      .find((m) => !m.is_archived && normalizeMediaPathKey(m.file_path) === pathKey);
    const mergedTags = mergeDedupeTags(existing?.tags, params.tags);
    if (existing) {
      const updatedRes = await dbService.updateMediaItemAsync(existing.id, {
        title: existing.title || params.title || params.fileName,
        tags: mergedTags,
      });
      return updatedRes.item || existing;
    }
    const ext = params.fileName.split('.').pop()?.toLowerCase() || '';
    const mime = inferMimeTypeFromFileName(params.fileName, params.mimeType);
    return dbService.saveMediaItem({
      title: params.title?.trim() || params.fileName,
      file_name: params.fileName,
      file_path: cleanUrl,
      file_size: Math.max(0, Math.round(Number(params.fileSize) || 0)),
      mime_type: mime,
      file_extension: ext,
      tags: mergedTags,
      alt_text: params.title?.trim() || params.fileName,
      is_archived: false,
    });
  }

  public async linkVideoAndThumbnailAsync(params: {
    videoUrl: string;
    videoTitle?: string;
    videoFileName?: string;
    videoSize?: number;
    videoMime?: string;
    videoSha256?: string;
    thumbUrl: string;
    thumbFileName?: string;
    thumbSize?: number;
    thumbMime?: string;
    thumbSha256?: string;
  }): Promise<void> {
    const cleanVideo = String(params.videoUrl || '').trim();
    const cleanThumb = String(params.thumbUrl || '').trim();
    if (!cleanThumb || cleanThumb.startsWith('data:') || cleanThumb.startsWith('blob:')) return;

    const thumbTargetKey = params.videoSha256 || normalizeMediaPathKey(cleanVideo) || params.videoFileName || 'video';
    await this.registerUploadedAssetMetadata({
      url: cleanThumb,
      fileName: params.thumbFileName || 'video-thumbnail.webp',
      fileSize: params.thumbSize || 0,
      mimeType: params.thumbMime || 'image/webp',
      title: params.videoTitle ? `غلاف: ${params.videoTitle}` : 'صورة مصغرة لفيديو',
      tags: [
        VIDEO_THUMBNAIL_TAG,
        `${THUMB_FOR_TAG_PREFIX}${thumbTargetKey}`,
        ...(params.thumbSha256 ? [`${SHA256_TAG_PREFIX}${params.thumbSha256}`] : []),
      ],
    });

    if (cleanVideo && /^https?:\/\//i.test(cleanVideo)) {
      await this.registerUploadedAssetMetadata({
        url: cleanVideo,
        fileName: params.videoFileName || 'video.mp4',
        fileSize: params.videoSize || 0,
        mimeType: params.videoMime || 'video/mp4',
        title: params.videoTitle || params.videoFileName || 'فيديو',
        tags: [
          `${THUMB_URL_TAG_PREFIX}${cleanThumb}`,
          ...(params.videoSha256 ? [`${SHA256_TAG_PREFIX}${params.videoSha256}`] : []),
        ],
      });
    }
  }

  public async replaceFile(
    mediaId: string,
    file: File,
    meta?: {
      title?: string;
      categoryId?: string;
      tags?: string[];
      altText?: string;
      onProgress?: (info: UploadProgressInfo) => void;
    }
  ): Promise<UploadResult> {
    const validation = this.validateFile(file);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }

    const existing = dbService.getMedia().find((m) => m.id === mediaId);
    if (!existing) {
      return { success: false, error: 'السجل المطلوب استبداله غير موجود.' };
    }

    try {
      const uploaded = await dbPhase2.uploadMediaFile(file, {
        deduplicate: false,
        onProgress: meta?.onProgress,
      });
      if (!uploaded.success || !uploaded.url) {
        return { success: false, error: uploaded.message || 'فشل رفع الملف البديل للتخزين السحابي' };
      }

      const extension = file.name.split('.').pop()?.toLowerCase() || existing.file_extension || '';
      const resolvedMime = inferMimeTypeFromFileName(file.name, file.type);
      const oldPath = existing.file_path;
      const mergedTags = mergeDedupeTags(
        meta?.tags !== undefined ? meta.tags : existing.tags,
        uploaded.sha256 ? [`${SHA256_TAG_PREFIX}${uploaded.sha256}`] : []
      );

      const res = await dbService.updateMediaItemAsync(mediaId, {
        title: meta?.title !== undefined ? meta.title.trim() || existing.title : existing.title,
        file_name: file.name,
        file_path: uploaded.url,
        file_size: file.size,
        mime_type: resolvedMime,
        file_extension: extension,
        ...(meta?.categoryId !== undefined ? { category_id: meta.categoryId || undefined } : {}),
        tags: mergedTags,
        ...(meta?.altText !== undefined ? { alt_text: meta.altText } : {}),
      });

      if (oldPath && oldPath !== uploaded.url) {
        await dbService.removeStorageObjectByPublicUrl(oldPath);
      }

      if (!res.item) {
        return { success: false, error: res.error || 'تعذر تحديث بيانات الملف المستبدل' };
      }

      let queuedAttachmentId: string | undefined;
      if (!uploaded.isCloud) {
        try {
          const att = await offlineSync.saveOfflineAttachment(file, 'media', res.item.id);
          queuedAttachmentId = att.id;
        } catch {}
      }

      return {
        success: true,
        item: res.item,
        cloudStorage: /^https?:\/\//i.test(uploaded.url),
        ...(queuedAttachmentId ? { queuedAttachmentId } : {}),
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'حدث خطأ أثناء استبدال الملف',
      };
    }
  }

  public async updateMediaDetails(
    mediaId: string,
    meta: { title: string; categoryId?: string; tags?: string[]; altText?: string }
  ): Promise<{ success: boolean; item?: MediaItem; syncedCloud?: boolean; error?: string }> {
    const cleanTitle = meta.title.trim();
    if (!cleanTitle) {
      return { success: false, error: 'يرجى إدخال عنوان أو اسم الملف.' };
    }

    const res = await dbService.updateMediaItemAsync(mediaId, {
      title: cleanTitle,
      category_id: meta.categoryId || undefined,
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      alt_text: meta.altText?.trim() || cleanTitle,
    });

    if (!res.item) {
      return { success: false, error: res.error || 'تعذر حفظ التعديلات' };
    }

    return {
      success: true,
      item: res.item,
      syncedCloud: res.syncedCloud,
      error: res.error,
    };
  }

  public async downloadMediaWithProgress(
    fileUrl: string,
    fileName: string,
    onProgress?: (info: UploadProgressInfo) => void
  ): Promise<{ success: boolean; error?: string }> {
    const cleanUrl = String(fileUrl || '').trim();
    if (!cleanUrl) {
      return { success: false, error: 'رابط الملف غير صالح للتحميل.' };
    }

    try {
      onProgress?.({
        percent: 5,
        loadedBytes: 0,
        totalBytes: 0,
        stage: 'downloading',
        label: 'جاري بدء التحميل...',
      });

      const response = await fetch(cleanUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      if (!response.body) {
        const blob = await response.blob();
        onProgress?.({
          percent: 100,
          loadedBytes: blob.size,
          totalBytes: blob.size,
          stage: 'completed',
          label: 'اكتمل التحميل',
        });
        this.triggerBlobDownload(blob, fileName);
        return { success: true };
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.length;
          const total = contentLength > 0 ? contentLength : Math.max(received, 1);
          const percent = contentLength > 0
            ? Math.min(99, Math.max(1, Math.round((received / contentLength) * 100)))
            : Math.min(95, 10 + Math.round(Math.log10(received / 1024 + 1) * 25));
          onProgress?.({
            percent,
            loadedBytes: received,
            totalBytes: total,
            stage: 'downloading',
            label: 'جاري تحميل الملف...',
          });
        }
      }

      const blobParts: BlobPart[] = chunks.map((chunk) => chunk.slice().buffer as ArrayBuffer);
      const blob = new Blob(blobParts, {
        type: response.headers.get('content-type') || 'application/octet-stream',
      });
      onProgress?.({
        percent: 100,
        loadedBytes: blob.size || received,
        totalBytes: blob.size || received,
        stage: 'completed',
        label: 'اكتمل التحميل بنجاح',
      });
      this.triggerBlobDownload(blob, fileName);
      return { success: true };
    } catch (err: any) {
      onProgress?.({
        percent: 0,
        loadedBytes: 0,
        totalBytes: 0,
        stage: 'error',
        label: 'تعذر إكمال التحميل المباشر',
      });
      return {
        success: false,
        error: err?.message || 'تعذر تحميل الملف؛ قد تكون قيود الخادم تمنع القراءة المتدفقة.',
      };
    }
  }

  private triggerBlobDownload(blob: Blob, fileName: string): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return;
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = fileName || 'media-file';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }

  public async cleanupDuplicateMediaAsync(): Promise<{ groupsCount: number; removedCount: number }> {
    const current = dbService.getMedia();
    const groups = findDuplicateMediaGroups(current);
    let removedCount = 0;

    for (const grp of groups) {
      const collectedTags = mergeDedupeTags(
        grp.keepItem.tags,
        grp.duplicateItems.flatMap((d) => d.tags || [])
      );
      if (JSON.stringify(collectedTags) !== JSON.stringify(grp.keepItem.tags || [])) {
        await dbService.updateMediaItemAsync(grp.keepItem.id, { tags: collectedTags }).catch(() => {});
      }
      for (const dup of grp.duplicateItems) {
        const res = await dbService.deleteMediaItemAsync(dup.id);
        if (res.deleted) removedCount += 1;
      }
    }

    return { groupsCount: groups.length, removedCount };
  }

  public async syncWithCloudAndStorage() {
    return dbService.syncMediaWithCloudAndStorageAsync();
  }

  public getMedia(filter?: { categoryId?: string; search?: string; type?: MediaKindFilter }): MediaItem[] {
    return filterMediaItems(dbService.getMedia(), filter);
  }
}

export const mediaService = new MediaService();
