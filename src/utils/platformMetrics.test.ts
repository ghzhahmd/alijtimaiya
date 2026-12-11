/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_SESSION_TTL_MS,
  computePlatformGrowthRate,
  computeUpdatedPlatformMetrics,
  getAdenDateKey,
  pruneActiveSessions,
  shiftAdenDateKey,
} from './platformMetrics';

test('getAdenDateKey computes Asia/Aden (UTC+3) calendar day accurately around UTC midnight', () => {
  // 2026-12-07 21:30:00 UTC is already 2026-12-08 00:30:00 in Asia/Aden (UTC+3)
  const lateUtcMs = Date.UTC(2026, 11, 7, 21, 30, 0);
  assert.equal(getAdenDateKey(lateUtcMs), '2026-12-08');

  // 2026-12-07 20:59:00 UTC is still 2026-12-07 23:59:00 in Asia/Aden
  const beforeAdenMidnightMs = Date.UTC(2026, 11, 7, 20, 59, 0);
  assert.equal(getAdenDateKey(beforeAdenMidnightMs), '2026-12-07');
});

test('computeUpdatedPlatformMetrics resets todayViews cleanly across Asia/Aden midnight and prevents duplicate session increments', () => {
  const day1Ms = Date.UTC(2026, 11, 7, 12, 0, 0);
  const day2Ms = Date.UTC(2026, 11, 7, 21, 15, 0); // 2026-12-08 00:15 Asia/Aden

  const first = computeUpdatedPlatformMetrics({
    raw: { totalViews: 100, todayViews: 15, lastDate: '2026-12-07' },
    nowMs: day1Ms,
    sessionId: 'sess-1',
    shouldIncrementView: true,
  });
  assert.equal(first.totalViews, 101);
  assert.equal(first.todayViews, 16);
  assert.equal(first.lastDate, '2026-12-07');
  assert.equal(first.liveVisitors, 1);

  // Duplicate mount / reload in same session should NOT increment view counters
  const duplicate = computeUpdatedPlatformMetrics({
    raw: first,
    nowMs: day1Ms + 5000,
    sessionId: 'sess-1',
    shouldIncrementView: false,
  });
  assert.equal(duplicate.totalViews, 101);
  assert.equal(duplicate.todayViews, 16);

  // Midnight rollover into 2026-12-08 preserves yesterday in dailyHistory and resets todayViews
  const rolled = computeUpdatedPlatformMetrics({
    raw: duplicate,
    nowMs: day2Ms,
    sessionId: 'sess-2',
    shouldIncrementView: true,
  });
  assert.equal(rolled.lastDate, '2026-12-08');
  assert.equal(rolled.totalViews, 102);
  assert.equal(rolled.todayViews, 1);
  assert.equal(rolled.dailyHistory?.['2026-12-07'], 16);
});

test('pruneActiveSessions drops stale heartbeats beyond TTL and counts unique live sessions', () => {
  const now = 1_000_000;
  const { activeSessions, liveCount } = pruneActiveSessions(
    {
      stale: now - ACTIVE_SESSION_TTL_MS - 1000,
      recentA: now - 30_000,
      recentB: now - 90_000,
    },
    now,
    'current-user'
  );
  assert.equal(activeSessions.stale, undefined);
  assert.equal(liveCount, 3);
});

test('computePlatformGrowthRate returns accurate percentages and avoids bogus spikes on missing history', () => {
  const today = '2026-12-07';
  assert.equal(computePlatformGrowthRate({}, today, 96), '0%');

  const history: Record<string, number> = {};
  for (let i = 1; i <= 6; i++) {
    history[shiftAdenDateKey(today, -i)] = 120;
  }
  for (let i = 8; i <= 14; i++) {
    history[shiftAdenDateKey(today, -i)] = 100;
  }
  assert.equal(computePlatformGrowthRate(history, today, 120), '+20%');

  const yesterdayOnly = { [shiftAdenDateKey(today, -1)]: 80 };
  assert.equal(computePlatformGrowthRate(yesterdayOnly, today, 96), '+20%');
});
