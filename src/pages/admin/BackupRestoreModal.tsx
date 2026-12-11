/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة النسخ الاحتياطي واستعادة البيانات وسلة المحذوفات - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Download,
  Upload,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  X,
  HardDrive,
  FileCheck,
} from 'lucide-react';
import { backupRestore, DeletedItemRecord } from '../../services/backup_restore';

interface BackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataRestored?: () => void;
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  isOpen,
  onClose,
  onDataRestored,
}) => {
  const [activeTab, setActiveTab] = useState<'backup' | 'recycle_bin'>('backup');
  const [recycleBin, setRecycleBin] = useState<DeletedItemRecord[]>([]);
  const [importStatus, setImportStatus] = useState<{ text: string; isError?: boolean; details?: string } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ fileName: string; json: any } | null>(null);
  const [pendingPurgeId, setPendingPurgeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      backupRestore.getRecycleBinAsync().then(setRecycleBin).catch(() => {
        setRecycleBin(backupRestore.getRecycleBin());
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExport = async () => {
    setBusy(true);
    setImportStatus(null);
    try {
      const backup = await backupRestore.exportFullBackupAsync();
      const a = document.createElement('a');
      a.href = backup.jsonBlobUrl;
      a.download = backup.filename;
      a.click();
      const totalStores = Object.keys(backup.stats).length;
      setImportStatus({
        text: `تم تصدير النسخة الاحتياطية المتماثلة (${totalStores} مخازن IndexedDB و localStorage) بنجاح.`,
      });
    } catch (err: any) {
      setImportStatus({ text: err?.message || 'تعذر تصدير النسخة الاحتياطية.', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result as string);
        if (!json || typeof json !== 'object') {
          setImportStatus({ text: 'ملف النسخة الاحتياطية غير صالح أو تالف.', isError: true });
          return;
        }
        setImportStatus(null);
        setPendingRestore({ fileName: file.name, json });
      } catch {
        setPendingRestore(null);
        setImportStatus({ text: 'ملف النسخة الاحتياطية غير صالح أو تالف.', isError: true });
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!pendingRestore) return;
    setBusy(true);
    try {
      const res = await backupRestore.importBackupAsync(pendingRestore.json);
      setPendingRestore(null);
      const summary = Object.entries(res.storeCounts)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' · ');
      setImportStatus({
        text: res.message,
        isError: !res.success,
        details: summary || undefined,
      });
      if (res.success) {
        const refreshed = await backupRestore.getRecycleBinAsync();
        setRecycleBin(refreshed);
        if (onDataRestored) onDataRestored();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreItem = (id: string) => {
    backupRestore.restoreFromRecycleBin(id);
    setRecycleBin(backupRestore.getRecycleBin());
    if (onDataRestored) onDataRestored();
  };

  const handlePurgeItem = (id: string) => {
    backupRestore.purgeRecycleBinItem(id);
    setRecycleBin(backupRestore.getRecycleBin());
    setPendingPurgeId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs text-right animate-in fade-in">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">النسخ الاحتياطي وسلة المحذوفات</h3>
              <span className="text-[11px] text-slate-400">حماية البيانات والتعافي من الكوارث</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`px-4 py-1.5 rounded-lg transition ${
              activeTab === 'backup' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            النسخ الاحتياطي والاستعادة
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recycle_bin')}
            className={`px-4 py-1.5 rounded-lg transition ${
              activeTab === 'recycle_bin' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            سلة المحذوفات ({recycleBin.length})
          </button>
        </div>

        {/* Tab 1: Backup & Restore */}
        {activeTab === 'backup' && (
          <div className="space-y-5">
            {importStatus && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  importStatus.isError
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {importStatus.isError ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span>{importStatus.text}</span>
                </div>
                {importStatus.details && (
                  <p className="text-[11px] opacity-85 font-mono" dir="ltr">
                    {importStatus.details}
                  </p>
                )}
              </div>
            )}

            {pendingRestore && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    تنبيه أمني: هل أنت متأكد من استعادة النسخة{' '}
                    <strong className="font-mono" dir="ltr">{pendingRestore.fileName}</strong>؟ سيتم دمج وتحديث جميع جداول IndexedDB وإعادة تسخين الذاكرة.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmImport}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                  >
                    تأكيد الاستعادة
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 font-bold text-[11px] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-900">تصدير نسخة احتياطية كاملة</h4>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  تنزيل ملف JSON متكامل يشمل كافة مخازن IndexedDB الثمانية وجداول وإعدادات المنصة المعتمدة.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExport}
                  className="w-full py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{busy ? 'جاري التصدير...' : 'تنزيل ملف النسخة الاحتياطية'}</span>
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-900">استعادة من ملف احتياطي</h4>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  استرجاع البيانات المحفوظة مسبقاً وتحديث الجداول بصورة فورية مع الحفاظ على الأمان.
                </p>
                <label className="w-full py-2.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs">
                  <Upload className="w-4 h-4 text-blue-600" />
                  <span>اختيار ملف JSON للاستعادة</span>
                  <input type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Recycle Bin (Soft Delete) */}
        {activeTab === 'recycle_bin' && (
          <div className="space-y-4">
            {recycleBin.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs">
                سلة المحذوفات فارغة حالياً. لا توجد سجلات محذوفة بانتظار الاسترجاع.
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2.5">
                {recycleBin.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <strong className="block text-slate-900">{item.title}</strong>
                        <span className="text-[10px] text-slate-400">
                          الجدول: {item.table} · حُذف بتاريخ: {new Date(item.deleted_at).toLocaleString('ar-SA')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRestoreItem(item.id)}
                          className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>استعادة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingPurgeId(item.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="حذف نهائي"
                          aria-label={`حذف نهائي ${item.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {pendingPurgeId === item.id && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-[11px] text-rose-900">
                        <span>تأكيد الحذف النهائي لهذا السجل؟ لا يمكن التراجع.</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePurgeItem(item.id)}
                            className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-bold"
                          >
                            حذف نهائي
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingPurgeId(null)}
                            className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-rose-800 font-bold"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
