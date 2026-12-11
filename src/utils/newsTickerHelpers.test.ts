import test from 'node:test';
import assert from 'node:assert/strict';
import type { NewsTickerItem, NewsTickerSettings } from '../types/phase2';
import {
  classifyBreakingNewsKind,
  computeAccessibleContrastTextColor,
  DEFAULT_BREAKING_TICKER_CONFIG,
  DEFAULT_SOCIAL_TICKER_BRAND,
  DEFAULT_TICKER_CATEGORIES,
  formatRemainingBreakingDurationArabic,
  isBreakingNewsCategoryMatch,
  isBuiltinTickerCategoryForDb,
  isLegacyDefaultAboutUrl,
  makeCustomTickerCategorySlug,
  mergeAndLimitPublicTickerEntries,
  normalizeArabicCategoryText,
  normalizeTickerActionUrl,
  resolveBreakingItemExpiresAtMs,
  resolveBreakingTickerConfig,
  resolveBreakingTickerDurationSeconds,
  resolveCustomNewsCategories,
  resolveEffectiveTickerCategory,
  resolveSocialTickerBrand,
  resolveTickerActionDestination,
  resolveTickerCategories,
  resolveTickerCategoryStyle,
  resolveTickerItemShowInFeatured,
  selectActiveBreakingNewsItems,
  selectNewsTickerOverflowIdsToHide,
  shouldShowTickerCategoryBadge,
  sortNewsTickerNewestFirst,
} from './newsTickerHelpers';
import { buildOgTagsBlock, resolveOgImageDetails } from '../../api/_ogCore';

function makeItem(overrides: Partial<NewsTickerItem>): NewsTickerItem {
  return {
    id: overrides.id || '00000000-0000-4000-8000-000000000001',
    title: overrides.title || 'خبر تجريبي',
    summary: overrides.summary ?? 'ملخص تجريبي',
    category: overrides.category || 'news',
    badge_text: overrides.badge_text ?? 'خبر رسمي',
    is_active: overrides.is_active ?? true,
    is_visible: overrides.is_visible ?? true,
    is_auto_generated: overrides.is_auto_generated ?? false,
    priority: overrides.priority ?? 1,
    created_at: overrides.created_at || '2026-12-01T10:00:00Z',
    updated_at: overrides.updated_at || '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

test('resolveTickerCategories falls back to defaults and supports custom categories', () => {
  const defaults = resolveTickerCategories(undefined);
  assert.equal(defaults.length, DEFAULT_TICKER_CATEGORIES.length);

  const customSettings: Partial<NewsTickerSettings> = {
    ticker_categories: [
      {
        id: 'cat-yemen',
        slug: 'cat_yemen',
        name: 'اليمن',
        color: 'emerald',
        default_badge: 'اليمن',
        is_system: false,
      },
      {
        id: 'cat-urgent',
        slug: 'cat_urgent',
        name: 'عاجل جداً',
        color: 'rose',
      },
    ],
  };

  const resolved = resolveTickerCategories(customSettings);
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].name, 'اليمن');
  assert.equal(resolved[1].default_badge, 'عاجل جداً');

  const itemWithOverride = makeItem({
    id: 'e5f6a1b2-c3d4-4e5f-c06b-7c8d9e0f1a2b',
    category: 'general',
  });
  const settingsWithOverride: Partial<NewsTickerSettings> = {
    ...customSettings,
    item_category_overrides: {
      'e5f6a1b2-c3d4-4e5f-c06b-7c8d9e0f1a2b': 'cat_yemen',
    },
  };

  assert.equal(resolveEffectiveTickerCategory(itemWithOverride, settingsWithOverride), 'cat_yemen');
  const style = resolveTickerCategoryStyle('cat_yemen', settingsWithOverride);
  assert.equal(style.label, 'اليمن');
  assert.equal(style.color, 'emerald');
});

test('makeCustomTickerCategorySlug creates unique slugs and distinguishes built-in slugs', () => {
  const existing = new Set(['cat_news_flash']);
  assert.equal(makeCustomTickerCategorySlug('News Flash', existing), 'cat_news_flash_2');
  assert.equal(isBuiltinTickerCategoryForDb('campaign'), true);
  assert.equal(isBuiltinTickerCategoryForDb('cat_news_flash'), false);
});

