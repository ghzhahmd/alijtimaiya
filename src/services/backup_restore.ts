/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة النسخ الاحتياطي والاستعادة وسلة المحذوفات (Soft Delete) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المعمارية:
 * - كافة عمليات سلة المحذوفات تتم أولاً على IndexedDB (عبر Dexie.js)
 * - دعم الحذف المرن الشامل (Soft Delete) مع الاحتفاظ بالبيانات وتتبع deleted_at
 * - المزامنة المباشرة لعمليات الحذف والاستعادة مع جداول Supabase في وضع الاتصال
 */

import { localDb, LocalRecycleItem, reportIdbError } from './local_db';
import { offlineSync } from './offline_sync_bridge';
import { rewarmAllCaches } from './db/cache';

const RECYCLE_BIN_KEY = 'al_ijtimaiah_recycle_bin';

export interface DeletedItemRecord {
  id: string;
  table: string;
  title: string;
  data: any;
  deleted_at: string;
  deleted_by: string;
}

export interface FullBackupExportResult {
  timestamp: string;
  filename: string;
  jsonBlobUrl: string;
  stats: Record<string, number>;
}

export interface FullBackupImportResult {
  success: boolean;
  restoredCount: number;
  storeCounts: Record<string, number>;
  errors: string[];
  message: string;
}

class BackupRestoreService {
  private inMemoryRecycleBin: DeletedItemRecord[] = [];
  private isInitialized: boolean = false;

  constructor() {
    this.initDatabase();
  }

  private async initDatabase(): Promise<void> {
    try {
      const dbItems = await localDb.recycle_bin.toArray();
      if (dbItems && dbItems.length > 0) {
        this.inMemoryRecycleBin = dbItems.filter((i) => !i.is_purged);
        this.isInitialized = true;
        return;
      }

      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(RECYCLE_BIN_KEY) : null;
      if (raw) {
        const legacy: DeletedItemRecord[] = JSON.parse(raw);
        for (const item of legacy) {
          await localDb.recycle_bin.put(item as LocalRecycleItem);
        }
        this.inMemoryRecycleBin = legacy;
        this.isInitialized = true;
        return;
      }

      this.isInitialized = true;
    } catch (err) {
      reportIdbError('recycleBin:init', err);
      this.isInitialized = true;
    }
  }

  public getRecycleBin(): DeletedItemRecord[] {
    return this.inMemoryRecycleBin;
  }

  public async getRecycleBinAsync(): Promise<DeletedItemRecord[]> {
    try {
      const items = await localDb.recycle_bin.toArray();
      this.inMemoryRecycleBin = items.filter((i) => !i.is_purged);
      return this.inMemoryRecycleBin;
    } catch {
      return this.getRecycleBin();
    }
  }

