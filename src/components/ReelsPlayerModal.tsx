/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * مشغّل الفيديوهات القصيرة التفاعلي بملء الشاشة (TikTok-Style Vertical Reels Player)
 * - يبدأ بالصوت مفعلاً مع تراجع آمن عند تقييد المتصفح وإلغاء الكتم تلقائياً مع أول تفاعل أو رفع صوت الجهاز
 * - يعرض الغلاف فوراً دون شاشة سوداء أثناء تحميل الإطار الأول مع تحميل مسبق ذكي للمقاطع المجاورة
 * - شريط تقديم/ترجيع تفاعلي باللمس والفأرة + أزرار تشغيل/إيقاف فورية وتقديم/ترجيع 10 ثوانٍ
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsUp,
  Copy,
  Eye,
  FileText,
  Heart,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Send,
  Share2,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AwarenessArticle } from '../types/phase2';
import { buildReelShareUrl } from '../utils/shareLinks';
import { normalizePlainExcerpt } from '../utils/editorialContent';
import {
  buildYouTubePlayerCommand,
  clampSeekSeconds,
  computeSeekRatioFromClientX,
  formatReelSeconds,
  getLikedReelIds,
  getYouTubePlayerEmbedUrl,
  isReelsHintSeen,
  markReelsHintSeen,
  resolveReelMediaSource,
  resolveReelThumbFallbackUrl,
  resolveReelThumbUrl,
  toggleReelLike,
} from '../utils/reelsHelpers';

interface ReelsPlayerModalProps {
  reels: AwarenessArticle[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onMarkWatched?: (articleId: string) => void;
  onIncrementView?: (articleId: string) => void;
  onOpenDetails?: (article: AwarenessArticle) => void;
  onOpenAuthor?: (authorName: string) => void;
}

interface HeartBurst {
  id: number;
  x: number;
  y: number;
}

interface ReelSlideProps {
  item: AwarenessArticle;
  index: number;
  isActive: boolean;
  isNearby: boolean;
  isPreloadNext: boolean;
  initiallyActive: boolean;
  isMuted: boolean;
  isPaused: boolean;
  isLiked: boolean;
  seekActionSignal: { seq: number; deltaSeconds: number } | null;
  onTogglePause: () => void;
  onSetPaused: (paused: boolean) => void;
  onDoubleTapLike: () => void;
  onToggleLike: () => void;
  onToggleMute: () => void;
  onAutoplayMuteFallback: () => void;
  onSyncMutedFromElement: (muted: boolean) => void;
  onToggleShare: () => void;
  onOpenDetails: () => void;
  onOpenAuthor?: (authorName: string) => void;
}

const YT_SAFE_ORIGINS = new Set(['https://www.youtube.com', 'https://www.youtube-nocookie.com']);

const ReelSlide: React.FC<ReelSlideProps> = ({
  item,
  isActive,
  isNearby,
  isPreloadNext,
  initiallyActive,
  isMuted,
  isPaused,
  isLiked,
  seekActionSignal,
  onTogglePause,
  onSetPaused,
  onDoubleTapLike,
  onToggleLike,
  onToggleMute,
  onAutoplayMuteFallback,
  onSyncMutedFromElement,
  onToggleShare,
  onOpenDetails,
  onOpenAuthor,
}) => {
  const mediaSource = useMemo(() => resolveReelMediaSource(item), [item]);
  const initialThumbUrl = useMemo(() => resolveReelThumbUrl(item), [item]);
  const [resolvedThumbUrl, setResolvedThumbUrl] = useState(initialThumbUrl);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const scrubTrackRef = useRef<HTMLDivElement | null>(null);
  const iframeLoadedRef = useRef<boolean>(false);
  const internalMuteSyncRef = useRef<boolean>(false);
  const isScrubbingRef = useRef<boolean>(false);
  const tapTimerRef = useRef<number | null>(null);
  const transientTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);

  const [tapFeedback, setTapFeedback] = useState<'play' | 'pause' | null>(null);
  const [heartBursts, setHeartBursts] = useState<HeartBurst[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [ytCurrentTime, setYtCurrentTime] = useState(0);
  const [ytDuration, setYtDuration] = useState(0);
  const [ytFallbackProgress, setYtFallbackProgress] = useState(0);
  const [isFrameReady, setIsFrameReady] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);

  useEffect(() => {
    setResolvedThumbUrl(initialThumbUrl);
  }, [initialThumbUrl]);

  // Reset frame-readiness cleanly when media URL changes
  const mediaSrcKey = mediaSource.kind === 'video' ? mediaSource.src : mediaSource.kind === 'youtube' ? mediaSource.youtubeId : 'none';
  useEffect(() => {
    const v = videoRef.current;
    if (mediaSource.kind === 'video' && v && v.readyState >= 2) {
      setIsFrameReady(true);
    } else {
      setIsFrameReady(false);
    }
    setCurrentTime(0);
    setDuration(0);
    setYtCurrentTime(0);
    setYtDuration(0);
    setYtFallbackProgress(0);
    setIsBuffering(false);
  }, [mediaSrcKey, mediaSource.kind]);

