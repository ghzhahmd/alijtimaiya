/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة الإنفوجرافيك والبيانات المصورة (/infographics)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 * تصميم متحفي باستخدام object-contain لعدم قص أي نصوص أو تصاميم إحصائية
 */

import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, Search, X, ZoomIn, ZoomOut, Download } from 'lucide-react';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { AwarenessArticle } from '../../types/phase2';
import { normalizePlainExcerpt } from '../../utils/editorialContent';
import { SocialShareButtons } from '../../components/SocialShareButtons';
import { buildShortShareUrl } from '../../utils/shareLinks';
import { dbPhase2 } from '../../services/db_phase2';

interface InfographicsPageProps {
  onNavigate: (path: string) => void;
}

export const InfographicsPage: React.FC<InfographicsPageProps> = ({ onNavigate }) => {
  const { awarenessArticles, isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [activeInfo, setActiveInfo] = useState<AwarenessArticle | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const allInfographics = useMemo(() => {
    return awarenessArticles
      .filter(
        (a) =>
          a &&
          a.is_published !== false &&
          a.is_visible !== false &&
          a.type === 'infographic'
      )
      .sort(
        (a, b) =>
          (Date.parse(b.published_at || '') || 0) - (Date.parse(a.published_at || '') || 0)
      );
  }, [awarenessArticles]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of allInfographics) {
      if (item.category?.trim()) set.add(item.category.trim());
    }
    return Array.from(set);
  }, [allInfographics]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allInfographics.filter((item) => {
      if (selectedCategory !== 'all' && (item.category || '').trim() !== selectedCategory) return false;
      if (q) {
        const hay = `${item.title} ${item.category || ''} ${item.source_name || ''} ${normalizePlainExcerpt(item.excerpt)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allInfographics, selectedCategory, query]);

  useEffect(() => {
    if (!activeInfo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveInfo(null);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeInfo]);

  const resolveImage = (item: AwarenessArticle) =>
    (item.image_url || item.media_url || item.thumbnail_url || '').trim();

  const handleOpenInfo = (item: AwarenessArticle) => {
    setZoomed(false);
    setActiveInfo(item);
    try {
      void dbPhase2.incrementArticleViews(item.id);
    } catch {}
  };

  return (
    <main dir="rtl" className="min-h-[75vh] bg-slate-50 text-slate-900">
      {/* Masthead */}
      <section className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#04194a] text-white py-8 sm:py-14 border-b border-blue-400/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
          <div className="space-y-2.5 max-w-2xl min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>التوثيق الإحصائي والمعرفي المصوّر</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight sm:leading-snug break-words [text-wrap:balance]">
              معرض الإنفوجرافيك
            </h1>
            <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
              لوحات معرفية وبيانات مجتمعية مبسطة مصممة للعرض الكامل دون قص، مع إمكانية التكبير والمشاركة والتنزيل.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-blue-100/90 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/15 shrink-0">
            <div>
              <span className="block text-[11px] text-blue-200/80">إجمالي اللوحات</span>
              <strong className="text-xl sm:text-2xl font-black text-white tabular-nums">
                {allInfographics.length.toLocaleString('ar-SA')}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
        {/* Toolbar */}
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
              جميع اللوحات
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

          <div className="relative w-full sm:w-72 shrink-0">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث في الإنفوجرافيك..."
              aria-label="بحث في الإنفوجرافيك"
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

        {/* Uncropped object-contain Grid */}
        {isSyncing && !hasCompletedInitialSync && allInfographics.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden p-4 space-y-3">
                <div className="aspect-[4/3] rounded-xl skeleton-shimmer" />
                <div className="h-4 w-32 rounded-md skeleton-shimmer" />
                <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center space-y-3">
            <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-black text-[#071433]">لا توجد لوحات إنفوجرافيك متاحة</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              لم يتم العثور على لوحات إحصائية تطابق خيارات التصفية الحالية.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((item) => {
              const imgUrl = resolveImage(item);
              const excerpt = normalizePlainExcerpt(item.excerpt);
              return (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => handleOpenInfo(item)}
                      className="group relative w-full aspect-[4/3] bg-slate-100/80 p-3 border-b border-slate-100 flex items-center justify-center overflow-hidden cursor-pointer"
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-500"
                        />
                      ) : (
                        <ImageIcon className="w-12 h-12 text-slate-300" />
                      )}
                      <span
                        aria-hidden="true"
                        className="absolute top-3 left-3 w-8 h-8 rounded-full bg-[#04194a]/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </span>
                    </button>

                    <div className="p-5 space-y-2 text-right">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-bold text-[#0956e8]">{item.category || 'إنفوجرافيك'}</span>
                        {item.source_name && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{item.source_name}</span>
                          </>
                        )}
                      </div>
                      <h2 className="text-base font-black text-[#071433] leading-snug line-clamp-2">
                        <button
                          type="button"
                          onClick={() => handleOpenInfo(item)}
                          className="text-right hover:text-[#0956e8] transition-colors cursor-pointer"
                        >
                          {item.title}
                        </button>
                      </h2>
                      {excerpt && (
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                          {excerpt}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    {item.show_social_share !== false ? (
                      <SocialShareButtons
                        title={item.title}
                        summary={excerpt}
                        url={buildShortShareUrl('media', item)}
                        imageUrl={imgUrl || undefined}
                        categoryLabel="إنفوجرافيك"
                        size="xs"
                      />
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenInfo(item)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0956e8] hover:text-[#063fb0] cursor-pointer shrink-0"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>تكبير اللوحة</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Zoom Lightbox Modal */}
      {activeInfo &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={activeInfo.title}
            className="fixed inset-0 z-50 bg-[#04194a]/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 text-white"
            onClick={() => {
              setActiveInfo(null);
              setZoomed(false);
            }}
          >
            <div
              className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#e5b842]">
                  {activeInfo.category || 'إنفوجرافيك'}
                </span>
                <h2 className="text-sm sm:text-base font-black text-white truncate">
                  {activeInfo.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                >
                  {zoomed ? <ZoomOut className="w-4 h-4 text-[#e5b842]" /> : <ZoomIn className="w-4 h-4 text-[#e5b842]" />}
                  <span>{zoomed ? 'تصغير' : 'تكبير'}</span>
                </button>
                {resolveImage(activeInfo) && (
                  <a
                    href={resolveImage(activeInfo)}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-xs font-bold"
                  >
                    <Download className="w-4 h-4 text-[#e5b842]" />
                    <span className="hidden sm:inline">تنزيل</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveInfo(null);
                    setZoomed(false);
                  }}
                  aria-label="إغلاق عارض الإنفوجرافيك"
                  className="w-10 h-10 rounded-xl bg-white/15 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div
              className="flex-1 min-h-0 overflow-auto flex items-center justify-center py-4"
              onClick={(e) => e.stopPropagation()}
            >
              {resolveImage(activeInfo) && (
                <img
                  src={resolveImage(activeInfo)}
                  alt={activeInfo.title}
                  referrerPolicy="no-referrer"
                  onClick={() => setZoomed((z) => !z)}
                  className={`rounded-2xl shadow-2xl bg-white transition-transform duration-300 cursor-zoom-in ${
                    zoomed ? 'max-w-none w-[min(1200px,135vw)] cursor-zoom-out' : 'max-h-[75vh] max-w-full object-contain'
                  }`}
                />
              )}
            </div>

            {activeInfo.source_name && (
              <div
                className="max-w-4xl w-full mx-auto pt-3 border-t border-white/10 text-xs text-blue-100/85 text-center"
                onClick={(e) => e.stopPropagation()}
              >
                المصدر: {activeInfo.source_name}
              </div>
            )}
          </div>,
          document.body
        )}
    </main>
  );
};
