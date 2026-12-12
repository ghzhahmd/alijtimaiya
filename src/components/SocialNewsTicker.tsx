/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * شريط أخبار الاجتماعية المتقدم (Social News & Updates Ticker)
 * شريط إخباري متحرك فائق التجاوب (100% Mobile Responsive)
 * يعرض: الأخبار الرسمية، الحملات الجارية، المبادرات، المشاريع، صنّاع الأثر،
 * والمواد الإعلامية المفعّل ظهورها في شريط الأخبار العاجلة.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Newspaper,
  Radio,
  Bell,
  Globe,
  Zap,
  ShieldCheck,
  Flame,
  Lightbulb,
  FolderKanban,
  Award,
  Sparkles,
  X,
  ExternalLink,
  Calendar,
  Megaphone,
  FileText,
  Tag,
} from 'lucide-react';
import {
  NewsTickerItem,
  NewsTickerCategory,
  ContentTypeItem,
  NewsTickerSettings,
  TickerBrandIconName,
} from '../types/phase2';
import { Advertisement } from '../types/phase3';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { getSupabaseClient } from '../services/supabase';
import { dbPhase2 } from '../services/db_phase2';
import { adEngine, ADS_UPDATED_EVENT } from '../services/ad_engine';
import { CATEGORIES_UPDATED_EVENT, dbService } from '../services/db';
import { toTickerCategoriesFromUnified, UnifiedCategoryItem } from '../utils/unifiedCategories';
import { getSafeAdTargetHref } from './AdBanner';
import { filterPublicNewsTicker } from '../utils/supabaseCacheValidators';
import { RichTextTokens } from './RichTextTokens';
import { buildTickerArticlesEntries, TickerEnabledArticleEntry } from '../utils/authorAnalytics';
import { resolveYouTubeFallbackUrl, upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';
import {
  DEFAULT_BREAKING_TICKER_CONFIG,
  DEFAULT_SOCIAL_TICKER_BRAND,
  mergeAndLimitPublicTickerEntries,
  resolveEffectiveTickerCategory,
  resolveSocialTickerBrand,
  resolveTickerActionDestination,
  resolveTickerCategoryStyle,
  shouldShowTickerCategoryBadge,
} from '../utils/newsTickerHelpers';

const BRAND_ICON_COMPONENTS: Record<TickerBrandIconName, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Newspaper,
  Radio,
  Megaphone,
  Bell,
  Globe,
  Sparkles,
  Zap,
  ShieldCheck,
  Flame,
};

interface SocialNewsTickerProps {
  onNavigate?: (path: string) => void;
  className?: string;
}

