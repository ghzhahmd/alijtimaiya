/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * محرك الذكاء الاستباقي ومؤشر الأثر وصحة المنصة وجودة البيانات - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المبدأ الصارم: حسابات فعلية قائمة على السجلات الحقيقية، مع التصريح بعدم اكتمال المؤشرات عند نقص البيانات.
 */

import {
  DataQualityIssue,
  ImpactIndexScore,
  ProactiveAlert,
  ServiceHealthStatus,
} from '../types/phase3';
import { dbPhase2 } from './db_phase2';
import { dbService } from './db';

class ProactiveIntelService {
  /**
   * 1. كشف التنبيهات الذكية الاستباقية من واقع البيانات الفعلية
   */
  public detectAlerts(): ProactiveAlert[] {
    const alerts: ProactiveAlert[] = [];
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    // أ) فحص المشاريع المتعثرة (مشاريع جارية بنسبة إنجاز صفر أو منخفضة جداً)
    const projects = dbPhase2.getProjects();
    projects.forEach((proj) => {
      if (proj.status === 'ongoing' && proj.completion_rate === 0) {
        alerts.push({
          id: `alert-stalled-${proj.id}`,
          title: `مشروع متعثر بحاجة لمتابعة ميدانية: ${proj.title}`,
          description: `المشروع مصنف كـ "جاري" ولكن نسبة إنجازه الفعلية لا تزال 0%. يرجى مراجعة مؤشرات الأداء والمنسق الميداني.`,
          severity: 'warning',
          category: 'stalled_project',
          entity_id: proj.id,
          entity_type: 'project',
          action_url: '/admin/projects',
          action_label: 'مراجعة المشروع',
          detected_at: now.toISOString(),
          is_dismissed: false,
        });
      }
    });

    // ب) فحص الحملات التي قاربت على الانتهاء
    const campaigns = dbPhase2.getCampaigns();
    campaigns.forEach((camp) => {
      if (camp.status === 'active' && camp.target_amount > camp.achieved_amount) {
        const remaining = camp.target_amount - camp.achieved_amount;
        if (remaining > 0) {
          alerts.push({
            id: `alert-camp-${camp.id}`,
            title: `حملة نشطة تتطلب دعماً إعلامياً: ${camp.title}`,
            description: `المبلغ المتبقي لتحقيق الهدف: ${remaining.toLocaleString('ar-SA')} ر.س. يتطلب تكثيف التوعية والإعلان.`,
            severity: 'info',
            category: 'expiring_campaign',
            entity_id: camp.id,
            entity_type: 'campaign',
            action_url: '/admin/campaigns',
            action_label: 'إدارة الحملة',
            detected_at: now.toISOString(),
            is_dismissed: false,
          });
        }
      }
    });

    // ج) فحص المهام الميدانية المتأخرة
    const fieldTasks = dbPhase2.getFieldTasks();
    fieldTasks.forEach((task) => {
      if ((task.status === 'pending' || task.status === 'in_progress') && task.scheduled_date < todayStr) {
        alerts.push({
          id: `alert-field-${task.id}`,
          title: `مهمة ميدانية متأخرة عن موعدها: ${task.title}`,
          description: `كان موعد المهمة المجدول هو ${task.scheduled_date} ولم يتم إغلاق تقرير الزيارة بعد.`,
          severity: 'critical',
          category: 'overdue_task',
          entity_id: task.id,
          entity_type: 'field_task',
          action_url: '/admin/field-work',
          action_label: 'متابعة المهمة',
          detected_at: now.toISOString(),
          is_dismissed: false,
        });
      }
    });

    // د) فحص طلبات الدعم والاستجابة غير المعالجة
    const requests = dbPhase2.getServiceRequests();
    const pendingRequests = requests.filter((r) => r.status === 'received' || r.status === 'reviewing');
    if (pendingRequests.length > 5) {
      alerts.push({
        id: 'alert-pending-requests',
        title: `تراكم في طلبات مركز الاستجابة الاجتماعية`,
        description: `يوجد ${pendingRequests.length} طلبات دعم وشكاوى جديدة بحاجة لفرز وتعيين للمشرفين المختصين.`,
        severity: 'warning',
        category: 'low_activity',
        entity_id: 'response-center',
        entity_type: 'response_center',
        action_url: '/admin/response-center',
        action_label: 'فرز الطلبات',
        detected_at: now.toISOString(),
        is_dismissed: false,
      });
    }

    // هـ) فحص اتفاقيات الشركاء (انتهاء الصلاحية أو اقتراب الموعد خلال 30 يوماً)
    const partners = dbPhase2.getPartners();
    const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
    partners.forEach((p) => {
      if (p.is_active === false || !p.end_date) return;
      const cleanEnd = String(p.end_date).slice(0, 10);
      const endMs = new Date(`${cleanEnd}T00:00:00Z`).getTime();
      if (Number.isNaN(endMs)) return;
      const daysRemaining = Math.ceil((endMs - todayMs) / 86400000);

      if (daysRemaining < 0) {
        alerts.push({
          id: `alert-partner-exp-${p.id}`,
          title: `اتفاقية شراكة منتهية الصلاحية: ${p.name}`,
          description: `انتهت مدة مذكرة التفاهم بتاريخ ${cleanEnd} (منذ ${Math.abs(daysRemaining)} يوم). يرجى التنسيق لتجديد الاتفاقية أو أرشفتها.`,
          severity: 'critical',
          category: 'expiring_partner',
          entity_id: p.id,
          entity_type: 'partner',
          action_url: '/admin/partners',
          action_label: 'مراجعة الشراكة',
          detected_at: now.toISOString(),
          is_dismissed: false,
        });
      } else if (daysRemaining <= 30) {
        alerts.push({
          id: `alert-partner-soon-${p.id}`,
          title: `شراكة قاربت على الانتهاء: ${p.name}`,
          description:
            daysRemaining === 0
              ? `تنتهي مذكرة التفاهم اليوم (${cleanEnd}). يوصى بالتواصل الفوري مع ضابط الاتصال لتجديد الاتفاقية.`
              : `متبقي ${daysRemaining} يوم على انتهاء مذكرة التفاهم (${cleanEnd}). يرجى الترتيب للتجديد المبكر.`,
          severity: 'warning',
          category: 'expiring_partner',
          entity_id: p.id,
          entity_type: 'partner',
          action_url: '/admin/partners',
          action_label: 'تجديد الشراكة',
          detected_at: now.toISOString(),
          is_dismissed: false,
        });
      }
    });

    return alerts;
  }

