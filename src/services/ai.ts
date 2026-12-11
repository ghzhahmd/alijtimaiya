/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * خدمة الذكاء الاصطناعي والمساعد وإدارة الإعدادات - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * البنية المعتمدة:
 * - جميع طلبات Gemini (العادية والتدفق المباشر SSE) تُنفذ حصرياً على الخادم عبر مسارات /api/ai/*.
 * - لا يتم تضمين حزمة @google/genai أو أي مفاتيح API في متصفح المستخدم إطلاقاً.
 */

import { AiProviderConfig } from '../types/phase3';
import { getSupabaseClient } from './supabase';

interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

async function getAiAuthHeaders(includeJsonContentType = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }

  let storedToken: string | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('al_ijtimaiah_auth_user');
      if (raw) {
        storedToken = JSON.parse(raw)?.token || null;
      }
    }
  } catch {}

  let supaToken: string | null = null;
  try {
    const client = getSupabaseClient();
    if (client) {
      const { data } = await client.auth.getSession();
      supaToken = data?.session?.access_token || null;
    }
  } catch {}

  if (supaToken) {
    headers['x-supabase-auth'] = supaToken;
  }

  if (storedToken) {
    headers['Authorization'] = `Bearer ${storedToken}`;
  } else if (supaToken) {
    headers['Authorization'] = `Bearer ${supaToken}`;
  }

  return headers;
}

async function safeApiFetch<T>(url: string, options?: RequestInit): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();

    if (!text || text.trim() === '') {
      return {
        ok: false,
        status: res.status,
        error: res.ok ? 'استجابة الخادم فارغة.' : `خطأ من الخادم (رمز الحالة ${res.status}).`,
      };
    }

    if (contentType.includes('text/html') || text.trim().startsWith('<!doctype') || text.trim().startsWith('<html')) {
      return {
        ok: false,
        status: res.status,
        error: 'أعاد الخادم صفحة HTML بدلاً من استجابة برمجية JSON. يرجى التحقق من مسارات API على الخادم.',
      };
    }

    try {
      const json = JSON.parse(text);
      return {
        ok: res.ok,
        status: res.status,
        data: json as T,
        error: res.ok ? undefined : (json.error || json.message || json.reply || `خطأ من الخادم (رمز ${res.status})`),
      };
    } catch {
      return {
        ok: false,
        status: res.status,
        error: 'تعذر تحليل استجابة الخادم بصيغة JSON صحيحة.',
      };
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'خطأ غير معروف في الشبكة';
    return {
      ok: false,
      status: 0,
      error: `تعذر الاتصال بالخادم: ${message}`,
    };
  }
}

class AiService {
  /**
   * جلب حالة تكوين مزود الذكاء الاصطناعي والمفتاح المقنع من الخادم
   */
  public async getStatus(): Promise<AiProviderConfig> {
    const fallbackConfig: AiProviderConfig = {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      isEnabled: true,
      maskedKey: '',
      hasKey: false,
      usageCount: 0,
      lastTested: null,
      lastStatus: 'not_configured',
      rateLimitPerMinute: 60,
    };

    const headers = await getAiAuthHeaders(false);
    const res = await safeApiFetch<{
      model?: string;
      isEnabled?: boolean;
      maskedKey?: string;
      hasKey?: boolean;
      usageCount?: number;
      lastTested?: string | null;
      lastStatus?: 'connected' | 'error' | 'not_configured';
    }>('/api/ai/status', { headers });

    if (res.ok && res.data) {
      const normalizedModel =
        !res.data.model || res.data.model === 'gemini-3.8-flash'
          ? 'gemini-4-hydrogen'
          : (res.data.model as AiProviderConfig['model']);
      return {
        provider: 'gemini',
        model: normalizedModel,
        isEnabled: res.data.isEnabled ?? true,
        maskedKey: res.data.maskedKey || '',
        hasKey: Boolean(res.data.hasKey),
        usageCount: res.data.usageCount || 0,
        lastTested: res.data.lastTested || null,
        lastStatus: res.data.lastStatus || (res.data.hasKey ? 'connected' : 'not_configured'),
        rateLimitPerMinute: 60,
      };
    }

    return {
      ...fallbackConfig,
      lastStatus: 'error',
    };
  }

