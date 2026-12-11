/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة الإعلام والتوعية (كتابات - فيديو - بودكاست - إنفوجرافيك) وإدارة أنواع المحتوى (CRUD & Visibility) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  BookOpen,
  Video,
  Mic,
  Trash2,
  Upload,
  Image as ImageIcon,
  Film,
  Music,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
  AlertTriangle,
  Sliders,
  Edit2,
  User,
  Share2,
  Star,
  X,
  FileText,
  Sparkles,
  Tv,
  Newspaper,
  Hash,
  Camera,
  BarChart3,
  Users,
  Briefcase,
  Radio,
  Heading2,
  Quote,
  Tags,
  Smartphone,
  Clock,
  Play,
} from 'lucide-react';
import { dbPhase2, extractYouTubeId, getVideoThumbnail } from '../../services/db_phase2';
import { CATEGORIES_UPDATED_EVENT, dbService } from '../../services/db';
import { trashService } from '../../services/trash';
import { AwarenessArticle, ContentTypeItem } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { RichTextTokens } from '../../components/RichTextTokens';
import { MediaUploadProgressBar } from '../../components/MediaUploadProgressBar';
import { authService } from '../../services/auth';
import { mediaService } from '../../services/media';
import { extractPlainTextFromEditorial, normalizeEditorialHashtags } from '../../utils/editorialContent';
import { resolveContentTypeDisplayMeta } from '../../utils/contentTypeHelpers';
import { resolveYouTubeFallbackUrl, upgradeYouTubeThumbnailUrl } from '../../utils/featuredNewsSlider';
import { computeAllAuthorSummaries } from '../../utils/authorAnalytics';
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  UploadProgressInfo,
  VIDEO_MAX_FILE_SIZE_BYTES,
  extractVideoMetadataAndThumbnail,
  isDirectVideoUrl,
  validateMediaFileSelection,
} from '../../utils/mediaProcessing';
import { cleanTransientUrlQueryParams, createIdempotencyKey } from '../../utils/publishIdempotency';
import {
  isExplicitReelArticle,
  normalizeReelDurationInput,
  resolveReelMediaSource,
  resolveReelThumbUrl,
} from '../../utils/reelsHelpers';
import {
  articleMatchesUnifiedCategoryFilter,
  resolveUnifiedCategoryStyleByKey,
  UNIFIED_CATEGORY_GROUPS,
  UnifiedCategoryItem,
} from '../../utils/unifiedCategories';

export interface MediaAwarenessAdminViewProps {
  onOpenUnifiedCategories?: () => void;
}

