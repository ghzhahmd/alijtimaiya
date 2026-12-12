/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * محرك العمل دون اتصال والمزامنة الذكية المتقدمة (Offline-First & Smart Sync Engine)
 * منصة الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المعمارية والمزايا:
 * 1. قاعدة بيانات محلية صلبة تعتمد على IndexedDB (عبر Dexie.js) و Zero-Latency In-Memory Cache.
 * 2. دعم العمل الكامل الفوري أثناء انقطاع الإنترنت (Offline Mode) بدون أي زمن استجابة.
 * 3. مراقبة ذكية لحالة الاتصال (navigator.onLine و window events: 'online' / 'offline').
 * 4. منع تعارضات وحالات السباق (Race Conditions Prevention via Mutex & Serialized FIFO Queue).
 * 5. معالجة وتوحيد التعديلات المتكررة (Deduplication & Coalescing) قبل المزامنة.
 * 6. مزامنة ثنائية الاتجاه (Two-Way Synchronization Pull & Push) مع خوادم Supabase.
 * 7. تطبيق الحذف المرن (Soft Delete) عبر حقل deleted_at لضمان عدم فقدان البيانات.
 * 8. كشف التعارضات الآلي وحفظها في IndexedDB وجدول offline_sync_conflicts في Supabase.
 * 9. نبض دوري ذكي (Background Heartbeat Pulse) للمزامنة في الخلفية مع تنظيف الذاكرة والمؤقتات.
 * 10. بث المزامنة اللحظي عبر تبويبات المتصفح المتعددة (BroadcastChannel Sync).
 */

import { ConflictRecord, OfflineAttachment, OfflineRecord } from '../types/phase3';
import { localDb, LocalSyncRecord, reportIdbError } from './local_db';
import { getSupabaseClient } from './supabase';
import { setLocal } from './db/cache';
import { INITIAL_SETTINGS, resolvePlatformLogo } from './db/defaults';
import { mergeCloudSiteSettingsValue } from '../utils/heroContent';
import { mapDbImpactMakerRow, normalizeImpactMakersList } from '../utils/impactMakers';
import {
  CANONICAL_SYNCABLE_TABLES,
  COMPOSITE_PK_TABLES,
  getEntityDescriptor,
  getPrimaryKeyColumns,
  getPullSyncDescriptors,
  hasCreatedAtColumn,
  hasSoftDeleteColumn,
  hasUpdatedAtColumn,
  isCompositePkTable,
  isUuidPkTable,
  isValidUuidString,
  resolveCanonicalTable,
  resolveLocalStoreKey,
  smartReportToDbReportRow,
  transparencyItemToDbReportRow,
  dbReportRowToSmartReport,
  dbReportRowToTransparencyItem,
} from './schema_registry';
import {
  classifyConflictResolution,
  computeRecordContentHash,
  parseCompositeKeyFilter,
  patchAttachmentUrlsInValue,
  reconcileRemoteSnapshot,
  sanitizeAwarenessArticlePayload,
  shouldAdvanceLastSyncWatermark,
} from './offline_sync_core';
import { getLastKnownOnlineStatus, subscribeNetworkProbe } from './network_probe';

const LAST_SYNC_AT_KEY = 'al_ijtimaiah_last_sync_at';
const TABLE_WATERMARKS_KEY = 'al_ijtimaiah_table_watermarks';
const SYNC_PAGE_SIZE = 200;

class OfflineSyncService {
  private isOnlineStatus: boolean = getLastKnownOnlineStatus();
  private networkListeners: ((isOnline: boolean) => void)[] = [];
  private syncListeners: (() => void)[] = [];
  private isSyncingInProgress: boolean = false;
  private hasPendingSyncRequest: boolean = false;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private syncChannel: BroadcastChannel | null = null;
  private unsubscribeNetworkProbe: (() => void) | null = null;

  constructor() {
    this.initBroadcastChannel();
    this.listenNetwork();
    this.startHeartbeat();

    // محاولة المزامنة الفورية عند بدء التشغيل إذا كان الجهاز متصلاً
    if (this.isOnlineStatus && typeof window !== 'undefined') {
      setTimeout(() => this.triggerAutoSync(), 1500);
    }
  }

