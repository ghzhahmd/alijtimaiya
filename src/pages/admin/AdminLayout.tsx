/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * الهيكل الأساسي للوحة الإدارة (Admin Layout) - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Layers,
  Users,
  Shield,
  Settings,
  History,
  FolderKanban,
  Lightbulb,
  Flame,
  HeartHandshake,
  Award,
  ShoppingBag,
  Handshake,
  Calendar,
  HeartCrack,
  BookOpen,
  Compass,
  Inbox,
  ShieldCheck,
  Bell,
  LogOut,
  ExternalLink,
  Menu as Hamburger,
  X,
  Sparkles,
  BarChart2,
  Activity,
  FileSpreadsheet,
  Wifi,
  Building2,
  Megaphone,
  Star,
  Cpu,
  ArrowRight,
} from 'lucide-react';
import { authService } from '../../services/auth';
import { dbService, resolvePlatformLogo } from '../../services/db';
import { dbPhase2 } from '../../services/db_phase2';
import { NotificationsModal } from './NotificationsModal';
import { AdminProfileModal } from '../../components/AdminProfileModal';
import { isLegacyOrHubContentTab } from '../../utils/contentHubHelpers';

export type AdminTab =
  | 'overview'
  | 'content-hub'
  | 'pages'
  | 'page-builder'
  | 'content'
  | 'media'
  | 'menus'
  | 'assistant'
  | 'ai-settings'
  | 'smart-reports'
  | 'knowledge-center'
  | 'analytics-center'
  | 'proactive-alerts'
  | 'platform-health'
  | 'offline-sync'
  | 'projects'
  | 'initiatives'
  | 'campaigns'
  | 'donations'
  | 'volunteers'
  | 'marketplace'
  | 'impact-makers'
  | 'partners'
  | 'events'
  | 'social-cases'
  | 'directory'
  | 'field-work'
  | 'response-center'
  | 'transparency'
  | 'awareness'
  | 'news-ticker'
  | 'ad-manager'
  | 'saas'
  | 'users'
  | 'roles'
  | 'audit'
  | 'settings';

