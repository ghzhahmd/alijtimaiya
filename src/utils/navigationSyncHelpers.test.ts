import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActiveUrlTitleMap,
  resolveDynamicFooterLinks,
  resolveMenuTreeItems,
  syncMenusWithPageRename,
} from './navigationSyncHelpers';
import type { Menu, Page } from '../types/database';

describe('navigationSyncHelpers', () => {
  it('propagates a page rename to matching menu items across menus', () => {
    const menus: Menu[] = [
      {
        id: 'menu-header',
        name: 'الرئيسية',
        location: 'header',
        is_active: true,
        items: [
          {
            id: '1',
            menu_id: 'menu-header',
            title: 'عن المنصة',
            url: '/page/about',
            target: '_self',
            sort_order: 1,
            is_active: true,
            created_at: '',
            updated_at: '',
          },
          {
            id: '2',
            menu_id: 'menu-header',
            title: 'الفرص التطوعية',
            url: '/volunteers',
            target: '_self',
            sort_order: 2,
            is_active: true,
            created_at: '',
            updated_at: '',
          },
        ],
        created_at: '',
        updated_at: '',
      },
    ];

    const res = syncMenusWithPageRename(menus, 'about', 'رؤيتنا ورسالتنا');
    assert.equal(res.changed, true);
    assert.equal(res.updatedMenus.length, 1);
    assert.equal(res.menus[0].items?.[0].title, 'رؤيتنا ورسالتنا');
    assert.equal(res.menus[0].items?.[1].title, 'الفرص التطوعية');
  });

  it('preserves explicit menu item names such as الفرص التطوعية without forced truncation', () => {
    const pages: Page[] = [];
    const resolved = resolveMenuTreeItems(
      [
        {
          id: 'v',
          menu_id: 'menu-header',
          title: 'الفرص التطوعية',
          url: '/volunteers',
          target: '_self',
          sort_order: 1,
          is_active: true,
          created_at: '',
          updated_at: '',
        },
      ],
      pages
    );
    assert.equal(resolved[0].title, 'الفرص التطوعية');
  });

  it('updates footer links and quick portal map when page or menu names change', () => {
    const pages = [{ slug: 'contact', title: 'مركز التواصل المباشر', status: 'published' as const }];
    const headerMenu: Menu = {
      id: 'h',
      name: 'H',
      location: 'header',
      is_active: true,
      items: [
        {
          id: 'i1',
          menu_id: 'h',
          title: 'مبادرات التطوع',
          url: '/volunteers',
          target: '_self',
          sort_order: 1,
          is_active: true,
          created_at: '',
          updated_at: '',
        },
      ],
      created_at: '',
      updated_at: '',
    };

    const urlMap = buildActiveUrlTitleMap(headerMenu.items || [], [], pages);
    assert.equal(urlMap.get('/volunteers'), 'مبادرات التطوع');
    assert.equal(urlMap.get('/page/contact'), 'مركز التواصل المباشر');

    const footerLinks = resolveDynamicFooterLinks(null, headerMenu, pages, [
      { label: 'الفرص التطوعية', path: '/volunteers' },
      { label: 'تواصل معنا', path: '/page/contact' },
    ]);
    assert.equal(footerLinks[0].label, 'مبادرات التطوع');
    assert.equal(footerLinks[1].label, 'مركز التواصل المباشر');
  });

  it('excludes /admin routes and لوحة الإدارة labels from public footer links while keeping public pages intact', () => {
    const footerMenu: Menu = {
      id: 'f',
      name: 'روابط المنصة',
      location: 'footer',
      is_active: true,
      items: [
        { id: 'f1', menu_id: 'f', title: 'الرئيسية', url: '/', target: '_self', sort_order: 1, is_active: true, created_at: '', updated_at: '' },
        { id: 'f2', menu_id: 'f', title: 'عن المنصة', url: '/page/about', target: '_self', sort_order: 2, is_active: true, created_at: '', updated_at: '' },
        { id: 'f3', menu_id: 'f', title: 'تواصل معنا', url: '/page/contact', target: '_self', sort_order: 3, is_active: true, created_at: '', updated_at: '' },
        { id: 'f4', menu_id: 'f', title: 'لوحة الإدارة', url: '/admin', target: '_self', sort_order: 4, is_active: true, created_at: '', updated_at: '' },
      ],
      created_at: '',
      updated_at: '',
    };

    const links = resolveDynamicFooterLinks(footerMenu, null, [], []);
    assert.deepEqual(
      links.map((item) => item.path),
      ['/', '/page/about', '/page/contact']
    );

    const fallbackLinks = resolveDynamicFooterLinks(null, null, [], [
      { label: 'الرئيسية', path: '/' },
      { label: 'لوحة الإدارة', path: '/admin' },
      { label: 'تواصل معنا', path: '/page/contact' },
    ]);
    assert.deepEqual(
      fallbackLinks.map((item) => item.path),
      ['/', '/page/contact']
    );
  });
});
