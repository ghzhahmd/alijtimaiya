/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * اختبارات الوحدة لنواة المزامنة وكشف التعارضات وتوحيد العقود (node:test)
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyConflictResolution,
  computeRecordContentHash,
  detectTwoDeviceConflict,
  diffRecordFields,
  isFalsePositiveConflict,
  normalizeEmptyStringsToNull,
  patchAttachmentUrlsInValue,
  parseCompositeKeyFilter,
  reconcileRemoteSnapshot,
  sanitizeAwarenessArticlePayload,
  shouldAdvanceLastSyncWatermark,
  shouldAutoResolveMissingRemoteUpdate,
} from './offline_sync_core.js';

import {
  COMPOSITE_PK_TABLES,
  NON_UUID_PK_TABLES,
  dbReportRowToSmartReport,
  dbReportRowToTransparencyItem,
  getEntityDescriptor,
  getRecordPrimaryKeyValue,
  isCompositePkTable,
  isUuidPkTable,
  smartReportToDbReportRow,
  transparencyItemToDbReportRow,
} from './schema_registry.js';

test('schema_registry: system_notifications is non-UUID text PK while composite RBAC keys are supported', () => {
  assert.equal(NON_UUID_PK_TABLES.has('system_notifications'), true);
  assert.equal(isUuidPkTable('system_notifications'), false);

  assert.deepEqual(COMPOSITE_PK_TABLES.user_roles, ['user_id', 'role_id']);
  assert.deepEqual(COMPOSITE_PK_TABLES.role_permissions, ['role_id', 'permission_id']);
  assert.equal(isCompositePkTable('user_roles'), true);
  assert.equal(isCompositePkTable('role_permissions'), true);

  const notifDesc = getEntityDescriptor('system_notifications');
  assert.equal(notifDesc?.pkType, 'text');
  assert.equal(notifDesc?.supabaseTable, 'system_notifications');

  const rolePermPk = getRecordPrimaryKeyValue('role_permissions', {
    role_id: 'r-1',
    permission_id: 'p-2',
  });
  assert.equal(rolePermPk, 'r-1::p-2');
});

test('computeRecordContentHash & diffRecordFields ignore transient sync metadata and key ordering', () => {
  const a = {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'مشروع السقيا',
    budget: 50000,
    updated_at: '2026-11-28T01:00:00Z',
    sync_status: 'saved_local',
  };
  const b = {
    budget: 50000,
    title: 'مشروع السقيا',
    id: '11111111-1111-4111-8111-111111111111',
    updated_at: '2026-11-28T09:00:00Z',
    sync_status: 'synced',
    _offlineQueued: true,
  };

  assert.equal(computeRecordContentHash(a), computeRecordContentHash(b));
  assert.deepEqual(diffRecordFields(a, b), []);

  const modified = { ...b, budget: 75000 };
  assert.notEqual(computeRecordContentHash(a), computeRecordContentHash(modified));
  assert.deepEqual(diffRecordFields(a, modified), ['budget']);
});

