/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * صفحة أثر تبرعك وقصص الأثر الموثقة - منصة الاجتماعية (المرحلة الثانية والثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import {
  HeartHandshake,
  Award,
  ShieldCheck,
  UploadCloud,
  CheckCircle2,
  MapPin,
  Users,
  Sparkles,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { EmptyState } from '../../components/EmptyState';
import { PaymentConfirmationModal } from '../../components/PaymentConfirmationModal';
import { RichTextTokens } from '../../components/RichTextTokens';
import { sanitizeSafeFileUrl } from '../../utils/safeUrl';

interface DonationImpactPageProps {
  onNavigate: (path: string) => void;
}

export const DonationImpactPage: React.FC<DonationImpactPageProps> = ({ onNavigate }) => {
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const {
    projects: allProjects,
    publishedImpactStories,
    impactMakers,
    liveCounters: hookLiveCounters,
    refreshAll,
  } = usePhase2Data();
  const [live, setLive] = useState(() => dbPhase2.getPlatformLiveCounters());

  const activeLive = live.totalDonationAmount >= hookLiveCounters.totalDonationAmount ? live : hookLiveCounters;

  const projects = allProjects.filter(
    (p) => !p.deleted_at && p.is_visible !== false && (p.completion_rate > 0 || p.impact_summary)
  );

  const handleConfirmedPayment = () => {
    setLive(dbPhase2.getPlatformLiveCounters());
    refreshAll();
  };

  return (
    <div className="min-h-screen bg-slate-50 py-12 text-right" dir="rtl">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button onClick={() => onNavigate('/')} className="hover:text-blue-700 cursor-pointer">
            الرئيسية
          </button>
          <span>/</span>
          <span className="text-slate-900 font-bold">أثر تبرعك وقصص الأثر</span>
        </div>

        {/* Hero Header */}
        <div className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] rounded-3xl p-8 sm:p-12 text-white shadow-lg relative overflow-hidden">
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-300 text-xs font-bold mb-3 border border-white/10">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>الشفافية المطلقة ومصداقية الأثر</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-black mb-3">أثر تبرعك وقصص الأثر</h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed mb-6">
              نعرض هنا حصراً قصص الأثر والنتائج الموثقة ميدانياً والمصرّح بنشرها رسمياً، حيث يتحول كل مساهمة وعطاء إلى تحول ملموس في حياة المستفيدين.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 backdrop-blur-xs">
                إجمالي التبرعات الموثقة والمعتمدة: {activeLive.totalDonationAmount.toLocaleString('ar-SA')} ر.س
              </span>

              <button
                onClick={() => setShowConfirmModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>تأكيد الدفع / إشعار تحويل مساهمة</span>
              </button>
            </div>
            <p className="text-[11px] text-blue-200 mt-3">
              * ضوابط الاعتماد: لا تُنشر أي قصة أثر أو رقم مالي في الواجهة العامة إلا بعد التحقق الميداني وتصريح الموافقة من المستفيد أو الجهة الشريكة.
            </p>
          </div>
        </div>

        {/* Section 1: قصص الأثر الموثقة (Impact Stories) */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0956e8] text-amber-300 flex items-center justify-center shadow-xs">
                <HeartHandshake className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">قصص الأثر الموثقة</h2>
                <p className="text-xs text-slate-500">
                  شهادات حقيقية موثقة ميدانياً ومعتمدة للنشر العام من سجل تقارير الأثر
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/impact-makers')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-300 text-xs font-bold text-blue-700 transition cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 text-amber-500" />
              <span>استعراض صنّاع الأثر</span>
            </button>
          </div>

          {publishedImpactStories.length === 0 ? (
            <EmptyState
              icon={HeartHandshake}
              title="قصص الأثر قيد التوثيق والمراجعة الميدانية"
              description="تخضع جميع قصص الأثر للتحقق الميداني واستيفاء تصاريح الموافقة على النشر قبل عرضها للجمهور حفاظاً على المصداقية وخصوصية المستفيدين."
              actionText="تصفح المبادرات وصنّاع الأثر"
              onAction={() => onNavigate('/impact-makers')}
              className="bg-white py-14"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {publishedImpactStories.map((story) => {
                const safeImg = sanitizeSafeFileUrl(story.image_url);
                const maker = impactMakers.find((m) => m.id === story.impact_maker_id);
                const project = allProjects.find((p) => p.id === story.project_id);
                return (
                  <article
                    key={story.id}
                    className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="h-1.5 w-full bg-gradient-to-l from-[#0956e8] to-[#c59b27]" />
                      {safeImg && (
                        <img
                          src={safeImg}
                          alt={story.title}
                          loading="lazy"
                          className="w-full h-44 object-cover border-b border-slate-100"
                        />
                      )}
                      <div className="p-6 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>قصة موثقة ومصرّح بنشرها</span>
                          </span>
                          {story.satisfaction_rate !== null && story.satisfaction_rate !== undefined && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg">
                              <Sparkles className="w-3 h-3" />
                              <span>رضا {story.satisfaction_rate}%</span>
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-black text-slate-900 leading-snug">{story.title}</h3>

                        <p className="text-xs text-slate-600 leading-relaxed">
                          <RichTextTokens
                            text={story.story_text || story.summary}
                            onNavigate={onNavigate}
                            variant="light"
                          />
                        </p>

                        {(maker || project) && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {maker && (
                              <button
                                type="button"
                                onClick={() => onNavigate('/impact-makers')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 hover:bg-blue-100 text-[11px] font-bold cursor-pointer"
                              >
                                <Award className="w-3 h-3 text-amber-500" />
                                <span>{maker.name}</span>
                              </button>
                            )}
                            {project && (
                              <button
                                type="button"
                                onClick={() => onNavigate('/projects')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                              >
                                <span>مشروع: {project.title}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>
                          {story.beneficiary_name
                            ? `${story.beneficiary_name} (${Number(story.beneficiaries_count || 0).toLocaleString('ar-SA')} مستفيد)`
                            : `${Number(story.beneficiaries_count || 0).toLocaleString('ar-SA')} مستفيد`}
                        </span>
                      </span>
                      {story.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>{story.location}</span>
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: المشاريع ذات الأثر المحقق */}
        <section className="space-y-6">
          <h2 className="text-lg font-black text-slate-900">المشاريع ذات الأثر المحقق</h2>

          {projects.length === 0 ? (
            <EmptyState
              icon={Award}
              title="تقارير مشاريع الأثر قيد التدقيق الميداني"
              description="تخضع كافة مخرجات المشاريع لعمليات التوثيق والتحقق الميداني والمالي الصارم قبل اعتمادها ونشرها في سجل أثر التبرعات."
              actionText="العودة للصفحة الرئيسية"
              onAction={() => onNavigate('/')}
              className="bg-white py-16"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {projects.map((p) => (
                <div key={p.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg">
                      مشروع: {p.title}
                    </span>
                    <span className="text-xs tabular-nums font-bold text-emerald-700">
                      إنجاز: {p.completion_rate}%
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {p.impact_summary || p.description}
                  </p>

                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px]">المستفيدون المباشرون:</span>
                      <strong className="text-slate-800">{p.beneficiary_group}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">الموقع:</span>
                      <strong className="text-slate-800">{p.location}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* نافذة تأكيد الدفع للمتبرعين والمساهمين */}
      <PaymentConfirmationModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirmed={handleConfirmedPayment}
      />
    </div>
  );
};
