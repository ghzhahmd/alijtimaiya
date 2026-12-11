import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRASH_RETENTION_DAYS,
  computeTrashPurgeAfter,
  filterTrashItems,
  formatTrashRemainingLabel,
  getTrashRemainingDays,
  isTrashItemExpired,
  partitionExpiredTrashItems,
  sortTrashItemsNewestFirst,
  TrashItemRecord,
} from './trashHelpers';

describe('trashHelpers (30-day retention)', () => {
  it('computes purge_after strictly 30 days after deleted_at', () => {
    const deletedAt = '2026-12-01T10:00:00.000Z';
    const purgeAfter = computeTrashPurgeAfter(deletedAt);
    const diffDays = (Date.parse(purgeAfter) - Date.parse(deletedAt)) / (24 * 60 * 60 * 1000);
    assert.equal(diffDays, TRASH_RETENTION_DAYS);
  });

  it('partitions active vs expired (> 30 days) items accurately', () => {
    const now = Date.parse('2026-12-31T12:00:00.000Z');
    const items: TrashItemRecord[] = [
      {
        id: '1',
        entity_type: 'awareness_article',
        title: 'مقال محذوف حديثاً',
        deleted_at: '2026-12-20T12:00:00.000Z',
        purge_after: computeTrashPurgeAfter('2026-12-20T12:00:00.000Z'),
        asset_urls: [],
        payload: {},
      },
      {
        id: '2',
        entity_type: 'media',
        title: 'صورة منتهية الصلاحية',
        deleted_at: '2026-11-25T12:00:00.000Z',
        purge_after: computeTrashPurgeAfter('2026-11-25T12:00:00.000Z'),
        asset_urls: ['https://example.com/a.webp'],
        payload: {},
      },
    ];

    const { active, expired } = partitionExpiredTrashItems(items, now);
    assert.equal(active.length, 1);
    assert.equal(active[0].id, '1');
    assert.equal(expired.length, 1);
    assert.equal(expired[0].id, '2');
    assert.equal(isTrashItemExpired(expired[0], now), true);
    assert.equal(getTrashRemainingDays(active[0].purge_after, now), 19);
    assert.equal(formatTrashRemainingLabel(active[0].purge_after, now), 'متبقي 19 يوماً');
    assert.equal(formatTrashRemainingLabel(expired[0].purge_after, now), 'منتهي الصلاحية');
  });

  it('sorts newest deleted first and filters by type & search', () => {
    const items: TrashItemRecord[] = [
      {
        id: 'old',
        entity_type: 'news_ticker',
        title: 'خبر قديم',
        deleted_at: '2026-12-01T00:00:00.000Z',
        purge_after: computeTrashPurgeAfter('2026-12-01T00:00:00.000Z'),
        asset_urls: [],
        payload: {},
      },
      {
        id: 'new-page',
        entity_type: 'page',
        title: 'صفحة المبادرة التنموية',
        deleted_at: '2026-12-08T00:00:00.000Z',
        purge_after: computeTrashPurgeAfter('2026-12-08T00:00:00.000Z'),
        asset_urls: [],
        payload: {},
      },
    ];

    const sorted = sortTrashItemsNewestFirst(items);
    assert.equal(sorted[0].id, 'new-page');

    const pageOnly = filterTrashItems(items, { entityType: 'page', search: 'المبادرة' });
    assert.equal(pageOnly.length, 1);
    assert.equal(pageOnly[0].id, 'new-page');
  });
});