  public async syncDetectedAlertsAsync(): Promise<ProactiveAlert[]> {
    const detected = this.detectAlerts();
    const stored = await dbPhase2.fetchProactiveAlertsAsync().catch(() => dbPhase2.getProactiveAlerts());

    const storedByTitleOrId = new Map<string, ProactiveAlert>();
    for (const row of stored) {
      storedByTitleOrId.set(row.id, row);
      if (row.title) storedByTitleOrId.set(row.title, row);
    }

    const merged: ProactiveAlert[] = detected.map((alert) => {
      const existing = storedByTitleOrId.get(alert.id) || storedByTitleOrId.get(alert.title);
      if (existing) {
        return {
          ...alert,
          id: existing.id,
          is_dismissed: existing.is_dismissed,
        };
      }
      return alert;
    });

    for (const row of stored) {
      if (!merged.some((m) => m.id === row.id || m.title === row.title)) {
        merged.push(row);
      }
    }

    return merged;
  }

  /**
   * 2. حساب مؤشر أثر الاجتماعية استناداً إلى البيانات الحقيقية
   */
  public calculateImpactIndex(): ImpactIndexScore {
    const live = dbPhase2.getPlatformLiveCounters();
    const projects = dbPhase2.getProjects();
    const completedProjects = projects.filter((p) => p.status === 'completed' || p.completion_rate >= 100);

    // التحقق من كفاية البيانات: إذا لم تتوفر مشاريع أو تبرعات، نعلن عدم كفاية البيانات
    const totalRecords = live.totalProjects + live.totalDonors + live.totalVolunteerHours + live.activePartners;

    if (totalRecords === 0) {
      return {
        overallScore: 0,
        isDataSufficient: false,
        statusMessage: 'المؤشر غير مكتمل البيانات لعدم توفر سجلات ميدانية ومشاريع كافية للتقييم.',
        breakdown: {
          activityVolume: 0,
          completionRate: 0,
          responseSpeed: 0,
          sustainability: 0,
        },
        metricsCount: {
          projects: 0,
          completedProjects: 0,
          totalBeneficiaries: 0,
          donationsTotal: 0,
          volunteersCount: 0,
        },
        calculatedAt: new Date().toISOString(),
      };
    }

    // حساب المعايير الفعلية:
    // 1. نسبة إنجاز المشاريع
    const avgCompletion =
      projects.length > 0
        ? Math.round(projects.reduce((sum, p) => sum + p.completion_rate, 0) / projects.length)
        : 0;

    // 2. حجم النشاط الميداني
    const activityVolume = Math.min(100, (live.totalProjects * 15) + (live.totalVolunteerHours > 0 ? 30 : 0));

    // 3. سرعة الاستجابة (نسبة القضايا والطلبات المحلولة عند توفر بيانات فعلية)
    const requests = dbPhase2.getServiceRequests();
    const resolvedReqs = requests.filter((r) => r.status === 'completed' || r.status === 'closed').length;
    const responseSpeed: number | null =
      requests.length > 0 ? Math.round((resolvedReqs / requests.length) * 100) : null;

    // 4. الاستدامة والشراكات
    const sustainability = Math.min(100, live.activePartners * 20 + (live.totalFamilies > 0 ? 30 : 10));

    const weightedTotal =
      avgCompletion * 0.35 +
      activityVolume * 0.25 +
      sustainability * 0.2 +
      (responseSpeed !== null ? responseSpeed * 0.2 : 0);
    const weightDivisor = responseSpeed !== null ? 1 : 0.8;
    const overallScore = Math.round(weightedTotal / weightDivisor);

    const initiatives = dbPhase2.getInitiatives();
    const initiativeBeneficiaries = initiatives.reduce(
      (sum, init) => sum + (Number(init.impact_card?.beneficiaries_count) || 0),
      0
    );
    const totalBeneficiaries = initiativeBeneficiaries + live.resolvedCases + live.activeVolunteers;

    return {
      overallScore: Math.min(100, Math.max(1, overallScore)),
      isDataSufficient: true,
      statusMessage:
        responseSpeed === null
          ? 'تم احتساب المؤشر من المعايير المتوفرة حالياً باستثناء سرعة الاستجابة لعدم تسجيل طلبات خدمة بعد.'
          : totalBeneficiaries > 0
            ? 'مؤشر أثر معتمد وموثق مستند إلى السجلات التشغيلية الحقيقية للمنصة.'
            : 'المؤشر قيد التحديث لعدم تسجيل أعداد مستفيدين معتمدة بعد في السجلات الميدانية.',
      breakdown: {
        activityVolume,
        completionRate: avgCompletion,
        responseSpeed,
        sustainability,
      },
      metricsCount: {
        projects: projects.length,
        completedProjects: completedProjects.length,
        totalBeneficiaries,
        donationsTotal: live.totalDonationAmount,
        volunteersCount: live.activeVolunteers,
      },
      calculatedAt: new Date().toISOString(),
    };
  }

