/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة الفرص التطوعية العامة - منصة الاجتماعية
 * عرض الفرص التطوعية المعتمدة من قاعدة البيانات مع التصفية والتقديم المباشر
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Users,
  MapPin,
  Clock,
  Award,
  Search,
  Calendar,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  WifiOff,
  X,
  ArrowRight,
  Sparkles,
  Loader2,
  Building2,
  FileText,
  Globe2,
} from 'lucide-react';
import { dbService, resolvePlatformLogo } from '../../services/db';
import { dbPhase2 } from '../../services/db_phase2';
import { authService } from '../../services/auth';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { OpportunityType, VolunteerOpportunity } from '../../types/phase2';
import { PrivacyNoticeLink } from '../../components/PrivacyNoticeLink';
import {
  VOLUNTEER_TYPE_LABELS,
  EVENT_TYPE_LABELS,
  REQUIRED_GENDER_LABELS,
  DEFAULT_VOLUNTEER_SHOWCASE_CONFIG,
  computeRemainingRegistrationDays,
  getOpportunityTypeLabel,
  resolveManagedOpportunityTypes,
  resolveOpportunityStatus,
  formatNationalityLabel,
  isNationalityCompatible,
  computeOpportunityGenderStats,
  sanitizeVolunteerImageUrl,
  sanitizeVolunteerLocation,
} from '../../utils/volunteerHelpers';
import { fetchAuthenticatedApplicantPrefill } from '../../utils/volunteerPrefill';
import { RichTextTokens } from '../../components/RichTextTokens';

export { VOLUNTEER_TYPE_LABELS, resolveOpportunityStatus };

interface VolunteerOpportunitiesPageProps {
  onNavigate: (path: string) => void;
}

