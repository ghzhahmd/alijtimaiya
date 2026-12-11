import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignSequentialShareIds,
  buildReelShareUrl,
  buildShortSharePath,
  buildShortShareUrl,
  matchesShareIdentifier,
} from './shareLinks';

test('buildReelShareUrl and buildShortShareUrl use official https://alijtimaiya.com domain and clean internal paths', () => {
  assert.equal(buildReelShareUrl({ id: 'abc-123', share_id: 7 }), 'https://alijtimaiya.com/reels/7');
  assert.equal(buildReelShareUrl('reel-xyz'), 'https://alijtimaiya.com/reels/reel-xyz');
  assert.equal(buildShortShareUrl('media', { id: 'abc-123', share_id: 7 }), 'https://alijtimaiya.com/media/7');
  assert.equal(buildShortSharePath('media', { id: 'abc-123', share_id: 7 }), '/media/7');
});

test('assignSequentialShareIds preserves existing share_ids and assigns stable order', () => {
  const items = assignSequentialShareIds([
    { id: 'b', created_at: '2026-01-02T00:00:00Z' },
    { id: 'a', created_at: '2026-01-01T00:00:00Z', share_id: 5 },
    { id: 'c', created_at: '2026-01-03T00:00:00Z' },
  ]);
  assert.equal(items.find((x) => x.id === 'a')?.share_id, 5);
  assert.equal(items.find((x) => x.id === 'b')?.share_id, 1);
  assert.equal(items.find((x) => x.id === 'c')?.share_id, 2);
});

test('matchesShareIdentifier matches numeric share_id, full id, and slug', () => {
  const item = { id: 'uuid-987654-full', share_id: 12, slug: 'my-reel' };
  assert.equal(matchesShareIdentifier(item, '12'), true);
  assert.equal(matchesShareIdentifier(item, 'uuid-987654-full'), true);
  assert.equal(matchesShareIdentifier(item, 'my-reel'), true);
  assert.equal(matchesShareIdentifier(item, '99'), false);
});
