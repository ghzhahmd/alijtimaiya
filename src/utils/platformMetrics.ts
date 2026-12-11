/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال نقية دقيقة لحساب عداد مشاهدات ونشاط المنصة الحي:
 * - تصفير زيارات اليوم وفق توقيت عدن (Asia/Aden UTC+3)
 * - منع التكرار داخل الجلسة الواحدة (Session De-duplication)
 * - حساب المتصلين الآن من نبضات الجلسات النشطة الحقيقية (TTL 3 دقائق)
 * - حساب معدل النمو الحقيقي مقارنة بالفترات السابقة دون أرقام تضخيم وهمية
 */

export const PLATFORM_TIMEZONE = 'Asia/Aden';
export const ACTIVE_SESSION_TTL_MS = 3 * 60 * 1000;
export const MAX_DAILY_HISTORY_DAYS = 14;
export const MAX_ACTIVE_SESSION_KEYS = 300;
export const LEGACY_FAKE_VIEWS_THRESHOLD = 148000;

export interface StoredPlatformMetrics {
  totalViews: number;
  todayViews: number;
  liveVisitors: number;
  growthRate: string;
  lastDate?: string;
  dailyHistory?: Record<string, number>;
  activeSessions?: Record<string, number>;
}

/**
 * استخراج مفتاح التاريخ الحالي بصيغة YYYY-MM-DD وفق توقيت المنصة (Asia/Aden)
 */
export function getAdenDateKey(dateInput: Date | number = new Date()): string {
  const dateObj = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  const safeMs = Number.isFinite(dateObj.getTime()) ? dateObj.getTime() : Date.now();

  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: PLATFORM_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const formatted = formatter.format(new Date(safeMs));
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback to UTC+3 offset arithmetic below
  }

  // توقيت اليمن UTC+3 ثابت بدون توقيت صيفي
  const adenDate = new Date(safeMs + 3 * 60 * 60 * 1000);
  return adenDate.toISOString().slice(0, 10);
}

/**
 * إزاحة مفتاح تاريخ YYYY-MM-DD بعدد أيام محدد بدقة
 */
export function shiftAdenDateKey(dateKey: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || '').trim());
  if (!match) return getAdenDateKey();
  const utcMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays);
  return new Date(utcMs).toISOString().slice(0, 10);
}

/**
 * تنظيف سجل التاريخ اليومي والاحتفاظ بآخر 14 يوماً فقط
 */
export function sanitizeDailyHistory(
  rawHistory: unknown,
  todayKey: string
): Record<string, number> {
  const clean: Record<string, number> = {};
  if (!rawHistory || typeof rawHistory !== 'object') return clean;

  const cutoffKey = shiftAdenDateKey(todayKey, -(MAX_DAILY_HISTORY_DAYS - 1));
  const entries = Object.entries(rawHistory as Record<string, unknown>)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k >= cutoffKey && k <= todayKey && Number.isFinite(Number(v)))
    .sort(([a], [b]) => a.localeCompare(b));

  for (const [k, v] of entries) {
    clean[k] = Math.max(0, Math.round(Number(v)));
  }
  return clean;
}

/**
 * تصفية الجلسات النشطة خلال آخر 3 دقائق وتسجيل الجلسة الحالية إن وُجدت
 */
export function pruneActiveSessions(
  rawSessions: unknown,
  nowMs: number,
  currentSessionId?: string | null
): { activeSessions: Record<string, number>; liveCount: number } {
  const validEntries: Array<[string, number]> = [];
  if (rawSessions && typeof rawSessions === 'object') {
    for (const [sid, tsRaw] of Object.entries(rawSessions as Record<string, unknown>)) {
      const ts = Number(tsRaw);
      const cleanSid = String(sid || '').trim();
      if (!cleanSid || !Number.isFinite(ts)) continue;
      if (nowMs - ts <= ACTIVE_SESSION_TTL_MS && ts <= nowMs + 60_000) {
        validEntries.push([cleanSid, ts]);
      }
    }
  }

  const sessionMap = new Map<string, number>(validEntries);
  const cleanCurrent = String(currentSessionId || '').trim();
  if (cleanCurrent) {
    sessionMap.set(cleanCurrent, nowMs);
  }

  const sortedRecent = Array.from(sessionMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_ACTIVE_SESSION_KEYS);

  const activeSessions: Record<string, number> = {};
  for (const [sid, ts] of sortedRecent) {
    activeSessions[sid] = ts;
  }

  return {
    activeSessions,
    liveCount: Math.max(1, sortedRecent.length),
  };
}

/**
 * حساب معدل النمو الحقيقي (%) استناداً إلى سجل الزيارات اليومية الفعلي
 */
