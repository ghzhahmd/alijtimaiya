/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { Category } from '../types/database';
import {
  articleMatchesUnifiedCategoryFilter,
  CANONICAL_UNIFIED_CATEGORIES,
  detectDuplicateOrLegacyCategories,
  normalizeLegacyCategoryName,
  resolveUnifiedCategories,
  resolveUnifiedCategoryStyleByKey,
  toTickerCategoriesFromUnified,
} from './unifiedCategories';

test('canonical taxonomy exposes the 3 structured groups and 12 core categories without duplicates', () => {
  assert.equal(CANONICAL_UNIFIED_CATEGORIES.length, 12);

  const priority = CANONICAL_UNIFIED_CATEGORIES.filter((c) => c.group === 'priority');
  const newsField = CANONICAL_UNIFIED_CATEGORIES.filter((c) => c.group === 'news_field');
  const communityDev = CANONICAL_UNIFIED_CATEGORIES.filter((c) => c.group === 'community_dev');

  assert.deepEqual(
    priority.map((c) => c.name),
    ['عاجل', 'هام', 'إعلان']
  );
  assert.deepEqual(
    newsField.map((c) => c.name),
    ['أخبار اليمن', 'أخبار العالم', 'الفعاليات والأنشطة', 'تقارير ووثائق']
  );
  assert.deepEqual(
    communityDev.map((c) => c.name),
    ['توعية مجتمعية', 'حملة جارية', 'مبادرة مجتمعية', 'مشروع تنموي', 'وسام الاجتماعية / صانع أثر']
  );
});

test('legacy duplicate aliases normalize cleanly to unified canonical names', () => {
  assert.equal(normalizeLegacyCategoryName('دولية'), 'أخبار العالم');
  assert.equal(normalizeLegacyCategoryName('الفعاليات والبرامج'), 'الفعاليات والأنشطة');
  assert.equal(normalizeLegacyCategoryName('تقارير'), 'تقارير ووثائق');
  assert.equal(normalizeLegacyCategoryName('التقارير والوثائق'), 'تقارير ووثائق');
  assert.equal(normalizeLegacyCategoryName('المبادرات المؤسسية'), 'مبادرة مجتمعية');
  assert.equal(normalizeLegacyCategoryName('تصنيف مخصص جديد'), 'تصنيف مخصص جديد');
});

test('resolveUnifiedCategories deduplicates legacy records while respecting custom colors and scopes from config', () => {
  const messyDbCategories: Category[] = [
    {
      id: 'db-1',
      name: 'دولية',
      slug: 'cat-xrxbd',
      module: 'news',
      sort_order: 1,
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'db-2',
      name: 'أخبار العالم',
      slug: 'world-news',
      module: 'articles',
      sort_order: 2,
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'db-3',
      name: 'بيانات خاصة',
      slug: 'special-statements',
      module: 'awareness',
      sort_order: 20,
      is_active: true,
      created_at: '2026-12-02T00:00:00Z',
      updated_at: '2026-12-02T00:00:00Z',
    },
  ];

  const config = {
    items: {
      'special-statements': {
        group: 'news_field' as const,
        color: 'emerald' as const,
        scopes: ['ticker', 'awareness'] as Array<'ticker' | 'awareness'>,
      },
      urgent: {
        scopes: ['ticker'] as Array<'ticker'>,
        color: 'rose' as const,
      },
    },
  };

  const tickerList = resolveUnifiedCategories(messyDbCategories, config, {
    scope: 'ticker',
    onlyActive: true,
  });

  // "دولية" و "أخبار العالم" يجب أن تظهرا كتصنيف موحد واحد هو "أخبار العالم"
  const worldEntries = tickerList.filter(
    (c) => c.name === 'أخبار العالم' || c.name === 'دولية'
  );
  assert.equal(worldEntries.length, 1);
  assert.equal(worldEntries[0].name, 'أخبار العالم');

  // التصنيف المخصص يظهر بلونه ونطاقه المحدد
  const custom = tickerList.find((c) => c.slug === 'special-statements');
  assert.ok(custom);
  assert.equal(custom.color, 'emerald');
  assert.equal(custom.group, 'news_field');

  // تصنيف "عاجل" نطاقه الشريط فقط فلا يظهر في قائمة الإعلام والتوعية
  const awarenessList = resolveUnifiedCategories(messyDbCategories, config, {
    scope: 'awareness',
    onlyActive: true,
  });
  assert.equal(awarenessList.some((c) => c.slug === 'urgent'), false);
  assert.equal(awarenessList.some((c) => c.slug === 'special-statements'), true);

  // التحويل لصيغة شريط الأخبار يحافظ على الألوان والنطاقات
  const tickerCats = toTickerCategoriesFromUnified(tickerList);
  assert.ok(tickerCats.some((c) => c.slug === 'urgent' && c.color === 'rose'));
  assert.ok(tickerCats.some((c) => c.slug === 'special-statements' && c.color === 'emerald'));
});

test('detectDuplicateOrLegacyCategories identifies duplicate/legacy records accurately', () => {
  const legacyDb: Category[] = [
    {
      id: '1',
      name: 'دولية',
      slug: 'legacy-intl',
      module: 'news_ticker',
      sort_order: 1,
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    {
      id: '2',
      name: 'أخبار العالم',
      slug: 'world-news',
      module: 'articles',
      sort_order: 2,
      is_active: true,
      created_at: '',
      updated_at: '',
    },
  ];

  const report = detectDuplicateOrLegacyCategories(legacyDb);
  assert.equal(report.length, 1);
  assert.equal(report[0].duplicate.id, '1');
  assert.equal(report[0].canonicalTarget.name, 'أخبار العالم');
});

test('resolveUnifiedCategoryStyleByKey & articleMatchesUnifiedCategoryFilter support both legacy and canonical strings', () => {
  const style = resolveUnifiedCategoryStyleByKey('دولية', []);
  assert.equal(style.name, 'أخبار العالم');
  assert.equal(style.color, 'indigo');

  const urgentStyle = resolveUnifiedCategoryStyleByKey('urgent', []);
  assert.equal(urgentStyle.is_breaking, true);
  assert.equal(urgentStyle.breaking_kind, 'urgent');
  assert.equal(urgentStyle.color, 'rose');

  assert.equal(articleMatchesUnifiedCategoryFilter('دولية', 'أخبار العالم', []), true);
  assert.equal(articleMatchesUnifiedCategoryFilter('تقارير', 'تقارير ووثائق', []), true);
  assert.equal(articleMatchesUnifiedCategoryFilter('أخبار اليمن', 'أخبار العالم', []), false);
});
