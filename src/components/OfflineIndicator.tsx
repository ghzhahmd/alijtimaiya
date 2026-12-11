/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * مؤشر الاتصال بالشبكة وحالة عدم الاتصال - منصة الاجتماعية
 * يعتمد على فحص الاتصال النشط الفعلي (network_probe) مع زر فحص يدوي لتفادي الشريط الكاذب.
 */

import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import {
  getLastKnownOnlineStatus,
  probeConnectivity,
  subscribeNetworkProbe,
} from '../services/network_probe';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() => getLastKnownOnlineStatus());
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeNetworkProbe((online) => {
      setIsOnline(online);
    });
    return unsubscribe;
  }, []);

  const handleRecheck = async () => {
    if (isChecking) return;
    setIsChecking(true);
    try {
      const online = await probeConnectivity({ timeoutMs: 3500, retries: 0 });
      setIsOnline(online);
    } finally {
      setIsChecking(false);
    }
  };

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center justify-between gap-3 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xl"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span className="truncate sm:whitespace-normal">
          لا يوجد اتصال مستقر بالإنترنت — تعمل المنصة حالياً بالوضع المحلي
        </span>
      </div>
      <button
        type="button"
        onClick={handleRecheck}
        disabled={isChecking}
        className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-[11px] font-bold text-white transition disabled:opacity-60 cursor-pointer"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
        <span>فحص الاتصال</span>
      </button>
    </div>
  );
};
