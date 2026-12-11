import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPercentage,
  clampProductCurrency,
  filterPublicCampaigns,
  filterPublicInitiatives,
  filterPublicNewsTicker,
  filterPublicPartners,
  filterPublicProductiveFamilies,
  filterPublicProducts,
  filterPublicProjects,
  normalizeConflictResolutionStatus,
  purgeDeletedRecords,
  resolveSafeImageUrl,
  sanitizeCampaignForSync,
  sanitizeDonationForSync,
  sanitizeInitiativeForSync,
  sanitizeOrderForSync,
  sanitizeProjectForSync,
  sanitizeServiceRequestForSync,
} from './supabaseCacheValidators';

test('filterPublicNewsTicker enforces is_active, is_visible, date window, and newest-first order', () => {
  const now = Date.parse('2026-11-28T12:00:00Z');
  const items = [
    { id: '1', is_active: true, is_visible: true, priority: 99, created_at: '2026-11-27T10:00:00Z', updated_at: '2026-11-27T10:00:00Z' },
    { id: '2', is_active: false, is_visible: true, priority: 9, created_at: '2026-11-28T11:00:00Z' },
    { id: '3', is_active: true, is_visible: false, priority: 8, created_at: '2026-11-28T11:00:00Z' },
    { id: '4', is_active: true, is_visible: true, end_date: '2026-11-28T11:59:00Z', priority: 10, created_at: '2026-11-28T11:00:00Z' },
    { id: '5', is_active: true, is_visible: true, start_date: '2026-11-28T13:00:00Z', priority: 10, created_at: '2026-11-28T11:00:00Z' },
    { id: '6', is_active: true, is_visible: true, priority: 1, created_at: '2026-11-28T09:00:00Z', updated_at: '2026-11-28T09:00:00Z' },
  ];

  const filtered = filterPublicNewsTicker(items, now);
  assert.deepEqual(
    filtered.map((i) => i.id),
    ['6', '1']
  );
});

test('filterPublicCampaigns, Initiatives, Projects exclude deleted_at, hidden, and draft projects', () => {
  assert.deepEqual(
    filterPublicCampaigns([
      { id: 'c1', is_visible: true, deleted_at: null },
      { id: 'c2', is_visible: false, deleted_at: null },
      { id: 'c3', is_visible: true, deleted_at: '2026-01-01T00:00:00Z' },
    ]).map((c) => c.id),
    ['c1']
  );

  assert.deepEqual(
    filterPublicInitiatives([
      { id: 'i1', is_visible: true, deleted_at: null },
      { id: 'i2', is_visible: false, deleted_at: null },
      { id: 'i3', is_visible: true, deleted_at: '2026-01-01T00:00:00Z' },
    ]).map((i) => i.id),
    ['i1']
  );

  assert.deepEqual(
    filterPublicProjects([
      { id: 'p1', is_visible: true, deleted_at: null, status: 'in_progress' },
      { id: 'p2', is_visible: true, deleted_at: null, status: 'draft' },
      { id: 'p3', is_visible: false, deleted_at: null, status: 'completed' },
      { id: 'p4', is_visible: true, deleted_at: '2026-05-01T00:00:00Z', status: 'in_progress' },
    ]).map((p) => p.id),
    ['p1']
  );
});

test('filterPublicProductiveFamilies, Products, and Partners honor PostgreSQL status/availability/visibility', () => {
  assert.deepEqual(
    filterPublicProductiveFamilies([
      { id: 'f1', status: 'active', is_active: true },
      { id: 'f2', status: 'suspended', is_active: true },
      { id: 'f3', status: 'under_review', is_active: false },
    ]).map((f) => f.id),
    ['f1']
  );

  assert.deepEqual(
    filterPublicProducts([
      { id: 'pr1', is_available: true },
      { id: 'pr2', is_available: false },
    ]).map((p) => p.id),
    ['pr1']
  );

  assert.deepEqual(
    filterPublicPartners([
      { id: 'pt2', is_active: true, is_visible: true, sort_order: 2 },
      { id: 'pt1', is_active: true, is_visible: true, sort_order: 1 },
      { id: 'pt3', is_active: false, is_visible: true, sort_order: 0 },
      { id: 'pt4', is_active: true, is_visible: false, sort_order: 0 },
    ]).map((p) => p.id),
    ['pt1', 'pt2']
  );
});

