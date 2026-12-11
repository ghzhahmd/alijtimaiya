/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * السجل المركزي الموحّد لجداول Supabase ومخازن العمل دون اتصال (Unified Schema & Store Registry)
 * يطابق البنية الفعلية لقاعدة بيانات Supabase PostgreSQL 17.11 بنسبة 100%
 * ويمنع أي تعارض في أسماء الجداول، المفاتيح الأساسية، أو الأعمدة عبر كافة وحدات المنصة.
 */

export const LEGACY_TABLE_ALIASES: Record<string, string> = {
  product_orders: 'orders',
  community_directory: 'community_entities',
  ai_knowledge_docs: 'knowledge_documents',
  system_reports: 'reports',
  smart_reports: 'reports',
  transparency_items: 'reports',
  notifications: 'system_notifications',
  al_ijtimaiah_impact_makers: 'impact_makers',
};

export const LEGACY_P2_STORE_ALIASES: Record<string, string> = {
  product_orders: 'orders',
  community_directory: 'community_entities',
  system_reports: 'reports',
  notifications: 'system_notifications',
  ai_knowledge_docs: 'knowledge_documents',
};

/**
 * الجداول الحقيقية في Supabase التي لا تستخدم UUID كمفتاح أساسي (id)
 */
export const NON_UUID_PK_TABLES = new Set<string>([
  'awareness_articles',
  'reconciliation_committees',
  'donation_notifications',
  'system_notifications',
  'role_permissions',
  'user_roles',
]);

/**
 * الجداول ذات المفتاح الأساسي المركب في Supabase (بدون عمود id مستقل)
 */
export const COMPOSITE_PK_TABLES: Record<string, string[]> = {
  user_roles: ['user_id', 'role_id'],
  role_permissions: ['role_id', 'permission_id'],
};

/**
 * الجداول الحقيقية في Supabase التي لا تحتوي على عمود updated_at في DDL الفعلي
 */
export const NO_UPDATED_AT_TABLES = new Set<string>([
  'audit_logs',
  'campaign_updates',
  'case_documents',
  'case_updates',
  'community_entities',
  'complaint_updates',
  'donation_notifications',
  'donation_receipts',
  'event_media',
  'event_registrations',
  'event_tasks',
  'field_forms',
  'field_submissions',
  'field_visits',
  'financial_reports',
  'impact_makers',
  'impact_reports',
  'initiative_metrics',
  'initiative_updates',
  'mediation_outcomes',
  'mediation_sessions',
  'offline_sync_conflicts',
  'order_items',
  'page_versions',
  'partnership_documents',
  'partnerships',
  'permissions',
  'proactive_alerts',
  'product_categories',
  'product_customer_photos',
  'product_likes',
  'product_wishlists',
  'project_categories',
  'project_documents',
  'project_metrics',
  'project_updates',
  'referrals',
  'report_templates',
  'request_updates',
  'role_permissions',
  'user_roles',
  'volunteer_applications',
  'volunteer_certificates',
  'volunteer_hours',
  'volunteer_points',
]);

/**
 * الجداول الحقيقية في Supabase التي لا تحتوي على عمود created_at في DDL الفعلي
 */
export const NO_CREATED_AT_TABLES = new Set<string>([
  'donation_receipts',
  'field_visits',
  'order_items',
  'role_permissions',
  'user_roles',
  'volunteer_certificates',
]);

/**
 * الجداول التي تدعم الحذف المرن (Soft Delete via deleted_at)
 */
export const SOFT_DELETE_TABLES = new Set<string>([
  'projects',
  'initiatives',
  'campaigns',
  'donations',
  'advertisements',
]);

/**
 * قائمة الجداول المركزية المسموح بمزامنتها عبر /api/content/:table كمسار آمن ومعتمد
 */
export const CANONICAL_SYNCABLE_TABLES = new Set<string>([
  'advertisements',
  'ai_audit_logs',
  'audit_logs',
  'awareness_articles',
  'campaign_updates',
  'campaigns',
  'case_documents',
  'case_updates',
  'categories',
  'community_entities',
  'complaint_updates',
  'complaints',
  'contact_messages',
  'donation_methods',
  'donation_notifications',
  'donation_receipts',
  'donations',
  'donors',
  'event_media',
  'event_registrations',
  'event_tasks',
  'events',
  'field_forms',
  'field_submissions',
  'field_tasks',
  'field_visits',
  'financial_reports',
  'impact_makers',
  'impact_reports',
  'initiative_metrics',
  'initiative_updates',
  'initiatives',
  'knowledge_documents',
  'media',
  'mediation_outcomes',
  'mediation_sessions',
  'menu_items',
  'menus',
  'news_ticker',
  'offline_sync_conflicts',
  'order_items',
  'orders',
  'organization_settings',
  'organizations',
  'organizations_tenants',
  'page_blocks',
  'page_sections',
  'page_versions',
  'pages',
  'partners',
  'partnership_documents',
  'partnerships',
  'permissions',
  'proactive_alerts',
  'product_categories',
  'product_customer_photos',
  'product_likes',
  'product_reviews',
  'product_wishlists',
  'productive_families',
  'products',
  'project_categories',
  'project_documents',
  'project_metrics',
  'project_updates',
  'projects',
  'reconciliation_committees',
  'recurring_donations',
  'referrals',
  'report_templates',
  'reports',
  'request_updates',
  'role_permissions',
  'roles',
  'service_requests',
  'site_settings',
  'social_cases',
  'system_notifications',
  'user_profiles',
  'user_roles',
  'volunteer_applications',
  'volunteer_certificates',
  'volunteer_hours',
  'volunteer_opportunities',
  'volunteer_points',
  'volunteer_profiles',
]);

