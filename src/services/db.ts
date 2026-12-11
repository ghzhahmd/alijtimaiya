/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * محرك قاعدة البيانات الموحد - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import {
  AuditLog,
  Category,
  ContactMessage,
  MediaItem,
  Menu,
  MenuItem,
  Page,
  PageBlock,
  PageSection,
  PageVersion,
  Role,
  Permission,
  SiteSettings,
  UserProfile,
} from '../types/database';
import { getSupabaseClient } from './supabase';
import { localDb } from './local_db';
import { offlineSync } from './offline_sync_bridge';
import { mergeCloudSiteSettingsValue } from '../utils/heroContent';
import {
  mapStorageObjectToMediaItem,
  mergeMediaCollections,
  normalizeMediaPathKey,
  sortMediaNewestFirst,
} from '../utils/mediaHelpers';
import { extractStorageObjectKey, normalizeAssetUrlKey } from '../utils/mediaCleanup';
import { computeUpdatedPlatformMetrics, getAdenDateKey } from '../utils/platformMetrics';
import { syncMenusWithPageRename } from '../utils/navigationSyncHelpers';
import type { TrashItemRecord } from '../utils/trashHelpers';
import {
  buildMissingCanonicalSeedCategories,
  categoryMatchesScope,
  detectDuplicateOrLegacyCategories,
  enrichCategoryRecord,
  resolveUnifiedCategories,
  UnifiedCategoriesConfig,
  UnifiedCategoryItem,
  UnifiedCategoryMetadata,
  UnifiedCategoryScope,
} from '../utils/unifiedCategories';

export interface PlatformMetrics {
  totalViews: number;
  todayViews: number;
  liveVisitors: number;
  growthRate: string;
  lastDate?: string;
  dailyHistory?: Record<string, number>;
  activeSessions?: Record<string, number>;
}

import { getLocal, setLocal } from './db/cache';
import {
  INITIAL_ROLES,
  INITIAL_PERMISSIONS,
  INITIAL_SETTINGS,
  DEFAULT_PLATFORM_LOGO,
  resolvePlatformLogo,
  HOME_PAGE,
  ABOUT_PAGE,
  CONTACT_PAGE,
} from './db/defaults';

export {
  INITIAL_ROLES,
  INITIAL_PERMISSIONS,
  INITIAL_SETTINGS,
  DEFAULT_PLATFORM_LOGO,
  resolvePlatformLogo,
};

export const MEDIA_UPDATED_EVENT = 'al_ijtimaiah_media_updated';
export const CATEGORIES_UPDATED_EVENT = 'al_ijtimaiah_categories_updated';

const DB_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEGACY_PAGE_UUID_MAP: Record<string, string> = {
  'page-home': '10000000-0000-4000-8000-000000000001',
  'page-about': '10000000-0000-4000-8000-000000000002',
  'page-contact': '10000000-0000-4000-8000-000000000003',
  'sec-about-main': '20000000-0000-4000-8000-000000000002',
  'sec-contact-main': '20000000-0000-4000-8000-000000000003',
  'blk-about-text': '30000000-0000-4000-8000-000000000002',
  'blk-contact-form': '30000000-0000-4000-8000-000000000003',
};

function generateDbUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizePageTree(page: Page): Page {
  const idMap = new Map<string, string>();
  const resolveId = (raw?: string): string => {
    if (raw && DB_UUID_REGEX.test(raw)) return raw;
    if (raw && LEGACY_PAGE_UUID_MAP[raw]) return LEGACY_PAGE_UUID_MAP[raw];
    if (raw && idMap.has(raw)) return idMap.get(raw)!;
    const fresh = generateDbUuid();
    if (raw) idMap.set(raw, fresh);
    return fresh;
  };

  const pageId = resolveId(page.id);
  const normalizedSections: PageSection[] = Array.isArray(page.sections)
    ? page.sections.map((sec, sIdx) => {
        const sectionId = resolveId(sec.id);
        const normalizedBlocks: PageBlock[] = Array.isArray(sec.blocks)
          ? sec.blocks.map((blk, bIdx) => ({
              ...blk,
              id: resolveId(blk.id),
              section_id: sectionId,
              page_id: pageId,
              sort_order: typeof blk.sort_order === 'number' ? blk.sort_order : bIdx + 1,
              is_visible: blk.is_visible !== false,
              content: blk.content || {},
            }))
          : [];
        return {
          ...sec,
          id: sectionId,
          page_id: pageId,
          sort_order: typeof sec.sort_order === 'number' ? sec.sort_order : sIdx + 1,
          is_visible: sec.is_visible !== false,
          settings: sec.settings || {},
          blocks: normalizedBlocks,
        };
      })
    : [];

  return {
    ...page,
    id: pageId,
    sections: normalizedSections,
  };
}

function buildDefaultPages(): Page[] {
  return [HOME_PAGE, ABOUT_PAGE, CONTACT_PAGE].map((p) => normalizePageTree(JSON.parse(JSON.stringify(p))));
}

// ==============================================================================
// فئة محرك قاعدة البيانات الموحد (DatabaseService) - خالي تماماً من البيانات الوهمية
// ==============================================================================

class DatabaseService {
  private isInitialized = false;
  private activeAssetKeysProvider: (() => ReadonlySet<string>) | null = null;

  public setActiveAssetKeysProvider(provider: () => ReadonlySet<string>): void {
    this.activeAssetKeysProvider = provider;
  }

