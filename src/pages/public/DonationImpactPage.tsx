/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * صفحة أثر تبرعك - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import { HeartHandshake, Award, ShieldCheck, ArrowLeft, FileText, CheckCircle2, UploadCloud } from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { EmptyState } from '../../components/EmptyState';
import { PaymentConfirmationModal } from '../../components/PaymentConfirmationModal';

interface DonationImpactPageProps {
  onNavigate: (path: string) => void;
}

export const DonationImpactPage: React.FC<DonationImpactPageProps> = ({ onNavigate }) => {
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [live, setLive] = useState(() => dbPhase2.getPlatformLiveCounters());
  const projects = dbPhase2
    .getProjects()
    .filter((p) => !p.deleted_at && p.is_visible !== false && (p.completion_rate > 0 || p.impact_summary));

  const handleConfirmedPayment = () => {
    setLive(dbPhase2.getPlatformLiveCounters());
  };

  return (
    <div className="min-h-screen bg-slate-50 py-12 text-right">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-6">
          <button onClick={() => onNavigate('/')} className="hover:text-blue-700">
            الرئيسية
          </button>
          <span>/</span>
          <span className="text-slate-900 font-bold">أثر تبرعك</span>
        </div>

        {/* Hero Header */}
        <div className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] rounded-3xl p-8 sm:p-12 text-white mb-10 shadow-lg relative overflow-hidden">
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-300 text-xs font-bold mb-3 border border-white/10">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>الشفافية المطلقة ومصداقية الأثر</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-black mb-3">أثر تبرعك</h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed mb-6">
              نعرض هنا فقط النتائج الموثقة فعلياً على أرض الواقع، حيث يتحول كل ريال إلى أثر ملموس في بناء الإنسان وتمكين المجتمع.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 backdrop-blur-xs">
                إجمالي التبرعات الموثقة والمعتمدة: {live.totalDonationAmount.toLocaleString('ar-SA')} ر.س
              </span>

              {/* زر تأكيد الدفع للمتبرعين والمساهمين */}
              <button
                onClick={() => setShowConfirmModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>تأكيد الدفع / إشعار تحويل مساهمة</span>
              </button>
            </div>
            <p className="text-[11px] text-blue-200 mt-3">
              * ميزة الحماية ومنع التلاعب: لا يُعتمد أي مبلغ في الإحصائيات العامة إلا بعد مراجعته ومطابقته بدقة من قِبل الإدارة المخولة.
            </p>
          </div>
        </div>

        {/* Impact List */}
        <div className="space-y-6">
          <h2 className="text-lg font-black text-slate-900">المشاريع ذات الأثر المحقق</h2>

          {projects.length === 0 ? (
            <EmptyState
              icon={Award}
              title="تقارير الأثر قيد التدقيق الميداني"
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
        </div>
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
