/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * قاعدة البيانات المحلية المتقدمة (IndexedDB عبر Dexie.js) - منصة الاجتماعية
 * توفر معمارية متينة غير معتمدة على localStorage وحده، تعمل بكفاءة فورية أوفلاين
 * مع حفظ الجلسات والبيانات وسلة المحذوفات والإعلانات وطابور المزامنة الذكي.
 */

import Dexie, { type Table } from 'dexie';
import { Advertisement, AdPlacement, ConflictRecord, OfflineAttachment } from '../types/phase3';
import { isFalsePositiveConflict, normalizeEmptyStringsToNull } from './offline_sync_core';

export interface LocalAd extends Advertisement {
  deleted_at?: string | null;
}

export interface LocalRecycleItem {
  id: string;
  table: string;
  title: string;
  data: any;
  deleted_at: string;
  deleted_by: string;
  is_purged?: boolean;
}

export interface LocalSyncRecord {
  id: string;
  table: string;
  action: 'insert' | 'update' | 'delete';
  record_id?: string;
  data: any;
  clientTimestamp: number;
  baseUpdatedAt?: string;
  baseHash?: string;
  baseSnapshot?: any;
  syncStatus: 'saved_local' | 'syncing' | 'synced' | 'failed' | 'needs_review';
  retryCount: number;
  lastAttemptAt?: number;
  lastSyncedAt?: string;
  conflictId?: string;
  errorCode?: string;
  error?: string;
}

export interface LocalAuthSession {
  key: string;
  user: any;
  role: any;
  token?: string | null;
  lastLoginAt: string;
  persistedOffline: boolean;
}

export function reportIdbError(context: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err || 'خطأ غير معروف في IndexedDB');
  console.error(`[IndexedDB:${context}]`, err);
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('al_ijtimaiah_idb_error', {
          detail: { context, message, timestamp: new Date().toISOString() },
        })
      );
    } catch {}
  }
}

export function normalizeSyncRecord<T extends Record<string, any>>(record: T): T {
  return normalizeEmptyStringsToNull(record);
}

export class AlIjtimaiahDexieDB extends Dexie {
  ads!: Table<LocalAd, string>;
  recycle_bin!: Table<LocalRecycleItem, string>;
  sync_queue!: Table<LocalSyncRecord, string>;
  offline_attachments!: Table<OfflineAttachment, string>;
  conflicts!: Table<ConflictRecord, string>;
  auth_sessions!: Table<LocalAuthSession, string>;
  collections!: Table<{ name: string; data: any; updated_at: string }, string>;
  audit_logs!: Table<any, string>;

  constructor() {
    super('AlIjtimaiahOfflineDB');
    this.version(1).stores({
      ads: 'id, placement, is_active, priority, deleted_at, updated_at',
      recycle_bin: 'id, table, deleted_at, deleted_by',
      sync_queue: 'id, table, action, syncStatus, clientTimestamp',
      offline_attachments: 'id, linkedTable, linkedEntityId, syncStatus',
      conflicts: 'id, entityType, entityId, resolution',
      auth_sessions: 'key',
      collections: 'name, updated_at',
      audit_logs: 'id, created_at, action',
    });
    this.version(2).stores({
      sync_queue: 'id, table, record_id, action, syncStatus, clientTimestamp',
      conflicts: 'id, table, recordId, resolution',
    });
  }
}

export const localDb = new AlIjtimaiahDexieDB();

/**
 * تصفية وإزالة التعارضات الوهمية من المخزن المحلي (عندما يكون الاختلاف "" مقابل null أو views_count فقط)
 */
export async function purgeFalsePositiveLocalConflicts(): Promise<ConflictRecord[]> {
  try {
    const all = await localDb.conflicts.toArray();
    const falsePositives = all.filter((c) => !c.resolution && isFalsePositiveConflict(c));
    if (falsePositives.length === 0) return [];
    const nowIso = new Date().toISOString();
    for (const fp of falsePositives) {
      fp.resolution = 'use_remote';
      fp.resolvedBy = 'auto_false_positive_filter';
      fp.resolvedAt = nowIso;
      await localDb.conflicts.put(fp).catch(() => {});
    }
    return falsePositives;
  } catch (err) {
    reportIdbError('purgeFalsePositiveLocalConflicts', err);
    return [];
  }
}
