/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * محرك الإعلانات الداخلي والتحليلات الآمنة - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المعمارية:
 * - كافة عمليات الإنشاء، القراءة، التعديل والحذف (CRUD) تتم أولاً على IndexedDB (عبر Dexie.js)
 * - مزامنة ثنائية الاتجاه موثوقة مع جدول advertisements في Supabase (ومسار الخادم /api/content/advertisements)
 * - التزام كامل بمخطط Supabase (UUID صالحة، الحذف المرن deleted_at، وقيم ad_type المعتمدة)
 * - إطلاق أحداث تفاعلية فورية لإعادة تصيير لوحة التحكم والصفحات العامة لحظياً
 */

import { Advertisement, AdPlacement, AdType, AdAnalyticsReport } from '../types/phase3';
import { localDb, LocalAd } from './local_db';
import { offlineSync } from './offline_sync_bridge';
import { backupRestore } from './backup_restore';
import { getSupabaseClient } from './supabase';

const ADS_STORAGE_KEY = 'al_ijtimaiah_ads';
const SESSION_IMPRESSIONS_KEY = 'al_ijtimaiah_ad_session_impressions';
export const ADS_UPDATED_EVENT = 'al_ijtimaiah_ads_updated';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_AD_CATEGORIES = new Set(['awareness', 'partnership', 'campaign_sponsor', 'service']);
const VALID_AD_FORMATS = new Set<AdType>(['image', 'video', 'html_sandbox']);
const VALID_AD_PLACEMENTS = new Set<AdPlacement>([
  'top_header',
  'ticker',
  'in_feed_projects',
  'between_sections',
  'sponsored_market',
  'floating_widget',
  'interstitial_video',
  'inline_content',
  'bottom_footer',
]);

export function isValidAdUuid(id?: string | null): boolean {
  return typeof id === 'string' && UUID_REGEX.test(id);
}

export function generateAdUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeAdDate(raw?: string | null, fallback?: string): string {
  const cleaned = typeof raw === 'string' ? raw.trim().slice(0, 10) : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }
  return fallback || new Date().toISOString().split('T')[0];
}

function normalizeAdRecord(raw: any): LocalAd {
  const now = new Date().toISOString();
  const today = now.split('T')[0];
  const defaultEnd = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
  const startDate = normalizeAdDate(raw?.start_date, today);
  let endDate = normalizeAdDate(raw?.end_date, defaultEnd);
  if (endDate < startDate) endDate = startDate;

  const validType: AdType = VALID_AD_FORMATS.has(raw?.type) ? raw.type : 'image';
  const validPlacement: AdPlacement = VALID_AD_PLACEMENTS.has(raw?.placement) ? raw.placement : 'top_header';
  const validCategory = VALID_AD_CATEGORIES.has(raw?.ad_type) ? raw.ad_type : 'awareness';

  return {
    id: isValidAdUuid(raw?.id) ? raw.id : generateAdUuid(),
    title: String(raw?.title || 'إعلان مجتمعي').trim() || 'إعلان مجتمعي',
    type: validType,
    placement: validPlacement,
    ad_type: validCategory,
    image_url: raw?.image_url ? String(raw.image_url).trim() : '',
    video_url: raw?.video_url ? String(raw.video_url).trim() : '',
    target_url: raw?.target_url ? String(raw.target_url).trim() : '',
    sandbox_html: raw?.sandbox_html ? String(raw.sandbox_html) : '',
    skip_seconds: Math.max(0, Math.min(60, Math.round(Number(raw?.skip_seconds ?? 5) || 0))),
    priority: Math.max(1, Math.min(10, Math.round(Number(raw?.priority ?? 5) || 5))),
    is_active: raw?.is_active !== false,
    frequency_cap_per_user: Math.max(1, Math.min(100, Math.round(Number(raw?.frequency_cap_per_user ?? 3) || 3))),
    start_date: startDate,
    end_date: endDate,
    advertiser_name: raw?.advertiser_name ? String(raw.advertiser_name).trim() : '',
    advertiser_phone: raw?.advertiser_phone ? String(raw.advertiser_phone).trim() : '',
    impressions_count: Math.max(0, Math.round(Number(raw?.impressions_count ?? 0) || 0)),
    clicks_count: Math.max(0, Math.round(Number(raw?.clicks_count ?? 0) || 0)),
    total_view_duration_seconds: Math.max(0, Math.round(Number(raw?.total_view_duration_seconds ?? 0) || 0)),
    deleted_at: raw?.deleted_at || null,
    created_at: raw?.created_at || now,
    updated_at: raw?.updated_at || now,
  };
}

