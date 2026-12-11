/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * إدارة التصنيفات الموحدة (Unified Categories SSOT Manager) - منصة الاجتماعية
 * المصدر المركزي الوحيد المعتمد على جدول `public.categories` مع خصائص الألوان ونطاقات الظهور
 * يخدم بشكل فوري ومتزامن: شريط الأخبار والعاجل، الإعلام والتوعية، الصفحات، والمشاريع.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  FolderTree,
  CheckCircle2,
  AlertTriangle,
  Search,
  Eye,
  EyeOff,
  Loader2,
  X,
  SlidersHorizontal,
  Sparkles,
  Zap,
  Check,
  Tags,
  Layers,
} from 'lucide-react';
import { CATEGORIES_UPDATED_EVENT, dbService } from '../../services/db';
import { Category, CategoryModule } from '../../types/database';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { TICKER_CATEGORY_COLOR_PALETTE } from '../../utils/newsTickerHelpers';
import type { NewsTickerCategoryColor } from '../../types/phase2';
import {
  detectDuplicateOrLegacyCategories,
  resolvePrimaryModuleForScopes,
  UNIFIED_CATEGORY_GROUPS,
  UNIFIED_CATEGORY_SCOPES,
  UnifiedCategoriesConfig,
  UnifiedCategoryGroup,
  UnifiedCategoryItem,
  UnifiedCategoryScope,
} from '../../utils/unifiedCategories';

const MODULE_OPTIONS: Array<{ value: CategoryModule; label: string }> = [
  { value: 'news_ticker', label: 'شريط أخبار الاجتماعية (news_ticker)' },
  { value: 'articles', label: 'المقالات والأخبار (articles)' },
  { value: 'awareness', label: 'الإعلام والتوعية (awareness)' },
  { value: 'projects', label: 'المشاريع التنموية (projects)' },
  { value: 'initiatives', label: 'مختبر المبادرات (initiatives)' },
  { value: 'campaigns', label: 'الحملات الاجتماعية (campaigns)' },
  { value: 'pages', label: 'الصفحات والمحتوى (pages)' },
  { value: 'media', label: 'مكتبة الوسائط (media)' },
  { value: 'products', label: 'منتجات الأسر المنتجة (products)' },
  { value: 'news', label: 'الأخبار العامة (news)' },
];

