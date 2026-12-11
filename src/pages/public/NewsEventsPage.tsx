/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة الأخبار والفعاليات المستقلة (/news-events)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Newspaper,
  Calendar,
  MapPin,
  Clock,
  Search,
  X,
  ArrowLeft,
  ExternalLink,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Zap,
} from 'lucide-react';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { dbPhase2 } from '../../services/db_phase2';
import { dbService, resolvePlatformLogo } from '../../services/db';
import { buildNewsEventsFeed, UnifiedNewsEventEntry } from '../../utils/publicPortalsHelpers';
import { resolveTickerActionDestination, isLegacyDefaultAboutUrl } from '../../utils/newsTickerHelpers';
import { RichTextTokens } from '../../components/RichTextTokens';
import { SmartEditorialImage } from '../../components/SmartEditorialImage';

interface NewsEventsPageProps {
  onNavigate: (path: string) => void;
}

export const NewsEventsPage: React.FC<NewsEventsPageProps> = ({ onNavigate }) => {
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
  const [tab, setTab] = useState<'all' | 'news' | 'events'>('all');
  const [query, setQuery] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<UnifiedNewsEventEntry | null>(null);
  const [regOpen, setRegOpen] = useState(false);
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const handledItemQueryRef = useRef<string | null>(null);

  const settings = dbService.getSettings();
  const officialLogo = resolvePlatformLogo(settings?.value?.logo_url);

  const feed = useMemo(
    () =>
      buildNewsEventsFeed({
        newsItems: newsTickerItems,
        events,
        tab,
        query,
      }),
    [newsTickerItems, events, tab, query]
  );

  const leadUrgent = useMemo(
    () => feed.find((item) => item.kind === 'news' && item.isUrgent) || feed[0] || null,
    [feed]
  );

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const handleOpenEntry = (entry: UnifiedNewsEventEntry) => {
    setSelectedEntry(entry);
    setRegOpen(false);
    setRegSuccess(null);
    setRegError(null);
  };

  const handleCloseEntry = () => {
    setSelectedEntry(null);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('item')) {
        params.delete('item');
        const nextSearch = params.toString() ? `?${params.toString()}` : '';
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}${nextSearch}${window.location.hash}`
        );
      }
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromQuery = () => {
      const params = new URLSearchParams(window.location.search);
      const targetItemId = params.get('item')?.trim();
      if (!targetItemId) {
        handledItemQueryRef.current = null;
        return;
      }
      if (handledItemQueryRef.current === targetItemId) return;
      const allFeed = buildNewsEventsFeed({
        newsItems: newsTickerItems,
        events,
        tab: 'all',
      });
      const match = allFeed.find(
        (entry) =>
          entry.id === targetItemId ||
          entry.newsItem?.id === targetItemId ||
          entry.eventItem?.id === targetItemId ||
          entry.newsItem?.target_id === targetItemId
      );
      if (match) {
        handledItemQueryRef.current = targetItemId;
        handleOpenEntry(match);
      }
    };
    syncFromQuery();
    window.addEventListener('popstate', syncFromQuery);
    return () => window.removeEventListener('popstate', syncFromQuery);
  }, [newsTickerItems, events]);

  const selectedNewsDestination = useMemo(() => {
    if (!selectedEntry || selectedEntry.kind !== 'news' || !selectedEntry.newsItem) return null;
    const resolved = resolveTickerActionDestination(selectedEntry.newsItem, awarenessArticles, {
      campaigns,
      initiatives,
      projects,
    });
    if (resolved.kind === 'news-portal') return null;
    if (resolved.kind === 'navigate' && resolved.path.split('?')[0] === '/news-events') return null;
    return resolved;
  }, [selectedEntry, awarenessArticles, campaigns, initiatives, projects]);

  const handleNavigateAction = (entry: UnifiedNewsEventEntry) => {
    if (selectedNewsDestination) {
      handleCloseEntry();
      if (selectedNewsDestination.kind === 'article') {
        window.dispatchEvent(
          new CustomEvent('open_article_detail', { detail: { article: selectedNewsDestination.article } })
        );
        return;
      }
      if (selectedNewsDestination.kind === 'scroll') {
        const hashId = selectedNewsDestination.selector.replace(/^#/, '');
        onNavigate(`/#${hashId}`);
        return;
      }
      if (selectedNewsDestination.kind === 'navigate') {
        onNavigate(selectedNewsDestination.path);
        return;
      }
      if (selectedNewsDestination.kind === 'external') {
        window.location.href = selectedNewsDestination.url;
        return;
      }
    }

    const fallbackUrl = entry.actionUrl?.trim();
    if (!fallbackUrl || isLegacyDefaultAboutUrl(fallbackUrl)) return;
    handleCloseEntry();
    if (fallbackUrl.startsWith('#')) {
      onNavigate(`/${fallbackUrl}`);
      return;
    }
    if (fallbackUrl.startsWith('/')) {
      onNavigate(fallbackUrl);
      return;
    }
    window.location.href = fallbackUrl;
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

  return (
    <main dir="rtl" className="min-h-[75vh] bg-slate-50 text-slate-900">
      {/* Masthead */}
      <section className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#04194a] text-white py-8 sm:py-14 border-b border-blue-400/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
            <div className="space-y-2.5 max-w-2xl min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
                <Newspaper className="w-4 h-4 shrink-0" />
                <span>غرفة الأخبار والتحديثات والأنشطة الميدانية</span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight sm:leading-snug break-words [text-wrap:balance]">
                الأخبار والفعاليات
              </h1>
              <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
                متابعة فورية للبيانات العاجلة، الأخبار المؤسسية، والندوات والفعاليات القادمة مع إمكانية التسجيل المباشر.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-blue-100 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/15 shrink-0">
              <div>
                <span className="block text-[11px] text-blue-200/80">إجمالي العناصر</span>
                <strong className="text-xl sm:text-2xl font-black text-white tabular-nums">
                  {feed.length.toLocaleString('ar-SA')}
                </strong>
              </div>
            </div>
          </div>

          {/* Lead Story Feature */}
          {leadUrgent && !query && tab === 'all' && (
            <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5 sm:p-6 flex flex-col md:flex-row items-start gap-5">
              {leadUrgent.imageUrl && (
                <SmartEditorialImage
                  src={leadUrgent.imageUrl}
                  alt={leadUrgent.title}
                  mode="adaptive"
                  className="w-full md:w-80 lg:w-[340px] rounded-xl bg-[#04194a] shrink-0"
                />
              )}
              <div className="flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
                    {leadUrgent.isUrgent && <Zap className="w-3.5 h-3.5 text-rose-400" />}
                    <span>{leadUrgent.categoryLabel}</span>
                    {leadUrgent.dateIso && (
                      <>
                        <span aria-hidden="true" className="text-white/30">
                          ·
                        </span>
                        <span className="text-blue-100/85 tabular-nums">{formatDate(leadUrgent.dateIso)}</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white leading-snug">
                    {leadUrgent.title}
                  </h2>
                  {leadUrgent.summary && (
                    <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed line-clamp-2">
                      {leadUrgent.summary}
                    </p>
                  )}
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => handleOpenEntry(leadUrgent)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e5b842] hover:bg-amber-300 text-[#04194a] text-xs font-black transition-colors cursor-pointer"
                  >
                    <span>قراءة التفاصيل</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Tabs + Search + Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl w-full sm:w-fit">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'news', label: 'الأخبار والبيانات' },
              { id: 'events', label: 'الفعاليات والأنشطة' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as 'all' | 'news' | 'events')}
                className={`flex-1 sm:flex-none px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-colors text-center cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#0956e8] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث في الأخبار أو الفعاليات..."
              aria-label="بحث في الأخبار والفعاليات"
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

        {isSyncing && !hasCompletedInitialSync && feed.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden p-5 space-y-3">
                <div className="aspect-[5/4] rounded-xl skeleton-shimmer" />
                <div className="h-4 w-28 rounded-md skeleton-shimmer" />
                <div className="h-5 w-5/6 rounded-lg skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : feed.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center space-y-3">
            <Newspaper className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-black text-[#071433]">لا توجد أخبار أو فعاليات حالياً</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              لم يتم العثور على عناصر مطابقة لمعايير العرض الحالية.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {feed.map((entry) => (
              <article
                key={entry.id}
                className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  <SmartEditorialImage
                    src={entry.imageUrl}
                    alt={entry.title}
                    mode="responsive-grid"
                    className="w-full bg-[#06328a]"
                    imgClassName="transition-transform duration-700 hover:scale-[1.03]"
                    fallback={
                      <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#04194a] flex items-center justify-center p-6">
                        <img
                          src={officialLogo}
                          alt={entry.title}
                          className="w-20 h-20 object-contain opacity-90"
                        />
                      </div>
                    }
                  />

                  <div className="p-5 space-y-2.5 text-right">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className={`font-bold ${
                          entry.isUrgent ? 'text-rose-600' : 'text-[#0956e8]'
                        }`}
                      >
                        {entry.categoryLabel}
                      </span>
                      {entry.dateIso && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatDate(entry.dateIso)}</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base font-black text-[#071433] leading-snug line-clamp-2">
                      {entry.title}
                    </h3>

                    {entry.summary && (
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        <RichTextTokens text={entry.summary} onNavigate={onNavigate} variant="light" />
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate text-slate-500 flex items-center gap-2">
                    {entry.location && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                        <span className="truncate">{entry.location}</span>
                      </span>
                    )}
                    {!entry.location && entry.time && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#c59b27]" />
                        <span>{entry.time}</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenEntry(entry)}
                    className="inline-flex items-center gap-1 font-bold text-[#0956e8] hover:text-[#063fb0] cursor-pointer shrink-0"
                  >
                    <span>{entry.kind === 'event' ? 'التفاصيل والتسجيل' : 'اقرأ المزيد'}</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Detail & Event Registration Modal */}
      {selectedEntry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={selectedEntry.title}
            className="fixed inset-0 z-50 bg-[#04194a]/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={handleCloseEntry}
          >
            <div
              className="w-full max-w-xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col text-right"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 min-w-0">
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
                  onClick={handleCloseEntry}
                  aria-label="إغلاق النافذة"
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0"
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

                {selectedEntry.kind === 'news' && selectedNewsDestination && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => handleNavigateAction(selectedEntry)}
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
    </main>
  );
};