test('detectTwoDeviceConflict detects concurrent updates, server-side deletions, and hash changes without updated_at', () => {
  const baseRow = {
    id: '22222222-2222-4222-8222-222222222222',
    title: 'حملة الشتاء',
    target_amount: 10000,
    updated_at: '2026-11-28T08:00:00Z',
  };
  const baseHash = computeRecordContentHash(baseRow);

  // 1. Same content -> no conflict even if remote updated_at advanced
  const identicalRes = detectTwoDeviceConflict({
    table: 'campaigns',
    action: 'update',
    localData: { ...baseRow, updated_at: '2026-11-28T10:00:00Z' },
    remoteRecord: { ...baseRow, updated_at: '2026-11-28T09:30:00Z' },
    baseUpdatedAt: '2026-11-28T08:00:00Z',
    baseHash,
  });
  assert.equal(identicalRes.hasConflict, false);

  // 2. Concurrent edit with newer remote updated_at -> conflict detected
  const timestampConflict = detectTwoDeviceConflict({
    table: 'campaigns',
    action: 'update',
    localData: { ...baseRow, target_amount: 15000 },
    remoteRecord: { ...baseRow, target_amount: 20000, updated_at: '2026-11-28T09:00:00Z' },
    baseUpdatedAt: '2026-11-28T08:00:00Z',
    baseHash,
  });
  assert.equal(timestampConflict.hasConflict, true);
  assert.deepEqual(timestampConflict.changedFields, ['target_amount']);

  // 3. Soft deleted remotely -> conflict detected
  const softDeletedConflict = detectTwoDeviceConflict({
    table: 'campaigns',
    action: 'update',
    localData: { ...baseRow, target_amount: 15000 },
    remoteRecord: { ...baseRow, deleted_at: '2026-11-28T09:15:00Z' },
    baseUpdatedAt: '2026-11-28T08:00:00Z',
    baseHash,
  });
  assert.equal(softDeletedConflict.hasConflict, true);

  // 4. Hard deleted remotely (remoteRecord null) -> conflict detected
  const missingConflict = detectTwoDeviceConflict({
    table: 'campaigns',
    action: 'update',
    localData: { ...baseRow, target_amount: 15000 },
    remoteRecord: null,
    baseUpdatedAt: '2026-11-28T08:00:00Z',
    baseHash,
  });
  assert.equal(missingConflict.hasConflict, true);

  // 5. Table without updated_at (e.g., volunteer_applications) caught via baseHash
  const appBase = { id: '33333333-3333-4333-8333-333333333333', status: 'pending', motivation: 'أول' };
  const appConflict = detectTwoDeviceConflict({
    table: 'volunteer_applications',
    action: 'update',
    localData: { ...appBase, status: 'approved' },
    remoteRecord: { ...appBase, status: 'rejected' },
    baseHash: computeRecordContentHash(appBase),
  });
  assert.equal(appConflict.hasConflict, true);
  assert.deepEqual(appConflict.changedFields, ['status']);
});

test('reconcileRemoteSnapshot propagates cross-device deletions, protects pending queue items, and handles >100 rows cleanly', () => {
  // Exceeding 100-record ceiling (e.g. 145 rows)
  const makeUuid = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  const remote145 = Array.from({ length: 145 }, (_, idx) => ({
    id: makeUuid(idx + 1),
    title: `مشروع رقم ${idx + 1}`,
    updated_at: '2026-11-28T10:00:00Z',
  }));

  const localRows = [
    { id: makeUuid(1), title: 'تعديل محلي معلق', updated_at: '2026-11-28T09:00:00Z' },
    { id: makeUuid(2), title: 'سجل محذوف على الجهاز أ', updated_at: '2026-11-28T09:00:00Z' },
    { id: makeUuid(999), title: 'سجل محذوف من السحابة بالكامل', updated_at: '2026-11-28T08:00:00Z' },
  ];

  // Simulate remote deleted makeUuid(999) and soft-deleted makeUuid(2)
  const remoteSnapshot = [
    ...remote145.filter((r) => r.id !== makeUuid(2)),
    { id: makeUuid(2), title: 'سجل محذوف على الجهاز أ', deleted_at: '2026-11-28T10:05:00Z' },
  ];

  const fullResult = reconcileRemoteSnapshot({
    table: 'projects',
    localRows,
    remoteRows: remoteSnapshot,
    protectedIds: new Set([makeUuid(1)]),
    pendingDeleteIds: new Set([makeUuid(3)]),
    isPartialPull: false,
    pullFailed: false,
  });

  // 145 total - makeUuid(2) soft deleted - makeUuid(3) pending local delete = 143
  assert.equal(fullResult.merged.length, 143);
  // makeUuid(1) kept its protected local edit
  const p1 = fullResult.merged.find((r) => r.id === makeUuid(1));
  assert.equal(p1?.title, 'تعديل محلي معلق');
  // makeUuid(2), makeUuid(3), and makeUuid(999) do not reappear
  assert.equal(fullResult.merged.some((r) => r.id === makeUuid(2)), false);
  assert.equal(fullResult.merged.some((r) => r.id === makeUuid(3)), false);
  assert.equal(fullResult.merged.some((r) => r.id === makeUuid(999)), false);

  // Pull failure never wipes local data
  const failedPullResult = reconcileRemoteSnapshot({
    table: 'projects',
    localRows,
    remoteRows: [],
    pullFailed: true,
  });
  assert.equal(failedPullResult.merged.length, localRows.length);

  // Partial incremental pull retains existing local records not in delta
  const partialResult = reconcileRemoteSnapshot({
    table: 'projects',
    localRows: [{ id: makeUuid(10), title: 'قديم', updated_at: '2026-11-28T08:00:00Z' }],
    remoteRows: [{ id: makeUuid(11), title: 'جديد', updated_at: '2026-11-28T11:00:00Z' }],
    isPartialPull: true,
  });
  assert.equal(partialResult.merged.length, 2);
});

