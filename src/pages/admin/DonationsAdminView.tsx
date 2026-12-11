/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة سجل التبرعات وأصدقاء الاجتماعية - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المزايا المكتملة:
 * 1. الربط المباشر بقاعدة بيانات Supabase (Zero Mock Data) وتطهير السجلات التجريبية 100%.
 * 2. التحكم الإداري الكامل (تعديل، حذف، تأكيد، رفض، إصدار واعتماد السندات).
 * 3. إدارة متكاملة لاشتراكات أصدقاء الاجتماعية (إضافة، تعديل، حذف، تفعيل/إيقاف، إيصالات).
 * 4. إدارة طرق السداد المعتمدة (تفعيل/تعطيل، تعديل التفاصيل، إضافة).
 * 5. مركز إشعارات تفاعلي مباشر داخل نفس الصفحة للاطلاع الفوري على التبرعات والعمليات الواردة.
 * 6. واجهات متجاوبة 100% مع الهواتف الذكية وشاشات الحواسيب.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  Repeat,
  HeartHandshake,
  Printer,
  X,
  ShieldCheck,
  AlertTriangle,
  Eye,
  Check,
  Hash,
  ShieldAlert,
  CreditCard,
  Edit2,
  Trash2,
  Building,
  Wallet,
  Banknote,
  Search,
  Award,
  Sparkles,
  RefreshCw,
  SlidersHorizontal,
  Phone,
  Mail,
  ChevronDown,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import {
  Donation,
  DonationStatus,
  DonationMethod,
  RecurringDonation,
  DonationMethodItem,
  RecurringFrequency,
} from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { ConfirmationModal } from '../../components/ConfirmationModal';

