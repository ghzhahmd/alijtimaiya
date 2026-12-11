/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة الذكاء الاصطناعي والأسرار (AI Settings & Secrets Management) - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الأمان الصارم: لا تظهر المفاتيح في المتصفح أو الكود؛ يتم الحفظ والفحص عبر الخادم الآمن فقط.
 */

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Key,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
  ShieldCheck,
  Server,
  Zap,
  Lock,
} from 'lucide-react';
import { aiService } from '../../services/ai';
import { AiModelName, AiProviderConfig } from '../../types/phase3';
import { ConfirmationModal } from '../../components/ConfirmationModal';

export const AiSettingsAdminView: React.FC = () => {
  const [config, setConfig] = useState<AiProviderConfig>({
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    isEnabled: true,
    maskedKey: '',
    hasKey: false,
    usageCount: 0,
    lastTested: null,
    lastStatus: 'not_configured',
    rateLimitPerMinute: 60,
  });

  const [loading, setLoading] = useState(true);
  const [newKey, setNewKey] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [selectedModel, setSelectedModel] = useState<AiModelName>('gemini-4-hydrogen');
  const [isEnabled, setIsEnabled] = useState(true);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; reply?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ success: boolean; text: string } | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    loadStatus();
  }, []);

  const loadStatus = async () => {
    setLoading(true);
    const data = await aiService.getStatus();
    setConfig(data);
    setSelectedModel(data.model);
    setIsEnabled(data.isEnabled);
    setLoading(false);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const result = await aiService.testConnection();
    setTestResult(result);
    setTesting(false);
    loadStatus();
  };

  const executeSave = async () => {
    setShowConfirmModal(false);
    setSaving(true);
    setSaveMessage(null);

    const params: { apiKey?: string; model?: string; isEnabled?: boolean } = {
      model: selectedModel,
      isEnabled,
    };

    if (newKey.trim()) {
      params.apiKey = newKey.trim();
    }

    const res = await aiService.saveSecrets(params);
    if (res.success) {
      setSaveMessage({ success: true, text: res.message });
      setNewKey('');
      setShowKeyInput(false);
      loadStatus();
    } else {
      setSaveMessage({ success: false, text: res.message });
    }
    setSaving(false);
  };

  return (
    <div className="space-y-6 text-right">
      {/* Confirmation Modal for updating API Key / Secrets */}
      <ConfirmationModal
        isOpen={showConfirmModal}
        title="تأكيد تحديث إعدادات الذكاء الاصطناعي والأسرار"
        message="هل أنت متأكد من حفظ إعدادات مزود الذكاء الاصطناعي وتطبيق التغييرات على خادم المنصة الآمن؟"
        confirmLabel="حفظ التغييرات وتأمين المفتاح"
        onConfirm={executeSave}
        onCancel={() => setShowConfirmModal(false)}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100/70 text-blue-700 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">إعدادات الذكاء الاصطناعي وإدارة الأسرار</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            إدارة مفتاح مزود Gemini الآمن، اختيار النموذج الافتراضي، وضوابط الاستخدام والاستهلاك المؤسسي.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleTestConnection}
            disabled={testing || !config.hasKey}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
              config.hasKey
                ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
            <span>{testing ? 'جاري فحص الاتصال...' : 'فحص الاتصال بالمزود'}</span>
          </button>
        </div>
      </div>

      {/* Result feedback */}
      {testResult && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
            testResult.success
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {testResult.success ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div>
            <strong className="block font-bold">{testResult.message}</strong>
            {testResult.reply && (
              <span className="text-[11px] text-emerald-700 mt-0.5 block font-mono">
                استجابة النموذج التجريبية: "{testResult.reply}"
              </span>
            )}
          </div>
        </div>
      )}

      {saveMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center gap-3 ${
            saveMessage.success
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{saveMessage.text}</span>
        </div>
      )}

      {/* Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">حالة المزود</span>
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                config.lastStatus === 'connected'
                  ? 'bg-emerald-500 ring-2 ring-emerald-200'
                  : config.lastStatus === 'error'
                  ? 'bg-rose-500'
                  : 'bg-amber-500'
              }`}
            />
            <strong className="text-sm font-black text-slate-800">
              {config.lastStatus === 'connected'
                ? 'متصل ونشط'
                : config.lastStatus === 'error'
                ? 'خطأ في الاتصال'
                : 'غير مهيأ'}
            </strong>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">النموذج النشط</span>
          <strong className="text-sm font-black text-blue-700 font-mono">{config.model}</strong>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">الطلبات المنفذة</span>
          <strong className="text-sm font-black text-slate-900 font-mono">
            {config.usageCount.toLocaleString('ar-SA')} طلب
          </strong>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 block mb-1">حالة الخدمة</span>
          <strong className={`text-sm font-black ${config.isEnabled ? 'text-emerald-700' : 'text-slate-500'}`}>
            {config.isEnabled ? 'مفعلة' : 'معطلة مؤقتاً'}
          </strong>
        </div>
      </div>

      {/* Form Settings */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setShowConfirmModal(true);
        }}
        className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6"
      >
        <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">بيانات خادم الذكاء الاصطناعي ومفتاح Gemini</h3>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            أمان متقدم: Proxy معزول بالخادم
          </span>
        </div>

        {/* API Key Security Section */}
        <div className="space-y-3 bg-slate-50 p-5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800 flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-500" />
              <span>مفتاح الوصول السري (Gemini API Key)</span>
            </label>
            {config.hasKey && (
              <span className="text-[11px] font-mono font-bold text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                المفتاح الحالي المحفوظ: {config.maskedKey}
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            يتم تخزين المفتاح في بيئة السيرفر المشفرة فقط، ولا يتم تسريبه أو عرضه في كود JavaScript أو المتصفح إطلاقاً.
          </p>

          <div className="relative">
            <input
              type={showKeyInput ? 'text' : 'password'}
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder={config.hasKey ? 'اترك الحقل فارغاً للإبقاء على المفتاح الحالي' : 'أدخل مفتاح Gemini API هنا (يبدأ بـ AIzaSy...)'}
              className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-mono text-left"
              dir="ltr"
            />
            <button
              type="button"
              onClick={() => setShowKeyInput(!showKeyInput)}
              className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {showKeyInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Model Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              النموذج الافتراضي المعتمد للمنصة *
            </label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as AiModelName)}
              className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen (موصى به: مهام النصوص والتقارير والتلخيص)</option>
              <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview (الاستدلال المتقدم والمعقد)</option>
              <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (المهام الخفيفة والسريعة)</option>
            </select>
            <span className="text-[10px] text-slate-400 block mt-1">
              متوافق كلياً مع حزمة @google/genai الرسمية الحديثة.
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              حالة تشغيل الخدمة
            </label>
            <div className="flex items-center gap-3 pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                  className="w-4 h-4 rounded-md text-blue-600 cursor-pointer"
                />
                <span>تفعيل مزود الذكاء الاصطناعي لجميع خدمات المنصة</span>
              </label>
            </div>
            <span className="text-[10px] text-slate-400 block mt-1">
              تعطيل الخدمة يوقف مساعد الاجتماعية وصانع التقارير مؤقتاً بصورة آمنة.
            </span>
          </div>
        </div>

        {/* Submit Button */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Lock className="w-4 h-4 text-emerald-600" />
            <span>الأسرار محمية بمعايير سرية البيانات والـ Edge Functions</span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ الإعدادات وتأمين الأسرار'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
