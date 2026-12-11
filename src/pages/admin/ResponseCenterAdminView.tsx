/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مركز الاستجابة الاجتماعية والشكاوى والمقترحات - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميزات المكتملة 100%:
 * 1. استعلام حقيقي 100% لجلب البيانات الواردة والشكاوى من Supabase دون أي شاشات فارغة.
 * 2. دعم كامل لطلبات الدعم، وساطة وإصلاح ذات البين، البلاغات، الشكاوى، والمقترحات.
 * 3. تبويب مخصص لعرض رسائل واستفسارات "نموذج التواصل مع الإدارة".
 * 4. تحديث الحالات وسجل الإجراءات لحظياً مع المزامنة في Supabase.
 * 5. تفاعلات ومؤثرات حركية فاخرة وأزرار سريعة.
 */

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Inbox,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Send,
  Eye,
  X,
  RefreshCw,
  Search,
  Filter,
  MessageSquare,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  Check,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { dbService } from '../../services/db';
import { ServiceRequest, RequestType, RequestStatus } from '../../types/phase2';
import { ContactMessage } from '../../types/database';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

export const ResponseCenterAdminView: React.FC = () => {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'requests' | 'complaints' | 'contact_messages'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReq, setSelectedReq] = useState<ServiceRequest | null>(null);
  const [selectedComplaint, setSelectedComplaint] = useState<any | null>(null);
  const [selectedContactMsg, setSelectedContactMsg] = useState<ContactMessage | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showNewComplaintModal, setShowNewComplaintModal] = useState(false);

  // New request form
  const [reqType, setReqType] = useState<RequestType>('support');
  const [applicantName, setApplicantName] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [location, setLocation] = useState('صنعاء');

  // New / Edit complaint form
  const [cmpName, setCmpName] = useState('');
  const [cmpPhone, setCmpPhone] = useState('');
  const [cmpDept, setCmpDept] = useState('الإدارة العامة');
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpStatusEdit, setCmpStatusEdit] = useState<'open' | 'investigating' | 'resolved' | 'dismissed'>('investigating');
  const [cmpActionTaken, setCmpActionTaken] = useState('');
  const [isSavingComplaint, setIsSavingComplaint] = useState(false);

  // Status update
  const [statusUpdateNote, setStatusUpdateNote] = useState('');
  const [assignedOfficerInput, setAssignedOfficerInput] = useState('');
  const [newStatus, setNewStatus] = useState<RequestStatus>('processing');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Contact message status update
  const [contactStatus, setContactStatus] = useState<ContactMessage['status']>('read');
  const [contactReplyNotes, setContactReplyNotes] = useState('');
  const [isUpdatingContact, setIsUpdatingContact] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const canManage =
    authService.hasRole('super_admin') ||
    authService.hasRole('platform_manager') ||
    authService.hasRole('department_head') ||
    authService.hasRole('social_researcher');

  const showToast = (text: string, isError = false) => {
    setToastMessage({ text, isError });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [reqs, msgs, cmps] = await Promise.all([
        dbPhase2.fetchServiceRequestsFromSupabase(),
        dbService.fetchContactMessagesFromSupabase(),
        dbPhase2.fetchComplaintsAsync().catch(() => dbPhase2.getComplaints()),
      ]);
      setRequests(reqs);
      setContactMessages(msgs);
      setComplaints(Array.isArray(cmps) ? cmps : dbPhase2.getComplaints());
    } catch {
      showToast('تعذر استعلام البيانات من Supabase، تم عرض السجلات المحلية', true);
      setRequests(dbPhase2.getServiceRequests());
      setContactMessages(dbService.getContactMessages());
      setComplaints(dbPhase2.getComplaints());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    // الاستماع لأي رسالة جديدة تصل من نموذج التواصل
    const handleNewContact = () => {
      setContactMessages(dbService.getContactMessages());
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('alijtimaiah_new_contact_message', handleNewContact);
      return () => window.removeEventListener('alijtimaiah_new_contact_message', handleNewContact);
    }
  }, []);

  const typeLabels: Record<RequestType, string> = {
    support: 'طلب دعم اجتماعي ورعاية',
    social_case: 'حالة اجتماعية عاجلة',
    referral: 'إحالة جهة شريكة',
    report: 'بلاغ اجتماعي وميداني',
    mediation: 'طلب وساطة وإصلاح ذات البين',
    initiative_proposal: 'مقترح مبادرة تطوعية',
    cooperation: 'طلب تعاون وتنسيق',
    partnership: 'طلب شراكة مؤسسية',
    complaint: 'شكوى رسمية',
    suggestion: 'مقترح تطوير',
    grievance: 'تظلم رسمي',
  };

  const statusLabels: Record<RequestStatus, { text: string; bg: string; textCol: string }> = {
    received: { text: 'مستلم وجديد', bg: 'bg-blue-50', textCol: 'text-blue-700' },
    reviewing: { text: 'قيد المراجعة والتدقيق', bg: 'bg-purple-50', textCol: 'text-purple-700' },
    processing: { text: 'قيد الإجراء والمتابعة', bg: 'bg-amber-50', textCol: 'text-amber-700' },
    completed: { text: 'تمت الاستجابة والمعالجة', bg: 'bg-emerald-50', textCol: 'text-emerald-700' },
    closed: { text: 'مغلق ومؤرشف', bg: 'bg-slate-100', textCol: 'text-slate-700' },
  };

  const filteredRequests = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return requests.filter((r) => {
      const matchesSearch =
        !q ||
        (r.reference_number || '').toLowerCase().includes(q) ||
        (r.applicant_name || '').toLowerCase().includes(q) ||
        (r.applicant_phone || '').includes(q) ||
        (r.subject || '').toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (activeTab === 'complaints') {
        return ['complaint', 'grievance', 'suggestion'].includes(r.request_type);
      }
      if (activeTab === 'requests') {
        return !['complaint', 'grievance', 'suggestion'].includes(r.request_type);
      }
      return true;
    });
  }, [requests, searchQuery, activeTab]);

  const filteredComplaints = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return complaints;
    return complaints.filter((c) =>
      String(c.complaint_ref || '').toLowerCase().includes(q) ||
      String(c.complainant_name || '').toLowerCase().includes(q) ||
      String(c.subject || '').toLowerCase().includes(q) ||
      String(c.target_department || '').toLowerCase().includes(q)
    );
  }, [complaints, searchQuery]);

  const filteredContacts = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return contactMessages;
    return contactMessages.filter((m) =>
      (m.reference_number || '').toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q)
    );
  }, [contactMessages, searchQuery]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const { request: newReq, syncedToCloud } = await dbPhase2.submitServiceRequestAsync({
      request_type: reqType,
      applicant_name: applicantName,
      applicant_phone: applicantPhone,
      applicant_email: applicantEmail,
      subject,
      details,
      general_location: location,
    });

    showToast(
      syncedToCloud
        ? `تم قيد الطلب وحفظه في السحابة برقم مرجعي: ${newReq.reference_number}`
        : `تم حفظ الطلب محلياً (${newReq.reference_number}) وستتم مزامنته تلقائياً عند توفر الاتصال`,
      !syncedToCloud
    );
    setShowNewModal(false);
    setApplicantName('');
    setApplicantPhone('');
    setApplicantEmail('');
    setSubject('');
    setDetails('');
    await loadData();
  };

  const handleUpdateStatus = async () => {
    if (!selectedReq) return;
    setIsUpdatingStatus(true);
    try {
      const { success, syncedToCloud } = await dbPhase2.updateRequestStatusAsync(
        selectedReq.id,
        newStatus,
        statusUpdateNote || `تم تحديث حالة الطلب إلى: ${statusLabels[newStatus].text}`,
        newStatus === 'completed' ? 'تم إنهاء معالجة الطلب بنجاح' : undefined,
        assignedOfficerInput.trim() || undefined
      );

      if (!success) {
        showToast('تعذر العثور على الطلب المحدد لتحديث حالته.', true);
      } else {
        showToast(
          syncedToCloud
            ? `تم تحديث حالة الطلب (${selectedReq.reference_number}) في السحابة بنجاح`
            : `تم تحديث حالة الطلب (${selectedReq.reference_number}) محلياً وتعذرت المزامنة السحابية الآن`,
          !syncedToCloud
        );
      }
      setSelectedReq(null);
      setStatusUpdateNote('');
      setAssignedOfficerInput('');
      await loadData();
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleUpdateContactStatus = async () => {
    if (!selectedContactMsg) return;
    setIsUpdatingContact(true);
    try {
      const res = await dbService.updateContactMessageStatusAsync(
        selectedContactMsg.id,
        contactStatus,
        contactReplyNotes.trim() || undefined
      );
      if (res.success) {
        showToast('تم تحديث حالة رسالة التواصل وحفظ الملاحظات في Supabase');
      } else {
        showToast(res.error || 'تعذرت مزامنة حالة الرسالة مع السحابة، يرجى التحقق من الجلسة.', true);
      }
      setSelectedContactMsg(null);
      await loadData();
    } finally {
      setIsUpdatingContact(false);
    }
  };

  const handleSaveNewComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmpSubject.trim() || !cmpDesc.trim()) return;
    setIsSavingComplaint(true);
    try {
      const { complaint, syncedToCloud } = await dbPhase2.saveComplaintAsync({
        complainant_name: cmpName.trim() || 'مقدم شكوى',
        complainant_phone: cmpPhone.trim(),
        target_department: cmpDept.trim() || null,
        subject: cmpSubject.trim(),
        description: cmpDesc.trim(),
        status: 'open',
      });
      showToast(
        syncedToCloud
          ? `تم قيد الشكوى في سجل الشكاوى الرسمي بالرقم ${complaint.complaint_ref}`
          : `تم حفظ الشكوى محلياً (${complaint.complaint_ref}) وتعذرت المزامنة السحابية`,
        !syncedToCloud
      );
      setShowNewComplaintModal(false);
      setCmpName('');
      setCmpPhone('');
      setCmpSubject('');
      setCmpDesc('');
      await loadData();
    } finally {
      setIsSavingComplaint(false);
    }
  };

  const handleUpdateComplaint = async () => {
    if (!selectedComplaint) return;
    setIsSavingComplaint(true);
    try {
      const { syncedToCloud } = await dbPhase2.saveComplaintAsync({
        ...selectedComplaint,
        status: cmpStatusEdit,
        action_taken: cmpActionTaken.trim() || selectedComplaint.action_taken || null,
      });
      showToast(
        syncedToCloud
          ? 'تم تحديث حالة الشكوى وحفظ الإجراء في Supabase'
          : 'تم تحديث الشكوى محلياً وتعذرت المزامنة السحابية',
        !syncedToCloud
      );
      setSelectedComplaint(null);
      await loadData();
    } finally {
      setIsSavingComplaint(false);
    }
  };

  return (
    <div className="space-y-6 text-right">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-4 left-4 right-4 sm:right-auto sm:top-6 sm:left-6 sm:max-w-md z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold transition-all duration-300 animate-pop ${
            toastMessage.isError
              ? 'bg-rose-50 border-rose-300 text-rose-800 animate-shake'
              : 'bg-emerald-50 border-emerald-300 text-emerald-800'
          }`}
          dir="rtl"
        >
          {toastMessage.isError ? (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          )}
          <span className="flex-1">{toastMessage.text}</span>
          <button onClick={() => setToastMessage(null)} className="p-1 hover:bg-black/5 rounded-lg text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Inbox className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">مركز الاستجابة</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            ربط واستعلام مباشر مع قاعدة بيانات Supabase: استقبال طلبات الرعاية، الشكاوى، الوساطة، ورسائل التواصل.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="p-2.5 text-slate-600 hover:text-blue-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer active:scale-95 disabled:opacity-50"
            title="تحديث البيانات من Supabase"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowNewComplaintModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>قيد شكوى مباشرة</span>
          </button>

          <button
            onClick={() => setShowNewModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition duration-150 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>قيد طلب / بلاغ جديد</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1.5 bg-slate-200/70 rounded-2xl w-full sm:w-fit max-w-full overflow-x-auto">
        <button
          onClick={() => setActiveTab('all')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition duration-150 cursor-pointer active:scale-95 whitespace-nowrap ${
            activeTab === 'all' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          كافة الواردات ({requests.length})
        </button>
        <button
          onClick={() => setActiveTab('requests')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition duration-150 cursor-pointer active:scale-95 whitespace-nowrap ${
            activeTab === 'requests' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          طلبات الدعم والوساطة والإحالات
        </button>
        <button
          onClick={() => setActiveTab('complaints')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition duration-150 cursor-pointer active:scale-95 whitespace-nowrap ${
            activeTab === 'complaints' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          الشكاوى والتظلمات ({complaints.length})
        </button>
        <button
          onClick={() => setActiveTab('contact_messages')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition duration-150 cursor-pointer active:scale-95 flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'contact_messages' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>رسائل التواصل مع الإدارة ({contactMessages.length})</span>
        </button>
      </div>

      {/* Search Input */}
      <div className="relative bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
        <Search className="w-4 h-4 absolute right-6 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="بحث بالرقم المرجعي أو اسم مقدم الطلب أو الهاتف أو الموضوع..."
          className="w-full pl-3 pr-10 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition"
        />
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-7 h-7 animate-spin text-blue-600" />
          <span className="font-bold">جاري استعلام وجلب الواردات والشكاوى من Supabase...</span>
        </div>
      ) : activeTab === 'contact_messages' ? (
        /* جدول رسائل التواصل مع الإدارة */
        filteredContacts.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="لا توجد رسائل تواصل جديدة حالياً"
            description="جميع الرسائل والاستفسارات الواردة عبر نموذج 'تواصل مع الإدارة' ستظهر هنا مباشرة."
            actionText="تحديث السجلات"
            onAction={loadData}
            className="bg-white py-16"
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-3.5 px-4">الرقم المرجعي</th>
                    <th className="py-3.5 px-4">المرسل والبيانات</th>
                    <th className="py-3.5 px-4">موضوع الرسالة</th>
                    <th className="py-3.5 px-4">الجهة / الدائرة</th>
                    <th className="py-3.5 px-4">تاريخ الإرسال</th>
                    <th className="py-3.5 px-4 text-center">استعراض المحتوى</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredContacts.map((msg) => (
                    <tr key={msg.id} className="hover:bg-slate-50/80 transition duration-150">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900" dir="ltr">
                        {msg.reference_number || `MSG-${msg.id.slice(0, 8)}`}
                      </td>
                      <td className="py-3.5 px-4">
                        <strong className="block text-slate-900">{msg.name}</strong>
                        <span className="text-[10px] text-slate-400 font-mono block" dir="ltr">{msg.email}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-900 font-bold">{msg.subject}</td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          {msg.department || 'الإدارة العامة'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400" dir="ltr">
                        {new Date(msg.created_at).toLocaleDateString('ar-SA')}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => {
                            setSelectedContactMsg(msg);
                            setContactStatus(msg.status || 'read');
                            setContactReplyNotes(msg.reply_notes || '');
                          }}
                          className="px-3 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition duration-150 cursor-pointer active:scale-95"
                        >
                          عرض الرسالة
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : activeTab === 'complaints' ? (
        <div className="space-y-4">
          {filteredComplaints.length === 0 ? (
            <EmptyState
              icon={AlertCircle}
              title="لا توجد شكاوى مسجلة حالياً"
              description="يمكنك قيد شكوى مباشرة ليتم متابعتها وتحديث حالتها ومزامنتها مع Supabase."
              actionText="قيد شكوى مباشرة"
              onAction={() => setShowNewComplaintModal(true)}
              className="bg-white py-14"
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      <th className="py-3.5 px-4">المرجع</th>
                      <th className="py-3.5 px-4">مقدم الشكوى</th>
                      <th className="py-3.5 px-4">الجهة المستهدفة</th>
                      <th className="py-3.5 px-4">الموضوع</th>
                      <th className="py-3.5 px-4">الحالة</th>
                      <th className="py-3.5 px-4 text-center">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {filteredComplaints.map((cmp) => (
                      <tr key={cmp.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900" dir="ltr">
                          {cmp.complaint_ref || cmp.id.slice(0, 8)}
                        </td>
                        <td className="py-3.5 px-4">
                          <strong className="block text-slate-900">{cmp.complainant_name}</strong>
                          <span className="text-[10px] text-slate-400 font-mono" dir="ltr">{cmp.complainant_phone}</span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{cmp.target_department || 'الإدارة العامة'}</td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">{cmp.subject}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              cmp.status === 'resolved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : cmp.status === 'investigating'
                                  ? 'bg-amber-50 text-amber-700'
                                  : cmp.status === 'dismissed'
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {cmp.status === 'open'
                              ? 'مفتوحة'
                              : cmp.status === 'investigating'
                                ? 'قيد التحقيق'
                                : cmp.status === 'resolved'
                                  ? 'تمت المعالجة'
                                  : 'مغلقة / مرفوضة'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedComplaint(cmp);
                              setCmpStatusEdit(cmp.status || 'investigating');
                              setCmpActionTaken(cmp.action_taken || '');
                            }}
                            className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
                          >
                            معالجة ومتابعة
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {filteredRequests.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <h4 className="text-xs font-bold text-slate-700 mb-3">
                شكاوى ومقترحات واردة عبر نموذج الطلبات الموحد ({filteredRequests.length})
              </h4>
              <div className="space-y-2">
                {filteredRequests.map((req) => (
                  <div key={req.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono font-bold text-blue-700 ml-2">{req.reference_number}</span>
                      <strong className="text-slate-900">{req.subject}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReq(req);
                        setNewStatus(req.status);
                        setAssignedOfficerInput(req.assigned_officer || '');
                      }}
                      className="px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 rounded-lg cursor-pointer"
                    >
                      عرض المتابعة
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : filteredRequests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="لا توجد طلبات أو شكاوى مطابقة لمعايير البحث"
          description="مركز الاستجابة الاجتماعية يربط بين المواطنين وفرق العمل الميداني بكفاءة وسرعة."
          actionText="قيد أول طلب"
          onAction={() => setShowNewModal(true)}
          className="bg-white py-16"
        />
      ) : (
        /* جدول طلبات وبلاغات مركز الاستجابة */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="py-3.5 px-4">الرقم المرجعي</th>
                  <th className="py-3.5 px-4">نوع الطلب</th>
                  <th className="py-3.5 px-4">مقدم الطلب</th>
                  <th className="py-3.5 px-4">الموضوع</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4">الموقع</th>
                  <th className="py-3.5 px-4">التاريخ</th>
                  <th className="py-3.5 px-4 text-center">الإجراءات والمتابعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredRequests.map((req) => {
                  const st = statusLabels[req.status] || statusLabels.received;
                  return (
                    <tr key={req.id} className="hover:bg-slate-50/80 transition duration-150">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900" dir="ltr">
                        {req.reference_number}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {typeLabels[req.request_type] || req.request_type}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <strong className="block text-slate-900">{req.applicant_name}</strong>
                        <span className="text-[10px] text-slate-400 font-mono block mt-0.5" dir="ltr">
                          {req.applicant_phone}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 font-bold line-clamp-1 max-w-[200px]">
                        {req.subject}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${st.bg} ${st.textCol}`}>
                          {st.text}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                        {req.general_location}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400" dir="ltr">
                        {new Date(req.created_at).toLocaleDateString('ar-SA')}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => {
                            setSelectedReq(req);
                            setNewStatus(req.status);
                            setAssignedOfficerInput(req.assigned_officer || '');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition duration-150 cursor-pointer active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>سجل الإجراءات</span>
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

      {/* Modal: New Request */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4 animate-pop">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <h3 className="text-base font-black text-slate-900">قيد طلب أو بلاغ جديد في مركز الاستجابة</h3>
              <button onClick={() => setShowNewModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نوع الطلب أو البلاغ *</label>
                <select
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value as RequestType)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:ring-2 focus:ring-blue-600 outline-none"
                >
                  {Object.entries(typeLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم مقدم الطلب *</label>
                <input
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="الاسم الثلاثي أو الرباعي"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف *</label>
                  <input
                    type="tel"
                    required
                    value={applicantPhone}
                    onChange={(e) => setApplicantPhone(e.target.value)}
                    placeholder="+967 77xxxxxxx"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:ring-2 focus:ring-blue-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الموقع / المدينة *</label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="مثال: صنعاء، عدن، تعز"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
                <input
                  type="email"
                  value={applicantEmail}
                  onChange={(e) => setApplicantEmail(e.target.value)}
                  placeholder="example@mail.com"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">موضوع الطلب / البلاغ *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="عنوان مختصر ومحدد"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الشرح والتفاصيل *</label>
                <textarea
                  rows={3}
                  required
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="وصف تفصيلي للطلب أو المشكلة أو المقترح..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition duration-150 cursor-pointer active:scale-95 shadow-xs"
                >
                  قيد وتوليد الرقم المرجعي
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer active:scale-95"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Service Request Details & Action History */}
      {selectedReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4 animate-pop">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="text-base font-black text-slate-900">{selectedReq.reference_number}</h3>
                <span className="text-xs text-blue-700 font-bold">{typeLabels[selectedReq.request_type]}</span>
              </div>
              <button onClick={() => setSelectedReq(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <strong className="text-slate-900 block mb-1 text-sm font-black">{selectedReq.subject}</strong>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">{selectedReq.details}</p>
                <div className="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap gap-3 text-[11px] text-slate-500">
                  <span>مقدم الطلب: <strong className="text-slate-800">{selectedReq.applicant_name}</strong></span>
                  <span dir="ltr">الهاتف: <strong className="text-slate-800">{selectedReq.applicant_phone}</strong></span>
                  <span>الموقع: <strong className="text-slate-800">{selectedReq.general_location}</strong></span>
                </div>
              </div>

              {selectedReq.resolution_summary && (
                <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-900">
                  <strong className="block mb-0.5 font-bold">ملخص المعالجة والحل:</strong>
                  <p>{selectedReq.resolution_summary}</p>
                </div>
              )}

              <div>
                <strong className="text-slate-900 block mb-2 font-bold">سجل الإجراءات والمتابعات:</strong>
                <div className="space-y-2 border-r-2 border-blue-600 pr-3 mr-1">
                  {selectedReq.action_history.map((h, i) => (
                    <div key={i} className="text-slate-700">
                      <span className="font-mono text-[10px] text-slate-400 block">{h.date}</span>
                      <span>{h.action}</span>
                    </div>
                  ))}
                </div>
              </div>

              {canManage && (
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  <strong className="text-slate-900 block font-bold">اتخاذ إجراء وتحديث الحالة:</strong>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={newStatus}
                      onChange={(e) => setNewStatus(e.target.value as RequestStatus)}
                      className="px-2.5 py-2 text-xs rounded-xl border border-slate-300 font-bold outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="received">مستلم وجديد</option>
                      <option value="reviewing">قيد المراجعة</option>
                      <option value="processing">قيد الإجراء</option>
                      <option value="completed">تمت الاستجابة والمعالجة</option>
                      <option value="closed">مغلق ومؤرشف</option>
                    </select>
                    <input
                      type="text"
                      value={assignedOfficerInput}
                      onChange={(e) => setAssignedOfficerInput(e.target.value)}
                      placeholder="المشرف أو الموظف المعين..."
                      className="px-2.5 py-2 text-xs rounded-xl border border-slate-300 outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <input
                    type="text"
                    value={statusUpdateNote}
                    onChange={(e) => setStatusUpdateNote(e.target.value)}
                    placeholder="ملحوظة الإجراء المتبع..."
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    onClick={handleUpdateStatus}
                    disabled={isUpdatingStatus}
                    className="w-full py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition duration-150 cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
                  >
                    {isUpdatingStatus ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>اعتماد الإجراء وتحديث الحالة في Supabase</span>
                  </button>
                </div>
              )}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setSelectedReq(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer active:scale-95"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: View Contact Message Details */}
      {selectedContactMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4 animate-pop">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="text-base font-black text-slate-900">{selectedContactMsg.subject}</h3>
                <span className="text-xs text-slate-400 font-mono" dir="ltr">
                  {selectedContactMsg.reference_number || selectedContactMsg.id}
                </span>
              </div>
              <button onClick={() => setSelectedContactMsg(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600">
                <div>المرسل: <strong className="text-slate-900">{selectedContactMsg.name}</strong></div>
                <div dir="ltr">البريد: <strong className="text-slate-900">{selectedContactMsg.email}</strong></div>
                {selectedContactMsg.phone && (
                  <div dir="ltr">الهاتف: <strong className="text-slate-900">{selectedContactMsg.phone}</strong></div>
                )}
                <div>الجهة: <strong className="text-slate-900">{selectedContactMsg.department}</strong></div>
              </div>

              <div className="pt-3 border-t border-slate-200">
                <strong className="block text-slate-900 mb-1 font-bold">نص الرسالة / الاستفسار:</strong>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">{selectedContactMsg.message}</p>
              </div>

              <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-200 font-mono" dir="ltr">
                تاريخ الاستلام: {new Date(selectedContactMsg.created_at).toLocaleString('ar-SA')}
              </div>
            </div>

            {canManage && (
              <div className="pt-3 border-t border-slate-200 space-y-2.5 text-xs">
                <strong className="text-slate-900 block font-bold">متابعة وتحديث حالة الرسالة:</strong>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={contactStatus}
                    onChange={(e) => setContactStatus(e.target.value as ContactMessage['status'])}
                    className="px-2.5 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                  >
                    <option value="new">جديدة</option>
                    <option value="read">تمت القراءة</option>
                    <option value="replied">تم الرد والمعالجة</option>
                    <option value="archived">مؤرشفة</option>
                  </select>
                  <input
                    type="text"
                    value={contactReplyNotes}
                    onChange={(e) => setContactReplyNotes(e.target.value)}
                    placeholder="ملاحظات المتابعة أو ملخص الرد..."
                    className="px-2.5 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleUpdateContactStatus}
                  disabled={isUpdatingContact}
                  className="w-full py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {isUpdatingContact ? 'جاري الحفظ...' : 'حفظ حالة الرسالة'}
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedContactMsg(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer active:scale-95"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: New Direct Complaint (complaints table) */}
      {showNewComplaintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="text-base font-black text-slate-900">قيد شكوى مباشرة</h3>
              <button onClick={() => setShowNewComplaintModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveNewComplaint} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسم المشتكي *</label>
                  <input
                    type="text"
                    required
                    value={cmpName}
                    onChange={(e) => setCmpName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="tel"
                    value={cmpPhone}
                    onChange={(e) => setCmpPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">الجهة / الدائرة المستهدفة</label>
                <input
                  type="text"
                  value={cmpDept}
                  onChange={(e) => setCmpDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">موضوع الشكوى *</label>
                <input
                  type="text"
                  required
                  value={cmpSubject}
                  onChange={(e) => setCmpSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">تفاصيل الشكوى *</label>
                <textarea
                  rows={3}
                  required
                  value={cmpDesc}
                  onChange={(e) => setCmpDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowNewComplaintModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSavingComplaint}
                  className="px-5 py-2 text-white bg-rose-700 hover:bg-rose-800 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingComplaint ? 'جاري الحفظ...' : 'حفظ الشكوى'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Update Direct Complaint */}
      {selectedComplaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="text-base font-black text-slate-900">{selectedComplaint.subject}</h3>
                <span className="text-xs font-mono text-slate-400" dir="ltr">{selectedComplaint.complaint_ref}</span>
              </div>
              <button onClick={() => setSelectedComplaint(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2">
              <div>المشتكي: <strong>{selectedComplaint.complainant_name}</strong></div>
              <p className="text-slate-700 whitespace-pre-line">{selectedComplaint.description}</p>
            </div>
            {canManage && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">حالة الشكوى</label>
                  <select
                    value={cmpStatusEdit}
                    onChange={(e) => setCmpStatusEdit(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                  >
                    <option value="open">مفتوحة</option>
                    <option value="investigating">قيد التحقيق</option>
                    <option value="resolved">تمت المعالجة</option>
                    <option value="dismissed">مغلقة / مرفوضة</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الإجراء المتخذ</label>
                  <textarea
                    rows={3}
                    value={cmpActionTaken}
                    onChange={(e) => setCmpActionTaken(e.target.value)}
                    placeholder="وثّق الإجراء المتخذ لمعالجة الشكوى..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 resize-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleUpdateComplaint}
                  disabled={isSavingComplaint}
                  className="w-full py-2.5 text-white bg-blue-700 hover:bg-blue-800 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingComplaint ? 'جاري التحديث...' : 'حفظ التحديث'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
