/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * مشغّل الفيديو التفاعلي المتقدم لبوابات ومنبر المنصة
 * - يمنع الشاشة السوداء الابتدائية عبر عرض الغلاف الفوري ومؤشر التحميل حتى جاهزية الإطار الأول
 * - يبدأ بالصوت مفعلاً مع تراجع آمن وتزامن مباشر مع أزرار صوت الجهاز (volumechange)
 * - شريط تقديم/ترجيع بالسحب (فأرة ولمس) + أزرار تشغيل/إيقاف وتقديم/ترجيع 10 ثوانٍ وإعادة وملء الشاشة
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  clampSeekSeconds,
  computeSeekRatioFromClientX,
  formatReelSeconds,
  resolveReelThumbFallbackUrl,
} from '../utils/reelsHelpers';

interface InteractiveVideoPlayerProps {
  src: string;
  poster?: string;
  title?: string;
  mediaUrlForFallback?: string;
  autoPlay?: boolean;
  startMuted?: boolean;
  objectFit?: 'cover' | 'contain';
  className?: string;
}

export const InteractiveVideoPlayer: React.FC<InteractiveVideoPlayerProps> = ({
  src,
  poster,
  title,
  mediaUrlForFallback,
  autoPlay = true,
  startMuted = false,
  objectFit = 'contain',
  className = 'w-full h-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const internalMuteSyncRef = useRef(false);
  const userExplicitlyMutedRef = useRef(startMuted);
  const wasAutoplayMutedRef = useRef(false);
  const isScrubbingRef = useRef(false);

  const [resolvedPoster, setResolvedPoster] = useState(poster || '');
  const [isPlaying, setIsPlaying] = useState(Boolean(autoPlay));
  const [isMuted, setIsMuted] = useState(Boolean(startMuted));
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFrameReady, setIsFrameReady] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);

  useEffect(() => {
    setResolvedPoster(poster || '');
  }, [poster]);

  useEffect(() => {
    setIsFrameReady(false);
    setCurrentTime(0);
    setDuration(0);
    setIsBuffering(false);
  }, [src]);

  // Attempt unmuted playback on mount/src change when autoPlay is enabled
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    internalMuteSyncRef.current = true;
    vid.volume = volume;
    vid.muted = startMuted;
    setIsMuted(Boolean(startMuted));
    userExplicitlyMutedRef.current = Boolean(startMuted);
    wasAutoplayMutedRef.current = false;
    window.setTimeout(() => {
      internalMuteSyncRef.current = false;
    }, 0);

    if (autoPlay) {
      const p = vid.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          setIsPlaying(true);
        }).catch((err: any) => {
          if (!startMuted && err?.name !== 'AbortError') {
            internalMuteSyncRef.current = true;
            vid.muted = true;
            wasAutoplayMutedRef.current = true;
            setIsMuted(true);
            const fallbackPlay = vid.play();
            if (fallbackPlay && typeof fallbackPlay.then === 'function') {
              fallbackPlay.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
            }
            window.setTimeout(() => {
              internalMuteSyncRef.current = false;
            }, 0);
          } else {
            setIsPlaying(false);
          }
        });
      }
    }
    // Only re-run when video source or autoPlay changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, autoPlay, startMuted]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const unlockAudioIfFallback = useCallback(() => {
    const vid = videoRef.current;
    if (wasAutoplayMutedRef.current && !userExplicitlyMutedRef.current && vid) {
      wasAutoplayMutedRef.current = false;
      internalMuteSyncRef.current = true;
      vid.muted = false;
      if (vid.volume === 0) vid.volume = 1;
      setIsMuted(false);
      setVolume(vid.volume);
      window.setTimeout(() => {
        internalMuteSyncRef.current = false;
      }, 0);
    }
  }, []);

  // Unlock fallback mute on hardware volume up key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'AudioVolumeUp' || e.key === 'VolumeUp') {
        unlockAudioIfFallback();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unlockAudioIfFallback]);

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    unlockAudioIfFallback();
    if (vid.paused) {
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const nextMuted = !isMuted;
    userExplicitlyMutedRef.current = nextMuted;
    wasAutoplayMutedRef.current = false;
    internalMuteSyncRef.current = true;
    vid.muted = nextMuted;
    if (!nextMuted && vid.volume === 0) {
      vid.volume = 1;
      setVolume(1);
    }
    setIsMuted(nextMuted);
    window.setTimeout(() => {
      internalMuteSyncRef.current = false;
    }, 0);
  };

  const seekBy = (delta: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const total = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
    const next = clampSeekSeconds(vid.currentTime + delta, total);
    vid.currentTime = next;
    setCurrentTime(next);
  };

  const applySeekFromClientX = (clientX: number) => {
    const vid = videoRef.current;
    const track = trackRef.current;
    if (!vid || !track) return;
    const rect = track.getBoundingClientRect();
    const ratio = computeSeekRatioFromClientX(clientX, rect.left, rect.width);
    const total = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
    if (total > 0) {
      const next = clampSeekSeconds(ratio * total, total);
      vid.currentTime = next;
      setCurrentTime(next);
    }
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    unlockAudioIfFallback();
    isScrubbingRef.current = true;
    setIsScrubbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    applySeekFromClientX(e.clientX);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    applySeekFromClientX(e.clientX);
  };

  const handleTrackPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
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

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      } else if (videoRef.current && typeof (videoRef.current as any).webkitEnterFullscreen === 'function') {
        (videoRef.current as any).webkitEnterFullscreen();
      }
    } catch {
      // ignore fullscreen restrictions
    }
  };

  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      ref={containerRef}
      dir="rtl"
      onPointerDown={unlockAudioIfFallback}
      data-interactive-video="true"
      className={`relative overflow-hidden bg-[#041438] select-none group ${className}`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={resolvedPoster || undefined}
        playsInline
        preload="auto"
        onClick={togglePlayPause}
        onLoadedMetadata={(e) => {
          const vid = e.currentTarget;
          setDuration(Number.isFinite(vid.duration) ? vid.duration : 0);
          if (vid.readyState >= 2) setIsFrameReady(true);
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
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onWaiting={() => setIsBuffering(true)}
        onTimeUpdate={(e) => {
          if (!isScrubbingRef.current) {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onVolumeChange={(e) => {
          if (internalMuteSyncRef.current) return;
          const vid = e.currentTarget;
          const nextMuted = vid.muted || vid.volume === 0;
          if (!nextMuted) {
            userExplicitlyMutedRef.current = false;
            wasAutoplayMutedRef.current = false;
          } else if (!wasAutoplayMutedRef.current) {
            userExplicitlyMutedRef.current = true;
          }
          setIsMuted(nextMuted);
          setVolume(vid.volume);
        }}
        className={`w-full h-full cursor-pointer ${
          objectFit === 'cover' ? 'object-cover' : 'object-contain'
        }`}
      >
        متصفحك لا يدعم مشغل الفيديو المدمج.
      </video>

      {/* Cover Poster Overlay before first video frame paints */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-[2] pointer-events-none transition-opacity duration-300 ${
          isFrameReady ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {resolvedPoster ? (
          <img
            src={resolvedPoster}
            alt={title || ''}
            referrerPolicy="no-referrer"
            onError={() => {
              const fb = resolveReelThumbFallbackUrl(resolvedPoster, mediaUrlForFallback);
              if (fb && fb !== resolvedPoster) {
                setResolvedPoster(fb);
              } else {
                setResolvedPoster('');
              }
            }}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0b56e8] via-[#06328a] to-[#04194a]" />
        )}
      </div>

      {/* Loading Spinner */}
      {isPlaying && (!isFrameReady || isBuffering) && (
        <div className="absolute inset-0 z-[4] flex items-center justify-center pointer-events-none">
          <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-xl">
            <Loader2 className="w-5 h-5 text-[#e5b842] animate-spin" />
          </div>
        </div>
      )}

      {/* Center Play Overlay when Paused & Ready */}
      {!isPlaying && isFrameReady && (
        <button
          type="button"
          onClick={togglePlayPause}
          aria-label="تشغيل الفيديو"
          className="absolute inset-0 z-[5] flex items-center justify-center bg-black/25 cursor-pointer transition-opacity"
        >
          <span className="w-14 h-14 rounded-full bg-[#0956e8]/90 hover:bg-[#0956e8] border border-[#e5b842]/70 text-white flex items-center justify-center shadow-2xl">
            <Play className="w-6 h-6 fill-white mr-[-2px]" />
          </span>
        </button>
      )}

      {/* Bottom Interactive Control Bar */}
      <div
        className="absolute inset-x-0 bottom-0 z-10 px-3 sm:px-4 pt-6 pb-2.5 bg-gradient-to-t from-black/95 via-black/75 to-transparent space-y-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Interactive Touch/Mouse Seek Bar */}
        <div
          ref={trackRef}
          dir="ltr"
          role="slider"
          tabIndex={0}
          aria-label="شريط تقديم الفيديو"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressPercent)}
          data-video-seekbar="true"
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerEnd}
          onPointerCancel={handleTrackPointerEnd}
          className="relative w-full h-5 flex items-center cursor-pointer touch-none group/seek"
        >
          <div className="relative w-full h-1.5 group-hover/seek:h-2 bg-white/25 rounded-full overflow-visible transition-all">
            <div
              className={`h-full rounded-full bg-gradient-to-r from-[#0956e8] via-sky-400 to-[#e5b842] ${
                isScrubbing ? '' : 'transition-[width] duration-100'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
            <span
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-[#e5b842] border-2 border-white shadow ${
                isScrubbing
                  ? 'w-4 h-4'
                  : 'w-3 h-3 sm:opacity-0 sm:group-hover/seek:opacity-100'
              }`}
              style={{ left: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Transport & Audio Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الفيديو'}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-white" />
              ) : (
                <Play className="w-4 h-4 fill-white mr-[-1px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="ترجيع 10 ثوانٍ"
              title="ترجيع 10 ثوانٍ"
              className="h-8 px-2 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="tabular-nums">-10ث</span>
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="تقديم 10 ثوانٍ"
              title="تقديم 10 ثوانٍ"
              className="h-8 px-2 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors"
            >
              <span className="tabular-nums">+10ث</span>
              <RotateCw className="w-3 h-3" />
            </button>

            {duration > 0 && (
              <span dir="ltr" className="text-[11px] font-bold text-white/90 px-1.5 tabular-nums">
                {formatReelSeconds(currentTime)} / {formatReelSeconds(duration)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
              aria-pressed={!isMuted}
              className="h-8 px-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-white" />
              )}
              <span className="hidden xs:inline sm:inline">{isMuted ? 'مكتوم' : 'الصوت'}</span>
            </button>

            <input
              type="range"
              dir="ltr"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              aria-label="مستوى الصوت"
              onChange={(e) => {
                const vid = videoRef.current;
                if (!vid) return;
                const val = Number(e.target.value);
                userExplicitlyMutedRef.current = val === 0;
                wasAutoplayMutedRef.current = false;
                vid.volume = val;
                vid.muted = val === 0;
                setVolume(val);
                setIsMuted(val === 0);
              }}
              className="hidden sm:block w-16 accent-[#e5b842] cursor-pointer"
            />

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
