/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لتوجيه وتنظيم «مركز المحتوى والإعلام» الموحد
 * مع ضمان التوافق الكامل مع جميع الروابط والتبويبات القديمة وصلاحيات RBAC.
 */

export type ContentHubTabId =
  | 'awareness'
  | 'news-ticker'
  | 'categories'
  | 'pages-menus'
  | 'media'
  | 'trash';

export type PagesMenusSubTab = 'pages' | 'menus';

export interface ContentHubResolvedState {
  isContentHubTab: boolean;
  activeTab: ContentHubTabId;
  pagesSubTab: PagesMenusSubTab;
  isPageBuilderActive: boolean;
}

export const CONTENT_HUB_LEGACY_ADMIN_TABS: ReadonlyArray<string> = [
  'content-hub',
  'awareness',
  'news-ticker',
  'content',
  'pages',
  'page-builder',
  'menus',
  'media',
  'trash',
];

export const CONTENT_HUB_TABS: ReadonlyArray<{
  id: ContentHubTabId;
  label: string;
  shortLabel: string;
  requiredPermissionTabs: ReadonlyArray<string>;
}> = [
  {
    id: 'awareness',
    label: 'الإعلام والتوعية',
    shortLabel: 'الإعلام',
    requiredPermissionTabs: ['awareness'],
  },
  {
    id: 'news-ticker',
    label: 'شريط الأخبار والعاجل',
    shortLabel: 'شريط الأخبار',
    requiredPermissionTabs: ['news-ticker'],
  },
  {
    id: 'categories',
    label: 'التصنيفات الموحدة',
    shortLabel: 'التصنيفات',
    requiredPermissionTabs: ['content', 'awareness', 'news-ticker'],
  },
  {
    id: 'pages-menus',
    label: 'الصفحات والقوائم',
    shortLabel: 'الصفحات والقوائم',
    requiredPermissionTabs: ['pages', 'page-builder', 'menus'],
  },
  {
    id: 'media',
    label: 'مكتبة الوسائط والملفات',
    shortLabel: 'الوسائط',
    requiredPermissionTabs: ['media'],
  },
  {
    id: 'trash',
    label: 'المحذوفات (30 يوماً)',
    shortLabel: 'المحذوفات',
    requiredPermissionTabs: ['pages', 'media', 'trash'],
  },
];

export function isLegacyOrHubContentTab(tabSlug: string | null | undefined): boolean {
  if (!tabSlug) return false;
  return CONTENT_HUB_LEGACY_ADMIN_TABS.includes(tabSlug);
}

export function resolveContentHubState(
  adminTab: string | null | undefined,
  urlSection?: string | null,
  urlSub?: string | null
): ContentHubResolvedState {
  const tab = String(adminTab || '').trim();

  if (tab === 'awareness') {
    return {
      isContentHubTab: true,
      activeTab: 'awareness',
      pagesSubTab: 'pages',
      isPageBuilderActive: false,
    };
  }
  if (tab === 'news-ticker') {
    return {
      isContentHubTab: true,
      activeTab: 'news-ticker',
      pagesSubTab: 'pages',
      isPageBuilderActive: false,
    };
  }
  if (tab === 'content') {
    return {
      isContentHubTab: true,
      activeTab: 'categories',
      pagesSubTab: 'pages',
      isPageBuilderActive: false,
    };
  }
  if (tab === 'pages') {
    return {
      isContentHubTab: true,
      activeTab: 'pages-menus',
      pagesSubTab: 'pages',
      isPageBuilderActive: false,
    };
  }
  if (tab === 'page-builder') {
    return {
      isContentHubTab: true,
      activeTab: 'pages-menus',
      pagesSubTab: 'pages',
      isPageBuilderActive: true,
    };
  }
  if (tab === 'menus') {
    return {
      isContentHubTab: true,
      activeTab: 'pages-menus',
      pagesSubTab: 'menus',
      isPageBuilderActive: false,
    };
  }
  if (tab === 'media') {
    return {
      isContentHubTab: true,
      activeTab: 'media',
      pagesSubTab: 'pages',
      isPageBuilderActive: false,
    };
  }
  if (tab === 'trash') {
    return {
      isContentHubTab: true,
      activeTab: 'trash',
      pagesSubTab: 'pages',
      isPageBuilderActive: false,
    };
  }

  if (tab === 'content-hub') {
    const sec = String(urlSection || '').trim();
    const sub = String(urlSub || '').trim();
    let activeTab: ContentHubTabId = 'awareness';
    let pagesSubTab: PagesMenusSubTab = sub === 'menus' ? 'menus' : 'pages';
    let isPageBuilderActive = sub === 'builder';

    if (sec === 'news-ticker') activeTab = 'news-ticker';
    else if (sec === 'categories' || sec === 'content') activeTab = 'categories';
    else if (sec === 'pages-menus' || sec === 'pages') {
      activeTab = 'pages-menus';
    } else if (sec === 'menus') {
      activeTab = 'pages-menus';
      pagesSubTab = 'menus';
    } else if (sec === 'page-builder') {
      activeTab = 'pages-menus';
      pagesSubTab = 'pages';
      isPageBuilderActive = true;
    } else if (sec === 'media') {
      activeTab = 'media';
    } else if (sec === 'trash') {
      activeTab = 'trash';
    }

    return {
      isContentHubTab: true,
      activeTab,
      pagesSubTab,
      isPageBuilderActive,
    };
  }

  return {
    isContentHubTab: false,
    activeTab: 'awareness',
    pagesSubTab: 'pages',
    isPageBuilderActive: false,
  };
}

export function buildContentHubSearchParams(
  activeTab: ContentHubTabId,
  pagesSubTab: PagesMenusSubTab = 'pages',
  isPageBuilderActive: boolean = false
): string {
  const params = new URLSearchParams();
  params.set('tab', 'content-hub');
  params.set('section', activeTab);
  if (activeTab === 'pages-menus') {
    if (isPageBuilderActive) {
      params.set('sub', 'builder');
    } else if (pagesSubTab === 'menus') {
      params.set('sub', 'menus');
    }
  }
  return `/admin?${params.toString()}`;
}

export function getAllowedContentHubTabs(canAccessTabFn: (tabSlug: string) => boolean) {
  return CONTENT_HUB_TABS.filter((tab) =>
    tab.requiredPermissionTabs.some((permTab) => canAccessTabFn(permTab))
  );
}
