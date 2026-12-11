/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة المشاريع والمبادرات والحملات المستقلة (/projects, /initiatives, /campaigns)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 */

import React, { useState, useMemo, useEffect } from 'react';
import { Layers, FolderKanban, Lightbulb, HeartHandshake, Search, X, ArrowLeft, MapPin } from 'lucide-react';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { dbPhase2 } from '../../services/db_phase2';
import { dbService, resolvePlatformLogo } from '../../services/db';
import { buildUnifiedProjectsFeed } from '../../utils/publicPortalsHelpers';
import { SocialShareButtons } from '../../components/SocialShareButtons';
import { buildShortShareUrl } from '../../utils/shareLinks';
import { RichTextTokens } from '../../components/RichTextTokens';

interface ProjectsPortalPageProps {
  initialTab?: 'all' | 'projects' | 'initiatives' | 'campaigns';
  onNavigate: (path: string) => void;
}

export const ProjectsPortalPage: React.FC<ProjectsPortalPageProps> = ({
  initialTab = 'all',
  onNavigate,
}) => {
  const { projects, initiatives, campaigns, isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [tab, setTab] = useState<'all' | 'projects' | 'initiatives' | 'campaigns'>(initialTab);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const officialLogo = resolvePlatformLogo(dbService.getSettings()?.value?.logo_url);

  const items = useMemo(
    () =>
      buildUnifiedProjectsFeed({
        projects,
        initiatives,
        campaigns,
        tab,
        query,
      }),
    [projects, initiatives, campaigns, tab, query]
  );

  return (
    <main dir="rtl" className="min-h-[75vh] bg-slate-50 text-slate-900">
      {/* Masthead */}
      <section className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#04194a] text-white py-8 sm:py-14 border-b border-blue-400/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
          <div className="space-y-2.5 max-w-2xl min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
              <Layers className="w-4 h-4 shrink-0" />
              <span>دليل البرامج التنموية والمبادرات المجتمعية والحملات</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight sm:leading-snug break-words [text-wrap:balance]">
              المشاريع والمبادرات والحملات
            </h1>
            <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
              تصفّح كافة المشاريع التنموية، المبادرات الاجتماعية، والحملات النشطة مع متابعة نسب التمويل والإنجاز الموثقة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-blue-100 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/15 shrink-0">
            <div>
              <span className="block text-[11px] text-blue-200/80">النتائج المعروضة</span>
              <strong className="text-xl sm:text-2xl font-black text-white tabular-nums">
                {items.length.toLocaleString('ar-SA')}
              </strong>
            </div>
            <div className="h-8 w-px bg-white/15 hidden sm:block" aria-hidden="true" />
            <div>
              <button
                type="button"
                onClick={() => onNavigate('/impact')}
                className="px-4 py-2.5 rounded-xl bg-[#e5b842] hover:bg-amber-300 text-[#04194a] font-black text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                متابعة أثر التبرعات
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Toolbar & Catalog Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl w-full lg:w-fit">
            {[
              { id: 'all', label: 'الكل', icon: Layers },
              { id: 'campaigns', label: 'الحملات', icon: HeartHandshake },
              { id: 'projects', label: 'المشاريع التنموية', icon: FolderKanban },
              { id: 'initiatives', label: 'المبادرات', icon: Lightbulb },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as 'all' | 'projects' | 'initiatives' | 'campaigns')}
                  className={`px-3 sm:px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#0956e8] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن مشروع أو مبادرة أو حملة..."
              aria-label="بحث في المشاريع والمبادرات والحملات"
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

        {isSyncing && !hasCompletedInitialSync && items.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden p-5 space-y-3">
                <div className="aspect-[16/9] rounded-xl skeleton-shimmer" />
                <div className="h-4 w-28 rounded-md skeleton-shimmer" />
                <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center space-y-3">
            <Layers className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-black text-[#071433]">لا توجد عناصر متاحة حالياً</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              جرّب تغيير التصنيف أو مسح حقل البحث لعرض جميع البرامج التنموية النشطة.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((entry) => {
              const kindLabel =
                entry.kind === 'campaign'
                  ? 'حملة مجتمعية'
                  : entry.kind === 'project'
                    ? 'مشروع تنموي'
                    : 'مبادرة مجتمعية';

              const shareType = entry.kind === 'project' ? 'development' : entry.kind;

              let progressRate = 0;
              let locationText = '';
              if (entry.kind === 'campaign') {
                progressRate = dbPhase2.getCampaignProgress(entry.item).rate;
              } else if (entry.kind === 'project') {
                progressRate = dbPhase2.getProjectProgress(entry.item).rate;
                locationText = entry.item.location || '';
              } else {
                progressRate = dbPhase2.getInitiativeProgress(entry.item).rate;
                locationText = entry.item.location || '';
              }

              return (
                <article
                  key={`${entry.kind}-${entry.id}`}
                  className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onNavigate(entry.routePath)}
                      className="block w-full aspect-[16/9] bg-[#06328a] relative overflow-hidden cursor-pointer"
                    >
                      {entry.imageUrl ? (
                        <img
                          src={entry.imageUrl}
                          alt={entry.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-700"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#04194a] flex items-center justify-center p-6">
                          <img
                            src={officialLogo}
                            alt={entry.title}
                            className="w-20 h-20 object-contain opacity-90"
                          />
                        </div>
                      )}
                    </button>

                    <div className="p-5 space-y-3 text-right">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-bold text-[#0956e8]">{kindLabel}</span>
                        {locationText && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                            <span className="truncate">{locationText}</span>
                          </span>
                        )}
                      </div>

                      <h2 className="text-base font-black text-[#071433] leading-snug line-clamp-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(entry.routePath)}
                          className="hover:text-[#0956e8] transition-colors text-right cursor-pointer"
                        >
                          {entry.title}
                        </button>
                      </h2>

                      {entry.summary && (
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                          <RichTextTokens text={entry.summary} onNavigate={onNavigate} variant="light" />
                        </p>
                      )}

                      {/* Progress Bar */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 tabular-nums">
                          <span>نسبة الإنجاز والتغطية</span>
                          <span className="text-[#0956e8]">{progressRate.toLocaleString('ar-SA')}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-[#c59b27] to-[#0956e8] transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(0, progressRate))}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    {entry.item.show_social_share !== false ? (
                      <SocialShareButtons
                        title={entry.title}
                        summary={entry.summary}
                        url={buildShortShareUrl(shareType, entry.item)}
                        imageUrl={entry.imageUrl}
                        categoryLabel={kindLabel}
                        size="xs"
                      />
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => onNavigate(entry.routePath)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0956e8] hover:text-[#063fb0] cursor-pointer shrink-0"
                    >
                      <span>استعراض التفاصيل</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
};