test('shouldAdvanceLastSyncWatermark only returns true when all queues, conflicts, attachments, and pulls are clean', () => {
  assert.equal(
    shouldAdvanceLastSyncWatermark({
      pendingQueueCount: 0,
      failedQueueCount: 0,
      needsReviewCount: 0,
      unresolvedConflictsCount: 0,
      pendingAttachmentsCount: 0,
      failedAttachmentsCount: 0,
      hadPullErrors: false,
    }),
    true
  );

  assert.equal(
    shouldAdvanceLastSyncWatermark({
      pendingQueueCount: 1,
      failedQueueCount: 0,
      needsReviewCount: 0,
      unresolvedConflictsCount: 0,
    }),
    false
  );

  assert.equal(
    shouldAdvanceLastSyncWatermark({
      pendingQueueCount: 0,
      failedQueueCount: 0,
      needsReviewCount: 0,
      unresolvedConflictsCount: 0,
      pendingAttachmentsCount: 1,
    }),
    false
  );

  assert.equal(
    shouldAdvanceLastSyncWatermark({
      pendingQueueCount: 0,
      failedQueueCount: 0,
      needsReviewCount: 0,
      unresolvedConflictsCount: 0,
      hadPullErrors: true,
    }),
    false
  );
});

test('parseCompositeKeyFilter parses ::, query-string, and object composite PKs accurately', () => {
  assert.deepEqual(
    parseCompositeKeyFilter('role_permissions', 'role-uuid::perm-uuid'),
    { role_id: 'role-uuid', permission_id: 'perm-uuid' }
  );
  assert.deepEqual(
    parseCompositeKeyFilter('user_roles', 'user_id=u1&role_id=r2'),
    { user_id: 'u1', role_id: 'r2' }
  );
  assert.deepEqual(
    parseCompositeKeyFilter('user_roles', { user_id: 'u9', role_id: 'r8' }),
    { user_id: 'u9', role_id: 'r8' }
  );
  assert.equal(parseCompositeKeyFilter('projects', 'any-id'), null);
  assert.equal(parseCompositeKeyFilter('role_permissions', 'incomplete'), null);
});

test('patchAttachmentUrlsInValue replaces nested local attachment URLs with uploaded cloud URL', () => {
  const localRefs = new Set(['blob:http://localhost:3000/abc-123', 'local-att://att-1']);
  const payload = {
    id: 'evt-1',
    cover_image: 'blob:http://localhost:3000/abc-123',
    gallery: [
      { url: 'https://cdn.example.com/keep.jpg', caption: 'محفوظة' },
      { url: 'local-att://att-1', caption: 'معلقة' },
    ],
    unchanged: 42,
  };

  const { value, changed } = patchAttachmentUrlsInValue(
    payload,
    localRefs,
    'https://supabase.storage.example/media/uploaded.jpg'
  );

  assert.equal(changed, true);
  assert.equal(value.cover_image, 'https://supabase.storage.example/media/uploaded.jpg');
  assert.equal(value.gallery[0].url, 'https://cdn.example.com/keep.jpg');
  assert.equal(value.gallery[1].url, 'https://supabase.storage.example/media/uploaded.jpg');
  assert.equal(value.unchanged, 42);
});

