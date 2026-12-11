/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة المشاريع والبرامج - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Eye,
  FolderKanban,
  CheckCircle2,
  Clock,
  Check,
  ExternalLink,
  FileText,
  BarChart2,
  Link as LinkIcon,
  Archive,
  Image as ImageIcon,
  Flame,
  X,
  Layers,
  MapPin,
  Calendar,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { Project, ProjectCategory, ProjectStatus, Campaign } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

export const ProjectsAdminView: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>(dbPhase2.getProjects());
  const [campaigns] = useState<Campaign[]>(dbPhase2.getCampaigns());
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [showModal, setShowModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('');
  const [beneficiaryGroup, setBeneficiaryGroup] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('developmental');
  const [location, setLocation] = useState('الجمهورية اليمنية');
  const [duration, setDuration] = useState('12 شهراً');
  const [budget, setBudget] = useState(50000);
  const [completionRate, setCompletionRate] = useState(0);
  const [status, setStatus] = useState<ProjectStatus>('ongoing');
  const [supportLink, setSupportLink] = useState('');
  const [linkedCampaignId, setLinkedCampaignId] = useState('');
  const [impactSummary, setImpactSummary] = useState('');
  const [imageUrl, setImageUrl] = useState('/logo-reform.svg');

  // Metrics (Indicators) state in form
  const [metrics, setMetrics] = useState<{ label: string; value: string; unit?: string }[]>([]);
  const [newMetricLabel, setNewMetricLabel] = useState('');
  const [newMetricValue, setNewMetricValue] = useState('');
  const [newMetricUnit, setNewMetricUnit] = useState('');

  // Documents state in form
  const [documents, setDocuments] = useState<{ title: string; url: string; type: string }[]>([]);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocUrl, setNewDocUrl] = useState('');

  const canManage = authService.hasPermission('projects:manage');

  const categoryLabels: Record<ProjectCategory, string> = {
    educational: 'تعليمي',
    health: 'صحي',
    relief: 'إغاثي',
    developmental: 'تنموي',
    empowerment: 'تمكيني',
  };

  const statusLabels: Record<ProjectStatus, { text: string; bg: string; textCol: string }> = {
    upcoming: { text: 'قادم', bg: 'bg-blue-50', textCol: 'text-blue-700' },
    ongoing: { text: 'جاري', bg: 'bg-amber-50', textCol: 'text-amber-700' },
    completed: { text: 'مكتمل', bg: 'bg-emerald-50', textCol: 'text-emerald-700' },
  };

  const filteredProjects = projects.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = p.title.toLowerCase().includes(q);
      const matchDesc = p.description?.toLowerCase().includes(q);
      const matchLoc = p.location?.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc && !matchLoc) return false;
    }
    return true;
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    dbPhase2.saveProject({
      id: editingProject?.id,
      title,
      description,
      goal,
      beneficiary_group: beneficiaryGroup,
      category,
      location,
      duration,
      budget: Number(budget),
      completion_rate: Number(completionRate),
      status,
      support_link: supportLink || undefined,
      linked_campaign_id: linkedCampaignId || undefined,
      impact_summary: impactSummary || undefined,
      images: imageUrl ? [imageUrl] : ['/logo-reform.svg'],
      metrics,
      documents,
    });

    setProjects(dbPhase2.getProjects());
    setShowModal(false);
    resetForm();
  };

  const handleDelete = (id: string, projTitle: string) => {
    if (!window.confirm(`هل أنت متأكد من حذف المشروع "${projTitle}"؟`)) return;
    dbPhase2.deleteProject(id);
    setProjects(dbPhase2.getProjects());
    if (selectedProject?.id === id) setSelectedProject(null);
  };

  const handleToggleArchive = (project: Project) => {
    const newStatus: ProjectStatus = project.status === 'completed' ? 'ongoing' : 'completed';
    dbPhase2.saveProject({
      ...project,
      status: newStatus,
    });
    setProjects(dbPhase2.getProjects());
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
    setLinkedCampaignId(p.linked_campaign_id || '');
    setImpactSummary(p.impact_summary || '');
    setImageUrl(p.images?.[0] || '/logo-reform.svg');
    setMetrics(p.metrics || []);
    setDocuments(p.documents || []);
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
    setBeneficiaryGroup('الأسر الأشد حاجة والشباب');
    setCategory('developmental');
    setLocation('الجمهورية اليمنية');
    setDuration('12 شهراً');
    setBudget(50000);
    setCompletionRate(0);
    setStatus('ongoing');
    setSupportLink('');
    setLinkedCampaignId('');
    setImpactSummary('');
    setImageUrl('/logo-reform.svg');
    setMetrics([]);
    setDocuments([]);
    setNewMetricLabel('');
    setNewMetricValue('');
    setNewMetricUnit('');
    setNewDocTitle('');
    setNewDocUrl('');
  };

  const addMetricItem = () => {
    if (!newMetricLabel.trim() || !newMetricValue.trim()) return;
    setMetrics([...metrics, { label: newMetricLabel.trim(), value: newMetricValue.trim(), unit: newMetricUnit.trim() || undefined }]);
    setNewMetricLabel('');
    setNewMetricValue('');
    setNewMetricUnit('');
  };

  const removeMetricItem = (idx: number) => {
    setMetrics(metrics.filter((_, i) => i !== idx));
  };

  const addDocumentItem = () => {
    if (!newDocTitle.trim()) return;
    setDocuments([...documents, { title: newDocTitle.trim(), url: newDocUrl.trim() || '#', type: 'pdf' }]);
    setNewDocTitle('');
    setNewDocUrl('');
  };

  const removeDocumentItem = (idx: number) => {
    setDocuments(documents.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">المشاريع والبرامج التنموية</h2>
          <p className="text-xs text-slate-500 mt-1">
            إدارة وتتبع المشاريع الميدانية والمؤسسية ومؤشرات الإنجاز والميزانيات الفعلية وحملات الدعم المرتبطة.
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

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <span className="text-[11px] font-bold text-slate-400 ml-1">التصنيف:</span>
          {['all', 'educational', 'health', 'relief', 'developmental', 'empowerment'].map((c) => (
            <button
              key={c}
              onClick={() => setCategoryFilter(c)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap ${
                categoryFilter === c ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {c === 'all' ? 'كافة التصنيفات' : categoryLabels[c as ProjectCategory]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث في عنوان المشروع أو موقعه..."
            className="w-full md:w-56 px-3 py-1.5 text-xs rounded-xl border border-slate-300 font-medium"
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 font-bold bg-white text-slate-700"
          >
            <option value="all">كافة الحالات</option>
            <option value="upcoming">قادم</option>
            <option value="ongoing">جاري</option>
            <option value="completed">مكتمل</option>
          </select>
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="لا توجد مشاريع مسجلة حاليًا"
          description="يمكن لإدارة المنصة إنشاء ومتابعة المشاريع وإسناد المؤشرات والميزانيات المعتمدة."
          actionText={canManage ? 'إضافة مشروع جديد' : undefined}
          onAction={openAdd}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((p) => {
            const st = statusLabels[p.status];
            const linkedCamp = campaigns.find((c) => c.id === p.linked_campaign_id);
            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                      {categoryLabels[p.category]}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${st.bg} ${st.textCol}`}>
                      {st.text}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 mb-1.5 line-clamp-1">{p.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2 mb-4 leading-relaxed">{p.description}</p>

                  {/* Completion Bar */}
                  <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span className="text-slate-700">نسبة الإنجاز الميداني</span>
                      <span className="font-mono text-blue-700">{p.completion_rate}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all"
                        style={{ width: `${Math.min(p.completion_rate, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400 mt-2 font-medium">
                      <span>الميزانية: {p.budget.toLocaleString('ar-SA')} ر.س</span>
                      <span>الموقع: {p.location}</span>
                    </div>
                  </div>

                  {/* Linked Campaign Badge if any */}
                  {linkedCamp && (
                    <div className="mb-3 flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-lg text-[10px] text-amber-800 font-bold">
                      <Flame className="w-3 h-3 text-amber-600 shrink-0" />
                      <span className="truncate">حملة مرتبطة: {linkedCamp.title}</span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setSelectedProject(p)}
                      className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition"
                      title="عرض التفاصيل والمؤشرات"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>التفاصيل</span>
                    </button>

                    {p.support_link && (
                      <a
                        href={p.support_link}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg"
                        title="رابط الدعم المباشر"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {canManage && (
                      <>
                        <button
                          onClick={() => handleToggleArchive(p)}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                          title={p.status === 'completed' ? 'إعادة إلى جاري' : 'تعيين كمكتمل'}
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(p)}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                          title="تعديل المشروع"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(p.id, p.title)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          title="حذف المشروع"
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
      )}

      {/* Modal: Project Details (معاينة شاملة وتفاصيل المشروع) */}
      {selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <div>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                  {categoryLabels[selectedProject.category]}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{selectedProject.title}</h3>
              </div>
              <button
                onClick={() => setSelectedProject(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Status and Numbers Banner */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px]">الحالة:</span>
                  <strong className="text-blue-700">{statusLabels[selectedProject.status].text}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">نسبة الإنجاز:</span>
                  <strong className="font-mono text-emerald-700">{selectedProject.completion_rate}%</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">الميزانية:</span>
                  <strong className="font-mono">{selectedProject.budget.toLocaleString('ar-SA')} ر.س</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">المدة:</span>
                  <strong>{selectedProject.duration}</strong>
                </div>
              </div>

              {/* Description & Goal */}
              <div className="bg-white p-3 rounded-xl border border-slate-100 space-y-2">
                <div>
                  <span className="font-bold text-slate-800 block mb-0.5">الوصف العام:</span>
                  <p className="text-slate-600 leading-relaxed">{selectedProject.description || 'لا يوجد وصف مدون'}</p>
                </div>
                <div>
                  <span className="font-bold text-slate-800 block mb-0.5">الهدف الاستراتيجي:</span>
                  <p className="text-slate-600 leading-relaxed">{selectedProject.goal || 'تحقيق أثر تنموي مستدام'}</p>
                </div>
                <div>
                  <span className="font-bold text-slate-800 block mb-0.5">الفئة المستفيدة والموقع:</span>
                  <p className="text-slate-600">{selectedProject.beneficiary_group} — {selectedProject.location}</p>
                </div>
              </div>

              {/* Impact Summary */}
              {selectedProject.impact_summary && (
                <div className="p-3 bg-emerald-50/70 border border-emerald-100 rounded-xl">
                  <span className="font-bold text-emerald-900 block mb-1">الأثر التنموي المتحقق:</span>
                  <p className="text-emerald-800 leading-relaxed">{selectedProject.impact_summary}</p>
                </div>
              )}

              {/* Indicators / Metrics */}
              {selectedProject.metrics && selectedProject.metrics.length > 0 && (
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                  <span className="font-bold text-slate-800 block mb-2">مؤشرات الأداء والإنجاز:</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {selectedProject.metrics.map((m, idx) => (
                      <div key={idx} className="bg-white p-2.5 rounded-lg border border-slate-200">
                        <span className="text-[10px] text-slate-500 block">{m.label}</span>
                        <strong className="text-xs font-mono text-slate-900">
                          {m.value} {m.unit || ''}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Documents & Reports */}
              {selectedProject.documents && selectedProject.documents.length > 0 && (
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                  <span className="font-bold text-slate-800 block mb-2">الوثائق والتقارير المرفقة:</span>
                  <div className="space-y-1.5">
                    {selectedProject.documents.map((d, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200">
                        <span className="font-bold text-slate-700">{d.title}</span>
                        <a
                          href={d.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          <span>عرض الوثيقة</span>
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 pt-3 border-t flex justify-end">
              <button
                onClick={() => setSelectedProject(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add/Edit Project */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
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
                  <label className="block text-xs font-bold text-slate-700 mb-1">التصنيف *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="developmental">تنموي</option>
                    <option value="educational">تعليمي</option>
                    <option value="health">صحي</option>
                    <option value="relief">إغاثي</option>
                    <option value="empowerment">تمكيني</option>
                  </select>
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

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ربط بحملة تمويلية (إن وُجدت)</label>
                  <select
                    value={linkedCampaignId}
                    onChange={(e) => setLinkedCampaignId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">بدون ربط بحملة</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رابط التبرع أو الدعم الخارجي</label>
                  <input
                    type="text"
                    value={supportLink}
                    onChange={(e) => setSupportLink(e.target.value)}
                    placeholder="https://... أو مسار داخلي"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left"
                    dir="ltr"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">بيان الأثر التنموي</label>
                  <textarea
                    rows={2}
                    value={impactSummary}
                    onChange={(e) => setImpactSummary(e.target.value)}
                    placeholder="الأثر الفعلي المحقق على المستفيدين..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                  />
                </div>

                {/* Metrics / Indicators Section */}
                <div className="sm:col-span-2 bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">مؤشرات الأثر والإنجاز الفعلية:</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="اسم المؤشر (مثال: أسر مستفيدة)"
                      value={newMetricLabel}
                      onChange={(e) => setNewMetricLabel(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                    />
                    <input
                      type="text"
                      placeholder="القيمة"
                      value={newMetricValue}
                      onChange={(e) => setNewMetricValue(e.target.value)}
                      className="w-24 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 font-mono"
                    />
                    <input
                      type="text"
                      placeholder="الوحدة"
                      value={newMetricUnit}
                      onChange={(e) => setNewMetricUnit(e.target.value)}
                      className="w-20 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={addMetricItem}
                      className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-100 hover:bg-blue-200 rounded-lg"
                    >
                      إضافة
                    </button>
                  </div>

                  {metrics.length > 0 && (
                    <div className="space-y-1 mt-2">
                      {metrics.map((m, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs">
                          <span>{m.label}: <strong className="font-mono">{m.value} {m.unit || ''}</strong></span>
                          <button
                            type="button"
                            onClick={() => removeMetricItem(idx)}
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Documents Section */}
                <div className="sm:col-span-2 bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2">
                  <span className="text-xs font-bold text-slate-800 block">إضافة وثيقة أو تقرير للمشروع:</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="عنوان الوثيقة (مثال: تقرير الإنجاز المالي)"
                      value={newDocTitle}
                      onChange={(e) => setNewDocTitle(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                    />
                    <input
                      type="text"
                      placeholder="رابط الوثيقة"
                      value={newDocUrl}
                      onChange={(e) => setNewDocUrl(e.target.value)}
                      className="w-44 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 font-mono text-left"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={addDocumentItem}
                      className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-100 hover:bg-blue-200 rounded-lg"
                    >
                      إضافة
                    </button>
                  </div>

                  {documents.length > 0 && (
                    <div className="space-y-1 mt-2">
                      {documents.map((d, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs">
                          <span>{d.title}</span>
                          <button
                            type="button"
                            onClick={() => removeDocumentItem(idx)}
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition shadow-xs"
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
    </div>
  );
};
