/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة شريط أخبار الاجتماعية (News & Updates Ticker Manager)
 * لوحة تحكم متقدمة وفائقة التجاوب (100% Mobile Responsive)
 * تدعم:
 * - التحكم الدقيق بسرعة مرور الأخبار (Speed Control) بالثواني والخيارات الجاهزة
 * - تحديد عدد العناصر المعروضة (Display Limit)
 * - جدولة فترات الظهور وتاريخ انتهاء الصلاحية (Schedule & Expiry Rules)
 * - الإضافة اليدوية، التعديل، الحذف، التوقيف المؤقت، والإخفاء/الإظهار
 * - مراقبة منشورات النشر الآلي
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useId, useRef } from 'react';
import {
  Newspaper,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Pause,
  Play,
  Edit2,
  Trash2,
  Sparkles,
  Flame,
  Lightbulb,
  FolderKanban,
  Award,
  Upload,
  Link as LinkIcon,
  Layers,
  RefreshCw,
  X,
  Gauge,
  Sliders,
  Calendar,
  Clock,
  Check,
  Tag,
  Tags,
  Radio,
  Bell,
  Globe,
  Zap,
  ShieldCheck,
  Megaphone,
  Palette,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { CATEGORIES_UPDATED_EVENT, dbService } from '../../services/db';
import { trashService } from '../../services/trash';
import {
  BreakingTickerSpeedPreset,
  NewsTickerItem,
  NewsTickerCategory,
  NewsTickerCustomCategory,
  NewsTickerSettings,
  TickerBrandIconName,
  TickerSpeedPreset,
} from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { MediaUploadProgressBar } from '../../components/MediaUploadProgressBar';
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  UploadProgressInfo,
  validateMediaFileSelection,
} from '../../utils/mediaProcessing';
import { cleanTransientUrlQueryParams, createIdempotencyKey } from '../../utils/publishIdempotency';
import { sanitizeSlideImageUrl } from '../../utils/featuredNewsSlider';
import {
  classifyBreakingNewsKind,
  computeAccessibleContrastTextColor,
  DEFAULT_BREAKING_TICKER_CONFIG,
  DEFAULT_SOCIAL_TICKER_BRAND,
  formatRemainingBreakingDurationArabic,
  isBreakingNewsCategoryMatch,
  isLegacyDefaultAboutUrl,
  makeCustomTickerCategorySlug,
  normalizeHexColor,
  resolveBreakingItemExpiresAtMs,
  resolveBreakingTickerConfig,
  resolveEffectiveTickerCategory,
  resolveSocialTickerBrand,
  resolveTickerCategoryStyle,
  resolveTickerItemShowInFeatured,
  shouldShowTickerCategoryBadge,
  sortNewsTickerNewestFirst,
} from '../../utils/newsTickerHelpers';
import {
  toTickerCategoriesFromUnified,
  UNIFIED_CATEGORY_GROUPS,
  UnifiedCategoryItem,
} from '../../utils/unifiedCategories';
import { ContentManager } from './ContentManager';

const BRAND_ICON_OPTIONS: {
  key: TickerBrandIconName;
  label: string;
  Icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}[] = [
  { key: 'Newspaper', label: 'صحيفة', Icon: Newspaper },
  { key: 'Radio', label: 'بث حي', Icon: Radio },
  { key: 'Megaphone', label: 'مذيع', Icon: Megaphone },
  { key: 'Bell', label: 'تنبيه', Icon: Bell },
  { key: 'Globe', label: 'عالمي', Icon: Globe },
  { key: 'Sparkles', label: 'نجمي', Icon: Sparkles },
  { key: 'Zap', label: 'سريع', Icon: Zap },
  { key: 'ShieldCheck', label: 'موثوق', Icon: ShieldCheck },
  { key: 'Flame', label: 'ساخن', Icon: Flame },
];

const BREAKING_COLOR_PRESETS = [
  { hex: '#dc2626', label: 'أحمر عاجل' },
  { hex: '#b91c1c', label: 'قرمزي داكن' },
  { hex: '#e11d48', label: 'وردي إخباري' },
  { hex: '#ea580c', label: 'برتقالي ناري' },
  { hex: '#d97706', label: 'عنبر / ذهبي' },
  { hex: '#f59e0b', label: 'أصفر تحذيري' },
  { hex: '#0f172a', label: 'كحلي إخباري' },
  { hex: '#1d4ed8', label: 'أزرق رسمي' },
];

const SOCIAL_BRAND_TEXT_SWATCHES = [
  { hex: '#ffffff', label: 'أبيض ناصع' },
  { hex: '#fef08a', label: 'ذهبي فاتح' },
  { hex: '#bae6fd', label: 'سماوي مضيء' },
  { hex: '#fed7aa', label: 'مشمشي دافئ' },
  { hex: '#bbf7d0', label: 'أخضر فاتح' },
  { hex: '#fecdd3', label: 'وردي فاتح' },
];

