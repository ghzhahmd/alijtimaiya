/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * خدمة إدارة المحذوفات المؤقتة (30 يوماً) - منصة الاجتماعية
 * تدعم الحذف المؤقت، الاستعادة الكاملة، الحذف النهائي مع تنظيف التخزين السحابي، والتنظيف التلقائي بعد 30 يوماً
 */

import type { MediaItem, Page } from '../types/database';
import type { AwarenessArticle, NewsTickerItem } from '../types/phase2';
import { getLocal, setLocal } from './db/cache';
import { dbService, MEDIA_UPDATED_EVENT } from './db';
import { dbPhase2 } from './db_phase2';
import { getSupabaseClient } from './supabase';
import { collectEntityAssetUrls } from '../utils/mediaCleanup';
import {
  computeTrashPurgeAfter,
  partitionExpiredTrashItems,
  sortTrashItemsNewestFirst,
  TrashEntityType,
  TrashItemRecord,
} from '../utils/trashHelpers';

export const TRASH_UPDATED_EVENT = 'al_ijtimaiah_trash_updated';
const TRASH_SETTINGS_KEY = 'platform_trash_bin';
const TRASH_SETTINGS_UUID = '7f7519f5-9c72-4ca9-a0a8-3799ee129999';

function dispatchTrashUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TRASH_UPDATED_EVENT));
  }
}

class TrashService {
  private syncInFlight: Promise<TrashItemRecord[]> | null = null;
  private lastPurgeCheckAt = 0;

  public getTrashItems(): TrashItemRecord[] {
    const raw = getLocal<TrashItemRecord[]>('trash_bin', []);
    if (!Array.isArray(raw)) return [];
    return sortTrashItemsNewestFirst(raw.filter((item) => item && item.id && item.entity_type));
  }

  public getTrashCount(): number {
    return this.getTrashItems().length;
  }

  private saveTrashBinLocal(items: TrashItemRecord[]): TrashItemRecord[] {
    const sorted = sortTrashItemsNewestFirst(items);
    setLocal('trash_bin', sorted);
    dispatchTrashUpdated();
    return sorted;
  }

  private async persistTrashBinToCloudAsync(items: TrashItemRecord[]): Promise<void> {
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline) return;

    const payload = {
      id: TRASH_SETTINGS_UUID,
      key: TRASH_SETTINGS_KEY,
      category: 'sections',
      description: 'سجل سلة المحذوفات المؤقتة لمدة 30 يوماً',
      value: { items },
      updated_at: new Date().toISOString(),
    };

    const client = getSupabaseClient();
    if (client) {
      try {
        const { error } = await client.from('site_settings').upsert(payload, { onConflict: 'key' });
        if (!error) return;
      } catch {}
    }