export function computePlatformGrowthRate(
  dailyHistory: Record<string, number>,
  todayKey: string,
  todayViews: number
): string {
  const recentCompletedKeys: string[] = [];
  const priorWeekKeys: string[] = [];

  for (let i = 1; i <= 7; i++) {
    const k = shiftAdenDateKey(todayKey, -i);
    if (typeof dailyHistory[k] === 'number') {
      recentCompletedKeys.push(k);
    }
  }
  for (let i = 8; i <= 14; i++) {
    const k = shiftAdenDateKey(todayKey, -i);
    if (typeof dailyHistory[k] === 'number') {
      priorWeekKeys.push(k);
    }
  }

  const formatPct = (pct: number): string => {
    const clamped = Math.max(-99, Math.min(300, Math.round(pct)));
    if (clamped > 0) return `+${clamped}%`;
    if (clamped < 0) return `${clamped}%`;
    return '0%';
  };

  // الحالة 1: توفر أسبوع سابق وأسبوع حالي للمقارنة الدقيقة بين المتوسطين اليوميين
  if (priorWeekKeys.length >= 2) {
    const priorSum = priorWeekKeys.reduce((acc, k) => acc + Math.max(0, dailyHistory[k] || 0), 0);
    if (priorSum >= 5) {
      const priorAvg = priorSum / priorWeekKeys.length;
      const currentValues = [
        Math.max(0, todayViews),
        ...recentCompletedKeys.slice(0, 6).map((k) => Math.max(0, dailyHistory[k] || 0)),
      ];
      const currentAvg = currentValues.reduce((acc, v) => acc + v, 0) / currentValues.length;
      return formatPct(((currentAvg - priorAvg) / priorAvg) * 100);
    }
  }

  // الحالة 2: توفر عدة أيام مكتملة ضمن آخر 7 أيام فقط
  if (recentCompletedKeys.length >= 2) {
    const yesterdayKey = recentCompletedKeys[0];
    const yesterdayVal = Math.max(0, dailyHistory[yesterdayKey] || 0);
    const earlierKeys = recentCompletedKeys.slice(1);
    const earlierSum = earlierKeys.reduce((acc, k) => acc + Math.max(0, dailyHistory[k] || 0), 0);
    if (earlierSum >= 5) {
      const earlierAvg = earlierSum / earlierKeys.length;
      // استخدام اليوم إذا تجاوز ربع المعدل وإلا الاعتماد على آخر يوم مكتمل لتجنب هبوط منتصف الليل الوهمي
      const activeSample = todayViews >= earlierAvg * 0.25 ? todayViews : yesterdayVal;
      return formatPct(((activeSample - earlierAvg) / earlierAvg) * 100);
    }
  }

  // الحالة 3: يوم سابق واحد مكتمل فقط (أمس) مع حد أدنى منطقي للمقارنة
  if (recentCompletedKeys.length === 1) {
    const yesterdayVal = Math.max(0, dailyHistory[recentCompletedKeys[0]] || 0);
    if (yesterdayVal >= 5 && todayViews >= yesterdayVal * 0.25) {
      return formatPct(((todayViews - yesterdayVal) / yesterdayVal) * 100);
    }
  }

  return '0%';
}

export interface ComputeUpdatedMetricsInput {
  raw?: Partial<StoredPlatformMetrics> | null;
  nowMs?: number;
  sessionId?: string | null;
  shouldIncrementView: boolean;
  realtimePresenceCount?: number;
}

/**
 * حساب الحالة المحدثة الكاملة لعداد مشاهدات ونشاط المنصة الحي بدقة تامة
 */
export function computeUpdatedPlatformMetrics(
  input: ComputeUpdatedMetricsInput
): StoredPlatformMetrics {
  const nowMs = input.nowMs ?? Date.now();
  const todayKey = getAdenDateKey(nowMs);
  const raw = input.raw;

  const isLegacyFake =
    !raw ||
    typeof raw.totalViews !== 'number' ||
    !Number.isFinite(raw.totalViews) ||
    raw.totalViews < 0 ||
    raw.totalViews >= LEGACY_FAKE_VIEWS_THRESHOLD;

  let totalViews = isLegacyFake ? 0 : Math.round(raw!.totalViews!);
  let todayViews = isLegacyFake ? 0 : Math.max(0, Math.round(Number(raw?.todayViews) || 0));
  const storedLastDate = isLegacyFake ? todayKey : String(raw?.lastDate || '').trim();
  const dailyHistory = isLegacyFake ? {} : sanitizeDailyHistory(raw?.dailyHistory, todayKey);

  // تدوير اليوم عند منتصف الليل بتوقيت Asia/Aden مع حفظ حصيلة اليوم السابق في السجل التاريخي
  if (storedLastDate && /^\d{4}-\d{2}-\d{2}$/.test(storedLastDate) && storedLastDate !== todayKey) {
    if (todayViews > 0 && dailyHistory[storedLastDate] === undefined) {
      const cutoffKey = shiftAdenDateKey(todayKey, -(MAX_DAILY_HISTORY_DAYS - 1));
      if (storedLastDate >= cutoffKey && storedLastDate < todayKey) {
        dailyHistory[storedLastDate] = todayViews;
      }
    }
    todayViews = 0;
  }

  if (input.shouldIncrementView) {
    totalViews += 1;
    todayViews += 1;
  }

  if (totalViews < todayViews) {
    totalViews = todayViews;
  }

  dailyHistory[todayKey] = todayViews;

  const { activeSessions, liveCount } = pruneActiveSessions(
    isLegacyFake ? {} : raw?.activeSessions,
    nowMs,
    input.sessionId
  );

  const presenceFloor =
    typeof input.realtimePresenceCount === 'number' && Number.isFinite(input.realtimePresenceCount)
      ? Math.max(1, Math.round(input.realtimePresenceCount))
      : 1;

  const liveVisitors = Math.max(1, liveCount, presenceFloor);
  const growthRate = computePlatformGrowthRate(dailyHistory, todayKey, todayViews);

  return {
    totalViews,
    todayViews,
    liveVisitors,
    growthRate,
    lastDate: todayKey,
    dailyHistory,
    activeSessions,
  };
}