test('shouldShowTickerCategoryBadge honors global toggle first and per-item setting second', () => {
  const itemShown = makeItem({ id: 'a1', show_category: true });
  const itemHidden = makeItem({ id: 'a2', show_category: false });
  const itemDefault = makeItem({ id: 'a3' });

  // Global off hides everything
  assert.equal(shouldShowTickerCategoryBadge(itemShown, { show_category_badge: false }), false);
  assert.equal(shouldShowTickerCategoryBadge(true, { show_category_badge: false }), false);

  // Global on respects per-item value or override map
  assert.equal(shouldShowTickerCategoryBadge(itemShown, { show_category_badge: true }), true);
  assert.equal(shouldShowTickerCategoryBadge(itemHidden, { show_category_badge: true }), false);
  assert.equal(shouldShowTickerCategoryBadge(itemDefault, { show_category_badge: true }), true);
  assert.equal(
    shouldShowTickerCategoryBadge(itemDefault, {
      show_category_badge: true,
      item_show_category: { a3: false },
    }),
    false
  );
});

test('sortNewsTickerNewestFirst ignores priority and orders strictly by created_at DESC', () => {
  const olderHighPriority = makeItem({
    id: 'older-high',
    priority: 100,
    created_at: '2026-12-01T08:00:00Z',
  });
  const newestLowPriority = makeItem({
    id: 'newest-low',
    priority: 1,
    created_at: '2026-12-03T18:00:00Z',
  });
  const middle = makeItem({
    id: 'middle',
    priority: 50,
    created_at: '2026-12-02T12:00:00Z',
  });

  const sorted = sortNewsTickerNewestFirst([olderHighPriority, middle, newestLowPriority]);
  assert.deepEqual(
    sorted.map((i) => i.id),
    ['newest-low', 'middle', 'older-high']
  );
});

test('selectNewsTickerOverflowIdsToHide hides oldest active visible items beyond max_items without touching paused/hidden/expired', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  const items: NewsTickerItem[] = [
    makeItem({ id: 'n1', created_at: '2026-12-03T11:00:00Z', is_active: true, is_visible: true }),
    makeItem({ id: 'n2', created_at: '2026-12-03T10:00:00Z', is_active: true, is_visible: true }),
    makeItem({ id: 'n3', created_at: '2026-12-03T09:00:00Z', is_active: true, is_visible: true }),
    makeItem({ id: 'n4-old', created_at: '2026-12-03T08:00:00Z', is_active: true, is_visible: true }),
    makeItem({ id: 'n5-oldest', created_at: '2026-12-03T07:00:00Z', is_active: true, is_visible: true }),
    makeItem({ id: 'paused', created_at: '2026-12-03T11:30:00Z', is_active: false, is_visible: true }),
    makeItem({ id: 'hidden', created_at: '2026-12-03T11:20:00Z', is_active: true, is_visible: false }),
    makeItem({
      id: 'expired',
      created_at: '2026-12-03T11:10:00Z',
      is_active: true,
      is_visible: true,
      end_date: '2026-12-02',
    }),
  ];

  const overflow = selectNewsTickerOverflowIdsToHide(items, 3, now);
  assert.deepEqual(overflow, ['n4-old', 'n5-oldest']);
  assert.deepEqual(selectNewsTickerOverflowIdsToHide(items, 0, now), []);
});

