/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة المنظمات وتعدد المستأجرين (SaaS Ready) وصُنّاع الأثر والوسام - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import { ImpactMakerItem, OrganizationTenant, TenantThemeConfig } from '../types/phase3';
import { getSupabaseClient } from './supabase';
import { offlineSync } from './offline_sync_bridge';
import { localDb } from './local_db';
import { isValidUuidString, mergeByIdNonDestructive } from './schema_registry';
import { mapDbImpactMakerRow, normalizeImpactMakersList } from '../utils/impactMakers';

export { mapDbImpactMakerRow };

const SAAS_ORGS_KEY = 'al_ijtimaiah_tenants';
const ACTIVE_ORG_KEY = 'al_ijtimaiah_active_org_id';
const TENANTS_BACKUP_KEY = 'al_ijtimaiah_tenants_migration_backup';
const IMPACT_MAKERS_KEY = 'al_ijtimaiah_p2_impact_makers';
const LEGACY_IMPACT_MAKERS_KEY = 'al_ijtimaiah_impact_makers';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getAuthHeader(): Record<string, string> {
  try {
    let storedToken = '';
    try {
      const parsed = JSON.parse(localStorage.getItem('al_ijtimaiah_auth_user') || 'null');
      storedToken = parsed?.token || '';
    } catch {}
    const token = storedToken || localStorage.getItem('supabase_access_token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function buildApiHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...getAuthHeader(),
  };
  try {
    const client = getSupabaseClient();
    const { data } = await client.auth.getSession();
    const supaToken = data?.session?.access_token;
    if (supaToken) {
      headers['x-supabase-auth'] = supaToken;
      if (!headers['Authorization']) {
        headers['Authorization'] = `Bearer ${supaToken}`;
      }
    }
  } catch {}
  return headers;
}

export function mapDbTenantRow(row: any): OrganizationTenant {
  const theme: TenantThemeConfig =
    row?.theme_config && typeof row.theme_config === 'object' ? { ...row.theme_config } : {};
  const validPlan =
    row?.plan === 'foundation' || row?.plan === 'institutional' || row?.plan === 'federation'
      ? row.plan
      : 'institutional';

  return {
    id: String(row.id),
    name: String(row.name || 'منظمة شريكة'),
    slug: String(row.slug || 'org-tenant'),
    domain: row.domain ?? row.custom_domain ?? null,
    custom_domain: row.domain ?? row.custom_domain ?? undefined,
    logo_url: String(row.logo_url || theme.logo_url || '/logo-alijtimaiah.png'),
    primary_color: String(row.primary_color || theme.primary_color || '#0956e8'),
    accent_color: String(row.accent_color || theme.accent_color || '#c59b27'),
    theme_config: {
      ...theme,
      logo_url: String(row.logo_url || theme.logo_url || '/logo-alijtimaiah.png'),
      primary_color: String(row.primary_color || theme.primary_color || '#0956e8'),
      accent_color: String(row.accent_color || theme.accent_color || '#c59b27'),
    },
    contact_email: String(row.contact_email || ''),
    contact_phone: row.contact_phone ? String(row.contact_phone) : null,
    plan: validPlan,
    is_active: row.is_active !== false,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || row.created_at || new Date().toISOString(),
    sync_status: isValidUuidString(String(row.id)) ? 'synced' : 'local_only',
    sync_error: undefined,
  };
}

export function toDbTenantPayload(tenant: Partial<OrganizationTenant> & { name: string; slug: string }): Record<string, any> {
  const existingTheme = tenant.theme_config && typeof tenant.theme_config === 'object' ? tenant.theme_config : {};
  const nowIso = new Date().toISOString();
  const validPlan =
    tenant.plan === 'foundation' || tenant.plan === 'institutional' || tenant.plan === 'federation'
      ? tenant.plan
      : 'institutional';
  const rawSlug = String(tenant.slug || `org-${Date.now().toString().slice(-6)}`).trim().toLowerCase();

  return {
    id: tenant.id && isValidUuidString(tenant.id) ? tenant.id : makeUuid(),
    name: String(tenant.name || 'منظمة شريكة').trim().slice(0, 255),
    slug: (rawSlug.replace(/[^a-z0-9-_]/g, '-') || `org-${Date.now()}`).slice(0, 120),
    domain: tenant.domain !== undefined
      ? (tenant.domain ? String(tenant.domain).trim().slice(0, 255) : null)
      : (tenant.custom_domain ? String(tenant.custom_domain).trim().slice(0, 255) : null),
    plan: validPlan,
    is_active: tenant.is_active !== false,
    theme_config: {
      ...existingTheme,
      logo_url: String(tenant.logo_url ?? existingTheme.logo_url ?? '/logo-alijtimaiah.png').trim() || '/logo-alijtimaiah.png',
      primary_color: String(tenant.primary_color ?? existingTheme.primary_color ?? '#0956e8').trim() || '#0956e8',
      accent_color: String(tenant.accent_color ?? existingTheme.accent_color ?? '#c59b27').trim() || '#c59b27',
    },
    contact_email: tenant.contact_email ? String(tenant.contact_email).trim().slice(0, 200) : null,
    contact_phone: tenant.contact_phone ? String(tenant.contact_phone).trim().slice(0, 60) : null,
    created_at: tenant.created_at || nowIso,
    updated_at: nowIso,
  };
}

function toDbImpactMakerPayload(item: ImpactMakerItem): Record<string, any> {
  return {
    id: UUID_REGEX.test(item.id) ? item.id : makeUuid(),
    full_name: item.name,
    category: item.field || 'عمل مجتمعي',
    medal_tier: item.has_social_medal ? 'gold' : 'silver',
    achievements_summary: item.impact_summary || item.medal_citation || '',
    impact_score: Math.max(0, Math.round(Number(item.beneficiaries_served) || 0)),
    is_public: item.verification_status !== 'nominated',
  };
}

const INITIAL_TENANTS: OrganizationTenant[] = [
  {
    id: 'org-central',
    name: 'المقر الرئيسي العام لمنصة الاجتماعية',
    slug: 'central',
    logo_url: '/logo-alijtimaiah.png',
    primary_color: '#0956e8',
    accent_color: '#c59b27',
    contact_email: 'info@alijtimaiya.com',
    plan: 'federation',
    is_active: true,
    created_at: new Date().toISOString(),
    sync_status: 'local_only',
  },
];

function getStoredTenants(): OrganizationTenant[] {
  try {
    const raw = localStorage.getItem(SAAS_ORGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((t: any) => ({
          ...t,
          domain: t.domain ?? t.custom_domain ?? null,
          logo_url: t.logo_url || t.theme_config?.logo_url || '/logo-alijtimaiah.png',
          primary_color: t.primary_color || t.theme_config?.primary_color || '#0956e8',
          accent_color: t.accent_color || t.theme_config?.accent_color || '#c59b27',
          sync_status: t.sync_status || (isValidUuidString(t.id) ? 'pending_sync' : 'local_only'),
        }));
      }
    }
  } catch (err) {
    console.error('خطأ قراءة المنظمات:', err);
  }
  return INITIAL_TENANTS;
}

