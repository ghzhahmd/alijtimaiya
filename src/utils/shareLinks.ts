/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * أداة توليد وتحليل روابط المشاركة النظيفة والمتسلسلة (Clean Sequential Share Links)
 * - المبادرات: /initiative/[id]
 * - الحملات: /campaign/[id]
 * - المشاريع التنموية: /development/[id]
 * - المواد الإعلامية والكتابات: /media/[id]
 * - منتجات الأسر المنتجة: /product/[id]
 *
 * قاعدة الثبات: يعتمد المعرف التسلسلي (share_id) على ترتيب الإنشاء الثابت أو الحقل المحفوظ،
 * ولا يتغير أبداً عند تعديل عنوان البطاقة أو وصفها.
 */

import { OFFICIAL_PLATFORM_URL } from './platformContact';

export type ShareEntityType = 'initiative' | 'campaign' | 'development' | 'media' | 'product';

/**
 * إسناد معرفات تسلسلية ثابتة وفريدة (1، 2، 3...) دون التأثر بتعديل العنوان
 */
export function assignSequentialShareIds<
  T extends { id: string; share_id?: number; created_at?: string; published_at?: string }
>(items: T[]): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const usedIds = new Set<number>();
  for (const item of items) {
    if (typeof item.share_id === 'number' && Number.isInteger(item.share_id) && item.share_id > 0) {
      usedIds.add(item.share_id);
    }
  }

  // فرز العناصر غير المرقّمة حسب تاريخ الإنشاء التصاعدي ثم المعرف لضمان ثبات الرقم 100%
  const chronological = [...items].sort((a, b) => {
    const timeA = new Date(a.created_at || a.published_at || 0).getTime() || 0;
    const timeB = new Date(b.created_at || b.published_at || 0).getTime() || 0;
    if (timeA !== timeB) return timeA - timeB;
    return String(a.id).localeCompare(String(b.id));
  });

  let nextId = 1;
  const assignedMap = new Map<string, number>();

  for (const item of chronological) {
    if (typeof item.share_id === 'number' && Number.isInteger(item.share_id) && item.share_id > 0) {
      assignedMap.set(item.id, item.share_id);
    } else {
      while (usedIds.has(nextId)) {
        nextId += 1;
      }
      assignedMap.set(item.id, nextId);
      usedIds.add(nextId);
      nextId += 1;
    }
  }

  return items.map((item) => ({
    ...item,
    share_id: assignedMap.get(item.id) || item.share_id || 1,
  }));
}

/**
 * استخراج المعرف المتسلسل الثابت أو المعرف البديل النظيف
 */
export function getStableShareId(item: { id: string; share_id?: number }): string {
  if (typeof item.share_id === 'number' && Number.isInteger(item.share_id) && item.share_id > 0) {
    return String(item.share_id);
  }
  return encodeURIComponent((item.id || '').trim());
}

/**
 * توليد المسار النسبي النظيف للروابط المختصرة داخل التنقل الداخلي
 */
export function buildShortSharePath(
  type: ShareEntityType,
  idOrItem: string | { id: string; share_id?: number }
): string {
  const segment =
    typeof idOrItem === 'string'
      ? encodeURIComponent(idOrItem.trim())
      : getStableShareId(idOrItem);
  return `/${type}/${segment}`;
}

/**
 * توليد رابط مشاركة نظيف ومتسلسل ومختصر على النطاق الرسمي المعتمد
 */
export function buildShortShareUrl(
  type: ShareEntityType,
  idOrItem: string | { id: string; share_id?: number },
  _slug?: string
): string {
  return `${OFFICIAL_PLATFORM_URL}${buildShortSharePath(type, idOrItem)}`;
}

export function buildReelShareUrl(
  idOrItem: string | { id: string; share_id?: number }
): string {
  const segment =
    typeof idOrItem === 'string'
      ? encodeURIComponent(idOrItem.trim())
      : getStableShareId(idOrItem);
  return `${OFFICIAL_PLATFORM_URL}/reels/${segment}`;
}

/**
 * مطابقة المعرف التسلسلي الثابت أو المعرف الكامل مع السجل الفعلي
 */
export function matchesShareIdentifier(
  item: { id: string; share_id?: number; slug?: string },
  targetCode: string
): boolean {
  const cleanTarget = decodeURIComponent((targetCode || '').trim()).toLowerCase();
  if (!cleanTarget) return false;

  // 1. تطابق الرقم التسلسلي الثابت (مثل 1 أو 2)
  if (/^\d+$/.test(cleanTarget) && item.share_id === Number(cleanTarget)) {
    return true;
  }

  // 2. تطابق المعرف الكامل أو المختصر القديم أو الـ slug للتوافق مع الروابط السابقة
  const rec = (item.id || '').trim().toLowerCase();
  if (rec === cleanTarget) return true;
  if (item.slug && item.slug.trim().toLowerCase() === cleanTarget) return true;
  if (cleanTarget.length >= 6 && rec.startsWith(cleanTarget)) return true;

  return false;
}
