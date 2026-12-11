export type AllowedCurrency = 'YER' | 'SAR' | 'USD';
export type ConflictResolutionStatus = 'pending' | 'client_wins' | 'server_wins' | 'merged';

const ALLOWED_CURRENCIES: ReadonlySet<string> = new Set(['YER', 'SAR', 'USD']);
const ALLOWED_CONFLICT_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'client_wins',
  'server_wins',
  'merged',
]);

const ALLOWED_CAMPAIGN_TYPES: ReadonlySet<string> = new Set([
  'urgent',
  'seasonal',
  'permanent',
  'crowdfunding',
]);
const ALLOWED_CAMPAIGN_STATUSES: ReadonlySet<string> = new Set([
  'upcoming',
  'active',
  'completed',
  'paused',
]);

const ALLOWED_INITIATIVE_STAGES: ReadonlySet<string> = new Set([
  'idea',
  'study',
  'approved',
  'execution',
  'followup',
  'evaluation',
  'closed',
  'impact_measured',
]);

const ALLOWED_PROJECT_CATEGORIES: ReadonlySet<string> = new Set([
  'educational',
  'health',
  'relief',
  'developmental',
  'empowerment',
]);

const ALLOWED_ORDER_STATUSES: ReadonlySet<string> = new Set([
  'new',
  'confirmed',
  'in_preparation',
  'dispatched',
  'delivered',
  'cancelled',
]);

const ALLOWED_DONATION_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'verifying',
  'confirmed',
  'completed',
  'rejected',
  'failed',
  'refunded',
  'cancelled',
]);

const ALLOWED_SERVICE_REQUEST_TYPES: ReadonlySet<string> = new Set([
  'support',
  'social_case',
  'referral',
  'report',
  'mediation',
  'initiative_proposal',
  'cooperation',
  'partnership',
  'complaint',
  'suggestion',
  'grievance',
]);

const ALLOWED_SERVICE_REQUEST_STATUSES: ReadonlySet<string> = new Set([
  'new',
  'under_review',
  'assigned',
  'in_action',
  'resolved',
  'closed',
  'rejected',
]);

export function clampProductCurrency(value: unknown, fallback: AllowedCurrency = 'YER'): AllowedCurrency {
  if (typeof value === 'string') {
    const normalized = value.trim().toUpperCase();
    if (ALLOWED_CURRENCIES.has(normalized)) {
      return normalized as AllowedCurrency;
    }
  }
  return fallback;
}

export function normalizeConflictResolutionStatus(value: unknown): ConflictResolutionStatus {
  if (typeof value === 'string' && ALLOWED_CONFLICT_STATUSES.has(value)) {
    return value as ConflictResolutionStatus;
  }
  return 'pending';
}

export function toNonNegativeNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

export function clampPercentage(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function hasSoftDelete(record: { deleted_at?: unknown } | null | undefined): boolean {
  if (!record) return true;
  return record.deleted_at !== null && record.deleted_at !== undefined && String(record.deleted_at).trim() !== '';
}

export function purgeDeletedRecords<T extends { deleted_at?: unknown }>(records: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(records)) return [];
  return records.filter((item) => item != null && !hasSoftDelete(item));
}

function parseTimestampMs(value: unknown, isEndBoundary = false): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = isEndBoundary
      ? new Date(y, m - 1, d, 23, 59, 59, 999)
      : new Date(y, m - 1, d, 0, 0, 0, 0);
    const localMs = dt.getTime();
    return Number.isFinite(localMs) ? localMs : null;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export function isPublicNewsTickerItem(
  item: {
    is_active?: boolean | null;
    is_visible?: boolean | null;
    start_date?: string | null;
    end_date?: string | null;
    expires_at?: string | null;
  } | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!item) return false;
  if (item.is_active === false || item.is_visible === false) return false;
  const startMs = parseTimestampMs(item.start_date, false);
  if (startMs !== null && startMs > nowMs) return false;
  const expiresMs = parseTimestampMs(item.expires_at, true);
  if (expiresMs !== null && expiresMs <= nowMs) return false;
  const endMs = parseTimestampMs(item.end_date, true);
  if (endMs !== null && endMs < nowMs) return false;
  return true;
}

export function filterPublicNewsTicker<
  T extends {
    is_active?: boolean | null;
    is_visible?: boolean | null;
    start_date?: string | null;
    end_date?: string | null;
    expires_at?: string | null;
    priority?: number | null;
    created_at?: string | null;
    updated_at?: string | null;
  }
>(items: readonly T[] | null | undefined, nowMs: number = Date.now()): T[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => isPublicNewsTickerItem(item, nowMs))
    .sort((a, b) => {
      const aPub = parseTimestampMs(a.created_at) ?? parseTimestampMs(a.updated_at) ?? 0;
      const bPub = parseTimestampMs(b.created_at) ?? parseTimestampMs(b.updated_at) ?? 0;
      if (bPub !== aPub) return bPub - aPub;
      const aUpd = parseTimestampMs(a.updated_at) ?? 0;
      const bUpd = parseTimestampMs(b.updated_at) ?? 0;
      return bUpd - aUpd;
    });
}

export function filterPublicCampaigns<
  T extends { deleted_at?: unknown; is_visible?: boolean | null }
>(campaigns: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(campaigns)) return [];
  return campaigns.filter((c) => c != null && !hasSoftDelete(c) && c.is_visible !== false);
}

export function filterPublicInitiatives<
  T extends { deleted_at?: unknown; is_visible?: boolean | null }
