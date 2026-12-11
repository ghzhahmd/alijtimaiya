/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة الفيديوهات والبث المرئي المستقلة (/videos)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Video, Play, Search, X, Eye, Calendar } from 'lucide-react';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { extractYouTubeId, getVideoThumbnail, dbPhase2 } from '../../services/db_phase2';
import { AwarenessArticle } from '../../types/phase2';
import { SocialShareButtons } from '../../components/SocialShareButtons';
import { buildShortShareUrl, matchesShareIdentifier } from '../../utils/shareLinks';
import { upgradeYouTubeThumbnailUrl, resolveYouTubeFallbackUrl } from '../../utils/featuredNewsSlider';
import { normalizePlainExcerpt } from '../../utils/editorialContent';
import {
  getWatchedReelIds,
  markReelWatched,
  resolveReelThumbFallbackUrl,
  resolveReelThumbUrl,
  resolveReelVideos,
  resolveRegularVideos,
} from '../../utils/reelsHelpers';
import {
  isYouTube4x3LetterboxThumb,
  VIDEO_CARD_CONTAINER_CLASS,
  VIDEO_CARD_IMAGE_CLASS,
} from '../../utils/editorialMediaFrame';
import { ReelsPlayerModal } from '../../components/ReelsPlayerModal';
import { InteractiveVideoPlayer } from '../../components/InteractiveVideoPlayer';

interface VideosPortalPageProps {
  onNavigate: (path: string) => void;
  initialReelId?: string;
}

