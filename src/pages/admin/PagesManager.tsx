/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة الصفحات (Pages Manager) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import { Plus, Edit3, Trash2, Eye, FileText, CheckCircle2, Clock, Archive } from 'lucide-react';
import { dbService } from '../../services/db';
import { trashService } from '../../services/trash';
import { Page, PageStatus } from '../../types/database';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { ConfirmationModal } from '../../components/ConfirmationModal';

interface PagesManagerProps {
  onEditPage: (pageId: string) => void;
  onCreatePage: () => void;
  onViewPublic: (slug: string) => void;
}

export const PagesManager: React.FC<PagesManagerProps> = ({
  onEditPage,
  onCreatePage,
  onViewPublic,
}) => {
  const [activeStatus, setActiveStatus] = useState<string>('all');
  const [deleteError, setDeleteError] = useState<string>('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [pageToDelete, setPageToDelete] = useState<Page | null>(null);

  const canEdit = authService.hasPermission('pages:edit');
  const canCreate = authService.hasPermission('pages:create');
  const canDelete = authService.hasPermission('pages:delete');

  const pages = dbService.getPages();
  const filteredPages =
    activeStatus === 'all' ? pages : pages.filter((p) => p.status === activeStatus);

  const statusLabels: Record<PageStatus, { text: string; bg: string; textCol: string }> = {
    draft: { text: 'مسودة', bg: 'bg-slate-100', textCol: 'text-slate-700' },
    review: { text: 'قيد المراجعة', bg: 'bg-amber-100', textCol: 'text-amber-800' },
    approved: { text: 'معتمدة', bg: 'bg-blue-100', textCol: 'text-blue-800' },
    published: { text: 'منشورة', bg: 'bg-emerald-100', textCol: 'text-emerald-800' },
    archived: { text: 'مؤرشفة', bg: 'bg-rose-100', textCol: 'text-rose-800' },
  };

  const handleConfirmDelete = async () => {
    if (!pageToDelete) return;
    setDeleteError('');
    try {
      await trashService.softDeletePageAsync(pageToDelete.id);
      setPageToDelete(null);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'تعذر نقل الصفحة إلى المحذوفات');
      setPageToDelete(null);
    }
  };

  const handleTogglePublish = (page: Page) => {
    const nextStatus: PageStatus = page.status === 'published' ? 'draft' : 'published';
    dbService.savePage({
      ...page,
      status: nextStatus,
      published_at: nextStatus === 'published' ? new Date().toISOString() : undefined,
    });
    setRefreshKey((k) => k + 1);
  };

  return (
    <div className="space-y-6" key={refreshKey}>
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة الصفحات والمحتوى</h2>
          <p className="text-xs text-slate-500 mt-1">
            إنشاء وإدارة ونشر الصفحات الديناميكية عبر منشئ الصفحات المعتمد.
          </p>
        </div>

        {canCreate && (
          <button
            onClick={onCreatePage}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء صفحة جديدة</span>
          </button>
        )}
      </div>

      {deleteError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {deleteError}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl overflow-x-auto max-w-full">
        <button
          onClick={() => setActiveStatus('all')}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeStatus === 'all' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          كافة الصفحات ({pages.length})
        </button>
        {(['published', 'approved', 'review', 'draft', 'archived'] as PageStatus[]).map((status) => {
          const count = pages.filter((p) => p.status === status).length;
          return (
            <button
              key={status}
              onClick={() => setActiveStatus(status)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeStatus === status ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {statusLabels[status].text} ({count})
            </button>
          );
        })}
      </div>

      {/* Pages Table */}
      {filteredPages.length === 0 ? (
        <EmptyState
          icon={FileText}
          description="لا توجد صفحات مضافة ضمن هذا التصنيف حالياً."
          actionText={canCreate ? 'إضافة صفحة الآن' : undefined}
          onAction={onCreatePage}
          className="bg-white py-12"
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                <tr>
                  <th className="py-3.5 px-4">عنوان الصفحة</th>
                  <th className="py-3.5 px-4">الرابط المباشر (Slug)</th>
                  <th className="py-3.5 px-4">موضع الظهور</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4">تاريخ التحديث</th>
                  <th className="py-3.5 px-4 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredPages.map((page) => {
                  const statusInfo = statusLabels[page.status];
                  return (
                    <tr key={page.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 font-bold">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block">{page.title}</span>
                            <span className="text-[11px] text-slate-400 font-normal">{page.name}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500" dir="ltr">
                        /{page.slug === 'home' ? '' : page.slug}
                      </td>

                      <td className="py-3.5 px-4 text-slate-600">
                        {page.placement === 'main'
                          ? 'الرئيسية'
                          : page.placement === 'header'
                          ? 'القائمة العلوية'
                          : page.placement === 'footer'
                          ? 'التذييل'
                          : 'مخصص'}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusInfo.bg} ${statusInfo.textCol}`}
                        >
                          {statusInfo.text}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-400 text-[11px]" dir="ltr">
                        {new Date(page.updated_at).toLocaleDateString('ar-SA')}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => onViewPublic(page.slug)}
                            title="معاينة الصفحة"
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {canEdit && (
                            <button
                              onClick={() => onEditPage(page.id)}
                              title="تعديل في منشئ الصفحات"
                              className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}

                          {canEdit && (
                            <button
                              onClick={() => handleTogglePublish(page)}
                              title={page.status === 'published' ? 'تحويل لمسودة' : 'نشر الصفحة'}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                page.status === 'published'
                                  ? 'text-emerald-600 hover:bg-emerald-50'
                                  : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}

                          {canDelete && page.slug !== 'home' && (
                            <button
                              onClick={() => setPageToDelete(page)}
                              title="حذف الصفحة"
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(pageToDelete)}
        title="نقل الصفحة إلى المحذوفات"
        message={
          pageToDelete
            ? `سيتم نقل صفحة "${pageToDelete.title}" إلى المحذوفات لمدة 30 يوماً قبل الحذف النهائي.`
            : ''
        }
        confirmLabel="نقل للمحذوفات"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPageToDelete(null)}
      />
    </div>
  );
};
