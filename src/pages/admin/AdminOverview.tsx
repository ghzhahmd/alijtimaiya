/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * لوحة المعلومات الرئيسية (Overview) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React from 'react';
import {
  FileText,
  Image,
  FolderTree,
  History,
  Database,
  ArrowUpLeft,
  Plus,
  Upload,
  Settings,
  Sparkles,
  BarChart2,
  Activity,
  FileSpreadsheet,
  FolderKanban,
  HeartHandshake,
  Award,
  Zap,
} from 'lucide-react';
import { dbService } from '../../services/db';
import { dbPhase2 } from '../../services/db_phase2';
import { getStoredSupabaseConfig } from '../../services/supabase';
import { AdminTab } from './AdminLayout';

interface AdminOverviewProps {
  onNavigateTab: (tab: AdminTab) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({ onNavigateTab }) => {
  const pages = dbService.getPages();
  const publishedPages = pages.filter((p) => p.status === 'published');
  const media = dbService.getMedia();
  const categories = dbService.getCategories();
  const auditLogs = dbService.getAuditLogs();
  const supabaseConfig = getStoredSupabaseConfig();

  const projects = dbPhase2.getProjects();
  const campaigns = dbPhase2.getCampaigns();
  const donations = dbPhase2.getDonations();
  const volunteers = dbPhase2.getVolunteerApplications();
  const liveCounters = dbPhase2.getPlatformLiveCounters();

  const statCards = [
    {
      title: 'المشاريع والبرامج المعتمدة',
      value: projects.length,
      sub: `${projects.filter((p) => p.status === 'ongoing').length} قيد التنفيذ الميداني`,
      icon: FolderKanban,
      color: 'text-blue-600 bg-blue-50 border-blue-200',
      tab: 'projects' as AdminTab,
    },
    {
      title: 'الحملات الاجتماعية النشطة',
      value: campaigns.length,
      sub: `${campaigns.filter((c) => c.status === 'active').length} حملات معتمدة ومفتوحة`,
      icon: HeartHandshake,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      tab: 'campaigns' as AdminTab,
    },
    {
      title: 'طلبات وساعات التطوع',
      value: volunteers.length,
      sub: `${liveCounters.totalVolunteerHours} ساعة موثقة في الميدان`,
      icon: Award,
      color: 'text-purple-600 bg-purple-50 border-purple-200',
      tab: 'volunteers' as AdminTab,
    },
    {
      title: 'سجل العمليات والتدقيق',
      value: auditLogs.length,
      sub: 'عملية مسجلة ومؤرخة بالكامل',
      icon: History,
      color: 'text-amber-600 bg-amber-50 border-amber-200',
      tab: 'audit' as AdminTab,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-[#0956e8] via-[#0742b5] to-[#06328a] rounded-3xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10">
          <h2 className="text-2xl sm:text-3xl font-black mb-2">منصة الاجتماعية</h2>
          <p className="text-amber-300 text-sm font-semibold max-w-2xl">
            حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.
          </p>
        </div>
      </div>

      {/* Real Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              onClick={() => onNavigateTab(stat.tab)}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-600">{stat.title}</span>
                <div className={`p-2 rounded-xl border ${stat.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 tabular-nums">{stat.value}</div>
              <p className="text-[11px] text-slate-500 mt-1">{stat.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Supabase Connection Status Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 border border-blue-100">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">حالة قاعدة البيانات (Supabase / PostgreSQL)</h3>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  supabaseConfig.isEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-blue-100 text-blue-800'
                }`}
              >
                {supabaseConfig.isEnabled ? 'متصل بسيرفر Supabase السحابي' : 'متصل بالتخزين المحلي المستقر (Local Schema)'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              جميع الجداول الـ 17 وعلاقاتها وسياسات الأمان RLS مطبقة وجاهزة للتكامل الفوري.
            </p>
          </div>
        </div>
        <button
          onClick={() => onNavigateTab('settings')}
          className="px-4 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors shrink-0 cursor-pointer"
        >
          إعدادات الربط والـ SQL
        </button>
      </div>

      {/* Two Column Grid: Shortcuts & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Actions (1 col) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">إجراءات سريعة وميزات ذكية</h3>
          <div className="space-y-2">
            <button
              onClick={() => onNavigateTab('assistant')}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-gradient-to-l from-blue-50 to-indigo-50/70 hover:from-blue-100 hover:to-indigo-100 text-blue-900 border border-blue-200/80 text-xs font-bold transition-colors cursor-pointer group"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-700" />
                <span>مساعد الاجتماعية الذكي</span>
              </span>
              <ArrowUpLeft className="w-4 h-4 text-blue-600 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              onClick={() => onNavigateTab('smart-reports')}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer group"
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>صانع التقرير المؤسسي الذكي</span>
              </span>
              <ArrowUpLeft className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
            </button>

            <button
              onClick={() => onNavigateTab('platform-health')}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer group"
            >
              <span className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-purple-600" />
                <span>فحص صحة المنصة والبيانات</span>
              </span>
              <ArrowUpLeft className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
            </button>

            <button
              onClick={() => onNavigateTab('projects')}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer group"
            >
              <span className="flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-blue-600" />
                <span>إدارة المشاريع والبرامج</span>
              </span>
              <ArrowUpLeft className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
            </button>

            <button
              onClick={() => onNavigateTab('settings')}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer group"
            >
              <span className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-amber-600" />
                <span>إعدادات النظام والـ SQL</span>
              </span>
              <ArrowUpLeft className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
            </button>
          </div>
        </div>

        {/* Recent Audit Operations (2 cols) */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">أحدث العمليات في سجل التدقيق</h3>
            <button
              onClick={() => onNavigateTab('audit')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800"
            >
              عرض السجل الكامل
            </button>
          </div>

          <div className="space-y-2.5">
            {auditLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-800">{log.entity_name || log.entity_type}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500 font-medium">{log.action}</span>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400 font-mono" dir="ltr">
                  {new Date(log.created_at).toLocaleTimeString('ar-SA')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
