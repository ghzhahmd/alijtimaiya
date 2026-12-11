import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PublishIdempotencyGuard,
  buildCleanUrlWithoutSubmitParams,
  createIdempotencyKey,
  normalizePublishFingerprint,
} from './publishIdempotency';

test('PublishIdempotencyGuard blocks double clicks, committed keys, and rapid duplicate titles', () => {
  let now = 1_000_000;
  const guard = new PublishIdempotencyGuard(() => now);
  const key1 = createIdempotencyKey('art');
  const fp = normalizePublishFingerprint({
    scope: 'awareness',
    type: 'video',
    title: '  إطلاق حملة   الوعي  ',
  });

  // First acquire passes
  assert.equal(guard.tryAcquire(key1, fp).allowed, true);

  // Double click while still in-flight must be blocked
  const secondClick = guard.tryAcquire(key1, fp);
  assert.equal(secondClick.allowed, false);
  assert.equal(secondClick.reason, 'in_flight');

  // Mark succeeded
  guard.markSucceeded(key1, fp);

  // Re-submitting exact key is blocked
  const replayKey = guard.tryAcquire(key1, fp);
  assert.equal(replayKey.allowed, false);
  assert.equal(replayKey.reason, 'already_committed');

  // Opening another attempt within 15s with a brand new key for the same title+type is blocked
  now += 4000;
  const newKey = createIdempotencyKey('art');
  const quickDup = guard.tryAcquire(newKey, fp, 15000);
  assert.equal(quickDup.allowed, false);
  assert.equal(quickDup.reason, 'recent_duplicate');

  // After 15s window passes, publishing a new entry succeeds
  now += 20000;
  assert.equal(guard.tryAcquire(newKey, fp, 15000).allowed, true);
});

test('PublishIdempotencyGuard allows retry when releaseFailed is called', () => {
  const guard = new PublishIdempotencyGuard();
  const key = createIdempotencyKey('ticker');
  const fp = normalizePublishFingerprint({ scope: 'news_ticker', title: 'خبر اختباري' });

  assert.equal(guard.tryAcquire(key, fp).allowed, true);
  guard.releaseFailed(key);
  assert.equal(guard.tryAcquire(key, fp).allowed, true);
});

test('buildCleanUrlWithoutSubmitParams removes temporary submission params without breaking route or tab', () => {
  const url = '/admin?tab=content&hub=media&submit=1&action=publish&idempotency_key=abc#top';
  assert.equal(buildCleanUrlWithoutSubmitParams(url), '/admin?tab=content&hub=media#top');
  assert.equal(buildCleanUrlWithoutSubmitParams('/admin?tab=content'), '/admin?tab=content');
});
