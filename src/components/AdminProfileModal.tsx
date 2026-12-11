/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * نافذة الحساب الشخصي وسجل النشاط الموحد (Profile & Activity Dashboard Modal)
 * متوافقة 100% مع تجربة المستخدم والهواتف الذكية وشاشات سطح المكتب
 * الهوية الرسمية: الاجتماعية | كحلي ملكي (#0956e8) + ذهبي (#c59b27 / #e5b842) — بدون أي لون أخضر
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  User,
  Mail,
  Phone,
  Lock,
  X,
  CheckCircle2,
  AlertCircle,
  Shield,
  Upload,
  Link as LinkIcon,
  RotateCcw,
  Sparkles,
  Loader2,
  ClipboardList,
  HeartHandshake,
  Award,
  Printer,
  Clock,
  RefreshCw,
  FileText,
} from 'lucide-react';
import { authService } from '../services/auth';
import { dbService, resolvePlatformLogo } from '../services/db';
import { dbPhase2 } from '../services/db_phase2';
import { validateEmail } from '../utils/emailValidator';
import {
  filterUserActivityPayload,
  resolveEnabledProfilePortals,
} from '../utils/userProfileHelpers';
import {
  VolunteerCertificateModal,
  VolunteerCertificateRecord,
} from './VolunteerCertificateModal';
import { MediaUploadProgressBar } from './MediaUploadProgressBar';
import type { UploadProgressInfo } from '../utils/mediaProcessing';

interface AdminProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated?: () => void;
}

