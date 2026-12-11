import test from 'node:test';
import assert from 'node:assert/strict';
import { mapDbImpactMakerRow, normalizeImpactMakersList } from './impactMakers';

test('mapDbImpactMakerRow maps raw Supabase impact_makers row safely with numeric beneficiaries_served', () => {
  const mapped = mapDbImpactMakerRow({
    id: 'a1b2c3d4-0000-4000-8000-000000000001',
    full_name: 'دفوهم',
    category: 'تمكين اقتصادي وأسر منتجة',
    medal_tier: 'gold',
    achievements_summary: 'منح وسام الاجتماعية وصناع الأثر للقائمين على مبادرة "دفوهم"',
    impact_score: 10,
    is_public: true,
    created_at: '2026-11-30T10:00:00.000Z',
  });

  assert.equal(mapped.name, 'دفوهم');
  assert.equal(mapped.field, 'تمكين اقتصادي وأسر منتجة');
  assert.equal(mapped.beneficiaries_served, 10);
  assert.equal(mapped.has_social_medal, true);
  assert.equal(mapped.medal_award_date, '2026-11-30');
  assert.deepEqual(mapped.achievements, ['منح وسام الاجتماعية وصناع الأثر للقائمين على مبادرة "دفوهم"']);
  assert.doesNotThrow(() => mapped.beneficiaries_served.toLocaleString('ar-SA'));
});

test('normalizeImpactMakersList handles null/undefined/malformed fields without throwing', () => {
  const result = normalizeImpactMakersList([
    null,
    undefined,
    { id: '', full_name: 'بلا معرف' },
    {
      id: 'maker-2',
      name: 'مبادرة الخير',
      beneficiaries_served: null,
      impact_score: 'not-a-number',
      achievements: 'مخرج أول\nمخرج ثاني',
      has_social_medal: null,
    },
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'maker-2');
  assert.equal(result[0].beneficiaries_served, 0);
  assert.equal(result[0].has_social_medal, false);
  assert.deepEqual(result[0].achievements, ['مخرج أول', 'مخرج ثاني']);
  assert.doesNotThrow(() => result[0].beneficiaries_served.toLocaleString('ar-SA'));
});
