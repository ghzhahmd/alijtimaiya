/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * قسم «الأخبار والفعاليات» في الصفحة الرئيسية
 * يُعرض مباشرة بعد بطاقة الخبر الرئيسية وقبل قسم «المشاريع والمبادرات»،
 * ويعرض أحدث الأخبار والبيانات المنشورة والمقالات الإخبارية والفعاليات القادمة مع زر «عرض المزيد» -> /news-events.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Loader2,
  MapPin,
  Newspaper,
  X,
  Zap,
} from 'lucide-react';
import { AwarenessArticle } from '../types/phase2';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { dbPhase2 } from '../services/db_phase2';
import { dbService, resolvePlatformLogo } from '../services/db';
import {
  buildNewsEventsFeed,
  isValidPublicPhotoUrl,
  UnifiedNewsEventEntry,
} from '../utils/publicPortalsHelpers';
import { resolveHomeSectionTitle } from '../utils/sectionTitleStyle';
import { resolveTickerActionDestination } from '../utils/newsTickerHelpers';
import { upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';
import { hasSoftDelete } from '../utils/supabaseCacheValidators';
import {
  computeNextCarouselIndex,
  computePrevCarouselIndex,
} from '../utils/carouselHelpers';
import { RichTextTokens } from './RichTextTokens';
import { SmartEditorialImage } from './SmartEditorialImage';

interface HomeNewsEventsSectionProps {
  onNavigate: (path: string) => void;
}

type HomeFeedItem = UnifiedNewsEventEntry & {
  articleItem?: AwarenessArticle;
};

export const HomeNewsEventsSection: React.FC<HomeNewsEventsSectionProps> = ({ onNavigate }) => {
  const {
    newsTickerItems,
    events,
    awarenessArticles,
    campaigns,
    initiatives,
    projects,
    isSyncing,
    hasCompletedInitialSync,
  } = usePhase2Data();

  const [selectedEntry, setSelectedEntry] = useState<HomeFeedItem | null>(null);
  const [regOpen, setRegOpen] = useState(false);
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const [failedAuthorAvatars, setFailedAuthorAvatars] = useState<Record<string, boolean>>({});

  // حالة الكاروسيل الأفقي المتحرك (RTL)
  const trackRef = useRef<HTMLDivElement>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [canScroll, setCanScroll] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [touchPaused, setTouchPaused] = useState(false);
  const [interactionTick, setInteractionTick] = useState(0);
  const touchTimerRef = useRef<number | null>(null);
  const pointerDragRef = useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const [siteSettings, setSiteSettings] = useState(() => dbService.getSettings());
  useEffect(() => {
    const syncSettings = () => setSiteSettings(dbService.getSettings());
    window.addEventListener('al_ijtimaiah_settings_updated', syncSettings);
    return () => window.removeEventListener('al_ijtimaiah_settings_updated', syncSettings);
  }, []);

  const settings = siteSettings;
  const val = settings?.value || {};
  const officialLogo = resolvePlatformLogo(val.logo_url);

  const baseFeed = useMemo(
    () =>
      buildNewsEventsFeed({
        newsItems: newsTickerItems,
        events,
        tab: 'all',
      }),
    [newsTickerItems, events]
  );

  // دمج المقالات الإخبارية المنشورة دون تكرار مع عناصر شريط الأخبار
  const mergedEntries = useMemo<HomeFeedItem[]>(() => {
    const combined: HomeFeedItem[] = [...baseFeed];
    const seenTitles = new Set(
      combined.map((item) => item.title.trim().replace(/\s+/g, ' ').toLowerCase())
    );
    const newsArticles = (awarenessArticles || []).filter((art) => {
      if (!art || art.is_published === false || art.is_visible === false || hasSoftDelete(art as any)) {
        return false;
      }
      const typeNorm = String(art.type || '').trim().toLowerCase();
      const catNorm = String(art.category || '').trim();
      const isEditorialNews =
        typeNorm === 'article' ||
        typeNorm === 'report' ||
        catNorm.includes('أخبار') ||
        catNorm.includes('بيان') ||
        catNorm.includes('إعلان');
      if (!isEditorialNews) return false;
      const normTitle = (art.title || '').trim().replace(/\s+/g, ' ').toLowerCase();
      return Boolean(normTitle && !seenTitles.has(normTitle));
    });

    for (const art of newsArticles) {
      const rawImg = (art.image_url || art.thumbnail_url || '').trim();
      const ts = Date.parse(art.published_at || '') || 0;
      combined.push({
        kind: 'news',
        id: `article-${art.id}`,
        title: art.title,
        summary: (art.excerpt || '').trim(),
        categoryLabel: (art.category || 'أخبار المنصة').trim(),
        isUrgent: false,
        dateIso: art.published_at,
        dateTimestamp: ts,
        imageUrl: isValidPublicPhotoUrl(rawImg) ? rawImg : undefined,
        articleItem: art,
      });
    }

    combined.sort((a, b) => {
      if ((b.isUrgent ? 1 : 0) !== (a.isUrgent ? 1 : 0)) {
        return (b.isUrgent ? 1 : 0) - (a.isUrgent ? 1 : 0);
      }
      return b.dateTimestamp - a.dateTimestamp;
    });

    return combined;
  }, [baseFeed, awarenessArticles]);

  const visibleCards = useMemo(() => mergedEntries.slice(0, 10), [mergedEntries]);

  const scrollToSlide = useCallback((targetIdx: number, behavior: ScrollBehavior = 'smooth') => {
    const el = trackRef.current;
    if (!el || el.children.length === 0) return;
    const clamped = Math.max(0, Math.min(targetIdx, el.children.length - 1));
    const cardEl = el.children[clamped] as HTMLElement | undefined;
    if (!cardEl) return;
    const elRect = el.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const deltaFromStart = cardRect.right - elRect.right;
    if (Math.abs(deltaFromStart) > 2) {
      el.scrollBy({ left: deltaFromStart, behavior });
    }
    setSlideIdx(clamped);
  }, []);

  const stepCarousel = useCallback(
    (direction: 'next' | 'prev', manual = false) => {
      const total = visibleCards.length;
      if (total <= 1) return;
      const el = trackRef.current;
      if (!el) return;
      const maxScrollable = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScrollable <= 12) return;

      if (manual) {
        setInteractionTick((t) => t + 1);
      }

      if (direction === 'next') {
        const lastChild = el.children[total - 1] as HTMLElement | undefined;
        const elRect = el.getBoundingClientRect();
        const lastVisible = lastChild
          ? lastChild.getBoundingClientRect().left >= elRect.left - 8
          : false;
        const nextIdx = computeNextCarouselIndex({
          currentIndex: slideIdx,
          totalItems: total,
          lastItemFullyVisible: lastVisible,
        });
        scrollToSlide(nextIdx);
      } else {
        const prevIdx = computePrevCarouselIndex({
          currentIndex: slideIdx,
          totalItems: total,
        });
        scrollToSlide(prevIdx);
      }
    },
    [visibleCards.length, slideIdx, scrollToSlide]
  );

  // إعادة التموضع بسلاسة لأول بطاقة عند تحديث القائمة
  useEffect(() => {
    setSlideIdx(0);
    setInteractionTick((t) => t + 1);
    const frameId = window.requestAnimationFrame(() => {
      scrollToSlide(0, 'smooth');
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [visibleCards.length, scrollToSlide]);

  // التحريك التلقائي السلس (5 ثوانٍ) مع التوقف عند التمرير أو اللمس أو فتح النافذة
  useEffect(() => {
    if (
      visibleCards.length <= 1 ||
      hoverPaused ||
      touchPaused ||
      Boolean(selectedEntry)
    ) {
      return;
    }
    const timerId = window.setInterval(() => {
      stepCarousel('next', false);
    }, 5000);
    return () => window.clearInterval(timerId);
  }, [visibleCards.length, hoverPaused, touchPaused, selectedEntry, interactionTick, stepCarousel]);

  useEffect(() => {
    const updateScrollability = () => {
      const el = trackRef.current;
      setCanScroll(Boolean(el && el.scrollWidth - el.clientWidth > 12));
    };
    updateScrollability();
    const rafId = window.requestAnimationFrame(updateScrollability);
    window.addEventListener('resize', updateScrollability);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && trackRef.current) {
      ro = new ResizeObserver(updateScrollability);
      ro.observe(trackRef.current);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateScrollability);
      if (ro) ro.disconnect();
    };
  }, [visibleCards.length]);

  useEffect(() => {
    return () => {
      if (touchTimerRef.current !== null) {
        window.clearTimeout(touchTimerRef.current);
      }
    };
  }, []);

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return iso;
    try {
      return new Date(ms).toLocaleDateString('ar-SA', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const handleCardClick = (entry: HomeFeedItem) => {
    if (entry.articleItem) {
      window.location.hash = `media-${entry.articleItem.id}`;
      window.dispatchEvent(
        new CustomEvent('open_article_detail', {
          detail: { article: entry.articleItem },
        })
      );
      return;
    }
    setSelectedEntry(entry);
    setRegOpen(false);
    setRegSuccess(null);
    setRegError(null);
  };

  const handleExecuteModalAction = (entry: HomeFeedItem) => {
    if (!entry.newsItem) return;
    const dest = resolveTickerActionDestination(entry.newsItem, awarenessArticles, {
      campaigns,
      initiatives,
      projects,
    });
    setSelectedEntry(null);

    if (dest.kind === 'article') {
      window.location.hash = `media-${dest.article.id}`;
      window.dispatchEvent(
        new CustomEvent('open_article_detail', {
          detail: { article: dest.article },
        })
      );
      return;
    }

    if (dest.kind === 'scroll') {
      if (dest.filter) {
        window.dispatchEvent(
          new CustomEvent('al_ijtimaiah_showcase_filter', {
            detail: { filter: dest.filter },
          })
        );
      }
      const el = document.querySelector(dest.selector);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        onNavigate('/projects');
      }
      return;
    }

    if (dest.kind === 'external') {
      window.open(dest.url, '_blank', 'noopener,noreferrer');
      return;
    }

    onNavigate(dest.path);
  };

  const handleRegisterEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry?.eventItem) return;
    setRegSubmitting(true);
    setRegError(null);
    try {
      const res = await dbPhase2.registerForEventAsync({
        event_id: selectedEntry.eventItem.id,
        attendee_name: regName,
        phone: regPhone,
        email: regEmail,
      });
      setRegSuccess(
        res.syncedToCloud
          ? 'تم تسجيل حضورك في الفعالية وحفظه في قاعدة البيانات بنجاح.'
          : 'تم تسجيل حضورك محلياً وسيتم إرسال التأكيد فور عودة الاتصال.'
      );
      setRegName('');
      setRegPhone('');
      setRegEmail('');
    } catch (err: any) {
      setRegError(err?.message || 'تعذر إتمام التسجيل في الفعالية.');
    } finally {
      setRegSubmitting(false);
    }
  };

  if (visibleCards.length === 0) {
    if (isSyncing && !hasCompletedInitialSync) {
      return (
        <section
          id="home-news-events-section"
          dir="rtl"
          aria-label="جاري تحميل الأخبار والفعاليات"
          className="py-10 sm:py-12 bg-white border-b border-slate-200/75"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="h-7 w-52 rounded-xl skeleton-shimmer" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="bg-slate-50 border border-slate-200/80 rounded-2xl overflow-hidden p-4 space-y-3">
                  <div className="aspect-[5/4] rounded-xl skeleton-shimmer" />
                  <div className="h-4 w-24 rounded skeleton-shimmer" />
                  <div className="h-5 w-4/5 rounded skeleton-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }
    return null;
  }

  if (val.show_news_events_section === false) {
    return null;
  }

  const heading = resolveHomeSectionTitle(val, 'news_events', 'الأخبار والفعاليات');

  return (
    <>
      <section
        id="home-news-events-section"
        dir="rtl"
        aria-label="الأخبار والفعاليات"
        className="pt-7 pb-3.5 sm:pt-10 sm:pb-5 bg-white border-b border-slate-200/80"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5 sm:space-y-6">
          {/* رأس القسم التحريري + زر المزيد أعلى يسار الترويسة */}
          <div className="pb-4 border-b border-slate-200/80 flex items-center justify-between gap-3 text-right">
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#04194a] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0 mt-0.5">
                <Newspaper className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </div>
              <div className="min-w-0">
                <h2
                  className="text-lg sm:text-2xl font-black text-[#071433] tracking-tight break-words"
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

            <button
              type="button"
              onClick={() => onNavigate('/news-events')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold text-[#071433] hover:text-white bg-[#faf9f6] hover:bg-[#0956e8] border border-slate-200 hover:border-[#0956e8] shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>المزيد</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* الكاروسيل الأفقي المتحرك الداعم لـ RTL */}
          <div
            className="relative group/carousel"
            onMouseEnter={() => setHoverPaused(true)}
            onMouseLeave={() => setHoverPaused(false)}
            onFocusCapture={() => setHoverPaused(true)}
            onBlurCapture={() => setHoverPaused(false)}
          >
            {canScroll && visibleCards.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="البطاقة السابقة"
                  onClick={() => stepCarousel('prev', true)}
                  className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 text-[#071433] hover:bg-[#0956e8] hover:text-white hover:border-[#0956e8] shadow-lg transition-all cursor-pointer absolute top-[40%] -right-3 lg:-right-4 z-20"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="البطاقة التالية"
                  onClick={() => stepCarousel('next', true)}
                  className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 text-[#071433] hover:bg-[#0956e8] hover:text-white hover:border-[#0956e8] shadow-lg transition-all cursor-pointer absolute top-[40%] -left-3 lg:-left-4 z-20"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              </>
            )}

            <div
              ref={trackRef}
              dir="rtl"
              onTouchStart={() => {
                setTouchPaused(true);
                if (touchTimerRef.current !== null) {
                  window.clearTimeout(touchTimerRef.current);
                  touchTimerRef.current = null;
                }
              }}
              onTouchEnd={() => {
                if (touchTimerRef.current !== null) window.clearTimeout(touchTimerRef.current);
                setInteractionTick((t) => t + 1);
                touchTimerRef.current = window.setTimeout(() => setTouchPaused(false), 4500);
              }}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') return;
                const el = trackRef.current;
                if (!el) return;
                pointerDragRef.current = {
                  active: true,
                  startX: e.clientX,
                  scrollLeft: el.scrollLeft,
                  moved: false,
                };
              }}
              onPointerMove={(e) => {
                const drag = pointerDragRef.current;
                const el = trackRef.current;
                if (!drag.active || !el) return;
                const dx = e.clientX - drag.startX;
                if (Math.abs(dx) > 6) drag.moved = true;
                el.scrollLeft = drag.scrollLeft - dx;
              }}
              onPointerUp={() => {
                if (pointerDragRef.current.moved) {
                  setInteractionTick((t) => t + 1);
                }
                pointerDragRef.current.active = false;
              }}
              onPointerCancel={() => {
                pointerDragRef.current.active = false;
              }}
              onScroll={() => {
                const el = trackRef.current;
                if (!el || el.children.length === 0) return;
                const elRight = el.getBoundingClientRect().right;
                let closestIdx = 0;
                let minDist = Infinity;
                for (let i = 0; i < el.children.length; i++) {
                  const child = el.children[i] as HTMLElement;
                  const dist = Math.abs(child.getBoundingClientRect().right - elRight);
                  if (dist < minDist) {
                    minDist = dist;
                    closestIdx = i;
                  }
                }
                setSlideIdx(closestIdx);
              }}
              className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory pt-1 pb-0.5"
              style={{
                WebkitOverflowScrolling: 'touch',
                touchAction: 'pan-x pan-y',
                scrollSnapType: 'x mandatory',
                scrollBehavior: 'smooth',
              }}
            >
              {visibleCards.map((entry) => {
                const displayImage = entry.imageUrl
                  ? upgradeYouTubeThumbnailUrl(entry.imageUrl)
                  : '';
                const normalizedEntryTitle = entry.title.trim().replace(/\s+/g, ' ').toLowerCase();
                const linkedArticle =
                  entry.articleItem ||
                  (entry.kind === 'news' && entry.newsItem?.target_id
                    ? awarenessArticles.find((art) => art.id === entry.newsItem?.target_id)
                    : undefined) ||
                  (entry.kind === 'news' && normalizedEntryTitle
                    ? awarenessArticles.find(
                        (art) =>
                          (art.title || '').trim().replace(/\s+/g, ' ').toLowerCase() ===
                          normalizedEntryTitle
                      )
                    : undefined);
                const authorName = (linkedArticle?.author || linkedArticle?.author_name || '').trim();
                const authorAvatar = (linkedArticle?.author_avatar || '').trim();
                const authorRole = (linkedArticle?.author_role || '').trim();
                const sourceName = (linkedArticle?.source_name || '').trim();
                const showAuthorAvatarImg = Boolean(authorAvatar && !failedAuthorAvatars[entry.id]);

                return (
                  <article
                    key={entry.id}
                    onClick={() => {
                      if (pointerDragRef.current.moved) {
                        pointerDragRef.current.moved = false;
                        return;
                      }
                      handleCardClick(entry);
                    }}
                    className="group shrink-0 w-[85%] sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.833rem)] snap-start bg-white border border-slate-200/90 hover:border-[#c59b27]/60 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:shadow-[#04194a]/10 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between cursor-pointer text-right"
                  >
                    <div>
                      <div className="p-2.5 pb-0">
                        <SmartEditorialImage
                          src={displayImage}
                          alt={entry.title}
                          mode="grid"
                          draggable={false}
                          className="w-full bg-[#06328a] rounded-[16px]"
                          imgClassName="group-hover:scale-105 transition-transform duration-700"
                          fallback={
                            <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#04194a] flex items-center justify-center p-6 relative overflow-hidden">
                              <div className="absolute -top-10 -right-10 w-32 h-32 bg-[#c59b27]/20 rounded-full blur-2xl pointer-events-none" />
                              <div className="w-20 h-20 rounded-2xl bg-white/10 backdrop-blur-md border border-[#c59b27]/30 p-2.5 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform duration-500">
                                <img
                                  src={officialLogo}
                                  alt={entry.title}
                                  loading="lazy"
                                  decoding="async"
                                  draggable={false}
                                  className="w-full h-full object-contain drop-shadow-md"
                                />
                              </div>
                            </div>
                          }
                        />
                      </div>

                      <div className="p-4 sm:p-5 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span
                            className={`inline-flex items-center gap-1 font-bold ${
                              entry.isUrgent ? 'text-rose-600' : 'text-[#0956e8]'
                            }`}
                          >
                            {entry.isUrgent && <Zap className="w-3.5 h-3.5 shrink-0" />}
                            <span>{entry.categoryLabel}</span>
                          </span>
                          {entry.dateIso && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="tabular-nums text-slate-500 font-medium">
                                {formatDate(entry.dateIso)}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="text-base font-black text-[#071433] leading-snug line-clamp-2 group-hover:text-[#0956e8] transition-colors">
                          {entry.title}
                        </h3>

                        {entry.summary && (
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                            <RichTextTokens text={entry.summary} onNavigate={onNavigate} variant="light" />
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 sm:px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1 flex items-center">
                        {entry.location ? (
                          <span className="inline-flex items-center gap-1 truncate text-slate-500">
                            <MapPin className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                            <span className="truncate font-medium text-slate-700">{entry.location}</span>
                          </span>
                        ) : entry.time ? (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                            <span>{entry.time}</span>
                          </span>
                        ) : authorName ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.dispatchEvent(
                                new CustomEvent('open_author_profile', { detail: { authorName } })
                              );
                            }}
                            title={`عرض ملف وإحصائيات ${authorName}`}
                            className="group/author inline-flex items-center gap-2 min-w-0 max-w-full text-right rounded-full py-0.5 pl-1.5 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            {showAuthorAvatarImg ? (
                              <img
                                src={authorAvatar}
                                alt={authorName}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedAuthorAvatars((prev) => ({ ...prev, [entry.id]: true }))
                                }
                                className="w-7 h-7 rounded-full object-cover object-top border border-[#c59b27]/65 shrink-0 shadow-2xs"
                              />
                            ) : (
                              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#0956e8] to-[#06328a] border border-[#c59b27]/50 text-[#e5b842] text-[11px] font-black flex items-center justify-center shrink-0 shadow-2xs">
                                {authorName.slice(0, 1)}
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block text-xs font-extrabold text-[#071433] group-hover/author:text-[#0956e8] truncate transition-colors leading-tight">
                                {authorName}
                              </span>
                              {authorRole && authorRole !== authorName && (
                                <span className="block text-[10px] font-medium text-slate-500 truncate leading-tight mt-0.5">
                                  {authorRole}
                                </span>
                              )}
                            </span>
                          </button>
                        ) : sourceName ? (
                          <span className="inline-flex items-center gap-1.5 truncate text-slate-600 font-semibold">
                            <Newspaper className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                            <span className="truncate">{sourceName}</span>
                          </span>
                        ) : linkedArticle ? (
                          <span className="inline-flex items-center gap-1.5 text-slate-500 tabular-nums">
                            <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{(linkedArticle.views_count || 0).toLocaleString('ar-SA')}</span>
                          </span>
                        ) : (
                          <span aria-hidden="true" />
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCardClick(entry);
                        }}
                        className="inline-flex items-center gap-1 font-bold text-[#0956e8] hover:text-[#063fb0] shrink-0 cursor-pointer"
                      >
                        <span>{entry.kind === 'event' ? 'التفاصيل والتسجيل' : 'اقرأ التفاصيل'}</span>
                        <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {canScroll && visibleCards.length > 1 && (
              <div className="flex items-center justify-center mt-2">
                <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="مؤشر شرائح الأخبار والفعاليات">
                  {visibleCards.map((card, idx) => (
                    <button
                      key={`dot-${card.id}`}
                      type="button"
                      aria-label={`الانتقال إلى البطاقة ${idx + 1}`}
                      aria-current={slideIdx === idx ? 'true' : undefined}
                      onClick={() => {
                        setTouchPaused(true);
                        setInteractionTick((t) => t + 1);
                        if (touchTimerRef.current !== null) window.clearTimeout(touchTimerRef.current);
                        touchTimerRef.current = window.setTimeout(() => setTouchPaused(false), 4500);
                        scrollToSlide(idx);
                      }}
                      className="py-1 px-0.5 flex items-center justify-center cursor-pointer focus:outline-none"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all duration-300 ${
                          slideIdx === idx ? 'w-4 bg-[#0956e8]' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* نافذة تفاصيل الخبر أو الفعالية والتسجيل الفوري */}
      {selectedEntry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={selectedEntry.title}
            className="fixed inset-0 z-50 bg-[#04194a]/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSelectedEntry(null)}
          >
            <div
              className="w-full max-w-xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col text-right"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className={`font-bold ${selectedEntry.isUrgent ? 'text-rose-600' : 'text-[#0956e8]'}`}>
                    {selectedEntry.categoryLabel}
                  </span>
                  {selectedEntry.dateIso && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDate(selectedEntry.dateIso)}</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  aria-label="إغلاق النافذة"
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5">
                {selectedEntry.imageUrl && (
                  <SmartEditorialImage
                    src={selectedEntry.imageUrl}
                    alt={selectedEntry.title}
                    mode="adaptive"
                    className="w-full rounded-2xl bg-slate-100"
                  />
                )}

                <h2 className="text-xl font-black text-[#071433] leading-snug">
                  {selectedEntry.title}
                </h2>

                {selectedEntry.summary && (
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    <RichTextTokens text={selectedEntry.summary} onNavigate={onNavigate} variant="light" />
                  </p>
                )}

                {selectedEntry.kind === 'event' && selectedEntry.eventItem && (
                  <div className="border-t border-slate-100 pt-4 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-700">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#0956e8] shrink-0" />
                        <span className="tabular-nums">{selectedEntry.eventItem.date}</span>
                      </div>
                      {selectedEntry.eventItem.time && (
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[#c59b27] shrink-0" />
                          <span>{selectedEntry.eventItem.time}</span>
                        </div>
                      )}
                      {selectedEntry.eventItem.location && (
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-[#0956e8] shrink-0" />
                          <span>{selectedEntry.eventItem.location}</span>
                        </div>
                      )}
                    </div>

                    {regSuccess ? (
                      <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="font-bold">{regSuccess}</span>
                      </div>
                    ) : regOpen ? (
                      <form onSubmit={handleRegisterEvent} className="space-y-3 pt-2 border-t border-slate-100 text-xs">
                        {regError && (
                          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{regError}</span>
                          </div>
                        )}
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">الاسم الكامل *</label>
                          <input
                            type="text"
                            required
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-hidden"
                            placeholder="الاسم الثلاثي"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">رقم الجوال *</label>
                            <input
                              type="tel"
                              required
                              dir="ltr"
                              value={regPhone}
                              onChange={(e) => setRegPhone(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-hidden tabular-nums"
                              placeholder="+967 ..."
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">البريد الإلكتروني</label>
                            <input
                              type="email"
                              dir="ltr"
                              value={regEmail}
                              onChange={(e) => setRegEmail(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-hidden"
                              placeholder="name@example.com"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setRegOpen(false)}
                            className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold cursor-pointer"
                          >
                            إلغاء
                          </button>
                          <button
                            type="submit"
                            disabled={regSubmitting}
                            className="px-5 py-2.5 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {regSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>تأكيد التسجيل</span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRegOpen(true)}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold cursor-pointer"
                      >
                        التسجيل لحضور الفعالية
                      </button>
                    )}
                  </div>
                )}

                {selectedEntry.kind === 'news' && selectedEntry.newsItem && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => handleExecuteModalAction(selectedEntry)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold cursor-pointer"
                    >
                      <span>الانتقال للتفاصيل</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#e5b842]" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
