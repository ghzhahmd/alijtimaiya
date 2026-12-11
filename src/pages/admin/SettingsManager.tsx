/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إعدادات المنصة وقاعدة البيانات (Settings Manager) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Save,
  Check,
  Database,
  Copy,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  RefreshCw,
  Play,
  ShieldCheck,
  Terminal,
  Table,
  FileCode,
  Layers,
  Lock,
  Unlock,
  Code,
  Sparkles,
  Palette,
  Type,
  Image as ImageIcon,
  Eye,
  EyeOff,
  Download,
  Upload,
  Smartphone,
  Loader2,
  Globe,
  RotateCcw,
  Link2,
  ArrowUp,
  ArrowDown,
  GripVertical,
} from 'lucide-react';
import { dbService, DEFAULT_PLATFORM_LOGO, resolvePlatformLogo } from '../../services/db';
import { dbPhase2 } from '../../services/db_phase2';
import { LOGO_BRAND_COLORS, resolveEffectivePrimaryColor } from '../../utils/brandTheme';
import {
  getStoredSupabaseConfig,
  saveSupabaseConfig,
  testSupabaseConnection,
  getAllDatabaseTables,
  toggleTableRlsStatus,
  enableAllTablesRls,
  executeDatabaseSqlScript,
  exportDatabaseAsSql,
  restoreDatabaseFromSql,
  fetchLiveDatabaseStats,
  LiveDatabaseStats,
  SqlExecutionResult,
  SupabaseTableMeta,
} from '../../services/supabase';
import { authService } from '../../services/auth';
import type { HomeSectionTitleKey, HomeSectionTitlesConfig } from '../../types/database';
import {
  HOME_SECTIONS_META,
  SECTION_TITLE_SIZE_OPTIONS,
  PLATFORM_FONT_OPTIONS,
  resolveHomeSectionTitle,
} from '../../utils/sectionTitleStyle';
import { resolveHeroTexts } from '../../utils/heroContent';
import { normalizePlatformAddress, normalizePlatformEmail } from '../../utils/platformContact';
import {
  DEFAULT_HOME_SECTIONS_ORDER,
  HOME_BODY_SECTION_META,
  HomeBodySectionId,
  MEDIA_SUB_SECTION_TOGGLES,
  moveHomeSectionByStep,
  normalizeHomeSectionsOrder,
  reorderHomeSectionIds,
} from '../../utils/homeSectionsConfig';

const FONT_OPTIONS = [
  { value: '', label: 'الخط الافتراضي للمنصة (الرسمي)' },
  { value: 'Aref Ruqaa', label: 'خط رقعة/ديواني (Aref Ruqaa) - كلاسيكي وفني' },
  { value: 'Changa', label: 'خط كوفي حاد (Changa) - هندسي وقوي' },
  { value: 'Cairo', label: 'خط القاهرة (Cairo) - موصى به ورسمي' },
  { value: 'Tajawal', label: 'خط تجوال (Tajawal) - هندسي معاصر' },
  { value: 'Almarai', label: 'المراعي (Almarai) - أنيق ومريح للقراءة' },
  { value: 'IBM Plex Sans Arabic', label: 'IBM Plex Sans Arabic - تقني ومحكم' },
  { value: 'Readex Pro', label: 'Readex Pro - عصري وشاب' },
];

const TITLE_SIZE_OPTIONS = [
  { value: 'default', label: 'افتراضي متجاوب (الموصى به - كبير جداً)' },
  { value: 'clamp(3.5rem, 8vw, 5.5rem)', label: 'ضخم جداً (Huge - ~80px)' },
  { value: 'clamp(2.75rem, 6vw, 4.25rem)', label: 'كبير جداً (Extra Large - ~64px)' },
  { value: 'clamp(2.25rem, 5vw, 3.25rem)', label: 'كبير وبارز (Large - ~50px)' },
  { value: 'clamp(1.85rem, 4vw, 2.5rem)', label: 'متوسط (Medium - ~38px)' },
  { value: 'clamp(1.5rem, 3.5vw, 2rem)', label: 'مدمج (Compact - ~30px)' },
];

const SUBTITLE_SIZE_OPTIONS = [
  { value: 'default', label: 'افتراضي متجاوب (الموصى به)' },
  { value: 'clamp(1.4rem, 3vw, 1.85rem)', label: 'كبير جداً (Extra Large - ~26px)' },
  { value: 'clamp(1.2rem, 2.5vw, 1.5rem)', label: 'كبير (Large - ~22px)' },
  { value: 'clamp(1.05rem, 2vw, 1.25rem)', label: 'قياسي ومتوسط (Normal - ~19px)' },
  { value: 'clamp(0.9rem, 1.8vw, 1.05rem)', label: 'صغير مدمج (Compact - ~16px)' },
];

const DESCRIPTION_SIZE_OPTIONS = [
  { value: 'default', label: 'افتراضي متجاوب (الموصى به)' },
  { value: 'clamp(1rem, 2vw, 1.15rem)', label: 'كبير ومقروء (Large - ~18px)' },
  { value: 'clamp(0.875rem, 1.8vw, 1rem)', label: 'قياسي (Normal - ~15px)' },
  { value: 'clamp(0.8rem, 1.5vw, 0.875rem)', label: 'مدمج (Compact - ~13px)' },
  { value: 'clamp(0.72rem, 1.3vw, 0.8rem)', label: 'صغير (Small - ~12px)' },
];