export const SocialNewsTicker: React.FC<SocialNewsTickerProps> = ({ onNavigate, className = '' }) => {
  const { newsTickerItems: hookItems, newsTickerSettings, awarenessArticles } = usePhase2Data();
  const [contentTypes, setContentTypes] = useState<ContentTypeItem[]>(() => dbPhase2.getContentTypes());
  const [unifiedCategories, setUnifiedCategories] = useState<UnifiedCategoryItem[]>(() =>
    dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true })
  );
  const [remoteItems, setRemoteItems] = useState<NewsTickerItem[] | null>(null);
  const [remoteSettings, setRemoteSettings] = useState<NewsTickerSettings | null>(null);
  const [tickerAds, setTickerAds] = useState<Advertisement[]>(() => {
    const settings = dbService.getSettings();
    return settings?.value?.show_ads_banner !== false ? adEngine.getActiveAdsByPlacement('ticker') : [];
  });
  const [isPaused, setIsPaused] = useState(false);
  const [selectedNewsModal, setSelectedNewsModal] = useState<NewsTickerItem | null>(null);
  const tickerTrackRef = useRef<HTMLDivElement>(null);
  const recordedImpressionsRef = useRef<Set<string>>(new Set());

  const effectiveSettings = useMemo<NewsTickerSettings>(() => {
    const base = newsTickerSettings || dbPhase2.getNewsTickerSettings();
    if (!remoteSettings) return base;
    const baseUpdated = base.updated_at ? Date.parse(base.updated_at) || 0 : 0;
    const remoteUpdated = remoteSettings.updated_at ? Date.parse(remoteSettings.updated_at) || 0 : 0;
    const primary = baseUpdated >= remoteUpdated && baseUpdated > 0 ? base : remoteSettings;
    const secondary = primary === base ? remoteSettings : base;

    return {
      ...secondary,
      ...primary,
      ticker_brand: {
        ...DEFAULT_SOCIAL_TICKER_BRAND,
        ...(secondary.ticker_brand || {}),
        ...(primary.ticker_brand || {}),
      },
      breaking_ticker: {
        ...DEFAULT_BREAKING_TICKER_CONFIG,
        ...(secondary.breaking_ticker || {}),
        ...(primary.breaking_ticker || {}),
        item_expires_at: {
          ...(secondary.breaking_ticker?.item_expires_at || {}),
          ...(primary.breaking_ticker?.item_expires_at || {}),
        },
      },
    };
  }, [newsTickerSettings, remoteSettings]);

  const tickerBrand = useMemo(
    () => resolveSocialTickerBrand(effectiveSettings),
    [effectiveSettings]
  );
  const BrandIcon = BRAND_ICON_COMPONENTS[tickerBrand.icon] || Newspaper;

  useEffect(() => {
    const refreshTickerAds = () => {
      const settings = dbService.getSettings();
      const allowed = settings?.value?.show_ads_banner !== false;
      setTickerAds(allowed ? adEngine.getActiveAdsByPlacement('ticker') : []);
    };
    const refreshContentTypes = () => {
      setContentTypes(dbPhase2.getContentTypes());
    };
    const refreshCategories = () => {
      setUnifiedCategories(dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true }));
    };
    refreshTickerAds();
    window.addEventListener(ADS_UPDATED_EVENT, refreshTickerAds);
    window.addEventListener('al_ijtimaiah_settings_updated', refreshTickerAds);
    window.addEventListener('content_types_changed', refreshContentTypes);
    window.addEventListener(CATEGORIES_UPDATED_EVENT, refreshCategories);
    window.addEventListener('storage', refreshCategories);
    return () => {
      window.removeEventListener(ADS_UPDATED_EVENT, refreshTickerAds);
      window.removeEventListener('al_ijtimaiah_settings_updated', refreshTickerAds);
      window.removeEventListener('content_types_changed', refreshContentTypes);
      window.removeEventListener(CATEGORIES_UPDATED_EVENT, refreshCategories);
      window.removeEventListener('storage', refreshCategories);
    };
  }, []);

  useEffect(() => {
    tickerAds.forEach((ad) => {
      if (!recordedImpressionsRef.current.has(ad.id)) {
        recordedImpressionsRef.current.add(ad.id);
        adEngine.recordImpression(ad.id);
      }
    });
  }, [tickerAds]);

  // 1. مزامنة مباشرة من Supabase للأخبار والإعدادات مع دمج الكاش المحلي
  useEffect(() => {
    let isMounted = true;
    const fetchRemoteTicker = async () => {
      const client = getSupabaseClient();
      if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

      try {
        const [{ data, error }, { data: cfgRow }] = await Promise.all([
          client
            .from('news_ticker')
            .select('*')
            .eq('is_visible', true)
            .eq('is_active', true)
            .order('created_at', { ascending: false }),
          client
            .from('site_settings')
            .select('key, value')
            .eq('key', 'news_ticker_settings')
            .maybeSingle(),
        ]);

        if (!error && Array.isArray(data) && isMounted) {
          setRemoteItems(data as NewsTickerItem[]);
        }
        if (cfgRow?.value && typeof cfgRow.value === 'object' && isMounted) {
          setRemoteSettings(cfgRow.value as NewsTickerSettings);
        }
      } catch {
        // الاعتماد السلس على الذاكرة المحلية
      }
    };

    fetchRemoteTicker();
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. تصفية العناصر الفعّالة بدقة: الأحدث نشراً أولاً مع فحص الصلاحية وتاريخ البدء والانتهاء
  const maxLimit = Number(effectiveSettings?.max_items || 0);

  const displayItems = useMemo(() => {
    const rawList = remoteItems !== null ? remoteItems : hookItems;
    const hydrated = (rawList || []).map((item) => ({
      ...item,
      category: resolveEffectiveTickerCategory(item, effectiveSettings),
      show_category:
        typeof item.show_category === 'boolean'
          ? item.show_category
          : typeof effectiveSettings?.item_show_category?.[item.id] === 'boolean'
            ? effectiveSettings.item_show_category[item.id]
            : true,
    }));
    const filtered = filterPublicNewsTicker(hydrated);
    return maxLimit > 0 ? filtered.slice(0, maxLimit) : filtered;
  }, [remoteItems, hookItems, effectiveSettings, maxLimit]);

  const articleTickerEntries = useMemo<TickerEnabledArticleEntry[]>(() => {
    return buildTickerArticlesEntries(awarenessArticles, displayItems, contentTypes);
  }, [awarenessArticles, displayItems, contentTypes]);

  type CombinedTickerEntry =
    | { kind: 'news'; item: NewsTickerItem }
    | { kind: 'article'; entry: TickerEnabledArticleEntry }
    | { kind: 'ad'; ad: Advertisement };

  const combinedEntries = useMemo<CombinedTickerEntry[]>(() => {
    const entries: CombinedTickerEntry[] = [];
    const orderedFeed = mergeAndLimitPublicTickerEntries(displayItems, articleTickerEntries, maxLimit);
    const baseFeed: CombinedTickerEntry[] = orderedFeed.map((e) =>
      e.kind === 'news' ? { kind: 'news', item: e.item } : { kind: 'article', entry: e.entry }
    );
    const adsList = tickerAds;

    if (baseFeed.length === 0) {
      return adsList.map((ad) => ({ kind: 'ad', ad }));
    }

    let adIndex = 0;
    baseFeed.forEach((feedEntry, idx) => {
      entries.push(feedEntry);
      if (adsList.length > 0 && ((idx + 1) % 2 === 0 || (baseFeed.length === 1 && idx === 0))) {
        entries.push({ kind: 'ad', ad: adsList[adIndex % adsList.length] });
        adIndex++;
      }
    });

    while (adIndex < adsList.length) {
      entries.push({ kind: 'ad', ad: adsList[adIndex] });
      adIndex++;
    }

    return entries;
  }, [articleTickerEntries, displayItems, tickerAds, maxLimit]);

  // مضاعفة العناصر لضمان دوران انسيابي مستمر دون أي فجوات
  const duplicatedEntries = useMemo(() => {
    if (combinedEntries.length === 0) return [];
    return [...combinedEntries, ...combinedEntries, ...combinedEntries];
  }, [combinedEntries]);

  // 3. احتساب مدة الدورة الحركية (Animation Duration) بناءً على إعدادات السرعة
  const animationDurationSeconds = useMemo(() => {
    if (effectiveSettings?.speed === 'very_slow') return 90;
    if (effectiveSettings?.speed === 'slow') return 70;
    if (effectiveSettings?.speed === 'normal') return 50;
    if (effectiveSettings?.speed === 'fast') return 35;
    if (effectiveSettings?.speed === 'custom' && effectiveSettings.speed_seconds) {
      return Math.max(15, Math.min(180, effectiveSettings.speed_seconds));
    }
    return effectiveSettings?.speed_seconds || 65;
  }, [effectiveSettings?.speed, effectiveSettings?.speed_seconds]);

  const pauseOnHoverEnabled = effectiveSettings?.pause_on_hover !== false;

  const tickerUnifiedCategories = useMemo(
    () => toTickerCategoriesFromUnified(unifiedCategories),
    [unifiedCategories]
  );

  // فحص تعطيل الشريط من الإعدادات أو عدم وجود أي أخبار أو مواد مفعلة أو إعلانات نشطة
  if ((effectiveSettings && effectiveSettings.is_enabled === false) || combinedEntries.length === 0) {
    return null;
  }

  const getCategoryIcon = (cat: NewsTickerCategory) => {
    switch (cat) {
      case 'campaign':
        return Flame;
      case 'initiative':
        return Lightbulb;
      case 'project':
        return FolderKanban;
      case 'impact_maker':
        return Award;
      case 'news':
        return Newspaper;
      default:
        return Tag;
    }
  };

  const getCategoryMeta = (cat: NewsTickerCategory) => {
    const resolved = resolveTickerCategoryStyle(
      String(cat),
      effectiveSettings,
      tickerUnifiedCategories
    );
    return {
      icon: getCategoryIcon(cat),
      label: resolved.label,
      badgeBg: resolved.tickerBadge,
      dotColor: resolved.dotColor,
    };
  };

  const handleItemClick = (item: NewsTickerItem) => {
    const dest = resolveTickerActionDestination(item, awarenessArticles, {
      campaigns: dbPhase2.getCampaigns(),
      initiatives: dbPhase2.getInitiatives(),
      projects: dbPhase2.getProjects(),
    });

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
        return;
      }
    }

    if (dest.kind === 'navigate' && onNavigate) {
      onNavigate(dest.path);
      return;
    }

    setSelectedNewsModal(item);
  };

  const handleArticleEntryClick = (entry: TickerEnabledArticleEntry) => {
    if (typeof window !== 'undefined') {
      window.location.hash = `media-${entry.article.id}`;
      window.dispatchEvent(
        new CustomEvent('open_article_detail', {
          detail: { article: entry.article },
        })
      );
    }
  };

  return (
    <>
      <section
        id="social-news-ticker-section"
        aria-label="شريط أخبار الاجتماعية"
        className={`w-full bg-gradient-to-r from-[#04194a] via-[#07286d] to-[#04194a] text-white border-y border-white/10 shadow-inner relative overflow-hidden select-none py-1.5 sm:py-2.5 ${className}`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex items-center gap-2 sm:gap-3">
          {/* 1. بادج شريط الأخبار فائق التجاوب والمخصص إدارياً */}
          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2 bg-[#0956e8] hover:bg-[#1363f5] border border-[#e5b842]/45 rounded-lg px-2.5 sm:px-3 py-1 sm:py-1.5 transition shadow-xs">
            <BrandIcon
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: tickerBrand.text_color }}
            />
            <span
              className="text-[11px] sm:text-xs font-black tracking-wide whitespace-nowrap"
              style={{ color: tickerBrand.text_color }}
            >
              {tickerBrand.title === DEFAULT_SOCIAL_TICKER_BRAND.title ? (
                <>
                  <span className="hidden sm:inline">أخبار </span>
                  <span>الاجتماعية</span>
                </>
              ) : (
                tickerBrand.title
              )}
            </span>
          </div>

          {/* 2. منطقة التمرير المستمر للشريط */}
          <div
            className="flex-1 overflow-hidden relative group/ticker min-w-0"
            onMouseEnter={() => pauseOnHoverEnabled && setIsPaused(true)}
            onMouseLeave={() => pauseOnHoverEnabled && setIsPaused(false)}
            onTouchStart={() => pauseOnHoverEnabled && setIsPaused(true)}
            onTouchEnd={() => pauseOnHoverEnabled && setIsPaused(false)}
          >
            <div className="absolute left-0 top-0 bottom-0 w-4 sm:w-8 bg-gradient-to-r from-[#04194a] to-transparent z-10 pointer-events-none" />
            <div className="absolute right-0 top-0 bottom-0 w-4 sm:w-8 bg-gradient-to-l from-[#04194a] to-transparent z-10 pointer-events-none" />

            {duplicatedEntries.length === 0 ? (
              <div className="text-[11px] sm:text-xs text-blue-100 py-1 text-center">
                متابعة أحدث أخبار ومستجدات منصة الاجتماعية...
              </div>
            ) : (
              <div
                ref={tickerTrackRef}
                className="flex items-center gap-4 sm:gap-7 whitespace-nowrap animate-ticker-rtl cursor-pointer"
                style={{
                  animationDuration: `${animationDurationSeconds}s`,
                  animationPlayState: isPaused ? 'paused' : 'running',
                  width: 'max-content',
                }}
              >
                {duplicatedEntries.map((entry, idx) => {
                  if (entry.kind === 'ad') {
                    const ad = entry.ad;
                    const safeHref = getSafeAdTargetHref(ad.target_url);
                    const isInternal = Boolean(safeHref && (safeHref.startsWith('/') || safeHref.startsWith('#')));

                    const adInner = (
                      <>
                        <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-black px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg border bg-amber-500/20 text-amber-300 border-amber-400/50 ad-badge-glow">
                          <Megaphone className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                          <span>إعلان</span>
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-amber-100 group-hover/item:text-amber-300 transition-colors">
                          {ad.title}
                        </span>
                      </>
                    );

                    const handleAdClick = (e: React.MouseEvent) => {
                      adEngine.recordClick(ad.id);
                      if (isInternal && safeHref && onNavigate) {
                        e.preventDefault();
                        if (safeHref.startsWith('#')) {
                          document.getElementById(safeHref.slice(1))?.scrollIntoView({ behavior: 'smooth' });
                        } else {
                          onNavigate(safeHref);
                        }
                      }
                    };

                    if (safeHref) {
                      return (
                        <a
                          key={`ticker-ad-${ad.id}-${idx}`}
                          href={safeHref}
                          target={isInternal ? undefined : '_blank'}
                          rel={isInternal ? undefined : 'noopener noreferrer'}
                          onClick={handleAdClick}
                          className="inline-flex items-center gap-1.5 sm:gap-2.5 py-0.5 sm:py-1 px-1.5 sm:px-2.5 rounded-lg sm:rounded-xl hover:bg-white/10 transition group/item shrink-0"
                        >
                          {adInner}
                        </a>
                      );
                    }

                    return (
                      <div
                        key={`ticker-ad-${ad.id}-${idx}`}
                        onClick={() => adEngine.recordClick(ad.id)}
                        className="inline-flex items-center gap-1.5 sm:gap-2.5 py-0.5 sm:py-1 px-1.5 sm:px-2.5 rounded-lg sm:rounded-xl hover:bg-white/10 transition group/item shrink-0"
                      >
                        {adInner}
                      </div>
                    );
                  }

                  if (entry.kind === 'article') {
                    const artEntry = entry.entry;
                    const showArticleBadge = shouldShowTickerCategoryBadge(
                      {
                        id: artEntry.id,
                        show_category: effectiveSettings?.item_show_category?.[artEntry.id],
                      },
                      effectiveSettings
                    );
                    return (
                      <div
                        key={`ticker-art-${artEntry.id}-${idx}`}
                        onClick={() => handleArticleEntryClick(artEntry)}
                        title={`${artEntry.title} - انقر لقراءة التفاصيل`}
                        className="inline-flex items-center gap-1.5 sm:gap-2.5 py-0.5 sm:py-1 px-1.5 sm:px-2.5 rounded-lg sm:rounded-xl hover:bg-white/10 transition group/item shrink-0"
                      >
                        {showArticleBadge && (
                          <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg border bg-blue-500/15 text-blue-200 border-blue-400/40">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                            <FileText className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                            <span>{artEntry.badgeText}</span>
                          </span>
                        )}

                        {artEntry.imageUrl && (
                          <img
                            src={artEntry.imageUrl}
                            alt=""
                            className="w-4 h-4 sm:w-5 sm:h-5 rounded-md object-cover border border-white/20 shrink-0"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        )}

                        <span className="text-xs sm:text-sm font-bold text-slate-100 group-hover/item:text-amber-300 transition-colors">
                          {artEntry.title}
                        </span>

                        {artEntry.summary && (
                          <span className="hidden lg:inline text-xs text-blue-100/90 max-w-xs truncate border-r border-blue-400/40 pr-2 mr-1">
                            {artEntry.summary}
                          </span>
                        )}
                      </div>
                    );
                  }

                  const item = entry.item;
                  const effectiveCat = resolveEffectiveTickerCategory(item, effectiveSettings);
                  const meta = getCategoryMeta(effectiveCat);
                  const Icon = meta.icon;
                  const showItemBadge = shouldShowTickerCategoryBadge(item, effectiveSettings);
                  const hasImage = Boolean(item.image_url && item.image_url !== '/logo-reform.svg');

                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      onClick={() => handleItemClick(item)}
                      title={`${item.title} - انقر لعرض التفاصيل`}
                      className="inline-flex items-center gap-1.5 sm:gap-2.5 py-0.5 sm:py-1 px-1.5 sm:px-2.5 rounded-lg sm:rounded-xl hover:bg-white/10 transition group/item shrink-0"
                    >
                      {showItemBadge && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg border bg-white/10 ${meta.badgeBg}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                          <Icon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                          <span>{item.badge_text || meta.label}</span>
                        </span>
                      )}

                      {hasImage && (
                        <img
                          src={upgradeYouTubeThumbnailUrl(item.image_url)}
                          alt=""
                          className="w-4 h-4 sm:w-5 sm:h-5 rounded-md object-cover border border-white/20 shrink-0"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      )}

                      <span className="text-xs sm:text-sm font-bold text-slate-100 group-hover/item:text-amber-300 transition-colors">
                        {item.title}
                      </span>

                      {item.summary && (
                        <span className="hidden lg:inline text-xs text-blue-100/90 max-w-xs truncate border-r border-blue-400/40 pr-2 mr-1">
                          {item.summary}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. نافذة منبثقة مريحة لقراءة تفاصيل الخبر كاملاً */}
      {selectedNewsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/65 backdrop-blur-xs animate-fadeIn"
          onClick={() => setSelectedNewsModal(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 text-right animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            {selectedNewsModal.image_url && selectedNewsModal.image_url !== '/logo-reform.svg' && (
              <div className="w-full aspect-[16/9] bg-slate-100 overflow-hidden relative">
                <img
                  src={upgradeYouTubeThumbnailUrl(selectedNewsModal.image_url)}
                  alt={selectedNewsModal.title}
                  decoding="async"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const imgEl = e.target as HTMLImageElement;
                    const fb = resolveYouTubeFallbackUrl(imgEl.src);
                    if (fb && fb !== imgEl.src) imgEl.src = fb;
                  }}
                />
                <button
                  type="button"
                  onClick={() => setSelectedNewsModal(null)}
                  className="absolute top-3 left-3 p-1.5 sm:p-2 bg-[#06328a]/75 hover:bg-[#0956e8] text-white rounded-full transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold px-3 py-1 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>{selectedNewsModal.badge_text || 'خبر معتمد في المنصة'}</span>
                </span>
                {!(selectedNewsModal.image_url && selectedNewsModal.image_url !== '/logo-reform.svg') && (
                  <button
                    type="button"
                    onClick={() => setSelectedNewsModal(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              <h3 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                {selectedNewsModal.title}
              </h3>

              {selectedNewsModal.summary && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                  <RichTextTokens text={selectedNewsModal.summary} onNavigate={onNavigate} />
                </p>
              )}

              <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-400 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {selectedNewsModal.created_at
                      ? new Date(selectedNewsModal.created_at).toLocaleDateString('ar-SA')
                      : 'تحديث معتمد'}
                  </span>
                </div>
                {selectedNewsModal.end_date && (
                  <span className="text-amber-700 font-medium">
                    ساري حتى: {selectedNewsModal.end_date}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                {(() => {
                  const modalDest = resolveTickerActionDestination(selectedNewsModal, awarenessArticles, {
                    campaigns: dbPhase2.getCampaigns(),
                    initiatives: dbPhase2.getInitiatives(),
                    projects: dbPhase2.getProjects(),
                  });
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNewsModal(null);
                        if (modalDest.kind === 'article') {
                          window.location.hash = `media-${modalDest.article.id}`;
                          window.dispatchEvent(
                            new CustomEvent('open_article_detail', {
                              detail: { article: modalDest.article },
                            })
                          );
                        } else if (modalDest.kind === 'scroll') {
                          if (modalDest.filter) {
                            window.dispatchEvent(
                              new CustomEvent('al_ijtimaiah_showcase_filter', {
                                detail: { filter: modalDest.filter },
                              })
                            );
                          }
                          const el = document.querySelector(modalDest.selector);
                          if (el) {
                            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          } else if (onNavigate) {
                            onNavigate('/projects');
                          }
                        } else if (modalDest.kind === 'external') {
                          window.open(modalDest.url, '_blank', 'noopener,noreferrer');
                        } else if (onNavigate) {
                          onNavigate(modalDest.path);
                        }
                      }}
                      className="flex-1 py-2.5 px-4 bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-sm border border-[#c59b27]/35"
                    >
                      <span>الانتقال للتفاصيل</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#e5b842]" />
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setSelectedNewsModal(null)}
                  className="py-2.5 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
