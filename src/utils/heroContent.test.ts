import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCloudSiteSettingsValue, resolveHeroTexts } from './heroContent.js';

test('resolveHeroTexts hides empty, whitespace-only, null, and undefined texts without fallback', () => {
  const empty = resolveHeroTexts({
    hero_title: '',
    hero_subtitle: '   ',
    hero_description: null,
    show_hero_description: true,
  });

  assert.equal(empty.showTitle, false);
  assert.equal(empty.title, '');
  assert.equal(empty.showSubtitle, false);
  assert.equal(empty.subtitle, '');
  assert.equal(empty.showDescription, false);
  assert.equal(empty.description, '');
  assert.equal(empty.hasAnyText, false);

  const missing = resolveHeroTexts(undefined);
  assert.equal(missing.hasAnyText, false);
});

test('resolveHeroTexts shows trimmed non-empty texts and respects show_hero_description=false', () => {
  const active = resolveHeroTexts({
    hero_title: '  الاجتماعية  ',
    hero_subtitle: ' رؤية واضحة ',
    hero_description: ' وصف المنصة ',
    show_hero_description: true,
  });

  assert.equal(active.showTitle, true);
  assert.equal(active.title, 'الاجتماعية');
  assert.equal(active.showSubtitle, true);
  assert.equal(active.subtitle, 'رؤية واضحة');
  assert.equal(active.showDescription, true);
  assert.equal(active.description, 'وصف المنصة');
  assert.equal(active.hasAnyText, true);

  const hiddenDesc = resolveHeroTexts({
    hero_title: 'الاجتماعية',
    hero_subtitle: '',
    hero_description: 'وصف محفوظ',
    show_hero_description: false,
  });

  assert.equal(hiddenDesc.showTitle, true);
  assert.equal(hiddenDesc.showSubtitle, false);
  assert.equal(hiddenDesc.showDescription, false);
  assert.equal(hiddenDesc.hasAnyText, true);
});

test('mergeCloudSiteSettingsValue applies shared site_name_color and preserves intentionally empty hero texts', () => {
  const baseDefaults = {
    name: 'الاجتماعية',
    site_name_color: '#0f172a',
    hero_title: 'الاجتماعية',
    hero_subtitle: 'الشعار الافتراضي',
    hero_description: 'الوصف الافتراضي',
  };

  const merged = mergeCloudSiteSettingsValue(baseDefaults, [
    {
      key: 'general',
      updated_at: '2026-12-02T17:00:00.000Z',
      value: {
        site_name_color: '#0f172a',
        hero_subtitle: 'الشعار الافتراضي',
      },
    },
    {
      id: '7f7519f5-9c72-4ca9-a0a8-3799ee121f14',
      key: 'platform_identity',
      updated_at: '2026-12-02T17:05:00.000Z',
      value: {
        site_name_color: '#c59b27',
        hero_title: 'الاجتماعية',
        hero_subtitle: '',
        hero_description: '',
      },
    },
  ]);

  assert.equal(merged.mergedValue.site_name_color, '#c59b27');
  assert.equal(merged.mergedValue.hero_title, 'الاجتماعية');
  assert.equal(merged.mergedValue.hero_subtitle, '');
  assert.equal(merged.mergedValue.hero_description, '');
  assert.equal(merged.id, '7f7519f5-9c72-4ca9-a0a8-3799ee121f14');
  assert.equal(merged.updated_at, '2026-12-02T17:05:00.000Z');
});
