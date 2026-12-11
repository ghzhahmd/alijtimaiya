/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مزامنة أسماء الصفحات والقوائم ديناميكياً في الهيدر والتذييل والقائمة الجانبية
 */

import type { Menu, MenuItem, Page } from '../types/database';

export function normalizeNavRoutePath(url?: string | null): string {
  const raw = String(url || '').trim();
  if (!raw) return '/';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('mailto:') || raw.startsWith('tel:')) {
    return raw;
  }
  const [pathname] = raw.split('?');
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

export function buildCandidatePageUrls(slug?: string | null): string[] {
  const clean = String(slug || '').trim().replace(/^\/+|\/+$/g, '');
  if (!clean) return [];
  if (clean === 'home') return ['/'];
  return [`/page/${clean}`, `/${clean}`];
}

function updateMenuItemsTitlesForPage(
  items: ReadonlyArray<MenuItem>,
  candidateUrls: Set<string>,
  newTitle: string,
  nowIso: string
): { items: MenuItem[]; changed: boolean } {
  let changed = false;
  const next = items.map((item) => {
    const itemPath = normalizeNavRoutePath(item.url);
    let updatedItem = item;

    if (candidateUrls.has(itemPath) && item.title !== newTitle) {
      changed = true;
      updatedItem = {
        ...updatedItem,
        title: newTitle,
        updated_at: nowIso,
      };
    }

    if (Array.isArray(item.children) && item.children.length > 0) {
      const childRes = updateMenuItemsTitlesForPage(item.children, candidateUrls, newTitle, nowIso);
      if (childRes.changed) {
        changed = true;
        updatedItem = {
          ...updatedItem,
          children: childRes.items,
        };
      }
    }

    return updatedItem;
  });

  return { items: next, changed };
}

export function syncMenusWithPageRename(
  menus: ReadonlyArray<Menu>,
  pageSlug: string,
  newTitle: string,
  nowIso: string = new Date().toISOString()
): { menus: Menu[]; updatedMenus: Menu[]; changed: boolean } {
  const cleanTitle = String(newTitle || '').trim();
  const candidates = new Set(buildCandidatePageUrls(pageSlug));
  if (!cleanTitle || candidates.size === 0) {
    return { menus: [...menus], updatedMenus: [], changed: false };
  }

  let anyChanged = false;
  const updatedMenus: Menu[] = [];
  const nextMenus = menus.map((menu) => {
    const res = updateMenuItemsTitlesForPage(menu.items || [], candidates, cleanTitle, nowIso);
    if (!res.changed) return menu;
    anyChanged = true;
    const nextMenu: Menu = {
      ...menu,
      items: res.items,
      updated_at: nowIso,
    };
    updatedMenus.push(nextMenu);
    return nextMenu;
  });

  return { menus: nextMenus, updatedMenus, changed: anyChanged };
}

export function buildActiveUrlTitleMap(
  headerItems: ReadonlyArray<Pick<MenuItem, 'title' | 'url' | 'is_active' | 'children'>>,
  footerItems: ReadonlyArray<Pick<MenuItem, 'title' | 'url' | 'is_active' | 'children'>>,
  pages: ReadonlyArray<Pick<Page, 'slug' | 'title' | 'status'>>
): Map<string, string> {
  const map = new Map<string, string>();

  for (const page of pages || []) {
    if (!page?.slug || !page?.title?.trim() || page.status === 'archived') continue;
    for (const url of buildCandidatePageUrls(page.slug)) {
      map.set(normalizeNavRoutePath(url), page.title.trim());
    }
  }

  const collectMenu = (items: ReadonlyArray<Pick<MenuItem, 'title' | 'url' | 'is_active' | 'children'>>) => {
    for (const item of items) {
      if (item.is_active === false) continue;
      if (item.url && item.title?.trim()) {
        map.set(normalizeNavRoutePath(item.url), item.title.trim());
      }
      if (Array.isArray(item.children) && item.children.length > 0) {
        collectMenu(item.children);
      }
    }
  };

  // Footer items apply before Header so Header custom names win on shared header routes
  collectMenu(footerItems || []);
  collectMenu(headerItems || []);

  return map;
}