  private initBroadcastChannel() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.syncChannel = new BroadcastChannel('al_ijtimaiah_offline_sync');
        this.syncChannel.onmessage = (event) => {
          if (event.data?.type === 'SYNC_COMPLETED' || event.data?.type === 'QUEUE_UPDATED') {
            this.notifySyncListeners();
          }
        };
      } catch (err) {
        console.warn('تنبيه تهيئة قناة البث للمزامنة:', err);
      }
    }
  }

  private startHeartbeat() {
    if (typeof window === 'undefined') return;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);

    // نبض دوري كل 45 ثانية في الخلفية لمزامنة أي عمليات معلقة أو فاشلة
    this.heartbeatTimer = setInterval(() => {
      if (this.isOnline() && !this.isSyncingInProgress) {
        this.triggerAutoSync().catch(() => {});
      }
    }, 45000);
  }

  private listenNetwork() {
    if (typeof window === 'undefined') return;

    this.unsubscribeNetworkProbe = subscribeNetworkProbe((online) => {
      const changed = this.isOnlineStatus !== online;
      this.isOnlineStatus = online;
      if (changed) {
        this.notifyNetworkListeners(online);
        if (online) {
          console.log('📡 تم التحقق من استقرار الاتصال بالإنترنت - تشغيل محرك المزامنة مع Supabase...');
          if (this.debounceTimer) clearTimeout(this.debounceTimer);
          this.debounceTimer = setTimeout(() => {
            this.triggerAutoSync();
          }, 400);
        }
      }
    });

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        navigator.serviceWorker.addEventListener('message', (event) => {
          if (event.data?.type === 'TRIGGER_OFFLINE_SYNC' && this.isOnline()) {
            this.triggerAutoSync().catch(() => {});
          }
        });
      } catch {}
    }
  }

  private registerBackgroundSyncTag() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      navigator.serviceWorker.ready
        .then((reg: any) => {
          if (reg && 'sync' in reg && reg.sync && typeof reg.sync.register === 'function') {
            return reg.sync.register('al-ijtimaiah-offline-sync');
          }
        })
        .catch(() => {});
    } catch {}
  }

  public isOnline(): boolean {
    return typeof window !== 'undefined' ? getLastKnownOnlineStatus() : this.isOnlineStatus;
  }

  public getLastSuccessfulSyncAt(): string | null {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(LAST_SYNC_AT_KEY);
      }
    } catch {}
    return null;
  }

  public subscribeNetwork(callback: (isOnline: boolean) => void): () => void {
    this.networkListeners.push(callback);
    callback(this.isOnline());
    return () => {
      this.networkListeners = this.networkListeners.filter((cb) => cb !== callback);
    };
  }

  public subscribeSyncUpdates(callback: () => void): () => void {
    this.syncListeners.push(callback);
    return () => {
      this.syncListeners = this.syncListeners.filter((cb) => cb !== callback);
    };
  }

  private notifyNetworkListeners(isOnline: boolean) {
    this.networkListeners.forEach((cb) => {
      try {
        cb(isOnline);
      } catch (e) {
        console.error('Error in network listener callback:', e);
      }
    });
  }

  private notifySyncListeners() {
    this.syncListeners.forEach((cb) => {
      try {
        cb();
      } catch (e) {
        console.error('Error in sync listener callback:', e);
      }
    });
  }

  private async buildSyncApiHeaders(supabase?: any): Promise<Record<string, string>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let supaToken: string | null = null;
    if (supabase) {
      try {
        const { data: s } = await supabase.auth.getSession();
        supaToken = s?.session?.access_token || null;
      } catch {}
    }
    if (supaToken) {
      headers['x-supabase-auth'] = supaToken;
    }
    try {
      const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('al_ijtimaiah_auth_user') : null;
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.token) {
          headers['Authorization'] = `Bearer ${parsed.token}`;
        } else if (supaToken) {
          headers['Authorization'] = `Bearer ${supaToken}`;
        }
      } else if (supaToken) {
        headers['Authorization'] = `Bearer ${supaToken}`;
      }
    } catch {
      if (supaToken) headers['Authorization'] = `Bearer ${supaToken}`;
    }
    return headers;
  }

  private getCurrentActorContext(): { userId: string | null; displayName: string; isAdmin: boolean } {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('al_ijtimaiah_auth_user');
        if (stored) {
          const parsed = JSON.parse(stored);
          const rawId = parsed?.user?.id || parsed?.id || null;
          const roleSlug = String(parsed?.role?.slug || parsed?.user?.role || '').trim();
          const nonAdminRoles = new Set(['', 'regular_user', 'beneficiary', 'donor', 'volunteer', 'read_only', 'read_only_user']);
          return {
            userId: isValidUuidString(rawId) ? rawId : null,
            displayName: String(parsed?.user?.full_name || parsed?.user?.name || parsed?.user?.email || 'مدير النظام (معتمد)'),
            isAdmin: Boolean(parsed?.token) && !nonAdminRoles.has(roleSlug),
          };
        }
      }
    } catch {}
    return { userId: null, displayName: 'مدير النظام (معتمد)', isAdmin: false };
  }

  public notifyExternalRestore(): void {
    this.notifySyncListeners();
    this.broadcastChange('QUEUE_UPDATED');
  }

  private findLocalRecordSnapshot(rawTableName: string, recordId: string): Record<string, any> | null {
    if (typeof window === 'undefined' || !window.localStorage || !recordId) return null;
    try {
      const canonical = resolveCanonicalTable(rawTableName);
      const localKey = resolveLocalStoreKey(rawTableName);
      const descriptor = getEntityDescriptor(rawTableName);

      if (canonical === 'advertisements') {
        const raw = window.localStorage.getItem('al_ijtimaiah_ads');
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) {
          return list.find((r: any) => String(r?.id) === recordId) || null;
        }
      }
      if (canonical === 'organizations_tenants') {
        const raw = window.localStorage.getItem('al_ijtimaiah_tenants');
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) {
          return list.find((r: any) => String(r?.id) === recordId) || null;
        }
      }
      if (canonical === 'site_settings') {
        const raw = window.localStorage.getItem('al_ijtimaiah_db_settings');
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' ? parsed : null;
      }
      if (descriptor?.localStorageKeys?.[0]?.startsWith('al_ijtimaiah_db_')) {
        const raw = window.localStorage.getItem(descriptor.localStorageKeys[0]);
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) {
          return list.find((r: any) => String(r?.id) === recordId) || null;
        }
      }
      const p2Raw = window.localStorage.getItem(`al_ijtimaiah_p2_${localKey}`);
      const p2List = p2Raw ? JSON.parse(p2Raw) : [];
      if (Array.isArray(p2List)) {
        return (
          p2List.find((r: any) => {
            if (isCompositePkTable(canonical)) {
              const pkCols = getPrimaryKeyColumns(canonical);
              const compositeVal = pkCols.map((col) => r?.[col]).filter(Boolean).join(':');
              return compositeVal === recordId || String(r?.id || '') === recordId;
            }
            return String(r?.id || '') === recordId;
          }) || null
        );
      }
    } catch {}
    return null;
  }

  /**
   * إدراج عملية في طابور المزامنة المحلي (IndexedDB via Dexie) مع آلة حالة لتوحيد العمليات ومنع التضارب
   */
  public async queueOfflineAction<T extends Record<string, any>>(
    table: string,
    action: 'insert' | 'update' | 'delete',
    data: T,
    options?: { baseSnapshot?: any; baseUpdatedAt?: string }
  ): Promise<OfflineRecord<T>> {
    const normalizedTable = resolveLocalStoreKey(table);
    const canonicalTable = resolveCanonicalTable(table);
    const descriptor = getEntityDescriptor(normalizedTable);
    if (descriptor?.isReadOnlyView) {
      throw new Error(`العرض (${normalizedTable}) مخصص للقراءة فقط ولا يقبل الطابور أو التعديل`);
    }

    const compositeKeyVal = isCompositePkTable(canonicalTable)
      ? getPrimaryKeyColumns(canonicalTable).map((k) => data?.[k]).filter(Boolean).join(':')
      : '';

    const recordId = String(
      data?.id ||
        compositeKeyVal ||
        (normalizedTable === 'site_settings' ? data?.key || 'platform_identity' : '') ||
        `rec-${Date.now()}`
    );

    const existingSnapshot =
      options?.baseSnapshot && typeof options.baseSnapshot === 'object'
        ? options.baseSnapshot
        : this.findLocalRecordSnapshot(table, recordId);

    const computedBaseUpdatedAt =
      options?.baseUpdatedAt ||
      (typeof existingSnapshot?.updated_at === 'string' ? existingSnapshot.updated_at : undefined) ||
      (typeof data?._baseUpdatedAt === 'string' ? data._baseUpdatedAt : undefined);

    const computedBaseHash = existingSnapshot
      ? computeRecordContentHash(existingSnapshot)
      : action === 'update'
        ? computeRecordContentHash(data)
        : undefined;

    try {
      const existingPending = await localDb.sync_queue
        .filter(
          (item) =>
            resolveLocalStoreKey(item.table) === normalizedTable &&
            (item.record_id === recordId || String(item.data?.id || '') === recordId) &&
            (item.syncStatus === 'saved_local' || item.syncStatus === 'failed' || item.syncStatus === 'needs_review')
        )
        .first();

      if (existingPending) {
        // إذا كان السجل مضافاً محلياً فقط ولم يُزامن بعد ثم حُذف -> نلغي العملية من الطابور بالكامل
        if (existingPending.action === 'insert' && action === 'delete') {
          await localDb.sync_queue.delete(existingPending.id);
          this.notifySyncListeners();
          this.broadcastChange('QUEUE_UPDATED');
          return {
            ...existingPending,
            action: 'delete',
            syncStatus: 'synced',
            data,
          } as OfflineRecord<T>;
        }

        let nextAction: 'insert' | 'update' | 'delete' = action;
        let nextData: any = data;

        if (existingPending.action === 'insert' && action === 'update') {
          nextAction = 'insert';
          nextData = { ...existingPending.data, ...data };
        } else if (existingPending.action === 'update' && action === 'delete') {
          nextAction = 'delete';
          nextData = data;
        } else if (existingPending.action === 'delete' && (action === 'insert' || action === 'update')) {
          nextAction = 'insert';
          nextData = data;
        } else if (action !== 'delete') {
          nextAction = existingPending.action === 'insert' ? 'insert' : action;
          nextData = { ...existingPending.data, ...data };
        }

        existingPending.table = normalizedTable;
        existingPending.record_id = recordId;
        existingPending.data = nextData;
        existingPending.action = nextAction;
        existingPending.clientTimestamp = Date.now();
        existingPending.baseUpdatedAt = existingPending.baseUpdatedAt || computedBaseUpdatedAt;
        existingPending.baseHash = existingPending.baseHash || computedBaseHash;
        existingPending.baseSnapshot = existingPending.baseSnapshot || existingSnapshot || undefined;
        existingPending.syncStatus = 'saved_local';
        existingPending.retryCount = 0;
        existingPending.lastAttemptAt = undefined;
        existingPending.error = undefined;
        existingPending.errorCode = undefined;

        await localDb.sync_queue.put(existingPending);
        this.notifySyncListeners();
        this.broadcastChange('QUEUE_UPDATED');

        if (this.isOnline()) {
          setTimeout(() => this.triggerAutoSync(), 300);
        }
        return existingPending as OfflineRecord<T>;
      }
    } catch (lookupErr) {
      reportIdbError('queueOfflineAction:lookup', lookupErr);
    }

    const syncItem: LocalSyncRecord = {
      id: `sync-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      table: normalizedTable,
      action,
      record_id: recordId,
      data,
      clientTimestamp: Date.now(),
      ...(computedBaseUpdatedAt ? { baseUpdatedAt: computedBaseUpdatedAt } : {}),
      ...(computedBaseHash ? { baseHash: computedBaseHash } : {}),
      ...(existingSnapshot ? { baseSnapshot: existingSnapshot } : {}),
      syncStatus: 'saved_local',
      retryCount: 0,
    };

    try {
      await localDb.sync_queue.put(syncItem);
    } catch (err) {
      reportIdbError('queueOfflineAction:put', err);
    }

    this.notifySyncListeners();
    this.broadcastChange('QUEUE_UPDATED');
    this.registerBackgroundSyncTag();

    if (this.isOnline()) {
      setTimeout(() => this.triggerAutoSync(), 300);
    }

    return syncItem as OfflineRecord<T>;
  }

  /**
   * بث التغيير عبر التبويبات الأخرى
   */
  private broadcastChange(type: string) {
    if (this.syncChannel) {
      try {
        this.syncChannel.postMessage({ type, timestamp: Date.now() });
      } catch {
        // Ignore channel post error
      }
    }
  }

  /**
   * استرجاع جميع عناصر طابور المزامنة من IndexedDB
   */
  public async getSyncQueue(): Promise<OfflineRecord[]> {
    try {
      const items = await localDb.sync_queue.orderBy('clientTimestamp').reverse().toArray();
      return items as OfflineRecord[];
    } catch (err) {
      console.error('خطأ استرجاع طابور المزامنة من IndexedDB:', err);
      return [];
    }
  }

  /**
   * حفظ مرفق محلياً دون اتصال في IndexedDB
   */
  public async saveOfflineAttachment(
    file: File,
    linkedTable: string,
    linkedEntityId: string
  ): Promise<OfflineAttachment> {
    const reader = new FileReader();

    return new Promise((resolve, reject) => {
      reader.onload = async () => {
        try {
          const dataUrl = reader.result as string;
          const attachment: OfflineAttachment = {
            id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            dataUrl,
            linkedEntityId,
            linkedTable,
            syncStatus: 'saved_local',
            uploadedAt: new Date().toISOString(),
          };

          await localDb.offline_attachments.put(attachment);
          this.notifySyncListeners();
          this.broadcastChange('QUEUE_UPDATED');
          resolve(attachment);
        } catch (e) {
          reject(e);
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  public async getOfflineAttachments(): Promise<OfflineAttachment[]> {
    try {
      return await localDb.offline_attachments.toArray();
    } catch (err) {
      reportIdbError('getOfflineAttachments', err);
      return [];
    }
  }

  private dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
    const parts = String(dataUrl || '').split(',');
    const meta = parts[0] || '';
    const base64 = parts[1] || '';
    const mimeMatch = meta.match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : fallbackMime || 'application/octet-stream';
    const binaryStr = atob(base64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  private async patchSyncedAttachmentReferences(att: OfflineAttachment, cloudUrl: string): Promise<void> {
    const localRefs = new Set<string>([
      `local://${att.id}`,
      `att://${att.id}`,
      `local-att://${att.id}`,
      att.id,
    ]);

    try {
      const pendingQueue = await localDb.sync_queue
        .filter((item) => item.syncStatus !== 'synced')
        .toArray();
      for (const qItem of pendingQueue) {
        const matchesEntity =
          !att.linkedEntityId ||
          qItem.record_id === att.linkedEntityId ||
          String(qItem.data?.id || '') === att.linkedEntityId ||
          resolveLocalStoreKey(qItem.table) === resolveLocalStoreKey(att.linkedTable);
        if (!matchesEntity) continue;
        const patched = patchAttachmentUrlsInValue(qItem.data, localRefs, cloudUrl, att.dataUrl);
        if (patched.changed) {
          qItem.data = patched.value;
          await localDb.sync_queue.put(qItem);
        }
      }
    } catch (err) {
      reportIdbError('patchSyncedAttachmentReferences:queue', err);
    }

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (!key) continue;
          const isManagedStore =
            key.startsWith('al_ijtimaiah_db_') ||
            key.startsWith('al_ijtimaiah_p2_') ||
            key === 'al_ijtimaiah_ads' ||
            key === 'al_ijtimaiah_tenants';
          if (!isManagedStore) continue;
          const raw = window.localStorage.getItem(key);
          if (!raw) continue;
          try {
            const parsed = JSON.parse(raw);
            const patched = patchAttachmentUrlsInValue(parsed, localRefs, cloudUrl, att.dataUrl);
            if (patched.changed) {
              window.localStorage.setItem(key, JSON.stringify(patched.value));
            }
          } catch {}
        }
      } catch (err) {
        reportIdbError('patchSyncedAttachmentReferences:localStorage', err);
      }
    }

    try {
      const collections = await localDb.collections.toArray();
      for (const col of collections) {
        const patched = patchAttachmentUrlsInValue(col.data, localRefs, cloudUrl, att.dataUrl);
        if (patched.changed) {
          await localDb.collections.put({ ...col, data: patched.value, updated_at: new Date().toISOString() });
        }
      }
      const ads = await localDb.ads.toArray();
      for (const ad of ads) {
        const patched = patchAttachmentUrlsInValue(ad, localRefs, cloudUrl, att.dataUrl);
        if (patched.changed) {
          await localDb.ads.put(patched.value);
        }
      }
    } catch (err) {
      reportIdbError('patchSyncedAttachmentReferences:idb', err);
    }
  }

  private async uploadOfflineAttachmentRecord(att: OfflineAttachment): Promise<{ synced: boolean; cloudUrl?: string; error?: string }> {
    if (!this.isOnline()) {
      return { synced: false, error: 'الجهاز غير متصل بالإنترنت' };
    }

    if (att.cloudUrl && att.cloudUrl.startsWith('http')) {
      att.syncStatus = 'synced';
      att.error = undefined;
      await localDb.offline_attachments.put(att).catch((e) => reportIdbError('uploadAttachment:put', e));
      await this.patchSyncedAttachmentReferences(att, att.cloudUrl);
      return { synced: true, cloudUrl: att.cloudUrl };
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      att.syncStatus = 'failed';
      att.error = 'عميل Supabase Storage غير مهيأ';
      att.retryCount = (att.retryCount || 0) + 1;
      att.lastAttemptAt = Date.now();
      await localDb.offline_attachments.put(att).catch((e) => reportIdbError('uploadAttachment:putFail', e));
      return { synced: false, error: att.error };
    }

    try {
      const cleanName = String(att.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
      const bucket = att.linkedTable === 'productive_families' || att.linkedTable === 'user_profiles' ? 'avatars' : 'media';
      const storagePath = `offline-sync/${att.linkedTable || 'general'}/${att.id}-${cleanName}`;
      const blob = this.dataUrlToBlob(att.dataUrl, att.mimeType);

      const { error: uploadErr } = await supabase.storage.from(bucket).upload(storagePath, blob, {
        contentType: att.mimeType || 'application/octet-stream',
        cacheControl: '3600',
        upsert: true,
      });

      if (uploadErr) {
        throw uploadErr;
      }

      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(storagePath);
      const cloudUrl = urlData?.publicUrl || '';
      if (!cloudUrl) {
        throw new Error('تعذر استخراج الرابط العام للمرفق المرفوع');
      }

      att.cloudUrl = cloudUrl;
      att.storagePath = `${bucket}/${storagePath}`;
      att.syncStatus = 'synced';
      att.error = undefined;
      att.uploadedAt = new Date().toISOString();
      att.lastAttemptAt = Date.now();

      await localDb.offline_attachments.put(att).catch((e) => reportIdbError('uploadAttachment:putSynced', e));
      await this.patchSyncedAttachmentReferences(att, cloudUrl);
      return { synced: true, cloudUrl };
    } catch (err: any) {
      att.syncStatus = 'failed';
      att.error = err?.message || 'فشل رفع المرفق إلى مستودع السحابة';
      att.retryCount = (att.retryCount || 0) + 1;
      att.lastAttemptAt = Date.now();
      await localDb.offline_attachments.put(att).catch((e) => reportIdbError('uploadAttachment:putErr', e));
      return { synced: false, error: att.error };
    }
  }

  public async syncOfflineAttachments(): Promise<{ syncedCount: number; failedCount: number }> {
    if (!this.isOnline()) return { syncedCount: 0, failedCount: 0 };
    let syncedCount = 0;
    let failedCount = 0;

    try {
      const pending = await localDb.offline_attachments
        .filter((att) => att.syncStatus === 'saved_local' || att.syncStatus === 'failed')
        .toArray();
      for (const att of pending) {
        att.syncStatus = 'syncing';
        await localDb.offline_attachments.put(att).catch(() => {});
        const res = await this.uploadOfflineAttachmentRecord(att);
        if (res.synced) syncedCount++;
        else failedCount++;
      }
      if (pending.length > 0) {
        this.notifySyncListeners();
        this.broadcastChange('QUEUE_UPDATED');
      }
    } catch (err) {
      reportIdbError('syncOfflineAttachments', err);
    }

    return { syncedCount, failedCount };
  }

  public async retryOfflineAttachment(id: string): Promise<{ synced: boolean; cloudUrl?: string; error?: string }> {
    try {
      const att = await localDb.offline_attachments.get(id);
      if (!att) {
        return { synced: false, error: 'المرفق غير موجود في قاعدة البيانات المحلية' };
      }
      att.syncStatus = 'syncing';
      att.error = undefined;
      await localDb.offline_attachments.put(att);
      this.notifySyncListeners();
      const res = await this.uploadOfflineAttachmentRecord(att);
      this.notifySyncListeners();
      this.broadcastChange('QUEUE_UPDATED');
      return res;
    } catch (err: any) {
      return { synced: false, error: err?.message || 'تعذر إعادة رفع المرفق' };
    }
  }

  /**
   * استرجاع وإدارة التعارضات من IndexedDB ومن جدول offline_sync_conflicts في Supabase أو الخادم
   */
  public async getConflicts(): Promise<ConflictRecord[]> {
    try {
      const localList = await localDb.conflicts.toArray();
      const supabase = getSupabaseClient();

      if (this.isOnline()) {
        let remoteRows: any[] | null = null;
        if (supabase) {
          try {
            const { data, error } = await supabase
              .from('offline_sync_conflicts')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(50);
            if (!error && Array.isArray(data)) {
              remoteRows = data;
            }
          } catch {}
        }

        if (!remoteRows && typeof fetch !== 'undefined') {
          try {
            const actor = this.getCurrentActorContext();
            if (actor.isAdmin) {
              const headers = await this.buildSyncApiHeaders(supabase);
              const res = await fetch('/api/content/offline_sync_conflicts', {
                headers,
                credentials: 'include',
              });
              if (res.ok) {
                const json = await res.json();
                if (Array.isArray(json?.data)) remoteRows = json.data;
              }
            }
          } catch {}
        }

        if (Array.isArray(remoteRows)) {
          for (const row of remoteRows) {
            const conflictId = `cnf-sb-${row.id}`;
            const mappedResolution: ConflictRecord['resolution'] =
              row.resolution_status === 'client_wins'
                ? 'use_local'
                : row.resolution_status === 'server_wins'
                ? 'use_remote'
                : row.resolution_status === 'merged'
                ? 'merged'
                : undefined;

            const existingIdx = localList.findIndex(
              (l) =>
                l.id === conflictId ||
                l.remoteRowId === String(row.id) ||
                (!l.resolution && !mappedResolution && row.record_id && l.recordId === String(row.record_id) && resolveCanonicalTable(l.table) === resolveCanonicalTable(row.table_name))
            );

            if (existingIdx === -1) {
              const item: ConflictRecord = {
                id: conflictId,
                table: row.table_name,
                recordId: String(row.record_id),
                recordTitle: `تعارض سجل في جدول ${row.table_name}`,
                localVersion: row.client_data,
                remoteVersion: row.server_data,
                localTimestamp: row.created_at || new Date().toISOString(),
                remoteTimestamp: row.created_at || new Date().toISOString(),
                remoteRowId: String(row.id),
                resolution: mappedResolution,
                resolvedAt: row.resolved_at,
              };
              localList.push(item);
              await localDb.conflicts.put(item).catch(() => {});
            } else {
              const existing = localList[existingIdx];
              let changed = false;
              if (!existing.remoteRowId && row.id) {
                existing.remoteRowId = String(row.id);
                changed = true;
              }
              if (!existing.resolution && mappedResolution) {
                existing.resolution = mappedResolution;
                existing.resolvedAt = row.resolved_at || existing.resolvedAt;
                changed = true;
              }
              if (changed) {
                await localDb.conflicts.put(existing).catch(() => {});
              }
            }
          }
        }
      }

      return localList.sort((a, b) =>
        String(b.localTimestamp || '').localeCompare(String(a.localTimestamp || ''))
      );
    } catch (err) {
      console.error('خطأ قراءة التعارضات من IndexedDB:', err);
      return [];
    }
  }

  public async saveConflict(conflict: ConflictRecord): Promise<ConflictRecord> {
    try {
      const canonicalTable = resolveCanonicalTable(conflict.table);
      const normalizedRecordId = String(conflict.recordId || conflict.id);
      const incomingLocalHash = computeRecordContentHash(conflict.localVersion || {});
      const incomingRemoteHash = computeRecordContentHash(conflict.remoteVersion || {});

      const existingForRecord = await localDb.conflicts
        .filter(
          (c) =>
            resolveCanonicalTable(c.table) === canonicalTable &&
            String(c.recordId) === normalizedRecordId
        )
        .toArray()
        .catch(() => [] as ConflictRecord[]);

      const existingUnresolved = existingForRecord.find((c) => !c.resolution);
      const existingIdentical = existingForRecord.find(
        (c) =>
          computeRecordContentHash(c.localVersion || {}) === incomingLocalHash &&
          computeRecordContentHash(c.remoteVersion || {}) === incomingRemoteHash
      );

      // إذا كان التعارض مطابقاً تماماً لتعارض مسجل مسبقاً (قيد الانتظار أو محلول بنفس البيانات) لا نكرر الإدراج
      if (existingIdentical && (!existingUnresolved || existingIdentical.id === existingUnresolved.id)) {
        return existingIdentical;
      }

      let payloadChanged = true;
      if (existingUnresolved) {
        const prevLocalHash = computeRecordContentHash(existingUnresolved.localVersion || {});
        const prevRemoteHash = computeRecordContentHash(existingUnresolved.remoteVersion || {});
        payloadChanged = prevLocalHash !== incomingLocalHash || prevRemoteHash !== incomingRemoteHash;
      }

      const targetConflict: ConflictRecord = existingUnresolved
        ? {
            ...existingUnresolved,
            localVersion: conflict.localVersion,
            remoteVersion: conflict.remoteVersion,
            localTimestamp: conflict.localTimestamp,
            remoteTimestamp: conflict.remoteTimestamp,
            reason: conflict.reason || existingUnresolved.reason,
          }
        : conflict;

      if (!existingUnresolved || payloadChanged || targetConflict.reason !== existingUnresolved.reason) {
        await localDb.conflicts.put(targetConflict);
        this.notifySyncListeners();
        this.broadcastChange('QUEUE_UPDATED');
      }

      if (this.isOnline()) {
        const supabase = getSupabaseClient();
        const conflictPayload = {
          table_name: canonicalTable,
          record_id: normalizedRecordId,
          client_data: targetConflict.localVersion || {},
          server_data: targetConflict.remoteVersion || {},
          resolution_status: 'pending',
          created_at: new Date().toISOString(),
        };

        let remoteRowId = targetConflict.remoteRowId;
        let skipRemoteInsert = false;

        if (supabase) {
          try {
            if (!remoteRowId) {
              const { data: existingRemoteRows } = await supabase
                .from('offline_sync_conflicts')
                .select('id, client_data, server_data, resolution_status')
                .eq('table_name', canonicalTable)
                .eq('record_id', normalizedRecordId)
                .order('created_at', { ascending: false })
                .limit(10);

              if (Array.isArray(existingRemoteRows) && existingRemoteRows.length > 0) {
                const pendingRemote = existingRemoteRows.find(
                  (r: any) => !r.resolution_status || r.resolution_status === 'pending'
                );
                const identicalRemote = existingRemoteRows.find(
                  (r: any) =>
                    computeRecordContentHash(r.client_data || {}) === incomingLocalHash &&
                    computeRecordContentHash(r.server_data || {}) === incomingRemoteHash
                );

                if (identicalRemote?.id) {
                  remoteRowId = String(identicalRemote.id);
                  skipRemoteInsert = true;
                } else if (pendingRemote?.id) {
                  remoteRowId = String(pendingRemote.id);
                  skipRemoteInsert = true;
                  await supabase
                    .from('offline_sync_conflicts')
                    .update({
                      client_data: conflictPayload.client_data,
                      server_data: conflictPayload.server_data,
                    })
                    .eq('id', pendingRemote.id);
                }
              }
            } else if (payloadChanged) {
              skipRemoteInsert = true;
              await supabase
                .from('offline_sync_conflicts')
                .update({
                  client_data: conflictPayload.client_data,
                  server_data: conflictPayload.server_data,
                })
                .eq('id', remoteRowId);
            } else {
              skipRemoteInsert = true;
            }

            if (!skipRemoteInsert && !remoteRowId) {
              const { data, error } = await supabase
                .from('offline_sync_conflicts')
                .insert(conflictPayload)
                .select('id')
                .maybeSingle();
              if (!error && data?.id) remoteRowId = String(data.id);
            }
          } catch {}
        }

        if (!remoteRowId && !skipRemoteInsert && typeof fetch !== 'undefined') {
          try {
            const headers = await this.buildSyncApiHeaders(supabase);
            const listRes = await fetch('/api/content/offline_sync_conflicts', {
              headers,
              credentials: 'include',
            });
            if (listRes.ok) {
              const listJson = await listRes.json().catch(() => null);
              const rows = Array.isArray(listJson?.data) ? listJson.data : [];
              const matchingRemote = rows.find(
                (r: any) =>
                  resolveCanonicalTable(String(r.table_name || '')) === canonicalTable &&
                  String(r.record_id || '') === normalizedRecordId &&
                  ((!r.resolution_status || r.resolution_status === 'pending') ||
                    (computeRecordContentHash(r.client_data || {}) === incomingLocalHash &&
                      computeRecordContentHash(r.server_data || {}) === incomingRemoteHash))
              );
              if (matchingRemote?.id) {
                remoteRowId = String(matchingRemote.id);
                skipRemoteInsert = true;
              }
            }

            if (!skipRemoteInsert && !remoteRowId) {
              const res = await fetch('/api/content/offline_sync_conflicts', {
                method: 'POST',
                headers,
                credentials: 'include',
                body: JSON.stringify(conflictPayload),
              });
              if (res.ok) {
                const json = await res.json().catch(() => null);
                if (json?.data?.id) remoteRowId = String(json.data.id);
              }
            }
          } catch {}
        }

        if (remoteRowId && targetConflict.remoteRowId !== remoteRowId) {
          targetConflict.remoteRowId = remoteRowId;
          await localDb.conflicts.put(targetConflict).catch(() => {});
        }
      }

      return targetConflict;
    } catch (err) {
      console.error('خطأ حفظ التعارض في IndexedDB:', err);
      return conflict;
    }
  }

  private async applyRemoteRecordLocally(table: string, remoteData: Record<string, any>): Promise<boolean> {
    if (!remoteData || typeof remoteData !== 'object') return false;
    const descriptor = getEntityDescriptor(table);
    const canonical = resolveCanonicalTable(table);
    const localKey = resolveLocalStoreKey(table);
    const nowIso = new Date().toISOString();

    try {
      // 1. الإعلانات
      if (canonical === 'advertisements' && remoteData.id) {
        await localDb.ads.put(remoteData as any).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem('al_ijtimaiah_ads');
          const list = raw ? JSON.parse(raw) : [];
          if (Array.isArray(list)) {
            const idx = list.findIndex((a: any) => a?.id === remoteData.id);
            if (idx >= 0) list[idx] = { ...list[idx], ...remoteData };
            else list.unshift(remoteData);
            window.localStorage.setItem('al_ijtimaiah_ads', JSON.stringify(list));
          }
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_ads_updated'));
        }
        return true;
      }

      // 2. المستأجرون والمنظمات (SaaS)
      if (canonical === 'organizations_tenants' && remoteData.id) {
        const theme = remoteData.theme_config && typeof remoteData.theme_config === 'object' ? remoteData.theme_config : {};
        const normalizedTenant: Record<string, any> = {
          ...remoteData,
          id: remoteData.id,
          domain: remoteData.domain ?? remoteData.custom_domain ?? null,
          custom_domain: remoteData.domain ?? remoteData.custom_domain ?? undefined,
          logo_url: remoteData.logo_url || theme.logo_url || '/logo-alijtimaiah.png',
          primary_color: remoteData.primary_color || theme.primary_color || '#0956e8',
          accent_color: remoteData.accent_color || theme.accent_color || '#c59b27',
          theme_config: theme,
          sync_status: 'synced',
        };
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem('al_ijtimaiah_tenants');
          const list = raw ? JSON.parse(raw) : [];
          if (Array.isArray(list)) {
            const idx = list.findIndex((t: any) => t?.id === normalizedTenant.id);
            if (idx >= 0) list[idx] = { ...list[idx], ...normalizedTenant };
            else list.push(normalizedTenant);
            window.localStorage.setItem('al_ijtimaiah_tenants', JSON.stringify(list));
            await localDb.collections.put({ name: 'tenants', data: list, updated_at: nowIso }).catch(() => {});
          }
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_tenants_updated'));
        }
        return true;
      }

      // 3. إعدادات المنصة
      if (canonical === 'site_settings') {
        await localDb.collections.put({
          name: 'settings',
          data: remoteData,
          updated_at: remoteData.updated_at || nowIso,
        }).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('al_ijtimaiah_db_settings', JSON.stringify(remoteData));
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_settings_updated', { detail: remoteData }));
        }
        return true;
      }

      // 4. مخازن المرحلة الأولى الأساسية (pages, categories, menus, media)
      if (descriptor?.localStorageKeys?.[0]?.startsWith('al_ijtimaiah_db_') && remoteData.id) {
        const storageKey = descriptor.localStorageKeys[0];
        const colName = descriptor.indexedDbCollectionName || canonical;
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem(storageKey);
          const list = raw ? JSON.parse(raw) : [];
          const nextList = Array.isArray(list) ? [...list] : [];
          const idx = nextList.findIndex((r: any) => r?.id === remoteData.id);
          if (idx >= 0) nextList[idx] = { ...nextList[idx], ...remoteData };
          else nextList.unshift(remoteData);
          window.localStorage.setItem(storageKey, JSON.stringify(nextList));
          await localDb.collections.put({ name: colName, data: nextList, updated_at: nowIso }).catch(() => {});
          if (descriptor.eventName) {
            window.dispatchEvent(new CustomEvent(descriptor.eventName));
          }
          return true;
        }
      }

      // 5. مخازن المرحلة الثانية والثالثة (p2_*)
      if (!remoteData.id) return false;
      const mappedItem =
        localKey === 'smart_reports' && remoteData.data_snapshot
          ? dbReportRowToSmartReport(remoteData)
          : localKey === 'transparency_items' && remoteData.data_snapshot
          ? dbReportRowToTransparencyItem(remoteData)
          : localKey === 'impact_makers'
          ? mapDbImpactMakerRow(remoteData)
          : remoteData;

      if (typeof window !== 'undefined' && window.localStorage) {
        const storageKey = `al_ijtimaiah_p2_${localKey}`;
        const raw = window.localStorage.getItem(storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        const list = Array.isArray(parsed) ? [...parsed] : [];
        const idx = list.findIndex((r: any) => r?.id === mappedItem.id);
        if (idx >= 0) {
          list[idx] = { ...list[idx], ...mappedItem };
        } else {
          list.unshift(mappedItem);
        }
        window.localStorage.setItem(storageKey, JSON.stringify(list));
        await localDb.collections.put({
          name: `p2_${localKey}`,
          data: list,
          updated_at: nowIso,
        });
        window.dispatchEvent(
          new CustomEvent('al_ijtimaiah_p2_cache_sync', { detail: { table: localKey, data: list } })
        );
        window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: localKey } }));
        return true;
      }
      return false;
    } catch (err) {
      console.warn('تنبيه أثناء تطبيق النسخة السحابية محلياً:', err);
      return false;
    }
  }

  public async resolveConflict(
    conflictId: string,
    decision: 'use_local' | 'use_remote' | 'merged',
    mergedData?: any
  ): Promise<{ success: boolean; syncedToCloud: boolean; error?: string }> {
    try {
      const conflict = await localDb.conflicts.get(conflictId);
      if (!conflict) {
        return { success: false, syncedToCloud: false, error: 'سجل التعارض غير موجود محلياً' };
      }

      if (decision === 'merged') {
        if (!mergedData || typeof mergedData !== 'object' || Object.keys(mergedData).length === 0) {
          return {
            success: false,
            syncedToCloud: false,
            error: 'يجب تحديد بيانات الدمج قبل اعتماد قرار الدمج.',
          };
        }
      }

      const actor = this.getCurrentActorContext();
      const nowIso = new Date().toISOString();
      const normalizedTable = resolveLocalStoreKey(conflict.table);
      let syncedToCloud = false;
      let syncError: string | undefined;

      // تسوية عناصر الطابور المعلقة لنفس السجل
      const relatedQueueItems = await localDb.sync_queue
        .filter(
          (item) =>
            resolveLocalStoreKey(item.table) === normalizedTable &&
            (item.record_id === conflict.recordId || String(item.data?.id || '') === conflict.recordId)
        )
        .toArray()
        .catch(() => []);

      if (decision === 'use_remote') {
        const remoteDeleted =
          !conflict.remoteVersion ||
          Boolean(conflict.remoteVersion?.deleted) ||
          Boolean(conflict.remoteVersion?.deleted_at);
        if (remoteDeleted) {
          await this.removeLocalRecord(conflict.table, conflict.recordId);
        } else if (conflict.remoteVersion && typeof conflict.remoteVersion === 'object') {
          await this.applyRemoteRecordLocally(conflict.table, conflict.remoteVersion);
        }
        // إزالة أو إغلاق أي تعديل محلي متضارب في الطابور لمنع الكتابة فوق النسخة المركزية المختارة
        for (const qItem of relatedQueueItems) {
          if (qItem.syncStatus !== 'synced') {
            await localDb.sync_queue.delete(qItem.id).catch(() => {});
          }
        }
        syncedToCloud = true;
      } else {
        const winningRecord =
          decision === 'merged'
            ? {
                ...(conflict.remoteVersion && typeof conflict.remoteVersion === 'object' ? conflict.remoteVersion : {}),
                ...(conflict.localVersion && typeof conflict.localVersion === 'object' ? conflict.localVersion : {}),
                ...mergedData,
                id: conflict.recordId || mergedData?.id || conflict.localVersion?.id,
                ...(hasUpdatedAtColumn(conflict.table) ? { updated_at: nowIso } : {}),
              }
            : {
                ...(conflict.localVersion && typeof conflict.localVersion === 'object' ? conflict.localVersion : {}),
                id: conflict.recordId || conflict.localVersion?.id,
                ...(hasUpdatedAtColumn(conflict.table) ? { updated_at: nowIso } : {}),
              };

        await this.applyRemoteRecordLocally(conflict.table, winningRecord);

        // حذف التعديل المتضارب القديم إن وُجد وإدراج العملية المعتمدة أو دفعها مباشرة
        for (const qItem of relatedQueueItems) {
          if (qItem.syncStatus !== 'synced') {
            await localDb.sync_queue.delete(qItem.id).catch(() => {});
          }
        }

        const pushRes = await this.pushSingleRecordToCloud(conflict.table, 'update', winningRecord, {
          skipConflictPrecheck: true,
        });
        syncedToCloud = pushRes.synced;
        syncError = pushRes.error;

        if (!syncedToCloud) {
          await this.queueOfflineAction(conflict.table, 'update', winningRecord);
        }
      }

      conflict.resolution = decision;
      conflict.resolvedBy = actor.displayName;
      conflict.resolvedAt = nowIso;
      await localDb.conflicts.put(conflict);

      // تحديث سجل التعارض في offline_sync_conflicts في Supabase أو الخادم
      if (this.isOnline()) {
        const supabase = getSupabaseClient();
        const statusMap: Record<string, string> = {
          use_local: 'client_wins',
          use_remote: 'server_wins',
          merged: 'merged',
        };
        const updateFields: Record<string, any> = {
          resolution_status: statusMap[decision] || 'client_wins',
          resolved_at: conflict.resolvedAt,
        };
        if (actor.userId) {
          updateFields.resolved_by = actor.userId;
        }

        const remoteId =
          conflict.remoteRowId || (conflictId.startsWith('cnf-sb-') ? conflictId.slice('cnf-sb-'.length) : undefined);

        let remoteConflictUpdated = false;
        if (supabase) {
          try {
            const query = remoteId
              ? supabase.from('offline_sync_conflicts').update(updateFields).eq('id', remoteId).select('id')
              : supabase
                  .from('offline_sync_conflicts')
                  .update(updateFields)
                  .eq('record_id', conflict.recordId)
                  .select('id');
            const { data, error } = await query;
            if (!error && Array.isArray(data) && data.length > 0) {
              remoteConflictUpdated = true;
            }
          } catch {}
        }

        if (!remoteConflictUpdated && remoteId && isValidUuidString(remoteId) && typeof fetch !== 'undefined') {
          try {
            const headers = await this.buildSyncApiHeaders(supabase);
            const res = await fetch(`/api/content/offline_sync_conflicts/${encodeURIComponent(remoteId)}`, {
              method: 'PATCH',
              headers,
              credentials: 'include',
              body: JSON.stringify(updateFields),
            });
            if (res.ok) remoteConflictUpdated = true;
          } catch {}
        }
      }

      this.notifySyncListeners();
      this.broadcastChange('QUEUE_UPDATED');

      return {
        success: true,
        syncedToCloud,
        ...(syncError ? { error: syncError } : {}),
      };
    } catch (err: any) {
      console.error('خطأ حل التعارض في IndexedDB:', err);
      return {
        success: false,
        syncedToCloud: false,
        error: err?.message || 'تعذر تنفيذ قرار حل التعارض',
      };
    }
  }

  private isAuthOrPermissionError(err: any, status?: number): boolean {
    if (status === 401 || status === 403) return true;
    const code = String(err?.code || '').trim();
    if (code === '42501' || code === 'PGRST301' || code === 'PGRST302') return true;
    const msg = String(err?.message || err || '').toLowerCase();
    return (
      msg.includes('http 401') ||
      msg.includes('http 403') ||
      msg.includes('unauthorized') ||
      msg.includes('forbidden') ||
      msg.includes('row-level security') ||
      msg.includes('permission denied') ||
      msg.includes('jwt') ||
      msg.includes('المصادقة') ||
      msg.includes('صلاحية') ||
      msg.includes('تسجيل الدخول')
    );
  }

  private sanitizeQueuedPayload(
    rawTableName: string,
    canonicalTable: string,
    action: 'insert' | 'update' | 'delete',
    rawData: any,
    nowIso: string
  ): { valid: boolean; payload?: Record<string, any>; error?: string; errorCode?: string } {
    let dataToSync: Record<string, any> = rawData && typeof rawData === 'object' ? { ...rawData } : {};

    if (action === 'delete') {
      if (!hasUpdatedAtColumn(canonicalTable)) delete dataToSync.updated_at;
      if (!hasCreatedAtColumn(canonicalTable)) delete dataToSync.created_at;
      return { valid: true, payload: dataToSync };
    }

    if (rawTableName === 'smart_reports') {
      dataToSync = smartReportToDbReportRow(dataToSync, nowIso, action === 'update');
    } else if (rawTableName === 'transparency_items') {
      dataToSync = transparencyItemToDbReportRow(dataToSync, nowIso, action === 'update');
    } else if (canonicalTable === 'event_registrations') {
      const rawRegStatus = String(dataToSync.status || 'confirmed').trim();
      const normalizedRegStatus =
        rawRegStatus === 'registered' || rawRegStatus === 'approved'
          ? 'confirmed'
          : ['confirmed', 'attended', 'cancelled'].includes(rawRegStatus)
            ? rawRegStatus
            : 'confirmed';
      dataToSync = {
        id: dataToSync.id,
        event_id: dataToSync.event_id,
        attendee_name: dataToSync.attendee_name,
        phone: dataToSync.phone ?? dataToSync.attendee_phone ?? null,
        email: dataToSync.email ?? dataToSync.attendee_email ?? null,
        status: normalizedRegStatus,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    } else if (canonicalTable === 'volunteer_hours') {
      const hrs = Number(dataToSync.hours_logged);
      dataToSync = {
        ...(isValidUuidString(dataToSync.id) ? { id: dataToSync.id } : {}),
        volunteer_id: isValidUuidString(dataToSync.volunteer_id) ? dataToSync.volunteer_id : null,
        opportunity_id: isValidUuidString(dataToSync.opportunity_id) ? dataToSync.opportunity_id : null,
        hours_logged: Number.isFinite(hrs) && hrs > 0 ? hrs : 1,
        verified_by: isValidUuidString(dataToSync.verified_by) ? dataToSync.verified_by : null,
        verified_at: dataToSync.verified_at || nowIso,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    } else if (canonicalTable === 'events') {
      const validTypes = ['symposium', 'workshop', 'field_activity', 'training', 'forum'];
      const validStatuses = ['upcoming', 'ongoing', 'completed', 'cancelled'];
      const rawDate = typeof dataToSync.date === 'string' ? dataToSync.date.trim().slice(0, 10) : '';
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().split('T')[0];
      const cleanImg = dataToSync.image_url === '/logo-reform.svg' ? null : (dataToSync.image_url || dataToSync.cover_image || null);
      dataToSync = {
        id: dataToSync.id,
        title: String(dataToSync.title || 'فعالية مجتمعية').trim(),
        description: dataToSync.description ?? dataToSync.objective ?? '',
        objective: dataToSync.objective ?? dataToSync.description ?? '',
        date: validDate,
        time: dataToSync.time || '10:00 صباحاً',
        location: String(dataToSync.location || 'المقر الاجتماعي الرئيسي').trim() || 'المقر الاجتماعي الرئيسي',
        type: validTypes.includes(dataToSync.type) ? dataToSync.type : 'symposium',
        seats_limit: Math.max(0, Number(dataToSync.seats_limit ?? 100) || 100),
        registered_seats: Math.max(0, Number(dataToSync.registered_seats ?? 0) || 0),
        cover_image: cleanImg,
        image_url: cleanImg,
        status: validStatuses.includes(dataToSync.status) ? dataToSync.status : 'upcoming',
        is_published: dataToSync.is_published !== false,
        attendees_count: Math.max(0, Number(dataToSync.attendees_count ?? 0) || 0),
        updated_at: dataToSync.updated_at || nowIso,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    } else if (canonicalTable === 'news_ticker') {
      if (dataToSync.start_date === '') dataToSync.start_date = null;
      if (dataToSync.end_date === '') dataToSync.end_date = null;
      if (dataToSync.expires_at === '') dataToSync.expires_at = null;
    } else if (canonicalTable === 'awareness_articles') {
      dataToSync = sanitizeAwarenessArticlePayload(dataToSync);
    } else if (canonicalTable === 'advertisements') {
      if (!isValidUuidString(dataToSync.id)) {
        return {
          valid: false,
          errorCode: 'INVALID_UUID',
          error: 'معرف الإعلان لا يطابق UUID المطلوب في قاعدة البيانات',
        };
      }
      const validAdTypes = new Set(['awareness', 'partnership', 'campaign_sponsor', 'service']);
      const validFormats = new Set(['image', 'video', 'html_sandbox']);
      const validPlacements = new Set([
        'top_header',
        'ticker',
        'in_feed_projects',
        'between_sections',
        'sponsored_market',
        'floating_widget',
        'interstitial_video',
        'inline_content',
        'bottom_footer',
      ]);
      const todayStr = new Date().toISOString().split('T')[0];
      const defaultEndStr = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
      const rawStart = typeof dataToSync.start_date === 'string' ? dataToSync.start_date.trim().slice(0, 10) : '';
      const rawEnd = typeof dataToSync.end_date === 'string' ? dataToSync.end_date.trim().slice(0, 10) : '';
      const validStart = /^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? rawStart : todayStr;
      let validEnd = /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) ? rawEnd : defaultEndStr;
      if (validEnd < validStart) validEnd = validStart;

      dataToSync = {
        id: dataToSync.id,
        title: String(dataToSync.title || 'إعلان مجتمعي').trim() || 'إعلان مجتمعي',
        placement: validPlacements.has(dataToSync.placement) ? dataToSync.placement : 'top_header',
        type: validFormats.has(dataToSync.type) ? dataToSync.type : 'image',
        ad_type: validAdTypes.has(dataToSync.ad_type) ? dataToSync.ad_type : 'awareness',
        image_url: dataToSync.image_url ? String(dataToSync.image_url).trim() : null,
        video_url: dataToSync.video_url ? String(dataToSync.video_url).trim() : null,
        target_url: dataToSync.target_url ? String(dataToSync.target_url).trim() : null,
        sandbox_html: dataToSync.sandbox_html ? String(dataToSync.sandbox_html) : null,
        advertiser_name: dataToSync.advertiser_name ? String(dataToSync.advertiser_name).trim() : null,
        advertiser_phone: dataToSync.advertiser_phone ? String(dataToSync.advertiser_phone).trim() : null,
        start_date: validStart,
        end_date: validEnd,
        skip_seconds: Math.max(0, Math.min(60, Math.round(Number(dataToSync.skip_seconds ?? 5) || 0))),
        priority: Math.max(1, Math.min(10, Math.round(Number(dataToSync.priority ?? 5) || 5))),
        frequency_cap_per_user: Math.max(1, Math.min(100, Math.round(Number(dataToSync.frequency_cap_per_user ?? 3) || 3))),
        impressions_count: Math.max(0, Math.round(Number(dataToSync.impressions_count ?? 0) || 0)),
        clicks_count: Math.max(0, Math.round(Number(dataToSync.clicks_count ?? 0) || 0)),
        total_view_duration_seconds: Math.max(0, Math.round(Number(dataToSync.total_view_duration_seconds ?? 0) || 0)),
        is_active: dataToSync.is_active !== false,
        deleted_at: dataToSync.deleted_at || null,
        updated_at: dataToSync.updated_at || nowIso,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    } else if (canonicalTable === 'partners') {
      if (!isValidUuidString(dataToSync.id)) {
        return {
          valid: false,
          errorCode: 'INVALID_UUID',
          error: 'معرف الشريك لا يطابق UUID المطلوب في قاعدة البيانات',
        };
      }
      const partnerCatMap: Record<string, string> = {
        organization: 'international',
        institution: 'charity',
        university: 'academic',
        company: 'private_sector',
        initiative: 'charity',
        supporting_body: 'governmental',
        governmental: 'governmental',
        private_sector: 'private_sector',
        charity: 'charity',
        academic: 'academic',
        international: 'international',
      };
      const isVisible =
        dataToSync.is_visible !== undefined
          ? dataToSync.is_visible !== false
          : dataToSync.is_active !== false;
      const isActive = dataToSync.is_active !== false && isVisible;
      const existingMeta =
        typeof dataToSync.partnership_type === 'string' && dataToSync.partnership_type.trim().startsWith('{')
          ? dataToSync.partnership_type
          : JSON.stringify({
              type: dataToSync.type || 'institution',
              agreement_title: dataToSync.agreement_title || 'مذكرة تفاهم وتعاون استراتيجي',
              cooperation_field: dataToSync.cooperation_field || 'التنمية الاجتماعية والرعاية الأسرية',
              start_date: dataToSync.start_date || '',
              end_date: dataToSync.end_date || '',
              responsible_person: dataToSync.responsible_person || dataToSync.contact_person || '',
              outcome_summary: dataToSync.outcome_summary || '',
              contact_email: dataToSync.contact_email || '',
              contact_phone: dataToSync.contact_phone || '',
              joint_projects: Array.isArray(dataToSync.joint_projects) ? dataToSync.joint_projects : [],
              is_visible: isVisible,
            });

      dataToSync = {
        id: dataToSync.id,
        name: (String(dataToSync.name || 'شريك استراتيجي').trim() || 'شريك استراتيجي').slice(0, 255),
        logo_url: dataToSync.logo_url ? String(dataToSync.logo_url).trim() : '/logo-reform.svg',
        category: (partnerCatMap[String(dataToSync.category || dataToSync.type || 'charity')] || 'charity').slice(0, 50),
        partnership_type: existingMeta,
        contact_person: String(dataToSync.contact_person ?? dataToSync.responsible_person ?? '').trim().slice(0, 150),
        contact_email: dataToSync.contact_email ? String(dataToSync.contact_email).trim().slice(0, 150) : null,
        contact_phone: dataToSync.contact_phone ? String(dataToSync.contact_phone).trim().slice(0, 50) : null,
        is_active: isActive,
        is_visible: isVisible,
        updated_at: dataToSync.updated_at || nowIso,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    } else if (canonicalTable === 'productive_families') {
      if (!isValidUuidString(dataToSync.id)) {
        return {
          valid: false,
          errorCode: 'INVALID_UUID',
          error: 'معرف الأسرة المنتجة لا يطابق UUID المطلوب',
        };
      }
      const validTracks = new Set(['culinary', 'crafts', 'textiles', 'services', 'agriculture']);
      const validTrain = new Set(['enrolled', 'in_training', 'certified', 'graduated', 'advanced', 'under_review', 'suspended']);
      const validStatuses = new Set(['active', 'under_review', 'graduated', 'suspended']);
      const displayName = (String(dataToSync.brand_name ?? dataToSync.manager_name ?? dataToSync.representative_name ?? 'أسرة منتجة').trim() || 'أسرة منتجة').slice(0, 200);
      const trainStatus = validTrain.has(String(dataToSync.training_status || '')) ? String(dataToSync.training_status) : 'enrolled';
      const resolvedStatus = validStatuses.has(String(dataToSync.status || ''))
        ? String(dataToSync.status)
        : dataToSync.is_active === false || trainStatus === 'suspended'
        ? 'suspended'
        : trainStatus === 'under_review'
        ? 'under_review'
        : trainStatus === 'graduated'
        ? 'graduated'
        : 'active';

      dataToSync = {
        id: dataToSync.id,
        family_code: (String(dataToSync.family_code || `FAM-${Date.now().toString().slice(-6)}`).trim()).slice(0, 50),
        brand_name: displayName,
        manager_name: (String(dataToSync.manager_name ?? displayName).trim() || displayName).slice(0, 200),
        phone: String(dataToSync.phone ?? '').trim().slice(0, 50),
        city: (String(dataToSync.city ?? dataToSync.location ?? 'أمانة العاصمة (صنعاء)').trim() || 'أمانة العاصمة (صنعاء)').slice(0, 100),
        category: (String(dataToSync.category ?? dataToSync.specialty ?? 'حرف يدوية وخياطة').trim() || 'حرف يدوية وخياطة').slice(0, 100),
        support_track: validTracks.has(String(dataToSync.support_track || '')) ? String(dataToSync.support_track) : 'crafts',
        training_status: trainStatus,
        status: resolvedStatus,
        avatar_url: dataToSync.avatar_url ? String(dataToSync.avatar_url).trim() : '',
        updated_at: dataToSync.updated_at || nowIso,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    } else if (canonicalTable === 'menus') {
      const { items: _strippedItems, ...menuColsOnly } = dataToSync;
      dataToSync = menuColsOnly;
    } else if (canonicalTable === 'products') {
      if (!isValidUuidString(dataToSync.id) || !isValidUuidString(dataToSync.family_id)) {
        return {
          valid: false,
          errorCode: 'INVALID_UUID',
          error: 'معرف المنتج أو الأسرة لا يطابق UUID المطلوب',
        };
      }
      const imgs = Array.isArray(dataToSync.images)
        ? dataToSync.images
        : dataToSync.image_url && dataToSync.image_url !== '/logo-reform.svg'
        ? [String(dataToSync.image_url).trim()]
        : [];
      dataToSync = {
        id: dataToSync.id,
        family_id: dataToSync.family_id,
        name: (String(dataToSync.name || 'منتج').trim() || 'منتج').slice(0, 255),
        description: String(dataToSync.description ?? '').trim(),
        category: (String(dataToSync.category || 'أغذية وحلويات').trim() || 'أغذية وحلويات').slice(0, 100),
        ...(isValidUuidString(dataToSync.category_id) ? { category_id: dataToSync.category_id } : {}),
        price: Math.max(0, Number(dataToSync.price ?? 0) || 0),
        currency: (String(dataToSync.currency || 'SAR').trim() || 'SAR').slice(0, 50),
        show_price: dataToSync.show_price !== false,
        show_stock: dataToSync.show_stock !== false,
        show_social_share: dataToSync.show_social_share !== false,
        ...(Number.isFinite(Number(dataToSync.share_id)) ? { share_id: Math.round(Number(dataToSync.share_id)) } : {}),
        stock_quantity: Math.max(0, Math.round(Number(dataToSync.stock_quantity ?? dataToSync.stock ?? 0) || 0)),
        images: imgs,
        is_available: dataToSync.is_available !== false,
        updated_at: dataToSync.updated_at || nowIso,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    } else if (canonicalTable === 'organizations_tenants') {
      if (!isValidUuidString(dataToSync.id)) {
        return {
          valid: false,
          errorCode: 'INVALID_UUID',
          error: 'معرف المنظمة محلي غير UUID؛ يتطلب ترحيلاً أولاً إلى معرف سحابي UUID للمزامنة.',
        };
      }
      const validPlans = new Set(['foundation', 'institutional', 'federation']);
      const existingTheme =
        dataToSync.theme_config && typeof dataToSync.theme_config === 'object' ? dataToSync.theme_config : {};
      const rawSlug = String(dataToSync.slug || `org-${Date.now().toString().slice(-6)}`).trim().toLowerCase();
      dataToSync = {
        id: dataToSync.id,
        name: (String(dataToSync.name || 'منظمة شريكة').trim() || 'منظمة شريكة').slice(0, 255),
        slug: (rawSlug.replace(/[^a-z0-9-_]/g, '-') || `org-${Date.now()}`).slice(0, 120),
        domain: dataToSync.domain !== undefined ? (dataToSync.domain ? String(dataToSync.domain).trim().slice(0, 255) : null) : (dataToSync.custom_domain ? String(dataToSync.custom_domain).trim().slice(0, 255) : null),
        plan: validPlans.has(String(dataToSync.plan || '')) ? String(dataToSync.plan) : 'institutional',
        is_active: dataToSync.is_active !== false,
        theme_config: {
          ...existingTheme,
          logo_url: String(dataToSync.logo_url ?? existingTheme.logo_url ?? '/logo-alijtimaiah.png').trim() || '/logo-alijtimaiah.png',
          primary_color: String(dataToSync.primary_color ?? existingTheme.primary_color ?? '#0956e8').trim() || '#0956e8',
          accent_color: String(dataToSync.accent_color ?? existingTheme.accent_color ?? '#c59b27').trim() || '#c59b27',
        },
        contact_email: dataToSync.contact_email ? String(dataToSync.contact_email).trim().slice(0, 200) : null,
        contact_phone: dataToSync.contact_phone ? String(dataToSync.contact_phone).trim().slice(0, 60) : null,
        updated_at: dataToSync.updated_at || nowIso,
        ...(dataToSync.created_at ? { created_at: dataToSync.created_at } : {}),
      };
    }

    if (!hasUpdatedAtColumn(canonicalTable) && 'updated_at' in dataToSync) {
      delete dataToSync.updated_at;
    }
    if (!hasCreatedAtColumn(canonicalTable) && 'created_at' in dataToSync) {
      delete dataToSync.created_at;
    }

    return { valid: true, payload: dataToSync };
  }

  public async pushSingleRecordToCloud(
    rawTableName: string,
    action: 'insert' | 'update' | 'delete',
    rawData: any,
    options?: {
      itemTimestamp?: number;
      clientItemId?: string;
      skipConflictPrecheck?: boolean;
      baseUpdatedAt?: string;
      baseHash?: string;
    }
  ): Promise<{
    synced: boolean;
    conflictCreated?: boolean;
    conflictId?: string;
    error?: string;
    errorCode?: string;
    status?: number;
  }> {
    if (!this.isOnline()) {
      return { synced: false, errorCode: 'OFFLINE', error: 'الجهاز غير متصل بالإنترنت' };
    }

    const canonicalTable = resolveCanonicalTable(rawTableName);
    const descriptor = getEntityDescriptor(rawTableName);
    if (descriptor?.isReadOnlyView) {
      return { synced: false, errorCode: 'READ_ONLY_VIEW', error: `الجدول ${canonicalTable} للقراءة فقط` };
    }

    const nowIso = new Date().toISOString();
    const sanitized = this.sanitizeQueuedPayload(rawTableName, canonicalTable, action, rawData, nowIso);
    if (!sanitized.valid || !sanitized.payload) {
      return {
        synced: false,
        errorCode: sanitized.errorCode || 'VALIDATION_ERROR',
        error: sanitized.error || 'بيانات غير صالحة للمزامنة',
      };
    }

    const dataToSync = sanitized.payload;
    const isComposite = isCompositePkTable(canonicalTable);
    const compositeFilter = isComposite ? parseCompositeKeyFilter(canonicalTable, rawData || dataToSync) : null;
    const compositeIdString = isComposite
      ? getPrimaryKeyColumns(canonicalTable).map((col) => dataToSync[col] ?? rawData?.[col]).filter(Boolean).join(':')
      : '';
    const targetId = String(
      compositeIdString ||
        rawData?.id ||
        dataToSync.id ||
        (canonicalTable === 'site_settings' ? rawData?.key || 'platform_identity' : '')
    );
    const apiTable = rawTableName === 'smart_reports' || rawTableName === 'transparency_items' ? rawTableName : canonicalTable;
    const canUseApiFallback =
      CANONICAL_SYNCABLE_TABLES.has(canonicalTable) ||
      rawTableName === 'smart_reports' ||
      rawTableName === 'transparency_items';

    const supabase = getSupabaseClient();

    const pushViaApi = async (method: 'POST' | 'PUT' | 'DELETE', id?: string, bodyPayload?: any) => {
      if (typeof fetch === 'undefined') {
        const e: any = new Error('واجهة fetch غير متاحة في هذه البيئة');
        e.status = 500;
        throw e;
      }
      const headers = await this.buildSyncApiHeaders(supabase);
      const targetUrl =
        method === 'POST'
          ? `/api/content/${encodeURIComponent(apiTable)}`
          : `/api/content/${encodeURIComponent(apiTable)}/${encodeURIComponent(id || '')}`;
      const apiRes = await fetch(targetUrl, {
        method,
        headers,
        credentials: 'include',
        ...(method === 'DELETE' ? {} : { body: JSON.stringify(bodyPayload) }),
      });
      if (!apiRes.ok) {
        const json = await apiRes.json().catch(() => ({}));
        const err: any = new Error(json?.error || `HTTP ${apiRes.status}`);
        err.status = apiRes.status;
        if (json?.code) err.code = json.code;
        throw err;
      }
    };

    const upsertWithSchemaFallbacks = async (payloadToWrite: Record<string, any>) => {
      const execUpsert = async (row: Record<string, any>) => {
        if (isComposite) {
          return await supabase!
            .from(canonicalTable)
            .upsert(row, { onConflict: COMPOSITE_PK_TABLES[canonicalTable].join(',') });
        }
        return await supabase!.from(canonicalTable).upsert(row);
      };

      let { error } = await execUpsert(payloadToWrite);
      if (
        error &&
        /(is_visible|avatar_url|category_id|file_name|page_count|uploaded_by|access_level|notes|cooperation_areas|initiatives_involved|last_contact_date|event_type|organizer_name|image_url|conditions|required_gender|male_count|female_count|nationality_requirement|custom_nationality|points_reward|is_open|user_id|applicant_gender|applicant_nationality|applicant_city|PGRST204|column)/i.test(
          error.message || ''
        )
      ) {
        const clone = { ...payloadToWrite };
        if (canonicalTable === 'partners') delete clone.is_visible;
        if (canonicalTable === 'productive_families') delete clone.avatar_url;
        if (canonicalTable === 'products') delete clone.category_id;
        if (canonicalTable === 'knowledge_documents') {
          delete clone.file_name;
          delete clone.page_count;
          delete clone.uploaded_by;
          delete clone.access_level;
        }
        if (canonicalTable === 'community_entities') {
          delete clone.notes;
          delete clone.cooperation_areas;
          delete clone.initiatives_involved;
          delete clone.last_contact_date;
        }
        if (canonicalTable === 'volunteer_opportunities') {
          delete clone.event_type;
          delete clone.organizer_name;
          delete clone.image_url;
          delete clone.conditions;
          delete clone.required_gender;
          delete clone.male_count;
          delete clone.female_count;
          delete clone.nationality_requirement;
          delete clone.custom_nationality;
          delete clone.points_reward;
          delete clone.is_open;
        }
        if (canonicalTable === 'volunteer_applications') {
          delete clone.user_id;
          delete clone.applicant_gender;
          delete clone.applicant_nationality;
          delete clone.applicant_city;
        }
        const retry = await execUpsert(clone);
        error = retry.error;
      }
      if (
        error &&
        canonicalTable === 'productive_families' &&
        /productive_families_family_code_key|duplicate key/i.test(error.message || '')
      ) {
        const clone = { ...payloadToWrite, family_code: `FAM-${Date.now().toString().slice(-6)}` };
        const retry = await execUpsert(clone);
        error = retry.error;
      }
      return error;
    };

    try {
      if (supabase) {
        if (!isComposite && isUuidPkTable(canonicalTable) && targetId && !isValidUuidString(targetId) && action !== 'insert') {
          return {
            synced: false,
            errorCode: 'INVALID_UUID',
            error: `معرف السجل (${targetId}) لا يطابق نوع UUID في جدول ${canonicalTable}`,
          };
        }

        if (action === 'insert') {
          const error = await upsertWithSchemaFallbacks(dataToSync);
          if (error && canUseApiFallback) {
            await pushViaApi('POST', undefined, rawTableName === 'smart_reports' || rawTableName === 'transparency_items' ? rawData : dataToSync);
          } else if (error) {
            throw error;
          }
        } else if (action === 'update') {
          if (
            !options?.skipConflictPrecheck &&
            canonicalTable !== 'site_settings' &&
            (isComposite ? Boolean(compositeFilter) : !isUuidPkTable(canonicalTable) || isValidUuidString(targetId))
          ) {
            try {
              let remoteRecord: Record<string, any> | null = null;
              let remoteCheckSucceeded = false;

              if (isComposite && compositeFilter) {
                const { data: compRow, error: compErr } = await supabase
                  .from(canonicalTable)
                  .select('*')
                  .match(compositeFilter)
                  .maybeSingle();
                if (!compErr) {
                  remoteCheckSucceeded = true;
                  remoteRecord = compRow || null;
                }
              } else {
                const { data: stdRow, error: stdErr } = await supabase
                  .from(canonicalTable)
                  .select('*')
                  .eq('id', targetId)
                  .maybeSingle();
                if (!stdErr) {
                  remoteCheckSucceeded = true;
                  remoteRecord = stdRow || null;
                }
              }

              if (!remoteCheckSucceeded && canUseApiFallback && typeof fetch !== 'undefined') {
                try {
                  const headers = await this.buildSyncApiHeaders(supabase);
                  const res = await fetch(`/api/content/${encodeURIComponent(apiTable)}?include_deleted=true`, {
                    headers,
                    credentials: 'include',
                  });
                  if (res.ok) {
                    const json = await res.json();
                    if (Array.isArray(json?.data)) {
                      remoteCheckSucceeded = true;
                      remoteRecord =
                        json.data.find((r: any) =>
                          isComposite && compositeFilter
                            ? Object.entries(compositeFilter).every(([k, v]) => String(r?.[k]) === String(v))
                            : String(r?.id) === targetId
                        ) || null;
                    }
                  }
                } catch {}
              }

              if (remoteCheckSucceeded) {
                const resolutionClass = classifyConflictResolution({
                  table: canonicalTable,
                  action: 'update',
                  baseUpdatedAt: options?.baseUpdatedAt,
                  baseHash: options?.baseHash,
                  itemTimestamp: options?.itemTimestamp,
                  localData: rawData,
                  remoteRecord,
                });

                if (resolutionClass.autoResolution === 'server_wins') {
                  await this.removeLocalRecord(rawTableName, targetId);
                  await this.markRecordConflictsServerWins(rawTableName, targetId, supabase);
                  return { synced: true };
                }

                if (resolutionClass.detection.hasConflict) {
                  const savedConflict = await this.saveConflict({
                    id: `cnf-${Date.now()}-${options?.clientItemId || targetId}`,
                    table: rawTableName,
                    recordId: targetId,
                    recordTitle: dataToSync.title || dataToSync.name || `سجل في ${canonicalTable}`,
                    localVersion: rawData,
                    remoteVersion: remoteRecord || { deleted: true, id: targetId },
                    localTimestamp: new Date(options?.itemTimestamp || Date.now()).toISOString(),
                    remoteTimestamp: remoteRecord?.updated_at || remoteRecord?.deleted_at || new Date().toISOString(),
                    reason: resolutionClass.detection.reason,
                  });
                  return {
                    synced: false,
                    conflictCreated: true,
                    conflictId: savedConflict.id,
                    errorCode: 'VERSION_CONFLICT',
                    error: resolutionClass.detection.reason || 'يوجد تعديل أحدث في الخادم يتطلب مراجعة أو دمج',
                  };
                }
              }
            } catch {
              // Ignore network pre-check failure and continue push
            }
          }

          if (canonicalTable === 'site_settings') {
            const cleanPayload: any = {
              key: dataToSync.key || 'platform_identity',
              value: dataToSync.value || {},
              category: dataToSync.category || 'identity',
              description: dataToSync.description || 'الهوية الرسمية وإعدادات المنصة',
              updated_at: dataToSync.updated_at || nowIso,
            };
            if (targetId && isValidUuidString(targetId)) {
              cleanPayload.id = targetId;
            }
            const { error } = await supabase.from('site_settings').upsert(cleanPayload, { onConflict: 'key' });
            if (error && canUseApiFallback) {
              await pushViaApi('POST', undefined, cleanPayload);
            } else if (error) {
              throw error;
            }
          } else {
            const error = await upsertWithSchemaFallbacks(dataToSync);
            if (error && canUseApiFallback) {
              await pushViaApi(
                'PUT',
                targetId,
                rawTableName === 'smart_reports' || rawTableName === 'transparency_items' ? rawData : dataToSync
              );
            } else if (error) {
              throw error;
            }
          }
        } else if (action === 'delete') {
          if (isComposite && compositeFilter) {
            const { error } = await supabase.from(canonicalTable).delete().match(compositeFilter);
            if (error && canUseApiFallback) {
              await pushViaApi('DELETE', targetId);
            } else if (error) {
              throw error;
            }
          } else if (hasSoftDeleteColumn(canonicalTable)) {
            const softDeletePayload: Record<string, any> = {
              deleted_at: rawData?.deleted_at || nowIso,
            };
            if (canonicalTable === 'advertisements') softDeletePayload.is_active = false;
            const { error } = await supabase.from(canonicalTable).update(softDeletePayload).eq('id', targetId);
            if (error) {
              const { error: hardErr } = await supabase.from(canonicalTable).delete().eq('id', targetId);
              if (hardErr && canUseApiFallback) {
                await pushViaApi('DELETE', targetId);
              } else if (hardErr) {
                throw hardErr;
              }
            }
          } else {
            const { error } = await supabase.from(canonicalTable).delete().eq('id', targetId);
            if (error && canUseApiFallback) {
              await pushViaApi('DELETE', targetId);
            } else if (error) {
              throw error;
            }
          }
        }
      } else if (canUseApiFallback) {
        if (action === 'insert') {
          await pushViaApi('POST', undefined, rawTableName === 'smart_reports' || rawTableName === 'transparency_items' ? rawData : dataToSync);
        } else if (action === 'update') {
          await pushViaApi('PUT', targetId, rawTableName === 'smart_reports' || rawTableName === 'transparency_items' ? rawData : dataToSync);
        } else if (action === 'delete') {
          await pushViaApi('DELETE', targetId);
        }
      } else {
        return {
          synced: false,
          errorCode: 'SUPABASE_NOT_CONFIGURED',
          error: 'عميل Supabase غير مهيأ والجدول غير متاح عبر واجهة المزامنة',
        };
      }

      return { synced: true };
    } catch (err: any) {
      const httpStatus: number | undefined = typeof err?.status === 'number' ? err.status : undefined;
      if (this.isAuthOrPermissionError(err, httpStatus)) {
        return {
          synced: false,
          errorCode: 'AUTH_REQUIRED',
          status: httpStatus || 401,
          error: err?.message || 'يتطلب اعتماداً إدارياً أو تجديد جلسة الدخول لإتمام المزامنة السحابية',
        };
      }

      const isDuplicateOrVersionConflict =
        err?.code === '23505' ||
        httpStatus === 409 ||
        String(err?.message || '').toLowerCase().includes('conflict') ||
        String(err?.message || '').toLowerCase().includes('duplicate key');

      if (isDuplicateOrVersionConflict) {
        const savedConflict = await this.saveConflict({
          id: `cnf-${Date.now()}-${options?.clientItemId || targetId || 'item'}`,
          table: rawTableName,
          recordId: targetId || 'unknown',
          recordTitle: rawData?.title || rawData?.name || canonicalTable,
          localVersion: rawData,
          remoteVersion: { message: 'سجل مطابق أو نسخة أحدث موجودة في الخادم', detail: err?.message },
          localTimestamp: new Date(options?.itemTimestamp || Date.now()).toISOString(),
          remoteTimestamp: new Date().toISOString(),
          reason: err?.message || 'تعارض قيد فريد أو نسخة متزامنة',
        });
        return {
          synced: false,
          conflictCreated: true,
          conflictId: savedConflict.id,
          errorCode: err?.code || 'CONFLICT',
          status: httpStatus || 409,
          error: err?.message || 'تعارض مع سجل موجود في الخادم',
        };
      }

      return {
        synced: false,
        errorCode: err?.code ? String(err.code) : httpStatus ? `HTTP_${httpStatus}` : 'SYNC_ERROR',
        status: httpStatus,
        error: err?.message || 'فشل الاتصال بقاعدة البيانات البعيدة',
      };
    }
  }

  public async retrySyncItem(syncId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const item = await localDb.sync_queue.get(syncId);
      if (!item) {
        return { success: false, error: 'السجل غير موجود في طابور المزامنة' };
      }
      item.syncStatus = 'saved_local';
      item.error = undefined;
      item.errorCode = undefined;
      await localDb.sync_queue.put(item);
      this.notifySyncListeners();
      const res = await this.triggerAutoSync();
      const updated = await localDb.sync_queue.get(syncId);
      if (updated && updated.syncStatus === 'synced') {
        return { success: true };
      }
      return {
        success: res.syncedCount > 0 && updated?.syncStatus === 'synced',
        error: updated?.error,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'تعذر إعادة محاولة المزامنة' };
    }
  }

  public async retryAllFailed(): Promise<{ retriedCount: number; syncedCount: number; conflictCount: number }> {
    try {
      const failedItems = await localDb.sync_queue
        .filter((item) => item.syncStatus === 'failed')
        .toArray();
      for (const item of failedItems) {
        item.syncStatus = 'saved_local';
        item.error = undefined;
        item.errorCode = undefined;
        await localDb.sync_queue.put(item);
      }
      this.notifySyncListeners();
      const res = await this.triggerAutoSync();
      return {
        retriedCount: failedItems.length,
        syncedCount: res.syncedCount,
        conflictCount: res.conflictCount,
      };
    } catch {
      return { retriedCount: 0, syncedCount: 0, conflictCount: 0 };
    }
  }

  /**
   * تشغيل محرك المزامنة الذكي المتقدم (Advanced Smart Sync Engine)
   * ينقل التغييرات المحلية بأمان وتفادي حالات السباق وجلب التحديثات البعيدة (Two-Way Sync)
   */
  public async triggerAutoSync(): Promise<{ syncedCount: number; conflictCount: number; failedCount?: number }> {
    if (!this.isOnline()) {
      return { syncedCount: 0, conflictCount: 0, failedCount: 0 };
    }

    if (this.isSyncingInProgress) {
      this.hasPendingSyncRequest = true;
      return { syncedCount: 0, conflictCount: 0, failedCount: 0 };
    }

    this.isSyncingInProgress = true;
    let synced = 0;
    let conflicts = 0;
    let failedCount = 0;

    try {
      // 1. رفع المرفقات المحلية إلى السحابة وتحديث الروابط في الطابور قبل دفع السجلات
      await this.syncOfflineAttachments();

      const queue = await localDb.sync_queue
        .filter((item) => item.syncStatus === 'saved_local' || item.syncStatus === 'failed')
        .toArray();

      queue.sort((a, b) => a.clientTimestamp - b.clientTimestamp);

      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          const { data: sessData } = await supabase.auth.getSession();
          const expMs = sessData?.session?.expires_at ? sessData.session.expires_at * 1000 : 0;
          if (!sessData?.session?.access_token || (expMs > 0 && expMs < Date.now() + 60000)) {
            await supabase.auth.refreshSession().catch(() => null);
          }
        } catch {}
      }

      for (const item of queue) {
        item.syncStatus = 'syncing';
        item.lastAttemptAt = Date.now();
        await localDb.sync_queue.put(item);
        this.notifySyncListeners();

        const pushResult = await this.pushSingleRecordToCloud(item.table, item.action, item.data, {
          itemTimestamp: item.clientTimestamp,
          clientItemId: item.id,
          skipConflictPrecheck: false,
          baseUpdatedAt: item.baseUpdatedAt,
          baseHash: item.baseHash,
        });

        if (pushResult.synced) {
          item.syncStatus = 'synced';
          item.lastSyncedAt = new Date().toISOString();
          item.error = undefined;
          item.errorCode = undefined;
          await localDb.sync_queue.put(item);
          synced++;
        } else if (pushResult.conflictCreated) {
          item.syncStatus = 'needs_review';
          item.error = pushResult.error || 'تعارض يتطلب مراجعة أو دمج';
          item.errorCode = pushResult.errorCode || 'VERSION_CONFLICT';
          if (pushResult.conflictId) item.conflictId = pushResult.conflictId;
          await localDb.sync_queue.put(item);
          conflicts++;
        } else if (pushResult.errorCode === 'AUTH_REQUIRED') {
          // فصل خطأ الصلاحيات/المصادقة بوضوح دون إنشاء تعارضات وهمية ودون تصنيفه كتعارض بيانات
          item.retryCount = (item.retryCount || 0) + 1;
          item.syncStatus = 'failed';
          item.errorCode = 'AUTH_REQUIRED';
          item.error = pushResult.error || 'يتطلب تسجيل دخول بصلاحية إدارية لإتمام المزامنة السحابية';
          await localDb.sync_queue.put(item);
          failedCount++;
        } else {
          item.retryCount = (item.retryCount || 0) + 1;
          item.syncStatus = item.retryCount >= 4 ? 'needs_review' : 'failed';
          item.errorCode = pushResult.errorCode || 'SYNC_ERROR';
          item.error = pushResult.error || 'فشل الاتصال بقاعدة البيانات البعيدة';
          await localDb.sync_queue.put(item);
          failedCount++;
        }
      }

      // جلب التحديثات من الخادم (Registry-Driven Two-Way Sync Pull)
      const pullResult = await this.pullRemoteUpdates(undefined, supabase);

      // تحديث وقت آخر مزامنة ناجحة فقط عندما يتحقق التمرير المنطقي الخالي من أي عناصر عالقة أو تعارضات أو مرفقات أو أخطاء سحب
      try {
        const [
          remainingPendingQueueCount,
          failedQueueCount,
          needsReviewCount,
          unresolvedConflictsCount,
          pendingAttachmentsCount,
          failedAttachmentsCount,
        ] = await Promise.all([
          localDb.sync_queue.filter((q) => q.syncStatus !== 'synced').count(),
          localDb.sync_queue.filter((q) => q.syncStatus === 'failed').count(),
          localDb.sync_queue.filter((q) => q.syncStatus === 'needs_review').count(),
          localDb.conflicts.filter((c) => !c.resolution).count(),
          localDb.offline_attachments.filter((a) => a.syncStatus !== 'synced').count(),
          localDb.offline_attachments.filter((a) => a.syncStatus === 'failed').count(),
        ]);
        const allowWatermark = shouldAdvanceLastSyncWatermark({
          pendingQueueCount: remainingPendingQueueCount,
          failedQueueCount,
          needsReviewCount,
          unresolvedConflictsCount,
          pendingAttachmentsCount,
          failedAttachmentsCount,
          hadPullErrors: pullResult.hadErrors,
        });
        if (allowWatermark && typeof localStorage !== 'undefined') {
          localStorage.setItem(LAST_SYNC_AT_KEY, new Date().toISOString());
        }
      } catch (wmErr) {
        reportIdbError('triggerAutoSync:watermark', wmErr);
      }

      // تنظيف العمليات المنجزة بنجاح الأقدم من 24 ساعة لضمان خفة وسرعة IndexedDB
      try {
        const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
        await localDb.sync_queue
          .filter((item) => item.syncStatus === 'synced' && item.clientTimestamp < oneDayAgo)
          .delete();
      } catch {
        // Ignore cleanup failure
      }
    } catch (globalErr) {
      console.error('خطأ عام أثناء تشغيل محرك المزامنة:', globalErr);
    } finally {
      this.isSyncingInProgress = false;
      this.notifySyncListeners();
      this.broadcastChange('SYNC_COMPLETED');

      if (this.hasPendingSyncRequest) {
        this.hasPendingSyncRequest = false;
        setTimeout(() => this.triggerAutoSync(), 300);
      }
    }

    return { syncedCount: synced, conflictCount: conflicts, failedCount };
  }

  private getTableWatermarks(): Record<string, string> {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(TABLE_WATERMARKS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      }
    } catch {}
    return {};
  }

  private setTableWatermark(canonicalTable: string, isoTimestamp: string): void {
    try {
      if (typeof localStorage !== 'undefined') {
        const map = this.getTableWatermarks();
        map[canonicalTable] = isoTimestamp;
        localStorage.setItem(TABLE_WATERMARKS_KEY, JSON.stringify(map));
      }
    } catch {}
  }

  private async fetchPaginatedTableSnapshot(
    supabase: any,
    descriptor: ReturnType<typeof getEntityDescriptor>,
    actorIsAdmin: boolean
  ): Promise<{ rows: any[]; softDeletedIds: Set<string>; pullFailed: boolean }> {
    const softDeletedIds = new Set<string>();
    if (!descriptor) return { rows: [], softDeletedIds, pullFailed: true };
    const canonical = descriptor.supabaseTable;
    const rows: any[] = [];
    let pullFailed = false;

    const orderCol =
      canonical === 'site_settings'
        ? 'key'
        : isCompositePkTable(canonical)
          ? getPrimaryKeyColumns(canonical)[0]
          : 'id';

    const readSource = canonical === 'partners' && !actorIsAdmin ? 'public_partners_showcase' : canonical;
    if (supabase) {
      let offset = 0;
      let supaSuccess = true;
      while (true) {
        let query = supabase.from(readSource).select('*');
        if (descriptor.hasSoftDelete) {
          query = query.is('deleted_at', null);
        }
        query = query.order(orderCol, { ascending: true }).range(offset, offset + SYNC_PAGE_SIZE - 1);
        const { data, error } = await query;
        if (error || !Array.isArray(data)) {
          supaSuccess = false;
          break;
        }
        rows.push(...data);
        if (data.length < SYNC_PAGE_SIZE) break;
        offset += SYNC_PAGE_SIZE;
      }

      if (supaSuccess && descriptor.hasSoftDelete) {
        let delOffset = 0;
        while (true) {
          const { data: delRows, error: delErr } = await supabase
            .from(canonical)
            .select('id')
            .not('deleted_at', 'is', null)
            .order('id', { ascending: true })
            .range(delOffset, delOffset + SYNC_PAGE_SIZE - 1);
          if (delErr || !Array.isArray(delRows)) break;
          for (const dr of delRows) {
            if (dr?.id) softDeletedIds.add(String(dr.id));
          }
          if (delRows.length < SYNC_PAGE_SIZE) break;
          delOffset += SYNC_PAGE_SIZE;
        }
      }

      if (supaSuccess) {
        return { rows, softDeletedIds, pullFailed: false };
      }
      rows.length = 0;
    }

    // Fallback عبر خادم Express عند تعذر القراءة المباشرة من RLS أو أثناء العمل بالجلسة المحلية الإدارية
    if (typeof fetch !== 'undefined' && (!descriptor.permissions.adminOnly || actorIsAdmin)) {
      try {
        const headers = await this.buildSyncApiHeaders(supabase);
        let apiOffset = 0;
        while (true) {
          const res = await fetch(
            `/api/content/${encodeURIComponent(descriptor.logicalName)}?limit=${SYNC_PAGE_SIZE}&offset=${apiOffset}`,
            { headers, credentials: 'include' }
          );
          if (!res.ok) {
            pullFailed = true;
            break;
          }
          const json = await res.json();
          const batch = Array.isArray(json?.data) ? json.data : [];
          rows.push(...batch);
          if (!json?.hasMore || batch.length < SYNC_PAGE_SIZE) break;
          apiOffset += SYNC_PAGE_SIZE;
        }
        return { rows, softDeletedIds, pullFailed };
      } catch {
        pullFailed = true;
      }
    } else {
      pullFailed = true;
    }

    return { rows, softDeletedIds, pullFailed };
  }

  /**
   * جلب التحديثات الجديدة من Supabase للمزامنة في الاتجاهين (Pull Sync)
   * يدعم السحب الصفحي الكامل (Paginated Pull) وانتشار الحذف عبر الأجهزة مع حماية السجلات غير المتزامنة.
   */
  public async pullRemoteUpdates(
    specificTable?: string,
    providedSupabase?: any
  ): Promise<{ updatedTables: string[]; hadErrors: boolean }> {
    const updatedTables: string[] = [];
    let hadErrors = false;
    if (!this.isOnline()) return { updatedTables, hadErrors: false };

    const supabase = providedSupabase || getSupabaseClient();
    const actor = this.getCurrentActorContext();
    const pendingQueue = await localDb.sync_queue
      .filter((q) => q.syncStatus !== 'synced')
      .toArray()
      .catch(() => []);

    const pendingIdsByStore = new Map<string, Set<string>>();
    const pendingDeletesByStore = new Map<string, Set<string>>();
    for (const q of pendingQueue) {
      const storeKey = resolveLocalStoreKey(q.table);
      if (!pendingIdsByStore.has(storeKey)) pendingIdsByStore.set(storeKey, new Set());
      if (!pendingDeletesByStore.has(storeKey)) pendingDeletesByStore.set(storeKey, new Set());
      const recId = q.record_id || q.data?.id;
      if (recId) {
        pendingIdsByStore.get(storeKey)!.add(String(recId));
        if (q.action === 'delete') pendingDeletesByStore.get(storeKey)!.add(String(recId));
      }
    }

    const descriptors = specificTable
      ? [getEntityDescriptor(specificTable)].filter(Boolean)
      : getPullSyncDescriptors();

    const fetchedCanonicalCache = new Map<string, { rows: any[]; softDeletedIds: Set<string>; pullFailed: boolean }>();

    for (const descriptor of descriptors) {
      if (!descriptor || descriptor.isReadOnlyView) continue;
      if (descriptor.permissions.adminOnly && !actor.isAdmin) continue;

      try {
        const canonical = descriptor.supabaseTable;
        let snapshot = fetchedCanonicalCache.get(canonical);
        if (!snapshot) {
          snapshot = await this.fetchPaginatedTableSnapshot(supabase, descriptor, actor.isAdmin);
          fetchedCanonicalCache.set(canonical, snapshot);
        }

        if (snapshot.pullFailed) {
          hadErrors = true;
          continue;
        }

        const rows = snapshot.rows;
        const softDeletedIds = snapshot.softDeletedIds;
        const nowIso = new Date().toISOString();
        const storeKey = resolveLocalStoreKey(descriptor.logicalName);
        const protectedIds = pendingIdsByStore.get(storeKey);
        const pendingDeleteIds = pendingDeletesByStore.get(storeKey);
        const pkCols = isCompositePkTable(canonical) ? getPrimaryKeyColumns(canonical) : undefined;

        if (descriptor.logicalName === 'advertisements') {
          const currentLocal = await localDb.ads.toArray().catch(() => []);
          const reconciled = reconcileRemoteSnapshot({
            table: descriptor.logicalName,
            remoteRows: rows,
            localRows: currentLocal,
            protectedIds,
            pendingDeleteIds,
            softDeletedIds,
            isPartialPull: false,
            pullFailed: false,
          });
          const adsChanged =
            reconciled.addedCount > 0 ||
            reconciled.updatedCount > 0 ||
            reconciled.removedCount > 0;
          if (adsChanged) {
            await localDb.ads.clear().catch((e) => reportIdbError('pullAds:clear', e));
            if (reconciled.merged.length > 0) {
              await localDb.ads.bulkPut(reconciled.merged).catch((e) => reportIdbError('pullAds:bulkPut', e));
            }
            if (typeof window !== 'undefined' && window.localStorage) {
              try {
                window.localStorage.setItem('al_ijtimaiah_ads', JSON.stringify(reconciled.merged));
                window.dispatchEvent(new CustomEvent('al_ijtimaiah_ads_updated'));
              } catch {}
            }
            updatedTables.push('advertisements');
          }
          this.setTableWatermark(canonical, nowIso);
          continue;
        }

        if (descriptor.logicalName === 'site_settings') {
          const identitySetting = rows.find((s: any) => s.key === 'platform_identity') || rows.find((s: any) => s.key === 'general');
          const hasDirtyLocal =
            typeof window !== 'undefined' &&
            Boolean(window.localStorage?.getItem('al_ijtimaiah_settings_dirty'));
          if (
            identitySetting &&
            identitySetting.value &&
            !hasDirtyLocal &&
            !protectedIds?.has('platform_identity') &&
            !protectedIds?.has('general')
          ) {
            const { mergedValue, id: remoteId, updated_at: remoteUpdatedAt } = mergeCloudSiteSettingsValue(
              INITIAL_SETTINGS.value,
              rows
            );
            mergedValue.logo_url = resolvePlatformLogo(mergedValue.logo_url);
            mergedValue.logo_icon_url = resolvePlatformLogo(mergedValue.logo_icon_url, mergedValue.logo_url);

            const mergedSettings = {
              id: remoteId || identitySetting.id || '7f7519f5-9c72-4ca9-a0a8-3799ee121f14',
              key: 'platform_identity',
              value: mergedValue,
              category: 'identity',
              description: identitySetting.description || INITIAL_SETTINGS.description,
              updated_at: remoteUpdatedAt || identitySetting.updated_at || nowIso,
            };

            setLocal('settings', mergedSettings);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('al_ijtimaiah_settings_updated', { detail: mergedSettings }));
            }
            updatedTables.push('site_settings');
          }
          this.setTableWatermark(canonical, nowIso);
          continue;
        }

        if (descriptor.logicalName === 'organizations_tenants') {
          const normalizedRemote = rows.map((r: any) => {
            const theme = r.theme_config && typeof r.theme_config === 'object' ? r.theme_config : {};
            return {
              ...r,
              domain: r.domain ?? r.custom_domain ?? null,
              custom_domain: r.domain ?? r.custom_domain ?? undefined,
              logo_url: r.logo_url || theme.logo_url || '/logo-alijtimaiah.png',
              primary_color: r.primary_color || theme.primary_color || '#0956e8',
              accent_color: r.accent_color || theme.accent_color || '#c59b27',
              theme_config: theme,
              sync_status: 'synced',
            };
          });
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              const raw = window.localStorage.getItem('al_ijtimaiah_tenants');
              const current = raw ? JSON.parse(raw) : [];
              const reconciled = reconcileRemoteSnapshot({
                table: descriptor.logicalName,
                remoteRows: normalizedRemote,
                localRows: Array.isArray(current) ? current : [],
                protectedIds,
                pendingDeleteIds,
                softDeletedIds,
                isPartialPull: false,
                pullFailed: false,
              });
              window.localStorage.setItem('al_ijtimaiah_tenants', JSON.stringify(reconciled.merged));
              await localDb.collections
                .put({ name: 'tenants', data: reconciled.merged, updated_at: nowIso })
                .catch((e) => reportIdbError('pullTenants:put', e));
              window.dispatchEvent(new CustomEvent('al_ijtimaiah_tenants_updated'));
            } catch {}
          }
          updatedTables.push('organizations_tenants');
          this.setTableWatermark(canonical, nowIso);
          continue;
        }

        // جداول المرحلة الأولى الأساسية
        if (descriptor.localStorageKeys[0]?.startsWith('al_ijtimaiah_db_')) {
          const storageKey = descriptor.localStorageKeys[0];
          const colName = descriptor.indexedDbCollectionName || descriptor.logicalName;
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              const raw = window.localStorage.getItem(storageKey);
              const current = raw ? JSON.parse(raw) : [];
              const reconciled = reconcileRemoteSnapshot({
                table: descriptor.logicalName,
                remoteRows: rows,
                localRows: Array.isArray(current) ? current : [],
                protectedIds,
                pendingDeleteIds,
                softDeletedIds,
                isPartialPull: false,
                pullFailed: false,
              });
              window.localStorage.setItem(storageKey, JSON.stringify(reconciled.merged));
              await localDb.collections
                .put({ name: colName, data: reconciled.merged, updated_at: nowIso })
                .catch((e) => reportIdbError(`pullDb:${colName}`, e));
              if (descriptor.eventName) {
                window.dispatchEvent(new CustomEvent(descriptor.eventName));
              }
            } catch {}
          }
          updatedTables.push(descriptor.logicalName);
          this.setTableWatermark(canonical, nowIso);
          continue;
        }

        // جداول المرحلة الثانية والثالثة (p2_*)
        const localKey = storeKey;
        let mappedRemote = rows;
        let isPartitionedViewOfReports = false;
        if (localKey === 'smart_reports') {
          isPartitionedViewOfReports = true;
          mappedRemote = rows
            .filter((r: any) => r?.data_snapshot?.__kind === 'smart_report' || String(r?.category || '').startsWith('smart_report:'))
            .map((r: any) => (r.data_snapshot ? dbReportRowToSmartReport(r) : r));
        } else if (localKey === 'transparency_items') {
          isPartitionedViewOfReports = true;
          mappedRemote = rows
            .filter((r: any) => r?.data_snapshot?.__kind === 'transparency_item' || String(r?.category || '').startsWith('transparency:'))
            .map((r: any) => (r.data_snapshot ? dbReportRowToTransparencyItem(r) : r));
        } else if (localKey === 'reports') {
          mappedRemote = rows.filter(
            (r: any) => !r?.data_snapshot?.__kind && !String(r?.category || '').startsWith('smart_report:') && !String(r?.category || '').startsWith('transparency:')
          );
        } else if (localKey === 'impact_makers') {
          mappedRemote = normalizeImpactMakersList(rows);
        }

        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            const storageKey = `al_ijtimaiah_p2_${localKey}`;
            const raw = window.localStorage.getItem(storageKey);
            const parsedCurrent = raw ? JSON.parse(raw) : [];
            const current =
              localKey === 'impact_makers'
                ? normalizeImpactMakersList(parsedCurrent)
                : Array.isArray(parsedCurrent)
                  ? parsedCurrent
                  : [];
            const reconciled = reconcileRemoteSnapshot({
              table: descriptor.logicalName,
              remoteRows: mappedRemote,
              localRows: current,
              protectedIds,
              pendingDeleteIds,
              softDeletedIds,
              isPartialPull: isPartitionedViewOfReports && mappedRemote.length === 0 && current.length === 0,
              pullFailed: false,
            });
            const finalMerged =
              localKey === 'impact_makers'
                ? normalizeImpactMakersList(reconciled.merged)
                : reconciled.merged;
            window.localStorage.setItem(storageKey, JSON.stringify(finalMerged));
            await localDb.collections
              .put({ name: `p2_${localKey}`, data: finalMerged, updated_at: nowIso })
              .catch((e) => reportIdbError(`pullP2:${localKey}`, e));
            window.dispatchEvent(
              new CustomEvent('al_ijtimaiah_p2_cache_sync', { detail: { table: localKey, data: finalMerged } })
            );
            window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: localKey } }));
          } catch {}
        }
        updatedTables.push(descriptor.logicalName);
        this.setTableWatermark(canonical, nowIso);
      } catch (tableErr) {
        hadErrors = true;
        console.warn(`تنبيه أثناء سحب جدول ${descriptor?.logicalName}:`, tableErr);
      }
    }

    return { updatedTables, hadErrors };
  }

  /**
   * تفريغ السجلات المكتملة المزامنة
   */
  public async clearCompletedSync(): Promise<void> {
    try {
      await localDb.sync_queue.where('syncStatus').equals('synced').delete();
      this.notifySyncListeners();
      this.broadcastChange('QUEUE_UPDATED');
    } catch (err) {
      console.error('خطأ تفريغ سجلات المزامنة المكتملة:', err);
    }
  }

  private async removeLocalRecord(table: string, recordId: string): Promise<boolean> {
    if (!recordId) return false;
    const descriptor = getEntityDescriptor(table);
    const canonical = resolveCanonicalTable(table);
    const localKey = resolveLocalStoreKey(table);
    const nowIso = new Date().toISOString();

    try {
      if (canonical === 'advertisements') {
        await localDb.ads.delete(recordId).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem('al_ijtimaiah_ads');
          const list = raw ? JSON.parse(raw) : [];
          if (Array.isArray(list)) {
            window.localStorage.setItem(
              'al_ijtimaiah_ads',
              JSON.stringify(list.filter((a: any) => String(a?.id || '') !== recordId))
            );
          }
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_ads_updated'));
        }
        return true;
      }

      if (canonical === 'organizations_tenants') {
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem('al_ijtimaiah_tenants');
          const list = raw ? JSON.parse(raw) : [];
          if (Array.isArray(list)) {
            const next = list.filter((t: any) => String(t?.id || '') !== recordId);
            window.localStorage.setItem('al_ijtimaiah_tenants', JSON.stringify(next));
            await localDb.collections.put({ name: 'tenants', data: next, updated_at: nowIso }).catch(() => {});
          }
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_tenants_updated'));
        }
        return true;
      }

      if (descriptor?.localStorageKeys?.[0]?.startsWith('al_ijtimaiah_db_')) {
        const storageKey = descriptor.localStorageKeys[0];
        const colName = descriptor.indexedDbCollectionName || canonical;
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem(storageKey);
          const list = raw ? JSON.parse(raw) : [];
          if (Array.isArray(list)) {
            const next = list.filter((r: any) => String(r?.id || '') !== recordId);
            window.localStorage.setItem(storageKey, JSON.stringify(next));
            await localDb.collections.put({ name: colName, data: next, updated_at: nowIso }).catch(() => {});
          }
          if (descriptor.eventName) {
            window.dispatchEvent(new CustomEvent(descriptor.eventName));
          }
        }
        return true;
      }

      if (typeof window !== 'undefined' && window.localStorage) {
        const storageKey = `al_ijtimaiah_p2_${localKey}`;
        const raw = window.localStorage.getItem(storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          const next = parsed.filter((r: any) => String(r?.id || '') !== recordId);
          window.localStorage.setItem(storageKey, JSON.stringify(next));
          await localDb.collections
            .put({ name: `p2_${localKey}`, data: next, updated_at: nowIso })
            .catch(() => {});
          window.dispatchEvent(
            new CustomEvent('al_ijtimaiah_p2_cache_sync', { detail: { table: localKey, data: next } })
          );
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: localKey } }));
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private async markRecordConflictsServerWins(
    rawTableName: string,
    recordId: string,
    supabase: any
  ): Promise<void> {
    if (!recordId) return;
    const canonical = resolveCanonicalTable(rawTableName);
    const nowIso = new Date().toISOString();
    try {
      const openConflicts = await localDb.conflicts
        .filter(
          (c) =>
            !c.resolution &&
            c.recordId === recordId &&
            resolveCanonicalTable(c.table) === canonical
        )
        .toArray()
        .catch(() => []);

      for (const c of openConflicts) {
        c.resolution = 'use_remote';
        c.resolvedBy = 'auto_server_wins';
        c.resolvedAt = nowIso;
        await localDb.conflicts.put(c).catch(() => {});
        if (supabase && c.remoteRowId) {
          try {
            await supabase
              .from('offline_sync_conflicts')
              .update({ resolution_status: 'server_wins', resolved_at: nowIso })
              .eq('id', c.remoteRowId);
          } catch {}
        }
      }

      if (supabase) {
        try {
          await supabase
            .from('offline_sync_conflicts')
            .update({ resolution_status: 'server_wins', resolved_at: nowIso })
            .eq('table_name', canonical)
            .eq('record_id', recordId)
            .eq('resolution_status', 'pending');
        } catch {}
      }
    } catch {}
  }

  /**
   * تنظيف الموارد والمؤقتات لمنع تسرب الذاكرة
   */
  public destroy(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    if (this.unsubscribeNetworkProbe) {
      this.unsubscribeNetworkProbe();
      this.unsubscribeNetworkProbe = null;
    }
    if (this.syncChannel) {
      try {
        this.syncChannel.close();
      } catch {
        // Ignore
      }
    }
    this.networkListeners = [];
    this.syncListeners = [];
  }
}

export const offlineSync = new OfflineSyncService();
