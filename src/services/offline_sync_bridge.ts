/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * الجسر الكسول لمحرك المزامنة (Lazy Offline Sync Bridge)
 * يؤخر تحميل offline_sync.ts الثقيلة من حزمة البداية (Entry Bundle)
 * مع ضمان عمل كافة استدعاءات الطابور والمرفقات والمزامنة بشكل متطابق وآمن.
 */

import type { OfflineAttachment, OfflineRecord } from '../types/phase3';

type OfflineSyncModule = typeof import('./offline_sync');
let cachedPromise: Promise<OfflineSyncModule> | null = null;

function loadOfflineSync(): Promise<OfflineSyncModule> {
  if (!cachedPromise) {
    cachedPromise = import('./offline_sync');
  }
  return cachedPromise;
}

export const offlineSync = {
  queueOfflineAction<T extends Record<string, any>>(
    table: string,
    action: 'insert' | 'update' | 'delete',
    data: T,
    options?: { baseSnapshot?: any; baseUpdatedAt?: string }
  ): Promise<OfflineRecord<T>> {
    return loadOfflineSync().then((m) =>
      m.offlineSync.queueOfflineAction(table, action, data, options)
    );
  },

  saveOfflineAttachment(
    file: File,
    linkedTable: string,
    linkedEntityId: string
  ): Promise<OfflineAttachment> {
    return loadOfflineSync().then((m) =>
      m.offlineSync.saveOfflineAttachment(file, linkedTable, linkedEntityId)
    );
  },

  triggerAutoSync(): Promise<{ syncedCount: number; conflictCount: number; failedCount?: number }> {
    return loadOfflineSync().then((m) => m.offlineSync.triggerAutoSync());
  },

  pullRemoteUpdates(
    specificTable?: string,
    providedSupabase?: any
  ): Promise<{ updatedTables: string[]; hadErrors: boolean }> {
    return loadOfflineSync().then((m) =>
      m.offlineSync.pullRemoteUpdates(specificTable, providedSupabase)
    );
  },

  notifyExternalRestore(): void {
    void loadOfflineSync().then((m) => m.offlineSync.notifyExternalRestore());
  },

  subscribeSyncUpdates(callback: () => void): () => void {
    let innerUnsub: (() => void) | null = null;
    let cancelled = false;
    void loadOfflineSync().then((m) => {
      if (cancelled) return;
      innerUnsub = m.offlineSync.subscribeSyncUpdates(callback);
    });
    return () => {
      cancelled = true;
      if (innerUnsub) innerUnsub();
    };
  },

  subscribeNetwork(callback: (isOnline: boolean) => void): () => void {
    let innerUnsub: (() => void) | null = null;
    let cancelled = false;
    void loadOfflineSync().then((m) => {
      if (cancelled) return;
      innerUnsub = m.offlineSync.subscribeNetwork(callback);
    });
    return () => {
      cancelled = true;
      if (innerUnsub) innerUnsub();
    };
  },
};
