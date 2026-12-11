/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * صفحة تسجيل الدخول وإنشاء الحساب - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  User,
  ArrowRight,
  ShieldCheck,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  LogIn,
} from 'lucide-react';
import { authService } from '../../services/auth';
import { dbService, resolvePlatformLogo } from '../../services/db';
import { validateEmail } from '../../utils/emailValidator';

interface LoginPageProps {
  onNavigate: (path: string) => void;
  onSuccess: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onNavigate, onSuccess }) => {
  const [settings, setSettings] = useState(() => dbService.getSettings());
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');

  useEffect(() => {
    const handleSettingsUpdate = (e: Event) => {
      const customEvt = e as CustomEvent;
      setSettings(customEvt.detail || dbService.getSettings());
    };
    window.addEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
    return () => window.removeEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
  }, []);

  // حقول تسجيل الدخول وإنشاء الحساب
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // نافذة استعادة كلمة المرور
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState<{ message: string; isError: boolean } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const emailValidation = validateEmail(email);
    if (!emailValidation.isValid) {
      setErrorMessage(emailValidation.error || 'البريد الإلكتروني غير صالح');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('كلمة المرور يجب أن لا تقل عن 6 خانات.');
      return;
    }

    if (authMode === 'signup') {
      if (!fullName.trim()) {
        setErrorMessage('يرجى إدخال الاسم الكامل.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('كلمتا المرور غير متطابقتين، يرجى التأكد وإعادة المحاولة.');
        return;
      }
    }

    setLoading(true);

    try {
      if (authMode === 'signin') {
        const res = await authService.signIn(email, password);
        if (res.success) {
          setSuccessMessage(res.message);
          setTimeout(() => {
            // توجيه فوري: الإداري إلى لوحة التحكم، والمستخدم العادي مباشرة إلى الصفحة الرئيسية
            if (res.canAccessAdmin) {
              onSuccess();
            } else {
              onNavigate('/');
            }
          }, 450);
        } else {
          setErrorMessage(res.message);
        }
      } else {
        // إنشاء حساب جديد
        const res = await authService.signUp(email, password, fullName);
        if (res.success) {
          setSuccessMessage(res.message);
          if (res.requiresEmailConfirmation) {
            setLoading(false);
            return;
          }
          setTimeout(() => {
            if (res.canAccessAdmin) {
              onSuccess();
            } else {
              onNavigate('/');
            }
          }, 500);
        } else {
          setErrorMessage(res.message);
        }
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'حدث خطأ غير متوقع');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    setGoogleLoading(true);

    try {
      const res = await authService.signInWithGoogle();
      if (!res.success) {
        setErrorMessage(res.message);
        setGoogleLoading(false);
      }
      // في حال النجاح يتم توجيه المتصفح لصفحة Google تلقائياً
    } catch {
      setErrorMessage('تعذر الاتصال بخدمة تسجيل الدخول عبر Google');
      setGoogleLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotStatus(null);

    const emailValidation = validateEmail(forgotEmail);
    if (!emailValidation.isValid) {
      setForgotStatus({
        message: emailValidation.error || 'يرجى إدخال بريد إلكتروني صالح',
        isError: true,
      });
      return;
    }

    setForgotLoading(true);
    const res = await authService.resetPassword(forgotEmail);
    setForgotLoading(false);
    setForgotStatus({
      message: res.message,
      isError: !res.success,
    });
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Brand Emblem */}
        <div className="w-16 h-16 mx-auto rounded-2xl bg-blue-700 p-1 shadow-xl ring-2 ring-blue-600/20 flex items-center justify-center mb-4 transition-transform hover:scale-105 overflow-hidden">
          <img
            src={resolvePlatformLogo(settings.value.logo_url)}
            alt={settings.value.name || 'شعار الاجتماعية'}
            className="w-full h-full object-contain rounded-xl"
            referrerPolicy="no-referrer"
            onError={(e) => { (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png'; }}
          />
        </div>

        <h1 className="text-3xl font-black text-slate-900 tracking-tight">{settings.value.name || 'الاجتماعية'}</h1>
        <p className="mt-2 text-xs font-semibold text-blue-800">
          {settings.value.motto || 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.'}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl rounded-3xl sm:px-10 border border-slate-200 text-right">
          {/* تبويبات التبديل بين تسجيل الدخول وإنشاء حساب جديد */}
          <div className="flex rounded-xl bg-slate-100 p-1 mb-6 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setErrorMessage('');
                setSuccessMessage('');
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                authMode === 'signin'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>تسجيل الدخول</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setErrorMessage('');
                setSuccessMessage('');
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>إنشاء حساب جديد</span>
            </button>
          </div>

          <h2 className="text-sm font-bold text-slate-800 mb-4 flex items-center justify-between pb-2 border-b border-slate-100">
            <span>{authMode === 'signin' ? 'تسجيل الدخول للنظام' : 'تسجيل مستخدم جديد في المنصة'}</span>
            <ShieldCheck className="w-5 h-5 text-blue-600" />
          </h2>

          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="leading-relaxed">{successMessage}</span>
            </div>
          )}

          {/* زر تسجيل الدخول عبر Google */}
          <div className="mb-5">
            <button
              type="button"
              disabled={googleLoading || loading}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {/* أيقونة Google الرسمية */}
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{googleLoading ? 'جاري التحويل إلى Google...' : 'المتابعة باستخدام Google'}</span>
            </button>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-[11px]">
                <span className="bg-white px-3 text-slate-400 font-medium">أو عبر البريد الإلكتروني</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-3 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    placeholder="محمد عبدالله"
                  />
                  <User className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني</label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-3 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                  placeholder="name@example.com"
                  dir="ltr"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">كلمة المرور</label>
                {authMode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                  >
                    نسيت كلمة المرور؟
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                  placeholder="••••••••"
                  dir="ltr"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            {authMode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تأكيد كلمة المرور</label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    placeholder="••••••••"
                    dir="ltr"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-md transition-colors cursor-pointer disabled:opacity-50 mt-3"
            >
              <span>
                {loading
                  ? 'جاري المعالجة...'
                  : authMode === 'signin'
                  ? 'تسجيل الدخول'
                  : 'تأكيد إنشاء الحساب'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* العودة إلى الصفحة الرئيسية */}
          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              العودة إلى الصفحة الرئيسية للمنصة
            </button>
          </div>
        </div>
      </div>

      {/* نافذة استعادة كلمة المرور المعتمدة */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl text-right border border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <span>استعادة كلمة المرور</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              أدخل بريدك الإلكتروني المسجل، وسنقوم بإرسال رابط رسمي وآمن لإعادة تعيين كلمة المرور عبر Supabase.
            </p>

            {forgotStatus && (
              <div
                className={`p-3 rounded-lg text-xs mb-3 ${
                  forgotStatus.isError ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {forgotStatus.message}
              </div>
            )}

            <form onSubmit={handleForgotSubmit} className="space-y-3">
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-blue-600"
                dir="ltr"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="flex-1 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition cursor-pointer disabled:opacity-50"
                >
                  {forgotLoading ? 'جاري الإرسال...' : 'إرسال الرابط'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
