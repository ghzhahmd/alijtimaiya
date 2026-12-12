/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * الصفحة الرئيسية - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React from 'react';
import {
  ArrowLeft,
  Award,
  Users,
  Compass,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  Calendar,
  MapPin,
  Inbox,
  Sparkles,
  Coins,
  Clock,
  FolderKanban,
  Activity,
  Handshake,
  AlertCircle,
  RefreshCw,
  WifiOff,
  CheckCircle2,
  X,
  Loader2,
  Building2,
  FileText,
  Globe2,
  HeartHandshake as VolunteeringHeart,
} from 'lucide-react';
import { dbService, resolvePlatformLogo } from '../../services/db';
import { dbPhase2 } from '../../services/db_phase2';
import { authService } from '../../services/auth';
import { ShowcaseSection } from '../../components/ShowcaseSection';
import { MediaAndPodcastSection } from '../../components/MediaAndPodcastSection';
import { BreakingNewsTicker } from '../../components/BreakingNewsTicker';
import { SocialNewsTicker } from '../../components/SocialNewsTicker';
import { FeaturedNewsSection } from '../../components/FeaturedNewsSection';
import { HomeNewsEventsSection } from '../../components/HomeNewsEventsSection';
import { ProductiveFamiliesMarketSection } from '../../components/ProductiveFamiliesMarketSection';
import { SocialPhotosSection } from '../../components/SocialPhotosSection';
import { AdBanner } from '../../components/AdBanner';
import { RichTextTokens } from '../../components/RichTextTokens';
import { PrivacyNoticeLink } from '../../components/PrivacyNoticeLink';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { resolveHomeSectionTitle } from '../../utils/sectionTitleStyle';
import { resolveEffectivePrimaryColor } from '../../utils/brandTheme';
import { resolveHeroTexts } from '../../utils/heroContent';
import { VolunteerOpportunity } from '../../types/phase2';
import {
  EVENT_TYPE_LABELS,
  REQUIRED_GENDER_LABELS,
  DEFAULT_VOLUNTEER_SHOWCASE_CONFIG,
  computeRemainingRegistrationDays,
  getOpportunityTypeLabel,
  resolveOpportunityStatus,
  selectHomeVolunteerOpportunities,
  formatNationalityLabel,
  isNationalityCompatible,
  computeOpportunityGenderStats,
  sanitizeVolunteerImageUrl,
  sanitizeVolunteerLocation,
} from '../../utils/volunteerHelpers';
import { fetchAuthenticatedApplicantPrefill } from '../../utils/volunteerPrefill';
import { filterPublicPartners, filterPublicProjects } from '../../utils/supabaseCacheValidators';
import {
  resolveAutoAdvanceIntervalMs,
  computeNextCarouselIndex,
  computePrevCarouselIndex,
} from '../../utils/carouselHelpers';
import {
  HomeBodySectionId,
  normalizeHomeSectionsOrder,
} from '../../utils/homeSectionsConfig';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [settings, setSettings] = React.useState(() => dbService.getSettings());
  const homePage = dbService.getPageBySlug('home');
  const sections = homePage?.sections || [];

  React.useEffect(() => {
    const handleUpdate = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (customEvt.detail) {
        setSettings(customEvt.detail);
      } else {
        setSettings(dbService.getSettings());
      }
    };
    window.addEventListener('al_ijtimaiah_settings_updated', handleUpdate);
    return () => window.removeEventListener('al_ijtimaiah_settings_updated', handleUpdate);
  }, []);

  const {
    projects: allProjects,
    liveCounters,
    events: allEvents,
    partners: allPartners,
    partnersShowcaseConfig,
    volunteerOpportunities: allVolunteerOpps,
    volunteerShowcaseConfig,
    volunteerApplications: allVolunteerApps,
    transparencyItems: allTransparencyItems,
    publishedImpactStories,
    impactMakers: allImpactMakers,
    isSyncing,
    hasCompletedInitialSync,
    syncError,
    volunteerSyncError,
    refreshAll,
    resyncNow,
  } = usePhase2Data();
  const events = React.useMemo(
    () => allEvents.filter((e) => e.is_published !== false),
    [allEvents]
  );
  const impactProjects = React.useMemo(
    () =>
      filterPublicProjects(allProjects).filter(
        (p) => p.impact_summary && p.impact_summary.trim().length > 0
      ),
    [allProjects]
  );

  const [selectedVolDetail, setSelectedVolDetail] = React.useState<VolunteerOpportunity | null>(null);
  const [applyVolTarget, setApplyVolTarget] = React.useState<VolunteerOpportunity | null>(null);
  const [volUserId, setVolUserId] = React.useState<string | null>(null);
  const [volIsAuthenticated, setVolIsAuthenticated] = React.useState(false);
  const [volPrefillLoading, setVolPrefillLoading] = React.useState(false);
  const [volAutoFilledNote, setVolAutoFilledNote] = React.useState(false);
  const [volName, setVolName] = React.useState('');
  const [volPhone, setVolPhone] = React.useState('');
  const [volEmail, setVolEmail] = React.useState('');
  const [volGender, setVolGender] = React.useState<'' | 'male' | 'female'>('');
  const [volNationality, setVolNationality] = React.useState('');
  const [volCity, setVolCity] = React.useState('');
  const [volSkills, setVolSkills] = React.useState('');
  const [volSubmitting, setVolSubmitting] = React.useState(false);
  const [volError, setVolError] = React.useState<string | null>(null);
  const [volSuccess, setVolSuccess] = React.useState<{ title: string; synced: boolean } | null>(null);
  const [failedVolImages, setFailedVolImages] = React.useState<Record<string, boolean>>({});
  const lastVolUserIdRef = React.useRef<string | null>(null);

  // حالة السلايدر الأفقي للفرص التطوعية
  const volTrackRef = React.useRef<HTMLDivElement>(null);
  const [volSlideIdx, setVolSlideIdx] = React.useState(0);
  const [volCanScroll, setVolCanScroll] = React.useState(false);
  const [volHoverPaused, setVolHoverPaused] = React.useState(false);
  const [volTouchPaused, setVolTouchPaused] = React.useState(false);
  const [volInteractionTick, setVolInteractionTick] = React.useState(0);
  const volTouchTimerRef = React.useRef<number | null>(null);
  const volPointerDragRef = React.useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const activeVolConfig = volunteerShowcaseConfig || DEFAULT_VOLUNTEER_SHOWCASE_CONFIG;
  const volVis = activeVolConfig.visibility;
  const volIntervalMs = resolveAutoAdvanceIntervalMs(activeVolConfig.slide_interval_seconds, 5);

  const publicVolunteerOpps = React.useMemo(() => {
    return allVolunteerOpps.filter((opp) => {
      if (opp.is_open === false) return false;
      const rawStatus = String((opp as any).status || '').toLowerCase();
      if (rawStatus && rawStatus !== 'open' && rawStatus !== 'filled') return false;
      return true;
    });
  }, [allVolunteerOpps]);

  const filteredHomeVolunteers = React.useMemo(
    () => selectHomeVolunteerOpportunities(publicVolunteerOpps, activeVolConfig),
    [publicVolunteerOpps, activeVolConfig]
  );

  const scrollVolToIndex = React.useCallback((targetIdx: number) => {
    const el = volTrackRef.current;
    if (!el || el.children.length === 0) return;
    const clamped = Math.max(0, Math.min(targetIdx, el.children.length - 1));
    const cardEl = el.children[clamped] as HTMLElement | undefined;
    if (!cardEl) return;
    const elRect = el.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const deltaFromStart = cardRect.right - elRect.right;
    if (Math.abs(deltaFromStart) > 2) {
      el.scrollBy({ left: deltaFromStart, behavior: 'smooth' });
    }
    setVolSlideIdx(clamped);
  }, []);

  const stepVolCarousel = React.useCallback(
    (direction: 'next' | 'prev', manual = false) => {
      const total = filteredHomeVolunteers.length;
      if (total <= 1) return;
      const el = volTrackRef.current;
      if (!el) return;
      const maxScrollable = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScrollable <= 12) return;

      if (manual) {
        setVolInteractionTick((t) => t + 1);
      }

      if (direction === 'next') {
        const lastChild = el.children[total - 1] as HTMLElement | undefined;
        const elRect = el.getBoundingClientRect();
        const lastVisible = lastChild ? lastChild.getBoundingClientRect().left >= elRect.left - 8 : false;
        const nextIdx = computeNextCarouselIndex({
          currentIndex: volSlideIdx,
          totalItems: total,
          lastItemFullyVisible: lastVisible,
        });
        scrollVolToIndex(nextIdx);
      } else {
        const prevIdx = computePrevCarouselIndex({
          currentIndex: volSlideIdx,
          totalItems: total,
        });
        scrollVolToIndex(prevIdx);
      }
    },
    [filteredHomeVolunteers.length, scrollVolToIndex, volSlideIdx]
  );

  // إعادة موضع السلايدر عند تحديث القائمة
  React.useEffect(() => {
    setVolSlideIdx(0);
    setVolInteractionTick((t) => t + 1);
    const el = volTrackRef.current;
    if (el && el.children.length > 0) {
      const firstCard = el.children[0] as HTMLElement;
      const delta = firstCard.getBoundingClientRect().right - el.getBoundingClientRect().right;
      if (Math.abs(delta) > 2) {
        el.scrollBy({ left: delta, behavior: 'auto' });
      }
    }
  }, [filteredHomeVolunteers.length]);

  // التحريك التلقائي للسلايدر وفق المدة المحددة من لوحة الإدارة (0 = إيقاف تام) مع تنظيف المؤقتات
  React.useEffect(() => {
    if (
      volIntervalMs === null ||
      filteredHomeVolunteers.length <= 1 ||
      volHoverPaused ||
      volTouchPaused ||
      Boolean(selectedVolDetail) ||
      Boolean(applyVolTarget)
    ) {
      return;
    }
    const timerId = window.setInterval(() => {
      stepVolCarousel('next', false);
    }, volIntervalMs);
    return () => window.clearInterval(timerId);
  }, [
    volIntervalMs,
    filteredHomeVolunteers.length,
    volHoverPaused,
    volTouchPaused,
    selectedVolDetail,
    applyVolTarget,
    volInteractionTick,
    stepVolCarousel,
  ]);

  React.useEffect(() => {
    const updateScrollability = () => {
      const el = volTrackRef.current;
      setVolCanScroll(Boolean(el && el.scrollWidth - el.clientWidth > 12));
    };
    updateScrollability();
    const rafId = window.requestAnimationFrame(updateScrollability);
    window.addEventListener('resize', updateScrollability);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && volTrackRef.current) {
      ro = new ResizeObserver(updateScrollability);
      ro.observe(volTrackRef.current);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateScrollability);
      if (ro) ro.disconnect();
    };
  }, [filteredHomeVolunteers.length]);

  React.useEffect(() => {
    return () => {
      if (volTouchTimerRef.current !== null) {
        window.clearTimeout(volTouchTimerRef.current);
      }
    };
  }, []);

  // مسح أي بيانات سابقة عند تسجيل خروج المستخدم أو تبديل الحساب
  React.useEffect(() => {
    const unsub = authService.subscribe((state) => {
      const nextUid = state.user?.id || null;
      if (!nextUid && lastVolUserIdRef.current !== null) {
        setVolName('');
        setVolPhone('');
        setVolEmail('');
        setVolGender('');
        setVolNationality('');
        setVolCity('');
        setVolUserId(null);
        setVolIsAuthenticated(false);
        setVolAutoFilledNote(false);
      }
      lastVolUserIdRef.current = nextUid;
    });
    return unsub;
  }, []);

  // التعبئة التلقائية الآمنة عند فتح نافذة التقديم السريع
  React.useEffect(() => {
    if (!applyVolTarget) return;
    let active = true;
    setVolPrefillLoading(true);
    setVolAutoFilledNote(false);

    fetchAuthenticatedApplicantPrefill()
      .then((prefill) => {
        if (!active) return;
        setVolUserId(prefill.userId);
        setVolIsAuthenticated(prefill.isAuthenticated);
        if (prefill.isAuthenticated) {
          setVolName(prefill.fullName);
          setVolPhone(prefill.phone);
          setVolEmail(prefill.email);
          setVolGender(prefill.gender);
          setVolNationality(prefill.nationality);
          setVolCity(prefill.city);
          setVolAutoFilledNote(Boolean(prefill.fullName || prefill.phone || prefill.email));
        } else {
          setVolName('');
          setVolPhone('');
          setVolEmail('');
          setVolGender('');
          setVolNationality('');
          setVolCity('');
          setVolAutoFilledNote(false);
        }
      })
      .finally(() => {
        if (active) setVolPrefillLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyVolTarget?.id]);

  const handleOpenHomeVolApply = (opp: VolunteerOpportunity) => {
    setSelectedVolDetail(null);
    setApplyVolTarget(opp);
    setVolError(null);
    setVolSuccess(null);
  };

  const handleHomeVolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyVolTarget || volSubmitting) return;
    setVolError(null);
    if (!volName.trim() || !volPhone.trim()) {
      setVolError('يرجى إدخال الاسم الكامل ورقم الجوال للتقديم.');
      return;
    }

    const reqGender = applyVolTarget.required_gender;
    if ((reqGender === 'male' || reqGender === 'female') && !volGender) {
      setVolError('يرجى تحديد الجنس للتحقق من توافق الطلب مع اشتراطات هذه الفرصة.');
      return;
    }
    if (reqGender === 'male' && volGender === 'female') {
      setVolError('عذراً، هذه الفرصة التطوعية مخصصة للذكور فقط.');
      return;
    }
    if (reqGender === 'female' && volGender === 'male') {
      setVolError('عذراً، هذه الفرصة التطوعية مخصصة للإناث فقط.');
      return;
    }

    const natCheck = isNationalityCompatible(volNationality, applyVolTarget);
    if (!natCheck.compatible) {
      setVolError(natCheck.reason || 'الجنسية المدخلة لا تتوافق مع شرط هذه الفرصة.');
      return;
    }

    setVolSubmitting(true);
    try {
      const { syncedToCloud } = await dbPhase2.applyForVolunteeringAsync({
        opportunity_id: applyVolTarget.id,
        opportunity_title: applyVolTarget.title,
        user_id: volUserId,
        volunteer_name: volName.trim(),
        volunteer_phone: volPhone.trim(),
        volunteer_email: volEmail.trim(),
        applicant_gender: volGender || null,
        applicant_nationality: volNationality.trim() || null,
        applicant_city: volCity.trim() || null,
        skills: volSkills.trim(),
      });
      refreshAll();
      setVolSuccess({ title: applyVolTarget.title, synced: syncedToCloud });
      setVolSkills('');
    } catch (err: any) {
      setVolError(err?.message || 'تعذر تسجيل طلب التطوع، يرجى المحاولة مجدداً.');
    } finally {
      setVolSubmitting(false);
    }
  };
  const partners = React.useMemo(
    () => filterPublicPartners(allPartners),
    [allPartners]
  );
  const [failedPartnerImages, setFailedPartnerImages] = React.useState<Record<string, boolean>>({});
  const [partnersHoverPaused, setPartnersHoverPaused] = React.useState(false);

  const partnerTypeLabels: Record<string, string> = {
    organization: 'منظمة دولية / إقليمية',
    institution: 'مؤسسة خيرية أو أهلية',
    university: 'جامعة أو مركز أبحاث',
    company: 'شركة قطاع خاص',
    initiative: 'مبادرة مجتمعية',
    supporting_body: 'جهة مانحة وداعمة',
  };

  const partnersScrollRef = React.useRef<HTMLDivElement>(null);
  const partnersHalfRef = React.useRef<HTMLDivElement>(null);
  const isPartnersTouchingRef = React.useRef(false);
  const isPartnersDraggingRef = React.useRef(false);
  const partnersTouchResumeRef = React.useRef<number | null>(null);
  const partnersPointerStartRef = React.useRef({ x: 0, scrollLeft: 0, moved: false });
  const virtualPartnersScrollRef = React.useRef<number | null>(null);
  const partnersRtlModeRef = React.useRef<'negative' | 'positive'>('negative');
  const partnersHoverPausedRef = React.useRef(partnersHoverPaused);
  partnersHoverPausedRef.current = partnersHoverPaused;

  const partnersHalfTrack = React.useMemo(() => {
    if (partners.length === 0) return [];
    if (partners.length === 1) return partners;
    const repeatTimes = Math.max(1, Math.ceil(8 / partners.length));
    return Array.from({ length: repeatTimes }, () => partners).flat();
  }, [partners]);

  React.useEffect(() => {
    if (partners.length <= 1) return;
    const el = partnersScrollRef.current;
    const halfEl = partnersHalfRef.current;
    if (!el || !halfEl) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();

    const initPos = () => {
      const halfW = halfEl.offsetWidth;
      if (halfW > el.clientWidth + 20) {
        el.scrollLeft = -halfW;
        if (el.scrollLeft < 0) {
          partnersRtlModeRef.current = 'negative';
          virtualPartnersScrollRef.current = el.scrollLeft;
        } else {
          el.scrollLeft = halfW;
          partnersRtlModeRef.current = 'positive';
          virtualPartnersScrollRef.current = el.scrollLeft;
        }
      } else {
        virtualPartnersScrollRef.current = el.scrollLeft;
      }
    };

    initPos();
    if (prefersReducedMotion) return;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const halfW = halfEl.offsetWidth;
      const canLoop = halfW > el.clientWidth + 20;
      const paused =
        prefersReducedMotion ||
        partnersHoverPausedRef.current ||
        isPartnersTouchingRef.current ||
        isPartnersDraggingRef.current;

      if (!paused && canLoop) {
        if (
          virtualPartnersScrollRef.current === null ||
          Math.abs(el.scrollLeft - virtualPartnersScrollRef.current) > 3
        ) {
          virtualPartnersScrollRef.current = el.scrollLeft;
        }
        let next = virtualPartnersScrollRef.current - 38 * dt;
        if (partnersRtlModeRef.current === 'negative') {
          const minScroll = -(2 * halfW - el.clientWidth - 40);
          if (next <= minScroll) next += halfW;
          else if (next >= -40) next -= halfW;
        } else {
          const maxScroll = 2 * halfW - el.clientWidth - 40;
          if (next <= 40) next += halfW;
          else if (next >= maxScroll) next -= halfW;
        }
        virtualPartnersScrollRef.current = next;
        el.scrollLeft = next;
      } else {
        virtualPartnersScrollRef.current = el.scrollLeft;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (partnersTouchResumeRef.current !== null) {
        window.clearTimeout(partnersTouchResumeRef.current);
      }
    };
  }, [partners.length]);

  React.useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!isPartnersDraggingRef.current) return;
      const el = partnersScrollRef.current;
      if (!el) return;
      const dx = e.clientX - partnersPointerStartRef.current.x;
      if (!partnersPointerStartRef.current.moved && Math.abs(dx) > 6) {
        partnersPointerStartRef.current.moved = true;
      }
      if (partnersPointerStartRef.current.moved) {
        el.scrollLeft = partnersPointerStartRef.current.scrollLeft - dx;
        virtualPartnersScrollRef.current = el.scrollLeft;
      }
    };
    const onUp = () => {
      if (!isPartnersDraggingRef.current) return;
      isPartnersDraggingRef.current = false;
      if (partnersScrollRef.current) {
        virtualPartnersScrollRef.current = partnersScrollRef.current.scrollLeft;
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const eventsScrollRef = React.useRef<HTMLDivElement>(null);
  const eventsHalfRef = React.useRef<HTMLDivElement>(null);
  const [pausedEventKey, setPausedEventKey] = React.useState<string | null>(null);
  const pausedEventKeyRef = React.useRef<string | null>(null);
  pausedEventKeyRef.current = pausedEventKey;

  const isEventsTouchingRef = React.useRef(false);
  const isEventsDraggingRef = React.useRef(false);
  const eventsTouchResumeTimerRef = React.useRef<number | null>(null);
  const eventsTouchStartRef = React.useRef({ x: 0, y: 0, moved: false });
  const eventsPointerStartRef = React.useRef({ x: 0, scrollLeft: 0, moved: false });
  const suppressEventCardClickRef = React.useRef(false);
  const virtualEventsScrollRef = React.useRef<number | null>(null);
  const rtlModeRef = React.useRef<'negative' | 'positive'>('negative');
  const pauseWindowScrollYRef = React.useRef(0);

  const eventsHalfTrack = React.useMemo(() => {
    if (events.length === 0) return [];
    if (events.length === 1) return events;
    const repeatTimes = Math.max(1, Math.ceil(8 / events.length));
    return Array.from({ length: repeatTimes }, () => events).flat();
  }, [events]);

  // استئناف الحركة تلقائياً عند قيام المستخدم بالتمرير (Scroll Up أو Scroll Down) في الصفحة الرئيسية
  React.useEffect(() => {
    if (!pausedEventKey) return;
    pauseWindowScrollYRef.current = window.scrollY;
    const handleWindowScroll = () => {
      if (Math.abs(window.scrollY - pauseWindowScrollYRef.current) > 3) {
        setPausedEventKey(null);
      }
    };
    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleWindowScroll);
  }, [pausedEventKey]);

  // محرك التحريك السلس والالتفاف اللانهائي لبطاقات الفعاليات مع دعم السحب اليدوي في الاتجاهين
  React.useEffect(() => {
    if (events.length <= 1) {
      setPausedEventKey(null);
      return;
    }
    const el = eventsScrollRef.current;
    const halfEl = eventsHalfRef.current;
    if (!el || !halfEl) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();

    const initPosition = () => {
      const halfW = halfEl.offsetWidth;
      if (halfW > el.clientWidth + 20) {
        el.scrollLeft = -halfW;
        if (el.scrollLeft < 0) {
          rtlModeRef.current = 'negative';
          virtualEventsScrollRef.current = el.scrollLeft;
        } else {
          el.scrollLeft = halfW;
          rtlModeRef.current = 'positive';
          virtualEventsScrollRef.current = el.scrollLeft;
        }
      } else {
        virtualEventsScrollRef.current = el.scrollLeft;
      }
    };

    initPosition();
    if (prefersReducedMotion) return;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const halfW = halfEl.offsetWidth;
      const canLoop = halfW > el.clientWidth + 20;
      const isPaused =
        prefersReducedMotion ||
        Boolean(pausedEventKeyRef.current) ||
        isEventsTouchingRef.current ||
        isEventsDraggingRef.current;

      if (!isPaused && canLoop) {
        if (
          virtualEventsScrollRef.current === null ||
          Math.abs(el.scrollLeft - virtualEventsScrollRef.current) > 3
        ) {
          virtualEventsScrollRef.current = el.scrollLeft;
        }

        let next = virtualEventsScrollRef.current - 44 * dt;

        if (rtlModeRef.current === 'negative') {
          const minScroll = -(2 * halfW - el.clientWidth - 40);
          if (next <= minScroll) {
            next += halfW;
          } else if (next >= -40) {
            next -= halfW;
          }
        } else {
          const maxScroll = 2 * halfW - el.clientWidth - 40;
          if (next <= 40) {
            next += halfW;
          } else if (next >= maxScroll) {
            next -= halfW;
          }
        }

        virtualEventsScrollRef.current = next;
        el.scrollLeft = next;
      } else {
        virtualEventsScrollRef.current = el.scrollLeft;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (eventsTouchResumeTimerRef.current !== null) {
        window.clearTimeout(eventsTouchResumeTimerRef.current);
      }
    };
  }, [events.length]);

  // سحب بالماوس / المؤشر على الشاشات الكبيرة
  React.useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!isEventsDraggingRef.current) return;
      const el = eventsScrollRef.current;
      if (!el) return;
      const dx = e.clientX - eventsPointerStartRef.current.x;
      if (!eventsPointerStartRef.current.moved && Math.abs(dx) > 6) {
        eventsPointerStartRef.current.moved = true;
      }
      if (eventsPointerStartRef.current.moved) {
        el.scrollLeft = eventsPointerStartRef.current.scrollLeft - dx;
        virtualEventsScrollRef.current = el.scrollLeft;
      }
    };

    const handlePointerUp = () => {
      if (!isEventsDraggingRef.current) return;
      if (eventsPointerStartRef.current.moved) {
        suppressEventCardClickRef.current = true;
        window.setTimeout(() => {
          suppressEventCardClickRef.current = false;
        }, 120);
      }
      isEventsDraggingRef.current = false;
      if (eventsScrollRef.current) {
        virtualEventsScrollRef.current = eventsScrollRef.current.scrollLeft;
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const scheduleTouchResume = () => {
    if (eventsTouchResumeTimerRef.current !== null) {
      window.clearTimeout(eventsTouchResumeTimerRef.current);
    }
    eventsTouchResumeTimerRef.current = window.setTimeout(() => {
      isEventsTouchingRef.current = false;
      if (eventsScrollRef.current) {
        virtualEventsScrollRef.current = eventsScrollRef.current.scrollLeft;
      }
    }, 450);
  };

  const handleEventsTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (eventsTouchResumeTimerRef.current !== null) {
      window.clearTimeout(eventsTouchResumeTimerRef.current);
    }
    isEventsTouchingRef.current = true;
    const touch = e.touches[0];
    eventsTouchStartRef.current = { x: touch.clientX, y: touch.clientY, moved: false };
  };

  const handleEventsTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (
      Math.abs(touch.clientX - eventsTouchStartRef.current.x) > 8 ||
      Math.abs(touch.clientY - eventsTouchStartRef.current.y) > 8
    ) {
      eventsTouchStartRef.current.moved = true;
    }
  };

  const handleEventsTouchEnd = () => {
    if (eventsTouchStartRef.current.moved) {
      suppressEventCardClickRef.current = true;
      window.setTimeout(() => {
        suppressEventCardClickRef.current = false;
      }, 150);
    }
    scheduleTouchResume();
  };

  const handleEventsPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || events.length <= 1) return;
    const el = eventsScrollRef.current;
    if (!el) return;
    isEventsDraggingRef.current = true;
    eventsPointerStartRef.current = {
      x: e.clientX,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handleEventsNativeScroll = () => {
    if (isEventsTouchingRef.current) {
      scheduleTouchResume();
    }
    if (eventsScrollRef.current) {
      virtualEventsScrollRef.current = eventsScrollRef.current.scrollLeft;
    }
  };

  const handleEventCardClick = (cardKey: string) => {
    if (suppressEventCardClickRef.current) return;
    setPausedEventKey((prev) => (prev === cardKey ? null : cardKey));
  };

  const val = settings.value;
  const officialLogoUrl = resolvePlatformLogo(val.logo_url);
  // جميع أقسام المنصة وإمكانية التحكم بظهورها وترتيبها من لوحة الإعدادات
  const showAds = val.show_ads_banner !== false;
  const showHero = val.show_hero_section !== false;
  const showBreakingTicker = val.show_breaking_ticker !== false;
  const showCampaigns = val.show_campaigns_bar !== false;
  const showFeaturedNews = val.show_featured_news_section !== false;
  const showNewsEvents = val.show_news_events_section !== false;
  const showShowcase = val.show_showcase_section !== false;
  const showBetweenAds = val.show_between_ads_banner !== false;
  const showMediaPodcast = val.show_media_podcast_section !== false;
  const showSocialPhotos = val.show_social_photos_section !== false;
  const showProductiveFamilies = val.show_productive_families_section !== false;
  const showMetrics = val.show_metrics_section !== false;
  const showVolunteering = val.show_volunteering_section !== false;
  const showEvents = val.show_events_section !== false;
  const showImpact = val.show_impact_summary !== false;
  const showPartners = val.show_partners_section !== false;
  const showCta = val.show_cta_section !== false;
  const showAchievements = val.show_achievements_section !== false;
  const orderedSectionIds = React.useMemo(
    () => normalizeHomeSectionsOrder(val.home_sections_order),
    [val.home_sections_order]
  );

  // فحص وجود محتوى نشط فعلي لإخفاء أي قسم فارغ تلقائياً
  const hasActiveMetrics = Boolean(
    liveCounters &&
      (liveCounters.totalDonationAmount > 0 ||
        liveCounters.totalProjects > 0 ||
        liveCounters.totalInitiatives > 0 ||
        liveCounters.totalVolunteerHours > 0 ||
        liveCounters.totalFamilies > 0 ||
        liveCounters.resolvedCases > 0)
  );

  const realAchievements = React.useMemo(() => {
    const items: Array<{
      id: string;
      categoryLabel: string;
      title: string;
      metricText: string;
      summary: string;
      targetPath: string;
    }> = [];

    const completedProjects = filterPublicProjects(allProjects).filter(
      (p) => p.status === 'completed'
    );
    completedProjects.slice(0, 2).forEach((p) => {
      items.push({
        id: `ach-proj-${p.id}`,
        categoryLabel: 'مشاريع منجزة',
        title: p.title,
        metricText: `${Number(p.completion_rate || 100)}% مكتمل`,
        summary: p.impact_summary || p.description || 'مشروع تنموي مكتمل ضمن برامج المنصة.',
        targetPath: '/impact',
      });
    });

    const verifiedMakers = allImpactMakers.filter((m) => m.verification_status === 'verified' || m.has_social_medal);
    if (verifiedMakers.length > 0) {
      const topMaker = verifiedMakers[0];
      items.push({
        id: `ach-maker-${topMaker.id}`,
        categoryLabel: 'صُنّاع الأثر والوسام',
        title: `${verifiedMakers.length.toLocaleString('ar-SA')} مبادراً وصانع أثر معتمد`,
        metricText: topMaker.has_social_medal
          ? 'وسام الاجتماعية'
          : `${Number(topMaker.beneficiaries_served || 0).toLocaleString('ar-SA')} مستفيد`,
        summary: `توثيق إسهامات القيادات والمبادرات المجتمعية وعلى رأسهم: ${topMaker.name}.`,
        targetPath: '/impact-makers',
      });
    }

    const publicTransparency = allTransparencyItems.filter((t) => t.is_public !== false);
    if (publicTransparency.length > 0) {
      items.push({
        id: 'ach-transparency',
        categoryLabel: 'الحوكمة والشفافية',
        title: `${publicTransparency.length.toLocaleString('ar-SA')} وثيقة وتقرير إفصاح معتمد`,
        metricText: `إفصاح عام ${publicTransparency[0].year || new Date().getFullYear()}`,
        summary: `أحدث الوثائق المنشورة: ${publicTransparency[0].title}`,
        targetPath: '/transparency',
      });
    }

    if (liveCounters && liveCounters.totalVolunteerHours > 0) {
      items.push({
        id: 'ach-vol-hours',
        categoryLabel: 'ساعات العطاء التطوعي',
        title: `${liveCounters.totalVolunteerHours.toLocaleString('ar-SA')} ساعة تطوعية موثقة`,
        metricText: `${allVolunteerOpps.length.toLocaleString('ar-SA')} فرصة تطوعية`,
        summary: 'حصاد ساعات العمل الميداني والتخصصي المعتمدة في سجل التطوع.',
        targetPath: '/volunteers',
      });
    }

    return items.slice(0, 4);
  }, [allProjects, allImpactMakers, allTransparencyItems, liveCounters, allVolunteerOpps.length]);

  const hasActiveAchievements = realAchievements.length > 0;

  return (
    <div
      className="min-h-screen flex flex-col overflow-x-hidden w-full max-w-full"
      style={{ backgroundColor: val.bg_color || '#faf9f6' }}
    >
      {/* 0. شريط الإعلانات والفرص العلوية (Announcement & Ads Bar) */}
      {showAds && <AdBanner placement="top_header" onNavigate={onNavigate} />}

      {/* 1. قسم الواجهة الرئيسية (Institutional Editorial Hero Section) */}
      {showHero && (() => {
        const effectivePrimary = resolveEffectivePrimaryColor(val.primary_color);
        const heroTexts = resolveHeroTexts(val);
        return (
        <section
          className="relative overflow-hidden bg-[#04194a] text-white pt-10 pb-10 sm:pt-14 sm:pb-14 lg:pt-16 lg:pb-16 w-full max-w-full border-b border-[#c59b27]/25"
          style={
            val.hero_bg_image_url
              ? {
                  backgroundImage: `linear-gradient(125deg, rgba(4, 25, 74, 0.92) 0%, rgba(7, 49, 135, 0.78) 55%, rgba(9, 86, 232, 0.72) 100%), url('${val.hero_bg_image_url}')`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : {
                  backgroundImage: `radial-gradient(circle at 18% 20%, rgba(229, 184, 66, 0.14) 0%, transparent 42%), linear-gradient(135deg, ${effectivePrimary} 0%, #07328a 52%, #04194a 100%)`,
                }
          }
        >
          {/* Subtle architectural grid & ambient radial light */}
          <div aria-hidden="true" className="absolute inset-0 editorial-grid-bg opacity-70 pointer-events-none" />
          <div aria-hidden="true" className="absolute -top-28 right-1/4 w-[28rem] h-[28rem] bg-[#e5b842]/12 rounded-full blur-3xl pointer-events-none" />
          <div aria-hidden="true" className="absolute -bottom-32 left-1/6 w-[24rem] h-[24rem] bg-sky-400/12 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Main Editorial Column */}
              <div className="lg:col-span-8 text-center lg:text-right space-y-5">
                {/* Official Name - يظهر فقط عند إدخال نص فعلي غير فارغ */}
                {heroTexts.showTitle && (
                  <h1
                    className={`font-black tracking-tight [text-wrap:balance] drop-shadow-md select-none leading-[1.12] ${
                      !val.hero_title_size || val.hero_title_size === 'default'
                        ? 'text-4xl sm:text-6xl lg:text-[4.25rem] xl:text-[5rem]'
                        : ''
                    }`}
                    style={{
                      fontFamily: val.hero_title_font
                        ? `'${val.hero_title_font}', system-ui, sans-serif`
                        : (val.site_name_font ? `'${val.site_name_font}', system-ui, sans-serif` : undefined),
                      fontSize: val.hero_title_size && val.hero_title_size !== 'default' ? val.hero_title_size : undefined,
                      color: val.hero_title_color || (val.site_name_color && val.site_name_color !== '#0f172a' ? val.site_name_color : '#ffffff'),
                    }}
                  >
                    {heroTexts.title}
                  </h1>
                )}

                {/* Official Motto / Subtitle - يظهر فقط عند إدخال نص فعلي غير فارغ */}
                {heroTexts.showSubtitle && (
                  <p
                    className={`font-bold max-w-3xl mx-auto lg:mx-0 leading-relaxed [text-wrap:balance] ${
                      !val.hero_subtitle_size || val.hero_subtitle_size === 'default'
                        ? 'text-base sm:text-xl lg:text-2xl text-[#f3d16c]'
                        : ''
                    }`}
                    style={{
                      fontFamily: val.hero_subtitle_font ? `'${val.hero_subtitle_font}', system-ui, sans-serif` : undefined,
                      fontSize: val.hero_subtitle_size && val.hero_subtitle_size !== 'default' ? val.hero_subtitle_size : undefined,
                      color: val.hero_subtitle_color || (val.hero_subtitle_size && val.hero_subtitle_size !== 'default' ? '#f3d16c' : undefined),
                    }}
                  >
                    {heroTexts.subtitle}
                  </p>
                )}

                {/* Hero Description - يظهر فقط عند التفعيل وإدخال نص فعلي غير فارغ */}
                {heroTexts.showDescription && (
                  <p
                    className={`max-w-2xl mx-auto lg:mx-0 leading-relaxed ${
                      !val.hero_description_size || val.hero_description_size === 'default'
                        ? 'text-sm sm:text-base text-blue-100/90'
                        : ''
                    }`}
                    style={{
                      fontFamily: val.hero_description_font ? `'${val.hero_description_font}', system-ui, sans-serif` : undefined,
                      fontSize: val.hero_description_size && val.hero_description_size !== 'default' ? val.hero_description_size : undefined,
                      color: val.hero_description_color || (val.hero_description_size && val.hero_description_size !== 'default' ? '#e2e8f0' : undefined),
                    }}
                  >
                    {heroTexts.description}
                  </p>
                )}

                {/* Primary & Secondary Action Hierarchy */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3 pt-1">
                  <button
                    onClick={() => {
                      const target =
                        document.getElementById('showcase-section') ||
                        document.getElementById('featured-news-section') ||
                        document.getElementById('volunteer-opportunities-section') ||
                        document.getElementById('media-podcast-section');
                      if (target) {
                        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      } else {
                        onNavigate('/impact');
                      }
                    }}
                    className="min-h-[48px] px-6 py-3 text-sm font-black text-[#071433] bg-[#e5b842] hover:bg-amber-300 rounded-xl shadow-[0_12px_30px_-8px_rgba(229,184,66,0.48)] transition-all flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4 text-[#071433] shrink-0" />
                    <span>{val.hero_cta_primary || 'استكشف المشاريع والمبادرات'}</span>
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    onClick={() => onNavigate('/page/about')}
                    className="min-h-[48px] px-5 py-3 text-sm font-bold text-white bg-white/10 hover:bg-white/18 rounded-xl border border-white/20 hover:border-[#e5b842]/50 backdrop-blur-md transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>{val.hero_cta_secondary || 'عن المنصة ورؤيتها'}</span>
                    <ChevronLeft className="w-4 h-4 text-[#e5b842] shrink-0" />
                  </button>
                </div>
              </div>

              {/* Quick Portal Access Architectural Card */}
              <div className="lg:col-span-4 w-full">
                <div className="rounded-2xl bg-[#04163f]/75 backdrop-blur-xl border border-white/15 shadow-2xl p-4 sm:p-5 space-y-3.5 text-right">
                  <div className="flex items-center gap-3 pb-3 border-b border-white/10">
                    <div className="w-11 h-11 rounded-xl bg-[#0956e8] ring-1 ring-[#e5b842]/55 p-1 flex items-center justify-center shadow-md shrink-0">
                      <img
                        src={resolvePlatformLogo(val.hero_image_url || val.logo_url)}
                        alt={val.name || 'الاجتماعية'}
                        decoding="async"
                        className="w-full h-full object-contain rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-black text-[#e5b842] block">
                        البوابات الرئيسية
                      </span>
                      <span className="text-[11px] text-blue-100/80 block truncate">
                        وصول مباشر للخدمات والحوكمة
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                    <button
                      onClick={() => onNavigate('/transparency')}
                      className="group w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white/[0.07] hover:bg-[#0956e8]/45 border border-white/12 hover:border-[#e5b842]/45 transition-all flex items-center justify-between gap-2 cursor-pointer text-right"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-white/10 text-[#e5b842] flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </span>
                        <span className="text-xs sm:text-[13px] font-bold text-white truncate">
                          بوابة الشفافية
                        </span>
                      </span>
                      <ChevronLeft className="w-4 h-4 text-blue-200/70 group-hover:text-[#e5b842] group-hover:-translate-x-0.5 transition-all shrink-0" />
                    </button>

                    <button
                      onClick={() => onNavigate('/response')}
                      className="group w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white/[0.07] hover:bg-[#0956e8]/45 border border-white/12 hover:border-[#e5b842]/45 transition-all flex items-center justify-between gap-2 cursor-pointer text-right"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-white/10 text-[#e5b842] flex items-center justify-center shrink-0">
                          <Inbox className="w-4 h-4" />
                        </span>
                        <span className="text-xs sm:text-[13px] font-bold text-white truncate">
                          مركز الاستجابة
                        </span>
                      </span>
                      <ChevronLeft className="w-4 h-4 text-blue-200/70 group-hover:text-[#e5b842] group-hover:-translate-x-0.5 transition-all shrink-0" />
                    </button>

                    <button
                      onClick={() => onNavigate('/impact')}
                      className="group w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white/[0.07] hover:bg-[#0956e8]/45 border border-white/12 hover:border-[#e5b842]/45 transition-all flex items-center justify-between gap-2 cursor-pointer text-right"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-white/10 text-[#e5b842] flex items-center justify-center shrink-0">
                          <HeartHandshake className="w-4 h-4" />
                        </span>
                        <span className="text-xs sm:text-[13px] font-bold text-white truncate">
                          أثر تبرعك
                        </span>
                      </span>
                      <ChevronLeft className="w-4 h-4 text-blue-200/70 group-hover:text-[#e5b842] group-hover:-translate-x-0.5 transition-all shrink-0" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        );
      })()}

      {/* 2. شريط الأخبار العاجلة والهامة المستقل (أعلى الواجهة بعد الهيرو مباشرة) */}
      {showBreakingTicker && <BreakingNewsTicker onNavigate={onNavigate} />}

      {(() => {
        const bodySectionsMap: Record<HomeBodySectionId, React.ReactNode> = {
          campaigns_bar: showCampaigns ? <SocialNewsTicker onNavigate={onNavigate} /> : null,
          featured_news: showFeaturedNews ? <FeaturedNewsSection onNavigate={onNavigate} /> : null,
          news_events: showNewsEvents ? <HomeNewsEventsSection onNavigate={onNavigate} /> : null,
          showcase: showShowcase ? <ShowcaseSection onNavigate={onNavigate} showImpactCta={false} /> : null,
          between_ads: showBetweenAds ? <AdBanner placement="between_sections" onNavigate={onNavigate} /> : null,
          media_podcast: showMediaPodcast ? <MediaAndPodcastSection onNavigate={onNavigate} /> : null,
          social_photos: showSocialPhotos ? <SocialPhotosSection onNavigate={onNavigate} /> : null,
          productive_families: showProductiveFamilies ? (
            <ProductiveFamiliesMarketSection onNavigate={onNavigate} />
          ) : null,
          metrics: (
            <>
      {showMetrics && !hasActiveMetrics && isSyncing && !hasCompletedInitialSync && (
        <section
          aria-label="جاري تحميل عدادات الأثر الرقمية"
          className="py-12 sm:py-16 bg-[#04194a] text-white border-y border-[#c59b27]/20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="h-7 w-64 max-w-full rounded-xl skeleton-shimmer-dark" />
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <div className="w-9 h-9 rounded-xl skeleton-shimmer-dark mx-auto" />
                  <div className="h-5 w-16 rounded-lg skeleton-shimmer-dark mx-auto" />
                  <div className="h-3 w-20 rounded-md skeleton-shimmer-dark mx-auto" />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      {showMetrics && hasActiveMetrics && (
        <section className="py-12 sm:py-16 bg-gradient-to-br from-[#062d7a] via-[#051e57] to-[#04194a] text-white border-y border-[#c59b27]/25 relative overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0 editorial-grid-bg opacity-55 pointer-events-none" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="mb-8 sm:mb-10 flex flex-wrap items-end justify-between gap-4 text-right pb-5 border-b border-white/12">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0956e8] border border-[#e5b842]/45 text-[#e5b842] flex items-center justify-center shadow-md shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  {(() => {
                    const heading = resolveHomeSectionTitle(val, 'metrics', 'عدادات الأثر');
                    return (
                      <h2 className="text-xl sm:text-2xl lg:text-[26px] font-black text-white tracking-tight" style={heading.style}>
                        {heading.text}
                      </h2>
                    );
                  })()}
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className="w-8 h-0.5 sm:h-1 rounded-full bg-[#e5b842]" />
                    <span className="w-3.5 h-0.5 sm:h-1 rounded-full bg-blue-400" />
                  </div>
                </div>
              </div>

              <button
                onClick={() => onNavigate('/transparency')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#071433] bg-[#e5b842] hover:bg-amber-300 rounded-xl shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4 text-[#071433]" />
                <span>سجل الشفافية والتقارير المعتمدة</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4">
              {/* Card 1: إجمالي مبالغ الدعم والتبرعات */}
              <div className="bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 hover:border-[#e5b842]/45 rounded-2xl p-4 sm:p-5 text-center transition-all duration-200 flex flex-col justify-between backdrop-blur-xs">
                <div className="w-10 h-10 rounded-xl bg-[#e5b842]/18 border border-[#e5b842]/30 text-[#f3d16c] flex items-center justify-center mx-auto mb-3">
                  <Coins className="w-5 h-5" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-[#f3d16c] tabular-nums tracking-tight">
                  {(liveCounters?.totalDonationAmount || 0).toLocaleString('ar-SA')}
                  <span className="text-[11px] font-semibold mr-1 text-amber-200/85">ر.س</span>
                </div>
                <span className="text-xs text-blue-100/90 font-bold mt-1.5 block">إجمالي الدعم المحقق</span>
              </div>

              {/* Card 2: المشاريع والبرامج المعتمدة */}
              <div className="bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 hover:border-[#e5b842]/45 rounded-2xl p-4 sm:p-5 text-center transition-all duration-200 flex flex-col justify-between backdrop-blur-xs">
                <div className="w-10 h-10 rounded-xl bg-blue-400/18 border border-blue-300/25 text-blue-200 flex items-center justify-center mx-auto mb-3">
                  <FolderKanban className="w-5 h-5" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
                  {(liveCounters?.totalProjects || 0).toLocaleString('ar-SA')}
                </div>
                <span className="text-xs text-blue-100/90 font-bold mt-1.5 block">المشاريع المعتمدة</span>
              </div>

              {/* Card 3: المبادرات التنموية */}
              <div className="bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 hover:border-[#e5b842]/45 rounded-2xl p-4 sm:p-5 text-center transition-all duration-200 flex flex-col justify-between backdrop-blur-xs">
                <div className="w-10 h-10 rounded-xl bg-indigo-400/18 border border-indigo-300/25 text-indigo-200 flex items-center justify-center mx-auto mb-3">
                  <Compass className="w-5 h-5" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
                  {(liveCounters?.totalInitiatives || 0).toLocaleString('ar-SA')}
                </div>
                <span className="text-xs text-blue-100/90 font-bold mt-1.5 block">المبادرات المجتمعية</span>
              </div>

              {/* Card 4: ساعات التطوع الموثقة */}
              <div className="bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 hover:border-[#e5b842]/45 rounded-2xl p-4 sm:p-5 text-center transition-all duration-200 flex flex-col justify-between backdrop-blur-xs">
                <div className="w-10 h-10 rounded-xl bg-sky-400/18 border border-sky-300/25 text-sky-200 flex items-center justify-center mx-auto mb-3">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
                  {(liveCounters?.totalVolunteerHours || 0).toLocaleString('ar-SA')}
                  <span className="text-[11px] font-semibold mr-1 text-blue-200">ساعة</span>
                </div>
                <span className="text-xs text-blue-100/90 font-bold mt-1.5 block">ساعات التطوع</span>
              </div>

              {/* Card 5: الأسر المنتجة المستفيدة */}
              <div className="bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 hover:border-[#e5b842]/45 rounded-2xl p-4 sm:p-5 text-center transition-all duration-200 flex flex-col justify-between backdrop-blur-xs">
                <div className="w-10 h-10 rounded-xl bg-amber-400/18 border border-amber-300/25 text-amber-200 flex items-center justify-center mx-auto mb-3">
                  <Users className="w-5 h-5" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
                  {(liveCounters?.totalFamilies || 0).toLocaleString('ar-SA')}
                </div>
                <span className="text-xs text-blue-100/90 font-bold mt-1.5 block">الأسر المنتجة</span>
              </div>

              {/* Card 6: الحالات الاجتماعية المستجابة */}
              <div className="bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 hover:border-[#e5b842]/45 rounded-2xl p-4 sm:p-5 text-center transition-all duration-200 flex flex-col justify-between backdrop-blur-xs">
                <div className="w-10 h-10 rounded-xl bg-emerald-400/18 border border-emerald-300/25 text-emerald-200 flex items-center justify-center mx-auto mb-3">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
                  {(liveCounters?.resolvedCases || 0).toLocaleString('ar-SA')}
                </div>
                <span className="text-xs text-blue-100/90 font-bold mt-1.5 block">الحالات المستجابة</span>
              </div>
            </div>
          </div>
        </section>
      )}
            </>
          ),
          volunteering: showVolunteering ? (
            <>
      {/* 3.8 قسم الفرص التطوعية (Volunteer Opportunities Showcase) */}
        <section
          id="volunteer-opportunities-section"
          className="py-12 sm:py-16 bg-[#faf9f6] border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex items-end justify-between gap-3 text-right pb-4 border-b border-slate-200/80">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0956e8] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
                  <Users className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  {(() => {
                    const heading = resolveHomeSectionTitle(val, 'volunteering', 'الفرص');
                    return (
                      <h2 className="text-xl sm:text-2xl font-black text-[#071433] tracking-tight truncate" style={heading.style}>
                        {heading.text}
                      </h2>
                    );
                  })()}
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className="w-8 h-0.5 sm:h-1 rounded-full bg-[#0956e8]" />
                    <span className="w-3.5 h-0.5 sm:h-1 rounded-full bg-[#c59b27]" />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/volunteers')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#0956e8] hover:text-white bg-white hover:bg-[#0956e8] border border-[#0956e8]/25 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>المزيد</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {typeof navigator !== 'undefined' && !navigator.onLine && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>أنت في وضع عدم الاتصال؛ تُعرض الفرص التطوعية المخزنة محلياً وتُرفع طلبات الانضمام عند استعادة الشبكة.</span>
              </div>
            )}

            {(syncError || volunteerSyncError) && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{volunteerSyncError || syncError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => resyncNow()}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>إعادة المحاولة</span>
                </button>
              </div>
            )}

            {isSyncing && publicVolunteerOpps.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3].map((s) => (
                  <div key={s} className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-2xs">
                    <div className="w-full aspect-[16/9] skeleton-shimmer" />
                    <div className="p-5 space-y-3">
                      <div className="h-3.5 w-24 rounded skeleton-shimmer" />
                      <div className="h-5 w-3/4 rounded skeleton-shimmer" />
                      <div className="h-10 w-full rounded skeleton-shimmer" />
                      <div className="h-9 w-full rounded-xl skeleton-shimmer" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredHomeVolunteers.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2.5">
                <div className="w-11 h-11 mx-auto rounded-xl bg-blue-50 text-[#0956e8] flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <p className="text-sm font-black text-[#071433]">
                  لا توجد فرص تطوعية منشورة ضمن هذا التصنيف حالياً
                </p>
                <p className="text-xs text-slate-500">
                  يمكن لإدارة التطوع طرح الفرص الجديدة من لوحة التحكم لتظهر مباشرة للجمهور هنا.
                </p>
              </div>
            ) : (
              <div
                className="relative group/volcarousel"
                onMouseEnter={() => setVolHoverPaused(true)}
                onMouseLeave={() => setVolHoverPaused(false)}
                onFocusCapture={() => setVolHoverPaused(true)}
                onBlurCapture={() => setVolHoverPaused(false)}
              >
                {volCanScroll && filteredHomeVolunteers.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="الفرصة السابقة"
                      onClick={() => stepVolCarousel('prev', true)}
                      className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 text-[#071433] hover:bg-[#0956e8] hover:text-white hover:border-[#0956e8] shadow-lg transition-all cursor-pointer absolute top-[40%] -right-3 lg:-right-4 z-20"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="الفرصة التالية"
                      onClick={() => stepVolCarousel('next', true)}
                      className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 text-[#071433] hover:bg-[#0956e8] hover:text-white hover:border-[#0956e8] shadow-lg transition-all cursor-pointer absolute top-[40%] -left-3 lg:-left-4 z-20"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                  </>
                )}

                <div
                  ref={volTrackRef}
                  dir="rtl"
                  onTouchStart={() => {
                    setVolTouchPaused(true);
                    if (volTouchTimerRef.current) {
                      window.clearTimeout(volTouchTimerRef.current);
                      volTouchTimerRef.current = null;
                    }
                  }}
                  onTouchEnd={() => {
                    if (volTouchTimerRef.current) window.clearTimeout(volTouchTimerRef.current);
                    setVolInteractionTick((t) => t + 1);
                    volTouchTimerRef.current = window.setTimeout(() => setVolTouchPaused(false), 4500);
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    const el = volTrackRef.current;
                    if (!el) return;
                    volPointerDragRef.current = {
                      active: true,
                      startX: e.clientX,
                      scrollLeft: el.scrollLeft,
                      moved: false,
                    };
                  }}
                  onPointerMove={(e) => {
                    const drag = volPointerDragRef.current;
                    const el = volTrackRef.current;
                    if (!drag.active || !el) return;
                    const dx = e.clientX - drag.startX;
                    if (Math.abs(dx) > 6) drag.moved = true;
                    el.scrollLeft = drag.scrollLeft - dx;
                  }}
                  onPointerUp={() => {
                    if (volPointerDragRef.current.moved) {
                      setVolInteractionTick((t) => t + 1);
                    }
                    volPointerDragRef.current.active = false;
                  }}
                  onPointerCancel={() => {
                    volPointerDragRef.current.active = false;
                  }}
                  onScroll={() => {
                    const el = volTrackRef.current;
                    if (!el || el.children.length === 0) return;
                    const elRight = el.getBoundingClientRect().right;
                    let closestIdx = 0;
                    let minDist = Infinity;
                    for (let i = 0; i < el.children.length; i++) {
                      const child = el.children[i] as HTMLElement;
                      const dist = Math.abs(child.getBoundingClientRect().right - elRight);
                      if (dist < minDist) {
                        minDist = dist;
                        closestIdx = i;
                      }
                    }
                    setVolSlideIdx(closestIdx);
                  }}
                  className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1"
                  style={{
                    WebkitOverflowScrolling: 'touch',
                    touchAction: 'pan-x pan-y',
                    scrollSnapType: 'x mandatory',
                    scrollBehavior: 'smooth',
                  }}
                >
                  {filteredHomeVolunteers.map((opp) => {
                    const status = resolveOpportunityStatus(opp);
                    const reqSeats = Number(opp.required_volunteers) || 0;
                    const regSeats = Math.max(0, Number(opp.registered_volunteers) || 0);
                    const coverUrl = sanitizeVolunteerImageUrl(opp.image_url);
                    const showCoverImg = Boolean(coverUrl && !failedVolImages[opp.id]);
                    const natLabel = formatNationalityLabel(opp);
                    const typeLabel = getOpportunityTypeLabel(opp.type, activeVolConfig);
                    const remainingInfo = computeRemainingRegistrationDays(opp);
                    const cleanLocation = sanitizeVolunteerLocation(opp.location);
                    const showCardStatusBadge =
                      volVis.status &&
                      !(status.code === 'expired' && volVis.remaining_days !== false && remainingInfo?.state === 'expired');
                    const hasGenderReq = Boolean(opp.required_gender);
                    const hasMaleCount =
                      opp.male_count !== undefined && opp.male_count !== null && Number(opp.male_count) > 0;
                    const hasFemaleCount =
                      opp.female_count !== undefined && opp.female_count !== null && Number(opp.female_count) > 0;

                    return (
                      <article
                        key={opp.id}
                        className="shrink-0 w-[86%] sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.833rem)] snap-start editorial-card rounded-2xl overflow-hidden flex flex-col justify-between text-right"
                      >
                        <div>
                          {volVis.image && (
                            <div className="relative w-full aspect-[16/9] bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] overflow-hidden border-b border-slate-100">
                              {showCoverImg ? (
                                <img
                                  src={coverUrl}
                                  alt={opp.title}
                                  loading="lazy"
                                  decoding="async"
                                  draggable={false}
                                  onError={() => setFailedVolImages((prev) => ({ ...prev, [opp.id]: true }))}
                                  className="block w-full h-full object-cover object-center"
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center relative">
                                  <img
                                    src={officialLogoUrl}
                                    alt={opp.title}
                                    loading="lazy"
                                    decoding="async"
                                    draggable={false}
                                    className="w-16 h-16 object-contain opacity-95 drop-shadow"
                                  />
                                </div>
                              )}

                              {(volVis.type || (volVis.event_type && opp.event_type) || showCardStatusBadge) && (
                                <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-1.5 flex-wrap">
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {volVis.type && (
                                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#06328a]/85 text-white backdrop-blur-xs border border-white/15">
                                        {typeLabel}
                                      </span>
                                    )}
                                    {volVis.event_type && opp.event_type && (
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
                                              : 'bg-slate-100/95 text-slate-700 border-slate-200'
                                      }`}
                                    >
                                      {status.label}
                                    </span>
                                  )}
                                </div>
                              )}

                              {volVis.remaining_days !== false && remainingInfo && (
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
                            {!volVis.image && (volVis.type || (volVis.event_type && opp.event_type) || showCardStatusBadge || (volVis.remaining_days !== false && remainingInfo)) && (
                              <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-bold">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {volVis.type && (
                                    <span className="text-[#0956e8]">
                                      {typeLabel}
                                    </span>
                                  )}
                                  {volVis.event_type && opp.event_type && (
                                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">
                                      {EVENT_TYPE_LABELS[opp.event_type] || opp.event_type}
                                    </span>
                                  )}
                                  {volVis.remaining_days !== false && remainingInfo && (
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

                            {(volVis.title || (volVis.description && opp.description?.trim()) || (volVis.organizer_name && opp.organizer_name?.trim())) && (
                              <div>
                                {volVis.title && (
                                  <h3 className="text-base font-black text-[#071433] leading-snug line-clamp-1">
                                    {opp.title}
                                  </h3>
                                )}
                                {volVis.organizer_name && opp.organizer_name?.trim() && (
                                  <p className="text-[11px] font-bold text-[#0956e8] mt-1 inline-flex items-center gap-1">
                                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>{opp.organizer_name.trim()}</span>
                                  </p>
                                )}
                                {volVis.description && opp.description?.trim() && (
                                  <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                                    <RichTextTokens text={opp.description.trim()} onNavigate={onNavigate} variant="light" />
                                  </p>
                                )}
                              </div>
                            )}

                            {((volVis.location && cleanLocation) ||
                              (volVis.credit_hours && Number(opp.hours_allocated) > 0) ||
                              (volVis.points_reward && Number(opp.points_reward) > 0) ||
                              (volVis.required_count && reqSeats > 0) ||
                              (volVis.required_gender && hasGenderReq) ||
                              (volVis.required_nationality && natLabel) ||
                              (volVis.start_date && opp.start_date?.trim()) ||
                              (volVis.end_date && opp.end_date?.trim())) && (
                              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
                                {volVis.location && cleanLocation && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                                    <span>{cleanLocation}</span>
                                  </span>
                                )}
                                {volVis.credit_hours && Number(opp.hours_allocated) > 0 && (
                                  <span className="inline-flex items-center gap-1 tabular-nums font-bold text-[#071433]">
                                    <Clock className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                                    {Number(opp.hours_allocated).toLocaleString('ar-SA')} ساعة
                                  </span>
                                )}
                                {volVis.points_reward && Number(opp.points_reward) > 0 && (
                                  <span className="inline-flex items-center gap-1 tabular-nums font-bold text-[#a07c1b]">
                                    <Award className="w-3.5 h-3.5 shrink-0" />
                                    {Number(opp.points_reward).toLocaleString('ar-SA')} نقطة
                                  </span>
                                )}
                                {volVis.required_count && reqSeats > 0 && (
                                  <span className="inline-flex items-center gap-1 tabular-nums font-bold text-slate-700">
                                    <Users className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                                    {regSeats.toLocaleString('ar-SA')}/{reqSeats.toLocaleString('ar-SA')} مقعد
                                  </span>
                                )}
                                {volVis.required_gender && hasGenderReq && (
                                  <span className="inline-flex items-center gap-1 text-slate-700">
                                    <span>
                                      الجنس: {REQUIRED_GENDER_LABELS[opp.required_gender!]}
                                      {hasMaleCount || hasFemaleCount
                                        ? ` (${hasMaleCount ? `ذكور ${opp.male_count}` : ''}${
                                            hasMaleCount && hasFemaleCount ? ' / ' : ''
                                          }${hasFemaleCount ? `إناث ${opp.female_count}` : ''})`
                                        : ''}
                                    </span>
                                  </span>
                                )}
                                {volVis.required_nationality && natLabel && (
                                  <span className="inline-flex items-center gap-1 text-slate-700">
                                    <Globe2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span>{natLabel}</span>
                                  </span>
                                )}
                                {volVis.start_date && opp.start_date?.trim() && (
                                  <span className="inline-flex items-center gap-1 text-slate-500">
                                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span dir="ltr">{opp.start_date.trim()}</span>
                                  </span>
                                )}
                                {volVis.end_date &&
                                  opp.end_date?.trim() &&
                                  (!volVis.start_date || opp.end_date.trim() !== opp.start_date?.trim()) && (
                                    <span className="inline-flex items-center gap-1 text-slate-500">
                                      <span>{volVis.start_date ? 'إلى:' : 'انتهاء التقديم:'}</span>
                                      <span dir="ltr">{opp.end_date.trim()}</span>
                                    </span>
                                  )}
                              </div>
                            )}

                            {volVis.conditions && opp.conditions?.trim() && (
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                                <span className="font-bold text-[#071433]">الشروط: </span>
                                <RichTextTokens text={opp.conditions.trim()} onNavigate={onNavigate} variant="light" />
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenHomeVolApply(opp)}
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
                            onClick={() => setSelectedVolDetail(opp)}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold text-[#071433] bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                          >
                            التفاصيل
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {volCanScroll && filteredHomeVolunteers.length > 1 && (
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <button
                      type="button"
                      aria-label="الفرصة السابقة"
                      onClick={() => stepVolCarousel('prev', true)}
                      className="sm:hidden w-8 h-8 rounded-full bg-white border border-slate-200 text-[#071433] hover:bg-[#0956e8] hover:text-white flex items-center justify-center shadow-xs cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>

                    <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="مؤشر بطاقات الفرص التطوعية">
                      {filteredHomeVolunteers.map((opp, idx) => (
                        <button
                          key={opp.id}
                          type="button"
                          aria-label={`الانتقال إلى البطاقة ${idx + 1}`}
                          aria-current={volSlideIdx === idx ? 'true' : undefined}
                          onClick={() => {
                            setVolTouchPaused(true);
                            setVolInteractionTick((t) => t + 1);
                            if (volTouchTimerRef.current) window.clearTimeout(volTouchTimerRef.current);
                            volTouchTimerRef.current = window.setTimeout(() => setVolTouchPaused(false), 4500);
                            scrollVolToIndex(idx);
                          }}
                          className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                            volSlideIdx === idx ? 'w-6 bg-[#0956e8]' : 'w-2 bg-slate-300 hover:bg-slate-400'
                          }`}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      aria-label="الفرصة التالية"
                      onClick={() => stepVolCarousel('next', true)}
                      className="sm:hidden w-8 h-8 rounded-full bg-white border border-slate-200 text-[#071433] hover:bg-[#0956e8] hover:text-white flex items-center justify-center shadow-xs cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
            </>
          ) : null,
          events: (
            <>
      {/* 4. الأخبار والفعاليات (News & Events) */}
      {showEvents && events.length === 0 && isSyncing && !hasCompletedInitialSync && (
        <section
          id="events-section"
          aria-label="جاري تحميل الفعاليات"
          className="py-10 sm:py-14 bg-white border-t border-slate-200/75"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="h-7 w-56 rounded-xl skeleton-shimmer" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="w-full aspect-[16/9] skeleton-shimmer" />
                  <div className="p-5 space-y-3">
                    <div className="h-5 w-3/4 rounded-lg skeleton-shimmer" />
                    <div className="h-3.5 w-full rounded-md skeleton-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      {showEvents && events.length > 0 && (
        <section id="events-section" className="py-12 sm:py-16 bg-white border-t border-slate-200/80 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-6 sm:mb-8 pb-4 border-b border-slate-200/80 flex flex-wrap items-end justify-between gap-4 text-right">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0956e8] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
                  <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  {(() => {
                    const heading = resolveHomeSectionTitle(val, 'events', 'فعاليات وأنشطة قادمة');
                    return (
                      <h2 className="text-xl sm:text-2xl font-black text-[#071433] tracking-tight" style={heading.style}>
                        {heading.text}
                      </h2>
                    );
                  })()}
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className="w-8 h-0.5 sm:h-1 rounded-full bg-[#0956e8]" />
                    <span className="w-3.5 h-0.5 sm:h-1 rounded-full bg-[#c59b27]" />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/news-events')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#0956e8] hover:text-white bg-white hover:bg-[#0956e8] border border-[#0956e8]/25 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>المزيد</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {(() => {
              const renderEventCard = (ev: (typeof events)[number], keyPrefix: string) => {
                const rawImg = (ev.image_url || ev.cover_image || '').trim();
                const hasCustomImage = Boolean(rawImg && rawImg !== '/logo-reform.svg');
                const isCardPaused = pausedEventKey === keyPrefix;

                return (
                  <article
                    key={keyPrefix}
                    onClick={() => handleEventCardClick(keyPrefix)}
                    className={`group/card shrink-0 w-[290px] sm:w-[335px] lg:w-[360px] editorial-card rounded-2xl overflow-hidden flex flex-col cursor-pointer ${
                      isCardPaused
                        ? '!border-[#c59b27] ring-2 ring-[#c59b27]/25 shadow-lg'
                        : ''
                    }`}
                  >
                    {/* Media / Logo Showcase */}
                    <div className="relative aspect-[16/9] overflow-hidden bg-[#06328a]">
                      {hasCustomImage ? (
                        <>
                          <img
                            src={rawImg}
                            alt={ev.title}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                            className="w-full h-full object-cover object-center group-hover/card:scale-105 transition-transform duration-700"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#06328a]/75 via-[#06328a]/15 to-transparent pointer-events-none" />
                        </>
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] flex items-center justify-center relative overflow-hidden p-4">
                          <div className="absolute -top-10 -right-10 w-36 h-36 bg-[#c59b27]/20 rounded-full blur-2xl pointer-events-none" />
                          <div className="absolute -bottom-10 -left-10 w-36 h-36 bg-sky-400/20 rounded-full blur-2xl pointer-events-none" />
                          <div className="relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white/10 backdrop-blur-md border border-[#c59b27]/30 p-2.5 shadow-xl flex items-center justify-center group-hover/card:scale-105 transition-transform duration-500">
                            <img
                              src={officialLogoUrl}
                              alt={val.name || 'الاجتماعية'}
                              loading="lazy"
                              decoding="async"
                              draggable={false}
                              className="w-full h-full object-contain drop-shadow-md"
                            />
                          </div>
                        </div>
                      )}

                      <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 z-10">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#0742b5]/90 text-amber-300 border border-amber-400/30 backdrop-blur-md shadow-xs">
                          فعالية مجتمعية
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#04194a]/85 text-white border border-white/20 backdrop-blur-md shadow-xs tabular-nums">
                          <Calendar className="w-3 h-3 text-amber-300" />
                          <span>{ev.date}</span>
                        </span>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3 bg-white">
                      <div className="space-y-1.5 text-right">
                        <h3 className="text-base font-black text-[#071433] leading-snug line-clamp-1 group-hover/card:text-[#0956e8] transition-colors">
                          {ev.title}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          <RichTextTokens
                            text={ev.objective || 'فعالية مجتمعية وتنموية ضمن برامج منصة الاجتماعية.'}
                            onNavigate={onNavigate}
                            variant="light"
                          />
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                          <span className="truncate font-semibold text-slate-700">{ev.location}</span>
                        </span>
                        {ev.time && (
                          <span className="flex items-center gap-1 shrink-0 text-[11px] font-semibold text-slate-500 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#c59b27]" />
                            <span>{ev.time}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              };

              if (events.length === 1) {
                return (
                  <div className="flex justify-start overflow-x-auto no-scrollbar py-2 -mx-2 px-2">
                    {renderEventCard(events[0], `single-${events[0].id}`)}
                  </div>
                );
              }

              return (
                <div
                  ref={eventsScrollRef}
                  dir="rtl"
                  onTouchStart={handleEventsTouchStart}
                  onTouchMove={handleEventsTouchMove}
                  onTouchEnd={handleEventsTouchEnd}
                  onTouchCancel={handleEventsTouchEnd}
                  onPointerDown={handleEventsPointerDown}
                  onScroll={handleEventsNativeScroll}
                  className="flex overflow-x-auto no-scrollbar py-2 -mx-2 px-2 cursor-grab active:cursor-grabbing select-none"
                  style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
                >
                  <div className="flex shrink-0 w-max">
                    <div ref={eventsHalfRef} className="flex shrink-0 gap-5 pl-5">
                      {eventsHalfTrack.map((ev, idx) => renderEventCard(ev, `h1-${ev.id}-${idx}`))}
                    </div>
                    <div className="flex shrink-0 gap-5 pl-5" aria-hidden="true">
                      {eventsHalfTrack.map((ev, idx) => renderEventCard(ev, `h2-${ev.id}-${idx}`))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      )}
            </>
          ),
          impact: (
            <>
      {/* 5. قصص الأثر (Impact Stories) */}
      {showImpact && (publishedImpactStories.length > 0 || impactProjects.length > 0) && (
        <section className="py-12 sm:py-16 bg-[#faf9f6] border-t border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-8 pb-4 border-b border-slate-200/80 flex flex-wrap items-end justify-between gap-4 text-right">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0956e8] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
                  <HeartHandshake className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  {(() => {
                    const heading = resolveHomeSectionTitle(val, 'impact', 'قصص الأثر');
                    return (
                      <h2 className="text-xl sm:text-2xl font-black text-[#071433] tracking-tight" style={heading.style}>
                        {heading.text}
                      </h2>
                    );
                  })()}
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className="w-8 h-0.5 sm:h-1 rounded-full bg-[#0956e8]" />
                    <span className="w-3.5 h-0.5 sm:h-1 rounded-full bg-[#c59b27]" />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs sm:text-sm text-slate-600 max-w-xl leading-relaxed">
                  قصص حقيقية موثقة ميدانياً ومصرّح بنشرها توثق التحول الإيجابي في حياة المستفيدين.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/impact')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#0956e8] text-xs font-bold text-[#0956e8] transition cursor-pointer shrink-0"
                >
                  <span>عرض كافة قصص الأثر</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {publishedImpactStories.slice(0, 6).map((story) => {
                const maker = allImpactMakers.find((m) => m.id === story.impact_maker_id);
                return (
                  <article key={story.id} className="editorial-card rounded-2xl overflow-hidden flex flex-col justify-between text-right">
                    <div>
                      <div className="h-1 w-full bg-gradient-to-l from-[#0956e8] to-[#c59b27]" />
                      <div className="p-6 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>قصة أثر موثقة</span>
                          </span>
                          {maker && (
                            <span className="text-[#0956e8] bg-blue-50 px-2 py-0.5 rounded-lg truncate max-w-[160px]">
                              {maker.name}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-black text-slate-900">{story.title}</h3>
                        <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed line-clamp-4">
                          <RichTextTokens text={story.story_text || story.summary} onNavigate={onNavigate} variant="light" />
                        </p>
                      </div>
                    </div>
                    <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 text-[11px] font-semibold text-slate-600 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                        <span>المستفيدون: {Number(story.beneficiaries_count || 0).toLocaleString('ar-SA')}</span>
                      </span>
                      {story.location && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                          <span>{story.location}</span>
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}

              {impactProjects.map((p) => (
                <article key={p.id} className="editorial-card rounded-2xl overflow-hidden flex flex-col justify-between text-right">
                  <div>
                    <div className="h-1 w-full bg-gradient-to-l from-[#0956e8] to-[#c59b27]" />
                    <div className="p-6 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0956e8]">
                        <span className="truncate">مشروع: {p.title}</span>
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                        <RichTextTokens text={p.impact_summary} onNavigate={onNavigate} variant="light" />
                      </p>
                    </div>
                  </div>
                  <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 text-[11px] font-semibold text-slate-600 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#0956e8] shrink-0" />
                      <span>المستفيدون: {p.beneficiary_group}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                      <span>{p.location}</span>
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
            </>
          ),
          partners: (
            <>
      {/* 6. شركاؤنا في المسيرة وبطاقة دعوة الشراكة (Partners & Partnership Invitation) */}
      {showPartners && partners.length === 0 && isSyncing && !hasCompletedInitialSync && (
        <section
          id="partners"
          dir="rtl"
          aria-label="جاري تحميل الشركاء"
          className="py-12 sm:py-16 bg-white border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="h-7 w-48 rounded-xl skeleton-shimmer" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden p-4 space-y-3">
                  <div className="h-32 rounded-xl skeleton-shimmer" />
                  <div className="h-5 w-2/3 mx-auto rounded-lg skeleton-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      {showPartners && (partners.length > 0 || partnersShowcaseConfig.invite_card.is_visible) && (
        <section
          id="partners"
          dir="rtl"
          className="py-12 sm:py-16 bg-white border-t border-slate-200/80 overflow-hidden"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pb-4 border-b border-slate-200/80 text-right">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0956e8] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
                  <Handshake className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  {(() => {
                    const heading = resolveHomeSectionTitle(val, 'partners', 'شركاؤنا');
                    return (
                      <h2 className="text-xl sm:text-2xl font-black text-[#071433] tracking-tight" style={heading.style}>
                        {heading.text}
                      </h2>
                    );
                  })()}
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className="w-8 h-0.5 sm:h-1 rounded-full bg-[#0956e8]" />
                    <span className="w-3.5 h-0.5 sm:h-1 rounded-full bg-[#c59b27]" />
                  </div>
                </div>
              </div>
            </div>

            {/* شريط عرض الشركاء والرعاة الأفقي المتحرك */}
            {partners.length > 0 && (
              <div
                className="relative"
                onMouseEnter={() => setPartnersHoverPaused(true)}
                onMouseLeave={() => setPartnersHoverPaused(false)}
              >
                {partners.length > 1 && (
                  <>
                    <div className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent z-10" />
                    <div className="hidden sm:block pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-white to-transparent z-10" />
                  </>
                )}

                {(() => {
                  const renderPublicPartnerCard = (partner: typeof partners[number], cardKey: string) => {
                    const hasCustomLogo = Boolean(
                      partner.logo_url &&
                        partner.logo_url !== '/logo-reform.svg' &&
                        !failedPartnerImages[partner.id]
                    );
                    const shouldShowText =
                      partnersShowcaseConfig.show_partner_texts !== false && partner.show_text !== false;
                    const shouldShowRole =
                      shouldShowText &&
                      partnersShowcaseConfig.show_partner_roles !== false &&
                      partner.show_role !== false;
                    const classificationText =
                      (partner.role_label && partner.role_label.trim()) ||
                      partnerTypeLabels[partner.type] ||
                      'شريك استراتيجي';

                    return (
                      <article
                        key={cardKey}
                        className="group w-[250px] sm:w-[276px] lg:w-[290px] shrink-0 editorial-card rounded-2xl overflow-hidden flex flex-col justify-between text-center select-none"
                      >
                        <div className={shouldShowText ? '' : 'flex-1 flex flex-col'}>
                          <div className="h-1 w-full bg-gradient-to-l from-[#06328a] via-[#0956e8] to-[#c59b27] shrink-0" />

                          {hasCustomLogo ? (
                            <div
                              className={`w-full ${
                                shouldShowText ? 'h-36 sm:h-40 border-b border-slate-100' : 'h-48 sm:h-52 flex-1'
                              } bg-gradient-to-b from-slate-50 to-white overflow-hidden relative flex items-center justify-center p-3`}
                            >
                              <img
                                src={partner.logo_url}
                                alt={partner.name}
                                draggable={false}
                                referrerPolicy="no-referrer"
                                decoding="async"
                                className="w-full h-full object-cover object-center rounded-xl transition-transform duration-500 group-hover:scale-105"
                                loading="lazy"
                                onError={() =>
                                  setFailedPartnerImages((prev) => ({ ...prev, [partner.id]: true }))
                                }
                              />
                            </div>
                          ) : (
                            <div
                              className={`w-full ${
                                shouldShowText ? 'h-36 sm:h-40 border-b border-slate-100' : 'h-48 sm:h-52 flex-1'
                              } bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] relative overflow-hidden flex items-center justify-center p-4`}
                            >
                              <div className="absolute -top-10 -right-10 w-32 h-32 bg-[#c59b27]/20 rounded-full blur-2xl pointer-events-none" />
                              <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-blue-500/20 rounded-full blur-2xl pointer-events-none" />
                              <div className="relative z-10 w-18 h-18 rounded-2xl bg-white/10 backdrop-blur-xs border border-[#c59b27]/40 shadow-lg flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                                <Handshake className="w-8 h-8 text-[#f3d16c]" />
                              </div>
                            </div>
                          )}
                        </div>

                        {shouldShowText && (
                          <div className="p-4 sm:p-5 flex-1 flex flex-col items-center justify-center gap-2 bg-white">
                            <h3 className="text-sm sm:text-base font-black text-[#071433] leading-snug line-clamp-2 group-hover:text-[#0956e8] transition-colors">
                              {partner.name}
                            </h3>

                            {shouldShowRole && classificationText && (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0956e8]">
                                <Award className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                                <span className="line-clamp-1">{classificationText}</span>
                              </span>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  };

                  if (partners.length === 1) {
                    return (
                      <div className="flex justify-start sm:justify-center overflow-x-auto no-scrollbar py-2 -mx-2 px-2">
                        {renderPublicPartnerCard(partners[0], `single-partner-${partners[0].id}`)}
                      </div>
                    );
                  }

                  return (
                    <div
                      ref={partnersScrollRef}
                      dir="rtl"
                      onTouchStart={() => {
                        if (partnersTouchResumeRef.current !== null) {
                          window.clearTimeout(partnersTouchResumeRef.current);
                        }
                        isPartnersTouchingRef.current = true;
                      }}
                      onTouchEnd={() => {
                        if (partnersTouchResumeRef.current !== null) {
                          window.clearTimeout(partnersTouchResumeRef.current);
                        }
                        partnersTouchResumeRef.current = window.setTimeout(() => {
                          isPartnersTouchingRef.current = false;
                          if (partnersScrollRef.current) {
                            virtualPartnersScrollRef.current = partnersScrollRef.current.scrollLeft;
                          }
                        }, 500);
                      }}
                      onTouchCancel={() => {
                        isPartnersTouchingRef.current = false;
                      }}
                      onPointerDown={(e) => {
                        if (e.pointerType !== 'mouse' || e.button !== 0 || partners.length <= 1) return;
                        const el = partnersScrollRef.current;
                        if (!el) return;
                        isPartnersDraggingRef.current = true;
                        partnersPointerStartRef.current = {
                          x: e.clientX,
                          scrollLeft: el.scrollLeft,
                          moved: false,
                        };
                      }}
                      onScroll={() => {
                        if (partnersScrollRef.current) {
                          virtualPartnersScrollRef.current = partnersScrollRef.current.scrollLeft;
                        }
                      }}
                      className="flex overflow-x-auto no-scrollbar py-3 -mx-2 px-2 cursor-grab active:cursor-grabbing select-none"
                      style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
                    >
                      <div className="flex shrink-0 w-max">
                        <div ref={partnersHalfRef} className="flex shrink-0 gap-5 pl-5">
                          {partnersHalfTrack.map((partner, idx) =>
                            renderPublicPartnerCard(partner, `ph1-${partner.id}-${idx}`)
                          )}
                        </div>
                        <div className="flex shrink-0 gap-5 pl-5" aria-hidden="true">
                          {partnersHalfTrack.map((partner, idx) =>
                            renderPublicPartnerCard(partner, `ph2-${partner.id}-${idx}`)
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* بطاقة دعوة الشراكة المؤسسية (انضم كشريك) - قابلة للتعديل والإظهار/الإخفاء من لوحة الإدارة */}
            {partnersShowcaseConfig.invite_card.is_visible && (
              <div className="mt-8 sm:mt-10 relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#073799] via-[#062468] to-[#04194a] text-white p-6 sm:p-8 lg:p-10 shadow-xl shadow-blue-950/15 border border-[#c59b27]/25">
                <div aria-hidden="true" className="absolute inset-0 editorial-grid-bg opacity-50 pointer-events-none" />
                <div className="absolute -top-20 -right-16 w-60 h-60 bg-[#c59b27]/15 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -left-16 w-64 h-64 bg-sky-400/15 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 text-right">
                  <div className="space-y-2.5 min-w-0 w-full lg:max-w-2xl">
                    {partnersShowcaseConfig.invite_card.badge && (
                      <span className="inline-flex items-center gap-1.5 text-[#f3d16c] text-xs font-extrabold">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>{partnersShowcaseConfig.invite_card.badge}</span>
                      </span>
                    )}

                    <h3 className="text-lg sm:text-2xl font-black text-white leading-snug [text-wrap:balance] tracking-tight">
                      {partnersShowcaseConfig.invite_card.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-blue-100/95 leading-relaxed">
                      {partnersShowcaseConfig.invite_card.description}
                    </p>

                    {partnersShowcaseConfig.invite_card.highlight_note && (
                      <div className="flex items-center gap-2 pt-1 text-[11px] sm:text-xs text-amber-200 font-bold">
                        <ShieldCheck className="w-4 h-4 text-[#e5b842] shrink-0" />
                        <span>{partnersShowcaseConfig.invite_card.highlight_note}</span>
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('/response?type=partnership')}
                      className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-[#e5b842] hover:bg-amber-300 text-[#071433] font-black text-sm shadow-lg shadow-amber-900/25 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Handshake className="w-4 h-4 shrink-0" />
                      <span>{partnersShowcaseConfig.invite_card.cta_text || 'انضم كشريك'}</span>
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
            </>
          ),
          cta: showCta ? (
      <section className="py-12 sm:py-16 bg-gradient-to-br from-[#073799] via-[#062468] to-[#04194a] text-white relative overflow-hidden border-y border-[#c59b27]/25">
        <div aria-hidden="true" className="absolute inset-0 editorial-grid-bg opacity-55 pointer-events-none" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-4">
          <div className="inline-flex p-2.5 rounded-xl bg-[#e5b842]/15 border border-[#e5b842]/35">
            <ShieldCheck className="w-6 h-6 text-[#e5b842]" />
          </div>
          {(() => {
            const heading = resolveHomeSectionTitle(val, 'cta', 'كن جزءاً من مسيرة البناء والإصلاح الاجتماعي');
            return (
              <h2 className="text-2xl sm:text-4xl font-black leading-tight [text-wrap:balance]" style={heading.style}>
                {heading.text}
              </h2>
            );
          })()}
          <p className="text-sm sm:text-base text-blue-100/90 max-w-2xl mx-auto leading-relaxed">
            تسعى منصة الاجتماعية إلى دمج الكفاءات المخلصة مع الحلول الرقمية الذكية لتأسيس نموذج اجتماعي رائد ومستدام.
          </p>
        </div>
      </section>
          ) : null,
          achievements: (
            <>
      {/* 8. إنجازاتنا (Our Achievements) */}
      {showAchievements && hasActiveAchievements && (
        <section className="py-12 sm:py-16 bg-[#faf9f6] border-t border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 mb-7 pb-4 border-b border-slate-200/80 text-right">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0956e8] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
                <Award className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div>
                {(() => {
                  const heading = resolveHomeSectionTitle(val, 'achievements', 'إنجازاتنا');
                  return (
                    <h2 className="text-xl sm:text-2xl font-black text-[#071433] tracking-tight" style={heading.style}>
                      {heading.text}
                    </h2>
                  );
                })()}
                <div className="flex items-center gap-1 mt-1.5">
                  <span className="w-8 h-0.5 sm:h-1 rounded-full bg-[#0956e8]" />
                  <span className="w-3.5 h-0.5 sm:h-1 rounded-full bg-[#c59b27]" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 text-right">
              {realAchievements.map((ach) => (
                <article
                  key={ach.id}
                  onClick={() => onNavigate(ach.targetPath)}
                  className="group editorial-card rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    <div className="h-1 w-full bg-gradient-to-l from-[#0956e8] to-[#c59b27]" />
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-[#0956e8]">{ach.categoryLabel}</span>
                        <span className="text-[#a07c1b] tabular-nums">{ach.metricText}</span>
                      </div>
                      <h3 className="text-sm sm:text-base font-black text-[#071433] group-hover:text-[#0956e8] transition-colors leading-snug">
                        {ach.title}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {ach.summary}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-[#0956e8]">
                    <span>استعراض التفاصيل الموثقة</span>
                    <ChevronLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
            </>
          ),
        };

        return orderedSectionIds.map((sectionId) => (
          <React.Fragment key={sectionId}>{bodySectionsMap[sectionId]}</React.Fragment>
        ));
      })()}

      {/* 9. الإعلان العائم الثابت الرفيع أسفل الشاشة */}
      {showAds && <AdBanner placement="floating_widget" onNavigate={onNavigate} />}

      {/* نافذة تفاصيل الفرصة التطوعية */}
      {selectedVolDetail && (() => {
        const detailStatus = resolveOpportunityStatus(selectedVolDetail);
        const detailCover = sanitizeVolunteerImageUrl(selectedVolDetail.image_url);
        const detailNat = formatNationalityLabel(selectedVolDetail);
        const detailTypeLabel = getOpportunityTypeLabel(selectedVolDetail.type, activeVolConfig);
        const detailRemaining = computeRemainingRegistrationDays(selectedVolDetail);
        const detailLocation = sanitizeVolunteerLocation(selectedVolDetail.location);
        const showDetailStatusBadge = !(detailStatus.code === 'expired' && detailRemaining?.state === 'expired');
        const detailGenderStats = computeOpportunityGenderStats(selectedVolDetail, allVolunteerApps);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4"
            onClick={() => setSelectedVolDetail(null)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl text-right space-y-4 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {detailCover && !failedVolImages[selectedVolDetail.id] && (
                <div className="w-full aspect-[16/9] rounded-xl overflow-hidden bg-[#06328a] border border-slate-200">
                  <img
                    src={detailCover}
                    alt={selectedVolDetail.title}
                    onError={() => setFailedVolImages((prev) => ({ ...prev, [selectedVolDetail.id]: true }))}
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
                    {selectedVolDetail.event_type && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                        {EVENT_TYPE_LABELS[selectedVolDetail.event_type] || selectedVolDetail.event_type}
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
                  <h3 className="text-lg font-black text-[#071433]">{selectedVolDetail.title}</h3>
                  {selectedVolDetail.organizer_name?.trim() && (
                    <p className="text-xs font-bold text-slate-600 inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#0956e8]" />
                      <span>الجهة المنظمة: {selectedVolDetail.organizer_name.trim()}</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVolDetail(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedVolDetail.description?.trim() && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  <RichTextTokens text={selectedVolDetail.description.trim()} onNavigate={onNavigate} variant="light" />
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                {detailLocation && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الموقع</span>
                    <span className="font-bold text-[#071433]">{detailLocation}</span>
                  </div>
                )}
                {Number(selectedVolDetail.hours_allocated) > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الساعات المعتمدة</span>
                    <span className="font-bold text-[#0956e8] tabular-nums">
                      {Number(selectedVolDetail.hours_allocated).toLocaleString('ar-SA')} ساعة
                    </span>
                  </div>
                )}
                {Number(selectedVolDetail.points_reward) > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">نقاط العطاء</span>
                    <span className="font-bold text-[#a07c1b] tabular-nums">
                      {Number(selectedVolDetail.points_reward).toLocaleString('ar-SA')} نقطة
                    </span>
                  </div>
                )}
                {Number(selectedVolDetail.required_volunteers) > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">المقاعد</span>
                    <span className="font-bold text-[#071433] tabular-nums">
                      {detailGenderStats.approvedTotal.toLocaleString('ar-SA')} /{' '}
                      {detailGenderStats.requiredTotal.toLocaleString('ar-SA')}
                    </span>
                  </div>
                )}
                {selectedVolDetail.required_gender && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الجنس المطلوب</span>
                    <span className="font-bold text-[#071433]">
                      {REQUIRED_GENDER_LABELS[selectedVolDetail.required_gender]}
                    </span>
                  </div>
                )}
                {detailNat && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">الجنسية المطلوبة</span>
                    <span className="font-bold text-[#071433]">{detailNat}</span>
                  </div>
                )}
                {selectedVolDetail.start_date?.trim() && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">تاريخ البداية</span>
                    <span className="font-bold text-[#071433] tabular-nums" dir="ltr">
                      {selectedVolDetail.start_date.trim()}
                    </span>
                  </div>
                )}
                {selectedVolDetail.end_date?.trim() && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">تاريخ الانتهاء</span>
                    <span className="font-bold text-[#071433] tabular-nums" dir="ltr">
                      {selectedVolDetail.end_date.trim()}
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

              {selectedVolDetail.conditions?.trim() && (
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs space-y-1">
                  <div className="font-bold text-[#071433] inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#c59b27]" />
                    <span>الشروط والمتطلبات</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                    <RichTextTokens text={selectedVolDetail.conditions.trim()} onNavigate={onNavigate} variant="light" />
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                {detailStatus.canApply && (
                  <button
                    type="button"
                    onClick={() => handleOpenHomeVolApply(selectedVolDetail)}
                    className="px-5 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl cursor-pointer"
                  >
                    بـادر الآن
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedVolDetail(null)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* نافذة التقديم السريع للتطوع */}
      {applyVolTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4"
          onClick={() => {
            if (!volSubmitting) setApplyVolTarget(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl text-right space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <span className="text-[11px] font-bold text-[#0956e8] block">التقديم السريع للتطوع</span>
                <h3 className="text-base font-black text-[#071433] mt-0.5">{applyVolTarget.title}</h3>
              </div>
              <button
                type="button"
                disabled={volSubmitting}
                onClick={() => setApplyVolTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {volSuccess ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2 font-black text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>تم تسجيل طلب التطوع بنجاح</span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    {volSuccess.synced
                      ? `تم حفظ طلبك لفرصة «${volSuccess.title}» ومزامنته مباشرة مع سجل المنصة.`
                      : `تم حفظ طلبك لفرصة «${volSuccess.title}» محلياً وسيتم إرساله للخادم فور عودة الاتصال.`}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setApplyVolTarget(null)}
                    className="px-5 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleHomeVolSubmit} className="space-y-3 text-xs">
                {volPrefillLoading && (
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 font-bold flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>جاري جلب بيانات حسابك لتعبئة النموذج تلقائياً...</span>
                  </div>
                )}
                {volError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{volError}</span>
                  </div>
                )}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    value={volName}
                    onChange={(e) => setVolName(e.target.value)}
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
                      value={volPhone}
                      onChange={(e) => setVolPhone(e.target.value)}
                      placeholder="+967 ..."
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={volEmail}
                      onChange={(e) => setVolEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      الجنس{' '}
                      {applyVolTarget.required_gender === 'male' || applyVolTarget.required_gender === 'female'
                        ? '*'
                        : '(اختياري)'}
                    </label>
                    <select
                      value={volGender}
                      onChange={(e) => setVolGender(e.target.value as '' | 'male' | 'female')}
                      required={
                        applyVolTarget.required_gender === 'male' || applyVolTarget.required_gender === 'female'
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
                      value={volNationality}
                      onChange={(e) => setVolNationality(e.target.value)}
                      placeholder="مثال: يمني"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">المدينة / المحافظة (اختياري)</label>
                  <input
                    type="text"
                    value={volCity}
                    onChange={(e) => setVolCity(e.target.value)}
                    placeholder="مثال: مأرب / عدن / تعز"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">المهارات والدافع</label>
                  <textarea
                    rows={2}
                    value={volSkills}
                    onChange={(e) => setVolSkills(e.target.value)}
                    placeholder="أبرز مهاراتك أو خبرتك المناسبة..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-none resize-none"
                  />
                </div>
                <PrivacyNoticeLink
                  actionLabel="بإرسال طلب التطوع"
                  onNavigate={onNavigate}
                  onBeforeNavigate={() => setApplyVolTarget(null)}
                />
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={volSubmitting}
                    onClick={() => setApplyVolTarget(null)}
                    className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={volSubmitting}
                    className="px-5 py-2.5 text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {volSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{volSubmitting ? 'جاري الإرسال...' : 'إرسال طلب التطوع'}</span>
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
