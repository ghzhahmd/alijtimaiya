/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال تطبيع وتحويل سجلات صُنّاع الأثر ووسام الاجتماعية بأمان تام
 * تمنع أخطاء العرض الناتجة عن الصفوف الخام القادمة من قاعدة البيانات أو القيم الناقصة.
 */

import type { ImpactMakerItem } from '../types/phase3';

function parseAchievementsSafely(rawAchievements: unknown, fallbackSummary: string): string[] {
  if (Array.isArray(rawAchievements)) {
    return rawAchievements
      .map((entry) => (typeof entry === 'string' ? entry.trim() : String(entry ?? '').trim()))
      .filter(Boolean);
  }

  if (typeof rawAchievements === 'string' && rawAchievements.trim()) {
    const trimmed = rawAchievements.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((entry) => (typeof entry === 'string' ? entry.trim() : String(entry ?? '').trim()))
            .filter(Boolean);
        }
      } catch {
        // Fallback to line splitting below
      }
    }
    return trimmed
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (fallbackSummary) {
    return fallbackSummary
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return [];
}

export function mapDbImpactMakerRow(row: any): ImpactMakerItem {
  const safeRow = row && typeof row === 'object' ? row : {};
  const medalTier = safeRow.medal_tier;
  const hasMedal =
    safeRow.has_social_medal !== undefined && safeRow.has_social_medal !== null
      ? Boolean(safeRow.has_social_medal)
      : medalTier === 'diamond' || medalTier === 'gold';

  const rawSummary = String(
    safeRow.impact_summary ?? safeRow.achievements_summary ?? safeRow.medal_citation ?? ''
  ).trim();

  const parsedAchievements = parseAchievementsSafely(safeRow.achievements, rawSummary);

  const rawCount =
    safeRow.beneficiaries_served !== undefined && safeRow.beneficiaries_served !== null
      ? safeRow.beneficiaries_served
      : safeRow.impact_score ?? 0;
  const parsedCount = Number(rawCount);
  const beneficiariesServed = Number.isFinite(parsedCount) ? Math.max(0, Math.round(parsedCount)) : 0;

  const parsedYear = Number(safeRow.year);
  const fallbackYear = safeRow.created_at ? new Date(safeRow.created_at).getFullYear() : new Date().getFullYear();
  const safeYear = Number.isFinite(parsedYear) && parsedYear > 1900
    ? parsedYear
    : Number.isFinite(fallbackYear)
      ? fallbackYear
      : new Date().getFullYear();

  const entityType =
    safeRow.entity_type === 'project' || safeRow.entity_type === 'team' || safeRow.entity_type === 'individual'
      ? safeRow.entity_type
      : 'initiative';

  const verificationStatus =
    safeRow.verification_status === 'nominated' || safeRow.verification_status === 'awarded'
      ? safeRow.verification_status
      : safeRow.is_public === false
        ? 'nominated'
        : 'verified';

  return {
    id: String(safeRow.id || ''),
    name: String(safeRow.name || safeRow.full_name || 'صانع أثر').trim() || 'صانع أثر',
    entity_type: entityType,
    field: String(safeRow.field || safeRow.category || 'عمل مجتمعي').trim() || 'عمل مجتمعي',
    impact_summary: rawSummary,
    achievements: parsedAchievements,
    beneficiaries_served: beneficiariesServed,
    has_social_medal: hasMedal,
    medal_award_date:
      safeRow.medal_award_date ||
      (hasMedal && safeRow.created_at ? String(safeRow.created_at).slice(0, 10) : undefined),
    medal_citation: safeRow.medal_citation || (hasMedal && rawSummary ? rawSummary : undefined),
    verification_status: verificationStatus,
    year: safeYear,
  };
}

export function normalizeImpactMakersList(raw: unknown): ImpactMakerItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object' && item.id))
    .map((item) => mapDbImpactMakerRow(item));
}