test('mergeAndLimitPublicTickerEntries merges news and articles newest-first and enforces max_items', () => {
  const news = [
    makeItem({ id: 'news-new', title: 'خبر جديد', created_at: '2026-12-03T15:00:00Z' }),
    makeItem({ id: 'news-old', title: 'خبر قديم', created_at: '2026-12-01T15:00:00Z' }),
  ];
  const articles = [
    {
      id: 'art-mid',
      title: 'مقال متوسط',
      summary: 'ملخص المقال',
      badgeText: 'مقال',
      imageUrl: '',
      article: {
        id: 'art-mid',
        title: 'مقال متوسط',
        slug: 'art-mid',
        type: 'article',
        category: 'مقالات',
        excerpt: 'ملخص المقال',
        content: '',
        views_count: 0,
        is_published: true,
        published_at: '2026-12-02T15:00:00Z',
      },
    },
  ];

  const mergedAll = mergeAndLimitPublicTickerEntries(news, articles, 0);
  assert.deepEqual(
    mergedAll.map((e) => (e.kind === 'news' ? e.item.id : e.entry.article.id)),
    ['news-new', 'art-mid', 'news-old']
  );

  const mergedCapped = mergeAndLimitPublicTickerEntries(news, articles, 2);
  assert.deepEqual(
    mergedCapped.map((e) => (e.kind === 'news' ? e.item.id : e.entry.article.id)),
    ['news-new', 'art-mid']
  );
});

test('resolveOgImageDetails converts .webp and data URLs via /api/og-image JPEG proxy using canonical alijtimaiya.com domain', () => {
  const webpResult = resolveOgImageDetails(
    'https://mrvbuiameevozjbpqmvv.supabase.co/storage/v1/object/public/media/infographic-9.webp',
    'media',
    '9',
    'alijtimaiya.com',
    'https'
  );
  assert.equal(webpResult.url, 'https://alijtimaiya.com/api/og-image?t=media&id=9');
  assert.equal(webpResult.mime, 'image/jpeg');

  const legacyHostResult = resolveOgImageDetails(
    'data:image/png;base64,iVBORw0KGgo=',
    'campaign',
    '3',
    'al-ejtimaiya.vercel.app',
    'https'
  );
  assert.equal(legacyHostResult.url, 'https://alijtimaiya.com/api/og-image?t=campaign&id=3');
  assert.equal(legacyHostResult.mime, 'image/jpeg');

  const pngResult = resolveOgImageDetails(
    'https://cdn.example.com/poster.png',
    'media',
    '2',
    'alijtimaiya.com',
    'https'
  );
  assert.equal(pngResult.url, 'https://cdn.example.com/poster.png');
  assert.equal(pngResult.mime, 'image/png');

  const tags = buildOgTagsBlock(
    {
      id: 'd17e6c74-bc34-4a66-bb0f-fea01b7cddb6',
      shareSegment: '9',
      type: 'media',
      categoryLabel: 'إنفوجرافيك',
      title: 'خطة تطوير التعليم 2026',
      description: 'رؤية شاملة لتطوير التعليم في المحافظة',
      raw_image_url: 'https://mrvbuiameevozjbpqmvv.supabase.co/storage/v1/object/public/media/edu-9.webp',
      shortPath: '/media/9',
      siteName: 'الاجتماعية',
    },
    'alijtimaiya.com',
    'https'
  );
  assert.match(tags, /property="og:image" content="https:\/\/alijtimaiya\.com\/api\/og-image\?t=media&amp;id=9"/);
  assert.match(tags, /property="og:image:type" content="image\/jpeg"/);
  assert.match(tags, /property="og:url" content="https:\/\/alijtimaiya\.com\/media\/9"/);
});

