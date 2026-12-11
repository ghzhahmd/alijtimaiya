/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * مكوّن عرض الصور التحريرية المتكيف تلقائياً مع أبعاد الصورة الفعلية:
 * - وضع 'adaptive': يكيّف الإطار مع naturalWidth / naturalHeight عند onLoad
 *   (أفقية >= 1.25 -> aspect-[16/10] object-[50%_20%]، مربعة/طولية < 1.25 -> aspect-square أو aspect-[4/5] بحد أقصى 460px مع object-[50%_15%])
 * - وضع 'grid': يوحّد ارتفاع الصف بنسبة aspect-[5/4] مع object-cover object-[50%_18%] لمنع قص الرؤوس والنصوص
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  EditorialImageMode,
  isYouTube4x3LetterboxThumb,
  resolveEditorialMediaClasses,
} from '../utils/editorialMediaFrame';
import { resolveYouTubeFallbackUrl, upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';

interface SmartEditorialImageProps {
  src?: string | null;
  alt: string;
  mode?: EditorialImageMode;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
  draggable?: boolean;
  fallback?: React.ReactNode;
}

export const SmartEditorialImage: React.FC<SmartEditorialImageProps> = ({
  src,
  alt,
  mode = 'adaptive',
  className = '',
  imgClassName = '',
  loading = 'lazy',
  draggable,
  fallback = null,
}) => {
  const cleanInitialSrc = src?.trim() ? upgradeYouTubeThumbnailUrl(src.trim()) : '';
  const [activeSrc, setActiveSrc] = useState<string>(cleanInitialSrc);
  const [failed, setFailed] = useState<boolean>(!cleanInitialSrc);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const next = src?.trim() ? upgradeYouTubeThumbnailUrl(src.trim()) : '';
    setActiveSrc(next);
    setFailed(!next);
    setDims(null);
  }, [src]);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0 && el.naturalHeight > 0) {
      setDims({ w: el.naturalWidth, h: el.naturalHeight });
    }
  }, [activeSrc]);

  const handleError = () => {
    const fb = resolveYouTubeFallbackUrl(activeSrc);
    if (fb && fb !== activeSrc) {
      setActiveSrc(fb);
      return;
    }
    setFailed(true);
  };

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget;
    if (
      el.naturalWidth === 120 &&
      el.naturalHeight === 90 &&
      /img\.youtube\.com|i\.ytimg\.com/i.test(activeSrc)
    ) {
      const fb = resolveYouTubeFallbackUrl(activeSrc);
      if (fb && fb !== activeSrc) {
        setActiveSrc(fb);
        return;
      }
    }
    if (el.naturalWidth > 0 && el.naturalHeight > 0) {
      setDims({ w: el.naturalWidth, h: el.naturalHeight });
    }
  };

  const { containerClass, imageClass } = resolveEditorialMediaClasses({
    mode,
    naturalWidth: dims?.w,
    naturalHeight: dims?.h,
  });
  const isYtLetterbox = isYouTube4x3LetterboxThumb(activeSrc);

  return (
    <div className={`relative overflow-hidden ${containerClass} ${className}`.trim()}>
      {!failed && activeSrc ? (
        <img
          ref={imgRef}
          src={activeSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          draggable={draggable}
          referrerPolicy="no-referrer"
          onLoad={handleLoad}
          onError={handleError}
          className={`${imageClass} ${isYtLetterbox ? 'scale-[1.34]' : ''} ${imgClassName}`.trim()}
        />
      ) : (
        fallback
      )}
    </div>
  );
};
