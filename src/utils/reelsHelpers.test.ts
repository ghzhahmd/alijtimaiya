import test from 'node:test';
import assert from 'node:assert/strict';
import type { AwarenessArticle } from '../types/phase2';
import {
  buildYouTubePlayerCommand,
  clampSeekSeconds,
  computeSeekRatioFromClientX,
  extractReelYouTubeId,
  formatReelSeconds,
  getYouTubePlayerEmbedUrl,
  isExplicitReelArticle,
  isSafeMediaHref,
  normalizeReelDurationInput,
  resolveReelMediaSource,
  resolveReelThumbFallbackUrl,
  resolveReelThumbUrl,
  resolveReelVideos,
  resolveRegularVideos,
} from './reelsHelpers';

function makeVideo(overrides: Partial<AwarenessArticle> = {}): AwarenessArticle {
  return {
    id: overrides.id || 'vid-1',
    title: overrides.title || 'فيديو توعوي',
    slug: overrides.slug || 'vid-1',
    type: overrides.type || 'video',
    category: overrides.category || 'توعية',
    excerpt: '',
    content: '',
    media_url: overrides.media_url ?? 'https://youtu.be/poXbBuCX-Z4',
    image_url: overrides.image_url ?? '',
    thumbnail_url: overrides.thumbnail_url ?? '',
    published_at: overrides.published_at || '2026-12-01T10:00:00.000Z',
    is_published: overrides.is_published !== undefined ? overrides.is_published : true,
    is_visible: overrides.is_visible !== undefined ? overrides.is_visible : true,
    views_count: overrides.views_count ?? 120,
    ...overrides,
  };
}

test('extractReelYouTubeId parses standard watch, short youtu.be, and youtube.com/shorts URLs', () => {
  assert.equal(extractReelYouTubeId('https://youtu.be/poXbBuCX-Z4'), 'poXbBuCX-Z4');
  assert.equal(
    extractReelYouTubeId('https://www.youtube.com/shorts/4iKlWC3ueJo?feature=share'),
    '4iKlWC3ueJo'
  );
  assert.equal(
    extractReelYouTubeId('https://www.youtube.com/watch?v=Mde_LD5K9Qg&t=5s'),
    'Mde_LD5K9Qg'
  );
  assert.equal(extractReelYouTubeId('javascript:alert(1)'), null);
  assert.equal(extractReelYouTubeId(''), null);
});

test('isSafeMediaHref rejects dangerous protocols and accepts relative or http(s) URLs', () => {
  assert.equal(isSafeMediaHref('https://cdn.example.com/clip.mp4'), true);
  assert.equal(isSafeMediaHref('/uploads/clip.mp4'), true);
  assert.equal(isSafeMediaHref('javascript:alert(1)'), false);
  assert.equal(isSafeMediaHref('//evil.example.com/a.mp4'), false);
  assert.equal(isSafeMediaHref('data:text/html,<script>'), false);
});

test('resolveReelMediaSource distinguishes YouTube vs direct MP4 vs unsafe links', () => {
  const yt = resolveReelMediaSource(makeVideo({ media_url: 'https://www.youtube.com/shorts/4iKlWC3ueJo' }));
  assert.equal(yt.kind, 'youtube');
  if (yt.kind === 'youtube') {
    assert.equal(yt.youtubeId, '4iKlWC3ueJo');
    assert.equal(yt.embedBaseUrl, 'https://www.youtube.com/embed/4iKlWC3ueJo');
  }

  const mp4 = resolveReelMediaSource(makeVideo({ media_url: 'https://cdn.example.com/reel.mp4' }));
  assert.deepEqual(mp4, { kind: 'video', src: 'https://cdn.example.com/reel.mp4' });

  const bad = resolveReelMediaSource(makeVideo({ media_url: 'javascript:void(0)' }));
  assert.deepEqual(bad, { kind: 'none' });
});

test('getYouTubePlayerEmbedUrl enables jsapi and respects active/muted flags', () => {
  const url = getYouTubePlayerEmbedUrl('poXbBuCX-Z4', { active: true, muted: true });
  assert.match(url, /enablejsapi=1/);
  assert.match(url, /autoplay=1/);
  assert.match(url, /mute=1/);
  assert.match(url, /playsinline=1/);

  const inactive = getYouTubePlayerEmbedUrl('poXbBuCX-Z4', { active: false, muted: false });
  assert.match(inactive, /autoplay=0/);
  assert.match(inactive, /mute=0/);
});