>(initiatives: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(initiatives)) return [];
  return initiatives.filter((i) => i != null && !hasSoftDelete(i) && i.is_visible !== false);
}

export function filterPublicProjects<
  T extends { deleted_at?: unknown; is_visible?: boolean | null; status?: string | null }
>(projects: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(projects)) return [];
  return projects.filter(
    (p) => p != null && !hasSoftDelete(p) && p.is_visible !== false && p.status !== 'draft'
  );
}

export function filterPublicProductiveFamilies<
  T extends { deleted_at?: unknown; status?: string | null; is_active?: boolean | null }
>(families: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(families)) return [];
  return families.filter(
    (f) => f != null && !hasSoftDelete(f) && f.status !== 'suspended' && f.is_active !== false
  );
}

export function filterPublicProducts<
  T extends { deleted_at?: unknown; is_available?: boolean | null }
>(products: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(products)) return [];
  return products.filter((p) => p != null && !hasSoftDelete(p) && p.is_available !== false);
}

export function filterPublicPartners<
  T extends { deleted_at?: unknown; is_active?: boolean | null; is_visible?: boolean | null; sort_order?: number | null }
>(partners: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(partners)) return [];
  return partners
    .filter((p) => p != null && !hasSoftDelete(p) && p.is_active !== false && p.is_visible !== false)
    .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
}

export function sanitizeCampaignForSync(payload: Record<string, any>): Record<string, any> {
  const next = { ...payload };
  if (next.type !== undefined) {
    next.type = ALLOWED_CAMPAIGN_TYPES.has(String(next.type)) ? String(next.type) : 'seasonal';
  }
  if (next.status !== undefined) {
    next.status = ALLOWED_CAMPAIGN_STATUSES.has(String(next.status)) ? String(next.status) : 'active';
  }
  if (next.target_amount !== undefined) {
    next.target_amount = toNonNegativeNumber(next.target_amount, 0);
  }
  if (next.achieved_amount !== undefined) {
    next.achieved_amount = toNonNegativeNumber(next.achieved_amount, 0);
  }
  if (next.donor_count !== undefined) {
    next.donor_count = Math.floor(toNonNegativeNumber(next.donor_count, 0));
  }
  return next;
}

export function sanitizeInitiativeForSync(payload: Record<string, any>): Record<string, any> {
  const next = { ...payload };
  if (next.stage !== undefined) {
    next.stage = ALLOWED_INITIATIVE_STAGES.has(String(next.stage)) ? String(next.stage) : 'idea';
  }
  if (next.budget !== undefined && next.budget !== null) {
    next.budget = toNonNegativeNumber(next.budget, 0);
  }
  return next;
}

export function sanitizeProjectForSync(payload: Record<string, any>): Record<string, any> {
  const next = { ...payload };
  if (next.category !== undefined) {
    next.category = ALLOWED_PROJECT_CATEGORIES.has(String(next.category))
      ? String(next.category)
      : 'developmental';
  }
  if (next.budget !== undefined && next.budget !== null) {
    next.budget = toNonNegativeNumber(next.budget, 0);
  }
  if (next.completion_rate !== undefined) {
    next.completion_rate = clampPercentage(next.completion_rate, 0);
  }
  return next;
}

export function sanitizeOrderForSync(payload: Record<string, any>): Record<string, any> {
  const next = { ...payload };
  if (next.total_amount !== undefined) {
    next.total_amount = toNonNegativeNumber(next.total_amount, 0);
  }
  if (next.currency !== undefined) {
    next.currency = clampProductCurrency(next.currency, 'YER');
  }
  if (next.status !== undefined) {
    const raw = String(next.status).trim();
    if (raw === 'preparing') {
      next.status = 'in_preparation';
    } else if (raw === 'pending') {
      next.status = 'new';
    } else {
      next.status = ALLOWED_ORDER_STATUSES.has(raw) ? raw : 'new';
    }
  }
  return next;
}

export function sanitizeDonationForSync(payload: Record<string, any>): Record<string, any> {
  const next = { ...payload };
  if (next.amount !== undefined) {
    const amount = Number(next.amount);
    next.amount = Number.isFinite(amount) && amount > 0 ? amount : 1;
  }
  if (next.status !== undefined) {
    const raw = String(next.status).trim();
    next.status = ALLOWED_DONATION_STATUSES.has(raw) ? raw : 'pending';
  }
  if (next.currency !== undefined) {
    next.currency = clampProductCurrency(next.currency, 'YER');
  }
  return next;
}

export function sanitizeServiceRequestForSync(payload: Record<string, any>): Record<string, any> {
  const next = { ...payload };
  if (next.request_type !== undefined) {
    const raw = String(next.request_type).trim();
    next.request_type = ALLOWED_SERVICE_REQUEST_TYPES.has(raw) ? raw : 'support';
  }
  if (next.status !== undefined) {
    const raw = String(next.status).trim();
    next.status = ALLOWED_SERVICE_REQUEST_STATUSES.has(raw) ? raw : 'new';
  }
  if (next.satisfaction_rating !== undefined && next.satisfaction_rating !== null) {
    const rating = Math.round(Number(next.satisfaction_rating));
    next.satisfaction_rating = Number.isFinite(rating) ? Math.max(1, Math.min(5, rating)) : null;
  }
  return next;
}

export function resolveSafeImageUrl(url: unknown, fallback = ''): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed;
  }
  return fallback;
}