test('smart_reports and transparency_items round-trip cleanly through public.reports canonical mapper', () => {
  const ts = '2026-11-28T12:00:00Z';
  const smartInput = {
    id: '44444444-4444-4444-8444-444444444444',
    title: 'تقرير الربع الرابع',
    reportType: 'تقرير مالي',
    scope: 'المانحون',
    period: 'Q4-2026',
    status: 'under_review',
    contentMarkdown: '# ملخص الأداء',
    generated_by: 'المدير التنفيذي',
    statsSnapshot: { totalDonations: 120000 },
  };
  const dbRow = smartReportToDbReportRow(smartInput, ts);
  assert.equal(dbRow.status, 'review');
  assert.equal(dbRow.category, 'smart_report:تقرير مالي');
  const backSmart = dbReportRowToSmartReport(dbRow);
  assert.equal(backSmart.title, smartInput.title);
  assert.equal(backSmart.status, 'under_review');
  assert.equal(backSmart.statsSnapshot.totalDonations, 120000);

  const transInput = {
    id: '55555555-5555-4555-8555-555555555555',
    title: 'القوائم المالية المدققة',
    type: 'audit_certificate',
    year: 2026,
    period: 'سنوي',
    summary: 'تقرير المراجع المستقل',
    file_url: 'https://example.com/audit.pdf',
    verified_by: 'مكتب التدقيق',
    is_public: true,
  };
  const dbTrans = transparencyItemToDbReportRow(transInput, ts);
  assert.equal(dbTrans.status, 'published');
  const backTrans = dbReportRowToTransparencyItem(dbTrans);
  assert.equal(backTrans.type, 'audit_certificate');
  assert.equal(backTrans.year, 2026);
  assert.equal(backTrans.verified_by, 'مكتب التدقيق');
  assert.equal(backTrans.is_public, true);
});

test('classifyConflictResolution auto-resolves updates targeting server-deleted or missing records as server_wins', () => {
  const localRow = {
    id: '66666666-6666-4666-8666-666666666666',
    title: 'خبر تم حذفه مركزياً',
    updated_at: '2026-12-03T10:00:00Z',
  };

  // Hard deleted remotely -> autoResolution server_wins & removeLocalCache
  const missingRes = classifyConflictResolution({
    table: 'awareness_articles',
    action: 'update',
    localData: localRow,
    remoteRecord: null,
  });
  assert.equal(missingRes.detection.hasConflict, true);
  assert.equal(missingRes.detection.conflictType, 'remote_deleted');
  assert.equal(missingRes.autoResolution, 'server_wins');
  assert.equal(missingRes.removeLocalCache, true);
  assert.equal(shouldAutoResolveMissingRemoteUpdate({ action: 'update', remoteRecord: null }), true);

  // Soft deleted remotely -> autoResolution server_wins & removeLocalCache
  const softDeletedRes = classifyConflictResolution({
    table: 'campaigns',
    action: 'update',
    localData: localRow,
    remoteRecord: { ...localRow, deleted_at: '2026-12-03T11:00:00Z' },
  });
  assert.equal(softDeletedRes.detection.hasConflict, true);
  assert.equal(softDeletedRes.autoResolution, 'server_wins');
  assert.equal(softDeletedRes.removeLocalCache, true);

  // Live concurrent edit mismatch -> remains manual review (autoResolution = null)
  const mismatchRes = classifyConflictResolution({
    table: 'campaigns',
    action: 'update',
    localData: { ...localRow, title: 'عنوان محلي' },
    remoteRecord: { ...localRow, title: 'عنوان سحابي', updated_at: '2026-12-03T12:00:00Z' },
    baseUpdatedAt: '2026-12-03T09:00:00Z',
  });
  assert.equal(mismatchRes.detection.hasConflict, true);
  assert.equal(mismatchRes.detection.conflictType, 'version_mismatch');
  assert.equal(mismatchRes.autoResolution, null);
  assert.equal(mismatchRes.removeLocalCache, false);
});