test('classifyBreakingNewsKind detects عاجل and هام including tatweel variants like هـام without false positives', () => {
  const settings: Partial<NewsTickerSettings> = {
    ticker_categories: [
      { id: 'c1', slug: 'cat_urgent', name: 'عاجل', color: 'rose', default_badge: 'عاجل' },
      { id: 'c2', slug: 'cat_important', name: 'هـام', color: 'rose', default_badge: 'هـام' },
      { id: 'c3', slug: 'cat_intl', name: 'دولية', color: 'amber', default_badge: 'دولية' },
    ],
  };

  assert.equal(normalizeArabicCategoryText('هـام'), 'هام');
  assert.equal(normalizeArabicCategoryText('الأَخْبَار العَاجِلَة'), 'الاخبار العاجله');

  const urgentItem = makeItem({ id: 'u1', category: 'cat_urgent', badge_text: 'عاجل' });
  const importantItem = makeItem({ id: 'i1', category: 'cat_important', badge_text: 'هـام' });
  const intlItemWithUrgentTitle = makeItem({
    id: 'n1',
    title: 'عاجل | القيادة المركزية الأمريكية تؤكد استمرار الحصار',
    category: 'cat_intl',
    badge_text: 'دولية',
  });
  const overrideUrgent = makeItem({ id: 'o1', category: 'general', badge_text: 'خبر عام' });

  assert.equal(classifyBreakingNewsKind(urgentItem, settings), 'urgent');
  assert.equal(classifyBreakingNewsKind(importantItem, settings), 'important');
  assert.equal(classifyBreakingNewsKind(intlItemWithUrgentTitle, settings), null);
  assert.equal(
    classifyBreakingNewsKind(overrideUrgent, {
      ...settings,
      item_category_overrides: { o1: 'cat_urgent' },
    }),
    'urgent'
  );
  assert.equal(isBreakingNewsCategoryMatch('cat_important', settings), 'important');

  // سيناريو الإنتاج الفعلي: إعادة تسمية 'news' إلى 'عاجل' مع بقاء أخبار قديمة تحمل أوسمة 'دولية' أو 'أخبار اليمن'
  const prodLikeSettings: Partial<NewsTickerSettings> = {
    ticker_categories: [
      { id: 'cat-news', slug: 'news', name: 'عاجل', color: 'rose', default_badge: 'عاجل', is_system: true },
      { id: 'cat-imp', slug: 'cat_mx8bo26s', name: 'هــــام', color: 'rose', default_badge: 'هــــام' },
    ],
  };
  assert.equal(
    classifyBreakingNewsKind(
      makeItem({ id: 'p-intl', title: 'عاجل | القيادة المركزية الأمريكية', category: 'news', badge_text: 'دولية' }),
      prodLikeSettings
    ),
    null
  );
  assert.equal(
    classifyBreakingNewsKind(
      makeItem({ id: 'p-yemen', title: 'خلال لقائه بهم في مأرب', category: 'news', badge_text: 'أخبار اليمن' }),
      prodLikeSettings
    ),
    null
  );
  assert.equal(
    classifyBreakingNewsKind(
      makeItem({ id: 'p-real-urgent', title: 'بيان هام', category: 'news', badge_text: 'عاجل' }),
      prodLikeSettings
    ),
    'urgent'
  );
  assert.equal(
    classifyBreakingNewsKind(
      makeItem({ id: 'p-real-imp', title: 'تنويه رسمي', category: 'general', badge_text: 'هــــام' }),
      prodLikeSettings
    ),
    'important'
  );
});

test('selectActiveBreakingNewsItems enforces exact expires_at, default duration, max_items, newest-first order, and auto-hides when expired', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  const settings: Partial<NewsTickerSettings> = {
    ticker_categories: [
      { id: 'c1', slug: 'cat_urgent', name: 'عاجل', color: 'rose', default_badge: 'عاجل' },
      { id: 'c2', slug: 'cat_important', name: 'هـام', color: 'amber', default_badge: 'هـام' },
    ],
    breaking_ticker: {
      is_enabled: true,
      default_duration_minutes: 180, // 3 hours
      max_items: 2,
      speed: 'fast',
      speed_seconds: 22,
      item_expires_at: {
        'u-mapped-active': '2026-12-04T14:00:00Z',
        'u-mapped-expired': '2026-12-04T11:59:59Z',
      },
    },
  };

  const items: NewsTickerItem[] = [
    makeItem({
      id: 'u-newest',
      category: 'cat_urgent',
      badge_text: 'عاجل',
      created_at: '2026-12-04T11:30:00Z',
      expires_at: '2026-12-04T13:30:00Z',
    }),
    makeItem({
      id: 'u-mapped-active',
      category: 'cat_important',
      badge_text: 'هـام',
      created_at: '2026-12-04T11:00:00Z',
    }),
    makeItem({
      id: 'u-default-active-older',
      category: 'cat_urgent',
      badge_text: 'عاجل',
      created_at: '2026-12-04T10:30:00Z', // default +3h = 13:30 -> valid, excluded only by max_items=2
    }),
    makeItem({
      id: 'u-default-expired',
      category: 'cat_urgent',
      badge_text: 'عاجل',
      created_at: '2026-12-04T08:00:00Z', // default +3h = 11:00 -> expired
    }),
    makeItem({
      id: 'u-mapped-expired',
      category: 'cat_urgent',
      badge_text: 'عاجل',
      created_at: '2026-12-04T11:45:00Z',
    }),
    makeItem({
      id: 'u-paused',
      category: 'cat_urgent',
      badge_text: 'عاجل',
      is_active: false,
      created_at: '2026-12-04T11:50:00Z',
      expires_at: '2026-12-04T18:00:00Z',
    }),
  ];

  const active = selectActiveBreakingNewsItems(items, settings, now);
  assert.deepEqual(
    active.map((a) => ({ id: a.item.id, kind: a.kind })),
    [
      { id: 'u-newest', kind: 'urgent' },
      { id: 'u-mapped-active', kind: 'important' },
    ]
  );
  assert.equal(resolveBreakingItemExpiresAtMs(items[0], settings), Date.parse('2026-12-04T13:30:00Z'));

  // Fast-forward past all expiration timestamps -> completely empty (auto-hide)
  const afterExpiry = Date.parse('2026-12-04T14:01:00Z');
  assert.deepEqual(selectActiveBreakingNewsItems(items, settings, afterExpiry), []);

  // Disabled breaking ticker -> empty
  assert.deepEqual(
    selectActiveBreakingNewsItems(items, {
      ...settings,
      breaking_ticker: { ...settings.breaking_ticker, is_enabled: false },
    }, now),
    []
  );
});

