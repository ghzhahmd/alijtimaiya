/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة الحملات الاجتماعية - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المزايا المكتملة:
 * 1. التحكم الكامل للأدمن في وسم "إغاثة عاجلة" (إظهار، إخفاء، تعديل، حذف) على مستوى كل حملة.
 * 2. توسيع خيارات "نوع الحملة" لتشمل: تكافل اجتماعي، علاجية، كفالة، مشروع خيري، صدقة جارية، إنساني، حالة طارئة، وأخرى.
 * 3. نظام ديناميكي لإدارة خيارات أنواع الحملات (إضافة خيار جديد، إظهار/إخفاء، تعديل، أو حذف).
 * 4. تعديل وحذف الحملات وتسجيل التبرعات مع التحديث اللحظي للبيانات.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Flame,
  HeartHandshake,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  DollarSign,
  Image as ImageIcon,
  Tag,
  SlidersHorizontal,
  Eye,
  EyeOff,
  Check,
  X,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Share2,
} from 'lucide-react';
import { dbPhase2, DEFAULT_CAMPAIGN_TYPES } from '../../services/db_phase2';
import { CATEGORIES_UPDATED_EVENT, dbService } from '../../services/db';
import { Category } from '../../types/database';
import { Campaign, CampaignStatus, CampaignType, CampaignTypeItem } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import { ImageUploadField } from '../../components/ImageUploadField';
import { authService } from '../../services/auth';

