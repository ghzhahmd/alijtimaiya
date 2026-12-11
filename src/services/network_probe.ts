/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * فاحص الاتصال النشط بالشبكة (Active Reachability Probe) - منصة الاجتماعية
 * يتجنب الاعتماد الأعمى على navigator.onLine أو أحداث المتصفح الكاذبة أثناء استقرار الشبكة.
 */

const PROBE_ENDPOINTS = ['/api/health', '/manifest.json'];
const DEFAULT_TIMEOUT_MS = 3500;
const CONFIRM_DELAY_MS = 350;

let lastKnownOnline: boolean =
  typeof navigator !== 'undefined' && navigator.onLine === false ? false : true;
let activeProbePromise: Promise<boolean> | null = null;
let initialized = false;
const probeListeners = new Set<(isOnline: boolean) => void>();

function notifyProbeListeners(nextOnline: boolean) {
  probeListeners.forEach((cb) => {
    try {
      cb(nextOnline);
    } catch {
      // Ignore listener error
    }
  });
}

async function pingEndpoint(url: string, timeoutMs: number): Promise<boolean> {
  if (typeof fetch === 'undefined') return true;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller !== null
      ? setTimeout(() => {
          try {
            controller.abort();
          } catch {}
        }, timeoutMs)
      : null;

  try {
    const separator = url.includes('?') ? '&' : '?';
    const response = await fetch(`${url}${separator}_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    // أي استجابة فعلية من الخادم (حتى 404/401) تعني وجود اتصال حقيقي بالإنترنت والخادم
    return response.status >= 200 && response.status < 500;
  } catch {
    return false;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

async function runSingleProbePass(timeoutMs: number): Promise<boolean> {
  for (const endpoint of PROBE_ENDPOINTS) {
    const ok = await pingEndpoint(endpoint, timeoutMs);
    if (ok) return true;
  }
  return false;
}

/**
 * تنفيذ فحص اتصال نشط وخفيف عبر /api/health ثم /manifest.json
 */
export async function probeConnectivity(options?: {
  timeoutMs?: number;
  retries?: number;
}): Promise<boolean> {
  if (typeof window === 'undefined') {
    lastKnownOnline = true;
    return true;
  }

  if (activeProbePromise) {
    return activeProbePromise;
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retries = options?.retries ?? 1;

  activeProbePromise = (async () => {
    try {
      let reachable = await runSingleProbePass(timeoutMs);
      if (!reachable && retries > 0) {
        await new Promise((resolve) => setTimeout(resolve, CONFIRM_DELAY_MS));
        reachable = await runSingleProbePass(timeoutMs);
      }

      if (reachable !== lastKnownOnline) {
        lastKnownOnline = reachable;
        notifyProbeListeners(reachable);
      } else {
        lastKnownOnline = reachable;
      }
      return reachable;
    } finally {
      activeProbePromise = null;
    }
  })();

  return activeProbePromise;
}

export function getLastKnownOnlineStatus(): boolean {
  return lastKnownOnline;
}

function ensureNetworkProbeListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('online', () => {
    void probeConnectivity({ timeoutMs: DEFAULT_TIMEOUT_MS, retries: 0 });
  });

  window.addEventListener('offline', () => {
    // التحقق الفعلي قبل إعلان انقطاع الاتصال لتفادي الإنذارات الكاذبة في المتصفح
    void probeConnectivity({ timeoutMs: 2500, retries: 1 });
  });

  // فحص أولي صامت بعد استقرار تحميل التطبيق
  setTimeout(() => {
    void probeConnectivity({ timeoutMs: DEFAULT_TIMEOUT_MS, retries: 1 });
  }, 600);
}

export function subscribeNetworkProbe(callback: (isOnline: boolean) => void): () => void {
  ensureNetworkProbeListeners();
  probeListeners.add(callback);
  callback(lastKnownOnline);
  return () => {
    probeListeners.delete(callback);
  };
}