export const VideosPortalPage: React.FC<VideosPortalPageProps> = ({
  onNavigate,
  initialReelId,
}) => {
  const { awarenessArticles, isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<'latest' | 'views'>('latest');
  const [query, setQuery] = useState('');
  const [activeVideo, setActiveVideo] = useState<AwarenessArticle | null>(null);
  const [reelIndex, setReelIndex] = useState<number | null>(null);
  const [watchedReels, setWatchedReels] = useState<Set<string>>(() => getWatchedReelIds());
  const handledDeepLinkRef = useRef<string | null>(null);

  const allVideos = useMemo(() => {
    return awarenessArticles.filter(
      (a) =>
        a &&
        a.is_published !== false &&
        a.is_visible !== false &&
        (a.type === 'video' || a.type === 'livestream')
    );
  }, [awarenessArticles]);

  const regularVideos = useMemo(
    () => resolveRegularVideos(awarenessArticles),
    [awarenessArticles]
  );

  const shortsVideos = useMemo(
    () => resolveReelVideos(awarenessArticles),
    [awarenessArticles]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const v of regularVideos) {
      if (v.category?.trim()) set.add(v.category.trim());
    }
    return Array.from(set);
  }, [regularVideos]);

  const filteredVideos = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = regularVideos.filter((v) => {
      if (selectedCategory !== 'all' && (v.category || '').trim() !== selectedCategory) return false;
      if (q) {
        const hay = `${v.title} ${v.category || ''} ${normalizePlainExcerpt(v.excerpt)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'views') {
        return Number(b.views_count || 0) - Number(a.views_count || 0);
      }
      return (Date.parse(b.published_at || '') || 0) - (Date.parse(a.published_at || '') || 0);
    });
  }, [regularVideos, selectedCategory, query, sortBy]);

  const featuredVideo = useMemo(() => {
    if (query || selectedCategory !== 'all') return null;
    return filteredVideos.find((v) => v.is_featured) || filteredVideos[0] || null;
  }, [filteredVideos, query, selectedCategory]);

  const gridVideos = useMemo(() => {
    if (!featuredVideo) return filteredVideos;
    return filteredVideos.filter((v) => v.id !== featuredVideo.id);
  }, [filteredVideos, featuredVideo]);

  useEffect(() => {
    if (!activeVideo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveVideo(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeVideo]);

  // فتح مشغّل الريلز أو مشغّل الفيديو تلقائياً عند التوجيه المباشر (/reels أو /reels/:id أو ?reel= أو ?play=)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const queryReel = params.get('reel') || '';
    const queryPlay = params.get('play') || '';
    const targetReel = initialReelId !== undefined ? initialReelId : queryReel;
    const hasReelRoute = initialReelId !== undefined || Boolean(queryReel);
    const deepKey = `${hasReelRoute ? `reel:${targetReel}` : ''}|play:${queryPlay}`;

    if (!hasReelRoute && !queryPlay) return;
    if (handledDeepLinkRef.current === deepKey) return;

    if (hasReelRoute && shortsVideos.length > 0) {
      const idx = targetReel
        ? shortsVideos.findIndex(
            (s) =>
              matchesShareIdentifier(s, targetReel) ||
              matchesShareIdentifier(s, targetReel.replace(/^media-/, '')) ||
              matchesShareIdentifier(s, `art-${targetReel}`)
          )
        : 0;
      const resolvedIdx = idx >= 0 ? idx : 0;
      handledDeepLinkRef.current = deepKey;
      const targetItem = shortsVideos[resolvedIdx];
      if (targetItem) {
        setWatchedReels(markReelWatched(targetItem.id));
      }
      setReelIndex(resolvedIdx);
      return;
    }

    if (queryPlay && allVideos.length > 0) {
      const matchedVid = allVideos.find(
        (v) =>
          matchesShareIdentifier(v, queryPlay) ||
          matchesShareIdentifier(v, queryPlay.replace(/^media-/, '')) ||
          matchesShareIdentifier(v, `art-${queryPlay}`)
      );
      if (matchedVid) {
        handledDeepLinkRef.current = deepKey;
        const shortIdx = shortsVideos.findIndex((s) => s.id === matchedVid.id);
        if (shortIdx >= 0) {
          setWatchedReels(markReelWatched(matchedVid.id));
          setReelIndex(shortIdx);
        } else {
          setActiveVideo(matchedVid);
        }
      }
    }
  }, [initialReelId, shortsVideos, allVideos]);

  const handleMarkReelWatched = React.useCallback((reelId: string) => {
    const next = markReelWatched(reelId);
    setWatchedReels((prev) => (prev.has(reelId) ? prev : next));
  }, []);

  const handlePlayVideo = (video: AwarenessArticle) => {
    setActiveVideo(video);
    try {
      void dbPhase2.incrementArticleViews(video.id);
    } catch {}
  };

  const resolveThumb = (video: AwarenessArticle) => {
    const raw = getVideoThumbnail(video.media_url, video.image_url) || video.thumbnail_url || '';
    return raw ? upgradeYouTubeThumbnailUrl(raw) : '';
  };

  return (
    <main dir="rtl" className="min-h-[75vh] bg-[#04194a] text-white">
      {/* Studio Masthead + Featured Screening */}
      <section className="bg-gradient-to-b from-[#083494] to-[#04194a] py-8 sm:py-14 border-b border-blue-400/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
            <div className="space-y-2.5 max-w-2xl min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
                <Video className="w-4 h-4 shrink-0" />
                <span>الاستوديو المرئي والوثائقي</span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight sm:leading-snug break-words [text-wrap:balance]">
                مكتبة الفيديوهات والتوثيق المرئي
              </h1>
              <p className="text-sm sm:text-base text-blue-100/85 leading-relaxed">
                تقارير ميدانية، لقاءات توعوية، وتغطيات مرئية لمشاريع ومبادرات منصة الاجتماعية.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-blue-100/90 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/15 shrink-0">
              <div>
                <span className="block text-[11px] text-blue-200/75">المواد المرئية المنشورة</span>
                <strong className="text-xl sm:text-2xl font-black text-white tabular-nums">
                  {allVideos.length.toLocaleString('ar-SA')}
                </strong>
              </div>
            </div>
          </div>

          {featuredVideo && (
            <div className="rounded-3xl bg-[#05276b]/90 border border-blue-400/25 overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <button
                type="button"
                onClick={() => handlePlayVideo(featuredVideo)}
                className={`lg:col-span-7 relative ${VIDEO_CARD_CONTAINER_CLASS} w-full bg-[#04194a] overflow-hidden group cursor-pointer`}
              >
                {resolveThumb(featuredVideo) ? (
                  <img
                    src={resolveThumb(featuredVideo)}
                    alt={featuredVideo.title}
                    referrerPolicy="no-referrer"
                    className={`${VIDEO_CARD_IMAGE_CLASS} ${
                      isYouTube4x3LetterboxThumb(resolveThumb(featuredVideo)) ? 'scale-[1.34]' : ''
                    } group-hover:scale-[1.03] transition-transform duration-700`}
                    onLoad={(e) => {
                      const imgEl = e.currentTarget;
                      if (
                        imgEl.naturalWidth === 120 &&
                        imgEl.naturalHeight === 90 &&
                        /img\.youtube\.com|i\.ytimg\.com/i.test(imgEl.src)
                      ) {
                        const fb = resolveYouTubeFallbackUrl(imgEl.src, featuredVideo.media_url);
                        if (fb && fb !== imgEl.src) imgEl.src = fb;
                      }
                    }}
                    onError={(e) => {
                      const imgEl = e.currentTarget;
                      const fb = resolveYouTubeFallbackUrl(imgEl.src, featuredVideo.media_url);
                      if (fb && fb !== imgEl.src) imgEl.src = fb;
                    }}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0956e8] to-[#04194a] flex items-center justify-center">
                    <Video className="w-16 h-16 text-[#e5b842]/80" />
                  </div>
                )}
                <div className="absolute inset-0 z-[2] bg-[#04194a]/25 group-hover:bg-[#04194a]/10 transition-colors flex items-center justify-center">
                  <span className="w-16 h-16 rounded-full bg-[#e5b842] text-[#04194a] flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                    <Play className="w-7 h-7 fill-current ml-[-2px]" />
                  </span>
                </div>
              </button>

              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-4 text-right">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-[#e5b842] font-bold">
                    <span>عرض مميز</span>
                    {featuredVideo.category && (
                      <>
                        <span aria-hidden="true" className="text-white/30">
                          ·
                        </span>
                        <span className="text-blue-200">{featuredVideo.category}</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white leading-snug">
                    {featuredVideo.title}
                  </h2>
                  {featuredVideo.excerpt && (
                    <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed line-clamp-3">
                      {normalizePlainExcerpt(featuredVideo.excerpt)}
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handlePlayVideo(featuredVideo)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#e5b842] hover:bg-amber-300 text-[#04194a] text-xs font-black cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>تشغيل الآن</span>
                  </button>

                  {featuredVideo.show_social_share !== false && (
                    <SocialShareButtons
                      title={featuredVideo.title}
                      summary={normalizePlainExcerpt(featuredVideo.excerpt)}
                      url={buildShortShareUrl('media', featuredVideo)}
                      imageUrl={resolveThumb(featuredVideo) || undefined}
                      categoryLabel="فيديو"
                      variant="dark"
                      size="xs"
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Filter & Video Catalog */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 space-y-8">
        <div className="bg-[#05276b]/70 border border-blue-400/20 rounded-2xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#e5b842] text-[#04194a]'
                  : 'bg-white/10 text-blue-100 hover:bg-white/15'
              }`}
            >
              جميع الفيديوهات
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#e5b842] text-[#04194a]'
                    : 'bg-white/10 text-blue-100 hover:bg-white/15'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'latest' | 'views')}
              aria-label="ترتيب الفيديوهات"
              className="px-3.5 py-2.5 rounded-xl border border-blue-400/25 bg-[#04194a] text-xs font-bold text-white outline-hidden cursor-pointer"
            >
              <option value="latest">الأحدث نشراً</option>
              <option value="views">الأكثر مشاهدة</option>
            </select>

            <div className="relative w-full sm:w-64">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن فيديو..."
                aria-label="بحث في الفيديوهات"
                className="w-full pr-10 pl-9 py-2.5 rounded-xl border border-blue-400/25 bg-[#04194a] text-xs font-semibold text-white placeholder:text-blue-200/50 focus:outline-hidden focus:border-[#e5b842]"
              />
              <Search className="w-4 h-4 text-blue-200/60 absolute right-3.5 top-3 pointer-events-none" />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-2.5 text-blue-200 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Vertical Shorts Strip if present */}
        {shortsVideos.length > 0 && !query && selectedCategory === 'all' && (
          <div className="space-y-4">
            <h2 className="text-base font-black text-white">فيديوهات قصيرة · ريلز</h2>
            <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory">
              {shortsVideos.map((shortItem, idx) => {
                const thumb = resolveReelThumbUrl(shortItem);
                const isWatched = watchedReels.has(shortItem.id);
                return (
                  <button
                    key={`short-${shortItem.id}`}
                    type="button"
                    onClick={() => {
                      setWatchedReels(markReelWatched(shortItem.id));
                      setReelIndex(idx);
                    }}
                    className={`group relative w-[144px] sm:w-[164px] aspect-[9/16] shrink-0 snap-start rounded-[16px] p-[2.5px] cursor-pointer text-right transition-all ${
                      isWatched
                        ? 'bg-white/20 opacity-90 hover:opacity-100'
                        : 'bg-gradient-to-br from-sky-400 via-[#e5b842] to-[#0956e8] shadow-[0_0_16px_rgba(56,189,248,0.28)]'
                    }`}
                  >
                    <div className="relative w-full h-full rounded-[13.5px] overflow-hidden bg-[#04194a]">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={shortItem.title}
                          referrerPolicy="no-referrer"
                          className={`w-full h-full object-cover object-center ${
                            isYouTube4x3LetterboxThumb(thumb) ? 'scale-[1.35]' : ''
                          } group-hover:scale-[1.03] transition-transform duration-500`}
                          onLoad={(e) => {
                            const imgEl = e.currentTarget;
                            if (
                              imgEl.naturalWidth === 120 &&
                              imgEl.naturalHeight === 90 &&
                              /img\.youtube\.com|i\.ytimg\.com/i.test(imgEl.src)
                            ) {
                              const fb = resolveReelThumbFallbackUrl(imgEl.src, shortItem.media_url);
                              if (fb && fb !== imgEl.src) {
                                if (isYouTube4x3LetterboxThumb(fb)) {
                                  imgEl.classList.add('scale-[1.35]');
                                }
                                imgEl.src = fb;
                              }
                            }
                          }}
                          onError={(e) => {
                            const imgEl = e.currentTarget;
                            const fb = resolveReelThumbFallbackUrl(imgEl.src, shortItem.media_url);
                            if (fb && fb !== imgEl.src) {
                              if (isYouTube4x3LetterboxThumb(fb)) {
                                imgEl.classList.add('scale-[1.35]');
                              }
                              imgEl.src = fb;
                              return;
                            }
                            imgEl.style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-full h-full bg-[#083494]" />
                      )}
                      {shortItem.reel_duration && (
                        <span className="absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-[10px] font-mono font-bold text-white tabular-nums">
                          {shortItem.reel_duration}
                        </span>
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-1/2 z-[2] bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-3 pointer-events-none">
                        <p className="text-xs font-extrabold text-white line-clamp-2">{shortItem.title}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 16:9 Video Grid */}
        {isSyncing && !hasCompletedInitialSync && allVideos.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="rounded-2xl border border-blue-400/20 bg-[#05276b]/60 overflow-hidden p-4 space-y-3">
                <div className="aspect-video rounded-xl skeleton-shimmer-dark" />
                <div className="h-4 w-28 rounded-md skeleton-shimmer-dark" />
                <div className="h-5 w-4/5 rounded-lg skeleton-shimmer-dark" />
              </div>
            ))}
          </div>
        ) : filteredVideos.length === 0 && (shortsVideos.length === 0 || Boolean(query) || selectedCategory !== 'all') ? (
          <div className="rounded-2xl border border-blue-400/20 bg-[#05276b]/60 p-12 text-center space-y-3">
            <Video className="w-10 h-10 text-blue-300/60 mx-auto" />
            <h2 className="text-base font-black text-white">لا توجد فيديوهات متاحة حالياً</h2>
            <p className="text-xs text-blue-100/80 max-w-md mx-auto">
              لم يتم نشر مقاطع فيديو مطابقة لمعايير التصفية المختارة.
            </p>
          </div>
        ) : filteredVideos.length === 0 ? null : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {gridVideos.map((vid) => {
              const thumb = resolveThumb(vid);
              return (
                <article
                  key={vid.id}
                  className="bg-[#05276b]/85 border border-blue-400/25 rounded-2xl overflow-hidden hover:border-[#e5b842]/60 transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => handlePlayVideo(vid)}
                      className={`group relative w-full ${VIDEO_CARD_CONTAINER_CLASS} bg-[#04194a] overflow-hidden cursor-pointer`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={vid.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className={`${VIDEO_CARD_IMAGE_CLASS} ${
                            isYouTube4x3LetterboxThumb(thumb) ? 'scale-[1.34]' : ''
                          } group-hover:scale-[1.03] transition-transform duration-700`}
                          onLoad={(e) => {
                            const imgEl = e.currentTarget;
                            if (
                              imgEl.naturalWidth === 120 &&
                              imgEl.naturalHeight === 90 &&
                              /img\.youtube\.com|i\.ytimg\.com/i.test(imgEl.src)
                            ) {
                              const fb = resolveYouTubeFallbackUrl(imgEl.src, vid.media_url);
                              if (fb && fb !== imgEl.src) imgEl.src = fb;
                            }
                          }}
                          onError={(e) => {
                            const imgEl = e.currentTarget;
                            const fb = resolveYouTubeFallbackUrl(imgEl.src, vid.media_url);
                            if (fb && fb !== imgEl.src) imgEl.src = fb;
                          }}
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#0956e8] to-[#04194a] flex items-center justify-center">
                          <Video className="w-12 h-12 text-[#e5b842]/75" />
                        </div>
                      )}
                      <div className="absolute inset-0 z-[2] bg-black/20 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                        <span className="w-12 h-12 rounded-full bg-[#e5b842] text-[#04194a] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                          <Play className="w-5 h-5 fill-current" />
                        </span>
                      </div>
                    </button>

                    <div className="p-5 space-y-2 text-right">
                      <div className="flex items-center gap-2 text-xs text-blue-200/80">
                        <span className="font-bold text-[#e5b842]">{vid.category || 'فيديو'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Eye className="w-3.5 h-3.5" />
                          <span>{(vid.views_count || 0).toLocaleString('ar-SA')}</span>
                        </span>
                      </div>

                      <h3 className="text-base font-black text-white leading-snug line-clamp-2">
                        <button
                          type="button"
                          onClick={() => handlePlayVideo(vid)}
                          className="text-right hover:text-[#e5b842] transition-colors cursor-pointer"
                        >
                          {vid.title}
                        </button>
                      </h3>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    {vid.show_social_share !== false ? (
                      <SocialShareButtons
                        title={vid.title}
                        summary={normalizePlainExcerpt(vid.excerpt)}
                        url={buildShortShareUrl('media', vid)}
                        imageUrl={thumb || undefined}
                        categoryLabel="فيديو"
                        variant="dark"
                        size="xs"
                      />
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => handlePlayVideo(vid)}
                      className="inline-flex items-center gap-1 font-bold text-[#e5b842] hover:text-amber-200 cursor-pointer shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>مشاهدة</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Theater Video Player Modal */}
      {activeVideo &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={activeVideo.title}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setActiveVideo(null)}
          >
            <div
              className="w-full max-w-4xl bg-[#04194a] border border-blue-400/25 rounded-3xl overflow-hidden shadow-2xl text-right"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-blue-100/85 min-w-0">
                  <span className="font-bold text-[#e5b842] shrink-0">
                    {activeVideo.category || 'فيديو'}
                  </span>
                  {activeVideo.published_at && (
                    <>
                      <span aria-hidden="true" className="text-white/30">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{new Date(activeVideo.published_at).toLocaleDateString('ar-SA')}</span>
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVideo(null)}
                  aria-label="إغلاق مشغل الفيديو"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="aspect-[16/9] w-full bg-black">
                {(() => {
                  const ytId = extractYouTubeId(activeVideo.media_url);
                  if (ytId) {
                    return (
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`}
                        title={activeVideo.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    );
                  }
                  if (activeVideo.media_url) {
                    const posterUrl = getVideoThumbnail(
                      activeVideo.media_url,
                      activeVideo.image_url || activeVideo.thumbnail_url
                    );
                    return (
                      <InteractiveVideoPlayer
                        src={activeVideo.media_url}
                        poster={posterUrl || undefined}
                        title={activeVideo.title}
                        mediaUrlForFallback={activeVideo.media_url}
                        autoPlay
                        objectFit="contain"
                        className="w-full h-full"
                      />
                    );
                  }
                  return (
                    <div className="w-full h-full flex items-center justify-center text-sm text-blue-200">
                      رابط التشغيل غير متوفر لهذا الفيديو
                    </div>
                  );
                })()}
              </div>

              <div className="p-5 sm:p-6 space-y-2">
                <h2 className="text-lg sm:text-xl font-black text-white">{activeVideo.title}</h2>
                {activeVideo.excerpt && (
                  <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed">
                    {normalizePlainExcerpt(activeVideo.excerpt)}
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      <ReelsPlayerModal
        reels={shortsVideos}
        initialIndex={reelIndex ?? 0}
        isOpen={reelIndex !== null}
        onClose={() => setReelIndex(null)}
        onMarkWatched={handleMarkReelWatched}
        onIncrementView={(id) => {
          void dbPhase2.incrementArticleViews(id);
        }}
        onOpenDetails={(art) => {
          setReelIndex(null);
          handlePlayVideo(art);
        }}
      />
    </main>
  );
};