test('purgeDeletedRecords removes records with deleted_at set', () => {
  const purged = purgeDeletedRecords([
    { id: 'a', deleted_at: null },
    { id: 'b', deleted_at: undefined },
    { id: 'c', deleted_at: '2026-10-01T00:00:00Z' },
  ]);
  assert.deepEqual(
    purged.map((r) => r.id),
    ['a', 'b']
  );
});

test('CHECK constraint sanitizers clamp currencies, statuses, ratings, amounts, and percentages', () => {
  assert.equal(clampProductCurrency('sar'), 'SAR');
  assert.equal(clampProductCurrency('EUR'), 'YER');

  assert.equal(normalizeConflictResolutionStatus('merged'), 'merged');
  assert.equal(normalizeConflictResolutionStatus('unknown'), 'pending');

  assert.equal(clampPercentage(145), 100);
  assert.equal(clampPercentage(-10), 0);

  assert.deepEqual(
    sanitizeOrderForSync({ total_amount: -50, status: 'preparing', currency: 'usd' }),
    { total_amount: 0, status: 'in_preparation', currency: 'USD' }
  );
  assert.equal(sanitizeOrderForSync({ status: 'pending' }).status, 'new');
  assert.equal(sanitizeOrderForSync({ status: 'bogus' }).status, 'new');

  assert.deepEqual(
    sanitizeDonationForSync({ amount: 0, status: 'invalid', currency: 'BTC' }),
    { amount: 1, status: 'pending', currency: 'YER' }
  );

  assert.deepEqual(
    sanitizeServiceRequestForSync({
      request_type: 'bad_type',
      status: 'bad_status',
      satisfaction_rating: 9,
    }),
    {
      request_type: 'support',
      status: 'new',
      satisfaction_rating: 5,
    }
  );

  assert.deepEqual(
    sanitizeCampaignForSync({ type: 'other', status: 'invalid', target_amount: -10, donor_count: -2 }),
    { type: 'seasonal', status: 'active', target_amount: 0, donor_count: 0 }
  );

  assert.deepEqual(
    sanitizeInitiativeForSync({ stage: 'nonexistent', budget: -500 }),
    { stage: 'idea', budget: 0 }
  );

  assert.deepEqual(
    sanitizeProjectForSync({ category: 'other', budget: -100, completion_rate: 120 }),
    { category: 'developmental', budget: 0, completion_rate: 100 }
  );
});

test('resolveSafeImageUrl validates protocols and strips invalid URLs', () => {
  assert.equal(resolveSafeImageUrl(' https://example.com/img.jpg '), 'https://example.com/img.jpg');
  assert.equal(resolveSafeImageUrl('/logo-reform.svg'), '/logo-reform.svg');
  assert.equal(resolveSafeImageUrl('javascript:alert(1)', '/fallback.png'), '/fallback.png');
  assert.equal(resolveSafeImageUrl('   ', '/fallback.png'), '/fallback.png');
});

test('filterPublicNewsTicker interprets date-only YYYY-MM-DD start_date and end_date in local calendar boundaries', () => {
  const localMorningMs = new Date(2026, 11, 11, 1, 13, 0).getTime();
  const prevDayEndMs = new Date(2026, 11, 10, 23, 59, 0).getTime();
  const nextDayMs = new Date(2026, 11, 12, 0, 1, 0).getTime();

  const items = [
    {
      id: 'local-date-item',
      is_active: true,
      is_visible: true,
      start_date: '2026-12-11',
      end_date: '2026-12-11',
      created_at: '2026-12-10T22:00:00Z',
    },
  ];

  assert.equal(filterPublicNewsTicker(items, prevDayEndMs).length, 0);
  assert.equal(filterPublicNewsTicker(items, localMorningMs).length, 1);
  assert.equal(filterPublicNewsTicker(items, nextDayMs).length, 0);
});

