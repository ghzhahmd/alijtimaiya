/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * بوابة الشفافية العامة - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect, useMemo } from 'react';
import { ShieldCheck, FileText, Download, Search, ExternalLink } from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { TransparencyItem } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { sanitizeSafeFileUrl, triggerSafeFileDownload } from '../../utils/safeUrl';

const ALLOWED_PUBLIC_TRANSPARENCY_TYPES = new Set<string>([
  'financial_report',
  'budget',
  'external_audit',
  'project_report',
  'impact_report',
  'policy',
  'procedure',
]);

const TYPE_LABELS: Record<TransparencyItem['type'], string> = {
  financial_report: 'تقرير مالي معتمد',
  budget: 'الميزانية السنوية',
  external_audit: 'تقرير تدقيق خارجي',
  project_report: 'تقرير إنجاز مشاريع',
  impact_report: 'تقرير قياس الأثر',
  policy: 'سياسة الحوكمة',
  procedure: 'دليل إجراءات',
};

function filterPublicTransparencyItems(rawItems: TransparencyItem[]): TransparencyItem[] {
  return rawItems.filter((item) => {
    if (item.is_public !== true) return false;
    const rawAny = item as any;
    if (rawAny.__kind === 'system_report' || rawAny.__kind === 'smart_report') return false;
    if (rawAny.status === 'draft') return false;
    if (!ALLOWED_PUBLIC_TRANSPARENCY_TYPES.has(item.type)) return false;
    return true;
  });
}

