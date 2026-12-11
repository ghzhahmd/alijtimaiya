/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * صانع التقرير الذكي - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المسار المؤسسي: إدخال المعايير → مسودة ذكية → مراجعة → اعتماد رسمي → تصدير وطباعة
 */

import React, { useState, useEffect } from 'react';
import {
  FileText,
  Sparkles,
  Printer,
  CheckCircle2,
  Edit3,
  Trash2,
  Save,
} from 'lucide-react';
import { aiService } from '../../services/ai';
import { dbPhase2 } from '../../services/db_phase2';
import { SmartReportDraft } from '../../types/phase3';
import { ConfirmationModal } from '../../components/ConfirmationModal';

export const SmartReportBuilderAdminView: React.FC = () => {
  // Input fields
  const [period, setPeriod] = useState('الربع السنوي الحالي');
  const [scope, setScope] = useState('عام لكافة المسارات');
  const [field, setField] = useState('تنموي وتمكيني واجتماعي');
  const [reportType, setReportType] = useState('تقرير الأداء المؤسسي والأثر الميداني');

  // Draft lifecycle & saved history
  const [savedReports, setSavedReports] = useState<SmartReportDraft[]>(() => dbPhase2.getSmartReports());
  const [draft, setDraft] = useState<SmartReportDraft | null>(() => dbPhase2.getSmartReports()[0] || null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedContent, setEditedContent] = useState(() => dbPhase2.getSmartReports()[0]?.contentMarkdown || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [saveNotice, setSaveNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  // Confirmation modal & templates/impact archive
  const [showCertifyConfirm, setShowCertifyConfirm] = useState(false);
  const [templates, setTemplates] = useState<any[]>(() => dbPhase2.getReportTemplates());

  useEffect(() => {
    let active = true;
    dbPhase2.fetchSmartReportsAsync().then((rows) => {
      if (!active) return;
      setSavedReports(rows);
      setTemplates(dbPhase2.getReportTemplates());
      if (rows.length > 0 && !draft) {
        setDraft(rows[0]);
        setEditedContent(rows[0].contentMarkdown);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handleSaveCriteriaAsTemplate = async () => {
    const res = await dbPhase2.saveReportTemplateAsync({
      template_name: `${reportType} (${field})`,
      template_type: 'smart_report',
      structure: { period, scope, field, reportType },
    });
    setTemplates(dbPhase2.getReportTemplates());
    setSaveNotice(
      res.syncedToCloud
        ? { text: 'تم حفظ معايير التقرير كقالب معتمد في السحابة.' }
        : { text: 'تم حفظ القالب محلياً وبانتظار المزامنة السحابية.', isError: true }
    );
  };

  const handleArchiveAsImpactReport = async () => {
    if (!draft) return;
    const counters = dbPhase2.getPlatformLiveCounters();
    const res = await dbPhase2.saveImpactReportAsync({
      title: draft.title,
      beneficiaries_count: (counters.resolvedCases || 0) + (counters.totalFamilies || 0) + (counters.activeVolunteers || 0),
      actual_cost: counters.totalDonationAmount || 0,
      satisfaction_rate: 95,
      summary: editedContent.slice(0, 600),
    });
    setSaveNotice(
      res.syncedToCloud
        ? { text: 'تم توثيق التقرير في سجل تقارير قياس الأثر (impact_reports) بنجاح.' }
        : { text: 'تم حفظ تقرير قياس الأثر محلياً وبانتظار المزامنة.', isError: true }
    );
  };

  const handleGenerateReport = async () => {
    setIsGenerating(true);
    setErrorMsg('');

    const liveCounters = dbPhase2.getPlatformLiveCounters();
    const projects = dbPhase2.getProjects();
    const statsSnapshot = {
      liveCounters,
      totalProjectsCount: projects.length,
      completedProjectsCount: projects.filter((p) => p.status === 'completed').length,
      campaignsCount: dbPhase2.getCampaigns().length,
      initiativesCount: dbPhase2.getInitiatives().length,
      partnersCount: dbPhase2.getPartners().length,
    };

    const res = await aiService.generateSmartReport({
      period,
      scope,
      field,
      reportType,
      statsSnapshot,
    });

    if (res.success && res.draft) {
      const { report: persisted, syncedToCloud } = await dbPhase2.saveSmartReportAsync({
        title: `${reportType} - ${period}`,
        period,
        scope,
        field,
        reportType,
        status: 'draft',
        contentMarkdown: res.draft,
        statsSnapshot,
      });
      setDraft(persisted);
      setEditedContent(persisted.contentMarkdown);
      setSavedReports(dbPhase2.getSmartReports());
      setIsEditing(false);
      setSaveNotice(
        syncedToCloud
          ? { text: 'تم توليد مسودة التقرير الذكي وحفظها في السحابة.' }
          : { text: 'تم توليد المسودة وحفظها محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
    } else {
      setErrorMsg(res.error || 'تعذر توليد التقرير، يرجى التأكد من اتصال مزود الذكاء الاصطناعي.');
    }

    setIsGenerating(false);
  };

  const handleCertifyReport = async () => {
    if (!draft) return;
    setShowCertifyConfirm(false);
    const { report: persisted, syncedToCloud } = await dbPhase2.saveSmartReportAsync({
      ...draft,
      contentMarkdown: editedContent,
      status: 'approved',
      certifiedBy: 'مدير عام المنصة المعتمد',
      certifiedAt: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    setDraft(persisted);
    setSavedReports(dbPhase2.getSmartReports());
    setIsEditing(false);
    setSaveNotice(
      syncedToCloud
        ? { text: 'تم اعتماد التقرير رسمياً وحفظه في السحابة.' }
        : { text: 'تم اعتماد التقرير محلياً وتعذرت المزامنة الفورية مع السحابة.', isError: true }
    );
  };

  const handleSaveDraftEdits = async () => {
    if (!draft || isSavingDraft) return;
    setIsSavingDraft(true);
    setSaveNotice(null);
    try {
      const { report: persisted, syncedToCloud } = await dbPhase2.saveSmartReportAsync({
        ...draft,
        contentMarkdown: editedContent,
        certifiedBy: draft.certifiedBy,
        certifiedAt: draft.certifiedAt,
        updated_at: new Date().toISOString(),
      });
      setDraft(persisted);
      setEditedContent(persisted.contentMarkdown);
      setSavedReports(dbPhase2.getSmartReports());
      setIsEditing(false);
      setSaveNotice(
        syncedToCloud
          ? { text: 'تم حفظ تعديلات المسودة ومزامنتها مع قاعدة البيانات.' }
          : { text: 'تم حفظ تعديلات المسودة محلياً وتعذرت المزامنة السحابية.', isError: true }
      );
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSelectSavedReport = (rep: SmartReportDraft) => {
    setDraft(rep);
    setEditedContent(rep.contentMarkdown);
    setIsEditing(false);
    setSaveNotice(null);
  };

  const handleDeleteSavedReport = async (id: string) => {
    const { syncedToCloud } = await dbPhase2.deleteSmartReportAsync(id);
    const remaining = dbPhase2.getSmartReports();
    setSavedReports(remaining);
    if (draft?.id === id) {
      const next = remaining[0] || null;
      setDraft(next);
      setEditedContent(next?.contentMarkdown || '');
    }
    setSaveNotice(
      syncedToCloud
        ? { text: 'تم حذف التقرير من السجل والسحابة.' }
        : { text: 'تم حذف التقرير محلياً وتعذر الحذف السحابي الفوري.', isError: true }
    );
  };

  const handleExportPrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 text-right">
      <ConfirmationModal
        isOpen={showCertifyConfirm}
        title="اعتماد التقرير المؤسسي رسمياً"
        message="هل أنت متأكد من اعتماد هذا التقرير وتوثيقه كوثيقة رسمية صادرة عن منصة الاجتماعية؟ لا يمكن التراجع عن الاعتماد بعد إتمامه."
        confirmLabel="اعتماد التقرير رسمياً"
        variant="primary"
        onConfirm={handleCertifyReport}
        onCancel={() => setShowCertifyConfirm(false)}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">صانع التقرير الذكي</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            صياغة تقارير الأداء المؤسسية المؤتمتة: تحديد النطاق ← مسودة ذكية ← مراجعة ← اعتماد ← تصدير.
          </p>
        </div>

        {draft && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportPrint}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة وتصدير</span>
            </button>

            {draft.status !== 'approved' && (
              <button
                onClick={() => setShowCertifyConfirm(true)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>اعتماد التقرير</span>
              </button>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {errorMsg}
        </div>
      )}

      {saveNotice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold ${
            saveNotice.isError
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {saveNotice.text}
        </div>
      )}

      {/* Report Parameters Form */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-6">
        <h3 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
          معايير التقرير المطلوب إنشاؤه
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">الفترة الزمنية *</label>
            <input
              type="text"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300"
              placeholder="مثال: الربع الأول 2026 أو العام المالي"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">النطاق الجغرافي / المؤسسي *</label>
            <input
              type="text"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300"
              placeholder="مثال: عام، منطقة الرياض، فرع محدد"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">المجال التنموي *</label>
            <select
              value={field}
              onChange={(e) => setField(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-medium"
            >
              <option value="تنموي وتمكيني واجتماعي">كافة المجالات التنموية والتمكينية</option>
              <option value="تعليمي وبناء قدرات">المسار التعليمي والتدريبي</option>
              <option value="صحي ورعاية مجتمعية">المسار الصحي والرعاية</option>
              <option value="إغاثي واستجابة عاجلة">المسار الإغاثي والاستجابة</option>
              <option value="إصلاح ذات البين والوساطة">إصلاح ذات البين والترابط الأسري</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">نوع التقرير *</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-medium"
            >
              <option value="تقرير الأداء المؤسسي والأثر الميداني">تقرير الأداء المؤسسي والأثر الميداني</option>
              <option value="تقرير الشفافية والحوكمة المالية">تقرير الشفافية والحوكمة المالية</option>
              <option value="تقرير العمل الميداني والزيارات">تقرير العمل الميداني والزيارات</option>
              <option value="تقرير إنجازات الشراكات والمبادرات">تقرير إنجازات الشراكات والمبادرات</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <span className="text-[11px] text-slate-400">
            يتم استخراج الإحصائيات الحقيقية تلقائياً من قواعد بيانات المشاريع والمتبرعين والمتطوعين.
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {templates.length > 0 && (
              <select
                onChange={(e) => {
                  const tpl = templates.find((t) => t.id === e.target.value);
                  if (tpl?.structure) {
                    if (tpl.structure.period) setPeriod(tpl.structure.period);
                    if (tpl.structure.scope) setScope(tpl.structure.scope);
                    if (tpl.structure.field) setField(tpl.structure.field);
                    if (tpl.structure.reportType) setReportType(tpl.structure.reportType);
                  }
                }}
                defaultValue=""
                className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
              >
                <option value="" disabled>تطبيق قالب محفوظ ({templates.length})</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.template_name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleSaveCriteriaAsTemplate}
              className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
            >
              حفظ كقالب
            </button>
            <button
              onClick={handleGenerateReport}
              disabled={isGenerating}
              className="flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>{isGenerating ? 'جاري الصياغة الذكية للتقرير...' : 'إنشاء مسودة التقرير'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Generated Report Display / Review / Edit */}
      {draft && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`text-xs font-bold px-3 py-1 rounded-full ${
                  draft.status === 'approved'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {draft.status === 'approved' ? 'معتمد رسمياً' : 'مسودة قيد المراجعة'}
              </span>

              {draft.certifiedBy && (
                <span className="text-xs text-slate-500 font-medium">
                  معتمد بواسطة: {draft.certifiedBy} بتاريخ {draft.certifiedAt?.split('T')[0]}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {draft.status !== 'approved' && isEditing && (
                <button
                  type="button"
                  onClick={handleSaveDraftEdits}
                  disabled={isSavingDraft}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingDraft ? 'جاري الحفظ...' : 'حفظ التعديلات (مسودة)'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleArchiveAsImpactReport}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>توثيق كتقرير أثر</span>
              </button>
              {draft.status !== 'approved' && (
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditing ? 'معاينة القراءة' : 'تعديل المسودة'}</span>
                </button>
              )}
            </div>
          </div>

          {isEditing ? (
            <textarea
              rows={22}
              value={editedContent}
              onChange={(e) => setEditedContent(e.target.value)}
              className="w-full p-5 text-xs sm:text-sm font-mono rounded-2xl border border-slate-300 leading-relaxed resize-none outline-none focus:border-blue-500"
              dir="rtl"
            />
          ) : (
            <div className="prose prose-slate max-w-none text-right font-sans leading-relaxed whitespace-pre-wrap p-4 bg-slate-50/50 rounded-2xl border border-slate-100">
              {editedContent}
            </div>
          )}
        </div>
      )}

      {/* Saved Reports Archive */}
      {savedReports.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              أرشيف المسودات والتقارير المحفوظة ({savedReports.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedReports.map((rep) => (
              <div
                key={rep.id}
                className={`p-4 rounded-2xl border transition flex items-start justify-between gap-2 ${
                  draft?.id === rep.id ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectSavedReport(rep)}
                  className="text-right flex-1 min-w-0 cursor-pointer"
                >
                  <span
                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md mb-1 ${
                      rep.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {rep.status === 'approved' ? 'معتمد رسمياً' : 'مسودة'}
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 truncate">{rep.title}</h4>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {new Date(rep.created_at).toLocaleDateString('ar-SA')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSavedReport(rep.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition cursor-pointer shrink-0"
                  title="حذف التقرير"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