  public moveToRecycleBin(table: string, title: string, data: any, deletedBy: string = 'مدير النظام'): void {
    const now = new Date().toISOString();
    const item: DeletedItemRecord = {
      id: `del-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      table,
      title,
      data: { ...data, deleted_at: now },
      deleted_at: now,
      deleted_by: deletedBy,
    };

    this.inMemoryRecycleBin.unshift(item);

    localDb.recycle_bin.put(item as LocalRecycleItem).catch((e) => {
      reportIdbError('moveToRecycleBin:put', e);
    });
    this.saveLocalBackup();

    offlineSync.queueOfflineAction(table, 'delete', {
      id: data?.id,
      deleted_at: now,
      is_active: false,
    });
  }

  public restoreFromRecycleBin(id: string): DeletedItemRecord | null {
    const item = this.inMemoryRecycleBin.find((i) => i.id === id);
    if (!item) return null;

    this.inMemoryRecycleBin = this.inMemoryRecycleBin.filter((i) => i.id !== id);

    localDb.recycle_bin.delete(id).catch((e) => reportIdbError('restoreFromRecycleBin:delete', e));
    this.saveLocalBackup();

    const restoredData = {
      ...(item.data || {}),
      id: item.data?.id,
      deleted_at: null,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    offlineSync.queueOfflineAction(item.table, 'update', restoredData);

    return item;
  }

  public purgeRecycleBinItem(id: string): void {
    this.inMemoryRecycleBin = this.inMemoryRecycleBin.filter((i) => i.id !== id);
    localDb.recycle_bin.delete(id).catch((e) => reportIdbError('purgeRecycleBinItem:delete', e));
    this.saveLocalBackup();
  }

  private collectLocalStorageKeys(): Record<string, any> {
    const storageKeys: Record<string, any> = {};
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('al_ijtimaiah_')) {
          try {
            storageKeys[key] = JSON.parse(localStorage.getItem(key) || 'null');
          } catch {
            storageKeys[key] = localStorage.getItem(key);
          }
        }
      }
    }
    return storageKeys;
  }

  /**
   * تصدير نسخة احتياطية شاملة ومتماثلة (Schema v2) تغطي كافة جداول IndexedDB الثمانية ومفاتيح localStorage
   */
  public async exportFullBackupAsync(): Promise<FullBackupExportResult> {
    const exportedAt = new Date().toISOString();
    const [ads, recycleBin, syncQueue, offlineAttachments, conflicts, authSessions, collections, auditLogs] =
      await Promise.all([
        localDb.ads.toArray().catch(() => []),
        localDb.recycle_bin.toArray().catch(() => this.inMemoryRecycleBin),
        localDb.sync_queue.toArray().catch(() => []),
        localDb.offline_attachments.toArray().catch(() => []),
        localDb.conflicts.toArray().catch(() => []),
        localDb.auth_sessions.toArray().catch(() => []),
        localDb.collections.toArray().catch(() => []),
        localDb.audit_logs.toArray().catch(() => []),
      ]);

    const storageKeys = this.collectLocalStorageKeys();

    const backupData = {
      platform: 'الاجتماعية',
      motto: 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.',
      schemaVersion: 2,
      version: '4.0.0 (Symmetrical Offline-First Backup)',
      databaseEngine: 'IndexedDB (Dexie.js) + localStorage + Supabase Sync',
      exportedAt,
      indexedDb: {
        ads,
        recycle_bin: recycleBin,
        sync_queue: syncQueue,
        offline_attachments: offlineAttachments,
        conflicts,
        auth_sessions: authSessions,
        collections,
        audit_logs: auditLogs,
      },
      // مفاتيح التوافق العكسي مع الإصدار 1
      recycleBin,
      storageKeys,
    };

    const stats: Record<string, number> = {
      ads: ads.length,
      recycle_bin: recycleBin.length,
      sync_queue: syncQueue.length,
      offline_attachments: offlineAttachments.length,
      conflicts: conflicts.length,
      auth_sessions: authSessions.length,
      collections: collections.length,
      audit_logs: auditLogs.length,
      storageKeys: Object.keys(storageKeys).length,
    };

    const jsonStr = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const jsonBlobUrl = URL.createObjectURL(blob);
    const filename = `al-ijtimaiah-full-backup-${exportedAt.split('T')[0]}.json`;

    return {
      timestamp: exportedAt,
      filename,
      jsonBlobUrl,
      stats,
    };
  }

  /**
   * استعادة متماثلة كاملة لكافة مخازن IndexedDB و localStorage وإعادة تسخين الذاكرة الفورية
   */
  public async importBackupAsync(jsonData: any): Promise<FullBackupImportResult> {
    if (!jsonData || typeof jsonData !== 'object') {
      return {
        success: false,
        restoredCount: 0,
        storeCounts: {},
        errors: ['ملف النسخة الاحتياطية غير متوافق أو تالف.'],
        message: 'ملف النسخة الاحتياطية غير متوافق أو تالف.',
      };
    }

    const storeCounts: Record<string, number> = {};
    const errors: string[] = [];
    let totalCount = 0;

    // توحيد قراءة الشكل الجديد v2 والشكل السابق v1
    const idbBlock = jsonData.indexedDb && typeof jsonData.indexedDb === 'object' ? jsonData.indexedDb : {};
    const adsList = Array.isArray(idbBlock.ads) ? idbBlock.ads : Array.isArray(jsonData.ads) ? jsonData.ads : [];
    const recycleList = Array.isArray(idbBlock.recycle_bin)
      ? idbBlock.recycle_bin
      : Array.isArray(jsonData.recycle_bin)
        ? jsonData.recycle_bin
        : Array.isArray(jsonData.recycleBin)
          ? jsonData.recycleBin
          : [];
    const queueList = Array.isArray(idbBlock.sync_queue)
      ? idbBlock.sync_queue
      : Array.isArray(jsonData.sync_queue)
        ? jsonData.sync_queue
        : [];
    const attachList = Array.isArray(idbBlock.offline_attachments)
      ? idbBlock.offline_attachments
      : Array.isArray(jsonData.offline_attachments)
        ? jsonData.offline_attachments
        : [];
    const conflictList = Array.isArray(idbBlock.conflicts)
      ? idbBlock.conflicts
      : Array.isArray(jsonData.conflicts)
        ? jsonData.conflicts
        : [];
    const sessionList = Array.isArray(idbBlock.auth_sessions)
      ? idbBlock.auth_sessions
      : Array.isArray(jsonData.auth_sessions)
        ? jsonData.auth_sessions
        : [];
    const collectionList = Array.isArray(idbBlock.collections)
      ? idbBlock.collections
      : Array.isArray(jsonData.collections)
        ? jsonData.collections
        : [];
    const auditList = Array.isArray(idbBlock.audit_logs)
      ? idbBlock.audit_logs
      : Array.isArray(jsonData.audit_logs)
        ? jsonData.audit_logs
        : [];

    const hasValidSection =
      adsList.length > 0 ||
      recycleList.length > 0 ||
      queueList.length > 0 ||
      attachList.length > 0 ||
      conflictList.length > 0 ||
      sessionList.length > 0 ||
      collectionList.length > 0 ||
      auditList.length > 0 ||
      (jsonData.storageKeys && typeof jsonData.storageKeys === 'object');

    if (!hasValidSection) {
      return {
        success: false,
        restoredCount: 0,
        storeCounts: {},
        errors: ['الملف لا يحتوي على مخازن صالحة لمنصة الاجتماعية.'],
        message: 'الملف لا يحتوي على بيانات صالحة للاستعادة.',
      };
    }

    const restoreStore = async (name: string, tableRef: any, rows: any[], keyField: string) => {
      if (!Array.isArray(rows) || rows.length === 0) return;
      const validRows = rows.filter((r) => r && typeof r === 'object' && r[keyField] !== undefined);
      if (validRows.length === 0) return;
      try {
        await tableRef.bulkPut(validRows);
        storeCounts[name] = validRows.length;
        totalCount += validRows.length;
      } catch (err: any) {
        errors.push(`فشل استعادة مخزن ${name}: ${err?.message || 'خطأ غير معروف'}`);
        reportIdbError(`importBackup:${name}`, err);
      }
    };

    await restoreStore('ads', localDb.ads, adsList, 'id');
    await restoreStore('recycle_bin', localDb.recycle_bin, recycleList, 'id');
    await restoreStore('sync_queue', localDb.sync_queue, queueList, 'id');
    await restoreStore('offline_attachments', localDb.offline_attachments, attachList, 'id');
    await restoreStore('conflicts', localDb.conflicts, conflictList, 'id');
    await restoreStore('auth_sessions', localDb.auth_sessions, sessionList, 'key');
    await restoreStore('collections', localDb.collections, collectionList, 'name');
    await restoreStore('audit_logs', localDb.audit_logs, auditList, 'id');

    if (recycleList.length > 0) {
      this.inMemoryRecycleBin = recycleList.filter((i: any) => !i?.is_purged);
      this.saveLocalBackup();
    }

    if (jsonData.storageKeys && typeof jsonData.storageKeys === 'object' && typeof localStorage !== 'undefined') {
      let lsCount = 0;
      for (const [key, val] of Object.entries(jsonData.storageKeys)) {
        if (!key.startsWith('al_ijtimaiah_')) continue;
        try {
          localStorage.setItem(key, typeof val === 'string' ? val : JSON.stringify(val));
          lsCount++;
          totalCount++;
        } catch (lsErr: any) {
          errors.push(`تعذر استعادة المفتاح المحلي ${key}: ${lsErr?.message || 'تجاوز السعة'}`);
        }
      }
      if (lsCount > 0) storeCounts.storageKeys = lsCount;
    }

    await rewarmAllCaches();
    offlineSync.notifyExternalRestore();

    const success = errors.length === 0 || totalCount > 0;
    return {
      success,
      restoredCount: totalCount,
      storeCounts,
      errors,
      message:
        errors.length === 0
          ? `تمت استعادة ${totalCount} سجل ومخزن بيانات بنجاح وإعادة تسخين الذاكرة الفورية.`
          : `تمت استعادة ${totalCount} سجل مع ${errors.length} ملاحظات في بعض المخازن.`,
    };
  }

  /**
   * غلاف متوافق عكسياً للمتصلين المتزامنين
   */
  public exportFullBackup(): { timestamp: string; filename: string; jsonBlobUrl: string } {
    const backupData: Record<string, any> = {
      platform: 'الاجتماعية',
      motto: 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.',
      schemaVersion: 2,
      version: '4.0.0 (Offline-First Production)',
      databaseEngine: 'IndexedDB (Dexie.js) + Supabase Sync',
      exportedAt: new Date().toISOString(),
      recycleBin: this.inMemoryRecycleBin,
      storageKeys: this.collectLocalStorageKeys(),
    };

    const jsonStr = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const jsonBlobUrl = URL.createObjectURL(blob);
    const filename = `al-ijtimaiah-backup-${new Date().toISOString().split('T')[0]}.json`;

    return {
      timestamp: backupData.exportedAt,
      filename,
      jsonBlobUrl,
    };
  }

  public importBackup(jsonData: any): { success: boolean; restoredCount: number; message: string } {
    if (!jsonData || typeof jsonData !== 'object') {
      return { success: false, restoredCount: 0, message: 'ملف النسخة الاحتياطية غير متوافق أو تالف.' };
    }

    let count = 0;

    if (Array.isArray(jsonData.recycleBin)) {
      this.inMemoryRecycleBin = jsonData.recycleBin;
      jsonData.recycleBin.forEach((item: LocalRecycleItem) => {
        localDb.recycle_bin.put(item).catch(() => {});
        count++;
      });
      this.saveLocalBackup();
    }

    if (jsonData.storageKeys && typeof jsonData.storageKeys === 'object') {
      Object.entries(jsonData.storageKeys).forEach(([key, val]) => {
        if (key.startsWith('al_ijtimaiah_')) {
          localStorage.setItem(key, typeof val === 'string' ? val : JSON.stringify(val));
          count++;
        }
      });
    }

    this.importBackupAsync(jsonData).catch(() => {});

    return {
      success: true,
      restoredCount: count,
      message: `تمت استعادة ${count} جدول ومخزن بيانات بنجاح إلى قاعدة البيانات المحلية IndexedDB.`,
    };
  }

  private saveLocalBackup(): void {
    try {
      localStorage.setItem(RECYCLE_BIN_KEY, JSON.stringify(this.inMemoryRecycleBin));
    } catch {
      // Ignore quota error
    }
  }
}

export const backupRestore = new BackupRestoreService();