test('sanitizeAwarenessArticlePayload strips author_name and normalizes empty URL fields to null', () => {
  const sanitized = sanitizeAwarenessArticlePayload({
    id: '77777777-7777-4777-8777-777777777777',
    title: 'مقال توعوي',
    author: '',
    author_name: 'د. وضاح العربي',
    media_url: '',
    image_url: '   ',
    thumbnail_url: '/logo-reform.svg',
  });

  assert.equal(sanitized.author, 'د. وضاح العربي');
  assert.equal('author_name' in sanitized, false);
  assert.equal(sanitized.media_url, null);
  assert.equal(sanitized.image_url, null);
  assert.equal(sanitized.thumbnail_url, null);

  // When author already set, preserve author and still drop author_name + keep valid URLs
  const withValidUrls = sanitizeAwarenessArticlePayload({
    id: '88888888-8888-4888-8888-888888888888',
    author: 'المحرّر الرئيسي',
    author_name: 'اسم بديل',
    media_url: 'https://cdn.example.com/video.mp4',
    image_url: 'https://cdn.example.com/cover.jpg',
    thumbnail_url: 'https://cdn.example.com/thumb.jpg',
  });

  assert.equal(withValidUrls.author, 'المحرّر الرئيسي');
  assert.equal('author_name' in withValidUrls, false);
  assert.equal(withValidUrls.media_url, 'https://cdn.example.com/video.mp4');
  assert.equal(withValidUrls.image_url, 'https://cdn.example.com/cover.jpg');
  assert.equal(withValidUrls.thumbnail_url, 'https://cdn.example.com/thumb.jpg');
});

test('empty strings vs null and views_count server increments never trigger false conflicts', () => {
  const localFormRow = {
    id: '99999999-9999-4999-8999-999999999999',
    title: 'مقال توعوي ميداني',
    summary: '',
    media_url: '   ',
    views_count: 10,
    updated_at: '2026-12-10T08:00:00Z',
  };

  const remoteDbRow = {
    id: '99999999-9999-4999-8999-999999999999',
    title: 'مقال توعوي ميداني',
    summary: null,
    views_count: 425,
    updated_at: '2026-12-10T14:30:00Z',
  };

  assert.equal(computeRecordContentHash(localFormRow), computeRecordContentHash(remoteDbRow));
  assert.deepEqual(diffRecordFields(localFormRow, remoteDbRow), []);

  const conflictRes = detectTwoDeviceConflict({
    table: 'awareness_articles',
    action: 'update',
    localData: localFormRow,
    remoteRecord: remoteDbRow,
    baseUpdatedAt: '2026-12-10T07:00:00Z',
    baseHash: computeRecordContentHash(localFormRow),
    itemTimestamp: Date.parse('2026-12-10T08:00:00Z'),
  });
  assert.equal(conflictRes.hasConflict, false);

  assert.equal(
    isFalsePositiveConflict({ localVersion: localFormRow, remoteVersion: remoteDbRow }),
    true
  );
  assert.equal(
    isFalsePositiveConflict({
      localVersion: { ...localFormRow, title: 'عنوان معدل' },
      remoteVersion: remoteDbRow,
    }),
    false
  );

  const normalized = normalizeEmptyStringsToNull({ title: 'اختبار', summary: '', note: '   ', zero: 0 });
  assert.equal(normalized.summary, null);
  assert.equal(normalized.note, null);
  assert.equal(normalized.zero, 0);
});