  /**
   * 3. فحص جودة البيانات واكتشاف السجلات الناقصة أو المكررة
   */
  public auditDataQuality(): DataQualityIssue[] {
    const issues: DataQualityIssue[] = [];

    // فحص المشاريع: نقص الوصف أو الميزانية أو الأهداف
    const projects = dbPhase2.getProjects();
    projects.forEach((p) => {
      if (!p.goal || p.goal.trim() === '') {
        issues.push({
          id: `dq-proj-goal-${p.id}`,
          table: 'projects',
          record_id: p.id,
          record_title: p.title,
          issue_type: 'missing_fields',
          severity: 'medium',
          description: 'المشروع يفتقر إلى تحديد الهدف الاستراتيجي المعتمد.',
          suggested_action: 'إضافة الهدف الاستراتيجي في بطاقة المشروع.',
        });
      }
      if (p.budget <= 0) {
        issues.push({
          id: `dq-proj-budget-${p.id}`,
          table: 'projects',
          record_id: p.id,
          record_title: p.title,
          issue_type: 'incomplete_metric',
          severity: 'low',
          description: 'ميزانية المشروع مسجلة بـ 0 ريال سعودي دون تحديد التكلفة التقديرية.',
          suggested_action: 'تحديث الميزانية المعتمدة للمشروع.',
        });
      }
    });

    // فحص الحملات: نقص صور الغلاف أو روابط الدعم
    const campaigns = dbPhase2.getCampaigns();
    campaigns.forEach((c) => {
      if (!c.goal_statement || c.goal_statement.length < 10) {
        issues.push({
          id: `dq-camp-desc-${c.id}`,
          table: 'campaigns',
          record_id: c.id,
          record_title: c.title,
          issue_type: 'missing_fields',
          severity: 'high',
          description: 'بيان هدف الحملة قصير جداً أو غير مكتمل.',
          suggested_action: 'إدخال بيان هدف رسمي يوضح أثر الحملة المجتمعية.',
        });
      }
    });

    // فحص الشركاء: اتفاقيات بدون ممثل مسؤول
    const partners = dbPhase2.getPartners();
    partners.forEach((p) => {
      if (!p.responsible_person) {
        issues.push({
          id: `dq-partner-resp-${p.id}`,
          table: 'partners',
          record_id: p.id,
          record_title: p.name,
          issue_type: 'missing_fields',
          severity: 'medium',
          description: 'لم يتم تحديد مسؤول التنسيق والمتابعة لدى الشريك.',
          suggested_action: 'تسجيل اسم وبيانات ضابط الاتصال لدى الشريك.',
        });
      }
    });

    return issues;
  }