test('resolveSocialTickerBrand, resolveBreakingTickerConfig, contrast helper, and remaining duration format cleanly', () => {
  const defBrand = resolveSocialTickerBrand(undefined);
  assert.deepEqual(defBrand, DEFAULT_SOCIAL_TICKER_BRAND);

  const customBrand = resolveSocialTickerBrand({
    ticker_brand: {
      title: 'نبض الاجتماعية',
      icon: 'Radio',
      text_color: '#FACC15',
    },
  });
  assert.equal(customBrand.title, 'نبض الاجتماعية');
  assert.equal(customBrand.icon, 'Radio');
  assert.equal(customBrand.text_color, '#facc15');

  const cfg = resolveBreakingTickerConfig({
    breaking_ticker: {
      speed: 'fast',
      max_items: 99,
      urgent_bg_color: '#dc2626',
      important_bg_color: '#fbbf24',
    },
  });
  assert.equal(cfg.max_items, 10);
  assert.equal(resolveBreakingTickerDurationSeconds(cfg), 22);
  assert.equal(computeAccessibleContrastTextColor('#dc2626'), '#ffffff');
  assert.equal(computeAccessibleContrastTextColor('#fde047'), '#0f172a');
  assert.equal(DEFAULT_BREAKING_TICKER_CONFIG.is_enabled, true);

  const baseNow = Date.parse('2026-12-04T12:00:00Z');
  assert.equal(formatRemainingBreakingDurationArabic(baseNow + 90 * 60_000, baseNow), 'ينتهي خلال 1س 30د');
  assert.equal(formatRemainingBreakingDurationArabic(baseNow - 1000, baseNow), 'منتهي الصلاحية');
});

