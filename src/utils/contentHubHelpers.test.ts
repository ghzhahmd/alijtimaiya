/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContentHubSearchParams,
  getAllowedContentHubTabs,
  isLegacyOrHubContentTab,
  resolveContentHubState,
} from './contentHubHelpers';

test('legacy admin content tabs map cleanly into ContentHub tabs', () => {
  assert.equal(isLegacyOrHubContentTab('content-hub'), true);
  assert.equal(isLegacyOrHubContentTab('awareness'), true);
  assert.equal(isLegacyOrHubContentTab('news-ticker'), true);
  assert.equal(isLegacyOrHubContentTab('projects'), false);

  assert.deepEqual(resolveContentHubState('awareness'), {
    isContentHubTab: true,
    activeTab: 'awareness',
    pagesSubTab: 'pages',
    isPageBuilderActive: false,
  });

  assert.deepEqual(resolveContentHubState('news-ticker'), {
    isContentHubTab: true,
    activeTab: 'news-ticker',
    pagesSubTab: 'pages',
    isPageBuilderActive: false,
  });

  assert.deepEqual(resolveContentHubState('content'), {
    isContentHubTab: true,
    activeTab: 'categories',
    pagesSubTab: 'pages',
    isPageBuilderActive: false,
  });

  assert.deepEqual(resolveContentHubState('menus'), {
    isContentHubTab: true,
    activeTab: 'pages-menus',
    pagesSubTab: 'menus',
    isPageBuilderActive: false,
  });

  assert.deepEqual(resolveContentHubState('page-builder'), {
    isContentHubTab: true,
    activeTab: 'pages-menus',
    pagesSubTab: 'pages',
    isPageBuilderActive: true,
  });
});

test('content-hub section params and URL builder round-trip properly', () => {
  const url1 = buildContentHubSearchParams('categories');
  assert.equal(url1, '/admin?tab=content-hub&section=categories');

  const url2 = buildContentHubSearchParams('pages-menus', 'menus', false);
  assert.equal(url2, '/admin?tab=content-hub&section=pages-menus&sub=menus');

  const resolved2 = resolveContentHubState('content-hub', 'pages-menus', 'menus');
  assert.equal(resolved2.activeTab, 'pages-menus');
  assert.equal(resolved2.pagesSubTab, 'menus');
  assert.equal(resolved2.isPageBuilderActive, false);
});

test('getAllowedContentHubTabs filters tabs according to user RBAC permissions', () => {
  const campaignsOfficerAllowed = ['overview', 'news-ticker', 'campaigns', 'donations', 'awareness', 'ad-manager'];
  const tabs = getAllowedContentHubTabs((slug) => campaignsOfficerAllowed.includes(slug));
  assert.deepEqual(
    tabs.map((t) => t.id),
    ['awareness', 'news-ticker', 'categories']
  );
});
