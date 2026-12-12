/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * بوابة مركز الاستجابة الاجتماعية والشكاوى - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Send,
  CheckCircle2,
  Search,
  Inbox,
  ShieldCheck,
  AlertCircle,
  Copy,
  Check,
  Trash2,
  Clock,
  ChevronLeft,
  BookmarkCheck,
  MapPin,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { authService } from '../../services/auth';
import { getSupabaseClient } from '../../services/supabase';
import { RequestType, ServiceRequest } from '../../types/phase2';
import { PrivacyNoticeLink } from '../../components/PrivacyNoticeLink';

interface ResponsePortalPageProps {
  onNavigate: (path: string) => void;
}

interface SavedTrackingRef {
  reference_number: string;
  subject?: string;
  request_type?: RequestType;
  status?: ServiceRequest['status'];
  saved_at: string;
}

const SAVED_REFS_STORAGE_KEY = 'al_ijtimaiah_saved_tracking_refs';
const MAX_SAVED_REFS = 30;

function readSavedRefsFromStorage(): SavedTrackingRef[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(SAVED_REFS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.reference_number === 'string' && item.reference_number.trim() !== '');
  } catch {
    return [];
  }
}

function writeSavedRefsToStorage(items: SavedTrackingRef[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SAVED_REFS_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {}
}

export const ResponsePortalPage: React.FC<ResponsePortalPageProps> = ({ onNavigate }) => {
  const [activeTab, setActiveTab] = useState<'submit' | 'track'>('submit');

  // Submit form fields
  const [requestType, setRequestType] = useState<RequestType>(() => {
    if (typeof window !== 'undefined') {
      const paramType = new URLSearchParams(window.location.search).get('type') as RequestType | null;
      if (paramType) return paramType;
    }
    return 'support';
  });
  const initialUser = authService.getState().user;
  const [applicantName, setApplicantName] = useState(initialUser?.full_name || '');
  const [applicantPhone, setApplicantPhone] = useState(initialUser?.phone || '');
  const [applicantEmail, setApplicantEmail] = useState(initialUser?.email || '');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [location, setLocation] = useState('مأرب');
  const [isUserSignedIn, setIsUserSignedIn] = useState(() => Boolean(initialUser));

  useEffect(() => {
    const applyUserProfile = (user: { full_name?: string; phone?: string; email?: string } | null | undefined) => {
      setIsUserSignedIn(Boolean(user));
      if (!user) return;
      if (user.full_name) setApplicantName((prev) => prev || user.full_name || '');
      if (user.phone) setApplicantPhone((prev) => prev || user.phone || '');
      if (user.email) setApplicantEmail((prev) => prev || user.email || '');
    };

    const unsub = authService.subscribe((state) => {
      applyUserProfile(state.user);
    });

    authService.refreshCurrentUserProfile().then((user) => {
      applyUserProfile(user);
    });

    return () => unsub();
  }, []);

  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submittedSyncedToCloud, setSubmittedSyncedToCloud] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');

  // Tracking & saved reference numbers states
  const [trackQuery, setTrackQuery] = useState('');
  const [trackedResult, setTrackedResult] = useState<ServiceRequest | null>(null);
  const [trackError, setTrackError] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [savedRefs, setSavedRefs] = useState<SavedTrackingRef[]>(() => readSavedRefsFromStorage());
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  const typeLabels: Record<RequestType, string> = {
    support: 'طلب دعم اجتماعي ورعاية',
    social_case: 'حالة اجتماعية عاجلة',
    referral: 'إحالة جهة شريكة',
    report: 'بلاغ اجتماعي وميداني',
    mediation: 'طلب وساطة وإصلاح ذات البين',
    initiative_proposal: 'مقترح مبادرة أو فكرة تطوعية',
    cooperation: 'طلب تعاون وتنسيق',
    partnership: 'طلب شراكة مؤسسية',
    complaint: 'شكوى رسمية',
    suggestion: 'مقترح تطوير',
    grievance: 'تظلم رسمي',
  };

  const statusMeta: Record<string, { label: string; badgeClass: string }> = {
    received: { label: 'تم الاستلام', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
    reviewing: { label: 'قيد المراجعة', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
    processing: { label: 'جاري التنفيذ', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    completed: { label: 'مكتمل / تم الحل', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    closed: { label: 'مغلق', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  };

  const saveTrackingReference = useCallback((entry: SavedTrackingRef) => {
    const cleanRef = entry.reference_number.trim();
    if (!cleanRef) return;
    setSavedRefs((prev) => {
      const normalized = cleanRef.toUpperCase();
      const existing = prev.find((item) => item.reference_number.toUpperCase() === normalized);
      const mergedItem: SavedTrackingRef = {
        reference_number: cleanRef,
        subject: entry.subject || existing?.subject,
        request_type: entry.request_type || existing?.request_type,
        status: entry.status || existing?.status,
        saved_at: entry.saved_at || new Date().toISOString(),
      };
      const filtered = prev.filter((item) => item.reference_number.toUpperCase() !== normalized);
      const next = [mergedItem, ...filtered].slice(0, MAX_SAVED_REFS);
      writeSavedRefsToStorage(next);
      return next;
    });
  }, []);

  const handleDeleteSavedRef = (refToDelete: string) => {
    const normalized = refToDelete.trim().toUpperCase();
    setSavedRefs((prev) => {
      const next = prev.filter((item) => item.reference_number.toUpperCase() !== normalized);
      writeSavedRefsToStorage(next);
      return next;
    });
  };

  const handleCopyRef = async (ref: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ref);
      } else {
        const ta = document.createElement('textarea');
        ta.value = ref;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedRef(ref);
      setTimeout(() => {
        setCopiedRef((current) => (current === ref ? null : current));
      }, 2200);
    } catch {}
  };

  const executeTrackLookup = async (rawQuery: string) => {
    setTrackError('');
    setTrackedResult(null);

    const q = rawQuery.trim();
    if (!q) return;

    setIsTracking(true);
    let found: ServiceRequest | undefined;

    try {
      // 1. الاستعلام المباشر أولاً من Supabase للحصول على أحدث حالة وملاحظات المعالجة
      try {
        const client = getSupabaseClient();
        if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
          const { data } = await client
            .from('service_requests')
            .select('*')
            .ilike('reference_number', q)
            .maybeSingle();

          if (data) {
            let historyItems: Array<{ date: string; action: string; note?: string }> = [
              {
                date: (data.created_at || new Date().toISOString()).split('T')[0],
                action: 'تم قيد الطلب في مركز الاستجابة الاجتماعية',
              },
            ];
            try {
              const { data: updates } = await client
                .from('request_updates')
                .select('*')
                .eq('request_id', data.id)
                .order('created_at', { ascending: true });
              if (Array.isArray(updates) && updates.length > 0) {
                historyItems = [
                  ...historyItems,
                  ...updates.map((u: any) => ({
                    date: (u.created_at || new Date().toISOString()).split('T')[0],
                    action: u.status_change || 'تحديث متابعة',
                    note: u.note || undefined,
                  })),
                ];
              }
            } catch {}

            found = {
              id: data.id,
              reference_number: data.reference_number,
              request_type: data.request_type,
              applicant_name: data.applicant_name,
              applicant_phone: data.applicant_phone,
              applicant_email: data.applicant_email,
              subject: data.subject,
              details: data.details,
              general_location: data.general_location || 'المركز الرئيسي',
              status:
                data.status === 'new'
                  ? 'received'
                  : data.status === 'under_review'
                    ? 'reviewing'
                    : data.status === 'in_action'
                      ? 'processing'
                      : data.status === 'resolved'
                        ? 'completed'
                        : data.status || 'received',
              action_history: historyItems,
              resolution_summary: data.resolution_notes,
              created_at: data.created_at,
              updated_at: data.updated_at,
            };
          }
        }
      } catch (err) {
        console.warn('تنبيه أثناء الاستعلام عن الطلب من Supabase:', err);
      }

      // 2. الاحتياطي عبر واجهة الخادم الآمنة لتتبع الطلب برقم المرجع
      if (!found && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const client = getSupabaseClient();
          const headers: Record<string, string> = {};
          if (client) {
            const { data: sessionData } = await client.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (token) headers.Authorization = `Bearer ${token}`;
          }
          const res = await fetch(`/api/content/service_requests?reference_number=${encodeURIComponent(q)}`, { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data) && json.data.length > 0) {
              const row =
                json.data.find((item: any) => String(item.reference_number || '').toLowerCase() === q.toLowerCase()) ||
                json.data[0];
              let historyItems: Array<{ date: string; action: string; note?: string }> = [
                {
                  date: (row.created_at || new Date().toISOString()).split('T')[0],
                  action: 'تم قيد الطلب في مركز الاستجابة الاجتماعية',
                },
              ];
              if (Array.isArray(row.updates) && row.updates.length > 0) {
                historyItems = [
                  ...historyItems,
                  ...row.updates.map((u: any) => ({
                    date: (u.created_at || new Date().toISOString()).split('T')[0],
                    action: u.status_change || 'تحديث متابعة',
                    note: u.note || undefined,
                  })),
                ];
              }
              found = {
                id: row.id,
                reference_number: row.reference_number,
                request_type: row.request_type,
                applicant_name: row.applicant_name || '',
                applicant_phone: row.applicant_phone || '',
                applicant_email: row.applicant_email,
                subject: row.subject,
                details: row.details,
                general_location: row.general_location || 'المركز الرئيسي',
                status:
                  row.status === 'new'
                    ? 'received'
                    : row.status === 'under_review'
                      ? 'reviewing'
                      : row.status === 'in_action'
                        ? 'processing'
                        : row.status === 'resolved'
                          ? 'completed'
                          : row.status || 'received',
                action_history: historyItems,
                resolution_summary: row.resolution_notes,
                created_at: row.created_at,
                updated_at: row.updated_at,
              };
            }
          }
        } catch (err) {
          console.warn('تنبيه أثناء الاستعلام عبر واجهة الخادم:', err);
        }
      }

      // 3. الاحتياطي المحلي إذا لم يتم العثور عليه سحابياً أو عند عدم توفر اتصال
      if (!found) {
        const all = dbPhase2.getServiceRequests();
        found = all.find((r) => r.reference_number.toLowerCase() === q.toLowerCase());
      }

      if (found) {
        setTrackedResult(found);
        saveTrackingReference({
          reference_number: found.reference_number,
          subject: found.subject,
          request_type: found.request_type,
          status: found.status,
          saved_at: new Date().toISOString(),
        });
      } else {
        setTrackError(`لم يتم العثور على طلب بالرقم المرجعي: "${q}". يرجى التحقق من الرقم والمحاولة مجدداً.`);
      }
    } finally {
      setIsTracking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!applicantName.trim() || !applicantPhone.trim() || !subject.trim() || !details.trim()) {
      setSubmitError('يرجى تعبئة كافة الحقول المطلوبة قبل الإرسال.');
      return;
    }

    setSubmitError('');
    setIsSubmitting(true);
    try {
      const { request: req, syncedToCloud } = await dbPhase2.submitServiceRequestAsync({
        request_type: requestType,
        applicant_name: applicantName.trim(),
        applicant_phone: applicantPhone.trim(),
        applicant_email: applicantEmail.trim() || undefined,
        subject: subject.trim(),
        details: details.trim(),
        general_location: location.trim() || 'مأرب',
      });

      // حفظ رقم القيد تلقائياً في سجل الأرقام المحفوظة للمستخدم
      saveTrackingReference({
        reference_number: req.reference_number,
        subject: req.subject,
        request_type: req.request_type,
        status: req.status,
        saved_at: req.created_at,
      });

      const currentUser = authService.getState().user;
      setSubmittedSyncedToCloud(syncedToCloud);
      setSubmittedRef(req.reference_number);
      setApplicantName(currentUser?.full_name || '');
      setApplicantPhone(currentUser?.phone || '');
      setApplicantEmail(currentUser?.email || '');
      setSubject('');
      setDetails('');
    } catch (err: any) {
      setSubmitError(err?.message || 'تعذر إرسال الطلب حالياً. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeTrackLookup(trackQuery);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-blue-50/20 to-slate-50 py-6 sm:py-10 lg:py-12 text-right">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-4 sm:mb-6">
          <button
            onClick={() => onNavigate('/')}
            className="inline-flex items-center min-h-[36px] px-1 hover:text-blue-700 font-semibold transition cursor-pointer"
          >
            الرئيسية
          </button>
          <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-900 font-bold">مركز الاستجابة</span>
        </div>

        {/* Hero Header Card */}
        <div className="mb-6 sm:mb-8 rounded-3xl bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] text-white p-6 sm:p-9 shadow-xl shadow-blue-950/15 border border-blue-400/25 relative overflow-hidden text-center">
          <div className="absolute -top-16 -left-16 w-52 h-52 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-52 h-52 bg-sky-400/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-2xl mx-auto space-y-3">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/12 border border-white/20 text-amber-300 mx-auto flex items-center justify-center backdrop-blur-xs shadow-sm">
              <Inbox className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight">
              مركز الاستجابة
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/95 leading-relaxed">
              منظومة رقمية مباشرة لاستقبال طلبات الدعم، حالات إصلاح ذات البين، الشكاوى والمقترحات، ومتابعتها بكل موثوقية وسرية.
            </p>
          </div>
        </div>

        {/* Responsive Tab Switch */}
        <div className="flex justify-center mb-6 sm:mb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1.5 bg-slate-200/80 rounded-2xl w-full max-w-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setActiveTab('submit');
                setSubmittedRef(null);
              }}
              className={`min-h-[44px] px-4 py-2.5 text-xs sm:text-[13px] font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === 'submit'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>تقديم طلب أو بلاغ جديد</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('track')}
              className={`min-h-[44px] px-4 py-2.5 text-xs sm:text-[13px] font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === 'track'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>متابعة حالة طلب سابق برقم القيد</span>
            </button>
          </div>
        </div>

        {activeTab === 'submit' ? (
          submittedRef ? (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 text-center max-w-lg mx-auto shadow-sm space-y-4">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 sm:w-9 sm:h-9" />
              </div>
              <h3 className="text-lg sm:text-xl font-black text-slate-900">
                {submittedSyncedToCloud ? 'تم استلام طلبك وقيده بنجاح' : 'تم حفظ طلبك محلياً في قائمة الانتظار'}
              </h3>
              <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                {submittedSyncedToCloud
                  ? 'تم تسجيل طلبك في مركز الاستجابة الاجتماعية وحفظ رقم القيد تلقائياً في متابعة الطلبات:'
                  : 'تم حفظ طلبك مؤقتاً على هذا الجهاز لعدم استقرار الاتصال وسيُرفع للخادم تلقائياً فور توفر الشبكة:'}
              </p>
              {!submittedSyncedToCloud && (
                <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold inline-flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>بانتظار المزامنة مع قاعدة البيانات السحابية</span>
                </div>
              )}
              <div className="p-3.5 bg-blue-50/90 rounded-2xl border border-blue-200 flex items-center justify-center gap-2.5">
                <span className="font-mono tabular-nums text-base sm:text-lg font-black text-blue-900 select-all" dir="ltr">
                  {submittedRef}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyRef(submittedRef)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white hover:bg-blue-100 text-blue-800 border border-blue-200 transition cursor-pointer"
                  title="نسخ رقم القيد"
                >
                  {copiedRef === submittedRef ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedRef === submittedRef ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                يمكنك نسخ الرقم المرجعي أو متابعة حالة الطلب مباشرة من تبويب المتابعة.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const targetRef = submittedRef;
                    setTrackQuery(targetRef);
                    setActiveTab('track');
                    executeTrackLookup(targetRef);
                  }}
                  className="min-h-[44px] px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer"
                >
                  متابعة حالة الطلب الآن
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedRef(null)}
                  className="min-h-[44px] px-5 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
                >
                  تقديم طلب آخر
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-3xl p-5 sm:p-8 border border-slate-200/90 shadow-sm space-y-4 sm:space-y-5 relative overflow-hidden"
            >
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-l from-[#0956e8] via-blue-600 to-[#c59b27]" />

              {isUserSignedIn && (applicantName || applicantPhone || applicantEmail) && (
                <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-[11px] sm:text-xs font-semibold text-blue-800 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>تمت تعبئة بياناتك الأساسية تلقائياً من حسابك، ويمكنك تعديلها بحرية.</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">نوع الطلب أو البلاغ *</label>
                <select
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value as RequestType)}
                  className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 font-bold bg-white text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                >
                  {Object.entries(typeLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="الاسم الكريم"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 font-semibold focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">رقم الهاتف للتواصل *</label>
                  <input
                    type="tel"
                    required
                    value={applicantPhone}
                    onChange={(e) => setApplicantPhone(e.target.value)}
                    placeholder="77xxxxxxx"
                    dir="ltr"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-left font-mono focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">البريد الإلكتروني (اختياري)</label>
                  <input
                    type="email"
                    value={applicantEmail}
                    onChange={(e) => setApplicantEmail(e.target.value)}
                    placeholder="name@example.com"
                    dir="ltr"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-left font-mono focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">الموقع أو المدينة</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="مأرب"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">موضوع الطلب *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="موضوع الطلب أو البلاغ بإيجاز"
                  className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 font-bold focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">شرح وتفاصيل الطلب *</label>
                <textarea
                  rows={4}
                  required
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="اكتب كافة التفاصيل والمعلومات المساندة لمساعدة الفريق المختص..."
                  className="w-full px-4 py-3 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 resize-y min-h-[120px] leading-relaxed focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                />
              </div>

              {submitError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <PrivacyNoticeLink
                actionLabel="بإرسال هذا الطلب"
                onNavigate={onNavigate}
              />

              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto min-h-[48px] flex items-center justify-center gap-2 px-7 py-3 text-sm sm:text-xs font-bold text-white bg-gradient-to-l from-[#0956e8] to-[#063fb0] hover:from-[#0742b5] hover:to-[#06328a] rounded-xl shadow-md shadow-blue-900/15 transition cursor-pointer active:scale-[0.99] disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? 'جاري الإرسال...' : 'إرسال الطلب واعتماد القيد'}</span>
                </button>
              </div>
            </form>
          )
        ) : (
          /* Track Tab */
          <div className="space-y-6">
            <form
              onSubmit={handleTrack}
              className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <label htmlFor="track-reference-input" className="text-xs sm:text-[13px] font-bold text-slate-800">
                  الرقم المرجعي للطلب (رقم القيد)
                </label>
                <span className="text-[11px] text-slate-500">
                  مثال: <span className="font-mono font-semibold text-slate-700" dir="ltr">REQ-2026-0001</span>
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="track-reference-input"
                  type="text"
                  required
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder="REQ-2026-0001"
                  className="w-full sm:flex-1 min-h-[48px] px-4 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white text-slate-900 placeholder:text-slate-400 font-mono font-bold tracking-wide text-center sm:text-left focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                  dir="ltr"
                />
                <button
                  type="submit"
                  disabled={isTracking}
                  className="w-full sm:w-auto min-h-[48px] flex items-center justify-center gap-2 px-7 py-2.5 text-sm sm:text-xs font-bold text-white bg-gradient-to-l from-[#0956e8] to-[#063fb0] hover:from-[#0742b5] hover:to-[#06328a] rounded-xl shadow-xs transition cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <Search className="w-4 h-4" />
                  <span>{isTracking ? 'جاري الاستعلام...' : 'استعلام'}</span>
                </button>
              </div>
            </form>

            {trackError && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs sm:text-[13px] font-semibold flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            {trackedResult && (
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/90 shadow-sm space-y-5 relative overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-l from-[#0956e8] via-blue-600 to-[#c59b27]" />

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums text-xs sm:text-sm font-black text-blue-900 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200" dir="ltr">
                        {trackedResult.reference_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyRef(trackedResult.reference_number)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:text-blue-700 hover:bg-slate-100 border border-slate-200 transition cursor-pointer"
                      >
                        {copiedRef === trackedResult.reference_number ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedRef === trackedResult.reference_number ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900">{trackedResult.subject}</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                        (statusMeta[trackedResult.status] || statusMeta.received).badgeClass
                      }`}
                    >
                      {(statusMeta[trackedResult.status] || statusMeta.received).label}
                    </span>
                    <span className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {typeLabels[trackedResult.request_type] || trackedResult.request_type}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                  {trackedResult.general_location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      <span>{trackedResult.general_location}</span>
                    </span>
                  )}
                  {trackedResult.created_at && (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{new Date(trackedResult.created_at).toLocaleDateString('ar-SA')}</span>
                    </span>
                  )}
                </div>

                <div className="text-xs sm:text-[13px] text-slate-700 bg-slate-50/90 p-4 rounded-2xl border border-slate-100 leading-relaxed whitespace-pre-line">
                  {trackedResult.details}
                </div>

                {trackedResult.resolution_summary && (
                  <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs sm:text-[13px] text-emerald-950 space-y-1">
                    <span className="font-bold block text-emerald-800">ملخص المعالجة والرد الرسمي:</span>
                    <p className="leading-relaxed">{trackedResult.resolution_summary}</p>
                  </div>
                )}

                {/* History */}
                <div>
                  <h4 className="text-xs font-bold text-slate-800 mb-2.5">سجل المتابعة والإجراءات:</h4>
                  <div className="space-y-2.5 border-r-2 border-blue-600 pr-3.5 text-xs">
                    {(trackedResult.action_history || []).map((h, i) => (
                      <div key={i} className="text-slate-700">
                        <span className="tabular-nums text-[10px] text-slate-400 block">{h.date}</span>
                        <span className="font-medium">{h.action}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Saved Reference Numbers List */}
            <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 border border-blue-100 flex items-center justify-center shrink-0">
                    <BookmarkCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900">أرقام القيد المحفوظة لديك</h3>
                    <p className="text-[11px] text-slate-500">
                      يتم حفظ أرقام طلباتك واستعلاماتك السابقة تلقائياً لتسهيل الرجوع إليها لاحقاً.
                    </p>
                  </div>
                </div>
                <span className="text-[11px] tabular-nums font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                  {savedRefs.length}
                </span>
              </div>

              {savedRefs.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  لا توجد أرقام قيد محفوظة حتى الآن. عند تقديم طلب جديد أو الاستعلام عن رقم قيد، سيظهر هنا تلقائياً.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {savedRefs.map((item) => {
                    const isCopied = copiedRef === item.reference_number;
                    const st = item.status ? statusMeta[item.status] : undefined;
                    return (
                      <div
                        key={item.reference_number}
                        className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/80 hover:bg-blue-50/40 border border-slate-200/80 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setTrackQuery(item.reference_number);
                            executeTrackLookup(item.reference_number);
                          }}
                          className="text-right flex-1 min-w-0 cursor-pointer space-y-1"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="font-mono tabular-nums text-xs sm:text-sm font-black text-blue-900 hover:text-blue-700"
                              dir="ltr"
                            >
                              {item.reference_number}
                            </span>
                            {st && (
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${st.badgeClass}`}>
                                {st.label}
                              </span>
                            )}
                          </div>
                          {(item.subject || item.request_type) && (
                            <p className="text-xs font-semibold text-slate-700 truncate">
                              {item.subject || (item.request_type ? typeLabels[item.request_type] : '')}
                            </p>
                          )}
                          <span className="text-[10px] text-slate-400 tabular-nums block">
                            محفوظ بتاريخ: {new Date(item.saved_at).toLocaleDateString('ar-SA')}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => {
                              setTrackQuery(item.reference_number);
                              executeTrackLookup(item.reference_number);
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-bold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 transition cursor-pointer inline-flex items-center gap-1.5"
                            title="استعلام عن حالة هذا القيد"
                          >
                            <Search className="w-3.5 h-3.5" />
                            <span>متابعة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyRef(item.reference_number)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                              isCopied
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                            }`}
                            title="نسخ رقم القيد"
                          >
                            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedRef(item.reference_number)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-bold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 transition cursor-pointer inline-flex items-center gap-1.5"
                            title="حذف رقم القيد من القائمة المحفوظة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