test('resolveReelVideos strictly isolates explicit reels and returns [] when only regular videos exist', () => {
  const v1 = makeVideo({ id: 'v1', media_url: 'https://youtu.be/poXbBuCX-Z4' });
  const v2 = makeVideo({ id: 'v2', media_url: 'https://www.youtube.com/shorts/4iKlWC3ueJo' });
  const v3 = makeVideo({ id: 'v3', is_published: false, media_url: 'https://www.youtube.com/shorts/Mde_LD5K9Qg' });

  // Case A: explicit shorts exist -> returns only active explicit reels/shorts
  const explicitOnly = resolveReelVideos([v1, v2, v3]);
  assert.deepEqual(explicitOnly.map((x) => x.id), ['v2']);

  // Case B: only regular landscape videos exist (no explicit reels) -> MUST return [] (zero duplication)
  const v4 = makeVideo({ id: 'v4', is_reel: false, media_url: 'https://youtu.be/Mde_LD5K9Qg' });
  assert.deepEqual(resolveReelVideos([v1, v4]), []);

  // Case C: explicit is_reel flag classifies regular YouTube or uploaded MP4 as reel
  const v1Tagged = makeVideo({ id: 'v1', is_reel: true, media_url: 'https://youtu.be/poXbBuCX-Z4' });
  const taggedList = resolveReelVideos([v1Tagged, v4]);
  assert.deepEqual(taggedList.map((x) => x.id), ['v1']);

  // Case D: zero videos -> empty array
  assert.deepEqual(resolveReelVideos([]), []);

  // Case E: regular videos helper excludes explicit reels strictly
  const mixed = [v1, v1Tagged, v2, v4];
  const regular = resolveRegularVideos([v1, v2, v4]);
  assert.deepEqual(regular.map((x) => x.id), ['v1', 'v4']);
  assert.deepEqual(resolveRegularVideos(mixed).map((x) => x.id), ['v1', 'v4']);
});

test('isExplicitReelArticle checks is_reel flag, shorts URL, and hashtags', () => {
  assert.equal(isExplicitReelArticle(makeVideo({ is_reel: true })), true);
  assert.equal(isExplicitReelArticle(makeVideo({ is_reel: false, media_url: 'https://www.youtube.com/shorts/4iKlWC3ueJo' })), false);
  assert.equal(isExplicitReelArticle(makeVideo({ hashtags: ['ريلز', 'مبادرة'] })), true);
  assert.equal(isExplicitReelArticle(makeVideo({ hashtags: ['تقرير'] })), false);
  assert.equal(normalizeReelDurationInput('  00:45 '), '00:45');
});

test('resolveReelThumbUrl prefers maxresdefault and resolveReelThumbFallbackUrl steps through hqdefault -> mqdefault', () => {
  const thumb = resolveReelThumbUrl(makeVideo({ media_url: 'https://youtu.be/poXbBuCX-Z4', image_url: '' }));
  assert.equal(thumb, 'https://img.youtube.com/vi/poXbBuCX-Z4/maxresdefault.jpg');

  const upgraded = resolveReelThumbUrl(
    makeVideo({
      media_url: 'https://www.youtube.com/shorts/4iKlWC3ueJo',
      image_url: 'https://i.ytimg.com/vi/4iKlWC3ueJo/hqdefault.jpg',
    })
  );
  assert.equal(upgraded, 'https://img.youtube.com/vi/4iKlWC3ueJo/maxresdefault.jpg');

  const step1 = resolveReelThumbFallbackUrl(upgraded, 'https://www.youtube.com/shorts/4iKlWC3ueJo');
  assert.equal(step1, 'https://img.youtube.com/vi/4iKlWC3ueJo/hqdefault.jpg');
  const step2 = resolveReelThumbFallbackUrl(step1, 'https://www.youtube.com/shorts/4iKlWC3ueJo');
  assert.equal(step2, 'https://img.youtube.com/vi/4iKlWC3ueJo/mqdefault.jpg');
  assert.equal(resolveReelThumbFallbackUrl(step2, 'https://www.youtube.com/shorts/4iKlWC3ueJo'), '');

  assert.equal(formatReelSeconds(65), '1:05');
  assert.equal(formatReelSeconds(-3), '0:00');
  assert.equal(
    buildYouTubePlayerCommand('playVideo'),
    '{"event":"command","func":"playVideo","args":[]}'
  );
  assert.equal(
    buildYouTubePlayerCommand('seekTo', [25, true]),
    '{"event":"command","func":"seekTo","args":[25,true]}'
  );
  assert.equal(
    buildYouTubePlayerCommand('setVolume', [100]),
    '{"event":"command","func":"setVolume","args":[100]}'
  );

  assert.equal(clampSeekSeconds(-5, 60), 0);
  assert.equal(clampSeekSeconds(75, 60), 60);
  assert.equal(clampSeekSeconds(22, 60), 22);
  assert.equal(clampSeekSeconds(10, 0), 10);

  assert.equal(computeSeekRatioFromClientX(150, 100, 200), 0.25);
  assert.equal(computeSeekRatioFromClientX(50, 100, 200), 0);
  assert.equal(computeSeekRatioFromClientX(350, 100, 200), 1);
  assert.equal(computeSeekRatioFromClientX(150, 100, 0), 0);
});

