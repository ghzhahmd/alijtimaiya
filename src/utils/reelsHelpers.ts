/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال مساعدة نقية لشريط الفيديوهات القصيرة (9:16 Reels) ومشغّل تيك توك التفاعلي
 */

import type { AwarenessArticle } from '../types/phase2';
import { normalizeEditorialHashtags } from './editorialContent';
import { upgradeYouTubeThumbnailUrl } from './featuredNewsSlider';

export const WATCHED_REELS_STORAGE_KEY = 'alijtimaiya_watched_reels';
export const LIKED_REELS_STORAGE_KEY = 'alijtimaiya_liked_reels';
export const REELS_HINT_SEEN_KEY = 'alijtimaiya_reels_swipe_hint_seen';

const REEL_HASHTAGS: ReadonlySet<string> = new Set([
  'ريلز',
  'reels',
  'reel',
  'shorts',
  'short',
  'شورتس',
  'فيديو_قصير',
  'فيديوهات_قصيرة',
]);

export function extractReelYouTubeId(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const regExp =
    /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[?&#/].*)?$/i;
  const match = trimmed.match(regExp);
  return match && match[1] ? match[1] : null;
}

export function isSafeMediaHref(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean) return false;
  if (clean.startsWith('/') && !clean.startsWith('//')) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export type ResolvedReelMediaSource =
  | { kind: 'youtube'; youtubeId: string; embedBaseUrl: string; externalUrl: string }
  | { kind: 'video'; src: string }
  | { kind: 'none' };

export function resolveReelMediaSource(article: Partial<AwarenessArticle>): ResolvedReelMediaSource {
  const mediaUrl = (article?.media_url || '').trim();
  if (!mediaUrl) return { kind: 'none' };

  const ytId = extractReelYouTubeId(mediaUrl);
  if (ytId) {
    return {
      kind: 'youtube',
      youtubeId: ytId,
      embedBaseUrl: `https://www.youtube.com/embed/${ytId}`,
      externalUrl: `https://www.youtube.com/watch?v=${ytId}`,
    };
  }

  if (isSafeMediaHref(mediaUrl)) {
    return {
      kind: 'video',
      src: mediaUrl,
    };
  }

  return { kind: 'none' };
}

export function getYouTubePlayerEmbedUrl(
  youtubeId: string,
  opts: { active: boolean; muted: boolean; origin?: string }
): string {
  const params = new URLSearchParams({
    enablejsapi: '1',
    playsinline: '1',
    autoplay: opts.active ? '1' : '0',
    mute: opts.muted ? '1' : '0',
    loop: '1',
    playlist: youtubeId,
    rel: '0',
    modestbranding: '1',
    controls: '0',
    fs: '0',
    iv_load_policy: '3',
  });
  if (opts.origin && /^https?:\/\//i.test(opts.origin)) {
    params.set('origin', opts.origin);
  }
  return `https://www.youtube.com/embed/${youtubeId}?${params.toString()}`;
}

export function buildYouTubePlayerCommand(
  func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute' | 'seekTo' | 'setVolume',
  args: readonly unknown[] = []
): string {
  return JSON.stringify({ event: 'command', func, args: [...args] });
}

export function clampSeekSeconds(targetSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(targetSeconds)) return 0;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return Math.max(0, targetSeconds);
  }
  return Math.min(durationSeconds, Math.max(0, targetSeconds));
}

export function computeSeekRatioFromClientX(
  clientX: number,
  rectLeft: number,
  rectWidth: number
): number {
  if (!Number.isFinite(clientX) || !Number.isFinite(rectLeft) || !Number.isFinite(rectWidth) || rectWidth <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, (clientX - rectLeft) / rectWidth));
}

export function resolveReelThumbUrl(article: Partial<AwarenessArticle>): string {
  const ytId = extractReelYouTubeId(article?.media_url);
  if (ytId) {
    const fallback = `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`;
    const candidate = (article?.image_url || article?.thumbnail_url || '').trim();
    if (candidate && isSafeMediaHref(candidate)) {
      return upgradeYouTubeThumbnailUrl(candidate);
    }
    return fallback;
  }
  const candidate = (article?.image_url || article?.thumbnail_url || '').trim();
  return isSafeMediaHref(candidate) ? upgradeYouTubeThumbnailUrl(candidate) : '';
}