function setStoredTenants(list: OrganizationTenant[]): void {
  try {
    const normalized = Array.isArray(list) ? list : INITIAL_TENANTS;
    localStorage.setItem(SAAS_ORGS_KEY, JSON.stringify(normalized));
    localDb.collections
      .put({ name: 'tenants', data: normalized, updated_at: new Date().toISOString() })
      .catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_tenants_updated'));
    }
  } catch (err) {
    console.error('خطأ حفظ المنظمات محلياً:', err);
  }
}

function getStoredImpactMakers(): ImpactMakerItem[] {
  try {
    const primaryRaw = localStorage.getItem(IMPACT_MAKERS_KEY);
    const legacyRaw = localStorage.getItem(LEGACY_IMPACT_MAKERS_KEY);
    const primary = normalizeImpactMakersList(primaryRaw ? JSON.parse(primaryRaw) : []);
    const legacy = normalizeImpactMakersList(legacyRaw ? JSON.parse(legacyRaw) : []);
    if (legacy.length > 0) {
      const merged = normalizeImpactMakersList(mergeByIdNonDestructive(primary, legacy));
      localStorage.setItem(IMPACT_MAKERS_KEY, JSON.stringify(merged));
      return merged;
    }
    return primary;
  } catch (err) {
    console.error('خطأ قراءة صناع الأثر:', err);
  }
  return [];
}

