/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextCarouselIndex,
  computePrevCarouselIndex,
  resolveAutoAdvanceIntervalMs,
} from './carouselHelpers';

test('resolveAutoAdvanceIntervalMs respects 0 disable, clamps valid seconds 2..60, and falls back to 5s', () => {
  assert.equal(resolveAutoAdvanceIntervalMs(0), null);
  assert.equal(resolveAutoAdvanceIntervalMs(5), 5000);
  assert.equal(resolveAutoAdvanceIntervalMs(8), 8000);
  assert.equal(resolveAutoAdvanceIntervalMs(120), 60000);
  assert.equal(resolveAutoAdvanceIntervalMs(1), 5000);
  assert.equal(resolveAutoAdvanceIntervalMs(undefined), 5000);
  assert.equal(resolveAutoAdvanceIntervalMs(null), 5000);
});

test('computeNextCarouselIndex and computePrevCarouselIndex wrap smoothly for RTL carousels', () => {
  assert.equal(computeNextCarouselIndex({ currentIndex: 0, totalItems: 4 }), 1);
  assert.equal(computeNextCarouselIndex({ currentIndex: 2, totalItems: 4, lastItemFullyVisible: true }), 0);
  assert.equal(computeNextCarouselIndex({ currentIndex: 3, totalItems: 4 }), 0);
  assert.equal(computeNextCarouselIndex({ currentIndex: 0, totalItems: 1 }), 0);

  assert.equal(computePrevCarouselIndex({ currentIndex: 0, totalItems: 4 }), 3);
  assert.equal(computePrevCarouselIndex({ currentIndex: 2, totalItems: 4 }), 1);
  assert.equal(computePrevCarouselIndex({ currentIndex: 0, totalItems: 1 }), 0);
});
