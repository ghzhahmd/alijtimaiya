/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * سجل العمليات والتدقيق (Audit Logs) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import { History, Search, Filter, ShieldCheck, Eye, X } from 'lucide-react';
import { dbService } from '../../services/db';
import { AuditLog } from '../../types/database';
import { EmptyState } from '../../components/EmptyState';

export const AuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>(dbService.getAuditLogs());
  const [filterAction, setFilterAction] = useState<string>('all');
  const [filterEntity, setFilterEntity] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const filteredLogs = logs.filter((log) => {
    if (filterAction !== 'all' && log.action !== filterAction) return false;
    if (filterEntity !== 'all' && log.entity_type !== filterEntity) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        log.user_email?.toLowerCase().includes(q) ||
        log.entity_name?.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const actionLabels: Record<AuditLog['action'], { text: string; color: string }> = {
    login: { text: 'تسجيل دخول', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    logout: { text: 'تسجيل خروج', color: 'bg-slate-100 text-slate-700 border-slate-200' },
    create: { text: 'إنشاء عنصر', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    update: { text: 'تعديل عنصر', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    delete: { text: 'حذف عنصر', color: 'bg-rose-50 text-rose-700 border-rose-200' },
    publish: { text: 'نشر', color: 'bg-purple-50 text-purple-700 border-purple-200' },
    restore: { text: 'استعادة إصدار', color: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
    change_role: { text: 'تغيير صلاحية', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    setting_update: { text: 'تحديث إعدادات', color: 'bg-orange-50 text-orange-700 border-orange-200' },
    ban_user: { text: 'حظر مستخدم', color: 'bg-rose-100 text-rose-800 border-rose-300' },
    unban_user: { text: 'إلغاء حظر مستخدم', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
    export: { text: 'تصدير بيانات', color: 'bg-blue-100 text-blue-800 border-blue-300' },
    import: { text: 'استيراد بيانات', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-black text-slate-900">سجل العمليات والتدقيق (Audit Trail)</h2>
        <p className="text-xs text-slate-500 mt-1">
          تسجيل موثق وغير قابل للتعديل لكافة الإجراءات الإدارية والمصادقة والتغييرات المطبقة.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالمستخدم، العنصر، أو الإجراء..."
            className="w-full pl-3 pr-9 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-medium bg-white"
          >
            <option value="all">كافة أنواع العمليات</option>
            <option value="create">إنشاء</option>
            <option value="update">تعديل</option>
            <option value="delete">حذف</option>
            <option value="login">تسجيل دخول</option>
            <option value="restore">استعادة</option>
            <option value="change_role">تغيير صلاحية</option>
          </select>

          <select
            value={filterEntity}
            onChange={(e) => setFilterEntity(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-medium bg-white"
          >
            <option value="all">كافة الكيانات</option>
            <option value="page">صفحة</option>
            <option value="media">وسائط</option>
            <option value="menu">قائمة</option>
            <option value="setting">إعدادات</option>
            <option value="role">أدوار</option>
            <option value="auth">مصادقة</option>
          </select>
        </div>
      </div>

      {/* Audit Logs Table */}
      {filteredLogs.length === 0 ? (
        <EmptyState
          icon={History}
          description="لا توجد سجلات عمليات مطابقة لمعايير البحث."
          className="bg-white py-14"
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                <tr>
                  <th className="py-3.5 px-4">نوع العملية</th>
                  <th className="py-3.5 px-4">العنصر / الكيان</th>
                  <th className="py-3.5 px-4">المستخدم المنفذ</th>
                  <th className="py-3.5 px-4">التاريخ والوقت</th>
                  <th className="py-3.5 px-4 text-center">النتيجة</th>
                  <th className="py-3.5 px-4 text-center">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredLogs.map((log) => {
                  const actionInfo = actionLabels[log.action] || {
                    text: log.action,
                    color: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${actionInfo.color}`}
                        >
                          {actionInfo.text}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div>
                          <span className="font-bold text-slate-900 block">
                            {log.entity_name || log.entity_type}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            الكيان: {log.entity_type}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600" dir="ltr">
                        {log.user_email || 'نظام آلي'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500" dir="ltr">
                        {new Date(log.created_at).toLocaleString('ar-SA')}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          <span>ناجحة</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                          title="عرض تفاصيل العملية"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl p-6 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">تفاصيل العملية في سجل التدقيق</h3>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-50">
                <span className="text-slate-500">معرف العملية:</span>
                <span className="font-mono text-slate-800">{selectedLog.id}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-50">
                <span className="text-slate-500">المستخدم:</span>
                <span className="font-mono text-slate-800">{selectedLog.user_email}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-50">
                <span className="text-slate-500">نوع العملية:</span>
                <span className="font-bold text-slate-800">{selectedLog.action}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-50">
                <span className="text-slate-500">الكيان المستهدف:</span>
                <span className="font-bold text-slate-800">{selectedLog.entity_name} ({selectedLog.entity_type})</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-50">
                <span className="text-slate-500">التوقيت:</span>
                <span className="font-mono" dir="ltr">{new Date(selectedLog.created_at).toLocaleString('ar-SA')}</span>
              </div>

              {selectedLog.details && (
                <div className="mt-3">
                  <span className="text-slate-500 block mb-1">البيانات الإضافية (JSON Payload):</span>
                  <pre
                    className="p-3 rounded-xl bg-[#05276b] border border-blue-400/25 text-emerald-300 text-[10px] font-mono overflow-x-auto text-left"
                    dir="ltr"
                  >
                    {JSON.stringify(selectedLog.details, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