/**
 * عروض وجداول القراءة العامة فقط في PostgreSQL (غير قابلة للكتابة المباشرة ولا تدخل في المزامنة الآلية)
 */
export const READ_ONLY_POSTGRES_VIEWS = new Set<string>([
  'public_donations_summary',
  'public_partners_showcase',
]);

/**
 * الجداول الأساسية الفعلية القابلة للاستعلام في مخطط public (PostgreSQL Nov 24)
 */
export const ALL_CANONICAL_POSTGRES_TABLES: string[] = [
  'advertisements',
  'ai_audit_logs',
  'ai_provider_settings',
  'audit_logs',
  'awareness_articles',
  'campaign_updates',
  'campaigns',
  'case_documents',
  'case_updates',
  'categories',
  'community_entities',
  'complaint_updates',
  'complaints',
  'contact_messages',
  'donation_methods',
  'donation_notifications',
  'donation_receipts',
  'donations',
  'donors',
  'event_media',
  'event_registrations',
  'event_tasks',
  'events',
  'field_forms',
  'field_submissions',
  'field_tasks',
  'field_visits',
  'financial_reports',
  'impact_makers',
  'impact_reports',
  'initiative_metrics',
  'initiative_updates',
  'initiatives',
  'knowledge_documents',
  'media',
  'mediation_outcomes',
  'mediation_sessions',
  'menu_items',
  'menus',
  'news_ticker',
  'offline_sync_conflicts',
  'order_items',
  'orders',
  'organization_settings',
  'organizations',
  'organizations_tenants',
  'page_blocks',
  'page_sections',
  'page_versions',
  'pages',
  'partners',
  'partnership_documents',
  'partnerships',
  'permissions',
  'proactive_alerts',
  'product_categories',
  'product_customer_photos',
  'product_likes',
  'product_reviews',
  'product_wishlists',
  'productive_families',
  'products',
  'project_categories',
  'project_documents',
  'project_metrics',
  'project_updates',
  'projects',
  'reconciliation_committees',
  'recurring_donations',
  'referrals',
  'report_templates',
  'reports',
  'request_updates',
  'role_permissions',
  'roles',
  'service_requests',
  'site_settings',
  'smart_reports',
  'social_cases',
  'system_notifications',
  'transparency_items',
  'user_profiles',
  'user_roles',
  'volunteer_applications',
  'volunteer_certificates',
  'volunteer_hours',
  'volunteer_opportunities',
  'volunteer_points',
  'volunteer_profiles',
];

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuidString(value?: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value.trim());
}

/**
 * تحويل اسم الجدول أو المخزن المحلي القديم إلى اسم الجدول المركزي الحقيقي في Supabase
 */
export function resolveCanonicalTable(tableOrStore: string): string {
  const clean = String(tableOrStore || '').trim();
  return LEGACY_TABLE_ALIASES[clean] || clean;
}

/**
 * تحويل اسم مخزن المرحلة الثانية المحلي القديم إلى الاسم المركزي الموحّد
 * مع الحفاظ على smart_reports و transparency_items كمجموعات واجهة مستقلة تُسقط على reports سحابياً
 */
export function resolveLocalStoreKey(storeName: string): string {
  const clean = String(storeName || '').trim();
  return LEGACY_P2_STORE_ALIASES[clean] || clean;
}

export function isUuidPkTable(table: string): boolean {
  const canonical = resolveCanonicalTable(table);
  return !NON_UUID_PK_TABLES.has(canonical);
}

export function isCompositePkTable(table: string): boolean {
  const canonical = resolveCanonicalTable(table);
  return Boolean(COMPOSITE_PK_TABLES[canonical]);
}

export function getPrimaryKeyColumns(table: string): string[] {
  const canonical = resolveCanonicalTable(table);
  if (COMPOSITE_PK_TABLES[canonical]) return COMPOSITE_PK_TABLES[canonical];
  if (canonical === 'site_settings') return ['key'];
  return ['id'];
}

export function getRecordPrimaryKeyValue(table: string, record: Record<string, any> | null | undefined): string {
  if (!record || typeof record !== 'object') return '';
  const cols = getPrimaryKeyColumns(table);
  if (cols.length > 1) {
    const parts = cols.map((c) => String(record[c] ?? '').trim());
    return parts.every(Boolean) ? parts.join('::') : String(record.id ?? '').trim();
  }
  const col = cols[0];
  return String(record[col] ?? record.id ?? '').trim();
}

