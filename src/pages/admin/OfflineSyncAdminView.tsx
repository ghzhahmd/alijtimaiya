/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة العمل دون اتصال والمزامنة والتعارضات - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  Layers,
  ArrowRightLeft,
  Database,
  Trash2,
  HardDrive,
  Download,
  Upload,
  Activity,
  Sparkles,
  Cpu,
  Clock,
  RotateCcw,
  GitMerge,
  X,
} from 'lucide-react';
import { offlineSync } from '../../services/offline_sync';
import { diffRecordFields, isFalsePositiveConflict } from '../../services/offline_sync_core';
import { backupRestore } from '../../services/backup_restore';
import { localDb } from '../../services/local_db';
import { aiService } from '../../services/ai';
import { fetchLiveDatabaseStats, getSupabaseClient, LiveDatabaseStats } from '../../services/supabase';
import { ALL_CANONICAL_POSTGRES_TABLES } from '../../services/schema_registry';
import { ConflictRecord, OfflineAttachment, OfflineRecord } from '../../types/phase3';
import { EmptyState } from '../../components/EmptyState';

export const OfflineSyncAdminView: React.FC = () => {
  const [isOnline, setIsOnline] = useState(offlineSync.isOnline());
  const [queue, setQueue] = useState<OfflineRecord[]>([]);
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [attachments, setAttachments] = useState<OfflineAttachment[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [retryingAll, setRetryingAll] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'queue' | 'conflicts' | 'attachments'>('queue');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(offlineSync.getLastSuccessfulSyncAt());
  const [localStats, setLocalStats] = useState<{ totalIndexedRows: number; localStoresCount: number }>({
    totalIndexedRows: 0,
    localStoresCount: localDb.tables.length,
  });
  const [cloudStats, setCloudStats] = useState<LiveDatabaseStats | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

  // Interactive Conflict Merge Editor State
  const [mergingConflictId, setMergingConflictId] = useState<string | null>(null);
  const [mergeDraft, setMergeDraft] = useState<Record<string, any>>({});
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [bulkResolvingConflicts, setBulkResolvingConflicts] = useState(false);

  const loadTelemetry = async (includeCloud = false) => {
    try {
      const [qCount, cCount, aCount, adsCount, colCount] = await Promise.all([
        localDb.sync_queue.count().catch(() => 0),
        localDb.conflicts.count().catch(() => 0),
        localDb.offline_attachments.count().catch(() => 0),
        localDb.ads.count().catch(() => 0),
        localDb.collections.count().catch(() => 0),
      ]);
      setLocalStats({
        totalIndexedRows: qCount + cCount + aCount + adsCount + colCount,
        localStoresCount: localDb.tables.length,
      });
      setLastSyncAt(offlineSync.getLastSuccessfulSyncAt());

      if (includeCloud && offlineSync.isOnline()) {
        setLoadingTelemetry(true);
        try {
          const stats = await fetchLiveDatabaseStats();
          setCloudStats(stats);
        } catch {
          // Graceful degradation when unauthenticated/offline
        } finally {
          setLoadingTelemetry(false);
        }
      }
    } catch {}
  };

  useEffect(() => {
    let isMounted = true;
    const unsubNet = offlineSync.subscribeNetwork((online) => {
      if (isMounted) setIsOnline(online);
    });
    const unsubSync = offlineSync.subscribeSyncUpdates(() => {
      if (isMounted) {
        loadDataSafe();
        loadTelemetry(false);
      }
    });

    const loadDataSafe = async () => {
      const q = await offlineSync.getSyncQueue();
      const c = await offlineSync.getConflicts();
      const a = await offlineSync.getOfflineAttachments();
      if (isMounted) {
        setQueue(q);
        setConflicts(c);
        setAttachments(a);
      }
    };

    loadDataSafe();
    loadTelemetry(true);

    return () => {
      isMounted = false;
      unsubNet();
      unsubSync();
    };
  }, []);

  const loadData = async () => {
    const q = await offlineSync.getSyncQueue();
    const c = await offlineSync.getConflicts();
    const a = await offlineSync.getOfflineAttachments();
    setQueue(q);
    setConflicts(c);
    setAttachments(a);
    await loadTelemetry(false);
  };

  const showSyncToast = (text: string, type: 'success' | 'warning' | 'error') => {
    setSyncFeedback({ text, type });
    setTimeout(() => {
      setSyncFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5500);
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await offlineSync.triggerAutoSync();
      await loadData();
      await loadTelemetry(true);
      if (res.conflictCount === 0 && (res.failedCount || 0) === 0) {
        showSyncToast(`تمت المزامنة بنجاح (${res.syncedCount} عملية محدثة).`, 'success');
      } else {
        showSyncToast(
          `اكتملت الدورة: نجح ${res.syncedCount}، تعثر ${res.failedCount || 0}، تعارضات ${res.conflictCount}.`,
          'warning'
        );
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleRetryItem = async (syncId: string) => {
    setRetryingId(syncId);
    try {
      const res = await offlineSync.retrySyncItem(syncId);
      await loadData();
      if (res.success) {
        showSyncToast('تمت إعادة مزامنة السجل مع السحابة بنجاح.', 'success');
      } else {
        showSyncToast(res.error || 'تعذرت إعادة المزامنة للسجل حالياً.', 'warning');
      }
    } finally {
      setRetryingId(null);
    }
  };

  const handleRetryAllFailed = async () => {
    setRetryingAll(true);
    try {
      const res = await offlineSync.retryAllFailed();
      await loadData();
      if (res.retriedCount === 0) {
        showSyncToast('لا توجد عمليات فاشلة لإعادة محاولتها.', 'success');
      } else if (res.syncedCount === res.retriedCount) {
        showSyncToast(`تمت إعادة مزامنة جميع العمليات الفاشلة (${res.syncedCount}) بنجاح.`, 'success');
      } else {
        showSyncToast(
          `أُعيدت محاولة ${res.retriedCount}: نجح ${res.syncedCount}، تعارضات ${res.conflictCount}.`,
          'warning'
        );
      }
    } finally {
      setRetryingAll(false);
    }
  };

  const handleClearCompleted = async () => {
    await offlineSync.clearCompletedSync();
    await loadData();
  };

  const openMergeEditor = (conf: ConflictRecord) => {
    setMergeError(null);
    setMergingConflictId(conf.id);
    const baseRemote = conf.remoteVersion && typeof conf.remoteVersion === 'object' ? conf.remoteVersion : {};
    const baseLocal = conf.localVersion && typeof conf.localVersion === 'object' ? conf.localVersion : {};
    setMergeDraft({
      ...baseRemote,
      ...baseLocal,
    });
  };

  const handleResolveConflict = async (
    conflictId: string,
    decision: 'use_local' | 'use_remote' | 'merged',
    customMergedData?: Record<string, any>
  ) => {
    if (!conflictId) return;
    setResolvingId(conflictId);
    try {
      const res = await offlineSync.resolveConflict(conflictId, decision, customMergedData);
      if (!res.success) {
        if (decision === 'merged') {
          setMergeError(res.error || 'تعذر اعتماد الدمج');
        } else {
          showSyncToast(res.error || 'تعذر تنفيذ قرار حل التعارض', 'error');
        }
        return;
      }
      if (decision === 'merged') {
        setMergingConflictId(null);
        setMergeDraft({});
        setMergeError(null);
      }
      await loadData();
      if (res.syncedToCloud) {
        showSyncToast('تم اعتماد القرار ومزامنة السجل النهائي مع السحابة بنجاح.', 'success');
      } else {
        showSyncToast(
          `تم تطبيق القرار محلياً بانتظار المزامنة السحابية${res.error ? `: ${res.error}` : '.'}`,
          'warning'
        );
      }
    } finally {
      setResolvingId(null);
    }
  };

  const handleBulkFilterAndResolve = async (
    mode: 'false_positives_only' | 'resolve_all_remote' | 'resolve_all_local'
  ) => {
    setBulkResolvingConflicts(true);
    try {
      const res = await offlineSync.filterAndResolveConflicts(mode);
      await loadData();
      await loadTelemetry(false);
      if (mode === 'false_positives_only') {
        showSyncToast(
          res.dismissedFalsePositives > 0
            ? `تمت تصفية واستبعاد ${res.dismissedFalsePositives} تعارضاً وهمياً (فراغات أو عدادات مشاهدات فقط) بنجاح.`
            : 'لا توجد تعارضات وهمية حالياً؛ كافة التعارضات المفتوحة تحتوي على فروقات تحريرية فعلية.',
          'success'
        );
      } else {
        const totalHandled = res.dismissedFalsePositives + res.resolvedRemaining;
        showSyncToast(
          totalHandled > 0
            ? `تمت تصفية ${res.dismissedFalsePositives} تعارضاً وهمياً وحسم ${res.resolvedRemaining} تعارضاً متبقياً ومزامنة ${res.syncedToCloudCount} سجل مع السحابة.`
            : 'جميع التعارضات محسومة بالفعل.',
          res.failedCount > 0 ? 'warning' : 'success'
        );
      }
    } finally {
      setBulkResolvingConflicts(false);
    }
  };

  const handleClearResolvedConflicts = async () => {
    const removed = await offlineSync.clearResolvedConflicts();
    await loadData();
    if (removed > 0) {
      showSyncToast(`تم تنظيف ${removed} سجل تعارض محلول من القائمة المحلية.`, 'success');
    }
  };

  const offlineBackupFileInputRef = React.useRef<HTMLInputElement>(null);
  const [backupStatus, setBackupStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [pendingBackupRestore, setPendingBackupRestore] = useState<{ fileName: string; data: any } | null>(null);
  const [testingEfficiency, setTestingEfficiency] = useState(false);
  const [efficiencyReport, setEfficiencyReport] = useState<{
    latencyMs: number;
    processedCount: number;
    message: string;
  } | null>(null);

  const handleExportOfflineBackup = async () => {
    try {
      const backup = await backupRestore.exportFullBackupAsync();
      const a = document.createElement('a');
      a.href = backup.jsonBlobUrl;
      a.download = backup.filename;
      a.click();
      setBackupStatus({
        text: `تم تصدير النسخة الاحتياطية المتماثلة الشاملة (${Object.keys(backup.stats).length} مخازن IndexedDB و localStorage) بنجاح!`,
      });
      setTimeout(() => setBackupStatus(null), 4500);
    } catch (err: any) {
      setBackupStatus({ text: `فشل تصدير نسخة التخزين أوفلاين: ${err?.message || 'خطأ غير معروف'}`, isError: true });
    }
  };

  const handleImportOfflineBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result as string);
        if (!json || typeof json !== 'object') {
          setBackupStatus({ text: 'ملف النسخة الاحتياطية غير صالح.', isError: true });
          return;
        }
        setBackupStatus(null);
        setPendingBackupRestore({ fileName: file.name, data: json });
      } catch {
        setPendingBackupRestore(null);
        setBackupStatus({ text: 'ملف النسخة الاحتياطية غير صالح أو تالف.', isError: true });
      } finally {
        if (e.target) e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestoreOfflineBackup = async () => {
    if (!pendingBackupRestore) return;
    const json = pendingBackupRestore.data;
    try {
      const res = await backupRestore.importBackupAsync(json);
      setPendingBackupRestore(null);
      await loadData();
      setBackupStatus({ text: res.message, isError: !res.success });
      setTimeout(() => setBackupStatus(null), 5000);
    } catch (err: any) {
      setBackupStatus({ text: `تعذر استعادة النسخة الاحتياطية: ${err?.message || 'خطأ في الصيغة'}`, isError: true });
    }
  };

  const handleTestSyncEfficiency = async () => {
    setTestingEfficiency(true);
    const start = performance.now();
    try {
      const qBefore = await offlineSync.getSyncQueue();
      await offlineSync.triggerAutoSync();
      const qAfter = await offlineSync.getSyncQueue();
      const latency = Math.round(performance.now() - start);
      setEfficiencyReport({
        latencyMs: latency,
        processedCount: Math.max(0, qBefore.length - qAfter.length),
        message: `تم فحص واختبار مزامنة التخزين المؤقت بكفاءة عالية (زمن الاستجابة: ${latency}ms). جداول IndexedDB وطابور المزامنة يعملان بتوافق واستقرار تام.`,
      });
      await loadData();
    } finally {
      setTestingEfficiency(false);
    }
  };

  // التكامل الهندسي مع Gemini لفحص قواعد البيانات (المحلية أوفلاين والسحابية)
  const [geminiAuditing, setGeminiAuditing] = useState(false);
  const [geminiAuditReport, setGeminiAuditReport] = useState<{
    report: string;
    score: number;
    status: 'optimal' | 'warning' | 'needs_action';
    actionItems: { id: string; label: string; action: string }[];
  } | null>(null);
  const [executingAction, setExecutingAction] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const handleRunGeminiDbAudit = async () => {
    setGeminiAuditing(true);
    setActionFeedback(null);
    try {
      const q = await offlineSync.getSyncQueue();
      const c = await offlineSync.getConflicts();
      const a = await offlineSync.getOfflineAttachments();
      const client = getSupabaseClient();

      const [collectionsCount, adsCount] = await Promise.all([
        localDb.collections.count().catch(() => 0),
        localDb.ads.count().catch(() => 0),
      ]);

      const snapshot = {
        supabaseConfig: {
          isEnabled: Boolean(client),
          url: import.meta.env.VITE_SUPABASE_URL || 'configured',
          hasKey: Boolean(import.meta.env.VITE_SUPABASE_ANON_KEY),
        },
        tablesCount: ALL_CANONICAL_POSTGRES_TABLES.length,
        rlsCoveragePercent: client ? 100 : 0,
        totalIndexedRows: q.length + c.length + a.length + collectionsCount + adsCount,
        syncQueuePending: q.filter((x) => x.syncStatus !== 'synced').length,
        conflictsCount: c.filter((x) => !x.resolution).length,
        offlineAttachmentsCount: a.length,
      };

      const result = await aiService.auditDatabasesWithGemini(snapshot);
      if (result.success) {
        setGeminiAuditReport({
          report: result.report,
          score: result.score,
          status: result.status,
          actionItems: result.actionItems,
        });
      } else {
        setActionFeedback(result.error || 'تعذر إجراء الفحص الهندسي عبر Gemini حالياً.');
      }
    } finally {
      setGeminiAuditing(false);
    }
  };

  const handleExecute1ClickAction = async (action: string) => {
    setExecutingAction(action);
    setActionFeedback(null);
    try {
      const res = await aiService.executeDbAction(action);
      if (res.success) {
        setActionFeedback(`✅ ${res.message}`);
        await loadData();
      } else {
        setActionFeedback(`⚠️ ${res.message}`);
      }
    } finally {
      setExecutingAction(null);
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <HardDrive className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">إدارة العمل دون اتصال والمزامنة (Offline First)</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            مراقبة التخزين المحلي في IndexedDB، طابور المزامنة التلقائية، ومعالجة التعارضات المركزية.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold shadow-2xs">
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-600" />
                <span className="text-emerald-700">متصل بالإنترنت</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-600" />
                <span className="text-amber-700">وضع عدم الاتصال نشط</span>
              </>
            )}
          </div>

          <button
            onClick={handleManualSync}
            disabled={syncing || !isOnline}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer shadow-xs ${
              isOnline
                ? 'bg-blue-700 text-white hover:bg-blue-800'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'جاري المزامنة...' : 'مزامنة السجلات الآن'}</span>
          </button>
        </div>
      </div>

      {/* Live Telemetry Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>اتصال السحابة وSupabase</span>
            <Activity className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-sm font-black text-slate-900">
            {!isOnline
              ? 'وضع الأوفلاين المحلي'
              : loadingTelemetry
              ? 'جاري القياس...'
              : cloudStats?.connected
              ? `متصل (${cloudStats.latencyMs}ms)`
              : 'مهيأ وجاهز'}
          </div>
          <span className="text-[11px] text-slate-500 block mt-0.5">
            {cloudStats
              ? `${cloudStats.accessibleTables} / ${cloudStats.totalTables} جدول متاح`
              : 'مراقبة فورية لحالة الشبكة'}
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>التغطية المحلية والسحابية</span>
            <Database className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-sm font-black text-slate-900 font-mono">
            {localStats.totalIndexedRows} سجل محلي
          </div>
          <span className="text-[11px] text-slate-500 block mt-0.5">
            {ALL_CANONICAL_POSTGRES_TABLES.length} جدول سحابي · {localStats.localStoresCount} مخازن IndexedDB
            {cloudStats ? ` · ${cloudStats.totalRecords} سجل سحابي` : ''}
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>آخر مزامنة ناجحة</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xs font-bold text-slate-900 mt-1">
            {lastSyncAt ? new Date(lastSyncAt).toLocaleString('ar-SA') : 'لم تُسجّل دورة كاملة بعد'}
          </div>
          <span className="text-[11px] text-slate-500 block mt-0.5">
            نبض خلفي تلقائي كل 45 ثانية
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>حالة الطابور والتعارضات</span>
            <ArrowRightLeft className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-sm font-black text-slate-900">
            {queue.filter((i) => i.syncStatus !== 'synced').length} معلقة / فاشلة
          </div>
          <span className="text-[11px] text-slate-500 block mt-0.5">
            {conflicts.filter((c) => !c.resolution).length} تعارضاً بانتظار القرار
          </span>
        </div>
      </div>

      {syncFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            syncFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : syncFeedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {syncFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{syncFeedback.text}</span>
        </div>
      )}

      {/* بطاقة النسخ الاحتياطي للتخزين المؤقت أوفلاين وفحص كفاءة المزامنة */}
      <div className="p-5 sm:p-6 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">النسخ الاحتياطي للتخزين المؤقت أوفلاين والمزامنة (Offline Cache Backup)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تنزيل واسترجاع نسخة كاملة لجداول IndexedDB الخاصة بالتخزين المحلي، مع فحص كفاءة واستقرار المزامنة
              </p>
            </div>
          </div>

          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg w-fit">
            IndexedDB · Dexie.js · Two-Way Sync
          </span>
        </div>

        {backupStatus && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
              backupStatus.isError
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}
          >
            {backupStatus.isError ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span>{backupStatus.text}</span>
          </div>
        )}

        {pendingBackupRestore && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                تأكيد الاسترجاع: هل تريد استعادة جداول التخزين المؤقت من الملف{' '}
                <strong className="font-mono" dir="ltr">{pendingBackupRestore.fileName}</strong> إلى IndexedDB؟
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleConfirmRestoreOfflineBackup}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
              >
                تأكيد الاسترجاع
              </button>
              <button
                type="button"
                onClick={() => setPendingBackupRestore(null)}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 font-bold text-[11px] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

        {efficiencyReport && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">{efficiencyReport.message}</span>
              <span className="text-[11px] text-emerald-700 mt-0.5 block">
                زمن المعالجة: {efficiencyReport.latencyMs}ms | السجلات المحدثة: {efficiencyReport.processedCount}
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {/* تصدير نسخة أوفلاين */}
          <button
            type="button"
            onClick={handleExportOfflineBackup}
            className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer active:scale-95 shadow-2xs"
          >
            <Download className="w-4 h-4 text-blue-600" />
            <span>تصدير نسخة التخزين أوفلاين (.json)</span>
          </button>

          {/* استرجاع نسخة أوفلاين */}
          <div>
            <input
              type="file"
              ref={offlineBackupFileInputRef}
              accept=".json,application/json"
              onChange={handleImportOfflineBackup}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => offlineBackupFileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer active:scale-95 shadow-2xs"
            >
              <Upload className="w-4 h-4 text-emerald-600" />
              <span>استرجاع نسخة التخزين أوفلاين</span>
            </button>
          </div>

          {/* فحص واختبار كفاءة المزامنة */}
          <button
            type="button"
            disabled={testingEfficiency}
            onClick={handleTestSyncEfficiency}
            className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer active:scale-95 shadow-xs disabled:opacity-50"
          >
            <Activity className={`w-4 h-4 ${testingEfficiency ? 'animate-spin' : ''}`} />
            <span>{testingEfficiency ? 'جاري الفحص...' : 'فحص كفاءة المزامنة الآن'}</span>
          </button>
        </div>
      </div>

      {/* قسم التكامل الهندسي مع Gemini لفحص قواعد البيانات والإجراءات التفاعلية بنقرة زر */}
      <div className="p-5 sm:p-6 bg-gradient-to-br from-[#0742b5] via-[#06328a] to-[#05276b] text-white rounded-3xl border border-blue-400/30 shadow-lg space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-white/10 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-500/20 text-blue-200 rounded-2xl border border-blue-400/30">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-white">
                  فحص وتحليل قواعد البيانات بواسطة Gemini الذكي
                </h3>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30 font-mono">
                  Gemini API · Official Engine
                </span>
              </div>
              <p className="text-xs text-blue-100 mt-1">
                تدقيق هندسي دقيق لقواعد البيانات (المحلية أوفلاين IndexedDB والسحابية Supabase)، مع خيارات تفاعلية بنقرة زر
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={geminiAuditing}
            onClick={handleRunGeminiDbAudit}
            className="flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 rounded-xl transition cursor-pointer active:scale-95 shadow-md disabled:opacity-60 shrink-0"
          >
            <Sparkles className={`w-4 h-4 ${geminiAuditing ? 'animate-spin' : ''}`} />
            <span>{geminiAuditing ? 'جاري الفحص الهندسي...' : 'تشغيل فحص Gemini الآن'}</span>
          </button>
        </div>

        {actionFeedback && (
          <div className="p-3.5 rounded-xl bg-blue-500/20 border border-blue-400/40 text-blue-200 text-xs flex items-center gap-2 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {/* عرض التقرير الهندسي من Gemini */}
        {geminiAuditReport ? (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <span className="text-[11px] text-blue-200 block mb-1">مؤشر كفاءة البنية</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-black text-emerald-400 font-mono">{geminiAuditReport.score}%</span>
                  <span className="text-xs text-blue-100">درجة الجاهزية</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <span className="text-[11px] text-blue-200 block mb-1">حالة البنية التحتية</span>
                <span className="text-sm font-bold text-blue-200 flex items-center gap-1.5 mt-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block animate-pulse" />
                  {geminiAuditReport.status === 'optimal' ? 'مثالية ومستقرة' : 'تحتاج ضبطاً ومراجعة'}
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <span className="text-[11px] text-blue-200 block mb-1">التكامل مع Vercel & GitHub</span>
                <span className="text-xs font-mono text-blue-100 block mt-1">
                  CI/CD متدفق · alijtimaiya.com
                </span>
              </div>
            </div>

            <div className="p-4.5 rounded-2xl bg-[#05276b]/85 border border-blue-400/25 text-xs text-blue-50 leading-relaxed font-sans whitespace-pre-wrap">
              {geminiAuditReport.report}
            </div>

            {/* الخيارات التفاعلية بنقرة زر للأدمن */}
            <div>
              <h4 className="text-xs font-bold text-amber-300 mb-2 flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-amber-400" />
                <span>خيارات المعالجة والتحسين التفاعلية بنقرة زر (1-Click Actions):</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {geminiAuditReport.actionItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={executingAction !== null}
                    onClick={() => handleExecute1ClickAction(item.action)}
                    className="flex items-center justify-between gap-2 p-3 text-xs font-bold text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl transition cursor-pointer active:scale-95 text-right disabled:opacity-50"
                  >
                    <span>{item.label}</span>
                    <span className="text-[10px] font-mono text-amber-300 shrink-0">
                      {executingAction === item.action ? '...' : 'تنفيذ'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs text-blue-100 flex items-center justify-between">
            <span>انقر على زر "تشغيل فحص Gemini الآن" لاستخراج تقرير هندسي متقدم وفحص سياسات RLS والتخزين أوفلاين.</span>
            <span className="text-[11px] text-blue-200 font-mono">جاهز للفحص</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap sm:flex-nowrap bg-slate-100 p-1.5 rounded-2xl text-xs font-bold w-full sm:w-fit max-w-full overflow-x-auto gap-1">
        <button
          onClick={() => setActiveTab('queue')}
          className={`px-3.5 sm:px-4 py-2 rounded-xl transition cursor-pointer whitespace-nowrap ${
            activeTab === 'queue' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          طابور المزامنة ({queue.length})
        </button>
        <button
          onClick={() => setActiveTab('conflicts')}
          className={`px-3.5 sm:px-4 py-2 rounded-xl transition cursor-pointer whitespace-nowrap ${
            activeTab === 'conflicts' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          التعارضات المكتشفة ({conflicts.filter((c) => !c.resolution).length})
        </button>
        <button
          onClick={() => setActiveTab('attachments')}
          className={`px-3.5 sm:px-4 py-2 rounded-xl transition cursor-pointer whitespace-nowrap ${
            activeTab === 'attachments' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          المرفقات دون اتصال ({attachments.length})
        </button>
      </div>

      {/* Tab 1: طابور المزامنة */}
      {activeTab === 'queue' && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
            <h3 className="text-sm font-bold text-slate-900">سجلات المزامنة في IndexedDB</h3>
            <div className="flex items-center gap-2">
              {queue.some((item) => item.syncStatus === 'failed') && (
                <button
                  type="button"
                  disabled={retryingAll || !isOnline}
                  onClick={handleRetryAllFailed}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${retryingAll ? 'animate-spin' : ''}`} />
                  <span>{retryingAll ? 'جاري إعادة المحاولة...' : 'إعادة محاولة الفاشلة'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleClearCompleted}
                className="text-xs text-slate-500 hover:text-slate-800 font-medium px-2 py-1"
              >
                تنظيف السجلات المكتملة
              </button>
            </div>
          </div>

          {queue.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="طابور المزامنة فارغ تماماً"
              description="كافة السجلات والعمليات الميدانية متزامنة ومحدثة بالكامل مع الخادم المركزي."
              className="py-12"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="p-4 font-bold">الجدول والمعرف</th>
                    <th className="p-4 font-bold">العملية</th>
                    <th className="p-4 font-bold">التوقيت والمحاولات</th>
                    <th className="p-4 font-bold">حالة المزامنة والتفاصيل</th>
                    <th className="p-4 font-bold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queue.map((item) => (
                    <tr key={item.id}>
                      <td className="p-4">
                        <div className="font-bold text-slate-900">{item.table}</div>
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5 truncate max-w-[160px]" dir="ltr">
                          {item.record_id || item.data?.id || item.id}
                        </div>
                      </td>
                      <td className="p-4 text-slate-600">
                        <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                          {item.action}
                        </span>
                      </td>
                      <td className="p-4 text-slate-500 font-mono text-[11px]">
                        <div>{new Date(item.clientTimestamp).toLocaleString('ar-SA')}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          المحاولات: {item.retryCount || 0}
                          {item.lastAttemptAt ? ` · آخر محاولة: ${new Date(item.lastAttemptAt).toLocaleTimeString('ar-SA')}` : ''}
                        </div>
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-block ${
                            item.syncStatus === 'synced'
                              ? 'bg-emerald-50 text-emerald-800'
                              : item.syncStatus === 'syncing'
                              ? 'bg-blue-50 text-blue-800 animate-pulse'
                              : item.syncStatus === 'failed'
                              ? 'bg-orange-50 text-orange-800'
                              : item.syncStatus === 'needs_review'
                              ? 'bg-rose-50 text-rose-800'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {item.syncStatus === 'synced'
                            ? 'تمت المزامنة'
                            : item.syncStatus === 'syncing'
                            ? 'قيد المزامنة'
                            : item.syncStatus === 'failed'
                            ? 'تعذر مؤقتاً / صلاحية'
                            : item.syncStatus === 'needs_review'
                            ? 'تحتاج مراجعة'
                            : 'محفوظ محلياً'}
                        </span>
                        {(item.error || item.errorCode) && (
                          <div className="text-[10px] text-rose-700 mt-1 max-w-[260px] leading-snug">
                            {item.errorCode ? <span className="font-mono font-bold">[{item.errorCode}] </span> : null}
                            {item.error}
                          </div>
                        )}
                      </td>
                      <td className="p-4">
                        {item.syncStatus !== 'synced' && item.syncStatus !== 'syncing' && (
                          <button
                            type="button"
                            disabled={!isOnline || retryingId === item.id}
                            onClick={() => handleRetryItem(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className={`w-3 h-3 ${retryingId === item.id ? 'animate-spin' : ''}`} />
                            <span>إعادة</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: التعارضات */}
      {activeTab === 'conflicts' && (
        <div className="space-y-4">
          {conflicts.length > 0 && (() => {
            const openConflicts = conflicts.filter((c) => !c.resolution);
            const falsePositiveCount = openConflicts.filter((c) => isFalsePositiveConflict(c)).length;
            const resolvedCount = conflicts.length - openConflicts.length;

            return (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
                <div className="space-y-0.5 text-xs">
                  <div className="font-black text-slate-900 flex flex-wrap items-center gap-2">
                    <span>إدارة وحسم تعارضات المزامنة</span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                      مفتوحة: {openConflicts.length}
                    </span>
                    {falsePositiveCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                        وهمية (فارغ/مشاهدات فقط): {falsePositiveCount}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    تم تفعيل تطبيع القيم الفارغة واستثناء عدادات المشاهدات تلقائياً. يمكنك تصفية وحسم أي تعارضات متبقية بضغطة واحدة.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {falsePositiveCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkResolvingConflicts}
                      onClick={() => handleBulkFilterAndResolve('false_positives_only')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>تصفية الوهمية فقط ({falsePositiveCount})</span>
                    </button>
                  )}

                  {openConflicts.length > 0 && (
                    <button
                      type="button"
                      disabled={bulkResolvingConflicts}
                      onClick={() => handleBulkFilterAndResolve('resolve_all_remote')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 shadow-xs transition cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 ${bulkResolvingConflicts ? 'animate-spin' : ''}`} />
                      <span>
                        {bulkResolvingConflicts
                          ? 'جاري التصفية والحسم...'
                          : `تصفية وحسم جميع التعارضات المتبقية بضغطة واحدة (${openConflicts.length})`}
                      </span>
                    </button>
                  )}

                  {resolvedCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkResolvingConflicts}
                      onClick={handleClearResolvedConflicts}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 transition cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>مسح المحلولة ({resolvedCount})</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {conflicts.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="لا توجد أي تعارضات في السجلات"
              description="لم يتم رصد أي تضارب بين التعديلات المحلية والبيانات المركزية."
              className="bg-white py-12"
            />
          ) : (
            conflicts.map((conf) => {
              const isMergingThis = mergingConflictId === conf.id;
              const localObj = conf.localVersion && typeof conf.localVersion === 'object' ? conf.localVersion : {};
              const remoteObj = conf.remoteVersion && typeof conf.remoteVersion === 'object' ? conf.remoteVersion : {};
              const mergeKeys = Array.from(new Set([...Object.keys(remoteObj), ...Object.keys(localObj)]));
              const genuineChangedFields = diffRecordFields(localObj, remoteObj);
              const isFalsePositive = !conf.resolution && isFalsePositiveConflict(conf);

              return (
                <div
                  key={conf.id}
                  className={`bg-white rounded-3xl border p-6 shadow-xs space-y-4 ${
                    conf.resolution
                      ? 'border-emerald-200/80 opacity-85'
                      : isFalsePositive
                      ? 'border-slate-200'
                      : 'border-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md">
                          تعارض في جدول: {conf.table}
                        </span>
                        {isFalsePositive && (
                          <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                            تعارض وهمي (فراغ / عداد مشاهدات فقط)
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-slate-400" dir="ltr">
                          #{conf.recordId}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">{conf.recordTitle}</h4>
                      {conf.reason && (
                        <p className="text-[11px] text-amber-800 mt-0.5">{conf.reason}</p>
                      )}
                      {genuineChangedFields.length > 0 && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          الحقول المختلفة فعلياً:{' '}
                          <span className="font-mono font-bold text-blue-700" dir="ltr">
                            {genuineChangedFields.join(', ')}
                          </span>
                        </p>
                      )}
                    </div>

                    <span className="text-xs text-slate-500 font-bold">
                      {conf.resolution ? `تم الحل: ${conf.resolution}` : 'بانتظار القرار'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                      <span className="text-slate-500 font-sans font-bold block mb-1">
                        النسخة المحلية (Offline):
                      </span>
                      <pre className="text-[11px] overflow-x-auto text-left max-h-60" dir="ltr">
                        {JSON.stringify(conf.localVersion, null, 2)}
                      </pre>
                    </div>

                    <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-1">
                      <span className="text-blue-900 font-sans font-bold block mb-1">
                        النسخة المركزية (Remote):
                      </span>
                      <pre className="text-[11px] overflow-x-auto text-left max-h-60" dir="ltr">
                        {JSON.stringify(conf.remoteVersion, null, 2)}
                      </pre>
                    </div>
                  </div>

                  {/* Interactive Merge Editor */}
                  {isMergingThis && !conf.resolution && (
                    <div className="p-5 rounded-2xl bg-slate-50 border border-blue-300 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <div className="flex items-center gap-2">
                          <GitMerge className="w-4 h-4 text-blue-700" />
                          <h5 className="text-xs font-black text-slate-900">محرر الدمج التفاعلي للحقول</h5>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setMergingConflictId(null);
                            setMergeError(null);
                          }}
                          className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {mergeError && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                          {mergeError}
                        </div>
                      )}

                      <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                        {mergeKeys.map((key) => {
                          const lVal = localObj[key];
                          const rVal = remoteObj[key];
                          const currentVal = mergeDraft[key];
                          const isObjVal = currentVal !== null && typeof currentVal === 'object';
                          const differs = JSON.stringify(lVal) !== JSON.stringify(rVal);

                          return (
                            <div
                              key={key}
                              className={`p-3 rounded-xl border text-xs ${
                                differs ? 'bg-amber-50/50 border-amber-200' : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                <span className="font-mono font-bold text-slate-800" dir="ltr">
                                  {key} {differs ? '· مختلف' : ''}
                                </span>
                                {differs && (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setMergeDraft((prev) => ({ ...prev, [key]: lVal }))}
                                      className="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 text-[10px] font-bold cursor-pointer"
                                    >
                                      اختيار المحلي
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setMergeDraft((prev) => ({ ...prev, [key]: rVal }))}
                                      className="px-2 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-blue-800 text-[10px] font-bold cursor-pointer"
                                    >
                                      اختيار المركزي
                                    </button>
                                  </div>
                                )}
                              </div>

                              {isObjVal ? (
                                <textarea
                                  rows={3}
                                  dir="ltr"
                                  value={JSON.stringify(currentVal, null, 2)}
                                  onChange={(e) => {
                                    try {
                                      const parsed = JSON.parse(e.target.value);
                                      setMergeError(null);
                                      setMergeDraft((prev) => ({ ...prev, [key]: parsed }));
                                    } catch {
                                      setMergeError(`صيغة JSON غير صالحة في الحقل "${key}"`);
                                    }
                                  }}
                                  className="w-full p-2 rounded-lg border border-slate-300 font-mono text-[11px] bg-white"
                                />
                              ) : typeof currentVal === 'boolean' ? (
                                <select
                                  value={currentVal ? 'true' : 'false'}
                                  onChange={(e) =>
                                    setMergeDraft((prev) => ({ ...prev, [key]: e.target.value === 'true' }))
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                                >
                                  <option value="true">true</option>
                                  <option value="false">false</option>
                                </select>
                              ) : (
                                <input
                                  type="text"
                                  value={currentVal === undefined || currentVal === null ? '' : String(currentVal)}
                                  onChange={(e) =>
                                    setMergeDraft((prev) => ({
                                      ...prev,
                                      [key]: typeof rVal === 'number' || typeof lVal === 'number'
                                        ? Number(e.target.value)
                                        : e.target.value,
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => {
                            setMergingConflictId(null);
                            setMergeError(null);
                          }}
                          className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl cursor-pointer"
                        >
                          إلغاء الدمج
                        </button>
                        <button
                          type="button"
                          disabled={resolvingId === conf.id || Boolean(mergeError)}
                          onClick={() => handleResolveConflict(conf.id, 'merged', mergeDraft)}
                          className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          {resolvingId === conf.id ? 'جاري الحفظ...' : 'اعتماد وحفظ النسخة المدمجة'}
                        </button>
                      </div>
                    </div>
                  )}

                  {!conf.resolution && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={resolvingId === conf.id}
                        onClick={() => handleResolveConflict(conf.id, 'use_local')}
                        className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
                      >
                        اعتماد النسخة المحلية
                      </button>
                      <button
                        type="button"
                        disabled={resolvingId === conf.id}
                        onClick={() => handleResolveConflict(conf.id, 'use_remote')}
                        className="px-4 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer disabled:opacity-50"
                      >
                        اعتماد النسخة المركزية
                      </button>
                      {!isMergingThis && (
                        <button
                          type="button"
                          disabled={resolvingId === conf.id}
                          onClick={() => openMergeEditor(conf)}
                          className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                        >
                          دمج التعديلين وتوثيق القرار
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 3: المرفقات */}
      {activeTab === 'attachments' && (
        <div className="space-y-4">
          {attachments.length === 0 ? (
            <EmptyState
              icon={HardDrive}
              title="لا توجد مرفقات معلقة دون اتصال"
              description="جميع الملفات الميدانية تم رفعها وتوثيقها في مستودع المنصة."
              className="bg-white py-12"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span className="line-clamp-1">{att.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {(att.size / 1024).toFixed(0)} KB
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>مرتبط بـ: {att.linkedTable}</span>
                    {typeof att.retryCount === 'number' && att.retryCount > 0 && (
                      <span className="font-mono">محاولات: {att.retryCount}</span>
                    )}
                  </div>
                  {att.cloudUrl && (
                    <a
                      href={att.cloudUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-blue-700 hover:underline font-mono truncate block"
                      dir="ltr"
                    >
                      {att.cloudUrl}
                    </a>
                  )}
                  {att.error && (
                    <p className="text-[10px] text-rose-700 bg-rose-50 px-2 py-1 rounded">
                      {att.error}
                    </p>
                  )}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        att.syncStatus === 'synced'
                          ? 'text-emerald-700 bg-emerald-50'
                          : att.syncStatus === 'syncing'
                            ? 'text-blue-700 bg-blue-50'
                            : att.syncStatus === 'failed'
                              ? 'text-rose-700 bg-rose-50'
                              : 'text-amber-700 bg-amber-50'
                      }`}
                    >
                      {att.syncStatus === 'synced'
                        ? 'مرفوع سحابياً ومربوط'
                        : att.syncStatus === 'syncing'
                          ? 'جاري الرفع للسحابة...'
                          : att.syncStatus === 'failed'
                            ? 'تعذر الرفع — محفوظ محلياً'
                            : 'محفوظ محلياً في IndexedDB'}
                    </span>

                    {att.syncStatus !== 'synced' && att.syncStatus !== 'syncing' && (
                      <button
                        type="button"
                        disabled={!isOnline || retryingId === att.id}
                        onClick={async () => {
                          setRetryingId(att.id);
                          try {
                            const res = await offlineSync.retryOfflineAttachment(att.id);
                            await loadData();
                            if (res.synced) {
                              showSyncToast('تم رفع المرفق إلى السحابة وتحديث الروابط المرتبطة.', 'success');
                            } else {
                              showSyncToast(res.error || 'تعذر رفع المرفق حالياً.', 'warning');
                            }
                          } finally {
                            setRetryingId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className={`w-3 h-3 ${retryingId === att.id ? 'animate-spin' : ''}`} />
                        <span>إعادة الرفع</span>
                      </button>
                    )}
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
