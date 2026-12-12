/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Service Worker - منصة الاجتماعية (PWA & Offline Support)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

const CACHE_NAME = 'al-ijtimaiah-cache-v10';
const OFFLINE_SYNC_TAG = 'al-ijtimaiah-offline-sync';
const STATIC_ASSETS = [
  '/logo-alijtimaiah.png',
  '/favicon.png',
  '/manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => undefined);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return undefined;
        })
      );
    })
  );
  self.clients.claim();
});

async function notifyClientsToSync(source = 'sw') {
  const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clientList) {
    try {
      client.postMessage({
        type: 'TRIGGER_OFFLINE_SYNC',
        source,
        timestamp: Date.now(),
      });
    } catch {
      // ignore messaging error for closing client
    }
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === OFFLINE_SYNC_TAG) {
    event.waitUntil(notifyClientsToSync('background-sync'));
  }
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'SYNC_NOW') {
    event.waitUntil(notifyClientsToSync('sw-message'));
  }
});

function isCacheableStaticResponse(requestPathname, response) {
  if (!response || !response.ok || response.status !== 200 || response.type !== 'basic') {
    return false;
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isScriptOrStyleRequest =
    requestPathname.endsWith('.js') || requestPathname.endsWith('.mjs') || requestPathname.endsWith('.css');
  const isHtmlResponse = contentType.includes('text/html');
  return !(isScriptOrStyleRequest && isHtmlResponse);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }

  // عدم اعتراض أو تخزين الطلبات الخارجية (Supabase / CDNs / YouTube) أو مسارات API والمشاركة
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/share/') ||
    url.pathname.startsWith('/rest/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/storage/')
  ) {
    return;
  }

  // طلبات التنقل (HTML): Network-first مع cache: 'no-store' لضمان عدم تقديم index.html قديم
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok && response.status === 200) {
            const contentType = (response.headers.get('content-type') || '').toLowerCase();
            if (contentType.includes('text/html')) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone)).catch(() => {});
            }
          }
          return response;
        })
        .catch(() => {
          return caches.match('/index.html').then((cachedHtml) => {
            if (cachedHtml) return cachedHtml;
            return new Response('<!doctype html><html dir="rtl" lang="ar"><body><p>لا يوجد اتصال بالإنترنت</p></body></html>', {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            });
          });
        })
    );
    return;
  }

  // الأصول الثابتة المبنية ببصمة Hash داخل /assets/ (JS, CSS, الصور المولدة من Vite):
  // استراتيجية Cache-First لتقديمها فوراً من الكاش وتخزينها عند أول طلب ناجح (status === 200)
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request)
          .then((networkResponse) => {
            if (isCacheableStaticResponse(url.pathname, networkResponse)) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, responseClone);
              }).catch(() => {});
            }
            return networkResponse;
          })
          .catch(() => new Response('', { status: 408, statusText: 'Offline Asset Not Cached' }));
      })
    );
    return;
  }

  // باقي الأصول الثابتة لنفس النطاق فقط: Network-first مع عدم تخزين استجابات الخطأ أو الردود غير المتوافقة
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (isCacheableStaticResponse(url.pathname, response)) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          }).catch(() => {});
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request).then((cached) => {
          if (cached) {
            return cached;
          }
          return new Response('', { status: 408, statusText: 'Offline Asset Not Cached' });
        });
      })
  );
});
