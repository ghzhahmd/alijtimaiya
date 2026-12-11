import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeRichText } from './richTextParser';

test('tokenizeRichText highlights https URLs and preserves trailing Arabic punctuation', () => {
  const tokens = tokenizeRichText('زوروا منصتنا https://alijtimaiya.com/about، وشاركوا معنا.');
  assert.deepEqual(tokens, [
    { type: 'text', value: 'زوروا منصتنا ' },
    { type: 'url', value: 'https://alijtimaiya.com/about', href: 'https://alijtimaiya.com/about' },
    { type: 'text', value: '، وشاركوا معنا.' },
  ]);
});

test('tokenizeRichText upgrades www. links to https:// href cleanly', () => {
  const tokens = tokenizeRichText('التفاصيل في www.example.org/test?x=1.');
  assert.deepEqual(tokens, [
    { type: 'text', value: 'التفاصيل في ' },
    { type: 'url', value: 'www.example.org/test?x=1', href: 'https://www.example.org/test?x=1' },
    { type: 'text', value: '.' },
  ]);
});

test('tokenizeRichText extracts Arabic and English hashtags cleanly', () => {
  const tokens = tokenizeRichText('مبادرة #التكافل_الاجتماعي و #Social_Impact اليوم');
  assert.deepEqual(tokens, [
    { type: 'text', value: 'مبادرة ' },
    { type: 'hashtag', value: '#التكافل_الاجتماعي' },
    { type: 'text', value: ' و ' },
    { type: 'hashtag', value: '#Social_Impact' },
    { type: 'text', value: ' اليوم' },
  ]);
});

test('tokenizeRichText does not split URL fragment as a separate hashtag', () => {
  const tokens = tokenizeRichText('الرابط https://example.com/page#section للتفاصيل');
  assert.deepEqual(tokens, [
    { type: 'text', value: 'الرابط ' },
    { type: 'url', value: 'https://example.com/page#section', href: 'https://example.com/page#section' },
    { type: 'text', value: ' للتفاصيل' },
  ]);
});