  const initialIframeSrc = useMemo(() => {
    if (mediaSource.kind !== 'youtube') return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
    return getYouTubePlayerEmbedUrl(mediaSource.youtubeId, {
      active: initiallyActive,
      muted: isMuted,
      origin,
    });
    // Keep iframe src stable across mute/pause changes so playback doesn't reload
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaSource.kind === 'youtube' ? mediaSource.youtubeId : '']);

  const postYouTubeCommand = useCallback(
    (func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute' | 'seekTo' | 'setVolume', args: readonly unknown[] = []) => {
      if (!iframeLoadedRef.current) return;
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(buildYouTubePlayerCommand(func, args), 'https://www.youtube.com');
      } catch {
        // ignore cross-origin restrictions
      }
    },
    []
  );

  const syncYouTubeCommands = useCallback(() => {
    if (!iframeLoadedRef.current) return;
    postYouTubeCommand(isActive && !isPaused ? 'playVideo' : 'pauseVideo');
    if (isMuted) {
      postYouTubeCommand('mute');
    } else {
      postYouTubeCommand('unMute');
      postYouTubeCommand('setVolume', [100]);
    }
  }, [isActive, isPaused, isMuted, postYouTubeCommand]);

  // Listen to YouTube postMessage telemetry (infoDelivery -> currentTime / duration / state)
  useEffect(() => {
    if (mediaSource.kind !== 'youtube' || !isNearby) return;
    const handleMessage = (event: MessageEvent) => {
      if (!YT_SAFE_ORIGINS.has(event.origin)) return;
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) return;
      let payload: any = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;
      if (payload.event === 'onReady') {
        setIsFrameReady(true);
        setIsBuffering(false);
        syncYouTubeCommands();
      } else if (payload.event === 'infoDelivery' && payload.info) {
        if (typeof payload.info.currentTime === 'number' && !isScrubbingRef.current) {
          setYtCurrentTime(payload.info.currentTime);
        }
        if (typeof payload.info.duration === 'number' && payload.info.duration > 0) {
          setYtDuration(payload.info.duration);
        }
        if (payload.info.playerState === 1) {
          setIsFrameReady(true);
          setIsBuffering(false);
        } else if (payload.info.playerState === 3) {
          setIsBuffering(true);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [mediaSource.kind, isNearby, syncYouTubeCommands]);

  // Control native <video> element play/pause/mute with unmuted-first & graceful browser fallback
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || mediaSource.kind !== 'video') return;

    internalMuteSyncRef.current = true;
    videoEl.volume = 1;
    videoEl.muted = isMuted;
    window.setTimeout(() => {
      internalMuteSyncRef.current = false;
    }, 0);

    if (isActive && !isPaused) {
      if (videoEl.readyState >= 2) {
        setIsFrameReady(true);
      }
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: any) => {
          const errName = err?.name || '';
          // If unmuted autoplay was rejected by browser policy, immediately play muted & arm gesture unmute
          if (!isMuted && errName !== 'AbortError') {
            internalMuteSyncRef.current = true;
            videoEl.muted = true;
            onAutoplayMuteFallback();
            const mutedRetry = videoEl.play();
            if (mutedRetry && typeof mutedRetry.catch === 'function') {
              mutedRetry.catch(() => {});
            }
            window.setTimeout(() => {
              internalMuteSyncRef.current = false;
            }, 0);
          }
        });
      }
    } else {
      videoEl.pause();
    }
  }, [isActive, isPaused, isMuted, mediaSource.kind, onAutoplayMuteFallback]);

  // Reset native video playback position when swiping onto an inactive slide
  useEffect(() => {
    if (!isActive && videoRef.current && videoRef.current.currentTime > 0) {
      videoRef.current.currentTime = 0;
      setCurrentTime(0);
    }
  }, [isActive]);

  // Control YouTube iframe via postMessage
  useEffect(() => {
    if (mediaSource.kind === 'youtube' && isNearby) {
      syncYouTubeCommands();
    }
  }, [mediaSource.kind, isNearby, syncYouTubeCommands]);

  // Fallback smooth indicator for YouTube only if YouTube duration has not arrived via postMessage yet
  useEffect(() => {
    if (mediaSource.kind !== 'youtube') return;
    if (!isActive) {
      setYtFallbackProgress(0);
      return;
    }
    if (isPaused || ytDuration > 0) return;
    const interval = window.setInterval(() => {
      setYtFallbackProgress((prev) => (prev >= 100 ? 0 : Math.min(100, prev + 0.55)));
    }, 150);
    return () => window.clearInterval(interval);
  }, [mediaSource.kind, isActive, isPaused, ytDuration]);

  // Update MediaSession position state when native video progresses
  useEffect(() => {
    if (!isActive || mediaSource.kind !== 'video') return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      if (typeof ms.setPositionState === 'function' && duration > 0 && Number.isFinite(currentTime)) {
        ms.setPositionState({
          duration,
          playbackRate: isPaused ? 0 : 1,
          position: Math.min(duration, Math.max(0, currentTime)),
        });
      }
    } catch {
      // ignore unsupported MediaSession position state
    }
  }, [isActive, mediaSource.kind, currentTime, duration, isPaused]);

  const seekBySeconds = useCallback(
    (deltaSeconds: number) => {
      if (mediaSource.kind === 'video' && videoRef.current) {
        const total = Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0 ? videoRef.current.duration : duration;
        const target = clampSeekSeconds(videoRef.current.currentTime + deltaSeconds, total);
        videoRef.current.currentTime = target;
        setCurrentTime(target);
      } else if (mediaSource.kind === 'youtube') {
        const total = ytDuration > 0 ? ytDuration : 60;
        const base = ytDuration > 0 ? ytCurrentTime : (ytFallbackProgress / 100) * total;
        const target = clampSeekSeconds(base + deltaSeconds, total);
        postYouTubeCommand('seekTo', [target, true]);
        if (ytDuration > 0) {
          setYtCurrentTime(target);
        } else {
          setYtFallbackProgress((target / total) * 100);
        }
      }
    },
    [mediaSource.kind, duration, ytDuration, ytCurrentTime, ytFallbackProgress, postYouTubeCommand]
  );

  // React to keyboard/mediaSession seek actions sent from modal
  const lastSeekSeqRef = useRef<number>(0);
  useEffect(() => {
    if (!isActive || !seekActionSignal || seekActionSignal.seq === lastSeekSeqRef.current) return;
    lastSeekSeqRef.current = seekActionSignal.seq;
    seekBySeconds(seekActionSignal.deltaSeconds);
  }, [isActive, seekActionSignal, seekBySeconds]);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
      if (transientTimerRef.current !== null) window.clearTimeout(transientTimerRef.current);
    };
  }, []);

  const showTransientPlayPause = (nextPaused: boolean) => {
    setTapFeedback(nextPaused ? 'pause' : 'play');
    if (transientTimerRef.current !== null) window.clearTimeout(transientTimerRef.current);
    transientTimerRef.current = window.setTimeout(() => {
      setTapFeedback((curr) => (curr === (nextPaused ? 'pause' : 'play') ? null : curr));
    }, 480);
  };

  const handleInstantButtonTogglePause = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
    showTransientPlayPause(!isPaused);
    onTogglePause();
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (now - lastTapRef.current < 260) {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      const burstId = now + Math.random();
      setHeartBursts((prev) => [...prev, { id: burstId, x, y }]);
      window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 750);
      onDoubleTapLike();
      return;
    }

    lastTapRef.current = now;
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      showTransientPlayPause(!isPaused);
      onTogglePause();
    }, 220);
  };

  const applySeekFromClientX = (clientX: number) => {
    const trackEl = scrubTrackRef.current;
    if (!trackEl) return;
    const rect = trackEl.getBoundingClientRect();
    const ratio = computeSeekRatioFromClientX(clientX, rect.left, rect.width);

    if (mediaSource.kind === 'video' && videoRef.current) {
      const total = Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0 ? videoRef.current.duration : duration;
      if (total > 0) {
        const nextTime = clampSeekSeconds(ratio * total, total);
        videoRef.current.currentTime = nextTime;
        setCurrentTime(nextTime);
      }
    } else if (mediaSource.kind === 'youtube') {
      if (ytDuration > 0) {
        const nextTime = clampSeekSeconds(ratio * ytDuration, ytDuration);
        postYouTubeCommand('seekTo', [nextTime, true]);
        setYtCurrentTime(nextTime);
      } else {
        const approxDuration = 60;
        postYouTubeCommand('seekTo', [ratio * approxDuration, true]);
        setYtFallbackProgress(ratio * 100);
      }
    }
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    isScrubbingRef.current = true;
    setIsScrubbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    applySeekFromClientX(e.clientX);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    applySeekFromClientX(e.clientX);
  };

  const handleScrubPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    applySeekFromClientX(e.clientX);
    isScrubbingRef.current = false;
    setIsScrubbing(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const handleThumbError = () => {
    const fallback = resolveReelThumbFallbackUrl(resolvedThumbUrl, item.media_url);
    if (fallback && fallback !== resolvedThumbUrl) {
      setResolvedThumbUrl(fallback);
      return;
    }
    setResolvedThumbUrl('');
  };

  const activeDuration = mediaSource.kind === 'video' ? duration : ytDuration;
  const activeCurrent = mediaSource.kind === 'video' ? currentTime : ytCurrentTime;

  const progressPercent =
    mediaSource.kind === 'video'
      ? duration > 0
        ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
        : 0
      : ytDuration > 0
        ? Math.min(100, Math.max(0, (ytCurrentTime / ytDuration) * 100))
        : ytFallbackProgress;

  const authorName = (item.author || item.author_name || '').trim();
  const excerptText = normalizePlainExcerpt(item.excerpt || '');
  const viewsCount = Number(item.views_count || 0);
  const isVerticalShort = /youtube\.com\/shorts\//i.test(item.media_url || '');

  return (
    <div
      data-active-slide={isActive ? 'true' : 'false'}
      className="h-[100dvh] w-full snap-start snap-always flex items-center justify-center relative shrink-0 bg-[#030b1e]"
    >
      {/* Reel Frame: Fullscreen on Mobile, Centered 9:16 Stage on Desktop */}
      <div className="relative w-full h-full sm:w-[min(100%,430px)] sm:h-[min(100dvh-2rem,840px)] sm:rounded-[20px] overflow-hidden bg-[#041438] sm:border sm:border-white/15 sm:shadow-2xl">
        {/* Background Thumb Blur Layer */}
        {resolvedThumbUrl && (
          <img
            src={resolvedThumbUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-50 pointer-events-none"
          />
        )}

        {/* Active Video / Embed Stage */}
        {mediaSource.kind === 'video' && isNearby ? (
          <video
            ref={videoRef}
            src={mediaSource.src}
            poster={resolvedThumbUrl || undefined}
            playsInline
            loop
            muted={isMuted}
            preload={isActive || isPreloadNext ? 'auto' : 'metadata'}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              setDuration(Number.isFinite(vid.duration) ? vid.duration : 0);
              if (vid.readyState >= 2) {
                setIsFrameReady(true);
              }
            }}
            onLoadedData={() => {
              setIsFrameReady(true);
              setIsBuffering(false);
            }}
            onCanPlay={() => {
              setIsFrameReady(true);
              setIsBuffering(false);
            }}
            onPlaying={() => {
              setIsFrameReady(true);
              setIsBuffering(false);
            }}
            onWaiting={() => {
              if (isActive && !isPaused) setIsBuffering(true);
            }}
            onStalled={() => {
              if (isActive && !isPaused) setIsBuffering(true);
            }}
            onTimeUpdate={(e) => {
              if (!isScrubbingRef.current) {
                setCurrentTime(e.currentTarget.currentTime);
              }
            }}
            onVolumeChange={(e) => {
              if (internalMuteSyncRef.current) return;
              const vid = e.currentTarget;
              const nextMuted = vid.muted || vid.volume === 0;
              onSyncMutedFromElement(nextMuted);
            }}
            className="relative z-[1] w-full h-full object-cover"
          />
        ) : mediaSource.kind === 'youtube' && isNearby ? (
          <div className="relative z-[1] w-full h-full flex items-center justify-center bg-[#041438]/90 overflow-hidden">
            {resolvedThumbUrl && (
              <img
                src={resolvedThumbUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover blur-md opacity-45 scale-105"
              />
            )}
            <iframe
              ref={iframeRef}
              src={initialIframeSrc}
              title={item.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              onLoad={() => {
                iframeLoadedRef.current = true;
                try {
                  iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: 'listening', id: item.id }),
                    'https://www.youtube.com'
                  );
                } catch {
                  // ignore
                }
                syncYouTubeCommands();
                window.setTimeout(() => {
                  setIsFrameReady(true);
                  setIsBuffering(false);
                }, 1100);
              }}
              className={`relative z-[2] border-0 pointer-events-none ${
                isVerticalShort
                  ? 'w-full h-full'
                  : 'w-full aspect-[16/9] max-h-[62vh] shadow-2xl bg-[#041438]'
              }`}
            />
          </div>
        ) : resolvedThumbUrl ? (
          <img
            src={resolvedThumbUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            onError={handleThumbError}
            className="relative z-[1] w-full h-full object-cover"
          />
        ) : (
          <div className="relative z-[1] w-full h-full bg-gradient-to-br from-[#0b56e8] via-[#06328a] to-[#04194a]" />
        )}

        {/* Crisp Full-Frame Cover Poster Overlay — prevents initial black screen until first frame is rendered */}
        {mediaSource.kind !== 'none' && (
          <div
            aria-hidden="true"
            data-reel-cover-overlay="true"
            data-ready={isFrameReady ? 'true' : 'false'}
            className={`absolute inset-0 z-[4] pointer-events-none transition-opacity duration-300 ${
              isFrameReady ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {resolvedThumbUrl ? (
              <img
                src={resolvedThumbUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={handleThumbError}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0b56e8] via-[#06328a] to-[#04194a] flex items-center justify-center">
                <div className="w-16 h-16 rounded-2xl bg-white/10 border border-[#e5b842]/40 flex items-center justify-center text-[#e5b842] shadow-xl">
                  <Play className="w-7 h-7 fill-current" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Lightweight Buffering Indicator when active reel is still decoding first frame or buffering */}
        {isActive && !isPaused && mediaSource.kind !== 'none' && (!isFrameReady || isBuffering) && (
          <div className="absolute inset-0 z-[6] flex items-center justify-center pointer-events-none">
            <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-xl">
              <Loader2 className="w-5 h-5 animate-spin text-[#e5b842]" />
            </div>
          </div>
        )}

        {/* Interactive Tap / Double-Tap Surface */}
        <div
          role="button"
          tabIndex={-1}
          aria-label={isPaused ? 'تشغيل المقطع' : 'إيقاف مؤقت'}
          onClick={handleStageTap}
          className="absolute inset-0 z-10 cursor-pointer"
        >
          {/* Floating Double-Tap Hearts */}
          {heartBursts.map((burst) => (
            <div
              key={burst.id}
              style={{ left: `${burst.x}px`, top: `${burst.y}px` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none animate-ping"
            >
              <Heart className="w-20 h-20 text-rose-500 fill-rose-500 drop-shadow-[0_6px_22px_rgba(244,63,94,0.65)]" />
            </div>
          ))}

          {/* Transient Single-Tap / Paused Play-Pause Indicator */}
          {(tapFeedback || (isActive && isPaused && isFrameReady)) && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-2xl transition-transform duration-200 scale-100">
                {tapFeedback === 'pause' || isPaused ? (
                  <Play className="w-7 h-7 fill-white mr-[-2px]" />
                ) : (
                  <Pause className="w-7 h-7 fill-white" />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Gradient Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/95 via-black/55 to-transparent pointer-events-none z-15"
        />

        {/* Side Glassmorphism Action Rail (Bottom Left in RTL) */}
        <div
          className="absolute left-3 sm:left-3.5 bottom-24 z-30 flex flex-col items-center gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Like Button */}
          <button
            type="button"
            onClick={onToggleLike}
            aria-label={isLiked ? 'إلغاء الإعجاب' : 'إعجاب'}
            aria-pressed={isLiked}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span
              className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center transition-all duration-200 shadow-lg ${
                isLiked
                  ? 'bg-rose-500/25 border-rose-400/70 text-rose-400 scale-110'
                  : 'bg-black/45 border-white/20 text-white hover:bg-white/20'
              }`}
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
            </span>
            <span className="text-[10px] leading-tight font-bold text-white/95 drop-shadow tabular-nums">
              {isLiked ? '١' : 'أعجبني'}
            </span>
          </button>

          {/* Real Views Count */}
          <div className="flex flex-col items-center gap-1 text-white" title="عدد المشاهدات الحقيقي">
            <span className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg">
              <Eye className="w-5 h-5 text-white/90" />
            </span>
            <span className="text-[10px] leading-tight font-bold text-white/95 drop-shadow tabular-nums">
              {viewsCount.toLocaleString('ar-SA')}
            </span>
          </div>

          {/* Share Drawer Toggle */}
          <button
            type="button"
            onClick={onToggleShare}
            aria-label="مشاركة المقطع"
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white hover:bg-white/20 flex items-center justify-center transition-colors shadow-lg">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-[10px] leading-tight font-bold text-white/95 drop-shadow">مشاركة</span>
          </button>

          {/* Mute / Unmute Toggle */}
          <button
            type="button"
            data-reel-mute-toggle="true"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
            aria-pressed={!isMuted}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span
              className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors shadow-lg ${
                isMuted
                  ? 'bg-black/55 border-amber-300/60 text-amber-300'
                  : 'bg-[#0956e8]/80 border-white/30 text-white hover:bg-[#0956e8]'
              }`}
            >
              {isMuted ? <VolumeX className="w-5 h-5 text-amber-300" /> : <Volume2 className="w-5 h-5" />}
            </span>
            <span className="text-[10px] leading-tight font-bold text-white/95 drop-shadow">
              {isMuted ? 'مكتوم' : 'الصوت'}
            </span>
          </button>

          {/* Full Video / Article Details Button */}
          <button
            type="button"
            onClick={onOpenDetails}
            aria-label="عرض تفاصيل المقطع"
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span className="w-10 h-10 rounded-full bg-[#0956e8]/85 backdrop-blur-md border border-[#e5b842]/60 text-white hover:bg-[#0956e8] flex items-center justify-center transition-colors shadow-lg">
              <FileText className="w-4 h-4 text-[#e5b842]" />
            </span>
            <span className="text-[10px] leading-tight font-bold text-white/95 drop-shadow">التفاصيل</span>
          </button>
        </div>

        {/* Bottom Metadata (Right Side in RTL) */}
        <div
          dir="rtl"
          className="absolute right-3.5 sm:right-4 left-20 bottom-[74px] z-20 text-right space-y-1.5 pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-2">
            {authorName && (
              <button
                type="button"
                onClick={() => onOpenAuthor?.(authorName)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#e5b842] transition-colors cursor-pointer"
              >
                {item.author_avatar ? (
                  <img
                    src={item.author_avatar}
                    alt={authorName}
                    className="w-6 h-6 rounded-full object-cover border border-[#e5b842]"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-white/15 border border-white/30 flex items-center justify-center">
                    <User className="w-3.5 h-3.5 text-[#e5b842]" />
                  </span>
                )}
                <span>{authorName}</span>
              </button>
            )}
            {item.category && (
              <span className="text-[11px] font-bold text-[#e5b842] bg-black/45 backdrop-blur-sm px-2.5 py-0.5 rounded-lg border border-white/15">
                {item.category}
              </span>
            )}
          </div>

          <h2 className="text-sm sm:text-base font-extrabold text-white leading-snug line-clamp-2 drop-shadow">
            {item.title}
          </h2>

          {excerptText && (
            <p className="text-xs text-white/80 line-clamp-1 leading-relaxed drop-shadow">
              {excerptText}
            </p>
          )}
        </div>

        {/* Bottom Interactive Playback Controls & Touch/Mouse Draggable Seek Dock */}
        <div
          className="absolute inset-x-0 bottom-0 z-30 px-3 sm:px-4 pt-2 pb-2.5 bg-gradient-to-t from-black/95 via-black/75 to-transparent"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Transport Row: Play/Pause, -10s, +10s & Time Counter */}
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-reel-play-toggle="true"
                onClick={handleInstantButtonTogglePause}
                aria-label={isPaused ? 'تشغيل المقطع' : 'إيقاف مؤقت'}
                className="min-w-[34px] h-[34px] px-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white flex items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer transition-colors"
              >
                {isPaused ? (
                  <Play className="w-3.5 h-3.5 fill-white" />
                ) : (
                  <Pause className="w-3.5 h-3.5 fill-white" />
                )}
                <span>{isPaused ? 'تشغيل' : 'إيقاف'}</span>
              </button>

              {mediaSource.kind !== 'none' && (
                <>
                  <button
                    type="button"
                    onClick={() => seekBySeconds(-10)}
                    aria-label="ترجيع 10 ثوانٍ"
                    title="ترجيع 10 ثوانٍ"
                    className="h-[34px] px-2 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 text-white/95 flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span className="tabular-nums">-10ث</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => seekBySeconds(10)}
                    aria-label="تقديم 10 ثوانٍ"
                    title="تقديم 10 ثوانٍ"
                    className="h-[34px] px-2 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 text-white/95 flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    <span className="tabular-nums">+10ث</span>
                    <RotateCw className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>

            {activeDuration > 0 && (
              <span
                dir="ltr"
                className="text-[11px] font-bold text-white/95 bg-black/45 border border-white/15 px-2 py-0.5 rounded-full tabular-nums"
              >
                {formatReelSeconds(activeCurrent)} / {formatReelSeconds(activeDuration)}
              </span>
            )}
          </div>

          {/* Draggable / Clickable Touch & Mouse Seek Bar */}
          <div
            ref={scrubTrackRef}
            dir="ltr"
            role="slider"
            tabIndex={0}
            aria-label="شريط تقديم المقطع"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressPercent)}
            data-reel-seekbar="true"
            onPointerDown={handleScrubPointerDown}
            onPointerMove={handleScrubPointerMove}
            onPointerUp={handleScrubPointerEnd}
            onPointerCancel={handleScrubPointerEnd}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                seekBySeconds(5);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                seekBySeconds(-5);
              }
            }}
            className="relative w-full h-6 flex items-center cursor-pointer touch-none group/bar select-none focus:outline-none"
          >
            <div className="relative w-full h-1.5 group-hover/bar:h-2 bg-white/25 rounded-full overflow-visible transition-all">
              <div
                className={`h-full rounded-full bg-gradient-to-r from-[#0956e8] via-sky-400 to-[#e5b842] ${
                  isScrubbing ? '' : 'transition-[width] duration-150'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
              <span
                className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-[#e5b842] border-2 border-white shadow-[0_0_10px_rgba(229,184,66,0.75)] transition-transform ${
                  isScrubbing
                    ? 'w-4 h-4 scale-110'
                    : 'w-3 h-3 sm:opacity-0 sm:group-hover/bar:opacity-100'
                }`}
                style={{ left: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ReelsPlayerModal: React.FC<ReelsPlayerModalProps> = ({
  reels,
  initialIndex,
  isOpen,
  onClose,
  onMarkWatched,
  onIncrementView,
  onOpenDetails,
  onOpenAuthor,
}) => {
  const safeInitialIdx = Math.max(0, Math.min(initialIndex, Math.max(0, reels.length - 1)));
  const [activeIndex, setActiveIndex] = useState(safeInitialIdx);
  // البدء بالصوت مفعلاً بشكل افتراضي عند فتح المشغّل بتفاعل المستخدم
  const [isMuted, setIsMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => getLikedReelIds());
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSwipeHint, setShowSwipeHint] = useState<boolean>(() => !isReelsHintSeen());
  const [seekActionSignal, setSeekActionSignal] = useState<{ seq: number; deltaSeconds: number } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const wheelLockRef = useRef<number>(0);
  const viewedInSessionRef = useRef<Set<string>>(new Set());
  const userExplicitlyMutedRef = useRef<boolean>(false);
  const wasAutoplayMutedRef = useRef<boolean>(false);
  const seekSeqRef = useRef<number>(0);
  const onMarkWatchedRef = useRef(onMarkWatched);
  const onIncrementViewRef = useRef(onIncrementView);
  onMarkWatchedRef.current = onMarkWatched;
  onIncrementViewRef.current = onIncrementView;

  const activeReel = reels[activeIndex] || null;
  const activeReelId = activeReel?.id || null;

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      userExplicitlyMutedRef.current = next;
      wasAutoplayMutedRef.current = false;
      return next;
    });
  }, []);

  const handleAutoplayMuteFallback = useCallback(() => {
    wasAutoplayMutedRef.current = true;
    setIsMuted(true);
  }, []);

  const handleSyncMutedFromElement = useCallback((elMuted: boolean) => {
    if (!elMuted) {
      userExplicitlyMutedRef.current = false;
      wasAutoplayMutedRef.current = false;
      setIsMuted(false);
    } else if (!wasAutoplayMutedRef.current) {
      userExplicitlyMutedRef.current = true;
      setIsMuted(true);
    }
  }, []);

  const unlockAudioFromGesture = useCallback(() => {
    if (wasAutoplayMutedRef.current && !userExplicitlyMutedRef.current) {
      wasAutoplayMutedRef.current = false;
      setIsMuted(false);
    }
  }, []);

  // Lock page scroll while fullscreen player is open & reset active slide + unmuted state on open
  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(safeInitialIdx);
    setIsPaused(false);
    setIsMuted(false);
    userExplicitlyMutedRef.current = false;
    wasAutoplayMutedRef.current = false;
    setShareOpen(false);
    setLikedIds(getLikedReelIds());
    viewedInSessionRef.current = new Set();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (container) {
        container.scrollTo({
          top: safeInitialIdx * container.clientHeight,
          behavior: 'auto' as ScrollBehavior,
        });
      }
    });

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, safeInitialIdx]);

  // Preload thumbnails for active and adjacent slides so swiping is instantaneous with zero black frame
  useEffect(() => {
    if (!isOpen || typeof Image === 'undefined' || reels.length === 0) return;
    const indices = [activeIndex, activeIndex + 1, activeIndex - 1].filter(
      (idx) => idx >= 0 && idx < reels.length
    );
    indices.forEach((idx) => {
      const url = resolveReelThumbUrl(reels[idx]);
      if (!url) return;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
    });
  }, [isOpen, activeIndex, reels]);

  // Mark active reel as watched + count view once per modal session
  useEffect(() => {
    if (!isOpen || !activeReelId) return;
    onMarkWatchedRef.current?.(activeReelId);
    if (!viewedInSessionRef.current.has(activeReelId)) {
      viewedInSessionRef.current.add(activeReelId);
      onIncrementViewRef.current?.(activeReelId);
    }
  }, [isOpen, activeReelId]);

  // Auto-hide first-visit swipe hint after 3.8s
  useEffect(() => {
    if (!isOpen || !showSwipeHint || reels.length <= 1) return;
    const t = window.setTimeout(() => {
      setShowSwipeHint(false);
      markReelsHintSeen();
    }, 3800);
    return () => window.clearTimeout(t);
  }, [isOpen, showSwipeHint, reels.length]);

  const dismissHint = useCallback(() => {
    if (showSwipeHint) {
      setShowSwipeHint(false);
      markReelsHintSeen();
    }
  }, [showSwipeHint]);

  const scrollToSlide = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(targetIdx, reels.length - 1));
      const container = scrollContainerRef.current;
      if (!container) return;
      dismissHint();
      unlockAudioFromGesture();
      setIsPaused(false);
      setShareOpen(false);
      setActiveIndex(clamped);
      container.scrollTo({
        top: clamped * container.clientHeight,
        behavior: 'smooth',
      });
    },
    [reels.length, dismissHint, unlockAudioFromGesture]
  );

  // Sync with Android/Desktop hardware media controls & MediaSession API
  useEffect(() => {
    if (!isOpen || !activeReel) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const thumb = resolveReelThumbUrl(activeReel);
    const author = (activeReel.author || activeReel.author_name || '').trim() || 'الاجتماعية';

    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: activeReel.title,
          artist: author,
          album: 'منبر الاجتماعية',
          artwork: thumb ? [{ src: thumb, sizes: '512x512', type: 'image/jpeg' }] : [],
        });
      }
      ms.playbackState = isPaused ? 'paused' : 'playing';

      ms.setActionHandler('play', () => {
        unlockAudioFromGesture();
        setIsPaused(false);
      });
      ms.setActionHandler('pause', () => {
        setIsPaused(true);
      });
      ms.setActionHandler('seekbackward', (details) => {
        seekSeqRef.current += 1;
        setSeekActionSignal({ seq: seekSeqRef.current, deltaSeconds: -(details?.seekOffset || 10) });
      });
      ms.setActionHandler('seekforward', (details) => {
        seekSeqRef.current += 1;
        setSeekActionSignal({ seq: seekSeqRef.current, deltaSeconds: details?.seekOffset || 10 });
      });
      ms.setActionHandler('previoustrack', activeIndex > 0 ? () => scrollToSlide(activeIndex - 1) : null);
      ms.setActionHandler(
        'nexttrack',
        activeIndex < reels.length - 1 ? () => scrollToSlide(activeIndex + 1) : null
      );
    } catch {
      // ignore unsupported MediaSession handlers
    }

    return () => {
      try {
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('seekbackward', null);
        ms.setActionHandler('seekforward', null);
        ms.setActionHandler('previoustrack', null);
        ms.setActionHandler('nexttrack', null);
      } catch {
        // ignore
      }
    };
  }, [isOpen, activeReel, activeIndex, reels.length, isPaused, scrollToSlide, unlockAudioFromGesture]);

  // Keyboard + hardware volume-up key listener
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'AudioVolumeUp' || e.key === 'VolumeUp') {
        userExplicitlyMutedRef.current = false;
        wasAutoplayMutedRef.current = false;
        setIsMuted(false);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (shareOpen) {
          setShareOpen(false);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        scrollToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        scrollToSlide(activeIndex - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekSeqRef.current += 1;
        setSeekActionSignal({ seq: seekSeqRef.current, deltaSeconds: 10 });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekSeqRef.current += 1;
        setSeekActionSignal({ seq: seekSeqRef.current, deltaSeconds: -10 });
      } else if (e.key === ' ') {
        e.preventDefault();
        unlockAudioFromGesture();
        setIsPaused((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, shareOpen, activeIndex, scrollToSlide, onClose, handleToggleMute, unlockAudioFromGesture]);

  const handleContainerScroll = () => {
    const container = scrollContainerRef.current;
    if (!container || container.clientHeight === 0) return;
    const nextIdx = Math.round(container.scrollTop / container.clientHeight);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < reels.length) {
      dismissHint();
      unlockAudioFromGesture();
      setActiveIndex(nextIdx);
      setIsPaused(false);
      setShareOpen(false);
    }
  };

  const handleContainerWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 28) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 420) return;
    wheelLockRef.current = now;
    if (e.deltaY > 0 && activeIndex < reels.length - 1) {
      scrollToSlide(activeIndex + 1);
    } else if (e.deltaY < 0 && activeIndex > 0) {
      scrollToSlide(activeIndex - 1);
    }
  };

  const handleToggleLike = (reelId: string) => {
    unlockAudioFromGesture();
    const res = toggleReelLike(reelId);
    setLikedIds(res.likedIds);
  };

  const handleDoubleTapLike = (reelId: string) => {
    unlockAudioFromGesture();
    if (!likedIds.has(reelId)) {
      const res = toggleReelLike(reelId);
      setLikedIds(res.likedIds);
    }
  };

  const handleCopyShareLink = async (item: AwarenessArticle) => {
    const url = buildReelShareUrl(item);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  if (!isOpen || reels.length === 0 || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="مشغّل الفيديوهات القصيرة"
      onPointerDown={unlockAudioFromGesture}
      className="fixed inset-0 z-50 bg-[#030b1e] h-[100dvh] w-screen overflow-hidden select-none"
    >
      {/* Top Overlay Header */}
      <div className="fixed top-0 inset-x-0 z-40 px-4 pt-3 pb-6 bg-gradient-to-b from-black/70 via-black/30 to-transparent pointer-events-none flex items-center justify-between max-w-[460px] mx-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق المشغّل"
          className="pointer-events-auto min-w-[44px] min-h-[44px] rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="pointer-events-auto flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white/95 tabular-nums">
            {(activeIndex + 1).toLocaleString('ar-SA')} / {reels.length.toLocaleString('ar-SA')}
          </span>
        </div>
      </div>

      {/* Desktop Navigation Buttons (Hidden on Mobile Touch) */}
      {reels.length > 1 && (
        <div className="hidden sm:flex fixed left-6 top-1/2 -translate-y-1/2 z-40 flex-col gap-3">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => scrollToSlide(activeIndex - 1)}
            aria-label="المقطع السابق"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= reels.length - 1}
            onClick={() => scrollToSlide(activeIndex + 1)}
            aria-label="المقطع التالي"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Vertical Snap Slides Viewport */}
      <div
        ref={scrollContainerRef}
        onScroll={handleContainerScroll}
        onWheel={handleContainerWheel}
        data-reels-scroller="true"
        data-active-index={activeIndex}
        className="h-full w-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
        style={{ WebkitOverflowScrolling: 'touch', scrollSnapType: 'y mandatory' }}
      >
        {reels.map((item, idx) => (
          <ReelSlide
            key={item.id}
            item={item}
            index={idx}
            isActive={idx === activeIndex}
            isNearby={Math.abs(idx - activeIndex) <= 1}
            isPreloadNext={idx === activeIndex + 1}
            initiallyActive={idx === safeInitialIdx}
            isMuted={isMuted}
            isPaused={isPaused}
            isLiked={likedIds.has(item.id)}
            seekActionSignal={idx === activeIndex ? seekActionSignal : null}
            onTogglePause={() => {
              unlockAudioFromGesture();
              setIsPaused((prev) => !prev);
            }}
            onSetPaused={setIsPaused}
            onDoubleTapLike={() => handleDoubleTapLike(item.id)}
            onToggleLike={() => handleToggleLike(item.id)}
            onToggleMute={handleToggleMute}
            onAutoplayMuteFallback={handleAutoplayMuteFallback}
            onSyncMutedFromElement={handleSyncMutedFromElement}
            onToggleShare={() => setShareOpen((prev) => !prev)}
            onOpenDetails={() => {
              onClose();
              onOpenDetails?.(item);
            }}
            onOpenAuthor={
              onOpenAuthor
                ? (name) => {
                    onClose();
                    onOpenAuthor(name);
                  }
                : undefined
            }
          />
        ))}
      </div>

      {/* First-Visit Swipe Up Hint */}
      {showSwipeHint && reels.length > 1 && (
        <div className="fixed bottom-28 inset-x-0 z-40 flex justify-center pointer-events-none px-4">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/70 backdrop-blur-md border border-[#e5b842]/50 text-xs font-bold text-white shadow-xl animate-bounce">
            <ChevronsUp className="w-4 h-4 text-[#e5b842]" />
            <span>اسحب للأعلى للتنقل بين المقاطع</span>
          </div>
        </div>
      )}

      {/* Share Sheet Overlay */}
      {shareOpen && activeReel && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#071a42]/95 backdrop-blur-xl border border-blue-300/25 p-5 text-white space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-black text-white">مشاركة المقطع</h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="إغلاق نافذة المشاركة"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const shareUrl = buildReelShareUrl(activeReel);
              const encodedUrl = encodeURIComponent(shareUrl);
              const encodedTitle = encodeURIComponent(activeReel.title);
              return (
                <div className="grid grid-cols-2 gap-2.5 text-xs font-bold">
                  <a
                    href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/30 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>واتساب</span>
                  </a>
                  <a
                    href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:bg-sky-500/30 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>تيليجرام</span>
                  </a>
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/10 border border-white/20 text-white hover:bg-white/20 transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>منصة X</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink(activeReel)}
                    className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#e5b842]/20 border border-[#e5b842]/45 text-[#e5b842] hover:bg-[#e5b842]/30 transition-colors cursor-pointer"
                  >
                    {copiedId === activeReel.id ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ الرابط</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
