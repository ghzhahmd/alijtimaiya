/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * الرأس الرئيسي للمنصة (Header) - متوافق مع دستور الواجهات والـ Top Bar Contract
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Shield,
  Menu as MenuIcon,
  X,
  ArrowRight,
  LogOut,
  Home,
  HeartHandshake,
  ShieldCheck,
  Inbox,
  Sparkles,
  Award,
  MapPin,
  ChevronLeft,
  Compass,
  Newspaper,
  Layers,
  BookOpen,
  Video,
  Image as ImageIcon,
  Store,
  Camera,
} from 'lucide-react';
import { dbService, resolvePlatformLogo } from '../services/db';
import { authService, AuthState } from '../services/auth';
import { MenuItem } from '../types/database';
import { AdminProfileModal } from './AdminProfileModal';
import {
  buildActiveUrlTitleMap,
  normalizeNavRoutePath,
  resolveMenuTreeItems,
} from '../utils/navigationSyncHelpers';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
  onGoBack?: () => void;
  canGoBack?: boolean;
}

const QUICK_PORTAL_LINKS = [
  { label: 'الرئيسية', url: '/', icon: Home },
  { label: 'الأخبار والفعاليات', url: '/news-events', icon: Newspaper },
  { label: 'المشاريع والمبادرات', url: '/projects', icon: Layers },
  { label: 'مقالات الرأي', url: '/articles', icon: BookOpen },
  { label: 'الفيديوهات', url: '/videos', icon: Video },
  { label: 'الإنفوجرافيك', url: '/infographics', icon: ImageIcon },
  { label: 'صور الاجتماعية', url: '/photos', icon: Camera },
  { label: 'سوق الاجتماعية', url: '/market', icon: Store },
  { label: 'الفرص', url: '/volunteers', icon: HeartHandshake },
  { label: 'بوابة الشفافية', url: '/transparency', icon: ShieldCheck },
  { label: 'مركز الاستجابة', url: '/response', icon: Inbox },
  { label: 'أثر تبرعك', url: '/impact', icon: Sparkles },
  { label: 'صنّاع الأثر', url: '/impact-makers', icon: Award },
  { label: 'الخريطة الاجتماعية', url: '/map', icon: MapPin },
] as const;