export const DonationsAdminView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'donations' | 'recurring' | 'methods'>('donations');
  const [donations, setDonations] = useState<Donation[]>(() => dbPhase2.getDonations());
  const [recurringList, setRecurringList] = useState<RecurringDonation[]>(() => dbPhase2.getRecurringDonations());
  const [donationMethods, setDonationMethods] = useState<DonationMethodItem[]>(() => dbPhase2.getDonationMethods());
  const [statusFilter, setStatusFilter] = useState<'all' | 'need_approval' | 'confirmed' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Actions State
  const [selectedReceipt, setSelectedReceipt] = useState<Donation | null>(null);
  const [officialReceiptRecord, setOfficialReceiptRecord] = useState<any | null>(null);
  const [reviewingDonation, setReviewingDonation] = useState<Donation | null>(null);
  const [rejectingDonation, setRejectingDonation] = useState<Donation | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [recurringToDelete, setRecurringToDelete] = useState<{ id: string; name: string } | null>(null);
  const [methodToDelete, setMethodToDelete] = useState<{ id: string; name: string } | null>(null);
  const [verificationNotes, setVerificationNotes] = useState('');
  const [showNewDonationModal, setShowNewDonationModal] = useState(false);
  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
  const [donationToDelete, setDonationToDelete] = useState<Donation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  // Recurring Donation Modal State
  const [showRecurringModal, setShowRecurringModal] = useState(false);
  const [editingRecurring, setEditingRecurring] = useState<RecurringDonation | null>(null);
  const [recDonorName, setRecDonorName] = useState('');
  const [recDonorPhone, setRecDonorPhone] = useState('');
  const [recDonorEmail, setRecDonorEmail] = useState('');
  const [recAmount, setRecAmount] = useState(100);
  const [recFrequency, setRecFrequency] = useState<RecurringFrequency>('monthly');
  const [recCause, setRecCause] = useState('الدعم العام للاجتماعية');
  const [recIsActive, setRecIsActive] = useState(true);
  const [recNotes, setRecNotes] = useState('');

  // Donation Methods Management State
  const [methodSearch, setMethodSearch] = useState('');
  const [methodStatusFilter, setMethodStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [showMethodModal, setShowMethodModal] = useState(false);
  const [editingMethod, setEditingMethod] = useState<DonationMethodItem | null>(null);

  // Method Form State
  const [methodName, setMethodName] = useState('');
  const [methodSlug, setMethodSlug] = useState('');
  const [methodIsActive, setMethodIsActive] = useState(true);
  const [methodBankName, setMethodBankName] = useState('');
  const [methodAccountNumber, setMethodAccountNumber] = useState('');
  const [methodAccountHolder, setMethodAccountHolder] = useState('');
  const [methodInstructions, setMethodInstructions] = useState('');
  const [methodSaving, setMethodSaving] = useState(false);

  // New & Edit donation form state
  const [formDonorName, setFormDonorName] = useState('');
  const [formDonorPhone, setFormDonorPhone] = useState('');
  const [formDonorEmail, setFormDonorEmail] = useState('');
  const [formAmount, setFormAmount] = useState(500);
  const [formMethod, setFormMethod] = useState<DonationMethod>('bank_transfer');
  const [formCampaignTitle, setFormCampaignTitle] = useState('حملة الدعم العام');
  const [formTransactionRef, setFormTransactionRef] = useState('');
  const [formInitialStatus, setFormInitialStatus] = useState<DonationStatus>('confirmed');
  const [formNotes, setFormNotes] = useState('');

  const authState = authService.getState();
  const canManage = authService.hasPermission('donations_officer') || authService.hasPermission('accountant') || authService.hasRole('super_admin');
  const canVerifyPayments = authService.canVerifyPayments();

  const methodLabels: Record<string, string> = {
    online: 'إلكتروني',
    bank_transfer: 'تحويل بنكي',
    e_wallet: 'محفظة إلكترونية',
    cash: 'نقد معتمد',
  };

  const statusLabels: Record<DonationStatus, { text: string; bg: string; textCol: string; border: string }> = {
    pending: { text: 'معلق', bg: 'bg-slate-100', textCol: 'text-slate-700', border: 'border-slate-200' },
    verifying: { text: 'قيد التحقق', bg: 'bg-amber-50', textCol: 'text-amber-800', border: 'border-amber-200' },
    confirmed: { text: 'مؤكد وموثق', bg: 'bg-emerald-50', textCol: 'text-emerald-800', border: 'border-emerald-200' },
    rejected: { text: 'مرفوض', bg: 'bg-rose-50', textCol: 'text-rose-800', border: 'border-rose-200' },
    cancelled: { text: 'ملغى', bg: 'bg-slate-100', textCol: 'text-slate-500', border: 'border-slate-200' },
  };

  const frequencyLabels: Record<RecurringFrequency, string> = {
    monthly: 'شهري',
    quarterly: 'ربع سنوي',
    yearly: 'سنوي',
  };

  // 1. المزامنة التلقائية مع Supabase عند التحميل
  useEffect(() => {
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ table?: string }>;
      const table = customEvent.detail?.table;
      if (!table || table === 'donations') {
        setDonations(dbPhase2.getDonations());
      }
      if (!table || table === 'recurring_donations') {
        setRecurringList(dbPhase2.getRecurringDonations());
      }
      if (!table || table === 'donation_methods') {
        setDonationMethods(dbPhase2.getDonationMethods());
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
      window.addEventListener('focus', handleUpdate);
    }

    // مزامنة فورية وشاملة من Supabase
    dbPhase2.syncAllFromSupabase().then(() => {
      setDonations(dbPhase2.getDonations());
      setRecurringList(dbPhase2.getRecurringDonations());
      setDonationMethods(dbPhase2.getDonationMethods());
    });

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
        window.removeEventListener('focus', handleUpdate);
      }
    };
  }, []);

  // 2. تصفية التبرعات والبحث
  const filteredDonations = useMemo(() => {
    return donations.filter((d) => {
      // تصفية الحالة
      if (statusFilter === 'need_approval' && !(d.status === 'pending' || d.status === 'verifying')) return false;
      if (statusFilter === 'confirmed' && !(d.status === 'confirmed' || (d.status as string) === 'completed')) return false;
      if (statusFilter === 'rejected' && d.status !== 'rejected') return false;

      // تصفية البحث
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchName = d.donor_name.toLowerCase().includes(query);
        const matchReceipt = d.receipt_number.toLowerCase().includes(query);
        const matchCampaign = (d.campaign_title || '').toLowerCase().includes(query);
        const matchRef = (d.transaction_reference || '').toLowerCase().includes(query);
        return matchName || matchReceipt || matchCampaign || matchRef;
      }

      return true;
    });
  }, [donations, statusFilter, searchQuery]);

  // 3. الحسابات والإحصائيات الحقيقية
  const {
    totalConfirmed,
    totalPendingAmount,
    pendingApprovalsCount,
    confirmedCount,
    rejectedCount,
  } = useMemo(() => {
    let confTotal = 0;
    let pendTotal = 0;
    let pendCount = 0;
    let confCount = 0;
    let rejCount = 0;

    for (let i = 0; i < donations.length; i++) {
      const d = donations[i];

      if (d.status === 'confirmed' || (d.status as string) === 'completed') {
        confTotal += Number(d.amount) || 0;
        confCount++;
      } else if (d.status === 'pending' || d.status === 'verifying') {
        pendTotal += Number(d.amount) || 0;
        pendCount++;
      } else if (d.status === 'rejected') {
        rejCount++;
      }
    }

    return {
      totalConfirmed: confTotal,
      totalPendingAmount: pendTotal,
      pendingApprovalsCount: pendCount,
      confirmedCount: confCount,
      rejectedCount: rejCount,
    };
  }, [donations]);

  // 4. تصفية طرق السداد
  const filteredMethods = useMemo(() => {
    return donationMethods.filter((m) => {
      const matchSearch =
        !methodSearch.trim() ||
        m.name.toLowerCase().includes(methodSearch.toLowerCase()) ||
        m.slug.toLowerCase().includes(methodSearch.toLowerCase()) ||
        (m.details?.bank_name && m.details.bank_name.toLowerCase().includes(methodSearch.toLowerCase()));
      const matchStatus =
        methodStatusFilter === 'all' ||
        (methodStatusFilter === 'active' && m.is_active) ||
        (methodStatusFilter === 'inactive' && !m.is_active);
      return matchSearch && matchStatus;
    });
  }, [donationMethods, methodSearch, methodStatusFilter]);


  // ==============================================================================
  // معالجات العمليات الإدارية (CRUD Handlers)
  // ==============================================================================

  // فتح نافذة تسجيل تبرع وارد
  const handleOpenNewDonation = () => {
    setFormDonorName('');
    setFormDonorPhone('');
    setFormDonorEmail('');
    setFormAmount(500);
    setFormMethod('bank_transfer');
    setFormCampaignTitle('حملة الدعم العام');
    setFormTransactionRef('');
    setFormInitialStatus('confirmed');
    setFormNotes('');
    setShowNewDonationModal(true);
  };

  // حفظ تسجيل تبرع جديد
  const handleCreateDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    const verifierName = authState.user?.full_name || 'مدير النظام العام';

    const saved = dbPhase2.recordDonation({
      donor_name: formDonorName.trim() || 'فاعل خير',
      donor_phone: formDonorPhone.trim() || undefined,
      donor_email: formDonorEmail.trim() || undefined,
      amount: Number(formAmount),
      campaign_title: formCampaignTitle.trim() || 'حملة الدعم العام',
      payment_method: formMethod,
      transaction_reference: formTransactionRef.trim() || undefined,
      status: formInitialStatus,
      verified_by: formInitialStatus === 'confirmed' ? verifierName : undefined,
      notes: formNotes.trim() || undefined,
    });

    setDonations(dbPhase2.getDonations());
    setShowNewDonationModal(false);
    setFeedback({
      text: `تم تسجيل سند التبرع رقم ${saved.receipt_number} بنجاح ومزامنته مع قاعدة البيانات.`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  // فتح نافذة تعديل التبرع
  const handleOpenEditDonation = (d: Donation) => {
    setEditingDonation(d);
    setFormDonorName(d.donor_name);
    setFormDonorPhone(d.donor_phone || '');
    setFormDonorEmail(d.donor_email || '');
    setFormAmount(d.amount);
    setFormMethod(d.payment_method);
    setFormCampaignTitle(d.campaign_title || 'حملة الدعم العام');
    setFormTransactionRef(d.transaction_reference || '');
    setFormInitialStatus(d.status);
    setFormNotes(d.notes || '');
  };

  // حفظ تعديل التبرع
  const handleSaveEditDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDonation) return;

    const res = await dbPhase2.updateDonation(editingDonation.id, {
      donor_name: formDonorName.trim() || 'فاعل خير',
      donor_phone: formDonorPhone.trim() || undefined,
      donor_email: formDonorEmail.trim() || undefined,
      amount: Number(formAmount),
      campaign_title: formCampaignTitle.trim() || 'حملة الدعم العام',
      payment_method: formMethod,
      transaction_reference: formTransactionRef.trim() || undefined,
      status: formInitialStatus,
      notes: formNotes.trim() || undefined,
      verified_by:
        formInitialStatus === 'confirmed'
          ? editingDonation.verified_by || authState.user?.full_name || 'مدير النظام'
          : undefined,
    });

    if (res.success) {
      setDonations(dbPhase2.getDonations());
      setEditingDonation(null);
      setFeedback({ text: 'تم تعديل بيانات سند التبرع ومزامنتها بنجاح.', isError: false });
      setTimeout(() => setFeedback(null), 3500);
    } else {
      setFeedback({ text: res.message, isError: true });
    }
  };

  // حذف سند التبرع عبر الحوار التأكيدي
  const handleDeleteDonation = (donation: Donation) => {
    setDonationToDelete(donation);
  };

  // تأكيد وتنفيذ الحذف النهائي من قاعدة البيانات والحالة
  const handleConfirmDelete = async () => {
    if (!donationToDelete) return;
    setIsDeleting(true);
    try {
      const receiptNum = donationToDelete.receipt_number;
      const id = donationToDelete.id;
      const deleted = await dbPhase2.deleteDonation(id);
      if (deleted) {
        setDonations(dbPhase2.getDonations());
        setFeedback({
          text: `تم حذف سند التبرع رقم "${receiptNum}" بنجاح من قاعدة البيانات وتحديث الإحصائيات فوراً.`,
          isError: false,
        });
        setTimeout(() => setFeedback(null), 3500);
      } else {
        setFeedback({ text: 'فشل حذف السند المطلوب من قاعدة البيانات.', isError: true });
        setTimeout(() => setFeedback(null), 3500);
      }
    } catch (err: any) {
      setFeedback({ text: err?.message || 'حدث خطأ أثناء محاولة الحذف.', isError: true });
      setTimeout(() => setFeedback(null), 3500);
    } finally {
      setIsDeleting(false);
      setDonationToDelete(null);
    }
  };

  // تأكيد واعتماد مباشر للدفع
  const handleQuickApprove = async (d: Donation) => {
    if (!canVerifyPayments) {
      setFeedback({ text: 'عفواً، لا تملك صلاحية اعتماد المدفوعات في النظام', isError: true });
      return;
    }
    const verifierName = authState.user?.full_name || 'مدير النظام العام';
    const res = await dbPhase2.verifyDonation(d.id, 'approve', verifierName, 'تم الاعتماد المباشر من لوحة الإدارة');
    if (res.success) {
      setFeedback({ text: `تم اعتماد وتأكيد سند التبرع ${d.receipt_number} بنجاح`, isError: false });
      setDonations(dbPhase2.getDonations());
      setTimeout(() => setFeedback(null), 3500);
    } else {
      setFeedback({ text: res.message, isError: true });
    }
  };

  // مراجعة واعتماد عبر النافذة التفصيلية
  const handleApprove = async (donation: Donation, note?: string) => {
    if (!canVerifyPayments) {
      setFeedback({ text: 'عفواً، لا تملك صلاحية اعتماد المدفوعات في النظام', isError: true });
      return;
    }
    const verifierName = authState.user?.full_name || 'مدير النظام العام';
    const res = await dbPhase2.verifyDonation(donation.id, 'approve', verifierName, note);
    if (res.success) {
      setFeedback({ text: res.message, isError: false });
      setDonations(dbPhase2.getDonations());
      setReviewingDonation(null);
      setVerificationNotes('');
      setTimeout(() => setFeedback(null), 4000);
    } else {
      setFeedback({ text: res.message, isError: true });
    }
  };

  // رفض العملية (يفتح نافذة السبب إذا لم يُدخل السبب مسبقاً)
  const handleReject = async (donation: Donation, note?: string) => {
    if (!canVerifyPayments) {
      setFeedback({ text: 'عفواً، لا تملك صلاحية مراجعة أو رفض المدفوعات', isError: true });
      return;
    }
    const cleanNote = note?.trim();
    if (!cleanNote) {
      setRejectingDonation(donation);
      setRejectReasonInput('');
      return;
    }
    const verifierName = authState.user?.full_name || 'مدير النظام العام';
    const res = await dbPhase2.verifyDonation(donation.id, 'reject', verifierName, cleanNote);
    setFeedback({ text: res.message, isError: false });
    setDonations(dbPhase2.getDonations());
    setReviewingDonation(null);
    setRejectingDonation(null);
    setRejectReasonInput('');
    setVerificationNotes('');
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleConfirmRejectModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingDonation) return;
    const reason = rejectReasonInput.trim() || 'عدم ثبوت التحويل البنكي أو نقص الإثبات';
    await handleReject(rejectingDonation, reason);
  };

  useEffect(() => {
    if (!selectedReceipt?.id) {
      setOfficialReceiptRecord(null);
      return;
    }
    const localRec = dbPhase2.getDonationReceipts(selectedReceipt.id)[0] || null;
    setOfficialReceiptRecord(localRec);
    dbPhase2
      .fetchDonationReceiptsAsync(selectedReceipt.id)
      .then((rows) => {
        if (rows.length > 0) setOfficialReceiptRecord(rows[0]);
      })
      .catch(() => {});
  }, [selectedReceipt?.id]);

  // إصدار واعتماد السند المالي الرسمي
  const handleCertifyReceipt = async (d: Donation) => {
    const verifierName = authState.user?.full_name || 'المدير المالي العام';
    const res = await dbPhase2.certifyDonationReceipt(d.id, verifierName);
    if (res.success && res.donation) {
      setDonations(dbPhase2.getDonations());
      setSelectedReceipt(res.donation);
      if (res.receipt) setOfficialReceiptRecord(res.receipt);
      setFeedback({ text: res.message, isError: false });
      setTimeout(() => setFeedback(null), 3500);
    }
  };

  // تحديث ومزامنة البيانات مع Supabase يدوياً
  const handleRefreshData = async () => {
    await dbPhase2.syncAllFromSupabase();
    setDonations(dbPhase2.getDonations());
    setRecurringList(dbPhase2.getRecurringDonations());
    setDonationMethods(dbPhase2.getDonationMethods());
    setFeedback({
      text: 'تمت مزامنة وتحديث السجلات مباشرة مع قاعدة بيانات Supabase بنجاح.',
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  // ==============================================================================
  // معالجات أصدقاء الاجتماعية (Recurring Donations Handlers)
  // ==============================================================================

  const handleOpenAddRecurring = () => {
    setEditingRecurring(null);
    setRecDonorName('');
    setRecDonorPhone('');
    setRecDonorEmail('');
    setRecAmount(100);
    setRecFrequency('monthly');
    setRecCause('الدعم العام للاجتماعية');
    setRecIsActive(true);
    setRecNotes('');
    setShowRecurringModal(true);
  };

  const handleOpenEditRecurring = (r: RecurringDonation) => {
    setEditingRecurring(r);
    setRecDonorName(r.donor_name);
    setRecDonorPhone(r.donor_phone || '');
    setRecDonorEmail(r.donor_email || '');
    setRecAmount(r.amount);
    setRecFrequency(r.frequency);
    setRecCause(r.campaign_or_cause);
    setRecIsActive(r.is_active);
    setRecNotes(r.notes || '');
    setShowRecurringModal(true);
  };

  const handleSaveRecurringSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recDonorName.trim()) {
      setFeedback({ text: 'يرجى كتابة اسم المشترك', isError: true });
      return;
    }

    await dbPhase2.saveRecurringDonation({
      id: editingRecurring?.id,
      donor_name: recDonorName.trim(),
      donor_phone: recDonorPhone.trim() || undefined,
      donor_email: recDonorEmail.trim() || undefined,
      amount: Number(recAmount),
      frequency: recFrequency,
      campaign_or_cause: recCause.trim() || 'الدعم العام للاجتماعية',
      is_active: recIsActive,
      notes: recNotes.trim() || undefined,
    });

    setRecurringList(dbPhase2.getRecurringDonations());
    setShowRecurringModal(false);
    setFeedback({
      text: editingRecurring ? 'تم تعديل اشتراك صديق الاجتماعية بنجاح' : 'تم إضافة المشترك الدوري الجديد بنجاح',
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleToggleRecurring = (id: string) => {
    dbPhase2.toggleRecurring(id);
    setRecurringList(dbPhase2.getRecurringDonations());
  };

  const handleDeleteRecurring = (id: string, name: string) => {
    setRecurringToDelete({ id, name });
  };

  const handleConfirmDeleteRecurring = async () => {
    if (!recurringToDelete) return;
    const { id, name } = recurringToDelete;
    setRecurringToDelete(null);
    const deleted = await dbPhase2.deleteRecurringDonation(id);
    if (deleted) {
      setRecurringList(dbPhase2.getRecurringDonations());
      setFeedback({ text: `تم حذف اشتراك "${name}" بنجاح`, isError: false });
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  // ==============================================================================
  // معالجات طرق السداد (Donation Methods Handlers)
  // ==============================================================================

  const handleOpenAddMethod = () => {
    setEditingMethod(null);
    setMethodName('');
    setMethodSlug('');
    setMethodIsActive(true);
    setMethodBankName('');
    setMethodAccountNumber('');
    setMethodAccountHolder('');
    setMethodInstructions('');
    setShowMethodModal(true);
  };

  const handleOpenEditMethod = (method: DonationMethodItem) => {
    setEditingMethod(method);
    setMethodName(method.name);
    setMethodSlug(method.slug);
    setMethodIsActive(method.is_active);
    setMethodBankName(method.details?.bank_name || '');
    setMethodAccountNumber(method.details?.account_number || '');
    setMethodAccountHolder(method.details?.account_holder || '');
    setMethodInstructions(method.details?.instructions || '');
    setShowMethodModal(true);
  };

  const handleSaveMethodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!methodName.trim()) {
      setFeedback({ text: 'يرجى إدخال اسم طريقة السداد', isError: true });
      return;
    }
    setMethodSaving(true);
    try {
      const slug = methodSlug.trim() || methodName.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
      const res = await dbPhase2.saveDonationMethod({
        id: editingMethod?.id,
        name: methodName.trim(),
        slug: slug || `method_${Date.now()}`,
        is_active: methodIsActive,
        details: {
          bank_name: methodBankName.trim() || undefined,
          account_number: methodAccountNumber.trim() || undefined,
          account_holder: methodAccountHolder.trim() || undefined,
          instructions: methodInstructions.trim() || undefined,
        },
      });

      if (res.success) {
        setDonationMethods(dbPhase2.getDonationMethods());
        setShowMethodModal(false);
        setFeedback({
          text: editingMethod ? 'تم تعديل طريقة السداد وتحديثها بنجاح' : 'تم إضافة طريقة السداد الجديدة بنجاح',
          isError: false,
        });
        setTimeout(() => setFeedback(null), 3500);
      }
    } catch (err: any) {
      setFeedback({ text: err.message || 'فشل حفظ طريقة السداد', isError: true });
    } finally {
      setMethodSaving(false);
    }
  };

  const handleToggleMethodStatus = async (id: string) => {
    const newStatus = await dbPhase2.toggleDonationMethodStatus(id);
    setDonationMethods(dbPhase2.getDonationMethods());
    setFeedback({
      text: `تم ${newStatus ? 'تفعيل وإظهار' : 'تعطيل وإخفاء'} طريقة السداد بنجاح`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleDeleteMethod = (id: string, name: string) => {
    setMethodToDelete({ id, name });
  };

  const handleConfirmDeleteMethod = async () => {
    if (!methodToDelete) return;
    const { id, name } = methodToDelete;
    setMethodToDelete(null);
    const deleted = await dbPhase2.deleteDonationMethod(id);
    if (deleted) {
      setDonationMethods(dbPhase2.getDonationMethods());
      setFeedback({ text: `تم حذف طريقة السداد "${name}" بنجاح`, isError: false });
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header with Quick Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-black text-slate-900">سجل التبرعات وأصدقاء الاجتماعية</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            إدارة وتدقيق التبرعات الفعلية وإصدار السندات والإيصالات المعتمدة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* زر تحديث ومزامنة السجلات من قاعدة البيانات */}
          <button
            type="button"
            onClick={handleRefreshData}
            title="تحديث ومزامنة السجلات مباشرة مع Supabase"
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition cursor-pointer border border-slate-200"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {canManage && (
            activeTab === 'methods' ? (
              <button
                onClick={handleOpenAddMethod}
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة طريقة سداد جديدة</span>
              </button>
            ) : activeTab === 'recurring' ? (
              <button
                onClick={handleOpenAddRecurring}
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مشترك دوري جديد</span>
              </button>
            ) : (
              <button
                onClick={handleOpenNewDonation}
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>تسجيل تبرع وارد</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* 2. Summary Counters (100% متطابقة مع الواجهة) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">إجمالي التبرعات المؤكدة</span>
          <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums">
            {totalConfirmed.toLocaleString('ar-SA')} ر.س
          </div>
          <span className="text-[10px] text-slate-400 mt-0.5 block">متحقق منها ومقيدة في الحسابات الرسمية</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">عدد العمليات المسجلة</span>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">{donations.length}</div>
          <span className="text-[10px] text-slate-400 mt-0.5 block">سندات قبض مقيدة</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">
            {activeTab === 'methods' ? 'طرق السداد المعتمدة' : 'اشتراكات أصدقاء الاجتماعية'}
          </span>
          <div className="text-2xl font-black text-blue-800 font-mono tabular-nums">
            {activeTab === 'methods'
              ? `${donationMethods.filter((m) => m.is_active).length} / ${donationMethods.length}`
              : recurringList.filter((r) => r.is_active).length}
          </div>
          <span className="text-[10px] text-slate-400 mt-0.5 block">
            {activeTab === 'methods' ? 'طرق سداد مفعلة بنجاح' : 'تبرعات دورية نشطة'}
          </span>
        </div>
      </div>

      {/* 3. Sub Tabs Switch & Verification Filter */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex gap-2 p-1 bg-slate-200/70 rounded-xl w-fit overflow-x-auto max-w-full">
          <button
            onClick={() => setActiveTab('donations')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
              activeTab === 'donations' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            سجل التبرعات ({donations.length})
          </button>
          <button
            onClick={() => setActiveTab('recurring')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
              activeTab === 'recurring' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            أصدقاء الاجتماعية (الدورية) ({recurringList.length})
          </button>
          <button
            onClick={() => setActiveTab('methods')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
              activeTab === 'methods' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            طرق السداد المعتمدة ({donationMethods.length})
          </button>
        </div>

        {activeTab === 'methods' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <input
                type="text"
                placeholder="بحث في طرق السداد..."
                value={methodSearch}
                onChange={(e) => setMethodSearch(e.target.value)}
                className="pl-3 pr-8 py-1.5 text-xs rounded-xl border border-slate-300 w-44 font-sans"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setMethodStatusFilter('all')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  methodStatusFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                الكل ({donationMethods.length})
              </button>
              <button
                onClick={() => setMethodStatusFilter('active')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  methodStatusFilter === 'active' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                }`}
              >
                المفعلة ({donationMethods.filter((m) => m.is_active).length})
              </button>
              <button
                onClick={() => setMethodStatusFilter('inactive')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  methodStatusFilter === 'inactive' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500'
                }`}
              >
                المعطلة ({donationMethods.filter((m) => !m.is_active).length})
              </button>
            </div>
          </div>
        )}

        {activeTab === 'donations' && (
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                statusFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              الكل ({donations.length})
            </button>
            <button
              onClick={() => setStatusFilter('need_approval')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
                statusFilter === 'need_approval'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-amber-800 hover:bg-amber-100/60'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>بحاجة للاعتماد ({pendingApprovalsCount})</span>
            </button>
            <button
              onClick={() => setStatusFilter('confirmed')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                statusFilter === 'confirmed' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
              }`}
            >
              مؤكد وموثق ({confirmedCount})
            </button>
            <button
              onClick={() => setStatusFilter('rejected')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                statusFilter === 'rejected' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500'
              }`}
            >
              مرفوض ({rejectedCount})
            </button>
          </div>
        )}
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 animate-fadeIn ${
            feedback.isError ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.isError ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* تنبيه الرقابة المالية: التحقق من مراجعة المدفوعات */}
      {pendingApprovalsCount > 0 && activeTab === 'donations' && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-xl text-amber-700 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-black text-amber-900">
                طابور تدقيق واعتماد المدفوعات ({pendingApprovalsCount} عمليات بانتظار المراجعة)
              </h4>
              <p className="text-[11px] text-amber-800 mt-0.5">
                إجمالي المبالغ المعلقة: {totalPendingAmount.toLocaleString('ar-SA')} ر.س. لن تُدرج هذه المبالغ في العدادات العامة للشفافية حتى يتم مراجعتها واعتمادها حصراً من قِبل الأدمن أو المخول المالي.
              </p>
            </div>
          </div>
          <button
            onClick={() => setStatusFilter('need_approval')}
            className="px-3.5 py-1.5 text-xs font-bold text-white bg-amber-700 hover:bg-amber-800 rounded-xl transition shrink-0 cursor-pointer"
          >
            تصفية المعلق فقط
          </button>
        </div>
      )}

      {/* 4. Main Tab Content */}
      {activeTab === 'donations' ? (
        filteredDonations.length === 0 ? (
          <EmptyState
            icon={HeartHandshake}
            title="لا توجد تبرعات مطابقة للتصفية"
            description="لم يتم العثور على أي سندات تبرع تطابق حالة التصفية الحالية، أو تم تنظيف السجلات التجريبية."
            actionText={canManage ? "تسجيل تبرع وارد جديد" : undefined}
            onAction={canManage ? handleOpenNewDonation : undefined}
            className="bg-white py-16"
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold whitespace-nowrap">
                  <tr>
                    <th className="py-3.5 px-4">رقم الإيصال</th>
                    <th className="py-3.5 px-4">المتبرع</th>
                    <th className="py-3.5 px-4">المبلغ</th>
                    <th className="py-3.5 px-4">الجهة / الحملة</th>
                    <th className="py-3.5 px-4">طريقة الدفع</th>
                    <th className="py-3.5 px-4">رقم المرجع / الإشعار</th>
                    <th className="py-3.5 px-4">الحالة</th>
                    <th className="py-3.5 px-4">التاريخ</th>
                    <th className="py-3.5 px-4 text-center">الإجراءات والاعتماد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredDonations.map((d) => {
                    const st = statusLabels[d.status] || statusLabels.pending;
                    const isPending = d.status === 'pending' || d.status === 'verifying';
                    return (
                      <tr key={d.id} className={`hover:bg-slate-50/70 transition ${isPending ? 'bg-amber-50/30' : ''}`}>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-800" dir="ltr">
                          <div className="flex items-center gap-1.5">
                            {d.is_certified && (
                              <span title="سند معتمد وموثق رسمياً">
                                <Award className="w-3.5 h-3.5 text-amber-500" />
                              </span>
                            )}
                            <span>{d.receipt_number}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          <div>
                            <span>{d.donor_name}</span>
                            {d.donor_phone && (
                              <span className="block text-[10px] text-slate-400 font-mono" dir="ltr">
                                {d.donor_phone}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-black text-emerald-700 tabular-nums whitespace-nowrap">
                          {d.amount.toLocaleString('ar-SA')} ر.س
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{d.campaign_title || 'الدعم العام'}</td>
                        <td className="py-3.5 px-4">
                          <span className="text-[11px] text-slate-500">{methodLabels[d.payment_method] || d.payment_method}</span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                          {d.transaction_reference || '—'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${st.bg} ${st.textCol} ${st.border}`}
                          >
                            {st.text}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-400 text-[11px] whitespace-nowrap" dir="ltr">
                          {new Date(d.created_at).toLocaleDateString('ar-SA')}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                            {/* أزرار التدقيق والاعتماد السريع إن كانت معلقة */}
                            {isPending && canVerifyPayments && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleQuickApprove(d)}
                                  className="p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition cursor-pointer"
                                  title="تأكيد واعتماد الدفعة مباشرة"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReviewingDonation(d)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-2xs transition cursor-pointer"
                                  title="مراجعة وتدقيق الإشعار والحساب"
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  <span>مراجعة</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReject(d)}
                                  className="p-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer"
                                  title="رفض العملية"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}

                            {/* زر إصدار واعتماد السند الرسمي */}
                            <button
                              type="button"
                              onClick={() => handleCertifyReceipt(d)}
                              className={`p-1.5 rounded-lg transition cursor-pointer ${
                                d.is_certified
                                  ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200'
                                  : 'text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200'
                              }`}
                              title={d.is_certified ? 'عرض السند المعتمد والموثق' : 'إصدار واعتماد سند رسمي'}
                            >
                              <Award className="w-3.5 h-3.5" />
                            </button>

                            {/* زر عرض وطباعة السند */}
                            <button
                              type="button"
                              onClick={() => setSelectedReceipt(d)}
                              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer border border-slate-200"
                              title="عرض وطباعة سند القبض"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>

                            {/* زر التعديل */}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditDonation(d)}
                                className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-lg transition cursor-pointer border border-slate-200"
                                title="تعديل بيانات السند"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* زر الحذف */}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleDeleteDonation(d)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer border border-slate-200 hover:border-rose-300"
                                title="حذف السند من قاعدة البيانات"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
        )
      ) : activeTab === 'recurring' ? (
        /* Recurring Donations Tab */
        recurringList.length === 0 ? (
          <EmptyState
            icon={Repeat}
            title="لا توجد اشتراكات دورية مسجلة حاليًا"
            description="برنامج أصدقاء الاجتماعية يتيح التبرع الدوري المنتظم (شهري، ربع سنوي، سنوي) لدعم استدامة البرامج."
            actionText={canManage ? "إضافة مشترك دوري جديد" : undefined}
            onAction={canManage ? handleOpenAddRecurring : undefined}
            className="bg-white py-16"
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold whitespace-nowrap">
                  <tr>
                    <th className="py-3.5 px-4">المشترك</th>
                    <th className="py-3.5 px-4">رقم التواصل</th>
                    <th className="py-3.5 px-4">الدورية</th>
                    <th className="py-3.5 px-4">المبلغ المتكرر</th>
                    <th className="py-3.5 px-4">المجال المدعوم</th>
                    <th className="py-3.5 px-4">الحالة</th>
                    <th className="py-3.5 px-4 text-center">الإجراءات والتحكم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {recurringList.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        <div>
                          <span>{r.donor_name}</span>
                          {r.donor_email && (
                            <span className="block text-[10px] text-slate-400 font-mono">{r.donor_email}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600" dir="ltr">
                        {r.donor_phone || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {frequencyLabels[r.frequency] || r.frequency}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-black text-blue-800 whitespace-nowrap">
                        {r.amount.toLocaleString('ar-SA')} ر.س
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{r.campaign_or_cause}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            r.is_active ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {r.is_active ? 'مفعل' : 'متوقف'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleRecurring(r.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                              r.is_active
                                ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {r.is_active ? 'إيقاف مؤقت' : 'تفعيل'}
                          </button>

                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEditRecurring(r)}
                                className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-lg transition cursor-pointer border border-slate-200"
                                title="تعديل بيانات المشترك"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRecurring(r.id, r.donor_name)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer border border-slate-200"
                                title="حذف الاشتراك"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* إدارة وتعديل طرق السداد (Donation Methods) */
        <div className="space-y-4">
          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-100 rounded-xl text-blue-700 shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-blue-900">
                  جدول طرق السداد الرسمي (donation_methods)
                </h4>
                <p className="text-[11px] text-blue-800 mt-0.5">
                  التحكم الكامل في طرق ووسائل السداد المعتمدة للتبرعات، وتفعيلها أو تعطيلها، وتعديل المسميات والتفاصيل البنكية لتنعكس فوراً في نافذة التبرع للمستخدمين.
                </p>
              </div>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={handleOpenAddMethod}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition cursor-pointer shadow-xs shrink-0 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة طريقة سداد جديدة</span>
              </button>
            )}
          </div>

          {filteredMethods.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="لا توجد طرق سداد مطابقة"
              description="لم يتم العثور على أي طريقة سداد تطابق معايير البحث أو التصفية الحالية."
              className="bg-white py-16"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMethods.map((m) => (
                <div
                  key={m.id}
                  className={`bg-white rounded-2xl border p-5 shadow-xs transition-all flex flex-col justify-between ${
                    m.is_active ? 'border-slate-200 hover:border-blue-300' : 'border-slate-200/60 bg-slate-50/60 opacity-80'
                  }`}
                >
                  <div>
                    {/* Top Bar: Name, Slug & Active Badge */}
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <div className={`p-2 rounded-xl shrink-0 ${m.is_active ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-400'}`}>
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">{m.name}</h4>
                          <span className="font-mono text-[10px] text-slate-400 block dir-ltr text-right mt-0.5">
                            slug: {m.slug}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          m.is_active
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {m.is_active ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>مفعلة (Active)</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3 text-rose-600" />
                            <span>معطلة (Inactive)</span>
                          </>
                        )}
                      </span>
                    </div>

                    {/* Details Content */}
                    <div className="py-3 space-y-2 text-xs">
                      {m.details?.bank_name && (
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-500">البنك / المزود:</span>
                          <span className="font-medium text-slate-900">{m.details.bank_name}</span>
                        </div>
                      )}

                      {m.details?.account_holder && (
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <span className="font-bold text-slate-500">اسم المستفيد:</span>
                          <span className="font-medium text-slate-900">{m.details.account_holder}</span>
                        </div>
                      )}

                      {m.details?.account_number && (
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <span className="font-bold text-slate-500">رقم الحساب / الآيبان:</span>
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded text-[11px]" dir="ltr">
                            {m.details.account_number}
                          </span>
                        </div>
                      )}

                      {m.details?.instructions && (
                        <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mt-2 leading-relaxed">
                          {m.details.instructions}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => handleToggleMethodStatus(m.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        m.is_active
                          ? 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                      }`}
                    >
                      {m.is_active ? 'تعطيل / إخفاء' : 'تفعيل / إظهار في نافذة الدفع'}
                    </button>

                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditMethod(m)}
                          className="p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition cursor-pointer border border-slate-200"
                          title="تعديل الطريقة"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMethod(m.id, m.name)}
                          className="p-2 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition cursor-pointer border border-slate-200"
                          title="حذف الطريقة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==============================================================================
          MODALS & DIALOGS
      ============================================================================== */}

      {/* Modal: New / Edit Donation */}
      {(showNewDonationModal || editingDonation) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingDonation ? `تعديل سند التبرع (${editingDonation.receipt_number})` : 'تسجيل تبرع وارد جديد'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowNewDonationModal(false);
                  setEditingDonation(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={editingDonation ? handleSaveEditDonation : handleCreateDonation} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المتبرع *</label>
                <input
                  type="text"
                  required
                  value={formDonorName}
                  onChange={(e) => setFormDonorName(e.target.value)}
                  placeholder="فاعل خير"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="tel"
                    value={formDonorPhone}
                    onChange={(e) => setFormDonorPhone(e.target.value)}
                    placeholder="+9665xxxxxxxx أو 77xxxxxxx"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left focus:outline-none focus:border-blue-600"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    value={formDonorEmail}
                    onChange={(e) => setFormDonorEmail(e.target.value)}
                    placeholder="donor@example.com"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left focus:outline-none focus:border-blue-600"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">قيمة التبرع (ر.س) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formAmount}
                    onChange={(e) => setFormAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono font-bold text-emerald-700 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">طريقة السداد *</label>
                  <select
                    value={formMethod}
                    onChange={(e) => setFormMethod(e.target.value as DonationMethod)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                  >
                    <option value="bank_transfer">تحويل بنكي مباشر</option>
                    <option value="online">دفع إلكتروني (بطاقة مدى/ائتمان)</option>
                    <option value="e_wallet">محفظة إلكترونية</option>
                    <option value="cash">نقد معتمد</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الجهة أو الحملة المخصصة</label>
                  <input
                    type="text"
                    list="admin-donation-targets-list"
                    value={formCampaignTitle}
                    onChange={(e) => setFormCampaignTitle(e.target.value)}
                    placeholder="مثال: حملة الدعم العام أو اسم الحملة/المبادرة/المشروع"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600"
                  />
                  <datalist id="admin-donation-targets-list">
                    <option value="حملة الدعم العام" />
                    {dbPhase2.getCampaigns().filter((c) => !c.deleted_at).map((c) => (
                      <option key={`c-${c.id}`} value={c.title} />
                    ))}
                    {dbPhase2.getInitiatives().filter((i) => i.is_visible !== false).map((i) => (
                      <option key={`i-${i.id}`} value={i.name} />
                    ))}
                    {dbPhase2.getProjects().filter((p) => !p.deleted_at).map((p) => (
                      <option key={`p-${p.id}`} value={p.title} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الرقم المرجعي / رقم العملية</label>
                  <input
                    type="text"
                    value={formTransactionRef}
                    onChange={(e) => setFormTransactionRef(e.target.value)}
                    placeholder="مثال: TXN-8941203"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left focus:outline-none focus:border-blue-600"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">حالة السند *</label>
                <select
                  value={formInitialStatus}
                  onChange={(e) => setFormInitialStatus(e.target.value as DonationStatus)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                >
                  <option value="confirmed">مؤكد وموثق (معتمد في الحسابات)</option>
                  <option value="verifying">قيد التحقق (بحاجة لمراجعة)</option>
                  <option value="pending">معلق</option>
                  <option value="rejected">مرفوض</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات التبرع</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="ملاحظات المتبرع أو تفاصيل إضافية..."
                  className="w-full p-2 text-xs rounded-xl border border-slate-300 resize-none focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewDonationModal(false);
                    setEditingDonation(null);
                  }}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
                >
                  {editingDonation ? 'حفظ التعديلات' : 'حفظ وتوثيق التبرع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Recurring Donation */}
      {showRecurringModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <div className="flex items-center gap-2">
                <Repeat className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingRecurring ? 'تعديل اشتراك صديق الاجتماعية' : 'إضافة مشترك دوري جديد (أصدقاء الاجتماعية)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRecurringModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRecurringSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المشترك / فاعل الخير *</label>
                <input
                  type="text"
                  required
                  value={recDonorName}
                  onChange={(e) => setRecDonorName(e.target.value)}
                  placeholder="مثال: فاعل خير أو محمد أحمد"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="tel"
                    value={recDonorPhone}
                    onChange={(e) => setRecDonorPhone(e.target.value)}
                    placeholder="+9665xxxxxxxx"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left focus:outline-none focus:border-blue-600"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    value={recDonorEmail}
                    onChange={(e) => setRecDonorEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left focus:outline-none focus:border-blue-600"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ الدوري (ر.س) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={recAmount}
                    onChange={(e) => setRecAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono font-bold text-blue-800 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">دورية التبرع *</label>
                  <select
                    value={recFrequency}
                    onChange={(e) => setRecFrequency(e.target.value as RecurringFrequency)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                  >
                    <option value="monthly">شهري</option>
                    <option value="quarterly">ربع سنوي</option>
                    <option value="yearly">سنوي</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">المجال أو البرنامج المدعوم</label>
                <input
                  type="text"
                  value={recCause}
                  onChange={(e) => setRecCause(e.target.value)}
                  placeholder="مثال: رعاية الأسر المنتجة، الدعم العام، الأيتام"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  placeholder="أي تعليمات حول طريقة التحويل أو السداد الدوري..."
                  className="w-full p-2 text-xs rounded-xl border border-slate-300 resize-none focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  id="recActiveCheck"
                  checked={recIsActive}
                  onChange={(e) => setRecIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
                <label htmlFor="recActiveCheck" className="text-xs font-bold text-slate-800 cursor-pointer">
                  تفعيل الاشتراك الدوري وحسابه في الإحصائيات
                </label>
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  onClick={() => setShowRecurringModal(false)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
                >
                  {editingRecurring ? 'حفظ التعديلات' : 'إضافة المشترك'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Official Receipt Viewer & Certified Voucher */}
      {selectedReceipt && (
        <div className="receipt-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4 print:p-0 print:bg-transparent print:static print:inset-auto">
          <div
            id="official-donation-receipt"
            className="receipt-printable-card w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl text-right border-2 border-blue-600 print:shadow-none print:m-auto print:border-2 print:border-blue-600 print:p-8 relative"
          >
            {/* Receipt Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <img
                  src={(() => {
                    try {
                      const raw = localStorage.getItem('al_ijtimaiah_db_settings');
                      const val = raw ? JSON.parse(raw)?.value : null;
                      return val?.logo_url && val.logo_url !== '/logo-reform.svg' ? val.logo_url : '/logo-alijtimaiah.png';
                    } catch {
                      return '/logo-alijtimaiah.png';
                    }
                  })()}
                  alt=""
                  className="w-9 h-9 rounded-lg bg-blue-700 p-0.5 object-contain"
                  onError={(e) => { (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png'; }}
                />
                <div>
                  <h4 className="text-xs font-black text-slate-900">منصة الاجتماعية</h4>
                  <p className="text-[9px] text-amber-600 font-bold">سند قبض وتبرع رسمي معتمد</p>
                </div>
              </div>
              <div className="text-left">
                <span className="font-mono text-xs font-bold text-slate-700 block" dir="ltr">
                  {selectedReceipt.receipt_number}
                </span>
                <span className="text-[9px] text-slate-400">سند نظامي موثق</span>
              </div>
            </div>

            {/* ختم الاعتماد المالي الرسمي (Certified Seal) */}
            {selectedReceipt.is_certified && (
              <div className="my-3 p-2.5 rounded-2xl bg-amber-50/80 border border-amber-300 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <span className="text-[11px] font-black text-amber-900 block">
                      سند معتمد وموثق بالحسابات الرسمية
                    </span>
                    <span className="text-[9px] text-amber-700">
                      معتمد من: {selectedReceipt.certified_by || 'الإدارة المالية'}
                    </span>
                  </div>
                </div>
                <span className="text-[9px] font-mono text-emerald-700 font-bold bg-white px-2 py-0.5 rounded-full border border-emerald-300">
                  VERIFIED
                </span>
              </div>
            )}

            {/* Receipt Body */}
            <div className="py-3 space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl flex justify-between items-center print:bg-slate-50">
                <span className="text-slate-500 font-bold">المبلغ المستلم:</span>
                <span className="text-lg font-black text-emerald-700 font-mono">
                  {selectedReceipt.amount.toLocaleString('ar-SA')} ر.س
                </span>
              </div>

              <div className="space-y-1.5 text-slate-600 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                <p><strong>وصلنا من:</strong> {selectedReceipt.donor_name}</p>
                {selectedReceipt.donor_phone && (
                  <p><strong>رقم الهاتف:</strong> <span className="font-mono" dir="ltr">{selectedReceipt.donor_phone}</span></p>
                )}
                <p><strong>المخصص لصالح:</strong> {selectedReceipt.campaign_title || 'الدعم الاجتماعي العام'}</p>
                <p><strong>طريقة السداد:</strong> {methodLabels[selectedReceipt.payment_method] || selectedReceipt.payment_method}</p>
                {selectedReceipt.transaction_reference && (
                  <p><strong>الرقم المرجعي:</strong> <span className="font-mono" dir="ltr">{selectedReceipt.transaction_reference}</span></p>
                )}
                <p><strong>تاريخ التوثيق:</strong> {new Date(selectedReceipt.created_at).toLocaleString('ar-SA')}</p>
                {officialReceiptRecord && (
                  <div className="pt-2 mt-2 border-t border-slate-200/80 space-y-1 text-[11px] text-emerald-900">
                    <p>
                      <strong>رقم السند المالي الرسمي:</strong>{' '}
                      <span className="font-mono" dir="ltr">{officialReceiptRecord.receipt_number}</span>
                    </p>
                    {officialReceiptRecord.issued_at && (
                      <p>
                        <strong>تاريخ الإصدار الرسمي:</strong>{' '}
                        {new Date(officialReceiptRecord.issued_at).toLocaleString('ar-SA')}
                      </p>
                    )}
                    {officialReceiptRecord.tax_exempt_info && (
                      <p>
                        <strong>بيان الإعفاء الضريبي والاعتماد:</strong> {officialReceiptRecord.tax_exempt_info}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t text-center text-[10px] text-slate-500 space-y-1">
                <p>شكر الله سعيكم وأخلف عليكم بالبركة والخير. سند صادر من النواة الرقمية لمنصة الاجتماعية.</p>
                <p className="font-mono text-[10px] text-blue-700 font-semibold" dir="ltr">
                  https://alijtimaiya.com · info@alijtimaiya.com
                </p>
              </div>
            </div>

            {/* Actions: إخفاء الأزرار عند الطباعة */}
            <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 print:hidden no-print" data-print-hide="true">
              <div>
                {!selectedReceipt.is_certified && canVerifyPayments && (
                  <button
                    type="button"
                    onClick={() => handleCertifyReceipt(selectedReceipt)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl transition cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>اعتماد رسمي للسند</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs print:hidden"
                  data-print-hide="true"
                  title="طباعة السند الرسمي"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة السند</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedReceipt(null)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer print:hidden"
                  data-print-hide="true"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Review & Verify Donation Payment (مراجعة وتأكيد مدفوعات المتبرعين) */}
      {reviewingDonation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right border-2 border-amber-500">
            <div className="flex items-center justify-between pb-4 border-b">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-100 rounded-xl text-amber-700">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">مراجعة وتدقيق سند الدفع والتحويل</h3>
                  <p className="text-[10px] text-slate-500">
                    التحقق المالي قبل اعتماد المبلغ وإدراجه في إحصائيات المنصة الرسمية
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReviewingDonation(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-3.5 text-xs">
              <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200/80 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-amber-800 font-bold block">المبلغ المطالب باعتماده:</span>
                  <span className="text-xl font-black text-emerald-700 font-mono">
                    {reviewingDonation.amount.toLocaleString('ar-SA')} ر.س
                  </span>
                </div>
                <div className="text-left font-mono text-[11px] text-amber-900">
                  <span className="block font-bold">رقم الإيصال: {reviewingDonation.receipt_number}</span>
                  <span className="text-slate-500">طريقة الدفع: {methodLabels[reviewingDonation.payment_method] || reviewingDonation.payment_method}</span>
                </div>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">اسم المتبرع/المساهم:</span>
                  <span className="font-bold text-slate-900">{reviewingDonation.donor_name}</span>
                </div>
                {reviewingDonation.donor_phone && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">رقم الهاتف:</span>
                    <span className="font-mono text-slate-700">{reviewingDonation.donor_phone}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">المشروع أو الحملة:</span>
                  <span className="font-bold text-blue-800">{reviewingDonation.campaign_title || 'الدعم العام'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">الرقم المرجعي للحوالة (Transaction Ref):</span>
                  <span className="font-mono font-bold text-blue-700">
                    {reviewingDonation.transaction_reference || 'غير مدخل'}
                  </span>
                </div>
                {reviewingDonation.notes && (
                  <div className="pt-2 border-t text-slate-600">
                    <span className="font-bold block text-[11px] text-slate-500">ملاحظات المتبرع:</span>
                    <p className="mt-0.5">{reviewingDonation.notes}</p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ملاحظات مسؤول التدقيق والاعتماد (تُحفظ في سجل الحوكمة):
                </label>
                <textarea
                  rows={2}
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  placeholder="مثال: تم التأكد من وصول الحوالة في الحساب البنكي ومطابقة الرقم المرجعي..."
                  className="w-full p-2.5 text-xs rounded-xl border border-slate-300 resize-none focus:outline-none focus:border-blue-600"
                />
              </div>

              {!canVerifyPayments && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>تنبيه: حسابك لا يملك صلاحيات الاعتماد المالي (مخصصة للأدمن والمحاسب).</span>
                </div>
              )}
            </div>

            <div className="pt-3 border-t flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleReject(reviewingDonation, verificationNotes)}
                disabled={!canVerifyPayments}
                className="px-4 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition cursor-pointer disabled:opacity-40"
              >
                رفض العملية وإلغاؤها
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReviewingDonation(null)}
                  className="px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => handleApprove(reviewingDonation, verificationNotes)}
                  disabled={!canVerifyPayments}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-40 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>اعتماد وتأكيد الدفعة</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Donation Method */}
      {showMethodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingMethod ? 'تعديل طريقة السداد' : 'إضافة طريقة سداد جديدة (جدول donation_methods)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMethodModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMethodSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  اسم طريقة السداد (المعروضة للمتبرعين) *
                </label>
                <input
                  type="text"
                  required
                  value={methodName}
                  onChange={(e) => setMethodName(e.target.value)}
                  placeholder="مثال: تحويل بنكي - مصرف الراجحي"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  المعرف الفريد (Slug / Key)
                </label>
                <input
                  type="text"
                  value={methodSlug}
                  onChange={(e) => setMethodSlug(e.target.value)}
                  placeholder="مثال: bank_transfer_rajhi (يُولد تلقائياً إذا تُرك فارغاً)"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-mono text-left focus:outline-none focus:border-blue-600"
                  dir="ltr"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اسم البنك / مزود الخدمة
                  </label>
                  <input
                    type="text"
                    value={methodBankName}
                    onChange={(e) => setMethodBankName(e.target.value)}
                    placeholder="مثال: مصرف الراجحي"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اسم صاحب الحساب / المستفيد
                  </label>
                  <input
                    type="text"
                    value={methodAccountHolder}
                    onChange={(e) => setMethodAccountHolder(e.target.value)}
                    placeholder="مثال: منصة الاجتماعية للتنمية"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-medium focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  رقم الحساب البنكي / الآيبان (IBAN) / رقم المحفظة
                </label>
                <input
                  type="text"
                  value={methodAccountNumber}
                  onChange={(e) => setMethodAccountNumber(e.target.value)}
                  placeholder="مثال: SA0380000000000000000000 أو 777123456"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-mono text-left focus:outline-none focus:border-blue-600"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  تعليمات التحويل وإرشادات المتبرع (اختياري)
                </label>
                <textarea
                  rows={3}
                  value={methodInstructions}
                  onChange={(e) => setMethodInstructions(e.target.value)}
                  placeholder="مثال: يرجى كتابة اسم المتبرع ورقم الهاتف في حقل ملاحظات التحويل البنكي ثم رفع صورة الإشعار..."
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 resize-none leading-relaxed"
                />
              </div>

              <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  id="methodIsActiveCheck"
                  checked={methodIsActive}
                  onChange={(e) => setMethodIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
                <label htmlFor="methodIsActiveCheck" className="text-xs font-bold text-slate-800 cursor-pointer">
                  تفعيل طريقة السداد وإظهارها فوراً في نافذة التبرع والمساهمة
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowMethodModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={methodSaving}
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {methodSaving ? 'جاري الحفظ...' : editingMethod ? 'حفظ التعديلات' : 'إضافة طريقة السداد'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة تأكيد حذف سند التبرع */}
      {donationToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-rose-100 overflow-hidden text-right">
            {/* رأس النافذة */}
            <div className="p-5 bg-gradient-to-l from-rose-50 to-white border-b border-rose-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">تأكيد حذف سند التبرع</h3>
                  <p className="text-[11px] text-slate-500 font-medium">إجراء مالي دائم لا يمكن التراجع عنه</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeleting && setDonationToDelete(null)}
                disabled={isDeleting}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* محتوى وتفاصيل السند */}
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                هل أنت متأكد من رغبتك في حذف سند التبرع رقم{' '}
                <span className="font-mono font-bold text-rose-700 px-1.5 py-0.5 bg-rose-50 rounded border border-rose-200">
                  {donationToDelete.receipt_number}
                </span>{' '}
                نهائياً من قاعدة البيانات؟
              </p>

              {/* ملخص بيانات السند المراد حذفه */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>اسم المتبرع:</span>
                  <span className="font-bold text-slate-900">{donationToDelete.donor_name || 'فاعل خير'}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>المبلغ المالي:</span>
                  <span className="font-bold text-emerald-700 font-mono">
                    {Number(donationToDelete.amount).toLocaleString('ar-SA')} ر.س
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>البرنامج / المبادرة:</span>
                  <span className="font-medium text-slate-800">{donationToDelete.campaign_title || 'الدعم العام'}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>حالة السند:</span>
                  <span className="font-bold text-slate-800">
                    {statusLabels[donationToDelete.status]?.text || donationToDelete.status}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  تنبيه: سيتم مسح هذا السجل بالكامل من قاعدة بيانات السيرفر وSupabase، وتحديث إجمالي التبرعات وعدد العمليات فوراً.
                </span>
              </div>
            </div>

            {/* أزرار الإجراء */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDonationToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                إلغاء الأمر
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري الحذف والتحديث...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>تأكيد الحذف نهائياً</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: إدخال سبب رفض التبرع (بديل window.prompt) */}
      {rejectingDonation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs text-right">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">تأكيد رفض سند التبرع</h3>
                  <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
                    {rejectingDonation.receipt_number}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectingDonation(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRejectModal} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  سبب رفض الدفعة أو التحويل *
                </label>
                <textarea
                  rows={3}
                  value={rejectReasonInput}
                  onChange={(e) => setRejectReasonInput(e.target.value)}
                  placeholder="مثال: عدم ثبوت الحوالة البنكية أو اختلاف الرقم المرجعي..."
                  className="w-full p-3 text-xs rounded-xl border border-slate-300 resize-none focus:outline-none focus:border-rose-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectingDonation(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  تأكيد الرفض وتسجيل الملاحظة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(recurringToDelete)}
        title="تأكيد حذف اشتراك صديق الاجتماعية"
        message={
          recurringToDelete
            ? `هل أنت متأكد من حذف اشتراك "${recurringToDelete.name}" نهائياً من قاعدة البيانات؟`
            : ''
        }
        confirmLabel="نعم، حذف الاشتراك"
        variant="danger"
        onConfirm={handleConfirmDeleteRecurring}
        onCancel={() => setRecurringToDelete(null)}
      />

      <ConfirmationModal
        isOpen={Boolean(methodToDelete)}
        title="تأكيد حذف طريقة السداد"
        message={
          methodToDelete
            ? `هل أنت متأكد من حذف طريقة السداد "${methodToDelete.name}" نهائياً من قاعدة البيانات؟`
            : ''
        }
        confirmLabel="نعم، حذف الطريقة"
        variant="danger"
        onConfirm={handleConfirmDeleteMethod}
        onCancel={() => setMethodToDelete(null)}
      />
    </div>
  );
};
