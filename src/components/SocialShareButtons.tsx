/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * مكون أيقونات وسائل التواصل الاجتماعي الموحدة (Social Share Buttons)
 * 1. أيقونات دائرية ملونة ومميزة بصرياً بكل منصة (تويتر/X، فيسبوك، واتساب، تلجرام، ونسخ الرابط) بدون أسماء
 * 2. آلية المشاركة المتقدمة: إرفاق الرابط المختصر النظيف أسفل نص الخبر/البطاقة مع دعم الصورة المصغرة (OpenGraph)
 */

import React, { useState } from 'react';
import { Copy, Check, Share2 } from 'lucide-react';
import { dbService } from '../services/db';

export interface SocialShareButtonsProps {
  title: string;
  summary?: string;
  url: string;
  imageUrl?: string;
  categoryLabel?: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'light' | 'dark';
  showShareLabel?: boolean;
  className?: string;
}

export const SocialShareButtons: React.FC<SocialShareButtonsProps> = ({
  title,
  summary = '',
  url,
  categoryLabel = 'مبادرة اجتماعية',
  size = 'sm',
  variant = 'light',
  showShareLabel = false,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  // اسم المنصة المعتمد
  const platformName = dbService.getSettings()?.value?.name || 'الاجتماعية';

  // تنظيف وتجهيز النص المتقدم للمشاركة متضمناً الرابط المختصر النظيف في الأسفل
  const cleanTitle = title.trim();
  const cleanSummary = summary.trim();
  const shortSummary =
    cleanSummary.length > 180 ? `${cleanSummary.slice(0, 177).trim()}...` : cleanSummary;

  // نص المشاركة المنسق للمنصات (يتضمن الرابط المختصر النظيف أسفل النص)
  const fullShareText = `✨ *${platformName} | ${categoryLabel}:*
*${cleanTitle}*

${shortSummary ? `${shortSummary}\n\n` : ''}🎯 *التفاصيل والمشاركة المباشرة:*
${url}`;

  const twitterText = `✨ ${cleanTitle} | ${platformName}\n${shortSummary ? `${shortSummary.slice(0, 110)}...\n` : ''}`;

  const shareLinks = {
    // 1. تويتر / X
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(twitterText)}&url=${encodeURIComponent(url)}`,
    // 2. فيسبوك (Facebook)
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(`${cleanTitle} - ${platformName}`)}`,
    // 3. واتساب (WhatsApp)
    whatsapp: `https://api.whatsapp.com/send?text=${encodeURIComponent(fullShareText)}`,
    // 4. تلجرام (Telegram)
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`${cleanTitle} | ${platformName}${shortSummary ? `\n${shortSummary}` : ''}`)}`,
  };

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(fullShareText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = fullShareText;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.warn('تعذر نسخ الرابط:', err);
    }
  };

  // أبعاد الأيقونات الدائرية الملونة المميزة بصرياً بحجم أنيق ومتناسق مع البطاقات
  const btnSize = size === 'xs' ? 'w-[18px] h-[18px]' : size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';
  const iconSize = size === 'xs' ? 'w-2.5 h-2.5' : size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5';
  const gapClass = size === 'xs' ? 'gap-[3px]' : 'gap-1.5';
  const commonBtnClass = `${btnSize} rounded-full transition-all duration-200 flex items-center justify-center shrink-0 hover:scale-110 active:scale-95 cursor-pointer shadow-2xs hover:shadow-sm`;

  return (
    <div
      className={`flex items-center ${gapClass} ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {showShareLabel && (
        <span
          className={`text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ml-1 ${
            variant === 'dark' ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          <Share2 className="w-3 h-3 text-slate-400" />
          <span>مشاركة:</span>
        </span>
      )}

      {/* 1. تويتر / X - أسود/فضي دائري بارز - أيقونة فقط */}
      <a
        href={shareLinks.x}
        target="_blank"
        rel="noopener noreferrer"
        title="مشاركة عبر تويتر / X"
        aria-label="مشاركة عبر تويتر / X"
        className={`${commonBtnClass} bg-[#06328a] text-white hover:bg-[#0956e8] ring-1 ${
          variant === 'dark' ? 'ring-blue-400/60' : 'ring-blue-900/15'
        }`}
      >
        <svg className={`${iconSize} fill-current`} viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </a>

      {/* 2. فيسبوك - أزرق فيسبوك دائري مميز - أيقونة فقط */}
      <a
        href={shareLinks.facebook}
        target="_blank"
        rel="noopener noreferrer"
        title="مشاركة عبر فيسبوك"
        aria-label="مشاركة عبر فيسبوك"
        className={`${commonBtnClass} bg-[#1877F2] text-white hover:bg-[#1464D0]`}
      >
        <svg className={`${iconSize} fill-current`} viewBox="0 0 24 24">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      </a>

      {/* 3. واتساب - أخضر واتساب دائري مميز - أيقونة فقط */}
      <a
        href={shareLinks.whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        title="مشاركة عبر واتساب"
        aria-label="مشاركة عبر واتساب"
        className={`${commonBtnClass} bg-[#25D366] text-white hover:bg-[#1EBE5B]`}
      >
        <svg className={`${iconSize} fill-current`} viewBox="0 0 24 24">
          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z" />
        </svg>
      </a>

      {/* 4. تلجرام - أزرق تلجرام دائري مميز - أيقونة فقط */}
      <a
        href={shareLinks.telegram}
        target="_blank"
        rel="noopener noreferrer"
        title="مشاركة عبر تلجرام"
        aria-label="مشاركة عبر تلجرام"
        className={`${commonBtnClass} bg-[#229ED9] text-white hover:bg-[#1B8BC2]`}
      >
        <svg className={`${iconSize} fill-current`} viewBox="0 0 24 24">
          <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.121l-6.871 4.326-2.962-.924c-.643-.204-.657-.643.136-.953l11.57-4.461c.537-.194 1.006.131.832.942z" />
        </svg>
      </a>

      {/* 5. زر نسخ الرابط وتفاصيل المشاركة - كحلي دائري مميز - أيقونة فقط */}
      <button
        type="button"
        onClick={handleCopyLink}
        title={copied ? 'تم نسخ الرابط والتفاصيل بنجاح!' : 'نسخ الرابط وتفاصيل المشاركة'}
        aria-label="نسخ الرابط وتفاصيل المشاركة"
        className={`relative ${commonBtnClass} ${
          copied
            ? 'bg-emerald-600 text-white ring-2 ring-emerald-300'
            : variant === 'dark'
              ? 'bg-[#0956e8] text-white hover:bg-[#063fb0] ring-1 ring-blue-300/50'
              : 'bg-[#06328a] text-white hover:bg-[#0956e8]'
        }`}
      >
        {copied ? (
          <Check className={`${iconSize} stroke-[2.5]`} />
        ) : (
          <Copy className={iconSize} />
        )}

        {/* تلميح مؤقت عند النسخ */}
        {copied && (
          <span className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#06328a] text-white text-[9px] font-bold whitespace-nowrap shadow-md pointer-events-none animate-fadeIn">
            تم النسخ!
          </span>
        )}
      </button>
    </div>
  );
};
