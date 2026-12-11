/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة الشركاء والاتفاقيات - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  Handshake,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  Calendar,
  UserCheck,
  Phone,
  Mail,
  Briefcase,
  FileText,
  Upload,
  ExternalLink,
  Coins,
  Star,
  ClipboardList,
  History,
  Sparkles,
  ShieldCheck,
  Clock,
  RotateCcw,
  Award,
  SlidersHorizontal,
} from 'lucide-react';
import { dbPhase2, DEFAULT_PARTNERS_SHOWCASE_CONFIG } from '../../services/db_phase2';
import {
  Partner,
  PartnerType,
  PartnerSupportType,
  PartnerMeetingEntry,
  PartnersShowcaseConfig,
} from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { ImageUploadField } from '../../components/ImageUploadField';

type PartnerModalTab = 'basic' | 'contact' | 'agreement' | 'financial' | 'kpi_audit';

function computeExpiryMeta(endDateStr?: string): {
  status: 'none' | 'active' | 'expiring_soon' | 'expired';
  daysRemaining: number | null;
} {
  if (!endDateStr) return { status: 'none', daysRemaining: null };
  const clean = String(endDateStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return { status: 'none', daysRemaining: null };
  const todayStr = new Date().toISOString().split('T')[0];
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  const endMs = new Date(`${clean}T00:00:00Z`).getTime();
  if (Number.isNaN(endMs)) return { status: 'none', daysRemaining: null };
  const days = Math.ceil((endMs - todayMs) / 86400000);
  if (days < 0) return { status: 'expired', daysRemaining: days };
  if (days <= 30) return { status: 'expiring_soon', daysRemaining: days };
  return { status: 'active', daysRemaining: days };
}

export const PartnersAdminView: React.FC = () => {
  const [partners, setPartners] = useState<Partner[]>(() => dbPhase2.getPartners());
  const [showcaseConfig, setShowcaseConfig] = useState<PartnersShowcaseConfig>(() =>
    dbPhase2.getPartnersShowcaseConfig()
  );
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden' | 'expiring'>('all');
  const [showModal, setShowModal] = useState(false);
  const [modalTab, setModalTab] = useState<PartnerModalTab>('basic');
  const [editingPartner, setEditingPartner] = useState<Partner | null>(null);
  const [partnerToDelete, setPartnerToDelete] = useState<Partner | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  // Showcase & Invite Card Settings Panel (inline inside existing view)
  const [showShowcasePanel, setShowShowcasePanel] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [confirmResetInvite, setConfirmResetInvite] = useState(false);

  // Normalized partnerships & partnership_documents sub-tables
  const [partnerShips, setPartnerShips] = useState<any[]>([]);
  const [partnerShipDocs, setPartnerShipDocs] = useState<any[]>([]);
  const [newShipTitle, setNewShipTitle] = useState('');
  const [newShipStatus, setNewShipStatus] = useState<'draft' | 'active' | 'renewed' | 'expired'>('active');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocUrl, setNewDocUrl] = useState('');
  const [selectedShipIdForDoc, setSelectedShipIdForDoc] = useState('');

  useEffect(() => {
    if (!editingPartner?.id) {
      setPartnerShips([]);
      setPartnerShipDocs([]);
      return;
    }
    const ships = dbPhase2.getPartnerships(editingPartner.id);
    setPartnerShips(ships);
    setSelectedShipIdForDoc(ships[0]?.id || '');
    const allDocs = dbPhase2.getPartnershipDocuments();
    const shipIds = new Set(ships.map((s) => s.id));
    setPartnerShipDocs(allDocs.filter((d) => shipIds.has(d.partnership_id)));
  }, [editingPartner?.id]);

  const handleAddPartnership = async () => {
    if (!editingPartner?.id || !newShipTitle.trim()) return;
    await dbPhase2.savePartnershipAsync({
      partner_id: editingPartner.id,
      title: newShipTitle.trim(),
      start_date: startDate,
      end_date: endDate || null,
      status: newShipStatus,
    });
    const ships = dbPhase2.getPartnerships(editingPartner.id);
    setPartnerShips(ships);
    if (!selectedShipIdForDoc && ships[0]?.id) setSelectedShipIdForDoc(ships[0].id);
    setNewShipTitle('');
    showToast('تمت إضافة سجل الاتفاقية في جدول partnerships بنجاح.');
  };

  const handleDeletePartnership = async (shipId: string) => {
    if (!editingPartner?.id) return;
    await dbPhase2.deletePartnershipAsync(shipId);
    const ships = dbPhase2.getPartnerships(editingPartner.id);
    setPartnerShips(ships);
  };

  const handleAddPartnershipDoc = async () => {
    const targetShipId = selectedShipIdForDoc || partnerShips[0]?.id;
    if (!targetShipId || !newDocTitle.trim() || !newDocUrl.trim()) return;
    await dbPhase2.savePartnershipDocumentAsync({
      partnership_id: targetShipId,
      title: newDocTitle.trim(),
      file_url: newDocUrl.trim(),
      document_type: 'mou',
    });
    const shipIds = new Set(partnerShips.map((s) => s.id));
    setPartnerShipDocs(dbPhase2.getPartnershipDocuments().filter((d) => shipIds.has(d.partnership_id)));
    setNewDocTitle('');
    setNewDocUrl('');
    showToast('تم حفظ مستند الشراكة في جدول partnership_documents.');
  };

  const handleDeletePartnershipDoc = async (docId: string) => {
    await dbPhase2.deletePartnershipDocumentAsync(docId);
    const shipIds = new Set(partnerShips.map((s) => s.id));
    setPartnerShipDocs(dbPhase2.getPartnershipDocuments().filter((d) => shipIds.has(d.partnership_id)));
  };

  // Basic & Classification fields
  const [name, setName] = useState('');
  const [type, setType] = useState<PartnerType>('institution');
  const [roleLabel, setRoleLabel] = useState('');
  const [showRole, setShowRole] = useState(true);
  const [showText, setShowText] = useState(true);
  const [sortOrder, setSortOrder] = useState<number>(0);
  const [logoUrl, setLogoUrl] = useState('');
  const [isVisible, setIsVisible] = useState(true);

  // Contact Person fields
  const [responsiblePerson, setResponsiblePerson] = useState('');
  const [contactPosition, setContactPosition] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  // Agreement & MOU fields
  const [contractNumber, setContractNumber] = useState('');
  const [agreementTitle, setAgreementTitle] = useState('مذكرة تفاهم وتعاون استراتيجي');
  const [cooperationField, setCooperationField] = useState('التنمية الاجتماعية والرعاية الأسرية');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date(Date.now() + 31536000000).toISOString().split('T')[0]);
  const [outcomeSummary, setOutcomeSummary] = useState('');
  const [mouText, setMouText] = useState('');
  const [mouPdfUrl, setMouPdfUrl] = useState('');
  const [mouPdfName, setMouPdfName] = useState('');
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);

  // Financial fields
  const [supportType, setSupportType] = useState<PartnerSupportType>('strategic');
  const [financialValue, setFinancialValue] = useState<string>('0');
  const [financialCurrency, setFinancialCurrency] = useState<string>('ر.س');
  const [bankDetails, setBankDetails] = useState('');
  const [inKindValue, setInKindValue] = useState<string>('0');
  const [inKindDescription, setInKindDescription] = useState('');
  const [showInTransparency, setShowInTransparency] = useState(false);

  // KPI, Notes & Meetings Log fields
  const [kpiRating, setKpiRating] = useState<number>(5);
  const [internalNotes, setInternalNotes] = useState('');
  const [meetingsLog, setMeetingsLog] = useState<PartnerMeetingEntry[]>([]);
  const [newMeetingDate, setNewMeetingDate] = useState(new Date().toISOString().split('T')[0]);
  const [newMeetingTitle, setNewMeetingTitle] = useState('');
  const [newMeetingAttendees, setNewMeetingAttendees] = useState('');
  const [newMeetingSummary, setNewMeetingSummary] = useState('');

  const canManage = authService.canAccessTab('partners') && !authService.hasRole('read_only');

  const typeLabels: Record<PartnerType, string> = {
    organization: 'منظمة دولية / إقليمية',
    institution: 'مؤسسة خيرية أو أهلية',
    university: 'جامعة أو مركز أبحاث',
    company: 'شركة قطاع خاص',
    initiative: 'مبادرة مجتمعية',
    supporting_body: 'جهة مانحة وداعمة',
  };

  const supportTypeLabels: Record<PartnerSupportType, string> = {
    strategic: 'شراكة استراتيجية / فنية',
    monetary: 'رعاية مالية مباشرة',
    in_kind: 'منحة / مساهمة عينية',
    both: 'دعم مالي وعيني مشترك',
  };

  useEffect(() => {
    dbPhase2.syncAllFromSupabase().catch(() => {});
    const handleUpdate = () => {
      setPartners(dbPhase2.getPartners());
      setShowcaseConfig(dbPhase2.getPartnersShowcaseConfig());
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
      window.addEventListener('focus', handleUpdate);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
        window.removeEventListener('focus', handleUpdate);
      }
    };
  }, []);

  const showToast = (text: string, isError = false) => {
    setFeedback({ text, isError });
    setTimeout(() => setFeedback(null), 4500);
  };

  const expiringPartners = useMemo(() => {
    return partners
      .filter((p) => p.is_active !== false)
      .map((p) => ({ partner: p, meta: computeExpiryMeta(p.end_date) }))
      .filter((item) => item.meta.status === 'expired' || item.meta.status === 'expiring_soon');
  }, [partners]);

  const resetForm = () => {
    setEditingPartner(null);
    setModalTab('basic');
    setName('');
    setType('institution');
    setRoleLabel('');
    setShowRole(true);
    setShowText(true);
    setSortOrder(0);
    setLogoUrl('');
    setIsVisible(true);

    setResponsiblePerson('');
    setContactPosition('');
    setContactPhone('');
    setContactEmail('');

    setContractNumber('');
    setCooperationField('التنمية الاجتماعية والرعاية الأسرية');
    setAgreementTitle('مذكرة تفاهم وتعاون استراتيجي');
    setStartDate(new Date().toISOString().split('T')[0]);
    setEndDate(new Date(Date.now() + 31536000000).toISOString().split('T')[0]);
    setOutcomeSummary('');
    setMouText('');
    setMouPdfUrl('');
    setMouPdfName('');

    setSupportType('strategic');
    setFinancialValue('0');
    setFinancialCurrency('ر.س');
    setBankDetails('');
    setInKindValue('0');
    setInKindDescription('');
    setShowInTransparency(false);

    setKpiRating(5);
    setInternalNotes('');
    setMeetingsLog([]);
    setNewMeetingDate(new Date().toISOString().split('T')[0]);
    setNewMeetingTitle('');
    setNewMeetingAttendees('');
    setNewMeetingSummary('');
  };

  const openAdd = () => {
    resetForm();
    setShowModal(true);
  };

  const openEdit = (ptn: Partner, initialTab: PartnerModalTab = 'basic') => {
    setEditingPartner(ptn);
    setModalTab(initialTab);
    setName(ptn.name || '');
    setType(ptn.type || 'institution');
    setRoleLabel(ptn.role_label || '');
    setShowRole(ptn.show_role !== false);
    setShowText(ptn.show_text !== false);
    setSortOrder(Number(ptn.sort_order ?? 0));
    const resolvedLogo = ptn.logo_url && ptn.logo_url !== '/logo-reform.svg' ? ptn.logo_url : '';
    setLogoUrl(resolvedLogo);
    setIsVisible(ptn.is_visible !== false && ptn.is_active !== false);

    setResponsiblePerson(ptn.responsible_person || '');
    setContactPosition(ptn.contact_position || '');
    setContactPhone(ptn.contact_phone || '');
    setContactEmail(ptn.contact_email || '');

    setContractNumber(ptn.contract_number || '');
    setCooperationField(ptn.cooperation_field || 'التنمية الاجتماعية والرعاية الأسرية');
    setAgreementTitle(ptn.agreement_title || 'مذكرة تفاهم وتعاون استراتيجي');
    setStartDate((ptn.start_date || new Date().toISOString().split('T')[0]).slice(0, 10));
    setEndDate((ptn.end_date || new Date(Date.now() + 31536000000).toISOString().split('T')[0]).slice(0, 10));
    setOutcomeSummary(ptn.outcome_summary || '');
    setMouText(ptn.mou_text || '');
    setMouPdfUrl(ptn.mou_pdf_url || '');
    setMouPdfName(ptn.mou_pdf_name || '');

    setSupportType(ptn.support_type || 'strategic');
    setFinancialValue(String(ptn.financial_value ?? 0));
    setFinancialCurrency(ptn.financial_currency || 'ر.س');
    setBankDetails(ptn.bank_details || '');
    setInKindValue(String(ptn.in_kind_value ?? 0));
    setInKindDescription(ptn.in_kind_description || '');
    setShowInTransparency(Boolean(ptn.show_in_transparency));

    setKpiRating(Number(ptn.kpi_rating ?? 5));
    setInternalNotes(ptn.internal_notes || '');
    setMeetingsLog(Array.isArray(ptn.meetings_log) ? ptn.meetings_log : []);
    setNewMeetingDate(new Date().toISOString().split('T')[0]);
    setNewMeetingTitle('');
    setNewMeetingAttendees('');
    setNewMeetingSummary('');

    setShowModal(true);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const res = await dbPhase2.refreshPartnersFromCloud();
      await dbPhase2.syncAllFromSupabase().catch(() => {});
      setPartners(dbPhase2.getPartners());
      setShowcaseConfig(dbPhase2.getPartnersShowcaseConfig());
      if (res.success) {
        showToast(`تمت مزامنة الشركاء مع قاعدة البيانات بنجاح (${res.count} شريك).`);
      } else {
        showToast(res.error || 'تعذر جلب التحديثات من قاعدة البيانات.', true);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showToast('يرجى اختيار ملف بصيغة PDF فقط لمذكرة التفاهم.', true);
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('حجم ملف PDF يتجاوز الحد المسموح به (10 ميجابايت).', true);
      e.target.value = '';
      return;
    }

    setIsUploadingPdf(true);
    try {
      const uploaded = await dbPhase2.uploadMediaFile(file);
      if (uploaded.success && uploaded.url) {
        setMouPdfUrl(uploaded.url);
        setMouPdfName(file.name);
        showToast('تم إرفاق ملف مذكرة التفاهم (PDF) بنجاح.');
      } else {
        showToast(uploaded.message || 'تعذر رفع ملف PDF.', true);
      }
    } finally {
      setIsUploadingPdf(false);
      e.target.value = '';
    }
  };

  const handleAddMeetingEntry = () => {
    if (!newMeetingTitle.trim() && !newMeetingSummary.trim()) {
      showToast('يرجى إدخال عنوان الاجتماع أو ملخصه قبل الإضافة.', true);
      return;
    }
    const entry: PartnerMeetingEntry = {
      id: `mtg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: newMeetingDate || new Date().toISOString().split('T')[0],
      title: newMeetingTitle.trim() || 'اجتماع تنسيقي',
      attendees: newMeetingAttendees.trim(),
      summary: newMeetingSummary.trim(),
    };
    setMeetingsLog((prev) => [entry, ...prev]);
    setNewMeetingTitle('');
    setNewMeetingAttendees('');
    setNewMeetingSummary('');
  };

  const handleRemoveMeetingEntry = (entryId: string) => {
    setMeetingsLog((prev) => prev.filter((m) => m.id !== entryId));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setModalTab('basic');
      showToast('يرجى إدخال اسم الشريك أو الجهة قبل الحفظ.', true);
      return;
    }

    const normalizedEndDate = endDate && startDate && endDate < startDate ? startDate : endDate;
    const isEdit = Boolean(editingPartner);
    const cleanLogo = logoUrl.trim();

    setIsSaving(true);
    try {
      const result = await dbPhase2.savePartnerAsync({
        id: editingPartner?.id,
        name: trimmedName,
        type,
        role_label: roleLabel.trim(),
        show_role: showRole,
        show_text: showText,
        sort_order: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0,
        cooperation_field: cooperationField.trim(),
        agreement_title: agreementTitle.trim(),
        contract_number: contractNumber.trim(),
        mou_text: mouText.trim(),
        mou_pdf_url: mouPdfUrl.trim(),
        mou_pdf_name: mouPdfName.trim(),
        responsible_person: responsiblePerson.trim(),
        contact_position: contactPosition.trim(),
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim(),
        start_date: startDate,
        end_date: normalizedEndDate,
        outcome_summary: outcomeSummary.trim(),
        support_type: supportType,
        financial_value: Number(financialValue || 0),
        financial_currency: financialCurrency,
        bank_details: bankDetails.trim(),
        in_kind_value: Number(inKindValue || 0),
        in_kind_description: inKindDescription.trim(),
        show_in_transparency: showInTransparency,
        kpi_rating: kpiRating,
        internal_notes: internalNotes.trim(),
        meetings_log: meetingsLog,
        logo_url: cleanLogo || '/logo-alijtimaiah.png',
        is_visible: isVisible,
        is_active: isVisible,
      });

      setPartners(dbPhase2.getPartners());
      setShowModal(false);
      resetForm();

      if (result.syncedToCloud) {
        showToast(
          isEdit
            ? `تم تعديل بيانات الشريك "${trimmedName}" وحفظها في قاعدة البيانات بنجاح.`
            : `تمت إضافة الشريك "${trimmedName}" وحفظه في قاعدة البيانات بنجاح.`
        );
      } else {
        showToast(
          `تم حفظ الشريك "${trimmedName}" محلياً، وسيكتمل الرفع للسحابة فور توفر الاتصال${result.error ? ` (${result.error})` : ''}.`,
          true
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'حدث خطأ أثناء حفظ بيانات الشريك.', true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveShowcaseConfig = async (overrideCfg?: PartnersShowcaseConfig) => {
    const targetCfg = overrideCfg || showcaseConfig;
    setIsSavingConfig(true);
    try {
      const res = await dbPhase2.savePartnersShowcaseConfigAsync(targetCfg);
      setShowcaseConfig(res.config);
      if (res.syncedToCloud) {
        showToast('تم حفظ إعدادات العرض العام وبطاقة دعوة الشراكة في قاعدة البيانات بنجاح.');
      } else {
        showToast(
          `تم حفظ الإعدادات محلياً${res.error ? ` (${res.error})` : ''}.`,
          true
        );
      }
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleToggleGlobalRoles = async () => {
    const nextCfg: PartnersShowcaseConfig = {
      ...showcaseConfig,
      show_partner_roles: !showcaseConfig.show_partner_roles,
    };
    setShowcaseConfig(nextCfg);
    await handleSaveShowcaseConfig(nextCfg);
  };

  const handleToggleGlobalTexts = async () => {
    const currentlyShown = showcaseConfig.show_partner_texts !== false;
    const nextCfg: PartnersShowcaseConfig = {
      ...showcaseConfig,
      show_partner_texts: !currentlyShown,
    };
    setShowcaseConfig(nextCfg);
    await handleSaveShowcaseConfig(nextCfg);
  };

  const handleResetOrDeleteInviteCard = async (mode: 'hide' | 'reset') => {
    const nextCfg: PartnersShowcaseConfig =
      mode === 'hide'
        ? {
            ...showcaseConfig,
            invite_card: {
              ...DEFAULT_PARTNERS_SHOWCASE_CONFIG.invite_card,
              is_visible: false,
            },
          }
        : {
            ...showcaseConfig,
            invite_card: {
              ...DEFAULT_PARTNERS_SHOWCASE_CONFIG.invite_card,
              is_visible: true,
            },
          };
    setShowcaseConfig(nextCfg);
    setConfirmResetInvite(false);
    await handleSaveShowcaseConfig(nextCfg);
  };

  const handleToggleVisibility = async (ptn: Partner) => {
    if (togglingId) return;
    setTogglingId(ptn.id);
    try {
      const res = await dbPhase2.togglePartnerVisibilityAsync(ptn.id);
      setPartners(dbPhase2.getPartners());
      if (res.syncedToCloud) {
        showToast(
          res.nextVisible
            ? `تم إظهار الشريك "${ptn.name}" في الصفحة الرئيسية وحفظ التغيير.`
            : `تم إخفاء الشريك "${ptn.name}" من الصفحة الرئيسية وحفظ التغيير.`
        );
      } else {
        showToast(
          `تم تحديث حالة الشريك "${ptn.name}" محلياً، بانتظار المزامنة مع قاعدة البيانات${res.error ? ` (${res.error})` : ''}.`,
          true
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!partnerToDelete) return;
    setIsDeleting(true);
    try {
      const ptnName = partnerToDelete.name;
      const ok = await dbPhase2.deletePartner(partnerToDelete.id);
      if (ok) {
        setPartners(dbPhase2.getPartners());
        showToast(`تم حذف الشريك "${ptnName}" نهائياً من قاعدة البيانات بنجاح.`);
      } else {
        showToast('تعذر حذف الشريك المحدد. يرجى المحاولة مرة أخرى.', true);
      }
    } catch (err: any) {
      showToast(err?.message || 'حدث خطأ أثناء حذف الشريك.', true);
    } finally {
      setIsDeleting(false);
      setPartnerToDelete(null);
    }
  };

  const filteredPartners = partners.filter((ptn) => {
    const visible = ptn.is_visible !== false && ptn.is_active !== false;
    const exp = computeExpiryMeta(ptn.end_date);
    if (visibilityFilter === 'visible') return visible;
    if (visibilityFilter === 'hidden') return !visible;
    if (visibilityFilter === 'expiring') {
      return ptn.is_active !== false && (exp.status === 'expired' || exp.status === 'expiring_soon');
    }
    return true;
  });

  const modalExpiryMeta = computeExpiryMeta(endDate);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة الشركاء والاتفاقيات المؤسسية</h2>
          <p className="text-xs text-slate-500 mt-1">
            توثيق الشراكات، ضباط الاتصال، مذكرات التفاهم PDF، المساهمات المالية، مؤشرات الالتزام، والتحكم الكامل بالعرض العام.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto">
          {canManage && (
            <button
              type="button"
              onClick={() => setShowShowcasePanel((prev) => !prev)}
              className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold border rounded-xl shadow-xs transition cursor-pointer ${
                showShowcasePanel
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
              }`}
              title="إعدادات العرض العام وبطاقة دعوة الشراكة"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#c59b27]" />
              <span>بطاقة الدعوة والتصنيفات</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-60"
            title="مزامنة من قاعدة البيانات"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-700' : 'text-slate-500'}`} />
            <span>تحديث</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="w-10 h-10 flex items-center justify-center text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              title="إضافة شريك جديد"
              aria-label="إضافة شريك جديد"
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Automatic Expiry Alert Banner */}
      {expiringPartners.length > 0 && (
        <div className="bg-gradient-to-l from-amber-50 via-white to-rose-50/70 border border-amber-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-slate-900">
                  تنبيهات انتهاء وتجديد الاتفاقيات ({expiringPartners.length})
                </h3>
                <p className="text-[11px] text-slate-600">
                  اتفاقيات قاربت على الانتهاء (خلال 30 يوماً) أو انتهت مدتها وتتطلب مراجعة أو تجديداً.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVisibilityFilter('expiring')}
              className="self-start sm:self-center px-3 py-1.5 text-[11px] font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer"
            >
              عرض الاتفاقيات المتأثرة فقط
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {expiringPartners.slice(0, 4).map(({ partner, meta }) => (
              <div
                key={`exp-${partner.id}`}
                className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-amber-200/80 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-900 truncate block">{partner.name}</span>
                  <span
                    className={`text-[11px] font-bold ${
                      meta.status === 'expired' ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    {meta.status === 'expired'
                      ? `منتهية منذ ${Math.abs(meta.daysRemaining || 0)} يوم (${partner.end_date})`
                      : meta.daysRemaining === 0
                        ? `تنتهي اليوم (${partner.end_date})`
                        : `متبقي ${meta.daysRemaining} يوم (${partner.end_date})`}
                  </span>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openEdit(partner, 'agreement')}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-bold transition cursor-pointer"
                  >
                    تجديد / مراجعة
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Showcase & Partnership Invitation Card Control Panel */}
      {showShowcasePanel && canManage && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-[#c59b27]" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">إعدادات العرض العام وبطاقة «انضم كشريك»</h3>
                <p className="text-[11px] text-slate-500">
                  التحكم بإظهار تصنيفات الشركاء وبتحرير أو إظهار/إخفاء بطاقة دعوة الشراكة في الصفحة الرئيسية.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowShowcasePanel(false)}
              className="self-end sm:self-auto p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              title="إغلاق اللوحة"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Global Partner Text & Classification Visibility Toggles */}
          <div className="space-y-2.5">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-blue-700 shrink-0" />
                <div>
                  <p className="text-xs font-black text-slate-900">إظهار نصوص الشركاء في الواجهة (الاسم والتصنيف)</p>
                  <p className="text-[11px] text-slate-500">
                    عند الإيقاف، يظهر شعار وصورة الشريك فقط في الصفحة الرئيسية لجميع الشركاء دون أي نصوص.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingConfig}
                onClick={handleToggleGlobalTexts}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                  showcaseConfig.show_partner_texts !== false
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                {showcaseConfig.show_partner_texts !== false ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>{showcaseConfig.show_partner_texts !== false ? 'النصوص ظاهرة' : 'الشعار فقط'}</span>
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Award className="w-5 h-5 text-[#c59b27] shrink-0" />
                <div>
                  <p className="text-xs font-black text-slate-900">إظهار تصنيف الشريك (الدور / الفئة) للعامة</p>
                  <p className="text-[11px] text-slate-500">
                    عند التعطيل، يُعرض اسم الشريك وشعاره فقط في الصفحة الرئيسية لجميع الشركاء.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingConfig || showcaseConfig.show_partner_texts === false}
                onClick={handleToggleGlobalRoles}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-50 ${
                  showcaseConfig.show_partner_roles
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                {showcaseConfig.show_partner_roles ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{showcaseConfig.show_partner_roles ? 'التصنيفات ظاهرة' : 'التصنيفات مخفية'}</span>
              </button>
            </div>
          </div>

          {/* Invitation Card Editor */}
          <div className="space-y-3.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black text-slate-900">محتوى بطاقة دعوة الشراكة («انضم كشريك»)</h4>

              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={showcaseConfig.invite_card.is_visible}
                  onChange={(e) =>
                    setShowcaseConfig((prev) => ({
                      ...prev,
                      invite_card: { ...prev.invite_card, is_visible: e.target.checked },
                    }))
                  }
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>إظهار بطاقة دعوة الشراكة في الصفحة الرئيسية</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">الشارة العلوية</label>
                <input
                  type="text"
                  value={showcaseConfig.invite_card.badge}
                  onChange={(e) =>
                    setShowcaseConfig((prev) => ({
                      ...prev,
                      invite_card: { ...prev.invite_card, badge: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">نص زر الإجراء</label>
                <input
                  type="text"
                  value={showcaseConfig.invite_card.cta_text}
                  onChange={(e) =>
                    setShowcaseConfig((prev) => ({
                      ...prev,
                      invite_card: { ...prev.invite_card, cta_text: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:border-blue-600 focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">العنوان الرئيسي للدعوة</label>
              <input
                type="text"
                value={showcaseConfig.invite_card.title}
                onChange={(e) =>
                  setShowcaseConfig((prev) => ({
                    ...prev,
                    invite_card: { ...prev.invite_card, title: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:border-blue-600 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">النص التعريفي للدعوة</label>
              <textarea
                rows={2}
                value={showcaseConfig.invite_card.description}
                onChange={(e) =>
                  setShowcaseConfig((prev) => ({
                    ...prev,
                    invite_card: { ...prev.invite_card, description: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none focus:border-blue-600 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">ملاحظة تحفيزية إضافية</label>
              <input
                type="text"
                value={showcaseConfig.invite_card.highlight_note || ''}
                onChange={(e) =>
                  setShowcaseConfig((prev) => ({
                    ...prev,
                    invite_card: { ...prev.invite_card, highlight_note: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {!confirmResetInvite ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetInvite(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>إلغاء / إزالة بطاقة الدعوة</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl">
                  <span className="text-[11px] font-bold text-rose-800">اختر الإجراء:</span>
                  <button
                    type="button"
                    disabled={isSavingConfig}
                    onClick={() => handleResetOrDeleteInviteCard('hide')}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    حذف / إخفاء نهائي
                  </button>
                  <button
                    type="button"
                    disabled={isSavingConfig}
                    onClick={() => handleResetOrDeleteInviteCard('reset')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>استعادة الافتراضي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetInvite(false)}
                    className="px-2 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={isSavingConfig}
                onClick={() => handleSaveShowcaseConfig()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-60"
              >
                {isSavingConfig && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>حفظ إعدادات العرض والدعوة</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      {partners.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-3.5 rounded-2xl border border-slate-200 overflow-x-auto">
          <span className="text-[11px] font-bold text-slate-400 ml-1">حالة العرض:</span>
          {[
            { id: 'all', label: `الكل (${partners.length})` },
            {
              id: 'visible',
              label: `ظاهرة بالواجهة (${partners.filter((p) => p.is_visible !== false && p.is_active !== false).length})`,
            },
            {
              id: 'hidden',
              label: `مخفية (${partners.filter((p) => p.is_visible === false || p.is_active === false).length})`,
            },
            {
              id: 'expiring',
              label: `تنتهي قريباً / منتهية (${expiringPartners.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVisibilityFilter(tab.id as typeof visibilityFilter)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
                visibilityFilter === tab.id
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Partners List (Admin Detailed View) */}
      {filteredPartners.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title={partners.length === 0 ? 'لا يوجد شركاء مسجلون حاليًا' : 'لا يوجد شركاء مطابقون للتصفية الحالية'}
          description="يمكن إضافة بيانات الشركاء المعتمدين وتوثيق مذكرات التفاهم PDF وضباط الاتصال والبيانات المالية ومؤشرات الأداء."
          actionText={canManage && partners.length === 0 ? 'إضافة أول شريك' : undefined}
          onAction={openAdd}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPartners.map((ptn) => {
            const visible = ptn.is_visible !== false && ptn.is_active !== false;
            const hasPhoto = Boolean(
              ptn.logo_url && ptn.logo_url !== '/logo-reform.svg' && !failedImages[ptn.id]
            );
            const isToggling = togglingId === ptn.id;
            const exp = computeExpiryMeta(ptn.end_date);
            const roleBadgeText = ptn.role_label?.trim() || typeLabels[ptn.type] || typeLabels.institution;
            const cleanWaPhone = (ptn.contact_phone || '').replace(/[^\d]/g, '');

            return (
              <div
                key={ptn.id}
                className={`bg-white rounded-2xl border shadow-xs flex flex-col justify-between overflow-hidden transition ${
                  visible ? 'border-slate-200' : 'border-slate-300 opacity-85'
                }`}
              >
                <div>
                  <div className="h-1 w-full bg-gradient-to-l from-[#0956e8] via-[#0742b5] to-[#c59b27]" />

                  {hasPhoto ? (
                    <div className="w-full h-38 bg-slate-50 overflow-hidden border-b border-slate-100 relative">
                      <img
                        src={ptn.logo_url}
                        alt={ptn.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                        loading="lazy"
                        onError={() => setFailedImages((prev) => ({ ...prev, [ptn.id]: true }))}
                      />
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-[#06328a]/85 text-white text-[10px] font-mono font-bold backdrop-blur-xs">
                        ترتيب #{ptn.sort_order ?? 0}
                      </span>
                    </div>
                  ) : (
                    <div className="w-full h-28 bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] border-b border-slate-100 flex items-center justify-center relative overflow-hidden">
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-white/15 text-white text-[10px] font-mono font-bold">
                        ترتيب #{ptn.sort_order ?? 0}
                      </span>
                      <div className="w-14 h-14 rounded-2xl bg-white/10 border border-amber-300/35 flex items-center justify-center text-amber-300 shadow-inner">
                        <Handshake className="w-7 h-7" />
                      </div>
                    </div>
                  )}

                  <div className="p-5 pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <span className="font-bold text-blue-800 inline-flex items-center gap-1 flex-wrap">
                        <Award className="w-3.5 h-3.5 text-[#c59b27]" />
                        <span>{roleBadgeText}</span>
                        {ptn.show_text === false && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800">
                            الشعار فقط للعامة
                          </span>
                        )}
                        {ptn.show_text !== false && ptn.show_role === false && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                            تصنيف مخفي للعامة
                          </span>
                        )}
                      </span>
                      <span className={`font-bold ${visible ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {visible ? 'ظاهر بالواجهة' : 'مخفي'}
                      </span>
                    </div>

                    {exp.status === 'expired' && (
                      <div className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>اتفاقية منتهية منذ {Math.abs(exp.daysRemaining || 0)} يوم</span>
                      </div>
                    )}
                    {exp.status === 'expiring_soon' && (
                      <div className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {exp.daysRemaining === 0
                            ? 'تنتهي الاتفاقية اليوم'
                            : `متبقي ${exp.daysRemaining} يوم على انتهاء الاتفاقية`}
                        </span>
                      </div>
                    )}

                    <div>
                      <h3 className="text-sm font-black text-slate-900 leading-snug">{ptn.name}</h3>
                      <p className="text-xs text-blue-700 font-bold mt-0.5 leading-relaxed">
                        {ptn.agreement_title || 'مذكرة تفاهم وتعاون استراتيجي'}
                        {ptn.contract_number ? ` · رقم ${ptn.contract_number}` : ''}
                      </p>
                    </div>

                    {/* Admin-Only Detailed Box */}
                    <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <p>
                        <strong className="text-slate-800">مجال التعاون:</strong>{' '}
                        {ptn.cooperation_field || 'التنمية الاجتماعية والرعاية الأسرية'}
                      </p>

                      {/* Contact Officer */}
                      <div className="pt-1 border-t border-slate-200/70 space-y-1">
                        <p className="flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>
                            <strong className="text-slate-800">ضابط الاتصال:</strong>{' '}
                            {ptn.responsible_person || 'غير محدد'}
                            {ptn.contact_position ? ` (${ptn.contact_position})` : ''}
                          </span>
                        </p>
                        {(ptn.contact_phone || ptn.contact_email) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] pt-0.5">
                            {ptn.contact_phone && (
                              <a
                                href={cleanWaPhone ? `https://wa.me/${cleanWaPhone}` : `tel:${ptn.contact_phone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-mono"
                              >
                                <Phone className="w-3 h-3" />
                                <span dir="ltr">{ptn.contact_phone}</span>
                              </a>
                            )}
                            {ptn.contact_email && (
                              <a
                                href={`mailto:${ptn.contact_email}`}
                                className="inline-flex items-center gap-1 text-blue-700 hover:underline truncate max-w-full"
                              >
                                <Mail className="w-3 h-3 shrink-0" />
                                <span className="truncate">{ptn.contact_email}</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Financial & KPI Summary */}
                      <div className="pt-1 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-slate-700 font-bold">
                          <Coins className="w-3.5 h-3.5 text-[#c59b27]" />
                          {Number(ptn.financial_value || 0) > 0
                            ? `${Number(ptn.financial_value).toLocaleString('ar-SA')} ${ptn.financial_currency || 'ر.س'}`
                            : supportTypeLabels[ptn.support_type || 'strategic']}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold" title="تقييم الالتزام">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          <span className="font-mono">{ptn.kpi_rating ?? 5}/5</span>
                        </span>
                      </div>

                      {ptn.mou_pdf_url && (
                        <div className="pt-1 border-t border-slate-200/70">
                          <a
                            href={ptn.mou_pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5 text-rose-600" />
                            <span>عرض ملف الاتفاقية (PDF)</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}

                      {(ptn.created_by || (ptn.meetings_log && ptn.meetings_log.length > 0)) && (
                        <div className="pt-1 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                          {ptn.created_by && <span className="truncate max-w-[150px]">أضيف: {ptn.created_by}</span>}
                          {ptn.meetings_log && ptn.meetings_log.length > 0 && (
                            <span>الاجتماعات: {ptn.meetings_log.length}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mx-5 mb-5 mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-mono tabular-nums text-[11px]">
                    <Calendar className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                    <span>
                      {ptn.start_date || '—'} — {ptn.end_date || '—'}
                    </span>
                  </span>
                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(ptn)}
                        disabled={isToggling}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                          visible
                            ? 'text-emerald-700 hover:bg-emerald-50 bg-emerald-50/70'
                            : 'text-slate-600 hover:bg-slate-100 bg-slate-100'
                        }`}
                        title={visible ? 'إخفاء الشريك من الواجهة' : 'إظهار الشريك في الواجهة'}
                      >
                        {isToggling ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : visible ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>{visible ? 'إخفاء' : 'إظهار'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(ptn)}
                        className="p-2 text-blue-700 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                        title="تعديل الشريك والاتفاقية"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPartnerToDelete(ptn)}
                        className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title="حذف الشريك"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Add / Edit Partner (Structured tabs inside existing modal) */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-3 sm:p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 mb-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {editingPartner ? 'تعديل بيانات الشريك والاتفاقية' : 'إضافة شريك واتفاقية'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  الاسم والشعار والتصنيف (اختيارياً) فقط تظهر للعامة، وباقي التبويبات محصورة بالإدارة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSaving) {
                    setShowModal(false);
                    resetForm();
                  }
                }}
                disabled={isSaving}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Internal Modal Section Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 border-b border-slate-100 no-scrollbar">
              {[
                { id: 'basic', label: 'الأساسية والظهور', icon: Handshake },
                { id: 'contact', label: 'ضابط الاتصال', icon: Briefcase },
                { id: 'agreement', label: 'الاتفاقية وPDF', icon: FileText },
                { id: 'financial', label: 'البيانات المالية', icon: Coins },
                { id: 'kpi_audit', label: 'الأداء والاجتماعات', icon: ClipboardList },
              ].map((t) => {
                const Icon = t.icon;
                const active = modalTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setModalTab(t.id as PartnerModalTab)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {modalTab === 'basic' && (
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">اسم الشريك / الجهة *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="مثال: جامعة الملك سعود - مركز البحوث الاجتماعية"
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">نوع الجهة الشريكة</label>
                      <select
                        value={type}
                        onChange={(e) => setType(e.target.value as PartnerType)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold bg-white focus:border-blue-600 focus:outline-hidden"
                      >
                        <option value="institution">مؤسسة خيرية أو أهلية</option>
                        <option value="university">جامعة أو مركز أبحاث</option>
                        <option value="organization">منظمة دولية / إقليمية</option>
                        <option value="company">شركة قطاع خاص</option>
                        <option value="initiative">مبادرة مجتمعية</option>
                        <option value="supporting_body">جهة مانحة وداعمة</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        تصنيف / دور الشريك (الظاهر للعامة)
                      </label>
                      <input
                        type="text"
                        value={roleLabel}
                        onChange={(e) => setRoleLabel(e.target.value)}
                        placeholder="مثال: شريك استراتيجي، راعٍ ذهبي، شريك تقني..."
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800">إظهار اسم ونص الشريك بالواجهة</p>
                        <p className="text-[10px] text-slate-500">إلغاء التحديد لعرض صورة/شعار الشريك فقط بدون نص</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={showText}
                        onChange={(e) => setShowText(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-700 cursor-pointer shrink-0"
                      />
                    </div>

                    <div
                      className={`p-3 bg-blue-50/60 rounded-xl border border-blue-100 flex items-center justify-between gap-2 ${
                        !showText ? 'opacity-50' : ''
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-800">إظهار التصنيف في الواجهة</p>
                        <p className="text-[10px] text-slate-500">عرض أو إخفاء شارة التصنيف أسفل اسم الشريك</p>
                      </div>
                      <input
                        type="checkbox"
                        disabled={!showText}
                        checked={showRole}
                        onChange={(e) => setShowRole(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-700 cursor-pointer shrink-0"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">ترتيب العرض الداخلي (الأولوية)</label>
                    <input
                      type="number"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <ImageUploadField
                      label="صورة / شعار الشريك (تحويل تلقائي سريع بصيغة WebP)"
                      value={logoUrl}
                      onChange={setLogoUrl}
                      helperText="تُضغط الصورة وتُحوّل تلقائياً إلى WebP لسرعة التحميل وتُعرض مع الاسم في الشريط الأفقي المتحرك."
                    />
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <Eye className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">إظهار الشريك في الصفحة الرئيسية</p>
                        <p className="text-[10px] text-slate-500">عرض الشريك في قسم «شركاؤنا» للجمهور</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={(e) => setIsVisible(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              )}

              {modalTab === 'contact' && (
                <div className="space-y-3.5">
                  <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-[11px] text-blue-900 font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>بيانات ضابط الاتصال المباشر سرية ومحصورة داخل لوحة التحكم ولا تظهر للزوار مطلقاً.</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">اسم ضابط الاتصال / المنسق</label>
                      <input
                        type="text"
                        value={responsiblePerson}
                        onChange={(e) => setResponsiblePerson(e.target.value)}
                        placeholder="الاسم الكامل لممثل الجهة"
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">المنصب الوظيفي</label>
                      <input
                        type="text"
                        value={contactPosition}
                        onChange={(e) => setContactPosition(e.target.value)}
                        placeholder="مثال: مدير المسؤولية الاجتماعية / منسق المشاريع"
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">رقم الجوال / الواتساب الشخصي</label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+9665xxxxxxxx / +9677xxxxxxxx"
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono text-right focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني المباشر</label>
                      <input
                        type="email"
                        dir="ltr"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="partner.contact@organization.org"
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono text-right focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>
              )}

              {modalTab === 'agreement' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">رقم العقد / المذكرة المرجعي</label>
                      <input
                        type="text"
                        value={contractNumber}
                        onChange={(e) => setContractNumber(e.target.value)}
                        placeholder="مثال: MOU-2026-041"
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الاتفاقية أو المذكرة</label>
                      <input
                        type="text"
                        value={agreementTitle}
                        onChange={(e) => setAgreementTitle(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ البدء</label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono tabular-nums focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">تاريخ الانتهاء</label>
                        {modalExpiryMeta.status === 'expired' && (
                          <span className="text-[10px] font-bold text-rose-600">منتهية</span>
                        )}
                        {modalExpiryMeta.status === 'expiring_soon' && (
                          <span className="text-[10px] font-bold text-amber-700">
                            متبقي {modalExpiryMeta.daysRemaining} يوم
                          </span>
                        )}
                      </div>
                      <input
                        type="date"
                        value={endDate}
                        min={startDate || undefined}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono tabular-nums focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">مجال التعاون والبرامج المشتركة</label>
                    <input
                      type="text"
                      value={cooperationField}
                      onChange={(e) => setCooperationField(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">النتائج المتوقعة أو المتحققة</label>
                    <textarea
                      rows={2}
                      value={outcomeSummary}
                      onChange={(e) => setOutcomeSummary(e.target.value)}
                      placeholder="أبرز مخرجات التعاون وأثرها على المستفيدين..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">نص مذكرة التفاهم / بنود العقد الرئيسية</label>
                    <textarea
                      rows={3}
                      value={mouText}
                      onChange={(e) => setMouText(e.target.value)}
                      placeholder="ملخص البنود والالتزامات المتبادلة بين المنصة والجهة الشريكة..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-y focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  {/* PDF Upload for MOU */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-800">
                      مرفق ملف مذكرة التفاهم / العقد (صيغة PDF - للأدمن فقط)
                    </label>
                    {mouPdfUrl ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-slate-200">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {mouPdfName || 'وثيقة الاتفاقية.pdf'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={mouPdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-bold hover:bg-blue-100 inline-flex items-center gap-1"
                          >
                            <span>معاينة</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setMouPdfUrl('');
                              setMouPdfName('');
                            }}
                            className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer"
                          >
                            إزالة
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl bg-white cursor-pointer text-xs font-bold text-slate-700 transition">
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={handlePdfUpload}
                          disabled={isUploadingPdf}
                          className="hidden"
                        />
                        {isUploadingPdf ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin text-blue-700" />
                            <span>جاري رفع ملف PDF...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4 text-blue-700" />
                            <span>اختيار ملف PDF لمذكرة التفاهم من الهاتف أو الجهاز</span>
                          </>
                        )}
                      </label>
                    )}
                  </div>

                  {editingPartner && (
                    <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 text-xs">
                      <h4 className="font-black text-slate-900">
                        سجل الاتفاقيات والوثائق الملحقة ({partnerShips.length})
                      </h4>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={newShipTitle}
                          onChange={(e) => setNewShipTitle(e.target.value)}
                          placeholder="عنوان اتفاقية فرعية أو ملحق..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                        />
                        <select
                          value={newShipStatus}
                          onChange={(e) => setNewShipStatus(e.target.value as any)}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white font-bold"
                        >
                          <option value="active">سارية</option>
                          <option value="draft">مسودة</option>
                          <option value="renewed">مجددة</option>
                          <option value="expired">منتهية</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleAddPartnership}
                          className="px-3 py-1.5 font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl cursor-pointer shrink-0"
                        >
                          إضافة اتفاقية
                        </button>
                      </div>
                      {partnerShips.length > 0 && (
                        <div className="space-y-1.5">
                          {partnerShips.map((ps) => (
                            <div key={ps.id} className="bg-white p-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-800">
                                {ps.title} <span className="text-[10px] text-slate-500">({ps.status})</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeletePartnership(ps.id)}
                                className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          <div className="pt-2 border-t border-slate-200 space-y-2">
                            <p className="font-bold text-slate-700">وثائق الشراكة ({partnerShipDocs.length})</p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={selectedShipIdForDoc}
                                onChange={(e) => setSelectedShipIdForDoc(e.target.value)}
                                className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white"
                              >
                                {partnerShips.map((ps) => (
                                  <option key={ps.id} value={ps.id}>{ps.title}</option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={newDocTitle}
                                onChange={(e) => setNewDocTitle(e.target.value)}
                                placeholder="اسم الوثيقة"
                                className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white"
                              />
                              <div className="flex gap-1.5">
                                <input
                                  type="url"
                                  dir="ltr"
                                  value={newDocUrl}
                                  onChange={(e) => setNewDocUrl(e.target.value)}
                                  placeholder="https://..."
                                  className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white font-mono text-left"
                                />
                                <button
                                  type="button"
                                  onClick={handleAddPartnershipDoc}
                                  className="px-2.5 py-1.5 font-bold text-white bg-emerald-600 rounded-xl cursor-pointer shrink-0"
                                >
                                  إرفاق
                                </button>
                              </div>
                            </div>
                            {partnerShipDocs.map((doc) => (
                              <div key={doc.id} className="bg-white p-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-[11px]">
                                <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="text-blue-700 font-bold hover:underline truncate">
                                  {doc.title}
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePartnershipDoc(doc.id)}
                                  className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {modalTab === 'financial' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block text-xs font-bold text-slate-700 mb-1">طبيعة الدعم والمساهمة</label>
                      <select
                        value={supportType}
                        onChange={(e) => setSupportType(e.target.value as PartnerSupportType)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold bg-white focus:border-blue-600 focus:outline-hidden"
                      >
                        <option value="strategic">شراكة استراتيجية / فنية</option>
                        <option value="monetary">رعاية مالية</option>
                        <option value="in_kind">منحة عينية</option>
                        <option value="both">دعم مالي وعيني</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">قيمة الرعاية المالية</label>
                      <input
                        type="number"
                        min="0"
                        value={financialValue}
                        onChange={(e) => setFinancialValue(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">العملة</label>
                      <select
                        value={financialCurrency}
                        onChange={(e) => setFinancialCurrency(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold bg-white focus:border-blue-600 focus:outline-hidden"
                      >
                        <option value="ر.س">ر.س (ريال سعودي)</option>
                        <option value="دولار">دولار أمريكي ($)</option>
                        <option value="ر.ي">ر.ي (ريال يمني)</option>
                        <option value="درهم">درهم إماراتي</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      تفاصيل الحساب البنكي / الآيبان أو آلية التحويل (سرية للأدمن فقط)
                    </label>
                    <input
                      type="text"
                      value={bankDetails}
                      onChange={(e) => setBankDetails(e.target.value)}
                      placeholder="اسم البنك، رقم الحساب / IBAN، مرجع التحويل المعتمد..."
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">القيمة التقديرية للمنح العينية</label>
                      <input
                        type="number"
                        min="0"
                        value={inKindValue}
                        onChange={(e) => setInKindValue(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">وصف المنح والمساهمات العينية</label>
                      <input
                        type="text"
                        value={inKindDescription}
                        onChange={(e) => setInKindDescription(e.target.value)}
                        placeholder="مثال: 500 سلة غذائية، أجهزة حاسب، تجهيزات لوجستية..."
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-slate-900">
                        نشر المساهمة في تقارير بوابة الشفافية (بناءً على طلب الشريك)
                      </p>
                      <p className="text-[10px] text-slate-600 mt-0.5">
                        يظل مقفلاً افتراضياً. عند التفعيل، تُعرض قيمة الدعم فقط في بوابة الشفافية دون أي تفاصيل بنكية.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={showInTransparency}
                      onChange={(e) => setShowInTransparency(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-amber-600 cursor-pointer shrink-0"
                    />
                  </div>
                </div>
              )}

              {modalTab === 'kpi_audit' && (
                <div className="space-y-4">
                  {/* KPI Rating */}
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-slate-900">تقييم الالتزام وجودة الأداء الإداري (KPI)</p>
                      <p className="text-[10px] text-slate-500">تقييم داخلي من 1 إلى 5 لقياس التزام الشريك بالمخرجات</p>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setKpiRating(star)}
                          className="p-1 rounded-lg hover:bg-amber-50 transition cursor-pointer"
                          title={`تقييم ${star} من 5`}
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= kpiRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="mr-1.5 text-xs font-mono font-black text-slate-700">{kpiRating}/5</span>
                    </div>
                  </div>

                  {/* Internal Notes */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ملاحظات التفاوض والتقييم الداخلي (سرية للأدمن)
                    </label>
                    <textarea
                      rows={2}
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="انطباعات التفاوض، التحديات التشغيلية، توصيات التجديد..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-y focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  {/* Meetings & Field Visits Log */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-slate-900">
                        سجل الاجتماعات والزيارات الميدانية ({meetingsLog.length})
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="date"
                        value={newMeetingDate}
                        onChange={(e) => setNewMeetingDate(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-mono tabular-nums focus:border-blue-600 focus:outline-hidden"
                      />
                      <input
                        type="text"
                        value={newMeetingTitle}
                        onChange={(e) => setNewMeetingTitle(e.target.value)}
                        placeholder="عنوان الاجتماع / الزيارة"
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:outline-hidden"
                      />
                      <input
                        type="text"
                        value={newMeetingAttendees}
                        onChange={(e) => setNewMeetingAttendees(e.target.value)}
                        placeholder="الحضور (اختياري)"
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newMeetingSummary}
                        onChange={(e) => setNewMeetingSummary(e.target.value)}
                        placeholder="ملخص ما تم الاتفاق عليه أو التوصيات..."
                        className="flex-1 px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddMeetingEntry}
                        className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        إضافة للسجل
                      </button>
                    </div>

                    {meetingsLog.length > 0 && (
                      <div className="space-y-2 max-h-40 overflow-y-auto pt-1">
                        {meetingsLog.map((mtg) => (
                          <div
                            key={mtg.id}
                            className="bg-white p-2.5 rounded-xl border border-slate-200 flex items-start justify-between gap-2 text-xs"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                  {mtg.date}
                                </span>
                                <strong className="text-slate-900">{mtg.title}</strong>
                                {mtg.attendees && (
                                  <span className="text-[10px] text-slate-500">({mtg.attendees})</span>
                                )}
                              </div>
                              {mtg.summary && <p className="text-[11px] text-slate-600">{mtg.summary}</p>}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveMeetingEntry(mtg.id)}
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg shrink-0 cursor-pointer"
                              title="حذف السجل"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Audit Trail Metadata */}
                  {editingPartner && (
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1.5 font-black text-slate-800">
                        <History className="w-4 h-4 text-blue-700" />
                        <span>بيانات التتبع والتدقيق (Audit Metadata)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <p>
                          <strong>أضيف بواسطة:</strong> {editingPartner.created_by || 'مشرف النظام'}
                        </p>
                        <p>
                          <strong>آخر تعديل بواسطة:</strong> {editingPartner.updated_by || '—'}
                        </p>
                        <p>
                          <strong>تاريخ الإنشاء:</strong>{' '}
                          <span className="font-mono">
                            {editingPartner.created_at ? editingPartner.created_at.slice(0, 16).replace('T', ' ') : '—'}
                          </span>
                        </p>
                        <p>
                          <strong>آخر تحديث:</strong>{' '}
                          <span className="font-mono">
                            {editingPartner.updated_at ? editingPartner.updated_at.slice(0, 16).replace('T', ' ') : '—'}
                          </span>
                        </p>
                      </div>
                      {editingPartner.change_log && editingPartner.change_log.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 space-y-1 max-h-24 overflow-y-auto">
                          {editingPartner.change_log.slice(0, 5).map((entry, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-2 text-[10px]">
                              <span>{entry.action} — ({entry.by})</span>
                              <span className="font-mono text-slate-400">
                                {entry.at ? entry.at.slice(0, 16).replace('T', ' ') : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3.5">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-60"
                >
                  {isSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSaving
                      ? 'جاري الحفظ...'
                      : editingPartner
                        ? 'حفظ التعديلات'
                        : 'حفظ الشراكة'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Partner */}
      {partnerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-rose-100 overflow-hidden text-right">
            <div className="p-5 bg-gradient-to-l from-rose-50 to-white border-b border-rose-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">تأكيد حذف الشريك والاتفاقية</h3>
                  <p className="text-[11px] text-slate-500 font-medium">إجراء دائم لا يمكن التراجع عنه</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeleting && setPartnerToDelete(null)}
                disabled={isDeleting}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <p className="text-xs text-slate-700 leading-relaxed">
                هل أنت متأكد من حذف الشريك{' '}
                <span className="font-bold text-rose-700 px-1.5 py-0.5 bg-rose-50 rounded border border-rose-200">
                  "{partnerToDelete.name}"
                </span>{' '}
                نهائياً من قاعدة البيانات والواجهة الرئيسية؟
              </p>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center justify-between gap-2">
                  <span>نوع الجهة:</span>
                  <span className="font-bold text-slate-900">{typeLabels[partnerToDelete.type] || partnerToDelete.type}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>الاتفاقية:</span>
                  <span className="font-bold text-slate-800">{partnerToDelete.agreement_title || '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>الفترة:</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {partnerToDelete.start_date || '—'} - {partnerToDelete.end_date || '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPartnerToDelete(null)}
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
                    <span>جاري الحذف...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>نعم، تأكيد الحذف نهائياً</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {feedback && (
        <div
          className={`fixed bottom-6 left-6 z-50 max-w-md p-4 rounded-2xl shadow-xl flex items-center gap-3 transition-all ${
            feedback.isError
              ? 'bg-rose-50 text-rose-900 border border-rose-200'
              : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
          }`}
        >
          {feedback.isError ? (
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          )}
          <p className="text-xs font-bold leading-relaxed">{feedback.text}</p>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="mr-auto p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
