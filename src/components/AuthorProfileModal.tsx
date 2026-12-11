/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * نافذة ملف الكاتب وإحصائياته ومتابعته (Author Profile, Analytics & Tracking Modal)
 * تعرض أرقاماً وإحصائيات حقيقية 100% محسوبة من المواد المنشورة وسجلات المتابعة.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  UserCheck,
  UserPlus,
  BookOpen,
  Eye,
  TrendingUp,
  Users,
  Award,
  Calendar,
  ArrowLeft,
  FileText,
  ZoomIn,
} from 'lucide-react';
import { dbPhase2, getVideoThumbnail } from '../services/db_phase2';
import type { AwarenessArticle } from '../types/phase2';
import { computeAuthorStats } from '../utils/authorAnalytics';
import { resolveYouTubeFallbackUrl, upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';

interface AuthorProfileModalProps {
  authorName: string;
  onClose: () => void;
  platformName?: string;
}

export const AuthorProfileModal: React.FC<AuthorProfileModalProps> = ({
  authorName,
  onClose,
}) => {
  const [articles, setArticles] = useState<AwarenessArticle[]>(() =>
    dbPhase2.getPublicAwarenessArticles()
  );
  const [followState, setFollowState] = useState(() => dbPhase2.getAuthorFollowState());
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [isAvatarPreviewOpen, setIsAvatarPreviewOpen] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
    setIsAvatarPreviewOpen(false);
  }, [authorName]);

  useEffect(() => {
    if (!isAvatarPreviewOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setIsAvatarPreviewOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => {
      window.removeEventListener('keydown', handleEsc, true);
    };
  }, [isAvatarPreviewOpen]);

  useEffect(() => {
    const syncAll = () => {
      setArticles(dbPhase2.getPublicAwarenessArticles());
      setFollowState(dbPhase2.getAuthorFollowState());
    };
    window.addEventListener('awareness_articles_changed', syncAll);
    window.addEventListener('author_follows_changed', syncAll);
    window.addEventListener('al_ijtimaiah_p2_updated', syncAll);
    return () => {
      window.removeEventListener('awareness_articles_changed', syncAll);
      window.removeEventListener('author_follows_changed', syncAll);
      window.removeEventListener('al_ijtimaiah_p2_updated', syncAll);
    };
  }, []);

  const summary = useMemo(
    () =>
      computeAuthorStats(
        authorName,
        articles,
        followState.counts,
        new Set(followState.followingKeys)
      ),
    [authorName, articles, followState]
  );

  const handleToggleFollow = async () => {
    if (isTogglingFollow || !summary.authorName) return;
    setIsTogglingFollow(true);
    try {
      await dbPhase2.toggleAuthorFollow(summary.authorName);
      setFollowState(dbPhase2.getAuthorFollowState());
    } finally {
      setIsTogglingFollow(false);
    }
  };

  const handleOpenArticle = (article: AwarenessArticle) => {
    onClose();
    if (typeof window !== 'undefined') {
      window.location.hash = `media-${article.id}`;
      window.dispatchEvent(
        new CustomEvent('open_article_detail', { detail: { article } })
      );
    }
  };

  const showPortrait = Boolean(summary.authorAvatar && !avatarFailed);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`ملف الكاتب ${summary.authorName}`}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#04194a]/80 backdrop-blur-md p-3 sm:p-6 text-right animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto overflow-x-hidden flex flex-col">
        {/* Header Hero */}
        <div className="relative bg-gradient-to-br from-[#0b56e8] via-[#06328a] to-[#04194a] text-white p-5 sm:p-7">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق ملف الكاتب"
            className="absolute top-4 left-4 p-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pl-10">
            <div className="flex items-center gap-4 min-w-0">
              {showPortrait ? (
                <button
                  type="button"
                  onClick={() => setIsAvatarPreviewOpen(true)}
                  aria-label={`عرض صورة الكاتب ${summary.authorName} بالحجم الكامل`}
                  title="انقر لتكبير صورة الكاتب"
                  className="relative group rounded-full cursor-zoom-in shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e5b842]"
                >
                  <img
                    src={summary.authorAvatar}
                    alt={summary.authorName}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-3 border-[#e5b842] shadow-xl transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
                    onError={() => setAvatarFailed(true)}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -left-0.5 w-6 h-6 rounded-full bg-[#06328a] border border-[#e5b842] text-[#e5b842] flex items-center justify-center shadow-md transition-transform duration-200 group-hover:scale-110"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </span>
                </button>
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white/15 border-2 border-[#e5b842]/80 text-[#e5b842] font-black text-2xl sm:text-3xl flex items-center justify-center shadow-xl shrink-0">
                  {summary.authorName.slice(0, 1) || 'ك'}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <h2 className="text-lg sm:text-2xl font-black text-white leading-snug break-words">
                  {summary.authorName}
                </h2>
                {summary.authorRole && (
                  <p className="text-xs sm:text-sm font-bold text-blue-100/90">
                    {summary.authorRole}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={isTogglingFollow}
              onClick={handleToggleFollow}
              className={`shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition cursor-pointer shadow-lg active:scale-95 disabled:opacity-60 ${
                summary.isFollowing
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  : 'bg-[#e5b842] hover:bg-amber-300 text-[#04194a]'
              }`}
            >
              {summary.isFollowing ? (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>متابَع ✓</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>متابعة الكاتب</span>
                </>
              )}
              <span className="px-2 py-0.5 rounded-full bg-black/15 text-[11px] tabular-nums">
                {summary.followersCount.toLocaleString('ar-SA')}
              </span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 space-y-6">
          {/* 4 Live KPI Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center mx-auto">
                <BookOpen className="w-4 h-4" />
              </div>
              <span className="block text-[11px] font-bold text-slate-500">المواد المنشورة</span>
              <span className="block text-xl font-black text-slate-900 tabular-nums">
                {summary.publishedCount.toLocaleString('ar-SA')}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
              <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center mx-auto">
                <Eye className="w-4 h-4" />
              </div>
              <span className="block text-[11px] font-bold text-slate-500">إجمالي المشاهدات</span>
              <span className="block text-xl font-black text-blue-700 tabular-nums">
                {summary.totalViews.toLocaleString('ar-SA')}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <TrendingUp className="w-4 h-4" />
              </div>
              <span className="block text-[11px] font-bold text-slate-500">متوسط المشاهدات</span>
              <span className="block text-xl font-black text-emerald-700 tabular-nums">
                {summary.averageViews.toLocaleString('ar-SA')}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <Users className="w-4 h-4" />
              </div>
              <span className="block text-[11px] font-bold text-slate-500">المتابعون</span>
              <span className="block text-xl font-black text-amber-700 tabular-nums">
                {summary.followersCount.toLocaleString('ar-SA')}
              </span>
            </div>
          </div>

          {/* Highlighted Top Article */}
          {summary.topArticle && (
            <div
              onClick={() => handleOpenArticle(summary.topArticle!)}
              className="p-4 rounded-2xl bg-gradient-to-l from-amber-50 via-white to-blue-50/70 border border-amber-300/70 hover:border-blue-400 cursor-pointer transition shadow-xs flex items-center justify-between gap-3 group"
            >
              <div className="min-w-0 space-y-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-700">
                  <Award className="w-3.5 h-3.5" />
                  <span>المادة الأكثر قراءة ومشاهدة</span>
                </span>
                <h3 className="text-sm sm:text-base font-black text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-1">
                  {summary.topArticle.title}
                </h3>
                <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                  <span>{summary.topArticle.category || 'توعية وإصلاح'}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 font-bold text-blue-700">
                    <Eye className="w-3 h-3" />
                    {(summary.topArticle.views_count || 0).toLocaleString('ar-SA')} مشاهدة
                  </span>
                </div>
              </div>
              <ArrowLeft className="w-4 h-4 text-blue-700 shrink-0 group-hover:-translate-x-1 transition-transform" />
            </div>
          )}

          {/* Author's Published Materials List */}
          <div className="space-y-3">
            <h4 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-blue-700" />
              <span>أرشيف المواد المنشورة ({summary.articles.length})</span>
            </h4>

            {summary.articles.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-2xl border border-slate-200">
                لا توجد مواد منشورة مسجلة حالياً باسم هذا الكاتب.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.articles.map((art) => {
                  const thumb = upgradeYouTubeThumbnailUrl(
                    getVideoThumbnail(art.media_url, art.image_url) || art.thumbnail_url || ''
                  );
                  return (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => handleOpenArticle(art)}
                      className="w-full p-3 rounded-2xl border border-slate-200 hover:border-blue-400 bg-white hover:bg-blue-50/40 transition flex items-center justify-between gap-3 text-right cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={art.title}
                            className="w-16 h-11 rounded-xl object-cover bg-slate-100 shrink-0"
                            onError={(e) => {
                              const imgEl = e.currentTarget;
                              const fb = resolveYouTubeFallbackUrl(imgEl.src);
                              if (fb && fb !== imgEl.src) {
                                imgEl.src = fb;
                                return;
                              }
                              imgEl.style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="w-16 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                            <BookOpen className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h5 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-blue-700 line-clamp-1">
                            {art.title}
                          </h5>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            <span>{art.category || 'توعية وإصلاح'}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {new Date(art.published_at).toLocaleDateString('ar-SA')}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 text-blue-700 font-bold">
                              <Eye className="w-3 h-3" />
                              {(art.views_count || 0).toLocaleString('ar-SA')}
                            </span>
                          </div>
                        </div>
                      </div>
                      <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0 group-hover:-translate-x-1 transition-transform" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* عارض صورة الكاتب بالحجم الكامل (Full-Size Avatar Lightbox) */}
      {isAvatarPreviewOpen && showPortrait && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة صورة الكاتب ${summary.authorName}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#020d26]/90 backdrop-blur-md p-4 sm:p-8 animate-fadeIn"
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) {
              setIsAvatarPreviewOpen(false);
            }
          }}
        >
          <div
            className="relative max-w-2xl w-full flex flex-col items-center gap-4 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsAvatarPreviewOpen(false)}
              aria-label="إغلاق عرض الصورة"
              title="إغلاق (Esc)"
              className="self-end p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 transition cursor-pointer shadow-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-full flex items-center justify-center">
              <img
                src={summary.authorAvatar}
                alt={summary.authorName}
                className="max-w-full max-h-[72vh] w-auto h-auto object-contain rounded-2xl shadow-2xl border-2 border-[#e5b842]/75 bg-[#04194a]"
              />
            </div>

            <div className="text-center space-y-1 px-4">
              <h3 className="text-base sm:text-xl font-black text-white">
                {summary.authorName}
              </h3>
              {summary.authorRole && (
                <p className="text-xs sm:text-sm font-bold text-[#f5d060]">
                  {summary.authorRole}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
