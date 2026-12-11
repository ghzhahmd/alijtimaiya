/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * إدارة سلة المحذوفات المؤقتة (30 يوماً) - منصة الاجتماعية
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  FileText,
  Image as ImageIcon,
  Loader2,
  Newspaper,
  BookOpen,
  RotateCcw,
  Search,
  Trash2,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { TRASH_UPDATED_EVENT, trashService } from '../../services/trash';
import {
  filterTrashItems,
  formatTrashRemainingLabel,
  getTrashEntityMeta,
  isTrashItemExpired,
  TrashEntityType,
  TrashItemRecord,
} from '../../utils/trashHelpers';
import { EmptyState } from '../../components/EmptyState';
import { ConfirmationModal } from '../../components/ConfirmationModal';

export const TrashManagerView: React.FC = () => {
  const [items, setItems] = useState<TrashItemRecord[]>(() => trashService.getTrashItems());
  const [entityFilter, setEntityFilter] = useState<TrashEntityType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [purgingExpired, setPurgingExpired] = useState(false);
  const [permDeleteTarget, setPermDeleteTarget] = useState<TrashItemRecord | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const syncList = () => setItems(trashService.getTrashItems());
    window.addEventListener(TRASH_UPDATED_EVENT, syncList);
    void trashService
      .purgeExpiredTrashItemsAsync()
      .then(() => syncList())
      .catch(() => syncList());
    return () => window.removeEventListener(TRASH_UPDATED_EVENT, syncList);
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const filteredItems = useMemo(
    () => filterTrashItems(items, { entityType: entityFilter, search }),
    [items, entityFilter, search]
  );

  const expiredCount = useMemo(
    () => items.filter((it) => isTrashItemExpired(it)).length,
    [items]
  );

  const countsByType = useMemo(() => {
    return {
      all: items.length,
      awareness_article: items.filter((i) => i.entity_type === 'awareness_article').length,
      news_ticker: items.filter((i) => i.entity_type === 'news_ticker').length,
      media: items.filter((i) => i.entity_type === 'media').length,
      page: items.filter((i) => i.entity_type === 'page').length,
    };
  }, [items]);

  const handleRestore = async (item: TrashItemRecord) => {
    const k = `${item.entity_type}:${item.id}`;
    setBusyKey(k);
    try {
      const res = await trashService.restoreTrashItemAsync(item.entity_type, item.id);
      if (res.success) {
        setItems(trashService.getTrashItems());
        setFeedback({ type: 'success', text: `تمت استعادة «${item.title}» إلى مكانه الأصلي بنجاح.` });
      } else {
        setFeedback({ type: 'error', text: res.error || 'تعذر استعادة العنصر.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permDeleteTarget) return;
    const target = permDeleteTarget;
    const k = `${target.entity_type}:${target.id}`;
    setBusyKey(k);
    try {
      const res = await trashService.permanentlyDeleteTrashItemAsync(target.entity_type, target.id);
      if (res.success) {
        setItems(trashService.getTrashItems());
        setPermDeleteTarget(null);
        setFeedback({
          type: 'success',
          text: `تم الحذف النهائي لعنصر «${target.title}» وتنظيف ملفاته المرتبطة من قاعدة البيانات.`,
        });
      } else {
        setFeedback({ type: 'error', text: res.error || 'تعذر الحذف النهائي.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handlePurgeExpiredNow = async () => {
    setPurgingExpired(true);
    try {
      const count = await trashService.purgeExpiredTrashItemsAsync(true);
      setItems(trashService.getTrashItems());
      setFeedback({
        type: 'success',
        text:
          count > 0
            ? `تم تنظيف ${count} عنصراً منتهي الصلاحية (+30 يوماً) نهائياً.`
            : 'لا توجد عناصر منتهية الصلاحية حالياً.',
      });
    } finally {
      setPurgingExpired(false);
    }
  };

  const getEntityIcon = (type: TrashEntityType) => {
    if (type === 'awareness_article') return BookOpen;
    if (type === 'news_ticker') return Newspaper;
    if (type === 'media') return ImageIcon;
    return FileText;
  };

  const filterChips: Array<{ id: TrashEntityType | 'all'; label: string; count: number }> = [
    { id: 'all', label: 'الكل', count: countsByType.all },
    { id: 'awareness_article', label: 'المواد الإعلامية', count: countsByType.awareness_article },
    { id: 'news_ticker', label: 'الأخبار', count: countsByType.news_ticker },
    { id: 'media', label: 'الوسائط', count: countsByType.media },
    { id: 'page', label: 'الصفحات', count: countsByType.page },
  ];

  return (
    <div className="space-y-5 text-right" dir="rtl">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                سلة المحذوفات المؤقتة (احتفاظ لمدة 30 يوماً)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                يمكنك استعادة العناصر المحذوفة خلال 30 يوماً أو حذفها نهائياً، وبعد انقضاء 30 يوماً تُحذف تلقائياً.
              </p>
            </div>
          </div>

          {expiredCount > 0 && (
            <button
              type="button"
              onClick={handlePurgeExpiredNow}
              disabled={purgingExpired}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              {purgingExpired ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              <span>تنظيف العناصر المنتهية ({expiredCount})</span>
            </button>
          )}
        </div>

        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {filterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setEntityFilter(chip.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  entityFilter === chip.id
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {chip.label} ({chip.count})
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في المحذوفات..."
              className="w-full pl-3 pr-9 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-medium"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title="سلة المحذوفات فارغة"
          description="لا توجد عناصر محذوفة مطابقة حالياً. أي عنصر يُحذف من المحتوى أو الأخبار أو الوسائط أو الصفحات يُحفظ هنا لمدة 30 يوماً."
          className="bg-white py-14"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredItems.map((item) => {
            const meta = getTrashEntityMeta(item.entity_type);
            const Icon = getEntityIcon(item.entity_type);
            const k = `${item.entity_type}:${item.id}`;
            const isBusy = busyKey === k;
            const remainingText = formatTrashRemainingLabel(item.purge_after);
            const expired = isTrashItemExpired(item);

            return (
              <div
                key={k}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3 hover:border-blue-300 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            expired
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{remainingText}</span>
                        </span>
                      </div>
                      <h3 className="text-sm font-black text-slate-900 line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                      {item.subtitle && (
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">{item.subtitle}</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400 font-mono">
                    تاريخ الحذف: {new Date(item.deleted_at).toLocaleDateString('ar-SA')}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRestore(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>استعادة</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setPermDeleteTarget(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف نهائي</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(permDeleteTarget)}
        title="تأكيد الحذف النهائي"
        message={
          permDeleteTarget
            ? `هل أنت متأكد من الحذف النهائي لعنصر "${permDeleteTarget.title}"؟ لا يمكن التراجع عن هذا الإجراء بعد التنفيذ.`
            : ''
        }
        confirmLabel="نعم، حذف نهائي"
        variant="danger"
        onConfirm={handleConfirmPermanentDelete}
        onCancel={() => setPermDeleteTarget(null)}
      />
    </div>
  );
};