function buildDbAdPayload(ad: LocalAd): Record<string, any> {
  return {
    id: isValidAdUuid(ad.id) ? ad.id : generateAdUuid(),
    title: ad.title,
    placement: ad.placement,
    image_url: ad.image_url ? ad.image_url.trim() : null,
    video_url: ad.video_url ? ad.video_url.trim() : null,
    target_url: ad.target_url ? ad.target_url.trim() : null,
    sandbox_html: ad.sandbox_html ? ad.sandbox_html : null,
    type: VALID_AD_FORMATS.has(ad.type) ? ad.type : 'image',
    ad_type: VALID_AD_CATEGORIES.has(ad.ad_type || '') ? ad.ad_type : 'awareness',
    start_date: normalizeAdDate(ad.start_date),
    end_date: normalizeAdDate(ad.end_date, normalizeAdDate(ad.start_date)),
    skip_seconds: Math.max(0, Math.min(60, Math.round(Number(ad.skip_seconds ?? 5) || 0))),
    priority: Math.max(1, Math.min(10, Math.round(Number(ad.priority ?? 5) || 5))),
    frequency_cap_per_user: Math.max(1, Math.min(100, Math.round(Number(ad.frequency_cap_per_user ?? 3) || 3))),
    advertiser_name: ad.advertiser_name ? ad.advertiser_name.trim() : null,
    advertiser_phone: ad.advertiser_phone ? ad.advertiser_phone.trim() : null,
    impressions_count: Math.max(0, Math.round(Number(ad.impressions_count ?? 0) || 0)),
    clicks_count: Math.max(0, Math.round(Number(ad.clicks_count ?? 0) || 0)),
    total_view_duration_seconds: Math.max(0, Math.round(Number(ad.total_view_duration_seconds ?? 0) || 0)),
    is_active: ad.is_active !== false,
    deleted_at: ad.deleted_at || null,
    created_at: ad.created_at || new Date().toISOString(),
    updated_at: ad.updated_at || new Date().toISOString(),
  };
}

class AdEngineService {
  private inMemoryAds: LocalAd[] = [];
  private isInitialized: boolean = false;
  private activeSyncPromise: Promise<Advertisement[]> | null = null;
  private recentImpressions: Map<string, number> = new Map();

