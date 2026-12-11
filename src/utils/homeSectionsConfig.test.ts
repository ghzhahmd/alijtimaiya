import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HOME_SECTIONS_ORDER,
  isMediaContentTypeVisible,
  moveHomeSectionByStep,
  normalizeHomeSectionsOrder,
  reorderHomeSectionIds,
} from './homeSectionsConfig';

describe('homeSectionsConfig', () => {
  it('normalizes partial or unknown orders and preserves all canonical sections', () => {
    const normalized = normalizeHomeSectionsOrder(['volunteering', 'unknown_xyz', 'volunteering', 'metrics']);
    assert.equal(normalized[0], 'volunteering');
    assert.equal(normalized[1], 'metrics');
    assert.equal(normalized.length, DEFAULT_HOME_SECTIONS_ORDER.length);
    assert.equal(new Set(normalized).size, DEFAULT_HOME_SECTIONS_ORDER.length);
  });

  it('moves sections up/down and reorders cleanly by drag source/target', () => {
    const movedUp = moveHomeSectionByStep(DEFAULT_HOME_SECTIONS_ORDER, 'news_events', 'up');
    assert.equal(movedUp[1], 'news_events');
    assert.equal(movedUp[2], 'featured_news');

    const dragged = reorderHomeSectionIds(DEFAULT_HOME_SECTIONS_ORDER, 'achievements', 'showcase');
    assert.equal(dragged[3], 'achievements');
    assert.equal(dragged.length, DEFAULT_HOME_SECTIONS_ORDER.length);
  });

  it('evaluates Media sub-section visibility flags correctly', () => {
    assert.equal(isMediaContentTypeVisible('article', { show_media_sub_articles: false }), false);
    assert.equal(isMediaContentTypeVisible('podcast', { show_media_sub_podcast: true }), true);
    assert.equal(isMediaContentTypeVisible('infographic', { show_media_sub_infographics: false }), false);
    assert.equal(isMediaContentTypeVisible('video', {}), true);
  });
});