export function hasUpdatedAtColumn(table: string): boolean {
  const canonical = resolveCanonicalTable(table);
  return !NO_UPDATED_AT_TABLES.has(canonical);
}

export function hasCreatedAtColumn(table: string): boolean {
  const canonical = resolveCanonicalTable(table);
  return !NO_CREATED_AT_TABLES.has(canonical);
}

export function hasSoftDeleteColumn(table: string): boolean {
  const canonical = resolveCanonicalTable(table);
  return SOFT_DELETE_TABLES.has(canonical);
}

// ==============================================================================
// السجل الوصفي التنفيذي للكيانات (Authoritative Runtime Entity Registry)
// ==============================================================================
export type StorageLayerTier =
  | 'memory_local_idb'
  | 'idb_primary_local_backup'
  | 'local_tenant_cloud'
  | 'read_only_view'
  | 'cloud_only';

export type SyncConflictStrategy =
  | 'server_wins'
  | 'client_wins'
  | 'manual_review'
  | 'last_write_wins';

export interface EntityDescriptor {
  logicalName: string;
  supabaseTable: string;
  storageLayer: StorageLayerTier;
  localStorageKeys: string[];
  indexedDbStore:
    | 'collections'
    | 'ads'
    | 'sync_queue'
    | 'conflicts'
    | 'offline_attachments'
    | 'recycle_bin'
    | 'auth_sessions'
    | 'audit_logs';
  indexedDbCollectionName?: string;
  primaryKey: string;
  primaryKeyColumns: string[];
  pkType: 'uuid' | 'text' | 'composite';
  hasCreatedAt: boolean;
  hasUpdatedAt: boolean;
  hasSoftDelete: boolean;
  isReadOnlyView: boolean;
  readOnlyColumns: string[];
  permissions: {
    publicRead: boolean;
    publicCreate: boolean;
    requiresAuthWrite: boolean;
    adminOnly: boolean;
  };
  changeDetection: 'updated_at' | 'created_at' | 'id_only' | 'key';
  conflictStrategy: SyncConflictStrategy;
  pullSyncEnabled: boolean;
  eventName?: string;
}

const PHASE1_CORE_COLLECTION_DESCRIPTORS: Record<
  string,
  { localKey: string; collectionName: string; eventName?: string; pullSyncEnabled?: boolean; adminOnly?: boolean }
> = {
  site_settings: {
    localKey: 'al_ijtimaiah_db_settings',
    collectionName: 'settings',
    eventName: 'al_ijtimaiah_settings_updated',
    pullSyncEnabled: true,
    adminOnly: false,
  },
  pages: {
    localKey: 'al_ijtimaiah_db_pages',
    collectionName: 'pages',
    eventName: 'al_ijtimaiah_pages_updated',
    pullSyncEnabled: true,
    adminOnly: false,
  },
  categories: {
    localKey: 'al_ijtimaiah_db_categories',
    collectionName: 'categories',
    eventName: 'al_ijtimaiah_categories_updated',
    pullSyncEnabled: true,
    adminOnly: false,
  },
  menus: {
    localKey: 'al_ijtimaiah_db_menus',
    collectionName: 'menus',
    eventName: 'al_ijtimaiah_menus_updated',
    pullSyncEnabled: true,
    adminOnly: false,
  },
  media: {
    localKey: 'al_ijtimaiah_db_media',
    collectionName: 'media',
    eventName: 'al_ijtimaiah_media_updated',
    pullSyncEnabled: true,
    adminOnly: false,
  },
  audit_logs: {
    localKey: 'al_ijtimaiah_db_audit_logs',
    collectionName: 'audit_logs',
    pullSyncEnabled: false,
    adminOnly: true,
  },
};

const PHASE2_PUBLIC_PULL_TABLES = new Set([
  'projects',
  'project_categories',
  'initiatives',
  'campaigns',
  'volunteer_opportunities',
  'partners',
  'productive_families',
  'products',
  'product_categories',
  'events',
  'event_media',
  'awareness_articles',
  'news_ticker',
  'community_entities',
  'impact_makers',
  'impact_reports',
  'reconciliation_committees',
  'donation_methods',
  'financial_reports',
  'reports',
  'transparency_items',
  'menu_items',
]);

const PHASE2_ADMIN_PULL_TABLES = new Set([
  'donations',
  'donation_receipts',
  'donors',
  'recurring_donations',
  'volunteer_applications',
  'volunteer_profiles',
  'orders',
  'social_cases',
  'service_requests',
  'complaints',
  'contact_messages',
  'field_tasks',
  'field_forms',
  'field_submissions',
  'field_visits',
  'event_tasks',
  'partnerships',
  'partnership_documents',
  'report_templates',
  'page_versions',
  'organizations',
  'organization_settings',
  'roles',
  'permissions',
  'role_permissions',
  'knowledge_documents',
  'proactive_alerts',
  'smart_reports',
]);

