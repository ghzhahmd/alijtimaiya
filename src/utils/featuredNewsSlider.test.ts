import test from 'node:test';
import assert from 'node:assert/strict';
import type { AwarenessArticle, NewsTickerItem } from '../types/phase2';
import {
  buildFeaturedNewsSlides,
  formatArabicNewsDate,
  isArticleEnabledForFeatured,
  isArticleEnabledForTicker,
  isPlaceholderDefaultTickerItem,
  resolveSlideImageFromArticle,
  resolveTickerSlideAction,
  resolveYouTubeFallbackUrl,
  stepCarouselIndex,
  upgradeYouTubeThumbnailUrl,
} from './featuredNewsSlider';

const makeArticle = (overrides: Partial<AwarenessArticle> = {}): AwarenessArticle => ({
  id: 'art-1',
  title: 'خبر توعوي منشور',
  slug: 'news-1',
  type: 'article',
  category: 'أخبار المنصة',
  excerpt: 'ملخص الخبر الرئيسي.',
  content: 'المحتوى الكامل للخبر.',
  image_url: 'https://cdn.example.com/news-1.jpg',
  published_at: '2026-11-30T10:00:00Z',
  is_published: true,
  is_visible: true,
  is_featured: false,
  views_count: 10,
  ...overrides,
});

const makeTickerItem = (overrides: Partial<NewsTickerItem> = {}): NewsTickerItem => ({
  id: 'custom-ticker-1',
  title: 'بيان رسمي جديد من منصة الاجتماعية',
  summary: 'تفاصيل البيان الرسمي المنشور.',
  category: 'news',
  badge_text: 'خبر عاجل',
  image_url: 'https://cdn.example.com/ticker-1.jpg',
  action_url: '/impact',
  is_active: true,
  is_visible: true,
  is_auto_generated: false,
  priority: 5,
  created_at: '2026-12-01T08:00:00Z',
  updated_at: '2026-12-01T08:00:00Z',
  ...overrides,
});

test('buildFeaturedNewsSlides filters unpublished, hidden, or show_in_featured=false articles and ranks featured + images first', () => {
  const articles: AwarenessArticle[] = [
    makeArticle({ id: 'hidden', title: 'مخفي', is_visible: false }),
    makeArticle({ id: 'draft', title: 'مسودة', is_published: false }),
    makeArticle({ id: 'opted-out', title: 'مستبعد من الخبر الرئيسي', show_in_featured: false }),
    makeArticle({
      id: 'no-img',
      title: 'مقال بدون صورة',
      image_url: '',
      published_at: '2026-12-02T00:00:00Z',
    }),
    makeArticle({
      id: 'with-img',
      title: 'مقال بصورة عريضة',
      image_url: 'https://cdn.example.com/wide.jpg',
      published_at: '2026-11-29T00:00:00Z',
    }),
    makeArticle({
      id: 'featured',
      title: 'الخبر الرئيسي المميز',
      is_featured: true,
      image_url: 'https://cdn.example.com/lead.jpg',
      published_at: '2026-11-25T00:00:00Z',
    }),
  ];

  const slides = buildFeaturedNewsSlides({ articles });
  assert.equal(slides.length, 3);
  assert.equal(slides[0].id, 'art-featured');
  assert.equal(slides[1].id, 'art-with-img');
  assert.equal(slides[2].id, 'art-no-img');
  assert.equal(slides.some((s) => s.id === 'art-opted-out'), false);
});

test('isArticleEnabledForFeatured defaults to true and isArticleEnabledForTicker defaults to false', () => {
  assert.equal(isArticleEnabledForFeatured({}), true);
  assert.equal(isArticleEnabledForFeatured({ show_in_featured: true }), true);
  assert.equal(isArticleEnabledForFeatured({ show_in_featured: false }), false);

  assert.equal(isArticleEnabledForTicker({}), false);
  assert.equal(isArticleEnabledForTicker({ show_in_ticker: false }), false);
  assert.equal(isArticleEnabledForTicker({ show_in_ticker: true }), true);
});

test('buildFeaturedNewsSlides enforces show_in_featured=true + valid non-logo image for news_ticker items and excludes static defaults', () => {
  const defaultPlaceholder = makeTickerItem({
    id: 'ticker-1-platform-launch',
    title: 'تدشين منصة «الاجتماعية»',
    image_url: '/logo-reform.svg',
    show_in_featured: true,
    priority: 10,
  });
  const notOptedInTicker = makeTickerItem({
    id: 'ticker-no-flag',
    title: 'خبر بشريط فقط بدون تفعيل للخبر الرئيسي',
    image_url: 'https://cdn.example.com/field-2.jpg',
    show_in_featured: false,
    priority: 9,
  });
  const noImageTicker = makeTickerItem({
    id: 'ticker-no-img',
    title: 'خبر مفعل للرئيسية بدون صورة حقيقية',
    image_url: '/logo-reform.svg',
    show_in_featured: true,
    priority: 9,
  });
  const customNewsTicker = makeTickerItem({
    id: 'ticker-custom-99',
    title: 'تحديث ميداني مباشر من الميدان',
    image_url: 'https://cdn.example.com/field.jpg',
    show_in_featured: true,
    priority: 9,
  });

  assert.equal(isPlaceholderDefaultTickerItem(defaultPlaceholder), true);
  assert.equal(isPlaceholderDefaultTickerItem(customNewsTicker), false);

  const slides = buildFeaturedNewsSlides({
    articles: [makeArticle({ id: 'a1', title: 'تقرير مصور' })],
    newsTickerItems: [defaultPlaceholder, notOptedInTicker, noImageTicker, customNewsTicker],
  });

  assert.equal(slides.length, 2);
  assert.equal(slides.some((s) => s.id === 'ticker-ticker-1-platform-launch'), false);
  assert.equal(slides.some((s) => s.id === 'ticker-ticker-no-flag'), false);
  assert.equal(slides.some((s) => s.id === 'ticker-ticker-no-img'), false);
  assert.equal(slides[0].id, 'ticker-ticker-custom-99');

  // Also test hydration via settings.item_show_featured backup map
  const settingsFlagSlides = buildFeaturedNewsSlides({
    articles: [],
    newsTickerItems: [makeTickerItem({ id: 'mapped-1', image_url: 'https://cdn.example.com/ok.jpg' })],
    newsTickerSettings: { item_show_featured: { 'mapped-1': true } },
  });
  assert.equal(settingsFlagSlides.length, 1);
  assert.equal(settingsFlagSlides[0].id, 'ticker-mapped-1');
});

