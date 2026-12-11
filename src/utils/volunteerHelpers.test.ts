/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MANAGED_OPPORTUNITY_TYPES,
  VOLUNTEER_SHOWCASE_CONFIG_VERSION,
  buildOpportunityTypeSlug,
  computeRemainingRegistrationDays,
  extractUniqueCustomNationalities,
  generateCertificateVerificationCode,
  getOpportunityTypeLabel,
  normalizeManagedOpportunityTypes,
  resolveOpportunityStatus,
  resolveVolunteerShowcaseConfig,
  sanitizeVolunteerLocation,
  selectHomeVolunteerOpportunities,
} from './volunteerHelpers';
import type { VolunteerOpportunity } from '../types/phase2';

test('resolveVolunteerShowcaseConfig migrates legacy v1 configs to hide the 4 restricted card fields by default', () => {
  const migrated = resolveVolunteerShowcaseConfig({
    slide_interval_seconds: 8,
    visibility: {
      image: true,
      title: true,
      description: true,
      type: true,
      event_type: true,
      organizer_name: true,
      location: true,
      required_gender: true,
      required_nationality: true, // Legacy v1 default was true; v2 migration must enforce hidden default
      required_count: true,
      credit_hours: true,
      points_reward: true,
      start_date: true,
      end_date: true,
      conditions: true,
      status: true,
    },
  });

  assert.equal(migrated.config_version, VOLUNTEER_SHOWCASE_CONFIG_VERSION);
  assert.equal(migrated.max_home_cards, 10);
  assert.equal(migrated.visibility.required_gender, false);
  assert.equal(migrated.visibility.required_nationality, false);
  assert.equal(migrated.visibility.start_date, false);
  assert.equal(migrated.visibility.end_date, false);
  assert.equal(migrated.visibility.conditions, false);
  assert.equal(migrated.visibility.remaining_days, true);
  assert.equal(migrated.visibility.organizer_name, true);
});

test('resolveVolunteerShowcaseConfig migrates legacy v2 configs with required_gender=true to v3 hidden defaults and respects explicit v3 overrides', () => {
  const migratedFromV2 = resolveVolunteerShowcaseConfig({
    config_version: 2,
    visibility: {
      image: true,
      title: true,
      description: true,
      type: true,
      event_type: true,
      organizer_name: true,
      location: true,
      required_gender: true,
      required_nationality: true,
      required_count: true,
      credit_hours: true,
      points_reward: true,
      start_date: true,
      end_date: true,
      conditions: true,
      status: true,
      remaining_days: true,
    },
  });

  assert.equal(migratedFromV2.config_version, VOLUNTEER_SHOWCASE_CONFIG_VERSION);
  assert.equal(migratedFromV2.visibility.required_gender, false);
  assert.equal(migratedFromV2.visibility.required_nationality, false);
  assert.equal(migratedFromV2.visibility.start_date, false);
  assert.equal(migratedFromV2.visibility.end_date, false);
  assert.equal(migratedFromV2.visibility.conditions, false);

  const v3Override = resolveVolunteerShowcaseConfig({
    config_version: 3,
    max_home_cards: 75,
    slide_interval_seconds: 1,
    visibility: {
      image: true,
      title: true,
      description: true,
      type: true,
      event_type: true,
      organizer_name: false,
      location: true,
      required_gender: false,
      required_nationality: true,
      required_count: true,
      credit_hours: true,
      points_reward: true,
      start_date: true,
      end_date: false,
      conditions: true,
      status: true,
      remaining_days: false,
    },
  });

  assert.equal(v3Override.max_home_cards, 50);
  assert.equal(v3Override.slide_interval_seconds, 5); // <2 (except 0) falls back to default 5
  assert.equal(
    resolveVolunteerShowcaseConfig({ config_version: 3, slide_interval_seconds: 0 }).slide_interval_seconds,
    0
  );
  assert.equal(v3Override.visibility.required_nationality, true);
  assert.equal(v3Override.visibility.start_date, true);
  assert.equal(v3Override.visibility.end_date, false);
  assert.equal(v3Override.visibility.conditions, true);
  assert.equal(v3Override.visibility.organizer_name, false);
  assert.equal(v3Override.visibility.required_gender, false);
  assert.equal(v3Override.visibility.remaining_days, false);
});

