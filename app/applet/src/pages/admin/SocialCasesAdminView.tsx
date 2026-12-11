/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة القضايا الاجتماعية وإصلاح ذات البين - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import {
  Plus,
  Shield,
  Users,
  Clock,
  AlertTriangle,
  FileText,
  CheckCircle2,
  HeartHandshake,
  Eye,
  X,
  Calendar,
  Check,
  RotateCcw,
  AlertCircle,
  Activity,
  History,
  Edit2,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { SocialCase, CaseStatus, CasePriority } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

export const SocialCasesAdminView: React.FC = () => {
  const [cases, setCases] = useState<SocialCase[]>(dbPhase2.getSocialCases());
  const [activeTab, setActiveTab] = useState<'cases' | 'mediation'>('cases');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedCase, setSelectedCase] = useState<SocialCase | null>(null);

  // New Case Form
  const [caseType, setCaseType] = useState('إصلاح أسري وتوافق');
  const [generalLocation, setGeneralLocation] = useState('الرياض');
  const [priority, setPriority] = useState<CasePriority>('medium');
  const [assignedOfficer, setAssignedOfficer] = useState('مصلح اجتماعي معتمد');
  const [notes, setNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  // Mediation modal session form
  const [sessionMinutes, setSessionMinutes] = useState('');
  const [sessionMediator, setSessionMediator] = useState('رئيس لجنة إصلاح ذات البين');
  const [sessionAgreement, setSessionAgreement] = useState('');

  // New Action Taken form
  const [newActionText, setNewActionText] = useState('');
  const [newActionBy, setNewActionBy] = useState('الباحث الميداني');

  const canManage =
    authService.hasRole('super_admin') ||
    authService.hasRole('platform_manager') ||
    authService.hasRole('department_head') ||
    authService.hasRole('social_researcher');

  const statusLabels: Record<CaseStatus, { text: string; bg: string; textCol: string }> = {
    new: { text: 'جديدة', bg: 'bg-blue-50', textCol: 'text-blue-700' },
    evaluation: { text: 'تقييم ودراسة', bg: 'bg-purple-50', textCol: 'text-purple-700' },
    processing: { text: 'قيد المعالجة', bg: 'bg-amber-50', textCol: 'text-amber-700' },
    mediation: { text: 'الوساطة والإصلاح', bg: 'bg-indigo-50', textCol: 'text-indigo-700' },
    pending_action: { text: 'انتظار إجراء', bg: 'bg-orange-50', textCol: 'text-orange-700' },
    resolved: { text: 'تمت المعالجة والتوافق', bg: 'bg-emerald-50', textCol: 'text-emerald-700' },
    closed: { text: 'مغلقة ومؤرشفة', bg: 'bg-slate-100', textCol: 'text-slate-700' },
  };

  const priorityLabels: Record<CasePriority, { text: string; col: string }> = {
    urgent: { text: 'عاجلة جداً', col: 'text-rose-700 bg-rose-50 border-rose-200' },
    high: { text: 'أولوية عالية', col: 'text-amber-700 bg-amber-50 border-amber-200' },
    medium: { text: 'أولوية متوسطة', col: 'text-blue-700 bg-blue-50 border-blue-200' },
    low: { text: 'أولوية عادية', col: 'text-slate-600 bg-slate-50 border-slate-200' },
  };

  const filtered = cases.filter((c) => {
    if (activeTab === 'mediation') {
      const hasMediation = (c.mediation && c.mediation.sessions.length > 0) || c.status === 'mediation';
      if (!hasMediation) return false;
    }
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    return true;
  });

  const handleCreateCase = (e: React.FormEvent) => {
    e.preventDefault();
    dbPhase2.saveSocialCase({
      type: caseType,
      general_location: generalLocation,
      priority,
      assigned_officer: assignedOfficer,
      notes,
      follow_up_date: followUpDate || undefined,
    });

    setCases(dbPhase2.getSocialCases());
    setShowNewModal(false);
    setNotes('');
    setFollowUpDate('');
  };

  // تغيير حالة القضية مباشرة
  const handleUpdateStatus = (c: SocialCase, newStatus: CaseStatus) => {
    const now = new Date().toISOString().split('T')[0];
    const actions = c.actions_taken || [];
    const updated = dbPhase2.saveSocialCase({
      ...c,
      status: newStatus,
      actions_taken: [
        ...actions,
        {
          date: now,
          action: `تحديث حالة القضية رسمياً إلى [${statusLabels[newStatus].text}]`,
          by: authService.getState().user?.full_name || 'مسؤول النظام',
        },
      ],
    });

    setCases(dbPhase2.getSocialCases());
    setSelectedCase(updated);
  };

  // إضافة إجراء أو متابعة جديدة
  const handleAddAction = (c: SocialCase) => {
    if (!newActionText.trim()) return;
    const now = new Date().toISOString().split('T')[0];
    const actions = c.actions_taken || [];
    const updated = dbPhase2.saveSocialCase({
      ...c,
      actions_taken: [
        ...actions,
        {
          date: now,
          action: newActionText.trim(),
          by: newActionBy.trim() || 'الباحث الاجتماعي',
        },
      ],
    });

    setCases(dbPhase2.getSocialCases());
    setSelectedCase(updated);
    setNewActionText('');
  };

  // إضافة محضر جلسة صلح
  const handleAddMediationSession = (c: SocialCase) => {
    if (!sessionMinutes.trim()) return;
    const now = new Date().toISOString().split('T')[0];
    const sessions = c.mediation?.sessions || [];
    const agreements = c.mediation?.agreements || [];
    const agreementsStatus = c.mediation?.agreements_status || [];

    const newAgreements = sessionAgreement ? [...agreements, sessionAgreement] : agreements;
    const newAgreementsStatus = sessionAgreement
      ? [...agreementsStatus, { text: sessionAgreement, status: 'in_progress' as const }]
      : agreementsStatus;

    const updatedMediation = {
      sessions: [
        ...sessions,
        {
          date: now,
          minutes: sessionMinutes,
          mediator: sessionMediator,
          outcome: sessionAgreement || 'تم انعقاد الجلسة وتقريب وجهات النظر واستكمال المتابعة',
        },
      ],
      agreements: newAgreements,
      agreements_status: newAgreementsStatus,
      final_result: sessionAgreement ? 'تم التوصل إلى اتفاق صلح مبدئي' : undefined,
    };

    const actions = c.actions_taken || [];
    const updated = dbPhase2.saveSocialCase({
      ...c,
      status: sessionAgreement ? 'resolved' : 'mediation',
      mediation: updatedMediation,
      actions_taken: [
        ...actions,
        {
          date: now,
          action: `عقد جلسة صلح برئاسة (${sessionMediator})${sessionAgreement ? ' والتوصل إلى اتفاق' : ''}`,
          by: sessionMediator,
        },
      ],
    });

    setCases(dbPhase2.getSocialCases());
    setSelectedCase(updated);
    setSessionMinutes('');
    setSessionAgreement('');
  };

  // تحديث حالة تنفيذ أحد بنود الاتفاق
  const handleToggleAgreementStatus = (c: SocialCase, agreementIdx: number, newStatus: 'in_progress' | 'fulfilled' | 'stalled') => {
    if (!c.mediation?.agreements_status) return;
    const updatedStatus = [...c.mediation.agreements_status];
    if (updatedStatus[agreementIdx]) {
      updatedStatus[agreementIdx].status = newStatus;
    }

    const updated = dbPhase2.saveSocialCase({
      ...c,
      mediation: {
        ...c.mediation,
        agreements_status: updatedStatus,
      },
    });

    setCases(dbPhase2.getSocialCases());
    setSelectedCase(updated);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">القضايا الاجتماعية وإصلاح ذات البين</h2>
          <p className="text-xs text-slate-500 mt-1">
            إدارة ودراسة الحالات الاجتماعية بسرية تامة، وجدولة جلسات الوساطة ومحاضر الاتفاقات ومتابعة تنفيذها.
          </p>
        </div>

        {canManage && (
          <button
            onClick={() => setShowNewModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>قيد قضية جديدة</span>
          </button>
        )}
      </div>

      {/* Tabs and Status Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200">
        <div className="flex gap-2 p-1 bg-slate-100 rounded-xl">
          <button
            onClick={() => setActiveTab('cases')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
              activeTab === 'cases' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            كافة القضايا الاجتماعية ({cases.length})
          </button>
          <button
            onClick={() => setActiveTab('mediation')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
              activeTab === 'mediation' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            لجنة إصلاح ذات البين ({cases.filter((c) => (c.mediation && c.mediation.sessions.length > 0) || c.status === 'mediation').length})
          </button>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white text-slate-700"
        >
          <option value="all">كافة الحالات</option>
          <option value="new">جديدة</option>
          <option value="evaluation">تقييم ودراسة</option>
          <option value="processing">قيد المعالجة</option>
          <option value="mediation">الوساطة والإصلاح</option>
          <option value="pending_action">انتظار إجراء</option>
          <option value="resolved">تمت المعالجة والتوافق</option>
          <option value="closed">مغلقة ومؤرشفة</option>
        </select>
      </div>

      {/* Cases List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={HeartHandshake}
          title="لا توجد قضايا اجتماعية مسجلة حاليًا"
          description="النظام محمي ومعد لقيد القضايا المحالة ودراستها وفق سرية تامة ومعايير الإصلاح المؤسسي."
          actionText={canManage ? 'قيد أول قضية' : undefined}
          onAction={() => setShowNewModal(true)}
          className="bg-white py-16"
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                <tr>
                  <th className="py-3.5 px-4">رقم القضية</th>
                  <th className="py-3.5 px-4">نوع القضية</th>
                  <th className="py-3.5 px-4">الموقع العام</th>
                  <th className="py-3.5 px-4">الأولوية</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4">المسؤول</th>
                  <th className="py-3.5 px-4">تاريخ القيد</th>
                  <th className="py-3.5 px-4">موعد المتابعة</th>
                  <th className="py-3.5 px-4 text-center">الملف والمحاضر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filtered.map((c) => {
                  const st = statusLabels[c.status];
                  const pr = priorityLabels[c.priority];
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900" dir="ltr">
                        {c.case_number}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">{c.type}</td>
                      <td className="py-3.5 px-4 text-slate-500">{c.general_location}</td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pr.col}`}>
                          {pr.text}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${st.bg} ${st.textCol}`}>
                          {st.text}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{c.assigned_officer}</td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400" dir="ltr">
                        {c.start_date}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                        {c.follow_up_date || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => setSelectedCase(c)}
                          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg mx-auto transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>الملف والمحاضر</span>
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

      {/* Modal: New Case */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl text-right">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3">قيد قضية اجتماعية جديدة</h3>
            <form onSubmit={handleCreateCase} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نوع القضية *</label>
                <input
                  type="text"
                  required
                  value={caseType}
                  onChange={(e) => setCaseType(e.target.value)}
                  placeholder="مثال: إصلاح أسري، نزاع مجتمعي، دعم رعاية"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الموقع العام</label>
                  <input
                    type="text"
                    value={generalLocation}
                    onChange={(e) => setGeneralLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الأولوية</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as CasePriority)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="urgent">عاجلة جداً</option>
                    <option value="high">أولوية عالية</option>
                    <option value="medium">أولوية متوسطة</option>
                    <option value="low">أولوية عادية</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المصلح أو الباحث المسؤول</label>
                  <input
                    type="text"
                    value={assignedOfficer}
                    onChange={(e) => setAssignedOfficer(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">موعد المتابعة الميدانية</label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات ووقائع أولية (سرية)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ملاحظات الباحث الاجتماعي..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition shadow-xs"
                >
                  قيد القضية في السجل
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Case File & Full Lifecycle Details */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-3xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    ملف القضية: {selectedCase.case_number}
                  </h3>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${priorityLabels[selectedCase.priority].col}`}>
                    {priorityLabels[selectedCase.priority].text}
                  </span>
                </div>
                <span className="text-xs text-slate-500">{selectedCase.type} — {selectedCase.general_location}</span>
              </div>
              <button onClick={() => setSelectedCase(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Case Details & Status Advance Bar */}
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-blue-50/70 border border-blue-100 rounded-2xl">
                <div>
                  <span className="text-[10px] text-blue-600 block font-bold">الحالة الإجرائية الحالية:</span>
                  <span className="text-sm font-black text-blue-900">{statusLabels[selectedCase.status].text}</span>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-600">تحديث الحالة:</span>
                    <select
                      value={selectedCase.status}
                      onChange={(e) => handleUpdateStatus(selectedCase, e.target.value as CaseStatus)}
                      className="px-3 py-1.5 text-xs rounded-xl border border-blue-300 font-bold bg-white text-blue-900 shadow-xs cursor-pointer"
                    >
                      <option value="new">جديدة</option>
                      <option value="evaluation">تقييم ودراسة</option>
                      <option value="processing">قيد المعالجة</option>
                      <option value="mediation">الوساطة والإصلاح</option>
                      <option value="pending_action">انتظار إجراء</option>
                      <option value="resolved">تمت المعالجة والتوافق</option>
                      <option value="closed">مغلقة ومؤرشفة</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Info Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px]">المسؤول المباشر:</span>
                  <strong>{selectedCase.assigned_officer}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">تاريخ القيد:</span>
                  <strong className="font-mono">{selectedCase.start_date}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">موعد المتابعة:</span>
                  <strong className="font-mono">{selectedCase.follow_up_date || 'غير محدد'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">فريق العمل:</span>
                  <span>{selectedCase.team?.join('، ') || 'المصلح المعتمد'}</span>
                </div>
              </div>

              {/* Confidential Notes */}
              {selectedCase.notes && (
                <div className="p-3 bg-amber-50/60 border border-amber-100 rounded-xl">
                  <span className="font-bold text-amber-900 block mb-1 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-amber-700" />
                    <span>وقائع وملاحظات الملف (سرية مهنية):</span>
                  </span>
                  <p className="text-amber-800 leading-relaxed">{selectedCase.notes}</p>
                </div>
              )}

              {/* Mediation Sessions & Agreements Section */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-4">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-indigo-600" />
                  <span>محاضر جلسات الوساطة وبنود التوافق</span>
                </h4>

                {(!selectedCase.mediation?.sessions || selectedCase.mediation.sessions.length === 0) ? (
                  <p className="text-slate-400 py-3 text-center text-xs">لا توجد جلسات إصلاح مدونة حتى الآن في هذه القضية.</p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedCase.mediation.sessions.map((sess, idx) => (
                      <div key={idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="flex justify-between font-bold text-slate-800 mb-1">
                          <span>جلسة رقم {idx + 1} — المصلح: {sess.mediator}</span>
                          <span className="font-mono text-slate-400 text-[11px]">{sess.date}</span>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{sess.minutes}</p>
                        {sess.outcome && (
                          <span className="inline-block mt-2 text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                            النتيجة: {sess.outcome}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Agreements Execution Tracking */}
                {selectedCase.mediation?.agreements && selectedCase.mediation.agreements.length > 0 && (
                  <div className="mt-3 p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl space-y-2">
                    <span className="font-bold text-indigo-900 block text-[11px]">متابعة بنود الاتفاق والتوافق:</span>
                    <div className="space-y-1.5">
                      {selectedCase.mediation.agreements.map((agr, idx) => {
                        const statusObj = selectedCase.mediation?.agreements_status?.[idx];
                        const curStatus = statusObj?.status || 'in_progress';
                        return (
                          <div key={idx} className="flex items-center justify-between bg-white p-2 rounded-lg border border-indigo-100 text-xs">
                            <span className="text-slate-800 font-medium">{agr}</span>
                            {canManage && (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleToggleAgreementStatus(selectedCase, idx, 'fulfilled')}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    curStatus === 'fulfilled' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-emerald-50'
                                  }`}
                                  title="تم الالتزام به"
                                >
                                  منفّذ
                                </button>
                                <button
                                  onClick={() => handleToggleAgreementStatus(selectedCase, idx, 'in_progress')}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    curStatus === 'in_progress' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-amber-50'
                                  }`}
                                  title="قيد المتابعة"
                                >
                                  قيد المتابعة
                                </button>
                                <button
                                  onClick={() => handleToggleAgreementStatus(selectedCase, idx, 'stalled')}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    curStatus === 'stalled' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-rose-50'
                                  }`}
                                  title="تعثر التنفيذ"
                                >
                                  تعثر
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Add new session form */}
                {canManage && (
                  <div className="pt-3 border-t space-y-2">
                    <span className="text-[11px] font-bold text-slate-700 block">تدوين محضر جلسة صلح جديدة:</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={sessionMediator}
                        onChange={(e) => setSessionMediator(e.target.value)}
                        placeholder="اسم المصلح أو رئيس الجلسة"
                        className="px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                      <input
                        type="text"
                        value={sessionAgreement}
                        onChange={(e) => setSessionAgreement(e.target.value)}
                        placeholder="بند الاتفاق الصادر عن الجلسة (إن وُجد)"
                        className="px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={sessionMinutes}
                      onChange={(e) => setSessionMinutes(e.target.value)}
                      placeholder="وقائع الجلسة ونقاط الحوار وتقريب وجهات النظر..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                    />
                    <button
                      onClick={() => handleAddMediationSession(selectedCase)}
                      className="px-4 py-2 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl transition cursor-pointer"
                    >
                      توثيق محضر الجلسة والاتفاق
                    </button>
                  </div>
                )}
              </div>

              {/* Integrated Chronological Timeline (السجل الزمني المتسلسل للأحداث) */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white">
                <h4 className="text-xs font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600" />
                  <span>السجل الزمني للأحداث والإجراءات الميدانية</span>
                </h4>

                <div className="space-y-2 relative border-r-2 border-slate-200 pr-3 mr-2">
                  {/* Creation event */}
                  <div className="relative">
                    <span className="w-2.5 h-2.5 bg-blue-600 rounded-full absolute -right-[17px] top-1"></span>
                    <div className="text-[11px]">
                      <span className="font-mono text-slate-400 block">{selectedCase.start_date}</span>
                      <strong className="text-slate-800">قيد الحالة لأول مرة:</strong> {selectedCase.type} في {selectedCase.general_location}
                    </div>
                  </div>

                  {/* Actions Taken events */}
                  {selectedCase.actions_taken?.map((act, idx) => (
                    <div key={idx} className="relative pt-2">
                      <span className="w-2.5 h-2.5 bg-amber-500 rounded-full absolute -right-[17px] top-3"></span>
                      <div className="text-[11px]">
                        <span className="font-mono text-slate-400 block">{act.date} (بواسطة: {act.by})</span>
                        <p className="text-slate-700">{act.action}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add new action form */}
                {canManage && (
                  <div className="mt-4 pt-3 border-t flex items-center gap-2">
                    <input
                      type="text"
                      value={newActionText}
                      onChange={(e) => setNewActionText(e.target.value)}
                      placeholder="تدوين إجراء أو تحديث متابعة..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                    />
                    <input
                      type="text"
                      value={newActionBy}
                      onChange={(e) => setNewActionBy(e.target.value)}
                      placeholder="اسم المنفذ"
                      className="w-32 px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                    />
                    <button
                      onClick={() => handleAddAction(selectedCase)}
                      className="px-3.5 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition"
                    >
                      إضافة إجراء
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedCase(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                إغلاق الملف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
