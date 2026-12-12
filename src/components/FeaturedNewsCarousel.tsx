/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بطاقة الخبر الرئيسي الكبيرة (Slider / Carousel) المرتبطة بالبيانات الحقيقية المنشورة
 * تتضمن: صورة عريضة بدقة عالية، أسهم تنقل يمين/يسار، تدرج داكن سفلي للعنوان والتاريخ ومؤشرات الشرائح،
 * وحركة سينمائية سلسة عبر GPU تراعي تفضيل تقليل الحركة.
 */

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Image as ImageIcon,
  Newspaper,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { AwarenessArticle, NewsTickerItem } from '../types/phase2';
import {
  FeaturedNewsSlide,
  formatArabicNewsDate,
  resolveTickerSlideAction,
  resolveYouTubeFallbackUrl,
  stepCarouselIndex,
  upgradeYouTubeThumbnailUrl,
} from '../utils/featuredNewsSlider';
import { resolveTickerActionDestination } from '../utils/newsTickerHelpers';
import { resolveSafeImageUrl } from '../utils/supabaseCacheValidators';
import { RichTextTokens } from './RichTextTokens';

interface FeaturedNewsCarouselProps {
  slides: FeaturedNewsSlide[];
  articles: AwarenessArticle[];
  onOpenArticle: (article: AwarenessArticle) => void;
  onNavigate?: (path: string) => void;
  platformName?: string;
}

