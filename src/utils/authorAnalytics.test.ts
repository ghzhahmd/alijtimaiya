import test from 'node:test';
import assert from 'node:assert/strict';
import type { AwarenessArticle, NewsTickerItem } from '../types/phase2';
import {
  applyAuthorFollowToggle,
  buildTickerArticlesEntries,
  computeAllAuthorSummaries,
  computeAuthorStats,
  normalizeAuthorKey,
  resolveArticleAuthorName,
} from './authorAnalytics';
import { normalizeEditorialHashtags } from './editorialContent';

const makeArticle = (overrides: Partial<AwarenessArticle> = {}): AwarenessArticle => ({
  id: 'art-1',
  title: 'مقال تحليلي أول',
  slug: 'art-1',
  type: 'article',
  category: 'كتابات',
  author: 'أحمد العلي',
  excerpt: 'ملخص المقال التحليلي.',
  content: 'نص المقال الكامل.',
  image_url: 'https://cdn.example.com/cover.jpg',
  published_at: '2026-12-01T10:00:00Z',
  is_published: true,
  is_visible: true,
  is_featured: false,
  views_count: 100,
  ...overrides,
});

test('normalizeAuthorKey and resolveArticleAuthorName collapse whitespace cleanly', () => {
  assert.equal(normalizeAuthorKey('  د.   يحيى  الأحمدي  '), 'د. يحيى الأحمدي');
  assert.equal(resolveArticleAuthorName({ author: '  سارة محمد ', author_name: 'بديل' }), 'سارة محمد');
  assert.equal(resolveArticleAuthorName({ author: '', author_name: '  المركز الإعلامي ' }), 'المركز الإعلامي');
});

test('computeAuthorStats aggregates purely from visible published articles with real metrics', () => {
  const articles: AwarenessArticle[] = [
    makeArticle({
      id: 'a1',
      author: 'د. يحيى الأحمدي',
      author_avatar: 'https://cdn.example.com/yahya.jpg',
      author_role: 'كاتب وباحث اجتماعي',
      views_count: 350,
      published_at: '2026-12-01T12:00:00Z',
    }),
    makeArticle({
      id: 'a2',
      type: 'video',
      author: 'د. يحيى   الأحمدي',
      views_count: 150,
      published_at: '2026-11-28T09:00:00Z',
    }),
    makeArticle({
      id: 'a3-hidden',
      author: 'د. يحيى الأحمدي',
      views_count: 9999,
      is_visible: false,
    }),
    makeArticle({
      id: 'a4-draft',
      author: 'د. يحيى الأحمدي',
      views_count: 8888,
      is_published: false,
    }),
    makeArticle({
      id: 'b1',
      author: 'أمل قاسم',
      views_count: 40,
    }),
  ];

  const key = normalizeAuthorKey('د. يحيى الأحمدي');
  const stats = computeAuthorStats(
    'د. يحيى الأحمدي',
    articles,
    { [key]: 14 },
    new Set([key])
  );

  assert.equal(stats.publishedCount, 2);
  assert.equal(stats.articlesOnlyCount, 1);
  assert.equal(stats.totalViews, 500);
  assert.equal(stats.averageViews, 250);
  assert.equal(stats.followersCount, 14);
  assert.equal(stats.isFollowing, true);
  assert.equal(stats.authorAvatar, 'https://cdn.example.com/yahya.jpg');
  assert.equal(stats.authorRole, 'كاتب وباحث اجتماعي');
  assert.equal(stats.topArticle?.id, 'a1');
});

test('computeAllAuthorSummaries ranks authors by real total views descending', () => {
  const articles: AwarenessArticle[] = [
    makeArticle({ id: '1', author: 'كاتب أ', views_count: 120 }),
    makeArticle({ id: '2', author: 'كاتب ب', views_count: 450 }),
    makeArticle({ id: '3', author: 'كاتب أ', views_count: 200 }),
  ];

  const summaries = computeAllAuthorSummaries(articles);
  assert.equal(summaries.length, 2);
  assert.equal(summaries[0].authorName, 'كاتب ب');
  assert.equal(summaries[1].authorName, 'كاتب أ');
  assert.equal(summaries[1].totalViews, 320);
});

test('applyAuthorFollowToggle toggles cleanly and clamps at zero', () => {
  assert.deepEqual(applyAuthorFollowToggle(0, false), {
    followersCount: 1,
    isFollowing: true,
  });
  assert.deepEqual(applyAuthorFollowToggle(1, true), {
    followersCount: 0,
    isFollowing: false,
  });
  assert.deepEqual(applyAuthorFollowToggle(0, true), {
    followersCount: 0,
    isFollowing: false,
  });
});

test('buildTickerArticlesEntries only includes public articles with show_in_ticker=true and deduplicates existing ticker items', () => {
  const articles: AwarenessArticle[] = [
    makeArticle({ id: 'default-off', title: 'غير مفعل للشريط' }),
    makeArticle({ id: 'opt-out', title: 'معطل صراحة', show_in_ticker: false }),
    makeArticle({ id: 'hidden-art', title: 'مخفي', show_in_ticker: true, is_visible: false }),
    makeArticle({ id: 'dup-art', title: 'بيان موجود مسبقاً', show_in_ticker: true }),
    makeArticle({
      id: 'enabled-art',
      title: 'تقرير ميداني عاجل',
      show_in_ticker: true,
      image_url: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    }),
  ];

  const existingTicker: NewsTickerItem[] = [
    {
      id: 't1',
      title: 'بيان موجود مسبقاً',
      summary: 'ملخص',
      category: 'news',
      badge_text: 'عاجل',
      is_active: true,
      is_visible: true,
      is_auto_generated: false,
      priority: 5,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ];

  const entries = buildTickerArticlesEntries(articles, existingTicker);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'enabled-art');
  assert.equal(entries[0].imageUrl, 'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
});

test('normalizeEditorialHashtags parses arrays and Arabic/Latin comma strings without duplicate prefixes', () => {
  assert.deepEqual(
    normalizeEditorialHashtags('#توعية، مبادرة، #توعية , إصلاح_رقمي'),
    ['توعية', 'مبادرة', 'إصلاح_رقمي']
  );
  assert.deepEqual(
    normalizeEditorialHashtags(['  #مواطنة ', 'مجتمع', '#مجتمع', '']),
    ['مواطنة', 'مجتمع']
  );
});