const ADMIN_RESTRICTED_TABLE_SET = new Set([
  'user_profiles',
  'roles',
  'permissions',
  'user_roles',
  'role_permissions',
  'audit_logs',
  'ai_audit_logs',
  'ai_provider_settings',
  'smart_reports',
  'system_reports',
  'system_notifications',
  'donation_notifications',
  'donors',
  'recurring_donations',
  'donation_receipts',
  'social_cases',
  'case_updates',
  'case_documents',
  'mediation_sessions',
  'mediation_outcomes',
  'referrals',
  'service_requests',
  'request_updates',
  'complaints',
  'complaint_updates',
  'contact_messages',
  'field_tasks',
  'field_forms',
  'field_submissions',
  'field_visits',
  'event_tasks',
  'partnerships',
  'partnership_documents',
  'report_templates',
  'volunteer_profiles',
  'page_versions',
  'proactive_alerts',
  'offline_sync_conflicts',
  'organizations',
  'organization_settings',
  'organizations_tenants',
  'orders',
  'order_items',
  'event_registrations',
]);

const PUBLIC_CREATE_TABLE_SET = new Set([
  'donations',
  'volunteer_applications',
  'service_requests',
  'orders',
  'contact_messages',
  'complaints',
  'event_registrations',
  'product_reviews',
  'product_customer_photos',
]);

function buildEntityDescriptor(logicalName: string): EntityDescriptor {
  const supabaseTable = resolveCanonicalTable(logicalName);
  const isView = READ_ONLY_POSTGRES_VIEWS.has(logicalName) || READ_ONLY_POSTGRES_VIEWS.has(supabaseTable);
  const hasUpd = !NO_UPDATED_AT_TABLES.has(supabaseTable);
  const hasCre = !NO_CREATED_AT_TABLES.has(supabaseTable);
  const hasSoft = SOFT_DELETE_TABLES.has(supabaseTable);
  const pkColumns = getPrimaryKeyColumns(supabaseTable);
  const isComposite = Boolean(COMPOSITE_PK_TABLES[supabaseTable]);
  const isUuid = !NON_UUID_PK_TABLES.has(supabaseTable);
  const pkType: EntityDescriptor['pkType'] = isComposite ? 'composite' : isUuid ? 'uuid' : 'text';

  if (logicalName === 'advertisements') {
    return {
      logicalName,
      supabaseTable,
      storageLayer: 'idb_primary_local_backup',
      localStorageKeys: ['al_ijtimaiah_ads'],
      indexedDbStore: 'ads',
      primaryKey: 'id',
      primaryKeyColumns: ['id'],
      pkType: 'uuid',
      hasCreatedAt: true,
      hasUpdatedAt: true,
      hasSoftDelete: true,
      isReadOnlyView: false,
      readOnlyColumns: ['created_at'],
      permissions: {
        publicRead: true,
        publicCreate: false,
        requiresAuthWrite: true,
        adminOnly: false,
      },
      changeDetection: 'updated_at',
      conflictStrategy: 'manual_review',
      pullSyncEnabled: true,
      eventName: 'al_ijtimaiah_ads_updated',
    };
  }

  if (logicalName === 'organizations_tenants') {
    return {
      logicalName,
      supabaseTable,
      storageLayer: 'local_tenant_cloud',
      localStorageKeys: ['al_ijtimaiah_tenants'],
      indexedDbStore: 'collections',
      indexedDbCollectionName: 'tenants',
      primaryKey: 'id',
      primaryKeyColumns: ['id'],
      pkType: 'uuid',
      hasCreatedAt: true,
      hasUpdatedAt: true,
      hasSoftDelete: false,
      isReadOnlyView: false,
      readOnlyColumns: ['created_at'],
      permissions: {
        publicRead: false,
        publicCreate: false,
        requiresAuthWrite: true,
        adminOnly: true,
      },
      changeDetection: 'updated_at',
      conflictStrategy: 'manual_review',
      pullSyncEnabled: true,
      eventName: 'al_ijtimaiah_tenants_updated',
    };
  }

  if (logicalName === 'offline_sync_conflicts') {
    return {
      logicalName,
      supabaseTable,
      storageLayer: 'idb_primary_local_backup',
      localStorageKeys: [],
      indexedDbStore: 'conflicts',
      primaryKey: 'id',
      primaryKeyColumns: ['id'],
      pkType: 'uuid',
      hasCreatedAt: true,
      hasUpdatedAt: false,
      hasSoftDelete: false,
      isReadOnlyView: false,
      readOnlyColumns: ['created_at'],
      permissions: {
        publicRead: false,
        publicCreate: false,
        requiresAuthWrite: true,
        adminOnly: true,
      },
      changeDetection: 'created_at',
      conflictStrategy: 'server_wins',
      pullSyncEnabled: false,
    };
  }

  const phase1Meta = PHASE1_CORE_COLLECTION_DESCRIPTORS[logicalName];
  if (phase1Meta) {
    return {
      logicalName,
      supabaseTable,
      storageLayer: 'memory_local_idb',
      localStorageKeys: [phase1Meta.localKey],
      indexedDbStore: 'collections',
      indexedDbCollectionName: phase1Meta.collectionName,
      primaryKey: logicalName === 'site_settings' ? 'key' : 'id',
      primaryKeyColumns: pkColumns,
      pkType,
      hasCreatedAt: hasCre,
      hasUpdatedAt: hasUpd,
      hasSoftDelete: hasSoft,
      isReadOnlyView: false,
      readOnlyColumns: ['created_at'],
      permissions: {
        publicRead: !phase1Meta.adminOnly,
        publicCreate: false,
        requiresAuthWrite: true,
        adminOnly: Boolean(phase1Meta.adminOnly),
      },
      changeDetection: logicalName === 'site_settings' ? 'key' : hasUpd ? 'updated_at' : 'created_at',
      conflictStrategy: 'manual_review',
      pullSyncEnabled: Boolean(phase1Meta.pullSyncEnabled),
      eventName: phase1Meta.eventName,
    };
  }

  const localStoreKey = resolveLocalStoreKey(logicalName);
  const aliasKeys = Object.entries(LEGACY_TABLE_ALIASES)
    .filter(([, target]) => target === supabaseTable && resolveLocalStoreKey(target) !== logicalName)
    .map(([alias]) => `al_ijtimaiah_p2_${alias}`);
  if (logicalName === 'impact_makers') aliasKeys.push('al_ijtimaiah_impact_makers');

  const isPublicPull = PHASE2_PUBLIC_PULL_TABLES.has(logicalName);
  const isAdminPull = PHASE2_ADMIN_PULL_TABLES.has(logicalName);
  const isAdminOnly = ADMIN_RESTRICTED_TABLE_SET.has(logicalName) || ADMIN_RESTRICTED_TABLE_SET.has(supabaseTable);

  return {
    logicalName,
    supabaseTable,
    storageLayer: isView ? 'read_only_view' : 'memory_local_idb',
    localStorageKeys: isView ? [] : [`al_ijtimaiah_p2_${localStoreKey}`, ...aliasKeys],
    indexedDbStore: 'collections',
    indexedDbCollectionName: isView ? undefined : `p2_${localStoreKey}`,
    primaryKey: pkColumns[0],
    primaryKeyColumns: pkColumns,
    pkType,
    hasCreatedAt: hasCre,
    hasUpdatedAt: hasUpd,
    hasSoftDelete: hasSoft,
    isReadOnlyView: isView,
    readOnlyColumns: hasCre ? ['created_at'] : [],
    permissions: {
      publicRead: !isAdminOnly,
      publicCreate: PUBLIC_CREATE_TABLE_SET.has(logicalName) || PUBLIC_CREATE_TABLE_SET.has(supabaseTable),
      requiresAuthWrite: !isView,
      adminOnly: isAdminOnly,
    },
    changeDetection: hasUpd ? 'updated_at' : hasCre ? 'created_at' : 'id_only',
    conflictStrategy: isView ? 'server_wins' : 'manual_review',
    pullSyncEnabled: !isView && (isPublicPull || isAdminPull),
    eventName: isView ? undefined : 'al_ijtimaiah_p2_updated',
  };
}

