/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة القضايا الاجتماعية وإصلاح ذات البين - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import { Plus, HeartHandshake, Eye, X, Search, FileText, Share2, Upload, Loader2 } from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { SocialCase, CaseStatus, CasePriority } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { sanitizeSafeFileUrl } from '../../utils/safeUrl';

export const SocialCasesAdminView: React.FC = () => {
  const [cases, setCases] = useState<SocialCase[]>(() => dbPhase2.getSocialCases());
  const [activeTab, setActiveTab] = useState<'cases' | 'mediation'>('cases');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedCase, setSelectedCase] = useState<SocialCase | null>(null);
  const [caseUpdateNote, setCaseUpdateNote] = useState('');

  // New Case Form
  const [caseType, setCaseType] = useState('إصلاح أسري وتوافق');
  const [generalLocation, setGeneralLocation] = useState('مأرب');
  const [priority, setPriority] = useState<CasePriority>('medium');
  const [assignedOfficer, setAssignedOfficer] = useState('مصلح اجتماعي معتمد');
  const [notes, setNotes] = useState('');

  // Mediation modal session form
  const [sessionMinutes, setSessionMinutes] = useState('');
  const [sessionMediator] = useState('رئيس لجنة إصلاح ذات البين');
  const [sessionAgreement, setSessionAgreement] = useState('');
  const [outcomeStatus, setOutcomeStatus] = useState<'successful' | 'partial' | 'unresolved'>('successful');

  // Document & Referral forms (inside existing detail modal)
  const [docTitle, setDocTitle] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [docConfidential, setDocConfidential] = useState(false);
  const [referralEntityId, setReferralEntityId] = useState('');
  const [referralEntityName, setReferralEntityName] = useState('');
  const [referralReason, setReferralReason] = useState('');
  const [uploadingCaseDoc, setUploadingCaseDoc] = useState(false);
  const [isCreatingCase, setIsCreatingCase] = useState(false);
  const [isSubmittingSession, setIsSubmittingSession] = useState(false);
  const [isSubmittingUpdate, setIsSubmittingUpdate] = useState(false);
  const [isSubmittingDoc, setIsSubmittingDoc] = useState(false);
  const [isSubmittingReferral, setIsSubmittingReferral] = useState(false);
  const [caseFormError, setCaseFormError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [, setMetaVersion] = useState(0);

  const canManage = authService.hasRole('super_admin') || authService.hasRole('department_head') || authService.hasRole('social_researcher');

  const statusLabels: Record<CaseStatus, { text: string; bg: string; textCol: string }> = {
    new: { text: 'جديدة', bg: 'bg-blue-50', textCol: 'text-blue-700' },
    evaluation: { text: 'تقييم ودراسة', bg: 'bg-purple-50', textCol: 'text-purple-700' },
    processing: { text: 'قيد المعالجة (دراسة)', bg: 'bg-amber-50', textCol: 'text-amber-700' },
    mediation: { text: 'الوساطة والإصلاح', bg: 'bg-indigo-50', textCol: 'text-indigo-700' },
    pending_action: { text: 'انتظار إجراء / محالة', bg: 'bg-orange-50', textCol: 'text-orange-700' },
    resolved: { text: 'تمت المعالجة والتوافق', bg: 'bg-emerald-50', textCol: 'text-emerald-700' },
    closed: { text: 'مغلقة ومؤرشفة', bg: 'bg-slate-100', textCol: 'text-slate-700' },
  };

  const priorityLabels: Record<CasePriority, { text: string; col: string }> = {
    urgent: { text: 'عاجلة جداً', col: 'text-rose-700 bg-rose-50 border-rose-200' },
    high: { text: 'أولوية عالية', col: 'text-amber-700 bg-amber-50 border-amber-200' },
    medium: { text: 'أولوية متوسطة', col: 'text-blue-700 bg-blue-50 border-blue-200' },
    low: { text: 'أولوية عادية', col: 'text-slate-600 bg-slate-50 border-slate-200' },
  };

  useEffect(() => {
    dbPhase2.syncAllFromSupabase().then(() => {
      setCases(dbPhase2.getSocialCases());
    }).catch(() => {});
  }, []);

  const filtered = cases.filter((c) => {
    if (activeTab === 'mediation' && c.status !== 'mediation' && (!c.mediation || c.mediation.sessions.length === 0)) {
      return false;
    }
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        (c.case_number || '').toLowerCase().includes(q) ||
        (c.type || '').toLowerCase().includes(q) ||
        (c.general_location || '').toLowerCase().includes(q) ||
        (c.assigned_officer || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingCase) return;
    if (!caseType.trim()) {
      setCaseFormError('يرجى إدخال نوع القضية.');
      return;
    }
    setCaseFormError(null);
    setIsCreatingCase(true);
    try {
      const { syncedToCloud } = await dbPhase2.saveSocialCaseAsync({
        type: caseType.trim(),
        general_location: generalLocation,
        priority,
        assigned_officer: assignedOfficer,
        notes,
      });

      setCases(dbPhase2.getSocialCases());
      setShowNewModal(false);
      setNotes('');
      setActionNotice(
        syncedToCloud
          ? { text: 'تم قيد القضية الاجتماعية ومزامنتها مع Supabase بنجاح.' }
          : { text: 'تم قيد القضية محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
    } catch (err: any) {
      setCaseFormError(err?.message || 'حدث خطأ أثناء قيد القضية. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsCreatingCase(false);
    }
  };

  const handleAddMediationSession = async (c: SocialCase) => {
    if (!sessionMinutes.trim() || isSubmittingSession) return;
    setIsSubmittingSession(true);
    try {
      const now = new Date().toISOString().split('T')[0];

      const sessionSynced = await dbPhase2.addMediationSessionAsync(c.id, {
        date: now,
        mediator: sessionMediator,
        minutes: sessionMinutes.trim(),
        outcome: sessionAgreement.trim() || 'تم انعقاد الجلسة وتقريب وجهات النظر',
      });

      let outcomeSynced = true;
      if (sessionAgreement.trim()) {
        outcomeSynced = await dbPhase2.saveMediationOutcomeAsync(c.id, sessionAgreement.trim(), outcomeStatus);
      }

      const updatedList = dbPhase2.getSocialCases();
      setCases(updatedList);
      setSelectedCase(updatedList.find((x) => x.id === c.id) || null);
      setSessionMinutes('');
      setSessionAgreement('');
      const allSynced = sessionSynced && outcomeSynced;
      setActionNotice(
        allSynced
          ? { text: 'تم توثيق محضر جلسة الإصلاح ومزامنته مع السحابة.' }
          : { text: 'تم حفظ المحضر محلياً، وتعذرت المزامنة السحابية الفورية.', isError: true }
      );
    } catch (err: any) {
      setActionNotice({ text: err?.message || 'تعذر توثيق محضر الجلسة حالياً.', isError: true });
    } finally {
      setIsSubmittingSession(false);
    }
  };

  const handleAddCaseUpdate = async (c: SocialCase) => {
    if (!caseUpdateNote.trim() || isSubmittingUpdate) return;
    setIsSubmittingUpdate(true);
    try {
      const synced = await dbPhase2.addCaseUpdateAsync(c.id, caseUpdateNote.trim(), c.assigned_officer || 'الباحث المختص');
      const updatedList = dbPhase2.getSocialCases();
      setCases(updatedList);
      setSelectedCase(updatedList.find((x) => x.id === c.id) || null);
      setCaseUpdateNote('');
      setActionNotice(
        synced
          ? { text: 'تم تسجيل إجراء المتابعة ومزامنته في Supabase.' }
          : { text: 'تم حفظ الإجراء محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
    } catch (err: any) {
      setActionNotice({ text: err?.message || 'تعذر تسجيل إجراء المتابعة حالياً.', isError: true });
    } finally {
      setIsSubmittingUpdate(false);
    }
  };

  const handleUploadCaseDocumentFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCaseDoc(true);
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setDocUrl(res.url);
        if (!docTitle.trim()) {
          setDocTitle(file.name.replace(/\.[^/.]+$/, ''));
        }
        setActionNotice({ text: res.message || 'تم رفع المرفق بنجاح.' });
      } else {
        setActionNotice({ text: res.message || 'تعذر رفع الملف، يمكنك إدخال الرابط المباشر يدوياً.', isError: true });
      }
    } finally {
      setUploadingCaseDoc(false);
      e.target.value = '';
    }
  };

  const handleAddCaseDocument = async (c: SocialCase) => {
    if (!docTitle.trim() || !docUrl.trim() || isSubmittingDoc) return;
    const safeUrl = sanitizeSafeFileUrl(docUrl.trim());
    if (!safeUrl) {
      setActionNotice({ text: 'رابط الوثيقة غير صالح. يرجى إدخال رابط يبدأ بـ https:// أو رفع الملف.', isError: true });
      return;
    }
    setIsSubmittingDoc(true);
    try {
      const synced = await dbPhase2.addCaseDocumentAsync(c.id, docTitle.trim(), safeUrl, docConfidential ? 'confidential' : 'report');
      setDocTitle('');
      setDocUrl('');
      setDocConfidential(false);
      setMetaVersion((v) => v + 1);
      setActionNotice(
        synced
          ? { text: 'تم إرفاق وثيقة القضية ومزامنتها في Supabase.' }
          : { text: 'تم حفظ الوثيقة محلياً، وتعذرت المزامنة السحابية الفورية.', isError: true }
      );
    } catch (err: any) {
      setActionNotice({ text: err?.message || 'تعذر إرفاق الوثيقة حالياً.', isError: true });
    } finally {
      setIsSubmittingDoc(false);
    }
  };

  const handleAddCaseReferral = async (c: SocialCase) => {
    if (isSubmittingReferral) return;
    const communityEntities = dbPhase2.getCommunityDirectory();
    const matched = communityEntities.find((e) => e.id === referralEntityId);
    const entityName = (matched?.name || referralEntityName).trim();
    if (!entityName) return;
    setIsSubmittingReferral(true);
    try {
      const synced = await dbPhase2.addCaseReferralAsync(c.id, entityName, matched?.id, referralReason.trim());
      setReferralEntityId('');
      setReferralEntityName('');
      setReferralReason('');
      setMetaVersion((v) => v + 1);
      setActionNotice(
        synced
          ? { text: 'تم توثيق الإحالة ومزامنتها مع Supabase.' }
          : { text: 'تم حفظ الإحالة محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
    } catch (err: any) {
      setActionNotice({ text: err?.message || 'تعذر تسجيل الإحالة حالياً.', isError: true });
    } finally {
      setIsSubmittingReferral(false);
    }
  };

  const handleChangeCaseStatus = async (c: SocialCase, nextStatus: CaseStatus) => {
    const { socialCase, syncedToCloud } = await dbPhase2.saveSocialCaseAsync({ ...c, status: nextStatus });
    const updatedList = dbPhase2.getSocialCases();
    setCases(updatedList);
    setSelectedCase(socialCase);
    setActionNotice(
      syncedToCloud
        ? { text: 'تم تحديث حالة القضية ومزامنتها في Supabase.' }
        : { text: 'تم تحديث الحالة محلياً، وتعذرت المزامنة السحابية الفورية.', isError: true }
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">القضايا الاجتماعية وإصلاح ذات البين</h2>
          <p className="text-xs text-slate-500 mt-1">
            إدارة ودراسة الحالات الاجتماعية، جلسات الوساطة والإصلاح الأسري، ومحاضر الاتفاقات المعتمدة.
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

      {actionNotice && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold ${
            actionNotice.isError
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {actionNotice.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit max-w-full overflow-x-auto">
        <button
          onClick={() => setActiveTab('cases')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap ${
            activeTab === 'cases' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          كافة القضايا الاجتماعية ({cases.length})
        </button>
        <button
          onClick={() => setActiveTab('mediation')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap ${
            activeTab === 'mediation' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          لجنة إصلاح ذات البين ({cases.filter((c) => c.mediation && c.mediation.sessions.length > 0).length})
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم القضية، النوع، الموقع، أو الباحث..."
            className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-300"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
        >
          <option value="all">جميع الحالات</option>
          {Object.entries(statusLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v.text}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
        >
          <option value="all">جميع الأولويات</option>
          {Object.entries(priorityLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v.text}
            </option>
          ))}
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
                  <th className="py-3.5 px-4 text-center">التفاصيل والإصلاح</th>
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
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => setSelectedCase(c)}
                          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg mx-auto"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3">قيد قضية اجتماعية جديدة</h3>
            <form onSubmit={handleCreateCase} className="space-y-3.5">
              {caseFormError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                  {caseFormError}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نوع القضية *</label>
                <input
                  type="text"
                  required
                  value={caseType}
                  onChange={(e) => setCaseType(e.target.value)}
                  placeholder="مثال: نزاع أسري، دعم اجتماعي، رعاية أيتام"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الباحث أو المصلح المسؤول</label>
                <input
                  type="text"
                  value={assignedOfficer}
                  onChange={(e) => setAssignedOfficer(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات أولية (سرية)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  disabled={isCreatingCase}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {isCreatingCase ? 'جاري القيد...' : 'قيد القضية في السجل'}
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

      {/* Modal: Case File & Mediation Sessions Details */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ملف القضية: {selectedCase.case_number}
                </h3>
                <span className="text-xs text-slate-500">{selectedCase.type}</span>
              </div>
              <button onClick={() => setSelectedCase(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Case Details */}
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px]">الحالة الحالية:</span>
                  <strong className="text-blue-700">{statusLabels[selectedCase.status].text}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">الأولوية:</span>
                  <strong className="text-rose-700">{priorityLabels[selectedCase.priority].text}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">المسؤول:</span>
                  <strong>{selectedCase.assigned_officer}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">تاريخ القيد:</span>
                  <strong className="font-mono">{selectedCase.start_date}</strong>
                </div>
              </div>

              {selectedCase.notes && (
                <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-2xl">
                  <span className="text-[11px] font-bold text-amber-900 block mb-1">الملاحظات الأولية والملخص السري:</span>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{selectedCase.notes}</p>
                </div>
              )}

              {/* Mediation Sessions Section */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white">
                <h4 className="text-xs font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-blue-600" />
                  <span>جلسات إصلاح ذات البين ومحاضر التوافق</span>
                </h4>

                {(!selectedCase.mediation?.sessions || selectedCase.mediation.sessions.length === 0) ? (
                  <p className="text-slate-400 py-3 text-center">لا توجد جلسات إصلاح مدونة حتى الآن.</p>
                ) : (
                  <div className="space-y-2 mb-4">
                    {selectedCase.mediation.sessions.map((sess, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                        <div className="flex justify-between font-bold text-slate-800 mb-1">
                          <span>جلسة رقم {idx + 1} - المصلح: {sess.mediator}</span>
                          <span className="font-mono text-slate-400">{sess.date}</span>
                        </div>
                        <p className="text-slate-600 whitespace-pre-wrap">{sess.minutes}</p>
                        {sess.outcome && (
                          <span className="inline-block mt-2 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                            النتيجة: {sess.outcome}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Add new session form */}
                {canManage && (
                  <div className="pt-3 border-t space-y-2">
                    <span className="text-[11px] font-bold text-slate-700 block">تدوين محضر جلسة جديدة:</span>
                    <textarea
                      rows={2}
                      value={sessionMinutes}
                      onChange={(e) => setSessionMinutes(e.target.value)}
                      placeholder="وقائع الجلسة ونقاط الحوار وتقريب وجهات النظر..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={sessionAgreement}
                        onChange={(e) => setSessionAgreement(e.target.value)}
                        placeholder="بنود الاتفاق أو التوافق النهائي (إن وُجد)"
                        className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-300"
                      />
                      <select
                        value={outcomeStatus}
                        onChange={(e) => setOutcomeStatus(e.target.value as 'successful' | 'partial' | 'unresolved')}
                        className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                      >
                        <option value="successful">صلح مكتمل</option>
                        <option value="partial">اتفاق جزئي</option>
                        <option value="unresolved">تعذر التوصل</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={isSubmittingSession}
                      onClick={() => handleAddMediationSession(selectedCase)}
                      className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                    >
                      {isSubmittingSession ? 'جاري التوثيق...' : 'توثيق محضر الجلسة'}
                    </button>
                  </div>
                )}
              </div>

              {/* Actions Taken / Updates Timeline */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">تحديث حالة القضية وسجل المتابعة:</span>
                  {canManage && (
                    <select
                      value={selectedCase.status}
                      onChange={(e) => handleChangeCaseStatus(selectedCase, e.target.value as CaseStatus)}
                      className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                    >
                      {Object.entries(statusLabels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.text}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {(() => {
                  const updates = dbPhase2.getCaseUpdates(selectedCase.id);
                  const items = updates.length > 0
                    ? updates.map((u: any) => ({
                        date: String(u.created_at || '').slice(0, 10),
                        action: u.action_taken,
                        by: u.officer_name || 'الباحث المختص',
                      }))
                    : selectedCase.actions_taken || [];
                  return items.length > 0 ? (
                    <div className="space-y-1.5 border-r-2 border-blue-500 pr-3">
                      {items.map((act, idx) => (
                        <div key={idx} className="text-[11px] bg-slate-50 p-2 rounded-lg">
                          <span className="font-bold text-slate-800">{act.action}</span>
                          <span className="text-slate-400 block text-[10px]">
                            {act.by} — {act.date}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null;
                })()}

                {canManage && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={caseUpdateNote}
                      onChange={(e) => setCaseUpdateNote(e.target.value)}
                      placeholder="إضافة إجراء أو ملحوظة متابعة من الباحث..."
                      className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300"
                    />
                    <button
                      type="button"
                      disabled={isSubmittingUpdate}
                      onClick={() => handleAddCaseUpdate(selectedCase)}
                      className="px-4 py-2 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {isSubmittingUpdate ? 'جاري الإضافة...' : 'إضافة إجراء'}
                    </button>
                  </div>
                )}
              </div>

              {/* Case Documents Section */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>الوثائق والمرفقات المحفوظة</span>
                </h4>
                {(() => {
                  const docs = dbPhase2.getCaseDocuments(selectedCase.id);
                  return docs.length === 0 ? (
                    <p className="text-slate-400 text-[11px]">لا توجد وثائق مرفقة لهذه القضية.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {docs.map((d: any) => {
                        const safeDocUrl = sanitizeSafeFileUrl(d.file_url);
                        return (
                          <div key={d.id} className="flex items-center justify-between gap-2 p-2 bg-slate-50 rounded-xl border border-slate-100">
                            <div>
                              <span className="font-bold text-slate-800 block">{d.document_title}</span>
                              {d.is_confidential && (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">سري</span>
                              )}
                            </div>
                            {safeDocUrl ? (
                              <a
                                href={safeDocUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-bold text-blue-700 hover:underline truncate max-w-[160px]"
                                dir="ltr"
                              >
                                فتح المرفق
                              </a>
                            ) : (
                              <span className="text-[10px] font-bold text-rose-600">رابط غير صالح</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
                {canManage && (
                  <div className="pt-2 border-t space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        placeholder="عنوان الوثيقة..."
                        className="px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                      <input
                        type="text"
                        value={docUrl}
                        onChange={(e) => setDocUrl(e.target.value)}
                        placeholder="رابط الملف أو المستند..."
                        className="px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                        dir="ltr"
                      />
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer shrink-0">
                          {uploadingCaseDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                          <span>رفع</span>
                          <input
                            type="file"
                            onChange={handleUploadCaseDocumentFile}
                            disabled={uploadingCaseDoc}
                            className="hidden"
                          />
                        </label>
                        <label className="flex items-center gap-1 text-[11px] text-slate-600 whitespace-nowrap cursor-pointer">
                          <input
                            type="checkbox"
                            checked={docConfidential}
                            onChange={(e) => setDocConfidential(e.target.checked)}
                          />
                          <span>سري</span>
                        </label>
                        <button
                          type="button"
                          disabled={isSubmittingDoc}
                          onClick={() => handleAddCaseDocument(selectedCase)}
                          className="flex-1 px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          {isSubmittingDoc ? 'جاري...' : 'إرفاق'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Case Referrals Section */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-indigo-600" />
                  <span>الإحالات للجهات الشريكة والدليل المجتمعي</span>
                </h4>
                {(() => {
                  const refs = dbPhase2.getCaseReferrals(selectedCase.id);
                  return refs.length === 0 ? (
                    <p className="text-slate-400 text-[11px]">لم تُحَل هذه القضية إلى جهة شريكة بعد.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {refs.map((r: any) => (
                        <div key={r.id} className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                          <div className="flex justify-between font-bold text-slate-800">
                            <span>{r.entity_name}</span>
                            <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                              {r.status === 'pending' ? 'بانتظار الاستلام' : r.status}
                            </span>
                          </div>
                          {r.referral_reason && <p className="text-[11px] text-slate-600 mt-0.5">{r.referral_reason}</p>}
                        </div>
                      ))}
                    </div>
                  );
                })()}
                {canManage && (
                  <div className="pt-2 border-t space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={referralEntityId}
                        onChange={(e) => {
                          setReferralEntityId(e.target.value);
                          const found = dbPhase2.getCommunityDirectory().find((x) => x.id === e.target.value);
                          if (found) setReferralEntityName(found.name);
                        }}
                        className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white font-medium"
                      >
                        <option value="">اختر جهة من الدليل (أو أدخل يدوياً)...</option>
                        {dbPhase2.getCommunityDirectory().map((ent) => (
                          <option key={ent.id} value={ent.id}>
                            {ent.name} ({ent.general_location})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={referralEntityName}
                        onChange={(e) => {
                          setReferralEntityName(e.target.value);
                          if (referralEntityId) setReferralEntityId('');
                        }}
                        placeholder="أو اكتب اسم الجهة المحال إليها..."
                        className="px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={referralReason}
                        onChange={(e) => setReferralReason(e.target.value)}
                        placeholder="سبب الإحالة ومجال الدعم المطلوب..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                      <button
                        type="button"
                        disabled={isSubmittingReferral}
                        onClick={() => handleAddCaseReferral(selectedCase)}
                        className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {isSubmittingReferral ? 'جاري التسجيل...' : 'تسجيل إحالة'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedCase(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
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
