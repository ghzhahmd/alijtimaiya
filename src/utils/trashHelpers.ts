/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لإدارة سلة المحذوفات المؤقتة (30 يوماً) قبل الحذف النهائي
 */

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type TrashEntityType = 'awareness_article' | 'news_ticker' | 'media' | 'page';

export interface TrashItemRecord<T = Record<string, any>> {
  id: string;
  entity_type: TrashEntityType;
  title: string;
  subtitle?: string;
  deleted_at: string;
  purge_after: string;
  asset_urls: string[];
  payload: T;
  storage_mode?: 'column' | 'archive';
}

export interface TrashEntityMeta {
  label: string;
  pluralLabel: string;
  badgeClass: string;
}

const ENTITY_META_MAP: Record<TrashEntityType, TrashEntityMeta> = {
  awareness_article: {
    label: 'مادة إعلامية',
    pluralLabel: 'المواد الإعلامية',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  news_ticker: {
    label: 'خبر',
    pluralLabel: 'الأخبار',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  media: {
    label: 'ملف وسائط',
    pluralLabel: 'الوسائط',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  page: {
    label: 'صفحة',
    pluralLabel: 'الصفحات',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export function getTrashEntityMeta(type: TrashEntityType): TrashEntityMeta {
  return ENTITY_META_MAP[type] || ENTITY_META_MAP.awareness_article;
}

export function computeTrashPurgeAfter(
  deletedAtIso: string,
  retentionDays: number = TRASH_RETENTION_DAYS
): string {
  const parsed = Date.parse(deletedAtIso);
  const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
  const safeDays = Math.max(1, Math.floor(retentionDays));
  return new Date(baseMs + safeDays * 24 * 60 * 60 * 1000).toISOString();
}

export function getTrashRemainingDays(purgeAfterIso: string, nowMs: number = Date.now()): number {
  const purgeMs = Date.parse(purgeAfterIso);
  if (!Number.isFinite(purgeMs)) return 0;
  const diff = purgeMs - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function formatTrashRemainingLabel(purgeAfterIso: string, nowMs: number = Date.now()): string {
  const purgeMs = Date.parse(purgeAfterIso);
  if (!Number.isFinite(purgeMs) || purgeMs <= nowMs) {
    return 'منتهي الصلاحية';
  }
  const days = getTrashRemainingDays(purgeAfterIso, nowMs);
  if (days <= 1) return 'ينتهي خلال 24 ساعة';
  if (days === 2) return 'متبقي يومان';
  if (days <= 10) return `متبقي ${days} أيام`;
  return `متبقي ${days} يوماً`;
}

export function isTrashItemExpired(
  item: Pick<TrashItemRecord, 'deleted_at' | 'purge_after'>,
  nowMs: number = Date.now()
): boolean {
  const purgeIso = item.purge_after || computeTrashPurgeAfter(item.deleted_at);
  const purgeMs = Date.parse(purgeIso);
  if (!Number.isFinite(purgeMs)) return false;
  return purgeMs <= nowMs;
}

export function partitionExpiredTrashItems<T extends TrashItemRecord>(
  items: ReadonlyArray<T>,
  nowMs: number = Date.now()
): { active: T[]; expired: T[] } {
  const active: T[] = [];
  const expired: T[] = [];
  for (const item of items) {
    if (!item || !item.id) continue;
    if (isTrashItemExpired(item, nowMs)) {
      expired.push(item);
    } else {
      active.push(item);
    }
  }
  return { active, expired };
}

export function sortTrashItemsNewestFirst<T extends Pick<TrashItemRecord, 'deleted_at'>>(
  items: ReadonlyArray<T>
): T[] {
  return [...items].sort((a, b) => {
    const tA = Date.parse(a.deleted_at || '') || 0;
    const tB = Date.parse(b.deleted_at || '') || 0;
    return tB - tA;
  });
}

export function filterTrashItems<T extends TrashItemRecord>(
  items: ReadonlyArray<T>,
  filter?: { entityType?: TrashEntityType | 'all'; search?: string }
): T[] {
  let list = sortTrashItemsNewestFirst(items);
  if (filter?.entityType && filter.entityType !== 'all') {
    list = list.filter((item) => item.entity_type === filter.entityType);
  }
  const q = String(filter?.search || '').trim().toLowerCase();
  if (q) {
    list = list.filter(
      (item) =>
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.subtitle || '').toLowerCase().includes(q)
    );
  }
  return list;
}