test('isLegacyDefaultAboutUrl, normalizeTickerActionUrl, resolveTickerItemShowInFeatured, and resolveCustomNewsCategories work reliably', () => {
  assert.equal(isLegacyDefaultAboutUrl('/page/about'), true);
  assert.equal(isLegacyDefaultAboutUrl('page/about/'), true);
  assert.equal(isLegacyDefaultAboutUrl('/impact'), false);

  assert.equal(normalizeTickerActionUrl('/page/about'), '');
  assert.equal(normalizeTickerActionUrl('page/about/'), '');
  assert.equal(normalizeTickerActionUrl('impact'), '/impact');
  assert.equal(normalizeTickerActionUrl('news-events/'), '/news-events');
  assert.equal(normalizeTickerActionUrl('/news-events/'), '/news-events');
  assert.equal(normalizeTickerActionUrl('#showcase-section'), '#showcase-section');

  const noFlag = makeItem({ id: 't-no-flag' });
  const flaggedTrue = makeItem({ id: 't-true', show_in_featured: true });
  assert.equal(resolveTickerItemShowInFeatured(noFlag, undefined), false);
  assert.equal(resolveTickerItemShowInFeatured(noFlag, { item_show_featured: { 't-no-flag': true } }), true);
  assert.equal(resolveTickerItemShowInFeatured(flaggedTrue, { item_show_featured: { 't-true': false } }), true);

  const dbCats = [
    { id: 'db-1', slug: 'breaking-local', name: 'الأخبار العاجلة', is_active: true },
    { id: 'db-2', slug: 'events-local', name: 'الفعاليات والأنشطة', is_active: true },
  ];
  assert.equal(resolveCustomNewsCategories(undefined, dbCats).length, 2);

  // Explicit empty array in settings overrides fallback dbCats (deleted all custom categories intentionally)
  assert.equal(resolveCustomNewsCategories({ custom_categories: [] }, dbCats).length, 0);

  // Explicit populated array in settings preserves admin CRUD additions/edits
  const savedCustom = resolveCustomNewsCategories(
    {
      custom_categories: [
        { id: 'c-custom', slug: 'c-custom', name: 'بيانات رسمية', color: 'indigo' },
      ],
    },
    dbCats
  );
  assert.equal(savedCustom.length, 1);
  assert.equal(savedCustom[0].name, 'بيانات رسمية');
});

test('resolveTickerActionDestination routes news items away from legacy /page/about to exact targets or /news-events', () => {
  const legacyItem = makeItem({
    id: 'item-legacy-99',
    category: 'news',
    action_url: '/page/about',
  });
  assert.deepEqual(resolveTickerActionDestination(legacyItem), {
    kind: 'news-portal',
    path: '/news-events?item=item-legacy-99',
  });

  const projItem = makeItem({
    id: 'item-proj-1',
    category: 'project',
    target_id: 'p-123',
    action_url: '/page/about',
  });
  assert.deepEqual(
    resolveTickerActionDestination(projItem, [], {
      projects: [{ id: 'p-123', share_id: 7 }],
    }),
    { kind: 'navigate', path: '/development/7' }
  );

  const campaignNoTarget = makeItem({
    id: 'item-camp-1',
    category: 'campaign',
    action_url: '',
  });
  assert.deepEqual(resolveTickerActionDestination(campaignNoTarget), {
    kind: 'scroll',
    selector: '#showcase-section',
    filter: 'campaigns',
  });
});

test('unifiedOverrides resolve breaking news and unified category colors dynamically across modules', () => {
  const unifiedOverrides = [
    {
      slug: 'reports-docs',
      name: 'تقارير ووثائق',
      color: 'slate' as const,
      is_breaking: false,
      breaking_kind: null,
      default_badge: 'تقارير ووثائق',
      default_action_url: '/news-events',
    },
    {
      slug: 'urgent-custom',
      name: 'طوارئ عاجلة',
      color: 'rose' as const,
      is_breaking: true,
      breaking_kind: 'urgent' as const,
      default_badge: 'طوارئ عاجلة',
      default_action_url: '/news-events',
    },
  ];

  const styledReport = resolveTickerCategoryStyle('reports-docs', undefined, unifiedOverrides);
  assert.equal(styledReport.label, 'تقارير ووثائق');
  assert.equal(styledReport.color, 'slate');

  const breakingMatch = isBreakingNewsCategoryMatch('urgent-custom', undefined, null, unifiedOverrides);
  assert.equal(breakingMatch, 'urgent');

  const customBreakingItem = makeItem({
    id: 'u-custom-1',
    category: 'general',
    badge_text: 'تنبيه خاص',
    created_at: '2026-12-08T03:00:00Z',
    expires_at: '2026-12-08T12:00:00Z',
  });
  const settingsWithOverride: Partial<NewsTickerSettings> = {
    item_category_overrides: { 'u-custom-1': 'urgent-custom' },
  };
  const selected = selectActiveBreakingNewsItems(
    [customBreakingItem],
    settingsWithOverride,
    Date.parse('2026-12-08T04:00:00Z'),
    unifiedOverrides
  );
  assert.equal(selected.length, 1);
  assert.equal(selected[0].kind, 'urgent');
});


