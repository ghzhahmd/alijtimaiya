/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * إدارة التطوع ومجتمع المتطوعين - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Users,
  Award,
  MessageSquare,
  Eye,
  EyeOff,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Save,
  Building2,
  Calendar,
  MapPin,
  ShieldCheck,
  Filter,
  Printer,
  Globe2,
  ArrowUp,
  ArrowDown,
  Clock,
  FileSignature,
  Upload,
  RotateCcw,
  Link as LinkIcon,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { MediaUploadProgressBar } from '../../components/MediaUploadProgressBar';
import type { UploadProgressInfo } from '../../utils/mediaProcessing';
import {
  DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE,
  resolveVolunteerCertificateTemplate,
  VolunteerCertificateTemplateConfig,
} from '../../utils/volunteerCertificateTemplate';
import {
  ManagedOpportunityType,
  NationalityRequirement,
  OpportunityEventType,
  OpportunityType,
  RequiredGender,
  VolunteerApplication,
  VolunteerCardVisibilityConfig,
  VolunteerOpportunity,
  VolunteerShowcaseConfig,
} from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { ImageUploadField } from '../../components/ImageUploadField';
import {
  VolunteerCertificateModal,
  VolunteerCertificateRecord,
} from '../../components/VolunteerCertificateModal';
import { authService } from '../../services/auth';
import {
  DEFAULT_MANAGED_OPPORTUNITY_TYPES,
  DEFAULT_VOLUNTEER_SHOWCASE_CONFIG,
  EVENT_TYPE_LABELS,
  NATIONALITY_REQUIREMENT_LABELS,
  REQUIRED_GENDER_LABELS,
  VOLUNTEER_SHOWCASE_CONFIG_VERSION,
  buildOpportunityTypeSlug,
  computeOpportunityGenderStats,
  computeRemainingRegistrationDays,
  extractUniqueCustomNationalities,
  formatNationalityLabel,
  generateCertificateVerificationCode,
  getOpportunityTypeLabel,
  resolveManagedOpportunityTypes,
  resolveOpportunityStatus,
  sanitizeVolunteerImageUrl,
  sanitizeVolunteerLocation,
} from '../../utils/volunteerHelpers';

const VISIBILITY_TOGGLE_ITEMS: Array<{ key: keyof VolunteerCardVisibilityConfig; label: string }> = [
  { key: 'image', label: 'الصورة' },
  { key: 'title', label: 'العنوان' },
  { key: 'description', label: 'الوصف المختصر' },
  { key: 'type', label: 'نوع الفرصة' },
  { key: 'event_type', label: 'نوع الحدث (فرصة / تدريب)' },
  { key: 'organizer_name', label: 'اسم الجهة المنظمة' },
  { key: 'location', label: 'الموقع' },
  { key: 'required_gender', label: 'الجنس المطلوب' },
  { key: 'required_nationality', label: 'الجنسية المطلوبة' },
  { key: 'required_count', label: 'العدد المطلوب' },
  { key: 'credit_hours', label: 'الساعات المعتمدة' },
  { key: 'points_reward', label: 'نقاط العطاء' },
  { key: 'remaining_days', label: 'عدّاد الأيام المتبقية' },
  { key: 'start_date', label: 'تاريخ البدء' },
  { key: 'end_date', label: 'تاريخ الانتهاء' },
  { key: 'conditions', label: 'الشروط والمواصفات' },
  { key: 'status', label: 'حالة الفرصة' },
];

