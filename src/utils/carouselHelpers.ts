/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال نقية مساعدة للكاروسيل الأفقي المتحرك (RTL) والتحكم في فترات التبديل التلقائي
 */

export function resolveAutoAdvanceIntervalMs(
  seconds?: number | null,
  fallbackSeconds = 5
): number | null {
  if (seconds === 0) return null;
  if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 2) {
    return Math.min(60, Math.round(seconds)) * 1000;
  }
  return Math.max(2, Math.round(fallbackSeconds)) * 1000;
}

export function computeNextCarouselIndex(params: {
  currentIndex: number;
  totalItems: number;
  lastItemFullyVisible?: boolean;
}): number {
  const total = Math.max(0, Math.floor(params.totalItems));
  if (total <= 1) return 0;
  if (params.lastItemFullyVisible || params.currentIndex >= total - 1) {
    return 0;
  }
  return Math.max(0, params.currentIndex + 1);
}

export function computePrevCarouselIndex(params: {
  currentIndex: number;
  totalItems: number;
}): number {
  const total = Math.max(0, Math.floor(params.totalItems));
  if (total <= 1) return 0;
  if (params.currentIndex <= 0) {
    return total - 1;
  }
  return params.currentIndex - 1;
}
