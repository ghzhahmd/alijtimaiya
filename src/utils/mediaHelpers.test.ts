import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVisibleMediaStats,
  filterMediaItems,
  isVideoThumbnailMediaCandidate,
  mergeMediaCollections,
} from './mediaHelpers';
import type { MediaItem } from '../types/database';

describe('mediaHelpers integrity, sorting, and thumbnail filtering', () => {
  it('never lets raw Storage scan overwrite DB title/metadata even when DB item has empty tags', () => {
    const dbItem: MediaItem = {
      id: '11111111-1111-4111-8111-111111111111',
      title: 'حفل افتتاح المبادرة التنموية',
      file_name: 'git9c_1796783433851.mp4',
      file_path: 'https://cdn.example.com/uploads/git9c_1796783433851.mp4',
      file_size: 1956000,
      mime_type: 'video/mp4',
      file_extension: 'mp4',
      category_id: 'cat-1',
      tags: [],
      alt_text: 'حفل افتتاح',
      is_archived: false,
      created_at: '2026-12-09T10:00:00.000Z',
      updated_at: '2026-12-09T10:00:00.000Z',
    };

    const rawStorageItem: MediaItem = {
      id: '22222222-2222-4222-8222-222222222222',
      title: 'git9c_1796783433851',
      file_name: 'git9c_1796783433851.mp4',
      file_path: 'https://cdn.example.com/uploads/git9c_1796783433851.mp4',
      file_size: 1956000,
      mime_type: 'video/mp4',
      file_extension: 'mp4',
      tags: ['Storage'],
      alt_text: 'git9c_1796783433851.mp4',
      is_archived: false,
      created_at: '2026-12-09T09:00:00.000Z',
      updated_at: '2026-12-09T09:00:00.000Z',
    };

    const merged = mergeMediaCollections([], [dbItem, rawStorageItem]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].title, 'حفل افتتاح المبادرة التنموية');
    assert.equal(merged[0].category_id, 'cat-1');
  });

  it('hides video cover thumbnails from all and image filters & stats.total while keeping thumbnails filter', () => {
    const items: MediaItem[] = [
      {
        id: 'img-1',
        title: 'صورة ميدانية',
        file_name: 'field.webp',
        file_path: 'https://cdn.example.com/field.webp',
        file_size: 50000,
        mime_type: 'image/webp',
        file_extension: 'webp',
        tags: ['مرفوعات'],
        is_archived: false,
        created_at: '2026-12-08T10:00:00.000Z',
        updated_at: '2026-12-08T10:00:00.000Z',
      },
      {
        id: 'thumb-1',
        title: 'غلاف: تجريبي',
        file_name: 'thumb_demo.webp',
        file_path: 'https://cdn.example.com/thumb_demo.webp',
        file_size: 2048,
        mime_type: 'image/webp',
        file_extension: 'webp',
        tags: ['Storage'],
        is_archived: false,
        created_at: '2026-12-09T11:00:00.000Z',
        updated_at: '2026-12-09T11:00:00.000Z',
      },
      {
        id: 'vid-1',
        title: 'فيديو تجريبي',
        file_name: 'demo.mp4',
        file_path: 'https://cdn.example.com/demo.mp4',
        file_size: 2000000,
        mime_type: 'video/mp4',
        file_extension: 'mp4',
        tags: ['مرفوعات'],
        is_archived: false,
        created_at: '2026-12-09T12:00:00.000Z',
        updated_at: '2026-12-09T12:00:00.000Z',
      },
    ];

    assert.equal(isVideoThumbnailMediaCandidate(items[1]), true);
    const allFiltered = filterMediaItems(items, { type: 'all' });
    assert.deepEqual(allFiltered.map((x) => x.id), ['vid-1', 'img-1']);

    const imgFiltered = filterMediaItems(items, { type: 'image' });
    assert.deepEqual(imgFiltered.map((x) => x.id), ['img-1']);

    const thumbFiltered = filterMediaItems(items, { type: 'thumbnails' });
    assert.deepEqual(thumbFiltered.map((x) => x.id), ['thumb-1']);

    const stats = computeVisibleMediaStats(items);
    assert.deepEqual(stats, { total: 2, images: 1, documents: 0, av: 1 });
  });
});
