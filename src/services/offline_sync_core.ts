/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * نواة منطق المزامنة وكشف التعارضات والمطابقة النقية (Pure Offline Sync & Conflict Core)
 * وحدة نقية خالية من DOM وIndexedDB لتسهيل التحقق الرياضي واختبارات الوحدة (node:test).
 */

import {
  getPrimaryKeyColumns,
  getRecordPrimaryKeyValue,
  hasUpdatedAtColumn,
  isCompositePkTable,
  isUuidPkTable,
  isValidUuidString,
  resolveCanonicalTable,
} from './schema_registry.js';

export interface ConflictDetectionInput {
  table: string;
  action: 'insert' | 'update' | 'delete';
  localData: Record<string, any>;
  remoteRecord: Record<string, any> | null | undefined;
  baseUpdatedAt?: string | null;
  baseHash?: string | null;
  itemTimestamp?: number;
}

export interface ConflictDetectionResult {
  hasConflict: boolean;
  conflictType?: 'remote_deleted' | 'version_mismatch';
  reason?: string;
  remoteTimestamp?: string;
  remoteHash?: string;
  localHash?: string;
  changedFields?: string[];
}

export interface RemoteReconciliationInput<T extends Record<string, any> = Record<string, any>> {
  table: string;
  localRows: T[];
  remoteRows: T[];
  protectedIds?: Set<string>;
  pendingDeleteIds?: Set<string>;
  softDeletedIds?: Set<string>;
  isPartialPull?: boolean;
  pullFailed?: boolean;
}

export interface RemoteReconciliationResult<T extends Record<string, any> = Record<string, any>> {
  merged: T[];
  addedCount: number;
  updatedCount: number;
  removedCount: number;
  protectedSkippedCount: number;
}

export interface WatermarkAdvanceCheck {
  pendingQueueCount: number;
  failedQueueCount: number;
  needsReviewCount: number;
  unresolvedConflictsCount: number;
  failedAttachmentsCount?: number;
  pendingAttachmentsCount?: number;
  hadPullErrors?: boolean;
}

const TRANSIENT_HASH_FIELDS = new Set([
  'updated_at',
  'created_at',
  'deleted_at',
  'sync_status',
  'sync_error',
  'lastAttemptAt',
  'lastSyncedAt',
  'clientTimestamp',
  'retryCount',
  '_offlineQueued',
  '_isLocal',
  // عدادات التفاعل والمشاهدات التلقائية لا تمثل تعديلاً تحريرياً ولا يجوز أن تثير تعارض مزامنة
  'views_count',
  'view_count',
  'impressions',
  'clicks',
  'shares_count',
  'likes_count',
]);

function stableNormalize(val: any): any {
  if (val === undefined) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' ? null : val;
  }
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(stableNormalize);
  const out: Record<string, any> = {};
  for (const key of Object.keys(val).sort()) {
    if (TRANSIENT_HASH_FIELDS.has(key)) continue;
    const normalizedVal = stableNormalize(val[key]);
    if (normalizedVal !== undefined && normalizedVal !== null) {
      out[key] = normalizedVal;
    }
  }
  return out;
}

/**
 * تطبيع الحقول النصية الفارغة ("" أو مسافات فقط) إلى null على مستوى السجل لتوحيد المقارنة والمزامنة
 */
