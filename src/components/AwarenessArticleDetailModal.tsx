/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * نافذة تفاصيل المحتوى التوعوي والإعلامي (Modal & Deep-Link View)
 * التحديثات الدقيقة:
 * 1. تحليل ذكي لمحتوى المقال (al_editorial_v1 / blocks / النصوص المهربة) وعرضها كفقرات نظيفة ومنسقة
 * 2. تجاوب كامل مع كافة مقاسات الجوال (320px+) ومنع أي تمرير أو قص أفقي
 * 3. دعم عرض الإنفوجرافيك بالكامل دون قص مع إمكانية التكبير والمعاينة الدقيقة
 * 4. إزالة سطر "مشاركة هذه المادة عبر وسائل التواصل" والإبقاء على أزرار المشاركة وزر الإغلاق
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Calendar,
  Eye,
  Clock,
  Video,
  Mic,
  ZoomIn,
  ZoomOut,
  Image as ImageIcon,
  Camera,
  Hash,
  UserPlus,
  UserCheck,
  Briefcase,
  Newspaper,
  User,
  BookOpenText,
  Quote,
} from 'lucide-react';
import { AwarenessArticle } from '../types/phase2';
import { dbPhase2, extractYouTubeId, getVideoThumbnail } from '../services/db_phase2';
import { SocialShareButtons } from './SocialShareButtons';
import { buildShortShareUrl } from '../utils/shareLinks';
import {
  estimateEditorialReadingMinutes,
  normalizeEditorialHashtags,
  normalizePlainExcerpt,
  parseEditorialContent,
} from '../utils/editorialContent';
import { resolveYouTubeFallbackUrl, upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';
import { RichTextTokens } from './RichTextTokens';
import { isExplicitReelArticle } from '../utils/reelsHelpers';
import { InteractiveVideoPlayer } from './InteractiveVideoPlayer';

interface AwarenessArticleDetailModalProps {
  article: AwarenessArticle;
  onClose: () => void;
  platformName?: string;
}

export const AwarenessArticleDetailModal: React.FC<AwarenessArticleDetailModalProps> = ({
  article,
  onClose,
  platformName = 'الاجتماعية',
}) => {
  const [isInfographicZoomed, setIsInfographicZoomed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);
  const [isFollowingAuthor, setIsFollowingAuthor] = useState(() =>
    dbPhase2.isFollowingAuthor(article.author || article.author_name)
  );
  const [followersCount, setFollowersCount] = useState(() =>
    dbPhase2.getAuthorFollowersCount(article.author || article.author_name)
  );

  // رابط المشاركة المختصر المتسلسل النظيف (/media/[id])
  const shareTargetUrl = buildShortShareUrl('media', article);
  const rawArticleImg =
    getVideoThumbnail(article.media_url, article.image_url) || article.thumbnail_url || '';
  const resolvedOgImage = !rawArticleImg || rawArticleImg === '/logo-reform.svg'
    ? 'https://alijtimaiya.com/og-default.png'
    : rawArticleImg.startsWith('http://') || rawArticleImg.startsWith('https://')
      ? rawArticleImg
      : `https://alijtimaiya.com${rawArticleImg.startsWith('/') ? rawArticleImg : `/${rawArticleImg}`}`;

  const cleanExcerpt = useMemo(
    () => normalizePlainExcerpt(article.excerpt),
    [article.excerpt]
  );

  const parsedBlocks = useMemo(
    () => parseEditorialContent(article.content),
    [article.content]
  );

  const readingEstimate = useMemo(
    () => estimateEditorialReadingMinutes(article.content, article.excerpt),
    [article.content, article.excerpt]
  );

  useEffect(() => {
    setIsInfographicZoomed(false);
    setAvatarFailed(false);
    const name = article.author || article.author_name || '';
    setIsFollowingAuthor(dbPhase2.isFollowingAuthor(name));
    setFollowersCount(dbPhase2.getAuthorFollowersCount(name));
  }, [article.id, article.author, article.author_name]);

  useEffect(() => {
    const syncFollow = () => {
      const name = article.author || article.author_name || '';
      setIsFollowingAuthor(dbPhase2.isFollowingAuthor(name));
      setFollowersCount(dbPhase2.getAuthorFollowersCount(name));
    };
    window.addEventListener('author_follows_changed', syncFollow);
    return () => {
      window.removeEventListener('author_follows_changed', syncFollow);
    };
  }, [article.author, article.author_name]);

  // حقن وتحديث وسوم Open Graph و Twitter Tags ديناميكياً في رأس الصفحة (<head>) واستعادتها عند الإغلاق منعاً للتداخل
  useEffect(() => {
    if (typeof document !== 'undefined') {
      const originalTitle = document.title;
      document.title = `${article.title} | ${platformName}`;

      const snapshots: Array<{ el: HTMLMetaElement; existed: boolean; prevContent: string | null }> = [];

      const updateOrCreateMeta = (attr: string, key: string, content: string) => {
        if (!content) return;
        let meta = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
        const existed = Boolean(meta);
        const prevContent = meta ? meta.getAttribute('content') : null;
        if (!meta) {
          meta = document.createElement('meta');
          meta.setAttribute(attr, key);
          document.head.appendChild(meta);
        }
        snapshots.push({ el: meta, existed, prevContent });
        meta.setAttribute('content', content);
      };

      updateOrCreateMeta('property', 'og:title', `${article.title} | ${platformName}`);
      updateOrCreateMeta('property', 'og:description', cleanExcerpt || article.title);
      updateOrCreateMeta('property', 'og:image', resolvedOgImage);
      updateOrCreateMeta('property', 'og:url', shareTargetUrl);
      updateOrCreateMeta('property', 'og:type', 'article');
      updateOrCreateMeta('name', 'twitter:card', 'summary_large_image');
      updateOrCreateMeta('name', 'twitter:title', `${article.title} | ${platformName}`);
      updateOrCreateMeta('name', 'twitter:description', cleanExcerpt || article.title);
      updateOrCreateMeta('name', 'twitter:image', resolvedOgImage);
      updateOrCreateMeta('name', 'twitter:url', shareTargetUrl);

      const canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      const canonicalExisted = Boolean(canonicalEl);
      const prevCanonicalHref = canonicalEl ? canonicalEl.getAttribute('href') : null;
      let activeCanonical = canonicalEl;
      if (!activeCanonical) {
        activeCanonical = document.createElement('link');
        activeCanonical.setAttribute('rel', 'canonical');
        document.head.appendChild(activeCanonical);
      }
      activeCanonical.setAttribute('href', shareTargetUrl);

      return () => {
        document.title = originalTitle;
        for (const snap of snapshots) {
          if (!snap.existed) {
            snap.el.remove();
          } else if (snap.prevContent !== null) {
            snap.el.setAttribute('content', snap.prevContent);
          }
        }
        if (activeCanonical) {
          if (!canonicalExisted) {
            activeCanonical.remove();
          } else if (prevCanonicalHref !== null) {
            activeCanonical.setAttribute('href', prevCanonicalHref);
          }
        }
      };
    }
  }, [article, cleanExcerpt, platformName, shareTargetUrl, resolvedOgImage]);

  const displayAuthor = (article.author || article.author_name || '').trim();
  const hasAvatar = Boolean(article.author_avatar?.trim() && !avatarFailed);
  const articleHashtags = useMemo(
    () => normalizeEditorialHashtags(article.hashtags),
    [article.hashtags]
  );
  const cleanPhotoCredit = (article.photo_credit || '').trim();
  const cleanSourceName = (article.source_name || '').trim();
  const cleanAuthorRole = (article.author_role || '').trim();
  const infographicImage =
    article.type === 'infographic'
      ? article.image_url || article.media_url || article.thumbnail_url || ''
      : '';
  const resolvedCoverImage = article.image_url
    ? upgradeYouTubeThumbnailUrl(article.image_url)
    : '';

  const handleOpenAuthorProfile = () => {
    if (!displayAuthor || typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('open_author_profile', { detail: { authorName: displayAuthor } })
    );
  };

  const handleToggleFollow = async () => {
    if (!displayAuthor || isTogglingFollow) return;
    setIsTogglingFollow(true);
    try {
      const res = await dbPhase2.toggleAuthorFollow(displayAuthor);
      setIsFollowingAuthor(res.isFollowing);
      setFollowersCount(res.followersCount);
    } finally {
      setIsTogglingFollow(false);
    }
  };

  const handleTagClick = (tag: string) => {
    onClose();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('media_filter_hashtag', { detail: { tag } }));
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/75 backdrop-blur-md p-2 sm:p-6 text-right animate-fadeIn overflow-x-hidden"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl min-w-0 bg-gradient-to-b from-[#0742b5] via-[#06328a] to-[#05276b] border border-blue-400/35 rounded-2xl sm:rounded-4xl shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden flex flex-col justify-between">
        {/* Modal Header */}
        <div className="min-w-0 w-full max-w-full">
          <div className="sticky top-0 z-20 flex items-center justify-between gap-2 px-4 py-3.5 sm:p-6 bg-[#06328a]/95 backdrop-blur-md border-b border-blue-400/25 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-wrap">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#0956e8]/50 text-blue-100 border border-blue-300/40 max-w-full truncate">
                {article.category || 'توعية وإصلاح'}
              </span>
              <span className="text-xs text-blue-200 font-mono hidden sm:inline">
                منبر {platformName}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-2xl text-blue-200 hover:text-white hover:bg-white/15 transition cursor-pointer shrink-0"
              title="إغلاق النافذة"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-4 sm:p-8 space-y-6 sm:space-y-7 w-full max-w-full min-w-0 overflow-x-hidden">
            {/* Title, Subtitle & Editorial Metadata */}
            <div className="min-w-0 w-full max-w-full pb-4 border-b border-blue-300/20">
              {article.subtitle?.trim() && (
                <p className="text-xs sm:text-sm font-extrabold text-[#f5d060] tracking-wide mb-2">
                  {article.subtitle.trim()}
                </p>
              )}

              <h2 className="text-xl sm:text-3xl md:text-[2rem] font-black text-white leading-[1.48] sm:leading-[1.38] mb-3.5 break-words [overflow-wrap:anywhere] text-balance pt-0.5">
                {article.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-blue-100/90 min-w-0 tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-mono shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-[#f5d060]/90" />
                  <span>{new Date(article.published_at).toLocaleDateString('ar-SA')}</span>
                </span>

                <span className="text-blue-300/50" aria-hidden="true">•</span>
                <span className="inline-flex items-center gap-1.5 font-mono shrink-0">
                  <Eye className="w-3.5 h-3.5 text-sky-300" />
                  <span>{(article.views_count || 0).toLocaleString('ar-SA')} قراءة ومشاهدة</span>
                </span>

                <span className="text-blue-300/50" aria-hidden="true">•</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-200/95 shrink-0">
                  <Clock className="w-3.5 h-3.5 text-[#f5d060]" />
                  <span>{readingEstimate.label}</span>
                </span>

                {cleanSourceName && (
                  <>
                    <span className="text-blue-300/50" aria-hidden="true">•</span>
                    <span className="inline-flex items-center gap-1.5 text-amber-200 font-bold">
                      <Newspaper className="w-3.5 h-3.5 shrink-0" />
                      <span>{cleanSourceName}</span>
                    </span>
                  </>
                )}
              </div>

              {/* بطاقة الكاتب التفاعلية مع الصورة الدائرية والصفة وزر المتابعة */}
              {(displayAuthor || cleanAuthorRole) && (
                <div className="mt-3.5 p-3 rounded-2xl bg-[#083ca3]/85 border border-blue-400/35 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleOpenAuthorProfile}
                    disabled={!displayAuthor}
                    aria-label={displayAuthor ? `عرض ملف وإحصائيات الكاتب ${displayAuthor}` : undefined}
                    title={displayAuthor ? `عرض ملف وإحصائيات الكاتب ${displayAuthor}` : undefined}
                    className={`flex items-center gap-3 min-w-0 text-right rounded-xl px-2 py-1 -mx-2 -my-1 transition-colors ${
                      displayAuthor
                        ? 'cursor-pointer group hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e5b842]'
                        : 'cursor-default'
                    }`}
                  >
                    {hasAvatar ? (
                      <img
                        src={article.author_avatar}
                        alt={displayAuthor || 'الكاتب'}
                        className="w-11 h-11 rounded-full object-cover border-2 border-[#e5b842] shadow-md shrink-0"
                        onError={() => setAvatarFailed(true)}
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-white/15 border border-[#e5b842]/65 text-[#e5b842] font-black text-sm flex items-center justify-center shrink-0">
                        {displayAuthor ? displayAuthor.slice(0, 1) : <User className="w-5 h-5" />}
                      </div>
                    )}
                    <div className="min-w-0">
                      {displayAuthor && (
                        <strong className="block text-sm font-black text-white group-hover:text-[#e5b842] transition-colors truncate">
                          {displayAuthor}
                        </strong>
                      )}
                      {cleanAuthorRole && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-blue-200 mt-0.5">
                          <span className="inline-flex items-center gap-1 text-amber-200 font-bold">
                            <Briefcase className="w-3 h-3 shrink-0" />
                            <span>{cleanAuthorRole}</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </button>

                  {displayAuthor && (
                    <button
                      type="button"
                      disabled={isTogglingFollow}
                      onClick={handleToggleFollow}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer shrink-0 active:scale-95 disabled:opacity-60 ${
                        isFollowingAuthor
                          ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                          : 'bg-[#e5b842] hover:bg-amber-300 text-[#04194a]'
                      }`}
                    >
                      {isFollowingAuthor ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>متابَع ✓</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>متابعة</span>
                        </>
                      )}
                      <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px] tabular-nums">
                        {followersCount.toLocaleString('ar-SA')}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 1. مشغل الفيديو / الريلز (يوتيوب أو فيديو مباشر) */}
            {(article.type === 'video' || article.type === 'livestream') && (
              <div
                className={`rounded-2xl sm:rounded-3xl overflow-hidden border border-blue-400/35 bg-[#05276b] shadow-2xl ${
                  isExplicitReelArticle(article)
                    ? 'w-full max-w-[320px] mx-auto aspect-[9/16]'
                    : 'w-full max-w-full aspect-video'
                }`}
              >
                {article.media_url && extractYouTubeId(article.media_url) ? (
                  <iframe
                    className="w-full h-full"
                    src={`https://www.youtube.com/embed/${extractYouTubeId(article.media_url)}?autoplay=1&rel=0`}
                    title={article.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : article.media_url ? (
                  <InteractiveVideoPlayer
                    src={article.media_url}
                    poster={resolvedCoverImage || undefined}
                    title={article.title}
                    mediaUrlForFallback={article.media_url}
                    autoPlay
                    objectFit="cover"
                    className="w-full h-full"
                  />
                ) : resolvedCoverImage ? (
                  <img
                    src={resolvedCoverImage}
                    alt={article.title}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const imgEl = e.currentTarget;
                      const fb = resolveYouTubeFallbackUrl(imgEl.src);
                      if (fb && fb !== imgEl.src) imgEl.src = fb;
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-[#05276b] text-blue-100 gap-3">
                    <Video className="w-12 h-12 text-emerald-300" />
                    <span className="text-sm font-bold text-white">مقطع فيديو معتمد</span>
                  </div>
                )}
              </div>
            )}

            {/* 2. مشغل بودكاست صوتي */}
            {article.type === 'podcast' && (
              <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-[#05276b] border border-amber-400/40 space-y-4 w-full max-w-full">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#e5b842]">
                  <div className="flex items-center gap-2">
                    <Mic className="w-4 h-4 shrink-0" />
                    <span>مشغل بودكاست {platformName} المعتمد</span>
                  </div>
                  <span className="text-[10px] font-mono bg-amber-400/20 px-2 py-0.5 rounded-md">
                    صوت عالي الدقة HD
                  </span>
                </div>

                {article.media_url ? (
                  <audio controls autoPlay className="w-full mt-2" src={article.media_url}>
                    متصفحك لا يدعم مشغل الصوت المدمج.
                  </audio>
                ) : (
                  <p className="text-xs text-blue-100">التسجيل الصوتي متاح في الأرشيف المعتمد للمنصة.</p>
                )}
              </div>
            )}

            {/* 3. عارض الإنفوجرافيك الكامل بدون قصّ مع إمكانية التكبير */}
            {article.type === 'infographic' && (
              <div className="rounded-2xl sm:rounded-3xl border border-purple-400/35 bg-[#05276b] overflow-hidden w-full max-w-full">
                {infographicImage ? (
                  <>
                    <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-[#06328a]/95 border-b border-blue-400/25">
                      <button
                        type="button"
                        onClick={() => setIsInfographicZoomed((prev) => !prev)}
                        aria-label={isInfographicZoomed ? 'ملاءمة للشاشة' : 'تكبير وعرض بالحجم الكامل'}
                        title={isInfographicZoomed ? 'ملاءمة للشاشة' : 'تكبير وعرض بالحجم الكامل'}
                        className="inline-flex items-center justify-center p-2 rounded-xl text-xs font-bold bg-[#0956e8]/35 hover:bg-[#0956e8]/55 text-blue-100 border border-blue-300/35 transition cursor-pointer"
                      >
                        {isInfographicZoomed ? (
                          <ZoomOut className="w-4 h-4" />
                        ) : (
                          <ZoomIn className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <div
                      className={
                        isInfographicZoomed
                          ? 'w-full max-h-[75vh] overflow-auto p-2 bg-[#05276b]'
                          : 'w-full flex items-center justify-center p-2 sm:p-3 bg-[#05276b]'
                      }
                    >
                      <img
                        src={infographicImage}
                        alt={article.title}
                        onClick={() => setIsInfographicZoomed((prev) => !prev)}
                        title={isInfographicZoomed ? 'انقر للملاءمة مع الشاشة' : 'انقر للتكبير'}
                        className={
                          isInfographicZoomed
                            ? 'w-[180%] sm:w-[135%] max-w-none h-auto object-contain rounded-xl cursor-zoom-out mx-auto'
                            : 'w-full h-auto max-w-full object-contain rounded-xl cursor-zoom-in'
                        }
                      />
                    </div>
                  </>
                ) : (
                  <div className="py-12 flex flex-col items-center justify-center text-blue-200 gap-2">
                    <ImageIcon className="w-10 h-10 text-purple-300" />
                    <span className="text-xs font-bold">صورة الإنفوجرافيك غير متوفرة حالياً</span>
                  </div>
                )}
              </div>
            )}

            {/* 4. صورة المقال أو المحتوى الكتابي فقط */}
            {article.type !== 'video' &&
              article.type !== 'livestream' &&
              article.type !== 'podcast' &&
              article.type !== 'infographic' &&
              resolvedCoverImage && (
                <div className="rounded-2xl sm:rounded-3xl overflow-hidden border border-blue-400/35 bg-[#05276b] w-full max-w-full">
                  <img
                    src={resolvedCoverImage}
                    alt={article.title}
                    className="w-full max-h-[460px] object-cover"
                    onError={(e) => {
                      const imgEl = e.currentTarget;
                      const fb = resolveYouTubeFallbackUrl(imgEl.src);
                      if (fb && fb !== imgEl.src) imgEl.src = fb;
                    }}
                  />
                </div>
              )}

            {/* حقوق المصور أو مصدر الصورة (تظهر فقط عند تعبئتها) */}
            {cleanPhotoCredit && (
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-blue-200/90 px-1 -mt-2">
                <Camera className="w-3.5 h-3.5 text-[#e5b842] shrink-0" />
                <span>{cleanPhotoCredit}</span>
              </div>
            )}

            {/* Excerpt (المقدمة التحريرية) & Parsed Article Text (العناوين الفرعية والاقتباسات والمتن) */}
            {(cleanExcerpt || parsedBlocks.length > 0) && (
              <div className="space-y-6 w-full max-w-full min-w-0">
                {cleanExcerpt && (
                  <section
                    aria-label="موجز المقال"
                    className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-[#041c52]/90 via-[#073287]/80 to-[#06276c]/90 backdrop-blur-md border border-blue-300/25 shadow-xl pr-5 pl-4 py-4 sm:pr-7 sm:pl-6 sm:py-5"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-0 right-0 bottom-0 w-1.5 bg-gradient-to-b from-[#f5d060] via-[#e5b842] to-amber-500/65"
                    />
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#f5d060] mb-2.5">
                      <BookOpenText className="w-3.5 h-3.5 shrink-0" />
                      <span>موجز المقال</span>
                    </div>
                    <p className="text-[15.5px] sm:text-lg font-semibold text-white/95 leading-[1.9] sm:leading-[1.95] whitespace-pre-line break-words [overflow-wrap:anywhere]">
                      <RichTextTokens text={cleanExcerpt} variant="dark" />
                    </p>
                  </section>
                )}

                {parsedBlocks.length > 0 && (
                  <div className="space-y-5 pt-1 w-full max-w-full min-w-0">
                    {parsedBlocks.map((block, index) => {
                      const key = block.id || `block-${index}`;
                      if (block.kind === 'divider') {
                        return (
                          <div key={key} className="py-2 flex items-center justify-center gap-3" aria-hidden="true">
                            <span className="h-px flex-1 bg-gradient-to-l from-transparent via-blue-300/35 to-transparent" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#e5b842]/75" />
                            <span className="h-px flex-1 bg-gradient-to-l from-transparent via-blue-300/35 to-transparent" />
                          </div>
                        );
                      }
                      if (block.kind === 'heading') {
                        const headingSizeCls =
                          block.level === 1
                            ? 'text-lg sm:text-2xl'
                            : block.level === 3
                              ? 'text-[15.5px] sm:text-lg text-amber-100'
                              : 'text-base sm:text-xl';
                        return (
                          <h4
                            key={key}
                            className={`flex items-stretch gap-3 pt-4 pb-1 font-black text-white leading-relaxed break-words [overflow-wrap:anywhere] ${headingSizeCls}`}
                          >
                            <span
                              aria-hidden="true"
                              className="w-1 rounded-full bg-gradient-to-b from-[#f5d060] to-sky-400 shrink-0 my-1"
                            />
                            <span>
                              <RichTextTokens text={block.text} variant="dark" />
                            </span>
                          </h4>
                        );
                      }
                      if (block.kind === 'quote') {
                        return (
                          <blockquote
                            key={key}
                            className="relative overflow-hidden my-4 rounded-2xl bg-gradient-to-l from-[#0a2e78]/90 via-[#052159]/95 to-[#041845]/95 border border-amber-300/30 shadow-lg pr-5 pl-4 py-4 sm:pr-7 sm:pl-6 sm:py-5"
                          >
                            <span
                              aria-hidden="true"
                              className="absolute top-0 right-0 bottom-0 w-1.5 bg-gradient-to-b from-[#f5d060] via-[#e5b842] to-amber-600/70"
                            />
                            <Quote
                              aria-hidden="true"
                              className="absolute top-3 left-3 sm:top-4 sm:left-4 w-9 h-9 sm:w-12 sm:h-12 text-[#e5b842]/18 pointer-events-none"
                            />
                            <div className="relative z-10 text-[15.5px] sm:text-[17.5px] font-bold text-amber-50/95 leading-[1.95] whitespace-pre-line break-words [overflow-wrap:anywhere] pl-6 sm:pl-8">
                              <RichTextTokens text={block.text} variant="dark" />
                            </div>
                          </blockquote>
                        );
                      }
                      if (block.kind === 'list' && block.items && block.items.length > 0) {
                        return (
                          <ul
                            key={key}
                            className="space-y-2.5 pr-1 text-blue-50/95 leading-[1.9] break-words [overflow-wrap:anywhere] text-[15px] sm:text-[16.5px]"
                          >
                            {block.items.map((item, i) => (
                              <li key={`${key}-li-${i}`} className="flex items-start gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className="mt-3 w-1.5 h-1.5 rounded-full bg-[#f5d060] shrink-0"
                                />
                                <span>
                                  <RichTextTokens text={item} variant="dark" />
                                </span>
                              </li>
                            ))}
                          </ul>
                        );
                      }
                      return (
                        <p
                          key={key}
                          className="text-blue-50/95 leading-[1.95] whitespace-pre-line break-words [overflow-wrap:anywhere] text-[15px] sm:text-[16.5px] font-normal"
                        >
                          <RichTextTokens text={block.text} variant="dark" />
                        </p>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* الوسوم والكلمات المفتاحية (قابلة للنقر للتصفية الفورية) */}
            {articleHashtags.length > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-200">
                  <Hash className="w-3.5 h-3.5 text-[#e5b842]" />
                  <span>الوسوم:</span>
                </span>
                {articleHashtags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleTagClick(tag)}
                    className="px-3 py-1 rounded-xl bg-white/10 hover:bg-[#e5b842] text-blue-100 hover:text-[#04194a] text-xs font-bold border border-blue-300/30 transition cursor-pointer"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* شريط الأيقونات والتكامل مع وسائل التواصل الاجتماعي أسفل التفاصيل */}
        {/* ------------------------------------------------------------- */}
        <div className="p-4 sm:p-7 bg-[#05276b] border-t border-blue-400/25 space-y-4 w-full max-w-full min-w-0">
          {article.show_social_share !== false && (
            <div className="flex flex-wrap items-center justify-start sm:justify-end gap-3">
              <SocialShareButtons
                title={article.title}
                summary={cleanExcerpt || article.title}
                url={shareTargetUrl}
                imageUrl={article.image_url}
                categoryLabel={article.category || 'محتوى توعوي وإعلامي'}
                variant="dark"
                size="md"
                className="flex-wrap"
              />
            </div>
          )}

          {/* Close Bottom Button */}
          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold text-blue-100 hover:text-white bg-white/10 hover:bg-white/20 rounded-xl transition cursor-pointer"
            >
              إغلاق النافذة
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
