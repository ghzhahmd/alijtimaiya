/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * تذييل الموقع (Footer) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Mail, Phone, MapPin, Globe, Eye, TrendingUp, Users, Activity, Sparkles } from 'lucide-react';
import { dbService, resolvePlatformLogo } from '../services/db';
import { getSupabaseClient } from '../services/supabase';
import { resolvePlatformContactInfo } from '../utils/platformContact';
import { FooterNavLinkItem, resolveDynamicFooterLinks } from '../utils/navigationSyncHelpers';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  onNavigate?: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const [settings, setSettings] = useState(() => dbService.getSettings());
  const [navRevision, setNavRevision] = useState(0);

  useEffect(() => {
    const handleSettingsUpdate = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (customEvt.detail) {
        setSettings(customEvt.detail);
      } else {
        setSettings(dbService.getSettings());
      }
    };
    const handleNavUpdate = () => {
      setNavRevision((n) => n + 1);
    };
    window.addEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
    window.addEventListener('al_ijtimaiah_menus_updated', handleNavUpdate);
    window.addEventListener('al_ijtimaiah_pages_updated', handleNavUpdate);
    window.addEventListener('al_ijtimaiah_db_updated', handleNavUpdate);
    return () => {
      window.removeEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
      window.removeEventListener('al_ijtimaiah_menus_updated', handleNavUpdate);
      window.removeEventListener('al_ijtimaiah_pages_updated', handleNavUpdate);
      window.removeEventListener('al_ijtimaiah_db_updated', handleNavUpdate);
    };
  }, []);

  const [metrics, setMetrics] = useState(() => dbService.getPlatformViewMetrics());
  const presenceCountRef = useRef<number>(1);

  useEffect(() => {
    let isMounted = true;
    let presenceChannel: any = null;
    const client = getSupabaseClient();
    const sessionId = dbService.getVisitorSessionId();

    try {
      if (client && typeof (client as any).channel === 'function') {
        presenceChannel = client.channel('platform-live-presence', {
          config: {
            presence: {
              key: sessionId,
            },
          },
        });

        presenceChannel.on('presence', { event: 'sync' }, () => {
          if (!isMounted || !presenceChannel) return;
          try {
            const state = presenceChannel.presenceState?.() || {};
            const activeCount = Math.max(1, Object.keys(state).length);
            presenceCountRef.current = activeCount;
            setMetrics((prev) => ({
              ...prev,
              liveVisitors: Math.max(1, activeCount, prev.liveVisitors),
            }));
          } catch {
            // Ignore malformed presence state
          }
        });

        presenceChannel.subscribe((status: string) => {
          if (status === 'SUBSCRIBED' && isMounted) {
            try {
              presenceChannel.track({
                online_at: new Date().toISOString(),
              });
            } catch {
              // Ignore track failure
            }
          }
        });
      }
    } catch {
      // Realtime presence fallback stays cleanly on session heartbeat
    }

    // تسجيل الزيارة مرة واحدة لكل جلسة/يوم وجلب المؤشرات الحقيقية من Supabase
    dbService.recordPlatformViewAsync(presenceCountRef.current).then((updated) => {
      if (isMounted) setMetrics(updated);
    });

    // إرسال نبضة بقاء دورية كل 45 ثانية لتحديث المتصلين الآن وتاريخ عدن
    const interval = setInterval(() => {
      dbService.heartbeatPlatformMetricsAsync(presenceCountRef.current).then((realMetrics) => {
        if (isMounted) setMetrics(realMetrics);
      });
    }, 45000);

    return () => {
      isMounted = false;
      clearInterval(interval);
      if (presenceChannel) {
        try {
          if (typeof presenceChannel.untrack === 'function') {
            void presenceChannel.untrack();
          }
          if (client && typeof (client as any).removeChannel === 'function') {
            void (client as any).removeChannel(presenceChannel);
          }
        } catch {
          // Ignore cleanup failure
        }
      }
    };
  }, []);

  const logoSrc = resolvePlatformLogo(settings.value.logo_url);
  const contactInfo = resolvePlatformContactInfo(settings.value);

  const DEFAULT_FOOTER_LINKS: ReadonlyArray<FooterNavLinkItem> = [
    { label: 'الرئيسية', path: '/' },
    { label: 'الأخبار والفعاليات', path: '/news-events' },
    { label: 'المشاريع والمبادرات', path: '/projects' },
    { label: 'مقالات الرأي', path: '/articles' },
    { label: 'الفيديوهات', path: '/videos' },
    { label: 'الإنفوجرافيك', path: '/infographics' },
    { label: 'صور الاجتماعية', path: '/photos' },
    { label: 'سوق الاجتماعية', path: '/market' },
    { label: 'الفرص التطوعية', path: '/volunteers' },
    { label: 'بوابة الشفافية', path: '/transparency' },
    { label: 'مركز الاستجابة', path: '/response' },
    { label: 'أثر تبرعك', path: '/impact' },
    { label: 'صنّاع الأثر', path: '/impact-makers' },
    { label: 'الخريطة الاجتماعية', path: '/map' },
    { label: 'عن المنصة', path: '/page/about' },
    { label: 'تواصل معنا', path: '/page/contact' },
    { label: 'سياسة الخصوصية', path: '/privacy-policy' },
  ];

  const footerQuickLinks = useMemo(() => {
    const footerMenu = dbService.getMenuByLocation('footer');
    const headerMenu = dbService.getMenuByLocation('header');
    const pages = dbService.getPages();
    return resolveDynamicFooterLinks(footerMenu, headerMenu, pages, DEFAULT_FOOTER_LINKS).filter(
      (link) =>
        !link.path.trim().toLowerCase().startsWith('/admin') &&
        link.label.trim() !== 'لوحة الإدارة'
    );
  }, [navRevision]);

  const handleFooterNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(path);
    }
  };

  return (
    <footer className="relative bg-gradient-to-b from-[#062468] via-[#04194a] to-[#031238] text-blue-100 border-t border-[#c59b27]/35 w-full overflow-x-hidden text-right">
      <div className="absolute inset-0 editorial-grid-bg opacity-55 pointer-events-none" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
          {/* Identity & Motto */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#0956e8] ring-1 ring-[#c59b27]/55 p-0.5 flex items-center justify-center shadow-lg">
                <img
                  src={logoSrc}
                  alt={settings.value.name || 'شعار الاجتماعية'}
                  decoding="async"
                  loading="lazy"
                  className="w-full h-full object-contain rounded-lg"
                  referrerPolicy="no-referrer"
                  onError={(e) => { (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png'; }}
                />
              </div>
              <span
                className="text-2xl font-black tracking-tight transition-colors"
                style={{
                  color:
                    settings.value.footer_name_color ||
                    (settings.value.site_name_color && settings.value.site_name_color !== '#0f172a'
                      ? settings.value.site_name_color
                      : '#ffffff'),
                  fontFamily: settings.value.site_name_font
                    ? `'${settings.value.site_name_font}', system-ui, sans-serif`
                    : undefined,
                }}
              >
                {settings.value.name || 'الاجتماعية'}
              </span>
            </div>
            
            <p className="text-[#e5b842] text-sm font-semibold leading-relaxed max-w-lg">
              {settings.value.motto || 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.'}
            </p>

            {settings.value.show_footer_text !== false && (
              <p className="text-xs text-blue-100/80 leading-relaxed max-w-md">
                {settings.value.footer_text ||
                  'نواة رقمية متطورة لتمكين العمل الاجتماعي والمؤسسي، قائمة على معايير الحوكمة والشفافية والاستدامة التقنية المتقدمة.'}
              </p>
            )}

            <div className="pt-2">
              <PWAInstallButton variant="footer" />
            </div>
          </div>

          {/* Public Platform Navigation */}
          <nav aria-label="روابط المنصة السريعة" className="md:col-span-3 space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white pb-2 border-b border-white/10">روابط المنصة</h4>
            <ul className="grid grid-cols-2 md:grid-cols-1 gap-x-4 gap-y-2 text-xs text-blue-100/85">
              {footerQuickLinks.map((link) => (
                <li key={link.path}>
                  <a
                    href={link.path}
                    onClick={(e) => handleFooterNav(e, link.path)}
                    className="inline-flex items-center py-0.5 hover:text-[#e5b842] hover:underline underline-offset-4 transition-colors font-semibold"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Contact Info */}
          <div className="md:col-span-4 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white pb-2 border-b border-white/10">بيانات التواصل المعتمدة</h4>
            <ul className="space-y-3 text-xs text-blue-100">
              <li className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-[#e5b842] shrink-0" />
                <span>{contactInfo.country}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#e5b842] shrink-0" />
                <span>{contactInfo.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#e5b842] shrink-0" />
                <a
                  href={`mailto:${contactInfo.email}`}
                  dir="ltr"
                  className="hover:text-[#e5b842] transition-colors"
                >
                  {contactInfo.email}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#e5b842] shrink-0" />
                <a
                  href={`tel:${contactInfo.phone.replace(/\s+/g, '')}`}
                  dir="ltr"
                  className="hover:text-[#e5b842] transition-colors tabular-nums"
                >
                  {contactInfo.phone}
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* عداد مشاهدات وزيارات المنصة الاحترافي والفخم (Live Platform Views & Engagement Counter) */}
        {settings.value.show_footer_live_counter !== false && (
        <div className="mt-12 p-5 sm:p-6 rounded-2xl sm:rounded-3xl bg-white/[0.04] backdrop-blur-md border border-white/15 shadow-2xl relative overflow-hidden">
          {/* Subtle glow accent */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-[#c59b27]/10 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-[#0956e8]/15 rounded-full blur-2xl pointer-events-none" />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Header info */}
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#c59b27]/15 border border-[#c59b27]/35 flex items-center justify-center text-[#e5b842] shrink-0 shadow-inner">
                <Activity className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                  <span className="text-xs font-bold text-white tracking-wide">
                    عداد مشاهدات ونشاط المنصة الحي
                  </span>
                </div>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 w-full lg:w-auto">
              {/* Metric 1: Total Views */}
              <div className="bg-white/[0.05] hover:bg-white/[0.09] rounded-2xl p-3 sm:p-4 border border-white/12 transition-colors flex flex-col justify-between">
                <div className="flex items-center justify-between text-blue-100/90 mb-1.5">
                  <span className="text-[10px] font-semibold">إجمالي المشاهدات</span>
                  <Eye className="w-3.5 h-3.5 text-blue-200" />
                </div>
                <div className="text-lg sm:text-2xl font-black text-white tabular-nums tracking-tight">
                  {metrics.totalViews.toLocaleString('ar-SA')}
                </div>
                <span className="text-[9px] text-blue-200 font-medium mt-1">مشاهدة موثقة</span>
              </div>

              {/* Metric 2: Today's Visits */}
              <div className="bg-white/[0.05] hover:bg-white/[0.09] rounded-2xl p-3 sm:p-4 border border-white/12 transition-colors flex flex-col justify-between">
                <div className="flex items-center justify-between text-blue-100/90 mb-1.5">
                  <span className="text-[10px] font-semibold">زيارات اليوم</span>
                  <Sparkles className="w-3.5 h-3.5 text-[#e5b842]" />
                </div>
                <div className="text-lg sm:text-2xl font-black text-[#e5b842] tabular-nums tracking-tight">
                  {metrics.todayViews.toLocaleString('ar-SA')}
                </div>
                <span className="text-[9px] text-[#e5b842]/90 font-medium mt-1">نشاط اليوم</span>
              </div>

              {/* Metric 3: Live Active Visitors */}
              <div className="bg-white/[0.05] hover:bg-white/[0.09] rounded-2xl p-3 sm:p-4 border border-white/12 transition-colors flex flex-col justify-between">
                <div className="flex items-center justify-between text-blue-100/90 mb-1.5">
                  <span className="text-[10px] font-semibold">متصلون الآن</span>
                  <Users className="w-3.5 h-3.5 text-emerald-300" />
                </div>
                <div className="text-lg sm:text-2xl font-black text-emerald-300 tabular-nums tracking-tight flex items-center gap-1.5">
                  <span>{metrics.liveVisitors.toLocaleString('ar-SA')}</span>
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <span className="text-[9px] text-emerald-300/90 font-medium mt-1">في المنصة حالياً</span>
              </div>

              {/* Metric 4: Weekly Growth */}
              <div className="bg-white/[0.05] hover:bg-white/[0.09] rounded-2xl p-3 sm:p-4 border border-white/12 transition-colors flex flex-col justify-between">
                <div className="flex items-center justify-between text-blue-100/90 mb-1.5">
                  <span className="text-[10px] font-semibold">معدل النمو</span>
                  <TrendingUp className="w-3.5 h-3.5 text-cyan-300" />
                </div>
                <div className="text-lg sm:text-2xl font-black text-cyan-200 tabular-nums tracking-tight" dir="ltr">
                  {metrics.growthRate}
                </div>
                <span className="text-[9px] text-cyan-200/90 font-medium mt-1">نمو أسبوعي مستمر</span>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Bottom Bar */}
        <div className="mt-8 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between text-xs text-blue-200/80 gap-4">
          <p>
            جميع الحقوق محفوظة © {new Date().getFullYear()} منصة{' '}
            <strong
              style={{
                color:
                  settings.value.footer_name_color ||
                  (settings.value.site_name_color && settings.value.site_name_color !== '#0f172a'
                    ? settings.value.site_name_color
                    : '#e2e8f0'),
                fontFamily: settings.value.site_name_font
                  ? `'${settings.value.site_name_font}', system-ui, sans-serif`
                  : undefined,
              }}
            >
              {settings.value.name || 'الاجتماعية'}
            </strong>
          </p>
          <div className="flex items-center gap-4">
            <a
              href="/privacy-policy"
              onClick={(e) => handleFooterNav(e, '/privacy-policy')}
              className="hover:text-[#e5b842] underline underline-offset-4 transition-colors font-semibold"
            >
              سياسة الخصوصية وحماية البيانات
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