test('resolveSlideImageFromArticle upgrades YouTube thumbnails to 16:9 maxresdefault and provides mqdefault fallback', () => {
  const ytVideo = makeArticle({
    type: 'video',
    image_url: '',
    media_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  });
  const slideImg = resolveSlideImageFromArticle(ytVideo);
  assert.equal(slideImg, 'https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');
  assert.equal(
    resolveYouTubeFallbackUrl(slideImg, ytVideo.media_url),
    'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg'
  );
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg'),
    'https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg'
  );
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg', 'maxresdefault'),
    'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg'
  );

  const logoOnly = makeArticle({
    type: 'infographic',
    image_url: '/logo-reform.svg',
    media_url: '',
  });
  assert.equal(resolveSlideImageFromArticle(logoOnly), '');
});

test('stepCarouselIndex wraps cleanly in both directions', () => {
  assert.equal(stepCarouselIndex(0, 4, 'next'), 1);
  assert.equal(stepCarouselIndex(3, 4, 'next'), 0);
  assert.equal(stepCarouselIndex(0, 4, 'prev'), 3);
  assert.equal(stepCarouselIndex(2, 4, 'prev'), 1);
  assert.equal(stepCarouselIndex(0, 1, 'next'), 0);
  assert.equal(stepCarouselIndex(0, 0, 'prev'), 0);
});

test('resolveTickerSlideAction routes linked articles, hashes, internal paths, and rejects legacy /page/about', () => {
  const linkedArt = makeArticle({ id: 'art-42', slug: 'slug-42', share_id: 42 });

  const act1 = resolveTickerSlideAction(
    makeTickerItem({ action_url: '/media/42' }),
    [linkedArt]
  );
  assert.equal(act1.kind, 'article');

  const act2 = resolveTickerSlideAction(
    makeTickerItem({ action_url: '#showcase-section' }),
    [linkedArt]
  );
  assert.deepEqual(act2, { kind: 'scroll', selector: '#showcase-section' });

  const act3 = resolveTickerSlideAction(
    makeTickerItem({ action_url: '/impact' }),
    [linkedArt]
  );
  assert.deepEqual(act3, { kind: 'navigate', path: '/impact' });

  const legacyAbout = resolveTickerSlideAction(
    makeTickerItem({ id: 'legacy-1', action_url: '/page/about', category: 'news' }),
    [linkedArt]
  );
  assert.equal(legacyAbout.kind, 'modal');

  const fallbackTicker = makeTickerItem({ action_url: 'https://example.org/story' });
  const act4 = resolveTickerSlideAction(fallbackTicker, [linkedArt]);
  assert.equal(act4.kind, 'modal');
});

test('formatArabicNewsDate handles valid and invalid dates gracefully', () => {
  const valid = formatArabicNewsDate('2026-11-30T10:00:00Z');
  assert.ok(valid.length > 0 && valid !== 'تحديث معتمد');
  assert.equal(formatArabicNewsDate(''), 'تحديث معتمد');
  assert.equal(formatArabicNewsDate('invalid-date'), 'تحديث معتمد');
});

test('buildFeaturedNewsSlides preserves priority=5 news_ticker item with show_in_featured=true ahead of regular articles and normalizes actionUrl', () => {
  const articles: AwarenessArticle[] = Array.from({ length: 8 }, (_, idx) =>
    makeArticle({
      id: `art-${idx + 1}`,
      title: `مقال عادي رقم ${idx + 1}`,
      is_featured: false,
      published_at: `2026-12-10T0${idx}:00:00Z`,
    })
  );

  const tickerHero = makeTickerItem({
    id: 'taiz-hero',
    title: 'استشهاد البطل محمد محمود مطهر في جبهة تعز',
    priority: 5,
    show_in_featured: true,
    image_url: 'https://cdn.example.com/1796940555546_nz2se.webp',
    action_url: 'news-events/',
    created_at: '2026-12-10T22:10:00Z',
    updated_at: '2026-12-10T22:13:00Z',
  });

  const slides = buildFeaturedNewsSlides({
    articles,
    newsTickerItems: [tickerHero],
    maxSlides: 6,
    nowMs: Date.parse('2026-12-10T22:15:00Z'),
  });

  assert.equal(slides.length, 6);
  assert.equal(slides[0].id, 'ticker-taiz-hero');
  assert.equal(slides[0].isFeatured, true);
  assert.equal(slides[0].actionUrl, '/news-events');
  assert.equal(slides[0].imageUrl, 'https://cdn.example.com/1796940555546_nz2se.webp');
});

