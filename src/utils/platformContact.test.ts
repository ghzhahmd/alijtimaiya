/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePlatformAddress,
  normalizePlatformEmail,
  normalizePlatformUrl,
  OFFICIAL_PLATFORM_ADDRESS,
  OFFICIAL_PLATFORM_COUNTRY,
  OFFICIAL_PLATFORM_EMAIL,
  OFFICIAL_PLATFORM_PHONE,
  OFFICIAL_PLATFORM_URL,
  resolvePlatformContactInfo,
} from './platformContact';

test('normalizePlatformEmail maps legacy platform emails to official info@alijtimaiya.com while preserving custom domains', () => {
  assert.equal(normalizePlatformEmail('alljtimaiya@gmail.com'), OFFICIAL_PLATFORM_EMAIL);
  assert.equal(normalizePlatformEmail('ALLJTIMAIYA@GMAIL.COM'), OFFICIAL_PLATFORM_EMAIL);
  assert.equal(normalizePlatformEmail('alijtimaiya@gmail.com'), OFFICIAL_PLATFORM_EMAIL);
  assert.equal(normalizePlatformEmail('contact@alijtimaiah.org'), OFFICIAL_PLATFORM_EMAIL);
  assert.equal(normalizePlatformEmail('info@alijtimaiah.org'), OFFICIAL_PLATFORM_EMAIL);
  assert.equal(normalizePlatformEmail(''), OFFICIAL_PLATFORM_EMAIL);
  assert.equal(normalizePlatformEmail(null), OFFICIAL_PLATFORM_EMAIL);
  assert.equal(normalizePlatformEmail('info@custom-org.org'), 'info@custom-org.org');
});

test('normalizePlatformUrl normalizes legacy domains to https://alijtimaiya.com', () => {
  assert.equal(OFFICIAL_PLATFORM_URL, 'https://alijtimaiya.com');
  assert.equal(normalizePlatformUrl(''), OFFICIAL_PLATFORM_URL);
  assert.equal(normalizePlatformUrl('https://alijtimaiah.org'), OFFICIAL_PLATFORM_URL);
  assert.equal(normalizePlatformUrl('https://www.alijtimaiya.org/news-events?p=1'), 'https://alijtimaiya.com/news-events?p=1');
  assert.equal(normalizePlatformUrl('https://al-ejtimaiya.vercel.app/media/7'), 'https://alijtimaiya.com/media/7');
  assert.equal(normalizePlatformUrl('https://partner.example.org/page'), 'https://partner.example.org/page');
});

test('normalizePlatformAddress defaults empty or generic placeholder to Marib temporary headquarters', () => {
  assert.equal(normalizePlatformAddress(''), OFFICIAL_PLATFORM_ADDRESS);
  assert.equal(normalizePlatformAddress('المقر الإداري المعتمد'), OFFICIAL_PLATFORM_ADDRESS);
  assert.equal(normalizePlatformAddress('مأرب (مؤقتاً)'), 'مأرب (مؤقتاً)');
  assert.equal(normalizePlatformAddress('عدن - خور مكسر'), 'عدن - خور مكسر');
});

test('resolvePlatformContactInfo resolves ordered fields cleanly', () => {
  const resolved = resolvePlatformContactInfo({
    email: 'alljtimaiya@gmail.com',
    address: '',
    phone: '',
  });
  assert.deepEqual(resolved, {
    country: OFFICIAL_PLATFORM_COUNTRY,
    address: OFFICIAL_PLATFORM_ADDRESS,
    email: OFFICIAL_PLATFORM_EMAIL,
    phone: OFFICIAL_PLATFORM_PHONE,
  });
});