export function resolveMenuTreeItems(
  items: ReadonlyArray<MenuItem>,
  pages: ReadonlyArray<Pick<Page, 'slug' | 'title' | 'status'>>
): Array<Pick<MenuItem, 'id' | 'title' | 'url' | 'target'> & { children?: MenuItem[] }> {
  const pageTitleMap = new Map<string, string>();
  for (const page of pages || []) {
    if (!page?.slug || !page?.title?.trim() || page.status === 'archived') continue;
    for (const url of buildCandidatePageUrls(page.slug)) {
      pageTitleMap.set(normalizeNavRoutePath(url), page.title.trim());
    }
  }

  const mapNode = (item: MenuItem): MenuItem | null => {
    if (item.is_active === false) return null;
    const normUrl = normalizeNavRoutePath(item.url);
    const resolvedChildren = Array.isArray(item.children)
      ? (item.children.map(mapNode).filter(Boolean) as MenuItem[])
      : undefined;

    return {
      ...item,
      title: String(item.title || '').trim() || pageTitleMap.get(normUrl) || 'رابط',
      ...(resolvedChildren && resolvedChildren.length > 0 ? { children: resolvedChildren } : {}),
    };
  };

  return (items || [])
    .slice()
    .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
    .map(mapNode)
    .filter(Boolean) as MenuItem[];
}

export interface FooterNavLinkItem {
  label: string;
  path: string;
  target?: '_self' | '_blank';
}

export function isAdminFooterRoute(path?: string | null, label?: string | null): boolean {
  const norm = normalizeNavRoutePath(path).toLowerCase();
  if (norm === '/admin' || norm.startsWith('/admin/') || norm.startsWith('/admin?')) {
    return true;
  }
  const cleanLabel = String(label || '').trim();
  return cleanLabel === 'لوحة الإدارة';
}

export function resolveDynamicFooterLinks(
  footerMenu: Menu | null | undefined,
  headerMenu: Menu | null | undefined,
  pages: ReadonlyArray<Pick<Page, 'slug' | 'title' | 'status'>>,
  defaultLinks: ReadonlyArray<FooterNavLinkItem>
): FooterNavLinkItem[] {
  const flattenActive = (items: ReadonlyArray<MenuItem> | undefined): FooterNavLinkItem[] => {
    const out: FooterNavLinkItem[] = [];
    const sorted = (items || [])
      .slice()
      .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
    for (const item of sorted) {
      if (item.is_active === false) continue;
      if (item.url && item.title?.trim() && !isAdminFooterRoute(item.url, item.title)) {
        out.push({
          label: item.title.trim(),
          path: item.url,
          target: item.target,
        });
      }
      if (Array.isArray(item.children)) {
        for (const child of item.children) {
          if (
            child.is_active !== false &&
            child.url &&
            child.title?.trim() &&
            !isAdminFooterRoute(child.url, child.title)
          ) {
            out.push({ label: child.title.trim(), path: child.url, target: child.target });
          }
        }
      }
    }
    return out;
  };

  // 1. إذا كانت قائمة التذييل مفعّلة وبها روابط في إدارة القوائم -> اعتمدها أولاً مع استبعاد روابط لوحة الإدارة العامة
  const footerMenuLinks = flattenActive(footerMenu?.items);
  if (footerMenuLinks.length > 0) {
    return footerMenuLinks;
  }

  // 2. وإلا دمج الأسماء المعدلة من قائمة الهيدر والصفحات مع الروابط الافتراضية
  const titleMap = buildActiveUrlTitleMap(headerMenu?.items || [], [], pages);
  const seen = new Set<string>();
  const resolved: FooterNavLinkItem[] = defaultLinks
    .filter((link) => !isAdminFooterRoute(link.path, link.label))
    .map((link) => {
      const norm = normalizeNavRoutePath(link.path);
      seen.add(norm);
      return {
        label: titleMap.get(norm) || link.label,
        path: link.path,
      };
    });

  for (const hItem of flattenActive(headerMenu?.items)) {
    const norm = normalizeNavRoutePath(hItem.path);
    if (!seen.has(norm) && !isAdminFooterRoute(hItem.path, hItem.label)) {
      seen.add(norm);
      resolved.push(hItem);
    }
  }

  return resolved;
}
