/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * طبقة التخزين المؤقت المحلي وانعدام زمن الاستجابة (Zero-Latency Cache Layer)
 * تجمع بين:
 * 1. الذاكرة السريعة (In-Memory Map) لانعدام زمن الاستجابة (Zero Latency)
 * 2. التخزين المحلي المتزامن (localStorage)
 * 3. التخزين المؤقت المتين عالي السعة (IndexedDB via Dexie)
 * 4. المزامنة الفورية عبر التبويبات المتعددة (Multi-tab Synchronization)
 */

import { localDb, reportIdbError } from '../local_db';

const STORAGE_PREFIX = 'al_ijtimaiah_db_';

// مخزن الذاكرة الفوري (In-Memory Fast Cache) لقراءات 0ms
const memoryCache = new Map<string, any>();

// قناة بث التغييرات بين تبويبات المتصفح (BroadcastChannel)
let syncChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    syncChannel = new BroadcastChannel('al_ijtimaiah_db_bus');
    syncChannel.onmessage = (event) => {
      const { table, data } = event.data || {};
      if (table && data) {
        memoryCache.set(table, data);
        if (table === 'settings' && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_settings_updated', { detail: data }));
        }
      }
    };
  } catch (err) {
    console.warn('BroadcastChannel initialization error:', err);
  }
}

/**
 * تهيئة واستباق تدفئة الذاكرة من IndexedDB إذا كان التخزين المحلي فارغاً أو يحتاج لمطابقة
 */
export async function warmCacheFromIndexedDB(forceOverwrite = false): Promise<void> {
  try {
    if (forceOverwrite) {
      memoryCache.clear();
    }
    const items = await localDb.collections.toArray();
    for (const item of items) {
      const existingMem = memoryCache.get(item.name);
      const isNewerSettingsItem =
        item.name === 'settings' &&
        item.data?.updated_at &&
        (!existingMem?.updated_at ||
          Date.parse(item.data.updated_at) > Date.parse(existingMem.updated_at));
      if (
        forceOverwrite ||
        !memoryCache.has(item.name) ||
        isNewerSettingsItem ||
        (Array.isArray(existingMem) && existingMem.length === 0 && Array.isArray(item.data) && item.data.length > 0)
      ) {
        memoryCache.set(item.name, item.data);
      }

      if (typeof window !== 'undefined') {
        const key = `${STORAGE_PREFIX}${item.name}`;
        const existingLocalRaw = localStorage.getItem(key);
        const shouldFillLocal =
          forceOverwrite ||
          !existingLocalRaw ||
          isNewerSettingsItem ||
          (existingLocalRaw === '[]' && Array.isArray(item.data) && item.data.length > 0);
        if (shouldFillLocal && !item.name.startsWith('p2_') && item.name !== 'tenants') {
          try {
            localStorage.setItem(key, JSON.stringify(item.data));
            if (item.name === 'settings') {
              window.dispatchEvent(new CustomEvent('al_ijtimaiah_settings_updated', { detail: item.data }));
            } else {
              window.dispatchEvent(new CustomEvent('al_ijtimaiah_db_updated', { detail: { table: item.name } }));
            }
          } catch (quotaErr) {
            reportIdbError(`localStorage.set:${key}`, quotaErr);
          }
        }
      }

      if (item.name === 'tenants' && typeof window !== 'undefined') {
        const rawTenants = localStorage.getItem('al_ijtimaiah_tenants');
        if ((forceOverwrite || !rawTenants) && Array.isArray(item.data)) {
          try {
            localStorage.setItem('al_ijtimaiah_tenants', JSON.stringify(item.data));
            window.dispatchEvent(new CustomEvent('al_ijtimaiah_tenants_updated'));
          } catch (quotaErr) {
            reportIdbError('localStorage.set:al_ijtimaiah_tenants', quotaErr);
          }
        }
      }

      // دعم جداول المرحلة الثانية (p2_*) لانعدام زمن الاستجابة في كافة الصفحات
      if (item.name.startsWith('p2_')) {
        const p2Table = item.name.slice(3);
        const p2Key = `al_ijtimaiah_p2_${p2Table}`;
        if (typeof window !== 'undefined') {
          const existingP2Raw = localStorage.getItem(p2Key);
          const shouldFillP2 =
            forceOverwrite ||
            !existingP2Raw ||
            (existingP2Raw === '[]' && Array.isArray(item.data) && item.data.length > 0);
          if (shouldFillP2) {
            try {
              localStorage.setItem(p2Key, JSON.stringify(item.data));
              window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: p2Table } }));
            } catch (quotaErr) {
              reportIdbError(`localStorage.set:${p2Key}`, quotaErr);
            }
          }
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('al_ijtimaiah_p2_cache_sync', {
              detail: { table: p2Table, data: item.data, warmOnly: !forceOverwrite },
            })
          );
        }
      }
    }

    // مزامنة الإعلانات المخزنة في localDb.ads عند إعادة التسخين الكامل
    if (forceOverwrite && typeof window !== 'undefined') {
      try {
        const ads = await localDb.ads.toArray();
        if (ads.length > 0) {
          const activeAds = ads.filter((a) => !a.deleted_at);
          localStorage.setItem('al_ijtimaiah_ads', JSON.stringify(activeAds));
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_ads_updated'));
        }
      } catch (adsErr) {
        reportIdbError('rewarmAds', adsErr);
      }
    }
  } catch (err) {
    reportIdbError('warmCacheFromIndexedDB', err);
  }
}

