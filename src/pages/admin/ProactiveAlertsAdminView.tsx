/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مركز التنبيهات الذكية ومؤشر أثر الاجتماعية - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميثاق: تنبيهات مبنية حصراً على السجلات الفعلية دون أي تنبيهات وهمية، ومؤشر أثر معتمد وموثق.
 */

import React, { useState, useEffect } from 'react';
import {
  Bell,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Award,
  Clock,
  ArrowLeft,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { proactiveIntel } from '../../services/proactive_intel';
import { dbPhase2 } from '../../services/db_phase2';
import { ImpactIndexScore, ProactiveAlert } from '../../types/phase3';
import { EmptyState } from '../../components/EmptyState';

interface ProactiveAlertsAdminViewProps {
  onNavigateTab?: (tab: any) => void;
}

export const ProactiveAlertsAdminView: React.FC<ProactiveAlertsAdminViewProps> = ({ onNavigateTab }) => {
  const [alerts, setAlerts] = useState<ProactiveAlert[]>([]);
  const [impactIndex, setImpactIndex] = useState<ImpactIndexScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDismissed, setShowDismissed] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    void loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      await dbPhase2.syncAllFromSupabase().catch(() => {});
      const syncedAlerts = await proactiveIntel.syncDetectedAlertsAsync();
      const score = proactiveIntel.calculateImpactIndex();
      setAlerts(syncedAlerts);
      setImpactIndex(score);
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = async (alert: ProactiveAlert) => {
    setAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, is_dismissed: true } : a)));
    const { syncedToCloud } = await dbPhase2.dismissProactiveAlertAsync(alert);
    setSyncNotice(
      syncedToCloud
        ? { text: 'تمت أرشفة التنبيه وحفظ حالته في السحابة.' }
        : { text: 'تمت أرشفة التنبيه محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
    );
  };

  const handleReopen = async (alert: ProactiveAlert) => {
    setAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, is_dismissed: false } : a)));
    const { syncedToCloud } = await dbPhase2.reopenProactiveAlertAsync(alert);
    setSyncNotice(
      syncedToCloud
        ? { text: 'تمت إعادة تفعيل التنبيه ومزامنته مع السحابة.' }
        : { text: 'تمت إعادة التفعيل محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
    );
  };

  const activeAlerts = alerts.filter((a) => !a.is_dismissed);
  const dismissedAlerts = alerts.filter((a) => a.is_dismissed);
  const visibleAlerts = showDismissed ? dismissedAlerts : activeAlerts;

  return (
    <div className="space-y-8 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
              <Bell className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">مركز التنبيهات الذكية ومؤشر الأثر</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            الذكاء الاستباقي لكشف المشاريع المتعثرة، المهام المتأخرة، واحتساب مؤشر الأثر الفعلي.
          </p>
        </div>

        <button
          onClick={loadData}
          className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>إعادة فحص السجلات</span>
        </button>
      </div>

      {syncNotice && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold ${
            syncNotice.isError
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {syncNotice.text}
        </div>
      )}

      {/* 1. مؤشر أثر الاجتماعية (Al-Ijtima'iyah Impact Index) */}
      {impactIndex && (
        <div className="bg-gradient-to-r from-[#0956e8] via-[#0742b5] to-[#06328a] rounded-3xl p-6 sm:p-8 text-white shadow-lg space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold text-amber-300 uppercase tracking-widest block mb-1">
                المقياس المؤسسي المركب
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-white">مؤشر أثر الاجتماعية</h3>
              <p className="text-xs text-blue-100 mt-1 max-w-xl leading-relaxed">
                {impactIndex.statusMessage}
              </p>
            </div>

            <div className="bg-white/10 p-5 rounded-2xl border border-white/15 text-center min-w-32">
              <span className="text-[10px] text-blue-100 block mb-1">الدرجة المعتمدة</span>
              {impactIndex.isDataSufficient ? (
                <div className="text-3xl sm:text-4xl font-black text-amber-300 font-mono">
                  {impactIndex.overallScore} <span className="text-sm text-white/70">/ 100</span>
                </div>
              ) : (
                <span className="text-xs font-bold text-amber-200 bg-amber-950/60 px-2 py-1 rounded-md block">
                  غير مكتمل البيانات
                </span>
              )}
            </div>
          </div>

          {impactIndex.isDataSufficient && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-white/10">
              <div className="bg-white/5 p-4 rounded-xl text-center">
                <span className="text-[11px] text-blue-100 block mb-1">نسبة إنجاز المشاريع</span>
                <strong className="text-lg font-black text-white font-mono">
                  {impactIndex.breakdown.completionRate}%
                </strong>
              </div>
              <div className="bg-white/5 p-4 rounded-xl text-center">
                <span className="text-[11px] text-blue-100 block mb-1">حجم النشاط الميداني</span>
                <strong className="text-lg font-black text-emerald-300 font-mono">
                  {impactIndex.breakdown.activityVolume}%
                </strong>
              </div>
              <div className="bg-white/5 p-4 rounded-xl text-center">
                <span className="text-[11px] text-blue-100 block mb-1">سرعة الاستجابة</span>
                <strong className="text-lg font-black text-amber-300 font-mono">
                  {impactIndex.breakdown.responseSpeed !== null
                    ? `${impactIndex.breakdown.responseSpeed}%`
                    : 'غير مقاس'}
                </strong>
              </div>
              <div className="bg-white/5 p-4 rounded-xl text-center">
                <span className="text-[11px] text-blue-100 block mb-1">الاستدامة والشراكات</span>
                <strong className="text-lg font-black text-purple-300 font-mono">
                  {impactIndex.breakdown.sustainability}%
                </strong>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. التنبيهات الذكية الاستباقية */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-slate-900">
            {showDismissed
              ? `التنبيهات المؤرشفة / المتجاهلة (${dismissedAlerts.length})`
              : `التنبيهات الميدانية والتشغيلية المكتشفة (${activeAlerts.length})`}
          </h3>
          <div className="flex items-center gap-2">
            {dismissedAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowDismissed((v) => !v)}
                className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                {showDismissed ? `العودة للتنبيهات النشطة (${activeAlerts.length})` : `عرض المؤرشفة (${dismissedAlerts.length})`}
              </button>
            )}
            <span className="text-xs text-slate-400">
              كشف فوري استباقي خالي من التنبيهات العشوائية
            </span>
          </div>
        </div>

        {visibleAlerts.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={showDismissed ? 'لا توجد تنبيهات مؤرشفة' : 'لا توجد تنبيهات تشغيلية حرجة حالياً'}
            description="كافة المشاريع والحملات والمهام الميدانية تسير وفق الجداول المعتمدة دون رصد أي تعثر."
            className="bg-white py-12"
          />
        ) : (
          <div className="space-y-3">
            {visibleAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-5 rounded-2xl border transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                  alert.severity === 'critical'
                    ? 'bg-rose-50/70 border-rose-200'
                    : alert.severity === 'warning'
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-blue-50/70 border-blue-200'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      alert.severity === 'critical'
                        ? 'bg-rose-600 text-white'
                        : alert.severity === 'warning'
                        ? 'bg-amber-600 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {alert.severity === 'critical' ? (
                      <AlertCircle className="w-5 h-5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5" />
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="text-sm font-bold text-slate-900">{alert.title}</h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          alert.severity === 'critical'
                            ? 'bg-rose-100 text-rose-800'
                            : alert.severity === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {alert.severity === 'critical'
                          ? 'حرج'
                          : alert.severity === 'warning'
                          ? 'تنبيه'
                          : 'إشعار'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                      {alert.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  {onNavigateTab && (
                    <button
                      onClick={() => {
                        const tab = alert.action_url.replace('/admin/', '');
                        onNavigateTab(tab);
                      }}
                      className="px-4 py-2 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <span>{alert.action_label}</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {alert.is_dismissed ? (
                    <button
                      onClick={() => handleReopen(alert)}
                      className="px-3 py-2 text-xs font-bold text-blue-700 hover:text-blue-800 bg-white hover:bg-blue-50 rounded-xl border border-blue-200 transition cursor-pointer"
                    >
                      إعادة تفعيل
                    </button>
                  ) : (
                    <button
                      onClick={() => handleDismiss(alert)}
                      className="px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-700 bg-white/70 hover:bg-white rounded-xl border border-slate-200 transition cursor-pointer"
                    >
                      تجاهل
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