export const CampaignsAdminView: React.FC = () => {
  const [campaigns, setCampaigns] = useState<Campaign[]>(() => dbPhase2.getCampaigns());
  const [campaignTypes, setCampaignTypes] = useState<CampaignTypeItem[]>(() => dbPhase2.getCampaignTypes());
  const [dynamicCategories, setDynamicCategories] = useState<Category[]>(() =>
    dbService.getCategoriesByModule('campaigns')
  );
  const [confirmDeleteType, setConfirmDeleteType] = useState<{ id: string; name: string } | null>(null);
  const [confirmResetTypes, setConfirmResetTypes] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [showDonateModal, setShowDonateModal] = useState<Campaign | null>(null);
  const [campaignToDelete, setCampaignToDelete] = useState<Campaign | null>(null);
  const [isDeletingCampaign, setIsDeletingCampaign] = useState(false);

  // نافذة إدارة وتوسيع خيارات أنواع الحملات
  const [showTypeManagerModal, setShowTypeManagerModal] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [editingTypeName, setEditingTypeName] = useState('');

  // نافذة التخصيص السريع لوسم الحملة
  const [badgeModalCampaign, setBadgeModalCampaign] = useState<Campaign | null>(null);
  const [badgeQuickText, setBadgeQuickText] = useState('إغاثة عاجلة');
  const [badgeQuickShow, setBadgeQuickShow] = useState(true);

  // إشعارات التغذية الراجعة
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CampaignType>('urgent');
  const [customTypeLabel, setCustomTypeLabel] = useState('');
  const [status, setStatus] = useState<CampaignStatus>('active');
  const [goalStatement, setGoalStatement] = useState('');
  const [duration, setDuration] = useState('30 يوماً');
  const [targetAmount, setTargetAmount] = useState(100000);
  const [coverImage, setCoverImage] = useState('');

  // التحكم بوسم "إغاثة عاجلة" والوسم الترويجي للبطاقة
  const [badgeLabel, setBadgeLabel] = useState('إغاثة عاجلة');
  const [showBadge, setShowBadge] = useState(true);
  const [showSocialShare, setShowSocialShare] = useState(true);

  // Quick donate modal fields
  const [donorName, setDonorName] = useState('');
  const [donateAmount, setDonateAmount] = useState(500);

  const canManage = authService.hasPermission('campaigns:manage');

  // خريطة مسميات أنواع الحملات المعتمدة
  const typeMap = useMemo(() => {
    const map: Record<string, string> = {
      urgent: 'حملة عاجلة',
      disaster: 'الكوارث والأزمات',
      seasonal: 'موسمية',
      permanent: 'دائمة',
      crowdfunding: 'تمويل جماعي',
      social_solidarity: 'تكافل اجتماعي',
      medical: 'علاجية',
      sponsorship: 'كفالة',
      charity_project: 'مشروع خيري',
      ongoing_charity: 'صدقة جارية',
      humanitarian: 'إنساني',
      emergency: 'حالة طارئة',
      other: 'أخرى (يحددها الادمن)',
    };
    for (const t of campaignTypes) {
      map[t.slug] = t.name;
    }
    for (const c of dynamicCategories) {
      map[c.slug] = c.name;
    }
    return map;
  }, [campaignTypes, dynamicCategories]);

  const statusLabels: Record<CampaignStatus, { text: string; bg: string; textCol: string }> = {
    upcoming: { text: 'قادمة', bg: 'bg-blue-50', textCol: 'text-blue-700' },
    active: { text: 'نشطة', bg: 'bg-emerald-50', textCol: 'text-emerald-700' },
    completed: { text: 'منتهية', bg: 'bg-slate-100', textCol: 'text-slate-700' },
    paused: { text: 'متوقفة مؤقتاً', bg: 'bg-amber-50', textCol: 'text-amber-700' },
  };

  // المزامنة اللحظية مع التحديثات
  useEffect(() => {
    const handleUpdate = () => {
      setCampaigns(dbPhase2.getCampaigns());
      setCampaignTypes(dbPhase2.getCampaignTypes());
      setDynamicCategories(dbService.getCategoriesByModule('campaigns'));
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
      window.addEventListener(CATEGORIES_UPDATED_EVENT, handleUpdate);
      window.addEventListener('focus', handleUpdate);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
        window.removeEventListener(CATEGORIES_UPDATED_EVENT, handleUpdate);
        window.removeEventListener('focus', handleUpdate);
      }
    };
  }, []);

  const handleOpenNewCampaign = () => {
    setEditingCampaign(null);
    setTitle('');
    setType('urgent');
    setCustomTypeLabel('');
    setStatus('active');
    setGoalStatement('');
    setDuration('30 يوماً');
    setTargetAmount(100000);
    setCoverImage('');
    setBadgeLabel('إغاثة عاجلة');
    setShowBadge(true);
    setShowSocialShare(true);
    setShowModal(true);
  };

  const handleOpenEditCampaign = (c: Campaign) => {
    setEditingCampaign(c);
    setTitle(c.title);
    setType(c.type || 'urgent');
    setCustomTypeLabel(c.custom_type_label || '');
    setStatus(c.status || 'active');
    setGoalStatement(c.goal_statement || '');
    setDuration(c.duration || '30 يوماً');
    setTargetAmount(c.target_amount || 100000);
    setCoverImage(c.cover_image && c.cover_image !== '/logo-reform.svg' ? c.cover_image : (c.image_url || ''));
    setBadgeLabel(c.badge_label !== undefined ? c.badge_label : (c.type === 'urgent' ? 'إغاثة عاجلة' : ''));
    setShowBadge(c.show_badge !== undefined ? c.show_badge : true);
    setShowSocialShare(c.show_social_share !== false);
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    dbPhase2.saveCampaign({
      id: editingCampaign?.id,
      title: title.trim(),
      type,
      custom_type_label: type === 'other' ? customTypeLabel.trim() : (customTypeLabel.trim() || undefined),
      status,
      goal_statement: goalStatement.trim(),
      duration: duration.trim(),
      target_amount: Number(targetAmount) || 0,
      cover_image: coverImage.trim() || '',
      image_url: coverImage.trim() || '',
      badge_label: badgeLabel.trim(),
      show_badge: showBadge,
      show_social_share: showSocialShare,
    });

    setCampaigns(dbPhase2.getCampaigns());
    setShowModal(false);
    setFeedback({
      text: editingCampaign ? `تم حفظ تعديلات الحملة والوسم بنجاح.` : `تم إطلاق الحملة وتثبيت الوسم بنجاح.`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  // التحكم السريع في تفعيل أو إخفاء أزرار المشاركة الاجتماعية على البطاقة
  const handleToggleCampaignSocialShare = (c: Campaign) => {
    const nextVal = c.show_social_share === false ? true : false;
    dbPhase2.updateCampaignSocialShare(c.id, nextVal);
    setCampaigns(dbPhase2.getCampaigns());
    setFeedback({
      text: `تم ${nextVal ? 'تفعيل وإظهار' : 'إخفاء'} أيقونات المشاركة الاجتماعية للحملة بنجاح.`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3000);
  };

  // فتح نافذة التخصيص السريع للوسم
  const handleOpenBadgeModal = (c: Campaign) => {
    setBadgeModalCampaign(c);
    setBadgeQuickText(c.badge_label !== undefined ? c.badge_label : (c.type === 'urgent' ? 'إغاثة عاجلة' : ''));
    setBadgeQuickShow(c.show_badge !== undefined ? c.show_badge : true);
  };

  // حفظ التخصيص السريع للوسم
  const handleSaveQuickBadge = () => {
    if (!badgeModalCampaign) return;
    dbPhase2.updateCampaignBadge(badgeModalCampaign.id, badgeQuickText, badgeQuickShow);
    setCampaigns(dbPhase2.getCampaigns());
    setBadgeModalCampaign(null);
    setFeedback({
      text: `تم تحديث وسم "${badgeQuickText || 'إغاثة عاجلة'}" بنجاح (${badgeQuickShow ? 'ظاهر' : 'مخفي'}).`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  // حذف الوسم نهائياً من الحملة
  const handleDeleteBadgeDirectly = () => {
    if (!badgeModalCampaign) return;
    dbPhase2.updateCampaignBadge(badgeModalCampaign.id, '', false);
    setCampaigns(dbPhase2.getCampaigns());
    setBadgeModalCampaign(null);
    setFeedback({
      text: `تم حذف وإخفاء وسم الحملة نهائياً من البطاقة.`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  // إدارة أنواع الحملات
  const handleAddNewType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeName.trim()) return;
    const saved = dbPhase2.saveCampaignType({ name: newTypeName.trim() });
    setCampaignTypes(dbPhase2.getCampaignTypes());
    setNewTypeName('');
    setFeedback({ text: `تمت إضافة نوع الحملة الجديد "${saved.name}" بنجاح.`, isError: false });
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleToggleType = (id: string) => {
    dbPhase2.toggleCampaignTypeStatus(id);
    setCampaignTypes(dbPhase2.getCampaignTypes());
  };

  const handleSaveEditType = (id: string) => {
    if (!editingTypeName.trim()) return;
    dbPhase2.saveCampaignType({ id, name: editingTypeName.trim() });
    setCampaignTypes(dbPhase2.getCampaignTypes());
    setEditingTypeId(null);
    setEditingTypeName('');
    setFeedback({ text: `تم تحديث مسمى نوع الحملة بنجاح.`, isError: false });
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleDeleteType = (id: string, name: string) => {
    setConfirmDeleteType({ id, name });
  };

  const executeDeleteType = () => {
    if (!confirmDeleteType) return;
    dbPhase2.deleteCampaignType(confirmDeleteType.id);
    setCampaignTypes(dbPhase2.getCampaignTypes());
    setFeedback({ text: `تم حذف خيار نوع الحملة "${confirmDeleteType.name}" بنجاح.`, isError: false });
    setConfirmDeleteType(null);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleConfirmDonation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showDonateModal) return;

    dbPhase2.recordDonation({
      donor_name: donorName.trim() || 'فاعل خير',
      amount: Number(donateAmount),
      campaign_id: showDonateModal.id,
      campaign_title: showDonateModal.title,
      payment_method: 'online',
    });

    setCampaigns(dbPhase2.getCampaigns());
    setShowDonateModal(null);
    setDonorName('');
    setDonateAmount(500);
    setFeedback({ text: `تم تسجيل التبرع بمبلغ ${donateAmount} ر.س بنجاح.`, isError: false });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleConfirmDelete = async () => {
    if (!campaignToDelete || isDeletingCampaign) return;
    const deletedId = campaignToDelete.id;
    const title = campaignToDelete.title;
    setIsDeletingCampaign(true);
    try {
      const res = await dbPhase2.deleteCampaignAsync(deletedId);
      setCampaigns(dbPhase2.getCampaigns());
      setCampaignToDelete(null);
      setFeedback({
        text: res.syncedToCloud
          ? `تم حذف الحملة "${title}" وتنظيف ارتباطاتها بنجاح من قاعدة البيانات.`
          : `تم حذف الحملة "${title}" محلياً وجدولة مزامنة الحذف السحابي${res.error ? ` (${res.error})` : ''}.`,
        isError: false,
      });
      setTimeout(() => setFeedback(null), 3500);
    } finally {
      setIsDeletingCampaign(false);
    }
  };

  return (
    <div className="space-y-6 text-right">
      {/* 1. Header with Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة الحملات والمبادرات التمويلية</h2>
          <p className="text-xs text-slate-500 mt-1">
            إطلاق ومتابعة الحملات، وتخصيص وسم "إغاثة عاجلة"، وإدارة خيارات أنواع الحملات التفاعلية.
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2 flex-wrap">
            {/* زر إدارة وتوسيع خيارات أنواع الحملات */}
            <button
              type="button"
              onClick={() => setShowTypeManagerModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-2xs transition cursor-pointer"
              title="إدارة وتوسيع قائمة أنواع الحملات (إظهار، إخفاء، إضافة، تعديل، حذف)"
            >
              <SlidersHorizontal className="w-4 h-4 text-blue-600" />
              <span>إدارة أنواع الحملات ({campaignTypes.filter((t) => t.is_active).length})</span>
            </button>

            {/* زر إطلاق حملة جديدة */}
            <button
              type="button"
              onClick={handleOpenNewCampaign}
              className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إطلاق حملة جديدة</span>
            </button>
          </div>
        )}
      </div>

      {/* 2. Campaigns Cards Grid */}
      {campaigns.length === 0 ? (
        <EmptyState
          icon={Flame}
          title="لا توجد حملات نشطة مسجلة حاليًا"
          description="يمكن لإدارة المنصة إنشاء أول حملة اجتماعية أو موسمية والبدء بجمع التبرعات الموثقة."
          actionText={canManage ? 'إطلاق أول حملة' : undefined}
          onAction={handleOpenNewCampaign}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {campaigns.map((c) => {
            const st = statusLabels[c.status] || statusLabels.active;
            const { rate: pct, totalContributions: currentAchieved, donorCount } = dbPhase2.getCampaignProgress(c);
            const hasCustomImage = Boolean(
              (c.cover_image && c.cover_image !== '/logo-reform.svg') ||
              (c.image_url && c.image_url !== '/logo-reform.svg')
            );
            const displayImage = c.cover_image && c.cover_image !== '/logo-reform.svg' ? c.cover_image : c.image_url;

            // تحديد حالة وسم إغاثة عاجلة / الوسم الترويجي
            const isBadgeVisible = c.show_badge !== false && (c.badge_label !== undefined ? c.badge_label.trim() !== '' : true);
            const badgeDisplayText = c.badge_label !== undefined && c.badge_label.trim() !== ''
              ? c.badge_label
              : (c.type === 'urgent' ? 'إغاثة عاجلة' : '');

            return (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col justify-between"
              >
                {/* Optional Image Banner if provided */}
                {hasCustomImage && (
                  <div className="w-full h-44 bg-slate-100 overflow-hidden relative border-b border-slate-100">
                    <img
                      src={displayImage}
                      alt={c.title}
                      className="w-full h-full object-cover object-center"
                      onError={(e) => {
                        (e.target as HTMLElement).parentElement!.style.display = 'none';
                      }}
                    />
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    {/* Header Tags with Urgent Relief Badge Control */}
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* وسم إغاثة عاجلة / شارة الحملة الترويجية */}
                        {isBadgeVisible ? (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs"
                            title="وسم البطاقة الترويجي (يمكنك تعديله أو إخفاؤه)"
                          >
                            <span>{badgeDisplayText || 'إغاثة عاجلة'}</span>
                          </span>
                        ) : (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold text-slate-400 bg-slate-50 border border-dashed border-slate-300"
                            title="وسم إغاثة عاجلة مخفي حالياً عن هذه البطاقة"
                          >
                            الوسم مخفي
                          </span>
                        )}

                        {/* نوع الحملة الأساسي */}
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          {c.custom_type_label || typeMap[c.type] || 'حملة اجتماعية'}
                        </span>
                      </div>

                      {/* حالة الحملة */}
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${st.bg} ${st.textCol} shrink-0`}>
                        {st.text}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 mb-1.5">{c.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mb-4 leading-relaxed">{c.goal_statement}</p>

                    {/* Funding Bar */}
                    <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span className="text-slate-800 font-mono tabular-nums">
                          {currentAchieved.toLocaleString('ar-SA')} ر.س
                        </span>
                        <span className="text-slate-400 font-mono tabular-nums">
                          الهدف: {c.target_amount.toLocaleString('ar-SA')} ر.س
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full transition-all"
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-bold">
                        <span>النسبة المحققة: {pct}%</span>
                        <span>المتبرعون: {donorCount}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDonateModal(c)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
                    >
                      <HeartHandshake className="w-3.5 h-3.5" />
                      <span>تسجيل تبرع حقيقي</span>
                    </button>

                    {canManage && (
                      <div className="flex items-center gap-1">
                        {/* زر التحكم السريع في تفعيل/إخفاء أزرار المشاركة الاجتماعية */}
                        <button
                          type="button"
                          onClick={() => handleToggleCampaignSocialShare(c)}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            c.show_social_share !== false
                              ? 'text-blue-600 hover:text-blue-800 hover:bg-blue-50'
                              : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'
                          }`}
                          title={
                            c.show_social_share !== false
                              ? 'أيقونات المشاركة الاجتماعية مفعلة على البطاقة (انقر للإخفاء)'
                              : 'أيقونات المشاركة الاجتماعية مخفية عن البطاقة (انقر للتفعيل)'
                          }
                        >
                          <Share2 className="w-4 h-4" />
                        </button>

                        {/* زر تخصيص وسم إغاثة عاجلة السريع */}
                        <button
                          type="button"
                          onClick={() => handleOpenBadgeModal(c)}
                          className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition cursor-pointer"
                          title="التحكم في وسم إغاثة عاجلة (إظهار، إخفاء، تعديل، حذف)"
                        >
                          <Tag className="w-4 h-4" />
                        </button>

                        {/* زر تعديل الحملة والوسم */}
                        <button
                          type="button"
                          onClick={() => handleOpenEditCampaign(c)}
                          className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          title="تعديل بيانات الحملة والوسم"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        {/* زر حذف الحملة */}
                        <button
                          type="button"
                          onClick={() => setCampaignToDelete(c)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="حذف الحملة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Modal: New / Edit Campaign */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4 animate-fadeIn">
          <div className="w-full max-w-xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-black text-slate-900">
                {editingCampaign ? 'تعديل بيانات الحملة والوسم' : 'إطلاق حملة اجتماعية جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الحملة *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: حملة كسوة الشتاء التنموية"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* نوع الحملة + الحالة */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">نوع الحملة</label>
                    <button
                      type="button"
                      onClick={() => setShowTypeManagerModal(true)}
                      className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      إدارة الخيارات ({campaignTypes.filter((t) => t.is_active).length})
                    </button>
                  </div>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CampaignType)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white focus:outline-none focus:border-blue-600"
                  >
                    {campaignTypes
                      .filter((t) => t.is_active)
                      .map((t) => (
                        <option key={t.id} value={t.slug}>
                          {t.name}
                        </option>
                      ))}
                    {dynamicCategories
                      .filter((c) => !campaignTypes.some((t) => t.slug === c.slug))
                      .map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name} ★
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الحالة</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CampaignStatus)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="active">نشطة</option>
                    <option value="upcoming">قادمة</option>
                    <option value="paused">متوقفة مؤقتاً</option>
                    <option value="completed">منتهية</option>
                  </select>
                </div>
              </div>

              {/* في حال اختيار "أخرى (يحددها الادمن)" أو نوع مخصص */}
              {type === 'other' && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-blue-900">
                    حدد نوع الحملة المخصص (اكتب الاسم المطلوب) *
                  </label>
                  <input
                    type="text"
                    required
                    value={customTypeLabel}
                    onChange={(e) => setCustomTypeLabel(e.target.value)}
                    placeholder="مثال: تفريج كربة، سلة غذائية..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-blue-300 bg-white font-bold focus:outline-none"
                  />
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* قسم التحكم الكامل في وسم "إغاثة عاجلة" والوسم الترويجي للبطاقة */}
              {/* ------------------------------------------------------------- */}
              <div className="p-4 bg-gradient-to-r from-rose-50/80 via-white to-amber-50/50 border border-rose-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-rose-600" />
                    <h4 className="text-xs font-black text-slate-900">
                      شارة ووسم البطاقة الترويجي (وسم "إغاثة عاجلة")
                    </h4>
                  </div>
                  <span className="text-[10px] text-slate-400">يظهر أعلى البطاقة</span>
                </div>

                {/* خيار الإظهار والإخفاء */}
                <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-800">
                    إظهار وسم "إغاثة عاجلة" / الوسم الترويجي على البطاقة
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showBadge}
                      onChange={(e) => setShowBadge(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-600"></div>
                  </label>
                </div>

                {/* حقل تعديل نص الوسم وحذفه */}
                {showBadge ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700">
                        نص الوسم الترويجي المعروض
                      </label>
                      {badgeLabel && (
                        <button
                          type="button"
                          onClick={() => setBadgeLabel('')}
                          className="text-[10px] text-rose-600 hover:underline cursor-pointer"
                        >
                          مسح النص / حذف الوسم
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={badgeLabel}
                        onChange={(e) => setBadgeLabel(e.target.value)}
                        placeholder="مثال: إغاثة عاجلة، فزعة، حملة طارئة..."
                        className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-rose-500 bg-white"
                      />
                    </div>

                    {/* خيارات ونماذج سريعة للوسم */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <span className="text-[10px] text-slate-400">خيارات شائعة:</span>
                      {['إغاثة عاجلة', 'حالة طارئة', 'نداء إنساني', 'فزعة مجتمعية', 'موسمية'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBadgeLabel(preset)}
                          className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    {/* معاينة حية لشكل الوسم على البطاقة */}
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                      <span className="text-[11px] text-slate-500">معاينة ظهور الوسم على البطاقة:</span>
                      {badgeLabel.trim() ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 font-mono shadow-2xs">
                          {badgeLabel.trim()}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">فارغ (لن تظهر أي شارة)</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    تم إخفاء هذا الوسم، ولن تظهر شارة "إغاثة عاجلة" على بطاقة هذه الحملة في الصفحة الرئيسية أو لوحة الإدارة.
                  </div>
                )}
              </div>

              {/* ------------------------------------------------------------- */}
              {/* قسم التحكم في أيقونات وسائل التواصل الاجتماعي (X، فيسبوك، واتساب، تلجرام) */}
              {/* ------------------------------------------------------------- */}
              <div className="p-4 bg-gradient-to-r from-blue-50/70 via-white to-indigo-50/50 border border-blue-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-black text-slate-900">
                      أيقونات المشاركة الاجتماعية (X · فيسبوك · واتساب · تلجرام)
                    </h4>
                  </div>
                  <span className="text-[10px] text-slate-400">على بطاقة الحملة</span>
                </div>

                <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">
                      إظهار أزرار المشاركة الاجتماعية أسفل البطاقة
                    </span>
                    <span className="text-[10px] text-slate-500">
                      تمكين الزوار من مشاركة الحملة مباشرة مع الرابط التلقائي المرفق
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showSocialShare}
                      onChange={(e) => setShowSocialShare(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">بيان الهدف والمبررات</label>
                <textarea
                  rows={2}
                  value={goalStatement}
                  onChange={(e) => setGoalStatement(e.target.value)}
                  placeholder="الهدف الميداني والإنساني للحملة..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* حقل رفع واختيار صورة الحملة */}
              <div>
                <ImageUploadField
                  label="صورة غلاف الحملة (اختياري)"
                  value={coverImage}
                  onChange={(url) => setCoverImage(url)}
                  helperText="اختر صورة معبرة عن الحملة من الهاتف أو الحاسوب (JPG, PNG, WebP)"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ المستهدف (ر.س) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المدة المقدرة</label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
                >
                  {editingCampaign ? 'حفظ التعديلات' : 'نشر الحملة'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal: Quick Badge Manager (تخصيص وسم إغاثة عاجلة السريع) */}
      {badgeModalCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">تخصيص وسم البطاقة (إغاثة عاجلة)</h3>
                  <p className="text-[11px] text-slate-500 line-clamp-1">{badgeModalCampaign.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBadgeModalCampaign(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* خيار إظهار / إخفاء */}
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-xs font-bold text-slate-900 block">إظهار الوسم على البطاقة</span>
                  <span className="text-[10px] text-slate-500">في الصفحة الرئيسية ولوحة الإدارة</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={badgeQuickShow}
                    onChange={(e) => setBadgeQuickShow(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-600"></div>
                </label>
              </div>

              {/* تعديل نص الوسم */}
              {badgeQuickShow ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نص الوسم الترويجي (مثال: إغاثة عاجلة)
                  </label>
                  <input
                    type="text"
                    value={badgeQuickText}
                    onChange={(e) => setBadgeQuickText(e.target.value)}
                    placeholder="مثال: إغاثة عاجلة"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:border-rose-500"
                  />

                  {/* المعاينة */}
                  <div className="mt-3 p-3 bg-rose-50/60 rounded-xl border border-rose-200 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-slate-600">المعاينة الحالية:</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                      {badgeQuickText.trim() || 'إغاثة عاجلة'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800">
                  سيتم إخفاء الوسم بالكامل ولن يظهر على بطاقة هذه الحملة.
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleDeleteBadgeDirectly}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 hover:underline cursor-pointer"
                >
                  حذف الوسم نهائياً
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBadgeModalCampaign(null)}
                    className="px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveQuickBadge}
                    className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition cursor-pointer"
                  >
                    حفظ وتطبيق
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Modal: Campaign Types Manager (إدارة وتوسيع خيارات أنواع الحملات) */}
      {showTypeManagerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4 animate-fadeIn">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">إدارة وتوسيع خيارات "نوع الحملة"</h3>
                  <p className="text-[11px] text-slate-500">
                    التحكم الكامل بالقائمة المنسدلة: إظهار، إخفاء، إضافة، تعديل، وحذف الخيارات.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTypeManagerModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* إضافة خيار جديد */}
              <form onSubmit={handleAddNewType} className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2">
                <label className="block text-xs font-bold text-blue-900">
                  + إضافة خيار نوع حملة جديد إلى القائمة
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={newTypeName}
                    onChange={(e) => setNewTypeName(e.target.value)}
                    placeholder="مثال: إطعام مسكين، زكاة مال، كسوة شتاء..."
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-blue-300 bg-white font-bold focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shrink-0"
                  >
                    إضافة
                  </button>
                </div>
              </form>

              {/* قائمة الخيارات الحالية */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 px-1">
                  <span>الخيارات المتاحة حالياً ({campaignTypes.length})</span>
                  <button
                    type="button"
                    onClick={() => setConfirmResetTypes(true)}
                    className="text-[10px] text-slate-400 hover:text-slate-600 flex items-center gap-1 cursor-pointer"
                    title="استعادة الافتراضيات"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>استعادة الافتراضيات</span>
                  </button>
                </div>

                {confirmResetTypes && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-amber-900">تأكيد استعادة أنواع الحملات الافتراضية؟</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmResetTypes(false)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCampaignTypes(DEFAULT_CAMPAIGN_TYPES);
                          localStorage.setItem('al_ijtimaiah_p2_campaign_types', JSON.stringify(DEFAULT_CAMPAIGN_TYPES));
                          setConfirmResetTypes(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                      >
                        تأكيد
                      </button>
                    </div>
                  </div>
                )}

                {confirmDeleteType && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-rose-900">تأكيد حذف «{confirmDeleteType.name}»؟</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteType(null)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={executeDeleteType}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                )}

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl bg-white">
                  {campaignTypes.map((t) => (
                    <div
                      key={t.id}
                      className={`p-3 flex items-center justify-between gap-2 transition ${
                        t.is_active ? 'bg-white' : 'bg-slate-50 opacity-60'
                      }`}
                    >
                      {editingTypeId === t.id ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="text"
                            value={editingTypeName}
                            onChange={(e) => setEditingTypeName(e.target.value)}
                            className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-blue-400 font-bold"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditType(t.id)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                            title="حفظ"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTypeId(null)}
                            className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                            title="إلغاء"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{t.name}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              t.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                            }`}>
                              {t.is_active ? 'مفعّل في القائمة' : 'مخفي'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            {/* زر الإظهار / الإخفاء */}
                            <button
                              type="button"
                              onClick={() => handleToggleType(t.id)}
                              className={`p-1.5 rounded-lg transition cursor-pointer ${
                                t.is_active
                                  ? 'text-slate-600 hover:bg-slate-100'
                                  : 'text-emerald-700 hover:bg-emerald-50'
                              }`}
                              title={t.is_active ? 'إخفاء من قائمة إنشاء الحملة' : 'إظهار في قائمة إنشاء الحملة'}
                            >
                              {t.is_active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>

                            {/* زر التعديل */}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTypeId(t.id);
                                setEditingTypeName(t.name);
                              }}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                              title="تعديل مسمى نوع الحملة"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>

                            {/* زر الحذف */}
                            <button
                              type="button"
                              onClick={() => handleDeleteType(t.id, t.name)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              title="حذف هذا النوع"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowTypeManagerModal(false)}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl transition cursor-pointer"
                >
                  إغلاق وحفظ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Modal: Quick Real Donation Registration */}
      {showDonateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4 animate-fadeIn">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl text-right">
            <h3 className="text-sm font-bold text-slate-900 mb-2">تسجيل تبرع حقيقي للحملة</h3>
            <p className="text-xs text-slate-500 mb-4">{showDonateModal.title}</p>

            <form onSubmit={handleConfirmDonation} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المتبرع (أو فاعل خير)</label>
                <input
                  type="text"
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="فاعل خير"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">مبلغ التبرع (ر.س) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={donateAmount}
                  onChange={(e) => setDonateAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono font-bold text-emerald-700"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition cursor-pointer"
                >
                  تأكيد وقيد التبرع
                </button>
                <button
                  type="button"
                  onClick={() => setShowDonateModal(null)}
                  className="px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Modal: Confirmation for Deleting Campaign */}
      <ConfirmationModal
        isOpen={Boolean(campaignToDelete)}
        title="تأكيد حذف الحملة"
        message={`هل أنت متأكد من حذف الحملة "${campaignToDelete?.title}" بشكل نهائي؟ سيتم إزالة الحملة وتنظيف المرفقات المرتبطة وتحديث الواجهة بشكل فوري.`}
        confirmLabel="نعم، حذف الحملة"
        cancelLabel="إلغاء"
        variant="danger"
        loading={isDeletingCampaign}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!isDeletingCampaign) setCampaignToDelete(null);
        }}
      />

      {/* 8. Toast Feedback Notification */}
      {feedback && (
        <div
          className={`fixed bottom-6 left-6 z-50 max-w-md p-4 rounded-2xl shadow-xl flex items-center gap-3 transition-all animate-fadeIn ${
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