const generateCategorySlug = (inputName: string, currentSlug: string): string => {
  const raw = (currentSlug || inputName || '').trim().toLowerCase();
  const ascii = raw
    .replace(/[^\w\u0621-\u064A-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (ascii && /^[a-z0-9_-]+$/i.test(ascii)) {
    return ascii;
  }
  const suffix = Date.now().toString(36).slice(-5);
  return `cat-${suffix}`;
};

export interface ContentManagerProps {
  embeddedMode?: boolean;
  defaultScopeFilter?: UnifiedCategoryScope | 'all';
  onOpenFullCategoriesPage?: () => void;
}

export const ContentManager: React.FC<ContentManagerProps> = ({
  embeddedMode = false,
  defaultScopeFilter = 'all',
  onOpenFullCategoriesPage,
}) => {
  const [rawDbCategories, setRawDbCategories] = useState<Category[]>(() => dbService.getCategories());
  const [unifiedConfig, setUnifiedConfig] = useState<UnifiedCategoriesConfig>(() =>
    dbService.getUnifiedCategoriesConfig()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<UnifiedCategoryGroup | 'all'>('all');
  const [scopeFilter, setScopeFilter] = useState<UnifiedCategoryScope | 'all'>(defaultScopeFilter);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<UnifiedCategoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedCategoryItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeduplicating, setIsDeduplicating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [group, setGroup] = useState<UnifiedCategoryGroup>('news_field');
  const [color, setColor] = useState<NewsTickerCategoryColor>('blue');
  const [scopes, setScopes] = useState<UnifiedCategoryScope[]>(['ticker', 'awareness', 'pages']);
  const [isBreaking, setIsBreaking] = useState<boolean>(false);
  const [breakingKind, setBreakingKind] = useState<'urgent' | 'important'>('urgent');
  const [module, setModule] = useState<Category['module']>('articles');
  const [parentId, setParentId] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [description, setDescription] = useState('');

  const canManage =
    authService.hasPermission('categories:manage') ||
    authService.hasPermission('awareness:manage') ||
    authService.canAccessAdminPanel();

  const reloadCategories = () => {
    setRawDbCategories(dbService.getCategories());
    setUnifiedConfig(dbService.getUnifiedCategoriesConfig());
  };

  useEffect(() => {
    const handleSync = () => reloadCategories();
    window.addEventListener(CATEGORIES_UPDATED_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(CATEGORIES_UPDATED_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const showToast = (type: 'success' | 'warning' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const unifiedCategories = useMemo(
    () =>
      dbService.getUnifiedCategories({
        scope: 'all',
        onlyActive: false,
        deduplicateAliases: true,
        includeCanonicalFallbacks: true,
      }),
    [rawDbCategories, unifiedConfig]
  );

  const duplicateReport = useMemo(
    () => detectDuplicateOrLegacyCategories(rawDbCategories),
    [rawDbCategories]
  );

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of unifiedCategories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [unifiedCategories]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedCategories.filter((cat) => {
      if (groupFilter !== 'all' && cat.group !== groupFilter) return false;
      if (scopeFilter !== 'all' && !cat.scopes.includes(scopeFilter)) return false;
      if (statusFilter === 'active' && cat.is_active === false) return false;
      if (statusFilter === 'inactive' && cat.is_active !== false) return false;
      if (!q) return true;
      return (
        cat.name.toLowerCase().includes(q) ||
        cat.slug.toLowerCase().includes(q) ||
        (cat.description || '').toLowerCase().includes(q) ||
        (cat.module || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedCategories, searchQuery, groupFilter, scopeFilter, statusFilter]);

  const groupedCategories = useMemo(() => {
    return UNIFIED_CATEGORY_GROUPS.map((grp) => ({
      ...grp,
      items: filteredCategories.filter((cat) => cat.group === grp.key),
    })).filter((grp) => grp.items.length > 0);
  }, [filteredCategories]);

  const parentCandidates = useMemo(() => {
    return unifiedCategories.filter((c) => c.id !== editingCategory?.id);
  }, [unifiedCategories, editingCategory]);

  const toggleScope = (targetScope: UnifiedCategoryScope) => {
    setScopes((prev) => {
      if (prev.includes(targetScope)) {
        if (prev.length === 1) return prev; // يجب بقاء نطاق واحد على الأقل
        return prev.filter((s) => s !== targetScope);
      }
      return [...prev, targetScope];
    });
  };

  const handleDeduplicateNow = async () => {
    setIsDeduplicating(true);
    try {
      const res = await dbService.deduplicateUnifiedCategoriesAsync();
      reloadCategories();
      showToast(
        'success',
        `تم توحيد التصنيفات بنجاح (توحيد ${res.renamedCount}، إزالة ${res.removedCount} مكررات، واستكمال ${res.seededCount} تصنيفات معيارية).`
      );
    } finally {
      setIsDeduplicating(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      showToast('error', 'يرجى إدخال اسم التصنيف.');
      return;
    }

    const baseSlug = generateCategorySlug(cleanName, slug);
    const conflict = rawDbCategories.find(
      (c) => c.slug.toLowerCase() === baseSlug.toLowerCase() && c.id !== editingCategory?.id
    );
    const finalSlug = conflict ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
    const effectiveModule = resolvePrimaryModuleForScopes(scopes, module);

    const existingDbRow = editingCategory
      ? rawDbCategories.find((r) => r.id === editingCategory.id || r.slug === editingCategory.slug)
      : undefined;

    setIsSaving(true);
    try {
      const result = await dbService.saveCategoryAsync({
        id: existingDbRow?.id,
        name: cleanName,
        slug: finalSlug,
        module: effectiveModule,
        parent_id: parentId || undefined,
        description: description.trim() || undefined,
        sort_order: Number(sortOrder) || unifiedCategories.length + 1,
        is_active: isActive,
      });

      await dbService.setUnifiedCategoryMetadataAsync([finalSlug, result.item.name, result.item.id], {
        group,
        color,
        scopes: scopes.length > 0 ? scopes : ['awareness'],
        is_breaking: isBreaking,
        breaking_kind: isBreaking ? breakingKind : null,
        default_badge: cleanName,
        default_action_url: editingCategory?.default_action_url || '/news-events',
      });

      reloadCategories();
      setShowModal(false);
      setEditingCategory(null);
      setName('');
      setSlug('');
      setParentId('');
      setDescription('');

      if (result.syncedCloud) {
        showToast('success', `تم حفظ التصنيف الموحد «${result.item.name}» ومزامنته فوراً في الشريط والإعلام.`);
      } else {
        showToast('warning', result.error || 'تم الحفظ محلياً ومزامنته مع الواجهات مع تعذر التأكيد السحابي حالياً.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (cat: UnifiedCategoryItem) => {
    const nextState = cat.is_active === false;
    const existingDbRow = rawDbCategories.find((r) => r.id === cat.id || r.slug === cat.slug);
    const res = await dbService.saveCategoryAsync({
      id: existingDbRow?.id,
      name: cat.name,
      slug: cat.slug,
      module: cat.module,
      description: cat.description,
      sort_order: cat.sort_order,
      is_active: nextState,
    });
    reloadCategories();
    if (res.syncedCloud) {
      showToast('success', nextState ? `تم تفعيل التصنيف «${cat.name}».` : `تم تعطيل التصنيف «${cat.name}».`);
    } else {
      showToast('warning', res.error || 'تم التحديث محلياً.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const targetName = deleteTarget.name;
      const existingDbRow = rawDbCategories.find(
        (r) => r.id === deleteTarget.id || r.slug === deleteTarget.slug
      );
      if (existingDbRow) {
        const res = await dbService.deleteCategoryAsync(existingDbRow.id);
        reloadCategories();
        setDeleteTarget(null);
        if (res.syncedCloud) {
          showToast('success', `تم حذف التصنيف «${targetName}» من قاعدة البيانات بنجاح.`);
        } else {
          showToast('warning', res.error || `تم حذف «${targetName}» محلياً.`);
        }
      } else {
        // تصنيف افتراضي غير محفوظ كسجل مستقل: نعطّله ونزيل أي ميتاداتا مخصصة
        await dbService.saveCategoryAsync({
          name: deleteTarget.name,
          slug: deleteTarget.slug,
          module: deleteTarget.module,
          sort_order: deleteTarget.sort_order,
          is_active: false,
        });
        reloadCategories();
        setDeleteTarget(null);
        showToast('success', `تم إخفاء التصنيف المعياري «${targetName}».`);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const openEdit = (cat: UnifiedCategoryItem) => {
    setEditingCategory(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setGroup(cat.group);
    setColor(cat.color);
    setScopes([...cat.scopes]);
    setIsBreaking(cat.is_breaking);
    setBreakingKind(cat.breaking_kind === 'important' ? 'important' : 'urgent');
    setModule(cat.module);
    setParentId(cat.parent_id || '');
    setSortOrder(Number(cat.sort_order) || 1);
    setIsActive(cat.is_active !== false);
    setDescription(cat.description || '');
    setShowModal(true);
  };

  const openAdd = () => {
    setEditingCategory(null);
    setName('');
    setSlug('');
    setGroup(groupFilter !== 'all' ? groupFilter : 'news_field');
    setColor('blue');
    setScopes(
      scopeFilter !== 'all'
        ? [scopeFilter]
        : ['ticker', 'awareness', 'pages']
    );
    setIsBreaking(false);
    setBreakingKind('urgent');
    setModule('articles');
    setParentId('');
    setSortOrder(unifiedCategories.length + 1);
    setIsActive(true);
    setDescription('');
    setShowModal(true);
  };

  return (
    <div className="space-y-5 text-right" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-800 rounded-xl shrink-0">
              <Tags className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-xl font-black text-slate-900">
                التصنيفات الموحدة (المصدر المركزي الوحيد)
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                إدارة مركزية موحدة للألوان والنطاقات؛ أي تعديل هنا ينعكس فوراً في شريط الأخبار والإعلام والتوعية والصفحات والمشاريع.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {embeddedMode && onOpenFullCategoriesPage && (
            <button
              type="button"
              onClick={onOpenFullCategoriesPage}
              className="px-3 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer"
            >
              فتح الصفحة الكاملة
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة تصنيف موحد</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : feedback.type === 'warning'
                ? 'bg-amber-50 text-amber-900 border-amber-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Duplicate & Legacy Consolidation Banner */}
      {!embeddedMode && duplicateReport.length > 0 && canManage && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-black text-amber-900">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              <span>تم رصد {duplicateReport.length} تصنيفات قديمة أو مكررة في قاعدة البيانات</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              تُدمج تلقائياً في واجهات الاختيار (مثل: «دولية» مع «أخبار العالم»، و«تقارير» مع «تقارير ووثائق»). يمكنك تنظيف السجلات المكررة نهائياً بضغطة واحدة.
            </p>
          </div>
          <button
            type="button"
            disabled={isDeduplicating}
            onClick={handleDeduplicateNow}
            className="shrink-0 flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            {isDeduplicating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
            <span>توحيد وإزالة التكرار الآن</span>
          </button>
        </div>
      )}

      {/* Search & Group/Scope Filters */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="relative md:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم التصنيف أو المعرف..."
              className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as UnifiedCategoryGroup | 'all')}
              className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="all">كل المجموعات الثلاث ({unifiedCategories.length})</option>
              {UNIFIED_CATEGORY_GROUPS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as UnifiedCategoryScope | 'all')}
              className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="all">كل نطاقات الظهور</option>
              {UNIFIED_CATEGORY_SCOPES.map((sc) => (
                <option key={sc.key} value={sc.key}>
                  نطاق: {sc.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="all">كل الحالات</option>
              <option value="active">مفعّل فقط</option>
              <option value="inactive">معطّل فقط</option>
            </select>
          </div>
        </div>
      </div>

      {/* Grouped Unified Categories View */}
      {groupedCategories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="لا توجد تصنيفات مطابقة"
          description="أضف تصنيفاً موحداً جديداً ليظهر تلقائياً في شريط الأخبار وقوائم الإعلام والتوعية."
          actionText={canManage ? 'إضافة تصنيف موحد' : undefined}
          onAction={openAdd}
          className="bg-white py-12"
        />
      ) : (
        <div className="space-y-5">
          {groupedCategories.map((grp) => (
            <section
              key={grp.key}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
            >
              <div className={`px-4 py-3 bg-gradient-to-l ${grp.headerBgClass} border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2`}>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">{grp.label}</h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">{grp.description}</p>
                </div>
                <span className={`self-start sm:self-center px-2.5 py-1 rounded-lg border text-[10px] font-bold ${grp.accentClass}`}>
                  {grp.items.length} تصنيفات
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {grp.items.map((cat) => {
                  const palette = TICKER_CATEGORY_COLOR_PALETTE[cat.color] || TICKER_CATEGORY_COLOR_PALETTE.blue;
                  const parentName = cat.parent_id ? categoryNameMap.get(cat.parent_id) : undefined;
                  return (
                    <div
                      key={cat.id}
                      className={`p-3.5 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition ${
                        cat.is_active === false ? 'opacity-65 bg-slate-50/50' : ''
                      }`}
                    >
                      {/* Name, badge preview, description */}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${palette.swatch}`} />
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-xs font-black ${palette.adminBadge}`}>
                            {cat.is_breaking && <Zap className="w-3 h-3 fill-current" />}
                            <span>{cat.name}</span>
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded" dir="ltr">
                            {cat.slug}
                          </span>
                          {cat.is_breaking && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                              يفعّل الشريط العاجل العلوي
                            </span>
                          )}
                          {parentName && (
                            <span className="text-[10px] text-slate-500">فرعي تحت: {parentName}</span>
                          )}
                        </div>

                        {cat.description && (
                          <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-1">
                            {cat.description}
                          </p>
                        )}
                      </div>

                      {/* Scopes & Actions */}
                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 shrink-0">
                        <div className="flex flex-wrap items-center gap-1">
                          {UNIFIED_CATEGORY_SCOPES.map((sc) => {
                            const hasScope = cat.scopes.includes(sc.key);
                            if (!hasScope) return null;
                            return (
                              <span
                                key={sc.key}
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${sc.badgeClass}`}
                              >
                                {sc.shortLabel}
                              </span>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(cat)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              cat.is_active !== false
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            {cat.is_active !== false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            <span>{cat.is_active !== false ? 'مفعّل' : 'معطّل'}</span>
                          </button>

                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(cat)}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                title={`تعديل ${cat.name}`}
                                aria-label={`تعديل ${cat.name}`}
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(cat)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title={`حذف ${cat.name}`}
                                aria-label={`حذف ${cat.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Modal: Add/Edit Unified Category */}
      {showModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => !isSaving && setShowModal(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-700">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <h3 className="text-base font-black text-slate-900">
                  {editingCategory ? `تعديل التصنيف: ${editingCategory.name}` : 'إضافة تصنيف موحد جديد'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !isSaving && setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {/* الاسم والـ Slug */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم التصنيف *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (!editingCategory && (!slug || slug.startsWith('cat-'))) {
                        const latin = val
                          .trim()
                          .toLowerCase()
                          .replace(/[^a-z0-9\s-]/g, '')
                          .replace(/\s+/g, '-')
                          .replace(/-+/g, '-')
                          .replace(/^-|-$/g, '');
                        if (latin) setSlug(latin);
                      }
                    }}
                    placeholder="مثال: تقارير ميدانية، بيانات رسمية..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-blue-600 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المعرف (Slug)</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="يُنشأ تلقائياً"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-blue-600 font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              {/* المجموعة الموضوعية + الترتيب */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">المجموعة الموحدة *</label>
                  <select
                    value={group}
                    onChange={(e) => setGroup(e.target.value as UnifiedCategoryGroup)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-blue-600 font-bold bg-white"
                  >
                    {UNIFIED_CATEGORY_GROUPS.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ترتيب العرض</label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-blue-600 font-mono"
                  />
                </div>
              </div>

              {/* اختيار اللون مع معاينة الشارة */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">لون الشارة المعتمد في جميع الواجهات</span>
                  <span className={`px-2.5 py-0.5 rounded-lg border text-xs font-black ${(TICKER_CATEGORY_COLOR_PALETTE[color] || TICKER_CATEGORY_COLOR_PALETTE.blue).adminBadge}`}>
                    {name.trim() || 'معاينة الشارة'}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {(Object.keys(TICKER_CATEGORY_COLOR_PALETTE) as NewsTickerCategoryColor[]).map((cKey) => {
                    const p = TICKER_CATEGORY_COLOR_PALETTE[cKey];
                    const active = color === cKey;
                    return (
                      <button
                        key={cKey}
                        type="button"
                        onClick={() => setColor(cKey)}
                        title={p.label}
                        className={`w-7 h-7 rounded-xl ${p.swatch} transition cursor-pointer flex items-center justify-center ${
                          active ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* نطاقات الظهور (Multi-Scope) */}
              <div className="p-3 bg-blue-50/50 rounded-2xl border border-blue-200/80 space-y-2">
                <span className="text-xs font-bold text-slate-800 block">
                  نطاقات الظهور والتطبيق (أين يظهر هذا التصنيف؟)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {UNIFIED_CATEGORY_SCOPES.map((sc) => {
                    const checked = scopes.includes(sc.key);
                    return (
                      <label
                        key={sc.key}
                        className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                          checked
                            ? 'bg-white border-blue-400 text-blue-900 shadow-2xs'
                            : 'bg-white/60 border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleScope(sc.key)}
                          className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                        />
                        <span>{sc.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* خيار تفعيل شريط العاجل */}
              <div className="p-3 bg-rose-50/50 rounded-2xl border border-rose-200/80 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      تفعيل شريط الأخبار العاجلة العلوي تلقائياً
                    </span>
                    <span className="text-[11px] text-slate-500">
                      عند اختياره لأي خبر في الشريط يبث تلقائياً في شريط العاجل والهام أعلى المنصة
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isBreaking}
                    onChange={(e) => setIsBreaking(e.target.checked)}
                    className="w-4 h-4 rounded text-rose-600 cursor-pointer"
                  />
                </label>

                {isBreaking && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setBreakingKind('urgent')}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        breakingKind === 'urgent'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      نمط «عاجل» (أحمر)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBreakingKind('important')}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        breakingKind === 'important'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      نمط «هام» (عنبر)
                    </button>
                  </div>
                )}
              </div>

              {/* الوحدة الأساسية والأب والوصف */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الوحدة المرتبطة (SQL Module)</label>
                  <select
                    value={module}
                    onChange={(e) => setModule(e.target.value as Category['module'])}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-blue-600 font-bold bg-white"
                  >
                    {MODULE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التصنيف الأب (اختياري)</label>
                  <select
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-blue-600 bg-white"
                  >
                    <option value="">تصنيف رئيسي (بدون أب)</option>
                    {parentCandidates.map((pc) => (
                      <option key={pc.id} value={pc.id}>
                        {pc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">وصف التصنيف</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="وصف مختصر لاستخدام التصنيف في الفلاتر والقوائم..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-blue-600 resize-none"
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">تفعيل التصنيف في المنصة</span>
                  <span className="text-[11px] text-slate-500">
                    إظهار التصنيف في قوائم النشر والتصفية لجميع النطاقات المحددة
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
              </label>

              <div className="mt-6 flex flex-col-reverse sm:flex-row justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 rounded-xl hover:bg-blue-800 transition cursor-pointer disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingCategory ? 'حفظ التعديلات والمزامنة' : 'حفظ التصنيف الموحد'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-[#05276b]/65 backdrop-blur-xs"
          onClick={() => !isDeleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl text-right space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-black text-slate-900">تأكيد حذف التصنيف</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                هل أنت متأكد من حذف التصنيف <strong className="text-slate-800">«{deleteTarget.name}»</strong>؟ لن تُحذف المواد المرتبطة به ولكن سيتم إزالته من قوائم التصفية.
              </p>
            </div>

            <div className="flex gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>تأكيد الحذف</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
