/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * زر تثبيت التطبيق PWA - منصة الاجتماعية
 */

import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'footer' | 'sidebar' | 'drawer' }> = ({ variant = 'header' }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (isInstalled) return null;

  return (
    <>
      <button
        onClick={handleInstallClick}
        title="تثبيت منصة الاجتماعية كتطبيق PWA"
        aria-label="تثبيت التطبيق"
        className={
          variant === 'header'
            ? 'flex items-center justify-center p-2 text-[#0956e8] bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors border border-blue-200 shadow-xs cursor-pointer'
            : variant === 'drawer'
            ? 'w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-[#0956e8] bg-[#0956e8]/8 hover:bg-[#0956e8]/14 rounded-xl transition-colors border border-[#0956e8]/25 cursor-pointer'
            : variant === 'sidebar'
            ? 'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-[#0956e8]/80 hover:bg-[#063fb0] rounded-lg transition-colors border border-blue-300/35 cursor-pointer'
            : 'inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer'
        }
      >
        {isIOS ? <Smartphone className="w-4 h-4" /> : <Download className="w-4 h-4" />}
        {variant !== 'header' && <span>تثبيت التطبيق</span>}
      </button>

      {/* نافذة إرشادية لمستخدمي iOS */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">تثبيت المنصة على أجهزة Apple</h3>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="flex items-start gap-2">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-[#0956e8] text-xs font-bold flex items-center justify-center">١</span>
                <p>اضغط على زر <strong>المشاركة (Share)</strong> في شريط متصفح Safari السفلي.</p>
              </div>
              <div className="flex items-start gap-2">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-[#0956e8] text-xs font-bold flex items-center justify-center">٢</span>
                <p>مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</p>
              </div>
              <div className="flex items-start gap-2">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-[#0956e8] text-xs font-bold flex items-center justify-center">٣</span>
                <p>اضغط على <strong>إضافة</strong> ليظهر تطبيق "الاجتماعية" مباشرة على شاشتك.</p>
              </div>
            </div>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 w-full rounded-xl bg-[#0956e8] py-2.5 text-sm font-semibold text-white hover:bg-[#063fb0] transition"
            >
              تم الفهم
            </button>
          </div>
        </div>
      )}
    </>
  );
};