export function resolveReelThumbFallbackUrl(
  currentUrl?: string | null,
  mediaUrl?: string | null
): string {
  const clean = (currentUrl || '').trim();
  const match = clean.match(
    /^https?:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/([^/?#]+)\/(maxresdefault|sddefault|hqdefault|mqdefault|default)\.jpg(?:\?.*)?$/i
  );
  const ytId = match?.[1] || extractReelYouTubeId(mediaUrl);
  if (!ytId) return '';

  const currentQuality = (match?.[2] || '').toLowerCase();
  if (currentQuality === 'maxresdefault' || currentQuality === 'sddefault') {
    return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
  }
  if (currentQuality === 'hqdefault' || !currentQuality) {
    return `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`;
  }
  return '';
}

export function isExplicitReelArticle(article: AwarenessArticle): boolean {
  if (article.is_reel === false) return false;
  if (article.is_reel === true) return true;
  if (/youtube\.com\/shorts\//i.test(article.media_url || '')) return true;
  const tags = normalizeEditorialHashtags(article.hashtags).map((t) => t.toLowerCase());
  return tags.some((tag) => REEL_HASHTAGS.has(tag));
}

export function resolveReelVideos(
  articles: readonly AwarenessArticle[],
  options?: { activeHashtag?: string | null }
): AwarenessArticle[] {
  if (!Array.isArray(articles) || articles.length === 0) return [];

  const activeTagLower = (options?.activeHashtag || '').trim().toLowerCase();

  return articles.filter((item) => {
    if (!item || item.is_published === false || item.is_visible === false) return false;
    if (item.type !== 'video' && item.type !== 'livestream') return false;
    if (!isExplicitReelArticle(item)) return false;

    const mediaSource = resolveReelMediaSource(item);
    const thumb = resolveReelThumbUrl(item);
    if (mediaSource.kind === 'none' && !thumb) return false;

    if (activeTagLower) {
      const tags = normalizeEditorialHashtags(item.hashtags).map((t) => t.toLowerCase());
      if (!tags.includes(activeTagLower)) return false;
    }
    return true;
  });
}

export function resolveRegularVideos(
  articles: readonly AwarenessArticle[],
  options?: { activeHashtag?: string | null }
): AwarenessArticle[] {
  if (!Array.isArray(articles) || articles.length === 0) return [];

  const activeTagLower = (options?.activeHashtag || '').trim().toLowerCase();

  return articles.filter((item) => {
    if (!item || item.is_published === false || item.is_visible === false) return false;
    if (item.type !== 'video' && item.type !== 'livestream') return false;
    if (isExplicitReelArticle(item)) return false;

    if (activeTagLower) {
      const tags = normalizeEditorialHashtags(item.hashtags).map((t) => t.toLowerCase());
      if (!tags.includes(activeTagLower)) return false;
    }
    return true;
  });
}

export function normalizeReelDurationInput(value?: string | null): string {
  if (!value || typeof value !== 'string') return '';
  return value.trim().slice(0, 20);
}

export function formatReelSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function readJsonArrayStorage(key: string): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function writeJsonArrayStorage(key: string, values: string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

export function getWatchedReelIds(): Set<string> {
  return new Set(readJsonArrayStorage(WATCHED_REELS_STORAGE_KEY));
}

export function markReelWatched(id: string): Set<string> {
  const current = getWatchedReelIds();
  if (id) {
    current.add(id);
    writeJsonArrayStorage(WATCHED_REELS_STORAGE_KEY, Array.from(current));
  }
  return current;
}

export function getLikedReelIds(): Set<string> {
  return new Set(readJsonArrayStorage(LIKED_REELS_STORAGE_KEY));
}

export function toggleReelLike(id: string): { likedIds: Set<string>; isLiked: boolean } {
  const current = getLikedReelIds();
  let isLiked = false;
  if (id) {
    if (current.has(id)) {
      current.delete(id);
      isLiked = false;
    } else {
      current.add(id);
      isLiked = true;
    }
    writeJsonArrayStorage(LIKED_REELS_STORAGE_KEY, Array.from(current));
  }
  return { likedIds: current, isLiked };
}

export function isReelsHintSeen(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    return window.localStorage.getItem(REELS_HINT_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markReelsHintSeen(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(REELS_HINT_SEEN_KEY, '1');
  } catch {
    // ignore
  }
}