function setStoredImpactMakers(list: ImpactMakerItem[]): void {
  try {
    const normalized = normalizeImpactMakersList(list);
    const serialized = JSON.stringify(normalized);
    localStorage.setItem(IMPACT_MAKERS_KEY, serialized);
    localStorage.setItem(LEGACY_IMPACT_MAKERS_KEY, serialized);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: 'impact_makers' } }));
    }
  } catch (err) {
    console.error('خطأ حفظ صناع الأثر محلياً:', err);
  }
}

class SaasService {
  public getTenants(): OrganizationTenant[] {
    return getStoredTenants();
  }

  public getActiveTenantId(): string {
    return localStorage.getItem(ACTIVE_ORG_KEY) || 'org-central';
  }

  public setActiveTenantId(orgId: string): void {
    localStorage.setItem(ACTIVE_ORG_KEY, orgId);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_tenants_updated'));
    }
  }

  public getActiveTenant(): OrganizationTenant {
    const activeId = this.getActiveTenantId();
    return this.getTenants().find((t) => t.id === activeId) || this.getTenants()[0] || INITIAL_TENANTS[0];
  }

  public saveTenant(tenantData: Partial<OrganizationTenant> & { name: string; slug: string }): OrganizationTenant {
    const tenants = this.getTenants();
    const idx = tenants.findIndex((t) => t.id === tenantData.id);

    let saved: OrganizationTenant;
    const now = new Date().toISOString();
    const themeConfig: TenantThemeConfig = {
      ...(tenantData.theme_config || {}),
      logo_url: tenantData.logo_url || tenantData.theme_config?.logo_url || '/logo-alijtimaiah.png',
      primary_color: tenantData.primary_color || tenantData.theme_config?.primary_color || '#0956e8',
      accent_color: tenantData.accent_color || tenantData.theme_config?.accent_color || '#c59b27',
    };

    if (idx >= 0) {
      const existing = tenants[idx];
      saved = {
        ...existing,
        ...tenantData,
        domain: tenantData.domain !== undefined ? tenantData.domain : (tenantData.custom_domain ?? existing.domain ?? null),
        theme_config: { ...(existing.theme_config || {}), ...themeConfig },
        logo_url: themeConfig.logo_url || existing.logo_url,
        primary_color: themeConfig.primary_color || existing.primary_color,
        accent_color: themeConfig.accent_color || existing.accent_color,
        updated_at: now,
        sync_status: tenantData.sync_status || (isValidUuidString(existing.id) ? 'pending_sync' : 'local_only'),
      };
      tenants[idx] = saved;
    } else {
      const generatedId = tenantData.id || makeUuid();
      saved = {
        id: generatedId,
        name: tenantData.name,
        slug: tenantData.slug,
        domain: tenantData.domain ?? tenantData.custom_domain ?? null,
        custom_domain: tenantData.custom_domain ?? (tenantData.domain || undefined),
        logo_url: themeConfig.logo_url || '/logo-alijtimaiah.png',
        primary_color: themeConfig.primary_color || '#0956e8',
        accent_color: themeConfig.accent_color || '#c59b27',
        theme_config: themeConfig,
        contact_email: tenantData.contact_email || 'info@alijtimaiya.com',
        contact_phone: tenantData.contact_phone ?? null,
        plan: tenantData.plan || 'institutional',
        is_active: tenantData.is_active ?? true,
        created_at: now,
        updated_at: now,
        sync_status: isValidUuidString(generatedId) ? 'pending_sync' : 'local_only',
      };
      tenants.push(saved);
    }

    setStoredTenants(tenants);
    return saved;
  }

  public async fetchTenantsAsync(): Promise<{
    tenants: OrganizationTenant[];
    cloudLoaded: boolean;
    error?: string;
  }> {
    const localTenants = getStoredTenants();
    const client = getSupabaseClient();
    let remoteRows: any[] | null = null;
    let lastError = '';

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      if (client) {
        try {
          const { data, error } = await client
            .from('organizations_tenants')
            .select('*')
            .order('created_at', { ascending: false });
          if (!error && Array.isArray(data)) {
            remoteRows = data;
          } else if (error) {
            lastError = error.message;
          }
        } catch (err: any) {
          lastError = err?.message || '';
        }
      }

      if (!remoteRows) {
        try {
          const headers = await buildApiHeaders();
          const res = await fetch('/api/content/organizations_tenants', {
            headers,
            credentials: 'include',
          });
          if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json?.data)) {
              remoteRows = json.data;
              lastError = '';
            }
          } else {
            const errJson = await res.json().catch(() => ({}));
            lastError = errJson?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    }

    if (Array.isArray(remoteRows)) {
      const mappedRemote = remoteRows.map((row) => mapDbTenantRow(row));
      // الحفاظ على أي سجلات محلية معلقة أو غير UUID (مثل org-central) دون إتلافها
      const protectedIds = new Set(
        localTenants
          .filter((t) => t.sync_status === 'pending_sync' || t.sync_status === 'local_only')
          .map((t) => String(t.id))
      );
      const merged = mergeByIdNonDestructive(mappedRemote, localTenants, { protectedIds });
      // التأكد من بقاء المقر التأسيسي org-central متاحاً إذا لم يُستبدل بسجل سحابي مطابق في slug
      if (!merged.some((t) => t.id === 'org-central' || t.slug === 'central')) {
        merged.unshift(INITIAL_TENANTS[0]);
      }
      setStoredTenants(merged);
      void this.reconcileOrganizationsMirrorAsync(merged).catch(() => {});
      return { tenants: merged, cloudLoaded: true };
    }

    return {
      tenants: localTenants,
      cloudLoaded: false,
      ...(lastError ? { error: lastError } : {}),
    };
  }

  private async syncTenantToOrganizationsAndSettings(tenant: OrganizationTenant): Promise<void> {
    if (!isValidUuidString(tenant.id)) return;
    const nowIso = new Date().toISOString();
    const orgRow = {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      description: `منظمة شريكة ضمن باقة ${tenant.plan}`,
      logo_url: tenant.logo_url || '/logo-alijtimaiah.png',
      is_active: tenant.is_active !== false,
      created_at: tenant.created_at || nowIso,
      updated_at: nowIso,
    };
    const settingValue = {
      plan: tenant.plan,
      primary_color: tenant.primary_color || '#0956e8',
      accent_color: tenant.accent_color || '#c59b27',
      domain: tenant.domain ?? tenant.custom_domain ?? null,
      contact_email: tenant.contact_email || null,
      contact_phone: tenant.contact_phone || null,
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator !== 'undefined' && navigator.onLine;
    let orgSynced = false;

    if (isOnline && client) {
      try {
        const { error: orgErr } = await client.from('organizations').upsert(orgRow);
        if (!orgErr) orgSynced = true;
        const { data: existingSetting } = await client
          .from('organization_settings')
          .select('id')
          .eq('organization_id', tenant.id)
          .eq('setting_key', 'tenant_config')
          .maybeSingle();
        await client.from('organization_settings').upsert({
          id: existingSetting?.id || makeUuid(),
          organization_id: tenant.id,
          setting_key: 'tenant_config',
          setting_value: settingValue,
          created_at: nowIso,
          updated_at: nowIso,
        });
      } catch {}
    }

    if (!orgSynced && isOnline && typeof fetch !== 'undefined') {
      try {
        const headers = await buildApiHeaders();
        await fetch('/api/content/organizations', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(orgRow),
        });
        orgSynced = true;
      } catch {}
    }

    if (!orgSynced) {
      await offlineSync.queueOfflineAction('organizations', 'insert', orgRow);
    }
  }

  public async reconcileOrganizationsMirrorAsync(tenantsList?: OrganizationTenant[]): Promise<{ organizationsCount: number; settingsCount: number }> {
    const list = tenantsList || this.getTenants();
    const client = getSupabaseClient();
    const isOnline = typeof navigator !== 'undefined' && navigator.onLine;
    let orgsData: any[] = [];
    let settingsData: any[] = [];

    if (isOnline && client) {
      try {
        const [oRes, sRes] = await Promise.all([
          client.from('organizations').select('*'),
          client.from('organization_settings').select('*'),
        ]);
        if (!oRes.error && Array.isArray(oRes.data)) orgsData = oRes.data;
        if (!sRes.error && Array.isArray(sRes.data)) settingsData = sRes.data;
      } catch {}
    }

    const existingOrgIds = new Set(orgsData.map((o: any) => o.id));
    for (const t of list) {
      if (isValidUuidString(t.id) && !existingOrgIds.has(t.id)) {
        await this.syncTenantToOrganizationsAndSettings(t).catch(() => {});
      }
    }

    try {
      localStorage.setItem('al_ijtimaiah_organizations', JSON.stringify(orgsData));
      localStorage.setItem('al_ijtimaiah_organization_settings', JSON.stringify(settingsData));
    } catch {}

    return { organizationsCount: orgsData.length, settingsCount: settingsData.length };
  }

  public async getOrganizationSettingsAsync(organizationId: string): Promise<Array<{ id: string; setting_key: string; setting_value: any; updated_at?: string }>> {
    if (!isValidUuidString(organizationId)) return [];
    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { data, error } = await client
          .from('organization_settings')
          .select('*')
          .eq('organization_id', organizationId)
          .order('updated_at', { ascending: false });
        if (!error && Array.isArray(data)) return data;
      } catch {}
    }
    try {
      const raw = localStorage.getItem('al_ijtimaiah_organization_settings');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((s: any) => s.organization_id === organizationId) : [];
    } catch {
      return [];
    }
  }

  public async saveOrganizationSettingAsync(
    organizationId: string,
    settingKey: string,
    settingValue: Record<string, any>
  ): Promise<{ syncedToCloud: boolean }> {
    if (!isValidUuidString(organizationId)) return { syncedToCloud: false };
    const nowIso = new Date().toISOString();
    const client = getSupabaseClient();
    let settingId = makeUuid();
    let syncedToCloud = false;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { data: existing } = await client
          .from('organization_settings')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('setting_key', settingKey)
          .maybeSingle();
        if (existing?.id) settingId = existing.id;
        const { error } = await client.from('organization_settings').upsert({
          id: settingId,
          organization_id: organizationId,
          setting_key: settingKey,
          setting_value: settingValue,
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (!error) syncedToCloud = true;
      } catch {}
    }

    if (!syncedToCloud) {
      await offlineSync.queueOfflineAction('organization_settings', 'insert', {
        id: settingId,
        organization_id: organizationId,
        setting_key: settingKey,
        setting_value: settingValue,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
    return { syncedToCloud };
  }

  public async saveTenantAsync(
    tenantData: Partial<OrganizationTenant> & { name: string; slug: string }
  ): Promise<{ tenant: OrganizationTenant; syncedToCloud: boolean; error?: string }> {
    const isEdit = Boolean(tenantData.id && this.getTenants().some((t) => t.id === tenantData.id));
    const preparedInput = {
      ...tenantData,
      id: tenantData.id || makeUuid(),
    };
    const localSaved = this.saveTenant(preparedInput);

    // إذا كان السجل محلياً غير UUID (مثل org-central)، نبقيه محلياً بصراحة بدون فشل وهمي إلا إذا تم ترحيله
    if (!isValidUuidString(localSaved.id)) {
      return {
        tenant: localSaved,
        syncedToCloud: false,
        error: 'هذا السجل محلي غير مرتبط بمعرف UUID سحابي؛ يمكنك استخدام "ترحيل السجلات المحلية" لإنشاء نسخة سحابية معتمدة.',
      };
    }

    const dbPayload = toDbTenantPayload(localSaved);
    let syncedToCloud = false;
    let lastError = '';

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data, error } = await client
            .from('organizations_tenants')
            .upsert(dbPayload)
            .select()
            .maybeSingle();
          if (!error && data) {
            const cloudTenant = mapDbTenantRow(data);
            const updated = this.getTenants().map((t) => (t.id === localSaved.id ? cloudTenant : t));
            setStoredTenants(updated);
            await this.syncTenantToOrganizationsAndSettings(cloudTenant).catch(() => {});
            return { tenant: cloudTenant, syncedToCloud: true };
          }
          if (error) lastError = error.message;
        } catch (err: any) {
          lastError = err?.message || '';
        }
      }

      try {
        const headers = await buildApiHeaders();
        const url = isEdit
          ? `/api/content/organizations_tenants/${encodeURIComponent(localSaved.id)}`
          : '/api/content/organizations_tenants';
        const res = await fetch(url, {
          method: isEdit ? 'PUT' : 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(dbPayload),
        });
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          const cloudTenant = json?.data ? mapDbTenantRow(json.data) : { ...localSaved, sync_status: 'synced' as const };
          const updated = this.getTenants().map((t) => (t.id === localSaved.id ? cloudTenant : t));
          setStoredTenants(updated);
          await this.syncTenantToOrganizationsAndSettings(cloudTenant).catch(() => {});
          syncedToCloud = true;
          return { tenant: cloudTenant, syncedToCloud: true };
        }
        const jsonErr = await res.json().catch(() => ({}));
        lastError = jsonErr?.error || `HTTP ${res.status}`;
      } catch (err: any) {
        lastError = err?.message || lastError;
      }
    }

    if (!syncedToCloud) {
      await offlineSync.queueOfflineAction('organizations_tenants', isEdit ? 'update' : 'insert', dbPayload);
      const marked: OrganizationTenant = {
        ...localSaved,
        sync_status: 'pending_sync',
        sync_error: lastError || 'تم الحفظ محلياً في انتظار الاتصال أو صلاحية مدير النظام',
      };
      const updated = this.getTenants().map((t) => (t.id === localSaved.id ? marked : t));
      setStoredTenants(updated);
      return {
        tenant: marked,
        syncedToCloud: false,
        error: marked.sync_error,
      };
    }

    return { tenant: localSaved, syncedToCloud };
  }

  public async toggleTenantActiveAsync(
    id: string
  ): Promise<{ tenant: OrganizationTenant | null; syncedToCloud: boolean; error?: string }> {
    const existing = this.getTenants().find((t) => t.id === id);
    if (!existing) {
      return { tenant: null, syncedToCloud: false, error: 'المنظمة غير موجودة' };
    }
    return await this.saveTenantAsync({
      ...existing,
      is_active: !(existing.is_active !== false),
    });
  }

  public async deleteTenantAsync(
    id: string
  ): Promise<{ success: boolean; localDeleted: boolean; syncedToCloud: boolean; error?: string }> {
    if (id === 'org-central') {
      return {
        success: false,
        localDeleted: false,
        syncedToCloud: false,
        error: 'لا يمكن حذف المقر الرئيسي العام لمنصة الاجتماعية.',
      };
    }
    if (id === this.getActiveTenantId()) {
      return {
        success: false,
        localDeleted: false,
        syncedToCloud: false,
        error: 'لا يمكن حذف المنظمة النشطة حالياً؛ بدّل إلى منظمة أخرى أولاً.',
      };
    }

    const filtered = this.getTenants().filter((t) => t.id !== id);
    setStoredTenants(filtered);

    if (!isValidUuidString(id)) {
      return { success: true, localDeleted: true, syncedToCloud: false };
    }

    let syncedToCloud = false;
    let lastError = '';

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      const client = getSupabaseClient();
      if (client) {
        try {
          await client.from('organization_settings').delete().eq('organization_id', id);
          await client.from('organizations').delete().eq('id', id);
          const { error } = await client.from('organizations_tenants').delete().eq('id', id);
          if (!error) syncedToCloud = true;
          else lastError = error.message;
        } catch (err: any) {
          lastError = err?.message || '';
        }
      }

      if (!syncedToCloud) {
        try {
          const headers = await buildApiHeaders();
          const res = await fetch(`/api/content/organizations_tenants/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers,
            credentials: 'include',
          });
          if (res.ok) syncedToCloud = true;
          else {
            const errJson = await res.json().catch(() => ({}));
            lastError = errJson?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    }

    if (!syncedToCloud) {
      await offlineSync.queueOfflineAction('organizations_tenants', 'delete', { id });
      await offlineSync.queueOfflineAction('organizations', 'delete', { id });
    }

    return {
      success: true,
      localDeleted: true,
      syncedToCloud,
      ...(syncedToCloud ? {} : { error: lastError || 'تم الحذف محلياً وأُدرج في طابور المزامنة السحابية.' }),
    };
  }

  public async migrateLocalTenantsToCloudAsync(): Promise<{
    migratedCount: number;
    syncedCount: number;
    failedCount: number;
    errors: string[];
  }> {
    const currentTenants = this.getTenants();
    try {
      if (typeof localStorage !== 'undefined' && !localStorage.getItem(TENANTS_BACKUP_KEY)) {
        localStorage.setItem(
          TENANTS_BACKUP_KEY,
          JSON.stringify({ capturedAt: new Date().toISOString(), tenants: currentTenants })
        );
      }
    } catch {}

    let migratedCount = 0;
    let syncedCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const t of currentTenants) {
      // تخطي المقر التأسيسي الافتراضي إذا كان محلياً لتفادي كسر المعرفات المرجعية إلا إذا اختار الأدمن ربط منظماته المخصصة
      if (t.id === 'org-central') continue;
      if (t.sync_status === 'synced' && isValidUuidString(t.id)) continue;

      let targetTenant = t;
      if (!isValidUuidString(t.id)) {
        const newUuid = makeUuid();
        const oldActive = this.getActiveTenantId() === t.id;
        const nextList = this.getTenants().map((item) =>
          item.id === t.id ? { ...item, id: newUuid, sync_status: 'pending_sync' as const } : item
        );
        setStoredTenants(nextList);
        if (oldActive) this.setActiveTenantId(newUuid);
        targetTenant = { ...t, id: newUuid, sync_status: 'pending_sync' };
        migratedCount++;
      }

      const res = await this.saveTenantAsync(targetTenant);
      if (res.syncedToCloud) {
        syncedCount++;
      } else {
        failedCount++;
        if (res.error) errors.push(`${targetTenant.name}: ${res.error}`);
      }
    }

    return { migratedCount, syncedCount, failedCount, errors };
  }

  // ==============================================================================
  // صُنّاع الأثر ووسام الاجتماعية للأثر المجتمعي
  // ==============================================================================
  public getImpactMakers(): ImpactMakerItem[] {
    return getStoredImpactMakers();
  }

  public async fetchImpactMakersAsync(): Promise<ImpactMakerItem[]> {
    const localList = getStoredImpactMakers();
    const client = getSupabaseClient();
    let remoteRows: any[] | null = null;

    if (client && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await client
          .from('impact_makers')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          remoteRows = data;
        }
      } catch {}
    }

    if (!remoteRows && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch('/api/content/impact_makers', {
          headers: getAuthHeader(),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json?.data)) remoteRows = json.data;
        }
      } catch {}
    }

    if (Array.isArray(remoteRows)) {
      const pendingIds = new Set<string>();
      const pendingDeleteIds = new Set<string>();
      try {
        const queued = await localDb.sync_queue.where('table').equals('impact_makers').toArray();
        queued.forEach((entry) => {
          if (entry.syncStatus === 'synced') return;
          const targetId = String(entry.record_id || entry.data?.id || '');
          if (!targetId) return;
          if (entry.action === 'delete') pendingDeleteIds.add(targetId);
          else pendingIds.add(targetId);
        });
      } catch {}

      const mapped = normalizeImpactMakersList(remoteRows).filter(
        (row) => !pendingDeleteIds.has(row.id)
      );

      const filteredLocal = localList.filter((item) => !pendingDeleteIds.has(item.id));
      const merged = normalizeImpactMakersList(
        mergeByIdNonDestructive(filteredLocal, mapped, {
          protectedIds: pendingIds,
        })
      );
      setStoredImpactMakers(merged);
      return merged;
    }

    return localList;
  }

  private async persistImpactMakerToCloud(item: ImpactMakerItem): Promise<{ item: ImpactMakerItem; syncedToCloud: boolean; error?: string }> {
    const dbPayload = toDbImpactMakerPayload(item);
    const client = getSupabaseClient();
    let lastError = '';

    if (client && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await client
          .from('impact_makers')
          .upsert(dbPayload)
          .select()
          .maybeSingle();
        if (!error && data) {
          return { item: { ...item, ...mapDbImpactMakerRow(data) }, syncedToCloud: true };
        }
        if (error) lastError = error.message;
      } catch (e: any) {
        lastError = e?.message || '';
      }
    }

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch('/api/content/impact_makers', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader(),
          },
          credentials: 'include',
          body: JSON.stringify(dbPayload),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.data) {
            return { item: { ...item, ...mapDbImpactMakerRow(json.data) }, syncedToCloud: true };
          }
          return { item, syncedToCloud: true };
        }
        const jsonErr = await res.json().catch(() => ({}));
        lastError = jsonErr?.error || `HTTP ${res.status}`;
      } catch (e: any) {
        lastError = e?.message || lastError;
      }
    }

    await offlineSync.queueOfflineAction('impact_makers', 'insert', dbPayload);
    return {
      item,
      syncedToCloud: false,
      error: lastError || 'تم الحفظ محلياً في طابور المزامنة بانتظار الاتصال أو الصلاحية السحابية.',
    };
  }

  public saveImpactMaker(itemData: Partial<ImpactMakerItem> & { name: string; field: string }): ImpactMakerItem {
    const list = this.getImpactMakers();
    const idx = list.findIndex((m) => m.id === itemData.id);

    let saved: ImpactMakerItem;

    if (idx >= 0) {
      saved = { ...list[idx], ...itemData };
      list[idx] = saved;
    } else {
      saved = {
        id: itemData.id && UUID_REGEX.test(itemData.id) ? itemData.id : makeUuid(),
        name: itemData.name,
        entity_type: itemData.entity_type || 'initiative',
        field: itemData.field,
        impact_summary: itemData.impact_summary || '',
        achievements: itemData.achievements || [],
        beneficiaries_served: Number(itemData.beneficiaries_served) || 0,
        has_social_medal: itemData.has_social_medal ?? false,
        medal_award_date: itemData.medal_award_date,
        medal_citation: itemData.medal_citation,
        verification_status: itemData.verification_status || 'verified',
        year: itemData.year || new Date().getFullYear(),
      };
      list.unshift(saved);
    }

    setStoredImpactMakers(list);
    return saved;
  }

  public async saveImpactMakerAsync(
    itemData: Partial<ImpactMakerItem> & { name: string; field: string }
  ): Promise<ImpactMakerItem & { syncedToCloud?: boolean; syncError?: string }> {
    const localSaved = this.saveImpactMaker(itemData);
    const { item: cloudSaved, syncedToCloud, error } = await this.persistImpactMakerToCloud(localSaved);
    const list = this.getImpactMakers().map((m) => (m.id === localSaved.id ? cloudSaved : m));
    setStoredImpactMakers(list);
    return Object.assign(cloudSaved, { syncedToCloud, syncError: error });
  }

  public awardSocialMedal(id: string, citation: string): ImpactMakerItem | null {
    const list = this.getImpactMakers();
    const item = list.find((m) => m.id === id);
    if (item) {
      item.has_social_medal = true;
      item.medal_award_date = new Date().toISOString().split('T')[0];
      item.medal_citation = citation;
      if (!item.impact_summary) item.impact_summary = citation;
      setStoredImpactMakers(list);
      return item;
    }
    return null;
  }

  public async awardSocialMedalAsync(id: string, citation: string): Promise<(ImpactMakerItem & { syncedToCloud?: boolean; syncError?: string }) | null> {
    const item = this.awardSocialMedal(id, citation);
    if (!item) return null;
    const { item: synced, syncedToCloud, error } = await this.persistImpactMakerToCloud(item);
    const list = this.getImpactMakers().map((m) => (m.id === id ? synced : m));
    setStoredImpactMakers(list);
    return Object.assign(synced, { syncedToCloud, syncError: error });
  }

  public deleteImpactMaker(id: string): void {
    const filtered = this.getImpactMakers().filter((m) => m.id !== id);
    setStoredImpactMakers(filtered);
  }

  public async deleteImpactMakerAsync(id: string): Promise<{ success: boolean; localDeleted: boolean; syncedToCloud: boolean; error?: string }> {
    this.deleteImpactMaker(id);
    const client = getSupabaseClient();
    let deleted = false;
    let lastError = '';

    if (client && typeof navigator !== 'undefined' && navigator.onLine && UUID_REGEX.test(id)) {
      try {
        const { error } = await client.from('impact_makers').delete().eq('id', id);
        if (!error) deleted = true;
        else lastError = error.message;
      } catch (e: any) {
        lastError = e?.message || '';
      }
    }

    if (!deleted && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch(`/api/content/impact_makers/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: getAuthHeader(),
          credentials: 'include',
        });
        deleted = res.ok;
        if (!res.ok) {
          const jsonErr = await res.json().catch(() => ({}));
          lastError = jsonErr?.error || `HTTP ${res.status}`;
        }
      } catch (e: any) {
        lastError = e?.message || lastError;
      }
    }

    if (!deleted && UUID_REGEX.test(id)) {
      await offlineSync.queueOfflineAction('impact_makers', 'delete', { id });
    }

    return {
      success: deleted || !UUID_REGEX.test(id),
      localDeleted: true,
      syncedToCloud: deleted,
      ...(deleted ? {} : { error: lastError || 'تعذر تأكيد الحذف في قاعدة البيانات السحابية' }),
    };
  }
}

export const saasService = new SaasService();
