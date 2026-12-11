import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types/database';
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  VIDEO_MAX_FILE_SIZE_BYTES,
  extractSha256FromTags,
  extractThumbnailUrlFromTags,
  findDuplicateMediaGroups,
  formatBytesCompact,
  formatMediaDurationMmSs,
  isDirectVideoUrl,
  isVideoThumbnailMediaItem,
  mergeDedupeTags,
  resolveVideoThumbnailForItem,
  validateMediaFileSelection,
} from './mediaProcessing';

function makeMedia(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: overrides.id || 'm-1',
    title: overrides.title || 'ملف',
    file_name: overrides.file_name || 'clip.mp4',
    file_path: overrides.file_path || 'https://cdn.example.com/media/clip.mp4',
    file_size: overrides.file_size ?? 102400,
    mime_type: overrides.mime_type || 'video/mp4',
    file_extension: overrides.file_extension || 'mp4',
    tags: overrides.tags || [],
    alt_text: overrides.alt_text || '',
    is_archived: overrides.is_archived ?? false,
    created_at: overrides.created_at || '2026-12-01T10:00:00.000Z',
    updated_at: overrides.updated_at || '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('formatBytesCompact and formatMediaDurationMmSs format cleanly', () => {
  assert.equal(formatBytesCompact(512), '512 B');
  assert.equal(formatBytesCompact(4096), '4 KB');
  assert.equal(formatBytesCompact(36 * 1024 * 1024), '36.0 MB');
  assert.equal(formatMediaDurationMmSs(0), '00:00');
  assert.equal(formatMediaDurationMmSs(45), '00:45');
  assert.equal(formatMediaDurationMmSs(125), '02:05');
});

test('isDirectVideoUrl matches MP4/WebM/MOV/M4V direct URLs and rejects YouTube or invalid URLs', () => {
  assert.equal(isDirectVideoUrl('https://cdn.example.com/uploads/reel.mp4?token=123'), true);
  assert.equal(isDirectVideoUrl('/uploads/video.webm'), true);
  assert.equal(isDirectVideoUrl('https://cdn.example.com/clip.MOV'), true);
  assert.equal(isDirectVideoUrl('https://youtu.be/poXbBuCX-Z4'), false);
  assert.equal(isDirectVideoUrl('javascript:alert(1)'), false);
});

test('validateMediaFileSelection enforces 100MB video limit, 15MB default limit, and clear Arabic messages', () => {
  const bigVideo = { name: 'big_reel.mp4', type: 'video/mp4', size: 35 * 1024 * 1024 } as File;
  const okVideo = validateMediaFileSelection(bigVideo);
  assert.equal(okVideo.isValid, true);
  assert.equal(okVideo.kind, 'video');

  const hugeVideo = { name: 'huge.mp4', type: 'video/mp4', size: VIDEO_MAX_FILE_SIZE_BYTES + 10 } as File;
  const badVideo = validateMediaFileSelection(hugeVideo);
  assert.equal(badVideo.isValid, false);
  assert.match(badVideo.error || '', /يتجاوز الحد الأقصى/);

  const tooBigImg = { name: 'poster.png', type: 'image/png', size: DEFAULT_MAX_FILE_SIZE_BYTES + 100 } as File;
  const badImg = validateMediaFileSelection(tooBigImg);
  assert.equal(badImg.isValid, false);

  const wrongKind = { name: 'doc.pdf', type: 'application/pdf', size: 1000 } as File;
  assert.equal(validateMediaFileSelection(wrongKind, { expectedKind: 'image' }).isValid, false);
  assert.equal(validateMediaFileSelection(wrongKind, { expectedKind: 'video' }).isValid, false);
});