interface AdminLayoutProps {
  currentTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  onNavigatePublic: (path: string) => void;
  onGoBack?: () => void;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentTab,
  onSelectTab,
  onNavigatePublic,
  onGoBack,
  children,
}) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [authState, setAuthState] = useState(() => authService.getState());

  useEffect(() => {
    const unsubscribe = authService.subscribe((state) => {
      setAuthState({ ...state });
    });
    return () => unsubscribe();
  }, []);

  const [settings, setSettings] = useState(() => dbService.getSettings());

  useEffect(() => {
    const handleSettingsUpdate = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (customEvt.detail) {
        setSettings(customEvt.detail);
      } else {
        setSettings(dbService.getSettings());
      }
    };
    window.addEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
    return () => window.removeEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
  }, []);

  const unreadNotifications = dbPhase2.getNotifications().filter((n) => !n.is_read).length;

  const navCategories = [
    {
      group: 'الرئيسية والمحتوى',
      items: [
        { id: 'overview' as AdminTab, label: 'الرئيسية', icon: LayoutDashboard },
        { id: 'content-hub' as AdminTab, label: 'مركز المحتوى والإعلام', icon: Layers },
      ],
    },
    {
      group: 'الذكاء الاصطناعي والمعرفة المؤسسية',
      items: [
        { id: 'assistant' as AdminTab, label: 'مساعد الاجتماعية الذكي', icon: Sparkles },
        { id: 'smart-reports' as AdminTab, label: 'صانع التقرير الذكي', icon: FileSpreadsheet },
        { id: 'knowledge-center' as AdminTab, label: 'مركز المعرفة واسترجاع الوثائق', icon: BookOpen },
        { id: 'analytics-center' as AdminTab, label: 'مركز التحليلات والذكاء', icon: BarChart2 },
        { id: 'proactive-alerts' as AdminTab, label: 'التنبيهات ومؤشر الأثر', icon: Bell },
        { id: 'ai-settings' as AdminTab, label: 'إعدادات الذكاء الاصطناعي والأسرار', icon: Cpu },
      ],
    },
    {
      group: 'العمليات والبرامج التنموية',
      items: [
        { id: 'projects' as AdminTab, label: 'المشاريع والبرامج', icon: FolderKanban },
        { id: 'initiatives' as AdminTab, label: 'مختبر المبادرات', icon: Lightbulb },
        { id: 'campaigns' as AdminTab, label: 'الحملات الاجتماعية', icon: Flame },
        { id: 'donations' as AdminTab, label: 'التبرعات وأصدقاء الاجتماعية', icon: HeartHandshake },
        { id: 'volunteers' as AdminTab, label: 'التطوع ومجتمع المتطوعين', icon: Award },
        { id: 'marketplace' as AdminTab, label: 'سوق الاجتماعية', icon: ShoppingBag },
        { id: 'impact-makers' as AdminTab, label: 'صنّاع الأثر ووسام الاجتماعية', icon: Star },
      ],
    },
    {
      group: 'المجتمع والميدان والاستجابة',
      items: [
        { id: 'social-cases' as AdminTab, label: 'القضايا وإصلاح ذات البين', icon: HeartCrack },
        { id: 'directory' as AdminTab, label: 'دليل المجتمع والمختصين', icon: Compass },
        { id: 'field-work' as AdminTab, label: 'العمل الميداني والزيارات', icon: BookOpen },
        { id: 'response-center' as AdminTab, label: 'مركز الاستجابة', icon: Inbox },
        { id: 'partners' as AdminTab, label: 'الشركاء والاتفاقيات', icon: Handshake },
        { id: 'events' as AdminTab, label: 'الفعاليات والتقويم', icon: Calendar },
      ],
    },
    {
      group: 'الحوكمة والبنية والأنظمة',
      items: [
        { id: 'transparency' as AdminTab, label: 'بوابة الشفافية والتقارير', icon: ShieldCheck },
        { id: 'platform-health' as AdminTab, label: 'صحة المنصة وجودة البيانات', icon: Activity },
        { id: 'offline-sync' as AdminTab, label: 'وضع عدم الاتصال والمزامنة', icon: Wifi },
        { id: 'saas' as AdminTab, label: 'المنظمات وتعدد المستأجرين', icon: Building2 },
        { id: 'ad-manager' as AdminTab, label: 'محرك الإعلانات والشراكات', icon: Megaphone },
        { id: 'users' as AdminTab, label: 'المستخدمون', icon: Users },
        { id: 'roles' as AdminTab, label: 'الصلاحيات (RBAC)', icon: Shield },
        { id: 'audit' as AdminTab, label: 'سجل العمليات', icon: History },
        { id: 'settings' as AdminTab, label: 'إعدادات المنصة وقاعدة البيانات', icon: Settings },
      ],
    },
  ];

  // تصفية الأقسام والتبويبات بدقة متناهية بناءً على الدور والصلاحيات الممنوحة
  const filteredNavCategories = navCategories
    .map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => authService.canAccessTab(item.id)),
    }))
    .filter((cat) => cat.items.length > 0);

  // إذا حاول المستخدم الإداري فتح تبويب غير مصرح له، يتم نقله تلقائياً للتبويب المتاح
  useEffect(() => {
    if (!authService.canAccessTab(currentTab)) {
      const firstAllowed = filteredNavCategories[0]?.items[0]?.id || 'overview';
      onSelectTab(firstAllowed);
    }
  }, [currentTab, authState.role]);

  const handleLogout = async () => {
    await authService.signOut();
    onNavigatePublic('/login');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row text-right">
      {/* Notifications Modal */}
      <NotificationsModal
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onNavigate={(url) => {
          if (url.startsWith('/admin/')) {
            const tab = url.replace('/admin/', '') as AdminTab;
            onSelectTab(tab);
          } else {
            onNavigatePublic(url);
          }
        }}
      />

      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-68 bg-gradient-to-b from-[#083494] via-[#062468] to-[#051a4c] text-white shrink-0 border-l border-blue-400/25 h-screen sticky top-0">
        {/* Brand Header */}
        <div className="p-4 border-b border-blue-400/25 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0956e8] p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden border border-white/20">
            <img
              src={resolvePlatformLogo(settings.value.logo_url)}
              alt={settings.value.name || 'شعار المنصة'}
              className="w-full h-full object-contain rounded-lg"
              referrerPolicy="no-referrer"
              onError={(e) => { (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png'; }}
            />
          </div>
          <div>
            <h1
              className="text-sm font-black tracking-tight leading-none"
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
            </h1>
            <p className="text-[10px] text-amber-300 font-bold mt-1">لوحة الإدارة الموحدة</p>
          </div>
        </div>

        {/* Categorized Navigation Items (Filtered by RBAC) */}
        <nav className="flex-1 p-3 space-y-4 overflow-y-auto dark-scrollbar">
          {filteredNavCategories.map((cat, cIdx) => (
            <div key={cIdx} className="space-y-1">
              <span className="text-[10px] font-bold text-blue-200/80 px-3 uppercase tracking-wider block">
                {cat.group}
              </span>
              {cat.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.id === 'content-hub'
                    ? isLegacyOrHubContentTab(currentTab)
                    : currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#0956e8] text-white shadow-xs border border-white/20'
                        : 'text-blue-100/85 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* View Public Site & Logout in Desktop Sidebar */}
        <div className="p-3 border-t border-blue-400/25 space-y-2 bg-[#05276b]/60">
          <button
            onClick={() => onNavigatePublic('/')}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-blue-100 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
              <span>معاينة الموقع العام</span>
            </span>
            <span className="text-[10px] text-blue-200 font-mono">/</span>
          </button>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-rose-200 bg-rose-950/30 hover:bg-rose-900/50 hover:text-white border border-rose-400/30 transition cursor-pointer shadow-2xs"
            title="إنهاء الجلسة والعودة لصفحة الدخول أو الرئيسية"
          >
            <span className="flex items-center gap-2">
              <LogOut className="w-4 h-4 text-rose-300" />
              <span>تسجيل الخروج</span>
            </span>
            <span className="text-[10px] bg-rose-900/50 text-rose-200 px-1.5 py-0.5 rounded">خروج</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg shrink-0"
              aria-label="فتح القائمة الجانبية"
            >
              <Hamburger className="w-5 h-5" />
            </button>

            {/* زر الرجوع التفاعلي التدريجي في الشريط العلوي */}
            {onGoBack && (
              <button
                onClick={onGoBack}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 hover:text-blue-800 rounded-xl transition cursor-pointer border border-slate-200 shadow-2xs shrink-0"
                title="الرجوع خطوة للخلف"
              >
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>الرجوع</span>
              </button>
            )}

            <div className="text-xs font-bold text-slate-800 hidden sm:block truncate">
              <span
                style={{
                  color: settings.value.site_name_color || undefined,
                  fontFamily: settings.value.site_name_font
                    ? `'${settings.value.site_name_font}', system-ui, sans-serif`
                    : undefined,
                }}
              >
                {settings.value.name || 'الاجتماعية'}
              </span>
              <span className="text-slate-400 mx-1">/</span>{' '}
              <span className="text-blue-700">
                {isLegacyOrHubContentTab(currentTab)
                  ? 'مركز المحتوى والإعلام'
                  : navCategories.flatMap((c) => c.items).find((n) => n.id === currentTab)?.label || 'الإدارة'}
              </span>
            </div>
          </div>

          {/* Top Bar Actions: Notifications + Role Switcher + Profile */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Notification Bell */}
            <button
              onClick={() => setNotificationsOpen(true)}
              className="relative p-2 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-xl transition cursor-pointer shrink-0"
              title="مركز الإشعارات والتنبيهات"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-600 text-white rounded-full text-[9px] font-bold flex items-center justify-center font-mono">
                  {unreadNotifications}
                </span>
              )}
            </button>

            {/* Official Role Badge (Strict RBAC - Centralized control via Users tab) */}
            <div
              onClick={() => {
                if (authState.role.slug === 'super_admin') {
                  onSelectTab('users');
                }
              }}
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-[11px] sm:text-xs font-bold transition select-none min-w-0 ${
                authState.role.slug === 'super_admin'
                  ? 'bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-200 cursor-pointer'
                  : 'bg-blue-50 text-blue-800 border-blue-200'
              }`}
              title={
                authState.role.slug === 'super_admin'
                  ? 'الدور: مدير النظام (اضغط لإدارة وتعيين صلاحيات المستخدمين)'
                  : `الدور الممنوح: ${authState.role.name}`
              }
            >
              <Shield className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="max-w-[110px] sm:max-w-[160px] truncate">الدور: {authState.role.name}</span>
            </div>

            {/* الملف الشخصي للأدمن مع إمكانية التعديل */}
            <div
              onClick={() => setProfileModalOpen(true)}
              className="flex items-center gap-2 pr-1.5 sm:pr-3 border-r border-slate-200 cursor-pointer hover:bg-slate-100/80 p-1 sm:p-1.5 rounded-xl transition group shrink-0"
              title="اضغط لتعديل حسابك الشخصي والصورة وبيانات التواصل"
            >
              <div className="w-8 h-8 rounded-full bg-blue-700 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-blue-600/30">
                {authState.user?.avatar_url ? (
                  <img
                    src={authState.user.avatar_url}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span>{authState.user?.full_name?.charAt(0) || 'م'}</span>
                )}
              </div>
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-900 leading-none group-hover:text-blue-700 transition">
                  {authState.user?.full_name || 'مدير النظام العام'}
                </p>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                  {authState.user?.email || 'مسؤول النظام'}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile Sidebar */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-[60] flex md:hidden" role="dialog" aria-modal="true">
            <div className="fixed inset-0 bg-[#051a4c]/60 backdrop-blur-[1px]" onClick={() => setMobileSidebarOpen(false)} />
            <div className="relative h-dvh w-72 max-w-[85vw] bg-gradient-to-b from-[#083494] via-[#062468] to-[#051a4c] text-white flex flex-col p-4 z-10 overflow-y-auto overscroll-contain dark-scrollbar">
              <div className="flex items-center justify-between pb-4 border-b border-blue-400/25">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#0956e8] p-0.5 flex items-center justify-center overflow-hidden shrink-0 border border-white/20">
                    <img
                      src={resolvePlatformLogo(settings.value.logo_url)}
                      alt={settings.value.name || 'شعار المنصة'}
                      className="w-full h-full object-contain rounded"
                      referrerPolicy="no-referrer"
                      onError={(e) => { (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png'; }}
                    />
                  </div>
                  <span
                    className="font-bold"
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
                <button onClick={() => setMobileSidebarOpen(false)} className="text-blue-200 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 py-4 space-y-4">
                {filteredNavCategories.map((cat, cIdx) => (
                  <div key={cIdx} className="space-y-1">
                    <span className="text-[10px] font-bold text-blue-200/80 px-2 uppercase">{cat.group}</span>
                    {cat.items.map((item) => {
                      const isMobileActive =
                        item.id === 'content-hub'
                          ? isLegacyOrHubContentTab(currentTab)
                          : currentTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            onSelectTab(item.id);
                            setMobileSidebarOpen(false);
                          }}
                          className={`w-full text-right px-3 py-2 rounded-lg text-xs font-bold ${
                            isMobileActive
                              ? 'bg-[#0956e8] text-white border border-white/20'
                              : 'text-blue-100/85 hover:bg-white/10'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>

              {/* View Public Site & Logout in Mobile Sidebar */}
              <div className="pt-3 pb-6 border-t border-blue-400/25 space-y-2 shrink-0">
                <button
                  onClick={() => {
                    setMobileSidebarOpen(false);
                    onNavigatePublic('/');
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-blue-100 hover:text-white bg-white/10 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
                    <span>معاينة الموقع العام</span>
                  </span>
                </button>

                <button
                  onClick={async () => {
                    setMobileSidebarOpen(false);
                    await handleLogout();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-rose-200 bg-rose-950/30 hover:bg-rose-900/50 hover:text-white border border-rose-400/30 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <LogOut className="w-4 h-4 text-rose-300" />
                    <span>تسجيل الخروج</span>
                  </span>
                  <span className="text-[10px] bg-rose-900/50 text-rose-200 px-1.5 py-0.5 rounded">خروج</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Body View */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto overflow-x-hidden">{children}</main>

        {/* Modal: تعديل الحساب الشخصي للأدمن */}
        <AdminProfileModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          onProfileUpdated={() => {
            setAuthState({ ...authService.getState() });
          }}
        />
      </div>
    </div>
  );
};