export const Header: React.FC<HeaderProps> = ({
  currentPath,
  onNavigate,
  onOpenSearch,
  onGoBack,
  canGoBack = false,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [authState, setAuthState] = useState<AuthState>(() => authService.getState());

  useEffect(() => {
    const unsubscribe = authService.subscribe((state) => {
      setAuthState({ ...state });
    });
    return () => unsubscribe();
  }, []);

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

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const headerMenu = dbService.getMenuByLocation('header');
  const footerMenu = dbService.getMenuByLocation('footer');
  const pages = dbService.getPages();

  const items: Array<Pick<MenuItem, 'id' | 'title' | 'url' | 'target'> & { children?: MenuItem[] }> = useMemo(() => {
    if (headerMenu?.items && headerMenu.items.length > 0) {
      return resolveMenuTreeItems(headerMenu.items, pages);
    }
    const fallbackItems: MenuItem[] = [
      { id: '1', menu_id: 'header', title: 'الرئيسية', url: '/', target: '_self', sort_order: 1, is_active: true, created_at: '', updated_at: '' },
      { id: '2', menu_id: 'header', title: 'عن المنصة', url: '/page/about', target: '_self', sort_order: 2, is_active: true, created_at: '', updated_at: '' },
      { id: '3b', menu_id: 'header', title: 'الفرص التطوعية', url: '/volunteers', target: '_self', sort_order: 3, is_active: true, created_at: '', updated_at: '' },
      { id: '3', menu_id: 'header', title: 'بوابة الشفافية', url: '/transparency', target: '_self', sort_order: 4, is_active: true, created_at: '', updated_at: '' },
      { id: '4', menu_id: 'header', title: 'مركز الاستجابة', url: '/response', target: '_self', sort_order: 5, is_active: true, created_at: '', updated_at: '' },
      { id: '5', menu_id: 'header', title: 'أثر تبرعك', url: '/impact', target: '_self', sort_order: 6, is_active: true, created_at: '', updated_at: '' },
      { id: '6', menu_id: 'header', title: 'صنّاع الأثر', url: '/impact-makers', target: '_self', sort_order: 7, is_active: true, created_at: '', updated_at: '' },
      { id: '7', menu_id: 'header', title: 'الخريطة الاجتماعية', url: '/map', target: '_self', sort_order: 8, is_active: true, created_at: '', updated_at: '' },
      { id: '8', menu_id: 'header', title: 'تواصل معنا', url: '/page/contact', target: '_self', sort_order: 9, is_active: true, created_at: '', updated_at: '' },
    ];
    return resolveMenuTreeItems(fallbackItems, pages);
  }, [headerMenu, pages, navRevision]);

  const dynamicQuickPortalLinks = useMemo(() => {
    const titleMap = buildActiveUrlTitleMap(
      headerMenu?.items || [],
      footerMenu?.items || [],
      pages
    );
    return QUICK_PORTAL_LINKS.map((link) => ({
      ...link,
      label: titleMap.get(normalizeNavRoutePath(link.url)) || link.label,
    }));
  }, [headerMenu, footerMenu, pages, navRevision]);

  // الروابط الإضافية من القائمة الديناميكية التي لا تتكرر مع روابط البوابات السريعة
  const extraDrawerLinks = useMemo(() => {
    const quickUrlSet = new Set<string>(QUICK_PORTAL_LINKS.map((q) => normalizeNavRoutePath(q.url)));
    return items.filter((item) => !quickUrlSet.has(normalizeNavRoutePath(item.url)));
  }, [items]);

  const headerBg = settings.value.header_bg_color || '#ffffff';
  const isDarkHeader = (() => {
    const hex = headerBg.replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(hex)) return false;
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) < 135;
  })();

  const handleDrawerNavigate = (path: string) => {
    setDrawerOpen(false);
    onNavigate(path);
  };

  const isRouteActive = (url: string) =>
    currentPath === url || (url === '/' && currentPath === '');

  const drawerNode =
    drawerOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex justify-start"
            role="dialog"
            aria-modal="true"
            aria-label="القائمة الجانبية والبوابات السريعة"
          >
            {/* Backdrop */}
            <div
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-[#05276b]/60 backdrop-blur-xs transition-opacity"
              aria-hidden="true"
            />

            {/* RTL Slide-over Sidebar Drawer */}
            <aside className="relative z-10 w-[86vw] max-w-sm h-full bg-[#f8fafc] text-slate-900 shadow-2xl border-l border-slate-200/90 flex flex-col overflow-hidden text-right">
              {/* Top Royal-Blue Brand Header */}
              <div className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] text-white px-4 py-4 border-b border-blue-400/25 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDrawerNavigate('/')}
                  className="flex items-center gap-3 text-right cursor-pointer min-w-0"
                >
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#0956e8] ring-1 ring-[#e5b842]/55 p-0.5 flex items-center justify-center shadow-md shrink-0">
                    <img
                      src={resolvePlatformLogo(settings.value.logo_url)}
                      alt={settings.value.name || 'شعار الاجتماعية'}
                      className="w-full h-full object-contain rounded-lg"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png';
                      }}
                    />
                  </div>
                  <div className="min-w-0">
                    <span
                      className="text-lg font-black tracking-tight text-white block truncate leading-tight"
                      style={{
                        fontFamily: settings.value.site_name_font
                          ? `'${settings.value.site_name_font}', system-ui, sans-serif`
                          : undefined,
                      }}
                    >
                      {settings.value.name || 'الاجتماعية'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="إغلاق القائمة الجانبية"
                  className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 border border-white/15"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Navigation Content */}
              <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
                {/* Group 1: Quick Portal Links (نُقلت من الفوتر إلى القائمة الجانبية) */}
                <div className="space-y-1.5">
                  <div className="px-2 pb-1 flex items-center justify-between border-b border-slate-200/80">
                    <span className="text-xs font-extrabold text-[#071433]">
                      روابط البوابات السريعة
                    </span>
                  </div>

                  <div className="space-y-1 pt-1">
                    {dynamicQuickPortalLinks.map((link) => {
                      const Icon = link.icon;
                      const active = isRouteActive(link.url);
                      return (
                        <button
                          key={link.url}
                          type="button"
                          onClick={() => handleDrawerNavigate(link.url)}
                          className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0956e8] text-white shadow-sm shadow-[#0956e8]/25'
                              : 'text-slate-700 hover:bg-[#0956e8]/8 hover:text-[#0956e8]'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                active
                                  ? 'bg-white/15 text-[#e5b842]'
                                  : 'bg-slate-100 text-[#0956e8]'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                            <span className="truncate">{link.label}</span>
                          </span>
                          <ChevronLeft
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[#e5b842]' : 'text-slate-400'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Group 2: Additional CMS / Platform Menu Links */}
                {extraDrawerLinks.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="px-2 pb-1 border-b border-slate-200/80">
                      <span className="text-xs font-extrabold text-slate-600">
                        صفحات وروابط المنصة
                      </span>
                    </div>
                    <div className="space-y-1 pt-1">
                      {extraDrawerLinks.map((item) => {
                        const active = isRouteActive(item.url);
                        return (
                          <div key={item.id} className="space-y-1">
                            <button
                              type="button"
                              onClick={() => handleDrawerNavigate(item.url)}
                              className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#0956e8]/12 text-[#0956e8] font-bold border border-[#0956e8]/25'
                                  : 'text-slate-700 hover:bg-slate-100 hover:text-[#071433]'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <Compass className="w-4 h-4 text-[#c59b27] shrink-0" />
                                <span className="truncate">{item.title}</span>
                              </span>
                              <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                            </button>
                            {Array.isArray(item.children) && item.children.length > 0 && (
                              <div className="pr-6 space-y-1">
                                {item.children.map((child) => (
                                  <button
                                    key={child.id}
                                    type="button"
                                    onClick={() => handleDrawerNavigate(child.url)}
                                    className="w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#0956e8] hover:bg-[#0956e8]/8 transition cursor-pointer text-right"
                                  >
                                    <span className="truncate">{child.title}</span>
                                    <ChevronLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quick Utility: Unified Search */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenSearch();
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#0956e8]/45 text-xs font-bold text-[#071433] hover:text-[#0956e8] shadow-2xs transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Search className="w-4 h-4 text-[#0956e8]" />
                      <span>البحث الموحد في المنصة</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400" dir="ltr">
                      Ctrl+K
                    </span>
                  </button>
                </div>
              </nav>

              {/* Drawer Footer: User Account / Admin */}
              <div className="p-3.5 border-t border-slate-200 bg-white space-y-2.5 shrink-0">
                {authState.isAuthenticated ? (
                  <>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          setProfileModalOpen(true);
                        }}
                        className="flex items-center gap-2 text-right cursor-pointer min-w-0"
                      >
                        <div className="w-8 h-8 rounded-lg overflow-hidden bg-[#0956e8] shrink-0 ring-1 ring-[#0956e8]/25">
                          <img
                            src={resolvePlatformLogo(
                              authState.user?.avatar_url,
                              resolvePlatformLogo(settings.value.logo_url)
                            )}
                            alt=""
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = resolvePlatformLogo(
                                settings.value.logo_url
                              );
                            }}
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-800 block truncate max-w-[140px]">
                            {authState.user?.full_name || 'مستخدم مسجل'}
                          </span>
                          <span className="text-[10px] font-bold text-[#0956e8] block">
                            ملفي الشخصي ونشاطي
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setDrawerOpen(false);
                          await authService.signOut();
                          onNavigate('/');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-600 bg-white hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>خروج</span>
                      </button>
                    </div>

                    {authService.canAccessAdminPanel() && (
                      <button
                        type="button"
                        onClick={() => handleDrawerNavigate('/admin')}
                        className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl shadow-xs border border-[#c59b27]/35 transition-colors cursor-pointer"
                      >
                        <Shield className="w-4 h-4 text-[#e5b842]" />
                        <span>لوحة الإدارة</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDrawerNavigate('/login')}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <span>تسجيل الدخول</span>
                  </button>
                )}
              </div>
            </aside>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <header
        className={`sticky top-0 z-40 backdrop-blur-xl border-b w-full overflow-x-hidden transition-all duration-200 ${
          isDarkHeader
            ? 'border-[#c59b27]/25 shadow-[0_6px_24px_-12px_rgba(4,25,74,0.5)]'
            : 'bg-white/92 border-slate-200/80 shadow-[0_4px_20px_-14px_rgba(7,20,51,0.12)]'
        }`}
        style={{ backgroundColor: settings.value.header_bg_color || undefined }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-3">
          {/* Zone 1: Brand Zone (Drawer trigger + Single emblem & official name) */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="فتح القائمة الجانبية والبوابات السريعة"
              aria-expanded={drawerOpen}
              title="القائمة الجانبية والبوابات السريعة"
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border transition-all cursor-pointer shrink-0 ${
                isDarkHeader
                  ? 'text-white border-white/15 bg-white/8 hover:bg-white/16 hover:border-[#e5b842]/50'
                  : 'text-[#071433] border-slate-200/90 bg-white hover:text-[#0956e8] hover:bg-blue-50/70 hover:border-[#0956e8]/40 shadow-2xs'
              }`}
            >
              <MenuIcon className="w-5 h-5" />
            </button>

            <div
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2.5 sm:gap-3 cursor-pointer select-none group shrink-0"
            >
              <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden shadow-sm ring-1 ring-[#c59b27]/50 group-hover:ring-[#0956e8] transition-all flex items-center justify-center bg-[#0956e8] shrink-0 p-0.5">
                <img
                  src={resolvePlatformLogo(settings.value.logo_url)}
                  alt={settings.value.name || 'شعار المنصة'}
                  decoding="async"
                  className="w-full h-full object-contain rounded-lg"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png';
                  }}
                />
              </div>
              <div className="flex flex-col">
                <span
                  className="text-lg sm:text-xl font-black tracking-tight leading-none transition-colors"
                  style={{
                    color: settings.value.site_name_color || (isDarkHeader ? '#ffffff' : '#071433'),
                    fontFamily: settings.value.site_name_font
                      ? `'${settings.value.site_name_font}', system-ui, sans-serif`
                      : undefined,
                  }}
                >
                  {settings.value.name || 'الاجتماعية'}
                </span>
              </div>
            </div>
          </div>

          {/* Zone 2: Navigation Links (Clean institutional text links with refined hover/active hairline) */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-1.5 whitespace-nowrap">
            {items.map((item) => {
              const isActive = isRouteActive(item.url);
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.url)}
                  className={`text-xs xl:text-[13px] font-bold transition-all relative px-2.5 xl:px-3 py-2 rounded-lg cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? isDarkHeader
                        ? 'text-[#e5b842] bg-white/10 after:absolute after:bottom-0 after:right-2.5 after:left-2.5 after:h-[2px] after:bg-[#e5b842] after:rounded-full'
                        : 'text-[#0956e8] bg-blue-50/75 after:absolute after:bottom-0 after:right-2.5 after:left-2.5 after:h-[2px] after:bg-[#0956e8] after:rounded-full'
                      : isDarkHeader
                        ? 'text-slate-200 hover:text-white hover:bg-white/8'
                        : 'text-slate-600 hover:text-[#0956e8] hover:bg-slate-100/80'
                  }`}
                >
                  {item.title}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Actions (Back button + Search + Admin Entrance / User Actions) */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {(canGoBack || currentPath !== '/') && onGoBack && (
              <button
                onClick={onGoBack}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] text-[11px] sm:text-xs font-bold text-[#071433] bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer border border-slate-200/85 shadow-2xs shrink-0 whitespace-nowrap"
                title="الرجوع إلى الصفحة السابقة"
              >
                <ArrowRight className="w-3.5 h-3.5 text-[#c59b27]" />
                <span>الرجوع</span>
              </button>
            )}

            <button
              onClick={onOpenSearch}
              className={`inline-flex items-center gap-2 px-2.5 sm:px-3 h-10 rounded-xl border transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                isDarkHeader
                  ? 'text-slate-100 hover:text-white bg-white/8 hover:bg-white/16 border-white/15'
                  : 'text-slate-600 hover:text-[#0956e8] bg-slate-50/80 hover:bg-blue-50/70 border-slate-200/85 hover:border-[#0956e8]/35'
              }`}
              title="البحث الموحد (Ctrl+K)"
              aria-label="البحث الموحد"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline text-xs font-bold">بحث</span>
              <kbd
                dir="ltr"
                className={`hidden xl:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded-md border ${
                  isDarkHeader
                    ? 'bg-white/10 border-white/15 text-blue-100'
                    : 'bg-white border-slate-200 text-slate-400'
                }`}
              >
                ⌘K
              </kbd>
            </button>

            {authState.isAuthenticated && (
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="sm:hidden w-9 h-9 rounded-xl overflow-hidden bg-[#0956e8] ring-1 ring-[#c59b27]/60 shrink-0 cursor-pointer"
                title="ملفي الشخصي ونشاطي"
                aria-label="ملفي الشخصي ونشاطي"
              >
                <img
                  src={resolvePlatformLogo(
                    authState.user?.avatar_url,
                    resolvePlatformLogo(settings.value.logo_url)
                  )}
                  alt=""
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = resolvePlatformLogo(
                      settings.value.logo_url
                    );
                  }}
                />
              </button>
            )}

            {/* حماية زر لوحة الإدارة: يظهر فقط وفقط للأدوار الإدارية المصرح لها برمجياً */}
            {authState.isAuthenticated && authService.canAccessAdminPanel() ? (
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 h-10 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200/90 transition cursor-pointer whitespace-nowrap"
                  title="ملفي الشخصي ونشاطي"
                >
                  <div className="w-5 h-5 rounded-md overflow-hidden bg-[#0956e8] shrink-0">
                    <img
                      src={resolvePlatformLogo(
                        authState.user?.avatar_url,
                        resolvePlatformLogo(settings.value.logo_url)
                      )}
                      alt=""
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = resolvePlatformLogo(
                          settings.value.logo_url
                        );
                      }}
                    />
                  </div>
                  <span className="truncate max-w-[90px]">حسابي</span>
                </button>
                <button
                  onClick={() => onNavigate('/admin')}
                  className="inline-flex items-center gap-2 px-3.5 h-10 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl border border-[#c59b27]/45 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  title="الدخول إلى لوحة الإدارة والتحكم"
                >
                  <Shield className="w-3.5 h-3.5 text-[#e5b842]" />
                  <span>لوحة الإدارة</span>
                </button>
                <button
                  onClick={async () => {
                    await authService.signOut();
                    onNavigate('/');
                  }}
                  className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer border border-transparent hover:border-rose-200/80"
                  title="تسجيل الخروج"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : authState.isAuthenticated ? (
              /* المستخدم العادي: إمكانية النقر لتعديل حسابه الشخصي وصورته */
              <div className="hidden sm:flex items-center gap-2 bg-slate-50 px-2.5 h-10 rounded-xl border border-slate-200/90 shrink-0">
                <button
                  onClick={() => setProfileModalOpen(true)}
                  className="flex items-center gap-1.5 hover:text-[#0956e8] transition cursor-pointer"
                  title="تعديل حسابك وصورتك الشخصية"
                >
                  <div className="w-6 h-6 rounded-lg overflow-hidden bg-[#0956e8] shrink-0">
                    <img
                      src={resolvePlatformLogo(
                        authState.user?.avatar_url,
                        resolvePlatformLogo(settings.value.logo_url)
                      )}
                      alt=""
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = resolvePlatformLogo(
                          settings.value.logo_url
                        );
                      }}
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-700 truncate max-w-[120px]">
                    {authState.user?.full_name || 'مستخدم مسجل'}
                  </span>
                </button>
                <button
                  onClick={async () => {
                    await authService.signOut();
                    onNavigate('/');
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-white rounded-lg transition cursor-pointer"
                  title="تسجيل الخروج"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              /* الزائر (الضيف): يرى فقط زر تسجيل الدخول */
              <button
                onClick={() => onNavigate('/login')}
                className={`hidden sm:inline-flex items-center gap-1.5 px-4 h-10 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isDarkHeader
                    ? 'bg-white text-[#071433] hover:bg-amber-300 shadow-xs'
                    : 'text-[#0956e8] hover:text-white bg-white hover:bg-[#0956e8] border border-[#0956e8]/30 hover:border-[#0956e8] shadow-2xs'
                }`}
              >
                <span>تسجيل الدخول</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* القائمة الجانبية (Sidebar / Drawer Navigation) */}
      {drawerNode}

      {/* نافذة تعديل الحساب والصورة الشخصية - منبثقة مركزية خارج الترويسة ومرتبطة بـ React Portal */}
      <AdminProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onProfileUpdated={() => {
          setAuthState({ ...authService.getState() });
        }}
      />
    </>
  );
};
