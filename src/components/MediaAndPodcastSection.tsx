/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * قسم الإعلام والتوعية (كتابات - فيديو - بودكاست) في الصفحة الرئيسية - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * التحديثات:
 * 1. تسميات أنواع المحتوى الرسمية المعتمدة: "كتابات" - "فيديو" - "بودكاست"
 * 2. حذف قسم ورسوم الإنفوجرافيك نهائياً مع كافة الأكواد والارتباطات الخاصة به
 * 3. حذف النصوص الوصفية الفرعية بالكامل
 * 4. إظهار اسم الكاتب أو الجهة (اختيارياً) على بطاقة المحتوى
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Radio,
  Play,
  Pause,
  Volume2,
  BookOpen,
  Video,
  ChevronRight,
  ChevronLeft,
  Eye,
  Calendar,
  Sparkles,
  ArrowLeft,
  User,
  ExternalLink,
  Image as ImageIcon,
  FileText,
  ZoomIn,
  Hash,
  X,
} from 'lucide-react';
import { dbPhase2, getVideoThumbnail, extractYouTubeId } from '../services/db_phase2';
import { dbService } from '../services/db';
import { getSupabaseClient } from '../services/supabase';
import { adEngine, ADS_UPDATED_EVENT } from '../services/ad_engine';
import { AwarenessArticle, ContentTypeItem } from '../types/phase2';
import { Advertisement } from '../types/phase3';
import { SocialShareButtons } from './SocialShareButtons';
import { getSafeAdTargetHref } from './AdBanner';
import { buildShortShareUrl } from '../utils/shareLinks';
import { resolveHomeSectionTitle } from '../utils/sectionTitleStyle';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { RichTextTokens } from './RichTextTokens';
import { normalizeEditorialHashtags, normalizePlainExcerpt } from '../utils/editorialContent';
import { resolveYouTubeFallbackUrl, upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';
import {
  resolveContentTypeDisplayMeta,
  resolveVisibleContentTypeStrips,
} from '../utils/contentTypeHelpers';
import {
  getWatchedReelIds,
  markReelWatched,
  resolveReelThumbFallbackUrl,
  resolveReelThumbUrl,
  resolveReelVideos,
} from '../utils/reelsHelpers';
import {
  GRID_EDITORIAL_CONTAINER_CLASS,
  GRID_EDITORIAL_IMAGE_CLASS,
  isYouTube4x3LetterboxThumb,
  VIDEO_CARD_CONTAINER_CLASS,
  VIDEO_CARD_IMAGE_CLASS,
} from '../utils/editorialMediaFrame';
import { isMediaContentTypeVisible } from '../utils/homeSectionsConfig';
import { ReelsPlayerModal } from './ReelsPlayerModal';

interface MediaAndPodcastSectionProps {
  onNavigate?: (path: string) => void;
}

export const MediaAndPodcastSection: React.FC<MediaAndPodcastSectionProps> = ({ onNavigate }) => {
  const { isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [articles, setArticles] = useState<AwarenessArticle[]>([]);
  const [siteSettings, setSiteSettings] = useState(dbService.getSettings());
  const [currentPlayingId, setCurrentPlayingId] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [fallbackThumbUrls, setFallbackThumbUrls] = useState<Record<string, string>>({});
  const [failedAvatarIds, setFailedAvatarIds] = useState<Record<string, boolean>>({});
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);
  const [contentTypes, setContentTypes] = useState<ContentTypeItem[]>([]);
  const [videoAds, setVideoAds] = useState<Advertisement[]>(() => {
    const s = dbService.getSettings();
    return s?.value?.show_ads_banner !== false ? adEngine.getActiveAdsByPlacement('interstitial_video') : [];
  });
  const [playingVideoAdId, setPlayingVideoAdId] = useState<string | null>(null);
  const [reelPlayerIndex, setReelPlayerIndex] = useState<number | null>(null);
  const [watchedReelIds, setWatchedReelIds] = useState<Set<string>>(() => getWatchedReelIds());
  const videoAdStartTimeRef = useRef<{ id: string; startedAt: number } | null>(null);
  const recordedVideoAdImpressionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const syncLocalSnapshot = () => {
      setArticles(dbPhase2.getAwarenessArticles());
      setContentTypes(dbPhase2.getContentTypes());
    };

    const refreshData = async (shouldSyncCloud = true) => {
      // 1. جلب فوري من الكاش المحلي
      syncLocalSnapshot();

      if (!shouldSyncCloud) return;

      // 2. مزامنة حية مباشرة من Supabase والـ Backend API لتحديث السجلات الحقيقية
      try {
        await dbPhase2.syncAllFromSupabase();
        syncLocalSnapshot();
      } catch (err) {
        console.warn('تنبيه أثناء مزامنة المواد الإعلامية:', err);
      }
    };

    refreshData(true);

    const current = dbService.getSettings();
    setSiteSettings(current);

    const client = getSupabaseClient();
    if (client) {
      client
        .from('site_settings')
        .select('value')
        .eq('key', 'platform_identity')
        .maybeSingle()
        .then(({ data }) => {
          if (data?.value) {
            setSiteSettings((prev) => ({
              ...prev,
              value: { ...prev.value, ...data.value },
            }));
          }
        });
    }

    const handleStorageOrChange = (evt?: Event) => {
      const updatedSettings = dbService.getSettings();
      setSiteSettings(updatedSettings);
      const allowed = updatedSettings?.value?.show_ads_banner !== false;
      setVideoAds(allowed ? adEngine.getActiveAdsByPlacement('interstitial_video') : []);
      if (evt?.type === 'content_types_changed' || evt?.type === 'awareness_articles_changed') {
        syncLocalSnapshot();
      } else {
        refreshData(false);
      }
    };

    const handleAdsUpdated = () => {
      const latestSettings = dbService.getSettings();
      const allowed = latestSettings?.value?.show_ads_banner !== false;
      setVideoAds(allowed ? adEngine.getActiveAdsByPlacement('interstitial_video') : []);
    };

    const handleHashtagFilterEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ tag?: string }>)?.detail;
      const nextTag = detail?.tag ? normalizeEditorialHashtags([detail.tag])[0] : null;
      setActiveHashtag(nextTag || null);
      if (nextTag) {
        const el = document.getElementById('media-podcast-section');
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    window.addEventListener('awareness_articles_changed', handleStorageOrChange);
    window.addEventListener('content_types_changed', handleStorageOrChange);
    window.addEventListener('al_ijtimaiah_p2_updated', handleStorageOrChange);
    window.addEventListener('al_ijtimaiah_settings_updated', handleStorageOrChange);
    window.addEventListener('media_filter_hashtag', handleHashtagFilterEvent);
    window.addEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
    window.addEventListener('storage', handleStorageOrChange);

    let realtimeChannel: any = null;
    if (client && typeof (client as any).channel === 'function') {
      try {
        realtimeChannel = (client as any)
          .channel('media-featured-live-sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'awareness_articles' },
            () => {
              refreshData(true);
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'news_ticker' },
            () => {
              refreshData(true);
            }
          )
          .subscribe();
      } catch {
        realtimeChannel = null;
      }
    }

    return () => {
      window.removeEventListener('awareness_articles_changed', handleStorageOrChange);
      window.removeEventListener('content_types_changed', handleStorageOrChange);
      window.removeEventListener('al_ijtimaiah_p2_updated', handleStorageOrChange);
      window.removeEventListener('al_ijtimaiah_settings_updated', handleStorageOrChange);
      window.removeEventListener('media_filter_hashtag', handleHashtagFilterEvent);
      window.removeEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
      window.removeEventListener('storage', handleStorageOrChange);
      if (realtimeChannel && client && typeof (client as any).removeChannel === 'function') {
        try {
          (client as any).removeChannel(realtimeChannel);
        } catch {
          // ignore cleanup failure
        }
      }
    };
  }, []);

  useEffect(() => {
    videoAds.forEach((ad) => {
      if (!recordedVideoAdImpressionsRef.current.has(ad.id)) {
        recordedVideoAdImpressionsRef.current.add(ad.id);
        adEngine.recordImpression(ad.id);
      }
    });
  }, [videoAds]);

  useEffect(() => {
    return () => {
      if (videoAdStartTimeRef.current) {
        const sec = Math.round((Date.now() - videoAdStartTimeRef.current.startedAt) / 1000);
        if (sec > 0) {
          adEngine.recordViewDuration(videoAdStartTimeRef.current.id, sec);
        }
        videoAdStartTimeRef.current = null;
      }
    };
  }, []);

  const platformName = siteSettings?.value?.name || 'الاجتماعية';

  // عرض المواد المنشورة والظاهرة فقط (مع أولوية للمواد المميزة عبر الترتيب الوارد من dbPhase2)
  const visibleArticles = articles.filter(
    (a) => a.is_published !== false && a.is_visible !== false
  );

  const hashtagFilteredArticles = activeHashtag
    ? visibleArticles.filter((art) => {
        const tags = normalizeEditorialHashtags(art.hashtags);
        return tags.some((t) => t.toLowerCase() === activeHashtag.toLowerCase());
      })
    : visibleArticles;

  const showReelsSub = siteSettings?.value?.show_media_sub_reels !== false;

  const reelVideos = React.useMemo(
    () => (showReelsSub ? resolveReelVideos(articles, { activeHashtag }) : []),
    [articles, activeHashtag, showReelsSub]
  );

  const dynamicStrips = resolveVisibleContentTypeStrips(
    contentTypes,
    hashtagFilteredArticles,
    activeHashtag ? 0 : videoAds.length,
    4,
    { reelsCount: reelVideos.length }
  ).filter(({ contentType: ct }) => isMediaContentTypeVisible(ct.key, siteSettings?.value));

  const handleMarkReelWatched = React.useCallback((reelId: string) => {
    const next = markReelWatched(reelId);
    setWatchedReelIds((prev) => (prev.has(reelId) ? prev : next));
  }, []);

  const handleOpenReel = (index: number, reelId: string) => {
    handleMarkReelWatched(reelId);
    setReelPlayerIndex(index);
  };

  const togglePlayAudio = (art: AwarenessArticle, e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentPlayingId === art.id) {
      setCurrentPlayingId(null);
    } else {
      setCurrentPlayingId(art.id);
    }
  };

  const handleOpenArticle = (art: AwarenessArticle) => {
    if (typeof window !== 'undefined') {
      window.location.hash = `media-${art.id}`;
      window.dispatchEvent(new CustomEvent('open_article_detail', { detail: { article: art } }));
    }
  };

  const handleOpenAuthorProfile = (authorName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const clean = authorName.trim();
    if (!clean || typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('open_author_profile', { detail: { authorName: clean } })
    );
  };

  const handleThumbError = (itemId: string, currentUrl: string) => {
    const fb = resolveYouTubeFallbackUrl(currentUrl);
    if (fb && fb !== currentUrl && fallbackThumbUrls[itemId] !== fb) {
      setFallbackThumbUrls((prev) => ({ ...prev, [itemId]: fb }));
      return;
    }
    setFailedThumbIds((prev) => ({ ...prev, [itemId]: true }));
  };

  const resolveLucideIcon = (iconName: string): React.ElementType => {
    switch (iconName) {
      case 'BookOpen':
        return BookOpen;
      case 'Video':
        return Video;
      case 'Mic':
        return Mic;
      case 'Image':
      case 'ImageIcon':
        return ImageIcon;
      case 'Sparkles':
        return Sparkles;
      default:
        return FileText;
    }
  };

  // بطاقة المحتوى الموحدة - جلب صورة المعاينة الحقيقية بدقة HD مع إظهار صورة الكاتب والوسوم الاختيارية
  const renderCard = (item: AwarenessArticle) => {
    const resolvedMeta = resolveContentTypeDisplayMeta(item.type, contentTypes);
    const Icon = resolveLucideIcon(resolvedMeta.iconName);
    const isPlaying = currentPlayingId === item.id;
    const isVideoItem = item.type === 'video' || item.type === 'livestream';
    const isInfographic = item.type === 'infographic';
    const baseThumb = isInfographic
      ? (item.image_url || item.media_url || item.thumbnail_url || '').trim()
      : getVideoThumbnail(item.media_url, item.image_url) || item.thumbnail_url || '';
    const thumbnail =
      fallbackThumbUrls[item.id] ||
      (baseThumb ? upgradeYouTubeThumbnailUrl(baseThumb) : '');
    const displayAuthor = (item.author || item.author_name || '').trim();
    const hasAvatar = Boolean(item.author_avatar?.trim() && !failedAvatarIds[item.id]);
    const itemHashtags = normalizeEditorialHashtags(item.hashtags).slice(0, 3);
    const showThumbnail = Boolean(thumbnail && !failedThumbIds[item.id]);

    if (isInfographic) {
      const cleanImageExcerpt = normalizePlainExcerpt(item.excerpt);
      return (
        <article
          key={item.id}
          onClick={() => handleOpenArticle(item)}
          className={`group relative shrink-0 w-[min(285px,calc(100vw-2.5rem))] sm:w-[310px] md:w-[330px] bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-xl border ${
            item.is_featured
              ? 'border-[#e5b842]/80 hover:border-[#f0ca5c] ring-1 ring-[#e5b842]/35'
              : 'border-white/15 hover:border-[#e5b842]/55'
          } rounded-2xl sm:rounded-3xl overflow-hidden transition-all duration-300 shadow-xl hover:shadow-2xl hover:-translate-y-1 cursor-pointer snap-start flex flex-col justify-between`}
        >
          <div>
            {/* Framed Gallery Stage (Unified 4:3 Ratio Without Cropping) */}
            <div className="relative w-full aspect-[4/3] bg-gradient-to-br from-[#06328a] via-[#05276b] to-[#041d52] p-2.5 border-b border-blue-300/20 overflow-hidden">
              <div className="w-full h-full rounded-2xl overflow-hidden bg-[#041b4b]/90 ring-1 ring-white/10 flex items-center justify-center relative">
                {showThumbnail ? (
                  <>
                    <img
                      src={thumbnail}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-45 pointer-events-none select-none"
                    />
                    <img
                      src={thumbnail}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="relative z-[1] w-full h-full object-contain object-center transition-transform duration-500 group-hover:scale-[1.03]"
                      onError={() => setFailedThumbIds((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  </>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0742b5] via-[#06328a] to-[#05276b] text-blue-100 gap-2.5 p-4 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/15 flex items-center justify-center text-[#e5b842] shadow-md">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-bold text-blue-100">
                      {resolvedMeta.label}
                    </span>
                  </div>
                )}

                <span
                  aria-hidden="true"
                  className="absolute bottom-2 left-2 w-7 h-7 rounded-xl bg-[#05276b]/85 backdrop-blur-xs border border-white/20 text-blue-100 flex items-center justify-center shadow-sm group-hover:bg-[#e5b842] group-hover:text-[#071433] group-hover:border-[#e5b842] transition-colors"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>

            {/* Card Body */}
            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="bg-[#0956e8]/45 px-2.5 py-0.5 rounded-lg border border-blue-300/35 text-blue-50 truncate max-w-[65%]">
                  {item.category || 'صور وتوعية'}
                </span>
                <span className="text-blue-200/90 text-[10px] tabular-nums shrink-0">
                  {new Date(item.published_at).toLocaleDateString('ar-SA')}
                </span>
              </div>

              <h3 className="text-sm sm:text-[15px] font-extrabold text-white group-hover:text-[#e5b842] transition-colors line-clamp-2 leading-snug">
                {item.title}
              </h3>

              {cleanImageExcerpt && (
                <p className="text-xs text-blue-100/85 line-clamp-2 leading-relaxed">
                  <RichTextTokens text={cleanImageExcerpt} variant="dark" onNavigate={onNavigate} />
                </p>
              )}
            </div>
          </div>

          {/* Card Footer: المشاهدات + استعراض */}
          <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-blue-300/20 flex items-center justify-between gap-2 text-[11px] text-blue-100/90">
            <div className="flex items-center gap-2 min-w-0">
              {displayAuthor ? (
                <>
                  <button
                    type="button"
                    onClick={(e) => handleOpenAuthorProfile(displayAuthor, e)}
                    title={`عرض ملف وإحصائيات ${displayAuthor}`}
                    className="font-semibold text-white hover:text-[#e5b842] truncate max-w-[130px] flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {hasAvatar ? (
                      <img
                        src={item.author_avatar}
                        alt={displayAuthor}
                        className="w-5 h-5 rounded-full object-cover border border-[#e5b842]/70 shrink-0"
                        onError={() => setFailedAvatarIds((prev) => ({ ...prev, [item.id]: true }))}
                      />
                    ) : (
                      <User className="w-3 h-3 text-blue-200 shrink-0 inline" />
                    )}
                    <span className="truncate">{displayAuthor}</span>
                  </button>
                  <span className="text-blue-300/50">•</span>
                </>
              ) : null}
              <span className="flex items-center gap-1 shrink-0 tabular-nums">
                <Eye className="w-3.5 h-3.5 text-blue-200" />
                <span>{(item.views_count || 0).toLocaleString('ar-SA')}</span>
              </span>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/10 group-hover:bg-[#e5b842] text-white group-hover:text-[#071433] font-bold transition-colors shrink-0">
              <span>استعراض</span>
              <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            </span>
          </div>
        </article>
      );
    }

    return (
      <div
        key={item.id}
        onClick={() => handleOpenArticle(item)}
        className={`group relative shrink-0 w-[min(275px,calc(100vw-2.5rem))] sm:w-[325px] md:w-[340px] bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-xl border ${
          item.is_featured
            ? 'border-[#e5b842]/80 hover:border-[#f0ca5c] ring-1 ring-[#e5b842]/35'
            : 'border-white/15 hover:border-[#e5b842]/55'
        } rounded-2xl sm:rounded-3xl overflow-hidden transition-all duration-300 shadow-xl hover:shadow-2xl hover:-translate-y-1 cursor-pointer snap-start flex flex-col justify-between ${
          isPlaying ? 'ring-2 ring-amber-400 shadow-amber-500/20' : ''
        }`}
      >
        <div>
          {/* Card Media Banner: 16:9 edge-to-edge for videos, 5:4 balanced edge-to-edge for editorial cards */}
          <div
            className={`relative w-full ${
              isVideoItem ? VIDEO_CARD_CONTAINER_CLASS : GRID_EDITORIAL_CONTAINER_CLASS
            } bg-[#041b4b] overflow-hidden`}
          >
            {showThumbnail ? (
              <img
                src={thumbnail}
                alt={item.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className={`${
                  isVideoItem ? VIDEO_CARD_IMAGE_CLASS : GRID_EDITORIAL_IMAGE_CLASS
                } ${isYouTube4x3LetterboxThumb(thumbnail) ? 'scale-[1.34]' : ''} transition-transform duration-500 group-hover:scale-[1.03]`}
                onLoad={(e) => {
                  const imgEl = e.currentTarget;
                  if (
                    imgEl.naturalWidth === 120 &&
                    imgEl.naturalHeight === 90 &&
                    /img\.youtube\.com|i\.ytimg\.com/i.test(imgEl.src)
                  ) {
                    handleThumbError(item.id, thumbnail);
                  }
                }}
                onError={() => handleThumbError(item.id, thumbnail)}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0742b5] via-[#06328a] to-[#05276b] text-blue-100 gap-2 p-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center text-white shadow-md">
                  <Icon className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-bold text-blue-100">
                  {resolvedMeta.label}
                </span>
              </div>
            )}

            {/* Subtle Gradient Overlay */}
            <div className="absolute inset-0 pointer-events-none z-[2] bg-gradient-to-t from-[#05276b]/65 via-transparent to-transparent" />

            {/* Play Button Indicator for Video / Podcast */}
            {(isVideoItem || item.type === 'podcast') && (
              <div className="absolute bottom-3 left-3 z-10">
                <button
                  onClick={(e) => (item.type === 'podcast' ? togglePlayAudio(item, e) : undefined)}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition shadow-lg active:scale-90 ${
                    isPlaying
                      ? 'bg-[#e5b842] text-[#071433] font-bold'
                      : 'bg-[#05276b]/75 backdrop-blur-md text-white hover:bg-[#0956e8] border border-white/20'
                  }`}
                  title={item.type === 'podcast' ? (isPlaying ? 'إيقاف' : 'استماع') : 'مشاهدة الفيديو'}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
              </div>
            )}
          </div>

          {/* Audio Waveform visualization if podcast and playing */}
          {item.type === 'podcast' && isPlaying && (
            <div className="px-5 pt-3">
              <div className="p-2.5 rounded-2xl bg-[#05276b]/95 border border-amber-400/50 flex items-center justify-between gap-2">
                <div className="flex-1 flex items-center justify-center gap-1 h-5">
                  {[40, 75, 55, 90, 60, 100, 45, 80, 65, 95, 50, 70, 85].map((h, i) => (
                    <span
                      key={i}
                      className="w-1 rounded-full bg-amber-400 animate-pulse"
                      style={{
                        height: `${Math.max(20, h * (i % 2 === 0 ? 1 : 0.7))}%`,
                        animationDelay: `${i * 120}ms`,
                      }}
                    />
                  ))}
                </div>
                <div className="text-[10px] text-amber-300 shrink-0 flex items-center gap-1">
                  <Volume2 className="w-3 h-3" />
                  <span>قيد التشغيل</span>
                </div>
              </div>
            </div>
          )}

          {/* Card Content */}
          <div className="p-5">
            <div className="flex items-center justify-between text-[11px] text-blue-200 font-bold mb-2">
              <span className="bg-blue-400/15 px-2 py-0.5 rounded-md border border-blue-300/30 text-blue-100">
                {item.category || 'توعية وإصلاح'}
              </span>
              <span className="text-blue-200/90 text-[10px] tabular-nums">
                {new Date(item.published_at).toLocaleDateString('ar-SA')}
              </span>
            </div>

            <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-[#e5b842] transition-colors line-clamp-2 leading-relaxed mb-2">
              {item.title}
            </h3>

            <p className="text-xs text-blue-100/90 line-clamp-2 leading-relaxed mb-1">
              <RichTextTokens text={item.excerpt} variant="dark" onNavigate={onNavigate} />
            </p>

            {/* وسوم اختيارية قابلة للنقر والتصفية */}
            {itemHashtags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2">
                {itemHashtags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveHashtag((prev) => (prev === tag ? null : tag));
                    }}
                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                      activeHashtag === tag
                        ? 'bg-[#e5b842] text-[#051a4c]'
                        : 'bg-white/10 hover:bg-white/20 text-blue-100'
                    }`}
                  >
                    <span>#{tag}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Card Footer: أزرار المشاركة الاجتماعية + صورة واسم الكاتب والمشاهدات */}
        <div className="p-5 pt-0 space-y-3">
          {item.show_social_share !== false && (
            <div
              className="pt-3 border-t border-blue-400/25 flex items-center justify-end gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <SocialShareButtons
                title={item.title}
                summary={item.excerpt}
                url={buildShortShareUrl('media', item)}
                imageUrl={thumbnail || undefined}
                categoryLabel={resolvedMeta.label}
                variant="dark"
                size="sm"
              />
            </div>
          )}

          <div className="pt-3 border-t border-blue-400/25 flex items-center justify-between text-[11px] text-blue-100/85 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {displayAuthor ? (
                <>
                  <button
                    type="button"
                    onClick={(e) => handleOpenAuthorProfile(displayAuthor, e)}
                    title={`عرض ملف وإحصائيات ${displayAuthor}`}
                    className="font-semibold text-white hover:text-[#e5b842] truncate max-w-[155px] flex items-center gap-1.5 cursor-pointer transition-colors text-right"
                  >
                    {hasAvatar ? (
                      <img
                        src={item.author_avatar}
                        alt={displayAuthor}
                        className="w-6 h-6 rounded-full object-cover border border-[#e5b842]/75 shrink-0"
                        onError={() => setFailedAvatarIds((prev) => ({ ...prev, [item.id]: true }))}
                      />
                    ) : item.type === 'article' ? (
                      <span className="w-6 h-6 rounded-full bg-white/15 border border-[#e5b842]/55 text-[#e5b842] text-[10px] font-black flex items-center justify-center shrink-0">
                        {displayAuthor.slice(0, 1)}
                      </span>
                    ) : (
                      <User className="w-3.5 h-3.5 text-blue-200 shrink-0 inline" />
                    )}
                    <span className="min-w-0 truncate">
                      <span className="block truncate">{displayAuthor}</span>
                      {(item.author_role || item.source_name) && (
                        <span className="block text-[9.5px] font-normal text-blue-200/80 truncate">
                          {item.author_role || item.source_name}
                        </span>
                      )}
                    </span>
                  </button>
                  <span>•</span>
                </>
              ) : item.source_name ? (
                <>
                  <span className="font-medium text-blue-100 truncate max-w-[125px]">
                    {item.source_name}
                  </span>
                  <span>•</span>
                </>
              ) : null}
              <span className="flex items-center gap-1 shrink-0 tabular-nums">
                <Eye className="w-3 h-3 text-blue-200" />
                <span>{(item.views_count || 0).toLocaleString('ar-SA')}</span>
              </span>
            </div>

            <span className="inline-flex items-center gap-1 text-blue-400 font-bold group-hover:translate-x-[-3px] transition-transform shrink-0">
              <span>{item.type === 'podcast' ? 'استماع' : 'استعراض'}</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    );
  };

  const handleTogglePlayVideoAd = (ad: Advertisement) => {
    if (videoAdStartTimeRef.current) {
      const elapsed = Math.round((Date.now() - videoAdStartTimeRef.current.startedAt) / 1000);
      if (elapsed > 0) {
        adEngine.recordViewDuration(videoAdStartTimeRef.current.id, elapsed);
      }
      videoAdStartTimeRef.current = null;
    }

    if (playingVideoAdId === ad.id) {
      setPlayingVideoAdId(null);
    } else {
      setPlayingVideoAdId(ad.id);
      videoAdStartTimeRef.current = { id: ad.id, startedAt: Date.now() };
      adEngine.recordClick(ad.id);
    }
  };

  const renderVideoAdCard = (ad: Advertisement) => {
    const ytId = extractYouTubeId(ad.video_url);
    const thumb = getVideoThumbnail(ad.video_url, ad.image_url);
    const safeHref = getSafeAdTargetHref(ad.target_url);
    const isInternal = Boolean(safeHref && (safeHref.startsWith('/') || safeHref.startsWith('#')));
    const isPlayingInline = playingVideoAdId === ad.id;

    return (
      <div
        key={`video-ad-${ad.id}`}
        className="group relative shrink-0 w-[275px] sm:w-[325px] md:w-[340px] bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-xl border border-[#e5b842]/55 hover:border-[#e5b842] rounded-2xl sm:rounded-3xl overflow-hidden transition-all duration-300 shadow-xl hover:shadow-2xl hover:-translate-y-1 snap-start flex flex-col justify-between ad-animate-entrance ad-glow-frame"
      >
        <div>
          <div className="relative aspect-video w-full bg-[#05276b] overflow-hidden">
            {isPlayingInline ? (
              ytId ? (
                <iframe
                  src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1`}
                  title={ad.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : ad.video_url ? (
                <video
                  src={ad.video_url}
                  poster={thumb || undefined}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover bg-[#05276b]"
                />
              ) : null
            ) : (
              <div
                onClick={() => handleTogglePlayVideoAd(ad)}
                className="w-full h-full cursor-pointer relative bg-[#041b4b]"
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={ad.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover object-center ${
                      isYouTube4x3LetterboxThumb(thumb) ? 'scale-[1.34]' : ''
                    } transition-transform duration-700 group-hover:scale-[1.03]`}
                    onError={(e) => {
                      const fb = resolveYouTubeFallbackUrl(e.currentTarget.src, ad.video_url);
                      if (fb && fb !== e.currentTarget.src) {
                        e.currentTarget.src = fb;
                        return;
                      }
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0742b5] via-[#06328a] to-[#05276b] text-amber-300 gap-2 p-4 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center">
                      <Video className="w-6 h-6" />
                    </div>
                  </div>
                )}

                <div className="absolute inset-0 z-[2] bg-gradient-to-t from-[#05276b]/70 via-transparent to-transparent pointer-events-none" />

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTogglePlayVideoAd(ad);
                  }}
                  aria-label="تشغيل الفيديو الإعلاني"
                  className="absolute bottom-3 left-3 z-10 w-10 h-10 rounded-xl bg-[#e5b842] hover:bg-amber-300 text-[#071433] flex items-center justify-center shadow-lg transition cursor-pointer"
                >
                  <Play className="w-4 h-4 ml-0.5 fill-[#071433]" />
                </button>
              </div>
            )}

            {/* وسم إعلان */}
            <div className="absolute top-3 right-3 z-10">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-[#e5b842] text-[#071433] shadow-sm ad-badge-glow">
                <span>إعلان</span>
              </span>
            </div>
          </div>

          <div className="p-5">
            <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-amber-300 transition-colors line-clamp-2 leading-relaxed">
              {ad.title}
            </h3>
          </div>
        </div>

        <div className="p-5 pt-0">
          <div className="pt-3 border-t border-blue-400/25 flex items-center justify-between text-[11px] text-blue-100">
            <button
              type="button"
              onClick={() => handleTogglePlayVideoAd(ad)}
              className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200 font-bold cursor-pointer"
            >
              {isPlayingInline ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlayingInline ? 'إيقاف التشغيل' : 'تشغيل الفيديو'}</span>
            </button>

            {safeHref && (
              <a
                href={safeHref}
                target={isInternal ? undefined : '_blank'}
                rel={isInternal ? undefined : 'noopener noreferrer'}
                onClick={(e) => {
                  adEngine.recordClick(ad.id);
                  if (isInternal && onNavigate) {
                    e.preventDefault();
                    if (safeHref.startsWith('#')) {
                      document.getElementById(safeHref.slice(1))?.scrollIntoView({ behavior: 'smooth' });
                    } else {
                      onNavigate(safeHref);
                    }
                  }
                }}
                className="inline-flex items-center gap-1 text-blue-300 hover:text-white font-bold transition"
              >
                <span>انتقال للرابط</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (visibleArticles.length === 0 && videoAds.length === 0) {
    if (isSyncing && !hasCompletedInitialSync) {
      return (
        <section
          aria-label="جاري تحميل المنبر الإعلامي"
          className="py-12 sm:py-18 bg-gradient-to-br from-[#062d7a] via-[#051e57] to-[#04194a] text-white border-t border-[#c59b27]/25"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="h-8 w-52 rounded-xl skeleton-shimmer-dark" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-3xl border border-blue-400/25 bg-[#05276b]/70 overflow-hidden"
                >
                  <div className="w-full aspect-[16/9] skeleton-shimmer-dark" />
                  <div className="p-5 space-y-3">
                    <div className="h-4 w-24 rounded-md skeleton-shimmer-dark" />
                    <div className="h-5 w-4/5 rounded-lg skeleton-shimmer-dark" />
                    <div className="h-3.5 w-2/3 rounded-md skeleton-shimmer-dark" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }
    return null;
  }

  if (siteSettings?.value?.show_media_podcast_section === false) {
    return null;
  }

  if (dynamicStrips.length === 0 && !activeHashtag) {
    return null;
  }

  return (
    <section
      id="media-podcast-section"
      className="py-12 sm:py-18 bg-gradient-to-br from-[#062d7a] via-[#051e57] to-[#04194a] text-white relative overflow-hidden border-t border-[#c59b27]/25"
    >
      {/* Editorial Grid & Background Glow */}
      <div className="absolute inset-0 editorial-grid-bg opacity-65 pointer-events-none" />
      <div className="absolute top-1/4 right-0 w-96 h-96 bg-[#0956e8]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 left-0 w-96 h-96 bg-[#c59b27]/12 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-8 sm:space-y-10">
        {/* Section Header */}
        <div className="pb-5 border-b border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-right">
            <div className="w-9 h-9 rounded-xl bg-[#04194a]/90 border border-[#e5b842]/50 text-[#e5b842] flex items-center justify-center shadow-md shrink-0">
              <Radio className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
            <div>
              {(() => {
                const heading = resolveHomeSectionTitle(
                  siteSettings?.value,
                  'media_podcast',
                  `منبر ${platformName}`
                );
                return (
                  <h2
                    className="text-xl sm:text-3xl font-black text-white tracking-tight"
                    style={heading.style}
                  >
                    {heading.text}
                  </h2>
                );
              })()}
              <div className="flex items-center gap-1 mt-1.5">
                <span className="w-8 h-0.5 rounded-full bg-[#e5b842]" />
                <span className="w-3.5 h-0.5 rounded-full bg-blue-400" />
              </div>
            </div>
          </div>

          {activeHashtag && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-[#e5b842]/60 text-xs font-bold text-white">
              <Hash className="w-3.5 h-3.5 text-[#e5b842]" />
              <span>تصفية حسب الوسم: #{activeHashtag}</span>
              <button
                type="button"
                onClick={() => setActiveHashtag(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#e5b842] text-[#051a4c] text-[11px] font-black cursor-pointer hover:bg-amber-300 transition"
              >
                <span>إلغاء التصفية</span>
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* أشرطة حركية ديناميكية حسب إدارة أنواع المحتوى (CRUD & Visibility) */}
        {/* ------------------------------------------------------------- */}
        <div className="space-y-10 sm:space-y-14">
          {dynamicStrips.map(({ contentType: ct, meta, articles: stripArticles, includeVideoAds }) => {
            const StripIcon = resolveLucideIcon(meta.iconName);
            const isVideoStrip = ct.key === 'video' || ct.key === 'livestream';
            const stripPortalPath =
              ct.key === 'article'
                ? '/articles'
                : isVideoStrip
                  ? '/videos'
                  : ct.key === 'infographic'
                    ? '/infographics'
                    : null;
            return (
              <div key={ct.id || ct.key} className="space-y-4">
                <div className={`flex items-center justify-between pb-2 border-b ${meta.stripBorderClass}`}>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${meta.stripIconBoxClass}`}
                    >
                      <StripIcon className="w-3.5 h-3.5" />
                    </div>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      {ct.name}
                    </h3>
                  </div>

                  {stripPortalPath && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(stripPortalPath)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#e5b842] hover:text-amber-200 transition-colors cursor-pointer shrink-0"
                    >
                      <span>المزيد</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {showReelsSub && isVideoStrip && reelVideos.length > 0 && (
                  <div className="space-y-2.5" aria-label="شريط الفيديوهات القصيرة الريلز">
                    <div
                      className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory scroll-smooth"
                      style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                    >
                      {reelVideos.map((reel, idx) => {
                        const reelThumb = resolveReelThumbUrl(reel);
                        const isWatched = watchedReelIds.has(reel.id);
                        return (
                          <button
                            key={`reel-${reel.id}`}
                            type="button"
                            onClick={() => handleOpenReel(idx, reel.id)}
                            data-reel-card="true"
                            data-watched={isWatched ? 'true' : 'false'}
                            aria-label={`تشغيل الفيديو القصير: ${reel.title}`}
                            className={`group relative shrink-0 w-[136px] sm:w-[158px] aspect-[9/16] snap-start rounded-[16px] p-[2.5px] transition-all duration-300 cursor-pointer text-right ${
                              isWatched
                                ? 'bg-white/20 hover:bg-white/35 opacity-90 hover:opacity-100 shadow-sm'
                                : 'bg-gradient-to-br from-sky-400 via-[#e5b842] to-[#0956e8] shadow-[0_0_16px_rgba(56,189,248,0.28)] hover:shadow-[0_0_22px_rgba(229,184,66,0.42)] hover:-translate-y-0.5'
                            }`}
                          >
                            <div className="relative w-full h-full rounded-[13.5px] overflow-hidden bg-[#04194a]">
                              {reelThumb ? (
                                <img
                                  src={reelThumb}
                                  alt={reel.title}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className={`w-full h-full object-cover object-center ${
                                    isYouTube4x3LetterboxThumb(reelThumb) ? 'scale-[1.35]' : ''
                                  } group-hover:scale-[1.03] transition-transform duration-500`}
                                  onLoad={(e) => {
                                    const imgEl = e.currentTarget;
                                    if (
                                      imgEl.naturalWidth === 120 &&
                                      imgEl.naturalHeight === 90 &&
                                      /img\.youtube\.com|i\.ytimg\.com/i.test(imgEl.src)
                                    ) {
                                      const fb = resolveReelThumbFallbackUrl(imgEl.src, reel.media_url);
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
                                    const fb = resolveReelThumbFallbackUrl(imgEl.src, reel.media_url);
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
                                <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#06328a] to-[#04194a]" />
                              )}

                              {reel.reel_duration && (
                                <span className="absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-[10px] font-mono font-bold text-white tabular-nums">
                                  {reel.reel_duration}
                                </span>
                              )}

                              <div
                                aria-hidden="true"
                                className="absolute inset-x-0 bottom-0 h-1/2 z-[2] bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none"
                              />

                              <div className="absolute inset-x-0 bottom-0 z-[3] p-3">
                                <h4 className="text-xs sm:text-[13px] font-extrabold text-white leading-snug line-clamp-2 drop-shadow">
                                  {reel.title}
                                </h4>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {((includeVideoAds && videoAds.length > 0) || stripArticles.length > 0) && (
                  <div
                    className="flex gap-4 sm:gap-5 overflow-x-auto pb-4 scrollbar-none snap-x snap-mandatory scroll-smooth"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                  >
                    {includeVideoAds && videoAds.map(renderVideoAdCard)}
                    {stripArticles.map(renderCard)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ReelsPlayerModal
        reels={reelVideos}
        initialIndex={reelPlayerIndex ?? 0}
        isOpen={reelPlayerIndex !== null}
        onClose={() => setReelPlayerIndex(null)}
        onMarkWatched={handleMarkReelWatched}
        onIncrementView={(id) => {
          void dbPhase2.incrementArticleViews(id);
        }}
        onOpenDetails={(art) => handleOpenArticle(art)}
        onOpenAuthor={(authorName) => {
          if (typeof window !== 'undefined' && authorName.trim()) {
            window.dispatchEvent(
              new CustomEvent('open_author_profile', {
                detail: { authorName: authorName.trim() },
              })
            );
          }
        }}
      />
    </section>
  );
};