export function normalizeEmptyStringsToNull<T extends Record<string, any>>(record: T): T {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return record;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === 'string' && v.trim() === '') {
      out[k] = null;
    } else if (v === undefined) {
      out[k] = null;
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = normalizeEmptyStringsToNull(v);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

/**
 * بصمة حتمية لمحتوى السجل (تتجاهل الطوابع الزمنية وحقول الحالة المحلية وعدادات المشاهدة وتوحد "" مع null)
 * تُستخدم لكشف التعديلات المتزامنة خصوصاً في الجداول التي لا تحتوي على updated_at.
 */
export function computeRecordContentHash(record: Record<string, any> | null | undefined): string {
  if (!record || typeof record !== 'object') return 'empty';
  const serialized = JSON.stringify(stableNormalize(record));
  // FNV-1a 64-bit split across two 32-bit hashes for strong deterministic fingerprinting
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < serialized.length; i++) {
    const ch = serialized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
}

export function diffRecordFields(
  a: Record<string, any> | null | undefined,
  b: Record<string, any> | null | undefined
): string[] {
  const objA = a && typeof a === 'object' ? a : {};
  const objB = b && typeof b === 'object' ? b : {};
  const keys = new Set([...Object.keys(objA), ...Object.keys(objB)]);
  const changed: string[] = [];
  for (const key of keys) {
    if (TRANSIENT_HASH_FIELDS.has(key)) continue;
    const sA = JSON.stringify(stableNormalize(objA[key]));
    const sB = JSON.stringify(stableNormalize(objB[key]));
    if (sA !== sB) changed.push(key);
  }
  return changed;
}

/**
 * التحقق مما إذا كان التعارض المسجل وهمياً (ناتجاً عن "" مقابل null أو تغير views_count / updated_at فقط)
 */
export function isFalsePositiveConflict(conflict: {
  localVersion?: Record<string, any> | null;
  remoteVersion?: Record<string, any> | null;
}): boolean {
  const localObj = conflict?.localVersion;
  const remoteObj = conflict?.remoteVersion;
  if (!localObj || typeof localObj !== 'object') return false;
  if (!remoteObj || typeof remoteObj !== 'object') return false;
  if (remoteObj.deleted === true || remoteObj.deleted_at) return false;
  return diffRecordFields(localObj, remoteObj).length === 0;
}

/**
 * كشف التعارضات بين جهازين عند محاولة مزامنة تحديث محلي مع النسخة الموجودة حالياً على الخادم
 */
export function detectTwoDeviceConflict(input: ConflictDetectionInput): ConflictDetectionResult {
  const { table, action, localData, remoteRecord, baseUpdatedAt, baseHash, itemTimestamp } = input;
  if (action !== 'update') {
    return { hasConflict: false };
  }

  const canonical = resolveCanonicalTable(table);
  const localHash = computeRecordContentHash(localData);

  if (remoteRecord && remoteRecord.deleted_at) {
    return {
      hasConflict: true,
      conflictType: 'remote_deleted',
      reason: 'تم حذف هذا السجل على الخادم من جهاز آخر بينما توجد تعديلات محلية عليه.',
      remoteTimestamp: String(remoteRecord.deleted_at || remoteRecord.updated_at || new Date().toISOString()),
      remoteHash: computeRecordContentHash(remoteRecord),
      localHash,
      changedFields: ['deleted_at'],
    };
  }

  if (!remoteRecord) {
    // السجل محذوف نهائياً من الخادم قبل مزامنة التعديل المحلي
    return {
      hasConflict: true,
      conflictType: 'remote_deleted',
      reason: 'السجل غير موجود على الخادم (ربما تم حذفه نهائياً من جهاز آخر).',
      remoteTimestamp: new Date().toISOString(),
      localHash,
      changedFields: ['id'],
    };
  }

  const remoteHash = computeRecordContentHash(remoteRecord);
  const changedFields = diffRecordFields(localData, remoteRecord);
  if (remoteHash === localHash || changedFields.length === 0) {
    // النسختان متطابقتان تحريرياً (بعد تطبيع "" -> null واستثناء عدادات المشاهدة) -> لا يوجد تعارض
    return { hasConflict: false, remoteHash, localHash };
  }

  // 1. فحص الجداول التي تحتوي على updated_at عبر مقارنة baseUpdatedAt أو clientTimestamp
  if (hasUpdatedAtColumn(canonical) && remoteRecord.updated_at) {
    const remoteMs = Date.parse(String(remoteRecord.updated_at));
    const baseMs = baseUpdatedAt ? Date.parse(String(baseUpdatedAt)) : 0;

    if (Number.isFinite(remoteMs) && remoteMs > 0) {
      if (Number.isFinite(baseMs) && baseMs > 0) {
        if (remoteMs > baseMs) {
          return {
            hasConflict: true,
            conflictType: 'version_mismatch',
            reason: 'تعديل سحابي أحدث من النسخة المرجعية التي بدأ منها التعديل المحلي.',
            remoteTimestamp: String(remoteRecord.updated_at),
            remoteHash,
            localHash,
            changedFields,
          };
        }
      } else if (itemTimestamp && remoteMs > itemTimestamp) {
        return {
          hasConflict: true,
          conflictType: 'version_mismatch',
          reason: 'تعديل سحابي أحدث من توقيت العملية المحلية.',
          remoteTimestamp: String(remoteRecord.updated_at),
          remoteHash,
          localHash,
          changedFields,
        };
      }
    }
  }

  // 2. فحص الجداول التي لا تحتوي على updated_at (أو عند تساوي الطابع) عبر مقارنة بصمة المحتوى المرجعية
  if (baseHash && remoteHash !== baseHash && remoteHash !== localHash) {
    return {
      hasConflict: true,
      conflictType: 'version_mismatch',
      reason: 'تغيرت بيانات السجل على الخادم في جهاز آخر منذ آخر قراءة محلية (كشف عبر البصمة الرقمية).',
      remoteTimestamp: String(remoteRecord.updated_at || remoteRecord.created_at || new Date().toISOString()),
      remoteHash,
      localHash,
      changedFields,
    };
  }

  return { hasConflict: false, remoteHash, localHash };
}

export function isRemoteRecordMissingOrDeleted(
  remoteRecord: Record<string, any> | null | undefined
): boolean {
  return !remoteRecord || Boolean(remoteRecord.deleted_at);
}

export function shouldAutoResolveMissingRemoteUpdate(
  input: Pick<ConflictDetectionInput, 'action' | 'remoteRecord'>
): boolean {
  return input.action === 'update' && isRemoteRecordMissingOrDeleted(input.remoteRecord);
}

export function classifyConflictResolution(input: ConflictDetectionInput): {
  detection: ConflictDetectionResult;
  autoResolution: 'server_wins' | null;
  removeLocalCache: boolean;
} {
  const detection = detectTwoDeviceConflict(input);
  if (detection.hasConflict && shouldAutoResolveMissingRemoteUpdate(input)) {
    return {
      detection,
      autoResolution: 'server_wins',
      removeLocalCache: true,
    };
  }
  return {
    detection,
    autoResolution: null,
    removeLocalCache: false,
  };
}

/**
 * تنظيف حزمة awareness_articles قبل الدفع إلى Supabase:
 * - نقل author_name إلى author إذا كان author فارغاً ثم حذف author_name غير الموجود في المخطط
 * - تحويل السلاسل النصية الفارغة إلى null في حقول media_url و image_url و thumbnail_url
 */
export function sanitizeAwarenessArticlePayload(
  rawData: Record<string, any> | null | undefined
): Record<string, any> {
  const out: Record<string, any> = rawData && typeof rawData === 'object' ? { ...rawData } : {};

  const cleanAuthor = typeof out.author === 'string' ? out.author.trim() : '';
  const cleanAuthorName = typeof out.author_name === 'string' ? out.author_name.trim() : '';
  if (!cleanAuthor && cleanAuthorName) {
    out.author = cleanAuthorName;
  } else if (typeof out.author === 'string') {
    out.author = cleanAuthor;
  }
  delete out.author_name;

  for (const field of ['media_url', 'image_url', 'thumbnail_url'] as const) {
    const val = out[field];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      out[field] = !trimmed || trimmed === '/logo-reform.svg' ? null : trimmed;
    } else if (val === undefined) {
      delete out[field];
    }
  }

  return out;
}

