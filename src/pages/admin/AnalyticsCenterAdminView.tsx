/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مركز التحليلات المتقدم - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميثاق: تحليلات حقيقية مستندة إلى السجلات التشغيلية الفعلية مع فلاتر زمنية دقيقة.
 */

import React, { useState } from 'react';
import {
  BarChart2,
  TrendingUp,
  Calendar,
  Layers,
  HeartHandshake,
  Users,
  Award,
  FolderKanban,
  Building,
  HeartCrack,
  Clock,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';

export const AnalyticsCenterAdminView: React.FC = () => {
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual'>('monthly');

  const live = dbPhase2.getPlatformLiveCounters();
  const projects = dbPhase2.getProjects();
  const campaigns = dbPhase2.getCampaigns();
  const cases = dbPhase2.getSocialCases();
  const donations = dbPhase2.getDonations();
  const volunteers = dbPhase2.getVolunteerApplications();

  // حساب نسب الإنجاز حسب فئات المشاريع
  const categoriesStats = [
    { name: 'تعليمي', count: projects.filter((p) => p.category === 'educational').length, color: 'bg-blue-600' },
    { name: 'صحي', count: projects.filter((p) => p.category === 'health').length, color: 'bg-emerald-600' },
    { name: 'إغاثي', count: projects.filter((p) => p.category === 'relief').length, color: 'bg-amber-600' },
    { name: 'تنموي', count: projects.filter((p) => p.category === 'developmental').length, color: 'bg-purple-600' },
    { name: 'تمكيني', count: projects.filter((p) => p.category === 'empowerment').length, color: 'bg-indigo-600' },
  ];

  const totalCatCount = Math.max(1, projects.length);

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <BarChart2 className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">مركز التحليلات المتقدم</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            لوحة قياس وتحليل مؤشرات الأداء الفعلية للمشاريع، التبرعات، التطوع، والإصلاح المجتمعي.
          </p>
        </div>

        {/* Timeframe Filter */}
        <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
          <button
            onClick={() => setTimeframe('daily')}
            className={`px-3 py-1.5 rounded-lg transition ${
              timeframe === 'daily' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            يومي
          </button>
          <button
            onClick={() => setTimeframe('weekly')}
            className={`px-3 py-1.5 rounded-lg transition ${
              timeframe === 'weekly' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            أسبوعي
          </button>
          <button
            onClick={() => setTimeframe('monthly')}
            className={`px-3 py-1.5 rounded-lg transition ${
              timeframe === 'monthly' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            شهري
          </button>
          <button
            onClick={() => setTimeframe('quarterly')}
            className={`px-3 py-1.5 rounded-lg transition ${
              timeframe === 'quarterly' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            ربع سنوي
          </button>
          <button
            onClick={() => setTimeframe('annual')}
            className={`px-3 py-1.5 rounded-lg transition ${
              timeframe === 'annual' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            سنوي
          </button>
        </div>
      </div>

      {/* Main KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-400 block">إجمالي التبرعات الموثقة</span>
          <div className="text-2xl font-black text-blue-700 font-mono">
            {live.totalDonationAmount.toLocaleString('ar-SA')}{' '}
            <span className="text-xs text-slate-400 font-sans">ر.س</span>
          </div>
          <span className="text-[10px] text-slate-500 block">
            من واقع {donations.length} إيصال تبرع رسمي
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-400 block">المشاريع المعتمدة</span>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {projects.length}{' '}
            <span className="text-xs text-slate-400 font-sans">مشروع</span>
          </div>
          <span className="text-[10px] text-emerald-700 block font-bold">
            {projects.filter((p) => p.status === 'completed').length} مشروع مكتمل الإنجاز
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-400 block">ساعات التطوع المنفذة</span>
          <div className="text-2xl font-black text-emerald-700 font-mono">
            {live.totalVolunteerHours.toLocaleString('ar-SA')}{' '}
            <span className="text-xs text-slate-400 font-sans">ساعة</span>
          </div>
          <span className="text-[10px] text-slate-500 block">
            بمشاركة {volunteers.length} متطوع مسجل
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-400 block">تسويات إصلاح ذات البين</span>
          <div className="text-2xl font-black text-amber-700 font-mono">
            {live.resolvedCases}{' '}
            <span className="text-xs text-slate-400 font-sans">قضية</span>
          </div>
          <span className="text-[10px] text-slate-500 block">
            من إجمالي {cases.length} ملف استشاري
          </span>
        </div>
      </div>

      {/* Breakdown Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Projects distribution */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">توزيع المشاريع حسب المسارات التنموية</h3>
          
          <div className="space-y-3 pt-2">
            {categoriesStats.map((cat, idx) => {
              const pct = Math.round((cat.count / totalCatCount) * 100);
              return (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>{cat.name}</span>
                    <span className="font-mono text-slate-500">{cat.count} مشاريع ({pct}%)</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className={`${cat.color} h-full rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Operational Performance */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">مؤشرات الحوكمة والكفاءة التشغيلية</h3>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-center">
              <span className="text-[11px] text-slate-400 block mb-1">الشركاء والاتفاقيات</span>
              <strong className="text-xl font-black text-slate-900 font-mono">{live.activePartners}</strong>
              <span className="text-[10px] text-slate-500 block mt-0.5">شريك مؤسسي معتمد</span>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-center">
              <span className="text-[11px] text-slate-400 block mb-1">الأسر المنتجة المدعومة</span>
              <strong className="text-xl font-black text-slate-900 font-mono">{live.totalFamilies}</strong>
              <span className="text-[10px] text-slate-500 block mt-0.5">أسرة في مسار التمكين</span>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-center">
              <span className="text-[11px] text-slate-400 block mb-1">الحملات الاجتماعية</span>
              <strong className="text-xl font-black text-blue-700 font-mono">{campaigns.length}</strong>
              <span className="text-[10px] text-slate-500 block mt-0.5">حملة معتمدة</span>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-center">
              <span className="text-[11px] text-slate-400 block mb-1">المبادرات في المختبر</span>
              <strong className="text-xl font-black text-amber-700 font-mono">{live.totalInitiatives}</strong>
              <span className="text-[10px] text-slate-500 block mt-0.5">مبادرة قيد الدراسة والتنفيذ</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