/**
 * إعادة تسخين شاملة لكافة الذاكرة الفورية ومخازن المتصفح بعد استعادة نسخة احتياطية
 */
export async function rewarmAllCaches(): Promise<void> {
  await warmCacheFromIndexedDB(true);
}

// تشغيل استباق التدفئة تلقائياً في الخلفية
if (typeof window !== 'undefined') {
  setTimeout(() => {
    warmCacheFromIndexedDB(false).catch(() => {});
  }, 100);
}

/**
 * قراءة البيانات المحلية بانعدام زمن الاستجابة (Zero Latency)
 */
export function getLocal<T>(table: string, fallback: T): T {
  // 1. الفحص الفوري في الذاكرة (0ms Latency)
  if (memoryCache.has(table)) {
    return memoryCache.get(table) as T;
  }

  // 2. الفحص في التخزين المتزامن localStorage
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = localStorage.getItem(`${STORAGE_PREFIX}${table}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryCache.set(table, parsed);
        return parsed as T;
      }
    }
  } catch (err) {
    console.warn(`خطأ قراءة الجدول المحلي ${table} من localStorage:`, err);
  }

  // 3. اعتماد القيمة الافتراضية وحفظها في الذاكرة المؤقتة
  memoryCache.set(table, fallback);
  return fallback;
}

/**
 * حفظ البيانات محلياً وبثها إلى الذاكرة وlocalStorage وIndexedDB
 */
export function setLocal<T>(table: string, data: T): void {
  // 1. التحديث الفوري في الذاكرة (Zero Latency)
  memoryCache.set(table, data);

  // 2. الحفظ في localStorage
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(`${STORAGE_PREFIX}${table}`, JSON.stringify(data));
    }
  } catch (err) {
    reportIdbError(`localStorage.set:${table}`, err);
  }

  // 3. الحفظ المتين في IndexedDB لدعم السعة العالية والعمل المتقدم دون اتصال
  localDb.collections
    .put({
      name: table,
      data,
      updated_at: new Date().toISOString(),
    })
    .catch((idbErr) => {
      reportIdbError(`collections.put:${table}`, idbErr);
    });

  // 4. إشعار التبويبات الأخرى بتحديث البيانات فوراً
  if (syncChannel) {
    try {
      syncChannel.postMessage({ table, data });
    } catch {
      // Ignore channel error
    }
  }
}

/**
 * مسح عنصر من الذاكرة المؤقتة والتخزين المحلي
 */
export function clearLocal(table: string): void {
  memoryCache.delete(table);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(`${STORAGE_PREFIX}${table}`);
    }
    localDb.collections.delete(table).catch((err) => {
      reportIdbError(`collections.delete:${table}`, err);
    });
  } catch (err) {
    reportIdbError(`clearLocal:${table}`, err);
  }
}
