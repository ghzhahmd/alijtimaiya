import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveContentTypeDisplayMeta,
  resolveVisibleContentTypeStrips,
} from './contentTypeHelpers';
import type { AwarenessArticle, ContentTypeItem } from '../types/phase2';

const baseTypes: ContentTypeItem[] = [
  { id: 'ct-article', key: 'article', name: 'مقالات وتقارير', icon: 'BookOpen', isVisible: true, orderIndex: 1 },
  { id: 'ct-video', key: 'video', name: 'مرئيات', icon: 'Video', isVisible: false, orderIndex: 2 },
  { id: 'ct-research', key: 'research', name: 'بحوث ودراسات', icon: 'FileText', isVisible: true, orderIndex: 3 },
];

const sampleArticles = [
  { id: 'a1', type: 'article', title: 'مقال 1', is_published: true },
  { id: 'a2', type: 'video', title: 'فيديو 1', is_published: true },
  { id: 'a3', type: 'research', title: 'بحث علمي 1', is_published: true },
] as AwarenessArticle[];

test('resolveContentTypeDisplayMeta prioritizes edited Arabic names over legacy defaults', () => {
  const meta = resolveContentTypeDisplayMeta('article', baseTypes);
  assert.equal(meta.label, 'مقالات وتقارير');

  const customMeta = resolveContentTypeDisplayMeta('research', baseTypes);
  assert.equal(customMeta.label, 'بحوث ودراسات');
  assert.equal(customMeta.iconName, 'FileText');
});

test('resolveVisibleContentTypeStrips respects visibility, orderIndex, and custom types', () => {
  const strips = resolveVisibleContentTypeStrips(baseTypes, sampleArticles, 2);
  assert.equal(strips.length, 2);
  assert.equal(strips[0].contentType.key, 'article');
  assert.equal(strips[0].meta.label, 'مقالات وتقارير');
  assert.equal(strips[1].contentType.key, 'research');
  assert.equal(strips[1].meta.label, 'بحوث ودراسات');
  assert.equal(strips[1].articles.length, 1);
});

test('resolveVisibleContentTypeStrips groups livestream under visible video strip with video ads', () => {
  const types: ContentTypeItem[] = [
    { id: 'ct-video', key: 'video', name: 'بث ومرئيات', icon: 'Video', isVisible: true, orderIndex: 1 },
  ];
  const arts = [{ id: 'v1', type: 'livestream', title: 'بث مباشر' }] as AwarenessArticle[];
  const strips = resolveVisibleContentTypeStrips(types, arts, 1);
  assert.equal(strips.length, 1);
  assert.equal(strips[0].articles.length, 1);
  assert.equal(strips[0].includeVideoAds, true);
  assert.equal(strips[0].meta.label, 'بث ومرئيات');
});

test('resolveVisibleContentTypeStrips excludes explicit reels from regular video strip without dropping strip when reels exist', () => {
  const types: ContentTypeItem[] = [
    { id: 'ct-video', key: 'video', name: 'فيديو', icon: 'Video', isVisible: true, orderIndex: 1 },
  ];
  const arts = [
    { id: 'r1', type: 'video', title: 'ريل قصير', is_reel: true, is_published: true },
    { id: 'v1', type: 'video', title: 'تقرير مرئي', is_reel: false, is_published: true },
  ] as AwarenessArticle[];

  const mixed = resolveVisibleContentTypeStrips(types, arts, 0, 4, { reelsCount: 1 });
  assert.equal(mixed.length, 1);
  assert.deepEqual(mixed[0].articles.map((a) => a.id), ['v1']);

  const reelsOnly = resolveVisibleContentTypeStrips(types, [arts[0]], 0, 4, { reelsCount: 1 });
  assert.equal(reelsOnly.length, 1);
  assert.equal(reelsOnly[0].articles.length, 0);
});
