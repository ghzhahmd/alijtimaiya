import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_SECTIONS_META, normalizeLegacySectionTitle, resolveHomeSectionTitle } from './sectionTitleStyle';

test('HOME_SECTIONS_META exposes updated section titles', () => {
  const byKey = new Map(HOME_SECTIONS_META.map((item) => [item.key, item.defaultTitle]));
  assert.equal(byKey.get('showcase'), 'المشاريع والمبادرات');
  assert.equal(byKey.get('productive_families'), 'سوق الاجتماعية');
  assert.equal(byKey.get('metrics'), 'عدادات الأثر');
  assert.equal(byKey.get('volunteering'), 'الفرص');
  assert.equal(byKey.get('events'), 'فعاليات وأنشطة قادمة');
  assert.equal(byKey.get('partners'), 'شركاؤنا');
});

test('normalizeLegacySectionTitle maps old stored defaults to new titles while preserving custom overrides', () => {
  assert.equal(
    normalizeLegacySectionTitle('showcase', 'المشاريع، المبادرات، والحملات الاجتماعية', 'المشاريع والمبادرات'),
    'المشاريع والمبادرات'
  );
  assert.equal(
    normalizeLegacySectionTitle('productive_families', 'سوق الاجتماعية ودعم الأسر المنتجة', 'سوق الاجتماعية'),
    'سوق الاجتماعية'
  );
  assert.equal(
    normalizeLegacySectionTitle('metrics', 'عدادات الأثر الرقمية المعتمدة', 'عدادات الأثر'),
    'عدادات الأثر'
  );
  assert.equal(
    normalizeLegacySectionTitle('volunteering', 'الفرص التطوعية', 'الفرص'),
    'الفرص'
  );
  assert.equal(
    normalizeLegacySectionTitle('events', 'الفعاليات والبرامج المجتمعية', 'فعاليات وأنشطة قادمة'),
    'فعاليات وأنشطة قادمة'
  );
  assert.equal(
    normalizeLegacySectionTitle('partners', 'شركاؤنا في المسيرة', 'شركاؤنا'),
    'شركاؤنا'
  );
  assert.equal(
    normalizeLegacySectionTitle('showcase', 'مبادراتنا الخاصة', 'المشاريع والمبادرات'),
    'مبادراتنا الخاصة'
  );
});

test('resolveHomeSectionTitle handles undefined and legacy section_titles_style entries', () => {
  const resolved = resolveHomeSectionTitle(
    {
      section_titles_style: {
        partners: { text: 'شركاؤنا في المسيرة', color: '#112233' },
      },
    },
    'partners',
    'شركاؤنا'
  );
  assert.equal(resolved.text, 'شركاؤنا');
  assert.equal(resolved.style.color, '#112233');
});