export const VolunteerOpportunitiesPage: React.FC<VolunteerOpportunitiesPageProps> = ({ onNavigate }) => {
  const {
    volunteerOpportunities,
    volunteerApplications,
    volunteerShowcaseConfig,
    isSyncing,
    syncError,
    volunteerSyncError,
    refreshAll,
    resyncNow,
  } = usePhase2Data();

  const [selectedType, setSelectedType] = useState<'all' | OpportunityType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [detailOpp, setDetailOpp] = useState<VolunteerOpportunity | null>(null);
  const [applyOpp, setApplyOpp] = useState<VolunteerOpportunity | null>(null);

  const [applicantUserId, setApplicantUserId] = useState<string | null>(null);
  const [isAuthenticatedUser, setIsAuthenticatedUser] = useState(false);
  const [isPrefilling, setIsPrefilling] = useState(false);
  const [hasAutoFilledNote, setHasAutoFilledNote] = useState(false);
  const [volunteerName, setVolunteerName] = useState('');
  const [volunteerPhone, setVolunteerPhone] = useState('');
  const [volunteerEmail, setVolunteerEmail] = useState('');
  const [applicantGender, setApplicantGender] = useState<'' | 'male' | 'female'>('');
  const [applicantNationality, setApplicantNationality] = useState('');
  const [applicantCity, setApplicantCity] = useState('');
  const [skills, setSkills] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{
    oppTitle: string;
    syncedToCloud: boolean;
  } | null>(null);

  const lastUserIdRef = useRef<string | null>(null);
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const activeConfig = volunteerShowcaseConfig || DEFAULT_VOLUNTEER_SHOWCASE_CONFIG;
  const vis = activeConfig.visibility;
  const officialLogoUrl = resolvePlatformLogo(dbService.getSettings().value.logo_url);

  useEffect(() => {
    const unsub = authService.subscribe((state) => {
      const nextUid = state.user?.id || null;
      if (!nextUid && lastUserIdRef.current !== null) {
        setVolunteerName('');
        setVolunteerPhone('');
        setVolunteerEmail('');
        setApplicantGender('');
        setApplicantNationality('');
        setApplicantCity('');
        setApplicantUserId(null);
        setIsAuthenticatedUser(false);
        setHasAutoFilledNote(false);
      }
      lastUserIdRef.current = nextUid;
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!applyOpp) return;
    let active = true;
    setIsPrefilling(true);
    setHasAutoFilledNote(false);

    fetchAuthenticatedApplicantPrefill()
      .then((prefill) => {
        if (!active) return;
        setApplicantUserId(prefill.userId);
        setIsAuthenticatedUser(prefill.isAuthenticated);
        if (prefill.isAuthenticated) {
          setVolunteerName(prefill.fullName);
          setVolunteerPhone(prefill.phone);
          setVolunteerEmail(prefill.email);
          setApplicantGender(prefill.gender);
          setApplicantNationality(prefill.nationality);
          setApplicantCity(prefill.city);
          setHasAutoFilledNote(Boolean(prefill.fullName || prefill.phone || prefill.email));
        } else {
          setVolunteerName('');
          setVolunteerPhone('');
          setVolunteerEmail('');
          setApplicantGender('');
          setApplicantNationality('');
          setApplicantCity('');
          setHasAutoFilledNote(false);
        }
      })
      .finally(() => {
        if (active) setIsPrefilling(false);
      });

    return () => {
      active = false;
    };
  }, [applyOpp?.id]);

  const visibleOpportunityTypes = useMemo(() => {
    const managed = resolveManagedOpportunityTypes(activeConfig);
    const managedMap = new Map(managed.map((m) => [m.id, m]));
    const visibleList = managed.filter((m) => m.is_visible !== false);

    // إظهار أي تصنيف مستخدم فعلياً في فرصة عامة ولم يُخفَ صراحةً
    for (const opp of volunteerOpportunities) {
      const t = String(opp.type || '').trim();
      if (!t || managedMap.has(t)) continue;
      managedMap.set(t, {
        id: t,
        label: getOpportunityTypeLabel(t, activeConfig),
        is_visible: true,
        order_index: visibleList.length,
      });
      visibleList.push(managedMap.get(t)!);
    }

    return visibleList;
  }, [activeConfig, volunteerOpportunities]);

  const visibleOpportunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return volunteerOpportunities
      .filter((opp) => {
        if (opp.is_open === false) return false;
        const rawStatus = String((opp as any).status || '').toLowerCase();
        if (rawStatus && rawStatus !== 'open' && rawStatus !== 'filled') return false;
        if (selectedType !== 'all' && opp.type !== selectedType) return false;
        if (onlyAvailable && !resolveOpportunityStatus(opp).canApply) return false;
        if (!q) return true;
        return (
          opp.title.toLowerCase().includes(q) ||
          (opp.description || '').toLowerCase().includes(q) ||
          (opp.location || '').toLowerCase().includes(q) ||
          (opp.organizer_name || '').toLowerCase().includes(q) ||
          (opp.conditions || '').toLowerCase().includes(q) ||
          getOpportunityTypeLabel(opp.type, activeConfig).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [volunteerOpportunities, selectedType, onlyAvailable, searchQuery, activeConfig]);

  const openApplyModal = (opp: VolunteerOpportunity) => {
    setDetailOpp(null);
    setApplyOpp(opp);
    setSubmitError(null);
    setSubmitSuccess(null);
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyOpp || isSubmitting) return;

    setSubmitError(null);
    if (!volunteerName.trim() || !volunteerPhone.trim()) {
      setSubmitError('يرجى إدخال الاسم الكامل ورقم الجوال للمتابعة.');
      return;
    }

    const reqGender = applyOpp.required_gender;
    if ((reqGender === 'male' || reqGender === 'female') && !applicantGender) {
      setSubmitError('يرجى تحديد الجنس للتحقق من توافق الطلب مع اشتراطات هذه الفرصة.');
      return;
    }
    if (reqGender === 'male' && applicantGender === 'female') {
      setSubmitError('عذراً، هذه الفرصة التطوعية مخصصة للذكور فقط.');
      return;
    }
    if (reqGender === 'female' && applicantGender === 'male') {
      setSubmitError('عذراً، هذه الفرصة التطوعية مخصصة للإناث فقط.');
      return;
    }

    const natCheck = isNationalityCompatible(applicantNationality, applyOpp);
    if (!natCheck.compatible) {
      setSubmitError(natCheck.reason || 'الجنسية المدخلة لا تتوافق مع شرط هذه الفرصة.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { syncedToCloud } = await dbPhase2.applyForVolunteeringAsync({
        opportunity_id: applyOpp.id,
        opportunity_title: applyOpp.title,
        user_id: applicantUserId,
        volunteer_name: volunteerName.trim(),
        volunteer_email: volunteerEmail.trim(),
        volunteer_phone: volunteerPhone.trim(),
        applicant_gender: applicantGender || null,
        applicant_nationality: applicantNationality.trim() || null,
        applicant_city: applicantCity.trim() || null,
        skills: skills.trim(),
      });

      refreshAll();
      setSubmitSuccess({
        oppTitle: applyOpp.title,
        syncedToCloud,
      });
      setSkills('');
    } catch (err: any) {
      setSubmitError(err?.message || 'تعذر إرسال طلب التطوع حالياً، يرجى التحقق والمحاولة مرة أخرى.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#f8fafc] text-right">
      {/* Institutional Hero Header */}
      <section className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] text-white border-b border-blue-400/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-100 hover:text-amber-300 mb-5 transition cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة إلى الصفحة الرئيسية</span>
          </button>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#e5b842]">
                <Sparkles className="w-4 h-4" />
                <span>منظومة التطوع والعطاء المؤسسي</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                الفرص
              </h1>
              <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-2xl">
                شارك بخبرتك ووقتك في المبادرات الميدانية والافتراضية والتخصصية المعتمدة، مع توثيق ساعات العطاء والنقاط والشهادات الرسمية.
              </p>
            </div>

            <div className="flex items-center gap-4 border border-white/15 bg-white/10 px-4 py-3 rounded-xl shrink-0">
              <div>
                <span className="text-[11px] text-blue-100 block">إجمالي الفرص المسجلة</span>
                <span className="text-xl font-black text-white tabular-nums">
                  {volunteerOpportunities.length.toLocaleString('ar-SA')}
                </span>
              </div>
              <span className="h-8 w-px bg-white/15" />
              <div>
                <span className="text-[11px] text-blue-100 block">المتاحة حالياً</span>
                <span className="text-xl font-black text-[#e5b842] tabular-nums">
                  {volunteerOpportunities
                    .filter((o) => resolveOpportunityStatus(o).canApply)
                    .length.toLocaleString('ar-SA')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {isOffline && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>أنت تتصفح الآن في وضع عدم الاتصال؛ تُعرض الفرص المحفوظة محلياً وتُرفع طلبات التطوع تلقائياً عند عودة الشبكة.</span>
          </div>
        )}

        {(syncError || volunteerSyncError) && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{volunteerSyncError || syncError}</span>
            </div>
            <button
              type="button"
              onClick={() => resyncNow()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الفرصة، الموقع، أو الوصف..."
                className="w-full pr-10 pl-4 py-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white focus:border-[#0956e8] outline-none"
              />
            </div>

            <div className="flex items-center gap-3 justify-between sm:justify-end">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => setOnlyAvailable(e.target.checked)}
                  className="rounded border-slate-300 text-[#0956e8]"
                />
                <span>المتاحة للتسجيل فقط</span>
              </label>

              <button
                type="button"
                onClick={() => resyncNow()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedType('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedType === 'all'
                  ? 'bg-[#0956e8] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              جميع المسارات ({volunteerOpportunities.length})
            </button>
            {visibleOpportunityTypes.map((typeItem) => {
              const count = volunteerOpportunities.filter((o) => o.type === typeItem.id).length;
              return (
                <button
                  key={typeItem.id}
                  type="button"
                  onClick={() => setSelectedType(typeItem.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedType === typeItem.id
                      ? 'bg-[#0956e8] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {typeItem.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Loading Skeleton vs Grid */}
        {isSyncing && volunteerOpportunities.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 animate-pulse"
              >
                <div className="h-4 w-24 bg-slate-200 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 rounded" />
                <div className="h-12 w-full bg-slate-100 rounded" />
                <div className="h-9 w-full bg-slate-200 rounded-xl" />
              </div>
            ))}
          </div>
        ) : visibleOpportunities.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-xl bg-blue-50 text-[#0956e8] flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-[#071433]">
              لا توجد فرص تطوعية مطابقة حالياً
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              {volunteerOpportunities.length === 0
                ? 'لم يتم نشر فرص تطوعية في السجل العام حتى الآن. يمكنك تحديث القائمة للتحقق من أحدث الفرص المطروحة.'
                : 'جرّب تغيير معايير التصفية أو البحث لعرض بقية الفرص المسجلة.'}
            </p>
            {(selectedType !== 'all' || searchQuery || onlyAvailable) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedType('all');
                  setSearchQuery('');
                  setOnlyAvailable(false);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl transition cursor-pointer"
              >
                إعادة ضبط الفلاتر
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleOpportunities.map((opp) => {
              const status = resolveOpportunityStatus(opp);
              const reqSeats = Number(opp.required_volunteers) || 0;
              const regSeats = Math.max(0, Number(opp.registered_volunteers) || 0);
              const fillPct = reqSeats > 0 ? Math.min(100, Math.round((regSeats / reqSeats) * 100)) : 0;
              const coverUrl = sanitizeVolunteerImageUrl(opp.image_url);
              const showCoverImg = Boolean(coverUrl && !failedImages[opp.id]);
              const natLabel = formatNationalityLabel(opp);
              const typeLabel = getOpportunityTypeLabel(opp.type, activeConfig);
              const remainingInfo = computeRemainingRegistrationDays(opp);
              const cleanLocation = sanitizeVolunteerLocation(opp.location);
              const showCardStatusBadge =
                vis.status &&
                !(status.code === 'expired' && vis.remaining_days !== false && remainingInfo?.state === 'expired');
              const hasMaleCount =
                opp.male_count !== undefined && opp.male_count !== null && Number(opp.male_count) > 0;
              const hasFemaleCount =
                opp.female_count !== undefined && opp.female_count !== null && Number(opp.female_count) > 0;

              return (
                <article
                  key={opp.id}
                  className="bg-white border border-slate-200 hover:border-[#0956e8]/50 rounded-2xl overflow-hidden flex flex-col justify-between transition-all hover:shadow-md"
                >
                  <div>
                    {vis.image && (
                      <div className="relative w-full aspect-[16/9] bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] overflow-hidden border-b border-slate-100">
                        {showCoverImg ? (
                          <img
                            src={coverUrl}
                            alt={opp.title}
                            onError={() => setFailedImages((prev) => ({ ...prev, [opp.id]: true }))}
                            className="block w-full h-full object-cover object-center"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                            <img
                              src={officialLogoUrl}
                              alt={opp.title}
                              className="w-16 h-16 object-contain opacity-95 drop-shadow"
                            />
                          </div>
                        )}

                        {(vis.type || (vis.event_type && opp.event_type) || showCardStatusBadge) && (
                          <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1 flex-wrap">
                              {vis.type && (
                                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#06328a]/85 text-white backdrop-blur-xs border border-white/15">
                                  {typeLabel}
                                </span>
                              )}
                              {vis.event_type && opp.event_type && (
                                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#c59b27] text-[#071433]">
                                  {EVENT_TYPE_LABELS[opp.event_type] || opp.event_type}
                                </span>
                              )}
                            </div>
                            {showCardStatusBadge && (
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border backdrop-blur-xs ${
                                  status.code === 'open'
                                    ? 'bg-emerald-50/95 text-emerald-700 border-emerald-200'
                                    : status.code === 'expired'
                                      ? 'bg-rose-50/95 text-rose-700 border-rose-200'
                                      : status.code === 'filled'
                                        ? 'bg-amber-50/95 text-amber-800 border-amber-200'
                                        : 'bg-slate-100/95 text-slate-600 border-slate-200'
                                }`}
                              >
                                {status.label}
                              </span>
                            )}
                          </div>
                        )}

                        {vis.remaining_days !== false && remainingInfo && (
                          <div className="absolute bottom-2.5 right-2.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-extrabold border shadow-xs backdrop-blur-xs ${
                                remainingInfo.state === 'expired'
                                  ? 'bg-rose-50/95 text-rose-700 border-rose-200'
                                  : remainingInfo.state === 'last_day' || remainingInfo.state === 'urgent'
                                    ? 'bg-amber-50/95 text-amber-900 border-amber-300'
                                    : 'bg-white/95 text-[#071433] border-slate-200/90'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0 text-[#0956e8]" />
                              <span>{remainingInfo.badgeText}</span>
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="p-5 space-y-3">
                      {!vis.image && (vis.type || (vis.event_type && opp.event_type) || showCardStatusBadge || (vis.remaining_days !== false && remainingInfo)) && (
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {vis.type && (
                              <span className="text-[#0956e8]">
                                {typeLabel}
                              </span>
                            )}
                            {vis.event_type && opp.event_type && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">
                                {EVENT_TYPE_LABELS[opp.event_type] || opp.event_type}
                              </span>
                            )}
                            {vis.remaining_days !== false && remainingInfo && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] ${
                                  remainingInfo.state === 'expired'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : remainingInfo.state === 'last_day' || remainingInfo.state === 'urgent'
                                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                                      : 'bg-blue-50 text-[#0956e8] border-blue-200'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>{remainingInfo.badgeText}</span>
                              </span>
                            )}
                          </div>
                          {showCardStatusBadge && (
                            <span
                              className={`px-2.5 py-0.5 rounded-lg border ${
                                status.code === 'open'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : status.code === 'expired'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : status.code === 'filled'
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {status.label}
                            </span>
                          )}
                        </div>
                      )}

                      <div>
                        {vis.title && (
                          <h2 className="text-base font-black text-[#071433] leading-snug">
                            {opp.title}
                          </h2>
                        )}
                        {vis.organizer_name && opp.organizer_name?.trim() && (
                          <p className="text-[11px] font-bold text-[#0956e8] mt-1 inline-flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{opp.organizer_name.trim()}</span>
                          </p>
                        )}
                        {vis.description && opp.description?.trim() && (
                          <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                            <RichTextTokens text={opp.description.trim()} onNavigate={onNavigate} />
                          </p>
                        )}
                      </div>

                      {((vis.location && cleanLocation) ||
                        (vis.credit_hours && Number(opp.hours_allocated) > 0) ||
                        (vis.points_reward && Number(opp.points_reward) > 0) ||
                        (vis.start_date && opp.start_date?.trim()) ||
                        (vis.end_date && opp.end_date?.trim()) ||
                        (vis.required_gender && opp.required_gender) ||
                        (vis.required_nationality && natLabel)) && (
                        <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-y-2 gap-x-3 text-[11px] text-slate-600">
                          {vis.location && cleanLocation && (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                              <span className="truncate">{cleanLocation}</span>
                            </div>
                          )}
                          {vis.credit_hours && Number(opp.hours_allocated) > 0 && (
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                              <span className="tabular-nums font-bold text-[#071433]">
                                {Number(opp.hours_allocated).toLocaleString('ar-SA')} ساعات
                              </span>
                            </div>
                          )}
                          {vis.points_reward && Number(opp.points_reward) > 0 && (
                            <div className="flex items-center gap-1.5">
                              <Award className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                              <span className="tabular-nums">
                                {Number(opp.points_reward).toLocaleString('ar-SA')} نقطة عطاء
                              </span>
                            </div>
                          )}
                          {vis.start_date && opp.start_date?.trim() && (
                            <div className="flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="tabular-nums text-[10px]" dir="ltr">
                                {opp.start_date.trim()}
                              </span>
                            </div>
                          )}
                          {vis.end_date &&
                            opp.end_date?.trim() &&
                            (!vis.start_date || opp.end_date.trim() !== opp.start_date?.trim()) && (
                              <div className="flex items-center gap-1.5 col-span-2">
                                <span className="text-slate-400">{vis.start_date ? 'حتى:' : 'انتهاء التقديم:'}</span>
                                <span className="tabular-nums text-[10px]" dir="ltr">
                                  {opp.end_date.trim()}
                                </span>
                              </div>
                            )}
                          {vis.required_gender && opp.required_gender && (
                            <div className="col-span-2 text-slate-700 font-medium">
                              الجنس: {REQUIRED_GENDER_LABELS[opp.required_gender]}
                              {hasMaleCount || hasFemaleCount
                                ? ` (${hasMaleCount ? `ذكور ${opp.male_count}` : ''}${
                                    hasMaleCount && hasFemaleCount ? ' / ' : ''
                                  }${hasFemaleCount ? `إناث ${opp.female_count}` : ''})`
                                : ''}
                            </div>
                          )}
                          {vis.required_nationality && natLabel && (
                            <div className="flex items-center gap-1.5 col-span-2">
                              <Globe2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{natLabel}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {vis.conditions && opp.conditions?.trim() && (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                          <span className="font-bold text-[#071433]">الشروط: </span>
                          <RichTextTokens text={opp.conditions.trim()} onNavigate={onNavigate} />
                        </div>
                      )}

                      {vis.required_count && reqSeats > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500 font-medium">المقاعد المسجلة</span>
                            <span className="font-bold text-[#071433] tabular-nums">
                              {regSeats.toLocaleString('ar-SA')} / {reqSeats.toLocaleString('ar-SA')}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                fillPct >= 100 ? 'bg-amber-500' : 'bg-[#0956e8]'
                              }`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openApplyModal(opp)}
                      disabled={!status.canApply}
                      className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold transition ${
                        status.canApply
                          ? 'bg-[#0956e8] hover:bg-[#063fb0] text-white cursor-pointer'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {status.canApply ? 'بـادر الآن' : status.label}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailOpp(opp)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold text-[#071433] bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                    >
                      التفاصيل
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Details Modal */}
      {detailOpp && (() => {
        const detailStatus = resolveOpportunityStatus(detailOpp);
        const detailCover = sanitizeVolunteerImageUrl(detailOpp.image_url);
        const detailNat = formatNationalityLabel(detailOpp);
        const detailTypeLabel = getOpportunityTypeLabel(detailOpp.type, activeConfig);
        const detailRemaining = computeRemainingRegistrationDays(detailOpp);
        const detailLocation = sanitizeVolunteerLocation(detailOpp.location);
        const showDetailStatusBadge = !(detailStatus.code === 'expired' && detailRemaining?.state === 'expired');
        const detailGenderStats = computeOpportunityGenderStats(detailOpp, volunteerApplications);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4"
            onClick={() => setDetailOpp(null)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl text-right space-y-4 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {detailCover && !failedImages[detailOpp.id] && (
                <div className="w-full aspect-[16/9] rounded-xl overflow-hidden bg-[#06328a] border border-slate-200">
                  <img
                    src={detailCover}
                    alt={detailOpp.title}
                    onError={() => setFailedImages((prev) => ({ ...prev, [detailOpp.id]: true }))}
                    className="block w-full h-full object-cover object-center"
                  />
                </div>
              )}

              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-[#0956e8]">
                      {detailTypeLabel}
                    </span>
                    {detailOpp.event_type && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                        {EVENT_TYPE_LABELS[detailOpp.event_type] || detailOpp.event_type}
                      </span>
                    )}
                    {showDetailStatusBadge && (
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                          detailStatus.code === 'open'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : detailStatus.code === 'expired'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : detailStatus.code === 'filled'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {detailStatus.label}
                      </span>
                    )}
                    {detailRemaining && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                          detailRemaining.state === 'expired'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : detailRemaining.state === 'last_day' || detailRemaining.state === 'urgent'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-blue-50 text-[#0956e8] border-blue-200'
                        }`}
                      >
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{detailRemaining.label}</span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-black text-[#071433]">{detailOpp.title}</h3>
                  {detailOpp.organizer_name?.trim() && (
                    <p className="text-xs font-bold text-slate-600 inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#0956e8]" />
                      <span>الجهة المنظمة: {detailOpp.organizer_name.trim()}</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailOpp(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {detailOpp.description?.trim() && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  <RichTextTokens text={detailOpp.description.trim()} onNavigate={onNavigate} />
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                {detailLocation && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الموقع</span>
                    <span className="font-bold text-[#071433]">{detailLocation}</span>
                  </div>
                )}
                {Number(detailOpp.hours_allocated) > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الساعات المعتمدة</span>
                    <span className="font-bold text-[#0956e8] tabular-nums">
                      {Number(detailOpp.hours_allocated).toLocaleString('ar-SA')} ساعة
                    </span>
                  </div>
                )}
                {Number(detailOpp.points_reward) > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">نقاط العطاء</span>
                    <span className="font-bold text-[#a07c1b] tabular-nums">
                      {Number(detailOpp.points_reward).toLocaleString('ar-SA')} نقطة
                    </span>
                  </div>
                )}
                {Number(detailOpp.required_volunteers) > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">المقاعد</span>
                    <span className="font-bold text-[#071433] tabular-nums">
                      {detailGenderStats.approvedTotal.toLocaleString('ar-SA')} /{' '}
                      {detailGenderStats.requiredTotal.toLocaleString('ar-SA')}
                    </span>
                  </div>
                )}
                {detailOpp.required_gender && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الجنس المطلوب</span>
                    <span className="font-bold text-[#071433]">
                      {REQUIRED_GENDER_LABELS[detailOpp.required_gender]}
                    </span>
                  </div>
                )}
                {detailNat && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الجنسية المطلوبة</span>
                    <span className="font-bold text-[#071433]">{detailNat}</span>
                  </div>
                )}
                {detailOpp.start_date?.trim() && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">تاريخ البداية</span>
                    <span className="font-bold text-[#071433] tabular-nums" dir="ltr">
                      {detailOpp.start_date.trim()}
                    </span>
                  </div>
                )}
                {detailOpp.end_date?.trim() && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">تاريخ الانتهاء</span>
                    <span className="font-bold text-[#071433] tabular-nums" dir="ltr">
                      {detailOpp.end_date.trim()}
                    </span>
                  </div>
                )}
              </div>

              {(detailGenderStats.maleRequired !== null || detailGenderStats.femaleRequired !== null) && (
                <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-100 text-[11px] flex flex-wrap items-center gap-3">
                  {detailGenderStats.maleRequired !== null && (
                    <span className="font-bold text-[#071433] tabular-nums">
                      الذكور: مطلوب {detailGenderStats.maleRequired} • متبقٍ {detailGenderStats.maleRemaining}
                    </span>
                  )}
                  {detailGenderStats.femaleRequired !== null && (
                    <span className="font-bold text-[#071433] tabular-nums">
                      الإناث: مطلوب {detailGenderStats.femaleRequired} • متبقٍ {detailGenderStats.femaleRemaining}
                    </span>
                  )}
                </div>
              )}

              {detailOpp.conditions?.trim() && (
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs space-y-1">
                  <div className="font-bold text-[#071433] inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#c59b27]" />
                    <span>الشروط والمتطلبات</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                    <RichTextTokens text={detailOpp.conditions.trim()} onNavigate={onNavigate} />
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                {detailStatus.canApply && (
                  <button
                    type="button"
                    onClick={() => openApplyModal(detailOpp)}
                    className="px-5 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl cursor-pointer"
                  >
                    بـادر الآن
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailOpp(null)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Apply Modal */}
      {applyOpp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4"
          onClick={() => {
            if (!isSubmitting) setApplyOpp(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl text-right space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <span className="text-[11px] font-bold text-[#0956e8] block">التقديم على فرصة تطوعية</span>
                <h3 className="text-base font-black text-[#071433] mt-0.5">{applyOpp.title}</h3>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setApplyOpp(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submitSuccess ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2 font-black text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>تم استلام طلب التطوع بنجاح</span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    {submitSuccess.syncedToCloud
                      ? `تم تسجيل ترشحك لفرصة «${submitSuccess.oppTitle}» ومزامنته مباشرة مع إدارة التطوع في السحابة.`
                      : `تم حفظ طلبك لفرصة «${submitSuccess.oppTitle}» محلياً، وسيتم إرساله تلقائياً للخادم فور عودة الاتصال.`}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setApplyOpp(null)}
                    className="px-5 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl cursor-pointer"
                  >
                    حسناً
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="space-y-3.5 text-xs">
                {isPrefilling && (
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 font-bold flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>جاري جلب بيانات حسابك لتعبئة النموذج تلقائياً...</span>
                  </div>
                )}
                {submitError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    value={volunteerName}
                    onChange={(e) => setVolunteerName(e.target.value)}
                    placeholder="الاسم الثلاثي"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none font-bold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">رقم الجوال *</label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={volunteerPhone}
                      onChange={(e) => setVolunteerPhone(e.target.value)}
                      placeholder="+967 ..."
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={volunteerEmail}
                      onChange={(e) => setVolunteerEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      الجنس{' '}
                      {applyOpp.required_gender === 'male' || applyOpp.required_gender === 'female'
                        ? '*'
                        : '(اختياري)'}
                    </label>
                    <select
                      value={applicantGender}
                      onChange={(e) => setApplicantGender(e.target.value as '' | 'male' | 'female')}
                      required={
                        applyOpp.required_gender === 'male' || applyOpp.required_gender === 'female'
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none bg-white font-bold"
                    >
                      <option value="">غير محدد</option>
                      <option value="male">ذكر</option>
                      <option value="female">أنثى</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">الجنسية (اختياري)</label>
                    <input
                      type="text"
                      value={applicantNationality}
                      onChange={(e) => setApplicantNationality(e.target.value)}
                      placeholder="مثال: يمني"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">المدينة / المحافظة (اختياري)</label>
                  <input
                    type="text"
                    value={applicantCity}
                    onChange={(e) => setApplicantCity(e.target.value)}
                    placeholder="مثال: مأرب / عدن / تعز"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">المهارات والخبرة والدافع</label>
                  <textarea
                    rows={3}
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="اذكر أبرز مهاراتك أو خبرتك المناسبة لهذه الفرصة..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none resize-none"
                  />
                </div>

                <PrivacyNoticeLink
                  actionLabel="بإرسال طلب التطوع"
                  onNavigate={onNavigate}
                  onBeforeNavigate={() => setApplyOpp(null)}
                />

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setApplyOpp(null)}
                    className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmitting ? 'جاري الإرسال...' : 'إرسال طلب التطوع'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