function toDateTimeLocalInputValue(value?: string | null): string {
  if (!value || typeof value !== 'string') return '';
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return '';
  const dt = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function addMinutesToLocalInputValue(minutes: number, baseMs: number = Date.now()): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  const dt = new Date(baseMs + minutes * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function parseDateTimeLocalToIso(localVal: string): string | null {
  if (!localVal || !localVal.trim()) return null;
  const ms = Date.parse(localVal.trim());
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

export interface NewsTickerAdminViewProps {
  onOpenUnifiedCategories?: () => void;
}

export const NewsTickerAdminView: React.FC<NewsTickerAdminViewProps> = ({
  onOpenUnifiedCategories,
}) => {
  const { newsTickerItems, newsTickerSettings: hookSettings } = usePhase2Data();
  const [items, setItems] = useState<NewsTickerItem[]>(() => dbPhase2.getNewsTickerItems());
  const [settings, setSettings] = useState<NewsTickerSettings>(() => dbPhase2.getNewsTickerSettings());
  const [unifiedCategories, setUnifiedCategories] = useState<UnifiedCategoryItem[]>(() =>
    dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true })
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<NewsTickerItem | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<NewsTickerItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey('ticker'));

  // Settings State
  const initialBrand = resolveSocialTickerBrand(settings);
  const initialBreaking = resolveBreakingTickerConfig(settings);

  const [speedPreset, setSpeedPreset] = useState<TickerSpeedPreset>(settings.speed || 'slow');
  const [speedSeconds, setSpeedSeconds] = useState<number>(settings.speed_seconds || 60);
  const [maxDisplayItems, setMaxDisplayItems] = useState<number>(settings.max_items || 8);
  const [pauseOnHover, setPauseOnHover] = useState<boolean>(settings.pause_on_hover !== false);
  const [isTickerEnabled, setIsTickerEnabled] = useState<boolean>(settings.is_enabled !== false);
  const [showCategoryBadgeGlobal, setShowCategoryBadgeGlobal] = useState<boolean>(
    settings.show_category_badge !== false
  );

  // Social Ticker Brand State (Task 5)
  const [brandTitle, setBrandTitle] = useState<string>(initialBrand.title);
  const [brandIcon, setBrandIcon] = useState<TickerBrandIconName>(initialBrand.icon);
  const [brandTextColor, setBrandTextColor] = useState<string>(initialBrand.text_color);

  // Breaking News Ticker Config State (Tasks 2 & 3)
  const [breakingEnabled, setBreakingEnabled] = useState<boolean>(initialBreaking.is_enabled);
  const [breakingDefaultMinutes, setBreakingDefaultMinutes] = useState<number>(
    initialBreaking.default_duration_minutes
  );
  const [breakingSpeed, setBreakingSpeed] = useState<BreakingTickerSpeedPreset>(initialBreaking.speed);
  const [breakingSpeedSeconds, setBreakingSpeedSeconds] = useState<number>(initialBreaking.speed_seconds);
  const [breakingMaxItems, setBreakingMaxItems] = useState<number>(initialBreaking.max_items);
  const [breakingPauseOnHover, setBreakingPauseOnHover] = useState<boolean>(initialBreaking.pause_on_hover);
  const [urgentBgColor, setUrgentBgColor] = useState<string>(initialBreaking.urgent_bg_color);
  const [urgentTextColor, setUrgentTextColor] = useState<string>(initialBreaking.urgent_text_color);
  const [importantBgColor, setImportantBgColor] = useState<string>(initialBreaking.important_bg_color);
  const [importantTextColor, setImportantTextColor] = useState<string>(initialBreaking.important_text_color);

  // Unified Categories SSOT (من جدول public.categories + unified_categories_config)
  const tickerCategories = React.useMemo(
    () => toTickerCategoriesFromUnified(unifiedCategories),
    [unifiedCategories]
  );
  const customNewsCategories = React.useMemo(
    () =>
      unifiedCategories
        .filter((u) => !u.is_canonical)
        .map((u) => ({
          id: u.id,
          slug: u.slug,
          name: u.name,
          color: u.color,
          default_badge: u.default_badge,
          default_action_url: u.default_action_url,
          is_system: false,
          created_at: u.created_at,
        })),
    [unifiedCategories]
  );

  // Inline CRUD state for تصنيفات الأخبار المخصصة (مربوط مباشرة بـ public.categories)
  const [isAddingCustomCat, setIsAddingCustomCat] = useState(false);
  const [newCustomCatName, setNewCustomCatName] = useState('');
  const [editingCustomCatId, setEditingCustomCatId] = useState<string | null>(null);
  const [editingCustomCatName, setEditingCustomCatName] = useState('');

  // Form Fields
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<NewsTickerCategory>('news');
  const [badgeText, setBadgeText] = useState('إعلان');
  const [showCategoryForItem, setShowCategoryForItem] = useState<boolean>(true);
  const [showInFeatured, setShowInFeatured] = useState<boolean>(false);
  const [imageUrl, setImageUrl] = useState('');
  const [actionUrl, setActionUrl] = useState('/news-events');
  const [priority, setPriority] = useState<number>(5);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [expiresAtLocal, setExpiresAtLocal] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isVisible, setIsVisible] = useState<boolean>(true);

  const fileInputId = useId();

  // مزامنة البيانات عند الفتح وعند تحديث التصنيفات الموحدة أو الكاش
  useEffect(() => {
    dbPhase2.syncAllFromSupabase().catch(() => {});
    const refreshCats = () => {
      setUnifiedCategories(dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true }));
    };
    window.addEventListener(CATEGORIES_UPDATED_EVENT, refreshCats);
    window.addEventListener('storage', refreshCats);
    return () => {
      window.removeEventListener(CATEGORIES_UPDATED_EVENT, refreshCats);
      window.removeEventListener('storage', refreshCats);
    };
  }, []);

  useEffect(() => {
    setItems(dbPhase2.getNewsTickerItems());
  }, [newsTickerItems]);

  useEffect(() => {
    const s = dbPhase2.getNewsTickerSettings();
    const resolvedBrand = resolveSocialTickerBrand(s);
    const resolvedBreaking = resolveBreakingTickerConfig(s);
    setSettings(s);
    setSpeedPreset(s.speed || 'slow');
    setSpeedSeconds(s.speed_seconds || 60);
    setMaxDisplayItems(s.max_items || 8);
    setPauseOnHover(s.pause_on_hover !== false);
    setIsTickerEnabled(s.is_enabled !== false);
    setShowCategoryBadgeGlobal(s.show_category_badge !== false);

    setBrandTitle(resolvedBrand.title);
    setBrandIcon(resolvedBrand.icon);
    setBrandTextColor(resolvedBrand.text_color);

    setBreakingEnabled(resolvedBreaking.is_enabled);
    setBreakingDefaultMinutes(resolvedBreaking.default_duration_minutes);
    setBreakingSpeed(resolvedBreaking.speed);
    setBreakingSpeedSeconds(resolvedBreaking.speed_seconds);
    setBreakingMaxItems(resolvedBreaking.max_items);
    setBreakingPauseOnHover(resolvedBreaking.pause_on_hover);
    setUrgentBgColor(resolvedBreaking.urgent_bg_color);
    setUrgentTextColor(resolvedBreaking.urgent_text_color);
    setImportantBgColor(resolvedBreaking.important_bg_color);
    setImportantTextColor(resolvedBreaking.important_text_color);
  }, [hookSettings]);

  const loadData = () => {
    setItems(dbPhase2.getNewsTickerItems());
    setSettings(dbPhase2.getNewsTickerSettings());
  };

  const handleOpenCreateModal = () => {
    const firstCat = tickerCategories.find((c) => c.slug === 'news') || tickerCategories[0];
    const initialSlug = firstCat?.slug || 'news';
    const initialBadge = firstCat?.default_badge || firstCat?.name || 'إعلان';
    const isInitialBreaking = Boolean(
      isBreakingNewsCategoryMatch(initialSlug, settings, initialBadge, unifiedCategories)
    );
    const safeInitialUrl =
      firstCat?.default_action_url && !isLegacyDefaultAboutUrl(firstCat.default_action_url)
        ? firstCat.default_action_url
        : '/news-events';
    setEditingItem(null);
    setTitle('');
    setSummary('');
    setCategory(initialSlug);
    setBadgeText(initialBadge);
    setShowCategoryForItem(true);
    setShowInFeatured(false);
    setImageUrl('');
    setActionUrl(safeInitialUrl);
    setPriority(5);
    setStartDate('');
    setEndDate('');
    setExpiresAtLocal(
      isInitialBreaking && breakingDefaultMinutes > 0
        ? addMinutesToLocalInputValue(breakingDefaultMinutes)
        : ''
    );
    setIsActive(true);
    setIsVisible(true);
    setIsAddingCustomCat(false);
    setEditingCustomCatId(null);
    setUploadProgress(null);
    setIsDraggingImage(false);
    setIsSubmitting(false);
    idempotencyKeyRef.current = createIdempotencyKey('ticker');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: NewsTickerItem) => {
    const effectiveCat = resolveEffectiveTickerCategory(item, settings);
    const catStyle = resolveTickerCategoryStyle(effectiveCat, settings, tickerCategories);
    const existingExpiry =
      item.expires_at || settings.breaking_ticker?.item_expires_at?.[item.id] || '';
    const cleanedImage = item.image_url === '/logo-reform.svg' ? '' : item.image_url || '';
    const cleanedAction = isLegacyDefaultAboutUrl(item.action_url) ? '' : item.action_url || '';
    setEditingItem(item);
    setTitle(item.title);
    setSummary(item.summary || '');
    setCategory(effectiveCat);
    setBadgeText(item.badge_text || catStyle.label);
    setShowCategoryForItem(
      typeof item.show_category === 'boolean'
        ? item.show_category
        : settings.item_show_category?.[item.id] !== false
    );
    setShowInFeatured(resolveTickerItemShowInFeatured(item, settings));
    setImageUrl(cleanedImage);
    setActionUrl(cleanedAction);
    setPriority(item.priority || 5);
    setStartDate(item.start_date || '');
    setEndDate(item.end_date || '');
    setExpiresAtLocal(toDateTimeLocalInputValue(existingExpiry));
    setIsActive(item.is_active !== false);
    setIsVisible(item.is_visible !== false);
    setIsAddingCustomCat(false);
    setEditingCustomCatId(null);
    setUploadProgress(null);
    setIsDraggingImage(false);
    setIsSubmitting(false);
    idempotencyKeyRef.current = createIdempotencyKey('ticker');
    setIsModalOpen(true);
  };

  const handleCategoryChange = (newCat: NewsTickerCategory) => {
    setCategory(newCat);
    const matched = tickerCategories.find((c) => c.slug === newCat);
    const candidateBadge = matched?.default_badge || matched?.name || '';
    const isBreakingCat = Boolean(
      isBreakingNewsCategoryMatch(String(newCat), settings, candidateBadge, unifiedCategories)
    );
    if (!editingItem) {
      if (isBreakingCat && !expiresAtLocal && breakingDefaultMinutes > 0) {
        setExpiresAtLocal(addMinutesToLocalInputValue(breakingDefaultMinutes));
      } else if (!isBreakingCat && expiresAtLocal) {
        setExpiresAtLocal('');
      }
      if (matched) {
        setBadgeText(matched.default_badge || matched.name);
        if (matched.default_action_url && !isLegacyDefaultAboutUrl(matched.default_action_url)) {
          setActionUrl(matched.default_action_url);
        } else {
          setActionUrl('/news-events');
        }
      } else if (newCat === 'campaign') {
        setBadgeText('حملة جارية');
        setActionUrl('#showcase-section');
      } else if (newCat === 'initiative') {
        setBadgeText('مبادرة مجتمعية');
        setActionUrl('#showcase-section');
      } else if (newCat === 'project') {
        setBadgeText('مشروع تنموي');
        setActionUrl('#showcase-section');
      } else if (newCat === 'impact_maker') {
        setBadgeText('وسام الاجتماعية');
        setActionUrl('/impact');
      } else {
        setBadgeText('إعلان');
        setActionUrl('/news-events');
      }
    }
  };

  const processNewsImageFile = async (file: File) => {
    const validation = validateMediaFileSelection(file, {
      expectedKind: 'image',
      maxBytes: DEFAULT_MAX_FILE_SIZE_BYTES,
    });
    if (!validation.isValid) {
      setSaveMessage({ type: 'error', text: validation.error || 'ملف الصورة غير صالح' });
      return;
    }

    setIsUploading(true);
    setUploadProgress({
      percent: 5,
      loadedBytes: 0,
      totalBytes: file.size,
      stage: 'preparing',
      label: 'جاري تجهيز صورة الخبر...',
    });

    try {
      const result = await dbPhase2.uploadMediaFile(file, {
        preservePngTransparency: true,
        onProgress: (info) => setUploadProgress(info),
      });
      if (result.success && result.url) {
        setImageUrl(result.url);
        setSaveMessage({ type: 'success', text: 'تم رفع صورة الخبر بنجاح!' });
      } else {
        setSaveMessage({ type: 'error', text: result.message || 'تعذر رفع الصورة' });
      }
    } catch {
      setSaveMessage({ type: 'error', text: 'حدث خطأ أثناء معالجة ملف الصورة' });
    } finally {
      setIsUploading(false);
      window.setTimeout(() => setUploadProgress(null), 1800);
      setTimeout(() => setSaveMessage(null), 3500);
    }
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processNewsImageFile(file);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!title.trim()) {
      setSaveMessage({ type: 'error', text: 'يرجى إدخال عنوان الخبر' });
      return;
    }

    setIsSubmitting(true);
    try {
      const catStyle = resolveTickerCategoryStyle(String(category), settings, tickerCategories);
      const isBreakingEntry = Boolean(
        isBreakingNewsCategoryMatch(String(category), settings, badgeText, unifiedCategories)
      );
      const parsedCustomExpiry = parseDateTimeLocalToIso(expiresAtLocal);
      const resolvedExpiresAt: string | null | undefined = parsedCustomExpiry
        ? parsedCustomExpiry
        : isBreakingEntry && !editingItem && breakingDefaultMinutes > 0
          ? new Date(Date.now() + breakingDefaultMinutes * 60_000).toISOString()
          : editingItem
            ? null
            : undefined;

      const rawImg = imageUrl.trim();
      const cleanedImage = rawImg === '/logo-reform.svg' ? '' : rawImg;
      const rawAction = actionUrl.trim();
      const cleanedAction = isLegacyDefaultAboutUrl(rawAction) ? '' : rawAction;

      dbPhase2.saveNewsTickerItem({
        id: editingItem ? editingItem.id : undefined,
        title: title.trim(),
        summary: summary.trim(),
        category,
        badge_text: badgeText.trim() || catStyle.label || 'خبر رسمي',
        show_category: showCategoryForItem,
        show_in_featured: showInFeatured,
        image_url: cleanedImage,
        action_url: cleanedAction,
        priority: Number(priority) || 0,
        start_date: startDate ? startDate : undefined,
        end_date: endDate ? endDate : undefined,
        expires_at: resolvedExpiresAt,
        is_active: isActive,
        is_visible: isVisible,
        is_auto_generated: editingItem ? editingItem.is_auto_generated : false,
        idempotencyKey: idempotencyKeyRef.current,
      });

      cleanTransientUrlQueryParams();
      idempotencyKeyRef.current = createIdempotencyKey('ticker');

      setSaveMessage({
        type: 'success',
        text: editingItem ? 'تم تحديث الخبر بنجاح في شريط الأخبار!' : 'تم نشر الخبر الجديد في شريط الأخبار بنجاح!',
      });
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      setSaveMessage({ type: 'error', text: err?.message || 'حدث خطأ أثناء حفظ البيانات' });
    } finally {
      setIsSubmitting(false);
    }

    setTimeout(() => setSaveMessage(null), 3500);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleanUrgentBg = normalizeHexColor(urgentBgColor, DEFAULT_BREAKING_TICKER_CONFIG.urgent_bg_color);
      const cleanUrgentText = normalizeHexColor(
        urgentTextColor,
        computeAccessibleContrastTextColor(cleanUrgentBg)
      );
      const cleanImportantBg = normalizeHexColor(
        importantBgColor,
        DEFAULT_BREAKING_TICKER_CONFIG.important_bg_color
      );
      const cleanImportantText = normalizeHexColor(
        importantTextColor,
        computeAccessibleContrastTextColor(cleanImportantBg)
      );

      dbPhase2.saveNewsTickerSettings({
        speed: speedPreset,
        speed_seconds: Number(speedSeconds) || 60,
        max_items: Number(maxDisplayItems),
        pause_on_hover: pauseOnHover,
        is_enabled: isTickerEnabled,
        show_category_badge: showCategoryBadgeGlobal,
        ticker_brand: {
          title: brandTitle.trim() || DEFAULT_SOCIAL_TICKER_BRAND.title,
          icon: brandIcon || DEFAULT_SOCIAL_TICKER_BRAND.icon,
          text_color: normalizeHexColor(brandTextColor, DEFAULT_SOCIAL_TICKER_BRAND.text_color),
        },
        breaking_ticker: {
          ...(settings.breaking_ticker || {}),
          is_enabled: breakingEnabled,
          default_duration_minutes: Math.max(0, Math.min(43200, Math.round(Number(breakingDefaultMinutes) || 0))),
          speed: breakingSpeed,
          speed_seconds: Math.max(12, Math.min(180, Math.round(Number(breakingSpeedSeconds) || 38))),
          max_items: Math.max(1, Math.min(10, Math.round(Number(breakingMaxItems) || 5))),
          pause_on_hover: breakingPauseOnHover,
          urgent_bg_color: cleanUrgentBg,
          urgent_text_color: cleanUrgentText,
          important_bg_color: cleanImportantBg,
          important_text_color: cleanImportantText,
        },
      });

      setSaveMessage({
        type: 'success',
        text: 'تم حفظ وتطبيق إعدادات شريط الأخبار والشريط العاجل وتخصيص الشارة بنجاح!',
      });
      setIsSettingsOpen(false);
      loadData();
    } catch {
      setSaveMessage({ type: 'error', text: 'حدث خطأ أثناء حفظ الإعدادات' });
    }
    setTimeout(() => setSaveMessage(null), 3500);
  };



  const handleAddCustomNewsCategory = async () => {
    const cleanName = newCustomCatName.trim();
    if (!cleanName) return;
    if (
      unifiedCategories.some((c) => c.name.trim().toLowerCase() === cleanName.toLowerCase())
    ) {
      setSaveMessage({ type: 'error', text: `التصنيف «${cleanName}» موجود مسبقاً ضمن التصنيفات الموحدة.` });
      setTimeout(() => setSaveMessage(null), 3000);
      return;
    }
    const existingSlugs = new Set(unifiedCategories.map((c) => c.slug));
    const slug = makeCustomTickerCategorySlug(cleanName, existingSlugs);
    try {
      const dbRes = await dbService.saveCategoryAsync({
        name: cleanName,
        slug,
        module: 'news_ticker',
        is_active: true,
      });
      await dbService.setUnifiedCategoryMetadataAsync([slug, cleanName, dbRes?.item?.id || slug], {
        group: 'news_field',
        color: 'blue',
        scopes: ['ticker', 'awareness'],
        default_badge: cleanName,
        default_action_url: '/news-events',
      });
    } catch {}

    setCategory(slug as NewsTickerCategory);
    setBadgeText(cleanName);
    setNewCustomCatName('');
    setIsAddingCustomCat(false);
    setUnifiedCategories(dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true }));
    loadData();
    setSaveMessage({ type: 'success', text: `تمت إضافة التصنيف الموحد «${cleanName}» ومزامنته مع قاعدة البيانات!` });
    setTimeout(() => setSaveMessage(null), 3000);
  };

  const handleSaveEditCustomNewsCategory = async (cat: NewsTickerCustomCategory) => {
    const cleanName = editingCustomCatName.trim();
    if (!cleanName) return;
    if (
      unifiedCategories.some(
        (c) => c.id !== cat.id && c.name.trim().toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      setSaveMessage({ type: 'error', text: `التصنيف «${cleanName}» موجود مسبقاً.` });
      setTimeout(() => setSaveMessage(null), 3000);
      return;
    }
    const prevName = cat.name;
    const matchingDbCat = dbService
      .getCategories()
      .find((dc) => dc.id === cat.id || dc.slug === cat.slug || dc.name.trim() === prevName.trim());
    if (matchingDbCat) {
      await dbService
        .saveCategoryAsync({
          ...matchingDbCat,
          name: cleanName,
        })
        .catch(() => {});
    }
    await dbService
      .setUnifiedCategoryMetadataAsync([cat.slug, cleanName, cat.id], {
        default_badge: cleanName,
      })
      .catch(() => {});
    if (badgeText.trim() === prevName.trim()) {
      setBadgeText(cleanName);
    }
    setEditingCustomCatId(null);
    setEditingCustomCatName('');
    setUnifiedCategories(dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true }));
    loadData();
    setSaveMessage({ type: 'success', text: `تم تعديل التصنيف الموحد إلى «${cleanName}» بنجاح!` });
    setTimeout(() => setSaveMessage(null), 3000);
  };

  const handleDeleteCustomNewsCategory = async (cat: NewsTickerCustomCategory) => {
    const matchingDbCat = dbService
      .getCategories()
      .find((dc) => dc.id === cat.id || dc.slug === cat.slug || dc.name.trim() === cat.name.trim());
    if (matchingDbCat) {
      await dbService.deleteCategoryAsync(matchingDbCat.id).catch(() => {});
    }
    setUnifiedCategories(dbService.getUnifiedCategories({ scope: 'ticker', onlyActive: true }));
    loadData();
    setSaveMessage({ type: 'success', text: `تم حذف التصنيف «${cat.name}» من قاعدة البيانات بنجاح.` });
    setTimeout(() => setSaveMessage(null), 3000);
  };

  const handleToggleActive = (item: NewsTickerItem) => {
    dbPhase2.toggleNewsTickerActive(item.id);
    loadData();
  };

  const handleToggleVisibility = (item: NewsTickerItem) => {
    dbPhase2.toggleNewsTickerVisibility(item.id);
    loadData();
  };

  const handleToggleShowCategory = (item: NewsTickerItem) => {
    dbPhase2.toggleNewsTickerShowCategory(item.id);
    loadData();
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete || deletingId === itemToDelete.id) return;
    const targetItem = itemToDelete;
    setDeletingId(targetItem.id);
    try {
      const result = await trashService.softDeleteNewsTickerAsync(targetItem.id);
      loadData();
      if (result.success) {
        setSaveMessage({
          type: 'success',
          text: `تم نقل الخبر «${targetItem.title}» إلى المحذوفات لمدة 30 يوماً قبل الحذف النهائي.`,
        });
      } else {
        setSaveMessage({
          type: 'error',
          text: result.error || 'تعذر نقل الخبر إلى المحذوفات.',
        });
      }
    } catch {
      setSaveMessage({
        type: 'error',
        text: 'حدث خطأ أثناء نقل الخبر إلى المحذوفات.',
      });
    } finally {
      setDeletingId(null);
      setItemToDelete(null);
      setTimeout(() => setSaveMessage(null), 4500);
    }
  };

  // فحص حالة الجدولة والصلاحية الزمنية (شاملاً مؤقت العاجل/الهام بالساعة)
  const getItemScheduleStatus = (item: NewsTickerItem) => {
    const now = new Date();
    const nowMs = now.getTime();
    const breakingKind = classifyBreakingNewsKind(item, settings, unifiedCategories);

    if (item.start_date) {
      const start = new Date(item.start_date);
      if (now < start) {
        return { label: `مجدول (${item.start_date})`, color: 'bg-blue-50 text-blue-700 border-blue-200' };
      }
    }

    if (breakingKind) {
      const prefix = breakingKind === 'urgent' ? 'عاجل' : 'هام';
      const expMs = resolveBreakingItemExpiresAtMs(item, settings);
      if (expMs !== null) {
        const rem = formatRemainingBreakingDurationArabic(expMs, nowMs);
        if (expMs <= nowMs) {
          return {
            label: `${prefix} • ${rem || 'منتهي الصلاحية'}`,
            color: 'bg-rose-50 text-rose-700 border-rose-200',
          };
        }
        return {
          label: `${prefix} • ${rem}`,
          color:
            breakingKind === 'urgent'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-amber-50 text-amber-800 border-amber-200',
        };
      }
      return {
        label: `${prefix} • بث مستمر`,
        color:
          breakingKind === 'urgent'
            ? 'bg-rose-50 text-rose-700 border-rose-200'
            : 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }

    if (item.expires_at) {
      const expMs = Date.parse(item.expires_at);
      if (Number.isFinite(expMs)) {
        const rem = formatRemainingBreakingDurationArabic(expMs, nowMs);
        if (expMs <= nowMs) {
          return { label: rem || 'منتهي الصلاحية', color: 'bg-rose-50 text-rose-700 border-rose-200' };
        }
        return { label: rem || 'ساري', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      }
    }

    if (item.end_date) {
      const end = new Date(item.end_date);
      end.setHours(23, 59, 59, 999);
      if (now > end) {
        return { label: `منتهي الصلاحية (${item.end_date})`, color: 'bg-rose-50 text-rose-700 border-rose-200' };
      }
      return { label: `ساري حتى (${item.end_date})`, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    return { label: 'ساري ومستمر', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  };

  // تصفية العناصر المعروضة مع الحفاظ على ترتيب الأحدث نشراً أولاً
  const filteredItems = sortNewsTickerNewestFirst(
    items.filter((item) => {
      const effectiveCat = resolveEffectiveTickerCategory(item, settings);
      const matchesSearch =
        (item.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.summary || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.badge_text || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = categoryFilter === 'all' || effectiveCat === categoryFilter;

      let matchesStatus = true;
      const now = new Date();
      if (statusFilter === 'active_visible') {
        matchesStatus = item.is_active !== false && item.is_visible !== false;
      } else if (statusFilter === 'paused') {
        matchesStatus = item.is_active === false;
      } else if (statusFilter === 'hidden') {
        matchesStatus = item.is_visible === false;
      } else if (statusFilter === 'auto') {
        matchesStatus = Boolean(item.is_auto_generated);
      } else if (statusFilter === 'expired') {
        const expMs = classifyBreakingNewsKind(item, settings, unifiedCategories)
          ? resolveBreakingItemExpiresAtMs(item, settings)
          : item.expires_at
            ? Date.parse(item.expires_at)
            : null;
        matchesStatus = Boolean(
          (expMs !== null && Number.isFinite(expMs) && expMs <= now.getTime()) ||
            (item.end_date && now > new Date(item.end_date))
        );
      }

      return matchesSearch && matchesCategory && matchesStatus;
    })
  );

  // الإحصائيات العلوية
  const totalCount = items.length;
  const activeCount = items.filter((i) => i.is_active !== false && i.is_visible !== false).length;
  const pausedCount = items.filter((i) => i.is_active === false).length;
  const autoCount = items.filter((i) => Boolean(i.is_auto_generated)).length;

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'campaign':
        return Flame;
      case 'initiative':
        return Lightbulb;
      case 'project':
        return FolderKanban;
      case 'impact_maker':
        return Award;
      case 'news':
        return Newspaper;
      default:
        return Tag;
    }
  };

  const getCategoryBadge = (catOrItem: NewsTickerCategory | NewsTickerItem) => {
    const slug =
      typeof catOrItem === 'string'
        ? catOrItem
        : resolveEffectiveTickerCategory(catOrItem, settings);
    const style = resolveTickerCategoryStyle(slug, settings, tickerCategories);
    return {
      label: style.label,
      bg: style.adminBadge,
      icon: getCategoryIcon(slug),
    };
  };

  return (
    <div className="space-y-5 text-right w-full max-w-full" dir="rtl">
      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-100 text-blue-800 rounded-xl shrink-0">
              <Newspaper className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">إدارة «شريط أخبار الاجتماعية»</h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (onOpenUnifiedCategories) {
                onOpenUnifiedCategories();
              } else {
                setIsCategoriesModalOpen(true);
              }
            }}
            title="إدارة التصنيفات"
            aria-label="إدارة التصنيفات"
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl transition flex items-center justify-center cursor-pointer shrink-0"
          >
            <Tags className="w-4 h-4 text-blue-700" />
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
            title="إعدادات السرعة وقواعد العرض"
            aria-label="إعدادات السرعة وقواعد العرض"
            className="p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl transition flex items-center justify-center cursor-pointer shadow-xs shrink-0"
          >
            <Sliders className="w-4 h-4 text-amber-700" />
          </button>

          <button
            type="button"
            onClick={() => {
              dbPhase2.syncAllFromSupabase(true).then(loadData).catch(loadData);
            }}
            title="تحديث ومزامنة البيانات"
            aria-label="تحديث ومزامنة البيانات"
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition cursor-pointer shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            title="إضافة خبر جديد"
            aria-label="إضافة خبر جديد"
            className="p-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl transition flex items-center justify-center cursor-pointer shadow-sm shadow-blue-700/20 shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* تنبيه الإشعارات */}
      {saveMessage && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-3 text-xs font-bold animate-fadeIn ${
            saveMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {saveMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{saveMessage.text}</span>
        </div>
      )}

      {/* 2. بطاقة إعدادات سرعة وعرض الشريط (Speed & Rules Settings Panel) */}
      {isSettingsOpen && (
        <div className="bg-gradient-to-br from-amber-50/80 via-white to-blue-50/50 p-4 sm:p-5 rounded-2xl border border-amber-200 shadow-sm space-y-4 animate-scaleUp">
          <div className="flex items-center justify-between pb-3 border-b border-amber-200/80">
            <div className="flex items-center gap-2">
              <Gauge className="w-5 h-5 text-amber-700" />
              <h3 className="text-sm font-black text-slate-900">
                لوحة التحكم بالسرعة وقواعد عرض شريط الأخبار
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* ضبط السرعة */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  سرعة مرور الأخبار في الشريط (Ticker Speed)
                </label>
                <select
                  value={speedPreset}
                  onChange={(e) => {
                    const preset = e.target.value as TickerSpeedPreset;
                    setSpeedPreset(preset);
                    if (preset === 'very_slow') setSpeedSeconds(90);
                    else if (preset === 'slow') setSpeedSeconds(70);
                    else if (preset === 'normal') setSpeedSeconds(50);
                    else if (preset === 'fast') setSpeedSeconds(35);
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer font-bold"
                >
                  <option value="very_slow">هادئة جداً (90 ثانية - حركة بطيئة وواضحة)</option>
                  <option value="slow">بطيئة ومريحة (70 ثانية - موصى بها للقراءة)</option>
                  <option value="normal">متوسطة (50 ثانية)</option>
                  <option value="fast">سريعة (35 ثانية)</option>
                  <option value="custom">قيمة مخصصة بالثواني...</option>
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  التحكم في وقت دورة الحركة الكاملة، كلما زاد الوقت كانت الحركة أهدأ وأسهل في القراءة.
                </p>
              </div>

              {/* القيمة بالثواني في حال الاختيار المخصص */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  مدة الدورة بالثواني (Animation Duration)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="15"
                    max="180"
                    value={speedSeconds}
                    onChange={(e) => {
                      setSpeedSeconds(Number(e.target.value));
                      setSpeedPreset('custom');
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono font-bold"
                  />
                  <span className="text-xs font-bold text-slate-500 shrink-0">ثانية</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  القيمة المطبقة الحالية: <span className="font-bold text-blue-700">{speedSeconds} ثانية</span>
                </p>
              </div>

              {/* عدد العناصر المعروضة في نفس الوقت */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  الحد الأقصى للأخبار في الشريط (Display Limit)
                </label>
                <select
                  value={maxDisplayItems}
                  onChange={(e) => setMaxDisplayItems(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer font-bold"
                >
                  <option value="0">عرض كل الأخبار النشطة (غير محدود)</option>
                  <option value="3">أعلى 3 أخبار فقط</option>
                  <option value="5">أعلى 5 أخبار</option>
                  <option value="8">أعلى 8 أخبار</option>
                  <option value="10">أعلى 10 أخبار</option>
                  <option value="15">أعلى 15 خبراً</option>
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  تظهر أحدث الأخبار نشراً أولاً، وعند تجاوز الحد الأقصى يتم إخفاء الأخبار الأقدم آلياً مع حفظها في الأرشيف.
                </p>
              </div>
            </div>

            {/* مفاتيح التبديل السريعة */}
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-amber-200/60">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pauseOnHover}
                  onChange={(e) => setPauseOnHover(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-800">
                  تفعيل التوقف التلقائي عند تمرير المؤشر أو اللمس (Pause on Hover)
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTickerEnabled}
                  onChange={(e) => setIsTickerEnabled(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-800">
                  إظهار شريط الأخبار في الواجهة الرئيسية للموقع
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCategoryBadgeGlobal}
                  onChange={(e) => setShowCategoryBadgeGlobal(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-800">
                  إظهار التصنيف العام في شريط الأخبار
                </span>
              </label>
            </div>

            {/* القسم أ: تخصيص شارة شريط «الاجتماعية» الرئيسي (المهمة 5) */}
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-700" />
                  <h4 className="text-xs font-black text-slate-900">
                    تخصيص شارة «شريط أخبار الاجتماعية» (الاسم + الأيقونة + لون النص)
                  </h4>
                </div>
                {/* معاينة حية للشارة */}
                {(() => {
                  const PreviewIcon =
                    BRAND_ICON_OPTIONS.find((opt) => opt.key === brandIcon)?.Icon || Newspaper;
                  return (
                    <div className="inline-flex items-center gap-1.5 bg-[#1666eb] border border-blue-400/50 rounded-xl px-3 py-1.5 shadow-xs">
                      <PreviewIcon className="w-3.5 h-3.5 shrink-0" style={{ color: brandTextColor }} />
                      <span
                        className="text-xs font-black tracking-wide whitespace-nowrap"
                        style={{ color: brandTextColor }}
                      >
                        {brandTitle.trim() || DEFAULT_SOCIAL_TICKER_BRAND.title}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {/* اسم الشارة */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    اسم شارة الشريط الرئيسي
                  </label>
                  <input
                    type="text"
                    value={brandTitle}
                    onChange={(e) => setBrandTitle(e.target.value)}
                    placeholder="مثال: أخبار الاجتماعية"
                    maxLength={40}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-bold"
                  />
                </div>

                {/* لون نص وأيقونة الشارة */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    لون نص وأيقونة الشارة
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {SOCIAL_BRAND_TEXT_SWATCHES.map((sw) => {
                      const active = brandTextColor.toLowerCase() === sw.hex;
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() => setBrandTextColor(sw.hex)}
                          title={sw.label}
                          className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition flex items-center justify-center ${
                            active ? 'ring-2 ring-blue-700 scale-105 border-slate-900' : 'border-slate-300'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-slate-900" />}
                        </button>
                      );
                    })}
                    <label
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-[11px] font-bold text-slate-700 cursor-pointer hover:bg-slate-50"
                      title="اختيار لون مخصص"
                    >
                      <input
                        type="color"
                        value={brandTextColor}
                        onChange={(e) => setBrandTextColor(e.target.value)}
                        className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                      />
                      <span className="font-mono">{brandTextColor}</span>
                    </label>
                  </div>
                </div>

                {/* اختيار الأيقونة */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    أيقونة الشارة
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {BRAND_ICON_OPTIONS.map((opt) => {
                      const OptIcon = opt.Icon;
                      const active = brandIcon === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setBrandIcon(opt.key)}
                          title={opt.label}
                          className={`p-2 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                          }`}
                        >
                          <OptIcon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* القسم ب: إعدادات شريط الأخبار العاجلة والهامة المستقل (المهمتان 2 و 3) */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-50/70 via-white to-amber-50/70 border border-rose-200/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-rose-200/70">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-rose-600" />
                  <div>
                    <h4 className="text-xs font-black text-slate-900">
                      إعدادات شريط الأخبار العاجلة والهامة المستقل (عاجل / هام)
                    </h4>
                    <p className="text-[10px] text-slate-500">
                      يلتقط الأخبار المفعّلة ضمن تصنيف «عاجل» أو «هام» ويعرضها أعلى الشريط الرئيسي ويختفي آلياً فور انتهاء الصلاحية.
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={breakingEnabled}
                    onChange={(e) => setBreakingEnabled(e.target.checked)}
                    className="w-4 h-4 text-rose-600 rounded-md focus:ring-rose-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
                    تفعيل شريط العاجل والهام
                  </span>
                </label>
              </div>

              {/* مدة الظهور الافتراضية + السرعة + الحد الأقصى */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    المدة الافتراضية للعاجل والهام
                  </label>
                  <select
                    value={
                      [0, 60, 180, 360, 720, 1440, 2880].includes(breakingDefaultMinutes)
                        ? breakingDefaultMinutes
                        : -1
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (val >= 0) setBreakingDefaultMinutes(val);
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 font-bold cursor-pointer"
                  >
                    <option value={60}>ساعة واحدة (60 دقيقة)</option>
                    <option value={180}>3 ساعات</option>
                    <option value={360}>6 ساعات (افتراضي)</option>
                    <option value={720}>12 ساعة</option>
                    <option value={1440}>24 ساعة (يوم كامل)</option>
                    <option value={2880}>48 ساعة (يومان)</option>
                    <option value={0}>مستمر (إلا إذا حُدد وقت انتهاء)</option>
                    {![0, 60, 180, 360, 720, 1440, 2880].includes(breakingDefaultMinutes) && (
                      <option value={-1}>مخصص ({breakingDefaultMinutes} دقيقة)</option>
                    )}
                  </select>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <input
                      type="number"
                      min="0"
                      max="43200"
                      value={breakingDefaultMinutes}
                      onChange={(e) => setBreakingDefaultMinutes(Math.max(0, Number(e.target.value) || 0))}
                      className="w-24 px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white font-mono font-bold"
                    />
                    <span className="text-[10px] text-slate-500">دقيقة (0 = مستمر)</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    سرعة مرور الشريط العاجل
                  </label>
                  <select
                    value={breakingSpeed}
                    onChange={(e) => {
                      const p = e.target.value as BreakingTickerSpeedPreset;
                      setBreakingSpeed(p);
                      if (p === 'slow') setBreakingSpeedSeconds(58);
                      else if (p === 'normal') setBreakingSpeedSeconds(38);
                      else if (p === 'fast') setBreakingSpeedSeconds(22);
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 font-bold cursor-pointer"
                  >
                    <option value="slow">هادئة (58 ثانية)</option>
                    <option value="normal">متوسطة (38 ثانية)</option>
                    <option value="fast">سريعة (22 ثانية)</option>
                    <option value="custom">مخصصة بالثواني</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    السرعة بالثواني (12 - 180)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="12"
                      max="180"
                      value={breakingSpeedSeconds}
                      onChange={(e) => {
                        setBreakingSpeedSeconds(Number(e.target.value) || 38);
                        setBreakingSpeed('custom');
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono font-bold"
                    />
                    <span className="text-xs font-bold text-slate-500 shrink-0">ث</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    الحد الأقصى للعاجل (1 - 10)
                  </label>
                  <select
                    value={breakingMaxItems}
                    onChange={(e) => setBreakingMaxItems(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 font-bold cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        أحدث {n} {n === 1 ? 'خبر عاجل' : n === 2 ? 'خبرين' : 'أخبار'}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1.5 mt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={breakingPauseOnHover}
                      onChange={(e) => setBreakingPauseOnHover(e.target.checked)}
                      className="w-3.5 h-3.5 text-rose-600 rounded cursor-pointer"
                    />
                    <span className="text-[11px] font-bold text-slate-700">توقف عند اللمس/التمرير</span>
                  </label>
                </div>
              </div>

              {/* تخصيص ألوان شارة «عاجل» وشارة «هام» (المهمة 3) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                {/* شارة عاجل */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-rose-600" />
                      <span>ألوان شارة «عاجل»</span>
                    </span>
                    <span
                      className="px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1.5 shadow-xs"
                      style={{ backgroundColor: urgentBgColor, color: urgentTextColor }}
                    >
                      <Zap className="w-3 h-3 fill-current" />
                      <span>عاجل</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {BREAKING_COLOR_PRESETS.map((preset) => {
                      const active = urgentBgColor.toLowerCase() === preset.hex;
                      return (
                        <button
                          key={`urgent-${preset.hex}`}
                          type="button"
                          onClick={() => {
                            setUrgentBgColor(preset.hex);
                            setUrgentTextColor(computeAccessibleContrastTextColor(preset.hex));
                          }}
                          title={preset.label}
                          className={`w-6 h-6 rounded-lg cursor-pointer transition flex items-center justify-center ${
                            active ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        >
                          {active && (
                            <Check
                              className="w-3.5 h-3.5"
                              style={{ color: computeAccessibleContrastTextColor(preset.hex) }}
                            />
                          )}
                        </button>
                      );
                    })}
                    <label className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[10px] font-bold text-slate-700 cursor-pointer">
                      <span>خلفية</span>
                      <input
                        type="color"
                        value={urgentBgColor}
                        onChange={(e) => {
                          const nextBg = e.target.value;
                          setUrgentBgColor(nextBg);
                          setUrgentTextColor(computeAccessibleContrastTextColor(nextBg));
                        }}
                        className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[10px] font-bold text-slate-700 cursor-pointer">
                      <span>نص</span>
                      <input
                        type="color"
                        value={urgentTextColor}
                        onChange={(e) => setUrgentTextColor(e.target.value)}
                        className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {/* شارة هام */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-amber-600" />
                      <span>ألوان شارة «هام»</span>
                    </span>
                    <span
                      className="px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1.5 shadow-xs"
                      style={{ backgroundColor: importantBgColor, color: importantTextColor }}
                    >
                      <Radio className="w-3 h-3" />
                      <span>هام</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {BREAKING_COLOR_PRESETS.map((preset) => {
                      const active = importantBgColor.toLowerCase() === preset.hex;
                      return (
                        <button
                          key={`important-${preset.hex}`}
                          type="button"
                          onClick={() => {
                            setImportantBgColor(preset.hex);
                            setImportantTextColor(computeAccessibleContrastTextColor(preset.hex));
                          }}
                          title={preset.label}
                          className={`w-6 h-6 rounded-lg cursor-pointer transition flex items-center justify-center ${
                            active ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        >
                          {active && (
                            <Check
                              className="w-3.5 h-3.5"
                              style={{ color: computeAccessibleContrastTextColor(preset.hex) }}
                            />
                          )}
                        </button>
                      );
                    })}
                    <label className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[10px] font-bold text-slate-700 cursor-pointer">
                      <span>خلفية</span>
                      <input
                        type="color"
                        value={importantBgColor}
                        onChange={(e) => {
                          const nextBg = e.target.value;
                          setImportantBgColor(nextBg);
                          setImportantTextColor(computeAccessibleContrastTextColor(nextBg));
                        }}
                        className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[10px] font-bold text-slate-700 cursor-pointer">
                      <span>نص</span>
                      <input
                        type="color"
                        value={importantTextColor}
                        onChange={(e) => setImportantTextColor(e.target.value)}
                        className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* معاينة حية لشريط البث الإخباري */}
              <div className="bg-white rounded-xl border border-slate-200 p-2 flex items-center gap-2.5 overflow-hidden shadow-xs">
                <span
                  className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black"
                  style={{ backgroundColor: urgentBgColor, color: urgentTextColor }}
                >
                  <Zap className="w-3 h-3 fill-current" />
                  <span>عاجل</span>
                </span>
                <span className="text-xs font-black text-slate-900 truncate">
                  معاينة حية: هكذا يظهر الخبر العاجل والهام أعلى شريط أخبار الاجتماعية
                </span>
                <span
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black mr-auto"
                  style={{ backgroundColor: importantBgColor, color: importantTextColor }}
                >
                  هام
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>حفظ وتطبيق إعدادات الشريط فورياً</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. بطاقات الإحصائيات السريعة */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 block">إجمالي العناصر</span>
            <span className="text-lg sm:text-xl font-black text-slate-900 mt-0.5 block">{totalCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-blue-50 text-blue-700">
            <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 block">المعروضة بالواجهة</span>
            <span className="text-lg sm:text-xl font-black text-emerald-600 mt-0.5 block">{activeCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
            <Eye className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 block">موقوفة مؤقتاً</span>
            <span className="text-lg sm:text-xl font-black text-amber-600 mt-0.5 block">{pausedCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-amber-50 text-amber-700">
            <Pause className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 block">نشر آلي</span>
            <span className="text-lg sm:text-xl font-black text-purple-600 mt-0.5 block">{autoCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-purple-50 text-purple-700">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>
      </div>

      {/* 4. شريط البحث والتصفية */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="البحث في شريط الأخبار..."
              className="w-full pl-3 pr-9 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="flex-1 sm:flex-none px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="all">كل التصنيفات</option>
              {UNIFIED_CATEGORY_GROUPS.map((grp) => {
                const grpItems = unifiedCategories.filter((u) => u.group === grp.key);
                if (grpItems.length === 0) return null;
                return (
                  <optgroup key={grp.key} label={grp.label}>
                    {grpItems.map((cat) => (
                      <option key={cat.id} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 sm:flex-none px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="all">كل الحالات</option>
              <option value="active_visible">نشط ومعروض</option>
              <option value="paused">موقوف مؤقتاً</option>
              <option value="hidden">مخفي من الشريط</option>
              <option value="auto">منشور آلياً</option>
              <option value="expired">منتهي الصلاحية</option>
            </select>
          </div>
        </div>
      </div>

      {/* 5. عرض العناصر: بطاقات متجاوبة للهواتف وجدول للشاشات الكبيرة (100% Mobile Responsive) */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Newspaper}
          title="لا توجد أخبار مطابقة"
          description="لم يتم العثور على أي خبر أو تحديث يطابق معايير البحث الحالية."
          actionText="إضافة خبر جديد"
          onAction={handleOpenCreateModal}
          className="bg-white border-slate-200 py-10"
        />
      ) : (
        <>
          {/* عرض البطاقات للهواتف الذكية (Mobile Cards View) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredItems.map((item) => {
              const meta = getCategoryBadge(item);
              const Icon = meta.icon;
              const isItemActive = item.is_active !== false;
              const isItemVisible = item.is_visible !== false;
              const isItemCatShown = shouldShowTickerCategoryBadge(item, settings);
              const scheduleStatus = getItemScheduleStatus(item);

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3 transition ${
                    !isItemActive ? 'opacity-65 bg-slate-50/60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.image_url && item.image_url !== '/logo-reform.svg' ? (
                        <img
                          src={item.image_url}
                          alt=""
                          className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700 shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 text-xs line-clamp-1">{item.title}</h4>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleToggleShowCategory(item)}
                            title={isItemCatShown ? 'انقر لإخفاء التصنيف في الشريط' : 'انقر لإظهار التصنيف في الشريط'}
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md border transition cursor-pointer ${meta.bg} ${
                              !isItemCatShown ? 'opacity-50 line-through' : ''
                            }`}
                          >
                            <Icon className="w-2.5 h-2.5" />
                            <span>{item.badge_text || meta.label}</span>
                          </button>
                          {!isItemCatShown && (
                            <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
                              التصنيف مخفي
                            </span>
                          )}
                          {resolveTickerItemShowInFeatured(item, settings) &&
                            Boolean(sanitizeSlideImageUrl(item.image_url)) && (
                              <span className="text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md">
                                بالخبر الرئيسي
                              </span>
                            )}
                          {item.is_auto_generated && (
                            <span className="text-[9px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded-md">
                              آلي
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(item)}
                        className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-lg transition"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemToDelete(item)}
                        disabled={deletingId === item.id}
                        title="حذف من الشريط"
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {item.summary && (
                    <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2 bg-slate-50 p-2 rounded-xl">
                      {item.summary}
                    </p>
                  )}

                  <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-100 flex-wrap gap-2">
                    <span className={`px-2 py-0.5 rounded-md border font-medium ${scheduleStatus.color}`}>
                      {scheduleStatus.label}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(item)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
                          isItemActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {isItemActive ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5" />}
                        <span>{isItemActive ? 'مفعل' : 'موقوف'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(item)}
                        className={`p-1 rounded-lg border transition ${
                          isItemVisible
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {isItemVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* عرض الجدول للشاشات المتوسطة والكبيرة (Desktop & Tablet Table View) */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-3 px-4">الخبر / المحتوى</th>
                    <th className="py-3 px-3">التصنيف والوسام</th>
                    <th className="py-3 px-3">فترة الصلاحية والجدولة</th>
                    <th className="py-3 px-3 text-center">التفعيل</th>
                    <th className="py-3 px-3 text-center">الظهور</th>
                    <th className="py-3 px-4 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((item) => {
                    const meta = getCategoryBadge(item);
                    const Icon = meta.icon;
                    const isItemActive = item.is_active !== false;
                    const isItemVisible = item.is_visible !== false;
                    const isItemCatShown = shouldShowTickerCategoryBadge(item, settings);
                    const scheduleStatus = getItemScheduleStatus(item);

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-slate-50/80 transition ${
                          !isItemActive ? 'opacity-60 bg-slate-50/40' : ''
                        }`}
                      >
                        {/* 1. الخبر والمحتوى */}
                        <td className="py-3.5 px-4 max-w-sm">
                          <div className="flex items-center gap-3">
                            {item.image_url && item.image_url !== '/logo-reform.svg' ? (
                              <img
                                src={item.image_url}
                                alt=""
                                className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700 shrink-0">
                                <Icon className="w-5 h-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <h4 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-1">
                                {item.title}
                              </h4>
                              {item.summary && (
                                <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                  {item.summary}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 2. التصنيف والوسام */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleShowCategory(item)}
                              title={isItemCatShown ? 'انقر لإخفاء التصنيف العام في الشريط' : 'انقر لإظهار التصنيف العام في الشريط'}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold w-fit transition cursor-pointer ${meta.bg} ${
                                !isItemCatShown ? 'opacity-50 line-through' : ''
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{item.badge_text || meta.label}</span>
                            </button>
                            {!isItemCatShown && (
                              <span className="text-[9px] font-bold text-slate-500">التصنيف مخفي بالشريط</span>
                            )}
                            {resolveTickerItemShowInFeatured(item, settings) &&
                              Boolean(sanitizeSlideImageUrl(item.image_url)) && (
                                <span className="text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md w-fit">
                                  معروض بالخبر الرئيسي
                                </span>
                              )}
                          </div>
                        </td>

                        {/* 3. الصلاحية والجدولة */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span className={`px-2 py-0.5 rounded-md border text-[10px] font-medium w-fit ${scheduleStatus.color}`}>
                              {scheduleStatus.label}
                            </span>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400">
                              <span>أولوية: {item.priority || 0}</span>
                              {item.is_auto_generated && (
                                <span className="text-purple-700 font-bold bg-purple-50 px-1.5 rounded">نشر آلي</span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 4. حالة التفعيل */}
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            title={isItemActive ? 'توقيف مؤقت' : 'تفعيل'}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 mx-auto ${
                              isItemActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            {isItemActive ? (
                              <>
                                <Play className="w-3 h-3 fill-current" />
                                <span>مفعل</span>
                              </>
                            ) : (
                              <>
                                <Pause className="w-3 h-3" />
                                <span>موقوف</span>
                              </>
                            )}
                          </button>
                        </td>

                        {/* 5. حالة الظهور */}
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleVisibility(item)}
                            title={isItemVisible ? 'إخفاء من الشريط' : 'إظهار في الشريط'}
                            className={`p-1.5 rounded-lg border transition cursor-pointer mx-auto flex items-center justify-center ${
                              isItemVisible
                                ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            {isItemVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                        </td>

                        {/* 6. الإجراءات */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(item)}
                              title="تعديل تفاصيل الخبر"
                              className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemToDelete(item)}
                              disabled={deletingId === item.id}
                              title="حذف من الشريط"
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer disabled:opacity-40"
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
          </div>
        </>
      )}

      {/* 6. نافذة إضافة وتعديل الخبر مع فترات الصلاحية (Add / Edit Modal) */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/70 backdrop-blur-xs animate-fadeIn"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 text-right p-5 sm:p-6 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-5">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-100 text-blue-800 rounded-xl">
                  <Newspaper className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black text-slate-900">
                  {editingItem ? 'تعديل بيانات خبر الشريط' : 'إضافة خبر جديد إلى شريط الأخبار'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {/* العنوان */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  عنوان الخبر / التحديث <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: إطلاق مشروع حاضنة الأعمال المجتمعية..."
                  className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* التصنيف ونوع الشارة */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">التصنيف العام</label>
                    <button
                      type="button"
                      onClick={() => setIsCategoriesModalOpen(true)}
                      className="text-[10px] font-bold text-blue-700 hover:text-blue-900 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Tags className="w-3 h-3" />
                      <span>إدارة التصنيفات</span>
                    </button>
                  </div>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as NewsTickerCategory)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer font-bold"
                  >
                    {UNIFIED_CATEGORY_GROUPS.map((grp) => {
                      const grpItems = unifiedCategories.filter((u) => u.group === grp.key);
                      if (grpItems.length === 0) return null;
                      return (
                        <optgroup key={grp.key} label={grp.label}>
                          {grpItems.map((cat) => (
                            <option key={cat.id} value={cat.slug}>
                              {cat.name}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                    {category && !unifiedCategories.some((c) => c.slug === category) && (
                      <option value={category}>
                        {resolveTickerCategoryStyle(String(category), settings, tickerCategories).name} (تصنيف محفوظ)
                      </option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نص الوسام / الشارة (Badge Text)
                  </label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="مثال: خبر رسمي، حملة جارية..."
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-blue-50/60 rounded-xl border border-blue-100">
                <label htmlFor="showItemCatCheck" className="text-xs font-bold text-slate-800 cursor-pointer">
                  إظهار التصنيف العام لهذا الخبر في شريط الأخبار
                </label>
                <input
                  type="checkbox"
                  id="showItemCatCheck"
                  checked={showCategoryForItem}
                  onChange={(e) => setShowCategoryForItem(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer"
                />
              </div>

              {/* تصنيفات الأخبار المخصصة: إدارة كاملة (إضافة / تعديل / حذف / اختيار سريع) */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-700">
                    تصنيفات الأخبار المخصصة:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingCustomCat((prev) => !prev);
                      setEditingCustomCatId(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة تصنيف مخصص</span>
                  </button>
                </div>

                {isAddingCustomCat && (
                  <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-blue-200">
                    <input
                      type="text"
                      value={newCustomCatName}
                      onChange={(e) => setNewCustomCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCustomNewsCategory();
                        }
                      }}
                      placeholder="اسم التصنيف المخصص (مثال: بيانات رسمية)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddCustomNewsCategory()}
                      className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      حفظ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingCustomCat(false);
                        setNewCustomCatName('');
                      }}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      إلغاء
                    </button>
                  </div>
                )}

                {customNewsCategories.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    لا توجد تصنيفات مخصصة حالياً؛ اضغط «إضافة تصنيف مخصص» لإنشاء تصنيف جديد.
                  </p>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {customNewsCategories.map((cat) => {
                      const isEditingThis = editingCustomCatId === cat.id;
                      const isSelectedBadge = badgeText.trim() === cat.name.trim();
                      if (isEditingThis) {
                        return (
                          <div
                            key={cat.id}
                            className="flex items-center gap-1.5 bg-white p-1.5 rounded-xl border border-blue-300 shadow-xs"
                          >
                            <input
                              type="text"
                              value={editingCustomCatName}
                              onChange={(e) => setEditingCustomCatName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveEditCustomNewsCategory(cat);
                                }
                              }}
                              className="w-32 px-2 py-1 text-[11px] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveEditCustomNewsCategory(cat)}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              حفظ
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCustomCatId(null);
                                setEditingCustomCatName('');
                              }}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={cat.id}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                            isSelectedBadge
                              ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                              : 'bg-white text-blue-700 border-slate-200 hover:border-blue-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setBadgeText(cat.name);
                              if (tickerCategories.some((tc) => tc.slug === cat.slug)) {
                                setCategory(cat.slug as NewsTickerCategory);
                              }
                            }}
                            className="cursor-pointer"
                          >
                            {cat.name}
                          </button>
                          <button
                            type="button"
                            title="تعديل التصنيف المخصص"
                            onClick={() => {
                              setEditingCustomCatId(cat.id);
                              setEditingCustomCatName(cat.name);
                              setIsAddingCustomCat(false);
                            }}
                            className={`p-0.5 rounded transition cursor-pointer ${
                              isSelectedBadge
                                ? 'text-white/85 hover:text-white hover:bg-white/15'
                                : 'text-slate-400 hover:text-blue-700 hover:bg-blue-50'
                            }`}
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="حذف التصنيف المخصص"
                            onClick={() => void handleDeleteCustomNewsCategory(cat)}
                            className={`p-0.5 rounded transition cursor-pointer ${
                              isSelectedBadge
                                ? 'text-white/85 hover:text-rose-200 hover:bg-white/15'
                                : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* فترة الظهور وتاريخ الصلاحية */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  <span>فترة الظهور والصلاحية (Display Schedule)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      تاريخ بدء الظهور (اختياري)
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      تاريخ انتهاء الظهور / الصلاحية (اختياري)
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                {/* تحديد صلاحية الخبر العاجل/الهام بالساعة والتاريخ الدقيق (المهمتان 2 و 4) */}
                {(() => {
                  const selectedKind = isBreakingNewsCategoryMatch(
                    String(category),
                    settings,
                    badgeText,
                    unifiedCategories
                  );
                  if (!selectedKind && !expiresAtLocal) return null;
                  const isUrgentKind = selectedKind !== 'important';
                  return (
                    <div
                      className={`p-3 rounded-xl border space-y-2.5 ${
                        isUrgentKind
                          ? 'bg-rose-50/75 border-rose-200'
                          : 'bg-amber-50/75 border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-xs font-black text-slate-900">
                          <Clock className={`w-4 h-4 ${isUrgentKind ? 'text-rose-600' : 'text-amber-600'}`} />
                          <span>
                            مؤقت صلاحية الخبر {isUrgentKind ? 'العاجل' : 'الهام'} بالساعة (إخفاء آلي للشريط عند الانتهاء)
                          </span>
                        </div>
                        {expiresAtLocal && (
                          <button
                            type="button"
                            onClick={() => setExpiresAtLocal('')}
                            className="text-[10px] font-bold text-slate-600 hover:text-rose-700 underline cursor-pointer"
                          >
                            مسح الموعد المحدد
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[
                          { label: '+1 ساعة', mins: 60 },
                          { label: '+3 ساعات', mins: 180 },
                          { label: '+6 ساعات', mins: 360 },
                          { label: '+12 ساعة', mins: 720 },
                          { label: '+24 ساعة', mins: 1440 },
                          { label: '+48 ساعة', mins: 2880 },
                        ].map((preset) => (
                          <button
                            key={preset.mins}
                            type="button"
                            onClick={() => setExpiresAtLocal(addMinutesToLocalInputValue(preset.mins))}
                            className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[10px] font-bold text-slate-800 cursor-pointer transition"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          توقيت الانتهاء الدقيق (اليوم والساعة والدقيقة)
                        </label>
                        <input
                          type="datetime-local"
                          value={expiresAtLocal}
                          onChange={(e) => setExpiresAtLocal(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                        />
                      </div>
                      <p className="text-[10px] text-slate-600">
                        {expiresAtLocal
                          ? 'سيختفي الخبر من شريط الأخبار العاجلة تلقائياً في الموعد المحدد أعلاه.'
                          : breakingDefaultMinutes > 0
                            ? `في حال تركه فارغاً، تُطبَّق المدة الافتراضية المحددة من الإعدادات (${breakingDefaultMinutes} دقيقة).`
                            : 'المدة الافتراضية مضبوطة على بث مستمر ما لم تحدد وقت انتهاء.'}
                      </p>
                    </div>
                  );
                })()}

                <p className="text-[10px] text-slate-500">
                  اتركهما فارغين للظهور المستمر، أو حدد تاريخ انتهاء ليختفي الخبر تلقائياً بعد حلوله دون حذفه من النظام.
                </p>
              </div>

              {/* الملخص */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  المحتوى / الملخص السريع
                </label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="موجز سريع يظهر في تفاصيل الخبر..."
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* الرابط التفاعلي */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  رابط الانتقال التفاعلي (Action URL)
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                    placeholder="مثال: #showcase-section أو /impact"
                    className="w-full pl-3 pr-9 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* صورة الخبر مع السحب والإفلات والرفع المباشر من الهاتف/الجهاز */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingImage(true);
                }}
                onDragLeave={() => setIsDraggingImage(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingImage(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void processNewsImageFile(dropped);
                }}
                className={`p-3 rounded-2xl border-2 border-dashed transition space-y-2 ${
                  isDraggingImage
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <label className="block text-xs font-bold text-slate-700">
                  صورة الخبر (اسحب وأفلت صورة هنا أو ارفعها من الجهاز)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="رابط الصورة أو ارفعها من الجهاز..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label
                    htmlFor={fileInputId}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 border border-slate-200"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isUploading ? 'جاري الرفع...' : 'رفع من الجهاز'}</span>
                  </label>
                  <input
                    id={fileInputId}
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileUpload}
                    className="hidden"
                  />
                </div>
                {uploadProgress && <MediaUploadProgressBar progress={uploadProgress} />}
                {imageUrl && (
                  <div className="flex items-center gap-2.5 pt-1">
                    <img
                      src={imageUrl}
                      alt="معاينة صورة الخبر"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                    />
                    <span className="text-[11px] font-bold text-emerald-700">تم إرفاق صورة الخبر بنجاح</span>
                  </div>
                )}
              </div>

              {/* الأولوية وخيارات العرض الرأسية المرتبة */}
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">أولوية الترتيب</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="space-y-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                  <label htmlFor="isActiveCheck" className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      id="isActiveCheck"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <span className="text-xs font-bold text-slate-700">تفعيل في الشريط</span>
                  </label>

                  <label htmlFor="isVisibleCheck" className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      id="isVisibleCheck"
                      checked={isVisible}
                      onChange={(e) => setIsVisible(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <span className="text-xs font-bold text-slate-700">إظهار للعامة</span>
                  </label>

                  <div className="pt-1 border-t border-slate-200/80 space-y-1">
                    <label htmlFor="showInFeaturedCheck" className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        id="showInFeaturedCheck"
                        checked={showInFeatured}
                        onChange={(e) => setShowInFeatured(e.target.checked)}
                        className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer shrink-0"
                      />
                      <span className="text-xs font-bold text-slate-800">إظهار في بطاقة الخبر الرئيسية</span>
                    </label>
                    {showInFeatured && (
                      <p
                        className={`text-[11px] pr-6 font-medium ${
                          sanitizeSlideImageUrl(imageUrl) ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {sanitizeSlideImageUrl(imageUrl)
                          ? 'سيظهر هذا الخبر في بطاقة الخبر الرئيسية بالواجهة.'
                          : 'ملاحظة: يُشترط إرفاق صورة خبر حقيقية (غير فارغة) لكي يظهر في بطاقة الخبر الرئيسية.'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* أزرار الحفظ والإلغاء */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || isUploading}
                  className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm shadow-blue-700/20 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSubmitting
                      ? editingItem
                        ? 'جاري التحديث...'
                        : 'جاري النشر...'
                      : editingItem
                        ? 'حفظ التعديلات'
                        : 'نشر الخبر في الشريط'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. نافذة تأكيد حذف الخبر من الشريط (Professional Confirmation Modal) */}
      {itemToDelete && (() => {
        const meta = getCategoryBadge(itemToDelete);
        const MetaIcon = meta.icon;
        const scheduleStatus = getItemScheduleStatus(itemToDelete);
        const isDeletingCurrent = deletingId === itemToDelete.id;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/65 backdrop-blur-xs animate-fadeIn"
            onClick={() => !isDeletingCurrent && setItemToDelete(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-rose-100 overflow-hidden text-right animate-scaleUp"
              onClick={(e) => e.stopPropagation()}
            >
              {/* رأس النافذة */}
              <div className="p-5 bg-gradient-to-l from-rose-50 via-rose-50/50 to-white border-b border-rose-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 border border-rose-200/80 flex items-center justify-center shadow-xs shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-slate-900">تأكيد حذف الخبر من الشريط</h3>
                    <p className="text-[11px] text-rose-700/80 font-semibold mt-0.5">
                      إجراء نهائي لا يمكن التراجع عنه بعد التأكيد
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !isDeletingCurrent && setItemToDelete(null)}
                  disabled={isDeletingCurrent}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-xl transition cursor-pointer disabled:opacity-40"
                  title="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* تفاصيل الخبر المستهدف */}
              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed font-medium">
                  هل أنت متأكد من رغبتك في حذف هذا الخبر نهائياً من{' '}
                  <span className="font-bold text-slate-900">«شريط أخبار الاجتماعية»</span>؟
                </p>

                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
                  <div className="flex items-start gap-3">
                    {itemToDelete.image_url && itemToDelete.image_url !== '/logo-reform.svg' ? (
                      <img
                        src={itemToDelete.image_url}
                        alt=""
                        className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700 shrink-0">
                        <MetaIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-black text-slate-900 leading-snug line-clamp-2">
                        {itemToDelete.title}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${meta.bg}`}>
                          <MetaIcon className="w-2.5 h-2.5" />
                          <span>{itemToDelete.badge_text || meta.label}</span>
                        </span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${scheduleStatus.color}`}>
                          {scheduleStatus.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {itemToDelete.summary && (
                    <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2 pt-2 border-t border-slate-200/70">
                      {itemToDelete.summary}
                    </p>
                  )}
                </div>

                <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200/80 text-[11px] text-amber-900 flex items-start gap-2 leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    سيتم مسح الخبر من الشريط المتحرك في الواجهة الرئيسية ومن قاعدة البيانات السحابية فوراً، وإذا كنت ترغب في إخفائه مؤقتاً فقط يمكنك استخدام زر الإخفاء أو الإيقاف بدلاً من الحذف.
                  </span>
                </div>
              </div>

              {/* أزرار التأكيد والإلغاء */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setItemToDelete(null)}
                  disabled={isDeletingCurrent}
                  className="px-4 py-2.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeletingCurrent}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-l from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 rounded-xl shadow-md shadow-rose-600/20 transition cursor-pointer disabled:opacity-60"
                >
                  {isDeletingCurrent ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>جاري الحذف...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>تأكيد الحذف</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 8. نافذة إدارة التصنيفات الموحدة من داخل نموذج الخبر (مربوطة مباشرة بجدول public.categories) */}
      {isCategoriesModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/70 backdrop-blur-xs animate-fadeIn"
          onClick={() => setIsCategoriesModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 text-right p-4 sm:p-6 animate-scaleUp space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsCategoriesModalOpen(false)}
                aria-label="إغلاق نافذة التصنيفات"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ContentManager
              embeddedMode
              defaultScopeFilter="ticker"
              onOpenFullCategoriesPage={
                onOpenUnifiedCategories
                  ? () => {
                      setIsCategoriesModalOpen(false);
                      setIsModalOpen(false);
                      onOpenUnifiedCategories();
                    }
                  : undefined
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};

