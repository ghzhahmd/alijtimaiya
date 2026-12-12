/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * قسم عرض المشاريع، المبادرات، والحملات في الصفحة الرئيسية
 * بطاقات احترافية متحركة (Animated Cards) مع أزرار تفاعلية للمشاركة والتبرع المباشر
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  FolderKanban,
  Lightbulb,
  Flame,
  HeartHandshake,
  UserPlus,
  MapPin,
  Users,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  Layers,
  Award,
  Share2,
  ArrowLeft,
} from 'lucide-react';
import { dbPhase2 } from '../services/db_phase2';
import { dbService } from '../services/db';
import { authService } from '../services/auth';
import { adEngine, ADS_UPDATED_EVENT } from '../services/ad_engine';
import { Project, Initiative, Campaign } from '../types/phase2';
import { Advertisement } from '../types/phase3';
import { PaymentConfirmationModal } from './PaymentConfirmationModal';
import { validateEmail } from '../utils/emailValidator';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { SocialShareButtons } from './SocialShareButtons';
import { getSafeAdTargetHref } from './AdBanner';
import { buildShortShareUrl, matchesShareIdentifier } from '../utils/shareLinks';
import { resolveHomeSectionTitle } from '../utils/sectionTitleStyle';
import {
  filterPublicCampaigns,
  filterPublicInitiatives,
  filterPublicProjects,
} from '../utils/supabaseCacheValidators';
import { RichTextTokens } from './RichTextTokens';

interface ShowcaseSectionProps {
  onNavigate: (path: string) => void;
  showImpactCta?: boolean;
}

type ShowcaseFilter = 'all' | 'projects' | 'initiatives' | 'campaigns';

