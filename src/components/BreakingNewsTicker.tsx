/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * شريط الأخبار العاجلة والهامة المستقل (Broadcast Breaking News Ticker)
 * يظهر أعلى «شريط أخبار الاجتماعية» مباشرة بتصميم بث إخباري احترافي،
 * ويلتقط تلقائياً الأخبار المفعلة ضمن تصنيف «عاجل» أو «هام» مع مؤقت انتهاء صلاحية دقيق
 * وإخفاء تلقائي فوري للشريط بالكامل عند انتهاء صلاحية جميع الأخبار العاجلة/الهامة.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Radio, Zap, X, Calendar, ExternalLink } from 'lucide-react';
import { NewsTickerItem, NewsTickerSettings } from '../types/phase2';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { getSupabaseClient } from '../services/supabase';
import { dbPhase2 } from '../services/db_phase2';
import { CATEGORIES_UPDATED_EVENT, dbService } from '../services/db';
import type { UnifiedCategoryItem } from '../utils/unifiedCategories';
import { RichTextTokens } from './RichTextTokens';
import { resolveYouTubeFallbackUrl, upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';
import {
  ActiveBreakingNewsEntry,
  DEFAULT_BREAKING_TICKER_CONFIG,
  resolveBreakingTickerConfig,
  resolveBreakingTickerDurationSeconds,
  resolveEffectiveTickerCategory,
  resolveTickerActionDestination,
  selectActiveBreakingNewsItems,
} from '../utils/newsTickerHelpers';

interface BreakingNewsTickerProps {
  onNavigate?: (path: string) => void;
  className?: string;
}

export const BreakingNewsTicker: React.FC<BreakingNewsTickerProps> = ({
  onNavigate,
  className = '',
}) => {
  const { newsTickerItems: hookItems, newsTickerSettings, awarenessArticles } = usePhase2Data();
  const [remoteItems, setRemoteItems] = useState<NewsTickerItem[] | null>(null);
  const [remoteSettings, setRemoteSettings] = useState<NewsTickerSettings | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedModalEntry, setSelectedModalEntry] = useState<ActiveBreakingNewsEntry | null>(null);
  const [unifiedCategories, setUnifiedCategories] = useState<UnifiedCategoryItem[]>(() =>
    dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true })
  );
  const [siteSettings, setSiteSettings] = useState(() => dbService.getSettings());

  // مؤقت دوري كل 20 ثانية لفحص انتهاء الصلاحية وتحديث العدّ التنازلي وإخفاء الشريط فور انتهاء الصلاحية
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 20_000);
    const refreshCats = () => {
      setUnifiedCategories(dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true }));
    };
    const refreshSettings = () => {
      setSiteSettings(dbService.getSettings());
    };
    window.addEventListener(CATEGORIES_UPDATED_EVENT, refreshCats);
    window.addEventListener('al_ijtimaiah_settings_updated', refreshSettings);
    window.addEventListener('storage', refreshCats);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CATEGORIES_UPDATED_EVENT, refreshCats);
      window.removeEventListener('al_ijtimaiah_settings_updated', refreshSettings);
      window.removeEventListener('storage', refreshCats);
    };
  }, []);

  // مزامنة مباشرة من Supabase
  useEffect(() => {
    let isMounted = true;
    const fetchRemoteBreaking = async () => {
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

    fetchRemoteBreaking();
    return () => {
      isMounted = false;
    };
  }, []);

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

  const mergedItems = useMemo<NewsTickerItem[]>(() => {
    const map = new Map<string, NewsTickerItem>();
    for (const item of remoteItems || []) {
      if (item?.id) map.set(item.id, item);
    }
    for (const item of hookItems || []) {
      if (!item?.id) continue;
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
        continue;
      }
      const hookUpd = item.updated_at ? Date.parse(item.updated_at) || 0 : 0;
      const remoteUpd = existing.updated_at ? Date.parse(existing.updated_at) || 0 : 0;
      if (hookUpd >= remoteUpd) {
        map.set(item.id, { ...existing, ...item });
      }
    }
    return Array.from(map.values()).map((item) => ({
      ...item,
      category: resolveEffectiveTickerCategory(item, effectiveSettings),
    }));
  }, [remoteItems, hookItems, effectiveSettings]);

  const breakingConfig = useMemo(
    () => resolveBreakingTickerConfig(effectiveSettings),
    [effectiveSettings]
  );

  const activeEntries = useMemo(
    () => selectActiveBreakingNewsItems(mergedItems, effectiveSettings, nowMs, unifiedCategories),
    [mergedItems, effectiveSettings, nowMs, unifiedCategories]
  );

  // بناء دورتين متطابقتين تماماً لنصفين متماثلين (0% -> 50% RTL) دون أي فراغ أو قفزة بصرية
  const duplicatedEntries = useMemo(() => {
    if (activeEntries.length === 0) return [];
    const halfTrack =
      activeEntries.length === 1
        ? [...activeEntries, ...activeEntries, ...activeEntries]
        : activeEntries.length === 2
          ? [...activeEntries, ...activeEntries]
          : activeEntries;
    return [...halfTrack, ...halfTrack];
  }, [activeEntries]);

  const animationDurationSeconds = useMemo(
    () => resolveBreakingTickerDurationSeconds(breakingConfig),
    [breakingConfig]
  );

  // إخفاء الشريط بالكامل دون ترك أي مساحة فارغة عند انتهاء صلاحية كل الأخبار العاجلة/الهامة أو تعطيل الشريط
  if (
    siteSettings?.value?.show_breaking_ticker === false ||
    activeEntries.length === 0 ||
    duplicatedEntries.length === 0
  ) {
    return null;
  }

  const leadingEntry = activeEntries[0];
  const isLeadingUrgent = leadingEntry.kind === 'urgent';
  const leadingBadgeBg = isLeadingUrgent
    ? breakingConfig.urgent_bg_color
    : breakingConfig.important_bg_color;
  const leadingBadgeText = isLeadingUrgent
    ? breakingConfig.urgent_text_color
    : breakingConfig.important_text_color;
  const leadingBadgeLabel = isLeadingUrgent ? 'عاجل' : 'هام';

  const getKindBadgeStyles = (kind: ActiveBreakingNewsEntry['kind']) => {
    if (kind === 'urgent') {
      return {
        label: 'عاجل',
        bg: breakingConfig.urgent_bg_color,
        color: breakingConfig.urgent_text_color,
      };
    }
    return {
      label: 'هام',
      bg: breakingConfig.important_bg_color,
      color: breakingConfig.important_text_color,
    };
  };

  const handleEntryClick = (entry: ActiveBreakingNewsEntry) => {
    const { item } = entry;
    const dest = resolveTickerActionDestination(item, awarenessArticles, {
      campaigns: dbPhase2.getCampaigns(),
      initiatives: dbPhase2.getInitiatives(),
      projects: dbPhase2.getProjects(),
    });

    if (item.summary && item.summary.trim().length > 0) {
      setSelectedModalEntry(entry);
      return;
    }

    if (dest.kind === 'article') {
      window.location.hash = `media-${dest.article.id}`;
      window.dispatchEvent(new CustomEvent('open_article_detail', { detail: { article: dest.article } }));
      return;
    }

    if (dest.kind === 'scroll') {
      const target = document.querySelector(dest.selector);
      if (target && dest.selector !== '#showcase-section') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    if (dest.kind === 'navigate' && onNavigate) {
      onNavigate(dest.path);
      return;
    }

    setSelectedModalEntry(entry);
  };

  return (
    <>
      <section
        id="breaking-news-ticker-section"
        aria-label="شريط الأخبار العاجلة والهامة"
        dir="rtl"
        className={`w-full bg-white text-[#071433] border-b border-slate-200/90 relative overflow-hidden select-none shadow-2xs ${className}`}
        style={{
          borderTopColor: leadingBadgeBg,
          borderTopWidth: '2.5px',
        }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-1.5 sm:py-2 flex items-center gap-2.5 sm:gap-3.5">
          {/* شارة البث الثابتة على اليمين (عاجل / هام) بألوان الإدارة المباشرة */}
          <div
            className="shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg font-black text-[11px] sm:text-xs shadow-xs whitespace-nowrap transition-colors"
            style={{
              backgroundColor: leadingBadgeBg,
              color: leadingBadgeText,
            }}
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span
                className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                style={{ backgroundColor: leadingBadgeText }}
              />
              <span
                className="relative inline-flex rounded-full h-2 w-2"
                style={{ backgroundColor: leadingBadgeText }}
              />
            </span>
            {isLeadingUrgent ? (
              <Zap className="w-3.5 h-3.5 shrink-0 fill-current" />
            ) : (
              <Radio className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="tracking-wide">{leadingBadgeLabel}</span>
          </div>

          {/* مسار التمرير الإخباري عالي التباين */}
          <div
            className="flex-1 overflow-hidden relative group/ticker min-w-0"
            onMouseEnter={() => breakingConfig.pause_on_hover && setIsPaused(true)}
            onMouseLeave={() => breakingConfig.pause_on_hover && setIsPaused(false)}
            onTouchStart={() => breakingConfig.pause_on_hover && setIsPaused(true)}
            onTouchEnd={() => breakingConfig.pause_on_hover && setIsPaused(false)}
          >
            <div className="absolute left-0 top-0 bottom-0 w-5 sm:w-10 bg-gradient-to-r from-white to-transparent z-10 pointer-events-none" />
            <div className="absolute right-0 top-0 bottom-0 w-4 sm:w-8 bg-gradient-to-l from-white to-transparent z-10 pointer-events-none" />

            <div
              className="flex items-center gap-5 sm:gap-8 whitespace-nowrap animate-ticker-rtl"
              style={{
                animationDuration: `${animationDurationSeconds}s`,
                animationPlayState: isPaused ? 'paused' : 'running',
                width: 'max-content',
              }}
            >
              {duplicatedEntries.map((entry, idx) => {
                const { item, kind } = entry;
                const badgeStyle = getKindBadgeStyles(kind);
                const customLabel =
                  item.badge_text && item.badge_text.trim().length > 0
                    ? item.badge_text.trim()
                    : badgeStyle.label;

                return (
                  <button
                    key={`breaking-${item.id}-${idx}`}
                    type="button"
                    onClick={() => handleEntryClick(entry)}
                    title={`${item.title} - انقر لعرض التفاصيل`}
                    className="inline-flex items-center gap-2 sm:gap-2.5 py-0.5 px-2 rounded-lg hover:bg-slate-100/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition cursor-pointer shrink-0 group/item"
                  >
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-black leading-none shrink-0"
                      style={{
                        backgroundColor: badgeStyle.bg,
                        color: badgeStyle.color,
                      }}
                    >
                      <span>{customLabel}</span>
                    </span>

                    <span className="text-xs sm:text-sm font-black text-slate-950 group-hover/item:text-blue-800 transition-colors">
                      {item.title}
                    </span>

                    {item.summary && (
                      <span className="hidden lg:inline text-xs font-medium text-slate-600 max-w-sm truncate border-r border-slate-300 pr-2.5">
                        {item.summary}
                      </span>
                    )}

                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-slate-300 mr-2 shrink-0"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* نافذة تفاصيل الخبر العاجل / الهام */}
      {selectedModalEntry && (() => {
        const modalItem = selectedModalEntry.item;
        const badgeStyle = getKindBadgeStyles(selectedModalEntry.kind);
        const hasModalImage = Boolean(
          modalItem.image_url && modalItem.image_url !== '/logo-reform.svg'
        );

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/70 backdrop-blur-xs animate-fadeIn"
            onClick={() => setSelectedModalEntry(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 text-right animate-scaleUp"
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
            >
              {hasModalImage && (
                <div className="w-full aspect-[16/9] bg-slate-100 overflow-hidden relative">
                  <img
                    src={upgradeYouTubeThumbnailUrl(modalItem.image_url)}
                    alt={modalItem.title}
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
                    onClick={() => setSelectedModalEntry(null)}
                    aria-label="إغلاق"
                    className="absolute top-3 left-3 p-1.5 sm:p-2 bg-slate-900/75 hover:bg-slate-900 text-white rounded-full transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="text-xs font-black px-3 py-1 rounded-xl inline-flex items-center gap-1.5 shadow-xs"
                      style={{
                        backgroundColor: badgeStyle.bg,
                        color: badgeStyle.color,
                      }}
                    >
                      {selectedModalEntry.kind === 'urgent' ? (
                        <Zap className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Radio className="w-3.5 h-3.5" />
                      )}
                      <span>{modalItem.badge_text || badgeStyle.label}</span>
                    </span>
                  </div>

                  {!hasModalImage && (
                    <button
                      type="button"
                      onClick={() => setSelectedModalEntry(null)}
                      aria-label="إغلاق"
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>

                <h3 className="text-base sm:text-lg font-black text-slate-950 leading-snug">
                  {modalItem.title}
                </h3>

                {modalItem.summary && (
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80">
                    <RichTextTokens text={modalItem.summary} onNavigate={onNavigate} />
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {modalItem.created_at
                        ? new Date(modalItem.created_at).toLocaleString('ar-SA')
                        : 'تحديث عاجل'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  {(() => {
                    const modalDest = resolveTickerActionDestination(modalItem, awarenessArticles, {
                      campaigns: dbPhase2.getCampaigns(),
                      initiatives: dbPhase2.getInitiatives(),
                      projects: dbPhase2.getProjects(),
                    });
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedModalEntry(null);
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
                        className="flex-1 py-2.5 px-4 bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                      >
                        <span>الانتقال للتفاصيل</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setSelectedModalEntry(null)}
                    className="py-2.5 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};