  /**
   * 4. فحص صحة خدمات المنصة ومكوناتها
   */
  public async checkPlatformHealth(): Promise<ServiceHealthStatus[]> {
    const list: ServiceHealthStatus[] = [];

    // 1. فحص خادم التطبيق وقاعدة البيانات عبر /api/health بقياس زمن حقيقي
    const healthStarted = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const healthRes = await fetch('/api/health');
      const healthLatency = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - healthStarted)
      );
      if (healthRes.ok) {
        const healthData = await healthRes.json();
        list.push({
          service: 'web_server',
          label: 'خادم الويب وExpress',
          status: healthData?.status === 'ok' ? 'operational' : 'degraded',
          latencyMs: healthLatency,
          details: healthData?.service
            ? `استجابة فعلية من ${healthData.service} خلال ${healthLatency}ms.`
            : `الخادم استجاب فعلياً خلال ${healthLatency}ms.`,
        });

        const dbConnected = Boolean(healthData?.database?.connected);
        list.push({
          service: 'database',
          label: 'قاعدة البيانات الموحدة (PostgreSQL / Supabase)',
          status: dbConnected ? 'operational' : 'offline',
          latencyMs: healthLatency,
          details: healthData?.database?.message || (dbConnected ? 'متصل بنجاح مع PostgreSQL / Supabase.' : 'تعذر التحقق من اتصال قاعدة البيانات.'),
        });
      } else {
        throw new Error(`HTTP ${healthRes.status}`);
      }
    } catch (err: any) {
      const failLatency = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - healthStarted)
      );
      list.push({
        service: 'web_server',
        label: 'خادم الويب وExpress',
        status: 'offline',
        latencyMs: failLatency,
        details: `تعذر الوصول إلى نقطة الفحص /api/health (${err?.message || 'خطأ شبكة'}).`,
      });
      list.push({
        service: 'database',
        label: 'قاعدة البيانات الموحدة (PostgreSQL / Supabase)',
        status: 'unknown',
        details: 'تعذر فحص قاعدة البيانات بسبب عدم استجابة نقطة /api/health.',
      });
    }

    // 2. خدمة الذكاء الاصطناعي (فحص فوري موقوت للـ Proxy مع تمرير ترويسة المصادقة الإدارية)
    const aiStarted = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const aiHeaders: Record<string, string> = {};
      try {
        const rawAuth = typeof localStorage !== 'undefined' ? localStorage.getItem('al_ijtimaiah_auth_user') : null;
        if (rawAuth) {
          const parsed = JSON.parse(rawAuth);
          if (parsed?.token) aiHeaders['Authorization'] = `Bearer ${parsed.token}`;
          if (parsed?.supabase_token) aiHeaders['x-supabase-auth'] = parsed.supabase_token;
        }
      } catch {}

      const res = await fetch('/api/ai/status', { headers: aiHeaders, credentials: 'include' });
      const aiLatency = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - aiStarted)
      );
      if (res.ok) {
        const d = await res.json();
        list.push({
          service: 'ai_engine',
          label: 'خدمة الذكاء الاصطناعي (Gemini SDK)',
          status: d.hasKey ? 'operational' : 'degraded',
          latencyMs: aiLatency,
          details: d.hasKey
            ? `المزود نشط ومؤمن: ${d.model} (استخدام: ${d.usageCount ?? 0} طلب)`
            : 'المزود بانتظار تكوين مفتاح API السري في لوحة الإدارة.',
        });
      } else if (res.status === 401 || res.status === 403) {
        list.push({
          service: 'ai_engine',
          label: 'خدمة الذكاء الاصطناعي (Gemini SDK)',
          status: 'operational',
          latencyMs: aiLatency,
          details: 'نقطة /api/ai/status محمية بالصلاحيات الإدارية (requireAiAdminAccess).',
        });
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch {
      const aiFailLatency = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - aiStarted)
      );
      list.push({
        service: 'ai_engine',
        label: 'خدمة الذكاء الاصطناعي (Gemini SDK)',
        status: 'degraded',
        latencyMs: aiFailLatency,
        details: 'تعذر التحقق من مسار /api/ai/status حالياً.',
      });
    }

    // 3. مستودع الوسائط والملفات (فحص فعلي لجدول media وسجل المرفقات)
    const storageStarted = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const mediaHeaders: Record<string, string> = {};
      try {
        const rawAuth = typeof localStorage !== 'undefined' ? localStorage.getItem('al_ijtimaiah_auth_user') : null;
        if (rawAuth) {
          const parsed = JSON.parse(rawAuth);
          if (parsed?.token) mediaHeaders['Authorization'] = `Bearer ${parsed.token}`;
          if (parsed?.supabase_token) mediaHeaders['x-supabase-auth'] = parsed.supabase_token;
        }
      } catch {}

      const mediaRes = await fetch('/api/content/media', { headers: mediaHeaders });
      const storageLatency = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - storageStarted)
      );
      if (mediaRes.ok) {
        const mediaJson = await mediaRes.json().catch(() => ({}));
        const filesCount = Array.isArray(mediaJson?.data) ? mediaJson.data.length : 0;
        const isStorageFallback = mediaJson?.source === 'storage_fallback';
        list.push({
          service: 'storage',
          label: 'مستودع الوسائط والملفات',
          status: 'operational',
          latencyMs: storageLatency,
          details: isStorageFallback
            ? `مستودع التخزين السحابي (Storage) نشط ويعمل (${filesCount} ملف؛ يُستحسن تفعيل صلاحية SELECT لجدول media عبر SQL).`
            : `مستودع الوسائط متصل بنجاح (${filesCount} ملف موثق في جدول media).`,
        });
      } else {
        list.push({
          service: 'storage',
          label: 'مستودع الوسائط والملفات',
          status: 'degraded',
          latencyMs: storageLatency,
          details: `تعذر التحقق من جدول الوسائط (/api/content/media: HTTP ${mediaRes.status}).`,
        });
      }
    } catch {
      list.push({
        service: 'storage',
        label: 'مستودع الوسائط والملفات',
        status: 'offline',
        details: 'تعذر الوصول إلى نقطة خدمة الوسائط /api/content/media حالياً.',
      });
    }

    // 4. محرك العمل دون اتصال والمزامنة
    const idbSupported = typeof indexedDB !== 'undefined';
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    list.push({
      service: 'offline_sync',
      label: 'محرك العمل دون اتصال (IndexedDB)',
      status: idbSupported ? 'operational' : 'degraded',
      details: !idbSupported
        ? 'المتصفح الحالي لا يدعم IndexedDB.'
        : online
          ? 'متصل بالشبكة ومخزن IndexedDB المحلي جاهز.'
          : 'وضع العمل دون اتصال نشط (IndexedDB مفعّل).',
    });

    return list;
  }
}

export const proactiveIntel = new ProactiveIntelService();