export const ENTITY_REGISTRY: Record<string, EntityDescriptor> = (() => {
  const registry: Record<string, EntityDescriptor> = {};
  const names = new Set<string>([
    ...ALL_CANONICAL_POSTGRES_TABLES,
    ...Array.from(READ_ONLY_POSTGRES_VIEWS),
    'smart_reports',
    'transparency_items',
    'system_notifications',
  ]);
  for (const name of names) {
    registry[name] = buildEntityDescriptor(name);
  }
  return registry;
})();

export function getEntityDescriptor(name: string): EntityDescriptor | null {
  const raw = String(name || '').trim();
  if (!raw) return null;
  if (ENTITY_REGISTRY[raw]) return ENTITY_REGISTRY[raw];
  const localResolved = resolveLocalStoreKey(raw);
  if (ENTITY_REGISTRY[localResolved]) return ENTITY_REGISTRY[localResolved];
  const canonical = resolveCanonicalTable(raw);
  return ENTITY_REGISTRY[canonical] || null;
}

export function getDescriptorByStorageKey(storageKey: string): EntityDescriptor | null {
  const clean = String(storageKey || '').trim();
  if (!clean) return null;
  for (const descriptor of Object.values(ENTITY_REGISTRY)) {
    if (
      descriptor.localStorageKeys.includes(clean) ||
      descriptor.indexedDbCollectionName === clean
    ) {
      return descriptor;
    }
  }
  if (clean.startsWith('al_ijtimaiah_p2_')) {
    return getEntityDescriptor(clean.slice('al_ijtimaiah_p2_'.length));
  }
  if (clean.startsWith('al_ijtimaiah_db_')) {
    return getEntityDescriptor(clean.slice('al_ijtimaiah_db_'.length));
  }
  return null;
}

