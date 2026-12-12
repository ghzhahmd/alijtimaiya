/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * قسم «صور الاجتماعية» (Bento / Masonry Gallery) + نافذة العرض الكامل (Fullscreen Lightbox)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  X,
  ChevronRight,
  ChevronLeft,
  Download,
  ExternalLink,
  Calendar,
  UserCheck,
  Maximize2,
  ArrowLeft,
} from 'lucide-react';
import { dbPhase2 } from '../services/db_phase2';
import { dbService } from '../services/db';
import { usePhase2Data } from '../hooks/usePhase2Data';
import {
  collectSocialPhotosGallery,
  SocialPhotoGalleryItem,
} from '../utils/publicPortalsHelpers';
import { resolveHomeSectionTitle } from '../utils/sectionTitleStyle';

interface PhotoLightboxModalProps {
  photos: SocialPhotoGalleryItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onNavigate?: (path: string) => void;
}

export const PhotoLightboxModal: React.FC<PhotoLightboxModalProps> = ({
  photos,
  activeIndex,
  onClose,
  onChangeIndex,
  onNavigate,
}) => {
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < photos.length;
  const activePhoto = isOpen ? photos[activeIndex] : null;

  const handlePrev = useCallback(() => {
    if (!isOpen || photos.length <= 1) return;
    onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
  }, [activeIndex, isOpen, onChangeIndex, photos.length]);

  const handleNext = useCallback(() => {
    if (!isOpen || photos.length <= 1) return;
    onChangeIndex((activeIndex + 1) % photos.length);
  }, [activeIndex, isOpen, onChangeIndex, photos.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        handleNext();
      } else if (e.key === 'ArrowRight') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, isOpen, onClose]);

  if (!isOpen || !activePhoto || typeof document === 'undefined') return null;

  const formattedDate = (() => {
    if (!activePhoto.dateIso) return '';
    const d = new Date(activePhoto.dateIso);
    if (Number.isNaN(d.getTime())) return activePhoto.dateIso;
    return d.toLocaleDateString('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  })();

  const handleOpenSource = () => {
    if (activePhoto.article && typeof window !== 'undefined') {
      onClose();
      window.dispatchEvent(
        new CustomEvent('open_article_detail', { detail: { article: activePhoto.article } })
      );
      return;
    }
    if (onNavigate && activePhoto.sharePath && activePhoto.sharePath !== '/photos') {
      onClose();
      onNavigate(activePhoto.sharePath);
    }
  };

  return createPortal(
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`معاينة صورة: ${activePhoto.title}`}
      className="fixed inset-0 z-50 bg-[#04194a]/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 text-white select-none"
      onClick={onClose}
      onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (touchStartX === null) return;
        const deltaX = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
        if (Math.abs(deltaX) > 48) {
          if (deltaX > 0) handlePrev();
          else handleNext();
        }
        setTouchStartX(null);
      }}
    >
      {/* Top Bar */}
      <div
        className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4 pb-3 border-b border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 min-w-0 text-xs text-blue-100/85">
          <span className="font-mono tabular-nums font-bold text-[#e5b842]">
            {(activeIndex + 1).toLocaleString('ar-SA')} / {photos.length.toLocaleString('ar-SA')}
          </span>
          <span aria-hidden="true" className="text-white/30">
            ·
          </span>
          <span className="truncate font-semibold text-white">{activePhoto.category}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={activePhoto.imageUrl}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
            title="تنزيل الصورة الأصلية"
          >
            <Download className="w-4 h-4 text-[#e5b842]" />
            <span className="hidden sm:inline">تنزيل</span>
          </a>

          {(activePhoto.article || (activePhoto.sharePath && activePhoto.sharePath !== '/photos')) && (
            <button
              type="button"
              onClick={handleOpenSource}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0956e8] hover:bg-[#063fb0] text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <span>المادة المرتبطة</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#e5b842]" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق عارض الصور"
            className="w-10 h-10 rounded-xl bg-white/15 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main High-Res Image Viewport */}
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center my-3 sm:my-5"
        onClick={(e) => e.stopPropagation()}
      >
        {photos.length > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="الصورة السابقة"
            className="hidden sm:flex absolute right-2 lg:right-6 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 items-center justify-center text-white transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        <img
          src={activePhoto.imageUrl}
          alt={activePhoto.title}
          referrerPolicy="no-referrer"
          className="max-h-[72vh] max-w-full w-auto object-contain rounded-2xl shadow-2xl border border-white/10 bg-black/40"
        />

        {photos.length > 1 && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="الصورة التالية"
            className="hidden sm:flex absolute left-2 lg:left-6 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 items-center justify-center text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Caption & Credits */}
      <div
        className="max-w-4xl w-full mx-auto pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-black text-white leading-snug">
            {activePhoto.title}
          </h3>
          {activePhoto.caption && (
            <p className="text-xs text-blue-100/80 mt-0.5 line-clamp-2">{activePhoto.caption}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-blue-100/80 shrink-0">
          {activePhoto.photoCredit && (
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#e5b842]" />
              <span>عدسة: {activePhoto.photoCredit}</span>
            </span>
          )}
          {formattedDate && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#e5b842]" />
              <span>{formattedDate}</span>
            </span>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

interface SocialPhotosSectionProps {
  onNavigate?: (path: string) => void;
}

export const SocialPhotosSection: React.FC<SocialPhotosSectionProps> = ({ onNavigate }) => {
  const { awarenessArticles, events, isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [eventMedia, setEventMedia] = useState(() => dbPhase2.getEventMedia());
  const [siteSettings, setSiteSettings] = useState(() => dbService.getSettings());
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(null);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const syncExtra = () => {
      setEventMedia(dbPhase2.getEventMedia());
    };
    const syncSettings = () => {
      setSiteSettings(dbService.getSettings());
    };
    window.addEventListener('al_ijtimaiah_p2_updated', syncExtra);
    window.addEventListener('al_ijtimaiah_settings_updated', syncSettings);
    return () => {
      window.removeEventListener('al_ijtimaiah_p2_updated', syncExtra);
      window.removeEventListener('al_ijtimaiah_settings_updated', syncSettings);
    };
  }, []);

  const photos = useMemo(
    () =>
      collectSocialPhotosGallery({
        articles: awarenessArticles,
        events,
        eventMedia,
      }).filter((item) => !failedPhotoIds[item.id]),
    [awarenessArticles, events, eventMedia, failedPhotoIds]
  );

  const visiblePhotos = useMemo(() => photos.slice(0, 7), [photos]);

  if (siteSettings?.value?.show_social_photos_section === false) {
    return null;
  }

  if (visiblePhotos.length === 0) {
    if (isSyncing && !hasCompletedInitialSync) {
      return (
        <section
          id="social-photos-section"
          aria-label="جاري تحميل صور الاجتماعية"
          className="py-12 sm:py-16 bg-white border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="h-8 w-52 rounded-xl skeleton-shimmer" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="aspect-[4/3] rounded-2xl skeleton-shimmer" />
              ))}
            </div>
          </div>
        </section>
      );
    }
    return null;
  }

  const heading = resolveHomeSectionTitle(
    siteSettings?.value,
    'social_photos',
    'صور الاجتماعية'
  );

  return (
    <section
      id="social-photos-section"
      dir="rtl"
      className="py-12 sm:py-16 bg-white border-t border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
        {/* Section Header */}
        <div className="pb-4 border-b border-slate-200/80 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-3 text-right">
            <div className="w-9 h-9 rounded-xl bg-[#04194a] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
              <Camera className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
            <div>
              <h2
                className="text-lg sm:text-2xl font-black text-[#071433] tracking-tight"
                style={heading.style}
              >
                {heading.text}
              </h2>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="w-8 h-0.5 rounded-full bg-[#0956e8]" />
                <span className="w-3.5 h-0.5 rounded-full bg-[#c59b27]" />
              </div>
            </div>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/photos')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#071433] hover:text-white bg-[#faf9f6] hover:bg-[#0956e8] border border-slate-200 hover:border-[#0956e8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>المزيد</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Media-First Asymmetric Bento Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 auto-rows-[175px] sm:auto-rows-[210px]">
          {visiblePhotos.map((item, idx) => {
            const isHeroTile = idx === 0;
            const spanClass = isHeroTile
              ? 'col-span-2 row-span-2'
              : idx === 3 && visiblePhotos.length >= 6
                ? 'col-span-2 lg:col-span-1 row-span-1'
                : 'col-span-1 row-span-1';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveLightboxIndex(idx)}
                className={`group relative rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/90 hover:border-[#c59b27]/60 ring-1 ring-black/[0.03] shadow-xs hover:shadow-xl transition-all duration-300 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0956e8] ${spanClass}`}
              >
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedPhotoIds((prev) => ({ ...prev, [item.id]: true }))
                  }
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#04194a]/85 via-[#04194a]/20 to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />

                <span
                  aria-hidden="true"
                  className="absolute top-3 left-3 w-8 h-8 rounded-full bg-black/45 text-white border border-white/25 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>

                <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 flex flex-col justify-end gap-1">
                  <div className="flex items-center gap-2 text-[11px] text-[#e5b842] font-bold">
                    <span className="truncate">{item.category}</span>
                    {item.photoCredit && (
                      <>
                        <span aria-hidden="true" className="text-white/40">
                          ·
                        </span>
                        <span className="truncate text-blue-100/90 font-medium">
                          {item.photoCredit}
                        </span>
                      </>
                    )}
                  </div>
                  <h3
                    className={`font-black text-white leading-snug line-clamp-2 ${
                      isHeroTile ? 'text-base sm:text-xl' : 'text-xs sm:text-sm'
                    }`}
                  >
                    {item.title}
                  </h3>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <PhotoLightboxModal
        photos={visiblePhotos}
        activeIndex={activeLightboxIndex}
        onClose={() => setActiveLightboxIndex(null)}
        onChangeIndex={setActiveLightboxIndex}
        onNavigate={onNavigate}
      />
    </section>
  );
};