function sanitizeHexForPicker(val: string | undefined, fallback: string): string {
  const cleaned = (val || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

export const SettingsManager: React.FC = () => {
  const settings = dbService.getSettings();
  const currentVal = settings.value;

  const [activeTab, setActiveTab] = useState<
    'identity' | 'appearance' | 'content_control' | 'sections' | 'supabase' | 'seo'
  >('identity');

  // بيانات الهوية والشعار
  const [name, setName] = useState(currentVal.name || 'الاجتماعية');
  const [siteNameColor, setSiteNameColor] = useState(currentVal.site_name_color || '#0f172a');
  const [footerNameColor, setFooterNameColor] = useState(currentVal.footer_name_color || '#ffffff');
  const [siteNameFont, setSiteNameFont] = useState(currentVal.site_name_font || 'Cairo');
  const [motto, setMotto] = useState(
    currentVal.motto || 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.'
  );
  const [logoUrl, setLogoUrl] = useState(() => resolvePlatformLogo(currentVal.logo_url));
  const [logoIconUrl, setLogoIconUrl] = useState(() =>
    resolvePlatformLogo(currentVal.logo_icon_url, resolvePlatformLogo(currentVal.logo_url))
  );
  const [email, setEmail] = useState(() => normalizePlatformEmail(currentVal.email));
  const [phone, setPhone] = useState(currentVal.phone || '+967712369214');
  const [address, setAddress] = useState(() => normalizePlatformAddress(currentVal.address));

  // حالات رفع الشعار والأيقونة المصغرة من الهاتف/الجهاز
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);
  const logoFileRef = useRef<HTMLInputElement>(null);
  const faviconFileRef = useRef<HTMLInputElement>(null);

  // المظهر والألوان والخطوط (Appearance & Typography)
  const [primaryColor, setPrimaryColor] = useState(() => resolveEffectivePrimaryColor(currentVal.primary_color));
  const [accentColor, setAccentColor] = useState(currentVal.accent_color || '#c59b27');
  const [bgColor, setBgColor] = useState(currentVal.bg_color || '#f8fafc');
  const [headerBgColor, setHeaderBgColor] = useState(currentVal.header_bg_color || '#ffffff');
  const [fontFamily, setFontFamily] = useState(currentVal.font_family || 'Cairo');
  const [fontScale, setFontScale] = useState<'compact' | 'normal' | 'large'>(currentVal.font_scale || 'normal');

  // العناوين والنصوص والصور (Titles, Texts & Imagery) - الحفاظ على القيم الفارغة إذا مسحها الأدمن
  const [heroTitle, setHeroTitle] = useState(
    currentVal.hero_title !== undefined ? currentVal.hero_title : 'الاجتماعية'
  );
  const [heroTitleFont, setHeroTitleFont] = useState(currentVal.hero_title_font || '');
  const [heroTitleSize, setHeroTitleSize] = useState(currentVal.hero_title_size || 'default');
  const [heroTitleColor, setHeroTitleColor] = useState(currentVal.hero_title_color || '#ffffff');

  const [heroSubtitle, setHeroSubtitle] = useState(
    currentVal.hero_subtitle !== undefined
      ? currentVal.hero_subtitle
      : (currentVal.motto || 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.')
  );
  const [heroSubtitleFont, setHeroSubtitleFont] = useState(currentVal.hero_subtitle_font || '');
  const [heroSubtitleSize, setHeroSubtitleSize] = useState(currentVal.hero_subtitle_size || 'default');
  const [heroSubtitleColor, setHeroSubtitleColor] = useState(currentVal.hero_subtitle_color || '#fcd34d');

  const [heroDescription, setHeroDescription] = useState(
    currentVal.hero_description !== undefined
      ? currentVal.hero_description
      : 'النواة الرقمية المؤسسية الأولى لتوحيد وتطوير العمل الاجتماعي؛ تعتمد على الحوكمة الذكية وتضع كرامة الإنسان وتنمية المجتمع في صميم أولوياتها.'
  );
  const [heroDescriptionFont, setHeroDescriptionFont] = useState(currentVal.hero_description_font || '');
  const [heroDescriptionSize, setHeroDescriptionSize] = useState(currentVal.hero_description_size || 'default');
  const [heroDescriptionColor, setHeroDescriptionColor] = useState(currentVal.hero_description_color || '#e2e8f0');
  const [showHeroDescription, setShowHeroDescription] = useState(currentVal.show_hero_description !== false);

  const [heroCtaPrimary, setHeroCtaPrimary] = useState(currentVal.hero_cta_primary || 'استكشف المشاريع والمبادرات');
  const [heroCtaSecondary, setHeroCtaSecondary] = useState(currentVal.hero_cta_secondary || 'عن المنصة ورؤيتها');
  const [heroImageUrl, setHeroImageUrl] = useState(
    currentVal.hero_image_url === '/logo-reform.svg' ? DEFAULT_PLATFORM_LOGO : (currentVal.hero_image_url || '')
  );
  const [heroBgImageUrl, setHeroBgImageUrl] = useState(currentVal.hero_bg_image_url || '');

  // حالات رفع الصور المباشر من الهاتف/الجهاز
  const [isUploadingHeroImage, setIsUploadingHeroImage] = useState(false);
  const [isUploadingHeroBg, setIsUploadingHeroBg] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const heroImageFileRef = useRef<HTMLInputElement>(null);
  const heroBgFileRef = useRef<HTMLInputElement>(null);

  const [footerText, setFooterText] = useState(
    currentVal.footer_text ||
      'نواة رقمية متطورة لتمكين العمل الاجتماعي والمؤسسي، قائمة على معايير الحوكمة والشفافية والاستدامة التقنية المتقدمة.'
  );
  const [showFooterText, setShowFooterText] = useState(currentVal.show_footer_text !== false);

  // تخصيص عناوين الأقسام الرئيسية الـ 9 بالصفحة الرئيسية (عام + مخصص لكل قسم)
  const [sectionTitlesStyle, setSectionTitlesStyle] = useState<HomeSectionTitlesConfig>(
    () => currentVal.section_titles_style || {}
  );
  const [selectedSectionTitleKey, setSelectedSectionTitleKey] =
    useState<HomeSectionTitleKey>('showcase');

  // التحكم بإظهار وإخفاء جميع أقسام المنصة والأقسام الفرعية وترتيبها
  const [showAdsBanner, setShowAdsBanner] = useState(currentVal.show_ads_banner !== false);
  const [showHeroSection, setShowHeroSection] = useState(currentVal.show_hero_section !== false);
  const [showBreakingTicker, setShowBreakingTicker] = useState(currentVal.show_breaking_ticker !== false);
  const [showCampaignsBar, setShowCampaignsBar] = useState(currentVal.show_campaigns_bar !== false);
  const [showFeaturedNewsSection, setShowFeaturedNewsSection] = useState(
    currentVal.show_featured_news_section !== false
  );
  const [showNewsEventsSection, setShowNewsEventsSection] = useState(
    currentVal.show_news_events_section !== false
  );
  const [showShowcaseSection, setShowShowcaseSection] = useState(currentVal.show_showcase_section !== false);
  const [showBetweenAdsBanner, setShowBetweenAdsBanner] = useState(
    currentVal.show_between_ads_banner !== false
  );
  const [showMediaPodcastSection, setShowMediaPodcastSection] = useState(
    currentVal.show_media_podcast_section !== false
  );
  const [showMediaSubArticles, setShowMediaSubArticles] = useState(
    currentVal.show_media_sub_articles !== false
  );
  const [showMediaSubReels, setShowMediaSubReels] = useState(currentVal.show_media_sub_reels !== false);
  const [showMediaSubVideos, setShowMediaSubVideos] = useState(currentVal.show_media_sub_videos !== false);
  const [showMediaSubInfographics, setShowMediaSubInfographics] = useState(
    currentVal.show_media_sub_infographics !== false
  );
  const [showMediaSubPodcast, setShowMediaSubPodcast] = useState(currentVal.show_media_sub_podcast !== false);
  const [showSocialPhotosSection, setShowSocialPhotosSection] = useState(
    currentVal.show_social_photos_section !== false
  );
  const [showProductiveFamiliesSection, setShowProductiveFamiliesSection] = useState(
    currentVal.show_productive_families_section !== false
  );
  const [showMetricsSection, setShowMetricsSection] = useState(currentVal.show_metrics_section !== false);
  const [showVolunteeringSection, setShowVolunteeringSection] = useState(
    currentVal.show_volunteering_section !== false
  );
  const [showImpactSummary, setShowImpactSummary] = useState(currentVal.show_impact_summary !== false);
  const [showEventsSection, setShowEventsSection] = useState(currentVal.show_events_section !== false);
  const [showPartnersSection, setShowPartnersSection] = useState(currentVal.show_partners_section !== false);
  const [showCtaSection, setShowCtaSection] = useState(currentVal.show_cta_section !== false);
  const [showAchievementsSection, setShowAchievementsSection] = useState(
    currentVal.show_achievements_section !== false
  );
  const [showFooter, setShowFooter] = useState(currentVal.show_footer !== false);
  const [showFooterLiveCounter, setShowFooterLiveCounter] = useState(
    currentVal.show_footer_live_counter !== false
  );
  const [homeSectionsOrder, setHomeSectionsOrder] = useState<HomeBodySectionId[]>(() =>
    normalizeHomeSectionsOrder(currentVal.home_sections_order)
  );
  const [draggedSectionId, setDraggedSectionId] = useState<HomeBodySectionId | null>(null);

  // بيانات SEO
  const [metaTitle, setMetaTitle] = useState(currentVal.meta_title || 'الاجتماعية');
  const [metaDesc, setMetaDesc] = useState(
    currentVal.meta_description || 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.'
  );

  // إعدادات Supabase
  const initialSb = getStoredSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(initialSb.url);
  const [sbAnonKey, setSbAnonKey] = useState(initialSb.anonKey);
  const [showAnonKey, setShowAnonKey] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const [copiedSql, setCopiedSql] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [pendingRestoreSql, setPendingRestoreSql] = useState<{
    fileName: string;
    sqlContent: string;
  } | null>(null);

  const canManage = authService.hasPermission('settings:manage');

  // مزامنة حية لحقول النموذج عند اكتمال جلب البيانات من Supabase أو عند التحديث من أي نافذة
  useEffect(() => {
    const syncFormWithDatabase = (e?: Event) => {
      const customEvt = e as CustomEvent;
      const latestSettings = customEvt?.detail || dbService.getSettings();
      const fresh = latestSettings?.value;
      if (fresh) {
        if (fresh.name !== undefined) setName(fresh.name);
        if (fresh.site_name_color !== undefined) setSiteNameColor(fresh.site_name_color || '#0f172a');
        if (fresh.footer_name_color !== undefined) setFooterNameColor(fresh.footer_name_color || '#ffffff');
        if (fresh.site_name_font !== undefined) setSiteNameFont(fresh.site_name_font || 'Cairo');
        if (fresh.motto !== undefined) setMotto(fresh.motto);
        if (fresh.logo_url !== undefined) setLogoUrl(resolvePlatformLogo(fresh.logo_url));
        if (fresh.logo_icon_url !== undefined) {
          setLogoIconUrl(resolvePlatformLogo(fresh.logo_icon_url, resolvePlatformLogo(fresh.logo_url)));
        }
        if (fresh.email !== undefined) setEmail(normalizePlatformEmail(fresh.email));
        if (fresh.phone !== undefined) setPhone(fresh.phone);
        if (fresh.address !== undefined) setAddress(normalizePlatformAddress(fresh.address));
        if (fresh.primary_color !== undefined) setPrimaryColor(resolveEffectivePrimaryColor(fresh.primary_color));
        if (fresh.accent_color !== undefined) setAccentColor(fresh.accent_color);
        if (fresh.bg_color !== undefined) setBgColor(fresh.bg_color);
        if (fresh.header_bg_color !== undefined) setHeaderBgColor(fresh.header_bg_color);
        if (fresh.font_family !== undefined) setFontFamily(fresh.font_family);
        if (fresh.font_scale !== undefined) setFontScale(fresh.font_scale);
        if (fresh.hero_title !== undefined) setHeroTitle(fresh.hero_title ?? '');
        if (fresh.hero_title_font !== undefined) setHeroTitleFont(fresh.hero_title_font);
        if (fresh.hero_title_size !== undefined) setHeroTitleSize(fresh.hero_title_size);
        if (fresh.hero_title_color !== undefined) setHeroTitleColor(fresh.hero_title_color);
        if (fresh.hero_subtitle !== undefined) setHeroSubtitle(fresh.hero_subtitle ?? '');
        if (fresh.hero_subtitle_font !== undefined) setHeroSubtitleFont(fresh.hero_subtitle_font);
        if (fresh.hero_subtitle_size !== undefined) setHeroSubtitleSize(fresh.hero_subtitle_size);
        if (fresh.hero_subtitle_color !== undefined) setHeroSubtitleColor(fresh.hero_subtitle_color);
        if (fresh.hero_description !== undefined) setHeroDescription(fresh.hero_description ?? '');
        if (fresh.hero_description_font !== undefined) setHeroDescriptionFont(fresh.hero_description_font);
        if (fresh.hero_description_size !== undefined) setHeroDescriptionSize(fresh.hero_description_size);
        if (fresh.hero_description_color !== undefined) setHeroDescriptionColor(fresh.hero_description_color);
        if (fresh.show_hero_description !== undefined) setShowHeroDescription(fresh.show_hero_description !== false);
        if (fresh.hero_cta_primary !== undefined) setHeroCtaPrimary(fresh.hero_cta_primary);
        if (fresh.hero_cta_secondary !== undefined) setHeroCtaSecondary(fresh.hero_cta_secondary);
        if (fresh.hero_image_url !== undefined) setHeroImageUrl(fresh.hero_image_url);
        if (fresh.hero_bg_image_url !== undefined) setHeroBgImageUrl(fresh.hero_bg_image_url);
        if (fresh.footer_text !== undefined) setFooterText(fresh.footer_text);
        if (fresh.show_footer_text !== undefined) setShowFooterText(fresh.show_footer_text !== false);
        if (fresh.show_ads_banner !== undefined) setShowAdsBanner(fresh.show_ads_banner !== false);
        if (fresh.show_hero_section !== undefined) setShowHeroSection(fresh.show_hero_section !== false);
        if (fresh.show_breaking_ticker !== undefined) setShowBreakingTicker(fresh.show_breaking_ticker !== false);
        if (fresh.show_campaigns_bar !== undefined) setShowCampaignsBar(fresh.show_campaigns_bar !== false);
        if (fresh.show_featured_news_section !== undefined) setShowFeaturedNewsSection(fresh.show_featured_news_section !== false);
        if (fresh.show_news_events_section !== undefined) setShowNewsEventsSection(fresh.show_news_events_section !== false);
        if (fresh.show_showcase_section !== undefined) setShowShowcaseSection(fresh.show_showcase_section !== false);
        if (fresh.show_between_ads_banner !== undefined) setShowBetweenAdsBanner(fresh.show_between_ads_banner !== false);
        if (fresh.show_media_podcast_section !== undefined) setShowMediaPodcastSection(fresh.show_media_podcast_section !== false);
        if (fresh.show_media_sub_articles !== undefined) setShowMediaSubArticles(fresh.show_media_sub_articles !== false);
        if (fresh.show_media_sub_reels !== undefined) setShowMediaSubReels(fresh.show_media_sub_reels !== false);
        if (fresh.show_media_sub_videos !== undefined) setShowMediaSubVideos(fresh.show_media_sub_videos !== false);
        if (fresh.show_media_sub_infographics !== undefined) setShowMediaSubInfographics(fresh.show_media_sub_infographics !== false);
        if (fresh.show_media_sub_podcast !== undefined) setShowMediaSubPodcast(fresh.show_media_sub_podcast !== false);
        if (fresh.show_social_photos_section !== undefined) setShowSocialPhotosSection(fresh.show_social_photos_section !== false);
        if (fresh.show_productive_families_section !== undefined) setShowProductiveFamiliesSection(fresh.show_productive_families_section !== false);
        if (fresh.show_metrics_section !== undefined) setShowMetricsSection(fresh.show_metrics_section !== false);
        if (fresh.show_volunteering_section !== undefined) setShowVolunteeringSection(fresh.show_volunteering_section !== false);
        if (fresh.show_impact_summary !== undefined) setShowImpactSummary(fresh.show_impact_summary !== false);
        if (fresh.show_events_section !== undefined) setShowEventsSection(fresh.show_events_section !== false);
        if (fresh.show_partners_section !== undefined) setShowPartnersSection(fresh.show_partners_section !== false);
        if (fresh.show_cta_section !== undefined) setShowCtaSection(fresh.show_cta_section !== false);
        if (fresh.show_achievements_section !== undefined) setShowAchievementsSection(fresh.show_achievements_section !== false);
        if (fresh.show_footer !== undefined) setShowFooter(fresh.show_footer !== false);
        if (fresh.show_footer_live_counter !== undefined) setShowFooterLiveCounter(fresh.show_footer_live_counter !== false);
        if (fresh.home_sections_order !== undefined) {
          setHomeSectionsOrder(normalizeHomeSectionsOrder(fresh.home_sections_order));
        }
        if (fresh.meta_title !== undefined) setMetaTitle(fresh.meta_title);
        if (fresh.meta_description !== undefined) setMetaDesc(fresh.meta_description);
        if (fresh.section_titles_style !== undefined) {
          setSectionTitlesStyle(fresh.section_titles_style || {});
        }
      }
    };

    syncFormWithDatabase();
    dbService.syncSettingsFromCloud(true).catch(() => {});

    window.addEventListener('al_ijtimaiah_settings_updated', syncFormWithDatabase);
    return () => window.removeEventListener('al_ijtimaiah_settings_updated', syncFormWithDatabase);
  }, []);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      setSaveFeedback({
        type: 'error',
        text: 'عذراً، هذا الإجراء يتطلب صلاحية مدير النظام (super_admin).',
      });
      return;
    }

    setIsSaving(true);
    setSaveFeedback(null);

    try {
      const result = await dbService.updateSettingsAsync({
        name,
        site_name_color: siteNameColor,
        footer_name_color: footerNameColor,
        site_name_font: siteNameFont,
        motto,
        logo_url: resolvePlatformLogo(logoUrl),
        logo_icon_url: resolvePlatformLogo(logoIconUrl, resolvePlatformLogo(logoUrl)),
        email: normalizePlatformEmail(email),
        phone,
        address: normalizePlatformAddress(address),
        primary_color: primaryColor,
        accent_color: accentColor,
        bg_color: bgColor,
        header_bg_color: headerBgColor,
        font_family: fontFamily,
        font_scale: fontScale,
        hero_title: heroTitle,
        hero_title_font: heroTitleFont,
        hero_title_size: heroTitleSize,
        hero_title_color: heroTitleColor,
        hero_subtitle: heroSubtitle,
        hero_subtitle_font: heroSubtitleFont,
        hero_subtitle_size: heroSubtitleSize,
        hero_subtitle_color: heroSubtitleColor,
        hero_description: heroDescription,
        hero_description_font: heroDescriptionFont,
        hero_description_size: heroDescriptionSize,
        hero_description_color: heroDescriptionColor,
        show_hero_description: showHeroDescription,
        hero_cta_primary: heroCtaPrimary,
        hero_cta_secondary: heroCtaSecondary,
        hero_image_url: heroImageUrl,
        hero_bg_image_url: heroBgImageUrl,
        footer_text: footerText,
        show_footer_text: showFooterText,
        show_ads_banner: showAdsBanner,
        show_hero_section: showHeroSection,
        show_breaking_ticker: showBreakingTicker,
        show_campaigns_bar: showCampaignsBar,
        show_featured_news_section: showFeaturedNewsSection,
        show_news_events_section: showNewsEventsSection,
        show_showcase_section: showShowcaseSection,
        show_between_ads_banner: showBetweenAdsBanner,
        show_media_podcast_section: showMediaPodcastSection,
        show_media_sub_articles: showMediaSubArticles,
        show_media_sub_reels: showMediaSubReels,
        show_media_sub_videos: showMediaSubVideos,
        show_media_sub_infographics: showMediaSubInfographics,
        show_media_sub_podcast: showMediaSubPodcast,
        show_social_photos_section: showSocialPhotosSection,
        show_productive_families_section: showProductiveFamiliesSection,
        show_metrics_section: showMetricsSection,
        show_volunteering_section: showVolunteeringSection,
        show_impact_summary: showImpactSummary,
        show_events_section: showEventsSection,
        show_partners_section: showPartnersSection,
        show_cta_section: showCtaSection,
        show_achievements_section: showAchievementsSection,
        show_footer: showFooter,
        show_footer_live_counter: showFooterLiveCounter,
        home_sections_order: homeSectionsOrder,
        meta_title: metaTitle,
        meta_description: metaDesc,
        section_titles_style: sectionTitlesStyle,
      });

      setSaveFeedback(
        result.syncedCloud
          ? {
              type: 'success',
              text: 'تم حفظ الإعدادات وتأكيد مزامنتها مع قاعدة البيانات السحابية بنجاح! تم تطبيق جميع التغييرات فوراً على كافة أجزاء المنصة.',
            }
          : {
              type: 'warning',
              text: 'تم حفظ الإعدادات وتطبيقها محلياً بنجاح (ومجدولة للمزامنة السحابية فور استقرار الاتصال بـ Supabase).',
            }
      );

      setTimeout(() => setSaveFeedback(null), 4500);
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء حفظ الإعدادات.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadFeedback({ text: 'يرجى اختيار ملف صورة صالح (PNG, JPG, SVG, WEBP)', type: 'error' });
      return;
    }

    setIsUploadingLogo(true);
    setUploadFeedback({ text: 'جاري رفع صورة الشعار من الهاتف/الجهاز إلى التخزين السحابي...', type: 'success' });
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setLogoUrl(res.url);
        setLogoIconUrl(res.url);
        await dbService.updateSettingsAsync({ logo_url: res.url, logo_icon_url: res.url });
        setUploadFeedback({ text: 'تم رفع صورة الشعار وتحديثها في المنصة بنجاح!', type: 'success' });
        setTimeout(() => setUploadFeedback(null), 3500);
      } else {
        setUploadFeedback({ text: res.message || 'فشل رفع الشعار', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setUploadFeedback({ text: 'حدث خطأ غير متوقع أثناء رفع الشعار', type: 'error' });
    } finally {
      setIsUploadingLogo(false);
      if (logoFileRef.current) logoFileRef.current.value = '';
    }
  };

  const handleUploadFavicon = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadFeedback({ text: 'يرجى اختيار ملف صورة صالح للأيقونة المصغرة (PNG, ICO, SVG, WEBP)', type: 'error' });
      return;
    }

    setIsUploadingFavicon(true);
    setUploadFeedback({ text: 'جاري رفع الأيقونة المصغرة سحابياً...', type: 'success' });
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setLogoIconUrl(res.url);
        await dbService.updateSettingsAsync({ logo_icon_url: res.url });
        setUploadFeedback({ text: 'تم رفع الأيقونة المصغرة وتحديثها فوراً في المتصفح!', type: 'success' });
        setTimeout(() => setUploadFeedback(null), 3500);
      } else {
        setUploadFeedback({ text: res.message || 'فشل رفع الأيقونة المصغرة', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setUploadFeedback({ text: 'حدث خطأ غير متوقع أثناء رفع الأيقونة المصغرة', type: 'error' });
    } finally {
      setIsUploadingFavicon(false);
      if (faviconFileRef.current) faviconFileRef.current.value = '';
    }
  };

  const handleUploadHeroImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadFeedback({ text: 'يرجى اختيار ملف صورة صالح (PNG, JPG, WEBP, SVG)', type: 'error' });
      return;
    }

    setIsUploadingHeroImage(true);
    setUploadFeedback({ text: 'جاري رفع صورة الهيرو سحابياً إلى Supabase Storage...', type: 'success' });
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setHeroImageUrl(res.url);
        await dbService.updateSettingsAsync({ hero_image_url: res.url });
        setUploadFeedback({ text: 'تم رفع صورة الهيرو وتحديثها بنجاح!', type: 'success' });
        setTimeout(() => setUploadFeedback(null), 3500);
      } else {
        setUploadFeedback({ text: res.message || 'فشل رفع الصورة', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setUploadFeedback({ text: 'حدث خطأ غير متوقع أثناء الرفع', type: 'error' });
    } finally {
      setIsUploadingHeroImage(false);
      if (heroImageFileRef.current) heroImageFileRef.current.value = '';
    }
  };

  const handleUploadHeroBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadFeedback({ text: 'يرجى اختيار ملف صورة صالح (PNG, JPG, WEBP)', type: 'error' });
      return;
    }

    setIsUploadingHeroBg(true);
    setUploadFeedback({ text: 'جاري رفع خلفية الهيرو إلى التخزين السحابي...', type: 'success' });
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setHeroBgImageUrl(res.url);
        await dbService.updateSettingsAsync({ hero_bg_image_url: res.url });
        setUploadFeedback({ text: 'تم رفع خلفية الهيرو وتحديثها بنجاح!', type: 'success' });
        setTimeout(() => setUploadFeedback(null), 3500);
      } else {
        setUploadFeedback({ text: res.message || 'فشل رفع الخلفية', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setUploadFeedback({ text: 'حدث خطأ غير متوقع أثناء الرفع', type: 'error' });
    } finally {
      setIsUploadingHeroBg(false);
      if (heroBgFileRef.current) heroBgFileRef.current.value = '';
    }
  };

  const handleTestAndSaveSupabase = async () => {
    setTestingConnection(true);
    setTestResult(null);

    const res = await testSupabaseConnection(sbUrl, sbAnonKey);
    setTestResult(res);

    if (res.success || (sbUrl && sbAnonKey)) {
      saveSupabaseConfig({
        url: sbUrl.trim(),
        anonKey: sbAnonKey.trim(),
        isEnabled: true,
      });
      dbService.logAction('setting_update', 'setting', 'supabase', 'إعدادات ربط Supabase', {
        url: sbUrl,
        tested_success: res.success,
      });
    }

    setTestingConnection(false);
  };

  const [selectedSchemaVersion, setSelectedSchemaVersion] = useState<'p1' | 'p2'>('p2');

  // إدارة جداول SQL والـ RLS وقاعدة بيانات Supabase
  const [tables, setTables] = useState<SupabaseTableMeta[]>(() => getAllDatabaseTables());
  const [liveStats, setLiveStats] = useState<LiveDatabaseStats | null>(null);
  const [loadingLiveStats, setLoadingLiveStats] = useState(false);

  const loadLiveStats = async () => {
    setLoadingLiveStats(true);
    try {
      const stats = await fetchLiveDatabaseStats();
      setLiveStats(stats);
      if (stats.tables && stats.tables.length > 0) {
        setTables((prev) =>
          prev.map((t) => {
            const live = stats.tables.find((st) => st.name === t.name);
            return live ? { ...t, rowCount: live.rowCount } : t;
          })
        );
      }
    } catch (err) {
      console.warn('تنبيه تحديث الإحصائيات الحية لقاعدة البيانات:', err);
    } finally {
      setLoadingLiveStats(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'supabase') {
      loadLiveStats();
    }
  }, [activeTab]);

  const [tableSearch, setTableSearch] = useState('');
  const [tableCategoryFilter, setTableCategoryFilter] = useState<
    'all' | 'core' | 'operations' | 'community' | 'intelligence' | 'custom'
  >('all');
  const [executingScript, setExecutingScript] = useState(false);
  const [sqlResult, setSqlResult] = useState<SqlExecutionResult | null>(null);
  const [customSql, setCustomSql] = useState<string>(
    `-- إضافة جدول SQL جديد أو تنفيذ أوامر التأمين
CREATE TABLE custom_community_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  category VARCHAR(100) DEFAULT 'تنموي',
  target_beneficiaries INT DEFAULT 0,
  budget NUMERIC(12, 2) DEFAULT 0.00,
  status VARCHAR(50) DEFAULT 'draft',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- تفعيل سياسة الأمان RLS فوراً للجدول
ALTER TABLE custom_community_programs ENABLE ROW LEVEL SECURITY;`
  );

  const refreshTables = () => {
    setTables(getAllDatabaseTables());
  };

  const handleToggleRls = (tableName: string) => {
    toggleTableRlsStatus(tableName);
    refreshTables();
  };

  const handleEnableAllRls = () => {
    enableAllTablesRls();
    refreshTables();
    setSqlResult({
      success: true,
      message: 'تم تفعيل وتأكيد حماية Row Level Security (RLS) لجميع الجداول!',
      affectedTables: getAllDatabaseTables().map((t) => t.name),
      executionTimeMs: 18,
      timestamp: new Date().toISOString(),
      logs: ['[RLS Engine] تم تطبيق سياسات الحماية على جميع الجداول بنجاح.'],
    });
  };

  const handleRunScript = async (type: 'phase1' | 'phase2' | 'phase3' | 'rls_all' | 'custom') => {
    setExecutingScript(true);
    setSqlResult(null);
    try {
      const res = await executeDatabaseSqlScript(type, type === 'custom' ? customSql : undefined);
      setSqlResult(res);
      refreshTables();
      dbService.logAction('update', 'setting', 'database_sql', `تنفيذ سكريبت SQL: ${type}`, {
        affected_count: res.affectedTables.length,
        execution_time_ms: res.executionTimeMs,
      });
    } finally {
      setExecutingScript(false);
    }
  };

  const sqlFileInputRef = React.useRef<HTMLInputElement>(null);

  const handleExportSqlDump = () => {
    try {
      const dump = exportDatabaseAsSql();
      const a = document.createElement('a');
      a.href = dump.blobUrl;
      a.download = dump.filename;
      a.click();
      dbService.logAction('export', 'setting', 'database_sql', 'تصدير نسخة كاملة لقاعدة البيانات بصيغة SQL');
      setSqlResult({
        success: true,
        message: `تم تصدير وتنزيل ملف (${dump.filename}) بنجاح!`,
        affectedTables: tables.map((t) => t.name),
        executionTimeMs: 12,
        timestamp: new Date().toISOString(),
        logs: [`[Export SQL] تم تضمين ${tables.length} جدولاً والإعدادات المعتمدة في الملف.`],
      });
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        text: `فشل تصدير ملف SQL: ${err?.message || 'خطأ غير معروف'}`,
      });
    }
  };

  const handleUploadSqlDump = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const sqlContent = String(reader.result || '');
        setPendingRestoreSql({
          fileName: file.name,
          sqlContent,
        });
      } catch (err: any) {
        setSaveFeedback({
          type: 'error',
          text: `فشل قراءة ملف SQL: ${err?.message || 'ملف غير صالح'}`,
        });
      } finally {
        if (e.target) e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const confirmRestoreSqlDump = async () => {
    if (!pendingRestoreSql) return;
    setExecutingScript(true);
    try {
      const res = await restoreDatabaseFromSql(pendingRestoreSql.sqlContent);
      setSqlResult(res);
      refreshTables();
      dbService.logAction('import', 'setting', 'database_sql', `استرجاع ملف SQL: ${pendingRestoreSql.fileName}`);
      setPendingRestoreSql(null);
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        text: `فشل استرجاع ملف SQL: ${err?.message || 'ملف غير صالح'}`,
      });
    } finally {
      setExecutingScript(false);
    }
  };

  const handleApplySqlTemplate = (templateType: 'create_table' | 'alter_column' | 'enable_rls' | 'relief_table') => {
    if (templateType === 'create_table') {
      setCustomSql(`CREATE TABLE community_initiatives_custom (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_name VARCHAR(255) NOT NULL,
  beneficiary_sector VARCHAR(100) DEFAULT 'رعاية اجتماعية',
  target_amount NUMERIC(12, 2) DEFAULT 0.00,
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE community_initiatives_custom ENABLE ROW LEVEL SECURITY;`);
    } else if (templateType === 'alter_column') {
      setCustomSql(`-- إضافة حقول تدقيق مالي جديدة لجداول التبرعات
ALTER TABLE donations 
ADD COLUMN audit_reference_number VARCHAR(100),
ADD COLUMN audited_by_financial_officer VARCHAR(150),
ADD COLUMN audit_completed_at TIMESTAMPTZ;`);
    } else if (templateType === 'enable_rls') {
      setCustomSql(`-- تفعيل وتأمين سياسة RLS الصارمة
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE initiatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_read_confirmed_donations" 
ON donations FOR SELECT 
USING (status = 'confirmed');`);
    } else if (templateType === 'relief_table') {
      setCustomSql(`CREATE TABLE urgent_relief_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_code VARCHAR(50) UNIQUE NOT NULL,
  disaster_type VARCHAR(100) NOT NULL,
  target_cases_count INT DEFAULT 100,
  dispatched_aid_amount NUMERIC(12, 2) DEFAULT 0.00,
  supervisor_in_charge VARCHAR(150),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE urgent_relief_campaigns ENABLE ROW LEVEL SECURITY;`);
    }
  };

  const sqlSchemaPreviewP1 = `-- ==============================================================================
-- منصة الاجتماعية - الجداول الـ 17 المعتمدة في المرحلة الأولى
-- ==============================================================================
-- 1. organizations
-- 2. organization_settings
-- 3. user_profiles
-- 4. roles
-- 5. permissions
-- 6. role_permissions
-- 7. user_roles
-- 8. audit_logs
-- 9. site_settings
-- 10. media
-- 11. menus
-- 12. menu_items
-- 13. pages
-- 14. page_sections
-- 15. page_blocks
-- 16. page_versions
-- 17. categories
-- مجهزة بجميع القيود والفهارس وسياسات Row Level Security (RLS)`;

  const sqlSchemaPreviewP2 = `-- ==============================================================================
-- منصة الاجتماعية - الجداول التشغيلية المعتمدة للمرحلة الثانية
-- ==============================================================================
-- 1. المشاريع: projects, project_categories, project_updates, project_metrics, project_documents
-- 2. المبادرات: initiatives, initiative_updates, initiative_metrics, impact_reports
-- 3. الحملات: campaigns, campaign_updates
-- 4. التبرعات: donors, donations, donation_methods, donation_receipts, recurring_donations
-- 5. التطوع: volunteer_profiles, volunteer_opportunities, volunteer_applications, volunteer_hours, volunteer_points, volunteer_certificates
-- 6. الأسر المنتجة: productive_families, products, product_categories, orders, order_items
-- 7. الشركاء: partners, partnerships, partnership_documents
-- 8. الفعاليات: events, event_registrations, event_tasks, event_media
-- 9. المجتمع والقضايا: community_entities, social_cases, case_updates, case_documents, mediation_sessions, mediation_outcomes, referrals
-- 10. العمل الميداني: field_tasks, field_visits, field_forms, field_submissions
-- 11. الشكاوى والطلبات: service_requests, request_updates, complaints, complaint_updates
-- 12. الشفافية والتقارير: financial_reports, transparency_items, reports, report_templates
-- مفهرسة ومدعومة بسياسات RLS الكاملة`;

  const handleCopySql = () => {
    const file = selectedSchemaVersion === 'p2' ? '/supabase_phase2_schema.sql' : '/supabase_schema.sql';
    fetch(file)
      .then((r) => r.text())
      .then((txt) => {
        navigator.clipboard.writeText(txt);
        setCopiedSql(true);
        setTimeout(() => setCopiedSql(false), 2000);
      })
      .catch(() => {
        navigator.clipboard.writeText(selectedSchemaVersion === 'p2' ? sqlSchemaPreviewP2 : sqlSchemaPreviewP1);
        setCopiedSql(true);
        setTimeout(() => setCopiedSql(false), 2000);
      });
  };

  const sectionItems = [
    {
      id: 'showBreakingTicker',
      label: 'شريط الأخبار العاجلة (Breaking Ticker)',
      desc: 'شريط العاجل العلوي أعلى المنصة تحت الترويسة مباشرة',
      val: showBreakingTicker,
      set: setShowBreakingTicker,
    },
    {
      id: 'showAdsBanner',
      label: 'شريط الإعلانات والفرص العلوية',
      desc: 'شريط الترويج التفاعلي للمشاريع والفرص والحملات الإغاثية أعلى الصفحة',
      val: showAdsBanner,
      set: setShowAdsBanner,
    },
    {
      id: 'showHeroSection',
      label: 'قسم الهيرو والواجهة الرئيسية',
      desc: 'القسم الترحيبي، الشعار، العناوين الرسمية وأزرار الإجراء والتوجيه السريع',
      val: showHeroSection,
      set: setShowHeroSection,
    },
    {
      id: 'showCampaignsBar',
      label: 'شريط أخبار الاجتماعية والحملات',
      desc: 'الشريط المتحرك للأخبار والتنبيهات وحملات التبرع المباشرة',
      val: showCampaignsBar,
      set: setShowCampaignsBar,
    },
    {
      id: 'showFeaturedNewsSection',
      label: 'بطاقة الخبر الرئيسية (السلايدر)',
      desc: 'العرض الرئيسي المتحرك للأخبار والمواد الإعلامية المميزة أسفل الشريط',
      val: showFeaturedNewsSection,
      set: setShowFeaturedNewsSection,
    },
    {
      id: 'showNewsEventsSection',
      label: 'قسم الأخبار والفعاليات',
      desc: 'أحدث الأخبار والبيانات والتغطيات والفعاليات القادمة قبل المشاريع',
      val: showNewsEventsSection,
      set: setShowNewsEventsSection,
    },
    {
      id: 'showShowcaseSection',
      label: 'قسم استعراض المشاريع والمبادرات',
      desc: 'استعراض البرامج والمشاريع والمبادرات المجتمعية ببطاقات تفاعلية',
      val: showShowcaseSection,
      set: setShowShowcaseSection,
    },
    {
      id: 'showBetweenAdsBanner',
      label: 'الفاصل الإعلاني بين الأقسام',
      desc: 'مساحة الإعلانات والفرص الترويجية الوسطية بين المشاريع والمنبر الإعلامي',
      val: showBetweenAdsBanner,
      set: setShowBetweenAdsBanner,
    },
    {
      id: 'showMediaPodcastSection',
      label: 'قسم منبر الاجتماعية (الإعلام والتوعية)',
      desc: 'مقالات الرأي، الريلز، الفيديو، الإنفوجرافيك وبودكاست المنصة',
      val: showMediaPodcastSection,
      set: setShowMediaPodcastSection,
    },
    {
      id: 'showSocialPhotosSection',
      label: 'قسم صور الاجتماعية',
      desc: 'معرض الصور الميدانية والتوثيقية (Bento Photography Gallery)',
      val: showSocialPhotosSection,
      set: setShowSocialPhotosSection,
    },
    {
      id: 'showProductiveFamiliesSection',
      label: 'قسم سوق الاجتماعية والأسر المنتجة',
      desc: 'معرض منتجات الأسر التنموية وفرص التمكين الاقتصادي والإنتاج',
      val: showProductiveFamiliesSection,
      set: setShowProductiveFamiliesSection,
    },
    {
      id: 'showMetricsSection',
      label: 'عدادات الأثر الرقمية',
      desc: 'إحصائيات المبالغ المحققة، أعداد المستفيدين، وساعات التطوع الموثقة',
      val: showMetricsSection,
      set: setShowMetricsSection,
    },
    {
      id: 'showVolunteeringSection',
      label: 'قسم الفرص التطوعية',
      desc: 'بطاقات استعراض الفرص التطوعية والانضمام الميداني المباشر',
      val: showVolunteeringSection,
      set: setShowVolunteeringSection,
    },
    {
      id: 'showEventsSection',
      label: 'قسم فعاليات وأنشطة قادمة',
      desc: 'جدول الفعاليات والورش الميدانية والأنشطة المجتمعية المرتقبة',
      val: showEventsSection,
      set: setShowEventsSection,
    },
    {
      id: 'showImpactSummary',
      label: 'قسم قصص وملخصات الأثر',
      desc: 'استعراض قصص النجاح والتحول الإيجابي في حياة المستفيدين والمجتمع',
      val: showImpactSummary,
      set: setShowImpactSummary,
    },
    {
      id: 'showPartnersSection',
      label: 'قسم الشركاء ورعاة الخير',
      desc: 'شبكة الشركاء المؤسسيين والجهات الداعمة وبطاقة دعوة الشراكة',
      val: showPartnersSection,
      set: setShowPartnersSection,
    },
    {
      id: 'showCtaSection',
      label: 'قسم دعوة للمشاركة والانضمام',
      desc: 'الشريط الختامي للدعوة إلى الانضمام والمشاركة في مسيرة البناء',
      val: showCtaSection,
      set: setShowCtaSection,
    },
    {
      id: 'showAchievementsSection',
      label: 'قسم إنجازاتنا والمخرجات المعتمدة',
      desc: 'سجل المخرجات المعتمدة والتقارير الدورية لنتائج العمل المؤسسي',
      val: showAchievementsSection,
      set: setShowAchievementsSection,
    },
    {
      id: 'showFooter',
      label: 'تذييل الصفحة (Footer)',
      desc: 'الروابط السريعة، حقوق الملكية، وبيانات الاتصال والتوثيق أسفل الموقع',
      val: showFooter,
      set: setShowFooter,
    },
    {
      id: 'showFooterLiveCounter',
      label: 'عداد الزوار والنشاط الحي بالتذييل',
      desc: 'عنصر عرض إجمالي الزيارات والمتصلين الآن داخل تذييل الصفحة',
      val: showFooterLiveCounter,
      set: setShowFooterLiveCounter,
    },
  ];

  const mediaSubSectionControls = MEDIA_SUB_SECTION_TOGGLES.map((item) => {
    const map: Record<
      typeof item.key,
      { val: boolean; set: React.Dispatch<React.SetStateAction<boolean>> }
    > = {
      show_media_sub_articles: { val: showMediaSubArticles, set: setShowMediaSubArticles },
      show_media_sub_reels: { val: showMediaSubReels, set: setShowMediaSubReels },
      show_media_sub_videos: { val: showMediaSubVideos, set: setShowMediaSubVideos },
      show_media_sub_infographics: { val: showMediaSubInfographics, set: setShowMediaSubInfographics },
      show_media_sub_podcast: { val: showMediaSubPodcast, set: setShowMediaSubPodcast },
    };
    return {
      ...item,
      ...map[item.key],
    };
  });

  const sectionToggleStatusBySettingKey: Record<string, boolean> = {
    show_campaigns_bar: showCampaignsBar,
    show_featured_news_section: showFeaturedNewsSection,
    show_news_events_section: showNewsEventsSection,
    show_showcase_section: showShowcaseSection,
    show_between_ads_banner: showBetweenAdsBanner,
    show_media_podcast_section: showMediaPodcastSection,
    show_social_photos_section: showSocialPhotosSection,
    show_productive_families_section: showProductiveFamiliesSection,
    show_metrics_section: showMetricsSection,
    show_volunteering_section: showVolunteeringSection,
    show_events_section: showEventsSection,
    show_impact_summary: showImpactSummary,
    show_partners_section: showPartnersSection,
    show_cta_section: showCtaSection,
    show_achievements_section: showAchievementsSection,
  };

  const activeSectionsCount = sectionItems.filter((s) => s.val).length;

  const tabs = [
    { id: 'identity', label: 'الهوية والشعار', icon: Sparkles },
    { id: 'appearance', label: 'الألوان والخطوط', icon: Palette },
    { id: 'content_control', label: 'العناوين والنصوص والصور', icon: Type },
    { id: 'sections', label: 'التحكم بالأقسام', icon: Eye },
    { id: 'supabase', label: 'ربط Supabase والـ SQL', icon: Database },
    { id: 'seo', label: 'محركات البحث (SEO)', icon: Globe },
  ] as const;

  return (
    <div className="space-y-5 max-w-full">
      {/* Executive Header & Horizontal Scrollable Tab Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0956e8] to-[#06328a] text-amber-300 flex items-center justify-center shrink-0 shadow-xs">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                إعدادات المنصة وقاعدة البيانات
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>مزامنة فورية مفعّلة</span>
            </span>
          </div>
        </div>

        {/* Clean Single-Row Horizontal Scrollable Tab Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-slate-100/90 border border-slate-200/80 rounded-xl">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Save & Feedback Banner */}
      {saveFeedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2.5 shadow-2xs ${
            saveFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : saveFeedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {saveFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle
              className={`w-4 h-4 shrink-0 ${
                saveFeedback.type === 'warning' ? 'text-amber-600' : 'text-rose-600'
              }`}
            />
          )}
          <span>{saveFeedback.text}</span>
        </div>
      )}

      {uploadFeedback && activeTab !== 'content_control' && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
            uploadFeedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {uploadFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{uploadFeedback.text}</span>
        </div>
      )}

      {/* 1. تبويب الهوية والشعار */}
      {activeTab === 'identity' && (
        <form onSubmit={handleSaveGeneral} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Right Column: Core Identity & Brand Name Colors */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">اسم المنصة الرسمي *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              {/* بطاقة تحكم ألوان وخط اسم المنصة "الاجتماعية" في الترويسة والتذييل */}
              <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/50 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>تحكم ألوان وخط اسم المنصة ({name || 'الاجتماعية'})</span>
                  </span>
                  <span className="text-[10px] text-blue-700 font-bold bg-blue-100 px-2 py-0.5 rounded-md shrink-0">
                    تطبيق فوري
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Header Brand Color */}
                  <div className="p-3 rounded-xl bg-white border border-blue-100 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-700">
                      لون اسم المنصة (في الرأس والترويسة)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={sanitizeHexForPicker(siteNameColor, '#0f172a')}
                        onChange={(e) => setSiteNameColor(e.target.value)}
                        className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                        title="اختر لون اسم الموقع في الترويسة"
                      />
                      <input
                        type="text"
                        value={siteNameColor}
                        placeholder="#0f172a"
                        onChange={(e) => setSiteNameColor(e.target.value)}
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 font-mono text-center bg-slate-50"
                        dir="ltr"
                      />
                      {siteNameColor !== '#0f172a' && (
                        <button
                          type="button"
                          onClick={() => setSiteNameColor('#0f172a')}
                          className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 border border-slate-200 rounded-lg shrink-0"
                          title="استعادة اللون الافتراضي"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Footer Brand Color */}
                  <div className="p-3 rounded-xl bg-white border border-blue-100 space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        لون اسم المنصة في التذييل (Footer)
                      </label>
                      <button
                        type="button"
                        onClick={() => setFooterNameColor(siteNameColor)}
                        className="text-[10px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-0.5 cursor-pointer"
                        title="توحيد اللون مع لون الترويسة"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>توحيد</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={sanitizeHexForPicker(footerNameColor, '#ffffff')}
                        onChange={(e) => setFooterNameColor(e.target.value)}
                        className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                        title="اختر لون اسم المنصة في التذييل"
                      />
                      <input
                        type="text"
                        value={footerNameColor}
                        placeholder="#ffffff"
                        onChange={(e) => setFooterNameColor(e.target.value)}
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 font-mono text-center bg-slate-50"
                        dir="ltr"
                      />
                      {footerNameColor !== '#ffffff' && (
                        <button
                          type="button"
                          onClick={() => setFooterNameColor('#ffffff')}
                          className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 border border-slate-200 rounded-lg shrink-0"
                          title="استعادة الأبيض الافتراضي"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">نوع خط اسم المنصة</label>
                  <select
                    value={siteNameFont || 'Cairo'}
                    onChange={(e) => setSiteNameFont(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value || 'default'} value={f.value || 'Cairo'}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* معاينة مزدوجة: الترويسة (فاتح) والتذييل (داكن) */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-white border border-blue-200/80 flex flex-col items-center justify-center gap-1 shadow-2xs">
                    <span className="text-[10px] text-slate-400 font-semibold">في الترويسة (Header)</span>
                    <span
                      className="text-base font-black tracking-tight"
                      style={{
                        color: siteNameColor || '#0f172a',
                        fontFamily: siteNameFont ? `'${siteNameFont}', system-ui, sans-serif` : undefined,
                      }}
                    >
                      {name || 'الاجتماعية'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#06328a] border border-blue-400/30 flex flex-col items-center justify-center gap-1 shadow-2xs">
                    <span className="text-[10px] text-blue-200 font-semibold">في التذييل (Footer)</span>
                    <span
                      className="text-base font-black tracking-tight"
                      style={{
                        color: footerNameColor || '#ffffff',
                        fontFamily: siteNameFont ? `'${siteNameFont}', system-ui, sans-serif` : undefined,
                      }}
                    >
                      {name || 'الاجتماعية'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  العبارة الرسمية للمنصة (Motto / Slogan) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={motto}
                  onChange={(e) => setMotto(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-semibold text-amber-700 resize-none"
                />
              </div>
            </div>

            {/* Left Column: Logos & Official Contact */}
            <div className="space-y-4">
              {/* قسم الشعار الرسمي مع إمكانية الرفع المباشر من الهاتف */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">شعار المنصة الرسمي (Logo)</label>
                  <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1">
                    <Smartphone className="w-3 h-3" />
                    <span>يدعم الرفع المباشر من الهاتف</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-xl bg-blue-700 p-1 flex items-center justify-center shrink-0 border border-blue-600 shadow-xs overflow-hidden">
                      <img
                        src={resolvePlatformLogo(logoUrl)}
                        alt="معاينة الشعار"
                        className="w-full h-full object-contain rounded-lg"
                        onError={(e) => { (e.target as HTMLImageElement).src = DEFAULT_PLATFORM_LOGO; }}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        ref={logoFileRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadLogo}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => logoFileRef.current?.click()}
                          disabled={isUploadingLogo}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-xl shadow-xs transition cursor-pointer"
                        >
                          {isUploadingLogo ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>جاري رفع الشعار سحابياً...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5 text-amber-300" />
                              <span>رفع صورة الشعار من الهاتف</span>
                            </>
                          )}
                        </button>

                        {resolvePlatformLogo(logoUrl) !== DEFAULT_PLATFORM_LOGO && (
                          <button
                            type="button"
                            onClick={() => {
                              setLogoUrl(DEFAULT_PLATFORM_LOGO);
                              setLogoIconUrl(DEFAULT_PLATFORM_LOGO);
                              dbService.updateSettings({
                                logo_url: DEFAULT_PLATFORM_LOGO,
                                logo_icon_url: DEFAULT_PLATFORM_LOGO,
                              });
                            }}
                            className="px-2.5 py-2 text-[11px] font-bold text-slate-600 hover:text-rose-600 bg-white border border-slate-200 rounded-xl transition cursor-pointer"
                          >
                            استعادة الافتراضي
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 leading-relaxed">
                        اضغط لرفع الشعار مباشرة من استوديو الهاتف (PNG, SVG, JPG, WEBP) مع التحديث الفوري في الترويسة والتذييل.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">رابط الشعار المعتمد (Logo URL)</label>
                    <input
                      type="text"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-mono bg-white"
                      dir="ltr"
                      placeholder={DEFAULT_PLATFORM_LOGO}
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">شعار الأيقونة المصغرة (Favicon)</label>
                  <button
                    type="button"
                    onClick={() => faviconFileRef.current?.click()}
                    disabled={isUploadingFavicon}
                    className="text-[11px] text-blue-700 hover:text-blue-900 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {isUploadingFavicon ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>{isUploadingFavicon ? 'جاري الرفع...' : 'رفع أيقونة'}</span>
                  </button>
                </div>
                <input
                  ref={faviconFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadFavicon}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-lg bg-blue-700 p-0.5 flex items-center justify-center shrink-0 border border-slate-300 overflow-hidden">
                    <img
                      src={resolvePlatformLogo(logoIconUrl, resolvePlatformLogo(logoUrl))}
                      alt="Favicon"
                      className="w-full h-full object-contain rounded"
                      onError={(e) => { (e.target as HTMLImageElement).src = DEFAULT_PLATFORM_LOGO; }}
                    />
                  </div>
                  <input
                    type="text"
                    value={logoIconUrl}
                    onChange={(e) => setLogoIconUrl(e.target.value)}
                    className="flex-1 min-w-0 px-3.5 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                    placeholder={DEFAULT_PLATFORM_LOGO}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني المعتمد *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف الرسمي</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">العنوان والمقر الإداري</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              * يتم حفظ البيانات سحابياً ومحلياً مع تطبيق التعديلات فوراً في الرأس والتذييل.
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-xl shadow-xs transition cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'جاري الحفظ...' : 'حفظ إعدادات الهوية والشعار'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 2. تبويب الألوان والخطوط (Appearance & Typography) */}
      {activeTab === 'appearance' && (
        <form onSubmit={handleSaveGeneral} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-black text-slate-900">الألوان والسمة البصرية للمنصة</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تخصيص الألوان الأساسية، لون اسم المنصة في الترويسة والتذييل، خلفية الموقع، وشريط الرأس بتطبيق فوري.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSiteNameColor('#0f172a');
                setFooterNameColor('#ffffff');
                setPrimaryColor(LOGO_BRAND_COLORS.PRIMARY_BLUE);
                setAccentColor(LOGO_BRAND_COLORS.GOLD);
                setBgColor('#f8fafc');
                setHeaderBgColor('#ffffff');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 border border-slate-200 rounded-xl transition cursor-pointer self-start sm:self-center"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الألوان الرسمية</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                label: 'لون اسم الموقع في الترويسة (Header Name)',
                value: siteNameColor,
                setter: setSiteNameColor,
                fallback: '#0f172a',
              },
              {
                label: 'لون اسم المنصة في التذييل (Footer Name)',
                value: footerNameColor,
                setter: setFooterNameColor,
                fallback: '#ffffff',
              },
              {
                label: 'اللون الأساسي للمنصة (Primary Color)',
                value: primaryColor,
                setter: setPrimaryColor,
                fallback: LOGO_BRAND_COLORS.PRIMARY_BLUE,
              },
              {
                label: 'اللون الثانوي والتمييز (Accent Color)',
                value: accentColor,
                setter: setAccentColor,
                fallback: '#c59b27',
              },
              {
                label: 'لون خلفية الموقع (Page Background)',
                value: bgColor,
                setter: setBgColor,
                fallback: '#f8fafc',
              },
              {
                label: 'لون شريط الرأس (Header Background)',
                value: headerBgColor,
                setter: setHeaderBgColor,
                fallback: '#ffffff',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/70 space-y-2.5 hover:border-blue-300/70 transition"
              >
                <label className="block text-xs font-bold text-slate-800">{item.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={sanitizeHexForPicker(item.value, item.fallback)}
                    onChange={(e) => item.setter(e.target.value)}
                    className="w-10 h-10 rounded-xl cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                  />
                  <input
                    type="text"
                    value={item.value}
                    placeholder={item.fallback}
                    onChange={(e) => item.setter(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono font-bold text-center bg-white text-slate-800"
                    dir="ltr"
                  />
                </div>
                <div
                  className="h-2 rounded-full border border-slate-200/80 shadow-inner"
                  style={{ backgroundColor: sanitizeHexForPicker(item.value, item.fallback) }}
                />
              </div>
            ))}
          </div>

          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900">الخطوط وأحجام النصوص (Typography & Scale)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                اختيار نوع الخط المعتمد للمنصة ولاسم الموقع ومقياس حجم النصوص في جميع الواجهات.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <label className="block text-xs font-bold text-slate-800">نوع خط اسم الموقع (Brand Font)</label>
                <select
                  value={siteNameFont || 'Cairo'}
                  onChange={(e) => setSiteNameFont(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.value || 'default'} value={f.value || 'Cairo'}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
                  <span
                    className="text-sm font-black"
                    style={{
                      fontFamily: siteNameFont ? `'${siteNameFont}', system-ui, sans-serif` : undefined,
                      color: siteNameColor || '#0f172a',
                    }}
                  >
                    {name || 'الاجتماعية'}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-lg bg-[#06328a] text-sm font-black"
                    style={{
                      fontFamily: siteNameFont ? `'${siteNameFont}', system-ui, sans-serif` : undefined,
                      color: footerNameColor || '#ffffff',
                    }}
                  >
                    {name || 'الاجتماعية'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <label className="block text-xs font-bold text-slate-800">الخط العام للمنصة (Global Font)</label>
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
                >
                  <option value="Cairo">خط القاهرة (Cairo) - موصى به ورسمي</option>
                  <option value="Tajawal">خط تجوال (Tajawal) - هندسي معاصر</option>
                  <option value="Aref Ruqaa">خط رقعة/ديواني (Aref Ruqaa) - كلاسيكي وفني</option>
                  <option value="Changa">خط كوفي حاد (Changa) - هندسي وقوي</option>
                  <option value="Almarai">المراعي (Almarai) - أنيق ومريح للقراءة</option>
                  <option value="IBM Plex Sans Arabic">IBM Plex Sans Arabic - تقني ومحكم</option>
                  <option value="Readex Pro">Readex Pro - عصري وشاب</option>
                </select>
                <div className="p-3 rounded-xl bg-white border border-slate-200 text-center">
                  <p className="text-xs font-bold text-slate-800" style={{ fontFamily }}>
                    معاينة الخط: منصة الاجتماعية للعمل المؤسسي
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <label className="block text-xs font-bold text-slate-800">مقياس حجم النصوص (Font Scale)</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setFontScale('compact')}
                    className={`py-2.5 px-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                      fontScale === 'compact'
                        ? 'bg-blue-700 border-blue-700 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    مدمج
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontScale('normal')}
                    className={`py-2.5 px-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                      fontScale === 'normal'
                        ? 'bg-blue-700 border-blue-700 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    قياسي
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontScale('large')}
                    className={`py-2.5 px-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                      fontScale === 'large'
                        ? 'bg-blue-700 border-blue-700 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    كبير مريح
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 text-center">
                  المقياس النشط:{' '}
                  <strong className="text-slate-800">
                    {fontScale === 'compact' ? 'مدمج (14.5px)' : fontScale === 'large' ? 'كبير ومريح (18px)' : 'قياسي متوازن (16px)'}
                  </strong>
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-xl shadow-xs transition cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'جاري الحفظ...' : 'حفظ إعدادات المظهر والخطوط'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 3. تبويب العناوين والنصوص والصور (Titles, Texts & Imagery) */}
      {activeTab === 'content_control' && (
        <form onSubmit={handleSaveGeneral} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-6">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900">العناوين الرئيسية والنصوص وصور الواجهة</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تخصيص كامل للخطوط، الأحجام، الألوان، ورفع صور وخلفية الهيرو مباشرة من الجهاز أو الهاتف وحفظها سحابياً.
                </p>
              </div>
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 inline-flex items-center gap-1 self-start sm:self-center">
                <Sparkles className="w-3.5 h-3.5" />
                <span>تخصيص متقدم للخطوط والألوان</span>
              </span>
            </div>

            {uploadFeedback && (
              <div
                className={`mt-4 p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  uploadFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {uploadFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{uploadFeedback.text}</span>
              </div>
            )}
          </div>

          <input
            type="file"
            ref={heroImageFileRef}
            onChange={handleUploadHeroImage}
            accept="image/*"
            className="hidden"
          />
          <input
            type="file"
            ref={heroBgFileRef}
            onChange={handleUploadHeroBg}
            accept="image/*"
            className="hidden"
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* العمود الأيمن: العناوين والنصوص وتخصيصاتها */}
            <div className="space-y-4">
              {/* 1. العنوان الرئيسي لقسم الهيرو (Hero Main Title) */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    <span>العنوان الرئيسي لقسم الهيرو (Hero Main Title)</span>
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">Hero Title</span>
                </div>

                <input
                  type="text"
                  value={heroTitle}
                  onChange={(e) => setHeroTitle(e.target.value)}
                  placeholder="اسم المنصة أو العنوان الرئيسي..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                />

                <div className="pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">نوع الخط</label>
                    <select
                      value={heroTitleFont}
                      onChange={(e) => setHeroTitleFont(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">حجم الخط</label>
                    <select
                      value={heroTitleSize}
                      onChange={(e) => setHeroTitleSize(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {TITLE_SIZE_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">لون الخط</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={sanitizeHexForPicker(heroTitleColor, '#ffffff')}
                        onChange={(e) => setHeroTitleColor(e.target.value)}
                        className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                        title="اختر لون العنوان الرئيسي"
                      />
                      <input
                        type="text"
                        value={heroTitleColor}
                        onChange={(e) => setHeroTitleColor(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-slate-300 font-mono text-center bg-white"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. العنوان الفرعي / الشعار (Hero Subtitle / Slogan) */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span>العنوان الفرعي / الشعار (Hero Subtitle)</span>
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">Hero Subtitle</span>
                </div>

                <input
                  type="text"
                  value={heroSubtitle}
                  onChange={(e) => setHeroSubtitle(e.target.value)}
                  placeholder="الشعار أو الرؤية..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-semibold text-amber-800 bg-white"
                />

                <div className="pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">نوع الخط</label>
                    <select
                      value={heroSubtitleFont}
                      onChange={(e) => setHeroSubtitleFont(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">حجم الخط</label>
                    <select
                      value={heroSubtitleSize}
                      onChange={(e) => setHeroSubtitleSize(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {SUBTITLE_SIZE_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">لون الخط</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={sanitizeHexForPicker(heroSubtitleColor, '#fcd34d')}
                        onChange={(e) => setHeroSubtitleColor(e.target.value)}
                        className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                        title="اختر لون العنوان الفرعي"
                      />
                      <input
                        type="text"
                        value={heroSubtitleColor}
                        onChange={(e) => setHeroSubtitleColor(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-slate-300 font-mono text-center bg-white"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. النص الوصفي للواجهة (Hero Description) */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${showHeroDescription ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    <span>النص الوصفي للواجهة (Hero Description)</span>
                  </label>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showHeroDescription}
                    onClick={() => setShowHeroDescription((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                      showHeroDescription
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                    }`}
                    title={showHeroDescription ? 'انقر لإخفاء النص الوصفي من الواجهة الرئيسية' : 'انقر لإظهار النص الوصفي في الواجهة الرئيسية'}
                  >
                    {showHeroDescription ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>إظهار (مفعّل)</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                        <span>إخفاء (مخفي)</span>
                      </>
                    )}
                  </button>
                </div>

                {!showHeroDescription && (
                  <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                    النص الوصفي مخفي حالياً عن الواجهة الرئيسية والمعاينة الحية، ويظل نصّه وتنسيقه محفوظين دون فقدان.
                  </p>
                )}

                <textarea
                  rows={3}
                  value={heroDescription}
                  onChange={(e) => setHeroDescription(e.target.value)}
                  placeholder="نص تعريفي بمشروع المنصة ورسالتها..."
                  className={`w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 leading-relaxed resize-none bg-white transition-opacity ${
                    showHeroDescription ? '' : 'opacity-70'
                  }`}
                />

                <div className="pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">نوع الخط</label>
                    <select
                      value={heroDescriptionFont}
                      onChange={(e) => setHeroDescriptionFont(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">حجم الخط</label>
                    <select
                      value={heroDescriptionSize}
                      onChange={(e) => setHeroDescriptionSize(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {DESCRIPTION_SIZE_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">لون الخط</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={sanitizeHexForPicker(heroDescriptionColor, '#e2e8f0')}
                        onChange={(e) => setHeroDescriptionColor(e.target.value)}
                        className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                        title="اختر لون النص الوصفي"
                      />
                      <input
                        type="text"
                        value={heroDescriptionColor}
                        onChange={(e) => setHeroDescriptionColor(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-slate-300 font-mono text-center bg-white"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* أزرار الإجراء (CTA 1 & CTA 2) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نص زر الإجراء الأول (CTA 1)</label>
                  <input
                    type="text"
                    value={heroCtaPrimary}
                    onChange={(e) => setHeroCtaPrimary(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold text-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نص زر الإجراء الثاني (CTA 2)</label>
                  <input
                    type="text"
                    value={heroCtaSecondary}
                    onChange={(e) => setHeroCtaSecondary(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>
            </div>

            {/* العمود الأيسر: رفع الصور وإدارتها والمعاينة الحية */}
            <div className="space-y-4">
              {/* 1. صورة الهيرو (Hero Image URL & Mobile Upload) */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-blue-600" />
                    <span>صورة الهيرو / الشعار (Hero Image)</span>
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">Hero Image</span>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={heroImageUrl}
                      onChange={(e) => setHeroImageUrl(e.target.value)}
                      placeholder="/logo-alijtimaiah.png أو رابط الصورة"
                      className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono bg-white"
                      dir="ltr"
                    />

                    <button
                      type="button"
                      onClick={() => heroImageFileRef.current?.click()}
                      disabled={isUploadingHeroImage}
                      className="px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition flex items-center justify-center gap-1.5 shrink-0 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingHeroImage ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري الرفع...</span>
                        </>
                      ) : (
                        <>
                          <Smartphone className="w-3.5 h-3.5 text-amber-300" />
                          <span>رفع من الجهاز</span>
                        </>
                      )}
                    </button>
                  </div>

                  {heroImageUrl && (
                    <div className="flex items-center gap-3 p-2 bg-white rounded-xl border border-slate-200">
                      <div className="w-12 h-12 rounded-lg bg-slate-100 p-1 flex items-center justify-center shrink-0 border border-slate-200 overflow-hidden">
                        <img src={heroImageUrl} alt="Hero" className="w-full h-full object-contain" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-[11px] text-slate-600 font-mono truncate block" dir="ltr">
                          {heroImageUrl}
                        </span>
                        <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">
                          ✓ الصورة محددة ومعتمدة
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 2. خلفية الهيرو (Hero Background Image & Mobile Upload) */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-purple-600" />
                    <span>خلفية الهيرو (Hero Background Image)</span>
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">اختياري</span>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={heroBgImageUrl}
                      onChange={(e) => setHeroBgImageUrl(e.target.value)}
                      placeholder="https://... أو مسار الصورة"
                      className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono bg-white"
                      dir="ltr"
                    />

                    <button
                      type="button"
                      onClick={() => heroBgFileRef.current?.click()}
                      disabled={isUploadingHeroBg}
                      className="px-3.5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition flex items-center justify-center gap-1.5 shrink-0 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingHeroBg ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري الرفع...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5 text-amber-300" />
                          <span>رفع خلفية</span>
                        </>
                      )}
                    </button>
                  </div>

                  {heroBgImageUrl && (
                    <div className="flex items-center justify-between p-2 bg-white rounded-xl border border-slate-200 gap-2">
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <div className="w-14 h-9 rounded-md bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                          <img src={heroBgImageUrl} alt="Background" className="w-full h-full object-cover" />
                        </div>
                        <span className="text-[11px] text-slate-600 font-mono truncate block" dir="ltr">
                          {heroBgImageUrl}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setHeroBgImageUrl('')}
                        className="text-[11px] text-rose-600 hover:text-rose-700 font-bold px-2 py-1 rounded-md hover:bg-rose-50 shrink-0"
                      >
                        إزالة
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. معاينة حية فورية لتنسيق واجهة الهيرو (Live Typography Preview) */}
              <div
                className="p-4 rounded-2xl border border-blue-200 bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] text-white space-y-3 shadow-md relative overflow-hidden"
                style={
                  heroBgImageUrl
                    ? {
                        backgroundImage: `linear-gradient(rgba(9, 86, 232, 0.72), rgba(6, 50, 138, 0.90)), url('${heroBgImageUrl}')`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>معاينة حية لتنسيق واجهة الهيرو</span>
                  </span>
                  <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded-md text-slate-200 font-mono">
                    Live Preview
                  </span>
                </div>

                {(() => {
                  const previewTexts = resolveHeroTexts({
                    hero_title: heroTitle,
                    hero_subtitle: heroSubtitle,
                    hero_description: heroDescription,
                    show_hero_description: showHeroDescription,
                  });
                  return (
                    <div className="text-center py-4 px-2 space-y-2">
                      {previewTexts.showTitle && (
                        <h2
                          className="font-black drop-shadow-md select-none transition-all"
                          style={{
                            fontFamily: heroTitleFont ? `'${heroTitleFont}', system-ui, sans-serif` : undefined,
                            fontSize:
                              heroTitleSize && heroTitleSize !== 'default'
                                ? heroTitleSize
                                : 'clamp(1.75rem, 4vw, 2.75rem)',
                            color: heroTitleColor || '#ffffff',
                          }}
                        >
                          {previewTexts.title}
                        </h2>
                      )}

                      {previewTexts.showSubtitle && (
                        <p
                          className="font-bold leading-relaxed max-w-md mx-auto transition-all"
                          style={{
                            fontFamily: heroSubtitleFont ? `'${heroSubtitleFont}', system-ui, sans-serif` : undefined,
                            fontSize:
                              heroSubtitleSize && heroSubtitleSize !== 'default'
                                ? heroSubtitleSize
                                : 'clamp(0.95rem, 2vw, 1.25rem)',
                            color: heroSubtitleColor || '#fcd34d',
                          }}
                        >
                          {previewTexts.subtitle}
                        </p>
                      )}

                      {previewTexts.showDescription && (
                        <p
                          className="leading-relaxed max-w-sm mx-auto opacity-95 transition-all text-xs"
                          style={{
                            fontFamily: heroDescriptionFont ? `'${heroDescriptionFont}', system-ui, sans-serif` : undefined,
                            fontSize:
                              heroDescriptionSize && heroDescriptionSize !== 'default'
                                ? heroDescriptionSize
                                : 'clamp(0.75rem, 1.5vw, 0.875rem)',
                            color: heroDescriptionColor || '#e2e8f0',
                          }}
                        >
                          {previewTexts.description}
                        </p>
                      )}

                      {!previewTexts.hasAnyText && (
                        <p className="text-[11px] text-blue-100/80 font-medium py-2">
                          جميع نصوص الهيرو فارغة حالياً — لن تظهر أي نصوص فوق أزرار الإجراء في الواجهة الرئيسية.
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* النص التعريفي في التذييل */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${showFooterText ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    <span>النص التعريفي في تذييل الصفحة (Footer Text)</span>
                  </label>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showFooterText}
                    onClick={() => setShowFooterText((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                      showFooterText
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                    }`}
                    title={showFooterText ? 'انقر لإخفاء النص التعريفي من تذييل الصفحة' : 'انقر لإظهار النص التعريفي في تذييل الصفحة'}
                  >
                    {showFooterText ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>إظهار (مفعّل)</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                        <span>إخفاء (مخفي)</span>
                      </>
                    )}
                  </button>
                </div>

                {!showFooterText && (
                  <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                    النص التعريفي للتذييل مخفي حالياً عن زوار الموقع، ويظل نصّه محفوظاً دون فقدان.
                  </p>
                )}

                <textarea
                  rows={2}
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  className={`w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 leading-relaxed resize-none bg-white transition-opacity ${
                    showFooterText ? '' : 'opacity-70'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* التحكم الشامل بعناوين الأقسام الرئيسية في الصفحة الرئيسية */}
          {(() => {
            const selectedMeta =
              HOME_SECTIONS_META.find((m) => m.key === selectedSectionTitleKey) ||
              HOME_SECTIONS_META[0];
            const currentSectionCfg = sectionTitlesStyle[selectedMeta.key] || {};
            const previewResolved = resolveHomeSectionTitle(
              { section_titles_style: sectionTitlesStyle, name },
              selectedMeta.key,
              selectedMeta.defaultTitle
            );

            const updateGlobalStyle = (
              patch: Partial<Pick<HomeSectionTitlesConfig, 'global_font' | 'global_size' | 'global_color'>>
            ) => {
              setSectionTitlesStyle((prev) => ({
                ...prev,
                ...patch,
              }));
            };

            const updateSelectedSectionStyle = (
              patch: Partial<NonNullable<HomeSectionTitlesConfig[HomeSectionTitleKey]>>
            ) => {
              setSectionTitlesStyle((prev) => ({
                ...prev,
                [selectedMeta.key]: {
                  ...(prev[selectedMeta.key] || {}),
                  ...patch,
                },
              }));
            };

            const resetSelectedSection = () => {
              setSectionTitlesStyle((prev) => {
                const next = { ...prev };
                delete next[selectedMeta.key];
                return next;
              });
            };

            return (
              <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-slate-50 to-blue-50/40 p-4 sm:p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-blue-100">
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-2">
                      <Type className="w-4 h-4 text-blue-700" />
                      <span>التحكم بعناوين الأقسام الرئيسية بالصفحة الرئيسية ({HOME_SECTIONS_META.length} أقسام)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      تحكم موحد (عام لجميع الأقسام) أو تخصيص فردي لكل عنوان قسم (النص، نوع الخط، الحجم، واللون).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSectionTitlesStyle({})}
                    className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                    <span>إعادة ضبط الكل للافتراضي</span>
                  </button>
                </div>

                {/* 1. الإعداد العام لجميع العناوين */}
                <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <span>التنسيق العام لجميع عناوين الأقسام (Global Style)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateGlobalStyle({ global_font: '', global_size: 'default', global_color: '' })
                      }
                      className="text-[11px] font-bold text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      تصفير العام
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        الخط العام للعناوين
                      </label>
                      <select
                        value={sectionTitlesStyle.global_font || ''}
                        onChange={(e) => updateGlobalStyle({ global_font: e.target.value })}
                        className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                      >
                        {PLATFORM_FONT_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        الحجم العام للعناوين
                      </label>
                      <select
                        value={sectionTitlesStyle.global_size || 'default'}
                        onChange={(e) => updateGlobalStyle({ global_size: e.target.value })}
                        className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                      >
                        {SECTION_TITLE_SIZE_OPTIONS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        اللون العام للعناوين (اختياري)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={sanitizeHexForPicker(sectionTitlesStyle.global_color, '#0f172a')}
                          onChange={(e) => updateGlobalStyle({ global_color: e.target.value })}
                          className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                          title="اختر اللون العام"
                        />
                        <input
                          type="text"
                          value={sectionTitlesStyle.global_color || ''}
                          onChange={(e) => updateGlobalStyle({ global_color: e.target.value })}
                          placeholder="تلقائي حسب الخلفية"
                          className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-slate-300 font-mono text-center bg-white"
                          dir="ltr"
                        />
                        {sectionTitlesStyle.global_color && (
                          <button
                            type="button"
                            onClick={() => updateGlobalStyle({ global_color: '' })}
                            className="px-2 py-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer shrink-0"
                            title="إلغاء اللون العام"
                          >
                            مسح
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. تخصيص عنوان قسم محدد */}
                <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                      <span>تخصيص عنوان قسم محدد (يتجاوز الإعداد العام)</span>
                    </span>
                    <button
                      type="button"
                      onClick={resetSelectedSection}
                      className="self-start sm:self-center text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      استعادة افتراضي هذا القسم
                    </button>
                  </div>

                  {/* اختيار القسم من القائمة أو الأزرار */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        اختر القسم المراد تعديله
                      </label>
                      <select
                        value={selectedMeta.key}
                        onChange={(e) =>
                          setSelectedSectionTitleKey(e.target.value as HomeSectionTitleKey)
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-slate-50 font-black text-slate-900"
                      >
                        {HOME_SECTIONS_META.map((sec) => (
                          <option key={sec.key} value={sec.key}>
                            {sec.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        نص عنوان القسم ({selectedMeta.label})
                      </label>
                      <input
                        type="text"
                        value={currentSectionCfg.text ?? ''}
                        onChange={(e) => updateSelectedSectionStyle({ text: e.target.value })}
                        placeholder={selectedMeta.defaultTitle}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        نوع خط القسم
                      </label>
                      <select
                        value={currentSectionCfg.font ?? ''}
                        onChange={(e) => updateSelectedSectionStyle({ font: e.target.value })}
                        className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                      >
                        <option value="">اتباع الإعداد العام / الافتراضي</option>
                        {PLATFORM_FONT_OPTIONS.filter((f) => f.value !== '').map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        حجم خط القسم
                      </label>
                      <select
                        value={currentSectionCfg.size ?? 'default'}
                        onChange={(e) => updateSelectedSectionStyle({ size: e.target.value })}
                        className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                      >
                        <option value="default">اتباع الإعداد العام / الافتراضي</option>
                        {SECTION_TITLE_SIZE_OPTIONS.filter((s) => s.value !== 'default').map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        لون عنوان القسم
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={sanitizeHexForPicker(
                            currentSectionCfg.color || sectionTitlesStyle.global_color,
                            selectedMeta.isDarkBg ? '#ffffff' : '#0f172a'
                          )}
                          onChange={(e) => updateSelectedSectionStyle({ color: e.target.value })}
                          className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                          title="اختر لون عنوان هذا القسم"
                        />
                        <input
                          type="text"
                          value={currentSectionCfg.color ?? ''}
                          onChange={(e) => updateSelectedSectionStyle({ color: e.target.value })}
                          placeholder="تلقائي"
                          className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-slate-300 font-mono text-center bg-white"
                          dir="ltr"
                        />
                        {currentSectionCfg.color && (
                          <button
                            type="button"
                            onClick={() => updateSelectedSectionStyle({ color: '' })}
                            className="px-2 py-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer shrink-0"
                            title="إلغاء لون القسم"
                          >
                            مسح
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* معاينة حية فورية لعنوان القسم المحدد */}
                  <div
                    className={`rounded-xl p-4 border transition-colors ${
                      selectedMeta.isDarkBg
                        ? 'bg-gradient-to-br from-[#0742b5] via-[#06328a] to-[#05276b] border-blue-400/30'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`text-[10px] font-bold flex items-center gap-1 ${
                          selectedMeta.isDarkBg ? 'text-amber-300' : 'text-blue-700'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>معاينة حية لعنوان قسم: {selectedMeta.label}</span>
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                          selectedMeta.isDarkBg
                            ? 'bg-white/10 text-slate-200'
                            : 'bg-white text-slate-500 border border-slate-200'
                        }`}
                      >
                        {selectedMeta.key}
                      </span>
                    </div>
                    <h3
                      className={`font-black leading-snug ${
                        !previewResolved.hasCustomSize ? 'text-xl sm:text-2xl' : ''
                      } ${
                        !previewResolved.hasCustomColor
                          ? selectedMeta.isDarkBg
                            ? 'text-white'
                            : 'text-slate-900'
                          : ''
                      }`}
                      style={previewResolved.style}
                    >
                      {previewResolved.text}
                    </h3>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              * تنعكس التعديلات والخطوط والألوان فور الحفظ مباشرة على الواجهة الرئيسية للزوار.
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-xl shadow-xs transition cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'جاري الحفظ...' : 'حفظ العناوين والنصوص والصور'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 4. تبويب التحكم بالأقسام وإظهار/إخفاء (Sections Visibility) */}
      {activeTab === 'sections' && (
        <form onSubmit={handleSaveGeneral} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900">التحكم بإظهار وإخفاء أقسام المنصة</h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 font-mono">
                  {activeSectionsCount} / {sectionItems.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                تفعيل أو تعطيل أي قسم من أقسام الصفحة الرئيسية بنقرة واحدة مع تطبيق فوري.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <button
                type="button"
                onClick={() => {
                  sectionItems.forEach((s) => s.set(true));
                  mediaSubSectionControls.forEach((m) => m.set(true));
                }}
                className="px-3 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition cursor-pointer"
              >
                تفعيل الكل
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {sectionItems.map((section) => (
              <div
                key={section.id}
                role="switch"
                aria-checked={section.val}
                tabIndex={0}
                onClick={() => section.set(!section.val)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    section.set(!section.val);
                  }
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                  section.val
                    ? 'bg-blue-50/50 border-blue-200 text-blue-950 shadow-2xs'
                    : 'bg-slate-50 border-slate-200 text-slate-500 opacity-75'
                }`}
              >
                <div className="min-w-0">
                  <h4 className="text-xs font-bold mb-1 flex items-center gap-1.5">
                    <span>{section.label}</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{section.desc}</p>
                </div>

                <div
                  className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors shrink-0 mt-0.5 ${
                    section.val ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <div className="bg-white w-4 h-4 rounded-full shadow-md" />
                </div>
              </div>
            ))}
          </div>

          {/* الأقسام الفرعية لمنبر الاجتماعية */}
          <div className="pt-5 border-t border-slate-100 space-y-3.5">
            <div>
              <h4 className="text-xs sm:text-sm font-black text-slate-900">
                أقسام منبر الاجتماعية الفرعية
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                تحكّم بإظهار أو إخفاء الأشرطة الفرعية داخل قسم منبر الاجتماعية (الإعلام والتوعية).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {mediaSubSectionControls.map((sub) => (
                <div
                  key={sub.key}
                  role="switch"
                  aria-checked={sub.val}
                  tabIndex={0}
                  onClick={() => sub.set(!sub.val)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      sub.set(!sub.val);
                    }
                  }}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                    sub.val
                      ? 'bg-sky-50/50 border-sky-200 text-slate-900 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-500 opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <h5 className="text-xs font-bold mb-0.5">{sub.label}</h5>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{sub.desc}</p>
                  </div>
                  <div
                    className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors shrink-0 mt-0.5 ${
                      sub.val ? 'bg-sky-600 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <div className="bg-white w-3.5 h-3.5 rounded-full shadow-md" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ترتيب أقسام الصفحة الرئيسية */}
          <div className="pt-5 border-t border-slate-100 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-900">
                  ترتيب أقسام الصفحة الرئيسية (سحب وإفلات أو أسهم)
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  اسحب القسم لتغيير ترتيبه في الصفحة الرئيسية أو استخدم أزرار التحريك للأعلى وللأسفل.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHomeSectionsOrder([...DEFAULT_HOME_SECTIONS_ORDER])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition cursor-pointer self-start sm:self-center"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة الترتيب الافتراضي</span>
              </button>
            </div>

            <div className="space-y-2">
              {homeSectionsOrder.map((secId, index) => {
                const meta = HOME_BODY_SECTION_META[secId];
                const isVisible = sectionToggleStatusBySettingKey[meta.settingKey] !== false;
                const isFirst = index === 0;
                const isLast = index === homeSectionsOrder.length - 1;

                return (
                  <div
                    key={secId}
                    draggable
                    onDragStart={() => setDraggedSectionId(secId)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedSectionId && draggedSectionId !== secId) {
                        setHomeSectionsOrder((prev) =>
                          reorderHomeSectionIds(prev, draggedSectionId, secId)
                        );
                      }
                      setDraggedSectionId(null);
                    }}
                    onDragEnd={() => setDraggedSectionId(null)}
                    className={`p-3 sm:px-4 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      draggedSectionId === secId
                        ? 'bg-blue-50 border-blue-400 shadow-sm opacity-80'
                        : isVisible
                          ? 'bg-white border-slate-200 hover:border-blue-300'
                          : 'bg-slate-50 border-slate-200 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
                        title="اسحب لإعادة الترتيب"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-black font-mono flex items-center justify-center shrink-0">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {meta.label}
                          </span>
                          {!isVisible && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              مخفي حالياً
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{meta.desc}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() =>
                          setHomeSectionsOrder((prev) => moveHomeSectionByStep(prev, secId, 'up'))
                        }
                        title="تحريك للأعلى"
                        aria-label={`تحريك ${meta.label} للأعلى`}
                        className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-35 disabled:pointer-events-none transition cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() =>
                          setHomeSectionsOrder((prev) => moveHomeSectionByStep(prev, secId, 'down'))
                        }
                        title="تحريك للأسفل"
                        aria-label={`تحريك ${meta.label} للأسفل`}
                        className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-35 disabled:pointer-events-none transition cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-xl shadow-xs transition cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'جاري الحفظ...' : 'حفظ خيارات وترتيب الأقسام'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 5. تبويب ربط Supabase وإدارة الجداول والـ SQL */}
      {activeTab === 'supabase' && (
        <div className="space-y-5">
          {/* شريط المزامنة والاستعلام الحي */}
          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-100 rounded-xl text-emerald-700 shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-xs font-black text-emerald-950">
                    استعلام مباشر وحي من قاعدة بيانات Supabase الرسمية
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Live Supabase Metrics
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  كافة الأرقام والسجلات المعروضة أدناه مستعلمة لحظياً من جداول PostgreSQL.
                  {liveStats?.timestamp && (
                    <span className="font-mono mr-2 text-[10px] text-emerald-700">
                      (آخر فحص: {new Date(liveStats.timestamp).toLocaleTimeString('ar-SA')})
                    </span>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadLiveStats}
              disabled={loadingLiveStats}
              className="w-full sm:w-auto px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition cursor-pointer shadow-xs shrink-0 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLiveStats ? 'animate-spin' : ''}`} />
              <span>{loadingLiveStats ? 'جاري الفحص المباشر...' : 'تحديث البيانات الحية الآن'}</span>
            </button>
          </div>

          {/* 1. بطاقة إحصائيات وحالة قاعدة البيانات */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500">حالة الربط والاتصال</span>
                <div
                  className={`w-2.5 h-2.5 rounded-full ${
                    sbUrl && sbAnonKey ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
              </div>
              <p className="text-sm font-black text-slate-900">
                {liveStats?.connected ? 'متصل بـ Supabase (Live)' : sbUrl && sbAnonKey ? 'متصل بـ Supabase' : 'محرك محلي هجين'}
              </p>
              <span className="text-[11px] text-slate-400 mt-1 block font-mono">
                {liveStats ? `زمن الاستجابة: ${liveStats.latencyMs}ms` : 'PostgreSQL 15+ · PostgREST'}
              </span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500">إجمالي الجداول المعتمدة</span>
                <Table className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-xl font-black text-blue-700 font-mono">{tables.length} جدول</p>
              <span className="text-[11px] text-slate-400 mt-1 block">
                {liveStats?.accessibleTables ? `${liveStats.accessibleTables} جدولاً متصلاً` : 'شاملة النواة والعمليات والذكاء'}
              </span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500">تأمين RLS (الأمان)</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-black text-emerald-700 font-mono">
                {tables.filter((t) => t.rlsEnabled).length} / {tables.length}
              </p>
              <span className="text-[11px] text-emerald-600 mt-1 block font-bold">
                {Math.round((tables.filter((t) => t.rlsEnabled).length / (tables.length || 1)) * 100)}% تغطية أمنية
              </span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500">إجمالي السجلات المفهرسة</span>
                <Layers className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-xl font-black text-slate-900 font-mono">
                {tables.reduce((acc, t) => acc + (t.rowCount || 0), 0).toLocaleString('ar-SA')}
              </p>
              <span className="text-[11px] text-slate-400 mt-1 block">سجلات حقيقية من Supabase</span>
            </div>
          </div>

          {/* 2. الاتصال المباشر بـ Supabase */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-black text-slate-900">بيانات الاتصال بقاعدة بيانات Supabase</h3>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                PostgreSQL · Auth · Storage · RLS
              </span>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              يمكنك ربط المنصة بمشروع Supabase الخاص بك عبر إدخال Project URL ومفتاح Anon Public Key لتخزين البيانات ومزامنتها سحابياً.
            </p>

            {testResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                  testResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رابط المشروع (Project URL)</label>
                <input
                  type="url"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xyzcompany.supabase.co"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-mono"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">مفتاح الوصول العام (Anon Public Key)</label>
                <div className="relative">
                  <input
                    type={showAnonKey ? 'text' : 'password'}
                    value={sbAnonKey}
                    onChange={(e) => setSbAnonKey(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAnonKey((prev) => !prev)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    title={showAnonKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                  >
                    {showAnonKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleTestAndSaveSupabase}
                disabled={testingConnection}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testingConnection ? 'animate-spin' : ''}`} />
                <span>{testingConnection ? 'جاري فحص الاتصال...' : 'فحص الاتصال وحفظ الإعدادات'}</span>
              </button>
            </div>
          </div>

          {/* 2.5 تصدير واسترجاع نسخة كاملة لقاعدة البيانات بصيغة SQL */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <FileCode className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">تصدير واسترجاع قاعدة البيانات كاملة بصيغة SQL (.sql)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    تنزيل نسخة SQL رسمية شاملة الجداول والبيانات وسياسات الأمان، مع دعم استرجاع الملف بنقرة زر.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-lg">
                SQL Dump & Restore
              </span>
            </div>

            {pendingRestoreSql && (
              <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-amber-950 font-semibold">
                  تأكيد استرجاع قاعدة البيانات من الملف:{' '}
                  <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-amber-200" dir="ltr">
                    {pendingRestoreSql.fileName}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={confirmRestoreSqlDump}
                    disabled={executingScript}
                    className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition cursor-pointer"
                  >
                    تأكيد التنفيذ الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRestoreSql(null)}
                    className="px-3.5 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                    <Download className="w-4 h-4 text-indigo-600" />
                    <span>تنزيل نسخة قاعدة البيانات SQL</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    تنزيل ملف .sql يحتوي على تعريفات الجداول الـ {tables.length}، القيود، سياسات RLS، وسجلات البيانات المعتمدة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportSqlDump}
                  className="mt-3 flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition cursor-pointer shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  <span>تنزيل ملف قاعدة البيانات (.sql)</span>
                </button>
              </div>

              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                    <Upload className="w-4 h-4 text-emerald-600" />
                    <span>استرجاع / رفع ملف قاعدة البيانات SQL</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    رفع ملف .sql لتنفيذه مباشرة واستعادة الجداول والبيانات إلى خادم Supabase وقاعدة البيانات.
                  </p>
                </div>

                <div className="mt-3">
                  <input
                    type="file"
                    ref={sqlFileInputRef}
                    accept=".sql,text/plain"
                    onChange={handleUploadSqlDump}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={executingScript}
                    onClick={() => sqlFileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    <span>اختيار ورفع ملف SQL للاسترجاع (.sql)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3. تشغيل السكريبتات بنقرة زر واحدة */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Play className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">تشغيل سكريبتات SQL بنقرة زر واحدة</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    تنفيذ السكريبتات الرسمية لتهيئة الجداول، الفهارس، وسياسات RLS مباشرة
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-lg">
                Automated Migrations
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => handleRunScript('phase1')}
                disabled={executingScript}
                className="p-4 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-100/70 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold text-blue-800 bg-white px-2 py-0.5 rounded shadow-2xs">
                      المرحلة 1
                    </span>
                    <Play className="w-4 h-4 text-blue-700 group-hover:scale-110 transition-transform" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-900">سكريبت النواة والحوكمة</h4>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    إنشاء الجداول الـ 17 الأساسية: المستخدمون، الأدوار، الصلاحيات، التدقيق، الصفحات، والوسائط.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-blue-700 mt-3 block">تشغيل السكريبت الآن ←</span>
              </button>

              <button
                type="button"
                onClick={() => handleRunScript('phase2')}
                disabled={executingScript}
                className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold text-emerald-800 bg-white px-2 py-0.5 rounded shadow-2xs">
                      المرحلة 2
                    </span>
                    <Play className="w-4 h-4 text-emerald-700 group-hover:scale-110 transition-transform" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-900">سكريبت العمليات التنموية</h4>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    إنشاء جداول المشاريع، المبادرات، الحملات، التبرعات، التطوع، الأسر، والصلح الاجتماعي.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-emerald-700 mt-3 block">تشغيل السكريبت الآن ←</span>
              </button>

              <button
                type="button"
                onClick={() => handleRunScript('phase3')}
                disabled={executingScript}
                className="p-4 rounded-xl border border-purple-200 bg-purple-50/60 hover:bg-purple-100/70 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold text-purple-800 bg-white px-2 py-0.5 rounded shadow-2xs">
                      المرحلة 3
                    </span>
                    <Play className="w-4 h-4 text-purple-700 group-hover:scale-110 transition-transform" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-900">سكريبت الذكاء الاصطناعي</h4>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    تهيئة جداول مركز المعرفة RAG، تدقيق الذكاء الاصطناعي، والتنبيهات الاستباقية.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-purple-700 mt-3 block">تشغيل السكريبت الآن ←</span>
              </button>

              <button
                type="button"
                onClick={handleEnableAllRls}
                disabled={executingScript}
                className="p-4 rounded-xl border border-amber-200 bg-amber-50/60 hover:bg-amber-100/70 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold text-amber-800 bg-white px-2 py-0.5 rounded shadow-2xs">
                      الأمان الشامل
                    </span>
                    <ShieldCheck className="w-4 h-4 text-amber-700 group-hover:scale-110 transition-transform" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-900">تأمين كافة الجداول بـ RLS</h4>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    فرض Row Level Security وتطبيق سياسات عزل الصلاحيات وحماية البيانات المالية والميدانية.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-amber-700 mt-3 block">تأمين بنقرة واحدة ←</span>
              </button>
            </div>

            {sqlResult && (
              <div className="mt-4 p-4 rounded-xl bg-[#05276b] border border-blue-400/30 text-right space-y-2 font-mono text-xs">
                <div className="flex items-center justify-between text-blue-200 border-b border-blue-400/25 pb-2">
                  <div className="flex items-center gap-2">
                    <Terminal className={`w-4 h-4 ${sqlResult.success ? 'text-emerald-300' : 'text-rose-300'}`} />
                    <span className="text-white font-bold">سجل تنفيذ محرك SQL (SQL Engine Console)</span>
                  </div>
                  <span className="text-[10px] text-blue-200">{sqlResult.timestamp}</span>
                </div>
                <div className={`${sqlResult.success ? 'text-emerald-300' : 'text-rose-300'} font-bold flex items-center gap-2`}>
                  {sqlResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{sqlResult.message}</span>
                  <span className="text-[10px] bg-[#06328a] text-blue-100 px-2 py-0.5 rounded mr-auto">
                    {sqlResult.executionTimeMs} ms
                  </span>
                </div>
                <div className="space-y-1 pt-1 text-[11px] text-blue-100 overflow-x-auto">
                  {sqlResult.logs.map((log, idx) => (
                    <div key={idx} className="text-blue-200">
                      {log}
                    </div>
                  ))}
                  {sqlResult.affectedTables.length > 0 && (
                    <div className="text-blue-200 pt-1">
                      الجداول المشمولة: {sqlResult.affectedTables.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 4. فحص الجداول وتأمينها */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2.5">
                <Table className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">فحص وتأمين جداول قاعدة البيانات (Tables Inspector)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    استعراض الجداول، مراقبة عدد السجلات، وتفعيل أو تعطيل سياسات Row Level Security (RLS)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={loadLiveStats}
                  disabled={loadingLiveStats}
                  className="px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingLiveStats ? 'animate-spin' : ''}`} />
                  <span>تحديث السجلات</span>
                </button>
                <input
                  type="text"
                  placeholder="ابحث باسم الجدول..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 w-40 sm:w-44 font-mono"
                />
                <select
                  value={tableCategoryFilter}
                  onChange={(e) => setTableCategoryFilter(e.target.value as any)}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 font-bold text-slate-700"
                >
                  <option value="all">كل القطاعات</option>
                  <option value="core">النواة والحوكمة</option>
                  <option value="operations">المشاريع والعمليات</option>
                  <option value="community">المجتمع والميدان</option>
                  <option value="intelligence">الذكاء والمعرفة</option>
                  <option value="custom">الجداول المخصصة</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-bold">اسم الجدول (SQL Table)</th>
                    <th className="py-3 px-4 font-bold">الوصف والمجال</th>
                    <th className="py-3 px-4 font-bold text-center">الأعمدة</th>
                    <th className="py-3 px-4 font-bold text-center">السجلات</th>
                    <th className="py-3 px-4 font-bold text-center">حالة الأمان (RLS)</th>
                    <th className="py-3 px-4 font-bold text-center">الإجراء الأمني</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tables
                    .filter((t) => {
                      const matchSearch =
                        t.name.toLowerCase().includes(tableSearch.toLowerCase()) ||
                        t.displayName.toLowerCase().includes(tableSearch.toLowerCase());
                      const matchCat = tableCategoryFilter === 'all' || t.category === tableCategoryFilter;
                      return matchSearch && matchCat;
                    })
                    .map((t) => (
                      <tr key={t.name} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-[11px]">
                              {t.name}
                            </span>
                            {t.isCustom && (
                              <span className="text-[9px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-bold">
                                مخصص
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 block mt-0.5">{t.displayName}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-xs">{t.description}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                          {t.columnsCount}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                          {t.rowCount}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {t.rlsEnabled ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                              <ShieldCheck className="w-3 h-3 text-emerald-600" />
                              <span>محمي (RLS نشط)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                              <ShieldAlert className="w-3 h-3 text-rose-600" />
                              <span>غير مؤمن</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleRls(t.name)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                              t.rlsEnabled
                                ? 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-2xs'
                            }`}
                          >
                            {t.rlsEnabled ? (
                              <>
                                <Lock className="w-3 h-3" />
                                <span>تعطيل RLS</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3 h-3" />
                                <span>تفعيل RLS الآن</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 5. محرر وممرر استعلامات SQL */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2.5">
                <Code className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    محرر استعلامات SQL وإضافة جداول مخصصة (Custom SQL Runner)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    كتابة وتنفيذ أوامر CREATE TABLE أو ALTER TABLE أو سياسات الأمان بحرية وأمان
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 ml-1">قوالب جاهزة:</span>
                <button
                  type="button"
                  onClick={() => handleApplySqlTemplate('create_table')}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 transition cursor-pointer"
                >
                  + جدول مبادرات جديد
                </button>
                <button
                  type="button"
                  onClick={() => handleApplySqlTemplate('alter_column')}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 transition cursor-pointer"
                >
                  + حقول تدقيق مالي
                </button>
                <button
                  type="button"
                  onClick={() => handleApplySqlTemplate('enable_rls')}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 transition cursor-pointer"
                >
                  + سياسة أمان RLS
                </button>
                <button
                  type="button"
                  onClick={() => handleApplySqlTemplate('relief_table')}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-purple-50 hover:text-purple-700 border border-slate-200 transition cursor-pointer"
                >
                  + جدول إغاثة عاجلة
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <textarea
                rows={6}
                value={customSql}
                onChange={(e) => setCustomSql(e.target.value)}
                placeholder="اكتب استعلام PostgreSQL هنا..."
                className="w-full p-4 rounded-xl bg-[#05276b] border border-blue-400/30 text-emerald-300 placeholder:text-blue-200/70 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                dir="ltr"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-slate-500">
                يتم فحص الاستعلام تلقائياً وتحديث فهرس الجداول المعتمدة وسياسات RLS فور التنفيذ.
              </span>

              <button
                type="button"
                onClick={() => handleRunScript('custom')}
                disabled={executingScript}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Play className={`w-3.5 h-3.5 ${executingScript ? 'animate-spin' : ''}`} />
                <span>{executingScript ? 'جاري التنفيذ...' : 'تشغيل الاستعلام SQL (Execute)'}</span>
              </button>
            </div>
          </div>

          {/* 6. معاينة ونسخ كود الـ SQL للمرحلتين */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  كود سكريبتات SQL المعتمدة ({selectedSchemaVersion === 'p2' ? 'المرحلة الثانية - التشغيلية' : 'المرحلة الأولى - النواة'})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedSchemaVersion === 'p2'
                    ? 'يتضمن الجداول التشغيلية (المشاريع، المبادرات، الحملات، التبرعات، التطوع، الأسر، العمل الميداني، الشفافية، الاستجابة)'
                    : 'يتضمن الجداول الـ 17 الأساسية، الفهارس، سياسات RLS، وإدارة الصلاحيات.'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setSelectedSchemaVersion('p2')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      selectedSchemaVersion === 'p2' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    المرحلة 2
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSchemaVersion('p1')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      selectedSchemaVersion === 'p1' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    المرحلة 1
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopySql}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSql ? 'تم نسخ الـ SQL!' : 'نسخ كود الـ SQL'}</span>
                </button>
              </div>
            </div>

            <pre
              className="p-4 rounded-xl bg-[#05276b] border border-blue-400/30 text-blue-100 text-[11px] font-mono overflow-x-auto text-left max-h-52"
              dir="ltr"
            >
              {selectedSchemaVersion === 'p2' ? sqlSchemaPreviewP2 : sqlSchemaPreviewP1}
            </pre>
          </div>
        </div>
      )}

      {/* 6. تبويب محركات البحث SEO */}
      {activeTab === 'seo' && (
        <form onSubmit={handleSaveGeneral} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-black text-slate-900">إعدادات محركات البحث الافتراضية (SEO)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              تخصيص عنوان المتصفح، الوصف التعريفي لمحركات البحث، ووسوم المشاركة الاجتماعية الأساسية.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">عنوان الموقع الافتراضي (Meta Title)</label>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">الوصف العام (Meta Description)</label>
                <textarea
                  rows={3}
                  value={metaDesc}
                  onChange={(e) => setMetaDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 resize-none leading-relaxed"
                />
              </div>
            </div>

            {/* معاينة نتيجة البحث في Google */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5 flex flex-col justify-center">
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-blue-600" />
                <span>معاينة نتيجة محركات البحث (Search Snippet Preview)</span>
              </span>
              <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[11px] text-emerald-700 font-mono block" dir="ltr">
                  https://alijtimaiya.com
                </span>
                <h4 className="text-sm font-bold text-blue-700 truncate">
                  {metaTitle || name || 'الاجتماعية'}
                </h4>
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {metaDesc || motto}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-xl transition cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'جاري الحفظ...' : 'حفظ إعدادات الـ SEO'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