export const VolunteersAdminView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'opportunities' | 'applications' | 'community'>('opportunities');
  const [opportunities, setOpportunities] = useState<VolunteerOpportunity[]>(() => dbPhase2.getVolunteerOpportunities());
  const [applications, setApplications] = useState<VolunteerApplication[]>(() => dbPhase2.getVolunteerApplications());
  const [volHours, setVolHours] = useState<any[]>(() => dbPhase2.getVolunteerHours());
  const [volPoints, setVolPoints] = useState<any[]>(() => dbPhase2.getVolunteerPoints());
  const [volCertificates, setVolCertificates] = useState<any[]>(() => dbPhase2.getVolunteerCertificates());
  const [volProfiles, setVolProfiles] = useState<any[]>(() => dbPhase2.getVolunteerProfiles());

  // إعدادات عرض بطاقات الفرص التطوعية في الواجهة العامة
  const [showcaseConfig, setShowcaseConfig] = useState<VolunteerShowcaseConfig>(() =>
    dbPhase2.getVolunteerShowcaseConfig()
  );
  const [intervalInput, setIntervalInput] = useState<string>(() =>
    String(dbPhase2.getVolunteerShowcaseConfig().slide_interval_seconds ?? 5)
  );
  const [maxHomeCardsInput, setMaxHomeCardsInput] = useState<string>(() =>
    String(dbPhase2.getVolunteerShowcaseConfig().max_home_cards || 10)
  );
  const [newOppTypeLabel, setNewOppTypeLabel] = useState('');
  const [oppTypeMsg, setOppTypeMsg] = useState<string | null>(null);
  const [showDisplayControls, setShowDisplayControls] = useState(false);
  const [savingDisplayConfig, setSavingDisplayConfig] = useState(false);

  // تصفية الطلبات حسب الفرصة ومعاينة الشهادات وتصميم الشهادة والتوقيع
  const [selectedAppOppFilter, setSelectedAppOppFilter] = useState<string>('all');
  const [previewCertificate, setPreviewCertificate] = useState<VolunteerCertificateRecord | null>(null);
  const [showCertSettingsModal, setShowCertSettingsModal] = useState(false);
  const [certTemplateDraft, setCertTemplateDraft] = useState<VolunteerCertificateTemplateConfig>(() =>
    dbPhase2.getVolunteerCertificateTemplate()
  );
  const [certSigUrlInput, setCertSigUrlInput] = useState('');
  const [uploadingCertSig, setUploadingCertSig] = useState(false);
  const [certSigProgress, setCertSigProgress] = useState<UploadProgressInfo | null>(null);
  const [savingCertTemplate, setSavingCertTemplate] = useState(false);
  const [certSettingsMsg, setCertSettingsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // حالة نموذج إنشاء / تعديل الفرصة التطوعية (بدون أي قيم رقمية افتراضية عند الإنشاء الجديد)
  const [showOppModal, setShowOppModal] = useState(false);
  const [editingOpp, setEditingOpp] = useState<VolunteerOpportunity | null>(null);
  const [oppTitle, setOppTitle] = useState('');
  const [oppDesc, setOppDesc] = useState('');
  const [oppEventType, setOppEventType] = useState<OpportunityEventType>('opportunity');
  const [oppType, setOppType] = useState<OpportunityType>('field');
  const [oppOrganizer, setOppOrganizer] = useState('');
  const [oppLocation, setOppLocation] = useState('');
  const [oppGender, setOppGender] = useState<RequiredGender>('both');
  const [maleCountStr, setMaleCountStr] = useState('');
  const [femaleCountStr, setFemaleCountStr] = useState('');
  const [requiredTotalStr, setRequiredTotalStr] = useState('');
  const [oppNationalityReq, setOppNationalityReq] = useState<NationalityRequirement>('any');
  const [oppCustomNationality, setOppCustomNationality] = useState('');
  const [manualNationalityInput, setManualNationalityInput] = useState('');
  const [hoursAllocatedStr, setHoursAllocatedStr] = useState('');
  const [pointsRewardStr, setPointsRewardStr] = useState('');
  const [oppStartDate, setOppStartDate] = useState('');
  const [oppEndDate, setOppEndDate] = useState('');
  const [oppConditions, setOppConditions] = useState('');
  const [oppImageUrl, setOppImageUrl] = useState('');
  const [oppIsOpen, setOppIsOpen] = useState(true);

  const [isSavingOpp, setIsSavingOpp] = useState(false);
  const [oppFormError, setOppFormError] = useState<string | null>(null);
  const [togglingOppId, setTogglingOppId] = useState<string | null>(null);
  const [deletingOppId, setDeletingOppId] = useState<string | null>(null);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  const [confirmDeleteOppId, setConfirmDeleteOppId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);

  const canManage =
    authService.hasPermission('volunteering_officer') ||
    authService.hasPermission('volunteering:manage') ||
    authService.hasRole('super_admin');

  const managedOppTypes = resolveManagedOpportunityTypes(showcaseConfig);
  const customNationalitiesList = extractUniqueCustomNationalities(opportunities, showcaseConfig);

  const refreshData = useCallback(() => {
    setOpportunities(dbPhase2.getVolunteerOpportunities());
    setApplications(dbPhase2.getVolunteerApplications());
    setVolHours(dbPhase2.getVolunteerHours());
    setVolPoints(dbPhase2.getVolunteerPoints());
    setVolCertificates(dbPhase2.getVolunteerCertificates());
    setVolProfiles(dbPhase2.getVolunteerProfiles());
    const cfg = dbPhase2.getVolunteerShowcaseConfig();
    setShowcaseConfig(cfg);
    setIntervalInput(String(cfg.slide_interval_seconds));
    setMaxHomeCardsInput(String(cfg.max_home_cards ?? 10));
  }, []);

  useEffect(() => {
    refreshData();
    dbPhase2.syncAllFromSupabase().then(refreshData).catch(() => {});
    dbPhase2.fetchVolunteerProfilesAsync().then(setVolProfiles).catch(() => {});
    const onP2Update = () => refreshData();
    window.addEventListener('al_ijtimaiah_p2_updated', onP2Update);
    return () => window.removeEventListener('al_ijtimaiah_p2_updated', onP2Update);
  }, [refreshData]);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 6500);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  const handleToggleVisibilityField = (fieldKey: keyof VolunteerCardVisibilityConfig) => {
    setShowcaseConfig((prev) => ({
      ...prev,
      visibility: {
        ...prev.visibility,
        [fieldKey]: !prev.visibility[fieldKey],
      },
    }));
  };

  const persistManagedTypesQuick = async (nextTypes: ManagedOpportunityType[], feedback?: string) => {
    const normalized = nextTypes.map((t, idx) => ({ ...t, order_index: idx }));
    setShowcaseConfig((prev) => ({ ...prev, opportunity_types: normalized }));
    const res = await dbPhase2.saveVolunteerShowcaseConfigAsync({
      ...showcaseConfig,
      opportunity_types: normalized,
      config_version: VOLUNTEER_SHOWCASE_CONFIG_VERSION,
    });
    setShowcaseConfig(res.config);
    if (feedback) {
      setOppTypeMsg(null);
      setStatusMessage({
        type: res.syncedToCloud ? 'success' : 'warning',
        text: res.syncedToCloud
          ? feedback
          : `${feedback} (تم الحفظ محلياً وتعذرت المزامنة الفورية مع السحابة).`,
      });
    }
  };

  const handleAddManagedOppType = async () => {
    const clean = newOppTypeLabel.trim();
    if (!clean) {
      setOppTypeMsg('يرجى كتابة اسم نوع الفرصة المراد إضافته.');
      return;
    }
    if (managedOppTypes.some((t) => t.label.trim().toLowerCase() === clean.toLowerCase())) {
      setOppTypeMsg('يوجد نوع فرصة مسجل بنفس الاسم مسبقاً.');
      return;
    }
    const newId = buildOpportunityTypeSlug(clean, managedOppTypes.map((t) => t.id));
    const nextTypes: ManagedOpportunityType[] = [
      ...managedOppTypes,
      {
        id: newId,
        label: clean,
        is_visible: true,
        order_index: managedOppTypes.length,
        is_system: false,
      },
    ];
    setNewOppTypeLabel('');
    await persistManagedTypesQuick(nextTypes, `تمت إضافة نوع الفرصة «${clean}» بنجاح.`);
  };

  const handleUpdateManagedOppTypeLabel = (typeId: string, nextLabel: string) => {
    setOppTypeMsg(null);
    setShowcaseConfig((prev) => ({
      ...prev,
      opportunity_types: resolveManagedOpportunityTypes(prev).map((item) =>
        item.id === typeId ? { ...item, label: nextLabel } : item
      ),
    }));
  };

  const handleToggleManagedOppTypeVisibility = async (typeId: string) => {
    const nextTypes = managedOppTypes.map((item) =>
      item.id === typeId ? { ...item, is_visible: item.is_visible === false } : item
    );
    await persistManagedTypesQuick(nextTypes);
  };

  const handleMoveManagedOppType = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= managedOppTypes.length) return;
    const reordered = [...managedOppTypes];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    await persistManagedTypesQuick(reordered);
  };

  const handleDeleteManagedOppType = async (typeItem: ManagedOpportunityType) => {
    if (managedOppTypes.length <= 1) {
      setOppTypeMsg('يجب الإبقاء على نوع فرصة واحد على الأقل.');
      return;
    }
    const nextTypes = managedOppTypes.filter((item) => item.id !== typeItem.id);
    await persistManagedTypesQuick(nextTypes, `تم حذف نوع الفرصة «${typeItem.label}».`);
  };

  const handleSaveDisplayConfig = async () => {
    if (savingDisplayConfig) return;
    const parsedSec = Number(intervalInput);
    if (
      intervalInput.trim() === '' ||
      !Number.isFinite(parsedSec) ||
      !Number.isInteger(parsedSec) ||
      (parsedSec !== 0 && (parsedSec < 2 || parsedSec > 60))
    ) {
      setStatusMessage({
        type: 'error',
        text: 'يرجى إدخال 0 لإيقاف التبديل التلقائي، أو رقماً صحيحاً بين 2 و 60 ثانية.',
      });
      return;
    }

    const parsedMaxCards = Number(maxHomeCardsInput);
    if (!Number.isFinite(parsedMaxCards) || parsedMaxCards < 1 || parsedMaxCards > 50) {
      setStatusMessage({
        type: 'error',
        text: 'يرجى إدخال الحد الأقصى لبطاقات الرئيسية كرقم صحيح بين 1 و 50.',
      });
      return;
    }

    const invalidType = managedOppTypes.find((t) => !t.label.trim());
    if (invalidType) {
      setStatusMessage({
        type: 'error',
        text: 'لا يمكن حفظ نوع فرصة باسم فارغ؛ يرجى كتابة اسم واضح لكل نوع.',
      });
      return;
    }

    setSavingDisplayConfig(true);
    try {
      const res = await dbPhase2.saveVolunteerShowcaseConfigAsync({
        slide_interval_seconds: Math.round(parsedSec),
        max_home_cards: Math.round(parsedMaxCards),
        visibility: showcaseConfig.visibility,
        opportunity_types: managedOppTypes.map((t, idx) => ({
          ...t,
          label: t.label.trim(),
          order_index: idx,
        })),
        custom_nationalities: showcaseConfig.custom_nationalities || [],
        config_version: VOLUNTEER_SHOWCASE_CONFIG_VERSION,
      });
      setShowcaseConfig(res.config);
      setIntervalInput(String(res.config.slide_interval_seconds));
      setMaxHomeCardsInput(String(res.config.max_home_cards ?? 10));
      setStatusMessage({
        type: res.syncedToCloud ? 'success' : 'warning',
        text: res.syncedToCloud
          ? 'تم حفظ إعدادات عرض بطاقات الفرص التطوعية وأنواعها ومزامنتها سحابياً بنجاح.'
          : res.error || 'تم حفظ إعدادات العرض محلياً فقط، وتعذرت المزامنة الفورية مع السحابة.',
      });
    } finally {
      setSavingDisplayConfig(false);
    }
  };

  const handleResetDisplayDefaults = async () => {
    const resetConfig: VolunteerShowcaseConfig = {
      ...DEFAULT_VOLUNTEER_SHOWCASE_CONFIG,
      opportunity_types: DEFAULT_MANAGED_OPPORTUNITY_TYPES.map((t) => ({ ...t })),
      custom_nationalities: showcaseConfig.custom_nationalities || [],
    };
    setShowcaseConfig(resetConfig);
    setIntervalInput(String(resetConfig.slide_interval_seconds));
    setMaxHomeCardsInput(String(resetConfig.max_home_cards ?? 10));
  };

  const handleOpenAddOpp = () => {
    const today = new Date().toISOString().slice(0, 10);
    const firstVisibleType =
      managedOppTypes.find((t) => t.is_visible !== false)?.id || managedOppTypes[0]?.id || 'field';
    setEditingOpp(null);
    setOppFormError(null);
    setOppTitle('');
    setOppDesc('');
    setOppEventType('opportunity');
    setOppType(firstVisibleType);
    setOppOrganizer('');
    setOppLocation('');
    setOppGender('both');
    setMaleCountStr('');
    setFemaleCountStr('');
    setRequiredTotalStr('');
    setOppNationalityReq('any');
    setOppCustomNationality('');
    setManualNationalityInput('');
    setHoursAllocatedStr('');
    setPointsRewardStr('');
    setOppStartDate(today);
    setOppEndDate('');
    setOppConditions('');
    setOppImageUrl('');
    setOppIsOpen(true);
    setShowOppModal(true);
  };

  const handleOpenEditOpp = (opp: VolunteerOpportunity) => {
    setEditingOpp(opp);
    setOppFormError(null);
    setOppTitle(opp.title || '');
    setOppDesc(opp.description || '');
    setOppEventType(opp.event_type === 'training' ? 'training' : 'opportunity');
    setOppType(opp.type || 'field');
    setOppOrganizer(opp.organizer_name || '');
    setOppLocation(sanitizeVolunteerLocation(opp.location));
    setOppGender(opp.required_gender || 'both');
    setMaleCountStr(
      opp.male_count !== undefined && opp.male_count !== null ? String(opp.male_count) : ''
    );
    setFemaleCountStr(
      opp.female_count !== undefined && opp.female_count !== null ? String(opp.female_count) : ''
    );
    setRequiredTotalStr(
      opp.required_volunteers !== undefined && opp.required_volunteers !== null
        ? String(opp.required_volunteers)
        : ''
    );
    setOppNationalityReq(opp.nationality_requirement || 'any');
    setOppCustomNationality(opp.custom_nationality || '');
    setManualNationalityInput('');
    setHoursAllocatedStr(
      opp.hours_allocated !== undefined && opp.hours_allocated !== null ? String(opp.hours_allocated) : ''
    );
    setPointsRewardStr(
      opp.points_reward !== undefined && opp.points_reward !== null ? String(opp.points_reward) : ''
    );
    setOppStartDate(opp.start_date || new Date().toISOString().slice(0, 10));
    setOppEndDate(opp.end_date || '');
    setOppConditions(opp.conditions || '');
    setOppImageUrl(sanitizeVolunteerImageUrl(opp.image_url));
    setOppIsOpen(opp.is_open !== false);
    setShowOppModal(true);
  };

  const parseOptionalInt = (val: string): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return null;
    return Math.round(n);
  };

  const handleSaveOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingOpp) return;

    if (!oppTitle.trim()) {
      setOppFormError('يرجى إدخال عنوان الفرصة التطوعية.');
      return;
    }

    if (oppImageUrl.startsWith('blob:')) {
      setOppFormError('تم اكتشاف رابط صورة مؤقت غير صالح؛ يرجى إعادة رفع الصورة عبر زر الاستوديو.');
      return;
    }

    if (oppNationalityReq === 'custom' && !oppCustomNationality.trim()) {
      setOppFormError('يرجى تحديد الجنسية المطلوبة أو اختيار "أي جنسية".');
      return;
    }

    const parsedMale = oppGender === 'female' ? null : parseOptionalInt(maleCountStr);
    const parsedFemale = oppGender === 'male' ? null : parseOptionalInt(femaleCountStr);
    const parsedTotal = parseOptionalInt(requiredTotalStr);

    let resolvedTotalRequired = parsedTotal;
    if (oppGender === 'male') {
      if (parsedMale === null || parsedMale < 1) {
        setOppFormError('يرجى إدخال العدد المطلوب من الذكور (رقم صحيح أكبر من أو يساوي 1).');
        return;
      }
      resolvedTotalRequired = parsedMale;
    } else if (oppGender === 'female') {
      if (parsedFemale === null || parsedFemale < 1) {
        setOppFormError('يرجى إدخال العدد المطلوب من الإناث (رقم صحيح أكبر من أو يساوي 1).');
        return;
      }
      resolvedTotalRequired = parsedFemale;
    } else {
      if (parsedMale !== null && parsedMale < 0) {
        setOppFormError('العدد المطلوب من الذكور لا يمكن أن يكون سالباً.');
        return;
      }
      if (parsedFemale !== null && parsedFemale < 0) {
        setOppFormError('العدد المطلوب من الإناث لا يمكن أن يكون سالباً.');
        return;
      }
      if (parsedMale !== null && parsedFemale !== null) {
        const sumGender = parsedMale + parsedFemale;
        if (sumGender < 1) {
          setOppFormError('يجب أن يكون مجموع العدد المطلوب من الذكور والإناث 1 على الأقل.');
          return;
        }
        if (resolvedTotalRequired !== null && resolvedTotalRequired !== sumGender) {
          setOppFormError(
            `عدم تطابق في العدد: مجموع الذكور (${parsedMale}) والإناث (${parsedFemale}) يساوي ${sumGender} ولا يطابق العدد الإجمالي المدخل (${resolvedTotalRequired}).`
          );
          return;
        }
        resolvedTotalRequired = sumGender;
      } else if (resolvedTotalRequired === null || resolvedTotalRequired < 1) {
        setOppFormError('يرجى إدخال العدد الإجمالي المطلوب أو تحديد عدد الذكور والإناث.');
        return;
      }
    }

    const parsedHours = hoursAllocatedStr.trim() === '' ? 0 : Number(hoursAllocatedStr);
    if (!Number.isFinite(parsedHours) || parsedHours < 0) {
      setOppFormError('يرجى إدخال عدد ساعات معتمدة صحيح (0 أو أكثر).');
      return;
    }

    const parsedPoints = pointsRewardStr.trim() === '' ? 0 : Math.round(Number(pointsRewardStr));
    if (!Number.isFinite(parsedPoints) || parsedPoints < 0) {
      setOppFormError('يرجى إدخال نقاط عطاء صحيحة (0 أو أكثر).');
      return;
    }

    if (oppStartDate && oppEndDate && oppEndDate < oppStartDate) {
      setOppFormError('تاريخ انتهاء التقديم يجب أن يكون مساوياً لتاريخ البدء أو بعده.');
      return;
    }

    setOppFormError(null);
    setIsSavingOpp(true);
    try {
      const normalizedLoc = sanitizeVolunteerLocation(oppLocation);

      const res = await dbPhase2.saveVolunteerOpportunityAsync({
        id: editingOpp?.id,
        title: oppTitle.trim(),
        description: oppDesc.trim(),
        event_type: oppEventType,
        type: oppType,
        organizer_name: oppOrganizer.trim() || undefined,
        location: normalizedLoc,
        required_gender: oppGender,
        male_count: oppGender === 'female' ? null : parsedMale,
        female_count: oppGender === 'male' ? null : parsedFemale,
        nationality_requirement: oppNationalityReq,
        custom_nationality: oppNationalityReq === 'custom' ? oppCustomNationality.trim() : undefined,
        required_volunteers: resolvedTotalRequired!,
        hours_allocated: parsedHours,
        points_reward: parsedPoints,
        start_date: oppStartDate || new Date().toISOString().slice(0, 10),
        end_date: oppEndDate || '',
        conditions: oppConditions.trim() || undefined,
        image_url: sanitizeVolunteerImageUrl(oppImageUrl) || undefined,
        is_open: oppIsOpen,
      });

      if (oppNationalityReq === 'custom' && oppCustomNationality.trim()) {
        const customNat = oppCustomNationality.trim();
        const existingNats = showcaseConfig.custom_nationalities || [];
        if (!existingNats.some((n) => n.toLowerCase() === customNat.toLowerCase())) {
          await dbPhase2.saveVolunteerShowcaseConfigAsync({
            ...showcaseConfig,
            custom_nationalities: [...existingNats, customNat],
            config_version: VOLUNTEER_SHOWCASE_CONFIG_VERSION,
          }).catch(() => {});
        }
      }

      refreshData();
      setShowOppModal(false);
      setEditingOpp(null);

      if (!res.syncedToCloud) {
        setStatusMessage({
          type: 'error',
          text: res.error || `تم حفظ الفرصة "${res.opportunity.title}" محلياً، وتعذرت المزامنة الفورية مع السحابة.`,
        });
      } else if (res.schemaWarning) {
        setStatusMessage({
          type: 'warning',
          text: res.schemaWarning,
        });
      } else {
        setStatusMessage({
          type: 'success',
          text: editingOpp
            ? `تم تحديث الفرصة "${res.opportunity.title}" ومزامنتها مع Supabase بنجاح.`
            : `تم نشر الفرصة "${res.opportunity.title}" ومزامنتها مع Supabase بنجاح.`,
        });
      }
    } catch (err: any) {
      // نبقي النافذة مفتوحة وبكافة مدخلات المستخدم عند الفشل لعدم فقدان البيانات
      setOppFormError(err?.message || 'حدث خطأ أثناء حفظ الفرصة التطوعية. يرجى المراجعة والمحاولة مجدداً.');
    } finally {
      setIsSavingOpp(false);
    }
  };

  const handleToggleVisibility = async (opp: VolunteerOpportunity) => {
    setTogglingOppId(opp.id);
    try {
      const res = await dbPhase2.toggleVolunteerOpportunityVisibilityAsync(opp.id);
      refreshData();
      if (res.found) {
        setStatusMessage({
          type: res.syncedToCloud ? 'success' : 'error',
          text: res.syncedToCloud
            ? res.isOpen
              ? `تم إظهار وتفعيل الفرصة "${opp.title}" للتسجيل بنجاح.`
              : `تم إخفاء وإيقاف التسجيل للفرصة "${opp.title}" بنجاح.`
            : res.error || 'تم تعديل حالة الظهور محلياً، وتعذرت المزامنة الفورية مع السحابة.',
        });
      }
    } finally {
      setTogglingOppId(null);
    }
  };

  const handleConfirmDeleteOpp = async (opp: VolunteerOpportunity) => {
    setDeletingOppId(opp.id);
    try {
      const res = await dbPhase2.deleteVolunteerOpportunityAsync(opp.id);
      setConfirmDeleteOppId(null);
      refreshData();
      if (res.deleted) {
        setStatusMessage({
          type: res.syncedToCloud ? 'success' : 'error',
          text: res.syncedToCloud
            ? `تم حذف الفرصة التطوعية "${opp.title}" بنجاح.`
            : res.error || `تم حذف الفرصة "${opp.title}" محلياً، وتعذر الحذف السحابي الفوري.`,
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: res.error || 'تعذر حذف الفرصة التطوعية',
        });
      }
    } finally {
      setDeletingOppId(null);
    }
  };

  const handleUpdateAppStatus = async (app: VolunteerApplication, status: VolunteerApplication['status']) => {
    if (updatingAppId) return;
    setUpdatingAppId(app.id);
    try {
      const matchedOpp = opportunities.find((o) => o.id === app.opportunity_id);
      const hoursToLog = status === 'completed' ? (matchedOpp?.hours_allocated || 0) : undefined;
      const res = await dbPhase2.updateApplicationStatusAsync(app.id, status, hoursToLog);
      refreshData();
      if (res.success) {
        const actionText =
          status === 'completed'
            ? hoursToLog && hoursToLog > 0
              ? `تم اعتماد ${hoursToLog} ساعات تطوع وإصدار الشهادة للمتطوع "${app.volunteer_name}"`
              : `تم اعتماد إتمام الفرصة وإصدار الشهادة للمتطوع "${app.volunteer_name}"`
            : status === 'rejected'
              ? `تم رفض طلب التطوع الخاص بـ "${app.volunteer_name}"`
              : `تم قبول طلب التطوع الخاص بـ "${app.volunteer_name}"`;
        setStatusMessage({
          type: res.syncedToCloud ? 'success' : 'error',
          text: res.syncedToCloud
            ? `${actionText} ومزامنته مع السحابة.`
            : `${actionText} محلياً، وتعذرت المزامنة السحابية الفورية.`,
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: 'تعذر تحديث حالة طلب التطوع. يرجى المحاولة مرة أخرى.',
        });
      }
    } finally {
      setUpdatingAppId(null);
    }
  };

  const totalVolHours = applications.reduce((sum, a) => sum + (a.logged_hours || 0), 0);
  const totalCertificates = Math.max(
    applications.filter((a) => a.certificate_issued).length,
    volCertificates.length
  );

  const filteredApplications =
    selectedAppOppFilter === 'all'
      ? applications
      : applications.filter((a) => a.opportunity_id === selectedAppOppFilter);

  const resolveCertificateForApp = (app: VolunteerApplication): VolunteerCertificateRecord => {
    const cleanVolName = String(app.volunteer_name || '').trim();
    const cleanOppTitle = String(app.opportunity_title || '').trim();
    const found = volCertificates.find(
      (c) =>
        (c?.opportunity_id && app.opportunity_id && c.opportunity_id === app.opportunity_id &&
          String(c?.volunteer_name || '').trim() === cleanVolName) ||
        (String(c?.volunteer_name || '').trim() === cleanVolName &&
          String(c?.opportunity_title || '').trim() === cleanOppTitle)
    );
    if (found) {
      return {
        id: found.id,
        certificate_code: found.certificate_code,
        volunteer_id: found.volunteer_id,
        opportunity_id: found.opportunity_id,
        volunteer_name: found.volunteer_name || app.volunteer_name,
        opportunity_title: found.opportunity_title || app.opportunity_title,
        total_hours: Number(found.total_hours ?? app.logged_hours ?? 0) || 0,
        issue_date: String(found.issue_date || app.created_at || new Date().toISOString()).slice(0, 10),
        certificate_url: found.certificate_url || null,
      };
    }
    return {
      id: `cert-${app.id}`,
      certificate_code: generateCertificateVerificationCode(
        `${app.id}-${app.opportunity_id || ''}`,
        new Date(app.created_at || Date.now())
      ),
      opportunity_id: app.opportunity_id,
      volunteer_name: app.volunteer_name,
      opportunity_title: app.opportunity_title,
      total_hours: Number(app.logged_hours || 0) || 0,
      issue_date: String(app.created_at || new Date().toISOString()).slice(0, 10),
      certificate_url: null,
    };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة منظومة التطوع ومجتمع المتطوعين</h2>
          <p className="text-xs text-slate-500 mt-1">
            إدارة الفرص والتدريبات، ضبط عناصر العرض والتحريك التلقائي، مراجعة طلبات المتقدمين، واعتماد الساعات والشهادات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => {
                  const currentTpl = dbPhase2.getVolunteerCertificateTemplate();
                  setCertTemplateDraft(currentTpl);
                  setCertSigUrlInput(
                    currentTpl.signature_image_url && !/^data:/i.test(currentTpl.signature_image_url)
                      ? currentTpl.signature_image_url
                      : ''
                  );
                  setCertSettingsMsg(null);
                  setShowCertSettingsModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-[#071433] bg-amber-50 hover:bg-amber-100 border border-[#c59b27]/50 rounded-xl shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSignature className="w-4 h-4 text-[#c59b27]" />
                <span>إعدادات الشهادة والتوقيع</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDisplayControls((v) => !v)}
                className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:border-blue-400 rounded-xl shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                <span>التحكم في عرض البطاقات</span>
                {showDisplayControls ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={handleOpenAddOpp}
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>طرح فرصة تطوعية</span>
              </button>
            </>
          )}
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusMessage.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle
              className={`w-4 h-4 shrink-0 ${
                statusMessage.type === 'warning' ? 'text-amber-600' : 'text-rose-600'
              }`}
            />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* قسم التحكم في عرض بطاقات الفرص التطوعية ومدة التقليب */}
      {canManage && showDisplayControls && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-700" />
                <span>التحكم في عرض بطاقات الفرص التطوعية</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                تحكم في العناصر الظاهرة على بطاقات الفرص التطوعية في الواجهة العامة وسرعة التقليب التلقائي.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDisplayDefaults}
              className="text-[11px] font-bold text-slate-500 hover:text-blue-700 underline cursor-pointer self-start sm:self-center"
            >
              استعادة الافتراضي
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2.5">
              <label htmlFor="vol-slide-interval-input" className="block text-xs font-bold text-slate-800">
                مدة تبديل بطاقات الفرص تلقائياً (بالثواني)
              </label>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                الفاصل الزمني للتبديل التلقائي في الصفحة الرئيسية (الافتراضي: 5 ثوانٍ، أدخل 0 لإيقاف التبديل التلقائي، أو من 2 إلى 60 ثانية).
              </p>
              <input
                id="vol-slide-interval-input"
                type="number"
                min={0}
                max={60}
                step={1}
                value={intervalInput}
                onChange={(e) => setIntervalInput(e.target.value)}
                placeholder="5"
                className="w-full px-3.5 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 bg-white focus:border-blue-600 outline-none"
              />
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5" role="group" aria-label="اختصارات مدة التبديل التلقائي">
                {[
                  { val: '0', label: 'إيقاف (0)' },
                  { val: '3', label: '3 ثوانٍ' },
                  { val: '5', label: '5 ثوانٍ' },
                  { val: '8', label: '8 ثوانٍ' },
                  { val: '10', label: '10 ثوانٍ' },
                ].map((preset) => {
                  const isActive = intervalInput.trim() === preset.val;
                  return (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setIntervalInput(preset.val)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        isActive
                          ? 'bg-[#0956e8] text-white border-[#0956e8] shadow-2xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-700'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                الحد الأقصى للبطاقات في الصفحة الرئيسية
              </label>
              <p className="text-[11px] text-slate-500">
                عدد أحدث الفرص المعروضة في شريط «الفرص» بالصفحة الرئيسية (الافتراضي: 10 فرص، بين 1 و 50).
              </p>
              <input
                type="number"
                min={1}
                max={50}
                value={maxHomeCardsInput}
                onChange={(e) => setMaxHomeCardsInput(e.target.value)}
                placeholder="10"
                className="w-full px-3.5 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 bg-white focus:border-blue-600 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {VISIBILITY_TOGGLE_ITEMS.map(({ key, label }) => {
              const checked = showcaseConfig.visibility[key] !== false;
              return (
                <label
                  key={key}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer transition select-none ${
                    checked
                      ? 'bg-blue-50/70 border-blue-200 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleVisibilityField(key)}
                    className="rounded border-slate-300 text-blue-700 w-4 h-4 cursor-pointer"
                  />
                </label>
              );
            })}
          </div>

          {/* إدارة خيارات نوع الفرصة */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-black text-slate-900">إدارة خيارات «نوع الفرصة»</h4>
                <p className="text-[11px] text-slate-500">
                  أضف أنواعاً جديدة أو عدّل المسميات أو رتّبها أو أظهر/أخفِ أو احذف — تنعكس فوراً في النماذج والبطاقات والفلاتر.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newOppTypeLabel}
                  onChange={(e) => {
                    setNewOppTypeLabel(e.target.value);
                    setOppTypeMsg(null);
                  }}
                  placeholder="مثال: تطوع صحي / إغاثي"
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white min-w-[180px]"
                />
                <button
                  type="button"
                  onClick={handleAddManagedOppType}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة نوع</span>
                </button>
              </div>
            </div>

            {oppTypeMsg && (
              <p className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                {oppTypeMsg}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {managedOppTypes.map((typeItem, idx) => {
                const isVisible = typeItem.is_visible !== false;
                return (
                  <div
                    key={typeItem.id}
                    className={`flex items-center gap-2 p-2 rounded-xl border transition ${
                      isVisible ? 'bg-white border-slate-200' : 'bg-slate-100/70 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveManagedOppType(idx, -1)}
                        aria-label={`تحريك ${typeItem.label} لأعلى`}
                        className="p-0.5 text-slate-500 hover:text-blue-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === managedOppTypes.length - 1}
                        onClick={() => handleMoveManagedOppType(idx, 1)}
                        aria-label={`تحريك ${typeItem.label} لأسفل`}
                        className="p-0.5 text-slate-500 hover:text-blue-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={typeItem.label}
                      onChange={(e) => handleUpdateManagedOppTypeLabel(typeItem.id, e.target.value)}
                      aria-label={`اسم نوع الفرصة ${typeItem.id}`}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => handleToggleManagedOppTypeVisibility(typeItem.id)}
                      title={isVisible ? 'إخفاء هذا النوع' : 'إظهار هذا النوع'}
                      className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                        isVisible
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      <span>{isVisible ? 'ظاهر' : 'مخفي'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={managedOppTypes.length <= 1}
                      onClick={() => handleDeleteManagedOppType(typeItem)}
                      title="حذف نوع الفرصة"
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 shrink-0 cursor-pointer disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={savingDisplayConfig}
              onClick={handleSaveDisplayConfig}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              {savingDisplayConfig ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{savingDisplayConfig ? 'جاري الحفظ...' : 'حفظ إعدادات العرض'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">إجمالي ساعات التطوع المعتمدة</span>
          <div className="text-2xl font-black text-blue-700 font-mono tabular-nums">{totalVolHours} ساعة</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">الطلبات المسجلة</span>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">{applications.length}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">الشهادات الممنوحة</span>
          <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums">{totalCertificates}</div>
        </div>
      </div>

      {/* Sub Tabs Switch */}
      <div className="flex flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2 p-1.5 bg-slate-200/70 rounded-xl w-full sm:w-fit max-w-full">
        <button
          type="button"
          onClick={() => setActiveSubTab('opportunities')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'opportunities' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          الفرص ({opportunities.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('applications')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'applications' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          سجل الطلبات والساعات ({applications.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('community')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'community' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          مجتمع المتطوعين ({applications.filter((a) => a.status === 'accepted' || a.status === 'completed').length})
        </button>
      </div>

      {activeSubTab === 'opportunities' ? (
        opportunities.length === 0 ? (
          <EmptyState
            icon={Users}
            title="لا توجد فرص تطوعية مطروحة حاليًا"
            description="يمكن لمسؤول التطوع طرح أول فرصة تطوعية وتحديد نوع الحدث، الجهة المنظمة، المتطلبات، والساعات والنقاط."
            actionText={canManage ? 'طرح فرصة الآن' : undefined}
            onAction={handleOpenAddOpp}
            className="bg-white py-16"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {opportunities.map((opp) => {
              const isOpen = opp.is_open !== false;
              const isToggling = togglingOppId === opp.id;
              const isDeleting = deletingOppId === opp.id;
              const isConfirmingDelete = confirmDeleteOppId === opp.id;
              const stats = computeOpportunityGenderStats(opp, applications);
              const imgUrl = sanitizeVolunteerImageUrl(opp.image_url);
              const natLabel = formatNationalityLabel(opp);
              const typeLabel = getOpportunityTypeLabel(opp.type, showcaseConfig);
              const remainingInfo = computeRemainingRegistrationDays(opp);
              const adminStatus = resolveOpportunityStatus(opp);
              const cleanLocation = sanitizeVolunteerLocation(opp.location);

              return (
                <div
                  key={opp.id}
                  className={`bg-white rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition ${
                    isOpen ? 'border-slate-200' : 'border-amber-200 bg-slate-50/70 opacity-90'
                  }`}
                >
                  <div>
                    {imgUrl && (
                      <div className="aspect-[16/9] w-full bg-slate-100 border-b border-slate-100 overflow-hidden">
                        <img
                          src={imgUrl}
                          alt={opp.title}
                          className="block w-full h-full object-cover object-center"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </div>
                    )}

                    <div className="p-5 pb-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            {typeLabel}
                          </span>
                          {opp.event_type && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {EVENT_TYPE_LABELS[opp.event_type] || opp.event_type}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${
                            !isOpen
                              ? 'text-amber-800 bg-amber-100/80 border-amber-200'
                              : adminStatus.code === 'expired'
                                ? 'text-rose-700 bg-rose-50 border-rose-200'
                                : adminStatus.code === 'filled'
                                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                                  : 'text-emerald-700 bg-emerald-50 border-emerald-200/70'
                          }`}
                        >
                          {!isOpen
                            ? 'مخفية / مغلقة'
                            : adminStatus.code === 'expired'
                              ? 'منتهية فترة التسجيل'
                              : adminStatus.label}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-black text-slate-900 leading-snug">{opp.title}</h3>
                        {opp.organizer_name && (
                          <p className="text-[11px] font-bold text-blue-700 mt-1 flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{opp.organizer_name}</span>
                          </p>
                        )}
                        {opp.description && (
                          <p className="text-xs text-slate-500 line-clamp-2 mt-1.5 leading-relaxed">{opp.description}</p>
                        )}
                      </div>

                      {/* مؤشرات الساعات والنقاط */}
                      {(opp.hours_allocated > 0 || opp.points_reward > 0) && (
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                          <div>
                            <span className="text-slate-400 block text-[10px]">الساعات المعتمدة:</span>
                            <strong className="text-slate-800 font-mono tabular-nums">
                              {opp.hours_allocated} ساعة
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">نقاط العطاء:</span>
                            <strong className="text-blue-700 font-mono tabular-nums">
                              {opp.points_reward} نقطة
                            </strong>
                          </div>
                        </div>
                      )}

                      {/* إحصائيات المقاعد والتقسيم حسب الجنس (بيانات فعلية فقط) */}
                      <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70 space-y-2 text-[11px]">
                        <div className="flex items-center justify-between font-bold text-slate-700">
                          <span>المقاعد المعتمدة / المطلوبة</span>
                          <span className="font-mono tabular-nums text-slate-900">
                            {stats.approvedTotal} / {stats.requiredTotal} (متبقي {stats.remainingTotal})
                          </span>
                        </div>

                        {(opp.required_gender || stats.maleRequired !== null || stats.femaleRequired !== null) && (
                          <div className="space-y-1 pt-1.5 border-t border-slate-200/70 text-[10px] text-slate-600">
                            {opp.required_gender && (
                              <div className="flex justify-between">
                                <span className="text-slate-500">الجنس المطلوب:</span>
                                <strong className="text-slate-800">{REQUIRED_GENDER_LABELS[opp.required_gender]}</strong>
                              </div>
                            )}
                            {stats.maleRequired !== null && (
                              <div className="flex justify-between tabular-nums">
                                <span className="text-slate-500">ذكور (مطلوب / متقدم / مقبول / متبقي):</span>
                                <strong className="font-mono text-slate-800">
                                  {stats.maleRequired} / {stats.maleApplicants} / {stats.maleApproved} / {stats.maleRemaining}
                                </strong>
                              </div>
                            )}
                            {stats.femaleRequired !== null && (
                              <div className="flex justify-between tabular-nums">
                                <span className="text-slate-500">إناث (مطلوب / متقدمة / مقبولة / متبقي):</span>
                                <strong className="font-mono text-slate-800">
                                  {stats.femaleRequired} / {stats.femaleApplicants} / {stats.femaleApproved} / {stats.femaleRemaining}
                                </strong>
                              </div>
                            )}
                            {stats.unspecifiedApplicants > 0 && (
                              <div className="flex justify-between text-amber-700">
                                <span>متقدمون بجنس غير محدد في السجل:</span>
                                <strong className="font-mono">{stats.unspecifiedApplicants}</strong>
                              </div>
                            )}
                          </div>
                        )}

                        {natLabel && (
                          <div className="flex justify-between pt-1 border-t border-slate-200/70 text-[10px]">
                            <span className="text-slate-500">الجنسية المطلوبة:</span>
                            <strong className="text-slate-800">{natLabel}</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-5 pt-3 border-t border-slate-100 space-y-3">
                    <div className="text-[11px] text-slate-500 flex flex-wrap justify-between items-center gap-2">
                      {cleanLocation && (
                        <span className="inline-flex items-center gap-1 min-w-0 truncate">
                          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="truncate">{cleanLocation}</span>
                        </span>
                      )}
                      {opp.start_date && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px]" dir="ltr">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>
                            {opp.start_date}
                            {opp.end_date && opp.end_date !== opp.start_date ? ` → ${opp.end_date}` : ''}
                          </span>
                        </span>
                      )}
                      {remainingInfo && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            remainingInfo.state === 'expired'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : remainingInfo.state === 'last_day' || remainingInfo.state === 'urgent'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{remainingInfo.badgeText}</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAppOppFilter(opp.id);
                        setActiveSubTab('applications');
                      }}
                      className="w-full py-2 px-3 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 transition flex items-center justify-between cursor-pointer"
                    >
                      <span>استعراض طلبات هذه الفرصة</span>
                      <span className="font-mono bg-white px-2 py-0.5 rounded-md border border-slate-200">
                        {stats.registeredTotal}
                      </span>
                    </button>

                    {canManage && (
                      isConfirmingDelete ? (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-rose-800">تأكيد حذف الفرصة؟</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDeleteOpp(opp)}
                              className="px-3 py-1 rounded-lg text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                            >
                              {isDeleting ? 'جاري...' : 'تأكيد'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOppId(null)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => handleToggleVisibility(opp)}
                            className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 ${
                              isOpen
                                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                            title={isOpen ? 'إخفاء الفرصة وإغلاق التسجيل' : 'إظهار الفرصة وتفعيل التسجيل'}
                          >
                            {isToggling ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : isOpen ? (
                              <EyeOff className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{isOpen ? 'إخفاء' : 'إظهار'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEditOpp(opp)}
                            className="py-2 px-2 rounded-xl text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition flex items-center justify-center gap-1 cursor-pointer"
                            title="تعديل بيانات الفرصة"
                          >
                            <Edit2 className="w-3.5 h-3.5 shrink-0" />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOppId(opp.id)}
                            className="py-2 px-2 rounded-xl text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition flex items-center justify-center gap-1 cursor-pointer"
                            title="حذف الفرصة التطوعية"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>حذف</span>
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : activeSubTab === 'applications' ? (
        <div className="space-y-4">
          {opportunities.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <Filter className="w-4 h-4 text-blue-600" />
                <span>تصفية الطلبات حسب الفرصة:</span>
              </div>
              <select
                value={selectedAppOppFilter}
                onChange={(e) => setSelectedAppOppFilter(e.target.value)}
                className="px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-300 bg-white min-w-[220px]"
              >
                <option value="all">جميع الفرص التطوعية ({applications.length})</option>
                {opportunities.map((o) => {
                  const count = applications.filter((a) => a.opportunity_id === o.id).length;
                  return (
                    <option key={o.id} value={o.id}>
                      {o.title} ({count})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {filteredApplications.length === 0 ? (
            <EmptyState
              icon={Award}
              title="لا توجد طلبات تطوع مسجلة ضمن هذا النطاق"
              description="ستظهر هنا طلبات المتطوعين لاعتماد ساعاتهم وإصدار شهادات التطوع الرسمية."
              className="bg-white py-16"
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                    <tr>
                      <th className="py-3.5 px-4">المتطوع</th>
                      <th className="py-3.5 px-4">الفرصة</th>
                      <th className="py-3.5 px-4">الجنس / الجنسية</th>
                      <th className="py-3.5 px-4">الساعات</th>
                      <th className="py-3.5 px-4">النقاط</th>
                      <th className="py-3.5 px-4">الشهادة</th>
                      <th className="py-3.5 px-4">الحالة</th>
                      <th className="py-3.5 px-4 text-center">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredApplications.map((app) => (
                      <tr key={app.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <strong className="text-slate-900 block">{app.volunteer_name}</strong>
                          <span className="text-[10px] text-slate-500 font-mono block" dir="ltr">
                            {app.volunteer_phone}
                          </span>
                          {app.volunteer_email && (
                            <span className="text-[10px] text-slate-400 font-mono block" dir="ltr">
                              {app.volunteer_email}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{app.opportunity_title}</td>
                        <td className="py-3.5 px-4 text-[11px] text-slate-600">
                          <div>
                            {app.applicant_gender === 'male'
                              ? 'ذكر'
                              : app.applicant_gender === 'female'
                                ? 'أنثى'
                                : 'غير محدد'}
                          </div>
                          {app.applicant_nationality && (
                            <span className="text-[10px] text-slate-400 block">{app.applicant_nationality}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{app.logged_hours} ساعة</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-700">{app.earned_points}</td>
                        <td className="py-3.5 px-4">
                          {app.certificate_issued || app.status === 'completed' ? (
                            (() => {
                              const cert = resolveCertificateForApp(app);
                              return (
                                <div className="space-y-1">
                                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                    <Award className="w-3.5 h-3.5 shrink-0" />
                                    <span>مُصدرة</span>
                                    <span className="font-mono text-[10px] text-slate-500" dir="ltr">
                                      ({cert.certificate_code})
                                    </span>
                                  </div>
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => setPreviewCertificate(cert)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition cursor-pointer"
                                    >
                                      <Printer className="w-3 h-3" />
                                      <span>معاينة وطباعة</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })()
                          ) : (
                            <span className="text-[11px] text-slate-400">معلقة</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              app.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : app.status === 'accepted'
                                  ? 'bg-blue-50 text-blue-700'
                                  : app.status === 'rejected'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {app.status === 'completed'
                              ? 'مكتمل'
                              : app.status === 'accepted'
                                ? 'مقبول'
                                : app.status === 'rejected'
                                  ? 'مرفوض'
                                  : 'قيد المراجعة'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {canManage && app.status !== 'completed' && app.status !== 'rejected' && (
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              {app.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={updatingAppId === app.id}
                                  onClick={() => handleUpdateAppStatus(app, 'accepted')}
                                  className="px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                                >
                                  قبول الطلب
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={updatingAppId === app.id}
                                onClick={() => handleUpdateAppStatus(app, 'completed')}
                                className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition cursor-pointer disabled:opacity-50"
                              >
                                اعتماد الساعات والشهادة
                              </button>
                              <button
                                type="button"
                                disabled={updatingAppId === app.id}
                                onClick={() => handleUpdateAppStatus(app, 'rejected')}
                                className="px-2.5 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                              >
                                رفض الطلب
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Volunteer Community Tab - Real Synced Roster & Records */
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">مجتمع المتطوعين المعتمدين وسجل الساعات والشهادات</h3>
              </div>
              <span className="text-[11px] font-bold text-slate-500">
                سجلات موثقة ومتزامنة لطلبات التطوع وساعات العطاء والنقاط والشهادات
              </span>
            </div>

            {applications.filter((a) => a.status === 'accepted' || a.status === 'completed').length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                لا يوجد متطوعون مقبولون أو معتمدو ساعات حالياً. عند قبول الطلبات أو اعتماد الساعات ستظهر أسماؤهم وإنجازاتهم هنا.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {applications
                  .filter((a) => a.status === 'accepted' || a.status === 'completed')
                  .map((vol) => {
                    const cert = vol.status === 'completed' || vol.certificate_issued ? resolveCertificateForApp(vol) : null;
                    return (
                      <div key={vol.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-2">
                        <div className="flex items-center justify-between">
                          <strong className="text-xs text-slate-900">{vol.volunteer_name}</strong>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              vol.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {vol.status === 'completed' ? 'منجز ومعتمد' : 'نشط ميدانياً'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">{vol.opportunity_title}</p>
                        <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200">
                          <span className="font-mono text-slate-700">{vol.logged_hours || 0} ساعة</span>
                          <span className="font-mono font-bold text-blue-700">{vol.earned_points || 0} نقطة</span>
                        </div>
                        {cert && (
                          <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono text-slate-500" dir="ltr">
                              {cert.certificate_code}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPreviewCertificate(cert)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition cursor-pointer"
                            >
                              <Award className="w-3 h-3" />
                              <span>عرض الشهادة</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-500 block text-[11px]">ملفات المتطوعين التراكمية</span>
                <strong className="text-base font-black text-slate-900 font-mono">{volProfiles.length}</strong>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-500 block text-[11px]">سجلات الساعات الموثقة</span>
                <strong className="text-base font-black text-slate-900 font-mono">{volHours.length}</strong>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-500 block text-[11px]">سجلات النقاط المرصودة</span>
                <strong className="text-base font-black text-blue-700 font-mono">{volPoints.length}</strong>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-500 block text-[11px]">الشهادات المسجلة سحابياً</span>
                <strong className="text-base font-black text-emerald-700 font-mono">{volCertificates.length}</strong>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900">
                  سجل الملفات التراكمية الموحّدة للمتطوعين
                </h4>
                <span className="text-[11px] font-bold text-slate-500">
                  إجمالي الساعات التراكمية:{' '}
                  <span className="font-mono text-slate-900">
                    {volProfiles.reduce((sum, p) => sum + (Number(p?.accumulated_hours) || 0), 0)}
                  </span>{' '}
                  ساعة • إجمالي النقاط:{' '}
                  <span className="font-mono text-blue-700">
                    {volProfiles.reduce((sum, p) => sum + (Number(p?.accumulated_points) || 0), 0)}
                  </span>
                </span>
              </div>

              {volProfiles.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4 bg-slate-50 rounded-xl border border-slate-100">
                  لا توجد ملفات متطوعين تراكمية مسجلة حالياً؛ يتم إنشاؤها وتحديثها تلقائياً عند اعتماد الطلبات ورصد الساعات والنقاط.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-bold">المتطوع</th>
                        <th className="py-2.5 px-3 font-bold">التواصل والمدينة</th>
                        <th className="py-2.5 px-3 font-bold">التخصص والمهارات</th>
                        <th className="py-2.5 px-3 font-bold">الساعات التراكمية</th>
                        <th className="py-2.5 px-3 font-bold">النقاط التراكمية</th>
                        <th className="py-2.5 px-3 font-bold">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {volProfiles.map((prof) => {
                        const statusLabel =
                          prof.status === 'suspended'
                            ? 'موقوف'
                            : prof.status === 'inactive'
                              ? 'غير نشط'
                              : 'نشط';
                        const statusClass =
                          prof.status === 'suspended'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : prof.status === 'inactive'
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                        const skillsList = Array.isArray(prof.skills) ? prof.skills : [];
                        return (
                          <tr key={prof.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-bold text-slate-900">
                              <div>{prof.name || 'متطوع'}</div>
                              {prof.national_id && (
                                <div className="text-[10px] font-mono font-normal text-slate-500">
                                  هوية: {prof.national_id}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              <div className="font-mono text-[11px]">{prof.phone || '—'}</div>
                              {prof.email && (
                                <div className="text-[10px] text-slate-500">{prof.email}</div>
                              )}
                              {prof.city && (
                                <div className="text-[10px] text-slate-500">{prof.city}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              <div>{prof.specialization || 'تطوع عام'}</div>
                              {skillsList.length > 0 && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {skillsList.slice(0, 3).join(' • ')}
                                  {skillsList.length > 3 ? ` (+${skillsList.length - 3})` : ''}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                              {Number(prof.accumulated_hours) || 0} ساعة
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-blue-700">
                              {Number(prof.accumulated_points) || 0} نقطة
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusClass}`}>
                                {statusLabel}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-3.5 bg-blue-50/50 rounded-xl border border-blue-100 text-[11px] text-slate-600">
              ملاحظة تقنية: غرف المحادثة النصية الفورية غير مفعّلة في مخطط قاعدة البيانات الحالي؛ يعرض هذا القسم قوائم المتطوعين الفعليين وساعاتهم ونقاطهم وشهاداتهم من الجداول المعتمدة.
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Opportunity */}
      {showOppModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-3 sm:p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {editingOpp ? 'تعديل بيانات الفرصة التطوعية' : 'طرح فرصة تطوعية جديدة'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  أدخل جميع البيانات والتفاصيل بوضوح؛ لا تُفرض أرقام افتراضية مخفية عند إنشاء فرصة جديدة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowOppModal(false);
                  setEditingOpp(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOpp} className="space-y-5">
              {oppFormError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{oppFormError}</span>
                </div>
              )}

              {/* القسم 1: البيانات الأساسية */}
              <div className="space-y-3 p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                <h4 className="text-xs font-black text-[#071433]">1. البيانات الأساسية</h4>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الفرصة *</label>
                  <input
                    type="text"
                    required
                    value={oppTitle}
                    onChange={(e) => setOppTitle(e.target.value)}
                    placeholder="مثال: مبادرة دعم وتوزيع الحقائب التعليمية"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">وصف المهام والأهداف</label>
                  <textarea
                    rows={3}
                    value={oppDesc}
                    onChange={(e) => setOppDesc(e.target.value)}
                    placeholder="اكتب وصفاً واضحاً ومختصراً لطبيعة المهام المطلوبة..."
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white resize-y"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">نوع الحدث *</label>
                    <select
                      value={oppEventType}
                      onChange={(e) => setOppEventType(e.target.value as OpportunityEventType)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                    >
                      <option value="opportunity">فرصة (تطوعية / ميدانية / برنامج)</option>
                      <option value="training">تدريب (ورشة / تأهيل / منحة تدريبية)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">نوع الفرصة *</label>
                    <select
                      value={oppType}
                      onChange={(e) => setOppType(e.target.value as OpportunityType)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                    >
                      {managedOppTypes
                        .filter((item) => item.is_visible !== false || item.id === oppType)
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* القسم 2: الجهة المنظمة */}
              <div className="space-y-3 p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                <h4 className="text-xs font-black text-[#071433]">2. الجهة المنظمة</h4>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    المؤسسة / الفريق / الجهة المنظمة
                  </label>
                  <input
                    type="text"
                    value={oppOrganizer}
                    onChange={(e) => setOppOrganizer(e.target.value)}
                    placeholder="مثال: مؤسسة الاجتماعية للتنمية / فريق العطاء الشبابي"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>

              {/* القسم 3: المتطلبات والعدد المستهدف */}
              <div className="space-y-3 p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                <h4 className="text-xs font-black text-[#071433]">3. المتطلبات والعدد المستهدف</h4>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">الجنس المطلوب</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['both', 'male', 'female'] as RequiredGender[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setOppGender(g)}
                        className={`min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          oppGender === g
                            ? 'bg-[#0956e8] text-white border-[#0956e8]'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400'
                        }`}
                      >
                        {REQUIRED_GENDER_LABELS[g]}
                      </button>
                    ))}
                  </div>
                </div>

                {oppGender === 'male' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      العدد المطلوب من الذكور *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={maleCountStr}
                      onChange={(e) => setMaleCountStr(e.target.value)}
                      placeholder="أدخل العدد المطلوب"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                )}

                {oppGender === 'female' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      العدد المطلوب من الإناث *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={femaleCountStr}
                      onChange={(e) => setFemaleCountStr(e.target.value)}
                      placeholder="أدخل العدد المطلوب"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                )}

                {oppGender === 'both' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">العدد المطلوب من الذكور</label>
                      <input
                        type="number"
                        min="0"
                        value={maleCountStr}
                        onChange={(e) => {
                          const v = e.target.value;
                          setMaleCountStr(v);
                          const m = parseOptionalInt(v);
                          const f = parseOptionalInt(femaleCountStr);
                          if (m !== null && f !== null) {
                            setRequiredTotalStr(String(m + f));
                          }
                        }}
                        placeholder="أدخل العدد المطلوب للذكور"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">العدد المطلوب من الإناث</label>
                      <input
                        type="number"
                        min="0"
                        value={femaleCountStr}
                        onChange={(e) => {
                          const v = e.target.value;
                          setFemaleCountStr(v);
                          const f = parseOptionalInt(v);
                          const m = parseOptionalInt(maleCountStr);
                          if (m !== null && f !== null) {
                            setRequiredTotalStr(String(m + f));
                          }
                        }}
                        placeholder="أدخل العدد المطلوب للإناث"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">العدد الإجمالي المطلوب *</label>
                      <input
                        type="number"
                        min="1"
                        value={requiredTotalStr}
                        onChange={(e) => setRequiredTotalStr(e.target.value)}
                        placeholder="أدخل العدد المطلوب"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono font-bold"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الجنسية المطلوبة</label>
                    <select
                      value={
                        oppNationalityReq === 'custom' && oppCustomNationality.trim()
                          ? `custom:${oppCustomNationality.trim()}`
                          : oppNationalityReq === 'yemeni'
                            ? 'yemeni'
                            : 'any'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'any') {
                          setOppNationalityReq('any');
                          setOppCustomNationality('');
                        } else if (val === 'yemeni') {
                          setOppNationalityReq('yemeni');
                          setOppCustomNationality('');
                        } else if (val.startsWith('custom:')) {
                          setOppNationalityReq('custom');
                          setOppCustomNationality(val.slice('custom:'.length));
                        }
                      }}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                    >
                      <option value="any">{NATIONALITY_REQUIREMENT_LABELS.any}</option>
                      <option value="yemeni">{NATIONALITY_REQUIREMENT_LABELS.yemeni}</option>
                      {Array.from(
                        new Set([
                          ...customNationalitiesList,
                          ...(oppNationalityReq === 'custom' && oppCustomNationality.trim()
                            ? [oppCustomNationality.trim()]
                            : []),
                        ])
                      ).map((nat) => (
                        <option key={nat} value={`custom:${nat}`}>
                          {nat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      تخصيص جنسية أخرى يدوياً (اختياري)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <div className="relative flex-1 min-w-0">
                        <Globe2 className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={manualNationalityInput}
                          onChange={(e) => setManualNationalityInput(e.target.value)}
                          placeholder="أدخل الجنسية لإضافتها وتطبيقها"
                          className="w-full pr-8 pl-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const clean = manualNationalityInput.trim();
                          if (!clean) return;
                          setOppNationalityReq('custom');
                          setOppCustomNationality(clean);
                          setManualNationalityInput('');
                          const existingNats = showcaseConfig.custom_nationalities || [];
                          if (!existingNats.some((n) => n.toLowerCase() === clean.toLowerCase())) {
                            const res = await dbPhase2.saveVolunteerShowcaseConfigAsync({
                              ...showcaseConfig,
                              custom_nationalities: [...existingNats, clean],
                              config_version: VOLUNTEER_SHOWCASE_CONFIG_VERSION,
                            });
                            setShowcaseConfig(res.config);
                          }
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition cursor-pointer shrink-0"
                      >
                        تطبيق
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* القسم 4: التفاصيل والموقع والتواريخ */}
              <div className="space-y-3 p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                <h4 className="text-xs font-black text-[#071433]">4. التفاصيل والموقع والتواريخ</h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الموقع الجغرافي</label>
                    <input
                      type="text"
                      value={oppLocation}
                      onChange={(e) => setOppLocation(e.target.value)}
                      placeholder="مثال: صنعاء - الميدان الاجتماعي"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الساعات المعتمدة</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={hoursAllocatedStr}
                      onChange={(e) => setHoursAllocatedStr(e.target.value)}
                      placeholder="أدخل عدد الساعات المعتمدة"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">نقاط العطاء</label>
                    <input
                      type="number"
                      min="0"
                      value={pointsRewardStr}
                      onChange={(e) => setPointsRewardStr(e.target.value)}
                      placeholder="أدخل نقاط العطاء"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ البدء</label>
                    <input
                      type="date"
                      dir="ltr"
                      value={oppStartDate}
                      onChange={(e) => setOppStartDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ انتهاء التقديم</label>
                    <input
                      type="date"
                      dir="ltr"
                      value={oppEndDate}
                      onChange={(e) => setOppEndDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الشروط والمواصفات</label>
                  <textarea
                    rows={3}
                    value={oppConditions}
                    onChange={(e) => setOppConditions(e.target.value)}
                    placeholder="أدخل الشروط والمواصفات المطلوبة (مثل العمر، الخبرة، التفرغ، المهارات)..."
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white resize-y"
                  />
                </div>
              </div>

              {/* القسم 5: صورة الفرصة */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                <ImageUploadField
                  label="5. صورة الفرصة (تُرفع مباشرة إلى التخزين السحابي)"
                  value={oppImageUrl}
                  onChange={setOppImageUrl}
                  strictCloudUpload={true}
                  allowCameraCapture={true}
                  helperText="يُقبل الرفع من الاستوديو أو الملفات بصيغ JPG, PNG, WebP (حد أقصى 5MB) ولا يُحفظ أي رابط محلي مؤقت."
                />
              </div>

              {/* القسم 6: خيارات العرض والتسجيل */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>6. خيارات العرض والتسجيل</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOppIsOpen((v) => !v)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    oppIsOpen
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {oppIsOpen ? 'ظاهرة ومتاحة للتسجيل' : 'مخفية / مغلقة'}
                </button>
              </div>

              <div className="mt-4 flex justify-end gap-2 border-t pt-4">
                <button
                  type="submit"
                  disabled={isSavingOpp}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {isSavingOpp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingOpp ? 'حفظ التعديلات' : 'نشر الفرصة'}</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingOpp}
                  onClick={() => {
                    setShowOppModal(false);
                    setEditingOpp(null);
                  }}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Volunteer Certificate Texts & Official Signature */}
      {showCertSettingsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/70 p-3 sm:p-5 overflow-y-auto"
          onClick={() => setShowCertSettingsModal(false)}
        >
          <div
            className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 sm:px-6 py-4 bg-gradient-to-l from-[#0956e8] via-[#0742b5] to-[#05276b] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#e5b842]/40 flex items-center justify-center shrink-0">
                  <FileSignature className="w-5 h-5 text-[#e5b842]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black">
                    إعدادات وتصميم شهادة التطوع والتوقيع الرسمي
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    ارفع صورة التوقيع المعتمد وخصص جميع نصوص الشهادة بما ينعكس فوراً في المعاينة والطباعة والتحميل.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCertSettingsModal(false)}
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-right">
              {certSettingsMsg && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                    certSettingsMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {certSettingsMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{certSettingsMsg.text}</span>
                </div>
              )}

              {/* 1. التوقيع الرسمي وبيانات الموقّع */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black text-[#071433] flex items-center gap-1.5">
                    <FileSignature className="w-4 h-4 text-[#0956e8]" />
                    <span>1. صورة التوقيع الرسمي وبيانات الموقّع</span>
                  </h4>
                  <span className="text-[10px] text-slate-500">
                    يُفضّل PNG بخلفية شفافة لدقة مثالية على الشهادة
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-4">
                    <div className="h-28 rounded-2xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center p-3 overflow-hidden relative">
                      {certTemplateDraft.signature_image_url ? (
                        <img
                          src={certTemplateDraft.signature_image_url}
                          alt="معاينة التوقيع الرسمي"
                          className="max-h-22 max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] font-bold text-slate-400 text-center">
                          لم يتم رفع صورة توقيع بعد
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="md:col-span-8 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] transition cursor-pointer shadow-xs">
                        {uploadingCertSig ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-[#e5b842]" />
                        )}
                        <span>
                          {uploadingCertSig
                            ? 'جاري رفع التوقيع...'
                            : certTemplateDraft.signature_image_url
                              ? 'استبدال صورة التوقيع'
                              : 'رفع صورة التوقيع (PNG/SVG)'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/svg+xml,image/webp,image/jpeg"
                          disabled={uploadingCertSig}
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 5 * 1024 * 1024) {
                              setCertSettingsMsg({
                                type: 'error',
                                text: 'حجم صورة التوقيع يجب ألا يتجاوز 5 ميجابايت.',
                              });
                              return;
                            }
                            setUploadingCertSig(true);
                            setCertSettingsMsg(null);
                            setCertSigProgress(null);
                            try {
                              const up = await dbPhase2.uploadMediaFile(file, {
                                skipWebpConversion: true,
                                preservePngTransparency: true,
                                onProgress: (info) => setCertSigProgress(info),
                              });
                              if (up.success && up.url) {
                                setCertTemplateDraft((prev) => ({
                                  ...prev,
                                  signature_image_url: up.url,
                                }));
                                if (!/^data:/i.test(up.url)) setCertSigUrlInput(up.url);
                                setCertSettingsMsg({
                                  type: 'success',
                                  text: 'تم رفع صورة التوقيع بنجاح — اضغط «حفظ إعدادات الشهادة» لاعتمادها سحابياً.',
                                });
                              } else {
                                setCertSettingsMsg({
                                  type: 'error',
                                  text: up.message || 'تعذر رفع صورة التوقيع.',
                                });
                              }
                            } finally {
                              setUploadingCertSig(false);
                              e.target.value = '';
                              window.setTimeout(() => setCertSigProgress(null), 1600);
                            }
                          }}
                        />
                      </label>

                      {certTemplateDraft.signature_image_url && (
                        <button
                          type="button"
                          onClick={() => {
                            setCertTemplateDraft((prev) => ({ ...prev, signature_image_url: '' }));
                            setCertSigUrlInput('');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف التوقيع</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="url"
                          dir="ltr"
                          value={certSigUrlInput}
                          onChange={(e) => setCertSigUrlInput(e.target.value)}
                          placeholder="أو الصق رابطاً مباشراً لصورة التوقيع (https://...)"
                          className="w-full pr-8 pl-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono focus:outline-none focus:border-blue-600"
                        />
                        <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!certSigUrlInput.trim()) return;
                          setCertTemplateDraft((prev) => ({
                            ...prev,
                            signature_image_url: certSigUrlInput.trim(),
                          }));
                        }}
                        className="px-3 py-2 text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 rounded-xl cursor-pointer shrink-0"
                      >
                        تطبيق الرابط
                      </button>
                    </div>
                    <MediaUploadProgressBar progress={certSigProgress} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      اسم الموقّع المعتمد
                    </label>
                    <input
                      type="text"
                      value={certTemplateDraft.signer_name}
                      onChange={(e) =>
                        setCertTemplateDraft((prev) => ({ ...prev, signer_name: e.target.value }))
                      }
                      placeholder="مثال: أ. محمد عبد الله الشامي"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      المسمى الوظيفي / الصفة الرسمية
                    </label>
                    <input
                      type="text"
                      value={certTemplateDraft.signer_title}
                      onChange={(e) =>
                        setCertTemplateDraft((prev) => ({ ...prev, signer_title: e.target.value }))
                      }
                      placeholder="مثال: مدير إدارة التطوع والعمل المجتمعي"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* 2. نصوص الشهادة الكاملة */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black text-[#071433]">
                    2. نصوص ومحتوى الشهادة الكامل
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setCertTemplateDraft((prev) => ({
                        ...DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE,
                        signature_image_url: prev.signature_image_url,
                        signer_name: prev.signer_name,
                        signer_title: prev.signer_title,
                      }));
                      setCertSettingsMsg({
                        type: 'success',
                        text: 'تمت استعادة النصوص الافتراضية في النموذج — اضغط «حفظ الإعدادات» لتثبيتها.',
                      });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>استعادة النصوص الافتراضية</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      اسم الجهة في الترويسة (اختياري)
                    </label>
                    <input
                      type="text"
                      value={certTemplateDraft.header_subtitle}
                      onChange={(e) =>
                        setCertTemplateDraft((prev) => ({ ...prev, header_subtitle: e.target.value }))
                      }
                      placeholder="الافتراضي: اسم المنصة"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      العنوان الرئيسي للشهادة
                    </label>
                    <input
                      type="text"
                      value={certTemplateDraft.certificate_title}
                      onChange={(e) =>
                        setCertTemplateDraft((prev) => ({ ...prev, certificate_title: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      شارة الاعتماد العليا
                    </label>
                    <input
                      type="text"
                      value={certTemplateDraft.badge_label}
                      onChange={(e) =>
                        setCertTemplateDraft((prev) => ({ ...prev, badge_label: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نص التمهيد قبل اسم المتطوع
                  </label>
                  <input
                    type="text"
                    value={certTemplateDraft.intro_text}
                    onChange={(e) =>
                      setCertTemplateDraft((prev) => ({ ...prev, intro_text: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نص الإتمام قبل عنوان الفرصة
                  </label>
                  <input
                    type="text"
                    value={certTemplateDraft.completion_text}
                    onChange={(e) =>
                      setCertTemplateDraft((prev) => ({ ...prev, completion_text: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ملاحظة التوثيق في التذييل
                    </label>
                    <input
                      type="text"
                      value={certTemplateDraft.footer_note}
                      onChange={(e) =>
                        setCertTemplateDraft((prev) => ({ ...prev, footer_note: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      اسم الإدارة / الجهة الختامية
                    </label>
                    <input
                      type="text"
                      value={certTemplateDraft.closing_title}
                      onChange={(e) =>
                        setCertTemplateDraft((prev) => ({ ...prev, closing_title: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* 3. معاينة حية مصغرة للتصميم النهائي */}
              <div className="p-4 rounded-2xl border-2 border-[#0956e8]/30 bg-white space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-black text-[#0956e8]">معاينة حية للشهادة بالتوقيع والنصوص</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewCertificate({
                        id: 'sample-preview',
                        certificate_code: 'CERT-2026-SAMPLE',
                        volunteer_name: 'اسم المتطوع النموذجي',
                        opportunity_title: 'مبادرة العطاء المجتمعي',
                        total_hours: 12,
                        issue_date: new Date().toISOString().slice(0, 10),
                      });
                    }}
                    className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    فتح المعاينة بالحجم الكامل
                  </button>
                </div>

                <div className="rounded-xl border-2 border-[#0956e8] p-4 space-y-3 text-center">
                  <div className="bg-gradient-to-l from-[#0956e8] to-[#05276b] text-white rounded-lg px-4 py-2.5 flex items-center justify-between text-right">
                    <div>
                      <span className="text-[10px] text-[#e5b842] font-bold block">
                        {certTemplateDraft.header_subtitle || 'منصة الاجتماعية'}
                      </span>
                      <strong className="text-xs font-black">{certTemplateDraft.certificate_title}</strong>
                    </div>
                    <span className="text-[10px] font-bold text-[#e5b842]">{certTemplateDraft.badge_label}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-bold">{certTemplateDraft.intro_text}</p>
                  <p className="text-base font-black text-[#071433]">أ. متطوع نموذجي</p>
                  <p className="text-[11px] text-slate-600">{certTemplateDraft.completion_text}</p>
                  <p className="text-xs font-black text-[#0956e8]">«مبادرة دعم وتمكين المجتمع»</p>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                    <div className="text-right">
                      <span className="block">{certTemplateDraft.footer_note}</span>
                      <strong className="text-[#071433]">{certTemplateDraft.closing_title}</strong>
                    </div>
                    <div className="text-center min-w-[120px]">
                      {certTemplateDraft.signature_image_url ? (
                        <img
                          src={certTemplateDraft.signature_image_url}
                          alt="التوقيع"
                          className="h-9 mx-auto object-contain"
                        />
                      ) : (
                        <div className="h-6 border-b border-dashed border-slate-300 w-24 mx-auto" />
                      )}
                      {certTemplateDraft.signer_name && (
                        <strong className="block text-[#071433]">{certTemplateDraft.signer_name}</strong>
                      )}
                      {certTemplateDraft.signer_title && (
                        <span className="block text-slate-500">{certTemplateDraft.signer_title}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCertSettingsModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={savingCertTemplate}
                onClick={async () => {
                  setSavingCertTemplate(true);
                  setCertSettingsMsg(null);
                  try {
                    const resolved = resolveVolunteerCertificateTemplate(certTemplateDraft);
                    const res = await dbPhase2.saveVolunteerCertificateTemplateAsync(resolved);
                    setCertTemplateDraft(res.template);
                    if (res.syncedToCloud) {
                      setCertSettingsMsg({
                        type: 'success',
                        text: 'تم حفظ تصميم الشهادة والتوقيع المعتمد ومزامنته مع السحابة بنجاح.',
                      });
                    } else {
                      setCertSettingsMsg({
                        type: 'error',
                        text: res.error || 'تم الحفظ محلياً، وتعذرت المزامنة السحابية الفورية.',
                      });
                    }
                  } finally {
                    setSavingCertTemplate(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-black text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                {savingCertTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 text-[#e5b842]" />}
                <span>{savingCertTemplate ? 'جاري الحفظ...' : 'حفظ إعدادات الشهادة والتوقيع'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <VolunteerCertificateModal
        certificate={previewCertificate}
        templateOverride={previewCertificate?.id === 'sample-preview' ? certTemplateDraft : undefined}
        onClose={() => setPreviewCertificate(null)}
      />
    </div>
  );
};