type ProfileTab = 'account' | 'requests' | 'donations' | 'volunteers';

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  new: { label: 'جديد', className: 'bg-blue-50 text-[#0956e8] border-blue-200' },
  pending: { label: 'قيد المراجعة', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_progress: { label: 'قيد المعالجة', className: 'bg-blue-50 text-[#0956e8] border-blue-200' },
  accepted: { label: 'مقبول', className: 'bg-blue-50 text-[#0956e8] border-blue-200' },
  approved: { label: 'معتمد', className: 'bg-blue-50 text-[#0956e8] border-blue-200' },
  completed: { label: 'مكتمل وموثق', className: 'bg-amber-50 text-[#8a6810] border-[#c59b27]/40' },
  confirmed: { label: 'مؤكد ومعتمد', className: 'bg-amber-50 text-[#8a6810] border-[#c59b27]/40' },
  resolved: { label: 'تمت المعالجة', className: 'bg-amber-50 text-[#8a6810] border-[#c59b27]/40' },
  closed: { label: 'مغلق', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  rejected: { label: 'مرفوض', className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

function getStatusBadge(status?: string) {
  const key = String(status || 'pending').toLowerCase();
  return STATUS_BADGE_MAP[key] || { label: status || 'قيد المتابعة', className: 'bg-slate-100 text-slate-700 border-slate-200' };
}

export const AdminProfileModal: React.FC<AdminProfileModalProps> = ({
  isOpen,
  onClose,
  onProfileUpdated,
}) => {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>('account');
  const authState = authService.getState();
  const currentUser = authState.user;

  const [fullName, setFullName] = useState(currentUser?.full_name || 'مستخدم المنصة');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const defaultPlatformLogo = resolvePlatformLogo(dbService.getSettings()?.value?.logo_url);
  const [avatarUrl, setAvatarUrl] = useState(resolvePlatformLogo(currentUser?.avatar_url, defaultPlatformLogo));
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState<UploadProgressInfo | null>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // بيانات النشاط الشخصي الفعلية من Supabase والمخزن المؤقت للمستخدم المسجل فقط
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [activityData, setActivityData] = useState(() =>
    currentUser
      ? filterUserActivityPayload(
          {
            serviceRequests: dbPhase2.getServiceRequests(),
            volunteerApplications: dbPhase2.getVolunteerApplications(),
            donations: dbPhase2.getDonations(),
            volunteerProfiles: dbPhase2.getVolunteerProfiles(),
            volunteerCertificates: dbPhase2.getVolunteerCertificates(),
            volunteerHours: dbPhase2.getVolunteerHours(),
            volunteerPoints: dbPhase2.getVolunteerPoints(),
            volunteerOpportunities: dbPhase2.getVolunteerOpportunities(),
          },
          currentUser
        )
      : {
          serviceRequests: [],
          volunteerApplications: [],
          donations: [],
          volunteerCertificates: [],
          volunteerHours: [],
          volunteerPoints: [],
          totalHours: 0,
          totalPoints: 0,
        }
  );
  const [previewCertificate, setPreviewCertificate] = useState<VolunteerCertificateRecord | null>(null);

  const settingsVal = dbService.getSettings()?.value;
  const headerMenu = dbService.getMenuByLocation('header');
  const enabledPortals = useMemo(
    () => resolveEnabledProfilePortals(settingsVal, headerMenu?.items),
    [settingsVal, headerMenu]
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadPersonalActivity = useCallback(async () => {
    const user = authService.getState().user;
    if (!user) return;
    setLoadingActivity(true);
    try {
      const fresh = await dbPhase2.fetchCurrentUserActivityAsync(user);
      setActivityData(fresh);
    } finally {
      setLoadingActivity(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      const user = authService.getState().user;
      setFullName(user?.full_name || 'مستخدم المنصة');
      setEmail(user?.email || '');
      setPhone(user?.phone || '');
      const platformLogo = resolvePlatformLogo(dbService.getSettings()?.value?.logo_url);
      setAvatarUrl(resolvePlatformLogo(user?.avatar_url, platformLogo));
      setAvatarFile(null);
      setCustomUrl('');
      setShowUrlInput(false);
      setNewPassword('');
      setConfirmPassword('');
      setErrorMsg('');
      setSuccessMsg('');
      setActiveTab('account');
      void loadPersonalActivity();

      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen, loadPersonalActivity]);

  // إغلاق النافذة بزر Escape فقط عندما لا تكون نافذة الشهادة مفتوحة فوقها
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !previewCertificate) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, previewCertificate]);

  if (!isOpen || !mounted) return null;

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMsg('حجم ملف الصورة يجب أن لا يتجاوز 5 ميجابايت');
        return;
      }
      setAvatarFile(file);
      setErrorMsg('');

      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setAvatarUrl(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleApplyCustomUrl = () => {
    if (customUrl.trim()) {
      setAvatarUrl(customUrl.trim());
      setAvatarFile(null);
      setErrorMsg('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!fullName.trim()) {
      setErrorMsg('يرجى إدخال الاسم الكامل');
      return;
    }

    const emailCheck = validateEmail(email);
    if (!emailCheck.isValid) {
      setErrorMsg(emailCheck.error || 'يرجى إدخال بريد إلكتروني صالح');
      return;
    }

    if (newPassword && newPassword.length < 6) {
      setErrorMsg('كلمة المرور الجديدة يجب أن تتكون من 6 خانات على الأقل');
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      setErrorMsg('كلمتا المرور غير متطابقتين');
      return;
    }

    setLoading(true);
    setAvatarUploadProgress(null);

    try {
      const result = await authService.updateProfile({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        avatar_url: avatarUrl,
        avatar_file: avatarFile || undefined,
        new_password: newPassword || undefined,
        onAvatarProgress: (info) => setAvatarUploadProgress(info),
      });

      if (result.success) {
        setSuccessMsg(result.message || 'تم تحديث بيانات الحساب والصورة بنجاح');
        setNewPassword('');
        setConfirmPassword('');
        setAvatarFile(null);
        if (onProfileUpdated) onProfileUpdated();
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setErrorMsg(result.message || 'تعذر تحديث البيانات');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء تحديث البيانات');
    } finally {
      setLoading(false);
    }
  };

  const totalRequestsCount =
    activityData.serviceRequests.length + activityData.volunteerApplications.length;
  const confirmedDonationsTotal = activityData.donations
    .filter((d: any) => ['confirmed', 'completed'].includes(String(d?.status || '').toLowerCase()))
    .reduce((sum: number, d: any) => sum + (Number(d?.amount) || 0), 0);

  const tabs: Array<{
    id: ProfileTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    count?: number;
    visible: boolean;
  }> = [
    { id: 'account', label: 'البيانات الشخصية', icon: User, visible: true },
    {
      id: 'requests',
      label: 'طلباتي',
      icon: ClipboardList,
      count: totalRequestsCount,
      visible: enabledPortals.requests,
    },
    {
      id: 'donations',
      label: 'تبرعاتي',
      icon: HeartHandshake,
      count: activityData.donations.length,
      visible: enabledPortals.donations,
    },
    {
      id: 'volunteers',
      label: 'شهاداتي وسجل العطاء',
      icon: Award,
      count: activityData.volunteerCertificates.length,
      visible: enabledPortals.volunteers,
    },
  ];

  const visibleTabs = tabs.filter((t) => t.visible);

  const modalContent = (
    <div
      className="fixed inset-0 z-[999999] flex items-center justify-center p-2.5 sm:p-5 bg-[#05276b]/75 backdrop-blur-md overflow-y-auto"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !previewCertificate) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-profile-title"
    >
      <div
        className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 flex flex-col max-h-[94vh] sm:max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* الترويسة الملكية للحساب الشخصي (كحلي ملكي + ذهبي) */}
        <div className="bg-gradient-to-l from-[#0956e8] via-[#0742b5] to-[#05276b] px-4 sm:px-6 py-4 text-white shrink-0 border-b border-[#c59b27]/35">
          <div className="flex items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-white/10 ring-2 ring-[#e5b842]/75 shadow-lg shrink-0 flex items-center justify-center">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="الصورة الشخصية"
                    className="w-full h-full object-cover"
                    onError={() =>
                      setAvatarUrl(resolvePlatformLogo(dbService.getSettings()?.value?.logo_url))
                    }
                  />
                ) : (
                  <User className="w-7 h-7 text-[#e5b842]" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="modal-profile-title"
                    className="text-sm sm:text-base font-black text-white truncate"
                  >
                    {fullName || 'حسابي الشخصي'}
                  </h3>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#e5b842]/15 border border-[#e5b842]/40 text-[#e5b842] text-[10px] font-bold whitespace-nowrap">
                    <Shield className="w-3 h-3" />
                    <span>{authState.role?.name || 'عضو مسجل'}</span>
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-blue-100 font-mono truncate" dir="ltr">
                  {email || '—'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 rounded-xl transition cursor-pointer shrink-0"
              title="إغلاق النافذة"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* شريط التبويبات المتجاوب */}
          <div className="mt-4 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:overflow-x-auto pb-0.5 no-scrollbar">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#071433] shadow-sm'
                      : 'bg-white/10 text-blue-100 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#0956e8]' : 'text-[#e5b842]'}`} />
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                        active ? 'bg-[#0956e8]/10 text-[#0956e8]' : 'bg-white/15 text-[#e5b842]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* محتوى التبويب المختار */}
        {activeTab === 'account' ? (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 overscroll-contain">
              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200/90 text-rose-800 text-xs flex items-center gap-2.5 font-bold animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950 text-xs flex items-center gap-2.5 font-bold shadow-xs animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#c59b27]" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* قسم تعديل الصورة الشخصية */}
              <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/90 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#c59b27]" />
                    <span>الصورة الشخصية للمستخدم</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    JPG, PNG, WebP (بحد أقصى 5MB)
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4 pt-1">
                  <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-[#0956e8] shadow-md ring-2 ring-[#c59b27]/40 flex items-center justify-center shrink-0">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt="الصورة الشخصية"
                        className="w-full h-full object-cover"
                        onError={() =>
                          setAvatarUrl(resolvePlatformLogo(dbService.getSettings()?.value?.logo_url))
                        }
                      />
                    ) : (
                      <User className="w-10 h-10 text-[#e5b842]" />
                    )}
                    {avatarFile && (
                      <span className="absolute bottom-0 inset-x-0 bg-[#06328a]/90 text-[#e5b842] text-[9px] text-center py-0.5 font-bold">
                        صورة محددة
                      </span>
                    )}
                  </div>

                  <div className="flex-1 w-full text-center sm:text-right space-y-2">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] active:scale-95 rounded-xl transition cursor-pointer shadow-xs">
                        <Upload className="w-3.5 h-3.5 text-[#e5b842]" />
                        <span>رفع صورة من الجهاز</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleAvatarFile}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setAvatarUrl(resolvePlatformLogo(dbService.getSettings()?.value?.logo_url));
                          setAvatarFile(null);
                          setCustomUrl('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 rounded-xl border border-slate-200 transition cursor-pointer"
                        title="استعادة الشعار الرسمي للمنصة"
                      >
                        <RotateCcw className="w-3 h-3 text-slate-500" />
                        <span>الشعار الافتراضي</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowUrlInput(!showUrlInput)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#0956e8] hover:bg-blue-50 rounded-xl transition cursor-pointer"
                      >
                        <LinkIcon className="w-3 h-3" />
                        <span>{showUrlInput ? 'إخفاء الرابط' : 'استخدام رابط صورة'}</span>
                      </button>
                    </div>

                    {showUrlInput && (
                      <div className="pt-2 flex items-center gap-2">
                        <input
                          type="url"
                          value={customUrl}
                          onChange={(e) => setCustomUrl(e.target.value)}
                          placeholder="https://example.com/photo.jpg"
                          dir="ltr"
                          className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#0956e8] font-mono"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCustomUrl}
                          className="px-3 py-2 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl transition cursor-pointer shrink-0"
                        >
                          تطبيق
                        </button>
                      </div>
                    )}

                    <MediaUploadProgressBar progress={avatarUploadProgress} />
                  </div>
                </div>
              </div>

              {/* الاسم الكامل */}
              <div>
                <label className="block text-xs font-black text-slate-800 mb-1.5">
                  الاسم الكامل <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثال: د. عبد الرحمن الشامي"
                    className="w-full pr-11 pl-4 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0956e8] focus:ring-2 focus:ring-[#0956e8]/15 transition"
                  />
                  <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                </div>
              </div>

              {/* البريد الإلكتروني ورقم الهاتف */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1.5">
                    البريد الإلكتروني <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user@example.com"
                      dir="ltr"
                      className="w-full pr-11 pl-4 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0956e8] focus:ring-2 focus:ring-[#0956e8]/15 font-mono transition"
                    />
                    <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1.5">
                    رقم الهاتف (اختياري)
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+967770000000"
                      dir="ltr"
                      className="w-full pr-11 pl-4 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0956e8] focus:ring-2 focus:ring-[#0956e8]/15 font-mono transition"
                    />
                    <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* تغيير كلمة المرور */}
              <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/90 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                  <Lock className="w-3.5 h-3.5 text-[#c59b27]" />
                  <span>تغيير كلمة المرور (اختياري)</span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  اترك هذه الحقول فارغة إذا كنت ترغب في الاحتفاظ بكلمة المرور الحالية دون تغيير.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      كلمة المرور الجديدة
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      dir="ltr"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#0956e8] bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      تأكيد كلمة المرور
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      dir="ltr"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#0956e8] bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* شارة الدور والصلاحية */}
              <div className="p-3 bg-[#0956e8]/5 rounded-2xl border border-[#0956e8]/15 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-bold text-[#06328a]">
                  <Shield className="w-4 h-4 text-[#c59b27] shrink-0" />
                  <span>الدور المعتمد: {authState.role?.name || 'مستخدم مسجل'}</span>
                </span>
                <span className="font-mono text-[11px] font-bold text-[#0742b5] bg-[#0956e8]/10 px-2 py-0.5 rounded-lg">
                  {authState.role?.slug || 'member'}
                </span>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-4 bg-slate-50 border-t border-slate-200/90 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition cursor-pointer"
              >
                إلغاء / إغلاق
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 sm:px-7 py-2.5 text-xs sm:text-sm font-black text-white bg-[#0956e8] hover:bg-[#063fb0] active:scale-95 rounded-xl transition cursor-pointer shadow-md shadow-[#0956e8]/25 disabled:opacity-50 flex items-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#e5b842]" />
                    <span>جاري الحفظ...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#e5b842]" />
                    <span>حفظ التعديلات</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4 overscroll-contain">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-500">
                  سجل موثق خاص بحسابك الشخصي فقط
                </span>
                <button
                  type="button"
                  onClick={() => void loadPersonalActivity()}
                  disabled={loadingActivity}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-[#0956e8] bg-blue-50 hover:bg-blue-100 transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingActivity ? 'animate-spin' : ''}`} />
                  <span>{loadingActivity ? 'جاري التحديث...' : 'تحديث السجل'}</span>
                </button>
              </div>

              {loadingActivity &&
              totalRequestsCount === 0 &&
              activityData.donations.length === 0 &&
              activityData.volunteerCertificates.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs font-bold">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0956e8]" />
                  <span>جاري جلب سجلاتك الموثقة...</span>
                </div>
              ) : null}

              {/* تبويب: طلباتي */}
              {activeTab === 'requests' && (
                <div className="space-y-4">
                  {totalRequestsCount === 0 && !loadingActivity ? (
                    <div className="py-12 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                      <ClipboardList className="w-10 h-10 mx-auto text-[#0956e8]/50" />
                      <p className="text-sm font-black text-slate-800">لا توجد طلبات مسجلة باسمك حتى الآن</p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        عند تقديم طلب عبر مركز الاستجابة الاجتماعية أو التقديم لفرصة تطوعية بنفس بريدك أو رقم هاتفك ستظهر هنا لمتابعتها مباشرة.
                      </p>
                    </div>
                  ) : (
                    <>
                      {activityData.serviceRequests.length > 0 && (
                        <div className="space-y-2.5">
                          <h4 className="text-xs font-black text-[#071433] flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-[#0956e8]" />
                            <span>طلبات مركز الاستجابة ({activityData.serviceRequests.length})</span>
                          </h4>
                          <div className="space-y-2">
                            {activityData.serviceRequests.map((req: any) => {
                              const st = getStatusBadge(req.status);
                              return (
                                <div
                                  key={req.id}
                                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-black text-slate-900 truncate">
                                        {req.subject || 'طلب دعم اجتماعي'}
                                      </span>
                                      {req.reference_number && (
                                        <span className="text-[10px] font-mono font-bold text-[#0956e8] bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200" dir="ltr">
                                          {req.reference_number}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                      {req.created_at
                                        ? new Date(req.created_at).toLocaleDateString('ar-SA')
                                        : '—'}
                                      {req.general_location ? ` • ${req.general_location}` : ''}
                                    </p>
                                  </div>
                                  <span
                                    className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap self-start sm:self-center ${st.className}`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {activityData.volunteerApplications.length > 0 && (
                        <div className="space-y-2.5">
                          <h4 className="text-xs font-black text-[#071433] flex items-center gap-1.5">
                            <Award className="w-4 h-4 text-[#c59b27]" />
                            <span>طلبات التطوع ({activityData.volunteerApplications.length})</span>
                          </h4>
                          <div className="space-y-2">
                            {activityData.volunteerApplications.map((app: any) => {
                              const st = getStatusBadge(app.status);
                              return (
                                <div
                                  key={app.id}
                                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div className="space-y-1 min-w-0">
                                    <p className="text-xs font-black text-slate-900 truncate">
                                      {app.opportunity_title || 'فرصة تطوعية'}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      تاريخ التقديم:{' '}
                                      {app.created_at
                                        ? new Date(app.created_at).toLocaleDateString('ar-SA')
                                        : '—'}
                                    </p>
                                  </div>
                                  <span
                                    className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap self-start sm:self-center ${st.className}`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* تبويب: تبرعاتي */}
              {activeTab === 'donations' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl bg-[#0956e8]/5 border border-[#0956e8]/15">
                      <span className="text-[11px] font-bold text-slate-500 block">عدد المساهمات المسجلة</span>
                      <strong className="text-lg font-black text-[#071433] tabular-nums">
                        {activityData.donations.length}
                      </strong>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-[#c59b27]/30">
                      <span className="text-[11px] font-bold text-slate-600 block">إجمالي التبرعات المؤكدة</span>
                      <strong className="text-lg font-black text-[#071433] tabular-nums">
                        {confirmedDonationsTotal.toLocaleString('ar-SA')} ر.س
                      </strong>
                    </div>
                  </div>

                  {activityData.donations.length === 0 && !loadingActivity ? (
                    <div className="py-12 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                      <HeartHandshake className="w-10 h-10 mx-auto text-[#c59b27]/70" />
                      <p className="text-sm font-black text-slate-800">لا توجد تبرعات مسجلة بحسابك حتى الآن</p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        تظهر هنا جميع مساهماتك وإيصالاتك الموثقة المرتبطة بحسابك أو بريدك الإلكتروني أو رقم هاتفك.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activityData.donations.map((don: any) => {
                        const st = getStatusBadge(don.status);
                        return (
                          <div
                            key={don.id}
                            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <strong className="text-xs sm:text-sm font-black text-[#071433] tabular-nums">
                                  {(Number(don.amount) || 0).toLocaleString('ar-SA')}{' '}
                                  {don.currency || 'ر.س'}
                                </strong>
                                {don.receipt_number && (
                                  <span
                                    className="text-[10px] font-mono font-bold text-[#0956e8] bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200"
                                    dir="ltr"
                                  >
                                    {don.receipt_number}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-bold text-slate-700 truncate">
                                {don.campaign_title || don.impact_allocated_to || 'تبرع عام لدعم مشاريع المنصة'}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {don.created_at
                                  ? new Date(don.created_at).toLocaleDateString('ar-SA')
                                  : '—'}
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap self-start sm:self-center ${st.className}`}
                            >
                              {st.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* تبويب: شهاداتي التطوعية وسجل العطاء */}
              {activeTab === 'volunteers' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-2xl bg-[#0956e8]/5 border border-[#0956e8]/15 text-center">
                      <span className="text-[10px] font-bold text-slate-500 block">الساعات التطوعية</span>
                      <strong className="text-base sm:text-lg font-black text-[#0956e8] tabular-nums inline-flex items-center gap-1 mt-0.5">
                        <Clock className="w-3.5 h-3.5 text-[#c59b27]" />
                        <span>{activityData.totalHours.toLocaleString('ar-SA')}</span>
                      </strong>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-50/70 border border-[#c59b27]/30 text-center">
                      <span className="text-[10px] font-bold text-slate-600 block">نقاط العطاء</span>
                      <strong className="text-base sm:text-lg font-black text-[#071433] tabular-nums block mt-0.5">
                        {activityData.totalPoints.toLocaleString('ar-SA')}
                      </strong>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                      <span className="text-[10px] font-bold text-slate-500 block">الشهادات المصدرة</span>
                      <strong className="text-base sm:text-lg font-black text-[#071433] tabular-nums block mt-0.5">
                        {activityData.volunteerCertificates.length}
                      </strong>
                    </div>
                  </div>

                  {activityData.volunteerCertificates.length === 0 && !loadingActivity ? (
                    <div className="py-12 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                      <Award className="w-10 h-10 mx-auto text-[#c59b27]/70" />
                      <p className="text-sm font-black text-slate-800">
                        لا توجد شهادات تطوعية مُصدرة لك حتى الآن
                      </p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        عند اعتماد إتمام مشاركتك في إحدى الفرص التطوعية ستظهر شهادتك هنا مع إمكانية المعاينة والطباعة وتحميلها مباشرة.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activityData.volunteerCertificates.map((cert: any) => (
                        <div
                          key={cert.id}
                          className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-xs sm:text-sm font-black text-[#071433] truncate">
                                {cert.opportunity_title || 'شهادة مشاركة تطوعية'}
                              </strong>
                              <span
                                className="text-[10px] font-mono font-bold text-[#0956e8] bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200"
                                dir="ltr"
                              >
                                {cert.certificate_code}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {Number(cert.total_hours) || 0} ساعة تطوعية • تاريخ الإصدار:{' '}
                              {cert.issue_date || '—'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setPreviewCertificate({
                                id: String(cert.id),
                                certificate_code: String(cert.certificate_code || ''),
                                volunteer_id: cert.volunteer_id,
                                opportunity_id: cert.opportunity_id,
                                volunteer_name: String(cert.volunteer_name || fullName || 'متطوع'),
                                opportunity_title: String(cert.opportunity_title || 'فرصة تطوعية'),
                                total_hours: Number(cert.total_hours) || 0,
                                issue_date: String(cert.issue_date || '').slice(0, 10),
                                certificate_url: cert.certificate_url || null,
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] transition cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#e5b842]" />
                            <span>معاينة وطباعة الشهادة</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200/90 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className="text-xs font-bold text-[#0956e8] hover:underline cursor-pointer"
              >
                العودة لتعديل البيانات الشخصية
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </div>

      <VolunteerCertificateModal
        certificate={previewCertificate}
        onClose={() => setPreviewCertificate(null)}
      />
    </div>
  );

  return createPortal(modalContent, document.body);
};
