import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterUserActivityPayload,
  normalizePhoneForMatch,
  resolveEnabledProfilePortals,
} from './userProfileHelpers';

test('normalizePhoneForMatch compares local and +967 prefixed mobile numbers safely', () => {
  assert.equal(normalizePhoneForMatch('+967770123456'), '770123456');
  assert.equal(normalizePhoneForMatch('770123456'), '770123456');
  assert.equal(normalizePhoneForMatch('123'), '');
});

test('resolveEnabledProfilePortals disables tabs when corresponding settings or menu links are disabled', () => {
  const allEnabled = resolveEnabledProfilePortals({}, []);
  assert.deepEqual(allEnabled, { requests: true, donations: true, volunteers: true });

  const volDisabled = resolveEnabledProfilePortals({ show_volunteering_section: false }, []);
  assert.deepEqual(volDisabled, { requests: true, donations: true, volunteers: false });

  const menuDisabled = resolveEnabledProfilePortals(
    {},
    [
      { url: '/response', is_active: false },
      { url: '/impact', is_active: false },
      { url: '/volunteers', is_active: true },
    ]
  );
  assert.deepEqual(menuDisabled, { requests: false, donations: false, volunteers: true });
});

test('filterUserActivityPayload isolates strictly signed-in user records without cross-user leakage', () => {
  const user = {
    id: 'user-uuid-1',
    email: 'donor@example.com',
    phone: '+967771112233',
    full_name: 'أحمد علي',
  };

  const result = filterUserActivityPayload(
    {
      serviceRequests: [
        { id: 'sr-1', applicant_email: 'donor@example.com', subject: 'طلب مساعدة' },
        { id: 'sr-2', applicant_email: 'other@example.com', subject: 'طلب آخر' },
      ],
      volunteerApplications: [
        { id: 'va-1', user_id: 'user-uuid-1', opportunity_id: 'opp-1', volunteer_name: 'أحمد علي' },
        { id: 'va-2', user_id: 'user-uuid-2', opportunity_id: 'opp-1', volunteer_name: 'شخص آخر' },
      ],
      donations: [
        { id: 'don-1', donor_phone: '771112233', amount: 500, status: 'confirmed' },
        { id: 'don-2', donor_phone: '779999999', amount: 1000, status: 'confirmed' },
      ],
      volunteerProfiles: [
        { id: 'vp-1', email: 'donor@example.com', accumulated_hours: 18, accumulated_points: 180 },
      ],
      volunteerCertificates: [
        { id: 'cert-1', volunteer_id: 'vp-1', opportunity_id: 'opp-1', total_hours: 18 },
        { id: 'cert-2', volunteer_id: 'vp-other', opportunity_id: 'opp-1', total_hours: 10 },
      ],
      volunteerHours: [{ id: 'vh-1', volunteer_id: 'vp-1', hours_logged: 18 }],
      volunteerPoints: [{ id: 'vpt-1', volunteer_id: 'vp-1', points: 180 }],
      volunteerOpportunities: [{ id: 'opp-1', title: 'مبادرة العطاء' }],
    },
    user
  );

  assert.equal(result.serviceRequests.length, 1);
  assert.equal(result.serviceRequests[0].id, 'sr-1');
  assert.equal(result.volunteerApplications.length, 1);
  assert.equal(result.volunteerApplications[0].opportunity_title, 'مبادرة العطاء');
  assert.equal(result.donations.length, 1);
  assert.equal(result.donations[0].id, 'don-1');
  assert.equal(result.volunteerCertificates.length, 1);
  assert.equal(result.volunteerCertificates[0].id, 'cert-1');
  assert.equal(result.totalHours, 18);
  assert.equal(result.totalPoints, 180);
});