  /**
   * حفظ أو تحديث إعدادات مزود الذكاء الاصطناعي على الخادم فقط
   */
  public async saveSecrets(params: {
    apiKey?: string;
    model?: string;
    isEnabled?: boolean;
  }): Promise<{ success: boolean; message: string; maskedKey?: string }> {
    const headers = await getAiAuthHeaders(true);
    const res = await safeApiFetch<{
      success: boolean;
      message?: string;
      error?: string;
      maskedKey?: string;
    }>('/api/ai/secrets', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    if (res.ok && res.data) {
      return {
        success: Boolean(res.data.success),
        message: res.data.message || 'تم حفظ إعدادات الذكاء الاصطناعي بنجاح.',
        maskedKey: res.data.maskedKey,
      };
    }

    return {
      success: false,
      message: res.error || 'تعذر حفظ إعدادات الذكاء الاصطناعي على الخادم.',
    };
  }

  /**
   * اختبار الاتصال الفعلي بمزود الذكاء الاصطناعي عبر الخادم
   */
  public async testConnection(): Promise<{ success: boolean; message: string; model?: string; reply?: string }> {
    const headers = await getAiAuthHeaders(true);
    const res = await safeApiFetch<{
      success: boolean;
      message: string;
      model?: string;
      reply?: string;
    }>('/api/ai/test', {
      method: 'POST',
      headers,
    });

    if (res.data && typeof res.data.success === 'boolean') {
      return res.data;
    }

    return {
      success: false,
      message: res.error || 'تعذر فحص الاتصال بمزود الذكاء الاصطناعي عبر الخادم.',
    };
  }

  /**
   * التفاعل مع مساعد الاجتماعية الذكي عبر الخادم
   */
  public async askAssistant(
    message: string,
    context?: Record<string, unknown>,
    taskType?: string
  ): Promise<{ success: boolean; reply: string; model?: string; error?: string }> {
    const headers = await getAiAuthHeaders(true);
    const res = await safeApiFetch<{
      success: boolean;
      reply?: string;
      model?: string;
      error?: string;
    }>('/api/ai/assistant', {
      method: 'POST',
      headers,
      body: JSON.stringify({ message, context, taskType }),
    });

    if (res.ok && res.data && res.data.success) {
      return {
        success: true,
        reply: res.data.reply || '',
        model: res.data.model,
      };
    }

    const errorMessage =
      res.data?.reply ||
      res.data?.error ||
      res.error ||
      'تعذر الاتصال بمساعد الاجتماعية، يرجى التحقق من اتصال الشبكة وإعدادات الخادم.';

    return {
      success: false,
      reply: errorMessage,
      error: errorMessage,
      model: res.data?.model,
    };
  }

  /**
   * التفاعل الحي مع مساعد الاجتماعية عبر التدفق المباشر من الخادم (SSE Streaming)
   */
  public async askAssistantStream(
    message: string,
    context?: Record<string, unknown>,
    taskType?: string,
    onChunk?: (chunk: string, accumulated: string) => void
  ): Promise<{ success: boolean; reply: string; model?: string; error?: string }> {
    try {
      const authHeaders = await getAiAuthHeaders(true);
      const response = await fetch('/api/ai/assistant/stream', {
        method: 'POST',
        headers: {
          ...authHeaders,
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({ message, context, taskType }),
      });

      const contentType = response.headers.get('content-type') || '';

      if (response.ok && response.body && contentType.includes('text/event-stream')) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let sseBuffer = '';
        let accumulated = '';
        let lastModel = 'gemini-4-hydrogen';
        let streamError: string | null = null;

        const processLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) return;
          const payloadStr = trimmed.slice(5).trim();
          if (!payloadStr) return;

          let parsed: any;
          try {
            parsed = JSON.parse(payloadStr);
          } catch {
            return;
          }

          if (parsed.model) {
            lastModel = parsed.model;
          }
          if (parsed.error) {
            streamError = String(parsed.error);
            return;
          }
          if (parsed.chunk) {
            accumulated += parsed.chunk;
            onChunk?.(parsed.chunk, accumulated);
          } else if (parsed.fullReply && !accumulated) {
            accumulated = parsed.fullReply;
            onChunk?.(accumulated, accumulated);
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            if (sseBuffer.trim()) {
              processLine(sseBuffer);
            }
            break;
          }

          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split('\n');
          sseBuffer = lines.pop() ?? '';

          for (const line of lines) {
            processLine(line);
          }
        }

        if (streamError && !accumulated.trim()) {
          return {
            success: false,
            reply: streamError,
            error: streamError,
            model: lastModel,
          };
        }

        if (accumulated.trim()) {
          return {
            success: true,
            reply: accumulated,
            model: lastModel,
          };
        }

        return {
          success: false,
          reply: streamError || 'لم يتم استلام محتوى من مسار البث المباشر للخادم.',
          error: streamError || 'Empty SSE stream response',
          model: lastModel,
        };
      }

      if (!response.ok && contentType.includes('application/json')) {
        const errJson = await response.json().catch(() => null);
        const msg = errJson?.reply || errJson?.error || `خطأ من الخادم (رمز ${response.status})`;
        return { success: false, reply: msg, error: msg };
      }
    } catch (streamErr) {
      console.warn('Streaming SSE request failed, falling back to standard server assistant endpoint:', streamErr);
    }

