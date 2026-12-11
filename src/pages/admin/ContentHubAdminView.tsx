/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * مركز المحتوى والإعلام الموحد (Content & Media Hub) - منصة الاجتماعية
 * يجمع في صفحة واحدة منظمة ومتجاوبة 100%:
 * 1) الإعلام والتوعية
 * 2) شريط الأخبار والعاجل
 * 3) التصنيفات الموحدة (المصدر المركزي الوحيد)
 * 4) الصفحات والقوائم (مع منشئ الصفحات المدمج)
 * 5) مكتبة الوسائط والملفات
 */

import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  Image as ImageIcon,
  Layers,
  Layout,
  Menu as MenuIcon,
  Newspaper,
  Tags,
  Trash2,
} from 'lucide-react';
import { CATEGORIES_UPDATED_EVENT, dbService, MEDIA_UPDATED_EVENT } from '../../services/db';
import { authService } from '../../services/auth';
import { TRASH_UPDATED_EVENT, trashService } from '../../services/trash';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import {
  ContentHubTabId,
  getAllowedContentHubTabs,
  PagesMenusSubTab,
} from '../../utils/contentHubHelpers';
import { computeVisibleMediaStats } from '../../utils/mediaHelpers';

const MediaAwarenessAdminView = lazy(() =>
  import('./MediaAwarenessAdminView').then((m) => ({ default: m.MediaAwarenessAdminView }))
);
const NewsTickerAdminView = lazy(() =>
  import('./NewsTickerAdminView').then((m) => ({ default: m.NewsTickerAdminView }))
);
const ContentManager = lazy(() =>
  import('./ContentManager').then((m) => ({ default: m.ContentManager }))
);
const PagesManager = lazy(() =>
  import('./PagesManager').then((m) => ({ default: m.PagesManager }))
);
const PageBuilder = lazy(() =>
  import('./PageBuilder').then((m) => ({ default: m.PageBuilder }))
);
const MenuManager = lazy(() =>
  import('./MenuManager').then((m) => ({ default: m.MenuManager }))
);
const MediaManager = lazy(() =>
  import('./MediaManager').then((m) => ({ default: m.MediaManager }))
);
const TrashManagerView = lazy(() =>
  import('./TrashManagerView').then((m) => ({ default: m.TrashManagerView }))
);

const HubTabFallback = () => (
  <div className="min-h-[38vh] flex flex-col items-center justify-center gap-3 text-slate-500 py-12 bg-white rounded-2xl border border-slate-200">
    <div className="w-7 h-7 rounded-full border-3 border-blue-600 border-t-transparent animate-spin" />
    <span className="text-xs font-bold">جاري تحميل القسم...</span>
  </div>
);

export interface ContentHubAdminViewProps {
  activeTab: ContentHubTabId;
  pagesSubTab: PagesMenusSubTab;
  isPageBuilderActive: boolean;
  editingPageId?: string;
  onChangeHubState: (
    tab: ContentHubTabId,
    pagesSub?: PagesMenusSubTab,
    builderActive?: boolean,
    pageId?: string
  ) => void;
  onViewPublic: (path: string) => void;
}

const HUB_TAB_ICONS: Record<ContentHubTabId, React.ComponentType<{ className?: string }>> = {
  awareness: BookOpen,
  'news-ticker': Newspaper,
  categories: Tags,
  'pages-menus': FileText,
  media: ImageIcon,
  trash: Trash2,
};

