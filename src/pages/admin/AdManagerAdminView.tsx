/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة محرك الإعلانات الداخلي والتحليلات - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Megaphone,
  Plus,
  BarChart2,
  Eye,
  EyeOff,
  MousePointer,
  Trash2,
  Edit2,
  Calendar,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  X,
  Video,
  Code2,
  Image as ImageIcon,
  Loader2,
  Building2,
  Phone,
  Info,
} from 'lucide-react';
import { adEngine, ADS_UPDATED_EVENT } from '../../services/ad_engine';
import { Advertisement, AdPlacement, AdType } from '../../types/phase3';
import { EmptyState } from '../../components/EmptyState';
import { ImageUploadField } from '../../components/ImageUploadField';

type AdCategory = 'awareness' | 'partnership' | 'campaign_sponsor' | 'service';

const getTodayIso = () => new Date().toISOString().split('T')[0];
const getDefaultEndIso = () => new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

export const AdManagerAdminView: React.FC = () => {
  const [ads, setAds] = useState<Advertisement[]>(() => adEngine.getAds());
  const [showModal, setShowModal] = useState(false);
  const [editingAd, setEditingAd] = useState<Advertisement | null>(null);
  const [adToDelete, setAdToDelete] = useState<Advertisement | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [type, setType] = useState<AdType>('image');
  const [placement, setPlacement] = useState<AdPlacement>('top_header');
  const [adCategory, setAdCategory] = useState<AdCategory>('awareness');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [sandboxHtml, setSandboxHtml] = useState('');
  const [priority, setPriority] = useState(5);
  const [skipSeconds, setSkipSeconds] = useState(5);
  const [frequencyCap, setFrequencyCap] = useState(3);
  const [isActive, setIsActive] = useState(true);
  const [startDate, setStartDate] = useState(getTodayIso);
  const [endDate, setEndDate] = useState(getDefaultEndIso);
  const [advertiserName, setAdvertiserName] = useState('');
  const [advertiserPhone, setAdvertiserPhone] = useState('');

  const loadData = useCallback(() => {
    setAds(adEngine.getAds());
  }, []);

  const handleSync = useCallback(async (showFeedback = false) => {
    setIsSyncing(true);
    try {
      await adEngine.syncFromSupabase();
      loadData();
      if (showFeedback) {
        setSaveMessage({ type: 'success', text: 'تمت مزامنة سجل الإعلانات والتحليلات مع قاعدة البيانات بنجاح.' });
      }
    } catch {
      if (showFeedback) {
        setSaveMessage({ type: 'error', text: 'تعذر التحديث من الخادم حالياً؛ يتم عرض السجل المحفوظ محلياً.' });
      }
    } finally {
      setIsSyncing(false);
    }
  }, [loadData]);

  useEffect(() => {
    loadData();
    handleSync(false);

    const handleAdsUpdated = () => {
      loadData();
    };

    window.addEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
    window.addEventListener('online', handleAdsUpdated);
    return () => {
      window.removeEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
      window.removeEventListener('online', handleAdsUpdated);
    };
  }, [loadData, handleSync]);

  useEffect(() => {
    if (!saveMessage) return;
    const timer = window.setTimeout(() => setSaveMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [saveMessage]);

  const handleOpenAdd = () => {
    setEditingAd(null);
    setFormError(null);
    setTitle('');
    setType('image');
    setPlacement('top_header');
    setAdCategory('awareness');
    setImageUrl('');
    setVideoUrl('');
    setTargetUrl('');
    setSandboxHtml('');
    setPriority(5);
    setSkipSeconds(5);
    setFrequencyCap(3);
    setIsActive(true);
    setStartDate(getTodayIso());
    setEndDate(getDefaultEndIso());
    setAdvertiserName('');
    setAdvertiserPhone('');
    setShowModal(true);
  };

  const handleOpenEdit = (ad: Advertisement) => {
    setEditingAd(ad);
    setFormError(null);
    setTitle(ad.title || '');
    setType(ad.type || 'image');
    setPlacement(ad.placement || 'top_header');
    setAdCategory((ad.ad_type as AdCategory) || 'awareness');
    setImageUrl(ad.image_url || '');
    setVideoUrl(ad.video_url || '');
    setTargetUrl(ad.target_url || '');
    setSandboxHtml(ad.sandbox_html || '');
    setPriority(ad.priority || 5);
    setSkipSeconds(ad.skip_seconds ?? 5);
    setFrequencyCap(ad.frequency_cap_per_user ?? 3);
    setIsActive(ad.is_active !== false);
    setStartDate(ad.start_date || getTodayIso());
    setEndDate(ad.end_date || getDefaultEndIso());
    setAdvertiserName(ad.advertiser_name || '');
    setAdvertiserPhone(ad.advertiser_phone || '');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('يرجى إدخال عنوان الإعلان.');
      return;
    }

    if (type === 'image' && placement !== 'ticker' && !imageUrl.trim()) {
      setFormError('يرجى رفع صورة الإعلان أو إدخال رابط الصورة.');
      return;
    }

    if (type === 'video' && !videoUrl.trim()) {
      setFormError('يرجى إدخال رابط الفيديو (YouTube أو رابط MP4 مباشر).');
      return;
    }

    if (type === 'html_sandbox' && !sandboxHtml.trim()) {
      setFormError('يرجى إدخال كود HTML المعزول للإعلان.');
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      setFormError('تاريخ الانتهاء يجب أن يكون مساوياً لتاريخ البدء أو بعده.');
      return;
    }

    setIsSaving(true);
    try {
      const result = await adEngine.saveAdAsync({
        id: editingAd ? editingAd.id : undefined,
        title: cleanTitle,
        type,
        placement,
        ad_type: adCategory,
        image_url: imageUrl.trim(),
        video_url: videoUrl.trim(),
        target_url: targetUrl.trim(),
        sandbox_html: sandboxHtml,
        priority: Math.max(1, Math.min(10, Number(priority) || 5)),
        skip_seconds: Math.max(0, Math.min(60, Number(skipSeconds) || 0)),
        frequency_cap_per_user: Math.max(1, Math.min(100, Number(frequencyCap) || 3)),
        is_active: isActive,
        start_date: startDate || getTodayIso(),
        end_date: endDate || getDefaultEndIso(),
        advertiser_name: advertiserName.trim(),
        advertiser_phone: advertiserPhone.trim(),
      });

      setShowModal(false);
      loadData();

      if (result.cloudSynced) {
        setSaveMessage({
          type: 'success',
          text: editingAd ? 'تم تحديث الإعلان وحفظه في قاعدة البيانات بنجاح.' : 'تم إنشاء الإعلان وحفظه في قاعدة البيانات بنجاح.',
        });
      } else {
        setSaveMessage({
          type: 'error',
          text: result.error
            ? `تم حفظ الإعلان محلياً، وتعذرت المزامنة المباشرة (${result.error}) — تمت جدولته للمزامنة التلقائية.`
            : 'تم حفظ الإعلان محلياً وسيتم رفعه تلقائياً عند توفر الاتصال بقاعدة البيانات.',
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!adToDelete) return;
    const target = adToDelete;
    setDeletingId(target.id);
    try {
      const res = await adEngine.deleteAdAsync(target.id);
      setAdToDelete(null);
      loadData();
      if (res.cloudSynced) {
        setSaveMessage({ type: 'success', text: `تم حذف الإعلان "${target.title}" ونقله إلى سلة المحذوفات بنجاح.` });
      } else {
        setSaveMessage({
          type: 'error',
          text: `تم إخفاء وحذف "${target.title}" محلياً، وسيتم تأكيد الحذف السحابي عند استقرار الاتصال.`,
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggle = async (ad: Advertisement) => {
    setTogglingId(ad.id);
    try {
      const res = await adEngine.toggleAdStatusAsync(ad.id);
      loadData();
      setSaveMessage({
        type: 'success',
        text: res.is_active ? `تم إظهار وتفعيل الإعلان "${ad.title}".` : `تم إخفاء الإعلان "${ad.title}" مؤقتاً.`,
      });
    } finally {
      setTogglingId(null);
    }
  };

  const placementLabels: Record<AdPlacement, string> = {
    top_header: 'أعلى الرأس (Header Top)',
    ticker: 'شريط الأخبار العاجلة (Ticker)',
    in_feed_projects: 'بين المشاريع (In-Feed Projects)',
    between_sections: 'فاصل المنبر (Between Sections)',
    sponsored_market: 'بطاقة ممولة في السوق (Sponsored Market)',
    floating_widget: 'إعلان عائم ثابت (Sticky Floating)',
    interstitial_video: 'فيديو منبر الاجتماعية (أول بطاقة)',
    inline_content: 'داخل الأقسام والمحتوى (سابق)',
    bottom_footer: 'أسفل التذييل (سابق)',
  };

  const getRecommendedSizeHint = (currentPlacement: AdPlacement, currentType: AdType): string => {
    if (currentPlacement === 'ticker') {
      return 'موضع نصي مدمج في شريط الأخبار العاجلة بدون صورة (يتم عرض عنوان الإعلان ورابط التوجيه فقط).';
    }
    if (currentPlacement === 'top_header') {
      return 'المقاس الموصى به: 728×90 للحاسوب و 320×50 للجوال.';
    }
    if (currentPlacement === 'in_feed_projects' || currentPlacement === 'inline_content') {
      return 'المقاس الموصى به: 1200×628 أو 600×400 متناسق مع بطاقات المشاريع والمبادرات.';
    }
    if (currentPlacement === 'between_sections' || currentPlacement === 'bottom_footer') {
      return 'المقاس الموصى به: 970×250 للحاسوب و 320×100 للجوال.';
    }
    if (currentPlacement === 'sponsored_market') {
      return 'المقاس الموصى به: 800×600 متوافق مع بطاقة المنتج في سوق الاجتماعية.';
    }
    if (currentPlacement === 'floating_widget') {
      return 'المقاس الموصى به: 320×50 للجوال و 728×90 للحاسوب (شريط رفيع عائم أسفل الشاشة).';
    }
    if (currentPlacement === 'interstitial_video' || currentType === 'video') {
      return 'المقاس الموصى به للصورة المصغرة: 1280×720 (نسبة 16:9) — يُعرض كأول بطاقة في قسم فيديو بمنبر الاجتماعية.';
    }
    return 'المقاس الموصى به: 1200×628 بدقة عالية وتنسيق متجاوب.';
  };

  const categoryLabels: Record<AdCategory, string> = {
    awareness: 'توعوي / مجتمعي',
    partnership: 'شراكة استراتيجية',
    campaign_sponsor: 'رعاية حملة',
    service: 'خدمة مجتمعية',
  };

  const totalImpressions = ads.reduce((sum, a) => sum + (a.impressions_count || 0), 0);
  const totalClicks = ads.reduce((sum, a) => sum + (a.clicks_count || 0), 0);
  const avgCtr =
    totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(2) : '0.00';

  const getTypeBadge = (adType: AdType) => {
    if (adType === 'image') {
      return { label: 'صورة / بانر', icon: ImageIcon, cls: 'text-blue-700 bg-blue-50 border-blue-200' };
    }
    if (adType === 'video') {
      return { label: 'فيديو تفاعلي', icon: Video, cls: 'text-purple-700 bg-purple-50 border-purple-200' };
    }
    return { label: 'Sandbox HTML', icon: Code2, cls: 'text-amber-700 bg-amber-50 border-amber-200' };
  };

  return (
    <div className="space-y-5 sm:space-y-6 text-right w-full max-w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
              محرك الإعلانات الداخلي والتحليلات
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            إدارة الحملات الإعلانية المعتمدة، النوافذ البينية، الشفرات المعزولة، وتتبع مرات الظهور والنقر الفعلي.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleSync(true)}
            disabled={isSyncing}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer disabled:opacity-60"
            title="تحديث ومزامنة الإعلانات"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
            <span className="hidden xs:inline sm:inline">مزامنة</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>إنشاء إعلان جديد</span>
          </button>
        </div>
      </div>

      {/* Save / Action Feedback Banner */}
      {saveMessage && (
        <div
          className={`flex items-start sm:items-center justify-between gap-3 p-3.5 rounded-2xl border text-xs font-bold ${
            saveMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            {saveMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <span className="leading-relaxed break-words">{saveMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveMessage(null)}
            className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Analytics Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-400 block mb-1">إجمالي مرات الظهور</span>
            <strong className="text-xl font-black text-slate-900 font-mono tabular-nums">
              {totalImpressions.toLocaleString('ar-SA')}
            </strong>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Eye className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-400 block mb-1">إجمالي النقرات</span>
            <strong className="text-xl font-black text-emerald-700 font-mono tabular-nums">
              {totalClicks.toLocaleString('ar-SA')}
            </strong>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <MousePointer className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-400 block mb-1">متوسط معدل النقر (CTR)</span>
            <strong className="text-xl font-black text-amber-700 font-mono tabular-nums" dir="ltr">
              {avgCtr}%
            </strong>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <BarChart2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Scheduled Ads List & Table */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
          <h3 className="text-sm font-bold text-slate-900">سجل الإعلانات المجدولة ({ads.length})</h3>
          <span className="text-[11px] text-slate-400 font-medium">نظام عزل وحماية معتمد</span>
        </div>

        {ads.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="لا توجد إعلانات مسجلة حالياً"
            description="يمكنك إنشاء إعلان جديد بنوع صورة أو فيديو أو شفرة Sandbox معزولة."
            actionText="إنشاء أول إعلان"
            onAction={handleOpenAdd}
            className="py-12 px-4"
          />
        ) : (
          <>
            {/* Mobile Cards View (100% Responsive on Phones) */}
            <div className="md:hidden divide-y divide-slate-100">
              {ads.map((ad) => {
                const ctr =
                  ad.impressions_count > 0
                    ? ((ad.clicks_count / ad.impressions_count) * 100).toFixed(2)
                    : '0.00';
                const badge = getTypeBadge(ad.type);
                const BadgeIcon = badge.icon;

                return (
                  <div key={ad.id} className="p-4 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {ad.type === 'image' && ad.image_url ? (
                          <img
                            src={ad.image_url}
                            alt={ad.title}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png';
                            }}
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                            <BadgeIcon className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-black text-slate-900 leading-snug break-words">
                            {ad.title}
                          </h4>
                          {ad.target_url && (
                            <a
                              href={ad.target_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              dir="ltr"
                              className="text-[11px] text-blue-600 hover:underline flex items-center gap-1 truncate mt-0.5"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">{ad.target_url}</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 border ${
                          ad.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {ad.is_active ? 'نشط وظاهر' : 'مخفي'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-lg border ${badge.cls}`}>
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badge.label}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                        {placementLabels[ad.placement] || ad.placement}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-semibold">
                        الأولوية: {ad.priority}/10
                      </span>
                    </div>

                    {(ad.advertiser_name || ad.advertiser_phone) && (
                      <div className="flex flex-wrap items-center gap-3 px-2.5 py-2 rounded-xl bg-amber-50/70 border border-amber-200/70 text-[11px] text-amber-950">
                        {ad.advertiser_name && (
                          <span className="inline-flex items-center gap-1 font-bold">
                            <Building2 className="w-3 h-3 text-amber-600" />
                            <span>{ad.advertiser_name}</span>
                          </span>
                        )}
                        {ad.advertiser_phone && (
                          <span className="inline-flex items-center gap-1 font-mono font-bold" dir="ltr">
                            <Phone className="w-3 h-3 text-amber-600" />
                            <span>{ad.advertiser_phone}</span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
                      <div className="text-slate-600">
                        <span className="text-slate-400 block text-[10px]">فترة العرض</span>
                        <span className="font-mono font-bold block" dir="ltr">
                          {ad.start_date} → {ad.end_date}
                        </span>
                      </div>
                      <div className="text-slate-700">
                        <span className="text-slate-400 block text-[10px]">التحليلات</span>
                        <span className="font-mono font-bold">
                          {ad.impressions_count} ظهور • {ad.clicks_count} نقرة ({ctr}%)
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleToggle(ad)}
                        disabled={togglingId === ad.id}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          ad.is_active
                            ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        }`}
                      >
                        {ad.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{ad.is_active ? 'إخفاء' : 'إظهار'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(ad)}
                        className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdToDelete(ad)}
                        className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="p-4 font-bold">الإعلان</th>
                    <th className="p-4 font-bold">النوع والموضع</th>
                    <th className="p-4 font-bold">الجدولة</th>
                    <th className="p-4 font-bold">الأولوية</th>
                    <th className="p-4 font-bold">الظهور والنقر</th>
                    <th className="p-4 font-bold">الحالة</th>
                    <th className="p-4 font-bold text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ads.map((ad) => {
                    const ctr =
                      ad.impressions_count > 0
                        ? ((ad.clicks_count / ad.impressions_count) * 100).toFixed(2)
                        : '0.00';
                    const badge = getTypeBadge(ad.type);
                    const BadgeIcon = badge.icon;

                    return (
                      <tr key={ad.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-4 font-bold text-slate-900">
                          <div className="flex items-center gap-3">
                            {ad.type === 'image' && ad.image_url ? (
                              <img
                                src={ad.image_url}
                                alt={ad.title}
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png';
                                }}
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                                <BadgeIcon className="w-4 h-4" />
                              </div>
                            )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate max-w-[220px]">{ad.title}</div>
                            {ad.target_url && (
                              <a
                                href={ad.target_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                dir="ltr"
                                className="text-[10px] text-blue-600 block hover:underline truncate max-w-[220px]"
                              >
                                {ad.target_url}
                              </a>
                            )}
                            {(ad.advertiser_name || ad.advertiser_phone) && (
                              <div className="text-[10px] text-amber-800 font-semibold mt-0.5 flex flex-wrap items-center gap-2">
                                {ad.advertiser_name && (
                                  <span className="inline-flex items-center gap-1">
                                    <Building2 className="w-3 h-3 text-amber-600" />
                                    <span>{ad.advertiser_name}</span>
                                  </span>
                                )}
                                {ad.advertiser_phone && (
                                  <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                                    <Phone className="w-3 h-3 text-amber-600" />
                                    <span>{ad.advertiser_phone}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-slate-600">
                        <span className={`font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 mb-1 ${badge.cls}`}>
                          <BadgeIcon className="w-3 h-3" />
                          <span>{badge.label}</span>
                        </span>
                        <div className="text-[10px] text-slate-500">{placementLabels[ad.placement] || ad.placement}</div>
                      </td>
                        <td className="p-4 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                          من: {ad.start_date} <br />
                          إلى: {ad.end_date}
                        </td>
                        <td className="p-4 text-slate-800 font-bold whitespace-nowrap">{ad.priority} / 10</td>
                        <td className="p-4 text-slate-700 font-mono text-[11px] whitespace-nowrap">
                          ظهور: {ad.impressions_count} <br />
                          نقرات: {ad.clicks_count} ({ctr}%)
                        </td>
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => handleToggle(ad)}
                            disabled={togglingId === ad.id}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer inline-flex items-center gap-1 transition ${
                              ad.is_active
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            {ad.is_active ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            <span>{ad.is_active ? 'نشط' : 'مخفي'}</span>
                          </button>
                        </td>
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggle(ad)}
                              disabled={togglingId === ad.id}
                              title={ad.is_active ? 'إخفاء الإعلان' : 'إظهار الإعلان'}
                              className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg cursor-pointer transition"
                            >
                              {ad.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(ad)}
                              title="تعديل الإعلان"
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer transition"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setAdToDelete(ad)}
                              title="حذف الإعلان"
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modal Add/Edit */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h3 className="text-base font-black text-slate-900">
                {editingAd ? 'تعديل الإعلان' : 'إنشاء إعلان جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">عنوان الإعلان *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="أدخل عنوان الحملة أو الإعلان..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">نوع الإعلان *</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as AdType)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                  >
                    <option value="image">صورة / بانر</option>
                    <option value="video">فيديو تفاعلي</option>
                    <option value="html_sandbox">شفرة معزولة (HTML Sandbox)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">موضع العرض *</label>
                  <select
                    value={placement}
                    onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                  >
                    <option value="top_header">أعلى الرأس (Header Top)</option>
                    <option value="ticker">شريط الأخبار العاجلة (Ticker)</option>
                    <option value="in_feed_projects">بين المشاريع (In-Feed Projects)</option>
                    <option value="between_sections">فاصل المنبر (Between Sections)</option>
                    <option value="sponsored_market">بطاقة ممولة في السوق (Sponsored Market)</option>
                    <option value="floating_widget">إعلان عائم ثابت (Sticky Floating)</option>
                    <option value="interstitial_video">فيديو منبر الاجتماعية (أول بطاقة)</option>
                    {(placement === 'inline_content' || placement === 'bottom_footer') && (
                      <option value={placement}>{placementLabels[placement]}</option>
                    )}
                  </select>
                </div>
              </div>

              {type === 'image' && (
                <div className="space-y-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  {placement === 'ticker' ? (
                    <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                      <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{getRecommendedSizeHint(placement, type)}</span>
                    </div>
                  ) : (
                    <>
                      <ImageUploadField
                        label="رفع صورة الإعلان (Upload Image - التخزين السحابي)"
                        value={imageUrl}
                        onChange={(url) => setImageUrl(url)}
                        helperText="ارفع الصورة مباشرة إلى التخزين السحابي أو الصق الرابط المباشر أدناه."
                      />
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">رابط الصورة *</label>
                        <input
                          type="text"
                          value={imageUrl}
                          onChange={(e) => setImageUrl(e.target.value)}
                          placeholder="https://... أو رابط الصورة المباشر"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-[11px]"
                          dir="ltr"
                        />
                      </div>
                      <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-blue-50/90 border border-blue-200/80 text-[11px] font-bold text-blue-900">
                        <Info className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                        <span>{getRecommendedSizeHint(placement, type)}</span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {type === 'video' && (
                <div className="space-y-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">رابط الفيديو (YouTube أو MP4) *</label>
                    <input
                      type="text"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=... أو https://.../video.mp4"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-[11px]"
                      dir="ltr"
                    />
                  </div>
                  <ImageUploadField
                    label="رفع صورة مصغرة للفيديو (اختياري)"
                    value={imageUrl}
                    onChange={(url) => setImageUrl(url)}
                    helperText="ارفع الغلاف من جهازك أو الصق الرابط أدناه."
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">رابط الصورة المصغرة</label>
                      <input
                        type="text"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-[11px]"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">ثواني قبل التخطي (Skip)</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={skipSeconds}
                        onChange={(e) => setSkipSeconds(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-blue-50/90 border border-blue-200/80 text-[11px] font-bold text-blue-900">
                    <Info className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                    <span>{getRecommendedSizeHint(placement, type)}</span>
                  </div>
                </div>
              )}

              {type === 'html_sandbox' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">كود HTML المعزول (Sandbox) *</label>
                  <textarea
                    rows={4}
                    value={sandboxHtml}
                    onChange={(e) => setSandboxHtml(e.target.value)}
                    placeholder="<div style='...'>كود الإعلان</div>"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-[11px]"
                    dir="ltr"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">رابط التوجيه عند النقر (Target URL)</label>
                <input
                  type="text"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://example.org أو /transparency"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono text-[11px]"
                  dir="ltr"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">تصنيف الحملة</label>
                  <select
                    value={adCategory}
                    onChange={(e) => setAdCategory(e.target.value as AdCategory)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                  >
                    {Object.entries(categoryLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">حد التكرار لكل زائر (بالجلسة)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={frequencyCap}
                    onChange={(e) => setFrequencyCap(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الأولوية (1 - 10)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>تاريخ البدء</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>تاريخ الانتهاء</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              {/* بيانات المعلن الخاصة بالإدارة فقط - لا تظهر للزوار */}
              <div className="space-y-3 p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-slate-800 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-amber-600" />
                    <span>بيانات المعلن</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200">
                    خاصة بالإدارة فقط — لا تظهر للزوار
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">اسم الجهة المعلنة</label>
                    <input
                      type="text"
                      value={advertiserName}
                      onChange={(e) => setAdvertiserName(e.target.value)}
                      placeholder="اسم الجهة أو الشركة المعلنة..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">رقم الواتساب / الهاتف</label>
                    <input
                      type="tel"
                      value={advertiserPhone}
                      onChange={(e) => setAdvertiserPhone(e.target.value)}
                      placeholder="96777XXXXXXX أو 05XXXXXXXX"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-[11px]"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">تفعيل الإعلان وإظهاره للزوار</span>
                  <span className="text-[10px] text-slate-500">يمكنك إخفاء الإعلان مؤقتاً دون حذفه من السجل.</span>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-blue-700 rounded cursor-pointer shrink-0"
                />
              </label>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={isSaving}
                  className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl text-white bg-blue-700 hover:bg-blue-800 font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingAd ? 'حفظ التعديلات' : 'حفظ الإعلان'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Professional React Delete Confirmation Modal */}
      {adToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ad-delete-dialog-title"
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="ad-delete-dialog-title" className="text-base font-black text-slate-900">
                  تأكيد حذف الإعلان
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  هل أنت متأكد من حذف الإعلان{' '}
                  <strong className="text-slate-900">"{adToDelete.title}"</strong>؟ سيتم إيقافه فوراً ونقله إلى سلة المحذوفات.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAdToDelete(null)}
                disabled={Boolean(deletingId)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={Boolean(deletingId)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>تأكيد الحذف</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