  constructor() {
    // قراءة فورية مبدئية من localStorage إن وُجدت ريثما تكتمل قراءة IndexedDB و Supabase
    this.hydrateFromLocalStorageSync();
    this.initDatabase();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.syncFromSupabase().catch(() => {});
      });
      window.addEventListener('al_ijtimaiah_ads_updated', (ev: Event) => {
        const detail = (ev as CustomEvent)?.detail;
        if (!detail || detail.count === undefined) {
          this.hydrateFromLocalStorageSync();
        }
      });
    }
  }

  private hydrateFromLocalStorageSync(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(ADS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        this.inMemoryAds = parsed.map((item) => normalizeAdRecord(item)).filter((a) => !a.deleted_at);
      }
    } catch {
      // Ignore parse errors
    }
  }

  private notifyAdsUpdated(): void {
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent(ADS_UPDATED_EVENT, { detail: { count: this.getAds().length } }));
      } catch {
        // Ignore event dispatch errors
      }
    }
  }

  private async getApiAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('al_ijtimaiah_auth_user');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed?.token) {
            headers['Authorization'] = `Bearer ${parsed.token}`;
          }
        }
      }
    } catch {}

    try {
      const client = getSupabaseClient();
      if (client) {
        const { data } = await client.auth.getSession();
        const supaToken = data?.session?.access_token;
        if (supaToken) {
          headers['x-supabase-auth'] = supaToken;
          if (!headers['Authorization']) {
            headers['Authorization'] = `Bearer ${supaToken}`;
          }
        }
      }
    } catch {}

    return headers;
  }

  private getSessionImpressions(): Record<string, number> {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const raw = sessionStorage.getItem(SESSION_IMPRESSIONS_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch {}
    return {};
  }

  private incrementSessionImpression(adId: string): void {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const counts = this.getSessionImpressions();
        counts[adId] = (counts[adId] || 0) + 1;
        sessionStorage.setItem(SESSION_IMPRESSIONS_KEY, JSON.stringify(counts));
      }
    } catch {}
  }

  /**
   * تهيئة قاعدة البيانات المحلية وترحيل المعرفات القديمة ثم المزامنة مع Supabase
   */
  private async initDatabase(): Promise<void> {
    try {
      const dbAds = await localDb.ads.toArray();
      if (dbAds && dbAds.length > 0) {
        const migrated: LocalAd[] = [];
        for (const item of dbAds) {
          if (item.deleted_at) continue;
          const normalized = normalizeAdRecord(item);
          if (!isValidAdUuid(item.id)) {
            await localDb.ads.delete(item.id).catch(() => {});
            await localDb.ads.put(normalized).catch(() => {});
          }
          migrated.push(normalized);
        }
        if (migrated.length > 0) {
          this.inMemoryAds = migrated;
          this.saveLocalBackup();
          this.notifyAdsUpdated();
        }
      } else if (this.inMemoryAds.length > 0) {
        for (const ad of this.inMemoryAds) {
          await localDb.ads.put(ad).catch(() => {});
        }
      }

      this.isInitialized = true;
      await this.syncFromSupabase();
    } catch (err) {
      console.warn('تنبيه أثناء تهيئة مخزن إعلانات IndexedDB و Supabase:', err);
      this.isInitialized = true;
    }
  }

  /**
   * مزامنة الإعلانات الحقيقية من جدول advertisements في Supabase (مع بديل الخادم)
   */
  public async syncFromSupabase(): Promise<Advertisement[]> {
    if (this.activeSyncPromise) {
      return this.activeSyncPromise;
    }

    this.activeSyncPromise = (async () => {
      try {
        const isOnline = typeof navigator === 'undefined' || navigator.onLine;
        if (!isOnline) {
          return this.getAds();
        }

        let remoteRows: any[] | null = null;
        const client = getSupabaseClient();

        if (client) {
          const { data, error } = await client
            .from('advertisements')
            .select('*')
            .is('deleted_at', null)
            .order('created_at', { ascending: false });

          if (!error && Array.isArray(data)) {
            remoteRows = data;
          }
        }

        if (remoteRows === null && typeof fetch !== 'undefined') {
          try {
            const res = await fetch('/api/content/advertisements');
            if (res.ok) {
              const json = await res.json();
              if (Array.isArray(json?.data)) {
                remoteRows = json.data;
              }
            }
          } catch {}
        }

        if (remoteRows !== null) {
          const normalizedRemote = remoteRows
            .filter((r) => !r.deleted_at)
            .map((r) => normalizeAdRecord(r));

          // الحفاظ مؤقتاً على أي إعلانات محلية قيد الانتظار في طابور المزامنة حتى لا تضيع قبل رفعها
          const pendingIds = new Set<string>();
          try {
            const pendingQueue = await localDb.sync_queue
              .filter(
                (q) =>
                  q.table === 'advertisements' &&
                  q.action !== 'delete' &&
                  (q.syncStatus === 'saved_local' || q.syncStatus === 'syncing' || q.syncStatus === 'failed')
              )
              .toArray();
            pendingQueue.forEach((q) => {
              if (q.data?.id && isValidAdUuid(q.data.id)) {
                pendingIds.add(q.data.id);
              }
            });
          } catch {}

          const remoteIds = new Set(normalizedRemote.map((a) => a.id));
          const merged: LocalAd[] = [...normalizedRemote];

          for (const localAd of this.inMemoryAds) {
            if (!localAd.deleted_at && !remoteIds.has(localAd.id) && pendingIds.has(localAd.id)) {
              merged.unshift(localAd);
            }
          }

          this.inMemoryAds = merged;
          await localDb.ads.clear().catch(() => {});
          if (merged.length > 0) {
            await localDb.ads.bulkPut(merged).catch(async () => {
              for (const item of merged) {
                await localDb.ads.put(item).catch(() => {});
              }
            });
          }
          this.saveLocalBackup();
          this.notifyAdsUpdated();
        }
      } catch (err) {
        console.warn('تنبيه أثناء مزامنة الإعلانات من Supabase:', err);
      } finally {
        this.activeSyncPromise = null;
      }

      return this.getAds();
    })();

    return this.activeSyncPromise;
  }

  /**
   * جلب جميع الإعلانات النشطة وغير المحذوفة (قراءة فورية من الذاكرة)
   */
  public getAds(): Advertisement[] {
    return this.inMemoryAds
      .filter((a) => !a.deleted_at)
      .sort((a, b) => (b.priority || 5) - (a.priority || 5) || (b.created_at || '').localeCompare(a.created_at || ''));
  }

  public async getAdsAsync(): Promise<Advertisement[]> {
    try {
      const all = await localDb.ads.toArray();
      return all.filter((a) => !a.deleted_at);
    } catch {
      return this.getAds();
    }
  }

  public getAdById(id: string): Advertisement | null {
    return this.getAds().find((a) => a.id === id) || null;
  }

  /**
   * جلب الإعلانات النشطة المطابقة للموضع والجدولة الزمنية مع احترام سقف التكرار للمستخدم
   */
  public getActiveAdsByPlacement(placement: AdPlacement): Advertisement[] {
    return this.getActiveAdsByPlacements([placement]);
  }

  /**
   * جلب الإعلانات النشطة لموضع أو عدة مواضع متوافقة (لدعم التوافق الرجعي مع المواضع السابقة)
   */
  public getActiveAdsByPlacements(placements: AdPlacement[]): Advertisement[] {
    const now = new Date().toISOString().split('T')[0];
    const sessionCounts = this.getSessionImpressions();
    const placementSet = new Set<AdPlacement>(placements);

    return this.getAds()
      .filter((ad) => {
        if (!ad.is_active) return false;
        if (!placementSet.has(ad.placement)) return false;
        if (ad.start_date && ad.start_date > now) return false;
        if (ad.end_date && ad.end_date < now) return false;

        const cap = ad.frequency_cap_per_user || 3;
        const viewedInSession = sessionCounts[ad.id] || 0;
        if (viewedInSession >= cap) {
          return false;
        }

        return true;
      })
      .sort((a, b) => (b.priority || 5) - (a.priority || 5));
  }

  private async persistAnalyticsPatch(
    adId: string,
    patch: Record<string, any>,
    trackEvent: { event: 'impression' | 'click' | 'duration'; durationSeconds?: number }
  ): Promise<void> {
    if (!isValidAdUuid(adId)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    try {
      const client = getSupabaseClient();
      if (client) {
        const { error } = await client
          .from('advertisements')
          .update(patch)
          .eq('id', adId);
        if (!error) return;
      }
    } catch {}

    if (typeof fetch !== 'undefined') {
      try {
        await fetch(`/api/ads/${adId}/track`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(trackEvent),
        });
      } catch {}
    }
  }

  /**
   * تسجيل ظهور للإعلان مع منع التكرار العشوائي في نافذة 5 ثوانٍ ومزامنة Supabase
   */
  public recordImpression(adId: string): void {
    if (!adId) return;

    const lastSeen = this.recentImpressions.get(adId) || 0;
    const nowMs = Date.now();
    if (nowMs - lastSeen < 5000) {
      return;
    }
    this.recentImpressions.set(adId, nowMs);
    this.incrementSessionImpression(adId);

    const target = this.inMemoryAds.find((a) => a.id === adId);
    if (target) {
      const nowIso = new Date().toISOString();
      target.impressions_count = (target.impressions_count || 0) + 1;
      target.updated_at = nowIso;

      localDb.ads.put(target).catch(() => {});
      this.saveLocalBackup();
      this.notifyAdsUpdated();

      this.persistAnalyticsPatch(
        adId,
        { impressions_count: target.impressions_count, updated_at: nowIso },
        { event: 'impression' }
      ).catch(() => {});
    }
  }

  /**
   * تسجيل مدة المشاهدة الفعلية للإعلان بالثواني ومزامنتها
   */
  public recordViewDuration(adId: string, durationSeconds: number): void {
    if (!adId || durationSeconds <= 0) return;
    const rounded = Math.round(durationSeconds);
    if (rounded <= 0) return;

    const target = this.inMemoryAds.find((a) => a.id === adId);
    if (target) {
      const nowIso = new Date().toISOString();
      target.total_view_duration_seconds = (target.total_view_duration_seconds || 0) + rounded;
      target.updated_at = nowIso;

      localDb.ads.put(target).catch(() => {});
      this.saveLocalBackup();
      this.notifyAdsUpdated();

      this.persistAnalyticsPatch(
        adId,
        { total_view_duration_seconds: target.total_view_duration_seconds, updated_at: nowIso },
        { event: 'duration', durationSeconds: rounded }
      ).catch(() => {});
    }
  }

  /**
   * تسجيل نقرة للإعلان ومزامنتها مباشرة مع Supabase
   */
  public recordClick(adId: string): void {
    const target = this.inMemoryAds.find((a) => a.id === adId);
    if (target) {
      const nowIso = new Date().toISOString();
      target.clicks_count = (target.clicks_count || 0) + 1;
      target.updated_at = nowIso;

      localDb.ads.put(target).catch(() => {});
      this.saveLocalBackup();
      this.notifyAdsUpdated();

      this.persistAnalyticsPatch(
        adId,
        { clicks_count: target.clicks_count, updated_at: nowIso },
        { event: 'click' }
      ).catch(() => {});
    }
  }

  private prepareSavedAd(
    adData: Partial<Advertisement> & { title: string; placement: AdPlacement }
  ): { saved: LocalAd; isUpdate: boolean } {
    const idx = this.inMemoryAds.findIndex((a) => a.id === adData.id);
    const now = new Date().toISOString();
    const isUpdate = idx >= 0;

    let saved: LocalAd;
    if (isUpdate) {
      const existing = this.inMemoryAds[idx];
      saved = normalizeAdRecord({
        ...existing,
        ...adData,
        id: isValidAdUuid(existing.id) ? existing.id : generateAdUuid(),
        total_view_duration_seconds: existing.total_view_duration_seconds || 0,
        impressions_count: existing.impressions_count || 0,
        clicks_count: existing.clicks_count || 0,
        deleted_at: null,
        created_at: existing.created_at || now,
        updated_at: now,
      });
      this.inMemoryAds[idx] = saved;
    } else {
      saved = normalizeAdRecord({
        ...adData,
        id: adData.id && isValidAdUuid(adData.id) ? adData.id : generateAdUuid(),
        impressions_count: 0,
        clicks_count: 0,
        total_view_duration_seconds: 0,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      });
      this.inMemoryAds.unshift(saved);
    }

    localDb.ads.put(saved).catch((e) => console.error('خطأ كتابة الإعلان في IndexedDB:', e));
    this.saveLocalBackup();
    this.notifyAdsUpdated();

    return { saved, isUpdate };
  }

  private async persistAdToCloud(saved: LocalAd, isUpdate: boolean): Promise<{ cloudSynced: boolean; error?: string }> {
    const dbPayload = buildDbAdPayload(saved);
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let cloudSynced = false;
    let lastError: string | undefined;

    if (isOnline) {
      const client = getSupabaseClient();
      if (client) {
        try {
          let { data, error } = await client
            .from('advertisements')
            .upsert(dbPayload, { onConflict: 'id' })
            .select();

          if (error && /(advertiser_name|advertiser_phone|PGRST204|column)/i.test(error.message || '')) {
            const stripped = { ...dbPayload };
            delete stripped.advertiser_name;
            delete stripped.advertiser_phone;
            const retry = await client
              .from('advertisements')
              .upsert(stripped, { onConflict: 'id' })
              .select();
            data = retry.data;
            error = retry.error;
          }

          if (!error && Array.isArray(data) && data.length > 0) {
            cloudSynced = true;
          } else if (error) {
            lastError = error.message;
          }
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      if (!cloudSynced && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/advertisements', {
            method: 'POST',
            headers,
            body: JSON.stringify(dbPayload),
          });
          if (res.ok) {
            cloudSynced = true;
            lastError = undefined;
          } else {
            const json = await res.json().catch(() => null);
            lastError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    }

    // تنظيف أي إدخالات معلقة قديمة لنفس السجل إذا نجح الحفظ السحابي، أو إدراجه في الطابور عند الانقطاع
    try {
      const existingQueue = await localDb.sync_queue
        .filter((q) => q.table === 'advertisements' && (q.record_id === saved.id || q.data?.id === saved.id))
        .toArray();
      if (existingQueue.length > 0) {
        await localDb.sync_queue.bulkDelete(existingQueue.map((q) => q.id));
      }
    } catch {}

    if (!cloudSynced) {
      await offlineSync.queueOfflineAction('advertisements', isUpdate ? 'update' : 'insert', dbPayload);
    }

    return { cloudSynced, error: lastError };
  }

  /**
   * حفظ أو تحديث إعلان مع مزامنة موثوقة مع Supabase وإرجاع نتيجة الحفظ الفعلية
   */
  public async saveAdAsync(
    adData: Partial<Advertisement> & { title: string; placement: AdPlacement }
  ): Promise<{ success: boolean; ad: Advertisement; cloudSynced: boolean; error?: string }> {
    const { saved, isUpdate } = this.prepareSavedAd(adData);
    const { cloudSynced, error } = await this.persistAdToCloud(saved, isUpdate);
    return {
      success: true,
      ad: saved,
      cloudSynced,
      error,
    };
  }

  public saveAd(adData: Partial<Advertisement> & { title: string; placement: AdPlacement }): Advertisement {
    const { saved, isUpdate } = this.prepareSavedAd(adData);
    this.persistAdToCloud(saved, isUpdate).catch(() => {});
    return saved;
  }

  /**
   * حذف الإعلان بحذف مرن (Soft Delete) مع مزامنة موثوقة مع Supabase وسلة المحذوفات
   */
  public async deleteAdAsync(id: string): Promise<{ success: boolean; cloudSynced: boolean; error?: string }> {
    const target = this.inMemoryAds.find((a) => a.id === id);
    if (!target) {
      return { success: false, cloudSynced: false, error: 'الإعلان غير موجود' };
    }

    const now = new Date().toISOString();
    target.deleted_at = now;
    target.is_active = false;
    target.updated_at = now;

    this.inMemoryAds = this.inMemoryAds.filter((a) => a.id !== id);
    await localDb.ads.delete(id).catch(() => {});
    this.saveLocalBackup();
    this.notifyAdsUpdated();

    backupRestore.moveToRecycleBin('advertisements', target.title, { ...target }, 'مدير الإعلانات');

    if (!isValidAdUuid(id)) {
      return { success: true, cloudSynced: true };
    }

    let cloudSynced = false;
    let lastError: string | undefined;
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;

    if (isOnline) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data, error } = await client
            .from('advertisements')
            .update({ deleted_at: now, is_active: false, updated_at: now })
            .eq('id', id)
            .select('id');

          if (!error && Array.isArray(data) && data.length > 0) {
            cloudSynced = true;
          } else if (error) {
            lastError = error.message;
          }
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      if (!cloudSynced && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/advertisements/${id}`, {
            method: 'DELETE',
            headers,
          });
          if (res.ok) {
            cloudSynced = true;
            lastError = undefined;
          } else {
            const json = await res.json().catch(() => null);
            lastError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    }

    try {
      const existingQueue = await localDb.sync_queue
        .filter((q) => q.table === 'advertisements' && (q.record_id === id || q.data?.id === id))
        .toArray();
      if (existingQueue.length > 0) {
        await localDb.sync_queue.bulkDelete(existingQueue.map((q) => q.id));
      }
    } catch {}

    if (!cloudSynced) {
      await offlineSync.queueOfflineAction('advertisements', 'delete', {
        id,
        deleted_at: now,
        is_active: false,
      });
    }

    return { success: true, cloudSynced, error: lastError };
  }

  public deleteAd(id: string): void {
    this.deleteAdAsync(id).catch(() => {});
  }

  /**
   * استعادة إعلان من سلة المحذوفات
   */
  public restoreAd(id: string): void {
    const target = this.inMemoryAds.find((a) => a.id === id);
    if (target) {
      target.deleted_at = null;
      target.is_active = true;
      target.updated_at = new Date().toISOString();

      localDb.ads.put(target).catch(() => {});
      this.saveLocalBackup();
      this.notifyAdsUpdated();
      this.persistAdToCloud(target, true).catch(() => {});
    }
  }

  /**
   * تبديل حالة ظهور/إخفاء الإعلان ومزامنتها فوراً مع Supabase
   */
  public async toggleAdStatusAsync(id: string): Promise<{ success: boolean; is_active: boolean; cloudSynced: boolean; error?: string }> {
    const target = this.inMemoryAds.find((a) => a.id === id);
    if (!target) {
      return { success: false, is_active: false, cloudSynced: false, error: 'الإعلان غير موجود' };
    }

    const now = new Date().toISOString();
    target.is_active = !target.is_active;
    target.updated_at = now;

    await localDb.ads.put(target).catch(() => {});
    this.saveLocalBackup();
    this.notifyAdsUpdated();

    if (!isValidAdUuid(id)) {
      return { success: true, is_active: target.is_active, cloudSynced: false };
    }

    let cloudSynced = false;
    let lastError: string | undefined;
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;

    if (isOnline) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data, error } = await client
            .from('advertisements')
            .update({ is_active: target.is_active, updated_at: now })
            .eq('id', id)
            .select('id');
          if (!error && Array.isArray(data) && data.length > 0) {
            cloudSynced = true;
          } else if (error) {
            lastError = error.message;
          }
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      if (!cloudSynced && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/advertisements/${id}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ is_active: target.is_active, updated_at: now }),
          });
          if (res.ok) {
            cloudSynced = true;
            lastError = undefined;
          } else {
            const json = await res.json().catch(() => null);
            lastError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    }

    if (!cloudSynced) {
      await offlineSync.queueOfflineAction('advertisements', 'update', buildDbAdPayload(target));
    }

    return { success: true, is_active: target.is_active, cloudSynced, error: lastError };
  }

  public toggleAdStatus(id: string): void {
    this.toggleAdStatusAsync(id).catch(() => {});
  }

  /**
   * تقارير التحليلات المحسوبة
   */
  public getAnalyticsReports(): AdAnalyticsReport[] {
    return this.getAds().map((ad) => {
      const imp = ad.impressions_count || 0;
      const clk = ad.clicks_count || 0;
      const ctr = imp > 0 ? Number(((clk / imp) * 100).toFixed(2)) : 0;
      return {
        ad_id: ad.id,
        title: ad.title,
        impressions: imp,
        clicks: clk,
        ctr,
        period: 'الشهر الحالي',
      };
    });
  }

  private saveLocalBackup(): void {
    try {
      localStorage.setItem(ADS_STORAGE_KEY, JSON.stringify(this.getAds()));
    } catch {
      // Ignore quota error
    }
  }
}

export const adEngine = new AdEngineService();