const SLIDE_INTERVAL_SECONDS = 6;
const CINEMATIC_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const FeaturedNewsCarousel: React.FC<FeaturedNewsCarouselProps> = ({
  slides,
  articles,
  onOpenArticle,
  onNavigate,
  platformName = 'الاجتماعية',
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [fallbackImageUrls, setFallbackImageUrls] = useState<Record<string, string>>({});
  const [tickerDetailModal, setTickerDetailModal] = useState<NewsTickerItem | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  // إعادة ضبط الفهرس بأمان عند تغير الشرائح المنشورة لحظياً
  useEffect(() => {
    if (slides.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  // التبديل التلقائي الهادئ للشرائح مع التوقف التام عند التفاعل أو فتح نافذة التفاصيل
  useEffect(() => {
    if (slides.length <= 1 || isPaused || tickerDetailModal) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => stepCarouselIndex(prev, slides.length, 'next'));
    }, SLIDE_INTERVAL_SECONDS * 1000);

    return () => window.clearInterval(timer);
  }, [slides.length, isPaused, tickerDetailModal]);

  if (slides.length === 0) {
    return null;
  }

  const safeIndex = activeIndex >= slides.length ? 0 : activeIndex;
  const activeSlide = slides[safeIndex];
  const slideImageKey = `${activeSlide.id}::${activeSlide.imageUrl || ''}`;
  const resolvedImageUrl =
    fallbackImageUrls[slideImageKey] ||
    (activeSlide.imageUrl ? upgradeYouTubeThumbnailUrl(activeSlide.imageUrl) : '');
  const hasImage = Boolean(resolvedImageUrl && !failedImageIds[slideImageKey]);

  // تحميل مسبق لصورة الشريحة التالية لضمان ظهور فوري بدون وميض داكن عند التبديل
  useEffect(() => {
    if (slides.length <= 1 || typeof Image === 'undefined') return;
    const nextIdx = stepCarouselIndex(safeIndex, slides.length, 'next');
    const nextSlide = slides[nextIdx];
    const nextKey = nextSlide ? `${nextSlide.id}::${nextSlide.imageUrl || ''}` : '';
    const rawNextUrl =
      (nextKey && fallbackImageUrls[nextKey]) ||
      (nextSlide?.imageUrl ? upgradeYouTubeThumbnailUrl(nextSlide.imageUrl) : '');
    if (!rawNextUrl) return;
    const preloader = new Image();
    preloader.referrerPolicy = 'no-referrer';
    preloader.src = rawNextUrl;
  }, [safeIndex, slides, fallbackImageUrls]);

  const handleImageError = (imageKey: string, currentUrl: string) => {
    const ytFallback = resolveYouTubeFallbackUrl(currentUrl);
    if (ytFallback && ytFallback !== currentUrl && fallbackImageUrls[imageKey] !== ytFallback) {
      setFallbackImageUrls((prev) => ({ ...prev, [imageKey]: ytFallback }));
      return;
    }
    setFailedImageIds((prev) => ({ ...prev, [imageKey]: true }));
  };

  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => stepCarouselIndex(prev, slides.length, 'prev'));
  };

  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => stepCarouselIndex(prev, slides.length, 'next'));
  };

  const handleSlideActivate = (slide: FeaturedNewsSlide) => {
    if (slide.source === 'article' && slide.article) {
      onOpenArticle(slide.article);
      return;
    }

    if (slide.source === 'ticker' && slide.tickerItem) {
      const action = resolveTickerSlideAction(slide.tickerItem, articles);
      if (action.kind === 'article') {
        onOpenArticle(action.article);
        return;
      }
      if (action.kind === 'scroll') {
        const target = document.querySelector(action.selector);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      if (action.kind === 'navigate' && onNavigate) {
        onNavigate(action.path);
        return;
      }
      setTickerDetailModal(slide.tickerItem);
    }
  };

  const modalDestination = tickerDetailModal
    ? resolveTickerActionDestination(tickerDetailModal, articles)
    : null;
  const safeModalExternalHref =
    modalDestination?.kind === 'external'
      ? resolveSafeImageUrl(modalDestination.url, '')
      : '';

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={`أبرز أخبار ومنشورات ${platformName}`}
        dir="rtl"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        onTouchStart={(e) => {
          setIsPaused(true);
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          const endX = e.changedTouches[0]?.clientX ?? null;
          touchStartXRef.current = null;
          if (startX !== null && endX !== null && slides.length > 1) {
            const deltaX = endX - startX;
            if (Math.abs(deltaX) > 40) {
              setActiveIndex((prev) =>
                stepCarouselIndex(prev, slides.length, deltaX > 0 ? 'next' : 'prev')
              );
            }
          }
          setIsPaused(false);
        }}
        className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl shadow-[#04194a]/15 ring-1 ring-[#c59b27]/25 border border-[#071433]/15 bg-[#04194a] select-none"
      >
        <div className="group relative w-full h-[380px] min-h-[360px] sm:h-[440px] lg:h-[490px] overflow-hidden bg-[#04194a]">
          {/* سطح النقر الرئيسي للشريحة (انتقال Crossfade سلس + حركة Ken Burns خفيفة للصورة) */}
          <div
            role="button"
            tabIndex={0}
            aria-label={`${activeSlide.title} - انقر لفتح التفاصيل`}
            onClick={() => handleSlideActivate(activeSlide)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSlideActivate(activeSlide);
              } else if (e.key === 'ArrowRight' && slides.length > 1) {
                e.preventDefault();
                handlePrev();
              } else if (e.key === 'ArrowLeft' && slides.length > 1) {
                e.preventDefault();
                handleNext();
              }
            }}
            className="relative w-full h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e5b842]"
          >
            <AnimatePresence mode="sync" initial={false}>
              <motion.div
                key={activeSlide.id}
                initial={{ opacity: 0, scale: 1.015 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: CINEMATIC_EASE }}
                className="absolute inset-0 w-full h-full will-change-[transform,opacity]"
              >
                {hasImage ? (
                  <motion.img
                    src={resolvedImageUrl}
                    alt={activeSlide.title}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    initial={{ scale: 1.045 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: SLIDE_INTERVAL_SECONDS, ease: 'easeOut' }}
                    className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.02] will-change-transform"
                    onError={() => handleImageError(slideImageKey, resolvedImageUrl)}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0b56e8] via-[#073a9e] to-[#04194a] relative flex items-center justify-center p-6 sm:p-8">
                    <div className="absolute -top-16 right-1/4 w-72 h-72 rounded-full bg-[#e5b842]/15 blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-16 left-1/4 w-72 h-72 rounded-full bg-sky-400/15 blur-3xl pointer-events-none" />
                    <div className="relative z-10 flex flex-col items-center gap-3 text-blue-100/90 -mt-16 sm:-mt-20">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/10 border border-[#e5b842]/40 flex items-center justify-center text-[#e5b842] shadow-xl">
                        {activeSlide.article?.type === 'video' ||
                        activeSlide.article?.type === 'livestream' ? (
                          <Video className="w-7 h-7 sm:w-8 sm:h-8" />
                        ) : activeSlide.article?.type === 'infographic' ? (
                          <ImageIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                        ) : (
                          <Newspaper className="w-7 h-7 sm:w-8 sm:h-8" />
                        )}
                      </div>
                      <span className="text-xs font-bold tracking-wide text-blue-100/80">
                        منبر {platformName}
                      </span>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* تدرج لوني سينمائي متعدد المراحل يترك النصف العلوي صافياً ويضمن تبايناً عالياً للنص بالأسفل */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[64%] sm:h-[60%] z-[5] bg-gradient-to-t from-slate-950/95 via-slate-950/65 via-45% to-transparent"
            />

            {/* المحتوى التحريري في الثلث السفلي: شارة التصنيف الزجاجية + التاريخ + العنوان الرئيسي (سطران) */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 pb-12 sm:pb-14 pt-12 px-4 sm:px-7 lg:px-9 text-right">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`caption-${activeSlide.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.38, ease: CINEMATIC_EASE }}
                  className="max-w-4xl space-y-2 sm:space-y-2.5 will-change-[transform,opacity]"
                >
                  {/* شارة التصنيف والتاريخ بتسلسل تحريري نظيف */}
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[11px] sm:text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-[#e5b842] tracking-wide">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#e5b842]" aria-hidden="true" />
                      <span>{activeSlide.categoryLabel}</span>
                    </span>
                    <span aria-hidden="true" className="text-white/35">·</span>
                    <span className="inline-flex items-center gap-1.5 text-slate-200/95 tabular-nums font-medium drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                      <Calendar className="w-3.5 h-3.5 text-[#e5b842]/90 shrink-0" />
                      <span>{formatArabicNewsDate(activeSlide.dateIso)}</span>
                    </span>
                  </div>

                  {/* العنوان الرئيسي: محصور بسطرين كحد أقصى دون تمدد أو تداخل */}
                  <h3 className="text-lg sm:text-2xl lg:text-[30px] font-black text-white leading-snug line-clamp-2 overflow-hidden break-words group-hover:text-[#e5b842] transition-colors [text-wrap:balance] drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]">
                    {activeSlide.title}
                  </h3>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* أسهم التنقل يمين / يسار (< و >) بزجاجية شفافة ومتزنة */}
          {slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="الخبر السابق"
                title="الخبر السابق"
                className="absolute right-3 sm:right-5 top-[38%] sm:top-[44%] -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full backdrop-blur-md bg-black/35 hover:bg-black/55 text-white border border-white/15 hover:border-amber-400/50 shadow-lg transition-all duration-200 flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              <button
                type="button"
                onClick={handleNext}
                aria-label="الخبر التالي"
                title="الخبر التالي"
                className="absolute left-3 sm:left-5 top-[38%] sm:top-[44%] -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full backdrop-blur-md bg-black/35 hover:bg-black/55 text-white border border-white/15 hover:border-amber-400/50 shadow-lg transition-all duration-200 flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95"
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </>
          )}

          {/* شريط مؤشرات الشرائح (نقاط مع مؤشر نشط ممتد) + رابط قراءة التفاصيل */}
          <div className="pointer-events-none absolute inset-x-4 sm:inset-x-7 lg:inset-x-9 bottom-3 sm:bottom-4 z-20 flex items-center justify-between gap-4">
            {slides.length > 1 ? (
              <div
                className="pointer-events-auto flex items-center gap-1.5"
                role="tablist"
                aria-label="مؤشرات الشرائح"
              >
                {slides.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`عرض الشريحة ${idx + 1} من ${slides.length}`}
                      onClick={() => setActiveIndex(idx)}
                      className="py-1 px-0.5 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-full"
                    >
                      <span
                        className={`block h-1.5 sm:h-2 rounded-full transition-all duration-300 ${
                          isActive
                            ? 'w-6 sm:w-8 bg-amber-300 shadow-sm'
                            : 'w-1.5 sm:w-2 bg-white/45 hover:bg-white/80'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <span />
            )}

            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
              <span>
                {activeSlide.actionUrl ? 'الانتقال للمحتوى' : 'قراءة التفاصيل'}
              </span>
              <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
            </span>
          </div>
        </div>
      </div>

      {/* نافذة تفاصيل الخبر عند ارتباط الشريحة بعنصر شريط إخباري دون مسار داخلي */}
      {tickerDetailModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/70 backdrop-blur-xs animate-fadeIn"
          role="dialog"
          aria-modal="true"
          onClick={() => setTickerDetailModal(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 text-right animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            {tickerDetailModal.image_url &&
              tickerDetailModal.image_url !== '/logo-reform.svg' && (
                <div className="w-full aspect-[16/9] bg-slate-100 overflow-hidden relative">
                  <img
                    src={upgradeYouTubeThumbnailUrl(tickerDetailModal.image_url)}
                    alt={tickerDetailModal.title}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const imgEl = e.target as HTMLImageElement;
                      const fb = resolveYouTubeFallbackUrl(imgEl.src);
                      if (fb && fb !== imgEl.src) imgEl.src = fb;
                    }}
                  />
                  <button
                    type="button"
                    aria-label="إغلاق"
                    onClick={() => setTickerDetailModal(null)}
                    className="absolute top-3 left-3 p-2 bg-[#06328a]/80 hover:bg-[#0956e8] text-white rounded-full transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-[#0956e8] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#c59b27]" />
                  <span>{tickerDetailModal.badge_text || 'خبر معتمد في المنصة'}</span>
                </span>
                {(!tickerDetailModal.image_url ||
                  tickerDetailModal.image_url === '/logo-reform.svg') && (
                  <button
                    type="button"
                    aria-label="إغلاق"
                    onClick={() => setTickerDetailModal(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              <h3 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                {tickerDetailModal.title}
              </h3>

              {tickerDetailModal.summary && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                  <RichTextTokens text={tickerDetailModal.summary} onNavigate={onNavigate} />
                </p>
              )}

              <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#0956e8]" />
                  <span>
                    {formatArabicNewsDate(
                      tickerDetailModal.created_at || tickerDetailModal.updated_at
                    )}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                {modalDestination?.kind === 'external' && safeModalExternalHref ? (
                  <a
                    href={safeModalExternalHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2.5 px-4 bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 border border-[#c59b27]/35"
                  >
                    <span>الانتقال للتفاصيل</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#e5b842]" />
                  </a>
                ) : modalDestination ? (
                  <button
                    type="button"
                    onClick={() => {
                      const dest = modalDestination;
                      setTickerDetailModal(null);
                      if (dest.kind === 'article') {
                        onOpenArticle(dest.article);
                      } else if (dest.kind === 'scroll') {
                        const target = document.querySelector(dest.selector);
                        if (target) {
                          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        } else if (onNavigate) {
                          onNavigate('/projects');
                        }
                      } else if (
                        (dest.kind === 'navigate' || dest.kind === 'news-portal') &&
                        onNavigate
                      ) {
                        onNavigate(dest.path);
                      }
                    }}
                    className="flex-1 py-2.5 px-4 bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 border border-[#c59b27]/35 cursor-pointer"
                  >
                    <span>الانتقال للتفاصيل</span>
                    <ArrowLeft className="w-3.5 h-3.5 text-[#e5b842]" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setTickerDetailModal(null)}
                  className="py-2.5 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </MotionConfig>
  );
};