test('managed opportunity types support ordering, deduplication, dynamic slugs, and label resolution', () => {
  const customTypes = normalizeManagedOpportunityTypes([
    { id: 'medical', label: 'تطوع صحي', is_visible: true, order_index: 2 },
    { id: 'field', label: 'ميداني مطوّر', is_visible: true, order_index: 0, is_system: true },
    { id: 'field', label: 'مكرر', is_visible: false, order_index: 1 },
  ]);

  assert.equal(customTypes.length, 2);
  assert.equal(customTypes[0].id, 'field');
  assert.equal(customTypes[0].order_index, 0);
  assert.equal(customTypes[1].id, 'medical');
  assert.equal(customTypes[1].order_index, 1);

  assert.equal(
    getOpportunityTypeLabel('field', { opportunity_types: customTypes }),
    'ميداني مطوّر'
  );
  assert.equal(
    getOpportunityTypeLabel('medical', { opportunity_types: customTypes }),
    'تطوع صحي'
  );
  assert.equal(
    getOpportunityTypeLabel('virtual', { opportunity_types: customTypes }),
    'تطوع افتراضي (عن بُعد)'
  );

  const slug1 = buildOpportunityTypeSlug('Health Relief', ['health_relief']);
  assert.equal(slug1, 'health_relief_2');

  const arSlug = buildOpportunityTypeSlug('إغاثة عاجلة', DEFAULT_MANAGED_OPPORTUNITY_TYPES.map((t) => t.id));
  assert.match(arSlug, /^type_[a-z0-9]+$/);
});

test('selectHomeVolunteerOpportunities returns latest N open opportunities sorted newest first', () => {
  const opps: VolunteerOpportunity[] = Array.from({ length: 14 }, (_, idx) => ({
    id: `opp-${idx + 1}`,
    title: `Opportunity ${idx + 1}`,
    description: 'desc',
    type: 'field',
    location: 'Sanaa',
    required_volunteers: 5,
    registered_volunteers: 0,
    hours_allocated: 3,
    points_reward: 10,
    start_date: '2026-12-01',
    end_date: '2026-12-10',
    is_open: idx !== 13, // opp-14 is closed so excluded
    skills_required: [],
    created_at: new Date(Date.UTC(2026, 11, 1, 0, idx)).toISOString(),
  }));

  const selectedDefault = selectHomeVolunteerOpportunities(opps, undefined);
  assert.equal(selectedDefault.length, 10);
  assert.equal(selectedDefault[0].id, 'opp-13'); // newest open
  assert.equal(selectedDefault[9].id, 'opp-4');

  const selectedFour = selectHomeVolunteerOpportunities(opps, { max_home_cards: 4, config_version: 2 });
  assert.equal(selectedFour.length, 4);
  assert.deepEqual(
    selectedFour.map((o) => o.id),
    ['opp-13', 'opp-12', 'opp-11', 'opp-10']
  );
});

