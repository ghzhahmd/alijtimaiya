/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * شريط التقدم الفعلي للرفع والتحميل - منصة الاجتماعية
 */

import React from 'react';
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { formatBytesCompact, type UploadProgressInfo } from '../utils/mediaProcessing';

interface MediaUploadProgressBarProps {
  progress: UploadProgressInfo | null;
  className?: string;
}

export const MediaUploadProgressBar: React.FC<MediaUploadProgressBarProps> = ({
  progress,
  className = '',
}) => {
  if (!progress) return null;

  const isCompleted = progress.stage === 'completed';
  const isError = progress.stage === 'error';
  const pct = Math.max(0, Math.min(100, Math.round(progress.percent || 0)));

  return (
    <div
      dir="rtl"
      data-testid="media-progress-bar"
      className={`rounded-xl border p-2.5 text-right transition-colors ${
        isError
          ? 'bg-rose-50 border-rose-200 text-rose-800'
          : isCompleted
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-blue-50/90 border-blue-200 text-blue-900'
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {isError ? (
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          ) : isCompleted ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin shrink-0" />
          )}
          <span className="truncate">
            {progress.label ||
              (progress.stage === 'downloading'
                ? 'جاري التحميل...'
                : progress.stage === 'completed'
                  ? 'اكتمل بنجاح'
                  : 'جاري الرفع...')}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[11px]">
          {progress.totalBytes > 0 && (
            <span className="text-[10px] opacity-80" dir="ltr">
              {formatBytesCompact(progress.loadedBytes)} / {formatBytesCompact(progress.totalBytes)}
            </span>
          )}
          <span className="font-black">{pct}%</span>
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden border border-black/5">
        <div
          className={`h-full rounded-full transition-all duration-150 ${
            isError
              ? 'bg-rose-500'
              : isCompleted
                ? 'bg-emerald-500'
                : 'bg-gradient-to-l from-[#0956e8] to-sky-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
