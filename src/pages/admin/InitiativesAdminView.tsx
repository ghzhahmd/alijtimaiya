/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مختبر المبادرات وبطاقة الأثر - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import { Plus, Edit2, Trash2, Lightbulb, ArrowLeft, Award, CheckCircle, BarChart3, Layers, Eye, EyeOff, AlertTriangle, Loader2, Share2 } from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { Initiative, InitiativeStage } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';
import { ImageUploadField } from '../../components/ImageUploadField';

export const InitiativesAdminView: React.FC = () => {
  const [initiatives, setInitiatives] = useState<Initiative[]>(dbPhase2.getInitiatives());
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingInitiativeId, setEditingInitiativeId] = useState<string | null>(null);
  const [selectedImpactInit, setSelectedImpactInit] = useState<Initiative | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Initiative | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const [goal, setGoal] = useState('');
  const [solutions, setSolutions] = useState('');
  const [beneficiaryGroup, setBeneficiaryGroup] = useState('');
  const [location, setLocation] = useState('');
  const [period, setPeriod] = useState('');
  const [budget, setBudget] = useState(0);
  const [stage, setStage] = useState<InitiativeStage>('idea');
  const [isVisible, setIsVisible] = useState(true);
  const [showSocialShare, setShowSocialShare] = useState(true);
  const [coverImage, setCoverImage] = useState('');

  const canManage = authService.hasPermission('initiatives:manage');

  const stageLabels: Record<InitiativeStage, string> = {
    idea: 'فكرة',
    study: 'دراسة',
    approved: 'اعتماد',
    execution: 'تنفيذ',
    followup: 'متابعة',
    evaluation: 'تقييم',
    closed: 'إغلاق',
    impact_measured: 'قياس الأثر',
  };

  const stagesPipeline: InitiativeStage[] = [
    'idea',
    'study',
    'approved',
    'execution',
    'followup',
    'evaluation',
    'closed',
    'impact_measured',
  ];

  const filtered = initiatives.filter((i) => {
    const matchStage = stageFilter === 'all' || i.stage === stageFilter;
    const isVis = i.is_visible !== false;
    const matchVis =
      visibilityFilter === 'all' ||
      (visibilityFilter === 'visible' && isVis) ||
      (visibilityFilter === 'hidden' && !isVis);
    return matchStage && matchVis;
  });

  const handleOpenCreate = () => {
    setEditingInitiativeId(null);
    setName('');
    setProblem('');
    setGoal('');
    setSolutions('');
    setBeneficiaryGroup('');
    setLocation('');
    setPeriod('');
    setBudget(0);
    setStage('idea');
    setIsVisible(true);
    setShowSocialShare(true);
    setCoverImage('');
    setShowModal(true);
  };

  const handleOpenEdit = (init: Initiative) => {
    setEditingInitiativeId(init.id);
    setName(init.name);
    setProblem(init.problem || '');
    setGoal(init.goal || '');
    setSolutions(init.solutions || '');
    setBeneficiaryGroup(init.beneficiary_group || '');
    setLocation(init.location || '');
    setPeriod(init.period || '');
    setBudget(init.budget || 0);
    setStage(init.stage);
    setIsVisible(init.is_visible !== false);
    setShowSocialShare(init.show_social_share !== false);
    setCoverImage(
      init.cover_image && init.cover_image !== '/logo-reform.svg'
        ? init.cover_image
        : init.image_url && init.image_url !== '/logo-reform.svg'
        ? init.image_url
        : ''
    );
    setShowModal(true);
  };

  const handleToggleVisibility = (id: string, newVis: boolean) => {
    dbPhase2.toggleInitiativeVisibility(id, newVis);
    setInitiatives(dbPhase2.getInitiatives());
  };

  const handleToggleInitiativeSocialShare = (init: Initiative) => {
    dbPhase2.toggleInitiativeSocialShare(init.id);
    setInitiatives(dbPhase2.getInitiatives());
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    dbPhase2.saveInitiative({
      id: editingInitiativeId || undefined,
      name,
      problem,
      goal,
      solutions,
      beneficiary_group: beneficiaryGroup,
      location,
      period,
      budget,
      stage,
      is_visible: isVisible,
      show_social_share: showSocialShare,
      cover_image: coverImage || '',
      image_url: coverImage || '',
      impact_card: {
        completion_rate: 0,
        beneficiaries_count: 0,
        actual_cost: 0,
        outputs: ['مخرجات موثقة في طور الحصر'],
        results: ['نتائج تحت التقييم'],
        impact_statement: goal,
        beneficiary_satisfaction: 90,
        sustainability_rating: 'مرتفع',
      },
    });

    setInitiatives(dbPhase2.getInitiatives());
    setShowModal(false);
    setEditingInitiativeId(null);
    setCoverImage('');
  };

  const handleAdvanceStage = (init: Initiative) => {
    const currentIdx = stagesPipeline.indexOf(init.stage);
    if (currentIdx < stagesPipeline.length - 1) {
      const nextStage = stagesPipeline[currentIdx + 1];
      dbPhase2.saveInitiative({ ...init, stage: nextStage });
      setInitiatives(dbPhase2.getInitiatives());
    }
  };

  const handleDelete = (init: Initiative) => {
    setDeleteTarget(init);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await dbPhase2.deleteInitiative(deleteTarget.id);
      setInitiatives(dbPhase2.getInitiatives());
      setDeleteTarget(null);
    } catch (err) {
      console.error('خطأ أثناء حذف المبادرة:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">مختبر المبادرات الاجتماعية</h2>
          <p className="text-xs text-slate-500 mt-1">
            دورة حياة المبادرة من الفكرة والدراسة إلى التنفيذ وقياس الأثر المستدام.
          </p>
        </div>

        {canManage && (
          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل مبادرة جديدة</span>
          </button>
        )}
      </div>

      {/* Filters: Stage Pipeline & Visibility */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="overflow-x-auto flex items-center gap-2 pb-1 md:pb-0">
          <button
            onClick={() => setStageFilter('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
              stageFilter === 'all' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            كافة المراحل ({initiatives.length})
          </button>
          {stagesPipeline.map((st, idx) => (
            <button
              key={st}
              onClick={() => setStageFilter(st)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
                stageFilter === st ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white/20 text-[10px] flex items-center justify-center font-mono">
                {idx + 1}
              </span>
              <span>{stageLabels[st]}</span>
            </button>
          ))}
        </div>

        {/* فلترة الظهور والإخفاء */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start md:self-auto shrink-0 text-xs font-bold">
          <button
            onClick={() => setVisibilityFilter('all')}
            className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
              visibilityFilter === 'all' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            الكل
          </button>
          <button
            onClick={() => setVisibilityFilter('visible')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer ${
              visibilityFilter === 'visible' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3 h-3 text-emerald-600" />
            <span>الظاهرة</span>
          </button>
          <button
            onClick={() => setVisibilityFilter('hidden')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer ${
              visibilityFilter === 'hidden' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <EyeOff className="w-3 h-3 text-slate-500" />
            <span>المخفية</span>
          </button>
        </div>
      </div>

      {/* Initiatives List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title="لا توجد مبادرات مطابقة في هذه القائمة"
          description="مختبر المبادرات يتيح إدارة دورة حياة الأفكار والمشاريع واعتمادها وإظهارها أو إخفاءها بدقة."
          actionText={canManage ? 'تسجيل فكرة مبادرة جديدة' : undefined}
          onAction={handleOpenCreate}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((init) => {
            const isInitVisible = init.is_visible !== false;
            const hasCustomImage = Boolean(
              (init.cover_image && init.cover_image !== '/logo-reform.svg') ||
              (init.image_url && init.image_url !== '/logo-reform.svg')
            );
            const displayImage =
              init.cover_image && init.cover_image !== '/logo-reform.svg'
                ? init.cover_image
                : init.image_url;

            return (
              <div
                key={init.id}
                className={`bg-white rounded-2xl border shadow-xs flex flex-col justify-between overflow-hidden transition ${
                  isInitVisible ? 'border-slate-200' : 'border-slate-300 bg-slate-50/50 opacity-90'
                }`}
              >
                {/* صورة غلاف المبادرة في لوحة التحكم مع الاحتواء والتنسيق الذكي */}
                {hasCustomImage && (
                  <div className="w-full h-44 bg-slate-100 overflow-hidden relative border-b border-slate-100 group/img">
                    <img
                      src={displayImage}
                      alt={init.name}
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover/img:scale-105"
                      loading="lazy"
                      onError={(e) => {
                        (e.target as HTMLElement).parentElement!.style.display = 'none';
                      }}
                    />
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    {/* Top badges: Stage & Visibility Status */}
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        المرحلة: {stageLabels[init.stage]}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {isInitVisible ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Eye className="w-3 h-3" />
                            <span>ظاهرة للعامة</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                            <EyeOff className="w-3 h-3" />
                            <span>مخفية من العرض</span>
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-slate-400">
                          {stagesPipeline.indexOf(init.stage) + 1}/8
                        </span>
                      </div>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 mb-2 leading-snug">{init.name}</h3>

                    <div className="space-y-2 text-xs text-slate-600 mb-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <p>
                        <strong className="text-slate-800">المشكلة:</strong> {init.problem || 'قيد الصياغة'}
                      </p>
                      <p>
                        <strong className="text-slate-800">الحل المقترح:</strong> {init.solutions || 'قيد الدراسة'}
                      </p>
                      <p>
                        <strong className="text-slate-800">المستفيدون:</strong> {init.beneficiary_group}
                      </p>
                      {init.budget > 0 && (
                        <p>
                          <strong className="text-slate-800">الموازنة:</strong> {init.budget.toLocaleString('ar-SA')} ر.س
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Operations & Actions Bar */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <button
                        onClick={() => setSelectedImpactInit(init)}
                        className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>بطاقة الأثر</span>
                      </button>

                      {canManage && init.stage !== 'impact_measured' && (
                        <button
                          onClick={() => handleAdvanceStage(init)}
                          className="px-2.5 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition cursor-pointer"
                          title="ترقية للمرحلة التالية"
                        >
                          ترقية المرحلة →
                        </button>
                      )}
                    </div>

                    {/* أزرار العمليات الإدارية المطلوبة: (تعديل - مشاركة - إظهار/إخفاء - حذف) */}
                    {canManage && (
                      <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* زر التعديل */}
                          <button
                            onClick={() => handleOpenEdit(init)}
                            className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                            title="تعديل بيانات المبادرة"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>تعديل</span>
                          </button>

                          {/* زر التحكم السريع في أزرار المشاركة الاجتماعية */}
                          <button
                            type="button"
                            onClick={() => handleToggleInitiativeSocialShare(init)}
                            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                              init.show_social_share !== false
                                ? 'text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200/60'
                                : 'text-slate-400 bg-slate-100 hover:bg-slate-200 border border-slate-200'
                            }`}
                            title={
                              init.show_social_share !== false
                                ? 'أزرار المشاركة الاجتماعية مفعلة على البطاقة (انقر للإخفاء)'
                                : 'أزرار المشاركة الاجتماعية معطلة عن البطاقة (انقر للتفعيل)'
                            }
                          >
                            <Share2 className="w-3 h-3" />
                            <span>{init.show_social_share !== false ? 'المشاركة مفعلة' : 'المشاركة مخفية'}</span>
                          </button>

                          {/* زر إظهار أو إخفاء */}
                          {isInitVisible ? (
                            <button
                              onClick={() => handleToggleVisibility(init.id, false)}
                              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg transition cursor-pointer"
                              title="إخفاء المبادرة عن العامة"
                            >
                              <EyeOff className="w-3 h-3" />
                              <span>إخفاء</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleToggleVisibility(init.id, true)}
                              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition cursor-pointer"
                              title="إظهار المبادرة للعامة"
                            >
                              <Eye className="w-3 h-3" />
                              <span>إظهار</span>
                            </button>
                          )}
                        </div>

                        {/* زر الحذف */}
                        <button
                          onClick={() => handleDelete(init)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer"
                          title="حذف المبادرة"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>حذف</span>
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

      {/* Modal: New / Edit Initiative */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3 flex items-center justify-between">
              <span>{editingInitiativeId ? 'تعديل بيانات المبادرة' : 'تسجيل مبادرة في المختبر'}</span>
              <span className="text-xs font-normal text-slate-400">
                {editingInitiativeId ? 'تحديث وتعديل شامل' : 'فكرة جديدة'}
              </span>
            </h3>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المبادرة *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: مبادرة تعزيز التكافل الأسري"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">المشكلة الاجتماعية المرصودة</label>
                <textarea
                  rows={2}
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                  placeholder="وصف التحدي أو المشكلة في الميدان..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الحلول المبتكرة والهدف</label>
                <textarea
                  rows={2}
                  value={solutions}
                  onChange={(e) => setSolutions(e.target.value)}
                  placeholder="آلية المعالجة والحلول التنفيذية..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              {/* حقل رفع واختيار صورة المبادرة المخصص */}
              <div>
                <ImageUploadField
                  label="صورة غلاف المبادرة (اختياري)"
                  value={coverImage}
                  onChange={(url) => setCoverImage(url)}
                  helperText="اختر صورة معبرة عن المبادرة من الهاتف أو الحاسوب (JPG, PNG, WebP)"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المرحلة المبدئية</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as InitiativeStage)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    {stagesPipeline.map((st) => (
                      <option key={st} value={st}>
                        {stageLabels[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الميزانية المقدرة (ر.س)</label>
                  <input
                    type="number"
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              {/* خيار الإظهار والإخفاء */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">حالة الظهور للعامة</span>
                  <span className="text-[11px] text-slate-500">
                    {isVisible ? 'المبادرة ظاهرة ومعروضة للزوار في البوابات العامة' : 'المبادرة مخفية ولا تظهر إلا للمسؤولين في لوحة الإدارة'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsVisible(!isVisible)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    isVisible ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{isVisible ? 'ظاهرة' : 'مخفية'}</span>
                </button>
              </div>

              {/* خيار تفعيل أو إخفاء أيقونات المشاركة الاجتماعية */}
              <div className="p-3 bg-gradient-to-r from-purple-50/70 via-white to-indigo-50/50 rounded-xl border border-purple-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 text-purple-600" />
                    <span>أيقونات المشاركة الاجتماعية (X، فيسبوك، واتساب، تلجرام)</span>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {showSocialShare
                      ? 'أيقونات المشاركة ظاهرة أسفل بطاقة المبادرة للجمهور'
                      : 'أيقونات المشاركة مخفية عن هذه المبادرة'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSocialShare(!showSocialShare)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    showSocialShare ? 'bg-purple-600 text-white shadow-xs' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{showSocialShare ? 'مفعلة' : 'معطلة'}</span>
                </button>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer"
                >
                  {editingInitiativeId ? 'تحديث وحفظ التعديلات' : 'حفظ المبادرة في المختبر'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Impact Card */}
      {selectedImpactInit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-600" />
                <span>بطاقة أثر المبادرة: {selectedImpactInit.name}</span>
              </h3>
              <button onClick={() => setSelectedImpactInit(null)} className="text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-between">
                <div>
                  <span className="text-slate-500 block">نسبة الإنجاز المحققة:</span>
                  <span className="text-lg font-black text-blue-900 font-mono">
                    {dbPhase2.getInitiativeProgress(selectedImpactInit).rate}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">رضا المستفيدين:</span>
                  <span className="text-lg font-black text-emerald-700 font-mono">
                    {selectedImpactInit.impact_card?.beneficiary_satisfaction || 0}%
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl">
                <strong className="text-slate-800 block mb-1">بيان الأثر المتحقق:</strong>
                <p className="text-slate-600 leading-relaxed">
                  {selectedImpactInit.impact_card?.impact_statement || 'قيد الاستخلاص والتوثيق الميداني'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 bg-slate-50 rounded-lg">
                  <span className="text-slate-400 block">تقييم الاستدامة:</span>
                  <span className="font-bold text-slate-800">
                    {selectedImpactInit.impact_card?.sustainability_rating || 'قيد التقييم'}
                  </span>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg">
                  <span className="text-slate-400 block">المرحلة الحالية:</span>
                  <span className="font-bold text-blue-700">{stageLabels[selectedImpactInit.stage]}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedImpactInit(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: تأكيد حذف المبادرة (Confirmation Dialog) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/50 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-sm sm:max-w-md w-full p-6 sm:p-7 shadow-2xl text-center space-y-4 border border-slate-100">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100/60 flex items-center justify-center mx-auto text-rose-500">
              <AlertTriangle className="w-7 h-7" strokeWidth={2} />
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-black text-slate-900">تأكيد حذف المبادرة</h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-xs mx-auto">
                هل أنت متأكد من حذف مبادرة <strong className="text-slate-800 font-bold">"{deleteTarget.name}"</strong> نهائياً من النظام؟ لا يمكن التراجع عن هذا الإجراء بعد تنفيذه.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="flex-1 py-3 px-4 text-xs sm:text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-2xl transition cursor-pointer disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="flex-1 py-3 px-4 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-2xl transition cursor-pointer shadow-sm active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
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
    </div>
  );
};