test('computeRemainingRegistrationDays calculates accurate calendar countdown states and rejects empty/invalid dates', () => {
  assert.equal(computeRemainingRegistrationDays({ end_date: '' }, '2026-12-01'), null);
  assert.equal(computeRemainingRegistrationDays({ end_date: 'not-a-date' }, '2026-12-01'), null);

  const expired = computeRemainingRegistrationDays({ end_date: '2026-11-30' }, '2026-12-01');
  assert.equal(expired?.state, 'expired');
  assert.equal(expired?.badgeText, 'انتهى التسجيل');

  const lastDay = computeRemainingRegistrationDays({ end_date: '2026-12-01' }, '2026-12-01');
  assert.equal(lastDay?.state, 'last_day');
  assert.equal(lastDay?.badgeText, 'اليوم الأخير');

  const oneDay = computeRemainingRegistrationDays({ end_date: '2026-12-02' }, '2026-12-01');
  assert.equal(oneDay?.badgeText, 'باقي يوم واحد');
  assert.equal(oneDay?.state, 'urgent');

  const twoDays = computeRemainingRegistrationDays({ end_date: '2026-12-03' }, '2026-12-01');
  assert.equal(twoDays?.badgeText, 'باقي يومان');

  const sevenDays = computeRemainingRegistrationDays({ end_date: '2026-12-08' }, '2026-12-01');
  assert.equal(sevenDays?.badgeText, 'باقي 7 أيام');
  assert.equal(sevenDays?.state, 'active');

  const fifteenDays = computeRemainingRegistrationDays({ end_date: '2026-12-16' }, '2026-12-01');
  assert.equal(fifteenDays?.badgeText, 'باقي 15 يوماً');
});

test('extractUniqueCustomNationalities deduplicates custom entries and filters out legacy placeholder strings', () => {
  const list = extractUniqueCustomNationalities(
    [
      { nationality_requirement: 'custom', custom_nationality: 'يحددها الأدمن يدوياً' },
      { nationality_requirement: 'custom', custom_nationality: 'سورية' },
      { nationality_requirement: 'any', custom_nationality: 'أي جنسية' },
    ],
    {
      custom_nationalities: ['سورية', 'سعودية', 'الجنسية اليمنية'],
    }
  );

  assert.deepEqual(list, ['سورية', 'سعودية']);
});

test('generateCertificateVerificationCode emits standardized uppercase ALJ code', () => {
  const code = generateCertificateVerificationCode('app-1-opp-2', new Date('2026-12-01T10:00:00Z'));
  assert.match(code, /^ALJ-2026-[A-Z0-9]{8}$/);
});

test('sanitizeVolunteerLocation strips عن بعد / عن بُعد variants and trailing separators cleanly', () => {
  assert.equal(sanitizeVolunteerLocation('قطاع المطار . (عن بُعد)'), 'قطاع المطار');
  assert.equal(sanitizeVolunteerLocation('صنعاء - الميدان الاجتماعي / عن بُعد'), 'صنعاء - الميدان الاجتماعي');
  assert.equal(sanitizeVolunteerLocation('مأرب (عن بعد)'), 'مأرب');
  assert.equal(sanitizeVolunteerLocation('عن بُعد (افتراضي)'), '');
  assert.equal(sanitizeVolunteerLocation('عن بعد'), '');
  assert.equal(sanitizeVolunteerLocation('مأرب - الروضة'), 'مأرب - الروضة');
});

test('resolveOpportunityStatus returns expired and blocks applications once end_date has passed', () => {
  const baseOpp: VolunteerOpportunity = {
    id: 'opp-exp',
    title: 'لجنة تنظيمية',
    description: 'وصف',
    type: 'field',
    location: 'مأرب',
    required_volunteers: 5,
    registered_volunteers: 0,
    hours_allocated: 2,
    points_reward: 0,
    start_date: '2026-11-29',
    end_date: '2026-12-01',
    is_open: true,
    skills_required: [],
    created_at: '2026-11-29T00:00:00Z',
  };

  const onEndDay = resolveOpportunityStatus(baseOpp, '2026-12-01');
  assert.equal(onEndDay.code, 'open');
  assert.equal(onEndDay.label, 'متاحة للتسجيل');
  assert.equal(onEndDay.canApply, true);

  const afterEndDay = resolveOpportunityStatus(baseOpp, '2026-12-02');
  assert.equal(afterEndDay.code, 'expired');
  assert.equal(afterEndDay.label, 'انتهى التسجيل');
  assert.equal(afterEndDay.canApply, false);

  const closedOpp = resolveOpportunityStatus({ ...baseOpp, is_open: false }, '2026-12-02');
  assert.equal(closedOpp.code, 'closed');
  assert.equal(closedOpp.canApply, false);
});