export const ShowcaseSection: React.FC<ShowcaseSectionProps> = ({ onNavigate, showImpactCta = true }) => {
  const [activeFilter, setActiveFilter] = useState<ShowcaseFilter>('all');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState(() => dbService.getSettings());
  const [inFeedAds, setInFeedAds] = useState<Advertisement[]>(() => {
    const s = dbService.getSettings();
    return s?.value?.show_ads_banner !== false
      ? adEngine.getActiveAdsByPlacements(['in_feed_projects', 'inline_content'])
      : [];
  });
  const recordedAdImpressionsRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    const handleFilterChange = (e: Event) => {
      const customEvt = e as CustomEvent<{ filter?: ShowcaseFilter }>;
      if (customEvt.detail?.filter) {
        setActiveFilter(customEvt.detail.filter);
      }
    };

    const refreshAds = (settingsSnapshot?: any) => {
      const activeSettings = settingsSnapshot || dbService.getSettings();
      const allowed = activeSettings?.value?.show_ads_banner !== false;
      setInFeedAds(allowed ? adEngine.getActiveAdsByPlacements(['in_feed_projects', 'inline_content']) : []);
    };

    const handleSettingsUpdate = (e: Event) => {
      const customEvt = e as CustomEvent;
      const updated = customEvt.detail || dbService.getSettings();
      setSiteSettings(updated);
      refreshAds(updated);
    };

    const handleAdsUpdate = () => refreshAds();

    refreshAds();
    window.addEventListener('al_ijtimaiah_showcase_filter', handleFilterChange);
    window.addEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
    window.addEventListener(ADS_UPDATED_EVENT, handleAdsUpdate);
    return () => {
      window.removeEventListener('al_ijtimaiah_showcase_filter', handleFilterChange);
      window.removeEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
      window.removeEventListener(ADS_UPDATED_EVENT, handleAdsUpdate);
    };
  }, []);

  useEffect(() => {
    inFeedAds.forEach((ad) => {
      if (!recordedAdImpressionsRef.current.has(ad.id)) {
        recordedAdImpressionsRef.current.add(ad.id);
        adEngine.recordImpression(ad.id);
      }
    });
  }, [inFeedAds]);

  // تحميل العناصر تفاعلياً من خطاف البيانات اللحظي
  const {
    projects: allProjects,
    initiatives: allInitiatives,
    campaigns: allCampaigns,
    donations: _liveDonations,
    isSyncing,
    hasCompletedInitialSync,
  } = usePhase2Data();

  const projects: Project[] = React.useMemo(() => {
    return filterPublicProjects(allProjects);
  }, [allProjects]);

  const initiatives: Initiative[] = React.useMemo(() => {
    return filterPublicInitiatives(allInitiatives);
  }, [allInitiatives]);

  const campaigns: Campaign[] = React.useMemo(() => {
    return filterPublicCampaigns(allCampaigns).filter(
      (c) => c.status === 'active' || c.status === 'completed'
    );
  }, [allCampaigns]);

  // دعم التوجيه المباشر والتركيز التلقائي للبطاقة المشاركة (Deep Linking & Short URLs: /c/:id, /i/:id, /p/:id)
  useEffect(() => {
    const handleDeepLink = () => {
      if (typeof window === 'undefined') return;
      const pathname = window.location.pathname || '';
      const params = new URLSearchParams(window.location.search);

      let campCode = params.get('camp_id') || params.get('campaign') || '';
      let initCode = params.get('init_id') || params.get('initiative') || '';
      let projCode = params.get('proj_id') || params.get('project') || '';

      // التقاط المسارات المختصرة النظيفة: /campaign/:id ، /initiative/:id ، /development/:id (مع دعم الروابط السابقة)
      const pathParts = pathname.split('/').filter(Boolean);
      if (pathParts.length >= 2) {
        const prefix = pathParts[0].toLowerCase();
        const code = pathParts[1];
        if (prefix === 'campaign' || prefix === 'c') campCode = code;
        else if (prefix === 'initiative' || prefix === 'i') initCode = code;
        else if (prefix === 'development' || prefix === 'project' || prefix === 'p') projCode = code;
      }

      let targetId = '';
      if (campCode) {
        setActiveFilter('campaigns');
        const matched = campaigns.find((c) => matchesShareIdentifier(c, campCode));
        targetId = matched ? `camp-${matched.id}` : `camp-${campCode}`;
      } else if (initCode) {
        setActiveFilter('initiatives');
        const matched = initiatives.find((i) => matchesShareIdentifier(i, initCode));
        targetId = matched ? `init-${matched.id}` : `init-${initCode}`;
      } else if (projCode) {
        setActiveFilter('projects');
        const matched = projects.find((p) => matchesShareIdentifier(p, projCode));
        targetId = matched ? `proj-${matched.id}` : `proj-${projCode}`;
      } else if (window.location.hash.startsWith('#camp-')) {
        setActiveFilter('campaigns');
        targetId = window.location.hash.substring(1);
      } else if (window.location.hash.startsWith('#init-')) {
        setActiveFilter('initiatives');
        targetId = window.location.hash.substring(1);
      } else if (window.location.hash.startsWith('#proj-')) {
        setActiveFilter('projects');
        targetId = window.location.hash.substring(1);
      }

      if (targetId) {
        setHighlightedId(targetId);
        setTimeout(() => {
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 450);
        setTimeout(() => {
          setHighlightedId(null);
        }, 5500);
      }
    };

    handleDeepLink();
    window.addEventListener('hashchange', handleDeepLink);
    window.addEventListener('popstate', handleDeepLink);
    return () => {
      window.removeEventListener('hashchange', handleDeepLink);
      window.removeEventListener('popstate', handleDeepLink);
    };
  }, [projects, initiatives, campaigns]);

  // Modal states
  const [donateModalOpen, setDonateModalOpen] = useState(false);
  const [selectedDonationTarget, setSelectedDonationTarget] = useState<string>('حملة الدعم العام');

  const [volunteerModalOpen, setVolunteerModalOpen] = useState(false);
  const [selectedVolunteerTarget, setSelectedVolunteerTarget] = useState<{ id: string; title: string; type: 'project' | 'initiative' | 'campaign' } | null>(null);
  const [volunteerName, setVolunteerName] = useState('');
  const [volunteerPhone, setVolunteerPhone] = useState('');
  const [volunteerEmail, setVolunteerEmail] = useState('');
  const [volunteerRole, setVolunteerRole] = useState('تطوع ميداني وتنفيذي');
  const [volunteerNotes, setVolunteerNotes] = useState('');
  const [volunteerSuccess, setVolunteerSuccess] = useState(false);
  const [volunteerError, setVolunteerError] = useState('');

  const handleOpenDonate = (title: string) => {
    setSelectedDonationTarget(title);
    setDonateModalOpen(true);
  };

  useEffect(() => {
    if (!volunteerModalOpen) return;
    const applyUserProfile = (user: { full_name?: string; phone?: string; email?: string } | null | undefined) => {
      if (!user) return;
      if (user.full_name) setVolunteerName((prev) => prev || user.full_name || '');
      if (user.phone) setVolunteerPhone((prev) => prev || user.phone || '');
      if (user.email) setVolunteerEmail((prev) => prev || user.email || '');
    };
    const unsub = authService.subscribe((state) => applyUserProfile(state.user));
    authService.refreshCurrentUserProfile().then((user) => applyUserProfile(user));
    return () => unsub();
  }, [volunteerModalOpen]);

  const handleOpenVolunteer = (id: string, title: string, type: 'project' | 'initiative' | 'campaign') => {
    const currentUser = authService.getState().user;
    setSelectedVolunteerTarget({ id, title, type });
    setVolunteerName(currentUser?.full_name || '');
    setVolunteerPhone(currentUser?.phone || '');
    setVolunteerEmail(currentUser?.email || '');
    setVolunteerSuccess(false);
    setVolunteerError('');
    setVolunteerModalOpen(true);
  };

  const handleSubmitVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    setVolunteerError('');
    if (!volunteerName.trim() || !volunteerPhone.trim() || !selectedVolunteerTarget) return;

    if (volunteerEmail.trim()) {
      const emailCheck = validateEmail(volunteerEmail.trim());
      if (!emailCheck.isValid) {
        setVolunteerError(emailCheck.error || 'البريد الإلكتروني المدخل غير صالح');
        return;
      }
    }

    await dbPhase2.applyForVolunteeringAsync({
      opportunity_id: selectedVolunteerTarget.id,
      opportunity_title: selectedVolunteerTarget.title,
      volunteer_name: volunteerName.trim(),
      volunteer_phone: volunteerPhone.trim(),
      volunteer_email: volunteerEmail.trim() || `${volunteerPhone.trim()}@volunteer.community`,
      skills: `${volunteerRole} | ${volunteerNotes.trim() || 'مشاركة وتطوع في المبادرة أو المشروع'}`,
    });

    setVolunteerSuccess(true);
    setTimeout(() => {
      setVolunteerModalOpen(false);
      setVolunteerName('');
      setVolunteerPhone('');
      setVolunteerEmail('');
      setVolunteerNotes('');
      setVolunteerSuccess(false);
      setVolunteerError('');
    }, 2500);
  };

  const totalCount = projects.length + initiatives.length + campaigns.length;

  // عرض هيكل تحميل أنيق أثناء التزامن الأولي قبل توفر البيانات
  if (totalCount === 0 && inFeedAds.length === 0) {
    if (isSyncing && !hasCompletedInitialSync) {
      return (
        <section
          id="showcase-section"
          aria-label="جاري تحميل المشاريع والمبادرات والحملات"
          className="scroll-mt-20 pt-8 pb-12 sm:pt-12 sm:pb-16 lg:pt-14 lg:pb-20 bg-[#faf9f6] border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-8 space-y-3">
              <div className="h-7 w-72 max-w-full rounded-xl skeleton-shimmer" />
              <div className="flex gap-2">
                <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
                <div className="h-9 w-32 rounded-xl skeleton-shimmer" />
                <div className="h-9 w-32 rounded-xl skeleton-shimmer" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-2xs"
                >
                  <div className="w-full aspect-[16/9] skeleton-shimmer" />
                  <div className="p-6 space-y-3.5">
                    <div className="flex justify-between">
                      <div className="h-5 w-24 rounded-full skeleton-shimmer" />
                      <div className="h-5 w-16 rounded-md skeleton-shimmer" />
                    </div>
                    <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
                    <div className="h-3.5 w-full rounded-md skeleton-shimmer" />
                    <div className="h-3.5 w-2/3 rounded-md skeleton-shimmer" />
                    <div className="pt-3 border-t border-slate-100 flex gap-2">
                      <div className="h-9 flex-1 rounded-xl skeleton-shimmer" />
                      <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }
    return null;
  }

  const renderInFeedAdCard = (ad: Advertisement, slotKey: string) => {
    const safeHref = getSafeAdTargetHref(ad.target_url);
    const isInternal = Boolean(safeHref && (safeHref.startsWith('/') || safeHref.startsWith('#')));

    const handleAdClick = (e: React.MouseEvent) => {
      adEngine.recordClick(ad.id);
      if (isInternal && safeHref) {
        e.preventDefault();
        if (safeHref.startsWith('#')) {
          document.getElementById(safeHref.slice(1))?.scrollIntoView({ behavior: 'smooth' });
        } else {
          onNavigate(safeHref);
        }
      }
    };

    if (ad.type === 'html_sandbox' && ad.sandbox_html) {
      return (
        <div
          key={slotKey}
          className="group relative bg-white rounded-3xl border border-amber-200/80 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col overflow-hidden text-right"
        >
          <span className="absolute top-3 right-3 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
            إعلان
          </span>
          <iframe
            srcDoc={ad.sandbox_html}
            sandbox="allow-scripts"
            title={ad.title}
            className="w-full h-full min-h-[280px] border-0 block"
          />
        </div>
      );
    }

    const mediaNode = (
      <div className="relative w-full h-full min-h-[260px] sm:min-h-[300px] bg-slate-100 overflow-hidden flex-1 ad-sheen-overlay">
        {ad.image_url ? (
          <img
            src={ad.image_url}
            alt={ad.title}
            className="w-full h-full object-cover object-center ad-ken-burns-soft transition-transform duration-700 group-hover:scale-105 block"
            loading="lazy"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png';
            }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] text-white p-6 text-center font-bold text-sm">
            {ad.title}
          </div>
        )}
        <span className="absolute top-3 right-3 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-amber-800 border border-amber-200 shadow-xs backdrop-blur-xs ad-badge-glow">
          إعلان
        </span>
      </div>
    );

    return (
      <div
        key={slotKey}
        className="group relative bg-white rounded-3xl border border-amber-200/80 shadow-sm hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 flex flex-col overflow-hidden text-right ad-animate-entrance ad-glow-frame"
      >
        <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-500 via-blue-600 to-amber-500 group-hover:h-2 transition-all duration-300 z-10" />
        {safeHref ? (
          <a
            href={safeHref}
            target={isInternal ? undefined : '_blank'}
            rel={isInternal ? undefined : 'noopener noreferrer'}
            onClick={handleAdClick}
            aria-label={ad.title}
            className="flex-1 flex flex-col cursor-pointer"
          >
            {mediaNode}
          </a>
        ) : (
          mediaNode
        )}
      </div>
    );
  };

  return (
    <section id="showcase-section" className="scroll-mt-20 pt-10 pb-14 sm:pt-14 sm:pb-18 lg:pt-16 lg:pb-20 bg-[#faf9f6] border-t border-slate-200/80 relative overflow-hidden">
      {/* Decorative editorial grid */}
      <div className="absolute inset-0 editorial-light-grid opacity-70 pointer-events-none" />
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#0956e8]/[0.03] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 left-1/4 w-96 h-96 bg-[#c59b27]/[0.04] rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="mb-7 sm:mb-9 text-right">
          <div className="pb-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#04194a] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
                <Layers className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </div>
              <div>
                {(() => {
                  const heading = resolveHomeSectionTitle(
                    siteSettings?.value,
                    'showcase',
                    'المشاريع والمبادرات'
                  );
                  return (
                    <h2
                      className="text-lg sm:text-2xl font-black text-[#071433] tracking-tight"
                      style={heading.style}
                    >
                      {heading.text}
                    </h2>
                  );
                })()}
                <div className="flex items-center gap-1 mt-1.5">
                  <span className="w-8 h-0.5 rounded-full bg-[#0956e8]" />
                  <span className="w-3.5 h-0.5 rounded-full bg-[#c59b27]" />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onNavigate(
                  activeFilter === 'campaigns'
                    ? '/campaigns'
                    : activeFilter === 'initiatives'
                      ? '/initiatives'
                      : '/projects'
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#071433] hover:text-white bg-white hover:bg-[#0956e8] border border-slate-200 hover:border-[#0956e8] shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>المزيد</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Filter Navigation Tabs (Unified Horizontal Scrollable Bar) */}
          <div className="flex items-center justify-start gap-2 overflow-x-auto no-scrollbar py-1 -mx-1 px-1">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
                activeFilter === 'all'
                  ? 'bg-[#0956e8] text-white shadow-md shadow-[#0956e8]/25'
                  : 'bg-white text-slate-600 hover:text-[#0956e8] border border-slate-200/80 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>الكل</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${activeFilter === 'all' ? 'bg-blue-800/80 text-white font-bold' : 'bg-slate-100 text-slate-600'}`}>
                {totalCount}
              </span>
            </button>

            {projects.length > 0 && (
              <button
                onClick={() => setActiveFilter('projects')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
                  activeFilter === 'projects'
                    ? 'bg-blue-700 text-white shadow-md shadow-blue-700/20'
                    : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                <FolderKanban className={`w-3.5 h-3.5 shrink-0 ${activeFilter === 'projects' ? 'text-white' : 'text-blue-500'}`} />
                <span>المشاريع التنموية</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${activeFilter === 'projects' ? 'bg-blue-800 text-blue-100' : 'bg-slate-100 text-slate-600'}`}>
                  {projects.length}
                </span>
              </button>
            )}

            {initiatives.length > 0 && (
              <button
                onClick={() => setActiveFilter('initiatives')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
                  activeFilter === 'initiatives'
                    ? 'bg-purple-700 text-white shadow-md shadow-purple-700/20'
                    : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                <Lightbulb className={`w-3.5 h-3.5 shrink-0 ${activeFilter === 'initiatives' ? 'text-white' : 'text-purple-500'}`} />
                <span>المبادرات المجتمعية</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${activeFilter === 'initiatives' ? 'bg-purple-800 text-purple-100' : 'bg-slate-100 text-slate-600'}`}>
                  {initiatives.length}
                </span>
              </button>
            )}

            {campaigns.length > 0 && (
              <button
                onClick={() => setActiveFilter('campaigns')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
                  activeFilter === 'campaigns'
                    ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                    : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                <Flame className={`w-3.5 h-3.5 shrink-0 ${activeFilter === 'campaigns' ? 'text-white' : 'text-amber-500'}`} />
                <span>الحملات الاجتماعية</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${activeFilter === 'campaigns' ? 'bg-amber-700 text-amber-100' : 'bg-slate-100 text-slate-600'}`}>
                  {campaigns.length}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Cards Grid with Animation / Empty State */}
        {totalCount === 0 && inFeedAds.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center max-w-xl mx-auto shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-4 border border-blue-100">
              <FolderKanban className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-800 mb-2">لا توجد سجلات معروضة حالياً</h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              يتم استعراض المشاريع والمبادرات والحملات فور إدراجها واعتمادها في لوحة الإدارة وقاعدة البيانات.
            </p>
            <button
              onClick={() => handleOpenDonate('حملة الدعم العام')}
              className="px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer"
            >
              المساهمة العامة في مشاريع المنصة
            </button>
          </div>
        ) : (() => {
          const itemCards: React.ReactNode[] = [];
          if (activeFilter === 'all' || activeFilter === 'projects') {
            projects.forEach((proj) => {
                const { rate: percent } = dbPhase2.getProjectProgress(proj);
                const projCover =
                  proj.image_url && proj.image_url !== '/logo-reform.svg'
                    ? proj.image_url
                    : proj.images?.find((img) => Boolean(img && img !== '/logo-reform.svg')) || null;
                const hasCustomImage = Boolean(projCover);
                const projShareUrl = buildShortShareUrl('development', proj);
                const isHighlighted = highlightedId === `proj-${proj.id}`;

                itemCards.push(
                  <div
                    key={`proj-${proj.id}`}
                    id={`proj-${proj.id}`}
                    className={`group relative bg-white rounded-2xl sm:rounded-3xl border shadow-xs hover:shadow-xl hover:shadow-[#04194a]/10 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden text-right ${
                      isHighlighted
                        ? 'border-blue-500 ring-4 ring-blue-500/40 shadow-xl scale-[1.02]'
                        : 'border-slate-200/90 hover:border-[#c59b27]/55'
                    }`}
                  >
                    {/* Top architectural hairline */}
                    <div className="h-1 w-full bg-gradient-to-r from-[#0956e8] via-sky-400 to-[#04194a] shrink-0" />

                    {/* Smart Project Cover Image Banner */}
                    {hasCustomImage && (
                      <div className="w-full aspect-[16/9] bg-slate-100 overflow-hidden relative border-b border-slate-100">
                        <img
                          src={projCover!}
                          alt={proj.title}
                          className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            (e.target as HTMLElement).parentElement!.style.display = 'none';
                          }}
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06328a]/35 via-transparent to-transparent" />
                      </div>
                    )}

                    <div className="p-6 space-y-4">
                      {/* Header tags */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#0956e8]">
                          <FolderKanban className="w-3.5 h-3.5 text-[#0956e8]" />
                          <span>مشروع تنموي</span>
                        </span>

                      <span className="text-[11px] font-bold text-slate-500">
                        {proj.status === 'ongoing' ? 'جاري التنفيذ' : proj.status === 'completed' ? 'مكتمل' : 'قيد التخطيط'}
                      </span>
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-black text-[#071433] group-hover:text-[#0956e8] transition-colors line-clamp-2">
                      {proj.title}
                    </h3>

                    {/* Description */}
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      <RichTextTokens text={proj.description || proj.goal} onNavigate={onNavigate} />
                    </p>

                    {/* Clean inline metadata */}
                    {(proj.location || proj.beneficiary_group) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-500">
                        {proj.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                            <span>{proj.location}</span>
                          </span>
                        )}
                        {proj.beneficiary_group && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                            <span>{proj.beneficiary_group}</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Progress Bar */}
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between text-xs tabular-nums font-bold">
                        <span className="text-blue-700">نسبة الإنجاز الفعلي</span>
                        <span className="text-slate-800">{percent}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-600 to-sky-500 rounded-full transition-all duration-700"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* شريط التفاعل والمشاركة (أيقونات التواصل الاجتماعي في مكان زر المشاركة المحذوف بجانب الدعم المالي) */}
                  <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap">
                    {proj.show_social_share !== false && (
                      <div className="flex items-center justify-center shrink-0">
                        <SocialShareButtons
                          title={proj.title}
                          summary={proj.description || proj.goal}
                          url={projShareUrl}
                          imageUrl={projCover || undefined}
                          categoryLabel="مشروع تنموي"
                        />
                      </div>
                    )}

                    {/* الدعم المالي والتبرع */}
                    <button
                      onClick={() => handleOpenDonate(proj.title)}
                      className="flex-1 min-w-[115px] py-2.5 px-3 rounded-xl text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] border border-[#c59b27]/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs hover:shadow-md"
                      title="الدعم المالي المباشر للمشروع"
                    >
                      <HeartHandshake className="w-3.5 h-3.5 text-[#e5b842] shrink-0" />
                      <span>الدعم المالي</span>
                    </button>
                  </div>
                </div>
                );
              });
          }

          /* 2. Initiatives Cards */
          if (activeFilter === 'all' || activeFilter === 'initiatives') {
            initiatives.forEach((init) => {
              const { rate: impactRate } = dbPhase2.getInitiativeProgress(init);
              const hasCustomImage = Boolean(
                (init.cover_image && init.cover_image !== '/logo-reform.svg') ||
                (init.image_url && init.image_url !== '/logo-reform.svg')
              );
              const displayImage =
                init.cover_image && init.cover_image !== '/logo-reform.svg'
                  ? init.cover_image
                  : init.image_url;
              const initShareUrl = buildShortShareUrl('initiative', init);
              const isHighlighted = highlightedId === `init-${init.id}`;

              itemCards.push(
                <div
                  key={`init-${init.id}`}
                  id={`init-${init.id}`}
                  className={`group relative bg-white rounded-2xl sm:rounded-3xl border shadow-xs hover:shadow-xl hover:shadow-[#04194a]/10 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden text-right ${
                    isHighlighted
                      ? 'border-purple-500 ring-4 ring-purple-500/40 shadow-xl scale-[1.02]'
                      : 'border-slate-200/90 hover:border-[#c59b27]/55'
                  }`}
                >
                  {/* Top architectural hairline */}
                  <div className="h-1 w-full bg-gradient-to-r from-purple-600 via-fuchsia-400 to-indigo-600 shrink-0" />

                  {/* Smart Initiative Cover Image Banner */}
                  {hasCustomImage && (
                    <div className="w-full aspect-[16/9] bg-slate-100 overflow-hidden relative border-b border-slate-100">
                      <img
                        src={displayImage}
                        alt={init.name}
                        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          (e.target as HTMLElement).parentElement!.style.display = 'none';
                        }}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06328a]/35 via-transparent to-transparent" />
                    </div>
                  )}

                  <div className="p-6 space-y-4">
                    {/* Header tags */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-purple-700">
                        <Lightbulb className="w-3.5 h-3.5 text-purple-600" />
                        <span>مبادرة مجتمعية</span>
                      </span>

                      <span className="text-[11px] font-bold text-slate-500">
                        {init.stage === 'idea' ? 'مرحلة الفكرة' : init.stage === 'study' ? 'دراسة الجدوى' : init.stage === 'approved' ? 'معتمدة' : 'قيد التنفيذ'}
                      </span>
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-black text-[#071433] group-hover:text-purple-700 transition-colors line-clamp-2">
                      {init.name}
                    </h3>

                    {/* Goal & Problem */}
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      <RichTextTokens text={init.goal || init.solutions || init.problem} onNavigate={onNavigate} />
                    </p>

                    {/* Clean inline metadata */}
                    {(init.location || init.beneficiary_group) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-500">
                        {init.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                            <span>{init.location}</span>
                          </span>
                        )}
                        {init.beneficiary_group && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                            <span>{init.beneficiary_group}</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Indicators */}
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between text-xs tabular-nums font-bold">
                        <span className="text-purple-700">مؤشر التقدم بالمبادرة</span>
                        <span className="text-slate-800">{impactRate}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-purple-600 to-indigo-500 rounded-full transition-all duration-700"
                          style={{ width: `${impactRate}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* شريط التفاعل والمشاركة (أيقونات التواصل الاجتماعي في مكان زر المشاركة والمساهمة المحذوف بجانب دعم المبادرة) */}
                  <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap">
                    {init.show_social_share !== false && (
                      <div className="flex items-center justify-center shrink-0">
                        <SocialShareButtons
                          title={init.name}
                          summary={init.goal || init.solutions || init.problem}
                          url={initShareUrl}
                          imageUrl={displayImage || undefined}
                          categoryLabel="مبادرة مجتمعية"
                        />
                      </div>
                    )}

                    {/* الدعم المالي والتبرع */}
                    <button
                      onClick={() => handleOpenDonate(init.name)}
                      className="flex-1 min-w-[115px] py-2.5 px-3 rounded-xl text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs hover:shadow-md"
                      title="رعاية ودعم المبادرة مالياً"
                    >
                      <HeartHandshake className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>دعم المبادرة</span>
                    </button>
                  </div>
                </div>
                );
              });
          }

          /* 3. Campaigns Cards */
          if (activeFilter === 'all' || activeFilter === 'campaigns') {
            campaigns.forEach((camp) => {
              const { rate: percent, totalContributions: currentAchieved, donorCount } = dbPhase2.getCampaignProgress(camp);
              const hasCustomImage = Boolean(
                (camp.cover_image && camp.cover_image !== '/logo-reform.svg') ||
                (camp.image_url && camp.image_url !== '/logo-reform.svg')
              );
              const displayImage = (camp.cover_image && camp.cover_image !== '/logo-reform.svg') ? camp.cover_image : camp.image_url;
              const campShareUrl = buildShortShareUrl('campaign', camp);
              const isHighlighted = highlightedId === `camp-${camp.id}`;

              itemCards.push(
                <div
                  key={`camp-${camp.id}`}
                  id={`camp-${camp.id}`}
                  className={`group relative bg-white rounded-2xl sm:rounded-3xl border shadow-xs hover:shadow-xl hover:shadow-[#04194a]/10 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden text-right ${
                    isHighlighted
                      ? 'border-amber-500 ring-4 ring-amber-500/40 shadow-xl scale-[1.02]'
                      : 'border-slate-200/90 hover:border-[#c59b27]/55'
                  }`}
                >
                  {/* Top architectural hairline */}
                  <div className="h-1 w-full bg-gradient-to-r from-[#c59b27] via-amber-400 to-rose-500 shrink-0" />

                  {/* Smart Campaign Cover Image Banner */}
                  {hasCustomImage && (
                    <div className="w-full aspect-[16/9] bg-slate-100 overflow-hidden relative border-b border-slate-100">
                      <img
                        src={displayImage}
                        alt={camp.title}
                        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          (e.target as HTMLElement).parentElement!.style.display = 'none';
                        }}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06328a]/35 via-transparent to-transparent" />
                    </div>
                  )}

                  <div className="p-6 space-y-4">
                    {/* Header tags */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-700">
                        <Flame className="w-3.5 h-3.5 text-amber-600" />
                        <span>حملة اجتماعية جارية</span>
                      </span>

                      {/* وسم إغاثة عاجلة / شارة الحملة - تحكم كامل للأدمن (إظهار، إخفاء، تعديل، حذف) */}
                      {camp.show_badge !== false && (
                        (camp.badge_label !== undefined ? camp.badge_label.trim() : (camp.type === 'urgent' ? 'إغاثة عاجلة' : '')) !== ''
                      ) && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200/60">
                          {camp.badge_label !== undefined && camp.badge_label.trim() !== ''
                            ? camp.badge_label
                            : (camp.type === 'urgent' ? 'إغاثة عاجلة' : (camp.custom_type_label || 'موسمية'))}
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-black text-[#071433] group-hover:text-amber-700 transition-colors line-clamp-2">
                      {camp.title}
                    </h3>

                    {/* Goal statement */}
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      <RichTextTokens text={camp.goal_statement} onNavigate={onNavigate} />
                    </p>

                    {/* Financial summary numbers */}
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between tabular-nums text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 block">المتحقق (المعتمد)</span>
                        <span className="font-bold text-amber-700 text-sm">
                          {currentAchieved.toLocaleString('ar-SA')} ر.س
                        </span>
                      </div>
                      <div className="text-left">
                        <span className="text-[10px] text-slate-400 block">الهدف التمويلي</span>
                        <span className="font-bold text-slate-800 text-sm">
                          {camp.target_amount.toLocaleString('ar-SA')} ر.س
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tabular-nums font-bold">
                        <span className="text-amber-700">نسبة التغطية</span>
                        <span className="text-slate-800">{percent}% ({donorCount} مساهم)</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-700"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* شريط التفاعل والمشاركة (أيقونات التواصل الاجتماعي في مكان زر التطوع بالحملة المحذوف بجانب التبرع الآن) */}
                  <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap">
                    {camp.show_social_share !== false && (
                      <div className="flex items-center justify-center shrink-0">
                        <SocialShareButtons
                          title={camp.title}
                          summary={camp.goal_statement}
                          url={campShareUrl}
                          imageUrl={displayImage || undefined}
                          categoryLabel="حملة اجتماعية"
                        />
                      </div>
                    )}

                    {/* الدعم المالي والتبرع */}
                    <button
                      onClick={() => handleOpenDonate(camp.title)}
                      className="flex-1 min-w-[115px] py-2.5 px-3 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs hover:shadow-md"
                      title="الدعم المالي المباشر للحملة"
                    >
                      <HeartHandshake className="w-3.5 h-3.5 text-white shrink-0" />
                      <span>التبرع الآن</span>
                    </button>
                  </div>
                </div>
                );
              });
          }

          // دمج البطاقات الإعلانية المنسقة بعد كل بطاقتين من المشاريع/المبادرات/الحملات
          const mixedCards: React.ReactNode[] = [];
          let adCursor = 0;
          itemCards.forEach((cardNode, idx) => {
            mixedCards.push(cardNode);
            if (inFeedAds.length > 0 && (idx + 1) % 2 === 0 && adCursor < inFeedAds.length) {
              const ad = inFeedAds[adCursor];
              mixedCards.push(renderInFeedAdCard(ad, `infeed-ad-${ad.id}-${idx}`));
              adCursor++;
            }
          });
          if (itemCards.length <= 1 && inFeedAds.length > 0 && adCursor === 0) {
            const ad = inFeedAds[0];
            mixedCards.push(renderInFeedAdCard(ad, `infeed-ad-single-${ad.id}`));
          }

          return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {mixedCards}
            </div>
          );
        })()}

        {/* View Impact & Portal CTA */}
        {showImpactCta && (
          <div className="mt-12 p-6 sm:p-8 bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-6 text-right">
            <div className="space-y-1">
              <h4 className="text-base font-black text-[#071433]">
                هل ترغب في متابعة أثر تبرعك والتقارير المالية والشفافية؟
              </h4>
              <p className="text-xs text-slate-500">
                جميع التبرعات يتم توثيقها ومراجعتها بدقة من قِبل الإدارة، وننشر مخرجات الأثر بشفافية كاملة للجمهور.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                onClick={() => onNavigate('/impact')}
                className="px-5 py-2.5 text-xs font-bold text-[#0956e8] bg-blue-50/80 hover:bg-blue-100 rounded-xl transition flex items-center gap-2 cursor-pointer"
              >
                <Award className="w-4 h-4 text-[#0956e8]" />
                <span>استعراض سجل أثر التبرعات</span>
              </button>

              <button
                onClick={() => handleOpenDonate('حملة الدعم العام')}
                className="px-6 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] border border-[#c59b27]/40 rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer"
              >
                <HeartHandshake className="w-4 h-4 text-[#e5b842]" />
                <span>المساهمة العامة الآن</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Volunteer / Participate Modal */}
      {volunteerModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#05276b]/60 backdrop-blur-xs flex items-center justify-center p-4 text-right">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setVolunteerModalOpen(false)}
              className="absolute top-5 left-5 p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition"
            >
              <X className="w-5 h-5" />
            </button>

            {volunteerSuccess ? (
              <div className="py-8 text-center space-y-4">
                <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-black text-slate-900">تم تسجيل طلب المشاركة بنجاح!</h3>
                <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                  شكراً لحسك المجتمعي النبيل. سيتواصل معك منسق المبادرة أو المشروع عبر الهاتف المسجل لترتيب خطوات العمل الميداني.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitVolunteer} className="space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <div className="p-2 rounded-xl bg-blue-50 text-blue-700">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">طلب المشاركة والتطوع</h3>
                    <p className="text-xs text-blue-700 font-bold mt-0.5 truncate max-w-xs">
                      {selectedVolunteerTarget?.title}
                    </p>
                  </div>
                </div>

                {volunteerError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{volunteerError}</span>
                  </div>
                )}

                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل *</label>
                    <input
                      type="text"
                      required
                      placeholder="أدخل اسمك الكريم"
                      value={volunteerName}
                      onChange={(e) => setVolunteerName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف / واتساب *</label>
                      <input
                        type="tel"
                        required
                        placeholder="05XXXXXXXX"
                        value={volunteerPhone}
                        onChange={(e) => setVolunteerPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 tabular-nums text-left"
                        dir="ltr"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
                      <input
                        type="email"
                        placeholder="name@example.com"
                        value={volunteerEmail}
                        onChange={(e) => setVolunteerEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 tabular-nums text-left"
                        dir="ltr"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">المجال المفضل للمشاركة</label>
                    <select
                      value={volunteerRole}
                      onChange={(e) => setVolunteerRole(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold text-slate-700"
                    >
                      <option value="تطوع ميداني وتنفيذي">تطوع ميداني وتنفيذي</option>
                      <option value="استشارات فنية وتخطيطية">استشارات فنية وتخطيطية</option>
                      <option value="إعلام وصناعة محتوى">إعلام وصناعة محتوى وتوثيق</option>
                      <option value="تنسيق وعلاقات وشراكات">تنسيق وعلاقات وشراكات</option>
                      <option value="دعم لوجستي وتنظيمي">دعم لوجستي وتنظيمي</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات أو مهارات خاصة (اختياري)</label>
                    <textarea
                      rows={2}
                      placeholder="اذكر مهاراتك أو الوقت المتاح لك..."
                      value={volunteerNotes}
                      onChange={(e) => setVolunteerNotes(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setVolunteerModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition"
                  >
                    تأكيد إرسال طلب المشاركة
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Payment / Donation Confirmation Modal (prevents number manipulation & requires admin confirmation) */}
      <PaymentConfirmationModal
        isOpen={donateModalOpen}
        onClose={() => setDonateModalOpen(false)}
        defaultCampaignTitle={selectedDonationTarget}
        onConfirmed={() => {
          // Refresh counters / view
        }}
      />
    </section>
  );
};