export const TransparencyPortalPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const [items, setItems] = useState<TransparencyItem[]>(() => filterPublicTransparencyItems(dbPhase2.getTransparencyItems()));
  const [financialReports, setFinancialReports] = useState<any[]>(() =>
    dbPhase2.getFinancialReports().filter((r) => r.is_approved === true)
  );
  const [live, setLive] = useState(() => dbPhase2.getPlatformLiveCounters());
  const [partners, setPartners] = useState(() => dbPhase2.getPartners());

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');

  useEffect(() => {
    const syncLocal = () => {
      setItems(filterPublicTransparencyItems(dbPhase2.getTransparencyItems()));
      setFinancialReports(dbPhase2.getFinancialReports().filter((r) => r.is_approved === true));
      setLive(dbPhase2.getPlatformLiveCounters());
      setPartners(dbPhase2.getPartners());
    };
    window.addEventListener('al_ijtimaiah_p2_updated', syncLocal);
    dbPhase2.syncAllFromSupabase().then(syncLocal).catch(() => {});
    dbPhase2
      .fetchFinancialReportsAsync()
      .then((rows) => {
        setFinancialReports(rows.filter((r) => r.is_approved === true));
      })
      .catch(() => {});
    return () => window.removeEventListener('al_ijtimaiah_p2_updated', syncLocal);
  }, []);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    items.forEach((it) => {
      if (it.year) yrs.add(Number(it.year));
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (selectedType !== 'all' && it.type !== selectedType) return false;
      if (selectedYear !== 'all' && String(it.year) !== selectedYear) return false;
      if (q) {
        return (
          (it.title || '').toLowerCase().includes(q) ||
          (it.summary || '').toLowerCase().includes(q) ||
          (it.verified_by || '').toLowerCase().includes(q) ||
          (it.period || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, selectedType, selectedYear, searchQuery]);

  const handleDownloadItem = (it: TransparencyItem) => {
    const safeUrl = sanitizeSafeFileUrl(it.file_url);
    if (safeUrl) {
      triggerSafeFileDownload(safeUrl, it.title.replace(/\s+/g, '_'));
      return;
    }

    const content = [
      `وثيقة شفافية رسمية - منصة الاجتماعية`,
      `العنوان: ${it.title}`,
      `السنة المالية: ${it.year} | الفترة: ${it.period}`,
      `جهة التحقق: ${it.verified_by || 'لجنة التدقيق والحوكمة'}`,
      ``,
      it.summary || 'وثيقة إفصاح معتمدة.',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${it.title.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 py-12 text-right">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-6">
          <button onClick={() => onNavigate('/')} className="hover:text-blue-700 cursor-pointer">
            الرئيسية
          </button>
          <span>/</span>
          <span className="text-slate-900 font-bold">بوابة الشفافية</span>
        </div>

        {/* Hero */}
        <div className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] rounded-3xl p-8 sm:p-12 text-white mb-10 shadow-lg">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-300 text-xs font-bold mb-3 border border-white/10">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>مبدأ الإفصاح والنزاهة المؤسسية</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-black mb-3">بوابة الشفافية</h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed mb-8">
              التزاماً بأعلى معايير الحوكمة الرشيدة، تتيح منصة "الاجتماعية" الاطلاع على القوائم المالية، الموازنات، تقارير التدقيق، ومؤشرات الأداء الفعلية دون أي أرقام غير موثقة.
            </p>
          </div>

          {/* Real Live Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center pt-6 border-t border-white/10">
            <div className="bg-white/5 p-4 rounded-2xl">
              <span className="text-[11px] text-blue-100 block mb-1">إجمالي التبرعات الموثقة</span>
              <span className="text-xl font-black text-amber-300 tabular-nums">
                {live.totalDonationAmount.toLocaleString('ar-SA')} ر.س
              </span>
            </div>
            <div className="bg-white/5 p-4 rounded-2xl">
              <span className="text-[11px] text-blue-100 block mb-1">المشاريع المعتمدة</span>
              <span className="text-xl font-black text-white tabular-nums">{live.totalProjects.toLocaleString('ar-SA')}</span>
            </div>
            <div className="bg-white/5 p-4 rounded-2xl">
              <span className="text-[11px] text-blue-100 block mb-1">ساعات التطوع الموثقة</span>
              <span className="text-xl font-black text-white tabular-nums">{live.totalVolunteerHours.toLocaleString('ar-SA')}</span>
            </div>
            <div className="bg-white/5 p-4 rounded-2xl">
              <span className="text-[11px] text-blue-100 block mb-1">القضايا المعالجة</span>
              <span className="text-xl font-black text-emerald-300 tabular-nums">{live.resolvedCases.toLocaleString('ar-SA')}</span>
            </div>
          </div>
        </div>

        {/* Documents & Search */}
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-black text-slate-900">وثائق الإفصاح والتقارير المالية</h2>
            {items.length > 0 && (
              <span className="text-xs font-bold text-slate-500">
                إجمالي الوثائق المنشورة: {filteredItems.length}
              </span>
            )}
          </div>

          {items.length > 0 && (
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 shadow-xs">
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث عن تقرير أو سياسة حوكمة..."
                  className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
              >
                <option value="all">جميع أنواع الوثائق</option>
                {Object.entries(TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white tabular-nums"
              >
                <option value="all">جميع السنوات</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filteredItems.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title={
                items.length === 0
                  ? 'جاري تجهيز تقارير المراجعة الخارجية'
                  : 'لا توجد وثائق مطابقة للبحث المحدد'
              }
              description={
                items.length === 0
                  ? 'تخضع القوائم المالية والتقارير الرقابية للتدقيق والاعتماد المحاسبي قبل نشرها في هذه البوابة.'
                  : 'يمكنك مسح البحث أو اختيار سنة وتصنيف آخرين.'
              }
              actionText="العودة للصفحة الرئيسية"
              onAction={() => onNavigate('/')}
              className="bg-white py-16"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((it) => {
                const safeAttachment = sanitizeSafeFileUrl(it.file_url);
                return (
                  <div
                    key={it.id}
                    className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-3 bg-blue-50 text-blue-700 rounded-xl shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md mb-1">
                          {TYPE_LABELS[it.type] || it.type}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">{it.title}</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          السنة المالية {it.year} · {it.period} · {it.verified_by || 'لجنة التدقيق'}
                        </p>
                        {it.summary && (
                          <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">{it.summary}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDownloadItem(it)}
                      className="p-2.5 text-blue-700 bg-blue-50/70 hover:bg-blue-100 rounded-xl transition cursor-pointer shrink-0"
                      title={safeAttachment ? 'تحميل الملف الرسمي المرفق' : 'تحميل ملخص الوثيقة'}
                    >
                      {safeAttachment ? <ExternalLink className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* التقارير المالية الدورية المعتمدة (financial_reports) */}
        {financialReports.length > 0 && (
          <div className="space-y-4 mt-10">
            <h2 className="text-lg font-black text-slate-900">التقارير والقوائم المالية المعتمدة</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {financialReports.map((rep) => {
                const safeReportFile = sanitizeSafeFileUrl(rep.report_file_url);
                return (
                  <div key={rep.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black text-slate-900">
                          تقرير الأداء المالي — {rep.fiscal_year} ({rep.quarter || 'سنوي'})
                        </h3>
                        {(rep.auditor_name || rep.audit_opinion) && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {rep.auditor_name ? `المدقق: ${rep.auditor_name}` : ''}{' '}
                            {rep.audit_opinion ? `· رأي المراجعة: ${rep.audit_opinion}` : ''}
                          </p>
                        )}
                      </div>
                      {safeReportFile && (
                        <a
                          href={safeReportFile}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-blue-700 hover:bg-blue-50 rounded-xl transition shrink-0"
                          title="فتح رابط التقرير"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-100">
                        <span className="text-[10px] text-emerald-700 block">إجمالي الإيرادات</span>
                        <strong className="tabular-nums text-emerald-900">
                          {Number(rep.total_revenues ?? rep.total_revenue ?? 0).toLocaleString('ar-SA')} ر.س
                        </strong>
                      </div>
                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-slate-600 block">إجمالي المصروفات</span>
                        <strong className="tabular-nums text-slate-900">
                          {Number(rep.total_expenses ?? 0).toLocaleString('ar-SA')} ر.س
                        </strong>
                      </div>
                      <div className="bg-blue-50/60 p-2.5 rounded-xl border border-blue-100">
                        <span className="text-[10px] text-blue-700 block">مصروفات البرامج</span>
                        <strong className="tabular-nums text-blue-900">
                          {Number(rep.program_expenses ?? 0).toLocaleString('ar-SA')} ر.س
                        </strong>
                      </div>
                      <div className="bg-amber-50/60 p-2.5 rounded-xl border border-amber-100">
                        <span className="text-[10px] text-amber-700 block">المصروفات الإدارية</span>
                        <strong className="tabular-nums text-amber-900">
                          {Number(rep.admin_expenses ?? 0).toLocaleString('ar-SA')} ر.س
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* مساهمات الشركاء المعتمدة للنشر في تقارير الشفافية */}
        {(() => {
          const disclosedPartners = partners
            .filter((p) => p.is_active !== false && p.is_visible !== false && p.show_in_transparency === true);
          if (disclosedPartners.length === 0) return null;
          return (
            <div className="space-y-4 mt-10">
              <h2 className="text-lg font-black text-slate-900">مساهمات الشركاء والداعمين المفصح عنها</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {disclosedPartners.map((ptn) => {
                  const disc = ptn.transparency_disclosure;
                  const val = disc?.financial_value ?? ptn.financial_value ?? 0;
                  const currency = disc?.financial_currency || ptn.financial_currency || 'ر.س';
                  const inKindDesc = disc?.in_kind_description || ptn.in_kind_description || '';
                  return (
                    <div
                      key={ptn.id}
                      className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-slate-900 truncate">{ptn.name}</h3>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {inKindDesc
                            ? `مساهمة عينية: ${inKindDesc}`
                            : 'رعاية ومساهمة مالية مفصح عنها ضمن تقارير الحوكمة'}
                        </p>
                      </div>
                      {val > 0 && (
                        <span className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-black tabular-nums">
                          {Number(val).toLocaleString('ar-SA')} {currency}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