export const ContentHubAdminView: React.FC<ContentHubAdminViewProps> = ({
  activeTab,
  pagesSubTab,
  isPageBuilderActive,
  editingPageId,
  onChangeHubState,
  onViewPublic,
}) => {
  const { awarenessArticles, newsTickerItems } = usePhase2Data();
  const [unifiedCategoriesCount, setUnifiedCategoriesCount] = useState<number>(
    () => dbService.getUnifiedCategories({ deduplicateAliases: true }).length
  );
  const [pagesCount, setPagesCount] = useState<number>(() => dbService.getPages().length);
  const [mediaCount, setMediaCount] = useState<number>(
    () => computeVisibleMediaStats(dbService.getMedia()).total
  );
  const [trashCount, setTrashCount] = useState<number>(() => trashService.getTrashCount());

  useEffect(() => {
    const refreshCounts = () => {
      setUnifiedCategoriesCount(
        dbService.getUnifiedCategories({ deduplicateAliases: true }).length
      );
      setPagesCount(dbService.getPages().length);
      setMediaCount(computeVisibleMediaStats(dbService.getMedia()).total);
      setTrashCount(trashService.getTrashCount());
    };
    void trashService.purgeExpiredTrashItemsAsync().then(refreshCounts).catch(() => {});

    window.addEventListener(CATEGORIES_UPDATED_EVENT, refreshCounts);
    window.addEventListener(MEDIA_UPDATED_EVENT, refreshCounts);
    window.addEventListener(TRASH_UPDATED_EVENT, refreshCounts);
    window.addEventListener('al_ijtimaiah_pages_updated', refreshCounts);
    window.addEventListener('al_ijtimaiah_settings_updated', refreshCounts);
    window.addEventListener('storage', refreshCounts);
    return () => {
      window.removeEventListener(CATEGORIES_UPDATED_EVENT, refreshCounts);
      window.removeEventListener(MEDIA_UPDATED_EVENT, refreshCounts);
      window.removeEventListener(TRASH_UPDATED_EVENT, refreshCounts);
      window.removeEventListener('al_ijtimaiah_pages_updated', refreshCounts);
      window.removeEventListener('al_ijtimaiah_settings_updated', refreshCounts);
      window.removeEventListener('storage', refreshCounts);
    };
  }, []);

  const allowedTabs = useMemo(
    () => getAllowedContentHubTabs((slug) => authService.canAccessTab(slug)),
    []
  );

  const effectiveActiveTab: ContentHubTabId = useMemo(() => {
    if (allowedTabs.some((t) => t.id === activeTab)) return activeTab;
    return allowedTabs[0]?.id || 'awareness';
  }, [allowedTabs, activeTab]);

  const canAccessPages =
    authService.canAccessTab('pages') || authService.canAccessTab('page-builder');
  const canAccessMenus = authService.canAccessTab('menus');
  const effectivePagesSubTab: PagesMenusSubTab =
    pagesSubTab === 'menus' && canAccessMenus
      ? 'menus'
      : canAccessPages
        ? 'pages'
        : 'menus';

  const activeTickerCount = useMemo(
    () =>
      newsTickerItems.filter((i) => i.is_active !== false && i.is_visible !== false).length,
    [newsTickerItems]
  );

  const quickStats = [
    {
      id: 'awareness' as ContentHubTabId,
      label: 'المواد الإعلامية',
      value: awarenessArticles.length,
      sub: 'مقالات، فيديو، بودكاست، إنفوجرافيك',
      icon: BookOpen,
      iconBg: 'bg-blue-50 text-blue-700 border-blue-200',
    },
    {
      id: 'news-ticker' as ContentHubTabId,
      label: 'الأخبار',
      value: activeTickerCount,
      sub: `من أصل ${newsTickerItems.length} خبر وتنبيه`,
      icon: Newspaper,
      iconBg: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    {
      id: 'categories' as ContentHubTabId,
      label: 'التصنيفات',
      value: unifiedCategoriesCount,
      sub: 'المصدر المركزي المربوط بكل الأقسام',
      icon: Tags,
      iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      id: 'pages-menus' as ContentHubTabId,
      label: 'الصفحات',
      value: pagesCount,
      sub: 'صفحات وقوائم المنصة',
      icon: FileText,
      iconBg: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      id: 'media' as ContentHubTabId,
      label: 'الوسائط',
      value: mediaCount,
      sub: 'الصور، الفيديو، الصوت والمستندات',
      icon: ImageIcon,
      iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
  ];

  const isTabAllowed = (tabId: ContentHubTabId) => allowedTabs.some((t) => t.id === tabId);

  return (
    <div className="space-y-5 text-right w-full max-w-full" dir="rtl">
      {/* 1. رأس مركز المحتوى والإعلام */}
      <div className="bg-gradient-to-l from-[#062468] via-[#083494] to-[#0956e8] rounded-3xl p-5 sm:p-6 text-white shadow-sm border border-blue-400/25">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
              <Layers className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
                مركز المحتوى والإعلام الموحد
              </h1>
            </div>
          </div>
        </div>

        {/* شريط الملخص والإحصائيات السريعة (5 بطاقات) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 mt-5">
          {quickStats.map((stat) => {
            const StatIcon = stat.icon;
            const clickable = isTabAllowed(stat.id);
            const activeStat = effectiveActiveTab === stat.id;
            return (
              <button
                key={stat.id}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onChangeHubState(stat.id)}
                className={`text-right p-3 sm:p-3.5 rounded-2xl border transition flex items-center justify-between gap-2.5 ${
                  activeStat
                    ? 'bg-white text-slate-900 border-white shadow-md'
                    : 'bg-white/10 hover:bg-white/15 text-white border-white/20'
                } ${clickable ? 'cursor-pointer' : 'opacity-65 cursor-default'}`}
              >
                <div className="min-w-0">
                  <span
                    className={`text-[11px] font-bold block truncate ${
                      activeStat ? 'text-slate-600' : 'text-blue-100'
                    }`}
                  >
                    {stat.label}
                  </span>
                  <span
                    className={`text-lg sm:text-xl font-black tabular-nums block mt-0.5 ${
                      activeStat ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {stat.value.toLocaleString('ar-SA')}
                  </span>
                  <span
                    className={`text-[10px] block truncate mt-0.5 ${
                      activeStat ? 'text-slate-500' : 'text-blue-100/80'
                    }`}
                  >
                    {stat.sub}
                  </span>
                </div>
                <div
                  className={`p-2 rounded-xl border shrink-0 ${
                    activeStat ? stat.iconBg : 'bg-white/15 text-amber-300 border-white/20'
                  }`}
                >
                  <StatIcon className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. شريط التبويبات الفرعية القابل للتمرير أفقياً بسلاسة على الجوال */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-xs">
        <div
          role="tablist"
          aria-label="أقسام مركز المحتوى والإعلام"
          className="flex items-center gap-1.5 overflow-x-auto scrollbar-none w-full"
        >
          {allowedTabs.map((tab) => {
            const TabIcon = HUB_TAB_ICONS[tab.id];
            const isActive = effectiveActiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChangeHubState(tab.id, tab.id === 'pages-menus' ? 'pages' : undefined, false)}
                className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-black whitespace-nowrap shrink-0 transition cursor-pointer ${
                  isActive
                    ? 'bg-[#0956e8] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <TabIcon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
                {tab.id === 'trash' && trashCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-100 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {trashCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. محتوى التبويب النشط */}
      <Suspense fallback={<HubTabFallback />}>
        {effectiveActiveTab === 'awareness' && (
          <MediaAwarenessAdminView
            onOpenUnifiedCategories={
              isTabAllowed('categories') ? () => onChangeHubState('categories') : undefined
            }
          />
        )}

        {effectiveActiveTab === 'news-ticker' && (
          <NewsTickerAdminView
            onOpenUnifiedCategories={
              isTabAllowed('categories') ? () => onChangeHubState('categories') : undefined
            }
          />
        )}

        {effectiveActiveTab === 'categories' && <ContentManager />}

        {effectiveActiveTab === 'pages-menus' && (
          <div className="space-y-4">
            {/* مبدّل فرعي واضح بين الصفحات والقوائم */}
            {(canAccessPages || canAccessMenus) && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
                  {canAccessPages && (
                    <button
                      type="button"
                      onClick={() => onChangeHubState('pages-menus', 'pages', false)}
                      className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        effectivePagesSubTab === 'pages'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Layout className="w-3.5 h-3.5" />
                      <span>الصفحات وبناء المحتوى</span>
                    </button>
                  )}
                  {canAccessMenus && (
                    <button
                      type="button"
                      onClick={() => onChangeHubState('pages-menus', 'menus', false)}
                      className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        effectivePagesSubTab === 'menus'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <MenuIcon className="w-3.5 h-3.5" />
                      <span>إدارة القوائم</span>
                    </button>
                  )}
                </div>

                <span className="text-[11px] font-semibold text-slate-500 hidden sm:inline">
                  {effectivePagesSubTab === 'menus'
                    ? 'تنظيم روابط الرأس والتذييل والقوائم التفاعلية'
                    : isPageBuilderActive
                      ? 'وضع تحرير وتصميم الصفحة الديناميكية'
                      : 'إنشاء وتعديل صفحات المنصة وربطها بالتصنيفات'}
                </span>
              </div>
            )}

            {effectivePagesSubTab === 'menus' ? (
              <MenuManager />
            ) : isPageBuilderActive ? (
              <PageBuilder
                pageId={editingPageId}
                onBack={() => onChangeHubState('pages-menus', 'pages', false, undefined)}
                onViewPublic={(slug) => onViewPublic(slug === 'home' ? '/' : `/page/${slug}`)}
              />
            ) : (
              <PagesManager
                onEditPage={(pageId) => onChangeHubState('pages-menus', 'pages', true, pageId)}
                onCreatePage={() => onChangeHubState('pages-menus', 'pages', true, undefined)}
                onViewPublic={(slug) => onViewPublic(slug === 'home' ? '/' : `/page/${slug}`)}
              />
            )}
          </div>
        )}

        {effectiveActiveTab === 'media' && <MediaManager />}
        {effectiveActiveTab === 'trash' && <TrashManagerView />}
      </Suspense>
    </div>
  );
};
