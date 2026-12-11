/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لإطارات عرض الصور التحريرية والمرئية المتكيفة مع الأبعاد الفعلية
 */

export type EditorialMediaOrientation = 'landscape' | 'square' | 'portrait';
export type EditorialImageMode = 'adaptive' | 'grid' | 'responsive-grid';

export interface AdaptiveMediaFrameSpec {
  orientation: EditorialMediaOrientation;
  ratio: number;
  containerAspectClass: string;
  objectPositionClass: string;
}

export const GRID_EDITORIAL_CONTAINER_CLASS = 'aspect-[5/4]';
export const GRID_EDITORIAL_IMAGE_CLASS = 'w-full h-full object-cover object-[50%_18%]';

export const VIDEO_CARD_CONTAINER_CLASS = 'aspect-video';
export const VIDEO_CARD_IMAGE_CLASS = 'w-full h-full object-cover object-center';

/**
 * تحديد حاوية العرض ونقطة الارتكاز المثالية بناءً على الأبعاد الفعلية للصورة:
 * - أفقية (ratio >= 1.25): aspect-[16/10] مع object-[50%_20%]
 * - مربعة (0.9 <= ratio < 1.25): aspect-square max-h-[460px] مع object-[50%_15%]
 * - طولية (ratio < 0.9): aspect-[4/5] max-h-[460px] مع object-[50%_15%]
 */
export function resolveAdaptiveMediaFrame(
  naturalWidth?: number | null,
  naturalHeight?: number | null
): AdaptiveMediaFrameSpec {
  const w = Number(naturalWidth);
  const h = Number(naturalHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return {
      orientation: 'landscape',
      ratio: 4 / 3,
      containerAspectClass: 'aspect-[4/3] max-h-[460px]',
      objectPositionClass: 'object-[50%_18%]',
    };
  }

  const ratio = w / h;
  if (ratio >= 1.25) {
    return {
      orientation: 'landscape',
      ratio,
      containerAspectClass: 'aspect-[16/10]',
      objectPositionClass: 'object-[50%_20%]',
    };
  }

  if (ratio < 0.9) {
    return {
      orientation: 'portrait',
      ratio,
      containerAspectClass: 'aspect-[4/5] max-h-[460px]',
      objectPositionClass: 'object-[50%_15%]',
    };
  }

  return {
    orientation: 'square',
    ratio,
    containerAspectClass: 'aspect-square max-h-[460px]',
    objectPositionClass: 'object-[50%_15%]',
  };
}

export function resolveEditorialMediaClasses(params: {
  mode: EditorialImageMode;
  naturalWidth?: number | null;
  naturalHeight?: number | null;
}): { containerClass: string; imageClass: string } {
  const adaptive = resolveAdaptiveMediaFrame(params.naturalWidth, params.naturalHeight);
  if (params.mode === 'grid') {
    return {
      containerClass: GRID_EDITORIAL_CONTAINER_CLASS,
      imageClass: GRID_EDITORIAL_IMAGE_CLASS,
    };
  }
  if (params.mode === 'responsive-grid') {
    return {
      containerClass: `${adaptive.containerAspectClass} md:max-h-none md:aspect-[5/4]`,
      imageClass: `w-full h-full object-cover ${adaptive.objectPositionClass} md:object-[50%_18%]`,
    };
  }
  return {
    containerClass: adaptive.containerAspectClass,
    imageClass: `w-full h-full object-cover ${adaptive.objectPositionClass}`,
  };
}

/**
 * اكتشاف مصغرات يوتيوب ذات نسبة 4:3 (hqdefault/sddefault) التي قد تحتوي أشرطة سوداء علوية وسفلية
 */
export function isYouTube4x3LetterboxThumb(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return /^https?:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/[^/?#]+\/(?:hqdefault|sddefault|default)\.jpg(?:\?.*)?$/i.test(
    url.trim()
  );
}