test('tag extraction, video thumbnail identification, and tag merging work accurately', () => {
  const tags = mergeDedupeTags(
    ['مرفوعات', 'sha256:abc123', 'thumb_url:https://cdn.example.com/t1.webp'],
    ['sha256:def456', 'مرفوعات', 'video_thumbnail']
  );
  assert.equal(extractSha256FromTags(tags), 'def456');
  assert.equal(extractThumbnailUrlFromTags(tags), 'https://cdn.example.com/t1.webp');
  assert.equal(tags.filter((t) => t === 'مرفوعات').length, 1);

  const thumbItem = makeMedia({
    id: 'thumb-1',
    file_name: 'thumb_clip.webp',
    mime_type: 'image/webp',
    file_extension: 'webp',
    tags: ['video_thumbnail', 'thumb_for:def456'],
  });
  const videoItem = makeMedia({
    id: 'vid-1',
    tags: ['sha256:def456'],
  });
  assert.equal(isVideoThumbnailMediaItem(thumbItem), true);
  assert.equal(isVideoThumbnailMediaItem(videoItem), false);
  assert.equal(resolveVideoThumbnailForItem(videoItem, [videoItem, thumbItem]), thumbItem.file_path);
});

test('findDuplicateMediaGroups identifies duplicates by SHA-256, URL, and filename+size keeping richest record', () => {
  const rich = makeMedia({
    id: 'm-rich',
    title: 'تغطية افتتاح الحاضنة',
    file_name: '1765000000_opening.mp4',
    file_path: 'https://cdn.example.com/uploads/opening_1.mp4',
    file_size: 35000000,
    tags: ['sha256:deadbeef', 'حملات'],
    category_id: 'cat-1',
  });
  const rawStorageDup = makeMedia({
    id: 'm-dup-sha',
    title: '1765000999_opening',
    file_name: '1765000999_opening.mp4',
    file_path: 'https://cdn.example.com/uploads/opening_2.mp4',
    file_size: 35000000,
    tags: ['Storage', 'sha256:deadbeef'],
  });
  const legacyNameSizeDup = makeMedia({
    id: 'm-dup-legacy',
    title: 'opening',
    file_name: '1765001111_abc12_opening.mp4',
    file_path: 'https://cdn.example.com/uploads/opening_3.mp4',
    file_size: 35000000,
    tags: ['Storage'],
  });
  const uniqueDoc = makeMedia({
    id: 'm-doc',
    title: 'التقرير السنوي',
    file_name: 'annual.pdf',
    file_path: 'https://cdn.example.com/uploads/annual.pdf',
    mime_type: 'application/pdf',
    file_extension: 'pdf',
    file_size: 512000,
  });

  const groups = findDuplicateMediaGroups([rawStorageDup, rich, legacyNameSizeDup, uniqueDoc]);
  assert.equal(groups.length, 2);
  const shaGroup = groups.find((g) => g.reason === 'sha256');
  assert.equal(shaGroup?.keepItem.id, 'm-rich');
  assert.deepEqual(shaGroup?.duplicateItems.map((d) => d.id), ['m-dup-sha']);

  const nameSizeGroup = groups.find((g) => g.reason === 'name_and_size');
  assert.ok(nameSizeGroup);
  assert.equal(nameSizeGroup?.duplicateItems.some((d) => d.id === 'm-dup-legacy'), true);

  const randImg1 = makeMedia({
    id: 'img-r1',
    title: 'بنر حملة',
    file_name: '1775580001_ab12c.webp',
    file_path: 'https://cdn.example.com/uploads/1775580001_ab12c.webp',
    mime_type: 'image/webp',
    file_extension: 'webp',
    file_size: 45120,
    tags: ['Storage'],
  });
  const randImg2 = makeMedia({
    id: 'img-r2',
    title: '1775580009_de34f',
    file_name: '1775580009_de34f.webp',
    file_path: 'https://cdn.example.com/uploads/1775580009_de34f.webp',
    mime_type: 'image/webp',
    file_extension: 'webp',
    file_size: 45120,
    tags: ['Storage'],
  });
  const randGroups = findDuplicateMediaGroups([randImg1, randImg2]);
  assert.equal(randGroups.length, 1);
  assert.equal(randGroups[0].reason, 'mime_and_size');
  assert.equal(randGroups[0].keepItem.id, 'img-r1');
  assert.equal(randGroups[0].duplicateItems[0].id, 'img-r2');
});
