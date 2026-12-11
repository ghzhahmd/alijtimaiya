/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * شاشة منع الوصول لغير المصرح لهم (403 Forbidden - RBAC Protection)
 * منصة الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React from 'react';
import { ShieldAlert, ArrowRight, LogIn, Lock, UserX } from 'lucide-react';
import { authService, AuthState } from '../services/auth';

interface AccessDeniedProps {
  authState: AuthState;
  onNavigateHome: () => void;
  onLoginAsAdmin: () => void;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  authState,
  onNavigateHome,
  onLoginAsAdmin,
}) => {
  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200 shadow-xl p-6 sm:p-8 text-center text-slate-800">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200 inline-block mb-3">
          خطأ 403: غير مصرح بالوصول
        </span>

        <h2 className="text-xl font-black text-slate-900 mb-2">
          لوحة التحكم مخصصة للإدارة فقط
        </h2>

        <p className="text-xs text-slate-600 leading-relaxed mb-6">
          حسابك الحالي مسجل بصفة <span className="font-bold text-rose-700">({authState.role.name})</span>، وهذا الحساب لا يملك الصلاحيات الإدارية لدخول لوحة التحكم والوصول إلى بياناتها ومساراتها المحمية.
        </p>

        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 mb-6 text-right text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-400">الاسم:</span>
            <span className="font-bold text-slate-700">{authState.user?.full_name || 'مستخدم مسجل'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">البريد:</span>
            <span className="font-mono text-slate-700">{authState.user?.email || '-'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">نوع الصلاحية:</span>
            <span className="font-bold text-rose-600">{authState.role.name}</span>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            onClick={onLoginAsAdmin}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition shadow-xs cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>تسجيل الدخول بحساب مدير النظام (الأدمن)</span>
          </button>

          <button
            onClick={onNavigateHome}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى الصفحة الرئيسية للمنصة</span>
          </button>
        </div>
      </div>
    </div>
  );
};