export const MediaAwarenessAdminView: React.FC<MediaAwarenessAdminViewProps> = ({
  onOpenUnifiedCategories,
}) => {
  const [articles, setArticles] = useState<AwarenessArticle[]>(dbPhase2.getAwarenessArticles());
  const [contentTypes, setContentTypes] = useState<ContentTypeItem[]>(dbPhase2.getContentTypes());
  const [unifiedCategories, setUnifiedCategories] = useState<UnifiedCategoryItem[]>(() =>
    dbService.getUnifiedCategories({ scope: 'awareness', onlyActive: true })
  );
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingArticle, setEditingArticle] = useState<AwarenessArticle | null>(null);
  const [showTypesModal, setShowTypesModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AwarenessArticle | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Form fields for Article (Create & Edit)
  const [title, setTitle] = useState('');
  const [type, setType] = useState<string>('article');
  const [category, setCategory] = useState('توعية مجتمعية');
  const [author, setAuthor] = useState('');
  const [authorAvatar, setAuthorAvatar] = useState('');
  const [authorRole, setAuthorRole] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [photoCredit, setPhotoCredit] = useState('');
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showSocialShare, setShowSocialShare] = useState(true);
  const [showInTicker, setShowInTicker] = useState(false);
  const [showInFeatured, setShowInFeatured] = useState(true);
  const [isReel, setIsReel] = useState(false);
  const [reelDuration, setReelDuration] = useState('');

  // Author Analytics modal state
  const [showAuthorAnalyticsModal, setShowAuthorAnalyticsModal] = useState(false);
  const [authorFollowState, setAuthorFollowState] = useState(() => dbPhase2.getAuthorFollowState());

  // Form fields for Content Type Manager
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeKey, setNewTypeKey] = useState('');
  const [newTypeIcon, setNewTypeIcon] = useState('BookOpen');
  const [newTypeVisible, setNewTypeVisible] = useState(true);

  // Upload states
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isUploadingAuthorAvatar, setIsUploadingAuthorAvatar] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [imageUploadProgress, setImageUploadProgress] = useState<UploadProgressInfo | null>(null);
  const [authorAvatarProgress, setAuthorAvatarProgress] = useState<UploadProgressInfo | null>(null);
  const [mediaUploadProgress, setMediaUploadProgress] = useState<UploadProgressInfo | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const authorAvatarInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingThumbFileRef = useRef<File | null>(null);
  const hasManualCoverRef = useRef<boolean>(false);
  const latestMediaUrlRef = useRef<string>('');
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey('awareness'));
  const uploadedVideoMetaRef = useRef<{
    url: string;
    fileName: string;
    size: number;
    mime: string;
    sha256?: string;
  } | null>(null);

  const insertEditorialSyntax = (kind: 'heading' | 'quote') => {
    const snippet = kind === 'heading' ? '## عنوان فرعي' : '> نص الاقتباس هنا';
    const textarea = contentTextareaRef.current;
    if (!textarea) {
      setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
      return;
    }

    const start = textarea.selectionStart ?? content.length;
    const end = textarea.selectionEnd ?? content.length;
    const selected = content.slice(start, end).trim();
    const formatted =
      kind === 'heading'
        ? `## ${selected || 'عنوان فرعي'}`
        : selected
          ? selected
              .split('\n')
              .map((line) => `> ${line.trim()}`)
              .join('\n')
          : '> نص الاقتباس هنا';

    const prefix = start > 0 && !content.slice(0, start).endsWith('\n\n')
      ? content.slice(0, start).endsWith('\n')
        ? '\n'
        : '\n\n'
      : '';
    const suffix = end < content.length && !content.slice(end).startsWith('\n\n')
      ? content.slice(end).startsWith('\n')
        ? '\n'
        : '\n\n'
      : '';

    const nextValue = `${content.slice(0, start)}${prefix}${formatted}${suffix}${content.slice(end)}`;
    setContent(nextValue);

    requestAnimationFrame(() => {
      textarea.focus();
      const cursorPos = start + prefix.length + formatted.length;
      textarea.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const canManage =
    authService.hasRole('super_admin') ||
    authService.hasRole('content_editor') ||
    authService.hasRole('platform_manager') ||
    authService.hasRole('department_head') ||
    authService.hasRole('deputy_department_head');

  const showToast = (toastType: 'success' | 'error', message: string) => {
    setFeedback({ type: toastType, message });
    if (toastType === 'success') {
      setTimeout(() => {
        setFeedback((prev) => (prev?.message === message ? null : prev));
      }, 4000);
    }
  };

  const refreshAll = () => {
    setArticles(dbPhase2.getAwarenessArticles());
    setContentTypes(dbPhase2.getContentTypes());
    setUnifiedCategories(dbService.getUnifiedCategories({ scope: 'awareness', onlyActive: true }));
    setAuthorFollowState(dbPhase2.getAuthorFollowState());
  };

  useEffect(() => {
    const handleSync = () => {
      refreshAll();
    };
    window.addEventListener('awareness_articles_changed', handleSync);
    window.addEventListener('content_types_changed', handleSync);
    window.addEventListener('author_follows_changed', handleSync);
    window.addEventListener(CATEGORIES_UPDATED_EVENT, handleSync);
    window.addEventListener('al_ijtimaiah_settings_updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('awareness_articles_changed', handleSync);
      window.removeEventListener('content_types_changed', handleSync);
      window.removeEventListener('author_follows_changed', handleSync);
      window.removeEventListener(CATEGORIES_UPDATED_EVENT, handleSync);
      window.removeEventListener('al_ijtimaiah_settings_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const resetFormFields = () => {
    setEditingArticle(null);
    setTitle('');
    setType(contentTypes[0]?.key || 'article');
    setCategory('توعية مجتمعية');
    setAuthor('');
    setAuthorAvatar('');
    setAuthorRole('');
    setSourceName('');
    setPhotoCredit('');
    setHashtags([]);
    setTagInput('');
    setExcerpt('');
    setContent('');
    setMediaUrl('');
    setImageUrl('');
    setShowSocialShare(true);
    setShowInTicker(false);
    setShowInFeatured(true);
    setIsReel(false);
    setReelDuration('');
    setUploadStatus(null);
    setImageUploadProgress(null);
    setAuthorAvatarProgress(null);
    setMediaUploadProgress(null);
    setIsDraggingImage(false);
    setIsDraggingMedia(false);
    pendingThumbFileRef.current = null;
    hasManualCoverRef.current = false;
    latestMediaUrlRef.current = '';
    uploadedVideoMetaRef.current = null;
    idempotencyKeyRef.current = createIdempotencyKey('awareness');
  };

  const handleOpenCreateModal = () => {
    resetFormFields();
    setShowModal(true);
  };

  const handleOpenEditModal = (art: AwarenessArticle, e: React.MouseEvent) => {
    e.stopPropagation();
    const isVideoKind = art.type === 'video' || art.type === 'livestream';
    setEditingArticle(art);
    setTitle(art.title || '');
    setType(art.type || 'article');
    setCategory(art.category || 'توعية مجتمعية');
    setAuthor(art.author || art.author_name || '');
    setAuthorAvatar(art.author_avatar || '');
    setAuthorRole(art.author_role || '');
    setSourceName(art.source_name || '');
    setPhotoCredit(art.photo_credit || '');
    setHashtags(normalizeEditorialHashtags(art.hashtags));
    setTagInput('');
    setExcerpt(extractPlainTextFromEditorial(art.excerpt || ''));
    setContent(extractPlainTextFromEditorial(art.content || '', { preserveMarkup: true }));
    setMediaUrl(art.media_url || '');
    const existingCover = art.image_url || art.thumbnail_url || '';
    setImageUrl(existingCover);
    setShowSocialShare(art.show_social_share !== false);
    setShowInTicker(art.show_in_ticker === true);
    setShowInFeatured(art.show_in_featured !== false);
    setIsReel(isVideoKind && isExplicitReelArticle(art));
    setReelDuration(art.reel_duration || '');
    setUploadStatus(null);
    setImageUploadProgress(null);
    setAuthorAvatarProgress(null);
    setMediaUploadProgress(null);
    setIsDraggingImage(false);
    setIsDraggingMedia(false);
    pendingThumbFileRef.current = null;
    hasManualCoverRef.current = Boolean(existingCover.trim());
    latestMediaUrlRef.current = art.media_url || '';
    uploadedVideoMetaRef.current = null;
    idempotencyKeyRef.current = createIdempotencyKey('awareness');
    setShowModal(true);
  };

  const handlePreviewArticle = (art: AwarenessArticle, e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('open_article_detail', {
          detail: { article: art, skipViewIncrement: true },
        })
      );
    }
  };

  const resolveLucideTypeIcon = (iconName: string) => {
    switch (iconName) {
      case 'BookOpen':
        return BookOpen;
      case 'Video':
        return Video;
      case 'Mic':
        return Mic;
      case 'Image':
      case 'ImageIcon':
        return ImageIcon;
      case 'Sparkles':
        return Sparkles;
      default:
        return FileText;
    }
  };

  // الميتاداتا الديناميكية لأنواع المحتوى المعتمدة والمخصصة
  const getTypeMeta = (key: string) => {
    const resolved = resolveContentTypeDisplayMeta(key, contentTypes);
    return {
      text: resolved.label,
      icon: resolveLucideTypeIcon(resolved.iconName),
      color: resolved.adminBadgeClass,
    };
  };

  const reelsCount = React.useMemo(
    () =>
      articles.filter(
        (a) => (a.type === 'video' || a.type === 'livestream') && isExplicitReelArticle(a)
      ).length,
    [articles]
  );

  const filtered = React.useMemo(() => {
    const dbCats = dbService.getCategories();
    return articles.filter((a) => {
      const isVideoKind = a.type === 'video' || a.type === 'livestream';
      const itemIsReel = isVideoKind && isExplicitReelArticle(a);
      const matchesType =
        typeFilter === 'all'
          ? true
          : typeFilter === 'reel'
            ? itemIsReel
            : typeFilter === 'video'
              ? isVideoKind && !itemIsReel
              : a.type === typeFilter;
      if (!matchesType) return false;
      if (categoryFilter !== 'all') {
        return articleMatchesUnifiedCategoryFilter(a.category, categoryFilter, dbCats);
      }
      return true;
    });
  }, [articles, typeFilter, categoryFilter, unifiedCategories]);

  // معالجة رفع صورة الغلاف أو الإنفوجرافيك
  const processCoverImageFile = async (file: File) => {
    const validation = validateMediaFileSelection(file, {
      expectedKind: 'image',
      maxBytes: DEFAULT_MAX_FILE_SIZE_BYTES,
    });
    if (!validation.isValid) {
      const msg = validation.error || 'صيغة أو حجم الصورة غير صالح';
      setUploadStatus(msg);
      showToast('error', msg);
      return;
    }

    try {
      setIsUploadingImage(true);
      setImageUploadProgress({
        percent: 5,
        loadedBytes: 0,
        totalBytes: file.size,
        stage: 'preparing',
        label: type === 'infographic' ? 'جاري تجهيز الإنفوجرافيك...' : 'جاري تجهيز صورة الغلاف...',
      });
      setUploadStatus(
        type === 'infographic'
          ? 'جاري رفع صورة الإنفوجرافيك إلى خدمة التخزين...'
          : 'جاري رفع صورة المقال إلى خدمة التخزين...'
      );
      const res = await dbPhase2.uploadMediaFile(file, {
        preservePngTransparency: true,
        onProgress: (info) => setImageUploadProgress(info),
      });
      if (res.success && res.url) {
        hasManualCoverRef.current = true;
        pendingThumbFileRef.current = null;
        setImageUrl(res.url);
        setUploadStatus(
          type === 'infographic'
            ? 'تم رفع صورة الإنفوجرافيك بنجاح!'
            : 'تم رفع صورة الغلاف بنجاح!'
        );
        setTimeout(() => setUploadStatus(null), 3000);
      } else {
        setUploadStatus(res.message || 'حدث خطأ أثناء الرفع');
      }
    } catch {
      setUploadStatus('تعذر رفع الصورة، تحقق من الاتصال.');
    } finally {
      setIsUploadingImage(false);
      window.setTimeout(() => setImageUploadProgress(null), 1800);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processCoverImageFile(file);
  };

  const handleAuthorAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateMediaFileSelection(file, {
      expectedKind: 'image',
      maxBytes: 5 * 1024 * 1024,
    });
    if (!validation.isValid) {
      const msg = validation.error || 'ملف صورة الكاتب غير صالح';
      setUploadStatus(msg);
      showToast('error', msg);
      return;
    }

    try {
      setIsUploadingAuthorAvatar(true);
      setAuthorAvatarProgress({
        percent: 5,
        loadedBytes: 0,
        totalBytes: file.size,
        stage: 'preparing',
        label: 'جاري رفع صورة الكاتب...',
      });
      setUploadStatus('جاري رفع صورة الكاتب إلى خدمة التخزين...');
      const res = await dbPhase2.uploadMediaFile(file, {
        preservePngTransparency: true,
        onProgress: (info) => setAuthorAvatarProgress(info),
      });
      if (res.success && res.url) {
        setAuthorAvatar(res.url);
        setUploadStatus('تم رفع صورة الكاتب بنجاح!');
        setTimeout(() => setUploadStatus(null), 3000);
      } else {
        setUploadStatus(res.message || 'حدث خطأ أثناء رفع صورة الكاتب');
      }
    } catch {
      setUploadStatus('تعذر رفع صورة الكاتب، تحقق من الاتصال.');
    } finally {
      setIsUploadingAuthorAvatar(false);
      window.setTimeout(() => setAuthorAvatarProgress(null), 1800);
    }
  };

  const handleAddHashtag = () => {
    const cleaned = tagInput
      .split(/[,،\s]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);
    if (cleaned.length === 0) return;
    setHashtags((prev) => normalizeEditorialHashtags([...prev, ...cleaned]));
    setTagInput('');
  };

  const handleRemoveHashtag = (tagToRemove: string) => {
    setHashtags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const triggerVideoUrlAutoExtract = async (rawUrl: string) => {
    const clean = rawUrl.trim();
    latestMediaUrlRef.current = clean;
    if (!clean || !isDirectVideoUrl(clean)) return;

    const meta = await extractVideoMetadataAndThumbnail(clean);
    if (latestMediaUrlRef.current !== clean) return;

    if (meta.durationFormatted && !reelDuration.trim()) {
      setReelDuration(meta.durationFormatted);
    }
    if (!hasManualCoverRef.current && meta.previewDataUrl) {
      setImageUrl(meta.previewDataUrl);
      pendingThumbFileRef.current = meta.thumbnailFile || null;
      setUploadStatus('تم استخراج صورة الغلاف ومدة الفيديو تلقائياً من الرابط.');
      window.setTimeout(() => setUploadStatus(null), 3000);
    }
  };

  // معالجة رفع ملف الوسائط (فيديو / ريلز / صوت)
  const processMediaFile = async (file: File) => {
    const isVideoKind = type === 'video' || type === 'livestream';
    const isVideoFile =
      isVideoKind ||
      file.type.startsWith('video/') ||
      /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(file.name);

    const validation = validateMediaFileSelection(file, {
      expectedKind: isVideoKind ? 'video' : 'any',
      maxBytes: isVideoFile ? VIDEO_MAX_FILE_SIZE_BYTES : DEFAULT_MAX_FILE_SIZE_BYTES,
    });
    if (!validation.isValid) {
      const msg = validation.error || 'ملف الوسائط غير صالح للرفع';
      setUploadStatus(msg);
      showToast('error', msg);
      return;
    }

    try {
      setIsUploadingMedia(true);
      setMediaUploadProgress({
        percent: 5,
        loadedBytes: 0,
        totalBytes: file.size,
        stage: 'preparing',
        label: isVideoFile ? 'جاري استخراج الغلاف وتجهيز الفيديو...' : 'جاري تجهيز ملف الوسائط...',
      });
      setUploadStatus(
        isVideoKind
          ? isReel
            ? 'جاري رفع ملف الفيديو القصير (ريلز) إلى خدمة التخزين...'
            : 'جاري رفع ملف الفيديو إلى خدمة التخزين...'
          : 'جاري رفع ملف الوسائط (فيديو/صوت) إلى خدمة التخزين...'
      );

      // استخراج تلقائي لصورة الغلاف والمدة عند اختيار ملف فيديو محلي
      if (isVideoFile) {
        const meta = await extractVideoMetadataAndThumbnail(file);
        if (meta.durationFormatted && !reelDuration.trim()) {
          setReelDuration(meta.durationFormatted);
        }
        if (!hasManualCoverRef.current && meta.previewDataUrl) {
          setImageUrl(meta.previewDataUrl);
          pendingThumbFileRef.current = meta.thumbnailFile || null;
        }
      }

      const res = await dbPhase2.uploadMediaFile(file, {
        skipWebpConversion: true,
        onProgress: (info) => setMediaUploadProgress(info),
      });
      if (res.success && res.url) {
        latestMediaUrlRef.current = res.url;
        setMediaUrl(res.url);
        if (isVideoFile) {
          uploadedVideoMetaRef.current = {
            url: res.url,
            fileName: file.name,
            size: file.size,
            mime: file.type || validation.resolvedMime,
            sha256: res.sha256,
          };
        }
        setUploadStatus(
          isVideoKind
            ? pendingThumbFileRef.current
              ? 'تم رفع الفيديو واستخراج صورة الغلاف والمدة تلقائياً!'
              : 'تم رفع ملف الفيديو وربطه بالمادة بنجاح!'
            : 'تم رفع ملف الوسائط بنجاح!'
        );
        setTimeout(() => setUploadStatus(null), 3500);
      } else {
        setUploadStatus(res.message || 'حدث خطأ أثناء رفع الوسائط');
        showToast('error', res.message || 'حدث خطأ أثناء رفع الوسائط');
      }
    } catch {
      setUploadStatus('تعذر رفع ملف الوسائط، تحقق من الاتصال.');
      showToast('error', 'تعذر رفع ملف الوسائط، تحقق من الاتصال.');
    } finally {
      setIsUploadingMedia(false);
      window.setTimeout(() => setMediaUploadProgress(null), 2000);
    }
  };

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processMediaFile(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploadingImage || isUploadingMedia || isUploadingAuthorAvatar) return;

    const pendingTags = tagInput
      .split(/[,،\s]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);
    const finalHashtags = normalizeEditorialHashtags([...hashtags, ...pendingTags]);

    const normalizedType: AwarenessArticle['type'] =
      type === 'reel' ? 'video' : (type as AwarenessArticle['type']);
    const isVideoKind = normalizedType === 'video' || normalizedType === 'livestream';
    const cleanMediaUrl = normalizedType === 'infographic' ? '' : mediaUrl.trim();
    const cleanDuration = isVideoKind ? normalizeReelDurationInput(reelDuration) : '';

    setIsSaving(true);
    try {
      let cleanImageUrl = upgradeYouTubeThumbnailUrl(imageUrl.trim());
      let uploadedThumbMeta: { url: string; fileName: string; size: number; mime: string; sha256?: string } | null = null;

      // رفع الصورة المصغرة المستخرجة تلقائياً من الفيديو إذا لم يحدد المستخدم غلافاً مخصصاً
      if (
        pendingThumbFileRef.current &&
        (!cleanImageUrl || cleanImageUrl.startsWith('data:image/') || !hasManualCoverRef.current)
      ) {
        const thumbFile = pendingThumbFileRef.current;
        const thumbUpload = await dbPhase2.uploadMediaFile(thumbFile, {
          skipWebpConversion: true,
          onProgress: (info) => setImageUploadProgress(info),
        });
        if (thumbUpload.success && thumbUpload.url) {
          cleanImageUrl = thumbUpload.url;
          uploadedThumbMeta = {
            url: thumbUpload.url,
            fileName: thumbFile.name,
            size: thumbFile.size,
            mime: thumbFile.type || 'image/webp',
            sha256: thumbUpload.sha256,
          };
          pendingThumbFileRef.current = null;
        }
      }

      const autoThumb = getVideoThumbnail(cleanMediaUrl, cleanImageUrl);
      const resolvedImage = cleanImageUrl || autoThumb || '';

      const result = await dbPhase2.saveAwarenessArticleAsync({
        id: editingArticle?.id,
        title: title.trim(),
        type: normalizedType,
        category: category.trim() || 'توعية مجتمعية',
        author: author.trim(),
        author_name: author.trim(),
        author_avatar: authorAvatar.trim(),
        author_role: authorRole.trim(),
        source_name: sourceName.trim(),
        photo_credit: photoCredit.trim(),
        hashtags: finalHashtags,
        excerpt: excerpt.trim(),
        content: content.trim(),
        media_url: cleanMediaUrl,
        image_url: resolvedImage,
        thumbnail_url: resolvedImage,
        show_social_share: showSocialShare,
        show_in_ticker: showInTicker,
        show_in_featured: showInFeatured,
        is_reel: isVideoKind ? isReel : undefined,
        reel_duration: cleanDuration,
        is_published: editingArticle ? editingArticle.is_published !== false : true,
        is_visible: editingArticle ? editingArticle.is_visible !== false : true,
        is_featured: editingArticle ? Boolean(editingArticle.is_featured) : false,
        published_at: editingArticle?.published_at,
        views_count: editingArticle?.views_count,
        share_id: editingArticle?.share_id,
        slug: editingArticle?.slug,
        idempotencyKey: idempotencyKeyRef.current,
      });

      // ربط سجل الفيديو والصورة المصغرة في مكتبة الوسائط وعزلهما عن صور المقالات
      if (isVideoKind && resolvedImage && !resolvedImage.startsWith('data:')) {
        const vidMeta = uploadedVideoMetaRef.current;
        void mediaService
          .linkVideoAndThumbnailAsync({
            videoUrl: vidMeta?.url || cleanMediaUrl,
            videoTitle: title.trim(),
            videoFileName: vidMeta?.fileName,
            videoSize: vidMeta?.size,
            videoMime: vidMeta?.mime,
            videoSha256: vidMeta?.sha256,
            thumbUrl: uploadedThumbMeta?.url || resolvedImage,
            thumbFileName: uploadedThumbMeta?.fileName,
            thumbSize: uploadedThumbMeta?.size,
            thumbMime: uploadedThumbMeta?.mime,
            thumbSha256: uploadedThumbMeta?.sha256,
          })
          .catch(() => {});
      }

      cleanTransientUrlQueryParams();
      refreshAll();
      setShowModal(false);
      const wasEditing = Boolean(editingArticle);
      resetFormFields();

      if (result.success) {
        showToast(
          'success',
          wasEditing ? 'تم تحديث المادة الإعلامية وحفظ التعديلات بنجاح.' : 'تم نشر المادة الإعلامية بنجاح.'
        );
      } else {
        showToast(
          'error',
          `تم الحفظ محلياً، لكن تعذر التحديث في قاعدة البيانات: ${result.error || 'خطأ صلاحيات'}`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'حدث خطأ أثناء حفظ المادة الإعلامية.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleArticleSocialShare = (art: AwarenessArticle, e: React.MouseEvent) => {
    e.stopPropagation();
    const current = art.show_social_share !== false;
    dbPhase2.toggleArticleSocialShare(art.id, !current);
    refreshAll();
  };

  const handleTogglePublish = async (art: AwarenessArticle, e: React.MouseEvent) => {
    e.stopPropagation();
    setBusyActionId(art.id);
    try {
      const res = await dbPhase2.toggleArticlePublishStatus(art.id);
      refreshAll();
      if (res.success) {
        showToast(
          'success',
          res.isPublished
            ? `تم إظهار "${art.title}" في منبر الاجتماعية للجمهور.`
            : `تم إخفاء "${art.title}" من العرض العام في منبر الاجتماعية.`
        );
      } else {
        showToast(
          'error',
          `تعذر تحديث حالة الظهور في قاعدة البيانات: ${res.error || 'تحقق من الصلاحيات'}`
        );
      }
    } finally {
      setBusyActionId(null);
    }
  };

  const handleToggleFeatured = async (art: AwarenessArticle, e: React.MouseEvent) => {
    e.stopPropagation();
    setBusyActionId(art.id);
    try {
      const res = await dbPhase2.toggleArticleFeatured(art.id);
      refreshAll();
      if (res.success) {
        showToast(
          'success',
          res.isFeatured
            ? `تم تمييز "${art.title}" وتثبيتها في أولوية العرض.`
            : `تم إلغاء تمييز "${art.title}".`
        );
      } else {
        showToast(
          'error',
          `تعذر تحديث حالة التمييز في قاعدة البيانات: ${res.error || 'تحقق من الصلاحيات'}`
        );
      }
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const targetTitle = deleteTarget.title;
    try {
      setIsDeleting(true);
      setDeleteError(null);
      const res = await trashService.softDeleteArticleAsync(deleteTarget.id);
      if (res.success) {
        refreshAll();
        setDeleteTarget(null);
        showToast('success', `تم نقل المادة "${targetTitle}" إلى المحذوفات (تبقى قابلة للاستعادة لمدة 30 يوماً).`);
      } else {
        const msg = res.error || 'فشل نقل المادة إلى المحذوفات (تحقق من صلاحيات الحذف).';
        setDeleteError(msg);
        showToast('error', msg);
      }
    } catch (err: any) {
      const msg = err?.message || 'حدث خطأ غير متوقع أثناء الحذف.';
      setDeleteError(msg);
      showToast('error', msg);
    } finally {
      setIsDeleting(false);
    }
  };

  // معالجة حفظ نوع محتوى جديد أو معدل
  const handleSaveContentType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeName.trim() || !newTypeKey.trim()) return;

    const wasEditing = Boolean(editingTypeId);
    const saved = dbPhase2.saveContentType({
      id: editingTypeId || undefined,
      name: newTypeName.trim(),
      key: newTypeKey.trim().toLowerCase(),
      icon: newTypeIcon,
      isVisible: newTypeVisible,
    });

    setEditingTypeId(null);
    setNewTypeName('');
    setNewTypeKey('');
    setNewTypeIcon('BookOpen');
    setNewTypeVisible(true);
    refreshAll();
    showToast(
      'success',
      wasEditing
        ? `تم تحديث نوع المحتوى «${saved.name}» ومزامنته في جميع الواجهات.`
        : `تم إضافة نوع المحتوى الجديد «${saved.name}» بنجاح.`
    );
  };

  const handleEditType = (item: ContentTypeItem) => {
    setEditingTypeId(item.id);
    setNewTypeName(item.name);
    setNewTypeKey(item.key);
    setNewTypeIcon(item.icon || 'BookOpen');
    setNewTypeVisible(item.isVisible);
  };

  const handleDeleteType = (id: string) => {
    if (confirm('هل أنت متأكد من حذف نوع المحتوى هذا؟')) {
      dbPhase2.deleteContentType(id);
      if (typeFilter === id) {
        setTypeFilter('all');
      }
      refreshAll();
    }
  };

  const handleToggleTypeVisibility = (id: string, current: boolean) => {
    dbPhase2.toggleContentTypeVisibility(id, !current);
    refreshAll();
  };

  const headerTypeNamesSummary =
    contentTypes.length > 0 ? contentTypes.map((ct) => ct.name).join(' · ') : 'المحتوى الإعلامي';

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900">
            الإعلام والتوعية ({headerTypeNamesSummary})
          </h2>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowAuthorAnalyticsModal(true)}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl shadow-xs transition active:scale-95 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-amber-600" />
              <span>إحصائيات الكتّاب</span>
            </button>

            <button
              onClick={() => setShowTypesModal(true)}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl shadow-xs transition active:scale-95 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-blue-600" />
              <span>إدارة أنواع المحتوى (CRUD)</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              title="نشر مادة جديدة"
              aria-label="نشر مادة جديدة"
              className="flex items-center justify-center w-10 h-10 text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition active:scale-95 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
            aria-label="إغلاق الإشعار"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabs + Unified Category Filter */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        <div className="flex gap-1.5 p-1.5 bg-slate-100 rounded-2xl w-full md:w-auto max-w-full overflow-x-auto scrollbar-none">
          <button
            onClick={() => setTypeFilter('all')}
            className={`px-3 sm:px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap shrink-0 ${
              typeFilter === 'all' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            كافة المواد ({articles.length})
          </button>

          {contentTypes.map((ct) => (
            <React.Fragment key={ct.id}>
              <button
                onClick={() => setTypeFilter(ct.key)}
                className={`px-3 sm:px-4 py-2 text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  typeFilter === ct.key ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{ct.name}</span>
                {!ct.isVisible && (
                  <span className="text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.2 rounded-md font-normal">مخفي</span>
                )}
              </button>
              {ct.key === 'video' && (
                <button
                  type="button"
                  onClick={() => setTypeFilter('reel')}
                  className={`px-3 sm:px-4 py-2 text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    typeFilter === 'reel'
                      ? 'bg-gradient-to-l from-blue-700 to-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>فيديو قصير (ريلز) ({reelsCount})</span>
                </button>
              )}
            </React.Fragment>
          ))}
          {!contentTypes.some((ct) => ct.key === 'video') && (
            <button
              type="button"
              onClick={() => setTypeFilter('reel')}
              className={`px-3 sm:px-4 py-2 text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                typeFilter === 'reel'
                  ? 'bg-gradient-to-l from-blue-700 to-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>فيديو قصير (ريلز) ({reelsCount})</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="تصفية حسب التصنيف الموحد"
            className="flex-1 md:flex-none px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
          >
            <option value="all">كل التصنيفات الموضوعية</option>
            {UNIFIED_CATEGORY_GROUPS.map((grp) => {
              const grpItems = unifiedCategories.filter((u) => u.group === grp.key);
              if (grpItems.length === 0) return null;
              return (
                <optgroup key={grp.key} label={grp.label}>
                  {grpItems.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>

          {onOpenUnifiedCategories && (
            <button
              type="button"
              onClick={onOpenUnifiedCategories}
              title="فتح التصنيفات الموحدة"
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Tags className="w-3.5 h-3.5 text-blue-700" />
              <span className="hidden sm:inline">التصنيفات</span>
            </button>
          )}
        </div>
      </div>

      {/* Articles List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="لا توجد مواد إعلامية منشورة حاليًا"
          description="يمكن لمحرر المحتوى نشر الكتابات والفيديوهات وحلقات البودكاست والإنفوجرافيك مع الرفع المباشر."
          actionText={canManage ? 'نشر أول مادة' : undefined}
          onAction={handleOpenCreateModal}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((art) => {
            const meta = getTypeMeta(art.type);
            const artIsReel =
              (art.type === 'video' || art.type === 'livestream') && isExplicitReelArticle(art);
            const Icon = artIsReel ? Smartphone : meta.icon;
            const badgeCls = artIsReel
              ? 'text-white bg-gradient-to-l from-blue-700 to-sky-600 border border-sky-300/60'
              : meta.color;
            const displayBadgeText = artIsReel
              ? `ريلز 9:16${art.reel_duration ? ` · ${art.reel_duration}` : ''}`
              : meta.text;
            const displayAuthor = art.author || art.author_name;
            const isPublished = art.is_published !== false && art.is_visible !== false;
            const isFeatured = Boolean(art.is_featured);
            const isInfographic = art.type === 'infographic';
            const rawThumb = getVideoThumbnail(art.media_url, art.image_url) || art.thumbnail_url || '';
            const thumbnail = upgradeYouTubeThumbnailUrl(rawThumb);
            const inTicker = art.show_in_ticker === true;
            const inFeatured = art.show_in_featured !== false;

            return (
              <div
                key={art.id}
                className={`bg-white rounded-3xl border overflow-hidden shadow-xs flex flex-col justify-between hover:shadow-md transition ${
                  isFeatured
                    ? 'border-amber-400 ring-1 ring-amber-300/60'
                    : isPublished
                      ? 'border-slate-200'
                      : 'border-slate-300/90 opacity-90'
                }`}
              >
                <div>
                  {/* Image Container */}
                  <div className="relative h-44 w-full bg-[#06328a] overflow-hidden flex items-center justify-center">
                    {thumbnail ? (
                      <img
                        src={thumbnail}
                        alt={art.title}
                        className={`w-full h-full ${isInfographic ? 'object-contain bg-[#05276b] p-1' : 'object-cover'}`}
                        onError={(e) => {
                          const imgEl = e.currentTarget;
                          const fb = resolveYouTubeFallbackUrl(imgEl.src);
                          if (fb && fb !== imgEl.src) {
                            imgEl.src = fb;
                            return;
                          }
                          imgEl.style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0742b5] via-[#06328a] to-[#05276b] text-blue-200 gap-2 p-4 text-center">
                        <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-blue-100 shadow-md">
                          <Icon className="w-6 h-6" />
                        </div>
                        <span className="text-[11px] font-bold text-blue-100">
                          {displayBadgeText}
                        </span>
                      </div>
                    )}

                    {/* Top-right Type Badge */}
                    <div className="absolute top-3 right-3 z-10">
                      <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-bold shadow-xs ${badgeCls}`}>
                        <Icon className="w-3.5 h-3.5" />
                        <span>{displayBadgeText}</span>
                      </span>
                    </div>

                    {/* Top-left Status & Featured Badges */}
                    <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
                      {isFeatured && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[10px] font-black bg-amber-400 text-slate-950 shadow-xs">
                          <Star className="w-3 h-3 fill-slate-950" />
                          <span>مادة مميزة</span>
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[10px] font-bold shadow-xs ${
                          isPublished
                            ? 'bg-emerald-600/90 text-white'
                            : 'bg-[#06328a]/90 text-amber-200 border border-amber-400/40'
                        }`}
                      >
                        {isPublished ? (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>منشور</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>مخفي</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      {(() => {
                        const catStyle = resolveUnifiedCategoryStyleByKey(
                          art.category || 'توعية مجتمعية',
                          dbService.getCategories(),
                          dbService.getUnifiedCategoriesConfig()
                        );
                        return (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${catStyle.adminBadge}`}>
                            {art.category || catStyle.name}
                          </span>
                        );
                      })()}
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(art.published_at).toLocaleDateString('ar-SA')}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 mb-1.5 leading-snug line-clamp-2">
                      {art.title}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mb-2 leading-relaxed">
                      <RichTextTokens
                        text={extractPlainTextFromEditorial(art.excerpt || '')}
                        variant="light"
                      />
                    </p>

                    {/* حالة الظهور في شريط الأخبار والخبر الرئيسي */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          inTicker
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        <Radio className="w-2.5 h-2.5" />
                        <span>{inTicker ? 'في شريط الأخبار' : 'خارج الشريط'}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          inFeatured
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        <Tv className="w-2.5 h-2.5" />
                        <span>{inFeatured ? 'بالخبر الرئيسي' : 'مستبعد من الرئيسي'}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 sm:p-5 pt-0 space-y-2.5">
                  <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400 flex items-center justify-between gap-2">
                    <span className="truncate max-w-[175px] flex items-center gap-1.5">
                      {displayAuthor ? (
                        <>
                          {art.author_avatar ? (
                            <img
                              src={art.author_avatar}
                              alt={displayAuthor}
                              className="w-5 h-5 rounded-full object-cover border border-blue-200 shrink-0"
                            />
                          ) : (
                            <User className="w-3.5 h-3.5 text-blue-500 shrink-0 inline" />
                          )}
                          <strong className="text-slate-700 font-bold truncate">{displayAuthor}</strong>
                        </>
                      ) : (
                        <span className="text-slate-400">الناشر: المنصة</span>
                      )}
                    </span>

                    <span className="font-mono flex items-center gap-1 shrink-0">
                      <Eye className="w-3 h-3 text-slate-400" />
                      {(art.views_count || 0).toLocaleString('ar-SA')}
                    </span>
                  </div>

                  {/* شريط أدوات الإدارة المتكاملة داخل البطاقة */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {/* 1. معاينة */}
                      <button
                        type="button"
                        onClick={(e) => handlePreviewArticle(art, e)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                        title="معاينة المادة كما يراها الزائر"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                        <span>معاينة</span>
                      </button>

                      {canManage && (
                        <>
                          {/* 2. تعديل */}
                          <button
                            type="button"
                            onClick={(e) => handleOpenEditModal(art, e)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                            title="تعديل بيانات ومحتوى المادة"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>

                          {/* 3. إظهار / إخفاء */}
                          <button
                            type="button"
                            disabled={busyActionId === art.id}
                            onClick={(e) => handleTogglePublish(art, e)}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold rounded-lg transition cursor-pointer disabled:opacity-50 ${
                              isPublished
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                            }`}
                            title={
                              isPublished
                                ? 'المادة ظاهرة في منبر الاجتماعية (انقر للإخفاء)'
                                : 'المادة مخفية عن الجمهور (انقر للإظهار)'
                            }
                          >
                            {isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{isPublished ? 'إخفاء' : 'إظهار'}</span>
                          </button>

                          {/* 4. تمييز / إلغاء التمييز */}
                          <button
                            type="button"
                            disabled={busyActionId === art.id}
                            onClick={(e) => handleToggleFeatured(art, e)}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold rounded-lg transition cursor-pointer disabled:opacity-50 ${
                              isFeatured
                                ? 'text-amber-900 bg-amber-200/80 hover:bg-amber-200 ring-1 ring-amber-400/70'
                                : 'text-slate-600 bg-slate-100 hover:bg-amber-50 hover:text-amber-700'
                            }`}
                            title={
                              isFeatured
                                ? 'مادة مميزة ومثبتة في الأولوية (انقر لإلغاء التمييز)'
                                : 'تمييز المادة وتثبيتها في أولوية العرض'
                            }
                          >
                            <Star className={`w-3.5 h-3.5 ${isFeatured ? 'fill-amber-600 text-amber-600' : ''}`} />
                            <span>{isFeatured ? 'مميزة' : 'تمييز'}</span>
                          </button>
                        </>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleToggleArticleSocialShare(art, e)}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            art.show_social_share !== false
                              ? 'text-blue-600 hover:bg-blue-50 bg-blue-50/60'
                              : 'text-slate-400 hover:bg-slate-100 bg-slate-50'
                          }`}
                          title={
                            art.show_social_share !== false
                              ? 'مشاركة التواصل مفعلة بالبطاقة (انقر للتعطيل)'
                              : 'مشاركة التواصل معطلة بالبطاقة (انقر للتفعيل)'
                          }
                        >
                          <Share2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteError(null);
                            setDeleteTarget(art);
                          }}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer active:scale-95"
                          title="حذف المادة من قاعدة البيانات"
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

      {/* Modal: Confirm Delete */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/70 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) {
              setDeleteTarget(null);
              setDeleteError(null);
            }
          }}
        >
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl text-right space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-base font-black text-slate-900">نقل المادة إلى المحذوفات</h3>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                هل أنت متأكد من نقل <strong className="text-slate-800">"{deleteTarget.title}"</strong> إلى المحذوفات؟
                ستبقى المادة في سلة المحذوفات لمدة 30 يوماً مع إمكانية استعادتها أو حذفها نهائياً لاحقاً.
              </p>
            </div>

            {deleteError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold text-center">
                {deleteError}
              </div>
            )}

            <div className="flex gap-2.5 pt-2 border-t">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition cursor-pointer shadow-md active:scale-95 flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري الحذف...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>تأكيد الحذف</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: إدارة أنواع المحتوى (CRUD & Visibility) */}
      {showTypesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-7 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-100 text-blue-700">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">إدارة أنواع المحتوى (CRUD & Visibility)</h3>
                  <p className="text-xs text-slate-500">إضافة وتعديل وحذف وإظهار/إخفاء أنواع المحتوى ديناميكياً</p>
                </div>
              </div>
              <button
                onClick={() => setShowTypesModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg text-sm"
              >
                ✕
              </button>
            </div>

            {/* List of current content types */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-700">أنواع المحتوى الحالية:</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/50">
                {contentTypes.map((item) => (
                  <div key={item.id} className="p-3.5 flex items-center justify-between gap-3 bg-white">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      <div>
                        <span className="text-xs font-bold text-slate-900 block">{item.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono">مفتاح: {item.key}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Toggle Visibility */}
                      <button
                        type="button"
                        onClick={() => handleToggleTypeVisibility(item.id, item.isVisible)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                          item.isVisible
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {item.isVisible ? 'ظاهر بالواجهة' : 'مخفي'}
                      </button>

                      {/* Edit */}
                      <button
                        type="button"
                        onClick={() => handleEditType(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                        title="تعديل الاسم"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => handleDeleteType(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        title="حذف النوع"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Form to Add or Edit */}
            <form onSubmit={handleSaveContentType} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold text-slate-800">
                {editingTypeId ? 'تعديل نوع المحتوى المحدد' : 'إضافة نوع محتوى جديد'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم النوع بالعربية *</label>
                  <input
                    type="text"
                    required
                    value={newTypeName}
                    onChange={(e) => setNewTypeName(e.target.value)}
                    placeholder="مثال: بحوث ودراسات، مقالات..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:border-blue-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المفتاح البرمجي (Key) *</label>
                  <input
                    type="text"
                    required
                    readOnly={Boolean(editingTypeId)}
                    value={newTypeKey}
                    onChange={(e) => {
                      if (!editingTypeId) setNewTypeKey(e.target.value);
                    }}
                    placeholder="مثال: research, studies..."
                    className={`w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden ${
                      editingTypeId ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                    }`}
                    dir="ltr"
                  />
                  {editingTypeId && (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      يُحفظ المفتاح ثابتاً للحفاظ على ربط المواد المنشورة بهذا التصنيف.
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newTypeVisible}
                    onChange={(e) => setNewTypeVisible(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                  />
                  <span>إظهار في الواجهة الرئيسية والتصفية فوراً</span>
                </label>

                <div className="flex items-center gap-2">
                  {editingTypeId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTypeId(null);
                        setNewTypeName('');
                        setNewTypeKey('');
                      }}
                      className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
                  >
                    {editingTypeId ? 'حفظ التعديلات' : 'إضافة النوع'}
                  </button>
                </div>
              </div>
            </form>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowTypesModal(false)}
                className="px-5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: نشر أو تعديل مادة إعلامية */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) {
              setShowModal(false);
              resetFormFields();
            }
          }}
        >
          <div className="w-full max-w-xl bg-white rounded-3xl p-5 sm:p-7 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <h3 className="text-base font-black text-slate-900">
                {editingArticle ? 'تعديل المادة الإعلامية' : 'نشر مادة إعلامية جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  resetFormFields();
                }}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {uploadStatus && (
              <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span>{uploadStatus}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  العنوان الرئيسي *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: حلقة 01 من بودكاست - الإصلاح والتقنية"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:border-blue-600 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="media-article-type-select" className="block text-xs font-bold text-slate-700 mb-1">
                    نوع المادة
                  </label>
                  <select
                    id="media-article-type-select"
                    value={(type === 'video' || type === 'livestream') && isReel ? 'reel' : type}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'reel') {
                        setType('video');
                        setIsReel(true);
                      } else {
                        setType(val);
                        setIsReel(false);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:border-blue-600 focus:outline-hidden cursor-pointer"
                  >
                    {contentTypes.map((ct) => (
                      <React.Fragment key={ct.id}>
                        <option value={ct.key}>{ct.name}</option>
                        {ct.key === 'video' && (
                          <option value="reel">فيديو قصير (ريلز 9:16)</option>
                        )}
                      </React.Fragment>
                    ))}
                    {!contentTypes.some((ct) => ct.key === 'video') && (
                      <option value="reel">فيديو قصير (ريلز 9:16)</option>
                    )}
                    {type &&
                      type !== 'reel' &&
                      !contentTypes.some((ct) => ct.key === type) && (
                        <option value={type}>{getTypeMeta(type).text}</option>
                      )}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">التصنيف الموضوعي الموحد</label>
                    {onOpenUnifiedCategories && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowModal(false);
                          onOpenUnifiedCategories();
                        }}
                        className="text-[10px] font-bold text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Tags className="w-3 h-3" />
                        <span>إدارة التصنيفات</span>
                      </button>
                    )}
                  </div>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold focus:border-blue-600 focus:outline-hidden cursor-pointer"
                  >
                    {UNIFIED_CATEGORY_GROUPS.map((grp) => {
                      const grpItems = unifiedCategories.filter((u) => u.group === grp.key);
                      if (grpItems.length === 0) return null;
                      return (
                        <optgroup key={grp.key} label={grp.label}>
                          {grpItems.map((cat) => (
                            <option key={cat.id} value={cat.name}>
                              {cat.name}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                    {category && !unifiedCategories.some((u) => u.name === category) && (
                      <option value={category}>{category} (تصنيف محفوظ)</option>
                    )}
                  </select>
                </div>
              </div>

              {/* إعدادات تنسيق الفيديو / الريلز والمدة والمعاينة المباشرة */}
              {(type === 'video' || type === 'livestream') && (
                <div className="p-3.5 bg-sky-50/75 border border-sky-200 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Film className="w-4 h-4 text-blue-700" />
                      <span>تنسيق عرض الفيديو في المنصة</span>
                    </span>
                    <span className="text-[10px] font-bold text-blue-700 bg-white px-2 py-0.5 rounded-lg border border-sky-200">
                      {isReel ? 'عمودي 9:16 (شريط الريلز)' : 'عرضي 16:9 (قسم الفيديو)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={!isReel}
                      onClick={() => {
                        setType('video');
                        setIsReel(false);
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                        !isReel
                          ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <Video className="w-4 h-4 shrink-0" />
                      <span>فيديو عرضي (16:9)</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={isReel}
                      onClick={() => {
                        setType('video');
                        setIsReel(true);
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                        isReel
                          ? 'bg-gradient-to-l from-blue-700 to-sky-600 text-white border-sky-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>فيديو قصير / ريلز (9:16)</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div>
                      <label htmlFor="reel-duration-input" className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-blue-600" />
                        <span>مدة الفيديو (اختياري)</span>
                      </label>
                      <input
                        id="reel-duration-input"
                        type="text"
                        value={reelDuration}
                        onChange={(e) => setReelDuration(e.target.value)}
                        placeholder="مثال: 00:45"
                        dir="ltr"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-mono focus:border-blue-600 focus:outline-hidden"
                      />
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed sm:pt-5">
                      {isReel
                        ? 'يُنشر المقطع حصرياً في شريط «فيديوهات قصيرة · ريلز» (9:16) ويُفتح بمشغّل الريلز العمودي دون تكراره في قسم الفيديو العرضي.'
                        : 'يُنشر المقطع في قسم «فيديو» العرضي (16:9) ولن يُكرّر داخل شريط الريلز.'}
                    </p>
                  </div>
                </div>
              )}

              {/* اسم الكاتب أو الجهة (اختياري) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span>اسم الكاتب أو الجهة (اختياري)</span>
                  <span className="text-[10px] text-blue-600 font-normal">يظهر في بطاقة المحتوى وصفحة التفاصيل</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="مثال: د. يحيى الأحمدي أو المركز الإعلامي"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 font-bold focus:border-blue-600 focus:outline-hidden pl-8"
                  />
                  <User className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
                </div>
              </div>

              {/* صورة الكاتب — تظهر تلقائياً عند اختيار قسم كتابات و آراء */}
              {type === 'article' && (
                <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2.5">
                  <label className="block text-xs font-bold text-slate-800 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-blue-700" />
                      <span>صورة الكاتب (اختياري لكتابات وآراء)</span>
                    </span>
                    {authorAvatar && (
                      <button
                        type="button"
                        onClick={() => setAuthorAvatar('')}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        إزالة
                      </button>
                    )}
                  </label>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="file"
                      ref={authorAvatarInputRef}
                      accept="image/*"
                      onChange={handleAuthorAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingAuthorAvatar}
                      onClick={() => authorAvatarInputRef.current?.click()}
                      className="flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingAuthorAvatar ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري الرفع...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>رفع صورة الكاتب</span>
                        </>
                      )}
                    </button>

                    <input
                      type="text"
                      value={authorAvatar}
                      onChange={(e) => setAuthorAvatar(e.target.value)}
                      placeholder="أو ضع رابط الصورة الشخصية المباشر..."
                      className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden bg-white"
                      dir="ltr"
                    />
                  </div>

                  {authorAvatarProgress && <MediaUploadProgressBar progress={authorAvatarProgress} />}

                  {authorAvatar && (
                    <div className="flex items-center gap-3 p-2 bg-white rounded-xl border border-blue-100">
                      <img
                        src={authorAvatar}
                        alt={author || 'صورة الكاتب'}
                        className="w-12 h-12 rounded-full object-cover border-2 border-blue-200 shrink-0"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/logo-alijtimaiah.png';
                        }}
                      />
                      <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>ستظهر الصورة بإطار دائري مع اسم الكاتب في المقالات</span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Cover / Infographic Image Upload & Direct URL */}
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
                  if (dropped) void processCoverImageFile(dropped);
                }}
                className={`p-3.5 border-2 border-dashed rounded-2xl space-y-2 transition ${
                  isDraggingImage
                    ? 'border-blue-500 bg-blue-50/75'
                    : type === 'infographic'
                      ? 'bg-purple-50/70 border-purple-200'
                      : 'bg-slate-50 border-slate-200'
                }`}
              >
                <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ImageIcon
                    className={`w-3.5 h-3.5 ${type === 'infographic' ? 'text-purple-600' : 'text-blue-600'}`}
                  />
                  <span>
                    {type === 'infographic'
                      ? 'صورة الإنفوجرافيك (اسحب وأفلت أو ارفع من الجهاز أو رابط مباشر) *'
                      : 'صورة الغلاف / المعاينة (اسحب وأفلت، أو تُستخرج تلقائياً من الفيديو ويوتيوب)'}
                  </span>
                </label>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="file"
                    ref={imageInputRef}
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingImage}
                    onClick={() => imageInputRef.current?.click()}
                    className={`flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold text-white rounded-xl transition cursor-pointer disabled:opacity-50 ${
                      type === 'infographic'
                        ? 'bg-purple-700 hover:bg-purple-800'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {isUploadingImage ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري الرفع...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {type === 'infographic' ? 'رفع الإنفوجرافيك من الجهاز' : 'اختيار صورة من الجهاز'}
                        </span>
                      </>
                    )}
                  </button>

                  <input
                    type="text"
                    required={type === 'infographic'}
                    value={imageUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      hasManualCoverRef.current = Boolean(val.trim());
                      pendingThumbFileRef.current = null;
                      setImageUrl(val);
                    }}
                    placeholder={
                      type === 'infographic'
                        ? 'ضع رابط صورة الإنفوجرافيك المباشر...'
                        : 'رابط الصورة أو يتم استخراجه تلقائياً من الفيديو/اليوتيوب...'
                    }
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden bg-white"
                    dir="ltr"
                  />
                </div>

                {imageUploadProgress && <MediaUploadProgressBar progress={imageUploadProgress} />}

                {imageUrl && (
                  <div className="mt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-2.5 bg-white rounded-xl border border-slate-200">
                    <div className="flex items-center gap-3">
                      <img
                        src={imageUrl}
                        alt="Preview"
                        className={
                          type === 'infographic'
                            ? 'w-full sm:w-28 max-h-44 object-contain rounded-lg bg-[#05276b]/5'
                            : 'w-12 h-12 object-cover rounded-lg'
                        }
                      />
                      <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        {pendingThumbFileRef.current
                          ? 'تم استخراج صورة الغلاف من الفيديو تلقائياً (تُرفع عند الحفظ)'
                          : type === 'infographic'
                            ? 'تم تعيين صورة الإنفوجرافيك بنجاح'
                            : 'تم تعيين صورة المعاينة بنجاح'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('');
                        pendingThumbFileRef.current = null;
                        hasManualCoverRef.current = false;
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer shrink-0"
                    >
                      إزالة الغلاف
                    </button>
                  </div>
                )}
              </div>

              {/* Media File Upload (Audio/Video/Reels/YouTube) or URL — مخفي عند اختيار إنفوجرافيك */}
              {type !== 'infographic' && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingMedia(true);
                  }}
                  onDragLeave={() => setIsDraggingMedia(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingMedia(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) void processMediaFile(dropped);
                  }}
                  className={`p-3.5 border-2 border-dashed rounded-2xl space-y-2.5 transition ${
                    isDraggingMedia
                      ? 'border-[#0956e8] bg-blue-50/75'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    {type === 'podcast' ? (
                      <Music className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      <Film className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    <span>
                      {type === 'video' || type === 'livestream'
                        ? isReel
                          ? 'فيديو الريلز القصير (اسحب وأفلت MP4/WebM/MOV حتى 100 MB أو رابط YouTube Shorts)'
                          : 'ملف الفيديو أو رابط المشاهدة (اسحب وأفلت MP4/WebM/MOV حتى 100 MB أو رابط يوتيوب)'
                        : 'رابط أو ملف المادة (اسحب وأفلت ملف فيديو/صوت أو ضع رابط يوتيوب)'}
                    </span>
                  </label>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="file"
                      ref={mediaInputRef}
                      accept={
                        type === 'video' || type === 'livestream'
                          ? 'video/mp4,video/webm,video/quicktime,video/*'
                          : 'audio/*,video/*,image/*'
                      }
                      onChange={handleMediaUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingMedia}
                      onClick={() => mediaInputRef.current?.click()}
                      className="flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl transition cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingMedia ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري الرفع...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {type === 'video' || type === 'livestream'
                              ? 'رفع فيديو (MP4/WebM/MOV)'
                              : 'رفع ملف من الجهاز'}
                          </span>
                        </>
                      )}
                    </button>

                    <input
                      type="text"
                      value={mediaUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        latestMediaUrlRef.current = val.trim();
                        setMediaUrl(val);
                        const ytId = extractYouTubeId(val);
                        if (ytId && !hasManualCoverRef.current) {
                          setImageUrl(`https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`);
                          pendingThumbFileRef.current = null;
                        } else if (isDirectVideoUrl(val)) {
                          void triggerVideoUrlAutoExtract(val);
                        }
                      }}
                      onBlur={() => {
                        if (isDirectVideoUrl(mediaUrl)) {
                          void triggerVideoUrlAutoExtract(mediaUrl);
                        }
                      }}
                      placeholder={
                        type === 'video' || type === 'livestream'
                          ? isReel
                            ? 'https://youtube.com/shorts/... أو رابط فيديو MP4 مباشر'
                            : 'ضع رابط يوتيوب أو رابط الفيديو المباشر...'
                          : 'ضع رابط يوتيوب أو رابط الفيديو/الصوت المباشر...'
                      }
                      className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:border-blue-600 focus:outline-hidden bg-white"
                      dir="ltr"
                    />
                  </div>

                  {mediaUploadProgress && <MediaUploadProgressBar progress={mediaUploadProgress} />}

                  {mediaUrl && (
                    <p className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      تم ربط {isReel ? 'الريلز' : 'رابط الوسائط'} بنجاح {extractYouTubeId(mediaUrl) ? '(تم التعرف على يوتيوب واستخراج الغلاف)' : ''}
                    </p>
                  )}

                  {/* معاينة فورية لنسبة العرض: عمودية 9:16 للريلز أو عرضية 16:9 للفيديو */}
                  {(type === 'video' || type === 'livestream') && (imageUrl || mediaUrl) && (() => {
                    const previewSource = resolveReelMediaSource({ media_url: mediaUrl });
                    const previewThumb = imageUrl.startsWith('data:image/')
                      ? imageUrl
                      : resolveReelThumbUrl({
                          media_url: mediaUrl,
                          image_url: imageUrl,
                          thumbnail_url: imageUrl,
                        });
                    if (isReel) {
                      return (
                        <div className="pt-2 flex flex-col sm:flex-row items-center sm:items-end gap-3">
                          <div
                            data-testid="admin-reel-preview-9-16"
                            className="relative w-32 aspect-[9/16] rounded-2xl overflow-hidden bg-[#04194a] border-2 border-sky-400/70 shadow-md shrink-0"
                          >
                            {previewSource.kind === 'video' ? (
                              <video
                                src={previewSource.src}
                                poster={previewThumb || undefined}
                                muted
                                playsInline
                                controls
                                className="w-full h-full object-cover"
                              />
                            ) : previewThumb ? (
                              <img
                                src={previewThumb}
                                alt={title || 'معاينة ريلز 9:16'}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                                onError={(ev) => {
                                  const imgEl = ev.currentTarget;
                                  const fb = resolveYouTubeFallbackUrl(imgEl.src);
                                  if (fb && fb !== imgEl.src) imgEl.src = fb;
                                }}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0956e8] to-[#04194a] text-white">
                                <Smartphone className="w-7 h-7" />
                              </div>
                            )}
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-between p-2">
                              <div className="flex items-center justify-between gap-1">
                                <span className="px-1.5 py-0.5 rounded bg-sky-600/90 text-[9px] font-black text-white">
                                  9:16
                                </span>
                                {reelDuration.trim() && (
                                  <span className="px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-white">
                                    {reelDuration.trim()}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] font-bold text-white line-clamp-2">
                                {title.trim() || 'معاينة الريلز العمودية'}
                              </p>
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-600 space-y-1">
                            <p className="font-bold text-slate-800 flex items-center gap-1">
                              <Play className="w-3.5 h-3.5 text-sky-600" />
                              <span>معاينة بطاقة الريلز العمودية (9:16)</span>
                            </p>
                            <p>هكذا سيظهر المقطع في شريط «فيديوهات قصيرة · ريلز» بالصفحة الرئيسية وبوابة الفيديو.</p>
                          </div>
                        </div>
                      );
                    }
                    return previewThumb ? (
                      <div className="pt-2 flex items-center gap-3">
                        <div className="relative w-40 aspect-video rounded-xl overflow-hidden bg-[#04194a] border border-slate-300 shrink-0">
                          <img
                            src={previewThumb}
                            alt={title || 'معاينة فيديو 16:9'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            onError={(ev) => {
                              const imgEl = ev.currentTarget;
                              const fb = resolveYouTubeFallbackUrl(imgEl.src);
                              if (fb && fb !== imgEl.src) imgEl.src = fb;
                            }}
                          />
                          {reelDuration.trim() && (
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-white">
                              {reelDuration.trim()}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-600 font-bold">معاينة العرض الأفقي (16:9)</span>
                      </div>
                    ) : null;
                  })()}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الموجز أو المقدمة</label>
                <textarea
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="موجز جذاب يظهر في البطاقات والمشاركات..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none focus:border-blue-600 focus:outline-hidden"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-700">المحتوى النصي الكامل</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => insertEditorialSyntax('heading')}
                      title="إدراج عنوان فرعي داخل المقال"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-[#06328a] border border-blue-200 transition cursor-pointer"
                    >
                      <Heading2 className="w-3.5 h-3.5" />
                      <span>عنوان فرعي ##</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => insertEditorialSyntax('quote')}
                      title="إدراج اقتباس تحريري مميز"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300/70 transition cursor-pointer"
                    >
                      <Quote className="w-3.5 h-3.5" />
                      <span>اقتباس &gt;</span>
                    </button>
                  </div>
                </div>
                <textarea
                  ref={contentTextareaRef}
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="نص المقال أو تفاصيل الحلقة ومحاور النقاش..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-hidden leading-relaxed"
                />
                <p className="text-[11px] text-slate-500">
                  تلميح تنسيق: ابدأ السطر بـ <span className="font-mono font-bold text-slate-700">##</span> للعناوين الفرعية، وبـ <span className="font-mono font-bold text-slate-700">&gt;</span> أو ضع الفقرة بين <span className="font-bold text-slate-700">«...»</span> لإبرازها كاقتباس تحريري.
                </p>
              </div>

              {/* حقول التحرير والوسوم الاختيارية */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>بيانات التحرير والوسوم (اختياري — تُعرض فقط عند تعبئتها)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Briefcase className="w-3 h-3 text-blue-600" />
                      <span>صفة الكاتب</span>
                    </label>
                    <input
                      type="text"
                      value={authorRole}
                      onChange={(e) => setAuthorRole(e.target.value)}
                      placeholder="مثال: كاتب صحفي، باحث اجتماعي..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Newspaper className="w-3 h-3 text-blue-600" />
                      <span>المراسل الميداني / المصدر</span>
                    </label>
                    <input
                      type="text"
                      value={sourceName}
                      onChange={(e) => setSourceName(e.target.value)}
                      placeholder="مثال: مكتب عدن / المركز الإعلامي..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Camera className="w-3 h-3 text-blue-600" />
                    <span>حقوق المصور / مصدر الصورة</span>
                  </label>
                  <input
                    type="text"
                    value={photoCredit}
                    onChange={(e) => setPhotoCredit(e.target.value)}
                    placeholder="مثال: عدسة محمد العامري / أرشيف المنصة..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Hash className="w-3 h-3 text-blue-600" />
                    <span>الوسوم والكلمات المفتاحية</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          handleAddHashtag();
                        }
                      }}
                      placeholder="اكتب وسماً ثم اضغط Enter أو إضافة..."
                      className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={handleAddHashtag}
                      className="px-3 py-2 text-xs font-bold text-blue-700 bg-blue-100 hover:bg-blue-200 rounded-xl transition cursor-pointer shrink-0"
                    >
                      إضافة وسم
                    </button>
                  </div>
                  {hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {hashtags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100/80 text-blue-800 text-[11px] font-bold"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveHashtag(tag)}
                            aria-label={`إزالة وسم ${tag}`}
                            className="text-blue-600 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* مفاتيح التحكم بالظهور في الشريط المتحرك والخبر الرئيسي */}
              <div className="space-y-2.5">
                <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Radio className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        إظهار في «شريط الأخبار العاجلة المتحرك (الاجتماعية)»
                      </p>
                      <p className="text-[11px] text-slate-500">
                        عند التفعيل يظهر عنوان المادة تلقائياً ضمن شريط الأخبار المتحرك أعلى المنصة.
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={showInTicker}
                      onChange={(e) => setShowInTicker(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                      <Tv className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        إظهار في «بطاقة الخبر الرئيسية»
                      </p>
                      <p className="text-[11px] text-slate-500">
                        التحكم المباشر بظهور هذه المادة ضمن شرائح بطاقة الخبر الرئيسية أعلى الموقع.
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={showInFeatured}
                      onChange={(e) => setShowInFeatured(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>

                {/* مفتاح تصنيف الفيديو كـ فيديو قصير / ريلز (9:16) */}
                {(type === 'video' || type === 'livestream') && (
                  <div className="p-3.5 bg-sky-50/80 rounded-xl border border-sky-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                        <Film className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          تصنيف كـ فيديو قصير / ريلز (9:16)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          عند التفعيل، يظهر المقطع ضمن شريط القصص العمودي (9:16) أعلى قسم الفيديو ويُفتح في مشغّل الريلز التفاعلي.
                        </p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isReel}
                        onChange={(e) => setIsReel(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-sky-600"></div>
                    </label>
                  </div>
                )}

                {/* مفتاح تفعيل/تعطيل أزرار المشاركة الاجتماعية */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                      <Share2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">إظهار أزرار المشاركة الاجتماعية</p>
                      <p className="text-[11px] text-slate-500">
                        عرض أيقونات المشاركة (تويتر / X، فيسبوك، واتساب، تلجرام) على البطاقة ونافذة التفاصيل بدون أسماء.
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={showSocialShare}
                      onChange={(e) => setShowSocialShare(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>
              </div>

              <div className="mt-5 flex flex-col-reverse sm:flex-row justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setShowModal(false);
                    resetFormFields();
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isUploadingImage || isUploadingMedia || isUploadingAuthorAvatar}
                  className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-md active:scale-95 flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{editingArticle ? 'جاري الحفظ...' : 'جاري النشر...'}</span>
                    </>
                  ) : (
                    <span>{editingArticle ? 'حفظ التعديلات' : 'نشر المادة'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: إحصائيات الكتّاب وصناع المحتوى */}
      {showAuthorAnalyticsModal && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="إحصائيات ومتابعة الكتّاب والمراسلين"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/65 backdrop-blur-xs p-3 sm:p-4 overflow-x-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAuthorAnalyticsModal(false);
          }}
        >
          <div className="w-[calc(100vw-1.5rem)] sm:w-full max-w-2xl bg-white rounded-3xl p-4 sm:p-6 shadow-2xl text-right max-h-[90dvh] overflow-y-auto overflow-x-hidden space-y-4 sm:space-y-5 box-border">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 min-w-0">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug break-words whitespace-normal">
                    إحصائيات ومتابعة الكتّاب والمراسلين
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed break-words whitespace-normal mt-0.5">
                    قراءات ومؤشرات حقيقية محسوبة لحظياً من المواد المنشورة وسجلات المتابعة
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="إغلاق نافذة إحصائيات الكتّاب"
                onClick={() => setShowAuthorAnalyticsModal(false)}
                className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1.5 rounded-xl text-sm cursor-pointer shrink-0 transition"
              >
                ✕
              </button>
            </div>

            {(() => {
              const summaries = computeAllAuthorSummaries(
                articles,
                authorFollowState.counts,
                new Set(authorFollowState.followingKeys)
              );
              if (summaries.length === 0) {
                return (
                  <EmptyState
                    icon={Users}
                    title="لا توجد بيانات كتّاب بعد"
                    description="عند إضافة اسم الكاتب في المواد المنشورة ستظهر إحصائياته الكاملة هنا تلقائياً."
                    className="py-10"
                  />
                );
              }
              return (
                <div className="space-y-3 min-w-0">
                  {summaries.map((summary) => (
                    <div
                      key={summary.authorKey}
                      className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col gap-3 min-w-0 overflow-hidden"
                    >
                      <div className="flex items-start gap-3 min-w-0 w-full">
                        {summary.authorAvatar ? (
                          <img
                            src={summary.authorAvatar}
                            alt={summary.authorName}
                            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border-2 border-blue-200 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-blue-700 text-white font-black text-sm flex items-center justify-center shrink-0">
                            {summary.authorName.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <h4 className="text-sm font-black text-slate-900 break-words whitespace-normal leading-snug">
                            {summary.authorName}
                          </h4>
                          {summary.authorRole && (
                            <p className="text-[11px] font-bold text-blue-700 break-words whitespace-normal">
                              {summary.authorRole}
                            </p>
                          )}
                          {summary.topArticle && (
                            <button
                              type="button"
                              onClick={(e) => {
                                setShowAuthorAnalyticsModal(false);
                                handlePreviewArticle(summary.topArticle!, e);
                              }}
                              className="w-full max-w-full text-[11px] text-slate-500 hover:text-blue-700 text-right cursor-pointer mt-0.5 block min-w-0 leading-relaxed break-words whitespace-normal line-clamp-2"
                            >
                              الأكثر قراءة:{' '}
                              <strong className="text-slate-700 break-words">
                                {summary.topArticle.title}
                              </strong>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-center w-full min-w-0">
                        <div className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 min-w-0">
                          <span className="block text-[10px] text-slate-400 font-bold truncate">المواد</span>
                          <span className="text-sm font-black text-slate-900 tabular-nums block">
                            {summary.publishedCount}
                          </span>
                        </div>
                        <div className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 min-w-0">
                          <span className="block text-[10px] text-slate-400 font-bold truncate">المشاهدات</span>
                          <span className="text-sm font-black text-blue-700 tabular-nums block">
                            {summary.totalViews.toLocaleString('ar-SA')}
                          </span>
                        </div>
                        <div className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 min-w-0">
                          <span className="block text-[10px] text-slate-400 font-bold truncate">المتوسط</span>
                          <span className="text-sm font-black text-emerald-700 tabular-nums block">
                            {summary.averageViews.toLocaleString('ar-SA')}
                          </span>
                        </div>
                        <div className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 min-w-0">
                          <span className="block text-[10px] text-slate-400 font-bold truncate">المتابعون</span>
                          <span className="text-sm font-black text-amber-700 tabular-nums block">
                            {summary.followersCount.toLocaleString('ar-SA')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