export function getPullSyncDescriptors(): EntityDescriptor[] {
  return Object.values(ENTITY_REGISTRY).filter((d) => d.pullSyncEnabled && !d.isReadOnlyView);
}

function parseTimestampMs(rec: any): number {
  if (!rec || typeof rec !== 'object') return 0;
  const candidate = rec.updated_at || rec.resolved_at || rec.verified_at || rec.created_at;
  if (!candidate) return 0;
  const parsed = Date.parse(String(candidate));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * دمج السجلات دون فقدان البيانات مع مقارنة الطوابع الزمنية عند التحويل من المفاتيح القديمة إلى المفاتيح المركزية
 */
export function mergeByIdNonDestructive<T extends Record<string, any>>(
  primary: T[],
  legacy: T[],
  options?: { protectedIds?: Set<string> }
): T[] {
  const map = new Map<string, T>();
  const protectedIds = options?.protectedIds;

  for (const item of primary || []) {
    if (item && typeof item === 'object' && item.id) {
      map.set(String(item.id), item);
    }
  }

  for (const leg of legacy || []) {
    if (!leg || typeof leg !== 'object' || !leg.id) continue;
    const id = String(leg.id);
    const existing = map.get(id);
    if (!existing) {
      map.set(id, leg);
      continue;
    }
    if (protectedIds?.has(id)) {
      continue;
    }
    const existingTs = parseTimestampMs(existing);
    const legacyTs = parseTimestampMs(leg);
    if (legacyTs > existingTs && existingTs > 0) {
      map.set(id, { ...existing, ...leg });
    }
  }

  return Array.from(map.values());
}

export interface LegacyStoreMigrationDetail {
  legacyKey: string;
  targetKey: string;
  legacyCountBefore: number;
  targetCountBefore: number;
  targetCountAfter: number;
  addedCount: number;
  conflictCount: number;
}

export interface LegacyMigrationReport {
  migratedAt: string;
  backupKey: string | null;
  totalLegacyRecords: number;
  totalTargetBefore: number;
  totalTargetAfter: number;
  totalAdded: number;
  totalConflicts: number;
  details: LegacyStoreMigrationDetail[];
}

const MIGRATION_ROLLBACK_KEY = 'al_ijtimaiah_migration_rollback_v2';

/**
 * ترحيل غير إتلافي للبيانات المحلية القديمة في localStorage إلى المفاتيح الموحدة
 * مع أخذ نسخة احتياطية مسبقة، وحفظ المفاتيح القديمة كما هي، وعدم طمس العناصر الأحدث أو المعلقة
 */
export function migrateLegacyLocalStoresNonDestructive(options?: {
  pendingRecordIdsByStore?: Map<string, Set<string>>;
  forceBackupRefresh?: boolean;
}): LegacyMigrationReport {
  const report: LegacyMigrationReport = {
    migratedAt: new Date().toISOString(),
    backupKey: null,
    totalLegacyRecords: 0,
    totalTargetBefore: 0,
    totalTargetAfter: 0,
    totalAdded: 0,
    totalConflicts: 0,
    details: [],
  };

  if (typeof window === 'undefined' || !window.localStorage) return report;

  const P2_PREFIX = 'al_ijtimaiah_p2_';
  const legacyMappings: Array<{ legacyKey: string; targetKey: string; storeName: string }> = [
    { legacyKey: `${P2_PREFIX}product_orders`, targetKey: `${P2_PREFIX}orders`, storeName: 'orders' },
    { legacyKey: `${P2_PREFIX}community_directory`, targetKey: `${P2_PREFIX}community_entities`, storeName: 'community_entities' },
    { legacyKey: `${P2_PREFIX}system_reports`, targetKey: `${P2_PREFIX}reports`, storeName: 'reports' },
    { legacyKey: `${P2_PREFIX}notifications`, targetKey: `${P2_PREFIX}system_notifications`, storeName: 'system_notifications' },
    { legacyKey: `${P2_PREFIX}ai_knowledge_docs`, targetKey: `${P2_PREFIX}knowledge_documents`, storeName: 'knowledge_documents' },
    { legacyKey: 'al_ijtimaiah_impact_makers', targetKey: `${P2_PREFIX}impact_makers`, storeName: 'impact_makers' },
  ];

  // إنشاء نسخة احتياطية واحدة غير إتلافية قبل التعديل (Snapshot for Rollback)
  try {
    const existingBackup = window.localStorage.getItem(MIGRATION_ROLLBACK_KEY);
    if (!existingBackup || options?.forceBackupRefresh) {
      const snapshot: Record<string, any> = {};
      let hasAnyData = false;
      for (const { legacyKey, targetKey } of legacyMappings) {
        const lRaw = window.localStorage.getItem(legacyKey);
        const tRaw = window.localStorage.getItem(targetKey);
        if (lRaw !== null) {
          snapshot[legacyKey] = lRaw;
          hasAnyData = true;
        }
        if (tRaw !== null) {
          snapshot[targetKey] = tRaw;
          hasAnyData = true;
        }
      }
      if (hasAnyData) {
        window.localStorage.setItem(
          MIGRATION_ROLLBACK_KEY,
          JSON.stringify({ capturedAt: report.migratedAt, stores: snapshot })
        );
        report.backupKey = MIGRATION_ROLLBACK_KEY;
      }
    } else {
      report.backupKey = MIGRATION_ROLLBACK_KEY;
    }
  } catch {
    // Ignore storage quota errors cleanly
  }

  for (const { legacyKey, targetKey, storeName } of legacyMappings) {
    try {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const legacyParsed = JSON.parse(legacyRaw);
      if (!Array.isArray(legacyParsed)) continue;

      const targetRaw = window.localStorage.getItem(targetKey);
      let targetParsed: any[] = [];
      if (targetRaw) {
        const parsed = JSON.parse(targetRaw);
        if (Array.isArray(parsed)) targetParsed = parsed;
      }

      const targetById = new Map<string, any>(
        targetParsed.filter((x) => x && typeof x === 'object' && x.id).map((x) => [String(x.id), x])
      );
      let conflictCount = 0;
      for (const leg of legacyParsed) {
        if (!leg || typeof leg !== 'object' || !leg.id) continue;
        const existing = targetById.get(String(leg.id));
        if (existing && JSON.stringify(existing) !== JSON.stringify(leg)) {
          const tTs = parseTimestampMs(existing);
          const lTs = parseTimestampMs(leg);
          if (tTs === 0 && lTs === 0) {
            conflictCount++;
          }
        }
      }

      const protectedIds = options?.pendingRecordIdsByStore?.get(storeName);
      const merged = mergeByIdNonDestructive(targetParsed, legacyParsed, { protectedIds });
      if (merged.length > 0 && JSON.stringify(merged) !== JSON.stringify(targetParsed)) {
        window.localStorage.setItem(targetKey, JSON.stringify(merged));
      }

      const addedCount = Math.max(0, merged.length - targetParsed.length);
      report.totalLegacyRecords += legacyParsed.length;
      report.totalTargetBefore += targetParsed.length;
      report.totalTargetAfter += merged.length;
      report.totalAdded += addedCount;
      report.totalConflicts += conflictCount;
      report.details.push({
        legacyKey,
        targetKey,
        legacyCountBefore: legacyParsed.length,
        targetCountBefore: targetParsed.length,
        targetCountAfter: merged.length,
        addedCount,
        conflictCount,
      });
    } catch {
      // Ignore storage parsing errors safely
    }
  }

  return report;
}

/**
 * تحويل كائن التقرير الذكي إلى سجل متوافق 100% مع جدول reports الفعلي في Supabase
 * schema: id, title, category, period, author_name, status ('draft'|'review'|'published'), content, data_snapshot, created_at, updated_at
 */
export function smartReportToDbReportRow(rec: Record<string, any>, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {};
  if (isValidUuidString(rec.id)) out.id = rec.id;

  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }
  out.updated_at = timestamp;

  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'تقرير مؤسسي ذكي').trim().slice(0, 255) || 'تقرير مؤسسي ذكي';
  }
  if (!isPartialUpdate || rec.reportType !== undefined || rec.report_type !== undefined || rec.category !== undefined) {
    const rt = String(rec.reportType ?? rec.report_type ?? rec.category ?? 'smart_report').trim();
    out.category = (rt.startsWith('smart_report:') ? rt : `smart_report:${rt}`).slice(0, 100);
  }
  if (!isPartialUpdate || rec.period !== undefined) {
    out.period = String(rec.period || 'الربع السنوي الحالي').trim().slice(0, 120);
  }
  if (!isPartialUpdate || rec.generated_by !== undefined || rec.author_name !== undefined || rec.approvedBy !== undefined) {
    out.author_name = String(rec.generated_by || rec.author_name || rec.approvedBy || 'إدارة المنصة').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'draft');
    if (rawSt === 'under_review' || rawSt === 'reviewed' || rawSt === 'review') {
      out.status = 'review';
    } else if (rawSt === 'published' || rawSt === 'exported' || rawSt === 'approved') {
      out.status = 'published';
    } else {
      out.status = 'draft';
    }
  }
  if (!isPartialUpdate || rec.contentMarkdown !== undefined || rec.content_draft !== undefined || rec.content !== undefined) {
    out.content = String(rec.contentMarkdown ?? rec.content_draft ?? rec.content ?? '');
  }

  const shouldBuildSnapshot =
    !isPartialUpdate ||
    rec.statsSnapshot !== undefined ||
    rec.stats_snapshot !== undefined ||
    rec.scope !== undefined ||
    rec.reportType !== undefined ||
    rec.report_type !== undefined ||
    rec.approvedBy !== undefined ||
    rec.certifiedAt !== undefined ||
    rec.status !== undefined;

  if (shouldBuildSnapshot) {
    const existingSnap = typeof rec.data_snapshot === 'object' && rec.data_snapshot ? rec.data_snapshot : {};
    out.data_snapshot = {
      ...existingSnap,
      __kind: 'smart_report',
      reportType: rec.reportType ?? rec.report_type ?? existingSnap.reportType ?? 'تقرير الأداء المؤسسي',
      scope: rec.scope ?? existingSnap.scope ?? 'كامل المنصة',
      originalStatus: rec.status ?? existingSnap.originalStatus ?? 'draft',
      approvedBy: rec.approvedBy ?? rec.approved_by ?? existingSnap.approvedBy,
      certifiedAt: rec.certifiedAt ?? rec.approved_at ?? existingSnap.certifiedAt,
      stats: rec.statsSnapshot ?? rec.stats_snapshot ?? existingSnap.stats ?? {},
    };
  }

  return out;
}

