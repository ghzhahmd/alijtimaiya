/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة المشاريع والبرامج - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  FolderKanban,
  CheckCircle2,
  Clock,
  Check,
  ExternalLink,
  FileText,
  AlertTriangle,
  X,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { CATEGORIES_UPDATED_EVENT, dbService } from '../../services/db';
import { Category } from '../../types/database';
import { Project, ProjectCategory, ProjectStatus } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { ImageUploadField } from '../../components/ImageUploadField';

export const ProjectsAdminView: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>(() => dbPhase2.getProjects());
  const [dynamicCategories, setDynamicCategories] = useState<Category[]>(() =>
    dbService.getCategoriesByModule('projects')
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('');
  const [beneficiaryGroup, setBeneficiaryGroup] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('developmental');
  const [location, setLocation] = useState('');
  const [duration, setDuration] = useState('');
  const [budget, setBudget] = useState(0);
  const [completionRate, setCompletionRate] = useState(0);
  const [status, setStatus] = useState<ProjectStatus>('ongoing');
  const [supportLink, setSupportLink] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isVisible, setIsVisible] = useState(true);
  const [showSocialShare, setShowSocialShare] = useState(true);
  const [showNewCatForm, setShowNewCatForm] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  const canManage = authService.hasPermission('projects:manage');

  const filteredProjects = projects.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    return true;
  });

  const categoryLabels: Record<string, string> = React.useMemo(() => {
    const labels: Record<string, string> = {
      educational: 'تعليمي',
      health: 'صحي',
      relief: 'إغاثي',
      developmental: 'تنموي',
      empowerment: 'تمكيني',
    };
    for (const c of dynamicCategories) {
      if (c.slug) labels[c.slug] = c.name;
    }
    return labels;
  }, [dynamicCategories]);

  const statusLabels: Record<ProjectStatus, { text: string; bg: string; textCol: string }> = {
    upcoming: { text: 'قادم', bg: 'bg-blue-50', textCol: 'text-blue-700' },
    ongoing: { text: 'جاري', bg: 'bg-amber-50', textCol: 'text-amber-700' },
    completed: { text: 'مكتمل', bg: 'bg-emerald-50', textCol: 'text-emerald-700' },
  };

  useEffect(() => {
    dbService
      .fetchProjectCategoriesAsync()
      .then((cats) => setDynamicCategories(cats))
      .catch(() => {});

    const handleUpdate = () => {
      setProjects(dbPhase2.getProjects());
      setDynamicCategories(dbService.getCategoriesByModule('projects'));
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
      window.addEventListener(CATEGORIES_UPDATED_EVENT, handleUpdate);
      window.addEventListener('focus', handleUpdate);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
        window.removeEventListener(CATEGORIES_UPDATED_EVENT, handleUpdate);
        window.removeEventListener('focus', handleUpdate);
      }
    };
  }, []);

  const handleCreateProjectCategory = async () => {
    const clean = newCatName.trim();
    if (!clean || savingCat) return;
    setSavingCat(true);
    try {
      const slugBase = clean
        .toLowerCase()
        .replace(/[^\u0621-\u064Aa-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-') || `cat-${Date.now()}`;
      const res = await dbService.saveCategoryAsync({
        name: clean,
        slug: slugBase,
        module: 'projects',
        is_active: true,
      });
      setDynamicCategories(dbService.getCategoriesByModule('projects'));
      setCategory(res.item.slug as ProjectCategory);
      setNewCatName('');
      setShowNewCatForm(false);
      setFeedback({
        text: res.syncedCloud
          ? `تمت إضافة التصنيف "${clean}" ومزامنته مع السحابة.`
          : `تمت إضافة التصنيف "${clean}" محلياً وبانتظار المزامنة.`,
        isError: false,
      });
      setTimeout(() => setFeedback(null), 3500);
    } finally {
      setSavingCat(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanImg = imageUrl.trim();
    dbPhase2.saveProject({
      id: editingProject?.id,
      title,
      description,
      goal,
      beneficiary_group: beneficiaryGroup,
      category,
      location,
      duration,
      budget,
      completion_rate: completionRate,
      status,
      support_link: supportLink,
      image_url: cleanImg || '',
      images: cleanImg ? [cleanImg] : [],
      is_visible: isVisible,
      show_social_share: showSocialShare,
    });

    setProjects(dbPhase2.getProjects());
    setShowModal(false);
    resetForm();
    setFeedback({
      text: editingProject ? `تم تعديل بيانات المشروع "${title}" بنجاح.` : `تمت إضافة المشروع الجديد "${title}" بنجاح.`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleToggleProjectVisibility = (p: Project) => {
    const nextState = dbPhase2.toggleProjectVisibility(p.id);
    setProjects(dbPhase2.getProjects());
    setFeedback({
      text: nextState
        ? `تم إظهار المشروع "${p.title}" في الصفحة الرئيسية.`
        : `تم إخفاء المشروع "${p.title}" من الصفحة الرئيسية.`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleToggleProjectSocialShare = async (p: Project) => {
    const current = p.show_social_share !== false;
    const nextState = !current;
    await dbPhase2.toggleProjectSocialShare(p.id, nextState);
    setProjects(dbPhase2.getProjects());
    setFeedback({
      text: nextState
        ? `تم تفعيل أزرار مشاركة التواصل للمشروع "${p.title}".`
        : `تم تعطيل أزرار مشاركة التواصل للمشروع "${p.title}".`,
      isError: false,
    });
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    setIsDeleting(true);
    try {
      const projTitle = projectToDelete.title;
      const projId = projectToDelete.id;
      const success = await dbPhase2.deleteProject(projId);
      if (success) {
        setProjects(dbPhase2.getProjects());
        setFeedback({
          text: `تم حذف المشروع "${projTitle}" بنجاح من قاعدة البيانات.`,
          isError: false,
        });
        setTimeout(() => setFeedback(null), 4000);
      } else {
        setFeedback({
          text: 'فشل حذف المشروع المحدد. يرجى إعادة المحاولة.',
          isError: true,
        });
        setTimeout(() => setFeedback(null), 4000);
      }
    } catch (err: any) {
      console.error('خطأ أثناء حذف المشروع:', err);
      setFeedback({
        text: err?.message || 'حدث خطأ أثناء الاتصال بقاعدة البيانات لحذف المشروع.',
        isError: true,
      });
      setTimeout(() => setFeedback(null), 4000);
    } finally {
      setIsDeleting(false);
      setProjectToDelete(null);
    }
  };

  const openEdit = (p: Project) => {
    setEditingProject(p);
    setTitle(p.title);
    setDescription(p.description);
    setGoal(p.goal);
    setBeneficiaryGroup(p.beneficiary_group);
    setCategory(p.category);
    setLocation(p.location);
    setDuration(p.duration);
    setBudget(p.budget);
    setCompletionRate(p.completion_rate);
    setStatus(p.status);
    setSupportLink(p.support_link || '');
    const resolvedCover =
      p.image_url && p.image_url !== '/logo-reform.svg'
        ? p.image_url
        : p.images?.find((img) => Boolean(img && img !== '/logo-reform.svg')) || '';
    setImageUrl(resolvedCover);
    setIsVisible(p.is_visible !== false);
    setShowSocialShare(p.show_social_share !== false);
    setShowModal(true);
  };

  const openAdd = () => {
    setEditingProject(null);
    resetForm();
    setShowModal(true);
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setGoal('');
    setBeneficiaryGroup('');
    setCategory('developmental');
    setLocation('الجمهورية اليمنية');
    setDuration('12 شهراً');
    setBudget(50000);
    setCompletionRate(0);
    setStatus('ongoing');
    setSupportLink('');
    setImageUrl('');
    setIsVisible(true);
    setShowSocialShare(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">المشاريع والبرامج التنموية</h2>
          <p className="text-xs text-slate-500 mt-1">
            إدارة وتتبع المشاريع الميدانية والمؤسسية ومؤشرات الإنجاز والميزانيات الفعلية.
          </p>
        </div>

        {canManage && (
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مشروع جديد</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-bold text-slate-400 ml-1">التصنيف:</span>
          {['all', 'educational', 'health', 'relief', 'developmental', 'empowerment', ...dynamicCategories.map((c) => c.slug).filter((s) => !['educational', 'health', 'relief', 'developmental', 'empowerment'].includes(s))].map((c) => (
            <button
              key={c}
              onClick={() => setCategoryFilter(c)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap ${
                categoryFilter === c
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {c === 'all' ? 'كافة التصنيفات' : categoryLabels[c] || c}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 ml-1">الحالة:</span>
          {['all', 'upcoming', 'ongoing', 'completed'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                statusFilter === st ? 'bg-[#0956e8] text-white' : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              {st === 'all' ? 'الكل' : statusLabels[st as ProjectStatus].text}
            </button>
          ))}
        </div>
      </div>

      {/* Projects List */}
      {filteredProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="لا توجد مشاريع مسجلة حاليًا"
          description="يمكن لإدارة المشاريع إضافة أول مشروع تنموي أو تعليمي أو صحي من خلال الزر أعلاه."
          actionText={canManage ? 'إضافة مشروع الآن' : undefined}
          onAction={openAdd}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((p) => {
            const st = statusLabels[p.status];
            const projCover =
              p.image_url && p.image_url !== '/logo-reform.svg'
                ? p.image_url
                : p.images?.find((img) => Boolean(img && img !== '/logo-reform.svg')) || null;
            return (
              <div
                key={p.id}
                className={`bg-white rounded-2xl border shadow-xs hover:shadow-md transition flex flex-col justify-between overflow-hidden ${
                  p.is_visible === false ? 'border-slate-300 opacity-85' : 'border-slate-200'
                }`}
              >
                <div>
                  {projCover && (
                    <div className="w-full h-40 bg-slate-100 overflow-hidden border-b border-slate-100">
                      <img
                        src={projCover}
                        alt={p.title}
                        className="w-full h-full object-cover object-center"
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLElement).parentElement!.style.display = 'none';
                        }}
                      />
                    </div>
                  )}

                  <div className="p-5 pb-0">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                        {categoryLabels[p.category]}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {p.is_visible === false && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            مخفي
                          </span>
                        )}
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${st.bg} ${st.textCol}`}>
                          {st.text}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 mb-1.5 line-clamp-1">{p.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mb-4 leading-relaxed">{p.description}</p>

                    {/* Progress Bar */}
                    <div className="mb-4">
                      <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                        <span>نسبة الإنجاز</span>
                        <span className="font-mono tabular-nums">{p.completion_rate}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all"
                          style={{ width: `${Math.min(p.completion_rate, 100)}%` }}
                        />
                      </div>
                    </div>

                    {/* Metadata */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 pt-3 border-t border-slate-100">
                      <div>
                        <span className="text-slate-400 block text-[10px]">الميزانية المعتمدة:</span>
                        <span className="font-bold text-slate-800 font-mono tabular-nums">{p.budget.toLocaleString('ar-SA')} ر.س</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">المستفيدون:</span>
                        <span className="font-bold text-slate-800">{p.beneficiary_group}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mx-5 mb-5 mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">{p.location}</span>
                  <div className="flex items-center gap-1.5">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleToggleProjectVisibility(p)}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          p.is_visible !== false
                            ? 'text-emerald-600 hover:bg-emerald-50 bg-emerald-50/50'
                            : 'text-slate-400 hover:bg-slate-100 bg-slate-50'
                        }`}
                        title={p.is_visible !== false ? 'إخفاء المشروع من الواجهة' : 'إظهار المشروع للجمهور'}
                      >
                        {p.is_visible !== false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleToggleProjectSocialShare(p)}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          p.show_social_share !== false
                            ? 'text-blue-600 hover:bg-blue-50 bg-blue-50/50'
                            : 'text-slate-400 hover:bg-slate-100 bg-slate-50'
                        }`}
                        title={
                          p.show_social_share !== false
                            ? 'مشاركة التواصل مفعلة بالبطاقة (انقر للتعطيل)'
                            : 'مشاركة التواصل معطلة بالبطاقة (انقر للتفعيل)'
                        }
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                    )}
                    {canManage && (
                      <button
                        onClick={() => openEdit(p)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                        title="تعديل"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setProjectToDelete(p)}
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title="حذف المشروع"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Add/Edit Project */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3">
              {editingProject ? 'تعديل بيانات المشروع' : 'إضافة مشروع تنموي جديد'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">عنوان المشروع *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: مبادرة الإسكان التنموي المستدام"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">التصنيف *</label>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setShowNewCatForm((v) => !v)}
                        className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        {showNewCatForm ? 'إغلاق' : '+ تصنيف جديد'}
                      </button>
                    )}
                  </div>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="developmental">{categoryLabels.developmental || 'تنموي'}</option>
                    <option value="educational">{categoryLabels.educational || 'تعليمي'}</option>
                    <option value="health">{categoryLabels.health || 'صحي'}</option>
                    <option value="relief">{categoryLabels.relief || 'إغاثي'}</option>
                    <option value="empowerment">{categoryLabels.empowerment || 'تمكيني'}</option>
                    {dynamicCategories
                      .filter((c) => !['developmental', 'educational', 'health', 'relief', 'empowerment'].includes(c.slug))
                      .map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                  {showNewCatForm && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="اسم التصنيف الجديد..."
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                      />
                      <button
                        type="button"
                        disabled={savingCat || !newCatName.trim()}
                        onClick={handleCreateProjectCategory}
                        className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {savingCat ? '...' : 'إضافة'}
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">حالة المشروع *</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="upcoming">قادم</option>
                    <option value="ongoing">جاري</option>
                    <option value="completed">مكتمل</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">الوصف العام</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الهدف الاستراتيجي</label>
                  <input
                    type="text"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الفئة المستفيدة</label>
                  <input
                    type="text"
                    value={beneficiaryGroup}
                    onChange={(e) => setBeneficiaryGroup(e.target.value)}
                    placeholder="مثال: الأسر الأشد حاجة والشباب"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الموقع الجغرافي</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المدة الزمنية</label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الميزانية (ر.س)</label>
                  <input
                    type="number"
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نسبة الإنجاز (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={completionRate}
                    onChange={(e) => setCompletionRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <ImageUploadField
                    label="صورة غلاف المشروع / البرنامج التنموي (رفع من الهاتف أو الجهاز)"
                    value={imageUrl}
                    onChange={setImageUrl}
                    helperText="تُعرض الصورة بملء عرض بطاقة المشروع في الواجهة الرئيسية بألوانها الطبيعية."
                  />
                </div>
              </div>

              {/* مفتاح إظهار/إخفاء المشروع للجمهور */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">إظهار المشروع للجمهور في الصفحة الرئيسية</p>
                    <p className="text-[11px] text-slate-500">
                      تحكم فوري في عرض أو إخفاء بطاقة المشروع في قسم المشاريع والمبادرات.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isVisible}
                    onChange={(e) => setIsVisible(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* مفتاح تفعيل/تعطيل أزرار التواصل الاجتماعي */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">إظهار أزرار المشاركة الاجتماعية في بطاقة المشروع</p>
                    <p className="text-[11px] text-slate-500">
                      عرض أيقونات المشاركة (تويتر / X، فيسبوك، واتساب، تلجرام) المباشرة للجمهور بدون أسماء.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSocialShare}
                    onChange={(e) => setShowSocialShare(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition"
                >
                  حفظ المشروع
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة تأكيد حذف المشروع (Confirmation Modal) */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-rose-100 overflow-hidden text-right">
            {/* رأس النافذة */}
            <div className="p-5 bg-gradient-to-l from-rose-50 to-white border-b border-rose-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">تأكيد حذف المشروع التنموي</h3>
                  <p className="text-[11px] text-slate-500 font-medium">إجراء دائم لا يمكن التراجع عنه</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeleting && setProjectToDelete(null)}
                disabled={isDeleting}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* محتوى وتفاصيل المشروع */}
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                هل أنت متأكد من تأكيد حذف هذا المشروع التنموي{' '}
                <span className="font-bold text-rose-700 px-1.5 py-0.5 bg-rose-50 rounded border border-rose-200">
                  "{projectToDelete.title}"
                </span>{' '}
                نهائياً من قاعدة البيانات؟
              </p>

              {/* بطاقة ملخص المشروع */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>التصنيف:</span>
                  <span className="font-bold text-slate-900">
                    {categoryLabels[projectToDelete.category] || projectToDelete.category}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>الموقع:</span>
                  <span className="font-bold text-slate-800">{projectToDelete.location || 'غير محدد'}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>الميزانية المعتمدة:</span>
                  <span className="font-bold text-emerald-700 font-mono">
                    {Number(projectToDelete.budget).toLocaleString('ar-SA')} ر.س
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>المستفيدون:</span>
                  <span className="font-bold text-slate-800">{projectToDelete.beneficiary_group}</span>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  تنبيه: سيتم مسح هذا السجل بالكامل من قاعدة بيانات السيرفر وSupabase، وإزالته فوراً من قائمة المشاريع المعروضة.
                </span>
              </div>
            </div>

            {/* أزرار الإجراء */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                إلغاء الأمر
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري الحذف والتحديث...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>نعم، تأكيد الحذف نهائياً</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* إشعار النجاح / الخطأ (Toast Notification) */}
      {feedback && (
        <div
          className={`fixed bottom-6 left-6 z-50 max-w-md p-4 rounded-2xl shadow-xl flex items-center gap-3 transition-all animate-fadeIn ${
            feedback.isError
              ? 'bg-rose-50 text-rose-900 border border-rose-200'
              : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
          }`}
        >
          {feedback.isError ? (
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          )}
          <p className="text-xs font-bold leading-relaxed">{feedback.text}</p>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="mr-auto p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