    if (typeof fetch !== 'undefined') {
      try {
        const headers = await (dbService as any).getApiAuthHeaders?.().catch(() => ({}));
        await fetch('/api/content/site_settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(headers || {}) },
          body: JSON.stringify(payload),
        });
      } catch {}
    }
  }

  public async syncTrashFromCloudAsync(): Promise<TrashItemRecord[]> {
    if (this.syncInFlight) return this.syncInFlight;
    this.syncInFlight = (async () => {
      const localItems = this.getTrashItems();
      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      if (!isOnline) return localItems;

      let remoteItems: TrashItemRecord[] | null = null;
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data, error } = await client
            .from('site_settings')
            .select('value')
            .eq('key', TRASH_SETTINGS_KEY)
            .maybeSingle();
          if (!error && data?.value && Array.isArray((data.value as any).items)) {
            remoteItems = (data.value as any).items;
          }
        } catch {}
      }

      if (remoteItems === null && typeof fetch !== 'undefined') {
        try {
          const res = await fetch('/api/content/site_settings');
          if (res.ok) {
            const json = await res.json().catch(() => ({}));
            const rows = Array.isArray(json?.data) ? json.data : [];
            const row = rows.find((r: any) => r?.key === TRASH_SETTINGS_KEY);
            if (row?.value && Array.isArray(row.value.items)) {
              remoteItems = row.value.items;
            }
          }
        } catch {}
      }

      if (Array.isArray(remoteItems)) {
        const mergedMap = new Map<string, TrashItemRecord>();
        for (const item of remoteItems) {
          if (item?.id && item?.entity_type) {
            mergedMap.set(`${item.entity_type}:${item.id}`, item);
          }
        }
        // احتفظ بأي عنصر محلي أحدث لم يُرفع بعد فقط إذا لم يكتمل مسحه سحابياً
        if (remoteItems.length === 0 && localItems.length > 0) {
          return localItems;
        }
        const merged = Array.from(mergedMap.values());
        this.saveTrashBinLocal(merged);
        return merged;
      }

      return localItems;
    })().finally(() => {
      this.syncInFlight = null;
    });

    return this.syncInFlight;
  }

  private async upsertTrashRecordAsync(record: TrashItemRecord): Promise<void> {
    const existing = this.getTrashItems().filter(
      (item) => !(item.id === record.id && item.entity_type === record.entity_type)
    );
    const next = this.saveTrashBinLocal([record, ...existing]);
    await this.persistTrashBinToCloudAsync(next);
  }

  public async softDeleteArticleAsync(articleId: string): Promise<{ success: boolean; error?: string }> {
    const articles = dbPhase2.getRawAwarenessArticlesIncludeDeleted();
    const target = articles.find((a) => a.id === articleId);
    if (!target) {
      return { success: false, error: 'تعذر العثور على المادة الإعلامية.' };
    }

    const nowIso = new Date().toISOString();
    const assetUrls = collectEntityAssetUrls(target, { includeAuthorAvatar: true });

    const remaining = articles.filter((a) => a.id !== articleId);
    dbPhase2.setRawAwarenessArticlesCache(remaining, articleId);

    const storageMode = await dbPhase2.softDeleteAwarenessArticleCloudAsync(articleId, nowIso);
    const record: TrashItemRecord<AwarenessArticle> = {
      id: target.id,
      entity_type: 'awareness_article',
      title: target.title || 'مادة إعلامية',
      subtitle: target.category || target.type || '',
      deleted_at: nowIso,
      purge_after: computeTrashPurgeAfter(nowIso),
      asset_urls: assetUrls,
      payload: { ...target, deleted_at: nowIso },
      storage_mode: storageMode,
    };

    await this.upsertTrashRecordAsync(record);
    dbService.logAction('delete', 'page', target.id, `نقل إلى المحذوفات: ${target.title}`, {
      trash: true,
      entity_type: 'awareness_article',
    });
    return { success: true };
  }

  public async softDeleteNewsTickerAsync(itemId: string): Promise<{ success: boolean; error?: string }> {
    const items = dbPhase2.getRawNewsTickerIncludeDeleted();
    const target = items.find((i) => i.id === itemId);
    if (!target) {
      return { success: false, error: 'تعذر العثور على الخبر المطلوب حذفه.' };
    }

    const nowIso = new Date().toISOString();
    const assetUrls = collectEntityAssetUrls(target);

    dbPhase2.setRawNewsTickerCache(items.filter((i) => i.id !== itemId));

    const storageMode = await dbPhase2.softDeleteNewsTickerCloudAsync(itemId, nowIso);
    const record: TrashItemRecord<NewsTickerItem> = {
      id: target.id,
      entity_type: 'news_ticker',
      title: target.title || 'خبر',
      subtitle: target.badge_text || target.category || '',
      deleted_at: nowIso,
      purge_after: computeTrashPurgeAfter(nowIso),
      asset_urls: assetUrls,
      payload: { ...target, deleted_at: nowIso },
      storage_mode: storageMode,
    };

    await this.upsertTrashRecordAsync(record);
    dbService.logAction('delete', 'page', target.id, `نقل خبر للمحذوفات: ${target.title}`, {
      trash: true,
      entity_type: 'news_ticker',
    });
    return { success: true };
  }

  public async softDeleteMediaAsync(mediaId: string): Promise<{ success: boolean; error?: string }> {
    const mediaList = dbService.getRawMediaIncludeDeleted();
    const target = mediaList.find((m) => m.id === mediaId);
    if (!target) {
      return { success: false, error: 'تعذر العثور على ملف الوسائط.' };
    }

    const nowIso = new Date().toISOString();
    const remaining = mediaList.filter((m) => m.id !== mediaId);
    dbService.setRawMediaList(remaining);

    const storageMode = await dbService.softDeleteMediaCloudAsync(mediaId, nowIso);
    const record: TrashItemRecord<MediaItem> = {
      id: target.id,
      entity_type: 'media',
      title: target.title || target.file_name || 'ملف وسائط',
      subtitle: target.file_name || target.mime_type || '',
      deleted_at: nowIso,
      purge_after: computeTrashPurgeAfter(nowIso),
      asset_urls: target.file_path ? [target.file_path] : [],
      payload: { ...target, deleted_at: nowIso },
      storage_mode: storageMode,
    };

    await this.upsertTrashRecordAsync(record);
    dbService.logAction('delete', 'media', target.id, `نقل للمحذوفات: ${record.title}`, {
      trash: true,
      entity_type: 'media',
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }
    return { success: true };
  }

  public async softDeletePageAsync(pageId: string): Promise<{ success: boolean; error?: string }> {
    const pages = dbService.getRawPagesIncludeDeleted();
    const target = pages.find((p) => p.id === pageId);
    if (!target) {
      return { success: false, error: 'تعذر العثور على الصفحة.' };
    }
    if (target.slug === 'home') {
      throw new Error('لا يمكن حذف الصفحة الرئيسية للمنصة');
    }

    const nowIso = new Date().toISOString();
    dbService.setRawPagesList(pages.filter((p) => p.id !== pageId));

    const storageMode = await dbService.softDeletePageCloudAsync(pageId, nowIso);
    const record: TrashItemRecord<Page> = {
      id: target.id,
      entity_type: 'page',
      title: target.title || target.name || 'صفحة',
      subtitle: `/${target.slug}`,
      deleted_at: nowIso,
      purge_after: computeTrashPurgeAfter(nowIso),
      asset_urls: target.featured_image ? [target.featured_image] : [],
      payload: { ...target, deleted_at: nowIso },
      storage_mode: storageMode,
    };

    await this.upsertTrashRecordAsync(record);
    dbService.logAction('delete', 'page', target.id, `نقل صفحة للمحذوفات: ${record.title}`, {
      trash: true,
      entity_type: 'page',
    });
    return { success: true };
  }

  public async restoreTrashItemAsync(
    entityType: TrashEntityType,
    id: string
  ): Promise<{ success: boolean; error?: string }> {
    const all = this.getTrashItems();
    const target = all.find((item) => item.id === id && item.entity_type === entityType);
    if (!target) {
      return { success: false, error: 'العنصر غير موجود في المحذوفات.' };
    }

    // إزالة من سلة المحذوفات أولاً لضمان عدم استبعاده من getters أثناء الاستعادة
    const remainingTrash = all.filter((item) => !(item.id === id && item.entity_type === entityType));
    this.saveTrashBinLocal(remainingTrash);

    try {
      if (entityType === 'awareness_article') {
        await dbPhase2.restoreAwarenessArticleFromTrashAsync(target.payload as AwarenessArticle);
      } else if (entityType === 'news_ticker') {
        await dbPhase2.restoreNewsTickerFromTrashAsync(target.payload as NewsTickerItem);
      } else if (entityType === 'media') {
        await dbService.restoreMediaDirectAsync(target.payload as MediaItem);
      } else if (entityType === 'page') {
        await dbService.restorePageDirectAsync(target.payload as Page);
      }

      await this.persistTrashBinToCloudAsync(remainingTrash);
      dbService.logAction('restore', entityType === 'media' ? 'media' : 'page', id, target.title, {
        restored_from_trash: true,
      });
      return { success: true };
    } catch (err: any) {
      // التراجع في حال فشل غير متوقع
      this.saveTrashBinLocal(all);
      return { success: false, error: err?.message || 'تعذر استعادة العنصر.' };
    }
  }

  public async permanentlyDeleteTrashItemAsync(
    entityType: TrashEntityType,
    id: string
  ): Promise<{ success: boolean; error?: string }> {
    const all = this.getTrashItems();
    const target = all.find((item) => item.id === id && item.entity_type === entityType);
    if (!target) {
      return { success: false, error: 'العنصر غير موجود في المحذوفات.' };
    }

    const remainingTrash = all.filter((item) => !(item.id === id && item.entity_type === entityType));
    this.saveTrashBinLocal(remainingTrash);

    try {
      if (entityType === 'awareness_article') {
        await dbPhase2.purgeAwarenessArticlePermanentAsync(target.payload as AwarenessArticle);
      } else if (entityType === 'news_ticker') {
        await dbPhase2.purgeNewsTickerPermanentAsync(target.payload as NewsTickerItem);
      } else if (entityType === 'media') {
        await dbService.purgeMediaPermanentAsync(target.payload as MediaItem);
      } else if (entityType === 'page') {
        await dbService.purgePagePermanentAsync(target.payload as Page);
      }

      await this.persistTrashBinToCloudAsync(remainingTrash);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'تعذر الحذف النهائي للعنصر.' };
    }
  }

  public async purgeExpiredTrashItemsAsync(force = false): Promise<number> {
    const now = Date.now();
    if (!force && now - this.lastPurgeCheckAt < 60_000) {
      return 0;
    }
    this.lastPurgeCheckAt = now;

    await this.syncTrashFromCloudAsync().catch(() => {});
    const current = this.getTrashItems();
    const { expired } = partitionExpiredTrashItems(current, now);
    if (expired.length === 0) return 0;

    let purged = 0;
    for (const item of expired) {
      const res = await this.permanentlyDeleteTrashItemAsync(item.entity_type, item.id);
      if (res.success) purged += 1;
    }
    return purged;
  }
}

export const trashService = new TrashService();
