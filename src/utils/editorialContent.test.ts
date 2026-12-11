import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateEditorialReadingMinutes,
  extractPlainTextFromEditorial,
  normalizePlainExcerpt,
  parseEditorialContent,
} from './editorialContent';

test('parseEditorialContent parses Markdown headings without confusing #hashtags', () => {
  const raw = [
    '# المحور الرئيسي',
    '## الركيزة الأولى للنهضة',
    '### تفاصيل فرعية',
    'فلا تقرأ #الكونفوشيوسية بوصفها عقيدة تبحث فيما وراء الطبيعة.',
  ].join('\n\n');

  const blocks = parseEditorialContent(raw);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].kind, 'heading');
  assert.equal(blocks[0].level, 1);
  assert.equal(blocks[0].text, 'المحور الرئيسي');
  assert.equal(blocks[1].kind, 'heading');
  assert.equal(blocks[1].level, 2);
  assert.equal(blocks[2].kind, 'heading');
  assert.equal(blocks[2].level, 3);
  assert.equal(blocks[3].kind, 'paragraph');
  assert.match(blocks[3].text, /#الكونفوشيوسية/);
});

test('parseEditorialContent parses >, [quote]...[/quote], and standalone quoted paragraphs as pull-quotes while preserving inline quotes inside prose', () => {
  const raw = [
    '> ليست الأوطان حجارة تُرص ولا شرائع تُسن في الفراغ.',
    '[quote]صلاح العمران يبدأ من تهذيب النفس واستقامة الضمير.[/quote]',
    '«إنما الأمم الأخلاق ما بقيت فإن هم ذهبت أخلاقهم ذهبوا»',
    'وحينما نتأمل هذا الإرث ندرك أن "الحكمة ضالة المؤمن" فقد سبق الإسلام إليها.',
  ].join('\n\n');

  const blocks = parseEditorialContent(raw);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].kind, 'quote');
  assert.equal(blocks[0].text, 'ليست الأوطان حجارة تُرص ولا شرائع تُسن في الفراغ.');
  assert.equal(blocks[1].kind, 'quote');
  assert.equal(blocks[1].text, 'صلاح العمران يبدأ من تهذيب النفس واستقامة الضمير.');
  assert.equal(blocks[2].kind, 'quote');
  assert.equal(blocks[2].text, 'إنما الأمم الأخلاق ما بقيت فإن هم ذهبت أخلاقهم ذهبوا');
  assert.equal(blocks[3].kind, 'paragraph');
  assert.match(blocks[3].text, /الحكمة ضالة المؤمن/);
});

test('parseEditorialContent detects standalone Arabic subheadings and supports al_editorial_v1 JSON', () => {
  const plain = [
    'أولاً: تهذيب الذات',
    'تبدأ الإصلاحات الحقيقية من تربية الضمير الفردي قبل سن الأنظمة.',
    'ركائز المجتمع المتماسك:',
    'يقوم البنيان الاجتماعي على الثقة المتبادلة والتكافل.',
  ].join('\n\n');

  const blocks = parseEditorialContent(plain);
  assert.equal(blocks[0].kind, 'heading');
  assert.equal(blocks[0].text, 'أولاً: تهذيب الذات');
  assert.equal(blocks[1].kind, 'paragraph');
  assert.equal(blocks[2].kind, 'heading');
  assert.equal(blocks[2].text, 'ركائز المجتمع المتماسك');
  assert.equal(blocks[3].kind, 'paragraph');

  const jsonContent = JSON.stringify({
    format: 'al_editorial_v1',
    blocks: [
      { id: '1', kind: 'heading', text: 'مقدمة تمهيدية' },
      { id: '2', kind: 'quote', text: '«العدل أساس الملك»' },
      { id: '3', kind: 'paragraph', text: 'فقرة تحليلية كاملة.' },
    ],
  });
  const parsedJson = parseEditorialContent(jsonContent);
  assert.equal(parsedJson.length, 3);
  assert.equal(parsedJson[0].kind, 'heading');
  assert.equal(parsedJson[1].kind, 'quote');
  assert.equal(parsedJson[1].text, 'العدل أساس الملك');
  assert.equal(
    extractPlainTextFromEditorial(jsonContent, { preserveMarkup: true }),
    '## مقدمة تمهيدية\n\n> العدل أساس الملك\n\nفقرة تحليلية كاملة.'
  );
});

test('estimateEditorialReadingMinutes calculates accurate word count and Arabic labels', () => {
  const shortEst = estimateEditorialReadingMinutes('سطر قصير للمقال', 'موجز');
  assert.equal(shortEst.minutes, 1);
  assert.equal(shortEst.label, 'دقيقة واحدة للقراءة');

  const mediumWords = Array.from({ length: 360 }, () => 'كلمة').join(' ');
  const twoMinEst = estimateEditorialReadingMinutes(mediumWords);
  assert.equal(twoMinEst.minutes, 2);
  assert.equal(twoMinEst.label, 'دقيقتان للقراءة');

  const longWords = Array.from({ length: 550 }, () => 'العمران').join(' ');
  const multiMinEst = estimateEditorialReadingMinutes(longWords);
  assert.equal(multiMinEst.minutes, 4);
  assert.match(multiMinEst.label, /دقائق للقراءة/);
});

test('normalizePlainExcerpt keeps standalone quote characters intact cleanly', () => {
  assert.equal(normalizePlainExcerpt('"الحكمة ضالة المؤمن"'), '"الحكمة ضالة المؤمن"');
  assert.equal(
    normalizePlainExcerpt('ليست الأوطان حجارة ترص\\nومن هذا اليقين.'),
    'ليست الأوطان حجارة ترص\nومن هذا اليقين.'
  );
});
