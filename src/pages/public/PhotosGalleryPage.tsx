/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * معرض «صور الاجتماعية» المستقل (/photos)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Camera, Search, Maximize2, X } from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { collectSocialPhotosGallery } from '../../utils/publicPortalsHelpers';
import { PhotoLightboxModal } from '../../components/SocialPhotosSection';

interface PhotosGalleryPageProps {
  onNavigate: (path: string) => void;
}

export const PhotosGalleryPage: React.FC<PhotosGalleryPageProps> = ({ onNavigate }) => {
  const { awarenessArticles, events, isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [eventMedia, setEventMedia] = useState(() => dbPhase2.getEventMedia());
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const syncExtra = () => setEventMedia(dbPhase2.getEventMedia());
    window.addEventListener('al_ijtimaiah_p2_updated', syncExtra);
    return () => window.removeEventListener('al_ijtimaiah_p2_updated', syncExtra);
  }, []);

  const allPhotos = useMemo(
    () =>
      collectSocialPhotosGallery({
        articles: awarenessArticles,
        events,
        eventMedia,
      }).filter((item) => !failedIds[item.id]),
    [awarenessArticles, events, eventMedia, failedIds]
  );

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const item of allPhotos) {
      if (item.category) unique.add(item.category);
    }
    return Array.from(unique);
  }, [allPhotos]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPhotos.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (q) {
        const hay = `${item.title} ${item.caption || ''} ${item.category} ${item.photoCredit || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allPhotos, selectedCategory, searchQuery]);

  return (
    <main dir="rtl" className="min-h-[75vh] bg-slate-50 text-slate-900">
      {/* Archival Photography Header */}
      <section className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#04194a] text-white py-8 sm:py-14 border-b border-blue-400/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
          <div className="space-y-3 max-w-2xl min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
              <Camera className="w-4 h-4 shrink-0" />
              <span>أرشيف التوثيق البصري والعدسة الميدانية</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight sm:leading-snug break-words text-white [text-wrap:balance]">
              صور الاجتماعية
            </h1>
            <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
              توثيق بصري موثّق للفعاليات المجتمعية والتقارير الميدانية والمبادرات التنموية في مختلف المحافظات.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-blue-100/90 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/15 shrink-0">
            <div>
              <span className="block text-[11px] text-blue-200/80">إجمالي اللقطات</span>
              <strong className="text-xl sm:text-2xl font-black text-white tabular-nums">
                {allPhotos.length.toLocaleString('ar-SA')}
              </strong>
            </div>
            <div className="h-8 w-px bg-white/15" aria-hidden="true" />
            <div>
              <span className="block text-[11px] text-blue-200/80">التصنيفات</span>
              <strong className="text-xl sm:text-2xl font-black text-[#e5b842] tabular-nums">
                {categories.length.toLocaleString('ar-SA')}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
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
              جميع الصور ({allPhotos.length.toLocaleString('ar-SA')})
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

          <div className="relative w-full lg:w-72 shrink-0">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالعنوان أو المصور أو الموقع..."
              aria-label="بحث في معرض الصور"
              className="w-full pr-10 pl-9 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#0956e8]/25 focus:border-[#0956e8]"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Gallery Grid */}
        {isSyncing && !hasCompletedInitialSync && allPhotos.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3.5 w-24 rounded-md skeleton-shimmer" />
                  <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-[#0956e8] flex items-center justify-center mx-auto">
              <Camera className="w-6 h-6" />
            </div>
            <h2 className="text-base font-black text-[#071433]">لا توجد صور مطابقة للبحث</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              جرّب اختيار تصنيف آخر أو إزالة كلمات التصفية لعرض جميع الصور الموثقة في المنصة.
            </p>
            {(selectedCategory !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl bg-[#0956e8] text-white text-xs font-bold cursor-pointer"
              >
                إعادة ضبط الفلتر
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPhotos.map((photo, index) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                className="group bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 text-right flex flex-col cursor-pointer"
              >
                <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                  <img
                    src={photo.imageUrl}
                    alt={photo.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedIds((prev) => ({ ...prev, [photo.id]: true }))
                    }
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#04194a]/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  <span
                    aria-hidden="true"
                    className="absolute top-3 left-3 w-8 h-8 rounded-full bg-[#04194a]/80 text-white border border-white/25 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-bold text-[#0956e8]">{photo.category}</span>
                      {photo.photoCredit && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{photo.photoCredit}</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-sm sm:text-base font-black text-[#071433] line-clamp-2 group-hover:text-[#0956e8] transition-colors">
                      {photo.title}
                    </h2>
                  </div>
                  {photo.caption && (
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {photo.caption}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <PhotoLightboxModal
        photos={filteredPhotos}
        activeIndex={activeIndex}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
        onNavigate={onNavigate}
      />
    </main>
  );
};