function getTsMs(rec: any): number {
  if (!rec || typeof rec !== 'object') return 0;
  const candidate = rec.updated_at || rec.resolved_at || rec.verified_at || rec.created_at;
  if (!candidate) return 0;
  const parsed = Date.parse(String(candidate));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * مطابقة ومصالحة اللقطة المحلية مع اللقطة السحابية الكاملة أو الجزئية:
 * - حماية السجلات المعلقة في sync_queue من الطمس أو الحذف.
 * - إزالة السجلات المحذوفة مرناً (softDeletedIds) أو المحذوفة نهائياً عند سحب لقطة كاملة (!isPartialPull && !pullFailed).
 * - عدم مسح السجلات المحلية إذا كانت السحبة جزئية أو فاشلة.
 */
export function reconcileRemoteSnapshot<T extends Record<string, any>>(
  input: RemoteReconciliationInput<T>
): RemoteReconciliationResult<T> {
  const {
    table,
    localRows,
    remoteRows,
    protectedIds = new Set<string>(),
    pendingDeleteIds = new Set<string>(),
    softDeletedIds = new Set<string>(),
    isPartialPull = false,
    pullFailed = false,
  } = input;

  const canonical = resolveCanonicalTable(table);
  const localMap = new Map<string, T>();
  for (const row of localRows || []) {
    const pk = getRecordPrimaryKeyValue(canonical, row);
    if (pk) localMap.set(pk, row);
  }

  if (pullFailed) {
    return {
      merged: Array.from(localMap.values()),
      addedCount: 0,
      updatedCount: 0,
      removedCount: 0,
      protectedSkippedCount: 0,
    };
  }

  const remoteMap = new Map<string, T>();
  for (const row of remoteRows || []) {
    if (!row || typeof row !== 'object') continue;
    if (row.deleted_at) {
      const delPk = getRecordPrimaryKeyValue(canonical, row);
      if (delPk) softDeletedIds.add(delPk);
      continue;
    }
    const pk = getRecordPrimaryKeyValue(canonical, row);
    if (pk) remoteMap.set(pk, row);
  }

  let addedCount = 0;
  let updatedCount = 0;
  let removedCount = 0;
  let protectedSkippedCount = 0;

  const nextMap = new Map<string, T>();

  // 1. إدخال/تحديث جميع السجلات الواردة من السحابة
  for (const [pk, remoteRow] of remoteMap.entries()) {
    if (pendingDeleteIds.has(pk)) {
      protectedSkippedCount++;
      continue;
    }
    const existingLocal = localMap.get(pk);
    if (protectedIds.has(pk) && existingLocal) {
      nextMap.set(pk, existingLocal);
      protectedSkippedCount++;
      continue;
    }
    if (!existingLocal) {
      nextMap.set(pk, remoteRow);
      addedCount++;
    } else {
      const localTs = getTsMs(existingLocal);
      const remoteTs = getTsMs(remoteRow);
      const changed =
        computeRecordContentHash(existingLocal) !== computeRecordContentHash(remoteRow) ||
        remoteTs > localTs;
      nextMap.set(pk, { ...existingLocal, ...remoteRow });
      if (changed) updatedCount++;
    }
  }

  // 2. معالجة السجلات المحلية غير الموجودة في اللقطة السحابية الواردة
  for (const [pk, localRow] of localMap.entries()) {
    if (nextMap.has(pk)) continue;

    // السجلات التي ينتظر حذفها محلياً تُستبعد من الواجهة المحلية فوراً
    if (pendingDeleteIds.has(pk)) {
      removedCount++;
      continue;
    }

    // السجلات التي عليها تعديل/إدراج محلي غير متزامن تُحمى تماماً من الحذف
    if (protectedIds.has(pk)) {
      nextMap.set(pk, localRow);
      protectedSkippedCount++;
      continue;
    }

    // حذف مؤكد على السحابة عبر deleted_at
    if (softDeletedIds.has(pk)) {
      removedCount++;
      continue;
    }

    // إذا كانت اللقطة السحابية كاملة (وليست جزئية/تزايدية) -> اختفاء السجل السحابي يعني حذفه من جهاز آخر
    const isSyncableKey = !isUuidPkTable(canonical) || isValidUuidString(pk) || isCompositePkTable(canonical);
    if (!isPartialPull && isSyncableKey) {
      removedCount++;
      continue;
    }

    // في السحب التزايدي الجزئي نحتفظ بالسجلات غير المتغيرة
    nextMap.set(pk, localRow);
  }

  return {
    merged: Array.from(nextMap.values()),
    addedCount,
    updatedCount,
    removedCount,
    protectedSkippedCount,
  };
}

/**
 * تحديد ما إذا كان مسموحاً بتقديم الطابع المرجعي العام LAST_SYNC_AT_KEY
 */
export function shouldAdvanceLastSyncWatermark(state: WatermarkAdvanceCheck): boolean {
  return (
    state.pendingQueueCount === 0 &&
    state.failedQueueCount === 0 &&
    state.needsReviewCount === 0 &&
    state.unresolvedConflictsCount === 0 &&
    (state.failedAttachmentsCount || 0) === 0 &&
    (state.pendingAttachmentsCount || 0) === 0 &&
    !state.hadPullErrors
  );
}

/**
 * تحليل المعرّف المركب للجداول ذات المفتاح المركب (مثل user_roles و role_permissions)
 */
export function parseCompositeKeyFilter(
  table: string,
  idOrRecord: string | Record<string, any>
): Record<string, string> | null {
  const cols = getPrimaryKeyColumns(table);
  if (cols.length <= 1) return null;

  if (typeof idOrRecord === 'object' && idOrRecord !== null) {
    const out: Record<string, string> = {};
    for (const col of cols) {
      const val = String(idOrRecord[col] ?? '').trim();
      if (!val) return null;
      out[col] = val;
    }
    return out;
  }

  const raw = String(idOrRecord || '').trim();
  if (!raw) return null;

  if (raw.includes('::')) {
    const parts = raw.split('::').map((p) => p.trim());
    if (parts.length !== cols.length || parts.some((p) => !p)) return null;
    const out: Record<string, string> = {};
    cols.forEach((col, i) => {
      out[col] = parts[i];
    });
    return out;
  }

  if (raw.includes('=')) {
    try {
      const params = new URLSearchParams(raw);
      const out: Record<string, string> = {};
      for (const col of cols) {
        const val = params.get(col)?.trim() || '';
        if (!val) return null;
        out[col] = val;
      }
      return out;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * استبدال روابط المرفقات المؤقتة (blob: / data: / localRef) بالرابط السحابي الحقيقي داخل أي كائن أو مصفوفة متداخلة
 */
export function patchAttachmentUrlsInValue<T>(
  value: T,
  localRefs: Set<string>,
  cloudUrl: string,
  attachmentDataUrl?: string
): { value: T; changed: boolean } {
  let changed = false;

  const visit = (node: any): any => {
    if (typeof node === 'string') {
      const trimmed = node.trim();
      if (
        (trimmed && localRefs.has(trimmed)) ||
        (attachmentDataUrl && trimmed === attachmentDataUrl)
      ) {
        changed = true;
        return cloudUrl;
      }
      return node;
    }
    if (Array.isArray(node)) {
      let arrChanged = false;
      const nextArr = node.map((item) => {
        const res = visit(item);
        if (res !== item) arrChanged = true;
        return res;
      });
      return arrChanged ? nextArr : node;
    }
    if (node && typeof node === 'object') {
      let objChanged = false;
      const nextObj: Record<string, any> = {};
      for (const [k, v] of Object.entries(node)) {
        const res = visit(v);
        if (res !== v) objChanged = true;
        nextObj[k] = res;
      }
      return objChanged ? nextObj : node;
    }
    return node;
  };

  const patched = visit(value);
  return { value: patched as T, changed };
}
