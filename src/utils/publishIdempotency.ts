/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * حماية منع تكرار النشر وإعادة الإرسال (Publish Idempotency Guard)
 */

export function createIdempotencyKey(prefix = 'pub'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizePublishFingerprint(parts: {
  scope: string;
  title: string;
  type?: string;
  recordId?: string;
}): string {
  const scope = String(parts.scope || 'default').trim().toLowerCase();
  const type = String(parts.type || '').trim().toLowerCase();
  const title = String(parts.title || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const recordId = String(parts.recordId || '').trim().toLowerCase();
  return `${scope}::${type}::${recordId || 'new'}::${title}`;
}

export interface AcquireIdempotencyResult {
  allowed: boolean;
  reason?: 'in_flight' | 'already_committed' | 'recent_duplicate';
  message?: string;
}

export class PublishIdempotencyGuard {
  private readonly inFlightKeys = new Set<string>();
  private readonly committedKeys = new Map<string, number>();
  private readonly recentFingerprints = new Map<string, number>();
  private readonly nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  public tryAcquire(
    idempotencyKey: string | undefined,
    fingerprint: string,
    windowMs = 15000
  ): AcquireIdempotencyResult {
    const now = this.nowFn();
    const cleanKey = String(idempotencyKey || '').trim();

    if (cleanKey) {
      if (this.inFlightKeys.has(cleanKey)) {
        return {
          allowed: false,
          reason: 'in_flight',
          message: 'جاري تنفيذ عملية النشر حالياً، يرجى الانتظار...',
        };
      }
      if (this.committedKeys.has(cleanKey)) {
        return {
          allowed: false,
          reason: 'already_committed',
          message: 'تم إرسال هذا المحتوى ونشره مسبقاً.',
        };
      }
    }

    if (fingerprint && fingerprint.includes('::new::')) {
      const lastCommittedAt = this.recentFingerprints.get(fingerprint);
      if (lastCommittedAt !== undefined && now - lastCommittedAt < windowMs) {
        return {
          allowed: false,
          reason: 'recent_duplicate',
          message: 'تم نشر مادة مطابقة قبل لحظات، تم منع التكرار التلقائي.',
        };
      }
    }

    if (cleanKey) {
      this.inFlightKeys.add(cleanKey);
    }
    return { allowed: true };
  }

  public markSucceeded(idempotencyKey: string | undefined, fingerprint: string): void {
    const now = this.nowFn();
    const cleanKey = String(idempotencyKey || '').trim();
    if (cleanKey) {
      this.inFlightKeys.delete(cleanKey);
      this.committedKeys.set(cleanKey, now);
    }
    if (fingerprint) {
      this.recentFingerprints.set(fingerprint, now);
    }
    this.prune(now);
  }

  public releaseFailed(idempotencyKey: string | undefined): void {
    const cleanKey = String(idempotencyKey || '').trim();
    if (cleanKey) {
      this.inFlightKeys.delete(cleanKey);
    }
  }

  public resetAll(): void {
    this.inFlightKeys.clear();
    this.committedKeys.clear();
    this.recentFingerprints.clear();
  }

  private prune(now: number): void {
    const maxAge = 10 * 60 * 1000;
    for (const [k, ts] of this.committedKeys.entries()) {
      if (now - ts > maxAge) this.committedKeys.delete(k);
    }
    for (const [fp, ts] of this.recentFingerprints.entries()) {
      if (now - ts > maxAge) this.recentFingerprints.delete(fp);
    }
  }
}

export const globalPublishGuard = new PublishIdempotencyGuard();

const TRANSIENT_SUBMIT_QUERY_PARAMS = [
  'submit',
  'action',
  'publish',
  'create',
  'repost',
  'idempotency_key',
  'confirm_submit',
];

export function buildCleanUrlWithoutSubmitParams(rawUrl: string): string {
  try {
    const isAbsolute = /^https?:\/\//i.test(rawUrl);
    const parsed = new URL(rawUrl, 'http://localhost');
    let changed = false;
    for (const param of TRANSIENT_SUBMIT_QUERY_PARAMS) {
      if (parsed.searchParams.has(param)) {
        parsed.searchParams.delete(param);
        changed = true;
      }
    }
    if (!changed) return rawUrl;
    if (isAbsolute) return parsed.toString();
    const qs = parsed.searchParams.toString();
    return `${parsed.pathname}${qs ? `?${qs}` : ''}${parsed.hash}`;
  } catch {
    return rawUrl;
  }
}

export function cleanTransientUrlQueryParams(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const cleaned = buildCleanUrlWithoutSubmitParams(current);
    if (cleaned !== current) {
      window.history.replaceState(window.history.state, '', cleaned);
    }
  } catch {
    // ignore history errors
  }
}
