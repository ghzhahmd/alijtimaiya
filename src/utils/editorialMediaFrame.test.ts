import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isYouTube4x3LetterboxThumb,
  resolveAdaptiveMediaFrame,
  resolveEditorialMediaClasses,
} from './editorialMediaFrame';

test('resolveAdaptiveMediaFrame classifies landscape images (>= 1.25) cleanly', () => {
  const hd = resolveAdaptiveMediaFrame(1920, 1080);
  assert.equal(hd.orientation, 'landscape');
  assert.equal(hd.containerAspectClass, 'aspect-[16/10]');
  assert.equal(hd.objectPositionClass, 'object-[50%_20%]');

  const threshold = resolveAdaptiveMediaFrame(1250, 1000);
  assert.equal(threshold.orientation, 'landscape');
  assert.equal(threshold.containerAspectClass, 'aspect-[16/10]');
});

test('resolveAdaptiveMediaFrame adapts square and portrait images (< 1.25) without cropping heads or bottom captions', () => {
  const square = resolveAdaptiveMediaFrame(1080, 1080);
  assert.equal(square.orientation, 'square');
  assert.match(square.containerAspectClass, /aspect-square/);
  assert.match(square.containerAspectClass, /max-h-\[460px\]/);
  assert.equal(square.objectPositionClass, 'object-[50%_15%]');

  const portrait = resolveAdaptiveMediaFrame(864, 1080);
  assert.equal(portrait.orientation, 'portrait');
  assert.match(portrait.containerAspectClass, /aspect-\[4\/5\]/);
  assert.match(portrait.containerAspectClass, /max-h-\[460px\]/);
  assert.equal(portrait.objectPositionClass, 'object-[50%_15%]');
});

test('resolveEditorialMediaClasses supports grid and responsive-grid modes cleanly', () => {
  const grid = resolveEditorialMediaClasses({ mode: 'grid', naturalWidth: 1080, naturalHeight: 1080 });
  assert.equal(grid.containerClass, 'aspect-[5/4]');
  assert.equal(grid.imageClass, 'w-full h-full object-cover object-[50%_18%]');

  const resp = resolveEditorialMediaClasses({
    mode: 'responsive-grid',
    naturalWidth: 1080,
    naturalHeight: 1080,
  });
  assert.match(resp.containerClass, /aspect-square/);
  assert.match(resp.containerClass, /md:aspect-\[5\/4\]/);
  assert.match(resp.imageClass, /object-\[50%_15%\]/);
  assert.match(resp.imageClass, /md:object-\[50%_18%\]/);
});

test('resolveAdaptiveMediaFrame handles invalid or missing dimensions gracefully', () => {
  const initial = resolveAdaptiveMediaFrame(0, 0);
  assert.equal(initial.containerAspectClass, 'aspect-[4/3] max-h-[460px]');
  assert.equal(initial.objectPositionClass, 'object-[50%_18%]');
});

test('isYouTube4x3LetterboxThumb identifies hqdefault and ignores maxresdefault/mqdefault', () => {
  assert.equal(
    isYouTube4x3LetterboxThumb('https://i.ytimg.com/vi/abc12345678/hqdefault.jpg'),
    true
  );
  assert.equal(
    isYouTube4x3LetterboxThumb('https://img.youtube.com/vi/abc12345678/sddefault.jpg'),
    true
  );
  assert.equal(
    isYouTube4x3LetterboxThumb('https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg'),
    false
  );
  assert.equal(
    isYouTube4x3LetterboxThumb('https://img.youtube.com/vi/abc12345678/mqdefault.jpg'),
    false
  );
});
