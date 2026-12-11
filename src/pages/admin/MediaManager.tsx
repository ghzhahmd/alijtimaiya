/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مكتبة الوسائط والملفات (Media Library) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Search,
  Trash2,
  Eye,
  Edit2,
  RefreshCw,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  X,
  Download,
  Copy,
  Check,
  Loader2,
  Save,
  CloudDownload,
  Music,
  Film,
  FolderOpen,
  Play,
  Sparkles,
} from 'lucide-react';
import { mediaService } from '../../services/media';
import { dbService, MEDIA_UPDATED_EVENT } from '../../services/db';
import { dbPhase2 } from '../../services/db_phase2';
import { trashService } from '../../services/trash';
import { MediaItem } from '../../types/database';
import { EmptyState } from '../../components/EmptyState';
import { MediaUploadProgressBar } from '../../components/MediaUploadProgressBar';
import { authService } from '../../services/auth';
import {
  categorizeMediaKind,
  computeVisibleMediaStats,
  MediaKindFilter,
} from '../../utils/mediaHelpers';
import {
  UploadProgressInfo,
  extractVideoMetadataAndThumbnail,
  findDuplicateMediaGroups,
  resolveVideoThumbnailForItem,
} from '../../utils/mediaProcessing';

export const MediaManager: React.FC = () => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<MediaKindFilter>('all');

  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [isEditingModal, setIsEditingModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editAltText, setEditAltText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<UploadProgressInfo | null>(null);
  const [isDraggingUpload, setIsDraggingUpload] = useState(false);
  const [cleaningDuplicates, setCleaningDuplicates] = useState(false);
  const [syncingStorage, setSyncingStorage] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [, setRefreshTick] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetIdRef = useRef<string | null>(null);

  const categories = dbService.getCategories();
  const isSuper = authService.hasRole('super_admin');
  const canUpload = authService.hasPermission('media:upload') || isSuper;
  const canEdit = canUpload || authService.hasPermission('content:edit') || isSuper;
  const canDelete = authService.hasPermission('media:delete') || isSuper;

  useEffect(() => {
    const refresh = () => setRefreshTick((k) => k + 1);
    window.addEventListener(MEDIA_UPDATED_EVENT, refresh);
    // مزامنة تلقائية صامتة عند فتح مكتبة الوسائط لجلب ملفات جدول media و Storage
    void mediaService.syncWithCloudAndStorage().catch(() => {});
    return () => window.removeEventListener(MEDIA_UPDATED_EVENT, refresh);
  }, []);

  useEffect(() => {
    if (!uploadSuccess && !uploadError) return;
    const t = window.setTimeout(() => {
      setUploadSuccess('');
      setUploadError('');
    }, 5500);
    return () => window.clearTimeout(t);
  }, [uploadSuccess, uploadError]);

  const rawAllMediaItems = dbService.getMedia();
  const allMediaItems = mediaService.getMedia();
  const mediaItems = mediaService.getMedia({
    search: search.trim() || undefined,
    categoryId: selectedCategory === 'all' ? undefined : selectedCategory,
    type: selectedType,
  });

  const duplicateGroups = React.useMemo(
    () => findDuplicateMediaGroups(allMediaItems),
    [allMediaItems]
  );
  const duplicateCount = React.useMemo(
    () => duplicateGroups.reduce((sum, g) => sum + g.duplicateItems.length, 0),
    [duplicateGroups]
  );

  const stats = React.useMemo(
    () => computeVisibleMediaStats(rawAllMediaItems),
    [rawAllMediaItems]
  );

  const handleSyncStorage = async () => {
    if (syncingStorage) return;
    setSyncingStorage(true);
    setUploadError('');
    setUploadSuccess('');
    try {
      const res = await mediaService.syncWithCloudAndStorage();
      setRefreshTick((k) => k + 1);
      if (res.newlySynced > 0) {
        setUploadSuccess(`تمت المزامنة بنجاح وجلب ${res.newlySynced} ملفاً جديداً من السحابة والتخزين (الإجمالي: ${res.total}).`);
      } else {
        setUploadSuccess(`مكتبة الوسائط محدثة بالكامل (${res.total} ملف متطابق مع السحابة والتخزين).`);
      }
    } catch (err: any) {
      setUploadError(err?.message || 'تعذر إتمام المزامنة مع التخزين السحابي');
    } finally {
      setSyncingStorage(false);
    }
  };

  const openModal = (item: MediaItem, startInEditMode = false) => {
    setPreviewItem(item);
    setDownloadProgress(null);
    setEditTitle(item.title || '');
    setEditCategory(item.category_id || '');
    setEditTags(Array.isArray(item.tags) ? item.tags.join(', ') : '');
    setEditAltText(item.alt_text || item.title || '');
    setIsEditingModal(startInEditMode);
  };

  const processUploadFile = async (file: File) => {
    setUploadLoading(true);
    setUploadError('');
    setUploadSuccess('');
    setUploadProgress({
      percent: 5,
      loadedBytes: 0,
      totalBytes: file.size,
      stage: 'preparing',
      label: 'جاري تجهيز الملف للرفع...',
    });

    const isVideoFile =
      categorizeMediaKind(file.type, file.name.split('.').pop()) === 'video' ||
      /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(file.name);
    const extractedVideoMeta = isVideoFile
      ? await extractVideoMetadataAndThumbnail(file).catch(() => null)
      : null;

    const res = await mediaService.uploadFile(file, {
      title: file.name,
      categoryId: selectedCategory === 'all' ? undefined : selectedCategory,
      tags: ['مرفوعات'],
      preservePngTransparency: true,
      deduplicate: true,
      onProgress: (info) => setUploadProgress(info),
    });

    if (res.success && res.item) {
      if (isVideoFile && extractedVideoMeta?.thumbnailFile) {
        const thumbRes = await dbPhase2
          .uploadMediaFile(extractedVideoMeta.thumbnailFile, { skipWebpConversion: true })
          .catch(() => null);
        if (thumbRes?.success && thumbRes.url) {
          await mediaService
            .linkVideoAndThumbnailAsync({
              videoUrl: res.item.file_path,
              videoTitle: res.item.title || file.name,
              videoFileName: file.name,
              videoSize: file.size,
              videoMime: file.type,
              thumbUrl: thumbRes.url,
              thumbFileName: extractedVideoMeta.thumbnailFile.name,
              thumbSize: extractedVideoMeta.thumbnailFile.size,
              thumbMime: extractedVideoMeta.thumbnailFile.type,
              thumbSha256: thumbRes.sha256,
            })
            .catch(() => {});
        }
      }

      if (res.deduplicated) {
        setUploadSuccess(`الملف "${file.name}" موجود مسبقاً في المكتبة، وتم ربطه دون تكرار.`);
      } else {
        setUploadSuccess(
          `تم رفع الملف بنجاح${res.cloudStorage ? ' إلى التخزين السحابي' : ''}: ${file.name}`
        );
      }
      setRefreshTick((k) => k + 1);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } else {
      setUploadError(res.error || 'فشل رفع الملف');
    }

    setUploadLoading(false);
    window.setTimeout(() => setUploadProgress(null), 1800);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await processUploadFile(files[0]);
  };

  const handleCleanupDuplicates = async () => {
    if (cleaningDuplicates || duplicateCount === 0) return;
    setCleaningDuplicates(true);
    setUploadError('');
    setUploadSuccess('');
    try {
      const res = await mediaService.cleanupDuplicateMediaAsync();
      setRefreshTick((k) => k + 1);
      if (res.removedCount > 0) {
        setUploadSuccess(`تم تنظيف ${res.removedCount} ملفاً مكرراً مع الاحتفاظ بالنسخة الأصلية ودمج الوسوم.`);
      } else {
        setUploadSuccess('لا توجد نسخ مكررة تحتاج إلى حذف.');
      }
    } catch (err: any) {
      setUploadError(err?.message || 'تعذر تنظيف النسخ المكررة');
    } finally {
      setCleaningDuplicates(false);
    }
  };

  const triggerReplaceFor = (itemId: string) => {
    replaceTargetIdRef.current = itemId;
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  };

  const handleReplaceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const targetId = replaceTargetIdRef.current;
    if (!files || files.length === 0 || !targetId) return;

    const file = files[0];
    setReplacingId(targetId);
    setUploadError('');
    setUploadSuccess('');

    const res = await mediaService.replaceFile(targetId, file, {
      onProgress: (info) => setUploadProgress(info),
    });
    if (res.success && res.item) {
      setUploadSuccess(
        `تم استبدال الملف وتحديثه في التخزين السحابي بنجاح: ${res.item.file_name}`
      );
      if (previewItem && previewItem.id === targetId) {
        setPreviewItem(res.item);
      }
      setRefreshTick((k) => k + 1);
    } else {
      setUploadError(res.error || 'تعذر استبدال الملف');
    }

    setReplacingId(null);
    replaceTargetIdRef.current = null;
    if (replaceInputRef.current) replaceInputRef.current.value = '';
    window.setTimeout(() => setUploadProgress(null), 1800);
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewItem) return;

    setSavingEdit(true);
    setUploadError('');
    setUploadSuccess('');

    const tagsArray = editTags
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const res = await mediaService.updateMediaDetails(previewItem.id, {
      title: editTitle,
      categoryId: editCategory || undefined,
      tags: tagsArray,
      altText: editAltText,
    });

    if (res.success && res.item) {
      setPreviewItem(res.item);
      setIsEditingModal(false);
      setRefreshTick((k) => k + 1);
      setUploadSuccess(`تم حفظ التعديلات على "${res.item.title}" بنجاح.`);
    } else {
      setUploadError(res.error || 'تعذر حفظ تعديلات الملف');
    }
    setSavingEdit(false);
  };

  const handleConfirmDelete = async (item: MediaItem) => {
    setDeletingId(item.id);
    setUploadError('');
    setUploadSuccess('');

    const res = await trashService.softDeleteMediaAsync(item.id);
    if (res.success) {
      setConfirmDeleteId(null);
      if (previewItem?.id === item.id) {
        setPreviewItem(null);
      }
      setUploadSuccess(`تم نقل الملف "${item.title}" إلى المحذوفات لمدة 30 يوماً قبل الحذف النهائي.`);
      setRefreshTick((k) => k + 1);
    } else {
      setUploadError(res.error || 'تعذر نقل الملف إلى المحذوفات');
    }
    setDeletingId(null);
  };

  const handleCopyPath = async (item: MediaItem) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(item.file_path);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden replacement file input shared by cards & modal */}
      <input
        type="file"
        ref={replaceInputRef}
        onChange={handleReplaceFileChange}
        accept="image/*,audio/*,video/*,.pdf,.doc,.docx"
        className="hidden"
      />

      {/* Header bar */}
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-black text-slate-900">مكتبة الوسائط والملفات</h2>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canDelete && duplicateCount > 0 && (
            <button
              type="button"
              onClick={handleCleanupDuplicates}
              disabled={cleaningDuplicates}
              title={cleaningDuplicates ? 'جاري التنظيف...' : `تنظيف النسخ المكررة (${duplicateCount})`}
              aria-label={`تنظيف النسخ المكررة (${duplicateCount})`}
              className="flex items-center gap-1.5 px-3 py-2.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {cleaningDuplicates ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-amber-600" />
              )}
              <span>({duplicateCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSyncStorage}
            disabled={syncingStorage}
            title="مزامنة التخزين السحابي"
            aria-label="مزامنة التخزين السحابي"
            className="p-2.5 text-slate-700 bg-white border border-slate-300 hover:border-blue-500 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 shrink-0"
          >
            <CloudDownload className={`w-4 h-4 text-blue-700 ${syncingStorage ? 'animate-pulse' : ''}`} />
          </button>

          {canUpload && (
            <div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*,audio/*,video/*,.pdf,.doc,.docx"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadLoading}
                title="رفع ملف جديد"
                aria-label="رفع ملف جديد"
                className="p-2.5 text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 shrink-0"
              >
                {uploadLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* منطقة السحب والإفلات وشريط التقدم الفعلي */}
      {canUpload && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingUpload(true);
          }}
          onDragLeave={() => setIsDraggingUpload(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingUpload(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void processUploadFile(dropped);
          }}
          className={`rounded-2xl border-2 border-dashed p-3 transition text-center space-y-2 ${
            isDraggingUpload
              ? 'border-blue-600 bg-blue-50/80'
              : 'border-slate-200 bg-slate-50/70 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-700">
            <Upload className="w-4 h-4 text-blue-700 shrink-0" />
            <span>منطقة السحب والإفلات للرفع المباشر</span>
          </div>
          {uploadProgress && (
            <div className="max-w-xl mx-auto text-right">
              <MediaUploadProgressBar progress={uploadProgress} />
            </div>
          )}
        </div>
      )}

      {/* Quick KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">إجمالي الملفات</span>
            <strong className="text-lg font-black text-slate-900 tabular-nums">{stats.total}</strong>
          </div>
          <FolderOpen className="w-5 h-5 text-blue-600" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">الصور</span>
            <strong className="text-lg font-black text-slate-900 tabular-nums">{stats.images}</strong>
          </div>
          <ImageIcon className="w-5 h-5 text-amber-500" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">المستندات</span>
            <strong className="text-lg font-black text-slate-900 tabular-nums">{stats.documents}</strong>
          </div>
          <FileText className="w-5 h-5 text-slate-600" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">صوت وفيديو</span>
            <strong className="text-lg font-black text-slate-900 tabular-nums">{stats.av}</strong>
          </div>
          <Film className="w-5 h-5 text-blue-700" />
        </div>
      </div>

      {uploadSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{uploadSuccess}</span>
        </div>
      )}

      {uploadError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الوسوم..."
            className="w-full pl-3 pr-9 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as MediaKindFilter)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-bold bg-white"
          >
            <option value="all">كافة أنواع الملفات</option>
            <option value="image">الصور فقط</option>
            <option value="thumbnails">الصور المصغرة للفيديو</option>
            <option value="document">المستندات فقط</option>
            <option value="audio">الملفات الصوتية</option>
            <option value="video">ملفات الفيديو</option>
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-medium bg-white"
          >
            <option value="all">كافة التصنيفات</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Media Items Grid */}
      {mediaItems.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          description="لا توجد ملفات وسائط متطابقة حالياً."
          actionText={canUpload ? 'رفع أول ملف' : undefined}
          onAction={() => fileInputRef.current?.click()}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {mediaItems.map((item) => {
            const kind = categorizeMediaKind(item.mime_type, item.file_extension);
            const isReplacing = replacingId === item.id;
            const isDeleting = deletingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition group flex flex-col justify-between"
              >
                <div
                  className="aspect-square bg-slate-100 flex items-center justify-center overflow-hidden relative cursor-pointer"
                  onClick={() => openModal(item, false)}
                >
                  {kind === 'image' ? (
                    <img
                      src={item.file_path}
                      alt={item.alt_text || item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      referrerPolicy="no-referrer"
                    />
                  ) : kind === 'audio' ? (
                    <div className="flex flex-col items-center justify-center text-blue-600">
                      <Music className="w-10 h-10" />
                      <span className="text-[10px] font-bold uppercase mt-1">{item.file_extension || 'AUDIO'}</span>
                    </div>
                  ) : kind === 'video' ? (() => {
                    const posterUrl = resolveVideoThumbnailForItem(item, rawAllMediaItems);
                    if (posterUrl) {
                      return (
                        <div className="relative w-full h-full bg-[#04194a]">
                          <img
                            src={posterUrl}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                            <span className="w-10 h-10 rounded-full bg-white/90 text-[#0956e8] flex items-center justify-center shadow-lg">
                              <Play className="w-4 h-4 fill-current" />
                            </span>
                          </div>
                          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-bold uppercase text-white">
                            {item.file_extension || 'VIDEO'}
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-col items-center justify-center text-blue-700">
                        <Film className="w-10 h-10" />
                        <span className="text-[10px] font-bold uppercase mt-1">{item.file_extension || 'VIDEO'}</span>
                      </div>
                    );
                  })() : (
                    <div className="flex flex-col items-center justify-center text-slate-400">
                      <FileText className="w-10 h-10" />
                      <span className="text-[10px] font-bold uppercase mt-1">{item.file_extension}</span>
                    </div>
                  )}

                  {isReplacing && (
                    <div className="absolute inset-0 bg-[#06328a]/75 flex flex-col items-center justify-center text-white text-[11px] font-bold gap-1.5 z-10">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>جاري الاستبدال...</span>
                    </div>
                  )}

                  <div className="hidden sm:flex absolute inset-0 bg-[#06328a]/40 opacity-0 group-hover:opacity-100 transition-opacity items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openModal(item, false);
                      }}
                      className="p-1.5 rounded-lg bg-white text-slate-800 hover:bg-slate-100 shadow-xs cursor-pointer"
                      title="معاينة"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-2.5 text-right flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800 truncate" title={item.title}>
                      {item.title}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono tabular-nums">
                      {(item.file_size / 1024).toFixed(0)} KB · {item.file_extension || 'file'}
                    </p>
                  </div>

                  {(canEdit || canDelete) && (
                    isConfirmingDelete ? (
                      <div className="pt-2 border-t border-rose-100 bg-rose-50/70 -mx-2.5 -mb-2.5 px-2.5 py-2 space-y-1.5">
                        <p className="text-[10px] font-bold text-rose-700 text-center">نقل للمحذوفات (30 يوماً)؟</p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleConfirmDelete(item)}
                            className="py-1 px-2 rounded-lg text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                          >
                            {isDeleting ? 'جاري...' : 'تأكيد'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="py-1 px-2 rounded-lg text-[10px] font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openModal(item, true)}
                            className="py-1.5 px-1 rounded-lg text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 transition flex items-center justify-center gap-1 cursor-pointer"
                            title="تعديل تفاصيل الملف"
                          >
                            <Edit2 className="w-3 h-3 shrink-0" />
                            <span>تعديل</span>
                          </button>
                        )}
                        {canUpload && (
                          <button
                            type="button"
                            disabled={isReplacing}
                            onClick={() => triggerReplaceFor(item.id)}
                            className="py-1.5 px-1 rounded-lg text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 transition flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                            title="استبدال الملف من الجهاز في التخزين السحابي"
                          >
                            <RefreshCw className={`w-3 h-3 shrink-0 ${isReplacing ? 'animate-spin' : ''}`} />
                            <span>استبدال</span>
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="py-1.5 px-1 rounded-lg text-[10px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 transition flex items-center justify-center gap-1 cursor-pointer"
                            title="حذف الملف نهائياً"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview & Edit/Replace Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/70 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-slate-900 truncate">{previewItem.title}</h3>
                <p className="text-[11px] text-slate-400 font-mono truncate">{previewItem.file_name}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewItem(null);
                  setIsEditingModal(false);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-center bg-slate-100 rounded-2xl p-4 min-h-[220px] relative">
              {categorizeMediaKind(previewItem.mime_type, previewItem.file_extension) === 'image' ? (
                <img
                  src={previewItem.file_path}
                  alt={previewItem.alt_text || previewItem.title}
                  className="max-h-[320px] object-contain rounded-lg"
                  referrerPolicy="no-referrer"
                />
              ) : categorizeMediaKind(previewItem.mime_type, previewItem.file_extension) === 'audio' ? (
                <div className="w-full max-w-md space-y-3 text-center">
                  <Music className="w-12 h-12 mx-auto text-blue-600" />
                  <audio controls src={previewItem.file_path} className="w-full" />
                </div>
              ) : categorizeMediaKind(previewItem.mime_type, previewItem.file_extension) === 'video' ? (
                <video
                  controls
                  src={previewItem.file_path}
                  poster={resolveVideoThumbnailForItem(previewItem, allMediaItems) || undefined}
                  className="max-h-[320px] w-full rounded-xl bg-black"
                />
              ) : (
                <div className="text-center py-8">
                  <FileText className="w-16 h-16 mx-auto text-blue-600 mb-2" />
                  <p className="text-xs font-bold text-slate-700">{previewItem.file_name}</p>
                  <button
                    type="button"
                    onClick={() =>
                      void mediaService.downloadMediaWithProgress(
                        previewItem.file_path,
                        previewItem.file_name,
                        setDownloadProgress
                      )
                    }
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل / حفظ الملف</span>
                  </button>
                </div>
              )}

              {replacingId === previewItem.id && (
                <div className="absolute inset-0 bg-[#06328a]/75 rounded-2xl flex flex-col items-center justify-center text-white text-xs font-bold gap-2">
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span>جاري رفع الملف البديل إلى التخزين السحابي...</span>
                </div>
              )}
            </div>

            {downloadProgress && (
              <div className="mt-3">
                <MediaUploadProgressBar progress={downloadProgress} />
              </div>
            )}

            {isEditingModal ? (
              <form onSubmit={handleSaveDetails} className="mt-4 space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم / عنوان الملف *</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">التصنيف</label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-medium focus:outline-none focus:border-blue-600"
                    >
                      <option value="">بدون تصنيف</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الوسوم (مفصولة بفاصلة)</label>
                    <input
                      type="text"
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      placeholder="شعار، هوية، إعلان"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">النص البديل للوصول (Alt Text)</label>
                  <input
                    type="text"
                    value={editAltText}
                    onChange={(e) => setEditAltText(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingModal(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/60 rounded-xl transition cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                  >
                    {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>حفظ التعديلات</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-600">
                <div>
                  <span className="font-bold text-slate-400 block text-[10px]">نوع الملف (MIME)</span>
                  <span className="font-mono">{previewItem.mime_type}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-400 block text-[10px]">الحجم</span>
                  <span className="font-mono tabular-nums">{(previewItem.file_size / 1024).toFixed(1)} KB</span>
                </div>
                <div>
                  <span className="font-bold text-slate-400 block text-[10px]">تاريخ الرفع</span>
                  <span dir="ltr">{new Date(previewItem.created_at).toLocaleString('ar-SA')}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-400 block text-[10px]">الوسوم</span>
                  <span>{(Array.isArray(previewItem.tags) ? previewItem.tags : []).join(', ') || 'بدون وسوم'}</span>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {canEdit && !isEditingModal && (
                  <button
                    type="button"
                    onClick={() => setIsEditingModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>تعديل التفاصيل</span>
                  </button>
                )}

                {canUpload && (
                  <button
                    type="button"
                    disabled={replacingId === previewItem.id}
                    onClick={() => triggerReplaceFor(previewItem.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-xl transition cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${replacingId === previewItem.id ? 'animate-spin' : ''}`} />
                    <span>استبدال الملف</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyPath(previewItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
                >
                  {copiedId === previewItem.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === previewItem.id ? 'تم النسخ' : 'نسخ الرابط'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void mediaService.downloadMediaWithProgress(
                      previewItem.file_path,
                      previewItem.file_name,
                      setDownloadProgress
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل الملف</span>
                </button>

                {canDelete && (
                  confirmDeleteId === previewItem.id ? (
                    <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-xl">
                      <span className="text-[11px] font-bold text-rose-700">تأكيد الحذف؟</span>
                      <button
                        type="button"
                        disabled={deletingId === previewItem.id}
                        onClick={() => handleConfirmDelete(previewItem)}
                        className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                      >
                        {deletingId === previewItem.id ? 'جاري...' : 'تأكيد'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-[11px] font-bold text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(previewItem.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف نهائي</span>
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setPreviewItem(null);
                  setIsEditingModal(false);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
