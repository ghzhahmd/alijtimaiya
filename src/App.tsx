/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * التطبيق الرئيسي - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { UnifiedSearchModal } from './components/UnifiedSearchModal';

import { HomePage } from './pages/public/HomePage';
import type { AdminTab } from './pages/admin/AdminLayout';

import { authService, AuthState } from './services/auth';
import { dbService, resolvePlatformLogo } from './services/db';
import { dbPhase2 } from './services/db_phase2';
import { getSupabaseClient } from './services/supabase';
import { AwarenessArticle } from './types/phase2';
import { AwarenessArticleDetailModal } from './components/AwarenessArticleDetailModal';
import { AuthorProfileModal } from './components/AuthorProfileModal';
import { assignSequentialShareIds, matchesShareIdentifier } from './utils/shareLinks';
import { applyBrandThemeVariables, isValidHexColor } from './utils/brandTheme';

import {
  buildContentHubSearchParams,
  ContentHubTabId,
  isLegacyOrHubContentTab,
  PagesMenusSubTab,
  resolveContentHubState,
} from './utils/contentHubHelpers';

const DynamicPageView = lazy(() => import('./pages/public/DynamicPageView').then((m) => ({ default: m.DynamicPageView })));
const LoginPage = lazy(() => import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const DonationImpactPage = lazy(() => import('./pages/public/DonationImpactPage').then((m) => ({ default: m.DonationImpactPage })));
const ResponsePortalPage = lazy(() => import('./pages/public/ResponsePortalPage').then((m) => ({ default: m.ResponsePortalPage })));
const TransparencyPortalPage = lazy(() => import('./pages/public/TransparencyPortalPage').then((m) => ({ default: m.TransparencyPortalPage })));
const ImpactMakersPage = lazy(() => import('./pages/public/ImpactMakersPage').then((m) => ({ default: m.ImpactMakersPage })));
const SocialMapPage = lazy(() => import('./pages/public/SocialMapPage').then((m) => ({ default: m.SocialMapPage })));
const VolunteerOpportunitiesPage = lazy(() => import('./pages/public/VolunteerOpportunitiesPage').then((m) => ({ default: m.VolunteerOpportunitiesPage })));
const EntityDetailPage = lazy(() => import('./pages/public/EntityDetailPage').then((m) => ({ default: m.EntityDetailPage })));
const NewsEventsPage = lazy(() => import('./pages/public/NewsEventsPage').then((m) => ({ default: m.NewsEventsPage })));
const ProjectsPortalPage = lazy(() => import('./pages/public/ProjectsPortalPage').then((m) => ({ default: m.ProjectsPortalPage })));
const OpinionArticlesPage = lazy(() => import('./pages/public/OpinionArticlesPage').then((m) => ({ default: m.OpinionArticlesPage })));
const VideosPortalPage = lazy(() => import('./pages/public/VideosPortalPage').then((m) => ({ default: m.VideosPortalPage })));
const InfographicsPage = lazy(() => import('./pages/public/InfographicsPage').then((m) => ({ default: m.InfographicsPage })));
const MarketStorePage = lazy(() => import('./pages/public/MarketStorePage').then((m) => ({ default: m.MarketStorePage })));
const PhotosGalleryPage = lazy(() => import('./pages/public/PhotosGalleryPage').then((m) => ({ default: m.PhotosGalleryPage })));
const PrivacyPolicyPage = lazy(() => import('./pages/public/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })));

const AdminLayout = lazy(() => import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview').then((m) => ({ default: m.AdminOverview })));
const ContentHubAdminView = lazy(() => import('./pages/admin/ContentHubAdminView').then((m) => ({ default: m.ContentHubAdminView })));
const UsersAndRoles = lazy(() => import('./pages/admin/UsersAndRoles').then((m) => ({ default: m.UsersAndRoles })));
const AuditLogsView = lazy(() => import('./pages/admin/AuditLogsView').then((m) => ({ default: m.AuditLogsView })));
const SettingsManager = lazy(() => import('./pages/admin/SettingsManager').then((m) => ({ default: m.SettingsManager })));
const ProjectsAdminView = lazy(() => import('./pages/admin/ProjectsAdminView').then((m) => ({ default: m.ProjectsAdminView })));
const InitiativesAdminView = lazy(() => import('./pages/admin/InitiativesAdminView').then((m) => ({ default: m.InitiativesAdminView })));
const CampaignsAdminView = lazy(() => import('./pages/admin/CampaignsAdminView').then((m) => ({ default: m.CampaignsAdminView })));
const DonationsAdminView = lazy(() => import('./pages/admin/DonationsAdminView').then((m) => ({ default: m.DonationsAdminView })));
const VolunteersAdminView = lazy(() => import('./pages/admin/VolunteersAdminView').then((m) => ({ default: m.VolunteersAdminView })));
const ProductiveFamiliesAdminView = lazy(() => import('./pages/admin/ProductiveFamiliesAdminView').then((m) => ({ default: m.ProductiveFamiliesAdminView })));
const PartnersAdminView = lazy(() => import('./pages/admin/PartnersAdminView').then((m) => ({ default: m.PartnersAdminView })));
const EventsAdminView = lazy(() => import('./pages/admin/EventsAdminView').then((m) => ({ default: m.EventsAdminView })));
const SocialCasesAdminView = lazy(() => import('./pages/admin/SocialCasesAdminView').then((m) => ({ default: m.SocialCasesAdminView })));
const CommunityDirectoryAdminView = lazy(() => import('./pages/admin/CommunityDirectoryAdminView').then((m) => ({ default: m.CommunityDirectoryAdminView })));
const FieldWorkAdminView = lazy(() => import('./pages/admin/FieldWorkAdminView').then((m) => ({ default: m.FieldWorkAdminView })));
const ResponseCenterAdminView = lazy(() => import('./pages/admin/ResponseCenterAdminView').then((m) => ({ default: m.ResponseCenterAdminView })));
const TransparencyAdminView = lazy(() => import('./pages/admin/TransparencyAdminView').then((m) => ({ default: m.TransparencyAdminView })));
const AssistantAdminView = lazy(() => import('./pages/admin/AssistantAdminView').then((m) => ({ default: m.AssistantAdminView })));
const AiSettingsAdminView = lazy(() => import('./pages/admin/AiSettingsAdminView').then((m) => ({ default: m.AiSettingsAdminView })));
const SmartReportBuilderAdminView = lazy(() => import('./pages/admin/SmartReportBuilderAdminView').then((m) => ({ default: m.SmartReportBuilderAdminView })));
const KnowledgeCenterAdminView = lazy(() => import('./pages/admin/KnowledgeCenterAdminView').then((m) => ({ default: m.KnowledgeCenterAdminView })));
const AnalyticsCenterAdminView = lazy(() => import('./pages/admin/AnalyticsCenterAdminView').then((m) => ({ default: m.AnalyticsCenterAdminView })));
const ProactiveAlertsAdminView = lazy(() => import('./pages/admin/ProactiveAlertsAdminView').then((m) => ({ default: m.ProactiveAlertsAdminView })));
const PlatformHealthAdminView = lazy(() => import('./pages/admin/PlatformHealthAdminView').then((m) => ({ default: m.PlatformHealthAdminView })));
const OfflineSyncAdminView = lazy(() => import('./pages/admin/OfflineSyncAdminView').then((m) => ({ default: m.OfflineSyncAdminView })));
const SaasAdminView = lazy(() => import('./pages/admin/SaasAdminView').then((m) => ({ default: m.SaasAdminView })));
const ImpactMakersAdminView = lazy(() => import('./pages/admin/ImpactMakersAdminView').then((m) => ({ default: m.ImpactMakersAdminView })));
const AdManagerAdminView = lazy(() => import('./pages/admin/AdManagerAdminView').then((m) => ({ default: m.AdManagerAdminView })));

const RouteFallback = () => (
  <div className="min-h-[45vh] flex flex-col items-center justify-center gap-3 text-slate-500 py-16">
    <div className="w-8 h-8 rounded-full border-3 border-blue-600 border-t-transparent animate-spin" />
    <span className="text-xs font-bold">جاري تحميل الصفحة...</span>
  </div>
);

interface NavHistoryItem {
  path: string;
  adminTab?: AdminTab;
  editingPageId?: string;
  contentHubSection?: string;
  contentHubSub?: string;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    return window.location.pathname || '/';
  });

  const [adminTab, setAdminTab] = useState<AdminTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('tab') as AdminTab) || 'overview';
  });
  const [contentHubSection, setContentHubSection] = useState<string | undefined>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('section') || undefined;
  });
  const [contentHubSub, setContentHubSub] = useState<string | undefined>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('sub') || undefined;
  });
  const [editingPageId, setEditingPageId] = useState<string | undefined>(undefined);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState<string | undefined>(undefined);
  const [authState, setAuthState] = useState<AuthState>(authService.getState());
  const [navHistory, setNavHistory] = useState<NavHistoryItem[]>(() => {
    const params = new URLSearchParams(window.location.search);
    return [
      {
        path: window.location.pathname || '/',
        adminTab: (params.get('tab') as AdminTab) || 'overview',
        contentHubSection: params.get('section') || undefined,
        contentHubSub: params.get('sub') || undefined,
      },
    ];
  });
  const [deepLinkedArticle, setDeepLinkedArticle] = useState<AwarenessArticle | null>(null);
  const [selectedAuthorName, setSelectedAuthorName] = useState<string | null>(null);
  const [appSettings, setAppSettings] = useState(() => dbService.getSettings());

  useEffect(() => {
    // تهيئة محرك البيانات
    dbService.init();

    // تهيئة محرك المزامنة بشكل كسول بعد العرض الأول لمزامنة أي عمليات معلقة من جلسة سابقة
    const warmupTimer = window.setTimeout(() => {
      void import('./services/offline_sync').catch(() => {});
    }, 3000);

    // الاشتراك الآمن في تحديثات حالة المصادقة مع تفادي أي ReferenceError في دورة حياة المكون
    let unsubscribeAuth: (() => void) | null = null;
    try {
      unsubscribeAuth = authService.subscribe((state) => {
        setAuthState(state);
      });
    } catch (err) {
      console.warn('تنبيه الاشتراك في حالة المصادقة:', err);
    }

    const handlePopState = (event: PopStateEvent) => {
      const rawState = event.state as (NavHistoryItem & { __syntheticNavigate?: boolean }) | null;
      if (rawState?.__syntheticNavigate) return;
      const state = rawState;
      const params = new URLSearchParams(window.location.search);
      if (state) {
        setCurrentPath(state.path || window.location.pathname || '/');
        if (state.adminTab) {
          setAdminTab(state.adminTab);
        }
        setContentHubSection(state.contentHubSection ?? (params.get('section') || undefined));
        setContentHubSub(state.contentHubSub ?? (params.get('sub') || undefined));
        setEditingPageId(state.editingPageId);
      } else {
        const pathname = window.location.pathname || '/';
        const tab = (params.get('tab') as AdminTab) || 'overview';
        setCurrentPath(pathname);
        if (pathname.startsWith('/admin')) {
          setAdminTab(tab);
          setContentHubSection(params.get('section') || undefined);
          setContentHubSub(params.get('sub') || undefined);
        }
      }

      setNavHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
    };

    const handleOpenUnifiedSearch = (event: Event) => {
      const customEvt = event as CustomEvent<{ query?: string }>;
      setSearchInitialQuery(customEvt.detail?.query || '');
      setSearchModalOpen(true);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('open_unified_search', handleOpenUnifiedSearch);

    return () => {
      window.clearTimeout(warmupTimer);
      if (typeof unsubscribeAuth === 'function') {
        try {
          unsubscribeAuth();
        } catch (e) {
          console.warn('تنبيه إلغاء اشتراك المصادقة:', e);
        }
      }
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('open_unified_search', handleOpenUnifiedSearch);
    };
  }, []);

  // تطبيق السمة البصرية والخطوط المخصصة ديناميكياً من إعدادات المنصة
  useEffect(() => {
    const applyTheme = (settingsObj?: any) => {
      const s = settingsObj || dbService.getSettings();
      if (s && s.value) {
        const rootStyle = document.documentElement.style;
        const { primary } = applyBrandThemeVariables(
          rootStyle,
          s.value.primary_color,
          s.value.accent_color
        );

        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta && isValidHexColor(primary)) {
          themeMeta.setAttribute('content', primary);
        }

        const activeFont = s.value.font_family || 'Cairo';
        const fontStack = `'${activeFont}', 'Cairo', 'Tajawal', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
        rootStyle.setProperty('--platform-font', fontStack);
        rootStyle.setProperty('--font-sans', fontStack);
        rootStyle.fontFamily = fontStack;
        document.body.style.fontFamily = fontStack;

        const scaleMap: Record<string, string> = {
          compact: '14.5px',
          normal: '16px',
          large: '18px',
        };
        const scaleKey = s.value.font_scale || 'normal';
        rootStyle.fontSize = scaleMap[scaleKey] || '16px';
        document.documentElement.dataset.fontScale = scaleKey;

        if (s.value.bg_color) {
          document.body.style.backgroundColor = s.value.bg_color;
        }
        if (s.value.site_name_color) {
          rootStyle.setProperty('--site-name-color', s.value.site_name_color);
        }
        if (s.value.footer_name_color) {
          rootStyle.setProperty('--footer-name-color', s.value.footer_name_color);
        }
        if (s.value.site_name_font) {
          rootStyle.setProperty('--site-name-font', `'${s.value.site_name_font}', system-ui, -apple-system, sans-serif`);
        }

        const resolvedIcon = resolvePlatformLogo(s.value.logo_icon_url || s.value.logo_url);
        const iconSelectors = ["link#app-favicon", "link#app-shortcut-icon", "link#app-apple-icon", "link[rel='icon']", "link[rel='shortcut icon']", "link[rel='apple-touch-icon']"];
        const seenLinks = new Set<HTMLLinkElement>();
        iconSelectors.forEach((selector) => {
          const el = document.querySelector(selector) as HTMLLinkElement | null;
          if (el && !seenLinks.has(el)) {
            seenLinks.add(el);
            el.removeAttribute('type');
            if (resolvedIcon.endsWith('.svg')) el.type = 'image/svg+xml';
            else if (resolvedIcon.endsWith('.png')) el.type = 'image/png';
            el.href = resolvedIcon;
          }
        });
        if (seenLinks.size === 0) {
          const link = document.createElement('link');
          link.rel = 'icon';
          link.href = resolvedIcon;
          document.head.appendChild(link);
        }

        const pageTitle = s.value.meta_title || `${s.value.name || 'الاجتماعية'}${s.value.motto ? ` | ${s.value.motto}` : ''}`;
        if (pageTitle) {
          document.title = pageTitle;
          const ogTitle = document.querySelector('meta[property="og:title"]');
          if (ogTitle) ogTitle.setAttribute('content', pageTitle);
        }

        const pageDesc = s.value.meta_description || s.value.motto || '';
        if (pageDesc) {
          let metaDesc = document.querySelector('meta[name="description"]');
          if (!metaDesc) {
            metaDesc = document.createElement('meta');
            metaDesc.setAttribute('name', 'description');
            document.head.appendChild(metaDesc);
          }
          metaDesc.setAttribute('content', pageDesc);
          const ogDesc = document.querySelector('meta[property="og:description"]');
          if (ogDesc) ogDesc.setAttribute('content', pageDesc);
        }

        const currentRoutePath =
          typeof window !== 'undefined' ? window.location.pathname || '/' : '/';
        const canonicalHref = `https://alijtimaiya.com${currentRoutePath === '/' ? '/' : currentRoutePath}`;
        let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
        if (!canonicalEl) {
          canonicalEl = document.createElement('link');
          canonicalEl.setAttribute('rel', 'canonical');
          document.head.appendChild(canonicalEl);
        }
        canonicalEl.setAttribute('href', canonicalHref);

        const ogUrlMeta = document.querySelector('meta[property="og:url"]');
        if (ogUrlMeta) ogUrlMeta.setAttribute('content', canonicalHref);
        const twitterUrlMeta = document.querySelector('meta[name="twitter:url"]');
        if (twitterUrlMeta) twitterUrlMeta.setAttribute('content', canonicalHref);
      }
    };

    applyTheme();

    const handleSettingsUpdate = (e: Event) => {
      const customEvt = e as CustomEvent;
      const updated = customEvt.detail || dbService.getSettings();
      setAppSettings(updated);
      applyTheme(updated);
    };

    const handleStorageUpdate = (e: StorageEvent) => {
      if (e.key === 'al_ijtimaiah_db_settings' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed?.value) {
            setAppSettings(parsed);
            applyTheme(parsed);
          }
        } catch {}
      }
    };

    const handleForegroundRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      dbService.syncSettingsFromCloud().catch(() => {});
    };

    dbService.syncSettingsFromCloud(true).catch(() => {});
    const unsubscribeSettingsRealtime = dbService.subscribeSettingsRealtime();

    window.addEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
    window.addEventListener('storage', handleStorageUpdate);
    window.addEventListener('focus', handleForegroundRefresh);
    document.addEventListener('visibilitychange', handleForegroundRefresh);
    return () => {
      unsubscribeSettingsRealtime();
      window.removeEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
      window.removeEventListener('storage', handleStorageUpdate);
      window.removeEventListener('focus', handleForegroundRefresh);
      document.removeEventListener('visibilitychange', handleForegroundRefresh);
    };
  }, [authState]);

  // معالجة فورية لمسار عودة Google OAuth والمصادقة المباشرة
  useEffect(() => {
    const isOAuthReturn =
      typeof window !== 'undefined' &&
      (window.location.hash.includes('access_token') || window.location.search.includes('code='));

    if (authState.isAuthenticated) {
      // تنظيف الرابط من التوكنات البرمجية لتظل الواجهة نظيفة
      if (isOAuthReturn) {
        window.history.replaceState(null, '', currentPath === '/login' ? '/' : currentPath);
      }

      // توجيه فوري: الأدمن للوحة الإدارة، والمستخدم العادي للصفحة الرئيسية مباشرة
      if (currentPath === '/login' || isOAuthReturn) {
        if (authService.canAccessAdminPanel()) {
          const historyItem: NavHistoryItem = { path: '/admin', adminTab: 'overview' };
          window.history.replaceState(historyItem, '', '/admin');
          setCurrentPath('/admin');
          setAdminTab('overview');
        } else {
          const historyItem: NavHistoryItem = { path: '/', adminTab: 'overview' };
          window.history.replaceState(historyItem, '', '/');
          setCurrentPath('/');
        }
      }
    }
  }, [authState.isAuthenticated, currentPath]);

  // توجيه تلقائي فوري: المستخدم العادي يُنقل مباشرة وبشكل حصري إلى الصفحة الرئيسية دون عرض أي خطأ 403
  useEffect(() => {
    if (currentPath.startsWith('/admin') && authState.isAuthenticated && !authService.canAccessAdminPanel()) {
      const historyItem: NavHistoryItem = { path: '/', adminTab: 'overview' };
      window.history.replaceState(historyItem, '', '/');
      setCurrentPath('/');
    }
  }, [currentPath, authState.isAuthenticated, authState.role]);

  // -------------------------------------------------------------
  // تفعيل التوجيه المباشر للمحتوى عند مشاركة الرابط - Deep Linking
  // يلتقط الهاش (#media-art-... أو الـ ID) أو المعاملات مباشرة
  // ويقوم تلقائياً بفتح نافذة تفاصيل المحتوى المحدد دون توجيهه للصفحة الرئيسية فقط
  // -------------------------------------------------------------
  useEffect(() => {
    const resolveAndOpenDeepLinkedArticle = async () => {
      if (typeof window === 'undefined') return;

      const hash = window.location.hash || '';
      const searchParams = new URLSearchParams(window.location.search);
      let targetId: string | null = null;

      // 1. التقاط الهاش: #media-art-... أو #art-... أو #media-... أو المعرف المباشر
      if (hash) {
        const cleanHash = hash.replace(/^[#/]+/, '');
        if (cleanHash.startsWith('camp-') || cleanHash.startsWith('init-') || cleanHash.startsWith('proj-')) {
          targetId = null;
        } else if (cleanHash.startsWith('media-')) {
          targetId = cleanHash.replace(/^media-/, '');
        } else if (cleanHash.startsWith('art-') || cleanHash.startsWith('article-')) {
          targetId = cleanHash.startsWith('article-') ? cleanHash.replace(/^article-/, '') : cleanHash;
        } else if (cleanHash && !['header', 'hero', 'about', 'contact', 'footer', 'stats', 'programs'].includes(cleanHash)) {
          targetId = cleanHash;
        }
      }

      // 2. التقاط معاملات الاستعلام: ?id=... أو ?media=... أو ?article=...
      if (!targetId) {
        const queryVal =
          searchParams.get('id') ||
          searchParams.get('media') ||
          searchParams.get('article') ||
          searchParams.get('art_id');
        if (queryVal) {
          targetId = queryVal.replace(/^media-/, '');
        }
      }

      // المسارات المباشرة (/m/:id أو /media/:id أو /article/:id) تعرض الآن صفحة التفاصيل الكاملة EntityDetailPage
      // مع الإبقاء التام على التقاط #media-... و #art-... ومعاملات الاستعلام للنافذة المنبثقة

      if (targetId) {
        const cleanTarget = targetId.trim();
        const allArticles = dbPhase2.getAwarenessArticles();
        const found =
          allArticles.find((a) => matchesShareIdentifier(a, cleanTarget)) ||
          allArticles.find((a) => matchesShareIdentifier(a, `art-${cleanTarget}`)) ||
          allArticles.find((a) => cleanTarget.includes(a.id) || a.id.includes(cleanTarget));

        if (found) {
          setDeepLinkedArticle(found);
          dbPhase2.incrementArticleViews(found.id);
        } else {
          // جلب مباشر من Supabase مع مطابقة الرقم التسلسلي الثابت أو المعرّف النصي
          const client = getSupabaseClient();
          if (client) {
            try {
              const { data: rows } = await client
                .from('awareness_articles')
                .select('*')
                .limit(500);
              if (Array.isArray(rows) && rows.length > 0) {
                const indexed = assignSequentialShareIds(rows as AwarenessArticle[]);
                const remoteMatch =
                  indexed.find((a) => matchesShareIdentifier(a, cleanTarget)) ||
                  indexed.find((a) => matchesShareIdentifier(a, `art-${cleanTarget}`));
                if (remoteMatch) {
                  setDeepLinkedArticle(remoteMatch);
                  dbPhase2.incrementArticleViews(remoteMatch.id);
                }
              }
            } catch {
              // fallback
            }
          }
        }
      } else {
        setDeepLinkedArticle(null);
      }
    };

    // تشغيل عند تحميل التطبيق مباشرة (App Initialization)
    resolveAndOpenDeepLinkedArticle();

    const handleCustomOpen = (event: Event) => {
      const customEvt = event as CustomEvent<{ article: AwarenessArticle; skipViewIncrement?: boolean }>;
      if (customEvt.detail?.article) {
        setDeepLinkedArticle(customEvt.detail.article);
        if (!customEvt.detail.skipViewIncrement) {
          dbPhase2.incrementArticleViews(customEvt.detail.article.id);
        }
      }
    };

    const handleOpenAuthorProfile = (event: Event) => {
      const customEvt = event as CustomEvent<{ authorName?: string }>;
      const cleanName = String(customEvt.detail?.authorName || '').trim();
      if (cleanName) {
        setSelectedAuthorName(cleanName);
      }
    };

    const handleCustomNavigate = (event: Event) => {
      const targetPath = (event as CustomEvent<{ path?: string }>)?.detail?.path;
      if (targetPath && typeof targetPath === 'string') {
        navigateRef.current(targetPath);
      }
    };

    window.addEventListener('hashchange', resolveAndOpenDeepLinkedArticle);
    window.addEventListener('open_article_detail', handleCustomOpen);
    window.addEventListener('open_author_profile', handleOpenAuthorProfile);
    window.addEventListener('al_ijtimaiah_navigate', handleCustomNavigate);

    return () => {
      window.removeEventListener('hashchange', resolveAndOpenDeepLinkedArticle);
      window.removeEventListener('open_article_detail', handleCustomOpen);
      window.removeEventListener('open_author_profile', handleOpenAuthorProfile);
      window.removeEventListener('al_ijtimaiah_navigate', handleCustomNavigate);
    };
  }, []);

  const navigateRef = React.useRef<(path: string) => void>(() => {});

  const handleCloseArticleModal = () => {
    setDeepLinkedArticle(null);
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      let changed = false;
      if (searchParams.has('id') || searchParams.has('article') || searchParams.has('art_id') || searchParams.has('media')) {
        searchParams.delete('id');
        searchParams.delete('article');
        searchParams.delete('art_id');
        searchParams.delete('media');
        changed = true;
      }
      const newSearch = searchParams.toString() ? `?${searchParams.toString()}` : '';
      const hasMediaHash = window.location.hash.startsWith('#media-') || window.location.hash.startsWith('#art-');
      if (changed || hasMediaHash) {
        const cleanHash = hasMediaHash ? '' : window.location.hash;
        window.history.replaceState(null, '', window.location.pathname + newSearch + cleanHash);
      }
    }
  };

  const navigate = (rawPath: string) => {
    let path = rawPath;
    if (/^https?:\/\//i.test(path)) {
      try {
        const parsed = new URL(path);
        const host = parsed.hostname.toLowerCase();
        if (
          host === 'alijtimaiya.com' ||
          host === 'www.alijtimaiya.com' ||
          host === 'alijtimaiah.org' ||
          host === 'alijtimaiya.org' ||
          host === 'al-ejtimaiya.vercel.app' ||
          (typeof window !== 'undefined' && parsed.origin === window.location.origin)
        ) {
          path = `${parsed.pathname || '/'}${parsed.search || ''}${parsed.hash || ''}`;
        }
      } catch {}
    }

    if (path.startsWith('/search')) {
      const qIndex = path.indexOf('?');
      const params = new URLSearchParams(qIndex >= 0 ? path.slice(qIndex) : '');
      const q = params.get('q') || '';
      setSearchInitialQuery(q);
      setSearchModalOpen(true);
      return;
    }

    if (path.startsWith('#') || path.startsWith('/#')) {
      const hashId = path.replace(/^\/?#/, '');
      const scrollToTarget = () => {
        const el = document.getElementById(hashId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
          return true;
        }
        return false;
      };

      if (currentPath === '/' && scrollToTarget()) {
        return;
      }

      const targetUrl = `/#${hashId}`;
      const historyItem: NavHistoryItem = { path: '/', adminTab: 'overview' };
      window.history.pushState(historyItem, '', targetUrl);
      setNavHistory((prev) => [...prev, historyItem]);
      setCurrentPath('/');
      window.setTimeout(() => {
        scrollToTarget();
      }, 150);
      return;
    }

    const nextTab = path.startsWith('/admin') ? adminTab : 'overview';
    const historyItem: NavHistoryItem = { path, adminTab: nextTab };
    window.history.pushState(historyItem, '', path);
    setNavHistory((prev) => [...prev, historyItem]);
    setCurrentPath(path);
    window.dispatchEvent(
      new PopStateEvent('popstate', {
        state: { ...historyItem, __syntheticNavigate: true },
      })
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  navigateRef.current = navigate;

  const handleSelectAdminTab = (tab: AdminTab, pageId?: string) => {
    if (isLegacyOrHubContentTab(tab)) {
      const currentResolved = resolveContentHubState(adminTab, contentHubSection, contentHubSub);
      const resolved =
        tab === 'content-hub'
          ? currentResolved.isContentHubTab
            ? currentResolved
            : resolveContentHubState('content-hub', 'awareness')
          : resolveContentHubState(tab);

      const effectiveBuilder = tab === 'page-builder' ? true : resolved.isPageBuilderActive;
      const nextSection: ContentHubTabId = resolved.activeTab;
      const nextSub: PagesMenusSubTab = resolved.pagesSubTab;
      const subQueryVal =
        nextSection === 'pages-menus'
          ? effectiveBuilder
            ? 'builder'
            : nextSub === 'menus'
              ? 'menus'
              : undefined
          : undefined;

      const targetUrl =
        tab === 'content-hub'
          ? buildContentHubSearchParams(nextSection, nextSub, effectiveBuilder)
          : `/admin?tab=${tab}`;

      const historyItem: NavHistoryItem = {
        path: '/admin',
        adminTab: tab,
        editingPageId: pageId,
        contentHubSection: nextSection,
        contentHubSub: subQueryVal,
      };

      window.history.pushState(historyItem, '', targetUrl);
      setNavHistory((prev) => [...prev, historyItem]);
      setAdminTab(tab);
      setContentHubSection(nextSection);
      setContentHubSub(subQueryVal);
      setEditingPageId(pageId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const targetUrl = `/admin?tab=${tab}`;
    const historyItem: NavHistoryItem = { path: '/admin', adminTab: tab, editingPageId: pageId };

    if (adminTab !== tab || editingPageId !== pageId) {
      window.history.pushState(historyItem, '', targetUrl);
      setNavHistory((prev) => [...prev, historyItem]);
      setAdminTab(tab);
      setContentHubSection(undefined);
      setContentHubSub(undefined);
      setEditingPageId(pageId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleChangeContentHubState = (
    nextTab: ContentHubTabId,
    pagesSub: PagesMenusSubTab = 'pages',
    builderActive: boolean = false,
    pageId?: string
  ) => {
    const targetUrl = buildContentHubSearchParams(nextTab, pagesSub, builderActive);
    const subQueryVal =
      nextTab === 'pages-menus'
        ? builderActive
          ? 'builder'
          : pagesSub === 'menus'
            ? 'menus'
            : undefined
        : undefined;

    const historyItem: NavHistoryItem = {
      path: '/admin',
      adminTab: 'content-hub',
      editingPageId: pageId,
      contentHubSection: nextTab,
      contentHubSub: subQueryVal,
    };

    window.history.pushState(historyItem, '', targetUrl);
    setNavHistory((prev) => [...prev, historyItem]);
    setAdminTab('content-hub');
    setContentHubSection(nextTab);
    setContentHubSub(subQueryVal);
    setEditingPageId(pageId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // الرجوع التفاعلي التدريجي خطوة بخطوة (Step-by-Step Back Navigation)
  // يمنع تماماً الخروج المفاجئ من التطبيق أو القفز العشوائي إلى الرئيسية
  const canGoBack =
    navHistory.length > 1 ||
    currentPath !== '/' ||
    (currentPath.startsWith('/admin') && (adminTab !== 'overview' || Boolean(editingPageId)));

  const handleGoBack = () => {
    // 1. إذا كان في وضع تعديل صفحة فرعية، الرجوع لمدير الصفحات داخل مركز المحتوى
    if (editingPageId) {
      handleChangeContentHubState('pages-menus', 'pages', false, undefined);
      return;
    }

    // 2. إذا وجد تاريخ تنقل داخلي في التطبيق، الرجوع خطوة للخلف في السجل
    if (navHistory.length > 1) {
      const prevStack = [...navHistory];
      prevStack.pop(); // استبعاد الخطوة الحالية
      const prevStep = prevStack[prevStack.length - 1];

      setNavHistory(prevStack);
      setCurrentPath(prevStep.path);
      if (prevStep.adminTab) {
        setAdminTab(prevStep.adminTab);
      }
      setContentHubSection(prevStep.contentHubSection);
      setContentHubSub(prevStep.contentHubSub);
      setEditingPageId(prevStep.editingPageId);

      let targetUrl = prevStep.path;
      if (prevStep.path === '/admin' && prevStep.adminTab && prevStep.adminTab !== 'overview') {
        if (prevStep.adminTab === 'content-hub') {
          const resolved = resolveContentHubState(
            prevStep.adminTab,
            prevStep.contentHubSection,
            prevStep.contentHubSub
          );
          targetUrl = buildContentHubSearchParams(
            resolved.activeTab,
            resolved.pagesSubTab,
            resolved.isPageBuilderActive
          );
        } else {
          targetUrl = `/admin?tab=${prevStep.adminTab}`;
        }
      }
      window.history.replaceState(prevStep, '', targetUrl);
      return;
    }

    // 3. بديل تراجعي تدريجي ذكي وهرمي عند عدم وجود سجل مسبق
    if (currentPath.startsWith('/admin')) {
      if (adminTab !== 'overview') {
        handleSelectAdminTab('overview');
      } else {
        navigate('/');
      }
    } else if (currentPath !== '/') {
      navigate('/');
    }
  };

  // فحص المسار الحالي
  const isAdminRoute = currentPath.startsWith('/admin');
  const isLoginRoute = currentPath === '/login';
  const isDynamicPageRoute = currentPath.startsWith('/page/');
  const dynamicPageSlug = isDynamicPageRoute ? currentPath.replace('/page/', '') : '';

  // شاشات لوحة الإدارة
  const renderAdminContent = () => {
    const hubState = resolveContentHubState(adminTab, contentHubSection, contentHubSub);
    if (hubState.isContentHubTab) {
      return (
        <ContentHubAdminView
          activeTab={hubState.activeTab}
          pagesSubTab={hubState.pagesSubTab}
          isPageBuilderActive={hubState.isPageBuilderActive}
          editingPageId={editingPageId}
          onChangeHubState={handleChangeContentHubState}
          onViewPublic={(slug) => navigate(slug)}
        />
      );
    }

    switch (adminTab) {
      case 'overview':
        return <AdminOverview onNavigateTab={(tab) => handleSelectAdminTab(tab)} />;
      case 'projects':
        return <ProjectsAdminView />;
      case 'initiatives':
        return <InitiativesAdminView />;
      case 'campaigns':
        return <CampaignsAdminView />;
      case 'donations':
        return <DonationsAdminView />;
      case 'volunteers':
        return <VolunteersAdminView />;
      case 'marketplace':
        return <ProductiveFamiliesAdminView />;
      case 'partners':
        return <PartnersAdminView />;
      case 'events':
        return <EventsAdminView />;
      case 'social-cases':
        return <SocialCasesAdminView />;
      case 'directory':
        return <CommunityDirectoryAdminView />;
      case 'field-work':
        return <FieldWorkAdminView />;
      case 'response-center':
        return <ResponseCenterAdminView />;
      case 'transparency':
        return <TransparencyAdminView />;
      case 'assistant':
        return <AssistantAdminView />;
      case 'ai-settings':
        return <AiSettingsAdminView />;
      case 'smart-reports':
        return <SmartReportBuilderAdminView />;
      case 'knowledge-center':
        return <KnowledgeCenterAdminView />;
      case 'analytics-center':
        return <AnalyticsCenterAdminView />;
      case 'proactive-alerts':
        return <ProactiveAlertsAdminView onNavigateTab={(tab) => handleSelectAdminTab(tab)} />;
      case 'platform-health':
        return <PlatformHealthAdminView />;
      case 'offline-sync':
        return <OfflineSyncAdminView />;
      case 'saas':
        return <SaasAdminView />;
      case 'impact-makers':
        return <ImpactMakersAdminView />;
      case 'ad-manager':
        return <AdManagerAdminView />;
      case 'users':
      case 'roles':
        return <UsersAndRoles />;
      case 'audit':
        return <AuditLogsView />;
      case 'settings':
        return <SettingsManager />;
      default:
        return <AdminOverview onNavigateTab={(tab) => handleSelectAdminTab(tab)} />;
    }
  };

  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between selection:bg-blue-600 selection:text-white w-full overflow-x-hidden"
      style={{ backgroundColor: !isAdminRoute ? (appSettings.value.bg_color || '#f8fafc') : undefined }}
    >
      {/* مؤشر عدم الاتصال بالإنترنت PWA */}
      <OfflineIndicator />

      {/* نافذة البحث الموحد */}
      <UnifiedSearchModal
        isOpen={searchModalOpen}
        onClose={() => {
          setSearchModalOpen(false);
          setSearchInitialQuery(undefined);
        }}
        onNavigate={(path) => navigate(path)}
        initialQuery={searchInitialQuery}
      />

      {/* الرأس (يظهر فقط في الصفحات العامة) */}
      {!isAdminRoute && !isLoginRoute && (
        <Header
          currentPath={currentPath}
          onNavigate={navigate}
          onOpenSearch={() => setSearchModalOpen(true)}
          onGoBack={handleGoBack}
          canGoBack={canGoBack}
        />
      )}

      {/* محتوى الصفحة الرئيسي */}
      <div className="flex-1">
        <Suspense fallback={<RouteFallback />}>
          {isAdminRoute ? (
            !authState.isAuthenticated ? (
              <LoginPage onNavigate={navigate} onSuccess={() => navigate('/admin')} />
            ) : !authService.canAccessAdminPanel() ? (
              /* منع المستخدم العادي تماماً من دخول مسارات لوحة التحكم وتوجيهه فوراً للصفحة الرئيسية دون إظهار شاشة 403 */
              <HomePage onNavigate={navigate} />
            ) : (
              <AdminLayout
                currentTab={adminTab}
                onSelectTab={(tab) => handleSelectAdminTab(tab)}
                onNavigatePublic={navigate}
                onGoBack={handleGoBack}
              >
                <Suspense fallback={<RouteFallback />}>
                  {renderAdminContent()}
                </Suspense>
              </AdminLayout>
            )
          ) : isLoginRoute ? (
            <LoginPage onNavigate={navigate} onSuccess={() => navigate('/admin')} />
          ) : isDynamicPageRoute ? (
            <DynamicPageView slug={dynamicPageSlug} onNavigate={navigate} />
          ) : (() => {
            const rawCleanPath = currentPath.split('?')[0] || '/';
            const cleanPath = rawCleanPath.length > 1 ? rawCleanPath.replace(/\/+$/, '') : rawCleanPath;
            if (cleanPath === '/impact' || cleanPath === '/donations-impact') {
              return <DonationImpactPage onNavigate={navigate} />;
            }
            if (cleanPath === '/response' || cleanPath === '/response-portal') {
              return <ResponsePortalPage onNavigate={navigate} />;
            }
            if (cleanPath === '/transparency' || cleanPath === '/transparency-portal') {
              return <TransparencyPortalPage onNavigate={navigate} />;
            }
            if (cleanPath === '/volunteers' || cleanPath === '/volunteer-opportunities') {
              return <VolunteerOpportunitiesPage onNavigate={navigate} />;
            }
            if (cleanPath === '/impact-makers') {
              return <ImpactMakersPage onNavigate={navigate} />;
            }
            if (cleanPath === '/map') {
              return <SocialMapPage onNavigate={navigate} />;
            }
            if (cleanPath === '/news-events') {
              return <NewsEventsPage onNavigate={navigate} />;
            }
            if (cleanPath === '/projects') {
              return <ProjectsPortalPage initialTab="all" onNavigate={navigate} />;
            }
            if (cleanPath === '/campaigns') {
              return <ProjectsPortalPage initialTab="campaigns" onNavigate={navigate} />;
            }
            if (cleanPath === '/initiatives') {
              return <ProjectsPortalPage initialTab="initiatives" onNavigate={navigate} />;
            }
            if (cleanPath === '/articles') {
              return <OpinionArticlesPage onNavigate={navigate} />;
            }
            if (cleanPath === '/videos') {
              return <VideosPortalPage onNavigate={navigate} />;
            }
            const reelsRouteMatch = cleanPath.match(/^\/reels?(?:\/([^/?#]+))?\/?$/i);
            if (reelsRouteMatch) {
              const reelId = reelsRouteMatch[1] ? decodeURIComponent(reelsRouteMatch[1]) : '';
              return <VideosPortalPage initialReelId={reelId} onNavigate={navigate} />;
            }
            if (cleanPath === '/infographics') {
              return <InfographicsPage onNavigate={navigate} />;
            }
            if (cleanPath === '/market' || cleanPath === '/store') {
              return <MarketStorePage onNavigate={navigate} />;
            }
            if (cleanPath === '/photos') {
              return <PhotosGalleryPage onNavigate={navigate} />;
            }
            if (cleanPath === '/privacy-policy' || cleanPath === '/privacy') {
              return <PrivacyPolicyPage onNavigate={navigate} />;
            }
            const entityMatch = cleanPath.match(
              /^\/(campaign|c|initiative|i|development|project|p|media|m|article|product|pr)\/([^/?#]+)\/?$/i
            );
            if (entityMatch) {
              const prefix = entityMatch[1].toLowerCase();
              const identifier = decodeURIComponent(entityMatch[2]);
              const typeMap: Record<string, 'campaign' | 'initiative' | 'development' | 'media' | 'product'> = {
                campaign: 'campaign',
                c: 'campaign',
                initiative: 'initiative',
                i: 'initiative',
                development: 'development',
                project: 'development',
                p: 'development',
                media: 'media',
                m: 'media',
                article: 'media',
                product: 'product',
                pr: 'product',
              };
              const resolvedType = typeMap[prefix];
              if (resolvedType) {
                return (
                  <EntityDetailPage
                    entityType={resolvedType}
                    identifier={identifier}
                    onNavigate={navigate}
                  />
                );
              }
            }
            return <HomePage onNavigate={navigate} />;
          })()}
        </Suspense>
      </div>

      {/* التذييل (يظهر فقط في الصفحات العامة وبناءً على إعدادات الأدمن) */}
      {!isAdminRoute && !isLoginRoute && appSettings.value.show_footer !== false && (
        <Footer onNavigate={navigate} />
      )}

      {/* نافذة تفاصيل المحتوى المنبثقة للتوجيه المباشر (Deep Linking & Content Detail View) */}
      {deepLinkedArticle && (
        <AwarenessArticleDetailModal
          article={deepLinkedArticle}
          onClose={handleCloseArticleModal}
          platformName={dbService.getSettings()?.value?.name || 'الاجتماعية'}
        />
      )}

      {/* نافذة ملف الكاتب وإحصائياته ومتابعته */}
      {selectedAuthorName && (
        <AuthorProfileModal
          authorName={selectedAuthorName}
          onClose={() => setSelectedAuthorName(null)}
          platformName={dbService.getSettings()?.value?.name || 'الاجتماعية'}
        />
      )}
    </div>
  );
}
