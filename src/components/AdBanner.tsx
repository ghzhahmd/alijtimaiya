/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * مكون عرض الإعلانات الداخلي الآمن والمتجاوب - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 *
 * الأمان: عزل المحتوى البرمجي عبر iframe sandbox لمنع الوصول لبيانات التطبيق وأسراره.
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { X } from 'lucide-react';
import { adEngine, ADS_UPDATED_EVENT } from '../services/ad_engine';
import { extractYouTubeId } from '../services/db_phase2';
import { AdPlacement, Advertisement } from '../types/phase3';

interface AdBannerProps {
  placement: AdPlacement;
  className?: string;
  onNavigate?: (path: string) => void;
}

const BANNER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function getSafeAdTargetHref(url?: string): string | null {
  const clean = typeof url === 'string' ? url.trim() : '';
  if (!clean) return null;
  if (clean.startsWith('/') || clean.startsWith('#')) return clean;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://${clean}`;
}

export const AdBanner: React.FC<AdBannerProps> = ({ placement, className = '', onNavigate }) => {
  const [ad, setAd] = useState<Advertisement | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const impressionRecordedRef = useRef<string | null>(null);

  const refreshPlacementAd = useCallback(() => {
    const targetPlacements: AdPlacement[] =
      placement === 'between_sections'
        ? ['between_sections', 'bottom_footer']
        : [placement];

    const list = adEngine.getActiveAdsByPlacements(targetPlacements);
    if (list.length > 0) {
      const selected = list[0];
      setAd((prev) => {
        if (prev?.id !== selected.id) {
          setDismissed(false);
        }
        return selected;
      });
      if (impressionRecordedRef.current !== selected.id) {
        impressionRecordedRef.current = selected.id;
        adEngine.recordImpression(selected.id);
      }
    } else {
      setAd(null);
    }
  }, [placement]);

  useEffect(() => {
    refreshPlacementAd();

    const handleAdsUpdated = () => {
      refreshPlacementAd();
    };

    window.addEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
    return () => {
      window.removeEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
    };
  }, [refreshPlacementAd]);

  const handleDismiss = useCallback((e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setDismissed(true);
  }, []);

  // تم تحويل إعلانات الفيديو البينية إلى أول بطاقة في سلايدر قسم فيديو بمنبر الاجتماعية — ممنوع أي نافذة منبثقة
  if (placement === 'interstitial_video') return null;

  if (!ad || dismissed) return null;

  const safeHref = getSafeAdTargetHref(ad.target_url);
  const isInternalLink = Boolean(safeHref && (safeHref.startsWith('/') || safeHref.startsWith('#')));
  const youtubeId = ad.type === 'video' ? extractYouTubeId(ad.video_url) : null;

  const handleLinkClick = (e: React.MouseEvent) => {
    adEngine.recordClick(ad.id);
    if (isInternalLink && safeHref && onNavigate) {
      e.preventDefault();
      if (safeHref.startsWith('#')) {
        const targetEl = document.getElementById(safeHref.slice(1));
        targetEl?.scrollIntoView({ behavior: 'smooth' });
      } else {
        onNavigate(safeHref);
      }
    }
  };

  const renderVideoPlayer = () => {
    if (youtubeId) {
      return (
        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#05276b]">
          <iframe
            src={`https://www.youtube.com/embed/${youtubeId}?rel=0&modestbranding=1`}
            title={ad.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      );
    }

    if (ad.video_url) {
      return (
        <video
          src={ad.video_url}
          poster={ad.image_url || undefined}
          controls
          playsInline
          muted={placement === 'floating_widget'}
          className="w-full aspect-video rounded-xl bg-[#05276b] object-contain"
        />
      );
    }

    return null;
  };

  // 1. إعلان عائم ثابت (Sticky Floating Slim Bar أسفل الشاشة - 320x50 جوال / 728x90 حاسوب)
  if (placement === 'floating_widget') {
    const closeBtn = (
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="إغلاق الإعلان"
        className="absolute top-1 left-1 z-20 w-6 h-6 rounded-full bg-[#06328a]/85 hover:bg-[#0956e8] text-white flex items-center justify-center shadow-sm cursor-pointer transition backdrop-blur-xs"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    );

    return (
      <MotionConfig reducedMotion="user">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: BANNER_EASE }}
          className={`fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1rem)] max-w-[340px] sm:max-w-[728px] will-change-[transform,opacity] ${className}`}
        >
          <div className="relative w-full rounded-xl overflow-hidden shadow-2xl border border-amber-300/60 bg-[#06328a]/95 ad-glow-frame ad-sheen-overlay group">
            {closeBtn}

            {ad.type === 'image' && ad.image_url && (
              safeHref ? (
                <a
                  href={safeHref}
                  target={isInternalLink ? undefined : '_blank'}
                  rel={isInternalLink ? undefined : 'noopener noreferrer'}
                  onClick={handleLinkClick}
                  aria-label={ad.title}
                  className="block w-full cursor-pointer group overflow-hidden"
                >
                  <img
                    src={ad.image_url}
                    alt={ad.title}
                    className="w-full h-[54px] sm:h-[90px] object-cover object-center ad-ken-burns-soft transition-opacity group-hover:opacity-95"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/logo-reform.svg';
                    }}
                  />
                </a>
              ) : (
                <img
                  src={ad.image_url}
                  alt={ad.title}
                  className="w-full h-[54px] sm:h-[90px] object-cover object-center ad-ken-burns-soft"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/logo-reform.svg';
                  }}
                />
              )
            )}

            {ad.type === 'html_sandbox' && ad.sandbox_html && (
              <iframe
                srcDoc={ad.sandbox_html}
                sandbox="allow-scripts"
                title={ad.title}
                className="w-full h-[56px] sm:h-[90px] border-0 block bg-white"
              />
            )}

            {ad.type === 'video' && (
              ad.image_url && safeHref ? (
                <a
                  href={safeHref}
                  target={isInternalLink ? undefined : '_blank'}
                  rel={isInternalLink ? undefined : 'noopener noreferrer'}
                  onClick={handleLinkClick}
                  aria-label={ad.title}
                  className="block w-full cursor-pointer"
                >
                  <img
                    src={ad.image_url}
                    alt={ad.title}
                    className="w-full h-[54px] sm:h-[90px] object-cover object-center ad-ken-burns-soft"
                  />
                </a>
              ) : (
                <div className="h-[90px] overflow-hidden">{renderVideoPlayer()}</div>
              )
            )}
          </div>
        </motion.div>
      </MotionConfig>
    );
  }

  // 2. إعلان Sandbox خارجي (HTML معزول تماماً بدون نصوص مكررة)
  if (ad.type === 'html_sandbox' && ad.sandbox_html) {
    return (
      <MotionConfig reducedMotion="user">
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.45, ease: BANNER_EASE }}
          className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-2 w-full will-change-[transform,opacity]"
        >
          <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs ad-glow-frame ${className}`}>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="إغلاق الإعلان"
              className="absolute top-2 left-2 z-20 w-7 h-7 rounded-full bg-[#06328a]/80 hover:bg-[#0956e8] text-white flex items-center justify-center shadow-sm cursor-pointer transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <iframe
              srcDoc={ad.sandbox_html}
              sandbox="allow-scripts"
              title={ad.title}
              className="w-full min-h-[90px] sm:min-h-[110px] border-0 block"
            />
          </div>
        </motion.div>
      </MotionConfig>
    );
  }

  // 3. إعلان فيديو في مواضع البانر القياسية (بدون نصوص زائدة أو زر "انقر للمشاهدة")
  if (ad.type === 'video' && ad.video_url) {
    return (
      <MotionConfig reducedMotion="user">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.48, ease: BANNER_EASE }}
          className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 w-full will-change-[transform,opacity]"
        >
          <div className={`relative w-full rounded-2xl overflow-hidden shadow-md border border-blue-200/80 bg-[#05276b] ad-glow-frame ${className}`}>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="إغلاق الإعلان"
              className="absolute top-2 left-2 z-20 w-7 h-7 rounded-full bg-[#06328a]/85 hover:bg-[#0956e8] text-white flex items-center justify-center shadow-sm cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
            {renderVideoPlayer()}
          </div>
        </motion.div>
      </MotionConfig>
    );
  }

  // 4. بانر صورة قياسي (أعلى الرأس 728x90/320x50 أو فاصل المنبر 970x250/320x100)
  // صورة إعلانية نظيفة بالكامل بدون أي نصوص أسفلها وبدون زر "انقر للمشاهدة"، وكل الصورة قابلة للنقر بالكامل
  if (!ad.image_url) return null;

  const isBetweenSections = placement === 'between_sections' || placement === 'bottom_footer';
  const containerMaxWidth = isBetweenSections ? 'max-w-6xl' : 'max-w-5xl';
  const bannerDimensionsClass = isBetweenSections
    ? 'w-full h-[100px] sm:h-[190px] lg:h-[250px]'
    : 'w-full h-[58px] sm:h-[90px] lg:h-[110px]';

  const bannerImage = (
    <img
      src={ad.image_url}
      alt={ad.title}
      className={`${bannerDimensionsClass} object-cover object-center ad-ken-burns-soft transition-transform duration-700 group-hover:scale-[1.03] block will-change-transform`}
      onError={(e) => {
        (e.target as HTMLImageElement).src = '/logo-reform.svg';
      }}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.5, ease: BANNER_EASE }}
        className={`${containerMaxWidth} mx-auto px-3 sm:px-6 lg:px-8 ${isBetweenSections ? 'py-4 sm:py-6' : 'py-2'} w-full will-change-[transform,opacity]`}
      >
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.25, ease: BANNER_EASE }}
          className={`relative w-full rounded-xl sm:rounded-2xl overflow-hidden shadow-sm border border-amber-200/70 bg-slate-100 group ad-glow-frame ad-sheen-overlay hover:shadow-xl transition-shadow duration-300 ${className}`}
        >
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="إغلاق الإعلان"
            className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-20 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#06328a]/80 hover:bg-[#0956e8] text-white flex items-center justify-center shadow-sm cursor-pointer transition backdrop-blur-xs"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {safeHref ? (
            <a
              href={safeHref}
              target={isInternalLink ? undefined : '_blank'}
              rel={isInternalLink ? undefined : 'noopener noreferrer'}
              onClick={handleLinkClick}
              aria-label={ad.title}
              className="block w-full cursor-pointer"
            >
              {bannerImage}
            </a>
          ) : (
            bannerImage
          )}
        </motion.div>
      </motion.div>
    </MotionConfig>
  );
};
