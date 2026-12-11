import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  collectActiveAssetReferenceKeys,
  collectEntityAssetUrls,
  extractStorageObjectKey,
  filterOrphanedStorageUrls,
  matchesLinkedNewsTickerItem,
  normalizeAssetUrlKey,
} from './mediaCleanup';

describe('mediaCleanup', () => {
  it('extracts canonical Supabase Storage bucket and path cleanly', () => {
    const key = extractStorageObjectKey(
      'https://demo.supabase.co/storage/v1/object/public/media-assets/folder/my%20photo.jpg?t=123'
    );
    assert.deepEqual(key, {
      bucket: 'media-assets',
      objectPath: 'folder/my photo.jpg',
      canonical: 'storage:media-assets/folder/my photo.jpg',
    });
  });

  it('ignores protected static platform logos and data URIs', () => {
    assert.equal(normalizeAssetUrlKey('/logo-reform.svg'), '');
    assert.equal(normalizeAssetUrlKey('/logo-alijtimaiah.png'), '');
    assert.equal(normalizeAssetUrlKey('data:image/png;base64,AAA'), '');
  });

  it('prevents deleting a storage file still referenced by another article or author_avatar or site logo', () => {
    const sharedStorageUrl =
      'https://demo.supabase.co/storage/v1/object/public/media/shared-cover.jpg';
    const authorAvatarUrl =
      'https://demo.supabase.co/storage/v1/object/public/media/author-avatar.jpg';
    const orphanUrl =
      'https://demo.supabase.co/storage/v1/object/public/media/orphan-article.jpg';

    const activeRefs = collectActiveAssetReferenceKeys({
      siteSettingsValue: {
        logo_url: 'https://demo.supabase.co/storage/v1/object/public/media/brand-logo.png',
      },
      awarenessArticles: [
        {
          id: 'art-other',
          image_url: sharedStorageUrl,
          author_avatar: authorAvatarUrl,
        },
      ],
    });

    const candidates = [sharedStorageUrl, authorAvatarUrl, orphanUrl];
    const orphaned = filterOrphanedStorageUrls(candidates, activeRefs);
    assert.deepEqual(orphaned, [orphanUrl]);
  });

  it('collects image arrays and cover fields without including author_avatar by default', () => {
    const urls = collectEntityAssetUrls({
      image_url: 'https://demo.supabase.co/storage/v1/object/public/media/main.jpg',
      images: [
        'https://demo.supabase.co/storage/v1/object/public/media/main.jpg',
        'https://demo.supabase.co/storage/v1/object/public/media/extra.jpg',
      ],
      author_avatar: 'https://demo.supabase.co/storage/v1/object/public/media/avatar.jpg',
    });
    assert.equal(urls.length, 2);
    assert.ok(urls[0].endsWith('main.jpg'));
    assert.ok(urls[1].endsWith('extra.jpg'));
  });

  it('matches linked news_ticker items by target_id or route path', () => {
    assert.equal(
      matchesLinkedNewsTickerItem(
        { id: 't1', target_id: 'camp-uuid-1', action_url: '#showcase-section' },
        'camp-uuid-1'
      ),
      true
    );
    assert.equal(
      matchesLinkedNewsTickerItem(
        { id: 't2', action_url: '/campaign/14' },
        'camp-uuid-2',
        { entityPrefix: 'campaign', shareId: 14 }
      ),
      true
    );
    assert.equal(
      matchesLinkedNewsTickerItem(
        { id: 't3', action_url: '/campaign/145' },
        'camp-uuid-2',
        { entityPrefix: 'campaign', shareId: 14 }
      ),
      false
    );
  });
});
