/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إشعار ورابط سياسة الخصوصية لنماذج جمع البيانات في منصة الاجتماعية
 */

import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface PrivacyNoticeLinkProps {
  onNavigate?: (path: string) => void;
  onBeforeNavigate?: () => void;
  actionLabel?: string;
  className?: string;
}

export const PrivacyNoticeLink: React.FC<PrivacyNoticeLinkProps> = ({
  onNavigate,
  onBeforeNavigate,
  actionLabel = 'بإرسال هذا النموذج',
  className = '',
}) => {
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    onBeforeNavigate?.();
    if (onNavigate) {
      onNavigate('/privacy-policy');
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('al_ijtimaiah_navigate', { detail: { path: '/privacy-policy' } })
      );
    }
  };

  return (
    <div
      className={`flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 text-[11px] text-slate-600 leading-relaxed ${className}`}
    >
      <ShieldCheck className="w-4 h-4 text-[#0956e8] shrink-0 mt-0.5" />
      <span>
        {actionLabel}، فإنك تقر باطلاعك وموافقتك على{' '}
        <a
          href="/privacy-policy"
          onClick={handleClick}
          className="font-bold text-[#0956e8] hover:underline underline-offset-4 cursor-pointer"
        >
          سياسة الخصوصية وحماية البيانات
        </a>{' '}
        المعتمدة لدى منصة الاجتماعية.
      </span>
    </div>
  );
};
