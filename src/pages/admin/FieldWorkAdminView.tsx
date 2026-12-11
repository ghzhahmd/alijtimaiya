/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة العمل الميداني والزيارات - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Compass,
  CheckCircle2,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  AlertTriangle,
  X,
  RefreshCw,
  FileText,
  ClipboardList,
  MapPin,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { FieldTask } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

export const FieldWorkAdminView: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'tasks' | 'forms'>('tasks');
  const [tasks, setTasks] = useState<FieldTask[]>(() => dbPhase2.getFieldTasks());
  const [fieldForms, setFieldForms] = useState<any[]>(() => dbPhase2.getFieldForms());
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'in_progress' | 'completed' | 'deferred' | 'hidden'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState<FieldTask | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<FieldTask | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  // Sub-tables: Field Visits, Submissions, and Forms
  const [detailsTask, setDetailsTask] = useState<FieldTask | null>(null);
  const [taskVisits, setTaskVisits] = useState<any[]>([]);
  const [taskSubmissions, setTaskSubmissions] = useState<any[]>([]);
  const [visitVisitorsCount, setVisitVisitorsCount] = useState(1);
  const [visitFindings, setVisitFindings] = useState('');
  const [visitRecommendations, setVisitRecommendations] = useState('');
  const [subFormId, setSubFormId] = useState('');
  const [subNotes, setSubNotes] = useState('');
  const [newFormTitle, setNewFormTitle] = useState('');
  const [newFormFieldsText, setNewFormFieldsText] = useState('حالة الأسرة، عدد الأفراد، التوصية الميدانية');

  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [assignedTo, setAssignedTo] = useState('فريق المسح الميداني الأول');
  const [location, setLocation] = useState('حي الميدان');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().split('T')[0]);
  const [status, setStatus] = useState<FieldTask['status']>('pending');
  const [visitNotes, setVisitNotes] = useState('');
  const [isVisible, setIsVisible] = useState(true);

  const canManage = authService.hasRole('super_admin') || authService.hasRole('field_officer') || authService.hasRole('division_director');

  useEffect(() => {
    dbPhase2.syncAllFromSupabase().catch(() => {});
    const handleUpdate = () => {
      setTasks(dbPhase2.getFieldTasks());
      setFieldForms(dbPhase2.getFieldForms());
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
      window.addEventListener('focus', handleUpdate);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
        window.removeEventListener('focus', handleUpdate);
      }
    };
  }, []);

  const openTaskDetailsModal = (task: FieldTask) => {
    setDetailsTask(task);
    setTaskVisits(dbPhase2.getFieldVisits(task.id));
    setTaskSubmissions(dbPhase2.getFieldSubmissions(task.id));
    setVisitVisitorsCount(1);
    setVisitFindings('');
    setVisitRecommendations('');
    setSubFormId(fieldForms[0]?.id || '');
    setSubNotes('');
  };

  const handleAddFieldVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailsTask) return;
    const res = await dbPhase2.saveFieldVisitAsync({
      task_id: detailsTask.id,
      visitors_count: visitVisitorsCount,
      findings: visitFindings,
      recommendations: visitRecommendations,
    });
    setTaskVisits(dbPhase2.getFieldVisits(detailsTask.id));
    setVisitFindings('');
    setVisitRecommendations('');
    showToast(res.syncedToCloud ? 'تم توثيق الزيارة الميدانية ومزامنتها سحابياً.' : 'تم حفظ الزيارة الميدانية محلياً بانتظار المزامنة.');
  };

  const handleAddFieldSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailsTask || !subNotes.trim()) return;
    const res = await dbPhase2.saveFieldSubmissionAsync({
      task_id: detailsTask.id,
      form_id: subFormId || null,
      data: { notes: subNotes.trim(), recorded_at: new Date().toISOString() },
    });
    setTaskSubmissions(dbPhase2.getFieldSubmissions(detailsTask.id));
    setSubNotes('');
    showToast(res.syncedToCloud ? 'تم حفظ استجابة النموذج الميداني سحابياً.' : 'تم حفظ استجابة النموذج محلياً بانتظار المزامنة.');
  };

  const handleCreateFieldForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFormTitle.trim()) return;
    const fields = newFormFieldsText
      .split('،')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await dbPhase2.saveFieldFormAsync({
      form_title: newFormTitle.trim(),
      form_schema: { fields: fields.map((label, idx) => ({ key: `f_${idx + 1}`, label })) },
      is_active: true,
    });
    setFieldForms(dbPhase2.getFieldForms());
    setNewFormTitle('');
    showToast(res.syncedToCloud ? 'تم إنشاء النموذج الميداني ومزامنته سحابياً.' : 'تم إنشاء النموذج الميداني محلياً.');
  };

  const handleDeleteFieldForm = async (id: string) => {
    await dbPhase2.deleteFieldFormAsync(id);
    setFieldForms(dbPhase2.getFieldForms());
    showToast('تم حذف النموذج الميداني.');
  };

  const showToast = (text: string, isError = false) => {
    setFeedback({ text, isError });
    setTimeout(() => setFeedback(null), 3500);
  };

  const resetForm = () => {
    setEditingTask(null);
    setTitle('');
    setDesc('');
    setAssignedTo('فريق المسح الميداني الأول');
    setLocation('حي الميدان');
    setScheduledDate(new Date().toISOString().split('T')[0]);
    setStatus('pending');
    setVisitNotes('');
    setIsVisible(true);
  };

  const openAdd = () => {
    resetForm();
    setShowModal(true);
  };

  const openEdit = (t: FieldTask) => {
    setEditingTask(t);
    setTitle(t.title || '');
    setDesc(t.description || '');
    setAssignedTo(t.assigned_to || 'فريق المسح الميداني الأول');
    setLocation(t.location || '');
    setScheduledDate((t.scheduled_date || new Date().toISOString().split('T')[0]).slice(0, 10));
    setStatus(t.status || 'pending');
    setVisitNotes(t.visit_notes || '');
    setIsVisible(t.is_visible !== false);
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = Boolean(editingTask);
    dbPhase2.saveFieldTask({
      id: editingTask?.id,
      task_code: editingTask?.task_code,
      title,
      description: desc,
      assigned_to: assignedTo,
      location,
      scheduled_date: scheduledDate,
      status,
      visit_notes: visitNotes,
      is_visible: isVisible,
    });

    setTasks(dbPhase2.getFieldTasks());
    setShowModal(false);
    const savedTitle = title;
    resetForm();
    showToast(
      isEdit
        ? `تم تعديل بيانات المهمة الميدانية "${savedTitle}" ومزامنتها بنجاح.`
        : `تم إسناد المهمة الميدانية "${savedTitle}" وحفظها بنجاح.`
    );
  };

  const handleToggleTaskStatus = (t: FieldTask) => {
    const nextStatus: FieldTask['status'] = t.status === 'completed' ? 'pending' : 'completed';
    dbPhase2.saveFieldTask({ ...t, status: nextStatus });
    setTasks(dbPhase2.getFieldTasks());
    showToast(
      nextStatus === 'completed'
        ? `تم اعتماد إنجاز وتوثيق المهمة "${t.title}".`
        : `تمت إعادة المهمة "${t.title}" إلى قيد التنفيذ الميداني.`
    );
  };

  const handleToggleVisibility = (t: FieldTask) => {
    const nextState = dbPhase2.toggleFieldTaskVisibility(t.id);
    setTasks(dbPhase2.getFieldTasks());
    showToast(
      nextState
        ? `تم إظهار المهمة الميدانية "${t.title}".`
        : `تم إخفاء المهمة الميدانية "${t.title}".`
    );
  };

  const handleConfirmDelete = async () => {
    if (!taskToDelete) return;
    setIsDeleting(true);
    try {
      const taskTitle = taskToDelete.title;
      const ok = await dbPhase2.deleteFieldTask(taskToDelete.id);
      if (ok) {
        setTasks(dbPhase2.getFieldTasks());
        showToast(`تم حذف المهمة الميدانية "${taskTitle}" نهائياً بنجاح.`);
      } else {
        showToast('تعذر حذف المهمة الميدانية المحددة.', true);
      }
    } catch (err: any) {
      showToast(err?.message || 'حدث خطأ أثناء حذف المهمة الميدانية.', true);
    } finally {
      setIsDeleting(false);
      setTaskToDelete(null);
    }
  };

  const statusMeta: Record<FieldTask['status'], { label: string; cls: string }> = {
    pending: { label: 'قيد التنفيذ الميداني', cls: 'bg-amber-50 text-amber-800' },
    in_progress: { label: 'جاري التنفيذ حالياً', cls: 'bg-blue-50 text-blue-800' },
    completed: { label: 'منجزة وموثقة', cls: 'bg-emerald-50 text-emerald-800' },
    deferred: { label: 'مؤجلة / ملغاة', cls: 'bg-slate-100 text-slate-600' },
  };

  const filteredTasks = tasks.filter((t) => {
    if (filterMode === 'all') return true;
    if (filterMode === 'hidden') return t.is_visible === false;
    return t.status === filterMode;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة العمل الميداني والزيارات التفقدية</h2>
          <p className="text-xs text-slate-500 mt-1">
            جدولة مهام الفرق الميدانية، تعبئة نماذج التوثيق، وتجهيز السجلات للمزامنة السحابية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveSection('tasks')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                activeSection === 'tasks' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              المهام الميدانية ({tasks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('forms')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                activeSection === 'forms' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              النماذج الميدانية ({fieldForms.length})
            </button>
          </div>

          {canManage && activeSection === 'tasks' && (
            <button
              type="button"
              onClick={openAdd}
              className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إسناد مهمة ميدانية</span>
            </button>
          )}
        </div>
      </div>

      {activeSection === 'forms' ? (
        <div className="space-y-4">
          {canManage && (
            <form onSubmit={handleCreateFieldForm} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">إنشاء نموذج مسح أو تقييم ميداني جديد (field_forms)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={newFormTitle}
                  onChange={(e) => setNewFormTitle(e.target.value)}
                  placeholder="عنوان النموذج (مثال: استمارة مسح الأسر الأشد حاجة)"
                  className="px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
                <input
                  type="text"
                  value={newFormFieldsText}
                  onChange={(e) => setNewFormFieldsText(e.target.value)}
                  placeholder="حقول النموذج مفصولة بفاصلة عربية (،)"
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl cursor-pointer"
                >
                  حفظ النموذج الميداني
                </button>
              </div>
            </form>
          )}

          {fieldForms.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="لا توجد نماذج ميدانية معرفة بعد"
              description="أنشئ نماذج التقييم الميداني لربط استجابات الفرق الميدانية بالمهام والزيارات."
              className="bg-white py-14"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {fieldForms.map((f) => (
                <div key={f.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="w-4 h-4 text-blue-700" />
                      <h4 className="font-bold text-slate-900">{f.form_title}</h4>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      الحقول:{' '}
                      {Array.isArray(f.form_schema?.fields)
                        ? f.form_schema.fields.map((fld: any) => fld.label || fld.key).join(' • ')
                        : 'نموذج عام'}
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleDeleteFieldForm(f.id)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      title="حذف النموذج"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Filter Tabs */}
      {tasks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-3.5 rounded-2xl border border-slate-200 overflow-x-auto">
          <span className="text-[11px] font-bold text-slate-400 ml-1">تصفية المهام:</span>
          {[
            { id: 'all', label: `الكل (${tasks.length})` },
            { id: 'pending', label: 'قيد التنفيذ' },
            { id: 'in_progress', label: 'جاري التنفيذ' },
            { id: 'completed', label: 'منجزة وموثقة' },
            { id: 'deferred', label: 'مؤجلة / ملغاة' },
            { id: 'hidden', label: `مخفية (${tasks.filter((t) => t.is_visible === false).length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id as typeof filterMode)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Tasks List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={Compass}
          title={tasks.length === 0 ? 'لا توجد مهام ميدانية مجدولة حاليًا' : 'لا توجد مهام مطابقة للتصفية الحالية'}
          description="يمكن إسناد الزيارات والمهام للباحثين والموظفين الميدانيين لتوثيق الحالات وإجراء المسوحات."
          actionText={canManage && tasks.length === 0 ? 'إسناد أول مهمة' : undefined}
          onAction={openAdd}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTasks.map((t) => {
            const st = statusMeta[t.status] || statusMeta.pending;
            const visible = t.is_visible !== false;
            return (
              <div
                key={t.id}
                className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col justify-between transition ${
                  visible ? 'border-slate-200' : 'border-slate-300 opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md" dir="ltr">
                      {t.task_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {!visible && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                          مخفية
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 mb-1">{t.title}</h3>
                  {t.description && <p className="text-xs text-slate-500 mb-3 leading-relaxed">{t.description}</p>}

                  <div className="space-y-1 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <p><strong>الفريق المسند إليه:</strong> {t.assigned_to}</p>
                    <p><strong>الموقع الميداني:</strong> {t.location}</p>
                    <p><strong>تاريخ الزيارة:</strong> <span className="font-mono">{t.scheduled_date}</span></p>
                    {t.visit_notes && (
                      <p className="pt-1 border-t border-slate-200/70 text-[11px] text-slate-500">
                        <strong>ملاحظات التوثيق:</strong> {t.visit_notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleTaskStatus(t)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                        t.status === 'completed'
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t.status === 'completed' ? 'إعادة لقيد التنفيذ' : 'اعتماد إنجاز المهمة'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openTaskDetailsModal(t)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer inline-flex items-center gap-1"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>الزيارات والاستجابات</span>
                    </button>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(t)}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          visible
                            ? 'text-emerald-600 hover:bg-emerald-50 bg-emerald-50/50'
                            : 'text-slate-400 hover:bg-slate-100 bg-slate-50'
                        }`}
                        title={visible ? 'إخفاء المهمة' : 'إظهار المهمة'}
                      >
                        {visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                        title="تعديل المهمة"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaskToDelete(t)}
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title="حذف المهمة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Modal: سجل الزيارات الميدانية والاستجابات (field_visits & field_submissions) */}
      {detailsTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">سجل الزيارات والنماذج الميدانية</h3>
                <p className="text-xs text-slate-500">{detailsTask.title} ({detailsTask.task_code})</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsTask(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddFieldVisit} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <h4 className="font-bold text-slate-900">توثيق زيارة ميدانية (field_visits)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">عدد الزوار</label>
                  <input
                    type="number"
                    min={1}
                    value={visitVisitorsCount}
                    onChange={(e) => setVisitVisitorsCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">المشاهدات والنتائج</label>
                  <input
                    type="text"
                    required
                    value={visitFindings}
                    onChange={(e) => setVisitFindings(e.target.value)}
                    placeholder="ملخص نتائج الزيارة الميدانية..."
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={visitRecommendations}
                  onChange={(e) => setVisitRecommendations(e.target.value)}
                  placeholder="التوصيات والإجراء المقترح..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl cursor-pointer"
                >
                  حفظ الزيارة
                </button>
              </div>
              {taskVisits.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 max-h-32 overflow-y-auto">
                  {taskVisits.map((v) => (
                    <div key={v.id} className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between gap-2 text-[11px]">
                      <span>{v.findings || 'زيارة مسجلة'} {v.recommendations ? `— ${v.recommendations}` : ''}</span>
                      <span className="font-mono text-slate-400 shrink-0">{String(v.visit_timestamp || '').slice(0, 10)}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <form onSubmit={handleAddFieldSubmission} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <h4 className="font-bold text-slate-900">تعبئة استجابة نموذج ميداني (field_submissions)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={subFormId}
                  onChange={(e) => setSubFormId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  <option value="">نموذج تقييم عام</option>
                  {fieldForms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.form_title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={subNotes}
                  onChange={(e) => setSubNotes(e.target.value)}
                  placeholder="بيانات الاستمارة والملاحظات..."
                  className="sm:col-span-2 px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
                >
                  تسجيل الاستجابة
                </button>
              </div>
              {taskSubmissions.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 max-h-32 overflow-y-auto">
                  {taskSubmissions.map((s) => (
                    <div key={s.id} className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between gap-2 text-[11px]">
                      <span>{s.data?.notes || JSON.stringify(s.data)}</span>
                      <span className="text-slate-400 shrink-0">{s.submitted_by}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Task */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3">
              {editingTask ? 'تعديل بيانات المهمة الميدانية' : 'إسناد مهمة ميدانية جديدة'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">عنوان المهمة *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: زيارة مسحية وتوثيق حالة أسرية"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">وصف المهمة والتعليمات</label>
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الموظف أو الفريق المسند إليه *</label>
                <input
                  type="text"
                  required
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الموقع الميداني</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ الزيارة</label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">حالة المهمة</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as FieldTask['status'])}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="pending">قيد التنفيذ الميداني</option>
                    <option value="in_progress">جاري التنفيذ حالياً</option>
                    <option value="completed">منجزة وموثقة</option>
                    <option value="deferred">مؤجلة / ملغاة</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <div className="w-full p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">إظهار المهمة في السجل</span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={(e) => setIsVisible(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات الزيارة والتوثيق الميداني</label>
                <textarea
                  rows={2}
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  placeholder="أضف نتائج الزيارة أو الملاحظات الميدانية..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer"
                >
                  {editingTask ? 'حفظ التعديلات' : 'إسناد المهمة'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Field Task */}
      {taskToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-rose-100 overflow-hidden text-right">
            <div className="p-5 bg-gradient-to-l from-rose-50 to-white border-b border-rose-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">تأكيد حذف المهمة الميدانية</h3>
                  <p className="text-[11px] text-slate-500 font-medium">إجراء دائم لا يمكن التراجع عنه</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeleting && setTaskToDelete(null)}
                disabled={isDeleting}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <p className="text-xs text-slate-700 leading-relaxed">
                هل أنت متأكد من حذف المهمة الميدانية{' '}
                <span className="font-bold text-rose-700 px-1.5 py-0.5 bg-rose-50 rounded border border-rose-200">
                  "{taskToDelete.title}"
                </span>{' '}
                نهائياً من السجل ومن قاعدة البيانات السحابية؟
              </p>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <span>الرمز:</span>
                  <span className="font-mono font-bold text-slate-900" dir="ltr">{taskToDelete.task_code}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>الفريق المسند إليه:</span>
                  <span className="font-bold text-slate-800">{taskToDelete.assigned_to}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>الموقع الميداني:</span>
                  <span className="font-bold text-slate-800">{taskToDelete.location}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setTaskToDelete(null)}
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
                    <span>جاري الحذف...</span>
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

      {/* Toast Notification */}
      {feedback && (
        <div
          className={`fixed bottom-6 left-6 z-50 max-w-md p-4 rounded-2xl shadow-xl flex items-center gap-3 transition-all ${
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
