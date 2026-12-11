/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة المقالات والكتابات الفكرية المستقلة (/articles)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 */

import React, { useState, useMemo } from 'react';
import { BookOpen, Search, X, ArrowLeft, Eye, User } from 'lucide-react';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { AwarenessArticle } from '../../types/phase2';
import {
  estimateEditorialReadingMinutes,
  normalizePlainExcerpt,
  resolveArticleCoverImage,
} from '../../utils/editorialContent';
import { SocialShareButtons } from '../../components/SocialShareButtons';
import { SmartEditorialImage } from '../../components/SmartEditorialImage';
import { buildShortShareUrl } from '../../utils/shareLinks';
import { isPhotoReportArticle } from '../../utils/publicPortalsHelpers';

interface OpinionArticlesPageProps {
  onNavigate: (path: string) => void;
}

export const OpinionArticlesPage: React.FC<OpinionArticlesPageProps> = ({ onNavigate }) => {
  const { awarenessArticles, isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAuthor, setSelectedAuthor] = useState('all');
  const [query, setQuery] = useState('');

  const allArticles = useMemo(() => {
    return awarenessArticles
      .filter(
        (a) =>
          a &&
          a.is_published !== false &&
          a.is_visible !== false &&
          (a.type === 'article' || (!a.type && !isPhotoReportArticle(a))) &&
          !isPhotoReportArticle(a)
      )
      .sort(
        (a, b) =>
          (Date.parse(b.published_at || '') || 0) - (Date.parse(a.published_at || '') || 0)
      );
  }, [awarenessArticles]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of allArticles) {
      if (a.category?.trim()) set.add(a.category.trim());
    }
    return Array.from(set);
  }, [allArticles]);

  const authors = useMemo(() => {
    const set = new Set<string>();
    for (const a of allArticles) {
      const name = (a.author || a.author_name || '').trim();
      if (name) set.add(name);
    }
    return Array.from(set);
  }, [allArticles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allArticles.filter((art) => {
      if (selectedCategory !== 'all' && (art.category || '').trim() !== selectedCategory) {
        return false;
      }
      const authorName = (art.author || art.author_name || '').trim();
      if (selectedAuthor !== 'all' && authorName !== selectedAuthor) {
        return false;
      }
      if (q) {
        const hay = `${art.title} ${art.subtitle || ''} ${normalizePlainExcerpt(art.excerpt)} ${authorName} ${art.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allArticles, selectedCategory, selectedAuthor, query]);

  const leadArticle = useMemo(() => {
    if (query || selectedCategory !== 'all' || selectedAuthor !== 'all') return null;
    return filtered.find((a) => a.is_featured) || filtered[0] || null;
  }, [filtered, query, selectedAuthor, selectedCategory]);

  const remainingArticles = useMemo(() => {
    if (!leadArticle) return filtered;
    return filtered.filter((a) => a.id !== leadArticle.id);
  }, [filtered, leadArticle]);

  const openArticle = (article: AwarenessArticle) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('open_article_detail', { detail: { article } }));
    }
  };

  const openAuthor = (authorName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const clean = authorName.trim();
    if (!clean || typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('open_author_profile', { detail: { authorName: clean } })
    );
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  return (
    <main dir="rtl" className="min-h-[75vh] bg-[#f8fafc] text-slate-900">
      {/* Editorial Header */}
      <section className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#04194a] text-white py-8 sm:py-14 border-b border-blue-400/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
          <div className="space-y-2.5 max-w-2xl min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>منبر الكتابات والدراسات الفكرية والاجتماعية</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight sm:leading-snug break-words [text-wrap:balance]">
              مقالات الرأي والكتابات
            </h1>
            <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
              مقالات تحليلية وإصلاحية يكتبها باحثون ومفكرون حول العمل الاجتماعي والتنمية المستدامة والقيم المجتمعية.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-blue-100 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/15 shrink-0">
            <div>
              <span className="block text-[11px] text-blue-200/80">عدد المقالات</span>
              <strong className="text-xl sm:text-2xl font-black text-white tabular-nums">
                {allArticles.length.toLocaleString('ar-SA')}
              </strong>
            </div>
            <div className="h-8 w-px bg-white/15" aria-hidden="true" />
            <div>
              <span className="block text-[11px] text-blue-200/80">الكُتّاب المساهمون</span>
              <strong className="text-xl sm:text-2xl font-black text-[#e5b842] tabular-nums">
                {authors.length.toLocaleString('ar-SA')}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Controls Toolbar */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#0956e8] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-[#0956e8]'
              }`}
            >
              جميع المقالات
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#0956e8] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-[#0956e8]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            {authors.length > 0 && (
              <select
                value={selectedAuthor}
                onChange={(e) => setSelectedAuthor(e.target.value)}
                aria-label="تصفية حسب الكاتب"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-[#0956e8] cursor-pointer"
              >
                <option value="all">كل الكُتّاب</option>
                {authors.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            )}

            <div className="relative w-full sm:w-64">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث في العناوين أو الكُتّاب..."
                aria-label="بحث في المقالات"
                className="w-full pr-10 pl-9 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#0956e8]/25 focus:border-[#0956e8]"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3 pointer-events-none" />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Loading State */}
        {isSyncing && !hasCompletedInitialSync && allArticles.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden p-5 space-y-3">
                <div className="aspect-[5/4] rounded-xl skeleton-shimmer" />
                <div className="h-4 w-32 rounded-md skeleton-shimmer" />
                <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
                <div className="h-4 w-full rounded-md skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center space-y-3">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-black text-[#071433]">لا توجد مقالات مطابقة</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              لم يتم العثور على كتابات تطابق التصفية الحالية. يمكنك استكشاف كافة التصنيفات أو إعادة ضبط البحث.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Tier 1: Lead Editorial Story */}
            {leadArticle && (() => {
              const cover = resolveArticleCoverImage(leadArticle);
              const readTime = estimateEditorialReadingMinutes(leadArticle.content, leadArticle.excerpt);
              const excerpt = normalizePlainExcerpt(leadArticle.excerpt);
              const authorName = (leadArticle.author || leadArticle.author_name || '').trim();

              return (
                <article className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-xs hover:shadow-xl transition-shadow grid grid-cols-1 lg:grid-cols-12 items-center">
                  <SmartEditorialImage
                    src={cover}
                    alt={leadArticle.title}
                    mode="adaptive"
                    className="lg:col-span-5 w-full bg-[#041b4b]"
                    fallback={
                      <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#04194a] flex items-center justify-center p-8 text-center">
                        <BookOpen className="w-16 h-16 text-[#e5b842]/80" />
                      </div>
                    }
                  />

                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5 text-right">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-bold text-[#0956e8]">{leadArticle.category || 'مقال رأي'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{readTime.label}</span>
                        {leadArticle.published_at && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatDate(leadArticle.published_at)}</span>
                          </>
                        )}
                      </div>

                      <h2 className="text-2xl sm:text-3xl font-black text-[#071433] leading-snug [text-wrap:balance]">
                        <button
                          type="button"
                          onClick={() => openArticle(leadArticle)}
                          className="text-right hover:text-[#0956e8] transition-colors cursor-pointer"
                        >
                          {leadArticle.title}
                        </button>
                      </h2>

                      {excerpt && (
                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                          {excerpt}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                      {authorName ? (
                        <button
                          type="button"
                          onClick={(e) => openAuthor(authorName, e)}
                          className="inline-flex items-center gap-2.5 text-xs font-bold text-[#071433] hover:text-[#0956e8] transition-colors cursor-pointer"
                        >
                          {leadArticle.author_avatar ? (
                            <img
                              src={leadArticle.author_avatar}
                              alt={authorName}
                              className="w-8 h-8 rounded-full object-cover object-top border border-[#c59b27]/50"
                            />
                          ) : (
                            <span className="w-8 h-8 rounded-full bg-[#0956e8]/10 text-[#0956e8] flex items-center justify-center font-black">
                              {authorName.slice(0, 1)}
                            </span>
                          )}
                          <span>{authorName}</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex flex-wrap items-center gap-3">
                        {leadArticle.show_social_share !== false && (
                          <SocialShareButtons
                            title={leadArticle.title}
                            summary={excerpt}
                            url={buildShortShareUrl('media', leadArticle)}
                            imageUrl={cover || undefined}
                            categoryLabel={leadArticle.category || 'مقال رأي'}
                            size="xs"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => openArticle(leadArticle)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold cursor-pointer"
                        >
                          <span>قراءة المقال</span>
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })()}

            {/* Tier 2: Editorial Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {remainingArticles.map((art) => {
                const cover = resolveArticleCoverImage(art);
                const readTime = estimateEditorialReadingMinutes(art.content, art.excerpt);
                const excerpt = normalizePlainExcerpt(art.excerpt);
                const authorName = (art.author || art.author_name || '').trim();

                return (
                  <article
                    key={art.id}
                    className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => openArticle(art)}
                        className="block w-full overflow-hidden cursor-pointer"
                      >
                        <SmartEditorialImage
                          src={cover}
                          alt={art.title}
                          mode="responsive-grid"
                          className="w-full bg-[#041b4b]"
                          imgClassName="hover:scale-[1.03] transition-transform duration-700"
                          fallback={
                            <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#04194a] flex items-center justify-center p-6">
                              <BookOpen className="w-10 h-10 text-[#e5b842]/80" />
                            </div>
                          }
                        />
                      </button>

                      <div className="p-5 space-y-2.5 text-right">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-bold text-[#0956e8]">{art.category || 'كتابات'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{readTime.label}</span>
                        </div>

                        <h3 className="text-base font-black text-[#071433] leading-snug line-clamp-2">
                          <button
                            type="button"
                            onClick={() => openArticle(art)}
                            className="text-right hover:text-[#0956e8] transition-colors cursor-pointer"
                          >
                            {art.title}
                          </button>
                        </h3>

                        {excerpt && (
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                            {excerpt}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      {authorName ? (
                        <button
                          type="button"
                          onClick={(e) => openAuthor(authorName, e)}
                          className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-[#0956e8] truncate max-w-[170px] cursor-pointer"
                        >
                          <User className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                          <span className="truncate">{authorName}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400 tabular-nums">
                          <Eye className="w-3.5 h-3.5" />
                          <span>{(art.views_count || 0).toLocaleString('ar-SA')}</span>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => openArticle(art)}
                        className="inline-flex items-center gap-1 font-bold text-[#0956e8] hover:text-[#063fb0] cursor-pointer shrink-0"
                      >
                        <span>قراءة</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </main>
  );
};