    const standardRes = await this.askAssistant(message, context, taskType);
    if (standardRes.success && standardRes.reply && onChunk) {
      onChunk(standardRes.reply, standardRes.reply);
    }
    return standardRes;
  }

  /**
   * توليد مسودة تقرير ذكي عبر الخادم
   */
  public async generateSmartReport(params: {
    period: string;
    scope: string;
    field: string;
    reportType: string;
    statsSnapshot: Record<string, unknown>;
  }): Promise<{ success: boolean; draft?: string; error?: string }> {
    const headers = await getAiAuthHeaders(true);
    const res = await safeApiFetch<{
      success: boolean;
      draft?: string;
      error?: string;
    }>('/api/ai/report-builder', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    if (res.ok && res.data && res.data.success) {
      return res.data;
    }

    return {
      success: false,
      error: res.data?.error || res.error || 'تعذر توليد التقرير الذكي عبر الخادم.',
    };
  }

  /**
   * البحث في مركز المعرفة والوثائق الذكي عبر الخادم
   */
  public async searchKnowledgeCenter(
    query: string,
    documents: unknown[]
  ): Promise<{ success: boolean; reply: string; sources?: unknown[]; error?: string }> {
    const headers = await getAiAuthHeaders(true);
    const res = await safeApiFetch<{
      success: boolean;
      reply?: string;
      sources?: unknown[];
      error?: string;
    }>('/api/ai/knowledge-search', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, documents }),
    });

    if (res.ok && res.data && res.data.success) {
      return {
        success: true,
        reply: res.data.reply || '',
        sources: res.data.sources,
      };
    }

    const errMessage =
      res.data?.reply ||
      res.data?.error ||
      res.error ||
      'تعذر استرجاع الإجابة من مركز المعرفة في الوقت الحالي.';

    return {
      success: false,
      reply: errMessage,
      error: errMessage,
    };
  }

  /**
   * فحص وتحليل قواعد البيانات عبر Gemini على الخادم
   */
  public async auditDatabasesWithGemini(snapshot: {
    supabaseConfig: { isEnabled: boolean; url: string; hasKey: boolean };
    tablesCount: number;
    rlsCoveragePercent: number;
    totalIndexedRows: number;
    syncQueuePending: number;
    conflictsCount: number;
    offlineAttachmentsCount: number;
  }): Promise<{
    success: boolean;
    report: string;
    score: number;
    status: 'optimal' | 'warning' | 'needs_action';
    actionItems: { id: string; label: string; action: string }[];
    error?: string;
  }> {
    const headers = await getAiAuthHeaders(true);
    const res = await safeApiFetch<{
      success: boolean;
      report?: string;
      score?: number;
      status?: 'optimal' | 'warning' | 'needs_action';
      actionItems?: { id: string; label: string; action: string }[];
      error?: string;
    }>('/api/ai/db-audit', {
      method: 'POST',
      headers,
      body: JSON.stringify(snapshot),
    });

    if (res.ok && res.data && res.data.success) {
      return {
        success: true,
        report: res.data.report || '',
        score: res.data.score ?? 98,
        status: res.data.status || 'optimal',
        actionItems: res.data.actionItems || [],
      };
    }

    return {
      success: false,
      report: '',
      score: 0,
      status: 'needs_action',
      actionItems: [],
      error: res.data?.error || res.error || 'تعذر إجراء الفحص الهندسي عبر الخادم حالياً.',
    };
  }

  /**
   * تنفيذ إجراء تشخيصي لقواعد البيانات عبر الخادم
   */
  public async executeDbAction(action: string): Promise<{ success: boolean; message: string }> {
    const headers = await getAiAuthHeaders(true);
    const res = await safeApiFetch<{
      success: boolean;
      message?: string;
      error?: string;
    }>('/api/ai/db-action', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action }),
    });

    if (res.ok && res.data) {
      return {
        success: Boolean(res.data.success),
        message: res.data.message || 'تم تنفيذ الإجراء المطلوب بنجاح.',
      };
    }

    return {
      success: false,
      message: res.error || 'تعذر تنفيذ الإجراء المطلوب عبر الخادم.',
    };
  }
}

export const aiService = new AiService();
