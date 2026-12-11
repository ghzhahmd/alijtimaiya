/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * شريط الحملات الاجتماعية الجارية المتحرك (Advanced Marquee Ticker)
 * يعرض ملخصات الحملات النشطة بنمط شريط إخباري متحرك سلس مع ميزة التوقف عند التحويم
 * ويتيح النقر للانتقال المباشر إلى التفاصيل الكاملة داخل بوابة المبادرات
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Flame,
  Sparkles,
  ArrowLeft,
  Play,
  Pause,
  Layers,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Campaign } from '../types/phase2';
import { dbPhase2 } from '../services/db_phase2';
import { getSupabaseClient } from '../services/supabase';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { filterPublicCampaigns } from '../utils/supabaseCacheValidators';

interface CampaignsMarqueeTickerProps {
  onNavigate?: (path: string) => void;
  className?: string;
}

export const CampaignsMarqueeTicker: React.FC<CampaignsMarqueeTickerProps> = ({
  onNavigate,
  className = '',
}) => {
  const { campaigns: allCampaigns } = usePhase2Data();
  const [supabaseCampaigns, setSupabaseCampaigns] = useState<Campaign[] | null>(null);
  const [isManualPaused, setIsManualPaused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // جلب فوري ومباشر من جدول campaigns في Supabase لضمان دقة وتطابق البيانات السحابية 100%
  useEffect(() => {
    let isMounted = true;
    const fetchDirectFromSupabase = async () => {
      const client = getSupabaseClient();
      if (!client) return;
      try {
        const { data, error } = await client
          .from('campaigns')
          .select(
            'id, title, slug, type, status, goal_statement, duration, target_amount, achieved_amount, donor_count, linked_project_id, cover_image, video_url, reports, created_at, updated_at, image_url, is_visible, deleted_at, start_date, end_date, show_social_share, short_code, share_id'
          )
          .eq('status', 'active')
          .eq('is_visible', true)
          .is('deleted_at', null)
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data) && isMounted) {
          setSupabaseCampaigns(data as Campaign[]);
        }
      } catch (err) {
        // Fallback to local synced cache seamlessly
        console.warn('تنبيه جلب الحملات من Supabase:', err);
      }
    };

    fetchDirectFromSupabase();
    return () => {
      isMounted = false;
    };
  }, []);

  // الحملات النشطة المعتمدة (تفضيل البيانات اللحظية المباشرة من Supabase ثم الكاش المحلي المتزامن)
  const activeCampaigns = useMemo(() => {
    if (supabaseCampaigns !== null) {
      return filterPublicCampaigns(supabaseCampaigns);
    }
    return filterPublicCampaigns(allCampaigns).filter(
      (c) => c.status === 'active' || c.status === 'completed'
    );
  }, [supabaseCampaigns, allCampaigns]);

  // الانتقال السلس إلى بطاقة الحملة الكاملة في "بوابة المبادرات والعمل التنموي"
  const handleSelectCampaign = (camp: Campaign) => {
    // تفعيل تبويب "الحملات الاجتماعية" في بوابة المبادرات تلقائياً
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('al_ijtimaiah_showcase_filter', {
          detail: { filter: 'campaigns', campaignId: camp.id },
        })
      );

      const showcaseEl = document.getElementById('showcase-section');
      if (showcaseEl) {
        showcaseEl.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }

    if (onNavigate) {
      onNavigate('/impact');
    }
  };

  // تكرار قائمة العناصر لضمان استمرارية الحركة الأفقية بدون أي فجوات على كافة مقاسات الشاشات
  const duplicatedItems = useMemo(() => {
    if (activeCampaigns.length === 0) return [];
    if (activeCampaigns.length === 1) {
      return [...activeCampaigns, ...activeCampaigns, ...activeCampaigns, ...activeCampaigns];
    }
    if (activeCampaigns.length === 2) {
      return [...activeCampaigns, ...activeCampaigns, ...activeCampaigns];
    }
    return [...activeCampaigns, ...activeCampaigns];
  }, [activeCampaigns]);

  if (activeCampaigns.length === 0) {
    return (
      <section
        id="campaigns-bar"
        className={`bg-white border-y border-slate-200/90 py-3 relative overflow-hidden ${className}`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <Flame className="w-4 h-4" />
            </div>
            <span>شريط الحملات الاجتماعية الجارية:</span>
            <span className="text-slate-500 font-normal">
              لا توجد حملات منشورة جارية حالياً، ترقبوا إطلاق الحملات الاجتماعية المعتمدة قريباً.
            </span>
          </div>
          <button
            onClick={() => {
              const el = document.getElementById('showcase-section');
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="text-xs font-bold text-blue-700 hover:text-blue-800 flex items-center gap-1 shrink-0"
          >
            <span>استعراض كافة البرامج</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      id="campaigns-bar"
      className={`bg-slate-50 border-y border-slate-200/80 py-2.5 sm:py-3 relative overflow-hidden group select-none ${className}`}
      aria-label="شريط الحملات الاجتماعية الجارية"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 sm:gap-4 relative">
          {/* الشارة الثابتة في اليمين (Fixed Badge / Live Pill) */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0956e8] border border-[#e5b842]/50 text-white shrink-0 shadow-2xs z-10">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#e5b842] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#e5b842]"></span>
            </span>
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e5b842] shrink-0" />
            <h2 className="text-xs sm:text-sm font-black tracking-tight whitespace-nowrap">
              الحملات الجارية
            </h2>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-[#e5b842] text-[#071433] tabular-nums shrink-0">
              {activeCampaigns.length}
            </span>
          </div>

          {/* مسار الشريط المتحرك مع التلاشي التدريجي على الجوانب (Marquee Viewport) */}
          <div
            ref={containerRef}
            className="relative flex-1 overflow-hidden py-1"
          >
            {/* قناع التلاشي الجانبي الأيمن والأيسر */}
            <div className="pointer-events-none absolute inset-y-0 right-0 w-8 sm:w-12 bg-gradient-to-l from-slate-50 via-slate-50/80 to-transparent z-10" />
            <div className="pointer-events-none absolute inset-y-0 left-0 w-8 sm:w-12 bg-gradient-to-r from-slate-50 via-slate-50/80 to-transparent z-10" />

            {/* الحاوية المتحركة بسلاسة مع التوقف عند التحويم أو عند الإيقاف اليدوي */}
            <div
              className={`animate-ticker-rtl items-center gap-4 sm:gap-6 ${
                isManualPaused ? '[animation-play-state:paused!important]' : ''
              }`}
            >
              {duplicatedItems.map((camp, idx) => {
                const { rate: percent, totalContributions: currentAchieved } =
                  dbPhase2.getCampaignProgress(camp);
                const achievedDisplay = currentAchieved;
                const displayImage =
                  camp.cover_image && camp.cover_image !== '/logo-reform.svg'
                    ? camp.cover_image
                    : camp.image_url && camp.image_url !== '/logo-reform.svg'
                    ? camp.image_url
                    : null;

                return (
                  <React.Fragment key={`${camp.id}-${idx}`}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectCampaign(camp)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectCampaign(camp);
                        }
                      }}
                      className="inline-flex items-center gap-2.5 sm:gap-3.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-amber-50/50 border border-slate-200/80 hover:border-[#c59b27]/60 transition-all cursor-pointer shrink-0 shadow-2xs group/item focus:outline-hidden focus:ring-2 focus:ring-[#c59b27]"
                      title={`انقر لاستعراض تفاصيل حملة: ${camp.title} داخل بوابة المبادرات`}
                    >
                      {/* صورة مصغرة للحملة أو أيقونة الشعلة */}
                      {displayImage ? (
                        <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                          <img
                            src={displayImage}
                            alt={camp.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        </div>
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                          <Flame className="w-4 h-4" />
                        </div>
                      )}

                      {/* عنوان الحملة ونبذة الهدف */}
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover/item:text-blue-700 transition-colors whitespace-nowrap">
                          {camp.title}
                        </span>
                        {camp.goal_statement && (
                          <>
                            <span className="text-slate-300 hidden md:inline">•</span>
                            <span className="text-xs text-slate-500 hidden md:inline line-clamp-1 max-w-[220px]">
                              {camp.goal_statement}
                            </span>
                          </>
                        )}
                      </div>

                      {/* مؤشر الإنجاز والهدف المالي */}
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs tabular-nums font-bold shrink-0">
                        <span className="text-slate-400 text-[10px]">الهدف:</span>
                        <span className="text-slate-800">
                          {camp.target_amount ? camp.target_amount.toLocaleString('ar-SA') : '0'} ر.س
                        </span>
                        <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[11px] font-bold">
                          {percent}%
                        </span>
                      </div>

                      {/* زر الإجراء السريع للانتقال */}
                      <div className="flex items-center gap-1 text-xs font-bold text-blue-700 group-hover/item:text-blue-800 bg-blue-50/80 px-2.5 py-1 rounded-lg shrink-0">
                        <span>عرض البطاقة</span>
                        <ArrowLeft className="w-3.5 h-3.5 group-hover/item:-translate-x-0.5 transition-transform" />
                      </div>
                    </div>

                    {/* فاصل جمالي بين الحملات */}
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 opacity-70" />
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* زر التحكم في إيقاف/تشغيل الحركة (Accessibility Controls) */}
          <div className="flex items-center gap-1.5 shrink-0 z-10">
            <button
              type="button"
              onClick={() => setIsManualPaused((prev) => !prev)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              title={isManualPaused ? 'تشغيل حركة الشريط' : 'إيقاف حركة الشريط مؤقتاً'}
              aria-label={isManualPaused ? 'تشغيل حركة الشريط' : 'إيقاف حركة الشريط مؤقتاً'}
            >
              {isManualPaused ? (
                <Play className="w-3.5 h-3.5 text-blue-700" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('showcase-section');
                if (el) {
                  window.dispatchEvent(
                    new CustomEvent('al_ijtimaiah_showcase_filter', {
                      detail: { filter: 'campaigns' },
                    })
                  );
                  el.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-blue-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="الانتقال إلى بطاقات الحملات الكاملة"
            >
              <Layers className="w-3.5 h-3.5 text-amber-500" />
              <span>البطاقات الكاملة</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
