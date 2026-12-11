/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مركز صحة المنصة وجودة البيانات - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Server,
  Database,
  HardDrive,
  Cpu,
  RefreshCw,
  Layers,
  ArrowLeft,
  ShieldCheck,
  FileSearch,
} from 'lucide-react';
import { proactiveIntel } from '../../services/proactive_intel';
import { DataQualityIssue, ServiceHealthStatus } from '../../types/phase3';

export const PlatformHealthAdminView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'health' | 'data_quality'>('health');
  const [services, setServices] = useState<ServiceHealthStatus[]>([]);
  const [issues, setIssues] = useState<DataQualityIssue[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const loadStatusSafe = async () => {
      setLoading(true);
      const s = await proactiveIntel.checkPlatformHealth();
      const q = proactiveIntel.auditDataQuality();
      if (isMounted) {
        setServices(s);
        setIssues(q);
        setLoading(false);
      }
    };
    loadStatusSafe();
    return () => {
      isMounted = false;
    };
  }, []);

  const loadStatus = async () => {
    setLoading(true);
    const s = await proactiveIntel.checkPlatformHealth();
    const q = proactiveIntel.auditDataQuality();
    setServices(s);
    setIssues(q);
    setLoading(false);
  };

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
              <Activity className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">صحة المنصة وجودة البيانات</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            مراقبة توافر الخدمات السحابية، زمن الاستجابة، وتدقيق سلامة السجلات والمؤشرات الميدانية.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setActiveTab('health')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'health' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              صحة الخدمات ({services.length})
            </button>
            <button
              onClick={() => setActiveTab('data_quality')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'data_quality' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              جودة البيانات ({issues.length})
            </button>
          </div>

          <button
            onClick={loadStatus}
            className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-slate-900 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tab 1: صحة الخدمات */}
      {activeTab === 'health' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.map((srv, idx) => (
              <div
                key={idx}
                className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4 hover:shadow-md transition"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                        srv.status === 'operational'
                          ? 'bg-emerald-50 text-emerald-700'
                          : srv.status === 'unknown'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {srv.service === 'database' ? (
                        <Database className="w-5 h-5" />
                      ) : srv.service === 'ai_engine' ? (
                        <Cpu className="w-5 h-5" />
                      ) : srv.service === 'storage' ? (
                        <HardDrive className="w-5 h-5" />
                      ) : (
                        <Server className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{srv.label}</h4>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {typeof srv.latencyMs === 'number'
                          ? `زمن الاستجابة المقاس: ${srv.latencyMs}ms`
                          : srv.service === 'offline_sync'
                            ? 'فحص قدرة المتصفح المحلي'
                            : 'بدون نقطة قياس آلية مباشرة'}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${
                      srv.status === 'operational'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : srv.status === 'unknown'
                          ? 'bg-slate-100 text-slate-700 border border-slate-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        srv.status === 'operational'
                          ? 'bg-emerald-500'
                          : srv.status === 'unknown'
                            ? 'bg-slate-400'
                            : 'bg-amber-500'
                      }`}
                    />
                    <span>
                      {srv.status === 'operational'
                        ? 'نشط ويعمل'
                        : srv.status === 'unknown'
                          ? 'غير مفحوص تلقائياً'
                          : 'متعذر / غير مكتمل'}
                    </span>
                  </span>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-100 leading-relaxed">
                  {srv.details}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: جودة البيانات */}
      {activeTab === 'data_quality' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              الملاحظات المكتشفة لسلامة واكتمال السجلات ({issues.length})
            </h3>
            <span className="text-xs text-slate-500">
              تدقيق تلقائي للحد من الحقول الفارغة أو المؤشرات غير الموثقة
            </span>
          </div>

          {issues.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h4 className="text-base font-bold text-slate-900">كافة السجلات والبيانات مكتملة</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                لم يتم رصد أي حقول ناقصة أو مكررة في جداول المشاريع والحملات والشركاء المعتمدة.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {issues.map((issue) => (
                <div
                  key={issue.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                      <FileSearch className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-slate-900">
                          {issue.record_title} ({issue.table})
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {issue.issue_type === 'missing_fields'
                            ? 'حقول ناقصة'
                            : issue.issue_type === 'incomplete_metric'
                            ? 'مؤشر غير مكتمل'
                            : 'تكرار'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{issue.description}</p>
                      <span className="text-[11px] font-bold text-blue-700 block mt-1">
                        الإجراء المقترح: {issue.suggested_action}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