export function dbReportRowToSmartReport(row: Record<string, any>): Record<string, any> {
  const snap = (row?.data_snapshot && typeof row.data_snapshot === 'object') ? row.data_snapshot : {};
  const rawCat = String(row?.category || '');
  const inferredReportType =
    snap.reportType ||
    (rawCat.startsWith('smart_report:') ? rawCat.slice('smart_report:'.length) : rawCat) ||
    'تقرير الأداء المؤسسي';

  let uiStatus: string = snap.originalStatus || row?.status || 'draft';
  if (row?.status === 'review' && !snap.originalStatus) uiStatus = 'under_review';
  if (row?.status === 'published' && snap.originalStatus === 'approved') uiStatus = 'approved';

  return {
    id: row.id,
    title: row.title || 'تقرير مؤسسي ذكي',
    reportType: inferredReportType,
    report_type: inferredReportType,
    scope: snap.scope || 'كامل المنصة',
    period: row.period || 'الفترة الحالية',
    status: uiStatus,
    contentMarkdown: row.content || '',
    content_draft: row.content || '',
    statsSnapshot: snap.stats || snap.statsSnapshot || {},
    generated_by: row.author_name || 'إدارة المنصة',
    approvedBy: snap.approvedBy,
    certifiedAt: snap.certifiedAt,
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

/**
 * تحويل عنصر بوابة الشفافية والحوكمة إلى سجل متوافق 100% مع جدول reports الفعلي في Supabase
 */
export function transparencyItemToDbReportRow(rec: Record<string, any>, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {};
  if (isValidUuidString(rec.id)) out.id = rec.id;
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }
  out.updated_at = timestamp;

  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'وثيقة شفافية وحوكمة').trim().slice(0, 255) || 'وثيقة شفافية وحوكمة';
  }
  const itemType = String(rec.type || 'financial_report').trim();
  if (!isPartialUpdate || rec.type !== undefined) {
    out.category = `transparency:${itemType}`.slice(0, 100);
  }
  if (!isPartialUpdate || rec.period !== undefined || rec.year !== undefined) {
    out.period = String(rec.period || rec.year || new Date().getFullYear()).trim().slice(0, 120);
  }
  if (!isPartialUpdate || rec.verified_by !== undefined || rec.author_name !== undefined) {
    out.author_name = String(rec.verified_by || rec.author_name || 'لجنة الحوكمة والتدقيق').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.is_public !== undefined || rec.status !== undefined) {
    out.status = rec.is_public === false ? 'draft' : 'published';
  }
  if (!isPartialUpdate || rec.summary !== undefined || rec.content !== undefined) {
    out.content = String(rec.summary ?? rec.content ?? '');
  }

  const existingSnap = typeof rec.data_snapshot === 'object' && rec.data_snapshot ? rec.data_snapshot : {};
  out.data_snapshot = {
    ...existingSnap,
    __kind: 'transparency_item',
    type: itemType,
    year: Number(rec.year ?? rec.fiscal_year ?? new Date().getFullYear()) || new Date().getFullYear(),
    period: rec.period || existingSnap.period || 'سنوي',
    file_url: rec.file_url ?? existingSnap.file_url ?? '',
    file_size: rec.file_size ?? rec.file_size_label ?? existingSnap.file_size ?? 'PDF',
    verified_by: rec.verified_by ?? existingSnap.verified_by ?? '',
    is_public: rec.is_public !== false,
  };

  return out;
}

export function dbReportRowToTransparencyItem(row: Record<string, any>): Record<string, any> {
  const snap = (row?.data_snapshot && typeof row.data_snapshot === 'object') ? row.data_snapshot : {};
  const rawCat = String(row?.category || '');
  const itemType =
    snap.type ||
    (rawCat.startsWith('transparency:') ? rawCat.slice('transparency:'.length) : 'financial_report');

  return {
    id: row.id,
    title: row.title || 'وثيقة شفافية',
    type: itemType,
    year: Number(snap.year) || new Date(row.created_at || Date.now()).getFullYear(),
    period: snap.period || row.period || 'سنوي',
    summary: row.content || '',
    file_url: snap.file_url || undefined,
    file_size: snap.file_size || 'PDF',
    verified_by: snap.verified_by || row.author_name || '',
    is_public: snap.is_public !== undefined ? snap.is_public !== false : row.status === 'published',
    created_at: row.created_at,
  };
}
