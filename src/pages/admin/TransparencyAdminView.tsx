/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة الشفافية وإدارة التقارير - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  ShieldCheck,
  FileSpreadsheet,
  Download,
  Printer,
  Trash2,
  Edit2,
  Upload,
  Loader2,
  Search,
  ExternalLink,
  X,
  HeartHandshake,
  CheckCircle2,
  Eye,
  EyeOff,
  Award,
  MapPin,
  Users,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { saasService } from '../../services/saas';
import { TransparencyItem, SystemReport, ImpactStoryReport, Project, Initiative } from '../../types/phase2';
import { ImpactMakerItem } from '../../types/phase3';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { sanitizeSafeFileUrl, triggerSafeFileDownload } from '../../utils/safeUrl';

export const TransparencyAdminView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'transparency' | 'reports' | 'impact_stories'>('transparency');
  const [transparencyItems, setTransparencyItems] = useState<TransparencyItem[]>(() => dbPhase2.getTransparencyItems());
  const [financialReports, setFinancialReports] = useState<any[]>(() => dbPhase2.getFinancialReports());
  const [impactReports, setImpactReports] = useState<ImpactStoryReport[]>(() => dbPhase2.getImpactReports());
  const [impactMakers, setImpactMakers] = useState<ImpactMakerItem[]>(() => saasService.getImpactMakers());
  const [projects, setProjects] = useState<Project[]>(() => dbPhase2.getProjects());
  const [initiatives, setInitiatives] = useState<Initiative[]>(() => dbPhase2.getInitiatives());
  const [storyFilter, setStoryFilter] = useState<'all' | 'published' | 'pending'>('all');
  const [showStoryModal, setShowStoryModal] = useState(false);
  const [editingStory, setEditingStory] = useState<ImpactStoryReport | null>(null);
  const [storyType, setStoryType] = useState<'story' | 'report'>('story');
  const [impactTitle, setImpactTitle] = useState('');
  const [storyBeneficiaryName, setStoryBeneficiaryName] = useState('');
  const [storyLocation, setStoryLocation] = useState('');
  const [storyImageUrl, setStoryImageUrl] = useState('');
  const [storyImpactMakerId, setStoryImpactMakerId] = useState('');
  const [storyProjectId, setStoryProjectId] = useState('');
  const [storyInitiativeId, setStoryInitiativeId] = useState('');
  const [impactBeneficiaries, setImpactBeneficiaries] = useState(0);
  const [impactCost, setImpactCost] = useState(0);
  const [storySatisfactionRate, setStorySatisfactionRate] = useState<string>('');
  const [impactSummary, setImpactSummary] = useState('');
  const [storyText, setStoryText] = useState('');
  const [storyVerified, setStoryVerified] = useState(false);
  const [storyConsentApproved, setStoryConsentApproved] = useState(false);
  const [storyPublished, setStoryPublished] = useState(false);
  const [storyVerifiedBy, setStoryVerifiedBy] = useState('لجنة التوثيق والحوكمة');
  const [uploadingStoryImage, setUploadingStoryImage] = useState(false);
  const [isSavingStory, setIsSavingStory] = useState(false);
  const [reports, setReports] = useState<SystemReport[]>(() => dbPhase2.getSystemReports());
  const [liveCounters, setLiveCounters] = useState(() => dbPhase2.getPlatformLiveCounters());
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [uploadingFinFile, setUploadingFinFile] = useState(false);
  const [uploadingItemFile, setUploadingItemFile] = useState(false);
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [isSavingFin, setIsSavingFin] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterYear, setFilterYear] = useState<string>('all');

  // Transparency Item modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<TransparencyItem | null>(null);
  const [itemTitle, setItemTitle] = useState('');
  const [itemType, setItemType] = useState<TransparencyItem['type']>('financial_report');
  const [itemYear, setItemYear] = useState(new Date().getFullYear());
  const [itemPeriod, setItemPeriod] = useState('الربع السنوي المعتمد');
  const [itemSummary, setItemSummary] = useState('');
  const [itemFileUrl, setItemFileUrl] = useState('');
  const [itemVerifiedBy, setItemVerifiedBy] = useState('لجنة التدقيق والحوكمة');
  const [itemIsPublic, setItemIsPublic] = useState(true);
  const [itemFormError, setItemFormError] = useState<string | null>(null);

  // Financial report modal (bound to financial_reports SQL table)
  const [showFinModal, setShowFinModal] = useState(false);
  const [editingFin, setEditingFin] = useState<any | null>(null);
  const [finYear, setFinYear] = useState(new Date().getFullYear());
  const [finQuarter, setFinQuarter] = useState('سنوي');
  const [finRevenues, setFinRevenues] = useState(0);
  const [finExpenses, setFinExpenses] = useState(0);
  const [finProgramExpenses, setFinProgramExpenses] = useState(0);
  const [finAdminExpenses, setFinAdminExpenses] = useState(0);
  const [finAuditor, setFinAuditor] = useState('');
  const [finOpinion, setFinOpinion] = useState('');
  const [finFileUrl, setFinFileUrl] = useState('');
  const [finApproved, setFinApproved] = useState(true);

  // Report generator form
  const [reportCategory, setReportCategory] = useState<SystemReport['category']>('donations');
  const [reportFreq, setReportFreq] = useState<SystemReport['frequency']>('monthly');

  const canManage =
    authService.hasRole('super_admin') ||
    authService.hasRole('accountant') ||
    authService.hasRole('platform_manager');

  useEffect(() => {
    dbPhase2
      .syncAllFromSupabase()
      .then(async () => {
        setTransparencyItems(dbPhase2.getTransparencyItems());
        setReports(dbPhase2.getSystemReports());
        setImpactReports(dbPhase2.getImpactReports());
        setImpactMakers(saasService.getImpactMakers());
        setProjects(dbPhase2.getProjects());
        setInitiatives(dbPhase2.getInitiatives());
        setLiveCounters(dbPhase2.getPlatformLiveCounters());
        const finRows = await dbPhase2.fetchFinancialReportsAsync();
        setFinancialReports(finRows);
      })
      .catch(() => {});
  }, []);

  const openAddStoryModal = () => {
    setEditingStory(null);
    setStoryType('story');
    setImpactTitle('');
    setStoryBeneficiaryName('');
    setStoryLocation('');
    setStoryImageUrl('');
    setStoryImpactMakerId('');
    setStoryProjectId('');
    setStoryInitiativeId('');
    setImpactBeneficiaries(0);
    setImpactCost(0);
    setStorySatisfactionRate('');
    setImpactSummary('');
    setStoryText('');
    setStoryVerified(false);
    setStoryConsentApproved(false);
    setStoryPublished(false);
    setStoryVerifiedBy('لجنة التوثيق والحوكمة');
    setShowStoryModal(true);
  };

  const openEditStoryModal = (story: ImpactStoryReport) => {
    setEditingStory(story);
    setStoryType(story.story_type === 'report' ? 'report' : 'story');
    setImpactTitle(story.title || '');
    setStoryBeneficiaryName(story.beneficiary_name || '');
    setStoryLocation(story.location || '');
    setStoryImageUrl(story.image_url || '');
    setStoryImpactMakerId(story.impact_maker_id || '');
    setStoryProjectId(story.project_id || '');
    setStoryInitiativeId(story.initiative_id || '');
    setImpactBeneficiaries(Number(story.beneficiaries_count || 0));
    setImpactCost(Number(story.actual_cost || 0));
    setStorySatisfactionRate(
      story.satisfaction_rate !== null && story.satisfaction_rate !== undefined
        ? String(story.satisfaction_rate)
        : ''
    );
    setImpactSummary(story.summary || '');
    setStoryText(story.story_text || '');
    setStoryVerified(Boolean(story.is_verified));
    setStoryConsentApproved(Boolean(story.consent_approved));
    setStoryPublished(Boolean(story.is_published));
    setStoryVerifiedBy(story.verified_by || 'لجنة التوثيق والحوكمة');
    setShowStoryModal(true);
  };

  const handleUploadStoryImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStoryImage(true);
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setStoryImageUrl(res.url);
        setNotice({ text: 'تم رفع صورة قصة الأثر بنجاح.' });
      } else {
        setNotice({ text: res.message || 'تعذر رفع الصورة، يمكنك إدخال رابط https صالح.', isError: true });
      }
    } catch {
      setNotice({ text: 'حدث خطأ أثناء رفع الصورة.', isError: true });
    } finally {
      setUploadingStoryImage(false);
      e.target.value = '';
    }
  };

  const handleSaveImpactReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impactTitle.trim() || isSavingStory) return;
    if (storyPublished && (!storyVerified || !storyConsentApproved)) {
      setNotice({
        text: 'لا يمكن نشر قصة الأثر للعامة قبل إتمام التوثيق الميداني واعتماد تصريح الموافقة على النشر.',
        isError: true,
      });
      return;
    }
    setIsSavingStory(true);
    try {
      const parsedSat = storySatisfactionRate.trim() !== '' ? Math.min(100, Math.max(0, Number(storySatisfactionRate))) : null;
      const res = await dbPhase2.saveImpactReportAsync({
        id: editingStory?.id,
        story_type: storyType,
        title: impactTitle.trim(),
        beneficiary_name: storyBeneficiaryName.trim(),
        location: storyLocation.trim(),
        image_url: storyImageUrl.trim() ? sanitizeSafeFileUrl(storyImageUrl.trim()) || storyImageUrl.trim() : '',
        impact_maker_id: storyImpactMakerId || null,
        project_id: storyProjectId || null,
        initiative_id: storyInitiativeId || null,
        beneficiaries_count: impactBeneficiaries,
        actual_cost: impactCost,
        satisfaction_rate: parsedSat !== null && !Number.isNaN(parsedSat) ? parsedSat : null,
        summary: impactSummary.trim(),
        story_text: storyText.trim(),
        is_verified: storyVerified,
        consent_approved: storyConsentApproved,
        is_published: Boolean(storyPublished && storyVerified && storyConsentApproved),
        verified_by: storyVerifiedBy.trim() || 'لجنة التوثيق والحوكمة',
      });
      setImpactReports(dbPhase2.getImpactReports());
      setShowStoryModal(false);
      setEditingStory(null);
      setImpactTitle('');
      setImpactBeneficiaries(0);
      setImpactCost(0);
      setImpactSummary('');
      setStoryText('');
      setNotice({
        text: res.syncedToCloud
          ? 'تم حفظ قصة وتقرير الأثر واعتماد بيانات الحوكمة بنجاح.'
          : 'تم حفظ قصة الأثر محلياً بانتظار المزامنة.',
        isError: !res.syncedToCloud,
      });
    } finally {
      setIsSavingStory(false);
    }
  };

  const handleToggleStoryStage = async (
    story: ImpactStoryReport,
    field: 'is_verified' | 'consent_approved' | 'is_published'
  ) => {
    const nextVerified = field === 'is_verified' ? !story.is_verified : Boolean(story.is_verified);
    const nextConsent = field === 'consent_approved' ? !story.consent_approved : Boolean(story.consent_approved);
    let nextPublished = field === 'is_published' ? !story.is_published : Boolean(story.is_published);

    if (field === 'is_published' && nextPublished && (!nextVerified || !nextConsent)) {
      setNotice({
        text: 'شرط إلزامي: يجب اعتماد «التوثيق الميداني» و«موافقة النشر» أولاً قبل نشر القصة للعامة.',
        isError: true,
      });
      return;
    }

    if (!nextVerified || !nextConsent) {
      nextPublished = false;
    }

    const res = await dbPhase2.saveImpactReportAsync({
      ...story,
      is_verified: nextVerified,
      consent_approved: nextConsent,
      is_published: nextPublished,
      verified_at: nextVerified ? story.verified_at || new Date().toISOString() : null,
      published_at: nextPublished ? story.published_at || new Date().toISOString() : null,
    });
    setImpactReports(dbPhase2.getImpactReports());
    setNotice({
      text: res.syncedToCloud
        ? 'تم تحديث حالة المراجعة والنشر بنجاح.'
        : 'تم تحديث الحالة محلياً بانتظار المزامنة.',
      isError: !res.syncedToCloud,
    });
  };

  const handleDeleteImpactReport = async (id: string) => {
    await dbPhase2.deleteImpactReportAsync(id);
    setImpactReports(dbPhase2.getImpactReports());
    setNotice({ text: 'تم حذف قصة/تقرير الأثر من السجل.' });
  };

  const filteredImpactStories = useMemo(() => {
    return impactReports.filter((s) => {
      const published = Boolean(s.is_verified && s.consent_approved && s.is_published);
      if (storyFilter === 'published') return published;
      if (storyFilter === 'pending') return !published;
      return true;
    });
  }, [impactReports, storyFilter]);

  const typeLabels: Record<TransparencyItem['type'], string> = {
    financial_report: 'تقرير مالي معتمد',
    budget: 'الميزانية السنوية التقديرية',
    external_audit: 'تقرير المراجعة المحاسبية الخارجية',
    project_report: 'تقرير إنجاز المشاريع',
    impact_report: 'تقرير قياس الأثر التنموي',
    policy: 'سياسة الحوكمة والنزاهة',
    procedure: 'دليل الإجراءات المالية والإدارية',
  };

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    transparencyItems.forEach((it) => {
      if (it.year) years.add(Number(it.year));
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [transparencyItems]);

  const filteredTransparencyItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transparencyItems.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (filterYear !== 'all' && String(item.year) !== filterYear) return false;
      if (q) {
        return (
          (item.title || '').toLowerCase().includes(q) ||
          (item.summary || '').toLowerCase().includes(q) ||
          (item.verified_by || '').toLowerCase().includes(q) ||
          (item.period || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transparencyItems, filterType, filterYear, searchQuery]);

  const openAddItemModal = () => {
    setEditingItem(null);
    setItemTitle('');
    setItemType('financial_report');
    setItemYear(new Date().getFullYear());
    setItemPeriod('الربع السنوي المعتمد');
    setItemSummary('');
    setItemFileUrl('');
    setItemVerifiedBy('لجنة التدقيق والحوكمة');
    setItemIsPublic(true);
    setItemFormError(null);
    setShowItemModal(true);
  };

  const openEditItemModal = (item: TransparencyItem) => {
    setEditingItem(item);
    setItemTitle(item.title || '');
    setItemType(item.type || 'financial_report');
    setItemYear(item.year || new Date().getFullYear());
    setItemPeriod(item.period || '');
    setItemSummary(item.summary || '');
    setItemFileUrl(item.file_url === '/logo-reform.svg' ? '' : item.file_url || '');
    setItemVerifiedBy(item.verified_by || 'لجنة التدقيق والحوكمة');
    setItemIsPublic(item.is_public !== false);
    setItemFormError(null);
    setShowItemModal(true);
  };

  const handleUploadItemFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setItemFormError(null);
    setUploadingItemFile(true);
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setItemFileUrl(res.url);
        setNotice({ text: res.message || 'تم رفع مرفق الشفافية بنجاح.' });
      } else {
        setItemFormError(res.message || 'تعذر رفع الملف، يمكنك إدخال رابط https صالح.');
      }
    } catch {
      setItemFormError('حدث خطأ أثناء رفع ملف الوثيقة.');
    } finally {
      setUploadingItemFile(false);
      e.target.value = '';
    }
  };

  const openAddFinModal = () => {
    setEditingFin(null);
    setFinYear(new Date().getFullYear());
    setFinQuarter('سنوي');
    setFinRevenues(0);
    setFinExpenses(0);
    setFinProgramExpenses(0);
    setFinAdminExpenses(0);
    setFinAuditor('');
    setFinOpinion('');
    setFinFileUrl('');
    setFinApproved(true);
    setShowFinModal(true);
  };

  const openEditFinModal = (rep: any) => {
    setEditingFin(rep);
    setFinYear(Number(rep.fiscal_year) || new Date().getFullYear());
    setFinQuarter(rep.quarter || 'سنوي');
    setFinRevenues(Number(rep.total_revenues) || 0);
    setFinExpenses(Number(rep.total_expenses) || 0);
    setFinProgramExpenses(Number(rep.program_expenses) || 0);
    setFinAdminExpenses(Number(rep.admin_expenses) || 0);
    setFinAuditor(rep.auditor_name || '');
    setFinOpinion(rep.audit_opinion || '');
    setFinFileUrl(rep.report_file_url || '');
    setFinApproved(rep.is_approved !== false);
    setShowFinModal(true);
  };

  const handleSaveFinancialReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingFin) return;
    setIsSavingFin(true);
    try {
      const safeFileUrl = finFileUrl.trim() ? sanitizeSafeFileUrl(finFileUrl.trim()) : '';
      if (finFileUrl.trim() && !safeFileUrl) {
        setNotice({ text: 'رابط ملف التقرير المالي غير صالح. يرجى استخدام رابط https أو ملف مرفوع.', isError: true });
        return;
      }
      const { syncedToCloud } = await dbPhase2.saveFinancialReportAsync({
        id: editingFin?.id,
        fiscal_year: Number(finYear),
        quarter: finQuarter,
        total_revenues: Number(finRevenues) || 0,
        total_expenses: Number(finExpenses) || 0,
        program_expenses: Number(finProgramExpenses) || 0,
        admin_expenses: Number(finAdminExpenses) || 0,
        auditor_name: finAuditor.trim() || null,
        audit_opinion: finOpinion.trim() || null,
        report_file_url: safeFileUrl || null,
        is_approved: finApproved,
      });
      setFinancialReports(dbPhase2.getFinancialReports());
      setShowFinModal(false);
      setEditingFin(null);
      setNotice(
        syncedToCloud
          ? { text: 'تم حفظ التقرير المالي السنوي/الربعي ومزامنته مع Supabase.' }
          : { text: 'تم حفظ التقرير المالي محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
      setTimeout(() => setNotice(null), 4000);
    } finally {
      setIsSavingFin(false);
    }
  };

  const handleUploadFinancialFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFinFile(true);
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setFinFileUrl(res.url);
        setNotice({ text: res.message || 'تم رفع ملف التقرير المالي بنجاح.' });
      } else {
        setNotice({ text: res.message || 'تعذر رفع الملف، يمكنك إدخال الرابط المباشر.', isError: true });
      }
    } finally {
      setUploadingFinFile(false);
      e.target.value = '';
    }
  };

  const handleDeleteFinancialReport = async (id: string) => {
    const { syncedToCloud } = await dbPhase2.deleteFinancialReportAsync(id);
    setFinancialReports(dbPhase2.getFinancialReports());
    setNotice(
      syncedToCloud
        ? { text: 'تم حذف التقرير المالي ومزامنة الحذف مع السحابة.' }
        : { text: 'تم حذف التقرير المالي محلياً، وتعذر الحذف السحابي الفوري.', isError: true }
    );
    setTimeout(() => setNotice(null), 4000);
  };

  const handleSaveTransparency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingItem) return;
    setItemFormError(null);

    if (!itemTitle.trim()) {
      setItemFormError('يرجى إدخال عنوان الوثيقة.');
      return;
    }

    const rawFile = itemFileUrl.trim();
    const safeUrl = rawFile ? sanitizeSafeFileUrl(rawFile) : '';
    if (rawFile && !safeUrl) {
      setItemFormError('رابط المرفق غير صالح. استخدم رابط https:// أو ارفع الملف مباشرة.');
      return;
    }

    setIsSavingItem(true);
    try {
      const { syncedToCloud } = await dbPhase2.saveTransparencyItemAsync({
        id: editingItem?.id,
        title: itemTitle.trim(),
        type: itemType,
        year: Number(itemYear) || new Date().getFullYear(),
        period: itemPeriod.trim() || 'سنوي',
        summary: itemSummary.trim(),
        file_url: safeUrl || '',
        verified_by: itemVerifiedBy.trim() || 'لجنة التدقيق والحوكمة',
        is_public: itemIsPublic,
      });

      setTransparencyItems(dbPhase2.getTransparencyItems());
      setShowItemModal(false);
      setEditingItem(null);
      setItemTitle('');
      setItemSummary('');
      setItemFileUrl('');
      setNotice(
        syncedToCloud
          ? { text: 'تم حفظ وثيقة الشفافية ومزامنتها في Supabase.' }
          : { text: 'تم حفظ وثيقة الشفافية محلياً فقط، وتعذرت المزامنة السحابية.', isError: true }
      );
      setTimeout(() => setNotice(null), 4000);
    } catch (err: any) {
      setItemFormError(err?.message || 'حدث خطأ أثناء حفظ وثيقة الشفافية.');
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleDeleteTransparency = async (id: string) => {
    const { syncedToCloud } = await dbPhase2.deleteTransparencyItemAsync(id);
    setTransparencyItems(dbPhase2.getTransparencyItems());
    setNotice(
      syncedToCloud
        ? { text: 'تم حذف وثيقة الشفافية من السجل والسحابة.' }
        : { text: 'تم حذف الوثيقة محلياً، وتعذر الحذف السحابي الفوري.', isError: true }
    );
    setTimeout(() => setNotice(null), 4000);
  };

  const handleGenerateReport = async () => {
    if (isGeneratingReport) return;
    setIsGeneratingReport(true);
    try {
      const { syncedToCloud } = await dbPhase2.generateReportAsync(reportCategory, reportFreq);
      setReports(dbPhase2.getSystemReports());
      setNotice(
        syncedToCloud
          ? { text: 'تم توليد التقرير المعتمد وحفظه في قاعدة البيانات.' }
          : { text: 'تم توليد التقرير وحفظه محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
      setTimeout(() => setNotice(null), 4000);
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleDownloadItem = (item: TransparencyItem) => {
    const safeAttachment = sanitizeSafeFileUrl(item.file_url);
    if (safeAttachment) {
      triggerSafeFileDownload(safeAttachment, `${item.title.replace(/\s+/g, '_')}`);
      setNotice({ text: `تم فتح/تحميل الملف المرفق للوثيقة: ${item.title}` });
      setTimeout(() => setNotice(null), 3500);
      return;
    }

    const content = [
      `وثيقة شفافية رسمية - منصة الاجتماعية`,
      `العنوان: ${item.title}`,
      `النوع: ${typeLabels[item.type] || item.type}`,
      `السنة المالية: ${item.year} | الفترة: ${item.period}`,
      `جهة التحقق: ${item.verified_by || 'لجنة التدقيق والحوكمة'}`,
      `نطاق الإفصاح: ${item.is_public !== false ? 'متاح للعامة' : 'داخلي'}`,
      ``,
      `ملخص الإفصاح:`,
      item.summary || 'وثيقة إفصاح مالي وإداري معتمدة.',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.title.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice({ text: `تم تحميل ملخص الوثيقة الرسمية: ${item.title}` });
    setTimeout(() => setNotice(null), 3500);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold ${
            notice.isError
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {notice.text}
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">بوابة الشفافية والتقارير الرقابية الحية</h2>
          <p className="text-xs text-slate-500 mt-1">
            توثيق القوائم المالية، مراجعات الحوكمة والامتثال، وتوليد التقارير الدورية المعتمدة.
          </p>
        </div>

        {canManage && activeTab === 'transparency' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={openAddFinModal}
              className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة تقرير مالي سنوي / ربعي</span>
            </button>
            <button
              onClick={openAddItemModal}
              className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>نشر وثيقة شفافية جديدة</span>
            </button>
          </div>
        )}
        {canManage && activeTab === 'impact_stories' && (
          <button
            type="button"
            onClick={openAddStoryModal}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>توثيق قصة أثر جديدة</span>
          </button>
        )}
      </div>

      {/* Live Transparency Board */}
      <div className="bg-gradient-to-r from-[#0956e8] via-[#0742b5] to-[#06328a] rounded-3xl p-6 text-white shadow-md">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-bold">لوحة الشفافية الحية</h3>
          </div>
          <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-bold">
            بيانات موثقة
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
          <div className="bg-white/5 p-3.5 rounded-2xl border border-white/10">
            <span className="text-[11px] text-blue-100 block mb-1">إجمالي التبرعات الموثقة</span>
            <span className="text-xl font-black text-amber-300 font-mono">
              {liveCounters.totalDonationAmount.toLocaleString('ar-SA')} ر.س
            </span>
          </div>
          <div className="bg-white/5 p-3.5 rounded-2xl border border-white/10">
            <span className="text-[11px] text-blue-100 block mb-1">المشاريع المعتمدة</span>
            <span className="text-xl font-black text-white font-mono">{liveCounters.totalProjects}</span>
          </div>
          <div className="bg-white/5 p-3.5 rounded-2xl border border-white/10">
            <span className="text-[11px] text-blue-100 block mb-1">ساعات التطوع المنجزة</span>
            <span className="text-xl font-black text-white font-mono">{liveCounters.totalVolunteerHours}</span>
          </div>
          <div className="bg-white/5 p-3.5 rounded-2xl border border-white/10">
            <span className="text-[11px] text-blue-100 block mb-1">القضايا التي تمت معالجتها</span>
            <span className="text-xl font-black text-emerald-300 font-mono">{liveCounters.resolvedCases}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit max-w-full overflow-x-auto">
        <button
          onClick={() => setActiveTab('transparency')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
            activeTab === 'transparency' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          وثائق الشفافية والتقارير المالية ({transparencyItems.length + financialReports.length})
        </button>
        <button
          onClick={() => setActiveTab('impact_stories')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
            activeTab === 'impact_stories' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          قصص وتقارير الأثر ({impactReports.length})
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
            activeTab === 'reports' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          نظام توليد التقارير المعتمدة ({reports.length})
        </button>
      </div>

      {activeTab === 'transparency' ? (
        <div className="space-y-6">
          {/* Financial Reports Table Section */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">التقارير المالية الدورية</h3>
              <span className="text-[11px] font-mono text-slate-400">{financialReports.length} تقرير</span>
            </div>
            {financialReports.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">لا توجد تقارير مالية مضافة بعد.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {financialReports.map((rep) => {
                  const safeFinUrl = sanitizeSafeFileUrl(rep.report_file_url);
                  return (
                    <div key={rep.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-black text-blue-800 bg-blue-50 px-2.5 py-0.5 rounded-full">
                          {rep.fiscal_year} — {rep.quarter}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            rep.is_approved !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {rep.is_approved !== false ? 'معتمد للعامة' : 'مسودة'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div>
                          <span className="text-slate-400 text-[10px] block">الإيرادات</span>
                          <strong className="font-mono text-emerald-700">
                            {Number(rep.total_revenues ?? rep.total_revenue ?? 0).toLocaleString('ar-SA')}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block">المصروفات</span>
                          <strong className="font-mono text-rose-700">
                            {Number(rep.total_expenses || 0).toLocaleString('ar-SA')}
                          </strong>
                        </div>
                      </div>
                      {rep.auditor_name && (
                        <div className="text-[11px] text-slate-600">المدقق: {rep.auditor_name}</div>
                      )}
                      {canManage && (
                        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-200">
                          {safeFinUrl ? (
                            <a
                              href={safeFinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>المرفق</span>
                            </a>
                          ) : (
                            <span />
                          )}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditFinModal(rep)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                              title="تعديل التقرير المالي"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFinancialReport(rep.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search & Filters for Transparency Items */}
          {transparencyItems.length > 0 && (
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث بالعنوان، الملخص، أو جهة التدقيق..."
                  className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
              >
                <option value="all">جميع أنواع الوثائق</option>
                {Object.entries(typeLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white font-mono"
              >
                <option value="all">جميع السنوات</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filteredTransparencyItems.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title={
                transparencyItems.length === 0
                  ? 'لا توجد وثائق شفافية منشورة حاليًا'
                  : 'لا توجد وثائق مطابقة لمعايير التصفية'
              }
              description={
                transparencyItems.length === 0
                  ? 'يمكن نشر القوائم المالية، محاضر التدقيق الخارجي، والسياسات المؤسسية لتعزيز مبدأ الإفصاح والنزاهة.'
                  : 'جرّب تغيير كلمة البحث أو إعادة تعيين الفلتر.'
              }
              actionText={canManage && transparencyItems.length === 0 ? 'نشر وثيقة جديدة' : undefined}
              onAction={openAddItemModal}
              className="bg-white py-16"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredTransparencyItems.map((item) => {
                const safeAttachment = sanitizeSafeFileUrl(item.file_url);
                return (
                  <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800">
                          {typeLabels[item.type] || item.type}
                        </span>
                        <span className="font-mono text-xs text-slate-400">{item.year}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mb-1">{item.title}</h3>
                      <p className="text-xs text-slate-500 mb-3 leading-relaxed">{item.summary}</p>
                      <div className="text-[11px] text-slate-500 mb-2 space-y-0.5">
                        <div>جهة التحقق: <strong className="text-slate-700">{item.verified_by || 'لجنة التدقيق'}</strong></div>
                        {safeAttachment && (
                          <div className="text-emerald-700 font-bold">مرفق رسمي جاهز للتحميل</div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t text-[11px] text-slate-400 flex justify-between items-center">
                      <span>{item.is_public !== false ? 'نطاق الإفصاح: متاح للعامة' : 'نطاق الإفصاح: مسودة داخلية'}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDownloadItem(item)}
                          className="p-1 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                          title={safeAttachment ? 'فتح / تحميل الملف المرفق' : 'تحميل ملخص الوثيقة'}
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEditItemModal(item)}
                            className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                            title="تعديل"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTransparency(item.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'reports' ? (
        /* Report Generator Tab */
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">مجال التقرير</label>
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value as SystemReport['category'])}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                >
                  <option value="donations">التقرير المالي والتبرعات</option>
                  <option value="projects">أداء المشاريع والبرامج</option>
                  <option value="volunteering">إنجازات منظومة التطوع</option>
                  <option value="campaigns">نتائج الحملات</option>
                  <option value="social_cases">القضايا الاجتماعية والإصلاح</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">الدورية</label>
                <select
                  value={reportFreq}
                  onChange={(e) => setReportFreq(e.target.value as SystemReport['frequency'])}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                >
                  <option value="daily">يومي</option>
                  <option value="weekly">أسبوعي</option>
                  <option value="monthly">شهري</option>
                  <option value="quarterly">ربع سنوي</option>
                  <option value="annual">سنوي</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={isGeneratingReport}
              onClick={handleGenerateReport}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              {isGeneratingReport && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isGeneratingReport ? 'جاري التوليد...' : 'توليد التقرير المعتمد الآن'}</span>
            </button>
          </div>

          {reports.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title="لا توجد تقارير مولدة بعد"
              description="اختر المجال والدورية واضغط 'توليد التقرير' لاستخراج الأرقام الحقيقية فورياً."
              className="bg-white py-14"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reports.map((rep) => (
                <div key={rep.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md" dir="ltr">
                      {rep.report_code}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {new Date(rep.created_at).toLocaleDateString('ar-SA')}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 mb-1">{rep.title}</h4>
                  <p className="text-xs text-slate-500 mb-3">{rep.summary}</p>

                  <div className="bg-slate-50 p-3 rounded-xl mb-3 space-y-1">
                    {Object.entries(rep.key_metrics).map(([k, v]) => (
                      <div key={k} className="flex justify-between text-xs">
                        <span className="text-slate-600">{k}:</span>
                        <strong className="text-slate-900 font-mono">{String(v)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex items-center gap-1 px-3 py-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>طباعة التقرير</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Impact Stories & Reports Management */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">قصص وتقارير الأثر الميداني (impact_reports)</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  لا تظهر القصة في الواجهة العامة إلا بعد إتمام التوثيق الميداني + تصريح النشر + التفعيل للعامة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('impact_stories')}
                className="px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
              >
                فتح لوحة مراجعة واعتماد قصص الأثر ({impactReports.length})
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === 'impact_stories' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setStoryFilter('all')}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                  storyFilter === 'all' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                الكل ({impactReports.length})
              </button>
              <button
                type="button"
                onClick={() => setStoryFilter('published')}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                  storyFilter === 'published' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                منشورة للعامة ({impactReports.filter((r) => r.is_verified && r.consent_approved && r.is_published).length})
              </button>
              <button
                type="button"
                onClick={() => setStoryFilter('pending')}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                  storyFilter === 'pending' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                قيد المراجعة / غير منشورة (
                {impactReports.filter((r) => !(r.is_verified && r.consent_approved && r.is_published)).length})
              </button>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={openAddStoryModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة قصة أثر جديدة</span>
              </button>
            )}
          </div>

          {filteredImpactStories.length === 0 ? (
            <EmptyState
              icon={HeartHandshake}
              title={
                impactReports.length === 0
                  ? 'لا توجد قصص أثر مسجلة بعد'
                  : 'لا توجد قصص مطابقة للتصفية الحالية'
              }
              description="وثّق قصص التحول الواقعية مع تأكيد التحقق الميداني وتصريح الموافقة على النشر قبل إظهارها للزوار."
              actionText={canManage && impactReports.length === 0 ? 'توثيق قصة أثر جديدة' : undefined}
              onAction={openAddStoryModal}
              className="bg-white py-16"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredImpactStories.map((story) => {
                const maker = impactMakers.find((m) => m.id === story.impact_maker_id);
                const linkedProj = projects.find((p) => p.id === story.project_id);
                const safeImg = sanitizeSafeFileUrl(story.image_url);
                const isLivePublic = Boolean(story.is_verified && story.consent_approved && story.is_published);
                return (
                  <div
                    key={story.id}
                    className={`bg-white rounded-2xl border p-5 shadow-xs space-y-3.5 ${
                      isLivePublic ? 'border-emerald-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800">
                            {story.story_type === 'report' ? 'تقرير قياس أثر' : 'قصة أثر إنساني'}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isLivePublic ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {isLivePublic ? 'منشورة للعامة' : 'قيد المراجعة / مخفية'}
                          </span>
                        </div>
                        <h4 className="text-sm font-black text-slate-900">{story.title}</h4>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditStoryModal(story)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                            title="تعديل القصة"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteImpactReport(story.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="حذف القصة"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {safeImg && (
                      <img
                        src={safeImg}
                        alt={story.title}
                        className="w-full h-36 object-cover rounded-xl border border-slate-100"
                      />
                    )}

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {story.story_text || story.summary || 'قصة أثر ميدانية قيد الاستكمال'}
                    </p>

                    <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      {story.beneficiary_name && (
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Users className="w-3.5 h-3.5 text-blue-600" />
                          <span>المستفيد: {story.beneficiary_name}</span>
                        </span>
                      )}
                      {story.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-amber-600" />
                          <span>{story.location}</span>
                        </span>
                      )}
                      <span className="font-mono text-blue-800 font-bold">
                        المستفيدون: {Number(story.beneficiaries_count || 0).toLocaleString('ar-SA')}
                      </span>
                      {maker && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <Award className="w-3.5 h-3.5" />
                          <span>صانع الأثر: {maker.name}</span>
                        </span>
                      )}
                      {linkedProj && <span className="text-slate-700 font-semibold">المشروع: {linkedProj.title}</span>}
                    </div>

                    {canManage && (
                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => handleToggleStoryStage(story, 'is_verified')}
                          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border cursor-pointer transition ${
                            story.is_verified
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{story.is_verified ? 'موثقة ميدانياً' : 'اعتماد التوثيق'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStoryStage(story, 'consent_approved')}
                          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border cursor-pointer transition ${
                            story.consent_approved
                              ? 'bg-blue-50 border-blue-300 text-blue-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{story.consent_approved ? 'تصريح النشر معتمد' : 'اعتماد تصريح النشر'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStoryStage(story, 'is_published')}
                          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border cursor-pointer transition ${
                            isLivePublic
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {isLivePublic ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          <span>{isLivePublic ? 'منشورة (إخفاء)' : 'نشر في الواجهة العامة'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: New / Edit Transparency Item */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingItem ? 'تعديل وثيقة الشفافية' : 'نشر وثيقة شفافية'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowItemModal(false);
                  setEditingItem(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {itemFormError && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                {itemFormError}
              </div>
            )}

            <form onSubmit={handleSaveTransparency} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الوثيقة *</label>
                <input
                  type="text"
                  required
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                  placeholder="مثال: القوائم المالية الختامية للربع الثاني"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نوع الوثيقة</label>
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value as TransparencyItem['type'])}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                >
                  {Object.entries(typeLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">السنة المالية</label>
                  <input
                    type="number"
                    value={itemYear}
                    onChange={(e) => setItemYear(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الفترة</label>
                  <input
                    type="text"
                    value={itemPeriod}
                    onChange={(e) => setItemPeriod(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">جهة التحقق والاعتماد</label>
                <input
                  type="text"
                  value={itemVerifiedBy}
                  onChange={(e) => setItemVerifiedBy(e.target.value)}
                  placeholder="مثال: مكتب المراجعة المحاسبية المستقل"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-bold text-slate-700">ملف الوثيقة أو الرابط (اختياري)</label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer">
                    {uploadingItemFile ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>{uploadingItemFile ? 'جاري الرفع...' : 'رفع ملف'}</span>
                    <input
                      type="file"
                      accept=".pdf,.xls,.xlsx,.csv,.doc,.docx,.png,.jpg,.jpeg"
                      onChange={handleUploadItemFile}
                      disabled={uploadingItemFile}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={itemFileUrl}
                  onChange={(e) => setItemFileUrl(e.target.value)}
                  placeholder="https://... أو ارفع الملف مباشرة"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملخص الإفصاح</label>
                <textarea
                  rows={2}
                  value={itemSummary}
                  onChange={(e) => setItemSummary(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  checked={itemIsPublic}
                  onChange={(e) => setItemIsPublic(e.target.checked)}
                />
                <span className="font-bold">نشر الوثيقة وإتاحتها للعامة في بوابة الشفافية</span>
              </label>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  disabled={isSavingItem || uploadingItemFile}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {isSavingItem && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSavingItem ? 'جاري الحفظ...' : editingItem ? 'حفظ التعديلات' : 'نشر الوثيقة'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowItemModal(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Financial Report (financial_reports) */}
      {showFinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3">
              {editingFin ? 'تعديل التقرير المالي' : 'إضافة تقرير مالي جديد'}
            </h3>
            <form onSubmit={handleSaveFinancialReport} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">السنة المالية</label>
                  <input
                    type="number"
                    required
                    value={finYear}
                    onChange={(e) => setFinYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الربع / الفترة</label>
                  <input
                    type="text"
                    required
                    value={finQuarter}
                    onChange={(e) => setFinQuarter(e.target.value)}
                    placeholder="Q1 / سنوي"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">إجمالي الإيرادات</label>
                  <input
                    type="number"
                    min="0"
                    value={finRevenues}
                    onChange={(e) => setFinRevenues(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">إجمالي المصروفات</label>
                  <input
                    type="number"
                    min="0"
                    value={finExpenses}
                    onChange={(e) => setFinExpenses(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">مصاريف البرامج</label>
                  <input
                    type="number"
                    min="0"
                    value={finProgramExpenses}
                    onChange={(e) => setFinProgramExpenses(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">المصاريف الإدارية</label>
                  <input
                    type="number"
                    min="0"
                    value={finAdminExpenses}
                    onChange={(e) => setFinAdminExpenses(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسم المدقق</label>
                  <input
                    type="text"
                    value={finAuditor}
                    onChange={(e) => setFinAuditor(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رأي المراجع</label>
                  <input
                    type="text"
                    value={finOpinion}
                    onChange={(e) => setFinOpinion(e.target.value)}
                    placeholder="سليم / غير متحفظ"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-bold text-slate-700">ملف التقرير أو رابط مباشر (اختياري)</label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer">
                    {uploadingFinFile ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>{uploadingFinFile ? 'جاري الرفع...' : 'رفع ملف'}</span>
                    <input
                      type="file"
                      accept=".pdf,.xls,.xlsx,.csv,.doc,.docx"
                      onChange={handleUploadFinancialFile}
                      disabled={uploadingFinFile}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={finFileUrl}
                  onChange={(e) => setFinFileUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  dir="ltr"
                />
              </div>
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={finApproved}
                  onChange={(e) => setFinApproved(e.target.checked)}
                />
                <span>اعتماد ونشر التقرير في بوابة الشفافية العامة</span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowFinModal(false);
                    setEditingFin(null);
                  }}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSavingFin || uploadingFinFile}
                  className="px-5 py-2 text-white bg-blue-700 hover:bg-blue-800 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingFin ? 'جاري الحفظ...' : editingFin ? 'حفظ التعديلات' : 'حفظ التقرير المالي'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Create / Edit Impact Story */}
      {showStoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingStory ? 'تعديل ومراجعة قصة الأثر' : 'توثيق قصة أثر جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowStoryModal(false);
                  setEditingStory(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveImpactReport} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">عنوان قصة / تقرير الأثر *</label>
                  <input
                    type="text"
                    required
                    value={impactTitle}
                    onChange={(e) => setImpactTitle(e.target.value)}
                    placeholder="مثال: تمكين أسرة منتجة في مجال الخياطة والتدريب المهني"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">تصنيف السجل</label>
                  <select
                    value={storyType}
                    onChange={(e) => setStoryType(e.target.value === 'report' ? 'report' : 'story')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-white"
                  >
                    <option value="story">قصة أثر إنساني</option>
                    <option value="report">تقرير قياس أثر</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسم المستفيد أو المبادرة (مع مراعاة الخصوصية)</label>
                  <input
                    type="text"
                    value={storyBeneficiaryName}
                    onChange={(e) => setStoryBeneficiaryName(e.target.value)}
                    placeholder="الاسم المصرح بنشره أو الرمز التعريفي"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الموقع / المحافظة</label>
                  <input
                    type="text"
                    value={storyLocation}
                    onChange={(e) => setStoryLocation(e.target.value)}
                    placeholder="مثال: مأرب / عدن / تعز"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ربط بصانع الأثر</label>
                  <select
                    value={storyImpactMakerId}
                    onChange={(e) => setStoryImpactMakerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">غير مرتبط بصانع أثر محدد</option>
                    {impactMakers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ربط بمشروع</label>
                  <select
                    value={storyProjectId}
                    onChange={(e) => setStoryProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">بدون مشروع محدد</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ربط بمبادرة</label>
                  <select
                    value={storyInitiativeId}
                    onChange={(e) => setStoryInitiativeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">بدون مبادرة محددة</option>
                    {initiatives.map((ini) => (
                      <option key={ini.id} value={ini.id}>
                        {ini.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">عدد المستفيدين</label>
                  <input
                    type="number"
                    min={0}
                    value={impactBeneficiaries}
                    onChange={(e) => setImpactBeneficiaries(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">التكلفة الفعلية</label>
                  <input
                    type="number"
                    min={0}
                    value={impactCost}
                    onChange={(e) => setImpactCost(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">مؤشر رضا المستفيد (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={storySatisfactionRate}
                    onChange={(e) => setStorySatisfactionRate(e.target.value)}
                    placeholder="مثال: 96"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">صورة توثيقية مصرح بنشرها (اختياري)</label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold cursor-pointer hover:bg-blue-100">
                    {uploadingStoryImage ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>{uploadingStoryImage ? 'جاري الرفع...' : 'رفع صورة'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadStoryImage}
                      disabled={uploadingStoryImage}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={storyImageUrl}
                  onChange={(e) => setStoryImageUrl(e.target.value)}
                  placeholder="https://..."
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">الملخص التنفيذي للأثر *</label>
                <input
                  type="text"
                  required
                  value={impactSummary}
                  onChange={(e) => setImpactSummary(e.target.value)}
                  placeholder="ملخص التحول الإيجابي المحقق بالأرقام والشواهد"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">نص قصة الأثر الميدانية</label>
                <textarea
                  rows={4}
                  value={storyText}
                  onChange={(e) => setStoryText(e.target.value)}
                  placeholder="اسرد القصة الموثقة قبل التدخل وبعده مع الحفاظ الكامل على كرامة وخصوصية المستفيدين..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                <span className="block font-bold text-slate-800">ضوابط الحوكمة والاعتماد قبل النشر العام</span>
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={storyVerified}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setStoryVerified(next);
                      if (!next) setStoryPublished(false);
                    }}
                  />
                  <span>تم التوثيق والتحقق الميداني من صحة القصة ومخرجاتها</span>
                </label>
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={storyConsentApproved}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setStoryConsentApproved(next);
                      if (!next) setStoryPublished(false);
                    }}
                  />
                  <span>تم الحصول على تصريح وموافقة صريحة من المستفيد / المبادرة على النشر</span>
                </label>
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={storyPublished}
                    disabled={!storyVerified || !storyConsentApproved}
                    onChange={(e) => setStoryPublished(e.target.checked)}
                  />
                  <span>نشر القصة في الواجهة العامة (صفحة أثر تبرعك والصفحة الرئيسية)</span>
                </label>
                {storyVerified && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">جهة / اسم الموثق الميداني</label>
                    <input
                      type="text"
                      value={storyVerifiedBy}
                      onChange={(e) => setStoryVerifiedBy(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowStoryModal(false);
                    setEditingStory(null);
                  }}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSavingStory || uploadingStoryImage}
                  className="px-5 py-2 text-white bg-blue-700 hover:bg-blue-800 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingStory ? 'جاري الحفظ...' : editingStory ? 'حفظ التعديلات والاعتماد' : 'حفظ قصة الأثر'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