  public init() {
    if (this.isInitialized) return;

    // تهيئة البنية الأساسية للنظام فقط (الأدوار والصلاحيات وإعدادات الهوية)
    if (!getLocal('roles', null)) {
      setLocal('roles', INITIAL_ROLES);
    }
    if (!getLocal('permissions', null)) {
      setLocal('permissions', INITIAL_PERMISSIONS);
    }
    if (!getLocal('settings', null)) {
      setLocal('settings', INITIAL_SETTINGS);
    }
    if (!getLocal('categories', null)) {
      setLocal('categories', buildMissingCanonicalSeedCategories([]));
    }
    if (!getLocal('unified_categories_config', null)) {
      setLocal('unified_categories_config', { items: {} });
    }
    if (!getLocal('menus', null)) {
      setLocal('menus', []);
    }
    if (!getLocal('media', null)) {
      setLocal('media', []);
    }
    const existingPages = getLocal<Page[] | null>('pages', null);
    if (!existingPages || existingPages.length === 0) {
      setLocal('pages', buildDefaultPages());
    } else {
      const hasAbout = existingPages.some((p) => p.slug === 'about');
      if (!hasAbout) {
        setLocal('pages', [...existingPages, normalizePageTree(JSON.parse(JSON.stringify(ABOUT_PAGE)))]);
      }
    }
    if (!getLocal('audit_logs', null)) {
      setLocal('audit_logs', []);
    }

    this.isInitialized = true;

    // المزامنة الحية مع Supabase والـ Backend API
    this.syncAllFromSupabase().catch(() => {});

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.syncAllFromSupabase().catch(() => {});
      });
    }
  }

  private syncPromise: Promise<void> | null = null;
  private lastSyncDoneAt = 0;
  private settingsSyncPromise: Promise<SiteSettings | null> | null = null;
  private lastSettingsSyncAt = 0;

  private hasDirtyLocalSettings(): boolean {
    try {
      return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('al_ijtimaiah_settings_dirty'));
    } catch {
      return false;
    }
  }

  private setDirtyLocalSettings(dirty: boolean): void {
    try {
      if (typeof localStorage === 'undefined') return;
      if (dirty) {
        localStorage.setItem('al_ijtimaiah_settings_dirty', new Date().toISOString());
      } else {
        localStorage.removeItem('al_ijtimaiah_settings_dirty');
      }
    } catch {}
  }

  /**
   * جلب وتطبيق إعدادات المنصة المشتركة (الهوية والألوان والنصوص) فوراً من Supabase
   * مع مسار احتياطي عبر /api/content/site_settings لضمان التزامن الفوري لكافة الزوار والمستخدمين.
   */
  public async syncSettingsFromCloud(force = false): Promise<SiteSettings | null> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return null;
    }
    if (this.settingsSyncPromise) {
      return this.settingsSyncPromise;
    }
    if (!force && this.lastSettingsSyncAt > 0 && Date.now() - this.lastSettingsSyncAt < 3000) {
      return null;
    }

    const runner = async (): Promise<SiteSettings | null> => {
      let allSettings: any[] = [];
      const client = getSupabaseClient();

      if (client) {
        try {
          const { data, error } = await client.from('site_settings').select('*');
          if (!error && Array.isArray(data) && data.length > 0) {
            allSettings = data;
          }
        } catch (e) {
          console.warn('تنبيه أثناء جلب site_settings من Supabase:', e);
        }
      }

      if (allSettings.length === 0 && typeof fetch !== 'undefined') {
        try {
          const res = await fetch('/api/content/site_settings', { cache: 'no-store' });
          if (res.ok) {
            const json = await res.json();
            if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
              allSettings = json.data;
            }
          }
        } catch {}
      }

      const unifiedCatRow = allSettings.find(
        (s: any) => s?.key === 'unified_categories_config' && s?.value && typeof s.value === 'object'
      );
      if (unifiedCatRow?.value) {
        const localUnified = getLocal<UnifiedCategoriesConfig>('unified_categories_config', { items: {} });
        const localTs = localUnified?.updated_at ? Date.parse(localUnified.updated_at) || 0 : 0;
        const remoteTs = unifiedCatRow.value?.updated_at
          ? Date.parse(String(unifiedCatRow.value.updated_at)) || 0
          : unifiedCatRow.updated_at
            ? Date.parse(String(unifiedCatRow.updated_at)) || 0
            : 0;
        if (remoteTs >= localTs || localTs === 0) {
          setLocal('unified_categories_config', {
            items: {
              ...(localUnified?.items || {}),
              ...((unifiedCatRow.value as UnifiedCategoriesConfig).items || {}),
            },
            updated_at:
              (unifiedCatRow.value as UnifiedCategoriesConfig).updated_at ||
              unifiedCatRow.updated_at ||
              new Date().toISOString(),
          });
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT));
          }
        }
      }

      const hasBrandingRow = allSettings.some(
        (s: any) => (s?.key === 'platform_identity' || s?.key === 'general') && s?.value
      );
      if (!hasBrandingRow) {
        return null;
      }

      const currentLocal = getLocal<SiteSettings>('settings', INITIAL_SETTINGS);
      const localUpdatedMs = currentLocal?.updated_at ? Date.parse(currentLocal.updated_at) || 0 : 0;
      const { mergedValue, id: remoteId, updated_at: remoteUpdatedAt } = mergeCloudSiteSettingsValue(
        INITIAL_SETTINGS.value,
        allSettings
      );
      const remoteUpdatedMs = remoteUpdatedAt ? Date.parse(remoteUpdatedAt) || 0 : 0;

      let pendingSiteSettingsCount = 0;
      try {
        pendingSiteSettingsCount = await localDb.sync_queue
          .filter((item) => item.table === 'site_settings' && item.syncStatus !== 'synced')
          .count();
      } catch {}

      if (
        this.getStoredAuthToken() &&
        this.hasDirtyLocalSettings() &&
        (pendingSiteSettingsCount > 0 || (localUpdatedMs > remoteUpdatedMs + 1000 && remoteUpdatedMs > 0))
      ) {
        this.syncSettingsRecordToCloud(currentLocal).catch(() => {});
        return currentLocal;
      }

      mergedValue.logo_url = resolvePlatformLogo(mergedValue.logo_url);
      mergedValue.logo_icon_url = resolvePlatformLogo(mergedValue.logo_icon_url, mergedValue.logo_url);

      const realId = remoteId || currentLocal.id || '7f7519f5-9c72-4ca9-a0a8-3799ee121f14';
      const mergedSettings: SiteSettings = {
        ...currentLocal,
        id: realId,
        key: 'platform_identity',
        value: mergedValue as SiteSettings['value'],
        updated_at: remoteUpdatedAt || currentLocal.updated_at || new Date().toISOString(),
      };

      this.setDirtyLocalSettings(false);
      setLocal('settings', mergedSettings);
      try {
        await localDb.collections.put({
          name: 'settings',
          data: mergedSettings,
          updated_at: mergedSettings.updated_at,
        });
      } catch {}

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('al_ijtimaiah_settings_updated', { detail: mergedSettings }));
      }

      return mergedSettings;
    };

    this.settingsSyncPromise = runner().finally(() => {
      this.settingsSyncPromise = null;
      this.lastSettingsSyncAt = Date.now();
    });
    return this.settingsSyncPromise;
  }

  /**
   * اشتراك لحظي في تغييرات إعدادات المنصة من Supabase لجميع الزوار والمستخدمين
   */
  public subscribeSettingsRealtime(): () => void {
    const client = getSupabaseClient();
    if (!client || typeof (client as any).channel !== 'function') {
      return () => {};
    }
    let channel: any = null;
    try {
      channel = (client as any)
        .channel('public-site-settings-live-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'site_settings' },
          () => {
            this.syncSettingsFromCloud(true).catch(() => {});
          }
        )
        .subscribe();
    } catch {
      channel = null;
    }

    return () => {
      if (channel && typeof (client as any).removeChannel === 'function') {
        try {
          (client as any).removeChannel(channel);
        } catch {}
      }
    };
  }

  /**
   * جلب ومزامنة البيانات الحقيقية من Supabase والخادم مع حفظها في IndexedDB للأوفلاين
   */
  public async syncAllFromSupabase(force = false): Promise<void> {
    const client = getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }
    if (this.syncPromise) {
      return this.syncPromise;
    }
    if (!force && this.lastSyncDoneAt > 0 && Date.now() - this.lastSyncDoneAt < 5000) {
      return;
    }
    this.syncPromise = this.performSyncAllFromSupabase(client, force).finally(() => {
      this.syncPromise = null;
      this.lastSyncDoneAt = Date.now();
    });
    return this.syncPromise;
  }

  private async performSyncAllFromSupabase(
    client: NonNullable<ReturnType<typeof getSupabaseClient>>,
    forceSettings = false
  ): Promise<void> {
    try {
      const [
        _,
        { data: pagesData },
        { data: pageSectionsData },
        { data: pageBlocksData },
        { data: categoriesData },
        { data: projectCategoriesData },
        { data: menusData },
        { data: menuItemsData },
        { data: mediaData },
        { data: auditLogsData },
      ] = await Promise.all([
        this.syncSettingsFromCloud(forceSettings),
        client.from('pages').select('*').order('sort_order', { ascending: true }),
        client.from('page_sections').select('*').order('sort_order', { ascending: true }),
        client.from('page_blocks').select('*').order('sort_order', { ascending: true }),
        client.from('categories').select('*'),
        client.from('project_categories').select('*'),
        client.from('menus').select('*'),
        client.from('menu_items').select('*').order('sort_order', { ascending: true }),
        client.from('media').select('*'),
        client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
      ]);
      const applyAssembledPages = (rawPages: any[], rawSections: any[], rawBlocks: any[]) => {
        const localPages = getLocal<Page[]>('pages', []);
        const defaultPages = buildDefaultPages();

        const assembled: Page[] = rawPages.map((p: any) => {
          const matchingLocal =
            localPages.find((lp) => lp.id === p.id || lp.slug === p.slug) ||
            defaultPages.find((dp) => dp.slug === p.slug);

          const pSecs = (rawSections || [])
            .filter((s: any) => s.page_id === p.id)
            .sort((a: any, b: any) => (a.sort_order || 0) - (b.sort_order || 0))
            .map((s: any) => {
              const sBlocks = (rawBlocks || [])
                .filter((b: any) => b.section_id === s.id)
                .sort((a: any, b: any) => (a.sort_order || 0) - (b.sort_order || 0));
              return {
                ...s,
                blocks: sBlocks,
              } as PageSection;
            });

          const localUpdated = matchingLocal?.updated_at ? new Date(matchingLocal.updated_at).getTime() : 0;
          const remoteUpdated = p.updated_at ? new Date(p.updated_at).getTime() : 0;

          if (matchingLocal && localUpdated > remoteUpdated + 1000 && matchingLocal.sections && matchingLocal.sections.length > 0) {
            return matchingLocal;
          }

          return {
            ...p,
            sections:
              pSecs.length > 0
                ? pSecs
                : (Array.isArray(p.sections) && p.sections.length > 0
                    ? p.sections
                    : matchingLocal?.sections || []),
          } as Page;
        });

        for (const lp of localPages) {
          if (!assembled.some((ap) => ap.slug === lp.slug || ap.id === lp.id)) {
            assembled.push(lp);
          }
        }
        for (const dp of defaultPages) {
          if (!assembled.some((ap) => ap.slug === dp.slug)) {
            assembled.push(dp);
          }
        }

        const trashedPageIds = new Set(
          (getLocal<TrashItemRecord[]>('trash_bin', []) || [])
            .filter((t) => t.entity_type === 'page')
            .map((t) => t.id)
        );
        const filteredAssembled = assembled.filter((ap) => !ap.deleted_at && !trashedPageIds.has(ap.id));

        setLocal('pages', filteredAssembled);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('al_ijtimaiah_pages_updated'));
        }
      };

      if (Array.isArray(pagesData) && pagesData.length > 0) {
        applyAssembledPages(pagesData, pageSectionsData || [], pageBlocksData || []);
      } else if (typeof fetch !== 'undefined') {
        try {
          const res = await fetch('/api/content/pages');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data) && json.data.length > 0) {
              applyAssembledPages(json.data, [], []);
            }
          }
        } catch {}
      }
      if (Array.isArray(categoriesData) || Array.isArray(projectCategoriesData)) {
        let pendingCatCount = 0;
        try {
          pendingCatCount = await localDb.sync_queue
            .filter((item) => (item.table === 'categories' || item.table === 'project_categories') && item.syncStatus !== 'synced')
            .count();
        } catch {}
        if (pendingCatCount === 0) {
          const baseCats: Category[] = Array.isArray(categoriesData) ? [...categoriesData] : [...getLocal<Category[]>('categories', [])];
          if (Array.isArray(projectCategoriesData)) {
            const existingIds = new Set(baseCats.map((c) => c.id));
            const existingSlugs = new Set(
              baseCats.filter((c) => c.module === 'projects').map((c) => String(c.slug || '').toLowerCase())
            );
            for (const pc of projectCategoriesData) {
              if (!existingIds.has(pc.id) && !existingSlugs.has(String(pc.slug || '').toLowerCase())) {
                baseCats.push({
                  id: pc.id,
                  name: pc.name,
                  slug: pc.slug,
                  module: 'projects',
                  description: pc.description || undefined,
                  sort_order: baseCats.length + 1,
                  is_active: true,
                  created_at: pc.created_at || new Date().toISOString(),
                  updated_at: pc.created_at || new Date().toISOString(),
                });
              }
            }
          }
          const mergedWithCanonical =
            baseCats.length === 0 ? buildMissingCanonicalSeedCategories([]) : baseCats;
          setLocal('categories', mergedWithCanonical);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT));
          }
        }
      }
      if (Array.isArray(menusData) && menusData.length > 0) {
        let pendingMenusCount = 0;
        try {
          pendingMenusCount = await localDb.sync_queue
            .filter((item) => (item.table === 'menus' || item.table === 'menu_items') && item.syncStatus !== 'synced')
            .count();
        } catch {}
        if (pendingMenusCount === 0) {
          const assembledMenus = this.assembleMenusWithItems(
            menusData,
            Array.isArray(menuItemsData) ? menuItemsData : []
          );
          setLocal('menus', assembledMenus);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('al_ijtimaiah_menus_updated'));
          }
        }
      }
      let effectiveMediaList: MediaItem[] = Array.isArray(mediaData)
        ? mediaData.map((m: any) => ({
            ...m,
            tags: Array.isArray(m.tags) ? m.tags : [],
          }))
        : [];
      if (effectiveMediaList.length === 0 && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders().catch(() => ({} as Record<string, string>));
          const mediaRes = await fetch('/api/content/media', { headers });
          if (mediaRes.ok) {
            const mediaJson = await mediaRes.json().catch(() => ({}));
            if (Array.isArray(mediaJson?.data)) {
              effectiveMediaList = mediaJson.data.map((m: any) => ({
                ...m,
                tags: Array.isArray(m.tags) ? m.tags : [],
              }));
            }
          }
        } catch {}
      }
      if (effectiveMediaList.length > 0) {
        let pendingMediaCount = 0;
        try {
          pendingMediaCount = await localDb.sync_queue
            .filter((item) => item.table === 'media' && item.syncStatus !== 'synced')
            .count();
        } catch {}
        if (pendingMediaCount === 0) {
          const trashedMedia = (getLocal<TrashItemRecord[]>('trash_bin', []) || []).filter(
            (t) => t.entity_type === 'media'
          );
          const trashedMediaIds = new Set(trashedMedia.map((t) => t.id));
          const activeRemoteMedia = effectiveMediaList.filter(
            (m: any) => !m?.deleted_at && !trashedMediaIds.has(m.id)
          );
          const mergedMedia = sortMediaNewestFirst(
            mergeMediaCollections(this.getMedia(), activeRemoteMedia)
          );
          setLocal('media', mergedMedia);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
          }
        }
      }
      if (Array.isArray(auditLogsData) && auditLogsData.length > 0) {
        setLocal('audit_logs', auditLogsData);
      }
      await this.fetchRolesAndPermissionsAsync().catch(() => {});
    } catch (err) {
      console.warn('تنبيه أثناء مزامنة جداول النواة من Supabase:', err);
    }
  }

  private getStoredAuthToken(): string | null {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('al_ijtimaiah_auth_user');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.token) return parsed.token;
        }
      }
    } catch {}
    return null;
  }

  private async getApiAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = this.getStoredAuthToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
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

  private async syncSettingsRecordToCloud(updated: SiteSettings): Promise<{ syncedCloud: boolean; error?: string }> {
    let syncedCloud = false;
    let lastError: string | undefined;

    // 1. المزامنة عبر مسار السيرفر المحمي بالتوكن
    if (typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();

        const res = await fetch('/api/content/site_settings', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify([
            {
              key: 'platform_identity',
              value: updated.value,
              category: 'identity',
              description: 'الهوية الرسمية وإعدادات المنصة المعتمدة',
              updated_at: updated.updated_at,
            },
            {
              key: 'general',
              value: updated.value,
              category: 'general',
              description: 'الإعدادات العامة المتوافقة مع النظام',
              updated_at: updated.updated_at,
            },
          ]),
        });
        if (res.ok) {
          syncedCloud = true;
        }
      } catch (err: any) {
        lastError = err?.message;
      }
    }

    // 2. المزامنة المباشرة مع Supabase باستخدام key بدون افتعال تعارض معرفات UUID
    const client = getSupabaseClient();
    if (client) {
      const payloadIdentity = {
        key: 'platform_identity',
        value: updated.value,
        category: 'identity',
        description: 'الهوية الرسمية وإعدادات المنصة المعتمدة',
        updated_at: updated.updated_at,
      };
      const payloadGeneral = {
        key: 'general',
        value: updated.value,
        category: 'general',
        description: 'الإعدادات العامة المتوافقة مع النظام',
        updated_at: updated.updated_at,
      };

      const results = await Promise.allSettled([
        Promise.resolve(client.from('site_settings').upsert(payloadIdentity, { onConflict: 'key' })),
        Promise.resolve(client.from('site_settings').upsert(payloadGeneral, { onConflict: 'key' })),
      ]);

      for (let idx = 0; idx < results.length; idx++) {
        const res = results[idx];
        const targetPayload = idx === 0 ? payloadIdentity : payloadGeneral;
        if (res.status === 'fulfilled' && !(res.value as any)?.error) {
          syncedCloud = true;
        } else {
          const err = res.status === 'rejected' ? res.reason : (res.value as any)?.error;
          lastError = err?.message || lastError;
          try {
            const { error: updErr } = await client
              .from('site_settings')
              .update({ value: targetPayload.value, updated_at: targetPayload.updated_at })
              .eq('key', targetPayload.key);
            if (!updErr) syncedCloud = true;
          } catch {}
        }
      }
    }

    if (syncedCloud) {
      this.setDirtyLocalSettings(false);
    }

    return { syncedCloud, error: syncedCloud ? undefined : lastError };
  }

  // --- الإعدادات (Settings) ---
  public getSettings(): SiteSettings {
    this.init();
    return getLocal<SiteSettings>('settings', INITIAL_SETTINGS);
  }

  public async updateSettingsAsync(
    value: Partial<SiteSettings['value']>
  ): Promise<{ settings: SiteSettings; syncedCloud: boolean; error?: string }> {
    this.init();
    const current = this.getSettings();
    const targetId =
      current.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(current.id)
        ? current.id
        : '7f7519f5-9c72-4ca9-a0a8-3799ee121f14';

    const updated: SiteSettings = {
      ...current,
      id: targetId,
      key: 'platform_identity',
      value: { ...current.value, ...value },
      updated_at: new Date().toISOString(),
    };

    this.setDirtyLocalSettings(true);
    setLocal('settings', updated);
    this.logAction('update', 'setting', updated.id, 'إعدادات المنصة', { updated_fields: Object.keys(value) });

    try {
      await localDb.collections.put({
        name: 'settings',
        data: updated,
        updated_at: updated.updated_at,
      });
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_settings_updated', { detail: updated }));
    }

    const syncResult = await this.syncSettingsRecordToCloud(updated);
    if (!syncResult.syncedCloud) {
      offlineSync.queueOfflineAction('site_settings', 'update', updated);
    }

    return {
      settings: updated,
      syncedCloud: syncResult.syncedCloud,
      error: syncResult.error,
    };
  }

  public updateSettings(value: Partial<SiteSettings['value']>): SiteSettings {
    this.init();
    const current = this.getSettings();
    const targetId =
      current.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(current.id)
        ? current.id
        : '7f7519f5-9c72-4ca9-a0a8-3799ee121f14';

    const updated: SiteSettings = {
      ...current,
      id: targetId,
      key: 'platform_identity',
      value: { ...current.value, ...value },
      updated_at: new Date().toISOString(),
    };

    this.setDirtyLocalSettings(true);
    setLocal('settings', updated);
    this.logAction('update', 'setting', updated.id, 'إعدادات المنصة', { updated_fields: Object.keys(value) });

    try {
      localDb.collections.put({
        name: 'settings',
        data: updated,
        updated_at: updated.updated_at,
      });
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_settings_updated', { detail: updated }));
    }

    this.syncSettingsRecordToCloud(updated).then((res) => {
      if (!res.syncedCloud) {
        offlineSync.queueOfflineAction('site_settings', 'update', updated);
      }
    }).catch(() => {
      offlineSync.queueOfflineAction('site_settings', 'update', updated);
    });

    return updated;
  }

  // --- الصفحات (Pages) ---
  public getPages(): Page[] {
    this.init();
    const trashedPageIds = new Set(
      (getLocal<TrashItemRecord[]>('trash_bin', []) || [])
        .filter((t) => t.entity_type === 'page')
        .map((t) => t.id)
    );
    return getLocal<Page[]>('pages', []).filter(
      (p) => p && !p.deleted_at && !trashedPageIds.has(p.id)
    );
  }

  public getRawPagesIncludeDeleted(): Page[] {
    this.init();
    return getLocal<Page[]>('pages', []);
  }

  public getPageBySlug(slug: string): Page | null {
    const pages = this.getPages();
    return pages.find((p) => p.slug === slug || (slug === '' && p.slug === 'home')) || null;
  }

  public getPageById(id: string): Page | null {
    const pages = this.getPages();
    return pages.find((p) => p.id === id) || null;
  }

  public savePage(pageData: Partial<Page> & { title: string; slug: string }): Page {
    this.init();
    const pages = this.getPages();
    const existingIndex = pages.findIndex((p) => p.id === pageData.id || p.slug === pageData.slug);
    const now = new Date().toISOString();

    let draftPage: Page;

    if (existingIndex >= 0) {
      const existing = pages[existingIndex];
      draftPage = normalizePageTree({
        ...existing,
        ...pageData,
        deleted_at: null,
        updated_at: now,
      });
      pages[existingIndex] = draftPage;
      this.logAction('update', 'page', draftPage.id, draftPage.title, { status: draftPage.status });

      // حفظ نسخة في سجل الإصدارات
      this.createPageVersion(draftPage, 'تحديث بيانات ومحتوى الصفحة');
    } else {
      draftPage = normalizePageTree({
        id: pageData.id && DB_UUID_REGEX.test(pageData.id) ? pageData.id : generateDbUuid(),
        name: pageData.name || pageData.title,
        slug: pageData.slug,
        title: pageData.title,
        description: pageData.description || '',
        placement: pageData.placement || 'main',
        sort_order: pageData.sort_order ?? pages.length + 1,
        status: pageData.status || 'draft',
        visibility: pageData.visibility || 'public',
        allowed_roles: pageData.allowed_roles || [],
        seo_title: pageData.seo_title || pageData.title,
        seo_description: pageData.seo_description || pageData.description || '',
        sections: pageData.sections || [],
        deleted_at: null,
        created_at: now,
        updated_at: now,
      });
      pages.push(draftPage);
      this.logAction('create', 'page', draftPage.id, draftPage.title, { status: draftPage.status });
      this.createPageVersion(draftPage, 'إنشاء الصفحة لأول مرة');
    }

    const savedPage = draftPage;
    setLocal('pages', pages);

    // مزامنة اسم الصفحة تلقائياً مع كافة القوائم المرتبطة بها (الهيدر والتذييل والقائمة الجانبية)
    try {
      const currentMenus = this.getMenus();
      const menuSync = syncMenusWithPageRename(currentMenus, savedPage.slug, savedPage.title, now);
      if (menuSync.changed && menuSync.updatedMenus.length > 0) {
        for (const updMenu of menuSync.updatedMenus) {
          this.saveMenu(updMenu);
        }
      }
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_pages_updated', { detail: savedPage }));
    }

    // طابور المزامنة التلقائي للأوفلاين
    const { sections: sectionsToSync, ...cleanPageRow } = savedPage as any;
    offlineSync.queueOfflineAction('pages', existingIndex >= 0 ? 'update' : 'insert', cleanPageRow);

    // مزامنة فورية مع Supabase (pages + page_sections + page_blocks) ثم مسار الخادم الاحتياطي
    const syncToCloud = async () => {
      const client = getSupabaseClient();
      let cloudOk = false;

      if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const { error: pageErr } = await client.from('pages').upsert(cleanPageRow, { onConflict: 'id' });
          if (!pageErr) {
            const sections = Array.isArray(sectionsToSync) ? sectionsToSync : [];
            for (const sec of sections) {
              const { blocks: secBlocks, ...cleanSec } = sec;
              await client.from('page_sections').upsert({
                ...cleanSec,
                page_id: savedPage.id,
                settings: cleanSec.settings || {},
                updated_at: now,
              });
              if (Array.isArray(secBlocks)) {
                for (const blk of secBlocks) {
                  await client.from('page_blocks').upsert({
                    ...blk,
                    section_id: sec.id,
                    page_id: savedPage.id,
                    content: blk.content || {},
                    updated_at: now,
                  });
                }
              }
            }
            cloudOk = true;
          }
        } catch {}
      }

      if (!cloudOk && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch('/api/content/pages', {
            method: 'POST',
            headers,
            body: JSON.stringify(savedPage),
          });
        } catch {}
      }
    };

    syncToCloud().catch(() => {});

    return savedPage;
  }

  public deletePage(pageId: string): boolean {
    this.init();
    const pages = this.getPages();
    const pageToDelete = pages.find((p) => p.id === pageId);
    if (!pageToDelete) return false;

    // حماية الصفحة الرئيسية من الحذف
    if (pageToDelete.slug === 'home') {
      throw new Error('لا يمكن حذف الصفحة الرئيسية للمنصة');
    }

    const filtered = pages.filter((p) => p.id !== pageId);
    setLocal('pages', filtered);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_pages_updated'));
    }
    this.logAction('delete', 'page', pageId, pageToDelete.title);

    // طابور المزامنة التلقائي للأوفلاين
    offlineSync.queueOfflineAction('pages', 'delete', { id: pageId });
    const client = getSupabaseClient();
    if (client && DB_UUID_REGEX.test(pageId)) {
      client.from('pages').delete().eq('id', pageId).then();
    }
    if (typeof fetch !== 'undefined' && DB_UUID_REGEX.test(pageId)) {
      this.getApiAuthHeaders().then((headers) => {
        fetch(`/api/content/pages/${pageId}`, { method: 'DELETE', headers }).catch(() => {});
      });
    }

    return true;
  }

  // --- سجل الإصدارات (Page Versions) ---
  public createPageVersion(page: Page, changelog?: string): PageVersion {
    const versions = this.getPageVersions(page.id);
    const newVersionNumber = versions.reduce((max, v) => Math.max(max, Number(v.version_number) || 0), 0) + 1;
    const validPageId = DB_UUID_REGEX.test(String(page.id || ''))
      ? page.id
      : LEGACY_PAGE_UUID_MAP[page.id] || generateDbUuid();
    const version: PageVersion = {
      id: generateDbUuid(),
      page_id: validPageId,
      version_number: newVersionNumber,
      title: `${page.title} (إصدار ${newVersionNumber})`,
      snapshot: {
        page: { ...page, id: validPageId },
        sections: page.sections ? JSON.parse(JSON.stringify(page.sections)) : [],
      },
      changelog: changelog || 'تحديث دوري لمحتوى الصفحة',
      created_at: new Date().toISOString(),
    };

    const allVersions = getLocal<PageVersion[]>('page_versions', []);
    allVersions.unshift(version);
    setLocal('page_versions', allVersions);

    const dbPayload = {
      id: version.id,
      page_id: validPageId,
      version_number: version.version_number,
      title: version.title,
      snapshot: version.snapshot,
      changelog: version.changelog,
      created_at: version.created_at,
    };

    const persistVersion = async () => {
      const client = getSupabaseClient();
      let cloudOk = false;
      if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const { error } = await client.from('page_versions').upsert(dbPayload);
          if (!error) cloudOk = true;
        } catch {}
      }
      if (!cloudOk && typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/page_versions', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(dbPayload),
          });
          if (res.ok) cloudOk = true;
        } catch {}
      }
      if (!cloudOk) {
        offlineSync.queueOfflineAction('page_versions', 'insert', dbPayload);
      }
    };
    void persistVersion();

    return version;
  }

  public getPageVersions(pageId: string): PageVersion[] {
    const resolvedPageId = LEGACY_PAGE_UUID_MAP[pageId] || pageId;
    const all = getLocal<PageVersion[]>('page_versions', []);
    return all
      .filter((v) => v.page_id === pageId || v.page_id === resolvedPageId)
      .sort((a, b) => b.version_number - a.version_number);
  }

  public async fetchPageVersionsAsync(pageId: string): Promise<PageVersion[]> {
    this.init();
    const resolvedPageId = DB_UUID_REGEX.test(String(pageId || ''))
      ? pageId
      : LEGACY_PAGE_UUID_MAP[pageId] || pageId;
    const localVersions = getLocal<PageVersion[]>('page_versions', []);

    // ترحيل غير إتلافي لأي معرفات إصدار قديمة بصيغة ver-... إلى UUID سحابي
    let migrated = false;
    const normalizedLocal = localVersions.map((v) => {
      if (!DB_UUID_REGEX.test(String(v.id || ''))) {
        migrated = true;
        const vPageId = DB_UUID_REGEX.test(String(v.page_id || ''))
          ? v.page_id
          : LEGACY_PAGE_UUID_MAP[v.page_id] || v.page_id;
        return { ...v, id: generateDbUuid(), page_id: vPageId };
      }
      return v;
    });
    if (migrated) {
      setLocal('page_versions', normalizedLocal);
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let remoteRows: any[] | null = null;

    if (isOnline && DB_UUID_REGEX.test(resolvedPageId)) {
      if (client) {
        try {
          const { data, error } = await client
            .from('page_versions')
            .select('*')
            .eq('page_id', resolvedPageId)
            .order('version_number', { ascending: false });
          if (!error && Array.isArray(data)) {
            remoteRows = data;
          }
        } catch {}
      }
      if (remoteRows === null && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/page_versions', { headers, credentials: 'include' });
          if (res.ok) {
            const json = await res.json();
            if (json?.success && Array.isArray(json.data)) {
              remoteRows = json.data.filter((r: any) => r.page_id === resolvedPageId);
            }
          }
        } catch {}
      }
    }

    if (Array.isArray(remoteRows)) {
      const mergedMap = new Map<string, PageVersion>();
      for (const v of normalizedLocal) {
        mergedMap.set(v.id, v);
      }
      for (const r of remoteRows) {
        if (r?.id) {
          mergedMap.set(r.id, {
            id: r.id,
            page_id: r.page_id,
            version_number: Number(r.version_number) || 1,
            title: r.title || `إصدار ${r.version_number || 1}`,
            snapshot: r.snapshot || { page: {}, sections: [] },
            created_by: r.created_by || undefined,
            changelog: r.changelog || undefined,
            created_at: r.created_at || new Date().toISOString(),
          });
        }
      }
      setLocal('page_versions', Array.from(mergedMap.values()));
    }

    return this.getPageVersions(resolvedPageId);
  }

  public restorePageVersion(versionId: string): Page | null {
    const allVersions = getLocal<PageVersion[]>('page_versions', []);
    const version = allVersions.find((v) => v.id === versionId);
    if (!version) return null;

    const restoredPage = this.savePage({
      ...version.snapshot.page,
      sections: version.snapshot.sections,
      updated_at: new Date().toISOString(),
    });

    this.logAction('restore', 'page', restoredPage.id, restoredPage.title, {
      restored_from_version: version.version_number,
    });

    return restoredPage;
  }

  // --- الوسائط (Media Library) ---
  private getTrashedMediaFilterSets(): { ids: Set<string>; urlKeys: Set<string> } {
    const trashed = (getLocal<TrashItemRecord[]>('trash_bin', []) || []).filter(
      (t) => t.entity_type === 'media'
    );
    const ids = new Set<string>();
    const urlKeys = new Set<string>();
    for (const item of trashed) {
      if (item.id) ids.add(item.id);
      if (item.payload?.file_path) {
        const k = normalizeMediaPathKey(item.payload.file_path);
        if (k) urlKeys.add(k);
      }
      for (const u of item.asset_urls || []) {
        const k = normalizeMediaPathKey(u);
        if (k) urlKeys.add(k);
      }
    }
    return { ids, urlKeys };
  }

  public getMedia(): MediaItem[] {
    this.init();
    const { ids, urlKeys } = this.getTrashedMediaFilterSets();
    const raw = getLocal<MediaItem[]>('media', []);
    const active = raw.filter((m) => {
      if (!m || m.deleted_at || ids.has(m.id)) return false;
      const key = normalizeMediaPathKey(m.file_path);
      if (key && urlKeys.has(key)) return false;
      return true;
    });
    return sortMediaNewestFirst(active);
  }

  public getRawMediaIncludeDeleted(): MediaItem[] {
    this.init();
    return getLocal<MediaItem[]>('media', []);
  }

  public setRawMediaList(items: MediaItem[], dispatch = true): void {
    setLocal('media', sortMediaNewestFirst(items));
    if (dispatch && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }
  }

  public setRawPagesList(pages: Page[], dispatch = true): void {
    setLocal('pages', pages);
    if (dispatch && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_pages_updated'));
    }
  }

  public async persistMediaUpsertDirectAsync(item: MediaItem, action: 'insert' | 'update' = 'update') {
    return this.syncMediaRecordToCloud(item, action);
  }

  public async softDeleteMediaCloudAsync(mediaId: string, deletedAtIso: string): Promise<'column' | 'archive'> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline || !DB_UUID_REGEX.test(String(mediaId))) return 'archive';

    if (client) {
      try {
        const { error } = await client
          .from('media')
          .update({ deleted_at: deletedAtIso, updated_at: deletedAtIso })
          .eq('id', mediaId);
        if (!error) return 'column';
        const msg = String(error.message || '');
        if (/deleted_at|column|schema cache/i.test(msg)) {
          await client.from('media').delete().eq('id', mediaId);
          return 'archive';
        }
      } catch {}
    }

    if (typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        await fetch(`/api/content/media/${encodeURIComponent(mediaId)}`, {
          method: 'DELETE',
          headers,
        });
      } catch {}
    }
    return 'archive';
  }

  public async softDeletePageCloudAsync(pageId: string, deletedAtIso: string): Promise<'column' | 'archive'> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline || !DB_UUID_REGEX.test(String(pageId))) return 'archive';

    if (client) {
      try {
        const { error } = await client
          .from('pages')
          .update({ deleted_at: deletedAtIso, updated_at: deletedAtIso })
          .eq('id', pageId);
        if (!error) return 'column';
        const msg = String(error.message || '');
        if (/deleted_at|column|schema cache/i.test(msg)) {
          await client.from('pages').delete().eq('id', pageId);
          return 'archive';
        }
      } catch {}
    }

    if (typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        await fetch(`/api/content/pages/${encodeURIComponent(pageId)}`, {
          method: 'DELETE',
          headers,
        });
      } catch {}
    }
    return 'archive';
  }

  public async syncMediaWithCloudAndStorageAsync(): Promise<{
    total: number;
    newlySynced: number;
    source: 'table_and_storage' | 'storage_only' | 'local';
    warning?: string;
  }> {
    this.init();
    const client = getSupabaseClient();
    const collectedIncoming: MediaItem[] = [];
    let tableOk = false;
    let lastWarning: string | undefined;
    const { ids: trashedIds, urlKeys: trashedUrlKeys } = this.getTrashedMediaFilterSets();

    if (client) {
      try {
        const { data, error } = await client.from('media').select('*').order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          tableOk = true;
          collectedIncoming.push(
            ...data
              .filter((m: any) => !m?.deleted_at && !trashedIds.has(m.id))
              .map((m: any) => ({
                ...m,
                tags: Array.isArray(m.tags) ? m.tags : [],
              }))
          );
        } else if (error) {
          lastWarning = error.message;
        }
      } catch (err: any) {
        lastWarning = err?.message || lastWarning;
      }

      // فحص حاوية media في Supabase Storage لمطابقة الملفات غير المسجلة في جدول media
      for (const prefix of ['', 'uploads']) {
        try {
          const { data: listData, error: listErr } = await client.storage.from('media').list(prefix, {
            limit: 200,
            sortBy: { column: 'created_at', order: 'desc' },
          });
          if (!listErr && Array.isArray(listData)) {
            for (const obj of listData) {
              const name = String(obj?.name || '').trim();
              if (!name || name === '.emptyFolderPlaceholder' || !obj.id) continue;
              const objectPath = prefix ? `${prefix}/${name}` : name;
              const { data: pub } = client.storage.from('media').getPublicUrl(objectPath);
              if (pub?.publicUrl) {
                const pubKey = normalizeMediaPathKey(pub.publicUrl);
                if (pubKey && trashedUrlKeys.has(pubKey)) continue;
                collectedIncoming.push(
                  mapStorageObjectToMediaItem({
                    objectPath,
                    publicUrl: pub.publicUrl,
                    name,
                    size: Number((obj.metadata as any)?.size) || 0,
                    mimeType: String((obj.metadata as any)?.mimetype || ''),
                    createdAt: obj.created_at,
                    updatedAt: obj.updated_at,
                  })
                );
              }
            }
          }
        } catch {}
      }
    }

    if (typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders().catch(() => ({} as Record<string, string>));
        const res = await fetch('/api/content/media', { headers });
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          if (Array.isArray(json?.data)) {
            if (json.source !== 'storage_fallback') tableOk = true;
            collectedIncoming.push(
              ...json.data
                .filter((m: any) => !m?.deleted_at && !trashedIds.has(m.id))
                .map((m: any) => ({
                  ...m,
                  tags: Array.isArray(m.tags) ? m.tags : [],
                }))
            );
          }
        }
        const stRes = await fetch('/api/media/storage-files', { headers });
        if (stRes.ok) {
          const stJson = await stRes.json().catch(() => ({}));
          if (Array.isArray(stJson?.data)) {
            collectedIncoming.push(
              ...stJson.data.filter((st: any) => {
                const key = normalizeMediaPathKey(st?.file_path);
                return !trashedIds.has(st?.id) && (!key || !trashedUrlKeys.has(key));
              })
            );
          }
        }
      } catch {}
    }

    const before = this.getMedia();
    const beforePaths = new Set(before.map((m) => String(m.file_path || '').trim().toLowerCase()));
    const merged = sortMediaNewestFirst(mergeMediaCollections(before, collectedIncoming)).filter(
      (m) => {
        if (m.deleted_at || trashedIds.has(m.id)) return false;
        const k = normalizeMediaPathKey(m.file_path);
        return !k || !trashedUrlKeys.has(k);
      }
    );
    const newStorageItems = merged.filter(
      (m) =>
        (m as any).storage_only ||
        (!beforePaths.has(String(m.file_path || '').trim().toLowerCase()) && Array.isArray(m.tags) && m.tags.includes('Storage'))
    );

    setLocal('media', merged);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }

    // مزامنة الملفات المكتشفة من Storage إلى جدول media إن كانت صلاحية الجدول متوفرة
    if (tableOk && client && newStorageItems.length > 0) {
      for (const item of newStorageItems.slice(0, 25)) {
        try {
          await client.from('media').upsert(this.buildDbMediaPayload(item));
        } catch {}
      }
    }

    return {
      total: merged.length,
      newlySynced: Math.max(0, merged.length - before.length),
      source: tableOk ? 'table_and_storage' : collectedIncoming.length > 0 ? 'storage_only' : 'local',
      ...(lastWarning ? { warning: lastWarning } : {}),
    };
  }

  private buildDbMediaPayload(item: MediaItem): Record<string, any> {
    const validId = DB_UUID_REGEX.test(String(item.id || '')) ? item.id : generateDbUuid();
    return {
      id: validId,
      title: String(item.title || item.file_name || 'ملف وسائط').trim() || 'ملف وسائط',
      file_name: String(item.file_name || item.title || 'file').trim() || 'file',
      file_path: String(item.file_path || ''),
      file_size: Math.max(0, Math.round(Number(item.file_size) || 0)),
      mime_type: String(item.mime_type || 'application/octet-stream'),
      file_extension: String(item.file_extension || '').toLowerCase(),
      category_id: item.category_id && DB_UUID_REGEX.test(String(item.category_id)) ? item.category_id : null,
      tags: Array.isArray(item.tags) ? item.tags : [],
      alt_text: item.alt_text || item.title || '',
      uploaded_by: item.uploaded_by && DB_UUID_REGEX.test(String(item.uploaded_by)) ? item.uploaded_by : null,
      is_archived: Boolean(item.is_archived),
      created_at: item.created_at || new Date().toISOString(),
      updated_at: item.updated_at || new Date().toISOString(),
    };
  }

  public async removeStorageObjectByPublicUrl(fileUrl?: string): Promise<void> {
    if (!fileUrl || typeof fileUrl !== 'string') return;
    const key = extractStorageObjectKey(fileUrl);
    const bucket = key?.bucket || '';
    const objectPath = key?.objectPath || '';
    const client = getSupabaseClient();
    if (!client || !bucket || !objectPath) return;
    try {
      await client.storage.from(bucket).remove([objectPath]);
    } catch {
      // ignore storage cleanup errors if bucket rules restrict removal
    }
  }

  public async removeStorageObjectIfUnreferencedAsync(fileUrl?: string): Promise<boolean> {
    if (!fileUrl || typeof fileUrl !== 'string') return false;
    const urlKey = normalizeAssetUrlKey(fileUrl);
    if (!urlKey || !extractStorageObjectKey(fileUrl)) return false;

    const activeKeys = this.activeAssetKeysProvider ? this.activeAssetKeysProvider() : new Set<string>();
    const usedInMediaCatalog = this.getMedia().some(
      (m) => !m.is_archived && normalizeAssetUrlKey(m.file_path) === urlKey
    );
    if (activeKeys.has(urlKey) || usedInMediaCatalog) {
      return false;
    }
    await this.removeStorageObjectByPublicUrl(fileUrl);
    return true;
  }

  private async clearPendingQueueForMediaId(mediaId: string): Promise<void> {
    try {
      const existing = await localDb.sync_queue
        .filter((q) => q.table === 'media' && (q.record_id === mediaId || q.data?.id === mediaId))
        .toArray();
      if (existing.length > 0) {
        await localDb.sync_queue.bulkDelete(existing.map((q) => q.id!));
      }
    } catch {}
  }

  public async deleteMediaCatalogRowsByUrlsAsync(urls: ReadonlyArray<string>): Promise<number> {
    this.init();
    const targetKeys = new Set(urls.map((u) => normalizeAssetUrlKey(u)).filter(Boolean));
    if (targetKeys.size === 0) return 0;

    const media = this.getMedia();
    const matchedItems = media.filter((m) => {
      const key = normalizeAssetUrlKey(m.file_path);
      return Boolean(key && targetKeys.has(key));
    });

    if (matchedItems.length === 0) return 0;

    const matchedIdSet = new Set(matchedItems.map((m) => m.id));
    setLocal('media', media.filter((m) => !matchedIdSet.has(m.id)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    for (const item of matchedItems) {
      await this.clearPendingQueueForMediaId(item.id);
      if (!DB_UUID_REGEX.test(String(item.id)) || !isOnline) continue;

      let remoteDeleted = false;
      if (client) {
        try {
          const { error } = await client.from('media').delete().eq('id', item.id);
          if (!error) remoteDeleted = true;
        } catch {}
      }
      if (!remoteDeleted && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch(`/api/content/media/${item.id}`, { method: 'DELETE', headers });
        } catch {}
      }
    }

    return matchedItems.length;
  }

  private async syncMediaRecordToCloud(item: MediaItem, action: 'insert' | 'update'): Promise<{ syncedCloud: boolean; error?: string }> {
    const dbPayload = this.buildDbMediaPayload(item);
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('media').upsert(dbPayload);
          if (!error) {
            return { syncedCloud: true };
          }
          lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const url = action === 'update' ? `/api/content/media/${dbPayload.id}` : '/api/content/media';
          const res = await fetch(url, {
            method: action === 'update' ? 'PUT' : 'POST',
            headers,
            body: JSON.stringify(dbPayload),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success !== false) {
            return { syncedCloud: true };
          }
          lastError = json?.error || `HTTP ${res.status}`;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('media', action, dbPayload);
    return { syncedCloud: false, error: lastError };
  }

  public saveMediaItem(item: Omit<MediaItem, 'id' | 'created_at' | 'updated_at'>): MediaItem {
    this.init();
    const media = this.getMedia();
    const now = new Date().toISOString();
    const newItem: MediaItem = {
      ...item,
      id: generateDbUuid(),
      created_at: now,
      updated_at: now,
    };

    media.unshift(newItem);
    setLocal('media', media);
    this.logAction('create', 'media', newItem.id, newItem.title, {
      file_name: newItem.file_name,
      mime_type: newItem.mime_type,
      size_kb: Math.round(newItem.file_size / 1024),
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }

    void this.syncMediaRecordToCloud(newItem, 'insert');
    return newItem;
  }

  public async updateMediaItemAsync(
    mediaId: string,
    updates: Partial<MediaItem>
  ): Promise<{ item: MediaItem | null; syncedCloud: boolean; error?: string }> {
    this.init();
    const media = this.getMedia();
    const idx = media.findIndex((m) => m.id === mediaId);
    if (idx === -1) {
      return { item: null, syncedCloud: false, error: 'الملف غير موجود' };
    }

    const now = new Date().toISOString();
    const existing = media[idx];
    const resolvedId = DB_UUID_REGEX.test(String(existing.id || '')) ? existing.id : generateDbUuid();
    const updated: MediaItem = {
      ...existing,
      ...updates,
      id: resolvedId,
      updated_at: now,
    };

    media[idx] = updated;
    setLocal('media', media);
    this.logAction('update', 'media', updated.id, updated.title, {
      file_name: updated.file_name,
      mime_type: updated.mime_type,
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }

    const syncRes = await this.syncMediaRecordToCloud(updated, existing.id === resolvedId ? 'update' : 'insert');
    return { item: updated, ...syncRes };
  }

  public updateMediaItem(mediaId: string, updates: Partial<MediaItem>): MediaItem | null {
    this.init();
    const media = this.getMedia();
    const idx = media.findIndex((m) => m.id === mediaId);
    if (idx === -1) return null;

    const now = new Date().toISOString();
    const updated: MediaItem = {
      ...media[idx],
      ...updates,
      updated_at: now,
    };
    media[idx] = updated;
    setLocal('media', media);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }
    void this.syncMediaRecordToCloud(updated, 'update');
    return updated;
  }

  public async deleteMediaItemAsync(mediaId: string): Promise<{ deleted: boolean; syncedCloud: boolean; error?: string }> {
    this.init();
    const media = this.getMedia();
    const target = media.find((m) => m.id === mediaId);
    if (!target) return { deleted: false, syncedCloud: false, error: 'الملف غير موجود' };

    const remainingMedia = media.filter((m) => m.id !== mediaId);
    setLocal('media', remainingMedia);
    this.logAction('delete', 'media', mediaId, target.title);
    await this.clearPendingQueueForMediaId(mediaId);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
    }

    // حذف الملف من Storage السحابي فقط إذا لم يكن مستخدماً في أي كيان نشط بالمنصة
    const assetKey = normalizeAssetUrlKey(target.file_path);
    const activeKeys = this.activeAssetKeysProvider ? this.activeAssetKeysProvider() : new Set<string>();
    const otherMediaUsesSameFile = remainingMedia.some((m) => normalizeAssetUrlKey(m.file_path) === assetKey);
    if (assetKey && !activeKeys.has(assetKey) && !otherMediaUsesSameFile) {
      await this.removeStorageObjectByPublicUrl(target.file_path);
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (!DB_UUID_REGEX.test(String(mediaId))) {
      return { deleted: true, syncedCloud: true };
    }

    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('media').delete().eq('id', mediaId);
          if (!error) {
            return { deleted: true, syncedCloud: true };
          }
          lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/media/${mediaId}`, {
            method: 'DELETE',
            headers,
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success !== false) {
            return { deleted: true, syncedCloud: true };
          }
          lastError = json?.error || `HTTP ${res.status}`;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('media', 'delete', { id: mediaId });
    return { deleted: true, syncedCloud: false, error: lastError };
  }

  public deleteMediaItem(mediaId: string): boolean {
    const media = this.getMedia();
    const target = media.find((m) => m.id === mediaId);
    if (!target) return false;
    void this.deleteMediaItemAsync(mediaId);
    return true;
  }

  public async restoreMediaDirectAsync(item: MediaItem): Promise<{ success: boolean; error?: string }> {
    const restored: MediaItem = {
      ...item,
      deleted_at: null,
      updated_at: new Date().toISOString(),
    };
    const raw = this.getRawMediaIncludeDeleted().filter((m) => m.id !== restored.id);
    raw.unshift(restored);
    this.setRawMediaList(raw);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && DB_UUID_REGEX.test(String(restored.id))) {
      if (client) {
        try {
          const { error } = await client
            .from('media')
            .update({ deleted_at: null, updated_at: restored.updated_at })
            .eq('id', restored.id);
          if (!error) {
            return { success: true };
          }
        } catch {}
      }
      await this.syncMediaRecordToCloud(restored, 'insert');
    }
    return { success: true };
  }

  public async purgeMediaPermanentAsync(item: MediaItem): Promise<{ success: boolean; error?: string }> {
    const remainingRaw = this.getRawMediaIncludeDeleted().filter((m) => m.id !== item.id);
    this.setRawMediaList(remainingRaw);
    await this.clearPendingQueueForMediaId(item.id);
    this.logAction('delete', 'media', item.id, item.title, { permanent: true });

    const assetKey = normalizeAssetUrlKey(item.file_path);
    const activeKeys = this.activeAssetKeysProvider ? this.activeAssetKeysProvider() : new Set<string>();
    const otherMediaUsesSameFile = remainingRaw.some((m) => normalizeAssetUrlKey(m.file_path) === assetKey);
    if (assetKey && !activeKeys.has(assetKey) && !otherMediaUsesSameFile) {
      await this.removeStorageObjectByPublicUrl(item.file_path);
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && DB_UUID_REGEX.test(String(item.id))) {
      if (client) {
        try {
          const { error } = await client.from('media').delete().eq('id', item.id);
          if (!error) return { success: true };
        } catch {}
      }
      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch(`/api/content/media/${encodeURIComponent(item.id)}`, {
            method: 'DELETE',
            headers,
          });
        } catch {}
      }
    }
    return { success: true };
  }

  public async restorePageDirectAsync(page: Page): Promise<{ success: boolean; error?: string }> {
    const restored: Page = {
      ...page,
      deleted_at: null,
      updated_at: new Date().toISOString(),
    };
    const raw = this.getRawPagesIncludeDeleted().filter((p) => p.id !== restored.id);
    raw.push(restored);
    this.setRawPagesList(raw);
    this.logAction('restore', 'page', restored.id, restored.title);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && DB_UUID_REGEX.test(String(restored.id))) {
      if (client) {
        try {
          const { error } = await client
            .from('pages')
            .update({ deleted_at: null, updated_at: restored.updated_at })
            .eq('id', restored.id);
          if (!error) return { success: true };
        } catch {}
      }
      const { sections: _sections, ...cleanPageRow } = restored as any;
      if (client) {
        try {
          await client.from('pages').upsert(cleanPageRow, { onConflict: 'id' });
        } catch {}
      }
      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch('/api/content/pages', {
            method: 'POST',
            headers,
            body: JSON.stringify(restored),
          });
        } catch {}
      }
    }
    return { success: true };
  }

  public async purgePagePermanentAsync(page: Page): Promise<{ success: boolean; error?: string }> {
    const raw = this.getRawPagesIncludeDeleted().filter((p) => p.id !== page.id);
    this.setRawPagesList(raw);
    this.logAction('delete', 'page', page.id, page.title, { permanent: true });

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && DB_UUID_REGEX.test(String(page.id))) {
      if (client) {
        try {
          await client.from('pages').delete().eq('id', page.id);
        } catch {}
      }
      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch(`/api/content/pages/${encodeURIComponent(page.id)}`, {
            method: 'DELETE',
            headers,
          });
        } catch {}
      }
    }
    return { success: true };
  }

  // --- القوائم وعناصرها (Menus & menu_items) ---
  private assembleMenusWithItems(rawMenus: any[], rawItems: any[]): Menu[] {
    const existingLocal = getLocal<Menu[]>('menus', []);
    const localMap = new Map(existingLocal.map((m) => [m.id, m]));

    return rawMenus.map((m: any) => {
      const flat = (rawItems || []).filter((it: any) => it.menu_id === m.id);
      if (flat.length === 0) {
        if (Array.isArray(m.items) && m.items.length > 0) return m as Menu;
        const loc = localMap.get(m.id);
        return { ...m, items: loc?.items || [] } as Menu;
      }
      const nodeMap = new Map<string, MenuItem>();
      flat.forEach((it: any) => {
        nodeMap.set(it.id, {
          id: it.id,
          menu_id: it.menu_id,
          title: it.title,
          url: it.url,
          target: it.target === '_blank' ? '_blank' : '_self',
          parent_id: it.parent_id || undefined,
          sort_order: Number(it.sort_order) || 0,
          is_active: it.is_active !== false,
          children: [],
          created_at: it.created_at || new Date().toISOString(),
          updated_at: it.updated_at || it.created_at || new Date().toISOString(),
        });
      });
      const roots: MenuItem[] = [];
      nodeMap.forEach((node) => {
        if (node.parent_id && nodeMap.has(node.parent_id)) {
          const parent = nodeMap.get(node.parent_id)!;
          parent.children = parent.children || [];
          parent.children.push(node);
        } else {
          roots.push(node);
        }
      });
      const sortNodes = (nodes: MenuItem[]) => {
        nodes.sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
        nodes.forEach((n) => n.children && n.children.length > 0 && sortNodes(n.children));
      };
      sortNodes(roots);
      return { ...m, items: roots } as Menu;
    });
  }

  private normalizeMenuForDb(menuData: Menu, nowIso: string): {
    normalizedMenu: Menu;
    menuRow: Record<string, any>;
    flatItemRows: Array<Record<string, any>>;
  } {
    const validMenuId = DB_UUID_REGEX.test(String(menuData.id || '')) ? menuData.id : generateDbUuid();
    const idMap = new Map<string, string>();
    const flatItemRows: Array<Record<string, any>> = [];

    const normalizeTree = (items: MenuItem[] = [], parentUuid?: string): MenuItem[] => {
      return items.map((item, idx) => {
        const rawId = String(item.id || '');
        const resolvedId = DB_UUID_REGEX.test(rawId)
          ? rawId
          : idMap.get(rawId) || generateDbUuid();
        if (rawId) idMap.set(rawId, resolvedId);
        const sortOrder = typeof item.sort_order === 'number' ? item.sort_order : idx + 1;

        flatItemRows.push({
          id: resolvedId,
          menu_id: validMenuId,
          title: String(item.title || 'رابط').trim(),
          url: String(item.url || '/').trim(),
          target: item.target === '_blank' ? '_blank' : '_self',
          parent_id: parentUuid || (item.parent_id && DB_UUID_REGEX.test(item.parent_id) ? item.parent_id : null),
          sort_order: sortOrder,
          is_active: item.is_active !== false,
          created_at: nowIso,
          updated_at: nowIso,
        });

        const children = Array.isArray(item.children) && item.children.length > 0
          ? normalizeTree(item.children, resolvedId)
          : undefined;

        return {
          ...item,
          id: resolvedId,
          menu_id: validMenuId,
          parent_id: parentUuid || item.parent_id,
          sort_order: sortOrder,
          is_active: item.is_active !== false,
          ...(children ? { children } : {}),
        };
      });
    };

    const normalizedItems = normalizeTree(Array.isArray(menuData.items) ? menuData.items : []);
    const normalizedMenu: Menu = {
      ...menuData,
      id: validMenuId,
      items: normalizedItems,
      created_at: menuData.created_at || nowIso,
      updated_at: nowIso,
    };

    const menuRow = {
      id: validMenuId,
      name: normalizedMenu.name,
      location: normalizedMenu.location,
      description: normalizedMenu.description || null,
      is_active: normalizedMenu.is_active !== false,
      created_at: normalizedMenu.created_at,
      updated_at: nowIso,
    };

    return { normalizedMenu, menuRow, flatItemRows };
  }

  public getMenus(): Menu[] {
    this.init();
    return getLocal<Menu[]>('menus', []);
  }

  public getMenuByLocation(location: string): Menu | null {
    const menus = this.getMenus();
    return menus.find((m) => m.location === location && m.is_active) || null;
  }

  public saveMenu(menuData: Menu): Menu {
    this.init();
    const nowIso = new Date().toISOString();
    const { normalizedMenu, menuRow, flatItemRows } = this.normalizeMenuForDb(menuData, nowIso);
    const menus = this.getMenus();
    const idx = menus.findIndex((m) => m.id === menuData.id || m.id === normalizedMenu.id);

    if (idx >= 0) {
      menus[idx] = normalizedMenu;
    } else {
      menus.push(normalizedMenu);
    }

    setLocal('menus', menus);
    this.logAction('update', 'menu', normalizedMenu.id, normalizedMenu.name, {
      items_count: flatItemRows.length,
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_menus_updated'));
    }

    const persistMenuToCloud = async () => {
      const client = getSupabaseClient();
      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      let syncedCloud = false;

      if (isOnline && client) {
        try {
          const { error: menuErr } = await client.from('menus').upsert(menuRow);
          if (!menuErr) {
            await client.from('menu_items').delete().eq('menu_id', normalizedMenu.id);
            if (flatItemRows.length > 0) {
              const { error: itemsErr } = await client.from('menu_items').upsert(flatItemRows);
              if (!itemsErr) syncedCloud = true;
            } else {
              syncedCloud = true;
            }
          }
        } catch {}
      }

      if (!syncedCloud && isOnline && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/menus', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(normalizedMenu),
          });
          if (res.ok) syncedCloud = true;
        } catch {}
      }

      if (!syncedCloud) {
        offlineSync.queueOfflineAction('menus', idx >= 0 ? 'update' : 'insert', menuRow);
        for (const itemRow of flatItemRows) {
          offlineSync.queueOfflineAction('menu_items', 'insert', itemRow);
        }
      }
    };

    void persistMenuToCloud();
    return normalizedMenu;
  }

  // --- التصنيفات (Categories) ---
  public getCategories(): Category[] {
    this.init();
    return getLocal<Category[]>('categories', [])
      .slice()
      .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
  }

  public getUnifiedCategoriesConfig(): UnifiedCategoriesConfig {
    this.init();
    const raw = getLocal<UnifiedCategoriesConfig>('unified_categories_config', { items: {} });
    return {
      items: raw?.items && typeof raw.items === 'object' ? { ...raw.items } : {},
      updated_at: raw?.updated_at,
    };
  }

  public async saveUnifiedCategoriesConfigAsync(
    configUpdater:
      | UnifiedCategoriesConfig
      | ((prev: UnifiedCategoriesConfig) => UnifiedCategoriesConfig)
  ): Promise<{ config: UnifiedCategoriesConfig; syncedCloud: boolean }> {
    this.init();
    const prev = this.getUnifiedCategoriesConfig();
    const nextRaw = typeof configUpdater === 'function' ? configUpdater(prev) : configUpdater;
    const now = new Date().toISOString();
    const nextConfig: UnifiedCategoriesConfig = {
      items: { ...(nextRaw?.items || {}) },
      updated_at: now,
    };

    setLocal('unified_categories_config', nextConfig);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT, { detail: { config: nextConfig } }));
    }

    let syncedCloud = false;
    const client = getSupabaseClient();
    const payload = {
      key: 'unified_categories_config',
      value: nextConfig,
      category: 'appearance',
      description: 'Unified category colors, groups, scopes, and breaking-news metadata',
      updated_at: now,
    };

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client
          .from('site_settings')
          .upsert(payload, { onConflict: 'key' });
        if (!error) syncedCloud = true;
      } catch {}
    }

    if (!syncedCloud && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/site_settings', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        if (res.ok) syncedCloud = true;
      } catch {}
    }

    return { config: nextConfig, syncedCloud };
  }

  public async setUnifiedCategoryMetadataAsync(
    keys: string[],
    meta: UnifiedCategoryMetadata
  ): Promise<{ config: UnifiedCategoriesConfig; syncedCloud: boolean }> {
    return this.saveUnifiedCategoriesConfigAsync((prev) => {
      const nextItems = { ...(prev.items || {}) };
      for (const k of keys) {
        const cleanKey = String(k || '').trim();
        if (!cleanKey) continue;
        nextItems[cleanKey] = {
          ...(nextItems[cleanKey] || {}),
          ...meta,
        };
      }
      return { ...prev, items: nextItems };
    });
  }

  public getUnifiedCategories(options?: {
    scope?: UnifiedCategoryScope | 'all';
    onlyActive?: boolean;
    deduplicateAliases?: boolean;
    includeCanonicalFallbacks?: boolean;
  }): UnifiedCategoryItem[] {
    const dbCats = this.getCategories();
    const cfg = this.getUnifiedCategoriesConfig();
    return resolveUnifiedCategories(dbCats, cfg, options);
  }

  public async ensureCanonicalCategoriesSeededAsync(): Promise<number> {
    const existing = this.getCategories();
    const missing = buildMissingCanonicalSeedCategories(existing);
    if (missing.length === 0) return 0;

    for (const cat of missing) {
      await this.saveCategoryAsync(cat);
    }
    return missing.length;
  }

  public async deduplicateUnifiedCategoriesAsync(): Promise<{
    removedCount: number;
    renamedCount: number;
    seededCount: number;
  }> {
    let removedCount = 0;
    let renamedCount = 0;

    const current = this.getCategories();
    const report = detectDuplicateOrLegacyCategories(current);
    const seenKeep = new Set<string>();

    for (const entry of report) {
      const target = entry.canonicalTarget;
      const existingCanonicalRow = this.getCategories().find(
        (c) =>
          c.id !== entry.duplicate.id &&
          (c.slug.toLowerCase() === target.slug.toLowerCase() ||
            c.name.trim() === target.name.trim())
      );

      if (existingCanonicalRow || seenKeep.has(target.slug)) {
        await this.deleteCategoryAsync(entry.duplicate.id);
        removedCount++;
      } else {
        seenKeep.add(target.slug);
        await this.saveCategoryAsync({
          ...entry.duplicate,
          name: target.name,
          slug: target.slug,
          module: target.module,
          description: entry.duplicate.description || target.description,
          sort_order: target.sort_order,
        });
        await this.setUnifiedCategoryMetadataAsync([target.slug, target.name], {
          group: target.group,
          color: target.color,
          scopes: [...target.scopes],
          is_breaking: target.is_breaking,
          breaking_kind: target.breaking_kind,
          default_badge: target.default_badge,
          default_action_url: target.default_action_url,
        });
        renamedCount++;
      }
    }

    const seededCount = await this.ensureCanonicalCategoriesSeededAsync();
    return { removedCount, renamedCount, seededCount };
  }

  public getCategoriesByModule(moduleKey: string | string[], includeInactive = false): Category[] {
    const keys = Array.isArray(moduleKey) ? moduleKey : [moduleKey];
    const normalizedKeys = new Set(keys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean));
    const cfg = this.getUnifiedCategoriesConfig();
    return this.getCategories().filter((cat) => {
      if (!includeInactive && cat.is_active === false) return false;
      const mod = String(cat.module || 'pages').trim().toLowerCase();
      if (normalizedKeys.has(mod)) return true;
      const enriched = enrichCategoryRecord(cat, cfg);
      if ((normalizedKeys.has('news_ticker') || normalizedKeys.has('news')) && categoryMatchesScope(enriched, 'ticker')) {
        return true;
      }
      if ((normalizedKeys.has('awareness') || normalizedKeys.has('articles')) && categoryMatchesScope(enriched, 'awareness')) {
        return true;
      }
      if (normalizedKeys.has('projects') && categoryMatchesScope(enriched, 'projects')) {
        return true;
      }
      if (normalizedKeys.has('pages') && categoryMatchesScope(enriched, 'pages')) {
        return true;
      }
      return false;
    });
  }

  private buildSavedCategoryRecord(
    category: Partial<Category> & { name: string; slug: string },
    categories: Category[]
  ): { saved: Category; isUpdate: boolean } {
    const idx = categories.findIndex((c) => c.id === category.id);
    const now = new Date().toISOString();
    let saved: Category;
    if (idx >= 0) {
      saved = {
        ...categories[idx],
        ...category,
        description: category.description !== undefined ? category.description : categories[idx].description,
        parent_id: category.parent_id !== undefined ? category.parent_id || undefined : categories[idx].parent_id,
        is_active: category.is_active !== undefined ? category.is_active : categories[idx].is_active,
        sort_order: category.sort_order !== undefined ? Number(category.sort_order) : categories[idx].sort_order,
        updated_at: now,
      };
      categories[idx] = saved;
      this.logAction('update', 'category', saved.id, saved.name);
      return { saved, isUpdate: true };
    }

    const validId = category.id && DB_UUID_REGEX.test(category.id) ? category.id : generateDbUuid();
    saved = {
      id: validId,
      name: category.name.trim(),
      slug: category.slug.trim(),
      module: category.module || 'pages',
      description: category.description?.trim() || undefined,
      parent_id: category.parent_id || undefined,
      sort_order: category.sort_order !== undefined ? Number(category.sort_order) : categories.length + 1,
      is_active: category.is_active !== undefined ? category.is_active : true,
      created_at: now,
      updated_at: now,
    };
    categories.push(saved);
    this.logAction('create', 'category', saved.id, saved.name);
    return { saved, isUpdate: false };
  }

  private buildProjectCategoryPayload(saved: Category): Record<string, any> {
    return {
      id: saved.id,
      name: saved.name,
      slug: saved.slug,
      description: saved.description || null,
      created_at: saved.created_at || new Date().toISOString(),
    };
  }

  private async syncProjectCategoryIfApplicable(saved: Category, action: 'upsert' | 'delete'): Promise<void> {
    if (String(saved.module || '').toLowerCase() !== 'projects') return;
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;

    if (isOnline && client) {
      try {
        if (action === 'delete') {
          const { error } = await client.from('project_categories').delete().eq('id', saved.id);
          if (!error) synced = true;
        } else {
          const { error } = await client.from('project_categories').upsert(this.buildProjectCategoryPayload(saved));
          if (!error) synced = true;
        }
      } catch {}
    }

    if (!synced && isOnline && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const url = action === 'delete' ? `/api/content/project_categories/${encodeURIComponent(saved.id)}` : '/api/content/project_categories';
        const res = await fetch(url, {
          method: action === 'delete' ? 'DELETE' : 'POST',
          headers,
          credentials: 'include',
          ...(action === 'delete' ? {} : { body: JSON.stringify(this.buildProjectCategoryPayload(saved)) }),
        });
        if (res.ok) synced = true;
      } catch {}
    }

    if (!synced) {
      offlineSync.queueOfflineAction(
        'project_categories',
        action === 'delete' ? 'delete' : 'insert',
        action === 'delete' ? { id: saved.id } : this.buildProjectCategoryPayload(saved)
      );
    }
  }

  public saveCategory(category: Partial<Category> & { name: string; slug: string }): Category {
    this.init();
    const categories = this.getCategories();
    const { saved, isUpdate } = this.buildSavedCategoryRecord(category, categories);

    setLocal('categories', categories);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT, { detail: { saved } }));
    }

    offlineSync.queueOfflineAction('categories', isUpdate ? 'update' : 'insert', saved);
    const client = getSupabaseClient();
    const dbPayload: any = {
      id: saved.id,
      name: saved.name,
      slug: saved.slug,
      module: saved.module,
      description: saved.description || null,
      parent_id: saved.parent_id && DB_UUID_REGEX.test(saved.parent_id) ? saved.parent_id : null,
      sort_order: Number(saved.sort_order) || 0,
      is_active: saved.is_active !== false,
      created_at: saved.created_at,
      updated_at: saved.updated_at,
    };
    if (client) {
      client.from('categories').upsert(dbPayload).then();
    }
    if (typeof fetch !== 'undefined') {
      this.getApiAuthHeaders().then((headers) => {
        fetch('/api/content/categories', {
          method: 'POST',
          headers,
          body: JSON.stringify(dbPayload),
        }).catch(() => {});
      });
    }
    void this.syncProjectCategoryIfApplicable(saved, 'upsert');

    return saved;
  }

  public async saveCategoryAsync(
    category: Partial<Category> & { name: string; slug: string }
  ): Promise<{ item: Category; syncedCloud: boolean; error?: string }> {
    this.init();
    const categories = this.getCategories();
    const { saved, isUpdate } = this.buildSavedCategoryRecord(category, categories);

    setLocal('categories', categories);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT, { detail: { saved } }));
    }

    const dbPayload: any = {
      id: saved.id,
      name: saved.name,
      slug: saved.slug,
      module: saved.module,
      description: saved.description || null,
      parent_id: saved.parent_id && DB_UUID_REGEX.test(saved.parent_id) ? saved.parent_id : null,
      sort_order: Number(saved.sort_order) || 0,
      is_active: saved.is_active !== false,
      created_at: saved.created_at,
      updated_at: saved.updated_at,
    };

    let syncedCloud = false;
    let lastError = '';
    const client = getSupabaseClient();
    if (client) {
      try {
        const { error } = await client.from('categories').upsert(dbPayload).select();
        if (!error) {
          syncedCloud = true;
        } else {
          lastError = error.message || '';
        }
      } catch (e: any) {
        lastError = e?.message || '';
      }
    }

    if (!syncedCloud && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/categories', {
          method: 'POST',
          headers,
          body: JSON.stringify(dbPayload),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          syncedCloud = true;
          lastError = '';
        } else if (json?.error) {
          lastError = json.error;
        }
      } catch (e: any) {
        lastError = lastError || e?.message || '';
      }
    }

    if (!syncedCloud) {
      offlineSync.queueOfflineAction('categories', isUpdate ? 'update' : 'insert', dbPayload);
    }
    await this.syncProjectCategoryIfApplicable(saved, 'upsert');

    return { item: saved, syncedCloud, error: syncedCloud ? undefined : lastError || 'تعذر الحفظ في قاعدة البيانات السحابية' };
  }

  public deleteCategory(id: string): boolean {
    this.init();
    const categories = this.getCategories();
    const target = categories.find((c) => c.id === id);
    if (!target) return false;

    setLocal('categories', categories.filter((c) => c.id !== id));
    this.logAction('delete', 'category', id, target.name);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT, { detail: { deletedId: id } }));
    }

    offlineSync.queueOfflineAction('categories', 'delete', { id });
    const client = getSupabaseClient();
    if (client) {
      client.from('categories').delete().eq('id', id).then();
    }
    if (typeof fetch !== 'undefined') {
      this.getApiAuthHeaders().then((headers) => {
        fetch(`/api/content/categories/${id}`, { method: 'DELETE', headers }).catch(() => {});
      });
    }
    void this.syncProjectCategoryIfApplicable(target, 'delete');

    return true;
  }

  public async deleteCategoryAsync(id: string): Promise<{ deleted: boolean; syncedCloud: boolean; error?: string }> {
    this.init();
    const categories = this.getCategories();
    const target = categories.find((c) => c.id === id);
    if (!target) return { deleted: false, syncedCloud: false, error: 'التصنيف غير موجود' };

    setLocal('categories', categories.filter((c) => c.id !== id));
    this.logAction('delete', 'category', id, target.name);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT, { detail: { deletedId: id } }));
    }

    let syncedCloud = false;
    let lastError = '';
    const client = getSupabaseClient();
    if (client) {
      try {
        const { error } = await client.from('categories').delete().eq('id', id);
        if (!error) syncedCloud = true;
        else lastError = error.message || '';
      } catch (e: any) {
        lastError = e?.message || '';
      }
    }

    if (!syncedCloud && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/categories/${id}`, { method: 'DELETE', headers });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          syncedCloud = true;
          lastError = '';
        } else if (json?.error) {
          lastError = json.error;
        }
      } catch (e: any) {
        lastError = lastError || e?.message || '';
      }
    }

    if (!syncedCloud) {
      offlineSync.queueOfflineAction('categories', 'delete', { id });
    }
    await this.syncProjectCategoryIfApplicable(target, 'delete');

    return { deleted: true, syncedCloud, error: syncedCloud ? undefined : lastError || 'تعذر الحذف من السحابة' };
  }

  public async fetchProjectCategoriesAsync(): Promise<Category[]> {
    this.init();
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let remoteRows: any[] | null = null;

    if (isOnline && client) {
      try {
        const { data, error } = await client.from('project_categories').select('*').order('created_at', { ascending: true });
        if (!error && Array.isArray(data)) remoteRows = data;
      } catch {}
    }
    if (remoteRows === null && isOnline && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/project_categories', { headers, credentials: 'include' });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && Array.isArray(json.data)) remoteRows = json.data;
        }
      } catch {}
    }

    if (Array.isArray(remoteRows)) {
      const current = this.getCategories();
      const nonProject = current.filter((c) => c.module !== 'projects');
      const existingProjectCats = current.filter((c) => c.module === 'projects');
      const mergedMap = new Map<string, Category>();
      existingProjectCats.forEach((c) => mergedMap.set(c.id, c));
      remoteRows.forEach((pc: any, idx: number) => {
        if (!pc?.id) return;
        mergedMap.set(pc.id, {
          id: pc.id,
          name: pc.name,
          slug: pc.slug,
          module: 'projects',
          description: pc.description || undefined,
          sort_order: mergedMap.get(pc.id)?.sort_order ?? idx + 1,
          is_active: mergedMap.get(pc.id)?.is_active ?? true,
          created_at: pc.created_at || new Date().toISOString(),
          updated_at: pc.created_at || new Date().toISOString(),
        });
      });
      const next = [...nonProject, ...Array.from(mergedMap.values())];
      setLocal('categories', next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT));
      }
    }
    return this.getCategoriesByModule('projects', true);
  }

  // --- الأدوار والصلاحيات (Roles, Permissions & role_permissions) ---
  public getRoles(): Role[] {
    this.init();
    return getLocal<Role[]>('roles', INITIAL_ROLES);
  }

  public getPermissions(): Permission[] {
    this.init();
    return getLocal<Permission[]>('permissions', INITIAL_PERMISSIONS);
  }

  public getRolePermissionsLinks(): Array<{ role_id: string; permission_id: string }> {
    return getLocal<Array<{ role_id: string; permission_id: string }>>('role_permissions', []);
  }

  public getRolePermissionSlugs(roleSlug: string): string[] | null {
    const roles = this.getRoles();
    const permissions = this.getPermissions();
    const links = this.getRolePermissionsLinks();
    if (links.length === 0) return null;
    const role = roles.find((r) => r.slug === roleSlug);
    if (!role) return null;
    const roleLinks = links.filter((l) => l.role_id === role.id);
    if (roleLinks.length === 0) return null;
    const permById = new Map(permissions.map((p) => [p.id, p.slug]));
    return roleLinks.map((l) => permById.get(l.permission_id)).filter((s): s is string => Boolean(s));
  }

  public async fetchRolesAndPermissionsAsync(): Promise<{
    roles: Role[];
    permissions: Permission[];
    rolePermissions: Array<{ role_id: string; permission_id: string }>;
  }> {
    this.init();
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let remoteRoles: any[] | null = null;
    let remotePerms: any[] | null = null;
    let remoteRolePerms: any[] | null = null;

    if (isOnline && client) {
      try {
        const [rRes, pRes, rpRes] = await Promise.all([
          client.from('roles').select('*').order('created_at', { ascending: true }),
          client.from('permissions').select('*').order('created_at', { ascending: true }),
          client.from('role_permissions').select('*'),
        ]);
        if (!rRes.error && Array.isArray(rRes.data) && rRes.data.length > 0) remoteRoles = rRes.data;
        if (!pRes.error && Array.isArray(pRes.data) && pRes.data.length > 0) remotePerms = pRes.data;
        if (!rpRes.error && Array.isArray(rpRes.data)) remoteRolePerms = rpRes.data;
      } catch {}
    }

    if ((remoteRoles === null || remotePerms === null || remoteRolePerms === null) && isOnline && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const hasAuthHeader = Boolean(headers['Authorization'] || headers['x-supabase-auth']);
        if (hasAuthHeader) {
          const [rApi, pApi, rpApi] = await Promise.all([
            remoteRoles === null ? fetch('/api/content/roles', { headers, credentials: 'include' }).then((r) => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null),
            remotePerms === null ? fetch('/api/content/permissions', { headers, credentials: 'include' }).then((r) => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null),
            remoteRolePerms === null ? fetch('/api/content/role_permissions', { headers, credentials: 'include' }).then((r) => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null),
          ]);
          if (rApi?.success && Array.isArray(rApi.data) && rApi.data.length > 0) remoteRoles = rApi.data;
          if (pApi?.success && Array.isArray(pApi.data) && pApi.data.length > 0) remotePerms = pApi.data;
          if (rpApi?.success && Array.isArray(rpApi.data)) remoteRolePerms = rpApi.data;
        }
      } catch {}
    }

    if (Array.isArray(remoteRoles) && remoteRoles.length > 0) {
      const mergedRoles = [...INITIAL_ROLES];
      for (const rr of remoteRoles) {
        const idx = mergedRoles.findIndex((r) => r.slug === rr.slug || r.id === rr.id);
        const mapped: Role = {
          id: rr.id,
          name: rr.name,
          slug: rr.slug,
          description: rr.description || '',
          is_system: Boolean(rr.is_system),
          created_at: rr.created_at || new Date().toISOString(),
          updated_at: rr.updated_at || rr.created_at || new Date().toISOString(),
        };
        if (idx >= 0) mergedRoles[idx] = mapped;
        else mergedRoles.push(mapped);
      }
      setLocal('roles', mergedRoles);
    }

    if (Array.isArray(remotePerms) && remotePerms.length > 0) {
      const mergedPerms = [...INITIAL_PERMISSIONS];
      for (const rp of remotePerms) {
        const idx = mergedPerms.findIndex((p) => p.slug === rp.slug || p.id === rp.id);
        const mapped: Permission = {
          id: rp.id,
          name: rp.name,
          slug: rp.slug,
          module: rp.module || 'system',
          description: rp.description || '',
          created_at: rp.created_at || new Date().toISOString(),
        };
        if (idx >= 0) mergedPerms[idx] = mapped;
        else mergedPerms.push(mapped);
      }
      setLocal('permissions', mergedPerms);
    }

    if (Array.isArray(remoteRolePerms)) {
      setLocal(
        'role_permissions',
        remoteRolePerms.map((rp: any) => ({ role_id: rp.role_id, permission_id: rp.permission_id }))
      );
    }

    return {
      roles: this.getRoles(),
      permissions: this.getPermissions(),
      rolePermissions: this.getRolePermissionsLinks(),
    };
  }

  public async saveRoleAsync(roleData: Partial<Role> & { name: string; slug: string }): Promise<{ role: Role; syncedCloud: boolean }> {
    this.init();
    const now = new Date().toISOString();
    const roles = this.getRoles();
    const idx = roles.findIndex((r) => r.id === roleData.id || r.slug === roleData.slug);
    const validId =
      idx >= 0 && DB_UUID_REGEX.test(roles[idx].id)
        ? roles[idx].id
        : roleData.id && DB_UUID_REGEX.test(roleData.id)
          ? roleData.id
          : generateDbUuid();

    const saved: Role = idx >= 0
      ? { ...roles[idx], ...roleData, id: validId, updated_at: now }
      : {
          id: validId,
          name: roleData.name.trim(),
          slug: roleData.slug.trim(),
          description: roleData.description?.trim() || '',
          is_system: Boolean(roleData.is_system),
          created_at: now,
          updated_at: now,
        };

    if (idx >= 0) roles[idx] = saved;
    else roles.push(saved);
    setLocal('roles', roles);

    const dbPayload = {
      id: saved.id,
      name: saved.name,
      slug: saved.slug,
      description: saved.description || '',
      is_system: Boolean(saved.is_system),
      created_at: saved.created_at,
      updated_at: now,
    };

    let syncedCloud = false;
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && client) {
      try {
        const { error } = await client.from('roles').upsert(dbPayload);
        if (!error) syncedCloud = true;
      } catch {}
    }
    if (!syncedCloud && isOnline && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/roles', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(dbPayload),
        });
        if (res.ok) syncedCloud = true;
      } catch {}
    }
    if (!syncedCloud) {
      offlineSync.queueOfflineAction('roles', idx >= 0 ? 'update' : 'insert', dbPayload);
    }
    return { role: saved, syncedCloud };
  }

  public async setRolePermissionsAsync(
    roleId: string,
    permissionIds: string[]
  ): Promise<{ syncedCloud: boolean; error?: string }> {
    this.init();
    const existingLinks = this.getRolePermissionsLinks().filter((l) => l.role_id !== roleId);
    const nextLinks = [
      ...existingLinks,
      ...permissionIds.map((pid) => ({ role_id: roleId, permission_id: pid })),
    ];
    setLocal('role_permissions', nextLinks);

    const validRoleUuid = DB_UUID_REGEX.test(roleId);
    const validPermIds = permissionIds.filter((pid) => DB_UUID_REGEX.test(pid));
    if (!validRoleUuid) {
      return { syncedCloud: false, error: 'معرف الدور محلي غير UUID؛ يتم المزامنة عند ربط الدور السحابي' };
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedCloud = false;
    let lastError: string | undefined;

    if (isOnline && client) {
      try {
        await client.from('role_permissions').delete().eq('role_id', roleId);
        if (validPermIds.length > 0) {
          const rows = validPermIds.map((permission_id) => ({ role_id: roleId, permission_id }));
          const { error } = await client.from('role_permissions').upsert(rows, { onConflict: 'role_id,permission_id' });
          if (!error) syncedCloud = true;
          else lastError = error.message;
        } else {
          syncedCloud = true;
        }
      } catch (e: any) {
        lastError = e?.message;
      }
    }

    if (!syncedCloud && isOnline && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/role_permissions', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(validPermIds.map((permission_id) => ({ role_id: roleId, permission_id }))),
        });
        if (res.ok) syncedCloud = true;
      } catch {}
    }

    if (!syncedCloud) {
      for (const permission_id of validPermIds) {
        offlineSync.queueOfflineAction('role_permissions', 'insert', { role_id: roleId, permission_id });
      }
    }

    this.logAction('update', 'role', roleId, 'تحديث مصفوفة صلاحيات الدور', {
      permissions_count: permissionIds.length,
      syncedCloud,
    });
    return { syncedCloud, error: syncedCloud ? undefined : lastError };
  }

  // --- سجل العمليات (Audit Logs) ---
  public getAuditLogs(): AuditLog[] {
    this.init();
    return getLocal<AuditLog[]>('audit_logs', []);
  }

  public logAction(
    action: AuditLog['action'],
    entity_type: AuditLog['entity_type'],
    entity_id?: string,
    entity_name?: string,
    details?: Record<string, unknown>,
    user?: { email?: string; name?: string; id?: string }
  ): AuditLog {
    const logs = this.getAuditLogs();
    const newLog: AuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      user_id: user?.id,
      user_email: user?.email || 'info@alijtimaiya.com',
      user_name: user?.name || 'مدير النظام',
      action,
      entity_type,
      entity_id,
      entity_name,
      details,
      status: 'success',
      created_at: new Date().toISOString(),
    };

    logs.unshift(newLog);
    // الاحتفاظ بآخر 200 سجل لضمان سرعة التخزين المحلي
    setLocal('audit_logs', logs.slice(0, 200));

    // مزامنة مع Supabase إذا كان متصلاً
    const client = getSupabaseClient();
    if (client) {
      client.from('audit_logs').insert({
        user_email: newLog.user_email,
        action: newLog.action,
        entity_type: newLog.entity_type,
        entity_id: newLog.entity_id,
        details: newLog.details,
        status: newLog.status,
      }).then();
    }

    return newLog;
  }

  // --- إدارة المستخدمين والأدوار من قِبل الأدمن (Centralized User & Role Management) ---
  public async fetchRegisteredUsers(): Promise<UserProfile[]> {
    this.init();
    const client = getSupabaseClient();
    const availableRoles = this.getRoles();

    // استرجاع الكاش المحلي الحقيقي المحدث من IndexedDB و localStorage
    let cached = getLocal<UserProfile[]>('registered_users', []);

    // تصفية أية حسابات وهمية سابقة كانت مخزنة في الكاش
    if (Array.isArray(cached) && cached.length > 0) {
      cached = cached.filter((u) => 
        u.email !== 'member@alijtimaiah.org' &&
        u.email !== 'researcher@alijtimaiah.org' &&
        u.email !== 'manager@alijtimaiah.org' &&
        u.id !== 'usr-public-member' &&
        u.id !== 'usr-researcher-social' &&
        u.id !== 'usr-manager-platform'
      );
    }

    // إذا كان الكاش لا يحتوي على مستخدمين، نسترجع المستخدم الحالي الموثق من الجلسة
    if (cached.length === 0 && typeof localStorage !== 'undefined') {
      try {
        const rawAuth = localStorage.getItem('al_ijtimaiah_auth_session');
        if (rawAuth) {
          const authData = JSON.parse(rawAuth);
          if (authData?.user && authData.user.id && authData.user.email) {
            cached = [authData.user];
          }
        }
      } catch {}
    }

    if (client && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        // جلب المستخدمين الحقيقيين مباشرة من جدول user_profiles في Supabase
        const { data: profiles, error: pErr } = await client
          .from('user_profiles')
          .select('*')
          .order('created_at', { ascending: false });

        if (!pErr && Array.isArray(profiles)) {
          // جلب جدول الأدوار المعتمدة إن توفر
          const { data: userRoles } = await client.from('user_roles').select('user_id, role_id');
          const rolesMap = new Map<string, string>();
          if (Array.isArray(userRoles)) {
            userRoles.forEach((ur: any) => {
              rolesMap.set(ur.user_id, ur.role_id);
            });
          }

          const mapped: UserProfile[] = profiles.map((u: any) => {
            let roleObj: Role | undefined;
            const assignedRoleId = rolesMap.get(u.id);
            if (assignedRoleId) {
              roleObj = availableRoles.find((ar) => ar.id === assignedRoleId || ar.slug === assignedRoleId);
            }
            const normalizedSlug = u.role_slug === 'deputy_dept_head' ? 'deputy_department_head' : u.role_slug;
            if (!roleObj && normalizedSlug) {
              roleObj = availableRoles.find((ar) => ar.slug === normalizedSlug);
            }
            if (!roleObj) {
              roleObj = availableRoles.find((ar) => ar.slug === 'regular_user');
            }

            return {
              id: u.id,
              email: u.email,
              full_name: u.full_name || u.email?.split('@')[0] || 'مستخدم مسجل',
              phone: u.phone || '',
              avatar_url: u.avatar_url || '/logo-alijtimaiah.png',
              is_active: u.is_active !== undefined ? u.is_active : true,
              last_login_at: u.last_login_at || u.updated_at || u.created_at,
              created_at: u.created_at || new Date().toISOString(),
              updated_at: u.updated_at || new Date().toISOString(),
              roles: roleObj ? [roleObj] : [],
            };
          });

          // دمج أي حسابات محلية حقيقية صالحة (UUID) غير متوفرة بعد في القائمة
          for (const c of cached) {
            if (c.id && !c.id.startsWith('mock-') && !mapped.some((m) => m.id === c.id || (m.email && c.email && m.email.toLowerCase() === c.email.toLowerCase()))) {
              mapped.push(c);
            }
          }

          setLocal('registered_users', mapped);
          return mapped;
        }
      } catch (err) {
        console.warn('تنبيه أثناء قراءة المستخدمين من Supabase:', err);
      }
    }

    setLocal('registered_users', cached);
    return cached;
  }

  public async updateUserRole(
    userId: string,
    targetRoleSlug: string
  ): Promise<{ success: boolean; syncedToCloud?: boolean; message: string }> {
    this.init();
    const availableRoles = this.getRoles();
    const targetRole = availableRoles.find((r) => r.slug === targetRoleSlug);
    if (!targetRole) {
      return { success: false, syncedToCloud: false, message: 'الدور المطلوب غير معرف في النظام' };
    }

    const cachedUsers = getLocal<UserProfile[]>('registered_users', []);
    const userIndex = cachedUsers.findIndex((u) => u.id === userId);
    const targetUserName = userIndex >= 0 ? (cachedUsers[userIndex].full_name || cachedUsers[userIndex].email) : 'المستخدم';

    const now = new Date().toISOString();
    const client = getSupabaseClient();
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    let syncedToCloud = false;

    if (client && isOnline && DB_UUID_REGEX.test(userId)) {
      try {
        const { error: profileErr } = await client
          .from('user_profiles')
          .update({ role_slug: targetRole.slug, updated_at: now })
          .eq('id', userId);

        if (profileErr) {
          console.error('خطأ تحديث الدور في user_profiles:', profileErr);
          return {
            success: false,
            syncedToCloud: false,
            message: `فشل تحديث الدور في قاعدة البيانات المركزية: ${profileErr.message}`,
          };
        }

        syncedToCloud = true;

        try {
          const { data: roleRow } = await client
            .from('roles')
            .select('id')
            .eq('slug', targetRole.slug)
            .maybeSingle();

          if (roleRow?.id) {
            await client.from('user_roles').delete().eq('user_id', userId);
            await client.from('user_roles').insert({
              user_id: userId,
              role_id: roleRow.id,
            });
          }
        } catch (roleSyncErr) {
          console.warn('تنبيه أثناء مزامنة جدول user_roles:', roleSyncErr);
        }
      } catch (err: any) {
        console.error('استثناء أثناء تحديث الدور في Supabase:', err);
        return {
          success: false,
          syncedToCloud: false,
          message: `تعذر الاتصال بقاعدة البيانات المركزية: ${err?.message || 'خطأ في الشبكة'}`,
        };
      }
    }

    if (isOnline && !syncedToCloud && DB_UUID_REGEX.test(userId) && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/users/update-role', {
          method: 'POST',
          headers,
          body: JSON.stringify({ userId, roleSlug: targetRole.slug }),
        });
        if (res.ok) syncedToCloud = true;
      } catch {}
    } else if (syncedToCloud && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        fetch('/api/users/update-role', {
          method: 'POST',
          headers,
          body: JSON.stringify({ userId, roleSlug: targetRole.slug }),
        }).catch(() => {});
      } catch {}
    }

    if (!syncedToCloud && DB_UUID_REGEX.test(userId)) {
      await offlineSync.queueOfflineAction('user_profiles', 'update', {
        id: userId,
        role_slug: targetRole.slug,
        updated_at: now,
      });
      if (DB_UUID_REGEX.test(targetRole.id)) {
        await offlineSync.queueOfflineAction('user_roles', 'insert', {
          user_id: userId,
          role_id: targetRole.id,
        });
      }
    }

    const freshUsers = getLocal<UserProfile[]>('registered_users', []);
    const freshIndex = freshUsers.findIndex((u) => u.id === userId);
    if (freshIndex >= 0) {
      freshUsers[freshIndex].roles = [targetRole];
      freshUsers[freshIndex].updated_at = now;
      setLocal('registered_users', freshUsers);
    }

    this.logAction('change_role', 'user', userId, targetUserName, {
      new_role: targetRole.name,
      new_role_slug: targetRole.slug,
      synced_to_cloud: syncedToCloud,
    });

    return {
      success: true,
      syncedToCloud,
      message: syncedToCloud
        ? `تم تحديث دور "${targetUserName}" إلى "${targetRole.name}" بنجاح في قاعدة البيانات`
        : `تم جدولة تحديث دور "${targetUserName}" إلى "${targetRole.name}" محلياً وسيتم دفعه للسحابة تلقائياً عند توفر الاتصال`,
    };
  }

  // حظر أو تفعيل حساب المستخدم (Toggle Ban/Suspend)
  public async toggleUserBan(userId: string): Promise<{ success: boolean; is_active: boolean; message: string }> {
    this.init();
    const users = getLocal<UserProfile[]>('registered_users', []);
    const userIndex = users.findIndex((u) => u.id === userId);

    if (userIndex < 0) {
      return { success: false, is_active: true, message: 'المستخدم غير موجود' };
    }

    const user = users[userIndex];
    const isSuperAdmin = user.roles?.some((r) => r.slug === 'super_admin');
    if (isSuperAdmin) {
      return { success: false, is_active: true, message: 'لا يمكن حظر أو تعليق حساب المشرف العام الرئيسي للمنصة' };
    }

    const newActiveState = !user.is_active;
    const now = new Date().toISOString();

    // 1. تحديث محلي فوري
    user.is_active = newActiveState;
    user.updated_at = now;
    users[userIndex] = user;
    setLocal('registered_users', users);

    // 2. تحديث مباشر في Supabase
    const client = getSupabaseClient();
    if (client && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        await client
          .from('user_profiles')
          .update({ is_active: newActiveState, updated_at: now })
          .eq('id', userId);
      } catch (e) {
        console.warn('تنبيه أثناء تحديث حالة حظر المستخدم في Supabase:', e);
      }
    }

    this.logAction(
      newActiveState ? 'unban_user' : 'ban_user',
      'user',
      userId,
      user.full_name || user.email,
      { is_active: newActiveState }
    );

    return {
      success: true,
      is_active: newActiveState,
      message: newActiveState
        ? `تم رفع الحظر وتنشيط حساب "${user.full_name}" بنجاح`
        : `تم حظر وتعليق حساب "${user.full_name}" بنجاح`,
    };
  }

  // حذف حساب المستخدم نهائياً (Delete Account)
  public async deleteUser(userId: string): Promise<{ success: boolean; message: string }> {
    this.init();
    const users = getLocal<UserProfile[]>('registered_users', []);
    const userIndex = users.findIndex((u) => u.id === userId);

    if (userIndex < 0) {
      return { success: false, message: 'المستخدم غير موجود' };
    }

    const user = users[userIndex];
    const isSuperAdmin = user.roles?.some((r) => r.slug === 'super_admin');
    if (isSuperAdmin) {
      return { success: false, message: 'محظور حذف حساب المشرف العام الرئيسي للمنصة' };
    }

    // 1. إزالة من الذاكرة المحلية
    const updatedUsers = users.filter((u) => u.id !== userId);
    setLocal('registered_users', updatedUsers);

    // 2. الحذف المباشر من Supabase
    const client = getSupabaseClient();
    if (client && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        await client.from('user_roles').delete().eq('user_id', userId);
        await client.from('user_profiles').delete().eq('id', userId);
      } catch (e) {
        console.warn('تنبيه أثناء حذف المستخدم من Supabase:', e);
      }
    }

    this.logAction('delete', 'user', userId, user.full_name || user.email, { email: user.email });

    return {
      success: true,
      message: `تم حذف حساب "${user.full_name}" نهائياً من قاعدة البيانات بنجاح`,
    };
  }

  // --- تفعيل وظائف نموذج التواصل مع الإدارة الحقيقي (Contact Messages) ---
  public async submitContactMessage(data: {
    name: string;
    email: string;
    phone?: string;
    subject: string;
    message: string;
    department?: string;
  }): Promise<{ success: boolean; referenceNumber: string; message: string }> {
    this.init();
    const now = new Date().toISOString();
    const ref = `MSG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const generatedId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `msg-${Date.now()}`;

    const newMsg: ContactMessage = {
      id: generatedId,
      reference_number: ref,
      name: data.name.trim(),
      email: data.email.trim(),
      phone: data.phone?.trim() || '',
      subject: data.subject.trim(),
      message: data.message.trim(),
      department: data.department || 'الإدارة العامة',
      status: 'new',
      created_at: now,
      updated_at: now,
    };

    // 1. حفظ محلي فوري
    const list = getLocal<ContactMessage[]>('contact_messages', []);
    list.unshift(newMsg);
    setLocal('contact_messages', list);

    // 2. الحفظ المباشر في Supabase مع مسار /api/content/* الاحتياطي
    const client = getSupabaseClient();
    const contactPayload = {
      id: DB_UUID_REGEX.test(generatedId) ? generatedId : undefined,
      reference_number: ref,
      name: newMsg.name,
      email: newMsg.email,
      phone: newMsg.phone,
      subject: newMsg.subject,
      message: newMsg.message,
      department: newMsg.department,
      status: 'new',
      created_at: now,
      updated_at: now,
    };

    const reqPayload = {
      reference_number: ref,
      request_type: 'cooperation',
      applicant_name: newMsg.name,
      applicant_phone: newMsg.phone || '0000000000',
      applicant_email: newMsg.email,
      subject: `[تواصل مع الإدارة] ${newMsg.subject}`,
      details: newMsg.message,
      general_location: 'المركز الرئيسي',
      status: 'new',
      created_at: now,
      updated_at: now,
    };

    let savedContact = false;
    let savedRequest = false;
    let cloudError = '';

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      if (client) {
        try {
          const { error: cmErr } = await client.from('contact_messages').insert(contactPayload);
          if (!cmErr) savedContact = true;
          else cloudError = cmErr.message;
        } catch (err: any) {
          cloudError = err?.message || cloudError;
        }
        try {
          const { error: srErr } = await client.from('service_requests').insert(reqPayload);
          if (!srErr) savedRequest = true;
        } catch {}
      }

      if (!savedContact) {
        try {
          const res = await fetch('/api/content/contact_messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(contactPayload),
          });
          if (res.ok) {
            const json = await res.json().catch(() => ({}));
            if (json?.success !== false) savedContact = true;
            else cloudError = json?.error || cloudError;
          } else {
            const json = await res.json().catch(() => ({}));
            cloudError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          cloudError = err?.message || cloudError;
        }
      }
      if (!savedRequest) {
        try {
          const srRes = await fetch('/api/content/service_requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reqPayload),
          });
          if (srRes.ok) savedRequest = true;
        } catch {}
      }
    } else {
      cloudError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!savedContact) {
      return {
        success: false,
        referenceNumber: ref,
        message: `تعذر إرسال وحفظ الرسالة في الخادم (${cloudError || 'يرجى المحاولة لاحقاً'}). تم الاحتفاظ بنسخة محلية على جهازك برقم مرجعي (${ref}).`,
      };
    }

    this.logAction('create', 'contact_message', newMsg.id, newMsg.subject, {
      sender: newMsg.name,
      email: newMsg.email,
      ref,
    });

    // إشعار حي في النظام
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alijtimaiah_new_contact_message', { detail: newMsg }));
    }

    return {
      success: true,
      referenceNumber: ref,
      message: `تم إرسال رسالتك وقيدها برقم مرجعي (${ref}) وحفظها بنجاح في قاعدة البيانات.`,
    };
  }

  public getContactMessages(): ContactMessage[] {
    this.init();
    return getLocal<ContactMessage[]>('contact_messages', []);
  }

  public async fetchContactMessagesFromSupabase(): Promise<ContactMessage[]> {
    this.init();
    const localList = getLocal<ContactMessage[]>('contact_messages', []);
    const client = getSupabaseClient();
    let remoteRows: any[] | null = null;

    if (client && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await client
          .from('contact_messages')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          remoteRows = data;
        }
      } catch {}
    }

    if (!remoteRows && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        let storedToken = '';
        try {
          const parsedUser = JSON.parse(localStorage.getItem('al_ijtimaiah_auth_user') || 'null');
          storedToken = parsedUser?.token || '';
        } catch {}
        const token = storedToken || localStorage.getItem('supabase_access_token') || '';
        const res = await fetch('/api/content/contact_messages', {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json?.data)) remoteRows = json.data;
        }
      } catch {}
    }

    if (Array.isArray(remoteRows)) {
      const merged = [...remoteRows, ...localList].reduce<ContactMessage[]>((acc, item: any) => {
        const key = item.id || item.reference_number;
        if (key && !acc.some((x) => x.id === item.id || (x.reference_number && x.reference_number === item.reference_number))) {
          acc.push({
            ...item,
            phone: item.phone || '',
            department: item.department || 'الإدارة العامة',
            status: item.status || 'new',
          });
        }
        return acc;
      }, []);
      setLocal('contact_messages', merged);
      return merged;
    }

    return localList;
  }

  public async updateContactMessageStatusAsync(
    id: string,
    status: ContactMessage['status'],
    replyNotes?: string
  ): Promise<{ success: boolean; error?: string }> {
    this.init();
    const now = new Date().toISOString();
    const list = getLocal<ContactMessage[]>('contact_messages', []);
    const idx = list.findIndex((m) => m.id === id);
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        status,
        ...(replyNotes !== undefined ? { reply_notes: replyNotes } : {}),
        updated_at: now,
      };
      setLocal('contact_messages', list);
    }

    const patch: Record<string, any> = { status, updated_at: now };
    if (replyNotes !== undefined) patch.reply_notes = replyNotes;

    const client = getSupabaseClient();
    let synced = false;
    if (client && typeof navigator !== 'undefined' && navigator.onLine && DB_UUID_REGEX.test(id)) {
      try {
        const { error } = await client.from('contact_messages').update(patch).eq('id', id);
        if (!error) synced = true;
      } catch {}
    }

    if (!synced && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        let storedToken = '';
        try {
          const parsedUser = JSON.parse(localStorage.getItem('al_ijtimaiah_auth_user') || 'null');
          storedToken = parsedUser?.token || '';
        } catch {}
        const token = storedToken || localStorage.getItem('supabase_access_token') || '';
        const res = await fetch(`/api/content/contact_messages/${encodeURIComponent(id)}`, {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(patch),
        });
        synced = res.ok;
      } catch {}
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alijtimaiah_new_contact_message'));
    }

    return { success: synced, error: synced ? undefined : 'تعذر تحديث حالة الرسالة على الخادم' };
  }

  // --- حفظ أو تحديث مستخدم في القائمة المسجلة ---
  public addOrUpdateRegisteredUser(user: UserProfile): void {
    this.init();
    const users = getLocal<UserProfile[]>('registered_users', []);
    const idx = users.findIndex(
      (u) => u.id === user.id || (u.email && user.email && u.email.toLowerCase() === user.email.toLowerCase())
    );
    if (idx >= 0) {
      users[idx] = { ...users[idx], ...user };
    } else {
      users.unshift(user);
    }
    setLocal('registered_users', users);
  }

  // --- عداد مشاهدات وزيارات المنصة الحقيقي المعتمد حصرياً على Supabase ---
  private inMemoryVisitorSessionId: string | null = null;
  private inMemoryCountedSessionDay: string | null = null;
  private viewSyncInFlight: Promise<PlatformMetrics> | null = null;

  public getVisitorSessionId(): string {
    const STORAGE_KEY = 'al_ijtimaiah_visitor_session_id';
    try {
      if (typeof sessionStorage !== 'undefined') {
        const existing = sessionStorage.getItem(STORAGE_KEY);
        if (existing && existing.trim().length > 0) {
          this.inMemoryVisitorSessionId = existing;
          return existing;
        }
        const created = `sess_${generateDbUuid().slice(0, 12)}`;
        sessionStorage.setItem(STORAGE_KEY, created);
        this.inMemoryVisitorSessionId = created;
        return created;
      }
    } catch {
      // Fallback to in-memory session id
    }
    if (!this.inMemoryVisitorSessionId) {
      this.inMemoryVisitorSessionId = `sess_${generateDbUuid().slice(0, 12)}`;
    }
    return this.inMemoryVisitorSessionId;
  }

  private hasCountedSessionForDay(todayKey: string): boolean {
    if (this.inMemoryCountedSessionDay === todayKey) return true;
    try {
      if (typeof sessionStorage !== 'undefined') {
        return sessionStorage.getItem('al_ijtimaiah_view_counted_day') === todayKey;
      }
    } catch {
      // Ignore storage errors
    }
    return false;
  }

  private markSessionCountedForDay(todayKey: string): void {
    this.inMemoryCountedSessionDay = todayKey;
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('al_ijtimaiah_view_counted_day', todayKey);
      }
    } catch {
      // Ignore storage errors
    }
  }

  public getPlatformViewMetrics(realtimePresenceCount?: number): PlatformMetrics {
    const METRICS_KEY = 'platform_view_metrics';
    const raw = getLocal<Partial<PlatformMetrics> | null>(METRICS_KEY, null);
    const sessionId = this.getVisitorSessionId();
    const normalized = computeUpdatedPlatformMetrics({
      raw,
      sessionId,
      shouldIncrementView: false,
      realtimePresenceCount,
    });
    if (!raw || raw.growthRate !== normalized.growthRate || raw.lastDate !== normalized.lastDate) {
      setLocal(METRICS_KEY, normalized);
    }
    return normalized;
  }

  public async fetchPlatformMetricsFromSupabase(realtimePresenceCount?: number): Promise<PlatformMetrics> {
    const METRICS_KEY = 'platform_view_metrics';
    const localCached = getLocal<Partial<PlatformMetrics> | null>(METRICS_KEY, null);
    const sessionId = this.getVisitorSessionId();
    const client = getSupabaseClient();

    if (client) {
      try {
        const { data: row } = await client
          .from('site_settings')
          .select('value')
          .eq('key', 'platform_metrics')
          .maybeSingle();

        const source =
          row?.value && typeof row.value === 'object' ? (row.value as Partial<PlatformMetrics>) : localCached;
        const normalized = computeUpdatedPlatformMetrics({
          raw: source,
          sessionId,
          shouldIncrementView: false,
          realtimePresenceCount,
        });
        setLocal(METRICS_KEY, normalized);
        return normalized;
      } catch {
        // الاستمرار بالبيانات المحلية المحدثة
      }
    }
    return this.getPlatformViewMetrics(realtimePresenceCount);
  }

  public recordPlatformView(realtimePresenceCount?: number): PlatformMetrics {
    const METRICS_KEY = 'platform_view_metrics';
    const todayKey = getAdenDateKey();
    const sessionId = this.getVisitorSessionId();
    const shouldIncrement = !this.hasCountedSessionForDay(todayKey);

    if (shouldIncrement) {
      this.markSessionCountedForDay(todayKey);
    }

    const raw = getLocal<Partial<PlatformMetrics> | null>(METRICS_KEY, null);
    const updated = computeUpdatedPlatformMetrics({
      raw,
      sessionId,
      shouldIncrementView: shouldIncrement,
      realtimePresenceCount,
    });

    setLocal(METRICS_KEY, updated);
    void this.syncMetricsToSupabase(updated);
    return updated;
  }

  public async recordPlatformViewAsync(realtimePresenceCount?: number): Promise<PlatformMetrics> {
    if (this.viewSyncInFlight) {
      return this.viewSyncInFlight;
    }

    const runSync = async (): Promise<PlatformMetrics> => {
      const METRICS_KEY = 'platform_view_metrics';
      const todayKey = getAdenDateKey();
      const sessionId = this.getVisitorSessionId();
      const shouldIncrement = !this.hasCountedSessionForDay(todayKey);

      if (shouldIncrement) {
        this.markSessionCountedForDay(todayKey);
      }

      const client = getSupabaseClient();
      const localCached = getLocal<Partial<PlatformMetrics> | null>(METRICS_KEY, null);

      if (client) {
        try {
          const { data: row } = await client
            .from('site_settings')
            .select('value')
            .eq('key', 'platform_metrics')
            .maybeSingle();

          const rawSource =
            row?.value && typeof row.value === 'object' ? (row.value as Partial<PlatformMetrics>) : localCached;

          const updated = computeUpdatedPlatformMetrics({
            raw: rawSource,
            sessionId,
            shouldIncrementView: shouldIncrement,
            realtimePresenceCount,
          });

          setLocal(METRICS_KEY, updated);
          await this.syncMetricsToSupabase(updated);
          return updated;
        } catch {
          // Fallback to local sync below
        }
      }

      const fallbackUpdated = computeUpdatedPlatformMetrics({
        raw: localCached,
        sessionId,
        shouldIncrementView: shouldIncrement,
        realtimePresenceCount,
      });
      setLocal(METRICS_KEY, fallbackUpdated);
      return fallbackUpdated;
    };

    this.viewSyncInFlight = runSync().finally(() => {
      this.viewSyncInFlight = null;
    });

    return this.viewSyncInFlight;
  }

  public async heartbeatPlatformMetricsAsync(realtimePresenceCount?: number): Promise<PlatformMetrics> {
    const METRICS_KEY = 'platform_view_metrics';
    const sessionId = this.getVisitorSessionId();
    const localCached = getLocal<Partial<PlatformMetrics> | null>(METRICS_KEY, null);
    const client = getSupabaseClient();

    if (client) {
      try {
        const { data: row } = await client
          .from('site_settings')
          .select('value')
          .eq('key', 'platform_metrics')
          .maybeSingle();

        const rawSource =
          row?.value && typeof row.value === 'object' ? (row.value as Partial<PlatformMetrics>) : localCached;

        const updated = computeUpdatedPlatformMetrics({
          raw: rawSource,
          sessionId,
          shouldIncrementView: false,
          realtimePresenceCount,
        });

        setLocal(METRICS_KEY, updated);
        await this.syncMetricsToSupabase(updated);
        return updated;
      } catch {
        // Fallback below
      }
    }

    const fallback = computeUpdatedPlatformMetrics({
      raw: localCached,
      sessionId,
      shouldIncrementView: false,
      realtimePresenceCount,
    });
    setLocal(METRICS_KEY, fallback);
    return fallback;
  }

  private async syncMetricsToSupabase(metrics: PlatformMetrics): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;
    try {
      await client.from('site_settings').upsert({
        key: 'platform_metrics',
        value: metrics,
        category: 'analytics',
        description: 'مؤشرات مشاهدات وزيارات المنصة الحقيقية الموثقة',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });
    } catch {
      // Ignore background sync errors
    }
  }
}

export const dbService = new DatabaseService();

