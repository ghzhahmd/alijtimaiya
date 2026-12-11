/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LOGO_BRAND_COLORS,
  applyBrandThemeVariables,
  resolveEffectiveAccentColor,
  resolveEffectivePrimaryColor,
} from './brandTheme';

test('resolveEffectivePrimaryColor returns exact logo royal blue #0956e8 for defaults and invalid values', () => {
  assert.equal(resolveEffectivePrimaryColor(undefined), '#0956e8');
  assert.equal(resolveEffectivePrimaryColor(''), '#0956e8');
  assert.equal(resolveEffectivePrimaryColor('#0d5cde'), '#0956e8');
  assert.equal(resolveEffectivePrimaryColor('#0D5CDE'), '#0956e8');
  assert.equal(resolveEffectivePrimaryColor('not-a-color'), '#0956e8');
  assert.equal(resolveEffectivePrimaryColor('#123456'), '#123456');
});

test('resolveEffectiveAccentColor preserves valid gold/custom accent and falls back safely', () => {
  assert.equal(resolveEffectiveAccentColor(undefined), LOGO_BRAND_COLORS.GOLD);
  assert.equal(resolveEffectiveAccentColor('#d49f2a'), '#d49f2a');
  assert.equal(resolveEffectiveAccentColor('bad'), LOGO_BRAND_COLORS.GOLD);
});

test('applyBrandThemeVariables sets --brand-blue and Tailwind --color-blue-* tokens from #0956e8', () => {
  const props = new Map<string, string>();
  const removed = new Set<string>();
  const fakeStyle = {
    setProperty: (k: string, v: string) => {
      props.set(k, v);
      removed.delete(k);
    },
    removeProperty: (k: string) => {
      props.delete(k);
      removed.add(k);
    },
  };

  const res = applyBrandThemeVariables(fakeStyle, '#0d5cde', '#c59b27');
  assert.equal(res.primary, '#0956e8');
  assert.equal(LOGO_BRAND_COLORS.BLUE_MID, '#0742b5');
  assert.equal(LOGO_BRAND_COLORS.BLUE_DEEP, '#06328a');
  assert.equal(LOGO_BRAND_COLORS.BLUE_SURFACE, '#05276b');
  assert.equal(props.get('--brand-blue'), '#0956e8');
  assert.equal(props.get('--brand-blue-mid'), '#0742b5');
  assert.equal(props.get('--brand-blue-deep'), '#06328a');
  assert.equal(props.get('--color-blue-600'), '#0956e8');
  assert.ok(props.get('--color-blue-700')?.includes('#0956e8'));
  assert.equal(removed.has('--color-amber-500'), true);
});
