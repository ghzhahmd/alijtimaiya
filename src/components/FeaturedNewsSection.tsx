/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * قسم بطاقة الخبر الرئيسية (Slider / Carousel) أسفل شريط أخبار الاجتماعية مباشرة
 * مرتبط لحظياً بالبيانات الحقيقية المنشورة مع الحفاظ الكامل على فتح التفاصيل والانتقال للمحتوى
 */

import React, { useEffect, useState } from 'react';
import { dbPhase2 } from '../services/db_phase2';
import { dbService } from '../services/db';
import { getSupabaseClient } from '../services/supabase';
import { AwarenessArticle, ContentTypeItem } from '../types/phase2';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { FeaturedNewsCarousel } from './FeaturedNewsCarousel';
import { buildFeaturedNewsSlides } from '../utils/featuredNewsSlider';

interface FeaturedNewsSectionProps {
  onNavigate?: (path: string) => void;
}

export const FeaturedNewsSection: React.FC<FeaturedNewsSectionProps> = ({ onNavigate }) => {
  const { isSyncing, hasCompletedInitialSync, newsTickerItems, newsTickerSettings } = usePhase2Data();
  const [articles, setArticles] = useState<AwarenessArticle[]>(() =>
    dbPhase2.getAwarenessArticles()
  );
  const [contentTypes, setContentTypes] = useState<ContentTypeItem[]>(() =>
    dbPhase2.getContentTypes()
  );
  const [siteSettings, setSiteSettings] = useState(() => dbService.getSettings());

  useEffect(() => {
    const syncLocalSnapshot = () => {
      setArticles(dbPhase2.getAwarenessArticles());
      setContentTypes(dbPhase2.getContentTypes());
    };

    const refreshData = async (shouldSyncCloud = true) => {
      syncLocalSnapshot();
      if (!shouldSyncCloud) return;

      try {
        await dbPhase2.syncAllFromSupabase();
        syncLocalSnapshot();
      } catch (err) {
        console.warn('تنبيه أثناء مزامنة الخبر الرئيسي:', err);
      }
    };

    refreshData(true);
    setSiteSettings(dbService.getSettings());

    const client = getSupabaseClient();
    const handleStorageOrChange = (evt?: Event) => {
      setSiteSettings(dbService.getSettings());
      if (evt?.type === 'content_types_changed' || evt?.type === 'awareness_articles_changed') {
        syncLocalSnapshot();
      } else {
        refreshData(false);
      }
    };

    window.addEventListener('awareness_articles_changed', handleStorageOrChange);
    window.addEventListener('content_types_changed', handleStorageOrChange);
    window.addEventListener('al_ijtimaiah_p2_updated', handleStorageOrChange);
    window.addEventListener('al_ijtimaiah_settings_updated', handleStorageOrChange);
    window.addEventListener('storage', handleStorageOrChange);

    let realtimeChannel: any = null;
    if (client && typeof (client as any).channel === 'function') {
      try {
        realtimeChannel = (client as any)
          .channel('featured-news-hero-live-sync')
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

  const platformName = siteSettings?.value?.name || 'الاجتماعية';

  const visibleArticles = articles.filter(
    (a) => a.is_published !== false && a.is_visible !== false
  );

  const featuredSlides = buildFeaturedNewsSlides({
    articles: visibleArticles,
    newsTickerItems,
    newsTickerSettings,
    contentTypes,
    maxSlides: 6,
  });

  const handleOpenArticle = (art: AwarenessArticle) => {
    if (typeof window !== 'undefined') {
      window.location.hash = `media-${art.id}`;
      window.dispatchEvent(new CustomEvent('open_article_detail', { detail: { article: art } }));
    }
  };

  if (siteSettings?.value?.show_featured_news_section === false) {
    return null;
  }

  if (featuredSlides.length === 0) {
    if (isSyncing && !hasCompletedInitialSync) {
      return (
        <section
          id="featured-news-section"
          aria-label="جاري تحميل بطاقة الخبر الرئيسية"
          className="py-4 sm:py-6 bg-[#faf9f6] border-b border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="w-full h-[380px] min-h-[360px] sm:h-[430px] lg:h-[480px] rounded-2xl sm:rounded-3xl border border-[#c59b27]/20 shadow-xl bg-[#04194a]/90 skeleton-shimmer-dark" />
          </div>
        </section>
      );
    }
    return null;
  }

  return (
    <section
      id="featured-news-section"
      aria-label="الخبر الرئيسي"
      className="py-4 sm:py-6 bg-[#faf9f6] border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <FeaturedNewsCarousel
          slides={featuredSlides}
          articles={articles}
          onOpenArticle={handleOpenArticle}
          onNavigate={onNavigate}
          platformName={platformName}
        />
      </div>
    </section>
  );
};
